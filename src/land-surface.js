// Permanent ground cover, sampled without allocating a record per plant or
// fire cell. Water, tyre tracks and lava are live layers above this surface.
import {inTown,townGravel} from './regions.js';
import {townscapePaving,sweptPaving} from './townscape.js';
import {paseoPaving} from './promenade-plan.js';
import {visitorPaving} from './buildings/visitor-centre.js';
import {cortijoPaving} from './buildings/cortijo.js';
import {cliffBare} from './cliffs.js';
import {volcanoBare} from './volcano.js';

// Firm ground off the roads. Wheels keep their grip on compacted yards,
// the car park and the promenade, including their soft margins.
export function hardstanding(x,y){
  return Math.max(visitorPaving(x,y),cortijoPaving(x,y),paseoPaving(x,y));
}

// Also keep paving stones, courts and raked gravel free of roots.
function paving(route,x,y){
  return Math.max(townscapePaving(x,y),route.hardstanding(x,y),route.shrine.gravel(x,y),
    route.castle.paving(x,y),route.harbour.paving(x,y));
}

// A planted tree can stand in gravel and loose stones can lie on a bare
// slope. Neither belongs on a paved court, on a road or on a bridge.
export function plantable(route,x,y){
  return route.pavementDistance(x,y)>0&&route.harbour.deck(x,y)==null&&
    route.decks.height(x,y)==null&&paving(route,x,y)<.5;
}

// Fraction without spontaneous vegetation or fuel. Road edges are tested
// separately at each grass root on the GPU and at each fire cell on the CPU.
export function bareGround(route,x,y){
  return Math.max(paving(route,x,y),townGravel(x,y),cliffBare(x,y),volcanoBare(x,y),route.rockBare?.(x,y)??0);
}

// A swept surface excludes even loose gravel and fallen leaves.
export function sweptGround(x,y){
  return inTown(x,y)||sweptPaving(x,y)||paseoPaving(x,y)>0;
}
