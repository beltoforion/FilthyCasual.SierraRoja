// Engine demo without any game code: a splat planet under a red star, with a
// moon and a lit probe as moving splat groups.
import {makeSplatRenderer} from '../engine/renderer.js';
import {standardHooks,setEnvironment,types,materials} from '../engine/standard.js';
import {makePoseTable} from '../engine/groups.js';
import {nearestLights,setLights} from '../engine/lights.js';
import {writeSplat,towards} from '../engine/splat-format.js';
import {lookAt} from '../engine/camera.js';

const radius=100,surfaceSplats=70000,hazeSplats=5000,stars=1800,moonSplats=5000,probeSplats=24;
const moonRadius=13,moon=0,probe=1;   // pose numbers of the two moving groups
const sun=normalise([-.74,-.52,.42]);

function normalise(v){const l=Math.hypot(...v);return v.map(n=>n/l)}
// Deterministic pseudo-random numbers in [0,1).
function random(seed){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
// Smooth value noise on the unit sphere from a few random plane waves.
function makeRelief(seed,waves){
  const next=random(seed),list=[];
  for(let i=0;i<waves;i++){
    const dir=normalise([next()-.5,next()-.5,next()-.5]),frequency=1.5+next()*7;
    list.push({dir,frequency,phase:next()*6.283,weight:1/frequency});
  }
  const total=list.reduce((n,w)=>n+w.weight,0);
  return n=>list.reduce((sum,w)=>sum+w.weight*Math.sin(w.frequency*(n[0]*w.dir[0]+n[1]*w.dir[1]+n[2]*w.dir[2])+w.phase),0)/total;
}
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));

function build(records){
  const relief=makeRelief(7,22),stain=makeRelief(19,12),next=random(3);
  const spacing=Math.sqrt(4*Math.PI*radius*radius/surfaceSplats),golden=Math.PI*(3-Math.sqrt(5));
  let i=0;
  // Surface: flat discs on a Fibonacci lattice, lifted by the relief.
  for(let n=0;n<surfaceSplats;n++){
    const z=1-2*(n+.5)/surfaceSplats,r=Math.sqrt(1-z*z),a=n*golden;
    const normal=[r*Math.cos(a),r*Math.sin(a),z];
    const height=relief(normal),tone=stain(normal);
    const sea=height<-.08,ice=Math.abs(z)>.86+.05*tone;
    let colour=sea?mix([.05,.10,.16],[.10,.20,.25],clamp((height+.5)*2,0,1))
      :mix([.42,.25,.17],[.63,.47,.33],clamp(height*2.2+.4*tone+.3,0,1));
    if(ice)colour=[.80,.82,.84];
    const lift=sea?0:Math.max(0,height)*3.2;
    writeSplat(records,i++,{position:normal.map(v=>v*(radius+lift)),axes:[spacing*.86,spacing*.86,sea?.10:.22],
      rotation:towards(normal),colour:colour.map(v=>v*(.9+.2*next())),opacity:.97});
  }
  // A thin haze: large, faint splats above the surface.
  for(let n=0;n<hazeSplats;n++){
    const normal=normalise([next()-.5,next()-.5,next()-.5]);
    writeSplat(records,i++,{position:normal.map(v=>v*(radius+2.5+5*next())),axes:[7+6*next(),7+6*next(),1.4],
      rotation:towards(normal),colour:[.62,.50,.47],opacity:.045});
  }
  const world=i;
  // Moving groups, modelled around their own origin: a cratered moon and a glowing probe.
  const craters=makeRelief(31,16);
  const moonSpacing=Math.sqrt(4*Math.PI*moonRadius*moonRadius/moonSplats);
  for(let n=0;n<moonSplats;n++){
    const z=1-2*(n+.5)/moonSplats,r=Math.sqrt(1-z*z),a=n*golden,normal=[r*Math.cos(a),r*Math.sin(a),z];
    const shade=.42+.16*craters(normal)+.05*next();
    writeSplat(records,i++,{position:normal.map(v=>v*moonRadius),axes:[moonSpacing*.9,moonSpacing*.9,.08],
      rotation:towards(normal),colour:[shade,shade*.97,shade*.93],opacity:.97,type:types.group(moon)});
  }
  for(let n=0;n<probeSplats;n++){
    const offset=[next()-.5,next()-.5,next()-.5].map(v=>v*.9),size=.35+.5*next();
    writeSplat(records,i++,{position:offset,axes:[size,size,size],colour:[1,.93,.78],opacity:.5,
      type:types.group(probe),material:materials.glow});
  }
  const moving=i-world,fixed=i;
  // Backdrop: stars and the red star itself, placed around the eye.
  for(let n=0;n<stars;n++){
    const dir=normalise([next()-.5,next()-.5,next()-.5]),size=.8+2.4*next()**3,warmth=next();
    writeSplat(records,i++,{position:dir.map(v=>v*1500),axes:[size,size,size],
      colour:mix([.72,.80,1],[1,.86,.70],warmth),opacity:.35+.6*next(),type:types.backdrop});
  }
  for(const [size,opacity,colour] of [[260,.10,[.9,.22,.12]],[120,.30,[1,.36,.2]],[58,.98,[1,.72,.52]]])
    writeSplat(records,i++,{position:sun.map(v=>v*1400),axes:[size,size,size],colour,opacity,type:types.backdrop});
  return {world,moving,backdropAt:fixed,backdrop:i-fixed};
}

const canvas=document.querySelector('#scene');
try{
  const renderer=makeSplatRenderer(canvas,{hooks:standardHooks,capacity:surfaceSplats+hazeSplats+moonSplats+probeSplats+stars+3,extraTexels:4,
    stages:[{name:'sky',mode:'backdrop'}]});
  const counts=build(renderer.store.staging);
  renderer.store.commit();
  const poses=makePoseTable(renderer.store,renderer.helperTexel,2);
  poses.bind(renderer.shader);
  setEnvironment(renderer.shader,{sun,sunColour:[1.25,.62,.42],ambient:[.035,.04,.06]});
  document.querySelector('#facts').textContent=
    `${(counts.world+counts.moving+counts.backdrop).toLocaleString('en-US')} splats make up the scene under a red star. The moon and probe move as separate groups of splats. The probe carries a point light.`;

  const view={azimuth:-1.55,elevation:.28,distance:330,spin:true};
  let drag=null;
  canvas.addEventListener('pointerdown',e=>{drag=[e.clientX,e.clientY];view.spin=false;canvas.setPointerCapture(e.pointerId)});
  canvas.addEventListener('pointerup',()=>{drag=null});
  canvas.addEventListener('pointermove',e=>{
    if(!drag)return;
    view.azimuth-=(e.clientX-drag[0])*.006;
    view.elevation=clamp(view.elevation+(e.clientY-drag[1])*.006,-1.45,1.45);
    drag=[e.clientX,e.clientY];
  });
  canvas.addEventListener('wheel',e=>{e.preventDefault();view.distance=clamp(view.distance*Math.exp(e.deltaY*.001),125,900)},{passive:false});

  const sky=[{pass:0,batches:[{first:counts.backdropAt,count:counts.backdrop}]}];
  const volume=[{first:0,count:counts.world},
    {first:counts.world,count:counts.moving,bind:shader=>shader.uniform1i('batchGroup',0)}];
  // ?still renders a fixed view, for picture checks.
  const still=new URLSearchParams(location.search).has('still');
  let last=performance.now();
  const spinZ=angle=>[Math.cos(angle/2),0,0,Math.sin(angle/2)];
  function frame(now){
    if(view.spin&&!still)view.azimuth+=(now-last)*.00005;
    last=now;
    // The moon circles in the equatorial plane; the probe flies a low, tilted orbit.
    const t=still?12.7:now/1000,m=t*.05-1.1,o=t*.33;
    poses.set(moon,{position:[Math.cos(m)*175,Math.sin(m)*175,22*Math.sin(m*.7)],rotation:spinZ(t*.08)});
    const probeAt=[Math.cos(o)*109,Math.sin(o)*109*.62,Math.sin(o)*109*.78];
    poses.set(probe,{position:probeAt});
    poses.upload();
    const cameraAt=[Math.cos(view.azimuth)*Math.cos(view.elevation),Math.sin(view.azimuth)*Math.cos(view.elevation),Math.sin(view.elevation)].map(v=>v*view.distance);
    setLights(renderer.shader,nearestLights([{position:probeAt,reach:70,colour:[2.6,2.3,1.7]}],cameraAt));
    renderer.render({camera:lookAt(cameraAt,[0,0,0],.82),clear:[.012,.014,.022],content:{sky},volume,now});
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}catch(error){
  const box=document.querySelector('#error');
  box.style.display='grid';box.textContent=`The demo could not start. ${error.message}`;
  throw error;
}
