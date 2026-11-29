export async function api<T>(path:string,data?:unknown):Promise<T>{
 const response=await fetch('/api/'+path,{method:data===undefined?'GET':'POST',headers:data===undefined?undefined:{'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data),cache:'no-store'});
 const result=await response.json();if(!response.ok)throw new Error(result.error||'请求失败');return result as T;
}
