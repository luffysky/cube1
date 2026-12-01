import {makeMechanisms} from './race-mechanisms.js';
// Course-space environment definitions. Same deterministic data is consumed by simulation and rendering.
const EPI=Math.PI, clampEnv=(x,a,b)=>Math.max(a,Math.min(b,x)), modEnv=(x,n)=>((x%n)+n)%n;
export const SURFACES=Object.freeze({
 ice:{name:'冰晶滑道',color:0x99dfff,speed:.96,accel:.90,grip:5.1},
 mud:{name:'濕泥淺灘',color:0x9e7b63,speed:.66,accel:.61,grip:8.2},
 wind:{name:'山谷側風',color:0xa4e3db,speed:1.03,accel:1,grip:11},
 pad:{name:'星能踏板',color:0x60e0ca,speed:1,accel:1,grip:13}
});
export const mainBridgeProfile=(main,trackId)=>({id:'main-bridge',name:['天宮石拱橋','雪谷長橋','翡翠溪橋'][trackId],start:.390*main.len,end:.448*main.len,peak:2.65});
export function makeEnvironment(main,trackId,branches){
 let len=main.len;
 let bridge=mainBridgeProfile(main,trackId);
 let patches=[
 {id:'surface-a',kind:trackId===1?'ice':'mud',route:'main',start:.286*len,end:.321*len,lane:2.5,width:4.5},
 {id:'surface-b',kind:'wind',route:'main',start:.420*len,end:.447*len,lane:0,width:12.4,dir:trackId===2?-1:1},
 {id:'surface-c',kind:trackId===1?'ice':'mud',route:'main',start:.566*len,end:.597*len,lane:-2.7,width:4.4},
 {id:'surface-d',kind:'pad',route:'main',start:.889*len,end:.898*len,lane:2.6,width:3.0}
 ];
 let publicBridge=branches.find(b=>b.id==='public-bridge');
 patches.push({id:'bridge-pad',kind:'pad',route:publicBridge.id,start:publicBridge.len*.54,end:publicBridge.len*.54+5,lane:0,width:4.4});
 const gates=[.270,.963].map((f,i)=>({...main.at(f*len),dynamic:true,kind:'gate',w:2.0,d:.82,height:1.15,radius:1.0,zone:-1,baseLane:0,lane:0,amplitude:2.5,period:4.4+i*.7,phase:trackId*.9+i*1.4,active:true,respawn:0,name:i===0?'巡遊石閘':'終點旋閘'}));
 return {bridge,patches,gates,mechanisms:makeMechanisms(main,trackId)};
}
export function surfaceAt(env,route,s,lane){return env.patches.find(v=>v.route===route&&s>=v.start&&s<=v.end&&Math.abs(lane-v.lane)<=v.width*.5)||null}
export function gatePose(main,g,time){let lane=g.baseLane+Math.sin(time/g.period*EPI*2+g.phase)*g.amplitude;return main.at(g.s,lane)}
export function bridgeLift(s,bridge){if(s<bridge.start||s>bridge.end)return 0;let t=clampEnv((s-bridge.start)/(bridge.end-bridge.start),0,1);return bridge.peak*Math.sin(EPI*t)**2}
