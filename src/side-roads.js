import {riftRoad} from './rift.js';
// Side roads and tracks: every zone of the map can be reached by a road or a track.
// A few narrow roads branch off the built network into the open country: one
// narrow paved road, gravel roads (Schotterwege) and field and forest tracks
// (Feld- und Waldwege). They lie in route.roads like every road, so the maps
// draw them, fast travel finds them and the physics knows them; their own
// grade (world.js) levels the ground under them, and nothing grows on them.
// Their splats are laid once while the world is built.
import {M} from './materials.js';
import {clamp,random,rgb,shade} from './cloud.js';
import {makePath,roundCorners} from './regions.js';
import {cliffPlans} from './cliffs.js';
import {harbourPlans} from './harbour.js';
import {visitorAccess,visitorLane} from './buildings/visitor-centre.js';
import {cortijoAccess,cortijoLane} from './buildings/cortijo.js';
import {due} from './engine/steps.js';

// half: half width of the carriageway [m]. dirt: loose ground for the physics (0 asphalt .. 1).
export const laneKinds={
  // A full two-lane road with markings: the coast road's continuation over the Puente de la Ría.
  main:{half:3.6,dirt:0,label:'Asphalt'},
  paved:{half:2.75,dirt:0,label:'Asphalt'},
  gravel:{half:2.25,dirt:.7,label:'Schotter'},
  track:{half:1.6,dirt:1,label:'Feldweg'}
};
// The traced alignments: they follow the terrain (contours where they can) and
// were routed around the sea, the mesas and the existing roads. from/to: 'road'
// for a junction with the built network, or the name of the lane they branch off or end on.
// join 'onto' (a lane added later): the branch starts on the side of its lane, between two of
// its vertices, and keeps the ground's height there like a junction with the road, so that
// the lane it leaves keeps its grade as it was.
const plans=[
  {name:'Pista de Poniente',kind:'gravel',from:'road',points:[[-1491,33],[-1514,35],[-1545,29],[-1676,-30],[-1730,-42],[-1891,-43],[-1976,-51],
    [-2005,-45],[-2071,-21],[-2108,-22],[-2151,-39],[-2354,-138],[-2384,-148],[-2414,-150],[-2443,-143],[-2468,-127],[-2492,-96],[-2548,0],
    [-2570,20],[-2598,32],[-2653,37],[-2749,34],[-2787,25],[-2890,-18],[-2918,-20],[-2937,-14],[-2961,11],[-3017,100],[-3024,144],[-3020,200]]},
  {name:'Senda de las Lomas',kind:'track',from:'Pista de Poniente',points:[[-2900,-18],[-2980,-158],[-2999,-182],[-3043,-225],[-3060,-250],
    [-3065,-270],[-3070,-343],[-3107,-445],[-3108,-466],[-3099,-494],[-3077,-522],[-3045,-531],[-3009,-522],[-2929,-486],[-2891,-477],
    [-2811,-477],[-2751,-494],[-2719,-516],[-2699,-539],[-2617,-684],[-2595,-707],[-2520,-764],[-2506,-789],[-2503,-811],[-2512,-855],
    [-2546,-918],[-2584,-958],[-2630,-987],[-2668,-998],[-2698,-997],[-2801,-961],[-2840,-960]]},
  {name:'Camino de los Cerezos',kind:'gravel',from:'Pista de Poniente',points:[[-1976,-51],[-1831,-363],[-1810,-396],[-1780,-450],[-1772,-495],
    [-1800,-522],[-1900,-525],[-2003,-523],[-2049,-526],[-2076,-535],[-2162,-599],[-2244,-648],[-2282,-677],[-2340,-742],[-2432,-882],
    [-2462,-919],[-2532,-984],[-2602,-1021],[-2640,-1030],[-2678,-1027],[-2840,-960]]},
  {name:'Camino del Altiplano',kind:'gravel',from:'road',points:[[-1275,1251],[-1330,1238],[-1413,1193],[-1426,1186],[-1511,1183],[-1612,1192],
    [-1642,1200],[-1668,1215],[-1690,1237],[-1746,1314],[-1770,1330],[-1796,1336],[-1816,1330],[-1841,1314],[-1939,1219],[-1976,1189],
    [-2097,1126],[-2142,1113],[-2189,1112],[-2231,1127],[-2250,1150]]},
  {name:'Senda de la Lavanda',kind:'track',from:'road',to:'road',points:[[-1108,922],[-1077,923],[-988,954],[-908,971],[-873,989],[-853,991],
    [-820,985],[-785,970],[-684,904],[-657,900],[-623,908],[-572,942],[-512,1017],[-479,1043],[-420,1110],[-340,1150],[-280,1200],
    [-245,1255],[-223,1281]]},
  {name:'Senda del Otoño',kind:'track',from:'road',points:[[83,426],[-52,480],[-147,485],[-175,482],[-200,474],[-237,496],[-264,504],
    [-299,497],[-364,458],[-395,456],[-418,477],[-450,535],[-462,590]]},
  {name:'Senda de la Cantera',kind:'track',from:'road',points:[[-206,-596],[-210,-560],[-232,-505],[-255,-455],[-285,-405]]},
  {name:'Camino de la Sabana',kind:'gravel',from:'road',points:[[160,976],[201,1013],[228,1061],[238,1107],[240,1179],[235,1235],[222,1280],
    [136,1462],[123,1499],[123,1551],[150,1650]]},
  {name:'Senda de la Costa Brava',kind:'track',from:'Camino de la Sabana',points:[[235,1235],[254,1224],[265,1223],[324,1243],[437,1257],
    [466,1268],[517,1298],[536,1300],[552,1293],[567,1278],[600,1215]]},
  {name:'Carretera de las Piedras',kind:'paved',from:'road',points:[[150,-754],[120,-809],[-42,-963],[-121,-1017],[-177,-1043],[-199,-1044],
    [-229,-1038],[-381,-969],[-403,-967],[-475,-974],[-555,-948],[-621,-944],[-696,-928],[-727,-930]]},
  // It ends on the beach of the estuary, below the great bridge (waters.js).
  {name:'Senda del Acantilado',kind:'track',from:'road',points:[[538,-721],[542,-771],[558,-811],[556,-880],[540,-925],[518,-962],[505,-995],[503,-1022]]},
  // The inland waters (waters.js, bridges.js). A lane crosses a bridge in a straight line
  // through the deck's two ends; its grade is pinned to the deck there (world.js).
  // The coast road goes on south over the mouth of the estuary to the mirador on the far headland.
  {name:'Carretera del Puente',kind:'main',from:'road',points:[[680,-650],[668,-700],[652,-760],[645,-820],[638,-880],[626,-925],[615,-952],
    [612,-965],[612,-975],[612,-1475],[612,-1487],[609,-1506],[598,-1528],[578,-1545],[554,-1552]]},
  // Along the south shore of the estuary and up the valley, over the Puente Viejo to the Carretera de las Piedras.
  {name:'Camino de la Ribera',kind:'gravel',from:'Carretera del Puente',to:'Carretera de las Piedras',points:[[598,-1528],[565,-1516],[530,-1492],[500,-1462],
    [462,-1440],[410,-1412],[350,-1362],[300,-1312],[250,-1274],[190,-1242],[130,-1234],[72,-1247],[50,-1252],[31,-1254],
    [24.3,-1253.1],[18,-1250.5],[12.6,-1246.4],[8.5,-1241],[5.9,-1234.7],[5,-1228],[5,-1174],[5,-1166],[-2,-1150],[-12,-1100],[-28,-1030],[-42,-963]]},
  {name:'Rampa del Río',kind:'gravel',from:'Camino de la Ribera',points:[[-2,-1150],[-18,-1154],[-30,-1161]]},
  {name:'Camino del Lago',kind:'gravel',from:'Carretera de las Piedras',points:[[-555,-948],[-557,-985],[-553,-1008],[-550,-1022]]},
  // Round the lake's west shore, through the ford and up the stream to its fall.
  {name:'Senda del Arroyo',kind:'track',from:'Carretera de las Piedras',points:[[-727,-930],[-742,-985],[-752,-1050],[-758,-1120],[-762,-1190],
    [-767,-1250],[-766,-1281],[-766,-1311],[-786,-1343],[-850,-1356],[-920,-1352],[-990,-1338],[-1060,-1318],[-1120,-1302],[-1146,-1296],
    [-1164,-1283],[-1182,-1270],[-1230,-1263],[-1280,-1264],[-1303,-1275]]},
  // Into the pine wood of the south-west, which the map shows since it reaches down to the Ría.
  {name:'Senda del Pinar',kind:'track',from:'Senda de las Lomas',points:[[-2840,-960],[-2858,-1010],[-2880,-1070],[-2905,-1135],[-2960,-1175],
    [-3020,-1205],[-3070,-1240],[-3105,-1290],[-3125,-1340],[-3130,-1385]]},
  {name:'Senda de la Laguna',kind:'track',from:'Camino del Altiplano',points:[[-1976,1189],[-1962,1235],[-1985,1285],[-2015,1318],[-2031,1337]]},
  // The cliff road of the Cabo de los Farallones and its two lay-bys (cliffs.js).
  ...cliffPlans,
  // Up the gentle hill to the drawbridge of the Castillo del Espliego (castle.js); it ends before the moat.
  {name:'Camino del Castillo',kind:'gravel',from:'Pista de Poniente',points:[[-2580,24],[-2535,31],[-2501.3,35.1],[-2467,42.1]]},
  // From the loop road at the volcano's south-western foot up to the car park of its visitor centre (buildings/visitor-centre.js).
  {name:visitorLane,kind:'paved',from:'road',points:visitorAccess},
  // From the Camino de los Cerezos south through the dry valley of the heath to the yard of the
  // Cortijo del Romero (buildings/cortijo.js).
  {name:cortijoLane,kind:'track',from:'Camino de los Cerezos',join:'onto',points:cortijoAccess},
  // The spur fits inside the northern damage map's existing buffer.
  // Keep the map extent and the deterministic tornado path unchanged.
  {name:riftRoad,kind:'gravel',from:'road',to:'road',damageMargin:220,points:[
    [-1256,1291],[-1322,1350],[-1381,1419],[-1416,1496],[-1412,1549],[-1370,1594],
    [-1332,1606],[-1235,1617],[-1196,1632],[-1150,1638],[-1050,1633],[-995,1644],
    [-924,1674],[-857,1687],[-802,1682],[-759,1659],[-744,1601]]}
];

// The nearest point on any of the paths, exactly on its centre line.
function onto(paths,[x,y]){
  let best=Infinity,spot=null;
  for(const path of paths)for(const s of path.segments){
    const t=clamp(((x-s.x)*s.dx+(y-s.y)*s.dy)/(s.len*s.len),0,1),px=s.x+t*s.dx,py=s.y+t*s.dy,d=Math.hypot(x-px,y-py);
    if(d<best){best=d;spot=[px,py]}
  }
  return spot;
}
// mainRoads: the built network the lanes join. Returns the lane paths and the
// junction points on it, where their grade must meet the road's surface.
export function makeSideRoads(mainRoads){
  const lanes=[],pins=[],named=new Map();
  for(const plan of plans){
    const points=plan.points.map(p=>p.slice());
    // A branch starts on a vertex of its lane, so both share that node of the grade.
    if(plan.from==='road')points[0]=onto(mainRoads,points[0]);
    else if(plan.join==='onto')points[0]=onto([named.get(plan.from)],points[0]);
    else{
      const parent=named.get(plan.from).points;
      points[0]=parent.reduce((a,b)=>Math.hypot(b[0]-points[0][0],b[1]-points[0][1])<Math.hypot(a[0]-points[0][0],a[1]-points[0][1])?b:a);
    }
    if(plan.to==='road')points[points.length-1]=onto(mainRoads,points.at(-1));
    // A lane that ends on another lane ends on one of its vertices, like a branch.
    else if(plan.to){
      const parent=named.get(plan.to).points,end=points.at(-1);
      points[points.length-1]=parent.reduce((a,b)=>Math.hypot(b[0]-end[0],b[1]-end[1])<Math.hypot(a[0]-end[0],a[1]-end[1])?b:a);
    }
    const kind=laneKinds[plan.kind],path=makePath(roundCorners(points,plan.kind==='main'?90:plan.kind==='paved'?60:45,3));
    path.lane={name:plan.name,kind:plan.kind,...kind,pad:4.42-kind.half};
    if(plan.damageMargin!=null)path.lane.damageMargin=plan.damageMargin;
    for(const s of path.segments)s.lane=true;
    if(plan.from==='road'||plan.join==='onto')pins.push(path.points[0]);
    if(plan.to==='road')pins.push(path.points.at(-1));
    named.set(plan.name,path);lanes.push(path);
  }
  const pinned=(x,y)=>pins.some(p=>Math.abs(p[0]-x)<.001&&Math.abs(p[1]-y)<.001);
  // Lanes on stone over the water (harbour.js): drawn on the maps and found by fast travel like
  // any lane, but neither graded nor painted, and they start on the road they leave.
  const decks=harbourPlans.map(plan=>{
    const points=plan.points.map(p=>p.slice());
    points[0]=onto(mainRoads,points[0]);
    const kind=laneKinds[plan.kind],path=makePath(points);
    path.lane={name:plan.name,kind:plan.kind,...kind,pad:4.42-kind.half,deck:true};
    for(const s of path.segments)s.lane=true;
    return path;
  });
  return {lanes,pinned,decks};
}

// Distance from (x,y) to the nearest edge of the paths (negative on one), at most reach,
// from a 32 m bucket grid. halfOf(path): its half width.
export function edgeDistance(paths,halfOf,reach=12){
  const cell=32,buckets=new Map(),key=(i,j)=>i*65536+j;
  for(const path of paths)for(const s of path.segments){
    const half=halfOf(path);
    for(let i=Math.floor((Math.min(s.x,s.x+s.dx)-reach)/cell);i<=Math.floor((Math.max(s.x,s.x+s.dx)+reach)/cell);i++)
      for(let j=Math.floor((Math.min(s.y,s.y+s.dy)-reach)/cell);j<=Math.floor((Math.max(s.y,s.y+s.dy)+reach)/cell);j++){
        const k=key(i,j);let list=buckets.get(k);if(!list)buckets.set(k,list=[]);
        list.push({s,half});
      }
  }
  return (x,y)=>{
    const list=buckets.get(key(Math.floor(x/cell),Math.floor(y/cell)));
    let best=reach;
    if(list)for(const {s,half} of list){
      const t=clamp(((x-s.x)*s.dx+(y-s.y)*s.dy)/(s.len*s.len),0,1);
      best=Math.min(best,Math.hypot(x-s.x-t*s.dx,y-s.y-t*s.dy)-half);
    }
    return best;
  };
}
export const laneEdges=lanes=>edgeDistance(lanes,lane=>lane.lane.half);

// Takes the trees, plants, obstacles and loose objects of the finished world
// off the lanes. Their shadows on the carriageway go with them.
export function* clearSideRoads(land,route,lanes){
  const edge=laneEdges(lanes),forest=land.forest;
  // A young, yielding plant (negative tint) may reach the edge; a trunk keeps clear of it.
  forest.fell(route.obstacles,t=>!(edge(t.x,t.y)>(t.tint<0?.35:1.6+.9*Math.min(t.scale,2))),
    {under:t=>!(edge(t.x,t.y)>.3),solids:o=>!(edge(o.x,o.y)>o.r+.2)});
  const d=land.data;
  let n=0;
  for(let i=0;i<land.count;i++){
    if(due())yield;
    const k=15*i,layer=d[k+11];
    if(layer>=7&&layer<=8&&d[k+14]!==43&&edge(d[k],d[k+1])<.2)continue;
    if(n!==i)d.copyWithin(15*n,k,k+15);
    n++;
  }
  land.count=n;
}

// The carriageways. elevation(x,y), slopes(x,y): the graded ground; tint(x,y): its colour.
export function* paintSideRoads(land,route,lanes,{elevation,slopes,tint}){
  const rand=random(0x5eda),asphalt=rgb('67615d'),gravel=rgb('a69c8b'),earth=rgb('7a5f45');
  const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  for(const lane of lanes){
    if(due())yield;
    const {kind,half}=lane.lane,pitch=kind==='track'?.6:.9;
    for(let s=0;s<=lane.length;s+=pitch){if(due())yield;
      const p=lane.at(s),a=Math.atan2(p.ny,p.nx)+Math.PI/2,[gx,gy]=slopes(p.x,p.y);
      // At a junction the road joined, or the lane branched off, is already paved.
      const put=(off,z,sx,sy,sz,c,opacity,layer,material=0)=>{
        const x=p.x+p.nx*off,y=p.y+p.ny*off;
        if(route.clearance(lane,x,y,true)<.15)return;
        // A bridge lays its own deck (bridges.js).
        if(route.decks?.height(x,y)!=null)return;
        land.add(x,y,elevation(x,y)+z,sx,sy,sz,c,a+rand(-.06,.06),opacity,layer,gx,gy,material);
      };
      const ground=tint(p.x,p.y);
      if(kind==='main'){
        // A two-lane road like the coast road: even asphalt, a gravel shoulder, white edge
        // lines and the dashed yellow centre line.
        for(let j=-5;j<=5;j++)put(j*.67+rand(-.04,.04),.002,.86,.52,.021,shade(rgb('625d5b'),(.99+.018*Math.sin(s*.23))*rand(.966,1.034)),.98,4,11);
        for(const side of [-1,1])put(side*(half+.55+rand(-.1,.1)),-.02,.9,.66,.03,shade(mix(ground,gravel,.3),rand(.8,.92)),.94,4,10);
        for(const off of [-3.38,3.38,0]){
          if(!off&&s%9>4.1)continue;
          put(off,.054,.70,off?.062:.077,.012,shade(rgb(off?'d8c6a9':'dfb96e'),rand(.90,1.05)),.92,6);
        }
      }else if(kind==='paved'){
        // An old, narrow country road: worn asphalt without markings, crumbling at the
        // edge into a gravel shoulder, with darker patches where it was mended.
        for(let j=-4;j<=4;j++){
          const off=j*.66,edgeWear=Math.abs(off)>2.3?rand(.55,1):1;
          put(off+rand(-.05,.05),.002,.86,.52,.021,shade(asphalt,(.97+.03*Math.sin(s*.19))*rand(.95,1.05)),.98*edgeWear,4,11);
        }
        for(const side of [-1,1])put(side*(half+.55+rand(-.15,.15)),-.02,.85,.62,.03,shade(mix(ground,gravel,.35),rand(.78,.92)),.92,4,10);
        // Faded white edge lines.
        for(const side of [-1,1])put(side*(half-.28),.05,.62,.06,.012,shade(rgb('d8d2c2'),rand(.86,1.02)),rand(.5,.75),6);
        if(rand(0,1)<.12){
          const r=rand(.4,1.1);
          put(rand(-1.6,1.6),.006,r*1.4,r,.012,shade(asphalt,rand(.72,.84)),.85,5,11);
        }
      }else if(kind==='gravel'){
        // A gravel road: pale crushed stone, two darker compacted wheel tracks, a
        // looser crown between them and a ragged edge into the verge.
        const stone=mix(gravel,ground,.32);
        for(let j=-3;j<=3;j++){
          const off=j*.68+rand(-.08,.08),rim=Math.abs(off)>1.85;
          put(off,-.015,.62,.5,.025,shade(rim?mix(stone,ground,.4):stone,rand(.9,1.07)),rim?rand(.55,.85):.97,3);
        }
        for(const side of [-1,1])put(side*(.88+rand(-.06,.06)),-.005,.55,.3,.02,shade(stone,rand(.74,.84)),.85,4);
        put(rand(-.25,.25),-.004,.4,.24,.02,shade(stone,rand(1.04,1.14)),.6,4);
        if(rand(0,1)<.45){
          const r=rand(.04,.11);
          put(rand(-2,2),r*.3,r*1.3,r,r*.7,shade(stone,rand(.75,1.15)),.95,5,M.looseStone);
        }
      }else{
        // A field or forest track: two bare ruts of packed earth, a strip of grass or
        // dry herbs on the crown between them and along the edges. Ruts and crown lie
        // in the detail layer, over the loose grains the ground cover strews on any road.
        const soil=mix(earth,ground,.45),herb=mix(ground,[.36,.42,.24],.35);
        for(const side of [-1,1])put(side*(.85+rand(-.07,.07)),.01,.5,.36,.03,shade(soil,rand(.8,1.05)),.9,5);
        put(rand(-.08,.08),.015,.46,.4,.03,shade(herb,rand(.8,1.1)),.8,5);
        for(const side of [-1,1])put(side*(1.6+rand(-.15,.15)),-.04,.55,.5,.03,shade(mix(soil,herb,.6),rand(.85,1.05)),.6,3);
      }
    }
  }
}
