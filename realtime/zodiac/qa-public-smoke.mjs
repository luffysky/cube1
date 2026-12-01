import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const GAME='https://zodiac-grand-prix.vercel.app';
const FOREIGN='https://zodiac-smoke.invalid';
export async function smoke(fetcher=fetch){
 const findings=[];
 const check=(name,ok,detail='')=>{findings.push({name,status:ok?'PASS':'FAIL',detail});return ok};
 const blocked=reason=>({status:'BLOCKED',reason,findings});
 const finish=()=>({status:findings.every(x=>x.status==='PASS')?'PASS':'FAIL',findings});
 const request=(url,headers={})=>fetcher(url,{headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
 try{
  const cfg=await request(GAME+'/room-service.json');
  if(!check('config HTTP',cfg.ok,String(cfg.status)))return finish();
  const v=await cfg.json();
  if(!check('config schema',v?.schema===1&&v.protocol===1&&typeof v.enabled==='boolean'))return finish();
  if(v.enabled===false)return blocked('Public rooms are disabled in the deployed frontend');
  let u;try{u=new URL(v.endpoint)}catch{}
  const valid=u&&u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&u.pathname==='/'&&(u.hostname.endsWith('.workers.dev')||u.hostname.endsWith('.snowrealm.pet'));
  if(!check('endpoint allowlist',Boolean(valid)))return finish();
  const origin=u.origin;
  const h=await request(origin+'/healthz',{Origin:GAME});
  if(!check('health HTTP',h.ok,String(h.status)))return finish();
  const health=await h.json();
  check('health protocol/release',health.ok===true&&health.protocol===1&&health.release==='0.12.0'&&health.admission===true);
  check('allowed origin CORS',h.headers.get('access-control-allow-origin')===GAME);
  check('health not cached',/\bno-store\b/i.test(h.headers.get('cache-control')||''));
  check('CORS varies by origin',/\borigin\b/i.test(h.headers.get('vary')||''));
  const other=await request(origin+'/healthz',{Origin:FOREIGN});
  check('untrusted origin no CORS',other.ok&&!other.headers.get('access-control-allow-origin'));
  if(findings.some(x=>x.status==='FAIL'))return finish();
  if(health.accepting!==true)return blocked('Worker is not accepting rooms');
  // Invalid path, no upgrade and no valid room code: rejected before admission.
  const invalid=await request(origin+'/rooms/invalid?op=join',{Origin:GAME});
  check('invalid room request rejected',invalid.status===403);
  return finish();
 }catch(e){check('request/response integrity',false,e.name);return finish()}
}
async function selfTest(){
 const mock=({enabled=true,accepting=true,foreignCors=false,invalidStatus=403,endpoint='https://example.workers.dev',release='0.12.0'}={})=>async(url,opt)=>{
  const p=new URL(url);if(p.pathname==='/room-service.json')return Response.json({schema:1,protocol:1,enabled,endpoint});
  if(p.pathname==='/healthz')return Response.json({ok:true,protocol:1,release,admission:true,accepting},{headers:{'cache-control':'no-store',vary:'Origin',...(opt.headers.Origin===GAME||foreignCors?{'access-control-allow-origin':opt.headers.Origin}:{})}});
  return new Response(null,{status:invalidStatus});
 };
 for(const [opts,status] of [[{},'PASS'],[{enabled:false},'BLOCKED'],[{accepting:false},'BLOCKED'],[{foreignCors:true},'FAIL'],[{invalidStatus:200},'FAIL'],[{endpoint:'https://example.com'},'FAIL'],[{release:'0.11.0'},'FAIL']])assert.equal((await smoke(mock(opts))).status,status);
 assert.equal((await smoke(async()=>{throw new Error('network')})).status,'FAIL');
 console.log('8/8 smoke self-tests PASS (mocked, no network)');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.argv.includes('--self-test'))await selfTest();
 else{const result=await smoke();console.log(JSON.stringify(result,null,2));process.exitCode=result.status==='PASS'?0:result.status==='BLOCKED'?2:1}
}
