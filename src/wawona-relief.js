import {smooth} from './regions.js';

// The driving approach crosses a succession of low shoulders above the valley.
// Axes are lengths in game metres. The inner valley retains its own relief.
const shoulders=[
  [-1512,-775,78,33,.28,6],[-1431,-798,76,30,-.40,9],
  [-1370,-832,61,34,.45,10],[-1271,-834,78,39,-.31,13],
  [-1455,-866,69,32,.14,11],[-1370,-903,55,31,-.42,14],
  [-1512,-925,67,30,-.54,8],[-1474,-956,43,17,.24,10],
  [-1427,-964,55,15,-.30,11],[-1468,-1006,40,17,-.30,14],
  [-1417,-1012,54,18,-.34,14],[-1451,-1061,72,37,.37,11],
  [-1386,-1081,54,32,-.31,13]
].map(([x,y,a,b,angle,h])=>({x,y,a,b,c:Math.cos(angle),s:Math.sin(angle),h}));

export function approachWeight(x,y){
  if(x<=-1710||x>=-1070||y<=-1245||y>=-594)return 0;
  const edge=smooth((x+1710)/88)*smooth((-1070-x)/100)*smooth((y+1245)/85)*smooth((-594-y)/100);
  const west=smooth((-1328-x)/93),north=smooth((y+926)/99)*smooth((-1110-x)/145);
  return edge*(1-(1-west)*(1-north));
}
export function approachHeight(x,y){
  const u=x+1450,v=y+900;
  let height=16.5+5.0*smooth((-829-y)/190)+2.4*Math.sin(.019*u-.012*v)+1.55*Math.cos(.013*u+.027*v);
  let relief=0;
  for(const p of shoulders){
    const dx=x-p.x,dy=y-p.y;
    if(Math.abs(dx)>p.a*1.6||Math.abs(dy)>(Math.abs(p.a*p.s)+p.b)*1.6)continue;
    const a=(p.c*dx+p.s*dy)/p.a,b=(-p.s*dx+p.c*dy)/p.b;
    const r=a*a+b*b;
    if(r<2.8)relief+=p.h*smooth(1-r/2.8)**2;
  }
  // Alternate broad, rounded slabs with short open joints across their flanks.
  const ledges=.5+.5*Math.sin(.21*u+.14*v+.69*Math.cos(.17*v));
  return height+relief+smooth((relief-2.7)/9)*(.60*smooth((ledges-.29)/.43)+.49*Math.sin(.092*u-.15*v));
}
