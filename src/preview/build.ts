import * as esbuild from 'esbuild';
import ts from 'typescript';
import { createRequire } from 'node:module';
import { resolve, posix } from 'node:path';
import { AppError, type Files, type Artifact, type Validation } from '../lib/contracts';
const require=createRequire(import.meta.url);
const sdk=`export type AppRecord<T> = T & {id:string;revision:number};
declare global { interface Window { __APP_RPC__: (method:string, args:Record<string,unknown>)=>Promise<any>; } }
export const appData = {
 list: <T=Record<string,unknown>>(collection:string):Promise<AppRecord<T>[]> => window.__APP_RPC__('list',{collection}),
 create: <T=Record<string,unknown>>(collection:string,data:T):Promise<AppRecord<T>> => window.__APP_RPC__('create',{collection,data}),
 update: <T=Record<string,unknown>>(collection:string,id:string,data:Partial<T>,revision:number):Promise<AppRecord<T>> => window.__APP_RPC__('update',{collection,id,data,revision}),
 remove: (collection:string,id:string,revision:number):Promise<void> => window.__APP_RPC__('remove',{collection,id,revision}),
};`;
const entry=`import React from 'react';import {createRoot} from 'react-dom/client';import App from './App';
class Boundary extends React.Component<{children?:React.ReactNode},{error:string}> {
 state={error:''};static getDerivedStateFromError(e:Error){return {error:e.message};}
 componentDidCatch(e:Error){window.__APP_RPC__('error',{message:e.message}).catch(()=>{});}
 render(){return this.state.error ? React.createElement('p',{role:'alert'},'应用运行错误：'+this.state.error):this.props.children;}
}
createRoot(document.getElementById('root')!).render(React.createElement(Boundary,null,React.createElement(App)));
window.__APP_RPC__('ready',{}).catch(()=>{});
`;
export function validateFiles(files:Files) {
 if(!files['App.tsx'])throw new AppError('必须提供 App.tsx 和默认导出的 React 组件');
 if(Object.keys(files).length>12)throw new AppError('最多 12 个源码文件');
 let size=0;
 for(const [path,content] of Object.entries(files)) {
  if(!/^[a-zA-Z0-9_/-]+\.(tsx?|css)$/.test(path) || path.startsWith('/') || path.split('/').some(s=>s==='..'||s==='.') || ['sdk.ts','entry.tsx'].includes(path))throw new AppError('不允许的文件路径：'+path);
  if(content.length>100000)throw new AppError('单文件过大');size+=content.length;
 }
 if(size>240000)throw new AppError('源码总量超限');
}
export async function buildPreview(files:Files):Promise<{artifact:Artifact;report:Validation}> {
 validateFiles(files);
 const root=resolve('.virtual');const map=new Map<string,string>(Object.entries({...files,'sdk.ts':sdk,'entry.tsx':entry}).map(([p,c])=>[resolve(root,p),c]));
 const opts:ts.CompilerOptions={target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,moduleResolution:ts.ModuleResolutionKind.Bundler,jsx:ts.JsxEmit.ReactJSX,strict:true,skipLibCheck:true,noEmit:true,esModuleInterop:true,allowArbitraryExtensions:true,types:['react','react-dom'],lib:['lib.es2022.d.ts','lib.dom.d.ts']};
 const host=ts.createCompilerHost(opts);const read=host.readFile.bind(host),exists=host.fileExists.bind(host),source=host.getSourceFile.bind(host);
 host.readFile=p=>map.get(p)??read(p);host.fileExists=p=>map.has(p)||exists(p);
 const directoryExists=host.directoryExists?.bind(host);host.directoryExists=p=>p===root||[...map.keys()].some(f=>f.startsWith(p+'/'))||!!directoryExists?.(p);
 host.getSourceFile=(p,language,onError,createNew)=>map.has(p)?ts.createSourceFile(p,map.get(p)!,language,true):source(p,language,onError,createNew);
 host.resolveModuleNames=(names,containing)=>names.map(name=>name==='@app/data'?{resolvedFileName:resolve(root,'sdk.ts'),extension:ts.Extension.Ts}:ts.resolveModuleName(name,containing,opts,host).resolvedModule);
 const program=ts.createProgram([...map.keys()].filter(p=>!p.endsWith('.css')),opts,host);
 const diagnostics=ts.getPreEmitDiagnostics(program);
 if(diagnostics.length)throw new AppError(diagnostics.slice(0,12).map(d=>{const loc=d.file&&d.start!==undefined?d.file.getLineAndCharacterOfPosition(d.start):null;return (d.file ? d.file.fileName.replace(root+'/','')+':'+((loc?.line??0)+1)+' ':'')+ts.flattenDiagnosticMessageText(d.messageText,' ');}).join('\n'));
 const sourceFiles:Files={...files,'sdk.ts':sdk,'entry.tsx':entry};
 const result=await esbuild.build({entryPoints:['entry.tsx'],bundle:true,write:false,outfile:'bundle.js',format:'iife',platform:'browser',target:'es2022',jsx:'automatic',minify:true,logLevel:'silent',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'virtual-files',setup(build){
  build.onResolve({filter:/.*/},args=>{
   if(args.kind==='dynamic-import')return {errors:[{text:'不允许动态 import'}]};
   if(args.namespace && args.namespace!=='virtual')return;
   if(args.path==='@app/data')return {path:'sdk.ts',namespace:'virtual'};
   if(['react','react-dom/client','react/jsx-runtime','react/jsx-dev-runtime'].includes(args.path))return {path:require.resolve(args.path)};
   if(args.kind==='entry-point')return {path:args.path,namespace:'virtual'};
   if(!args.path.startsWith('.'))return {errors:[{text:'不允许的依赖：'+args.path}]};
   const p=posix.normalize(posix.join(posix.dirname(args.importer),args.path));const found=[p,p+'.tsx',p+'.ts',p+'/index.tsx',p+'/index.ts'].find(c=>Object.hasOwn(sourceFiles,c));
   return found?{path:found,namespace:'virtual'}:{errors:[{text:'文件不存在：'+p}]};
  });
  build.onLoad({filter:/.*/,namespace:'virtual'},args=>({contents:sourceFiles[args.path],loader:args.path.endsWith('.css')?'css':args.path.endsWith('.tsx')?'tsx':'ts'}));
 }}]});
 const artifact={js:result.outputFiles.find(f=>f.path.endsWith('.js'))?.text||'',css:result.outputFiles.find(f=>f.path.endsWith('.css'))?.text||''};
 if(!artifact.js||artifact.js.length+artifact.css.length>1500000)throw new AppError('产物为空或过大');
 return {artifact,report:{types:true,build:true,business:'not_tested'}};
}
