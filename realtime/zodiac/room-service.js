import {ROOM_CODE,PROTOCOL,endpointURL} from './online-protocol.js';
export const PUBLIC_GAME='https://zodiac-grand-prix.vercel.app/';
export function validPublicOrigin(raw){if(typeof raw!=='string'||!raw)return null;let u;try{u=new URL(raw)}catch{return null}if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/'||u.port)return null;if(!u.hostname.endsWith('.workers.dev')&&!u.hostname.endsWith('.snowrealm.pet'))return null;return u.origin}
export function validateService(v){if(v?.schema!==1||v.protocol!==PROTOCOL||v.enabled!==true)return null;let endpoint=validPublicOrigin(v.endpoint);return endpoint?{endpoint,admission:true}:null}
export function inviteCode(raw){let v=String(raw||'').trim().toUpperCase();return ROOM_CODE.test(v)?v:null}
export function inviteURL(code){if(!inviteCode(code))throw Error('房間代碼無效');let u=new URL(PUBLIC_GAME);u.searchParams.set('room',code);return u.href}
export async function discoverService({fetcher=globalThis.fetch.bind(globalThis),origin,signal}={}){
 let cfg=await fetcher(new URL('./room-service.json',origin),{cache:'no-store',credentials:'same-origin',redirect:'error',signal});
 if(!cfg.ok)return {available:false,reason:'服務設定尚未發布'};
 let service=validateService(await cfg.json());if(!service)return {available:false,reason:'公開好友房尚未啟用'};
 let r=await fetcher(service.endpoint+'/healthz',{cache:'no-store',credentials:'omit',redirect:'error',signal});if(!r.ok)return {available:false,reason:'房間服務暫時無法連線'};
 let health=await r.json();if(health.ok!==true||health.protocol!==PROTOCOL||health.release!=='0.12.0'||health.admission!==true||health.accepting!==true)return {available:false,reason:'房間服務尚未通過版本與安全門檻'};
 return {available:true,...service}
}
