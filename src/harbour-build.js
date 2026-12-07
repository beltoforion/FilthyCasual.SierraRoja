// Puerto del Faro, laid as splats (the plan is in harbour.js). Everything is
// built once: paving and masonry, the rock armour with its surf, the lighthouse
// on the head of the mole, jetties, boats and buoys, and what lies about on a
// fishing quay. Three levels of detail, as at the castle: the mortar beds, the
// timber, the hulls and the cores of the rocks are the harbour from afar (layer
// 8); every stone, facet, ring and rope is near detail (layer 12, sent only
// within 150 m).
//
// Nothing solid is built below the water: the sea is ground, and the ground lets
// what lies a metre or two behind it show through. Walls, rocks and piles end at
// the waterline.
import {TAU,clamp,random,rgb,shade} from './cloud.js';
import {shoreline,smooth} from './regions.js';
import {M} from './materials.js';
import {stoneEdge} from './castle.js';
import {rockBody,facetRock,rockCore,faceLight} from './rock-facets.js';
import {addLighthouse} from './lighthouse.js';
import {quayLevel as Q,moleLevel,mole,pier,facePath,molePath,pierPath,lighthouseAt,pierHead,moleHeight,moleWall,slip,slipHeight,
  jetties,deckAt,partAt,basinInside,quayPoint,harbourSpan,apronInland,harbourBoats,harbourBuoys,harbourCode,harbourKinds,harbourLamps,harbourHut} from './harbour.js';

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

// Granite setts and slabs, grey to buff; the coping stones are paler.
const setts=['9b968c','958f85','a19c91','908b81','9a9383','a49f94','938e82','9f9889'].map(rgb);
const slabs=['aea89a','a8a193','b3ad9f','a39c8e','aca494'].map(rgb);
const copingTone=rgb('c0b9a8'),blocks=['a9a294','9e978a','b2ab9c','948e82','a39b89','b5ad9b'].map(rgb);
const average=list=>list.reduce((a,c)=>a.map((v,i)=>v+c[i]/list.length),[0,0,0]);
const weed=rgb('3b472b'),weedBrown=rgb('4a4630'),barnacle=rgb('a9a696'),rust=rgb('8a4f2a'),grimeTone=rgb('5f5a4e'),salt=rgb('d6d2c6');
const iron=rgb('2e3031'),rusty=rgb('6d4630'),timber=rgb('7b6248'),oldTimber=rgb('5d4a38'),wetTimber=rgb('3a3128');
const hemp=rgb('b89a62'),foam=rgb('e4f0ec'),water=rgb('2b5560');
const armourTones=['77726a','827c71','6b665f','8c867a','625f59','7d7568'].map(rgb);
// Light a face gets by its direction, around 1 (the sun stands in the south-east).
const lit=(nx,ny,nz=0)=>faceLight([nx,ny,nz])/.83;
// The steep ground slope that stands a flat rectangle's thin axis upright (see flag).
const G=300;

export function addHarbour(land,route,{forest,obstacle,elevation}){
  const rand=random(90417),first=land.count;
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
  // A flat, level rectangle with sharp edges (a masonryStone lying down): half length hl
  // along the direction `along`, half width hw across it.
  function flag(x,y,z,along,hl,hw,c,corners=.6,layer=12,op=.97){
    const phi=along+Math.PI/2;
    add(x,y,z,.02,Math.max(.02,hl)/stoneEdge,Math.max(.02,hw)/stoneEdge,c,phi,op,layer,G*Math.cos(phi),G*Math.sin(phi),M.masonryStone+corners);
  }
  // An upright rectangle with sharp edges facing (nx,ny): half width hw, half height hh.
  function panel(x,y,z,nx,ny,hw,hh,c,corners=.85,layer=12,op=.97){
    add(x,y,z,.02,Math.max(.02,hw)/stoneEdge,Math.max(.02,hh)/stoneEdge,c,Math.atan2(ny,nx),op,layer,0,0,M.masonryStone+corners);
  }
  const blockLine=(x0,y0,x1,y1,r,step=1)=>{
    const n=Math.max(1,Math.ceil(Math.hypot(x1-x0,y1-y0)/step));
    for(let i=0;i<=n;i++)obstacle(x0+(x1-x0)*i/n,y0+(y1-y0)*i/n,r);
  };
  // A piece of what stands by the water, for its mirror image in the basin (harbour.js):
  // the splat rests at the piece's place and height, and the shader lays it on the water.
  function mirror(x,y,h,sx,sy,sz,c,op=.62,lamp=false){
    add(x,y,h,sx,sy,sz,lamp?c:shade(mix(c,water,.3),.82),0,op,8,0,0,M.harbour+harbourCode(harbourKinds.mirror,lamp?16:0));
  }
  const count={};
  const tally=(name,from)=>{count[name]=(count[name]??0)+land.count-from};

  // ---- Clear what grew or stood here before ----
  {
    const ground=(x,y)=>harbourSpan(x,y)<0&&shoreline(y)-x<apronInland-.6&&x>636;
    const keepWhere=(list,ok)=>{let n=0;for(const it of list)if(ok(it))list[n++]=it;list.length=n};
    keepWhere(forest.trees,t=>!ground(t.x,t.y));
    if(forest.understory)keepWhere(forest.understory,t=>!ground(t.x,t.y));
    for(const list of route.obstacles.values())keepWhere(list,o=>!ground(o.x,o.y));
    const d=land.data;let n=0;
    for(let i=0;i<land.count;i++){
      const k=15*i,x=d[k],y=d[k+1],layer=d[k+11],m=Math.floor(d[k+14]);
      let gone=false;
      if(x>636&&x<800&&y>-70&&y<130){
        // Plants, shadows and loose things on the quay's ground; the swash and its foam lace
        // where the beach lies under the quay; foam patches on the basin.
        if(layer>=7&&ground(x,y))gone=true;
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
  // Weathering of a paving stone: mottled, darker where water stands, with oil and rust here and there.
  function paveShade(c,x,y,edge=9){
    let tone=.92+.11*noise(x*.09,y*.09)+.05*noise(x*.6+5,y*.6);
    tone*=1-.07*smooth((noise(x*.27+40,y*.27)-.6)/.25);
    tone*=1-.1*(1-smooth(edge/2.2));
    c=shade(c,tone);
    if(noise(x*.9+71,y*.9)>.86)c=mix(c,rust,.12);
    return c;
  }
  // Weathering of a wall stone standing in or by the sea, z metres above the water:
  // weed below the tide mark, a wet band, barnacles along the mark, and above it
  // dry stone with streaks of grime and rust.
  function marine(c,x,y,z){
    const n=noise(x*.9,y*.9,z*1.3),m=noise(x*.23+9,y*.23,z*.4);
    c=shade(c,.86+.22*m);
    const line=.62+.14*noise(x*.4+3,y*.4,1);
    if(z<line-.22)return mix(shade(c,.46),n>.5?weed:weedBrown,.45+.4*n);
    if(z<line)return mix(shade(c,.55),weedBrown,.25*n);
    if(z<line+.24)return mix(shade(c,.86),barnacle,.25+.5*n);
    const streak=smooth((noise(x*3.1,y*3.1,z*.06+5)-.56)/.16);
    c=mix(c,grimeTone,.4*streak);
    if(noise(x*1.3+17,y*1.3,z*1.3)>.8)c=mix(c,salt,.22);
    return c;
  }
  // The mortar bed behind upright stones (masonryBed): the wall from afar.
  function bed(x,y,nx,ny,z,c,hs=.42,hz=.3){
    add(x-nx*.01,y-ny*.01,z,.03,hs*1.5,hz*1.4,c,Math.atan2(ny,nx),.99,8,0,0,M.masonryBed);
  }
  // Coursed blocks on an upright face. at(s) gives [x, y, nx, ny] (the outward
  // normal) at station s of 0..len; bottom(s) and top(s) bound the face; skip(s)
  // leaves gaps. Each block is one sharp-edged flat splat, sized so that
  // neighbours meet at their joints; the bed behind them shows only in the joints.
  function face({at,len,bottom,top,skip=null,hole=null,course=.44,long=[.6,1.02],palette=blocks,tint=marine,light=1,jut=0,rough=.18,vary=.065}){
    let lo=Infinity,hi=-Infinity;
    for(let s=0;s<=len+.01;s+=Math.min(1,len/2)){lo=Math.min(lo,bottom(s));hi=Math.max(hi,top(s))}
    for(let k=Math.floor(lo/course);k*course<hi;k++){
      const zl=k*course,zh=zl+course;
      let s=-rand(0,long[0]);
      while(s<len){
        const L=rand(long[0],long[1]);
        let s0=Math.max(0,s),s1=Math.min(len,s+L);s+=L;
        if(hole){
          // A stone ends at the jamb of an opening (a door, a window).
          const zc=zl+course/2;
          while(s1-s0>.1&&hole(s0+.03,zc))s0+=.05;
          while(s1-s0>.1&&hole(s1-.03,zc))s1-=.05;
          if(hole((s0+s1)/2,zc))continue;
        }
        if(s1-s0<.12)continue;
        const sm=(s0+s1)/2;
        if(skip?.(sm))continue;
        const z0=Math.max(zl,bottom(sm)),z1=Math.min(zh,top(sm));
        if(z1-z0<.06)continue;
        const [x,y,nx,ny]=at(sm),zm=(z0+z1)/2,t=rand(-rough,rough);
        const c=shade(tint(shade(pick(palette),rand(1-vary,1+vary)),x,y,zm),light*lit(nx-ny*t,ny+nx*t));
        const out=jut+.012+rand(-.006,.008);
        add(x+nx*out,y+ny*out,zm,.02,((s1-s0)/2-.012)/stoneEdge,((z1-z0)/2-.012)/stoneEdge,c,Math.atan2(ny,nx),.97,12,0,0,M.masonryStone+rand(.45,.8));
      }
    }
    const ns=Math.max(1,Math.round(len/(hole?.3:.8))),hs=len/ns/2,tone=average(palette);
    for(let i=0;i<ns;i++){
      const s=(i+.5)*len/ns;
      if(skip?.(s))continue;
      const b=bottom(s),t=top(s);
      if(t-b<.05)continue;
      const nz=Math.max(1,Math.round((t-b)/(hole?.3:.6))),hz=(t-b)/nz/2,[x,y,nx,ny]=at(s);
      for(let r=0;r<nz;r++){
        const z=b+(2*r+1)*hz;
        if(hole&&(hole(s,z)||hole(s-hs,z)||hole(s+hs,z)||hole(s,z-hz)||hole(s,z+hz)))continue;
        bed(x+nx*jut,y+ny*jut,nx,ny,z,shade(tint(shade(tone,rand(.95,1.05)),x,y,z),light*lit(nx,ny)),hs,hz);
      }
    }
  }
  // Faces along a path at an offset to its right (side 1: looking right, -1: left), and round a circle.
  const pathFace=(path,off,side,s0=0)=>s=>{const p=path.at(s0+s);return [p.x+p.nx*off,p.y+p.ny*off,side*p.nx,side*p.ny]};
  const arcFace=(c,r,a0,turn=1,out=1)=>s=>{const a=a0+turn*s/r;return [c.x+r*Math.cos(a),c.y+r*Math.sin(a),out*Math.cos(a),out*Math.sin(a)]};
  const ground=(x,y)=>elevation(x,y);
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

  // ---- Paving ----
  {
    const from=land.count,bedTone=average(setts),slabTone=average(slabs);
    // The beds: one lattice under all the stone, level with each deck.
    // A bed lies wholly on its deck: where a full one would reach over an edge
    // (and show as a pale disc beyond the stones), small ones fill up to the edge.
    const within=(x,y,r,z)=>{
      for(let k=0;k<8;k++){
        const qx=x+r*Math.cos(k*TAU/8),qy=y+r*Math.sin(k*TAU/8),part=partAt(qx,qy);
        if(!part||part==='jetty'||Math.abs(deckAt(qx,qy)-z)>.25)return false;
      }
      return true;
    };
    const layBed=(px,py,size)=>{
      const part=partAt(px,py);
      if(!part||part==='jetty')return;
      let z=deckAt(px,py);
      if(z<-.2)return;
      if(part==='apron'||part==='mole')z=Math.max(z,ground(px,py)+.04);
      const tone=part==='apron'||part==='slip'?bedTone:slabTone;
      add(px,py,z-.012,size,size,.03,paveShade(shade(tone,rand(.95,1.05)),px,py),rand(0,TAU),.99,8,0,0,M.masonryBed);
    };
    for(let x=638;x<784;x+=.6)for(let y=-60;y<118;y+=.6){
      const px=x+rand(-.12,.12),py=y+rand(-.12,.12),part=partAt(px,py);
      if(part&&part!=='jetty'&&within(px,py,.5,deckAt(px,py))){layBed(px,py,.52);continue}
      // The rim: a finer lattice of small beds that stop short of the edge.
      for(let i=0;i<3;i++)for(let j=0;j<3;j++){
        const qx=x+(i-1)*.2,qy=y+(j-1)*.2,q=partAt(qx,qy);
        if(q&&q!=='jetty'&&within(qx,qy,.16,deckAt(qx,qy)))layBed(qx,qy,.2);
      }
    }
    tally('pavingBeds',from);
    const stones=land.count;
    // The quay: setts in rows along the face, behind a row of long coping stones.
    facePath.seg.forEach((g,i)=>{
      const last=i===facePath.seg.length-1,along=Math.atan2(g.ty,g.tx),row=.38;
      for(let b=.72;b<31;b+=row){
        let s=(i===0?-18:0)-rand(0,.5);
        const end=g.l+(last?16:0);
        while(s<end){
          const L=rand(.42,.74),sm=s+L/2;s+=L;
          const x=g.x+g.tx*sm-g.ty*(b+row/2),y=g.y+g.ty*sm+g.tx*(b+row/2);
          if(partAt(x,y)!=='apron')continue;
          const loc=facePath.locate(x,y);
          if(Math.abs(loc.s-(g.s+clamp(sm,0,g.l)))>.4)continue;
          const z=Math.max(Q,ground(x,y)+.05);
          flag(x,y,z,along,L/2-.012,row/2-.012,paveShade(shade(pick(setts),rand(.96,1.04)),x,y,b),rand(.35,.6));
        }
      }
    });
    for(let s=0;s<facePath.len;){
      const L=Math.min(rand(.72,1.02),facePath.len-s),p=quayPoint(s+L/2,.36);s+=L;
      if(Math.abs(s-L/2-slip.s)<slip.half+.1)continue;
      flag(p.x,p.y,Q+.004,Math.atan2(p.ty,p.tx),L/2-.012,.35,paveShade(shade(copingTone,rand(.93,1.05)),p.x,p.y,.4),.8);
    }
    // The mole and the pier: slabs in rows across, a coping along the open edge.
    for(const [path,half,from0,to0,height,name] of [[molePath,mole.half,moleWall.from,moleWall.to,moleHeight,'mole'],[pierPath,pier.half,23.6,pierPath.len-pierRight.s,()=>Q,'pier']]){
      const row=.62,side=name==='mole'?-1:1;
      for(let s=0;s<path.len;s+=row){
        const p=path.at(s+row/2),across=Math.atan2(p.ny,p.nx),edge=s>=from0&&s<=to0;
        let o=-half+(edge&&side<0?.64:0)-rand(0,.4);
        const end=half-(edge&&side>0?.64:0);
        while(o<end){
          const L=rand(.7,1.15),o0=Math.max(o,-half+(edge&&side<0?.64:0)),o1=Math.min(o+L,end);o+=L;
          if(o1-o0<.15)continue;
          const om=(o0+o1)/2,x=p.x+p.nx*om,y=p.y+p.ny*om;
          if(partAt(x,y)!==name)continue;
          const z=name==='mole'?Math.max(height(s),ground(x,y)+.05):Q;
          // The middle of the carriageway is worn a little smoother and paler.
          const worn=1+.05*Math.exp(-((om/1.6)**2));
          flag(x,y,z,across,(o1-o0)/2-.012,row/2-.012,paveShade(shade(pick(slabs),worn*rand(.96,1.04)),x,y,half-Math.abs(om)),rand(.6,.85));
        }
      }
      for(let s=from0;s<to0;){
        const L=Math.min(rand(.72,1.02),to0-s),p=path.at(s+L/2),o=side*(half-.32);s+=L;
        flag(p.x+p.nx*o,p.y+p.ny*o,height(s)+.004,Math.atan2(p.ty,p.tx),L/2-.012,.31,paveShade(shade(copingTone,rand(.93,1.05)),p.x,p.y,.4),.8);
      }
    }
    // The heads: rings round the lighthouse and round the pier's light.
    for(const [c,R,z,inner,arc] of [[lighthouseAt,mole.head,moleLevel,3.02,inParapetArc],[pierHead,pier.head,Q,.0,inPierArc]]){
      const ring=.6;
      for(let r=inner;r<R-.02;r+=ring){
        const rm=Math.min(r+ring/2,R-.3),n=Math.max(5,Math.round(TAU*rm/rand(.85,1.05))),a0=rand(0,TAU),coping=r+ring>=R-.05;
        for(let k=0;k<n;k++){
          const a=a0+TAU*k/n,x=c.x+rm*Math.cos(a),y=c.y+rm*Math.sin(a);
          if(rm>R-(c===lighthouseAt?mole.parapet:pier.parapet)-.3&&arc(a))continue;
          if(c===pierHead&&partAt(x,y)!=='pierHead')continue;
          const tone=coping?copingTone:pick(slabs);
          flag(x,y,z+(coping?.004:0),a+Math.PI/2,Math.PI*rm/n-.012,Math.min(ring,R-r)/2-.012,paveShade(shade(tone,rand(.96,1.04)),x,y,R-rm),coping?.8:rand(.55,.8));
        }
      }
    }
    // The slipway: ribbed rows across the ramp, green and slippery towards the water.
    {
      const centre=quayPoint(slip.s),along=Math.atan2(centre.ty,centre.tx),row=.36;
      for(let off=-slip.back;off<slip.out;off+=row){
        const z=slipHeight(off+row/2);
        if(z<-.2)break;
        let u=-slip.half-rand(0,.4);
        while(u<slip.half){
          const L=rand(.5,.9),u0=Math.max(u,-slip.half),u1=Math.min(u+L,slip.half);u+=L;
          if(u1-u0<.1)continue;
          const um=(u0+u1)/2,x=centre.x+centre.tx*um+centre.nx*(off+row/2),y=centre.y+centre.ty*um+centre.ny*(off+row/2);
          let c=paveShade(shade(pick(setts),rand(.86,1)),x,y);
          c=mix(c,weed,.7*(1-smooth((z-.1)/.75))*(.6+.4*noise(x*1.3,y*1.3)));
          if(z<.45)c=shade(c,.75);
          flag(x,y,z+.02*((Math.round(off/row)%2)?1:0),along,(u1-u0)/2-.012,row/2-.012,c,rand(.4,.7));
        }
      }
      // Its two cheeks, cut into the quay.
      for(const side of [-1,1]){
        const a=quayPoint(slip.s+side*slip.half),nx=-side*a.tx,ny=-side*a.ty;
        face({at:s=>[a.x-a.nx*(slip.back-s),a.y-a.ny*(slip.back-s),nx,ny],len:slip.back,bottom:s=>slipHeight(-(slip.back-s)),top:()=>Q});
      }
    }
    tally('pavingStones',stones);
  }

  // ---- Walls ----
  {
    const from=land.count;
    // The quay face, open at the slipway.
    face({at:pathFace(facePath,0,1),len:facePath.len,bottom:()=>0,top:()=>Q,skip:s=>Math.abs(s-slip.s)<slip.half});
    // The mole towards the basin, and towards the sea with the parapet on top of it.
    face({at:pathFace(molePath,-mole.half,-1,moleWall.from),len:moleWall.to-moleWall.from,bottom:()=>0,top:s=>moleHeight(moleWall.from+s)});
    const seaLen=molePath.len-headOut.s-parapetFrom;
    const seaFoot=s=>{const p=molePath.at(parapetFrom+s);return Math.max(.1,ground(p.x+p.nx*outer,p.y+p.ny*outer)-.05)};
    face({at:pathFace(molePath,outer,1,parapetFrom),len:seaLen,bottom:seaFoot,top:s=>moleHeight(parapetFrom+s)+mole.wall,long:[.7,1.04]});
    const innerLen=molePath.len-headIn.s-parapetFrom;
    face({at:pathFace(molePath,mole.half,-1,parapetFrom),len:innerLen,bottom:s=>moleHeight(parapetFrom+s),top:s=>moleHeight(parapetFrom+s)+mole.wall,tint:(c,x,y,z)=>marine(c,x,y,z+2)});
    {
      const p=molePath.at(parapetFrom);
      face({at:s=>[p.x+p.nx*(mole.half+s),p.y+p.ny*(mole.half+s),-p.tx,-p.ty],len:mole.parapet,bottom:()=>Q,top:()=>Q+mole.wall});
    }
    // The head: its wall all round but where the mole comes in, higher under the parapet.
    const round=((headLeft.a-headOut.a)%TAU+TAU)%TAU;
    face({at:arcFace(lighthouseAt,mole.head,headOut.a),len:round*mole.head,bottom:()=>0,
      top:s=>moleLevel+(s/mole.head<parapetArc?mole.wall:0),long:[.7,1.04]});
    const ri=mole.head-mole.parapet,innerArc=110*Math.PI/180-headIn.a;
    face({at:arcFace(lighthouseAt,ri,headIn.a,1,-1),len:innerArc*ri,bottom:()=>moleLevel,top:()=>moleLevel+mole.wall,tint:(c,x,y,z)=>marine(c,x,y,z+2)});
    {
      const a=headOut.a+parapetArc,ca=Math.cos(a),sa=Math.sin(a);
      face({at:s=>[lighthouseAt.x+(ri+s)*ca,lighthouseAt.y+(ri+s)*sa,-sa,ca],len:mole.parapet,bottom:()=>moleLevel,top:()=>moleLevel+mole.wall});
    }
    // The pier: its north face with the parapet, its south face on the basin, and its head.
    const pFrom=3,pSea=pierPath.len-pierOut.s-pFrom;
    face({at:pathFace(pierPath,-pOuter,-1,pFrom),len:pSea,bottom:s=>{const p=pierPath.at(pFrom+s);return Math.max(.1,ground(p.x-p.nx*pOuter,p.y-p.ny*pOuter)-.05)},top:()=>Q+pier.wall});
    face({at:pathFace(pierPath,-pier.half,1,pFrom),len:pierPath.len-pFrom-Math.sqrt((pier.head-pier.parapet)**2-pier.half**2),bottom:()=>Q,top:()=>Q+pier.wall,tint:(c,x,y,z)=>marine(c,x,y,z+2)});
    face({at:pathFace(pierPath,pier.half,1,23.6),len:pierPath.len-pierRight.s-23.6,bottom:()=>0,top:()=>Q});
    const pRound=((pierOut.a-pierRight.a)%TAU+TAU)%TAU;
    face({at:arcFace(pierHead,pier.head,pierOut.a,-1),len:pRound*pier.head,bottom:()=>0,top:s=>Q+(s/pier.head<pierArc?pier.wall:0)});
    {
      const rp=pier.head-pier.parapet,a0=onCircle(pierHead,pierEnd,rp,-pier.half).a;
      const span=((a0-(pierOut.a-pierArc))%TAU+TAU)%TAU;
      face({at:arcFace(pierHead,rp,a0,-1,-1),len:Math.max(.5,span*rp),bottom:()=>Q,top:()=>Q+pier.wall,tint:(c,x,y,z)=>marine(c,x,y,z+2)});
      const p=pierPath.at(pFrom);
      face({at:s=>[p.x-p.nx*(pier.half+s),p.y-p.ny*(pier.half+s),-p.tx,-p.ty],len:pier.parapet,bottom:()=>Q,top:()=>Q+pier.wall});
    }
    // The copings on the parapets, with their own beds.
    const cope=(x,y,z,along,hl,hw)=>{
      flag(x,y,z+.012,along,hl-.012,hw,paveShade(shade(copingTone,rand(.92,1.05)),x,y),.8);
      add(x,y,z,hl*1.25,hw*.95,.03,shade(copingTone,rand(.9,1)),along,.99,8,0,0,M.masonryBed);
    };
    for(let s=parapetFrom;s<molePath.len-headOut.s;){
      const L=Math.min(rand(.72,1),molePath.len-headOut.s-s+.2),p=molePath.at(s+L/2),o=mole.half+mole.parapet/2;s+=L;
      cope(p.x+p.nx*o,p.y+p.ny*o,moleHeight(s)+mole.wall,Math.atan2(p.ty,p.tx),L/2,mole.parapet/2+.03);
    }
    {
      const r=mole.head-mole.parapet/2,n=Math.round(parapetArc*r/.88);
      for(let k=0;k<n;k++){
        const a=headOut.a+parapetArc*(k+.5)/n;
        cope(lighthouseAt.x+r*Math.cos(a),lighthouseAt.y+r*Math.sin(a),moleLevel+mole.wall,a+Math.PI/2,parapetArc*r/n/2,mole.parapet/2+.03);
      }
    }
    for(let s=pFrom;s<pierPath.len-pierOut.s;){
      const L=Math.min(rand(.72,1),pierPath.len-pierOut.s-s+.2),p=pierPath.at(s+L/2),o=-(pier.half+pier.parapet/2);s+=L;
      cope(p.x+p.nx*o,p.y+p.ny*o,Q+pier.wall,Math.atan2(p.ty,p.tx),L/2,pier.parapet/2+.03);
    }
    {
      const r=pier.head-pier.parapet/2,n=Math.round(pierArc*r/.88);
      for(let k=0;k<n;k++){
        const a=pierOut.a-pierArc*(k+.5)/n;
        cope(pierHead.x+r*Math.cos(a),pierHead.y+r*Math.sin(a),Q+pier.wall,a+Math.PI/2,pierArc*r/n/2,pier.parapet/2+.03);
      }
    }
    // The parapets stop a car, and so does the wall where the quay stands above the beach.
    for(let s=parapetFrom;s<molePath.len-headOut.s;s+=.7){const p=molePath.at(s),o=mole.half+mole.parapet/2;obstacle(p.x+p.nx*o,p.y+p.ny*o,.42)}
    for(let a=0;a<parapetArc;a+=.7/mole.head){const r=mole.head-mole.parapet/2;obstacle(lighthouseAt.x+r*Math.cos(headOut.a+a),lighthouseAt.y+r*Math.sin(headOut.a+a),.42)}
    for(let s=pFrom;s<pierPath.len-pierOut.s;s+=.6){const p=pierPath.at(s),o=pier.half+pier.parapet/2;obstacle(p.x-p.nx*o,p.y-p.ny*o,.36)}
    for(let a=0;a<pierArc;a+=.6/pier.head){const r=pier.head-pier.parapet/2;obstacle(pierHead.x+r*Math.cos(pierOut.a-a),pierHead.y+r*Math.sin(pierOut.a-a),.36)}
    // What the basin mirrors of them: the quay face, the mole's wall with the parapet behind it, the pier.
    const band=(path,off,s0,s1,top,extra=0)=>{
      for(let s=s0;s<s1;s+=1.5){
        const p=path.at(s),x=p.x+p.nx*off,y=p.y+p.ny*off,t=top(s);
        mirror(x,y,.3,.9,.9,.3,shade(weedBrown,.8),.75);
        mirror(x,y,.3+.5*(t-.3),.9,.9,.45*(t-.3),shade(average(blocks),.92*rand(.94,1.06)),.7);
        if(extra)mirror(x+p.nx*extra,y+p.ny*extra,t+.6,.9,.9,.5,shade(average(blocks),rand(.94,1.06)),.6);
      }
    };
    band(facePath,0,0,facePath.len,()=>Q);
    band(molePath,-mole.half,moleWall.from,moleWall.to,moleHeight,2*mole.half);
    band(pierPath,pier.half,24,pierPath.len-pierRight.s,()=>Q,-2*pier.half);
    for(let a=headLeft.a;a>headOut.a+parapetArc;a-=1.5/mole.head)
      mirror(lighthouseAt.x+mole.head*Math.cos(a),lighthouseAt.y+mole.head*Math.sin(a),1.2,.9,.9,1,shade(average(blocks),.9),.7);
    tally('walls',from);
  }

  // ---- Rock armour and its surf ----
  {
    const from=land.count,cores=[];
    // A line along the foot of a wall: at(s) gives the wall point, the outward direction
    // and the height the rocks reach at the wall; `reach` is how far out they lie.
    function armour(at,len,reach,rows,size,rise){
      for(let r=0;r<rows;r++)for(let s=rand(0,1);s<len;s+=size*rand(1.25,1.6)){
        const [wx,wy,nx,ny,top]=at(s),u=reach*(r+.5)/rows+rand(-.35,.35),x=wx+nx*u+rand(-.2,.2),y=wy+ny*u+rand(-.2,.2);
        const floor=Math.max(ground(x,y),-.9),crest=Math.max(top*rise*Math.pow(1-(r+.5)/rows,.8),floor+.3);
        const rz=size*rand(.75,1.25),rx=size*rand(.6,.95),ry=size*rand(.55,.9);
        const body=rockBody(rand,{x,y,z:Math.max(floor-.2,crest-rz*.8),rx,ry,rz,cuts:9,turn:rand(0,TAU),depth:[.78,.95]});
        const k0=land.count;
        facetRock(land,rand,body,{grain:.5*Math.max(.8,size/1.1),palette:armourTones,cracks:rand(0,1)<.4?1:0,bottom:-.15});
        cores.push([body,pick(armourTones)]);
        // Wet and weedy by the water; nothing is kept below it.
        const d=land.data;let n=k0;
        for(let i=k0;i<land.count;i++){
          const k=15*i,z=d[k+2];
          if(z<-.04)continue;
          d[k+11]=12;
          const wet=1-smooth((z-.25)/.7);
          if(wet>0){
            const g=noise(d[k]*1.1,d[k+1]*1.1,z*1.4);
            for(let m=0;m<3;m++)d[k+6+m]=d[k+6+m]*(1-.5*wet)*(1-.35*wet*g)+weed[m]*.35*wet*g;
          }
          if(n!==i)d.copyWithin(15*n,k,k+15);
          n++;
        }
        land.count=n;
      }
      // The dark of the gaps between them, and the rocks from afar.
      for(let s=.6;s<len;s+=1.3)for(let r=0;r<rows;r++){
        const [wx,wy,nx,ny,top]=at(s),f=(r+.5)/rows,u=reach*f,x=wx+nx*u,y=wy+ny*u;
        const z=Math.max(ground(x,y)+.1,.12+top*rise*.55*Math.pow(1-f,.8));
        add(x,y,z,.95,.95,Math.max(.2,z*.6),shade(armourTones[4],.5),rand(0,TAU),.99,8);
      }
      // Surf: surges that run up the rocks and spray where the swell hits them (harbour.js).
      for(let s=.3;s<len;s+=.55){
        const [wx,wy,nx,ny]=at(s),u=reach+.2,x=wx+nx*u,y=wy+ny*u;
        if(ground(x,y)>-.15)continue;
        const along=Math.atan2(ny,nx)+Math.PI/2;
        for(let k=0;k<2;k++)add(x+rand(-.3,.3),y+rand(-.3,.3),.1,rand(.5,.8),rand(.28,.42),.1,shade(foam,rand(.92,1.02)),along,.86,8,0,0,
          M.harbour+harbourCode(harbourKinds.surf,rand(0,15.9)));
        if(rand(0,1)<.75)for(let k=0;k<2;k++)add(x-nx*rand(.3,1.2),y-ny*rand(.3,1.2),.25,rand(.16,.3),rand(.16,.3),rand(.2,.4),shade(foam,rand(.94,1.03)),along,.8,8,0,0,
          M.harbour+harbourCode(harbourKinds.surf,16+rand(0,15.9)));
      }
    }
    const seaStart=12,seaLen=molePath.len-headOut.s-seaStart;
    armour(s=>{const p=molePath.at(seaStart+s);return [p.x+p.nx*outer,p.y+p.ny*outer,p.nx,p.ny,moleHeight(seaStart+s)]},seaLen,mole.armour,4,1.1,.9);
    const headArc=parapetArc-.12;
    armour(s=>{const a=headOut.a+s/(mole.head+3);return [lighthouseAt.x+mole.head*Math.cos(a),lighthouseAt.y+mole.head*Math.sin(a),Math.cos(a),Math.sin(a),moleLevel]},
      headArc*(mole.head+3),mole.armour,4,1.15,.9);
    const pStart=14,pLen=pierPath.len-pierOut.s-pStart;
    armour(s=>{const p=pierPath.at(pStart+s);return [p.x-p.nx*pOuter,p.y-p.ny*pOuter,-p.nx,-p.ny,Q]},pLen,pier.armour,3,.9,.85);
    armour(s=>{const a=pierOut.a-s/(pier.head+2);return [pierHead.x+pier.head*Math.cos(a),pierHead.y+pier.head*Math.sin(a),Math.cos(a),Math.sin(a),Q]},
      (pierArc-.1)*(pier.head+2),pier.armour,3,.9,.85);
    tally('armourFacets',from);
    const far=land.count;
    for(const [body,col] of cores)if(body.c[2]+body.rz*.2>0)rockCore(land,rand,body,shade(col,.92));
    tally('armourCores',far);
    // A car cannot climb the rocks from the beach.
    for(let s=seaStart;s<34;s+=1){const p=molePath.at(s);for(const u of [1.2,3.2,5.2])obstacle(p.x+p.nx*(outer+u),p.y+p.ny*(outer+u),1.1)}
    for(let s=pStart;s<26;s+=1){const p=pierPath.at(s);for(const u of [1,3])obstacle(p.x-p.nx*(pOuter+u),p.y-p.ny*(pOuter+u),1)}
  }

  // ---- The lighthouse on the head of the mole ----
  {
    const from=land.count,{x,y}=lighthouseAt;
    addLighthouse(land,x,y,moleLevel);
    route.rainShelters.push([x-2.15,y-2.15,x+2.15,y+2.15,moleLevel+23]);
    obstacle(x,y,2.45);
    // Its mirror image: the red and cream bands, the gallery and the lantern.
    const cream=rgb('e1cfad'),red=rgb('a44734');
    for(let z=.6;z<19.4;z+=1.3){
      const band=(z>4.25&&z<7.5)||(z>10.9&&z<14.25),r=2.73-1.1*Math.max(0,z-.74)/18;
      mirror(x,y,moleLevel+z,r*.8,r*.8,.75,band?red:cream,.8);
    }
    mirror(x,y,moleLevel+20.2,1.9,1.9,.5,rgb('484742'),.8);
    mirror(x,y,moleLevel+21.6,1.1,1.1,.9,rgb('a1c6c5'),.75);
    mirror(x,y,moleLevel+23.3,1,1,.6,rgb('99553d'),.8);
    mirror(x,y,moleLevel+20.67,.5,.5,.5,rgb('fff1d2'),.7,true);
    tally('lighthouse',from);
  }

  // ---- Iron and light ----
  const furniture=land.count;
  function bollard(x,y,z){
    add(x,y,z+.21,.11,.11,.2,shade(iron,rand(.9,1.1)),0,.995,8);
    add(x,y,z+.44,.17,.17,.07,shade(iron,rand(1,1.25)),0,.995,12);
    add(x,y,z+.03,.2,.2,.03,shade(rusty,rand(.8,1)),0,.97,12);
    add(x,y,z+.36,.125,.125,.03,shade(rusty,rand(.9,1.15)),0,.95,12);
    obstacle(x,y,.26);
  }
  // A ring in a wall face, with the rust it has wept down the stone.
  function ring(x,y,z,nx,ny){
    const tx=-ny,ty=nx,px=x+nx*.05,py=y+ny*.05;
    for(let k=0;k<8;k++){
      const a=TAU*k/8;
      add(px+tx*.11*Math.cos(a),py+ty*.11*Math.cos(a),z-.11+.11*Math.sin(a),.018,.035,.035,shade(rusty,rand(.7,1)),Math.atan2(ny,nx),.97,12);
    }
    add(px,py,z+.03,.03,.04,.04,iron,0,.97,12);
    panel(x+nx*.016,y+ny*.016,z-.42,nx,ny,.045,.32,shade(rust,rand(.8,1.1)),.2,12,.45);
  }
  // An iron ladder down a wall face from its top to the water, with hoops over the edge.
  function ladder(x,y,nx,ny,top){
    const tx=-ny,ty=nx,c=shade(rusty,.75);
    for(const side of [-.22,.22]){
      const bx=x+nx*.1+tx*side,by=y+ny*.1+ty*side;
      bar([bx,by,.05],[bx,by,top+.75],.022,c,{step:.5,layer:12});
      bar([bx,by,top+.75],[bx-nx*.5,by-ny*.5,top+.85],.022,c,{step:.3,layer:12});
      bar([bx-nx*.5,by-ny*.5,top+.85],[bx-nx*.55,by-ny*.55,top],.022,c,{step:.5,layer:12});
    }
    for(let z=.25;z<top+.2;z+=.3)stroke([x+nx*.1-tx*.22,y+ny*.1-ty*.22,z],[x+nx*.1+tx*.22,y+ny*.1+ty*.22,z],.016,shade(c,rand(.85,1.2)),{layer:12});
  }
  // A harbour lamp: an iron post with a swan neck and a lantern that looks along (dx,dy).
  function lampPost(x,y,z,dx,dy,h=4.6){
    const c=rgb('2f3b3d');
    add(x,y,z+.12,.13,.13,.12,shade(c,.9),0,.995,12);
    bar([x,y,z],[x,y,z+h],.052,c,{step:.8,vary:.03});
    let last=[x,y,z+h];
    for(let k=1;k<=5;k++){
      const a=k/5*Math.PI*.55,next=[x+dx*.75*Math.sin(a),y+dy*.75*Math.sin(a),z+h+.34*(1-Math.cos(a*1.7))];
      stroke(last,next,.036,c,{layer:12});last=next;
    }
    const lx=last[0]+dx*.1,ly=last[1]+dy*.1,lz=last[2]-.14;
    add(lx,ly,lz+.12,.2,.2,.05,shade(c,1.1),0,.995,12);
    add(lx,ly,lz+.2,.09,.09,.06,c,0,.995,12);
    add(lx,ly,lz,.11,.11,.1,rgb('eedbb3'),0,.98,8,0,0,M.streetlampBulb);
    add(lx,ly,lz-.02,.5,.5,.42,rgb('ffdeb3'),0,.3,8,0,0,M.streetlampGlow);
    add(lx,ly,lz-.2,2,2,1.7,rgb('ffcf93'),0,.11,8,0,0,M.streetlampGlow);
    obstacle(x,y,.2);
    if(basinInside(x,y)>-14){
      mirror(lx,ly,lz,.16,.16,.16,rgb('ffdcae'),.75,true);
      mirror(x,y,z+h*.5,.08,.08,h*.45,c,.5);
    }
  }
  // A harbour light on a banded column: lit at night in its own colour (a beacon lamp).
  function entranceLight(x,y,z,tone,h){
    const white=rgb('e8e4d8'),bands=5;
    add(x,y,z+.12,.3,.3,.12,shade(blocks[0],.9),0,.995,8);
    for(let k=0;k<bands;k++){
      const z0=z+.2+(h-.6)*k/bands,z1=z+.2+(h-.6)*(k+1)/bands,c=k%2?white:tone;
      for(let m=0;m<8;m++){
        const a=TAU*m/8;
        panel(x+.17*Math.cos(a),y+.17*Math.sin(a),(z0+z1)/2,Math.cos(a),Math.sin(a),.072,(z1-z0)/2,shade(c,lit(Math.cos(a),Math.sin(a))*rand(.95,1.04)),.5);
      }
      add(x,y,(z0+z1)/2,.14,.14,(z1-z0)*.52,shade(c,.92),0,.995,8);
    }
    add(x,y,z+h-.34,.27,.27,.05,iron,0,.995,12);
    for(let m=0;m<6;m++){const a=TAU*m/6;stroke([x+.24*Math.cos(a),y+.24*Math.sin(a),z+h-.34],[x+.24*Math.cos(a),y+.24*Math.sin(a),z+h+.06],.014,iron,{layer:12})}
    add(x,y,z+h-.14,.15,.15,.17,shade(tone,.75),0,.9,8);
    add(x,y,z+h+.1,.2,.2,.07,iron,0,.995,12);
    add(x,y,z+h-.14,.2,.2,.2,tone,0,.98,8,0,0,M.beaconLamp);
    add(x,y,z+h-.14,.9,.9,.8,tone,0,.3,8,0,0,M.beaconLamp);
    add(x,y,z+h-.14,3,3,2.4,tone,0,.07,8,0,0,M.beaconLamp);
    obstacle(x,y,.34);
    mirror(x,y,z+h-.14,.22,.22,.22,tone,.85,true);
    mirror(x,y,z+h*.5,.2,.2,h*.45,mix(tone,white,.5),.6);
  }
  // Bollards and rings along the quay, the mole and the pier; ladders here and there.
  const beside=(s,list)=>list.some(v=>Math.abs(s-v)<2.4);
  const busy=[slip.s-2,slip.s,slip.s+2,...jetties.map(j=>j.s)];
  for(let s=5;s<facePath.len-2;s+=9.5){
    if(beside(s,busy))continue;
    const p=quayPoint(s,.78);bollard(p.x,p.y,Q);
  }
  for(let s=3.5;s<facePath.len-2;s+=6.4){
    if(beside(s,busy))continue;
    const p=quayPoint(s);ring(p.x,p.y,1.2,p.nx,p.ny);
  }
  for(let s=moleWall.from+7;s<moleWall.to-2;s+=11.5){
    const p=molePath.at(s),o=mole.half-.8;bollard(p.x-p.nx*o,p.y-p.ny*o,moleHeight(s));
  }
  for(let s=moleWall.from+4;s<moleWall.to;s+=7.3){
    const p=molePath.at(s);ring(p.x-p.nx*mole.half,p.y-p.ny*mole.half,1.35,-p.nx,-p.ny);
  }
  for(let s=27;s<pierPath.len-6;s+=8){const p=pierPath.at(s);bollard(p.x+p.nx*(pier.half-.7),p.y+p.ny*(pier.half-.7),Q)}
  for(const a of [150,185,222])bollard(lighthouseAt.x+(mole.head-.8)*Math.cos(a*Math.PI/180),lighthouseAt.y+(mole.head-.8)*Math.sin(a*Math.PI/180),moleLevel);
  for(const s of [52,113,140]){const p=quayPoint(s);ladder(p.x,p.y,p.nx,p.ny,Q)}
  for(const s of [58,102,141,181]){const p=molePath.at(s);ladder(p.x-p.nx*mole.half,p.y-p.ny*mole.half,-p.nx,-p.ny,moleHeight(s))}
  {const a=200*Math.PI/180;ladder(lighthouseAt.x+mole.head*Math.cos(a),lighthouseAt.y+mole.head*Math.sin(a),Math.cos(a),Math.sin(a),moleLevel)}
  // Lamps: along the mole by the parapet, round the head, on the quay and on the pier.
  for(const l of harbourLamps)lampPost(l.x,l.y,l.z,l.dx,l.dy,l.h);
  // Red on the mole's head, green on the pier's: port and starboard for a boat coming in.
  {
    const a=140*Math.PI/180,r=mole.head-1.5;
    entranceLight(lighthouseAt.x+r*Math.cos(a),lighthouseAt.y+r*Math.sin(a),moleLevel,rgb('c8281e'),4.4);
    const b=-48*Math.PI/180;
    entranceLight(pierHead.x+2.7*Math.cos(b),pierHead.y+2.7*Math.sin(b),Q,rgb('1e9a4e'),3.8);
  }
  tally('ironAndLamps',furniture);

  // ---- Jetties ----
  {
    const from=land.count;
    for(const j of jetties){
      const o=quayPoint(j.s),at=(u,v,z)=>[o.x+o.nx*u+o.tx*v,o.y+o.ny*u+o.ty*v,z];
      const across=Math.atan2(o.ty,o.tx),out=Math.atan2(o.ny,o.nx);
      // The deck from afar, then every plank.
      for(let u=.25;u<j.len;u+=.45)for(let v=-j.half+.22;v<j.half;v+=.45){
        const [x,y]=at(u,v);
        add(x,y,Q-.035,.34,.34,.03,shade(timber,rand(.82,1.02)),out,.99,8);
      }
      for(let u=.09;u<j.len;u+=.19){
        const worn=noise(u*.7+j.s,3)*.25,c=shade(mix(timber,rgb('a39680'),.35+worn),rand(.8,1.08));
        const [x,y]=at(u,rand(-.03,.03));
        flag(x,y,Q+rand(-.006,.006),across,j.half-rand(0,.05),.082,c,.9);
      }
      for(const side of [-1,1]){
        bar(at(0,side*(j.half-.06),Q-.13),at(j.len,side*(j.half-.06),Q-.13),.07,oldTimber,{step:.6,thick:.1});
        bar(at(.2,side*(j.half-.03),Q+.05),at(j.len-.1,side*(j.half-.03),Q+.05),.05,shade(timber,.8),{step:.6,layer:12});
      }
      // Piles in pairs, weedy at the water, braced under the deck.
      for(let u=1.6;u<j.len+.5;u+=3.3){
        const end=Math.min(u,j.len-.15);
        for(const side of [-1,1]){
          const [x,y]=at(end,side*(j.half+.14));
          for(let z=.02;z<Q+.4;z+=.34){
            const wet=1-smooth((z-.3)/.8);
            add(x,y,z+.17,.11,.11,.19,mix(shade(oldTimber,rand(.85,1.05)),wet>.6?weed:wetTimber,.75*wet),0,.995,8);
          }
          add(x,y,Q+.42,.12,.12,.03,shade(rgb('cfc8b8'),rand(.9,1)),0,.97,12);
          obstacle(x,y,.12);
          mirror(x,y,.9,.14,.14,.8,oldTimber,.6);
        }
        stroke(at(end,-j.half,.35),at(end,j.half,Q-.2),.045,oldTimber,{layer:12});
        stroke(at(end,j.half,.35),at(end,-j.half,Q-.2),.045,oldTimber,{layer:12});
        mirror(...at(end,0,Q-.1),.3,j.half,.12,shade(timber,.7),.6);
      }
      // Cleats, and old tyres hung over the side as fenders.
      for(let u=4;u<j.len;u+=5.5)for(const side of [-1,1]){
        const [x,y]=at(u,side*(j.half-.2));
        add(x,y,Q+.07,.05,.14,.035,iron,out,.97,12);
        if(Math.round(u)%2)for(let k=0;k<8;k++){
          const a=TAU*k/8,[tx,ty]=at(u+2+.26*Math.cos(a),side*(j.half+.07));
          add(tx,ty,Q-.55+.26*Math.sin(a),.07,.06,.07,shade(rgb('1c1c1d'),rand(.9,1.3)),out,.97,12);
        }
      }
      ladder(...at(j.len,0,0).slice(0,2),o.nx,o.ny,Q);
    }
    tally('jetties',from);
  }

  // ---- Boats and buoys ----
  {
    const from=land.count;
    harbourBoats.forEach((b,i)=>addBoat(b,M.harbour+harbourCode(harbourKinds.afloat,i),0));
    harbourBuoys.forEach((b,k)=>{
      const mat=M.harbour+harbourCode(harbourKinds.afloat,harbourBoats.length+k),{x,y}=b;
      if(b.kind==='mooring'){
        add(x,y,.14,.3,.3,.26,rgb('e2702a'),0,.995,8,0,0,mat);
        add(x,y,.2,.31,.31,.05,rgb('efe9dc'),0,.97,12,0,0,mat);
        add(x,y,.44,.05,.05,.07,iron,0,.97,12,0,0,mat);
        mirror(x,y,.2,.3,.3,.2,rgb('e2702a'),.7);
      }else{
        const red=b.kind==='red',tone=rgb(red?'c22a20':'1f8d49');
        add(x,y,.1,.62,.62,.16,shade(tone,.7),0,.995,8,0,0,mat);
        for(let z=.3;z<1.9;z+=.27){
          const r=red?.4:.48*(1-.42*(z-.3)/1.6);
          add(x,y,z,r,r,.17,shade(tone,.9+.12*Math.sin(z*5)),0,.995,8,0,0,mat);
        }
        // The top marks: a can for red, a cone for green.
        if(red)add(x,y,2.25,.17,.17,.16,tone,0,.995,8,0,0,mat);
        else for(let k=0;k<3;k++)add(x,y,2.12+.12*k,.2-.06*k,.2-.06*k,.08,tone,0,.995,8,0,0,mat);
        add(x,y,1.98,.03,.03,.14,iron,0,.97,12,0,0,mat);
      }
    });
    tally('boatsAndBuoys',from);
  }
  // One boat. Hull coordinates: u forward along the keel, v to port, z up from the
  // waterline. `mat` moves it with the water; `lift` stands it ashore instead.
  function addBoat(b,mat,lift){
    const {len:L,beam:B,kind}=b,ca=Math.cos(b.heading),sa=Math.sin(b.heading);
    const hull=rgb(b.hull),trim=rgb(b.trim),accent=rgb(b.accent),bottom=rgb(kind==='row'?b.hull:'5a2a26');
    const W=(u,v,z)=>[b.x+ca*u-sa*v,b.y+sa*u+ca*v,z+lift];
    const put=(u,v,z,su,sv,sz,c,layer=8,op=.995,turn=0)=>add(...W(u,v,z),su,sv,sz,c,b.heading+turn,op,layer,0,0,mat);
    const line=(A,Bp,w,c,opt={})=>stroke(W(...A),W(...Bp),w,c,{mat,...opt});
    const rope=(A,Bp,w,c,opt={})=>bar(W(...A),W(...Bp),w,c,{mat,...opt});
    const decked=kind==='fisher'||kind==='sail';
    const free=kind==='fisher'?.95:kind==='sail'?.7:kind==='open'?.58:.42;
    // Half breadth and sheer at t (-1 stern .. 1 bow): a full stern with a transom, a fine bow.
    const half=t=>B/2*(1-.97*Math.pow(Math.max(0,t),2.3))*(1-.2*Math.pow(Math.max(0,-t),3));
    const sheer=t=>free*(1+.3*t*t+.14*t);
    const strakes=kind==='fisher'?6:kind==='sail'?5:4,pieces=Math.max(8,Math.round(L/.36));
    for(const side of [-1,1])for(let k=0;k<strakes;k++){
      const f=(k+.5)/strakes;
      for(let i=0;i<pieces;i++){
        const t0=-1+2*i/pieces,t1=-1+2*(i+1)/pieces,tm=(t0+t1)/2;
        const z=t=>-.1+f*(sheer(t)+.1),w=t=>side*half(t)*(.74+.26*Math.pow(f,.7));
        let c=k===0?bottom:k===strakes-1?accent:hull;
        if(k===1&&strakes>4)c=mix(hull,trim,.0);
        c=shade(c,(.9+.1*lit(-sa*side,ca*side))*(.92+.08*f)*rand(.98,1.02));
        const ta=Math.max(-1,t0-.7/pieces),tb=Math.min(1,t1+.7/pieces);
        line([ta*L/2,w(ta),z(ta)],[tb*L/2,w(tb),z(tb)],.035,c,{thick:(sheer(tm)+.1)/strakes*.7});
      }
    }
    // The waterline stripe and the rubbing strake along the sheer.
    for(const side of [-1,1])for(let i=0;i<pieces;i++){
      const t0=-1+2*i/pieces,t1=-1+2*(i+1)/pieces;
      const ta=Math.max(-1,t0-.5/pieces),tb=Math.min(1,t1+.5/pieces);
      line([ta*L/2,side*(half(ta)+.025),sheer(ta)],[tb*L/2,side*(half(tb)+.025),sheer(tb)],.04,shade(decked?trim:mix(timber,accent,.3),rand(.96,1.03)),{thick:.035});
    }
    // The transom and the stem.
    for(let v=-half(-1)+.12;v<half(-1);v+=.24)for(let z=0;z<sheer(-1);z+=.22)put(-L/2,v,z+.08,.025,.14,.13,shade(hull,.82*rand(.95,1.04)),8);
    line([L/2-.05,0,-.08],[L/2+.08,0,sheer(1)+.08],.04,shade(trim,.9),{thick:.05});
    // Inside: a deck with a cockpit, or floorboards and thwarts.
    const deckZ=t=>decked?sheer(t)-.1:.14;
    const floorTone=decked?rgb(kind==='fisher'?'8d8f8a':'d9d2c0'):mix(timber,rgb('a0957f'),.5);
    for(let u=-L/2+.15;u<L/2-.1;u+=.26)for(let v=-B/2;v<=B/2;v+=.24){
      const t=u/(L/2),h=half(t)*(decked?.97:.72);
      if(Math.abs(v)>h)continue;
      put(u,v,deckZ(t),.2,.18,.025,shade(floorTone,rand(.95,1.03)),8,.99);
    }
    if(!decked){
      // Ribs and inner planking, thwarts, and what a fisherman leaves in his boat.
      for(const side of [-1,1])for(let i=1;i<pieces;i+=1){
        const t=-1+2*i/pieces;
        line([t*L/2,side*half(t)*.74,.14],[t*L/2,side*half(t)*.98,sheer(t)-.03],.03,shade(mix(hull,trim,.65),rand(.75,.95)),{thick:.12});
      }
      const seats=kind==='row'?[-.5,.1]:[-.62,-.1,.42];
      for(const t of seats)line([t*L/2,-half(t)*.95,sheer(t)-.14],[t*L/2,half(t)*.95,sheer(t)-.14],.12,shade(timber,rand(.95,1.15)),{thick:.025});
      for(const side of [-1,1])line([-.25*L,side*.2,sheer(0)-.08],[.3*L,side*.28,sheer(0)-.05],.022,shade(rgb('c9b68c'),rand(.9,1.05)),{thick:.022,layer:12});
      for(const side of [-1,1])put(.31*L,side*.3,sheer(0)-.05,.2,.045,.012,rgb('c9b68c'),12);
      if(kind==='open'){
        // An outboard on the transom, a fish box and a coil of line.
        put(-L/2-.12,0,sheer(-1)+.2,.13,.11,.17,rgb('26292c'),8);
        put(-L/2-.12,0,sheer(-1)+.37,.14,.12,.04,shade(accent,.9),12);
        line([-L/2-.14,0,sheer(-1)+.05],[-L/2-.2,0,-.05],.035,rgb('8a8d8f'),{layer:12});
        line([-L/2-.05,0,sheer(-1)+.3],[-L/2+.5,.12,sheer(-1)+.34],.02,rgb('26292c'),{layer:12});
        put(.08*L,-.2,.27,.26,.18,.1,rgb('3d7fb8'),8);
        put(.08*L,-.2,.38,.22,.15,.02,rgb('dfe6e8'),12);
        for(let k=0;k<10;k++){const a=TAU*k/10;put(-.2*L+.17*Math.cos(a),.25+.17*Math.sin(a),.18,.05,.03,.03,shade(hemp,rand(.85,1.1)),12,.97,a+Math.PI/2)}
      }
    }else if(kind==='fisher'){
      // The wheelhouse forward of amidships, with windows all round and a mast on its roof.
      const hu=.12*L,hw=B*.27,hh=1.0,cu=.16*L,z0=deckZ(.3),tone=rgb(b.house),glass=rgb('27343a');
      for(const [du,dv,su,sv] of [[1,0,0,hw],[-1,0,0,hw],[0,1,hu,0],[0,-1,hu,0]]){
        const n=Math.max(3,Math.round(2*(su||sv)/.2));
        for(let i=0;i<n;i++)for(let z=.1;z<2*hh;z+=.2){
          const q=((i+.5)/n*2-1),u=cu+du*hu+(su?q*su:0),v=dv*hw+(sv?q*sv:0);
          const window=z>1.1&&z<1.62&&Math.abs(q)<.84&&Math.abs(Math.abs(q)-.42)>.07;
          put(u,v,z0+z,du?.025:.15,dv?.025:.15,.15,shade(window?glass:tone,window?1:(.9+.1*lit(ca*du-sa*dv,sa*du+ca*dv))*rand(.985,1.015)),8);
        }
      }
      for(let u=-hu-.2;u<=hu+.25;u+=.22)for(let v=-hw-.15;v<=hw+.15;v+=.22)put(cu+u,v,z0+2*hh+.04,.17,.17,.03,shade(accent,rand(.97,1.02)),8);
      line([cu-.1,0,z0+2*hh],[cu-.1,0,z0+2*hh+1.7],.03,rgb('d8d4c8'),{layer:8});
      line([cu-.1,-.5,z0+2*hh+1.2],[cu-.1,.5,z0+2*hh+1.2],.022,rgb('d8d4c8'),{layer:12});
      put(cu-.1,0,z0+2*hh+1.74,.06,.06,.06,rgb('e8e4d4'),12);
      put(cu-.7,hw*.5,z0+2*hh+.35,.07,.07,.3,rgb('3a3d3f'),12);
      // The working deck aft: a net drum, a heap of net with its floats, fish boxes.
      const aft=-.3*L,zd=deckZ(-.5);
      line([aft,-.5,zd+.45],[aft,.5,zd+.45],.2,rgb('4f5a5c'),{thick:.2});
      for(const side of [-1,1])line([aft,side*.6,zd],[aft,side*.6,zd+.6],.04,rgb('55595a'),{layer:12});
      for(let k=0;k<9;k++)put(aft-.75+rand(-.4,.4),rand(-.55,.55),zd+.13+rand(0,.14),rand(.2,.34),rand(.18,.3),.12,shade(rgb('2f6d68'),rand(.75,1.2)),k<4?8:12,.96);
      for(let k=0;k<7;k++)put(aft-.75+rand(-.5,.5),rand(-.6,.6),zd+.3+rand(0,.08),.05,.05,.05,rgb(k%2?'e9842c':'f0e9d2'),12);
      for(let k=0;k<3;k++){
        const u=.02*L-k*.02,v=-B*.28+k*.02,z=zd+.1+k*.21,c=rgb(['3d7fb8','e2a03a','d9d6cc'][k]);
        put(u,v,z,.3,.2,.09,shade(c,rand(.9,1.05)),k?12:8);
      }
      // Gunwale rails forward, and the nameplate colours on the bow.
      for(const side of [-1,1]){
        for(let i=Math.round(pieces*.55);i<pieces-1;i++){
          const t0=-1+2*i/pieces,t1=-1+2*(i+1)/pieces;
          line([t0*L/2,side*half(t0)*.96,sheer(t0)+.42],[t1*L/2,side*half(t1)*.96,sheer(t1)+.42],.016,rgb('cfcabd'),{layer:12});
          if(i%3===0)line([t0*L/2,side*half(t0)*.96,sheer(t0)],[t0*L/2,side*half(t0)*.96,sheer(t0)+.42],.016,rgb('cfcabd'),{layer:12});
        }
        put(.33*L,side*(half(.66)+.03),sheer(.66)-.18,.26,.02,.07,shade(trim,1),12);
      }
    }else{
      // A sloop: a low cabin trunk, a cockpit aft, mast and boom with the sail furled on it.
      const z0=deckZ(.1),cabin=mix(trim,rgb('f2efe6'),.5),cu=.08*L,hu=.2*L,hw=B*.26;
      for(let u=-hu;u<=hu;u+=.24)for(let v=-hw;v<=hw;v+=.22)put(cu+u,v,z0+.42,.18,.17,.03,shade(cabin,rand(.97,1.02)),8);
      for(const side of [-1,1]){
        for(let u=-hu;u<=hu;u+=.22)put(cu+u,side*hw,z0+.2,.17,.025,.2,shade(cabin,(.9+.1*lit(-sa*side,ca*side))*rand(.98,1.02)),8);
        for(const u of [-.45,.05,.55])put(cu+u,side*(hw+.012),z0+.24,.13,.012,.06,rgb('27343a'),12);
      }
      for(let v=-hw;v<=hw;v+=.27){put(cu+hu,v,z0+.2,.025,.17,.2,shade(cabin,.95),8);put(cu-hu,v,z0+.2,.025,.17,.2,shade(cabin,.86),8)}
      // The cockpit well.
      for(let u=-.42*L;u<-.16*L;u+=.28)for(let v=-B*.2;v<=B*.2;v+=.26)put(u,v,z0-.22,.2,.18,.03,shade(rgb('8b7355'),rand(.8,1)),8);
      line([-.43*L,0,z0+.25],[-.22*L,0,z0+.4],.022,rgb('7b5a3a'),{layer:12});
      const mastU=.17*L,mastH=L*1.18,mast=rgb('d9d5ca');
      rope([mastU,0,z0+.4],[mastU,0,z0+mastH],.04,mast,{step:1.1,vary:.02});
      line([mastU,-B*.3,z0+mastH*.55],[mastU,B*.3,z0+mastH*.55],.02,mast,{layer:12});
      // The boom with the sail stowed under its cover.
      const boomZ=z0+1.05,cover=shade(accent,.95);
      rope([mastU-.05,0,boomZ],[-.36*L,0,boomZ+.06],.035,mast,{step:.6});
      for(let u=mastU-.3;u>-.34*L;u-=.26)put(u,0,boomZ+.11,.19,.085,.1,shade(cover,rand(.86,1.05)),8);
      // Standing rigging.
      const top=[mastU,0,z0+mastH-.1],wire=rgb('9da0a0');
      rope(top,[L/2-.05,0,sheer(1)+.05],.01,wire,{step:1.3,layer:12,op:.9});
      rope(top,[-L/2+.05,0,sheer(-1)+.05],.01,wire,{step:1.3,layer:12,op:.9});
      for(const side of [-1,1])rope([mastU,0,z0+mastH*.8],[mastU-.1,side*half(.17)*.95,sheer(.17)],.01,wire,{step:1.3,layer:12,op:.9});
      // A pulpit at the bow.
      for(const side of [-1,1]){
        line([.36*L,side*half(.72)*.9,sheer(.72)],[.38*L,side*half(.72)*.8,sheer(.72)+.5],.014,rgb('c9ccce'),{layer:12});
        line([.38*L,side*half(.72)*.8,sheer(.72)+.5],[L/2-.02,0,sheer(1)+.55],.014,rgb('c9ccce'),{layer:12});
      }
    }
    // Fenders along the side that lies to the quay, and the lines that hold her there.
    if(b.tie&&lift===0){
      const side=(-sa*b.tie.dx+ca*b.tie.dy)>0?1:-1;
      for(const t of [-.45,0,.45])put(t*L/2,side*(half(t)+.12),sheer(t)*.45,.1,.1,.2,rgb(kind==='fisher'?'e2702a':'e9e4d6'),8);
      for(const t of [-.9,.82]){
        const A=[t*L/2,side*half(t)*.9,sheer(t)+.03],reach=b.tie.d+.55-half(t),Bp=[t*L/2+Math.sign(t)*1.3,side*(half(t)+reach),b.top+.14];
        // The line sags a little between the cleat and the bollard.
        let last=A;
        for(let k=1;k<=6;k++){
          const f=k/6,p=lerp(A,Bp,f);p[2]-=.22*Math.sin(Math.PI*f);
          line(last,p,.016,shade(hemp,rand(.85,1.05)),{layer:12});last=p;
        }
      }
    }else if(lift===0){
      const A=[L/2,0,sheer(1)],Bp=[L/2+2.5,0,.3];
      let last=A;
      for(let k=1;k<=5;k++){const f=k/5,p=lerp(A,Bp,f);p[2]-=.12*Math.sin(Math.PI*f);line(last,p,.016,hemp,{layer:12});last=p}
    }
    if(lift===0&&basinInside(b.x,b.y)>-3){
      // Her mirror image: the hull in three pieces, the house or the mast above it.
      for(const t of [-.6,0,.6]){const [x,y]=W(t*L/2,0,0);mirror(x,y,free*.5,L*.2,half(t)*.85,free*.5,hull,.8)}
      if(kind==='fisher'){const [x,y]=W(.16*L,0,0);mirror(x,y,free+1.2,.12*L,B*.27,1,rgb(b.house),.75)}
      if(kind==='sail'){const [x,y]=W(.17*L,0,0);for(let z=1.2;z<L*1.18;z+=1.1)mirror(x,y,z+free,.06,.06,.55,rgb('d9d5ca'),.7)}
    }
  }

  // ---- On the quay ----
  {
    const from=land.count;
    const frame=(s,back)=>{const p=quayPoint(s,back);return {...p,at:(u,v,z=0)=>[p.x+p.tx*u-p.nx*v,p.y+p.ty*u-p.ny*v,Q+z],along:Math.atan2(p.ty,p.tx)}};
    // A fish box: four sharp sides and a floor (or a lid of ice).
    function box(x,y,z,a,hl,hw,h,c,full=false){
      const ca=Math.cos(a),sa=Math.sin(a);
      for(const [du,dv,w] of [[1,0,hw],[-1,0,hw],[0,1,hl],[0,-1,hl]]){
        const nx=ca*du-sa*dv,ny=sa*du+ca*dv;
        panel(x+nx*(du?hl:hw),y+ny*(du?hl:hw),z+h/2,nx,ny,w,h/2,shade(c,lit(nx,ny)*rand(.94,1.04)),.8);
      }
      flag(x,y,z+(full?h-.03:.03),a,hl-.02,hw-.02,full?shade(rgb('dfe6e8'),rand(.9,1.02)):shade(c,.55),.7);
      add(x,y,z+h/2,hl*.8,hw*.8,h*.4,shade(c,.8),a,.995,8);
    }
    function crates(x,y,a,n){
      const tones=['3d7fb8','e2a03a','d9d6cc','c8553a','3f8f6e'].map(rgb);
      for(let k=0;k<n;k++){
        const col=k%2,level=Math.floor(k/2),ox=col*.72*Math.cos(a)+rand(-.05,.05),oy=col*.72*Math.sin(a)+rand(-.05,.05);
        box(x+ox,y+oy,Q+level*.27,a+rand(-.12,.12),.3,.21,.26,pick(tones),rand(0,1)<.35);
      }
      obstacle(x+.36*Math.cos(a),y+.36*Math.sin(a),.55);
    }
    // A barrel of staves with two hoops.
    function barrel(x,y,c,hoop){
      const r=.27,h=.84;
      add(x,y,Q+h/2,r*.75,r*.75,h*.42,shade(c,.8),0,.995,8);
      for(let k=0;k<10;k++){
        const a=TAU*k/10,bulge=1.04;
        panel(x+r*bulge*Math.cos(a),y+r*bulge*Math.sin(a),Q+h/2,Math.cos(a),Math.sin(a),.092,h/2,shade(c,lit(Math.cos(a),Math.sin(a))*rand(.9,1.06)),.5);
      }
      for(const z of [.2,.64])for(let k=0;k<10;k++){
        const a=TAU*k/10;
        add(x+(r+.025)*Math.cos(a),y+(r+.025)*Math.sin(a),Q+z,.012,.09,.022,hoop,a,.97,12);
      }
      flag(x,y,Q+h,0,r*.82,r*.82,shade(c,.92),.02);
      obstacle(x,y,.36);
    }
    // A heap of net with its floats and a few turns of rope.
    function netHeap(x,y,r,tone){
      for(let k=0;k<16;k++){
        const a=rand(0,TAU),d=r*Math.sqrt(rand(0,1)),h=.34*(1-d/r)+.06;
        add(x+d*Math.cos(a),y+d*Math.sin(a),Q+h*rand(.5,1),rand(.2,.36),rand(.16,.3),rand(.07,.13),shade(tone,rand(.7,1.25)),rand(0,TAU),.97,k<6?8:12);
      }
      for(let k=0;k<26;k++){
        const a=rand(0,TAU),d=r*Math.sqrt(rand(0,1));
        stroke([x+d*Math.cos(a),y+d*Math.sin(a),Q+.2+.25*(1-d/r)],[x+(d+.3)*Math.cos(a+.6),y+(d+.3)*Math.sin(a+.6),Q+.12+.25*(1-d/r)],.012,shade(tone,rand(1.1,1.5)),{layer:12});
      }
      for(let k=0;k<12;k++){
        const a=rand(0,TAU),d=r*rand(.2,1.05);
        add(x+d*Math.cos(a),y+d*Math.sin(a),Q+.1+.3*Math.max(0,1-d/r),.055,.055,.055,rgb(k%3?'e9842c':'f1ead6'),0,.98,12);
      }
      obstacle(x,y,r*.7);
    }
    function coil(x,y,z,c,r=.36){
      for(let turn=0;turn<3;turn++)for(let k=0;k<12;k++){
        const a0=TAU*k/12,a1=TAU*(k+1.25)/12,rr=r-turn*.085;
        stroke([x+rr*Math.cos(a0),y+rr*Math.sin(a0),z+.03+turn*.012],[x+rr*Math.cos(a1),y+rr*Math.sin(a1),z+.03+turn*.012],.034,shade(c,rand(.85,1.1)),{layer:12});
      }
      add(x,y,z+.02,r*.5,r*.5,.02,shade(c,.6),0,.9,12);
    }
    // A lobster pot: a slatted floor, three hoops and netting over them.
    function pot(x,y,z,a){
      const ca=Math.cos(a),sa=Math.sin(a),hl=.36,r=.24,wood=rgb('8a7658'),net=rgb('2f5f66');
      const P=(u,v,w)=>[x+ca*u-sa*v,y+sa*u+ca*v,z+w];
      flag(x,y,z+.02,a,hl,r,shade(wood,rand(.7,.9)),.6);
      for(const u of [-hl,0,hl])for(let k=0;k<6;k++){
        const b0=Math.PI*k/6,b1=Math.PI*(k+1)/6;
        stroke(P(u,r*Math.cos(b0),r*Math.sin(b0)*1.15+.02),P(u,r*Math.cos(b1),r*Math.sin(b1)*1.15+.02),.016,shade(wood,rand(.9,1.15)),{layer:12});
      }
      for(const b0 of [.35,1.1,Math.PI/2,2.04,2.79])stroke(P(-hl,r*Math.cos(b0),r*Math.sin(b0)*1.15+.02),P(hl,r*Math.cos(b0),r*Math.sin(b0)*1.15+.02),.012,shade(wood,rand(.85,1.1)),{layer:12});
      add(x,y,z+.15,hl*.8,r*.8,.12,shade(net,rand(.8,1.1)),a,.5,8);
    }
    function pots(x,y,a,n){
      for(let k=0;k<n;k++){
        const level=k>=Math.ceil(n*.62)?1:0,i=level?k-Math.ceil(n*.62):k,u=i*.58+level*.29;
        pot(x+u*Math.cos(a)+rand(-.04,.04),y+u*Math.sin(a)+rand(-.04,.04),Q+level*.3,a+Math.PI/2+rand(-.1,.1));
      }
      blockLine(x,y,x+(Math.ceil(n*.62)-1)*.58*Math.cos(a),y+(Math.ceil(n*.62)-1)*.58*Math.sin(a),.4,.5);
    }
    // A bench that looks along (dx,dy): timber slats on two stone blocks.
    function bench(x,y,dx,dy){
      const tx=-dy,ty=dx,wood=rgb('6f5a44');
      for(const side of [-.75,.75]){
        const bx=x+tx*side,by=y+ty*side;
        add(bx,by,Q+.2,.1,.2,.2,shade(blocks[1],rand(.9,1.05)),Math.atan2(ty,tx),.995,8);
      }
      for(const k of [-1,0,1])stroke([x-tx*1+dx*k*.13,y-ty*1+dy*k*.13,Q+.43],[x+tx*1+dx*k*.13,y+ty*1+dy*k*.13,Q+.43],.055,shade(wood,rand(.9,1.12)),{thick:.02,layer:k?12:8});
      for(const z of [.66,.84])stroke([x-tx*1-dx*.24,y-ty*1-dy*.24,Q+z],[x+tx*1-dx*.24,y+ty*1-dy*.24,Q+z],.02,shade(wood,rand(.9,1.12)),{thick:.06,layer:12});
      for(const side of [-.75,.75])stroke([x+tx*side-dx*.22,y+ty*side-dy*.22,Q+.4],[x+tx*side-dx*.26,y+ty*side-dy*.26,Q+.92],.025,iron,{layer:12});
      blockLine(x-tx*.8,y-ty*.8,x+tx*.8,y+ty*.8,.42,.8);
    }
    // An old anchor set up on a block of stone.
    function anchor(x,y,a){
      const ca=Math.cos(a),sa=Math.sin(a),c=shade(rusty,.8);
      const P=(u,w,v=0)=>[x+ca*u-sa*v,y+sa*u+ca*v,Q+w];
      for(let i=0;i<3;i++)for(let k=0;k<2;k++)panel(...P((i-1)*.5,.16,(k?.3:-.3)).slice(0,2),Q+.16,k?-sa:sa,k?ca:-ca,.25,.16,shade(blocks[2],rand(.9,1.05)),.7);
      for(const e of [-1,1])panel(...P(e*.75,.16).slice(0,2),Q+.16,e*ca,e*sa,.3,.16,shade(blocks[2],rand(.85,1)),.7);
      flag(x,y,Q+.32,a,.75,.3,shade(blocks[3],1),.7);
      add(x,y,Q+.16,.6,.24,.14,shade(blocks[4],.8),a,.995,8);
      bar(P(-.55,.4),P(.75,1.75),.05,c,{step:.3});
      bar(P(.62,1.62,-.55),P(.62,1.62,.55),.04,c,{step:.3,layer:12});
      for(let k=0;k<8;k++){const b0=TAU*k/8;add(...P(.86+.11*Math.cos(b0),1.86+.11*Math.sin(b0)),.025,.02,.025,c,a,.97,12)}
      let last=null;
      for(let k=0;k<=8;k++){
        const b0=-1.25+2.5*k/8,p=P(-.55+.62*(1-Math.cos(b0))*.55,.4+.72*Math.sin(b0)*.9+.25*(1-Math.cos(b0)));
        if(last)stroke(last,p,.05,shade(c,rand(.9,1.1)),{layer:k%2?12:8});
        last=p;
      }
      for(const e of [-1,1]){const b0=e*1.25,p=P(-.55+.62*(1-Math.cos(b0))*.55,.4+.72*Math.sin(b0)*.9+.25*(1-Math.cos(b0)));add(...p,.13,.03,.1,c,a+e*.5,.995,12)}
      obstacle(x,y,.75);
    }
    // A rack of poles on two trestles, with nets hung out to dry.
    function rack(x,y,a,len=3.4){
      const ca=Math.cos(a),sa=Math.sin(a),wood=rgb('8b7558'),P=(u,v,w)=>[x+ca*u-sa*v,y+sa*u+ca*v,Q+w];
      for(const u of [-len/2,len/2]){
        bar(P(u,-.55,0),P(u,0,1.85),.035,wood,{step:.7});
        bar(P(u,.55,0),P(u,0,1.85),.035,wood,{step:.7});
        stroke(P(u,-.32,.8),P(u,.32,.8),.025,wood,{layer:12});
        obstacle(...P(u,0,0).slice(0,2),.5);
      }
      bar(P(-len/2-.2,0,1.86),P(len/2+.2,0,1.86),.03,wood,{step:.8});
      for(const [v,w] of [[-.3,1.02],[.3,1.02]])bar(P(-len/2,v,w),P(len/2,v,w),.022,wood,{step:.9,layer:12});
      // The net hangs in folds from the top pole.
      const tone=rgb(rand(0,1)<.5?'2f6d68':'5b6f8a');
      for(let u=-len/2+.2;u<len/2;u+=.2){
        const drop=.75+.45*noise(u*1.3+x,y),sway=.07*Math.sin(u*5+x);
        panel(...P(u,sway,1.84-drop/2).slice(0,2),Q+1.84-drop/2,-sa,ca,.095,drop/2,shade(tone,rand(.75,1.25)),.3,12,.72);
      }
      for(let k=0;k<9;k++)add(...P(rand(-len/2+.2,len/2-.2),rand(-.06,.06),rand(.95,1.25)),.05,.05,.05,rgb(k%2?'e9842c':'f1ead6'),0,.98,12);
    }
    // A hand crane on the quay edge: a stone foot, an iron post, a jib and its winch.
    function crane(s){
      const f=frame(s,1.7),c=rgb('35464a'),[x,y]=f.at(0,0);
      for(let k=0;k<8;k++){const a=TAU*k/8;panel(x+.5*Math.cos(a),y+.5*Math.sin(a),Q+.2,Math.cos(a),Math.sin(a),.21,.2,shade(blocks[k%4],lit(Math.cos(a),Math.sin(a))),.6)}
      flag(x,y,Q+.4,0,.42,.42,shade(copingTone,.95),.05);
      add(x,y,Q+.2,.4,.4,.18,shade(blocks[0],.8),0,.995,8);
      bar([x,y,Q+.4],[x,y,Q+3.3],.085,c,{step:.5,vary:.05});
      const tip=f.at(.4,-3.1,3.9),heel=f.at(0,0,1.5);
      bar(heel,tip,.06,c,{step:.5});
      bar([x,y,Q+3.3],tip,.022,shade(c,.8),{step:.6,layer:12});
      bar(f.at(0,.35,1.2),[x,y,Q+3.25],.03,c,{step:.6,layer:12});
      for(let k=0;k<8;k++){const a=TAU*k/8;add(tip[0]+f.nx*.1*Math.cos(a),tip[1]+f.ny*.1*Math.cos(a),tip[2]-.05+.1*Math.sin(a),.025,.025,.025,iron,0,.97,12)}
      bar([tip[0],tip[1],tip[2]-.1],[tip[0],tip[1],Q+2.3],.01,rgb('5b5d5e'),{step:.6,layer:12});
      add(tip[0],tip[1],Q+2.2,.05,.05,.09,iron,0,.97,12);
      // The winch: a drum between two cheeks, with a crank.
      const w=f.at(0,.42,1.05);
      add(w[0],w[1],w[2],.11,.16,.11,shade(rusty,.9),f.along,.995,12);
      stroke(f.at(.2,.42,1.05),f.at(.2,.42,1.35),.016,iron,{layer:12});
      stroke(f.at(.2,.42,1.35),f.at(.36,.42,1.35),.016,iron,{layer:12});
      obstacle(x,y,.62);
    }
    // The harbour master's hut: whitewashed, blue door and shutters, a tiled roof.
    function hut(s,back){
      const f=frame(s,back),hl=harbourHut.halfLength,hw=harbourHut.halfWidth,wallH=2.55,rise=1.25,white=rgb('ece6d8'),blue=rgb('2f5f8f'),tile=rgb('b0603f');
      const openings=[
        {side:0,u:-1.2,w:.48,z0:0,z1:2,door:true},{side:0,u:1.25,w:.5,z0:1,z1:2},
        {side:1,u:0,w:.55,z0:1,z1:2},{side:2,u:-1.3,w:.5,z0:1,z1:2},{side:2,u:1.3,w:.5,z0:1,z1:2}];
      // Whitewashed rubble: pale stones, damp and grey along the foot, a little grime under the eaves.
      const plaster=['efe9dc','e9e2d2','f3eee3','e5ddcc','ece5d6'].map(rgb);
      const whitewash=(c,x,y,z)=>{
        const h=z-Q,streak=smooth((noise(x*2.7,y*2.7,h*.08+3)-.58)/.2);
        return mix(shade(c,1-.16*(1-smooth(h/.6))),rgb('aaa593'),.22*streak);
      };
      // Side 0 looks at the water, 2 at the road; 1 and 3 are the gables.
      const sides=[{n:[0,-1],len:hl,c:[0,-hw]},{n:[1,0],len:hw,c:[hl,0]},{n:[0,1],len:hl,c:[0,hw]},{n:[-1,0],len:hw,c:[-hl,0]}];
      sides.forEach((sd,k)=>{
        const nx=f.tx*sd.n[0]-f.nx*sd.n[1],ny=f.ty*sd.n[0]-f.ny*sd.n[1],tx=-ny,ty=nx,a=Math.atan2(ny,nx),gable=k%2===1;
        const [cx,cy]=f.at(sd.c[0],sd.c[1]),tone=lit(nx,ny);
        face({at:u=>[cx+tx*(u-sd.len),cy+ty*(u-sd.len),nx,ny],len:2*sd.len,bottom:()=>Q,
          top:u=>Q+wallH+(gable?rise*(1-Math.abs(u-sd.len)/sd.len):0),
          hole:(u,z)=>openings.some(o=>o.side===k&&Math.abs(u-sd.len-o.u)<o.w&&z-Q>o.z0&&z-Q<o.z1),
          course:.25,long:[.34,.62],palette:plaster,tint:whitewash,rough:.04,vary:.02,light:.55/lit(nx,ny)+.5});
        for(const o of openings.filter(o=>o.side===k)){
          const ox=cx+tx*o.u,oy=cy+ty*o.u,zm=(o.z0+o.z1)/2,hh=(o.z1-o.z0)/2;
          if(o.door){
            for(let q=-o.w+.08;q<o.w;q+=.16)add(ox+tx*q-nx*.04,oy+ty*q-ny*.04,Q+zm,.025,.085,hh,shade(blue,tone*rand(.85,1.05)),a,.995,8);
            add(ox+tx*(o.w-.12)+nx*.02,oy+ty*(o.w-.12)+ny*.02,Q+1.02,.03,.03,.03,rgb('c9a94e'),0,.97,12);
          }else{
            // A window lit at night, with its shutters folded back against the wall.
            for(let q=-o.w+.1;q<o.w;q+=.2)for(let z=o.z0+.1;z<o.z1;z+=.2)
              add(ox+tx*q-nx*.05,oy+ty*q-ny*.05,Q+z,.02,.11,.11,rgb('2c3a44'),a,.995,8,0,0,M.streetlampBulb);
            stroke([ox+nx*.0,oy+ny*.0,Q+o.z0],[ox+nx*.0,oy+ny*.0,Q+o.z1],.02,white,{layer:12});
            stroke([ox-tx*o.w,oy-ty*o.w,Q+zm],[ox+tx*o.w,oy+ty*o.w,Q+zm],.02,white,{thick:.02,layer:12});
            for(const e of [-1,1])for(let z=o.z0+.08;z<o.z1;z+=.16)
              add(ox+tx*e*(o.w+.27)+nx*.04,oy+ty*e*(o.w+.27)+ny*.04,Q+z,.02,.24,.07,shade(blue,tone*rand(.85,1.05)),a,.995,z<o.z0+.2?8:12);
            add(ox+nx*.06,oy+ny*.06,Q+o.z0-.06,.07,o.w+.1,.035,shade(blocks[2],1),a,.995,12);
          }
        }
        // The roof: two slopes of tiles over the long walls, with eaves.
        if(!gable){
          const slope=rise/hw,run=hw+.42;
          for(let q=-sd.len-.3;q<sd.len+.3;q+=.27)for(let d=.12;d<run;d+=.25){
            const z=wallH+rise-d*slope+.06,c=shade(mix(tile,rgb('8f5a40'),noise(q*2.1+k*3,d*2.3)),(.92+.14*tone)*rand(.86,1.08));
            const [x,y]=f.at(0,0);
            add(x+tx*q+nx*d,y+ty*q+ny*d,Q+z,.19,.17,.035,c,a,.995,8,-nx*slope,-ny*slope);
          }
        }
      });
      // Ridge tiles, a chimney, a lamp over the door and a life ring beside it.
      for(let q=-hl-.3;q<hl+.3;q+=.24){const [x,y]=f.at(q,0);add(x,y,Q+wallH+rise+.1,.16,.11,.07,shade(tile,rand(.8,1)),f.along,.995,8)}
      {const [x,y]=f.at(1.9,.6);for(let z=wallH+.6;z<wallH+rise+.75;z+=.24)add(x,y,Q+z,.2,.2,.14,shade(white,rand(.85,.98)),f.along,.995,8);add(x,y,Q+wallH+rise+.8,.26,.26,.04,shade(tile,.8),f.along,.995,12)}
      {
        const [x,y]=f.at(-1.2,-hw-.22);
        stroke([x+f.nx*.2,y+f.ny*.2,Q+2.45],[x,y,Q+2.5],.016,iron,{layer:12});
        add(x,y,Q+2.4,.08,.08,.09,rgb('eedbb3'),0,.98,8,0,0,M.streetlampBulb);
        add(x,y,Q+2.38,.42,.42,.36,rgb('ffdeb3'),0,.28,8,0,0,M.streetlampGlow);
        const [rx,ry]=f.at(-.2,-hw-.06);
        for(let k=0;k<12;k++){const a=TAU*k/12;add(rx+f.tx*.27*Math.cos(a),ry+f.ty*.27*Math.cos(a),Q+1.45+.27*Math.sin(a),.035,.075,.075,rgb(k%3?'e2602a':'f1ead6'),f.along+Math.PI/2,.98,12)}
      }
      // The walls stop a car; the meteor knows the hut as a building.
      for(const [u0,v0,u1,v1] of [[-hl,-hw,hl,-hw],[hl,-hw,hl,hw],[hl,hw,-hl,hw],[-hl,hw,-hl,-hw]])blockLine(...f.at(u0,v0).slice(0,2),...f.at(u1,v1).slice(0,2),.45,.7);
      const corners=[[-hl,-hw],[hl,-hw],[hl,hw],[-hl,hw]].map(([u,v])=>f.at(u,v)),xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]);
      route.rainShelters.push([Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys),Q+wallH+rise]);
      const [mx,my]=f.at(0,0);
      mirror(mx,my,Q+1.3,2.6,1.8,1.2,white,.6);mirror(mx,my,Q+3.1,2.8,2,.6,tile,.6);
    }

    hut(harbourHut.s,harbourHut.back);
    {const p=frame(84,12.2);for(const [u,c,h] of [[0,'3f6f9a','b9bcbf'],[.7,'7b5a3c','4a4038'],[.33,'3f6f9a','b9bcbf']]){const [x,y]=p.at(u,u===.33?-.6:0);barrel(x,y,rgb(c),rgb(h))}}
    {const p=frame(33,9.5);for(const u of [0,.72])barrel(...p.at(u,0).slice(0,2),rgb(u?'7b5a3c':'a9452f'),rgb(u?'4a4038':'d9d6cc'))}
    {const p=frame(137,13);for(const u of [0,.7])barrel(...p.at(u,0).slice(0,2),rgb('3f6f9a'),rgb('b9bcbf'))}
    crane(104);
    for(const [s,back,r,tone] of [[39,4.2,1.15,'2f6d68'],[76,5.2,1.3,'41657c'],[112,4.6,1.05,'2f6d68'],[20,3.6,.9,'4d7a52']]){const p=quayPoint(s,back);netHeap(p.x,p.y,r,rgb(tone))}
    for(const [s,back,n] of [[35,7,5],[54,3.4,4],[80,7.2,6],[100,4.2,5],[118,8,3],[19,10.5,4]]){const p=frame(s,back);crates(p.x,p.y,p.along+rand(-.3,.3),n)}
    for(const [s,back,n] of [[48,3.6,7],[87,3.9,5],[131.5,3.2,6]]){const p=frame(s,back);pots(p.x,p.y,p.along,n)}
    for(const [s,back,blueRope] of [[24.5,1.8,0],[43.5,2,1],[72,2,0],[98,2.2,1],[119.5,1.9,0],[138,2,1]]){const p=quayPoint(s,back);coil(p.x,p.y,Q,blueRope?rgb('3c6ea0'):hemp)}
    for(const s of [70,128,165]){const p=molePath.at(s),o=mole.half-1.6;coil(p.x-p.nx*o,p.y-p.ny*o,moleHeight(s),s===128?rgb('3c6ea0'):hemp)}
    for(const [s,back] of [[28,10.5],[53,11],[110,10.5]]){const p=quayPoint(s,back);bench(p.x,p.y,p.nx,p.ny)}
    {const a=165*Math.PI/180,r=3.3;bench(lighthouseAt.x+r*Math.cos(a),lighthouseAt.y+r*Math.sin(a),Math.cos(a),Math.sin(a))}
    {const p=frame(15,13);anchor(p.x,p.y,p.along+.5)}
    {const p=frame(116,13.5);rack(p.x,p.y,p.along)}
    {const p=frame(143,12.5);rack(p.x,p.y,p.along+.25,3)}
    // Palms in rings of stone along the landward side of the quay.
    for(const [s,h,type] of [[2,8.8,'palm'],[24,10.2,'palmFan'],[46,8.4,'palm'],[92,9.6,'palm'],[114,8.6,'palmFan'],[136,9.8,'palm']]){
      const p=quayPoint(s,18.5);
      if(partAt(p.x,p.y)!=='apron')continue;
      const z=Math.max(Q,ground(p.x,p.y)+.05);
      for(let k=0;k<10;k++){
        const a=TAU*k/10;
        panel(p.x+.85*Math.cos(a),p.y+.85*Math.sin(a),z+.19,Math.cos(a),Math.sin(a),.27,.19,shade(pick(blocks),lit(Math.cos(a),Math.sin(a))*rand(.94,1.04)),.6);
      }
      add(p.x,p.y,z+.2,.78,.78,.16,shade(blocks[3],.82),0,.995,8);
      add(p.x,p.y,z+.36,.6,.6,.035,rgb('6b5a44'),0,.99,8);
      forest.plant?.(type,p.x,p.y,z+.3,h);
      obstacle(p.x,p.y,.95);
    }
    // A dinghy drawn up on the quay by the slipway, on two chocks.
    {
      const p=frame(136,8);
      addBoat({kind:'row',x:p.x,y:p.y,heading:p.along+Math.PI/2+.15,len:3.3,beam:1.3,hull:'d9d2bf',trim:'2f5f8f',accent:'2f5f8f'},0,Q+.2);
      for(const u of [-.9,.9]){const c=Math.cos(p.along+Math.PI/2+.15),s2=Math.sin(p.along+Math.PI/2+.15);stroke([p.x+c*u-s2*.5,p.y+s2*u+c*.5,Q+.07],[p.x+c*u+s2*.5,p.y+s2*u-c*.5,Q+.07],.07,oldTimber,{thick:.07})}
      blockLine(p.x-1.2*Math.cos(p.along+Math.PI/2),p.y-1.2*Math.sin(p.along+Math.PI/2),p.x+1.2*Math.cos(p.along+Math.PI/2),p.y+1.2*Math.sin(p.along+Math.PI/2),.6,.6);
    }
    tally('quayThings',from);
  }

  count.total=land.count-first;
  let near=0;
  for(let i=first;i<land.count;i++)if(land.data[15*i+11]===12)near++;
  count.nearOnly=near;count.always=count.total-near;
  route.harbourCount=count;
  return count;
}
