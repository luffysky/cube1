// Deterministic course mechanisms; visual markings and physics use the same footprint.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const MECHANISM_TYPES=Object.freeze({spring:{name:'雲躍彈跳台',color:0x70c8ea},recharge:{name:'靈氣補給台',color:0x93e5b3}});
export function makeMechanisms(main,track){
 return [
 {id:'spring',kind:'spring',route:'main',name:['雲躍彈跳台','冰晶彈跳台','藤蔓彈跳台'][track],start:main.len*.676,end:main.len*.676+5,lane:-3.6,width:2.65,launch:5.3},
 {id:'recharge',kind:'recharge',route:'main',name:['靈氣補給台','暖氣補給台','森林補氣台'][track],start:main.len*.871,end:main.len*.871+6,lane:-3.6,width:2.65,amount:28}
 ]
}
export function mechanismAt(mechanisms,route,s,lane){return mechanisms.find(m=>m.route===route&&s>=m.start&&s<=m.end&&Math.abs(lane-m.lane)<=m.width/2)||null}
export function activateMechanism(m,a,lap){
 if(!m||!a.grounded||a.done||a.reversing||a.speed<3||a.mechanismsUsed[m.id]===lap)return null;
 if(m.kind==='recharge'&&a.gas>=99.9)return null;
 a.mechanismsUsed[m.id]=lap;
 if(m.kind==='spring'){a.vy=m.launch;a.grounded=false;a.supportId=null;a.drifting=false;a.driftCharge=0;return {type:'mechanismSpring',name:m.name}}
 if(m.kind==='recharge'){let old=a.gas;a.gas=clamp(old+m.amount,0,100);return {type:'mechanismRecharge',name:m.name,amount:a.gas-old}}
 return null
}
export function mechanismWarning(mechanisms,a,len){
 if(a.route!=='main'||a.done||a.reversing)return null;
 const lap=Math.max(0,Math.floor(a.progress/len));let best=null;
 for(let m of mechanisms){if(a.mechanismsUsed[m.id]===lap)continue;let d=((m.start-a.s+len/2)%len+len)%len-len/2;if(d>=-m.end+m.start&&d<=35&&(!best||d<best.delta))best={...m,delta:d,distance:Math.max(0,Math.ceil(d)),side:m.lane<0?'左側':'右側'}}return best
}
