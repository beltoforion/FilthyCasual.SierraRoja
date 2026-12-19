// Fixed outcrops can fold back on themselves, unlike the moving height field.
// Each grid has a shared vertex buffer for all resolutions. The side edges of
// adjacent coastal strips retain every vertex even when their LOD differs.
export function rockGrid(route,kind,cols,rows,point){
  const stride=cols+1,count=stride*(rows+1);
  if(count>65536)throw new RangeError('Rock grid too large');
  const data=new Float32Array(count*6);
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  for(let i=0;i<=cols;i++)for(let j=0;j<=rows;j++){
    const [x,y,z,colour]=point(i,j),k=(i+stride*j)*6;
    data[k]=x;data[k+1]=y;data[k+2]=z;data.set(colour,k+3);
    x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);z0=Math.min(z,z0);z1=Math.max(z,z1);
  }
  (route.rockMeshes??=[]).push({kind,cols,rows,data,x:(x0+x1)/2,y:(y0+y1)/2,z:(z0+z1)/2,
    radius:.5*Math.hypot(x1-x0,y1-y0,z1-z0)});
}

// Sweep a closed section around a ridge. Every eighth row is retained
// by even the coarsest index buffer, including the four corner seams.
export function rockSpan(route,kind,steps,high,wide,sample){
  const half=high+wide;
  rockGrid(route,kind,steps,2*half,(i,j)=>{
    const h=Math.max(0,Math.min(1,(j<half?j:half+high-j)/high));
    const across=Math.max(0,Math.min(1,(j<half+high?j-high:2*half-j)/wide));
    return sample(i/steps,2*across-1,h);
  });
}

export function rockIndices(cols,rows,step,stitch){
  const ids=[],stride=cols+1;
  for(let j=0;j<rows;j+=step)for(let i=0;i<cols;i+=step){
    const w=Math.min(cols-i,step),h=Math.min(rows-j,step)*stride,a=i+j*stride,b=a+w,c=a+h,d=c+w;
    if(stitch&&i===0){
      for(let k=a;k<c;k+=stride)ids.push(k,b,k+stride);
    }else ids.push(a,b,c);
    if(stitch&&i+w===cols){
      for(let k=b;k<d;k+=stride)ids.push(c,k,k+stride);
    }else ids.push(c,b,d);
  }
  return new Uint16Array(ids);
}

// Centred tangents smooth the diagonal inside each quad. Keep some of
// the geometric face in the shader for the broken edges of the beds.
function rockNormals({cols,rows,data}){
  const pitch=6*(cols+1),normals=new Int8Array(data.length/2);
  for(let i=0;i<=cols;i++)for(let j=0;j<=rows;j++){
    const k=j*pitch+6*i,l=i?k-6:k,r=i<cols?k+6:k,b=j?k-pitch:k,t=j<rows?k+pitch:k;
    const ax=data[r]-data[l],ay=data[r+1]-data[l+1],az=data[r+2]-data[l+2];
    const bx=data[t]-data[b],by=data[t+1]-data[b+1],bz=data[t+2]-data[b+2];
    const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx,s=127/(Math.sqrt(x*x+y*y+z*z)||1);
    normals[k/2]=Math.round(x*s);normals[k/2+1]=Math.round(y*s);normals[k/2+2]=Math.round(z*s);
  }
  return normals;
}

const noiseUnit=28,jointUnit=30;
// Bake the fracture network once. The two nearest seeds define a joint
// plane. Each block has a gentle tilt and each pair has its own degree of
// separation. RGB holds the change in normal, A the tone and crevice shade.
// Both filter to their neutral average together, including at the tile seam.
function jointVolume(){
  const cells=6,side=cells+2,seeds=new Float32Array(4*side**3);
  // One extra ring on each side avoids wrap arithmetic in the voxel loop.
  for(let z=0;z<side;z++)for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    let seed=Math.imul(7391+(x+cells-1)%cells+cells*((y+cells-1)%cells+cells*((z+cells-1)%cells)),0x45d9f3b);
    const k=4*(x+side*(y+side*z));
    for(let i=0;i<4;i++){
      seed=Math.imul(seed^(seed>>>16),0x45d9f3b);
      seeds[k+i]=(seed>>>0)/4294967296-.5;
    }
    seeds[k]+=x-.5;seeds[k+1]+=y-.5;seeds[k+2]+=z-.5;
  }
  const data=new Uint8ClampedArray(4*64**3);
  for(let z=0;z<64;z++)for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const u=(x+.5)*cells/64,v=(y+.5)*cells/64,w=(z+.5)*cells/64;
    const base=4*(Math.floor(u)+side*(Math.floor(v)+side*Math.floor(w)));
    let first=10,second=10,a=0,b=0;
    for(let k=0;k<3;k++)for(let j=0;j<3;j++)for(let i=0;i<3;i++){
      const index=base+4*(i+side*(j+side*k));
      const dx=seeds[index]-u,dy=seeds[index+1]-v,dz=seeds[index+2]-w;
      const d=dx*dx+dy*dy+dz*dz;
      if(d<second){
        if(d<first){second=first;b=a;first=d;a=index}
        else {second=d;b=index}
      }
    }
    const nx=seeds[b]-seeds[a],ny=seeds[b+1]-seeds[a+1],nz=seeds[b+2]-seeds[a+2];
    const inv=1/Math.sqrt(nx*nx+ny*ny+nz*nz);
    const edge=Math.max(0,1-5.8*(second-first)*inv);
    const depth=edge*Math.min(1,Math.max(0,Math.abs(seeds[a+3]-seeds[b+3])*2.4-.49));
    const slope=inv*depth*148,at=4*(x+64*(y+64*z));
    data[at]=127.5+slope*nx+82*(seeds[a]-Math.floor(seeds[a])-.5);
    data[at+1]=127.5+slope*ny+82*(seeds[a+1]-Math.floor(seeds[a+1])-.5);
    data[at+2]=127.5+slope*nz+82*(seeds[a+2]-Math.floor(seeds[a+2])-.5);
    data[at+3]=137+seeds[a+3]*78-depth*158;
  }
  return new Uint8Array(data.buffer);
}

function volume(gl,unit,data){
  const texture=gl.createTexture();
  gl.activeTexture(gl.TEXTURE0+unit);
  gl.bindTexture(gl.TEXTURE_3D,texture);
  gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA8,64,64,64,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
  gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_3D);
  return texture;
}

export function prepareRocks(gl,route){
  const cache=new Map();
  const tiles=(route.rockMeshes??[]).map(tile=>{
    const {cols,rows,data,kind}=tile,buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
    const normals=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,normals);
    gl.bufferData(gl.ARRAY_BUFFER,rockNormals(tile),gl.STATIC_DRAW);
    const levels=[1,2,4,8].map(step=>{
      const vao=gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,normals);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2,3,gl.BYTE,true,3,0);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      for(let i=0;i<2;i++){
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);
      }
      const stitch=kind==='coast',key=[cols,rows,step,stitch].join(',');
      let pattern=cache.get(key);
      if(!pattern){
        const indices=rockIndices(cols,rows,step,stitch);
        pattern={buffer:gl.createBuffer(),count:indices.length};
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,pattern.buffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
        cache.set(key,pattern);
      }else gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,pattern.buffer);
      return {vao,count:pattern.count};
    });
    return {...tile,levels};
  });
  gl.bindVertexArray(null);
  const data=new Uint8Array(64**3*4);
  let seed=7391;
  for(let i=0;i<data.length;i++){
    seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
    data[i]=seed>>>24;
  }
  const texture=volume(gl,noiseUnit,data),joints=volume(gl,jointUnit,jointVolume());
  gl.activeTexture(gl.TEXTURE0);
  return {
    bind(u){
      gl.activeTexture(gl.TEXTURE0+noiseUnit);
      gl.bindTexture(gl.TEXTURE_3D,texture);
      gl.uniform1i(u.rockNoise,noiseUnit);
      gl.activeTexture(gl.TEXTURE0+jointUnit);
      gl.bindTexture(gl.TEXTURE_3D,joints);
      gl.uniform1i(u.rockJoints,jointUnit);
    },
    draw(u,cam,sx,sy,height){
      const rx=Math.hypot(1,sx),ry=Math.hypot(1,sy);
      gl.uniform1i(u.rockMode,1);
      for(const tile of tiles){
        const x=tile.x-cam.eye[0],y=tile.y-cam.eye[1],z=tile.z-cam.eye[2],r=tile.radius;
        const dot=v=>v[0]*x+v[1]*y+v[2]*z,d=dot(cam.forward);
        if(d< -r||d>4000+r||Math.abs(dot(cam.right))*sx>d+r*rx||Math.abs(dot(cam.up))*sy>d+r*ry)continue;
        const range=(d-r)*1400/(height*sy);
        const level=tile.levels[range<96?0:range<220?1:range<560?2:3];
        gl.bindVertexArray(level.vao);
        gl.drawElements(gl.TRIANGLES,level.count,gl.UNSIGNED_SHORT,0);
      }
    }
  };
}

export const rockShader=`
uniform highp sampler3D rockNoise,rockJoints;
vec4 mineral(vec3 p,float scale,float footprint){
  return textureLod(rockNoise,p*(scale/64.),max(0.,log2(footprint*scale)))-.5;
}
vec4 fracture(vec3 p,float scale,float footprint){
  return textureLod(rockJoints,p*(scale/64.),max(0.,log2(footprint*scale)))-.5;
}
void rockSurface(vec3 p,float footprint,float amount,inout vec3 colour,inout vec3 n){
  vec4 mass=mineral(p,.068,footprint);
  // Upright granite blocks, flatter sedimentary beds. Keep the existing
  // bedding colour of the mesh and carry its dip through the finer breaks.
  vec3 q=p+mass.yzw*(rockMode==0?7.:2.4);
  q.xy+=vec2(.56,-.56)*q.yx;
  q.z=rockMode==0?.45*q.z+.12*p.x-.23*p.y:2.*(q.z+.05*p.x-.027*p.y);
  float span=footprint*(rockMode==0?1.:2.);
  vec4 slab=fracture(q,.63,span);
  vec3 stone=colour;
  if(rockMode==2){
    // Weathered granite has cross-cutting joints, sandstone retains its bedding.
    bool sandstone=colour.r>1.3*colour.b;
    vec3 split=p+mass.xyz*.38;
    split.z*=sandstone?1.8:1.;
    vec4 joint=fracture(split,2.1,footprint);
    vec4 grain=mineral(p,4.2,footprint);
    float seam=smoothstep(.04,.32,-joint.w);
    stone*=.86+.25*mass.y+.26*grain.w-.48*seam;
    if(sandstone)stone*=1.+.23*mineral(vec3(.12*p.xy,p.z+.16*mass.w),8.,footprint).x;
    else stone=mix(stone,vec3(.29,.32,.19),.38*smoothstep(.05,.46,mass.x+grain.y));
    slab.xyz+=joint.xyz*.83;
  }else if(rockMode==0){
    // Tilted sequences of pale and dark beds. Fractures interrupt the
    // bands without breaking the whole cliff into isolated colour spots.
    float level=p.z-.085*p.x+.11*p.y+14.*sin((-p.x-1230.)/188.)+2.6*mass.y;
    vec4 bed=mineral(vec3(.084*p.xy,level),.78,footprint);
    float joint=fracture(vec3(p.xy,.47*p.z)+mass.xyz*3.,.87,footprint).w;
    float band=.16*bed.y+.13*bed.w;
    stone=vec3(.368,.378,.405)*(1.+band+.14*mass.x+.55*joint);
    stone+=vec3(.069,.048,.015)*smoothstep(-.17,.23,bed.z);
    slab.z+=bed.y*.74;
  }else{
    // Wind-deposited laminae follow the same dip as the regional beds.
    // The volume mip chain filters them out as they fall below a pixel.
    float level=p.z+.05*p.x-.027*p.y+.52*mass.w;
    vec4 layers=mineral(vec3(.026*p.xy,level),9.,footprint);
    stone*=1.+.26*layers.x+.13*layers.y+.15*mass.z;
    slab.z+=.38*layers.y;
  }
  vec3 relief=.63*slab.xyz;
  stone*=1.+.66*slab.w;
  float near=1.-smoothstep(.38,1.4,footprint);
  if(near>0.){
    vec4 crystal=mineral(p,7.2,footprint);
    vec3 split=q+slab.xyz*.68+crystal.xyz*.09;
    split.z+=.47*p.z;
    vec4 chip=fracture(split,3.8,span);
    vec4 grit=fracture(split*vec3(.77,.83,1.32)+chip.xyz*.14,25.,span);
    float grains=.43*crystal.y;
    if(footprint<.025){
      float fine=1.-smoothstep(.009,.025,footprint);
      vec4 sand=mineral(p,101.,footprint);
      vec4 fleck=fracture(p+crystal.xyz*.054+sand.xyz*.012,377.,footprint);
      grains+=fine*(.49*sand.y+.71*fleck.w);
      relief+=fine*(.32*sand.xyz+.65*fleck.xyz);
    }
    stone*=1.+near*(.83*chip.w+.88*grit.w+grains);
    relief+=near*(.78*chip.xyz+.83*grit.xyz+.29*crystal.xyz);
  }
  relief.xy+=vec2(-.56,.56)*relief.yx;
  n=normalize(n+amount*(relief-n*dot(n,relief)));
  colour=mix(colour,stone,amount);
}
`;
