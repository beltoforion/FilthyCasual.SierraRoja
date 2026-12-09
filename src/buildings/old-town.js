// The old town of Puerto Sol, house by house (README "Häuser bauen"). The pilot is the street
// where the game starts: the north-south street at x = 416, both sides, from the first to
// the last cross street. Each of the old blocks' two footprints along it (scenery.js keeps
// laying them out, so the rest of the town stays as it was) is divided into two or three
// houses that share party walls; each house is a description for buildHouse (house.js).
import {buildHouse} from './house.js';
import {finishSteps,due} from '../engine/steps.js';

// The sides of the street grid's blocks [i,j] that the new houses take over: block column 1
// with its east side (side 1) and column 2 with its west side (side -1), in every row.
export const pilotSide=(i,j,side)=>(i===1&&side===1)||(i===2&&side===-1);

const ochre='dcb273',sienna='d7925f',rose='e6b9a6',cream='f0e4c6',blueGrey='d6d6ca',white='f2ebdb';
const green='3f6652',blue='4a7391',brown='6b4a36',oxblood='7c3a32',grey='5c7889',pale='dcd9cc',teal='5f8f88';
const home=(h,...bays)=>({h,bays});

// Per footprint, its houses in the order of their fronts from left to right as seen from
// the street (west side: south to north; east side: north to south). width in metres; the
// last house of a footprint takes what is left.
const plan={
  // ---- West side, block row 0: beside the car at the start ---------------------------
  '1,0':[
    {id:'W0a',width:8.5,bays:3,number:1,seed:11,colours:{wall:ochre,shutter:green,door:'5b3f2a'},
      style:{surround:'band',quoins:true,cornice:'moulded',groundShutters:true,flowers:.5},
      floors:[home(3.3,'window','door','window'),{...home(3.0,'window','french','window'),balcony:{type:'single',style:1,pots:1}}],
      roof:{type:'gable',pitch:.42,dormers:[1],chimneys:[[.75,.6]]},lamps:[{u:5.45,z:2.6}],street:{name:'CALLE DEL SOL',u:.75}},
    {id:'W0b',width:10,bays:4,number:3,seed:12,colours:{plinth:'b9ad98',wall:rose,shutter:grey,door:'4a3526',shop:'2f4a3c',stone:'b3a996'},
      style:{plinth:.45,surround:'band',cornice:'dentil',flowers:.35},
      floors:[home(3.5,'shop','shopdoor','shop','door'),{...home(3.05,'french','french','french','french'),balcony:{type:'long',style:1,pots:3,wash:true}},home(2.95,'window','window','window','window')],
      roof:{type:'gable',pitch:.4,chimneys:[[.2,.62],[.8,.3]]},shop:{name:'PANADERIA',kind:'bakery',awning:['a8452f','efe6d0'],lit:true,tone:1}},
    {id:'W0c',width:0,bays:3,number:5,seed:13,colours:{wall:cream,shutter:blue,door:'3d5a6e',stone:'a9a195'},
      style:{plinth:.8,surround:'lintel',quoins:true,cornice:'dentil',groundShutters:true},
      floors:[home(3.3,'window','door','gate'),{...home(3.05,'french','window','window'),balcony:{type:'single',style:2,pots:1}}],
      roof:{type:'terrace',rail:true},lamps:[{u:5.7,z:2.6}]},
  ],
  // ---- West side, row 1 ---------------------------------------------------------------
  '1,1':[
    {id:'W1a',width:9,bays:3,number:7,seed:21,colours:{plinth:'8a4f3f',wall:sienna,shutter:pale,door:'4a2f22',shop:'6b2a26',trim:'f1e6d0'},
      style:{plinthKind:'render',surround:'band',quoins:true,cornice:'moulded'},
      floors:[home(3.6,'shop','shopdoor','shop'),{...home(3.05,'french','french','french'),balcony:{type:'long',style:0,pots:2,wash:true}},home(2.9,'window','window','window')],
      roof:{type:'gable',pitch:.42,chimneys:[[.5,.65]]},shop:{name:'BAR SOL',kind:'bar',awning:['2f5d50','efe6d0'],reach:1.5,lit:true,tone:0},
      tables:[{u:1.5,pot:-1},{u:4.1},{u:7.4,pot:1}],sign:{u:8.6,text:'BAR',paint:'6b2a26'}},
    {id:'W1b',width:7.8,bays:3,number:9,seed:22,colours:{plinth:'a5a59e',wall:blueGrey,shutter:grey,door:'3a4a52',trim:'f4f0e6'},
      style:{plinth:.9,surround:'band',cornice:'dentil',band:'first',flowers:.4},
      floors:[home(3.3,'window','door','window'),{...home(3.0,'french','french','french'),balcony:{type:'single',style:1,pots:.6}},
        {...home(3.0,'window','french','window'),balcony:{type:'single',style:1,pots:1,wash:true}},home(2.8,'small','small','small')],
      roof:{type:'gable',pitch:.45,chimneys:[[.3,.6]]},lamps:[{u:5,z:2.6}]},
    {id:'W1c',width:0,bays:3,number:11,seed:23,colours:{plinth:'cdbb92',wall:white,shutter:oxblood,door:'5a3a28',base:'e4d3ad',tile:'b05f41'},
      style:{plinth:.6,plinthKind:'render',surround:'lintel',quoins:true,cornice:'rafters',flowers:.8,band:false},
      floors:[home(3.2,'gate','window','door'),home(2.95,'window','window','window')],
      roof:{type:'gable',pitch:.46,dormers:[0,2],chimneys:[[.5,.62]]}},
  ],
  // ---- West side, row 2: the arcade ---------------------------------------------------
  '1,2':[
    {id:'W2a',width:13,bays:4,number:13,seed:31,colours:{wall:'ddb271',shutter:green,door:'4f3626',shop:'3b4f5e',stone:'b7ab95'},
      style:{surround:'band',quoins:true,cornice:'dentil'},
      floors:[{h:3.7,bays:['arch','arch','arch','arch'],arcade:{depth:2.7,inner:['shop','shopdoor','shop','door']}},
        {...home(3.05,'window','french','french','window'),balcony:{type:'long',style:2,pots:2}},home(2.95,'window','window','window','window')],
      roof:{type:'gable',pitch:.38,chimneys:[[.25,.62],[.7,.62]]},shop:{name:'FRUTAS',kind:'grocer',lit:true,tone:1}},
    {id:'W2b',width:0,bays:3,number:15,seed:32,colours:{plinth:'b9a88c',wall:'e3ae9c',shutter:green,door:'4a3526'},
      style:{plinth:.7,surround:'lintel',quoins:true,cornice:'rafters',flowers:.4},
      floors:[home(3.3,'window','door','window'),{...home(3.05,'french','window','french'),balcony:{type:'single',style:0,pots:.8}},home(2.9,{kind:'loggia',span:2},'window')],
      roof:{type:'gable',pitch:.4,overhang:.6},lamps:[{u:5.9,z:2.6}]},
  ],
  // ---- West side, row 3 ---------------------------------------------------------------
  '1,3':[
    {id:'W3a',width:9,bays:3,number:17,seed:41,colours:{wall:'efe2c0',shutter:teal,door:'5a3a28'},
      style:{plinth:.6,surround:'band',quoins:true,cornice:'moulded',rustic:true},
      floors:[home(3.4,'door','window','window'),{...home(3.0,'french','french','french'),balcony:{type:'juliet',style:1}},home(3.0,'window','window','window'),home(2.8,'window','small','window')],
      roof:{type:'gable',pitch:.42},sign:{u:.5,text:'HOSTAL',paint:'27456e'}},
    {id:'W3b',width:7.4,bays:2,number:19,seed:42,colours:{plinth:'a86c48',wall:'d48c5b',shutter:pale,door:'3f2c20'},
      style:{plinth:.55,plinthKind:'render',surround:'band',cornice:'moulded',groundShutters:true},
      floors:[home(3.3,'gate','door'),{...home(3.05,'french','window'),balcony:{type:'single',style:2,pots:1,wash:true}}],
      roof:{type:'terrace',rail:false,pergola:.5,stair:.1,line:.3,tank:.6}},
    {id:'W3c',width:0,bays:3,number:21,seed:43,colours:{wall:'d2d4cb',shutter:blue,door:'3a4a52',shop:'5a2f2a'},
      style:{surround:'band',quoins:true,cornice:'dentil'},
      floors:[home(3.5,'shop','shopdoor','window'),{...home(3.05,'window','french','window'),balcony:{type:'single',style:1,pots:1}},home(2.9,'window','window','window')],
      roof:{type:'gable',pitch:.42,dormers:[1]},shop:{name:'ESTANCO',kind:'books',painted:true,tone:1},sign:{u:8.0,text:'TABACOS',paint:'5a2f2a'}},
  ],
  // ---- East side, row 0: on the right at the start ------------------------------------
  '2,0':[
    {id:'E0c',width:8.1,bays:3,number:2,seed:51,colours:{plinth:'b5aa97',wall:'eee1c1',shutter:green,door:'4a3526',shop:'2f4f6b'},
      style:{plinth:.45,surround:'band',quoins:true,cornice:'moulded',flowers:.4},
      floors:[home(3.5,'shop','shopdoor','shop'),{...home(3.05,'french','window','french'),balcony:{type:'single',style:0,pots:1}},home(2.9,'window','window','window')],
      roof:{type:'gable',pitch:.42},shop:{name:'ULTRAMARINOS',kind:'grocer',awning:['c9973f','efe6d0'],awningKind:'long',stripe:.42,lit:true,tone:1},street:{name:'CALLE DEL SOL',end:-1,u:8.2,z:2.9}},
    {id:'E0b',width:7.5,bays:2,number:4,seed:52,colours:{plinth:'a8694a',wall:'cf8658',shutter:pale,door:'3f2c20',tile:'b56a47'},
      style:{plinth:.7,plinthKind:'render',surround:'lintel',cornice:'rafters',groundShutters:true,flowers:.6},
      floors:[home(3.3,'door','window'),{...home(3.0,'window','french'),balcony:{type:'single',style:1,pots:1}}],
      roof:{type:'gable',pitch:.46,dormers:[0],chimneys:[[.7,.62]]},lamps:[{u:.75,z:2.6}]},
    {id:'E0a',width:0,bays:3,number:6,seed:53,colours:{plinth:'a7a8a2',wall:'d5d6cc',shutter:grey,door:'34444c',trim:'f4f0e6'},
      style:{plinth:.85,surround:'band',quoins:true,cornice:'dentil'},
      floors:[home(3.4,'window','window','door'),{...home(3.05,'french','french','french'),balcony:{type:'long',style:2,pots:2}},home(2.9,'window','window','window')],
      roof:{type:'gable',pitch:.4,chimneys:[[.3,.6]]}},
  ],
  // ---- East side, row 1: the house with the passage and the house of balconies --------
  '2,1':[
    {id:'E1b',width:12.2,bays:4,number:8,seed:61,colours:{wall:'efe7d6',shutter:blue,door:'3d5a6e',stone:'b3a996'},
      style:{plinth:.6,surround:'lintel',quoins:true,cornice:'moulded',flowers:.5},
      floors:[home(3.6,'window',{kind:'passage',span:2},'door'),{...home(3.05,'window','french','french','window'),balcony:{type:'long',style:1,pots:2}},home(2.9,'window','window','window','window')],
      roof:{type:'gable',pitch:.4,chimneys:[[.15,.62],[.85,.62]]},lamps:[{u:1.9,z:2.9},{u:8.55,z:2.9}]},
    {id:'E1a',width:0,bays:4,number:10,seed:62,colours:{plinth:'b3a488',wall:'d9b070',shutter:green,door:'4a3526',base:'d9c7a0'},
      style:{plinth:.75,surround:'band',quoins:true,cornice:'dentil',rustic:true,flowers:.3},
      floors:[home(3.4,'window','door','window','window'),{...home(3.1,'french','french','french','french'),balcony:{type:'long',style:1,pots:4,wash:true}},
        {...home(3.0,'french','french','french','french'),balcony:{type:'single',style:0,pots:.5,wash:true}},home(2.85,'window','window','window','window')],
      roof:{type:'gable',pitch:.4,chimneys:[[.25,.62],[.75,.62]]}},
  ],
  // ---- East side, row 2 ---------------------------------------------------------------
  '2,2':[
    {id:'E2b',width:13.4,bays:4,number:12,seed:71,colours:{wall:'f0e3c3',shutter:oxblood,door:'5a3a28',shop:'3f5a4c'},
      style:{surround:'band',quoins:true,cornice:'dentil'},
      floors:[home(3.6,'shop','shopdoor','shop','door'),{...home(3.05,'french','french','french','french'),balcony:{type:'long',bays:[1,2],style:1,pots:2}},home(2.95,'window','window','window','window')],
      roof:{type:'terrace',rail:true,pergola:.5,stair:.08,line:.25,tank:.2},shop:{name:'LIBRERIA',kind:'books',awning:['e3d6b8'],reach:1.05,lit:true,tone:1}},
    {id:'E2a',width:0,bays:3,number:14,seed:72,colours:{plinth:'b98f80',wall:'e2ac99',shutter:pale,door:'3f2c20'},
      style:{plinth:.9,plinthKind:'render',surround:'band',quoins:true,cornice:'moulded',flowers:.3},
      floors:[home(3.4,'door','window','window'),{...home(3.05,'french','french','french'),balcony:{type:'single',style:2,pots:.7}},
        {...home(3.0,'window','french','window'),balcony:{type:'juliet',style:0}},home(2.85,{kind:'loggia',span:3})],
      roof:{type:'gable',pitch:.38,overhang:.6}},
  ],
  // ---- East side, row 3 ---------------------------------------------------------------
  '2,3':[
    {id:'E3c',width:9.3,bays:3,number:16,seed:81,colours:{plinth:'ada08c',wall:'d99561',shutter:green,door:'4a3526'},
      style:{plinth:.6,surround:'lintel',quoins:true,cornice:'moulded',flowers:.4},
      floors:[home(3.3,'window','door','window'),{...home(3.05,'french','window','french'),balcony:{type:'single',style:1,pots:1}},home(2.9,'window','window','window')],
      roof:{type:'gable',pitch:.42,dormers:[1]}},
    {id:'E3b',width:10,bays:4,number:18,seed:82,colours:{wall:'cfd3cb',shutter:blue,door:'34444c',shop:'27456e',trim:'f4f0e6'},
      style:{plinth:.45,surround:'band',cornice:'dentil'},
      floors:[home(3.5,'shop','shopdoor','shop','door'),{...home(3.05,'window','french','french','window'),balcony:{type:'long',style:0,pots:2,wash:true}},home(2.9,'window','window','window','window')],
      roof:{type:'gable',pitch:.4},shop:{name:'PESCADERIA',kind:'fish',awning:['27456e','efe9dc'],stripe:.55,reach:1.5,tone:2}},
    {id:'E3a',width:0,bays:2,number:20,seed:83,colours:{plinth:'b08d58',wall:'d8ae6e',shutter:brown,door:'3f2c20'},
      style:{plinth:.5,plinthKind:'render',surround:'band',quoins:true,cornice:'rafters',groundShutters:true,flowers:.7},
      floors:[home(3.3,'door','gate'),{...home(3.0,'window','window')}],
      roof:{type:'gable',pitch:.46,dormers:[0]}},
  ],
};
// How high a house covers its neighbour's end wall, above its own ground floor.
const cover=s=>s.floors.reduce((z,f)=>z+f.h,0)+(s.roof.type==='terrace'?.95:0);

// Builds the pilot street. footprints: Map 'i,j' -> {cx,cy,w,d,side} of the old building
// each row of houses replaces (its middle, its extent across and along the street).
export function addOldTown(...args){return finishSteps(addOldTownSteps(...args))}
export function* addOldTownSteps(cloud,route,height,obstacle,facades,footprints){
  facades.lamps??=[];
  const env={height,obstacle,shelters:route.rainShelters,lamps:facades.lamps},houses=[];
  for(const [key,list] of Object.entries(plan)){if(due())yield;
    const p=footprints.get(key);
    if(!p)continue;
    const west=p.side>0,front=p.cx+p.side*p.w/2,angle=west?Math.PI/2:-Math.PI/2;
    let used=0;
    const specs=list.map((s,k)=>{
      const width=s.width||p.d-used,at=[front,west?p.cy-p.d/2+used:p.cy+p.d/2-used];
      used+=width;
      return {...s,width,depth:p.w,at,angle};
    });
    // The ground floor of each house, to tell a house how high its neighbours stand.
    const levels=specs.map(s=>{
      let top=-Infinity;
      for(const t of [0,.2,.4,.6,.8,1]){const u=t*s.width;top=Math.max(top,height(s.at[0]+Math.cos(s.angle)*u+Math.sin(s.angle)*.5,s.at[1]+Math.sin(s.angle)*u-Math.cos(s.angle)*.5))}
      return top+.12;
    });
    specs.forEach((s,k)=>{
      s.base=levels[k];
      s.left=k?{eaves:levels[k-1]+cover(specs[k-1])-levels[k]}:{open:true};
      s.right=k<specs.length-1?{eaves:levels[k+1]+cover(specs[k+1])-levels[k]}:{open:true};
      houses.push(buildHouse(cloud,s,env));
    });
  }
  // footprints: what scenery.js handed over, to build the street again (tests/old-town.mjs).
  route.oldTown={houses,lamps:facades.lamps,footprints};
  return houses;
}
