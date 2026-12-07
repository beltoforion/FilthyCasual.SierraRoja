import {random,rgb,shade,TAU} from './cloud.js';
import {westPortal,boreX,boreY,boreLength} from './yosemite-road.js';

export const rainInstances=25*25*14+25*25*9;
const cellWidth=490;
const strikeSites=[[61,52],[-68,-100],[32,142]];
export function lightning(seconds,x,y){
  const cycle=Math.floor(seconds/21),site=(cycle%3+3)%3;
  const start=21*cycle+3.1+2.7*(1+Math.sin(2.48*cycle)),age=seconds-start;
  const pulse=age<0?0:Math.min(1,Math.exp(-55*age)+.85*Math.exp(-65*Math.abs(age-.14))+.50*Math.exp(-23*Math.abs(age-.31)));
  const [dx,dy]=strikeSites[site];
  const anchor=[Math.round((x-dx)/cellWidth)*cellWidth,Math.round((y-dy)/cellWidth)*cellWidth];
  return {cycle,site,start,pulse,anchor,position:[anchor[0]+dx,anchor[1]+dy]};
}
export function addNightStars(sky){
  const rand=random(82915);
  // Stars lie behind the cloud field. Their sizes vary in angular rather than world units.
  for(let i=0;i<1150;i++){
    const az=rand(0,TAU),elev=Math.asin(rand(.045,1)),r=1080*Math.cos(elev);
    const size=rand(.38,1.21),c=i%7===0?rgb('f2d3ab'):rgb('b5c8e6');
    sky.add(r*Math.sin(az),r*Math.cos(az),1080*Math.sin(elev),size,size,size,c,0,rand(.48,.98),1,0,0,86);
  }
}

export function addWeatherSky(sky){
  const rand=random(991635),scud=random(18026),under=rgb('222936'),crown=rgb('515b67'),shaft=rgb('485460');
  for(let bank=0;bank<58;bank++){
    const a=rand(0,TAU),r=Math.sqrt(rand(0,1)),x=231*r*Math.cos(a),y=238*r*Math.sin(a);
    const base=46+16*r+rand(-5.4,6.6),size=rand(18,39);
    for(let i=0;i<20;i++){
      const dir=rand(0,TAU),s=rand(0,1.15)*size,px=x+Math.cos(dir)*s,py=y+Math.sin(dir)*s;
      const up=rand(0,1),h=22+37*(1-r*r);
      sky.add(px,py,base+h*up,size*rand(.55,1.02),size*rand(.49,.90),7+15*up,
        shade(up>.58?crown:under,rand(.78,1.08)),dir,rand(.48,.83),1,0,0,80);
    }
    // Pendant scud hangs in lobes along the underside of the storm shelf.
    // Separate shafts descend through irregular gaps in these moving volumes.
    for(let n=0;n<12;n++){
      const along=scud(-1.6,1.6)*size,across=scud(-.43,.43)*size;
      const px=x+.81*along-.58*across,py=y+.58*along+.81*across;
      const weight=.52+.48*Math.cos(along/size),z=base-scud(1.0,8.)*weight;
      sky.add(px,py,z,scud(6,14),scud(5,11),scud(3.2,9.1)*weight,
        shade(n%4?under:crown,scud(.85,1.16)),.61,scud(.53,.87),1,0,0,80);
    }
    if(bank%3!==0)for(let k=0;k<12;k++){
      const z=rand(14,47);
      sky.add(x+rand(-15,15),y+rand(-12,12),z,rand(10,21),rand(8,19),rand(21,35),shaft,
        -.41,.13+.10*(1-r),1,-.28,.07,81);
    }
  }
  for(const [index,[cx,cy]] of strikeSites.entries()){
    let p=[cx-14,cy+4,84];
    for(let j=0;j<20;j++){
      const q=[p[0]+rand(-2.2,4.0),p[1]+rand(-2.3,1.9),p[2]-rand(3.4,4.9)];
      sky.stroke(p,q,.32,rgb('edeeff'),.99,82+index);
      sky.stroke(p,q,1.1,rgb('b5cafa'),.28,82+index);
      if(j%5===1){
        let twig=p;
        for(let k=0;k<4;k++){
          const tip=[twig[0]+rand(1.7,4.2),twig[1]+rand(-1.9,1.4),twig[2]-rand(1.5,4.3)];
          sky.stroke(twig,tip,.17,rgb('d8e6ff'),.87,82+index);twig=tip;
        }
      }
      p=q;
    }
  }
}

// Horizontal drift of the near rain and snow in m/s (world x east, y north); the
// compass rose in the HUD shows the same wind (compass.js).
export const rainWind=[8.7,-3.1],snowWind=[1.3,-.6];
// The rain of a shower in fair weather (showers.js) slants with the wind that moves the
// clouds, and falls only where the shower's map says it rains (showerAt, per drop).
export const showerRainWind=[5.7,1.76];

export const rainShader=`
uniform vec2 boreRoof;
// The eye's own speed through the air (m/s) when it flies (plane.js): rain and snow streak past.
uniform vec3 planeAir;
uniform vec3 lightningAnchor;
uniform bool night;
// x: how much snow lies (0 bare, 1 fully covered), y: how hard it is snowing now.
uniform vec2 snow;
const float cloudPeriod=${cellWidth}.;
vec3 strikeCenter(){
  const vec2 sites[3]=vec2[3](${strikeSites.map(s=>'vec2('+s.join(',')+')').join(',')});
  return lightningAnchor+vec3(sites[int(storm.z)],37.);
}
bool underBore(vec3 at){
  vec2 rel=at.xy-vec2(${westPortal[0]},${westPortal[1]});
  vec2 axis=vec2(${boreX},${boreY});
  float s=dot(rel,axis),u=dot(rel,vec2(-axis.y,axis.x));
  return s>=0.&&s<=${boreLength}&&abs(u)<5.48&&at.z<mix(boreRoof.x,boreRoof.y,s/${boreLength})+6.6;
}
void growRain(int id,inout vec4 p,inout vec4 s,inout vec4 q,inout vec4 material){
  bool far=id>=8750;int slot=far?id-8750:id;
  bool flakes=snow.y>.001;
  float spacing=far?(flakes?3.4:4.7):(flakes?1.25:1.75),vertical=far?(flakes?3.2:5.0):(flakes?1.5:2.5);
  vec3 lattice=vec3(spacing,spacing,vertical);
  // Snow sinks slowly and drifts with the wind; rain falls fast and slanted.
  // A thunderstorm rains everywhere; otherwise the drops belong to a shower.
  bool shower=!flakes&&storm.x<.5;
  vec3 velocity=flakes?(far?vec3(1.1,-.5,-1.35):vec3(${snowWind},-1.55)):
    shower?(far?vec3(${showerRainWind.map(v=>(v*.86).toFixed(2))},-22.):vec3(${showerRainWind},-28.)):far?vec3(7.5,-2.4,-22.):vec3(${rainWind},-28.);
  vec3 travel=velocity*seconds;
  ivec3 cell=ivec3(floor((eye-travel)/lattice))+ivec3(slot%25-12,slot/25%25-12,slot/625-(far?3:5));
  uint seed=scramble(uint(cell.x)*73856093u ^ uint(cell.y)*19349663u ^ uint(cell.z)*83492791u);
  vec3 jitter=vec3(noise(seed,2u),noise(seed,3u),noise(seed,4u));
  vec3 at=(vec3(cell)+jitter)*lattice+travel;
  // Each flake tumbles on its own small circle while it sinks.
  if(flakes)at+=vec3(sin(seconds*(1.1+jitter.x)+jitter.y*40.),cos(seconds*(.9+jitter.y)+jitter.z*40.),0.)*(.22+.30*jitter.z);
  float d=distance(at.xy,eye.xy);
  float veil=far?smoothstep(12.,20.,d)*(1.-smoothstep(42.,53.,d)):1.-smoothstep(12.5,17.5,d);
  float gust=.73+.27*sin(.030*at.x-.061*at.y+seconds*.78);
  float opacity=veil*(.30+.48*jitter.z)*gust*smoothstep(1.7,3.8,d);
  if(shower)opacity*=showers.w*showerAt(at.xy).r;
  vec3 cabin=transpose(bodyFrame)*(at-carPos);
  if(underBore(at)||(abs(cabin.x)<1.02&&abs(cabin.y)<1.58&&cabin.z<1.58&&cabin.z>0.))opacity=0.;
  for(int i=0;i<12;i++){
    if(i>=roofCount)break;
    vec4 box=rainRoofs[2*i];
    if(at.z<rainRoofs[2*i+1].x&&all(greaterThan(at.xy,box.xy))&&all(lessThan(at.xy,box.zw)))opacity=0.;
  }
  vec3 past=velocity-planeAir;past.z=min(past.z,-6.);
  float rush=length(planeAir);
  float spread=far?.070:.029,length=far?.48:.16+.12*jitter.y;
  if(flakes){
    // Round flakes of varying size; a few clumped ones are larger.
    spread=(far?.075:.026+.028*jitter.y)*(noise(seed,7u)>.9?1.3:1.);length=spread*.8;
    opacity=min(1.,opacity*1.55)*snow.y;
    length*=1.+min(rush*.12,6.);
  }else length*=1.+min(rush*.022,1.5);
  p=vec4(at,opacity);s=vec4(spread,spread*.82,length,0.);
  q=tilt(-past.xy/past.z,0.);
  material=vec4(flakes?mix(vec3(.86,.89,.93),vec3(.97,.98,1.),jitter.z):mix(vec3(.59,.68,.72),vec3(.83,.88,.90),jitter.z),float(M_rainDrop));
}
`;

export function startThunder(){
  let ctx,noise,gain,heard=-1,audible=null;
  function enable(){
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    try{
      ctx??=new Audio();if(ctx.state==='suspended')ctx.resume().catch(()=>{});
      if(!noise){
        noise=ctx.createBuffer(1,Math.floor(ctx.sampleRate*3.1),ctx.sampleRate);
        const channel=noise.getChannelData(0),rand=random(41985);let brown=0;
        for(let i=0;i<channel.length;i++){brown=.96*brown+.18*rand(-1,1);channel[i]=brown;}
        gain=ctx.createGain();gain.connect(ctx.destination);
      }
    }catch{ /* The browser can keep audio disabled while graphics continue. */ }
  }
  window.addEventListener('pointerdown',enable,{passive:true});
  window.addEventListener('keydown',enable);
  return (seconds,x,y,storm)=>{
    if(!ctx||ctx.state!=='running'||!noise)return;
    if(audible!==storm){gain.gain.setTargetAtTime(storm ? .42 : 0,ctx.currentTime,.055);audible=storm;}
    if(!storm)return;
    const s=lightning(seconds,x,y),d=Math.hypot(x-s.position[0],y-s.position[1],64);
    const age=seconds-s.start-d/343;
    if(heard===s.cycle||age<0||age>.45)return;
    heard=s.cycle;
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),env=ctx.createGain(),now=ctx.currentTime;
    source.buffer=noise;source.playbackRate.value=.69+.09*s.site;
    filter.type='lowpass';filter.frequency.value=225-60*Math.min(1,d/350);
    env.gain.setValueAtTime(.001,now);env.gain.exponentialRampToValueAtTime(.86,now+.055);
    env.gain.exponentialRampToValueAtTime(.30,now+.39);env.gain.exponentialRampToValueAtTime(.55,now+.72);
    env.gain.exponentialRampToValueAtTime(.001,now+3.0);
    source.connect(filter);filter.connect(env);env.connect(gain);source.start();source.stop(now+3.06);
    source.onended=()=>{source.disconnect();filter.disconnect();env.disconnect()};
  };
}
