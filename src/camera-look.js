// All angles are offsets from the live driving camera. Releasing the pointer
// returns to the current driving pose, even while the car turns or accelerates.
export function attachCameraLook(canvas){
  let pointer=null,yaw=0,pitch=0,returning=null;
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
    returning={yaw,pitch,start:performance.now()};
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

  function apply(eye,target,fromHood,now){
    advance(now);
    if(yaw===0&&pitch===0)return false;
    const dx=target[0]-eye[0],dy=target[1]-eye[1],dz=target[2]-eye[2];
    const horizontal=Math.hypot(dx,dy),length=Math.hypot(horizontal,dz);
    const heading=Math.atan2(dx,dy)+yaw,basePitch=Math.atan2(dz,horizontal);
    const tilt=clamp(basePitch+pitch,Math.min(basePitch,fromHood?-1.40:-1.33),Math.max(basePitch,fromHood?1.40:.22));
    const anchor=fromHood?eye:target,moving=fromHood?target:eye;
    const distance=fromHood?length:-length,span=Math.cos(tilt)*distance;
    moving[0]=anchor[0]+Math.sin(heading)*span;
    moving[1]=anchor[1]+Math.cos(heading)*span;
    moving[2]=anchor[2]+Math.sin(tilt)*distance;
    return true;
  }
  return {apply,reset};
}
