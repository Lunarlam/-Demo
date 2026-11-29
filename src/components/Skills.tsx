'use client';
import {useCallback,useEffect,useId,useRef,useState} from 'react';
import {BookOpen,Check,Search,Upload,X} from 'lucide-react';
import {skillCatalog,skillSelectionSchema,type SkillId,type SkillItem} from '../lib/skills';
import {api} from '../lib/api';
import './skills.css';
export function useSkills(){
 const [selected,setSelected]=useState<SkillId[]>([]),[catalog,setCatalog]=useState<SkillItem[]>(skillCatalog.map(skill=>({...skill,reviewed:true})));
 const refresh=useCallback(async()=>{const items=await api<SkillItem[]>('skills');setCatalog(items);setSelected(ids=>ids.filter(id=>items.some(skill=>skill.id===id)));},[]);
 useEffect(()=>{try{const saved=sessionStorage.getItem('forma.skills.v2');if(saved){const parsed=skillSelectionSchema.safeParse(JSON.parse(saved));if(parsed.success)setSelected(parsed.data);}}catch{}void refresh().catch(()=>{});},[refresh]);
 const choose=(ids:SkillId[])=>{setSelected(ids);try{sessionStorage.setItem('forma.skills.v2',JSON.stringify(ids));}catch{}};
 return [selected,choose,catalog,refresh] as const;
}
export function SkillTags({selected,catalog,onChange,disabled}:{selected:SkillId[];catalog:SkillItem[];onChange:(ids:SkillId[])=>void;disabled?:boolean}){
 if(!selected.length)return null;
 return <div className="skill-tags" aria-label="指定 Skills">{selected.map(id=><button type="button" key={id} disabled={disabled} aria-label={'移除 Skill '+(catalog.find(skill=>skill.id===id)?.name||id)} onClick={e=>{onChange(selected.filter(value=>value!==id));(e.currentTarget.closest('.composer')?.querySelector('.skills-trigger') as HTMLButtonElement|null)?.focus();}}><BookOpen size={13} aria-hidden="true"/>{catalog.find(skill=>skill.id===id)?.name||id}<X size={12} aria-hidden="true"/></button>)}</div>;
}
export function Skills({selected,catalog,onChange,onRefresh,disabled}:{selected:SkillId[];catalog:SkillItem[];onChange:(ids:SkillId[])=>void;onRefresh:()=>Promise<void>;disabled?:boolean}){
 const picker=useRef<HTMLDialogElement>(null),importDialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),search=useRef<HTMLInputElement>(null);
 const id=useId(),importTitle=useId();const [query,setQuery]=useState(''),[nativePopover,setNativePopover]=useState(true),[content,setContent]=useState(''),[error,setError]=useState(''),[saving,setSaving]=useState(false);
 useEffect(()=>{setNativePopover('popover' in HTMLElement.prototype);},[]);
 const closePicker=()=>{if(nativePopover)picker.current?.hidePopover();else picker.current?.close();trigger.current?.focus();};
 const place=()=>{const r=trigger.current?.getBoundingClientRect(),node=picker.current;if(!r||!node)return;const width=Math.min(420,innerWidth-32),height=Math.min(440,innerHeight-32);node.style.setProperty('--picker-left',Math.max(16,Math.min(r.left,innerWidth-width-16))+'px');node.style.setProperty('--picker-top',Math.max(16,Math.min(r.bottom+8+height<=innerHeight-16?r.bottom+8:r.top-height-8,innerHeight-height-16))+'px');};
 const visible=catalog.filter(skill=>(skill.name+' '+skill.description).toLocaleLowerCase().includes(query.toLocaleLowerCase()));
 const save=async()=>{setSaving(true);setError('');try{await api<SkillItem>('skills',{content});await onRefresh();setContent('');importDialog.current?.close();}catch(e){setError(e instanceof Error?e.message:'导入失败');}finally{setSaving(false);}};
 return <>
  <button ref={trigger} className="skills-trigger" type="button" popoverTarget={nativePopover?id:undefined} aria-label={selected.length?'Skills，已指定 '+selected.length+' 个':'Skills，自动按需加载'} title={selected.length?'已指定 '+selected.length+' 个技能':'默认由 Agent 按需加载技能'} disabled={disabled} onClick={()=>{setQuery('');setError('');place();if(!nativePopover){picker.current?.showModal();search.current?.focus();}}}><BookOpen size={15} aria-hidden="true"/>Skills{selected.length>0&&<span aria-hidden="true">{selected.length}</span>}</button>
  <dialog ref={picker} id={id} popover={nativePopover?'auto':undefined} className="skills-picker" aria-label="可用 Skills" onToggle={e=>{if((e.nativeEvent as ToggleEvent).newState==='open')search.current?.focus();}}>
   <header><label className="skills-search"><Search size={16} aria-hidden="true"/><input ref={search} type="search" aria-label="搜索技能" placeholder="搜索技能" value={query} onChange={e=>setQuery(e.target.value)}/></label><button type="button" aria-label="关闭技能目录" onClick={closePicker}><X size={16}/></button></header>
   <p>默认只提供目录，Agent 按需读取正文。点选即指定本次使用。</p>
   <ul>{visible.map(skill=><li key={skill.id}><button type="button" aria-pressed={selected.includes(skill.id)} onClick={()=>{onChange(selected.includes(skill.id)?selected.filter(value=>value!==skill.id):[...selected,skill.id]);closePicker();}}><span className="skill-avatar" aria-hidden="true">{skill.name.slice(0,1)}</span><span><strong>{skill.name}</strong><span>{skill.description}</span><small>{skill.source}</small></span>{selected.includes(skill.id)&&<Check size={16} aria-hidden="true"/>}</button></li>)}</ul>
   {!visible.length&&<p role="status">没有匹配的技能</p>}
   {error&&<p role="alert">{error}</p>}
   <footer><button type="button" onClick={()=>{closePicker();setError('');setContent('');importDialog.current?.showModal();}}><Upload size={15} aria-hidden="true"/>导入技能</button>{selected.length>0&&<button type="button" onClick={()=>{onChange([]);closePicker();}}>恢复自动</button>}</footer>
  </dialog>
  <dialog ref={importDialog} className="skills-import" aria-labelledby={importTitle} onClose={()=>trigger.current?.focus()}>
   <header><h2 id={importTitle}>导入 Skill</h2><form method="dialog"><button type="submit" aria-label="关闭导入"><X size={18}/></button></form></header>
   <p>上传或粘贴带 name / description 前置元数据的 SKILL.md，最多12,000字符。仅保存文档，不运行脚本、不安装依赖；导入内容未经过审查，请勿包含密钥。</p>
   <label>选择 SKILL.md<input type="file" accept=".md,text/markdown,text/plain" disabled={saving} onChange={async e=>{const file=e.target.files?.[0];if(!file)return;setError('');if(file.size>48000){setError('文件过大');return;}try{setContent(await file.text());}catch{setError('无法读取文件');}}}/></label>
   <label>Skill 文档<textarea aria-label="Skill 文档" value={content} maxLength={12000} onChange={e=>setContent(e.target.value)} placeholder={'---\nname: my-skill\ndescription: 何时使用这个技能\n---\n具体指引…'} rows={10}/></label>
   {error&&<p role="alert">{error}</p>}
   <footer><span>仅当前会话可用；导入后在目录中点选。</span><button type="button" disabled={saving||!content.trim()} onClick={()=>void save()}>{saving?'导入中…':'保存技能'}</button></footer>
  </dialog>
 </>;
}
