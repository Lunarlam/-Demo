'use client';
import {useEffect,useId,useRef,useState} from 'react';
import Link from 'next/link';
import {ArrowRightLeft,ChevronRight,Folder,Layers,Pencil,X} from 'lucide-react';
import {SelectField} from './SelectField';
import {api} from '../lib/api';
import {useNavigation} from './AppShell';
import type {NavigationState,ProjectLocation} from '../lib/navigation';

export function ProjectNavigation({id,title,busy,onChange}:{id:string;title:string;busy:boolean;onChange:()=>void}) {
 const {data,href,refresh}=useNavigation();
 const location=data?.projects.find(p=>p.id===id);
 const dialog=useRef<HTMLDialogElement>(null),label=useId();
 const [name,setName]=useState(title),[spaceId,setSpaceId]=useState(''),[folderId,setFolderId]=useState(''),[target,setTarget]=useState<NavigationState|null>(null),[saving,setSaving]=useState(false),[error,setError]=useState('');
 const fetchSeq=useRef(0);
 useEffect(()=>{if(!spaceId)return;const seq=++fetchSeq.current;void api<NavigationState>('navigation?workspace='+encodeURIComponent(spaceId)).then(s=>{if(seq===fetchSeq.current)setTarget(s);}).catch(e=>setError(e.message));},[spaceId]);
 const open=()=>{setName(title);setSpaceId(location?.workspace_id||data?.current.id||'');setFolderId(location?.folder_id||'');setTarget(null);setError('');dialog.current?.showModal();};
 const save=async()=>{
  if(saving)return;setSaving(true);setError('');
  try{
   await api<ProjectLocation>('projects/'+id+'/move',{workspaceId:spaceId,folderId:folderId||null});
   if(name.trim()!==title)await api('projects/'+id+'/rename',{name});
   await refresh();onChange();dialog.current?.close();
  }catch(e){setError(e instanceof Error?e.message:'保存失败');}finally{setSaving(false);}
 };
 return <div className="project-navigation"><nav className="space-breadcrumb" aria-label="项目位置"><Link href={href()}>{location?.workspace_name||data?.current.name||'空间'}</Link>{location?.folder_id&&<><ChevronRight size={12}/><Link href={href('projects',location.folder_id)}>{location.folder_name}</Link></>}<ChevronRight size={12}/></nav><span className="project-title-text" title={title}>{title}</span><button type="button" aria-label="项目位置与名称" disabled={!data} onClick={open}><ArrowRightLeft size={13}/><span>整理</span></button>
  <dialog ref={dialog} className="navigation-editor" aria-labelledby={label}><header><h2 id={label}>整理项目</h2><form method="dialog"><button type="submit" aria-label="关闭项目整理"><X size={18}/></button></form></header><form onSubmit={e=>{e.preventDefault();void save();}}><label htmlFor={label+'-name'}>项目名称</label><input id={label+'-name'} autoFocus required maxLength={60} value={name} onChange={e=>setName(e.target.value)} disabled={saving}/><label htmlFor={label+'-space'}>所属空间</label><SelectField id={label+'-space'} label="所属空间" value={spaceId} disabled={saving||busy} icon={<Layers size={16}/>} options={(data?.spaces||[]).map(s=>({value:s.id,label:s.name}))} onChange={value=>{setSpaceId(value);setFolderId('');setTarget(null);}}/>{busy&&<p>任务运行中可以改名或同空间移动文件夹；跨空间移动需等待任务结束。</p>}<label htmlFor={label+'-folder'}>文件夹</label><SelectField id={label+'-folder'} label="文件夹" value={folderId} disabled={saving||!target||target.current.id!==spaceId} icon={<Folder size={16}/>} options={[{value:'',label:'不归入文件夹'},...(target?.folders||[]).map(f=>({value:f.id,label:f.name}))]} onChange={setFolderId}/><p><Pencil size={12}/> 移动和改名只改变组织位置，不改变项目链接、源码路径、版本或业务数据。</p>{error&&<p className="side-error" role="alert">{error}</p>}<footer><button type="button" className="outline-button" onClick={()=>dialog.current?.close()}>取消</button><button type="submit" className="primary-button" disabled={saving||!target||target.current.id!==spaceId}>{saving?'保存中…':'保存'}</button></footer></form></dialog>
 </div>;
}
