// The inland waters (waters.js) on the maps and in the zone table: lakes, the Ría and the
// river as blue shapes of their real outline and width, the stream as a line, bridges as
// a bar across the water, fords as a dotted crossing, and the names of all of them.
import {bankReach} from './river-bed.js';
import {boundaryField} from './water-boundary.js';
import {waterRegions,waterPlan,waterNames,waterSpots} from './waters.js';
import {bridges} from './bridges.js';

const {river,stream,granite,lake,bay,tarn}=waterPlan;
const boxOf=(c,pad=0)=>{
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(let i=0;i<c.X.length;i++){x0=Math.min(x0,c.X[i]);x1=Math.max(x1,c.X[i]);y0=Math.min(y0,c.Y[i]);y1=Math.max(y1,c.Y[i])}
  return [x0-pad,y0-pad,x1+pad,y1+pad];
};
const inBox=(b,x,y)=>x>=b[0]&&x<=b[2]&&y>=b[1]&&y<=b[3];
// Inside a closed shore line (every second sample of the curve is plenty).
function inside(c,x,y){
  let hit=false;
  const n=c.X.length;
  for(let i=0,j=n-2+n%2;i<n;j=i,i+=2)
    if((c.Y[i]>y)!==(c.Y[j]>y)&&x<(c.X[j]-c.X[i])*(y-c.Y[i])/(c.Y[j]-c.Y[i])+c.X[i])hit=!hit;
  return hit;
}
// Within the water of a course and `bank` metres of its edge (w is the half width).
function along(c,x,y,bank){
  for(let i=0;i<c.X.length;i+=2){
    const dx=c.X[i]-x,dy=c.Y[i]-y,r=c.value('w',i)+bank;
    if(dx*dx+dy*dy<r*r)return true;
  }
  return false;
}
const boxes={lake:boxOf(lake),bay:boxOf(bay),tarn:boxOf(tarn),river:boxOf(river,60),stream:boxOf(stream,20)};
const inLake=(x,y)=>inBox(boxes.lake,x,y)&&inside(lake,x,y),inBay=(x,y)=>inBox(boxes.bay,x,y)&&inside(bay,x,y);

// Zone entries for zones.js: the HUD names the water the car or the boat is on or beside.
// The river and the stream are too narrow for the zone raster of the maps (line: true);
// the maps draw them from their plan instead.
export const waterBlue='#5d9db4';
export const waterZones=[
  {key:'lake',name:waterNames.lake,type:'Lake',color:'#5d9db4',test:inLake},
  // Its key ends in "Coast": the air over the Ría is the sea's (godrays.js).
  {key:'estuaryCoast',name:waterNames.estuary,type:'Estuary',color:'#5a94a6',test:inBay},
  {key:'tarn',name:waterNames.tarn,type:'Mountain lake',color:'#8cc0d8',test:(x,y)=>inBox(boxes.tarn,x,y)&&inside(tarn,x,y)},
  {key:'river',name:waterNames.river,type:'River',color:'#5d9db4',line:true,test:(x,y)=>inBox(boxes.river,x,y)&&along(river,x,y,10)},
  {key:'stream',name:waterNames.stream,type:'Stream',color:'#6aa9c9',line:true,test:(x,y)=>inBox(boxes.stream,x,y)&&along(stream,x,y,8)},
];

// The southern edge the world map must reach: the Ría, the far end of the Puente de la Ría
// and the mirador behind it.
export const waterFrame={south:Math.min(boxes.bay[1],boxes.lake[1],...bridges.flatMap(b=>[b.a[1],b.b[1]]))-120};

// What the maps draw, in world coordinates (also read by the tests).
export function waterMapShapes(){
  // The river between the lake and the Ría as a band of its real width; inside them the
  // lake and the bay are the water.
  const band=[],back=[];
  for(let i=0;i<river.X.length;i+=3){
    const x=river.X[i],y=river.Y[i];
    if(inLake(x,y)&&inLake(river.X[Math.min(river.X.length-1,i+12)],river.Y[Math.min(river.X.length-1,i+12)]))continue;
    if(inBay(x,y)&&inBay(river.X[Math.max(0,i-12)],river.Y[Math.max(0,i-12)]))break;
    const w=river.value('w',i);
    band.push([x-river.TY[i]*w,y+river.TX[i]*w]);back.push([x+river.TY[i]*w,y-river.TX[i]*w]);
  }
  const ring=c=>Array.from({length:Math.ceil(c.X.length/3)},(_,k)=>[c.X[3*k],c.Y[3*k]]);
  const line=[];
  for(let i=0;i<stream.X.length;i+=3){line.push([stream.X[i],stream.Y[i]]);if(inLake(stream.X[i],stream.Y[i]))break}
  // Islands that stand well out of the water.
  const islands=waterPlan.bars.filter(b=>b.h>=.8).map(b=>Array.from({length:14},(_,k)=>{
    const t=k/14*2*Math.PI,u=Math.cos(t)*b.rx*.8,v=Math.sin(t)*b.ry*.8,c=Math.cos(b.a),s=Math.sin(b.a);
    return [b.x+u*c-v*s,b.y+u*s+v*c];
  }));
  // The fall: the steepest 8 m of the stream.
  let lip=0,drop=0;
  for(let i=0;i+8<stream.X.length;i++){const d=stream.value('L',i)-stream.value('L',i+8);if(d>drop){drop=d;lip=i}}
  const mid=c=>{const i=c.S.findIndex(s=>s>=c.length/2);return [c.X[i],c.Y[i]]};
  return {
    areas:[ring(lake),ring(bay),ring(tarn),[...band,...back.reverse()]],
    tributaries:granite.map(c=>Array.from(c.X,(x,i)=>[x,c.Y[i]]).filter((_,i)=>i%3===0)),
    streams:waterPlan.streams.map(c=>c.map(p=>[p.x,p.y])),
    islands,stream:line,streamWidth:7,
    bridges:bridges.map(b=>({name:b.name,a:b.a,b:b.b,half:b.half})),
    fords:waterSpots.filter(s=>s.kind==='ford'),
    labels:[
      {name:waterNames.river,at:[70,-1172],dy:-1.5},
      {name:waterNames.stream,at:[-1010,-1297],dy:2.6},
      {name:waterNames.fall,at:[stream.X[lip],stream.Y[lip]],dy:-1.3,dot:true},
      ...bridges.map((b,i)=>({name:b.name,at:[(b.a[0]+b.b[0])/2,(b.a[1]+b.b[1])/2],dx:b.kind==='suspension'?1.6:0,dy:b.kind==='suspension'?.7:2.6,anchor:b.kind==='suspension'?'start':'middle'})),
    ],
    middle:{river:mid(river),stream:mid(stream)},
  };
}

// Draws the waters into the minimap and the world map. map(x, y) projects world
// coordinates into the 190 x 104 view box of both; its labels list takes the room of the
// names, so that zone names keep clear of them (atlas.js). named: names the map shows
// already, as those of the destinations.
export function drawWaterMap(map,named=new Set(),doc=document){
  const ns='http://www.w3.org/2000/svg';
  const svg=(tag,attributes={})=>{
    const node=doc.createElementNS(ns,tag);
    for(const [k,v] of Object.entries(attributes))node.setAttribute(k,v);
    return node;
  };
  const shapes=waterMapShapes();
  for(const type of ['map','atlas']){
    const k=type==='map'?2.4:1;
    // Bridges and fords lie over the roads and tracks.
    const over=svg('g',{id:type+'-bridges'});
    for(const b of shapes.bridges){
      const [ax,ay]=map(...b.a),[bx,by]=map(...b.b),len=Math.hypot(bx-ax,by-ay)||1,tx=(bx-ax)/len,ty=(by-ay)/len,nx=-ty,ny=tx;
      // The map symbol of a bridge: the road between two rails that flare at the ends.
      const gap=(type==='map'?.62:.5)*k*.5+.12*k,flare=.42*k,d=[];
      for(const side of [-1,1]){
        const ox=nx*gap*side,oy=ny*gap*side;
        d.push(`M${(ax+ox-tx*flare*.6+nx*flare*side).toFixed(2)} ${(ay+oy-ty*flare*.6+ny*flare*side).toFixed(2)}L${(ax+ox).toFixed(2)} ${(ay+oy).toFixed(2)}`
          +`L${(bx+ox).toFixed(2)} ${(by+oy).toFixed(2)}L${(bx+ox+tx*flare*.6+nx*flare*side).toFixed(2)} ${(by+oy+ty*flare*.6+ny*flare*side).toFixed(2)}`);
      }
      over.append(svg('path',{d:`M${ax.toFixed(2)} ${ay.toFixed(2)}L${bx.toFixed(2)} ${by.toFixed(2)}`,fill:'none',stroke:'#23282a','stroke-width':2*gap+.3*k,'data-bridge':b.name}));
      over.append(svg('path',{d:`M${ax.toFixed(2)} ${ay.toFixed(2)}L${bx.toFixed(2)} ${by.toFixed(2)}`,fill:'none',stroke:type==='map'?'#d9d4c3':'#e6d9bb','stroke-width':(len>4?.45:.3)*k}));
      over.append(svg('path',{d:d.join(''),fill:'none',stroke:'#f3ead2','stroke-width':.13*k,'stroke-linecap':'round','stroke-linejoin':'round'}));
    }
    for(const f of shapes.fords){
      const [x,y]=map(f.x,f.y),h=.75*k;
      over.append(svg('path',{d:`M${x.toFixed(2)} ${(y-h).toFixed(2)}L${x.toFixed(2)} ${(y+h).toFixed(2)}`,fill:'none',stroke:'#f3ead2','stroke-width':.3*k,
        'stroke-dasharray':`0 ${(.42*k).toFixed(2)}`,'stroke-linecap':'round','data-ford':f.name}));
    }
    doc.getElementById(type==='map'?'map-player':'atlas-zone-labels').before(over);
  }
  // Zone names keep off the small mountain lake.
  {
    const xs=shapes.areas[2].map(p=>map(...p)[0]),ys=shapes.areas[2].map(p=>map(...p)[1]);
    map.labels?.push([Math.min(...xs)-.3,Math.min(...ys)-.3,Math.max(...xs)+.3,Math.max(...ys)+.3]);
  }
  // Names on the world map only.
  const names=svg('g',{id:'atlas-water-labels'});
  for(const l of shapes.labels){
    if(named.has(l.name))continue;
    const [px,py]=map(...l.at),size=2,x=px+(l.dx??0),y=py+(l.dy??0),anchor=l.anchor??'middle',w=l.name.length*size*.54;
    if(l.dot)names.append(svg('circle',{cx:px.toFixed(2),cy:py.toFixed(2),r:.45,fill:'#eaf4f6',stroke:'#2c4650','stroke-width':.14}));
    const text=svg('text',{x:x.toFixed(2),y:y.toFixed(2),'text-anchor':anchor,style:`font:italic 600 ${size}px Inter,"Segoe UI",Arial,sans-serif;fill:#d7edf2;stroke:#23303a;stroke-width:.5px;paint-order:stroke`});
    text.textContent=l.name;names.append(text);
    const x0=anchor==='middle'?x-w/2:x;
    map.labels?.push([x0,y-size*.85,x0+w,y+size*.3]);
  }
  doc.getElementById('atlas-zone-labels').after(names);
}

// Paint connected runs from the same fields as the surface grid. Each map
// has one layer, so overlaps and confluences have the same opacity as a lake.
export function liveWaterMap(map,svg,ground){
  const px=10,width=190*px,height=104*px;
  let layers,regions,last,version;
  function layer(type){
    const node=svg('foreignObject',{id:type+'-waters',width,height,transform:`scale(${1/px})`,
      opacity:type==='map'?.82:.94,'pointer-events':'none'});
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;canvas.style.display='block';
    node.append(canvas);document.getElementById(type+'-road').before(node);
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=waterBlue;
    return {ctx,radius:type==='map'?2:1};
  }
  return banks=>{
    if(layers&&last===banks&&version===banks?.version)return;
    layers??=[layer('map'),layer('atlas')];
    regions??=[...waterRegions(),boundaryField(ground)];
    for(const {ctx} of layers)ctx.clearRect(0,0,width,height);
    for(const initial of regions){
      const f=banks?.fields.get(initial)??initial;
      const [x,y]=map(f.x0-f.step/2,f.y0-f.step/2),step=f.step*map.scale*px;
      for(let j=0;j<f.ny;j++){
        const top=Math.floor(y*px-(j+1)*step),bottom=Math.ceil(y*px-j*step);
        if(top>=height||bottom<=0)continue;
        let start=-1;
        for(let i=0;i<=f.nx;i++){
          const k=j*f.nx+i;
          if(i<f.nx&&f.shore[k]>=-bankReach&&f.target[k]<f.level[k]){
            if(start<0)start=i;
          }else if(start>=0){
            const left=Math.floor(x*px+start*step);
            const right=i===f.nx&&f.bounds?.[2]===Infinity?width:Math.ceil(x*px+i*step);
            for(const {ctx,radius} of layers)ctx.fillRect(left-radius,top-radius,right-left+2*radius,bottom-top+2*radius);
            start=-1;
          }
        }
      }
    }
    last=banks;version=banks?.version;
  };
}
