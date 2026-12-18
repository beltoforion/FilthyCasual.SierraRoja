import {fractures,tindars,runPath} from './rift.js';
import {floodOverlay} from './flood-map.js';
import {zoneRaster,zoneShapeSteps,zoneText} from './zones.js';
import {drawWaterMap,waterFrame,liveWaterMap} from './water-map.js';

const ns='http://www.w3.org/2000/svg';
const svg=(tag,attributes={})=>{
  const node=document.createElementNS(ns,tag);
  for(const [k,v] of Object.entries(attributes))node.setAttribute(k,v);
  return node;
};

// The point of any road closest to (x,y), with the heading along the road.
export function nearestRoadPoint(route,x,y){
  let best=Infinity,spot=null;
  for(const road of route.roads){
    const pts=road.points;
    for(let i=0;i+1<pts.length;i++){
      const [ax,ay]=pts[i],[bx,by]=pts[i+1],dx=bx-ax,dy=by-ay,len2=dx*dx+dy*dy||1;
      const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/len2));
      const px=ax+t*dx,py=ay+t*dy,d=(x-px)**2+(y-py)**2;
      if(d<best){best=d;spot={x:px,y:py,angle:Math.atan2(dx,dy)}}
    }
  }
  return {...spot,name:'Fast travel'};
}

// The world rectangle of both maps: scale [view units per metre] and the world point in
// the middle of the 190 × 104 view box.
export function atlasFrame(route){
  // The view frames the built network; the side roads and tracks lie inside it.
  const pts=route.roads.filter(r=>!r.lane).flatMap(r=>r.points),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  const xmin=Math.min(...xs)-150,xmax=930,ymin=Math.min(...ys)-155,ymax=Math.max(...ys)+170;
  const fit=south=>Math.min(186/(xmax-xmin),100/(ymax-south));
  const network=fit(ymin),west=(xmin+xmax)/2-95/network,north=(ymin+ymax)/2+52/network;
  // The Ría del Bermejo and its bridge lie south of the network (water-map.js): the frame
  // keeps its northern and western edge and grows to the south and, over the sea, to the east.
  const scale=fit(Math.min(ymin,waterFrame.south));
  return {scale,cx:west+95/scale,cy:north-52/scale};
}

// North is up. The white silhouette follows the nose, the orange pointer
// follows motion over the ground (including drift, reverse and currents).
const symbols={
  car:'M-1.6 3.2 H1.6 L2.1 2 V-1.7 L1.35-3 H-1.35 L-2.1-1.7 V2 Z M-1.45-1.8 H1.45 L1.1-.55 H-1.1 Z',
  boat:'M0-3.85 Q2.65-1.8 2.15 2.95 H-2.15 Q-2.65-1.8 0-3.85 Z M-1.3-.6 H1.3 V1.1 H-1.3 Z',
  plane:'M0-4 L.65-3 .8-1 3.75.6 3.75 1.4 .65.65 .45 2.45 1.45 3.35 1.45 3.7 0 3.32 -1.45 3.7 -1.45 3.35 -.45 2.45 -.65.65 -3.75 1.4 -3.75.6 -.8-1 -.65-3 Z'
};
export function playerMarker([x,y],vehicle,size=1){
  const inset=10*size;
  const px=Math.max(inset,Math.min(190-inset,x)),py=Math.max(inset,Math.min(104-inset,y));
  const {vx,vy,angle}=vehicle;
  return {x:px,y:py,edge:px!==x||py!==y,kind:vehicle.flying?'plane':vehicle.afloat?'boat':'car',
    heading:angle,course:Math.hypot(vx,vy)>.15?Math.atan2(vx,vy):angle};
}
function makeMarker(group,size){
  const ring=svg('circle',{r:5,fill:'#16232c',stroke:'#ff924e','stroke-width':.85});
  const icon=svg('path',{fill:'#fff8e4',stroke:'none','fill-rule':'evenodd'});
  const pointer=svg('path',{d:'M0-9.6 3.9-5.3 0-6.1 -3.9-5.3 Z',fill:'#ff8441',stroke:'#221912','stroke-width':.65,'stroke-linejoin':'round'});
  group.setAttribute('pointer-events','none');
  group.append(ring,icon,pointer);
  let kind;
  return (point,vehicle)=>{
    const m=playerMarker(point,vehicle,size);
    group.setAttribute('transform',`translate(${m.x} ${m.y}) scale(${size})`);
    ring.setAttribute('stroke-dasharray',m.edge?'2 1':'none');
    if(kind!==m.kind){kind=m.kind;icon.setAttribute('d',symbols[kind])}
    icon.setAttribute('transform',`rotate(${m.heading*180/Math.PI})`);
    pointer.setAttribute('transform',`rotate(${m.course*180/Math.PI})`);
  };
}

export function setupAtlas(route,places,travel){
  const el=id=>document.getElementById(id);
  const {scale,cx,cy}=atlasFrame(route);
  const map=(x,y)=>[95+(x-cx)*scale,52-(y-cy)*scale];
  // The world rectangle behind the whole 190 × 104 view box.
  const xy=p=>map(...p).map(v=>v.toFixed(2)).join(' ');
  const path=p=>'M'+p.map(xy).join('L');
  const small=makeMarker(el('map-player'),1),large=makeMarker(el('atlas-player'),.39);
  const flood=floodOverlay(map,svg),banks=liveWaterMap(map,svg,route.ground);
  const marks=['map','atlas'].map((type,i)=>{
    const line=svg('path',{fill:'none',stroke:'#ff6126','stroke-width':i?.92:1.55,
      'stroke-linecap':'round','pointer-events':'none','data-active-fissure':''});
    el(type+'-player').before(line);
    return line;
  });
  // Keep the full potential system separate from the live orange segment.
  const toggle=el('atlas-faults'),faults=svg('g',{'pointer-events':'none',display:'none'});
  marks[1].before(faults);
  for(const [traces,stroke,width] of [[tindars,'#79ff50',.48],[fractures,'#ffec46',.23]]){
    const d=traces.map(t=>path(t.points)).join('');
    faults.append(svg('path',{d,fill:'none',stroke:'#211918','stroke-width':width+.17}),
      svg('path',{d,fill:'none',stroke,'stroke-width':width}));
  }
  toggle.onclick=()=>{
    const show=toggle.getAttribute('aria-pressed')!=='true';
    toggle.setAttribute('aria-pressed',String(show));
    faults.setAttribute('display',show?'inline':'none');
  };
  let marked=null;
  map.updatePlayer=vehicle=>{
    const point=map(vehicle.x,vehicle.y);
    small(point,vehicle);large(point,vehicle);
    banks(route.hydrology?.banks);
    flood(route.tsunami);
    const runs=route.lava?.activeRuns;
    if(runs!==marked){
      marked=runs;
      const d=runs?.map(run=>path(runPath(run))).join('')??'';
      for(const line of marks)line.setAttribute('d',d);
    }
  };
  map.scale=scale;
  map.view={x0:cx-95/scale,x1:cx+95/scale,y0:cy-52/scale,y1:cy+52/scale};
  const roads=route.roads.filter(r=>!r.lane).map(r=>path(r.points)+(r.closed?'Z':'')).join('');
  for(const type of ['map','atlas']){
    el(type+'-road').setAttribute('d',roads);
    // Side roads and gravel roads as thinner lines, field and forest tracks dashed.
    const k=type==='map'?2.4:1,road=el(type+'-road');
    // The road over the Puente de la Ría ('main') is as heavy as the main roads.
    for(const [kinds,width,dash] of [[['main'],.45,''],[['paved','gravel'],.3,''],[['track'],.24,'1.1 .7']]){
      const d=route.roads.filter(r=>kinds.includes(r.lane?.kind)).map(r=>path(r.points)).join('');
      road.after(svg('path',{d,fill:'none',stroke:type==='map'?'#d9d4c3':'#e6d9bb','stroke-width':width*k,'stroke-linejoin':'round',
        'stroke-dasharray':dash.split(' ').filter(Boolean).map(v=>v*k).join(' ')||'none','data-lanes':kinds.join(' ')}));
    }
  }
  map.labels=[];
  // Rivers, lakes, bridges and fords, with their names (water-map.js).
  drawWaterMap(map,new Set(places.map(p=>p.name)));
  places.forEach((place,i)=>{
    const [x,y]=map(place.x,place.y),g=svg('g');
    g.append(svg('circle',{cx:x,cy:y,r:'2.1',fill:place.color}));
    const lx=x+(i===1?4:-4),ly=y+(i===0?4:-2),anchor=i===1?'start':'end';
    const label=svg('text',{x:lx,y:ly,'text-anchor':anchor});label.textContent=place.name;
    // Room the label takes, for the zone names placed around it (3.2-unit monospace).
    const w=place.name.length*1.95;
    map.labels.push([anchor==='start'?lx:lx-w,ly-2.6,anchor==='start'?lx+w:lx,ly+.8],[x-2.4,y-2.4,x+2.4,y+2.4]);
    g.append(label);el('atlas-places').append(g);
    const button=document.createElement('button');button.type='button';button.title='Fast travel to '+place.name;
    const swatch=document.createElement('i');swatch.style.backgroundColor=place.color;
    const name=document.createElement('strong');name.textContent=place.name;
    const type=document.createElement('small');type.textContent=place.type;
    button.append(swatch,name,type);button.onclick=()=>travel(place);el('destinations').append(button);
  });
  // Fast travel by clicking the world map: a click near a destination goes there,
  // anywhere else to the nearest point of any road, facing along it; the point itself
  // goes along as `free`, for a plane that can fly there (main.js).
  const atlas=el('atlas');
  atlas.addEventListener('click',e=>{
    const m=atlas.getScreenCTM();
    if(!m)return;
    const at=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());
    const near=places.find(p=>{const [x,y]=map(p.x,p.y);return Math.hypot(at.x-x,at.y-y)<3.2});
    if(near)return travel(near);
    const wx=cx+(at.x-95)/scale,wy=cy-(at.y-52)/scale;
    const spot=nearestRoadPoint(route,wx,wy);
    travel({...spot,name:zoneText(spot.x,spot.y,route.wilds),free:{x:wx,y:wy,name:zoneText(wx,wy,route.wilds)}});
  });
  return map;
}

// Tinted zones on both maps, zone names and a legend on the world map. The raster
// is filled and outlined in idle time once the open country exists, a few rows or
// one zone per step, so the drive never waits for it.
export function drawZones(route,map,places){
  const el=id=>document.getElementById(id);
  const margin=40,{x0,x1,y0,y1}=map.view;
  const raster=zoneRaster({x0:x0-margin,x1:x1+margin,y0:y0-margin,y1:y1+margin,cell:16},route.wilds);
  const idle=window.requestIdleCallback?f=>requestIdleCallback(f,{timeout:120}):f=>setTimeout(()=>f({timeRemaining:()=>0}),40);
  let steps=null;
  return new Promise(done=>{
    // A busy game leaves little idle time: then each call still works for a few milliseconds.
    const work=deadline=>{
      const until=performance.now()+Math.max(6,deadline.timeRemaining()-2);
      do{
        if(!raster.done){raster.fill(2);continue}
        steps??=zoneShapeSteps(raster);
        const r=steps.next();
        if(r.done){show(r.value);done(r.value);return}
      }while(performance.now()<until);
      idle(work);
    };
    idle(work);
  });
  function show({shapes,areas}){
    const d=ring=>'M'+ring.map(p=>map(...p).map(v=>v.toFixed(1)).join(' ')).join('L')+'Z';
    for(const type of ['map','atlas']){
      const group=el(type+'-zones');group.replaceChildren();
      for(const {zone,rings} of shapes)group.append(svg('path',{d:rings.map(d).join(''),fill:zone.color,stroke:zone.color,'data-zone':zone.key}));
    }
    labelZones(areas);
    const legend=el('atlas-legend');legend.replaceChildren();
    for(const {zone} of shapes){
      const item=document.createElement('li'),swatch=document.createElement('i'),name=document.createElement('strong'),type=document.createElement('small');
      swatch.style.backgroundColor=zone.color;name.textContent=zone.name;type.textContent=zone.type;
      item.append(swatch,name,type);legend.append(item);
    }
  }
  // Every zone gets its name once, inside its largest area; further areas of a
  // zone get one when the name fits. A destination of the same name already
  // labels the area it lies in. Names never cover each other or a destination.
  function labelZones(areas){
    const group=el('atlas-zone-labels');group.replaceChildren();
    const taken=[...map.labels],s=map.scale;
    const free=([a,b,c,e])=>a>1&&b>1&&c<189&&e<103&&taken.every(([p,q,r,t])=>c<p||a>r||e<q||b>t);
    const named=new Set(places.map(p=>p.name));
    const byPlace=area=>places.some(p=>p.name===area.zone.name&&p.x>area.box[0]-150&&p.x<area.box[2]+150&&p.y>area.box[1]-150&&p.y<area.box[3]+150);
    function put(area,size,force){
      const words=area.zone.name.split(' ');
      // One line, or two when the name has several words and the area is narrow.
      const options=[[area.zone.name]];
      if(words.length>2){
        const cut=Math.ceil(words.length/2);
        options.push([words.slice(0,cut).join(' '),words.slice(cut).join(' ')]);
      }
      const roomW=(area.box[2]-area.box[0])*s,roomH=2*area.depth*s;
      const [cx,cy]=map(area.x,area.y);
      for(const lines of options)for(const f of [size,size*.85]){
        const w=Math.max(...lines.map(l=>l.length))*f*.56,h=lines.length*f*1.1;
        if(!force&&(w>roomW*1.05||h>roomH*1.2))continue;
        for(const [dx,dy] of [[0,0],[0,-h],[0,h],[-w*.6,0],[w*.6,0],[0,-2*h],[0,2*h],[-w*.6,-h],[w*.6,-h],[-w*.6,h],[w*.6,h]]){
          const box=[cx+dx-w/2,cy+dy-h/2,cx+dx+w/2,cy+dy+h/2];
          if(!free(box))continue;
          taken.push(box);
          const x=(cx+dx).toFixed(2),text=svg('text',{x,y:(cy+dy-h/2+f*.85).toFixed(2),style:`font-size:${f.toFixed(2)}px`,'data-zone':area.zone.key,'aria-label':area.zone.name});
          lines.forEach((line,i)=>{const span=svg('tspan',{x,dy:i?(f*1.1).toFixed(2):'0'});span.textContent=line;text.append(span)});
          group.append(text);
          return true;
        }
      }
      return false;
    }
    const done=new Set();
    // The biggest area of every zone first, in the order of the zone table.
    const largest=new Map();
    for(const a of areas)if(!largest.has(a.zone))largest.set(a.zone,a);
    for(const a of areas)if(named.has(a.zone.name)&&byPlace(a))done.add(a.zone);
    for(const [zone,a] of largest)if(!done.has(zone)&&(put(a,2.4,false)||put(a,2.4,true)))done.add(zone);
    for(const a of areas)if(!(named.has(a.zone.name)&&byPlace(a))&&a.area>.09e6&&a!==largest.get(a.zone))put(a,2.1,false);
  }
}
