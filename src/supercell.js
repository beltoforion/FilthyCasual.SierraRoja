// A supercell with a tornado, born over the Sabana Dorada north of the end of the
// Camino de la Sabana, that travels through the world (storm-track.js). Everything
// is Gaussian splats laid once at its birthplace when the renderer is built: anvil,
// updraft tower, the striated, rotating base of the mesocyclone, a lowered wall
// cloud, scud, the rain core with its shafts, lightning bolts, the funnel and the
// debris it whirls up. Nothing is added later; the shader turns, sways and lifts the
// same splats with the time, and moves all of them with the tornado (cellShift,
// cellFoot): the cloud rides at the smoothed height of the land under it.
//
// Far from the eye the splats are drawn as sky (painted behind the land like
// the clouds), near it as part of the world, depth-tested and blended with the
// land; one splat crosses over between 400 and 500 m from the eye. Seen from
// more than 1400 m, the parts that reach the ground are painted after the land
// instead, hidden only below the rise of the land in between (makeHorizon).
//
// The storm darkens the land and the sky around it: under the cell it is dark
// with a greenish grey light, the dark fades out over two kilometres, and
// further away the weather is as the buttons say (cellGloom in the shader).
// Within 60 m of the tornado the wind pushes the car (tornadoWind, physics.js),
// and along its way it leaves a trail of devastation in the impact map, which the
// world remembers (storm-track.js, meteor.js). All of it only while the Supercell
// button is on (renderer.settings.supercell, route.supercell); its track stays.
import {random} from './cloud.js';

// The tornado's foot, and the storm's frame: forward is where the storm moves
// (north-north-west), right is across it. The rain core lies ahead-left, the
// anvil streams forward, the tornado hangs at the rear of the updraft.
export const tornadoSite={x:-110,y:1880};
const F=[-.3/Math.hypot(.3,1),1/Math.hypot(.3,1)],Rt=[F[1],-F[0]];
const frame=(a,b)=>[tornadoSite.x+Rt[0]*a+F[0]*b,tornadoSite.y+Rt[1]*a+F[1]*b];
export const mesoCentre=frame(120,260),wallCentre=frame(20,165),rainCentre=frame(-720,700),gloomCentre=frame(20,420);
// Heights above the ground at the tornado [m]: wall cloud and updraft base,
// the top of the striated bands, the anvil and the overshooting top.
export const cellHeights={wall:185,base:320,bands:620,anvil:1200,top:1500};
// The funnel: radius at the ground and at the wall cloud [m], its height, and
// how fast its air turns (m/s at the edge of the funnel).
const funnel={foot:7,crown:32,height:cellHeights.wall+14,speed:42};
const topOffset=[Rt[0]*20+F[0]*35,Rt[1]*20+F[1]*35],bow=[Rt[0]*10-F[0]*6,Rt[1]*10-F[1]*6];
// The dark around the storm: full within gloomInner of its centre, then fading
// over gloomFade (exp(-d²/fade²)). The world is compressed like its sky, whose
// clouds float a few hundred metres up, so a few kilometres become about two.
export const gloomInner=650,gloomFade=950;
// Within windReach of the foot the wind pushes the car; strongest at windCore.
export const windReach=60,windCore=12,windPush=4.5;
// Drawn as sky beyond this distance from the eye, as world within it (± 50 m).
export const cellSplit=450;

// The zone of the storm (zones.js): the savanna within 520 m of the tornado's birthplace.
export const stormZone={key:'tornado',name:'Llano del Tornado',type:'Supercell',color:'#55666a',
  test:(x,y)=>Math.hypot(x-tornadoSite.x,y-tornadoSite.y)<520};
// The dark under the storm at (x,y), for a storm moved by shift from its birthplace.
export function gloomAt(x,y,shift=[0,0]){
  const d=Math.max(0,Math.hypot(x-gloomCentre[0]-shift[0],y-gloomCentre[1]-shift[1])-gloomInner);
  return Math.exp(-d*d/(gloomFade*gloomFade));
}
// The axis of the funnel at height fraction h (0 ground, 1 wall cloud) and time t,
// as cellAxis() in the shader computes it.
export function tornadoAxis(h,t,groundZ=0){
  const base=[tornadoSite.x+6*Math.sin(.05*t),tornadoSite.y+6*Math.cos(.037*t+1)];
  const top=[tornadoSite.x+topOffset[0]+10*Math.sin(.031*t+2),tornadoSite.y+topOffset[1]+10*Math.cos(.043*t)];
  const b=[bow[0]+14*Math.cos(.07*t),bow[1]+14*Math.sin(.05*t+.6)],arc=Math.sin(Math.PI*h);
  const kink=3.5*4*h*(1-h);
  return [base[0]+(top[0]-base[0])*h+arc*b[0]+kink*Math.sin(7*h-1.1*t),
    base[1]+(top[1]-base[1])*h+arc*b[1]+kink*Math.cos(6*h-.9*t),groundZ+h*funnel.height];
}
// Acceleration [m/s²] the tornado's wind gives a car at (x,y): it turns
// anticlockwise about the foot (a Rankine vortex: rising to the core, falling
// off outside) and draws a little inwards. Zero beyond windReach. foot: where the
// tornado stands now ({x,y,life}, storm-track.js); a lifted tornado blows less.
export function tornadoWind(x,y,foot=tornadoSite){
  const dx=x-foot.x,dy=y-foot.y,r=Math.hypot(dx,dy),life=foot.life??1;
  if(r>=windReach||r<1e-3||life<=0)return [0,0];
  const swirl=r<windCore?r/windCore:windCore/r;
  const t=Math.min(1,Math.max(0,(r-35)/(windReach-35))),fade=1-t*t*(3-2*t);
  const a=windPush*swirl*fade*Math.min(1,1.6*life)/Math.hypot(1,.4),inward=.4*a;
  return [(-dy*a-dx*inward)/r,(dx*a-dy*inward)/r];
}

const hash=(n,k)=>{
  let h=Math.imul(n|0,374761393)^Math.imul(k+1,668265263);
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
};
// The lightning bolts that strike the ground: their tops (x, y, height above ground).
const boltTops=[[-560,620,320],[-880,900,320],[540,690,320],[-1150,420,1050]].map(([a,b,h])=>[...frame(a,b),h]);
export const boltCount=boltTops.length;
// Lightning of the cell: a flash every few seconds somewhere in the cloud; about
// one in three strikes the ground along one of the bolts. pulse: brightness 0..1.
export function stormFlash(t,groundZ=0){
  const period=3.7,n=Math.floor(t/period);
  const start=n*period+.3+1.9*hash(n,1),age=t-start;
  const pulse=age<0?0:Math.min(1,Math.exp(-38*age)+.8*Math.exp(-55*Math.abs(age-.13))+.45*Math.exp(-24*Math.abs(age-.31)));
  const ground=hash(n,2)<.38,bolt=ground?Math.floor(hash(n,3)*boltCount):-1;
  if(ground){const [x,y,h]=boltTops[bolt];return {pulse,bolt,x,y,z:groundZ+h}}
  const [x,y]=frame(-700+1500*hash(n,4),-200+1700*hash(n,5));
  return {pulse,bolt,x,y,z:groundZ+300+800*hash(n,6)};
}

// The rotation (w,x,y,z) that turns the local axes onto u (x axis) and v (y axis).
function basis(u,v){
  const lu=Math.hypot(...u);u=u.map(c=>c/lu);
  const d=v[0]*u[0]+v[1]*u[1]+v[2]*u[2];v=v.map((c,i)=>c-d*u[i]);
  const lv=Math.hypot(...v);v=v.map(c=>c/lv);
  const w=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  const m00=u[0],m11=v[1],m22=w[2],trace=m00+m11+m22;
  let q;
  if(trace>0){const s=.5/Math.sqrt(trace+1);q=[.25/s,(v[2]-w[1])*s,(w[0]-u[2])*s,(u[1]-v[0])*s]}
  else if(m00>m11&&m00>m22){const s=2*Math.sqrt(1+m00-m11-m22);q=[(v[2]-w[1])/s,.25*s,(v[0]+u[1])/s,(w[0]+u[2])/s]}
  else if(m11>m22){const s=2*Math.sqrt(1+m11-m00-m22);q=[(w[0]-u[2])/s,(v[0]+u[1])/s,.25*s,(w[1]+v[2])/s]}
  else{const s=2*Math.sqrt(1+m22-m00-m11);q=[(u[1]-v[0])/s,(w[0]+u[2])/s,(w[1]+v[2])/s,.25*s]}
  return q;
}
const yaw=a=>[Math.cos(a/2),0,0,Math.sin(a/2)];

// Parts, stored in the type of each splat (its integer part; the fraction holds
// how far the splat's surface faces up, for the light). The shader moves each part its own way.
export const parts={still:0,mesocyclone:1,wallCloud:2,scud:3,rain:4,funnel:5,debrisCloud:6,debris:7,bolt:8};

// Builds the splats of the storm. surface(x,y): height of the ground.
// Returns the records (16 floats each, as the renderer stores them), their
// count, the draw segments in painting order (back to front for the sky) and
// the splat count of every piece.
export function makeSupercell(surface){
  const rand=random(5150417),groundZ=surface(tornadoSite.x,tornadoSite.y);
  let data=new Float32Array(16*24000),count=0;
  const segments=[],pieces={};
  let segment=null;
  // reach: drawn only while the eye is closer than this to the segment (fine detail);
  // beyond: drawn only while the eye is farther than this from its anchor (coarse stand-ins).
  function begin(name,anchor,reach=Infinity,beyond=0){
    // Parts that reach the ground (rain, bolts, funnel, dust, debris) are painted after the
    // distant land when seen from afar, so the land behind them does not cover their foot.
    segment={name,first:count,count:0,anchor,reach,beyond,radius:0,ground:/^(rain|bolt|funnel|dust|debris)/.test(name)};
    segments.push(segment);
  }
  function raw(record){
    if(16*(count+1)>data.length){const more=new Float32Array(data.length*2);more.set(data);data=more}
    data.set(record,16*count++);
    segment.count++;pieces[segment.name]=(pieces[segment.name]??0)+1;
  }
  function put(x,y,z,sx,sy,sz,part,up,q,rgb,alpha,seed=rand(0,.999)){
    raw([x,y,z,alpha,sx,sy,sz,part+.5+.45*Math.max(-1,Math.min(1,up)),q[0],q[1],q[2],q[3],rgb[0],rgb[1],rgb[2],seed]);
    // Funnel and debris splats store parameters, not places: their segment gives its reach.
    if(part<parts.funnel||part>=parts.bolt){
      const [ax,ay,az]=segment.anchor;
      segment.radius=Math.max(segment.radius,Math.hypot(x-ax,y-ay,z-az)+2.8*Math.max(sx,sy,sz));
    }
  }
  // The sky pass paints the storm in the order of its splats, so the still parts are
  // laid far to near as seen from the south of the storm. The storm travels, so the eye
  // may be on any side: a second copy (laid after the first) is sorted as seen from the
  // west, and the renderer paints either copy forwards or backwards (render.js), which
  // gives the order seen from the south, north, west or east.
  const southView=[tornadoSite.x+300,tornadoSite.y-2600,groundZ],westView=[tornadoSite.x-2600,tornadoSite.y-300,groundZ];
  function sortFrom(records,s,view){
    const list=[];
    for(let i=0;i<s.count;i++)list.push(records.slice(16*(s.first+i),16*(s.first+i+1)));
    const far=r=>Math.hypot(r[0]-view[0],r[1]-view[1],r[2]-view[2]);
    list.sort((a,b)=>far(b)-far(a));
    list.forEach((r,i)=>records.set(r,16*(s.first+i)));
  }
  function backToFront(){segment.sorted=true;sortFrom(data,segment,southView)}
  const grey=(v,tint=[1,1,1])=>tint.map(c=>Math.min(.99,c*v)),scaled=(c,k)=>c.map(v=>v*k);
  const z0=groundZ,H=cellHeights;
  const cyan=[.94,1.02,1.0],storm=[.95,1.03,1.03],green=[.90,1.04,.98];
  const meso=mesoCentre,wall=wallCentre;
  // The tower leans forward with height.
  const towerAxis=z=>[meso[0]+F[0]*.32*Math.max(0,z-z0-450),meso[1]+F[1]*.32*Math.max(0,z-z0-450)];

  // ---- Rain core: a dark lumpy base over it, grey curtains and slanting shafts below ----
  begin('rain',[rainCentre[0],rainCentre[1],z0+200]);
  for(let i=0;i<150;i++){
    const a=rand(0,6.3),r=760*Math.sqrt(rand(0,1)),x=rainCentre[0]+r*Math.cos(a),y=rainCentre[1]+r*Math.sin(a);
    const s=rand(110,170);
    put(x,y,z0+H.base+30+rand(-15,40),s*1.2,s,rand(35,60),parts.still,-.8,yaw(a),grey(rand(.17,.23),storm),.85);
  }
  for(let i=0;i<80;i++){
    // Broad veils of rain that hide the land behind the core.
    const a=rand(0,6.3),r=600*Math.sqrt(rand(0,1)),x=rainCentre[0]+r*Math.cos(a),y=rainCentre[1]+r*Math.sin(a);
    const ground=surface(x,y),top=z0+H.base+20,s=rand(140,220);
    put(x,y,(ground+top)/2,s,s*.9,(top-ground)*.45,parts.rain,0,yaw(a),grey(rand(.26,.34),green),.45);
  }
  for(let i=0;i<120;i++){
    // A shaft: stacked splats from the base to the ground, slanting with the outflow.
    const a=rand(0,6.3),r=700*Math.pow(rand(0,1),.7),x=rainCentre[0]+r*Math.cos(a),y=rainCentre[1]+r*Math.sin(a);
    const ground=surface(x,y),top=z0+H.base+25,w=rand(30,70),hail=rand(0,1)<.2,slant=rand(40,90);
    const v=hail?rand(.52,.62):rand(.30,.40);
    for(let k=0;k<6;k++){
      const f=(k+.5)/6,z=top+(ground-top)*f;
      put(x+Rt[0]*slant*f,y+Rt[1]*slant*f,z,w*rand(.85,1.15),w*rand(.85,1.15),(top-ground)/9,parts.rain,0,yaw(a),grey(v,green),
        (hail?.42:.36)*(1-.3*f*f));
    }
  }
  backToFront();
  // ---- Lightning bolts: jagged channels from the cloud to the ground, with branches ----
  boltTops.forEach(([bx,by,h],k)=>{
    begin('bolt'+k,[bx,by,z0+h/2]);
    const bolt=random(9001+k*77),ground=surface(bx,by);
    let p=[bx,by,z0+h];
    const steps=Math.round(h/12),drift=[bolt(-.5,.5),bolt(-.5,.5)];
    const stroke=(a,b,width,rgb,alpha)=>{
      const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],len=Math.hypot(...d);
      const side=Math.abs(d[2])<.9*len?[0,0,1]:[1,0,0];
      put((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,len*.46,width,width,parts.bolt+k,0,basis(d,side),rgb,alpha);
    };
    for(let j=0;j<steps;j++){
      const dz=(p[2]-ground)/(steps-j),q=[p[0]+dz*(drift[0]+bolt(-.55,.55)),p[1]+dz*(drift[1]+bolt(-.55,.55)),p[2]-dz];
      stroke(p,q,1.3,[1,1,1],.98);stroke(p,q,6,[.70,.76,1],.32);
      if(j%5===2){
        let twig=p;
        for(let n=0;n<4;n++){
          const tip=[twig[0]+bolt(-9,9),twig[1]+bolt(-9,9),twig[2]-bolt(5,11)];
          stroke(twig,tip,.7,[.86,.9,1],.9);twig=tip;
        }
      }
      p=q;
    }
  });
  // ---- Anvil: a flat, wide layer streaming forward; lit on top, dark below ----
  begin('anvil',[...frame(120,1700),z0+H.anvil+100]);
  const anvilWidth=b=>900+.42*Math.max(0,b)+120*Math.sin(b/700);
  for(const layer of [1,0,-1])for(let i=0;i<300;i++){
    const b=-520+4400*Math.pow(rand(0,1),1.25),w=anvilWidth(b),u=rand(-1,1);
    const a=120+w*Math.sign(u)*Math.pow(Math.abs(u),.8);
    const edge=Math.max(Math.abs(u),Math.max(0,(b-3500)/400));
    const thick=Math.max(60,260-.045*Math.max(0,b));
    const [x,y]=frame(a,260+b);
    const z=z0+H.anvil+.03*Math.max(0,b)+layer*thick*.42+rand(-20,20);
    const size=rand(190,330)*(1-.35*edge);
    const q=yaw(Math.atan2(F[1],F[0])+rand(-.4,.4));
    const v=layer>0?rand(.72,.82):layer<0?rand(.30,.38):rand(.48,.58);
    put(x,y,z,size*1.25,size,rand(40,70)*(layer?1:1.4),parts.still,layer>0?.95:layer<0?-.9:.2*Math.sign(u),q,grey(v,cyan),
      (layer?.5:.65)*(1-.6*edge*edge));
  }
  backToFront();
  // ---- Mammatus: round pouches under the forward anvil ----
  begin('mammatus',[...frame(120,1700),z0+H.anvil-60],9000);
  for(let i=0;i<380;i++){
    const b=250+2000*rand(0,1),w=anvilWidth(b)*.75,a=120+rand(-w,w);
    const [x,y]=frame(a,260+b),r=rand(40,70);
    put(x,y,z0+H.anvil+.03*b-110-r*.35,r,r*rand(.85,1.1),r*.8,parts.still,-.85,yaw(rand(0,6.3)),grey(rand(.28,.38),cyan),.55);
  }
  backToFront();
  // ---- Updraft tower: cauliflower lobes rising into the anvil, and the overshooting top ----
  begin('tower',[meso[0],meso[1],z0+850]);
  for(let i=0;i<70;i++){
    const z=z0+rand(480,1150),[cx,cy]=towerAxis(z),a=rand(0,6.3),r=rand(0,320);
    put(cx+r*Math.cos(a),cy+r*Math.sin(a),z,rand(220,300),rand(220,300),rand(130,200),parts.still,0,yaw(a),grey(rand(.24,.30),storm),.75);
  }
  // Each lobe is a cluster of splats on a dome: lit where its surface faces up, shadowed under it.
  const lobe=(cx,cy,cz,L,n,bright,outward)=>{
    for(let k=0;k<n;k++){
      const az=rand(0,6.3),el=Math.asin(rand(-.45,1)),dir=[Math.cos(el)*Math.cos(az),Math.cos(el)*Math.sin(az),Math.sin(el)];
      const up=Math.max(-1,Math.min(1,.85*dir[2]+.25)),f=rand(.55,.95),s=L*rand(.42,.62);
      const shade=up>0?.55+.45*up:.55+.3*up;
      put(cx+dir[0]*L*f+outward[0]*L*.2,cy+dir[1]*L*f+outward[1]*L*.2,cz+dir[2]*L*f*.8,s*1.1,s,s*.8,parts.still,up,yaw(az),
        grey(bright*shade*rand(.92,1.06),storm),.72);
    }
  };
  for(let i=0;i<90;i++){
    const z=z0+480+690*Math.pow(rand(0,1),.8),[cx,cy]=towerAxis(z);
    const radius=540-.15*(z-z0-480),a=rand(0,6.3),L=rand(120,200),r=radius-L*.3;
    lobe(cx+r*Math.cos(a),cy+r*Math.sin(a),z,L,12,rand(.5,.62),[Math.cos(a),Math.sin(a)]);
  }
  for(let i=0;i<9;i++){
    const [cx,cy]=towerAxis(z0+H.top),a=rand(0,6.3),r=230*Math.sqrt(rand(0,1)),dome=Math.sqrt(Math.max(0,1-(r/300)**2));
    lobe(cx+r*Math.cos(a),cy+r*Math.sin(a),z0+H.anvil+110+170*dome,rand(90,140),16,rand(.6,.7),[Math.cos(a),Math.sin(a)]);
  }
  backToFront();
  // ---- Striated mesocyclone: helical bands around the rotating updraft ----
  begin('mesocyclone',[meso[0],meso[1],z0+400]);
  for(let i=0;i<70;i++){
    const a=rand(0,6.3),r=rand(0,700);
    put(meso[0]+r*Math.cos(a),meso[1]+r*Math.sin(a),z0+rand(300,480),rand(200,260),rand(200,260),rand(80,110),parts.mesocyclone,0,yaw(a),
      grey(rand(.18,.22),storm),.8);
  }
  const bands=9;
  for(let k=0;k<bands;k++){
    // The bands climb as a corkscrew: each turn of a band rises by a band's height.
    const zk=z0+H.base+12+k*(H.bands-H.base)/bands,radius=930-k*48,pitch=(H.bands-H.base)/bands;
    const around=Math.round(6.283*radius/55);
    for(let j=0;j<around;j++){
      const a=6.283*(j+rand(-.3,.3))/around;
      const wave=16*Math.sin(a+k*.9)+8*Math.sin(2*a+k*1.7)+pitch*(a/6.283-.5);
      const r=radius+rand(-25,15),x=meso[0]+r*Math.cos(a),y=meso[1]+r*Math.sin(a),z=zk+wave;
      const q=yaw(a+Math.PI/2),light=(.92+.16*Math.sin(3*a+k))*rand(.94,1.06);
      // Each band: a bulging lit upper lip, a shadowed belly, and a dark groove under it.
      put(x,y,z+9,rand(60,85),rand(28,40),rand(9,13),parts.mesocyclone,.6,q,grey(.40*light,storm),.75);
      put(x,y,z-6,rand(60,85),rand(32,44),rand(11,15),parts.mesocyclone,-.1,q,grey(.27*light,storm),.78);
      const rg=r-30;
      put(meso[0]+rg*Math.cos(a),meso[1]+rg*Math.sin(a),z-19,rand(55,80),rand(30,40),rand(9,12),parts.mesocyclone,-.5,q,grey(.18*light,storm),.85);
    }
  }
  // ---- Updraft base: the flat dark underside, with spiral banding seen from below ----
  begin('base',[meso[0],meso[1],z0+H.base]);
  for(let i=0;i<620;i++){
    const a=rand(0,6.3),r=930*Math.sqrt(rand(0,1)),x=meso[0]+r*Math.cos(a),y=meso[1]+r*Math.sin(a);
    if(Math.hypot(x-wall[0],y-wall[1])<130)continue;
    const spiral=.74+.45*Math.pow(.5+.5*Math.sin(3*a+4.5*Math.log(1+r/60)),2),edge=r/930,s=rand(110,160);
    // Soft, rounded lumps hanging at slightly different heights: their flanks catch a little
    // more of the light from the side than their dark bellies.
    put(x,y,z0+H.base-8*edge+rand(-16,8),s*1.3,s,rand(22,36),parts.mesocyclone,rand(-.95,-.6),yaw(a+Math.PI/2+.5),
      grey(.19*rand(.85,1.15)*spiral,storm),.7*(1-.45*edge*edge*edge));
  }
  // ---- Wall cloud: a lowered, faster turning block under the updraft ----
  begin('wallCloud',[wall[0],wall[1],z0+(H.wall+H.base)/2]);
  for(let i=0;i<40;i++){
    const a=rand(0,6.3),r=rand(0,120);
    put(wall[0]+r*Math.cos(a),wall[1]+r*Math.sin(a),z0+rand(H.wall+30,H.base-15),rand(90,120),rand(90,120),rand(40,55),parts.wallCloud,0,yaw(a),grey(.16,storm),.85);
  }
  for(let k=0;k<6;k++){
    // Stacked rings: the wall cloud's ragged, terraced sides.
    const zk=z0+H.wall+10+k*(H.base-H.wall)/6,radius=140+k*10;
    const around=Math.round(6.283*radius/26);
    for(let j=0;j<around;j++){
      const a=6.283*(j+rand(-.3,.3))/around,r=radius+rand(-14,8),wave=7*Math.sin(2*a+k)+5*Math.sin(5*a+2*k);
      const q=yaw(a+Math.PI/2),light=rand(.9,1.1);
      put(wall[0]+r*Math.cos(a),wall[1]+r*Math.sin(a),zk+wave+5,rand(26,36),rand(15,20),rand(7,10),parts.wallCloud,.5,q,grey(.29*light,storm),.8);
      put(wall[0]+(r-12)*Math.cos(a),wall[1]+(r-12)*Math.sin(a),zk+wave-6,rand(26,36),rand(15,20),rand(8,11),parts.wallCloud,-.4,q,grey(.19*light,storm),.85);
    }
  }
  for(let i=0;i<240;i++){
    const a=rand(0,6.3),r=155*Math.sqrt(rand(0,1)),s=rand(35,55);
    const spiral=.7+.6*Math.pow(.5+.5*Math.sin(2*a+3.5*Math.log(1+r/25)),2);
    put(wall[0]+r*Math.cos(a),wall[1]+r*Math.sin(a),z0+H.wall+rand(0,8),s*1.15,s,rand(9,14),parts.wallCloud,-.95,yaw(a+Math.PI/2),grey(.15*spiral,storm),.85);
  }
  // Ragged fragments hanging from its underside, a tail cloud reaching to the rain,
  // and the shelf and scud of the inflow on the storm's right flank.
  begin('scud',[wall[0],wall[1],z0+H.wall],2600);
  for(let i=0;i<260;i++){
    const a=rand(0,6.3),r=165*Math.sqrt(rand(.05,1)),s=rand(12,26);
    put(wall[0]+r*Math.cos(a),wall[1]+r*Math.sin(a),z0+H.wall-rand(5,30),s*1.3,s,s*.55,parts.scud,-.6,yaw(a+Math.PI/2),grey(rand(.22,.32),storm),rand(.35,.6));
  }
  const tail=[rainCentre[0]-wall[0],rainCentre[1]-wall[1]],tailLength=Math.hypot(...tail);
  for(let i=0;i<220;i++){
    const f=rand(.25,.8),side=rand(-90,90),x=wall[0]+tail[0]*f-tail[1]/tailLength*side,y=wall[1]+tail[1]*f+tail[0]/tailLength*side;
    const s=rand(18,40);
    put(x,y,z0+H.wall+20+70*f+rand(-12,12),s*1.6,s,s*.5,parts.scud,-.3,yaw(Math.atan2(tail[1],tail[0])+rand(-.3,.3)),grey(rand(.26,.36),storm),rand(.3,.5));
  }
  for(let i=0;i<420;i++){
    const a=Math.atan2(Rt[1],Rt[0])+rand(-1.5,1.1),r=rand(260,980),x=wall[0]+r*Math.cos(a),y=wall[1]+r*Math.sin(a);
    const s=rand(16,40);
    put(x,y,z0+rand(120,215),s*1.5,s,s*.55,parts.scud,-.4,yaw(a+Math.PI/2+rand(-.4,.4)),grey(rand(.28,.4),storm),rand(.3,.55));
  }
  // ---- The funnel: a coarse cone for distant eyes, then the fine funnel near ----
  const funnelAnchor=[tornadoSite.x+topOffset[0]/2,tornadoSite.y+topOffset[1]/2,z0+funnel.height/2];
  // The condensation funnel takes the grey of the storm above it; from about a third of its
  // height down it turns earthy brown-grey with the soil it draws up from the savanna.
  // The fine funnel has a dense core, a shell and a thin, ragged sheath that softens its edge.
  const soil=[.42,.35,.26];
  const funnelSplats=(n,fine)=>{
    for(let i=0;i<n;i++){
      // Splats store (height fraction, angle, radius fraction) and sizes relative to the local radius.
      const h=rand(0,1),k=rand(0,1),sheath=fine&&k<.22,shell=fine&&!sheath&&k<.62;
      const rr=sheath?rand(1.02,1.3):shell?rand(.88,1.03):rand(0,.85);
      const dusty=Math.pow(Math.max(0,1-h/.32),1.4)*rand(.8,1.05),v=(sheath?rand(.23,.29):shell?rand(.21,.27):fine?rand(.15,.20):rand(.16,.21))*(1+.15*h);
      const tone=grey(v,storm),earth=scaled(soil,rand(.75,1)*(sheath?.95:.8));
      const rgb=tone.map((c,j)=>Math.min(.95,c+(earth[j]-c)*Math.min(.9,dusty)));
      const size=fine?(sheath?[.55,.3,.5]:shell?[.42,.16,.32]:[.45,.4,.36]):[.75,.6,.6];
      const alpha=fine?(sheath?rand(.16,.26):shell?rand(.42,.55):rand(.7,.82)):.85;
      raw([h,rand(0,6.2832),rr,alpha,...size.map(c=>c*rand(.85,1.15)),parts.funnel+.5,1,0,0,0,...rgb,rand(0,.999)]);
    }
    segment.radius=Math.max(segment.radius,funnel.height/2+funnel.crown*1.3+60);
  };
  // The dust whirled round the foot: brown-grey soil in the storm's light, rising, spreading
  // and thinning out into the funnel's dusty foot.
  const dustSplats=(n,big)=>{
    for(let i=0;i<n;i++){
      const dark=rand(0,1)<.35,mud=dark?[.28,.25,.21]:[.42,.37,.30];
      const ash=rand(.2,.45),bright=rand(.88,1.1),rgb=mud.map(c=>(c+(.26-c)*ash)*bright);
      const s=big?rand(6,11):rand(4,8);
      raw([rand(0,1),rand(0,6.2832),Math.pow(rand(0,1),.7)*(big?.75:1.15)+.06,big?rand(.24,.34):rand(.16,.32),s,s*rand(.8,1.1),s*rand(.6,.9),parts.debrisCloud+.5,1,0,0,0,...rgb,rand(0,.999)]);
    }
    segment.radius=170;
  };
  begin('funnel',funnelAnchor,Infinity,1300);funnelSplats(420,false);
  begin('dust',[tornadoSite.x,tornadoSite.y,z0+30],Infinity,1300);dustSplats(220,true);
  begin('funnelFine',funnelAnchor,1700);funnelSplats(2800,true);
  // ---- Debris: the whirling cloud of soil at the foot and what it throws up ----
  begin('debrisCloud',[tornadoSite.x,tornadoSite.y,z0+30],1700);dustSplats(2200,false);
  begin('debris',[tornadoSite.x,tornadoSite.y,z0+70],1100);
  for(let i=0;i<900;i++){
    const kind=rand(0,1),rgb=kind<.55?[.15,.12,.10]:kind<.85?[.19,.21,.12]:[.42,.36,.28];
    const s=rand(.15,.5);
    raw([rand(0,1),rand(0,6.2832),rand(4,30),.95,s*rand(1,2),s,s*rand(.4,1),parts.debris+.5,1,0,0,0,...rgb.map(c=>c*rand(.8,1.2)),rand(0,.999)]);
  }
  segment.radius=200;
  // Every splat lies within reach of its segment's anchor, whatever the shader does with it.
  for(const s of segments)s.radius+=40;
  const across=data.slice(0,16*count);
  for(const s of segments)if(s.sorted)sortFrom(across,s,westView);
  const records=new Float32Array(32*count);
  records.set(data.subarray(0,16*count));records.set(across,16*count);
  return {records,count,stored:2*count,segments,pieces,groundZ};
}

// The rise of the land between the eye and the storm, for eyes more than 1400 m from
// the tornado: at 16 bearings across the storm's foot and its rain, the tangent of the
// steepest sightline over the land from 20 m out to 150 m short of the tornado. Measured again
// only when the eye or the storm has moved 15 m. surface(x,y): height of the ground;
// shift: how far the storm has moved from its birthplace.
export function makeHorizon(surface){
  const values=new Float32Array(16),span=[0,0,0];
  let last=null;
  return (eye,shift=[0,0])=>{
    const tx=tornadoSite.x+shift[0],ty=tornadoSite.y+shift[1];
    const d=Math.hypot(eye[0]-tx,eye[1]-ty);
    if(d<1400){span[2]=0;last=null;return {values,span}}
    if(last&&Math.hypot(eye[0]-last[0],eye[1]-last[1],eye[2]-last[2])+Math.hypot(tx-last[3],ty-last[4])<15)return {values,span};
    last=[...eye,tx,ty];
    const mx=(tx+rainCentre[0]+shift[0])/2,my=(ty+rainCentre[1]+shift[1])/2,dm=Math.hypot(mx-eye[0],my-eye[1]);
    const half=Math.asin(Math.min(1,1300/dm)),centre=Math.atan2(my-eye[1],mx-eye[0]),reach=d-150;
    for(let k=0;k<16;k++){
      const a=centre-half+2*half*k/15,cx=Math.cos(a),cy=Math.sin(a);
      let best=-1;
      for(let j=1;j<=48;j++){
        const r=20*Math.pow(reach/20,j/48);
        best=Math.max(best,(surface(eye[0]+cx*r,eye[1]+cy*r)-eye[2])/r);
      }
      values[k]=best;
    }
    span[0]=centre;span[1]=half;span[2]=1;
    return {values,span};
  };
}

// Uniform values for a frame: the weather sets how bright the storm is, how
// strongly it darkens its surroundings and the colour of the air. shift: how far
// the storm has moved from its birthplace, and its cloud has risen with the land.
export function supercellUniforms(seconds,eye,weather,groundZ,shift=[0,0,0]){
  const g=gloomAt(eye[0],eye[1],shift),flash=stormFlash(seconds,groundZ+shift[2]);
  flash.x+=shift[0];flash.y+=shift[1];
  const night=weather==='night',storm=weather==='storm',snow=weather==='snow';
  const light=night?1:storm?.62:snow?.95:1,strength=night?.55:storm?.75:snow?.9:1;
  const day=[.70,.75,.78],dark=[.24,.29,.28];
  const haze=night?[.025,.035,.05]:storm?[.22,.25,.27]:snow?[.66,.69,.72]:day.map((c,i)=>c+(dark[i]-c)*.75*g);
  const sky=night?[.012,.016,.022]:storm?[.09,.11,.115]:snow?[.30,.34,.34]:[.13,.165,.16];
  return {light:[light,strength,g,flash.pulse>.01?flash.pulse:0],flash:[flash.x,flash.y,flash.z,flash.pulse>.01?flash.bolt:-1],haze,sky,
    on:Math.hypot(eye[0]-gloomCentre[0]-shift[0],eye[1]-gloomCentre[1]-shift[1])<9000};
}

const f=v=>v.toFixed(3);
// GLSL: placing the storm's splats (placeStorm), their colour (cellColour) and
// the dark the storm casts on everything else (cellGloom).
export const supercellShader=`
uniform vec4 cellLight;   // x: light on the storm, y: strength of its dark, z: dark at the eye, w: lightning
uniform vec4 cellFlash;   // xyz: where it flashes, w: the bolt that strikes (-1 none)
uniform vec3 cellHaze,cellSky;
uniform bool cellOn;
const vec2 cellT=vec2(${f(tornadoSite.x)},${f(tornadoSite.y)}),cellM=vec2(${mesoCentre.map(f)}),cellW=vec2(${wallCentre.map(f)});
const vec2 cellC=vec2(${rainCentre.map(f)}),cellG=vec2(${gloomCentre.map(f)}),cellF=vec2(${F.map(f)});
uniform float cellZ;
// The storm on its way (storm-track.js): cellShift xy how far it has moved from its
// birthplace, z how far its cloud has risen with the land; cellFoot the tornado's
// foot now (xy) and the ground there (z); cellLife how strong it is (0 lifted, 1 full).
uniform vec3 cellShift,cellFoot;
uniform float cellLife;
// The rise of the land between a distant eye and the storm: the tangent of the highest
// sightline over it at 16 bearings, xy: centre and half width of the fan, z: on.
uniform float cellRidge[16];
uniform vec3 cellRidgeSpan;
vec3 cellWorld,cellNormal=vec3(0,0,1);
float cellSunlit=.3;
int cellPart=0;
// How far a sight line points at the storm: 1 within the angle its deck takes up as seen from
// the eye (or anywhere under the deck), falling off beside it.
float cellToward(vec2 from,vec2 along,vec2 centre){
  vec2 to=centre-from;float far=length(to);
  if(far<1900.)return 1.;
  float rim=sqrt(1.-1900.*1900./(far*far));
  return smoothstep(rim-.24,rim+.02,dot(normalize(along+vec2(1e-6,0.)),to/far));
}
float cellGloomAt(vec2 xy){float d=max(0.,distance(xy,cellG+cellShift.xy)-${gloomInner}.);return exp(-d*d/${gloomFade*gloomFade}.);}
// Turned by a about the vertical, after pitching the local x axis up by tilt.
vec4 cellYaw(float a,float tilt){
  float cy=cos(.5*a),sy=sin(.5*a),cb=cos(-.5*tilt),sb=sin(-.5*tilt);
  return vec4(cy*cb,-sy*sb,cy*sb,sy*cb);
}
vec4 cellTurn(float a,vec4 q){
  vec4 t=vec4(cos(.5*a),0.,0.,sin(.5*a));
  return vec4(t.x*q.x-t.w*q.w,t.x*q.yzw+q.x*t.yzw+cross(t.yzw,q.yzw));
}
vec2 cellSpin(vec2 xy,vec2 centre,float a){
  vec2 d=xy-centre;float c=cos(a),s=sin(a);
  return centre+vec2(c*d.x-s*d.y,s*d.x+c*d.y);
}
// The funnel's axis at height fraction h, as tornadoAxis() in supercell.js, from the
// tornado's foot now up to the wall cloud riding over the land.
vec3 cellAxis(float h,float t){
  vec2 base=cellFoot.xy+6.*vec2(sin(.05*t),cos(.037*t+1.));
  vec2 top=cellFoot.xy+vec2(${topOffset.map(f)})+10.*vec2(sin(.031*t+2.),cos(.043*t));
  vec2 b=vec2(${bow.map(f)})+14.*vec2(cos(.07*t),sin(.05*t+.6));
  float kink=14.*h*(1.-h);
  return vec3(mix(base,top,h)+sin(3.14159*h)*b+kink*vec2(sin(7.*h-1.1*t),cos(6.*h-.9*t)),mix(cellFoot.z,cellZ+cellShift.z+${f(funnel.height)},h));
}
// A weakening tornado thins as well.
float cellRadius(float h,float t){return ${f(funnel.foot)}*exp(${f(Math.log(funnel.crown/funnel.foot))}*h)*(1.+.06*sin(.4*t+5.*h))*(.55+.45*cellLife);}
// Puts one splat of the storm in place for this frame: where the part moves it,
// as sky (eye-centred, painted behind the land) in the sky pass and as world
// in the volume passes, each with its share by the distance from the eye.
void placeStorm(inout vec4 p,inout vec4 s,inout vec4 q,inout vec4 surface){
  int part=int(floor(s.w));
  float up=(fract(s.w)-.5)/.45,t=seconds,seed=fract(surface.a);
  cellPart=part;
  vec3 at=p.xyz;
  vec2 axis=part==1?cellM:part==2||part==3?cellW:part==4?cellC:cellM+cellF*.32*max(0.,at.z-cellZ-450.);
  cellSunlit=part==0?(at.z>cellZ+${(cellHeights.anvil-80).toFixed(1)}?1.:.55):part==1?.3:.18;
  if(part==0){
    // Anvil and tower barely move; their lobes swell and shrink a little.
    s.xyz*=1.+.05*sin(.11*t+seed*40.);
  }else if(part==1||part==2){
    // The mesocyclone turns once in about four minutes, the wall cloud in ninety seconds.
    float a=(part==1?.026:.07)*t;
    at.xy=cellSpin(at.xy,axis,a);q=cellTurn(a,q);
  }else if(part==3){
    float a=9./(distance(at.xy,axis)+60.)*t;
    at.xy=cellSpin(at.xy,axis,a);q=cellTurn(a,q);
    at.z+=5.*sin(.2*t+seed*40.);s.xyz*=1.+.15*sin(.3*t+seed*20.);
  }else if(part==4){
    // Rain curtains drift and thin out by turns.
    at.xy+=normalize(at.xy-axis+.01)*12.*sin(.05*t+seed*6.3);
    p.w*=.8+.2*sin(.6*t+seed*30.);
  }else if(part==5){
    // The funnel: every splat circles the bending axis at its own height, faster near
    // the core (angular speed ~ 1/r), and is drawn up the funnel, which widens as it rises;
    // bands of cloud run up it.
    float h=fract(p.x+(.010+.008*seed)*t),rr=p.z,R=cellRadius(h,t);
    float th=p.y+${f(funnel.speed)}/(R*rr+2.)*t;
    vec3 c=cellAxis(h,t);
    at=c+vec3(cos(th),sin(th),0.)*R*rr;
    s.xyz*=R;
    q=cellYaw(th+1.5708,.4);
    // Bands of cloud running up it, and ragged, turbulent patches that turn with the air.
    surface.rgb*=(.80+.30*(.5+.5*sin(40.*h-2.4*t+seed*2.+3.*rr)))
      *(.84+.32*(.5+.5*sin(3.*th+17.*h+seed*9.))*(.5+.5*sin(5.*th-23.*h+1.7*t)));
    p.w*=smoothstep(0.,.04,h)*(1.-smoothstep(.9,1.,h));
    // A weakening tornado ropes out and draws its funnel up into the cloud.
    p.w*=smoothstep(-.15,0.,h-1.15*(1.-min(1.,1.6*cellLife)));
    axis=c.xy;up=0.;
  }else if(part==6){
    // The debris cloud: soil whirled round the foot, faster near the core, rising and
    // spreading, then gone.
    float rate=.06+.06*seed,ph=fract(p.x+rate*t);
    // Ragged: each splat its own height and reach, the low ones spreading wide over the ground.
    float r=p.z*28.*(.6+.9*ph)*(.8+.5*fract(seed*13.)),z=pow(ph,1.6)*(8.+30.*fract(seed*7.));
    vec2 c=cellAxis(min(.2,z/${f(funnel.height)}),t).xy;
    float th=p.y+22./(r+5.)*t+2.*ph;
    at=vec3(c+vec2(cos(th),sin(th))*r,cellFoot.z+z+1.5);
    s.xyz*=.6+1.5*ph;
    p.w*=smoothstep(0.,.1,ph)*(1.-smoothstep(.55,1.,ph))*smoothstep(.2,.6,cellLife);
    q=cellYaw(th+1.5708,0.);axis=c;up=.2;
  }else if(part==7){
    // Debris: carried up in a spiral, flung out at the top and falling back.
    float rate=1./(6.+8.*fract(seed*13.)),ph=fract(p.x+rate*t);
    float rise=min(ph/.78,1.),fling=max(0.,(ph-.78)/.22);
    float H=40.+110.*fract(seed*29.),r=p.z*(1.+1.4*rise)+30.*fling;
    float th=p.y+20./(p.z+3.)*t+5.*ph;
    vec2 c=cellAxis(min(.5,H*rise/${f(funnel.height)}),t).xy;
    at=vec3(c+vec2(cos(th),sin(th))*r,cellFoot.z+.5+H*rise*rise*(3.-2.*rise)*(1.-fling*fling));
    p.w*=smoothstep(0.,.04,ph)*(1.-smoothstep(.94,1.,ph))*smoothstep(.3,.7,cellLife);
    q=cellYaw(th*3.+seed*20.,th*2.+seed*9.);axis=c;up=0.;
  }else{
    // A lightning bolt shows only while it strikes.
    p.w*=float(part-8)==cellFlash.w?min(1.,cellLight.w*1.6):0.;
  }
  // Everything laid at the storm's birthplace travels with it; the funnel and the
  // debris already stand at the tornado's foot.
  if(part<5||part>=8){at+=cellShift;axis+=cellShift.xy;}
  if(pass==0&&part>=4&&cellRidgeSpan.z>.5){
    // Seen from afar, painted over the distant land: hidden below the land in between.
    vec3 v=at-eye;
    float l=max(length(v.xy),1.),da=atan(sin(atan(v.y,v.x)-cellRidgeSpan.x),cos(atan(v.y,v.x)-cellRidgeSpan.x));
    float i=clamp((da/cellRidgeSpan.y*.5+.5)*15.,0.,15.);
    int k=min(int(i),14);
    float ridge=mix(cellRidge[k],cellRidge[k+1],i-float(k)),rise=.5*max(s.z,.5)/l;
    p.w*=smoothstep(ridge-rise,ridge+rise,v.z/l);
  }
  vec2 outward=at.xy-axis;
  cellNormal=length(outward)>.01?normalize(vec3(normalize(outward)*sqrt(max(0.,1.-up*up)),up)):vec3(0,0,1);
  cellWorld=at;
  float d=distance(at,eye);
  // Whirled soil and debris the eye is inside would only veil the picture.
  if(part==6||part==7)p.w*=smoothstep(1.2,3.5,d/max(s.x,.5))*(part==7?smoothstep(12.,30.,d):1.);
  float near=1.-smoothstep(${cellSplit-50}.,${cellSplit+50}.,d);
  p.w*=pass==0?1.-near:near;
  // Cloud, rain and dust have no surface: they stay out of the reference depth of the volume.
  // As a surface their dense cores would cut hard-edged ovals into the soft blend, and the
  // composite would haze and shade those ovals by their depth (cellColour hazes the storm).
  if(pass==1)p.w=0.;
  p.xyz=pass==0?at-eye:at;
  s.w=pass==0?2.:0.;
  surface.a=0.;
}
// The colour of a splat of the storm: daylight dimmed under its own cloud, airlight
// over the distance, and lightning from inside.
vec3 cellColour(vec3 albedo,vec3 lamp){
  if(cellPart>=8)return albedo*1.6;
  vec3 sun=normalize(sunDirection);
  float direct=max(0.,dot(cellNormal,sun))*cellSunlit,skylight=.5+.5*cellNormal.z;
  // With the light model on, in the light of the hour (lighting.js): at a low sun the storm
  // darkens with the land and its sunlit tops take the sun's colour; at noon as before.
  vec3 ambient=vec3(1),sunlight=vec3(1.,.95,.86);
  if(litSwitch.x>.5&&!night){
    ambient=pow(max(litSky+litSun*max(sun.z,0.),vec3(0))/max(.01,litLevel.x),vec3(1./2.2));
    sunlight=pow(max(litSun,vec3(0))/max(.01,litLevel.x),vec3(1./2.2));
  }
  vec3 c=albedo*((vec3(.36,.39,.40)+vec3(.24,.27,.29)*skylight)*ambient+sunlight*direct)*cellLight.x*(cellPart==6?.75:1.);
  if(night)c=albedo*vec3(.030,.038,.052);
  float d=distance(cellWorld,eye);
  c=mix(c,cellHaze,(1.-exp(-d/14000.))*(cellPart>=5?.5:1.));
  if(cellLight.w>.002){
    float k=exp(-distance(cellWorld,cellFlash.xyz)/420.);
    c+=vec3(.75,.80,.95)*cellLight.w*(1.7*k+.08)*(.35+albedo.g);
  }
  return c+lamp*(night?2.4:.8);
}
// What the storm does to every other splat: under it and in the shadow of its anvil
// the land turns dark and greenish grey; the sky towards it darkens where a
// sightline meets the height of its base near the storm, and the sun, fair-weather
// clouds and stars vanish there; lightning lights both.
void cellGloom(inout vec4 pigment,vec3 world,vec3 delta,bool sky,int m,vec3 lamp){
  if((m>=M_tailLampLens&&m<=M_brakeGlow)||m==M_trafficTailLamp||m==M_trafficHeadlamp||(m>=M_lightningBolt&&m<=M_lightningBolt2)
    ||(m>=M_streetlampBulb&&m<=M_streetlampGlow)||(m>=M_beaconLamp&&m<=M_aviationLight))return;
  float g;vec3 dark,v=normalize(delta);
  if(sky){
    float reach=min(${cellHeights.base}./max(v.z,.0001),9000.);
    g=cellGloomAt(eye.xy+v.xy*reach);
    // The foot of the sky behind the storm is in its shade as well: no bright slit under the deck.
    g=max(g,cellToward(eye.xy,v.xy,cellG+cellShift.xy)*(1.-smoothstep(.03,.16,v.z)));
    if(m>=M_sunDisc&&m<=M_cirrus||m==M_star)pigment.a*=1.-g;
    dark=cellSky*mix(2.3,1.,smoothstep(0.,.45,v.z));
  }else{
    vec3 sun=normalize(sunDirection);
    g=max(cellGloomAt(world.xy),.85*cellGloomAt(world.xy+sun.xy/max(.3,sun.z)*700.));
    float l=dot(pigment.rgb,vec3(.27,.58,.15));
    dark=mix(pigment.rgb,vec3(l),.4)*vec3(.34,.40,.37);
  }
  g*=cellLight.y;
  pigment.rgb=mix(pigment.rgb,dark,g);
  if(!sky)pigment.rgb+=lamp*g*.9;
  if(cellLight.w>.002){
    float k=sky?.06+.6*pow(max(0.,dot(v,normalize(cellFlash.xyz-eye))),6.):.9*exp(-distance(world,cellFlash.xyz)/650.);
    pigment.rgb+=vec3(.62,.67,.80)*cellLight.w*k*max(g,.2);
  }
}`;
