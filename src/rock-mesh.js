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

const noiseUnit=28;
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
  // One small mipmapped volume for seamless grain on walls, ceilings and tops.
  const texture=gl.createTexture(),data=new Uint8Array(64**3*4);
  let seed=7391;
  for(let i=0;i<data.length;i++){
    seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
    data[i]=seed>>>24;
  }
  gl.activeTexture(gl.TEXTURE0+noiseUnit);
  gl.bindTexture(gl.TEXTURE_3D,texture);
  gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA8,64,64,64,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
  gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_3D);
  gl.activeTexture(gl.TEXTURE0);
  return {
    bind(u){
      gl.activeTexture(gl.TEXTURE0+noiseUnit);
      gl.bindTexture(gl.TEXTURE_3D,texture);
      gl.uniform1i(u.rockNoise,noiseUnit);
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
uniform highp sampler3D rockNoise;
vec4 mineral(vec3 p,float scale,float footprint){
  return textureLod(rockNoise,p*(scale/64.),max(0.,log2(footprint*scale)))-.5;
}
void rockSurface(vec3 p,float footprint,float amount,inout vec3 colour,inout vec3 n){
  vec4 mass=mineral(p,.068,footprint);
  vec4 slab=mineral(p+mass.xyz*2.7,.45,footprint);
  vec3 stone=colour;
  if(rockMode==0){
    // Weathered granite. Dark intrusions and pale quartz follow the same
    // folded planes on every slope, independent of the viewing direction.
    float gold=smoothstep(-.28,.32,mass.x+slab.y*.27);
    stone=mix(vec3(.50,.51,.54),vec3(.86,.78,.65),gold);
    stone+=.24*mass.z+.1*slab.w;
    float run=mineral(p*vec3(1.,1.,.12),.37,footprint).x;
    stone*=1.-.33*smoothstep(.04,.44,run+mass.w);
  }
  float near=1.-smoothstep(.3,1.4,footprint);
  if(near>0.){
    vec4 chip=mineral(p,3.8,footprint);
    vec4 grit=mineral(p,28.,footprint);
    if(footprint<.025){
      vec4 sand=mineral(p,127.,footprint);
      vec4 fleck=mineral(p,434.,footprint);
      stone*=1.+.39*sand.y+.55*fleck.z;
      grit.xyz+=.63*sand.xzw+.48*fleck.xyw;
    }
    // Breaks follow irregular joint networks. Stretch one noise field
    // along the dip and one vertically. Interrupt both at mineral seams.
    vec3 split=p+mass.yzw*2.7+slab.xyz*.35+chip.xyz*.058+grit.xyz*.012;
    split.z+=rockMode==0?.14*p.x-.27*p.y:.035*p.y;
    vec2 cuts=vec2(mineral(split*vec3(1.,1.,.19),.38,footprint).r,
                   mineral(split*vec3(.23,.18,1.),.63,footprint).b);
    float width=clamp(footprint*.16,.004,.09);
    vec2 cracks=1.-smoothstep(vec2(.001),vec2(.009+width),abs(cuts));
    float line=max(cracks.x,cracks.y*.75)*smoothstep(-.16,.22,slab.w+chip.w*.55);
    float quartz=1.-smoothstep(.0,.009+width,abs(cuts.y-.07));
    float flake=smoothstep(-.06,.02,cuts.x)*smoothstep(-.2,.3,slab.z);
    stone*=1.+near*(.32*slab.y+.44*chip.x+.45*grit.y-.46*line+.15*quartz-.18*flake);
    n=normalize(n+amount*near*(.45*slab.xyz+.58*chip.yzw+.38*grit.xyz));
  }
  colour=mix(colour,stone,amount);
}
`;
