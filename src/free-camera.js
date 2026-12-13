// The free camera: a spectator's eye that flies through the world to inspect it, like the
// camera of a level editor. The vehicle stays parked where it is (main.js); the driving keys
// move the eye instead:
//   forward / back   along the view (W S, ↑ ↓), climbing or sinking with it
//   left / right     to the side, level (A D, ← →)
//   up / down        straight up and down (E or SPACE, Q)
//   boost            four times as fast (SHIFT)
// A drag with the mouse turns the view (yaw and pitch, nearly straight up and down), the
// wheel sets the speed between 2 and 400 m/s in steps of a fifth. The eye speeds up and
// slows down smoothly, stays inside the world (planeSpec's outer edges, where the plane is
// fetched back) and above the land and water by a small margin; it flies through buildings.
//
//   const free=makeFreeCamera({floor:worldFloor(route)});
//   free.enter(cam.eye,cam.forward);                 // from the camera pose shown last
//   free.step(dt,{forward,right,up,boost});          // each -1..1 (boost true/false)
//   free.turn(dx,dy);free.wheel(deltaY);             // pixels
//   const {eye,target}=free.view();free.leave();
//   attachFreeCamera(canvas,free);                   // drag and wheel, while it is active
import {planeSpec} from './plane-physics.js';
import {shoreline} from './regions.js';
import {waterDepth,waterLevel} from './boat-physics.js';

const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
export const freeSpec=Object.freeze({
  // Speeds (m/s): the least, the most, at the start; the factor of the boost; the time (s)
  // in which the eye takes up a new speed; one step of the wheel (100 pixels) is a factor.
  slowest:2,fastest:400,speed:60,boost:4,ease:.15,wheelStep:1.2,
  // Turning (rad per pixel of the drag) and the steepest view (rad, just short of straight
  // up or down, where the view has no direction on the map).
  turn:.004,pitch:1.53,
  // Height: least clearance over land and water (m), the highest the eye goes (m above the sea).
  clearance:1.5,top:2000,
  // The world: the plane's outer edges (plane-physics.js), west and east of the shore.
  west:planeSpec.west[1],east:planeSpec.east[1],south:planeSpec.south[1],north:planeSpec.north[1],
});

// The surface the eye must stay above: the land (with its craters and lava) or the water on it.
export function worldFloor(route){
  return (x,y)=>{
    const land=route.surface(x,y)+(route.impacts?.height(x,y)??0)+(route.lava?.map.active?route.lava.height(x,y):0);
    return waterDepth(route,x,y)>0?Math.max(land,waterLevel(route,x,y)):land;
  };
}

export function makeFreeCamera({floor=()=>0,spec=freeSpec}={}){
  const S=spec,eye=[0,0,0],velocity=[0,0,0];
  let active=false,yaw=0,pitch=0,speed=S.speed;
  // Keeps the eye inside the world and above the floor; what is cut off is lost from the speed.
  function bound(){
    const x=clamp(eye[0],S.west,shoreline(clamp(eye[1],S.south,S.north))+S.east),y=clamp(eye[1],S.south,S.north);
    if(x!==eye[0])velocity[0]=0;
    if(y!==eye[1])velocity[1]=0;
    eye[0]=x;eye[1]=y;
    const low=floor(x,y)+S.clearance,z=clamp(eye[2],low,Math.max(low,S.top));
    if(z!==eye[2]){velocity[2]=0;eye[2]=z}
  }
  const free={
    get active(){return active},
    get eye(){return eye},
    get yaw(){return yaw},
    get pitch(){return pitch},
    // The speed the wheel has set (m/s), and how fast the eye moves now.
    get speed(){return speed},
    get moving(){return Math.hypot(...velocity)},
    // Starts at a camera pose: the eye and the direction it looks in (world, any length).
    enter(at,forward){
      eye[0]=at[0];eye[1]=at[1];eye[2]=at[2];velocity.fill(0);
      const h=Math.hypot(forward[0],forward[1]);
      yaw=h>1e-9?Math.atan2(forward[0],forward[1]):yaw;
      pitch=clamp(Math.atan2(forward[2],h),-S.pitch,S.pitch);
      active=true;bound();
      return free;
    },
    leave(){active=false;velocity.fill(0);return free},
    // A drag of dx, dy pixels: right turns right, down looks down (as the driving camera's look).
    turn(dx,dy){
      yaw=Math.atan2(Math.sin(yaw+dx*S.turn),Math.cos(yaw+dx*S.turn));
      pitch=clamp(pitch-dy*S.turn,-S.pitch,S.pitch);
      return free;
    },
    // The wheel: away from the user (negative deltaY) faster, towards slower.
    wheel(deltaY){
      speed=clamp(speed*Math.pow(S.wheelStep,-deltaY/100),S.slowest,S.fastest);
      return free;
    },
    // input: forward, right, up (each -1..1) and boost. Moves the eye dt seconds on.
    step(dt,{forward=0,right=0,up=0,boost=false}={}){
      if(!active)return free;
      const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
      const want=[forward*sy*cp+right*cy,forward*cy*cp-right*sy,forward*sp+up];
      const length=Math.hypot(...want),pace=speed*(boost?S.boost:1)/Math.max(1,length);
      const k=1-Math.exp(-dt/S.ease);
      for(let i=0;i<3;i++){velocity[i]+=(want[i]*pace-velocity[i])*k;eye[i]+=velocity[i]*dt}
      bound();
      return free;
    },
    // The view: the eye and a point 20 m ahead of it.
    view(){
      const cp=Math.cos(pitch);
      return {eye:[...eye],target:[eye[0]+20*Math.sin(yaw)*cp,eye[1]+20*Math.cos(yaw)*cp,eye[2]+20*Math.sin(pitch)]};
    },
  };
  return free;
}

// The mouse for the free camera: a drag with the left button turns the view, the wheel sets
// the speed. Only while it is active; the driving camera's look (camera-look.js) is left alone.
export function attachFreeCamera(canvas,free){
  let drag=null;
  canvas.addEventListener('pointerdown',e=>{
    if(free.active&&e.isPrimary&&e.button===0)drag={id:e.pointerId,x:e.clientX,y:e.clientY};
  });
  window.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    if(!free.active||!(e.buttons&1)){drag=null;return}
    free.turn(e.clientX-drag.x,e.clientY-drag.y);
    drag.x=e.clientX;drag.y=e.clientY;
  },true);
  for(const name of ['pointerup','pointercancel'])window.addEventListener(name,e=>{if(drag?.id===e.pointerId)drag=null},true);
  canvas.addEventListener('wheel',e=>{
    if(!free.active)return;
    e.preventDefault();
    // (Lines or pages instead of pixels: about 33 pixels a line.)
    free.wheel(e.deltaY*(e.deltaMode===1?33:e.deltaMode===2?400:1));
  },{passive:false});
}
