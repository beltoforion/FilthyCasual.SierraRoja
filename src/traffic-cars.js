// Traffic vehicles: several body styles, each lofted from a side profile and a
// plan width, in three levels of detail. Vehicle coordinates in metres:
// +X right, +Y forward, +Z up, the road at z=0.
import {Cloud,TAU,rgb,shade,clamp} from './cloud.js';
import {M} from './materials.js';

// Up to these distances (metres) a car is drawn with its near and its middle level.
export const trafficReach=[36,125];
// Distance between neighbouring surface samples of the three levels.
const spacing=[.034,.078,.175];

const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const col={glass:rgb('2f4850'),rubber:rgb('222323'),dark:rgb('262a2b'),chrome:rgb('d5d7d2'),plastic:rgb('34383a'),
  lamp:rgb('d8dfe0'),core:rgb('f6f7e9'),tail:rgb('b33827'),tailCore:rgb('df4531'),amber:rgb('e08a1e'),plate:rgb('e6dfc6'),
  steel:rgb('b9bcb8'),white:rgb('e9e7df'),wood:rgb('9a7448'),hay:rgb('cdb161'),leather:rgb('6e4a2c'),olive:rgb('5c6440'),
  alu:rgb('c3c6c4')};

// A profile runs from the foot of the tail over the roof to the foot of the nose;
// the third entry names the surface that starts at that point.
const specs=[
  {name:'saloon',rear:-2.15,front:2.15,W:.84,z0:.20,zc:.51,zb:.845,roofZ:1.355,tumble:.785,crown:.041,taper:.155,round:.086,
    profile:[[-2.15,.27,'tail'],[-2.14,.795,'boot'],[-2.05,.852,'boot'],[-1.54,.895,'rearGlass'],
      [-.93,1.286,'roof'],[-.73,1.332,'roof'],[-.37,1.355,'roof'],[.02,1.349,'roof'],[.29,1.312,'screen'],
      [.898,.901,'hood'],[1.32,.865,'hood'],[1.88,.791,'hood'],[2.075,.742,'nose'],[2.15,.27]],
    windows:[[-1.43,-.162],[-.093,.83]],doors:[.72,-.13,-1.12],handles:[.04,-.88],rearCut:true,wheels:[1.32,-1.28],R:.31,wheelStyle:'steel',
    bumper:{z0:.39,z1:.50,chrome:true},beltChrome:true,
    nose:{lamps:[{x:.56,z:.634,r:.079},{x:.366,z:.634,r:.073},{x:.58,z:.538,w:.052,h:.018,amber:true}],
      grille:{w:.255,z0:.551,z1:.701,bars:3,chrome:true,badge:true},plate:.389},
    tail:{lamp:{x:.487,z:.65,w:.156,h:.068},plate:.572,hatch:.307,lip:true},
    extra(k){
      if(!k.fine)return;
      for(const s of [-1,1])for(const y of [2.158,-2.19])k.box(s*.45-.028,s*.45+.028,y-.025,y+.025,.37,.511,col.dark,.02);
    }},
  {name:'mini',rear:-1.70,front:1.66,W:.76,z0:.18,zc:.46,zb:.795,roofZ:1.37,tumble:.835,crown:.046,taper:.155,round:.11,
    profile:[[-1.70,.25,'tail'],[-1.66,.794,'rearGlass'],[-1.38,1.226,'roof'],[-1.27,1.30,'roof'],
      [-1.04,1.352,'roof'],[-.56,1.37,'roof'],[.10,1.362,'roof'],[.34,1.326,'roof'],[.49,1.272,'screen'],
      [.924,.865,'hood'],[1.12,.858,'hood'],[1.474,.814,'hood'],[1.60,.747,'nose'],[1.66,.25]],
    windows:[[-1.36,-.37],[-.27,.87]],doors:[.80,-.32],handles:[-.16],windowRadius:.11,cap:rgb('efe7d1'),wheels:[1.18,-1.14],R:.27,wheelStyle:'cream',
    bumper:{z0:.36,z1:.44,chrome:true},beltChrome:true,
    nose:{lamps:[{x:.476,z:.635,r:.09},{x:.476,z:.486,w:.041,h:.024,amber:true}],
      grille:{w:.301,z0:.51,z1:.698,bars:4,chrome:true,round:.076},plate:.342},
    tail:{lamp:{x:.501,z:.612,w:.064,h:.131},plate:.50,hatch:.391,lock:true},
    extra(k){
      // Twin straps tie both cases to the crossbars.
      const z=1.444;
      k.rack(.504,[-1.025,-.53,.014],z-.02,col.chrome);
      k.box(-.34,.30,-.92,-.26,z,z+.21,col.leather,k.fine?.032:k.far?.2:.07);
      k.box(-.20,.40,-.20,.02,z,z+.14,col.olive,k.fine?.032:k.far?.2:.07);
      if(k.fine)for(const x of [-.134,.164]){
        const strap=rgb('c5a06a');
        k.rod([x,-1.025,z],[x,-.917,z+.22],.018,strap);
        k.rod([x,-.917,z+.22],[x,-.26,z+.22],.018,strap);
        k.rod([x,-.26,z+.22],[x,-.20,z+.15],.018,strap);
        k.rod([x,-.20,z+.15],[x,.028,z+.15],.018,strap);
        k.rod([x,.028,z+.15],[x,.028,z],.018,strap);
      }
    }},
  {name:'estate',rear:-2.25,front:2.20,W:.85,z0:.20,zc:.49,zb:.867,roofZ:1.411,tumble:.82,crown:.022,taper:.098,round:.066,
    profile:[[-2.25,.27,'tail'],[-2.237,.915,'rearGlass'],[-2.087,1.343,'roof'],[-2.015,1.395,'roof'],
      [-.80,1.411,'roof'],[.147,1.401,'roof'],[.31,1.375,'screen'],[1.025,.904,'hood'],[1.76,.844,'hood'],[2.139,.79,'nose'],[2.20,.27]],
    windows:[[-2.10,-1.18],[-1.09,-.09],[0,.955]],doors:[.85,-.045,-1.135],handles:[.12,-.91],rearCut:true,wheels:[1.34,-1.30],R:.31,wheelStyle:'alloy',
    bumper:{z0:.34,z1:.52,chrome:false},strip:.58,
    nose:{lamps:[{x:.476,z:.659,w:.137,h:.067},{x:.664,z:.659,w:.04,h:.066,amber:true}],
      grille:{w:.315,z0:.59,z1:.731,bars:2,chrome:true},plate:.38,intake:true},
    tail:{lamp:{x:.577,z:.71,w:.126,h:.085},plate:.58,hatch:.427,wiper:true},
    extra(k){
      k.rack(.568,[-1.85,-.8,.189],1.463,col.dark,false);
    }},
  {name:'pickup',sampleScale:1.035,rear:-2.40,front:2.35,W:.88,z0:.30,zc:.58,zb:.995,roofZ:1.604,tumble:.854,crown:.026,taper:.076,round:.08,
    profile:[[-2.40,.37,'tail'],[-2.39,1.015,'bed'],[-.52,1.015,'cabBack'],[-.49,1.495,'roof'],
      [-.427,1.569,'roof'],[-.24,1.599,'roof'],[.165,1.604,'roof'],[.39,1.58,'roof'],[.51,1.54,'screen'],
      [1.01,1.079,'hood'],[1.51,1.072,'hood'],[2.185,1.04,'hood'],[2.303,.991,'nose'],[2.35,.37]],
    windows:[[-.39,.93]],doors:[.82,-.43],handles:[-.25],wheels:[1.50,-1.42],R:.36,wheelStyle:'utility',
    bumper:{z0:.48,z1:.60,chrome:true},bedFloor:.60,
    nose:{lamps:[{x:.587,z:.844,w:.139,h:.069},{x:.587,z:.698,w:.139,h:.039,amber:true}],
      grille:{w:.395,z0:.646,z1:.921,bars:3,chrome:true,heavy:true},plate:.485},
    tail:{lamp:{x:.66,z:.797,w:.084,h:.157},plate:.477,hatch:.54,stamp:true},
    extra(k){
      // The inside of the bed and its load: hay bales and a crate.
      const s=k.fine?.037:k.far?.17:.08,w=.80;
      if(!k.far)for(let y=-2.34;y<-.56;y+=s)for(let z=.63;z<.98;z+=s)for(const x of [-w,w])k.dot(x,y,z,shade(col.dark,.9));
      if(!k.far)for(let x=-w;x<=w;x+=s)for(let z=.63;z<.98;z+=s){k.dot(x,-2.34,z,shade(col.dark,.8));k.dot(x,-.56,z,shade(col.dark,1))}
      k.box(-.68,.02,-1.50,-.66,.61,1.05,col.hay,s);
      k.box(.10,.70,-1.36,-.66,.61,1.03,col.hay,s);
      k.box(-.50,.32,-2.22,-1.62,.61,1.08,col.wood,s);
      if(k.fine){
        const joint=shade(col.wood,.61);
        for(const x of [-.351,-.165,.021,.207]){
          k.rod([x,-2.222,1.088],[x,-1.616,1.088],.011,joint);
          k.rod([x,-2.229,.626],[x,-2.229,1.079],.011,joint);
        }
        for(const y of [-2.145,-1.687])k.rod([-.497,y,1.095],[.318,y,1.095],.024,col.wood);
        for(const y of [-1.22,-.78]){
          k.rod([-.672,y,1.068],[.695,y,1.05],.023,col.leather);
          for(const side of [-1,1])k.rod([side*.688,y,1.056],[side*.85,y,1.001],.023,col.leather);
        }
        // Bed caps and the joint behind the cab.
        for(const side of [-1,1]){
          for(let y=-2.36;y<-.54;y+=.032)k.tiny(side*(k.sideX(y,1.001)+.008),y,1.001,.021,col.steel);
          for(let z=.36;z<=1.015;z+=.024)k.tiny(side*(k.sideX(-.54,z)+.011),-.54,z,.015,col.dark);
        }
        // Mud flaps.
        for(const x of [-.80,.80])k.box(x-.11,x+.11,-1.86,-1.84,.12,.40,col.dark,.03);
      }
    }},
  {name:'van',sampleScale:1.045,rear:-2.30,front:2.30,W:.90,z0:.26,zc:.60,zb:1.012,roofZ:1.965,tumble:.936,round:.15,crown:.029,taper:.064,
    profile:[[-2.30,.33,'tail'],[-2.284,1.847,'roof'],[-2.224,1.927,'roof'],[-2.12,1.961,'roof'],
      [.77,1.965,'roof'],[1.03,1.95,'roof'],[1.175,1.895,'screen'],[1.951,1.143,'hood'],
      [2.171,.988,'hood'],[2.258,.88,'nose'],[2.30,.33]],
    windows:[[.305,1.60]],doors:[1.66,.24,-1.09],handles:[.405,.074],slider:true,wheels:[1.48,-1.40],R:.33,wheelStyle:'white',
    bumper:{z0:.392,z1:.597,chrome:false},strip:.82,
    nose:{lamps:[{x:.509,z:.75,w:.109,h:.072},{x:.688,z:.75,w:.046,h:.072,amber:true}],
      grille:{w:.77,z0:.616,z1:.862,bars:2,housing:true,round:.072},plate:.432},
    tail:{lamp:{x:.701,z:.921,w:.063,h:.243},plate:.721,plateX:-.30,glass:{x0:.10,x1:.62,z0:1.24,z1:1.66},seam:true},
    extra(k){
      if(k.far)return;
      // A ladder secured to the two outer crossbars.
      k.rack(.65,[-1.962,-1.46,-.482,.469,.853],2.038,col.dark);
      for(const x of [-.335,.115])k.rod([x,-1.91,2.079],[x,.811,2.079],.027,shade(col.alu,.54));
      for(let y=-1.805;y<=.78;y+=.284)k.rod([-.335,y,2.079],[.115,y,2.079],.019,shade(col.alu,.65));
      if(k.fine)for(const y of [-1.46,.469]){
        k.rod([-.335,y,2.103],[.115,y,2.103],.024,col.leather);
        for(const x of [-.335,.115])k.rod([x,y,2.106],[x+.106*Math.sign(x),y,2.046],.024,col.leather);
      }
      if(k.fine)for(const side of [-1,1]){
        for(let y=-2.08;y<-.985;y+=.028)k.tiny(side*(k.sideX(y,1.10)+.013),y,1.10,.018,col.dark);
        for(let y=-1.09;y<.24;y+=.027)k.tiny(side*(k.sideX(y,1.81)+.012),y,1.81,.012,col.dark);
      }
    }},
  {name:'jeep',sampleScale:1.025,rear:-1.95,front:2.00,W:.84,z0:.36,zc:.64,zb:1.071,roofZ:1.779,tumble:.918,round:.063,taper:.052,crown:.018,
    hardtop:rgb('d8d1b8'),
    profile:[[-1.95,.43,'tail'],[-1.945,1.715,'roof'],[-1.888,1.775,'roof'],[.257,1.779,'roof'],
      [.31,1.746,'screen'],[.531,1.18,'hood'],[.655,1.177,'hood'],[.705,1.136,'hood'],
      [1.85,1.13,'hood'],[1.966,1.061,'nose'],[2.00,.43]],
    windows:[[-1.787,-.925],[-.715,.431]],doors:[.465,-.82],handles:[-.63],wheels:[1.36,-1.30],R:.38,wheelStyle:'white',
    bumper:{z0:.52,z1:.64,chrome:false},
    nose:{lamps:[{x:.558,z:.908,r:.099},{x:.558,z:.742,w:.049,h:.033,amber:true}],
      grille:{w:.347,z0:.702,z1:1.021,slots:8},plate:.52,plateX:-.571},
    tail:{lamp:{x:.675,z:.887,w:.063,h:.102},plate:.572,plateX:-.554,hatch:.575,swing:true,glass:{x0:0,x1:.60,z0:1.22,z1:1.60}},
    extra(k){
      // The spare wheel on the tailgate.
      const y=-2.06,z=.98,R=.37,n=k.fine?64:k.far?8:22,size=k.fine?.022:k.far?.13:.055;
      for(let i=0;i<n;i++){
        const a=i*TAU/n;
        for(const [py,pr] of k.fine?[[-.09,R-.04],[-.06,R-.01],[-.02,R],[.03,R],[.07,R-.01],[.10,R-.05],[.10,R-.09]]:k.far?[[0,R-.12]]:[[-.05,R-.02],[.05,R-.02],[.09,R-.07]])
          k.tiny(pr*Math.cos(a),y-py,z+pr*Math.sin(a),size,shade(col.rubber,i%2?1:.86));
      }
      if(!k.far)for(let r=0;r<R-.12;r+=k.fine?.022:.07){
        const m=Math.max(1,Math.round(TAU*r/(k.fine?.024:.07)));
        for(let i=0;i<m;i++){
          const a=i*TAU/m,slot=r>.132&&r<.197&&Math.cos(a*6)>.38;
          k.tiny(r*Math.cos(a),y-(r<.083?.112:.085),z+r*Math.sin(a),k.fine?.014:.04,slot||r<.077?col.dark:col.white);
        }
      }
      // A low expedition case and straps, set back from the leading edge.
      k.box(-.411,.411,-1.594,-.989,1.875,2.033,col.olive,k.fine?.035:k.far?.2:.07);
      k.rack(.61,[-1.708,-1.309,-.922,-.456,-.029],1.849,col.dark);
      if(k.fine){
        for(const x of [-.247,.247]){
          k.rod([x,-1.598,2.043],[x,-.984,2.043],.022,col.dark);
          k.rod([x,-1.598,2.043],[x,-1.708,1.851],.022,col.dark);
          k.rod([x,-.984,2.043],[x,-.922,1.851],.022,col.dark);
        }
        // Tubular grille guard.
        for(const x of [-.399,.399]){
          for(let zz=.57;zz<1.06;zz+=.026)k.tiny(x,2.094,zz,.021,col.dark);
          for(let yy=2.01;yy<2.10;yy+=.024)k.tiny(x,yy,.58,.025,col.dark);
        }
        for(const zz of [.69,1.05])for(let x=-.40;x<=.40;x+=.024)k.tiny(x,2.094,zz,.019,col.dark);
        for(const side of [-1,1]){
          k.box(side*.88-.095,side*.88+.095,-.80,.50,.31,.392,col.dark,.035);
          for(const zz of [.56,.918])k.box(side*.835-.022,side*.835+.022,.416,.522,zz,zz+.05,col.steel,.023);
          for(let y=-1.915;y<.321;y+=.027)k.tiny(side*(k.sideX(y,1.693)+.012),y,1.693,.014,col.dark);
          for(let y=-1.93;y<-.82;y+=.027)k.tiny(side*(k.sideX(y,1.087)+.012),y,1.087,.014,col.dark);
        }
      }
    }},
];
// Utility chassis with a hydraulic blade, hopper and chevrons.
const orange=rgb('ff8211');
const grader={...specs.find(s=>s.name==='pickup'),name:'grader',extra({box,rod,fine,far}){
  const pitch=fine?.052:far?.2:.105;
  box(-.79,.79,-2.31,-.54,.66,1.26,orange,pitch);
  box(-.72,.72,-2.23,-.62,1.24,1.33,col.dark,pitch);
  box(-.54,.54,-.27,.03,1.61,1.68,col.dark,pitch);
  for(const sign of [-1,1]){
    box(sign*.39-.14,sign*.39+.14,-.24,.02,1.69,1.84,rgb('ffbc27'),pitch);
    rod([sign*.4,2.1,.55],[sign*.85,2.7,.28],.065,col.steel);
    for(let i=0;i<4;i++)rod([sign*i*.17,-2.34,1.22],[sign*(i+1)*.17,-2.34,.99],.052,i%2?col.white:col.tailCore);
  }
  box(-1.15,1.15,2.58,2.75,.09,.63,orange,pitch);
  rod([-1.16,2.76,.09],[1.16,2.76,.09],.065,col.steel);
}};
export const trafficTypeNames=specs.map(s=>s.name);
export const graderAxles=grader.wheels;
// Include the luggage and roof racks on the small car and the jeep.
export const trafficHeights=specs.map(s=>s.name==='mini'?1.66:s.name==='jeep'?2.07:s.roofZ+s.crown);

function build(spec,level){
  const d=spacing[level]*(spec.sampleScale??1),fine=level===0,far=level===2,sig=d*.60;
  const c=new Cloud(fine?26000:far?1200:6000);
  const {rear,front,W,z0,zc,zb,roofZ,profile,R}=spec,middle=(front+rear)/2,half=(front-rear)/2;
  const dot=(x,y,z,colour,material=0,k=1)=>c.add(x,y,z,sig*k,sig*k,sig*k,colour,0,.98,8,0,0,material);
  const tiny=(x,y,z,s,colour,material=0)=>c.add(x,y,z,s,s,s,colour,0,.98,8,0,0,material);
  // Paint stores only how bright the panel is; the renderer gives every car its colour.
  const lacquer=light=>{const l=clamp(light,.22,1)*.8;return [l,l,l]};
  const paint=(x,y,z,light)=>{
    if(spec===grader)dot(x,y,z,shade(orange,light));
    else if(spec.hardtop&&(z>roofZ-.085||y<-.83&&z>zb+.015))dot(x,y,z,shade(spec.hardtop,light));
    else if(spec.cap&&z>roofZ-.097)dot(x,y,z,shade(spec.cap,light));
    else dot(x,y,z,lacquer(light),M.trafficPaint);
  };
  const segments=profile.slice(0,-1).map((p,i)=>({a:p,b:profile[i+1],tag:p[2]}));
  const find=tag=>segments.find(s=>s.tag===tag);
  // The upper outline of the body at a station.
  function topAt(y){
    y=clamp(y,rear,front);
    let top=z0;
    for(const {a,b} of segments){
      const lo=Math.min(a[0],b[0]),hi=Math.max(a[0],b[0]);
      if(y<lo-1e-9||y>hi+1e-9)continue;
      top=Math.max(top,hi-lo<1e-6?Math.max(a[1],b[1]):lerp(a[1],b[1],(y-a[0])/(b[0]-a[0])));
    }
    return top;
  }
  const screen=find('screen'),rearGlass=find('rearGlass'),cabBack=find('cabBack');
  const crowned=(a,b)=>Math.abs(b[0]-a[0])>Math.abs(b[1]-a[1])/Math.sqrt(3);
  // Where the side glass ends towards the windscreen and towards the rear window.
  const frontRake=z=>screen?lerp(screen.a[0],screen.b[0],clamp((screen.a[1]-z)/(screen.a[1]-screen.b[1]),0,1))-.09:9;
  const rearRake=z=>rearGlass?lerp(rearGlass.a[0],rearGlass.b[0],clamp((z-rearGlass.a[1])/(rearGlass.b[1]-rearGlass.a[1]),0,1))+.09:
    cabBack?cabBack.b[0]+.08:rear+.12;
  const widthAt=y=>W*(1-(spec.taper??.13)*Math.abs((y-middle)/half)**4);
  const roundOf=top=>Math.min(spec.round??.07,(top-z0)*.3);
  // Half the width of the body at a station and a height: tucked in under the
  // waist, leaning in above the belt, rounded over into the top.
  function sideX(y,z,top=topAt(y)){
    const w=widthAt(y);
    let x=z<zc?w*(1-.07*(1-smooth((z-z0)/(zc-z0)))):z<zb?w*(1-.015*smooth((z-zc)/(zb-zc))):w*lerp(.985,spec.tumble,clamp((z-zb)/(roofZ-zb),0,1));
    const rr=roundOf(top),k=(z-(top-rr))/rr;
    if(k>0)x-=rr*(1-Math.sqrt(Math.max(0,1-k*k)));
    return x;
  }
  const arch=(y,z)=>spec.wheels.some(wy=>(y-wy)**2+(z-R)**2<(R+.05)**2);
  // Signed inset of a rounded side window, clipped to the sloping pillars.
  // Reserve a narrow gasket around the pane even where the roof curves.
  function windowInset(y,z,top){
    if(z<zb+.025||z>top-.064)return -1;
    const r=spec.windowRadius??.049;
    const v=Math.min(z-zb-.035,top-z-.075,roofZ-z-.115)-r;
    for(const [a,b] of spec.windows){
      if(y<a||y>b)continue;
      const h=Math.min(y-a,b-y,y-rearRake(z),frontRake(z)-y)-r;
      return r+Math.max(0,Math.min(h,v))-Math.hypot(Math.min(0,h),Math.min(0,v));
    }
    return -1;
  }
  const bumper=spec.bumper,bumperColour=light=>shade(bumper.chrome?col.chrome:col.plastic,bumper.chrome?light:1);
  // Flanks.
  for(let y=rear+d/2;y<front;y+=d){
    const top=topAt(y),cabin=top>zb+.2;
    for(let z=z0+d*.5;z<top-.01;z+=d){
      if(arch(y,z))continue;
      const x=sideX(y,z,top),lean=(sideX(y,z+.02,top)-sideX(y,z-.02,top))/.04,light=.62-.34*lean/Math.hypot(1,lean);
      const inset=windowInset(y,z,top);
      for(const side of [-1,1]){
        if(z<z0+.07)dot(side*x,y,z,shade(col.dark,.9));
        else if(z>bumper.z0&&z<bumper.z1&&(y>front-.24||y<rear+.24))dot(side*(x+.012),y,z,bumperColour(.8+.3*(z-bumper.z0)/(bumper.z1-bumper.z0)));
        else if(!far&&inset>=0&&inset<.031)dot(side*(x+.004),y,z,spec.cap?col.chrome:col.dark);
        else if(inset>=0){
          // The sky in the glass, crossed by a streak of reflection.
          const phase=((y*.8+z*1.7)%1.3+1.3)%1.3-.5;
          dot(side*x,y,z,shade(col.glass,.72+.6*(z-zb)/(roofZ-zb)+.3*Math.exp(-phase*phase/.012)));
        }else if(!far&&spec.strip&&Math.abs(z-spec.strip)<d*.5)dot(side*(x+.008),y,z,shade(col.plastic,.9));
        else if(!far&&spec.beltChrome&&cabin&&Math.abs(z-zb-.012)<d*.5&&y>rearRake(zb)-.1&&y<frontRake(zb)+.1)dot(side*(x+.004),y,z,col.chrome);
        else paint(side*x,y,z,light);
      }
    }
  }

  // Narrow trim pieces use overlapping short splats. Keep their projected
  // widths stable while reducing the number of samples in the middle level.
  function rod(a,b,r,colour){
    const length=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const n=Math.ceil(length/(fine?.098:.24)),width=fine?r:Math.max(r,.032);
    const point=t=>a.map((v,i)=>lerp(v,b[i],t));
    for(let i=0;i<n;i++)c.stroke(point((i-.19)/n),point((i+1.19)/n),width,colour);
  }
  function rack(w,bars,z,colour,cross=true){
    if(far)return;
    for(const x of [-w,w]){
      rod([x,bars[0],z],[x,bars.at(-1),z],.02,colour);
      for(const y of bars)rod([x,y,topAt(y)-.011],[x,y,z],.028,col.dark);
    }
    if(cross)for(const y of bars)rod([-w,y,z],[w,y,z],.019,colour);
  }

  // The deck: tail, boot, glass, roof, bonnet and nose, across the car.
  const {nose,tail}=spec,grille=nose.grille;
  function inGrille(x,z){
    const g=grille;
    if(g.slots)return false;
    const r=g.round??0;
    return Math.hypot(Math.max(0,x-g.w+r),Math.max(0,g.z0-z+r,z-g.z1+r))<=r;
  }
  for(const {a,b,tag} of segments){
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.round(length/d));
    const up=(b[0]-a[0])/length,light=.62+.34*up,flat=crowned(a,b);
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,y=lerp(a[0],b[0],t),zs=lerp(a[1],b[1],t),top=topAt(y),rr=roundOf(top);
      const hw=sideX(y,Math.min(zs,top-rr),top)-(zs>top-rr-1e-6?rr*.45:0),m=Math.max(1,Math.round(2*hw/d));
      for(let j=0;j<m;j++){
        const x=-hw+(j+.5)*2*hw/m,ax=Math.abs(x),u=x/hw,z=zs+(flat&&tag!=='bed'?(tag==='roof'?spec.crown:.024)*(1-u*u):0);
        if(tag==='screen'||tag==='rearGlass'){
          const high=tag==='screen'?1-t:t;
          if(ax<hw-.06&&t>.07&&t<.93)dot(x,y,z,shade(col.glass,.9+.45*high+.25*Math.exp(-((u-.35)**2)/.02)));
          else if(!far&&ax<hw-.035&&t>.035&&t<.965)dot(x,y,z,shade(col.dark,.85));
          else paint(x,y,z,light);
        }else if(tag==='nose'){
          if(z>bumper.z0&&z<bumper.z1)dot(x,y+.035,z,bumperColour(.82+.32*(z-bumper.z0)/(bumper.z1-bumper.z0)));
          else if(inGrille(ax,z)||(nose.intake&&ax<.55&&z<bumper.z0))dot(x,y-.009,z,shade(col.dark,.51));
          else paint(x,y,z,light+.03);
        }else if(tag==='tail'){
          const g=tail.glass;
          if(z>bumper.z0&&z<bumper.z1)dot(x,y-.035,z,bumperColour(.82+.32*(z-bumper.z0)/(bumper.z1-bumper.z0)));
          else if(g&&ax>=g.x0&&ax<g.x1&&z>g.z0&&z<g.z1)dot(x,y,z,shade(col.glass,.8+.5*(z-g.z0)/(g.z1-g.z0)));
          else if(!far&&g&&ax>g.x0-.03&&ax<g.x1+.03&&z>g.z0-.03&&z<g.z1+.03)dot(x,y,z,shade(col.dark,.85));
          else if(tail.stamp&&ax<.452&&z>.693&&z<.849)paint(x,y+.018,z,z>.815?.38:.63);
          else paint(x,y,z,light-.04);
        }else if(tag==='bed'){
          if(ax>hw-.075||t<.035)paint(x,y,z,.9);
          else dot(x,y,spec.bedFloor,shade(col.dark,1.15));
        }else if(tag==='cabBack'){
          const edge=Math.min(.59-ax,z-zb-.10,roofZ-.14-z);
          if(!far&&edge>0&&(edge<.035||Math.abs(ax-.17)<.021))dot(x,y-.005,z,col.dark);
          else if(edge>0)dot(x,y,z,shade(col.glass,.9+.4*(z-zb)/(roofZ-zb)));
          else paint(x,y,z,light-.03);
        }else paint(x,y,z,light-(u*u>.86?.05:0));
      }
    }
  }
  // Fit the fascia to the angle of the nose. Lenses sampled in polar
  // coordinates keep their round outline on narrow, slanted surfaces.
  const panelY=({a,b})=>z=>lerp(a[0],b[0],(z-a[1])/(b[1]-a[1]));
  const faceY=panelY(find('nose')),tailY=panelY(find('tail'));
  if(fine){
    const g=grille;
    const trim=(x,z,r,colour,depth=.016,material=0)=>tiny(x,faceY(z)+depth,z,r,colour,material);
    const bar=(x0,x1,z,r,colour)=>rod([x0,faceY(z)+.014,z],[x1,faceY(z)+.014,z],r,colour);
    if(g.slots){
      for(let i=0;i<g.slots;i++)for(let z=g.z0+.021;z<g.z1;z+=.027)
        trim(2*g.w*((i+.5)/g.slots-.5),z,.023,shade(col.dark,.47));
    }else{
      const width=g.housing?.345:g.w-(g.round??.024)*.5;
      for(let i=1;i<=g.bars;i++)bar(-width,width,lerp(g.z0,g.z1,i/(g.bars+1)),g.heavy?.014:.009,g.chrome&&g.bars!==2?col.steel:col.plastic);
      if(g.chrome){
        const r=g.heavy?.021:.011;
        for(const z of [g.z0,g.z1])bar(-g.w+(g.round??0),g.w-(g.round??0),z,r,col.chrome);
        for(const side of [-1,1])for(let z=g.z0;z<=g.z1;z+=.016){
          const round=g.round??0,dy=Math.max(0,g.z0-z+round,z-g.z1+round);
          trim(side*(g.w-round+Math.sqrt(Math.max(0,round*round-dy*dy))),z,r,col.chrome);
        }
      }
      if(g.badge){
        trim(0,.63,.041,col.dark,.041);
        trim(0,.63,.024,col.chrome,.066);
      }
    }
    for(const side of [-1,1])for(const l of nose.lamps){
      const x=side*l.x;
      if(l.r){
        for(const [r,colour,depth] of [[l.r+.011,col.dark,.016],[l.r,col.chrome,.031],[l.r-.021,col.lamp,.043]]){
          const n=Math.ceil(TAU*r/.02);
          for(let i=0;i<n;i++)trim(x+r*Math.cos(i*TAU/n),l.z+r*Math.sin(i*TAU/n),.014,colour,depth,r<l.r?M.trafficHeadlamp:0);
        }
        c.add(x,faceY(l.z)+.053,l.z,l.r*.61,.02,l.r*.61,col.core,0,.98,8,0,0,M.trafficHeadlamp);
      }else{
        const nx=Math.ceil(l.w/.015),nz=Math.ceil(l.h/.015);
        for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
          const px=x+l.w*(2*i/nx-1),z=l.z+l.h*(2*j/nz-1);
          if((i===0||i===nx||j===0||j===nz)&&nz>2)trim(px,z,.018,col.dark);
          else trim(px,z,.019,l.amber?col.amber:j>nz*.4?col.core:col.lamp,.032,l.amber?0:M.trafficHeadlamp);
        }
      }
    }
  }
  // The lenses are separate from the tail skin so the same panel seam
  // can follow the body under the lights and around the cargo doors.
  if(fine){
    const l=tail.lamp;
    for(const side of [-1,1]){
      const nx=Math.ceil(l.w/.015),nz=Math.ceil(l.h/.015);
      for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
        const x=side*(l.x+l.w*(2*i/nx-1)),z=l.z+l.h*(2*j/nz-1);
        const t=l.w>l.h?i/nx:j/nz;
        const frame=i===0||i===nx||j===0||j===nz;
        const colour=frame?(tail.lip?col.chrome:col.dark):t>.713?col.amber:t<.25?col.lamp:t>.45?col.tailCore:col.tail;
        tiny(x,tailY(z)-(frame?.018:.036),z,.018,colour,colour===col.tailCore||colour===col.tail?M.trafficTailLamp:0);
      }
    }
    const edge=find('tail').b[1],sill=bumper.z1+.042;
    const seam=(x,z,r=.011,colour=col.dark)=>tiny(x,tailY(z)-.016,z,r,colour);
    const across=(x,z,w,r,colour)=>{for(let a=-w;a<=w;a+=r*1.6)seam(x+a,z,r,colour)};
    if(tail.seam){
      for(let z=sill;z<edge;z+=.023)seam(0,z,.014);
      for(const side of [-1,1])for(const z of [1.106,1.56])across(side*.749,z,.042,.024,col.dark);
      across(.122,1.022,.079,.023,col.dark);
    }else{
      const w=tail.hatch,high=tail.swing?1.099:edge;
      for(let z=sill;z<high;z+=.019)for(const side of [-1,1])seam(side*w,z);
      across(0,sill,w,.011,col.dark);
      if(tail.lip)across(0,.761,.628,.012,col.chrome);
      else if(tail.lock){
        seam(0,.706,.031,col.chrome);
        tiny(0,tailY(.706)-.045,.706,.011,col.dark);
      }else if(tail.swing)across(-.485,.966,.06,.021,col.dark);
      else across(0,edge-.084,.117,.027,col.dark);
      if(tail.wiper){
        const glassY=panelY(rearGlass);
        for(let z=edge;z<rearGlass.b[1];z+=.021)for(const side of [-1,1]){
          const x=lerp(w,.61,smooth((z-edge)/.072));
          tiny(side*x,glassY(z)-.011,z,.012,col.dark);
        }
        for(let i=0;i<=20;i++){
          const z=edge+.04+i*.012;
          tiny(-.094+.021*i,glassY(z)-.018,z,.013,col.dark);
        }
      }
    }
  }
  // Both plates stand proud of their supporting panel or bumper.
  if(!far)for(const end of [nose,tail]){
    const w=Math.abs(end.plateX??0)>.4?.132:.22,dir=end===nose?1:-1;
    const n=Math.ceil(w*2/(d*.82)),m=fine?4:2;
    const depth=end.plate<bumper.z1?.066:.029;
    for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
      const x=w*(2*i/n-1),z=end.plate+.115*j/m;
      const glyph=fine&&j>0&&j<m&&Math.abs(x)<w-.032&&Math.sin(x*92)>.05;
      dot((end.plateX??0)+x,(end===nose?faceY(z):tailY(z))+dir*depth,z,glyph?col.dark:col.plate,0,.81);
    }
  }
  // Lamps of the coarser levels: one bright sample each, so they still light up at night.
  if(!fine)for(const side of [-1,1]){
    for(const l of spec.nose.lamps)if(!l.amber)tiny(side*l.x,front+.01,l.z,Math.max(sig*.8,(l.r??l.w)*.7),col.core,M.trafficHeadlamp);
    const l=tail.lamp;
    c.add(side*l.x,rear-.01,l.z,Math.max(sig*.8,l.w*.68),sig*.78,Math.max(sig*.8,l.h*.66),col.tailCore,0,.98,8,0,0,M.trafficTailLamp);
  }

  // Wheels in their arches.
  // Tyre and wheel form a group of their own, so the renderer can turn and steer them.
  const tw=.092,outer=W-.012,xc=outer-tw,rim=R-.118,spans=[];
  const style=spec.wheelStyle,metal=style==='white'?col.white:style==='cream'?spec.cap:style==='utility'?rgb('72797b'):col.steel;
  for(const side of [-1,1])for(const wy of spec.wheels){
    const at=(px,pr,a)=>[side*(xc+px),wy+pr*Math.cos(a),R+pr*Math.sin(a)];
    const first=c.count,close=()=>spans.push({index:(wy===spec.wheels[0]?0:2)+(side>0?1:0),first,count:c.count-first});
    if(far){
      for(let i=0;i<8;i++)tiny(...at(0,R*.60,i*TAU/8+.39),R*.40,col.rubber);
      tiny(...at(tw*.6,0,0),R*.34,metal);
      close();
      continue;
    }
    const n=fine?Math.round(TAU*R/.027):24,size=fine?.019:.045;
    const tyre=fine?[[-tw,R-.045],[-tw*.86,R-.015],[-tw*.45,R-.002],[0,R],[tw*.45,R-.002],[tw*.86,R-.015],[tw,R-.045],[tw,R-.08],[tw*.97,rim+.012]]:
      [[-tw*.7,R-.03],[0,R-.012],[tw*.7,R-.03],[tw*.95,R-.085]];
    for(let i=0;i<n;i++){
      const a=i*TAU/n;
      for(const [px,pr] of tyre)tiny(...at(px,pr,a),size,shade(col.rubber,px<tw*.9&&i%2?1.22:.95));
    }
    // The wheel itself: a pressed steel disc with slots and a hubcap, or alloy spokes.
    const step=fine?.021:.06;
    for(let r=0;r<rim;r+=step){
      const m=Math.max(1,Math.round(TAU*r/(fine?.021:.06)));
      for(let i=0;i<m;i++){
        const a=i*TAU/m+r*3,k=r/rim;
        let depth=.012,colour=shade(metal,.92+.16*Math.sin(a));
        if(style==='alloy'){
          const spoke=Math.cos(5*a-.9*k);
          if(k>.26&&k<.86&&spoke<.25){depth=.06;colour=shade(col.dark,.6)}
          else if(k>.26&&spoke<.66)colour=col.chrome;
        }else if(style==='steel'){
          if(k<.52){depth=-.013+.063*k*k;colour=shade(col.chrome,.885+.26*Math.sin(a)*k*2)}
          else if(k<.667){depth=.019;colour=col.dark}
          else if(k<.85&&Math.cos(10*a)>.4){depth=.042;colour=col.dark}
        }else if(k>.52&&k<.8&&Math.cos((style==='cream'?8:6)*a)>.32){
          depth=.045;colour=shade(col.dark,.55);
        }
        if(k<.30&&style!=='steel'){
          depth=.002;
          colour=style==='cream'||style==='utility'?col.chrome:shade(col.dark,1.3);
        }
        tiny(...at(tw-depth,r,a),fine?.013:.04,colour);
      }
    }
    if(fine)for(let i=0;i<n;i++)tiny(...at(tw-.004,rim+.004,i*TAU/n),.011,style==='white'?col.white:col.chrome);
    close();
    // The dark lining of the arch and its lip.
    const lining=fine?.05:.10;
    for(let a=-.35;a<Math.PI+.35;a+=lining/(R+.045))for(let x=W-.07;x>W-.32;x-=lining){
      const z=R+(R+.045)*Math.sin(a);
      if(z>z0-.02)dot(side*x,wy+(R+.045)*Math.cos(a),z,shade(col.dark,.45),0,fine?1.5:.9);
    }
    for(let a=0;a<=Math.PI;a+=(fine?.022:.07)/(R+.052)){
      const y=wy+(R+.052)*Math.cos(a),z=R+(R+.052)*Math.sin(a);
      if(z<z0+.02)continue;
      const x=side*(sideX(y,z)+(spec.archPlastic?.024:.008));
      if(spec.archPlastic)for(const lift of [0,.03,.06])tiny(x,y+lift*Math.cos(a),z+lift*Math.sin(a),fine?.016:.04,shade(col.plastic,.9));
      else tiny(x,y,z,fine?.012:.035,lacquer(.5),M.trafficPaint);
    }
  }

  // Samples on five faces of a box, for loads and fittings.
  function box(x0,x1,y0,y1,za,zb2,colour,s=d){
    const nx=Math.max(1,Math.round((x1-x0)/s)),ny=Math.max(1,Math.round((y1-y0)/s)),nz=Math.max(1,Math.round((zb2-za)/s));
    const put=(x,y,z,light)=>c.add(x,y,z,s*.6,s*.6,s*.6,shade(colour,light),0,.98,8);
    const px=i=>x0+(i+.5)*(x1-x0)/nx,py=j=>y0+(j+.5)*(y1-y0)/ny,pz=k=>za+(k+.5)*(zb2-za)/nz;
    for(let i=0;i<nx;i++)for(let j=0;j<ny;j++)put(px(i),py(j),zb2,1.08);
    for(let i=0;i<nx;i++)for(let k=0;k<nz;k++){put(px(i),y0,pz(k),.78);put(px(i),y1,pz(k),.86)}
    for(let j=0;j<ny;j++)for(let k=0;k<nz;k++){put(x0,py(j),pz(k),.80);put(x1,py(j),pz(k),.80)}
  }

  if(!far){
    // Mirrors and side indicators.
    const my=Math.min(frontRake(zb+.06),spec.windows.at(-1)[1])-.052;
    for(const side of [-1,1]){
      const root=sideX(my,zb+.035),x=side*(root+.14);
      if(fine){
        for(let i=0;i<7;i++)tiny(side*(root+i*.018),my,zb+.032+i*.010,.016,col.dark);
        for(let i=-3;i<=3;i++)for(let k=-2;k<=2;k++){
          if(Math.abs(i)+Math.abs(k)>4)continue;
          tiny(x+i*.022,my,zb+.119+k*.021,.016,lacquer(.78),M.trafficPaint);
          tiny(x+i*.022,my-.027,zb+.119+k*.021,.014,Math.abs(i)===3||Math.abs(k)===2?col.dark:rgb('9fb1b6'));
        }
      }else tiny(x,my,zb+.112,.06,lacquer(.8),M.trafficPaint);
      tiny(side*(sideX(front-.55,zc+.14)+.006),front-.55,zc+.14,fine?.016:.03,col.amber);
    }
  }
  if(fine){
    // Door cuts terminate at the belt or curve around the rear wheel.
    for(const side of [-1,1]){
      const detail=(y,z,depth,r,colour)=>tiny(side*(sideX(y,z)+depth),y,z,r,colour);
      for(const edge of spec.doors){
        const high=spec.slider&&edge<.3?1.812:zb+.007;
        for(let z=z0+.08;z<high;z+=.023){
          const y=edge+(spec.rearCut&&edge<-.5?.25*smooth((zb-z)/.51):0);
          if(!arch(y,z))detail(y,z,.007,.010,shade(col.dark,.75));
        }
      }
      for(const centre of spec.handles)for(let i=-4;i<=4;i++){
        const y=centre+i*.016,z=zb-.087;
        detail(y,z,.014,.021,col.dark);
        detail(y,z+.009,.035,.014,spec.beltChrome?col.chrome:col.steel);
      }
      // Filler cap on the left.
      if(side<0)for(let i=0;i<12;i++){const a=i*TAU/12,y=rear+.72+.05*Math.cos(a),z=zc+.17+.05*Math.sin(a);tiny(side*(sideX(y,z)+.004),y,z,.008,shade(col.dark,.7))}
    }
    // Wipers on the windscreen and an aerial on the wing.
    if(screen)for(const [x0,x1] of [[-.04,.39],[-.494,-.064]])for(let i=0;i<=20;i++){
      const s=i/20,t=lerp(.923,.827,s),y=lerp(screen.a[0],screen.b[0],t),z=lerp(screen.a[1],screen.b[1],t);
      const x=lerp(x0,x1,s),dome=crowned(screen.a,screen.b)?.024*(1-(x/sideX(y,z-.064))**2):0;
      tiny(x,y+.009,z+.009+dome,.011,col.dark);
    }
    const hood=find('hood');
    if(hood)for(let i=0;i<22;i++)tiny(-(W-.14),hood.a[0]+.16-i*.004,lerp(hood.a[1],hood.b[1],.15)+.02+i*.018,.0045,col.steel);
  }
  spec.extra({fine,far,dot,tiny,box,sideX,rod,rack});
  // The shadow under the car.
  c.add(0,middle,.06,W*.95,half*.78,.03,col.dark,0,.69,7);
  c.wheelSpans=spans.sort((a,b)=>a.index-b.index);
  c.hub={x:xc,front:spec.wheels[0],rear:spec.wheels[1],R};
  return c;
}

// One vehicle as a cloud of its own, for cars that stand in the landscape.
export function makeTrafficModel(name='saloon',level=0){
  return build(specs.find(s=>s.name===name)??specs[0],level);
}

// All types and levels in one cloud; `types` says where each one lies.
export function makeTrafficFleet(service=false){
  const fleetSpecs=service?[...specs,grader]:specs;
  const parts=fleetSpecs.map(spec=>[0,1,2].map(level=>build(spec,level)));
  const fleet=new Cloud(parts.flat().reduce((sum,p)=>sum+p.count,0));
  fleet.wheelSpans=[];
  fleet.types=fleetSpecs.map((spec,i)=>({name:spec.name,wheels:spec.wheels,length:spec.front-spec.rear,hub:parts[i][0].hub,levels:parts[i].map(part=>{
    const first=fleet.count;
    for(const span of part.wheelSpans)fleet.wheelSpans.push({...span,first:first+span.first});
    fleet.data.set(part.data.subarray(0,part.count*15),first*15);
    fleet.count+=part.count;
    return {first,count:part.count};
  })}));
  return fleet;
}

// A pair of overlapping cones per model, shared by every car at every
// detail level. Submitted separately at night, never to the shadow maps.
export function trafficBeams(types){
  const cloud=new Cloud(128),white=rgb('fff1d2');
  const spans=types.map(({name})=>{
    const spec=specs.find(s=>s.name===name)??(name==='grader'?grader:specs[0]);
    const lamp=spec.nose.lamps.find(l=>!l.amber),first=cloud.count;
    for(const side of [-1,1]){
      const x=side*lamp.x;
      cloud.add(x,spec.front+.09,lamp.z,.19,.16,.17,white,0,.54,8,0,0,M.streetlampGlow);
      for(const d of [.65,1.55,3.2,5.9,9.8,15.4,22]){
        const spread=.10+.13*d,length=.22+.30*d;
        cloud.add(x+side*d*.038,spec.front+d,lamp.z*.93-.016*d,spread,length,.09+.041*d,white,0,
          .23/(1+.14*d),8,0,-.016,M.streetlampGlow);
        if(d>1)cloud.add(x+side*d*.038,spec.front+d,.30,spread*1.14,length,.115,white,0,
          .31/(1+.051*d),8,0,0,M.streetlampGlow);
      }
    }
    return {first,count:cloud.count-first};
  });
  return {cloud,spans};
}
