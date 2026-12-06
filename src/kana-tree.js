import {data, farCount} from './assets/kana-tree-data.js';

// Both resolutions use the renderer's four-texel layout. The point-cloud fit
// supplies the three standard deviations and full 3D orientation for each sample.
export function makeKanaTree(){
  const decoded=atob(data),raw=new Uint8Array(decoded.length);
  for(let i=0;i<raw.length;i++)raw[i]=decoded.charCodeAt(i);
  const view=new DataView(raw.buffer),count=raw.length/16;
  const packed=new Float32Array(count*16);
  for(let i=0;i<count;i++){
    const at=i*16;
    for(let axis=0;axis<3;axis++){
      packed[at+axis]=view.getInt16(at+2*axis,true)/1000;
      packed[at+4+axis]=raw[at+6+axis]/500;
      packed[at+12+axis]=raw[at+13+axis]/255;
    }
    packed[at+3]=.97;
    const w=view.getInt8(at+9),x=view.getInt8(at+10),y=view.getInt8(at+11),z=view.getInt8(at+12);
    const len=Math.hypot(w,x,y,z);
    packed[at+8]=w/len;packed[at+9]=x/len;packed[at+10]=y/len;packed[at+11]=z/len;
    // Material 9 marks a stand-alone far representation, faded out at close range.
    if(i<farCount)packed[at+15]=9;
  }
  return {cloud:{packed,count},coarse:farCount};
}
