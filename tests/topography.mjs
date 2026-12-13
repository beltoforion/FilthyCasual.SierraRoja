import assert from 'node:assert/strict';
import {elevation,slopes} from '../src/world.js';
import {shoreline} from '../src/regions.js';
import {inlandWater,shoreAt} from '../src/waters.js';

// The sea lies at height 0 east of the shoreline. Behind the beach no land lies below it.
// In the valleys of the inland waters (waters.js) the beds lie under their water and the
// banks of the tidal Ría come down to the sea's level: there dry land lies above its own water.
let lowest=Infinity,lowestAt=null,count=0;
for(let y=-9000;y<=9000;y+=83)for(let x=-9000;x<shoreline(y)-30;x+=89){
  const z=elevation(x,y);count++;
  const bank=shoreAt(x,y);
  if(bank&&bank.weight>.02){
    assert.ok(inlandWater(x,y,z)||z>=bank.level-.02,`trockenes Land unter seinem Gewässer bei ${x},${y}: ${z.toFixed(2)} m unter ${bank.level.toFixed(2)} m`);
    continue;
  }
  if(z<lowest){lowest=z;lowestAt=[x,y]}
}
assert.ok(lowest>=.8,`Land unter dem Meeresspiegel: ${lowest.toFixed(1)} m bei ${lowestAt}`);

// The land rises inland: plains at the coast, hills behind them, highlands far away.
const band=(from,to)=>{
  let sum=0,n=0;
  for(let y=-9000;y<=9000;y+=211)for(let d=from;d<to;d+=97){sum+=elevation(shoreline(y)-d,y);n++}
  return sum/n;
};
const coast=band(250,900),hills=band(1500,2600),highland=band(4500,7000);
assert.ok(coast<16&&hills>coast+8&&highland>hills+25,`Küste ${coast.toFixed(0)} m, Hügel ${hills.toFixed(0)} m, Hochland ${highland.toFixed(0)} m`);

// On the flood map the old hills produced nearly identical east-west
// bands every 2π × 145 m. Count low ground along each transect, allowing
// for the inland rise of the plains, and check for a repeating pattern.
const low=[];
for(let y=-1800;y<=2400;y+=24){
  let cells=0;
  for(let x=-3200;x<480;x+=24)if(elevation(x,y)<4.8+.0055*(shoreline(y)-x))cells++;
  low.push(cells);
}
const mean=low.reduce((a,b)=>a+b,0)/low.length;
for(let lag=30;lag<=46;lag++){
  let aa=0,bb=0,ab=0;
  for(let i=lag;i<low.length;i++){
    const a=low[i]-mean,b=low[i-lag]-mean;
    aa+=a*a;bb+=b*b;ab+=a*b;
  }
  assert.ok(ab<.65*Math.sqrt(aa*bb),`Tiefland wiederholt sich alle ${lag*24} m`);
}

// Valleys drain to the sea: the lowest ground at each distance from the coast keeps rising inland.
// This holds from the coast to the foothills; among the mountains the valleys wind around the massifs.
let before=-Infinity;
for(let d=300;d<=3200;d+=175){
  let floor=Infinity;
  // Where a river or a lake lies, its surface is the floor of the valley, not its bed.
  for(let y=-9000;y<=9000;y+=47){
    const x=shoreline(y)-d,z=elevation(x,y);
    floor=Math.min(floor,inlandWater(x,y,z)?.level??z);
  }
  assert.ok(floor>before-1.5,`Talboden fällt landeinwärts ab bei ${d} m: ${floor.toFixed(1)} nach ${before.toFixed(1)}`);
  before=Math.max(before,floor);
}

// Far from the roads there are real mountains, not the same wave again and again.
let peak=0;
for(let y=-9000;y<=9000;y+=131)for(let x=-9000;x<-3500;x+=137)peak=Math.max(peak,elevation(x,y));
assert.ok(peak>150,`höchster Berg im Hinterland nur ${peak.toFixed(0)} m`);

// The slope the game reports is the slope of this ground, everywhere.
let worst=0;
for(let i=0;i<4000;i++){
  const x=-9000+((i*7919)%9500),y=-9000+((i*104729)%18000);
  if(shoreline(y)-x<30)continue;
  const [sx,sy]=slopes(x,y),h=.25;
  const nx=(elevation(x+h,y)-elevation(x-h,y))/(2*h),ny=(elevation(x,y+h)-elevation(x,y-h))/(2*h);
  worst=Math.max(worst,Math.abs(sx-nx),Math.abs(sy-ny));
}
assert.ok(worst<.02,`Neigung weicht ab: ${worst.toFixed(3)}`);

console.log(`topography ok: tiefster Punkt ${lowest.toFixed(1)} m, Küste ${coast.toFixed(0)} m, Hügel ${hills.toFixed(0)} m, Hochland ${highland.toFixed(0)} m, Gipfel ${peak.toFixed(0)} m (${count} Proben)`);
