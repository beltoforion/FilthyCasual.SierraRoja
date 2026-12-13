// Puerto del Faro, laid as splats (the plan is in harbour.js). Everything is
// built once: paving and masonry, the rock armour with its surf, the lighthouse
// on the head of the mole (lighthouse.js, of boxes), jetties, boats and buoys
// (harbour-boats.js), and the sheds and gear of a fishing quay (harbour-quay.js;
// the buildings there are boxes too).
//
// Nearly everything here is hard-edged: setts, ashlar, planks, boards and the
// faces of the armour rocks are flat rectangles like the castle's stones
// (masonryStone), laid in any direction by `plate`. Three levels of detail, as at
// the castle: the mortar beds, the hulls and the big faces are the harbour from
// afar (layer 8); every sett, stone, ring and rope is near detail (layer 12, sent
// only within 150 m). Near by the beds give way (render.js) and a dark seal a
// hand behind the stones shows in the joints instead.
//
// Nothing solid is built below the water: the sea is ground, and the ground lets
// what lies a metre or two behind it show through. Walls, rocks and piles end at
// the waterline.
import {TAU,clamp,random,rgb,shade} from './cloud.js';
import {shoreline,smooth} from './regions.js';
import {M} from './materials.js';
import {stoneEdge} from './castle.js';
import {faceLight} from './rock-facets.js';
import {addLighthouse} from './lighthouse.js';
import {quayLevel as Q,moleLevel,mole,pier,facePath,molePath,pierPath,lighthouseAt,pierHead,moleHeight,moleWall,slip,slipHeight,
  jetties,deckAt,partAt,basinInside,quayPoint,harbourSpan,apronInland,harbourCode,harbourKinds,harbourLamps,lampShape,quayPlan,harbourHall,harbourStores,harbourPlumes,harbourHazards} from './harbour.js';
import {addBoats} from './harbour-boats.js';
import {furnishQuay,boxesIn} from './harbour-quay.js';
import {due} from './engine/steps.js';

const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const lerp=(A,B,t)=>A.map((v,i)=>v+(B[i]-v)*t);
function hash(i,j,k){
  let h=Math.imul(i,374761393)^Math.imul(j,668265263)^Math.imul(k,1103515245);
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
}
// Value noise in world space, so no two stretches of stone weather alike.
function noise(x,y,z=0){
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),f=x-i,g=y-j,h=z-k;
  const a=f*f*(3-2*f),b=g*g*(3-2*g),c=h*h*(3-2*h);
  const l=(di,dj,dk)=>hash(i+di,j+dj,k+dk);
  const x00=l(0,0,0)+(l(1,0,0)-l(0,0,0))*a,x10=l(0,1,0)+(l(1,1,0)-l(0,1,0))*a;
  const x01=l(0,0,1)+(l(1,0,1)-l(0,0,1))*a,x11=l(0,1,1)+(l(1,1,1)-l(0,1,1))*a;
  return (x00+(x10-x00)*b)+((x01+(x11-x01)*b)-(x00+(x10-x00)*b))*c;
}

// One family of granite, a warm mid grey: setts, the paler coping, the ashlar of
// the walls; worn concrete on the apron behind the working strip.
const granite=rgb('6c6a65'),copingTone=rgb('84817a'),ashlar=rgb('8a877f'),concrete=rgb('7c7a74'),jointTone=rgb('3b3936'),warmStone=rgb('8a7f6c');
const weed=rgb('3b472b'),weedBrown=rgb('4a4630'),barnacle=rgb('b3b0a2'),rust=rgb('8a4f2a'),grimeTone=rgb('4d4a42'),salt=rgb('cfcbc0');
const iron=rgb('2e3031'),rusty=rgb('6d4630'),timber=rgb('7b6248'),oldTimber=rgb('5d4a38'),wetTimber=rgb('3a3128'),sand=rgb('c4ae86');
const hemp=rgb('b89a62'),foam=rgb('e4f0ec'),water=rgb('2b5560');
// Quarry rock of the armour: dry tops, the wet zone, weed.
const rockDry=rgb('58554e'),rockWet=rgb('2f2e2c');
// Light a face gets by its direction, around 1 (the sun stands in the south-east).
const lit=(nx,ny,nz=0)=>faceLight([nx,ny,nz])/.83;
// The steep ground slope that stands a flat rectangle's thin axis upright (see flag).
const G=300;
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(c=>c/l)};

export function* addHarbour(land,route,{forest,obstacle,elevation}){
  let rand=random(90417);
  const first=land.count;
  const pick=list=>list[Math.floor(rand(0,list.length))];
  const add=(x,y,z,sx,sy,sz,c,a=0,op=.995,layer=8,gx=0,gy=0,mat=0)=>land.add(x,y,z,sx,sy,sz,c,a,op,layer,gx,gy,mat);
  function stroke(A,B,width,c,{op=.995,mat=0,thick=width,layer=8}={}){
    const n=land.count;
    land.stroke(A,B,width,c,op,mat,thick);
    if(layer!==8)land.data[15*n+11]=layer;
  }
  // A beam, rail or rope from A to B in overlapping pieces.
  function bar(A,B,width,c,{step=.3,vary=.04,...rest}={}){
    const n=Math.max(1,Math.ceil(Math.hypot(B[0]-A[0],B[1]-A[1],B[2]-A[2])/step));
    for(let i=0;i<n;i++)stroke(lerp(A,B,Math.max(0,i-.35)/n),lerp(A,B,Math.min(n,i+1.35)/n),width,shade(c,rand(1-vary,1+vary)),rest);
  }
  // A flat, hard-edged rectangle in any direction: P its middle, X its normal (the
  // thin axis), Z a direction in its plane; half sizes hz along Z and hy across it.
  // The splat's frame is a turn about the vertical followed by the shortest tilt
  // that brings the vertical to Z (tilt in render.js), so the turn is X with that
  // tilt undone. corners: 0 an ellipse, towards 1 a sharp rectangle.
  function plate(P,X,Z,hy,hz,c,{corners=.85,layer=12,op=.97,mat=null}={}){
    let [zx,zy,zz]=Z;
    if(zz<0){zx=-zx;zy=-zy;zz=-zz}
    const zc=Math.max(zz,1/G),gx=-zx/zc,gy=-zy/zc,gl=Math.hypot(gx,gy);
    let a;
    if(gl<1e-6)a=Math.atan2(X[1],X[0]);
    else{
      const len=Math.hypot(gl,1),cos=1/len,sin=gl/len,ax=gy/gl,ay=-gx/gl,kv=ax*X[0]+ay*X[1];
      a=Math.atan2(X[1]*cos+ax*X[2]*sin+ay*kv*(1-cos),X[0]*cos-ay*X[2]*sin+ax*kv*(1-cos));
    }
    add(P[0],P[1],P[2],.02,Math.max(.012,hy)/stoneEdge,Math.max(.012,hz)/stoneEdge,c,a,op,layer,gx,gy,mat??M.masonryStone+corners);
  }
  // A level rectangle: half length hl along the direction `along`, half width hw across it.
  function flag(x,y,z,along,hl,hw,c,corners=.6,layer=12,op=.97){
    const phi=along+Math.PI/2;
    add(x,y,z,.02,Math.max(.012,hl)/stoneEdge,Math.max(.012,hw)/stoneEdge,c,phi,op,layer,G*Math.cos(phi),G*Math.sin(phi),M.masonryStone+corners);
  }
  // An upright rectangle facing (nx,ny): half width hw, half height hh.
  function panel(x,y,z,nx,ny,hw,hh,c,corners=.85,layer=12,op=.97){
    add(x,y,z,.02,Math.max(.012,hw)/stoneEdge,Math.max(.012,hh)/stoneEdge,c,Math.atan2(ny,nx),op,layer,0,0,M.masonryStone+corners);
  }
  // A level disc.
  const disc=(x,y,z,r,c,layer=12,op=.97)=>flag(x,y,z,0,r,r,c,0,layer,op);
  // A block with upright sides: four faces and a top, turned by `a`.
  function block(x,y,z0,z1,a,hl,hw,c,{top=c,corners=.85,layer=12,vary=.04}={}){
    const ca=Math.cos(a),sa=Math.sin(a);
    for(const [du,dv,w,o] of [[1,0,hw,hl],[-1,0,hw,hl],[0,1,hl,hw],[0,-1,hl,hw]]){
      const nx=ca*du-sa*dv,ny=sa*du+ca*dv;
      panel(x+nx*o,y+ny*o,(z0+z1)/2,nx,ny,w,(z1-z0)/2,shade(c,lit(nx,ny)*rand(1-vary,1+vary)),corners,layer);
    }
    if(top)flag(x,y,z1,a,hl,hw,shade(top,lit(0,0,1)*rand(1-vary,1+vary)),corners,layer);
  }
  // A post, pole or spar from A to B: plates crossed on its axis, so it is solid and
  // sharp from every side (a thin stroke goes pale).
  function post(A,B,r,c,{layer=12,vary=.04,sides=r>=.035?3:2}={}){
    const d=[B[0]-A[0],B[1]-A[1],B[2]-A[2]],len=Math.hypot(...d),Z=d.map(v=>v/len),mid=lerp(A,B,.5);
    const X1=unit(cross(Z,Math.abs(Z[2])>.9?[1,0,0]:[0,0,1])),X2=unit(cross(Z,X1));
    for(let k=0;k<sides;k++){
      const a=Math.PI*k/sides,X=X1.map((v,j)=>v*Math.cos(a)+X2[j]*Math.sin(a));
      plate(mid,X,Z,r,len/2,shade(c,.5*(lit(X[0],X[1],X[2])+lit(-X[0],-X[1],-X[2]))*rand(1-vary,1+vary)),{corners:.9,layer});
    }
  }
  // The dark behind joints and gaps: shown near by only (render.js fades it out with
  // the distance, where the mortar beds take over). Its corner value marks it.
  const sealMark=.99;
  const blockLine=(x0,y0,x1,y1,r,step,top,bottom=Q)=>{
    const n=Math.max(1,Math.ceil(Math.hypot(x1-x0,y1-y0)/step));
    for(let i=0;i<=n;i++)obstacle(x0+(x1-x0)*i/n,y0+(y1-y0)*i/n,r,top,bottom);
  };
  // A piece of what stands by the water, for its mirror image in the basin (harbour.js):
  // the splat rests at the piece's place and height, and the shader lays it on the water.
  function mirror(x,y,h,sx,sy,sz,c,op=.62){
    add(x,y,h,sx,sy,sz,shade(mix(c,water,.3),.82),0,op,8,0,0,M.harbour+harbourCode(harbourKinds.mirror,0));
  }
  // A lamp's streak in the basin: five pieces the shader spreads along the sightline.
  function mirrorLamp(x,y,h,c,width=.14){
    for(let k=0;k<5;k++)add(x,y,h,width,width,width,c,0,.8,8,0,0,M.harbour+harbourCode(harbourKinds.mirror,16+k));
  }
  // Light that is on when the harbour's lamps are: a bulb, its glow, a lit pane.
  const glow=(x,y,z,sx,sy,sz,c,op=.9,a=0)=>add(x,y,z,sx,sy,sz,c,a,op,8,0,0,M.harbour+harbourCode(harbourKinds.lamp,0));
  const count={};
  const tally=(name,from)=>{count[name]=(count[name]??0)+land.count-from};
  const ground=(x,y)=>elevation(x,y);

  // ---- Clear what grew or stood here before ----
  yield;
  {
    const cleared=(x,y)=>harbourSpan(x,y)<0&&shoreline(y)-x<apronInland-.6&&x>636;
    const gone=it=>cleared(it.x,it.y);
    forest.fell(route.obstacles,gone,{solids:gone});
    const d=land.data;let n=0;
    for(let i=0;i<land.count;i++){if(due())yield;
      const k=15*i,x=d[k],y=d[k+1],layer=d[k+11],m=Math.floor(d[k+14]);
      let gone=false;
      if(x>636&&x<800&&y>-70&&y<130){
        // Plants, shadows and loose things on the quay's ground; the swash and its foam lace
        // where the beach lies under the quay; foam patches on the basin.
        // (and the beach's own specks and ripples, which would lie on the concrete slab).
        if(layer>=5&&cleared(x,y))gone=true;
        else if(m===M.surfFoam&&d[k+14]-m<.4&&harbourSpan(shoreline(y),y)<0)gone=true;
        else if(m===M.seaFoam&&basinInside(x,y)>-9)gone=true;
      }
      if(gone)continue;
      if(n!==i)d.copyWithin(15*n,k,k+15);
      n++;
    }
    count.cleared=land.count-n;
    land.count=n;
  }

  // ---- Stone ----
  // Wear of the paving: a faint mottling, darker where water stands and along an
  // open edge, a rust stain here and there.
  function wear(c,x,y,edge=9){
    let tone=.97+.06*noise(x*.09,y*.09)+.03*noise(x*.6+5,y*.6);
    tone*=1-.1*smooth((noise(x*.27+40,y*.27)-.62)/.2);
    tone*=1-.12*(1-smooth(edge/1.6));
    c=shade(c,tone);
    if(noise(x*.9+71,y*.9)>.9)c=mix(c,rust,.1);
    return c;
  }
  // One sett: the family's grey, a few per cent lighter or darker, one in twenty darker.
  const sett=(x,y,edge)=>wear(shade(rand(0,1)<.1?mix(granite,warmStone,.5):granite,rand(.95,1.055)*(rand(0,1)<.05?.92:1)),x,y,edge);
  // Weathering of a wall stone standing in or by the sea, z metres above the water:
  // a dark wet band, a band of green-brown weed above it, a pale line of barnacles,
  // and dry stone with streaks of grime and rust. The bands wander along the wall.
  function marine(c,x,y,z){
    const n=noise(x*.9,y*.9,z*1.3),m=noise(x*.23+9,y*.23,z*.4);
    c=shade(c,.9+.18*m);
    const line=.38+.14*noise(x*.4+3,y*.4,1);
    if(z<line)return mix(shade(c,.42),weed,.12+.2*n);
    if(z<line+.27)return mix(shade(c,.6),n>.45?weedBrown:weed,.5+.3*n);
    if(z<line+.4)return mix(shade(c,.9),barnacle,.3+.4*n);
    const streak=smooth((noise(x*3.1,y*3.1,z*.06+5)-.58)/.16);
    c=mix(c,grimeTone,.35*streak);
    if(noise(x*1.3+17,y*1.3,z*1.3)>.82)c=mix(c,salt,.16);
    return c;
  }
  const dry=(c,x,y,z)=>marine(c,x,y,z+3);
  // The mortar bed behind upright stones (masonryBed): the wall from afar.
  function bed(x,y,nx,ny,z,c,hs=.42,hz=.3,up=1.4){
    add(x-nx*.01,y-ny*.01,z,.004,hs*1.5,hz*up,c,Math.atan2(ny,nx),.99,8,0,0,M.masonryBed+.5);
  }
  // Coursed ashlar on an upright face. at(s) gives [x, y, nx, ny] (the outward
  // normal) at station s of 0..len; bottom(s) and top(s) bound the face; skip(s)
  // leaves gaps. Each stone is one flat, sharp-edged splat, sized so that
  // neighbours meet at dark joints; behind them the seal and, for afar, the beds.
  // At the water the two lowest courses follow the wet band and the weed.
  function face({at,len,bottom,top,skip=null,course=.36,long=[.4,1.1],tint=marine,light=1,jut=0,rough=.14,vary=.055,tone=ashlar}){
    let lo=Infinity,hi=-Infinity;
    for(let s=0;s<=len+.01;s+=Math.min(1,len/2)){lo=Math.min(lo,bottom(s));hi=Math.max(hi,top(s))}
    const levels=[];
    if(lo<.12&&tint===marine){levels.push(lo,.4);lo=.66}
    else lo=Math.floor(lo/course)*course;
    for(let z=lo;z<hi;z+=course)levels.push(z);
    levels.push(Math.max(hi,levels.at(-1)+course));
    for(let k=0;k+1<levels.length;k++){
      const zl=levels[k],zh=levels[k+1];
      let s=-rand(0,long[0]);
      while(s<len){
        const L=rand(long[0],long[1]);
        const s0=Math.max(0,s),s1=Math.min(len,s+L);s+=L;
        if(s1-s0<.12)continue;
        const sm=(s0+s1)/2;
        if(skip?.(sm))continue;
        const z0=Math.max(zl,bottom(sm)),z1=Math.min(zh,top(sm));
        if(z1-z0<.06)continue;
        const [x,y,nx,ny]=at(sm),zm=(z0+z1)/2,t=rand(-rough,rough);
        // One stone in eight is of a warmer bed; a few are darker.
        const bedTone=rand(0,1)<.13?warmStone:tone,shadeOf=light*lit(nx-ny*t,ny+nx*t);
        // (No wet band or weed where the wall's foot stands on dry sand.)
        const c=shade((tint===marine&&ground(x+nx*.7,y+ny*.7)>.2?dry:tint)(shade(bedTone,rand(1-vary,1+vary)*(rand(0,1)<.06?.88:1)),x,y,zm),shadeOf);
        const out=jut+.012+rand(-.005,.006),hl=(s1-s0)/2-.009,hh=(z1-z0)/2-.009;
        add(x+nx*out,y+ny*out,zm,.02,hl/stoneEdge,hh/stoneEdge,c,Math.atan2(ny,nx),.97,12,0,0,M.masonryStone+rand(.82,.94));
        // The tool's marks: a chip at an edge, a speck or two on the face.
        if(hl>.14&&hh>.1)for(let n=rand(0,1)<.3?1:rand(0,1)<.08?2:0;n>0;n--){
          const du=rand(-.8,.8)*hl,dz=rand(-.75,.75)*hh,edge=rand(0,1)<.4;
          add(x+nx*(out+.005)-ny*du,y+ny*(out+.005)+nx*du,zm+(edge?Math.sign(dz)*(hh-.02):dz),.02,rand(.02,.06)/stoneEdge,(edge?rand(.012,.022):rand(.012,.035))/stoneEdge,
            shade(c,edge?rand(.72,.85):rand(0,1)<.5?rand(.8,.9):rand(1.08,1.18)),Math.atan2(ny,nx),.9,12,0,0,M.masonryStone+rand(.2,.6));
        }
      }
    }
    const ns=Math.max(1,Math.round(len/.8)),hs=len/ns/2;
    for(let i=0;i<ns;i++){
      const s=(i+.5)*len/ns;
      if(skip?.(s))continue;
      const b=bottom(s),t=top(s);
      if(t-b<.05)continue;
      const nz=Math.max(1,Math.round((t-b)/.6)),hz=(t-b)/nz/2,[x,y,nx,ny]=at(s);
      for(let r=0;r<nz;r++){
        // The top row keeps below the edge, so no bed swells over it.
        const last=r===nz-1,z=b+(2*r+1)*hz-(last?.22*hz:0);
        bed(x+nx*jut,y+ny*jut,nx,ny,z,shade(tint(shade(tone,rand(.95,1.05)),x,y,z),light*lit(nx,ny)),hs,hz,last?1.08:1.4);
      }
      panel(x+nx*(jut-.2),y+ny*(jut-.2),(b+t)/2,nx,ny,hs+.06,Math.max(.03,(t-b)/2-.03),jointTone,sealMark);
    }
    // Barnacles: pale specks along the top of the weed.
    if(tint===marine&&levels[0]<.12)for(let s=rand(0,.1);s<len;s+=rand(.08,.24)){
      if(skip?.(s)||bottom(s)>.3)continue;
      const [x,y,nx,ny]=at(s),z=.69+.14*noise(x*.4+3,y*.4,1)+rand(-.045,.045),r=rand(.01,.022);
      panel(x+nx*(jut+.02),y+ny*(jut+.02),z,nx,ny,r*rand(1,1.8),r,shade(barnacle,rand(.62,.86)),rand(.2,.6),12,.9);
    }
  }
  // Faces along a path at an offset to its right (side 1: looking right, -1: left), and round a circle.
  const pathFace=(path,off,side,s0=0)=>s=>{const p=path.at(s0+s);return [p.x+p.nx*off,p.y+p.ny*off,side*p.nx,side*p.ny]};
  const arcFace=(c,r,a0,turn=1,out=1)=>s=>{const a=a0+turn*s/r;return [c.x+r*Math.cos(a),c.y+r*Math.sin(a),out*Math.cos(a),out*Math.sin(a)]};
  // Where the mole's parapet and the pier's meet their round heads.
  const moleEnd=molePath.at(molePath.len),pierEnd=pierPath.at(pierPath.len);
  const onCircle=(c,end,R,off)=>{
    const back=Math.sqrt(R*R-off*off),x=c.x-end.tx*back+end.nx*off,y=c.y-end.ty*back+end.ny*off;
    return {s:back,a:Math.atan2(y-c.y,x-c.x)};
  };
  const outer=mole.half+mole.parapet,headOut=onCircle(lighthouseAt,moleEnd,mole.head,outer),headIn=onCircle(lighthouseAt,moleEnd,mole.head-mole.parapet,mole.half);
  const headLeft=onCircle(lighthouseAt,moleEnd,mole.head,-mole.half);
  // The parapet runs round the seaward side of the head, as far as the harbour mouth.
  const parapetArc=110*Math.PI/180-headOut.a,parapetFrom=4;
  const inParapetArc=a=>{const t=((a-headOut.a)%TAU+TAU)%TAU;return t<parapetArc};
  const pOuter=pier.half+pier.parapet,pierOut=onCircle(pierHead,pierEnd,pier.head,-pOuter),pierRight=onCircle(pierHead,pierEnd,pier.head,pier.half);
  // The pier's parapet goes on round the north of its head (clockwise from the pier's north edge).
  const pierArc=105*Math.PI/180;
  const inPierArc=a=>{const t=((pierOut.a-a)%TAU+TAU)%TAU;return t<pierArc};
  // The height of the paving at a place: the deck, lifted where the land rises under the apron.
  const paved=(x,y)=>{
    const part=partAt(x,y);
    if(!part||part==='jetty')return null;
    let z=deckAt(x,y);
    if(part==='apron'||part==='mole')z=Math.max(z,ground(x,y)+.04);
    return z;
  };
  // Which piece of the quay face a place belongs to: the nearest, and in the wedge
  // outside a bend the earlier one. b: how far back from the face it lies.
  const faceCell=(x,y)=>{
    let best=1e9,k=-1,b=0;
    facePath.seg.forEach((g,i)=>{
      const raw=(x-g.x)*g.tx+(y-g.y)*g.ty,t=clamp(raw,0,g.l),d=Math.hypot(x-g.x-g.tx*t,y-g.y-g.ty*t)+i*1e-4;
      if(d<best){best=d;k=i;b=-((x-g.x)*g.ty-(y-g.y)*g.tx)}
    });
    return {k,b};
  };

  // ---- Paving ----
  yield;
  {
    const from=land.count,strip=quayPlan.strip;
    // The beds: one lattice under all the stone, level with each deck.
    // A bed lies wholly on its deck: where a full one would reach over an edge
    // (and show as a pale disc beyond the stones), small ones fill up to the edge.
    const within=(x,y,r,z)=>{
      for(let k=0;k<8;k++){
        const pz=paved(x+r*Math.cos(k*TAU/8),y+r*Math.sin(k*TAU/8));
        if(pz===null||Math.abs(pz-z)>.25)return false;
      }
      return true;
    };
    // Behind the working strip the apron is concrete: there the lattice is the slab itself,
    // soft and close, and it lies in the ground's own stage as the roads' markings do (layer 5,
    // over the terrain's grains), where the sun's shadows are taken per pixel: tones and
    // shadows run over it without a step. Each bay of four metres was cast by itself and is a shade of its own; sand has
    // blown in from the road, and the lane is a little darker with rubber and oil.
    const backOf=(x,y)=>partAt(x,y)==='apron'?faceCell(x,y).b:-1;
    const slabTone=(x,y)=>{
      const f=facePath.locate(x,y),b=-f.off,inland=shoreline(y)-apronInland;
      let c=shade(concrete,(.965+.07*hash(Math.floor(f.s/4),Math.floor((b-strip)/4),7))*(.97+.06*noise(x*.11+5,y*.11)));
      c=mix(c,sand,.4*smooth((3-(x-inland))/3)*(.4+.6*noise(x*.3,y*.3+9)));
      if(b>quayPlan.lane[0]&&b<quayPlan.lane[1])c=shade(c,.955-.03*noise(x*.2+3,y*1.4));
      return c;
    };
    // The slab begins at the back of the kerb row, not under the setts: what lies less than a
    // hand under a flat stone mixes into its colour (the tolerance of the volume blend), and the
    // soft rim of the slab is dark. Its edge is one straight row of small splats (laid with the
    // kerb stones), whose rim lies under the dark joint behind the kerb.
    const slabFrom=strip+.28;
    const layBed=(px,py,size)=>{
      const z=paved(px,py);
      if(z===null||z<-.2)return;
      const b=backOf(px,py);
      if(b>slabFrom){
        if(b<slabFrom+size*.3)return;
        // Broad and close: the land lies up to a metre under the slab, and a sightline
        // grazing it must not reach through between two of its splats.
        add(px,py,z-.05,size*1.4,size*1.4,.008,shade(slabTone(px,py),rand(.99,1.01)),rand(0,TAU),.985,4,0,0,M.asphalt);
      }else if(b<0||b<slabFrom-.02-size*.4)add(px,py,z-.012,size,size,.004,wear(shade(granite,rand(.97,1.03)),px,py),rand(0,TAU),.99,8,0,0,M.masonryBed+.5);
    };
    // Two lattices: a close one for the slab, a wider one of broader beds under the stones
    // (they are seen from afar only, and through the joints).
    for(const [step,size,slab] of [[.6,.52,true],[.76,.66,false]]){if(due())yield;for(let x=638;x<784;x+=step){if(due())yield;for(let y=-60;y<118;y+=step){
      const pb0=backOf(x,y);
      if((pb0>slabFrom)!==slab)continue;
      const j=slab?.04:.12,px=x+rand(-j,j),py=y+rand(-j,j),pz=paved(px,py),pb=backOf(px,py);
      if(pz!==null&&within(px,py,size-.02,pz)&&!(pb>slabFrom-.9&&pb<slabFrom+.85)){layBed(px,py,size);continue}
      // The rim: a finer lattice of small beds that stop short of the edge.
      const fine=3,cell=step/fine,small=slab?.2:.25;
      for(let i=0;i<fine;i++)for(let k=0;k<fine;k++){
        const qx=x+(i-(fine-1)/2)*cell,qy=y+(k-(fine-1)/2)*cell,qz=paved(qx,qy);
        if(qz!==null&&within(qx,qy,small-(slab?.04:.08),qz))layBed(qx,qy,small);
      }
    }}}
    tally('pavingBeds',from);
    // The seal under the joints: flat, dark, a hand below the stones.
    const sealFrom=land.count;
    const level=(x,y,r)=>{
      const z=paved(x,y);
      if(z===null||z<.3)return null;
      for(const [i,j] of [[1,1],[1,-1],[-1,1],[-1,-1]]){const q=paved(x+i*r,y+j*r);if(q===null||Math.abs(q-z)>.12)return null}
      return z;
    };
    for(let x=638.5;x<784;x+=1){if(due())yield;for(let y=-60;y<118;y+=1){if(due())yield;
      // None under the concrete: the slab lies in the ground's stage, and all else shows over it.
      const stone=(sx,sy,r)=>[[1,1],[1,-1],[-1,1],[-1,-1]].every(([i,j])=>backOf(sx+i*r,sy+j*r)<strip+.1);
      const z=level(x,y,.56);
      if(z!==null&&stone(x,y,.57)){flag(x,y,z-.2,0,.57,.57,jointTone,sealMark);continue}
      for(const [i,j] of [[1,1],[1,-1],[-1,1],[-1,-1]]){
        const qx=x+i*.25,qy=y+j*.25,qz=level(qx,qy,.28);
        if(qz===null)continue;
        if(stone(qx,qy,.29)){flag(qx,qy,qz-.2,0,.29,.29,jointTone,sealMark);continue}
        // Along the concrete's edge smaller ones still.
        for(const [a,b] of [[1,1],[1,-1],[-1,1],[-1,-1]]){
          const rx=qx+a*.125,ry=qy+b*.125;
          if(level(rx,ry,.14)!==null&&stone(rx,ry,.15))flag(rx,ry,qz-.2,0,.15,.15,jointTone,sealMark);
        }
      }
    }}
    tally('seal',sealFrom);
    const stones=land.count;
    // The quay's working strip: a coping of long stones along the edge, dead straight, and
    // behind it small setts in straight courses across the way one drives.
    const copingStone=(x,y,z,along,hl,hw)=>{
      flag(x,y,z+.004,along,hl,hw,wear(shade(copingTone,rand(.95,1.05)),x,y,.6),.9);
      // The outer arris, worn pale by ropes and boots.
      flag(x+Math.sin(along)*(hw-.03),y-Math.cos(along)*(hw-.03),z+.007,along,hl*rand(.5,.95),.022,shade(copingTone,rand(1.08,1.2)),.5,12,.6);
    };
    const row=.3;
    facePath.seg.forEach((g,i)=>{
      const last=i===facePath.seg.length-1,along=Math.atan2(g.ty,g.tx),s0=i===0?-18:-1.5,s1=g.l+(last?16:1.5);
      for(let s=s0+row/2;s<s1;s+=row){
        let b=.53-rand(0,.2);
        while(b<strip){
          const L=rand(.3,.45),b0=Math.max(b,.53),b1=Math.min(b+L,strip);b+=L;
          if(b1-b0<.1)continue;
          const bm=(b0+b1)/2,x=g.x+g.tx*s-g.ty*bm,y=g.y+g.ty*s+g.tx*bm;
          if(partAt(x,y)!=='apron'||faceCell(x,y).k!==i)continue;
          flag(x,y,paved(x,y),along+Math.PI/2,(b1-b0)/2-.011,row/2-.011,sett(x,y,bm),rand(.88,.95));
        }
      }
    });
    for(let s=0;s<facePath.len;){if(due())yield;
      const L=Math.min(rand(1,1.35),facePath.len-s),p=quayPoint(s+L/2,.265);s+=L;
      if(Math.abs(s-L/2-slip.s)<slip.half+.1)continue;
      copingStone(p.x,p.y,Q,Math.atan2(p.ty,p.tx),L/2-.011,.255);
    }
    // The apron behind the strip: worn concrete in bays of four metres, cast in one
    // direction; dark joints between the bays, none within.
    {
      const onConcrete=(x,y)=>partAt(x,y)==='apron'&&faceCell(x,y).b>=strip-.03;
      const top=(x,y)=>paved(x,y)+.008;
      const jointGrey=rgb('3f3d39'),paint=rgb('c9c5b8'),yellow=rgb('b8962e');
      // A line on the ground from one place to another, in pieces of two metres at most.
      const line=(A,B,hw,c,{op=.97,worn=0,corners=.9}={})=>{
        const len=Math.hypot(B[0]-A[0],B[1]-A[1]),n=Math.max(1,Math.ceil(len/2)),along=Math.atan2(B[1]-A[1],B[0]-A[0]);
        for(let i=0;i<n;i++){
          if(worn&&rand(0,1)<worn)continue;
          const t0=i/n,t1=(i+1)/n,cut=worn?rand(0,.25):0,tm=(t0+t1)/2,x=A[0]+(B[0]-A[0])*tm,y=A[1]+(B[1]-A[1])*tm;
          if(!onConcrete(x,y))continue;
          flag(x,y,top(x,y),along,len/n/2*(1-cut)+(worn?0:.12),hw,worn?shade(c,rand(.8,1.05)):c,corners,7,op);
        }
      };
      const at=(sv,bv)=>{const q=quayPoint(clamp(sv,0,facePath.len),bv),over=sv-clamp(sv,0,facePath.len);return [q.x+q.tx*over,q.y+q.ty*over]};
      // The joints between the bays: unbroken dark lines along the quay and across it.
      // (A hard line narrower than a pixel breaks into dashes from afar: under each lies a
      // soft, broader one that carries the joint there.)
      const joint=(A,B)=>{
        line(A,B,.015,jointGrey);
        const x=(A[0]+B[0])/2,y=(A[1]+B[1])/2;
        if(onConcrete(x,y))add(x,y,top(x,y)-.003,Math.hypot(B[0]-A[0],B[1]-A[1])*.72,.045,.004,jointGrey,Math.atan2(B[1]-A[1],B[0]-A[0]),.34,6,0,0,M.mountainRoadPaint);
      };
      for(let bv=strip+4;bv<27;bv+=4){if(due())yield;for(let sv=-14;sv<facePath.len+12;sv+=2){if(due())yield;joint(at(sv,bv),at(sv+2,bv));}}
      for(let sv=-12;sv<facePath.len+12;sv+=4){if(due())yield;for(let bv=strip+.25;bv<27;bv+=2){if(due())yield;joint(at(sv,bv),at(sv,Math.min(bv+2,27)));}}
      // One straight row of granite kerb stones, a metre long and a hand wide, parts the strip
      // from the concrete; the slab runs on under it, so nothing shows between them but the
      // dark of the joints (lines on the slab). Another row parts the paving from the road.
      const kerbGrey=rgb('8d8a84');
      for(let s=-14;s<facePath.len+12;s+=1){if(due())yield;
        const sm=s+.5,p=quayPoint(clamp(sm,0,facePath.len),strip+.115),over=sm-clamp(sm,0,facePath.len);
        const x=p.x+p.tx*over,y=p.y+p.ty*over;
        if(partAt(x,y)!=='apron'||Math.abs(sm-slip.s)<slip.half+.3)continue;
        // (The stones stand a finger proud of the paving: further from the slab's rim under them.)
        flag(x,y,paved(x,y)+.022,Math.atan2(p.ty,p.tx),.49,.115,shade(kerbGrey,rand(.95,1.05)),.94);
        // The joints of the kerb row: hard dark slivers between the stones and along both sides.
        {
          const a=Math.atan2(p.ty,p.tx),z=paved(x,y)+.023;
          flag(x-p.tx*.5,y-p.ty*.5,z,a+Math.PI/2,.125,.011,jointGrey,.3);
          flag(x+p.nx*.118,y+p.ny*.118,z,a,.51,.011,jointGrey,.3);
          flag(x-p.nx*.135,y-p.ny*.135,z,a,.51,.035,jointGrey,.3);
          // The slab's straight edge under that joint.
          for(let i=0;i<10;i++){if(due())yield;
            const u=i*.1-.45,qx=x+p.tx*u-p.nx*.145,qy=y+p.ty*u-p.ny*.145;
            add(qx,qy,z-.093,.14,.14,.008,slabTone(qx,qy),0,.985,4,0,0,M.asphalt);
          }
        }
        line(at(s,strip-.02),at(s,strip+.26),.02,jointGrey);
        line(at(s,strip-.005),at(s+1,strip-.005),.02,jointGrey);
        line(at(s,strip+.245),at(s+1,strip+.245),.016,jointGrey);
      }
      for(let y=-52;y<116;){if(due())yield;
        const L=rand(.9,1.2),ym=y+L/2,x=shoreline(ym)-apronInland+.2,slope=(shoreline(ym+.5)-shoreline(ym-.5));y+=L;
        if(partAt(x+.1,ym)!=='apron')continue;
        flag(x,ym,paved(x+.1,ym)+.006,Math.atan2(1,slope),L/2-.009,.17,mix(wear(shade(copingTone,rand(.9,1.02)),x,ym),sand,.25*rand(0,1)),.9);
      }
      // What a working apron carries. Stains are soft and thin: they tint the slab.
      const stain=(x,y,rx,ry,c,op,a=rand(0,TAU))=>{if(onConcrete(x,y))add(x,y,top(x,y),rx,ry,.004,c,a,op,6,0,0,M.mountainRoadPaint)};
      // Damp and old water in broad patches.
      for(let k=0;k<70;k++){if(due())yield;
        const [x,y]=at(rand(0,facePath.len),rand(strip+1.5,24));
        stain(x,y,rand(1.2,2.8),rand(.8,1.8),shade(concrete,rand(0,1)<.6?rand(.72,.84):rand(1.1,1.18)),rand(.1,.17));
      }
      // Sand has blown in over the first two metres from the road, most by the way in.
      for(let k=0;k<150;k++){if(due())yield;
        const y=rand(-41,-10),d=2.4*rand(0,1)**1.6,x=shoreline(y)-apronInland+.3+d;
        stain(x,y,rand(.25,.8),rand(.15,.4),shade(sand,rand(.92,1.05)),rand(.25,.5)*(1-d/3)*(y<-22?1:.6),Math.atan2(1,shoreline(y+.5)-shoreline(y-.5))+rand(-.3,.3));
      }
      // Oil where engines stood, rust where iron lay.
      for(let k=0;k<46;k++){if(due())yield;
        const lane=k%3===0,[x,y]=at(rand(4,facePath.len-4),lane?rand(quayPlan.lane[0]+1,quayPlan.lane[1]-1):rand(13.5,21));
        for(let j=0;j<3;j++){if(due())yield;stain(x+rand(-.5,.5),y+rand(-.5,.5),rand(.14,.5),rand(.12,.4),k%4===3?shade(rust,rand(.7,.95)):shade(rgb('2f2d29'),rand(.85,1.15)),rand(.12,.24));}
      }
      // Tyres: two dark bands down the lane, and arcs where cars turn in to the stores and the hall.
      for(let sv=4;sv<facePath.len-6;sv+=1.5){if(due())yield;for(const side of [-.76,.76]){if(due())yield;for(const mid of [8.3,11.2]){
        const [x,y]=at(sv,mid+side+.25*noise(sv*.05,mid)),[x1,y1]=at(sv+1,mid+side+.25*noise((sv+1)*.05,mid));
        stain(x,y,1.1,.11,rgb('2b2a28'),.05+.08*noise(sv*.3,mid*2),Math.atan2(y1-y,x1-x));
      }}}
      for(const [s0,turn] of [[35,1],[46,-1],[62,1],[78,-1],[101,1],[112,-1],[20,1]]){if(due())yield;for(const side of [-.76,.76]){if(due())yield;for(let k=0;k<7;k++){
        const t0=k/7*1.45,t1=(k+.5)/7*1.45,R=5.2+side;
        const P=t=>at(s0+turn*R*Math.sin(t),9.8+5.2-R*Math.cos(t)),[x,y]=P(t0),[x1,y1]=P(t1);
        stain(x,y,.75,.1,rgb('2b2a28'),.16,Math.atan2(y1-y,x1-x));
      }}}
      // Cracks, and patches of newer concrete with a seam of tar.
      for(let k=0;k<9;k++){if(due())yield;
        let [sv,bv]=[rand(6,facePath.len-8),rand(strip+1,22)],dir=rand(0,TAU);
        for(let j=0;j<rand(4,8);j++){if(due())yield;
          const len=rand(.35,.9),A=at(sv,bv);sv+=len*Math.cos(dir);bv+=len*Math.sin(dir);dir+=rand(-.7,.7);
          line(A,at(sv,bv),.012,rgb('35332f'),{op:.75,corners:.4});
        }
      }
      for(const [sv,bv,L,W,tone] of [[57,9.6,1.6,1.1,.86],[88,11.5,2.2,.9,1.1],[26.5,14.5,1.3,1.3,.88],[118,9,1.9,1.2,1.08],[70.5,13.6,1.2,.8,.84]]){if(due())yield;
        const [x,y]=at(sv,bv),q=quayPoint(sv,bv),along=Math.atan2(q.ty,q.tx);
        if(!onConcrete(x,y))continue;
        // A repair: a slightly darker panel of newer concrete; its edge shows as a thin line, broken.
        flag(x,y,top(x,y)+.005,along,L,W,shade(concrete,.8+.1*(tone-.84)),.95,7);
        const edge=(u0,v0,u1,v1)=>{
          const n=Math.max(2,Math.round(Math.hypot(u1-u0,v1-v0)/.4));
          for(let k=0;k<n;k++){
            if(rand(0,1)<.38)continue;
            const t0=(k+rand(0,.2))/n,t1=(k+rand(.75,1))/n;
            line(at(sv+u0+(u1-u0)*t0,bv+v0+(v1-v0)*t0),at(sv+u0+(u1-u0)*t1,bv+v0+(v1-v0)*t1),.008,rgb('3a3835'),{op:.7,corners:.4});
          }
        };
        edge(-L,-W,L,-W);edge(L,-W,L,W);edge(L,W,-L,W);edge(-L,W,-L,-W);
      }
      // Close by the slab is not smooth: cloudy where it was floated, and the aggregate shows
      // as fine dark and pale grains. Most of it where one walks and drives; near detail.
      for(let k=0;k<2500;k++){if(due())yield;
        const near=rand(0,1)<.8,[x,y]=at(rand(-1,facePath.len+1),near?rand(strip+.4,15.5):rand(15.5,26));
        if(!onConcrete(x,y))continue;
        if(k%5<2)add(x,y,top(x,y)+.001,rand(.18,.5),rand(.14,.36),.004,shade(concrete,rand(0,1)<.6?rand(.84,.92):rand(1.05,1.1)),rand(0,TAU),rand(.1,.2),6,0,0,M.mountainRoadPaint);
        else for(let j=Math.floor(rand(1,3.99));j>0;j--){if(due())yield;
          const r=rand(.012,.03),gx=x+rand(-.25,.25),gy=y+rand(-.25,.25);
          flag(gx,gy,top(x,y)+.003,rand(0,TAU),r,r*rand(.6,1),shade(concrete,rand(0,1)<.7?rand(.6,.8):rand(1.1,1.2)),rand(0,.5),12,.8);
        }
      }
      // A drain channel in front of the fish hall and the stores, with grates.
      for(const [s0,s1,bv] of [[harbourHall.s-harbourHall.halfLength-1,harbourHall.s+harbourHall.halfLength+1,harbourHall.back-harbourHall.halfDepth-1.1],
        [harbourStores.s[0]-2.6,harbourStores.s[4]+2.6,harbourStores.back-harbourStores.halfDepth-.55]]){if(due())yield;
        for(let sv=s0;sv<s1;sv+=1){if(due())yield;
          const [x,y]=at(sv+.5,bv),q=quayPoint(clamp(sv+.5,0,facePath.len),bv),along=Math.atan2(q.ty,q.tx);
          if(!onConcrete(x,y))continue;
          flag(x,y,top(x,y)+.003,along,.5,.11,shade(concrete,.72),.95,7);
          flag(x,y,top(x,y)+.006,along,.5,.055,rgb('1d1d1c'),.95,7);
          // A grate of cast iron every third metre: bars across the slot.
          if(Math.round(sv-s0)%3===0)for(let j=-4;j<=4;j++)flag(x+q.tx*j*.1,y+q.ty*j*.1,top(x,y)+.009,along+Math.PI/2,.075,.022,shade(rgb('4a4744'),rand(.9,1.1)),.6,7);
        }
      }
      // Paint, worn: yellow hatching keeps the front of the hall clear, white lines mark
      // places along the stores, and an arrow or two the way round.
      {
        const h=harbourHall,b0=h.back-h.halfDepth-4.2,b1=h.back-h.halfDepth-1.5,s0=h.s-h.halfLength+.5,s1=h.s+h.halfLength-.5;
        line(at(s0,b0),at(s1,b0),.05,yellow,{worn:.12,op:.85});line(at(s0,b1),at(s1,b1),.05,yellow,{worn:.12,op:.85});
        line(at(s0,b0),at(s0,b1),.05,yellow,{worn:.1,op:.85});line(at(s1,b0),at(s1,b1),.05,yellow,{worn:.1,op:.85});
        for(let sv=s0+.3;sv<s1-2.7;sv+=1.35){if(due())yield;
          const n=3;
          for(let i=0;i<n;i++){if(due())yield;if(rand(0,1)>.14){
            const t0=(i+.08)/n,t1=(i+.92)/n,A=at(sv+2.7*t0,b0+(b1-b0)*t0),B=at(sv+2.7*t1,b0+(b1-b0)*t1);
            line(A,B,.05,shade(yellow,rand(.82,1.05)),{op:.82});
          }}
        }
        const st=harbourStores,front=st.back-st.halfDepth,sa=st.s[0]-2.1,sb=st.s[4]+2.1;
        line(at(sa,front-2.5),at(sb,front-2.5),.045,paint,{worn:.2,op:.8});
        for(let sv=sa;sv<=sb+.1;sv+=(sb-sa)/4){if(due())yield;line(at(sv,front-2.5),at(sv,front-.75),.045,paint,{worn:.15,op:.8});}
      }
    }
    // The mole and the pier: setts in courses across, a coping along the open edge.
    for(const [path,half,from0,to0,height,name] of [[molePath,mole.half,moleWall.from,moleWall.to,moleHeight,'mole'],[pierPath,pier.half,23.6,pierPath.len-pierRight.s,()=>Q,'pier']]){if(due())yield;
      const side=name==='mole'?-1:1;
      for(let s=0;s<path.len;s+=row){if(due())yield;
        const p=path.at(s+row/2),q=path.at(Math.min(path.len,s+row/2+1)),across=Math.atan2(p.ny,p.nx),edge=s>=from0&&s<=to0;
        // In a bend the courses fan out: wider outside, narrower inside.
        const bend=Math.atan2(p.tx*q.ty-p.ty*q.tx,p.tx*q.tx+p.ty*q.ty);
        const lo=-half+(edge&&side<0?.53:0),hi=half-(edge&&side>0?.53:0);
        let o=lo-rand(0,.2);
        while(o<hi){
          const L=rand(.3,.45),o0=Math.max(o,lo),o1=Math.min(o+L,hi);o+=L;
          if(o1-o0<.1)continue;
          const om=(o0+o1)/2,x=p.x+p.nx*om,y=p.y+p.ny*om;
          if(partAt(x,y)!==name)continue;
          const z=name==='mole'?Math.max(height(s),ground(x,y)+.04):Q;
          // Wheels have darkened two tracks down the middle.
          const track=1-.07*Math.exp(-(((Math.abs(om)-.8)/.45)**2));
          flag(x,y,z,across,(o1-o0)/2-.011,row/2*(1+bend*om)-.011,shade(sett(x,y,Math.min(om-lo,hi-om+3)),track),rand(.88,.95));
        }
      }
      for(let s=from0;s<to0;){if(due())yield;
        const L=Math.min(rand(1,1.35),to0-s),p=path.at(s+L/2),o=side*(half-.265);s+=L;
        const along=Math.atan2(p.ty,p.tx)+(side<0?Math.PI:0);
        copingStone(p.x+p.nx*o,p.y+p.ny*o,height(s),along,L/2-.011,.255);
      }
    }
    // (No setts under the keeper's store: its floor would show through the foot of its walls.)
    const underStore=(x,y)=>{
      const a=62*Math.PI/180,dx=x-lighthouseAt.x-4.35*Math.cos(a),dy=y-lighthouseAt.y-4.35*Math.sin(a);
      return Math.abs(dx*Math.cos(a)+dy*Math.sin(a))<1.62&&Math.abs(-dx*Math.sin(a)+dy*Math.cos(a))<1.92;
    };
    // The heads: rings of setts round the lighthouse and round the pier's light.
    for(const [c,R,z,inner,arc] of [[lighthouseAt,mole.head,moleLevel,3.02,inParapetArc],[pierHead,pier.head,Q,.0,inPierArc]]){if(due())yield;
      for(let r=inner;r<R-.02;r+=row){if(due())yield;
        const coping=r+row*1.7>=R,ring=coping?R-r:row,rm=r+ring/2,n=Math.max(5,Math.round(TAU*rm/(coping?1.15:rand(.34,.4)))),a0=rand(0,TAU);
        for(let k=0;k<n;k++){
          const a=a0+TAU*k/n,x=c.x+rm*Math.cos(a),y=c.y+rm*Math.sin(a);
          if(rm>R-(c===lighthouseAt?mole.parapet:pier.parapet)-.3&&arc(a))continue;
          if(partAt(x,y)!==(c===pierHead?'pierHead':'head'))continue;
          if(coping)copingStone(x,y,z,a+Math.PI/2,Math.PI*rm/n-.011,ring/2-.011);
          else if(!underStore(x,y))flag(x,y,z,a+Math.PI/2,Math.PI*rm/n-.011,ring/2-.011,sett(x,y,R-rm),rand(.88,.95));
        }
        if(coping)break;
      }
    }
    // The slipway: a concrete ramp with ribs across for the grip, dark and green towards
    // the water, between two low kerbs.
    {
      const centre=quayPoint(slip.s),along=Math.atan2(centre.ty,centre.tx),rib=.3;
      for(let off=-slip.back;off<slip.out;off+=rib){if(due())yield;
        const z=slipHeight(off+rib/2);
        if(z<-.12)break;
        // The ribs are of one grey, each with a dark groove above it; darker and greener towards the water.
        for(const [u0,u1] of [[-slip.half+.3,-1.2],[-1.2,1.2],[1.2,slip.half-.3]]){if(due())yield;
          const um=(u0+u1)/2,x=centre.x+centre.tx*um+centre.nx*(off+rib/2),y=centre.y+centre.ty*um+centre.ny*(off+rib/2);
          let c=shade(concrete,.93*rand(.985,1.015)*(.58+.42*smooth((z-.15)/1.1)));
          c=mix(c,weed,.7*(1-smooth((z-.1)/.75))*(.6+.4*noise(x*1.3,y*1.3)));
          flag(x,y,z+.012,along,(u1-u0)/2+.02,rib/2+.012,c,.955);
          flag(x-centre.nx*rib/2,y-centre.ny*rib/2,z+.019,along,(u1-u0)/2+.02,.016,shade(c,.6),.3);
        }
      }
      // A collar of cast concrete frames the slip where it is cut into the apron: clean edges.
      {
        const collar=(u,off,a,hl,hw)=>{
          const x=centre.x+centre.tx*u+centre.nx*off,y=centre.y+centre.ty*u+centre.ny*off,z=paved(x,y);
          if(z!==null)flag(x,y,z+.007,a,hl,hw,shade(concrete,rand(1,1.05)),.95);
        };
        for(const side of [-1,1]){if(due())yield;for(let b=quayPlan.strip+.25;b<slip.back+.44;b+=1.2){if(due())yield;
          const L=Math.min(1.2,slip.back+.46-b);
          collar(side*(slip.half+.23),-(b+L/2),along+Math.PI/2,L/2-.012,.22);
        }}
        for(let u=-slip.half;u<slip.half-.01;u+=1.2){if(due())yield;collar(u+.6,-(slip.back+.23),along,.588,.22);}
      }
      for(const side of [-1,1]){if(due())yield;
        // The kerbs, and the cheeks cut into the quay.
        for(let off=-slip.back+.4;off<slip.out;off+=.8){if(due())yield;
          const z=slipHeight(off);
          if(z<.05)break;
          const u=side*(slip.half-.15),x=centre.x+centre.tx*u+centre.nx*off,y=centre.y+centre.ty*u+centre.ny*off;
          const c=mix(wear(shade(concrete,rand(.95,1.05)),x,y),weed,.6*(1-smooth((z-.2)/.7)));
          block(x,y,z-.02,z+.17,along+Math.PI/2,.39,.15,c,{corners:.93});
        }
        const a=quayPoint(slip.s+side*slip.half),nx=-side*a.tx,ny=-side*a.ty;
        face({at:s=>[a.x-a.nx*(slip.back-s),a.y-a.ny*(slip.back-s),nx,ny],len:slip.back,bottom:s=>slipHeight(-(slip.back-s)),top:()=>Q});
      }
    }
    tally('pavingStones',stones);
  }

  // ---- Walls ----
  yield;
  {
    const from=land.count;
    // The quay face, open at the slipway.
    face({at:pathFace(facePath,0,1),len:facePath.len,bottom:()=>0,top:()=>Q,skip:s=>Math.abs(s-slip.s)<slip.half});
    // The mole towards the basin, and towards the sea with the parapet on top of it.
    face({at:pathFace(molePath,-mole.half,-1,moleWall.from),len:moleWall.to-moleWall.from,bottom:()=>0,top:s=>moleHeight(moleWall.from+s)});
    const seaLen=molePath.len-headOut.s-parapetFrom;
    const seaFoot=s=>{const p=molePath.at(parapetFrom+s);return Math.max(.1,ground(p.x+p.nx*outer,p.y+p.ny*outer)-.05)};
    face({at:pathFace(molePath,outer,1,parapetFrom),len:seaLen,bottom:seaFoot,top:s=>moleHeight(parapetFrom+s)+mole.wall,long:[.66,.98]});
    const innerLen=molePath.len-headIn.s-parapetFrom;
    face({at:pathFace(molePath,mole.half,-1,parapetFrom),len:innerLen,bottom:s=>moleHeight(parapetFrom+s),top:s=>moleHeight(parapetFrom+s)+mole.wall,tint:dry});
    // The head: its wall all round but where the mole comes in, higher under the parapet.
    const round=((headLeft.a-headOut.a)%TAU+TAU)%TAU;
    face({at:arcFace(lighthouseAt,mole.head,headOut.a),len:round*mole.head,bottom:()=>0,
      top:s=>moleLevel+(s/mole.head<parapetArc?mole.wall:0),long:[.66,.98]});
    const ri=mole.head-mole.parapet,innerArc=110*Math.PI/180-headIn.a;
    face({at:arcFace(lighthouseAt,ri,headIn.a,1,-1),len:innerArc*ri,bottom:()=>moleLevel,top:()=>moleLevel+mole.wall,tint:dry});
    // The pier: its north face with the parapet, its south face on the basin, and its head.
    const pFrom=3,pSea=pierPath.len-pierOut.s-pFrom;
    face({at:pathFace(pierPath,-pOuter,-1,pFrom),len:pSea,bottom:s=>{const p=pierPath.at(pFrom+s);return Math.max(.1,ground(p.x-p.nx*pOuter,p.y-p.ny*pOuter)-.05)},top:()=>Q+pier.wall});
    face({at:pathFace(pierPath,-pier.half,1,pFrom),len:pierPath.len-pFrom-Math.sqrt((pier.head-pier.parapet)**2-pier.half**2),bottom:()=>Q,top:()=>Q+pier.wall,tint:dry});
    face({at:pathFace(pierPath,pier.half,1,23.6),len:pierPath.len-pierRight.s-23.6,bottom:()=>0,top:()=>Q});
    const pRound=((pierOut.a-pierRight.a)%TAU+TAU)%TAU;
    face({at:arcFace(pierHead,pier.head,pierOut.a,-1),len:pRound*pier.head,bottom:()=>0,top:s=>Q+(s/pier.head<pierArc?pier.wall:0)});
    {
      const rp=pier.head-pier.parapet,a0=onCircle(pierHead,pierEnd,rp,-pier.half).a;
      const span=((a0-(pierOut.a-pierArc))%TAU+TAU)%TAU;
      face({at:arcFace(pierHead,rp,a0,-1,-1),len:Math.max(.5,span*rp),bottom:()=>Q,top:()=>Q+pier.wall,tint:dry});
    }
    // The flat capping course on the parapets, a finger over each face.
    const cope=(x,y,z,along,hl,hw)=>{
      flag(x,y,z+.012,along,hl-.011,hw,wear(shade(copingTone,rand(.94,1.05)),x,y),.9);
      add(x,y,z-.03,hl*1.1,hw*.7,.004,shade(copingTone,rand(.9,1)),along,.99,8,0,0,M.masonryBed+.5);
    };
    for(let s=parapetFrom+.5;s<molePath.len-headOut.s;){if(due())yield;
      const L=Math.min(rand(.8,1.1),molePath.len-headOut.s-s+.2),p=molePath.at(s+L/2),o=mole.half+mole.parapet/2;s+=L;
      cope(p.x+p.nx*o,p.y+p.ny*o,moleHeight(s)+mole.wall,Math.atan2(p.ty,p.tx),L/2,mole.parapet/2+.04);
    }
    {
      const r=mole.head-mole.parapet/2,n=Math.round(parapetArc*r/.95);
      for(let k=0;k<n;k++){if(due())yield;
        const a=headOut.a+parapetArc*(k+.5)/n;
        cope(lighthouseAt.x+r*Math.cos(a),lighthouseAt.y+r*Math.sin(a),moleLevel+mole.wall,a+Math.PI/2,parapetArc*r/n/2,mole.parapet/2+.04);
      }
    }
    for(let s=pFrom+.5;s<pierPath.len-pierOut.s;){if(due())yield;
      const L=Math.min(rand(.8,1.1),pierPath.len-pierOut.s-s+.2),p=pierPath.at(s+L/2),o=-(pier.half+pier.parapet/2);s+=L;
      cope(p.x+p.nx*o,p.y+p.ny*o,Q+pier.wall,Math.atan2(p.ty,p.tx),L/2,pier.parapet/2+.04);
    }
    {
      const r=pier.head-pier.parapet/2,n=Math.round(pierArc*r/.95);
      for(let k=0;k<n;k++){if(due())yield;
        const a=pierOut.a-pierArc*(k+.5)/n;
        cope(pierHead.x+r*Math.cos(a),pierHead.y+r*Math.sin(a),Q+pier.wall,a+Math.PI/2,pierArc*r/n/2,pier.parapet/2+.04);
      }
    }
    // A square pier of ashlar ends each parapet: a little wider and higher, under a cap.
    const endPier=(x,y,a,z,h,half)=>{
      const ca=Math.cos(a),sa=Math.sin(a);
      for(const [du,dv] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const nx=ca*du-sa*dv,ny=sa*du+ca*dv;
        face({at:s=>[x+nx*half-ny*(s-half),y+ny*half+nx*(s-half),nx,ny],len:2*half,bottom:()=>z,top:()=>z+h,tint:dry,long:[.42,.62],rough:.05});
      }
      flag(x,y,z+h+.07,a,half+.07,half+.07,shade(copingTone,1.02),.93);
      block(x,y,z+h,z+h+.07,a,half+.07,half+.07,shade(copingTone,.94),{top:null,corners:.95});
      add(x,y,z+h*.5,half*.8,half*.8,h*.45,shade(ashlar,.9),a,.99,8,0,0,M.masonryBed+.5);
      obstacle(x,y,half+.2,z+h+.07);
    };
    {
      const p=molePath.at(parapetFrom),o=mole.half+mole.parapet/2;
      endPier(p.x+p.nx*o,p.y+p.ny*o,Math.atan2(p.ty,p.tx),Q,mole.wall+.22,.5);
      const a=headOut.a+parapetArc,r=mole.head-mole.parapet/2;
      endPier(lighthouseAt.x+r*Math.cos(a),lighthouseAt.y+r*Math.sin(a),a,moleLevel,mole.wall+.22,.5);
      const q=pierPath.at(pFrom),po=pier.half+pier.parapet/2;
      endPier(q.x-q.nx*po,q.y-q.ny*po,Math.atan2(q.ty,q.tx),Q,pier.wall+.2,.42);
      const b=pierOut.a-pierArc,pr=pier.head-pier.parapet/2;
      endPier(pierHead.x+pr*Math.cos(b),pierHead.y+pr*Math.sin(b),b,Q,pier.wall+.2,.42);
    }
    // Where the paving ends on the beach, south of the mole's root and north of the
    // pier's, a kerb of long stones holds its edge.
    for(const [path,side,off,upTo] of [[molePath,1,outer,parapetFrom-.5],[pierPath,-1,pOuter,pFrom-.42]]){if(due())yield;
      const p0=path.at(0);
      for(let s=upTo;s>-44;){if(due())yield;
        const L=rand(.8,1.15);s-=L;
        const sm=s+L/2,p=sm>0?path.at(sm):{x:p0.x+p0.tx*sm,y:p0.y+p0.ty*sm,tx:p0.tx,ty:p0.ty,nx:p0.nx,ny:p0.ny};
        const nx=side*p.nx,ny=side*p.ny,x=p.x+nx*(off-.1),y=p.y+ny*(off-.1),z=paved(x-nx*.4,y-ny*.4);
        if(z===null)continue;
        const z0=ground(x+nx*.2,y+ny*.2);
        if(z0>z-.02){flag(x,y,z+.012,Math.atan2(p.ty,p.tx),L/2-.012,.17,wear(shade(copingTone,rand(.92,1.03)),x,y),.9,8);continue}
        block(x,y,z0,z+.03,Math.atan2(p.ty,p.tx),L/2-.012,.17,shade(ashlar,rand(.95,1.1)),{top:null,corners:.93,layer:8});
        flag(x,y,z+.03,Math.atan2(p.ty,p.tx),L/2-.012,.17,wear(shade(copingTone,rand(.92,1.03)),x,y),.9,8);
      }
    }
    // The parapets stop a car, and so does the wall where the quay stands above the beach.
    for(let s=parapetFrom;s<molePath.len-headOut.s;s+=.7){if(due())yield;const p=molePath.at(s),o=mole.half+mole.parapet/2;obstacle(p.x+p.nx*o,p.y+p.ny*o,.42,moleHeight(s)+mole.wall)}
    for(let a=0;a<parapetArc;a+=.7/mole.head){if(due())yield;const r=mole.head-mole.parapet/2;obstacle(lighthouseAt.x+r*Math.cos(headOut.a+a),lighthouseAt.y+r*Math.sin(headOut.a+a),.42,moleLevel+mole.wall)}
    for(let s=pFrom;s<pierPath.len-pierOut.s;s+=.6){if(due())yield;const p=pierPath.at(s),o=pier.half+pier.parapet/2;obstacle(p.x-p.nx*o,p.y-p.ny*o,.36,Q+pier.wall)}
    for(let a=0;a<pierArc;a+=.6/pier.head){if(due())yield;const r=pier.head-pier.parapet/2;obstacle(pierHead.x+r*Math.cos(pierOut.a-a),pierHead.y+r*Math.sin(pierOut.a-a),.36,Q+pier.wall)}
    // What the basin mirrors of them: the quay face, the mole's wall with the parapet behind it, the pier.
    const band=(path,off,s0,s1,top,extra=0)=>{
      for(let s=s0;s<s1;s+=1.5){
        const p=path.at(s),x=p.x+p.nx*off,y=p.y+p.ny*off,t=top(s);
        mirror(x,y,.3,.9,.9,.3,shade(weedBrown,.8),.75);
        mirror(x,y,.3+.5*(t-.3),.9,.9,.45*(t-.3),shade(ashlar,1.25*rand(.94,1.06)),.7);
        if(extra)mirror(x+p.nx*extra,y+p.ny*extra,t+.6,.9,.9,.5,shade(ashlar,1.3*rand(.94,1.06)),.6);
      }
    };
    band(facePath,0,0,facePath.len,()=>Q);
    band(molePath,-mole.half,moleWall.from,moleWall.to,moleHeight,2*mole.half);
    band(pierPath,pier.half,24,pierPath.len-pierRight.s,()=>Q,-2*pier.half);
    for(let a=headLeft.a;a>headOut.a+parapetArc;a-=1.5/mole.head)
      {if(due())yield;mirror(lighthouseAt.x+mole.head*Math.cos(a),lighthouseAt.y+mole.head*Math.sin(a),1.2,.9,.9,1,shade(ashlar,1.2),.7);}
    tally('walls',from);
  }

  // ---- Rock armour and its surf ----
  yield;
  {
    const from=land.count;
    // A quarried block, tipped: five flat faces with their own light, a few patches and
    // cracks on those one sees, and where it stands in the splash a dark wet foot, a band
    // of weed and a pale line of salt. c: half sizes; `dust`: sand blown over it.
    function boulder(x,y,z,half,yaw,lean,leanTo,tone,{always=true,dust=0,dry=false}={}){
      const k=[Math.cos(leanTo),Math.sin(leanTo),0],cl=Math.cos(lean),sl=Math.sin(lean);
      const turn=v=>{const kv=k[0]*v[0]+k[1]*v[1],kx=cross(k,v);return v.map((c,i)=>c*cl+kx[i]*sl+k[i]*kv*(1-cl))};
      const e=[[Math.cos(yaw),Math.sin(yaw),0],[-Math.sin(yaw),Math.cos(yaw),0],[0,0,1]].map(turn);
      // Its lowest corner stays at the water.
      if(!dry)z=Math.max(z,half[0]*Math.abs(e[0][2])+half[1]*Math.abs(e[1][2])+half[2]*Math.abs(e[2][2])-.06);
      const line=.42+.2*noise(x*.5,y*.5);
      for(const [i,sign] of [[2,1],[0,1],[0,-1],[1,1],[1,-1]]){
        const X=e[i].map(c=>c*sign),j=(i+1)%3,m=(i+2)%3;
        // In the plane: Z the steeper of the two edges.
        const [zi,yi]=Math.abs(e[j][2])>Math.abs(e[m][2])?[j,m]:[m,j];
        const Z=e[zi][2]<0?e[zi].map(c=>-c):e[zi],hy=half[yi],hz=half[zi];
        const P=[x+X[0]*half[i],y+X[1]*half[i],z+X[2]*half[i]];
        if(X[2]<-.25)continue;
        const light=lit(X[0],X[1],X[2]);
        let c=shade(tone,light*rand(.94,1.06));
        if(X[2]>.5&&dust)c=mix(c,sand,dust*rand(.5,1));
        // (dry: a stone on the beach, above the reach of the water.)
        const wetAt=h=>dry?0:1-smooth((h-line)/.25);
        const base=mix(c,shade(rockWet,light),wetAt(P[2]));
        // A broken face is not flat: most are two facets that meet in a low ridge across the
        // face, each with its own light.
        const Yd=cross(Z,X);
        let ridge=null;
        if(always&&hy>.28&&rand(0,1)<(X[2]>.5?.85:.5)){
          const o=rand(-.35,.35)*hy,r=rand(.05,.13)*Math.min(1,hy/.5);
          ridge={o,r};
          for(const [y0,y1,e] of [[-hy,o,-1],[o,hy,1]]){
            const w=y1-y0,n=unit(X.map((v,q)=>v*w+e*Yd[q]*r)),ym=(y0+y1)/2,l2=lit(n[0],n[1],n[2]);
            const cf=mix(shade(tone,l2*rand(.93,1.07)),shade(rockWet,l2),wetAt(P[2]));
            plate([P[0]+Yd[0]*ym+X[0]*r/2,P[1]+Yd[1]*ym+X[1]*r/2,P[2]+Yd[2]*ym+X[2]*r/2],n,Z,Math.hypot(w,r)/2+.01,hz,X[2]>.5&&dust?mix(cf,sand,dust*rand(.5,1)):cf,{corners:rand(.94,.958),layer:8});
          }
        }else plate(P,X,Z,hy,hz,base,{corners:rand(.94,.958),layer:always?8:12});
        // The arrises of the top are knocked off: a narrow pale bevel along its two long edges.
        if(always&&i===2&&hz>.3&&hy>.25)for(const e of [-1,1]){
          const lift=(ridge?ridge.r*.2:0)+.006,w=rand(.025,.045);
          plate([P[0]+Yd[0]*e*(hy-w)+X[0]*lift,P[1]+Yd[1]*e*(hy-w)+X[1]*lift,P[2]+Yd[2]*e*(hy-w)+X[2]*lift],X,Z,w,hz*rand(.75,.98),mix(shade(tone,light*rand(1.1,1.2)),shade(rockWet,light),wetAt(P[2])),{corners:.6,layer:12});
        }
        if(!always)continue;
        // The splash zone on a face that reaches down into it.
        const lowest=P[2]-hz*Z[2],top=P[2]+hz*Z[2];
        if(Z[2]>.3&&lowest<line&&top>line+.1){
          const cut=(line-P[2])/Z[2],mid=(-hz+cut)/2,h=(cut+hz)/2;
          const at=t=>[P[0]+Z[0]*t+X[0]*.004,P[1]+Z[1]*t+X[1]*.004,P[2]+Z[2]*t+X[2]*.004];
          if(!ridge)plate(at(mid),X,Z,hy-.01,h,shade(rockWet,light*rand(.9,1.05)),{corners:.9,layer:8});
          const up=ridge?ridge.r+.01:0,atUp=t=>at(t).map((v,q)=>v+X[q]*up);
          plate(atUp(cut+.1),X,Z,hy-.01,.12,mix(shade(rockWet,light*1.2),weedBrown,.55),{corners:.6});
        }
        // Patches of another bed, lichen, and a crack or two.
        const outward=X[2]>.3||rand(0,1)<.7;
        if(!outward)continue;
        for(let n=0;n<(X[2]>.5?2:1);n++){
          const u=rand(-.55,.55)*hy,v=rand(-.5,.6)*hz,Y=cross(Z,X),lift=.008+(ridge?ridge.r*(u<ridge.o?(u+hy)/(ridge.o+hy):(hy-u)/(hy-ridge.o))+.012:0);
          const Pp=[P[0]+Y[0]*u+Z[0]*v+X[0]*lift,P[1]+Y[1]*u+Z[1]*v+X[1]*lift,P[2]+Y[2]*u+Z[2]*v+X[2]*lift];
          const wet=wetAt(Pp[2]),kind=rand(0,1);
          // A crack; the stone's own mottling in a darker and a paler grey; on the dry tops
          // lichen in clusters of small dots.
          if(n===0&&kind<.35)plate(Pp,X,Z,hy*rand(.4,.85),.014,shade(rockWet,.8),{corners:.2,op:.9});
          else if(X[2]>.5&&wet<.1&&kind>.8){
            const dot=rgb(rand(0,1)<.5?'9a8f52':'8f9a86');
            for(let d=Math.floor(rand(5,9.99));d>0;d--){
              const du=rand(-.16,.16),dv=rand(-.16,.16),r=rand(.018,.042);
              plate([Pp[0]+Y[0]*du+Z[0]*dv,Pp[1]+Y[1]*du+Z[1]*dv,Pp[2]+Y[2]*du+Z[2]*dv],X,Z,r,r,shade(dot,light*rand(.85,1.1)),{corners:0,op:.9});
            }
          }
          else plate(Pp,X,Z,hy*rand(.22,.48),hz*rand(.22,.48),mix(shade(c,rand(0,1)<.55?rand(.86,.93):rand(1.06,1.13)),shade(rockWet,light),wet),{corners:rand(.3,.7),op:.92});
        }
      }
      return z;
    }
    // A line along the foot of a wall: at(s) gives the wall point, the outward direction
    // and the height the rocks reach at the wall; `reach` is how far out they lie. Where
    // the armour starts on the beach (taper) the rocks are small and dusted with sand.
    function armour(at,len,reach,rows,size,rise,taper=0,plumes=[]){
      const slope=(top,u)=>Math.max(.12,top*rise*Math.pow(Math.max(0,1-u/reach),.85));
      // The dark between the rocks: a sheet on the slope under them.
      for(let s=.8;s<len;s+=1.9){
        const [wx,wy,nx,ny,top]=at(s),run=reach-.5;
        // It keeps above the beach where the armour starts on the sand.
        const z0=Math.max(slope(top,.3)-.45,ground(wx+nx*.3,wy+ny*.3)+.06),z1=Math.max(.04,ground(wx+nx*reach,wy+ny*reach)+.06);
        if(z0-z1<.2||ground(wx+nx*reach*.5,wy+ny*reach*.5)>(z0+z1)/2-.05||ground(wx+nx*reach*.85,wy+ny*reach*.85)>.12)continue;
        const Z=unit([-nx*run,-ny*run,z0-z1]),X=unit(cross([-ny,nx,0],Z)),hz=Math.hypot(run,z0-z1)/2;
        plate([wx+nx*(.3+run/2),wy+ny*(.3+run/2),(z0+z1)/2],X[2]<0?X.map(c=>-c):X,Z,1.1,hz,shade(rockWet,.62),{corners:.9,layer:8});
      }
      for(let r=0;r<rows;r++)for(let s=rand(0,1);s<len;){
        const grow=taper?clamp(.4+.6*s/taper,.4,1):1,big=size*grow*rand(.55,1.3);
        s+=big*rand(1.05,1.3);
        const [wx,wy,nx,ny,top]=at(Math.min(s,len)),u=reach*(r+.5)/rows+rand(-.35,.35),x=wx+nx*u+rand(-.2,.2),y=wy+ny*u+rand(-.2,.2);
        const floor=Math.max(ground(x,y),0),half=[big*rand(.42,.6),big*rand(.34,.5),big*rand(.26,.42)];
        const crest=Math.max(slope(top,u),floor+.25),dust=taper?.55*(1-grow)/.6:0;
        const tone=shade(mix(rockDry,sand,dust*.4),rand(.86,1.12)),yaw=rand(0,TAU),zc=Math.max(floor+half[2]*.5,crest-half[2]*.75);
        const z=boulder(x,y,zc,half,yaw,rand(.05,.42),rand(0,TAU),tone,{dust});
        // A second block grown into the first at another angle breaks the brick of it.
        const side=rand(0,TAU),off=rand(.35,.6);
        boulder(x+Math.cos(side)*half[0]*off,y+Math.sin(side)*half[1]*off,z+half[2]*rand(-.2,.3),half.map(h=>h*rand(.55,.8)),yaw+rand(.4,1.1),rand(.15,.6),rand(0,TAU),shade(tone,rand(.94,1.06)),{dust});
      }
      // Small stones of a third to half a metre lie in the gaps on top of them, and where the
      // armour starts on the beach they thin out over the sand.
      for(let s=rand(0,1);s<len;s+=rand(.7,1.5)){
        const [wx,wy,nx,ny,top]=at(s),u=rand(.5,reach+.3),x=wx+nx*u,y=wy+ny*u,big=rand(.3,.6);
        const floor=Math.max(ground(x,y),0),half=[big*rand(.42,.55),big*rand(.34,.48),big*rand(.26,.4)];
        boulder(x,y,Math.max(floor+half[2]*.7,slope(top,u)+rand(.05,.3)),half,rand(0,TAU),rand(.05,.6),rand(0,TAU),shade(rockDry,rand(.82,1.12)),{always:false});
      }
      if(taper)for(let k=0;k<46;k++){
        const s=rand(-5,taper*.8),[wx,wy,nx,ny]=at(Math.max(0,s)),u=rand(.8,reach+2.4)*(s<0?.6:1),x=wx+nx*u-(s<0?s*ny:0),y=wy+ny*u+(s<0?s*nx:0),g=ground(x,y);
        if(g<.1)continue;
        const big=rand(.25,.55)*(u>reach?.8:1),half=[big*rand(.42,.55),big*rand(.34,.48),big*rand(.24,.36)];
        // Lighter grey, sanded over, and half buried.
        boulder(x,y,g+half[2]*rand(-.25,.3),half,rand(0,TAU),rand(.03,.3),rand(0,TAU),mix(shade(rgb('6f6c66'),rand(.95,1.25)),sand,rand(.15,.35)),{always:false,dust:.6,dry:true});
      }
      // Under water the rocks go on as dark shapes.
      for(let s=.5;s<len;s+=1.3){
        const [wx,wy,nx,ny]=at(s),u=reach+rand(-.2,.9),x=wx+nx*u,y=wy+ny*u;
        if(ground(x,y)>-.2)continue;
        add(x,y,-.05,rand(.6,1),rand(.45,.8),.1,shade(rgb('27312f'),rand(.85,1.1)),rand(0,TAU),.8,8);
      }
      // Surf: lace that runs up the rocks with each swell and spray where it hits them (harbour.js).
      for(let s=.3;s<len;s+=.5){
        const [wx,wy,nx,ny]=at(s),u=reach+1.3,x=wx+nx*u,y=wy+ny*u;
        if(ground(x,y)>-.15)continue;
        const along=Math.atan2(ny,nx)+Math.PI/2;
        for(let k=0;k<5;k++)add(x+rand(-.5,.5)+nx*rand(-.5,.9),y+rand(-.5,.5)+ny*rand(-.5,.9),.06,rand(.25,.6),rand(.12,.26),.04,shade(foam,rand(.92,1.02)),along+rand(-.4,.4),rand(.55,.8),8,0,0,
          M.harbour+harbourCode(harbourKinds.surf,rand(0,31.9)));
        for(let k=0;k<2;k++)add(x-nx*rand(.1,1.4)+rand(-.25,.25),y-ny*rand(.1,1.4)+rand(-.25,.25),.25,rand(.12,.24),rand(.12,.24),rand(.15,.3),shade(foam,rand(.94,1.03)),along,.8,8,0,0,
          M.harbour+harbourCode(harbourKinds.surf,32+rand(0,15.9)));
      }
      // And for the thunderstorm the plumes at the wall: flecks that rest on the rocks at its
      // foot; those of one stretch of wall go up together.
      // (harbourPlumes in harbour.js: a few places, each with its own rhythm.)
      for(const site of plumes)for(let k=0;k<Math.round(70+60*site.strength);k++){
        const [wx,wy,nx,ny,top]=at(clamp(site.s+rand(-1,1),0,len)),u=rand(.4,2.8),along=Math.atan2(ny,nx)+Math.PI/2;
        add(wx+nx*u,wy+ny*u,slope(top,u)+rand(0,.3),rand(.24,.42),rand(.24,.42),rand(.3,.52),shade(foam,rand(.94,1.03)),along,rand(.42,.6),8,0,0,
          M.harbour+harbourCode(harbourKinds.surf,48+site.index+.4));
      }
    }
    const seaStart=9,seaLen=molePath.len-headOut.s-seaStart;
    armour(s=>{const p=molePath.at(seaStart+s);return [p.x+p.nx*outer,p.y+p.ny*outer,p.nx,p.ny,moleHeight(seaStart+s)]},seaLen,mole.armour,3,1.9,.92,14,harbourPlumes.filter(p=>p.on==='mole'));
    const headArc=parapetArc-.12;
    armour(s=>{const a=headOut.a+s/(mole.head+3);return [lighthouseAt.x+mole.head*Math.cos(a),lighthouseAt.y+mole.head*Math.sin(a),Math.cos(a),Math.sin(a),moleLevel]},
      headArc*(mole.head+3),mole.armour,3,2,.92,0,harbourPlumes.filter(p=>p.on==='head'));
    const pStart=11,pLen=pierPath.len-pierOut.s-pStart;
    armour(s=>{const p=pierPath.at(pStart+s);return [p.x-p.nx*pOuter,p.y-p.ny*pOuter,-p.nx,-p.ny,Q]},pLen,pier.armour,2,1.5,.85,10);
    armour(s=>{const a=pierOut.a-s/(pier.head+2);return [pierHead.x+pier.head*Math.cos(a),pierHead.y+pier.head*Math.sin(a),Math.cos(a),Math.sin(a),Q]},
      (pierArc-.1)*(pier.head+2),pier.armour,2,1.5,.85);
    tally('armour',from);
    // A car cannot climb the rocks from the beach.
    for(let s=seaStart;s<34;s+=1){if(due())yield;const p=molePath.at(s);for(const u of [1.2,3.2,5.2]){if(due())yield;obstacle(p.x+p.nx*(outer+u),p.y+p.ny*(outer+u),1.1,moleHeight(s))}}
    for(let s=pStart;s<26;s+=1){if(due())yield;const p=pierPath.at(s);for(const u of [1,3]){if(due())yield;obstacle(p.x-p.nx*(pOuter+u),p.y-p.ny*(pOuter+u),1,Q)}}
  }

  // ---- The lighthouse on the head of the mole ----
  yield;
  {
    const from=land.count,{x,y}=lighthouseAt;
    // All of boxes, with its plinth, steps and door (lighthouse.js).
    // (Which splats it is made of: tests/harbour-houses.mjs.)
    const glassAndLight=addLighthouse(land,x,y,moleLevel);
    (route.harbourHouses??=[]).push({name:'lighthouse',glassAndLight,...boxesIn(land,from,land.count)});
    route.rainShelters.push([x-2.15,y-2.15,x+2.15,y+2.15,moleLevel+23]);
    obstacle(x,y,2.45,moleLevel+23,moleLevel);
    // Its mirror image: the red and cream bands from the wall's waterline up, the
    // gallery and the lantern; and the lamp's streak.
    const cream=rgb('e1cfad'),red=rgb('a44734');
    for(let z=-1.6;z<19.4;z+=.8){if(due())yield;
      const band=(z>4.25&&z<7.5)||(z>10.9&&z<14.25),r=z<.3?3.1:2.73-1.1*Math.max(0,z-.74)/18;
      mirror(x,y,moleLevel+z,r*.8,r*.8,.95,z<.3?shade(ashlar,1.2):band?red:cream,.92);
    }
    mirror(x,y,moleLevel+20.2,1.9,1.9,.5,rgb('484742'),.8);
    mirror(x,y,moleLevel+21.6,1.1,1.1,.9,rgb('a1c6c5'),.75);
    mirror(x,y,moleLevel+23.3,1,1,.6,rgb('99553d'),.8);
    mirrorLamp(x,y,moleLevel+20.67,rgb('fff1d2'),.4);
    tally('lighthouse',from);
  }

  // ---- Iron and light ----
  const furniture=land.count;
  // A cast-iron bollard: a foot, a waisted stem and a clear head; rust at the foot and
  // on the stone under it, and on some a turn of rope.
  function bollard(x,y,z,roped=false){
    disc(x,y,z+.008,rand(.34,.5),shade(rust,rand(.7,.95)),12,.4);
    const c=shade(iron,rand(.95,1.15));
    for(let k=0;k<8;k++){
      const a=TAU*k/8,ca=Math.cos(a),sa=Math.sin(a),l=lit(ca,sa);
      panel(x+.17*ca,y+.17*sa,z+.04,ca,sa,.074,.04,shade(rusty,l*rand(.8,1)),.7);
      panel(x+.115*ca,y+.115*sa,z+.23,ca,sa,.05,.15,shade(c,l),.8);
      panel(x+.19*ca,y+.19*sa,z+.44,ca,sa,.082,.06,shade(c,l*1.08),.6);
    }
    disc(x,y,z+.08,.185,shade(rusty,.9));
    disc(x,y,z+.5,.195,shade(c,1.25));
    add(x,y,z+.25,.1,.1,.2,shade(iron,.9),0,.995,8);
    if(roped)for(let t=0;t<3;t++)for(let k=0;k<8;k++){
      const a0=TAU*k/8,a1=TAU*(k+1.2)/8,r=.15;
      stroke([x+r*Math.cos(a0),y+r*Math.sin(a0),z+.14+.05*t],[x+r*Math.cos(a1),y+r*Math.sin(a1),z+.14+.05*t],.026,shade(hemp,rand(.8,1.05)),{layer:12});
    }
    obstacle(x,y,.26,z+.51,z);
  }
  // A ring in a wall face, with the rust it has wept down the stone.
  function ring(x,y,z,nx,ny){
    const tx=-ny,ty=nx,px=x+nx*.05,py=y+ny*.05;
    for(let k=0;k<8;k++){
      const a=TAU*k/8;
      add(px+tx*.11*Math.cos(a),py+ty*.11*Math.cos(a),z-.11+.11*Math.sin(a),.018,.035,.035,shade(rusty,rand(.7,1)),Math.atan2(ny,nx),.97,12);
    }
    add(px,py,z+.03,.03,.04,.04,iron,0,.97,12);
    for(const [du,h,w] of [[0,.55,.06],[.05,.32,.035],[-.06,.4,.03]])
      panel(x+nx*.018+tx*du,y+ny*.018+ty*du,z-.1-h,nx,ny,w,h,shade(rust,rand(.75,1.1)),.2,12,.7);
  }
  // An iron ladder down a wall face from its top to the water, with hoops over the edge.
  function ladder(x,y,nx,ny,top){
    const tx=-ny,ty=nx,c=shade(rusty,.75);
    for(const side of [-.22,.22]){
      const bx=x+nx*.1+tx*side,by=y+ny*.1+ty*side;
      bar([bx,by,.05],[bx,by,top+.75],.022,c,{step:.5,layer:12});
      bar([bx,by,top+.75],[bx-nx*.5,by-ny*.5,top+.85],.022,c,{step:.3,layer:12});
      bar([bx-nx*.5,by-ny*.5,top+.85],[bx-nx*.55,by-ny*.55,top],.022,c,{step:.5,layer:12});
      panel(x+nx*.018+tx*side,y+ny*.018+ty*side,top*.45,nx,ny,.04,top*.42,shade(rust,rand(.8,1)),.2,12,.65);
    }
    for(let z=.25;z<top+.2;z+=.3)stroke([x+nx*.1-tx*.22,y+ny*.1-ty*.22,z],[x+nx*.1+tx*.22,y+ny*.1+ty*.22,z],.016,shade(c,rand(.85,1.2)),{layer:12});
  }
  // ---- The harbour's lanterns ----
  // Cast iron, painted a green that has gone nearly black; pale glass.
  const lampIron=rgb('27382f'),lampGlass=rgb('c9d8d2');
  // They draw from a stream of their own, and the harbour's stream moves on by as much as
  // the first lamps took from it: everything built after them keeps its place and colour.
  const lampRand=random(60713);
  function apart(build,taken=0){
    const keep=rand;
    rand=lampRand;
    try{return build()}finally{rand=keep;for(let i=0;i<taken;i++)rand()}
  }
  // A course of upright plates round (x,y): n sides at r from the axis, from z0 to z1; the
  // first side faces `turn`.
  function course(x,y,z0,z1,r,n,c,{turn=0,layer=12,vary=.03}={}){
    const hw=r*Math.tan(Math.PI/n)+.003;
    for(let k=0;k<n;k++){
      const a=turn+TAU*k/n,ca=Math.cos(a),sa=Math.sin(a);
      panel(x+r*ca,y+r*sa,(z0+z1)/2,ca,sa,hw,(z1-z0)/2,shade(c,lit(ca,sa)*rand(1-vary,1+vary)),.92,layer);
    }
  }
  // The same with leaning sides (r0 at z0, r1 at z1): each side in `strips` level plates,
  // each as wide as the side is there, so the side narrows as it leans. (A plate broader
  // than 49 cm is sorted by its true depth, smaller ones by their middle, and glass would
  // show in steps before it: such a plate is laid as two halves.)
  function taper(x,y,z0,z1,r0,r1,n,c,{turn=0,strips=2,layer=12,op=.97,vary=.03}={}){
    const dz=z1-z0,dr=r1-r0,len=Math.hypot(dz,dr);
    for(let k=0;k<n;k++){
      const a=turn+TAU*k/n,ca=Math.cos(a),sa=Math.sin(a),X=[ca*dz/len,sa*dz/len,-dr/len],Z=[ca*dr/len,sa*dr/len,dz/len];
      const tone=shade(c,lit(...X)*rand(1-vary,1+vary));
      for(let i=0;i<strips;i++){
        const t=(i+.5)/strips,r=r0+dr*t,hy=r*Math.tan(Math.PI/n)+.002,hz=len/(2*strips)+.002,P=[x+r*ca,y+r*sa,z0+dz*t];
        if(hy>.24)for(const e of [-1,1])plate([P[0]-sa*e*hy/2,P[1]+ca*e*hy/2,P[2]],X,Z,hy/2+.001,hz,tone,{corners:.95,layer,op});
        else plate(P,X,Z,hy,hz,tone,{corners:.95,layer,op});
      }
    }
  }
  // The head of a lantern, its glass standing on z: four panes that lean out between
  // glazing bars, a pitched roof with a vent, a cap and a finial; inside the burner, dark
  // by day, and the light that is on when the harbour's lamps are. One pane faces `turn`;
  // k is its size (1: half a metre of glass, 48 cm across it, 58 cm across the eaves).
  function lanternHead(x,y,z,turn,k=1,{finial=true,far=true}={}){
    const c=lampIron,n=4,r0=.155*k,r1=.24*k,h=.5*k,zt=z+h,edge=Math.SQRT2,lod=far?8:12;
    // The floor in its frame; the glass; the bars at the corners and one up the middle of each pane.
    flag(x,y,z+.004,turn,r0+.01*k,r0+.01*k,shade(c,.85),.9);
    course(x,y,z-.04*k,z+.025*k,r0+.012*k,n,c,{turn});
    taper(x,y,z+.02*k,zt,r0,r1,n,lampGlass,{turn,strips:4,op:.28,layer:lod,vary:0});
    const dr=r1-r0,len=Math.hypot(h,dr);
    for(let j=0;j<n;j++){
      const a=turn+TAU*(j+.5)/n,ca=Math.cos(a),sa=Math.sin(a);
      post([x+r0*edge*ca,y+r0*edge*sa,z],[x+r1*edge*ca,y+r1*edge*sa,zt],.019*k,c,{sides:2});
      const b=turn+TAU*j/n,cb=Math.cos(b),sb=Math.sin(b),rm=(r0+r1)/2+.004;
      plate([x+rm*cb,y+rm*sb,z+h/2],[cb*h/len,sb*h/len,-dr/len],[cb*dr/len,sb*dr/len,h/len],.008*k,len/2,shade(c,lit(cb,sb)),{corners:.5});
    }
    // The cornice, the enamel reflector that closes the head, and the roof with its eaves:
    // each side in three strips, a flat roll over each hip where the strips leave off.
    course(x,y,zt-.012*k,zt+.045*k,r1+.012*k,n,shade(c,1.08),{turn});
    flag(x,y,zt+.03*k,turn,r1-.004*k,r1-.004*k,shade(rgb('9aa79d'),lit(0,0,1)),.9);
    {
      const re=r1+.048*k,rt=.08*k,z0=zt+.035*k,z1=zt+.24*k,run=(rt-re)*edge,rise=z1-z0,hip=Math.hypot(run,rise);
      taper(x,y,z0,z1,re,rt,n,shade(c,1.12),{turn,strips:3,layer:lod});
      for(let j=0;j<n;j++){
        const a=turn+TAU*(j+.5)/n,ca=Math.cos(a),sa=Math.sin(a),rm=(re+rt)/2*edge,X=[ca*rise/hip,sa*rise/hip,-run/hip];
        plate([x+rm*ca-X[0]*.006*k,y+rm*sa-X[1]*.006*k,(z0+z1)/2-X[2]*.006*k],X,[ca*run/hip,sa*run/hip,rise/hip],.046*k,hip/2,shade(c,1.25*lit(...X)),{corners:.7});
      }
    }
    // The vent, its cap and the finial.
    course(x,y,zt+.23*k,zt+.315*k,.068*k,6,shade(c,.9),{turn});
    disc(x,y,zt+.315*k,.12*k,shade(c,1.2));
    taper(x,y,zt+.315*k,zt+.375*k,.115*k,.022*k,6,shade(c,1.1),{turn,strips:1});
    if(finial){
      post([x,y,zt+.36*k],[x,y,zt+.52*k],.011*k,c,{sides:2});
      post([x,y,zt+.42*k],[x,y,zt+.475*k],.03*k,shade(c,1.15),{sides:2});
    }
    // The burner on its pipe and the pale mantle.
    post([x,y,z],[x,y,z+.2*k],.034*k,shade(c,.8),{sides:2});
    post([x,y,z+.2*k],[x,y,z+.31*k],.022*k,rgb('d6cfb6'),{sides:2});
    // Its light: the flame, the glass it fills, a halo.
    const zl=z+.27*k;
    glow(x,y,zl,.05*k,.05*k,.08*k,rgb('fff4d9'),.98);
    glow(x,y,zl,.15*k,.15*k,.17*k,rgb('ffdc9f'),.8);
    glow(x,y,zl,.34*k,.34*k,.33*k,rgb('ffdeb3'),.15);
    glow(x,y,zl-.1*k,k,k,.85*k,rgb('ffcf93'),.045);
    return {top:zt+.375*k};
  }
  // A harbour lantern on its post: a plinth of granite, an eight-sided foot in two steps, a
  // pedestal with its hatch, a shaft in three lengths that grow slimmer between collars, a
  // ladder bar along (dx,dy), and four arms that carry the head. Returns where a gull may sit:
  // on the bar (with the direction across it) or on the cap.
  function lampPost(l,{finial=true}={}){
    const {x,y,dx,dy}=l,c=lampIron,turn=Math.atan2(dy,dx),z=l.z+.2,zb=l.z+lampShape.bar,zh=l.z+lampShape.head;
    // (What lies a hand's breadth behind a face shows in it, and here that is the paving the
    // plinth stands on: two more skins inside it and a core keep its faces granite.)
    block(x,y,l.z,z,turn,.33,.33,shade(copingTone,1.02),{corners:.9});
    for(const inset of [.03,.06])for(let k=0;k<4;k++){
      const a=turn+TAU*k/4,ca=Math.cos(a),sa=Math.sin(a);
      panel(x+(.33-inset)*ca,y+(.33-inset)*sa,l.z+.065,ca,sa,.33-inset,.065,shade(copingTone,1.02*lit(ca,sa)),.9);
    }
    add(x,y,l.z+.07,.26,.26,.11,shade(copingTone,.98),0,.995,8);
    for(const k of [0,2,3]){const a=turn+TAU*k/4,ca=Math.cos(a),sa=Math.sin(a);panel(x+.334*ca-.12*sa,y+.334*sa+.12*ca,l.z+.11,ca,sa,.05,.085,shade(rust,rand(.8,1)),.2,12,.4)}
    // The foot (rust has it) and the pedestal.
    course(x,y,z,z+.09,.25,8,mix(c,rusty,.6),{turn});disc(x,y,z+.09,.262,shade(mix(c,rusty,.45),1.2));
    course(x,y,z+.09,z+.2,.2,8,mix(c,rusty,.3),{turn});disc(x,y,z+.2,.21,shade(c,1.3));
    course(x,y,z+.2,z+.82,.15,8,c,{turn});
    course(x,y,z+.82,z+.9,.185,8,shade(c,1.1),{turn});disc(x,y,z+.9,.195,shade(c,1.35));
    course(x,y,z+.9,z+.98,.115,8,c,{turn});
    {const a=turn+TAU/4,ca=Math.cos(a),sa=Math.sin(a);panel(x+.156*ca,y+.156*sa,z+.5,ca,sa,.042,.12,shade(c,1.3*lit(ca,sa)),.6);panel(x+.16*ca,y+.16*sa,z+.5,ca,sa,.01,.01,shade(rusty,1.3),0)}
    // The shaft and its collars.
    const zc=l.z+2.2;
    course(x,y,z+.98,zc,.075,8,c,{turn});
    course(x,y,zc,zc+.08,.1,8,shade(c,1.1),{turn});disc(x,y,zc+.08,.106,shade(c,1.35));
    course(x,y,zc+.08,zb-.04,.06,6,c,{turn});
    course(x,y,zb-.04,zb+.04,.088,6,shade(c,1.1),{turn});disc(x,y,zb+.04,.093,shade(c,1.35));
    course(x,y,zb+.04,zh-.3,.05,6,c,{turn});
    // The ladder bar with a knob at each end.
    post([x-dx*.34,y-dy*.34,zb],[x+dx*.34,y+dy*.34,zb],.022,c,{sides:2});
    for(const e of [-1,1])post([x+e*dx*.33,y+e*dy*.33,zb],[x+e*dx*.39,y+e*dy*.39,zb],.036,shade(c,1.15),{sides:2});
    // The capital, the spindle, and four arms out and up to the corners of the head.
    taper(x,y,zh-.3,zh-.22,.05,.095,6,c,{turn,strips:1});disc(x,y,zh-.22,.1,shade(c,1.35));
    post([x,y,zh-.22],[x,y,zh],.03,c,{sides:2});
    for(let k=0;k<4;k++){
      const a=turn+TAU*(k+.5)/4,ca=Math.cos(a),sa=Math.sin(a),P=(r,w)=>[x+r*ca,y+r*sa,zh+w];
      post(P(.05,-.25),P(.24,-.14),.017,c,{sides:2});
      post(P(.24,-.145),P(.215,-.02),.017,c,{sides:2});
    }
    // Rust weeps from the pedestal's cornice; salt on the shaft.
    for(const k of [1,4,6]){const a=turn+TAU*k/8,ca=Math.cos(a),sa=Math.sin(a);panel(x+.156*ca,y+.156*sa,z+.56,ca,sa,.022,.24,shade(rust,rand(.8,1)),.2,12,.5)}
    {const a=turn+TAU*3/8,ca=Math.cos(a),sa=Math.sin(a);panel(x+.081*ca,y+.081*sa,z+1.5,ca,sa,.024,.5,salt,.2,12,.22)}
    const head=lanternHead(x,y,zh,turn,1,{finial});
    // From afar: the shaft and the pedestal as crossed plates (the glass and the roof are the head's).
    post([x,y,z+.9],[x,y,zh-.2],.045,c,{layer:8,sides:2,vary:0});
    post([x,y,l.z],[x,y,z+.9],.14,shade(c,.95),{layer:8,sides:2,vary:0});
    obstacle(x,y,.36,head.top);
    if(basinInside(x,y)>-14){
      mirrorLamp(l.lx,l.ly,l.lz,rgb('ffd9a6'));
      mirror(x,y,l.z+lampShape.head*.5,.1,.1,lampShape.head*.46,c,.5);
      mirror(x,y,zh+.3,.2,.2,.3,mix(lampGlass,c,.4),.5);
    }
    return {bar:[x+dx*.26,y+dy*.26,zb+.022,turn+Math.PI/2],top:[x,y,head.top-.008]};
  }
  // A lantern on a wall: the same head, smaller, on an arm with a brace under it. P is its
  // light, n the wall's outward direction, `out` how far the wall lies behind it. (`taken`:
  // what the lamp that hung here before took from the harbour's stream.)
  function wallLantern(P,n,out=.3,k=.5,taken=0){
    const [x,y,zl]=P,z=zl-.27*k,c=lampIron,at=(back,w)=>[x-n[0]*back,y-n[1]*back,z+w];
    apart(()=>{
      plate(at(out-.012,-.16),n,[0,0,1],.03,.2,shade(c,lit(n[0],n[1])),{corners:.7});
      post(at(out,-.05),at(0,-.05),.014,c,{sides:2});
      post(at(out,-.32),at(out*.3,-.06),.012,c,{sides:2});
      post(at(0,-.05),at(0,0),.02,c,{sides:2});
      lanternHead(x,y,z,Math.atan2(n[1],n[0]),k,{far:false});
    },taken);
  }
  // A harbour light: a stout little tower in the colour of its side with a white band,
  // a gallery with a rail and a lantern, lit when the lamps are.
  function entranceLight(x,y,z,tone,h=5){
    const white=rgb('e4e0d4'),n=12,r0=.58,r1=.46;
    // A plinth of stone, then the shaft in rings of plates.
    for(let k=0;k<n;k++){
      const a=TAU*(k+.5)/n,ca=Math.cos(a),sa=Math.sin(a),l=lit(ca,sa);
      panel(x+.66*ca,y+.66*sa,z+.2,ca,sa,.176,.2,shade(ashlar,l*rand(.95,1.05)),.9);
      for(let j=0;j<8;j++){
        const z0=z+.4+(h-1.5)*j/8,z1=z+.4+(h-1.5)*(j+1)/8,r=r0+(r1-r0)*(j+.5)/8,band=j===4||j===5;
        const c=shade(band?white:tone,l*rand(.96,1.04)*(1-.25*smooth((.3-(j+.5)/8)/.3)*noise(a*3,j)));
        panel(x+r*ca,y+r*sa,(z0+z1)/2,ca,sa,r*Math.tan(Math.PI/n)+.008,(z1-z0)/2+.008,c,.95);
      }
      // Rust runs down from the gallery.
      if(k%3===0)panel(x+(r1+.012)*ca,y+(r1+.012)*sa,z+h-1.5,ca,sa,.03,.4,shade(rust,.9),.2,12,.5);
    }
    disc(x,y,z+.4,.7,shade(copingTone,.95));
    add(x,y,z+h*.45,.4,.4,h*.42,shade(tone,.9),0,.995,8);
    // The gallery and its rail.
    const g=z+h-1.1;
    disc(x,y,g,.82,shade(iron,1.3));disc(x,y,g-.06,.8,shade(iron,.8));
    for(let k=0;k<n;k++){
      const a=TAU*k/n,b=TAU*(k+1)/n,P=(ang,zz)=>[x+.78*Math.cos(ang),y+.78*Math.sin(ang),zz];
      stroke(P(a,g),P(a,g+.62),.016,iron,{layer:12});
      stroke(P(a,g+.62),P(b,g+.62),.018,iron,{layer:12});
      stroke(P(a,g+.32),P(b,g+.32),.012,iron,{layer:12});
    }
    // The lantern: glazing bars round the lamp, a cap and a vent.
    for(let k=0;k<8;k++){
      const a=TAU*k/8,ca=Math.cos(a),sa=Math.sin(a);
      panel(x+.3*ca,y+.3*sa,g+.14,ca,sa,.125,.14,shade(tone,lit(ca,sa)),.9);
      stroke([x+.31*ca,y+.31*sa,g+.28],[x+.31*ca,y+.31*sa,g+.82],.02,iron,{layer:12});
      plate([x+.2*ca,y+.2*sa,g+.98],unit([ca*.6,sa*.6,.8]),[ca*.8,sa*.8,-.6],.125,.2,shade(tone,.8*lit(ca,sa,1)),{corners:.5});
    }
    add(x,y,g+.55,.22,.22,.26,rgb('b9c9c4'),0,.45,8);
    disc(x,y,g+.84,.34,shade(iron,1.2));
    add(x,y,g+1.16,.06,.06,.08,iron,0,.995,12);
    add(x,y,g+.55,.17,.17,.2,tone,0,.98,8,0,0,M.beaconLamp);
    add(x,y,g+.55,.9,.9,.8,tone,0,.3,8,0,0,M.beaconLamp);
    add(x,y,g+.55,3,3,2.4,tone,0,.07,8,0,0,M.beaconLamp);
    obstacle(x,y,.8,g+1,z);
    mirrorLamp(x,y,g+.55,tone,.2);
    mirror(x,y,z+h*.45,.5,.5,h*.42,mix(tone,white,.3),.7);
  }
  // Bollards and rings along the quay, the mole and the pier; ladders here and there.
  const beside=(s,list)=>list.some(v=>Math.abs(s-v)<2.4);
  const busy=[slip.s-2,slip.s,slip.s+2,...jetties.map(j=>j.s)];
  for(let s=5,k=0;s<facePath.len-2;s+=9.5,k++){
    if(due())yield;
    if(beside(s,busy))continue;
    const p=quayPoint(s,.78);bollard(p.x,p.y,Q,k%2===0);
  }
  for(let s=3.5;s<facePath.len-2;s+=6.4){
    if(due())yield;
    if(beside(s,busy))continue;
    const p=quayPoint(s);ring(p.x,p.y,1.2,p.nx,p.ny);
  }
  for(let s=moleWall.from+7,k=0;s<moleWall.to-2;s+=11.5,k++){
    if(due())yield;
    const p=molePath.at(s),o=mole.half-.8;bollard(p.x-p.nx*o,p.y-p.ny*o,moleHeight(s),k%3===1);
  }
  for(let s=moleWall.from+4;s<moleWall.to;s+=7.3){
    if(due())yield;
    const p=molePath.at(s);ring(p.x-p.nx*mole.half,p.y-p.ny*mole.half,1.35,-p.nx,-p.ny);
  }
  for(let s=27;s<pierPath.len-6;s+=8){if(due())yield;const p=pierPath.at(s);bollard(p.x+p.nx*(pier.half-.7),p.y+p.ny*(pier.half-.7),Q)}
  for(const a of [150,185,222]){if(due())yield;bollard(lighthouseAt.x+(mole.head-.8)*Math.cos(a*Math.PI/180),lighthouseAt.y+(mole.head-.8)*Math.sin(a*Math.PI/180),moleLevel);}
  for(const s of [52,113,140]){if(due())yield;const p=quayPoint(s);ladder(p.x,p.y,p.nx,p.ny,Q)}
  for(const s of [58,102,141,181]){if(due())yield;const p=molePath.at(s);ladder(p.x-p.nx*mole.half,p.y-p.ny*mole.half,-p.nx,-p.ny,moleHeight(s))}
  {const a=200*Math.PI/180;ladder(lighthouseAt.x+mole.head*Math.cos(a),lighthouseAt.y+mole.head*Math.sin(a),Math.cos(a),Math.sin(a),moleLevel)}
  // Lamps: along the mole by the parapet, round the head, on the quay and on the pier.
  // Three of them carry a gull (below): two on the ladder bar, one on the cap of a lantern that has lost its finial.
  // (The first lamps each took six numbers from the harbour's stream, the lower one on the pier five.)
  const perches=harbourLamps.map((l,k)=>apart(()=>lampPost(l,{finial:k!==5}),k===harbourLamps.length-1?5:6));
  // Red on the mole's head, green on the pier's: port and starboard for a boat coming in.
  yield;
  {
    const a=140*Math.PI/180,r=mole.head-1.7;
    entranceLight(lighthouseAt.x+r*Math.cos(a),lighthouseAt.y+r*Math.sin(a),moleLevel,rgb('b3261d'));
    const b=-48*Math.PI/180;
    entranceLight(pierHead.x+2.5*Math.cos(b),pierHead.y+2.5*Math.sin(b),Q,rgb('1f8a48'));
  }
  tally('ironAndLamps',furniture);

  // ---- Jetties ----
  yield;
  {
    const from=land.count;
    // A round timber pile: plain, its top cut level under an iron band, weed and
    // barnacles at the water.
    function pile(x,y,top,r=.13){
      for(const [z0,z1,tone] of [[.02,.45,mix(wetTimber,weed,.55)],[.45,.75,mix(wetTimber,weedBrown,.35)],[.75,1.25,oldTimber],[1.25,top,shade(timber,.92)]]){
        for(let k=0;k<7;k++){
          const a=TAU*k/7,ca=Math.cos(a),sa=Math.sin(a);
          panel(x+r*.94*ca,y+r*.94*sa,(z0+z1)/2,ca,sa,r*Math.tan(Math.PI/7)+.006,(z1-z0)/2+.008,shade(tone,lit(ca,sa)*rand(.88,1.08)),.9);
        }
      }
      for(let k=0;k<7;k++){
        const a=TAU*k/7,ca=Math.cos(a),sa=Math.sin(a);
        panel(x+(r+.006)*ca,y+(r+.006)*sa,top-.09,ca,sa,r*.5,.03,shade(iron,lit(ca,sa)*1.2),.9);
        if(k%2)panel(x+(r+.008)*ca,y+(r+.008)*sa,.78+rand(-.05,.05),ca,sa,rand(.02,.045),.025,shade(barnacle,rand(.85,1.05)),.2,12,.9);
      }
      disc(x,y,top,r*.98,shade(rgb('b3a58c'),rand(.9,1.05)));
      disc(x,y,top+.003,r*.4,shade(oldTimber,1.1),12,.6);
      add(x,y,top*.5,r*.7,r*.7,top*.46,shade(oldTimber,.9),0,.995,8);
      obstacle(x,y,.14,top);
      mirror(x,y,.9,.14,.14,.8,oldTimber,.6);
    }
    for(const j of jetties){if(due())yield;
      const o=quayPoint(j.s),at=(u,v,z)=>[o.x+o.nx*u+o.tx*v,o.y+o.ny*u+o.ty*v,z];
      const across=Math.atan2(o.ty,o.tx),out=Math.atan2(o.ny,o.nx);
      // The deck from afar, then every plank.
      for(let u=.25;u<j.len;u+=.45){if(due())yield;for(let v=-j.half+.22;v<j.half;v+=.45){
        const [x,y]=at(u,v);
        add(x,y,Q-.06,.34,.34,.004,shade(timber,rand(.82,1.02)),out,.99,8,0,0,M.masonryBed+.5);
      }}
      for(let u=.6;u<j.len;u+=1.1){if(due())yield;const [x,y]=at(u,0);flag(x,y,Q-.14,across,j.half-.05,.57,jointTone,sealMark)}
      for(let u=.09;u<j.len;u+=.19){if(due())yield;
        const worn=noise(u*.7+j.s,3)*.25,c=shade(mix(timber,rgb('a39680'),.35+worn),rand(.8,1.08));
        const [x,y]=at(u,rand(-.03,.03));
        flag(x,y,Q+rand(-.006,.006),across,j.half-rand(0,.05),.082,c,.9);
      }
      for(const side of [-1,1]){if(due())yield;
        bar(at(0,side*(j.half-.06),Q-.13),at(j.len,side*(j.half-.06),Q-.13),.07,oldTimber,{step:.6,thick:.1});
        bar(at(.2,side*(j.half-.03),Q+.05),at(j.len-.1,side*(j.half-.03),Q+.05),.05,shade(timber,.8),{step:.6,layer:12});
      }
      // Piles in pairs, braced under the deck.
      for(let u=1.6;u<j.len+.5;u+=3.3){if(due())yield;
        const end=Math.min(u,j.len-.15);
        for(const side of [-1,1]){const [x,y]=at(end,side*(j.half+.16));pile(x,y,Q+.42)}
        stroke(at(end,-j.half,.35),at(end,j.half,Q-.2),.045,oldTimber,{layer:12});
        stroke(at(end,j.half,.35),at(end,-j.half,Q-.2),.045,oldTimber,{layer:12});
        mirror(...at(end,0,Q-.1),.3,j.half,.12,shade(timber,.7),.6);
      }
      // Cleats, and old tyres hung over the side as fenders.
      for(let u=4;u<j.len;u+=5.5){if(due())yield;for(const side of [-1,1]){
        const [x,y]=at(u,side*(j.half-.2));
        add(x,y,Q+.07,.05,.14,.035,iron,out,.97,12);
        if(Math.round(u)%2)for(let k=0;k<8;k++){
          const a=TAU*k/8,[tx,ty]=at(u+2+.26*Math.cos(a),side*(j.half+.07));
          add(tx,ty,Q-.55+.26*Math.sin(a),.07,.06,.07,shade(rgb('1c1c1d'),rand(.9,1.3)),out,.97,12);
        }
      }}
      ladder(...at(j.len,0,0).slice(0,2),o.nx,o.ny,Q);
    }
    tally('jetties',from);
  }

  const kit={land,route,forest,obstacle,ground,count,rand,pick,add,stroke,bar,post,plate,flag,panel,disc,block,blockLine,mirror,mirrorLamp,glow,lit,noise,mix,lerp,wallLantern,
    wear,face,dry,paved,bollard,tones:{granite,copingTone,ashlar,concrete,jointTone,weed,weedBrown,barnacle,rust,rusty,iron,timber,oldTimber,wetTimber,hemp,sand,salt},sealMark};
  {const from=land.count;addBoats(kit);tally('boatsAndBuoys',from)}
  // What floats is in the way of whatever else floats (harbourHazards): the hulls and the
  // buoys are obstacles too. (The piles are, from the jetties.)
  for(const h of harbourHazards){
    if(due())yield;
    if(h.kind==='hull')blockLine(h.x0,h.y0,h.x1,h.y1,h.r-.1,Math.max(.5,h.r),h.top,h.bottom);
    else if(h.kind==='buoy')obstacle(h.x0,h.y0,h.r,h.top,h.bottom);
  }
  // Gulls sit on the parapet, on lamps and on the jetties' piles, most of them head to the wind.
  yield;
  {
    const from=land.count,white=rgb('e9e7e0'),grey=rgb('9aa3ab');
    const gull=(x,y,z,a)=>{
      const c=Math.cos(a),s=Math.sin(a),at=(u,w)=>[x+c*u,y+s*u,z+w];
      for(const e of [-1,1])stroke([x-s*e*.025,y+c*e*.025,z],[x-s*e*.025,y+c*e*.025,z+.09],.007,rgb('d9a441'),{layer:12});
      add(...at(0,.15),.15,.07,.075,white,a,.995,12);
      add(...at(-.05,.185),.13,.066,.04,shade(grey,rand(.92,1.06)),a,.995,12);
      add(...at(-.2,.16),.07,.03,.02,rgb('2b2e30'),a,.995,12);
      add(...at(.13,.25),.045,.04,.045,white,a,.995,12);
      stroke(at(.165,.25),at(.225,.235),.011,rgb('e0b030'),{layer:12});
      add(...at(.15,.262),.008,.008,.008,rgb('1c1c1c'),a,.995,12);
    };
    const wind=3.55;
    for(const s of [51,54.2,96.5,131,133.4,172.5]){if(due())yield;
      const p=molePath.at(s),o=mole.half+mole.parapet/2;
      gull(p.x+p.nx*o,p.y+p.ny*o,moleHeight(s)+mole.wall+.1,wind+rand(-.5,.5));
    }
    // On a ladder bar a gull sits across it, facing the way that is nearer to the wind.
    for(const [k,where] of [[2,'bar'],[5,'top'],[10,'bar']]){if(due())yield;
      const [gx,gy,gz,across]=perches[k][where],turn=rand(-.4,.4);
      gull(gx,gy,gz,across==null?wind+turn:across+(Math.cos(wind-across)<0?Math.PI:0)+.5*turn);
    }
    for(const [k,u,side] of [[0,24.85,1],[0,18.1,-1],[1,24.85,-1],[1,11.5,1]]){if(due())yield;
      const j=jetties[k],p=quayPoint(j.s),o=side*(j.half+.16);
      gull(p.x+p.nx*u+p.tx*o,p.y+p.ny*u+p.ty*o,Q+.42,wind+rand(-.5,.5));
    }
    tally('gulls',from);
  }
  {const from=land.count;furnishQuay(kit);tally('quayThings',from)}

  count.total=land.count-first;
  let near=0;
  for(let i=first;i<land.count;i++){if(due())yield;if(land.data[15*i+11]===12)near++;}
  count.nearOnly=near;count.always=count.total-near;
  route.harbourCount=count;
  return count;
}
