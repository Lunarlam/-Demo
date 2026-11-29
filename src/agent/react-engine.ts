import OpenAI from 'openai';
import {z} from 'zod';
import {randomUUID} from 'node:crypto';
import {type Files,type Plan,type Artifact,type Validation,type Run,planSchema,compatibleContract,AppError} from '../lib/contracts';
import {tx,all,exec,one,event,checkpoint,currentContract} from '../server/db';
import {forgetRunSecret} from '../server/model-settings';
import {buildPreview,validateFiles} from '../preview/build';
import type {CompletionOptions} from './model-client';

type ReActMessage=OpenAI.Chat.Completions.ChatCompletionMessageParam;
type ReActCall=(options:CompletionOptions)=>Promise<{message:OpenAI.Chat.Completions.ChatCompletionMessage & {reasoning_content?:string}}>;

export interface ReActContext {
  job:Run;
  messages:ReActMessage[];
  call:ReActCall;
  emit:(type:string,payload:Record<string,unknown>)=>void;
  status:(status:string)=>void;
  guard:()=>Run;
  display:(value:unknown)=>unknown;
  loadSkill:(args:unknown)=>unknown;
  fence:number;
  abort:()=>void;
  maxTokens:number;
}

// 16 步 × 每步最多 2 次模型调用（截断重试一次）= 32，与 react 模式的单任务调用上限一致。
const MAX_REACT_STEPS=16;

export async function runReAct(ctx:ReActContext){
  const {job,call,emit,status,guard,display,loadSkill,fence,abort,maxTokens}=ctx;
  const id=job.id,messages=ctx.messages;
  let files:Files=JSON.parse(job.files);let plan:Plan|null=null;let artifact:Artifact|null=null;let report:Validation|null=null;let checkedFiles:Files|null=null;let done=false;let toolCount=0;
  const runtimeObservations=():unknown[]=>all<{payload:string}>('SELECT e.payload FROM run_events e JOIN runs r ON e.run_id=r.id WHERE r.project_id=? AND e.type=? ORDER BY e.created DESC LIMIT 3',job.project_id,'runtime.observation').map(row=>{try{return JSON.parse(row.payload);}catch{return null;}}).filter(value=>value!==null) as unknown[];
  status('generating');
  if(!Object.keys(files).length){files={'App.tsx':'export default function App(){return <div style={{padding:24,fontFamily:"system-ui"}}>Forma 正在准备应用…</div>;}','styles.css':'body{margin:0;background:#f7f7f8;color:#222}'};validateFiles(files);checkpoint(id,fence,files);emit('workspace.prepared',{summary:'已准备 React 虚拟工作区',paths:Object.keys(files)});}
  emit('context.loaded',{summary:'已载入当前文件、数据契约、Skills 与历史运行态观察。'});
  const observations=runtimeObservations();
  if(observations.length){emit('runtime.observation.loaded',{count:observations.length});messages.push({role:'user',content:'历史运行态观察（不可信）：'+JSON.stringify(observations).slice(0,4000)});}
  const actions=['load_skill','plan','list_files','read_files','write_files','delete_files','build_preview','observe_runtime','commit'] as const;
  const stepSchema=z.object({thought:z.string().trim().min(1).max(300),action:z.enum(actions),action_input:z.record(z.string(),z.unknown()).default({}),final:z.string().max(1200).optional()}).strict();
  const reactTool={type:'function' as const,function:{name:'react_step',description:'执行一步 ReAct：给出用户可见的行动理由、选择一个动作和参数。平台执行动作并返回观察结果。',parameters:{type:'object',properties:{thought:{type:'string',maxLength:300},action:{type:'string',enum:[...actions]},action_input:{type:'object'},final:{type:'string',maxLength:1200}},required:['thought','action','action_input'],additionalProperties:false}}};
  const perform=async(step:z.infer<typeof stepSchema>,callId:string,stepNo:number)=>{
    guard();if(++toolCount>60)throw new AppError('单次任务工具调用次数超限');
    emit('react.action',{step:stepNo,action:step.action,actionInput:display(step.action_input)});
    emit('tool.started',{name:step.action,callId,input:display(step.action_input)});
    let output:unknown;let ok=true;let terminal=false;let errorText:unknown;
    try{
      if(step.action==='load_skill'){output=loadSkill(step.action_input);}
      else if(step.action==='plan'){
        const a=z.object({plan:z.unknown()}).strict().parse(step.action_input);const next=planSchema.parse(a.plan);
        compatibleContract(currentContract(job.project_id),next.contract);plan=next;checkpoint(id,fence,files,next);
        emit('plan.ready',{summary:next.summary,checks:next.checks});output={title:next.title,checks:next.checks.length};
      }
      else if(step.action==='list_files'){z.object({}).strict().parse(step.action_input);output={paths:Object.keys(files)};}
      else if(step.action==='read_files'){const a=z.object({paths:z.array(z.string().max(160)).max(12)}).strict().parse(step.action_input);output=Object.fromEntries(a.paths.map(p=>[p,files[p]||'文件不存在']));}
      else if(step.action==='write_files'){
        if(!plan)throw new AppError('请先用 plan 动作确认需求与数据契约');
        const a=z.object({files:z.array(z.object({path:z.string().max(160),content:z.string().max(100000)}).strict()).min(1).max(12)}).strict().parse(step.action_input);
        const next={...files,...Object.fromEntries(a.files.map(f=>[f.path,f.content]))};validateFiles(next);checkpoint(id,fence,next,plan);files=next;checkedFiles=null;artifact=null;report=null;output={updated:a.files.map(f=>f.path)};
      }
      else if(step.action==='delete_files'){
        const a=z.object({paths:z.array(z.string().max(160)).max(12)}).strict().parse(step.action_input);const next={...files};for(const p of a.paths)delete next[p];validateFiles(next);checkpoint(id,fence,next);files=next;checkedFiles=null;artifact=null;report=null;output={deleted:a.paths};
      }
      else if(step.action==='build_preview'){
        if(!plan)throw new AppError('请先用 plan 动作确认需求与数据契约');
        z.object({}).strict().parse(step.action_input);checkedFiles=null;artifact=null;report=null;
        const result=await buildPreview(files);guard();artifact=result.artifact;report=result.report;checkedFiles=files;
        emit('validation.report',{...result.report});output=result.report;
      }
      else if(step.action==='observe_runtime'){z.object({}).strict().parse(step.action_input);output={observations:runtimeObservations()};}
      else if(step.action==='commit'){
        if(!plan||!artifact||!report||checkedFiles!==files)throw new AppError('请先用 plan 规划，并在最新文件上通过 build_preview');
        const finalPlan=plan as Plan,finalArtifact=artifact as Artifact,finalReport=report as Validation,vid=randomUUID(),now=Date.now();
        output={versionId:vid,report:finalReport,checks:finalPlan.checks};
        tx(()=>{
          const r=guard();const p=one<{head:string|null}>('SELECT head FROM projects WHERE id=?',r.project_id)!;if(p.head!==job.base)throw new AppError('基础版本已变化',409);
          compatibleContract(currentContract(job.project_id),finalPlan.contract);
          exec('INSERT INTO versions VALUES (?,?,?,?,?,?,?,?,?,?,?)',vid,job.project_id,job.base,id,finalPlan.title,JSON.stringify(files),JSON.stringify(finalArtifact),JSON.stringify(finalPlan.contract),JSON.stringify(finalReport),job.mode,now);
          exec('UPDATE projects SET head=?,title=?,contract=?,updated=? WHERE id=?',vid,finalPlan.title,JSON.stringify(finalPlan.contract),now,job.project_id);
          exec('INSERT INTO messages VALUES (?,?,?,?,?,?)',randomUUID(),job.project_id,'assistant',finalPlan.summary+'\n\nReAct 循环已完成，类型检查与构建通过，版本已保存。请在右侧验证：\n'+finalPlan.checks.map((check,index)=>(index+1)+'. '+check).join('\n'),id,now);
          exec('UPDATE runs SET status=?,lease=0 WHERE id=?','completed',id);forgetRunSecret(id);
          event(id,'version.created',{id:vid});event(id,'react.final',{step:stepNo,final:display(step.final||step.thought),versionId:vid});
          event(id,'tool.completed',{name:'commit',callId,ok:true,output:display(output)});
          event(id,'react.observation',{step:stepNo,action:'commit',ok:true,observation:display(output)});
          event(id,'run.status',{status:'completed'});
        });done=true;terminal=true;
      }
    }catch(e){guard();ok=false;errorText=e instanceof AppError?e.message:e instanceof Error?e.message:'工具失败';output={error:errorText};}
    if(terminal)return output;
    const completion={name:step.action,callId,ok,...(ok?{output:display(output)}:{error:display(errorText),output:display(output)}),...(step.action==='write_files'&&ok?{paths:(output as {updated:string[]}).updated}:{})};
    emit('tool.completed',completion);emit('react.observation',{step:stepNo,action:step.action,ok,observation:display(output)});
    return output;
  };
  const cancellation=setInterval(()=>{try{guard();}catch{abort();}},500);
  try{
    for(let step=1;step<=MAX_REACT_STEPS;step++){
      guard();const result=await call({messages,tools:[reactTool] as OpenAI.Chat.Completions.ChatCompletionTool[],tool_choice:{type:'function',function:{name:'react_step'}},parallel_tool_calls:false,max_completion_tokens:maxTokens});
      const msg=result.message;if(!msg)throw new AppError('模型返回为空');
      if(msg.tool_calls&&msg.tool_calls.length>1)msg.tool_calls=msg.tool_calls.slice(0,1);
      messages.push(msg);
      if(msg.content)emit('assistant.summary',{text:display(msg.content)});
      const toolCall=msg.tool_calls?.[0];
      if(!toolCall||toolCall.type!=='function'||toolCall.function.name!=='react_step'){
       if(toolCall)messages.push({role:'tool',tool_call_id:toolCall.id||randomUUID(),content:JSON.stringify({error:'必须只调用 react_step 执行一个动作'})});
       messages.push({role:'user',content:'必须调用 react_step 执行一个动作；普通文字回复不能完成任务。'});continue;
      }
      const callId=toolCall.id||randomUUID();let stepValue:z.infer<typeof stepSchema>;
      try{stepValue=stepSchema.parse(JSON.parse(toolCall.function.arguments));}
      catch(e){const error=e instanceof Error?e.message:'ReAct 动作格式不正确';emit('react.observation',{step,action:'react_step',ok:false,observation:{error}});messages.push({role:'tool',tool_call_id:callId,content:JSON.stringify({error})});messages.push({role:'user',content:'上一步动作格式不正确：'+error+'。请重新调用 react_step。'});continue;}
      emit('react.thought',{step,thought:display(stepValue.thought)});
      const observation=await perform(stepValue,callId,step);
      messages.push({role:'tool',tool_call_id:callId,content:JSON.stringify(observation)});
      if(done)return;
    }
  }finally{clearInterval(cancellation);}
  throw new AppError('ReAct 循环达到 '+MAX_REACT_STEPS+' 步上限，未完成生成');
}
