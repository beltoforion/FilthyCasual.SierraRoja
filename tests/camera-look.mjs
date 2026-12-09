import assert from 'node:assert/strict';
import {attachCameraLook} from '../src/camera-look.js';

let time=0;
Object.defineProperty(globalThis,'performance',{value:{now:()=>time}});
globalThis.window=new EventTarget();
globalThis.document=new EventTarget();
const canvas=new EventTarget();
canvas.style={};canvas.focus=()=>{};
let captured=null;
canvas.setPointerCapture=id=>{captured=id};
canvas.hasPointerCapture=id=>captured===id;
canvas.releasePointerCapture=()=>{captured=null};
const look=attachCameraLook(canvas),origin=[0,-6,2],pivot=[0,0,1];
function pointer(target,type,x=0,y=0){
  if(type==='pointermove')target=window;
  target.dispatchEvent(Object.assign(new Event(type),{pointerId:4,pointerType:'mouse',isPrimary:true,button:0,buttons:1,clientX:x,clientY:y}));
}
function pose(t,eye=origin,hood=false){
  const actualEye=[...eye],target=[...pivot];
  const changed=look.apply(actualEye,target,hood,t);
  return {actualEye,target,changed};
}
pointer(canvas,'pointerdown');pointer(canvas,'pointermove',195,-40);
const held=pose(0);
assert.deepEqual(held,pose(5000));
assert.deepEqual(held.target,pivot);
assert.deepEqual(pose(100,origin,true).actualEye,origin);
time=5000;pointer(window,'pointerup');
assert.deepEqual(held,pose(5000));
const halfway=pose(5340),angle=p=>Math.atan2(-p.actualEye[0],-p.actualEye[1]);
assert.ok(Math.abs(angle(held)*.5-angle(halfway))<1e-8);
const movingEye=[3,-7,4];
assert.deepEqual(pose(5680,movingEye),{actualEye:movingEye,target:pivot,changed:false});
time=6000;pointer(canvas,'pointerdown');pointer(canvas,'pointermove',-153,11);pointer(window,'pointercancel');
time=6239;const interrupted=pose(time);pointer(canvas,'pointerdown');
assert.deepEqual(pose(6540),interrupted);
canvas.releasePointerCapture();pointer(canvas,'lostpointercapture');
time=6940;assert.equal(pose(time).changed,false);
pointer(canvas,'pointerdown');pointer(canvas,'pointermove',90,-18);
window.dispatchEvent(new Event('blur'));assert.deepEqual(pose(time).actualEye,origin);
canvas.setPointerCapture=()=>{throw new DOMException('Unavailable','NotFoundError')};
pointer(canvas,'pointerdown');pointer(window,'pointermove',100,0);
assert.ok(pose(time).changed,'Umschauen funktioniert auch ohne Pointer Capture');
pointer(window,'pointerup');time+=681;assert.equal(pose(time).changed,false);
// The orbit camera keeps the angle it was turned to: after release it stays there, relative to the car.
const orbit=(t,eye=origin)=>{const e=[...eye],g=[...pivot];look.apply(e,g,false,t,true);return e};
canvas.setPointerCapture=id=>{captured=id};
pointer(canvas,'pointerdown');pointer(window,'pointermove',120,-20);
const turned=orbit(time);pointer(window,'pointerup');time+=2000;
assert.deepEqual(orbit(time),turned,'die Rundumkamera bleibt nach dem Loslassen stehen');
assert.ok(Math.hypot(turned[0]-origin[0],turned[1]-origin[1])>1,'die Rundumkamera ist gedreht');
const turnedCar=orbit(time,[6,0,2]);
const bearing=e=>Math.atan2(e[0]-pivot[0],e[1]-pivot[1]),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
assert.ok(Math.abs(wrap(bearing(turnedCar)-bearing([6,0,2])-(bearing(turned)-bearing(origin))))<1e-6,'die Drehung bleibt relativ zum Fahrzeug');
look.reset();assert.deepEqual(orbit(time),origin,'beim Kamerawechsel zurückgesetzt');
// A chase camera looking past the vehicle (the plane's: 30 m ahead of it) turns about the
// vehicle's middle, eye and point of view together: the vehicle keeps its place in the picture.
{
  const middle=[0,0,50],eye0=[0,-17,54],aim0=[0,30,45.3];
  const inView=(e,g)=>{const f=g.map((v,i)=>v-e[i]),m=middle.map((v,i)=>v-e[i]),lf=Math.hypot(...f),lm=Math.hypot(...m);
    return [Math.acos(Math.min(1,f.reduce((s,v,i)=>s+v*m[i],0)/lf/lm)),lm]};
  const [angle0,range0]=inView(eye0,aim0);
  pointer(canvas,'pointerdown');
  for(const [dx,dy] of [[200,0],[150,-60],[-300,90],[90,140]]){
    pointer(window,'pointermove',dx,dy);
    const e=[...eye0],g=[...aim0];look.apply(e,g,false,time,false,middle);
    const [angle,range]=inView(e,g);
    assert.ok(Math.abs(angle-angle0)<1e-9&&Math.abs(range-range0)<1e-9,'beim Umschauen bleibt das Fahrzeug an seinem Platz im Bild');
  }
  pointer(window,'pointerup');look.reset();
}
console.log('Mausblick, Halten, Rücklauf mit bewegtem Fahrzeug, Neuansetzen, Capture-Verlust, Fensterwechsel, stehende Rundumkamera und Drehung um die Fahrzeugmitte geprüft.');
