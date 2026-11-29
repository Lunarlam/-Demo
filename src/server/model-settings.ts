import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,chmodSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {AppError} from '../lib/contracts';
import {type ModelStatus,type ModelConfigInput,type ModelSource} from '../lib/models';
import {one,exec,tx} from './db';
import {endpoint,publicEndpoint} from './model-network';
export interface ModelConnection {source:ModelSource;model:string;baseURL?:string;protocol:'chat'|'responses';reasoning?:'none'|'low'|'high';vision?:boolean;apiKey:string;}
function encryptionKey(){
 const directory=dirname(resolve(/*turbopackIgnore: true*/process.env.DATABASE_PATH||'.data/builder.sqlite'));
 mkdirSync(directory,{recursive:true,mode:0o700});const file=join(directory,'model-secrets.key');
 try{writeFileSync(file,randomBytes(32),{flag:'wx',mode:0o600});}catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;}
 chmodSync(file,0o600);const key=readFileSync(file);if(key.length!==32)throw new AppError('模型加密配置损坏',503);return key;
}
function seal(value:ModelConnection,scope:string){const iv=randomBytes(12);const cipher=createCipheriv('aes-256-gcm',encryptionKey(),iv);cipher.setAAD(Buffer.from(scope));const encrypted=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);return [iv,cipher.getAuthTag(),encrypted].map(b=>b.toString('base64')).join('.');}
function open(value:string,scope:string):ModelConnection{try{const [iv,tag,encrypted]=value.split('.').map(s=>Buffer.from(s,'base64'));const decipher=createDecipheriv('aes-256-gcm',encryptionKey(),iv);decipher.setAAD(Buffer.from(scope));decipher.setAuthTag(tag);return JSON.parse(Buffer.concat([decipher.update(encrypted),decipher.final()]).toString('utf8'));}catch{throw new AppError('无法读取模型密钥，请重新配置',503);}}
export function builtinConnection():ModelConnection|null{
 if(process.env.BUILTIN_MODEL_ENABLED==='false'||!process.env.OPENAI_API_KEY||!process.env.OPENAI_MODEL)return null;
 return {source:'builtin',vision:process.env.OPENAI_VISION_ENABLED==='true',apiKey:process.env.OPENAI_API_KEY,model:process.env.OPENAI_MODEL,baseURL:process.env.OPENAI_BASE_URL||undefined,protocol:process.env.OPENAI_PROTOCOL==='responses'?'responses':'chat',reasoning:process.env.OPENAI_REASONING_EFFORT==='high'?'high':process.env.OPENAI_REASONING_EFFORT==='low'?'low':'none'};
}
function saved(owner:string){return one<{source:ModelSource;cipher:string|null}>('SELECT source,cipher FROM model_settings WHERE owner=?',owner);}
export function connection(owner:string,source?:ModelSource):ModelConnection{
 const row=saved(owner);const selected=source||row?.source||'builtin';
 if(selected==='builtin'){const builtin=builtinConnection();if(!builtin)throw new AppError('内置模型未配置',503);return builtin;}
 if(!row?.cipher)throw new AppError('请先配置自己的模型',503);
 return open(row.cipher,'owner:'+owner);
}
export function modelStatus(owner:string):ModelStatus{
 const builtin=builtinConnection(),row=saved(owner);const custom=row?.cipher?open(row.cipher,'owner:'+owner):null;
 const source=row?.source||'builtin',selected=source==='builtin'?builtin:custom;
 return {modelConfigured:!!selected,vision:!!selected?.vision,source,model:selected?.model||null,builtin:{configured:!!builtin,vision:!!builtin?.vision,model:builtin?.model||null,protocol:builtin?.protocol||'chat',reasoning:builtin?.reasoning||'none'},custom:{configured:!!custom,vision:!!custom?.vision,model:custom?.model||null,baseURL:custom?.baseURL||'',protocol:custom?.protocol||'chat',reasoning:custom?.reasoning||'none',hasKey:!!custom}};
}
export async function candidate(owner:string,input:ModelConfigInput):Promise<ModelConnection>{
 if(input.source==='builtin')return connection(owner,'builtin');
 const row=saved(owner);const old=row?.cipher?open(row.cipher,'owner:'+owner):null;
 const baseURL=endpoint(input.baseURL||old?.baseURL||'');
 if(old&&baseURL!==old.baseURL&&!input.apiKey)throw new AppError('修改接口地址时必须重新输入 API Key，避免旧密钥发送到其他接口');
 const apiKey=input.apiKey||old?.apiKey;if(!apiKey)throw new AppError('请输入 API Key');
 const model=input.model||old?.model;if(!model)throw new AppError('请输入模型名称');
 await publicEndpoint(baseURL);
 return {source:'custom',baseURL,apiKey,model,protocol:input.protocol||old?.protocol||'chat',reasoning:input.reasoning||old?.reasoning||'none',vision:input.vision??old?.vision??false};
}
export async function saveModelSettings(owner:string,input:ModelConfigInput){
 const config=await candidate(owner,input);
 tx(()=>{const old=saved(owner);const cipher=config.source==='custom'?seal(config,'owner:'+owner):old?.cipher||null;exec('INSERT INTO model_settings(owner,source,cipher,updated) VALUES (?,?,?,?) ON CONFLICT(owner) DO UPDATE SET source=excluded.source,cipher=excluded.cipher,updated=excluded.updated',owner,config.source,cipher,Date.now());});
 return modelStatus(owner);
}
export function clearCustom(owner:string){exec('DELETE FROM model_settings WHERE owner=?',owner);return modelStatus(owner);}
export function snapshotModel(runId:string,owner:string){const config=connection(owner);exec('INSERT INTO run_model_settings(run_id,owner,source,model,cipher) VALUES (?,?,?,?,?)',runId,owner,config.source,config.model,seal(config,'run:'+runId));return config;}
export function runConnection(runId:string):ModelConnection{
 const row=one<{cipher:string|null}>('SELECT cipher FROM run_model_settings WHERE run_id=?',runId);if(!row?.cipher)throw new AppError('任务模型配置不存在，请重新发送需求',503);return open(row.cipher,'run:'+runId);
}
export function forgetRunSecret(runId:string){exec('UPDATE run_model_settings SET cipher=NULL WHERE run_id=?',runId);}
export function reserveModelCall(runId:string){
 const row=one<{owner:string;source:string}>('SELECT owner,source FROM run_model_settings WHERE run_id=?',runId);if(!row)throw new AppError('任务模型配置不存在',503);
 const start=new Date().setUTCHours(0,0,0,0);
 const used=one<{n:number}>('SELECT COALESCE(SUM(r.calls),0) n FROM runs r JOIN run_model_settings m ON r.id=m.run_id WHERE r.created>=? AND m.source=?'+(row.source==='custom'?' AND m.owner=?':''),...([start,row.source,...(row.source==='custom'?[row.owner]:[])] as (string|number)[]))!.n;
 const globalLimit=Number(process.env.MODEL_DAILY_CALL_LIMIT||80);
 if(!Number.isFinite(globalLimit)||globalLimit<=0||used>=globalLimit)throw new AppError('今日模型调用预算已用完',429);
 if(row.source==='builtin'){
  const own=one<{n:number}>('SELECT COALESCE(SUM(r.calls),0) n FROM runs r JOIN run_model_settings m ON r.id=m.run_id WHERE r.created>=? AND m.source=? AND m.owner=?',start,'builtin',row.owner)!.n;
  const limit=Number(process.env.BUILTIN_SESSION_DAILY_CALL_LIMIT||30);if(!Number.isFinite(limit)||limit<=0||own>=limit)throw new AppError('本会话内置模型预算已用完，请配置自己的模型',429);
 }
 const run=one<{calls:number;mode:string}>('SELECT calls,mode FROM runs WHERE id=?',runId)!;const cap=run.mode==='react'?32:24;if(run.calls>=cap)throw new AppError('单次任务模型调用次数超限',429);exec('UPDATE runs SET calls=calls+1 WHERE id=?',runId);
}
