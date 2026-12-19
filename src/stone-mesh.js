// Opaque shared geometry for loose stones and exposed bedrock. A template
// stores local geometry once. Its instances carry their own pose and colour.
import {random,Cloud} from './cloud.js';
import {blotch} from './rock-facets.js';

// Subdivide the six sides of a cube, projecting every shared edge through
// the same weathering field. Tilted joints cut across the rounded shoulders.
function blocks(seed,outcrop,detail){
  const rand=random(seed),v=[];
  function block(cx,cy,rx,ry,h,lean,n){
    const shift=[rand(0,32),rand(0,32),rand(0,32)],power=rand(2.45,3.8);
    const dip=rand(-.38,.38),twist=rand(-.27,.27);
    function surface(p){
      const [x,y,z]=p;
      const shape=(Math.abs(x)**power+Math.abs(y)**power+Math.abs(z)**power)**(-1/power);
      const q=p.map((t,i)=>t*shape+shift[i]);
      const seam=Math.abs(x-.42*y+.26*z-.23);
      const r=shape*(.83+.28*blotch(q,.78)+.09*blotch(q,.32)-.12*Math.max(0,1-4*seam));
      const a=x*r+lean*z,b=y*r+.1*x;
      const top=Math.min(z*r,.81+dip*a+twist*b,.99-.56*b+.19*a);
      const height=h*(.31+.69*top);
      const tone=(.65+.35*Math.min(1,Math.max(0,height/h+.14)))*(.84+.26*blotch(q,.55));
      return [cx+rx*a,cy+ry*b,height,tone];
    }
    function triangle(a,b,c){
      const u=b.map((x,i)=>x-a[i]),w=c.map((x,i)=>x-a[i]);
      const normal=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
      const len=Math.hypot(...normal);
      if(len<1e-8)return;
      for(const [x,y,z,t] of [a,b,c])v.push(x,y,z,t,t,t,normal[0]/len,normal[1]/len,normal[2]/len);
    }
    for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
      const points=[];
      for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
        const p=[0,0,0];p[axis]=sign;p[(axis+1)%3]=sign*(2*i/n-1);p[(axis+2)%3]=2*j/n-1;
        const k=points.push(surface(p))-1;
        if(!i||!j)continue;
        triangle(points[k-n-2],points[k-n-1],points[k]);
        triangle(points[k-n-2],points[k],points[k-1]);
      }
    }
  }
  if(outcrop){
    block(-.24,0,.81,.82,rand(1.05,1.31),rand(-.22,.21),detail?8:2);
    block(.57,.17,.51,.64,rand(.48,1.04),-.14,detail?5:2);
    block(.24,-.56,.52,.36,rand(.26,.55),.16,detail?4:2);
  }else block(0,0,.62,rand(.38,.57),rand(.58,.88),rand(-.21,.23),detail?5:2);
  return new Float32Array(v);
}
export function stoneModel(seed,palette,snow=false,ledge=false){
  const radius=ledge?1.7:1.1;
  return {tree:false,cloud:new Cloud(0),coarse:0,stone:{vertices:blocks(seed,ledge,true),far:{vertices:blocks(seed,ledge,false)},colour:palette[seed%palette.length],snow,
    extent:{centre:.35,fromOrigin:radius,fromCentre:radius,horizontal:radius,fineFades:false}}};
}

export function makeStones(gl,models){
  const batches=new Map();
  function batch(stone){
    const vao=gl.createVertexArray(),poses=gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,stone.vertices,gl.STATIC_DRAW);
    for(let i=0;i<3;i++){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,12*i);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,poses);
    for(let i=0;i<3;i++){
      gl.enableVertexAttribArray(3+i);
      gl.vertexAttribPointer(3+i,4,gl.FLOAT,false,48,16*i);
      gl.vertexAttribDivisor(3+i,1);
    }
    batches.set(stone,{vao,poses,data:new Float32Array(12*64),count:0});
  }
  for(const m of models)if(m.stone){batch(m.stone);batch(m.stone.far)}
  gl.bindVertexArray(null);
  let eye;
  function put(stone,x,y,z,size,c,s,height,colour,tint){
    const dx=x-eye[0],dy=y-eye[1],dz=z-eye[2];
    const b=batches.get(dx*dx+dy*dy+dz*dz<3600*size*size?stone:stone.far);
    const k=b.count++*12;
    if(k===b.data.length){
      const next=new Float32Array(k*2);next.set(b.data);b.data=next;
    }
    const a=b.data;
    a[k]=x;a[k+1]=y;a[k+2]=z;a[k+3]=size;
    a[k+4]=c;a[k+5]=s;a[k+6]=height;a[k+7]=stone.snow?1:0;
    a[k+8]=colour[0]*tint;a[k+9]=colour[1]*tint;a[k+10]=colour[2]*tint;
  }
  return {
    begin(view){eye=view;for(const b of batches.values())b.count=0},
    instance(t){
      const stone=models[t.model].stone;
      put(stone,t.x,t.y,t.z,t.scale,t.c,t.s,1,stone.colour,Math.abs(t.tint));
    },
    scatter(model,data,k,scale){
      const stone=models[model].stone,a=data[k+10];
      put(stone,data[k],data[k+1],data[k+2],scale,Math.cos(a),Math.sin(a),data[k+11],stone.colour,.82+.31*(data[k+12]%137)/137);
    },
    draw(u){
      gl.uniform1i(u.rockMode,2);
      for(const [stone,b] of batches){
        if(!b.count)continue;
        gl.bindVertexArray(b.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER,b.poses);
        gl.bufferData(gl.ARRAY_BUFFER,b.data,gl.STREAM_DRAW,0,b.count*12);
        gl.drawArraysInstanced(gl.TRIANGLES,0,stone.vertices.length/9,b.count);
      }
    }
  };
}
