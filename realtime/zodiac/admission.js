// Bounded, persistent guest-room admission. These are application limits,
// not a guarantee against account-wide Cloudflare usage or charges.
export const LIMITS=Object.freeze({rooms:4,dailyRooms:12,dailyUpgrades:600,ipUpgrades:20,ipCreates:3,leaseMs:720000,upgradeWindow:60000,createWindow:600000});
const codeOk=/^[A-HJ-NP-Z2-9]{12}$/,hashOk=/^[a-f0-9]{64}$/;
export function freshAdmission(now){return {day:Math.floor(now/86400000),salt:'',rooms:{},ips:{},creates:0,upgrades:0}}
export function admit(state,{code,op,ip,now},limits=LIMITS){
 if(!codeOk.test(code)||!['create','join'].includes(op)||!hashOk.test(ip)||!Number.isFinite(now))return {ok:false,status:400,code:'BAD_REQUEST'};
 const day=Math.floor(now/86400000);
 for(let [k,v] of Object.entries(state.rooms))if(v<=now)delete state.rooms[k];
 if(state.day!==day){state.day=day;state.ips={};state.creates=0;state.upgrades=0}
 if(state.upgrades>=limits.dailyUpgrades)return {ok:false,status:429,code:'DAILY_LIMIT'};
 state.upgrades++;
 let p=state.ips[ip]||{up:[],create:[]};p.up=p.up.filter(v=>v>now-limits.upgradeWindow);p.create=p.create.filter(v=>v>now-limits.createWindow);state.ips[ip]=p;
 if(p.up.length>=limits.ipUpgrades)return {ok:false,status:429,code:'RATE_LIMIT'};
 p.up.push(now);
 if(op==='join')return state.rooms[code]>now?{ok:true,status:200}:{ok:false,status:404,code:'NOT_FOUND'};
 if(state.rooms[code])return {ok:false,status:409,code:'EXISTS'};
 if(p.create.length>=limits.ipCreates)return {ok:false,status:429,code:'CREATE_RATE'};
 if(state.creates>=limits.dailyRooms||Object.keys(state.rooms).length>=limits.rooms)return {ok:false,status:429,code:'ROOM_CAPACITY'};
 p.create.push(now);state.creates++;state.rooms[code]=now+limits.leaseMs;return {ok:true,status:200};
}
export async function hashAddress(ip,salt){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(salt+'\0'+ip));return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('')}
