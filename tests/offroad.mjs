// Wild drives across open country, through trees, rocks and over crests:
// the car stays on its wheels and the simulation stays sane.
import assert from 'node:assert/strict';
import {makeCourse,makeLandscape} from '../src/world.js';
import {resetVehicle,stepVehicle} from '../src/physics.js';
import {boatHull,waterLevel} from '../src/boat-physics.js';

const route=makeCourse();makeLandscape(route);
let crashes=0;
for(const [x,y,angle] of [[-177.7,-560,.31],[-230,-520,1.2],[-150,-600,-.4],[600,-900,-.18],[-356,51,1.5],[-308,186,2.5],[-224.7,-640,.46]]){
  const car={};resetVehicle(car,route,{x,y,angle});
  let air=0,last=0;
  for(let i=0;i<120*30;i++){
    const t=i/120,wave=Math.sin(t*.9),steer=wave>.55?1:wave<-.55?-1:0;
    stepVehicle(car,{gas:true,brake:false,steer,hand:Math.sin(t*.37)>.93},route,1/120);
    const where=`Start ${x}, ${y} nach ${t.toFixed(1)} s bei ${car.x.toFixed(0)}, ${car.y.toFixed(0)}`;
    assert.ok(Math.abs(car.roll)<.9&&Math.abs(car.pitch)<1.1,`${where}: Wanken ${car.roll.toFixed(2)}, Nicken ${car.pitch.toFixed(2)}`);
    assert.ok(Number.isFinite(car.x+car.y+car.z+car.speed+car.yawRate)&&Math.abs(car.speed)<70&&Math.abs(car.yawRate)<8,`${where}: Zustand entgleist`);
    // One of the routes runs off the coast. A floating hull follows the waves.
    if(car.afloat){
      const water=waterLevel(route,car.x,car.y);
      assert.ok(Math.abs(car.z+boatHull.waterline-water)<1,`${where}: Rumpf bei ${car.z.toFixed(1)}, Wasserstand ${water.toFixed(1)}`);
    }else{
      const ground=route.surface(car.x,car.y);
      assert.ok(car.z>ground-.6&&car.z<ground+14,`${where}: Höhe ${car.z.toFixed(1)} über Grund ${ground.toFixed(1)}`);
    }
    if(car.airborne)air++;
    if(last-car.groundSpeed>4)crashes++;
    last=car.groundSpeed;
  }
  assert.ok(air<120*30*.25,`Start ${x}, ${y}: ${(air/120).toFixed(1)} s in der Luft`);
}
assert.ok(crashes>=3,`die Fahrten enthalten Zusammenstöße (${crashes})`);
console.log(`offroad ok: sieben Geländefahrten mit ${crashes} Zusammenstößen, das Auto bleibt auf den Rädern`);
