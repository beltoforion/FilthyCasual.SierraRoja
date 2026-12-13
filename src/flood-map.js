import {tsunamiGrid} from './tsunami-flow.js';

const {nx,ny,x0,y0,dx}=tsunamiGrid;

// Plot the mobile water above the reference level across the full grid.
export function paintFlood(water,pixels){
  for(let j=0;j<ny;j++){
    let dst=(ny-1-j)*nx*4;
    for(let i=0,src=j*nx*4;i<nx;i++,src+=4,dst+=4){
      const depth=water[src+1];
      if(water[src]<=.035||depth<.04){
        pixels[dst+3]=0;
        continue;
      }
      // Tint the rise, not the entire column below it. A flat shelf
      // under a fading wave should gradually return to its base colour.
      const rise=Math.min(depth,water[src]),deep=Math.min(1,rise/6);
      pixels[dst]=47-32*deep;
      pixels[dst+1]=230-93*deep;
      pixels[dst+2]=255;
      pixels[dst+3]=(177+44*deep)*Math.min(1,Math.sqrt(rise/1.5));
    }
  }
}

// Reuse the same raster for both maps. Keep the roads, names and player
// above it. Allocate nothing for the layer until the first wave arrives.
export function floodOverlay(map,svg){
  let layers,image,lastTime=-Infinity,lastVersion;
  function layer(id){
    const [x,y]=map(x0-dx/2,y0+(ny-.5)*dx);
    const node=svg('foreignObject',{id:id+'-flood',width:nx,height:ny,
      transform:`translate(${x} ${y}) scale(${dx*map.scale})`,
      'pointer-events':'none','aria-label':'Flooded land'});
    const canvas=document.createElement('canvas');
    canvas.width=nx;canvas.height=ny;canvas.style.display='block';
    node.append(canvas);
    document.getElementById(id+'-road').before(node);
    return {node,ctx:canvas.getContext('2d')};
  }
  return wave=>{
    if(!wave?.visible){
      if(layers){
        for(const {node} of layers)node.remove();
        layers=image=lastVersion=undefined;
        lastTime=-Infinity;
      }
      return;
    }
    if(wave.version===lastVersion)return;
    if(wave.active&&wave.time>=lastTime&&wave.time-lastTime<.25)return;
    if(!layers){
      layers=[layer('map'),layer('atlas')];
      image=layers[0].ctx.createImageData(nx,ny);
    }
    paintFlood(wave.water,image.data);
    for(const {ctx} of layers)ctx.putImageData(image,0,0);
    lastTime=wave.time;lastVersion=wave.version;
  };
}
