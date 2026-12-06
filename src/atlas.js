import {shoreline} from './regions.js';

export function setupAtlas(route,places,travel){
  const el=id=>document.getElementById(id);
  const pts=route.roads.flatMap(r=>r.points),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  const xmin=Math.min(...xs)-150,xmax=930,ymin=Math.min(...ys)-155,ymax=Math.max(...ys)+170;
  const scale=Math.min(186/(xmax-xmin),100/(ymax-ymin));
  const map=(x,y)=>[95+(x-(xmin+xmax)/2)*scale,52-(y-(ymin+ymax)/2)*scale];
  const xy=p=>map(...p).map(v=>v.toFixed(2)).join(' ');
  const path=p=>'M'+p.map(xy).join('L');
  const roads=route.roads.map(r=>path(r.points)+(r.closed?'Z':'')).join('');
  const coast=Array.from({length:95},(_,i)=>{const y=ymin-500+i*40;return [shoreline(y),y]});
  const sea=path([...coast,[4000,coast.at(-1)[1]],[4000,coast[0][1]]])+'Z';
  for(const type of ['map','atlas']){
    el(type+'-road').setAttribute('d',roads);el(type+'-sea').setAttribute('d',sea);
  }
  const ns='http://www.w3.org/2000/svg';
  places.forEach((place,i)=>{
    const [x,y]=map(place.x,place.y),g=document.createElementNS(ns,'g');
    const dot=document.createElementNS(ns,'circle');dot.setAttribute('cx',x);dot.setAttribute('cy',y);dot.setAttribute('r','2.1');dot.setAttribute('fill',place.color);
    g.append(dot);
    const label=document.createElementNS(ns,'text');
    label.setAttribute('x',x+(i===1?4:-4));label.setAttribute('y',y+(i===0?4:-2));
    label.setAttribute('text-anchor',i===1?'start':'end');label.textContent=place.name;
    g.append(label);el('atlas-places').append(g);
    const button=document.createElement('button');button.type='button';button.title='Fast travel to '+place.name;
    const swatch=document.createElement('i');swatch.style.backgroundColor=place.color;
    const name=document.createElement('strong');name.textContent=place.name;
    const type=document.createElement('small');type.textContent=place.type;
    button.append(swatch,name,type);button.onclick=()=>travel(place);el('destinations').append(button);
  });
  return map;
}
