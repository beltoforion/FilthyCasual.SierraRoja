// A rolling 64 m square, addressed by the splat's original position. Even
// procedurally generated leaves can move without reading them back from WebGL.
// Light litter and grit have separate fields, since only a tyre can kick grit.
const side=128,plane=side*side,scale=2;
export const looseTexels=2*plane;
const slot=(i,j)=>(i&(side-1))+side*(j&(side-1));
export function makeLooseGround(){
  const data=new Float32Array(4*looseTexels),cells=new Map(),moving=new Set(),settled=new Map();
  let time=0,last=[],lastSpec;
  const field={data,dirty:false,x:0,y:0,step,clear,get active(){return cells.size>0}};
  function clear(){
    data.fill(0);cells.clear();moving.clear();settled.clear();last=[];field.dirty=true;
  }
  // Index landed patches by their new position for the next pass. More
  // than one patch can collect at the same place along the kerb.
  function unlink(c){
    const group=settled.get(c.rest);
    if(group&&group.delete(c)&&!group.size)settled.delete(c.rest);
  }
  function step(car,dt,driving,air,snow=0){
    if(!(dt>0))return;
    time+=dt;
    const cx=Math.floor(scale*car.x),cy=Math.floor(scale*car.y);
    if(cx!==field.x||cy!==field.y){
      field.x=cx;field.y=cy;
      // Evict before wrapped coordinates could alias a different patch.
      for(const [k,c] of cells)if(Math.abs(cx-c.i)>=side/2||Math.abs(cy-c.j)>=side/2){
        data.fill(0,k*4,k*4+4);cells.delete(k);moving.delete(c);unlink(c);field.dirty=true;
      }
    }
    for(const c of moving){
      const t=Math.min(1,(time-c.start)/c.life),u=t*(2-t),k=4*c.k;
      // Friction slows the slide. Grit makes a second, much lower bounce.
      const hop=c.heavy?(t<.71?t/.71:(t-.71)/.29):t;
      data[k]=c.x+c.dx*u;data[k+1]=c.y+c.dy*u;data[k+2]=c.z+c.dz*u;
      data[k+3]=4*hop*(1-hop)*c.lift*(c.heavy&&t>=.71?.18:1);
      if(t===1){
        moving.delete(c);
        c.rest=slot(c.i+Math.round(data[k]*scale),c.j+Math.round(data[k+1]*scale))+plane*c.heavy;
        if(!settled.has(c.rest))settled.set(c.rest,new Set());
        settled.get(c.rest).add(c);
      }
      field.dirty=true;
    }
    if(!driving||car.afloat||car.airborne||car.wade>.04||car.onLava){last=[];return}
    const speed=Math.hypot(car.vx,car.vy),f=car.frame;
    if(lastSpec!==car.spec){last=[];lastSpec=car.spec}
    if(speed<.7){last=[];return}
    const wind=air.wind(car.x,car.y),dry=(1-.77*air.moist(car.x,car.y))*(1-.85*snow);
    for(const [n,w] of car.spec.wheels.entries()){
      if(!(car.load[n]>0)){last[n]=null;continue}
      const x=car.x+f[0]*w.x+f[3]*w.y,y=car.y+f[1]*w.x+f[4]*w.y;
      const prev=last[n];last[n]={x,y};
      const dx=prev?x-prev.x:car.vx*dt,dy=prev?y-prev.y:car.vy*dt;
      const len=Math.hypot(dx,dy);
      if(len<.002||len>speed*dt+3)continue;
      const slip=(car.wheels.slip[n]+car.wheels.spin[n])*.05;
      const power=Math.min(1.35,speed/19+slip)*dry,radius=.75+Math.min(.95,speed*.053);
      // Sweep each wheel between frames, including the space between the
      // wheels. The wake travels out from the car and along its velocity.
      const a=Math.floor((Math.min(x,x-dx)-radius)*scale),b=Math.floor((Math.max(x,x-dx)+radius)*scale);
      const l=Math.floor((Math.min(y,y-dy)-radius)*scale),h=Math.floor((Math.max(y,y-dy)+radius)*scale);
      for(let j=l;j<=h;j++)for(let i=a;i<=b;i++){
        const key=slot(i,j);
        const rx=(i+.5)/scale-x,ry=(j+.5)/scale-y;
        const along=-(rx*dx+ry*dy)/len;
        if(along<0||along>len+.04)continue;
        const dist=Math.abs(rx*dy-ry*dx)/len;
        if(dist>radius)continue;
        for(let heavy=0;heavy<=(dist<.31?1:0);heavy++){
          const landing=key+heavy*plane,again=settled.get(landing);
          if(cells.has(landing)&&!again)continue;
          const strength=power*(heavy?1:1-.88*dist/radius);
          if(strength<.035)continue;
          const out=Math.sign(w.x||rx*f[0]+ry*f[1]),r=((i*37^j*91)&255)/255;
          const drift=heavy?.51:1.55,drag=heavy?-.29:.51;
          const mx=strength*(out*drift*f[0]+drag*dx/len+(heavy?0:.064*wind[0]));
          const my=strength*(out*drift*f[1]+drag*dy/len+(heavy?0:.064*wind[1]));
          const launch=c=>{
            if(time-c.start<2.1)return;
            unlink(c);
            const n=4*c.k;
            Object.assign(c,{start:time,life:(heavy?.41:1.28)*(.74+.52*r)*Math.sqrt(strength),
              x:data[n],y:data[n+1],z:data[n+2],dx:mx,dy:my,
              dz:f[2]*(mx*f[0]+my*f[1])+f[5]*(mx*f[3]+my*f[4]),lift:strength*(heavy?.22:1.45)*(.69+.56*r)});
            cells.set(c.k,c);moving.add(c);
          };
          if(!cells.has(landing))launch({k:landing,i,j,heavy,start:-Infinity});
          if(again)for(const c of again)launch(c);
        }
      }
    }
  }
  return field;
}

export const looseShader=`
uniform vec3 looseWindow;
int looseType=0;
vec3 stirGround(vec2 xy,inout vec4 q){
  ivec2 cell=ivec2(floor(xy*${scale}.));
  if(looseWindow.z<0.||any(greaterThanEqual(abs(cell-ivec2(looseWindow.xy)),ivec2(${side/2}))))return vec3(0);
  int k=int(looseWindow.z)+(cell.x&${side-1})+(cell.y&${side-1})*${side}+(looseType>=4?${plane}:0);
  vec4 motion=texelFetch(cloud,ivec3(k%2048,(k/2048)%cloudRows,k/2048/cloudRows),0);
  if(all(equal(motion,vec4(0))))return vec3(0);
  float r=noise(floatBitsToUint(xy.x)^floatBitsToUint(xy.y),712u);
  float size=looseType==2?1.26:looseType==3?.62:looseType==5?.66:1.;
  vec3 shift=motion.xyz;
  if(motion.w>0.){
    float angle=motion.w*(r*7.-3.5);
    vec4 turn=vec4(cos(angle),sin(angle)*normalize(vec3(r-.5,.48,.28)));
    q=vec4(turn.x*q.x-dot(turn.yzw,q.yzw),turn.x*q.yzw+q.x*turn.yzw+cross(turn.yzw,q.yzw));
    shift.xy+=motion.w*.21*vec2(sin(angle*2.),cos(angle*2.));
    shift.z+=motion.w;
  }
  float edge=float(max(abs(cell.x-int(looseWindow.x)),abs(cell.y-int(looseWindow.y))));
  return shift*size*(.6+.8*r)*(1.-smoothstep(48.,64.,edge));
}
`;
