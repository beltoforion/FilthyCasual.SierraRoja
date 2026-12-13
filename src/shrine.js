// A Shinto shrine on the plateau above the Valle de los Cerezos. A narrow lane
// leaves the northern coast road, climbs between Japanese cherries, passes
// under a vermilion torii and ends on a gravel forecourt with stone lanterns,
// a hall and a five-storey pagoda. A dense forest of cedars, maples and
// cherries closes around the clearing. Everything is built from splats once,
// when the land is made. Units are metres; the approach runs east (+x).
import {TAU,clamp,random,rgb,shade} from './cloud.js';
import {M} from './materials.js';
import {makePath,roundCorners,smooth} from './regions.js';
import {due} from './engine/steps.js';

export const torii={x:300,y:975};
// The forecourt terrace: a rounded rectangle, levelled to one height.
const level=17.4,court={x:332,y:979,hx:40,hy:28,round:10};
export const pagodaAt={x:335,y:997},hallAt={x:357,y:975};
const woodland={x:322,y:978,rx:122,ry:100};
// The shrine's forest, for the zone map and the HUD.
export const inShrineWoods=(x,y)=>((x-woodland.x)/woodland.rx)**2+((y-woodland.y)/woodland.ry)**2<1;

// Signed distance to the edge of the forecourt, negative inside.
export function courtDistance(x,y){
  const qx=Math.abs(x-court.x)-(court.hx-court.round),qy=Math.abs(y-court.y)-(court.hy-court.round);
  return Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-court.round;
}
// The natural ground h, levelled to the terrace with a 14 m embankment around it.
export function shrineTerrace(x,y,h){
  if(Math.abs(x-court.x)>court.hx+15||Math.abs(y-court.y)>court.hy+15)return h;
  return h+(level-h)*smooth((14-courtDistance(x,y))/14);
}

// The lane, its masks and the planting rules. `from` is the road it leaves.
export function makeShrine(from){
  const p=from.at(from.length-62);
  const corners=[[p.x,p.y],[p.x+26*p.nx,p.y+26*p.ny],[236,975],[torii.x+14,torii.y]];
  const road=Object.assign(makePath(roundCorners(corners,90,4)),{halfWidth:2.45});
  const box=road.points.reduce((b,[x,y])=>[Math.min(b[0],x),Math.min(b[1],y),Math.max(b[2],x),Math.max(b[3],y)],[Infinity,Infinity,-Infinity,-Infinity]);
  function lane(x,y){
    if(x<box[0]-40||x>box[2]+40||y<box[1]-40||y>box[3]+40)return Infinity;
    let best=Infinity;
    for(const s of road.segments){
      const t=clamp(((x-s.x)*s.dx+(y-s.y)*s.dy)/(s.len*s.len),0,1);
      best=Math.min(best,Math.hypot(x-s.x-t*s.dx,y-s.y-t*s.dy));
    }
    return best;
  }
  const inWoodland=(x,y)=>((x-woodland.x)/woodland.rx)**2+((y-woodland.y)/woodland.ry)**2;
  return {
    road,lane,court:courtDistance,
    // Where the older scenery (trees, rocks, tussocks) must leave room.
    clear:(x,y)=>courtDistance(x,y)<0||lane(x,y)<=road.halfWidth,
    // Open country gives way to the shrine forest: 1 inside, fading out at its edge.
    cover:(x,y)=>Math.max(1-smooth((inWoodland(x,y)-.9)/.18),1-smooth((lane(x,y)-12)/8)),
    // Raked gravel on the forecourt.
    gravel:(x,y)=>1-smooth((courtDistance(x,y)+1.5)/2.5),
    inWoodland,
  };
}

const sun=(()=>{const v=[-.32,.82,1.04],n=Math.hypot(...v);return v.map(c=>c/n)})();
// Baked light of a face with outward normal n.
const lit=(nx,ny,nz=0)=>{const n=Math.hypot(nx,ny,nz)||1;return .80+.24*(nx*sun[0]+ny*sun[1]+nz*sun[2])/n};
const sides=[[1,0],[0,1],[-1,0],[0,-1]];
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

const timber=rgb('3b2a20'),plaster=rgb('ece5d3'),door=rgb('4d3323'),brass=rgb('c9a24a');
const tile=rgb('3e4146'),ridgeTile=rgb('2a2c30'),soffitWood=rgb('3d2c21'),rafterEnd=rgb('e3d8bd');
const granite=rgb('a9a59b'),graniteDark=rgb('85827a'),moss=rgb('6d7a4f'),bronze=rgb('4f4a3b');
const vermilion=rgb('cf3d1f'),lacquer=rgb('1d1a19'),copper=rgb('5f8f7b'),paper=rgb('efe7d2');

function makeKit(cloud,rand){
  // An upright square-ish block of surface facing the horizontal angle a.
  const panel=(p,a,width,height,c,op=.995,thin=.035,material=0)=>cloud.add(p[0],p[1],p[2],thin,width,height,c,a,op,8,0,0,material);
  // A beam or post from a to b, laid as overlapping pieces so its ends stay square.
  function bar(a,b,width,c,thick=width,step=.28,op=.995){
    const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])/step));
    for(let i=0;i<n;i++)cloud.stroke(lerp(a,b,i/n),lerp(a,b,(i+1)/n),width,shade(c,rand(.95,1.04)),op,0,thick);
  }
  // A ring of splats around a vertical axis: one course of a round post or a lantern.
  function ring(x,y,z,r,height,c,parts=0,flare=0){
    const n=parts||Math.max(6,Math.ceil(TAU*r/.16));
    for(let i=0;i<n;i++){
      const a=TAU*(i+.5)/n;
      cloud.add(x+r*Math.cos(a),y+r*Math.sin(a),z,.04,TAU*r/n*.62,height,shade(c,lit(Math.cos(a),Math.sin(a),flare)*rand(.95,1.04)),a,.995);
    }
  }
  // A round post from z0 to z1, its axis leaning from (x0,y0) to (x1,y1).
  function post(x0,y0,x1,y1,z0,z1,r0,r1,c,step=.17){
    const n=Math.ceil((z1-z0)/step);
    for(let k=0;k<n;k++){
      const t=(k+.5)/n;
      ring(x0+(x1-x0)*t,y0+(y1-y0)*t,z0+(z1-z0)*t,r0+(r1-r0)*t,(z1-z0)/n*.62,c);
    }
  }
  // A horizontal slab: flat splats over a rectangle of half sizes hu,hv turned by a.
  function slab(x,y,z,hu,hv,a,c,step=.3,light=1,jitter=.05){
    const ca=Math.cos(a),sa=Math.sin(a),nu=Math.max(1,Math.round(2*hu/step)),nv=Math.max(1,Math.round(2*hv/step));
    for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){
      const u=-hu+(i+.5)*2*hu/nu,v=-hv+(j+.5)*2*hv/nv;
      cloud.add(x+ca*u-sa*v,y+sa*u+ca*v,z,hu/nu*1.25,hv/nv*1.25,.03,shade(c,light*rand(1-jitter,1+jitter)),a,.995);
    }
  }
  // A rectangular box of half sizes hu (along a), hv and height z0..z1, its four
  // sides and its top tiled with splats; `bottom` closes it from below.
  function block(x,y,z0,z1,hu,hv,a,c,step=.2,bottom=false){
    const ca=Math.cos(a),sa=Math.sin(a);
    for(const [nu,nv] of sides){
      const half=nu?hv:hu,out=nu?hu:hv,face=Math.atan2(sa*nu+ca*nv,ca*nu-sa*nv);
      const nx=Math.cos(face),ny=Math.sin(face),tx=-ny,ty=nx;
      const n=Math.max(1,Math.round(2*half/step)),m=Math.max(1,Math.round((z1-z0)/step));
      for(let i=0;i<n;i++)for(let j=0;j<m;j++){
        const s=-half+(i+.5)*2*half/n,z=z0+(j+.5)*(z1-z0)/m;
        panel([x+nx*out+tx*s,y+ny*out+ty*s,z],face,half/n*1.25,(z1-z0)/m*.62,shade(c,lit(nx,ny)*rand(.95,1.04)));
      }
    }
    slab(x,y,z1,hu,hv,a,c,step,lit(0,0,1));
    if(bottom)slab(x,y,z0,hu,hv,a,c,step*1.5,.6);
  }
  // A hipped roof: four concave faces between the eave rectangle (half ox, oy at
  // height ze) and the wall rectangle (half ix, iy, `rise` higher). The eave
  // sweeps up by `lift` towards the corners. Below it lie the soffit with its
  // rafters, the fascia with the rafter ends and the hip ridges.
  function hipRoof(cx,cy,ix,iy,ox,oy,ze,rise,lift,c,{power=1.6,soffit=true,bells=false,seams=.16}={}){
    const height=(t,f)=>ze+rise*t**power+lift*f**3.5*Math.sqrt(1-t);
    for(const [nx,ny] of sides){
      const tx=-ny,ty=nx,a=Math.atan2(ny,nx);
      const oOut=nx?ox:oy,iOut=nx?ix:iy,oAlong=nx?oy:ox,iAlong=nx?iy:ix;
      const rows=Math.max(3,Math.ceil((oOut-iOut)/.24));
      for(let r=0;r<rows;r++){
        const t=(r+.5)/rows,out=oOut+(iOut-oOut)*t,half=oAlong+(iAlong-oAlong)*t;
        const slope=rise*power*t**(power-1)/(oOut-iOut);
        const n=Math.max(2,Math.ceil(2*half/seams));
        for(let j=0;j<n;j++){
          const s=-half+(j+.5)*2*half/n,f=Math.abs(s)/half;
          const climb=lift*3.5*f**2.5*Math.sqrt(1-t)/half*Math.sign(s);
          const gx=-slope*nx+climb*tx,gy=-slope*ny+climb*ty;
          // Rounded tiles run down the slope in alternating light and dark rows.
          const row=Math.floor(s/seams+1000)%2;
          cloud.add(cx+nx*out+tx*s,cy+ny*out+ty*s,height(t,f),(oOut-iOut)/rows*.72*Math.hypot(1,slope),half/n*1.2,.035,
            shade(c,lit(-gx,-gy,1)*(row?.84:1)*rand(.95,1.04)),a,.995,8,gx,gy);
        }
      }
      if(soffit){
        // The underside of the eave, flatter than the roof, in deep shade.
        const under=(t,f)=>ze-.30+rise*.22*t+lift*f**3.5*Math.sqrt(1-t);
        for(let r=0;r<Math.ceil((oOut-iOut)/.3);r++){
          const t=(r+.5)/Math.ceil((oOut-iOut)/.3),out=oOut+(iOut-oOut)*t,half=oAlong+(iAlong-oAlong)*t;
          const n=Math.ceil(2*half/.32);
          for(let j=0;j<n;j++){
            const s=-half+(j+.5)*2*half/n,f=Math.abs(s)/half;
            cloud.add(cx+nx*out+tx*s,cy+ny*out+ty*s,under(t,f),.2,half/n*1.25,.04,shade(soffitWood,.55*rand(.9,1.06)),a,.995);
          }
        }
        // Rafters fan out under the eave; their ends show pale in the fascia.
        for(let s=-oAlong+.2;s<oAlong;s+=.3){
          const f=Math.abs(s)/oAlong,end=[cx+nx*oOut+tx*s,cy+ny*oOut+ty*s,under(0,f)-.06];
          const inner=[cx+nx*(oOut-1.4)+tx*s*.92,cy+ny*(oOut-1.4)+ty*s*.92,under(.5,f*.92)-.06];
          cloud.stroke(inner,end,.05,shade(soffitWood,.75),.99,0,.05);
          cloud.add(...end,.03,.055,.055,shade(rafterEnd,lit(nx,ny)),a,.99);
        }
        // Fascia board along the eave line.
        for(let s=-oAlong;s<=oAlong;s+=.14){
          const f=Math.abs(s)/oAlong;
          for(const drop of [.08,.2])panel([cx+nx*(oOut+.02)+tx*s,cy+ny*(oOut+.02)+ty*s,height(0,f)-drop],a,.1,.07,shade(timber,lit(nx,ny)*.85));
        }
      }
    }
    // Hip ridges with an upturned end tile and, on the pagoda, a wind bell.
    for(const [sx,sy] of [[1,1],[1,-1],[-1,1],[-1,-1]]){
      const pts=[];
      for(let k=0;k<=12;k++){
        const t=1-k/12;
        pts.push([cx+sx*(ox+(ix-ox)*t),cy+sy*(oy+(iy-oy)*t),height(t,1)+.07]);
      }
      for(let k=1;k<pts.length;k++)cloud.stroke(pts[k-1],pts[k],.08,shade(ridgeTile,rand(.9,1.05)),.995,0,.08);
      const tip=pts.at(-1);
      cloud.stroke(tip,[tip[0]+sx*.25,tip[1]+sy*.25,tip[2]+.22],.09,ridgeTile,.995,0,.07);
      if(bells){
        cloud.stroke([tip[0],tip[1],tip[2]-.3],[tip[0],tip[1],tip[2]-.6],.012,bronze,.99);
        cloud.add(tip[0],tip[1],tip[2]-.72,.07,.07,.1,rgb('a98b45'),0,.99);
      }
    }
  }
  return {panel,bar,ring,post,slab,block,hipRoof};
}

// Five storeys of dark timber and white plaster under deep tiled eaves, on a
// granite platform, crowned by a bronze spire: 24.5 m from the ground.
function addPagoda(cloud,x,y,base){
  const rand=random(5501),kit=makeKit(cloud,rand),{panel,bar,ring,post,block,hipRoof}=kit;
  // The granite platform of fitted blocks, with steps towards the forecourt.
  const half=4.6,top=base+.85;
  for(const [nx,ny] of sides){
    const a=Math.atan2(ny,nx),tx=-ny,ty=nx;
    for(let course=0;course<3;course++)for(let s=-half;s<half;s+=.9){
      const z=base-.25+course*.37,shift=course%2*.45,u=s+shift>half?s+shift-2*half:s+shift;
      for(let i=0;i<4;i++)for(let j=0;j<2;j++){
        const uu=u+(i+.5)*.2,zz=z+(j+.5)*.17;
        const c=i===0||j===0?graniteDark:shade(granite,rand(.92,1.06)*(rand(0,1)<.06?.85:1));
        panel([x+nx*half+tx*uu,y+ny*half+ty*uu,zz],a,.13,.11,shade(c,lit(nx,ny)));
      }
    }
  }
  kit.slab(x,y,top,half,half,0,granite,.35,lit(0,0,1));
  for(let k=0;k<4;k++)block(x,y-half-.25-k*.4,base-.2,top-.21*k-.05,1.3,.2,0,shade(granite,.98+.03*k),.2);
  // Storeys: wall half width, base, wall top and eave.
  let zb=top;
  const storeys=[];
  for(let k=0;k<5;k++){
    const w=3.0-.27*k,zw=zb+(k?1.4:2.9),o=w+2.6,ze=zw+.4,next=3.0-.27*(k+1);
    storeys.push({w,zb,zw,o,ze,rise:k<4?.32*(o-next):.42*(o-.45)});
    zb=ze+(k<4?.32*(o-next):0);
  }
  for(const [k,{w,zb,zw,o,ze,rise}] of storeys.entries()){
    for(const [nx,ny] of sides){
      const a=Math.atan2(ny,nx),tx=-ny,ty=nx,light=lit(nx,ny);
      const at=(u,z,out=0)=>[x+nx*(w+out)+tx*u,y+ny*(w+out)+ty*u,z];
      // Three bays: a studded door in the middle, plaster or a slatted window beside it.
      for(let u=-w+.1;u<w;u+=.2)for(let z=zb+.1;z<zw;z+=.2){
        const middle=Math.abs(u)<w/3,window=!k&&!middle&&z>zb+1.1&&z<zw-.45&&Math.abs(Math.abs(u)-2*w/3)<w/3-.3;
        let c=plaster;
        if(middle)c=shade(door,Math.abs((u+w)%.3-.15)<.03?.8:1);
        else if(window)c=shade(timber,.6);
        panel(at(u,z),a,.13,.13,shade(c,light*rand(.96,1.03)));
      }
      if(!k)for(let u=-w;u<w;u+=.11){
        if(Math.abs(Math.abs(u)-2*w/3)>=w/3-.3)continue;
        bar(at(u,zb+1.12,.05),at(u,zw-.47,.05),.025,shade(timber,light*1.3),.025,.4);
      }
      for(const u of [-w/3+.12,w/3-.12])for(const h of [.35,.6,.85])for(let r=0;r<3;r++)
        cloud.add(...at(u*(1-.25*r),zb+(zw-zb)*h,.05),.03,.03,.03,shade(brass,light),a,.99);
      for(const u of [-w,-w/3,w/3,w])bar(at(u,zb,.07),at(u,zw,.07),.1,shade(timber,light),.1,.35);
      for(const z of k?[zb+.1,zw-.12]:[zb+.12,zb+2.1,zw-.15])bar(at(-w-.1,z,.08),at(w+.1,z,.08),.09,shade(timber,light),.08);
      // Brackets step out under the eave, their block ends picked out in ochre.
      for(let tier=0;tier<3;tier++)for(let u=-w-.3*tier;u<=w+.3*tier;u+=.42)
        cloud.add(...at(u,zw+.06+tier*.11,.12+.3*tier),.12,.09,.06,shade(tier===1?rgb('b48a4a'):timber,light*.75),a,.99);
      // Balcony and railing around every upper storey.
      if(k){
        for(let u=-w-.55;u<=w+.55;u+=.3)cloud.add(...at(u,zb+.02,.3),.24,.2,.04,shade(timber,lit(0,0,1)*.9),a,.995);
        for(let u=-w-.5;u<=w+.5;u+=.6)bar(at(u,zb,.52),at(u,zb+.6,.52),.035,timber,.035,.3);
        for(const h of [.3,.6])bar(at(-w-.52,zb+h,.52),at(w+.52,zb+h,.52),.03,shade(timber,light),.03,.3);
      }
    }
    hipRoof(x,y,k<4?storeys[k+1].w:.45,k<4?storeys[k+1].w:.45,o,o,ze,rise,.85-.05*k,tile,{bells:true});
  }
  // The spire: dew basin, inverted bowl, lotus, nine rings, water flame, jewel.
  const peak=storeys[4].ze+storeys[4].rise;
  block(x,y,peak-.2,peak+.35,.55,.55,0,bronze,.15);
  for(let k=0;k<5;k++){
    const t=k/4;
    ring(x,y,peak+.45+t*.4,.52*Math.sqrt(1-t*t*.85)+.05,.1,bronze,0,.6-t);
  }
  ring(x,y,peak+.95,.42,.08,shade(bronze,1.15),0,-.3);
  post(x,y,x,y,peak+.35,peak+6.9,.11,.08,bronze,.2);
  for(let k=0;k<9;k++){
    const z=peak+1.2+k*.5,r=.6-.015*k;
    ring(x,y,z,r,.05,shade(bronze,1.05),0,.3);
    ring(x,y,z,r*.6,.03,bronze,0,1);
  }
  // The water flame: four openwork plates around the mast.
  for(let i=0;i<4;i++){
    const a=i*TAU/4+TAU/8;
    for(let k=0;k<16;k++){
      const t=k/15,r=.12+.34*Math.sin(Math.PI*t)*(1-.4*t),wave=.06*Math.sin(t*14+i);
      cloud.add(x+Math.cos(a)*(r+wave),y+Math.sin(a)*(r+wave),peak+5.8+1.1*t,.05,.06,.07,shade(bronze,1.1),a,.98);
    }
  }
  ring(x,y,peak+7.0,.13,.06,bronze);
  cloud.add(x,y,peak+7.25,.15,.15,.2,shade(bronze,1.2),0,.995);
  cloud.add(x,y,peak+7.5,.05,.05,.12,shade(bronze,1.2),0,.995);
  return storeys;
}

// A vermilion myōjin torii: two leaning pillars on black collars, the nuki tie
// beam and the black kasagi lintel whose ends sweep upwards.
// It is built facing along x and then turned by `turn` about its centre.
function addTorii(cloud,x,y,base,scale=1,turn=0){
  const rand=random(5507+Math.round(x)),{bar,post,panel}=makeKit(cloud,rand),first=cloud.count;
  const S=3.35*scale,H=6.6*scale,lean=.15*scale;
  for(const side of [-1,1]){
    const py=y+side*S;
    post(x,py,x,py-side*lean*.08,base-.1,base+.55*scale,.38*scale,.37*scale,lacquer,.16);
    post(x,py,x,py-side*lean,base+.5*scale,base+H+.05,.31*scale,.27*scale,vermilion,.17);
  }
  // A beam along y at height z: its faces tiled; sweep(v) lifts it towards the ends.
  function lintel(z,halfLen,depth,height,c,sweep=()=>0,cap=false){
    for(let v=-halfLen;v<=halfLen;v+=.13){
      const lift=sweep(v),dl=(sweep(v+.05)-sweep(v-.05))/.1;
      for(const side of [-1,1]){
        for(let h=.06;h<height;h+=.13)
          panel([x+side*depth,y+v,z+lift+h],side>0?0:Math.PI,.09,.085,shade(c,lit(side,0)*rand(.95,1.04)));
      }
      for(let d=-depth+.08;d<depth;d+=.16)
        cloud.add(x+d,y+v,z+lift+height,.1,.085,.03,shade(c,lit(0,-dl,1)*(cap?1.15:1)*rand(.95,1.04)),0,.995,8,0,dl);
      for(let d=-depth+.08;d<depth;d+=.2)cloud.add(x+d,y+v,z+lift,.12,.085,.03,shade(c,.55),0,.995,8,0,dl);
    }
    for(const side of [-1,1])for(let h=.06;h<height;h+=.13)for(let d=-depth+.08;d<depth;d+=.15)
      panel([x+d,y+side*halfLen,z+sweep(side*halfLen)+h],side>0?Math.PI/2:-Math.PI/2,.09,.085,shade(c,lit(0,side)));
  }
  const reach=S+1.75*scale,sweep=v=>.42*scale*(Math.abs(v)/reach)**2.4;
  lintel(base+H-1.65*scale,S+.8*scale,.12*scale,.36*scale,vermilion);
  lintel(base+H,reach-.12,.2*scale,.3*scale,vermilion,sweep);
  lintel(base+H+.3*scale,reach,.27*scale,.42*scale,lacquer,v=>sweep(v)+.02,true);
  // Wedges through the nuki at the pillars, the central strut and its tablet.
  for(const side of [-1,1])cloud.add(x+.17*scale,y+side*(S-.02),base+H-1.47*scale,.05,.07,.13*scale,lacquer,0,.99);
  bar([x,y,base+H-1.3*scale],[x,y,base+H],.15*scale,vermilion,.1*scale,.25);
  for(const side of [-1,1]){
    for(let v=-.32;v<=.32;v+=.1)for(let h=0;h<=.9;h+=.1){
      const edge=Math.abs(v)>.25||h<.06||h>.84;
      panel([x+side*.13*scale,y+v*scale,base+H-1.15*scale+h*scale],side>0?0:Math.PI,.07*scale,.07*scale,
        edge?shade(brass,lit(side,0)):shade(lacquer,1.2));
    }
  }
  if(turn){
    const c=Math.cos(turn),s=Math.sin(turn),d=cloud.data;
    for(let i=first;i<cloud.count;i++){
      const k=15*i,u=d[k]-x,v=d[k+1]-y,gx=d[k+12],gy=d[k+13];
      d[k]=x+c*u-s*v;d[k+1]=y+s*u+c*v;d[k+9]+=turn;d[k+12]=c*gx-s*gy;d[k+13]=s*gx+c*gy;
    }
  }
  return S;
}

// A Kasuga stone lantern, 2.2 m tall, whose fire box glows at night.
function addLantern(cloud,x,y,base,seed){
  const rand=random(seed),{ring}=makeKit(cloud,rand);
  // Weathered granite, mossy towards the foot and on the roof.
  const stone=z=>{
    const c=shade(granite,rand(.78,.92)),m=rand(0,1)*(.25+.5*Math.max(0,1-z/1.1)+(z>1.6?.25:0));
    return m>.45?c.map((v,i)=>v+(moss[i]-v)*rand(.3,.6)):c;
  };
  // A course of splats round the axis, each with its own stone colour.
  const course=(z,r,h,parts,flare=0)=>{
    for(let i=0;i<parts;i++){
      const a=TAU*(i+.5)/parts;
      cloud.add(x+r*Math.cos(a),y+r*Math.sin(a),base+z,.04,TAU*r/parts*.62,h,shade(stone(z),lit(Math.cos(a),Math.sin(a),flare)),a,.995);
    }
  };
  for(let k=0;k<3;k++)course(.04+.07*k,.42,.05,12);
  for(let z=.22;z<1.05;z+=.1)course(z,.14,.07,8);
  course(.62,.17,.05,10);
  for(let k=0;k<3;k++)course(1.07+.05*k,.38,.04,12);
  // The fire box: stone posts round the paper windows.
  for(let k=0;k<6;k++){
    const a=k*TAU/6,open=k%3===0;
    for(let z=1.25;z<1.6;z+=.09){
      cloud.add(x+.26*Math.cos(a),y+.26*Math.sin(a),base+z,.04,.13,.06,open?rgb('3a3029'):stone(z),a,.995,8,0,0,open?M.streetlampBulb:0);
    }
  }
  cloud.add(x,y,base+1.42,.15,.15,.13,rgb('2f2822'),0,.8,8,0,0,M.streetlampBulb);
  // The flared roof with curled corners, and the jewel.
  for(let k=0;k<5;k++){
    const t=k/4,r=.52-.38*t;
    course(1.64+.3*t,r,.05,Math.max(8,Math.round(18-8*t)),1-.7*t);
  }
  for(let k=0;k<6;k++){
    const a=k*TAU/6;
    cloud.add(x+.55*Math.cos(a),y+.55*Math.sin(a),base+1.69,.07,.05,.05,stone(2),a,.99);
  }
  cloud.add(x,y,base+2.0,.07,.07,.05,stone(2),0,.995);
  cloud.add(x,y,base+2.1,.09,.09,.1,shade(granite,1.05),0,.995);
}

// The worship hall: vermilion posts and white walls on a granite base under a
// green copper hip-and-gable roof with crossed chigi and katsuogi on the ridge.
function addHall(cloud,x,y,base){
  const rand=random(5521),kit=makeKit(cloud,rand),{panel,bar,block,hipRoof,slab}=kit;
  const dx=3.2,dy=4.8,floor=base+1.05;
  block(x,y,base-.25,base+.55,dx+1.1,dy+1.1,0,granite,.22);
  // Raised floor and a veranda along the front (west).
  slab(x-.5,y,floor,dx+.9,dy+.5,0,rgb('7a5a3e'),.3,lit(0,0,1));
  for(let k=0;k<4;k++)block(x-dx-1.5-k*.32,y,base+.3,floor-.12-k*.13,.16,1.4,0,rgb('6e5038'),.18);
  for(let v=-dy-.4;v<=dy+.4;v+=.6)bar([x-dx-1.3,y+v,floor],[x-dx-1.3,y+v,floor+.75],.04,vermilion,.04,.3);
  bar([x-dx-1.3,y-dy-.4,floor+.75],[x-dx-1.3,y-1.6,floor+.75],.04,vermilion,.04);
  bar([x-dx-1.3,y+1.6,floor+.75],[x-dx-1.3,y+dy+.4,floor+.75],.04,vermilion,.04);
  const top=floor+2.9;
  for(const [nx,ny] of sides){
    const a=Math.atan2(ny,nx),tx=-ny,ty=nx,w=nx?dy:dx,out=nx?dx:dy,light=lit(nx,ny);
    const at=(u,z,o=0)=>[x+nx*(out+o)+tx*u,y+ny*(out+o)+ty*u,z];
    const front=nx<0;
    for(let u=-w+.1;u<w;u+=.2)for(let z=floor+.1;z<top;z+=.2){
      // The front is a row of lattice doors: white paper behind a dark grid.
      let c=plaster;
      if(front)c=Math.abs((u+20)%.4-.2)<.03||Math.abs((z+20)%.4-.2)<.03?shade(timber,1.2):paper;
      panel(at(u,z),a,.13,.13,shade(c,light*rand(.96,1.03)));
    }
    const bays=nx?4:2;
    for(let i=0;i<=bays;i++)kit.post(...at(-w+2*w*i/bays,0,.1).slice(0,2),...at(-w+2*w*i/bays,0,.1).slice(0,2),base+.55,top+.05,.17,.16,vermilion,.18);
    for(const z of [floor+.1,top-.2])bar(at(-w-.2,z,.14),at(w+.2,z,.14),.11,shade(vermilion,light),.11);
    for(let tier=0;tier<2;tier++)for(let u=-w-.3*tier;u<=w+.3*tier;u+=.45)
      cloud.add(...at(u,top+.08+tier*.13,.18+.3*tier),.13,.1,.07,shade(tier?rgb('d9c48a'):vermilion,light*.8),a,.99);
  }
  // Hipped lower roof, then the gable roof above it.
  const ox=dx+2.4,oy=dy+2.4,ze=top+.42,ix=dx-.3,iy=dy-.5,rise=(ox-ix)*.45;
  hipRoof(x,y,ix,iy,ox,oy,ze,rise,.5,copper,{power:1.4,seams:.2});
  const z1=ze+rise,ridge=z1+ix*.68;
  for(const side of [-1,1]){
    const rows=Math.ceil(ix/.22);
    for(let r=0;r<rows;r++){
      const t=(r+.5)/rows,u=ix*(1-t),z=z1+(ridge-z1)*t**1.25,slope=(ridge-z1)*1.25*t**.25/ix;
      for(let v=-iy-.5;v<=iy+.5;v+=.2){
        const seam=Math.floor(v/.2+1000)%2;
        cloud.add(x+side*u,y+v,z,ix/rows*.75*Math.hypot(1,slope),.13,.035,shade(copper,lit(side*slope,0,1)*(seam?.86:1)*rand(.95,1.04)),0,.995,8,-side*slope,0);
      }
    }
    // The gable: dark boards with a white lattice, set back under the roof.
    for(let u=-ix+.15;u<ix;u+=.2)for(let z=z1+.05;z<z1+(ridge-z1)*(1-Math.abs(u)/ix)**.8-.1;z+=.2)
      panel([x+u,y+side*(iy+.2),z],side>0?Math.PI/2:-Math.PI/2,.13,.13,
        shade(Math.abs((u+20)%.5-.25)<.04||Math.abs((z+20)%.5-.25)<.04?plaster:timber,lit(0,side)*rand(.95,1.04)));
    // Bargeboards along the gable edge.
    for(const s of [-1,1])bar([x+s*(ix+.1),y+side*(iy+.55),z1-.05],[x,y+side*(iy+.55),ridge+.05],.08,shade(timber,lit(0,side)),.13,.25);
    // Chigi: the bargeboards cross above the ridge.
    for(const s of [-1,1])bar([x,y+side*(iy+.55),ridge],[x-s*.9,y+side*(iy+.5),ridge+1.0],.06,rgb('4f6f62'),.12,.2);
  }
  bar([x,y-iy-.7,ridge+.12],[x,y+iy+.7,ridge+.12],.18,shade(rgb('3d5d52'),1),.16,.3);
  // Katsuogi: short logs across the ridge, their ends capped in gold.
  for(let k=0;k<5;k++){
    const v=-iy+.6+k*(2*iy-1.2)/4;
    bar([x-.6,y+v,ridge+.38],[x+.6,y+v,ridge+.38],.13,shade(timber,1.2),.13,.2);
    for(const s of [-1,1])cloud.add(x+s*.62,y+v,ridge+.38,.04,.13,.13,brass,0,.99);
  }
  // The sacred rope with paper streamers across the front.
  for(let k=0;k<=24;k++){
    const t=k/24,v=-2.6+5.2*t,z=top-.55-.45*Math.sin(Math.PI*t),r=.11+.05*Math.sin(Math.PI*t);
    const next=-2.6+5.2*(k+1)/24,nz=top-.55-.45*Math.sin(Math.PI*(k+1)/24);
    if(k<24)cloud.stroke([x-dx-.45,y+v,z],[x-dx-.45,y+next,nz],r,shade(rgb('cdb57c'),rand(.9,1.06)),.995,0,r);
    if(k%6===3)for(let j=0;j<4;j++)cloud.add(x-dx-.5,y+v+(j%2?.06:-.06),z-.25-.16*j,.02,.07,.07,paper,0,.99);
  }
  // Offering box at the foot of the steps.
  block(x-dx-3.2,y,base+.05,base+.75,.4,.75,0,rgb('5a3d28'),.15);
}

// Builds the shrine into the land and plants its forest. route.surface gives
// heights; forest and the wild templates (models: name -> indices) take the trees.
export function* addShrine(land,route,{forest,models,obstacle,floor,slopes}){
  const shrine=route.shrine,rand=random(5531),road=shrine.road;
  const shadow=rgb('554936');
  // The forecourt: pale raked gravel and a path of granite slabs to the hall.
  const gravel=rgb('c7c1b2');
  for(let x=court.x-court.hx;x<=court.x+court.hx;x+=.62){if(due())yield;for(let y=court.y-court.hy;y<=court.y+court.hy;y+=.62){
    if(due())yield;
    const px=x+rand(-.2,.2),py=y+rand(-.2,.2),d=courtDistance(px,py);
    if(d>.6||shrine.lane(px,py)<2.6)continue;
    // Rake lines run across the approach.
    const furrow=.95+.05*Math.cos(py*TAU/.9);
    floor(px,py,.03,.5,.5,.02,shade(gravel,furrow*rand(.97,1.03)*(d>-.5?.92:1)),rand(0,TAU),.97*Math.min(1,(.6-d)/.8),4);
  }}
  // Granite slabs, each a few splats, with gravel showing in the joints.
  const slabs=(x,y,hu,hv)=>{
    const c=shade(rgb('b9b4a8'),rand(.9,1.04));
    for(const u of [-.5,.5])for(const v of [-.5,.5])floor(x+u*hu,y+v*hv,.07,hu*.38,hv*.38,.03,shade(c,rand(.97,1.03)),0,.995,4);
  };
  for(let x=torii.x+14.6;x<hallAt.x-5.6;x+=1.25){if(due())yield;slabs(x,torii.y,1.05,1.9);}
  for(let y=torii.y+1.6;y<pagodaAt.y-6.2;y+=1.25){if(due())yield;slabs(pagodaAt.x,y,1.9,1.05);}
  const base=level;
  addPagoda(land,pagodaAt.x,pagodaAt.y,base);
  obstacle(pagodaAt.x,pagodaAt.y,4.6,base+17,base);
  for(const [sx,sy] of [[1,1],[1,-1],[-1,1],[-1,-1]]){if(due())yield;obstacle(pagodaAt.x+3.4*sx,pagodaAt.y+3.4*sy,1.4,base+17,base);}
  route.rainShelters?.push([pagodaAt.x-5.5,pagodaAt.y-5.5,pagodaAt.x+5.5,pagodaAt.y+5.5,base+17]);
  addHall(land,hallAt.x,hallAt.y,base);
  for(const v of [-3.6,0,3.6]){if(due())yield;obstacle(hallAt.x,hallAt.y+v,3.9,base+9,base);}
  obstacle(hallAt.x-6.6,hallAt.y,.9,base+3,base);
  route.rainShelters?.push([hallAt.x-5.6,hallAt.y-7.2,hallAt.x+5.6,hallAt.y+7.2,base+9]);
  const span=addTorii(land,torii.x,torii.y,route.surface(torii.x,torii.y));
  for(const side of [-1,1]){if(due())yield;obstacle(torii.x,torii.y+side*span,.4,route.surface(torii.x,torii.y)+7.5);}
  // A smaller torii marks the turn-off from the coast road.
  const gate=road.at(16),gateSpan=addTorii(land,gate.x,gate.y,route.surface(gate.x,gate.y),1,Math.atan2(gate.nx,-gate.ny));
  for(const side of [-1,1]){if(due())yield;obstacle(gate.x+gate.nx*side*gateSpan,gate.y+gate.ny*side*gateSpan,.36,route.surface(gate.x,gate.y)+7.5);}
  // Pairs of stone lanterns line the path; two more flank the hall steps.
  const lanterns=[];
  for(const x of [torii.x+8,torii.x+18,torii.x+28,torii.x+38]){if(due())yield;for(const side of [-1,1]){if(due())yield;lanterns.push([x,torii.y+side*4.4]);}}
  lanterns.push([hallAt.x-7.2,hallAt.y-3.4],[hallAt.x-7.2,hallAt.y+3.4],[pagodaAt.x-3,pagodaAt.y-7.6],[pagodaAt.x+3,pagodaAt.y-7.6]);
  lanterns.forEach(([lx,ly],i)=>{addLantern(land,lx,ly,route.surface(lx,ly),5600+i);obstacle(lx,ly,.45,route.surface(lx,ly)+2)});

  // Trees: wild templates, scaled from their 10 m model to the given height.
  const spacing=new Map(),cell=6,key=(x,y)=>Math.floor(x/cell)+','+Math.floor(y/cell);
  const note=(x,y,r)=>{const k=key(x,y);if(!spacing.has(k))spacing.set(k,[]);spacing.get(k).push([x,y,r])};
  const crowded=(x,y,r)=>{
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
      for(const [px,py,pr] of spacing.get(key(x+i*cell,y+j*cell))||[])if(Math.hypot(px-x,py-y)<Math.max(r,pr))return true;
    return false;
  };
  for(const t of forest.trees){if(due())yield;if(Math.abs(t.x-woodland.x)<woodland.rx+10&&Math.abs(t.y-woodland.y)<woodland.ry+10)note(t.x,t.y,3.6);}
  const trees=[];
  function tree(name,x,y,h,pick=rand(0,1)){
    const list=models[name],a=rand(0,TAU),z=route.surface(x,y);
    trees.push({model:list[Math.floor(pick*list.length)],x,y,z,scale:h/10,c:Math.cos(a),s:Math.sin(a),tint:rand(.9,1.08)});
    obstacle(x,y,Math.max(.2,h*(name==='sugi'?.024:.03)),z+h,z);
    note(x,y,name==='sugi'?4.4:3.6);
    const spread=name==='sugi'?.13:.25;
    floor(x+h*.14,y-h*.36,.026,h*spread,h*.39,.046,shade(shadow,.72),.31,.62,7);
  }
  // The avenue: cherries on both sides of the lane up to the torii.
  for(let s=road.length-118;s<road.length-17;s+=8.4){if(due())yield;for(const side of [-1,1]){
    if(due())yield;
    const p=road.at(s+(side>0?0:4.2)),off=side*rand(6.2,6.8);
    tree('cherry',p.x+p.nx*off,p.y+p.ny*off,rand(6.2,8),rand(0,.74));
  }}
  // Specimen cherries on the forecourt; a weeping one beside the pagoda.
  for(const [x,y,h,pick] of [[311,958,7.6,.1],[327,956,6.8,.6],[369,1000,7.2,.3],[369,953,7,.55],[320,999,8.5,.9],[352,1003,6.5,.4]])
    {if(due())yield;tree('cherry',x,y,h,pick);}
  // The forest: cedars inside, maples and cherries at the clearing's edge.
  // Towards the open valley in the east cherries take over and the cedars
  // stay low, so the pagoda shows above the blossom from the valley.
  for(let gx=woodland.x-woodland.rx;gx<woodland.x+woodland.rx;gx+=4.9)
    {if(due())yield;for(let gy=woodland.y-woodland.ry;gy<woodland.y+woodland.ry;gy+=4.9){if(due())yield;
      const x=gx+rand(-1.9,1.9),y=gy+rand(-1.9,1.9),species=rand(0,1),size=rand(0,1);
      const ragged=.84+.1*Math.sin(x*.061+1.3*Math.cos(y*.047))+.06*Math.sin(y*.13);
      if(shrine.inWoodland(x,y)>ragged)continue;
      const edge=courtDistance(x,y),toLane=shrine.lane(x,y);
      if(edge<5||route.pavementDistance(x,y)<=0)continue;
      const fringe=edge<15||toLane<16,east=smooth((x-338)/45);
      const name=fringe?(species<.4?'cherry':species<.62?'momijiRed':species<.85?'momiji':'sugi')
        :species<.12+.5*east?'cherry':species<.24+.5*east?(species<.2+.5*east?'momiji':'momijiRed'):'sugi';
      const h=name==='sugi'?(15+15*size*smooth((edge-4)/22))*(1-.45*east):name==='cherry'?5.2+3.2*size:5+4*size;
      if(crowded(x,y,name==='sugi'?4.2:3.4))continue;
      tree(name,x,y,h);
    }}
  forest.trees.push(...trees);
  // Ferns, and bluebells in the light, on the forest floor.
  const under=forest.understory??=[];
  for(let i=0;i<2600;i++){
    if(due())yield;
    const x=woodland.x+rand(-1,1)*woodland.rx,y=woodland.y+rand(-1,1)*woodland.ry,a=rand(0,TAU),size=rand(.7,1.5),pick=rand(0,1);
    if(shrine.inWoodland(x,y)>.95||courtDistance(x,y)<2||route.pavementDistance(x,y)<=0)continue;
    const name=pick<.8?'fern':'bluebells',[gx,gy]=slopes(x,y);
    under.push({model:models[name][Math.floor(rand(0,models[name].length))],x,y,z:route.surface(x,y),scale:size,c:Math.cos(a),s:Math.sin(a),
      tint:-rand(.86,1.1),grade:Math.round(clamp(gx,-1.27,1.27)*100)+128+256*(Math.round(clamp(gy,-1.27,1.27)*100)+128)});
  }
  return trees.length;
}
