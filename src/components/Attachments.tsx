'use client';
import {useRef,useState} from 'react';
import {Paperclip,FileText,Image as ImageIcon,X,LoaderCircle} from 'lucide-react';
import {attachmentAccept,maxAttachmentBytes,type AttachmentItem} from '../lib/attachments';
import './attachments.css';
export function useAttachments(){
 const [files,setFiles]=useState<AttachmentItem[]>([]),[uploading,setUploading]=useState(false),[error,setError]=useState('');
 const upload=async(list:FileList|null)=>{
  if(!list||uploading)return;setError('');const queue=Array.from(list);
  if(files.length+queue.length>4){setError('每次任务最多4个附件');return;}
  setUploading(true);
  try{for(const file of queue){if(!file.size||file.size>maxAttachmentBytes)throw new Error('单个附件最大2MB：'+file.name);const form=new FormData();form.set('file',file);const response=await fetch('/api/attachments',{method:'POST',body:form});const result=await response.json();if(!response.ok)throw new Error(result.error||'上传失败');setFiles(current=>[...current,result as AttachmentItem]);}}
  catch(e){setError(e instanceof Error?e.message:'上传失败');}finally{setUploading(false);}
 };
 return {files,uploading,error,upload,remove:(id:string)=>setFiles(current=>current.filter(file=>file.id!==id)),clear:()=>{setFiles([]);setError('');}};
}
export type AttachmentState=ReturnType<typeof useAttachments>;
export function AttachmentList({state,disabled}:{state:AttachmentState;disabled?:boolean}){
 return <>{state.files.length>0&&<ul className="attachment-list" aria-label="当前任务附件">{state.files.map(file=><li key={file.id}>{file.kind==='image'?<ImageIcon size={16} aria-hidden="true"/>:<FileText size={16} aria-hidden="true"/>}<span><strong>{file.name}</strong><small>{file.kind==='image'?'图片 · 需视觉模型':file.characters.toLocaleString()+' 字符'} · {Math.ceil(file.bytes/1024)} KB</small></span><button type="button" disabled={disabled||state.uploading} aria-label={'移除附件 '+file.name} onClick={e=>{state.remove(file.id);(e.currentTarget.closest('.composer')?.querySelector('.attachment-trigger') as HTMLButtonElement|null)?.focus();}}><X size={14}/></button></li>)}</ul>}{state.error&&<p className="attachment-error" role="alert">{state.error}</p>}{state.uploading&&<p className="attachment-progress" role="status">正在上传并解析文件…</p>}</>;
}
export function AttachmentButton({state,disabled}:{state:AttachmentState;disabled?:boolean}){
 const input=useRef<HTMLInputElement>(null);
 return <><input ref={input} className="attachment-file-input" type="file" multiple accept={attachmentAccept} aria-label="选择参考附件" disabled={disabled||state.uploading} onChange={e=>{void state.upload(e.target.files);e.target.value='';}}/><button className="attachment-trigger" type="button" aria-label="上传参考附件" title="图片、PDF、Word、文本或代码；每次最多4个，单文件2MB" disabled={disabled||state.uploading||state.files.length>=4} onClick={()=>input.current?.click()}>{state.uploading?<LoaderCircle size={15} className="spin"/>:<Paperclip size={15}/>}</button></>;
}
