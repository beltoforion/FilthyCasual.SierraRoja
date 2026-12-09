import {random,rgb,shade,TAU} from './cloud.js';
import {addBeacon} from './night-lights.js';
import {frustum} from './town-templates.js';
import {FAR,NEAR,CLOSE,STONE} from './buildings/kit.js';
import {roomCode} from './buildings/house-shader.js';

// The red and white lighthouse on the head of the mole, all of boxes (README "Quader"): a
// plinth of ashlar in two courses under a sloping coping, the shaft a ring of 32 staves that
// taper with it (red bands and cream between, coursed stone drawn by the shader), its door
// and four windows cut through the staves with arched heads, stone surrounds, sills and
// bars; steps of cut stone up to the door; under the gallery a cornice on twenty iron
// brackets, the gallery with its railing, the ten-sided lantern with its frame, the lens and
// the light, the roof cone with its ribs, a ball and a spire. Only the glass of the lantern
// and the light stay soft: a box cannot be seen through, and light is no thing.
// The tower faces inland. All dimensions are metres from the top of the mole. Returns the
// number of soft splats it holds (the glass and the light).
export const lighthouseDoor={face:Math.atan2(-.15,-1),sill:.97,halfWidth:.59,height:1.75,surround:.34};
// The radius of the shaft's face at a height.
export const lighthouseRadius=z=>2.73-1.10*Math.max(0,z-.74)/18;

export function addLighthouse(cloud,x,y,base){
  let soft=0;
  const rand=random(72147),cream=rgb('e1cfad'),red=rgb('a44734'),bare=shade(rgb('8d8270'),1.12);
  const trim=rgb('b1a38b'),iron=rgb('484742'),roof=rgb('99553d'),ashlar=rgb('8a877f'),coping=rgb('84817a');
  const {face,sill,halfWidth:doorW,height:doorH,surround:ringW}=lighthouseDoor,radius=lighthouseRadius;
  const point=(a,r,z)=>[x+r*Math.cos(a),y+r*Math.sin(a),base+z];
  const ring=(r0,z0,r1,z1,n,t,c,o={})=>frustum(cloud,x,y,r0,base+z0,r1,base+z1,n,t,c,o);
  // A box on the round wall: `side` metres round it from the angle `at`, `z` its middle,
  // from v0 to v1 into the wall from its face (negative: proud of it), half sizes along the
  // wall and up. The face of the staves bulges a little between their middles (.015).
  function onWall(at,side,z,v0,v1,hu,hz,c,options=NEAR){
    const r=radius(z),a=at+side/r,rc=r-(v0+v1)/2;
    cloud.box([x+rc*Math.cos(a),y+rc*Math.sin(a),base+z],[(v1-v0)/2,hu,hz],a,c,options);
  }
  // The same in the plane of an opening's arch: (u,w) in metres from the arch's middle at
  // height zc, the box turned by t in that plane (t = 0: its long side level).
  function inArch(at,u,w,zc,v0,v1,hu,hw,t,c,options=NEAR){
    const r=radius(zc+w),a=at+u/r,ca=Math.cos(a),sa=Math.sin(a),rc=r-(v0+v1)/2;
    const T=[-sa,ca,0],X=[T[0]*Math.cos(t),T[1]*Math.cos(t),Math.sin(t)],Z=[-T[0]*Math.sin(t),-T[1]*Math.sin(t),Math.cos(t)];
    cloud.box([x+rc*ca,y+rc*sa,base+zc+w],[hu,(v1-v0)/2,hw],{x:X,z:Z},c,options);
  }

  // ---- The plinth: two courses of ashlar, thirty stones each, under a sloping coping ----
  for(let course=0;course<2;course++)for(let k=0;k<30;k++){
    const a=TAU*(k+.5*course)/30,rc=2.96-.15;
    cloud.box([x+rc*Math.cos(a),y+rc*Math.sin(a),base+.2+.4*course],[.15,2.96*Math.tan(Math.PI/30)-.01,.19],a,shade(ashlar,rand(1.02,1.18)),NEAR);
  }
  ring(3.0,.8,2.84,.88,30,.07,coping,{tone:()=>rand(.95,1.05)});

  // ---- The shaft ----
  // Openings: the door to the land, four windows up the shaft; each a rectangle from its sill
  // with a round head of its half width.
  const openings=[
    {a:face,z:sill,w:doorW,h:doorH,door:true},
    {a:face+.08,z:7.45,w:.37,h:.94},{a:face-.14,z:12.45,w:.33,h:.91},
    {a:face+2.55,z:9.55,w:.34,h:1.08},{a:face-1.64,z:15.44,w:.33,h:.82}];
  // The bands: bare stone at the foot, cream, red, cream, red, cream to the cornice.
  const bands=[[0,1.25,bare],[1.25,4.25,cream],[4.25,7.5,red],[7.5,10.9,cream],[10.9,14.25,red],[14.25,18.5,cream]];
  const bandAt=z=>bands.find(b=>z<b[1])?.[2]??cream;
  const staves=32,thick=.34,turn=d=>Math.atan2(Math.sin(d),Math.cos(d));
  for(const [za,zb,c] of bands){
    // Below .74 m the shaft does not taper: the band at the foot is a cylinder up to there.
    const parts=za<.74?[[za,.74],[.74,zb]]:[[za,zb]];
    for(const [z0,z1] of parts){
      const r0=radius(z0),r1=radius(z1),dr=r1-r0,dz=z1-z0,len=Math.hypot(dr,dz),hw=r0*Math.tan(Math.PI/staves)*1.02;
      for(let i=0;i<staves;i++){
        const a=face+TAU*(i+.5)/staves,ca=Math.cos(a),sa=Math.sin(a);
        const S=[dr*ca/len,dr*sa/len,dz/len],N=[dz*ca/len,dz*sa/len,-dr/len],T=[-sa,ca,0];
        // The openings that cross this stave, as stretches along it.
        const holes=[];
        for(const o of openings){
          const top=o.z+o.h+o.w;
          if(top<=z0||o.z>=z1)continue;
          const r=radius(o.z+o.h/2),d=turn(o.a-a);
          if(Math.abs(d)>Math.PI/2)continue;
          const u0=r*Math.tan(d-o.w/r),u1=r*Math.tan(d+o.w/r);
          if(u1<=-hw||u0>=hw)continue;
          holes.push({a0:Math.max(-hw,u0),a1:Math.min(hw,u1),z0:o.z,z1:top});
        }
        holes.sort((p,q)=>p.a0-q.a0);
        const piece=(u0,u1,za,zb)=>{
          const zm=(za+zb)/2,rm=r0+dr*(zm-z0)/dz,um=(u0+u1)/2;
          cloud.box([x+rm*ca+T[0]*um-N[0]*thick/2,y+rm*sa+T[1]*um-N[1]*thick/2,base+zm-N[2]*thick/2],
            [(u1-u0)/2,thick/2,(zb-za)*len/dz/2],{x:T,z:S},c,STONE);
        };
        if(!holes.length){piece(-hw,hw,z0,z1);continue}
        let from=-hw;
        for(const o of holes){
          if(o.a0-from>.01)piece(from,o.a0,z0,z1);
          if(Math.max(z0,o.z0)-z0>.01)piece(o.a0,o.a1,z0,Math.max(z0,o.z0));
          if(z1-Math.min(z1,o.z1)>.01)piece(o.a0,o.a1,Math.min(z1,o.z1),z1);
          from=Math.max(from,o.a1);
        }
        if(hw-from>.01)piece(from,hw,z0,z1);
      }
    }
  }
  // Each opening: the wall closed over its round head in radial pieces whose soffit is the
  // curve, a pane or a door set back in it, stone at its sides and round its head, a sill.
  for(const o of openings){
    const top=o.z+o.h,R=o.w,c=bandAt(top+R*.7),n=Math.max(5,Math.round(Math.PI*R/.13)|1),reach=(Math.SQRT2-1)*R+.1;
    for(let k=0;k<n;k++){
      const t=-Math.PI/2+Math.PI*(k+.5)/n,s=Math.sin(t),q=Math.cos(t),rho=R+reach/2,u=s*rho;
      // Set back by what the round wall falls away from the plane of the arch there.
      const fall=u*u/(2*radius(top));
      inArch(o.a,u,q*rho,top,fall,thick,rho*Math.tan(Math.PI/n/2)+.012,reach/2,-t,c,{layer:8,material:STONE.material});
    }
    if(o.door)continue;
    // A dark pane behind iron bars, stone at the jambs, a ring of voussoirs and a sill.
    onWall(o.a,0,o.z+(o.h+R)/2,.16,.2,R+.02,(o.h+R)/2,rgb('27383d'),FAR);
    onWall(o.a,0,o.z+(o.h+R-.06)/2+.02,.04,.09,.025,(o.h+R-.06)/2,iron);
    onWall(o.a,0,o.z+o.h*.54,.04,.09,R,.025,iron);
    for(const e of [-1,1])for(let h=.06;h<o.h;h+=.19)onWall(o.a,e*(R+.046),o.z+h+.045,-.06,.05,.09,.09,shade(trim,rand(.87,1.10)));
    const stones=9;
    for(let k=0;k<stones;k++){
      const t=Math.PI*(k+.5)/stones,rho=R+.1;
      inArch(o.a,rho*Math.cos(t),rho*Math.sin(t),top,-.06,.05,rho*Math.PI/stones/2-.012,.1,t-Math.PI/2,shade(trim,rand(.81,1.09)));
    }
    onWall(o.a,0,o.z-.07,-.1,.1,R+.12,.05,shade(rgb('8d8270'),1.04));
  }

  // ---- The door ----
  // A surround of cut stone that follows the round of the wall: jambs in long and short work,
  // an arch of eleven wedge stones with its keystone; planks under the round head, strap
  // hinges, a ring; a plaque beside it. (Its lantern hangs from harbour-quay.js.)
  {
    const z=sill,stone=()=>shade(trim,rand(.94,1.12));
    for(const e of [-1,1])for(let k=0;k<9;k++){
      const w=k%2?.2:ringW,hh=doorH/9;
      onWall(face,e*(doorW+w/2),z+(k+.5)*hh,-.03,.06,w/2-.006,hh/2-.006,stone());
    }
    const wedges=11;
    for(let k=0;k<wedges;k++){
      const t=Math.PI*(k+.5)/wedges,key=k===(wedges-1)/2,c=key?shade(trim,1.18):stone();
      for(const [rho,hz] of key?[[doorW+.09,.085],[doorW+.27,.1]]:[[doorW+ringW*.25,ringW*.25],[doorW+ringW*.75,ringW*.25]])
        inArch(face,rho*Math.cos(t),rho*Math.sin(t),z+doorH,key?-.05:-.03,.06,rho*Math.PI/wedges/2-.006,hz-(hz<.09?.003:.006),t-Math.PI/2,c);
    }
    // The threshold, the dark of the doorway behind the planks, its reveals.
    onWall(face,0,z-.05,-.08,.06,doorW+.05,.062,shade(coping,1.02));
    onWall(face,0,z+(doorH+doorW)/2,.14,.18,doorW+.03,(doorH+doorW)/2,rgb('3b3936'),FAR);
    for(const e of [-1,1])onWall(face,e*(doorW-.025),z+doorH/2,-.005,.14,.025,doorH/2,shade(trim,.8));
    const green=rgb('3d5a4c'),planks=6,pw=2*doorW/planks;
    for(let k=0;k<planks;k++){
      const t=-doorW+(k+.5)*pw,h=doorH+Math.sqrt(Math.max(0,doorW**2-t*t))-.01;
      onWall(face,t,z+h/2,.1,.14,pw/2-.005,h/2,shade(green,rand(.86,1.08)),FAR);
      // Paint worn off at the foot.
      onWall(face,t,z+.14,.094,.1,pw/2-.012,.12,shade(rgb('6a7362'),rand(.85,1.05)));
    }
    for(const h of [.3,1.05,1.75]){
      onWall(face,-.08,z+h,.085,.1,doorW-.12,.028,shade(iron,1.25));
      for(let t=-doorW+.12;t<doorW-.25;t+=.19)onWall(face,t,z+h,.079,.085,.012,.012,shade(iron,2),CLOSE);
    }
    onWall(face,doorW-.16,z+.95,.084,.1,.05,.05,shade(iron,1.5),CLOSE);
    onWall(face,doorW-.16,z+.95,.078,.084,.028,.028,green,CLOSE);
    onWall(face,doorW-.16,z+1.16,.084,.1,.022,.05,shade(rgb('a8873f'),1.1),CLOSE);
    // The plaque: bronze, with lines of writing and four screws.
    const side=doorW+ringW+.42;
    onWall(face,side,z+1.42,-.024,.02,.2,.14,rgb('6b5a36'));
    for(let k=0;k<4;k++)onWall(face,side+(k===3?-.05:0),z+1.5-k*.055,-.03,-.024,k===3?.09:.15,.011,shade(rgb('c9b377'),rand(.9,1.05)),CLOSE);
    for(const [du,dv] of [[1,1],[1,-1],[-1,1],[-1,-1]])onWall(face,side+du*.18,z+1.42+dv*.12,-.03,-.024,.009,.009,shade(rgb('c9b377'),1.1),CLOSE);
  }
  // ---- Steps up to the door: a landing and four steps of three stones each, their front
  // edges worn pale, on blocks of ashlar whose ends are the cheeks ----
  {
    const ca=Math.cos(face),sa=Math.sin(face),rise=sill/5;
    const at=(r,t)=>[x+ca*r-sa*t,y+sa*r+ca*t];
    for(let k=0;k<5;k++){
      const r0=2.7+(k?.6+(k-1)*.32:0),r1=k?r0+.32:3.3,h=sill-k*rise,rm=(r0+r1)/2;
      cloud.box([...at(rm,0),base+(h-.06)/2-.05],[(r1-r0)/2,.95,(h-.06)/2+.05],face,shade(ashlar,rand(1,1.1)),FAR);
      const cutAt=[-.95,-.3+rand(-.1,.1),.33+rand(-.1,.1),.95];
      for(let j=0;j<3;j++){
        const t0=cutAt[j],t1=cutAt[j+1],tm=(t0+t1)/2,c=shade(coping,rand(.9,1.04));
        cloud.box([...at(rm+.01,tm),base+h-.03],[(r1-r0)/2+.01,(t1-t0)/2-.007,.03],face,c,FAR);
        cloud.box([...at(r1-.035,tm),base+h+.003],[.03,(t1-t0)/2-.03,.003],face,shade(c,rand(1.1,1.2)),CLOSE);
      }
    }
  }

  // ---- The cornice under the gallery and the twenty brackets that carry it ----
  ring(1.80,18.38,1.80,18.88,staves,.22,trim);
  for(let i=0;i<20;i++){
    const a=TAU*i/20;
    cloud.boxBeam(point(a,1.64,17.92),point(a,2.22,18.96),.1,.1,iron,NEAR);
    cloud.boxBeam(point(a,1.63,18.55),point(a,2.27,18.98),.085,.085,iron,NEAR);
  }
  // ---- The gallery: an iron floor with its rim, thirty stanchions and two rails ----
  ring(.12,19.1,2.37,19.1,staves,.12,iron);
  ring(2.40,18.97,2.40,19.13,staves,.08,iron);
  for(let i=0;i<30;i++){
    const a=i*TAU/30,b=(i+1)*TAU/30;
    cloud.boxUpright(...point(a,2.31,0).slice(0,2),base+19.09,base+20.03,a,.022,.022,iron,NEAR);
    cloud.boxBeam(point(a,2.31,19.49),point(b,2.31,19.49),.035,.035,iron,NEAR);
    cloud.boxBeam(point(a,2.31,20.02),point(b,2.31,20.02),.05,.05,iron,NEAR);
  }
  // ---- The lantern: ten mullions, a diagonal bar in each pane, four rails; the glass ----
  const panes=10,lr=1.53,glass=rgb('a1c6c5');
  for(let i=0;i<panes;i++){
    const a=i*TAU/panes,b=(i+1)*TAU/panes;
    cloud.boxUpright(...point(a,lr,0).slice(0,2),base+19.25,base+22.17,a,.04,.04,iron,FAR);
    cloud.boxBeam(point(a,lr,19.30),point(b,lr,22.13),.028,.028,iron,NEAR);
    for(const z of [19.25,19.42,20.71,22.12])cloud.boxBeam(point(a,lr,z),point(b,lr,z),.07,.07,iron,z===20.71?NEAR:FAR);
    // Glass is no box: soft panes, nearly clear.
    for(let j=0;j<5;j++)for(let k=0;k<8;k++){
      const t=(j+.5)/5,z=19.43+.335*k,P=point(a,lr,z),Q=point(b,lr,z);
      cloud.add(P[0]+t*(Q[0]-P[0]),P[1]+t*(Q[1]-P[1]),P[2],.026,.146,.26,glass,(a+b)*.5,.135);soft++;
    }
  }
  // ---- The lens on its pedestal: nine courses of prisms between pale rings ----
  // The prisms carry the light: when the lamps go on they glow as a lit lamp of a house does
  // (house-shader.js), so the lamp inside them need not shine through them.
  const lens=rgb('83aaa1'),brass=rgb('b49b64'),profile=f=>.30+.42*Math.sin(Math.PI*f)**.71,lit=roomCode({tone:1,lit:true,lamp:true,glow:true});
  for(const t of [0,Math.PI/4])cloud.boxUpright(x,y,base+19.1,base+19.81,t,.15,.15,iron,NEAR);
  for(let i=0;i<27;i+=3){
    const f0=i/27,f1=(i+3)/27;
    ring(profile(f0),19.78+1.86*f0,profile(f1),19.78+1.86*f1,12,.06,lens,{layer:12,material:lit});
  }
  for(let i=0;i<=27;i+=3){const f=i/27,r=profile(f)+.012;ring(r,19.78+1.86*f-.025,r,19.78+1.86*f+.025,12,.04,rgb('d8d3ad'),{layer:12})}
  for(const z of [19.76,21.68])ring(.43,z-.035,.43,z+.035,12,.06,brass,{layer:12});
  // The light: a glow in the lens, and the beacon with its beams.
  cloud.add(...point(0,0,20.67),.36,.36,.51,rgb('f6d69d'),0,.91);
  {const from=cloud.count;addBeacon(cloud,x,y,base+20.67);soft+=1+cloud.count-from}
  // ---- The roof: a rim, a cone in three courses, ten ribs, a ball and a spire ----
  ring(1.78,22.1,1.78,22.26,24,.14,iron);
  const cone=[[1.74,22.24],[1.16,22.58],[.58,22.9],[.08,23.2]];
  for(let k=0;k<3;k++)ring(cone[k][0],cone[k][1],cone[k+1][0],cone[k+1][1],[24,16,8][k],.1,shade(roof,.9+.1*Math.cos((k+.5)/3*5)),{phase:.5*(k%2)});
  for(let i=0;i<panes;i++){
    const a=i*TAU/panes,A=point(a,1.69,22.28),B=point(a,.10,23.22),out=[.02*Math.cos(a)*.51,.02*Math.sin(a)*.51,.02*.86];
    cloud.boxBeam(A.map((v,j)=>v+out[j]),B.map((v,j)=>v+out[j]),.04,.04,shade(roof,1.22),NEAR);
  }
  for(const t of [0,Math.PI/4])cloud.boxUpright(x,y,base+23.19,base+23.53,t,.12,.12,brass,NEAR);
  cloud.boxUpright(x,y,base+23.4,base+24.38,0,.02,.02,iron,NEAR);
  return soft;
}
