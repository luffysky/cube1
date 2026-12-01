// One room, one authoritative Race. Transport adapters own socket and timer lifetimes.
import {Race,DT} from './simulation.js';
import {PROTOCOL,ROOM_CODE,TOKEN,DEFAULT_ROOM,INPUT_KEYS,ACTION_KEYS,roleOk,outfitOk,configOk,inputOk,secret} from './online-protocol.js';
const neutral=()=>({steer:0,throttle:false,brake:false,drift:false,boost:false,skill:false,item:false,tactic:false,route:false});
const limit=4,GRACE=30000,ROOM_TTL=12*60*1000,LOBBY_TTL=4*60*1000;
export function networkSnapshot(r){
 let v=r.snapshot();v.players=v.players.map(p=>{let a=r.racers.find(a=>a.id===p.id);return {...p,s:a.s,ai:a.ai,routeUsed:{...a.routeUsed},slip:a.slip,slow:a.slow,heavy:a.heavy,air:a.air,vy:a.vy,trail:a.id===5?a.trail.map(q=>({...q})):undefined}});
 v.pickups=r.pickups.map(p=>p.active?1:0);v.shots=r.shots.map(p=>({...p}));v.traps=r.traps.map(p=>({...p}));delete v.stats;return v
}
export class OnlineRoom{
 constructor(code,now=Date.now()){if(!ROOM_CODE.test(code))throw Error('room code');this.code=code;this.created=now;this.activity=now;this.phase='empty';this.members=new Map();this.peers=new Set();this.host=null;this.config={...DEFAULT_ROOM};this.game=0;this.race=null;this.lastStep=now;this.acc=0;this.events=[];this.nextBroadcast=0;this.deadline=0;this.finishAt=null;this.closed=false}
 connect(send,close,now=Date.now()){if(this.closed||this.peers.size>=8){close(1008,'room unavailable');return null}let p={send,close,member:null,created:now,window:now,count:0,lastSeq:-1,invalid:0};this.peers.add(p);return p}
 send(p,msg){if(this.peers.has(p))try{p.send(JSON.stringify(msg))}catch{this.disconnect(p)}}
 fail(p,code,message){this.send(p,{type:'error',code,message})}
 public(){return {code:this.code,phase:this.phase,host:this.host,config:{...this.config},game:this.game,members:[...this.members.values()].map(m=>({id:m.id,role:m.role,outfit:m.outfit,ready:m.ready,loaded:m.loaded,connected:!!m.peer})),ai:12-this.members.size,deadline:this.deadline}}
 broadcast(msg){let data=JSON.stringify(msg);for(let p of [...this.peers])if(p.member)try{p.send(data)}catch{this.disconnect(p)}}
 lobby(){this.broadcast({type:'lobby',room:this.public()})}
 configMessage(){return {type:'prepare',game:this.game,config:{...this.config},hostRole:this.race.selected,humans:[...this.members.values()].map(m=>({id:m.id,role:m.role,outfit:m.outfit})),state:networkSnapshot(this.race)}}
 stateMessage(){return {type:'state',game:this.game,phase:this.phase,remaining:this.phase==='countdown'?Math.max(0,this.deadline-this.clock):0,state:networkSnapshot(this.race),events:[]}}
 welcome(p,m){this.send(p,{type:'welcome',protocol:PROTOCOL,member:m.id,token:m.token,room:this.public(),nextSeq:m.seq+1});if(this.race&&['loading','countdown','race','finished'].includes(this.phase)){this.send(p,this.configMessage());this.send(p,this.stateMessage())}this.lobby()}
 hello(p,v,now){
 if(v.protocol!==PROTOCOL||p.member){this.fail(p,'PROTOCOL','版本不相容或已登入房間');return}
 if(typeof v.resume==='string'&&TOKEN.test(v.resume)){
  const m=[...this.members.values()].find(m=>m.token===v.resume);if(!m||(!m.peer&&m.disconnectedAt&&now-m.disconnectedAt>GRACE)){this.fail(p,'RESUME_EXPIRED','重連資格已過期');return}
  if(m.peer){let old=m.peer;this.peers.delete(old);old.member=null;try{old.close(4001,'replaced')}catch{}}
  m.peer=p;m.disconnectedAt=0;p.member=m.id;m.input=neutral();m.edges={};m.lastInput=now;
  if(this.race){let a=this.race.racers.find(a=>a.id===m.role);if(a)a.ai=false}
  this.welcome(p,m);return
 }
 if(v.create===true&&this.phase!=='empty'){this.fail(p,'EXISTS','房間代碼已使用');return}
 if(this.phase==='empty'){if(v.create!==true){this.fail(p,'NOT_FOUND','找不到房間');return}if(!configOk(v.config)){this.fail(p,'CONFIG','房間設定不符');return}}
 else if(this.phase!=='lobby'){this.fail(p,'STARTED','房間已開賽，只接受重連');return}
 if(!roleOk(v.role)||!outfitOk(v.outfit)){this.fail(p,'ROLE','角色或造型不符');return}
 if(this.members.size>=limit){this.fail(p,'FULL','真人名額已滿');return}
 if([...this.members.values()].some(m=>m.role===v.role)){this.fail(p,'ROLE_USED','這隻生肖已被選擇');return}
 if(this.phase==='empty'){this.phase='lobby';this.config={...v.config};this.activity=now}
 const id='P'+[1,2,3,4].find(n=>!this.members.has('P'+n));
 let m={id,token:secret(),role:v.role,outfit:v.outfit,peer:p,ready:false,loaded:false,seq:-1,lastInput:now,input:neutral(),edges:{},disconnectedAt:0};this.members.set(id,m);p.member=id;if(!this.host)this.host=id;this.welcome(p,m)
 }
 receive(p,raw,now=Date.now()){
 if(!this.peers.has(p)||this.closed)return;
 if(typeof raw!=='string'||raw.length>2048){this.fail(p,'SIZE','封包過大');p.close(1009,'size');this.disconnect(p,now);return}
 if(now-p.window>=1000){p.window=now;p.count=0}
 if(++p.count>65){this.fail(p,'RATE','操作頻率超限');if(++p.invalid>8){p.close(1008,'rate');this.disconnect(p,now)}return}
 let v;try{v=JSON.parse(raw)}catch{this.fail(p,'JSON','封包格式不符');return}if(!v||typeof v!=='object'||Array.isArray(v))return;
 if(v.type==='hello'){this.hello(p,v,now);return}let m=this.members.get(p.member);if(!m||m.peer!==p){this.fail(p,'HELLO','先加入房間');return}
 if(v.type==='ping'){this.send(p,{type:'pong',sent:Number.isFinite(v.sent)?v.sent:0});return}
 if(v.type==='leave'){this.leave(m,now);return}
 if(v.type==='input'){
  if(this.phase!=='race'||!inputOk(v,m.seq)){this.fail(p,'INPUT','輸入不符或尚未開賽');return}
  m.seq=v.seq;m.lastInput=now;for(let k of ACTION_KEYS)if(v[k]&&!m.input[k])m.edges[k]=true;m.input={steer:v.steer,...Object.fromEntries(INPUT_KEYS.map(k=>[k,v[k]]))};return
 }
 if(v.type==='loaded'&&this.phase==='loading'&&v.game===this.game){m.loaded=true;this.lobby();this.maybeCountdown(now);return}
 if(v.type==='reset'&&this.phase==='finished'&&m.id===this.host){this.reset(now);return}
 if(this.phase!=='lobby'){this.fail(p,'PHASE','目前不能更改房間');return}
 this.activity=now;
 if(v.type==='role'){
  if(!roleOk(v.role)||!outfitOk(v.outfit)||[...this.members.values()].some(o=>o!==m&&o.role===v.role)){this.fail(p,'ROLE_USED','生肖已被選擇或不符');return}
  m.role=v.role;m.outfit=v.outfit;m.ready=false;this.lobby();return
 }
 if(v.type==='ready'&&typeof v.ready==='boolean'){m.ready=v.ready;this.lobby();return}
 if(v.type==='configure'){
  if(m.id!==this.host||!configOk(v.config)){this.fail(p,'HOST','只有房主可設定合法規則');return}
  this.config={...v.config};for(let m of this.members.values())m.ready=false;this.lobby();return
 }
 if(v.type==='start'){
  if(m.id!==this.host||this.members.size<2||[...this.members.values()].some(x=>!x.peer||!x.ready)){this.fail(p,'NOT_READY','至少兩名真人，且所有玩家在線並準備完成');return}
  try{let roles=[...this.members.values()].map(x=>x.role);this.race=new Race({...this.config,selected:m.role,humans:roles,assist:true,avoidance:true,autoRun:false,seed:2401+this.game});this.phase='loading';this.game++;this.deadline=now+45000;for(let x of this.members.values()){x.loaded=false;x.input=neutral();x.edges={};x.seq=-1}this.broadcast(this.configMessage());this.lobby()}catch{this.reset(now);this.fail(p,'BUILD','伺服器未能建立賽道')}return
 }
 this.fail(p,'COMMAND','不支援的操作')
 }
 maybeCountdown(now){if(this.phase==='loading'&&[...this.members.values()].every(m=>m.peer&&m.loaded)){this.phase='countdown';this.deadline=now+3000;this.lastStep=now;this.acc=0;this.lobby()}}
 reset(now){this.phase='lobby';this.race=null;this.deadline=0;this.finishAt=null;this.events=[];this.activity=now;for(let m of this.members.values()){m.ready=false;m.loaded=false;m.input=neutral();m.edges={}}this.lobby()}
 disconnect(p,now=Date.now()){this.peers.delete(p);let m=this.members.get(p.member);if(!m||m.peer!==p)return;m.peer=null;m.disconnectedAt=now;m.ready=false;m.input=neutral();m.edges={};if(this.race){let a=this.race.racers.find(a=>a.id===m.role);if(a)a.ai=true}this.lobby()}
 leave(m,now){let p=m.peer;if(p){this.disconnect(p,now);try{p.close(1000,'left')}catch{}}this.members.delete(m.id);if(this.host===m.id)this.host=this.members.keys().next().value||null;if(this.phase==='loading'||this.phase==='countdown')this.reset(now);else this.lobby();if(!this.members.size)this.shutdown('room empty')}
 shutdown(reason){if(this.closed)return;this.closed=true;this.phase='closed';for(let p of [...this.peers]){this.send(p,{type:'closed',reason});try{p.close(1000,reason)}catch{}}this.peers.clear();this.members.clear();this.race=null}
 tick(now=Date.now()){
 if(this.closed)return;this.clock=now;
 for(let p of [...this.peers])if(!p.member&&now-p.created>6000){try{p.close(1008,'hello timeout')}catch{}this.peers.delete(p)}
 for(let m of [...this.members.values()])if(!m.peer&&now-m.disconnectedAt>GRACE)this.leave(m,now);
 if(this.closed)return;
 if(now-this.created>ROOM_TTL||(['empty','lobby','finished'].includes(this.phase)&&now-this.activity>LOBBY_TTL)||(!this.members.size&&!this.peers.size)){this.shutdown('room expired');return}
 if(this.phase==='loading'&&now>this.deadline){this.broadcast({type:'notice',message:'載入逾時，已返回房間'});this.reset(now);return}
 if(this.phase==='countdown'){
  if([...this.members.values()].some(m=>!m.peer)){this.reset(now);return}
  if(now>=this.deadline){this.phase='race';this.lastStep=now;this.raceStarted=now;this.acc=0;this.finishAt=null;this.lobby()}
 }
 if(this.phase==='race'){
  this.acc=Math.min(.10,this.acc+Math.max(0,(now-this.lastStep)/1000));this.lastStep=now;
  while(this.acc>=DT){const inputs={};for(let m of this.members.values()){let x=this.race.racers.find(a=>a.id===m.role);if(!x||!m.peer)continue;if(now-m.lastInput>500){m.input=neutral();m.edges={}}inputs[m.role]={...m.input,...m.edges};m.edges={}}
   this.race.step(inputs);this.acc-=DT;this.events.push(...this.race.drain())}
  if([...this.members.values()].every(m=>this.race.racers.find(a=>a.id===m.role)?.done)&&this.finishAt===null)this.finishAt=this.race.time+30;
  if(this.race.racers.every(a=>a.done)||(this.finishAt!==null&&this.race.time>=this.finishAt)||now-this.raceStarted>360000){this.phase='finished';this.activity=now;this.broadcast({...this.stateMessage(),events:this.events.splice(0,160)});this.events=[];this.lobby();return}
 }
 if(['race','countdown'].includes(this.phase)&&now>=this.nextBroadcast){this.nextBroadcast=now+100;this.broadcast({...this.stateMessage(),events:this.events.splice(0,160)});this.events=[]}
 }
}
