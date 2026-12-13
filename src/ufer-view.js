import {makeCourse,landscapeSteps,makeSky} from './world.js';
import {startRenderer,rendererSteps} from './render.js';
import {runSteps,nextFrame} from './engine/steps.js';
import {paceCompiles} from './engine/gl.js';
import {cameraFrame} from './camera.js';
import {makeWaterSystem} from './tsunami.js';
import {makeImpactMap} from './meteor.js';
import {resetVehicle} from './physics.js';
import {Cloud} from './cloud.js';
import {makePlot} from './ufer-simulation.js';

const cameras=[
  [[81,-1145.5,5.75],[74,-1139,2.38],.76],
  [[96,-1150,5.9],[104,-1152,2.16],.8],
  [[91,-1199,66],[90,-1144,1.6],1.2]
];
export async function makeView(canvas,loading){
  await nextFrame();
  paceCompiles(true);
  const engine=startRenderer(canvas,{compact:true}),route=makeCourse();
  route.impacts=makeImpactMap(route);
  route.tsunami=route.hydrology=makeWaterSystem(route);
  const vehicle={headlights:false};
  resetVehicle(vehicle,route,{x:416,y:0,angle:0});
  loading.textContent='Gelände und Pflanzen werden aufgebaut …';
  const land=await runSteps(landscapeSteps(route));
  const plot=makePlot(route.bankHabitat.sites);
  route.tsunami.banks=plot.banks;
  route.bankPreview=new Set(plot.plants);
  loading.textContent='Splats werden auf die Grafikkarte geladen …';
  const empty=new Cloud(1);
  const renderer=await runSteps(rendererSteps(canvas,makeSky(),land,empty,{cars:[]},empty,route,{engine}));
  Object.assign(renderer.settings,{weather:'clear',showers:false,supercell:false});
  const camera=i=>cameraFrame(...cameras[i]);
  await renderer.prepare(camera(0),vehicle,p=>loading.textContent='Shader werden vorbereitet · '+Math.round(p*100)+' %',{firstFrame:true});
  function draw(view,time){
    renderer.draw(camera(view),vehicle,false,{seconds:10+time/15,plantTime:time});
  }
  return {plot,draw};
}
