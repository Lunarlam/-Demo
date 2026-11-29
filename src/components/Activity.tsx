'use client';
import {useEffect,useState} from 'react';
import {Brain,Check,CheckCircle2,ChevronDown,Clock,FileCode2,FileSearch,Files,Flag,LoaderCircle,Terminal,Trash2,Wrench,XCircle} from 'lucide-react';
import type {Run,RunEvent} from '../lib/contracts';
import './activity.css';
const statusNames:Record<string,string>={queued:'等待 Worker 接单',chatting:'轻量回复',planning:'规划需求',generating:'生成应用代码',validating:'独立验证代码',repairing:'修复构建错误',completed:'版本已保存',failed:'任务失败',cancelled:'任务已停止'};
const tools={list_files:{title:'查看项目文件',icon:Files},read_files:{title:'读取文件',icon:FileSearch},write_files:{title:'编写文件',icon:FileCode2},delete_files:{title:'删除草稿文件',icon:Trash2},build_preview:{title:'类型检查与预览构建',icon:Wrench},finish:{title:'提交最终验证',icon:Flag},plan:{title:'确认需求规划',icon:CheckCircle2},observe_runtime:{title:'读取运行态观察',icon:Brain},commit:{title:'提交 ReAct 版本',icon:Flag}};
type State='done'|'working'|'failed'|'stopped';
const format=(value:unknown)=>JSON.stringify(value,null,2);
export function formatDuration(ms:number){const seconds=Math.max(0,ms)/1000;return seconds<60?seconds.toFixed(1)+'s':Math.floor(seconds/60)+'分 '+Math.floor(seconds%60)+'秒';}
function Code({value,label}:{value:unknown;label:string}){return <pre tabIndex={0} role="region" aria-label={label}><code>{typeof value==='string'?value:format(value)}</code></pre>;}
function paths(event:RunEvent,end?:RunEvent){
 const input=event.payload.input as {paths?:unknown;files?:{path:string}[]}|undefined;
 const output=end?.payload.output as {paths?:unknown;updated?:unknown;deleted?:unknown}|undefined;
 const value=input?.paths||input?.files?.map(f=>f.path)||output?.paths||output?.updated||output?.deleted||event.payload.paths;
 return Array.isArray(value)?value.map(String):[];
}
function Result({value}:{value:unknown}){
 if(value===undefined)return <p className="activity-hint">此历史记录未保存详细结果。</p>;
 if(value&&typeof value==='object'&&!Array.isArray(value)){
  const data=value as Record<string,unknown>;
  const files=data.paths||data.updated||data.deleted;
  if(Array.isArray(files))return <div className="tool-files">{files.map((p,i)=><div key={i}><FileCode2 size={13} aria-hidden="true"/><code>{String(p)}</code><span>{data.updated?'已写入':data.deleted?'已删除':'文件'}</span></div>)}</div>;
  if(data.types===true&&data.build===true)return <div className="tool-checks"><span><CheckCircle2 size={14} aria-hidden="true"/>TypeScript 类型检查通过</span><span><CheckCircle2 size={14} aria-hidden="true"/>预览构建通过</span><small>业务功能仍需在预览中验收</small></div>;
 }
 return <Code value={value} label="工具执行结果"/>;
}
function Indicator({state}:{state:State}){return <span className={'step-dot '+state} aria-hidden="true">{state==='working'?<LoaderCircle size={12} className="spin"/>:state==='failed'?<XCircle size={13}/>:state==='stopped'?<Clock size={12}/>:<Check size={12}/>}</span>;}
export function Activity({events,run,onOpenFile}:{events:RunEvent[];run?:Run;onOpenFile?:(path:string)=>void}){
 const ordered=[...events].sort((a,b)=>a.seq-b.seq);
 const lastStatus=String(ordered.filter(e=>e.type==='run.status').at(-1)?.payload.status||run?.status||'queued');
 const finished=['completed','failed','cancelled'].includes(lastStatus);
 const [now,setNow]=useState(0);
 useEffect(()=>{if(finished)return;setNow(Date.now());const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer);},[finished]);
 const terminalEvent=ordered.find(e=>e.type==='run.status'&&['completed','failed','cancelled'].includes(String(e.payload.status)));
 const endTime=terminalEvent?.created||ordered.at(-1)?.created||run?.created||0;
 const clock=finished?endTime:now||endTime;
 const started=run?.created||ordered[0]?.created||clock;
 const consumed=new Set<number>();
 const match=(start:RunEvent,type:string)=>{
  const nextStart=ordered.find(e=>e.seq>start.seq&&e.type===start.type);
  return ordered.find(e=>e.seq>start.seq&&e.type===type&&(start.payload.callId?e.payload.callId===start.payload.callId:(!nextStart||e.seq<nextStart.seq)));
 };
 const entries=ordered.flatMap(e=>{
  if(consumed.has(e.seq)||['model.usage','model.failed','model.progress','version.created','builder.ready'].includes(e.type))return [];
  let end:RunEvent|undefined;
  if(e.type==='tool.started')end=match(e,'tool.completed');
  if(e.type==='model.started')end=match(e,'model.usage')||match(e,'model.failed');
  if(end)consumed.add(end.seq);
  if(!['tool.started','tool.completed','model.started','run.status','plan.ready','plan.invalid','model.retry','validation.report','workspace.prepared','context.loaded','skills.loaded','assistant.summary','react.thought','react.action','react.observation','react.final','runtime.observation','runtime.observation.loaded'].includes(e.type))return [];
  let state:State='done';
  if(e.type==='tool.started'||e.type==='model.started')state=end?(end.payload.ok===false||end.type==='model.failed'||end.payload.truncated?'failed':'done'):finished?(lastStatus==='cancelled'?'stopped':'failed'):'working';
  else if(e.type==='run.status'){
   end=ordered.find(x=>x.seq>e.seq&&x.type==='run.status');
   state=e.payload.status==='failed'?'failed':e.payload.status==='cancelled'?'stopped':e.payload.status==='completed'||end?'done':'working';
  }else if(e.type==='tool.completed'&&e.payload.ok===false||e.type==='plan.invalid'||e.type==='validation.report'&&!e.payload.build||e.type==='react.observation'&&e.payload.ok===false||e.type==='runtime.observation'&&e.payload.status==='error')state='failed';
  return [{event:e,end,state}];
 });
 const completed=entries.filter(e=>e.state!=='working').length;
 const toolCount=ordered.filter(e=>e.type==='tool.started').length;
 const tokens=ordered.filter(e=>e.type==='model.usage').reduce((n,e)=>n+Number(e.payload.tokens||0),0);
 return <details className="activity" open><summary><span><Terminal size={14} aria-hidden="true"/>{finished?'已处理':'正在处理'} {completed} 步</span><span className="activity-total"><Clock size={12} aria-hidden="true"/>{finished?'用时':'已用时'} {formatDuration(clock-started)}<ChevronDown size={14} aria-hidden="true"/></span></summary><div className="activity-meta">{toolCount} 次工具调用{tokens>0&&' · '+tokens.toLocaleString('en-US')+' tokens'}<span>真实执行记录</span></div><ol className="activity-items">{entries.map(({event:e,end,state},index)=>{
  const duration=formatDuration((end?.created||clock)-e.created);
  const stateText=state==='done'?'已完成':state==='working'?'进行中':state==='stopped'?'已停止':'失败';
  let content;
  if(e.type==='tool.started'||e.type==='tool.completed'){
   const result=e.type==='tool.completed'?e:end;
   const name=String(e.payload.name),tool=tools[name as keyof typeof tools],Icon=tool?.icon||Terminal;
   const files=paths(e,result);
   content=<details className={'tool-card '+state}><summary><Icon size={15} aria-hidden="true"/><span className="tool-title"><b>{tool?.title||name}</b>{files.length?<span className="step-paths">{files.map(p=><code key={p}>{p}</code>)}</span>:<small>{name}</small>}</span><span className="tool-state">{stateText}<time>{e.type==='tool.started'?duration:'历史耗时未记录'}</time></span><ChevronDown size={13} aria-hidden="true"/></summary><div className="tool-card-body">{!!files.length&&onOpenFile&&<div className="file-shortcuts">{files.map(p=><button type="button" key={p} onClick={()=>onOpenFile(p)}><FileCode2 size={13} aria-hidden="true"/>查看 {p}</button>)}</div>}<section><h4>调用参数</h4>{e.payload.input===undefined?<p className="activity-hint">历史记录未保存参数。</p>:<Code value={e.payload.input} label="工具调用参数"/>}</section><section><h4>执行结果</h4>{result?<Result value={result.payload.output??(result.payload.error?{error:result.payload.error}:result.payload.paths?{updated:result.payload.paths}:undefined)}/>:<p className="activity-hint">{finished?'任务已结束，此调用没有完成结果。':'正在执行工具…'}</p>}</section></div></details>;
  }else if(e.type==='model.started'){
   const progress=ordered.filter(x=>x.type==='model.progress'&&x.payload.callId===e.payload.callId).at(-1);
   const thinking=e.payload.reasoning==='high'?'深度思考':e.payload.reasoning==='low'?'轻量思考':'模型响应';
   const label=end?.payload.truncated?'输出被截断':end?.type==='model.failed'?'模型请求失败':state==='working'?(progress?.payload.phase==='output'?'正在生成工具参数与代码':'正在等待模型输出'):thinking+'完成';
   content=<details className={'model-call '+state}><summary><Brain size={15} aria-hidden="true"/><span className="tool-title"><b>{label}</b><small>{String(e.payload.model)} · {thinking}{progress&&Number(progress.payload.characters)>0?' · 已接收 '+Number(progress.payload.characters).toLocaleString('en-US')+' 字符':''}</small></span><span className="tool-state">{end&&end.type!=='model.failed'?Number(end.payload.tokens||0).toLocaleString('en-US')+' tokens':stateText}<time>{duration}</time></span><ChevronDown size={13} aria-hidden="true"/></summary><div className="model-call-body"><dl><div><dt>单次输出预算</dt><dd>{e.payload.limit?Number(e.payload.limit).toLocaleString('en-US')+' tokens':'历史未记录'}</dd></div><div><dt>输入 / 输出</dt><dd>{end?Number(end.payload.input||0).toLocaleString('en-US')+' / '+Number(end.payload.output||0).toLocaleString('en-US'):'等待响应'}</dd></div><div><dt>推理 tokens</dt><dd>{end?Number(end.payload.reasoningTokens||0).toLocaleString('en-US'):'等待响应'}</dd></div><div><dt>耗时</dt><dd>{duration}</dd></div></dl>{!!end?.payload.error&&<p className="activity-error">{String(end.payload.error)}</p>}<p className="activity-hint">代码在完整文件写入后同步；不展示模型内部思维链。</p></div></details>;
  }else if(e.type==='plan.ready'){
   content=<details className="plan-card"><summary><CheckCircle2 size={15} aria-hidden="true"/><span>需求规划已确认</span><ChevronDown size={13} aria-hidden="true"/></summary><p>{String(e.payload.summary)}</p>{Array.isArray(e.payload.checks)&&<ol>{e.payload.checks.map((check,i)=><li key={i}>{String(check)}</li>)}</ol>}</details>;
  }else if(e.type==='plan.invalid'){
   content=<details className="validation-card failed"><summary><XCircle size={15} aria-hidden="true"/><span>{e.payload.retrying?'规划格式未通过，进行一次修正':'规划修正未通过'}</span><ChevronDown size={13} aria-hidden="true"/></summary><Code value={String(e.payload.error)} label="规划错误"/></details>;
  }else if(e.type==='validation.report'){
   content=<details className={'validation-card '+state}><summary><Wrench size={15} aria-hidden="true"/><span>{e.payload.build?'类型检查与构建通过':'验证失败，准备修复'}</span><ChevronDown size={13} aria-hidden="true"/></summary><Code value={e.payload} label="验证报告"/></details>;
  }else if(e.type==='workspace.prepared'||e.type==='context.loaded'||e.type==='skills.loaded'||e.type==='runtime.observation.loaded'){
   content=<div className="context-step"><p>{String(e.payload.summary||(e.type==='runtime.observation.loaded'?'已读取历史运行态观察':'上下文已载入'))}</p>{Array.isArray(e.payload.paths)&&!!e.payload.paths.length&&<div className="context-files">{e.payload.paths.map(p=><button type="button" key={String(p)} disabled={!onOpenFile} onClick={()=>onOpenFile?.(String(p))}><FileCode2 size={14} aria-hidden="true"/><code>{String(p)}</code></button>)}</div>}</div>;
  }else if(e.type==='react.thought'){
   content=<details className={'tool-card '+state}><summary><Brain size={15} aria-hidden="true"/><span className="tool-title"><b>ReAct 第 {Number(e.payload.step)} 步 · 行动理由</b><small>用户可见的简短说明，不含内部思维链</small></span><span className="tool-state">{stateText}</span><ChevronDown size={13} aria-hidden="true"/></summary><p className="step-narration">{String(e.payload.thought)}</p></details>;
  }else if(e.type==='react.action'){
   content=<div className="context-step"><p>第 {Number(e.payload.step)} 步执行动作：<code>{String(e.payload.action)}</code></p></div>;
  }else if(e.type==='react.observation'){
   content=<details className={'tool-card '+state}><summary>{e.payload.ok===false?<XCircle size={15} aria-hidden="true"/>:<CheckCircle2 size={15} aria-hidden="true"/>}<span className="tool-title"><b>ReAct 第 {Number(e.payload.step)} 步 · 观察结果</b><small>{String(e.payload.action)}</small></span><span className="tool-state">{stateText}</span><ChevronDown size={13} aria-hidden="true"/></summary><Code value={e.payload.observation} label="ReAct 观察结果"/></details>;
  }else if(e.type==='react.final'){
   content=<details className="plan-card"><summary><Flag size={15} aria-hidden="true"/><span>ReAct 循环完成，版本已提交</span><ChevronDown size={13} aria-hidden="true"/></summary><p>{String(e.payload.final)}</p><p className="activity-hint">业务功能仍需在右侧预览按清单验收。</p></details>;
  }else if(e.type==='runtime.observation'){
   content=<details className={'tool-card '+state}><summary><Brain size={15} aria-hidden="true"/><span className="tool-title"><b>{e.payload.status==='error'?'预览报告运行错误':'预览已载入并回报观察'}</b><small>{String(e.payload.nodes||0)} 个可交互节点</small></span><span className="tool-state">{stateText}</span><ChevronDown size={13} aria-hidden="true"/></summary>{!!e.payload.message&&<p className="activity-error">{String(e.payload.message)}</p>}{!!e.payload.dom&&<Code value={String(e.payload.dom)} label="预览可见文本摘要"/>}</details>;
  }else if(e.type==='assistant.summary')content=<p className="step-narration">{String(e.payload.text)}</p>;
  else if(e.type==='model.retry')content=<p className="activity-retry">输出截断，预算从 {Number(e.payload.previousLimit).toLocaleString('en-US')} 增至 {Number(e.payload.limit).toLocaleString('en-US')} tokens 后重试，未执行残缺参数。</p>;
  else content=<div className="activity-item"><span>{statusNames[String(e.payload.status)]||String(e.payload.status)}</span>{!['completed','failed','cancelled'].includes(String(e.payload.status))&&<time>{duration}</time>}</div>;
  return <li className={'timeline-step '+state} key={e.run_id+'-'+e.seq}><div className="timeline-marker"><Indicator state={state}/><span>{index+1}</span></div><div className="timeline-content">{content}</div></li>;
 })}</ol></details>;
}
