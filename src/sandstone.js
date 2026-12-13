// The red-rock country of the Arco Rojo. The arch (geology.js addArch) is the
// broken middle of a sandstone fin: the fin runs on east and west of it, a field
// of parallel fins stands behind it, and slickrock domes, a butte with a spire,
// hoodoos, a balanced rock, rimrock ledges, fallen blocks, rubble and drifted
// sand fill the desert around it.
//
// Every rock face is a grid of surface samples on the rock detail tiles
// (geology.js makeRockDetail): near the camera the GPU grows the small Gaussians
// of each sample, coarse stand-ins (mesaFar) carry the rock into the distance.
// Low slickrock, the debris at the foot of the walls and the drifts belong to the
// ground: they raise route.surface through the talus hook, so the car drives
// over them. Walls, towers and blocks are obstacles.
import {clamp,random,rgb,shade,TAU} from './cloud.js';
import {smooth} from './regions.js';
import {bedding} from './geology.js';
import {M} from './materials.js';
import {due} from './engine/steps.js';

// The sun of world.js (sunlight), normalised: the light is baked into the rock.
const sun=(()=>{const s=[-.32,.82,1.04],n=Math.hypot(...s);return s.map(v=>v/n)})();
const arch={x:322,y:-756};
// A 1 m raster over the country: ground uplift, solid rock and bare rock.
const area={x0:120,y0:-915,nx:430,ny:340};

// Fins: control points of the centre line, height of the crest above the ground,
// half thickness, and the details of each wall. side +1 is the left of the path.
export const fins=[
  // The fin the arch is cut from, east of the arch: it climbs the slope and bends south.
  {name:'arch-east',path:[[349,-751.5],[368,-750],[388,-751.5],[406,-756],[423,-763],[438,-771],[451,-780]],
    crest:u=>8.5+7*smooth(u/14)+1.3*Math.sin(u*.21)-6.5*Math.exp(-(((u-52)/4.5)**2))-3*smooth((u-62)/12)-4.5*smooth((u-88)/16),
    half:3.3,apron:1.7,seed:1,nose:5,shoulder:1.8,
    alcoves:[{side:1,u:27,h:2.6,a:6.5,b:3.3,d:2.2},{side:-1,u:74,h:1.8,a:4,b:2.4,d:1.6}]},
  // West of the arch the fin is broken down to stubs.
  {name:'arch-west',path:[[306,-758.5],[292,-758.2],[279,-757]],crest:u=>10.5-2.5*smooth((u-15)/10)+.8*Math.sin(u*.5),
    half:3.1,apron:1.5,seed:2,nose:3.5,shoulder:1.6},
  // A field of parallel fins with narrow sand slots between them.
  // The way south through the arch stays open between the two halves of the first fin.
  {name:'fin-1',path:[[340,-776.5],[362,-773],[385,-770]],crest:u=>13.5+2.5*Math.sin(u*.13+1)+1.2*Math.sin(u*.41),
    half:2.8,apron:1.4,seed:3,nose:5,shoulder:1.6},
  {name:'fin-1-west',path:[[281,-784.5],[301,-781.5]],crest:u=>11+1.5*Math.sin(u*.3),half:2.5,apron:1.3,seed:13,nose:4,shoulder:1.4},
  {name:'fin-2',path:[[318,-799],[345,-795.5],[372,-791.5],[397,-788.5]],crest:u=>18+2.5*Math.sin(u*.09)+1.1*Math.sin(u*.37+2),
    half:3.4,apron:1.6,seed:4,nose:6,shoulder:2,
    // The second, smaller arch: a window through the fin.
    window:{u:51,h:8.6,a:4.3,b:3.3},alcoves:[{side:-1,u:20,h:2.2,a:5,b:2.6,d:1.7}]},
  {name:'fin-3',path:[[296,-818],[310,-815.5],[324,-813.8],[345,-811]],crest:u=>12+1.8*Math.sin(u*.17)-3*Math.exp(-(((u-29)/3.5)**2)),
    half:2.6,apron:1.3,seed:5,nose:4.5,shoulder:1.4},
  {name:'fin-4',path:[[352,-826],[378,-822],[405,-818.5]],crest:u=>16+2.2*Math.sin(u*.15+.6)+.9*Math.sin(u*.53),
    half:3.1,apron:1.5,seed:6,nose:5,shoulder:1.8,alcoves:[{side:1,u:30,h:2.4,a:5.5,b:2.8,d:1.9}]},
  // Rimrock: low ledges of one hard bed with a flat top, the uphill side buried.
  {name:'ledge-1',path:[[372,-845],[392,-842],[413,-846]],crest:u=>2.2+.5*Math.sin(u*.3),flat:true,half:2.6,apron:.5,seed:7,nose:2.5,shoulder:.25},
  {name:'ledge-2',path:[[440,-872],[458,-879],[478,-881]],crest:u=>2.6+.6*Math.sin(u*.25),flat:true,half:2.8,apron:.5,seed:8,nose:2.5,shoulder:.25},
  {name:'ledge-3',path:[[150,-638],[158,-659],[168,-680]],crest:u=>2.4+.5*Math.sin(u*.35),flat:true,half:2.6,apron:.5,seed:9,nose:2.5,shoulder:.25}
];
// Rimrock breaking through the sand: ribs of one tilted bed. Centre, slabs, size, strike.
export const outcrops=[[286,-691,5,2.3,.5],[269,-772,4,2,.2],[210,-771,4,1.9,.3],[247,-662,5,2.4,2.4],
  [372,-842,4,2.2,1.6],[192,-735.5,3,1.7,.1],[330,-688,3,1.8,-.4]];
// Towers: butte, spire, hoodoos, beehive domes, the balanced rock. r and h in metres.
export const towers=[
  {name:'butte',kind:'butte',x:462,y:-828,rx:22,ry:15,h:24,seed:21},
  {name:'spire',kind:'spire',x:498,y:-800,rx:4.3,ry:3.8,h:21,seed:22},
  {name:'mesa',kind:'butte',x:205,y:-868,rx:15,ry:11,h:16,seed:23},
  {name:'beehive-1',kind:'beehive',x:196,y:-812,rx:10,ry:9,h:9,seed:24},
  {name:'beehive-2',kind:'beehive',x:350,y:-858,rx:12,ry:10,h:11,seed:25},
  {name:'beehive-3',kind:'beehive',x:238,y:-622,rx:9,ry:8,h:7,seed:26},
  {name:'beehive-4',kind:'beehive',x:398,y:-666,rx:11,ry:9,h:9,seed:29},
  {name:'balanced',kind:'pedestal',x:420,y:-801,rx:2.5,ry:2.2,h:7,seed:27},
  {name:'west-stub',kind:'stub',x:255,y:-754,rx:3.6,ry:3,h:8.5,seed:28},
  ...[[226,-788,7.5],[233,-795,9],[240,-789,6],[236,-781,5],[222,-797,4.6],[432,-852,8],[440,-858,6],[426,-861,5.2],[505,-818,6.5],[352,-684,6],[358,-691,7.5]]
    .map(([x,y,h],i)=>({name:'hoodoo-'+(i+1),kind:'hoodoo',x,y,rx:.95+h*.12,ry:.85+h*.11,h,seed:31+i}))
];
// Low slickrock domes the car can drive over: centre, radii, height.
export const domes=[[258,-800,20,15,4.4],[232,-834,15,12,3.4],[278,-850,24,17,6],[318,-880,18,14,4.5],
  [402,-868,21,15,5],[225,-652,22,15,4],[182,-694,16,12,3.5],[300,-835,11,9,2.6]];
// Sand drifted against the rock on the lee side: centre, radii, height, angle.
const drifts=[[330,-760.5,14,4,1.1,.14],[392,-760.5,12,4.5,1.3,-.1],[340,-786,16,4.5,1.2,.1],[360,-805,15,5,1.4,.12],
  [318,-822,12,4,1,.12],[382,-831,13,4.5,1.2,.15],[455,-848,22,7,2,0],[210,-882,15,5,1.4,0],[290,-764,9,3.5,.9,0]];

// Catmull-Rom through the control points, tabulated every 25 cm of arc length.
function spline(points){
  const dense=[];
  for(let k=0;k<points.length-1;k++){
    const p0=points[Math.max(0,k-1)],p1=points[k],p2=points[k+1],p3=points[Math.min(points.length-1,k+2)];
    for(let s=0;s<24;s++){
      const t=s/24,t2=t*t,t3=t2*t;
      dense.push([0,1].map(i=>.5*(2*p1[i]+(p2[i]-p0[i])*t+(2*p0[i]-5*p1[i]+4*p2[i]-p3[i])*t2+(3*p1[i]-p0[i]-3*p2[i]+p3[i])*t3)));
    }
  }
  dense.push(points.at(-1));
  const table=[dense[0]];let carry=0;
  for(let i=1;i<dense.length;i++){
    const a=dense[i-1],b=dense[i],d=Math.hypot(b[0]-a[0],b[1]-a[1]);
    let s=.25-carry;
    while(s<=d){table.push([a[0]+(b[0]-a[0])*s/d,a[1]+(b[1]-a[1])*s/d]);s+=.25}
    carry=d-(s-.25);
  }
  const L=(table.length-1)*.25;
  function at(u){
    const f=clamp(u,0,L)/.25,i=Math.min(table.length-2,Math.floor(f)),w=f-i;
    const a=table[i],b=table[i+1],p=table[Math.max(0,i-2)],q=table[Math.min(table.length-1,i+3)];
    const tx=q[0]-p[0],ty=q[1]-p[1],n=Math.hypot(tx,ty)||1;
    return {x:a[0]+(b[0]-a[0])*w,y:a[1]+(b[1]-a[1])*w,tx:tx/n,ty:ty/n,nx:-ty/n,ny:tx/n};
  }
  return {L,at};
}

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const mix=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t);
const cream=rgb('e2cba5'),varnishTone=rgb('4b3429'),sand=rgb('d9b688'),capRock=rgb('8e6f58'),paleRim=rgb('d2b892');
const navajo=[rgb('c8764a'),rgb('d8905c'),rgb('e3ab7a'),rgb('ebcda4')];

// The rock's colour: the regional beds (as in the arch and the mesas), desert
// varnish in streaks below the rim, a pale cap bed, a darker sand-blasted foot.
function redRock(x,y,z,n,c,f){
  const b=bedding(x,y,z);
  let col=b.col.map((v,k)=>v*f.tint[k]);
  const sunny=dot(n,sun);
  let light=.86+.22*sunny+.08*b.lip-(b.base<.19?.09:0);
  const streak=Math.pow(.5+.5*Math.sin(c.along*.83+2.3*Math.sin(c.along*.21+f.seed)),9);
  const reach=4.5+4*Math.sin(c.along*.37+f.seed);
  const varnish=f.varnish*streak*Math.exp(-c.below/Math.max(1,reach))*smooth((.75-n[2])/.3);
  col=mix(col,varnishTone,varnish*.62);
  if(f.cap)col=mix(col,f.capTone??cream,(f.capMix??.6)*smooth((f.cap-c.below)/.7)*(.8+.2*Math.sin(c.along*.6)));
  light*=.84+.16*smooth(c.above/1.8);
  return shade(col,light*f.rand(.955,1.045));
}
// Petrified dunes: cream and orange sandstone with sets of inclined laminae.
function slickRock(x,y,z,n,c,f){
  // Only broad, smooth changes: a sample carries one colour over a metre,
  // the fine laminae come from the shader's seams.
  const level=z+1.3*Math.sin(.029*x+.021*y+f.seed);
  const w=(x*Math.cos(f.seed)+y*Math.sin(f.seed))*.11+level*.35;
  const lamina=.5+.5*Math.sin(w*TAU/2.2+.8*Math.sin(.05*x-.04*y));
  const tone=.5+.5*Math.sin(.047*x-.038*y+f.seed*1.7)*Math.cos(.021*x+.044*y+.3*level);
  let col=mix(navajo[0],navajo[1],smooth(tone*1.4));
  col=mix(col,navajo[2],.45*smooth((tone-.5)/.4)+.18*lamina);
  col=mix(col,navajo[3],.35*smooth((tone-.75)/.25)+.15*smooth((c.above-4)/4));
  const light=(.9+.2*dot(n,sun)-.06*lamina)*(.86+.14*smooth(c.above/1.2));
  return shade(col,light*f.rand(.985,1.015));
}

export function* addSandstone(land,route,{height,detail}){
  const start=land.count;
  const {x0,y0,nx,ny}=area,cells=nx*ny;
  const cell=(x,y)=>{const i=Math.floor(x-x0),j=Math.floor(y-y0);return i<0||j<0||i>=nx||j>=ny?-1:j*nx+i};
  function sample(field,x,y){
    const u=x-x0-.5,v=y-y0-.5,i=Math.floor(u),j=Math.floor(v);
    if(i<0||j<0||i>=nx-1||j>=ny-1)return 0;
    const fu=u-i,fv=v-j,k=j*nx+i;
    return field[k]*(1-fu)*(1-fv)+field[k+1]*fu*(1-fv)+field[k+nx]*(1-fu)*fv+field[k+nx+1]*fu*fv;
  }
  const solid=new Uint8Array(cells),apronOf=new Float32Array(cells),rise=new Float32Array(cells),bare=new Float32Array(cells);

  // Distance from the edge of the nearest carriageway, side roads and tracks included.
  const roadGap=new Float32Array(cells).fill(99);
  for(const road of route.roads){
    if(due())yield;
    const half=road.lane?.half??road.halfWidth??4.42;
    for(let s=0;s<=road.length;s+=1.5){if(due())yield;
      const p=road.at(s);
      if(p.x<x0-40||p.x>x0+nx+40||p.y<y0-40||p.y>y0+ny+40)continue;
      for(let j=Math.max(0,Math.floor(p.y-y0-40));j<Math.min(ny,Math.ceil(p.y-y0+40));j++)
        {if(due())yield;for(let i=Math.max(0,Math.floor(p.x-x0-40));i<Math.min(nx,Math.ceil(p.x-x0+40));i++){
          const d=Math.hypot(x0+i+.5-p.x,y0+j+.5-p.y)-half;
          if(d<roadGap[j*nx+i])roadGap[j*nx+i]=d;
        }}
    }
  }
  const gapAt=(x,y)=>{const k=cell(x,y);return k<0?99:roadGap[k]};

  // ---- Footprints, in plan only: the ground is raised before any wall is placed.
  const bodies=[];
  function footprint(outline,apron){
    let lx=Infinity,ly=Infinity,hx=-Infinity,hy=-Infinity;
    for(const [x,y] of outline){lx=Math.min(lx,x);ly=Math.min(ly,y);hx=Math.max(hx,x);hy=Math.max(hy,y)}
    for(let j=Math.max(0,Math.floor(ly-y0));j<=Math.min(ny-1,Math.ceil(hy-y0));j++)
      for(let i=Math.max(0,Math.floor(lx-x0));i<=Math.min(nx-1,Math.ceil(hx-x0));i++){
        const px=x0+i+.5,py=y0+j+.5;let inside=false;
        for(let a=0,b=outline.length-1;a<outline.length;b=a++){
          const [ax,ay]=outline[a],[bx,by]=outline[b];
          if((ay>py)!==(by>py)&&px<(bx-ax)*(py-ay)/(by-ay)+ax)inside=!inside;
        }
        if(inside){const k=j*nx+i;solid[k]=1;apronOf[k]=Math.max(apronOf[k],apron)}
      }
  }
  for(const f of fins){
    if(due())yield;
    const path=spline(f.path),body={...f,path,kind:f.flat?'ledge':'fin'};
    body.halfAt=(u,h)=>{
      const e=Math.min(u,path.L-u),nose=Math.min(f.nose,path.L/2);
      const end=e>=nose?1:.3+.7*Math.sqrt(Math.max(0,1-((nose-e)/nose)**2));
      const swell=f.flat?1:1+.3*Math.exp(-h*.25);
      return f.half*end*swell*(1+.10*Math.sin(u*.29+f.seed)+.06*Math.sin(u*.83+2*f.seed));
    };
    const left=[],right=[];
    for(let u=0;u<=path.L;u+=.5){if(due())yield;const p=path.at(u),w=body.halfAt(u,0);left.push([p.x+p.nx*w,p.y+p.ny*w]);right.push([p.x-p.nx*w,p.y-p.ny*w])}
    body.outline=[...left,...right.reverse()];
    footprint(body.outline,f.apron);bodies.push(body);
  }
  for(const t of towers){
    if(due())yield;
    const rand=random(9100+t.seed),phase=[0,1,2,3].map(()=>rand(0,TAU));
    const body={...t,phase};
    // Footprint radius by angle; the shape adds the height profile.
    body.radius=a=>{
      const angular=t.kind==='butte'?1/Math.sqrt(Math.sqrt(Math.cos(a)**4+Math.sin(a)**4)):1;
      return angular*(1+.07*Math.sin(3*a+phase[0])+.05*Math.sin(5*a+phase[1])+.03*Math.sin(9*a+phase[2]));
    };
    body.outline=[];
    // The foot flares out beyond the wall (see the shapes in buildTower).
    const flare={butte:1.3,spire:1.3,hoodoo:1.36,pedestal:1.8,stub:1.36,beehive:1.05}[t.kind];
    for(let k=0;k<48;k++){if(due())yield;const a=TAU*k/48,r=body.radius(a)*flare;body.outline.push([t.x+t.rx*r*Math.cos(a),t.y+t.ry*r*Math.sin(a)])}
    footprint(body.outline,{butte:0,spire:0,beehive:.9,pedestal:.5,stub:1.2,hoodoo:.6}[t.kind]);
    bodies.push(body);
  }
  // The arch itself: piers and abutments as solid rock (the opening stays free).
  const archSkew=u=>1.1*Math.sin(u*.21)+u*.14,archDepth=u=>2.25+1.35*Math.sin(.18*u+.5)**2+3.1;
  // The way through the arch stays open: nothing solid is put down in it.
  const gate=(x,y)=>Math.abs(x-arch.x+.6)<10.5&&Math.abs(y-arch.y-archSkew(x-arch.x))<16;
  const archUs=[];
  for(let u=-22.5;u<=40;u+=1.5){if(due())yield;if(Math.abs(u+.6)>11.6)archUs.push(u);}
  {
    // Two separate footprints: the opening between them is not solid.
    const west=archUs.filter(u=>u<0),east=archUs.filter(u=>u>0);
    for(const part of [west,east]){if(due())yield;
      const ring=[...part.map(u=>[arch.x+u,arch.y+archSkew(u)+archDepth(u)*.75]),
        ...[...part].reverse().map(u=>[arch.x+u,arch.y+archSkew(u)-archDepth(u)*.75])];
      footprint(ring,0);
    }
  }

  // Ribs of the rimrock outcrops: planned here, so their footprints count as rock.
  const slabs=[],ribs=random(3313);
  for(const [cx,cy,count,size,strike] of outcrops){
    if(due())yield;
    const along=[Math.cos(strike),Math.sin(strike)],across=[-along[1],along[0]],dip=ribs(.32,.5);
    for(let k=0;k<count;k++){if(due())yield;
      const o=(k-(count-1)/2)*size*1.05+ribs(-.3,.3)*size,l=ribs(-.5,.5)*size;
      const x=cx+across[0]*o+along[0]*l,y=cy+across[1]*o+along[1]*l;
      const hx=size*ribs(.8,1.45),hy=size*ribs(.34,.52),hz=size*ribs(.32,.5),yaw=strike+ribs(-.14,.14);
      slabs.push({x,y,hx,hy,hz,yaw,pitch:ribs(-.09,.09),roll:dip+ribs(-.08,.08)});
      const c=Math.cos(yaw),si=Math.sin(yaw),wy=hy*Math.cos(dip)+hz*Math.sin(dip);
      footprint([[1,1],[-1,1],[-1,-1],[1,-1]].map(([a,b])=>[x+c*a*hx-si*b*wy,y+si*a*hx+c*b*wy]),.25);
    }
  }
  // ---- Distance to solid rock (chamfer transform), carrying the apron height.
  const dist=new Float32Array(cells),carry=new Float32Array(cells);
  for(let k=0;k<cells;k++){if(due())yield;dist[k]=solid[k]?0:1e9;carry[k]=apronOf[k]}
  const relax=(k,q,w)=>{if(dist[q]+w<dist[k]){dist[k]=dist[q]+w;carry[k]=carry[q]}};
  for(let j=0;j<ny;j++){if(due())yield;for(let i=0;i<nx;i++){
    if(due())yield;
    const k=j*nx+i;
    if(i>0)relax(k,k-1,1);
    if(j>0){relax(k,k-nx,1);if(i>0)relax(k,k-nx-1,1.414);if(i<nx-1)relax(k,k-nx+1,1.414)}
  }}
  for(let j=ny-1;j>=0;j--){if(due())yield;for(let i=nx-1;i>=0;i--){
    if(due())yield;
    const k=j*nx+i;
    if(i<nx-1)relax(k,k+1,1);
    if(j<ny-1){relax(k,k+nx,1);if(i<nx-1)relax(k,k+nx+1,1.414);if(i>0)relax(k,k+nx-1,1.414)}
  }}

  // ---- The raised ground: debris aprons, slickrock domes, drifts, the arch's own rubble.
  const domeRise=new Float32Array(cells);
  // Each shape is laid over the cells of its own box.
  function stamp(cx,cy,reach,lift){
    for(let j=Math.max(0,Math.floor(cy-reach-y0));j<=Math.min(ny-1,Math.ceil(cy+reach-y0));j++)
      for(let i=Math.max(0,Math.floor(cx-reach-x0));i<=Math.min(nx-1,Math.ceil(cx+reach-x0));i++)lift(j*nx+i,x0+i+.5,y0+j+.5);
  }
  for(let k=0;k<cells;k++){
    if(due())yield;
    const A=carry[k];
    if(A>0&&dist[k]<4*A+4){
      const x=x0+k%nx+.5,y=y0+Math.floor(k/nx)+.5;
      const reach=(2.2+3.1*A)*(1+.22*Math.sin(.31*x+.17*y)+.12*Math.sin(.7*y-.4*x));
      rise[k]=A*(1-clamp(dist[k]/reach,0,1))**2;
    }
  }
  for(const [cx,cy,rx,ry,h] of domes){if(due())yield;stamp(cx,cy,Math.max(rx,ry)*1.2,(k,x,y)=>{
    const q=((x-cx)/rx)**2+((y-cy)/ry)**2;
    if(q>=1.3)return;
    const wobble=1+.10*Math.sin(Math.atan2(y-cy,x-cx)*3+cx)+.05*Math.sin(.3*x+.2*y),s=q/wobble;
    if(s<1)domeRise[k]=Math.max(domeRise[k],h*(1-s)**1.45*(1+.06*Math.sin(.41*x-.27*y)));
  });}
  for(const [cx,cy,rx,ry,h,a] of drifts){
    if(due())yield;
    const c=Math.cos(a),s=Math.sin(a);
    stamp(cx,cy,Math.max(rx,ry),(k,x,y)=>{
      const u=((x-cx)*c+(y-cy)*s)/rx,v=(-(x-cx)*s+(y-cy)*c)/ry,q=u*u+v*v;
      if(q<1)rise[k]=Math.max(rise[k],h*(1-q)**1.6);
    });
  }
  // The rubble heaps at the foot of the arch (geology.js) become ground the car climbs.
  for(const side of [-1,1]){
    if(due())yield;
    const hx=arch.x+side*(side>0?21:15),sx=side>0?21:10,h=.85*(side>0?5.8:4.2);
    stamp(hx,arch.y,Math.max(sx,15),(k,x,y)=>{
      const q=Math.hypot((x-hx)/sx,(y-arch.y)/15);
      if(q<1)rise[k]=Math.max(rise[k],h*(1-q)**1.6);
    });
  }
  for(let k=0;k<cells;k++){if(due())yield;rise[k]=Math.max(rise[k],domeRise[k]);}
  const ownRise=(x,y)=>sample(rise,x,y);
  const before=route.talus.rise;
  route.talus.rise=(x,y)=>Math.max(before(x,y),x<x0||y<y0||x>x0+nx||y>y0+ny?0:sample(rise,x,y));
  const ground=(x,y)=>route.surface(x,y);
  // Debris fans of the butte, the mesa and the spire, with their mesa-like shadows.
  for(const b of bodies){if(due())yield;if(b.kind==='butte'||b.kind==='spire')
    route.talus.add(b.x,b.y,height(b.x,b.y),b.rx*(b.kind==='spire'?1.25:1),b.ry*(b.kind==='spire'?1.25:1),b.h*(b.kind==='spire'?.8:1),b.phase[0]);}

  // ---- Surfaces.
  let patches=0,material=M.sandstoneDetail;
  function quad(A,B,C,D,hint,paint,far){
    const center=[0,1,2].map(k=>(A[k]+B[k]+C[k]+D[k])*.25);
    let u=[0,1,2].map(k=>(B[k]-A[k]+D[k]-C[k])*.5);
    const v=[0,1,2].map(k=>(C[k]-A[k]+D[k]-B[k])*.5);
    let n=cross(u,v);const len=Math.hypot(...n);
    if(len<.02)return;
    if(dot(n,hint)<0){u=u.map(q=>-q);n=n.map(q=>-q)}
    const nn=n.map(q=>q/len),col=paint(center,nn);
    detail.patch(center,u,v,col,0,material);patches++;
    if(far){
      const lu=Math.hypot(...u),lv=Math.hypot(...v);
      if(Math.abs(nn[2])>.8)land.add(...center,lu*1.25,lv*1.25,.35,col,Math.atan2(u[1],u[0]),.99,8,-nn[0]/nn[2],-nn[1]/nn[2],43);
      else land.add(...center,lu*1.3,.55,lv*1.3,col,Math.atan2(u[1],u[0]),.99,8,0,0,43);
    }
  }
  const tints={fin:[1,1,1],ledge:[1.04,1.01,.97],butte:[.97,.94,.92],spire:[.97,.94,.92],beehive:[1,1,1],pedestal:[1.02,1,.98],stub:[1,1,1],hoodoo:[1.03,.99,.95]};
  const obstacles=[];
  const obstacle=(x,y,r,top)=>obstacles.push({x,y,r,bottom:ground(x,y),top});

  function* buildFin(b){
    const {path}=b,L=path.L,f={tint:tints[b.kind],seed:b.seed,varnish:b.flat?.35:.85,cap:b.flat?.45:b.seed%2?1.1:0,capMix:.45,rand:random(7700+b.seed)};
    let mean=0,n=0;
    for(let u=0;u<=L;u+=2){if(due())yield;const p=path.at(u);mean+=ground(p.x,p.y);n++}
    mean/=n;
    const memo=new Map();
    const base=(u,side)=>{
      const key=u*2+side;let g=memo.get(key);
      if(g===undefined){const p=path.at(u),w=b.halfAt(u,0);g=ground(p.x+side*p.nx*w,p.y+side*p.ny*w)-.7;memo.set(key,g)}
      return g;
    };
    // A ledge is a bench: its top stands above the uphill side and its face looks
    // downhill. A fin's crest follows the slope halfway.
    const top=b.flat?u=>Math.max(base(u,1),base(u,-1))+.7+.6*b.crest(u)
      :u=>{const p=path.at(u);return .55*(base(u,1)+base(u,-1))*.5+.385+.45*mean+b.crest(u)};
    const win=b.window;
    function width(side,u,z,g){
      const h=z-g-.7,zt=top(u);
      let w=b.halfAt(u,Math.max(0,h));
      const r=b.shoulder,below=zt-z;
      if(below<r)w*=.32+.68*Math.sqrt(Math.max(0,1-((r-below)/r)**2));
      for(const a of b.alcoves??[])if(a.side===side){
        const q=((u-a.u)/a.a)**2+((h-a.h)/a.b)**2;
        if(q<1)w-=a.d*Math.sqrt(1-q);
      }
      return Math.max(.35,w);
    }
    function point(side,u,z){
      const p=path.at(u),g=base(u,side),w=width(side,u,z,g);
      // Bedding ledges: the harder beds stand out of the wall.
      const lip=b.flat?0:bedding(p.x,p.y,z).lip*.32;
      return [p.x+side*p.nx*(w+lip),p.y+side*p.ny*(w+lip),z];
    }
    const steps=Math.ceil(L/1.0),du=L/steps;
    let zmin=Infinity,zmax=-Infinity;
    for(let i=0;i<=steps;i++){if(due())yield;const u=i*du;zmin=Math.min(zmin,base(u,1),base(u,-1));zmax=Math.max(zmax,top(u))}
    const rings=Math.max(3,Math.ceil((zmax-zmin)/.8));
    const level=(u,side,t)=>{const g=base(u,side);return g+(top(u)-g)*t};
    const inWindow=(u,z)=>{
      if(!win)return false;
      const p=path.at(u),h=z-ground(p.x,p.y);
      return ((u-win.u)/win.a)**2+((h-win.h)/win.b)**2<1;
    };
    for(const side of [-1,1]){if(due())yield;
      for(let i=0;i<steps;i++){if(due())yield;
        const u=i*du,u2=u+du;
        for(let j=0;j<rings;j++){if(due())yield;
          const t1=j/rings,t2=(j+1)/rings;
          const A=point(side,u,level(u,side,t1)),B=point(side,u2,level(u2,side,t1));
          const C=point(side,u,level(u,side,t2)),D=point(side,u2,level(u2,side,t2));
          const zc=(A[2]+D[2])*.5;
          if(inWindow(u+du/2,zc))continue;
          const p=path.at(u+du/2),zt=top(u+du/2),g=base(u+du/2,side)+.7;
          const ctx={along:u+side*.37*L,below:zt-zc,above:zc-g};
          quad(A,B,C,D,[side*p.nx,side*p.ny,0],(c,nn)=>redRock(...c,nn,ctx,f),j%2===0&&i%2===0);
        }
      }
    }
    // The blunt noses at both ends.
    for(const [u,dir] of [[0,-1],[L,1]]){if(due())yield;
      const p=path.at(u);
      for(let j=0;j<rings;j++){if(due())yield;
        const t1=j/rings,t2=(j+1)/rings;
        const A=point(1,u,level(u,1,t1)),B=point(-1,u,level(u,-1,t1)),C=point(1,u,level(u,1,t2)),D=point(-1,u,level(u,-1,t2));
        const k=Math.max(1,Math.ceil(Math.hypot(A[0]-B[0],A[1]-B[1])/1.1));
        const l=(P,Q,t)=>P.map((v,q)=>v+(Q[q]-v)*t);
        for(let m=0;m<k;m++){if(due())yield;
          const a=l(A,B,m/k),bb=l(A,B,(m+1)/k),c=l(C,D,m/k),d=l(C,D,(m+1)/k),zc=(a[2]+d[2])*.5;
          const ctx={along:u+3*m,below:top(u)-zc,above:zc-base(u,1)-.7};
          // A rounded nose: the middle of the end face bulges out a little.
          const bulge=.45*Math.sin(Math.PI*(m+.5)/k);
          const push=P=>[P[0]+dir*p.tx*bulge,P[1]+dir*p.ty*bulge,P[2]];
          quad(push(a),push(bb),push(c),push(d),[dir*p.tx,dir*p.ty,0],(cc,nn)=>redRock(...cc,nn,ctx,f),j%2===0&&m%2===0);
        }
      }
    }
    // The crest: a strip across the rounded top.
    for(let i=0;i<steps;i++){if(due())yield;
      const u=i*du,u2=u+du,a1=point(1,u,top(u)),b1=point(-1,u,top(u)),a2=point(1,u2,top(u2)),b2=point(-1,u2,top(u2));
      const span=Math.hypot(a1[0]-b1[0],a1[1]-b1[1]),k=Math.max(1,Math.ceil(span/1.2));
      const at=(P,Q,s)=>{const crown=(b.flat?.08:.22)*Math.min(span,3)*(1-(2*s-1)**2);return [P[0]+(Q[0]-P[0])*s,P[1]+(Q[1]-P[1])*s,P[2]+(Q[2]-P[2])*s+crown]};
      for(let m=0;m<k;m++){if(due())yield;
        const A=at(a1,b1,m/k),B=at(a2,b2,m/k),C=at(a1,b1,(m+1)/k),D=at(a2,b2,(m+1)/k);
        const ctx={along:u,below:0,above:9};
        quad(A,B,C,D,[0,0,1],(c,nn)=>redRock(...c,nn,ctx,f),m%2===0&&i%2===0);
      }
    }
    // The window: its soffit, sill and jambs run through the fin.
    if(win){
      const steps=Math.ceil(TAU*Math.sqrt((win.a**2+win.b**2)/2)/.8);
      const p0=path.at(win.u),hole=[p0.x,p0.y,ground(p0.x,p0.y)+win.h];
      const rim=s=>{const a=TAU*s/steps,u=win.u+win.a*Math.cos(a),p=path.at(u);return [u,ground(p.x,p.y)+win.h+win.b*Math.sin(a)]};
      for(let s=0;s<steps;s++){if(due())yield;
        const [ua,za]=rim(s),[ub,zb]=rim(s+1);
        const A=point(1,ua,za),B=point(1,ub,zb),C=point(-1,ua,za),D=point(-1,ub,zb);
        for(let m=0;m<3;m++){if(due())yield;
          const l=(P,Q,t)=>P.map((v,k)=>v+(Q[k]-v)*t);
          const a=l(A,C,m/3),bb=l(B,D,m/3),c=l(A,C,(m+1)/3),d=l(B,D,(m+1)/3);
          const centre=[(a[0]+d[0])/2,(a[1]+d[1])/2,(a[2]+d[2])/2];
          const ctx={along:ua,below:top(ua)-za,above:za-ground(p0.x,p0.y)};
          quad(a,bb,c,d,sub(hole,centre),(cc,nn)=>shade(redRock(...cc,nn,ctx,f),nn[2]<-.3?.78:.9),false);
        }
      }
    }
    // Contact: the car meets the foot of the wall.
    for(let u=0;u<=L;u+=1.5){if(due())yield;
      const p=path.at(u),w=b.halfAt(u,0);
      if(w>.3)obstacle(p.x,p.y,Math.min(w+.15,6),top(u));
    }
    // Shadow volumes: a thin ellipsoid per stretch of the fin.
    if(!b.flat){
      const pieces=Math.max(1,Math.round(L/38));
      for(let q=0;q<pieces;q++){if(due())yield;
        const a=path.at(L*q/pieces),e=path.at(L*(q+1)/pieces),m=path.at(L*(q+.5)/pieces);
        const g=ground(m.x,m.y),h=top(L*(q+.5)/pieces)-g;
        route.archShadows.push({x:(a.x+e.x)/2,y:(a.y+e.y)/2,z:g,rx:Math.abs(e.x-a.x)*.5+b.half*.55,ry:Math.abs(e.y-a.y)*.5+b.half*.55,h});
      }
    }
  }

  function* buildTower(b){
    const f={tint:tints[b.kind],seed:b.seed,varnish:b.kind==='butte'||b.kind==='spire'?1:.6,
      cap:{butte:3.2,spire:2.2,hoodoo:1.3,pedestal:0,stub:0,beehive:0}[b.kind],rand:random(8800+b.seed),
      // A butte keeps a pale rim bed; a hoodoo wears a cap of darker, harder rock.
      capTone:b.kind==='hoodoo'?capRock:paleRim,capMix:b.kind==='hoodoo'?.8:.5};
    const zc=ground(b.x,b.y),H=b.h,kind=b.kind;
    // shape(a,s): horizontal radius factor and height fraction at the profile parameter s.
    let shape,rings,paint=redRock,capDome=0;
    // Slickrock takes the sparse, irregular joints of the granite detail.
    material=kind==='beehive'?M.graniteDetail:M.sandstoneDetail;
    if(kind==='beehive'){
      paint=slickRock;rings=Math.ceil(Math.max(H,Math.max(b.rx,b.ry))*1.4/.8);
      shape=(a,s)=>{const th=s*Math.PI/2*.94;return [Math.cos(th)**.8*(1+.05*Math.sin(4*a+s*3+b.phase[3])),Math.sin(th)/Math.sin(Math.PI/2*.94)]};
      capDome=.4;
    }else if(kind==='hoodoo'){
      rings=Math.ceil(H/.55);
      const capAt=.82;
      shape=(a,s)=>{
        if(s>capAt)return [1.2+.07*Math.sin(3*a+b.phase[1])-.12*smooth((s-.95)/.05),s];
        // Necks at the soft beds, bulges at the harder ones: a totem of stacked beds.
        const neck=.24*Math.sin(Math.PI*s/capAt)**1.5+.11*Math.sin(s*17+b.phase[2])+.06*Math.sin(s*31+b.phase[3]);
        return [(1-neck)*(1+.35*(1-s/.16)**2*(s<.16)),s];
      };
      capDome=.35;
    }else if(kind==='pedestal'){
      rings=Math.ceil(H/.55);
      shape=(a,s)=>[1.25-.55*Math.sin(Math.PI*.5*s)+.08*Math.sin(s*11+b.phase[2])+.5*(1-s/.2)**2*(s<.2),s];
    }else if(kind==='stub'){
      rings=Math.ceil(H/.7);
      shape=(a,s)=>[1+.35*Math.exp(-s*5)-.12*s,s];
    }else{
      // Butte and spire: a sheer wall on a short debris skirt, benches at the hard beds.
      rings=Math.ceil(H/(kind==='spire'?.55:.62));
      shape=(a,s)=>{
        const step=.05*smooth((s-.34)/.03)+.045*smooth((s-.66)/.03)+.06*smooth((s-.86)/.04);
        const groove=(.5+.5*Math.cos((kind==='spire'?5:13)*a+b.phase[2]+.4*Math.sin(4*a+s*3)))**9;
        const taper=kind==='spire'?.18*s:0;
        return [1+.30*Math.exp(-s*9)-step-taper-groove*(.04+.07*s),s];
      };
    }
    const summit=a=>H*(kind==='butte'?1+.03*Math.sin(3*a+b.phase[3])+.015*Math.sin(7*a+b.phase[1]):
      kind==='stub'?1+.12*Math.sin(2*a+b.phase[1]):1+.02*Math.sin(2*a+b.phase[1]));
    const count=Math.max(12,Math.ceil(TAU*Math.max(b.rx,b.ry)*1.05/(kind==='hoodoo'||kind==='pedestal'?.45:.95)));
    const baseOf=a=>{const r=b.radius(a);return ground(b.x+b.rx*r*Math.cos(a),b.y+b.ry*r*Math.sin(a))-.7};
    function point(a,s){
      const r=b.radius(a),[k,t]=shape(a,s),g=baseOf(a),zt=zc+summit(a);
      const z=g+(zt-g)*t,x=b.x+b.rx*r*k*Math.cos(a),y=b.y+b.ry*r*k*Math.sin(a);
      const lip=kind==='butte'||kind==='spire'?bedding(x,y,z).lip*.28:0;
      return [x+lip*Math.cos(a),y+lip*Math.sin(a),z];
    }
    let grid=[];
    for(let j=0;j<=rings;j++){if(due())yield;const row=[];for(let i=0;i<=count;i++){if(due())yield;row.push(point(TAU*(i%count)/count,j/rings));}grid.push(row)}
    for(let j=0;j<rings;j++){if(due())yield;for(let i=0;i<count;i++){if(due())yield;
      const A=grid[j][i],B=grid[j][i+1],C=grid[j+1][i],D=grid[j+1][i+1],a=TAU*(i+.5)/count;
      const zcen=(A[2]+D[2])*.5,ctx={along:a*Math.max(b.rx,b.ry),below:zc+summit(a)-zcen,above:zcen-baseOf(a)-.7};
      quad(A,B,C,D,[Math.cos(a),Math.sin(a),0],(c,nn)=>paint(...c,nn,ctx,f),j%2===0&&i%2===0);
    }}
    // The top: rings closing towards the middle, slightly domed.
    const top=grid[rings],cx=top.reduce((s,p)=>s+p[0],0)/(count+1),cy=top.reduce((s,p)=>s+p[1],0)/(count+1);
    const rmax=Math.max(...top.map(p=>Math.hypot(p[0]-cx,p[1]-cy)));
    if(rmax>.3){
      const capRings=Math.max(1,Math.ceil(rmax/1.1));
      const capPoint=(i,q)=>{const p=top[i%count];const lift=capDome*rmax*(1-q*q)*.6+(kind==='butte'?.25*(1-q):0);
        return [cx+(p[0]-cx)*q,cy+(p[1]-cy)*q,p[2]+(zc+H-p[2])*(1-q)*.3+lift]};
      // Inner rings take every second or fourth rim point: the samples keep their size.
      for(let m=0;m<capRings;m++){if(due())yield;for(let i=0,stride=Math.max(1,2**Math.floor(Math.log2(capRings/(m+1))));i<count;i+=stride){if(due())yield;
        const q1=(m+1)/capRings,q0=m/capRings,i2=Math.min(count,i+stride);
        const A=capPoint(i,q1),B=capPoint(i2,q1),C=capPoint(i,q0),D=capPoint(i2,q0);
        const ctx={along:i,below:0,above:H};
        quad(A,B,C,D,[0,0,1],(c,nn)=>paint(...c,nn,ctx,f),m%2===0&&i%2===0);
      }}
    }
    // The balanced rock: a boulder of the hard cap bed resting on the pedestal.
    if(kind==='pedestal'){
      const R=3.1,zb=zc+summit(0)-.35,steps=Math.ceil(TAU*R/.6),rs=10;
      const ball=(a,s)=>{const th=s*Math.PI,k=Math.sin(th)*(1+.06*Math.sin(3*a+1)+.04*Math.sin(5*a));
        return [b.x+.4+R*1.15*k*Math.cos(a),b.y-.2+R*.95*k*Math.sin(a),zb+R*.78*(1-Math.cos(th))]};
      const g2={...f,cap:0,varnish:1.2,tint:[.92,.86,.84]};
      for(let j=0;j<rs;j++){if(due())yield;for(let i=0;i<steps;i++){if(due())yield;
        const a=TAU*i/steps,a2=TAU*(i+1)/steps;
        const A=ball(a,j/rs),B=ball(a2,j/rs),C=ball(a,(j+1)/rs),D=ball(a2,(j+1)/rs);
        const mid=[b.x+.4,b.y-.2,zb+R*.78];
        quad(A,B,C,D,sub([(A[0]+D[0])/2,(A[1]+D[1])/2,(A[2]+D[2])/2],mid),(c,nn)=>redRock(...c,nn,{along:i,below:9*(j/rs),above:9},g2),j%2===0&&i%2===0);
      }}
      route.archShadows.push({x:b.x+.4,y:b.y-.2,z:zb,rx:3,ry:2.6,h:R*1.5});
    }
    for(let i=0;i<24;i++){if(due())yield;
      const a=TAU*i/24,r=b.radius(a),[k]=shape(a,0);
      const rr=Math.min(2.4,Math.min(b.rx,b.ry)*.55);
      obstacle(b.x+(b.rx*r*k-rr*.8)*Math.cos(a),b.y+(b.ry*r*k-rr*.8)*Math.sin(a),rr,zc+H);
    }
    if(Math.min(b.rx,b.ry)>4)obstacle(b.x,b.y,Math.min(b.rx,b.ry)*.75,zc+H);
    if(kind!=='butte'&&kind!=='spire'&&H>4)route.archShadows.push({x:b.x,y:b.y,z:zc,rx:b.rx*.8,ry:b.ry*.8,h:H*(kind==='beehive'?1.1:.95)});
  }
  // Surface samples by kind of rock, for the record.
  const stats={};
  const count=(kind,from)=>{stats[kind]=(stats[kind]??0)+patches-from};
  for(const b of bodies){if(due())yield;const from=patches;yield* (b.path?buildFin:buildTower)(b);count(b.kind,from)}
  material=M.sandstoneDetail;
  let from=patches;

  // ---- Slickrock skin over the drivable domes, with potholes on their backs.
  const skinRand=random(4417);
  for(const [cx,cy,rx,ry,h] of domes){
    if(due())yield;
    const holes=[];
    for(let k=0;k<2+Math.floor(skinRand(0,3));k++){if(due())yield;
      const a=skinRand(0,TAU),r=skinRand(0,.45);
      holes.push([cx+rx*r*Math.cos(a),cy+ry*r*Math.sin(a),skinRand(.6,1.7)]);
    }
    const f={seed:cx*.13+cy*.07,rand:skinRand};
    const step=1.05;
    for(let y=cy-ry*1.15;y<=cy+ry*1.15;y+=step){if(due())yield;for(let x=cx-rx*1.15;x<=cx+rx*1.15;x+=step){if(due())yield;
      const k=cell(x,y);
      if(k<0)continue;
      const d=domeRise[k];
      // A ragged rim where the rock dips under the sand.
      if(d<.12+.22*(.5+.5*Math.sin(.9*x+.6*y)*Math.sin(.5*y-.7*x)))continue;
      const z=ground(x,y),gx=(ground(x+.5,y)-ground(x-.5,y)),gy=(ground(x,y+.5)-ground(x,y-.5));
      const centre=[x,y,z+.04],u=[step,0,gx*step],v=[0,step,gy*step],nn=cross(u,v),l=Math.hypot(...nn);
      const col=slickRock(x,y,z,nn.map(q=>q/l),{above:d},f);
      detail.patch(centre,u,v,col,0,M.graniteDetail);patches++;
      if(Math.round((x-cx)/step)%2===0&&Math.round((y-cy)/step)%2===0)land.add(...centre,step*1.3,step*1.3,.3,col,0,.99,8,gx,gy,43);
      bare[k]=1;
    }}
    // Potholes: dark, weathered hollows with sand in the bottom.
    for(const [hx,hy,hr] of holes){if(due())yield;
      const z=ground(hx,hy),gx=ground(hx+.5,hy)-ground(hx-.5,hy),gy=ground(hx,hy+.5)-ground(hx,hy-.5),a=skinRand(0,TAU);
      land.add(hx,hy,z+.07,hr*.62,hr*.5,.035,shade(navajo[0],.5),a,.9,8,gx,gy);
      land.add(hx,hy,z+.09,hr*.40,hr*.32,.03,shade(sand,.95),a,.95,8,gx,gy);
    }
    // Sand drifted over the rim of the dome hides where the rock dips under it.
    for(let n=0;n<(rx+ry)*5;n++){if(due())yield;
      const a=skinRand(0,TAU),r=skinRand(.72,1.02),x=cx+rx*r*Math.cos(a),y=cy+ry*r*Math.sin(a),k=cell(x,y);
      if(k<0||domeRise[k]>.6)continue;
      const z=ground(x,y),gx=ground(x+.5,y)-ground(x-.5,y),gy=ground(x,y+.5)-ground(x,y-.5);
      land.add(x,y,z+.06,skinRand(.9,1.6),skinRand(.5,.9),.04,shade(sand,skinRand(.88,1.02)),a+Math.PI/2,.75,7,gx,gy);
    }
  }

  count('slickrock',from);from=patches;
  // ---- Fallen blocks, boulders and rubble at the foot of the rock.
  const rub=random(5309);
  const near=(x,y)=>{const k=cell(x,y);return k<0?99:dist[k]};
  const blocks=[];
  // A block broken off the wall: a slab with its own bedding, tipped over and half buried.
  function block(x,y,hx,hy,hz,yaw,pitch,roll,f){
    const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
    const zc=ground(x,y)+hz*(.45-.3*Math.abs(sp)-.3*Math.abs(sr));
    const rot=([a,b,c])=>{
      let y1=b*cr-c*sr,z1=b*sr+c*cr;
      let x2=a*cp+z1*sp,z2=-a*sp+z1*cp;
      return [x+x2*cy-y1*sy,y+x2*sy+y1*cy,zc+z2];
    };
    const faces=[[[1,0,0],[0,1,0],[0,0,1]],[[-1,0,0],[0,-1,0],[0,0,1]],[[0,1,0],[-1,0,0],[0,0,1]],
      [[0,-1,0],[1,0,0],[0,0,1]],[[0,0,1],[1,0,0],[0,1,0]]];
    const half=[hx,hy,hz];
    // Each corner is pulled a little out of square: broken rock, not masonry.
    const corner=Array.from({length:8},()=>[0,1,2].map(k=>f.rand(-.2,.2)*half[k]));
    const warp=q=>{
      const w=q.map((v,k)=>clamp(.5+.5*v/half[k],0,1)),out=[...q];
      for(let i=0;i<8;i++){
        const g=(i&1?w[0]:1-w[0])*(i&2?w[1]:1-w[1])*(i&4?w[2]:1-w[2]);
        for(let k=0;k<3;k++)out[k]+=g*corner[i][k];
      }
      // Top edges are worn round.
      out[2]-=.12*hz*(Math.abs(q[0]/hx)**4+Math.abs(q[1]/hy)**4)*w[2];
      return out;
    };
    for(const [n,eu,ev] of faces){
      const lu=Math.abs(eu[0]*hx+eu[1]*hy+eu[2]*hz),lv=Math.abs(ev[0]*hx+ev[1]*hy+ev[2]*hz);
      const ku=Math.max(1,Math.ceil(2*lu/.8)),kv=Math.max(1,Math.ceil(2*lv/.8));
      const c=n.map((v,k)=>v*half[k]),normal=rot(n).map((v,k)=>v-[x,y,zc][k]);
      for(let i=0;i<ku;i++)for(let j=0;j<kv;j++){
        const P=(a,b)=>rot(warp(c.map((v,k)=>v+eu[k]*lu*(2*a/ku-1)*.985+ev[k]*lv*(2*b/kv-1)*.985)));
        const A=P(i,j),B=P(i+1,j),C=P(i,j+1),D=P(i+1,j+1);
        if(Math.max(A[2],B[2],C[2],D[2])<ground(A[0],A[1])-.3)continue;
        const zm=(A[2]+D[2])/2;
        quad(A,B,C,D,normal,(cc,nn)=>redRock(...cc,nn,{along:i+5*j,below:Math.max(0,zc+hz-zm),above:zm-ground(cc[0],cc[1])+.3},f),i%2===0&&j%2===0);
      }
    }
    return zc+Math.abs(hx*sp)+cp*(Math.abs(hy*sr)+hz*cr);
  }
  for(const b of slabs){
    if(due())yield;
    const crest=block(b.x,b.y,b.hx,b.hy,b.hz,b.yaw,b.pitch,b.roll,{tint:[1.03,1,.97],seed:b.x,varnish:.4,cap:.25,capTone:paleRim,capMix:.35,rand:rub});
    for(const side of [-1,0,1]){if(due())yield;obstacle(b.x+side*.6*b.hx*Math.cos(b.yaw),b.y+side*.6*b.hx*Math.sin(b.yaw),Math.max(.5,b.hy*.9),crest);}
  }
  // Small broken blocks close under the walls.
  for(let n=0,tries=0;n<150&&tries<6000;tries++){
    if(due())yield;
    const x=rub(x0+5,x0+nx-5),y=rub(y0+5,y0+ny-5),d=near(x,y);
    if(d<.8||d>5||gapAt(x,y)<7||domeRise[cell(x,y)]>.05||gate(x,y))continue;
    const s=rub(.4,1.15);
    if(blocks.some(o=>Math.hypot(o.x-x,o.y-y)<o.s+s+.4))continue;
    blocks.push({x,y,s});n++;
    const crest=block(x,y,s,s*rub(.5,.9),s*rub(.4,.75),rub(0,TAU),rub(-.4,.4),rub(-.4,.4),{tint:[1,1,1],seed:y,varnish:.4,cap:0,rand:rub});
    if(s>.7)obstacle(x,y,s*.6,crest);
  }
  for(let n=0,tries=0;n<46&&tries<4000;tries++){
    if(due())yield;
    const x=rub(x0+5,x0+nx-5),y=rub(y0+5,y0+ny-5),d=near(x,y);
    if(d<1.5||d>9||gapAt(x,y)<9||domeRise[cell(x,y)]>.05||gate(x,y))continue;
    const s=rub(.9,2.6)*(d<4?1.25:1);
    if(blocks.some(o=>Math.hypot(o.x-x,o.y-y)<o.s+s+1))continue;
    blocks.push({x,y,s});n++;
    const hx=s,hy=s*rub(.45,.9),hz=s*rub(.35,.7),yaw=rub(0,TAU);
    const crest=block(x,y,hx,hy,hz,yaw,rub(-.35,.35),rub(-.25,.25),{tint:[1,1,1],seed:x,varnish:.6,cap:0,rand:rub});
    obstacle(x,y,hy*.95,crest);
    if(hx>1.4*hy)for(const side of [-1,1]){if(due())yield;obstacle(x+side*.55*hx*Math.cos(yaw),y+side*.55*hx*Math.sin(yaw),hy*.8,crest);}
  }
  count('blocks',from);from=patches;
  // Rubble: smaller and sandier with the distance from the wall.
  let clasts=0;
  for(let tries=0;tries<30000&&clasts<1300;tries++){
    if(due())yield;
    const x=rub(x0+2,x0+nx-2),y=rub(y0+2,y0+ny-2),d=near(x,y);
    if(d<.6||d>16||gapAt(x,y)<5)continue;
    if(rub(0,1)>Math.exp(-d/4.5))continue;
    const k=cell(x,y),z=ground(x,y);
    if(domeRise[k]>.15&&rub(0,1)<.7)continue;
    const fade=smooth(d/14),b=rub(.1,.52)*(1.1-.5*fade),hgt=b*rub(.3,.6),a=rub(0,TAU);
    const col=shade(mix(bedding(x,y,z+rub(0,8)).col,sand,.15+fade*.5),rub(.84,1.1));
    land.add(x,y,z+b*.04,b*1.38,b,hgt,col,a,.99,8,0,0,43);
    detail.clast(x,y,z,b*1.53,b*1.15,hgt*1.38,a,col);
    patches+=12;clasts++;

  }
  // Drifted sand: pale ripple-free sheets over the raised drifts.
  const sandRand=random(7781);
  for(const [cx,cy,rx,ry,h,a] of drifts){
    if(due())yield;
    const c=Math.cos(a),s=Math.sin(a);
    for(let n=0;n<rx*ry*1.1;n++){if(due())yield;
      const r=Math.sqrt(sandRand(0,1)),b=sandRand(0,TAU),u=r*rx*Math.cos(b),v=r*ry*Math.sin(b);
      const x=cx+u*c-v*s,y=cy+u*s+v*c,z=ground(x,y);
      const gx=(ground(x+.5,y)-ground(x-.5,y)),gy=(ground(x,y+.5)-ground(x,y-.5));
      land.add(x,y,z+.03,sandRand(.9,1.7),sandRand(.6,1.1),.03,shade(sand,sandRand(.9,1.04)),a+sandRand(-.3,.3),.55*(1-r*r)+.2,7,gx,gy);
    }
  }

  count('rubble',from);
  // ---- What stood here before the rock: plants, stones and their contact points.
  const covered=(x,y)=>{const k=cell(x,y);return k>=0&&(dist[k]<1.2||rise[k]>.3)};
  {
    const d=land.data;let n=0;
    for(let i=0;i<land.count;i++){if(due())yield;
      const k=15*i,layer=d[k+11],m=d[k+14];
      if(i<start&&layer>=7&&layer<=8&&m!==32&&m!==43&&m!==44&&covered(d[k],d[k+1]))continue;
      if(n!==i)d.copyWithin(15*n,k,k+15);
      n++;
    }
    land.count=n;
  }
  for(const list of route.obstacles.values()){
    if(due())yield;
    let w=0;for(const o of list){if(due())yield;if(!covered(o.x,o.y))list[w++]=o;}
    list.length=w;
  }
  // The arch's piers and abutments are solid now too.
  for(const u of archUs){
    if(due())yield;
    const roof=u< -14.6?18.6-(-u-14.6)*4.3:u>15?18.6-(u-15)*.71:18.6;
    if(roof>1.5)obstacle(arch.x+u,arch.y+archSkew(u),Math.min(4.6,archDepth(u)*.78),ground(arch.x+u,arch.y+archSkew(u))+roof);
  }
  for(const o of obstacles){
    if(due())yield;
    const key=Math.floor(o.x/20)+','+Math.floor(o.y/20);
    if(!route.obstacles.has(key))route.obstacles.set(key,[]);
    route.obstacles.get(key).push(o);
  }
  for(let k=0;k<cells;k++){if(due())yield;if(dist[k]<.8)bare[k]=1;}

  // ---- Desert plants in the slots, alcove floors and at the foot of the walls.
  function plant(forest,models){
    const keep=t=>!covered(t.x,t.y);
    for(const list of [forest.trees,forest.understory]){let w=0;for(const t of list)if(keep(t))list[w++]=t;list.length=w}
    const flora=random(6151);
    let placed=0;
    for(let tries=0;tries<9000&&placed<620;tries++){
      const x=flora(x0+3,x0+nx-3),y=flora(y0+3,y0+ny-3),k=cell(x,y),d=dist[k];
      if(d<1.2||d>14||bare[k]>0||gapAt(x,y)<3.5)continue;
      if(flora(0,1)>Math.exp(-(d-1.2)/4))continue;
      const z=ground(x,y),a=flora(0,TAU),gx=ground(x+.5,y)-ground(x-.5,y),gy=ground(x,y+.5)-ground(x,y-.5);
      const pick=flora(0,1),variant=flora(0,1);
      const choose=name=>{const made=models[name];return made?made[Math.floor(variant*made.length)]:null};
      let name,size,tall=false;
      if(pick<.06){name='saguaro';size=flora(2.6,6.5);tall=true}
      else if(pick<.13){name='ocotillo';size=flora(2.8,5);tall=true}
      else if(pick<.19){name='juniper';size=flora(2,3.6);tall=true}
      else if(pick<.27){name='cholla';size=flora(.9,1.9)}
      else if(pick<.30&&d>4){name='deadTree';size=flora(2.8,4.5);tall=true}
      else if(pick<.48){name='pricklyPear';size=flora(.6,1.5)}
      else if(pick<.56){name='barrel';size=flora(.35,.9)}
      else if(pick<.84){name='dryShrub';size=flora(.6,1.4)}
      else{name='goldGrass';size=flora(.6,1.1)}
      if(tall&&(d<2.5||gapAt(x,y)<7||gate(x,y)))continue;
      const model=choose(name);
      if(model==null)continue;
      if(tall||name==='cholla'){
        const t={model,x,y,z,scale:tall?size/10:size,c:Math.cos(a),s:Math.sin(a),tint:flora(.86,1.08)*(name==='cholla'?-1:1)};
        forest.trees.push(t);sandstone.flora.add(t);
        const foot={saguaro:.055,ocotillo:.02,juniper:.03,deadTree:.03}[name];
        if(foot){const key=Math.floor(x/20)+','+Math.floor(y/20);if(!route.obstacles.has(key))route.obstacles.set(key,[]);route.obstacles.get(key).push({x,y,r:Math.max(.2,size*foot),bottom:z,top:z+size})}
      }else{
        const grade=Math.round(clamp(gx,-1.27,1.27)*100)+128+256*(Math.round(clamp(gy,-1.27,1.27)*100)+128);
        const t={model,x,y,z:z-.02,scale:size,c:Math.cos(a),s:Math.sin(a),tint:-flora(.86,1.1),grade};
        forest.understory.push(t);sandstone.flora.add(t);
      }
      placed++;
    }
    return placed;
  }

  const sandstone={
    bodies,obstacles,patches,clasts,blocks,stats,
    // The desert plants set between the rocks (cacti, ocotillo, juniper, saltbush, grass).
    flora:new Set(),
    splats:land.count-start,
    // Cover grows neither on bare rock nor under it.
    bare:(x,y)=>x<x0||y<y0||x>x0+nx||y>y0+ny?0:sample(bare,x,y),
    // The open country leaves the rock and its foot to this module.
    authored:(x,y)=>{const k=cell(x,y);return k<0?0:Math.max(bare[k],1-smooth((dist[k]-6)/10))},
    solidAt:(x,y)=>{const k=cell(x,y);return k>=0&&solid[k]===1},
    gate,
    rockDistance:near,ownRise,
    plant
  };
  route.sandstone=sandstone;
  route.rockBare=sandstone.bare;
  return sandstone;
}
