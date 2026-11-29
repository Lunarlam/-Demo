import type {Files,Plan} from '../lib/contracts';
export function demoPlan(prompt:string,previous?:Plan):Plan {
 const ledger=previous?!!previous.contract.entries:/记账|账本|expense|budget/i.test(prompt);
 return {title:previous?.title||(ledger?'轻量记账':'专注任务看板'),summary:'演示模式：使用预置'+(ledger?'记账':'任务')+'示例验证交互与持久化，不是模型生成。入口、组件、数据 hook 与类型按职责分开；支持深色与主色调整。',checks:['新增与删除记录','刷新后数据保留','预览与代码切换'],contract:ledger?{entries:{title:{type:'string',required:true},amount:{type:'number',required:true}}}:{tasks:{title:{type:'string',required:true},done:{type:'boolean',required:true,default:false},priority:{type:'string',required:true,default:'普通'}}}};
}
export function demoFiles(prompt:string,plan:Plan,existing:Files):Files {
 const ledger=!!plan.contract.entries;
 const dark=/深色|暗色|dark/i.test(prompt)||(!/浅色|亮色|light/i.test(prompt)&&existing['styles.css']?.includes('--bg:#171820'));
 let accent=existing['styles.css']?.match(/--accent:(#[a-f0-9]{6})/)?.[1]||(ledger?'#219578':'#3679e8');
 if(/蓝色|blue/i.test(prompt))accent='#3679e8';
 if(/绿色|green/i.test(prompt))accent='#219578';
 const tokens=dark?'--bg:#171820;--surface:#22242e;--ink:#edeefa;--muted:#b4b7ca;--line:#363947;--soft:#2c303d;--highlight:#96d5c6':'--bg:#f7f8fc;--surface:#ffffff;--ink:#202334;--muted:#636a7d;--line:#e9eaf2;--soft:#eef2f7;--highlight:'+accent;
 return {
  'App.tsx':ledger?ledgerApp:taskApp,
  'styles.css':':root{'+tokens+';--accent:'+accent+';color-scheme:'+(dark?'dark':'light')+'}'+styles,
  ['types/'+(ledger?'entry':'task')+'.ts']:ledger?'export type Entry={title:string;amount:number};':'export type Task={title:string;done:boolean;priority:string};',
  ['hooks/'+(ledger?'useEntries':'useTasks')+'.ts']:recordsHook(ledger),
  ['components/'+(ledger?'EntryForm':'TaskForm')+'.tsx']:ledger?entryForm:taskForm,
  ['components/'+(ledger?'EntryList':'TaskList')+'.tsx']:ledger?entryList:taskList,
  ...(ledger?{'lib/money.ts':money}:{}),
 };
}
function recordsHook(ledger:boolean){
 const type=ledger?'Entry':'Task',name=ledger?'useEntries':'useTasks',list=ledger?'items':'tasks',collection=ledger?'entries':'tasks';
 const actions=ledger?
  "const add=(title:string,amount:number)=>act(()=>appData.create<Entry>('entries',{title,amount}));":
  "const add=(title:string,priority:string)=>act(()=>appData.create<Task>('tasks',{title,done:false,priority}));\n const toggle=(task:AppRecord<Task>)=>act(()=>appData.update<Task>('tasks',task.id,{done:!task.done},task.revision));";
 return   'import {useState,useEffect} from \'react\';\nimport {appData,type AppRecord} from \'@app/data\';\nimport type {'+type+'} from \'../types/'+(ledger?'entry':'task')+'\';\n'+
  'export function '+name+'(){\n const ['+list+',setRecords]=useState<AppRecord<'+type+'>[]>([]);\n const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(\'\');\n'+
  ' useEffect(()=>{let live=true;void appData.list<'+type+'>(\''+collection+'\').then(records=>{if(live)setRecords(records);}).catch(e=>{if(live)setError(e instanceof Error?e.message:\'读取失败\');}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[]);\n'+
  ' const act=async(fn:()=>Promise<unknown>):Promise<boolean>=>{setBusy(true);setError(\'\');try{await fn();setRecords(await appData.list<'+type+'>(\''+collection+'\'));return true;}catch(e){setError(e instanceof Error?e.message:\'操作失败\');return false;}finally{setBusy(false);}};\n '+actions+'\n'+
  ' const remove=(record:AppRecord<'+type+'>)=>act(()=>appData.remove(\''+collection+'\',record.id,record.revision));\n return {'+list+',loading,busy,error,add,remove'+(ledger?'':',toggle')+'};\n}';
}
const styles=`
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:var(--bg);color:var(--ink)}button,input,select{font:inherit;color:inherit}button{cursor:pointer}button:disabled{opacity:.55;cursor:not-allowed}button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid var(--highlight);outline-offset:3px}.app{max-width:1000px;margin:auto;padding:32px 28px}.app-header{display:flex;align-items:center;justify-content:space-between;gap:24px;margin-bottom:28px}.eyebrow{font-size:10px;letter-spacing:1.8px;color:var(--muted);font-weight:600}.app h1{font-size:26px;font-weight:650;letter-spacing:-.6px;margin:8px 0}.subtitle{color:var(--muted);font-size:13px;margin:0;line-height:1.7}.header-mark{font-size:11px;padding:7px 12px;border:1px solid var(--line);border-radius:6px;color:var(--muted);white-space:nowrap}.stats{display:flex;align-items:center;gap:24px;margin:0 0 24px;border-bottom:1px solid var(--line);padding:0 0 20px;flex-wrap:wrap}.stat{display:flex;align-items:baseline;gap:10px}.stat span{font-size:12px;color:var(--muted)}.stat strong{font-size:20px;font-weight:600;font-variant-numeric:tabular-nums}.ledger .stats{gap:32px}.ledger .stat:first-child{display:block}.ledger .stat:first-child strong{display:block;font-size:36px;margin-top:6px;letter-spacing:-1px}.card{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:24px}.card h2{font-size:15px;margin:0 0 18px;font-weight:600}.form{display:flex;align-items:flex-end;gap:10px;margin-bottom:24px}.form label{display:flex;flex-direction:column;gap:7px;flex:1;min-width:0;color:var(--muted);font-size:12px}.form label.short{flex:0 0 130px}.form input,.form select{width:100%;min-height:44px;padding:10px 12px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--ink)}.primary{min-height:44px;background:var(--accent);color:white;border:0;border-radius:6px;padding:10px 18px;white-space:nowrap}.filters{display:flex;gap:8px;margin-bottom:8px}.filter{min-height:40px;background:transparent;border:1px solid transparent;border-radius:6px;padding:8px 12px;font-size:12px;color:var(--muted)}.filter.active{background:var(--soft);color:var(--ink);border-color:var(--line)}.records{list-style:none;padding:0;margin:0}.row{display:flex;align-items:center;gap:12px;min-height:64px;padding:10px 0;border-bottom:1px solid var(--line)}.row:last-child{border:0}.row .name{flex:1;min-width:0;overflow-wrap:anywhere;font-size:14px}.task-check{display:grid;place-items:center;min-width:44px;min-height:44px}.task-check input{inline-size:1.2em;aspect-ratio:1;accent-color:var(--accent)}.done{text-decoration:line-through;color:var(--muted)}.tag{border:1px solid var(--line);border-radius:4px;padding:4px 8px;font-size:11px;color:var(--muted);white-space:nowrap}.tag.important{color:var(--highlight);border-color:var(--highlight)}.delete{border:0;background:transparent;color:var(--muted);padding:10px;min-height:44px;font-size:12px}.row strong{font-size:14px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}.empty{display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;padding:40px 16px;color:var(--muted);font-size:13px;line-height:1.7}.empty strong{color:var(--ink);font-size:15px;font-weight:500}.error{color:#d05f5f;font-size:13px;line-height:1.6}.foot{font-size:11px;color:var(--muted);margin-top:18px;line-height:1.8}@media(max-width:560px){.app{padding:24px 16px}.app-header{gap:12px;margin-bottom:24px}.header-mark{display:none}.app h1{font-size:24px}.card{padding:18px 14px}.form{flex-wrap:wrap}.form label:first-child{flex:1 0 100%}.form label.short{flex:1}.form .primary{flex:1}.stats{gap:18px}.stat{gap:6px}.stat strong{font-size:18px}.ledger .stat:first-child{flex:1 0 100%}.ledger .stats{gap:14px}.row{gap:8px}.tag{font-size:10px;padding:3px 5px}.task-check{min-width:36px}.foot{font-size:10px}}
`;
const taskApp=`import {useState} from 'react';
import {useTasks} from './hooks/useTasks';
import {TaskForm} from './components/TaskForm';
import {TaskList} from './components/TaskList';
import './styles.css';
export default function App(){
 const {tasks,loading,busy,error,add,toggle,remove}=useTasks();
 const [filter,setFilter]=useState('全部');
 const done=tasks.filter(task=>task.done).length;
 const visible=tasks.filter(task=>filter==='全部'||(filter==='已完成'?task.done:!task.done));
 return <main className="app"><header className="app-header"><div><span className="eyebrow">PERSONAL WORKSPACE</span><h1>专注任务看板</h1><p className="subtitle">少一点分心，让下一步更清晰。</p></div><span className="header-mark">每日专注 / 任务</span></header><section className="stats" aria-label="任务概览"><div className="stat"><span>全部任务</span><strong>{tasks.length}</strong></div><div className="stat"><span>进行中</span><strong>{tasks.length-done}</strong></div><div className="stat"><span>已完成</span><strong>{done}</strong></div></section><section className="card"><h2>我的任务</h2><TaskForm disabled={busy||loading} onAdd={add}/><div className="filters" aria-label="筛选任务">{['全部','进行中','已完成'].map(value=><button type="button" key={value} className={'filter '+(filter===value?'active':'')} aria-pressed={filter===value} onClick={()=>setFilter(value)}>{value}</button>)}</div>{error&&<p className="error" role="alert">{error}</p>}<TaskList tasks={visible} loading={loading} disabled={busy} onToggle={toggle} onRemove={remove}/></section><p className="foot">平台持久化 · 业务记录独立于代码版本保存</p></main>;
}`;
const ledgerApp=`import {useEntries} from './hooks/useEntries';
import {EntryForm} from './components/EntryForm';
import {EntryList} from './components/EntryList';
import {formatMoney,totalAmount} from './lib/money';
import './styles.css';
export default function App(){
 const {items,loading,busy,error,add,remove}=useEntries();
 const total=totalAmount(items);
 return <main className="app ledger"><header className="app-header"><div><span className="eyebrow">PERSONAL LEDGER</span><h1>轻量记账</h1><p className="subtitle">记下每一笔，让开销一目了然。</p></div><span className="header-mark">支出账本 / CNY</span></header><section className="stats" aria-label="支出概览"><div className="stat"><span>总支出</span><strong>{formatMoney(total)}</strong></div><div className="stat"><span>记录数</span><strong>{items.length}</strong></div><div className="stat"><span>平均支出</span><strong>{formatMoney(items.length?total/items.length:0)}</strong></div></section><section className="card"><h2>支出记录</h2><EntryForm disabled={busy||loading} onAdd={add}/>{error&&<p className="error" role="alert">{error}</p>}<EntryList items={items} loading={loading} disabled={busy} onRemove={remove}/></section><p className="foot">平台持久化 · 业务记录独立于代码版本保存</p></main>;
}`;
const taskForm=`import {useState} from 'react';
export function TaskForm({disabled,onAdd}:{disabled:boolean;onAdd:(title:string,priority:string)=>Promise<boolean>}){
 const [title,setTitle]=useState(''),[priority,setPriority]=useState('普通');
 return <form className="form" onSubmit={e=>{e.preventDefault();void onAdd(title.trim(),priority).then(ok=>{if(ok)setTitle('');});}}><label>新任务<input aria-label="新任务" required placeholder="接下来想完成什么？" value={title} onChange={e=>setTitle(e.target.value)} maxLength={200} disabled={disabled}/></label><label className="short">优先级<select aria-label="优先级" value={priority} onChange={e=>setPriority(e.target.value)} disabled={disabled}><option>普通</option><option>重要</option></select></label><button className="primary" disabled={disabled||!title.trim()}>添加任务</button></form>;
}`;
const entryForm=`import {useState} from 'react';
export function EntryForm({disabled,onAdd}:{disabled:boolean;onAdd:(title:string,amount:number)=>Promise<boolean>}){
 const [title,setTitle]=useState(''),[amount,setAmount]=useState('');
 const valid=!!title.trim()&&Number.isFinite(Number(amount))&&Number(amount)>0;
 return <form className="form" onSubmit={e=>{e.preventDefault();if(valid)void onAdd(title.trim(),Number(amount)).then(ok=>{if(ok){setTitle('');setAmount('');}});}}><label>支出名称<input aria-label="支出名称" required placeholder="这笔钱花在哪里？" value={title} onChange={e=>setTitle(e.target.value)} maxLength={200} disabled={disabled}/></label><label className="short">金额（元）<input aria-label="支出金额" required type="number" min="0.01" step="0.01" placeholder="0.00" value={amount} onChange={e=>setAmount(e.target.value)} disabled={disabled}/></label><button className="primary" disabled={disabled||!valid}>记一笔</button></form>;
}`;
const taskList=`import type {AppRecord} from '@app/data';
import type {Task} from '../types/task';
export function TaskList({tasks,loading,disabled,onToggle,onRemove}:{tasks:AppRecord<Task>[];loading:boolean;disabled:boolean;onToggle:(task:AppRecord<Task>)=>Promise<boolean>;onRemove:(task:AppRecord<Task>)=>Promise<boolean>}){
 if(loading)return <p className="empty" role="status">正在读取任务…</p>;
 if(!tasks.length)return <div className="empty"><strong>留一点空间给下一步</strong><span>还没有符合筛选的任务，添加一个目标或切换状态。</span></div>;
 return <ul className="records">{tasks.map(task=><li className="row" key={task.id}><label className="task-check"><input type="checkbox" aria-label={'完成 '+task.title} checked={task.done} disabled={disabled} onChange={()=>void onToggle(task)}/></label><span className={'name '+(task.done?'done':'')}>{task.title}</span><span className={'tag '+(task.priority==='重要'?'important':'')}>{task.priority}</span><button type="button" className="delete" aria-label={'删除 '+task.title} disabled={disabled} onClick={()=>void onRemove(task)}>删除</button></li>)}</ul>;
}`;
const entryList=`import type {AppRecord} from '@app/data';
import type {Entry} from '../types/entry';
import {formatMoney} from '../lib/money';
export function EntryList({items,loading,disabled,onRemove}:{items:AppRecord<Entry>[];loading:boolean;disabled:boolean;onRemove:(entry:AppRecord<Entry>)=>Promise<boolean>}){
 if(loading)return <p className="empty" role="status">正在读取支出…</p>;
 if(!items.length)return <div className="empty"><strong>从第一笔支出开始</strong><span>记下名称和金额，账本会帮你汇总。</span></div>;
 return <ul className="records">{items.map(item=><li className="row" key={item.id}><span className="name">{item.title}</span><strong>{formatMoney(item.amount)}</strong><button type="button" className="delete" aria-label={'删除 '+item.title} disabled={disabled} onClick={()=>void onRemove(item)}>删除</button></li>)}</ul>;
}`;
const money=`import type {Entry} from '../types/entry';
export const formatMoney=(amount:number)=>'¥'+amount.toFixed(2);
export const totalAmount=(entries:Entry[])=>entries.reduce((sum,entry)=>sum+entry.amount,0);
`;
