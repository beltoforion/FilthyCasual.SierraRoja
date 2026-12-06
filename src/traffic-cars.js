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
  {name:'saloon',rear:-2.15,front:2.15,W:.84,z0:.20,zc:.50,zb:.88,roofZ:1.37,tumble:.80,
    profile:[[-2.15,.27,'tail'],[-2.13,.85,'boot'],[-1.40,.90,'rearGlass'],[-.90,1.34,'roof'],[.30,1.37,'screen'],[.92,.92,'hood'],[2.07,.80,'nose'],[2.15,.27]],
    windows:[[-1.30,-.24],[-.15,.82]],doors:[.66,-.19,-1.04],handles:[.50,-.36],wheels:[1.32,-1.28],R:.31,wheelStyle:'steel',
    bumper:{z0:.39,z1:.50,chrome:true},beltChrome:true,
    nose:{lamps:[{x:.62,z:.665,r:.088},{x:.42,z:.665,r:.078},{x:.62,z:.545,w:.06,h:.024,amber:true}],grille:{w:.31,z0:.585,z1:.745,bars:'h',chrome:true},plate:.415},
    tail:{lamps:[{x:.60,z:.67,w:.19,h:.075}],plate:.60},
    extra(k){
      if(!k.fine)return;
      for(const s of [-1,1])for(const y of [2.19,-2.19])k.box(s*.47-.03,s*.47+.03,y-.03,y+.03,.36,.53,col.dark,.02);
      for(let i=0;i<9;i++)k.tiny((i-4)*.012,2.09,.79,.008,col.chrome);
    }},
  {name:'mini',rear:-1.70,front:1.75,W:.76,z0:.18,zc:.46,zb:.82,roofZ:1.34,tumble:.82,
    profile:[[-1.70,.25,'tail'],[-1.68,.82,'rearGlass'],[-1.38,1.30,'roof'],[.22,1.34,'screen'],[.80,.86,'hood'],[1.66,.74,'nose'],[1.75,.25]],
    windows:[[-1.24,-.32],[-.23,.70]],doors:[.58,-.28],handles:[-.14],wheels:[1.18,-1.14],R:.27,wheelStyle:'steel',
    bumper:{z0:.36,z1:.44,chrome:true},beltChrome:true,
    nose:{lamps:[{x:.52,z:.625,r:.098},{x:.52,z:.49,w:.05,h:.025,amber:true}],grille:{w:.34,z0:.52,z1:.70,bars:'h',chrome:true},plate:.385},
    tail:{lamps:[{x:.61,z:.63,w:.075,h:.12}],plate:.50},
    extra(k){
      // Luggage on a roof rack.
      const z=1.345;
      if(k.fine){
        for(const x of [-.52,.52])for(let y=-1.05;y<=.05;y+=.02)k.tiny(x,y,z+.03,.008,col.chrome);
        for(const y of [-1.0,-.5,0])for(let x=-.52;x<=.52;x+=.02)k.tiny(x,y,z+.03,.008,col.chrome);
      }
      k.box(-.34,.30,-.92,-.26,z+.05,z+.26,col.leather,k.fine?.03:k.far?.2:.07);
      k.box(-.20,.40,-.20,.02,z+.05,z+.19,col.olive,k.fine?.03:k.far?.2:.07);
    }},
  {name:'estate',rear:-2.25,front:2.20,W:.85,z0:.20,zc:.50,zb:.90,roofZ:1.40,tumble:.81,
    profile:[[-2.25,.27,'tail'],[-2.23,.88,'rearGlass'],[-1.98,1.36,'roof'],[.34,1.40,'screen'],[.96,.94,'hood'],[2.12,.80,'nose'],[2.20,.27]],
    windows:[[-1.90,-1.14],[-1.05,-.22],[-.13,.86]],doors:[.68,-.17,-1.09],handles:[.52,-.34],wheels:[1.34,-1.30],R:.31,wheelStyle:'alloy',
    bumper:{z0:.34,z1:.52,chrome:false},strip:.58,
    nose:{lamps:[{x:.50,z:.665,w:.15,h:.068},{x:.685,z:.665,w:.03,h:.06,amber:true}],grille:{w:.33,z0:.60,z1:.73,bars:'h',chrome:false},plate:.39},
    tail:{lamps:[{x:.56,z:.70,w:.14,h:.085}],plate:.58},
    extra(k){
      if(!k.fine)return;
      for(const x of [-.56,.56]){
        for(let y=-1.85;y<=.20;y+=.02)k.tiny(x,y,1.43,.009,col.dark);
        for(const y of [-1.85,-.8,.2])for(let z=1.385;z<1.43;z+=.012)k.tiny(x,y,z,.008,col.dark);
      }
      for(let i=0;i<14;i++)k.tiny(-.10+i*.022,-2.262+.02*i/14,.95+i*.02,.007,col.dark);
    }},
  {name:'pickup',rear:-2.40,front:2.35,W:.88,z0:.30,zc:.58,zb:.98,roofZ:1.56,tumble:.84,
    profile:[[-2.40,.37,'tail'],[-2.39,1.00,'bed'],[-.52,1.00,'cabBack'],[-.50,1.54,'roof'],[.42,1.56,'screen'],[.98,1.06,'hood'],[2.26,.96,'nose'],[2.35,.37]],
    windows:[[-.42,.88]],doors:[.72,-.46],handles:[-.30],wheels:[1.50,-1.42],R:.36,wheelStyle:'white',
    bumper:{z0:.48,z1:.60,chrome:true},bedFloor:.60,
    nose:{lamps:[{x:.60,z:.80,w:.13,h:.075},{x:.60,z:.68,w:.10,h:.03,amber:true}],grille:{w:.44,z0:.66,z1:.89,bars:'h',chrome:true},plate:.50},
    tail:{lamps:[{x:.65,z:.80,w:.06,h:.11}],plate:.62},
    extra(k){
      // The inside of the bed and its load: hay bales and a crate.
      const s=k.fine?.036:k.far?.17:.08,w=.80;
      if(!k.far)for(let y=-2.34;y<-.56;y+=s)for(let z=.63;z<.98;z+=s)for(const x of [-w,w])k.dot(x,y,z,shade(col.dark,.9));
      if(!k.far)for(let x=-w;x<=w;x+=s)for(let z=.63;z<.98;z+=s){k.dot(x,-2.34,z,shade(col.dark,.8));k.dot(x,-.56,z,shade(col.dark,1))}
      k.box(-.68,.02,-1.50,-.66,.61,1.05,col.hay,s);
      k.box(.10,.70,-1.36,-.66,.61,1.03,col.hay,s);
      k.box(-.50,.32,-2.22,-1.62,.61,1.08,col.wood,s);
      if(k.fine){
        for(const [x0,x1,y0,y1,z] of [[-.68,.02,-1.50,-.66,1.055],[.10,.70,-1.36,-.66,1.035]])
          for(const y of [lerp(y0,y1,.3),lerp(y0,y1,.7)])for(let x=x0;x<=x1;x+=.02)k.tiny(x,y,z,.008,rgb('7b5a34'));
        for(const z of [.75,.92])for(let x=-.50;x<=.32;x+=.02)k.tiny(x,-2.225,z,.009,shade(col.wood,.6));
        // Mud flaps.
        for(const x of [-.80,.80])k.box(x-.11,x+.11,-1.86,-1.84,.12,.40,col.dark,.03);
      }
    }},
  {name:'van',rear:-2.30,front:2.30,W:.90,z0:.26,zc:.60,zb:1.04,roofZ:1.93,tumble:.90,round:.10,
    profile:[[-2.30,.33,'tail'],[-2.29,1.90,'roof'],[1.22,1.93,'screen'],[1.88,1.08,'hood'],[2.23,.98,'nose'],[2.30,.33]],
    windows:[[.30,1.26]],doors:[1.30,.24,-1.05],handles:[.34],wheels:[1.48,-1.40],R:.33,wheelStyle:'white',
    bumper:{z0:.40,z1:.56,chrome:false},strip:.82,
    nose:{lamps:[{x:.56,z:.78,w:.13,h:.075},{x:.725,z:.78,w:.03,h:.07,amber:true}],grille:{w:.40,z0:.66,z1:.86,bars:'h',chrome:false},plate:.44},
    tail:{lamps:[{x:.69,z:.92,w:.05,h:.17}],plate:.62,glass:{x0:.10,x1:.62,z0:1.24,z1:1.66},seam:true},
    extra(k){
      if(k.far)return;
      // A ladder on a roof rack.
      const z=1.93,s=k.fine?.02:.07,t=k.fine?.009:.03;
      for(const x of [-.66,.66])for(let y=-2.0;y<=.9;y+=s)k.tiny(x,y,z+.05,t,col.alu);
      for(let y=-2.0;y<=.91;y+=.58)for(let x=-.66;x<=.66;x+=s)k.tiny(x,y,z+.05,t,col.alu);
      for(const x of [-.22,.12])for(let y=-1.9;y<=.8;y+=s)k.tiny(x,y,z+.10,t,col.steel);
      for(let y=-1.8;y<=.8;y+=.29)for(let x=-.22;x<=.12;x+=s)k.tiny(x,y,z+.10,t,col.steel);
      if(k.fine)for(const side of [-1,1])for(let y=-1.0;y<.2;y+=.02)k.tiny(side*(k.sideX(y,1.10)+.006),y,1.10,.007,col.dark);
    }},
  {name:'jeep',rear:-1.95,front:2.00,W:.84,z0:.36,zc:.64,zb:1.08,roofZ:1.76,tumble:.90,round:.05,taper:.07,
    profile:[[-1.95,.43,'tail'],[-1.94,1.72,'roof'],[.22,1.76,'screen'],[.52,1.14,'hood'],[1.90,1.08,'nose'],[2.00,.43]],
    windows:[[-1.76,-.88],[-.76,.42]],doors:[.50,-.82],handles:[-.66],wheels:[1.36,-1.30],R:.38,wheelStyle:'white',archPlastic:true,
    bumper:{z0:.52,z1:.64,chrome:false},
    nose:{lamps:[{x:.56,z:.90,r:.092},{x:.56,z:.74,w:.055,h:.03,amber:true}],grille:{w:.36,z0:.74,z1:1.00,bars:'v',chrome:false},plate:.53},
    tail:{lamps:[{x:.68,z:.90,w:.055,h:.10}],plate:.66,glass:{x0:0,x1:.60,z0:1.22,z1:1.60}},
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
        for(let i=0;i<m;i++){const a=i*TAU/m;k.tiny(r*Math.cos(a),y-.085,z+r*Math.sin(a),k.fine?.014:.04,r<.07?col.dark:col.white)}
      }
      // A roof rack with two jerrycans, and a bar in front of the grille.
      for(const x of [-.34,.02])k.box(x,x+.30,-1.50,-1.34,1.85,2.20,col.olive,k.fine?.03:k.far?.2:.07);
      if(k.far)return;
      const s=k.fine?.02:.07,t=k.fine?.009:.03;
      for(const x of [-.62,.62])for(let yy=-1.7;yy<=0;yy+=s)k.tiny(x,yy,1.83,t,col.dark);
      for(let yy=-1.7;yy<=.01;yy+=.425)for(let x=-.62;x<=.62;x+=s)k.tiny(x,yy,1.83,t,col.dark);
      if(k.fine){
        for(const x of [-.40,.40])for(let zz=.56;zz<1.06;zz+=.018)k.tiny(x,2.10,zz,.012,col.dark);
        for(const zz of [.78,1.05])for(let x=-.40;x<=.40;x+=.018)k.tiny(x,2.10,zz,.012,col.dark);
        for(const side of [-1,1])k.box(side*.86-.07,side*.86+.07,-.80,.50,.36,.40,col.dark,.03);
      }
    }},
];
export const trafficTypeNames=specs.map(s=>s.name);

function build(spec,level){
  const d=spacing[level],fine=level===0,far=level===2,sig=d*.60;
  const c=new Cloud(fine?26000:far?1200:6000);
  const {rear,front,W,z0,zc,zb,roofZ,profile,R}=spec,middle=(front+rear)/2,half=(front-rear)/2;
  const dot=(x,y,z,colour,material=0,k=1)=>c.add(x,y,z,sig*k,sig*k,sig*k,colour,0,.98,8,0,0,material);
  const tiny=(x,y,z,s,colour,material=0)=>c.add(x,y,z,s,s,s,colour,0,.98,8,0,0,material);
  // Paint stores only how bright the panel is; the renderer gives every car its colour.
  const lacquer=light=>{const l=clamp(light,.22,1)*.8;return [l,l,l]};
  const paint=(x,y,z,light)=>dot(x,y,z,lacquer(light),M.trafficPaint);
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
  const glassAt=(y,z,top)=>z>zb+.03&&z<top-.07&&spec.windows.some(([a,b])=>y>Math.max(a,rearRake(z))&&y<Math.min(b,frontRake(z)));
  const bumper=spec.bumper,bumperColour=light=>shade(bumper.chrome?col.chrome:col.plastic,bumper.chrome?light:1);
  function plate(x,y,z,foot){
    if(Math.abs(x)>.26||z<foot||z>foot+.115)return false;
    const glyph=fine&&Math.abs(z-foot-.057)<.03&&Math.abs(x)<.21&&Math.sin(x*82)>.15;
    dot(x,y,z,glyph?col.dark:col.plate);
    return true;
  }

  // Flanks.
  for(let y=rear+d/2;y<front;y+=d){
    const top=topAt(y),cabin=top>zb+.2;
    for(let z=z0+d*.5;z<top-.01;z+=d){
      if(arch(y,z))continue;
      const x=sideX(y,z,top),lean=(sideX(y,z+.02,top)-sideX(y,z-.02,top))/.04,light=.62-.34*lean/Math.hypot(1,lean);
      for(const side of [-1,1]){
        if(z<z0+.07)dot(side*x,y,z,shade(col.dark,.9));
        else if(z>bumper.z0&&z<bumper.z1&&(y>front-.24||y<rear+.24))dot(side*(x+.012),y,z,bumperColour(.8+.3*(z-bumper.z0)/(bumper.z1-bumper.z0)));
        else if(glassAt(y,z,top)){
          // The sky in the glass, crossed by a streak of reflection.
          const phase=((y*.8+z*1.7)%1.3+1.3)%1.3-.5;
          dot(side*x,y,z,shade(col.glass,.72+.6*(z-zb)/(roofZ-zb)+.3*Math.exp(-phase*phase/.012)));
        }else if(!far&&spec.strip&&Math.abs(z-spec.strip)<d*.5)dot(side*(x+.008),y,z,shade(col.plastic,.9));
        else if(!far&&spec.beltChrome&&cabin&&Math.abs(z-zb-.012)<d*.5&&y>rearRake(zb)-.1&&y<frontRake(zb)+.1)dot(side*(x+.004),y,z,col.chrome);
        else paint(side*x,y,z,light);
      }
    }
  }

  // The deck: tail, boot, glass, roof, bonnet and nose, across the car.
  const noseLamp=(ax,z)=>spec.nose.lamps.find(l=>l.r?Math.hypot(ax-l.x,z-l.z)<l.r:Math.abs(ax-l.x)<l.w&&Math.abs(z-l.z)<l.h);
  for(const {a,b,tag} of segments){
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.round(length/d));
    const up=(b[0]-a[0])/length,light=.62+.34*up,flat=Math.abs(up)>.5;
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,y=lerp(a[0],b[0],t),zs=lerp(a[1],b[1],t),top=topAt(y),rr=roundOf(top);
      const hw=sideX(y,Math.min(zs,top-rr),top)-(zs>top-rr-1e-6?rr*.45:0),m=Math.max(1,Math.round(2*hw/d));
      for(let j=0;j<m;j++){
        const x=-hw+(j+.5)*2*hw/m,ax=Math.abs(x),u=x/hw,z=zs+(flat?.03*(1-u*u):0);
        if(tag==='screen'||tag==='rearGlass'){
          const high=tag==='screen'?1-t:t;
          if(ax<hw-.06&&t>.07&&t<.93)dot(x,y,z,shade(col.glass,.9+.45*high+.25*Math.exp(-((u-.35)**2)/.02)));
          else if(!far&&ax<hw-.035&&t>.035&&t<.965)dot(x,y,z,shade(col.dark,.85));
          else paint(x,y,z,light);
        }else if(tag==='nose'){
          const lamp=fine?noseLamp(ax,z):null,g=spec.nose.grille;
          if(z>bumper.z0&&z<bumper.z1)dot(x,y+.035,z,bumperColour(.82+.32*(z-bumper.z0)/(bumper.z1-bumper.z0)));
          else if(lamp&&lamp.amber)dot(x,y+.012,z,col.amber);
          else if(lamp){
            const centre=lamp.r?Math.hypot(ax-lamp.x,z-lamp.z)<lamp.r*.45:Math.abs(ax-lamp.x)<lamp.w*.5&&Math.abs(z-lamp.z)<lamp.h*.5;
            dot(x,y+(centre?.03:.014),z,centre?col.core:col.lamp,M.trafficHeadlamp);
          }else if(fine&&spec.nose.lamps.some(l=>l.r&&Math.hypot(ax-l.x,z-l.z)<l.r+.024))dot(x,y+.016,z,col.chrome);
          else if(plate(x,y+.04,z,spec.nose.plate));
          else if(ax<g.w&&z>g.z0&&z<g.z1){
            const bar=!far&&(g.bars==='v'?(ax/.075)%1<.36:((z-g.z0)/.046)%1<.36);
            dot(x,y-(bar?0:.02),z,bar?(g.chrome?col.chrome:shade(col.plastic,1.25)):shade(col.dark,.5));
          }else paint(x,y,z,light+.03);
        }else if(tag==='tail'){
          const lamp=fine?spec.tail.lamps.find(l=>Math.abs(ax-l.x)<l.w&&Math.abs(z-l.z)<l.h):null,g=spec.tail.glass;
          if(z>bumper.z0&&z<bumper.z1)dot(x,y-.035,z,bumperColour(.82+.32*(z-bumper.z0)/(bumper.z1-bumper.z0)));
          else if(lamp){
            const wide=lamp.w>.12,part=(ax-lamp.x)/lamp.w,deep=Math.abs(part)<.5&&Math.abs(z-lamp.z)<lamp.h*.5;
            if(wide&&part>.45)dot(x,y-.012,z,col.amber);
            else if(wide&&part<-.6)dot(x,y-.012,z,col.lamp);
            else dot(x,y-(deep?.028:.012),z,deep?col.tailCore:col.tail,M.trafficTailLamp);
          }else if(plate(x,y-.02,z,spec.tail.plate));
          else if(g&&ax>g.x0&&ax<g.x1&&z>g.z0&&z<g.z1)dot(x,y,z,shade(col.glass,.8+.5*(z-g.z0)/(g.z1-g.z0)));
          else if(!far&&g&&ax>g.x0-.03&&ax<g.x1+.03&&z>g.z0-.03&&z<g.z1+.03)dot(x,y,z,shade(col.dark,.85));
          else if(fine&&spec.tail.seam&&ax<.008)dot(x,y,z,shade(col.dark,.6));
          else paint(x,y,z,light-.04);
        }else if(tag==='bed'){
          if(ax>hw-.075||t<.035)paint(x,y,z,.9);
          else dot(x,y,spec.bedFloor,shade(col.dark,1.15));
        }else if(tag==='cabBack'){
          if(ax<hw-.17&&z>zb+.12&&z<roofZ-.13)dot(x,y,z,shade(col.glass,.9+.4*(z-zb)/(roofZ-zb)));
          else paint(x,y,z,light-.03);
        }else paint(x,y,z,light-(u*u>.86?.05:0));
      }
    }
  }
  // Lamps of the coarser levels: one bright sample each, so they still light up at night.
  if(!fine)for(const side of [-1,1]){
    for(const l of spec.nose.lamps)if(!l.amber)tiny(side*l.x,front+.01,l.z,Math.max(sig*.8,(l.r??l.w)*.7),col.core,M.trafficHeadlamp);
    for(const l of spec.tail.lamps)tiny(side*l.x,rear-.01,l.z,Math.max(sig*.8,Math.max(l.w,l.h)*.6),col.tailCore,M.trafficTailLamp);
  }

  // Wheels in their arches.
  // Tyre and wheel form a group of their own, so the renderer can turn and steer them.
  const tw=.092,outer=W-.012,xc=outer-tw,rim=R-.118,spans=[];
  for(const side of [-1,1])for(const wy of spec.wheels){
    const at=(px,pr,a)=>[side*(xc+px),wy+pr*Math.cos(a),R+pr*Math.sin(a)];
    const first=c.count,close=()=>spans.push({index:(wy===spec.wheels[0]?0:2)+(side>0?1:0),first,count:c.count-first});
    if(far){
      for(let i=0;i<8;i++)tiny(...at(0,R*.60,i*TAU/8+.39),R*.40,col.rubber);
      tiny(...at(tw*.6,0,0),R*.34,spec.wheelStyle==='white'?col.white:col.steel);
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
    const metal=spec.wheelStyle==='white'?col.white:col.steel,step=fine?.021:.06;
    for(let r=0;r<rim;r+=step){
      const m=Math.max(1,Math.round(TAU*r/(fine?.021:.06)));
      for(let i=0;i<m;i++){
        const a=i*TAU/m+r*3,k=r/rim;
        let depth=.012,colour=shade(metal,.92+.16*Math.sin(a));
        if(spec.wheelStyle==='alloy'){
          if(k>.26&&k<.86&&Math.cos(5*a-.9*k)<.25){depth=.06;colour=shade(col.dark,.6)}
        }else if(k>.52&&k<.80&&Math.cos((spec.wheelStyle==='white'?6:10)*a)>.42){depth=.045;colour=shade(col.dark,.55)}
        if(k<.30){depth=spec.wheelStyle==='steel'?-.006:.004;colour=spec.wheelStyle==='steel'?shade(col.chrome,.9+.2*Math.sin(a)):shade(col.dark,1.3)}
        tiny(...at(tw-depth,r,a),fine?.013:.04,colour);
      }
    }
    if(fine)for(let i=0;i<n;i++)tiny(...at(tw-.004,rim+.004,i*TAU/n),.011,spec.wheelStyle==='white'?col.white:col.chrome);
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
    const my=frontRake(zb+.06)+.03,ms=fine?.02:.05;
    for(const side of [-1,1]){
      const x=side*(widthAt(my)+.085);
      if(fine){
        for(let i=-2;i<=2;i++)for(let k=-1;k<=1;k++){tiny(x+i*.016,my,zb+.085+k*.022,.014,lacquer(.8),M.trafficPaint);tiny(x+i*.016,my-.02,zb+.085+k*.022,.011,rgb('9fb1b6'))}
        for(let i=0;i<4;i++)tiny(x-side*(.03+i*.014),my,zb+.05,.009,col.dark);
      }else tiny(x,my,zb+.085,ms,lacquer(.8),M.trafficPaint);
      tiny(side*(sideX(front-.55,zc+.14)+.006),front-.55,zc+.14,fine?.016:.03,col.amber);
    }
  }
  if(fine){
    // Door gaps, handles, the drip rail and the window frames.
    const top=y=>topAt(y)-roundOf(topAt(y))*.8;
    for(const side of [-1,1]){
      for(const y of spec.doors)for(let z=z0+.09;z<top(y);z+=.022)if(!arch(y,z))tiny(side*(sideX(y,z)+.003),y,z,.0075,shade(col.dark,.6));
      for(const y of spec.handles)for(let i=0;i<9;i++)tiny(side*(sideX(y,zb-.09)+.013),y+i*.013,zb-.09,.0095,col.chrome);
      for(const [a,b] of spec.windows){
        for(let y=Math.max(a,rearRake(zb+.03));y<Math.min(b,frontRake(zb+.03));y+=.02)tiny(side*(sideX(y,zb+.03)+.004),y,zb+.03,.008,spec.beltChrome?col.chrome:col.dark);
        for(const [y,z] of [a,b].flatMap(edge=>Array.from({length:Math.ceil((roofZ-zb)/.02)},(_,i)=>[edge,zb+.03+i*.02])))
          if(z<topAt(y)-.07&&y>rearRake(z)-.005&&y<frontRake(z)+.005)tiny(side*(sideX(y,z)+.004),y,z,.008,col.dark);
      }
      for(let y=rearRake(roofZ-.1);y<frontRake(roofZ-.1);y+=.022){
        const t=topAt(y);
        if(t>zb+.25)tiny(side*(sideX(y,t-roundOf(t)*.55)+.006),y,t-roundOf(t)*.55,.009,spec.beltChrome?col.chrome:col.dark);
      }
      // Filler cap on the left, exhaust on the right.
      if(side<0)for(let i=0;i<12;i++){const a=i*TAU/12,y=rear+.72+.05*Math.cos(a),z=zc+.17+.05*Math.sin(a);tiny(side*(sideX(y,z)+.004),y,z,.008,shade(col.dark,.7))}
      else for(let i=0;i<10;i++){const a=i*TAU/10;tiny(.42+.028*Math.cos(a),rear-.02,z0+.03+.028*Math.sin(a),.012,i%2?col.chrome:col.dark)}
    }
    // Wipers on the windscreen and an aerial on the wing.
    if(screen)for(const [x0,x1] of [[-.04,.34],[-.52,-.14]])for(let i=0;i<=16;i++){
      const s=i/16,t=lerp(.93,.52,s),y=lerp(screen.a[0],screen.b[0],t),z=lerp(screen.a[1],screen.b[1],t);
      tiny(lerp(x0,x1,s),y+.008,z+.012,.008,col.dark);
    }
    const hood=find('hood');
    if(hood)for(let i=0;i<22;i++)tiny(-(W-.14),hood.a[0]+.16-i*.004,lerp(hood.a[1],hood.b[1],.15)+.02+i*.018,.0045,col.steel);
  }
  spec.extra?.({fine,far,d,dot,tiny,box,sideX,topAt,paint});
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
export function makeTrafficFleet(){
  const parts=specs.map(spec=>[0,1,2].map(level=>build(spec,level)));
  const fleet=new Cloud(parts.flat().reduce((sum,p)=>sum+p.count,0));
  fleet.wheelSpans=[];
  fleet.types=specs.map((spec,i)=>({name:spec.name,wheels:spec.wheels,length:spec.front-spec.rear,hub:parts[i][0].hub,levels:parts[i].map(part=>{
    const first=fleet.count;
    for(const span of part.wheelSpans)fleet.wheelSpans.push({...span,first:first+span.first});
    fleet.data.set(part.data.subarray(0,part.count*15),first*15);
    fleet.count+=part.count;
    return {first,count:part.count};
  })}));
  return fleet;
}
