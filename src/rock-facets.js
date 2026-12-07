// Sharp, faceted rock for templates (realism review, item 9): the same idea as the
// rock patches of geology.js, done once on the CPU. A rock is a convex body cut by
// planes. Every face is clipped to an exact polygon; overlapping flat splats fill
// it, and a row of long, narrow splats runs along each of its edges, inset by
// their own width, so the edges stay straight and sharp instead of melting into
// a rounded cushion. Each face keeps one tone, so the facets read as planes; a
// crack or two runs across the faces, and lichen grows on the faces that look up.
import {TAU,clamp,rgb,shade} from './cloud.js';

const sun=(()=>{const s=[-.32,.82,1.04],n=Math.hypot(...s);return s.map(v=>v/n)})();
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>{const n=Math.hypot(...v)||1;return v.map(x=>x/n)};
const plus=(a,b,s=1)=>a.map((v,k)=>v+b[k]*s);

// A convex body: halfspaces n·p <= d. `cuts` random planes trim an ellipsoid of
// radii rx, ry and height rz standing at `z`; `top` caps it flat.
export function rockBody(rand,{x=0,y=0,z=0,rx,ry,rz,cuts=11,depth=[.80,.95],base=0,top=null,lean=0,turn=0}){
  const c=[x,y,z+(top!=null?(base+top)*.5:rz*.5)],planes=[];
  const c0=Math.cos(turn),s0=Math.sin(turn);
  const support=n=>{
    const lx=c0*n[0]+s0*n[1],ly=-s0*n[0]+c0*n[1];
    return Math.hypot(rx*lx,ry*ly,rz*.5*n[2]);
  };
  const add=(n,d)=>planes.push([...n,d]);
  for(let k=0;k<cuts;k++){
    const a=rand(0,TAU),up=k<3?Math.sqrt(rand(.1,1)):rand(-.25,1);
    const n=unit([Math.cos(a)*Math.sqrt(1-up*up),Math.sin(a)*Math.sqrt(1-up*up),up]);
    add(n,dot(n,c)+support(n)*rand(...depth));
  }
  // A hull of 13 planes keeps the body closed and roughly its size.
  for(const v of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[.7,.7,.2],[-.7,.7,.2],[.7,-.7,.2],[-.7,-.7,.2],
    [.6,0,.8],[-.6,0,.8],[0,.6,.8],[0,-.6,.8]]){
    const n=unit([c0*v[0]-s0*v[1],s0*v[0]+c0*v[1],v[2]]);
    add(n,dot(n,c)+support(n)*rand(.93,1.0));
  }
  if(top!=null){const n=unit([Math.cos(turn+1)*lean,Math.sin(turn+1)*lean,1]);add(n,dot(n,[x,y,z+top]))}
  add([0,0,-1],-(z+base));
  return {c,planes,rx,ry,rz};
}
export function insideBody(body,p,margin=0){
  return body.planes.every(q=>q[0]*p[0]+q[1]*p[1]+q[2]*p[2]<=q[3]-margin);
}
// The faces of the body as polygons: each plane's big square clipped by all others.
export function bodyFaces(body){
  const L=4*Math.max(body.rx,body.ry,body.rz),faces=[];
  body.planes.forEach((pl,i)=>{
    const n=pl.slice(0,3),origin=plus(body.c,n,pl[3]-dot(n,body.c));
    const e1=unit(Math.abs(n[2])<.9?cross([0,0,1],n):cross([1,0,0],n)),e2=cross(n,e1);
    let poly=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>plus(plus(origin,e1,a*L),e2,b*L));
    body.planes.forEach((q,j)=>{
      if(j===i||poly.length<3)return;
      const out=[],side=p=>q[3]-dot(q,p);
      for(let k=0;k<poly.length;k++){
        const a=poly[k],b=poly[(k+1)%poly.length],sa=side(a),sb=side(b);
        if(sa>=0)out.push(a);
        if(sa>=0!==sb>=0){const t=sa/(sa-sb);out.push(a.map((v,m)=>v+(b[m]-v)*t))}
      }
      poly=out;
    });
    if(poly.length<3)return;
    let area=0;
    for(let k=1;k+1<poly.length;k++)area+=.5*Math.hypot(...cross(plus(poly[k],poly[0],-1),plus(poly[k+1],poly[0],-1)));
    if(area>1e-5)faces.push({plane:i,n,poly,area});
  });
  return faces;
}
// A flat splat in the plane with normal n, its first axis along the in-plane direction e.
export function planeSplat(cloud,p,n,e,sx,sy,thick,col,opacity=.985,material=0){
  if(n[2]<0)n=n.map(v=>-v);
  if(n[2]<.04)n=unit([n[0],n[1],.04]);
  const g=[-n[0]/n[2],-n[1]/n[2]];
  // The shader turns the splat by its yaw about z, then tilts z onto n by the
  // shortest arc (tilt() in render.js). Undoing that tilt on e gives the yaw.
  const k=unit([-n[1],n[0],0]),angle=Math.acos(clamp(n[2],-1,1));
  const c=Math.cos(-angle),s=Math.sin(-angle),kd=dot(k,e),kx=cross(k,e);
  const flat=e.map((v,m)=>v*c+kx[m]*s+k[m]*kd*(1-c));
  cloud.add(p[0],p[1],p[2],sx,sy,thick,col,Math.atan2(flat[1],flat[0]),opacity,8,g[0],g[1],material);
}
// The baked light of a face, as in the other generators: sky from above, sun by the normal.
export const faceLight=n=>.70+.10*n[2]+.26*Math.max(0,dot(n,sun));
const hash3=(x,y,z)=>{const s=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453;return s-Math.floor(s)};
export function blotch(p,scale){
  const q=p.map(v=>v/scale),i=q.map(Math.floor),f=q.map((v,k)=>{const t=v-i[k];return t*t*(3-2*t)});
  let sum=0;
  for(let a=0;a<2;a++)for(let b=0;b<2;b++)for(let c=0;c<2;c++)
    sum+=hash3(i[0]+a,i[1]+b,i[2]+c)*(a?f[0]:1-f[0])*(b?f[1]:1-f[1])*(c?f[2]:1-f[2]);
  return sum;
}
// Inside a convex polygon by at least `margin`, whichever way round it runs.
function insidePoly(poly2,x,y,margin){
  let sign=0;
  for(let k=0;k<poly2.length;k++){
    const [ax,ay]=poly2[k],[bx,by]=poly2[(k+1)%poly2.length],len=Math.hypot(bx-ax,by-ay)||1;
    const d=((bx-ax)*(y-ay)-(by-ay)*(x-ax))/len;
    if(Math.abs(d)<1e-9&&!sign)continue;
    if(!sign)sign=Math.sign(d);
    if(d*sign<margin)return false;
  }
  return true;
}
// Covers the body's faces with splats; `grain` is the spacing of the fill. Options:
// palette (tones of the faces), strata (bands per metre instead of one tone per face),
// lichen and snow, cracks, hidden (bodies covering parts of this one), bottom (faces
// turned further down than this are left out). Returns the number of splats.
export function facetRock(cloud,rand,body,{grain,palette,lichen=null,snow=false,cracks=1,hidden=[],bottom=-.5,
  material=0,strata=0}){
  const faces=bodyFaces(body),start=cloud.count;
  const covered=p=>hidden.some(b=>insideBody(b,p,.004));
  const salt=rand(0,100),foot=body.c[2]-body.rz*.5;
  for(const f of faces){
    const n=f.n;
    if(n[2]<bottom)continue;
    const col=palette[Math.floor(rand(0,palette.length))],tone=faceLight(n)*rand(.93,1.06);
    const colour=(p,jitter=1)=>{
      const c0=strata?palette[Math.floor(((p[2]*strata+.4*Math.sin(p[0]*1.7+p[1]*1.1))%palette.length+palette.length)%palette.length)]:col;
      // The foot of a rock is a little darker, and broad stains run over it.
      let light=tone*jitter*(.90+.10*clamp((p[2]-foot)/(body.rz*.5),0,1))*(.95+.10*blotch([p[0]+salt,p[1],p[2]],.4))
        *(.95+.10*blotch([p[0]*3.1,p[1]*3.1+salt,p[2]*3.1],.4));
      // Pale stone in full sun stays below white.
      light=Math.min(light,.98);
      let c=shade(c0,light);
      if(lichen&&n[2]>.3){
        const l=blotch([p[0]*1.4+salt,p[1]*1.4,p[2]*1.4],.25);
        if(l>.64)c=c.map((v,k)=>v+(lichen[Math.floor(l*97)%lichen.length][k]*light-v)*.38);
      }
      if(snow&&n[2]>.5&&blotch([p[0]+salt,p[1],p[2]],.3)>.3)c=shade(rgb('f2f6f9'),rand(.95,1.02));
      return c.map(v=>clamp(v,.005,.995));
    };
    // Plane coordinates around the polygon's centre, turned at random.
    const centre=f.poly.reduce((s,p)=>plus(s,p,1/f.poly.length),[0,0,0]);
    const turn=rand(0,TAU),a0=unit(Math.abs(n[2])<.9?cross([0,0,1],n):cross([1,0,0],n)),b0=cross(n,a0);
    const e1=unit(plus(a0.map(v=>v*Math.cos(turn)),b0,Math.sin(turn))),e2=cross(n,e1);
    const poly2=f.poly.map(p=>{const d=plus(p,centre,-1);return [dot(d,e1),dot(d,e2)]});
    // The fill: a jittered grid of round splats, kept a little inside the edges.
    const reach=Math.ceil(Math.max(...poly2.map(([x,y])=>Math.hypot(x,y)))/grain);
    let filled=0;
    for(let i=-reach;i<=reach;i++)for(let j=-reach;j<=reach;j++){
      const x=(i+(j%2?.5:0)+rand(-.2,.2))*grain,y=(j*.87+rand(-.2,.2))*grain;
      if(!insidePoly(poly2,x,y,grain*.42))continue;
      const p=plus(plus(centre,e1,x),e2,y);
      if(covered(p))continue;
      const s=grain*rand(.50,.60);
      planeSplat(cloud,p,n,e1,s,s*rand(.85,1),grain*.13,colour(p,rand(.96,1.04)),.99,material);filled++;
    }
    // A face too narrow for the grid gets one splat at its centre.
    if(!filled&&!covered(centre)){
      const s=Math.min(grain*.5,Math.sqrt(f.area)*.35);
      planeSplat(cloud,centre,n,e1,s,s,grain*.05,colour(centre),.99,material);
    }
    // The edges: narrow splats along each side, inset by their width.
    for(let k=0;k<f.poly.length;k++){
      const a=f.poly[k],b=f.poly[(k+1)%f.poly.length],d=plus(b,a,-1),len=Math.hypot(...d);
      if(len<grain*.6)continue;
      const along=d.map(v=>v/len);
      let inward=cross(n,along);
      if(dot(inward,plus(centre,a,-1))<0)inward=inward.map(v=>-v);
      const w=Math.min(grain*.20,.25*Math.sqrt(f.area)),pieces=Math.max(1,Math.round(len/(grain*1.1)));
      for(let m=0;m<pieces;m++){
        const p=plus(plus(a,d,(m+.5)/pieces),inward,w*1.05);
        if(covered(p))continue;
        planeSplat(cloud,p,n,along,len/pieces*.42,w*.62,grain*.09,colour(p,1.03),.99,material);
      }
    }
  }
  // Cracks: thin dark lines where a crack plane meets the faces, over part of the way round.
  for(let k=0;k<cracks;k++){
    const a=rand(0,TAU),cn=unit([Math.cos(a),Math.sin(a),rand(-.3,.5)]);
    const centre=plus(body.c,cn,rand(-.25,.25)*Math.min(body.rx,body.ry));
    const e1=unit(Math.abs(cn[2])<.9?cross([0,0,1],cn):cross([1,0,0],cn)),e2=cross(cn,e1);
    const from=rand(0,TAU),span=rand(1.2,3.2);
    let last=null;
    for(let s=0;s<=span;s+=.14){
      const u=plus(e1.map(v=>v*Math.cos(from+s)),e2,Math.sin(from+s));
      let t=Infinity,hit=null;
      for(const q of body.planes){
        const along=dot(q,u);if(along<=1e-6)continue;
        const r=(q[3]-dot(q,centre))/along;
        if(r<t){t=r;hit=q}
      }
      if(!hit||hit[2]<bottom||t<=0||!isFinite(t)){last=null;continue}
      const p=plus(plus(centre,u,t),hit,.006);
      if(covered(p)){last=null;continue}
      if(last)cloud.stroke(last,p,grain*.05,shade(palette[0],.5),.95,material,grain*.04);
      last=p;
    }
  }
  return cloud.count-start;
}
// The far silhouette: a few soft cores well inside the body.
export function rockCore(cloud,rand,body,col,material=0){
  const {c,rx,ry,rz}=body;
  cloud.add(c[0],c[1],c[2],rx*.36,ry*.36,rz*.30,shade(col,.88),0,.99,8,0,0,material);
  for(let k=0;k<4;k++){
    const a=k*TAU/4+rand(-.4,.4),u=unit([rx*Math.cos(a),ry*Math.sin(a),rz*rand(.1,.5)]),s=.3*Math.min(rx,ry);
    cloud.add(...plus(c,u,.5*Math.min(rx,ry)),s,s*.85,s*.75,shade(col,.8+.25*u[2]),rand(0,TAU),.985,8,0,0,material);
  }
}
