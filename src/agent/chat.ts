import OpenAI from 'openai';
import {randomUUID} from 'node:crypto';
import {type Run} from '../lib/contracts';
import {tx,exec,event} from '../server/db';
import {forgetRunSecret} from '../server/model-settings';
import type {CompletionOptions} from './model-client';

type ChatCall=(options:CompletionOptions)=>Promise<{message:OpenAI.Chat.Completions.ChatCompletionMessage & {reasoning_content?:string}}>;

export interface ChatContext {
  job:Run;
  call:ChatCall;
  emit:(type:string,payload:Record<string,unknown>)=>void;
  status:(status:string)=>void;
  guard:()=>Run;
  display:(value:unknown)=>unknown;
  maxTokens:number;
}

// chat 档：一次轻量模型调用回应问候/致谢/能力询问，不加载工作区、Skills、附件或历史观察，
// 不注册任何工具、不准备虚拟文件、不构建、不提交版本。reasoning 由 orchestrator 关闭。
export async function runChat(ctx:ChatContext){
  const {job,call,emit,status,guard,display,maxTokens}=ctx;
  const id=job.id;
  status('chatting');
  const result=await call({
    messages:[
      {role:'system',content:'你是 Forma 的对话助手。用户此刻只是问候、致谢、闲聊或询问你的能力，请用简短、友好、真实的中文回应；不要生成代码、不要调用工具、不要声称已经创建或修改了应用。如果对方似乎想做应用，提示其在输入框描述需求即可。'},
      {role:'user',content:job.prompt},
    ],
    max_completion_tokens:maxTokens,
  });
  guard();
  const raw=typeof result.message?.content==='string'?result.message.content.trim():'';
  const text=String(display(raw||'你好，我是 Forma，可以帮你把一句话变成可运行的小应用。'));
  tx(()=>{
    guard();
    exec('INSERT INTO messages VALUES (?,?,?,?,?,?)',randomUUID(),job.project_id,'assistant',text,id,Date.now());
    exec('UPDATE runs SET status=?,lease=0 WHERE id=?','completed',id);forgetRunSecret(id);
    event(id,'assistant.summary',{text});
    event(id,'run.status',{status:'completed'});
  });
}
