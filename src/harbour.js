// Puerto del Faro: a small fishing harbour on the Costa Clara. A stone mole
// leaves the shore beside the coast road, bends north and ends in a round head
// that carries the red and white lighthouse; with a short pier from the north
// it closes a basin whose narrow mouth opens to the north-east. A quay runs
// along the shore, with two wooden jetties and a slipway.
//
// This file is the plan and what the running game needs of it: where a car
// stands on stone, what happens to one that drives into the water, and the
// shader parts (the sea lies calm behind the mole; boats ride the water; the
// basin mirrors what stands around it; surf breaks on the rock armour). The
// splats are laid once by harbour-build.js.
//
// World coordinates in metres: x east, y north, the sea at height 0. Stations
// run along a line; an offset to its right is positive.
import {overlapsHeight} from './collision.js';
import {clamp} from './cloud.js';
import {shoreline,smooth,roundCorners} from './regions.js';

export const harbourZone={key:'harbour',name:'Puerto del Faro',type:'Harbour',color:'#5f8fae'};
// The quay and the piers stand 1.75 m above the water; the mole rises to 2.25 m on its way out.
export const quayLevel=1.75,moleLevel=2.25;
// Half width of the carriageway, the parapet on the seaward side (thickness and
// height), the reach of the rock armour, and the radius of the round head.
export const mole={half:3.8,parapet:.7,wall:1.15,armour:6.4,head:10.5};
export const pier={half:2.6,parapet:.55,wall:.9,armour:4.2,head:4.6};
// The quay face, south to north (the water lies to its right), a little seaward of the old waterline.
const faceKnots=[[671.3,-38],[689.4,10],[706.3,60],[713.7,103.7]];
// The mole's centre line from the roadside to the lighthouse, and the pier's.
const moleKnots=[[646,-45.8],[737,-31.4],[768,10],[771,72]];
const pierKnots=[[691,111.23],[748,99]];
// The paving reaches inland to the edge of the coast road.
export const apronInland=22.5;

// A line of straight pieces: at(s) is the point at station s with its tangent and
// the normal to the right; locate(x,y) the nearest station, the signed offset
// from it (right positive), the distance, and whether it lies beyond an end.
export function polyline(points){
  const seg=[];
  let len=0;
  for(let i=0;i+1<points.length;i++){
    const [x,y]=points[i],dx=points[i+1][0]-x,dy=points[i+1][1]-y,l=Math.hypot(dx,dy);
    if(l<1e-6)continue;
    seg.push({x,y,tx:dx/l,ty:dy/l,l,s:len});len+=l;
  }
  function at(s){
    s=clamp(s,0,len);
    let lo=0,hi=seg.length;
    while(lo+1<hi){const mid=(lo+hi)>>1;if(seg[mid].s<=s)lo=mid;else hi=mid}
    const g=seg[lo],t=s-g.s;
    return {x:g.x+g.tx*t,y:g.y+g.ty*t,tx:g.tx,ty:g.ty,nx:g.ty,ny:-g.tx};
  }
  function locate(x,y){
    let best=Infinity,out=null;
    for(let i=0;i<seg.length;i++){
      const g=seg[i],raw=(x-g.x)*g.tx+(y-g.y)*g.ty,t=clamp(raw,0,g.l);
      const ox=x-g.x-g.tx*t,oy=y-g.y-g.ty*t,d=ox*ox+oy*oy;
      if(d<best){
        best=d;
        out={s:g.s+t,off:(x-g.x)*g.ty-(y-g.y)*g.tx,end:(i===0&&raw<0)||(i===seg.length-1&&raw>g.l)};
      }
    }
    out.d=Math.sqrt(best);
    return out;
  }
  return {points,seg,len,at,locate};
}
export const facePath=polyline(faceKnots);
export const molePath=polyline(roundCorners(moleKnots,42,1.5));
export const pierPath=polyline(pierKnots);
export const lighthouseAt={x:moleKnots.at(-1)[0],y:moleKnots.at(-1)[1]};
export const pierHead={x:pierKnots[1][0],y:pierKnots[1][1]};
// The height of the mole's deck at a station: level with the quay on land, higher out at sea.
export const moleHeight=s=>quayLevel+(moleLevel-quayLevel)*smooth((s-26)/34);
// Where the mole's basin wall leaves the quay face, and where it meets the round head.
export const moleWall={from:facePath.points.length?molePath.locate(...faceKnots[0]).s:0,
  to:molePath.len-Math.sqrt(mole.head**2-mole.half**2)};
// The slipway: a ramp cut into the quay at station s of the face, from the quay's
// level `back` metres behind the face down to the water at the face and on below it.
export const slip={s:126,half:3.6,back:11,out:5.5,foot:.05};
export const slipHeight=off=>off<=0?slip.foot+(quayLevel-slip.foot)*Math.min(1,-off/slip.back):slip.foot-off*(quayLevel-slip.foot)/slip.back;
// Two wooden jetties leave the quay face at these stations, at right angles to it.
export const jetties=[{s:60,len:25,half:1.6},{s:94,len:25,half:1.6}];

const within=(x,y)=>x>636&&x<800&&y>-66&&y<128;
// Offset of a point from the endless line through a knot along a direction (right positive).
const lineOffset=(knots,x,y)=>{
  const [ax,ay]=knots[0],dx=knots[1][0]-ax,dy=knots[1][1]-ay,l=Math.hypot(dx,dy);
  return ((x-ax)*dy-(y-ay)*dx)/l;
};
// The paved ground between the quay face and the coast road: north of the mole's
// seaward edge and south of the pier's.
function onApron(x,y){
  if(shoreline(y)-x>apronInland)return false;
  return lineOffset(moleKnots,x,y)<=mole.half+mole.parapet&&lineOffset(pierKnots,x,y)>=-(pier.half+pier.parapet);
}
// How far (x,y) lies outside the harbour's southern and northern limits, the feet of
// the mole's rock armour and of the pier's. Negative between them.
export const harbourSpan=(x,y)=>Math.max(lineOffset(moleKnots,x,y)-mole.half-mole.parapet-mole.armour,
  -lineOffset(pierKnots,x,y)-pier.half-pier.parapet-pier.armour);
// Which part of the harbour's stone or timber lies at (x,y): head, mole, pierHead,
// pier, apron, slip or jetty. null where there is none.
export function partAt(x,y){
  if(!within(x,y))return null;
  if(Math.hypot(x-lighthouseAt.x,y-lighthouseAt.y)<mole.head)return 'head';
  const m=molePath.locate(x,y);
  if(!m.end&&m.off>=-mole.half&&m.off<=mole.half+mole.parapet)return 'mole';
  if(Math.hypot(x-pierHead.x,y-pierHead.y)<pier.head)return 'pierHead';
  const p=pierPath.locate(x,y);
  if(!p.end&&p.off<=pier.half&&p.off>=-(pier.half+pier.parapet))return 'pier';
  const f=facePath.locate(x,y),onSlip=!f.end&&Math.abs(f.s-slip.s)<slip.half;
  if(f.off<=0){
    if(onApron(x,y))return onSlip&&-f.off<slip.back?'slip':'apron';
  }else if(!f.end){
    for(const j of jetties)if(Math.abs(f.s-j.s)<j.half&&f.off<j.len)return 'jetty';
    if(onSlip&&f.off<slip.out)return 'slip';
  }
  return null;
}
// The height of the stone or timber a car stands on at (x,y): quay, mole, head,
// pier, jetties and slipway. null where there is none.
export function deckAt(x,y){
  const part=partAt(x,y);
  if(!part)return null;
  if(part==='head')return moleLevel;
  if(part==='mole')return moleHeight(molePath.locate(x,y).s);
  if(part==='slip')return slipHeight(facePath.locate(x,y).off);
  return quayLevel;
}

// ---- The basin ----
// The outline of the water inside the harbour, counter-clockwise: the quay face,
// the mole's basin wall, the head, across the mouth, the pier. It is coarse on
// purpose: what it cuts off lies under stone.
const leftOf=(path,s,off)=>{const p=path.at(s);return [p.x-p.nx*off,p.y-p.ny*off]};
const round=(c,r,deg)=>[c.x+r*Math.cos(deg*Math.PI/180),c.y+r*Math.sin(deg*Math.PI/180)];
const headRim=[round(lighthouseAt,mole.head,165),round(lighthouseAt,mole.head,125)];
const pierRim=[round(pierHead,pier.head,-20),round(pierHead,pier.head,-100)];
export const basinRim=[
  faceKnots[0],
  ...[75,86,97,107.5,129.3,142,154.2,moleWall.to].map(s=>leftOf(molePath,s,mole.half)),
  ...headRim,...pierRim,
  faceKnots[3],faceKnots[2],faceKnots[1]];
// The middle of the harbour mouth, between the two heads.
export const mouth=[(headRim[1][0]+pierRim[0][0])/2,(headRim[1][1]+pierRim[0][1])/2];
const rimBox=[Math.min(...basinRim.map(p=>p[0]))-22,Math.max(...basinRim.map(p=>p[0]))+22,
  Math.min(...basinRim.map(p=>p[1]))-22,Math.max(...basinRim.map(p=>p[1]))+22];
// Metres inside the basin's outline (negative outside); -99 far from the harbour.
export function basinInside(x,y){
  if(x<rimBox[0]||x>rimBox[1]||y<rimBox[2]||y>rimBox[3])return -99;
  let d=Infinity,sign=1;
  for(let i=0,j=basinRim.length-1;i<basinRim.length;j=i,i++){
    const [ax,ay]=basinRim[i],ex=basinRim[j][0]-ax,ey=basinRim[j][1]-ay,wx=x-ax,wy=y-ay;
    const t=clamp((wx*ex+wy*ey)/(ex*ex+ey*ey),0,1),bx=wx-ex*t,by=wy-ey*t;
    d=Math.min(d,bx*bx+by*by);
    const a=y>=ay,b=y<basinRim[j][1],c=ex*wy>ey*wx;
    if((a&&b&&c)||(!a&&!b&&!c))sign=-sign;
  }
  return -sign*Math.sqrt(d);
}
const step01=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
// 0..1: how much of the swell the mole keeps off the water at a place. It fades
// across the mole's width, and the mouth lets waves run a little way in.
export function harbourShelter(x,y){
  const d=basinInside(x,y);
  if(d<-12)return 0;
  return step01(-8.3,-1,d)*(1-.85*Math.exp(-Math.hypot(x-mouth[0],y-mouth[1])/16));
}
// The sea floor: the basin and the water along the mole are dredged, so a car
// that leaves the stone goes under and is brought back (rescue). h: the natural height.
export function harbourSeabed(x,y,h){
  if(!within(x,y)||h>.6)return h;
  const inside=basinInside(x,y);
  if(inside<-16)return h;
  const f=facePath.locate(x,y);
  if(!f.end)return f.off>0?Math.min(h,-2.2*smooth(f.off/1.2)):h;
  const sea=x-shoreline(y);
  return sea>2.5?Math.min(h,-2.2*smooth((sea-2.5)/2)):h;
}

// ---- What the running game asks ----
// The lane on the maps: from the coast road along the mole to the turning space at the lighthouse.
const lanePoints=[[638.2,-47.05]];
for(let s=0;s<molePath.len-13;s+=3){const p=molePath.at(s);lanePoints.push([p.x,p.y])}
export const harbourPlans=[{name:'Muelle del Faro',kind:'paved',from:'road',deck:true,points:lanePoints}];
// Where fast travel puts the car: on the quay, looking along it to the boats and the lighthouse.
export const quayPoint=(s,back=0)=>{const p=facePath.at(s);return {x:p.x-p.nx*back,y:p.y-p.ny*back,tx:p.tx,ty:p.ty,nx:p.nx,ny:p.ny}};
export const harbourView=(()=>{const p=quayPoint(10,6.5);return {x:p.x,y:p.y,angle:Math.atan2(p.tx,p.ty)}})();
// A car fished out of the water is put back on the nearest of these lines: the
// mole's centre, the quay six metres behind its face, and the pier.
const quayLine=polyline(faceKnots.map((p,i)=>{
  const g=facePath.seg[Math.min(i,facePath.seg.length-1)];
  return [p[0]-g.ty*6,p[1]+g.tx*6];
}));
const refuges=[{path:molePath,from:8,to:molePath.len-13},{path:quayLine,from:4,to:quayLine.len-8},{path:pierPath,from:26,to:pierPath.len-2}];

// ---- For a vehicle that floats ----
// The rock armour, as a boat meets it: seaward of the mole from nine metres out, round the
// seaward side of its head as far as the mouth, north of the pier and round the north of its head.
const cutAngle=(end,R,off)=>{const back=Math.sqrt(R*R-off*off);return Math.atan2(-end.ty*back+end.ny*off,-end.tx*back+end.nx*off)};
const headOutA=cutAngle(molePath.at(molePath.len),mole.head,mole.half+mole.parapet);
const pierOutA=cutAngle(pierPath.at(pierPath.len),pier.head,-(pier.half+pier.parapet));
const turn=a=>((a%(2*Math.PI))+2*Math.PI)%(2*Math.PI);
// Use the local deck as a conservative crest for the rock apron. The raised
// parapets have their own, taller obstacles in harbour-build.js.
export function harbourArmour(x,y,keel=-Infinity){
  if(!within(x,y))return false;
  if(keel>=moleLevel)return false;
  const reach=.6,deg=Math.PI/180;
  if(Math.hypot(x-lighthouseAt.x,y-lighthouseAt.y)<mole.head+mole.armour+reach&&
    turn(Math.atan2(y-lighthouseAt.y,x-lighthouseAt.x)-headOutA)<110*deg-headOutA)return true;
  const m=molePath.locate(x,y);
  if(!m.end&&m.s>=9&&m.off>mole.half&&m.off<mole.half+mole.parapet+mole.armour+reach)return keel<moleHeight(m.s);
  if(keel>=quayLevel)return false;
  if(Math.hypot(x-pierHead.x,y-pierHead.y)<pier.head+pier.armour+reach&&
    turn(pierOutA-Math.atan2(y-pierHead.y,x-pierHead.x))<105*deg)return true;
  const p=pierPath.locate(x,y);
  return !p.end&&p.s>=11&&p.off< -pier.half&&p.off> -(pier.half+pier.parapet+pier.armour+reach);
}
export function makeHarbour(){
  // Extent of the harbour basin and the stone around it.
  const claims=(x,y)=>within(x,y)&&(basinInside(x,y)>-20||deckAt(x,y)!=null);
  return {
    deck:deckAt,claims,inside:basinInside,
    // Stone under the wheels: the decks, and the paving that climbs to the coast road.
    paved(x,y){
      if(!within(x,y))return false;
      if(deckAt(x,y)!=null)return true;
      const m=molePath.locate(x,y);
      return m.end&&Math.abs(lineOffset(moleKnots,x,y))<mole.half&&shoreline(y)-x<apronInland+.3&&m.d<6;
    },
    // A car in the water is brought back onto the stone it left.
    rescue(car){
      if(car.z>-.45||!claims(car.x,car.y)||deckAt(car.x,car.y)!=null)return null;
      let best=Infinity,spot=null;
      for(const {path,from,to} of refuges){
        const s=clamp(path.locate(car.x,car.y).s,from,to),p=path.at(s),d=Math.hypot(p.x-car.x,p.y-car.y);
        if(d>=best)continue;
        // Facing the way it was going along the line.
        const ahead=Math.sin(car.angle)*p.tx+Math.cos(car.angle)*p.ty>=0?1:-1;
        best=d;spot={x:p.x,y:p.y,angle:Math.atan2(ahead*p.tx,ahead*p.ty)};
      }
      return spot;
    },
    // For a vehicle that floats (a boat). water(x,y,bed): the water at a place, or null where
    // there is none to float on: on stone and timber, on the rock armour, on the beach, and
    // away from the harbour (beyond its box of 636..800 by -66..128 the open sea has its own
    // rule; inside it the sea round the mole and before the mouth is covered). bed is the ground's height
    // there (route.ground), if the caller has it; without it the dredged depth is assumed.
    // level: the water's height (the basin has no tide: 0); depth: metres of water; basin:
    // inside the basin (calm) or outside (the open sea's swell); shelter: 0..1, how much of
    // the swell the mole keeps off.
    water(x,y,bed){
      if(!within(x,y))return null;
      const deck=deckAt(x,y);
      // (The slipway runs on under the water: a boat floats over its foot.)
      if((deck!=null&&deck>-.3)||harbourArmour(x,y))return null;
      const floor=deck!=null?deck:bed!=null?bed:-2.2;
      if(floor>-.3)return null;
      return {level:0,depth:-floor,basin:basinInside(x,y)>0,shelter:harbourShelter(x,y)};
    },
    // solid(x,y,r,keel): what a hull of radius r touches, or null in open water.
    // Omit keel for a plan view, irrespective of height.
    // 'wall' (quay, mole, pier and their heads), 'slip' (the slipway above the water),
    // 'jetty', 'rock' (the armour), 'hull' (a moored boat), 'buoy', 'pile' (a jetty's pile).
    solid(x,y,r=0,keel=-Infinity){
      const here=(px,py)=>{
        const part=partAt(px,py);
        if(part){
          const deck=deckAt(px,py);
          if(deck>-.3&&keel<deck)return part==='jetty'||part==='slip'?part:'wall';
        }
        return harbourArmour(px,py,keel)?'rock':null;
      };
      let hit=here(x,y);
      for(let k=0;!hit&&r>0&&k<8;k++)hit=here(x+r*Math.cos(k*Math.PI/4),y+r*Math.sin(k*Math.PI/4));
      if(hit)return hit;
      for(const h of harbourHazards){
        if(!overlapsHeight(h,keel,Infinity))continue;
        const ex=h.x1-h.x0,ey=h.y1-h.y0,l=ex*ex+ey*ey,t=l?clamp(((x-h.x0)*ex+(y-h.y0)*ey)/l,0,1):0;
        if(Math.hypot(x-h.x0-ex*t,y-h.y0-ey*t)<h.r+r)return h.kind;
      }
      return null;
    },
    // The moored hulls (capsules along the keel), the buoys and the jetties' piles: {kind,x0,y0,x1,y1,r}.
    // The builder also enters them among the world's obstacles (route.obstacles).
    get hazards(){return harbourHazards},
    // Where the scenery of the coast gives way: 1 on the harbour's ground, fading out around it.
    cover(x,y){
      if(!within(x,y))return 0;
      const d=shoreline(y)-x;
      if(d>apronInland+10)return 0;
      return (1-smooth((d-apronInland-2)/8))*(1-smooth(harbourSpan(x,y)/8));
    },
    // Paved ground, where no grass grows under or between the stones.
    paving(x,y){
      if(!within(x,y))return 0;
      const d=shoreline(y)-x;
      if(d>apronInland+1.5||d<-12)return 0;
      return lineOffset(moleKnots,x,y)<=mole.half+mole.parapet+2&&lineOffset(pierKnots,x,y)>=-(pier.half+pier.parapet+2)?1:0;
    },
  };
}
// The harbour for the HUD and the maps: the quay, the strip of the coast road behind it, and the piers.
export function inHarbour(x,y){
  if(!within(x,y))return false;
  // The stone and the basin; the coast road beside the quay stays Costa Clara.
  return partAt(x,y)!=null||basinInside(x,y)>0;
}

// ---- Shader ----
const f=v=>v.toFixed(2);
// Both stages, before the sea (sea.js): the basin's outline and the lee of the mole.
export const harbourBasinShader=`
const vec2 harbourRim[${basinRim.length}]=vec2[${basinRim.length}](${basinRim.map(p=>`vec2(${f(p[0])},${f(p[1])})`).join(',')});
// Metres inside the harbour basin (negative outside), as basinInside in harbour.js.
float harbourInside(vec2 p){
  if(p.x<${f(rimBox[0])}||p.x>${f(rimBox[1])}||p.y<${f(rimBox[2])}||p.y>${f(rimBox[3])})return -99.;
  float d=1e9,sgn=1.;
  for(int i=0,j=${basinRim.length-1};i<${basinRim.length};j=i,i++){
    vec2 e=harbourRim[j]-harbourRim[i],w=p-harbourRim[i];
    vec2 b=w-e*clamp(dot(w,e)/dot(e,e),0.,1.);
    d=min(d,dot(b,b));
    bvec3 c=bvec3(p.y>=harbourRim[i].y,p.y<harbourRim[j].y,e.x*w.y>e.y*w.x);
    if(all(c)||all(not(c)))sgn=-sgn;
  }
  return -sgn*sqrt(d);
}
// 0..1: how much of the swell the mole keeps off the water here (harbourShelter in harbour.js).
float harbourShelter(vec2 p){
  float d=harbourInside(p);
  if(d< -12.)return 0.;
  return smoothstep(-8.3,-1.,d)*(1.-.85*exp(-distance(p,vec2(${f(mouth[0])},${f(mouth[1])}))/16.));
}`;

// ---- Boats and buoys ----
// kind: trawler (the big one), fisher (decked, with a wheelhouse), sail (a small
// sloop), open (an open boat with an outboard) or row (a dinghy). x, y: the middle
// of the hull on the water; heading: where the bow points (0 = east,
// counter-clockwise). tie: the unit direction to the quay edge the boat is made
// fast to, how far away it is, and its height; a boat without one swings at a
// buoy off its bow. out: how far a rafted boat lies outside its neighbour.
const berth=(path,s,edge,side,len,beam,flip=false,out=0)=>{
  const p=path.at(s),gap=beam/2+.42+out,off=edge+side*gap;
  return {x:p.x+p.nx*off,y:p.y+p.ny*off,heading:Math.atan2(p.ty,p.tx)+(flip?Math.PI:0),len,beam,tie:{dx:-side*p.nx,dy:-side*p.ny,d:gap}};
};
// Alongside a jetty: u metres out from the quay, on its north (+1) or south (-1) side.
const atJetty=(j,u,side,len,beam,flip=false)=>{
  const p=facePath.at(j.s),gap=beam/2+.38,off=side*(j.half+gap);
  return {x:p.x+p.nx*u+p.tx*off,y:p.y+p.ny*u+p.ty*off,heading:Math.atan2(p.ny,p.nx)+(flip?Math.PI:0),len,beam,
    tie:{dx:-side*p.tx,dy:-side*p.ty,d:gap}};
};
// Faded paint: navy, oxide red, bottle green, off-white, sky blue, ochre, grey.
const navy='27405f',oxide='8a3a2c',bottle='2f5a48',white='e6e1d4',sky='6d93a8',ochre='c2a14e',grey='7c8587',black='2b2e30';
const swing=(x,y,heading,len,beam,kind='open')=>({kind,x,y,heading,len,beam});
export const harbourBoats=[
  // Along the mole: the big boat, and two fishing boats further out.
  {kind:'trawler',...berth(molePath,68,-mole.half,-1,11.6,3.9),hull:navy,trim:white,accent:oxide,house:white,top:moleLevel,name:'ESTRELLA DEL MAR',lit:true},
  {kind:'fisher',...berth(molePath,124,-mole.half,-1,7.4,2.6,true),hull:oxide,trim:white,accent:navy,house:'d9dcd6',top:moleLevel,name:'CARMEN'},
  {kind:'fisher',...berth(molePath,160,-mole.half,-1,8.0,2.8),hull:bottle,trim:white,accent:ochre,house:white,top:moleLevel,name:'SAN TELMO',lit:true},
  // At the quay: two rafted pairs, a dinghy, and a fishing boat under the crane.
  {kind:'row',...berth(facePath,11,0,1,3.4,1.35),hull:bottle,trim:white,accent:white,top:quayLevel},
  {kind:'open',...berth(facePath,24,0,1,4.8,1.8),hull:sky,trim:white,accent:oxide,top:quayLevel},
  {kind:'row',...berth(facePath,24.6,0,1,3.3,1.3,true,2.2),hull:white,trim:oxide,accent:oxide,top:quayLevel},
  {kind:'fisher',...berth(facePath,40,0,1,6.4,2.35,true),hull:white,trim:navy,accent:oxide,house:white,top:quayLevel,name:'LUCIA',lit:true},
  {kind:'open',...berth(facePath,39.3,0,1,4.4,1.7,false,2.75),hull:oxide,trim:white,accent:navy,top:quayLevel},
  {kind:'fisher',...berth(facePath,109.5,0,1,7.0,2.5),hull:navy,trim:ochre,accent:white,house:white,top:quayLevel,name:'VIRGEN DEL CARMEN',lit:true},
  // The south jetty.
  {kind:'open',...atJetty(jetties[0],6.6,1,4.6,1.75),hull:ochre,trim:black,accent:white,top:quayLevel},
  {kind:'sail',...atJetty(jetties[0],14.4,1,6.4,2.15,true),hull:white,trim:navy,accent:navy,top:quayLevel},
  {kind:'open',...atJetty(jetties[0],21.6,1,4.4,1.7,true),hull:grey,trim:white,accent:oxide,top:quayLevel},
  {kind:'open',...atJetty(jetties[0],7.6,-1,5.0,1.85,true),hull:bottle,trim:white,accent:ochre,top:quayLevel},
  {kind:'sail',...atJetty(jetties[0],16.6,-1,7.0,2.3),hull:oxide,trim:white,accent:white,top:quayLevel},
  // The north jetty.
  {kind:'fisher',...atJetty(jetties[1],7.6,1,6.2,2.3,true),hull:white,trim:oxide,accent:navy,house:white,top:quayLevel,name:'PALOMA'},
  {kind:'open',...atJetty(jetties[1],17.4,1,5.0,1.85),hull:navy,trim:white,accent:white,top:quayLevel},
  {kind:'row',...atJetty(jetties[1],5.6,-1,3.4,1.35),hull:sky,trim:white,accent:white,top:quayLevel},
  {kind:'sail',...atJetty(jetties[1],13.2,-1,6.6,2.2,true),hull:navy,trim:white,accent:ochre,top:quayLevel,lit:true},
  {kind:'open',...atJetty(jetties[1],21,-1,4.2,1.65),hull:white,trim:bottle,accent:bottle,top:quayLevel},
  // Small boats on moorings in the corner between the quay and the mole; they lie to the wind.
  {...swing(704,-18,3.62,4.4,1.7),hull:white,trim:navy,accent:navy},
  {...swing(714.5,-9.5,3.48,3.3,1.3,'row'),hull:oxide,trim:white,accent:white},
  {...swing(726,-17,3.7,5.0,1.85),hull:bottle,trim:white,accent:oxide},
  {...swing(736.5,-7.5,3.55,6.0,2.05,'sail'),hull:sky,trim:white,accent:ochre},
  {...swing(724.5,-1.5,3.42,4.2,1.65),hull:ochre,trim:white,accent:navy},
];
// kind: mooring (a ball), red (a can) and green (a cone) mark the channel to the mouth.
const bowBuoy=b=>({kind:'mooring',x:b.x+Math.cos(b.heading)*(b.len/2+2.4),y:b.y+Math.sin(b.heading)*(b.len/2+2.4)});
export const harbourBuoys=[
  ...harbourBoats.filter(b=>!b.tie).map(bowBuoy),
  {kind:'red',x:mouth[0]+.8*26+.6*8,y:mouth[1]+.6*26-.8*8},{kind:'green',x:mouth[0]+.8*26-.6*8,y:mouth[1]+.6*26+.8*8},
];
// What stands in the water, for whatever else floats there (makeHarbour().solid): each
// moored hull as a capsule along its keel, the buoys, and the piles of the jetties.
export const harbourHazards=[
  // The main hull and cabin form one capsule. Exclude thin masts and aerials.
  ...harbourBoats.map(b=>{
    const h=Math.max(0,b.len/2-b.beam/2),c=Math.cos(b.heading),s=Math.sin(b.heading);
    const [draft,top]={trawler:[1.25,4.2],fisher:[.95,3.1],sail:[1.05,1.65],open:[.4,.85],row:[.25,.65]}[b.kind];
    return {kind:'hull',bottom:-draft,top,x0:b.x-c*h,y0:b.y-s*h,x1:b.x+c*h,y1:b.y+s*h,r:b.beam/2};
  }),
  ...harbourBuoys.map(b=>({kind:'buoy',bottom:-.5,top:b.kind==='mooring'?.5:2.6,x0:b.x,y0:b.y,x1:b.x,y1:b.y,r:b.kind==='mooring'?.35:.6})),
  ...jetties.flatMap(j=>{
    const p=facePath.at(j.s),piles=[];
    for(let u=1.6;u<j.len+.5;u+=3.3)for(const side of [-1,1]){
      const e=Math.min(u,j.len-.15),o=side*(j.half+.16),x=p.x+p.nx*e+p.tx*o,y=p.y+p.ny*e+p.ty*o;
      piles.push({kind:'pile',x0:x,y0:y,x1:x,y1:y,r:.16,bottom:-2.2,top:quayLevel+.42});
    }
    return piles;
  }),
];
// The poses the shader moves them by: [x, y, heading, phase]; boats first, then buoys.
export const harbourFloats=[...harbourBoats,...harbourBuoys].map((b,i)=>[b.x,b.y,b.heading??0,(i*2.399)%6.283]);

// ---- What stands on the quay ----
// Stations along the quay face, metres back from its edge. The quay from its edge
// inland: the coping, a working strip of setts with what is in use, a lane of
// 6.5 m that stays clear, and the sheds along the back.
export const quayPlan={strip:6,lane:[6.6,13.1],lamps:6.15};
// The harbour master's hut, the fishermen's stores (a terrace of gabled sheds, their
// doors to the quay), the open fish hall and the boat hauled out beside the slipway.
export const harbourHut={s:73,back:17,halfLength:3.2,halfWidth:2.1};
export const harbourStores={s:[32,36.2,40.4,44.6,48.8],back:18.7,halfWidth:2.1,halfDepth:3,doors:['3f6a8c','8a3a2c','2f5a48','c2a14e','5d6b70']};
export const harbourHall={s:105,back:18.6,halfLength:7,halfDepth:3.9};
export const hauledBoat={s:139,back:16,len:7.6,beam:2.7};
const boxOf=(s,back,halfAlong,halfDeep,height)=>{const p=quayPoint(s,back);return {x:p.x,y:p.y,tx:p.tx,ty:p.ty,nx:p.nx,ny:p.ny,halfAlong,halfDeep,height}};
// Their footprints (centre, the quay's direction, half sizes along and across it, height above the quay).
export const harbourBuildings=[
  {name:'hut',...boxOf(harbourHut.s,harbourHut.back,harbourHut.halfLength,harbourHut.halfWidth,3.9)},
  ...harbourStores.s.map((s,i)=>({name:'store'+i,...boxOf(s,harbourStores.back,harbourStores.halfWidth,harbourStores.halfDepth,4.1)})),
  {name:'hall',...boxOf(harbourHall.s,harbourHall.back,harbourHall.halfLength,harbourHall.halfDepth,5.2)},
];

// ---- Shader ----
// The splats the shader moves or lights share one material, harbour. Its fraction
// holds a kind and a payload: (64 kind + payload) / 512, payload 0..63.
//   0  afloat: a soft part of a boat or a buoy; the payload is its number in harbourFloats
//   1  afloat and hard-edged: a plank, a pane, a board (a flat rectangle like a castle stone)
//   2  mirror: a piece of what stands by the water, laid on the water where the eye sees
//      its mirror image; payload 16 and more: a piece of a lamp's streak, in its own colour
//   3  surf on the rock armour; payload below 32 a surge, from 32 spray; its fraction a seed
//   4  a lamp or a lit window: shown and shining when the lamps are on
//   5  a lamp afloat (a cabin window, a masthead light); 6 the same, flashing (a buoy)
//   7  afloat, hard-edged and round (a disc: a buoy's top, a porthole, a life ring's face)
// Kinds from 2 cast no sun shadow (render.js).
export const harbourCode=(kind,payload)=>(64*kind+payload)/512;
export const harbourKinds={afloat:0,plank:1,mirror:2,surf:3,lamp:4,lampAfloat:5,flash:6,disc:7};
// The lanterns: cast-iron posts with a glazed head on top; a ladder bar under the head lies
// along (dx, dy). The builder stands them up; the shader lights the stone under them when
// they are on. Heights above the foot: the ladder bar, the floor of the head, the light.
export const lampShape={bar:3.22,head:3.78,light:4.05};
const lampAt=(x,y,z,dx,dy)=>({x,y,z,dx,dy,lx:x,ly:y,lz:z+lampShape.light});
export const harbourLamps=[
  ...[14,40,66,92,118,144,170].map(s=>{const p=molePath.at(s),o=mole.half-.45;return lampAt(p.x+p.nx*o,p.y+p.ny*o,moleHeight(s),-p.nx,-p.ny)}),
  ...[20,95].map(deg=>{const a=deg*Math.PI/180,r=mole.head-mole.parapet-.45;return lampAt(lighthouseAt.x+r*Math.cos(a),lighthouseAt.y+r*Math.sin(a),moleLevel,-Math.cos(a),-Math.sin(a))}),
  ...[20,54,84,116,141].map(s=>{const p=quayPoint(s,quayPlan.lamps);return lampAt(p.x,p.y,quayLevel,p.nx,p.ny)}),
  (()=>{const p=pierPath.at(38),o=pier.half-.5;return lampAt(p.x-p.nx*o,p.y-p.ny*o,quayLevel,p.nx,p.ny)})(),
];
// Lamps on walls (no post: the builder hangs them): small lanterns beside the hut's door
// and on the stores, enamel shades under the roof of the fish hall.
const wallLamp=(s,back,z)=>{const p=quayPoint(s,back);return {lx:p.x,ly:p.y,lz:quayLevel+z}};
export const hutLamp=wallLamp(harbourHut.s-2.3,harbourHut.back-harbourHut.halfWidth-.3,1.98);
export const wallLamps=[hutLamp,wallLamp(harbourStores.s[1]+2.1,harbourStores.back-harbourStores.halfDepth-.3,2),
  wallLamp(harbourStores.s[3]+2.1,harbourStores.back-harbourStores.halfDepth-.3,2),
  wallLamp(harbourHall.s-3.4,harbourHall.back-harbourHall.halfDepth+.6,2.95),wallLamp(harbourHall.s+3.4,harbourHall.back-harbourHall.halfDepth+.6,2.95)];
// Where a thunderstorm's sea breaks over the mole: a handful of places, each with its own
// rhythm, so that two or three plumes stand at any moment. s: metres along the mole's
// seaward armour (from its start at 9 m) or along the head's; strength 0..1 (the outer bend
// and the head take the most).
export const harbourPlumes=[
  ...[[33,.35],[57,.45],[79,.85],[93,1],[109,.6],[125,.55],[139,.9],[157,.5],[175,.6]].map(([s,strength])=>({on:'mole',s,strength})),
  {on:'head',s:9,strength:1},{on:'head',s:21,strength:.85},
].map((p,i)=>{const period=7.5+(i*2.39)%4;return {...p,index:i,period,phase:period*((i*.618+.13)%1)}});
export const harbourShader=`
// How far the lamps are on: at night, in a thunderstorm and from dusk.
float harbourDark(){return max(float(night),max(storm.x,smoothstep(.17,.11,normalize(sunDirection).z)));}
int harbourKind(float code){return int(fract(code)*512.+.01)/64;}
// The corners of a hard-edged splat (as a castle stone's), or -1 for a soft one.
// A lit window afloat (lampAfloat with 32 added to its boat's number) is a pane.
float harbourCorners(float code){
  float c=fract(code)*512.+.01;
  int kind=int(c)/64;
  return kind==1?.93:kind==7?0.:kind==5&&c-320.>=32.?.9:-1.;
}
// The harbour's stone: its plates are solid (shapeStone in castle.js).
bool harbourRegion(vec2 at){return at.x>630.&&at.x<805.&&at.y> -75.&&at.y<135.;}
// A splat's say in the colour where several lie in one another (blendWeight): a plank
// with 32 added to its boat's number is an underlay, and so is a mirror image on the
// water (a hull afloat in it keeps its own colour); spray and foam are thin.
float harbourWeight(float code){
  float c=fract(code)*512.+.01;
  int kind=int(c)/64;
  float payload=c-64.*float(kind);
  return (kind<=1&&payload>=32.)||(kind==2&&payload<16.)?.05:kind==3?(payload>=32.?16.:9.):1.;
}
`;
