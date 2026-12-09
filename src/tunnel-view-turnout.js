import {clamp,random,rgb,shade} from './cloud.js';
import {smooth} from './regions.js';
import {makeTrafficCar} from './traffic.js';
import {boreXY as xy,boreX as tx,boreY as ty,terrace,northApron,southApron,tunnelHeading,wawonaMain} from './yosemite-road.js';
import {pixelFont} from './yosemite-portal.js';
import {due} from './engine/steps.js';

// The Tunnel View turnout: worn asphalt with painted bays, a low wall of
// rough granite along both drops, a lookout of granite flags at the valley
// end, an interpretive panel, the National Park sign, bear-proof bins and two
// parked cars. All in station coordinates of the bore: s along the bore
// towards the valley, u across it (positive on the turnout side).
const yaw=Math.atan2(ty,tx);
const asphalt=rgb('58585a'),patch=rgb('4a4a4c'),worn=rgb('6c6a66'),paint=rgb('e6e2d6');
const rubble=['8f8b82','a19c90','7f7c76','aaa293','989a96'].map(rgb),cap=rgb('b4afa3'),mortar=rgb('5f5b54');
const flags=['a9a59c','b6b1a5','9d9a93'].map(rgb),brown=rgb('5b4130'),postWood=rgb('4c3a2c');
const steel=rgb('4f4335'),cream=rgb('efe9d6');

export function* addTunnelViewTurnout(land,route,height,obstacle){
  const rand=random(660421);
  const at=(s,u)=>{const [x,y]=xy(s,u);return [x,y,height(x,y)]};
  const slope=(x,y)=>[(height(x+.2,y)-height(x-.2,y))*2.5,(height(x,y+.2)-height(x,y-.2))*2.5];
  // A plate in a vertical plane: thin along the station direction a (0 for a
  // face across the bore, π/2 for a face along it).
  function plate(s,u,z,thin,wide,high,col,a,alpha=.995,material=32){
    const [x,y]=xy(s,u);
    land.add(x,y,z,thin,wide,high,col,yaw+a,alpha,8,0,0,material);
  }
  const {start,end,edge}=terrace,lotZ=s=>height(...xy(s,(edge-.6)));
  const inLot=(s,u)=>northApron(s,u)>-.05||southApron(...xy(s,u))>-.05;
  const lookout=end-2.65;

  // Asphalt: one dense layer of the road material, darker patches where it
  // was repaired, lighter where the wheels turn into the bays.
  for(let s=start-.6;s<end+.3;s+=.34){if(due())yield;for(let u=-8;u<edge+.4;u+=.34){if(due())yield;
    const ss=s+rand(-.04,.04),uu=u+rand(-.04,.04);
    if(!inLot(ss,uu)||ss>lookout+.1&&uu>4.4)continue;
    const [x,y,z]=at(ss,uu),[gx,gy]=slope(x,y);
    if(route.nearest(x,y).d<4.25)continue;
    const repair=smooth((Math.sin(.9*ss+.3)*Math.cos(1.3*uu)-.55)/.15)*(uu>4.6?1:0);
    const turning=Math.exp(-(((uu-5.2)/1.1)**2))*.6;
    let c=shade(asphalt,(.97+.05*Math.sin(.41*ss-.67*uu))*rand(.985,1.015));
    c=c.map((v,k)=>v+(patch[k]-v)*repair*.8+(worn[k]-v)*turning*.35);
    land.add(x,y,z+.062,.27,.27,.018,c,yaw,.99,4,gx,gy,11);
  }}
  // Aggregate, oil drops in the bays and pine needles blown against the walls.
  for(let i=0;i<5200;i++){if(due())yield;
    const s=rand(start,end),u=rand(-7,edge);
    if(!inLot(s,u)||Math.abs(u)<4.2)continue;
    const [x,y,z]=at(s,u),r=rand(.018,.05),light=rand(0,1)<.5?rand(.62,.8):rand(1.15,1.45);
    land.add(x,y,z+.082,r,r*rand(.6,1),r*.25,shade(asphalt,light),rand(0,6.3),rand(.55,.85),5);
  }
  const bays=[start+.55,start+3.25,start+5.95];
  for(let b=0;b<2;b++){if(due())yield;
    const s=(bays[b]+bays[b+1])*.5;
    for(let k=0;k<26;k++){if(due())yield;
      const ds=rand(-.6,.6),du=rand(-.9,.9),[x,y,z]=at(s+ds,7.0+du),r=rand(.06,.22);
      land.add(x,y,z+.08,r*1.4,r,.006,shade(rgb('2e2d2c'),rand(.8,1.2)),rand(0,6.3),rand(.18,.42),5);
    }
  }
  for(let i=0;i<1400;i++){if(due())yield;
    const wallSide=rand(0,1)<.6,s=wallSide?rand(start,end-.6):rand(lookout,end-.6);
    const u=wallSide?edge-.62-Math.abs(rand(-1,1))**3*1.6:rand(4.6,edge-.6);
    if(!inLot(s,u))continue;
    const [x,y,z]=at(s,u),length=rand(.04,.09);
    land.add(x,y,z+.086,length,.006,.006,shade(rgb(rand(0,1)<.7?'8a6a45':'a68a5c'),rand(.8,1.1)),rand(0,6.3),.85,5);
  }
  // Painted bays: crisp lines of short dashes of road paint, and a stop bar.
  function line(s0,u0,s1,u1,width){
    const n=Math.ceil(Math.hypot(s1-s0,u1-u0)/.16),a=Math.atan2(u1-u0,s1-s0);
    for(let i=0;i<=n;i++){
      const s=s0+(s1-s0)*i/n,u=u0+(u1-u0)*i/n,[x,y,z]=at(s,u),[gx,gy]=slope(x,y);
      land.add(x,y,z+.088,.1,width,.008,shade(paint,rand(.92,1.02)),yaw+a,.95,6,gx,gy,67);
    }
  }
  for(const s of bays){if(due())yield;line(s,4.75,s,edge-1.05,.05);}
  line(bays[0],edge-1.05,bays[2],edge-1.05,.04);
  // Hatched margin in front of the lookout keeps the walking area free.
  line(lookout-.15,4.75,lookout-.15,edge-.65,.05);
  for(let k=0;k<5;k++){if(due())yield;
    const u=5.0+k*.85;
    line(bays[2]+.25,u,lookout-.3,u+.75,.045);
  }
  // A flagged lookout at the valley end, a step above the asphalt.
  for(let s=lookout;s<end-.05;s+=.62){if(due())yield;for(let u=4.55;u<edge-.5;u+=.58){if(due())yield;
    const tone=shade(flags[Math.floor(rand(0,3))],rand(.88,1.06));
    for(let i=0;i<4;i++){if(due())yield;for(let j=0;j<4;j++){
      const ss=s+.08+i*.14,uu=u+.08+j*.13;
      if(ss>end-.08||uu>edge-.5)continue;
      const [x,y,z]=at(ss,uu);
      land.add(x,y,lotZ(ss)+.12,.085,.08,.02,shade(tone,rand(.96,1.04)),yaw,.995,8,0,0,32);
    }}
    const [x,y]=xy(s+.3,u+.3);
    land.add(x,y,lotZ(s)+.07,.32,.3,.04,shade(mortar,.9),yaw,.99,8,0,0,32);
  }}
  // Kerb of the lookout.
  for(let u=4.5;u<edge-.45;u+=.11){if(due())yield;
    plate(lookout-.02,u,lotZ(lookout)+.07,.03,.07,.07,shade(cap,rand(.86,.98)),0);
    const [x,y]=xy(lookout+.06,u);
    land.add(x,y,lotZ(lookout)+.135,.07,.07,.02,shade(cap,rand(.95,1.05)),yaw,.99,8,0,0,32);
  }
  for(let s=lookout;s<end-.05;s+=.11){if(due())yield;plate(s,4.48,lotZ(s)+.07,.03,.07,.07,shade(cap,rand(.86,.98)),Math.PI/2);}

  // Low walls of rough granite rubble with a cap of flat slabs. at(t,o) maps
  // a distance t along the wall and o across it (positive outwards) to the
  // ground plan; floor(t) is the level of the walking side. The outer face
  // reaches down the slope as a retaining wall.
  function solid(x,y,r){
    const key=Math.floor(x/20)+','+Math.floor(y/20);
    if(!route.obstacles.has(key))route.obstacles.set(key,[]);
    route.obstacles.get(key).push({x,y,r});
  }
  function* wall(at,length,floor){
    const thick=.27,top=.78,normal=t=>{
      const [ax,ay]=at(t,-.5),[bx,by]=at(t,.5);
      return Math.atan2(by-ay,bx-ax);
    };
    const put=(t,o,z,thin,wide,high,col,alpha=.995)=>{
      const [x,y]=at(t,o);land.add(x,y,z,thin,wide,high,col,normal(t),alpha,8,0,0,32);
    };
    const courses=[];
    for(let h=-1.6;h<top-.08;){if(due())yield;const c=rand(.17,.29);courses.push([h,Math.min(top-.06,h+c)]);h+=c}
    for(const side of [-1,1]){if(due())yield;
      for(const [h0,h1] of courses){if(due())yield;for(let t0=-rand(0,.4);t0<length;){if(due())yield;
        const span=rand(.26,.62),t1=Math.min(length,t0+span),tone=shade(rubble[Math.floor(rand(0,5))],rand(.82,1.08));
        const swell=rand(.015,.05);
        for(let t=Math.max(0,t0)+.04;t<t1-.025;t+=.075)for(let h=h0+.035;h<h1-.02;h+=.07){
          const [x,y]=at(t,side*thick),z=floor(t)+h;
          if(z<height(x,y)-.12)continue;
          const cu=2*(t-(t0+t1)*.5)/(t1-t0),ch=2*(h-(h0+h1)*.5)/(h1-h0);
          const bulge=swell*Math.max(0,1-cu*cu)*Math.max(0,1-ch*ch);
          put(t,side*(thick+bulge),z,.026,.05,.045,shade(tone,(1-.14*Math.max(Math.abs(cu),Math.abs(ch))**5)*(1+.06*ch)*rand(.96,1.04)));
        }
        t0=t1;
      }}
      // Mortar behind the stones.
      for(let t=.06;t<length;t+=.16){if(due())yield;for(let h=-1.55;h<top-.05;h+=.15){if(due())yield;
        const [x,y]=at(t,side*(thick-.025));
        if(floor(t)+h<height(x,y)-.12)continue;
        put(t,side*(thick-.025),floor(t)+h,.02,.09,.085,shade(mortar,rand(.9,1.05)),.99);
      }}
    }
    // Cap slabs, slightly overhanging, with a lighter weathered top.
    for(let t0=-.05;t0<length+.05;){if(due())yield;
      const span=rand(.55,.95),tone=shade(cap,rand(.86,1.04));
      for(let t=t0+.05;t<Math.min(length+.08,t0+span)-.03;t+=.09){if(due())yield;for(let o=-thick-.05;o<=thick+.05;o+=.09){if(due())yield;
        const [x,y]=at(t,o);
        land.add(x,y,floor(t)+top+.04,.06,.06,.018,shade(tone,rand(.96,1.04)),normal(t),.995,8,0,0,32);
        if(Math.abs(o)>thick)put(t,o,floor(t)+top-.03,.02,.055,.05,shade(tone,.86));
      }}
      t0+=span;
    }
    for(let t=.3;t<length;t+=.7){if(due())yield;solid(...at(t,0),.42);}
  }
  const lotWall=function*(s0,u0,s1,u1){
    const length=Math.hypot(s1-s0,u1-u0),ds=(s1-s0)/length,du=(u1-u0)/length;
    yield* wall((t,o)=>xy(s0+ds*t-du*o,u0+du*t+ds*o),length,t=>lotZ(clamp(s0+ds*t,start,end)));
  };
  yield* lotWall(start-.2,edge-.3,end-.3,edge-.3);
  yield* lotWall(end-.3,edge-.3,end-.3,4.6);
  // The same wall follows the valley side of the road beyond the turnout.
  {
    const road=wawonaMain,from=road.length-27,to=road.length-2.5,offset=-6.2;
    const at=(t,o)=>{const p=road.at(from+t);return [p.x+p.nx*(offset-o),p.y+p.ny*(offset-o)]};
    (yield* wall(at,to-from,t=>{const p=road.at(from+t);return height(p.x+p.nx*(offset+1.2),p.y+p.ny*(offset+1.2))}));
  }

  // The interpretive panel: a slanted board on two posts at the lookout.
  {
    const s0=end-1.05,u0=6.35,width=1.5,deep=.62,tiltUp=.62;
    for(const du of [-.55,.55]){if(due())yield;
      const [x,y]=xy(s0,u0+du),z=lotZ(s0)+.12;
      land.stroke([x,y,z],[x,y,z+.86],.055,postWood,.995,32);
      obstacle(s0,u0+du,.12);
    }
    // Board centre at 1 m; it rises towards the valley.
    const centre=lotZ(s0)+1.02;
    for(let i=0;i<=Math.ceil(width/.05);i++){if(due())yield;for(let j=0;j<=Math.ceil(deep/.05);j++){if(due())yield;
      const across=-width/2+i*.05,along=-deep/2+j*.05;
      const s=s0+along*Math.cos(tiltUp),z=centre+along*Math.sin(tiltUp),u=u0+across;
      const frame=Math.abs(across)>width/2-.06||Math.abs(along)>deep/2-.06;
      let c=brown;
      if(!frame){
        // A painted panorama on the upper half, lines of text below.
        const v=(along+deep/2)/deep,h=(across+width/2)/width;
        if(v>.5){
          const ridge=.62+.18*Math.sin(h*9.5)+.12*Math.sin(h*23)-.25*Math.exp(-(((h-.3)/.05)**2));
          c=v>ridge+.5*(1-ridge)?rgb('a7c4d8'):v>.62?rgb('c8c4b8'):rgb('3f5a3e');
          if(Math.abs(h-.78)<.012&&v>.6&&v<.86)c=rgb('f2f2ee');
        }else c=(Math.floor(v*16)%2===0&&h>.08&&h<.92&&Math.sin(h*70+v*5)>-.4)?rgb('3b3a36'):cream;
      }
      const [x,y]=xy(s,u);
      land.add(x,y,z,.03,.03,.012,c,yaw,.995,8,tx*Math.tan(tiltUp),ty*Math.tan(tiltUp),0);
    }}
  }
  // The park sign at the entrance faces the traffic leaving the tunnel.
  {
    const s0=start+.15,u0=edge+.25,text='TUNNEL VIEW',cell=.085;
    const glyphs=[...text].map(ch=>pixelFont[ch]??pixelFont[' ']);
    const span=glyphs.reduce((w,g)=>w+(g[0].length+1)*cell,-cell),boardW=span+.36,boardH=5*cell+.32,base=lotZ(start)+.95;
    for(const du of [-boardW*.36,boardW*.36]){if(due())yield;
      const [x,y]=xy(s0+.04,u0+du),z=height(x,y);
      land.stroke([x,y,z-.2],[x,y,base+boardH+.08],.06,postWood,.995,32);
      obstacle(s0,u0+du,.12);
    }
    for(let u=-boardW/2;u<=boardW/2;u+=.05){if(due())yield;for(let h=0;h<=boardH;h+=.05){if(due())yield;
      const rim=Math.min(boardW/2-Math.abs(u),Math.min(h,boardH-h))<.05;
      // Two boards back to back: the letters must not show through the back.
      plate(s0,u0+u,base+h,.02,.035,.035,shade(brown,rim?.72:rand(.97,1.03)),0);
      plate(s0+.09,u0+u,base+h,.02,.035,.035,shade(brown,rim?.66:.8*rand(.97,1.03)),0);
    }}
    let left=-span/2;
    for(const rows of glyphs){if(due())yield;
      rows.forEach((row,j)=>[...row].forEach((pixel,i)=>{
        if(pixel!=='1')return;
        // Read from the tunnel side, u runs to the left.
        plate(s0-.035,u0-(left+i*cell+cell*.5),base+.16+(4-j)*cell+cell*.5,.012,cell*.45,cell*.45,cream,0,.99);
      }));
      left+=(rows[0].length+1)*cell;
    }
  }
  // Bear-proof bins of brown steel against the north wall.
  for(const [s0,kind] of [[lookout+.5,0],[lookout+1.22,1]]){if(due())yield;
    const u0=edge-.95,base=lotZ(s0)+.13,w=.32,d=.3,h=1.0;
    for(let i=-w;i<=w+.001;i+=.06){if(due())yield;for(let k=0;k<=h;k+=.06){if(due())yield;
      for(const side of [-1,1]){
        plate(s0+side*d,u0+i,base+k,.02,.04,.04,shade(steel,(k>h-.18?.85:1)*rand(.96,1.04)),0);
        plate(s0+i*d/w,u0+side*w,base+k,.02,.04,.04,shade(steel,.9*rand(.96,1.04)),Math.PI/2);
      }
    }}
    for(let i=-w;i<=w;i+=.06){if(due())yield;for(let j=-d;j<=d;j+=.06){if(due())yield;
      const [x,y]=xy(s0+j,u0+i);
      land.add(x,y,base+h+.03,.045,.045,.015,shade(steel,1.12),yaw,.995,8,0,0,32);
    }}
    // Handle slot and a pale label.
    for(let i=-.16;i<=.16;i+=.03){if(due())yield;plate(s0-d-.012,u0+i,base+h-.12,.01,.02,.018,rgb('1c1a18'),0);}
    for(let i=-.1;i<=.1;i+=.03){if(due())yield;for(let k=.55;k<.72;k+=.03){if(due())yield;plate(s0-d-.012,u0+i,base+k,.008,.02,.02,kind?rgb('2f6a9a'):cream,0);}}
    obstacle(s0,u0,.38);
  }
  // Two parked cars in the bays, backed in.
  for(const [b,heading,col,kind] of [[0,tunnelHeading-Math.PI*.5+.06,'773b36','estate'],
    [1,tunnelHeading-Math.PI*.5-.045,'d2d7d0','jeep']]){if(due())yield;
    const s=(bays[b]+bays[b+1])*.5,u=edge-3.05;
    const parked=makeTrafficCar(kind);
    const [x,y]=xy(s,u),z=height(x,y)+.087,cc=Math.cos(heading),ss=Math.sin(heading),paintwork=rgb(col);
    for(let i=0;i<parked.count;i++){if(due())yield;
      const d=parked.data,k=i*15,c=d[k+14]===5?paintwork.map(v=>v*d[k+6]*1.25):[d[k+6],d[k+7],d[k+8]];
      land.add(x+cc*d[k]+ss*d[k+1],y-ss*d[k]+cc*d[k+1],z+d[k+2],d[k+3],d[k+4],d[k+5],c,
        d[k+9]-heading,d[k+10],8,cc*d[k+12]+ss*d[k+13],-ss*d[k+12]+cc*d[k+13]);
    }
    for(const dy of [-1.1,0,1.1]){if(due())yield;obstacle(s,u+dy,.82);}
  }
  // Kerb stones along the outer edge of the south apron.
  for(let s=start-.5;s<end+2;s+=.13){if(due())yield;for(let u=-8;u<-1;u+=.13){if(due())yield;
    const [x,y]=xy(s,u),inner=southApron(x,y);
    if(inner<-.08||inner>.08||route.nearest(x,y).d<4.9)continue;
    land.add(x,y,height(x,y)+.1,.07,.07,.07,shade(cap,rand(.8,.95)),yaw,.995,8,0,0,32);
  }}
}
