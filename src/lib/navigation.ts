import {z} from 'zod';
import type {Project} from './contracts';

export interface Space {id:string; name:string; is_default:number; created:number;}
export interface ProjectFolder {id:string; workspace_id:string; name:string; created:number;}
export interface ProjectLocation {workspace_id:string; folder_id:string|null; workspace_name:string; folder_name:string|null; visited:number;}
export type LocatedProject = Project & ProjectLocation;
export interface NavigationState {
  spaces:Space[];
  current:Space;
  folders:ProjectFolder[];
  projects:LocatedProject[];
  recent:LocatedProject[];
}
export const navigationName=z.string().trim().min(1,'名称不能为空').max(60,'名称最多 60 字').refine(v=>!/[\u0000-\u001f\u007f]/.test(v),'名称不能包含控制字符');
export const locationInput=z.object({workspaceId:z.string().uuid(),folderId:z.string().uuid().nullable().optional().default(null)}).strict();
