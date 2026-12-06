import {rgb,shade} from './cloud.js';
import {wawonaAccess,wawonaMain,westPortal} from './yosemite-road.js';

const ink=rgb('efe7c9'),timber=rgb('6d5039'),board=rgb('644633');
const letters={T:'111010010010010',U:'101101101101111',N:'101111111111101',
  E:'111100110100111',L:'100100100100111'};

export function addWawonaSigns(land,route,obstacle){
  const loop=route.roads[0],start=wawonaAccess.points[0];
  const fork=loop.segments.find(p=>Math.hypot(p.x-start[0],p.y-start[1])<.001);
  const entrance=wawonaMain.segments.find(p=>p.x===westPortal[0]&&p.y===westPortal[1]);
  function sign(path,station,direction,turn){
    const p=path.at(station),ux=p.nx*direction,uy=p.ny*direction;
    const x=p.x+ux*7.0,y=p.y+uy*7.0,base=route.surface(x,y);
    if(route.nearest(x,y).d<5.4)return;
    const angle=Math.atan2(uy,ux);
    const at=(u,depth,z)=>[x+ux*u+uy*depth,y+uy*u-ux*depth,z];
    for(const u of [-.79,.79]){
      const [px,py]=at(u,0,0),h=route.surface(px,py);
      land.stroke([px,py,h-.09],[px,py,base+1.86],.077,timber);
      obstacle(px,py,.09);
    }
    for(let i=0;i<27;i++)for(let row=0;row<5;row++)
      land.add(...at((i-13)*.083,0,base+1.55+row*.081),.079,.054,.068,shade(board,.92+.035*row),angle);
    let left=-.96;
    for(const ch of 'TUNNEL'){
      const pixels=letters[ch];
      for(let j=0;j<15;j++)if(pixels[j]==='1')land.add(...at(left+(j%3)*.048,.079,base+1.83-Math.floor(j/3)*.048),.038,.017,.037,ink,angle);
      left+=.209;
    }
    if(turn){
      const head=turn<0?.46:.91,tail=turn<0?.91:.46;
      land.stroke(at(tail,.082,base+1.74),at(head,.082,base+1.74),.033,ink);
      for(const dz of [-.106,.106])land.stroke(at(head,.082,base+1.74),at(head-.13*turn,.082,base+1.74+dz),.032,ink);
    }else{
      land.stroke(at(.69,.082,base+1.56),at(.69,.082,base+1.87),.033,ink);
      for(const side of [-1,1])land.stroke(at(.69,.082,base+1.87),at(.69+.112*side,.082,base+1.74),.033,ink);
    }
  }
  const branch=wawonaAccess.at(3),forkTurn=Math.sign(fork.dy*(-branch.ny)-fork.dx*branch.nx);
  sign(loop,fork.start-37,1,forkTurn);sign(loop,fork.start+38,-1,-forkTurn);
  sign(wawonaMain,entrance.start-52,1,0);
}
