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

export function makeHarbour(){
  // The harbour's water and stone: there the old rule of the open beach (back to
  // the last dry place once the car is six metres out) gives way to rescue().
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
// kind: fisher (decked, with a wheelhouse), sail (a small sloop), open (an open
// boat with an outboard) or row (a dinghy). x, y: the middle of the hull on the
// water; heading: where the bow points (0 = east, counter-clockwise). tie: the
// unit direction to the quay edge the boat is made fast to, how far away it is,
// and its height; a boat without one swings at a buoy off its bow.
const berth=(path,s,edge,side,len,beam,flip=false)=>{
  const p=path.at(s),gap=beam/2+.42,off=edge+side*gap;
  return {x:p.x+p.nx*off,y:p.y+p.ny*off,heading:Math.atan2(p.ty,p.tx)+(flip?Math.PI:0),len,beam,tie:{dx:-side*p.nx,dy:-side*p.ny,d:gap}};
};
// Alongside a jetty: u metres out from the quay, on its north (+1) or south (-1) side.
const atJetty=(j,u,side,len,beam,flip=false)=>{
  const p=facePath.at(j.s),gap=beam/2+.38,off=side*(j.half+gap);
  return {x:p.x+p.nx*u+p.tx*off,y:p.y+p.ny*u+p.ty*off,heading:Math.atan2(p.ny,p.nx)+(flip?Math.PI:0),len,beam,
    tie:{dx:-side*p.tx,dy:-side*p.ty,d:gap}};
};
export const harbourBoats=[
  {kind:'fisher',...berth(molePath,86,-mole.half,-1,8.6,2.9),hull:'1d3b63',trim:'efe9dc',accent:'c9a23c',house:'efe9dc',top:moleLevel},
  {kind:'fisher',...berth(molePath,121,-mole.half,-1,7.4,2.6,true),hull:'a8392c',trim:'f0ead9',accent:'24364f',house:'d9e2e4',top:moleLevel},
  {kind:'fisher',...berth(molePath,160,-mole.half,-1,8.0,2.8),hull:'2c6a52',trim:'f2edd8',accent:'d9b23a',house:'f2edd8',top:moleLevel},
  {kind:'sail',...atJetty(jetties[0],14.5,1,6.4,2.15,true),hull:'f1eee6',trim:'2b4f7a',accent:'2b4f7a',top:quayLevel},
  {kind:'open',...atJetty(jetties[0],8,-1,4.6,1.75),hull:'6fa7c9',trim:'f1ede1',accent:'b3402f',top:quayLevel},
  {kind:'open',...atJetty(jetties[0],19,-1,5.0,1.85,true),hull:'e0b63c',trim:'2f3d4c',accent:'f1ede1',top:quayLevel},
  {kind:'sail',...atJetty(jetties[1],14,-1,7.0,2.3),hull:'7e2f33',trim:'efe6cf',accent:'efe6cf',top:quayLevel},
  {kind:'fisher',...atJetty(jetties[1],12.5,1,6.2,2.3,true),hull:'f0ece2',trim:'e07a2b',accent:'2e5d86',house:'f0ece2',top:quayLevel},
  {kind:'row',...berth(facePath,27,0,1,3.4,1.35),hull:'3f7d58',trim:'efe9d6',accent:'efe9d6',top:quayLevel},
  {kind:'open',...berth(facePath,43,0,1,4.4,1.7,true),hull:'c94a3a',trim:'f2eee4',accent:'2d4a66',top:quayLevel},
  {kind:'sail',x:737,y:33,heading:3.75,len:6.0,beam:2.05,hull:'2f5f8f',trim:'f3efe6',accent:'c8a13b'},
  {kind:'row',x:723,y:-7,heading:.6,len:3.2,beam:1.3,hull:'e8e2d2',trim:'9b3a30',accent:'9b3a30'},
];
// kind: mooring (a ball), red (a can) and green (a cone) mark the channel to the mouth.
const bowBuoy=b=>({kind:'mooring',x:b.x+Math.cos(b.heading)*(b.len/2+2.6),y:b.y+Math.sin(b.heading)*(b.len/2+2.6)});
export const harbourBuoys=[
  bowBuoy(harbourBoats[10]),bowBuoy(harbourBoats[11]),
  {kind:'mooring',x:744,y:8},{kind:'mooring',x:726,y:62},
  {kind:'red',x:mouth[0]+.8*26+.6*8,y:mouth[1]+.6*26-.8*8},{kind:'green',x:mouth[0]+.8*26-.6*8,y:mouth[1]+.6*26+.8*8},
];
// The poses the shader moves them by: [x, y, heading, phase]; boats first, then buoys.
export const harbourFloats=[...harbourBoats,...harbourBuoys].map((b,i)=>[b.x,b.y,b.heading??0,(i*2.399)%6.283]);

// ---- Shader ----
// The splats the shader moves share one material, harbour. Its fraction holds a
// kind and a payload: (32 kind + payload) / 128, payload 0..32.
//   0  afloat: a boat or a buoy; the payload is its number in harbourFloats
//   1  mirror: a piece of what stands by the water, laid on the water where the eye
//      sees its mirror image; payload 16 and more: a lamp, shown at night in its own colour
//   2  surf on the rock armour; payload below 16 a surge, from 16 spray; its fraction a seed
export const harbourCode=(kind,payload)=>(32*kind+payload)/128;
export const harbourKinds={afloat:0,mirror:1,surf:2};
// Vertex stage, after the sea and its light (sea.js).
// The lamps: iron posts with a swan neck whose lantern hangs out along (dx, dy).
// The builder stands them up; the shader lights the stone under them at night.
const lampAt=(x,y,z,dx,dy,h=4.6)=>({x,y,z,dx,dy,h,lx:x+dx*.841,ly:y+dy*.841,lz:z+h+.533});
export const harbourHut={s:73,back:14.5,halfLength:3.2,halfWidth:2.1};
export const harbourLamps=[
  ...[14,40,66,92,118,144,170].map(s=>{const p=molePath.at(s),o=mole.half-.45;return lampAt(p.x+p.nx*o,p.y+p.ny*o,moleHeight(s),-p.nx,-p.ny)}),
  ...[20,95].map(deg=>{const a=deg*Math.PI/180,r=mole.head-mole.parapet-.45;return lampAt(lighthouseAt.x+r*Math.cos(a),lighthouseAt.y+r*Math.sin(a),moleLevel,-Math.cos(a),-Math.sin(a))}),
  ...[22,50,79,108,141].map(s=>{const p=quayPoint(s,8.6);return lampAt(p.x,p.y,quayLevel,p.nx,p.ny)}),
  (()=>{const p=pierPath.at(38),o=pier.half-.4;return lampAt(p.x-p.nx*o,p.y-p.ny*o,quayLevel,p.nx,p.ny,4)})(),
];
// The lamp over the hut's door (no post: the builder hangs it on the wall).
export const hutLamp=(()=>{const p=quayPoint(harbourHut.s,harbourHut.back),u=-1.2,v=-harbourHut.halfWidth-.22;return {lx:p.x+p.tx*u-p.nx*v,ly:p.y+p.ty*u-p.ny*v,lz:quayLevel+2.4}})();
const lampLights=[...harbourLamps,hutLamp];
export const harbourLighting=`
const vec3 harbourLamps[${lampLights.length}]=vec3[${lampLights.length}](${lampLights.map(l=>`vec3(${l.lx.toFixed(2)},${l.ly.toFixed(2)},${l.lz.toFixed(2)})`).join(',')});
// The warm light of the harbour's lamps on what lies under them (night).
vec3 harbourIllumination(vec3 at){
  if(at.x<636.||at.x>792.||at.y< -66.||at.y>124.||at.z>8.)return vec3(0);
  vec3 light=vec3(0);
  for(int i=0;i<${lampLights.length};i++){
    vec3 r=at-harbourLamps[i];
    float down=-r.z,d2=dot(r.xy,r.xy);
    if(down< -.4||d2>225.)continue;
    light+=vec3(1.,.79,.52)*exp2(-.012*d2)*smoothstep(-.4,1.8,down)/(1.+d2*.04);
  }
  return light;
}`;

export const harbourShader=`
const vec4 harbourFloats[${harbourFloats.length}]=vec4[${harbourFloats.length}](${harbourFloats.map(p=>`vec4(${p.map(v=>v.toFixed(3)).join(',')})`).join(',')});
bool harbourLamp(float code){float c=fract(code);return c>=${f(harbourCode(1,16))}&&c<${f(harbourCode(2,0))};}
void placeHarbour(inout vec4 p,inout vec4 s,inout vec4 q,float code,inout vec3 color){
  float c=code*128.+.001;
  int kind=int(c)/32;
  float payload=c-32.*float(kind);
  if(kind==0){
    // Afloat: the hull rides the water under it, leans with its slope and rolls a little
    // by itself; more in a thunderstorm.
    vec4 pose=harbourFloats[min(int(payload),${harbourFloats.length-1})];
    vec2 shift;float whitecap;
    vec4 sea=seaSurface(pose.xy,1.6,shift,whitecap);
    float lively=1.+1.6*storm.x,t=seconds,ph=pose.w;
    vec2 bow=vec2(cos(pose.z),sin(pose.z)),beam=vec2(-bow.y,bow.x);
    float roll=lively*(.032*sin(t*1.21+ph)+.014*sin(t*.67+2.3*ph)),pitch=lively*.012*sin(t*.93+1.7*ph);
    vec3 axis=vec3(bow*roll+beam*pitch,0.)+.8*vec3(sea.z,-sea.y,0.);
    float angle=length(axis);
    vec3 pivot=vec3(pose.xy,.12);
    if(angle>.00001){
      vec4 turn=vec4(cos(.5*angle),sin(.5*angle)*axis/angle);
      p.xyz=pivot+rotateQ(p.xyz-pivot,turn);
      q=vec4(turn.x*q.x-dot(turn.yzw,q.yzw),turn.x*q.yzw+q.x*turn.yzw+cross(turn.yzw,q.yzw));
    }
    p.z+=sea.x+.02*lively*sin(t*1.07+2.9*ph);
  }else if(kind==1){
    // A mirror image: the point at height h above the water is seen in the water where
    // the sightline to its image below the surface crosses the surface. The splat is laid
    // flat there, drawn out towards the eye as the image of something upright is.
    float h=p.z,ez=eye.z;
    if(ez<.3||h<0.){p.w=0.;return;}
    float t=ez/(ez+h);
    vec2 D=p.xy-eye.xy;
    float reach=max(length(D),.01);
    vec2 at=eye.xy+D*t;
    float cosine=ez/length(vec3(D*t,ez));
    bool lamp=payload>=16.;
    float along=clamp(length(vec2(s.x*t,s.z*reach*t/(ez+h)))*(lamp?3.:1.),.04,16.);
    // Ripples break the image into slices that slide sideways; rain breaks it up more.
    float ripple=sin(at.x*2.3+at.y*1.1+seconds*1.7)*sin(at.y*2.9-at.x*.7+seconds*1.3);
    at+=vec2(-D.y,D.x)/reach*.07*ripple*(1.+2.5*storm.x);
    float turnTo=atan(D.y,D.x);
    p.xyz=vec3(at,.035);
    q=vec4(cos(.5*turnTo),0.,0.,sin(.5*turnTo));
    s.xyz=vec3(along,max(s.y*t,.03),.012);
    p.w*=smoothstep(-2.2,-1.2,harbourInside(at))*mix(.95,.42,smoothstep(.08,.7,cosine))*(1.-.55*storm.x)*(.8+.2*ripple);
    if(lamp)p.w*=float(night);
  }else{
    // Surf on the rock armour: each swell wave runs up the rocks as its crest arrives
    // and drains back (a surge), and throws spray where it hits. The splat's first axis
    // lies along the armour's foot, with the sea to its right.
    float seed=fract(payload/16.),offshore=-coastDistance(p.xy),psi=swellPhase(offshore,p.y);
    float amp=swellAmplitude(offshore,swellGroup(psi,p.y)).x*(1.-harbourShelter(p.xy));
    float yaw=2.*atan(q.w,q.x),u=fract(psi/6.2831853);
    vec2 inward=vec2(-sin(yaw),cos(yaw));
    float strength=smoothstep(.03,.18,amp);
    if(payload<16.){
      float v=fract(u+.1+.05*seed),run=v<.2?smoothstep(0.,.2,v):1.-smoothstep(.2,.8,v);
      p.xy+=inward*(.3+1.3*seed)*run;
      p.z=.1+(.3+1.9*amp)*(.4+.6*seed)*run;
      p.w*=smoothstep(.05,.3,run)*(.55+.45*seed)*strength;
      s.xyz*=1.+.8*run;
    }else{
      float tt=fract(u+.03+.06*seed)/.3;
      if(tt>=1.){p.w=0.;return;}
      p.z+=(.4+3.6*amp)*(.3+.7*seed)*sin(3.1416*min(1.,tt*1.1));
      p.xy+=inward*.7*tt+vec2(.8*(fract(seed*7.3)-.5),.8*(fract(seed*3.7)-.5))*tt;
      s.xyz*=1.+3.*tt;
      p.w*=.85*(1.-tt)*(1.-tt)*smoothstep(0.,.08,tt)*strength;
    }
    color*=1.+.9*storm.x;
  }
}`;
