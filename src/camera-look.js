// All angles are offsets from the live driving camera. Releasing the pointer
// returns to the current driving pose, even while the car turns or accelerates;
// the orbit camera (hold) keeps the angle it was turned to, relative to the car. Turned by
// hand, a camera circles the vehicle's middle, so the vehicle stays where it is in the picture.
export function attachCameraLook(canvas){
  let pointer=null,yaw=0,pitch=0,returning=null,holding=false;
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const duration=680;
  canvas.style.cursor='grab';

  function advance(now){
    if(!returning)return;
    const t=clamp((now-returning.start)/duration,0,1);
    const remaining=1-t*t*(3-2*t);
    yaw=returning.yaw*remaining;pitch=returning.pitch*remaining;
    if(t===1){yaw=0;pitch=0;returning=null}
  }
  function dropPointer(){
    if(!pointer)return;
    const id=pointer.id;
    pointer=null;canvas.style.cursor='grab';
    if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
  }
  function release(e){
    if(pointer?.id!==e.pointerId)return;
    dropPointer();
    if(!holding)returning={yaw,pitch,start:performance.now()};
  }
  function reset(){
    dropPointer();returning=null;yaw=0;pitch=0;
  }
  canvas.addEventListener('pointerdown',e=>{
    if(pointer||!e.isPrimary||e.button!==0)return;
    e.preventDefault();canvas.focus({preventScroll:true});
    advance(performance.now());returning=null;
    pointer={id:e.pointerId,type:e.pointerType,x:e.clientX,y:e.clientY};
    canvas.style.cursor='grabbing';
    try{canvas.setPointerCapture(e.pointerId)}catch(error){
      if(error.name!=='NotFoundError'&&error.name!=='InvalidStateError')throw error;
    }
  });
  window.addEventListener('pointermove',e=>{
    if(pointer?.id!==e.pointerId)return;
    if(!(e.buttons&1)){release(e);return}
    yaw+=(e.clientX-pointer.x)*.008;
    yaw=Math.atan2(Math.sin(yaw),Math.cos(yaw));
    pitch=clamp(pitch-(e.clientY-pointer.y)*.006,-1.55,1.55);
    pointer.x=e.clientX;pointer.y=e.clientY;
  },true);
  canvas.addEventListener('lostpointercapture',release);
  for(const name of ['pointerup','pointercancel'])window.addEventListener(name,release,true);
  window.addEventListener('mouseup',e=>{
    if(e.button===0&&pointer?.type==='mouse')release({pointerId:pointer.id});
  },true);
  window.addEventListener('blur',reset);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)reset()});

  // Turns the camera by hand. From the hood the eye stays and the view turns about it. Every
  // other camera turns as a whole about the vehicle's middle (pivot): eye and point of view
  // together, so the vehicle keeps its place in the picture whichever way the camera looks.
  function apply(eye,target,fromHood,now,hold=false,pivot=target){
    holding=hold;
    advance(now);
    if(yaw===0&&pitch===0)return false;
    if(fromHood){
      const dx=target[0]-eye[0],dy=target[1]-eye[1],dz=target[2]-eye[2];
      const horizontal=Math.hypot(dx,dy),length=Math.hypot(horizontal,dz);
      const heading=Math.atan2(dx,dy)+yaw,basePitch=Math.atan2(dz,horizontal);
      const tilt=clamp(basePitch+pitch,Math.min(basePitch,-1.40),Math.max(basePitch,1.40));
      const span=Math.cos(tilt)*length;
      target[0]=eye[0]+Math.sin(heading)*span;
      target[1]=eye[1]+Math.cos(heading)*span;
      target[2]=eye[2]+Math.sin(tilt)*length;
      return true;
    }
    // The rig in the vertical plane through pivot and eye: along (away from the pivot), side, up.
    const ox=eye[0]-pivot[0],oy=eye[1]-pivot[1],oz=eye[2]-pivot[2],reach=Math.hypot(ox,oy)||1e-6;
    const ax=ox/reach,ay=oy/reach,local=p=>{const x=p[0]-pivot[0],y=p[1]-pivot[1];return [x*ax+y*ay,x*ay-y*ax,p[2]-pivot[2]]};
    const e=local(eye),t=local(target);
    // The eye's height angle over the pivot: dragging up lowers it, at most a little below the
    // vehicle's middle and up to nearly overhead.
    const rise=Math.atan2(e[2],e[0]),tilt=clamp(rise-pitch,Math.min(rise,-.22),Math.max(rise,1.33))-rise;
    const c=Math.cos(tilt),s=Math.sin(tilt),heading=Math.atan2(ax,ay)+yaw,hx=Math.sin(heading),hy=Math.cos(heading);
    for(const [p,q] of [[eye,e],[target,t]]){
      const along=q[0]*c-q[2]*s,up=q[0]*s+q[2]*c;
      p[0]=pivot[0]+hx*along+hy*q[1];
      p[1]=pivot[1]+hy*along-hx*q[1];
      p[2]=pivot[2]+up;
    }
    return true;
  }
  return {apply,reset};
}
