import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The shader finds the storage slot of a cover tile from its tile index modulo
// the ring side. A GPU may divide by multiplying with a rounded reciprocal, so
// floor(tile/side) can be one off wherever tile is an exact multiple of side.
// The slot then points outside the ring and the whole 20 m tile disappears
// (seen at Y -900..-880: every 15th tile row of the near ground).
const reciprocalFloor=(tile,side)=>Math.floor(Math.fround(tile*Math.fround(1/side)));
const broken=[];
for(let tile=-300;tile<=300;tile++){
  const slot=tile-15*reciprocalFloor(tile,15);
  if(slot<0||slot>14)broken.push(tile);
}
assert.ok(broken.length>0,'a reciprocal division is expected to misplace some multiples of the side');

const source=readFileSync(new URL('../src/render.js',import.meta.url),'utf8');
const body=source.slice(source.indexOf('int coverIndex(ivec2 cell,int level){'),source.indexOf('vec4 coverCell('));
assert.ok(body.length>0,'coverIndex not found in the shader');
assert.ok(!/float\(side\)/.test(body),'coverIndex must not find the slot by float division');
// Integer remainder of a non-negative value is exact; the bias keeps it non-negative.
assert.match(body,/ivec2 slot=\(tile\+side\*65536\)%side;/);
// The same arithmetic on the CPU stays inside the ring for every tile of the world.
for(const side of [15,11,9])for(let tile=-4000;tile<=4000;tile++){
  const slot=(tile+side*65536)%side;
  assert.equal(slot,((tile%side)+side)%side);
}
console.log(`cover-slots ok: Reziprok-Division versetzt ${broken.length} von 601 Kacheln`);
