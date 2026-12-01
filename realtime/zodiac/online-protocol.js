// Shared protocol. Room codes and guest session secrets are not Games credentials.
export const PROTOCOL=1,ROOM_CODE=/^[A-HJ-NP-Z2-9]{12}$/,TOKEN=/^[a-f0-9]{64}$/;
const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newCode(){return Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>chars[n&31]).join('')}
export function secret(){return Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('')}
export const DEFAULT_ROOM=Object.freeze({track:0,mode:'item',laps:1,difficulty:'normal'});
export const INPUT_KEYS=['throttle','brake','drift','boost','skill','item','tactic','route'];
export const ACTION_KEYS=['skill','item','tactic','route'];
export const roleOk=v=>Number.isInteger(v)&&v>=0&&v<12;
export const outfitOk=v=>Number.isInteger(v)&&v>=0&&v<=3;
export function configOk(c){return !!c&&typeof c==='object'&&!Array.isArray(c)&&Object.keys(c).length===4&&Number.isInteger(c.track)&&c.track>=0&&c.track<3&&['item','speed','team'].includes(c.mode)&&[1,2].includes(c.laps)&&['easy','normal','hard'].includes(c.difficulty)}
export function inputOk(p,last=-1){return !!p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).every(k=>['type','seq','steer',...INPUT_KEYS].includes(k))&&p.type==='input'&&Number.isSafeInteger(p.seq)&&p.seq>last&&p.seq<=last+10000&&typeof p.steer==='number'&&Number.isFinite(p.steer)&&Math.abs(p.steer)<=1&&INPUT_KEYS.every(k=>typeof p[k]==='boolean')}
export function endpointURL(raw){let u;try{u=new URL(raw)}catch{throw Error('房間伺服器網址無效')}if(u.protocol==='https:')u.protocol='wss:';if(u.protocol==='http:')u.protocol='ws:';if(u.protocol!=='wss:'&&!(u.protocol==='ws:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname)))throw Error('正式連線請使用 HTTPS／WSS；HTTP 僅限本機');if(u.username||u.password||u.search||u.hash||u.pathname!=='/')throw Error('請填寫房間伺服器根網址');return u.origin}
