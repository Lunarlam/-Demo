import { z, ZodError } from 'zod';
import { randomUUID } from 'node:crypto';
import { AppError, terminal, validateData } from '../../../lib/contracts';
import { session, csrf, body } from '../../../server/session';
import { project, all, one, exec, tx, run, version, events, createRun, recordObservation } from '../../../server/db';
import {modelStatus,saveModelSettings,clearCustom,candidate} from '../../../server/model-settings';
import {modelConfigSchema} from '../../../lib/models';
import {probeModel} from '../../../agent/model-client';
import {connectorStatus,saveConnector,clearConnector,testConnector} from '../../../server/connector-settings';
import {connectorInputSchema} from '../../../lib/connectors';
import {skillSelectionSchema} from '../../../lib/skills';
import {availableSkills,importSkill} from '../../../server/skills';
import {attachmentSelectionSchema,maxAttachmentBytes} from '../../../lib/attachments';
import {uploadAttachment,projectAttachments,snapshotAttachments} from '../../../server/attachments';
import {navigation,defaultSpace,space,folder,createSpace,renameSpace,createFolder,renameFolder,deleteFolder,projectLocation,placeProject,visitProject} from '../../../server/navigation';
import {navigationName,locationInput} from '../../../lib/navigation';
import {profiles} from '../../../lib/routing';
const generationSchema=z.object({prompt:z.string().trim().min(1).max(4000),mode:z.enum(['demo','model','react']),requestKey:z.string().uuid(),skills:skillSelectionSchema.optional(),attachments:attachmentSelectionSchema.optional().default([]),profile:z.enum(profiles).optional().default('auto')}).strict();
export const runtime='nodejs';export const dynamic='force-dynamic';
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
type Context={params:Promise<{path:string[]}>};
async function route(request:Request,context:Context){
 try{
  if(request.method==='POST')csrf(request);
  const owner=await session();const {path}=await context.params;const [resource,id,action,subId]=path;
  if(request.method==='GET'&&resource==='status')return json(modelStatus(owner));
  if(resource==='attachments'&&!id&&request.method==='POST'){
   const limit=maxAttachmentBytes+65536,length=Number(request.headers.get('content-length'));
   if(length>limit)throw new AppError('附件请求不超过2MB',413);
   const reader=request.body?.getReader();if(!reader)throw new AppError('附件请求为空');
   const chunks:Uint8Array[]=[];let size=0;try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.length;if(size>limit){await reader.cancel();throw new AppError('附件请求不超过2MB',413);}chunks.push(part.value);}}finally{reader.releaseLock();}
   const form=await new Request(request.url,{method:'POST',headers:request.headers,body:new Uint8Array(Buffer.concat(chunks))}).formData();if([...form.keys()].some(key=>key!=='file')||form.getAll('file').length!==1)throw new AppError('每次上传一个文件');
   return json(await uploadAttachment(owner,form.get('file')));
  }
  if(resource==='skills'&&!id){
   if(request.method==='GET')return json(availableSkills(owner));
   if(request.method==='POST')return json(importSkill(owner,await body(request)));
  }
  if(resource==='navigation'&&request.method==='GET')return json(navigation(owner,new URL(request.url).searchParams.get('workspace')));
  if(resource==='spaces'&&request.method==='POST'){
   const a=z.object({name:navigationName}).strict().parse(await body(request));
   if(!id){if(all('SELECT id FROM workspaces WHERE owner=?',owner).length>=10)throw new AppError('最多创建 10 个空间',429);return json(createSpace(owner,a.name));}
   if(action==='rename')return json(renameSpace(owner,id,a.name));
   throw new AppError('接口不存在',404);
  }
  if(resource==='folders'&&request.method==='POST'){
   const a=z.object({workspaceId:z.string().uuid(),name:navigationName.optional()}).strict().parse(await body(request));
   if(id&&action==='delete'){deleteFolder(owner,id,a.workspaceId);return json({removed:true});}
   if(!a.name)throw new AppError('名称不能为空');
   if(!id){space(a.workspaceId,owner);if(all('SELECT id FROM project_folders WHERE workspace_id=?',a.workspaceId).length>=50)throw new AppError('每空间最多 50 个文件夹',429);return json(createFolder(owner,a.workspaceId,a.name));}
   if(action==='rename')return json(renameFolder(owner,id,a.workspaceId,a.name));
   throw new AppError('接口不存在',404);
  }
  if(resource==='model-settings'){
   if(request.method==='GET'&&!id)return json(modelStatus(owner));
   if(request.method==='POST'&&id==='clear')return json(clearCustom(owner));
   if(request.method==='POST'){
    const input=modelConfigSchema.parse(await body(request));
    if(id==='test'){
     tx(()=>{const now=Date.now(),day=new Date().setUTCHours(0,0,0,0);const previous=one<{started:number;day:number;calls:number}>('SELECT * FROM model_probes WHERE owner=? AND source=?',owner,input.source);if(previous&&now-previous.started<20000)throw new AppError('请间隔20秒再测试连接',429);if(previous?.day===day&&previous.calls>=10)throw new AppError('本会话今日连接测试次数已用完',429);if(input.source==='builtin'&&(one<{n:number}>('SELECT COALESCE(SUM(calls),0) n FROM model_probes WHERE day=? AND source=?',day,'builtin')!.n>=40))throw new AppError('今日内置连接测试预算已用完',429);exec('INSERT INTO model_probes VALUES (?,?,?,?,?) ON CONFLICT(owner,source) DO UPDATE SET started=excluded.started,day=excluded.day,calls=excluded.calls',owner,input.source,now,day,previous?.day===day?previous.calls+1:1);});
     return json(await probeModel(await candidate(owner,input)));
    }
    if(!id)return json(await saveModelSettings(owner,input));
   }
   throw new AppError('接口不存在',404);
  }
  if(resource==='connectors'){
   if(request.method==='GET'&&!id)return json(connectorStatus(owner));
   if(request.method==='POST'&&id==='clear')return json(clearConnector(owner));
   if(request.method==='POST'){
    const input=connectorInputSchema.parse(await body(request));
    if(id==='test')return json(await testConnector(owner,input));
    if(!id)return json(await saveConnector(owner,input));
   }
   throw new AppError('接口不存在',404);
  }
  if(resource==='projects'&&!id){
   if(request.method==='GET')return json(all('SELECT id,title,head,updated FROM projects WHERE owner=? ORDER BY updated DESC',owner));
   const a=generationSchema.extend({workspaceId:z.string().uuid().optional(),folderId:z.string().uuid().nullable().optional()}).parse(await body(request));if(a.mode!=='demo'&&!modelStatus(owner).modelConfigured)throw new AppError('真实模型尚未配置',503);
   snapshotAttachments(owner,a.attachments,a.mode!=='demo');
   const target=a.workspaceId?space(a.workspaceId,owner):defaultSpace(owner);if(a.folderId)folder(a.folderId,target.id);
   return tx(()=>{if((one<{n:number}>('SELECT COUNT(*) n FROM projects WHERE owner=?',owner)?.n||0)>=30)throw new AppError('基础版最多创建 30 个项目',429);const pid=randomUUID();exec('INSERT INTO projects(id,owner,title,updated) VALUES (?,?,?,?)',pid,owner,a.prompt.slice(0,40),Date.now());exec('INSERT INTO project_locations(project_id,workspace_id,folder_id,visited) VALUES (?,?,?,?)',pid,target.id,a.folderId||null,Date.now());return json({projectId:pid});});
  }
  if(resource==='projects'&&id){
   const p=project(id,owner);
   if(action==='location'&&request.method==='GET')return json(projectLocation(owner,id));
   if(action==='visit'&&request.method==='POST')return json(visitProject(owner,id));
   if(action==='move'&&request.method==='POST'){const a=locationInput.parse(await body(request));return json(placeProject(owner,id,a.workspaceId,a.folderId));}
   if(action==='rename'&&request.method==='POST'){const a=z.object({name:navigationName}).strict().parse(await body(request));exec('UPDATE projects SET title=? WHERE id=? AND owner=?',a.name,id,owner);return json(project(id,owner));}
   if(request.method==='GET'&&!action)return json({project:p,attachments:projectAttachments(id),messages:all('SELECT id,role,content,run_id,created FROM messages WHERE project_id=? ORDER BY created',id),runs:all('SELECT * FROM runs WHERE project_id=? ORDER BY created',id),events:all<{payload:string}>('SELECT e.* FROM run_events e JOIN runs r ON e.run_id=r.id WHERE r.project_id=? ORDER BY r.created,e.seq',id).map(e=>({...e,payload:JSON.parse(e.payload)})),versions:all('SELECT id,project_id,parent,label,report,mode,created FROM versions WHERE project_id=? ORDER BY created DESC',id).map((v)=>({...v as object,report:JSON.parse((v as {report:string}).report)}))});
   if(action==='runs'&&request.method==='POST'){const a=generationSchema.parse(await body(request));if(a.mode!=='demo'&&!modelStatus(owner).modelConfigured)throw new AppError('真实模型尚未配置',503);return json(createRun(id,owner,a.prompt,a.mode,a.requestKey,a.skills,a.attachments,a.profile));}
   if(action==='versions'&&subId&&request.method==='GET')return json(version(subId,id));
   if(action==='restore'&&request.method==='POST'){
    const a=z.object({versionId:z.string().uuid()}).strict().parse(await body(request));return tx(()=>{project(id,owner);if(one('SELECT id FROM runs WHERE project_id=? AND status NOT IN (?,?,?)',id,'completed','failed','cancelled'))throw new AppError('请先等待任务结束',409);const v=version(a.versionId,id);const vid=randomUUID();exec('INSERT INTO versions VALUES (?,?,?,?,?,?,?,?,?,?,?)',vid,id,p.head,null,'恢复 · '+v.label,JSON.stringify(v.files),JSON.stringify(v.artifact),JSON.stringify(v.contract),JSON.stringify(v.report),v.mode,Date.now());exec('UPDATE projects SET head=?,updated=? WHERE id=?',vid,Date.now(),id);return json({versionId:vid});});
   }
   if(action==='data'&&request.method==='POST'){
    const a=z.object({versionId:z.string().uuid(),method:z.enum(['list','create','update','remove']),collection:z.string().max(40),id:z.string().uuid().optional(),revision:z.number().int().positive().optional(),data:z.record(z.string(),z.unknown()).optional()}).strict().parse(await body(request));
    return tx(()=>{const fresh=project(id,owner);const v=version(a.versionId,id);const fields=v.contract[a.collection];if(!Object.hasOwn(v.contract,a.collection))throw new AppError('未声明的集合');if(a.method!=='list'&&fresh.head!==v.id)throw new AppError('历史版本只读，请恢复后再修改',409);
     const view=(r:{id:string;data:string;revision:number})=>({id:r.id,revision:r.revision,...Object.fromEntries(Object.entries(fields).filter(([key])=>Object.hasOwn(JSON.parse(r.data),key)||fields[key].default!==undefined).map(([key,field])=>[key,JSON.parse(r.data)[key]??field.default]))});
     if(a.method==='list')return json(all<{id:string;data:string;revision:number}>('SELECT * FROM app_records WHERE project_id=? AND collection=? ORDER BY created DESC LIMIT 500',id,a.collection).map(view));
     if(a.method==='create'){if((one<{n:number}>('SELECT COUNT(*) n FROM app_records WHERE project_id=?',id)?.n||0)>=500)throw new AppError('基础版最多 500 条记录',429);const data=validateData(v.contract,a.collection,a.data||{});const rid=randomUUID();exec('INSERT INTO app_records(id,project_id,collection,data,created) VALUES (?,?,?,?,?)',rid,id,a.collection,JSON.stringify(data),Date.now());return json({id:rid,revision:1,...data});}
     if(!a.id||!a.revision)throw new AppError('缺少记录 ID/revision');const record=one<{id:string;data:string;revision:number}>('SELECT * FROM app_records WHERE id=? AND project_id=? AND collection=?',a.id,id,a.collection);if(!record)throw new AppError('记录不存在',404);if(record.revision!==a.revision)throw new AppError('记录已变化，请刷新后重试',409);
     if(a.method==='remove'){exec('DELETE FROM app_records WHERE id=? AND project_id=? AND collection=? AND revision=?',a.id,id,a.collection,a.revision);return json(null);}
     const update=validateData(v.contract,a.collection,a.data||{},true);const data={...JSON.parse(record.data),...update};exec('UPDATE app_records SET data=?,revision=revision+1 WHERE id=? AND project_id=? AND collection=? AND revision=?',JSON.stringify(data),a.id,id,a.collection,a.revision);return json(view({...record,data:JSON.stringify(data),revision:record.revision+1}));
    });
   }
  }
  if(resource==='runs'&&id){
   const r=run(id);project(r.project_id,owner);
   if(action==='observe'&&request.method==='POST'){
    const a=z.object({versionId:z.string().uuid(),status:z.enum(['ready','error']),message:z.string().max(2000).default(''),dom:z.string().max(1200).default(''),nodes:z.number().int().min(0).max(1000).default(0)}).strict().parse(await body(request));
    return tx(()=>{version(a.versionId,r.project_id);const written=recordObservation(id,{versionId:a.versionId,status:a.status,message:a.message,dom:a.dom,nodes:a.nodes});return json({ok:true,written});});
   }
   if(action==='cancel'&&request.method==='POST')return tx(()=>{if(!terminal(r.status))exec('UPDATE runs SET cancel=1 WHERE id=?',id);return json({requested:true});});
   if(action==='events'&&request.method==='GET'){
    let cursor=Number(request.headers.get('last-event-id')||new URL(request.url).searchParams.get('after')||0);if(!Number.isSafeInteger(cursor)||cursor<0)throw new AppError('无效事件序号');
    let timer:ReturnType<typeof setInterval>|undefined;let closed=false;const encoder=new TextEncoder();
    const stream=new ReadableStream({start(controller){const close=()=>{if(closed)return;closed=true;clearInterval(timer);controller.close();};const tick=()=>{try{for(const e of events(id,cursor)){controller.enqueue(encoder.encode('id: '+e.seq+'\ndata: '+JSON.stringify(e)+'\n\n'));cursor=e.seq;}const current=run(id);if(terminal(current.status)&&cursor>=current.seq){close();return;}controller.enqueue(encoder.encode(': heartbeat\n\n'));}catch{close();}};timer=setInterval(tick,1000);request.signal.addEventListener('abort',close,{once:true});tick();},cancel(){closed=true;clearInterval(timer);}});
    return new Response(stream,{headers:{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no','Connection':'keep-alive'}});
   }
  }
  throw new AppError('接口不存在',404);
 }catch(e){if(e instanceof ZodError)return json({error:'参数不正确：'+e.issues.map(i=>i.message).join('；')},400);if(e instanceof AppError)return json({error:e.message},e.status);console.error('API error',e instanceof Error?e.name:'unknown');return json({error:'服务器内部错误'},500);}
}
export const GET=route;export const POST=route;
