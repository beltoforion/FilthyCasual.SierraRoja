import {clamp,random,rgb,shade} from './cloud.js';
import {makeTrafficCar} from './traffic.js';
import {boreXY as xy,boreLength as length,boreX as tx,boreY as ty,
  terrace,northApron,southApron,tunnelHeading,wawonaMain,westPortal} from './yosemite-road.js';

// s runs down the bore towards the valley. u is positive on the turnout side.
const yaw=Math.atan2(ty,tx),wall=2.1,width=5.17,rise=3.85;
const sin=Math.sin,cos=Math.cos,pi=Math.PI;
const ease=t=>(t=clamp(t,0,1),t*t*(3-2*t));
function opening(v){
  if(v<wall)return [width,v,1,0];
  const a=(v-wall)/width;
  if(a<pi)return [width*cos(a),wall+rise*sin(a),cos(a),sin(a)];
  return [-width,2*wall+pi*width-v,-1,0];
}
function fracture(s,v){
  const seam=sin(.44*s+.65*v+.47*sin(.35*s))+.40*sin(1.09*v-.13*s);
  return [.14*sin(s*.98+v*.54)+.13*sin(v*1.65-s*.32)+.17*sin(v*.43+s*.81),
    Math.exp(-seam*seam/.014)];
}
function lampLight(s,spread){
  const d=(s+1.6)%8-4;
  return Math.exp(-d*d/spread);
}
function flare(s){return 1+.22*ease((s-length+13)/13)}

export function addYosemiteTunnel(land,route,height,detail){
  const rand=random(835178),angle=yaw;
  const stone=rgb('79766d'),granite=rgb('a5a197'),dark=rgb('242429'),curb=rgb('605c52');
  const base=(s,u=0)=>height(...xy(s,u));
  function put(s,u,z,sx,sy,sz,col,alpha=.99,layer=8,material=0,a=0){
    const [x,y]=xy(s,u);
    const gx=layer===7?(height(x+.25,y)-height(x-.25,y))*2:0;
    const gy=layer===7?(height(x,y+.25)-height(x,y-.25))*2:0;
    land.add(x,y,z,sx,sy,sz,col,angle+a,alpha,layer,gx,gy,material);
  }
  function obstacle(s,u,r){
    const [x,y]=xy(s,u),key=Math.floor(x/20)+','+Math.floor(y/20);
    if(!route.obstacles.has(key))route.obstacles.set(key,[]);
    route.obstacles.get(key).push({x,y,r});
  }
  const perimeter=2*wall+pi*width;
  function lining(s,v){
    const [u,h,nu,nz]=opening(v),[chip,seam]=fracture(s,v);
    const d=chip+.25*seam+.042*sin(2.4*s+3.1*v);
    return [u*flare(s)+nu*d,h+nz*d,nu,nz,seam];
  }
  // Fractures cut into the inner lining. Chips on the ridges and individual wet
  // mineral seams break up the surface even at arm's length from a wall.
  for(let i=0;i<=Math.ceil(length/.30);i++){
    const s=i*length/Math.ceil(length/.30),floor=base(s);
    const daylight=Math.exp(-Math.min(s,length-s)/5.7);
    for(let v=-.18;v<perimeter+.2;v+=.245){
      const ss=s+.055*sin(i+v*6)+rand(-.048,.048),vv=v+rand(-.047,.047);
      const [u,h,nu,nz,seam]=lining(ss,vv);
      const lamp=lampLight(s,5.1)*(.18+.82*(h/6)**2);
      const face=rand(.80,1.14)*(.86+.15*sin(v*.7-.83*s)-.44*seam);
      const c=[(.122+.202*daylight+.175*lamp)*face,(.089+.189*daylight+.092*lamp)*face,
        (.074+.176*daylight+.038*lamp)*face];
      put(ss,u,floor+h,.37,.31,.29,c,.993,8,0,rand(-.47,.47));
      if(rand(0,1)<.25){
        const r=rand(.052,.15),mica=(!seam&&rand(0,1)<.19)?1.59:.79;
        put(ss+.08,u-nu*.18,floor+h-nz*.18,r*1.72,r*.71,r,shade(c,mica),.94,8,0,rand(-.8,.8));
      }
    }
  }
  // The cut exposes diagonal joint planes. Fine granite flakes catch sky
  // light on the outward edge of each fracture, and the inset joint stays dark.
  for(let i=0;i<16500;i++){
    const s=i%2?rand(length-23,length):rand(0,22),v=rand(.04,perimeter-.04);
    const [u,h,nu,nz,seam]=lining(s,v),floor=base(s),distance=Math.min(length-s,s);
    const chip=rand(.052,.15),face=Math.max(0,cos(1.7*s-v)+.23*sin(v*1.65));
    const light=.40+.40*Math.exp(-distance/4.5)+.28*face+.23*lampLight(s,4);
    const baseColor=seam>.5?rgb('312d2c'):rand(0,1)<.25?rgb('74685a'):rgb('463a30');
    const inset=.18+rand(-.028,.04)+face*.06;
    put(s,u-nu*inset,floor+h-nz*inset,chip*1.79,chip*.80,chip*.75,shade(baseColor,light*rand(.66,1.14)),.94,8,0,rand(-.94,.94));
  }
  for(let joint=0;joint<240;joint++){
    const start=rand(0,length),v0=rand(-1,perimeter),span=rand(.6,3.8);
    const lean=rand(-1.9,1.1),split=rand(0,pi*2),mica=rand(0,1)<.22;
    for(let d=0;d<span;d+=.095){
      const v=v0+d,s=start+lean*d+.12*sin(2.2*d+split)+.052*sin(6.6*d);
      if(s<0||s>length||v<.05||v>perimeter)continue;
      const [u,h,nu,nz]=lining(s,v),depth=.23+.036*sin(1.7*d+split);
      const color=mica?rgb('806f5d'):rgb('221e1f');
      put(s,u-nu*depth,base(s)+h-nz*depth,.072,.062,.105,shade(color,.65+.32*ease(1-(length-s)/8)),.88,8);
    }
  }
  function crown(s,u){
    const shoulder=31+4*sin(s*.083)+3*sin(s*.037+u*.14);
    const spread=clamp(1-(Math.abs(u)/shoulder)**1.37,0,1);
    // Off-centre shoulders and intersecting joint faces support the opening.
    const dome=8.24+1.23*sin(.16*u+.071*s)+1.62*ease((u-3.1)/9);
    const ledges=.94*Math.abs(sin(.24*u+.062*s))+.53*Math.abs(cos(.31*u-.082*s));
    return spread*(dome+ledges)+.08;
  }
  // The cut crosses two inclined joint sets. Their intersections break each
  // face into planar blocks with a bright lip and a recessed, darker seam.
  function blockFace(u,h){
    const l=.47*u+.32*h+.09*sin(.94*h),r=.56*h-.17*u+.08*cos(.66*u);
    const i=Math.floor(l),j=Math.floor(r),f=l-i,g=r-j;
    const seam=Math.min(f,1-f,g,1-g);
    const hash=sin(i*66.91+j*37.42)*715.71;
    const block=hash-Math.floor(hash);
    return {step:(.24+.54*block)*ease(seam/.10)-.15,
      light:.81+.28*block-.35*(1-ease(seam/.068))+.10*(1-ease(f/.17))*ease(f/.035)};
  }
  function outside(s,u,h){
    const {light}=blockFace(u,h);
    return shade(granite,light*(.99+.07*sin(u*1.63+h*1.21))*rand(.92,1.075));
  }
  for(let s=.38;s<length;s+=.71)for(let u=-35;u<35;u+=.63){
    const h=crown(s,u);if(h<.24)continue;
    const ss=s+rand(-.15,.15),uu=u+rand(-.13,.13);
    put(ss,uu,base(ss,uu)+h,.66,.64,.41,outside(ss,uu,h),.99,8,32,rand(-.65,.65));
  }
  for(const end of [0,length]){
    const sign=end===0?-1:1;
    function face(u,h){
      const seams=.32*Math.abs(sin(.61*u+.84*h))+.24*Math.abs(sin(.32*u-.73*h));
      const cut=.33*sin(.54*u-.32*h)+.18*cos(.63*h+.47*u)+seams+blockFace(u,h).step;
      const wing=ease((Math.abs(u)-5.8)/10)*Math.max(0,1-h/13);
      return end+sign*(cut+wing*(4.7+1.63*cos(.29*u)));
    }
    const facePoint=(u,h)=>{const s=face(u,h);return [...xy(s,u),base(end,u)+h]};
    for(let u=-35;u<35;u+=.37)for(let h=.06;h<crown(end,u);h+=.34){
      const arch=clamp((h-wall)/rise,0,1),lip=.16*sin(u*1.63+h*.83)+.09*cos(h*1.84-u*.52);
      const limit=h<wall+rise?width*flare(end)*Math.sqrt(1-arch*arch)+lip:-1;
      if(Math.abs(u)<limit+.22)continue;
      const s=face(u,h),[x,y]=xy(s,u);
      if(Math.abs(u)>7&&route.nearest(x,y).d<5.55)continue;
      const daylight=limit===-1?ease((h-rise-wall)/.95):ease((Math.abs(u)-limit-.22)/.96);
      const c=shade(outside(s,u,h),.42+.59*daylight);
      put(s,u,base(end,u)+h,.37,.31,.26,c,.994,8,32,rand(-.3,.3));
      const U=facePoint(u+.18,h),V=facePoint(u,h+.165),A=facePoint(u,h);
      const shifted=A.map((v,k)=>v+(k===0?tx:k===1?ty:0)*sign*.19);
      const tangent=U.map((v,k)=>clamp((v-A[k])*2,-.48,.48)*sign);
      const vertical=V.map((v,k)=>clamp((v-A[k])*2,-.45,.45));
      detail.patch(shifted,tangent,vertical,c,1,48);
      if(rand(0,1)<.27){
        const inset=rand(.202,.28),chip=rand(.025,.069);
        const mica=rand(0,1)<.37?rgb('474b48'):rgb('cecabc');
        put(s+sign*inset,u+rand(-.1,.1),A[2]+rand(-.11,.11),chip*.72,chip*1.43,chip,
          shade(mica,.57+.40*daylight),.95,8,32,rand(-.8,.8));
      }
    }
  }
  // Groups of low manzanita and small dislodged stones follow the outside
  // of the approach. Keep their entire crowns outside the driving envelope.
  const leaves=['556746','68764f','77835a','394d39'].map(rgb),wood=rgb('79503d');
  for(let s=1.6;s<wawonaMain.length-1.5;s+=rand(1.7,3.8)){
    const p=wawonaMain.at(s),side=rand(0,1)<.5?-1:1,dist=rand(6.6,11.8)*side;
    const x=p.x+p.nx*dist,y=p.y+p.ny*dist;
    const station=(x-westPortal[0])*tx+(y-westPortal[1])*ty;
    if(station>=-1.2&&station<=length+1.3||route.nearest(x,y).d<6.45||route.yosemitePaved(x,y)>.01)continue;
    const z=height(x,y),size=rand(.54,1.38);
    for(let i=0;i<8;i++){
      const a=i*2.39+rand(-.34,.34),r=rand(.27,.78)*size;
      const tip=[x+r*cos(a),y+r*sin(a),z+size*rand(.52,1.05)];
      const fork=[x+.45*r*cos(a+.19),y+.45*r*sin(a+.19),z+.29*size];
      land.stroke([x,y,z-.025],fork,.055*size,wood);
      land.stroke(fork,tip,.032*size,wood);
      for(let j=0;j<7;j++){
        const w=rand(.11,.20)*size,phase=rand(0,pi*2),reach=w*rand(.4,1.9);
        land.add(tip[0]+reach*cos(phase),tip[1]+reach*sin(phase),tip[2]+rand(-w,w),
          w*1.31,w,w*.69,leaves[(i+j)%4],phase,.97);
      }
    }
    for(let k=0;k<8;k++){
      const px=x+rand(-1.35,1.35),py=y+rand(-1.2,1.2);
      if(route.nearest(px,py).d<5.55)continue;
      const r=rand(.048,.25),level=height(px,py);
      detail.clast(px,py,level-.12*r,r*1.25,r*.78,r*.67,rand(0,3.14),shade(granite,rand(.65,1.1)),48);
    }
  }
  // Lamps have metal frames, transverse glass panels and local warm spill.
  for(let s=2.4;s<length-1.0;s+=8){
    const z=base(s)+wall+rise+fracture(s,perimeter/2)[0]-.34;
    for(let x=-.53;x<=.54;x+=.11)for(let y=-.28;y<=.29;y+=.095){
      put(s+x,y,z,.11,.08,.105,dark);
      if(Math.abs(x)<.46&&Math.abs(y)<.23){
        const shadeBar=Math.abs(x-.02)<.075;
        put(s+x,y,z-.126,.095,.073,.018,shadeBar?rgb('805632'):rgb(s>length-15?'fff0c1':'ffd47b'));
      }
    }
  }
  // A short row of visible luminaires hangs below the crown at the mouth.
  for(let j=0;j<3;j++){
    const s=length-.9-j*1.25,z=base(s)+4.94+.026*j;
    for(const side of [-.24,.24])put(s,side,z+.38,.035,.038,.39,dark);
    for(let x=-.40;x<.43;x+=.08)for(let y=-.34;y<.36;y+=.075){
      put(s+x,y,z,.086,.074,.076,rgb('3d3830'));
      if(Math.abs(x)<.34&&Math.abs(y)<.27)
        put(s+x,y,z-.089,.076,.064,.023,Math.abs(y)<.039?rgb('a58352'):rgb(j===2?'ffc270':'fff1c6'));
    }
  }
  const asphalt=rgb('484a49'),silver=rgb('899da7'),yellow=rgb('bca96d');
  // Damp asphalt, wheel tracks and light streaks consist of independently
  // sized horizontal Gaussians. The rock shelter attenuates the daylight.
  for(let s=-1.2;s<length+6;s+=.44){
    const interior=ease((s+1.3)/2)*ease((length+6-s)/6),floor=base(s);
    const sun=Math.exp(-Math.max(0,Math.min(s,length-s))/6.0),lamp=lampLight(s,4.2);
    for(let u=-4.89;u<=4.9;u+=.43){
      const depth=.42+.55*sun+.12*lamp,track=(Math.abs(u)-1.0)/.34;
      const c=shade(asphalt,depth*rand(.88,1.07)*(1-.18*Math.exp(-track*track)));
      put(s,u,base(s,u)+.054,.48,.42,.015,c,.99*interior,7);
    }
    if(s%9<3.8)put(s,0,floor+.073,.34,.058,.012,shade(yellow,.44+.43*sun),.88*interior,7);
  }
  for(let i=0;i<2250;i++){
    const s=rand(.2,length+4),u=rand(-4.3,4.3),edge=Math.exp(-Math.min(s,Math.abs(length-s))/12);
    const pool=sin(s*.40+u*.82)+.72*sin(u*1.7-s*.16)+.56*cos(1.5*u+.082*s);
    if(pool<.35)continue;
    const lamp=lampLight(s,2.5)*Math.exp(-u*u/3);
    const glint=lamp>.25?rgb('bc935e'):silver;
    put(s,u,base(s,u)+.078,rand(.13,.70),rand(.035,.14),.008,shade(glint,.51+.42*edge),rand(.25,.68),7,0,rand(-.12,.12));
  }
  for(let s=.1;s<length+.3;s+=.42)for(const sign of [-1,1]){
    const u=sign*4.85;
    put(s,u,base(s,u)+.15,.46,.32,.16,shade(curb,rand(.62,.95)));
  }
  for(let s=.5;s<length+.2;s+=1.35)for(const side of [-1,1])obstacle(s,side*(width*flare(s)+.39),.52);
  // The turnout lies left of the exit and clear of the right-hand road bend.
  const paving=rgb('918d82');
  for(let s=length+.1;s<length+14;s+=.36)for(let u=-8;u<terrace.edge+.6;u+=.36){
    const north=northApron(s,u),south=southApron(...xy(s,u));
    const edge=Math.max(north,south);if(edge<-.32)continue;
    const wear=rand(.88,1.08)*(.91+.047*sin(s*.55-u*.21));
    put(s,u,base(s,u)+.075,.44,.41,.026,shade(paving,wear),.985*ease((edge+.42)/.55),7);
  }
  const paint=rgb('d9cfb3');
  for(let i=0;i<3;i++)for(let u=4.8;u<terrace.edge-1.0;u+=.23){
    const s=terrace.start+1.5+i*3.05;
    put(s,u,base(s,u)+.099,.048,.25,.012,paint,.89,7);
  }
  function parapet(s,u,ds,du,n){
    const a=Math.atan2(du,ds);
    for(let i=0;i<n;i++){
      const ss=s+ds*i*.64,uu=u+du*i*.64;
      for(let row=0;row<3;row++){
        const d=row===1?.26:0,x=ss+ds*d,y=uu+du*d;
        put(x,y,base(x,y)+.13+row*.239,.43,.33,.204,shade(stone,rand(.69,.98)),.995,8,0,a);
      }
      put(ss,uu,base(ss,uu)+.77,.45,.37,.13,shade(granite,rand(.81,1.06)),.99,8,0,a);
      if(i%2===0)obstacle(ss,uu,.49);
    }
  }
  parapet(terrace.start+.5,terrace.edge,1,0,Math.floor((terrace.end-terrace.start)/.64));
  parapet(terrace.end,terrace.edge-.6,0,-1,7);
  for(const [s,u,heading,col,kind] of [[terrace.start+3.0,terrace.edge-3.25,tunnelHeading-pi*.5+.10,'773b36','estate'],
    [terrace.start+6.05,terrace.edge-3.15,tunnelHeading-pi*.5-.065,'d2d7d0','jeep']]){
    const parked=makeTrafficCar(kind);
    const [x,y]=xy(s,u),z=height(x,y)+.087,cc=cos(heading),ss=sin(heading),paintwork=rgb(col);
    for(let i=0;i<parked.count;i++){
      const d=parked.data,k=i*15,c=d[k+14]===5?paintwork.map(v=>v*d[k+6]*1.25):[d[k+6],d[k+7],d[k+8]];
      land.add(x+cc*d[k]+ss*d[k+1],y-ss*d[k]+cc*d[k+1],z+d[k+2],d[k+3],d[k+4],d[k+5],c,
        d[k+9]-heading,d[k+10],8,cc*d[k+12]+ss*d[k+13],-ss*d[k+12]+cc*d[k+13]);
    }
    for(const dy of [-1.1,0,1.1])obstacle(s,u+dy,.82);
  }
}
