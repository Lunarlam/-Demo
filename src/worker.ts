import { tx, one, exec, run, event } from './server/db';
import { type Run } from './lib/contracts';
import { executeRun } from './agent/orchestrator';
import {forgetRunSecret} from './server/model-settings';
let stopping=false;process.on('SIGINT',()=>{stopping=true;});process.on('SIGTERM',()=>{stopping=true;});
console.log('Builder Worker ready. Polling persistent SQLite queue.');
while(!stopping){
 const job=tx(()=>{
  const r=one<Run>('SELECT * FROM runs WHERE status NOT IN (?,?,?) AND lease<? ORDER BY created LIMIT 1','completed','failed','cancelled',Date.now());
  if(!r)return null;
  if(r.cancel){exec('UPDATE runs SET status=?,lease=0 WHERE id=?','cancelled',r.id);event(r.id,'run.status',{status:'cancelled'});forgetRunSecret(r.id);return null;}
  exec('UPDATE runs SET fence=fence+1,lease=? WHERE id=?',Date.now()+30000,r.id);return run(r.id);
 });
 if(!job){await new Promise(resolve=>setTimeout(resolve,500));continue;}
 console.log('Run started',job.id,job.mode);
 const heartbeat=setInterval(()=>exec('UPDATE runs SET lease=? WHERE id=? AND fence=? AND status NOT IN (?,?,?)',Date.now()+30000,job.id,job.fence,'completed','failed','cancelled'),5000);
 try{await executeRun(job);console.log('Run completed',job.id);}
 catch(e){tx(()=>{const latest=run(job.id);if(latest.fence!==job.fence||['completed','failed','cancelled'].includes(latest.status))return;const status=latest.cancel?'cancelled':'failed';const error=latest.cancel?'任务已停止':e instanceof Error?e.message:'任务失败';exec('UPDATE runs SET status=?,error=?,lease=0 WHERE id=?',status,error.slice(0,4000),job.id);forgetRunSecret(job.id);event(job.id,'run.status',{status,error:error.slice(0,4000)});});console.error('Run failed',job.id,e instanceof Error?e.message:'unknown');}
 finally{clearInterval(heartbeat);}
}
