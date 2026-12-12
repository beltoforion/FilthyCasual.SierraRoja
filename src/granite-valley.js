// The fine height field also supplies the normal and shadow samples in the renderer.
export const grid={x:-1620,y:-1320,step:1.25,width:697,height:557};

// Distance in metres from the overlapping lobes of the watershed. This is
// independent of the height texture's rectangular storage. Each lobe follows
// either a drainage divide or an extension of the valley floor.
const divides=[
  [-1364,-992,163,148,.31],[-1336,-1116,112,83,-.63],
  [-1242,-938,131,171,-.46],[-1110,-955,128,175,.42],
  [-1169,-1098,143,98,.24],[-1000,-1118,98,80,-.55],
  [-1024,-1019,162,94,-.21],[-940,-919,78,107,-.42],
  [-1295,-835,117,131,.62],[-1049,-819,147,84,.34]
].map(([x,y,a,b,angle])=>({x,y,a,b,c:Math.cos(angle),s:Math.sin(angle)}));
export function divideDistance(x,y){
  if(x< -1660||x> -680||y< -1370||y> -550)return Infinity;
  let d=Infinity;
  for(const p of divides){
    const dx=x-p.x,dy=y-p.y;
    const u=(p.c*dx+p.s*dy)/p.a,v=(p.c*dy-p.s*dx)/p.b;
    d=Math.min(d,(Math.sqrt(u*u+v*v)-1)*Math.min(p.a,p.b));
  }
  return d+8*Math.sin(.047*x-.038*y)+4*Math.cos(.083*y+.018*x);
}
export const valleyOpening=(x,y)=>(x> -1220&&x< -1136&&Math.abs(y+1000+.25*(x+1210))<21)
  ||(x+1210)**2+(y+1020)**2<100;


// Stations along the glacial trough, in metres. The three broad reaches
// alternate with narrow rock spurs. The river meanders inside this envelope.
export const valleyAxis=x=>-1030+13*Math.sin((x+1330)*.021)-.085*Math.max(0,x+1150);
export const floorLevel=x=>16.4-.019*(x+1200);
export function meadow(x,y){
  const v=y-valleyAxis(x)+6*Math.sin(x*.068+y*.051)+3*Math.sin(y*.2);
  return Math.max(0,1-Math.min(
    ((x+1215)/104)**2+((v-12)/55)**2,((x+1090)/71)**2+((v+18)/44)**2,
    ((x+962)/67)**2+((v-8)/40)**2,((x+1342)/54)**2+((v+9)/27)**2));
}

// L = water level, w = half width, D = central depth. Each tributary
// meets the trunk on a shared station. The last reach enters Lago Espejo.
export const graniteCourses=[
  [[-1400,-1077,{L:28,w:2.6,D:.45}],[-1374,-1061,{L:24}],[-1340,-1043,{L:19.1,w:4}],
   [-1311,-1038,{L:17.2}],[-1274,-1021,{L:16.5,w:5}],[-1244,-1019,{w:3.9}],[-1212,-1032,{L:15.3,w:6.5}],
   [-1178,-1030,{w:4.7}],[-1146,-1018,{L:14.3,w:6}],[-1119,-1030],[-1092,-1057,{L:13.6,w:8.5}],
   [-1061,-1057,{w:5.2}],[-1021,-1044,{L:12.4,w:7,D:.95}],[-984,-1032,{w:9.1}],[-952,-1046,{L:11.5}],
   [-916,-1056,{L:10.4,w:7.6}],[-880,-1074,{L:8.4,w:5.7}],[-842,-1071,{L:7.2,w:9.6}],
   [-807,-1085,{L:6.4,w:7.1}],[-778,-1105,{L:5.6}],[-757,-1110,{L:5.22,w:8.6}],[-730,-1114,{L:5}],[-696,-1120,{L:5,w:11,D:1.55}]],
  [[-1340,-1167,{L:62,w:2.3}],[-1331,-1143,{L:53}],[-1307,-1117,{L:37}],[-1303,-1092,{L:25}],
   [-1290,-1067,{L:18.3}],[-1301,-1044,{L:17.1}],[-1293,-1029,{L:16.8}],[-1274,-1021,{L:16.5,w:3.3}]],
  [[-1131,-856,{L:76,w:2.4}],[-1134,-888,{L:69}],[-1152,-913,{L:55}],[-1156,-941,{L:36}],
   [-1163,-964,{L:21}],[-1174,-987,{L:15.5}],[-1165,-1007,{L:14.8}],[-1146,-1018,{L:14.3,w:3.6}]],
  [[-1070,-1182,{L:58,w:2.5}],[-1057,-1151,{L:49}],[-1056,-1123,{L:31}],[-1043,-1101,{L:17}],
   [-1050,-1081,{L:13.5}],[-1042,-1057,{L:12.9}],[-1021,-1044,{L:12.4,w:3.8}]],
  [[-944,-889,{L:59,w:2.3}],[-957,-914,{L:51}],[-960,-941,{L:36}],[-951,-966,{L:20}],
   [-963,-991,{L:14.1}],[-979,-1011,{L:12.6}],[-970,-1031,{L:11.9}],[-952,-1046,{L:11.5,w:3.3}]]
];
