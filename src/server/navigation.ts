import {randomUUID} from 'node:crypto';
import {all,one,exec,tx,project} from './db';
import {AppError} from '../lib/contracts';
import {navigationName,type Space,type ProjectFolder,type LocatedProject,type ProjectLocation,type NavigationState} from '../lib/navigation';

export function space(id:string,owner:string):Space {
  const s=one<Space>('SELECT id,name,is_default,created FROM workspaces WHERE id=? AND owner=?',id,owner);
  if(!s)throw new AppError('空间不存在',404);
  return s;
}
export function folder(id:string,workspaceId:string):ProjectFolder {
  const f=one<ProjectFolder>('SELECT * FROM project_folders WHERE id=? AND workspace_id=?',id,workspaceId);
  if(!f)throw new AppError('文件夹不属于当前空间',404);
  return f;
}
export function defaultSpace(owner:string):Space {
  return tx(()=>{
    exec('INSERT OR IGNORE INTO workspaces(id,owner,name,is_default,created) VALUES (?,?,?,1,?)',randomUUID(),owner,'个人空间',Date.now());
    const s=one<Space>('SELECT id,name,is_default,created FROM workspaces WHERE owner=? AND is_default=1',owner);
    if(!s)throw new AppError('默认空间初始化失败',500);
    exec('INSERT OR IGNORE INTO project_locations(project_id,workspace_id) SELECT id,? FROM projects WHERE owner=?',s.id,owner);
    return s;
  });
}
const locatedSql=`SELECT p.*,l.workspace_id,l.folder_id,l.visited,w.name AS workspace_name,f.name AS folder_name FROM projects p JOIN project_locations l ON l.project_id=p.id JOIN workspaces w ON w.id=l.workspace_id LEFT JOIN project_folders f ON f.id=l.folder_id`;
export function navigation(owner:string,workspaceId?:string|null):NavigationState {
  const initial=defaultSpace(owner),current=workspaceId?space(workspaceId,owner):initial;
  return {
    spaces:all<Space>('SELECT id,name,is_default,created FROM workspaces WHERE owner=? ORDER BY is_default DESC,created',owner),
    current,
    folders:all<ProjectFolder>('SELECT * FROM project_folders WHERE workspace_id=? ORDER BY created,id',current.id),
    projects:all<LocatedProject>(locatedSql+' WHERE p.owner=? AND w.owner=? AND l.workspace_id=? ORDER BY p.updated DESC,p.id',owner,owner,current.id),
    recent:all<LocatedProject>(locatedSql+' WHERE p.owner=? AND w.owner=? AND l.workspace_id=? AND l.visited>0 ORDER BY l.visited DESC,p.id LIMIT 8',owner,owner,current.id),
  };
}
export function createSpace(owner:string,name:string):Space {
  defaultSpace(owner);const title=navigationName.parse(name);
  if(one('SELECT id FROM workspaces WHERE owner=? AND name=?',owner,title))throw new AppError('空间名称已存在',409);
  const id=randomUUID();exec('INSERT INTO workspaces(id,owner,name,created) VALUES (?,?,?,?)',id,owner,title,Date.now());
  return space(id,owner);
}
export function renameSpace(owner:string,id:string,name:string):Space {
  space(id,owner);const title=navigationName.parse(name);
  if(one('SELECT id FROM workspaces WHERE owner=? AND name=? AND id<>?',owner,title,id))throw new AppError('空间名称已存在',409);
  exec('UPDATE workspaces SET name=? WHERE id=? AND owner=?',title,id,owner);return space(id,owner);
}
export function createFolder(owner:string,workspaceId:string,name:string):ProjectFolder {
  space(workspaceId,owner);const title=navigationName.parse(name);
  if(one('SELECT id FROM project_folders WHERE workspace_id=? AND name=?',workspaceId,title))throw new AppError('文件夹名称已存在',409);
  const id=randomUUID();exec('INSERT INTO project_folders VALUES (?,?,?,?)',id,workspaceId,title,Date.now());return folder(id,workspaceId);
}
export function renameFolder(owner:string,id:string,workspaceId:string,name:string):ProjectFolder {
  space(workspaceId,owner);folder(id,workspaceId);const title=navigationName.parse(name);
  if(one('SELECT id FROM project_folders WHERE workspace_id=? AND name=? AND id<>?',workspaceId,title,id))throw new AppError('文件夹名称已存在',409);
  exec('UPDATE project_folders SET name=? WHERE id=?',title,id);return folder(id,workspaceId);
}
export function deleteFolder(owner:string,id:string,workspaceId:string) {
  space(workspaceId,owner);folder(id,workspaceId);
  tx(()=>{exec('UPDATE project_locations SET folder_id=NULL WHERE folder_id=? AND workspace_id=?',id,workspaceId);exec('DELETE FROM project_folders WHERE id=? AND workspace_id=?',id,workspaceId);});
}
export function projectLocation(owner:string,id:string):ProjectLocation {
  project(id,owner);defaultSpace(owner);
  const p=one<LocatedProject>(locatedSql+' WHERE p.id=? AND p.owner=? AND w.owner=?',id,owner,owner);
  if(!p)throw new AppError('项目归属不存在',404);
  return {workspace_id:p.workspace_id,folder_id:p.folder_id,workspace_name:p.workspace_name,folder_name:p.folder_name,visited:p.visited};
}
export function placeProject(owner:string,id:string,workspaceId:string,folderId:string|null) {
  defaultSpace(owner);
  tx(()=>{
    project(id,owner);space(workspaceId,owner);if(folderId)folder(folderId,workspaceId);
    const current=one<{workspace_id:string}>('SELECT workspace_id FROM project_locations WHERE project_id=?',id);
    if(current&&current.workspace_id!==workspaceId&&one("SELECT id FROM runs WHERE project_id=? AND status NOT IN ('completed','failed','cancelled')",id))throw new AppError('任务运行中，暂不能跨空间移动',409);
    exec('INSERT INTO project_locations(project_id,workspace_id,folder_id) VALUES (?,?,?) ON CONFLICT(project_id) DO UPDATE SET workspace_id=excluded.workspace_id,folder_id=excluded.folder_id',id,workspaceId,folderId);
  });
  return projectLocation(owner,id);
}
export function visitProject(owner:string,id:string) {
  const location=projectLocation(owner,id);exec('UPDATE project_locations SET visited=? WHERE project_id=?',Date.now(),id);return location;
}
