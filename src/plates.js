// Hard-edged parts for built things: sheet metal, bricks, boards, tyres, rails.
//
// A plate is the castle's stone (masonryStone, castle.js): a flat rectangle with
// straight edges instead of a soft ellipse, laid here in any direction. Where the
// renderer draws plates solid (the harbour, the industrial yard: render.js) a
// plate is as dense at its rim as in its middle and closes a surface alone.
//
// A plate's corners are rounded in proportion to its size, so a broad face is
// tiled with plates of half a metre that overlap a little (lap): the straight
// edge of one covers the corners of its neighbours.
//
// Plates blend with whatever lies within a few centimetres behind them instead
// of hiding it, so a face is tiled, never layered: `face` keeps a list of
// rectangles that do not overlap; painting a new one cuts it out of the others.
//
// Parts are built in a frame (a place, a heading and the slope of the ground
// there), so a vehicle stands on all its wheels on sloping ground.
import {shade} from './cloud.js';
import {M} from './materials.js';

// The edge of a plate in authored sigma: the same number as stoneEdge in castle.js.
export const plateEdge=.4375;
// The squarest corners a plate takes: above this fraction the renderer keeps the
// material for the harbour's seals and underlays (render.js).
const maxCorners=.96;
// The steep ground slope that stands a flat splat's thin axis upright.
const steep=300;
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(c=>c/l)};
const mixed=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

// Light a face with the outward normal n carries in its colour, as the town's
// walls do (exposure in town-templates.js); the renderer takes it out of upright
// faces again before it lights them. Faces that look up are full, undersides dark.
export function faceTone(n){
  const upright=.89-.105*n[0]+.135*n[1],level=n[2]>0?1:.62;
  return upright+(level-upright)*n[2]*n[2];
}

// The renderer makes every splat a little lighter or darker by where it lies, over
// a broad and a medium mottling (surfaceDetail in realism-detail.js): right for
// stone and plaster, but a painted sheet of many plates turns into patchwork.
// detailMottle(x,y,z) is that factor at a place in the world, computed as the
// shader does (in single precision), so a builder can divide it out of a colour.
const f32=Math.fround,fract=v=>f32(v-Math.floor(v));
function detailHash(x,y,z){
  let px=fract(f32(f32(x)*f32(.1031))),py=fract(f32(f32(y)*f32(.1030))),pz=fract(f32(f32(z)*f32(.0973)));
  const k=f32(33.33),d=f32(f32(f32(px*f32(py+k))+f32(py*f32(px+k)))+f32(pz*f32(pz+k)));
  px=f32(px+d);py=f32(py+d);pz=f32(pz+d);
  return fract(f32(f32(px+py)*pz));
}
function detailNoise(x,y,z){
  x=f32(x);y=f32(y);z=f32(z);
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),ease=t=>t*t*(3-2*t),a=ease(x-i),b=ease(y-j),c=ease(z-k);
  const at=(di,dj,dk)=>detailHash(i+di,j+dj,k+dk),mix=(p,q,t)=>p+(q-p)*t;
  return mix(mix(mix(at(0,0,0),at(1,0,0),a),mix(at(0,1,0),at(1,1,0),a),b),mix(mix(at(0,0,1),at(1,0,1),a),mix(at(0,1,1),at(1,1,1),a),b),c);
}
export function detailMottle(x,y,z){
  x=f32(x);y=f32(y);z=f32(z);
  return 1+.20*(detailNoise(f32(x*f32(.11)),f32(y*f32(.11)),f32(z*f32(.05)))-.5)
    +.12*(detailNoise(f32(f32(x*f32(.73))+5),f32(f32(y*f32(.73))+5),f32(f32(z*f32(.4))+5))-.5);
}

// A frame at (x,y,z): u points along the heading `yaw` (radians from +x), v to its
// left, w up. slopeU and slopeV tilt it with the ground (rise per metre along u, v).
export function makeFrame(x,y,z,yaw=0,slopeU=0,slopeV=0){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const U=unit([c,s,slopeU]),W=unit(cross(U,[-s,c,slopeV])),V=cross(W,U);
  return {
    origin:[x,y,z],U,V,W,yaw,
    at:(u,v,w)=>[x+U[0]*u+V[0]*v+W[0]*w,y+U[1]*u+V[1]*v+W[1]*w,z+U[2]*u+V[2]*v+W[2]*w],
    dir:(u,v,w)=>[U[0]*u+V[0]*v+W[0]*w,U[1]*u+V[1]*v+W[1]*w,U[2]*u+V[2]*v+W[2]*w]
  };
}
// The frame of a place on the ground: it stands on `ground` under its origin and
// leans with the slope measured over `span` metres along u and v.
export function groundFrame(ground,x,y,yaw=0,spanU=1,spanV=1,lift=0){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const slopeU=(ground(x+c*spanU/2,y+s*spanU/2)-ground(x-c*spanU/2,y-s*spanU/2))/spanU;
  const slopeV=(ground(x-s*spanV/2,y+c*spanV/2)-ground(x+s*spanV/2,y-c*spanV/2))/spanV;
  return makeFrame(x,y,ground(x,y)+lift,yaw,slopeU,slopeV);
}

// add(x,y,z,sx,sy,sz,colour,angle,opacity,layer,gx,gy,material) writes one splat.
// lit(n): the tone a face with the normal n carries; templates that are turned and
// tinted where they are placed pass ()=>1.
export function makeParts(add,rand,{layer=8,lit=faceTone}={}){
  // One splat whose thin axis is X and whose long axes lie along Z and across it.
  // The splat's frame is a turn about the vertical followed by the shortest tilt
  // that brings the vertical to Z, so the turn is X with that tilt undone.
  function oriented(P,X,Z,sy,sz,c,material,opacity,thin=.02){
    let [zx,zy,zz]=Z;
    if(zz<0){zx=-zx;zy=-zy;zz=-zz}
    const zc=Math.max(zz,1/steep),gx=-zx/zc,gy=-zy/zc,gl=Math.hypot(gx,gy);
    let a;
    if(gl<1e-6)a=Math.atan2(X[1],X[0]);
    else{
      const len=Math.hypot(gl,1),cos=1/len,sin=gl/len,ax=gy/gl,ay=-gx/gl,kv=ax*X[0]+ay*X[1];
      a=Math.atan2(X[1]*cos+ax*X[2]*sin+ay*kv*(1-cos),X[0]*cos-ay*X[2]*sin+ax*kv*(1-cos));
    }
    add(P[0],P[1],P[2],thin,sy,sz,c,a,opacity,layer,gx,gy,material);
  }
  // A hard rectangle: P its middle, X its normal, Z a direction in its plane; half
  // sizes hz along Z and hy across it. corners: 0 an ellipse .. 1 a sharp rectangle.
  function plate(P,X,Z,hy,hz,c,{corners=.93,opacity=.97}={}){
    oriented(P,X,Z,Math.max(.006,hy)/plateEdge,Math.max(.006,hz)/plateEdge,c,M.masonryStone+Math.min(maxCorners,corners),opacity);
  }
  // A soft flat splat of any material (far stand-ins, tarpaulins).
  const soft=(P,X,Z,sy,sz,c,material=0,opacity=.98,thin=.04)=>oriented(P,X,Z,sy,sz,c,material,opacity,thin);
  // A round disc.
  const disc=(P,X,r,c,o={})=>plate(P,X,unit(cross(X,Math.abs(X[2])>.9?[1,0,0]:[0,0,1])),r,r,c,{corners:0,...o});

  // A flat face in frame f: o a point on it, a and b the directions of its two
  // axes, n its outward normal (all in the frame). Rectangles are given in (a,b).
  function face(f,o,a,b,n,{tone=1,lift=0}={}){
    const A=f.dir(...a),B=f.dir(...b),N=f.dir(...n),light=lit(N)*tone;
    let rects=[];
    const place=(p,q)=>f.at(o[0]+a[0]*p+b[0]*q+n[0]*lift,o[1]+a[1]*p+b[1]*q+n[1]*lift,o[2]+a[2]*p+b[2]*q+n[2]*lift);
    const api={
      // Paints a rectangle; with cut it replaces what was painted there before.
      // gap leaves a joint round it, vary its tone range, out lifts it off the face;
      // lap=[along a, along b] lets the plate reach that far over its neighbours.
      rect(a0,b0,a1,b1,c,{cut=true,gap=0,vary=.035,corners=.93,out=0,raw=false,lap=null}={}){
        if(a1<a0)[a0,a1]=[a1,a0];
        if(b1<b0)[b0,b1]=[b1,b0];
        if(cut){
          const kept=[];
          for(const r of rects){
            if(r.out!==out||r.a1<=a0+1e-6||r.a0>=a1-1e-6||r.b1<=b0+1e-6||r.b0>=b1-1e-6){kept.push(r);continue}
            if(r.a0<a0-1e-6)kept.push({...r,a1:a0});
            if(r.a1>a1+1e-6)kept.push({...r,a0:a1});
            const m0=Math.max(r.a0,a0),m1=Math.min(r.a1,a1);
            if(r.b0<b0-1e-6)kept.push({...r,a0:m0,a1:m1,b1:b0});
            if(r.b1>b1+1e-6)kept.push({...r,a0:m0,a1:m1,b0:b1});
          }
          rects=kept;
        }
        // One tone for the whole rectangle: the pieces a later cut leaves of it stay alike.
        rects.push({a0,b0,a1,b1,c,gap,tone:rand(1-vary,1+vary),corners,out,raw,lap});
        return api;
      },
      emit(){
        for(const r of rects){
          const ha=(r.a1-r.a0)/2-r.gap/2+(r.lap?.[0]??0),hb=(r.b1-r.b0)/2-r.gap/2+(r.lap?.[1]??0);
          if(ha<.001||hb<.001)continue;
          const P=place((r.a0+r.a1)/2,(r.b0+r.b1)/2);
          if(r.out)for(let k=0;k<3;k++)P[k]+=N[k]*r.out;
          plate(P,N,B,ha,hb,shade(r.c,(r.raw?1:light)*r.tone),{corners:r.corners});
        }
        rects=[];
        return api;
      },
      A,B,N,light,place
    };
    return api;
  }

  // A box in frame f from corner p to corner q (in the frame). colour: one colour,
  // or a function of the face's name (front +u, back -u, left +v, right -v, top,
  // bottom) that returns a colour or null to leave the face out. Each face is one
  // plate unless split=[along, across] cuts it into tiles of about that size.
  function box(f,p,q,colour,{skip='',vary=.035,corners=.93,tone=1,split=null}={}){
    const [u0,v0,w0]=p.map((x,i)=>Math.min(x,q[i])),[u1,v1,w1]=p.map((x,i)=>Math.max(x,q[i]));
    const faces={
      front:[[u1,v0,w0],[0,1,0],[0,0,1],[1,0,0],v1-v0,w1-w0],back:[[u0,v0,w0],[0,1,0],[0,0,1],[-1,0,0],v1-v0,w1-w0],
      left:[[u0,v1,w0],[1,0,0],[0,0,1],[0,1,0],u1-u0,w1-w0],right:[[u0,v0,w0],[1,0,0],[0,0,1],[0,-1,0],u1-u0,w1-w0],
      top:[[u0,v0,w1],[1,0,0],[0,1,0],[0,0,1],u1-u0,v1-v0],bottom:[[u0,v0,w0],[1,0,0],[0,1,0],[0,0,-1],u1-u0,v1-v0]};
    for(const [name,[o,a,b,n,la,lb]] of Object.entries(faces)){
      if(skip.includes(name))continue;
      const c=typeof colour==='function'?colour(name):colour;
      if(!c)continue;
      const side=face(f,o,a,b,n,{tone});
      const na=split?Math.max(1,Math.round(la/split[0])):1,nb=split?Math.max(1,Math.round(lb/split[1])):1;
      for(let i=0;i<na;i++)for(let j=0;j<nb;j++)side.rect(la*i/na,lb*j/nb,la*(i+1)/na,lb*(j+1)/nb,c,{cut:false,vary,corners,lap:split?[na>1?.015:0,nb>1?.015:0]:null});
      side.emit();
    }
  }

  // A round body about the axis from A to B (points in frame f): `sides` plates
  // that overlap a little, so their tones run into each other and it reads as round.
  // bands: [[t0,t1,colour,radius]] splits its length (t from 0 at A to 1 at B).
  function tube(f,A,B,r,colour,{sides=12,bands=null,vary=.03,overlap=1.16,tone=1,arc=[0,1],phase=0}={}){
    const P0=f.at(...A),P1=f.at(...B),axis=unit(P1.map((v,i)=>v-P0[i])),len=Math.hypot(...P1.map((v,i)=>v-P0[i]));
    const E1=unit(cross(axis,Math.abs(axis[2])>.9?[1,0,0]:[0,0,1])),E2=cross(axis,E1);
    for(const [t0,t1,c,rad] of bands??[[0,1,colour,r]]){
      const R=rad??r,half=R*Math.tan(Math.PI/sides)*overlap,mid=mixed(P0,P1,(t0+t1)/2);
      for(let k=0;k<sides;k++){
        const share=(k+.5)/sides;
        if(share<arc[0]||share>arc[1])continue;
        const a=2*Math.PI*(share+phase),N=E1.map((v,i)=>v*Math.cos(a)+E2[i]*Math.sin(a));
        plate(mid.map((v,i)=>v+N[i]*R),N,axis,half,len*(t1-t0)/2,shade(c,lit(N)*tone*rand(1-vary,1+vary)),{corners:.97});
      }
    }
    return {P0,P1,axis,E1,E2,len};
  }
  // A cap on a tube: a disc at the point C (frame f) facing along the direction d.
  const cap=(f,C,d,r,c,o={})=>{const N=unit(f.dir(...d));disc(f.at(...C),N,r,shade(c,lit(N)*(o.tone??1)),o)};

  // A thin member from A to B (points in frame f): plates crossed on its axis, so
  // it is solid and sharp from every side.
  function bar(f,A,B,r,c,{sides=2,vary=.04,tone=1}={}){
    const P0=f.at(...A),P1=f.at(...B),d=P1.map((v,i)=>v-P0[i]),len=Math.hypot(...d);
    if(len<1e-4)return;
    const Z=d.map(v=>v/len),mid=mixed(P0,P1,.5);
    const X1=unit(cross(Z,Math.abs(Z[2])>.9?[1,0,0]:[0,0,1])),X2=cross(Z,X1);
    for(let k=0;k<sides;k++){
      const a=Math.PI*(k+.5)/sides,X=X1.map((v,j)=>v*Math.cos(a)+X2[j]*Math.sin(a));
      plate(mid,X,Z,r,len/2,shade(c,.5*(lit(X)+lit(X.map(v=>-v)))*tone*rand(1-vary,1+vary)),{corners:.9});
    }
  }
  // A soft round blob in frame f (sacks, tarpaulins, weeds, far stand-ins).
  const blob=(f,C,sx,sy,sz,c,{material=0,opacity=.98,turn=0}={})=>{
    const P=f.at(...C);
    add(P[0],P[1],P[2],sx,sy,sz,c,f.yaw+turn,opacity,layer,0,0,material);
  };
  return {plate,disc,soft,face,box,tube,cap,bar,blob,oriented};
}
