import {makeFrame,FAR,NEAR,CLOSE} from './buildings/kit.js';
import {rgb} from './cloud.js';
import {roomCode} from './buildings/house-shader.js';

const iron=rgb('303d43'),teal=rgb('236963'),cedar=rgb('b97447'),blue=rgb('145288');
const paper=rgb('f1e8cf'),gold=rgb('f2af38'),steel=rgb('919b9b'),black=rgb('212426');
const lamp={layer:12,material:roomCode({lit:true,lamp:true,tone:1})};

// Local +v points into the block. The pavement runs from the kerb
// (18.05 m from the centre) to the house fronts (at most 14.75 m).
export function furnishBlock(cloud,route,height,obstacle,cx,cy,i,j){
  function at(u,v,angle){
    const x=cx+u,y=cy+v;
    return makeFrame(cloud,[x,y],angle,height(x,y)+.14);
  }
  function foot(f,u,v,r,h){
    const [x,y,z]=f.P(u,v,0);
    obstacle(x,y,r,z+h,z-.14);
  }
  function bench(f){
    for(const u of [-.76,.76]){
      f.box([u,0,.19],[.065,.24,.22],iron,NEAR);
      f.beam([u,.22,.35],[u,.32,.96],.054,.05,iron,NEAR);
      foot(f,u,0,.29,.94);
    }
    for(let n=0;n<4;n++)f.box([0,-.224+n*.145,.44],[1.06,.062,.032],cedar,NEAR);
    for(let n=0;n<3;n++)f.box([0,.222+n*.023,.59+n*.14],[1.06,.032,.057],cedar,NEAR);
  }
  function bin(f,lid){
    f.box([0,0,.46],[.29,.26,.42],teal,NEAR);
    f.box([0,0,.90],[.32,.29,.06],lid,NEAR);
    f.box([0,-.27,.75],[.19,.018,.07],black,NEAR);
    for(const s of [-1,1]){
      f.box([s*.245,.19,.085],[.056,.088,.09],black,CLOSE);
      f.box([s*.19,-.268,.41],[.018,.016,.23],iron,CLOSE);
    }
    foot(f,0,0,.32,.95);
  }
  function sign(f,stop){
    f.box([0,0,1.16],[.036,.036,1.19],steel,NEAR);
    f.box([0,0,2.24],[.34,.04,.37],blue,NEAR);
    foot(f,0,0,.075,2.61);
    if(stop){
      // A bus pictogram with a windscreen, destination panel and wheels.
      f.box([0,-.05,2.24],[.22,.015,.24],paper,NEAR);
      f.box([0,-.071,2.26],[.17,.012,.092],blue,NEAR);
      f.box([0,-.071,2.411],[.145,.012,.025],gold,NEAR);
      for(const s of [-1,1]){
        f.box([s*.144,-.07,2.09],[.033,.013,.028],blue,NEAR);
        f.box([s*.144,-.05,1.97],[.046,.016,.052],paper,NEAR);
      }
    }else{
      // Parking.
      f.box([-.112,-.052,2.24],[.041,.014,.235],paper,NEAR);
      for(const h of [2.242,2.442])f.box([.02,-.052,h],[.129,.014,.033],paper,NEAR);
      f.box([.131,-.052,2.34],[.036,.014,.10],paper,NEAR);
    }
  }
  function shelter(f){
    for(const u of [-1.76,1.76]){
      f.box([u,.62,1.19],[.065,.07,1.24],teal,FAR);
      f.box([u,0,2.34],[.06,.81,.065],iron,NEAR);
      foot(f,u,.62,.14,2.44);
    }
    f.box([0,0,2.49],[2.12,.91,.095],teal,FAR);
    f.box([0,-.915,2.49],[2.1,.018,.042],gold,NEAR);
    f.box([0,-.37,2.377],[1.5,.061,.021],paper,lamp);
    f.box([0,.62,1.04],[1.78,.036,.061],teal,NEAR);
    f.box([1.37,.60,1.52],[.33,.047,.55],iron,NEAR);
    f.box([1.37,.54,1.52],[.284,.021,.51],paper,NEAR);
    for(let k=0;k<8;k++)f.box([1.37,.51,1.91-k*.106],[.22,.012,k?.011:.045],k?steel:blue,CLOSE);
    foot(f,1.37,.60,.25,2.1);
    bench(f.face(-.34,.17,0));
    const [x,y,z]=f.P(0,0,2.59);
    route.rainShelters.push([x-2.12,y-.91,x+2.12,y+.91,z]);
  }
  // Opposite stops serve the east-west streets through the centre.
  const north=(j===0||j===2)&&i!==0,south=(j===1||j===3)&&i!==0;
  if(north)shelter(at(-4,16.45,Math.PI));
  else bench(at(-6,16.55,Math.PI));
  if(south)shelter(at(-5,-16.45,0));
  else bench(at(-8,-16.6,0));
  if(north)sign(at(-6.7,17.29,Math.PI/2),true);
  if(south)sign(at(-2.3,-17.29,-Math.PI/2),true);
  bin(at(-11.4,-16.78,0),i%2?gold:teal);
  bin(at(8.7,16.84,Math.PI),j%2?blue:teal);
  bin(at(16.99,7,Math.PI/2),teal);
  sign(at(17.25,-10,0),false);
  sign(at(-17.25,10,Math.PI),false);
}
