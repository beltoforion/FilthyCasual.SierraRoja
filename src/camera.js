import {planeLines} from './plane-form.js';

const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));

// Eye, look target and field of view for the chase (0), orbit (1) and hood (2) cameras.
export function cameraTarget({vehicle,mode,follow,radius,spawn,route}){
  // boat: the boat's share in the vehicle's shape (boat.js). Afloat the chase camera keeps
  // further back and higher and takes only part of the hull's pitching; the hood camera
  // is the helmsman's eye: on the wheel's side, 1.05 m above the sole, looking down a little,
  // so the wheel's rim and the top of the windscreen lie in the lower part of the picture.
  const v=vehicle,boat=v.boat??0;
  let eye,target,fov=.86;
  if(mode===1){
    const a=.87+v.angle,r=Math.cos(.26)*radius;
    eye=[v.x+Math.sin(a)*r,v.y-Math.cos(a)*r,.78+Math.sin(.26)*radius];
    target=[v.x,v.y,.83];
  }else if(mode===2){
    const s=Math.sin(v.angle),c=Math.cos(v.angle);
    const frame=spawn.framedView?clamp(1-Math.hypot(v.x-spawn.x,v.y-spawn.y)/10,0,1):0;
    const eyeHeight=1.43+.57*frame,lookHeight=1.09+frame*(2+19.12*Math.tan(6*Math.PI/180)-1.09);
    const ahead=.88-1.18*boat,left=.39*boat;
    eye=[v.x+s*ahead-c*left,v.y+c*ahead+s*left,eyeHeight+.17*boat];target=[v.x+s*20-c*left,v.y+c*20+s*left,lookHeight-2.90*boat];
    fov=1.04+(47*Math.PI/180-1.04)*frame+.11*boat;
  }else{
    const c=Math.cos(follow),s=Math.sin(follow),motion=Math.min(Math.abs(v.speed)/12,1);
    // While the car becomes the boat (or the boat the car) the camera rises and swings out
    // to the side, so the tail of the car does not hide the change that runs towards it.
    const change=Math.sin(Math.PI*boat);
    const side=2.95*(1-.82*motion)+2.6*change,back=5.65+motion*1.35+1.5*boat;
    eye=[v.x+c*side-s*back,v.y-s*side-c*back,2.0+motion*.84+.55*boat+.7*change];
    target=[v.x+s*1.25,v.y+c*1.25,1.10+motion*.08];
  }
  eye[2]+=v.z;
  target[2]+=v.z;
  if(mode!==1){
    const along=(x,y)=>(x-v.x)*Math.sin(v.angle)+(y-v.y)*Math.cos(v.angle);
    const pitch=Math.tan(v.pitch)*(1-.65*boat);
    eye[2]+=along(eye[0],eye[1])*pitch;
    target[2]+=along(target[0],target[1])*pitch;
  }
  // plane: the plane's share in the vehicle's shape (plane.js). The chase camera flies
  // behind and above the plane, further back the faster it goes, below its path in a climb
  // and banking a little with it; the hood camera is the pilot's eye and banks with the
  // plane; the orbit camera circles its centre of gravity from further out.
  const plane=v.planeShare??0;
  let roll=0;
  // The vehicle's middle, which a camera turned by hand circles (camera-look.js): the car's
  // body, the plane's centre of gravity.
  const pivot=[v.x,v.y,v.z+.83];
  if(plane>0){
    const k=plane*plane*(3-2*plane),f=v.frame,P=planeLines;
    const at=p=>[v.x+f[0]*p[0]+f[3]*p[1]+f[6]*p[2],v.y+f[1]*p[0]+f[4]*p[1]+f[7]*p[2],v.z+f[2]*p[0]+f[5]*p[1]+f[8]*p[2]];
    const centre=at(P.cg),bank=v.bank??0;
    let pe,pt,pf=.86,pr=0;
    if(mode===1){
      const a=.87+v.angle,r=Math.cos(.26)*radius*1.9;
      pe=[centre[0]+Math.sin(a)*r,centre[1]-Math.cos(a)*r,centre[2]+.2+Math.sin(.26)*radius*1.9];
      pt=centre;
    }else if(mode===2){
      // First person: from above the windscreen (planeLines.eye) along the nose, a little below it, so the cowling and the propeller's blur stay in the picture.
      const n=[0,1,2].map(i=>f[3+i]*P.forward[1]+f[6+i]*P.forward[2]-.02*(f[3+i]*P.up[1]+f[6+i]*P.up[2]));
      pe=at(P.eye);pt=pe.map((e,i)=>e+20*n[i]);pf=1.0;
      // The plane's own roll about its nose, so the horizon tilts in the windscreen.
      const h=Math.hypot(n[0],n[1])||1,rx=n[1]/h,ry=-n[0]/h;
      const ux=-ry*n[2],uy=rx*n[2],uz=rx*n[1]-ry*n[0];
      pr=Math.atan2(-(f[0]*ux+f[1]*uy+f[2]*uz),f[0]*rx+f[1]*ry);
    }else{
      const c=Math.cos(follow),s=Math.sin(follow),motion=Math.min((v.airspeed??0)/55,1);
      const climb=v.airborne?Math.atan2(v.vz??0,Math.max(10,v.groundSpeed??0)):0;
      // The eye looks over the plane at what lies ahead: the plane sits in the lower third of
      // the picture with its whole tail in the frame, the horizon in the upper third.
      const back=13+4*motion,high=4.0+1.2*motion-Math.sin(climb)*back*.5;
      pe=[centre[0]-s*back,centre[1]-c*back,centre[2]+high];
      // (Standing and slow the eye looks further down: the tail stays clear of the lower edge.)
      pt=[centre[0]+s*30,centre[1]+c*30,centre[2]-4.7+1.6*motion+Math.sin(climb)*17];
      pr=.32*bank;
      // While the car becomes the plane (or the plane the car) the eye swings out to the side
      // and up a little, so it looks at the seam from the quarter and not into the cut.
      const change=Math.sin(Math.PI*plane);
      pe[0]+=c*6.5*change;pe[1]-=s*6.5*change;pe[2]+=.8*change;
    }
    for(let i=0;i<3;i++){eye[i]+=(pe[i]-eye[i])*k;target[i]+=(pt[i]-target[i])*k;pivot[i]+=(centre[i]-pivot[i])*k}
    fov+=(pf-fov)*k;roll=pr*k;
  }
  eye[2]=Math.max(eye[2],route.surface(eye[0],eye[1])+.25);
  // Never under the water the boat floats on.
  if(boat>0&&mode!==2)eye[2]=Math.max(eye[2],v.z+.95);
  return {eye,target,fov,roll,pivot};
}

// roll: the camera banked about its line of sight (rad, to the right), for the plane.
export function cameraFrame(eye,target,fov,portrait,roll=0){
  if(portrait)fov+=.28;
  const dir=target.map((n,i)=>n-eye[i]),len=Math.hypot(...dir),forward=dir.map(n=>n/len);
  const horiz=Math.hypot(forward[0],forward[1]);
  const right=[forward[1]/horiz,-forward[0]/horiz,0];
  const up=[-forward[0]*forward[2]/horiz,-forward[1]*forward[2]/horiz,horiz];
  if(roll){
    const c=Math.cos(roll),s=Math.sin(roll);
    for(let i=0;i<3;i++){const r=right[i],u=up[i];right[i]=r*c-u*s;up[i]=u*c+r*s}
  }
  return {eye,forward,right,up,fov};
}
