// GPU memory for splats and their helper data: one float texture array.
//
// A splat occupies four RGBA texels; a row holds 2048 texels (512 splats).
// When the GPU's maximum texture height is too small for all rows, the rows
// continue on further pages (layers) of the array.
import {gpuDone} from './steps.js';

export const rowTexels=2048,splatTexels=4;

export function makeSplatStore(gl,texels){
  const rows=Math.ceil(texels/rowTexels);
  const pages=Math.ceil(rows/gl.getParameter(gl.MAX_TEXTURE_SIZE)),height=Math.ceil(rows/pages);
  const store={
    pages,height,
    // Fill this before commit(); it is released afterwards.
    staging:new Float32Array(rowTexels*height*pages*4),
    bytes:rowTexels*height*pages*16,
    texture:null,
    // Create the texture from the staging data.
    commit(){
      store.texture=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D_ARRAY,store.texture);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.RGBA32F,rowTexels,height,pages,0,gl.RGBA,gl.FLOAT,store.staging);
      store.staging=null;
    },
    // commit() in parts of `rows` rows (2 MB at 64), for a loading screen that runs its work
    // in steps (steps.js): the same texture, without one long stop of the page. At most two
    // parts are on their way to the driver: before the next, the work yields the condition
    // that the one before last has arrived (gpuDone), so that a busy driver does not hold
    // the page inside the upload call.
    *commitParts(rows=64){
      store.texture=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D_ARRAY,store.texture);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,gl.RGBA32F,rowTexels,height,pages);
      const sent=[];
      for(let row=0;row<height*pages;row+=rows){
        yield sent.length<2?undefined:sent.shift();
        gl.bindTexture(gl.TEXTURE_2D_ARRAY,store.texture);
        store.uploadRows(row,Math.min(rows,height*pages-row),store.staging.subarray(row*rowTexels*4));
        sent.push(gpuDone(gl));
      }
      for(const part of sent)part.drop?.();
      store.staging=null;
    },
    bind(){gl.bindTexture(gl.TEXTURE_2D_ARRAY,store.texture)},
    // Replace whole rows; data holds count rows. A run may straddle two pages.
    uploadRows(first,count,data){
      let row=first,left=count,offset=0;
      while(left>0){
        const y=row%height,h=Math.min(height-y,left);
        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,y,Math.floor(row/height),rowTexels,h,1,gl.RGBA,gl.FLOAT,
          data.subarray(offset,offset+h*rowTexels*4));
        row+=h;left-=h;offset+=h*rowTexels*4;
      }
    },
    // Replace a run of texels that lies within one row.
    uploadTexels(first,count,data){
      const row=Math.floor(first/rowTexels),x=first%rowTexels;
      if(x+count>rowTexels)throw Error('Der Texelbereich überschreitet das Ende seiner Zeile.');
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,x,row%height,Math.floor(row/height),count,1,1,gl.RGBA,gl.FLOAT,data);
    },
  };
  return store;
}
