// The second shape of the player's car: a low, long mid-engine sports car.
//
// It is not a second model. Every splat of the rally car (rally.js) gets a
// partner in the sports car: the same splat, moved, resized, turned and
// recoloured. The store keeps these targets behind the rest of the splats and
// the car shader blends between both records with one number, carMorph
// (0 rally car, 1 sports car). So the car can flow from one shape into the
// other at no cost per frame beyond the blend.
//
// Most targets come from one continuous deformation of the rally body (warp):
// the nose is longer and lower, the cabin moves forward and down under a
// raked screen, the rear haunches widen. Holes and seams therefore stay where
// they belong. A few parts get their own targets: the round headlamps become
// slim lamps under a flush cover, the roof lamps fly back to form the rear
// wing and diffuser, the rally plate fades away, the rear lamp panel becomes
// a full-width light bar.
import {TAU,clamp,rgb,interpolate} from './cloud.js';
import {packSplat,recordFloats} from './engine/splat-format.js';
import {wheelLayout,wheelRadius,wheelbase} from './wheels.js';
import {lampMount,lampAxes} from './headlights.js';
import {makeRallyCar,rallyProfile} from './rally.js';
import {defaultCar} from './vehicle-model.js';

const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};
const mix=(a,b,t)=>a+(b-a)*t;

// Wheels stay the same; the axles move apart and the rear track widens.
export const sportsTrack={front:.905,rear:.955},sportsWheelbase=2.75;
const axleShift={front:.08,rear:-.07};
export const sportsWheelLayout=wheelLayout.map(w=>{
  const [x,y,z]=w.pivot,front=y>0;
  return {...w,pivot:[Math.sign(x)*(front?sportsTrack.front:sportsTrack.rear),y+(front?axleShift.front:axleShift.rear),z]};
});

// Lengthwise stations, rally car to sports car. Near the axles the map keeps
// a slope of one, so the arches move with their wheels without stretching.
const lowerStations=[[-2.14,-2.30],[-1.74,-1.81],[-.84,-.91],[.86,.94],[1.76,1.84],[2.08,2.32]];
// The cabin: a long rear screen, a short roof and a far-raked windscreen.
const cabinStations=[[-1.43,-1.85],[-.66,-.62],[.40,.22],[.97,1.10]];
function stations(table,v){
  const first=table[0],last=table[table.length-1];
  if(v<=first[0])return first[1]+v-first[0];
  if(v>=last[0])return last[1]+v-last[0];
  let i=1;
  while(v>table[i][0])i++;
  const a=table[i-1],b=table[i];
  return a[1]+(b[1]-a[1])*(v-a[0])/(b[0]-a[0]);
}

// The deformation of the rally car's space into the sports car's.
export function makeWarp({body}=rallyProfile){
  return function warp(x,y,z){
    const ax=Math.abs(x),side=x<0?-1:1;
    const deck=interpolate(body,y,2);
    const cabin=smooth(-1.62,-1.30,y)*(1-smooth(.95,1.15,y));
    // The bonnet falls into a wedge, the waist sits a little lower.
    const drop=-.02-.115*smooth(.9,2.08,y)-.035*cabin;
    const top=deck+drop;
    let zz;
    if(z<=.45)zz=z-.02;
    else if(z<=deck)zz=.43+(z-.45)*(top-.43)/(deck-.45);
    else zz=top+(z-deck)*mix(1,.46,cabin);
    // The front wings stand above a shallow bonnet valley.
    zz-=.04*smooth(.95,1.6,y)*(1-smooth(1.75,2.0,y))*(1-smooth(.22,.62,ax))*smooth(deck-.16,deck,z);
    // The arches keep their round shape around the unchanged wheels.
    for(const axle of [-1.29,1.31]){
      const rigid=1-smooth(.47,.62,Math.hypot(y-axle,z-wheelRadius));
      zz+=(z-zz)*rigid;
    }
    // Wide rear haunches over the wider rear track, and a narrower glasshouse.
    const haunch=Math.exp(-(((y+1.29)/.80)**2));
    let xx=x+side*(sportsTrack.rear-.905)*smooth(.40,.78,ax)*haunch*(1-smooth(.95,1.10,z));
    xx*=1-.08*smooth(.97,1.35,z)*cabin;
    const low=stations(lowerStations,y),high=stations(cabinStations,y);
    const yy=low+(high-low)*smooth(.90,1.06,z)*cabin;
    return [xx,yy,zz];
  };
}

// ---- small 3D helpers --------------------------------------------------------
const quatToAxes=(q,s)=>{
  const [w,x,y,z]=q;
  // Columns: the splat's local x, y and z axes in body space, scaled.
  return [
    [(1-2*(y*y+z*z))*s[0],(2*(x*y+w*z))*s[0],(2*(x*z-w*y))*s[0]],
    [(2*(x*y-w*z))*s[1],(1-2*(x*x+z*z))*s[1],(2*(y*z+w*x))*s[1]],
    [(2*(x*z+w*y))*s[2],(2*(y*z-w*x))*s[2],(1-2*(x*x+y*y))*s[2]]];
};
const apply=(m,v)=>[m[0][0]*v[0]+m[0][1]*v[1]+m[0][2]*v[2],m[1][0]*v[0]+m[1][1]*v[1]+m[1][2]*v[2],m[2][0]*v[0]+m[2][1]*v[1]+m[2][2]*v[2]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const len=a=>Math.hypot(a[0],a[1],a[2]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
// Half axes and a unit quaternion (w,x,y,z) from three (nearly orthogonal) axis vectors.
function axesToSplat(a){
  const s=a.map(len);
  const e0=a[0].map(v=>v/(s[0]||1));
  let e1=a[1].map((v,i)=>v-dot(a[1],e0)*e0[i]);
  const l1=len(e1)||1;e1=e1.map(v=>v/l1);
  const e2=cross(e0,e1);
  // Rotation matrix with columns e0 e1 e2 to quaternion.
  const m00=e0[0],m10=e0[1],m20=e0[2],m01=e1[0],m11=e1[1],m21=e1[2],m02=e2[0],m12=e2[1],m22=e2[2];
  const trace=m00+m11+m22;
  let q;
  if(trace>0){const r=Math.sqrt(1+trace)*2;q=[.25*r,(m21-m12)/r,(m02-m20)/r,(m10-m01)/r]}
  else if(m00>m11&&m00>m22){const r=Math.sqrt(1+m00-m11-m22)*2;q=[(m21-m12)/r,.25*r,(m01+m10)/r,(m02+m20)/r]}
  else if(m11>m22){const r=Math.sqrt(1+m11-m00-m22)*2;q=[(m02-m20)/r,(m01+m10)/r,.25*r,(m12+m21)/r]}
  else{const r=Math.sqrt(1+m22-m00-m11)*2;q=[(m10-m01)/r,(m02+m20)/r,(m12+m21)/r,.25*r]}
  const n=Math.hypot(...q);
  return {axes:s,rotation:q.map(v=>v/n)};
}
// Jacobian of the warp (rows: output x y z) by forward differences.
function jacobian(warp,x,y,z){
  const h=.003,o=warp(x,y,z),a=warp(x+h,y,z),b=warp(x,y+h,z),c=warp(x,y,z+h);
  return [0,1,2].map(k=>[(a[k]-o[k])/h,(b[k]-o[k])/h,(c[k]-o[k])/h]);
}

// ---- colours -------------------------------------------------------------------
const orange=rgb('de5218'),white=rgb('efe7d9');
export const sportsPaint=rgb('c0121c');
const darkRed=rgb('4a0a0e'),trimBlack=rgb('17171a'),grille=rgb('1d1d20'),slat=rgb('34343a');
// The rally paint carries its own light and grain; keep that, change the pigment.
function repaint(c,paint=sportsPaint){
  const base=c[0]-c[2]>.35*c[0]?orange:white;
  const f=clamp(dot(c,base)/dot(base,base),.55,1.25);
  return paint.map(v=>clamp(v*f,.005,.995));
}

// ---- the headlamp ----------------------------------------------------------------
// The roles of the splats addHeadlight() writes, in its order.
function headlampRoles(){
  const roles=[],{width,height}=lampAxes;
  for(let i=0;i<80;i++){
    const angle=TAU*i/80;
    for(let k=0;k<15;k++)roles.push({role:'surround',angle,k});
    for(let k=0;k<5;k++)roles.push({role:'hem',angle,k});
    for(let k=0;k<9;k++)roles.push({role:'bridge',angle,k});
    for(let g=0;g<7;g++)roles.push({role:'seal',angle});
    roles.push({role:'seal',angle});
    for(let j=0;j<=12;j++){
      roles.push({role:'lens',angle});
      if(i%2===0&&j%2===0)roles.push({role:'lens',angle});
    }
  }
  for(let i=-5;i<=5;i++){
    const u=i*.020,edge=height*Math.sqrt(1-(u/width)**2);
    for(let v=-edge+.009;v<edge;v+=.015)roles.push({role:'lens'});
  }
  for(let i=0;i<5;i++)roles.push({role:'seal'});
  return roles;
}
// The slim lamp: half width and half height of its lens.
const slim={a:.165,b:.040};
// Lamp coordinates (u across, v up the lens, n out of it) of the left-hand
// lamp, mirrored for the other side.
function lampToBody(side,u,v,n){
  const {u:U,v:V,n:N}=lampAxes,l=[0,1,2].map(k=>u*U[k]+v*V[k]+n*N[k]);
  return [side*(lampMount.x+l[0]),lampMount.y+l[1],lampMount.z+l[2]];
}
// The round lamp stands proud of the wing. The sports car's cover lies on the
// body surface across the opening: coverAt(u,v) is where a line along the
// lamp axis meets the rally body (the opening is only missing splats).
const insideBody=(x,y,z,{body}=rallyProfile)=>{
  if(y>2.06||y<-2.08)return false;
  const w=interpolate(body,y,1),h=interpolate(body,y,2),c=.36+(h-.36)/2;
  return Math.abs(x/w)**4.12+Math.abs((z-c)/((h-.36)/2))**4.12<=1;
};
function searchCover(u,v){
  const at=n=>insideBody(...lampToBody(1,u,v,n));
  let hi=.30,lo=hi;
  while(lo>-.45&&!at(lo)){hi=lo;lo-=.03}
  for(let k=0;k<9;k++){const mid=(hi+lo)/2;if(at(mid))lo=mid;else hi=mid}
  return (hi+lo)/2;
}
// Sampled once on a grid of 1 cm over the opening and read bilinearly.
const coverGrid=(()=>{
  const side=45,grid=new Float32Array(side*side);
  for(let j=0;j<side;j++)for(let i=0;i<side;i++)grid[j*side+i]=searchCover(-.22+.01*i,-.22+.01*j);
  return {side,grid};
})();
function coverAt(u,v){
  const {side,grid}=coverGrid;
  const fu=clamp((u+.22)/.01,0,side-1.001),fv=clamp((v+.22)/.01,0,side-1.001);
  const i=Math.floor(fu),j=Math.floor(fv),a=fu-i,b=fv-j,k=j*side+i;
  return (grid[k]*(1-a)+grid[k+1]*a)*(1-b)+(grid[k+side]*(1-a)+grid[k+side+1]*a)*b;
}

// ---- wing and diffuser from the roof lamps ----------------------------------------
// Returns exactly n splat targets (position, axes, rotation, colour, opacity, material).
function wingAndDiffuser(n,deckAt){
  const out=[];
  const put=(p,a,c,material=0,opacity=.98)=>out.push({p,a,c,material,opacity});
  // The wing: a cambered blade on two pylons between two end plates.
  const span=.80,front=-2.02,back=-2.36,height=1.06;
  const nu=88,nv=18;
  for(const face of [1,-1])for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){
    const x=span*(2*(i+.5)/nu-1),t=(j+.5)/nv,y=front+(back-front)*t;
    const camber=.026*Math.sin(Math.PI*t)*(face>0?1:.35),lift=.045*t;
    const z=height+lift+face*camber;
    const c=face>0?sportsPaint.map(v=>v*(.9+.12*(1-t))):trimBlack;
    put([x,y,z],[[.0135,0,0],[0,.014,.002*face],[0,0,.006]],c,face>0?12:0);
  }
  for(const side of [-1,1])for(let i=0;i<16;i++)for(let j=0;j<6;j++){
    const t=(i+.5)/16,y=front+.01+(back-front-.02)*t,z=height+.045*t-.035+.09*(j+.5)/6;
    put([side*(span+.010),y,z],[[.005,0,0],[0,.013,0],[0,0,.011]],trimBlack);
  }
  for(const side of [-1,1])for(let i=0;i<6;i++)for(let j=0;j<10;j++){
    const x=side*.42,y=-2.10-.12*(i+.5)/6,top=height-.01,bottom=deckAt(y)-.01;
    put([x,y,bottom+(top-bottom)*(j+.5)/10],[[.007,0,0],[0,.013,0],[0,0,.016]],trimBlack);
  }
  // The diffuser: a rising floor under the tail with five fins.
  const floorFront=-1.98,floorBack=-2.36;
  for(let i=0;i<48;i++)for(let j=0;j<16;j++){
    const x=.40*(2*(i+.5)/48-1),t=(j+.5)/16,y=floorFront+(floorBack-floorFront)*t;
    put([x,y,.30+.11*t*t],[[.010,0,0],[0,.014,0],[0,0,.005]],j%4===0?slat:trimBlack);
  }
  for(let f=0;f<5;f++)for(let i=0;i<16;i++)for(let j=0;j<5;j++){
    const x=-.36+.18*f,t=(i+.5)/16,y=floorFront+(floorBack-floorFront)*t,bottom=.30+.11*t*t;
    put([x,y,bottom-.012-.05*t*(j+.5)/5],[[.004,0,0],[0,.014,0],[0,0,.012]],slat);
  }
  // Anything left over hides inside the deck.
  while(out.length<n)put([0,-1.9,.62],[[.002,0,0],[0,.002,0],[0,0,.002]],trimBlack,0,0);
  if(out.length>n)throw Error(`wing needs ${out.length} splats, the roof lamps have ${n}`);
  return out;
}

// ---- the targets ---------------------------------------------------------------------
const M={plain:0,tailLamp:1,reflector:2,beam:3,brakeGlow:4,paint:12};

// Builds the sports car record of every splat of `car` (a rally car), in the
// packed records (16 floats each) of splat-format.js.
export function makeSportsTargets(car){
  const warp=makeWarp(),count=car.count,out=new Float32Array(count*recordFloats);
  const rally=new Float32Array(count*recordFloats);
  for(let i=0;i<count;i++)packSplat(rally,i,car.data,i,1);
  const read=i=>{
    const k=i*recordFloats;
    return {p:[rally[k],rally[k+1],rally[k+2]],opacity:rally[k+3],s:[rally[k+4],rally[k+5],rally[k+6]],type:rally[k+7],
      q:[rally[k+8],rally[k+9],rally[k+10],rally[k+11]],c:[rally[k+12],rally[k+13],rally[k+14]],material:rally[k+15]};
  };
  const write=(i,p,axes,c,opacity,material,type)=>{
    const {axes:s,rotation:q}=axesToSplat(axes);
    out.set([...p,opacity,...s,type,...q,...c,material],i*recordFloats);
  };
  // Warps one splat: centre through the warp, axes through its Jacobian
  // (after an optional local linear map `pre`).
  const warped=(i,r,c=r.c,opacity=r.opacity,material=r.material,pre=null,at=r.p,shift=[0,0,0])=>{
    let axes=quatToAxes(r.q,r.s);
    if(pre)axes=axes.map(a=>apply(pre,a));
    const J=jacobian(warp,...at);
    const p=warp(...at).map((v,k)=>v+shift[k]);
    write(i,p,axes.map(a=>apply(J,a)),c,opacity,material,r.type);
    return p;
  };
  const inIntake=(p)=>{
    const [x,y,z]=p;
    if(Math.abs(x)<.55||z<.58||z>.86)return 0;
    const frontEdge=-.60-.55*(z-.58);
    if(y>frontEdge||y<-.93)return 0;
    return Math.min(1,(frontEdge-y)/.05,(y+.93)/.05,(z-.58)/.04,(.86-z)/.04);
  };
  const sportsMount=side=>warp(...lampToBody(side,0,0,coverAt(0,0)));
  const roles=headlampRoles();
  const {u:U,v:V,n:N}=lampAxes;

  for(const part of car.parts){
    for(let i=part.first;i<part.first+part.count;i++){
      const r=read(i),name=part.name;
      if(name==='headlamp'){
        const side=part.side,role=roles[i-part.first];
        const L=[side*r.p[0]-lampMount.x,r.p[1]-lampMount.y,r.p[2]-lampMount.z];
        const u=dot(L,U),v=dot(L,V),n=dot(L,N);
        const toBody=(uu,vv,nn)=>lampToBody(side,uu,vv,nn);
        // A linear map given in lamp coordinates (rows u v n), in body space.
        const lampMap=A=>{
          const B=[U,V,N],S=[side,1,1],m=[[0,0,0],[0,0,0],[0,0,0]];
          for(let a=0;a<3;a++)for(let b=0;b<3;b++){
            let sum=0;
            for(let p=0;p<3;p++)for(let q=0;q<3;q++)sum+=B[p][a]*A[p][q]*B[q][b];
            m[a][b]=S[a]*S[b]*sum;
          }
          return m;
        };
        // Slope of the cover at (cu,cv), from its neighbours.
        const slope=(cu,cv)=>[(coverAt(cu+.01,cv)-coverAt(cu-.01,cv))/.02,(coverAt(cu,cv+.01)-coverAt(cu,cv-.01))/.02];
        if(role.role==='lens'||role.role==='seal'){
          // The lens, its bowl and seals: slim, shallow and set into the cover.
          const su=slim.a/lampAxes.width,sv=slim.b/lampAxes.height;
          const [gu,gv]=slope(0,0);
          const A=[[su,0,0],[0,sv,0],[gu*su,gv*sv,.5]];
          warped(i,r,r.c,r.opacity,r.material,lampMap(A),toBody(u*su,v*sv,coverAt(u*su,v*sv)+n*.5));
        }else if(role.role==='hem'||role.role==='bridge'||(role.role==='surround'&&role.k<7)){
          // A flush cover closes the round opening around the slim lens.
          const tau=(role.role==='hem'?role.k:role.role==='surround'?5+role.k:12+role.k)/20;
          const ru=mix(slim.a+.012,.178,tau),rv=mix(slim.b+.012,.178,tau);
          const cu=Math.cos(role.angle)*ru,cv=Math.sin(role.angle)*rv;
          const at=toBody(cu,cv,coverAt(cu,cv)+.004);
          const J=jacobian(warp,...at),S=[side,1,1],[gu,gv]=slope(cu,cv);
          const toB=(a,b,c)=>[0,1,2].map(k=>S[k]*(a*U[k]+b*V[k]+c*N[k]));
          const unit=a=>a.map(x=>x/len(a)),eu=unit(toB(1,0,gu)),ev=unit(toB(0,1,gv)),en=unit(cross(eu,ev));
          const axes=[eu.map(x=>x*.016),ev.map(x=>x*.016),en.map(x=>x*.005)];
          write(i,warp(...at),axes.map(a=>apply(J,a)),repaint(r.c),r.opacity,M.paint,r.type);
        }else if(role.role==='surround'){
          // The pod's sides are not needed: they shrink into the wing.
          const cu=Math.cos(role.angle)*.12,cv=Math.sin(role.angle)*.04;
          const at=toBody(cu,cv,coverAt(cu,cv)-.03);
          warped(i,r,repaint(r.c),r.opacity,M.paint,[[.4,0,0],[0,.4,0],[0,0,.4]],at);
        }else{
          warped(i,r,repaint(r.c),r.opacity,M.paint);
        }
        continue;
      }
      if(name==='beam'){
        const side=Math.sign(part.side),m=sportsMount(side);
        const shift=[m[0]-side*lampMount.x,m[1]-lampMount.y,m[2]-lampMount.z];
        write(i,r.p.map((v,k)=>v+shift[k]),quatToAxes(r.q,r.s),r.c,r.opacity,r.material,r.type);
        continue;
      }
      if(name==='brakeGlow'){
        const at=warp(part.side*.40,-2.116,.665);
        write(i,[at[0],at[1]-.02,at[2]],[[.30,0,0],[0,.03,0],[0,0,.024]],r.c,r.opacity,r.material,r.type);
        continue;
      }
      if(name==='roofLamps')continue;
      if(name==='plate'){
        warped(i,r,r.c,0,r.material,[[.3,0,0],[0,.3,0],[0,0,.3]]);
        continue;
      }
      if(name==='tailPanel'){
        // One slim light bar across the tail over a black grille.
        const [x,,z]=r.p,a=Math.abs(x);
        let c,material=M.plain;
        if(z>.690)c=repaint(orange.map(v=>v*.93)),material=M.paint;
        else if(z>.640){
          c=a>.72?rgb('d8782e'):rgb(Math.floor(a*60)%4===0?'7d1410':'c81e16');
          material=a<=.72?M.tailLamp:M.plain;
        }else c=Math.round((z-.485)/.01425)%3===0?slat:grille;
        warped(i,r,c,r.opacity,material);
        continue;
      }
      if(name==='mirror'&&r.p[2]>1){warped(i,r,r.material===M.paint?repaint(r.c):trimBlack,r.opacity,r.material,null,r.p,[0,.40,0]);continue}
      let c=r.c,material=r.material;
      if(name==='sill'){c=r.c[0]>.6?trimBlack:rgb('101012');material=M.plain}
      else if(name==='bumpers'){c=r.c[0]>.5?trimBlack:r.c.map(v=>v*.8)}
      else if(name==='lid'){c=r.c[0]>.4?rgb('2a2a2e'):r.c.map(v=>v*.7)}
      else if(name==='door'||name==='shut'||name==='arches'){
        // Numbers, roundels and shut lines: the roundel is painted over,
        // the shut lines and the arch lips turn a dark red.
        // The door skin is lit by its own side and height, roundel or not.
        if(name==='door'&&(material===M.paint||c[0]<.2)){
          c=sportsPaint.map(v=>v*(.87-.065*part.side+.09*(r.p[2]-.48)));material=M.paint;
        }else if(material===M.paint)c=repaint(c);
        else if(c[0]>1.8*c[2]&&c[0]>.25)c=darkRed;
      }else if(material===M.paint)c=repaint(c);
      else if(name==='mirror')c=trimBlack;
      const p=warped(i,r,c,r.opacity,material);
      // The side intakes ahead of the rear wheels.
      const intake=(name==='shell'||name==='door'||name==='shut')?inIntake(p):0;
      if(intake>0){
        const k=i*recordFloats,band=Math.floor((p[2]-.58)/.034)%2;
        out[k]-=Math.sign(p[0])*.055*intake;
        out.set(band?slat:grille,k+12);out[k+15]=M.plain;
      }
    }
  }
  // The roof lamps become the rear wing and the diffuser.
  const lamps=car.parts.find(p=>p.name==='roofLamps');
  const inverse=lowerStations.map(([a,b])=>[b,a]);
  const deckAt=y=>{const at=stations(inverse,y);return Math.max(.86,warp(0,at,interpolate(rallyProfile.body,at,2))[2])};
  wingAndDiffuser(lamps.count,deckAt).forEach((t,n)=>write(lamps.first+n,t.p,t.a,t.c,t.opacity,t.material,1));
  // Wheels: the same splats, carried along with their hubs.
  car.wheels.forEach((w,i)=>{
    const to=sportsWheelLayout[i].pivot,d=to.map((v,k)=>v-w.pivot[k]);
    for(let n=w.first;n<w.first+w.count;n++){
      const k=n*recordFloats;
      out.set(rally.subarray(k,k+recordFloats),k);
      out[k]+=d[0];out[k+1]+=d[1];out[k+2]+=d[2];
    }
  });
  return out;
}

// The rally car with its sports car targets attached (car.morph).
export function makePlayerCar(){
  const car=makeRallyCar();
  car.morph=makeSportsTargets(car);
  return car;
}

// Where the main lamps sit in the sports car (the road light starts there).
export const sportsLamp=makeWarp()(...lampToBody(1,0,0,coverAt(0,0)));

// Wheel hubs for a morph state t (0 rally, 1 sports), written into `out`.
export function morphPivots(t,out=wheelLayout.map(()=>[0,0,0])){
  for(let i=0;i<4;i++)for(let k=0;k<3;k++)out[i][k]=mix(wheelLayout[i].pivot[k],sportsWheelLayout[i].pivot[k],t);
  return out;
}

// The driving model for a morph state t: wheel positions, wheelbase, a lower
// centre of mass and a longer, wider footprint for collisions.
const sportsSpec=specAt(1);
function specAt(t){
  return {...defaultCar,
    wheels:defaultCar.wheels.map((w,i)=>({...w,x:mix(w.x,sportsWheelLayout[i].pivot[0],t),y:mix(w.y,sportsWheelLayout[i].pivot[1],t)})),
    wheelbase:mix(wheelbase,sportsWheelbase,t),cgHeight:mix(defaultCar.cgHeight,.42,t),
    footprint:[mix(1.17,1.30,t),mix(.81,.84,t)]};
}
export function morphSpec(t){
  return t<=0?defaultCar:t>=1?sportsSpec:specAt(t);
}

// The car shader's blend. The rally record is already in p, s, q, surface.
// Each splat starts after a short delay (front first, with some grain), so
// the change runs over the car as a wave; splats that travel far arc upwards.
// Wheels follow their hubs exactly and do not arc.
export const carMorphShader=`
uniform float carMorph;
uniform int morphOffset,morphCount;
void morphCar(int index,inout vec4 p,inout vec4 s,inout vec4 q,inout vec4 surface){
  int k=morphOffset+index*4;
  ivec3 uv=ivec3(k%2048,(k/2048)%cloudRows,k/2048/cloudRows);
  vec4 p2=texelFetch(cloud,uv,0),s2=texelFetch(cloud,uv+ivec3(1,0,0),0);
  vec4 q2=texelFetch(cloud,uv+ivec3(2,0,0),0),c2=texelFetch(cloud,uv+ivec3(3,0,0),0);
  float t=carMorph,arc=0.;
  vec3 travel=p2.xyz-p.xyz;
  if(s.w<5.){
    uint h=uint(index)*2654435761u;h^=h>>15;h*=2246822519u;h^=h>>13;
    float grain=float(h&1023u)/1023.;
    float delay=.42*clamp(.5-.22*p.y,0.,1.)+.28*grain;
    t=smoothstep(0.,1.,clamp(carMorph*1.7-delay,0.,1.));
    arc=.16*length(travel)*sin(3.14159265*t);
  }
  p.xyz+=travel*t;p.z+=arc;
  p.w=mix(p.w,p2.w,t);
  s.xyz=mix(s.xyz,s2.xyz,t);
  q=normalize(mix(q,dot(q,q2)<0.?-q2:q2,t));
  surface.rgb=mix(surface.rgb,c2.rgb,t);
  if(t>=.5)surface.a=c2.a;
}
`;
