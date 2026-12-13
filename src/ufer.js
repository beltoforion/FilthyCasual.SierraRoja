import {duration} from './ufer-simulation.js';
import {makeView} from './ufer-view.js';
const $=id=>document.getElementById(id);
const tones=['#357657','#c68439','#8a7669','#a59b42'];
const number=new Intl.NumberFormat('de-DE');
const fixed=new Intl.NumberFormat('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:'exceptZero'});
const pad=n=>String(n).padStart(2,'0');
const view=await makeView($('scene'),$('loading')).catch(error=>{
  $('loading').textContent='3D-Szene konnte nicht geladen werden. '+error.message;
  throw error;
});
const {plot}=view;
let frames=plot.simulate(),time=0,playing=false,rate=15,camera=0,last=0;
const counters=[...document.querySelectorAll('.counts b')];
counters.forEach((v,i)=>v.parentNode.style.setProperty('--tone',tones[i]));
$('sites').textContent=plot.plants.length+' Standorte';
function description(t){
  if($('refill').checked&&t>=570)return t<740?
    ['Das Wasser kehrt zurück','Der Pegel steigt. Auf wiedervernässten Flächen verlieren Trockenpflanzen ihren Standort.']:
    ['Erneute Besiedlung','Schilf und Seggen keimen am feuchten Ufer. Auf höher gelegenen Sandbänken bleibt es trocken.'];
  if(t<20)return ['Vor der Flut','Schilf, Seggen und Weiden säumen die flachen Ufer. Ihre Wurzeln erreichen feuchten Boden.'];
  if(t<75)return ['Die Flut trifft ein','Die Welle überspült die Ufer. Nur die Kronen der größeren Gehölze ragen noch aus dem Wasser.'];
  if(t<215)return ['Das Wasser fließt ab','Der Fluss zieht sich zurück. Teile des alten Flussbetts liegen jetzt frei.'];
  if(t<285)return ['Der Boden trocknet','Die Wurzeln vieler Uferpflanzen erreichen den Fluss nicht mehr. Gespeicherte Bodenfeuchte hält sie noch am Leben.'];
  if(t<440)return ['Die Uferpflanzen welken','Zuerst vertrocknen flach wurzelnde Pflanzen. Einige Weiden erreichen mit ihren tieferen Wurzeln noch Wasser.'];
  if(t<720)return ['Neuer Bewuchs','Auf den frei gewordenen Flächen keimen Goldgräser und trockenheitsverträgliche Sträucher.'];
  return ['Ein schmalerer Fluss','An den feuchten Stellen hält sich die Ufervegetation. Auf den trockenen Bänken breiten sich Gräser und Sträucher aus.'];
}
function chart(){
  const el=$('chart'),ctx=el.getContext('2d'),{width:w,height:h}=el;
  ctx.clearRect(0,0,w,h);
  const x=i=>i*w/(frames.length-1);
  const ceiling=new Float32Array(frames.length).fill(h);
  for(let k=0;k<4;k++){
    ctx.fillStyle=tones[k];ctx.beginPath();
    for(let i=0;i<frames.length;i++)ctx.lineTo(x(i),ceiling[i]);
    for(let i=frames.length-1;i>=0;i--){
      ceiling[i]-=frames[i].counts[k]/plot.plants.length*h;
      ctx.lineTo(x(i),ceiling[i]-.7);
    }
    ctx.fill();
  }
  ctx.fillStyle='#fffcf044';ctx.fillRect(time*w/duration,0,w,h);
  const marker=Math.max(3,Math.min(w-3,time*w/duration));
  ctx.fillStyle='#fffef4';ctx.fillRect(marker-4,0,8,h);
  ctx.fillStyle='#19392f';ctx.fillRect(marker-2,0,4,h);
}
let comparing=false;
function show(){
  const frame=plot.apply(frames,time),t=Math.floor(time);
  if(comparing)plot.apply(frames,0);
  view.draw(camera,comparing?0:time);
  $('before').disabled=!time;
  $('clock').textContent=pad(Math.floor(t/60))+':'+pad(t%60);
  $('position').value=t;$('stamp').textContent=$('clock').textContent;
  $('seek').value=t;$('seek').style.setProperty('--progress',time/duration*100+'%');
  $('seek').setAttribute('aria-valuetext',$('clock').textContent+' Minuten');
  $('level').textContent=fixed.format(frame.stage)+' m';
  $('area').textContent=number.format(frame.flooded)+' m²';
  [$('phase').textContent,$('description').textContent]=description(time);
  counters.forEach((v,i)=>v.textContent=frame.counts[i]);
  chart();
}
function animate(now){
  if(!playing)return;
  if(now-last>=50){
    time=Math.min(duration,time+Math.min(.2,(now-last)/1000)*rate);
    last=now;show();
    if(time>=duration){play(false);return}
  }
  requestAnimationFrame(animate);
}
function play(run){
  if(playing===run)return;
  playing=run;
  if(run){if(time>=duration)time=0;last=performance.now();requestAnimationFrame(animate)}
  $('run').textContent=$('play').querySelector('span').textContent=run?'Pause':time>=duration?'Nochmal':'Start';
  $('symbol').setAttribute('d',run?'M4 3H8V17H4ZM12 3H16V17H12Z':'M5 2L18 10L5 18Z');
}
function jump(t){play(false);time=t;$('run').textContent=$('play').querySelector('span').textContent='Start';show()}
$('run').onclick=$('play').onclick=()=>play(!playing);
$('reset').onclick=()=>{jump(0)};
$('position').oninput=$('seek').oninput=e=>jump(Number(e.target.value));
$('chart').onclick=e=>jump(duration*e.offsetX/e.target.clientWidth);
$('refill').onchange=e=>{frames=plot.simulate(e.target.checked);show()};
for(const b of document.querySelectorAll('[data-rate]'))b.onclick=()=>{
  rate=Number(b.dataset.rate);
  for(const item of b.parentNode.children)item.setAttribute('aria-pressed',String(item===b));
};
for(const b of document.querySelectorAll('[data-camera]'))b.onclick=()=>{
  camera=Number(b.dataset.camera);
  for(const item of b.parentNode.children)item.setAttribute('aria-pressed',String(item===b));
  show();
};
const before=$('before');
before.onpointerdown=e=>{
  before.setPointerCapture(e.pointerId);
  comparing=true;play(false);show();
};
before.onlostpointercapture=()=>{comparing=false;show()};
before.onkeydown=e=>{if(e.code==='Space'){comparing=true;play(false);show()}};
before.onkeyup=before.onblur=()=>{if(comparing){comparing=false;show()}};
$('enlarge').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.querySelector('.view').requestFullscreen();
window.addEventListener('resize',()=>requestAnimationFrame(show));
$('info').onclick=()=>{play(false);$('about').showModal()};
$('close').onclick=()=>$('about').close();
document.addEventListener('keydown',e=>{
  if(e.code==='Space'&&!$('about').open&&!e.repeat&&!e.target.matches('button,input')){e.preventDefault();play(!playing)}
});
$('loading').hidden=true;$('play').disabled=false;show();
