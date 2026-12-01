// Shared world/actor collision geometry. Metres; x/z horizontal, y up.
// Collider dimensions match the actual obstacle models. Expanded boxes provide
// conservative swept-circle contacts, including corners. No post-hit tunneling.
export const SHAPES=Object.freeze({stone:{w:1.40,d:1.15,h:1.20},hay:{w:1.48,d:1.16,h:1.05},hurdle:{w:1.26,d:.82,h:.62},step:{w:1.26,d:.82,h:.54},bamboo:{w:1.44,d:.52,h:1.18}});
const RAD=[.58,.87,.66,.61,.79,.46,.92,.76,.60,.57,.70,.83];
export function bodyRadius(a){return RAD[a.id]*(1+Math.max(0,a.food-35)*.0035)}
const EPS=.008;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function local(o,x,z){let c=Math.cos(o.h),s=Math.sin(o.h),dx=x-o.x,dz=z-o.z;return [dx*c+dz*s,-dx*s+dz*c]}
function worldNormal(o,nx,nz){let c=Math.cos(o.h),s=Math.sin(o.h);return {nx:nx*c-nz*s,nz:nx*s+nz*c}}
export function overlapBox(o,x,z,r){let [u,v]=local(o,x,z),hu=o.d/2+r,hv=o.w/2+r;return Math.abs(u)<hu-EPS*.5&&Math.abs(v)<hv-EPS*.5}
export function sweepBox(o,from,to,r,bodyHeight=.95){
 if(o.structure)return sweepPrism(o,from,to,r,bodyHeight);
 const [u,v]=local(o,from.x,from.z),[u1,v1]=local(o,to.x,to.z),du=u1-u,dv=v1-v,hu=o.d*.5+r,hv=o.w*.5+r;
 let enter=0,exit=1,nx=0,nz=0;
 const inside=Math.abs(u)<hu&&Math.abs(v)<hv;
 if(inside){if(hu-Math.abs(u)<hv-Math.abs(v)){nx=Math.sign(u)||-1}else nz=Math.sign(v)||-1;const normal=worldNormal(o,nx,nz);
 const py=from.y;if(py>=o.y+o.height-.012||py+bodyHeight<=o.y+.012)return null;
 return {t:0,...normal,penetration:Math.min(hu-Math.abs(u),hv-Math.abs(v))+EPS}}
 for(let [pos,vel,half,axis] of [[u,du,hu,0],[v,dv,hv,1]]){
 if(Math.abs(vel)<1e-8){if(Math.abs(pos)>half)return null;continue}
 let n=(-half-pos)/vel,f=(half-pos)/vel,sign=-1;if(n>f){[n,f]=[f,n];sign=1}
 if(n>enter){enter=n;nx=axis===0?sign:0;nz=axis===1?sign:0}exit=Math.min(exit,f);if(enter>exit)return null;
 }
 if(enter<0||enter>1||exit<0||(!nx&&!nz))return null;
 // Test vertical overlap at the horizontal contact; airborne runners can clear it.
 const py=from.y+(to.y-from.y)*enter;if(py>=o.y+o.height-.012||py+bodyHeight<=o.y+.012)return null;
 return {t:enter,...worldNormal(o,nx,nz),penetration:0};
}
export function resolveStatic(from,to,r,obstacles,{height=.95,canBreak=()=>false,breakObject=()=>{}}={}){
 let p={...from},goal={...to},hits=[];
 for(let j=0;j<5;j++){let best=null,which=null;
  for(let o of obstacles){if(!o.active)continue;const reach=Math.hypot(goal.x-p.x,goal.z-p.z)+Math.max(o.w,o.d)+r;if(Math.hypot(p.x-o.x,p.z-o.z)>reach)continue;let h=sweepBox(o,p,goal,r,height);if(h&&(!best||h.t<best.t)){best=h;which=o}}
  if(!best){p=goal;break}
  if(canBreak(which)){breakObject(which);hits.push({kind:"break",o:which});continue}
  const {t,nx,nz,penetration}=best,dx=goal.x-p.x,dz=goal.z-p.z,dy=goal.y-p.y;
  const cx=p.x+dx*t+nx*(penetration+EPS),cz=p.z+dz*t+nz*(penetration+EPS),cy=p.y+dy*t;
  let rx=dx*(1-t),rz=dz*(1-t),into=rx*nx+rz*nz;if(into<0){rx-=into*nx;rz-=into*nz}
  hits.push({kind:"solid",o:which,nx,nz});p={x:cx,y:cy,z:cz};goal={x:cx+rx,y:to.y,z:cz+rz};
  if(Math.hypot(rx,rz)<EPS){p.y=to.y;break}
 }
 return {x:p.x,z:p.z,y:to.y,hits};
}
export function confine(path,a,r=bodyRadius(a)){
 let p=path.project(a.x,a.z);
 // Physical outer rail inner edge matches renderer (width + .37 - .065).
 // Radius is part of the constraint, so the avatar cannot overlap the rail.
 const limit=Math.max(.35,path.width+.285-r);
 if(p.d<=limit)return {p,hit:false};
 const dx=a.x-p.x,dz=a.z-p.z,n=Math.hypot(dx,dz)||1;
 a.x=p.x+dx/n*limit;a.z=p.z+dz/n*limit;return {p:path.project(a.x,a.z),hit:true,nx:-dx/n,nz:-dz/n};
}
export function pairContact(a,b){if(Math.abs(a.y-b.y)>.95)return null;let dx=b.x-a.x,dz=b.z-a.z,r=bodyRadius(a)+bodyRadius(b),d=Math.hypot(dx,dz);
 if(d>=r)return null;
 let nx=d>1e-6?dx/d:Math.cos(a.h),nz=d>1e-6?dz/d:Math.sin(a.h),ma=a.r.mass*(1+a.food/125),mb=b.r.mass*(1+b.food/125),push=r-d+EPS;
 a.x-=nx*push*mb/(ma+mb);a.z-=nz*push*mb/(ma+mb);b.x+=nx*push*ma/(ma+mb);b.z+=nz*push*ma/(ma+mb);
 return {nx,nz,ma,mb};
}

// A top face can support a runner only after descending from above.
// Horizontal overlap alone cannot lift a runner through a solid side.
export function landingSurface(a,terrainY,previousY,nextY,obstacles){
 let y=terrainY,object=null,rad=bodyRadius(a)*.64;
 for(const o of obstacles){if(!o.active)continue;const top=partTop(o,a.x,a.z);
 if(top<=y||previousY<top-.025||nextY>top+.025||!overlapBox(o,a.x,a.z,rad))continue;
 y=top;object=o;
 }
 return {y,object};
}
export function occupiedObstacle(o,racers){
 return racers.some(a=>!a.done&&a.y<o.y+o.height+.06&&a.y+(a.id===5?.65:1.25)>o.y-.06&&overlapBox(o,a.x,a.z,bodyRadius(a)));
}

// Sloped rectangular prism with exact same shear as render matrix.
export function partTop(o,x,z){return o.y+o.height+(o.structure?o.slope*local(o,x,z)[0]:0)}
export function sweepPrism(o,from,to,r,height=.95){
 let [u,v]=local(o,from.x,from.z),[u1,v1]=local(o,to.x,to.z),y=from.y-o.y-o.slope*u,y1=to.y-o.y-o.slope*u1,hu=o.d*.5+r,hv=o.w*.5+r,lo=-height+.012,hi=o.height-.012;
 if(Math.abs(u)<hu&&Math.abs(v)<hv&&y>lo&&y<hi){
  let pu=hu-Math.abs(u),pv=hv-Math.abs(v),vertical=Math.min(y-lo,hi-y);
  if(o.kind==='bridge-deck'&&vertical<Math.min(pu,pv))return null;
  let nx=0,nz=0;if(pu<pv)nx=Math.sign(u)||-1;else nz=Math.sign(v)||-1;
  return {t:0,...worldNormal(o,nx,nz),penetration:Math.min(pu,pv)+EPS}
 }
 let enter=0,exit=1,axis=-1,sign=0;
 for(let [p,d,a,b,i] of [[u,u1-u,-hu,hu,0],[v,v1-v,-hv,hv,1],[y,y1-y,lo,hi,2]]){if(Math.abs(d)<1e-9){if(p<=a||p>=b)return null;continue}let l=(a-p)/d,h=(b-p)/d,sg=-1;if(l>h){[l,h]=[h,l];sg=1}if(l>enter){enter=l;axis=i;sign=sg}exit=Math.min(exit,h);if(enter>exit)return null}
 if(enter<0||enter>1||exit<0||axis<0||axis===2)return null;
 return {t:enter,...worldNormal(o,axis===0?sign:0,axis===1?sign:0),penetration:0}
}
export function limitCeiling(a,oldY,nextY,parts,height){let y=nextY,hit=null;if(y<=oldY)return {y,hit};for(let o of parts){if(!['bridge-deck','tunnel-roof'].includes(o.kind)||!overlapBox(o,a.x,a.z,bodyRadius(a)*.85))continue;let max=partTop(o,a.x,a.z)-o.height-height-.025;if(oldY<=max+.03&&y>max){y=Math.min(y,max);hit=o}}return {y,hit}}
