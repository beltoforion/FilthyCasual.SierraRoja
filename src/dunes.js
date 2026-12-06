import {clamp} from './cloud.js';
import {townRoadPoints,smooth} from './regions.js';

// Each barchan has a curving crest, two horns, a long windward face and a
// shorter slip face. The columns are crest centre, half-span, rise and bearing.
const crests=[
  [378,-280,29,5.2,.70],[440,-292,34,8.0,.62],[359,-322,55,14.4,.78],
  [463,-337,63,18.3,.51],[405,-370,47,10.5,.69],[321,-381,51,17.1,.60],
  [505,-374,66,21.5,.81],[446,-420,68,24.5,.56],[350,-426,62,18.8,.89],
  [286,-443,47,12.4,.57],[542,-440,76,15.1,.81],[392,-475,72,25.9,.61],
  [489,-505,86,26.8,.76],[316,-510,60,16.3,.89],[243,-505,59,15.8,.63],
  [550,-557,68,22.0,.58],[412,-557,81,24.6,.67],[334,-595,65,21.8,.84],
  [260,-566,50,12.1,.50],[510,-624,75,18.6,.81],[407,-635,78,17.8,.64],
  [546,-303,49,11.0,.85],[487,-260,52,9.5,.51],[365,-228,43,6.1,.83],
  [551,-233,51,7.7,.67],[429,-310,29,4.0,1.03],[380,-306,25,4.7,.35],
  [373,-346,32,7.5,1.07],[471,-382,40,9.3,.33],[422,-396,37,8.4,.95],
  [310,-358,33,7.6,1.05],[385,-460,39,9.2,.35],[540,-516,39,10.1,.99]
];
const cells=new Map(),cell=40,key=(i,j)=>i*8192+j;
for(const [x,y,w,h,a] of crests){
  const c=Math.cos(a),s=Math.sin(a),reach=w+4.8*h+15;
  const dune={x,y,w,h,c,s};
  for(let i=Math.floor((x-reach)/cell);i<=Math.floor((x+reach)/cell);i++)
    for(let j=Math.floor((y-reach)/cell);j<=Math.floor((y+reach)/cell);j++){
      const k=key(i,j);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(dune);
    }
}
const road=townRoadPoints.slice(1).map(([x,y],i)=>{
  const [a,b]=townRoadPoints[i],dx=x-a,dy=y-b;
  return {a,b,dx,dy,inv:1/(dx*dx+dy*dy)};
});
export function duneField(x,y){
  if(x<=198||x>=615||y>=-168||y<=-665)return 0;
  // Ease the existing western irrigated field and the coastal plain into sand.
  const west=208+122*smooth((y+412)/136);
  return smooth((x-west)/42)*smooth((615-x)/51)*smooth((-168-y)/48)*smooth((y+665)/53);
}
function roadClearance(x,y){
  let nearest=400;
  for(const p of road){
    const t=clamp(((x-p.a)*p.dx+(y-p.b)*p.dy)*p.inv,0,1);
    nearest=Math.min(nearest,(x-p.a-t*p.dx)**2+(y-p.b-t*p.dy)**2);
  }
  return smooth((Math.sqrt(nearest)-8)/12);
}
export function duneRise(x,y){
  const field=duneField(x,y);if(!field)return 0;
  const runout=roadClearance(x,y);if(!runout)return 0;
  let height=0;
  for(const d of cells.get(key(Math.floor(x/cell),Math.floor(y/cell)))??[]){
    const dx=x-d.x,dy=y-d.y;
    const along=(d.c*dx+d.s*dy)/d.w;
    if(Math.abs(along)>=1.18)continue;
    const across=d.s*dx-d.c*dy;
    const horn=d.w*(.57*along*along+.11*along)+1.4*Math.sin(6.2*along+d.c);
    const cap=smooth(1-Math.abs(along/1.18)**1.85);
    const crown=1.+.14*Math.sin(3.2*along+1.6*d.s)+.042*Math.cos(8.7*along+d.c);
    const rise=d.h*cap*crown;
    const u=across-horn;
    const face=u>0?rise*2.35+6:rise*4.75+11;
    const t=1-Math.abs(u)/face;
    if(t<=0)continue;
    // Small rounded crest above an almost planar lee face; well-rounded toes.
    const curve=u>0?smooth(t*.94+.03)*.74+.26*t*t:smooth(t)**1.12;
    const h=rise*curve;
    if(!h)continue;
    const blending=Math.max(0,1-Math.abs(h-height)/1.7);
    height=Math.max(height,h)+.30*blending*blending*Math.min(1,h,height);
  }
  return field*runout*height;
}
export function duneCover(x,y,rise=duneRise(x,y)){
  const patch=.44+.24*Math.sin(x*.078+y*.039)+.18*Math.cos(y*.105-x*.044)+.14*Math.sin(x*.15-y*.057);
  return (1-smooth((rise-.75)/4.3))*smooth((patch-.55)/.43);
}
export function duneSoil(x,y,base){
  const w=duneField(x,y);
  if(!w)return base;
  const mineral=.95+.045*Math.cos(.039*x+.021*y)+.034*Math.sin(.046*y-.013*x);
  return base.map((v,k)=>v+([.838,.656,.435][k]*mineral-v)*w);
}
