import { createHash } from 'node:crypto';
const bootstrap=`(()=>{
 let bound=false;let port;let next=0;const pending=new Map();
 window.addEventListener('message',event=>{
  if(bound||event.source!==window.parent||event.data?.type!=='builder.init'||!event.ports[0])return;
  bound=true;port=event.ports[0];
  window.__APP_RPC__=(method,args)=>new Promise((resolve,reject)=>{
   const id=String(++next);const timer=setTimeout(()=>{pending.delete(id);reject(new Error('数据请求超时'));},15000);
   pending.set(id,{resolve,reject,timer});port.postMessage({id,method,args});
  });
  port.onmessage=event=>{const m=event.data;const p=pending.get(m?.id);if(!p)return;clearTimeout(p.timer);pending.delete(m.id);m.error?p.reject(new Error(m.error)):p.resolve(m.result);};port.start();
  const observe=(status,message)=>window.__APP_RPC__('observe',{status,message:String(message||'').slice(0,2000),dom:String(document.body.innerText||'').slice(0,1200),nodes:document.querySelectorAll('button,input,[role="button"],[data-ui-id]').length}).catch(()=>{});
  window.addEventListener('error',e=>{const message=String(e.message).slice(0,2000);window.__APP_RPC__('error',{message}).catch(()=>{});observe('error',message);});
  window.addEventListener('unhandledrejection',e=>{const message=String(e.reason?.message||e.reason).slice(0,2000);window.__APP_RPC__('error',{message}).catch(()=>{});observe('error',message);});
  const css=document.createElement('style');css.textContent=event.data.css;document.head.append(css);
  const url=URL.createObjectURL(new Blob([event.data.js],{type:'text/javascript'}));const script=document.createElement('script');script.src=url;script.onload=()=>{URL.revokeObjectURL(url);setTimeout(()=>observe('ready',''),400);};script.onerror=()=>{URL.revokeObjectURL(url);window.__APP_RPC__('error',{message:'预览脚本加载失败'}).catch(()=>{});observe('error','预览脚本加载失败');};document.body.append(script);
 });
})();`;
export function runnerResponse() {
 const hash=createHash('sha256').update(bootstrap).digest('base64');
 return new Response('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>应用预览</title></head><body style="margin:0"><div id="root"></div><script>'+bootstrap+'</script></body></html>',{headers:{
  'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
  'Content-Security-Policy':"sandbox allow-scripts allow-forms; default-src 'none'; script-src 'sha256-"+hash+"' blob:; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
  'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
 }});
}
