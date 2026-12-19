// The Puente de la Ría: the suspension bridge that carries the coast road over the mouth
// of the estuary (waters.js). Its deck is bridges.js's greatBridge: 500 m between the
// anchorages, a main span of 300 m between two towers that stand in the shallows on
// concrete piers, and two side spans of 100 m over the beaches. Two main cables hang from
// saddles on the towers (60.6 m above the water) and run down to the anchorage houses;
// pairs of ropes every 7.5 m carry a riveted stiffening truss 2.6 m deep with the roadway
// on top, over 13 m clear above the water at mid-span.
//
// The structure is one set of opaque boxes from the deck to the horizon.
// Railings, seams and rivets have shorter ranges. Only light halos use soft footprints.
import {clamp,random,rgb,shade} from './cloud.js';
import {noise} from './biomes.js';
import {M} from './materials.js';
import {greatBridge as G} from './bridges.js';
import {finishSteps,due} from './engine/steps.js';

export const landmarkLayer=14,landmarkReach=1600;
const structure={layer:landmarkLayer,material:M.landmarkFar},detail={layer:12};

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
// Height of the road surface along the deck.
const deckZ=u=>G.z(clamp(u,0,L));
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

const unit=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)};
const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

export function addSuspensionBridge(...args){return finishSteps(addSuspensionBridgeSteps(...args))}
export function* addSuspensionBridgeSteps(land,route,works){
  const began=performance.now(),first=land.count,rand=random(0x9a17e5);
  const [ax,ay]=G.a,tx=G.tx,ty=G.ty,U=[tx,ty,0],V=[-ty,tx,0],Z=[0,0,1],heading=Math.atan2(ty,tx);
  const at=(u,v,z)=>[ax+u*tx-v*ty,ay+u*ty+v*tx,z];
  const groundAt=(u,v)=>works.elevation(ax+u*tx-v*ty,ay+u*ty+v*tx);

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

  // Beam sections use their true endpoints and cross sections.
  function line(a,b,r,col,options){
    land.boxBeam(a,b,2*r,2*r,col,options);
  }
  function plate(c,normal,hw,hh,col){
    land.box(c,[.025,hw,hh],{x:normal,z:Z},col);
  }
  function member(a,b,w,h,k){
    land.boxBeam(a,b,w,h,steel(blend(a,b,.5),k),structure);
  }
  const rivet=(p,col)=>land.box(p,[.018,.018,.018],heading,col,detail);
  // A row of rivets from a to b, standing off the face along its normal.
  function rivets(a,b,normal,tone,pitch=.24){
    const d=b.map((v,i)=>v-a[i]),n=Math.floor(Math.hypot(...d)/pitch);
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,p=[a[0]+d[0]*t+normal[0]*.02,a[1]+d[1]*t+normal[1]*.02,a[2]+d[2]*t+normal[2]*.02];
      rivet(p,tone(p));
    }
  }
  // Keep the vertical sections short enough to break up into rubble on collapse.
  function upright(u,v,z0,z1,hu,hv,colour){
    const n=Math.ceil((z1-z0)/4),dz=(z1-z0)/n;
    for(let i=0;i<n;i++){
      const z=z0+i*dz;
      land.boxUpright(...G.world(u,v),z,z+dz,heading,hu,hv,colour(at(u,v,z+dz/2)),structure);
    }
  }
  // Panel joints run around solid sections. Only the exposed edges need rivets.
  function block(u0,u1,v0,v1,z0,z1,colour,studs=false){
    const u=(u0+u1)/2,v=(v0+v1)/2;
    upright(u,v,z0,z1,(u1-u0)/2,(v1-v0)/2,colour);
    if(!studs)return;
    const tone=p=>steel(p,1.15);
    for(const sign of [-1,1]){
      const x=sign>0?u1:u0,y=sign>0?v1:v0;
      for(const inset of [-1,1]){
        const edge=v+inset*((v1-v0)/2-.09);
        rivets(at(x,edge,z0),at(x,edge,z1),U.map(q=>q*sign),tone);
        const end=u+inset*((u1-u0)/2-.09);
        rivets(at(end,y,z0),at(end,y,z1),V.map(q=>q*sign),tone);
      }
      for(let z=z0+.16;z<z1;z+=1.55){
        rivets(at(x,v0,z),at(x,v1,z),U.map(q=>q*sign),tone);
        rivets(at(u0,y,z),at(u1,y,z),V.map(q=>q*sign),tone);
      }
    }
  }

  function tower(uT){
    const zd=deckZ(uT);
    for(const side of [-1,1]){
      const v=side*cableV;
      // The concrete plinth and the steel base.
      block(uT-2.25,uT+2.25,v-1.6,v+1.6,pierTop-.1,6.2,p=>concreteAt(p,6.2));
      block(uT-1.8,uT+1.8,v-1.2,v+1.2,6.2,6.42,p=>steel(p,.8));
      for(const [z0,z1,hu,hv] of legTiers){
        block(uT-hu,uT+hu,v-hv,v+hv,z0,z1,p=>steel(p,rand(.96,1.04)),true);
        // A band where the leg steps in, and the bolted flange under it.
        block(uT-hu-.1,uT+hu+.1,v-hv-.1,v+hv+.1,z1-.42,z1,p=>steel(p,.88));
      }
      // The saddle house on the leg: the cable runs over it.
      block(uT-1.75,uT+1.75,v-1.02,v+1.02,legTop,legTop+1.5,p=>steel(p,.92),true);
      for(let i=-3;i<=3;i++)land.box(at(uT+i*.48,v,legTop+1.5+.36*Math.cos(i*.42)),[.25,.84,.38],heading,steel(at(uT,v,legTop+1.6),.86));
      // The obstruction light on its short mast.
      line(at(uT,v,legTop+1.5),at(uT,v,towerTop),.05,darkSteel);
      const lamp=at(uT,v,towerTop+.12);
      land.box(lamp,[.14,.14,.14],heading,rgb('ff3a22'),{layer:landmarkLayer,material:M.aviationLight});
      land.add(...lamp,1.15,1.15,1.15,rgb('ff3a22'),0,.30,landmarkLayer,0,0,M.aviationLight);
      works.lamp?.(lamp[0],lamp[1],lamp[2],-1.4);
      // A ladder up the inner face, from the deck to the top.
      const lv=v-side*(1.0+.09);
      for(const du of [-.24,.24])line(at(uT+du,lv,zd+.3),at(uT+du,lv,legTop),.022,darkSteel,detail);
      for(let z=zd+.5;z<legTop;z+=.32)line(at(uT-.24,lv,z),at(uT+.24,lv,z),.014,darkSteel,detail);
      for(const du of [-.9,.9])works.solid(...at(uT+du,v,0).slice(0,2),1.25,pierTop-.1,towerTop);
      works.shade?.(...at(uT,v,0).slice(0,2),2.4,legTop+1.5,0);
    }
    // The cross girders above the road, each with stepped haunches at its ends.
    const inner=k=>cableV-legTiers[k][3];
    struts.forEach(([z0,z1,hu],i)=>{
      const k=z0>45?2:z0>27?1:0,w=inner(k);
      block(uT-hu,uT+hu,-w,w,z0,z1,p=>steel(p,rand(.96,1.04)),true);
      // Knee braces from the legs up to the girder, and their gusset plates.
      if(i<3)for(const side of [-1,1])for(const du of [-hu*.72,hu*.72]){
        const reach=i?2.4:3.4,n=U.map(c=>c*Math.sign(du));
        member(at(uT+du,side*(w+.05),z0-reach*.95),at(uT+du,side*(w-reach),z0+.1),.3,.46,.95);
        plate(at(uT+du*1.05,side*(w-.55),z0-.5),n,.55,.5,steel(at(uT,side*w,z0),.9));
      }
    });
    // A walkway with railings on the top girder.
    for(const du of [-.9,.9]){
      for(const h of [.55,1.05])line(at(uT+du,-inner(2),legTop+h),at(uT+du,inner(2),legTop+h),.024,darkSteel,detail);
      for(let v=-inner(2);v<=inner(2)+.01;v+=1.4)line(at(uT+du,v,legTop),at(uT+du,v,legTop+1.05),.026,darkSteel,detail);
    }
    // Cross bracing between the girders, and under the deck down to the pier.
    const braces=[[struts[0][1],struts[1][0],inner(1)],[struts[1][1],struts[2][0],inner(2)],[6.5,zd-3.9,inner(0)]];
    for(const [z0,z1,w] of braces)for(const du of [-.55,.55]){
      for(const s of [-1,1])member(at(uT+du,-s*w,z0),at(uT+du,s*w,z1),.34,.5,.94);
      plate(at(uT+du*1.04,0,(z0+z1)/2),U.map(c=>c*Math.sign(du)),.85,.85,steel(at(uT,0,(z0+z1)/2),.9));
    }
    // The girder under the deck that carries the truss at the tower.
    block(uT-.8,uT+.8,-inner(0),inner(0),zd-3.9,zd-2.9,p=>steel(p,.9),true);
  }

  // ---- The piers under the towers: rounded concrete blocks with a timber fender ----
  function pierBlock(uT){
    const {halfU,straightV,radius,bottom}=pier,outline=[];
    // The outline, anticlockwise seen from above, every 1.5 m or so.
    const arc=10;
    for(let i=0;i<=6;i++)outline.push([uT+halfU,-straightV+i*2*straightV/6]);
    for(let i=1;i<arc;i++){const a=Math.PI*i/arc;outline.push([uT+radius*Math.cos(a),straightV+radius*Math.sin(a)])}
    for(let i=0;i<=6;i++)outline.push([uT-halfU,straightV-i*2*straightV/6]);
    for(let i=1;i<arc;i++){const a=Math.PI+Math.PI*i/arc;outline.push([uT+radius*Math.cos(a),-straightV+radius*Math.sin(a)])}
    const n=outline.length;
    for(let i=0;i<n;i++){
      const a=outline[i],b=outline[(i+1)%n],A=at(a[0],a[1],0),B=at(b[0],b[1],0);
      const out=unit([B[1]-A[1],A[0]-B[0],0]);
      const wall=(z0,z1,offset,colour)=>{
        const shift=p=>[p[0]+out[0]*offset,p[1]+out[1]*offset];
        land.boxWall(shift(A),shift(B),z0,z1,.42,colour,structure);
      };
      for(let z=bottom;z<pierTop-.45;z+=1.15)
        wall(z,Math.min(z+1.15,pierTop-.45),-.18,concreteAt([A[0],A[1],z+.55],pierTop));
      wall(pierTop-.45,pierTop,0,concreteAt([A[0],A[1],pierTop],pierTop,1.08));
      // The fender: piles and two walings of tarred timber, wet at the foot.
      const f=out.map(c=>c*.5),P=[(A[0]+B[0])/2+f[0],(A[1]+B[1])/2+f[1]],timber=z=>shade(blend(tar,wet,clamp((1-z)/1.2,0,.6)),rand(.85,1.15));
      line([P[0],P[1],bottom+.6],[P[0],P[1],2.5],.2,timber(.6));
      land.box([...P,2.55],[.21,.21,.07],heading,shade(tar,1.5));
      for(const z of [.75,1.75])line([A[0]+f[0]*.8,A[1]+f[1]*.8,z],[B[0]+f[0]*.8,B[1]+f[1]*.8,z],.13,timber(z));
      const parts=Math.ceil(Math.hypot(B[0]-A[0],B[1]-A[1])/1.5);
      for(let k=0;k<parts;k++){
        const t=(k+.5)/parts;
        works.solid(A[0]+(B[0]-A[0])*t-out[0]*.4,A[1]+(B[1]-A[1])*t-out[1]*.4,1.0,bottom,pierTop+.4);
      }
    }
    // Fill the pier with parallel sections trimmed to the rounded ends.
    const top=concreteAt(at(uT,0,pierTop),pierTop,1.05);
    const slices=Math.ceil((straightV+radius)/.5),step=(straightV+radius)/slices;
    for(let i=-slices;i<slices;i++){
      const v=(i+.5)*step,d=Math.max(0,Math.abs(v)-straightV);
      const half=Math.sqrt(radius*radius-d*d);
      land.boxUpright(...G.world(uT,v),bottom,pierTop-.01,heading,half,step/2,top,structure);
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
    // A continuous solid deck. The asphalt, paint and pavement use the same
    // endpoints, including where the grade reverses at the crown.
    for(let u=0;u<L;u+=2.25){
      const end=Math.min(L,u+2.25),mid=(u+end)/2;
      const beam=(v,z,w,h,col,options)=>land.boxBeam(at(u,v,deckZ(u)+z),at(end,v,deckZ(end)+z),w,h,col,options);
      beam(0,-.36,nearTower(mid)<2.2?10.8:edgeV*2,.60,steel(at(mid,0,deckZ(mid)),.56),structure);
      beam(0,-.02,2*kerbV,.08,asphalt,{material:M.asphalt});
      if(u%9<4.5)beam(0,.026,.14,.012,yellow);
      for(const side of [-1,1]){
        beam(3.38*side,.026,.11,.012,white);
        beam((kerbV+5.52)*.5*side,.07,5.52-kerbV,.26,walk);
        beam(kerbV*side,.075,.12,.28,kerbTone);
        if(nearTower(mid)>2.2)beam((5.52+edgeV)*.5*side,.03,edgeV-5.52,.18,steel(at(mid,side*edgeV,deckZ(mid)),.74));
      }
    }
    // Expansion joints: steel combs across the road at the anchorages and the towers.
    for(const u of [anchorU,towerN-1.9,towerN+1.9,towerS-1.9,towerS+1.9,L-anchorU]){
      const z=deckZ(u)-.022;
      line(at(u,-kerbV,z),at(u,kerbV,z),.07,rgb('2b2a29'));
      for(const du of [-.13,.13])line(at(u+du,-kerbV,z+.01),at(u+du,kerbV,z+.01),.028,rgb('8b8a86'));
    }
    // Railings between the anchorages: posts, three rails, pickets close by.
    for(const side of [-1,1]){
      const v=side*railV,red=p=>steel(p,.86);
      for(let u=anchorU;u<L-anchorU-.01;u+=2.5){
        const u1=Math.min(u+2.5,L-anchorU),z0=deckZ(u)+.2,z1=deckZ(u1)+.2;
        line(at(u,v,z0),at(u,v,z0+1.18),.045,red(at(u,v,z0)));
        line(at(u,v,z0+1.18),at(u1,v,z1+1.18),.05,red(at(u,v,z0+1.2)));
        for(const h of [.14,.66])line(at(u,v,z0+h),at(u1,v,z1+h),.028,red(at(u,v,z0+h)));
        for(let s=.18;s<u1-u-.05;s+=.18){
          const z=deckZ(u+s)+.2;
          line(at(u+s,v,z+.14),at(u+s,v,z+1.16),.012,red(at(u+s,v,z)),detail);
        }
      }
      for(let u=anchorU+.5;u<L-anchorU;u+=1){
        const z=deckZ(u);
        works.solid(...at(u,v+side*.1,0).slice(0,2),.16,z-.7,z+1.5);
      }
    }
    // Longitudinal stringers under the deck and transverse floor beams.
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i];
      for(const v of [-4.4,-1.6,1.6,4.4])
        land.boxBeam(at(a,v,deckZ(a)-.9),at(b,v,deckZ(b)-.9),.18,.5,darkSteel);
    }
    for(const u of points){
      if(nearTower(u)<1)continue;
      const z=deckZ(u);
      member(at(u,-cableV,z-1.1),at(u,cableV,z-1.1),.34,.9,.72);
    }
  }
  function truss(){
    for(const side of [-1,1]){
      const v=side*cableV,N=V.map(c=>c*side),top=u=>deckZ(u)-trussTop,low=u=>deckZ(u)-trussTop-trussDepth;
      for(let i=0;i<points.length-1;i++){
        const u0=points[i],u1=points[i+1],k=rand(.95,1.04);
        for(const [z,h] of [[top,.5],[low,.46]]){
          const a=at(u0,v,z(u0)),b=at(u1,v,z(u1));
          member(a,b,.38,h,k);
          for(const o of [-.19,.19])rivets([a[0]+N[0]*o,a[1]+N[1]*o,a[2]+h/2-.06],[b[0]+N[0]*o,b[1]+N[1]*o,b[2]+h/2-.06],N.map(q=>q*Math.sign(o)),p=>shade(steel(p,k),1.15),.28);
        }
        if(Math.min(nearTower(u0),nearTower(u1))<1.2)continue;
        // Diagonals rise and fall in turn; a post stands at every panel point.
        const rising=i%2===0,a=at(u0,v,rising?low(u0)+.2:top(u0)-.2),b=at(u1,v,rising?top(u1)-.2:low(u1)+.2);
        member(a,b,.3,.3,k*.97);
        // Gusset plates where the members meet the chords.
        for(const [u,z] of [[u0,rising?low(u0):top(u0)],[u1,rising?top(u1):low(u1)]])
          plate(at(u,v+side*.205,z+(z===top(u)?-.3:.3)),N,.55,.42,steel(at(u,v,z),k*.93));
      }
      for(const u of points){
        if(nearTower(u)<1.2)continue;
        member(at(u,v,low(u)+.2),at(u,v,top(u)-.2),.26,.3,.98);
      }
    }
    // Wind bracing in the plane of the bottom chords.
    for(let i=0;i<points.length-1;i++){
      const u0=points[i],u1=points[i+1];
      if(Math.min(nearTower(u0),nearTower(u1))<1.2)continue;
      const z0=deckZ(u0)-trussTop-trussDepth,z1=deckZ(u1)-trussTop-trussDepth,s=i%2?1:-1;
      member(at(u0,-s*cableV,z0),at(u1,s*cableV,z1),.24,.2,.8);
    }
    for(const u of points){
      if(nearTower(u)<1.2)continue;
      const z=deckZ(u)-trussTop-trussDepth;
      member(at(u,-cableV,z),at(u,cableV,z),.26,.4,.78);
    }
  }

  // ---- Cables and hangers ----
  function cables(){
    for(const side of [-1,1]){
      const v=side*cableV,tone=p=>steel(p,.9);
      // From inside one anchorage house over both saddles into the other.
      for(let u=anchorU-1.5;u<L-anchorU+1.5;u+=1){
        const a=at(u,v,cableHeight(u)),b=at(u+1,v,cableHeight(u+1));
        line(a,b,.17,tone(a),structure);
      }
      for(const u of hangerStations){
        const zc=cableHeight(u),z0=deckZ(u)+.16;
        // The cable band, the two ropes and their sockets on the deck.
        line(at(u-.3,v,cableHeight(u-.3)),at(u+.3,v,cableHeight(u+.3)),.235,steel(at(u,v,zc),.7));
        for(const du of [-.16,.16]){
          const x=u+du;
          upright(x,v,z0,zc-.2,.035,.035,p=>steel(p,.8));
          line(at(u+du,v,z0-.05),at(u+du,v,z0+.5),.07,darkSteel);
        }
        // A lamp of the cable's chain of lights on every band.
        land.box(at(u,v,zc+.3),[.075,.075,.075],heading,rgb('fff0cf'),{layer:landmarkLayer,material:M.streetlampBulb});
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
      block(ua,ub,lo,hi,foot,rearTop,tone(rearTop));
      block(uc,ud,lo,hi,foot,frontTop,tone(frontTop));
      // Copings, and pilasters on the outer wall.
      for(const [a,b,z] of [[ua,ub,rearTop],[uc,ud,frontTop]])block(a-.15,b+.15,lo-.15,hi+.15,z-.38,z,p=>concreteAt(p,z,1.1));
      for(let u=rear+1.4;u<front;u+=2.6){
        const top=u>step?frontTop:rearTop,uu=U_(u);
        block(uu-.32,uu+.32,v1-(side>0?0:.14),v1+(side>0?.14:0),foot,top-.5,p=>concreteAt(p,top,1.06));
      }
      // The dark opening in the front through which the cable enters.
      const zc=cableHeight(anchorU),mouth=at(U_(front)+dir*.03,side*cableV,zc);
      plate(mouth,U.map(c=>c*dir),.62,.78,rgb('17140f'));
      for(const s of [-1,1])plate(at(U_(front)+dir*.06,side*cableV+s*.7,zc),U.map(c=>c*dir),.09,.9,concreteAt(mouth,frontTop,1.12));
      plate(at(U_(front)+dir*.06,side*cableV,zc+.86),U.map(c=>c*dir),.8,.09,concreteAt(mouth,frontTop,1.12));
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
        const pa=at(U_(ua),side*wa,0),pb=at(U_(ub),side*wb,0);
        land.boxWall(pa,pb,foot,top,.45,tone(top)(at(U_(um),side*wm,(top+foot)/2)));
        for(let t=.15;t<1;t+=.35)works.solid(pa[0]+(pb[0]-pa[0])*t,pa[1]+(pb[1]-pa[1])*t,.8,foot,top);
      }
    }
    // The abutment under the road between the houses, with the shelf the truss rests on.
    const uf=U_(front-.35),ground=Math.min(groundAt(U_(front+.6),-inner),groundAt(U_(front+.6),0),groundAt(U_(front+.6),inner))-.8;
    const zs=deckZ(anchorU)-trussTop-trussDepth-.53;
    const P=at(uf,-inner,0),Q=at(uf,inner,0);
    land.boxWall(P,Q,ground,deckZ(anchorU)-.25,1.6,tone(deckZ(anchorU))(at(uf,0,zs)),structure);
    block(Math.min(uf,uf+dir*1.3),Math.max(uf,uf+dir*1.3),-inner,inner,zs-.9,zs,p=>concreteAt(p,zs,1.04));
    for(const v of [-cableV,cableV])block(U_(front+.35)-.4,U_(front+.35)+.4,v-.45,v+.45,zs,zs+.3,p=>steel(p,.6));
    for(let v=-inner+.6;v<inner;v+=1.2)works.solid(...at(uf,v,0).slice(0,2),.75,Math.min(ground,zs-.9),deckZ(anchorU)-1.2);
  }

  // ---- Lamps along the roadway ----
  function lamps(){
    const iron=steel(at(L/2,0,20),.62);
    for(const side of [-1,1])for(let u=(side>0?25:37.5);u<L-20;u+=25){
      if(nearTower(u)<6)continue;
      const z=deckZ(u)+.2,v=side*5.78,head=at(u,side*4.25,z+7.25);
      line(at(u,v,z-.1),at(u,v,z+6.6),.07,iron);
      line(at(u,v,z+.05),at(u,v,z+.9),.12,iron);
      // The swan neck and the lantern.
      for(let i=0;i<5;i++){
        const a=i/5*1.25,b=(i+1)/5*1.25,p=t=>at(u,v-side*1.53*(1-Math.cos(t))/(1-Math.cos(1.25)),z+6.6+.68*Math.sin(t)/Math.sin(1.25));
        line(p(a),p(b),.05,iron);
      }
      land.box([head[0],head[1],head[2]+.1],[.3,.2,.1],heading,shade(iron,.9));
      land.box([head[0],head[1],head[2]-.03],[.16,.12,.05],heading,rgb('fff0cf'),{layer:landmarkLayer,material:M.streetlampBulb});
      land.add(head[0],head[1],head[2]-.3,1.5,1.5,.85,rgb('ffdeb3'),0,.15,8,0,0,M.streetlampGlow);
      // Its pool of light on the road at night.
      const pool=at(u,side*2.6,deckZ(u)+.1);
      land.add(...pool,4.2,4.2,.04,rgb('ffb869'),0,.17,8,0,0,M.streetlampGlow);
      works.lamp?.(head[0],head[1],head[2],1);
    }
  }

  for(const uT of [towerN,towerS]){if(due())yield;tower(uT);pierBlock(uT)}
  deck();truss();cables();
  anchorage(0);anchorage(1);
  lamps();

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
    ms:performance.now()-began};
}
// The number meteor.js knows the bridge's boxes by: boxes with the same sixth entry fall together.
export const bridgeGroup=1;
