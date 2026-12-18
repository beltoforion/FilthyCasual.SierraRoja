// Subgrid channel storage lives in the same columns as rain and waves.
// Surveyed cross sections rate the faces. The live head sets the sign,
// including backflow. Unconfined water can also leave across any grid face.
import {finishSteps} from './engine/steps.js';

export function makeChannelFlow(grid,lines,paths,stages,bed,sea,walls=null){
  const {nx,dx,x0,y0}=grid,area=dx*dx;
  const springs=[],next=new Map(),rate=new Map(),links=[];
  for(let i=0;i<lines.length;i++){
    const path=paths[i],p=lines[i][0];
    if(!path.length)continue;
    // Parabolic section, surveyed half-width. Default mean speed 1 m/s.
    const q=p.discharge??4*p.width*p.depth*(p.speed??1)/3;
    if(q>0&&stages.has(path[0]))springs.push({k:path[0],q});
    for(let j=1;j<path.length;j++){
      const a=path[j-1],b=path[j];
      if(stages.has(a)&&!sea[a]&&!next.has(a))next.set(a,b);
    }
  }
  // Sum tributaries only to size the conductance, never to add water.
  for(const spring of springs){
    const seen=new Set();
    for(let k=spring.k;next.has(k)&&!seen.has(k);k=next.get(k)){
      seen.add(k);rate.set(k,(rate.get(k)??0)+spring.q);
    }
  }
  const reference=new Float32Array(bed.length),current=reference.slice();
  const cells=new Set(),directed=new Uint8Array(bed.length);
  function link(a,b,q){
    const drop=Math.max(.002,Math.abs(stages.get(a)-(stages.get(b)??0)));
    links.push({a,b,q,scale:q/(area*Math.sqrt(drop)),direct:next.get(a)===b,
      crest:-Infinity,x:x0+a%nx*dx,y:y0+Math.floor(a/nx)*dx,ux:b%nx-a%nx,uy:Math.floor(b/nx)-Math.floor(a/nx)});
    if(next.get(a)===b)directed[a]=1;
    cells.add(a);cells.add(b);
  }
  for(const [a,b] of next){
    if(!stages.has(b)&&!sea[b])continue;
    link(a,b,rate.get(a)??Math.max(1,dx*(stages.get(a)-bed[a])*.4));
  }
  // Communicating basins, including the lake between inflows and outlet.
  for(const [a,z] of stages)for(const b of [a+1,a+nx]){
    if(stages.get(b)!==z||next.get(a)===b||next.get(b)===a)continue;
    link(a,b,dx*Math.min(z-bed[a],z-bed[b]));
  }
  for(const s of springs)cells.add(s.k);
  const indices=Int32Array.from(cells);
  const h=new Float64Array(bed.length),delta=h.slice();
  for(const k of indices){
    reference[k]=Math.max(.001,(stages.get(k)??0)-bed[k]);
    current[k]=1;
  }
  // Refine hydraulic controls locally. Three parallel transects sample
  // the changed bed every dx/4. The lowest continuous passage controls
  // overtopping. Storage stays on the parent grid, so no water is created
  // when a reach enters or leaves the active footprint.
  // Keep terrain controls separate for the surge patches, which resolve
  // their own walls on each of the four subfaces.
  const barriers={east:null,north:null,terrain:{east:new Map(),north:new Map()}};
  // The fast surge, sheet runoff and channel links share the higher
  // of the structural crest and the changing terrain on each face.
  function merge(l){
    const key=l.ux?'east':'north',k=Math.min(l.a,l.b);
    l.crest=Math.max(l.terrain??-Infinity,walls?.barriers[key]?.[k]??-Infinity);
    if(!barriers[key]&&l.crest===-Infinity)return;
    barriers[key]??=new Float32Array(bed.length).fill(-Infinity);
    barriers[key][k]=l.crest;
  }
  function refreshWalls(initial=false){
    if(!walls||(!initial&&!walls.refresh()))return false;
    for(const key of ['east','north'])if(walls.barriers[key]){
      barriers[key]??=new Float32Array(bed.length);
      barriers[key].set(walls.barriers[key]);
    }
    for(const l of links)merge(l);
    return true;
  }
  refreshWalls(true);
  function refine(intersects,offset){
    for(const l of links){
      const {x,y,ux,uy,a,b}=l;
      if(!l.direct)continue;
      let crest=-Infinity;
      if(intersects(x,y,dx*1.25)){
        const za=stages.get(a)-reference[a],zb=(stages.get(b)??0)-reference[b];
        let lowest=Infinity;
        for(let lane=-1;lane<=1;lane++){
          const side=lane*dx/8;
          let peak=-Infinity;
          for(let j=1;j<=3;j++){
            const along=j*dx/4;
            const dz=offset(x+ux*along-uy*side,y+uy*along+ux*side);
            peak=Math.max(peak,za+(zb-za)*j/4+dz);
          }
          lowest=Math.min(lowest,peak);
        }
        if(lowest>Math.max(za,zb)+.001)crest=lowest;
      }
      if(crest===(l.terrain??-Infinity))continue;
      const controls=barriers.terrain[ux?'east':'north'],k=Math.min(a,b);
      if(crest===-Infinity)controls.delete(k);
      else controls.set(k,crest);
      l.terrain=crest;merge(l);
    }
  }
  function* steps(depth,dt,budget,liveBed){
    const n=Math.ceil(dt*12),span=dt/n;
    for(const k of indices){h[k]=depth[k];current[k]=0}
    for(const {q} of springs)budget.springs+=q*dt/area;
    for(let t=0;t<n;t++){
      for(const {k,q} of springs)delta[k]+=q*span/area;
      for(const {a,b,q,scale,direct,crest} of links){
        const slope=liveBed[a]+h[a]-liveBed[b]-h[b],d=Math.abs(slope);
        const donor=slope>0?a:b;
        const available=Math.min(h[donor],liveBed[donor]+h[donor]-crest);
        if(available<=0)continue;
        const fill=Math.min(1.5,available/reference[donor]);
        // Limit to a fifth of the donor and head per face. Four exits
        // cannot empty a cell or overshoot an equilibrium in one substep.
        const flux=Math.sign(slope)*Math.min(.2*available,.2*d,span*scale*fill*Math.sqrt(fill*d));
        delta[a]-=flux;delta[b]+=flux;
        if(direct)current[a]+=flux*area/(dt*q);
      }
      for(const k of indices){h[k]+=delta[k];delta[k]=0}
      if(t%3===2&&t+1<n)yield;
    }
    for(const k of indices)depth[k]=h[k];
  }
  return {springs,steps,step(...args){finishSteps(steps(...args))},current,reference,directed,refine,barriers,refreshWalls};
}
