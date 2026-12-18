// Fast travel (src/fast-travel.js): the swarm as a form of the player's car, and the sequence
// that takes the car apart, puts it at the destination and builds it again.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {addSwarmForm,swarmName,swarmShader,bindSwarm,makeFastTravel,travelTiming,travelView} from '../src/fast-travel.js';
import {makePlayerCar,carMorphShader,sportsForm} from '../src/sports-car.js';
import {makeMorphState,readForm,formFloats,canonicalLeg} from '../src/engine/morph.js';
import {M} from '../src/materials.js';
import {makeTracks,trackCell,trackTile} from '../src/tracks.js';
import {newCar,placeCar,stepCar,defaultCar} from '../src/vehicle-model.js';
import {addBoatForm} from '../src/boat-form.js';
import {addPlaneForm,planeLines} from '../src/plane-form.js';
import {planeBody} from '../src/plane.js';

const car=makePlayerCar(),set=car.morph,swarm=set.index(swarmName);

{ // The swarm is a form of the game's car, found by its name.
  assert.ok(swarm>0,'das Auto hat seine Schwarmform');
  assert.equal(set.forms[swarm].records.length,car.count*formFloats);
  assert.equal(set.formBytes(swarm),car.count*64,'64 Byte je Splat');
  assert.ok(set.forms[swarm].glow>0&&set.forms[swarm].glow<=.6,'verhaltenes Glühen');
  const base=set.forms[0].records;
  let dots=0,shown=0,small=0,large=0,low=Infinity,far=0;
  for(let i=0;i<car.count;i++){
    const b=readForm(base,i),s=readForm(set.forms[swarm].records,i);
    if(b.material===M.headlampBeam||b.material===M.brakeGlow){
      assert.equal(s.opacity,0,'Lichtkegel und Bremsglühen fliegen nicht mit');
      assert.deepEqual(s.position,b.position);
      continue;
    }
    if(b.opacity>0)shown++;
    if(!(s.opacity>0)){assert.deepEqual(s.axes,[0,0,0]);continue}
    dots++;
    assert.equal(s.type,1,'Punkte gehören zur Karosserie, nicht zu einem Rad');
    assert.equal(s.material,M.plain);assert.equal(s.mode,0);
    assert.ok(s.axes[0]===s.axes[1]&&s.axes[1]===s.axes[2],'Punkte sind rund');
    if(s.axes[0]<.0065)small++;
    if(s.axes[0]>.015)large++;
    low=Math.min(low,s.position[2]-s.axes[0]);far=Math.max(far,Math.hypot(s.position[0],s.position[1]));
  }
  assert.ok(dots>.3*shown&&dots<.42*shown,`gut ein Drittel der Splats bleibt als Punkt: ${dots} von ${shown}`);
  assert.ok(small>.25*dots&&large>.03*dots&&large<.15*dots,'viele kleine, wenige große Punkte');
  assert.ok(low>0,'kein Punkt liegt unter der Fahrbahn');
  assert.ok(far>2.2&&far<6,'die Wolke ist etwas größer als das Auto');
  // The same every time, and only before the set lies in the store.
  const again=makePlayerCar();
  assert.deepEqual(again.morph.forms[swarm].records,set.forms[swarm].records);
  again.morph.pack(new Float32Array(again.morph.texels*4),0);
  assert.throws(()=>addSwarmForm(again));
}

{ // The shader: the dots' colours, the flight and the uniforms.
  for(const part of ['void swarmFly(int index,inout vec4 p,inout vec4 s,inout vec4 q)','vec3 swarmDot(vec4 own,int index)','uniform int swarmForm;',
    'if(morphFormB==swarmForm)c2.rgb=swarmDot(surface,index);else if(morphFormA==swarmForm)surface.rgb=swarmDot(c2,index);','morphTravel=t;','uniform float carSolid;'])
    assert.ok(carMorphShader.includes(part),part);
  assert.ok(carMorphShader.indexOf('vec3 swarmDot(')<carMorphShader.indexOf('void morphSplat('),'die Punktfarbe steht vor der Überblendung');
  assert.ok(carMorphShader.indexOf('void swarmFly(')>carMorphShader.indexOf('void morphSplat('),'der Flug nach ihr');
  assert.ok(!swarmShader.flight.includes('undefined')&&!swarmShader.declarations.includes('undefined'));
  const render=readFileSync(new URL('../src/render.js',import.meta.url),'utf8');
  assert.ok(render.includes('if(morphOn(modelIndex)){morphSplat(modelIndex,p,s,q,surface);swarmFly(modelIndex,p,s,q);}'));
  assert.ok(render.includes('Number(vehicle.headlights)*carSolid'),'das Licht folgt der Form');
  const sent=new Map(),shader=new Proxy({},{get:(_,method)=>(name,...values)=>sent.set(name,values)});
  // At rest, without a flight: nothing flies, the car is a body.
  assert.equal(bindSwarm(shader,set,canonicalLeg(null),null),1);
  assert.deepEqual(sent.get('swarmForm'),[swarm]);assert.deepEqual(sent.get('swarmLook'),[0,0]);
  assert.equal(sent.get('swarmAim')[3],0);assert.equal(sent.get('swarmMotion')[3],0);assert.deepEqual(sent.get('carSolid'),[1]);
  // On the way into the swarm, from a lower and from a higher form number.
  assert.ok(Math.abs(bindSwarm(shader,set,{a:0,b:swarm,t:.4},null)-.4)<1e-9);assert.deepEqual(sent.get('swarmLook'),[0,1]);
  assert.equal(bindSwarm(shader,set,{a:0,b:swarm,t:1},null),0);
  assert.equal(bindSwarm(shader,set,{a:swarm,b:swarm+1,t:0},null),0);assert.deepEqual(sent.get('swarmLook'),[1,-1]);
  assert.equal(bindSwarm(shader,set,{a:swarm,b:swarm+1,t:1},null),1);
  // A car without forms.
  assert.equal(bindSwarm(shader,null,canonicalLeg(null),null),1);assert.deepEqual(sent.get('swarmForm'),[-1]);
}

// One frame as the game runs it (main.js): the shape, then the journey; the car is driven
// and leaves its track only while no journey runs.
function makeGame({form=0}={}){
  const shape=makeMorphState({form,seconds:1.2}),placed=[],vehicle={x:10,y:20,angle:.3};
  const game={shape,placed,vehicle,time:0,log:[],
    travel:makeFastTravel({shape,swarm,place(p){placed.push(p);Object.assign(vehicle,{x:p.x,y:p.y,angle:p.angle});return p}}),
    frame(dt=1/120){
      shape.step(dt);game.travel.step(dt);game.time+=dt;
      const f=game.travel.flight;
      game.log.push({time:game.time,phase:game.travel.phase,fly:f?f.fly:0,veil:f?f.veil:0,aim:f?[...f.aim]:null,motion:f?[...f.motion]:null,
        swarm:shape.weight(swarm),solid:game.travel.solid,claims:game.travel.claims});
    },
    run(seconds,dt=1/120){for(let t=0;t<seconds-1e-9;t+=dt)game.frame(dt)},
    until(done,limit=6){while(!done()&&game.time<limit)game.frame()},
  };
  return game;
}
const A={x:900,y:-300,angle:1},B={x:-500,y:700,angle:2};
// No number of the flight jumps between two frames, except behind the full veil.
function smoothRun(log,dt=1/120){
  for(let i=1;i<log.length;i++){
    const a=log[i-1],b=log[i];
    assert.ok(Math.abs(b.fly-a.fly)<=dt/Math.min(travelTiming.leave,travelTiming.arrive)+1e-9,`Flug springt bei ${b.time}`);
    assert.ok(Math.abs(b.veil-a.veil)<.09,`Schleier springt bei ${b.time}`);
    assert.ok(Math.abs(b.swarm-a.swarm)<.03,`Form springt bei ${b.time}`);
    if(!a.aim||!b.aim||(a.veil>.99&&b.veil>.99))continue;
    for(let d=0;d<3;d++){
      assert.ok(Math.abs(b.aim[d]-a.aim[d])<.2,`Richtung springt bei ${b.time}`);
      assert.ok(Math.abs(b.motion[d]-a.motion[d])<.2,`Bewegung springt bei ${b.time}`);
    }
  }
}

{ // The whole sequence from the rally car: lock, place once, build again in the same form.
  const g=makeGame();
  assert.equal(g.travel.active,false);assert.equal(g.travel.flight,null);assert.equal(g.travel.solid,true);
  g.travel.go(A,g.vehicle);
  assert.equal(g.travel.active,true);assert.equal(g.travel.phase,'leave');assert.equal(g.travel.destination,A);
  assert.equal(g.shape.goal,swarm);assert.equal(g.travel.home,0);
  // The stream heads for the destination, rising.
  const far=Math.hypot(A.x-10,A.y-20),aim=g.travel.flight.aim;
  assert.ok(Math.abs(aim[0]/Math.hypot(aim[0],aim[1])-(A.x-10)/far)<1e-9&&aim[2]>.3&&aim[2]<.6);
  assert.ok(Math.abs(Math.hypot(...aim)-1)<1e-9);
  g.until(()=>g.placed.length>0);
  const cut=g.time;
  assert.ok(cut>.7&&cut<1.0,`das Auto ist nach ${cut.toFixed(2)} s fort`);
  assert.deepEqual(g.placed,[A]);assert.equal(g.travel.phase,'cross');assert.equal(g.travel.destination,null);
  assert.equal(g.shape.form,swarm,'beim Ortswechsel ist das Auto ganz Schwarm');
  assert.equal(g.travel.flight.veil,1,'und der Schleier voll');
  assert.equal(g.travel.solid,false,'als Schwarm ist es kein Hindernis');
  // Now the stream lies towards where the journey began, still above the car.
  const back=g.travel.flight.aim;
  assert.ok(Math.abs(back[0]/Math.hypot(back[0],back[1])+(A.x-10)/far)<1e-9&&back[2]>.3);
  g.until(()=>!g.travel.active);
  assert.ok(g.time>1.7&&g.time<2.5,`die Folge dauert ${g.time.toFixed(2)} s`);
  assert.ok(g.time-cut>.8&&g.time-cut<1.3,'die Ankunft dauert etwa eine Sekunde');
  assert.equal(g.shape.form,0,'das Auto ist wieder das Rallyeauto');assert.equal(g.travel.flight,null);assert.equal(g.travel.solid,true);
  assert.deepEqual(g.placed,[A],'genau ein Ortswechsel');
  smoothRun(g.log);
  // Locked throughout, and a body except while it is all swarm.
  const first=g.log.findIndex(f=>!f.solid),last=g.log.findLastIndex(f=>!f.solid);
  assert.ok(first>0&&g.log.slice(first,last+1).every(f=>!f.solid&&f.swarm===1));
  assert.ok(g.log[first].time<cut&&g.log[last].time>cut);
  // Traffic ignores the place the swarm has left, and heeds the one it arrives at from the change of place on.
  for(const f of g.log)assert.equal(f.claims,f.solid||f.phase!=='leave',`Platz bei ${f.time}`);
  assert.ok(g.log.some(f=>!f.claims)&&g.log.filter(f=>!f.claims).every(f=>f.time<cut));
  // The veil is full around the change of place and gone before the car builds again.
  assert.ok(g.log.filter(f=>f.veil>=1).length>=.1*120);
  assert.ok(g.log.filter(f=>f.time>cut&&f.swarm<1).every(f=>f.veil===0));
  // The same with larger frames (30 per second).
  const slow=makeGame();slow.travel.go(A,slow.vehicle);
  while(slow.travel.active&&slow.time<6)slow.frame(1/30);
  assert.ok(slow.time<2.6);assert.equal(slow.shape.form,0);assert.deepEqual(slow.placed,[A]);
}

{ // From the sports car, back to the sports car; the dots keep its colours at rest in the swarm.
  const g=makeGame({form:sportsForm});
  g.travel.go(A,g.vehicle);
  assert.equal(g.travel.home,sportsForm);
  g.until(()=>g.shape.form===swarm);
  const own=g.shape.leg();
  assert.deepEqual([own.a,own.b,own.t],[0,swarm,1],'die Form selbst zeigte den Schwarm des Rallyeautos');
  const leg=g.travel.leg(own);
  assert.deepEqual([leg.a,leg.b,leg.t],[sportsForm,swarm,1],'gezeichnet wird der Schwarm des Sportwagens');
  g.until(()=>!g.travel.active);
  assert.equal(g.shape.form,sportsForm);assert.equal(g.travel.leg(own),own,'in Ruhe gilt wieder die eigene Überblendung');
}

{ // Asked for in the middle of a change of car: the change is finished or undone first, the car arrives as it was heading.
  const g=makeGame();
  g.shape.goTo(sportsForm);g.run(.3);
  g.travel.go(A,g.vehicle);
  assert.equal(g.travel.home,sportsForm);
  g.until(()=>!g.travel.active);
  assert.equal(g.shape.form,sportsForm);assert.deepEqual(g.placed,[A]);
  assert.ok(g.time<3.2);
  smoothRun(g.log);
}

{ // A new destination while the car is leaving: the stream turns, the car is put there only.
  const g=makeGame();
  g.travel.go(A,g.vehicle);g.run(.4);
  const before=[...g.travel.flight.aim];
  g.travel.go(B,g.vehicle);
  assert.equal(g.travel.phase,'leave');assert.equal(g.travel.destination,B);
  assert.deepEqual(g.travel.flight.aim,before,'die Richtung springt nicht');
  g.until(()=>!g.travel.active);
  assert.deepEqual(g.placed,[B]);assert.equal(g.shape.form,0);
  assert.ok(g.time<2.5,'die Umleitung verlängert die Folge nicht');
  smoothRun(g.log);
  const toB=Math.hypot(B.x-10,B.y-20),cut=g.log.find(f=>f.phase==='cross'),at=g.log[g.log.indexOf(cut)-1].aim;
  assert.ok(Math.abs(at[0]/Math.hypot(at[0],at[1])-(B.x-10)/toB)<.02,'beim Ortswechsel zeigt der Strom zum neuen Ziel');
}

{ // A new destination while the car is arriving: the swarm leaves again from there, without a jump.
  for(const when of [1.0,1.25,1.6,1.9]){
    const g=makeGame();
    g.travel.go(A,g.vehicle);g.run(when);
    assert.deepEqual(g.placed,[A]);assert.ok(g.travel.active,`nach ${when} s läuft die Folge noch`);
    g.travel.go(B,g.vehicle);
    assert.equal(g.travel.phase,'leave');assert.equal(g.shape.goal,swarm);
    g.until(()=>!g.travel.active);
    assert.deepEqual(g.placed,[A,B],`zweiter Ortswechsel (${when} s)`);
    assert.equal(g.shape.form,0);assert.deepEqual([g.vehicle.x,g.vehicle.y],[B.x,B.y]);
    assert.ok(g.time<when+2.4);
    smoothRun(g.log);
  }
}

{ // Asked again and again for the same place, in every phase: one journey, one change of place.
  const g=makeGame();
  g.travel.go(A,g.vehicle);
  for(let i=0;i<40&&g.placed.length===0;i++){g.run(.05);if(g.placed.length===0)g.travel.go(A,g.vehicle)}
  assert.deepEqual(g.placed,[A]);
  g.until(()=>!g.travel.active);
  assert.equal(g.shape.form,0);assert.ok(g.time<2.6);
  smoothRun(g.log);
}

{ // Ended at once (the reset key): the car stands whole at the destination, whatever the phase.
  for(const when of [0,.3,.95,1.5]){
    const g=makeGame({form:sportsForm});
    g.travel.go(A,g.vehicle);g.run(when);
    g.travel.finish();
    assert.equal(g.travel.active,false);assert.equal(g.shape.form,sportsForm);assert.equal(g.shape.moving,false);
    assert.deepEqual(g.placed,[A],`ein Ortswechsel (${when} s)`);assert.equal(g.travel.flight,null);
    g.travel.finish();g.run(.2);
    assert.deepEqual(g.placed,[A]);assert.equal(g.shape.form,sportsForm);
    // And the next journey starts as the first did.
    g.travel.go(B,g.vehicle);
    assert.equal(g.travel.flight.fly,0);
    g.until(()=>!g.travel.active);
    assert.deepEqual(g.placed,[A,B]);assert.equal(g.shape.form,sportsForm);
  }
}

{ // The other car asked for during the journey: the car arrives in that form.
  for(const when of [.3,1.0,1.6]){
    const g=makeGame();
    g.travel.go(A,g.vehicle);g.run(when);
    g.travel.home=sportsForm;
    assert.equal(g.travel.home,sportsForm);
    g.until(()=>!g.travel.active);
    assert.equal(g.shape.form,sportsForm,`Ankunft als Sportwagen (${when} s)`);assert.deepEqual(g.placed,[A]);
    assert.ok(g.time<3.4);
  }
}

{ // Without a swarm form (not yet loaded) the car is simply put there.
  const shape=makeMorphState({form:0}),placed=[];
  const travel=makeFastTravel({shape,place:p=>{placed.push(p)}});
  travel.go(A,{x:0,y:0,angle:0});
  assert.deepEqual(placed,[A]);assert.equal(travel.active,false);assert.equal(shape.form,0);
  travel.swarm=swarm;assert.equal(travel.swarm,swarm);
  travel.go(B,{x:0,y:0,angle:0});
  assert.equal(travel.active,true);assert.deepEqual(placed,[A]);
}

{ // The camera rises with the stream and is back where it was at both ends.
  const g=makeGame();
  const eye=[1,2,3],target=[4,5,6];
  travelView(eye,target,g.travel.flight);
  assert.deepEqual([eye,target],[[1,2,3],[4,5,6]]);
  g.travel.go(A,g.vehicle);g.until(()=>g.placed.length>0);
  travelView(eye,target,g.travel.flight);
  assert.ok(eye[2]>3.3&&target[2]>eye[2]+3&&eye[0]===1&&target[1]===5);
}

{ // No tyre track between the two places, nor dust: the car is not rolled during the journey,
  // and its path is forgotten when it is put down, however near the destination is
  // (400 m ahead, or 2.9 m to the side, where a remembered path would be drawn across).
  for(const [ahead,aside] of [[400,0],[0,2.9]]){
    const tracks=makeTracks(),v=newCar(defaultCar),ground={height:()=>0,dirt:1};
    placeCar(v,{x:0,y:0,angle:0},ground);v.dirt=1;
    const shape=makeMorphState({form:0});
    let driven=0;
    const travel=makeFastTravel({shape,swarm,place:p=>{placeCar(v,p,ground);v.dirt=1;tracks.clearPath()}});
    const frame=(input)=>{
      shape.step(1/60);travel.step(1/60);
      if(!travel.active){stepCar(v,input,ground,1/60);tracks.roll(v,0);driven++}
    };
    for(let k=0;k<120;k++)frame({gas:true});
    const leftAt=v.y,goal={x:aside,y:leftAt+ahead,angle:0};
    travel.go(goal,v);
    const before=driven;
    while(travel.active)frame({gas:true});
    // The frame in which the car is whole again is the first it is driven in.
    assert.equal(driven,before+1,'während der Reise fährt das Auto nicht');
    for(let k=0;k<120;k++)frame({gas:true});
    assert.ok(v.y>goal.y+3,'danach fährt es wieder');
    // Pressed cells: at both places, none between them.
    let between=0,atStart=0,atEnd=0;
    for(const t of tracks.tiles.values())for(let i=0;i<t.data.length;i++){
      if(!t.data[i])continue;
      const x=(t.tx*trackTile+i%trackTile+.5)*trackCell,y=(t.ty*trackTile+Math.floor(i/trackTile)+.5)*trackCell;
      if(ahead){if(y<leftAt+1.6)atStart++;else if(y>goal.y-1.6)atEnd++;else between++}
      else if(x<1.2)atStart++;else if(x>1.55)atEnd++;else between++;
    }
    assert.ok(atStart>50&&atEnd>50,`Spuren am Start (${atStart}) und am Ziel (${atEnd})`);
    assert.equal(between,0,`keine Spur zwischen den Orten (${ahead} m voraus, ${aside} m seitlich)`);
  }
  const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
  // (The dust is the plane's or the car's, both only while no journey runs.)
  for(const part of ['if(driving)tracks.roll(vehicle,snowCover);','if(driving){if(vehicle.flying)wheelDust.emitPlane(vehicle,dt,snowCover);else wheelDust.emit(vehicle,dt,snowCover)}',
    'const driver=wasAloft||!travel.claims?nobody:vehicle;',
    'if(!circuit)traffic.step(dt,driver,freeCam.active?{x:freeCam.eye[0],y:freeCam.eye[1]}:driver);','wheelDust.clear();tracks.clearPath();','travel.go(atStorm(p),vehicle);'])assert.ok(main.includes(part),part);
  // The plane travels as the plane and arrives flying, over the point clicked on the map too.
  for(const part of ['planeTrip()?arriveFlying(vehicle,route,','body:form=>form===plane.form?planeBody:null','vehicle.planeShare=planeTrip()?1:plane.share()'])
    assert.ok(main.includes(part),part);
  assert.ok(readFileSync(new URL('../src/atlas.js',import.meta.url),'utf8').includes('free:{x:wx,y:wy,'),'die Karte gibt den Punkt selbst mit');
}
{ // The plane travels as the plane: the swarm takes it apart and builds the plane again,
  // with a wave across the whole plane, from the side the stream lies on.
  const flyer=makePlayerCar();addBoatForm(flyer);
  const planeForm=addPlaneForm(flyer),own=flyer.morph.index(swarmName);
  assert.equal(own,swarm);
  const shape=makeMorphState({form:planeForm,seconds:1.2}),placed=[],vehicle={x:0,y:0,angle:0};
  const travel=makeFastTravel({shape,swarm:own,body:f=>f===planeForm?planeBody:null,place(p){placed.push(p);return {...p,angle:p.angle+.5}}});
  // East of the plane: the wave runs across the wings, from tip to tip.
  travel.go({x:500,y:0,angle:1},vehicle);
  assert.equal(travel.home,planeForm,'das Flugzeug reist als Flugzeug');
  let wave=shape.leg().wave;
  assert.ok(wave.length>planeLines.span-.1&&Math.abs(wave.direction[0])>.99,`Welle über die Spannweite (${wave.length.toFixed(2)} m)`);
  // The car's own wave stays as it was.
  const car=makeMorphState({form:0,seconds:1.2}),carTrip=makeFastTravel({shape:car,swarm:own,body:f=>f===planeForm?planeBody:null,place:p=>p});
  carTrip.go({x:500,y:0,angle:1},vehicle);
  assert.ok(Math.abs(car.leg().wave.length-1.9)<.2,'das Auto behält seine Welle');
  for(let t=0;t<6&&travel.active;t+=1/120){
    shape.step(1/120);travel.step(1/120);
    if(travel.phase==='arrive'&&shape.to===planeForm)wave=shape.leg().wave;
  }
  assert.equal(travel.active,false);assert.equal(shape.form,planeForm,'es kommt als Flugzeug an');
  assert.deepEqual(placed,[{x:500,y:0,angle:1}]);
  // Built again from the side the swarm streams in from (where the journey began): turned with
  // the heading the plane flies on at, the wave runs across the plane again.
  assert.ok(wave.length>4,'die Ankunft hat die Welle des Flugzeugs');
}
console.log(`Schnellreise: Schwarmform Nr. ${swarm} (${(set.formBytes(swarm)/1048576).toFixed(2)} MiB), Folge mit Sperre, Umleitung, Abbruch und Rückkehr in die alte Form, das Flugzeug reist als Flugzeug; keine Spur zwischen den Orten.`);
