'use client';
import {FileCode2,Folder} from 'lucide-react';
import './source-files.css';
export function SourceFiles({paths,selected,onSelect,draft}:{paths:string[];selected:string;onSelect:(path:string)=>void;draft:boolean}){
 const ordered=[...paths].sort((a,b)=>{const left=a.includes('/'),right=b.includes('/');return left===right?a.localeCompare(b):left?1:-1;});
 return <nav className="file-tree" aria-label="源文件"><div><Folder size={14}/>{draft?'本轮草稿':'应用文件'}<span className="file-count">{paths.length}</span></div>{ordered.map((path,index)=>{
  const parts=path.split('/');const folders=parts.slice(0,-1);const previous=ordered[index-1]?.split('/').slice(0,-1)||[];
  return <div className="source-entry" key={path}>{folders.map((folder,depth)=>previous.slice(0,depth+1).join('/')!==folders.slice(0,depth+1).join('/')&&<span className="source-folder" key={depth} style={{paddingLeft:8+depth*12}}><Folder size={12} aria-hidden="true"/>{folder}</span>)}<button type="button" title={path} aria-label={'查看源文件 '+path} aria-current={path===selected?'page':undefined} onClick={()=>onSelect(path)} style={{paddingLeft:8+folders.length*12}}><FileCode2 size={13} aria-hidden="true"/><span>{parts.at(-1)}</span></button></div>;
 })}</nav>;
}
