// Test clouds for the morph facility (engine/morph.js), shown on the bench page
// (bench.html?morphdemo=1) in the place of the player's car: a sphere, a cube
// and a small tree that have nothing in common, not even their splat counts,
// and the sphere's swarm. The cube and the tree are filled up to the sphere's
// count and paired with it automatically (matchForm).
import {writeSplat,towards,recordFloats} from './engine/splat-format.js';
import {makeMorphSet,morphWave,matchForm,scatterForm} from './engine/morph.js';

const unit=v=>{const l=Math.hypot(...v);return v.map(x=>x/l)};

// A sphere of radius 1 around (0,0,1.3): flat discs on a spiral, in latitude bands.
function sphere(count=6000){
  const records=new Float32Array(count*recordFloats),size=1.9/Math.sqrt(count);
  for(let i=0;i<count;i++){
    const z=1-2*(i+.5)/count,r=Math.sqrt(1-z*z),a=i*2.399963;
    const n=[r*Math.cos(a),r*Math.sin(a),z],band=Math.floor((z+1)*4)%2;
    writeSplat(records,i,{position:[n[0],n[1],1.3+n[2]],axes:[size,size,size*.25],rotation:towards(n),
      colour:band?[.16,.42,.86]:[.93,.94,.96],opacity:.98,type:1});
  }
  return records;
}
// A cube of 1.7 m: a grid of discs on each face, each face its own orange.
function cube(perSide=30){
  const count=6*perSide*perSide,records=new Float32Array(count*recordFloats),half=.85,size=1.25*half/perSide;
  let i=0;
  for(let face=0;face<6;face++){
    const axis=face>>1,sign=face&1?1:-1,n=[0,0,0];n[axis]=sign;
    const shade=[.72,1,.6,.86,.5,1.08][face];
    for(let u=0;u<perSide;u++)for(let v=0;v<perSide;v++){
      const p=[0,0,0];
      p[axis]=sign*half;p[(axis+1)%3]=((u+.5)/perSide*2-1)*half;p[(axis+2)%3]=((v+.5)/perSide*2-1)*half;
      writeSplat(records,i++,{position:[p[0],p[1],1.15+p[2]],axes:[size,size,size*.25],rotation:towards(n),
        colour:[.95*shade,.47*shade,.10*shade].map(c=>Math.min(1,c)),opacity:.98,type:1});
    }
  }
  return records;
}
// A small tree: a trunk of rings and a crown of leaf discs, about 2.6 m tall.
function tree(leaves=3600){
  const rings=40,around=15,count=rings*around+leaves,records=new Float32Array(count*recordFloats);
  let i=0;
  for(let r=0;r<rings;r++)for(let k=0;k<around;k++){
    const z=.03+1.25*r/rings,radius=.13-.05*r/rings,a=(k+.5*(r%2))*2*Math.PI/around,n=[Math.cos(a),Math.sin(a),0];
    writeSplat(records,i++,{position:[radius*n[0],radius*n[1],z],axes:[.035,.035,.012],rotation:towards(n),
      colour:[.34,.23,.14].map(c=>c*(.8+.4*((r*7+k*3)%5)/5)),opacity:.98,type:1});
  }
  for(let l=0;l<leaves;l++){
    // Leaves fill an egg-shaped crown, denser towards its skin.
    const z=1-2*(l+.5)/leaves,r=Math.sqrt(1-z*z),a=l*2.399963,depth=.55+.45*((l*37)%101)/101;
    const n=unit([r*Math.cos(a),r*Math.sin(a),z+.25]);
    const p=[.82*depth*r*Math.cos(a),.82*depth*r*Math.sin(a),1.78+.86*depth*z];
    const light=.62+.5*(.5+.5*n[2])*depth;
    writeSplat(records,i++,{position:p,axes:[.062,.045,.012],rotation:towards(n),
      colour:[.16*light,.46*light,.13*light],opacity:.96,type:1});
  }
  return records;
}

// A stand-in for the player's car in the renderer: no wheels, no lamps, four forms.
export function makeMorphDemo(){
  const base=sphere();
  const morph=makeMorphSet({count:base.length/recordFloats,base,name:'sphere',
    // The wave runs from the top down; each splat starts a little early or late.
    wave:morphWave({from:[0,0,2.7],to:[0,0,.1],width:.45,wobble:.04,stagger:.12})});
  morph.add({name:'cube',records:matchForm(base,cube())});
  morph.add({name:'tree',records:matchForm(base,tree())});
  morph.add({name:'swarm',...scatterForm(base,{spread:1.7,jitter:.5,size:.012,colour:[1,.72,.3],type:1})});
  return {count:morph.count,packed:base,wheels:[],parts:[],morph};
}
