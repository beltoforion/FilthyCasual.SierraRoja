import {noise} from './biomes.js';
import {smooth} from './regions.js';

// Valle del Granito opens eastward. Two folded divides continue inland,
// separating the head of the valley from the southern catchment.
function relief(x,y){
  const u=-x-1230,v=-y-1030;
  const warp=220*(noise(u/520,v/400,351)-.5)+54*(noise(u/170,v/159,352)-.5);
  const a=u+130*(noise(v/280,u/460,353)-.5);
  const b=v-.32*u+warp;
  const flank=(d,w)=>smooth(1-Math.abs(d)/w);
  const main=flank(b-46+95*(noise(a/410,3,354)-.5),610);
  const south=flank(b-510-230*(noise(a/640,2,355)-.5),490);
  const divide=Math.max(main,.84*south)+.17*Math.min(main,south);
  const head=smooth((u+380)/1020);
  const skirt=smooth((u+520)/900)*smooth((v+285)/410);
  const extent=Math.max(head,skirt*.85)*smooth((v+80-.09*u)/290)*smooth((4050-u)/920)*smooth((2070-v)/510);
  if(!extent||!divide)return 0;
  // Sharp crests on broad shoulders. Rotate successive octaves so the
  // gullies branch off the divides and break up the skyline.
  let p=a/363,q=b/246,weight=1,crags=0,amp=1;
  for(let i=0;i<5;i++){
    const ridge=1-Math.abs(2*noise(p,q,360+i)-1);
    crags+=amp*weight*ridge*ridge;
    weight=.28+.72*ridge;amp*=.49;
    const t=p;p=1.61*p-1.42*q;q=1.42*t+1.61*q;
  }
  const saddle=.55+.65*noise(a/680,b/520,374);
  return extent*divide*saddle*(82+190*crags);
}

// Cache the shared elevation samples for driving, water and the moving
// terrain mesh. Generate only grid points actually visited.
const west=-5280,south=-3104,step=4,nx=1152,ny=596;
const samples=new Float32Array(nx*ny).fill(NaN);
function at(i,j){
  const k=j*nx+i,z=samples[k];
  if(z===z)return z;
  return samples[k]=relief(west+i*step,south+j*step);
}
export function rangeHeight(x,y){
  const u=(x-west)/step,v=(y-south)/step;
  if(u<0||v<0||u>=nx-1||v>=ny-1)return 0;
  const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
  return (1-b)*((1-a)*at(i,j)+a*at(i+1,j))+b*((1-a)*at(i,j+1)+a*at(i+1,j+1));
}

export function graniteTint(x,y,colour){
  const z=rangeHeight(x,y);
  if(z<24)return colour;
  const band=noise(x/73,y/62,380),rock=smooth((z+46*band-62)/107);
  const snow=smooth((z+45*band-237)/54);
  const stone=.34+.18*band+.08*noise(x/14,y/11,381);
  return colour.map((c,i)=>c+(stone+.012*i+(.88-stone)*snow-c)*rock);
}
