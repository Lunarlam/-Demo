'use client';
import {useEffect,useId,useRef,useState,type CSSProperties,type KeyboardEvent,type ReactNode} from 'react';
import {Check,ChevronDown} from 'lucide-react';

interface SelectOption {value:string;label:string;disabled?:boolean;}
export function SelectField({id,label,value,options,onChange,disabled=false,icon}:{id?:string;label:string;value:string;options:SelectOption[];onChange:(value:string)=>void;disabled?:boolean;icon?:ReactNode}) {
 const generated=useId(),controlId=id||generated,listId=generated+'-options',anchor='--select-'+generated.replace(/[^a-zA-Z0-9]/g,'');
 const trigger=useRef<HTMLButtonElement>(null),list=useRef<HTMLDivElement>(null),typed=useRef({text:'',time:0});
 const [native,setNative]=useState(false),[open,setOpen]=useState(false),[active,setActive]=useState(0);
 const selected=options.findIndex(o=>o.value===value),enabled=options.map((o,i)=>o.disabled?-1:i).filter(i=>i>=0);
 useEffect(()=>{setNative('popover' in HTMLElement.prototype);},[]);
 const close=(restore=false)=>{if(restore)trigger.current?.focus();if(native&&list.current?.matches(':popover-open'))list.current.hidePopover();setOpen(false);};
 const place=()=>{
  if(CSS.supports('position-area','block-end')&&native)return;
  const r=trigger.current?.getBoundingClientRect(),node=list.current;if(!r||!node)return;
  const width=Math.min(r.width,innerWidth-24),height=Math.min(options.length*40+12,260,innerHeight-24);
  Object.assign(node.style,{left:Math.max(12,Math.min(r.left,innerWidth-width-12))+'px',top:Math.max(12,r.bottom+6+height>innerHeight-12?r.top-height-6:r.bottom+6)+'px',width:width+'px'});
 };
 const show=(index=selected>=0?selected:enabled[0])=>{
  if(disabled||!enabled.length)return;setActive(index);setOpen(true);place();if(native&&!list.current?.matches(':popover-open'))list.current?.showPopover();
 };
 useEffect(()=>{
  if(!open)return;
  const outside=(e:Event)=>{const t=e.target as Node;if(!list.current?.contains(t)&&!trigger.current?.contains(t))close();};
  const reposition=()=>place();
  document.addEventListener('pointerdown',outside);document.addEventListener('focusin',outside);window.addEventListener('resize',reposition);window.addEventListener('scroll',reposition,true);
  list.current?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({block:'nearest'});
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('focusin',outside);window.removeEventListener('resize',reposition);window.removeEventListener('scroll',reposition,true);};
 },[open,active]);
 useEffect(()=>{if(disabled)close();},[disabled]);
 const choose=(index:number)=>{const option=options[index];if(!option||option.disabled)return;close(true);if(option.value!==value)onChange(option.value);};
 const keyboard=(e:KeyboardEvent<HTMLButtonElement>)=>{
  if(!enabled.length)return;
  if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();close(true);return;}
  if(e.key==='Tab'){close();return;}
  if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
   e.preventDefault();const direction=e.key==='ArrowUp'?-1:1,pos=enabled.indexOf(active);
   const next=e.key==='Home'?enabled[0]:e.key==='End'?enabled.at(-1)!:!open?(selected>=0?selected:enabled[0]):enabled[(pos+direction+enabled.length)%enabled.length];
   show(next);return;
  }
  if((e.key==='Enter'||e.key===' ')&&open){e.preventDefault();choose(active);return;}
  if(e.key.length===1&&e.key!==' '&&!e.metaKey&&!e.ctrlKey&&!e.altKey){
   const now=Date.now();typed.current={text:(now-typed.current.time<650?typed.current.text:'')+e.key.toLocaleLowerCase(),time:now};
   const match=enabled.find(i=>options[i].label.toLocaleLowerCase().startsWith(typed.current.text));if(match!==undefined){e.preventDefault();show(match);}
  }
 };
 return <div className="select-field">
  <button ref={trigger} id={controlId} type="button" role="combobox" aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} aria-activedescendant={open?listId+'-'+active:undefined} disabled={disabled} className="select-field-trigger" style={{anchorName:anchor} as CSSProperties} onKeyDown={keyboard} onClick={()=>open?close(true):show()}>{icon&&<span className="select-field-leading" aria-hidden="true">{icon}</span>}<span className="select-field-value">{options[selected]?.label||'请选择'}</span><ChevronDown size={15} className="select-field-chevron" aria-hidden="true"/></button>
  <div ref={list} id={listId} className="select-field-list" role="listbox" aria-label={label+'选项'} popover={native?'auto':undefined} hidden={!native&&!open} style={{positionAnchor:anchor} as CSSProperties} onToggle={e=>setOpen((e.nativeEvent as ToggleEvent).newState==='open')} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);}}}>
   {options.map((option,index)=><button type="button" id={listId+'-'+index} key={option.value} role="option" aria-selected={option.value===value} aria-disabled={option.disabled||undefined} disabled={option.disabled} tabIndex={-1} data-active={active===index} onPointerMove={()=>{if(!option.disabled)setActive(index);}} onClick={()=>choose(index)}><span>{option.label}</span><span className="select-check" aria-hidden="true">{option.value===value&&<Check size={15}/>}</span></button>)}
  </div>
 </div>;
}
