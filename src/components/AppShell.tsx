'use client';
import {createContext,useContext,useCallback,useEffect,useId,useRef,useState,type ReactNode} from 'react';
import Link from 'next/link';
import {usePathname,useRouter,useSearchParams} from 'next/navigation';
import {Check,ChevronDown,ChevronRight,Folder,FolderPlus,Home,LayoutGrid,Menu,Orbit,PanelLeftClose,PanelLeftOpen,Pencil,Plus,Trash2,X} from 'lucide-react';
import {api} from '../lib/api';
import type {NavigationState,ProjectFolder,Space,ProjectLocation} from '../lib/navigation';
import './navigation.css';
import {SelectField} from './SelectField';

interface NavContext {data:NavigationState|null;view:string;folderId:string|null;refresh:()=>Promise<void>;href:(view?:string,folderId?:string|null)=>string;}
const NavigationContext=createContext<NavContext|null>(null);
export function useNavigation(){const n=useContext(NavigationContext);if(!n)throw new Error('Navigation provider missing');return n;}
const homeHref=(spaceId:string,view='home',folderId:string|null=null)=>'/?'+new URLSearchParams({workspace:spaceId,...(view!=='home'?{view}:{}),...(folderId?{folder:folderId}:{})}).toString();
type Edit={kind:'space-create'|'space-rename'|'folder-create'|'folder-rename'|'folder-delete';id?:string;name:string;workspaceId?:string};

export function AppShell({children}:{children:ReactNode}){
 const pathname=usePathname(),search=useSearchParams(),router=useRouter();
 const requested=search.get('workspace'),folderId=search.get('folder'),view=search.get('view')||'home';
 const projectId=pathname.startsWith('/projects/')?pathname.split('/')[2]:null;
 const [data,setData]=useState<NavigationState|null>(null),[error,setError]=useState(''),[collapsed,setCollapsed]=useState(false),[expanded,setExpanded]=useState<Record<string,boolean>>({}),[mobileOpen,setMobileOpen]=useState(false);
 const [edit,setEdit]=useState<Edit|null>(null),[name,setName]=useState(''),[saving,setSaving]=useState(false),[editError,setEditError]=useState('');
 const drawer=useRef<HTMLDialogElement>(null),editor=useRef<HTMLDialogElement>(null),seq=useRef(0),toggleRef=useRef<HTMLButtonElement>(null),mobileCloseRef=useRef<HTMLButtonElement>(null),drawerId=useId(),editTitle=useId(),nameId=useId();
 const reload=useCallback(async()=>{
  const ticket=++seq.current;let target=requested;
  if(projectId){const location=await api<ProjectLocation>('projects/'+projectId+'/location');target=location.workspace_id;}
  const result=await api<NavigationState>('navigation'+(target?'?workspace='+encodeURIComponent(target):''));
  if(ticket===seq.current){setData(result);setError('');}
 },[requested,projectId]);
 useEffect(()=>{void reload().catch(e=>setError(e.message));return()=>{seq.current++;};},[reload]);
 useEffect(()=>{if(!projectId)return;void api('projects/'+projectId+'/visit',{}).then(()=>reload()).catch(e=>setError(e.message));},[projectId]);
 useEffect(()=>{try{setCollapsed(localStorage.getItem('forma.sidebar.collapsed')==='1');}catch{}},[]);
 useEffect(()=>{drawer.current?.close();setMobileOpen(false);},[pathname,requested,view,folderId]);
 useEffect(()=>{const media=matchMedia('(min-width: 901px)');const resize=()=>{if(media.matches){drawer.current?.close();setMobileOpen(false);}};media.addEventListener('change',resize);return()=>media.removeEventListener('change',resize);},[]);
 const href=useCallback((v='home',f:string|null=null)=>data?homeHref(data.current.id,v,f):'/',[data]);
 const switchSpace=(id:string)=>{seq.current++;setData(previous=>{const current=previous?.spaces.find(s=>s.id===id);return previous&&current?{...previous,current,folders:[],projects:[],recent:[]}:previous;});router.push(homeHref(id));};
 const openEdit=(e:Edit)=>{drawer.current?.close();setMobileOpen(false);setEdit(e);setName(e.name);setEditError('');editor.current?.showModal();};
 const save=async()=>{
  if(!edit||!data||saving)return;setSaving(true);setEditError('');
  try{
   let newSpace:Space|null=null;
   if(edit.kind==='space-create')newSpace=await api<Space>('spaces',{name});
   if(edit.kind==='space-rename')await api('spaces/'+edit.id+'/rename',{name});
   const workspaceId=edit.workspaceId||data.current.id;
   if(edit.kind==='folder-create')await api('folders',{workspaceId,name});
   if(edit.kind==='folder-rename')await api('folders/'+edit.id+'/rename',{workspaceId,name});
   if(edit.kind==='folder-delete')await api('folders/'+edit.id+'/delete',{workspaceId});
   editor.current?.close();
   if(newSpace)router.push(homeHref(newSpace.id));
   else{if(edit.kind==='folder-delete'&&folderId===edit.id)router.push(href('projects'));await reload();}
  }catch(e){setEditError(e instanceof Error?e.message:'操作失败');}finally{setSaving(false);}
 };
 const toggle=()=>{setCollapsed(v=>{try{localStorage.setItem('forma.sidebar.collapsed',v?'0':'1');}catch{}return !v;});};
 const side=(mobile=false)=><>
  <div className="side-brand"><Link href={href()} aria-label="Forma 首页"><Orbit size={23}/><strong>forma<span>.</span></strong></Link>{mobile?<button ref={mobileCloseRef} type="button" aria-label="关闭导航" onClick={()=>drawer.current?.close()}><X size={18}/></button>:<button type="button" aria-label={collapsed?'展开侧栏':'收起侧栏'} onClick={toggle}>{collapsed?<PanelLeftOpen size={17}/>:<PanelLeftClose size={17}/>}</button>}</div>
  <div className="space-selector"><SelectField label="切换空间" value={data?.current.id||''} disabled={!data} icon={<span className="space-avatar">{data?.current.name.slice(0,1)||'F'}</span>} options={data?data.spaces.map(s=>({value:s.id,label:s.name})):[{value:'',label:'载入空间…'}]} onChange={switchSpace}/></div>
  <div className="space-actions"><button type="button" disabled={!data} onClick={()=>openEdit({kind:'space-create',name:''})}><Plus size={12}/>新建空间</button><button type="button" aria-label="重命名当前空间" disabled={!data} onClick={()=>data&&openEdit({kind:'space-rename',id:data.current.id,name:data.current.name})}><Pencil size={12}/></button></div>
  <nav className="side-links" aria-label="空间导航"><Link href={href()} aria-current={!projectId&&view==='home'?'page':undefined}><Home size={18}/><span>首页</span></Link><Link href={href('projects')} aria-current={!projectId&&view==='projects'&&!folderId?'page':undefined}><LayoutGrid size={18}/><span>项目</span><small>{data?.projects.length||0}</small></Link></nav>
  <div className="side-scroll"><div className="side-section-heading"><span>文件夹</span><button type="button" aria-label="创建文件夹" disabled={!data} onClick={()=>data&&openEdit({kind:'folder-create',name:'',workspaceId:data.current.id})}><Plus size={16}/></button></div>
   {data?.folders.map(f=>{const items=data.projects.filter(p=>p.folder_id===f.id),open=expanded[f.id]??(folderId===f.id||items.some(p=>p.id===projectId));return <div className="side-folder" key={f.id}><div className={'side-folder-row'+(folderId===f.id?' current':'')}><button type="button" className="folder-toggle" aria-label={(open?'折叠':'展开')+f.name} aria-expanded={open} onClick={()=>setExpanded(v=>({...v,[f.id]:!open}))}>{open?<ChevronDown size={12}/>:<ChevronRight size={12}/>}</button><Link href={href('projects',f.id)}><Folder size={15}/><span>{f.name}</span><small>{items.length}</small></Link><button type="button" aria-label={'重命名文件夹 '+f.name} onClick={()=>openEdit({kind:'folder-rename',id:f.id,name:f.name,workspaceId:f.workspace_id})}><Pencil size={12}/></button><button type="button" aria-label={'删除文件夹 '+f.name} onClick={()=>openEdit({kind:'folder-delete',id:f.id,name:f.name,workspaceId:f.workspace_id})}><Trash2 size={12}/></button></div>{open&&<div className="side-folder-items">{items.map(p=><Link href={'/projects/'+p.id} aria-current={projectId===p.id?'page':undefined} key={p.id}>{p.title}</Link>)}{!items.length&&<span>还没有项目</span>}</div>}</div>;})}
   <button type="button" className="side-create-folder" disabled={!data} onClick={()=>data&&openEdit({kind:'folder-create',name:'',workspaceId:data.current.id})}><FolderPlus size={16}/><span>创建文件夹</span></button>
   <div className="side-section-heading recent-heading"><span>最近打开</span></div><nav className="side-recent" aria-label="最近项目">{data?.recent.map(p=><Link href={'/projects/'+p.id} key={p.id} title={p.title} aria-current={projectId===p.id?'page':undefined}>{p.title}</Link>)}{data&&!data.recent.length&&<p>打开项目后会出现在这里</p>}</nav>
  </div>
  <div className="side-footer"><span className="space-status"/><span>会话隔离 · 本地持久化</span></div>
  {error&&<p className="side-error" role="alert">{error}<button onClick={()=>void reload().catch(e=>setError(e.message))}>重试</button></p>}
 </>;
 return <NavigationContext.Provider value={{data,view,folderId,refresh:reload,href}}><div className={'app-shell'+(collapsed?' sidebar-collapsed':'')}>
  <aside className="app-sidebar">{side()}</aside><div className="app-content"><button ref={toggleRef} type="button" className="mobile-navigation-trigger" aria-label="打开导航" aria-controls={drawerId} aria-expanded={mobileOpen} onClick={()=>{drawer.current?.showModal();mobileCloseRef.current?.focus();setMobileOpen(true);}}><Menu size={20}/></button>{children}</div>
  <dialog ref={drawer} id={drawerId} className="navigation-drawer" aria-label="空间与项目导航" onClose={()=>{setMobileOpen(false);toggleRef.current?.focus();}} onClick={e=>{if(e.target===e.currentTarget)drawer.current?.close();}}><div className="mobile-sidebar">{side(true)}</div></dialog>
  <dialog ref={editor} className="navigation-editor" aria-labelledby={editTitle} onClose={()=>{setName('');setEditError('');}}><header><h2 id={editTitle}>{edit?.kind==='space-create'?'新建空间':edit?.kind==='space-rename'?'重命名空间':edit?.kind==='folder-create'?'创建文件夹':edit?.kind==='folder-rename'?'重命名文件夹':'删除文件夹'}</h2><form method="dialog"><button aria-label="关闭编辑" type="submit"><X size={18}/></button></form></header><form onSubmit={e=>{e.preventDefault();void save();}}>{edit?.kind==='folder-delete'?<p>删除「{edit.name}」后，里面的项目会保留在当前空间，源码、数据与运行任务不变。</p>:<><label htmlFor={nameId}>名称</label><input id={nameId} autoFocus required maxLength={60} value={name} onChange={e=>setName(e.target.value)} disabled={saving}/></>}{editError&&<p className="side-error" role="alert">{editError}</p>}<footer><button type="button" className="outline-button" onClick={()=>editor.current?.close()}>取消</button><button type="submit" disabled={saving} className="primary-button">{saving?'保存中…':edit?.kind==='folder-delete'?'删除文件夹':'保存'}</button></footer></form></dialog>
 </div></NavigationContext.Provider>;
}
