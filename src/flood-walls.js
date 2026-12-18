import {facePath,molePath,pierPath,mole,pier,moleHeight,quayLevel,slip} from './harbour.js';

// Intersect each wall with the links between neighbouring water samples.
// A narrow diagonal parapet can separate two open-water cells, even when
// neither cell centre lies on stone. Heights are absolute metres.
export function makeFloodWalls({nx,ny,x0,y0,dx},route,buildings,layout=null){
  const fixed=[],houses=[];
  function segment(list,x,y,X,Y,z){
    const u=(x-x0)/dx,v=(y-y0)/dx,U=(X-x0)/dx,V=(Y-y0)/dx;
    // Half-open intervals count a shared endpoint once.
    for(let i=Math.ceil(Math.min(u,U));i<Math.max(u,U);i++){
      const j=Math.floor(v+(V-v)*(i-u)/(U-u));
      if(i>=0&&i<nx&&j>=0&&j<ny-1)list.push({key:'north',k:i+j*nx,z});
    }
    for(let j=Math.ceil(Math.min(v,V));j<Math.max(v,V);j++){
      const i=Math.floor(u+(U-u)*(j-v)/(V-v));
      if(i>=0&&i<nx-1&&j>=0&&j<ny)list.push({key:'east',k:i+j*nx,z});
    }
  }
  function wall(path,offset,crest,head=0,tail=0){
    let last;
    for(let s=-tail;s<path.len+head+1;s++){
      const p=path.at(s),beyond=Math.min(s,0)+Math.max(0,s-path.len);
      const x=p.x+offset*p.nx+beyond*p.tx,y=p.y+offset*p.ny+beyond*p.ty;
      if(last)segment(fixed,last.x,last.y,x,y,crest(s-.5));
      last={x,y};
    }
  }
  if(route.harbour){
    wall(molePath,mole.half+mole.parapet/2,s=>moleHeight(s)+mole.wall,mole.head);
    wall(pierPath,-pier.half-pier.parapet/2,()=>quayLevel+pier.wall,pier.head);
    // Continue beneath both decks to meet their outer parapets.
    wall(facePath,0,s=>Math.abs(s-slip.s)<slip.half?slip.foot:quayLevel,9,10);
  }
  // Large collision rocks have a footprint even when a coarse terrain
  // sample misses them. The fine grid can resolve their waterline.
  for(const {x,y,r,top} of layout?.rocks??[]){
    let a=x+r,b=y;
    for(let i=1;i<=16;i++){
      const X=x+r*Math.cos(i*Math.PI/8),Y=y+r*Math.sin(i*Math.PI/8);
      segment(fixed,a,b,X,Y,top);a=X;b=Y;
    }
  }
  for(const house of buildings){
    const {box}=house,[a,b,c,d,top]=box;
    // Bridges, open awnings and structures on piles admit flow below.
    // Small props contribute roughness but cannot close a whole street.
    if(box.openBelow||!Number.isFinite(top)||Math.min(c-a,d-b)<Math.max(3,.32*dx))continue;
    const edges=[];
    segment(edges,a,b,c,b,top);segment(edges,c,b,c,d,top);
    segment(edges,c,d,a,d,top);segment(edges,a,d,a,b,top);
    if(!edges.length)continue;
    const probes=new Set(layout?[]:[house.k]);
    for(const {key,k} of edges){probes.add(k);probes.add(k+(key==='east'?1:nx))}
    if(layout)layout.probes.set(house,Int32Array.from(probes,layout.index).filter(i=>i>=0));
    else house.probes=Int32Array.from(probes);
    houses.push({house,edges,down:false});
  }
  // Rebuild only after a collapse or reconstruction, including overlaps.
  // Never move the bed or discard water stored on either side of a wall.
  const barriers={east:null,north:null};
  function stamp({key,k,z}){
    if(layout){
      k=layout.index(k);
      if(k<0)return;
    }
    barriers[key]??=new Float32Array(layout?.size??nx*ny).fill(-Infinity);
    barriers[key][k]=Math.max(barriers[key][k],z);
  }
  function refresh(initial=false){
    let changed=initial;
    for(const h of houses){
      const down=route.impacts?.collapsed?.(h.house.x,h.house.y)??false;
      if(down!==h.down){h.down=down;changed=true}
    }
    if(!changed)return false;
    barriers.east?.fill(-Infinity);barriers.north?.fill(-Infinity);
    for(const edge of fixed)stamp(edge);
    for(const h of houses)if(!h.down)for(const edge of h.edges)stamp(edge);
    return true;
  }
  refresh(true);
  return {barriers,refresh};
}
