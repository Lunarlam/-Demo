import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, chmodSync } from 'node:fs';
import {snapshotModel} from './model-settings';
import {snapshotRunSkills} from './skills';
import {snapshotAttachments} from './attachments';
import {type SkillId} from '../lib/skills';
import {type Profile,type Tier,resolveTier} from '../lib/routing';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { AppError, terminal, type Project, type Run, type Version, type RunEvent, type Contract, type Files } from '../lib/contracts';
const globalDB=globalThis as typeof globalThis & { builderDB?:DatabaseSync };
export function db() {
  if (globalDB.builderDB) return globalDB.builderDB;
  const path=resolve(/*turbopackIgnore: true*/ process.env.DATABASE_PATH || '.data/builder.sqlite'); mkdirSync(dirname(path),{recursive:true});
  const d=new DatabaseSync(path); d.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  d.exec(`CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES sessions(id), title TEXT NOT NULL, head TEXT, contract TEXT NOT NULL DEFAULT '{}', updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), prompt TEXT NOT NULL, mode TEXT NOT NULL, status TEXT NOT NULL, base TEXT, request_key TEXT NOT NULL, cancel INTEGER NOT NULL DEFAULT 0, fence INTEGER NOT NULL DEFAULT 0, lease INTEGER NOT NULL DEFAULT 0, seq INTEGER NOT NULL DEFAULT 0, calls INTEGER NOT NULL DEFAULT 0, files TEXT NOT NULL DEFAULT '{}', plan TEXT, error TEXT, created INTEGER NOT NULL, UNIQUE(project_id,request_key));
CREATE UNIQUE INDEX IF NOT EXISTS one_active_run ON runs(project_id) WHERE status NOT IN ('completed','failed','cancelled');
CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), role TEXT NOT NULL, content TEXT NOT NULL, run_id TEXT REFERENCES runs(id), created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS run_events (run_id TEXT NOT NULL REFERENCES runs(id), seq INTEGER NOT NULL, type TEXT NOT NULL, payload TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(run_id,seq));
CREATE TABLE IF NOT EXISTS versions (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), parent TEXT, run_id TEXT UNIQUE REFERENCES runs(id), label TEXT NOT NULL, files TEXT NOT NULL, artifact TEXT NOT NULL, contract TEXT NOT NULL, report TEXT NOT NULL, mode TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS app_records (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), collection TEXT NOT NULL, data TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS records_scope ON app_records(project_id,collection);
CREATE TABLE IF NOT EXISTS model_settings (owner TEXT PRIMARY KEY REFERENCES sessions(id), source TEXT NOT NULL, cipher TEXT, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS run_model_settings (run_id TEXT PRIMARY KEY REFERENCES runs(id), owner TEXT NOT NULL REFERENCES sessions(id), source TEXT NOT NULL, model TEXT NOT NULL, cipher TEXT);
CREATE TABLE IF NOT EXISTS run_skill_snapshots (run_id TEXT PRIMARY KEY REFERENCES runs(id), snapshot TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS imported_skills (id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES sessions(id), name TEXT NOT NULL, description TEXT NOT NULL, content TEXT NOT NULL, sha256 TEXT NOT NULL, created INTEGER NOT NULL, UNIQUE(owner,sha256));
CREATE TABLE IF NOT EXISTS attachments (id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES sessions(id), name TEXT NOT NULL, kind TEXT NOT NULL, mime TEXT NOT NULL, bytes INTEGER NOT NULL, content TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS run_attachment_snapshots (run_id TEXT PRIMARY KEY REFERENCES runs(id), snapshot TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS run_tier (run_id TEXT PRIMARY KEY REFERENCES runs(id), tier TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS model_probes (owner TEXT NOT NULL REFERENCES sessions(id), source TEXT NOT NULL, started INTEGER NOT NULL, day INTEGER NOT NULL, calls INTEGER NOT NULL, PRIMARY KEY(owner,source));
CREATE TABLE IF NOT EXISTS workspaces (id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES sessions(id), name TEXT NOT NULL, is_default INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, UNIQUE(owner,name));
CREATE UNIQUE INDEX IF NOT EXISTS default_workspace ON workspaces(owner) WHERE is_default=1;
CREATE TABLE IF NOT EXISTS project_folders (id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL REFERENCES workspaces(id), name TEXT NOT NULL, created INTEGER NOT NULL, UNIQUE(workspace_id,name), UNIQUE(id,workspace_id));
CREATE TABLE IF NOT EXISTS project_locations (project_id TEXT PRIMARY KEY REFERENCES projects(id), workspace_id TEXT NOT NULL REFERENCES workspaces(id), folder_id TEXT, visited INTEGER NOT NULL DEFAULT 0, FOREIGN KEY(folder_id,workspace_id) REFERENCES project_folders(id,workspace_id));
CREATE INDEX IF NOT EXISTS location_scope ON project_locations(workspace_id,folder_id);
`);
  if(!(d.prepare('PRAGMA table_info(runs)').all() as {name:string}[]).some(column=>column.name==='skill_ids'))d.exec("ALTER TABLE runs ADD COLUMN skill_ids TEXT NOT NULL DEFAULT '[]'");
  chmodSync(path,0o600);globalDB.builderDB=d; return d;
}
export function tx<T>(fn:()=>T):T { const d=db(); d.exec('BEGIN IMMEDIATE'); try {const result=fn();d.exec('COMMIT');return result;} catch(e){d.exec('ROLLBACK');throw e;} }
export function one<T>(sql:string,...params:(string|number|null)[]) { return db().prepare(sql).get(...params) as T|undefined; }
export function all<T>(sql:string,...params:(string|number|null)[]) { return db().prepare(sql).all(...params) as unknown as T[]; }
export function exec(sql:string,...params:(string|number|null)[]) { return db().prepare(sql).run(...params); }
export function project(id:string,owner:string) { const p=one<Project>('SELECT * FROM projects WHERE id=? AND owner=?',id,owner);if(!p)throw new AppError('项目不存在',404);return p; }
export function run(id:string) { const r=one<Run>('SELECT * FROM runs WHERE id=?',id);if(!r)throw new AppError('任务不存在',404);return r; }
export function version(id:string,projectId:string):Version { const v=one<Record<string,unknown>>('SELECT * FROM versions WHERE id=? AND project_id=?',id,projectId);if(!v)throw new AppError('版本不存在',404);return {...v,files:JSON.parse(v.files as string),artifact:JSON.parse(v.artifact as string),contract:JSON.parse(v.contract as string),report:JSON.parse(v.report as string)} as unknown as Version; }
export function events(id:string,after=0) { return all<RunEvent & {payload:string}>('SELECT * FROM run_events WHERE run_id=? AND seq>? ORDER BY seq LIMIT 500',id,after).map(e=>({...e,payload:JSON.parse(e.payload)})); }
// Call only from inside a short transaction, so sequence and event commit together.
export function event(id:string,type:string,payload:Record<string,unknown>) { exec('UPDATE runs SET seq=seq+1 WHERE id=?',id); const r=run(id);exec('INSERT INTO run_events VALUES (?,?,?,?,?)',id,r.seq,type,JSON.stringify(payload),Date.now()); }
// 运行态观察：已结束任务不再写入；与上一条完全相同的观察不重复写入。返回是否真正写入。
export function recordObservation(id:string,payload:Record<string,unknown>):boolean {
  if(terminal(run(id).status))return false;
  const last=one<{payload:string}>("SELECT payload FROM run_events WHERE run_id=? AND type='runtime.observation' ORDER BY seq DESC LIMIT 1",id);
  if(last){try{const prev=JSON.parse(last.payload);const keys=Object.keys(payload);if(keys.every(key=>prev[key]===payload[key])&&Object.keys(prev).length===keys.length)return false;}catch{}}
  event(id,'runtime.observation',payload);return true;
}
export function checkLease(id:string,fence:number) { const r=run(id);if(r.fence!==fence || r.lease<Date.now() || ['completed','failed','cancelled'].includes(r.status)) throw new AppError('任务租约失效',409);if(r.cancel)throw new AppError('任务已取消',409);return r; }
export function checkpoint(id:string,fence:number,files:Files,plan?:unknown) {tx(()=>{checkLease(id,fence);exec('UPDATE runs SET files=?,plan=COALESCE(?,plan) WHERE id=?',JSON.stringify(files),plan ? JSON.stringify(plan):null,id);});}
// 执行档位：按 Run 不可变快照，与 skills/附件/模型配置一致。仅对 react 生产路径解析；其他模式存占位值且 orchestrator 不读取。
export function runTier(runId:string):Tier {const row=one<{tier:string}>('SELECT tier FROM run_tier WHERE run_id=?',runId);const value=row?.tier;return value==='chat'||value==='fast'||value==='deep'?value:'deep';}

export function createRun(projectId:string,owner:string,prompt:string,mode:'demo'|'model'|'react',key:string,skills?:SkillId[],attachments:string[]=[],profile:Profile='auto') {
  return tx(()=>{const p=project(projectId,owner);const existing=one<Run>('SELECT * FROM runs WHERE project_id=? AND request_key=?',p.id,key);if(existing)return existing;
    if(one('SELECT id FROM runs WHERE project_id=? AND status NOT IN (?,?,?)',p.id,'completed','failed','cancelled'))throw new AppError('已有任务在执行，请等待或停止',409);
    if((one<{n:number}>('SELECT COUNT(*) n FROM runs WHERE project_id=?',p.id)?.n||0)>=100)throw new AppError('基础版每项目最多 100 次请求',429);
    const id=randomUUID();const files=p.head ? version(p.head,p.id).files:{};
    exec('INSERT INTO runs(id,project_id,prompt,mode,status,base,request_key,files,created) VALUES (?,?,?,?,?,?,?,?,?)',id,p.id,prompt,mode,'queued',p.head,key,JSON.stringify(files),Date.now());
    exec('INSERT INTO run_tier VALUES (?,?)',id,mode==='react'?resolveTier(prompt,!!p.head,profile):'deep');
    const snapshot=snapshotRunSkills(skills,owner);
    exec('INSERT INTO run_skill_snapshots VALUES (?,?)',id,JSON.stringify(snapshot));
    exec('UPDATE runs SET skill_ids=? WHERE id=?',JSON.stringify(snapshot.selected),id);
    exec('INSERT INTO run_attachment_snapshots VALUES (?,?)',id,JSON.stringify(snapshotAttachments(owner,attachments,mode!=='demo')));
    if(mode!=='demo')snapshotModel(id,owner);
    exec('INSERT INTO messages VALUES (?,?,?,?,?,?)',randomUUID(),p.id,'user',prompt,id,Date.now());event(id,'run.status',{status:'queued'});return run(id);
  });
}
export function currentContract(projectId:string):Contract {return JSON.parse(one<{contract:string}>('SELECT contract FROM projects WHERE id=?',projectId)!.contract);}
