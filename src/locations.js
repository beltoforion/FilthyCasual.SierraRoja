import {tunnelView,valleyView,tunnelPanorama} from './yosemite.js';
import {places} from './regions.js';
import {autumnView,autumnWood} from './indian-summer.js';
import {cliffView,cliffZone} from './cliffs.js';
import {birchView,birchWood,pondView} from './birch-swamp.js';
import {stormZone} from './supercell.js';
import {makeStormTrack,stormView} from './storm-track.js';
import {harbourZone,harbourView,molePath,lighthouseAt} from './harbour.js';
import {waterNames} from './waters.js';
import {greatBridge,oldBridge} from './bridges.js';
import {volcanoSite} from './volcano.js';
import {visitorCentre,siteAt} from './buildings/visitor-centre.js';
import {cortijo,cortijoLane} from './buildings/cortijo.js';

// Map destinations and the fixed photo positions used for comparisons and benchmarks.
export function makeLocations(route){
  // The shrine is reached down its cherry avenue: the car stands on the lane
  // looking east to the torii, with the hall and the pagoda behind it.
  const shrine={name:'Santuario de los Cerezos',type:'Shrine',x:262,y:975,angle:Math.PI/2,color:'#c8324a'};
  const autumn={...autumnWood,...autumnView,color:'#d9472b'};
  // The sea cliffs: from the northern lay-by the car looks south along the
  // cliffs to the headland and its stacks.
  const cliffs={name:cliffZone.name,type:cliffZone.type,...cliffView,color:cliffZone.color};
  // The castle is reached up its gravel lane: the car stands on it 40 m before the
  // drawbridge, which lowers as it comes near.
  const lane=route.roads.find(r=>r.lane?.name==='Camino del Castillo'),gate=lane.at(lane.length-40);
  const castle={name:'Castillo del Espliego',type:'Castle',x:gate.x,y:gate.y,angle:Math.atan2(-gate.ny,gate.nx),color:'#8c7b9e'};
  const birches={...birchWood,...birchView,color:'#d6b84a'};
  // The tornado: the car stands on a road about 600 m in front of it and looks at the
  // funnel, with the rain core behind it. The tornado travels (storm-track.js): these
  // places give where it is born, and the game puts the car where it is now (storm:true).
  // Travelling there switches the supercell on (supercell:true), as do its photo places.
  const tornado={name:stormZone.name,type:stormZone.type,...stormView(route,route.storm??makeStormTrack(route),0),color:stormZone.color,supercell:true,storm:true};
  // The harbour: the car stands on the quay and looks along it, past the boats, with the
  // mole and the lighthouse on its head across the basin.
  const harbour={name:harbourZone.name,type:harbourZone.type,...harbourView,color:harbourZone.color};
  // On the mole, 50 m before the lighthouse.
  const onMole=molePath.at(molePath.len-52),moleView={x:onMole.x,y:onMole.y,angle:Math.atan2(onMole.tx,onMole.ty)};
  // The inland waters (waters.js). A place on a lane, `back` metres before its end or before
  // the point `before` on it, looking along the lane or at `towards`.
  const onLane=(name,{back=0,before=null,towards=null,side=0})=>{
    const lane=route.roads.find(r=>r.lane?.name===name);
    let s=lane.length;
    if(before){let best=Infinity;for(let q=0;q<=lane.length;q+=1){const p=lane.at(q),d=Math.hypot(p.x-before[0],p.y-before[1]);if(d<best){best=d;s=q}}}
    const p=lane.at(s-back),x=p.x+side*p.nx,y=p.y+side*p.ny;
    return {x,y,angle:towards?Math.atan2(towards[0]-x,towards[1]-y):Math.atan2(-p.ny,p.nx)};
  };
  // The lake: on the Camino del Lago above the slipway, the jetty and the boathouse ahead.
  const lakeView=onLane('Camino del Lago',{back:16}),lakeShore={name:waterNames.lake,type:'Lake',...lakeView,color:'#5d9db4'};
  // The great bridge: on the Carretera del Puente 50 m before the northern anchorage.
  const bridgeView=onLane('Carretera del Puente',{before:greatBridge.a,back:50,side:1.75}),bridge={name:greatBridge.name,type:'Suspension bridge',...bridgeView,color:'#d2603f'};
  const oldBridgeView=onLane('Camino de la Ribera',{before:oldBridge.a,back:26,towards:[3,-1205]});
  // Photo places. The waterfall: at the end of the Senda del Arroyo, looking at the fall over its pool.
  const fallView=onLane('Senda del Arroyo',{back:5,towards:[-1328,-1301]});
  // The mountain lake: at the end of the Senda de la Laguna, above its beach.
  const tarnView=onLane('Senda de la Laguna',{back:12,towards:[-2080,1350]});
  // The Ría from its beach, at the end of the Senda del Acantilado: the bridge spans the view.
  const riaView=onLane('Senda del Acantilado',{back:8,towards:[600,-1180]});
  // The volcano: from the road at its south-western foot, where its lava comes down to it.
  const volcanoSpot={x:-1112.5,y:-203.8},volcanoView={...volcanoSpot,angle:Math.atan2(volcanoSite.x-volcanoSpot.x,volcanoSite.y-volcanoSpot.y)};
  const volcano={name:volcanoSite.name,type:volcanoSite.type,...volcanoView,color:volcanoSite.color};
  // Its visitor centre: the car stands in the car park and looks past the parked cars at the
  // entrance and the name on the wall, the cone behind.
  const [vx,vy]=siteAt(-17,-27.4),[tx,ty]=siteAt(-7,-3);
  const visitorView={x:vx,y:vy,angle:Math.atan2(tx-vx,ty-vy)};
  const visitor={name:visitorCentre.name,type:visitorCentre.type,...visitorView,color:visitorCentre.color};
  // The Cortijo del Romero: on its track 34 m before the yard, looking down it at the house and the barn.
  const farmView=onLane(cortijoLane,{back:34});
  const farm={name:cortijo.name,type:cortijo.type,...farmView,color:cortijo.color};
  const locations=[...places,tunnelView,shrine,autumn,cliffs,castle,birches,tornado,harbour,lakeShore,bridge,volcano,visitor,farm].map(p=>({...p}));
  const forest=route.at(1150);
  Object.assign(locations[3],{x:forest.x+1.75*forest.nx,y:forest.y+1.75*forest.ny,angle:Math.atan2(-forest.ny,forest.nx)});
  const photoLocations=new Map([
  ['#gewitter',{...locations[1],weather:'storm'}],
  ['#kuestenpalmen',{x:682.6,y:-647.4,angle:48.25*Math.PI/180}],
  // The lighthouse stands on the head of the mole now: seen from the town's edge at night, and from the mole.
  ['#leuchtturm-nacht',{x:539,y:-80.7,angle:Math.atan2(lighthouseAt.x-539,lighthouseAt.y+80.7),weather:'night'}],
  ['#leuchtturm',moleView],
  ['#puerto-del-faro',{...harbourView}],
  ['#puerto-del-faro-noche',{...harbourView,weather:'night'}],
  ['#maisfeld',{x:298,y:4.6,angle:286.45*Math.PI/180}],
  ['#desierto-duenen',{x:407.7,y:-285.1,angle:203.15*Math.PI/180}],
  ['#desierto-mesatal',{x:90.3,y:13.5,angle:291.85*Math.PI/180}],
  ['#desierto-waldsaum',{x:305.6,y:129.7,angle:281.65*Math.PI/180}],
  ['#puerto-sol-fernlicht',{x:520.8,y:-19.4,angle:346.85*Math.PI/180,weather:'night'}],
  ['#puerto-sol-lichtprobe',{x:515.2,y:-2.7,angle:227.05*Math.PI/180,weather:'night'}],
  ['#puerto-sol-nacht',{x:423.2,y:-93.1,angle:75.55*Math.PI/180,weather:'night'}],
  ['#puerto-sol-baumdetails',{x:312,y:121.4,angle:313.05*Math.PI/180}],
  ['#puerto-sol-nord',{x:359.9,y:117.9,angle:-89.25*Math.PI/180}],
  ['#puerto-sol-asphalt',{x:417.8,y:-70.8,angle:360.05*Math.PI/180}],
  ['#puerto-sol-markt',{x:498.1,y:-113.3,angle:281.55*Math.PI/180}],
  ['#puerto-sol-hochhaus',{x:464.3,y:47.8,angle:29.3*Math.PI/180}],
  ['#puerto-sol-steinhaus',{x:453.3,y:99,angle:179.4*Math.PI/180}],
  ['#puerto-sol-industrie',{x:424,y:-150,angle:265*Math.PI/180}],
  ['#tunnel-view',tunnelView],['#yosemite-panorama',valleyView],
  ['#tunnel-panorama',tunnelPanorama],
  ['#tunnel-fahrbahn',{x:-1367.4,y:-1003.8,angle:107.25*Math.PI/180}],
  ['#tunnel-gegenfahrt',{x:-1390.9,y:-995.5,angle:281.95*Math.PI/180}],
  ['#wawona-westportal',{x:-1430.6,y:-988.6,angle:259.75*Math.PI/180}],
  ['#wawona-nachtfahrt',{x:-1533,y:-893.7,angle:365.25*Math.PI/180,weather:'night'}],
  ['#wawona-strassenbelag',{x:-1495,y:-1000.5,angle:367.95*Math.PI/180}],
  ['#wawona-waldhang',{x:-1563.3,y:-1024.8,angle:72.25*Math.PI/180}],
  ['#wawona-vorland',{x:-1492.2,y:-728.0,angle:162.85*Math.PI/180}],
  ['#wawona-einfahrt',{x:-1483.7,y:-969.7,angle:109.25*Math.PI/180}],
  ['#wawona-strassenende',{x:-1326.4,y:-1030.0,angle:116.35*Math.PI/180}],
  ['#wawona-ostportal',{x:-1335.4,y:-1025.6,angle:329.85*Math.PI/180}],
  ['#waldkurve',{x:154.9,y:541.6,angle:23.05*Math.PI/180}],
  ['#waldkreuzung',{x:160.7,y:927.1,angle:177.35*Math.PI/180}],
  ['#kiefernhang',{x:218.6,y:665.7,angle:145.25*Math.PI/180}],
  ['#baumstaemme',{x:59.1,y:254.2,angle:198.45*Math.PI/180}],
  ['#wuestenanstieg',{x:-84.5,y:-670.8,angle:286.85*Math.PI/180}],
  ['#wuestenboeschung',{x:-349.1,y:-576.5,angle:333.35*Math.PI/180}],
  ['#sandsteinbogen',{x:309.3,y:-660.9,angle:178.15*Math.PI/180}],
  ['#baumfarbe',{x:-3.6,y:37.8,angle:16.05*Math.PI/180}],
  ['#felsbogen-defekt',{x:133.5,y:25.7,angle:334.55*Math.PI/180}],
  ['#felsnah',{x:78.6,y:31.1,angle:31.55*Math.PI/180}],
  ['#felsstrasse',{x:9.8,y:-102.5,angle:338.75*Math.PI/180}],
  ['#wuestental',{x:61.7,y:-222.8,angle:222.75*Math.PI/180}],
  ['#indian-summer',{...autumnView}],
  ['#birkenwald',{...birchView}],
  ['#turbera',{...pondView}],
  ['#santuario',{x:262,y:975,angle:Math.PI/2}],
  ['#desierto-anfahrt',{x:100.7,y:1.1,angle:90.45*Math.PI/180}],
  ['#steilkueste',{...cliffView}],
  ['#cabo-leitplanke',{x:664.6,y:900,angle:11.5*Math.PI/180}],
  ['#castillo',{x:castle.x,y:castle.y,angle:castle.angle}],
  ['#castillo-noche',{x:castle.x,y:castle.y,angle:castle.angle,weather:'night'}],
  ['#tornado',{x:tornado.x,y:tornado.y,angle:tornado.angle,supercell:true,storm:true}],
  ['#tornado-noche',{x:tornado.x,y:tornado.y,angle:tornado.angle,weather:'night',supercell:true,storm:true}],
  ['#lago-espejo',{...lakeView}],
  ['#puente-de-la-ria',{...bridgeView}],
  ['#puente-de-la-ria-noche',{...bridgeView,weather:'night'}],
  ['#ria-del-bermejo',{...riaView}],
  ['#puente-viejo',{...oldBridgeView}],
  ['#salto-del-cerro',{...fallView}],
  ['#laguna-de-las-nieves',{...tarnView}],
  ['#vulkan',{...volcanoView}],
  ['#vulkan-nacht',{...volcanoView,weather:'night'}],
  ['#centro-de-visitantes',{...visitorView}],
  ['#centro-de-visitantes-noche',{...visitorView,weather:'night'}],
  ['#cortijo',{...farmView}],
  ['#cortijo-noche',{...farmView,weather:'night'}]
]);
  return {locations,photoLocations};
}
