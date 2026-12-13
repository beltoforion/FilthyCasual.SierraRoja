// A coarse air column shares the water of 8 x 8 terrain samples. Store
// vapour and condensate as sums of liquid-equivalent metres, including in
// partial edge tiles. Horizontal transport is conservative and periodic,
// like the moving shower field. Preset fronts bring water from outside.
export function makeWaterAir({nx,ny,dx,x0,y0}){
  const side=8,width=Math.ceil(nx/side),height=Math.ceil(ny/side),n=width*height;
  const field=()=>new Float32Array(n);
  const vapour=field(),cloud=field(),scratch=field(),rain=field(),external=field();
  const tiles=new Uint16Array(nx*ny),area=field();
  for(let j=0,k=0;j<ny;j++)for(let i=0;i<nx;i++,k++){
    tiles[k]=(j>>3)*width+(i>>3);
    area[tiles[k]]++;
  }
  function drift(values,dt){
    const east=2.85*dt/(side*dx),north=.88*dt/(side*dx);
    for(let k=0;k<n;k++){
      const left=k%width?k-1:k+width-1,below=k<width?k+n-width:k-width;
      scratch[k]=values[k]*(1-east-north)+east*values[left]+north*values[below];
    }
    values.set(scratch);
  }
  function advance(dt,{storm,snow,night,showers,clear}){
    drift(vapour,dt);drift(cloud,dt);
    const saturation=snow ? .009 : night ? .015 : .023;
    for(let k=0;k<n;k++){
      const a=area[k],excess=vapour[k]-saturation*a;
      // Under a dry high, cloud water returns to vapour. Keep that
      // moisture in the cycle so a change of preset conserves mass.
      if(clear){
        vapour[k]+=cloud[k];cloud[k]=rain[k]=external[k]=0;
        continue;
      }
      const change=excess>0?excess*.22:Math.max(-cloud[k],excess*.025);
      vapour[k]-=change;cloud[k]+=change;
      // Condensed droplets grow before precipitation begins.
      const fall=Math.min(cloud[k],Math.max(0,cloud[k]-.010*a)*.045*dt);
      cloud[k]-=fall;rain[k]=fall/a;
      const x=x0+((k%width)*side+4)*dx,y=y0+(Math.floor(k/width)*side+4)*dx;
      external[k]=dt*(snow ? .00054 : storm ? .00072 : (showers?.(x,y)??0)*.00035);
    }
  }
  const cover=k=>Math.min(1,cloud[tiles[k]]/(area[tiles[k]]*.012));
  return {advance,vapour,cloud,rain,external,tiles,cover};
}
