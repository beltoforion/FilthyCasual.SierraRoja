// Puerto Sol beyond its old town: office towers in the east, between the
// old town and the coast, an industrial quarter on the south-western edge
// towards the farmland, and a water tower at the western entrance.
//
// Everything built here is made of boxes (cloud.js box; README "Quader"):
// walls are facade templates (town-templates.js), placed storey by storey;
// corners, parapets, roofs, gables, the chimney and the water tower are boxes
// in the land, none longer than 10 m (light, haze and wetness are taken once
// per box). Only lights stay soft. The yard of the industrial quarter with its
// vehicles is built in industry-yard.js. Every building is a set of contact
// points for the car and a rain shelter.
import {random,rgb,shade,TAU} from './cloud.js';
import {M} from './materials.js';
import {addTownTemplates,officeStorey,hallStorey,stones,frustum} from './town-templates.js';
import {addIndustryYard} from './industry-yard.js';
import {due} from './engine/steps.js';

// Street blocks [i,j] of the old grid that the new quarters take over.
export const takenBlocks=[[3,0],[3,1],[3,2],[3,3],[0,0]];
export const blockTaken=(i,j)=>takenBlocks.some(([a,b])=>a===i&&b===j);

export const waterTower={x:303,y:-66,legs:6.2,top:35.6};
// Ground the new quarters pave outside the street grid; nothing grows there.
export const industrialGround={x0:298,x1:411,y0:-201,y1:-101};
const eastTowers=[
  {x:553,y:-46,w:22,d:22,floors:18,skin:'curtain',tint:1},
  {x:556,y:44,w:30,d:18,floors:10,skin:'ribbon',stone:'concrete'},
  {x:550,y:94,w:18,d:18,floors:9,skin:'curtain',tint:3},
  {x:553,y:-98,w:18,d:22,floors:8,skin:'grid',stone:'granite'}
];
const plazaMargin=6;
const inside=(x,y,x0,y0,x1,y1)=>Math.min(x-x0,x1-x,y-y0,y1-y);
// 1 on the new paving, fading to 0 within two metres outside it: no grass grows there.
export function townscapePaving(x,y){
  const g=industrialGround;
  let d=inside(x,y,g.x0,g.y0,g.x1,g.y1);
  for(const t of eastTowers)d=Math.max(d,inside(x,y,t.x-t.w/2-plazaMargin,t.y-t.d/2-plazaMargin,t.x+t.w/2+plazaMargin,t.y+t.d/2+plazaMargin));
  const s=Math.min(1,Math.max(0,(d+2)/2.5));
  return s*s*(3-2*s);
}
// The industrial quarter is swept: no gravel lies on its concrete and tar (ground-cover.js).
export function sweptPaving(x,y){
  const g=industrialGround;
  return x>g.x0&&x<g.x1&&y>g.y0&&y<g.y1;
}
export function townscapeAt(x,y){
  const g=industrialGround;
  if(x>g.x0&&x<g.x1&&y>g.y0&&y<g.y1)return true;
  if(Math.hypot(x-waterTower.x,y-waterTower.y)<waterTower.legs+2)return true;
  return eastTowers.some(t=>Math.abs(x-t.x)<t.w/2+plazaMargin&&Math.abs(y-t.y)<t.d/2+plazaMargin);
}

const steel=rgb('3b3d3b'),concrete=rgb('a7a198'),paving=rgb('aaa49a');
const brickRed=rgb('9c4e37'),roofSheet=rgb('9fa19c'),bitumen=rgb('5d5b58');
const sub=(a,b)=>a.map((v,i)=>v-b[i]),unit=v=>{const l=Math.hypot(...v)||1;return v.map(c=>c/l)};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];

export function* addTownscape(cloud,route,height,facades,obstacle){
  const kit=addTownTemplates(facades.models),inst=facades.instances,rand=random(80431);
  const record=route.townscape={buildings:[],waterTower:null,vehicles:[],contacts:[],stacks:[],ground:industrialGround};
  const lowest=(x,y,w,d)=>Math.min(...[[-1,-1],[-1,1],[1,-1],[1,1],[0,0]].map(([a,b])=>height(x+a*w/2,y+b*d/2)));

  // ---- shared pieces -------------------------------------------------
  const add=(x,y,z,sx,sy,sz,c,angle=0,opacity=.98,layer=8,gx=0,gy=0,material=0)=>
    cloud.add(x,y,z,sx,sy,sz,c,angle,opacity,layer,gx,gy,material);
  // A horizontal surface of soft splats (the paving round the towers); with follow, each
  // splat lies in the slope of the ground beneath it.
  function sheet(x0,y0,x1,y1,z,step,c,{layer=8,thick=.07,tone=()=>1,opacity=.98,follow=false}={}){
    const n=Math.max(1,Math.round((x1-x0)/step)),m=Math.max(1,Math.round((y1-y0)/step));
    let gx=0,gy=0;
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      const x=x0+(i+.5)*(x1-x0)/n,y=y0+(j+.5)*(y1-y0)/m;
      if(follow){gx=(z(x+.5,y)-z(x-.5,y));gy=(z(x,y+.5)-z(x,y-.5))}
      add(x,y,z(x,y),(x1-x0)/n*.62,(y1-y0)/m*.62,thick,shade(c,tone(i,j,x,y)),0,opacity,layer,gx,gy);
    }
  }
  // An upright box over a rectangle, in pieces of at most 10 m (light, haze and wetness are
  // taken once per box; buildings/kit.js slab).
  function block(cx,cy,z0,z1,angle,hl,hw,c,options){
    const n=Math.ceil(2*hl/10),m=Math.ceil(2*hw/10),k=Math.ceil((z1-z0)/10),ca=Math.cos(angle),sa=Math.sin(angle);
    for(let i=0;i<n;i++)for(let j=0;j<m;j++)for(let l=0;l<k;l++){
      const u=-hl+(2*i+1)*hl/n,v=-hw+(2*j+1)*hw/m;
      cloud.boxUpright(cx+ca*u-sa*v,cy+sa*u+ca*v,z0+(z1-z0)*l/k,z0+(z1-z0)*(l+1)/k,angle,hl/n,hw/m,c,options);
    }
  }
  // A member from A to B with a square section w wide, in pieces of at most 10 m.
  function rod(A,B,w,c){
    const n=Math.ceil(Math.hypot(...sub(B,A))/10);
    for(let i=0;i<n;i++){
      const P=A.map((v,k)=>v+(B[k]-v)*i/n),Q=A.map((v,k)=>v+(B[k]-v)*(i+1)/n);
      cloud.boxBeam(P,Q,w,w,c);
    }
  }
  // A plate whose upper face has its middle at P, spans ha along the level direction A and
  // hs along S (which may climb), t thick; in pieces of at most 10 m along A.
  function plate(P,A,S,ha,hs,t,c){
    let N=unit(cross(A,S));
    if(N[2]<0)N=N.map(v=>-v);
    const n=Math.ceil(2*ha/10);
    for(let i=0;i<n;i++){
      const u=-ha+(2*i+1)*ha/n;
      cloud.box([P[0]+A[0]*u-N[0]*t/2,P[1]+A[1]*u-N[1]*t/2,P[2]+A[2]*u-N[2]*t/2],[ha/n,hs,t/2],{x:A,z:N},c);
    }
  }
  // The four sides of a rectangle as walls from z0 to z1: their outer faces `out` beyond the
  // outline, `thick` deep. The sides along x run past the corners; those along y fit between.
  function ring(cx,cy,w,d,z0,z1,out,thick,c){
    for(const s of [-1,1]){
      block(cx,cy+s*(d/2+out-thick/2),z0,z1,0,w/2+out,thick/2,c);
      block(cx+s*(w/2+out-thick/2),cy,z0,z1,Math.PI/2,d/2+out-thick,thick/2,c);
    }
  }
  // A parapet with its coping.
  function parapet(cx,cy,w,d,z,h,c,{out=0,thick=.12,coping=shade(c,1.12)}={}){
    ring(cx,cy,w,d,z,z+h,out,thick,c);
    ring(cx,cy,w,d,z+h,z+h+.08,out+.03,thick+.06,coping);
  }
  function corners(cx,cy,w,d,z0,z1,half,c){
    for(const [a,b] of [[-1,-1],[-1,1],[1,-1],[1,1]])block(cx+a*w/2,cy+b*d/2,z0,z1,0,half,half,c);
  }
  // A gable: the triangle in the plane of a wall over the foot from s0 to s1 along it (O a
  // point of the wall's outline at the height z, T its direction, N its outward normal),
  // rising from nothing at s0 to h over s1; out: its outer face beyond the outline. A box is
  // no triangle: the triangle is an upright box under its high half and two triangles of half
  // the size, and so on; the smallest are boxes turned into the slope, whose rest hides a
  // centimetre (set) behind what lies under them.
  function gable(O,T,N,s0,s1,z,h,out,thick,c,levels=2,set=.01){
    const at=(s,o)=>[O[0]+T[0]*s+N[0]*o,O[1]+T[1]*s+N[1]*o];
    if(levels>0){
      const mid=(s0+s1)/2,[x,y]=at((mid+s1)/2,out-thick/2);
      block(x,y,z,z+h/2,Math.atan2(T[1],T[0]),Math.abs(s1-mid)/2,thick/2,c);
      gable(O,T,N,s0,mid,z,h/2,out,thick,c,levels-1,set);
      gable(O,T,N,mid,s1,z+h/2,h/2,out,thick,c,levels-1,set);
      return;
    }
    const ds=s1-s0,hyp=Math.hypot(ds,h),sign=Math.sign(ds);
    // Along the slope from the low end, and across it towards the right angle under the high end.
    const E=[T[0]*ds/hyp,T[1]*ds/hyp,h/hyp],Q=[T[0]*sign*h/hyp,T[1]*sign*h/hyp,-Math.abs(ds)/hyp];
    const D=Math.abs(ds)*h/hyp+.02,[x,y]=at((s0+s1)/2,out-set-thick/2);
    cloud.box([x+Q[0]*D/2,y+Q[1]*D/2,z+h/2+Q[2]*D/2],[hyp/2,thick/2,D/2],{x:E,z:Q},c);
  }
  // Wall modules round a rectangle: pick(side,bay,level,bays) gives a model or null. The
  // modules are boxes, lit per face: the tint is the building's own, without the light.
  // Sheet metal bays, plain brick and roller doors have no window: no light falls from them at night.
  const blind=new Set([...kit.metal,kit.brick,kit.door,kit.doorOpen]);
  function walls(cx,cy,w,d,z0,from,to,storey,pick,tint=1){
    [[0,-1,w,d],[0,1,w,d],[-1,0,d,w],[1,0,d,w]].forEach(([nx,ny,len,depth],side)=>{
      const tx=-ny,ty=nx,bays=Math.max(1,Math.round(len/3.3)),bay=len/bays;
      for(let k=0;k<bays;k++)for(let level=from;level<to;level++){
        const model=pick(side,k,level,bays);
        if(model==null)continue;
        const u=(k+.5)*bay-len/2;
        inst.push({x:cx+tx*u+nx*depth/2,y:cy+ty*u+ny*depth/2,z:z0+level*storey,c:tx,s:ty,scale:1,
          width:bay/3.3,tint,model,unlit:blind.has(model)});
      }
    });
  }
  function aviationLamp(x,y,z){
    add(x,y,z,.16,.16,.16,rgb('ff3a22'),0,.98,8,0,0,M.aviationLight);
    add(x,y,z,1.1,1.1,1.1,rgb('ff3a22'),0,.30,8,0,0,M.aviationLight);
  }
  function floodlight(x,y,z,h){
    block(x,y,z-.3,z+h,0,.08,.08,steel);
    block(x,y,z+h-.06,z+h+.02,0,.5,.06,steel);
    for(const dx of [-.35,.35]){
      block(x+dx,y,z+h-.1,z+h+.3,0,.2,.1,rgb('5f6466'));
      add(x+dx,y-.12,z+h,.16,.05,.12,rgb('fff0cf'),0,.98,8,0,0,M.streetlampBulb);
    }
    add(x,y,z+h-.3,1.6,1.6,.9,rgb('ffdeb3'),0,.16,8,0,0,M.streetlampGlow);
  }

  // ---- office towers -------------------------------------------------
  // How far the outer face of a skin stands beyond the wall line, and the corners round it.
  const stoneGrid=new Set(Object.values(kit.grid)),stoneRibbon=new Set(Object.values(kit.ribbon));
  const skinFace=model=>stoneGrid.has(model)?.16:stoneRibbon.has(model)?.1:0;
  function storeyModel(skin,tint,stone){
    return skin==='curtain'?kit.curtain[tint]:skin==='ribbon'?kit.ribbon[stone]:kit.grid[stone];
  }
  function tower(t){
    const {x,y,w,d,floors}=t,z0=lowest(x,y,w,d)-.05,look=rand(.95,1.04);
    const body=storeyModel(t.skin,t.tint,t.stone);
    const trim=t.skin==='curtain'?rgb(['b4b9ba','5a4d3f','a0a5a8','8d9693','4a5258'][t.tint]):stones[t.stone];
    // Sections from the ground up: [width, depth, first storey, last storey + 1, model].
    const sections=[];
    if(t.podium){
      const [pw,pd,pf,model]=t.podium;
      sections.push([pw,pd,0,pf,model]);
      sections.push([w,d,pf,floors,body]);
    }else if(t.setback){
      const [at,sw,sd]=t.setback;
      sections.push([w,d,0,at,body],[sw,sd,at,floors,body]);
    }else sections.push([w,d,0,floors,body]);
    for(const [sw,sd,from,to,model] of sections){
      walls(x,y,sw,sd,z0,from,to,officeStorey,(side,k,level)=>level===0?kit.curtain[2]:model,look);
      const top=z0+to*officeStorey,face=skinFace(model),h=face>0?.9:1.4;
      corners(x,y,sw,sd,z0+from*officeStorey,top+h,Math.max(.17,face+.07),trim);
      block(x,y,top-.1,top+.05,0,sw/2-.15,sd/2-.15,rgb('8f8b84'));
      parapet(x,y,sw,sd,top,h,trim,{out:face});
    }
    const [tw,td,,last]=sections.at(-1),top=z0+last*officeStorey;
    // The plant room: a box with louvre bands, its roof slab, three units on the roof, the mast.
    const pw=tw*.46,pd=td*.42,px=x-tw*.12,py=y+td*.1,plant=rgb('9a9b97');
    block(px,py,top,top+3.4,0,pw/2,pd/2,plant);
    for(let z=top+.45;z<top+3.2;z+=.62)block(px,py,z,z+.22,0,pw/2+.03,pd/2+.03,shade(plant,.82));
    block(px,py,top+3.4,top+3.5,0,pw/2+.05,pd/2+.05,rgb('7e7c78'));
    for(let k=0;k<3;k++)block(x+tw*.24,y-td*.22+k*1.4,top+.3,top+1.5,0,.55,.55,rgb('b7b9b6'));
    const mast=[x+tw*.18,y+td*.2];
    block(...mast,top,top+t.mast,0,.11,.11,rgb('d8d8d4'));
    for(let z=top+2;z<top+t.mast;z+=2.4)block(...mast,z-.05,z+.05,0,.18,.18,rgb('c73b2c'));
    aviationLamp(...mast,top+t.mast+.2);
    aviationLamp(px-pw/2,py-pd/2,top+3.7);
    // Entrance canopy towards the main street.
    const [cx,cy]=t.entrance,tx=-cy,ty=cx;
    const ex=x+cx*(sections[0][0]/2+1.6),ey=y+cy*(sections[0][1]/2+1.6),canopyZ=z0+3.55;
    block(ex,ey,canopyZ-.08,canopyZ+.08,Math.atan2(ty,tx),4.5,1.3,rgb('d9dad6'));
    for(const u of [-3.6,3.6])block(ex+tx*u+cx*1.2,ey+ty*u+cy*1.2,z0,canopyZ-.08,0,.07,.07,steel);
    solid(x,y,sections[0][0],sections[0][1],top+3.5,'office');
    return top;
  }
  // Contact points along the outline and a roof against rain.
  function solid(cx,cy,w,d,top,kind,group){
    for(const [nx,ny,len,depth] of [[0,-1,w,d],[0,1,w,d],[-1,0,d,w],[1,0,d,w]]){
      const tx=-ny,ty=nx;
      for(let u=-len/2;u<=len/2;u+=.8)obstacle(cx+tx*u+nx*depth/2,cy+ty*u+ny*depth/2,.27,top);
    }
    route.rainShelters.push([cx-w/2-.4,cy-d/2-.4,cx+w/2+.4,cy+d/2+.4,top+1.4,group]);
    record.buildings.push({x0:cx-w/2,y0:cy-d/2,x1:cx+w/2,y1:cy+d/2,top,kind});
  }

  // Business district: the eastern column of old-town blocks and the plots
  // on both sides of the boulevard to the coast.
  const cbd=[
    {x:488,y:-72,w:26,d:18,floors:14,skin:'ribbon',stone:'travertine',setback:[10,20,13],mast:6,entrance:[0,-1]},
    {x:488,y:-24,w:22,d:22,floors:20,skin:'curtain',tint:0,podium:[28,28,3,kit.grid.sandstone],mast:11,entrance:[0,1]},
    {x:488,y:24,w:24,d:24,floors:12,skin:'grid',stone:'sandstone',mast:5,entrance:[0,-1]},
    {x:488,y:72,w:20,d:28,floors:16,skin:'curtain',tint:4,mast:8,entrance:[-1,0]},
    {...eastTowers[0],mast:9,entrance:[0,1],setback:[14,16,16]},
    {...eastTowers[1],mast:5,entrance:[0,-1]},
    {...eastTowers[2],mast:4,entrance:[-1,0]},
    {...eastTowers[3],mast:3,entrance:[0,1]}
  ];
  for(const t of cbd){if(due())yield;tower(t);}
  // Paved plazas round the towers beyond the street grid.
  for(const t of eastTowers){if(due())yield;
    const w=t.w/2+plazaMargin,d=t.d/2+plazaMargin;
    sheet(t.x-w,t.y-d,t.x+w,t.y+d,(x,y)=>height(x,y)+.095,1.8,paving,
      {layer:5,thick:.032,follow:true,tone:(i,j)=>.96+.05*((i+j)%2)});
  }

  // ---- industrial halls ----------------------------------------------
  // A shallow pitched roof of sheet over a hall, its ridge along x (alongX) or y, with the
  // gables under it in the end walls.
  function pitchedRoof(cx,cy,w,d,eave,alongX,pitch,c,gableColour){
    const span=alongX?d:w,length=alongX?w:d,half=span/2+.35,len=length/2+.35,ridge=eave+half*pitch;
    const A=alongX?[1,0,0]:[0,1,0],B=alongX?[0,1,0]:[1,0,0];
    for(const s of [-1,1]){
      const S=unit([B[0]*s,B[1]*s,-pitch]),m=half/2;
      plate([cx+B[0]*s*m,cy+B[1]*s*m,ridge-m*pitch],A,S,len,Math.hypot(m,m*pitch),.08,shade(c,s>0?.97:1.03));
    }
    block(cx,cy,ridge-.02,ridge+.07,alongX?0:Math.PI/2,len,.22,shade(c,.9));
    // Gables at both ends, each two halves rising to the ridge.
    for(const end of [-1,1]){
      const O=[cx+A[0]*end*length/2,cy+A[1]*end*length/2],N=[A[0]*end,A[1]*end];
      gable(O,[B[0],B[1]],N,-span/2,0,eave,(span/2+.3)*pitch,0,.1,gableColour,2,.01);
      gable(O,[B[0],B[1]],N,span/2,0,eave,(span/2+.3)*pitch,0,.1,gableColour,2,.016);
    }
  }
  function metalsGable(i){return [rgb('a9b2b4'),rgb('7d95a3'),rgb('bcb29a'),rgb('99573f')][i]}

  const millGroup='weaving-shed-conveyor';
  // F1: brick weaving shed with a saw-tooth roof; north lights face the street.
  {
    const cx=338,cy=-124,w=52,d=32,z0=lowest(cx,cy,w,d)-.05,eave=z0+2*hallStorey;
    walls(cx,cy,w,d,z0,0,2,hallStorey,(side,k,level,bays)=>{
      if(level===0&&side===3&&(k===2||k===bays-3))return kit.door;
      if(level===0&&side===1&&k===3)return kit.doorOpen;
      return level===1?kit.brickWindow[(k+side)%3]:kit.brick;
    });
    corners(cx,cy,w,d,z0,eave+.5,.22,shade(brickRed,.94));
    parapet(cx,cy,w,d,eave,.5,brickRed,{out:.1,thick:.24,coping:concrete});
    const teeth=5,span=d/teeth,rise=3.1,base=eave+.5,glazing=rgb('55665f');
    for(let t=0;t<teeth;t++){if(due())yield;
      const y0=cy-d/2+t*span,crest=base+rise;
      // Roof slope rising to the north, then the glazed face back down.
      const S=unit([0,span,rise]),run=span-.12;
      plate([cx,y0+run/2,base+rise*run/span/2],[1,0,0],S,w/2+.05,Math.hypot(run,rise*run/span)/2,.08,roofSheet);
      block(cx,y0+span-.12,base,crest,0,w/2,.03,glazing);
      for(let x=cx-w/2+1.3;x<cx+w/2;x+=2.6){if(due())yield;block(x,y0+span-.08,base,crest,0,.05,.05,steel);}
      block(cx,y0+span-.06,crest-.09,crest+.09,0,w/2,.09,steel);
      // Brick gables follow the teeth, under a concrete coping, with a pier at each crest.
      for(const end of [-1,1]){if(due())yield;
        const O=[cx+end*w/2,cy-d/2],N=[end,0];
        gable(O,[0,1],N,t*span,(t+1)*span,base,rise,.1,.2,brickRed,3);
        block(cx+end*w/2,y0+span,eave,crest+.1,0,.2,.2,shade(brickRed,.94));
        cloud.boxBeam([cx+end*w/2,y0+.1,base+.05+rise*.1/span],[cx+end*w/2,y0+span-.2,base+.05+rise*(span-.2)/span],.3,.14,concrete);
      }
    }
    solid(cx,cy,w,d,eave+rise+.5,'factory',millGroup);
  }
  // F1's boiler-house chimney: a tapering brick shaft with two pale bands, a cap, a concrete
  // foot and a ladder.
  {
    const x=343,y=-149,z0=height(x,y)-.1,h=36,radius=z=>1.75-.75*z/h,pale=rgb('d2cbbd');
    const cuts=[.15,6.5,13,19.5,26,31.4,32.6,34.7,h];
    for(let i=0;i<cuts.length-1;i++){if(due())yield;
      const a=cuts[i],b=cuts[i+1],band=i===5||i===7;
      frustum(cloud,x,y,radius(a),z0+a,radius(b),z0+b,16,.3,band?pale:shade(brickRed,rand(.95,1.04)));
    }
    frustum(cloud,x,y,radius(h)+.1,z0+h-.25,radius(h)+.1,z0+h+.1,16,.4,shade(pale,.9));
    block(x,y,z0+h-.6,z0+h-.1,0,radius(h)-.3,radius(h)-.3,rgb('2d2b29'));
    frustum(cloud,x,y,1.95,z0-.5,1.95,z0+1.2,16,.5,concrete);
    for(let z=1.4;z<h;z+=.42){if(due())yield;
      const r=radius(z)+.15;
      block(x-r,y,z0+z-.015,z0+z+.015,0,.015,.22,steel);
    }
    for(const s of [-1,1]){if(due())yield;rod([x-radius(1.4)-.15,y+s*.24,z0+1.2],[x-radius(h)-.15,y+s*.24,z0+h],.05,steel);}
    obstacle(x,y,2.1,z0+h,z0-.5);
    route.rainShelters.push([x-1.8,y-1.8,x+1.8,y+1.8,z0+h]);
    record.buildings.push({x0:x-1.8,y0:y-1.8,x1:x+1.8,y1:y+1.8,top:z0+h,kind:'chimney'});
  }
  // W1: steel-clad distribution warehouse with loading docks to the yard.
  const docks=[];
  {
    const cx=389,cy=-127,w=30,d=38,dock=1.2,z0=lowest(cx,cy,w,d)-.05,base=z0+dock,eave=base+2*hallStorey;
    ring(cx,cy,w,d,z0-.4,base,.08,.3,concrete);
    walls(cx,cy,w,d,base,0,2,hallStorey,(side,k,level)=>{
      if(level===0&&side===0&&k%2===1)return k===3?kit.doorOpen:kit.door;
      if(level===0&&side===2&&k===5)return kit.door;
      return kit.metal[1];
    });
    corners(cx,cy,w,d,base,eave,.1,shade(metalsGable(1),.85));
    pitchedRoof(cx,cy,w,d,eave,false,.1,roofSheet,metalsGable(1));
    for(const side of [-1,1]){if(due())yield;block(cx,cy+side*(d/2+.15),eave-.14,eave+.04,0,w/2,.09,rgb('8e9496'));}
    // Dock levellers; the apron, its bays and the trailer at the open dock are
    // the yard's (industry-yard.js).
    for(let k=1;k<9;k+=2){if(due())yield;
      const x=cx-w/2+(k+.5)*w/9;
      docks.push(x);
      if(k!==3)block(x,cy-d/2-.75,base-.1,base-.02,0,1.3,.75,rgb('6b6d6a'));
    }
    solid(cx,cy,w,d,eave+1.6,'warehouse');
  }
  // W2: a beige workshop hall south of the silos, its doors towards the yard.
  {
    const cx=323,cy=-184,w=34,d=26,z0=lowest(cx,cy,w,d)-.05,eave=z0+2*hallStorey;
    ring(cx,cy,w,d,z0-.4,z0+.35,.08,.3,concrete);
    walls(cx,cy,w,d,z0+.35,0,2,hallStorey,(side,k,level)=>{
      if(level===0&&side===3&&(k===2||k===5))return k===2?kit.doorOpen:kit.door;
      // (No door in the north wall: the ground there lies 60 cm above the floor.)
      return kit.metal[2];
    });
    corners(cx,cy,w,d,z0+.35,eave+.35,.1,shade(metalsGable(2),.85));
    pitchedRoof(cx,cy,w,d,eave+.35,true,.14,rgb('8c4f3d'),metalsGable(2));
    solid(cx,cy,w,d,eave+2.5,'workshop');
  }
  // W3: a brick and steel depot that replaces one old-town block.
  {
    const cx=344,cy=-72,w=28,d=26,z0=lowest(cx,cy,w,d)-.05,eave=z0+2*hallStorey;
    walls(cx,cy,w,d,z0,0,2,hallStorey,(side,k,level)=>{
      if(level===0&&((side===1&&(k===2||k===6))||(side===2&&k===4)))return side===2?kit.doorOpen:kit.door;
      return level===0?kit.brick:kit.metal[0];
    });
    corners(cx,cy,w,d,z0,z0+hallStorey,.22,shade(brickRed,.94));
    corners(cx,cy,w,d,z0+hallStorey,eave+.6,.1,shade(metalsGable(0),.85));
    parapet(cx,cy,w,d,eave,.6,metalsGable(0),{out:.04,thick:.2});
    block(cx,cy,eave-.1,eave+.05,0,w/2-.1,d/2-.1,bitumen);
    // Roof lights and vents.
    for(let i=0;i<4;i++){if(due())yield;for(const v of [-6,0,6]){if(due())yield;
      const x=cx-9+i*6,y=cy+v;
      block(x,y,eave+.05,eave+.3,0,1.25,1.7,rgb('8d908e'));
      for(const s of [-1,1]){if(due())yield;plate([x+s*.55,y,eave+.57],[0,1,0],unit([s,0,-.5]),1.6,.62,.06,s>0?rgb('7b8c8f'):rgb('8fa3a6'));}
    }}
    for(const [u,v] of [[-11,-9],[9,8],[2,-10]]){if(due())yield;
      block(cx+u,cy+v,eave+.05,eave+1.5,0,.3,.3,rgb('b0b3b1'));
      block(cx+u,cy+v,eave+1.5,eave+1.6,0,.48,.48,rgb('8d908e'));
    }
    solid(cx,cy,w,d,eave+1.6,'depot');
  }
  // Grain silos beside the weaving shed.
  for(const [x,y] of [[318,-153],[326.5,-153],[318,-161.5],[326.5,-161.5]]){if(due())yield;
    // The ground falls to the south: the silo stands on the lowest point under its ring.
    let z=Infinity;
    for(let a=0;a<TAU;a+=TAU/12){if(due())yield;z=Math.min(z,height(x+3.1*Math.cos(a),y+3.1*Math.sin(a))-.04);}
    inst.push({x,y,z,c:1,s:0,scale:1,width:1,tint:rand(.95,1.03),model:kit.silo,centre:8.8,reach:11,unlit:true});
    for(let a=0;a<TAU;a+=.25){if(due())yield;obstacle(x+3.2*Math.cos(a),y+3.2*Math.sin(a),.3,z+17.4,z);}
    route.rainShelters.push([x-3.3,y-3.3,x+3.3,y+3.3,z+17.4,y===-153?millGroup:undefined]);
    record.buildings.push({x0:x-3.2,y0:y-3.2,x1:x+3.2,y1:y+3.2,top:z+17.4,kind:'silo'});
  }
  // A conveyor bridge from the silo tops to the shed roof: two trusses, the deck and its roof.
  {
    const a=[322.2,-149.5,height(322,-150)+17.2],b=[322.2,-139,height(322,-139)+8.6];
    // A single structural footprint connects the trusses to both supports.
    // Collapse, saved damage and reconstruction all use this group.
    route.rainShelters.push([a[0]-.85,a[1],b[0]+.85,b[1],a[2]+1.72,millGroup]);
    for(const s of [-.7,.7]){if(due())yield;for(const lift of [0,1.6]){if(due())yield;rod([a[0]+s,a[1],a[2]+lift],[b[0]+s,b[1],b[2]+lift],.14,steel);}}
    for(let t=0;t<=1;t+=.1){if(due())yield;
      const p=a.map((v,k)=>v+(b[k]-v)*t);
      for(const s of [-.7,.7]){if(due())yield;rod([p[0]+s,p[1],p[2]],[p[0]+s,p[1],p[2]+1.6],.1,steel);}
    }
    cloud.boxBeam([a[0],a[1],a[2]+1.68],[b[0],b[1],b[2]+1.68],1.6,.08,rgb('8f9496'));
    cloud.boxBeam([a[0],a[1],a[2]-.06],[b[0],b[1],b[2]-.06],1.6,.08,rgb('6e7274'));
  }

  // ---- the yard: containers and lights; the rest in industry-yard.js ----
  {
    // Containers: [x, y, along x?, colours of the stack from the bottom].
    const stacks=[[355,-195.6,1,[1,0]],[362,-195.6,1,[3,2,0]],[369,-195.6,1,[4]],[376,-195.6,1,[0,1]],[383,-195.6,1,[2,2]],
      [355,-193.1,1,[0]],[362,-193.1,1,[1,4]],[376,-193.1,1,[3]],[352,-166,0,[2,0,3]],[352,-173,0,[4,1]],[352,-180,0,[0]],
      [397,-195.6,1,[1]],[401.5,-186,0,[3,0]]];
    for(const [x,y,along,stack] of stacks){if(due())yield;
      // A container stands level; on the falling ground it rests on the highest
      // point under its corners, and sleepers carry the other end (industry-yard.js).
      const lx=along?3.03:1.22,ly=along?1.22:3.03;
      const z=Math.max(...[[-1,-1],[-1,1],[1,-1],[1,1]].map(([a,b])=>height(x+a*lx,y+b*ly)))+.02;
      stack.forEach((col,level)=>inst.push({x,y,z:z+level*2.6,c:along?1:0,s:along?0:1,scale:1,width:1,
        tint:rand(.9,1.04),model:kit.container[col],centre:1.3,reach:4.2,unlit:true}));
      record.stacks.push({x,y,z,along:!!along});
      for(let u=-lx;u<=lx;u+=.8){if(due())yield;obstacle(x+u,y-ly,.25,z+2.6*stack.length,z);obstacle(x+u,y+ly,.25,z+2.6*stack.length,z)}
      for(let v=-ly;v<=ly;v+=.8){if(due())yield;obstacle(x-lx,y+v,.25,z+2.6*stack.length,z);obstacle(x+lx,y+v,.25,z+2.6*stack.length,z)}
      route.rainShelters.push([x-lx,y-ly,x+lx,y+ly,z+2.6*stack.length]);
    }
    yield* addIndustryYard({cloud,route,height,facades,obstacle,record,docks});
    floodlight(358,-152,height(358,-152),9);
    floodlight(404,-197,height(404,-197),9);
    floodlight(370,-176,height(370,-176),9);
    obstacle(370,-176,.25,height(370,-176)+9);
  }

  // ---- water tower ----------------------------------------------------
  {
    const {x,y}=waterTower,z0=height(x,y)-.1,legTop=23.5,tank=5.6,tankH=7.2,paint=rgb('d8dcd2'),legs=6;
    const legAt=(i,z)=>{
      const a=TAU*(i+.5)/legs,r=waterTower.legs-(waterTower.legs-4.3)*z/legTop;
      return [x+r*Math.cos(a),y+r*Math.sin(a),z0+z];
    };
    const rings=[0,7.5,15.5,legTop];
    for(let i=0;i<legs;i++){if(due())yield;
      for(let k=0;k<3;k++){if(due())yield;cloud.boxBeam(legAt(i,rings[k]),legAt(i,rings[k+1]),.4,.4,rgb('a9aea5'));}
      const [fx,fy]=legAt(i,0);
      block(fx,fy,z0-.3,z0+.65,TAU*(i+.5)/legs,.55,.55,concrete);
      obstacle(fx,fy,.5,z0+legTop,z0-.3);
    }
    // Ring girders and crossed tension rods between the legs.
    for(const z of rings.slice(1)){if(due())yield;for(let i=0;i<legs;i++){if(due())yield;cloud.boxBeam(legAt(i,z),legAt(i+1,z),.2,.2,rgb('9ea39b'));}}
    for(let k=0;k<3;k++){if(due())yield;for(let i=0;i<legs;i++){if(due())yield;
      rod(legAt(i,rings[k]),legAt(i+1,rings[k+1]),.07,rgb('6f736d'));
      rod(legAt(i+1,rings[k]),legAt(i,rings[k+1]),.07,rgb('6f736d'));
    }}
    // The riser: two square pipes turned against each other read as one round one.
    for(const turn of [0,Math.PI/4]){if(due())yield;block(x,y,z0,z0+legTop-1.6,turn,.4,.4,rgb('b8bdb4'));}
    // The bowl, the cylinder, the roof cone and a ball finial.
    const bowl=[0,.3,.6,1].map(t=>[tank*Math.sin(.35+1.22*t),legTop-1.6+1.6*t]);
    for(let k=0;k<3;k++){if(due())yield;frustum(cloud,x,y,bowl[k][0],z0+bowl[k][1],bowl[k+1][0],z0+bowl[k+1][1],k?24:12,.12,paint);}
    frustum(cloud,x,y,.05,z0+bowl[0][1]+.05,bowl[0][0]+.05,z0+bowl[0][1]+.05,12,.12,paint);
    frustum(cloud,x,y,tank,z0+legTop,tank,z0+legTop+tankH,24,.15,paint);
    const roof=rgb('9fa8a4'),cone=[0,.35,.7,1].map(t=>[(tank+.25)*(1-t)+.2,legTop+tankH+.05+2.3*t]);
    for(let k=0;k<3;k++){if(due())yield;frustum(cloud,x,y,cone[k][0],z0+cone[k][1],cone[k+1][0],z0+cone[k+1][1],[24,16,8][k],.1,roof,{phase:.5*(k%2)});}
    block(x,y,z0+legTop+tankH+2.3,z0+legTop+tankH+2.9,0,.24,.24,roof);
    block(x,y,z0+legTop+tankH+2.9,z0+legTop+tankH+3.05,Math.PI/4,.3,.3,roof);
    aviationLamp(x,y,z0+legTop+tankH+3.4);
    // The balcony round the tank with its railing.
    frustum(cloud,x,y,tank-.1,z0+legTop+.2,tank+1.45,z0+legTop+.2,24,.08,rgb('7d827c'));
    const rail=TAU/24,r=tank+1.38;
    for(let i=0;i<24;i++){if(due())yield;
      const a=i*rail,b=(i+1)*rail,P=[x+r*Math.cos(a),y+r*Math.sin(a)],Q=[x+r*Math.cos(b),y+r*Math.sin(b)];
      cloud.boxBeam([...P,z0+legTop+1.2],[...Q,z0+legTop+1.2],.06,.06,steel);
      cloud.boxBeam([...P,z0+legTop+.65],[...Q,z0+legTop+.65],.04,.04,steel);
      block(...P,z0+legTop+.2,z0+legTop+1.23,a,.03,.03,steel);
    }
    // A ladder up the leg facing the road.
    const l0=legAt(0,0),l1=legAt(0,legTop),along=(t,dy)=>[l0[0]+(l1[0]-l0[0])*t+.35,l0[1]+(l1[1]-l0[1])*t+dy,l0[2]+(l1[2]-l0[2])*t];
    for(const dy of [-.22,.22]){if(due())yield;rod(along(.5/legTop,dy),along(1,dy),.05,steel);}
    for(let z=.5;z<legTop;z+=.4){if(due())yield;const [px,py,pz]=along(z/legTop,0);block(px,py,pz-.015,pz+.015,0,.015,.22,steel)}
    // The town's name in large letters towards the farmland road: each run of dots in a row
    // of a letter is one plate, thick enough to stand proud of the tank's flat staves.
    const glyphs={S:'111100111001111',O:'111101101101111',L:'100100100100111'};
    const word='SOL',cell=.66,facing=Math.PI,blue=rgb('2f4d6c');
    for(let m=0;m<word.length;m++){if(due())yield;for(let row=0;row<5;row++){if(due())yield;for(let col=0;col<3;col++){if(due())yield;
      const g=glyphs[word[m]];
      if(g[row*3+col]!=='1')continue;
      let run=1;
      while(col+run<3&&g[row*3+col+run]==='1')run++;
      const u=(m*4+col+(run-1)/2-(word.length*4-2)/2)*cell,a=facing+u/tank,z=legTop+tankH*.5+(2-row)*cell;
      block(x+tank*Math.cos(a),y+tank*Math.sin(a),z0+z-cell/2,z0+z+cell/2,a,.14,run*cell/2,blue);
      col+=run-1;
    }}}
    // Painted bands round the tank above and below the lettering.
    for(const z of [legTop+.75,legTop+tankH-.55]){if(due())yield;frustum(cloud,x,y,tank+.04,z0+z-.16,tank+.04,z0+z+.16,24,.1,blue);}
    route.rainShelters.push([x-tank,y-tank,x+tank,y+tank,z0+legTop+tankH+2.4]);
    record.waterTower={x,y,z:z0,top:z0+legTop+tankH+3.4,legs:waterTower.legs};
  }
}
