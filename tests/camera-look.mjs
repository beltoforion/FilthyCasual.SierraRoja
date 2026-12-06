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
console.log('Mausblick, Halten, Rücklauf mit bewegtem Fahrzeug, Neuansetzen, Capture-Verlust und Fensterwechsel geprüft.');
