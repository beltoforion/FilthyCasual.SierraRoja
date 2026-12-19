// The open country away from the authored regions. A slow climate map of
// warmth and moisture assigns every place a biome; the same coordinates always
// give the same answer, kilometres from the roads as well as next to them.
import {clamp} from './cloud.js';

function hash(ix,iy,seed){
  let h=Math.imul(ix,374761393)^Math.imul(iy,668265263)^Math.imul(seed+1,1274126177);
  h=Math.imul(h^(h>>>13),1274126177);
  return ((h^(h>>>16))>>>0)/4294967296;
}
// Smooth value noise in 0..1 with one feature per unit.
export function noise(x,y,seed=0){
  const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;
  const u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
  const a=hash(ix,iy,seed),b=hash(ix+1,iy,seed),c=hash(ix,iy+1,seed),d=hash(ix+1,iy+1,seed);
  return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;
}
// Two octaves, stretched so the whole range 0..1 occurs.
function climate(x,y,size,seed){
  const n=.68*noise(x/size,y/size,seed)+.32*noise(x/(size*.41)+7.3,y/(size*.41)-3.1,seed+17);
  return clamp(.5+(n-.5)*2.3,0,1);
}

// warm, wet: where the biome sits in the climate; soil: ground colour;
// bare: share of the ground that carries no grass; mottle (optional): patches of a second
// colour about `size` metres across over up to `share` of the ground, as the dark carpet of
// the heath's shrubs between its pale stony ground (wilds.js soil).
export const biomes=[
  {key:'desert',  name:'Desierto Rojo',       type:'Desert',    warm:.84,wet:.14,soil:[.73,.50,.36],bare:0.62},
  {key:'badlands',name:'Tierras de Piedra',   type:'Badlands',  warm:.56,wet:.07,soil:[.68,.54,.41],bare:.55,
    mottle:{colour:[.32,.37,.22],size:61,share:.74}},
  {key:'savanna', name:'Sabana Dorada',       type:'Savanna',   warm:.88,wet:.50,soil:[.72,.61,.38],bare:0},
  {key:'lavender',name:'Campos de Lavanda',   type:'Heath',     warm:.60,wet:.38,soil:[.62,.56,.45],bare:0.3,
    mottle:{colour:[.31,.34,.22],size:34,share:.85}},
  {key:'pines',   name:'Bosque de Pinos',     type:'Forest',    warm:.40,wet:.62,soil:[.42,.43,.30],bare:0.3},
  {key:'blossom', name:'Valle de los Cerezos',type:'Orchard',   warm:.64,wet:.84,soil:[.47,.55,.33],bare:0},
  {key:'autumn',  name:'Bosque de Otoño',     type:'Woodland',  warm:.30,wet:.90,soil:[.52,.40,.25],bare:0.42},
  {key:'snow',    name:'Altiplano Nevado',    type:'Highland',  warm:.06,wet:.50,soil:[.90,.92,.95],bare:0.93},
];
export const biomeIndex=Object.fromEntries(biomes.map((b,i)=>[b.key,i]));

const size=2400;
export const moistureAt=(x,y)=>climate(x+4100,y-2700,size*.87,29);
// Weights of all biomes at a place (they sum to 1) and the strongest one.
// Borders are a few dozen metres wide, so neighbouring biomes interleave.
// warmer shifts the climate, for places that should stay free of snow.
export function biomeAt(x,y,weights=new Float32Array(biomes.length),warmer=0){
  // Break up long climate contours with local variation in drainage.
  const warm=clamp(climate(x,y,size,11)+warmer+.062*(noise(x/157,y/141,381)-.5),0,1);
  const wet=clamp(moistureAt(x,y)+.085*(noise(x/97,y/130,382)-.5),0,1);
  let sum=0,best=0;
  for(let i=0;i<biomes.length;i++){
    const b=biomes[i],d=(warm-b.warm)**2+(wet-b.wet)**2;
    weights[i]=Math.exp(-d*116);sum+=weights[i];
    if(weights[i]>weights[best])best=i;
  }
  for(let i=0;i<biomes.length;i++)weights[i]/=sum;
  return {index:best,weights};
}

// The trees of open country as single crowns (the recipes of wilds.js, seen from afar):
// trees per hectare, radius and height of a crown in metres, and its colours.
export const stands={desert:[4,1.3,3,[[.30,.36,.22]]],badlands:[18,2.4,5.8,[[.25,.30,.20],[.34,.36,.19]]],savanna:[10,3.8,5.5,[[.36,.42,.20],[.42,.44,.22]]],
  lavender:[12,2.6,7.5,[[.13,.17,.10],[.16,.21,.12],[.11,.17,.10],[.20,.24,.14]]],pines:[65,4.4,13,[[.13,.22,.11],[.17,.26,.12],[.20,.27,.13]]],
  blossom:[22,3.2,5.5,[[.86,.66,.72],[.90,.76,.80],[.24,.34,.16]]],autumn:[33,3,10,[[.80,.55,.15],[.78,.36,.12],[.70,.46,.14]]],
  snow:[11,2.3,11,[[.10,.17,.12],[.13,.20,.14],[.20,.25,.22]]]};
