// Bridges over the inland waters, and the decks a car can stand on above the ground.
//
// A bridge is a straight deck from a to b with a height profile. The lane that crosses it
// (side-roads.js) runs straight through a and b; its grade is pinned to the deck there
// (world.js), so the approaches climb to the deck's ends, while the ground between the
// abutments stays the river bed: the boat passes under, the car drives over.
//   bridgeDeck(x, y)        height of the deck over a place, or null
//   bridgeKeep(x, y)        0 between the abutments (no road embankment there) .. 1 away from them
//   makeDecks()             route.decks: what the physics and the traffic ask
// The splats of the bridges are built by addBridges (stone and timber) and by
// suspension-bridge.js (the Puente de la Ría).
import {clamp} from './cloud.js';
import {smooth} from './regions.js';
import {pierDeck} from './promenade-plan.js';
import {waterPlan} from './waters.js';

function deck(spec){
  const [ax,ay]=spec.a,[bx,by]=spec.b,length=Math.hypot(bx-ax,by-ay),tx=(bx-ax)/length,ty=(by-ay)/length;
  return {...spec,length,tx,ty,
    // Along and across the deck: u from a towards b, v to the left of that direction.
    local:(x,y)=>[(x-ax)*tx+(y-ay)*ty,-(x-ax)*ty+(y-ay)*tx],
    world:(u,v=0)=>[ax+u*tx-v*ty,ay+u*ty+v*tx]};
}
const riverLevelAt=(x,y)=>{
  // Level of the river where the bridge crosses: the nearest station of the centre line.
  const c=waterPlan.river;let best=Infinity,at=0;
  for(let i=0;i<c.X.length;i++){const d=(c.X[i]-x)**2+(c.Y[i]-y)**2;if(d<best){best=d;at=i}}
  return c.value('L',at);
};
// The Puente de la Ría: the coast road's bridge over the mouth of the estuary. 500 m between
// its anchorages: a main span of 300 m between two towers in the water and two side spans of
// 100 m. The deck is cambered: 10.8 m at its ends, 16.6 m at mid-span.
export const greatBridge=deck({name:'Puente de la Ría',kind:'suspension',a:[612,-975],b:[612,-1475],half:5.4,road:3.6,
  towers:[100,400],abutments:[12,488],ends:10.8,crown:16.6,ramp:.05,
  z(u){const t=2*u/500-1;return 10.8+5.8*(1-t*t)}});
// The Puente Viejo: three stone arches carry the Camino de la Ribera over the lower river.
const oldLevel=riverLevelAt(5,-1201);
export const oldBridge=deck({name:'Puente Viejo',kind:'arch',a:[5,-1228],b:[5,-1174],half:2.6,road:2.25,level:oldLevel,
  // Piers at these distances along the deck, the arches between them and the abutments.
  piers:[17.2,36.8],abutments:[5.2,48.8],ramp:.07,
  z(u){const t=2*u/54-1;return oldLevel+4.25+.85*(1-t*t)},
  // The clear openings of the three segmental arches along the deck (bridge-works.js builds
  // them): they spring 0.45 m above the river; the crown lies 0.85 m under the road.
  arches:[[5.3,16],[18.4,35.6],[38,48.7]],
  // The arch over u: centre, half span, radius, height of the circle's centre, springing.
  arch(u){
    for(const [from,to] of this.arches)if(u>from&&u<to){
      const c=(from+to)/2,half=(to-from)/2,spring=oldLevel+.45,rise=this.z(c)-.85-spring,R=(half*half+rise*rise)/(2*rise);
      return {c,half,R,z0:spring+rise-R,spring};
    }
    return null;
  },
  // The underside of the bridge over u: the arch's soffit, or null where a pier or an abutment stands.
  soffit(u){const a=this.arch(u);return a?a.z0+Math.sqrt(a.R*a.R-(u-a.c)*(u-a.c)):null}});
// Landings: the jetty of the lake and the pier of the tarn carry a car as well.
// (It starts on the shore where the ground has its height, so a car rolls onto it without a step.)
export const lakeJetty=deck({name:'Embarcadero del Lago',kind:'jetty',a:[-565.4,-1021.5],b:[-570,-1063],half:1.5,road:1.5,z:()=>5.85});
// Its head lies on the low shore north of the tarn's eastern point, where the ground is the deck's height.
export const tarnJetty=deck({name:'Muelle de la Laguna',kind:'jetty',a:[-2029.54,1358.23],b:[-2043.54,1362.23],half:1.2,road:1.2,z:()=>17.8});
export const bridges=[greatBridge,oldBridge],landings=[lakeJetty,tarnJetty],decks=[...bridges,...landings];

// The deck over (x, y): its height, or null. `margin` widens the deck sideways.
export function bridgeDeck(x,y,margin=0){
  for(const d of decks){
    if(Math.abs(x-(d.a[0]+d.b[0])*.5)>d.length*.5+8||Math.abs(y-(d.a[1]+d.b[1])*.5)>d.length*.5+8)continue;
    const [u,v]=d.local(x,y);
    if(u>=0&&u<=d.length&&Math.abs(v)<=d.half+margin)return d.z(u);
  }
  return null;
}
// The height the lane has at (x, y) because of a bridge: the deck on it, and before and
// behind it the approach, which climbs to the deck's end at an even grade wherever the
// ground (its height there is `ground`) lies lower. Null elsewhere.
export function bridgeGrade(x,y,ground){
  const top=bridgeDeck(x,y);
  if(top!==null)return top;
  for(const d of bridges){
    // Only the bridge's own lane: a cone that opens behind each end.
    const [u,v]=d.local(x,y),along=u<0?-u:u-d.length,out=Math.hypot(along,v);
    if(along<=0||out>260||Math.abs(v)>8+.25*along)continue;
    const z=d.z(u<0?0:d.length)-d.ramp*out;
    if(z>ground+.25)return z;
  }
  // The road to the great bridge leaves the coast road on a ramp of 6 %.
  const t=clamp(((x-lead.a[0])*lead.tx+(y-lead.a[1])*lead.ty)/lead.length,0,1);
  if(Math.hypot(x-lead.a[0]-t*lead.length*lead.tx,y-lead.a[1]-t*lead.length*lead.ty)<9){
    const z=lead.z-lead.slope*Math.hypot(x-lead.a[0],y-lead.a[1]);
    if(z>ground+.25)return z;
  }
  return null;
}
const lead={a:[680,-650],z:7.9,slope:.06,length:170,tx:-.2425,ty:-.9701};
// Between the abutments of a bridge the road's embankment is left out: 0 there, 1 away from
// it. Beside the deck the fill ends in a cone, as round a real abutment.
export function bridgeKeep(x,y){
  let keep=1;
  for(const d of bridges){
    if(Math.abs(x-(d.a[0]+d.b[0])*.5)>d.length*.5+70||Math.abs(y-(d.a[1]+d.b[1])*.5)>d.length*.5+70)continue;
    // The fill ends at the faces of the abutments, under the deck.
    // Beside the deck it draws back a little, as the cone of fill round an abutment does.
    const [u,v]=d.local(x,y),beside=Math.max(0,Math.abs(v)-d.half);
    if(beside>62)continue;
    const past=Math.min(u-d.abutments[0],d.abutments[1]-u)+Math.min(.7*beside,8);
    keep=Math.min(keep,Math.max(smooth(-past/1.2),smooth((beside-52)/10)));
  }
  return keep;
}
// route.decks. A car that is up on a deck stands on it; one that is below drives under it.
export function makeDecks(){
  const result={list:decks,
    height:(x,y)=>pierDeck(x,y)??bridgeDeck(x,y),
    ground(x,y,ground,z){
      const top=result.height(x,y);
      return top!==null&&top>ground&&!(z<top-1.4)?top:ground;
    }};
  return result;
}
