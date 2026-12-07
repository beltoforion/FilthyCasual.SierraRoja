// The redesigned street of Puerto Sol's old town (src/buildings): every house stands on its
// ground along the sloping street, nothing in it floats, its windows open into its rooms,
// it keeps its budget of primitives, its lit windows light the pavement, the car collides
// with it and rain stops under its roof.
import assert from 'node:assert/strict';
import {makeCourse,makeLandscape} from '../src/world.js';
import {bakeWindowLight,windowCell} from '../src/window-light.js';
import {isBox} from '../src/engine/splat-format.js';
import {M} from '../src/materials.js';
import {Cloud} from '../src/cloud.js';
import {pilotSide,addOldTown} from '../src/buildings/old-town.js';
import {roomCode,roomBits,SURFACE} from '../src/buildings/house-shader.js';

const route=makeCourse(),land=makeLandscape(route);
const {lamps}=route.oldTown;
// The street once more in a cloud of its own: the land cloud is packed again after the
// town is built, so a house's place in it is not known.
const own=new Cloud(4096);
const houses=addOldTown(own,{rainShelters:[]},(x,y)=>route.surface(x,y),null,{lamps:[]},route.oldTown.footprints),d=own.data;
assert.deepEqual(houses.map(h=>[h.id,h.counts.total,h.base]),route.oldTown.houses.map(h=>[h.id,h.counts.total,h.base]),'derselbe Bau');

// ---- The street: both sides, more than 120 m, a family of different houses ----------
assert.ok(houses.length>=12&&houses.length<=24,'12 bis 24 Häuser');
const west=houses.filter(h=>h.id[0]==='W'),east=houses.filter(h=>h.id[0]==='E');
for(const side of [west,east]){
  const length=Math.max(...side.map(h=>h.y1))-Math.min(...side.map(h=>h.y0));
  assert.ok(length>=120,`Straßenseite ${length.toFixed(0)} m lang`);
}
assert.equal(new Set(houses.map(h=>h.id)).size,houses.length,'jedes Haus hat seinen Namen');
assert.ok(new Set(houses.map(h=>h.rooms.reduce((n,r)=>Math.max(n,r.level),0)+1)).size>=3,'zwei bis vier Geschosse');
assert.ok(new Set(houses.map(h=>Math.round(h.width*2))).size>=8,'verschiedene Breiten');
assert.ok(pilotSide(1,0,1)&&pilotSide(2,3,-1)&&!pilotSide(1,0,-1)&&!pilotSide(3,0,1),'nur die Startstraße');

// The old facade bays are gone from the footprints of the new houses.
for(const h of houses)for(const i of land.facades.instances)
  assert.ok(!(i.x>h.x0+.5&&i.x<h.x1-.5&&i.y>h.y0+.5&&i.y<h.y1-.5),`alte Fassade im neuen Haus ${h.id}`);

// ---- Budgets ---------------------------------------------------------------------------
let total=0,far=0,boxes=0;
for(const h of houses){
  const c=h.counts;
  assert.ok(c.total<=2500,`${h.id}: ${c.total} Primitive nah`);
  assert.ok(c.far<=250,`${h.id}: ${c.far} Primitive fern`);
  assert.ok(c.soft<=c.total*.3,`${h.id}: Quader tragen das Haus`);
  assert.equal(c.far+c.near+c.close,c.total);
  total+=c.total;far+=c.far;boxes+=c.boxes;
}
assert.ok(total<=32000,`die Straße: ${total} Primitive`);
assert.ok(far<=3600,`die Straße fern: ${far}`);
assert.ok(boxes>=total*.9,'Quader');

// ---- Geometry: the world box of every primitive ----------------------------------------
// The axes of a box as cloud.box stores them: a turn about the vertical, then the shortest
// tilt that brings the vertical to the stored gradient's normal.
function extent(k){
  const a=d[k+9],gx=d[k+12],gy=d[k+13],g=Math.hypot(gx,gy);
  let X=[Math.cos(a),Math.sin(a),0],Y=[-Math.sin(a),Math.cos(a),0],Z=[0,0,1];
  if(g>1e-6){
    const len=Math.hypot(g,1),cos=1/len,sin=g/len,ax=gy/g,ay=-gx/g;
    const turn=v=>{
      const dot=ax*v[0]+ay*v[1],cx=ay*v[2],cy=-ax*v[2],cz=ax*v[1]-ay*v[0];
      return [v[0]*cos+cx*sin+ax*dot*(1-cos),v[1]*cos+cy*sin+ay*dot*(1-cos),v[2]*cos+cz*sin];
    };
    X=turn(X);Y=turn(Y);Z=turn(Z);
  }
  return [0,1,2].map(c=>Math.abs(X[c])*d[k+3]+Math.abs(Y[c])*d[k+4]+Math.abs(Z[c])*d[k+5]);
}
const kinds=new Set();
for(const h of houses){
  const parts=[];
  for(let i=h.first;i<h.first+h.count;i++){
    const k=15*i;
    assert.ok([8,12,15].includes(d[k+11]),`${h.id}: Ebene ${d[k+11]}`);
    if(!isBox(d,i))continue;
    const e=extent(k),m=Math.floor(d[k+14]);
    assert.ok(m===0||m===M.houseRoom||m===M.streetlampBulb||m===M.windowGlass||m>=M.streetlampBulb,`${h.id}: Material ${m}`);
    if(m===0)kinds.add(Math.round((d[k+14]%1)*16));
    assert.ok(Math.max(d[k+3],d[k+4],d[k+5])<=5.05,`${h.id}: ein Quader von ${(2*Math.max(d[k+3],d[k+4],d[k+5])).toFixed(1)} m`);
    parts.push({x:d[k],y:d[k+1],z:d[k+2],e,root:false});
  }
  assert.equal(parts.length,h.counts.boxes);

  // Everything lies in or at the house: nothing strays more than a terrace's width.
  for(const p of parts){
    assert.ok(p.x>h.x0-3.2&&p.x<h.x1+3.2&&p.y>h.y0-3.2&&p.y<h.y1+3.2,`${h.id}: ein Teil bei ${p.x.toFixed(1)},${p.y.toFixed(1)} abseits`);
    assert.ok(p.z+p.e[2]<h.top+3.5,`${h.id}: ein Teil über dem Dach`);
  }

  // No floating parts: every box touches the ground or, through other boxes, one that
  // does (boxes tested by their world boxes, 3 cm of play).
  const play=.03,parent=parts.map((_,i)=>i),find=i=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i};
  const size=1.5,cells=new Map();
  parts.forEach((p,i)=>{
    p.root=p.z-p.e[2]<=route.surface(p.x,p.y)+.05;
    for(let cx=Math.floor((p.x-p.e[0]-play)/size);cx<=Math.floor((p.x+p.e[0]+play)/size);cx++)
      for(let cy=Math.floor((p.y-p.e[1]-play)/size);cy<=Math.floor((p.y+p.e[1]+play)/size);cy++)
        for(let cz=Math.floor((p.z-p.e[2]-play)/size);cz<=Math.floor((p.z+p.e[2]+play)/size);cz++){
          const key=cx+','+cy+','+cz;
          if(!cells.has(key))cells.set(key,[]);
          cells.get(key).push(i);
        }
  });
  for(const list of cells.values())for(let a=0;a<list.length;a++)for(let b=a+1;b<list.length;b++){
    const p=parts[list[a]],q=parts[list[b]];
    if(Math.abs(p.x-q.x)<=p.e[0]+q.e[0]+play&&Math.abs(p.y-q.y)<=p.e[1]+q.e[1]+play&&Math.abs(p.z-q.z)<=p.e[2]+q.e[2]+play)
      parent[find(list[a])]=find(list[b]);
  }
  const grounded=new Set(parts.map((p,i)=>p.root?find(i):-1));
  const floating=parts.filter((p,i)=>!grounded.has(find(i)));
  assert.equal(floating.length,0,`${h.id}: ${floating.length} schwebende Teile, z. B. bei ${floating.slice(0,3).map(p=>[p.x,p.y,p.z].map(v=>v.toFixed(2)).join(' ')).join(' | ')}`);

  // The house stands on its ground along the sloping street: at every metre of its
  // outline something of it reaches the ground or into it, and the ground floor lies
  // between the pavement's highest point and a step above it.
  let highest=-Infinity;
  const outline=[];
  for(let x=h.x0;x<=h.x1+.01;x+=(h.x1-h.x0)/Math.ceil(h.x1-h.x0))outline.push([x,h.y0],[x,h.y1]);
  for(let y=h.y0;y<=h.y1+.01;y+=(h.y1-h.y0)/Math.ceil(h.y1-h.y0))outline.push([h.x0,y],[h.x1,y]);
  // (Not along a party wall: there the neighbour stands.)
  const shared=(x,y)=>houses.some(o=>o!==h&&x>o.x0-.3&&x<o.x1+.3&&y>o.y0-.3&&y<o.y1+.3);
  for(const [x,y] of outline){
    const ground=route.surface(x,y);
    highest=Math.max(highest,ground);
    if(shared(x,y))continue;
    // A passage is open down to the ground, at the front and at the back.
    if(h.passage&&y>Math.min(...h.passage.map(p=>p[1]))-.7&&y<Math.max(...h.passage.map(p=>p[1]))+.7)continue;
    let low=Infinity;
    for(const p of parts)if(Math.abs(p.x-x)<=p.e[0]+.6&&Math.abs(p.y-y)<=p.e[1]+.6)low=Math.min(low,p.z-p.e[2]);
    assert.ok(low<=ground+.02,`${h.id}: bei ${x.toFixed(1)},${y.toFixed(1)} ${(low-ground).toFixed(2)} m über dem Boden`);
  }
  assert.ok(h.base>=highest-.02&&h.base<highest+.45,`${h.id}: Erdgeschoss ${(h.base-highest).toFixed(2)} m über dem Gehweg`);
  assert.ok(h.foot<Math.min(...outline.map(([x,y])=>route.surface(x,y))),`${h.id}: Sockel reicht in den Boden`);

  // ---- Openings line up with the rooms behind them -------------------------------------
  assert.ok(h.rooms.length>=2&&h.openings.length>=3,`${h.id}: Räume und Öffnungen`);
  let seen=0;
  for(const o of h.openings){
    if(o.room<0)continue;
    const r=h.rooms[o.room];
    seen++;
    assert.equal(r.level,o.level,`${h.id}: Fenster und Raum im selben Geschoss`);
    assert.ok(o.a0>=r.u0-.01&&o.a1<=r.u1+.01,`${h.id}: Öffnung ${o.a0.toFixed(2)}..${o.a1.toFixed(2)} vor Raum ${r.u0.toFixed(2)}..${r.u1.toFixed(2)}`);
    assert.ok(o.z0>=r.z0-.05&&o.z1<=r.z1+.01,`${h.id}: Öffnung zwischen Boden und Decke`);
    assert.equal(o.lit,r.lit);
  }
  assert.ok(seen>=2,`${h.id}: Fenster mit Räumen dahinter`);
  for(const r of h.rooms){
    assert.ok(r.u1-r.u0>1.2&&r.v1-r.v0>1.5&&r.z1-r.z0>2.2,`${h.id}: ein Raum von brauchbarer Größe`);
    assert.ok(r.u0>=.1&&r.u1<=h.width-.1,`${h.id}: Raum innerhalb der Stirnwände`);
    const bits=roomBits(r.code);
    assert.equal(!!(bits&4),r.lit,'Raummaterial trägt das Licht');
  }
}
// Rooms: some lit, some dark, warm and cool tones.
const rooms=houses.flatMap(h=>h.rooms);
const lit=rooms.filter(r=>r.lit).length;
assert.ok(lit>rooms.length*.3&&lit<rooms.length*.8,`${lit} von ${rooms.length} Räumen beleuchtet`);
assert.ok(new Set(rooms.filter(r=>r.lit).map(r=>r.tone)).size>=3,'warme und kühle Töne');
assert.ok(new Set(rooms.map(r=>r.kind)).size>=5,'Wohnräume, Flure, Läden');
// The surfaces the shader draws are all in use.
for(const kind of Object.values(SURFACE))assert.ok(kinds.has(Math.round(kind*16)),`Oberfläche ${kind*16}`);
assert.equal(Math.floor(roomCode({tone:3,lit:true,lamp:true,glow:true,open:true})),M.houseRoom);
assert.equal(roomBits(roomCode({tone:2,lit:true,open:true})),2+4+32);

// ---- Lit windows and shop fronts feed the pavement light --------------------------------
assert.ok(lamps.length>=40,'beleuchtete Fenster');
const light=bakeWindowLight(land.facades.instances,lamps);
const lightAt=(x,y)=>{
  const cx=Math.floor((x-light.x0)/windowCell),cy=Math.floor((y-light.y0)/windowCell);
  return cx<0||cy<0||cx>=light.nx||cy>=light.ny?0:(light.values[cy*light.nx+cx]%256)/255;
};
for(const l of lamps){
  assert.ok(Math.abs(Math.hypot(l.nx,l.ny)-1)<1e-6&&l.source>.5&&l.half>.1&&l.brightness>0);
  assert.ok(Math.abs(l.ground-route.surface(l.x+l.nx*1.5,l.y+l.ny*1.5))<.35,'Licht fällt auf den Gehweg');
  const out=l.source/Math.sqrt(3);
  if(l.source<3)assert.ok(lightAt(l.x+l.nx*out,l.y+l.ny*out)>.12,`Licht vor dem Fenster bei ${l.x.toFixed(1)},${l.y.toFixed(1)}`);
}
// Only the new houses' own windows (no old bays) lie in the pilot street.
const shops=houses.filter(h=>h.rooms.some(r=>r.kind==='shop'&&r.lit));
assert.ok(shops.length>=3,'beleuchtete Läden');

// ---- Collision and rain ------------------------------------------------------------------
const obstacleNear=(x,y,reach=.8)=>{
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
    for(const o of route.obstacles.get((Math.floor(x/20)+i)+','+(Math.floor(y/20)+j))??[])
      if(Math.hypot(o.x-x,o.y-y)<o.r+reach)return true;
  return false;
};
for(const h of houses){
  // The fronts along the street (the west side's east face, the east side's west face).
  const x=h.id[0]==='W'?h.x1:h.x0;
  let open=0,n=0;
  for(let y=h.y0+.3;y<h.y1-.2;y+=.5){n++;if(!obstacleNear(x,y,.45))open++}
  // Only a passage through a house is open to the car.
  assert.ok(open<=(h.passage?7:0),`${h.id}: ${open} von ${n} Stellen der Front ohne Hindernis`);
  assert.ok(route.nearest(x,(h.y0+h.y1)/2).d>4.42+1,`${h.id} steht an der Straße, nicht darauf`);
  const cx=(h.x0+h.x1)/2,cy=(h.y0+h.y1)/2;
  assert.ok(route.rainShelters.some(s=>cx>s[0]&&cx<s[2]&&cy>s[1]&&cy<s[3]&&s[4]>h.top),`${h.id}: Regen hält unter dem Dach`);
}
console.log(`altstadt ok: ${houses.length} Häuser, ${total} Primitive (${boxes} Quader), fern ${far}, ${lamps.length} Lichter`);
