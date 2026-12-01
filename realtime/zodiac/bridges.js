// Build once per deterministic track. Shared bridge volumes feed both rendering and physics.
const CELL=12,cache=new Map(),key=(x,z)=>Math.floor(x/CELL)+','+Math.floor(z/CELL);
export function buildBridges(trackId,main,branches,environment){
 if(cache.has(trackId))return cache.get(trackId);
 const paths=[main,...branches],parts=[],buckets=new Map(),samples=new Map();
 function index(map,x,z,value,r=0){for(let i=Math.floor((x-r)/CELL);i<=Math.floor((x+r)/CELL);i++)for(let j=Math.floor((z-r)/CELL);j<=Math.floor((z+r)/CELL);j++){let k=i+','+j;if(!map.has(k))map.set(k,[]);map.get(k).push(value)}}
 for(let p of paths)for(let s=0;s<=p.len;s+=1.6){let q=p.at(s);index(samples,q.x,q.z,{...q,owner:p.id,width:p.width},p.width+1.5)}
 function clear(o){
  const c=Math.cos(o.h),s=Math.sin(o.h);
  // Conservative broad phase: any other course corridor touching the volume is a
  // shared junction, where separate solid structures are not built.
  for(let u of [-.5,0,.5])for(let v of [-.5,0,.5]){
   let along=u*o.d,side=v*o.w,x=o.x+along*c-side*s,z=o.z+along*s+side*c,y=o.y+o.slope*along;
   for(let q of samples.get(key(x,z))||[]){if(q.owner===o.owner){if(o.kind!=='bridge-pier')continue;if(Math.abs(q.s-o.s)<3.2)continue;}if(Math.hypot(q.x-x,q.z-z)<q.width+1.25&&y<q.y+1.55&&y+o.height>q.y-.14)return false}
  }return true
 }
 function add(o){if(!o||!clear(o))return;o.id='bridge-part-'+parts.length;o.active=true;o.structure=true;o.radius=Math.hypot(o.w,o.d)*.5;parts.push(Object.freeze(o));index(buckets,o.x,o.z,o,o.radius+1.3)}
 function segment(p,s,e,lane,w,height,bottom,kind){let a=p.at(s,lane),b=p.at(e,lane),d=Math.hypot(b.x-a.x,b.z-a.z);if(d<.03)return null;return {owner:p.id,kind,s,x:(a.x+b.x)/2,z:(a.z+b.z)/2,y:(a.y+b.y)/2+bottom,h:Math.atan2(b.z-a.z,b.x-a.x),slope:(b.y-a.y)/d,w,d:d+.035,height}}
 const ranges=[{p:main,from:environment.bridge.start,to:environment.bridge.end},...branches.filter(b=>['bridge','cloud','climb','glide'].includes(b.kind)).map(p=>({p,from:0,to:p.len}))];
 for(const {p,from,to} of ranges){
 let n=Math.ceil((to-from)/1.55);for(let i=0;i<n;i++){let s=from+(to-from)*i/n,e=from+(to-from)*(i+1)/n;
  add(segment(p,s,e,0,p.width*2+.12,.34,-.34,'bridge-deck'));
  for(let side of [-1,1])add(segment(p,s,e,side*(p.width+.37),.17,.78,.0,'bridge-rail'))
 }
 for(let s=from+6;s<to-5;s+=8.8)for(let side of [-1,1]){let q=p.at(s,side*p.width*.72),bottom=-2.5,hh=q.y-.34-bottom;if(hh>.5)add({owner:p.id,kind:'bridge-pier',s,x:q.x,z:q.z,y:bottom,h:q.h,slope:0,w:1.02,d:1.12,height:hh})}
 }
 // Tunnels also receive solid sides and ceiling panels; openings remain clear.
 for(const p of branches.filter(b=>['tunnel','public-tunnel'].includes(b.kind))){let from=p.len*.28,to=p.len*.72,n=Math.ceil((to-from)/1.6),roof=p.public?3.5:2.6;
 for(let i=0;i<n;i++){let s=from+(to-from)*i/n,e=from+(to-from)*(i+1)/n;
  for(let side of [-1,1])add(segment(p,s,e,side*(p.width+.37),.22,roof,.0,'tunnel-wall'));
  add(segment(p,s,e,0,p.width*2+.92,.32,roof,'tunnel-roof'))
 }}
 let out={parts:Object.freeze(parts),buckets,ranges:ranges.map(x=>({route:x.p.id,from:x.from,to:x.to}))};cache.set(trackId,out);return out
}
export function bridgeNearby(track,x,z,route=null){const b=track.bridges.buckets,out=new Set();for(let i=Math.floor((x-2)/CELL);i<=Math.floor((x+2)/CELL);i++)for(let j=Math.floor((z-2)/CELL);j<=Math.floor((z+2)/CELL);j++)for(let o of b.get(i+','+j)||[]){if(o.owner===route&&o.kind==='bridge-deck')continue;out.add(o)}return [...out]}
