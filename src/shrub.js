// A shrub consists of shoots radiating from a shared root. Each shoot uses
// the two triangles already reserved for one instance. The texture describes
// only its forked twigs and leaf blades, never an entire camera-facing bush.
import {random} from './cloud.js';
import {M} from './materials.js';

export function addShoot(cloud,root,angle,reach,width,height,colour){
  cloud.add(...root,reach,width,height,colour,angle,.99,8,0,0,M.shrubBranch);
}

const width=160,height=256,layers=4,unit=15;
export function shrubAtlas(){
  const pixels=new Uint8Array(width*height*layers*4);
  for(let layer=0;layer<layers;layer++){
    const rand=random(847+317*layer);
    // Store premultiplied colour. Mipmaps then retain the light of even
    // a subpixel leaf without a dark border around the cutout.
    function stroke(x,y,u,v,r,light,wood){
      const dx=u-x,dy=v-y,len=Math.hypot(dx,dy),c=dx/len,s=dy/len;
      const left=Math.max(0,Math.floor(Math.min(x,u)-r)),right=Math.min(width,Math.ceil(Math.max(x,u)+r));
      const low=Math.max(0,Math.floor(Math.min(y,v)-r)),high=Math.min(height,Math.ceil(Math.max(y,v)+r));
      for(let j=low;j<high;j++)for(let i=left;i<right;i++){
        const along=((i-x)*c+(j-y)*s)/len;
        if(along<0||along>1)continue;
        const across=(j-y)*c-(i-x)*s;
        const half=r*(wood?1-.6*along:4*along*(1-along));
        if(Math.abs(across)>half)continue;
        const k=4*((layer*height+j)*width+i);
        const tone=light*(wood?1:Math.abs(across)<.55?1.32:across<0?.85:1.10);
        pixels[k]=Math.min(255,tone*(wood?177:127));
        pixels[k+1]=Math.min(255,tone*(wood?104:132));
        pixels[k+2]=Math.min(255,tone*(wood?82:119));
        pixels[k+3]=255;
      }
    }
    const phase=rand(0,6.28),bend=y=>80+Math.sin(phase+y*.032)*6;
    let x=80,y=0;
    for(let n=0;n<12;n++){
      const v=26+18*n,u=bend(v);
      stroke(x,y,u,v,3.8-.22*n,.60+.026*n,true);
      const side=n%2?1:-1,reach=rand(32,56)*(1-.66*(n/12)**3);
      const tx=u+side*reach,ty=v+rand(23,46)*(1-.39*n/12);
      stroke(u,v,tx,ty,1.9,.68+.025*n,true);
      const pairs=layer===1?4:6;
      for(let m=0;m<pairs;m++){
        const f=(m+.4)/pairs,bx=u+f*(tx-u),by=v+f*(ty-v);
        const ax=bx+side*rand(5,14),ay=by+rand(9,19);
        stroke(bx,by,ax,ay,1.1,.71,true);
        for(let l=0;l<5;l++){
          const a=rand(.18,1.24)+(l%2?1.6:0),len=rand(10,22),t=(l+1)/5;
          const px=bx+t*(ax-bx),py=by+t*(ay-by);
          stroke(px,py,px+len*Math.cos(a),py+len*Math.sin(a),len*(layer===2?.14:.24),
            rand(.68,1.36)*(.65+.54*py/height),false);
        }
      }
      x=u;y=v;
    }
  }
  return pixels;
}

export function bindShrubs(gl,splats){
  gl.activeTexture(gl.TEXTURE0+unit);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY,gl.createTexture());
  gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.RGBA8,width,height,layers,0,gl.RGBA,gl.UNSIGNED_BYTE,shrubAtlas());
  gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D_ARRAY,key,gl.CLAMP_TO_EDGE);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.activeTexture(gl.TEXTURE0);
  splats.uniform1i('shrubLeaves',unit);
}

// A shoot is authored as horizontal reach, half width and height, rotated
// about Z. Growth, wind and wheel damage move the tip around the fixed root.
export const shootVertex=`
  if((batchKind==0||batchKind==3||batchKind==8)&&surfaceType==M_shrubBranch){
    vec3 tip=ax+az;
    if(batchKind==0){
      float age=fract(plantYear+detailHash(detailSeed));
      float size=(.26+.74*smoothstep(0.,.19,age))*(1.-.74*smoothstep(.86,1.,age));
      float bend=max(trackPress,stormWind);
      tip=ax+az*vec3(1.,1.,1.-.86*bend);
      tip.x+=s.z*(.054*sin(seconds*1.6+world.x*.6+world.y*.4)+.48*bend);
      tip*=size;ay*=size;
    }
    vec2 uv=vec2(gl_VertexID%2,gl_VertexID/2);
    float scale=1./max(.01,splatStyle.y);
    vec3 offset3=(tip*uv.y+ay*(uv.x*2.-1.))*scale;
    if(pass==6){
      vec2 xy=lightPlace.xy+vec2(dot(offset3,lightRight),dot(offset3,lightUp));
      gl_Position=vec4(xy*2.*lightScale.x/lightScale.y,0.,1.);
      float sideDepth=dot(ay,lightForward)*scale;
      viewDepth=lightPlace.z-sideDepth;
      rayOrigin=vec3(2.*sideDepth,dot(tip,lightForward)*scale,0.);
    }else{
      vec3 corner=delta+offset3;
      gl_Position=vec4(vec2(dot(corner,rightDir),dot(corner,upDir))*2.*focal/viewport,0.,dot(corner,forwardDir));
    }
    local=uv;
    exact=-1;
    shapeExtent.w=float(modelIndex%4);
  }`;

export const shootFragment=`
  if((batchKind==0||batchKind==3||batchKind==8)&&exact==-1){
    vec4 leaf=texture(shrubLeaves,vec3(local,shapeExtent.w));
    if(leaf.a<.025)discard;
    cover=leaf.a;
    tint*=leaf.rgb*(2./leaf.a);
    r=0.;
    depth=1./gl_FragCoord.w;
  }`;
