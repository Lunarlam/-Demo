import { cookies } from 'next/headers';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { one, exec } from './db';
import { AppError } from '../lib/contracts';
export async function session() {
 const jar=await cookies();const raw=jar.get('builder_session')?.value;
 if(raw){const hash=createHash('sha256').update(raw).digest('hex');const s=one<{id:string}>('SELECT id FROM sessions WHERE token_hash=? AND expires>?',hash,Date.now());if(s)return s.id;}
 const token=randomBytes(32).toString('hex');const id=randomUUID();
 exec('INSERT INTO sessions VALUES (?,?,?)',id,createHash('sha256').update(token).digest('hex'),Date.now()+30*86400000);
 jar.set('builder_session',token,{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/',maxAge:30*86400});return id;
}
export function csrf(request:Request) {
 let trusted=process.env.APP_ORIGIN;
 if(!trusted){
  if(process.env.NODE_ENV==='production')throw new AppError('生产环境必须配置 APP_ORIGIN',503);
  const local=new URL(new URL(request.url).protocol+'//'+request.headers.get('host'));
  if(!['localhost','127.0.0.1','[::1]'].includes(local.hostname))throw new AppError('开发环境仅允许本机访问',403);
  trusted=local.origin;
 }
 const expected=new URL(trusted).origin;
 if(expected==='null'||request.headers.get('origin')!==expected)throw new AppError('请求来源不被允许',403);
}
export async function body(request:Request) {const text=await request.text();if(text.length>20000)throw new AppError('请求过大',413);try{return JSON.parse(text);}catch{throw new AppError('无效 JSON');}}
