'use client';
import {useEffect,useRef,useState} from 'react';
import {z} from 'zod';
import {api} from '../lib/api';
import type {Version} from '../lib/contracts';
const messageSchema=z.object({id:z.string().max(40),method:z.enum(['list','create','update','remove','ready','error','observe']),args:z.record(z.string(),z.unknown())}).strict();
export function Preview({version,projectId,refreshKey,onError,onReady,readOnly=false,runId}:{version:Version;projectId:string;refreshKey:number;onError:(s:string)=>void;onReady:()=>void;readOnly?:boolean;runId?:string}){
 const frame=useRef<HTMLIFrameElement>(null),port=useRef<MessagePort|null>(null),epoch=useRef(0),handlers=useRef({onError,onReady});handlers.current={onError,onReady};
 const [loaded,setLoaded]=useState(false);
 const reportObservation=(status:'ready'|'error',message:string,dom:string,nodes=0)=>{if(!runId||readOnly)return;void api('runs/'+runId+'/observe',{versionId:version.id,status,message,dom,nodes}).catch(()=>{});};
 useEffect(()=>()=>{epoch.current++;port.current?.close();},[]);
 const init=()=>{
  const instance=++epoch.current;port.current?.close();const channel=new MessageChannel();port.current=channel.port1;let count=0;let start=Date.now();let pending=0;
  channel.port1.onmessage=async event=>{
   if(instance!==epoch.current)return;
   if(Date.now()-start>1000){count=0;start=Date.now();}
   if(++count>50||pending>=12)return;
   let length=0;try{length=JSON.stringify(event.data).length;}catch{return;}if(length>16000)return;
   const parsed=messageSchema.safeParse(event.data);if(!parsed.success)return;const msg=parsed.data;pending++;
   try{
    let result:unknown=null;
    if(msg.method==='ready'){handlers.current.onReady();setLoaded(true);reportObservation('ready','','',0);}
    else if(msg.method==='error'){const text=typeof msg.args.message==='string'?msg.args.message.slice(0,2000):'未知运行错误';handlers.current.onError(text);reportObservation('error',text,'');}
    else if(msg.method==='observe'){const status=msg.args.status==='error'?'error':'ready';reportObservation(status,typeof msg.args.message==='string'?msg.args.message.slice(0,2000):'',typeof msg.args.dom==='string'?msg.args.dom.slice(0,1200):'',typeof msg.args.nodes==='number'?Math.max(0,Math.min(1000,msg.args.nodes)):0);}
    else {if(readOnly&&msg.method!=='list')throw new Error('项目缩略预览只读');result=await api('projects/'+projectId+'/data',{...msg.args,versionId:version.id,method:msg.method});}
    if(instance===epoch.current)channel.port1.postMessage({id:msg.id,result});
   }catch(e){if(instance===epoch.current)channel.port1.postMessage({id:msg.id,error:e instanceof Error?e.message:'数据操作失败'});}
   finally{pending--;}
  };
  channel.port1.start();
  // The fixed Runner is opaque. Transfer only to this iframe instance, never to a broadcast listener.
  frame.current?.contentWindow?.postMessage({type:'builder.init',js:version.artifact.js,css:version.artifact.css},'*',[channel.port2]);
 };
 return <div className="frame-wrap">{!loaded&&<div className="frame-loading">正在载入应用…</div>}<iframe key={version.id+'-'+refreshKey} ref={frame} src="/runner" sandbox="allow-scripts allow-forms" title={readOnly?"应用缩略预览":"生成应用预览"} tabIndex={readOnly?-1:undefined} loading={readOnly?"lazy":"eager"} onLoad={()=>{setLoaded(false);init();}}/></div>;
}
