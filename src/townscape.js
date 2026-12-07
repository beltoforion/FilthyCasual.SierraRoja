// Puerto Sol beyond its old town: office towers in the east, between the
// old town and the coast, an industrial quarter on the south-western edge
// towards the farmland, and a water tower at the western entrance.
//
// Walls are facade templates (town-templates.js), placed storey by storey;
// roofs, parapets, chimneys, the water tower and the yard furniture are
// ordinary land splats. Every building is a set of contact points for the
// car and a rain shelter.
import {random,rgb,shade,TAU} from './cloud.js';
import {M} from './materials.js';
import {addTownTemplates,officeStorey,hallStorey,exposure,stones} from './town-templates.js';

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
export function townscapeAt(x,y){
  const g=industrialGround;
  if(x>g.x0&&x<g.x1&&y>g.y0&&y<g.y1)return true;
  if(Math.hypot(x-waterTower.x,y-waterTower.y)<waterTower.legs+2)return true;
  return eastTowers.some(t=>Math.abs(x-t.x)<t.w/2+plazaMargin&&Math.abs(y-t.y)<t.d/2+plazaMargin);
}

const steel=rgb('3b3d3b'),concrete=rgb('a7a198'),paving=rgb('aaa49a'),tarmac=rgb('6f6c68');
const brickRed=rgb('9c4e37'),roofSheet=rgb('9fa19c'),bitumen=rgb('5d5b58');

export function addTownscape(cloud,route,height,facades,obstacle){
  const kit=addTownTemplates(facades.models),inst=facades.instances,rand=random(80431);
  const record=route.townscape={buildings:[],waterTower:null};
  const lowest=(x,y,w,d)=>Math.min(...[[-1,-1],[-1,1],[1,-1],[1,1],[0,0]].map(([a,b])=>height(x+a*w/2,y+b*d/2)));

  // ---- shared pieces -------------------------------------------------
  const add=(x,y,z,sx,sy,sz,c,angle=0,opacity=.98,layer=8,gx=0,gy=0,material=0)=>
    cloud.add(x,y,z,sx,sy,sz,c,angle,opacity,layer,gx,gy,material);
  // A member of a frame, cut into overlapping pieces so it keeps a straight outline.
  function beam(a,b,r,c){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],span=Math.hypot(dx,dy),len=Math.hypot(span,dz);
    const n=Math.max(1,Math.ceil(len/Math.min(.8,Math.max(.15,2*r)))),piece=len/n*.62;
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,x=a[0]+dx*t,y=a[1]+dy*t,z=a[2]+dz*t;
      if(span<1e-4)add(x,y,z,r,r,piece,c);
      else add(x,y,z,piece,r,r,c,Math.atan2(dy,dx),.98,8,dz*dx/(span*span),dz*dy/(span*span));
    }
  }
  // A vertical panel between two ground points, from z0 to z1.
  function panel(ax,ay,bx,by,z0,z1,step,c,thick=.07,tone=()=>1){
    const len=Math.hypot(bx-ax,by-ay),n=Math.max(1,Math.round(len/step)),m=Math.max(1,Math.round((z1-z0)/step));
    const angle=Math.atan2(by-ay,bx-ax),nx=(by-ay)/len,ny=-(bx-ax)/len;
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      const t=(i+.5)/n;
      add(ax+(bx-ax)*t,ay+(by-ay)*t,z0+(j+.5)*(z1-z0)/m,len/n*.62,thick,(z1-z0)/m*.62,
        shade(c,exposure(nx,ny)*tone(i,j)),angle);
    }
  }
  // A horizontal surface; slope (gx,gy) tilts it about z at (x,y).
  // With follow, each splat lies in the slope of the ground beneath it.
  function sheet(x0,y0,x1,y1,z,step,c,{gx=0,gy=0,layer=8,thick=.07,tone=()=>1,opacity=.98,follow=false}={}){
    const n=Math.max(1,Math.round((x1-x0)/step)),m=Math.max(1,Math.round((y1-y0)/step));
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){
      const x=x0+(i+.5)*(x1-x0)/n,y=y0+(j+.5)*(y1-y0)/m;
      if(follow){gx=(z(x+.5,y)-z(x-.5,y));gy=(z(x,y+.5)-z(x,y-.5))}
      add(x,y,z(x,y),(x1-x0)/n*.62,(y1-y0)/m*.62,thick,shade(c,tone(i,j,x,y)),0,opacity,layer,gx,gy);
    }
  }
  // Contact points along the outline and a roof against rain.
  function solid(cx,cy,w,d,top,kind){
    for(const [nx,ny,len,depth] of [[0,-1,w,d],[0,1,w,d],[-1,0,d,w],[1,0,d,w]]){
      const tx=-ny,ty=nx;
      for(let u=-len/2;u<=len/2;u+=.8)obstacle(cx+tx*u+nx*depth/2,cy+ty*u+ny*depth/2,.27);
    }
    route.rainShelters.push([cx-w/2-.4,cy-d/2-.4,cx+w/2+.4,cy+d/2+.4,top+1.4]);
    record.buildings.push({x0:cx-w/2,y0:cy-d/2,x1:cx+w/2,y1:cy+d/2,top,kind});
  }
  // Wall modules round a rectangle: pick(side,bay,level,bays) gives a model or null.
  function walls(cx,cy,w,d,z0,from,to,storey,pick,tint=1){
    [[0,-1,w,d],[0,1,w,d],[-1,0,d,w],[1,0,d,w]].forEach(([nx,ny,len,depth],side)=>{
      const tx=-ny,ty=nx,bays=Math.max(1,Math.round(len/3.3)),bay=len/bays;
      for(let k=0;k<bays;k++)for(let level=from;level<to;level++){
        const model=pick(side,k,level,bays);
        if(model==null)continue;
        const u=(k+.5)*bay-len/2;
        inst.push({x:cx+tx*u+nx*depth/2,y:cy+ty*u+ny*depth/2,z:z0+level*storey,c:tx,s:ty,scale:1,
          width:bay/3.3,tint:exposure(nx,ny)*tint,model});
      }
    });
  }
  function corners(cx,cy,w,d,z0,z1,c,r=.17){
    for(const [a,b] of [[-1,-1],[-1,1],[1,-1],[1,1]])for(let z=z0+.3;z<z1;z+=.55)
      add(cx+a*w/2,cy+b*d/2,z,r,r,.34,shade(c,exposure(a*.7,b*.7)));
  }
  function parapet(cx,cy,w,d,z,h,c){
    for(const [ax,ay,bx,by] of [[-1,-1,1,-1],[1,-1,1,1],[1,1,-1,1],[-1,1,-1,-1]])
      panel(cx+ax*w/2,cy+ay*d/2,cx+bx*w/2,cy+by*d/2,z,z+h,.55,c,.12);
    for(const [ax,ay,bx,by] of [[-1,-1,1,-1],[1,-1,1,1],[1,1,-1,1],[-1,1,-1,-1]])
      panel(cx+ax*w/2,cy+ay*d/2,cx+bx*w/2,cy+by*d/2,z+h,z+h+.12,.6,shade(c,1.12),.2);
  }
  function flatRoof(cx,cy,w,d,z,c){
    sheet(cx-w/2,cy-d/2,cx+w/2,cy+d/2,()=>z,1.3,c,{tone:()=>rand(.9,1.06)});
  }
  function aviationLamp(x,y,z){
    add(x,y,z,.16,.16,.16,rgb('ff3a22'),0,.98,8,0,0,M.aviationLight);
    add(x,y,z,1.1,1.1,1.1,rgb('ff3a22'),0,.30,8,0,0,M.aviationLight);
  }
  function floodlight(x,y,z,h){
    beam([x,y,z],[x,y,z+h],.08,steel);
    for(const dx of [-.35,.35]){
      add(x+dx,y,z+h+.1,.24,.12,.2,rgb('5f6466'));
      add(x+dx,y-.1,z+h,.16,.05,.12,rgb('fff0cf'),0,.98,8,0,0,M.streetlampBulb);
    }
    add(x,y,z+h-.3,1.6,1.6,.9,rgb('ffdeb3'),0,.16,8,0,0,M.streetlampGlow);
  }

  // ---- office towers -------------------------------------------------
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
      const top=z0+to*officeStorey;
      corners(x,y,sw,sd,z0+from*officeStorey,top+.9,trim);
      flatRoof(x,y,sw-.3,sd-.3,top+.05,rgb('8f8b84'));
      parapet(x,y,sw,sd,top,t.skin==='curtain'?1.4:.9,trim);
    }
    const [tw,td,,last]=sections.at(-1),top=z0+last*officeStorey;
    // Plant room with louvres, a lift overrun and the mast.
    const pw=tw*.46,pd=td*.42,px=x-tw*.12,py=y+td*.1;
    for(const [ax,ay,bx,by] of [[-1,-1,1,-1],[1,-1,1,1],[1,1,-1,1],[-1,1,-1,-1]])
      panel(px+ax*pw/2,py+ay*pd/2,px+bx*pw/2,py+by*pd/2,top,top+3.4,.62,rgb('9a9b97'),.08,(i,j)=>j%2?.82:1.04);
    flatRoof(px,py,pw,pd,top+3.45,rgb('7e7c78'));
    for(let k=0;k<3;k++)add(x+tw*.24,y-td*.22+k*1.4,top+.9,.55,.55,.6,rgb('b7b9b6'));
    const mast=[x+tw*.18,y+td*.2];
    beam([...mast,top],[...mast,top+t.mast],.11,rgb('d8d8d4'));
    for(let z=top+2;z<top+t.mast;z+=2.4)add(...mast,z,.2,.2,.05,rgb('c73b2c'));
    aviationLamp(...mast,top+t.mast+.2);
    aviationLamp(px-pw/2,py-pd/2,top+3.7);
    // Entrance canopy towards the main street.
    const [cx,cy]=t.entrance,tx=-cy,ty=cx;
    const ex=x+cx*(sections[0][0]/2+1.6),ey=y+cy*(sections[0][1]/2+1.6),canopyZ=z0+3.55;
    for(let u=-4;u<=4;u+=.8)for(let v=-1.2;v<=1.2;v+=.8)
      add(ex+tx*u+cx*v,ey+ty*u+cy*v,canopyZ,.55,.55,.08,rgb('d9dad6'));
    for(const u of [-3.6,3.6])beam([ex+tx*u+cx*1.2,ey+ty*u+cy*1.2,z0],[ex+tx*u+cx*1.2,ey+ty*u+cy*1.2,canopyZ],.07,steel);
    solid(x,y,sections[0][0],sections[0][1],top+3.5,'office');
    return top;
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
  for(const t of cbd)tower(t);
  // Paved plazas round the towers beyond the street grid.
  for(const t of eastTowers){
    const w=t.w/2+plazaMargin,d=t.d/2+plazaMargin;
    sheet(t.x-w,t.y-d,t.x+w,t.y+d,(x,y)=>height(x,y)+.095,1.8,paving,
      {layer:5,thick:.032,follow:true,tone:(i,j)=>.96+.05*((i+j)%2)});
  }

  // ---- industrial halls ----------------------------------------------
  // A hall of wall modules on a plinth, with a shallow pitched roof whose
  // ridge runs along x (alongX) or y.
  function pitchedRoof(cx,cy,w,d,eave,alongX,pitch,c,gable){
    const half=(alongX?d:w)/2+.35,len=(alongX?w:d)/2+.35;
    let row=0;
    for(let a=-len;a<=len;a+=.9,row++)for(let b=-half+.35;b<half;b+=.7){
      const h=eave+(half-Math.abs(b))*pitch,s=-Math.sign(b)*pitch,rib=row%2?.92:1.04;
      // Light falls on the slope that faces the sun.
      const light=1+6*(alongX?.135*-s:-.105*-s);
      if(alongX)add(cx+a,cy+b,h,.55,.45,.06,shade(c,rib*light),0,.98,8,0,s);
      else add(cx+b,cy+a,h,.45,.55,.06,shade(c,rib*light),0,.98,8,s,0);
    }
    // Gable triangles above the eaves.
    for(const end of [-1,1])for(let b=-half+.5;b<half-.4;b+=.6)
      for(let h=.25;h<(half-Math.abs(b))*pitch;h+=.5){
        if(alongX)add(cx+end*w/2,cy+b,eave+h,.08,.4,.32,shade(gable,exposure(end,0)));
        else add(cx+b,cy+end*d/2,eave+h,.4,.08,.32,shade(gable,exposure(0,end)));
      }
  }
  function plinth(cx,cy,w,d,z0,h){
    for(const [ax,ay,bx,by] of [[-1,-1,1,-1],[1,-1,1,1],[1,1,-1,1],[-1,1,-1,-1]])
      panel(cx+ax*w/2,cy+ay*d/2,cx+bx*w/2,cy+by*d/2,z0-.4,z0+h,.7,concrete,.1);
  }

  // F1: brick weaving shed with a saw-tooth roof; north lights face the street.
  {
    const cx=338,cy=-124,w=52,d=32,z0=lowest(cx,cy,w,d)-.05,eave=z0+2*hallStorey;
    walls(cx,cy,w,d,z0,0,2,hallStorey,(side,k,level,bays)=>{
      if(level===0&&side===3&&(k===2||k===bays-3))return kit.door;
      if(level===0&&side===1&&k===3)return kit.doorOpen;
      return level===1?kit.brickWindow:kit.brick;
    });
    parapet(cx,cy,w,d,eave,.5,brickRed);
    const teeth=5,span=d/teeth,rise=3.1;
    for(let t=0;t<teeth;t++){
      const y0=cy-d/2+t*span;
      // Roof slope rising to the north, then the glazed face back down.
      sheet(cx-w/2+.3,y0+.1,cx+w/2-.3,y0+span-.25,(x,y)=>eave+.5+rise*(y-y0)/span,1.25,roofSheet,
        {gy:rise/span,tone:(i)=>i%2?.9:1.04});
      for(let x=cx-w/2+.65;x<cx+w/2-.5;x+=1.3)for(let j=0;j<3;j++)
        add(x,y0+span-.12,eave+.95+j*.95,.78,.04,.55,shade(rgb('55665f'),rand(.85,1.15)*1.1));
      for(let x=cx-w/2+1.3;x<cx+w/2;x+=2.6)beam([x,y0+span-.08,eave+.5],[x,y0+span-.08,eave+.5+rise],.05,steel);
      beam([cx-w/2,y0+span-.05,eave+.5+rise],[cx+w/2,y0+span-.05,eave+.5+rise],.09,steel);
      // Brick gables follow the teeth, under a concrete coping.
      for(const end of [-1,1])beam([cx+end*w/2,y0+.1,eave+.55],[cx+end*w/2,y0+span-.1,eave+.55+rise],.13,concrete);
      for(const end of [-1,1])for(let v=.3;v<span-.2;v+=.6)
        for(let h=.25;h<.5+rise*v/span;h+=.5)
          add(cx+end*w/2,y0+v,eave+h,.08,.38,.32,shade(brickRed,exposure(end,0)*rand(.88,1.08)));
    }
    solid(cx,cy,w,d,eave+rise+.5,'factory');
  }
  // F1's boiler-house chimney.
  {
    const x=343,y=-149,z0=height(x,y)-.1,h=36;
    for(let z=.15;z<h;z+=.32){
      const r=1.75-.75*z/h,n=Math.ceil(TAU*r/.5),band=(z>h-4.6&&z<h-3.4)||(z>h-1.3);
      for(let i=0;i<n;i++){
        const a=TAU*(i+.5*(Math.round(z/.32)%2))/n,nx=Math.cos(a),ny=Math.sin(a);
        add(x+r*nx,y+r*ny,z0+z,TAU*r/n*.62,.09,.21,
          shade(band?rgb('d2cbbd'):brickRed,exposure(nx,ny)*rand(.86,1.08)),a+Math.PI/2);
      }
    }
    for(let i=0;i<16;i++){const a=TAU*i/16;add(x+1.1*Math.cos(a),y+1.1*Math.sin(a),z0+h+.1,.32,.12,.14,rgb('2d2b29'),a+Math.PI/2)}
    for(let i=0;i<14;i++){const a=TAU*i/14;add(x+1.95*Math.cos(a),y+1.95*Math.sin(a),z0+.6,.6,.12,.6,concrete,a+Math.PI/2)}
    for(let z=1;z<h;z+=.42)add(x-1.8+.75*z/h-.12,y,z0+z,.03,.22,.02,steel);
    obstacle(x,y,2.1);
    route.rainShelters.push([x-1.8,y-1.8,x+1.8,y+1.8,z0+h]);
    record.buildings.push({x0:x-1.8,y0:y-1.8,x1:x+1.8,y1:y+1.8,top:z0+h,kind:'chimney'});
  }
  // W1: steel-clad distribution warehouse with loading docks to the yard.
  {
    const cx=389,cy=-127,w=30,d=38,dock=1.2,z0=lowest(cx,cy,w,d)-.05,base=z0+dock,eave=base+2*hallStorey;
    plinth(cx,cy,w,d,z0,dock);
    walls(cx,cy,w,d,base,0,2,hallStorey,(side,k,level)=>{
      if(level===0&&side===0&&k%2===1)return k===3?kit.doorOpen:kit.door;
      if(level===0&&side===2&&k===5)return kit.door;
      return kit.metal[1];
    });
    pitchedRoof(cx,cy,w,d,eave,false,.1,roofSheet,metalsGable(1));
    for(const side of [-1,1])beam([cx-w/2,cy+side*(d/2+.15),eave-.05],[cx+w/2,cy+side*(d/2+.15),eave-.05],.09,rgb('8e9496'));
    // Dock levellers, bumpers and the apron.
    sheet(cx-w/2-1,cy-d/2-9,cx+w/2+1,cy-d/2-.2,(x,y)=>height(x,y)+.1,1.5,tarmac,
      {layer:5,thick:.03,follow:true,tone:(i,j)=>rand(.9,1.06)});
    for(let k=1;k<9;k+=2){
      const x=cx-w/2+(k+.5)*w/9;
      for(let i=-2;i<=2;i++)add(x+i*.55,cy-d/2-.9,z0+dock-.05,.36,.7,.05,rgb('6b6d6a'));
      for(let i=-3;i<=3;i++)add(x+i*.6,cy-d/2-3,height(x,cy-d/2-3)+.11,.08,1.5,.01,rgb(i%3?'d7c34a':'e9e7dc'),0,.9,5);
    }
    solid(cx,cy,w,d,eave+1.6,'warehouse');
    // A semi-trailer backed up to the open dock.
    const tx=cx-w/2+3.5*w/9,ty=cy-d/2-.6,tz=z0+1.25;
    for(const [x0,x1,c] of [[-1.25,1.25,rgb('e3e3de')]]){
      for(let v=.4;v<13.4;v+=.6){
        for(const side of [x0,x1])for(let z=.25;z<2.7;z+=.5)add(tx+side,ty-v,tz+z,.04,.38,.31,shade(c,exposure(Math.sign(side),0)*(Math.round(v/.6)%2?.97:1.02)));
        for(let u=-.84;u<=.84;u+=.56)add(tx+u,ty-v,tz+2.72,.35,.38,.04,shade(c,1.05));
      }
      for(let u=-1;u<=1;u+=.5)for(let z=.25;z<2.7;z+=.5)add(tx+u,ty-13.5,tz+z,.31,.04,.31,shade(c,exposure(0,-1)*.95));
      for(const side of [-1,1])for(const v of [10.2,11.4,12.6]){
        for(let i=0;i<10;i++){const a=TAU*i/10;add(tx+side*1.05,ty-v+.5*Math.cos(a),tz-.75+.5*Math.sin(a),.1,.17,.17,rgb('1d1d1c'))}
      }
      for(let v=.6;v<13.4;v+=1.4)add(tx,ty-v,tz-.15,1.1,.75,.1,rgb('3a3a38'));
      for(const side of [x0,x1])for(const z of [.12,2.72])beam([tx+side,ty-.1,tz+z],[tx+side,ty-13.5,tz+z],.06,shade(c,.8));
      for(let v=1;v<13;v+=.8){obstacle(tx-1.1,ty-v,.3);obstacle(tx+1.1,ty-v,.3)}
    }
  }
  function metalsGable(i){return [rgb('a9b2b4'),rgb('7d95a3'),rgb('bcb29a'),rgb('99573f')][i]}
  // W2: a beige workshop hall south of the silos, its doors towards the yard.
  {
    const cx=323,cy=-184,w=34,d=26,z0=lowest(cx,cy,w,d)-.05,eave=z0+2*hallStorey;
    plinth(cx,cy,w,d,z0,.35);
    walls(cx,cy,w,d,z0+.35,0,2,hallStorey,(side,k,level)=>{
      if(level===0&&side===3&&(k===2||k===5))return k===2?kit.doorOpen:kit.door;
      if(level===0&&side===1&&k===4)return kit.door;
      return kit.metal[2];
    });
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
    parapet(cx,cy,w,d,eave,.6,metalsGable(0));
    flatRoof(cx,cy,w-.3,d-.3,eave+.05,bitumen);
    // Roof lights and vents.
    for(let i=0;i<4;i++)for(const v of [-6,0,6]){
      const x=cx-9+i*6,y=cy+v;
      for(const s of [-1,1])add(x+s*.6,y,eave+.45,.5,1.6,.06,shade(rgb('8fa3a6'),s>0?.85:1.1),0,.98,8,-s*.5,0);
    }
    for(const [u,v] of [[-11,-9],[9,8],[2,-10]]){
      for(let z=.2;z<1.4;z+=.3)add(cx+u,cy+v,eave+z,.32,.32,.2,rgb('b0b3b1'));
      add(cx+u,cy+v,eave+1.55,.48,.48,.08,rgb('8d908e'));
    }
    solid(cx,cy,w,d,eave+1.6,'depot');
  }
  // Grain silos beside the weaving shed.
  for(const [x,y] of [[318,-153],[326.5,-153],[318,-161.5],[326.5,-161.5]]){
    const z=height(x,y)-.05;
    inst.push({x,y,z,c:1,s:0,scale:1,width:1,tint:rand(.95,1.03),model:kit.silo,centre:8.8,reach:11});
    for(let a=0;a<TAU;a+=.25)obstacle(x+3.2*Math.cos(a),y+3.2*Math.sin(a),.3);
    route.rainShelters.push([x-3.3,y-3.3,x+3.3,y+3.3,z+17.4]);
    record.buildings.push({x0:x-3.2,y0:y-3.2,x1:x+3.2,y1:y+3.2,top:z+17.4,kind:'silo'});
  }
  // A conveyor bridge from the silo tops to the shed roof.
  {
    const a=[322.2,-149.5,height(322,-150)+17.2],b=[322.2,-139,height(322,-139)+8.6];
    for(const s of [-.7,.7]){
      beam([a[0]+s,a[1],a[2]],[b[0]+s,b[1],b[2]],.07,steel);
      beam([a[0]+s,a[1],a[2]+1.6],[b[0]+s,b[1],b[2]+1.6],.07,steel);
    }
    for(let t=0;t<=1;t+=.1){
      const p=a.map((v,k)=>v+(b[k]-v)*t);
      for(const s of [-.7,.7])beam([p[0]+s,p[1],p[2]],[p[0]+s,p[1],p[2]+1.6],.05,steel);
      add(p[0],p[1],p[2]+1.65,.8,.55,.05,rgb('8f9496'));
      add(p[0],p[1],p[2]-.02,.8,.55,.05,rgb('6e7274'));
    }
  }

  // ---- the yard: paving, fence, containers, pallets, lights -----------
  {
    const g=industrialGround;
    sheet(g.x0,g.y0,g.x1,g.y1,(x,y)=>height(x,y)+.095,1.9,paving,{layer:5,thick:.032,follow:true,
      tone:(i,j,x,y)=>(.93+.05*Math.sin(x*.31+y*.17)+.03*((i*7+j*3)%4)/3)*(Math.abs(y+163)<4?.86:1)});
    // The fence closes on the warehouse; the gate opens to the south road.
    const fence=[[372.5,-146],[348,-146],[348,-199],[408,-199],[408,-176],null,[408,-163],[408,-146],[405.5,-146]];
    for(let i=0;i<fence.length-1;i++){
      const a=fence[i],b=fence[i+1];
      if(!a||!b)continue;
      const len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(len/3),angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
      for(let k=0;k<=n;k++){
        const x=a[0]+(b[0]-a[0])*k/n,y=a[1]+(b[1]-a[1])*k/n,z=height(x,y);
        beam([x,y,z],[x,y,z+2.2],.045,rgb('6d7270'));
        obstacle(x,y,.2);
        if(k<n){
          const mx=x+(b[0]-a[0])/n/2,my=y+(b[1]-a[1])/n/2;
          // The wire mesh: a faint even veil of small splats.
          for(let q=0;q<4;q++)for(const h of [.3,.8,1.3,1.8])
            add(x+(b[0]-a[0])/n*(q+.5)/4,y+(b[1]-a[1])/n*(q+.5)/4,z+h,len/n/4*.66,.02,.3,rgb('9da3a0'),angle,.2);
          add(mx,my,z+2.15,len/n*.45,.03,.03,rgb('7b807e'),angle);
          for(const o of [-.5,0,.5])obstacle(mx+o*(b[0]-a[0])/n,my+o*(b[1]-a[1])/n,.2);
        }
      }
    }
    // Containers: [x, y, along x?, colours of the stack from the bottom].
    const stacks=[[355,-195.6,1,[1,0]],[362,-195.6,1,[3,2,0]],[369,-195.6,1,[4]],[376,-195.6,1,[0,1]],[383,-195.6,1,[2,2]],
      [355,-193.1,1,[0]],[362,-193.1,1,[1,4]],[376,-193.1,1,[3]],[352,-166,0,[2,0,3]],[352,-173,0,[4,1]],[352,-180,0,[0]],
      [397,-195.6,1,[1]],[401.5,-186,0,[3,0]]];
    for(const [x,y,along,stack] of stacks){
      const z=height(x,y)+.05;
      stack.forEach((col,level)=>inst.push({x,y,z:z+level*2.6,c:along?1:0,s:along?0:1,scale:1,width:1,
        tint:rand(.9,1.04),model:kit.container[col],centre:1.3,reach:4.2}));
      const lx=along?3.03:1.22,ly=along?1.22:3.03;
      for(let u=-lx;u<=lx;u+=.8){obstacle(x+u,y-ly,.25);obstacle(x+u,y+ly,.25)}
      for(let v=-ly;v<=ly;v+=.8){obstacle(x-lx,y+v,.25);obstacle(x+lx,y+v,.25)}
      route.rainShelters.push([x-lx,y-ly,x+lx,y+ly,z+2.6*stack.length]);
    }
    // Pallet stacks along the dock, some loaded with wrapped goods.
    const wood=rgb('b08a5d'),wrap=[rgb('c9d3d6'),rgb('4f6e8c'),rgb('b3754a')];
    for(let k=0;k<9;k++){
      if(k===4)continue;   // the trailer stands there
      const x=372+k*3.4+rand(-.4,.4),y=-157.5+rand(-.6,.6),z=height(x,y)+.05,n=1+Math.floor(rand(0,5)),a=rand(-.15,.15);
      for(let l=0;l<n;l++)for(const v of [-.45,0,.45])add(x,y+v,z+.07+l*.15,.62,.12,.05,shade(wood,rand(.85,1.08)),a);
      if(k%3===1){
        const c=wrap[k%3+Math.floor(rand(0,2))%3];
        for(const u of [-.3,.3])for(const h of [.35,.85])add(x+u,y,z+n*.15+h,.33,.5,.3,shade(c,rand(.92,1.05)),a);
      }
      obstacle(x,y,.75);
    }
    floodlight(358,-152,height(358,-152),9);
    floodlight(404,-197,height(404,-197),9);
    floodlight(370,-176,height(370,-176),9);
    obstacle(370,-176,.25);
  }

  // ---- water tower ----------------------------------------------------
  {
    const {x,y}=waterTower,z0=height(x,y)-.1,legTop=23.5,tank=5.6,tankH=7.2,paint=rgb('d8dcd2'),legs=6;
    const legAt=(i,z)=>{
      const a=TAU*(i+.5)/legs,r=waterTower.legs-(waterTower.legs-4.3)*z/legTop;
      return [x+r*Math.cos(a),y+r*Math.sin(a),z0+z];
    };
    for(let i=0;i<legs;i++){
      beam(legAt(i,0),legAt(i,legTop),.2,rgb('a9aea5'));
      add(...legAt(i,.3),.55,.55,.35,concrete);
      obstacle(...legAt(i,0).slice(0,2),.5);
    }
    // Ring girders and crossed tension rods between the legs.
    for(const z of [7.5,15.5,legTop])for(let i=0;i<legs;i++)beam(legAt(i,z),legAt(i+1,z),.1,rgb('9ea39b'));
    for(const [za,zb] of [[0,7.5],[7.5,15.5],[15.5,legTop]])for(let i=0;i<legs;i++){
      beam(legAt(i,za),legAt(i+1,zb),.035,rgb('6f736d'));
      beam(legAt(i+1,za),legAt(i,zb),.035,rgb('6f736d'));
    }
    beam([x,y,z0],[x,y,z0+legTop],.45,rgb('b8bdb4'));
    // The bowl, the cylinder, the roof cone and a ball finial.
    const ring=(z,r,sz,c,slope=0,step=.6)=>{
      const n=Math.max(6,Math.ceil(TAU*r/step));
      for(let i=0;i<n;i++){
        const a=TAU*(i+.5*(Math.round(z*4)%2))/n,nx=Math.cos(a),ny=Math.sin(a);
        add(x+r*nx,y+r*ny,z0+z,TAU*r/n*.62,.09,sz,shade(c,exposure(nx,ny)*(1+.06*slope)),a+Math.PI/2,.99,8,slope*nx,slope*ny);
      }
    };
    for(let k=0;k<7;k++){const t=k/7;ring(legTop-1.6+1.6*t,tank*Math.sin(.35+1.22*t),.3,paint,-1.6*(1-t))}
    for(let z=legTop;z<legTop+tankH;z+=.4)ring(z,tank,.26,paint);
    for(let k=0;k<8;k++){const t=k/8;ring(legTop+tankH+.15+2.2*t,(tank+.25)*(1-t)+.2,.25,shade(rgb('9fa8a4'),.95),-.42)}
    for(let k=0;k<5;k++)add(x,y,z0+legTop+tankH+2.5+k*.16,.3,.3,.12,rgb('9fa8a4'));
    aviationLamp(x,y,z0+legTop+tankH+3.4);
    // The balcony round the tank with its railing.
    ring(legTop+.15,tank+.75,.06,rgb('7d827c'),0,.7);
    for(let i=0;i<40;i++){
      const a=TAU*i/40,b=TAU*(i+1)/40,r=tank+1.35;
      beam([x+r*Math.cos(a),y+r*Math.sin(a),z0+legTop+1.2],[x+r*Math.cos(b),y+r*Math.sin(b),z0+legTop+1.2],.035,steel);
      beam([x+r*Math.cos(a),y+r*Math.sin(a),z0+legTop+.15],[x+r*Math.cos(a),y+r*Math.sin(a),z0+legTop+1.2],.03,steel);
    }
    // A ladder up the leg facing the road.
    const l0=legAt(0,0),l1=legAt(0,legTop);
    for(let z=.5;z<legTop;z+=.4){const t=z/legTop;add(l0[0]+(l1[0]-l0[0])*t+.35,l0[1]+(l1[1]-l0[1])*t,z0+z,.04,.22,.025,steel)}
    // The town's name in large letters towards the farmland road.
    const glyphs={S:'111100111001111',O:'111101101101111',L:'100100100100111'};
    const word='SOL',cell=.66,facing=Math.PI;
    for(let m=0;m<word.length;m++)for(let n=0;n<15;n++)if(glyphs[word[m]][n]==='1'){
      const u=(m*4+n%3-(word.length*4-2)/2)*cell,a=facing+u/tank;
      const z=legTop+tankH*.5+(2-Math.floor(n/3))*cell;
      add(x+(tank+.07)*Math.cos(a),y+(tank+.07)*Math.sin(a),z0+z,cell*.5,.04,cell*.5,shade(rgb('2f4d6c'),.95),a+Math.PI/2);
    }
    // Painted bands round the tank above and below the lettering.
    for(const z of [legTop+.75,legTop+tankH-.55])for(let i=0;i<70;i++){
      const a=TAU*i/70;
      add(x+(tank+.06)*Math.cos(a),y+(tank+.06)*Math.sin(a),z0+z,.34,.04,.16,shade(rgb('2f4d6c'),exposure(Math.cos(a),Math.sin(a))),a+Math.PI/2);
    }
    route.rainShelters.push([x-tank,y-tank,x+tank,y+tank,z0+legTop+tankH+2.4]);
    record.waterTower={x,y,z:z0,top:z0+legTop+tankH+3.4,legs:waterTower.legs};
  }
}
