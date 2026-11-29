import OpenAI from 'openai';
import type {ResponseInput,ResponseOutputItem} from 'openai/resources/responses/responses';
import {AppError} from '../lib/contracts';
import {type ModelConnection} from '../server/model-settings';
import {modelFetch} from '../server/model-network';
export type CompletionOptions=Omit<OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming,'model'>;
export type ModelUsage={total_tokens:number;prompt_tokens:number;completion_tokens:number;reasoning_tokens?:number};
export type ModelProgress={phase:'reasoning'|'output';characters:number};
export class OutputLimitError extends AppError {
 constructor(public limit:number,public usage?:ModelUsage){super('模型单次输出达到 '+limit.toLocaleString('en-US')+' tokens 上限（不是余额或每日额度限制），已停止保存不完整代码。请重试或分文件生成。');}
}
export function isDeepSeek(config:ModelConnection){return !!config.baseURL&&new URL(config.baseURL).hostname==='api.deepseek.com';}
export function providerError(error:unknown){
 if(error instanceof OpenAI.APIConnectionError)return new AppError('模型连接失败或超时，请检查网络与接口配置',502);
 if(error instanceof OpenAI.APIError){const status=error.status;const detail=(error.message||'').replace(/\bsk-[A-Za-z0-9_-]{12,}\b/g,'[已隐藏密钥]').slice(0,300);if(detail)console.error('[model] upstream',status,detail);return new AppError(status===401||status===403?'模型鉴权失败，请检查 API Key 和模型权限':status===404?'模型或接口路径不存在，请检查模型名、Base URL 和协议':status===429?'模型接口限流或余额不足，请稍后重试':status===400?'模型不支持当前请求参数，请检查协议及工具调用能力':'模型服务请求失败'+(status?'（HTTP '+status+'）':''),502);}
 if(error instanceof AppError)return error;
 return new AppError('模型连接失败或超时，请检查网络与接口配置',502);
}
export function modelClient(config:ModelConnection){
 const client=new OpenAI({apiKey:config.apiKey,baseURL:config.baseURL,timeout:120000,maxRetries:0,...(config.source==='custom'?{fetch:modelFetch}:{})});
 const continuations=new WeakMap<object,Extract<ResponseOutputItem,{type:'message'|'reasoning'|'function_call'}>[]>();
 return async(options:CompletionOptions,signal?:AbortSignal,onProgress?:(progress:ModelProgress)=>void)=>{
  try{
   let message:OpenAI.Chat.Completions.ChatCompletionMessage & {reasoning_content?:string};let usage:ModelUsage|undefined;
   if(config.protocol==='chat'){
    const deepseek=isDeepSeek(config);
    const {max_completion_tokens,...chatOptions}=options;
    const thinkingForcedTool=deepseek&&config.reasoning&&config.reasoning!=='none'&&typeof chatOptions.tool_choice==='object';
    const request=deepseek?{...chatOptions,max_tokens:max_completion_tokens??options.max_tokens,reasoning_effort:config.reasoning||'none',...(thinkingForcedTool?{tool_choice:'auto' as const}:{})}:{...options,...(config.reasoning&&config.reasoning!=='none'?{reasoning_effort:config.reasoning}:{})};
    if(onProgress){
     const stream=await client.chat.completions.create({...request,model:config.model,stream:true,stream_options:{include_usage:true}},{signal});
     message={role:'assistant',content:null,refusal:null};
     const calls=new Map<number,{id:string;type:'function';function:{name:string;arguments:string}}>();
     let finishReason:string|null=null,characters=0,received=false;
     for await(const chunk of stream){
      if(chunk.usage)usage={...chunk.usage,reasoning_tokens:chunk.usage.completion_tokens_details?.reasoning_tokens||0};
      const choice=chunk.choices[0];if(!choice)continue;received=true;
      if(choice.finish_reason)finishReason=choice.finish_reason;
      const delta=choice.delta as typeof choice.delta & {reasoning_content?:string};
      if(delta.reasoning_content)message.reasoning_content=(message.reasoning_content||'')+delta.reasoning_content;
      if(delta.content){message.content=(message.content||'')+delta.content;characters+=delta.content.length;}
      if(delta.refusal)message.refusal=(message.refusal||'')+delta.refusal;
      for(const part of delta.tool_calls||[]){
       const tool=calls.get(part.index)||{id:'',type:'function' as const,function:{name:'',arguments:''}};
       if(part.id)tool.id=part.id;
       if(part.function?.name)tool.function.name+=part.function.name;
       if(part.function?.arguments){tool.function.arguments+=part.function.arguments;characters+=part.function.arguments.length;}
       calls.set(part.index,tool);
      }
      // Only numeric progress leaves the adapter; reasoning and partial tool arguments stay private.
      onProgress({phase:delta.reasoning_content&&!characters?'reasoning':'output',characters});
     }
     if(finishReason==='length')throw new OutputLimitError(Number(request.max_tokens||request.max_completion_tokens||0),usage);
     if(!received||!finishReason)throw new AppError('模型返回未完成的流式响应，未执行工具');
     message.tool_calls=[...calls.entries()].sort(([a],[b])=>a-b).map(([,tool])=>tool);
     if(message.tool_calls.some(tool=>tool.type!=='function'||!tool.id||!tool.function.name))throw new AppError('模型工具调用不完整，未执行工具');
    }else{
     const response=await client.chat.completions.create({...request,model:config.model},{signal});
     usage=response.usage?{...response.usage,reasoning_tokens:response.usage.completion_tokens_details?.reasoning_tokens||0}:undefined;
     if(response.choices[0]?.finish_reason==='length')throw new OutputLimitError(Number(request.max_tokens||request.max_completion_tokens||0),usage);
     message=response.choices[0]?.message;if(!message)throw new AppError('模型返回为空');
    }
   }else{
    const input:ResponseInput=[];
    for(const msg of options.messages){
     const continuation=continuations.get(msg);if(continuation){input.push(...continuation);continue;}
     if(msg.role==='tool'){input.push({type:'function_call_output',call_id:msg.tool_call_id,output:String(msg.content)});continue;}
     if(msg.role==='function')throw new AppError('不支持旧式 function 消息');
     if(typeof msg.content==='string')input.push({role:msg.role,content:msg.content});
     else if(msg.role==='user'&&Array.isArray(msg.content))input.push({role:'user',content:msg.content.map(part=>{if(part.type==='text')return {type:'input_text' as const,text:part.text};if(part.type==='image_url')return {type:'input_image' as const,image_url:part.image_url.url,detail:part.image_url.detail||'auto'};throw new AppError('不支持该附件内容类型');})});
     if(msg.role==='assistant')for(const tool of msg.tool_calls||[]){if(tool.type==='function')input.push({type:'function_call',call_id:tool.id,name:tool.function.name,arguments:tool.function.arguments});}
    }
    const tools=options.tools?.map(tool=>{if(tool.type!=='function')throw new AppError('不支持的工具');return {type:'function' as const,name:tool.function.name,description:tool.function.description,parameters:tool.function.parameters||{},strict:false};});
    const toolChoice=typeof options.tool_choice==='object'&&options.tool_choice.type==='function'?{type:'function' as const,name:options.tool_choice.function.name}:options.tool_choice as 'none'|'auto'|'required'|undefined;
    const response=await client.responses.create({model:config.model,input,tools,tool_choice:toolChoice,parallel_tool_calls:options.parallel_tool_calls,max_output_tokens:options.max_completion_tokens,store:false,include:['reasoning.encrypted_content'],...(config.reasoning&&config.reasoning!=='none'?{reasoning:{effort:config.reasoning}}:{}),...(options.response_format?.type==='json_object'?{text:{format:{type:'json_object' as const}}}:{})},{signal});
    usage=response.usage?{total_tokens:response.usage.total_tokens,prompt_tokens:response.usage.input_tokens,completion_tokens:response.usage.output_tokens,reasoning_tokens:response.usage.output_tokens_details?.reasoning_tokens||0}:undefined;
    if(response.status==='incomplete'&&response.incomplete_details?.reason==='max_output_tokens')throw new OutputLimitError(options.max_completion_tokens||0,usage);
    if(response.status!=='completed')throw new AppError('模型返回未完成的响应，请检查接口');
    message={role:'assistant',content:response.output_text||null,refusal:null,tool_calls:response.output.filter(item=>item.type==='function_call').map(item=>({id:item.call_id,type:'function' as const,function:{name:item.name,arguments:item.arguments}}))};
    continuations.set(message,response.output.filter(item=>item.type==='message'||item.type==='reasoning'||item.type==='function_call'));
   }
   if(message.tool_calls&&!message.tool_calls.length)delete (message as {tool_calls?:unknown}).tool_calls;
   if(JSON.stringify(message).includes(config.apiKey))throw new AppError('模型响应包含敏感信息，已拒绝保存');
   return {message,usage};
  }catch(error){if(signal?.aborted)throw new AppError('模型请求已停止',409);throw providerError(error);}
 };
}
export async function probeModel(config:ModelConnection){
 const call=modelClient(config);
 const result=await call({messages:[{role:'user',content:'Call connection_check with {ok:true}. This is only a connection test.'}],tools:[{type:'function',function:{name:'connection_check',description:'Test function calling',parameters:{type:'object',properties:{ok:{type:'boolean'}},required:['ok'],additionalProperties:false}}}],tool_choice:isDeepSeek(config)&&config.reasoning&&config.reasoning!=='none'?'auto':{type:'function',function:{name:'connection_check'}},parallel_tool_calls:false,max_completion_tokens:config.reasoning&&config.reasoning!=='none'?8192:1500});
 const tool=result.message.tool_calls?.find(t=>t.type==='function'&&t.function.name==='connection_check');
 if(!tool||tool.type!=='function')throw new AppError('连接成功，但模型未返回工具调用，请换用支持工具的模型');
 let args;try{args=JSON.parse(tool.function.arguments);}catch{throw new AppError('模型工具参数不是有效 JSON');}if(args.ok!==true)throw new AppError('模型工具调用能力验证失败');
 return {ok:true,model:config.model,protocol:config.protocol,tools:true,tokens:result.usage?.total_tokens||0};
}
