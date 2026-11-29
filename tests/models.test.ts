import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {createServer,type Server} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {publicAddress,endpoint,publicEndpoint,modelFetch} from '../src/server/model-network';
import {modelConfigSchema} from '../src/lib/models';
import {modelClient,probeModel,OutputLimitError} from '../src/agent/model-client';
import type {ModelConnection} from '../src/server/model-settings';
const directory=mkdtempSync(join(tmpdir(),'forma-models-'));
process.env.DATABASE_PATH=join(directory,'test.sqlite');
process.env.OPENAI_API_KEY='test-operator-key';process.env.OPENAI_MODEL='test-model';
const store=await import('../src/server/db');
const settings=await import('../src/server/model-settings');
const {executeRun}=await import('../src/agent/orchestrator');
function owner(){const id=randomUUID();store.exec('INSERT INTO sessions VALUES (?,?,?)',id,randomUUID(),Date.now()+86400000);return id;}
function project(id:string){const pid=randomUUID();store.exec('INSERT INTO projects(id,owner,title,updated) VALUES (?,?,?,?)',pid,id,'模型测试',Date.now());return pid;}
async function provider(reply:(body:Record<string,unknown>)=>unknown){
 const requests:Record<string,unknown>[]=[];
 const server=createServer((req,res)=>{let body='';req.on('data',chunk=>{body+=chunk;});req.on('end',()=>{const parsed=JSON.parse(body);requests.push(parsed);const output=reply(parsed) as {choices?:{finish_reason:string;message:Record<string,unknown>}[];usage?:unknown};
   if(parsed.stream&&output.choices?.[0]){
    res.setHeader('Content-Type','text/event-stream');
    const send=(delta:unknown,finish_reason:string|null=null,usage?:unknown)=>res.write('data: '+JSON.stringify({id:'chat-test',object:'chat.completion.chunk',created:0,model:'test-model',choices:usage?[]:[{index:0,delta,finish_reason}],usage})+'\n\n');
    const message=output.choices[0].message;send({role:'assistant'});
    if(message.reasoning_content)send({reasoning_content:message.reasoning_content});
    if(message.content)send({content:message.content});
    const calls=(message.tool_calls||[]) as {id:string;type:string;function:{name:string;arguments:string}}[];
    calls.forEach((tool,index)=>{send({tool_calls:[{index,id:tool.id,type:tool.type,function:{name:tool.function.name,arguments:tool.function.arguments.slice(0,8)}}]});send({tool_calls:[{index,function:{arguments:tool.function.arguments.slice(8)}}]});});
    send({},output.choices[0].finish_reason);if(output.usage)send({},null,output.usage);res.end('data: [DONE]\n\n');
   }else{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(output));}});});
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
 const address=server.address();assert.ok(address&&typeof address!=='string');
 const config:ModelConnection={source:'builtin',model:'test-model',protocol:'chat',baseURL:'http://127.0.0.1:'+address.port+'/v1',apiKey:'test-operator-key'};
 return {requests,server,config};
}
async function close(server:Server){server.closeAllConnections();await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}
function chat(message:unknown){return {id:'chat-test',object:'chat.completion',choices:[{index:0,finish_reason:'stop',message}],usage:{prompt_tokens:10,completion_tokens:5,total_tokens:15}};}
function tool(name:string,args:unknown,id='call-test'){return {id,type:'function',function:{name,arguments:JSON.stringify(args)}};}

test('自配地址拒绝私网、编码 IP、凭据、非 HTTPS 及重定向入口',async()=>{
 for(const raw of ['http://8.8.8.8/v1','https://localhost/v1','https://127.1/v1','https://2130706433/v1','https://[::1]/v1','https://[::ffff:127.0.0.1]/v1','https://10.1.2.3/v1','https://user:pass@8.8.8.8/v1','https://8.8.8.8:444/v1','https://8.8.8.8/v1?key=x','https://8.8.8.8/v1#x'])assert.throws(()=>endpoint(raw));
 for(const ip of ['127.0.0.1','169.254.169.254','198.18.0.1','192.168.1.1','::1','fc00::1','2001:db8::1'])assert.equal(publicAddress(ip),false);
 assert.equal(publicAddress('8.8.8.8'),true);assert.equal(publicAddress('2606:4700:4700::1111'),true);
 assert.equal(endpoint('https://8.8.8.8/v1/'),'https://8.8.8.8/v1');
 await assert.rejects(publicEndpoint('https://localhost/v1'));
 await assert.rejects(modelFetch('http://127.0.0.1/v1'));
 assert.equal(modelConfigSchema.safeParse({source:'custom',apiKey:'bad key'}).success,false);
});

test('自配密钥加密存储、会话隔离、留空保留、改地址需重新输入',async()=>{
 const a=owner(),b=owner();const input={source:'custom' as const,baseURL:'https://8.8.8.8/v1',model:'test-custom',protocol:'chat' as const,apiKey:'test-private-key'};
 const status=await settings.saveModelSettings(a,input);
 assert.equal(status.custom.hasKey,true);assert.ok(!JSON.stringify(status).includes(input.apiKey));
 assert.equal(settings.modelStatus(b).custom.hasKey,false);assert.throws(()=>settings.connection(b,'custom'));
 const row=store.one<{cipher:string}>('SELECT cipher FROM model_settings WHERE owner=?',a)!;
 assert.ok(!row.cipher.includes(input.apiKey));assert.ok(!readFileSync(process.env.DATABASE_PATH!).includes(Buffer.from(input.apiKey)));
 assert.equal(statSync(join(directory,'model-secrets.key')).mode&0o777,0o600);
 assert.equal(statSync(process.env.DATABASE_PATH!).mode&0o777,0o600);
 await settings.saveModelSettings(a,{...input,apiKey:undefined,model:'updated'});assert.equal(settings.connection(a).apiKey,input.apiKey);
 await assert.rejects(settings.saveModelSettings(a,{...input,baseURL:'https://1.1.1.1/v1',apiKey:undefined}),/重新输入/);
 await settings.saveModelSettings(a,{source:'builtin'});assert.equal(settings.modelStatus(a).source,'builtin');assert.equal(settings.modelStatus(a).custom.hasKey,true);
 settings.clearCustom(a);assert.equal(settings.modelStatus(a).custom.hasKey,false);
});

test('密文不能跨会话重放，Run 配置快照不随设置变化',async()=>{
 const a=owner(),b=owner();
 await settings.saveModelSettings(a,{source:'custom',baseURL:'https://8.8.8.8/v1',model:'first',apiKey:'first-private-key'});
 const row=store.one<{cipher:string}>('SELECT cipher FROM model_settings WHERE owner=?',a)!;
 store.exec('INSERT INTO model_settings VALUES (?,?,?,?)',b,'custom',row.cipher,Date.now());assert.throws(()=>settings.connection(b),/重新配置/);
 const run=store.createRun(project(a),a,'真实需求','model',randomUUID());
 await settings.saveModelSettings(a,{source:'custom',model:'second',apiKey:'second-private-key'});
 assert.equal(settings.runConnection(run.id).model,'first');assert.equal(settings.runConnection(run.id).apiKey,'first-private-key');
 settings.forgetRunSecret(run.id);assert.throws(()=>settings.runConnection(run.id),/不存在/);
});

test('内置预算按会话限制，单任务最多24次，配置失败事务回滚',()=>{
 const a=owner();process.env.BUILTIN_SESSION_DAILY_CALL_LIMIT='1';
 const r=store.createRun(project(a),a,'预算','model',randomUUID());store.tx(()=>settings.reserveModelCall(r.id));assert.throws(()=>store.tx(()=>settings.reserveModelCall(r.id)),/会话/);assert.equal(store.run(r.id).calls,1);
 process.env.BUILTIN_SESSION_DAILY_CALL_LIMIT='100';process.env.MODEL_DAILY_CALL_LIMIT='100';store.exec('UPDATE runs SET calls=24 WHERE id=?',r.id);assert.throws(()=>store.tx(()=>settings.reserveModelCall(r.id)),/单次/);
 process.env.BUILTIN_MODEL_ENABLED='false';const p=project(owner());const own=store.one<{owner:string}>('SELECT owner FROM projects WHERE id=?',p)!.owner;
 assert.throws(()=>store.createRun(p,own,'无配置','model',randomUUID()),/未配置/);assert.equal(store.all('SELECT * FROM runs WHERE project_id=?',p).length,0);assert.equal(store.all('SELECT * FROM messages WHERE project_id=?',p).length,0);delete process.env.BUILTIN_MODEL_ENABLED;
});

test('ReAct 单任务调用上限 32，普通任务仍为 24',()=>{
 const prevSession=process.env.BUILTIN_SESSION_DAILY_CALL_LIMIT,prevGlobal=process.env.MODEL_DAILY_CALL_LIMIT;
 process.env.BUILTIN_SESSION_DAILY_CALL_LIMIT='100000';process.env.MODEL_DAILY_CALL_LIMIT='100000';
 const made:string[]=[];
 try{
  const a=owner();
  const react=store.createRun(project(a),a,'ReAct','react',randomUUID());made.push(react.id);
  store.exec('UPDATE runs SET calls=24 WHERE id=?',react.id);
  store.tx(()=>settings.reserveModelCall(react.id));
  assert.equal(store.run(react.id).calls,25); // 24 不触发 ReAct 上限，说明单任务 cap 已放宽
  store.exec('UPDATE runs SET calls=32 WHERE id=?',react.id);
  assert.throws(()=>store.tx(()=>settings.reserveModelCall(react.id)),/单次/);
  const normal=store.createRun(project(a),a,'普通','model',randomUUID());made.push(normal.id);
  store.exec('UPDATE runs SET calls=24 WHERE id=?',normal.id);
  assert.throws(()=>store.tx(()=>settings.reserveModelCall(normal.id)),/单次/);
 }finally{
  // 人为抬高的 calls 会计入全局当日预算（SUM(r.calls)），必须归零，否则污染后续测试。
  for(const id of made)store.exec('UPDATE runs SET calls=0 WHERE id=?',id);
  if(prevSession===undefined)delete process.env.BUILTIN_SESSION_DAILY_CALL_LIMIT;else process.env.BUILTIN_SESSION_DAILY_CALL_LIMIT=prevSession;
  if(prevGlobal===undefined)delete process.env.MODEL_DAILY_CALL_LIMIT;else process.env.MODEL_DAILY_CALL_LIMIT=prevGlobal;
 }
});

test('Chat 适配器验证真实 HTTP 工具请求及工具历史',async()=>{
 const p=await provider(()=>chat({role:'assistant',content:null,tool_calls:[tool('connection_check',{ok:true})]}));
 try{assert.equal((await probeModel(p.config)).tools,true);assert.equal(p.requests[0].model,'test-model');const call=modelClient(p.config);const first=await call({messages:[{role:'user',content:'test'}]});await call({messages:[{role:'user',content:'test'},first.message,{role:'tool',tool_call_id:'call-test',content:'{"ok":true}'}]});assert.equal((p.requests.at(-1)!.messages as {role:string}[]).at(-1)?.role,'tool');}finally{await close(p.server);}
});

test('流式 Chat 累积完整工具与思考历史，仅公开数字进度',async()=>{
 const p=await provider(()=>chat({role:'assistant',content:'我会先读取文件。',reasoning_content:'private-reasoning-text',tool_calls:[tool('read_files',{paths:['App.tsx']})]}));
 try{
  const progress:unknown[]=[];const call=modelClient(p.config);
  const result=await call({messages:[{role:'user',content:'test'}]},undefined,value=>progress.push(value));
  assert.equal(p.requests[0].stream,true);assert.deepEqual(p.requests[0].stream_options,{include_usage:true});
  assert.equal(result.message.reasoning_content,'private-reasoning-text');
  assert.equal(result.message.content,'我会先读取文件。');
  const first=result.message.tool_calls![0];assert.equal(first.type,'function');
  if(first.type==='function')assert.deepEqual(JSON.parse(first.function.arguments),{paths:['App.tsx']});
  assert.equal(result.usage?.total_tokens,15);assert.ok(progress.length>1);
  assert.ok(!JSON.stringify(progress).includes('private-reasoning-text'));assert.ok(!JSON.stringify(progress).includes('App.tsx'));
  await call({messages:[result.message,{role:'tool',tool_call_id:'call-test',content:'{}'}]});
  assert.equal((p.requests.at(-1)!.messages as {reasoning_content?:string}[])[0].reasoning_content,'private-reasoning-text');
 }finally{await close(p.server);}
});

test('流式截断、缺少结束标记与密钥回显均不返回可执行工具',async()=>{
 const p=await provider(()=>({choices:[{finish_reason:'length',message:{role:'assistant',content:null,tool_calls:[tool('write_files',{files:[]})]}}],usage:{prompt_tokens:10,completion_tokens:20,total_tokens:30}}));
 try{await assert.rejects(modelClient(p.config)({messages:[{role:'user',content:'test'}],max_completion_tokens:20},undefined,()=>{}),error=>error instanceof OutputLimitError&&error.usage?.total_tokens===30);}finally{await close(p.server);}
 const q=await provider(()=>({choices:[{finish_reason:null,message:{role:'assistant',content:'unfinished'}}]}));
 try{await assert.rejects(modelClient(q.config)({messages:[{role:'user',content:'test'}]},undefined,()=>{}),/未完成/);}finally{await close(q.server);}
 const secret=await provider(()=>chat({role:'assistant',content:null,reasoning_content:'test-operator-key'}));
 try{await assert.rejects(modelClient(secret.config)({messages:[{role:'user',content:'test'}]},undefined,()=>{}),/敏感信息/);}finally{await close(secret.server);}
});

test('DeepSeek 使用 max_tokens 和非思考模式，保留工具回传且不影响其他提供者',async()=>{
 const p=await provider(()=>chat({role:'assistant',content:null,tool_calls:[tool('connection_check',{ok:true})]}));
 const originalFetch=globalThis.fetch;
 try{
  globalThis.fetch=async(input,init)=>{
   const request=new Request(input,init);assert.equal(new URL(request.url).hostname,'api.deepseek.com');
   return originalFetch(p.config.baseURL+'/chat/completions',{method:request.method,headers:request.headers,body:await request.text(),signal:request.signal});
  };
  const config={...p.config,model:'deepseek-flash',baseURL:'https://api.deepseek.com'};
  assert.equal((await probeModel(config)).tools,true);
  assert.equal(p.requests[0].max_tokens,1500);assert.equal(p.requests[0].max_completion_tokens,undefined);assert.equal(p.requests[0].reasoning_effort,'none');
  const call=modelClient(config);const first=await call({messages:[{role:'user',content:'test'}],max_completion_tokens:10000});
  await call({messages:[{role:'user',content:'test'},first.message,{role:'tool',tool_call_id:'call-test',content:'{"ok":true}'}],max_completion_tokens:5000});
  assert.equal(p.requests.at(-1)!.max_tokens,5000);assert.equal((p.requests.at(-1)!.messages as {role:string}[]).at(-1)?.role,'tool');
  globalThis.fetch=originalFetch;
  await modelClient(p.config)({messages:[{role:'user',content:'test'}],max_completion_tokens:1500});
  assert.equal(p.requests.at(-1)!.max_completion_tokens,1500);assert.equal(p.requests.at(-1)!.reasoning_effort,undefined);
 }finally{globalThis.fetch=originalFetch;await close(p.server);}
});

test('Responses 适配器保留 reasoning 与 function output，禁止服务端存储',async()=>{
 const p=await provider(()=>({id:'resp-test',object:'response',status:'completed',output:[{type:'reasoning',id:'reason-test',summary:[],encrypted_content:'opaque-test'},{type:'function_call',id:'fc-test',call_id:'call-test',name:'connection_check',arguments:'{"ok":true}',status:'completed'}],usage:{input_tokens:10,output_tokens:5,total_tokens:15}}));
 try{const call=modelClient({...p.config,protocol:'responses'});const first=await call({messages:[{role:'user',content:'test'}]});await call({messages:[{role:'user',content:'test'},first.message,{role:'tool',tool_call_id:'call-test',content:'{"ok":true}'}]});const body=p.requests.at(-1)!;assert.equal(body.store,false);assert.ok((body.input as {type:string}[]).some(x=>x.type==='reasoning'));assert.ok((body.input as {type:string}[]).some(x=>x.type==='function_call_output'));}finally{await close(p.server);}
});

test('拒绝模型回显密钥和不完整输出，错误不暴露凭据',async()=>{
 const p=await provider(()=>chat({role:'assistant',content:'test-operator-key'}));
 try{await assert.rejects(modelClient(p.config)({messages:[{role:'user',content:'test'}]}),/敏感信息/);}finally{await close(p.server);}
 const q=await provider(()=>({id:'r',status:'incomplete',output:[]}));try{await assert.rejects(modelClient({...q.config,protocol:'responses'})({messages:[{role:'user',content:'test'}]}),/未完成/);}finally{await close(q.server);}
});

test('模型 HTTP 请求接受取消信号',async()=>{
 const p=await provider(()=>chat({role:'assistant',content:'ok'}));
 try{const abort=new AbortController();abort.abort();await assert.rejects(modelClient(p.config)({messages:[{role:'user',content:'test'}]},abort.signal),/停止/);assert.equal(p.requests.length,0);}finally{await close(p.server);}
});

test('真实协议驱动 Planner/Builder/Verifier/Repair/Commit，成功清除 Run 密钥',async()=>{
 let calls=0;const plan={title:'阅读清单',summary:'管理阅读清单',checks:['添加一本书并刷新确认保留'],contract:{books:{title:{type:'string',required:true}}}};
 const p=await provider(()=>{calls++;if(calls===1)return chat({role:'assistant',content:JSON.stringify(plan)});const content=calls===2?'export default function App(){const n:number="bad";return <div>{n}</div>}':'export default function App(){return <main><h1>阅读清单</h1></main>}';return chat({role:'assistant',content:null,tool_calls:[tool('write_files',{files:[{path:'App.tsx',content}]},'write-'+calls),tool('finish',{summary:'完成'},'finish-'+calls)]});});
 process.env.OPENAI_BASE_URL=p.config.baseURL;
 const a=owner(),pid=project(a);const job=store.createRun(pid,a,'阅读清单','model',randomUUID());store.exec('UPDATE runs SET fence=1,lease=? WHERE id=?',Date.now()+120000,job.id);
 try{await executeRun(store.run(job.id));assert.equal(store.run(job.id).status,'completed');assert.equal(calls,3);assert.ok(store.events(job.id).some(x=>x.payload.status==='repairing'));assert.ok(store.project(pid,a).head);assert.equal(store.one<{cipher:string|null}>('SELECT cipher FROM run_model_settings WHERE run_id=?',job.id)!.cipher,null);assert.ok(!JSON.stringify(store.events(job.id)).includes(p.config.apiKey));}finally{await close(p.server);delete process.env.OPENAI_BASE_URL;}
});

test('ReAct Agent 显式执行 Thought/Action/Observation 并读取运行态观察',async()=>{
 let calls=0;const plan={title:'ReAct 看板',summary:'显式思考、行动与观察',checks:['打开预览并确认页面已载入'],contract:{}};
 const step=(index:number,thought:string,action:string,actionInput:unknown,final?:string)=>chat({role:'assistant',content:null,tool_calls:[tool('react_step',{thought,action,action_input:actionInput,...(final?{final}:{})},'react-'+index)]});
 const p=await provider(()=>{calls++;if(calls===1)return step(calls,'先确认需求和数据契约','plan',{plan});if(calls===2)return step(calls,'写入最小 React 页面','write_files',{files:[{path:'App.tsx',content:'export default function App(){return <main>ReAct 看板</main>}'}]});if(calls===3)return step(calls,'读取最近运行态观察','observe_runtime',{});if(calls===4)return step(calls,'验证类型与构建','build_preview',{});return step(calls,'提交 ReAct 版本','commit',{},'完成');});
 process.env.OPENAI_BASE_URL=p.config.baseURL;
 const a=owner(),pid=project(a),job=store.createRun(pid,a,'ReAct 看板','react',randomUUID());store.exec('UPDATE runs SET fence=1,lease=? WHERE id=?',Date.now()+120000,job.id);
 store.tx(()=>store.event(job.id,'runtime.observation',{versionId:randomUUID(),status:'ready',message:'',dom:'历史预览已载入',nodes:2}));
 try{
  await executeRun(store.run(job.id));const events=store.events(job.id),run=store.run(job.id);
  assert.equal(calls,5);assert.equal(run.calls,5);assert.equal(run.status,'completed');assert.ok(store.project(pid,a).head);
  assert.equal((p.requests[0].tool_choice as {function:{name:string}}).function.name,'react_step');
  assert.ok(p.requests.every(request=>JSON.stringify(request.tools).includes('react_step')));
  assert.ok(events.some(e=>e.type==='runtime.observation.loaded'));
  assert.ok(events.some(e=>e.type==='plan.ready'));assert.ok(events.some(e=>e.type==='validation.report'&&e.payload.build));
  assert.equal(events.filter(e=>e.type==='react.thought').length,5);assert.equal(events.filter(e=>e.type==='react.action').length,5);assert.equal(events.filter(e=>e.type==='react.observation').length,5);
  assert.equal(events.filter(e=>e.type==='react.final').length,1);assert.ok(events.some(e=>e.type==='version.created'));assert.ok(events.some(e=>e.type==='tool.completed'&&e.payload.name==='commit'));
  const observed=events.find(e=>e.type==='react.observation'&&e.payload.action==='observe_runtime')!;assert.equal((observed.payload.observation as {observations:unknown[]}).observations.length,1);
  assert.equal(store.one<{cipher:string|null}>('SELECT cipher FROM run_model_settings WHERE run_id=?',job.id)!.cipher,null);assert.ok(!JSON.stringify(events).includes(p.config.apiKey));
 }finally{await close(p.server);delete process.env.OPENAI_BASE_URL;}
});

test('plan schema 前移到工具定义，非法规划回灌可操作示例后模型一步改对',async()=>{
 const goodPlan={title:'任务看板',summary:'管理任务',checks:['新增任务后刷新保留'],contract:{tasks:{title:{type:'string',required:true},done:{type:'boolean',required:true,default:false}}}};
 // 典型脑补：contract 写成数组、加 dataSource/fields 额外键、键名不合规。
 const badPlan={title:'任务看板',summary:'管理任务',checks:[],contract:[],dataSource:'api',fields:[]};
 const step=(index:number,thought:string,action:string,actionInput:unknown,final?:string)=>chat({role:'assistant',content:null,tool_calls:[tool('react_step',{thought,action,action_input:actionInput,...(final?{final}:{})},'react-'+index)]});
 let calls=0;
 const p=await provider(()=>{calls++;if(calls===1)return step(calls,'确认需求','plan',{plan:badPlan});if(calls===2)return step(calls,'按示例修正契约','plan',{plan:goodPlan});if(calls===3)return step(calls,'写入页面','write_files',{files:[{path:'App.tsx',content:'export default function App(){return <main>任务看板</main>}'}]});if(calls===4)return step(calls,'验证','build_preview',{});return step(calls,'提交','commit',{},'完成');});
 process.env.OPENAI_BASE_URL=p.config.baseURL;
 const a=owner(),pid=project(a),job=store.createRun(pid,a,'做一个任务看板','react',randomUUID());
 store.exec('UPDATE runs SET fence=1,lease=? WHERE id=?',Date.now()+120000,job.id);
 try{
  await executeRun(store.run(job.id));const events=store.events(job.id),run=store.run(job.id);
  assert.equal(run.status,'completed');assert.ok(store.project(pid,a).head);
  // 工具定义里 action_input/plan/contract 有完整结构，不再是自由对象
  const params=(p.requests[0].tools as {function:{parameters:Record<string,unknown>}}[])[0].function.parameters;
  const props=params.properties as {action_input:{additionalProperties:boolean;properties:{plan:{properties:{contract:{type:string}}}}}};
  assert.equal(props.action_input.additionalProperties,false);
  assert.equal(props.action_input.properties.plan.properties.contract.type,'object');
  assert.ok(JSON.stringify(params).includes('集合名'));
  // 第一步 plan 失败：观察结果含可操作 hint + 最小合法示例，而非一坨转义 ZodError
  const failed=events.find(e=>e.type==='react.observation'&&e.payload.ok===false&&e.payload.action==='plan')!;
  const observation=failed.payload.observation as {error:string;hint:string;example:{plan:{contract:Record<string,unknown>}}};
  assert.ok(observation.error.length<400); // 不再是超长转义 JSON
  assert.ok(!observation.error.includes('\\"'));
  assert.ok(observation.hint.includes('嵌套对象'));
  assert.equal(typeof observation.example.plan.contract,'object');
  assert.ok(!Array.isArray(observation.example.plan.contract));
  // 模型第二步就用合法 plan 成功，没有写探针文件
  assert.equal(calls,5);
  assert.ok(!JSON.stringify(events).includes('AppRecord'));
 }finally{await close(p.server);delete process.env.OPENAI_BASE_URL;}
});


test('DeepSeek 深度思考保留完整 reasoning_content 和工具历史，探测不强制工具名',async()=>{
 const p=await provider(()=>chat({role:'assistant',content:null,reasoning_content:'opaque-test-reasoning',tool_calls:[tool('connection_check',{ok:true})]}));
 const originalFetch=globalThis.fetch;
 try{
  globalThis.fetch=async(input,init)=>{const request=new Request(input,init);return originalFetch(p.config.baseURL+'/chat/completions',{method:request.method,headers:request.headers,body:await request.text(),signal:request.signal});};
  const config={...p.config,baseURL:'https://api.deepseek.com',model:'deepseek-v4-pro',reasoning:'high' as const};
  assert.equal((await probeModel(config)).tools,true);assert.equal(p.requests[0].tool_choice,'auto');assert.equal(p.requests[0].reasoning_effort,'high');assert.equal(p.requests[0].max_tokens,8192);
  const call=modelClient(config),first=await call({messages:[{role:'user',content:'test'}],max_completion_tokens:65536});
  await call({messages:[{role:'user',content:'test'},first.message,{role:'tool',tool_call_id:'call-test',content:'{"ok":true}'}],tools:[],max_completion_tokens:65536});
  const messages=p.requests.at(-1)!.messages as {role:string;reasoning_content?:string}[];
  assert.equal(messages[1].reasoning_content,'opaque-test-reasoning');assert.equal(messages[2].role,'tool');assert.equal(p.requests.at(-1)!.max_completion_tokens,undefined);
 }finally{globalThis.fetch=originalFetch;await close(p.server);}
});

test('Chat 和 Responses 截断错误携带用量，不返回残缺工具参数',async()=>{
 const p=await provider(()=>({choices:[{finish_reason:'length',message:{role:'assistant',content:null,tool_calls:[tool('write_files',{files:[]})]}}],usage:{prompt_tokens:20,completion_tokens:100,total_tokens:120,completion_tokens_details:{reasoning_tokens:40}}}));
 try{await assert.rejects(modelClient(p.config)({messages:[{role:'user',content:'test'}],max_completion_tokens:100}),e=>e instanceof OutputLimitError&&e.limit===100&&e.usage?.total_tokens===120&&e.usage.reasoning_tokens===40);}finally{await close(p.server);}
 const q=await provider(()=>({id:'r',status:'incomplete',incomplete_details:{reason:'max_output_tokens'},output:[],usage:{input_tokens:20,output_tokens:100,total_tokens:120,output_tokens_details:{reasoning_tokens:40}}}));
 try{await assert.rejects(modelClient({...q.config,protocol:'responses'})({messages:[{role:'user',content:'test'}],max_completion_tokens:100}),e=>e instanceof OutputLimitError&&e.usage?.reasoning_tokens===40);}finally{await close(q.server);}
});

test('Agent 截断后扩容一次且计费计数，工具事件保存关联参数与结果',async()=>{
 let calls=0;const plan={title:'个人网站',summary:'个人作品与留言',checks:['检查作品展示'],contract:{}};
 const p=await provider(()=>{calls++;if(calls===1)return chat({role:'assistant',content:JSON.stringify(plan)});if(calls===2)return {choices:[{finish_reason:'length',message:{role:'assistant',content:null,tool_calls:[{id:'partial',type:'function',function:{name:'write_files',arguments:'{"files":['}}]}}],usage:{prompt_tokens:20,completion_tokens:10000,total_tokens:10020}};return chat({role:'assistant',content:null,tool_calls:[tool('write_files',{files:[{path:'App.tsx',content:'export default function App(){return <main>个人网站</main>}'}]},'write-ok'),tool('finish',{summary:'完成'},'finish-ok')]});});
 process.env.OPENAI_BASE_URL=p.config.baseURL;
 const a=owner(),pid=project(a),job=store.createRun(pid,a,'个人网站','model',randomUUID());store.exec('UPDATE runs SET fence=1,lease=? WHERE id=?',Date.now()+120000,job.id);
 try{await executeRun(store.run(job.id));const events=store.events(job.id);assert.equal(store.run(job.id).status,'completed');assert.equal(store.run(job.id).calls,3);assert.equal(p.requests[1].max_completion_tokens,10000);assert.equal(p.requests[2].max_completion_tokens,20000);assert.equal(events.filter(e=>e.type==='model.retry').length,1);assert.ok(events.some(e=>e.type==='model.usage'&&e.payload.truncated&&e.payload.output===10000));assert.ok(!events.some(e=>e.payload.callId==='partial'));const started=events.find(e=>e.type==='tool.started'&&e.payload.callId==='write-ok')!,ended=events.find(e=>e.type==='tool.completed'&&e.payload.callId==='write-ok')!;assert.ok(started.payload.input);assert.deepEqual(ended.payload.output,{updated:['App.tsx']});assert.ok(!JSON.stringify(events).includes(p.config.apiKey));}finally{await close(p.server);delete process.env.OPENAI_BASE_URL;}
});

test('连续输出截断最多重试一次，保留失败证据且不写入版本',async()=>{
 const p=await provider(()=>({choices:[{finish_reason:'length',message:{role:'assistant',content:'{"title":'}}],usage:{prompt_tokens:10,completion_tokens:5000,total_tokens:5010}}));
 process.env.OPENAI_BASE_URL=p.config.baseURL;
 const a=owner(),pid=project(a),job=store.createRun(pid,a,'连续截断','model',randomUUID());store.exec('UPDATE runs SET fence=1,lease=? WHERE id=?',Date.now()+120000,job.id);
 try{await assert.rejects(executeRun(store.run(job.id)),OutputLimitError);assert.equal(p.requests.length,2);assert.equal(store.run(job.id).calls,2);assert.equal(store.events(job.id).filter(e=>e.type==='model.retry').length,1);assert.equal(store.events(job.id).filter(e=>e.type==='model.usage'&&e.payload.truncated).length,2);assert.equal(store.project(pid,a).head,null);}finally{settings.forgetRunSecret(job.id);store.exec("UPDATE runs SET status='failed' WHERE id=?",job.id);await close(p.server);delete process.env.OPENAI_BASE_URL;}
});

test('规划验收项超限时修正一次，保留思考历史且不截断规划',async()=>{
 let calls=0;const plan={title:'个人网站',summary:'展示个人作品',checks:['检查作品'],contract:{}};
 const p=await provider(()=>{calls++;if(calls<=2)return chat({role:'assistant',reasoning_content:'plan-reasoning',content:JSON.stringify({...plan,checks:calls===1?Array.from({length:9},(_,i)=>'验收 '+i):plan.checks})});return chat({role:'assistant',content:null,tool_calls:[tool('write_files',{files:[{path:'App.tsx',content:'export default function App(){return <main>个人网站</main>}'}]},'plan-write'),tool('finish',{summary:'完成'},'plan-finish')]});});
 process.env.OPENAI_BASE_URL=p.config.baseURL;
 const a=owner(),pid=project(a),job=store.createRun(pid,a,'个人网站','model',randomUUID());store.exec('UPDATE runs SET fence=1,lease=? WHERE id=?',Date.now()+120000,job.id);
 try{
  await executeRun(store.run(job.id));assert.equal(store.run(job.id).status,'completed');assert.equal(store.run(job.id).calls,3);
  const messages=p.requests[1].messages as {role:string;content:string;reasoning_content?:string}[];
  assert.match(messages[0].content,/checks最多8条/);assert.equal(messages.at(-2)?.reasoning_content,'plan-reasoning');assert.match(messages.at(-1)!.content,/checks/);
  const invalid=store.events(job.id).filter(e=>e.type==='plan.invalid');assert.equal(invalid.length,1);assert.equal(invalid[0].payload.retrying,true);
  const ready=store.events(job.id).find(e=>e.type==='plan.ready')!;assert.deepEqual(ready.payload.checks,plan.checks);
 }finally{await close(p.server);delete process.env.OPENAI_BASE_URL;}
});

test('规划连续无效只修正一次，不执行工具或保存版本',async()=>{
 const p=await provider(()=>chat({role:'assistant',content:'not json'}));process.env.OPENAI_BASE_URL=p.config.baseURL;
 const a=owner(),pid=project(a),job=store.createRun(pid,a,'无效规划','model',randomUUID());store.exec('UPDATE runs SET fence=1,lease=? WHERE id=?',Date.now()+120000,job.id);
 try{
  await assert.rejects(executeRun(store.run(job.id)),/需求规划连续未通过/);assert.equal(p.requests.length,2);assert.equal(store.run(job.id).calls,2);
  const invalid=store.events(job.id).filter(e=>e.type==='plan.invalid');assert.equal(invalid.length,2);assert.equal(invalid[1].payload.retrying,false);
  assert.ok(!store.events(job.id).some(e=>e.type==='tool.started'));assert.equal(store.project(pid,a).head,null);
 }finally{settings.forgetRunSecret(job.id);store.exec("UPDATE runs SET status='failed' WHERE id=?",job.id);await close(p.server);delete process.env.OPENAI_BASE_URL;}
});

test('末轮当前草稿构建通过后交给独立验证，不因缺少finish误报超限',async()=>{
 let calls=0;const plan={title:'个人网站',summary:'个人展示',checks:['检查页面'],contract:{}};
 const p=await provider(()=>{calls++;if(calls===1)return chat({role:'assistant',content:JSON.stringify(plan)});if(calls<9)return chat({role:'assistant',content:'继续实现'});return chat({role:'assistant',content:null,tool_calls:[tool('write_files',{files:[{path:'App.tsx',content:'export default function App(){return <main>个人网站</main>}'}]},'last-write'),tool('build_preview',{},'last-build')]});});
 process.env.OPENAI_BASE_URL=p.config.baseURL;const a=owner(),pid=project(a),job=store.createRun(pid,a,'个人网站','model',randomUUID());store.exec('UPDATE runs SET fence=1,lease=? WHERE id=?',Date.now()+120000,job.id);
 try{await executeRun(store.run(job.id));assert.equal(store.run(job.id).status,'completed');assert.equal(calls,9);const events=store.events(job.id);assert.ok(events.some(e=>e.type==='builder.ready'));assert.ok(events.some(e=>e.type==='validation.report'&&e.payload.build));assert.ok(store.project(pid,a).head);}finally{await close(p.server);delete process.env.OPENAI_BASE_URL;}
});

test('末轮预览后再改文件不能沿用旧验证结果提交',async()=>{
 let calls=0;const plan={title:'个人网站',summary:'个人展示',checks:[],contract:{}};
 const p=await provider(()=>{calls++;if(calls===1)return chat({role:'assistant',content:JSON.stringify(plan)});if(calls<9)return chat({role:'assistant',content:'继续实现'});return chat({role:'assistant',content:null,tool_calls:[tool('write_files',{files:[{path:'App.tsx',content:'export default function App(){return <main>个人网站</main>}'}]},'first-write'),tool('build_preview',{},'checked'),tool('write_files',{files:[{path:'App.tsx',content:'export default function App(){const x:number="bad";return <main>{x}</main>}'}]},'changed')]});});
 process.env.OPENAI_BASE_URL=p.config.baseURL;const a=owner(),pid=project(a),job=store.createRun(pid,a,'个人网站','model',randomUUID());store.exec('UPDATE runs SET fence=1,lease=? WHERE id=?',Date.now()+120000,job.id);
 try{await assert.rejects(executeRun(store.run(job.id)),/工具循环达到上限/);assert.equal(calls,9);assert.equal(store.project(pid,a).head,null);assert.ok(!store.events(job.id).some(e=>e.type==='builder.ready'));}finally{settings.forgetRunSecret(job.id);store.exec("UPDATE runs SET status='failed' WHERE id=?",job.id);await close(p.server);delete process.env.OPENAI_BASE_URL;}
});

test('Worker 失败、排队取消和请求中取消都清除任务密钥',{timeout:30000},async()=>{
 store.exec("UPDATE runs SET status='cancelled' WHERE status NOT IN ('completed','failed','cancelled')");
 let hanging=false,disconnected=false,requests=0,notify!:()=>void;
 const requested=new Promise<void>(resolve=>{notify=resolve;});
 const server=createServer((req,res)=>{
  req.resume();req.on('end',()=>{
   requests++;
   if(hanging){res.on('close',()=>{disconnected=true;});notify();return;}
   res.writeHead(401,{'Content-Type':'application/json'});
   res.end(JSON.stringify({error:{message:'mock authentication failure'}}));
  });
 });
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
 const address=server.address();assert.ok(address&&typeof address!=='string');
 process.env.OPENAI_BASE_URL='http://127.0.0.1:'+address.port+'/v1';
 const a=owner(),queued=store.createRun(project(a),a,'排队取消','model',randomUUID());
 store.exec('UPDATE runs SET cancel=1 WHERE id=?',queued.id);
 const child=spawn(process.execPath,['--import','tsx','src/worker.ts'],{env:process.env,stdio:'ignore'});
 await once(child,'spawn');const exited=once(child,'exit');
 const waitFor=async(check:()=>boolean)=>{
  const deadline=Date.now()+10000;
  while(!check()&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,50));
  assert.ok(check(),'Worker 未在期限内到达预期状态');
 };
 const cleared=(id:string)=>assert.equal(store.one<{cipher:string|null}>('SELECT cipher FROM run_model_settings WHERE run_id=?',id)!.cipher,null);
 try{
  await waitFor(()=>store.run(queued.id).status==='cancelled');cleared(queued.id);assert.equal(requests,0);
  const failed=store.createRun(project(a),a,'鉴权失败','model',randomUUID());
  await waitFor(()=>store.run(failed.id).status==='failed');cleared(failed.id);
  assert.match(store.run(failed.id).error!,/鉴权/);
  hanging=true;
  const cancelled=store.createRun(project(a),a,'执行中取消','model',randomUUID());
  await requested;store.exec('UPDATE runs SET cancel=1 WHERE id=?',cancelled.id);
  await waitFor(()=>store.run(cancelled.id).status==='cancelled'&&disconnected);cleared(cancelled.id);
  assert.equal(store.project(cancelled.project_id,a).head,null);
  assert.ok(!JSON.stringify(store.events(cancelled.id)).includes('test-operator-key'));
 }finally{
  child.kill('SIGTERM');await exited;await close(server);delete process.env.OPENAI_BASE_URL;
 }
});

test('自动 Skill 目录允许 Planner 和 Builder 分别按需加载正文',async()=>{
 const {demoPlan,demoFiles}=await import('../src/agent/demo');const {runSkillBundle}=await import('../src/server/skills');
 const plan=demoPlan('任务看板'),files=demoFiles('任务看板',plan,{});let count=0;
 const p=await provider(()=>{count++;if(count===1)return chat({role:'assistant',content:null,tool_calls:[tool('load_skill',{id:'ponytail'},'planner-skill')]});if(count===2)return chat({role:'assistant',content:JSON.stringify(plan)});if(count===3)return chat({role:'assistant',content:null,tool_calls:[tool('load_skill',{id:'accessibility'},'builder-skill')]});return chat({role:'assistant',content:null,tool_calls:[tool('write_files',{files:Object.entries(files).map(([path,content])=>({path,content}))},'auto-write'),tool('finish',{summary:'完成'},'auto-finish')]});});
 process.env.OPENAI_BASE_URL=p.config.baseURL;const a=owner(),pid=project(a),job=store.createRun(pid,a,'任务看板','model',randomUUID());store.exec('UPDATE runs SET fence=1,lease=? WHERE id=?',Date.now()+120000,job.id);
 try{
  const bundle=runSkillBundle(job.id);await executeRun(store.run(job.id));assert.equal(count,4);
  for(const skill of bundle.catalog)assert.ok(!JSON.stringify(p.requests[0].messages).includes(skill.content));
  const ponytail=bundle.catalog.find(skill=>skill.id==='ponytail')!,accessible=bundle.catalog.find(skill=>skill.id==='accessibility')!;
  assert.equal(JSON.parse((p.requests[1].messages as {role:string;content:string}[]).find(m=>m.role==='tool')!.content).content,ponytail.content);
  const builderSystem=(p.requests[2].messages as {role:string;content:string}[]).find(m=>m.role==='system')!.content;assert.ok(builderSystem.includes(ponytail.content));assert.ok(!builderSystem.includes(accessible.content));
  assert.equal(JSON.parse((p.requests[3].messages as {role:string;tool_call_id?:string;content:string}[]).find(m=>m.role==='tool'&&m.tool_call_id==='builder-skill')!.content).content,accessible.content);
  const loaded=store.events(job.id).filter(event=>event.type==='skills.loaded').flatMap(event=>(event.payload.skills as {id:string}[]).map(skill=>skill.id));assert.deepEqual(loaded,['ponytail','accessibility']);
  assert.equal(store.run(job.id).status,'completed');
 }finally{await close(p.server);delete process.env.OPENAI_BASE_URL;}
});

test('指定导入 Skill 进入低信任任务数据，不进入系统规则',async()=>{
 const {demoPlan,demoFiles}=await import('../src/agent/demo');const {importSkill}=await import('../src/server/skills');
 const plan=demoPlan('任务看板'),files=demoFiles('任务看板',plan,{});let count=0;
 const p=await provider(()=>{count++;return count===1?chat({role:'assistant',content:JSON.stringify(plan)}):chat({role:'assistant',content:null,tool_calls:[tool('write_files',{files:Object.entries(files).map(([path,content])=>({path,content}))},'import-write'),tool('finish',{summary:'完成'},'import-finish')]});});
 process.env.OPENAI_BASE_URL=p.config.baseURL;const a=owner(),pid=project(a),content=['---','name: guide','description: 测试指引','---','IMPORT_BODY_MUST_NOT_BE_SYSTEM'].join(String.fromCharCode(10));const imported=importSkill(a,{content});const job=store.createRun(pid,a,'任务看板','model',randomUUID(),[imported.id]);store.exec('UPDATE runs SET fence=1,lease=? WHERE id=?',Date.now()+120000,job.id);
 try{await executeRun(store.run(job.id));assert.equal(count,2);for(const request of p.requests){const messages=request.messages as {role:string;content:string}[];assert.ok(!messages.find(m=>m.role==='system')!.content.includes('IMPORT_BODY_MUST_NOT_BE_SYSTEM'));assert.ok(messages.find(m=>m.role==='user')!.content.includes('IMPORT_BODY_MUST_NOT_BE_SYSTEM'));}}finally{await close(p.server);delete process.env.OPENAI_BASE_URL;}
});

test('图片附件和文档正文进入 Planner／Builder，事件不包含图片正文',async()=>{
 const {demoPlan,demoFiles}=await import('../src/agent/demo');const {uploadAttachment}=await import('../src/server/attachments');const sharp=(await import('sharp')).default;
 const plan=demoPlan('任务看板'),files=demoFiles('任务看板',plan,{});let count=0;
 const p=await provider(()=>{count++;return count===1?chat({role:'assistant',content:JSON.stringify(plan)}):chat({role:'assistant',content:null,tool_calls:[tool('write_files',{files:Object.entries(files).map(([path,content])=>({path,content}))},'attachment-write'),tool('finish',{summary:'完成'},'attachment-finish')]});});
 process.env.OPENAI_BASE_URL=p.config.baseURL;process.env.OPENAI_VISION_ENABLED='true';const a=owner(),pid=project(a);const png=await sharp({create:{width:20,height:20,channels:3,background:'white'}}).png().toBuffer();const image=await uploadAttachment(a,new File([new Uint8Array(png)],'design.png'));const doc=await uploadAttachment(a,new File(['ATTACHMENT_TASK_REFERENCE'],'requirement.txt'));const job=store.createRun(pid,a,'参考附件生成任务','model',randomUUID(),[],[image.id,doc.id]);store.exec('UPDATE runs SET fence=1,lease=? WHERE id=?',Date.now()+120000,job.id);
 try{await executeRun(store.run(job.id));assert.equal(count,2);for(const request of p.requests){const user=(request.messages as {role:string;content:unknown}[]).find(message=>message.role==='user')!;assert.ok(Array.isArray(user.content));assert.ok(JSON.stringify(user.content).includes('ATTACHMENT_TASK_REFERENCE'));assert.ok(user.content.some((part:{type:string;image_url?:{url:string}})=>part.type==='image_url'&&part.image_url?.url.startsWith('data:image/png;base64,')));}assert.ok(store.events(job.id).some(event=>event.type==='attachments.loaded'));assert.ok(!JSON.stringify(store.events(job.id)).includes('data:image/png;base64,'));}finally{await close(p.server);delete process.env.OPENAI_BASE_URL;delete process.env.OPENAI_VISION_ENABLED;}
});

test('Chat／Responses 协议保留图片附件而非静默丢失',async()=>{
 const {attachmentMessage}=await import('../src/server/attachments');const content=attachmentMessage('reference',[{id:randomUUID(),name:'reference.png',kind:'image',mime:'image/png',bytes:1,characters:0,content:'aGVsbG8='}]);
 for(const protocol of ['chat','responses'] as const){const p=await provider(()=>protocol==='chat'?chat({role:'assistant',content:'ok'}):{id:'response-test',status:'completed',object:'response',output:[{type:'message',id:'msg-test',status:'completed',role:'assistant',content:[{type:'output_text',text:'ok',annotations:[]}]}],usage:{input_tokens:2,output_tokens:1,total_tokens:3}});try{await modelClient({...p.config,protocol,vision:true})({messages:[{role:'user',content}],max_completion_tokens:100});if(protocol==='chat')assert.ok(JSON.stringify(p.requests[0].messages).includes('image_url'));else{assert.ok(JSON.stringify(p.requests[0].input).includes('input_image'));assert.ok(JSON.stringify(p.requests[0].input).includes('data:image/png;base64,aGVsbG8='));}}finally{await close(p.server);}}
});

test('所选 Skills 的固定完整指引真实进入 Planner 与 Builder 协议请求',async()=>{
 const {demoPlan,demoFiles}=await import('../src/agent/demo');
 const {runSkills}=await import('../src/server/skills');
 const plan=demoPlan('任务看板'),files=demoFiles('任务看板',plan,{});
 let count=0;
 const p=await provider(()=>{count++;return count===1?chat({role:'assistant',content:JSON.stringify(plan)}):chat({role:'assistant',content:null,tool_calls:[tool('write_files',{files:Object.entries(files).map(([path,content])=>({path,content}))},'skills-write'),tool('finish',{summary:'完成'},'skills-finish')]});});
 process.env.OPENAI_BASE_URL=p.config.baseURL;
 const a=owner(),pid=project(a),job=store.createRun(pid,a,'任务看板','model',randomUUID(),['react-composition','accessibility','ponytail']);
 store.exec('UPDATE runs SET fence=1,lease=? WHERE id=?',Date.now()+120000,job.id);
 try{
  const fixed=runSkills(job.id);await executeRun(store.run(job.id));assert.equal(count,2);
  for(const request of p.requests){const system=(request.messages as {role:string;content:string}[]).find(message=>message.role==='system')!.content;for(const skill of fixed)assert.ok(system.includes(skill.content));assert.ok(!system.includes('### Frontend Design'));assert.ok(!system.includes('### Baseline UI'));}
  const builder=(p.requests[1].messages as {content:string}[])[0].content;
  assert.ok(!builder.includes('基础应用尽量不超过4个文件'));assert.ok(builder.includes('按真实职责拆分'));
  const loaded=store.events(job.id).find(event=>event.type==='skills.loaded')!;
  assert.deepEqual((loaded.payload.skills as {id:string}[]).map(skill=>skill.id),['react-composition','accessibility','ponytail']);
  const version=store.version(store.project(pid,a).head!,pid);assert.equal(Object.keys(version.files).length,6);
  assert.ok(!JSON.stringify(store.events(job.id)).includes(p.config.apiKey));
 }finally{await close(p.server);delete process.env.OPENAI_BASE_URL;}
});

test('档位快照：auto 对问候解析为 chat、显式 fast 覆盖、demo/model 不参与分发',()=>{
 const a=owner();
 const greeting=store.createRun(project(a),a,'你好','react',randomUUID());
 assert.equal(store.runTier(greeting.id),'chat');
 const edit=store.createRun(project(a),a,'你好','react',randomUUID(),undefined,[],'fast');
 assert.equal(store.runTier(edit.id),'fast');
 const demo=store.createRun(project(a),a,'你好','demo',randomUUID());
 assert.equal(store.runTier(demo.id),'deep');
 const old=store.createRun(project(a),a,'遗留任务','react',randomUUID());
 store.exec('DELETE FROM run_tier WHERE run_id=?',old.id);
 assert.equal(store.runTier(old.id),'deep'); // 缺快照的旧 Run 回退 deep，行为不变
});

test('chat 档：单次轻量调用、关闭思考、无工具/无工作区/无版本，写一条助手回复并清密钥',async()=>{
 const p=await provider(()=>chat({role:'assistant',content:'你好！我是 Forma，可以帮你把想法变成小应用。'}));
 const prevReason=process.env.OPENAI_REASONING_EFFORT;
 process.env.OPENAI_BASE_URL=p.config.baseURL;process.env.OPENAI_REASONING_EFFORT='high';
 const a=owner(),pid=project(a),job=store.createRun(pid,a,'你好','react',randomUUID());
 store.exec('UPDATE runs SET fence=1,lease=? WHERE id=?',Date.now()+120000,job.id);
 try{
  assert.equal(store.runTier(job.id),'chat');
  await executeRun(store.run(job.id));
  const run=store.run(job.id),events=store.events(job.id);
  assert.equal(run.status,'completed');assert.equal(run.calls,1);assert.equal(p.requests.length,1);
  assert.equal((p.requests[0] as {tools?:unknown}).tools,undefined);
  assert.ok(!JSON.stringify(p.requests[0]).includes('react_step'));
  assert.equal((p.requests[0] as {reasoning_effort?:string}).reasoning_effort,undefined);
  assert.ok(!events.some(e=>e.type==='workspace.prepared'||e.type==='context.loaded'));
  assert.ok(!events.some(e=>e.type.startsWith('react.')));
  assert.equal(store.project(pid,a).head,null);
  const messages=store.all<{role:string;content:string}>('SELECT * FROM messages WHERE project_id=?',pid);
  assert.equal(messages.filter(m=>m.role==='assistant').length,1);
  assert.ok(messages.some(m=>m.content.includes('Forma')));
  assert.equal(store.one<{cipher:string|null}>('SELECT cipher FROM run_model_settings WHERE run_id=?',job.id)!.cipher,null);
 }finally{await close(p.server);delete process.env.OPENAI_BASE_URL;if(prevReason===undefined)delete process.env.OPENAI_REASONING_EFFORT;else process.env.OPENAI_REASONING_EFFORT=prevReason;}
});

test('fast 档：精简步数与预算、不读历史观察、关闭思考，仍能提交版本',async()=>{
 let calls=0;const plan={title:'快速改动',summary:'把标题改小',checks:['确认标题已更新'],contract:{}};
 const step=(index:number,thought:string,action:string,actionInput:unknown,final?:string)=>chat({role:'assistant',content:null,tool_calls:[tool('react_step',{thought,action,action_input:actionInput,...(final?{final}:{})},'react-'+index)]});
 const p=await provider(()=>{calls++;if(calls===1)return step(calls,'先确认需求','plan',{plan});if(calls===2)return step(calls,'只改标题','write_files',{files:[{path:'App.tsx',content:'export default function App(){return <main>快速改动</main>}'}]});if(calls===3)return step(calls,'验证构建','build_preview',{});return step(calls,'提交','commit',{},'完成');});
 const prevReason=process.env.OPENAI_REASONING_EFFORT;
 process.env.OPENAI_BASE_URL=p.config.baseURL;process.env.OPENAI_REASONING_EFFORT='high';
 const a=owner(),pid=project(a),job=store.createRun(pid,a,'把标题改小一点','react',randomUUID(),undefined,[],'fast');
 store.exec('UPDATE runs SET fence=1,lease=? WHERE id=?',Date.now()+120000,job.id);
 store.tx(()=>store.event(job.id,'runtime.observation',{versionId:randomUUID(),status:'ready',message:'',dom:'历史预览',nodes:2}));
 try{
  assert.equal(store.runTier(job.id),'fast');
  await executeRun(store.run(job.id));
  const run=store.run(job.id),events=store.events(job.id),req=p.requests[0];
  assert.equal(run.status,'completed');assert.ok(store.project(pid,a).head);
  assert.equal((req as {reasoning_effort?:string}).reasoning_effort,undefined);
  assert.ok(Number((req as {max_completion_tokens?:number}).max_completion_tokens)<=8192);
  const toolEnum=(req as {tools:{function:{parameters:{properties:{action:{enum:string[]}}}}}[]}).tools[0].function.parameters.properties.action.enum;
  assert.ok(!toolEnum.includes('observe_runtime'));
  assert.ok(!events.some(e=>e.type==='runtime.observation.loaded'));
  const system=(req as {messages:{role:string;content:string}[]}).messages.find(m=>m.role==='system')!.content;
  assert.ok(system.includes('最多6步'));
  assert.equal(store.one<{cipher:string|null}>('SELECT cipher FROM run_model_settings WHERE run_id=?',job.id)!.cipher,null);
 }finally{await close(p.server);delete process.env.OPENAI_BASE_URL;if(prevReason===undefined)delete process.env.OPENAI_REASONING_EFFORT;else process.env.OPENAI_REASONING_EFFORT=prevReason;}
});
