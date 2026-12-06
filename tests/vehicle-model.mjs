import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {defaultCar,newCar,placeCar,stepCar} from '../src/vehicle-model.js';

// The model stands alone: it knows wheels and forces, not the world of the game.
const source=readFileSync(new URL('../src/vehicle-model.js',import.meta.url),'utf8');
const imports=[...source.matchAll(/from '([^']+)'/g)].map(m=>m[1]);
assert.deepEqual(imports,['./wheels.js'],'vehicle-model.js darf nur die Radgeometrie importieren');

const clamp01=v=>Math.min(1,Math.max(0,v));
const flat={height:()=>0,dirt:0};
const idle={gas:false,brake:false,steer:0,hand:false};
function drive(car,seconds,controls,terrain=flat,watch=null){
  const input={...idle,...controls};
  for(let i=0;i<Math.round(120*seconds);i++){stepCar(car,input,terrain,1/120);watch?.(car,i/120)}
}
const fresh=(terrain=flat,spawn={x:0,y:0,angle:0})=>placeCar(newCar(defaultCar),spawn,terrain);
const drift=car=>Math.atan2(car.vx*Math.cos(car.angle)-car.vy*Math.sin(car.angle),Math.max(1,Math.abs(car.speed)));
const finite=car=>['x','y','z','vx','vy','vz','angle','pitch','roll','yawRate'].every(k=>Number.isFinite(car[k]));

// At rest the car sits on its springs and stays put.
{
  const car=fresh();
  drive(car,2,{});
  assert.ok(Math.abs(car.z-.015)<.004,`Ruhelage ${car.z}`);
  assert.ok(car.wheels.travel.every(t=>Math.abs(t)<.004),'Federn in Ruhe ohne Auslenkung');
  assert.equal(car.speed,0);
  assert.equal(car.x,0);assert.equal(car.y,0);
}

// Every wheel has its own spring: a stone under the front left wheel compresses
// that spring, while the neighbouring wheels on the same axle and side extend.
{
  const stone={height:(x,y)=>Math.hypot(x+.905,y-1.31)<.30?.06:0,dirt:0};
  const car=fresh(stone);
  drive(car,2,{},stone);
  const [fl,fr,rl,rr]=car.wheels.travel;
  assert.ok(fl>.01&&fr<-.01&&rl<-.01,`Federwege je Rad: ${[fl,fr,rl,rr].map(v=>v.toFixed(3))}`);
  assert.ok(fl-fr>.025&&fl-rl>.025,'vorne links federt gegenüber seinen Nachbarn ein');
  assert.ok(car.roll<-.002&&car.pitch>.002,'der Aufbau neigt sich nur leicht mit');
  assert.ok(car.load[0]>car.load[1]*1.15,'das Rad auf dem Stein trägt mehr Last');
}

// Straight-line performance is unchanged; the car keeps its lane without input.
for(const [dirt,topRange,timeRange] of [[0,[206,213],[3.1,3.7]],[1,[143,151],[5.6,6.4]]]){
  const terrain={height:()=>0,dirt};
  const car=fresh(terrain);
  let time100=0;
  drive(car,130,{gas:true},terrain,(c,t)=>{if(!time100&&c.speed*3.6>=100)time100=t});
  assert.ok(time100>=timeRange[0]&&time100<=timeRange[1],`0-100 in ${time100.toFixed(2)} s (Schmutz ${dirt})`);
  assert.ok(car.speed*3.6>=topRange[0]&&car.speed*3.6<=topRange[1],`Spitze ${(car.speed*3.6).toFixed(1)} km/h (Schmutz ${dirt})`);
  assert.ok(Math.abs(car.x)<.01&&Math.abs(car.angle)<1e-3,'Geradeauslauf');
}

// Agile: clearly more rotation than the old model (0.72 rad/s at 72 km/h, 0.42 at 144 km/h),
// and the front wheels visibly turn at speed (old: 1.6 degrees at 144 km/h).
function cornering(speed){
  const car=fresh();
  car.vy=speed;car.speed=speed;
  drive(car,.3,{});
  let lock=0,slide=0;
  drive(car,1.2,{steer:1},flat,c=>{lock=Math.max(lock,c.steerAngle);slide=Math.max(slide,Math.abs(drift(c)))});
  return {car,lock,slide};
}
{
  const slow=cornering(20),fast=cornering(40);
  assert.ok(slow.car.yawRate>.86,`Gierrate bei 72 km/h: ${slow.car.yawRate.toFixed(2)}`);
  assert.ok(fast.car.yawRate>.56,`Gierrate bei 144 km/h: ${fast.car.yawRate.toFixed(2)}`);
  assert.ok(fast.lock>4*Math.PI/180,`Lenkeinschlag bei 144 km/h: ${(fast.lock*180/Math.PI).toFixed(1)} Grad`);
  assert.ok(slow.slide<.30&&fast.slide<.30,'kein Dreher bei vollem Lenkeinschlag');
  // At speed and under full throttle the car still turns hard: about 0.9 rad/s
  // from 90 to 200 km/h (it was 0.5 to 0.6), without the tail stepping out.
  for(const speed of [25,35,45,55]){
    const quick=fresh();quick.vy=speed;quick.speed=speed;
    let slip=0;
    drive(quick,1,{gas:true,steer:1},flat,c=>{slip=Math.max(slip,Math.abs(drift(c)))});
    assert.ok(quick.yawRate>.84,`Gierrate bei ${(speed*3.6).toFixed(0)} km/h unter Gas: ${quick.yawRate.toFixed(2)}`);
    assert.ok(quick.angle>.72,`Kurswechsel in 1 s bei ${(speed*3.6).toFixed(0)} km/h: ${(quick.angle*57.3).toFixed(0)} Grad`);
    assert.ok(slip<.16,`Schräglauf bei ${(speed*3.6).toFixed(0)} km/h: ${slip.toFixed(2)}`);
    drive(quick,.7,{gas:true});
    assert.ok(Math.abs(quick.yawRate)<.06&&Math.abs(drift(quick))<.04,`läuft nach dem Loslassen bei ${(speed*3.6).toFixed(0)} km/h wieder gerade`);
  }
  // Turn-in is immediate: a quarter second of steering already turns the car.
  const car=fresh();car.vy=25;car.speed=25;
  drive(car,.25,{gas:true,steer:1});
  assert.ok(car.angle>.05,`Einlenken nach 0,25 s: ${car.angle.toFixed(3)}`);
  // Releasing the key ends the rotation quickly.
  drive(slow.car,.6,{});
  assert.ok(Math.abs(slow.car.yawRate)<.05,`Gierrate 0,6 s nach dem Loslassen: ${slow.car.yawRate.toFixed(3)}`);
  // Left mirrors right.
  const left=fresh();left.vy=20;left.speed=20;
  drive(left,1.2,{steer:-1});
  assert.ok(left.yawRate<-.86&&left.angle<0);
}

// Tight turns at walking pace.
{
  const car=fresh();
  drive(car,6,{gas:true,steer:1},flat,c=>{if(c.speed>5){c.vx*=5/c.speed;c.vy*=5/c.speed}});
  assert.ok(Math.abs(car.angle)>5.5,`Wendekreis: ${car.angle.toFixed(2)} rad in 6 s`);
}

// The handbrake breaks the rear loose; the car catches itself after release.
{
  const car=fresh();car.vy=20;car.speed=20;
  let slide=0;
  drive(car,1.1,{steer:1,hand:true},flat,c=>{slide=Math.max(slide,Math.abs(drift(c)))});
  assert.ok(slide>.22,`Heck bricht aus: ${slide.toFixed(2)} rad`);
  drive(car,2.5,{gas:true});
  assert.ok(Math.abs(drift(car))<.08&&Math.abs(car.yawRate)<.1,'fängt sich nach dem Loslassen');
  // Held without steering it stops the car and keeps it there.
  const stop=fresh();stop.vy=30;stop.speed=30;
  drive(stop,6,{hand:true});
  assert.equal(stop.speed,0);
  assert.equal(stop.brakeLights,true);
}

// Brakes: 100 km/h to standstill in a short distance, then reverse.
{
  const car=fresh();car.vy=27.78;car.speed=27.78;
  let stopped=0;
  drive(car,4,{brake:true},flat,(c,t)=>{if(!stopped&&c.speed<=.05)stopped=t});
  assert.ok(stopped>1.4&&stopped<2.6,`Bremszeit ${stopped.toFixed(2)} s`);
  assert.ok(car.speed<0&&car.speed>=-7.6,'danach rückwärts');
  drive(car,.1,{gas:true});
  assert.equal(car.brakeLights,true);
}

// A crest sends the car into the air; it lands and settles.
{
  const ramp={height:(x,y)=>y<40?0:y<52?(y-40)*.16:y<52.5?1.92:0,dirt:0};
  const car=fresh(ramp);
  let air=0,highest=0;
  drive(car,7,{gas:true},ramp,(c)=>{if(c.airborne)air+=1/120;highest=Math.max(highest,c.z);assert.ok(finite(c))});
  assert.ok(air>.35,`Flugzeit ${air.toFixed(2)} s`);
  assert.ok(highest>2,'hebt über die Kuppe ab');
  drive(car,2,{},ramp);
  assert.ok(Math.abs(car.z-.015)<.02&&!car.airborne,'steht nach der Landung wieder auf den Federn');
}

// On a hillside the body follows the ground and the car rolls downhill when released.
{
  const hill={height:(x,y)=>.2*y,dirt:0};
  const car=fresh(hill,{x:0,y:10,angle:0});
  assert.ok(Math.abs(car.pitch-Math.atan(.2))<.01);
  drive(car,1.5,{},hill);
  assert.equal(car.speed,0,'ohne Eingabe bleibt das Auto am Hang stehen');
  drive(car,.3,{brake:true},hill);
  drive(car,2,{brake:true},hill);
  assert.ok(car.speed<-4,'rückwärts bergab beschleunigt es');
  assert.ok(Math.abs(car.z-.2*car.y-.015)<.06);
}
// The car never ends on its side or roof: it rights itself in the air and
// its body stays within reach of its suspension, whatever throws it.
{
  const upright=(car,label)=>{
    assert.ok(Math.abs(car.roll)<.9&&Math.abs(car.pitch)<1.1,`${label}: Wanken ${car.roll.toFixed(2)}, Nicken ${car.pitch.toFixed(2)}`);
    for(const v of [car.x,car.y,car.z,car.vx,car.vy,car.vz,car.rollRate,car.pitchRate,car.yawRate])assert.ok(Number.isFinite(v),label);
  };
  const settled=(car,terrain,label)=>{
    assert.ok(Math.abs(car.roll)<.03&&Math.abs(car.pitch)<.03&&!car.airborne,`${label}: liegt nicht ruhig (Wanken ${car.roll.toFixed(2)}, Nicken ${car.pitch.toFixed(2)})`);
    assert.ok(Math.abs(car.z-terrain.height(car.x,car.y)-.015)<.03,`${label}: Höhe ${car.z.toFixed(2)}`);
  };
  // A ramp under the left wheels only.
  const ramp={height:(x,y)=>x<0&&y>40&&y<48?.22*(y-40):0,dirt:0};
  let car=fresh(ramp);car.vy=28;car.speed=28;
  drive(car,2.5,{gas:true},ramp,c=>upright(c,'einseitige Rampe'));
  drive(car,4,{brake:true},ramp,c=>upright(c,'einseitige Rampe'));
  car.vx=car.vy=0;drive(car,1.5,{},ramp);
  settled(car,ramp,'einseitige Rampe');
  // Thrown into the air, tumbling.
  car=fresh();car.z=4;car.vy=20;car.speed=20;car.rollRate=7;car.pitchRate=-5;
  drive(car,4,{},flat,c=>upright(c,'Überschlag in der Luft'));
  drive(car,3,{hand:true});
  settled(car,flat,'Überschlag in der Luft');
  // A crash: the obstacle shoves the car aside and takes its speed, mid-corner.
  car=fresh();car.vy=30;car.speed=30;
  drive(car,.6,{gas:true,steer:1});
  car.x-=.4;car.vx=-car.vx*1.1-6;car.vy*=.3;car.yawRate=4;
  drive(car,3,{gas:true,steer:1},flat,c=>upright(c,'Aufprall'));
  assert.ok(Math.abs(car.yawRate)<1.6&&Math.abs(Math.atan2(car.vx*Math.cos(car.angle)-car.vy*Math.sin(car.angle),Math.max(1,Math.abs(car.speed))))<.5,
    'nach dem Aufprall fängt sich das Auto wieder');
  // A kerb-high step taken sideways while sliding.
  const step={height:(x,y)=>x>6?.18:0,dirt:0};
  car=fresh(step);car.vx=14;car.vy=10;
  drive(car,3,{},step,c=>upright(c,'Kante quer'));
}
// A steep bank taken flat out throws the car into the air, but not over the treetops.
{
  const bank={height:(x,y)=>clamp01((y-30)/6.4)*3.1,dirt:1};
  const car=fresh(bank);car.vy=32;car.speed=32;
  let top=0,flight=0;
  drive(car,6,{gas:true},bank,c=>{top=Math.max(top,c.z-bank.height(c.x,c.y));if(c.airborne)flight++});
  assert.ok(top>1.5,`die Böschung wirft das Auto hoch (${top.toFixed(1)} m)`);
  assert.ok(top<5.5,`aber nicht ${top.toFixed(1)} m hoch`);
  assert.ok(flight/120<2.2,`und nicht ${(flight/120).toFixed(1)} s lang`);
}
// The ground pushes back along its own normal: a wall-like bank takes the
// speed out of the car instead of turning all of it into height.
{
  const wall={height:(x,y)=>clamp01((y-30)/14)*12,dirt:1};
  const car=fresh(wall);car.vy=28;car.speed=28;
  let top=0,rise=0,slowest=99;
  drive(car,5,{gas:true},wall,c=>{top=Math.max(top,c.z-wall.height(c.x,c.y));rise=Math.max(rise,c.vz);if(c.y>30&&c.y<50)slowest=Math.min(slowest,c.groundSpeed)});
  assert.ok(rise<14,`die Wand schleudert das Auto mit ${rise.toFixed(1)} m/s nach oben`);
  assert.ok(slowest<19,`die Wand bremst kaum (${slowest.toFixed(1)} m/s)`);
  assert.ok(top<5.5,`Flughöhe ${top.toFixed(1)} m`);
}
// The belly rests on a sharp crest between the axles instead of sinking into it.
{
  const crest={height:(x,y)=>Math.max(0,.8-.8*Math.abs(y-20)),dirt:1};
  const car=fresh(crest);car.vy=3;car.speed=3;
  let sunk=0;
  drive(car,12,{gas:true},crest,c=>{sunk=Math.max(sunk,crest.height(c.x,c.y)-c.z)});
  assert.ok(sunk<.2,`der Wagenboden taucht ${sunk.toFixed(2)} m in die Kuppe`);
  assert.ok(car.y>24,'und das Auto kommt über die Kuppe');
}
console.log('Fahrmodell: Federung je Rad, Geradeauslauf, Agilität, Handbremse, Bremsen, Sprung, Hang und Aufrichten geprüft.');
