'use client';
import {useRef,useState,useId,useEffect} from 'react';
import {Settings2,X,ShieldCheck,LoaderCircle,Brain,Check,ChevronDown,Plus,Sparkles,KeyRound} from 'lucide-react';
import {api} from '../lib/api';
import type {ModelStatus} from '../lib/models';
import './model-settings.css';
const providers=[
 {id:'deepseek',name:'DeepSeek',icon:'/providers/deepseek.svg',description:'官方 API · Flash / Pro',baseURL:'https://api.deepseek.com',model:'deepseek-v4-pro',protocol:'chat' as const,models:['deepseek-v4-pro','deepseek-flash']},
 {id:'openai',name:'OpenAI',icon:'/providers/openai.svg',description:'官方 API · Chat / Responses',baseURL:'https://api.openai.com/v1',model:'gpt-5.4',protocol:'responses' as const,models:['gpt-5.4']},
 {id:'anthropic',name:'Anthropic',icon:'/providers/anthropic.svg',description:'Claude · 需兼容网关',baseURL:'',model:'claude-sonnet-4-5',protocol:'chat' as const,models:['claude-opus-4-5','claude-sonnet-4-5','claude-haiku-4-5']},
 {id:'ollama',name:'Ollama',icon:'/providers/ollama.svg',description:'本地模型 · 需公网 HTTPS 网关',baseURL:'',model:'llama3.3',protocol:'chat' as const,models:['llama3.3','qwen2.5-coder','deepseek-r1']},
 {id:'openrouter',name:'OpenRouter',icon:'/providers/openrouter.svg',description:'多模型路由 · 兼容接口',baseURL:'https://openrouter.ai/api/v1',model:'',protocol:'chat' as const,models:[]},
 {id:'litellm',name:'LiteLLM',icon:'/providers/litellm.svg',description:'填写自己的公网网关',baseURL:'',model:'',protocol:'chat' as const,models:[]},
 {id:'custom',name:'自定义接口',icon:'',description:'其他 OpenAI 兼容服务',baseURL:'',model:'',protocol:'chat' as const,models:[]},
];
export function ModelSettings({onChange,disabled=false,label='选择模型'}:{onChange:(status:ModelStatus)=>void;disabled?:boolean;label?:string}){
 const dialog=useRef<HTMLDialogElement>(null),menuRef=useRef<HTMLDivElement>(null),triggerRef=useRef<HTMLButtonElement>(null);
 const titleId=useId(),baseURLId=useId(),modelId=useId(),modelsId=useId(),keyId=useId();
 const [menuOpen,setMenuOpen]=useState(false),[status,setStatus]=useState<ModelStatus|null>(null);
 const [provider,setProvider]=useState('deepseek'),[baseURL,setBaseURL]=useState(''),[model,setModel]=useState(''),[protocol,setProtocol]=useState<'chat'|'responses'>('chat'),[reasoning,setReasoning]=useState<'none'|'low'|'high'>('none'),[key,setKey]=useState(''),[vision,setVision]=useState(false);
 const [busy,setBusy]=useState(''),[error,setError]=useState(''),[result,setResult]=useState('');

 const apply=(s:ModelStatus)=>{
  setStatus(s);
  const preset=providers.find(p=>p.baseURL&&p.baseURL===s.custom.baseURL)||providers[0];
  setProvider(s.custom.configured?(providers.find(p=>p.baseURL===s.custom.baseURL)?.id||'custom'):preset.id);
  setBaseURL(s.custom.baseURL||preset.baseURL);setModel(s.custom.model||preset.model);
  setProtocol(s.custom.configured?s.custom.protocol:preset.protocol);
  setReasoning(s.custom.configured?(s.custom.reasoning||'none'):(preset.id==='deepseek'?'high':'none'));
  setVision(s.custom.vision||false);setKey('');
 };
 useEffect(()=>{let live=true;void api<ModelStatus>('model-settings').then(s=>{if(live){apply(s);onChange(s);}}).catch(()=>{});return()=>{live=false;};},[]);
 useEffect(()=>{
  if(!menuOpen)return;
  const outside=(e:PointerEvent)=>{const t=e.target as Node;if(!menuRef.current?.contains(t)&&!triggerRef.current?.contains(t))setMenuOpen(false);};
  const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){setMenuOpen(false);triggerRef.current?.focus();}};
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
 },[menuOpen]);

 const selectProvider=(id:string)=>{const p=providers.find(p=>p.id===id)!;setProvider(id);setBaseURL(p.baseURL);setModel(p.model);setProtocol(p.protocol);setVision(false);setReasoning(id==='deepseek'?'high':'none');setKey('');setError('');setResult('');};
 const input=()=>({source:'custom' as const,baseURL,model,protocol,reasoning,vision,...(key?{apiKey:key}:{})});
 const needsKey=!status?.custom.hasKey||(baseURL.endsWith('/')?baseURL.slice(0,-1):baseURL)!==status.custom.baseURL;

 const choose=async(source:'builtin'|'custom')=>{
  if(!status||busy)return;
  if(source==='custom'&&!status.custom.configured){openCustom();return;}
  setBusy('switch');setError('');
  try{const s=await api<ModelStatus>('model-settings',{source});apply(s);onChange(s);setMenuOpen(false);}
  catch(e){setError(e instanceof Error?e.message:'切换模型失败');}
  finally{setBusy('');}
 };
 const openCustom=()=>{
  setMenuOpen(false);setError('');setResult('');
  dialog.current?.showModal();
  void api<ModelStatus>('model-settings').then(apply).catch(e=>setError(e.message));
 };
 const act=async(action:'save'|'test'|'clear')=>{
  setBusy(action);setError('');setResult('');
  try{
   if(action==='test'){const r=await api<{model:string;protocol:string;tools:boolean}>('model-settings/test',input());setResult('连接与工具调用验证通过 · '+r.model+' · '+r.protocol);}
   else if(action==='clear'){const s=await api<ModelStatus>('model-settings/clear',{});apply(s);onChange(s);setResult('已删除自配模型密钥，已切回内置模型。');}
   else{const s=await api<ModelStatus>('model-settings',input());apply(s);onChange(s);setKey('');dialog.current?.close();}
  }catch(e){setError(e instanceof Error?e.message:'配置操作失败');}finally{setBusy('');}
 };
 const preset=providers.find(p=>p.id===provider)!;

 return <div className="model-picker">
  <button ref={triggerRef} type="button" className="model-settings-trigger" aria-label="模型设置" aria-haspopup="menu" aria-expanded={menuOpen} title={label} disabled={disabled||!!busy} onClick={()=>setMenuOpen(v=>!v)}><Settings2 size={14}/><span>{status?.model||label}</span><ChevronDown size={13}/></button>
  {menuOpen&&<div ref={menuRef} className="model-menu" role="menu" aria-label="选择构建模型">
   <div className="model-menu-head"><span>内置模型</span>{busy==='switch'&&<LoaderCircle className="spin" size={13}/>}</div>
   <button type="button" role="menuitemradio" aria-checked={status?.source==='builtin'} className={'model-option'+(status?.source==='builtin'?' selected':'')} disabled={!status?.builtin.configured||!!busy} onClick={()=>void choose('builtin')}><span className="model-option-icon"><Sparkles size={15}/></span><span className="model-option-name">{status?.builtin.model||'内置模型未配置'}<small>平台承担 API 费用</small></span><span className="model-option-tag">内置</span>{status?.source==='builtin'&&<Check size={15} className="model-option-check"/>}</button>
   {status?.custom.configured&&<><div className="model-menu-head">自定义模型</div><button type="button" role="menuitemradio" aria-checked={status?.source==='custom'} className={'model-option'+(status?.source==='custom'?' selected':'')} disabled={!!busy} onClick={()=>void choose('custom')}><span className="model-option-icon"><KeyRound size={15}/></span><span className="model-option-name">{status.custom.model||'自定义模型'}<small>使用你自己的额度</small></span><span className="model-option-tag">自有密钥</span>{status?.source==='custom'&&<Check size={15} className="model-option-check"/>}</button></>}
   <div className="model-menu-divider"/>
   <button type="button" role="menuitem" className="model-menu-action" onClick={openCustom}><Plus size={15}/>{status?.custom.configured?'编辑自定义模型':'配置自定义模型'}</button>
   {error&&<p className="model-menu-error" role="alert">{error}</p>}
  </div>}
  <dialog ref={dialog} className="model-dialog" aria-labelledby={titleId} onClose={()=>{setKey('');setResult('');triggerRef.current?.focus();}}>
   <header className="model-dialog-header"><div><span className="small-label">CUSTOM MODEL</span><h1 id={titleId}>配置自定义模型</h1><p>填写你自己的接口与密钥，密钥只保存在服务端。</p></div><form method="dialog"><button type="submit" aria-label="关闭自定义模型配置" autoFocus><X size={20}/></button></form></header>
   <div className="model-dialog-body"><form aria-labelledby={titleId} onSubmit={e=>{e.preventDefault();void act('save');}} autoComplete="off">
    <div className="model-fields">
     <fieldset className="provider-options"><legend>供应商</legend><div className="provider-grid">{providers.map(p=><label key={p.id} className={provider===p.id?'selected':''}><input type="radio" name="provider" value={p.id} checked={provider===p.id} disabled={!!busy} onChange={()=>selectProvider(p.id)}/><span className="provider-mark" aria-hidden="true">{p.icon?<img src={p.icon} alt="" draggable={false}/>:'+'}</span><span><b>{p.name}</b><small>{p.description}</small></span>{provider===p.id&&<Check size={14} aria-hidden="true"/>}</label>)}</div><small>预设会填入公开 API 根路径；LiteLLM 和自定义接口需自行填写。</small></fieldset>
     <div className="model-url-field"><label htmlFor={baseURLId}>API Base URL</label><input id={baseURLId} aria-describedby={baseURLId+'-help'} name="baseURL" type="url" required value={baseURL} placeholder={preset.baseURL||'你的公网 HTTPS API 根路径'} disabled={!!busy} spellCheck={false} autoCorrect="off" autoCapitalize="none" onChange={e=>setBaseURL(e.target.value)}/><small id={baseURLId+'-help'}>填写 API 根路径，不要填到 /chat/completions 或 /responses。仅支持公网 HTTPS。</small></div>
     <div className="model-url-field"><label htmlFor={modelId}>模型名称</label><input id={modelId} name="model" required maxLength={120} value={model} list={modelsId} placeholder="填写供应商的模型 ID" disabled={!!busy} spellCheck={false} autoCorrect="off" autoCapitalize="none" onChange={e=>setModel(e.target.value)}/><datalist id={modelsId}>{preset.models.map(m=><option key={m} value={m}/>)}</datalist></div>
     <fieldset className="protocol-options"><legend>接口协议</legend><div className="protocol-grid">{[{value:'chat',name:'Chat Completions',path:'/chat/completions',hint:'常见兼容接口'},{value:'responses',name:'Responses',path:'/responses',hint:'支持 Responses 的服务'}].map(p=><label key={p.value}><input type="radio" name="protocol" value={p.value} checked={protocol===p.value} disabled={!!busy} onChange={()=>setProtocol(p.value as 'chat'|'responses')}/><span><b>{p.name}</b><code>{p.path}</code><small>{p.hint}</small></span></label>)}</div></fieldset>
     <fieldset className="reasoning-options"><legend><Brain size={14} aria-hidden="true"/>思考强度</legend><div className="reasoning-grid">{[{value:'none',name:'默认 / 关闭'},{value:'low',name:'轻量思考'},{value:'high',name:'深度思考'}].map(r=><label key={r.value}><input type="radio" name="reasoning" value={r.value} checked={reasoning===r.value} disabled={!!busy} onChange={()=>setReasoning(r.value as 'none'|'low'|'high')}/><span>{r.name}</span></label>)}</div><small>DeepSeek 可显式开关思考；其他接口开启时须支持 reasoning_effort。</small></fieldset>
     <div className="model-url-field"><label htmlFor={keyId}>API Key</label><input id={keyId} name="apiKey" type="password" autoComplete="new-password" spellCheck={false} autoCorrect="off" autoCapitalize="none" value={key} required={needsKey} maxLength={4096} placeholder={!needsKey?'已保存密钥；留空保留，输入则替换':'输入该供应商的 API Key'} disabled={!!busy} onChange={e=>setKey(e.target.value)}/>{needsKey&&status?.custom.hasKey&&<small>接口地址已变化，请重新输入密钥，不会把已保存密钥转发到新供应商。</small>}</div>
     <label className="vision-option"><input type="checkbox" checked={vision} disabled={!!busy} onChange={e=>setVision(e.target.checked)}/>支持图片输入（仅在模型及网关确实支持视觉时启用）</label>
     <p className="model-security-note"><ShieldCheck size={16}/><span>密钥经服务端代理调用并加密保存，按浏览器会话隔离；不会存入浏览器缓存或生成源码。清除会话 Cookie 后无法取回。</span></p>
    </div>
    <div className="model-feedback" aria-live="polite">{error&&<p className="notice error" role="alert">{error}</p>}{result&&<p className="model-success">{result}</p>}{busy&&<p><LoaderCircle className="spin" size={14}/>{busy==='test'?'正在验证真实模型工具调用，会使用少量 API 额度…':'正在保存配置…'}</p>}</div>
    <footer className="model-dialog-footer">{status?.custom.hasKey&&<button type="button" className="model-clear" disabled={!!busy} onClick={()=>void act('clear')}>删除自配密钥</button>}<div><button type="button" className="outline-button" disabled={!!busy||!status} onClick={()=>void act('test')}>测试连接</button><button type="submit" className="primary-button" disabled={!!busy||!status}>保存并使用</button></div></footer>
   </form></div>
  </dialog>
 </div>;
}
