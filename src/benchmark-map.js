// Display the measured part of the world using the atlas projection and roads.
// Only the circuit has samples. Colour limits follow the selected lap and metric.
const el=id=>document.getElementById(id);
const range=s=>s.from+'–'+Math.round(s.to)+' m';
const seconds=ms=>(ms/1000).toFixed(1)+' s';
const fps=s=>s.fps.toFixed(1)+' FPS';
const ms=value=>value.toFixed(1)+' ms';

export function showLapMap(run,route,map,settings){
  const dialog=el('benchmark-map'),svg=el('lap-map'),line=el('lap-route'),pin=el('lap-pin');
  const list=el('lap-list'),sort=el('lap-sort'),details=el('lap-details');
  el('lap-info').textContent='v'+run.version+' · '+fps(run)+' avg · '+new Date(run.date).toLocaleString()+' · '+settings;
  el('lap-close').onclick=()=>dialog.close();
  const paths=new Map(),buttons=new Map(),xs=[],ys=[];
  line.replaceChildren();
  for(const section of run.sections){
    const path=document.createElementNS(svg.namespaceURI,'path'),points=[];
    for(let i=0;i<=12;i++){
      const p=route.at(section.from+(section.to-section.from)*i/12),[x,y]=map(p.x,p.y);
      xs.push(x);ys.push(y);points.push(x.toFixed(2)+' '+y.toFixed(2));
    }
    path.setAttribute('d','M'+points.join('L'));
    path.onclick=()=>select(section,true);
    line.append(path);paths.set(section,path);
  }
  const left=Math.min(...xs)-4,top=Math.min(...ys)-4;
  svg.setAttribute('viewBox',[left,top,Math.max(...xs)+4-left,Math.max(...ys)+4-top].join(' '));
  function select(s,reveal){
    for(const [section,path] of paths){
      path.classList.toggle('selected',section===s);
      buttons.get(section).setAttribute('aria-pressed',String(section===s));
    }
    const [x,y]=map(s.x,s.y);
    pin.setAttribute('cx',x);pin.setAttribute('cy',y);
    const heading=document.createElement('strong');
    heading.textContent=s.zone+' · '+range(s);
    details.replaceChildren(heading,seconds(s.startMs)+'–'+seconds(s.startMs+s.duration)+' · '+s.frames+' frames\n'
      +fps(s)+' avg · '+ms(s.p95)+' P95\n'
      +'Longest frame #'+s.worstFrame+' · '+ms(s.longest)+'\nPin · X '+s.x+' / Y '+s.y+' m');
    if(reveal)buttons.get(s).scrollIntoView({block:'nearest'});
  }
  function rank(){
    const key=sort.value,metric=key==='from'?'fps':key;
    const value=s=>metric==='fps'?s.fps:-s[metric];
    const label=s=>metric==='fps'?fps(s):ms(s[metric]);
    const ordered=run.sections.slice().sort((a,b)=>value(a)-value(b));
    const slow=ordered[0],fast=ordered.at(-1),span=value(fast)-value(slow);
    el('lap-slow').textContent=label(slow);
    el('lap-fast').textContent=label(fast);
    if(key==='from')ordered.sort((a,b)=>a.from-b.from);
    list.replaceChildren();
    for(const s of ordered){
      const t=span?(value(s)-value(slow))/span:.5;
      const color='hsl('+Math.round(6+156*t)+' 82% 64%)';
      paths.get(s).setAttribute('stroke',color);
      const button=document.createElement('button'),name=document.createElement('span');
      const distance=document.createElement('small'),stat=document.createElement('strong');
      name.textContent=s.zone;distance.textContent=range(s);stat.textContent=label(s);
      button.style.setProperty('--section-color',color);
      button.append(name,distance,stat);button.onclick=()=>select(s,false);
      buttons.set(s,button);list.append(button);
    }
    list.scrollTop=0;select(ordered[0],false);
  }
  sort.value='fps';sort.onchange=rank;rank();
  el('benchmark-history').open=false;
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
}
