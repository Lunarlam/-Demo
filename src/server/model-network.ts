import {lookup} from 'node:dns/promises';
import {BlockList,isIP} from 'node:net';
import {request as httpsRequest} from 'node:https';
import {AppError} from '../lib/contracts';
const blocked=new BlockList();
for(const [address,prefix] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]] as const)blocked.addSubnet(address,prefix,'ipv4');
const globalIPv6=new BlockList();globalIPv6.addSubnet('2000::',3,'ipv6');
blocked.addSubnet('2001::',23,'ipv6');blocked.addSubnet('2001:db8::',32,'ipv6');blocked.addSubnet('2002::',16,'ipv6');
export function publicAddress(address:string){
 const family=isIP(address);
 return family===4?!blocked.check(address,'ipv4'):family===6&&globalIPv6.check(address,'ipv6')&&!blocked.check(address,'ipv6');
}
export function endpoint(raw:string){
 let url:URL;try{url=new URL(raw);}catch{throw new AppError('请输入完整的 API Base URL');}
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||(url.port&&url.port!=='443'))throw new AppError('自配接口只允许无凭据、无查询参数的 HTTPS 标准端口地址');
 const host=url.hostname.replaceAll('[','').replaceAll(']','');
 if((isIP(host)&&!publicAddress(host))||host==='localhost'||host.endsWith('.localhost')||host.endsWith('.local'))throw new AppError('不能连接本机或私有网络');
 return url.toString().endsWith('/')?url.toString().slice(0,-1):url.toString();
}
export async function publicEndpoint(raw:string){
 const url=new URL(endpoint(raw));const host=url.hostname.replaceAll('[','').replaceAll(']','');
 let addresses;try{addresses=await lookup(host,{all:true});}catch{throw new AppError('无法解析模型接口域名');}
 if(!addresses.length||addresses.some(a=>!publicAddress(a.address)))throw new AppError('模型接口必须解析到公网地址');
 return {url,addresses};
}
// Resolve and validate on every request, then pin that exact address for the TLS connection.
// Redirects are deliberately not followed, so Authorization cannot move to another host.
export const modelFetch:typeof fetch=async(input,init)=>{
 if(typeof input!=='string'&&!(input instanceof URL))throw new AppError('不支持的模型请求');
 const {url,addresses}=await publicEndpoint(String(input));const address=addresses[0];
 const body=init?.body;if(body!=null&&typeof body!=='string')throw new AppError('不支持的模型请求内容');
 const headers=Object.fromEntries(new Headers(init?.headers).entries());
 return await new Promise<Response>((resolve,reject)=>{
  const req=httpsRequest(url,{method:init?.method||'GET',headers,signal:init?.signal||undefined,lookup:(_host,_options,callback)=>callback(null,address.address,address.family)},res=>{
   if(res.statusCode&&res.statusCode>=300&&res.statusCode<400){res.resume();reject(new AppError('模型接口不允许重定向'));return;}
   const chunks:Uint8Array[]=[];let size=0;
   res.on('data',(chunk:Uint8Array)=>{size+=chunk.length;if(size>4000000){res.destroy();reject(new AppError('模型响应过大'));return;}chunks.push(chunk);});
   res.on('error',()=>reject(new AppError('模型响应读取失败')));
   res.on('end',()=>{const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}resolve(new Response(bytes,{status:res.statusCode||502,headers:{'content-type':String(res.headers['content-type']||'application/json')}}));});
  });
  req.setTimeout(120000,()=>req.destroy(new Error('timeout')));
  req.on('error',()=>reject(new AppError('模型连接失败，请检查接口、网络或密钥')));
  req.end(body||undefined);
 });
};
