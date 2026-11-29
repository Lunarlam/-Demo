import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { demoPlan, demoFiles } from '../src/agent/demo';
import { buildPreview, validateFiles } from '../src/preview/build';
import { compatibleContract, validateData, contractSchema } from '../src/lib/contracts';

process.env.DATABASE_PATH = join(mkdtempSync(join(tmpdir(), 'forma-test-')), 'test.sqlite');
const store = await import('../src/server/db');
const { executeRun } = await import('../src/agent/orchestrator');
const { csrf } = await import('../src/server/session');
const owner = randomUUID();
store.exec('INSERT INTO sessions VALUES (?,?,?)', owner, randomUUID(), Date.now() + 86400000);
function project() {
 const id = randomUUID();
 store.exec('INSERT INTO projects(id,owner,title,updated) VALUES (?,?,?,?)', id, owner, '测试项目', Date.now());
 return id;
}

test('两个演示模板都通过真实类型检查和打包', async () => {
 for (const prompt of ['任务看板', '记账应用']) {
  const plan = demoPlan(prompt);
  const result = await buildPreview(demoFiles(prompt, plan, {}));
  assert.equal(result.report.types, true);
  assert.equal(result.report.build, true);
  assert.equal(result.report.business, 'not_tested');
  assert.ok(result.artifact.js.length > 1000);
  assert.ok(result.artifact.css.includes('.app'));
 }
});

test('拒绝路径越界、未知依赖与类型错误', async () => {
 assert.throws(() => validateFiles({'App.tsx':'', '../escape.ts':'x'}));
 await assert.rejects(buildPreview({'App.tsx':'export default function App(){const n:number="bad";return <div>{n}</div>;}'}), /not assignable/);
 await assert.rejects(buildPreview({'App.tsx':'import x from "node:fs";export default function App(){return <div>{String(x)}</div>}'}));
});

test('数据契约保留旧字段，新增必填字段需默认值', () => {
 const contract = demoPlan('任务').contract;
 assert.deepEqual(validateData(contract, 'tasks', {title:'测试'}), {title:'测试',done:false,priority:'普通'});
 assert.throws(() => validateData(contract,'tasks',{title:'测试',unknown:1}));
 assert.throws(() => validateData(contract,'constructor',{}),/未声明/);
 assert.equal(contractSchema.safeParse({tasks:{id:{type:'string',required:true}}}).success,false);
 assert.equal(contractSchema.safeParse({tasks:{revision:{type:'number',required:true}}}).success,false);
 assert.throws(() => compatibleContract(contract, {}));
 assert.throws(() => compatibleContract(contract, {tasks:{...contract.tasks,extra:{type:'string',required:true}}}));
 compatibleContract(contract, {tasks:{...contract.tasks,extra:{type:'string',required:true,default:''}}});
});

test('Run 去重、单任务约束与事务回滚', () => {
 const id = project(), key = randomUUID();
 const first = store.createRun(id,owner,'任务','demo',key);
 assert.equal(store.createRun(id,owner,'任务','demo',key).id, first.id);
 assert.throws(() => store.createRun(id,owner,'另一任务','demo',randomUUID()), /已有任务/);
 assert.equal(store.all('SELECT * FROM messages WHERE project_id=?',id).length,1);
 assert.throws(() => store.tx(() => {store.exec('UPDATE projects SET title=? WHERE id=?','错误修改',id);throw new Error('rollback');}));
 assert.equal(store.project(id,owner).title,'测试项目');
 assert.throws(() => store.project(id,randomUUID()), /项目不存在/);
});

test('运行态观察：重复写入去重、已结束任务不再写入', () => {
 const id = project();
 const job = store.createRun(id,owner,'任务','demo',randomUUID());
 const payload = {versionId:randomUUID(),status:'ready',message:'',dom:'已载入',nodes:2};
 const observations = () => store.all("SELECT * FROM run_events WHERE run_id=? AND type='runtime.observation'",job.id);
 // 运行中任务：首次写入成功
 assert.equal(store.tx(()=>store.recordObservation(job.id,payload)),true);
 assert.equal(observations().length,1);
 // 完全相同的内容不重复写入，seq 不推进
 const seqAfterFirst = store.run(job.id).seq;
 assert.equal(store.tx(()=>store.recordObservation(job.id,{...payload})),false);
 assert.equal(observations().length,1);
 assert.equal(store.run(job.id).seq,seqAfterFirst);
 // 内容变化才写入新观察
 assert.equal(store.tx(()=>store.recordObservation(job.id,{...payload,status:'error',message:'运行错误'})),true);
 assert.equal(observations().length,2);
 // 已结束任务的刷新不再堆积事件
 store.exec('UPDATE runs SET status=? WHERE id=?','completed',job.id);
 const seqAfterLast = store.run(job.id).seq;
 assert.equal(store.tx(()=>store.recordObservation(job.id,{...payload,dom:'刷新后的页面'})),false);
 assert.equal(observations().length,2);
 assert.equal(store.run(job.id).seq,seqAfterLast);
});

test('LangGraph 完成版本提交，事件连续且支持游标恢复', async () => {
 const id = project();
 const job = store.createRun(id,owner,'创建任务看板','demo',randomUUID());
 store.exec('UPDATE runs SET fence=1,lease=? WHERE id=?',Date.now()+120000,job.id);
 await executeRun(store.run(job.id));
 assert.equal(store.run(job.id).status,'completed');
 const p = store.project(id,owner);
 assert.ok(p.head);
 const v = store.version(p.head,id);
 assert.equal(v.report.build,true);
 const log = store.events(job.id);
 assert.deepEqual(log.map(e=>e.seq),log.map((_,i)=>i+1));
 assert.equal(log.at(-1)?.payload.status,'completed');
 assert.deepEqual(store.events(job.id,3),log.filter(e=>e.seq>3));
 assert.throws(() => store.checkLease(job.id,1), /租约失效/);
});

test('开发来源匹配 Host，拒绝空来源及伪造前缀', () => {
 const url='http://localhost:3100/api/projects';
 const make=(origin:string)=>new Request(url,{headers:{host:'127.0.0.1:3100',origin}});
 csrf(make('http://127.0.0.1:3100'));
 assert.throws(()=>csrf(make('null')),/来源/);
 assert.throws(()=>csrf(make('http://127.0.0.1:3100.attacker.example')),/来源/);
 assert.throws(()=>csrf(new Request(url,{headers:{host:'127.0.0.1:3100'}})),/来源/);
});

test('主色可以连续从绿色切换为蓝色', () => {
 const plan=demoPlan('任务');
 const green=demoFiles('改成绿色',plan,{});
 const blue=demoFiles('改成蓝色',plan,green);
 assert.ok(green['styles.css'].includes('#219578'));
 assert.ok(blue['styles.css'].includes('#3679e8'));
 assert.ok(!blue['styles.css'].includes('#219578'));
});

test('旧 fence 与取消状态不允许写入草稿', () => {
 const id = project();
 const job = store.createRun(id,owner,'任务','demo',randomUUID());
 store.exec('UPDATE runs SET fence=2,lease=? WHERE id=?',Date.now()+30000,job.id);
 assert.throws(() => store.checkpoint(job.id,1,{'App.tsx':'x'}), /租约失效/);
 store.exec('UPDATE runs SET cancel=1 WHERE id=?',job.id);
 assert.throws(() => store.checkpoint(job.id,2,{'App.tsx':'x'}), /已取消/);
});

test('多目录源码的 TS 类型与相对模块解析通过真实构建',async()=>{
 const files={
  'App.tsx':'import {Panel} from "./components/Panel";import "./styles.css";export default function App(){return <Panel/>}',
  'components/Panel.tsx':'import {useValue} from "../hooks/useValue";export function Panel(){return <main>{useValue()}</main>}',
  'hooks/useValue.ts':'import {value} from "../lib/values";export const useValue=()=>value;',
  'lib/values/index.ts':'import type {Item} from "../../types/item";const item:Item={title:"分层模块"};export const value=item.title;',
  'types/item.ts':'export type Item={title:string};',
  'styles.css':'main{color:navy}',
 };
 const result=await buildPreview(files);assert.equal(result.report.types,true);assert.equal(result.report.build,true);
});

test('演示模板入口只装配，CRUD 与表单、列表、类型按职责分开',async()=>{
 for(const prompt of ['任务看板','轻量记账','深色任务板']){
  const files=demoFiles(prompt,demoPlan(prompt),{});
  assert.ok(Object.keys(files).length>=6&&Object.keys(files).length<=12);
  assert.ok(Object.keys(files).some(path=>path.startsWith('components/')));
  assert.ok(Object.keys(files).some(path=>path.startsWith('hooks/')));
  assert.ok(Object.keys(files).some(path=>path.startsWith('types/')));
  assert.ok(!files['App.tsx'].includes('appData.'));
  assert.ok(!files['App.tsx'].includes('<form'));
  assert.ok(files['styles.css'].includes('--surface:'));
  assert.equal((await buildPreview(files)).report.build,true);
 }
});

test('Skills 允许列表、完整快照、去重与会话归属',async()=>{
 const {snapshotSkills,runSkills,skillsContext}=await import('../src/server/skills');
 const {skillIds}=await import('../src/lib/skills');
 const snapshots=snapshotSkills([...skillIds]);
 assert.equal(snapshots.length,5);
 assert.ok(snapshots.find(skill=>skill.id==='ponytail')?.content.includes('最少的必要代码'));
 for(const skill of snapshots){assert.ok(skill.content.length>500);assert.match(skill.adapterSha256,/^[a-f0-9]{64}$/);assert.match(skill.source.revision,/^[a-f0-9]{40}$/);}
 assert.throws(()=>snapshotSkills(['../escape']));assert.throws(()=>snapshotSkills(['accessibility','accessibility']));assert.throws(()=>snapshotSkills(['unknown']));
 const pid=project(),key=randomUUID();
 const first=store.createRun(pid,owner,'任务','demo',key,['react-composition','baseline-ui']);
 const fixed=runSkills(first.id);
 assert.equal(fixed.length,2);assert.deepEqual(JSON.parse(first.skill_ids!),['react-composition','baseline-ui']);
 const retry=store.createRun(pid,owner,'重复请求','demo',key,[]);
 assert.deepEqual(runSkills(retry.id),fixed);
 assert.ok(skillsContext(fixed).includes('App.tsx 是入口'));
 assert.ok(skillsContext([]).includes('生成物设计要求'));
 assert.ok(!skillsContext([]).includes('### '));
 assert.throws(()=>store.createRun(pid,randomUUID(),'其他会话','demo',randomUUID(),[]),/项目不存在/);
 store.exec('UPDATE runs SET status=? WHERE id=?','completed',first.id);
 const second=store.createRun(pid,owner,'下一轮','demo',randomUUID(),[]);
 assert.deepEqual(runSkills(second.id),[]);assert.deepEqual(runSkills(first.id),fixed);
 const bad=project();assert.throws(()=>store.createRun(bad,owner,'非法','demo',randomUUID(),['../escape' as never]));
 assert.equal(store.all('SELECT * FROM runs WHERE project_id=?',bad).length,0);
 assert.equal(store.all('SELECT * FROM messages WHERE project_id=?',bad).length,0);
});

test('自动目录不预载正文，导入文档隔离、限额与任务快照固定',async()=>{
 const {availableSkills,importSkill,snapshotSkills,runSkills,runSkillBundle,skillDirectory}=await import('../src/server/skills');
 const document=['---','name: custom-guide','description: >','  处理任务记录','  并保持简洁','---','# 自定义指引','不重复请求业务数据。'].join(String.fromCharCode(10));
 const item=importSkill(owner,{content:document});assert.equal(item.reviewed,false);assert.equal(importSkill(owner,{content:document}).id,item.id);
 assert.equal(availableSkills(owner).length,6);assert.ok(!availableSkills(randomUUID()).some(skill=>skill.id===item.id));
 assert.throws(()=>importSkill(owner,{content:'没有元数据'}));assert.throws(()=>importSkill(owner,{content:'x'.repeat(12001)}));
 assert.throws(()=>importSkill(owner,{content:document,script:'execute'}));
 assert.throws(()=>snapshotSkills([item.id],randomUUID()),/不属于/);
 const pid=project(),job=store.createRun(pid,owner,'任务','demo',randomUUID());
 const bundle=runSkillBundle(job.id);assert.equal(bundle.automatic,true);assert.equal(bundle.catalog.length,6);assert.deepEqual(runSkills(job.id),[]);
 const directory=skillDirectory(bundle);assert.ok(directory.includes('custom-guide'));for(const skill of bundle.catalog)assert.ok(!directory.includes(skill.content));
 importSkill(owner,{content:document.replace('custom-guide','another-guide')});assert.equal(runSkillBundle(job.id).catalog.length,6);
 const selected=store.createRun(project(),owner,'指定','demo',randomUUID(),[item.id,'ponytail']);assert.deepEqual(runSkills(selected.id).map(skill=>skill.id),[item.id,'ponytail']);
 const fixed=runSkills(selected.id);store.exec('UPDATE imported_skills SET content=? WHERE id=?','损坏',item.id);assert.deepEqual(runSkills(selected.id),fixed);assert.throws(()=>snapshotSkills([item.id],owner),/校验失败/);
 const old=store.createRun(project(),owner,'旧记录','demo',randomUUID(),[]);store.exec('UPDATE run_skill_snapshots SET snapshot=? WHERE run_id=?',JSON.stringify(fixed),old.id);assert.deepEqual(runSkills(old.id),fixed);
 for(let i=2;i<10;i++)importSkill(owner,{content:document.replace('custom-guide','guide-'+i)});
 assert.throws(()=>importSkill(owner,{content:document.replace('custom-guide','over-quota')}),/最多导入10/);
});
