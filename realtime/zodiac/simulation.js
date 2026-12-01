import {SHAPES,bodyRadius,sweepBox,resolveStatic,confine,pairContact,landingSurface,occupiedObstacle,limitCeiling} from './collision.js';
import {buildBridges,bridgeNearby} from './bridges.js';
import {SURFACES,makeEnvironment,surfaceAt,gatePose,bridgeLift,mainBridgeProfile} from './environment.js';
import {mechanismAt,activateMechanism,mechanismWarning} from './race-mechanisms.js';
// Shared deterministic racing simulation. No DOM or renderer dependency.
export const DT=1/60, PI=Math.PI, TAU=2*PI;
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), mod=(x,n)=>((x%n)+n)%n, angle=x=>mod(x+PI,TAU)-PI, mix=(a,b,t)=>a+(b-a)*t;
export const ROSTER=[
["鼠","栗栗 ♀","Lili","捷徑發明家",0xaaa4b4,0xffc553,"🧀","捷徑穿梭","小型隧道通行；四秒內草地不減速。",90,96,60,72,10],
["牛","壯壯 ♂","ZhuangZhuang","力量領航者",0xba794e,0x75a690,"🌾","蠻牛衝鋒","蓄力衝撞，推開對手；重裝抗擊退。",72,70,95,98,12],
["虎","虎仔 ♂","Huzai","疾風戰王",0xf8a343,0xe95c54,"🍖","虎嘯飛撲","向前飛撲；落地後短暫爆發。",97,86,70,88,12],
["兔","卯兔","Rabbit","跳躍技巧型",0xffe7ee,0xe78db8,"🥕","彈跳連擊","高跳跨越陷阱，啟用飛躍捷徑。",90,94,55,76,9],
["龍","辰龍","Dragon","空中技巧型",0x70b9db,0xffcc70,"🍇","御風飛行","短距離飛行；可走空中捷徑。",92,80,73,80,13],
["蛇","巳蛇","Snake","柔性戰術型",0x9d83d4,0xffc9ed,"🥚","頭尾交換","立即交換頭尾與行駛方向；戰術鍵吐口水。",80,92,65,88,2],
["馬","午馬","Horse","耐力速度型",0xb98161,0x7eb9e3,"🌾","疾風長衝","持續衝刺；屁力消耗較低。",99,76,70,99,12],
["羊","未羊","Goat","地形技巧型",0xf1ddc7,0x7dc7a8,"🌿","山地攀越","使用陡峭山路捷徑；增強抓地。",78,90,70,86,10],
["猴","申猴","Monkey","道具戰術型",0xbb8055,0xffce68,"🍌","香蕉陷阱","投放香蕉，讓經過的選手打滑。",85,94,58,74,9],
["雞","酉雞","Chicken","滑翔技巧型",0xfff3db,0xe98279,"🌽","拍翅滑翔","滑翔避開地面陷阱；可用飛躍捷徑。",82,88,55,78,9],
["狗","戌狗","Dog","追蹤支援型",0xcb9868,0x86c3ec,"🦴","氣味追蹤","短暫強化尋路與速度。",88,93,75,92,10],
["豬","亥豬","Pig","重裝干擾型",0xf1a6b9,0xf5d27d,"🍠","暴走翻滾","飽食越高，翻滾衝撞越強。",72,68,94,96,12]
].map((v,id)=>({id,sign:v[0],name:v[1],en:v[2],role:v[3],color:v[4],accent:v[5],food:v[6],skill:v[7],desc:v[8],speed:v[9],handling:v[10],defense:v[11],stamina:v[12],cd:v[13],mass:[.62,1.65,1.15,.66,.95,.88,1.24,1.0,.77,.72,.95,1.42][id]}));
export const ITEMS=[{name:"催肥飼料",icon:"🍠",color:0xffb966},{name:"滑溜口水",icon:"💧",color:0x65d9ed},{name:"香蕉陷阱",icon:"🍌",color:0xffda66},{name:"泡泡護盾",icon:"🫧",color:0xc6a6ff}];
export const TACTIC={0:"起司誘餌",1:"大地壁壘",2:"猛虎爪擊",5:"吐口水"};
const LAYOUTS=[
{name:"天宮渡河",theme:"lantern",points:[[-37,0,-22],[-38,0,8],[-23,.1,30],[8,1.1,36],[33,3.1,25],[45,3.8,0],[31,1.3,-18],[42,.2,-36],[11,0,-47],[-18,0,-39]],colors:[0x99c9a0,0xaadcf0,0x4f657b,0xd97572],ramp:.245},
{name:"雪域山谷",theme:"snow",points:[[-42,0,-27],[-43,1,7],[-25,3,32],[5,4.4,45],[35,5,33],[49,3,4],[29,1.2,-12],[45,0,-32],[12,.5,-47],[-20,0,-43]],colors:[0xdde9f4,0xb8d8f4,0x677f99,0x6aade6],ramp:.267},
{name:"翡翠森林",theme:"forest",points:[[-38,0,-26],[-41,0,5],[-18,1,29],[6,2,22],[33,3.3,38],[46,3,8],[26,1.6,-13],[42,0,-34],[4,0,-48],[-24,0,-36]],colors:[0x7ebc8d,0xb2e0d7,0x526e72,0xe5b168],ramp:.225}
];
const cat=(a,b,c,d,t)=>.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
function path(points,closed,width,id){const samples=[];let len=0,n=points.length,count=closed?n:n-1;const get=i=>points[closed?mod(i,n):clamp(i,0,n-1)];for(let i=0;i<count;i++){const a=get(i-1),b=get(i),c=get(i+1),d=get(i+2);for(let j=0;j<24;j++){let t=j/24,p={x:cat(a[0],b[0],c[0],d[0],t),y:cat(a[1],b[1],c[1],d[1],t),z:cat(a[2],b[2],c[2],d[2],t)};if(samples.length){let o=samples.at(-1);len+=Math.hypot(p.x-o.x,p.z-o.z)}samples.push({...p,s:len})}}let end=closed?points[0]:points.at(-1),last=samples.at(-1);len+=Math.hypot(end[0]-last.x,end[2]-last.z);samples.push({x:end[0],y:end[1],z:end[2],s:len});
const out={id,width,len,samples,closed,ramp:null};out.at=(s,lane=0)=>{s=closed?mod(s,len):clamp(s,0,len);let lo=0,hi=samples.length-2;while(lo<hi){let k=Math.ceil((lo+hi)/2);if(samples[k].s<=s)lo=k;else hi=k-1}const a=samples[lo],b=samples[lo+1],t=clamp((s-a.s)/Math.max(.00001,b.s-a.s),0,1),h=Math.atan2(b.z-a.z,b.x-a.x);let y=mix(a.y,b.y,t)+(out.heightMod?out.heightMod(s):0);if(out.ramp){let q=(s-out.ramp.s)/out.ramp.length;if(q>=0&&q<1)y+=q*out.ramp.height}return {x:mix(a.x,b.x,t)-Math.sin(h)*lane,y,z:mix(a.z,b.z,t)+Math.cos(h)*lane,h,s,lane}};
out.project=(x,z)=>{let best=Infinity,p=null;for(let i=0;i<samples.length-1;i++){let a=samples[i],b=samples[i+1],dx=b.x-a.x,dz=b.z-a.z,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1),0,1),px=a.x+dx*t,pz=a.z+dz*t,e=(x-px)**2+(z-pz)**2;if(e<best){best=e;let s=mix(a.s,b.s,t),h=Math.atan2(dz,dx);p={x:px,z:pz,s,h,lane:-(x-px)*Math.sin(h)+(z-pz)*Math.cos(h),d:Math.sqrt(e)}}}p.y=out.at(p.s).y;return p};return out}

export const ZONE_DEFS=[
 [0,"地底鼠洞","tunnel",.073,.147,"🐭",0xf4c56b,"鑽入小型洞口，穿過地下通道"],
 [1,"破障石門","break",.179,0,"🐮",0xd4a575,"蓄力撞開石障，直線通過"],
 [2,"虎躍裂谷","pounce",.238,0,"🐯",0xff9361,"飛撲跨過前方低障礙"],
 [3,"花園踏石","stepping",.301,.355,"🐰",0xf6a3c5,"跳躍踏上專屬花園小徑"],
 [4,"浮雲天門","cloud",.384,.448,"🐲",0x82d5f1,"升空飛過高架雲橋"],
 [5,"逆向迴廊","reverse",.470,.512,"🐍",0xb9a3ee,"交換頭尾，接上反向入口"],
 [6,"疾風長廊","sprint",.552,0,"🐴",0x81bfee,"利用直線持續衝刺"],
 [7,"懸崖山徑","climb",.603,.661,"🐐",0x90d6a9,"沿陡峭山路攀越"],
 [8,"竹林狹道","trap",.701,0,"🐵",0xecc67a,"在狹道布置香蕉陷阱"],
 [9,"順風滑翔台","glide",.749,.804,"🐔",0xf7e8b5,"滑翔接上下降通道"],
 [10,"氣味迷徑","scent",.832,.884,"🐶",0x98d7ee,"追蹤氣味，找到捷徑"],
 [11,"豐收翻滾坡","roll",.920,0,"🐷",0xf3a4ba,"吃飼料增重，翻滾撞開草捆"]
].map(([id,name,kind,at,end,icon,color,desc])=>({id,name,kind,at,end,icon,color,desc}));
export function makeTrack(id=0){
 const cfg=LAYOUTS[clamp(id|0,0,2)],scale=[2.85,2.75,2.95][id]||2.85;
 const main=path(cfg.points.map(([x,y,z])=>[x*scale,y*1.65,z*scale]),true,6.2,"main");
 main.ramp={s:main.len*cfg.ramp,length:11,height:2.15};const bridgeProfile=mainBridgeProfile(main,id);main.heightMod=s=>bridgeLift(s,bridgeProfile);
 const zones=ZONE_DEFS.map(z=>({...z,s:z.at*main.len,approach:34,after:z.end?5:18,branch:null}));
 let horse=zones[6],best=Infinity;for(let s=main.len*.527;s<main.len*.575;s+=2){let turn=Math.abs(angle(main.at(s+13).h-main.at(s-13).h));if(turn<best){best=turn;horse.s=s}}horse.after=25;
 const branches=[];
 for(const z of zones){if(!z.end)continue;const start=z.s,end=z.end*main.len,a=main.at(z.kind==="reverse"?start-3.4:start),b=main.at(end),dx=b.x-a.x,dz=b.z-a.z,mid=mix(a.y,b.y,.5);
 const peak=z.kind==="cloud"?Math.max(a.y,b.y)+5.8:z.kind==="climb"?Math.max(a.y,b.y)+6.5:z.kind==="glide"?Math.max(a.y,b.y)+2.6:z.kind==="stepping"?mid+.7:z.kind==="tunnel"?Math.max(-.05,Math.min(a.y,b.y)-.15):mid;
 let pts=[[a.x,a.y,a.z],[a.x+dx*.30,mix(a.y,peak,.75),a.z+dz*.30],[a.x+dx*.65,mix(peak,b.y,.3),a.z+dz*.65],[b.x,b.y,b.z]];
 if(z.kind==="reverse"){let ux=Math.cos(a.h),uz=Math.sin(a.h),nx=-uz,nz=ux,side=Math.sign(dx*nx+dz*nz)||1;pts=[[a.x,a.y,a.z],[a.x-ux*3.6,a.y+.05,a.z-uz*3.6],[a.x-ux*2+nx*side*8,a.y+.1,a.z-uz*2+nz*side*8],[a.x+dx*.4,mid,a.z+dz*.4],[b.x,b.y,b.z]]}
 if(["tunnel","cloud","climb","glide"].includes(z.kind)){
 const width=z.kind==="tunnel"?2.25:3.1,side=z.kind==="climb"||z.kind==="cloud"&&id===2?1:-1,offMax=z.kind==="tunnel"?19:22,raise=z.kind==="tunnel"?-1.1:z.kind==="cloud"?5.2:z.kind==="climb"?5.6:2.9;pts=[];
 for(let i=0;i<=16;i++){let u=i/16,off=side*offMax*Math.sin(PI*u)**2,q=main.at(mix(start,end,u),off),f=clamp((Math.abs(off)-main.width-width-2)/(offMax-main.width-width-2),0,1);pts.push([q.x,q.y+raise*f*f*(3-2*f),q.z])}
 }
 const bpath=path(pts,false,z.kind==="tunnel"?2.25:3.1,z.kind);Object.assign(bpath,{name:z.name,ids:[z.id],start,end,kind:z.kind});z.branch=bpath.id;branches.push(bpath)}
 // Public alternate roads depart and rejoin the main route continuously.
 // They are deliberately on the opposite side from nearby species branches.
 for(const def of [{id:"public-bridge",kind:"bridge",start:.155,end:.223,side:-1,lift:4.1,name:["月華渡橋","冰河吊橋","翡翠棧橋"][id]},{id:"public-tunnel",kind:"public-tunnel",start:.786,end:.824,side:1,lift:-1.3,name:["山腹燈廊","冰晶隧道","古樹隧道"][id]}]){
  let start=main.len*def.start,end=main.len*def.end,pts=[];
  for(let i=0;i<=8;i++){let u=i/8,ss=mix(start,end,u),off=def.side*(def.kind==="bridge"?22:20)*Math.sin(PI*u)**2,q=main.at(ss,off),f=clamp((Math.abs(off)-main.width-5.25-1.5)/((def.kind==="bridge"?22:20)-main.width-5.25-1.5),0,1),y=q.y+def.lift*f*f*(3-2*f);pts.push([q.x,y,q.z])}
  let b=path(pts,false,5.25,def.id);Object.assign(b,{name:def.name,kind:def.kind,start,end,ids:ROSTER.map(x=>x.id),public:true,side:def.side});branches.push(b)
 }
 const environment=makeEnvironment(main,id,branches);
 const obstacles=[];
 function add(z,ds,lane,kind,radius,height){let p=main.at(z.s+ds,lane);const shape=SHAPES[kind];obstacles.push({...p,id:obstacles.length,zone:z.id,kind,radius:Math.max(shape.w,shape.d)/2,w:shape.w,d:shape.d,height:shape.h,active:true,respawn:0})}
 for(let z of zones){if(z.kind==="break")for(let ds of [7,15])for(let lane of [-2.4,0])add(z,ds,lane,"stone",.85,1.05);
 if(z.kind==="pounce")for(let ds of [7,13])for(let lane of [-2.2,0])add(z,ds,lane,"hurdle",.72,.53);
 if(z.kind==="stepping")for(let ds of [9,17])add(z,ds,2.6,"step",.78,.45);
 if(z.kind==="trap")for(let ds of [5,12,20])for(let lane of [-4.8,4.8])add(z,ds,lane,"bamboo",.9,1.1);
 if(z.kind==="roll")for(let ds of [7,15])for(let lane of [-2.4,0])add(z,ds,lane,"hay",.86,.8)}
 for(let g of environment.gates)obstacles.push({...g,id:obstacles.length});const bridges=buildBridges(id,main,branches,environment);return {...cfg,id,scale,main,branches,zones,obstacles,environment,bridges,len:main.len,paths:[main,...branches]}
}
function randState(seed){let x=seed>>>0||1;return()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296}}
const hypot=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const wrapDelta=(a,b,n)=>mod(a-b+n/2,n)-n/2;
const BASE_INPUT=Object.freeze({steer:0,throttle:true,brake:false,drift:false,boost:false,skill:false,item:false,tactic:false,route:false});
export function projectileRunnerHit(from,to,a,radius=.16){
 const x=from.x-a.x,z=from.z-a.z,dx=to.x-from.x,dz=to.z-from.z,r=bodyRadius(a)+radius,A=dx*dx+dz*dz,B=2*(x*dx+z*dz),C=x*x+z*z-r*r;
 let t=0;if(C>0){if(A<1e-12)return null;let d=B*B-4*A*C;if(d<0)return null;t=(-B-Math.sqrt(d))/(2*A);if(t<0||t>1)return null}
 let y=from.y+(to.y-from.y)*t;return y+radius>=a.y&&y-radius<=a.y+(a.id===5?.68:1.25)?{t}:null
}
export function driftTier(charge){return charge>=75?3:charge>=45?2:charge>=17?1:0}
export class Race{
constructor({track=0,mode="item",selected=0,laps=1,difficulty="normal",seed=2401,assist=true,autoRun=true,humans=[selected],practiceZone=false,practiceItem=0,avoidance=true,practiceFeature="skill"}={}){
this.track=makeTrack(track);this.mode=mode;this.practiceZone=mode==="practice"&&practiceZone===true;this.practiceFeature=["skill","main-bridge","public-bridge","public-tunnel","gate","surface","spring","recharge"].includes(practiceFeature)?practiceFeature:"skill";this.laps=this.practiceZone?1:laps;this.assist=assist;this.avoidance=avoidance===true;this.autoRun=autoRun;this.difficulty=difficulty;this.random=randState(seed);this.time=0;this.tick=0;this.events=[];this.shots=[];this.traps=[];this.finish=[];this.stats={food:0,boost:0,items:0,skills:0,drifts:0,shortcuts:0,jumps:0,hits:0,collisions:0,breaks:0,landings:0,reverseDistance:0,driftTiers:[0,0,0],publicRoutes:0,terrainContacts:0,pads:0,springPads:0,rechargePads:0};this.selected=selected;this.humans=new Set(humans);this.friendlyFire=mode==="team";this.pickups=[];this.racers=[];this.obstacles=this.track.obstacles.map(o=>({...o}));
const ids=mode==="trial"?[selected]:this.practiceZone?[selected,...ROSTER.filter(r=>r.id!==selected).slice(0,3).map(r=>r.id)]:[selected,...ROSTER.filter(r=>r.id!==selected).map(r=>r.id)];
ids.forEach((id,i)=>{let slot=ids.length===1?0:(i===0?4:i<=4?i-1:i),s=-3.3-Math.floor(slot/3)*3.8,lane=[0,-2.8,2.8][slot%3],p=this.track.main.at(s,lane),r=ROSTER[id];let a={id,team:slot%2,ai:!this.humans.has(id),r,x:p.x,z:p.z,y:p.y,vy:0,grounded:true,route:"main",s:p.s,progress:s,h:p.h,vh:p.h,speed:0,lane,gas:55,food:22,digest:0,cd:0,tcd:0,buff:0,air:0,shield:0,slip:0,slow:0,heavy:0,hit:0,wall:0,mini:0,miniTier:0,driftCharge:0,driftLock:0,drifting:false,brakeHold:0,reverseSpeed:0,reversing:false,supportId:null,wrongWay:0,routeQueued:null,routeUsed:{},onMainBridge:false,mechanismsUsed:{},terrain:null,terrainBoost:0,padCD:0,boosting:false,item:mode==="practice"?0:null,done:false,finishTime:0,nextCP:0,pendingSkill:false,usedSkillLap:-1,obstacleCD:0,trail:[],last:{},aiDelay:2+this.random()*3};for(let j=0;j<19;j++)a.trail.push({x:a.x-Math.cos(a.h)*j*.31,z:a.z-Math.sin(a.h)*j*.31,y:a.y});this.racers.push(a)});
const main=this.track.main;for(let s=14,i=0;s<main.len-8;s+=16,i++){for(let lane of i%3===0?[-2.8,0,2.8]:[i%2===0?-2.4:2.4]){let q=main.at(s,lane);this.pickups.push({...q,type:"food",active:true,respawn:0,n:i})}if(["item","team","practice"].includes(mode)&&i%2===0){for(let lane of [-1.6,1.6]){let q=main.at(s+4,lane);this.pickups.push({...q,type:"item",active:true,respawn:0,n:i})}}}
const pig=this.track.zones[11];for(let ds of [-20,-13,-6,1,8])for(let lane of [-3,0,3])this.pickups.push({...main.at(pig.s+ds,lane),type:"food",active:true,respawn:0,n:1000+ds});
if(this.practiceZone){const z=this.track.zones[selected],f=this.practiceFeature,branch=this.track.branches.find(b=>b.id===f&&b.public),feature=this.track.environment.mechanisms.find(m=>m.id===f),target=feature?feature.start:f==="main-bridge"?this.track.environment.bridge.start:branch?branch.start:f==="gate"?this.track.environment.gates[0].s:f==="surface"?this.track.environment.patches[0].start:z.s,start=f==="skill"?z.s-z.approach-9:target-(feature?20:40);
this.obstacles=f==="skill"?this.obstacles.filter(o=>!o.dynamic&&Math.abs(wrapDelta(o.s,z.s,this.track.len))<z.after+8):this.obstacles.filter(o=>f==="gate"?o.dynamic&&Math.abs(o.s-target)<12:false);
this.racers.forEach((a,i)=>{let ss=start+[0,16,-22,-30][i],lane=feature&&i===0?feature.lane:[0,3.4,-3.6,3.6][i],q=main.at(ss,lane);Object.assign(a,{x:q.x,y:q.y,z:q.z,s:q.s,progress:ss,h:q.h,vh:q.h,lane,speed:i===1?8:0,food:50,gas:feature&&feature.kind==="recharge"?35:85,digest:8,nextCP:Math.max(0,Math.floor(ss/main.len*4)+1),item:i===0?clamp(practiceItem|0,0,3):null});a.trail=Array.from({length:12},(_,j)=>({x:a.x-Math.cos(a.h)*j*.31,z:a.z-Math.sin(a.h)*j*.31,y:a.y}))});}
}
get player(){return this.racers.find(a=>a.id===this.selected)}
route(a){return this.track.paths.find(p=>p.id===a.route)||this.track.main}
mechanismWarning(a){return mechanismWarning(this.track.environment.mechanisms,a,this.track.len)}
gateWarning(a){if(a.route!=="main"||a.done)return null;const ahead=this.obstacles.filter(o=>o.dynamic&&o.active).map(o=>({o,d:wrapDelta(o.s,a.s,this.track.len)})).filter(v=>v.d>=-2&&v.d<=36).sort((a,b)=>a.d-b.d)[0];if(!ahead)return null;const o=ahead.o;return {name:o.name||"移動閘門",distance:Math.max(0,Math.ceil(ahead.d)),lane:o.lane,side:o.lane<-1.15?"左":o.lane>1.15?"右":"中央"}}

routeAvailability(a){
 const lap=Math.max(0,Math.floor(a.progress/this.track.len));
 if(a.route!=="main"||a.done||a.reversing)return {ready:false,state:"locked",branch:null};
 const branch=this.track.branches.filter(b=>b.public&&a.routeUsed[b.id]!==lap).find(b=>{let d=wrapDelta(b.start,a.s,this.track.len);return d<=36&&d>=-5});
 if(!branch)return {ready:false,state:"far",branch:null};
 const delta=wrapDelta(branch.start,a.s,this.track.len),ready=!a.pendingSkill&&a.routeQueued!==branch.id;
 return {ready,state:a.routeQueued===branch.id?"queued":a.pendingSkill?"skill":"ready",branch,delta:Math.ceil(Math.max(0,delta)),lap}
}
queueRoute(a){let v=this.routeAvailability(a);if(!v.ready)return false;a.routeQueued=v.branch.id;this.emit("routeQueued",a,{name:v.branch.name});return true}
enterPublicRoute(a){
 if(!a.routeQueued)return false;
 let b=this.track.branches.find(x=>x.id===a.routeQueued&&x.public),lap=Math.max(0,Math.floor(a.progress/this.track.len));
 if(!b||a.route!=="main"||a.pendingSkill||a.reversing||a.done||a.routeUsed[b.id]===lap){a.routeQueued=null;return false}
 let delta=wrapDelta(b.start,a.s,this.track.len);
 if(delta<-5||delta>42){a.routeQueued=null;this.emit("routeMissed",a,{name:b.name});return false}
 if(delta>1.3||!a.grounded||a.supportId!==null||a.speed<.3)return false;
 let p=b.project(a.x,a.z),main=this.track.main.at(a.s);
 if(p.s>8||p.d>b.width+.24-bodyRadius(a)||Math.abs(a.y-p.y)>.45||Math.abs(angle(a.h-main.h))>1.1)return false;
 let mapped=b.start+p.s*(b.end-b.start)/b.len;
 a.progress+=clamp(wrapDelta(mapped,a.s,this.track.len),-5,5);a.route=b.id;a.s=p.s;a.routeQueued=null;a.routeUsed[b.id]=lap;a.supportId=null;
 this.emit("publicRoute",a,{name:b.name,kind:b.kind});if(a.id===this.selected)this.stats.publicRoutes++;return true;
}
emit(type,a,extra={}){this.events.push({type,id:a.id,x:a.x,y:a.y,z:a.z,t:this.time,...extra});if(this.events.length>160)this.events.shift()}
drain(){return this.events.splice(0)}
ranked(){return [...this.racers].sort((a,b)=>a.done&&b.done?a.finishTime-b.finishTime:a.done?-1:b.done?1:b.progress-a.progress)}
canAttack(a,b){return a.id!==b.id&&!b.done&&(this.mode!=="team"||this.friendlyFire||a.team!==b.team)}
hurt(b,kind,a){if(b.shield>0){b.shield=Math.max(0,b.shield-1.5);this.emit("block",b,{kind,source:a?.id??-1});if(a)this.emit("attackResult",a,{kind,target:b.id,result:"blocked",team:this.mode==="team"&&a.team===b.team});return false}if(kind==="feed"){b.food=clamp(b.food+40,0,100);b.heavy=5;b.digest+=22;b.hit=.5}else if(kind==="saliva"){b.slip=2.1;b.slow=1.15;b.hit=.65;b.speed*=.83}else if(kind==="banana"||kind==="cheese"){b.slip=kind==="cheese"?1:2.3;b.slow=1.3;b.speed*=.62;b.hit=.7}else{b.speed*=.76;b.hit=.6;b.slow=.35}this.emit("hit",b,{kind,source:a?.id??-1,team:!!a&&this.mode==="team"&&a.team===b.team});if(a){this.emit("attackResult",a,{kind,target:b.id,result:"hit",team:this.mode==="team"&&a.team===b.team});if(a.id===this.selected)this.stats.hits++;}return true}
drop(a,kind){let route=this.route(a),x=a.x-Math.cos(a.h)*1.05,z=a.z-Math.sin(a.h)*1.05,q=route.project(x,z);this.traps.push({kind,owner:a.id,route:route.id,x,z,y:q.y,h:a.h,ttl:12});this.emit("trap",a,{kind})}
shoot(a,kind){let x=a.x+Math.cos(a.h)*1.0,z=a.z+Math.sin(a.h)*1.0;this.shots.push({kind,owner:a.id,route:a.route,x,z,y:a.y+.65,vx:Math.cos(a.h)*(25+a.speed*.35),vz:Math.sin(a.h)*(25+a.speed*.35),ttl:1.8});this.emit("shoot",a,{kind})}
useItem(a){if(a.item===null||!["item","team","practice"].includes(this.mode)||a.done)return false;let i=a.item;a.item=null;if(i===0)this.shoot(a,"feed");if(i===1)this.shoot(a,"saliva");if(i===2)this.drop(a,"banana");if(i===3){a.shield=5;this.emit("shield",a)}this.emit("item",a,{item:i,name:ITEMS[i].name});if(a.id===this.selected)this.stats.items++;return true}
skillAvailability(a){let zone=this.track.zones[a.id],lap=Math.max(0,Math.floor(a.progress/this.track.len)),delta=wrapDelta(zone.s,a.s,this.track.len);
 let inZone=a.route==="main"&&delta<=zone.approach&&delta>=-zone.after,dist=Math.ceil(mod(zone.s-a.s-zone.approach,this.track.len)),state="approach",reason="下一技能路段 "+dist+" m";
 if(a.done){state="locked";reason="比賽已完成"}
 else if(a.routeQueued){state="locked";reason="已選擇公共路線"}
 else if(a.reversing){state="locked";reason="倒退時不可施放"}
 else if(a.pendingSkill){state="queued";reason="已準備，抵達作用點施放"}
 else if(a.usedSkillLap===lap){state="used";reason="本圈技能已使用"}
 else if(a.cd>0){state="cooldown";reason="冷卻 "+a.cd.toFixed(1)+" 秒"}
 else if(inZone){state="ready";reason="點擊施放技能"}
 return {ready:state==="ready",state,reason,zone,inZone,distance:inZone?Math.ceil(Math.max(0,delta)):dist,lap}
}
tacticAvailability(a){if(!TACTIC[a.id])return {ready:false,reason:"無額外戰術"};
 if(a.tcd>0||a.done)return {ready:false,reason:"戰術冷卻中"};
 let zone=this.skillAvailability(a).inZone,target=this.racers.some(b=>this.canAttack(a,b)&&hypot(a,b)<(a.id===5?20:a.id===2?4.5:9)&&Math.abs(angle(Math.atan2(b.z-a.z,b.x-a.x)-a.h))<(a.id===0?Math.PI:1.45));
 let ready=a.id===2?target:a.id===1?(zone||target||this.shots.some(p=>p.owner!==a.id&&hypot(a,p)<10)):zone||target;
 return {ready:!!ready,reason:ready?"可使用":"需對應路段或附近目標"}
}
tactic(a){let v=this.tacticAvailability(a);if(!v.ready){if(!a.ai&&TACTIC[a.id])this.emit("skillBlocked",a,{name:v.reason});return false}a.tcd=a.id===5?4:12;if(a.id===0)this.drop(a,"cheese");if(a.id===1){a.shield=3.5;this.emit("shield",a)}if(a.id===2){a.buff=1.4;a.speed+=3;for(const b of this.racers)if(this.canAttack(a,b)&&hypot(a,b)<3&&Math.abs(angle(Math.atan2(b.z-a.z,b.x-a.x)-a.h))<1.2)this.hurt(b,"claw",a)}if(a.id===5)this.shoot(a,"saliva");this.emit("tactic",a,{name:TACTIC[a.id]});return true}
skill(a){let v=this.skillAvailability(a);if(!v.ready){if(!a.ai)this.emit("skillBlocked",a,{name:v.reason});return false}
 let z=v.zone;if(wrapDelta(z.s,a.s,this.track.len)>3.5){a.pendingSkill=true;this.emit("skillQueued",a,{name:z.name});return true}return this.performSkill(a,z)
}
performSkill(a,z){if(a.cd>0||a.done)return false;a.pendingSkill=false;a.usedSkillLap=Math.max(0,Math.floor(a.progress/this.track.len));let id=a.id;a.cd=a.r.cd;a.buff=[4,2.6,2.3,2.1,3,0,4.5,5,0,2.7,3.5,3][id];if(id===3||id===2){a.vy=id===3?7.5:4.6;a.grounded=false;a.speed+=id===2?3:1.4;this.emit("jump",a);if(a.id===this.selected)this.stats.jumps++}if(id===4||id===9){a.air=id===4?2.6:1.8;a.vy=3.6;a.grounded=false;a.speed+=1.5;this.emit("jump",a)}if(id===1||id===11)a.speed+=id===11?1.5+a.food*.055:3.7;if(id===5){let k=a.trail.at(-1),n=a.trail.at(-2);if(k&&n){a.x=k.x;a.z=k.z;a.y=k.y;a.h=Math.atan2(k.z-n.z,k.x-n.x);a.vh=a.h;a.trail.reverse();a.speed*=.72;let p=this.route(a).project(a.x,a.z),route=this.route(a);let ds=route.closed?wrapDelta(p.s,a.s,route.len):p.s-a.s;a.progress+=clamp(ds,-7,0);a.s=p.s}}if(id===8)this.drop(a,"banana");
if(z.branch){let b=this.track.branches.find(p=>p.id===z.branch);if(b){let q=b.project(a.x,a.z),delta=wrapDelta(b.start,a.s,this.track.len)+q.s*(b.end-b.start)/b.len;
a.progress+=clamp(delta,-6,6);a.route=b.id;a.s=q.s;let h=b.at(q.s+2).h;a.h=angle(a.h+angle(h-a.h)*(id===5?.74:.91));a.vh=a.h;this.emit("shortcut",a,{name:b.name});if(a.id===this.selected)this.stats.shortcuts++}}
this.emit("skill",a,{name:a.r.skill,skill:id,duration:a.buff,zone:z.name});if(a.id===this.selected)this.stats.skills++;return true}
aiInput(a){let p=this.route(a),lane=p.id==="main"?a.lane*(this.practiceZone?1:.43):0,lookDist=clamp(a.speed*.45+2,3.2,12),nearHazard=false;
 if(p.id==="main"){
  const actual=p.project(a.x,a.z).lane,rad=bodyRadius(a);
  let upcoming=this.obstacles.filter(o=>{let ds=wrapDelta(o.s,a.s,p.len);return o.active&&ds>-4&&ds<Math.max(25,a.speed*1.45)&&Math.abs(o.y-a.y)<2.8});
  let avoid=upcoming.filter(o=>!((a.id===1&&a.buff>0&&o.kind==="stone")||(a.id===11&&a.buff>0&&o.kind==="hay")));
  if(avoid.length){let barrier=avoid.some(o=>['stone','hurdle','hay'].includes(o.kind));let candidates=barrier?[3.8,4.25,2.9,0,-4.25]:[0,2.1,-2.1,3.8,-3.8];
   let score=l=>avoid.reduce((v,o)=>v+(Math.abs(o.lane-l)<o.w*.5+rad+.65?100:0),0)+Math.abs(l-(barrier?3.8:0))*.85+Math.abs(l-actual)*.12;
   candidates.sort((u,v)=>score(u)-score(v));lane=candidates[0];
   nearHazard=avoid.some(o=>Math.hypot(o.x-a.x,o.z-a.z)<3.8&&Math.abs(o.lane-actual)<o.w*.5+rad+.8);
   if(nearHazard&&Math.abs(lane-actual)>.55)lookDist=a.speed<3?.5:Math.min(lookDist,2.5)
  }else if(upcoming.length)lane=0;
 }
 let look=p.at(a.s+lookDist,lane);let diff=angle(Math.atan2(look.z-a.z,look.x-a.x)-a.h);let skill=this.skillAvailability(a).ready,item=false;a.aiDelay-=DT;if(a.aiDelay<=0){a.aiDelay=2.2+this.random()*3.2;item=a.item!==null&&this.random()>.2}let rv=this.routeAvailability(a),useRoute=!this.practiceZone&&rv.ready&&!skill&&a.id%3===0&&rv.delta<28;return {route:useRoute,steer:clamp(diff*2.3,-1,1),throttle:true,brake:Math.abs(diff)>1.15&&a.speed>12,drift:!nearHazard&&Math.abs(diff)>.42&&a.speed>8,boost:!nearHazard&&a.gas>20&&Math.abs(diff)<.32&&(a.gas>70||Math.sin(this.time*.6+a.id)>.7),skill,item,tactic:false}}
step(inputs={}){this.tick++;this.time=this.tick*DT;for(const g of this.obstacles)if(g.dynamic){const q=gatePose(this.track.main,g,this.time);Object.assign(g,q)}for(const a of this.racers){if(a.done)continue;let inp=a.ai?this.aiInput(a):{...BASE_INPUT,throttle:this.autoRun,...(inputs[a.id]||{})};
if(a.pendingSkill){let z=this.track.zones[a.id],delta=wrapDelta(z.s,a.s,this.track.len);if(a.route!=="main"||delta<-z.after||delta>z.approach+9){a.pendingSkill=false;if(!a.ai)this.emit("skillBlocked",a,{name:"錯過入口，技能未消耗"})}else if(delta<=3.5)this.performSkill(a,z)}
if(inp.skill&&!a.last.skill)this.skill(a);if(inp.route&&!a.last.route)this.queueRoute(a);if(a.routeQueued)this.enterPublicRoute(a);if(inp.item&&!a.last.item)this.useItem(a);if(inp.tactic&&!a.last.tactic)this.tactic(a);a.last={skill:!!inp.skill,item:!!inp.item,tactic:!!inp.tactic,route:!!inp.route};
for(const k of ["cd","tcd","buff","air","shield","slip","slow","heavy","hit","wall","mini","obstacleCD","driftLock","terrainBoost","padCD"])a[k]=Math.max(0,a[k]-DT);
a.food=Math.max(0,a.food-DT*(a.boosting?1.9:.65));let dig=Math.min(a.digest,DT*11);a.digest-=dig;a.gas=clamp(a.gas+dig+DT*.45,0,100);
let path=this.route(a),p=path.project(a.x,a.z),massRatio=1+Math.max(0,a.food-35)/100+(a.heavy>0?.20:0);let steer=clamp(Number(inp.steer)||0,-1,1),brake=!!inp.brake,drift=!!inp.drift,throttle=!!inp.throttle,boost=!!inp.boost;
const wasReverse=a.reversing;
a.brakeHold=!a.ai&&brake&&a.grounded&&a.speed<.35?a.brakeHold+DT:0;
a.reversing=!a.ai&&brake&&a.grounded&&a.brakeHold>.45;
a.reverseSpeed=a.reversing?Math.min(3.6,a.reverseSpeed+DT*5):0;
if(a.reversing&&!wasReverse)this.emit("reverse",a);
if(a.reversing){a.routeQueued=null;a.speed=0;a.driftCharge=0;a.drifting=false;a.mini=0;a.miniTier=0;drift=false;boost=false}

if(!a.reversing&&(this.assist||a.ai||a.id===10&&a.buff>0)&&Math.abs(steer)<.05&&!(a.id===5&&Math.abs(angle(a.h-p.h))>1.55)){
 let lane=0;
 if(!a.ai&&this.avoidance&&this.assist&&path.id==="main"&&!drift){
  const z=this.track.zones[a.id],dzone=wrapDelta(z.s,p.s,path.len),intent=(a.pendingSkill||a.buff>0)&&[1,2,3,4,9,11].includes(a.id)&&dzone>=-z.after-8&&dzone<z.approach+8;
  if(!intent&&!a.routeQueued){
   let ahead=this.obstacles.filter(o=>o.active&&mod(o.s-p.s,path.len)<Math.max(13,a.speed*.85)&&Math.abs(o.y-a.y)<2);
   if(ahead.length){let candidates=[0,-2.0,2.0,-3.8,3.8],rad=bodyRadius(a),score=l=>ahead.reduce((n,o)=>n+(Math.abs(o.lane-l)<o.w*.5+rad+.40?100:0),0)+Math.abs(l-p.lane)*.35+Math.abs(l)*.07;lane=candidates.sort((u,v)=>score(u)-score(v))[0]}
  }
 }
 const training=this.practiceZone&&path.id==="main"&&this.track.environment.mechanisms.find(m=>m.id===this.practiceFeature);if(training&&!a.ai&&p.s>=training.start-30&&p.s<=training.end)lane=training.lane;
 let look=path.at(p.s+clamp(2+a.speed*.45,3,11),lane),diff=angle(Math.atan2(look.z-a.z,look.x-a.x)-a.h);steer=clamp(diff*2.4,-.95,.95)
}
if(!a.reversing&&a.route!=="main"&&(this.assist||a.ai)&&(!path.public||a.ai||Math.abs(steer)<.05)){let look=path.at(p.s+5),diff=angle(Math.atan2(look.z-a.z,look.x-a.x)-a.h);steer=clamp(diff*2.7,-1,1)}
let max=11.2+a.r.speed*.105,acc=(6.8+a.r.speed*.028)/massRatio,turn=(2.25+a.r.handling*.015)/Math.sqrt(massRatio),off=p.d>path.width-.35,airborne=!a.grounded,charge=a.buff>0&&[1,2,11].includes(a.id);if(a.ai){let f=this.difficulty==="easy"?.80:this.difficulty==="hard"?1.015:.90;max*=f;acc*=f;turn*=1.12}if(off&&!(a.buff>0&&[0,3,4,7,9].includes(a.id))){max*=.57;acc*=.70}if(a.slow>0)max*=.62;if(a.slip>0){turn*=.45;steer+=Math.sin(this.time*15+a.id)*.45}if(a.buff>0){if(a.id===6)max*=1.24;if(a.id===10)max*=1.13;if(charge){max*=1.23;acc*=1.3}if(a.id===7)turn*=1.24;if([3,4,9].includes(a.id))max*=1.08}
let surface=a.grounded?surfaceAt(this.track.environment,path.id,p.s,p.lane):null;
if(surface?.id!==a.terrain){a.terrain=surface?.id??null;if(surface){this.emit("terrain",a,{name:SURFACES[surface.kind].name,kind:surface.kind});if(a.id===this.selected)this.stats.terrainContacts++}}
if(surface){let t=SURFACES[surface.kind];max*=t.speed;acc*=t.accel;
 if(surface.kind==="pad"&&!a.reversing&&a.padCD<=0){a.padCD=3;a.terrainBoost=1.65;a.speed+=3.4;this.emit("terrainPad",a);if(a.id===this.selected)this.stats.pads++}}
if(a.terrainBoost>0){max*=1.16;acc*=1.34}
if(a.mini>0){max*=1+[.17,.17,.23,.29][a.miniTier||1];acc*=1+[.45,.45,.62,.78][a.miniTier||1]}else a.miniTier=0;a.boosting=boost&&a.gas>1&&!brake;if(a.boosting){max*=1.32;acc*=1.55;a.gas=Math.max(0,a.gas-DT*(a.id===6?15:22));if(a.id===this.selected)this.stats.boost+=DT}
let was=a.drifting;a.drifting=drift&&Math.abs(steer)>.16&&a.speed>5.8&&a.grounded&&!brake&&a.driftLock<=0&&a.slip<=0;
if(a.drifting){turn*=1.13;let prev=driftTier(a.driftCharge);a.driftCharge=clamp(a.driftCharge+DT*(22+Math.abs(angle(a.h-a.vh))*46),0,100);let tier=driftTier(a.driftCharge);a.speed=Math.max(5,a.speed-DT*.9);if(!was)this.emit("drift",a);if(tier>prev)this.emit("driftTier",a,{tier})}
else if(was){let tier=driftTier(a.driftCharge);if(tier&&!brake&&a.driftLock<=0&&a.slip<=0){a.miniTier=tier;a.mini=.55+a.driftCharge*.014;a.speed+=1.0+a.driftCharge*.025;this.emit("miniboost",a,{charge:a.driftCharge,tier});if(a.id===this.selected){this.stats.drifts++;this.stats.driftTiers[tier-1]++}}else if(a.driftCharge>0)this.emit("driftCancel",a);a.driftCharge=0}

if(brake)a.speed=Math.max(0,a.speed-DT*18);else if(throttle&&!a.drifting)a.speed+=clamp(max-a.speed,-DT*11,DT*acc);else if(!throttle&&!a.drifting)a.speed=Math.max(0,a.speed-DT*3.2);
let speedFactor=clamp((a.reversing?a.reverseSpeed:a.speed)/7,.28,1),highSpeed=1-.33*clamp((a.speed-15)/13,0,1);a.h=angle(a.h+steer*turn*speedFactor*highSpeed*DT*(airborne?.69:1)*(a.reversing?-.8:1));let grip=a.drifting?2.5:a.slip>0?2.8:airborne?4.5:surface?SURFACES[surface.kind].grip:13;a.vh=angle(a.vh+angle(a.h-a.vh)*(1-Math.exp(-DT*grip)));let oldS=a.s,rad=bodyRadius(a),from={x:a.x,y:a.y,z:a.z},travel=a.reversing?-a.reverseSpeed:a.speed;let intended={x:a.x+Math.cos(a.vh)*travel*DT,z:a.z+Math.sin(a.vh)*travel*DT,y:a.y};
if(surface?.kind==="wind"&&!a.reversing){let wind=surface.dir*.95*Math.sin(this.time*1.9+.5);intended.x-=Math.sin(p.h)*wind*DT;intended.z+=Math.cos(p.h)*wind*DT}
let terrain=path.project(intended.x,intended.z).y;
intended.y=a.grounded?(a.supportId!==null?Math.max(a.y,terrain):terrain):a.y+a.vy*DT;

{let nearby=[...(path.id==="main"?this.obstacles.filter(o=>o.active&&Math.abs(wrapDelta(o.s,a.s,path.len))<12):[]),...bridgeNearby(this.track,a.x,a.z,path.id)];
 let contact=resolveStatic(from,intended,rad,nearby,{height:a.id===5?.65:1.25,canBreak:o=>a.speed>=5&&((a.id===1&&a.buff>0&&o.kind==="stone")||(a.id===11&&a.buff>0&&o.kind==="hay")),breakObject:o=>{o.active=false;o.respawn=16;a.speed*=.94;this.emit("barrierBreak",a,{kind:o.kind,ox:o.x,oy:o.y,oz:o.z});if(a.id===this.selected)this.stats.breaks++}});
 a.x=contact.x;a.z=contact.z;
 let hit=contact.hits.find(h=>h.kind==="solid");if(hit){let incoming=Math.max(0,-(Math.cos(a.vh)*hit.nx+Math.sin(a.vh)*hit.nz));a.speed*=1-.68*incoming;a.reverseSpeed*=.35;a.driftCharge=0;a.drifting=false;a.driftLock=.65;if(a.obstacleCD<=0){a.obstacleCD=.38;a.hit=.44;this.emit("wall",a,{kind:hit.o.kind,solid:true,ox:hit.o.x,oy:hit.o.y,oz:hit.o.z});if(a.id===this.selected)this.stats.collisions++}}
}
let boundary=confine(path,a,rad);p=boundary.p;if(boundary.hit){let impact=Math.max(0,-(Math.cos(a.vh)*boundary.nx+Math.sin(a.vh)*boundary.nz));if(a.wall<=0){a.speed*=1-.55*impact;a.wall=.48;a.driftCharge=0;a.drifting=false;a.driftLock=.65;this.emit("wall",a,{kind:"rail",solid:true});if(a.id===this.selected)this.stats.collisions++}if(!a.reversing&&(a.ai||this.assist))a.h=angle(a.h+clamp(angle(p.h-a.h),-.10,.10));a.speed*=.994}
let localDelta=path.closed?wrapDelta(p.s,oldS,path.len):p.s-oldS;localDelta=clamp(localDelta,-Math.max(a.speed,a.reverseSpeed)*DT*2.1-.12,Math.max(a.speed,a.reverseSpeed)*DT*2.1+.12);if(a.reversing&&a.id===this.selected)this.stats.reverseDistance+=Math.max(0,-localDelta);
if(path.id==="main"){a.progress+=localDelta;if(path.ramp&&a.grounded&&a.speed>7){let end=path.ramp.s+path.ramp.length;if(oldS<end&&p.s>=end&&localDelta>0){a.y=Math.max(a.y,path.at(end-.01).y);a.vy=4.5+a.speed*.13;a.grounded=false;this.emit("jump",a,{ramp:true});if(a.id===this.selected)this.stats.jumps++}}}else a.progress+=localDelta*(path.end-path.start)/path.len;
a.s=p.s;
const mechanism=mechanismAt(this.track.environment.mechanisms,path.id,p.s,p.lane),activation=activateMechanism(mechanism,a,Math.max(0,Math.floor(a.progress/this.track.len)));
if(activation){this.emit(activation.type,a,{name:activation.name,amount:activation.amount});if(a.id===this.selected){if(activation.type==="mechanismSpring"){this.stats.springPads++;this.stats.jumps++}else this.stats.rechargePads++}}
const bridge=this.track.environment.bridge,onMainBridge=path.id==="main"&&p.s>=bridge.start&&p.s<=bridge.end;if(onMainBridge!==a.onMainBridge){a.onMainBridge=onMainBridge;this.emit(onMainBridge?"bridgeEnter":"bridgeExit",a,{name:bridge.name})}
const bridgeParts=bridgeNearby(this.track,a.x,a.z,path.id),supports=[...(path.id==="main"?this.obstacles:[]),...bridgeParts.filter(o=>o.kind==="bridge-deck"||o.kind==="bridge-pier")];
if(a.grounded){
 let support=landingSurface(a,p.y,a.y,a.y-.035,supports);
 if(support.object){a.supportId=support.object.id;a.y=support.y;a.vy=0}
 else if(a.supportId!==null){a.supportId=null;a.grounded=false;a.vy=0}
 else if(a.y-p.y>.42&&a.speed>7){a.grounded=false;a.vy=.8}
 else{a.y=p.y;a.vy=0}
}
if(!a.grounded){
 a.vy-=DT*(a.air>0?2.2:13.5);if(a.air>0)a.vy=Math.max(-1.1,a.vy);
 let oldY=a.y,nextY=oldY+a.vy*DT,ceiling=limitCeiling(a,oldY,nextY,bridgeParts,a.id===5?.65:1.25);if(ceiling.hit){nextY=ceiling.y;a.vy=Math.min(0,a.vy);this.emit("wall",a,{kind:ceiling.hit.kind,solid:true});}let surface=landingSurface(a,p.y,oldY,nextY,supports);
 if(nextY<=surface.y&&a.vy<=0){a.y=surface.y;a.vy=0;a.grounded=true;a.supportId=surface.object?.id??null;this.emit("land",a,{obstacle:surface.object?.kind||null});if(surface.object&&a.id===this.selected)this.stats.landings++}
 else a.y=nextY;
}
a.wrongWay=!a.reversing&&a.speed>3&&Math.abs(angle(a.vh-p.h))>1.8?Math.min(3,a.wrongWay+DT):Math.max(0,a.wrongWay-DT*3);

if(path.id!=="main"&&p.s>=path.len-.5&&localDelta>=0&&!a.reversing){let end=this.track.main.at(path.end);a.progress+=clamp(wrapDelta(end.s,mod(a.progress,this.track.len),this.track.len),-8,8);a.route="main";
if(path.public){let q=this.track.main.project(a.x,a.z);a.s=q.s;a.h=angle(a.h+angle(q.h-a.h)*.35);a.vh=angle(a.vh+angle(a.h-a.vh)*.5);this.emit("routeExit",a,{name:path.name})}
else{a.s=end.s;a.x=end.x;a.z=end.z;a.h=angle(a.h+angle(end.h-a.h)*.75);a.vh=a.h;this.emit("exit",a,{name:path.name})}}
if(a.id===5){let count=8+Math.round(a.food/9);a.trail[0]={x:a.x,z:a.z,y:a.y};for(let j=1;j<count;j++){let o=a.trail[j-1],n=a.trail[j]||{x:o.x-Math.cos(a.h)*.31,z:o.z-Math.sin(a.h)*.31,y:o.y};let d=Math.hypot(n.x-o.x,n.z-o.z,n.y-o.y);if(d>.31){let f=.31/d;n={x:o.x+(n.x-o.x)*f,z:o.z+(n.z-o.z)*f,y:o.y+(n.y-o.y)*f}}a.trail[j]=n}a.trail.length=count}
for(const b of this.pickups){if(!b.active||Math.abs(a.y-b.y)>1.3||hypot(a,b)>1.02)continue;if(b.type==="food"){a.food=clamp(a.food+13,0,100);a.digest+=24+(a.id===11?6:0);this.emit("eat",a,{food:a.r.food});if(a.id===this.selected)this.stats.food++}else{if(a.item!==null)continue;a.item=Math.floor(this.random()*4);this.emit("pickup",a,{item:a.item,name:ITEMS[a.item].name})}b.active=false;b.respawn=b.type==="food"?5:7}
for(const t of this.traps){if(t.ttl<=0||t.owner===a.id||Math.abs(t.y-a.y)>.9||hypot(a,t)>.9)continue;let owner=this.racers.find(b=>b.id===t.owner);if(owner&&!this.canAttack(owner,a))continue;t.ttl=0;this.hurt(a,t.kind,owner)}
while(a.progress>=a.nextCP*this.track.len/4&&a.nextCP<=this.laps*4)a.nextCP++;
if(a.progress>=this.laps*this.track.len&&a.nextCP>=this.laps*4+1){a.done=true;a.finishTime=this.time;this.finish.push(a.id);this.emit("finish",a)}
}
// Mass-weighted actor contacts; iterate then reproject to static geometry.
// Physical separation also occurs for teammates (damage rules are separate).
for(let pass=0;pass<3;pass++)for(let i=0;i<this.racers.length;i++)for(let j=i+1;j<this.racers.length;j++){
let a=this.racers[i],b=this.racers[j];if(a.done||b.done)continue;let hit=pairContact(a,b);if(!hit||pass>0)continue;
let ca=a.buff>0&&[1,2,11].includes(a.id),cb=b.buff>0&&[1,2,11].includes(b.id);if(ca&&!cb&&b.hit<=0&&this.canAttack(a,b))this.hurt(b,"charge",a);else if(cb&&!ca&&a.hit<=0&&this.canAttack(b,a))this.hurt(a,"charge",b);else{a.speed*=.965;b.speed*=.965;if(Math.max(a.speed,b.speed)>6&&a.hit<=0&&b.hit<=0){a.hit=.18;b.hit=.18;this.emit("bump",a,{target:b.id})}}}
for(const a of this.racers){if(a.done)continue;let path=this.route(a);{let near=[...(path.id==="main"?this.obstacles.filter(o=>o.active&&Math.abs(wrapDelta(o.s,a.s,path.len))<9):[]),...bridgeNearby(this.track,a.x,a.z,path.id)];let p={x:a.x,y:a.y,z:a.z},fixed=resolveStatic(p,p,bodyRadius(a),near,{height:a.id===5?.65:1.25});a.x=fixed.x;a.z=fixed.z}confine(path,a)}
for(const a of this.racers)if(a.id===5&&a.drifting)for(const b of this.racers)if(this.canAttack(a,b)&&b.hit<=0&&Math.abs(a.y-b.y)<.8&&a.trail.slice(4).some(p=>hypot(p,b)<.64)){this.hurt(b,"tail",a);this.emit("tail",a)}
for(const p of this.shots){
 const from={x:p.x,y:p.y,z:p.z},to={x:p.x+p.vx*DT,y:p.y,z:p.z+p.vz*DT},owner=this.racers.find(a=>a.id===p.owner);
 let earliest=null;
 for(const o of [...this.obstacles,...bridgeNearby(this.track,p.x,p.z)]){if(!o.active||Math.hypot(o.x-p.x,o.z-p.z)>Math.hypot(p.vx,p.vz)*DT+Math.max(3,o.radius||0))continue;let h=sweepBox(o,{...from,y:from.y-.14},{...to,y:to.y-.14},.16,.28);if(h&&(!earliest||h.t<earliest.t))earliest={...h,obstacle:o}}
 if(owner)for(const b of this.racers){if(!this.canAttack(owner,b))continue;let h=projectileRunnerHit(from,to,b);if(h&&(!earliest||h.t<earliest.t))earliest={...h,target:b}}
 if(earliest){p.x=mix(from.x,to.x,earliest.t);p.z=mix(from.z,to.z,earliest.t);p.ttl=0;if(earliest.obstacle){p.blocked=true;if(owner)this.emit("shotBlock",owner,{ox:p.x,oy:p.y,oz:p.z,kind:p.kind})}else{p.impactRoute=earliest.target.route;this.hurt(earliest.target,p.kind,owner)}}else{p.x=to.x;p.z=to.z;p.ttl-=DT}
 if(p.ttl<=0&&!p.blocked&&p.kind==="saliva"){let route=this.track.paths.find(r=>r.id===(p.impactRoute||p.route))||this.track.main,q=route.project(p.x,p.z);if(q.d<=route.width&&Math.abs(p.y-q.y)<=1.6)this.traps.push({kind:"saliva",owner:p.owner,route:route.id,x:p.x,z:p.z,y:q.y,h:q.h,ttl:5})}
}
this.shots=this.shots.filter(p=>p.ttl>0);for(const o of this.obstacles)if(!o.active){o.respawn-=DT;if(o.respawn<=0){if(occupiedObstacle(o,this.racers))o.respawn=.5;else o.active=true}}for(const t of this.traps)t.ttl-=DT;this.traps=this.traps.filter(t=>t.ttl>0).slice(-100);for(const b of this.pickups)if(!b.active){b.respawn-=DT;if(b.respawn<=0)b.active=true}
}
snapshot(){return {tick:this.tick,time:this.time,track:this.track.id,mode:this.mode,practiceZone:this.practiceZone,practiceFeature:this.practiceFeature,laps:this.laps,players:this.racers.map(a=>({id:a.id,team:a.team,x:a.x,y:a.y,z:a.z,h:a.h,vh:a.vh,speed:a.speed,reverseSpeed:a.reverseSpeed,reversing:a.reversing,supportId:a.supportId,wrongWay:a.wrongWay,miniTier:a.miniTier,progress:a.progress,gas:a.gas,food:a.food,cd:a.cd,tcd:a.tcd,item:a.item,route:a.route,onMainBridge:a.onMainBridge,mechanismsUsed:{...a.mechanismsUsed},routeQueued:a.routeQueued,terrain:a.terrain,terrainBoost:a.terrainBoost,grounded:a.grounded,pendingSkill:a.pendingSkill,usedSkillLap:a.usedSkillLap,drifting:a.drifting,driftCharge:a.driftCharge,mini:a.mini,boosting:a.boosting,shield:a.shield,buff:a.buff,hit:a.hit,done:a.done,finishTime:a.finishTime})),stats:{...this.stats},obstacles:this.obstacles.map(o=>({id:o.id,active:o.active,x:o.x,y:o.y,z:o.z,lane:o.lane}))}}
}
export class AuthoritativeRoom{
constructor(opts={}){this.opts=opts;this.clients=new Map();this.inputs={};this.race=null}
join(id,role){if(this.race||typeof id!=="string"||this.clients.has(id)||!Number.isInteger(role)||role<0||role>11||[...this.clients.values()].some(v=>v.role===role))return false;this.clients.set(id,{role,seq:-1,tick:-1,count:0,window:0,lastInput:0});return true}
start(){if(!this.clients.size)return false;const roles=[...this.clients.values()].map(x=>x.role);this.race=new Race({...this.opts,selected:roles[0],humans:roles});return true}
submit(id,packet){let c=this.clients.get(id);if(!this.race||!c||!packet||Object.getPrototypeOf(packet)!==Object.prototype)return false;const allowed=["seq","steer","throttle","brake","drift","boost","skill","item","tactic","route"];if(Object.keys(packet).some(k=>!allowed.includes(k))||!Number.isSafeInteger(packet.seq)||packet.seq<=c.seq||packet.seq<0||packet.seq>c.seq+10000||typeof packet.steer!=="number"||!Number.isFinite(packet.steer)||Math.abs(packet.steer)>1||allowed.slice(2).some(k=>packet[k]!==undefined&&typeof packet[k]!=="boolean"))return false;if(this.race.tick-c.window>=60){c.count=0;c.window=this.race.tick}if(c.count>=75)return false;c.count++;c.seq=packet.seq;c.lastInput=this.race.tick;const input={...packet};delete input.seq;this.inputs[c.role]=input;return true}
step(){if(!this.race)return null;for(const c of this.clients.values())if(this.race.tick-c.lastInput>30)this.inputs[c.role]={steer:0,throttle:false};this.race.step(this.inputs);return this.race.tick%3===0?this.race.snapshot():null}
}
