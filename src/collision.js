// Vertical interval of a collision circle in world metres. Touching a top
// from above (e.g. settling on a deck) must not cause a sideways impact.
export function overlapsHeight(o,low,high){
  // Regrowing stems with zero radius are still too small to stop a vehicle.
  return o.r!==0&&!(low>=o.top||high<=o.bottom);
}
