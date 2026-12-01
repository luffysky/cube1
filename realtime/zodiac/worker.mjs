// V0.12 isolated Cloudflare guest room service. No Games credentials.
import {OnlineRoom} from './online-room.js';
import {ROOM_CODE,PROTOCOL,secret} from './online-protocol.js';
import {LIMITS,freshAdmission,admit,hashAddress} from './admission.js';
const RELEASE='0.12.0',PROD='https://zodiac-grand-prix.vercel.app';
function originAllowed(req,env){return new Set([PROD,...(env.ROOM_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean)]).has(req.headers.get('Origin'))}
const enabled=env=>env.ROOMS_ENABLED==='true';
const reply=(status,code)=>new Response(JSON.stringify({code}),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
export default {async fetch(req,env){
 const u=new URL(req.url);
 if(u.pathname==='/healthz'&&req.method==='GET'){const headers={'cache-control':'no-store','vary':'Origin'};if(originAllowed(req,env))headers['Access-Control-Allow-Origin']=req.headers.get('Origin');return Response.json({ok:true,protocol:PROTOCOL,release:RELEASE,accepting:enabled(env),admission:true},{headers})}
 if(!enabled(env))return reply(503,'SERVICE_DISABLED');
 let m=/^\/rooms\/([A-HJ-NP-Z2-9]{12})$/.exec(u.pathname),op=u.searchParams.get('op');
 if(!m||!ROOM_CODE.test(m[1])||!['create','join'].includes(op)||[...u.searchParams].length!==1||req.method!=='GET'||req.headers.get('Upgrade')?.toLowerCase()!=='websocket'||!originAllowed(req,env))return reply(403,'FORBIDDEN');
 // Cloudflare sets this header at its edge. Never log or persist the raw address.
 const ip=req.headers.get('CF-Connecting-IP');if(!ip||ip.length>64||!/^[0-9a-f:.]+$/i.test(ip))return reply(403,'ADDRESS_REQUIRED');
 let gate=env.ADMISSION.get(env.ADMISSION.idFromName('zodiac-admission-v1')),r=await gate.fetch('https://internal/admit',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code:m[1],op,ip})});if(!r.ok)return r;
 return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req)
}};
export class AdmissionGate{
 constructor(ctx,env){this.ctx=ctx;this.env=env}
 async fetch(req){
  if(req.method!=='POST'||new URL(req.url).pathname!=='/admit')return reply(405,'METHOD');
  let v;try{v=await req.json()}catch{return reply(400,'JSON')}
  if(!v||typeof v.ip!=='string'||v.ip.length>64)return reply(400,'IP');
  const now=Date.now();const outcome=await this.ctx.storage.transaction(async tx=>{
   let state=await tx.get('gate')||freshAdmission(now);
   if(!state.salt||state.day!==Math.floor(now/86400000))state.salt=secret();
   let ip=await hashAddress(v.ip,state.salt),result=admit(state,{code:v.code,op:v.op,ip,now},LIMITS);
   await tx.put('gate',state);return result
  });return reply(outcome.status,outcome.ok?'ADMITTED':outcome.code)
 }
}
export class ZodiacRoom{
 constructor(ctx,env){this.ctx=ctx;this.env=env;this.room=null;this.timer=null}
 schedule(room){if(this.timer)clearTimeout(this.timer);const step=()=>{this.timer=null;if(room.closed||this.room!==room)return;try{room.tick()}catch{room.shutdown('simulation error');return}if(!room.closed)this.timer=setTimeout(step,room.phase==='race'?16:room.phase==='countdown'?50:500)};this.timer=setTimeout(step,room.phase==='race'?16:50)}
 async fetch(req){
  const u=new URL(req.url),code=u.pathname.split('/').at(-1),op=u.searchParams.get('op');
  if(!enabled(this.env)||!originAllowed(req,this.env)||req.headers.get('Upgrade')?.toLowerCase()!=='websocket'||!ROOM_CODE.test(code)||!['create','join'].includes(op))return reply(403,'FORBIDDEN');
  if(op==='create'){if(this.room&&!this.room.closed)return reply(409,'EXISTS');this.room=new OnlineRoom(code);this.schedule(this.room)}
  else if(!this.room||this.room.closed||this.room.phase==='empty')return reply(410,'ROOM_EXPIRED');
  const pair=new WebSocketPair(),client=pair[0],server=pair[1];server.accept();
  const room=this.room,p=room.connect(s=>{if(server.readyState===1)server.send(s)},(c,r)=>server.close(c,r));
  if(p){server.addEventListener('message',e=>{
    if(typeof e.data!=='string'||e.data.length>2048){server.close(1009,'size');room.disconnect(p);return}
    if(!p.member){let v;try{v=JSON.parse(e.data)}catch{}if(v?.type!=='hello'||(op==='create'?v.create!==true||!!v.resume:v.create===true)){server.close(1008,'admission mismatch');room.disconnect(p);return}}
    room.clock=Date.now();room.receive(p,e.data);if(room.phase==='countdown')this.schedule(room)
   });server.addEventListener('close',()=>room.disconnect(p));server.addEventListener('error',()=>room.disconnect(p))}
  return new Response(null,{status:101,webSocket:client})
 }
}
