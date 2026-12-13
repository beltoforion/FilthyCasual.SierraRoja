// The open country's first plants appear about 100 m from the through roads.
// Within that gap a few ridges and copses follow the land across the bends.
// Coordinates are world metres. Each group has its own seed, so editing one
// stand can't re-roll the rest of the landscape.
import {random,TAU} from './cloud.js';
import {wildHeight,wildInstance,wildRadius} from './wilds.js';
import {visitorClearing} from './buildings/visitor-centre.js';
import {watersWet} from './waters.js';
import {inFarmland} from './farmland.js';
import {duneField} from './dunes.js';
import {due} from './engine/steps.js';

// The old roadside scatter assumes every treeless verge is desert.
export function coolRoadside(x,y){
  return x>-440&&x<10&&y>1090&&y<1490 ||
    x< -939&&x> -1400&&y< -72&&y> -320;
}

// Canopy species with height ranges, smaller plants in drifts of one species.
// Repeat a species to give it more weight in the mix.
const pine=['pine',8,16],juniper=['juniper',1.8,4],heath=['garrigue',2.4,5.3],oak=['holmOak',5,9];
const firWood={trees:[pine,['fir',9,16],['spruce',10,18],['spruceOld',13,21],['spruceYoung',2,6],juniper],
  ground:['fern','fern','bluebells','dryShrub','goldGrass'],count:24};
const foothill={trees:[pine,pine,['umbrella',6,10],juniper,juniper,heath],
  ground:['dryShrub','fern','goldGrass','rosemary'],count:12};
const blossom={trees:[['cherry',4,8],['cherry',4,7],['oak',5,10],heath],
  ground:['daisies','bluebells','goldGrass','lavender'],count:12};
const lavender={trees:[heath,heath,heath,oak,['corkOak',6,10],['olive',4,6]],
  ground:['lavender','lavender','lavender','thyme','rosemary','cistus','poppies'],count:16};
const grassland={trees:[['acacia',5,9],oak,heath,heath],
  ground:['goldGrass','goldGrass','dryShrub','poppies'],count:7};
const desert={trees:[['saguaro',2.8,6.6],['ocotillo',2.3,4],['cholla',1,1.9],juniper],
  ground:['dryShrub','dryShrub','goldGrass','pricklyPear','barrel'],count:6};
const coast={trees:[['cholla',.8,1.4]],ground:['pricklyPear','barrel','dryShrub','goldGrass'],count:3};

// [east, north, long and short radii, direction in degrees]. Leave breaks on
// the outside of the hairpins for views up the valley and back to the cone.
const stands=[
  [foothill,[
    [-1060,-273,30,17,28],[-1092,-343,27,15,-18],[-1130,-301,35,20,45],
    [-1333,-166,36,21,-45],[-1296,-135,42,19,10],[-1268,-208,29,14,-13],
    [-1226,-171,23,15,62],[-1182,-233,35,17,40],[-1124,-179,36,17,-28],
    [-1089,-237,22,12,8],[-992,-277,24,16,24]]],
  [firWood,[
    [-1149,-385,32,14,-42],[-1194,-341,41,17,13],[-1234,-318,30,21,68],
    [-1214,-402,23,16,-24],[-1270,-397,38,19,63],[-1300,-447,39,22,-30],
    [-1256,-464,30,17,51],[-1163,-451,46,22,21],[-1110,-430,36,20,-42],
    [-1128,-525,35,19,73],[-1189,-516,39,21,26],[-1228,-491,25,15,-38],
    [-1175,-585,31,16,19],[-1214,-612,41,23,60],[-1259,-548,35,16,8],
    [-1316,-544,40,22,60],[-1302,-619,24,15,11],[-1353,-641,26,15,-33]]],
  [blossom,[
    [-87,1218,30,16,41],[-132,1193,28,17,14],[-153,1279,32,19,-53],
    [-202,1249,23,13,31],[-225,1200,40,17,-25],[-242,1341,37,18,6]]],
  [lavender,[
    [-295,1161,28,15,-11],[-313,1204,35,14,39],[-260,1206,20,12,-30],
    [-276,1230,20,12,58],[-246,1255,25,16,-40],[-294,1288,39,22,34],
    [-199,1302,31,14,-30],[-267,1342,26,16,-47],[-334,1350,33,16,68],
    [-364,1398,29,16,-31],[-399,1431,33,17,-50]]],
  [grassland,[
    [-194,1352,37,23,10],[-284,1382,28,19,62],[-328,1443,38,19,-42]]],
  [desert,[
    [-514,-563,33,13,-21],[-455,-543,40,17,27],[-399,-600,29,15,-36],
    [-354,-564,29,13,-16],[-294,-612,32,16,18],[-264,-573,34,14,21],
    [-220,-555,25,13,23],[-241,-518,31,14,-50],[-236,-465,25,13,67],
    [-190,-521,23,16,31],[-271,-421,25,16,-18],[-153,-581,30,17,46],
    [-110,-607,31,13,12],[-91,-550,36,17,72],[-30,-536,29,16,-21],
    [-55,-471,32,18,72],[-4,-436,18,13,71],[-31,-388,25,12,-12],
    [-237,-638,32,16,-14],[-171,-624,26,14,-26],[-137,-681,45,19,7],
    [-88,-652,25,17,64],[-45,-706,37,16,-7],[3,-686,41,17,-47],
    [63,-750,36,17,-30],[128,-733,39,16,13],[125,-786,23,13,42]]],
  // Inland shoulder only. The view east across the strait stays low and open.
  [coast,[
    [590,-726,22,12,-28],[513,-749,29,16,-10],[530,-786,26,13,61],
    [539,-821,25,14,-17],[544,-852,22,9,83],[508,-975,20,11,38]]]
];

// [east, north, exposed height, strike]. Slabs step down along the same
// bedding. Old basalt flows end instead in a scatter of dark angular blocks.
const ridges=[
  ['Granite',[
    [-1101,-305,3.8,17],[-1182,-371,5,21],[-1222,-349,7,30],[-1260,-425,6.3,64],
    [-1191,-439,4.6,-40],[-1141,-470,5.4,-34],[-1176,-534,4.8,18],
    [-1213,-583,7.4,14],[-1280,-562,5.3,26],[-1335,-623,6,9],
    [-151,1252,2.4,-41],[-219,1261,2.9,-38],[-275,1197,2.6,27],
    [-265,1293,3.7,-32],[-315,1392,3.5,-8],[-367,1412,2.7,-23]]],
  ['Basalt',[[-1340,-120,4.1,-48],[-1279,-206,4.6,-49],[-1239,-181,3.8,-73],
    [-1180,-192,3.4,-53],[-1144,-225,3.3,-52],[-1050,-225,2.7,-59],[-963,-229,3.6,-68]]],
  ['Red',[
    [-502,-524,5.2,-28],[-418,-598,6.3,-22],[-337,-557,3.2,-31],[-294,-567,5.6,-23],
    [-259,-628,4.1,-14],[-193,-550,3.9,-37],[-250,-506,4.5,-34],[-288,-444,4.1,-23],
    [-163,-620,3.6,-27],[-104,-561,6.2,-29],[-39,-552,4.3,-17],[-13,-465,4.8,-20],
    [-38,-404,3,-24],[-171,-670,5.4,-25],[-76,-690,5.7,-18],[-42,-664,3.7,-23],
    [32,-722,4.4,-25],[106,-717,4.9,-22],[141,-772,3.6,-17],
    [589,-715,2.2,-28],[510,-742,2.4,-21],[531,-781,2.6,-31],[542,-827,2.3,-24],
    [546,-852,2.1,-28],[532,-881,1.8,-28],[497,-968,1.7,-32]]]
];

function occupied(route,x,y,r){
  const i=Math.floor(x/20),j=Math.floor(y/20);
  for(let u=i-1;u<=i+1;u++)for(let v=j-1;v<=j+1;v++){
    const list=route.obstacles.get(u+','+v);
    if(list)for(const o of list)if((x-o.x)**2+(y-o.y)**2<(o.r+r)**2)return true;
  }
  // The Acantilado side track briefly crosses into generated country. Avoid
  // both the existing scenery and the obstacles of those adjoining cells.
  if(route.wilds.wildness(x,y)>0){
    if(x<460||y> -800)return true;
    let blocked=false;
    route.wilds.obstaclesNear(x,y,r+5,o=>{
      if((x-o.x)**2+(y-o.y)**2<(o.r+r)**2)blocked=true;
    });
    return blocked;
  }
  return false;
}

// A low opening in the canopy frames the mesa at (-154,1364) from the
// lavender track. Leave the flowers and shrubs below that view.
function mesaView(x,y){
  return y>1190&&y<1350&&Math.abs(x+293-.77*(y-1183))<3+.095*(y-1183);
}

export function* addRoadsideLandscape(forest,route,{slopes,obstacle}){
  const {models}=route.wilds;
  const firstTree=forest.trees.length,firstPlant=forest.understory.length;
  function put(rand,name,x,y,size,small=false){
    const rock=name.startsWith('outcrop')||name.startsWith('boulder');
    const radius=wildRadius(name,size);
    const near=route.nearest(x,y),gap=near.d-near.half;
    if(gap<(small?1.1:rock?2.2+1.35*radius:Math.max(3.6,size*.42)))return;
    if(watersWet(x,y)||inFarmland(x,y)||duneField(x,y)>0||
      route.yosemitePaved(x,y)||visitorClearing(x,y)>0||route.sandstone.solidAt(x,y))return;
    if(occupied(route,x,y,small?.35:rock?radius:Math.max(1.7,size*.26)))return;
    const z=route.surface(x,y,near);
    if(z<1.6)return;
    const t=wildInstance(models[name],name,x,y,z,size,small,rand,slopes);
    if(!small&&!rock&&name!=='garrigue'&&mesaView(x,y))return;
    if(t.tint>0)obstacle(x,y,radius,z+wildHeight(name,size),z);
    (small?forest.understory:forest.trees).push(t);
  }

  for(const [stone,groups] of ridges)for(const [x,y,size,degrees] of groups){
    if(due())yield;
    const rand=random(719*x+1291*y),a=degrees*TAU/360,c=Math.cos(a),s=Math.sin(a);
    const [gx,gy]=slopes(x,y),fall=Math.max(.02,Math.hypot(gx,gy));
    const boulder='boulder'+stone,basalt=stone==='Basalt';
    put(rand,basalt?boulder:'outcrop'+stone,x,y,size);
    for(const side of [-1,1]){
      const flank=rand(.38,.74)*size;
      put(rand,basalt?boulder:'outcrop'+stone,x+side*c*size*1.95,y+side*s*size*1.95,flank);
    }
    for(let i=0;i<13;i++){
      const d=rand(-2.8,2.8)*size,f=rand(.5,2.6)*size;
      put(rand,boulder,x+c*d-gx*f/fall+rand(-2,2),y+s*d-gy*f/fall+rand(-2,2),size*rand(.12,.49));
    }
  }

  for(const [mix,groups] of stands)for(const [x,y,rx,ry,degrees] of groups){
    const rand=random(2311*x+497*y),pick=list=>list[Math.floor(rand(0,list.length))];
    const a=degrees*TAU/360,c=Math.cos(a),s=Math.sin(a);
    function spot(){
      const angle=rand(0,TAU),r=Math.sqrt(rand(0,1)),u=rx*r*Math.cos(angle),v=ry*r*Math.sin(angle);
      return [x+c*u-s*v,y+s*u+c*v];
    }
    for(let i=0;i<mix.count;i++){
      if(due())yield;
      const [name,low,high]=pick(mix.trees);
      put(rand,name,...spot(),rand(low,high));
    }
    for(let i=0;i<9;i++){
      if(due())yield;
      const [px,py]=spot(),name=pick(mix.ground);
      for(let j=0;j<7;j++){
        const angle=rand(0,TAU),r=rand(.4,5.4);
        const size=mix===coast&&name==='barrel'?rand(.35,.76):rand(.74,1.53);
        put(rand,name,px+r*Math.cos(angle),py+r*Math.sin(angle),size,true);
      }
    }
  }
  route.roadside={firstTree,firstPlant,trees:forest.trees.length-firstTree,plants:forest.understory.length-firstPlant};
}
