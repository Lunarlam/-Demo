import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';

mkdirSync(resolve('.data'),{recursive:true});
const directory=mkdtempSync(join(resolve('.data'),'navigation-test-'));
process.env.DATABASE_PATH=join(directory,'test.sqlite');
const db=await import('../src/server/db');
const nav=await import('../src/server/navigation');
after(()=>{db.db().close();rmSync(directory,{recursive:true,force:true});});
function owner(){const id=randomUUID();db.exec('INSERT INTO sessions VALUES (?,?,?)',id,randomUUID(),Date.now()+86400000);return id;}
function project(owner:string){const id=randomUUID();db.exec('INSERT INTO projects(id,owner,title,updated) VALUES (?,?,?,?)',id,owner,'原有项目',Date.now());return id;}

test('已有项目迁入唯一默认空间，改名后初始化仍幂等',()=>{
 const user=owner(),pid=project(user),a=nav.defaultSpace(user),b=nav.defaultSpace(user);
 assert.equal(a.id,b.id);assert.equal(nav.navigation(user).projects[0].id,pid);
 nav.renameSpace(user,a.id,'我的创作');assert.equal(nav.defaultSpace(user).id,a.id);
 assert.equal(nav.navigation(user).current.name,'我的创作');assert.equal(db.all('SELECT id FROM workspaces WHERE owner=?',user).length,1);
});

test('空间、文件夹和项目读取/移动均隔离不同会话',()=>{
 const alice=owner(),bob=owner(),pid=project(alice),as=nav.defaultSpace(alice),bs=nav.defaultSpace(bob);
 const f=nav.createFolder(bob,bs.id,'私有文件夹');
 assert.throws(()=>nav.navigation(alice,bs.id),/空间不存在/);
 assert.throws(()=>nav.placeProject(bob,pid,bs.id,null),/项目不存在/);
 assert.throws(()=>nav.placeProject(alice,pid,bs.id,null),/空间不存在/);
 assert.throws(()=>nav.placeProject(alice,pid,as.id,f.id),/文件夹不属于/);
 assert.throws(()=>nav.renameFolder(alice,f.id,bs.id,'越权'),/空间不存在/);
 assert.throws(()=>nav.deleteFolder(alice,f.id,bs.id),/空间不存在/);
 assert.equal(nav.navigation(bob).projects.length,0);
});

test('同空间移动、改名、删除文件夹保留运行任务、草稿、版本和数据',()=>{
 const user=owner(),pid=project(user),s=nav.defaultSpace(user),a=nav.createFolder(user,s.id,'网站'),b=nav.createFolder(user,s.id,'工具');
 const files={'App.tsx':'export default function App(){return <div>稳定路径</div>}','components/Card.tsx':'export const Card=()=>null;'};
 const vid=randomUUID();
 db.exec('INSERT INTO versions(id,project_id,label,files,artifact,contract,report,mode,created) VALUES (?,?,?,?,?,?,?,?,?)',vid,pid,'基线',JSON.stringify(files),'{}','{}','{}','demo',Date.now());
 db.exec('UPDATE projects SET head=? WHERE id=?',vid,pid);
 const run=db.createRun(pid,user,'测试固定路径','demo',randomUUID());
 db.exec('INSERT INTO app_records(id,project_id,collection,data,created) VALUES (?,?,?,?,?)',randomUUID(),pid,'tasks','{"title":"保留"}',Date.now());
 nav.placeProject(user,pid,s.id,a.id);nav.renameFolder(user,a.id,s.id,'改名网站');nav.placeProject(user,pid,s.id,b.id);
 assert.equal(db.run(run.id).project_id,pid);assert.deepEqual(JSON.parse(db.run(run.id).files),files);
 assert.equal(db.project(pid,user).head,vid);assert.deepEqual(db.version(vid,pid).files,files);
 assert.equal(db.all('SELECT id FROM app_records WHERE project_id=?',pid).length,1);
 nav.deleteFolder(user,b.id,s.id);assert.equal(nav.projectLocation(user,pid).folder_id,null);
 assert.equal(db.run(run.id).status,'queued');assert.equal(db.project(pid,user).id,pid);
});

test('运行任务禁止跨空间移动，完成后可移动且最近访问跟随归属',()=>{
 const user=owner(),pid=project(user),initial=nav.defaultSpace(user),target=nav.createSpace(user,'第二空间');
 const run=db.createRun(pid,user,'任务','demo',randomUUID());
 assert.throws(()=>nav.placeProject(user,pid,target.id,null),/任务运行中/);
 db.exec('UPDATE runs SET status=? WHERE id=?','completed',run.id);
 nav.visitProject(user,pid);nav.placeProject(user,pid,target.id,null);
 assert.equal(nav.navigation(user,initial.id).projects.length,0);
 assert.equal(nav.navigation(user,target.id).recent[0].id,pid);
 assert.equal(db.run(run.id).project_id,pid);
});

test('名称验证、重名错误与数据库跨空间文件夹约束',()=>{
 const user=owner(),pid=project(user),s=nav.defaultSpace(user),other=nav.createSpace(user,'另一个空间'),f=nav.createFolder(user,other.id,'网站');
 assert.throws(()=>nav.createSpace(user,'   '));assert.throws(()=>nav.createFolder(user,s.id,'\u0000'));
 nav.createFolder(user,s.id,'同名');assert.throws(()=>nav.createFolder(user,s.id,'同名'),/已存在/);
 assert.throws(()=>db.exec('UPDATE project_locations SET folder_id=? WHERE project_id=?',f.id,pid),/FOREIGN KEY/);
});
