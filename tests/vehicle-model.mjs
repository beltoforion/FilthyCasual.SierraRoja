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
  // (It rises hardly faster than the face carries it at the speed it has left: the springs,
  // pressed hard by the blow, give back a little of it, but it is not thrown up the wall.)
  let top=0,thrown=-99,slowest=99;
  drive(car,5,{gas:true},wall,c=>{top=Math.max(top,c.z-wall.height(c.x,c.y));if(c.y>30&&c.y<44)thrown=Math.max(thrown,c.vz-12/14*c.groundSpeed);if(c.y>30&&c.y<50)slowest=Math.min(slowest,c.groundSpeed)});
  assert.ok(thrown<3,`die Wand schleudert das Auto ${thrown.toFixed(1)} m/s schneller nach oben, als ihre Fläche steigt`);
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
// Fast down a steep slope: the ground under each wheel falls as fast as its slope along the
// wheel's way times the speed, with no limit; so the dampers do not pull the wheels off it.
for(const grade of [.35,.45])for(const speed of [20,25]){
  const slope={height:(x,y)=>-grade*y,dirt:.5},car=fresh(slope);
  car.vy=speed;car.vz=-grade*speed;
  let off=0;
  drive(car,2,{},slope,c=>{if(c.load.some(l=>!(l>0)))off++});
  assert.equal(off,0,`mit ${speed} m/s ${Math.round(grade*100)} % bergab bleiben alle Räder am Boden (${off} Schritte mit einem Rad in der Luft)`);
  assert.ok(Math.abs(car.pitch+Math.atan(grade))<.05,'und der Wagen liegt im Hang');
}
// A jump of the height function between two steps (a deck, a crater, the lava) is no speed of
// the ground: on flat ground lifted at once by 5 cm the car only takes the step on its springs.
{
  let lift=0;const step={height:()=>lift,dirt:0},car=fresh(step);
  drive(car,.5,{},step);
  lift=.05;let most=0;
  drive(car,1,{},step,c=>{most=Math.max(most,c.vz)});
  assert.ok(most<1.5,`kein Stoß aus dem Sprung der Höhe (${most.toFixed(2)} m/s)`);
}
console.log('Fahrmodell: Federung je Rad, Sprung, Hang, Aufrichten und Böschungen geprüft (keine Vorgaben zum Fahrgefühl).');
