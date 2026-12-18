// The Puente de la Ría: the suspension bridge that carries the coast road over the mouth
// of the estuary (waters.js). Its deck is bridges.js's greatBridge: 500 m between the
// anchorages, a main span of 300 m between two towers that stand in the shallows on
// concrete piers, and two side spans of 100 m over the beaches. Two main cables hang from
// saddles on the towers (60.6 m above the water) and run down to the anchorage houses;
// pairs of ropes every 7.5 m carry a riveted stiffening truss 2.6 m deep with the roadway
// on top, 14 m clear above the water at mid-span.
//
// Everything is built once, out of splats:
//   plates   flat rectangles with straight edges (the castle's masonryStone shape): the
//            steel plates of the towers and the truss, the form-board panels of the concrete;
//   lines    round, overlapping strokes: cables, hanger ropes, railings, posts;
//   far set  a coarse copy (landmarkFar, layer landmarkLayer) that the renderer fades in from
//            430 m and draws up to 1600 m, beyond the 550 m limit of everything else, so the
//            bridge stands on the horizon as a landmark.
// Its lamps and obstruction lights are part of the far layer as well, so they show from afar.
import {clamp,random,rgb,shade} from './cloud.js';
import {noise} from './biomes.js';
import {M} from './materials.js';
import {greatBridge as G} from './bridges.js';
import {finishSteps,due} from './engine/steps.js';

// Land layer of the far set and the lamps: its groups are drawn up to landmarkReach.
export const landmarkLayer=14,landmarkReach=1600;
// Where the edge of a plate lies, in authored sigma (castle.js, stoneEdge).
const plateEdge=.4375;

// ---- The design, in metres. u runs along the deck from the north anchorage, v across it
// (east positive), heights are absolute (the water of the estuary stands at 0). ----
const L=G.length,[towerN,towerS]=G.towers;
const cableV=6.4,           // the planes of the cables, the trusses and the tower legs
  railV=5.25,               // railings
  kerbV=3.75,               // kerbs of the roadway (the road is 3.6 m to each side)
  edgeV=6.95,               // edge of the deck
  saddleZ=60.6,             // the cables on the towers
  legTop=59.6,towerTop=62.6,
  midRise=4.0,              // the cables above the deck at mid-span
  anchorU=13,anchorZ=16.3,  // where a cable enters its anchorage house
  sideSag=1.3,
  panel=3.75,               // truss panel; a hanger at every second panel point
  trussTop=.38,trussDepth=2.6,   // the top chord's axis below the road, the bottom chord's below that
  pierTop=5.0;
// Height of the deck's road surface and its slope along u.
const deckZ=u=>G.z(clamp(u,0,L)),deckSlope=u=>u<=0||u>=L?0:-23.2*(2*u/L-1)/L;
// Height of the main cables' axis over the deck's station u.
export function cableHeight(u){
  const s=u>L/2?L-u:u;
  if(s>=towerN){const mid=deckZ(L/2)+midRise,t=(L/2-s)/(L/2-towerN);return mid+(saddleZ-mid)*t*t}
  const t=(s-anchorU)/(towerN-anchorU);
  return anchorZ+(saddleZ-anchorZ)*t-sideSag*4*t*(1-t);
}
// Stations of the hangers: every 7.5 m from the towers.
const hangerStations=[];
for(let i=1;towerN-7.5*i>anchorU+4;i++)hangerStations.push(towerN-7.5*i,towerS+7.5*i);
for(let i=1;i<40;i++)hangerStations.push(towerN+7.5*i);
hangerStations.sort((a,b)=>a-b);
// The tower legs in three tiers: [from, to, half length along the deck, half width across].
const legTiers=[[6.4,27,1.6,1.0],[27,45,1.4,.9],[45,legTop,1.2,.8]];
// The cross girders between the legs: [from, to, half depth along the deck].
const struts=[[25.5,28.5,1.1],[40.5,43,1.0],[52,54.2,.9],[57.4,legTop,.9]];
// The piers: a rounded block under each tower.
const pier={halfU:4.5,straightV:8.3,radius:4.5,bottom:-2.6};
// The anchorage houses beside the road at both ends: from u=-4 to the front at anchorU.
const house={rear:-4,step:5,front:anchorU,inner:5.55,outer:9.6,frontTop:17.9,rearTop:15.1};
// The dimensions, for the test and the map.
export const bridgePlan={name:G.name,length:L,towers:[towerN,towerS],cableV,railV,saddleZ,towerTop,anchorU,anchorZ,
  hangers:hangerStations,panel,trussBottom:u=>deckZ(u)-trussTop-trussDepth-.25,pier,house,pierTop,deckZ,cableHeight};

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const l=Math.hypot(...a)||1;return [a[0]/l,a[1]/l,a[2]/l]};
const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
// Yaw and ground gradient that turn a splat's local x axis onto `normal` and its local z
// axis onto `up` (unit, at right angles). The store tilts the vertical axis by the gradient
// after the yaw (splat-format.js), so `up` must not be level: a level one is lifted a hair.
export function plateFrame(normal,up){
  let ez=up[2]<0?up.map(v=>-v):up;
  if(ez[2]<.004)ez=unit([ez[0],ez[1],.004]);
  const ex=unit(sub(normal,ez.map(v=>v*dot(normal,ez))));
  const s=Math.hypot(ez[0],ez[1]),c=ez[2];
  let v=ex;
  if(s>1e-9){
    // Undo the tilt (the turn that takes the vertical onto ez) to find the yaw.
    const a=[-ez[1]/s,ez[0]/s,0],axv=cross(a,v),along=dot(a,v);
    v=[v[0]*c-axv[0]*s+a[0]*along*(1-c),v[1]*c-axv[1]*s+a[1]*along*(1-c),v[2]*c-axv[2]*s+a[2]*along*(1-c)];
  }
  return [Math.atan2(v[1],v[0]),-ez[0]/ez[2],-ez[1]/ez[2]];
}

export function addSuspensionBridge(...args){return finishSteps(addSuspensionBridgeSteps(...args))}
export function* addSuspensionBridgeSteps(land,route,works){
  const began=performance.now(),first=land.count,rand=random(0x9a17e5);
  const [ax,ay]=G.a,tx=G.tx,ty=G.ty,U=[tx,ty,0],V=[-ty,tx,0],Z=[0,0,1],heading=Math.atan2(ty,tx);
  const at=(u,v,z)=>[ax+u*tx-v*ty,ay+u*ty+v*tx,z];
  const groundAt=(u,v)=>works.elevation(ax+u*tx-v*ty,ay+u*ty+v*tx);
  const stats={plates:0,lines:0,rivets:0};

  // ---- Colours. One weathered red oxide paint on all steel; buff concrete. ----
  const paint=rgb('91483a'),rust=rgb('5c3327'),chalk=rgb('a8685a'),darkSteel=rgb('3a2520');
  const concrete=rgb('b0a796'),stain=rgb('7b7468'),wet=rgb('5c574d'),algae=rgb('46502f'),tar=rgb('39302a');
  const asphalt=rgb('625d5b'),walk=rgb('9d968a'),kerbTone=rgb('b3ab9c'),white=rgb('d8c6a9'),yellow=rgb('dfb96e');
  // Painted steel at a place: patches of fading and chalking, rust where water runs down.
  function steel(p,k=1){
    const patch=noise(p[0]*.21+p[2]*.13,p[1]*.21-p[2]*.11,71),run=noise(p[0]*2.7,p[1]*2.7,72),high=clamp((p[2]-20)/45,0,1);
    let c=blend(paint,chalk,.5*patch*patch+.18*high);
    c=blend(c,rust,.45*clamp((run-.66)*3.2,0,1)*(1-.5*high));
    return shade(c,k*(.95+.10*noise(p[0]*.23+p[2]*.19,p[1]*.23+p[2]*.13,73)));
  }
  // Concrete: stains running down from the top, wet and green at the water line.
  function concreteAt(p,top,k=1){
    const run=noise(p[0]*1.9,p[1]*1.9,81),patch=noise(p[0]*.33+p[2]*.21,p[1]*.33,82);
    let c=blend(concrete,stain,clamp(.22+.55*(run-.45)*clamp(1-(top-p[2])/9,0,1)+.35*(patch-.5),0,.7));
    c=blend(c,wet,clamp((1.25-p[2])/.9,0,1)*.85);
    c=blend(c,algae,clamp((.42-p[2])/.4,0,1)*.7);
    return shade(c,k*(.96+.08*noise(p[0]*.25+p[2]*.3,p[1]*.25-p[2]*.3,83)));
  }

  // ---- The three kinds of splats ----
  // A flat rectangle: centre c, outward normal, `up` the axis its half height hh runs along;
  // its half width hw runs along up x normal.
  // The second layer of plates behind the joints of a face: a little darker than the plate in
  // front of it. Concrete (grey) keeps its joints faint, riveted steel shows them.
  const behind=c=>shade(c,c[0]>1.3*c[2]?.84:.95);
  function plate(c,normal,up,hw,hh,col,{layer=8,corner=.93,opacity=.97}={}){
    const [yaw,gx,gy]=plateFrame(normal,up);
    land.add(c[0],c[1],c[2],.02,hw/plateEdge,hh/plateEdge,col,yaw,opacity,layer,gx,gy,M.masonryStone+corner);
    stats.plates++;
  }
  // A round line of overlapping strokes from a to b.
  function line(a,b,r,col,{layer=8,opacity=.98,material=0,step=Math.max(.45,7*r),lap=.75,least=1}={}){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],span=Math.hypot(dx,dy),len=Math.hypot(span,dz);
    const n=Math.max(least,Math.round(len/step)),piece=len/n*lap,upright=span<.02*len;
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,x=a[0]+dx*t,y=a[1]+dy*t,z=a[2]+dz*t;
      if(upright)land.add(x,y,z,r,r,piece,col,0,opacity,layer,0,0,material);
      else land.add(x,y,z,piece,r,r,col,Math.atan2(dy,dx),opacity,layer,dz*dx/(span*span),dz*dy/(span*span),material);
    }
    stats.lines+=n;
  }
  // A soft body: fills the inside of a box, dark, so that joints between plates show no sky.
  const core=(c,sx,sy,sz,col,yaw=heading)=>land.add(c[0],c[1],c[2],sx,sy,sz,col,yaw,.99);
  const rivet=(p,col)=>{land.add(p[0],p[1],p[2],.017,.017,.017,col,0,.96,12);stats.rivets++};
  // A row of rivets from a to b, standing off the face along its normal.
  function rivets(a,b,normal,tone,pitch=.15){
    const d=sub(b,a),len=Math.hypot(...d),n=Math.floor(len/pitch);
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,p=[a[0]+d[0]*t+normal[0]*.02,a[1]+d[1]*t+normal[1]*.02,a[2]+d[2]*t+normal[2]*.02];
      rivet(p,tone(p));
    }
  }
  // An upright face from p0 to p1 (level points) between z0 and z1, tiled with plates about
  // w wide and h high; colour(p) gives each plate's tone; riveted along the seams.
  function face(p0,p1,z0,z1,w,h,colour,{studs=false,shift=0,layer=8,corner=.95,skip=null,lined=true}={}){
    const d=[p1[0]-p0[0],p1[1]-p0[1],0],len=Math.hypot(d[0],d[1]),t=[d[0]/len,d[1]/len,0],normal=[t[1],-t[0],0];
    const n=Math.max(1,Math.round(len/w)),m=Math.max(1,Math.round((z1-z0)/h)),hw=len/n/2,hh=(z1-z0)/m/2;
    for(let j=0;j<m;j++){
      // Every second course is shifted by half a plate, as plates and boards are laid.
      const off=shift&&j%2?.5:0;
      for(let i=-(off?1:0);i<n;i++){
        let s0=(i+off)*2*hw,s1=s0+2*hw;
        s0=Math.max(0,s0);s1=Math.min(len,s1);
        if(s1-s0<.02)continue;
        const s=(s0+s1)/2,c=[p0[0]+t[0]*s,p0[1]+t[1]*s,z0+(2*j+1)*hh];
        if(skip?.(s,c[2]))continue;
        plate(c,normal,Z,(s1-s0)/2,hh,colour(c,i,j),{layer,corner});
        if(studs&&s0>.01)rivets([p0[0]+t[0]*s0,p0[1]+t[1]*s0,c[2]-hh],[p0[0]+t[0]*s0,p0[1]+t[1]*s0,c[2]+hh],normal,p=>shade(colour(p,i,j),1.16));
      }
      if(studs)rivets([p0[0],p0[1],z0+2*j*hh+.05],[p1[0],p1[1],z0+2*j*hh+.05],normal,p=>shade(colour(p,0,j),1.16));
    }
    if(!lined)return;
    // Behind the joints: a second, dark layer of plates, shifted by half a plate both ways,
    // so that no joint of the outer layer shows what lies behind the face.
    for(let j=0;j<=m;j++){
      const za=Math.max(z0,z0+(2*j-1)*hh),zb=Math.min(z1,z0+(2*j+1)*hh);
      if(zb-za<.02)continue;
      const off=shift&&j%2?0:.5;
      for(let i=-1;i<n;i++){
        const s0=Math.max(0,(i+off+.25)*2*hw),s1=Math.min(len,(i+off+1.25)*2*hw);
        if(s1-s0<.02)continue;
        const s=(s0+s1)/2,c=[p0[0]+t[0]*s-normal[0]*.03,p0[1]+t[1]*s-normal[1]*.03,(za+zb)/2];
        if(skip?.(s,c[2]))continue;
        plate(c,normal,Z,(s1-s0)/2,(zb-za)/2,behind(colour(c,i,j)),{layer,corner:.97});
      }
    }
  }
  // A level face (top or underside) over the rectangle u0..u1, v0..v1 of the deck's frame.
  function level(u0,u1,v0,v1,z,w,colour,{down=false,slope=0,corner=.95,lined=true}={}){
    const n=Math.max(1,Math.round((u1-u0)/w)),m=Math.max(1,Math.round((v1-v0)/w));
    const up=unit([tx,ty,slope]),normal=unit(cross(up,V)).map(v=>down?-v:v);
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      const u=u0+(i+.5)*(u1-u0)/n,v=v0+(j+.5)*(v1-v0)/m,c=at(u,v,typeof z==='function'?z(u):z);
      plate(c,normal,up,(v1-v0)/m/2,(u1-u0)/n/2,colour(c,i,j),{corner});
    }
    if(!lined)return;
    // The dark layer behind the joints, shifted by half a plate.
    for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
      const ua=Math.max(u0,u0+(i-.5)*(u1-u0)/n),ub=Math.min(u1,u0+(i+.5)*(u1-u0)/n),va=Math.max(v0,v0+(j-.5)*(v1-v0)/m),vb=Math.min(v1,v0+(j+.5)*(v1-v0)/m);
      if(ub-ua<.02||vb-va<.02)continue;
      const u=(ua+ub)/2,c=at(u,(va+vb)/2,(typeof z==='function'?z(u):z)-(down?-.03:.03));
      plate(c,normal,up,(vb-va)/2,(ub-ua)/2,behind(colour(c,i,j)),{corner:.97});
    }
  }
  // A box in the deck's frame, plated on its upright faces (and on top or below if asked).
  function box(u0,u1,v0,v1,z0,z1,w,h,colour,{studs=false,top=false,under=false,filled=true,faces='uUvV'}={}){
    const A=at(u0,v0,0),B=at(u1,v0,0),C=at(u1,v1,0),D=at(u0,v1,0);
    // Outward normals: the face from p0 to p1 looks to the right of that direction.
    if(faces.includes('v'))face(A,B,z0,z1,w,h,colour,{studs,shift:1});
    if(faces.includes('U'))face(B,C,z0,z1,w,h,colour,{studs,shift:1});
    if(faces.includes('V'))face(C,D,z0,z1,w,h,colour,{studs,shift:1});
    if(faces.includes('u'))face(D,A,z0,z1,w,h,colour,{studs,shift:1});
    if(top)level(u0,u1,v0,v1,z1,Math.max(w,1.2),colour);
    if(under)level(u0,u1,v0,v1,z0,Math.max(w,1.2),colour,{down:true});
    if(filled){
      // The dark inside, kept clear of the faces.
      const hu=(u1-u0)/2,hv=(v1-v0)/2,n=Math.max(1,Math.round((z1-z0)/Math.max(.8,Math.min(hu,hv)*1.3)));
      const dark=shade(colour(at((u0+u1)/2,(v0+v1)/2,(z0+z1)/2),0,0),.42);
      for(let k=0;k<n;k++)core(at((u0+u1)/2,(v0+v1)/2,z0+(k+.5)*(z1-z0)/n),hu/1.75,hv/1.75,(z1-z0)/n*.6,dark);
    }
  }
  // A steel member from a to b: two plates crossing at right angles along its axis, the first
  // facing `normal` (at right angles to the axis), widths w (seen along normal) and d.
  function member(a,b,normal,w,d,k=1,pieceLength=3.2){
    const axis=unit(sub(b,a)),len=Math.hypot(...sub(b,a)),side=unit(cross(axis,normal)),n=Math.max(1,Math.round(len/pieceLength));
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,c=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t],col=steel(c,k*rand(.95,1.05)),h=len/n/2;
      if(Math.abs(axis[2])<.05){
        // A level member: its upright plate, and a level flange.
        if(Math.abs(normal[2])<.5){
          plate(c,normal,Z,h,w/2,col);
          plate([c[0],c[1],c[2]-w/2],[0,0,-1],axis,d/2,h,shade(col,.8));
        }else{
          plate(c,normal,axis,w/2,h,col);
          plate(c,side,Z,h,d/2,shade(col,.9));
        }
      }else{
        plate(c,normal,axis,w/2,h,col);
        plate(c,side,axis,d/2,h,shade(col,.92));
      }
    }
  }

  // An upright strip of plate from a to b, following their slope, `height` high, facing normal.
  function strip(a,b,normal,height,col,opts){
    const axis=unit(sub(b,a)),n=cross(normal,axis),up=unit(n).map(q=>q*(n[2]<0?-1:1));
    plate(blend(a,b,.5),normal,up,Math.hypot(...sub(b,a))/2+.015,height/2,col,opts);
  }

  // ---- The towers ----
  function tower(uT){
    const zd=deckZ(uT);
    for(const side of [-1,1]){
      const v=side*cableV;
      // The concrete plinth and the steel base.
      box(uT-2.25,uT+2.25,v-1.6,v+1.6,pierTop-.1,6.2,1.5,1.15,p=>concreteAt(p,6.2),{top:true});
      box(uT-1.8,uT+1.8,v-1.2,v+1.2,6.2,6.42,1.2,.22,p=>steel(p,.8),{filled:false});
      for(const [z0,z1,hu,hv] of legTiers){
        box(uT-hu,uT+hu,v-hv,v+hv,z0,z1,1.08,1.55,p=>steel(p,rand(.96,1.04)),{studs:true});
        // A band where the leg steps in, and the bolted flange under it.
        box(uT-hu-.1,uT+hu+.1,v-hv-.1,v+hv+.1,z1-.42,z1,1.3,.42,p=>steel(p,.88),{filled:false,top:z1<legTop});
      }
      // The saddle house on the leg: the cable runs over it.
      box(uT-1.75,uT+1.75,v-1.02,v+1.02,legTop,legTop+1.5,1.2,.75,p=>steel(p,.92),{studs:true,top:true});
      for(let i=-3;i<=3;i++)core(at(uT+i*.48,v,legTop+1.5+.36*Math.cos(i*.42)),.4,.62,.3,steel(at(uT,v,legTop+1.6),.86));
      // The obstruction light on its short mast.
      line(at(uT,v,legTop+1.5),at(uT,v,towerTop),.05,darkSteel,{step:.4});
      const lamp=at(uT,v,towerTop+.12);
      land.add(...lamp,.17,.17,.17,rgb('ff3a22'),0,.98,landmarkLayer,0,0,M.aviationLight);
      land.add(...lamp,1.15,1.15,1.15,rgb('ff3a22'),0,.30,landmarkLayer,0,0,M.aviationLight);
      works.lamp?.(lamp[0],lamp[1],lamp[2],-1.4);
      // A ladder up the inner face, from the deck to the top.
      const lv=v-side*(1.0+.09);
      for(const du of [-.24,.24])line(at(uT+du,lv,zd+.3),at(uT+du,lv,legTop),.022,darkSteel,{layer:12,step:1.2});
      for(let z=zd+.5;z<legTop;z+=.32)line(at(uT-.24,lv,z),at(uT+.24,lv,z),.014,darkSteel,{layer:12,step:.5});
      for(const du of [-.9,.9])works.solid(...at(uT+du,v,0).slice(0,2),1.25,pierTop-.1,towerTop);
      works.shade?.(...at(uT,v,0).slice(0,2),2.4,legTop+1.5,0);
    }
    // The cross girders above the road, each with stepped haunches at its ends.
    const inner=k=>cableV-legTiers[k][3];
    struts.forEach(([z0,z1,hu],i)=>{
      const k=z0>45?2:z0>27?1:0,w=inner(k);
      box(uT-hu,uT+hu,-w,w,z0,z1,1.35,(z1-z0)/2,p=>steel(p,rand(.96,1.04)),{studs:true,top:true,under:true,faces:'uU'});
      // Knee braces from the legs up to the girder, and their gusset plates.
      if(i<3)for(const side of [-1,1])for(const du of [-hu*.72,hu*.72]){
        const reach=i?2.4:3.4,n=U.map(c=>c*Math.sign(du));
        member(at(uT+du,side*(w+.05),z0-reach*.95),at(uT+du,side*(w-reach),z0+.1),n,.46,.3,.95);
        plate(at(uT+du*1.05,side*(w-.55),z0-.5),n,Z,.55,.5,steel(at(uT,side*w,z0),.9),{corner:.6});
      }
    });
    // A walkway with railings on the top girder.
    for(const du of [-.9,.9]){
      for(const h of [.55,1.05])line(at(uT+du,-inner(2),legTop+h),at(uT+du,inner(2),legTop+h),.024,darkSteel,{layer:12,step:1.1});
      for(let v=-inner(2);v<=inner(2)+.01;v+=1.4)line(at(uT+du,v,legTop),at(uT+du,v,legTop+1.05),.026,darkSteel,{layer:12,least:2});
    }
    // Cross bracing between the girders, and under the deck down to the pier.
    const braces=[[struts[0][1],struts[1][0],inner(1)],[struts[1][1],struts[2][0],inner(2)],[6.5,zd-3.9,inner(0)]];
    for(const [z0,z1,w] of braces)for(const du of [-.55,.55]){
      for(const s of [-1,1])member(at(uT+du,-s*w,z0),at(uT+du,s*w,z1),U.map(c=>c*Math.sign(du)),.5,.34,.94);
      plate(at(uT+du*1.04,0,(z0+z1)/2),U.map(c=>c*Math.sign(du)),Z,.85,.85,steel(at(uT,0,(z0+z1)/2),.9));
    }
    // The girder under the deck that carries the truss at the tower.
    box(uT-.8,uT+.8,-inner(0),inner(0),zd-3.9,zd-2.9,1.3,1.0,p=>steel(p,.9),{studs:true,under:true,top:true,faces:'uU'});
  }

  // ---- The piers under the towers: rounded concrete blocks with a timber fender ----
  function pierBlock(uT){
    const {halfU,straightV,radius,bottom}=pier,outline=[];
    // The outline, clockwise seen from above, every 1.5 m or so.
    const arc=10;
    for(let i=0;i<=6;i++)outline.push([uT+halfU,-straightV+i*2*straightV/6]);
    for(let i=1;i<arc;i++){const a=Math.PI*i/arc;outline.push([uT+radius*Math.cos(a),straightV+radius*Math.sin(a)])}
    for(let i=0;i<=6;i++)outline.push([uT-halfU,straightV-i*2*straightV/6]);
    for(let i=1;i<arc;i++){const a=Math.PI+Math.PI*i/arc;outline.push([uT+radius*Math.cos(a),-straightV+radius*Math.sin(a)])}
    const n=outline.length;
    for(let i=0;i<n;i++){
      const a=outline[i],b=outline[(i+1)%n],A=at(a[0],a[1],0),B=at(b[0],b[1],0);
      // The outline runs anticlockwise, so every face looks outwards (to the right of its way).
      face(A,B,bottom,pierTop-.45,1.6,1.15,p=>concreteAt(p,pierTop),{shift:1});
      // The coping, a hand's breadth proud.
      const out=unit([B[1]-A[1],A[0]-B[0],0]),o=out.map(c=>c*.18);
      face([A[0]+o[0],A[1]+o[1],0],[B[0]+o[0],B[1]+o[1],0],pierTop-.45,pierTop,1.6,.45,p=>concreteAt(p,pierTop,1.08));
      // The fender: piles and two walings of tarred timber, wet at the foot.
      const f=out.map(c=>c*.5),P=[(A[0]+B[0])/2+f[0],(A[1]+B[1])/2+f[1]],timber=z=>shade(blend(tar,wet,clamp((1-z)/1.2,0,.6)),rand(.85,1.15));
      line([P[0],P[1],bottom+.6],[P[0],P[1],2.5],.2,timber(.6),{step:.9});
      land.add(P[0],P[1],2.55,.2,.2,.07,shade(tar,1.5));
      for(const z of [.75,1.75])line([A[0]+f[0]*.8,A[1]+f[1]*.8,z],[B[0]+f[0]*.8,B[1]+f[1]*.8,z],.13,timber(z),{step:.7});
      const parts=Math.ceil(Math.hypot(B[0]-A[0],B[1]-A[1])/1.5);
      for(let k=0;k<parts;k++){
        const t=(k+.5)/parts;
        works.solid(A[0]+(B[0]-A[0])*t-out[0]*.4,A[1]+(B[1]-A[1])*t-out[1]*.4,1.0,bottom,pierTop+.4);
      }
    }
    // The top, and the dark inside.
    const top=concreteAt(at(uT,0,pierTop),pierTop,1.05);
    for(let v=-straightV-radius+.9;v<=straightV+radius-.8;v+=1.5){
      const half=Math.abs(v)<=straightV?halfU:Math.sqrt(Math.max(0,radius*radius-(Math.abs(v)-straightV)**2));
      for(let u=-half+.75;u<=half-.6;u+=1.5)land.add(...at(uT+u,v,pierTop-.02),.95,.95,.05,shade(top,rand(.93,1.07)),heading,.98);
      const inside=Math.max(.5,half-1.3);
      for(let z=bottom+1;z<pierTop-.8;z+=1.9)core(at(uT,v,z),inside/1.5,.95,1.2,shade(stain,.5));
    }
    works.shade?.(...at(uT,0,0).slice(0,2),pier.halfU+1,pierTop,0);
    for(const s of [-1,1])works.shade?.(...at(uT,s*straightV,0).slice(0,2),pier.radius+.5,pierTop,0);
  }

  // ---- The deck: roadway, walkways, kerbs, railings, the truss under it ----
  // Panel points of the truss between the anchorages.
  const points=[anchorU];
  for(let u=towerN-Math.floor((towerN-anchorU-.5)/panel)*panel;u<L-anchorU-.5;u+=panel){if(due())yield;points.push(u);}
  points.push(L-anchorU);
  const nearTower=u=>Math.min(Math.abs(u-towerN),Math.abs(u-towerS));
  function deck(){
    // The roadway: asphalt like the road's, the dashed centre line and the edge lines.
    for(let u=0;u<=L;u+=.9){
      // Up to the abutments the road lies on the fill between the anchorage houses.
      const z=deckZ(u),slope=deckSlope(u),gx=slope*tx,gy=slope*ty,span=u>9.5&&u<L-9.5;
      const put=(v,dz,sx,sy,sz,c,opacity,layer,material=0)=>{
        const p=at(u+rand(-.03,.03),v,z+dz);
        land.add(p[0],p[1],span?p[2]:works.elevation(p[0],p[1])+dz,sx,sy,sz,c,heading+rand(-.06,.06),opacity,span?8:layer,gx,gy,material);
      };
      for(let j=-5;j<=5;j++)put(j*.67+rand(-.04,.04),span?.02:.002,.86,.52,.021,shade(asphalt,(.99+.018*Math.sin(u*.23))*rand(.966,1.034)),.98,4,M.asphalt);
      for(const v of [-3.38,3.38,0]){
        if(!v&&u%9>4.1)continue;
        put(v,span?.07:.054,.70,v?.062:.077,.012,shade(v?white:yellow,rand(.90,1.05)),.92,6);
      }
      // The walkways, a step above the road, and the plated strip outside the railings.
      for(const side of [-1,1]){
        if(u>anchorU&&u<L-anchorU&&nearTower(u)>1.7)for(const v of [5.95,6.6])put(side*v,.12,.86,.52,.03,steel(at(u,side*v,z),.74),.98,8);
      }
    }
    // The walkways: concrete slabs a step above the road, behind kerbs of pale stone.
    for(const side of [-1,1])for(let u=0;u<L-.01;u+=1.5){
      const u1=Math.min(L,u+1.5),um=(u+u1)/2,slope=deckSlope(um),v0=side*kerbV,v1=side*5.52;
      level(u,u1,Math.min(v0,v1),Math.max(v0,v1),q=>deckZ(q)+.2,1.5,p=>shade(walk,rand(.93,1.06)*(.96+.07*noise(p[0]*.4,p[1]*.4,91))),{slope,corner:.97});
      for(let v=Math.abs(v0)+.45;v<5.5;v+=.9)core(at(um,side*v,deckZ(um)+.1),.55,.4,.04,shade(walk,.5));
      strip(at(u,v0,deckZ(u)+.105),at(u1,v0,deckZ(u1)+.105),V.map(c=>-c*side),.21,shade(kerbTone,rand(.92,1.06)),{corner:.97});
    }
    // Expansion joints: steel combs across the road at the anchorages and the towers.
    for(const u of [anchorU,towerN-1.9,towerN+1.9,towerS-1.9,towerS+1.9,L-anchorU]){
      const z=deckZ(u)+.045;
      line(at(u,-kerbV,z),at(u,kerbV,z),.07,rgb('2b2a29'),{step:.6,lap:.85});
      for(const du of [-.13,.13])line(at(u+du,-kerbV,z+.01),at(u+du,kerbV,z+.01),.028,rgb('8b8a86'),{step:.6,lap:.85});
    }
    // Railings between the anchorages: posts, three rails, pickets close by.
    for(const side of [-1,1]){
      const v=side*railV,red=p=>steel(p,.86);
      for(let u=anchorU;u<L-anchorU-.01;u+=2.5){
        const u1=Math.min(u+2.5,L-anchorU),z0=deckZ(u)+.2,z1=deckZ(u1)+.2;
        line(at(u,v,z0),at(u,v,z0+1.18),.045,red(at(u,v,z0)),{least:3});
        line(at(u,v,z0+1.18),at(u1,v,z1+1.18),.05,red(at(u,v,z0+1.2)),{step:1.25,lap:.85});
        for(const h of [.14,.66])line(at(u,v,z0+h),at(u1,v,z1+h),.028,red(at(u,v,z0+h)),{step:1.25,lap:.85});
        for(let s=.18;s<u1-u-.05;s+=.18){
          const z=deckZ(u+s)+.2;
          line(at(u+s,v,z+.14),at(u+s,v,z+1.16),.012,red(at(u+s,v,z)),{layer:12,step:1.1});
        }
      }
      for(let u=anchorU+.5;u<L-anchorU;u+=1){
        const z=deckZ(u);
        works.solid(...at(u,v+side*.1,0).slice(0,2),.16,z-.7,z+1.5);
      }
    }
    // The deck plate from below, the fascia along its edges, stringers and floor beams.
    for(let i=0;i<points.length-1;i++){
      const u0=points[i],u1=points[i+1],um=(u0+u1)/2,z=deckZ(um),slope=deckSlope(um),tower=nearTower(um)<2.2;
      const edge=tower?cableV-1.0:edgeV;
      level(u0,u1,-edge,edge,u=>deckZ(u)-.66,1.3,p=>steel(p,rand(.48,.56)),{down:true,slope});
      for(const side of [-1,1]){
        if(!tower)strip(at(u0,side*edgeV,deckZ(u0)-.02),at(u1,side*edgeV,deckZ(u1)-.02),V.map(c=>c*side),.48,steel(at(um,side*edgeV,z),rand(.92,1.02)));
        for(const v of [1.6,4.4])strip(at(u0,side*v,deckZ(u0)-.9),at(u1,side*v,deckZ(u1)-.9),V,.5,steel(at(um,side*v,z-.9),.62));
      }
      // The deck's body between the roadway and the plates under it.
      for(let v=-edge+1.2;v<edge;v+=2.2)core(at(um,v,z-.36),(u1-u0)*.42,.9,.07,shade(darkSteel,.9));
    }
    for(const u of points){
      if(nearTower(u)<1)continue;
      const z=deckZ(u);
      member(at(u,-cableV,z-1.1),at(u,cableV,z-1.1),U,.9,.34,.72,3.2);
    }
  }
  function truss(){
    for(const side of [-1,1]){
      const v=side*cableV,N=V.map(c=>c*side),top=u=>deckZ(u)-trussTop,low=u=>deckZ(u)-trussTop-trussDepth;
      for(let i=0;i<points.length-1;i++){
        const u0=points[i],u1=points[i+1],k=rand(.95,1.04);
        // Chords: box sections, plated on both sides and below.
        for(const [z,h] of [[top,.5],[low,.46]]){
          const a=at(u0,v,z(u0)),b=at(u1,v,z(u1)),c=blend(a,b,.5),axis=unit(sub(b,a)),col=steel(c,k);
          for(const o of [-.19,.19]){
            const off=N.map(q=>q*o);
            strip([a[0]+off[0],a[1]+off[1],a[2]],[b[0]+off[0],b[1]+off[1],b[2]],N.map(q=>q*Math.sign(o)),h,shade(col,o>0?1:.9));
          }
          plate([c[0],c[1],c[2]-h/2],[0,0,-1],axis,.19,(u1-u0)/2,shade(col,.72));
          core(c,(u1-u0)*.4,.1,h*.28,shade(col,.45));
          for(const o of [-.19,.19])rivets([a[0]+N[0]*o,a[1]+N[1]*o,a[2]+h/2-.06],[b[0]+N[0]*o,b[1]+N[1]*o,b[2]+h/2-.06],N.map(q=>q*Math.sign(o)),p=>shade(steel(p,k),1.15),.19);
        }
        if(Math.min(nearTower(u0),nearTower(u1))<1.2)continue;
        // Diagonals rise and fall in turn; a post stands at every panel point.
        const rising=i%2===0,a=at(u0,v,rising?low(u0)+.2:top(u0)-.2),b=at(u1,v,rising?top(u1)-.2:low(u1)+.2);
        member(a,b,N,.3,.3,k*.97,9);
        // Gusset plates where the members meet the chords.
        for(const [u,z] of [[u0,rising?low(u0):top(u0)],[u1,rising?top(u1):low(u1)]])
          plate(at(u,v+side*.205,z+(z===top(u)?-.3:.3)),N,Z,.55,.42,steel(at(u,v,z),k*.93),{corner:.6});
      }
      for(const u of points){
        if(nearTower(u)<1.2)continue;
        member(at(u,v,low(u)+.2),at(u,v,top(u)-.2),N,.26,.3,.98,9);
      }
    }
    // Wind bracing in the plane of the bottom chords.
    for(let i=0;i<points.length-1;i++){
      const u0=points[i],u1=points[i+1];
      if(Math.min(nearTower(u0),nearTower(u1))<1.2)continue;
      const z0=deckZ(u0)-trussTop-trussDepth,z1=deckZ(u1)-trussTop-trussDepth,s=i%2?1:-1;
      member(at(u0,-s*cableV,z0),at(u1,s*cableV,z1),[0,0,-1],.24,.2,.8,7);
    }
    for(const u of points){
      if(nearTower(u)<1.2)continue;
      const z=deckZ(u)-trussTop-trussDepth;
      member(at(u,-cableV,z),at(u,cableV,z),U,.4,.26,.78,3.2);
    }
  }

  // ---- Cables and hangers ----
  function cables(){
    for(const side of [-1,1]){
      const v=side*cableV,tone=p=>steel(p,.9);
      // From inside one anchorage house over both saddles into the other.
      for(let u=anchorU-1.5;u<L-anchorU+1.5;u+=1){
        const a=at(u,v,cableHeight(u)),b=at(u+1,v,cableHeight(u+1));
        line(a,b,.17,tone(a),{step:1,lap:.9});
      }
      for(const u of hangerStations){
        const zc=cableHeight(u),z0=deckZ(u)+.16;
        // The cable band, the two ropes and their sockets on the deck.
        line(at(u-.3,v,cableHeight(u-.3)),at(u+.3,v,cableHeight(u+.3)),.235,steel(at(u,v,zc),.7),{step:.6,lap:.6});
        for(const du of [-.16,.16]){
          line(at(u+du,v,zc-.2),at(u+du,v,z0),.035,steel(at(u,v,(zc+z0)/2),.8),{step:1.1,lap:.9});
          line(at(u+du,v,z0-.05),at(u+du,v,z0+.5),.07,darkSteel,{least:2});
        }
        // A lamp of the cable's chain of lights on every band.
        land.add(...at(u,v,zc+.3),.075,.075,.075,rgb('fff0cf'),0,.98,landmarkLayer,0,0,M.streetlampBulb);
      }
      hangerStations.forEach((u,i)=>{if(i%3===1)works.lamp?.(...at(u,v,cableHeight(u)+.3),.5)});
    }
  }

  // ---- The anchorages: two houses of concrete beside the road, the abutment between them ----
  function anchorage(end){
    // end 0: north (u as it is); end 1: south (mirrored).
    const U_=u=>end?L-u:u,dir=end?-1:1,{rear,step,front,inner,outer,frontTop,rearTop}=house;
    const tone=top=>p=>concreteAt(p,top,rand(.97,1.03));
    for(const side of [-1,1]){
      const v0=side*inner,v1=side*outer,lo=Math.min(v0,v1),hi=Math.max(v0,v1);
      // The ground along the outer wall and at the front: the faces reach below it.
      let foot=Infinity;
      for(let u=rear;u<=front;u+=2)foot=Math.min(foot,groundAt(U_(u),v1),groundAt(U_(u),v0+side*1.5));
      foot=Math.min(foot,groundAt(U_(front+.5),v1),groundAt(U_(front+.5),v0))-.8;
      const ua=Math.min(U_(rear),U_(step)),ub=Math.max(U_(rear),U_(step)),uc=Math.min(U_(step),U_(front)),ud=Math.max(U_(step),U_(front));
      // The rear, lower part and the front part where the cable goes in.
      box(ua,ub,lo,hi,foot,rearTop,1.7,1.1,tone(rearTop),{top:true});
      box(uc,ud,lo,hi,foot,frontTop,1.7,1.1,tone(frontTop),{top:true});
      // Copings, and pilasters on the outer wall.
      for(const [a,b,z] of [[ua,ub,rearTop],[uc,ud,frontTop]])box(a-.15,b+.15,lo-.15,hi+.15,z-.38,z,1.8,.38,p=>concreteAt(p,z,1.1),{filled:false});
      for(let u=rear+1.4;u<front;u+=2.6){
        const top=u>step?frontTop:rearTop,uu=U_(u);
        box(uu-.32,uu+.32,v1-(side>0?0:.14),v1+(side>0?.14:0),foot,top-.5,.64,1.4,p=>concreteAt(p,top,1.06),{filled:false,faces:'uU'+(side>0?'V':'v')});
      }
      // The dark opening in the front through which the cable enters.
      const zc=cableHeight(anchorU),mouth=at(U_(front)+dir*.03,side*cableV,zc);
      plate(mouth,U.map(c=>c*dir),Z,.62,.78,rgb('17140f'),{corner:.75});
      for(const s of [-1,1])plate(at(U_(front)+dir*.06,side*cableV+s*.7,zc),U.map(c=>c*dir),Z,.09,.9,concreteAt(mouth,frontTop,1.12));
      plate(at(U_(front)+dir*.06,side*cableV,zc+.86),U.map(c=>c*dir),Z,.8,.09,concreteAt(mouth,frontTop,1.12));
      // Contact: the walls of the house.
      for(let u=rear;u<=front;u+=1.6)for(const v of [v0+side*.45,v1-side*.45])works.solid(...at(U_(u),v,0).slice(0,2),.8,foot,u<step?rearTop:frontTop);
      for(let v=lo+.6;v<hi;v+=1.4)for(const u of [rear+.5,front-.5])works.solid(...at(U_(u),v,0).slice(0,2),.8,foot,u<step?rearTop:frontTop);
      works.shade?.(...at(U_((rear+front)/2),(v0+v1)/2,0).slice(0,2),5,rearTop,0);
    }
    // Wing walls: they hold the fill of the approach where it ends beside the houses and beyond
    // them (bridges.js, bridgeKeep: the fill draws back from the abutment the farther from the deck).
    for(const side of [-1,1]){
      const line=w=>12-Math.min(.7*(w-G.half),8)+.3,stations=[outer-.25,11.9,14.4,16.9,19.6,22.4,25.2];
      for(let k=0;k+1<stations.length;k++){
        const wa=stations[k],wb=stations[k+1],wm=(wa+wb)/2,ua=line(wa),ub=line(wb),um=(ua+ub)/2;
        const top=Math.max(groundAt(U_(um-2.2),side*wm),groundAt(U_(ua-2.2),side*wa),groundAt(U_(ub-2.2),side*wb))+.3;
        const foot=Math.min(groundAt(U_(ua+1.3),side*wa),groundAt(U_(ub+1.3),side*wb),groundAt(U_(um+1.3),side*wm))-.8;
        if(top-foot<1.1)continue;
        // The face looks towards the span, where the ground lies low.
        const pa=at(U_(ua),side*wa,0),pb=at(U_(ub),side*wb,0),towards=(pb[1]-pa[1])*U[0]*dir-(pb[0]-pa[0])*U[1]*dir>0;
        face(towards?pa:pb,towards?pb:pa,foot,top,1.5,.75,tone(top),{shift:1});
        for(let t=.15;t<1;t+=.35)works.solid(pa[0]+(pb[0]-pa[0])*t,pa[1]+(pb[1]-pa[1])*t,.8,foot,top);
      }
    }
    // The abutment under the road between the houses, with the shelf the truss rests on.
    const uf=U_(front-.35),ground=Math.min(groundAt(U_(front+.6),-inner),groundAt(U_(front+.6),0),groundAt(U_(front+.6),inner))-.8;
    const zs=deckZ(anchorU)-trussTop-trussDepth-.53;
    const P=at(uf,-inner,0),Q=at(uf,inner,0);
    face(end?Q:P,end?P:Q,ground,deckZ(anchorU)-.25,1.7,1.1,tone(deckZ(anchorU)),{shift:1});
    box(Math.min(uf,uf+dir*1.3),Math.max(uf,uf+dir*1.3),-inner,inner,zs-.9,zs,1.7,.9,p=>concreteAt(p,zs,1.04),{top:true,faces:end?'u':'U'});
    for(const v of [-cableV,cableV])box(U_(front+.35)-.4,U_(front+.35)+.4,v-.45,v+.45,zs,zs+.3,.8,.3,p=>steel(p,.6),{filled:false});
    for(let v=-inner+.6;v<inner;v+=1.2)works.solid(...at(uf,v,0).slice(0,2),.75,Math.min(ground,zs-.9),deckZ(anchorU)-1.2);
    for(let v=-inner+1;v<inner;v+=2.2)for(let z=ground+1;z<deckZ(anchorU)-1;z+=2)core(at(uf-dir*.9,v,z),.5,1.3,1.2,shade(stain,.5));
  }

  // ---- Lamps along the roadway ----
  function lamps(){
    const iron=steel(at(L/2,0,20),.62);
    for(const side of [-1,1])for(let u=(side>0?25:37.5);u<L-20;u+=25){
      if(nearTower(u)<6)continue;
      const z=deckZ(u)+.2,v=side*5.78,head=at(u,side*4.25,z+7.25);
      line(at(u,v,z-.1),at(u,v,z+6.6),.07,iron,{step:.7});
      line(at(u,v,z+.05),at(u,v,z+.9),.12,iron,{least:2});
      // The swan neck and the lantern.
      for(let i=0;i<5;i++){
        const a=i/5*1.25,b=(i+1)/5*1.25,p=t=>at(u,v-side*1.53*(1-Math.cos(t))/(1-Math.cos(1.25)),z+6.6+.68*Math.sin(t)/Math.sin(1.25));
        line(p(a),p(b),.05,iron,{least:2});
      }
      land.add(head[0],head[1],head[2]+.1,.3,.2,.1,shade(iron,.9),heading);
      land.add(head[0],head[1],head[2]-.03,.16,.12,.05,rgb('fff0cf'),heading,.98,landmarkLayer,0,0,M.streetlampBulb);
      land.add(head[0],head[1],head[2]-.3,1.5,1.5,.85,rgb('ffdeb3'),0,.15,8,0,0,M.streetlampGlow);
      // Its pool of light on the road at night.
      const pool=at(u,side*2.6,deckZ(u)+.1);
      land.add(...pool,4.2,4.2,.04,rgb('ffb869'),0,.17,8,0,0,M.streetlampGlow);
      works.lamp?.(head[0],head[1],head[2],1);
    }
  }

  // ---- The far set: the bridge in coarse splats, shown from 430 m up to 1600 m ----
  function farSet(){
    const far=(c,sx,sy,sz,col,yaw=heading,gx=0,gy=0,opacity=.97)=>land.add(c[0],c[1],c[2],sx,sy,sz,col,yaw,opacity,landmarkLayer,gx,gy,M.landmarkFar);
    const body=steel(at(L/2,0,30),.95),low=shade(body,.6);
    for(const uT of [towerN,towerS]){
      for(const side of [-1,1]){
        for(const [z0,z1,hu,hv] of legTiers)for(let z=z0+1.2;z<z1+.4;z+=2.4)far(at(uT,side*cableV,z),hu*1.05,hv*1.1,1.75,steel(at(uT,side*cableV,z),.95));
        far(at(uT,side*cableV,legTop+.9),1.5,1.1,.9,body);
      }
      for(const [z0,z1,hu] of struts)for(let v=-4.2;v<=4.21;v+=2.8)far(at(uT,v,(z0+z1)/2),hu*1.1,2.0,(z1-z0)*.52,body);
      for(let v=-11;v<=11.01;v+=4.4)far(at(uT,v,1.4),3.4,3.0,2.6,concreteAt(at(uT,v,3),pierTop));
    }
    for(let u=anchorU;u<L-anchorU;u+=6){
      const z=deckZ(u+3),slope=deckSlope(u+3);
      far(at(u+3,0,z-1.6),4.4,5.4,1.05,low,heading,slope*tx,slope*ty);
      far(at(u+3,0,z+.12),4.4,4.6,.1,asphalt,heading,slope*tx,slope*ty);
    }
    for(const side of [-1,1]){
      for(let u=anchorU-1;u<L-anchorU+1;u+=5){
        const a=at(u,side*cableV,cableHeight(u)),b=at(u+5,side*cableV,cableHeight(u+5)),d=sub(b,a),span=Math.hypot(d[0],d[1]);
        far(blend(a,b,.5),Math.hypot(...d)*.62,.3,.3,body,Math.atan2(d[1],d[0]),d[2]*d[0]/(span*span),d[2]*d[1]/(span*span));
      }
      for(const u of hangerStations){
        const zc=cableHeight(u),z0=deckZ(u);
        far(at(u,side*cableV,(zc+z0)/2),.11,.11,(zc-z0)*.36,body,0,0,0,.8);
      }
    }
    for(const end of [0,1])for(const side of [-1,1]){
      const U_=u=>end?L-u:u,v=side*(house.inner+house.outer)/2;
      far(at(U_(9),v,12.5),3.6,2.3,4.4,concreteAt(at(U_(9),v,13),house.frontTop));
      far(at(U_(.5),v,11.5),4.2,2.3,3.2,concreteAt(at(U_(0),v,12),house.rearTop));
    }
  }

  for(const uT of [towerN,towerS]){if(due())yield;tower(uT);pierBlock(uT)}
  deck();truss();cables();
  anchorage(0);anchorage(1);
  lamps();
  farSet();

  // ---- What the game asks ----
  // A meteor or the tornado brings the bridge down as a whole (meteor.js): its boxes share one
  // group, and their tops are the deck, under which no rain falls.
  for(let u=house.rear;u<L-house.rear;u+=25.4){if(due())yield;
    const p=at(u,-10.2,0),q=at(Math.min(u+25.4,L-house.rear),10.2,0);
    route.rainShelters?.push(Object.assign([Math.min(p[0],q[0]),Math.min(p[1],q[1]),Math.max(p[0],q[0]),Math.max(p[1],q[1]),deckZ(u+12.7)-.4,bridgeGroup],{openBelow:true}));
  }
  // Nothing grows where the anchorage houses stand: no tufts (ground-cover.js, as on open water)
  // and no wild plants (wilds.js) that would show through or over their walls.
  const built=(x,y,pad)=>{
    const [u,v]=G.local(x,y),s=u>L/2?L-u:u,w=Math.abs(v);
    return s>house.rear-pad&&s<house.front+pad&&w>house.inner-pad&&w<house.outer+pad;
  };
  if(route.waterCell){const cell=route.waterCell;route.waterCell=(x,y,size)=>built(x,y,.5*size+.4)||cell(x,y,size)}
  if(route.wilds?.bare){const {bare}=route.wilds;route.wilds.bare=(x,y)=>built(x,y,1.5)?1:bare(x,y)}
  // A fallen bridge carries nothing.
  if(route.decks){
    const {height,ground}=route.decks;
    const fallen=(x,y)=>{
      if(!route.impacts?.collapsed)return false;
      const [u,v]=G.local(x,y);
      return u>house.rear&&u<L-house.rear&&Math.abs(v)<10.2&&route.impacts.collapsed(x,y,deckZ(u));
    };
    route.decks.height=(x,y)=>fallen(x,y)?null:height(x,y);
    route.decks.ground=(x,y,below,z)=>fallen(x,y)?below:ground(x,y,below,z);
  }
  const layers={};
  for(let i=first;i<land.count;i++){if(due())yield;const l=land.data[15*i+11];layers[l]=(layers[l]??0)+1}
  return {splats:land.count-first,near:layers[12]??0,far:layers[landmarkLayer]??0,always:land.count-first-(layers[12]??0)-(layers[landmarkLayer]??0),
    ...stats,ms:performance.now()-began};
}
// The number meteor.js knows the bridge's boxes by: boxes with the same sixth entry fall together.
export const bridgeGroup=1;
