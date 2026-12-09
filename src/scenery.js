import {mesaValley} from './mesa-habitat.js';
import {duneField,duneCover} from './dunes.js';
import {addMarket} from './market.js';
import {addStreetlights} from './night-lights.js';
import {addArch} from './geology.js';
import {Cloud,clamp,rgb,shade,random,TAU} from './cloud.js';
import {gridX,gridY,shoreline,inTown} from './regions.js';
import {M} from './materials.js';
import {makeFacades,stucco} from './facades.js';
import {plantMediterraneanGrove} from './mediterranean-grove.js';
import {addCornfield} from './cornfield.js';
import {addFarmlandSteps,fieldAt} from './farmland.js';
import {addTownscape,blockTaken,townscapeAt} from './townscape.js';
import {addOldTownSteps,pilotSide} from './buildings/old-town.js';
import {makeFrame,FAR,NEAR,CLOSE,PLASTER,roofPlane,gable} from './buildings/kit.js';
import {due} from './engine/steps.js';

export function* populateZones(cloud,route,height,plant){
  const rand=random(3419),cream=rgb('e5d6b3'),iron=rgb('343c40');
  const facades=makeFacades();
  route.rainShelters=[];
  cloud.facades=facades;
  const awnings=['ad4d36','436e66','cb9548'].map(rgb);
  let muted=false;
  // The footprints the redesigned houses take over (buildings/old-town.js).
  const redesigned=new Map();
  // The houses built here, each with what it is made of (tests/town-houses.mjs).
  const flowerTones=['566c43','b95d55'].map(rgb);
  route.townGrid=[];
  function obstacle(x,y,r){
    if(muted)return;
    const key=Math.floor(x/20)+','+Math.floor(y/20);
    if(!route.obstacles.has(key))route.obstacles.set(key,[]);
    route.obstacles.get(key).push({x,y,r});
  }
  function line(a,b,r,c,spacing=1.35){
    const d=b.map((v,i)=>v-a[i]),n=Math.max(1,Math.ceil(Math.hypot(...d)/(spacing*r)));
    for(let i=0;i<=n;i++)cloud.add(a[0]+d[0]*i/n,a[1]+d[1]*i/n,a[2]+d[2]*i/n,r,r,r,c);
  }
  // A house of the street grid, all of boxes (README "Quader", "Häuser bauen"): its walls are
  // the instanced bays (facades.js), everything round them is built here in the land as the
  // kit builds (buildings/kit.js): plinth, the wall band and cornice under the eaves, the
  // pantiles over it, quoins, sills, steps, balconies with their rails, awnings, the down
  // pipe, the shop door, the shop's sign with its name, the roof. Each part keeps the place,
  // size and colour of the soft splats it replaces: a row of them is one box as long as the
  // row, and a part reaches as far as its splats were seen (a single splat about one sigma
  // from its middle, a dense row of them a quarter sigma more); thin round things (rails,
  // pipes, bars) are boxes as thick as their splats' sigma. Colours are the plain
  // colours of the material: the shader lights each face by its normal. Only the flowers in
  // the pots stay soft, as the kit's plants do.
  function building(cx,cy,w,d,floors,col,accent,front=0){
    const ground=height(cx,cy),top=ground+3.3*floors+.55,eaves=top-ground,first=cloud.count;
    route.rainShelters.push([cx-w*.5-.4,cy-d*.5-.4,cx+w*.5+.4,cy+d*.5+.4,top+1.4]);
    const style=Math.abs(Math.round(cx*3+cy))%3;
    const stone=rgb('ccad83'),reveal=rgb('776048'),trimRand=random(Math.round(31*cx+57*cy));
    const palette=Math.max(0,stucco.indexOf(col));
    const terracotta=['ab5940','bb6745','d18259','9e513c'].map(rgb);
    const pitched=floors<3||style!==2;
    // The random draws of the soft house it replaces, so that the town after it stays as it was.
    const skip=n=>{for(let i=0;i<n;i++)rand(0,1)};
    for(const [nx,ny,width,depth] of [[0,-1,w,d],[0,1,w,d],[-1,0,d,w],[1,0,d,w]]){
      const tx=-ny,ty=nx,angle=Math.atan2(ty,tx);
      // The wall's frame: u along it from its middle, v into the house from its face, z from the ground.
      const g=makeFrame(cloud,[cx+nx*depth/2,cy+ny*depth/2],angle,ground);
      const put=(u,z,out,su,sz,c,normal=.18)=>cloud.add(cx+tx*u+nx*(depth/2+out),cy+ty*u+ny*(depth/2+out),z,su,normal,sz,c,angle);
      const street=front===0?ny<0:nx===front;
      const exposed=.89-.105*nx+.135*ny;
      const bays=Math.max(2,Math.round(width/3.3)),bay=width/bays;
      const across=Math.ceil(width/.52);
      for(let k=0;k<bays;k++)for(let level=0;level<floors;level++){
        const mid=(k+.5)*bay-width/2,shop=level===0&&(street||k%3===1);
        const [x,y,z]=[cx+tx*mid+nx*depth/2,cy+ty*mid+ny*depth/2,ground+level*3.3];
        facades.instances.push({x,y,z,c:tx,s:ty,scale:1,width:bay/3.3,tint:exposed,
          model:(shop?6:0)+palette});
      }
      skip((across+1)*(Math.floor(eaves/.48)+2));
      // The stone plinth, the wall band from the top storey to the cornice and the cornice.
      g.slab(-width/2-.08,width/2+.08,-.08,.2,-.4,.12,shade(stone,.86),FAR);
      g.slab(-width/2,width/2,0,.2,3.3*floors,eaves,col,PLASTER);
      g.slab(-width/2-.46,width/2+.46,-.46,0,eaves-.15,eaves+.15,cream,FAR);
      // Individual pantiles overhang the cornice and interrupt the roof silhouette; the
      // dark hollow under each one's lip.
      for(let u=-width/2;u<width/2;u+=.34){
        const c=terracotta[Math.floor(trimRand(0,4))];
        g.slab(u-.15,u+.15,-.54,0,eaves+.04,eaves+.27,shade(c,1.1),FAR);
        g.slab(u-.08,u+.08,-.555,-.53,eaves+.07,eaves+.15,shade(reveal,.70),NEAR);
      }
      // Quoins up both corners, long and short in turn, wrapping the corner.
      for(const side of [-1,1])for(let z=.26;z<eaves-.25;z+=.51){
        const wide=Math.round(z/.51)%2?.25:.41,c=shade(stone,trimRand(.81,1.12)),reach=1.5*wide;
        const [a,b]=side>0?[width/2-reach,width/2+.19]:[-width/2-.19,-width/2+reach];
        g.slab(a,b,-.19,0,z-.19,z+.19,c,FAR);
      }
      for(let k=0;k<bays;k++){
        const mid=(k+.5)*bay-width/2;
        for(let f=0;f<floors;f++){
          const sill=3.3*f+(f?.84:.50),half=bay*.30,base=3.3*f;
          // Real sills, steps and iron balconies project in front of the glazing.
          if(f===0&&(street||k%3===1))g.slab(mid-.4*bay,mid+.4*bay,-.68,0,-.01,.21,shade(stone,.85),FAR);
          else g.slab(mid-.275*bay,mid+.275*bay,-.25,0,base+.71-.07,base+.71+.07,stone,NEAR);
          if(f>0&&(street||(ny>0&&(k+f)%3===1))&&(k+style)%3!==1){
            const r=half+.23,deck=sill-.38,rail=deck+.84;
            g.slab(mid-r-.05,mid+r+.05,-1.06,0,deck-.12,deck+.02,shade(cream,.83),FAR);
            g.slab(mid-r,mid+r,-1.06,-.96,rail-.05,rail+.05,iron,NEAR);
            for(const side of [-1,1])g.slab(mid+side*r-.047,mid+side*r+.047,-1.01,0,rail-.047,rail+.047,iron,NEAR);
            for(let bar=-4;bar<=4;bar++){const u=mid+r*bar/4;g.slab(u-.034,u+.034,-1.044,-.976,deck+.02,rail,iron,CLOSE)}
            const pot=mid+r*.67;
            g.slab(pot-.17,pot+.17,-.86,-.52,deck+.02,deck+.45,terracotta[0],NEAR);
            const flowerRand=street?rand:trimRand;
            for(let n=0;n<8;n++)put(pot+flowerRand(-.25,.25),ground+deck+flowerRand(.44,.67),.70+flowerRand(-.12,.12),
              .12,.14,n%4?rgb('566c43'):rgb('b95d55'),.09);
          }
        }
        // The awning: stripes of canvas from the wall down and out, one in three cream, with a valance.
        if(street)for(let j=-5;j<=5;j++){
          const fabric=j%3===0?cream:accent,u=mid+j*bay*.081,hw=bay*.0405;
          const run=1.14,drop=.395,len=Math.hypot(run,drop);
          g.free([u,-run/2,3.055-drop/2],[hw,len/2,.04],[1,0,0],[0,-drop/len,run/len],fabric,FAR);
          g.slab(u-hw,u+hw,-1.2,-1.08,2.42,2.72,fabric,FAR);
        }
      }
      // The down pipe and its clamps.
      const pipe=-width/2+.24;
      g.slab(pipe-.035,pipe+.035,-.26,-.19,.1,eaves-.1,shade(iron,1.24),NEAR);
      for(let z=1;z<eaves;z+=2.6)g.slab(pipe-.06,pipe+.06,-.28,0,z-.03,z+.03,cream,CLOSE);
      if(street&&width>9){
        // Recessed shop door in its frame, brass pull, and the painted shop fascia with the name.
        for(const s of [-1,1])g.slab(s*.695-.07,s*.695+.07,-.35,0,.035,2.415,cream,FAR);
        g.slab(-.765,.765,-.35,0,2.245,2.415,cream,FAR);
        g.slab(-.625,.625,-.28,0,.035,2.245,iron,FAR);
        g.slab(.38,.46,-.4,-.28,.85,1.44,cream,CLOSE);
        const signs=['SOL','CAFE','PAN','BAR'];
        const glyphs={S:'111100111001111',O:'111101101101111',L:'100100100100111',C:'111100100100111',
          A:'010101111101101',F:'111100110100100',E:'111100110100111',P:'110101110100100',N:'101111111111101',
          B:'110101110101110',R:'110101110101101'};
        const word=signs[Math.abs(Math.round(cx+cy+nx))%4];
        g.slab(-1.935,1.935,-.38,0,3.09,3.81,accent,FAR);
        for(let m=0;m<word.length;m++)for(let n=0;n<15;n++)if(glyphs[word[m]][n]==='1'){
          const u=(m*4+n%3-(word.length*4-2)/2)*.17,z=3.60-Math.floor(n/3)*.091;
          g.slab(u-.075,u+.075,-.43,-.37,z-.04,z+.04,cream,NEAR);
        }
      }
      // Contact points follow the visible wall perimeter.
      for(let u=-width/2;u<=width/2;u+=.8)obstacle(cx+tx*u+nx*depth/2,cy+ty*u+ny*depth/2,.27);
    }
    // The flat roof over the walls (under the pitched roof its ceiling).
    const flat=makeFrame(cloud,[cx-w/2,cy-d/2],0,ground);
    flat.slab(0,w,0,d,eaves-.29,eaves+.05,rgb('afa18c'),FAR);
    for(let u=-w/2;u<=w/2;u+=1.35)for(let v=-d/2;v<=d/2;v+=1.35)rand(0,1);
    if(pitched){
      const half=w*.5+.40,rise=half*.37,y0=-d/2-.68;
      let rows=0,y1=0;
      for(let v=-d/2-.38;v<d/2+.49;v+=.62){rows++;y1=v+.3}
      for(let u=-half;u<=half;u+=.36)skip(rows);
      // Two planes of pantiles (SURFACE.tiles) from the eaves on the long walls to the ridge.
      const tile=rgb('b56546');
      for(const side of [-1,1]){
        const r=makeFrame(cloud,[cx+side*half,cy],side*Math.PI/2,ground);
        const [u0,u1]=side>0?[y0,y1]:[-y1,-y0];
        roofPlane(r,trimRand,{u0,u1,ve:0,ze:eaves+.06,vr:half,zr:eaves+.06+rise,tile,detail:false});
      }
      flat.slab(w/2-.21,w/2+.21,y0+d/2,y1+d/2,eaves+rise-.04,eaves+rise+.26,terracotta[2],FAR);
      // The gables on the short walls, under the slopes.
      for(const side of [-1,1]){
        const gf=makeFrame(cloud,[cx+w/2,cy+side*d/2],Math.PI/2,ground);
        gable(gf,{u0:side>0?-.2:0,u1:side>0?0:.2,v0:0,v1:w,ze:eaves+.148,vr:w/2,zr:eaves+rise,colour:shade(col,.9)});
      }
      const chimney=eaves+rise*.64,[hx,hy]=[w*.19,d*.18];
      flat.slab(w/2+hx-.46,w/2+hx+.46,d/2+hy-.56,d/2+hy+.56,chimney-.6,chimney+1.2,shade(col,.89),PLASTER);
      flat.slab(w/2+hx-.575,w/2+hx+.575,d/2+hy-.675,d/2+hy+.675,chimney+1.2,chimney+1.42,terracotta[0],FAR);
    }else{
      // A plant room with its louvres, and a mast with an aerial.
      const px=w/2+w*.21,py=d/2+d*.23;
      flat.slab(px-1.11,px+1.11,py-.35,py+1.67,eaves+.05,eaves+1.08,rgb('89918a'),FAR);
      for(let k=-4;k<=4;k++)flat.slab(px+k*.15-.05,px+k*.15+.05,py-.39,py-.35,eaves+.18,eaves+.88,iron,NEAR);
      const mx=w/2-w*.25,my=d/2+d*.27,tip=eaves+2.8;
      flat.slab(mx-.045,mx+.045,my-.045,my+.045,eaves+.05,tip,iron,NEAR);
      flat.slab(mx-.028,mx+.028,my,my+.8,tip-.188,tip-.132,iron,NEAR);
      for(let k=0;k<5;k++)flat.slab(mx-.48,mx+.48,my+k*.2-.028,my+k*.2+.028,tip-.188,tip-.132,iron,NEAR);
    }
    if(muted)return;
    const made={cx,cy,w,d,floors,ground,top,boxes:0,flowers:0,soft:0};
    for(let n=first;n<cloud.count;n++){
      const r=cloud.data.subarray(15*n,15*n+15);
      if(r[10]>=1.5)made.boxes++;
      else if(flowerTones.some(c=>c.every((v,k)=>Math.abs(v-r[6+k])<1e-6)))made.flowers++;
      else made.soft++;
    }
    route.townGrid.push(made);
  }

  for(let i=0;i<gridX.length-1;i++){if(due())yield;for(let j=0;j<gridY.length-1;j++){
    if(due())yield;
    const cx=gridX[i]+24,cy=gridY[j]+24;
    // Taper the footprint across the final metre of paving. Wide floor
    // splats otherwise protrude beyond the vertical kerb at regular intervals.
    const axis=[0],spacing=[1.8];
    for(const [d,span] of [[1.8,1.8],[3.6,1.8],[5.4,1.8],[7.2,1.8],[9,1.8],[10.8,1.8],
        [12.6,1.8],[14.25,1.42],[15.48,1.02],[16.4,.79],[17.04,.55],[17.49,.38],[17.81,.22]]){
      axis.unshift(-d);axis.push(d);spacing.unshift(span);spacing.push(span);
    }
    const slab=rgb('b8aba0');
    // Keep the building layout seed independent of the revised sidewalk grid.
    for(let i=0;i<17*17;i++)rand(0,1);
    for(let i=0;i<axis.length;i++)for(let j=0;j<axis.length;j++){
      const x=cx+axis[i],y=cy+axis[j];
      cloud.add(x,y,height(x,y)+.095,spacing[i]*.80,spacing[j]*.80,.032,slab,0,.98,5);
    }
    for(const side of [-1,1]){
      const f=1+Math.floor(rand(0,i===2?5:3.7));
      const args=[cx+side*8.15,cy,rand(10.7,13.2),rand(22,28),f,stucco[(i+2*j+(side+1))%6],awnings[(i+j)%3],side];
      if(pilotSide(i,j,side))redesigned.set(i+','+j,{cx:args[0],cy:args[1],w:args[2],d:args[3],side});
      else if(!blockTaken(i,j)){building(...args);continue}
      // Blocks of the new quarters: the old house is still laid out, so the
      // seed sequence of the remaining old town stays as it was, but discarded.
      const kept=[cloud,facades.instances,route.rainShelters];
      cloud=new Cloud(4096);facades.instances=[];route.rainShelters=[];muted=true;
      building(...args);
      [cloud,facades.instances,route.rainShelters]=kept;muted=false;
    }
    const kerb=rgb('b6aba0'),kerbFace=rgb('968a7e'),corner=17.42;
    function kerbStone(x,y,a,tone){
      const z=height(x,y);
      cloud.add(x,y,z+.065,.37,.075,.069,shade(kerbFace,tone),a);
      cloud.add(x,y,z+.146,.37,.10,.036,shade(kerb,tone),a);
    }
    for(const side of [-1,1]){
      for(let k=0;k<=124;k++){
        const d=corner*(2*k/124-1),tone=.97+.024*Math.sin(Math.floor(k/4.5)*15.7+side);
        kerbStone(cx+side*18.05,cy+d,Math.PI/2,tone);
        kerbStone(cx+d,cy+side*18.05,0,tone);
      }
      for(const sy of [-1,1])for(let k=1;k<7;k++){
        const a=k*Math.PI/14,x=cx+side*(corner+.63*Math.cos(a)),y=cy+sy*(corner+.63*Math.sin(a));
        kerbStone(x,y,Math.atan2(sy*Math.cos(a),-side*Math.sin(a)),.99);
      }
    }
    const bx=cx+5,by=cy-16.1,bz=height(bx,by);
    for(let k=-7;k<=7;k++){
      cloud.add(bx+k*.15,by,bz+.48,.13,.24,.09,rgb('955f43'));
      cloud.add(bx+k*.15,by+.23,bz+.82,.13,.07,.17,rgb('9e6d49'));
    }
    for(const side of [-1,1])cloud.add(bx+side*.77,by,bz+.25,.09,.16,.23,iron);
    plant(i===0&&j===3?'scan':(i+j)%3?'palm':'olive',cx-16.4,cy+15.2,rand(7.5,10.6));
    // The scan stands on the left corner of the first crossroads from the spawn.
    const tree=i===1&&j===0?'scan':(i+j)%2?'olive':'umbrella';
    plant(tree,cx+14.2,cy+15.9,rand(5.8,8.6));
    addStreetlights(cloud,route,height,i,j,line);
  }}
  for(const x of gridX){if(due())yield;for(const y of gridY){
    if(due())yield;
    for(let k=-3;k<=3;k++){
      const a=x+k*1.04,b=y-6.4;
      cloud.add(a,b,height(a,b)+.07,.27,.87,.014,cream,0,.93,6);
    }
  }}

  addMarket(cloud,route,height,obstacle);
  yield* addOldTownSteps(cloud,route,height,obstacle,facades,redesigned);
  yield* addTownscape(cloud,route,height,facades,obstacle);

  // Beach and sea run along the eastern edge of the road network. Every 1.5 m of
  // coast holds five surf splats and three foam patches; the shader moves them with
  // the swell (see seaSurface in render.js). The surf rows are the swash front, the
  // foam lace it leaves on the sand and the white bores of the last three broken
  // waves; they rest in the middle of their run. The material's fraction carries the
  // row and a seed. A generator of their own keeps the scenery after them unchanged.
  const surfRand=random(5821),foam=rgb('e4f0ec');
  for(let y=-980;y<=850;y+=1.5){
    if(due())yield;
    const coast=shoreline(y);
    for(let row=0;row<5;row++){if(due())yield;
      const tone=row<3?rand(.91,1.02):surfRand(.91,1.02);
      cloud.add(coast+24,y,.05,surfRand(.30,.46),surfRand(1.0,1.45),.04,shade(foam,tone),surfRand(-.06,.06),.9,6,0,0,
        M.surfFoam+(row+surfRand(0,.9))/5);
    }
    for(let j=0;j<3;j++){if(due())yield;
      const x=coast+rand(8,390);
      cloud.add(x,y,.07,rand(.16,.62),rand(1.2,4.6),.04,shade(rgb('84bebd'),rand(.84,1.09)),rand(-.33,.33),.6,5,0,0,
        M.seaFoam+surfRand(0,.99));
    }
  }
  plantMediterraneanGrove(route,plant);
  for(let j=0;j<8;j++){
    if(due())yield;
    const y=178+j*13,x=shoreline(y)-13,z=height(x,y);
    building(x,y,4.3,4.1,1,stucco[j%6],awnings[j%3]);
    // Its canopy, inside the cornice under the eaves as the soft row it replaces was.
    cloud.box([x,y,z+3.835],[2.4,2.5,.115],0,awnings[j%3]);
  }
  // The lighthouse stands on the head of the harbour mole (harbour-build.js).

  addArch(cloud,route,height);
  for(let j=0;j<2500;j++){
    if(due())yield;
    const x=rand(55,585),y=rand(-885,-410);
    if(route.nearest(x,y).d<8.5)continue;
    const z=height(x,y),h=rand(.55,4.4);
    const bare=duneField(x,y)>.25&&duneCover(x,y)<.22;
    if(j%8===0){
      if(bare)continue;
      const col=rgb('67724f');
      for(let k=0;k<17;k++){if(due())yield;cloud.add(x,y,z+h*k/16,h*.057,h*.057,h*.073,col);}
      for(const s of [-1,1]){if(due())yield;
        for(let k=0;k<6;k++)cloud.add(x+s*h*.032*k,y,z+h*(.43+.002*k*k),h*.052,h*.05,h*.059,col);
        for(let k=0;k<6;k++)cloud.add(x+s*h*.16,y,z+h*(.48+.034*k),h*.052,h*.05,h*.06,col);
      }
    }else{
      const r=rand(.13,1.28),col=shade(rgb('ab7f60'),rand(.78,1.1)),a=rand(0,TAU);
      if(!bare)cloud.add(x,y,z+.08,r,r*.75,r*.46,col,a);
    }
  }
}

// Headlands carry sea mist. The other banks sit in low forest clearings.
export function* addMistAndFields(cloud,route,height){
  const rand=random(817),fog=rgb('d6dcd2');
  for(const [x,y,rx,ry] of [[637,92,49,108],[665,330,66,100],[-1160,890,136,68],[-800,1440,105,82]]){
    if(due())yield;
    for(let j=0;j<150;j++){if(due())yield;
      const a=rand(0,TAU),r=Math.sqrt(rand(0,1)),px=x+rx*r*Math.cos(a),py=y+ry*r*Math.sin(a);
      cloud.add(px,py,Math.max(0,height(px,py))+rand(.5,2.7),rand(7,18),rand(7,20),rand(.52,1.4),
        fog,rand(0,TAU),rand(.032,.077)*(1.2-.5*r),8,0,0,7);
    }
  }
  const ochre=rgb('c5a052'),green=rgb('869154'),soil=rgb('9c7951');
  addCornfield(cloud,route,height);
  yield* addFarmlandSteps(cloud,route,height);
  // Larger tussocks and their seed heads carry the roadside vegetation into the distance.
  // Side roads and tracks (side-roads.js) keep the vegetation of their zone instead.
  for(const road of route.roads.filter(r=>!r.lane)){if(due())yield;for(let s=0;s<road.length;s+=.80){
    if(due())yield;
    const p=road.at(s),off=rand(6.6,31)*(rand(0,1)<.5?-1:1);
    const x=p.x+p.nx*off,y=p.y+p.ny*off;
    if(inTown(x,y)||townscapeAt(x,y)||shoreline(y)-x<8||route.nearest(x,y,true).d<6.2||fieldAt(x,y))continue;
    // The shrine lane came later: its random draws stay, its tussocks do not.
    const shrine=route.shrine,hidden=route.nearest(x,y).d<6.2||!!shrine&&(road===shrine.road?shrine.court(x,y)<3:shrine.clear(x,y));
    const basin=mesaValley(x,y)>.08;
    const z=height(x,y),h=rand(.21,.76),dry=y< -400&&x>55||basin;
    const col=shade(dry?ochre:green,rand(.68,1.10));
    for(let k=0;k<6;k++){
      const a=k*2.40+rand(-.25,.25),r=rand(.12,.48),dx=r*Math.cos(a),dy=r*Math.sin(a);
      const end=[x+dx,y+dy,z+h*rand(.67,1.10)];
      if(basin){
        const knee=[x+dx*.46,y+dy*.46,z+.68*(end[2]-z)];
        hidden||cloud.stroke([x+dx*.18,y+dy*.18,z],knee,.017,col,.94,8,.010);
        hidden||cloud.stroke(knee,end,.012,shade(col,1.08),.94,8,.008);
        if(k<2&&!hidden)cloud.stroke(end,[end[0]+.085*Math.cos(a),end[1]+.085*Math.sin(a),end[2]+.075],
          .016,shade(col,1.27),.92,8,.009);
        continue;
      }
      hidden||cloud.stroke([x+dx*.22,y+dy*.22,z],end,.062,col,.94,8,.028);
      if(k<2&&!hidden)cloud.add(...end,.043,.039,.102,shade(dry?ochre:green,1.22),a,.94,8,0,0,8);
    }
  }}
}
