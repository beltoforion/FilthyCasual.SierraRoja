import {Cloud,TAU,rgb,shade,clamp} from './cloud.js';
import {coastRoad,makePath} from './regions.js';

// Round each corner before offsetting traffic to the right-hand lane.
function circuit(vertices){
  const points=[];
  for(let i=0;i<vertices.length;i++){
    const p=vertices[i],prev=vertices[(i+vertices.length-1)%vertices.length],next=vertices[(i+1)%vertices.length];
    const l=Math.hypot(prev[0]-p[0],prev[1]-p[1]),r=Math.hypot(next[0]-p[0],next[1]-p[1]);
    const d=Math.min(5,l*.3,r*.3);
    const a=p.map((v,k)=>v+(prev[k]-v)*d/l),b=p.map((v,k)=>v+(next[k]-v)*d/r);
    for(let n=0;n<9;n++){
      const t=n/8;
      points.push(p.map((v,k)=>a[k]*(1-t)**2+v*2*t*(1-t)+b[k]*t*t));
    }
  }
  return makePath(points,true);
}
export function createTraffic(route){
  const cars=[],coastal=Array.from({length:66},(_,i)=>[coastRoad(-10*i),-10*i]);
  const paths=[
    [circuit([[320,-96],[320,48],[464,48],[464,-96]]),5,8],
    [circuit([[368,-48],[512,-48],[512,96],[368,96]]),5,8],
    [circuit([[416,-96],[416,96],[512,96],[512,-96]]),4,7],
    [circuit([[416,0],...coastal,[570,-715],[460,-736],[310,-710],[310,-550],[363,-422],[416,-250]]),10,14],
    [route.roads[0],12,16]
  ];
  for(const [path,count,cruise] of paths){
    for(let i=0;i<count;i++){
      const dir=i%2?-1:1;
      const car={path,dir,s:(i+.32)*path.length/count,cruise:cruise+i%3,speed:cruise,braking:false};
      cars.push(car);
    }
  }
  function place(car){
    const p=car.path.at(car.s),ahead=car.path.at(car.s+car.dir*.9);
    car.angle=Math.atan2(ahead.x-p.x,ahead.y-p.y);
    car.x=p.x+p.nx*car.dir*1.95;car.y=p.y+p.ny*car.dir*1.95;
    car.z=route.surface(car.x,car.y);
    car.sin=Math.sin(car.angle);car.cos=Math.cos(car.angle);
    const dz=route.surface(car.x+car.sin,car.y+car.cos)-car.z;
    car.cp=1/Math.hypot(1,dz);car.sp=car.cp*dz;
  }
  cars.forEach(place);
  function step(dt,player){
    const agents=[...cars,player];
    for(const [i,car] of cars.entries()){
      let target=car.cruise;
      const look=car.path.at(car.s+car.dir*10);
      if(Math.abs(Math.sin(car.angle)*look.nx-Math.cos(car.angle)*(-look.ny))>.24)target=Math.min(target,5);
      for(const [j,other] of agents.entries()){
        if(j===i)continue;
        const x=other.x-car.x,y=other.y-car.y,dist=Math.hypot(x,y);
        if(dist>29)continue;
        const ahead=x*car.sin+y*car.cos,side=x*car.cos-y*car.sin;
        if(ahead>0&&Math.abs(side)<1.9)target=Math.min(target,Math.max(0,(ahead-5)*.8));
        // At crossings one approach yields when both would enter together.
        if(ahead>1&&(j<i||other===player)&&Math.abs(Math.sin(other.angle-car.angle))>.55){
          const wait=ahead/Math.max(2,car.speed);
          const future=side+Math.sin(other.angle-car.angle)*other.speed*wait;
          if(wait<2.1&&Math.abs(future)<4)target=Math.min(target,Math.max(0,(ahead-6)*.56));
        }
      }
      car.braking=target<car.speed-.25;
      car.speed+=clamp(target-car.speed,-8*dt,2.1*dt);
    }
    for(const car of cars){car.s+=car.speed*car.dir*dt;place(car)}
  }
  return {cars,step};
}

export function makeTrafficCar(){
  const c=new Cloud(4600),paint=rgb('bbc2b3'),dark=rgb('252b2c'),glass=rgb('354f59'),trim=rgb('dedacd');
  const dot=(x,y,z,sx,sy,sz,col,mat=0)=>c.add(x,y,z,sx,sy,sz,col,0,.98,8,0,0,mat);
  for(let j=0;j<=41;j++){
    const y=-2+j*.10,w=.90-.14*(Math.abs(y)/2)**5,h=.91-.12*(Math.abs(y)/2)**3;
    for(let k=0;k<52;k++){
      const a=TAU*k/52,u=Math.cos(a),v=Math.sin(a);
      const x=w*Math.sign(u)*Math.abs(u)**.48,z=.33+(h-.33)*(.5+.5*Math.sign(v)*Math.abs(v)**.45);
      dot(x,y,z,.075,.078,.073,z<.42?dark:paint,z<.42?0:5);
    }
    if(y>=-1.42&&y<=1.05){
      const f=clamp(Math.min((y+1.42)/.55,(1.05-y)/.58),0,1),rz=h+.56*f;
      for(let k=-8;k<=8;k++)dot(k*.083,y,rz,.077,.081,.055,f>.94?paint:glass,f>.94?5:0);
      for(const side of [-1,1])for(let k=0;k<=5;k++){
        const t=k/5;
        dot(side*(.81-.14*t),y,h+(rz-h)*t,.05,.077,.074,Math.abs(y+.2)<.085||t<.12?dark:glass);
      }
    }
  }
  // Close the end panels and add separate plate, grille and bumper samples.
  for(const end of [-1,1]){
    for(let k=-13;k<=13;k++)for(let row=0;row<8;row++){
      const x=k*.054,z=.36+row*.055;
      dot(x,end*2.006,z,.052,.043,.049,paint,5);
    }
    for(let k=-4;k<=4;k++)for(let row=0;row<3;row++)
      dot(k*.045,end*2.062,.53+row*.038,.034,.018,.030,rgb('dbccae'));
    if(end===1)for(let k=-7;k<=7;k++)for(let row=0;row<3;row++)
      dot(k*.064,2.065,.66+row*.033,.048,.022,.021,dark);
  }
  for(const s of [-1,1]){
    for(const y of [-1.25,1.22])for(let j=0;j<28;j++){
      const a=j*TAU/28;
      for(const r of [.06,.14,.22,.295])dot(s*.884,y+r*Math.cos(a),.34+r*Math.sin(a),.087,.067,.067,r<.18?trim:dark);
    }
    for(let k=0;k<5;k++){
      const x=s*(.48+k*.059);
      dot(x,-2.059,.69,.052,.025,.064,rgb('b33827'),6);
      dot(x,2.057,.70,.053,.025,.061,rgb('d8dfe0'),96);
      // A lens survives at medium range; the smaller optical centre gives
      // the headlamp and stop lamp a brighter core when seen head-on.
      dot(x,2.087,.708,.036,.009,.032,rgb('f6f7e9'),96);
      dot(x,-2.085,.704,.032,.011,.033,rgb('df4531'),6);
    }
  }
  for(let j=-9;j<=9;j++)for(const end of [-1,1])dot(j*.084,end*2.013,.48,.071,.061,.071,dark);
  c.add(0,0,.06,.82,1.55,.03,dark,0,.69,7);
  return c;
}
