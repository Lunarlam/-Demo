'use client';
import {useEffect,useRef} from 'react';
export function Tabs({value,onChange,items}:{value:string;onChange:(value:string)=>void;items:{id:string;label:React.ReactNode}[]}){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!Object.hasOwn(HTMLElement.prototype,'focusGroup'))void import('@microsoft/focusgroup-polyfill').then(({polyfill})=>{if(ref.current)polyfill(ref.current);});},[]);
 useEffect(()=>{const root=ref.current;for(const button of root?.querySelectorAll('button')||[]){button.toggleAttribute('focusgroupstart',button.dataset.value===value);}},[value]);
 return <div className="tabs" ref={ref} {...{'focusgroup':'tablist nomemory'}} aria-label="工作区面板">{items.map(item=><button type="button" id={'tab-'+item.id} key={item.id} data-value={item.id} aria-selected={value===item.id} onClick={()=>onChange(item.id)}>{item.label}</button>)}</div>;
}
