// General point and spot lights for the standard hooks. A frame uses at most
// maxLights; the engine keeps those whose reach comes closest to the eye.
// Light: {position:[x,y,z], reach, colour:[r,g,b], direction?, angle?}
//   reach      distance at which the light has faded to nothing
//   direction  axis of a spot light (any length); omit for a point light
//   angle      full opening angle of the spot in radians
export const maxLights=8;

export function nearestLights(lights,eye,limit=maxLights){
  const edge=l=>Math.hypot(l.position[0]-eye[0],l.position[1]-eye[1],l.position[2]-eye[2])-l.reach;
  return lights.map(light=>({light,edge:edge(light)})).sort((a,b)=>a.edge-b.edge).slice(0,limit).map(e=>e.light);
}

const positions=new Float32Array(maxLights*4),colours=new Float32Array(maxLights*3),cones=new Float32Array(maxLights*4);
export function setLights(shader,lights){
  if(lights.length>maxLights)throw Error(`Ein Bild nutzt höchstens ${maxLights} Lichter; nearestLights wählt sie aus.`);
  lights.forEach((l,i)=>{
    positions.set([l.position[0],l.position[1],l.position[2],l.reach],i*4);
    colours.set(l.colour,i*3);
    if(l.direction){
      const length=Math.hypot(...l.direction);
      cones.set([l.direction[0]/length,l.direction[1]/length,l.direction[2]/length,Math.cos((l.angle??Math.PI/2)/2)],i*4);
    }else cones.set([0,0,0,-1],i*4);
  });
  shader.uniform1i('lightCount',lights.length);
  shader.uniform4fv('lightPosition[0]',positions);
  shader.uniform3fv('lightColour[0]',colours);
  shader.uniform4fv('lightCone[0]',cones);
}
