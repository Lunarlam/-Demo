import { z } from 'zod';
export const fieldSchema = z.object({ type: z.enum(['string', 'number', 'boolean']), required: z.boolean(), default: z.union([z.string().max(2000), z.number().finite(), z.boolean()]).optional() }).strict().superRefine((v,ctx) => { if (v.default !== undefined && typeof v.default !== v.type) ctx.addIssue({code:'custom',message:'Default type mismatch'}); });
export const contractSchema = z.record(z.string().regex(/^[a-z][a-z0-9_]{0,39}$/), z.record(z.string().regex(/^[a-z][a-zA-Z0-9_]{0,39}$/).refine(key=>!['id','revision'].includes(key),'id/revision 是 SDK 保留字段'), fieldSchema)).refine(v => Object.keys(v).length <= 8 && Object.values(v).every(c => Object.keys(c).length <= 20), 'Too many fields/collections');
export type Contract = z.infer<typeof contractSchema>;
export const planSchema = z.object({ title: z.string().min(1).max(80), summary: z.string().min(1).max(1500), checks: z.array(z.string().max(300)).max(8), contract: contractSchema }).strict();
export type Plan = z.infer<typeof planSchema>;
export type Files = Record<string,string>;
export interface Artifact { js: string; css: string; }
export interface Validation { types: boolean; build: boolean; business: 'not_tested'; }
export interface Project { id:string; title:string; head:string|null; updated:number; }
export interface Run { id:string; project_id:string; prompt:string; mode:'demo'|'model'|'react'; status:string; base:string|null; request_key:string; cancel:number; fence:number; lease:number; seq:number; calls:number; files:string; plan:string|null; error:string|null; created:number; skill_ids?:string; }
export interface Version { id:string; project_id:string; parent:string|null; label:string; files:Files; artifact:Artifact; contract:Contract; report:Validation; created:number; mode:'demo'|'model'|'react'; }
export interface RunEvent { run_id:string; seq:number; type:string; payload:Record<string,unknown>; created:number; }
export interface Message { id:string; role:'user'|'assistant'; content:string; run_id:string|null; created:number; }
export interface Snapshot { attachments?:(import('./attachments').AttachmentItem & {runId:string})[]; project:Project; messages:Message[]; runs:Run[]; events:RunEvent[]; versions:Omit<Version,'files'|'artifact'|'contract'>[]; }
export const terminal = (status:string) => ['completed','failed','cancelled'].includes(status);
export class AppError extends Error { constructor(message:string, public status=400) { super(message); } }
export function compatibleContract(old:Contract, next:Contract) {
  for (const [name,fields] of Object.entries(old)) {
    if (!next[name]) throw new AppError('不能删除已有数据集合');
    for (const [key,field] of Object.entries(fields)) {
      const n=next[name][key];
      if (!n || n.type!==field.type || (!field.required && n.required && n.default===undefined)) throw new AppError('不支持删除、改型或收紧已有字段');
    }
    for (const [key,field] of Object.entries(next[name])) if (!fields[key] && field.required && field.default===undefined) throw new AppError('新必填字段需要默认值');
  }
}
export function validateData(contract:Contract, collection:string, input:Record<string,unknown>, partial=false) {
  const fields=contract[collection]; if (!Object.hasOwn(contract,collection)) throw new AppError('未声明的数据集合');
  const output:Record<string,unknown>={};
  for (const key of Object.keys(input)) if (!Object.hasOwn(fields,key)) throw new AppError('未声明的数据字段：'+key);
  for (const [key,field] of Object.entries(fields)) {
    const value=input[key] ?? (partial ? undefined : field.default);
    if (value===undefined) { if (field.required && !partial) throw new AppError('缺少字段：'+key); continue; }
    if (typeof value!==field.type || (typeof value==='number' && !Number.isFinite(value)) || (typeof value==='string' && value.length>2000)) throw new AppError('字段类型或大小不正确：'+key);
    output[key]=value;
  }
  return output;
}
