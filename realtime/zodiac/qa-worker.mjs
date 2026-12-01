// Local workerd integration; no remote Cloudflare resources or credentials.
import assert from 'node:assert/strict';import {Miniflare} from 'miniflare';import {build} from 'esbuild';
import {newCode,DEFAULT_ROOM} from './online-protocol.js';
export async function workerQA(){
 const bundle=await build({entryPoints:['worker.mjs'],bundle:true,write:false,format:'esm',platform:'browser',target:'es2022'});
 const mf=new Miniflare({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-07-01',durableObjects:{ROOMS:'ZodiacRoom',ADMISSION:'AdmissionGate'},bindings:{ROOMS_ENABLED:'true'}});
 const origin='https://zodiac-grand-prix.vercel.app',base='https://room.test',code=newCode();let sockets=[];
 const upgrade=(c,op,ip='192.0.2.1',o=origin)=>mf.dispatchFetch(base+'/rooms/'+c+'?op='+op,{headers:{Upgrade:'websocket',Origin:o,'CF-Connecting-IP':ip}});
 const wrap=res=>{assert.equal(res.status,101);let ws=res.webSocket;assert(ws);let messages=[],waiters=[];ws.addEventListener('message',e=>{let v=JSON.parse(e.data);messages.push(v);for(let fn of [...waiters])fn(v)});ws.accept();sockets.push(ws);return {ws,messages,send:v=>ws.send(JSON.stringify(v)),wait:(pred,ms=12000)=>new Promise((resolve,reject)=>{let old=messages.find(pred);if(old)return resolve(old);let timer=setTimeout(()=>{waiters=waiters.filter(x=>x!==fn);reject(Error('Worker message timeout'))},ms);function fn(v){if(pred(v)){clearTimeout(timer);waiters=waiters.filter(x=>x!==fn);resolve(v)}}waiters.push(fn)})}};
 const hello=(role,create)=>({type:'hello',protocol:1,create,role,outfit:0,config:{...DEFAULT_ROOM}});
 try{
  let health=await mf.dispatchFetch(base+'/healthz',{headers:{Origin:origin}});assert.equal(health.headers.get('Access-Control-Allow-Origin'),origin);assert((await health.json()).accepting);
  assert.equal((await upgrade(code,'join')).status,404);assert.equal((await upgrade(code,'create','192.0.2.1','https://untrusted.test')).status,403);
  let a=wrap(await upgrade(code,'create'));a.send(hello(0,true));await a.wait(v=>v.type==='welcome');
  let b=wrap(await upgrade(code,'join','192.0.2.2'));b.send(hello(3,false));let wb=await b.wait(v=>v.type==='welcome');a.send({type:'ready',ready:true});b.send({type:'ready',ready:true});await a.wait(v=>v.type==='lobby'&&v.room.members.length===2&&v.room.members.every(m=>m.ready));
  a.send({type:'start'});let pa=await a.wait(v=>v.type==='prepare'),pb=await b.wait(v=>v.type==='prepare');a.send({type:'loaded',game:pa.game});b.send({type:'loaded',game:pb.game});
  await a.wait(v=>v.type==='state'&&v.phase==='race');let input={type:'input',seq:0,steer:0,throttle:true,brake:false,drift:false,boost:false,skill:false,item:false,tactic:false,route:false};
  a.send(input);b.send(input);let sa=await a.wait(v=>v.type==='state'&&v.phase==='race'&&v.state.players.find(x=>x.id===0).speed>0);let sb=await b.wait(v=>v.type==='state'&&v.phase==='race'&&v.state.players.find(x=>x.id===3).speed>0);assert.equal(sa.state.players.length,12);assert.equal(sb.state.players.length,12);
  a.send({...input,seq:1,x:999});await a.wait(v=>v.type==='error'&&v.code==='INPUT');
  b.ws.close(1000,'test disconnect');await a.wait(v=>v.type==='lobby'&&v.room.members.some(m=>m.id===wb.member&&!m.connected));let c=wrap(await upgrade(code,'join','192.0.2.2'));c.send({type:'hello',protocol:1,resume:wb.token});let wc=await c.wait(v=>v.type==='welcome');assert.equal(wc.member,wb.member);
  return {runtime:'Miniflare local workerd',clients:2,ai:10,unknownJoinRejected:true,originRejected:true,forgedInputRejected:true,reconnected:true}
 }finally{for(let ws of sockets)try{ws.close(1000,'test complete')}catch{}await mf.dispose()}
}
