// Paseo de Costa Clara. All hard construction uses the same building kit as
// Puerto Sol. The vehicle, boat and render meshes share the plan and the piles.
import {random,rgb,shade,TAU} from './cloud.js';
import {coastRoad,smooth} from './regions.js';
import {due} from './engine/steps.js';
import {M} from './materials.js';
import {roomCode} from './buildings/house-shader.js';
import {makeFrame,FAR,NEAR,PLASTER,STONE,FLAGS,PLANKS,shopWindow,shopDoor,
  lettering,textWidth,awning,roofPlane,ridge,gable,pot,wallLamp} from './buildings/kit.js';
import {coastalShop} from './buildings/coastal-shops.js';
import {walk,walkHeight,paseoPaving,accesses,pier,pierHeight,shops,restaurant,reefs,reefX} from './promenade-plan.js';

const cream=rgb('f2e7d0'),stone=rgb('cbb595'),cedar=rgb('a16d47'),oak=rgb('765035'),iron=rgb('33454a');
const teal=rgb('206364'),rust=rgb('b85236'),tile=rgb('ae5233'),sand=rgb('dac5a5'),chalk=rgb('fbf4df');
const turn=Math.PI/2;

function pierRestaurant(land,route,z,rand,block){
  const {x,y,w,d,h,sign}=restaurant,paint=rgb(restaurant.paint);
  // Face the approaching pier.
  const g=makeFrame(land,[x-w/2,y],-turn,z);
  const a=-d/2,b=d/2,foot=-.04,rise=1.58;
  g.slab(a-.12,b+.12,-.12,w+.12,foot,.02,stone,STONE);
  const lit={layer:8,material:roomCode({lit:true,open:true})};
  function wall(f,left,right,entrance=false){
    const n=right-left>10?5:3,step=(right-left)/n,top=3.05;
    f.slab(left,right,0,.33,top,h,cream,PLASTER);
    for(let i=0;i<=n;i++){
      const u=left+i*step;
      f.slab(Math.max(left,u-.15),Math.min(right,u+.15),-.04,.34,0,top,cream,PLASTER);
      if(i===n)break;
      const u0=u+.15,u1=u+step-.15;
      if(entrance&&i===(n>>1))shopDoor(f,rand,{u0,u1,top,paint,ground:0});
      else shopWindow(f,rand,{u0,u1,top,paint,ground:0});
      f.slab(u0,u1,.28,.31,.05,top,rgb('405457'),lit);
      awning(f,rand,{u0:u-.02,u1:u+step+.02,z:top+.16,
        reach:1.54,drop:.34,colours:[cream,paint],stripe:.29});
    }
    f.slab(left-.16,right+.16,-.18,.35,h-.13,h+.04,cream,FAR);
    if(entrance){
      const size=.68,l=textWidth(sign,size);
      f.slab(-l/2-.48,l/2+.48,-.17,.03,top+.23,top+.50+size,paint,FAR);
      lettering(f,sign,-l/2,-.18,top+.36,size,chalk,size*.126,FAR);
      for(const side of [-1,1])wallLamp(f,{u:side*(d/2-.22),z:2.15});
    }
    for(let u=left;u<=right;u+=.65){
      const p=f.P(u,0,0);block(p[0],p[1],.32,z+h+rise);
    }
  }
  wall(g,a,b,true);
  wall(g.face(b,w,Math.PI),0,d);
  wall(g.face(a,w,-turn),0,w);
  wall(g.face(b,0,turn),0,w);
  g.slab(a,b,0,w,h-.15,h,cream,FAR);
  for(const ve of [-.54,w+.54])roofPlane(g,rand,{u0:a-.5,u1:b+.5,ve,ze:h,vr:w/2,zr:h+rise,tile});
  for(const u of [a,b-.17])gable(g,{u0:u,u1:u+.17,v0:0,v1:w,ze:h-.04,vr:w/2,zr:h+rise,colour:cream});
  g.slab(a-.53,b+.53,w/2-.17,w/2+.17,h+rise-.09,h+rise+.12,tile,FAR);
  ridge(g,rand,{u0:a-.52,u1:b+.52,v:w/2,z:h+rise,tile});
  route.rainShelters.push([x-w/2,y-d/2,x+w/2,y+d/2,z+h+rise]);
}

export function* addPromenade(land,route,{solid,forest,obstacle,elevation,lamp}){
  let rand=random(0xced12);
  const world=makeFrame(land,[0,0],0,0);
  const at=(x,y)=>route.surface(x,y),H=(y,o)=>walkHeight(y,o,elevation);
  // Keep the leaf drifts on the road but clear the paths, terraces and beach ramps.
  forest.fell(route.obstacles,t=>t.y>138&&t.y<312&&t.x>638&&
    (paseoPaving(t.x,t.y)||Math.abs(t.x-coastRoad(t.y)-9)<5||shops.some(s=>Math.abs(s.x-t.x)<s.w/2+4&&Math.abs(s.y-t.y)<s.d/2+4)),
    {under:t=>t.y>138&&t.y<312&&t.x>638&&(paseoPaving(t.x,t.y)||t.x-coastRoad(t.y)>6&&t.x-coastRoad(t.y)<13)});
  const deckBlock=(x,y,r,top=pierHeight(x)+1.19,bottom=pierHeight(x)-.1)=>solid(x,y,r,bottom,top);
  const lampBox={layer:8,material:M.streetlampBulb};
  function light(x,y,z,overWater=false){
    const h=overWater?3.15:4.15;
    world.box([x,y,z+h*.5],[.055,.055,h*.5],iron);
    world.box([x,y,z+.25],[.13,.13,.25],teal);
    world.box([x,y,z+h],[.15,.15,.23],rgb('ffe3a2'),lampBox);
    for(const dz of [-.25,.25])world.box([x,y,z+h+dz],[.22,.22,.036],iron);
    for(const u of [-.15,.15])for(const v of [-.15,.15])world.box([x+u,y+v,z+h],[.017,.017,.24],iron,NEAR);
    land.add(x,y,z+h,.53,.53,.62,rgb('ffcc7b'),0,.27,10,0,0,M.streetlampGlow);
    land.add(x,y,z+.04,1.58,1.58,.038,rgb('ffcc7b'),0,.16,10,0,0,M.streetlampGlow);
    lamp(x,y,z+h,.85);
    (overWater?deckBlock:obstacle)(x,y,.15,z+h+.29,z);
  }
  function bench(x,y,z,angle,block){
    const f=makeFrame(land,[x,y],angle,z);
    for(const u of [-.76,.76]){
      f.slab(u-.07,u+.07,-.24,.23,-.12,.41,iron,FAR);
      f.beam([u,.23,.33],[u,.32,.94],.06,.06,iron,FAR);
      const p=f.P(u,0,0);block(p[0],p[1],.34,z+.94,z-.12);
    }
    for(let i=0;i<4;i++)f.slab(-1.06,1.06,-.29+i*.14,-.17+i*.14,.4,.46,cedar,FAR);
    for(let i=0;i<3;i++)f.slab(-1.06,1.06,.188+i*.022,.25+i*.022,.55+i*.134,.66+i*.134,cedar,FAR);
  }
  function pergola(x,y,z,angle,width,depth,block){
    const f=makeFrame(land,[x,y],angle,z),u=width/2,v=depth/2;
    for(const b of [-v,v]){
      for(const a of [-u,u]){
        f.box([a,b,1.42],[.095,.095,1.55],cream);
        f.box([a,b,.22],[.17,.17,.27],stone);
        const p=f.P(a,b,0);block(p[0],p[1],.19,z+3.15,z-.13);
      }
      f.slab(-u-.42,u+.42,b-.1,b+.1,2.77,3.02,teal,FAR);
    }
    for(let a=-u-.21;a<=u+.28;a+=.36)f.slab(a,a+.103,-v-.4,v+.4,3.01,3.15,cedar,FAR);
  }
  function dining(x,y,z,paint,shadeRoof,block){
    const f=makeFrame(land,[x,y],0,z);
    f.slab(-.57,.57,-.52,.52,.73,.81,cream,FAR);
    f.slab(-.065,.065,-.065,.065,0,.75,iron,FAR);
    f.slab(-.31,.31,-.31,.31,0,.055,iron,NEAR);
    for(let i=0;i<4;i++){
      const c=f.face(0,0,i*turn);
      c.slab(-.24,.24,.63,1.09,.4,.47,paint,FAR);
      c.slab(-.24,.24,1.06,1.12,.66,.9,paint,NEAR);
      for(const u of [-.19,.19])for(const v of [.68,1.06])c.slab(u-.027,u+.027,v-.027,v+.027,0,v>1?.85:.43,oak,NEAR);
    }
    block(x,y,1,z+(shadeRoof?3.06:1.01),z);
    f.box([.29,.19,.91],[.065,.065,.1],cream,lampBox);
    land.add(x+.29,y+.19,z+.92,.32,.32,.32,cream,0,.32,10,0,0,M.streetlampGlow);
    land.add(x,y,z+.04,1.23,1.23,.035,cream,0,.12,10,0,0,M.streetlampGlow);
    if(!shadeRoof)return;
    f.slab(-.044,.044,-.044,.044,.79,3.06,oak,FAR);
    // Eight canvas gores. Narrow boards taper towards the finial.
    for(let k=0;k<8;k++){
      const r=f.face(0,0,k*TAU/8);
      for(let j=0;j<7;j++){
        const a=(j+.5)*.24;
        r.free([a,0,2.98-a*.32],[.144,a*.418+.036,.025],[1,0,-.32],[.32,0,1],k%2?paint:chalk,FAR);
      }
      r.slab(1.65,1.69,-.69,.69,2.32,2.46,k%2?paint:chalk,NEAR);
    }
  }
  // Flat-topped limestone with a darker inset border. Slabs follow the bend
  // and the falling ground between the road and the swash.
  function run(a,b,width,tone,depth=.16,options=FLAGS){
    land.boxBeam([a[0],a[1],a[2]-depth/2],[b[0],b[1],b[2]-depth/2],width,depth,tone,options);
  }
  for(let y=walk.south;y<walk.north;y++){
    if(due())yield;
    const point=(yy,off)=>[coastRoad(yy)+off,yy,H(yy,off)];
    for(const [off,width,tone] of [[6.44,.41,stone],[6.79,.31,teal],[8.93,4.03,sand],[11.04,.23,teal],[11.33,.39,stone]])
      run(point(y-.03,off),point(y+1.03,off),width,shade(tone,rand(.965,1.03)),.46);
    if(Math.abs(y+.5-pier.y)<10||accesses.some(a=>Math.abs(y+.5-a)<2)){
      const cy=y+.5,X=coastRoad(cy);
      run([X+4.4,cy,elevation(X+4.4,cy)+.025],point(cy,walk.inner+.1),1.04,sand);
      if(Math.abs(cy-pier.y)<10){
        run(point(cy,11.44),[pier.x,cy,pierHeight(pier.x)],1.04,stone,.95,STONE);
      }else run(point(cy,11.42),[X+20,cy,elevation(X+20,cy)+.03],1.04,cedar,.21,PLANKS);
    }
  }
  for(const y of [145,168,195,211,229,257,280,302])light(coastRoad(y)+6.65,y,H(y,6.65));
  for(const y of [151,182,200,238,254,276,296]){
    const x=coastRoad(y)+7.35,z=H(y,7.35);
    bench(x,y,z,turn,obstacle);
    if(y===182||y===238||y===296)pergola(x+.66,y,z,turn,5.25,2.56,obstacle);
  }
  for(const y of [149,164,173,190,205,232,247,259,271,286,306]){
    const x=coastRoad(y)+5.59,h=rand(7.5,9.5);
    forest.plant('palm',x,y,at(x,y),h);
    obstacle(x,y,.23,at(x,y)+h);
    world.box([x,y,at(x,y)+.07],[.52,.68,.14],stone);
  }
  // A short zebra crossing between the café ramp and the widened landing.
  for(let i=-5;i<=5;i++){
    const x=coastRoad(shops[1].y)+i*.8,y=shops[1].y;
    for(let j=-4;j<=4;j++){
      const v=y+j*.34,gx=at(x+.5,v)-at(x-.5,v),gy=at(x,v+.5)-at(x,v-.5);
      land.add(x,v,at(x,v)+.067,.18,.33,.012,cream,0,.98,6,gx,gy);
    }
  }
  for(const s of shops){
    if(due())yield;
    coastalShop(land,route,s,{elevation,obstacle,dining,bench});
  }
  // Independent stream so changes on shore keep the timber and reefs stable.
  rand=random(0x55e024e6);
  // Drive out between the rails. Outside the open water channel the lower
  // cross braces reach down to the wet band round the piles.
  const {x:x0,y:cy,half,head,end,south,north,level}=pier;
  function pile(x,y,h){
    world.slab(x-.31,x+.31,y-.31,y+.31,-4.4,h-.25,oak,FAR);
    world.slab(x-.33,x+.33,y-.33,y+.33,-.94,.56,rgb('474838'),FAR);
    for(const z of [.63,h-.88])world.box([x,y,z],[.34,.34,.066],iron);
    solid(x,y,.41,-4.4,h-.25);
  }
  function rail(ax,ay,bx,by){
    const n=Math.ceil(Math.hypot(ax-bx,ay-by)/2.25);
    for(let i=0;i<=n;i++){
      const x=ax+(bx-ax)*i/n,y=ay+(by-ay)*i/n,z=pierHeight(x);
      world.box([x,y,z+.54],[.085,.085,.59],cream);
      world.box([x,y,z+1.15],[.107,.107,.04],teal);
      deckBlock(x,y,.14);
      if(!i)continue;
      const X=x-(bx-ax)/n,Y=y-(by-ay)/n,Z=pierHeight(X);
      for(const h of [.16,.55,.81,1.08])world.beam([X,Y,Z+h],[x,y,z+h],h===1.08?.145:.061,h===1.08?.095:.057,h===1.08?cedar:cream,FAR);
      deckBlock((x+X)/2,(y+Y)/2,.14);
    }
  }
  for(let x=x0;x<head;x+=2){
    if(due())yield;
    const z=pierHeight(x),z1=pierHeight(x+2);
    run([x,cy,z-.06],[x+2.012,cy,z1-.06],half*2,oak,.17,PLANKS);
    for(let i=0;i<8;i++){
      const a=x+i*.25,b=a+.242;
      run([a,cy,pierHeight(a)],[b,cy,pierHeight(b)],half*2,shade(cedar,rand(.91,1.08)),.075,PLANKS);
    }
    for(const sign of [-1,1]){
      const y=cy+sign*(half-.4);
      world.beam([x,y,z-.32],[x+2.025,y,z1-.32],.42,.34,oak,FAR);
      if((x-x0)%6===0){
        pile(x,y,z);
        if(x<head-6)world.beam([x,y,z-1.6],[x+2,y,z1-.38],.22,.21,oak,FAR);
      }
    }
    if((x-x0)%6===0)world.box([x,cy,z-.44],[.24,half+.15,.23],oak);
  }
  for(const s of [-1,1]){
    rail(x0,cy+s*(half-.08),head,cy+s*(half-.08));
    for(let x=x0;x<=head;x+=18)light(x,cy+s*(half-.22),pierHeight(x),true);
  }
  // The head is a separate grillage with its own supported perimeter.
  world.slab(head,end,south,north,level-.24,level-.055,oak,PLANKS);
  for(let y=south;y<north;y+=.25)for(let x=head;x<end;x+=6)
    world.slab(x,x+5.99,y,y+.242,level-.07,level,shade(cedar,rand(.91,1.08)),PLANKS);
  for(let i=0;i<=5;i++){
    const x=head+.5+(end-head-1)*i/5;
    world.slab(x-.2,x+.2,south,north,level-.65,level-.2,oak,FAR);
    for(let j=0;j<=6;j++){
      const y=south+.5+(north-south-1)*j/6;
      pile(x,y,level);
      if(!i)world.slab(head,end,y-.21,y+.21,level-.47,level-.18,oak,FAR);
    }
  }
  for(const y of [south,north]){
    rail(head,y,end,y);rail(head,y,head,cy+Math.sign(y-cy)*half);
    for(const x of [head+1,end-1])light(x,y,level,true);
  }
  rail(end,south,end,north);
  pierRestaurant(land,route,level,rand,deckBlock);
  for(const sign of [-1,1]){
    pot(world,rand,762.8,restaurant.y+sign*1.65,level,2.1,2);
    land.add(762.7,restaurant.y+sign*1.35,level+.05,1.34,1.37,.04,cream,0,.24,10,0,0,M.streetlampGlow);
  }
  for(const x of [759.4,781.6])for(const y of (x<restaurant.x?[226.8,236.2]:[226.8,231.5,236.2]))
    dining(x,y,level,y===231.5?rust:teal,y!==231.5,deckBlock);
  pergola(763,209,level,0,10,4,deckBlock);
  for(const x of [759.5,763,766.5,777,782])bench(x,206.5,level,Math.PI,deckBlock);
  for(const x of [773,778,783])dining(x,211.5,level,x===778?teal:rust,true,deckBlock);
  // A pair of detached, tapered breakwaters. Rough stone in staggered courses
  // all the way down to the seabed, with a dark wet toe on both sides.
  for(const reef of reefs){
    for(let i=-reef.half;i<=reef.half;i++){
      if(due())yield;
      const y=reef.y+i,x=reefX(reef,y),t=smooth((reef.half+1-Math.abs(i))/8),reach=1.5+(3+.43*Math.sin(i*.68)+rand(-.32,.46))*t;
      solid(x,y,reach-.35,-5,2.1*t);
      land.add(x,y,-1.55,reach*.7,1.1,1.54,rgb('4c5049'),0,.99,8,0,0,M.solidRock);
      for(let j=-4;j<=4;j++){
        const a=rand(0,TAU),b=rand(-.7,.7),r=rand(.54,.91)*(.62+.38*t);
        const z=(1.98+.24*Math.cos(i*.77))*t-.54-Math.abs(j)*.42+rand(-.24,.24);
        const tone=shade(z>.45?rgb('938675'):z>.02?rgb('716a5d'):rgb('464b45'),rand(.69,1.21));
        const X=x+j*reach/4+rand(-.26,.26),Y=y+rand(-.4,.4);
        const axis=[Math.cos(a),Math.sin(a),b],up=[-b*Math.cos(a),-b*Math.sin(a),1];
        land.box([X,Y,z],[r,r*.83,r*.66],{x:axis,z:up},tone,{layer:8,material:M.solidRock});
        land.add(X,Y,z+.12,r*.88,r*.7,r*.65,tone,a,.95,8,b,-b,M.solidRock);
      }
      if(rand(0,1)<.72){
        const X=x+reach+rand(.08,1.45),r=rand(.54,1.14);
        solid(X,y,r*.86,-4,.59);
        land.box([X,y,-.35],[r,r*.83,r*.88],{x:[1,.5,rand(-.7,.7)],z:[-.28,.12,1]},rgb('585853'),{layer:8,material:M.solidRock});
      }
      for(let j=0;j<3;j++)land.add(x+reach+rand(-.65,2.13),y+rand(-.65,.65),.04,.46,.74,.15,rgb('e3eeeb'),0,.8,8,0,0,M.seaFoam+rand(0,.26));
    }
  }
}
