// A demonstration of the box primitive (cloud.js box; README "Quader"), built only on
// request (?boxdemo in the address): on the apron of Puerto del Faro, gear of the quay as
// it is built today from hard-edged plates, and beside each piece the same thing from
// boxes; further on a small house of boxes, for the light, snow and what a meteor makes
// of it. demoCounts tells how many splats each took.
import {rgb,shade} from './cloud.js';
import {quayLevel as Q} from './harbour.js';

export const boxDemoOn=()=>typeof location!=='undefined'&&new URLSearchParams(location.search).has('boxdemo');
// ?boxdemo=plates or =boxes builds only one kind of the gear, both at the same places, and
// =none neither: the same picture then differs only by the primitive (for counting fragments).
const only=()=>typeof location!=='undefined'?new URLSearchParams(location.search).get('boxdemo'):null;
// Where it stands: the origin, the direction of its row (u) and to the left of it (v).
const origin=[669.5,-12],heading=Math.atan2(.936,.353);
const U=[Math.cos(heading),Math.sin(heading)],V=[-U[1],U[0]];
// house: the house on the quay; field: a second one on the land behind the harbour, where meteors may fall.
export const boxDemoPlace={origin,heading,at:(u,v=0)=>[origin[0]+U[0]*u+V[0]*v,origin[1]+U[1]*u+V[1]*v],level:Q,house:[24,1],field:[0,60]};
export const demoCounts={};

export function addBoxDemo(land,{trays,pallets,bench,rand,pick,obstacle,tones,ground}){
  const at=boxDemoPlace.at,near={layer:12};
  const tally=(name,build)=>{const from=land.count;build();demoCounts[name]=land.count-from};
  // A fish box as harbour-quay.js builds it from ten plates: here its body, its rim and
  // the two hand holes; the open one on top has four walls, a floor and the rim.
  function tray(x,y,z,a,c,open,fill){
    const ca=Math.cos(a),sa=Math.sin(a),hl=.4,hw=.225,h=.2,tone=shade(c,rand(.9,1.06));
    const put=(u,v,w,half,colour)=>land.box([x+ca*u-sa*v,y+sa*u+ca*v,z+w],half,a,colour,near);
    if(!open){
      put(0,0,h/2,[hl,hw,h/2-.004],tone);
      put(0,0,h-.02,[hl+.008,hw+.008,.02],shade(c,1.12));
    }else{
      for(const side of [-1,1]){
        put(0,side*(hw-.006),h/2,[hl,.006,h/2-.004],tone);
        put(side*(hl-.006),0,h/2,[.006,hw-.012,h/2-.004],tone);
        put(0,side*(hw-.001),h-.02,[hl+.008,.009,.02],shade(c,1.12));
        put(side*(hl-.001),0,h-.02,[.009,hw-.01,.02],shade(c,1.12));
      }
      put(0,0,fill?h-.06:.02,[hl-.012,hw-.012,.012],fill?shade(rgb('dfe6e8'),rand(.9,1.02)):shade(c,.5));
      if(fill)for(let k=0;k<5;k++){
        const u=rand(-.25,.25);
        land.box([x+ca*u,y+sa*u,z+h-.042],[.13,.035,.008],a+rand(-.5,.5),shade(rgb('8fa0a8'),rand(.8,1.2)),near);
      }
    }
    for(const side of [-1,1])put(side*(hl+.005),0,h-.075,[.004,.07,.022],shade(c,.3));
  }
  function trayStack(x,y,a,n,tone){
    for(let k=0;k<n;k++){
      const askew=rand(0,1)<.3?rand(-.2,.2):rand(-.03,.03);
      tray(x+rand(-.02,.02),y+rand(-.02,.02),Q+k*.2,a+askew,rand(0,1)<.75?tone:pick(tones),k===n-1,k===n-1);
    }
    obstacle(x,y,.42,Q+n*.2,Q);
  }
  // A pallet: three bearers and five boards, a box each (seventeen plates today).
  function palletStack(x,y,a,n){
    const wood=rgb('9a8663');
    for(let k=0;k<n;k++){
      const z=Q+k*.145,t=a+rand(-.06,.06),ct=Math.cos(t),st=Math.sin(t);
      for(const v of [-.34,0,.34])land.box([x-st*v,y+ct*v,z+.05],[.6,.05,.05],t,shade(wood,rand(.75,1)),near);
      for(const u of [-.5,-.25,0,.25,.5])land.box([x+ct*u,y+st*u,z+.1125],[.05,.4,.0125],t,shade(wood,rand(.8,1.1)),near);
    }
    obstacle(x,y,.6,Q+n*.145,Q);
  }
  // A bench: two blocks of stone (a box each instead of five plates), slats and a back.
  function benchOf(x,y,dx,dy){
    const tx=-dy,ty=dx,wood=rgb('6f5a44'),a=Math.atan2(ty,tx),stone=rgb('8a877f'),iron=rgb('2e3031');
    for(const side of [-.75,.75])land.boxUpright(x+tx*side,y+ty*side,Q,Q+.4,a,.13,.22,shade(stone,rand(1,1.15)),near);
    for(const k of [-1,0,1])land.box([x+dx*k*.13,y+dy*k*.13,Q+.425],[1,.055,.02],a,shade(wood,rand(.9,1.12)),near);
    for(const zz of [.66,.84])land.box([x-dx*.25,y-dy*.25,Q+zz],[1,.015,.06],a,shade(wood,rand(.9,1.12)),near);
    for(const side of [-.75,.75])land.boxBeam([x+tx*side-dx*.22,y+ty*side-dy*.22,Q+.4],[x+tx*side-dx*.28,y+ty*side-dy*.28,Q+.92],.04,.03,iron,near);
  }
  const blue=tones[0],kind=only(),plates=kind!=='boxes'&&kind!=='none',boxes=kind!=='plates'&&kind!=='none',beside=plates&&boxes;
  if(plates){
    tally('traysPlates',()=>{const [x,y]=at(0);trays(x,y,heading+.1,5,blue)});
    tally('palletsPlates',()=>{const [x,y]=at(3.6);pallets(x,y,heading+.25,3)});
    tally('benchPlates',()=>{const [x,y]=at(8.4);bench(x,y,-V[0],-V[1])});
  }
  if(boxes){
    tally('traysBoxes',()=>{const [x,y]=at(beside?1.5:0);trayStack(x,y,heading+.1,5,blue)});
    tally('palletsBoxes',()=>{const [x,y]=at(beside?5.6:3.6);palletStack(x,y,heading+.25,3)});
    tally('benchBoxes',()=>{const [x,y]=at(beside?11.2:8.4);benchOf(x,y,-V[0],-V[1])});
  }
  tally('house',()=>addBoxHouse(land,at(...boxDemoPlace.house),heading,rand));
  {
    // On the slope the house stands on a base of stone, level with the highest ground under it.
    const [x,y]=at(...boxDemoPlace.field),corners=[[-3.2,-2.5],[3.2,-2.5],[-3.2,2.5],[3.2,2.5]].map(([u,v])=>ground(x+U[0]*u+V[0]*v,y+U[1]*u+V[1]*v));
    const level=Math.max(...corners)+.05,low=Math.min(...corners)-.3;
    boxDemoPlace.fieldLevel=level;
    land.boxUpright(x,y,low,level,heading,3.3,2.6,shade(rgb('7d7a72'),.9));
    tally('fieldHouse',()=>addBoxHouse(land,[x,y],heading,rand,level));
  }
  {const [x,y]=at(...boxDemoPlace.house);for(const [u,v] of [[-3,-2.3],[3,-2.3],[-3,2.3],[3,2.3],[0,-2.3],[0,2.3]])obstacle(x+U[0]*u+V[0]*v,y+U[1]*u+V[1]*v,1.6,Q+4.2,Q)}
}

// A small plastered house, 6 by 4.6 m, entirely of boxes: a stone plinth (it stays when
// the house falls), walls pieced round a door and three windows, a tiled roof of two
// slabs with stepped gables, a chimney, frames, sills, shutters and a step.
export function addBoxHouse(land,[x,y],a,rand,level=Q){
  const ca=Math.cos(a),sa=Math.sin(a),hl=3,hw=2.3,thick=.24,eave=2.7,rise=1.5;
  const plaster=rgb('d8c7a6'),stone=rgb('8a877f'),tile=rgb('a25a3d'),wood=rgb('4b3a2b'),green=rgb('3d5a4c'),pane=rgb('1c2a33'),white=rgb('d9d5c8');
  const P=(u,v,z=0)=>[x+ca*u-sa*v,y+sa*u+ca*v,level+z];
  const vary=(c,s=.04)=>shade(c,rand(1-s,1+s));
  // A box in the house's frame: middle (u,v,z), half sizes along u, v and up.
  const put=(u,v,z,half,c,turn=0,o)=>land.box(P(u,v,z),half,a+turn,c,o);
  // A wall along u (at v) or along v (at u), pieced round its openings [from,to,sill,head].
  function wall(along,offset,half,openings){
    const piece=(c0,c1,z0,z1)=>{
      if(c1-c0<.01||z1-z0<.01)return;
      const mid=(c0+c1)/2,len=(c1-c0)/2;
      // The pieces of one wall have one colour: the joints between them must not show.
      if(along==='u')put(mid,offset,(z0+z1)/2,[len,thick/2,(z1-z0)/2],plaster);
      else put(offset,mid,(z0+z1)/2,[thick/2,len,(z1-z0)/2],plaster);
    };
    let from=-half;
    for(const [c0,c1,sill,head] of openings){
      piece(from,c0,.3,eave);piece(c0,c1,.3,sill);piece(c0,c1,head,eave);from=c1;
    }
    piece(from,half,.3,eave);
  }
  // The plinth: one course of stone, its middle lower than 0.3 m.
  for(const [u,v,lu,lv] of [[0,-hw,hl+.04,thick/2+.04],[0,hw,hl+.04,thick/2+.04],[-hl,0,thick/2+.04,hw-thick/2],[hl,0,thick/2+.04,hw-thick/2]])
    put(u,v,.15,[lu,lv,.15],vary(stone,.06));
  put(0,0,.04,[hl-thick/2,hw-thick/2,.04],shade(stone,.6));
  const door=[-1.9,-.9,.3,2.35],window=[.5,1.7,1.1,2.2];
  wall('u',-hw,hl+thick/2,[door,window]);
  wall('u',hw,hl+thick/2,[[-1.6,-.4,1.1,2.2],[.6,1.8,1.1,2.2]]);
  wall('v',-hl,hw-thick/2,[]);
  wall('v',hl,hw-thick/2,[[-.6,.6,1.1,2.2]]);
  // The door with its step, frame and lintel; windows with frames, a cross, sills and shutters.
  put(-1.4,-hw+.04,1.325,[.5,.03,1.025],vary(green,.06));
  put(-1.4,-hw-.3,.1,[.7,.3,.1],vary(stone,.06));
  put(-1.4,-hw-.02,2.43,[.66,thick/2+.03,.09],vary(stone,.05));
  for(const k of [-1,1])put(-1.4+.24*k,-hw+.005,1.3,[.02,.012,.9],shade(green,.7));
  function windowAt(along,c,offset,face){
    const q=(dc,dn,z,half,col)=>along==='u'?put(c+dc,offset+face*dn,z,half,col):put(offset+face*dn,c+dc,z,[half[1],half[0],half[2]],col);
    q(0,-.06,1.65,[.6,.02,.55],pane);
    for(const side of [-1,1]){
      q(side*.57,-.02,1.65,[.04,.05,.55],white);
      q(side*.86,.14,1.65,[.25,.02,.55],vary(green,.08));
    }
    for(const z of [1.14,2.16])q(0,-.02,z,[.6,.05,.04],white);
    q(0,-.03,1.65,[.02,.03,.55],white);q(0,-.03,1.65,[.6,.03,.02],white);
    q(0,.1,1.06,[.7,.1,.04],vary(stone,.05));
  }
  windowAt('u',1.1,-hw,-1);windowAt('u',-1,hw,1);windowAt('u',1.2,hw,1);windowAt('v',0,hl,1);
  // The roof: two slabs from the eaves to the ridge, a ridge beam, stepped gables under them.
  const slope=Math.hypot(hw+.35,rise),tilt=Math.atan2(rise,hw+.35);
  for(const side of [-1,1]){
    const mid=P(0,side*(hw+.35)/2,eave+rise/2+.02);
    const down=[-sa*side*Math.cos(tilt),ca*side*Math.cos(tilt),-Math.sin(tilt)],normal=[-sa*side*Math.sin(tilt),ca*side*Math.sin(tilt),Math.cos(tilt)];
    land.box(mid,[hl+.3,slope/2+.02,.06],{x:[ca,sa,0],z:normal},vary(tile));
    // Rows of tiles show as thin battens across the slab.
    for(let k=1;k<6;k++){
      const t=(k/6-.5)*slope;
      land.box(mid.map((c,i)=>c+down[i]*t+normal[i]*.07),[hl+.3,.03,.012],{x:[ca,sa,0],z:normal},shade(tile,.78+.06*(k%2)),{layer:12});
    }
  }
  put(0,0,eave+rise+.05,[hl+.32,.09,.07],shade(tile,.85));
  for(const end of [-1,1])for(let k=0;k<4;k++){
    const top=eave+rise*(k+1)/4.4,reach=(hw-thick/2)*(1-(k+.5)/4.2);
    put(end*hl,0,eave+rise*k/4.4+(top-eave-rise*k/4.4)/2,[thick/2,reach,(top-eave-rise*k/4.4)/2],plaster);
  }
  put(1.6,.55,eave+rise+.25,[.26,.26,.75],vary(plaster,.05));
  put(1.6,.55,eave+rise+1.04,[.31,.31,.05],vary(stone,.05));
  // A rain pipe at the corner and the beam ends under the eaves.
  land.boxBeam(P(hl+.06,-hw-.06,.3),P(hl+.06,-hw-.06,eave),.07,.07,rgb('5a5d5f'),{layer:12});
  for(let k=-4;k<=4;k++)for(const side of [-1,1])put(k*.68,side*(hw+.2),eave-.06,[.05,.16,.06],vary(wood,.1),0,{layer:12});
}
