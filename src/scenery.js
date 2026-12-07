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
import {addFarmland,fieldAt} from './farmland.js';
import {addTownscape,blockTaken,townscapeAt} from './townscape.js';
import {addOldTown,pilotSide} from './buildings/old-town.js';

export function populateZones(cloud,route,height,plant){
  const rand=random(3419),cream=rgb('e5d6b3'),iron=rgb('343c40');
  const facades=makeFacades();
  route.rainShelters=[];
  cloud.facades=facades;
  const awnings=['ad4d36','436e66','cb9548'].map(rgb);
  let muted=false;
  // The footprints the redesigned houses take over (buildings/old-town.js).
  const redesigned=new Map();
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
  function building(cx,cy,w,d,floors,col,accent,front=0){
    const ground=height(cx,cy),top=ground+3.3*floors+.55;
    route.rainShelters.push([cx-w*.5-.4,cy-d*.5-.4,cx+w*.5+.4,cy+d*.5+.4,top+1.4]);
    const style=Math.abs(Math.round(cx*3+cy))%3;
    const stone=rgb('ccad83'),reveal=rgb('776048'),trimRand=random(Math.round(31*cx+57*cy));
    const palette=Math.max(0,stucco.indexOf(col));
    const terracotta=['ab5940','bb6745','d18259','9e513c'].map(rgb);
    const pitched=floors<3||style!==2;
    // Each facade is a field of independent pigment samples, including its glazing.
    for(const [nx,ny,width,depth] of [[0,-1,w,d],[0,1,w,d],[-1,0,d,w],[1,0,d,w]]){
      const tx=-ny,ty=nx,angle=Math.atan2(ty,tx);
      const put=(u,z,out,su,sz,c,normal=.18)=>cloud.add(cx+tx*u+nx*(depth/2+out),cy+ty*u+ny*(depth/2+out),z,su,normal,sz,c,angle);
      const street=front===0?ny<0:nx===front;
      const exposed=.89-.105*nx+.135*ny;
      const pos=(u,z,out)=>[cx+tx*u+nx*(depth/2+out),cy+ty*u+ny*(depth/2+out),z];
      const rail=(u,v,out,u2,v2,out2,r,c)=>cloud.stroke(pos(u,v,out),pos(u2,v2,out2),r,c);
      const bays=Math.max(2,Math.round(width/3.3)),bay=width/bays;
      const across=Math.ceil(width/.52);
      for(let k=0;k<bays;k++)for(let level=0;level<floors;level++){
        const mid=(k+.5)*bay-width/2,shop=level===0&&(street||k%3===1);
        const [x,y,z]=pos(mid,ground+level*3.3,0);
        facades.instances.push({x,y,z,c:tx,s:ty,scale:1,width:bay/3.3,tint:exposed,
          model:(shop?6:0)+palette});
      }
      for(let j=0;j<=across;j++){
        const u=(j/across-.5)*width;
        // Continue the established layout seed for the buildings down the street.
        for(let l=-1;l<=(top-ground)/.48;l++)rand(0,1);
        put(u,ground-.13,0,.43,.20,shade(stone,exposed*.86));
        put(u,top-.33,0,.43,.32,shade(col,exposed));
        put(u,top,.09,.40,.12,shade(cream,exposed),.30);
      }
      // Individual pantiles overhang the cornice and interrupt the roof silhouette.
      for(let u=-width/2;u<width/2;u+=.34){
        const c=terracotta[Math.floor(trimRand(0,4))];
        put(u,top+.15,.15,.145,.11,shade(c,exposed*1.1),.31);
        put(u,top+.11,.39,.091,.050,shade(reveal,.70),.046);
      }
      for(const side of [-1,1])for(let z=.26;z<top-ground-.25;z+=.51){
        const wide=Math.round(z/.51)%2?.25:.41;
        put(side*(width/2-wide*.50),ground+z,.10,wide,.19,shade(stone,exposed*trimRand(.81,1.12)),.09);
      }
      for(let k=0;k<bays;k++){
        const mid=(k+.5)*bay-width/2;
        for(let f=0;f<floors;f++){
          const sill=ground+3.3*f+(f?.84:.50);
          const half=bay*.30;
          const floorBase=ground+3.3*f;
          // Real sills, steps and iron balconies project in front of the glazing.
          if(f===0&&(street||k%3===1)){
            put(mid,ground+.10,.32,bay*.32,.085,shade(stone,.85),.29);
          }else{
            rail(mid-bay*.25,floorBase+.71,.16,mid+bay*.25,floorBase+.71,.16,.070,stone);
          }
          if(f>0&&(street||(ny>0&&(k+f)%3===1))&&(k+style)%3!==1){
            const r=half+.23,deck=sill-.38;
            put(mid,deck,.52,r*.70,.13,shade(cream,.83),.54);
            rail(mid-r,deck+.84,1.01,mid+r,deck+.84,1.01,.051,iron);
            for(const side of [-1,1])
              rail(mid+side*r,deck+.84,.13,mid+side*r,deck+.84,1.01,.047,iron);
            for(let bar=-4;bar<=4;bar++)rail(mid+r*bar/4,deck,1.01,mid+r*bar/4,deck+.84,1.01,.034,iron);
            const pot=mid+r*.67;
            put(pot,deck+.23,.69,.19,.24,terracotta[0],.17);
            const flowerRand=street?rand:trimRand;
            for(let n=0;n<8;n++)put(pot+flowerRand(-.25,.25),deck+flowerRand(.44,.67),.70+flowerRand(-.12,.12),
              .12,.14,n%4?rgb('566c43'):rgb('b95d55'),.09);
          }
        }
        if(street)for(let j=-5;j<=5;j++){
          const fabric=j%3===0?cream:accent,u=mid+j*bay*.081;
          rail(u,ground+3.00,.16,u,ground+2.66,1.14,.135,fabric);
          put(u,ground+2.57,1.14,.16,.12,fabric,.071);
        }
      }
      const pipe=-width/2+.24;
      rail(pipe,ground+.22,.22,pipe,top-.11,.22,.071,shade(iron,1.24));
      for(let z=ground+1;z<top;z+=2.6)put(pipe,z,.27,.11,.053,cream,.048);
      if(street&&width>9){
        // Recessed shop door, brass pull, display glass and painted shop fascia.
        for(let j=-5;j<=5;j++)for(let k=0;k<14;k++)
          put(j*.139,ground+.12+k*.17,.25,.102,.127,k===13||Math.abs(j)===5?cream:iron,.08);
        for(let k=0;k<6;k++)put(.42,ground+.92+k*.09,.36,.038,.06,cream,.05);
        const signs=['SOL','CAFE','PAN','BAR'];
        const glyphs={S:'111100111001111',O:'111101101101111',L:'100100100100111',C:'111100100100111',
          A:'010101111101101',F:'111100110100100',E:'111100110100111',P:'110101110100100',N:'101111111111101',
          B:'110101110101110',R:'110101110101101'};
        const word=signs[Math.abs(Math.round(cx+cy+nx))%4];
        for(let j=-11;j<=11;j++)put(j*.16,ground+3.45,.24,.14,.29,accent,.11);
        for(let m=0;m<word.length;m++)for(let n=0;n<15;n++)if(glyphs[word[m]][n]==='1'){
          const u=(m*4+n%3-(word.length*4-2)/2)*.17;
          put(u,ground+3.60-Math.floor(n/3)*.091,.39,.09,.055,cream,.035);
        }
      }
      // Contact points follow the visible wall perimeter.
      for(let u=-width/2;u<=width/2;u+=.8)obstacle(cx+tx*u+nx*depth/2,cy+ty*u+ny*depth/2,.27);
    }
    for(let u=-w/2;u<=w/2;u+=1.35)for(let v=-d/2;v<=d/2;v+=1.35)
      cloud.add(cx+u,cy+v,top-.12,1,1,.14,shade(rgb('afa18c'),rand(.94,1.06)));
    for(let u=-w*.48;u<=w*.48;u+=1.25){
      for(let v=.4;v<2.1+floors;v+=1.0){
        const x=cx+u+v*.26,y=cy-d*.5-v;
        cloud.add(x,y,height(x,y)+.095,.91,.85,.042,rgb('5e5853'),0,.39*(1-v/(3.1+floors)),7);
      }
    }
    if(pitched){
      const half=w*.5+.40,rise=half*.37;
      for(let u=-half;u<=half;u+=.36)for(let v=-d/2-.38;v<d/2+.49;v+=.62){
        const h=top+(half-Math.abs(u))*.37;
        const row=Math.floor(v/.62),c=terracotta[Math.abs(row+Math.floor(u/.36)*3)%4];
        cloud.add(cx+u,cy+v,h,.26,.45,.105,shade(c,(u>0?.85:1.04)*rand(.95,1.04)),0,.98,8,-Math.sign(u)*.37,0);
      }
      for(let v=-d/2-.3;v<d/2+.4;v+=.56)cloud.add(cx,cy+v,top+rise+.09,.17,.38,.14,terracotta[2]);
      for(const side of [-1,1])for(let u=-w/2;u<w/2;u+=.52)
        for(let h=.20;h<(half-Math.abs(u))*.37;h+=.40)
          cloud.add(cx+u,cy+side*d/2,top+h,.38,.16,.31,shade(col,.9));
      const chimney=top+rise*.64;
      for(let k=0;k<6;k++)cloud.add(cx+w*.19,cy+d*.18,chimney+k*.23,.37,.45,.22,shade(col,.89));
      cloud.add(cx+w*.19,cy+d*.18,chimney+1.30,.46,.54,.12,terracotta[0]);
    }else{
      const px=cx+w*.21,py=cy+d*.23;
      for(let k=0;k<5;k++)cloud.add(px,py+k*.33,top+.51,.89,.28,.46,rgb('89918a'));
      for(let k=-4;k<=4;k++)cloud.add(px+k*.15,py-.20,top+.53,.046,.09,.28,iron);
      const mast=[cx-w*.25,cy+d*.27,top+.08],tip=[mast[0],mast[1],top+2.8];
      cloud.stroke(mast,tip,.045,iron);
      for(let k=0;k<5;k++)cloud.stroke([tip[0]-.48,tip[1]+k*.20,tip[2]-.16],[tip[0]+.48,tip[1]+k*.20,tip[2]-.16],.028,iron);
    }
  }

  for(let i=0;i<gridX.length-1;i++)for(let j=0;j<gridY.length-1;j++){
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
  }
  for(const x of gridX)for(const y of gridY){
    for(let k=-3;k<=3;k++){
      const a=x+k*1.04,b=y-6.4;
      cloud.add(a,b,height(a,b)+.07,.27,.87,.014,cream,0,.93,6);
    }
  }

  addMarket(cloud,route,height,obstacle);
  addOldTown(cloud,route,height,obstacle,facades,redesigned);
  addTownscape(cloud,route,height,facades,obstacle);

  // Beach and sea run along the eastern edge of the road network. Every 1.5 m of
  // coast holds five surf splats and three foam patches; the shader moves them with
  // the swell (see seaSurface in render.js). The surf rows are the swash front, the
  // foam lace it leaves on the sand and the white bores of the last three broken
  // waves; they rest in the middle of their run. The material's fraction carries the
  // row and a seed. A generator of their own keeps the scenery after them unchanged.
  const surfRand=random(5821),foam=rgb('e4f0ec');
  for(let y=-980;y<=850;y+=1.5){
    const coast=shoreline(y);
    for(let row=0;row<5;row++){
      const tone=row<3?rand(.91,1.02):surfRand(.91,1.02);
      cloud.add(coast+24,y,.05,surfRand(.30,.46),surfRand(1.0,1.45),.04,shade(foam,tone),surfRand(-.06,.06),.9,6,0,0,
        M.surfFoam+(row+surfRand(0,.9))/5);
    }
    for(let j=0;j<3;j++){
      const x=coast+rand(8,390);
      cloud.add(x,y,.07,rand(.16,.62),rand(1.2,4.6),.04,shade(rgb('84bebd'),rand(.84,1.09)),rand(-.33,.33),.6,5,0,0,
        M.seaFoam+surfRand(0,.99));
    }
  }
  plantMediterraneanGrove(route,plant);
  for(let j=0;j<8;j++){
    const y=178+j*13,x=shoreline(y)-13,z=height(x,y);
    building(x,y,4.3,4.1,1,stucco[j%6],awnings[j%3]);
    for(let k=-3;k<=3;k++)cloud.add(x+k*.62,y,z+3.88,.5,2.1,.20,awnings[j%3]);
  }
  // The lighthouse stands on the head of the harbour mole (harbour-build.js).

  addArch(cloud,route,height);
  for(let j=0;j<2500;j++){
    const x=rand(55,585),y=rand(-885,-410);
    if(route.nearest(x,y).d<8.5)continue;
    const z=height(x,y),h=rand(.55,4.4);
    const bare=duneField(x,y)>.25&&duneCover(x,y)<.22;
    if(j%8===0){
      if(bare)continue;
      const col=rgb('67724f');
      for(let k=0;k<17;k++)cloud.add(x,y,z+h*k/16,h*.057,h*.057,h*.073,col);
      for(const s of [-1,1]){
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
export function addMistAndFields(cloud,route,height){
  const rand=random(817),fog=rgb('d6dcd2');
  for(const [x,y,rx,ry] of [[637,92,49,108],[665,330,66,100],[-1160,890,136,68],[-800,1440,105,82]]){
    for(let j=0;j<150;j++){
      const a=rand(0,TAU),r=Math.sqrt(rand(0,1)),px=x+rx*r*Math.cos(a),py=y+ry*r*Math.sin(a);
      cloud.add(px,py,Math.max(0,height(px,py))+rand(.5,2.7),rand(7,18),rand(7,20),rand(.52,1.4),
        fog,rand(0,TAU),rand(.032,.077)*(1.2-.5*r),8,0,0,7);
    }
  }
  const ochre=rgb('c5a052'),green=rgb('869154'),soil=rgb('9c7951');
  addCornfield(cloud,route,height);
  addFarmland(cloud,route,height);
  // Larger tussocks and their seed heads carry the roadside vegetation into the distance.
  // Side roads and tracks (side-roads.js) keep the vegetation of their zone instead.
  for(const road of route.roads.filter(r=>!r.lane))for(let s=0;s<road.length;s+=.80){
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
  }
}
