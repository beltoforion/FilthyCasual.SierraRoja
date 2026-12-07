// The second shape of the player's car: a low mid-engine wedge in the
// Italian manner of around 1980, flat taut panels meeting in crisp creases.
//
// It is not a second model. Every splat of the rally car (rally.js) gets a
// partner here: a record with its own place, size, rotation, colour, opacity
// and material. The store keeps these records behind the other splats and the
// car shader blends between both with one number, carMorph (0 rally car,
// 1 sports car), so the car flows from one shape into the other.
//
// The sports car is built on its own (buildSportsBody, buildSportsWheel) and
// then paired splat by splat with the rally car by recursive bisection: both
// clouds are split at the same count along their longest axis again and again,
// so each rally splat travels to a nearby place of the same region (roof to
// roof, nose to nose). The wheels pair the same way in their own frame.
//
// Body splats are flat discs whose third axis is the surface normal; the shader
// reads that normal for the clear coat. The colours carry a baked clear coat:
// darker towards the vertical, a pale sky band on top of the shoulder crease
// and on the centre of bonnet and roof, a dark horizon line under the crease.
import {TAU,clamp,rgb} from './cloud.js';
import {packSplat,recordFloats} from './engine/splat-format.js';
import {wheelLayout,wheelRadius,wheelbase} from './wheels.js';
import {lampMount} from './headlights.js';
import {makeRallyCar} from './rally.js';
import {defaultCar} from './vehicle-model.js';

const mix=(a,b,t)=>a+(b-a)*t;
const lerp3=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const len=a=>Math.hypot(a[0],a[1],a[2]);
const unit=a=>{const l=len(a)||1;return [a[0]/l,a[1]/l,a[2]/l]};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const scaleC=(c,f)=>c.map(v=>clamp(v*f,.004,.996));
const mixC=(a,b,t)=>a.map((v,i)=>clamp(mix(v,b[i],t),.004,.996));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t)};
function table(rows,y){
  // rows sorted by descending y (nose first); linear in between, flat outside.
  if(y>=rows[0][0])return rows[0].slice(1);
  for(let i=1;i<rows.length;i++)if(y>=rows[i][0]){
    const a=rows[i-1],b=rows[i],t=(y-b[0])/(a[0]-b[0]);
    return b.slice(1).map((v,k)=>mix(v,a[k+1],t));
  }
  return rows[rows.length-1].slice(1);
}

// ---- dimensions ------------------------------------------------------------------
export const sportsWheelbase=2.50;
const frontAxle=1.22,rearAxle=-1.28,nose=2.12,tail=-1.98;
export const sportsTrack={front:.825,rear:.828};
// Tyres: the same outer radius as the rally car (and the physics), wider.
const tyreHalf={front:.129,rear:.152},rimRadius=.262,archRadius=wheelRadius+.03;
export const sportsWheelLayout=wheelLayout.map(w=>{
  const [x,,z]=w.pivot,front=w.pivot[1]>0;
  return {...w,pivot:[Math.sign(x)*(front?sportsTrack.front:sportsTrack.rear),front?frontAxle:rearAxle,z]};
});
// The front lamps: two rectangular units in a black band under the blade nose.
export const sportsLamp=[.55,nose-.012,.405];

// Half sections of the body: [y, centre top, top edge x, top edge z, crease x,
// crease z, skirt x]. The crease is one straight wedge line rising from the
// nose to the tail. The skirt runs at 0.25 m, the sill at 0.13 m.
const crease=y=>.47+(nose-y)*.061;
// Over the wheels the side stands almost upright up to the wing top, so the
// arches sit under the bonnet and deck; between them it leans in at the waist.
const sections=[
  [nose, .470,.60,.472,.80,crease(nose),.78],
  [2.02, .505,.78,.54,.905,crease(2.02),.885],
  [1.80, .575,.885,.67,.95,crease(1.80),.93],
  [1.45, .665,.935,.79,.965,crease(1.45),.945],
  [1.00, .735,.925,.79,.965,crease(1.00),.945],
  [0.62, .745,.88,.765,.965,crease(.62),.945],
  [-.30, .775,.88,.775,.97,crease(-.30),.95],
  [-.75, .80,.935,.815,.98,crease(-.75),.96],
  [-1.25,.825,.955,.835,.985,crease(-1.25),.965],
  [-1.70,.835,.945,.84,.98,crease(-1.70),.96],
  [tail, .84,.925,.84,.965,crease(tail),.945]];
const sill=.13,skirt=.25;
function section(y){
  const [zt,xe,ze,xc,zc,xl]=table(sections,y);
  // centre top, top edge, crease, skirt top, sill, floor centre
  return [[0,zt],[xe,ze],[xc,zc],[xl,skirt],[xl-.05,sill],[0,sill]];
}
// The cabin: windscreen base, roof front, roof rear, rear window base.
const screenBase={y:.97,z:.755,x:.84},roofFront={y:.13,z:1.055,x:.62},roofRear={y:-.42,z:1.05,x:.60};
const backBase={y:-.64,z:.80};

// ---- colours ---------------------------------------------------------------------
const rosso=rgb('a8121a'),sky=rgb('e9b4b4'),skyHigh=rgb('ffd8d0'),satin=rgb('222326');
const glassTint=rgb('141b21'),rubber=rgb('0b0b0c'),void_=rgb('0c0c0e');
// Baked clear coat: darker towards the vertical (the shader adds the gloss).
const paintFor=n=>scaleC(rosso,.45+.55*Math.max(n[2],0));

// ---- building blocks ---------------------------------------------------------------
function makeCollector(){
  const out=[];
  // One flat splat: centre, tangent axes a, b (with their half sizes) and the
  // normal as third axis, thickness t.
  out.disc=(p,ta,tb,sa,sb,c,material=0,opacity=.98,t=.0035)=>{
    const a=unit(ta);let b=sub(tb,a.map(v=>v*dot(tb,a)));b=unit(b);
    const n=cross(a,b);
    out.push({p,axes:[a.map(v=>v*sa),b.map(v=>v*sb),n.map(v=>v*t)],c,material,opacity});
  };
  return out;
}
// The outward direction of the body at p, for baked shading.
const outward=(p,n)=>dot(n,[p[0],p[1]-clamp(p[1],-1.3,1.5),p[2]-.48])<0?n.map(v=>-v):n;

// A patch P(u,v), u,v in [0,1], sampled at about `step` metres. colour(p,n,u,v)
// returns [colour,material] or null to leave a hole. Rows next to the edges
// get narrower splats so the creases stay sharp.
function patch(out,P,step,colour,{crisp=true,size=1.05,thick=.0035}={}){
  const span=(f)=>{let l=0,prev=f(0);for(let k=1;k<=8;k++){const q=f(k/8);l+=len(sub(q,prev));prev=q}return l};
  const lu=Math.max(span(u=>P(u,0)),span(u=>P(u,.5)),span(u=>P(u,1)));
  const lv=Math.max(span(v=>P(0,v)),span(v=>P(.5,v)),span(v=>P(1,v)));
  const nu=Math.max(1,Math.round(lu/step)),nv=Math.max(1,Math.round(lv/step));
  for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){
    const u=(i+.5)/nu,v=(j+.5)/nv,p=P(u,v);
    const tu=sub(P(Math.min(1,u+.5/nu),v),P(Math.max(0,u-.5/nu),v));
    const tv=sub(P(u,Math.min(1,v+.5/nv)),P(u,Math.max(0,v-.5/nv)));
    if(len(tu)<1e-6||len(tv)<1e-6)continue;
    const n=outward(p,unit(cross(tu,tv)));
    const got=colour(p,n,u,v);
    if(!got)continue;
    const [c,material=12,opacity=.98]=got;
    const edgeU=crisp&&(i===0||i===nu-1)?.55:1,edgeV=crisp&&(j===0||j===nv-1)?.55:1;
    out.disc(p,tu,tv,len(tu)*size*edgeU,len(tv)*size*edgeV,c,material,opacity,thick);
  }
}
// A thin line on the surface: one row of splats stretched along it.
function line(out,points,width,c,material=0,normalAt=null){
  for(let k=0;k+1<points.length;k++){
    const a=points[k],b=points[k+1],d=sub(b,a),l=len(d),n=Math.max(1,Math.ceil(l/.012));
    for(let i=0;i<n;i++){
      const p=lerp3(a,b,(i+.5)/n),nn=normalAt?normalAt(p):[0,0,1];
      const across=unit(cross(nn,d));
      out.disc(p,d,across,Math.max(.012,l/n*1.6),width,c,material,.98,.002);
    }
  }
}

// ---- the body ----------------------------------------------------------------------
const arches=[frontAxle,rearAxle];
const inArch=(y,z)=>arches.some(a=>(y-a)**2+(z-wheelRadius)**2<archRadius**2);
const intake={front:-.56,back:-.88,low:.36,high:.58};
const inIntake=(y,z)=>z>intake.low&&z<intake.high&&y<intake.front-.25*(z-intake.low)&&y>intake.back;
// The body side at (y, z): its x and outward normal (right-hand side).
function sideFacet(y,z){
  const s=section(y);
  for(let k=1;k<4;k++){
    const [x0,z0]=s[k],[x1,z1]=s[k+1];
    if((z<=z0&&z>=z1)||(k===1&&z>z0)||(k===3&&z<z1))
      return {x:mix(x0,x1,clamp((z0-z)/Math.max(1e-6,z0-z1),0,1)),n:unit([z0-z1,0,x1-x0])};
  }
  return {x:s[1][0],n:[1,0,0]};
}
const sideAt=(y,z)=>sideFacet(y,z);
const sideNormal=(y,z)=>sideFacet(y,z).n;
const sidePoint=(side,y,z,lift=.002)=>{
  const {x,n}=sideFacet(y,z);
  return [side*(x+n[0]*lift),y,z+n[2]*lift];
};
const sideNormalOf=side=>p=>{const n=sideNormal(p[1],p[2]);return [side*n[0],0,n[2]]};

function buildSportsBody(step){
  const out=makeCollector();
  const sides=[-1,1];
  // Lengthwise facets between neighbouring section points.
  const facet=(k,y0,y1,colour,skip)=>{
    for(const side of sides){
      patch(out,(u,v)=>{
        const y=mix(y0,y1,u),s=section(y),a=s[k],b=s[k+1];
        return [side*mix(a[0],b[0],v),y,mix(a[1],b[1],v)];
      },step,(p,n,u,v)=>skip&&skip(p,v)?null:colour(p,n,u,v));
    }
  };
  // Bonnet and engine deck (the cabin sits in between). Pale centre band.
  const topColour=(p,n)=>{
    let c=paintFor(n);
    const band=Math.exp(-((p[0]/.20)**2));
    return [mixC(c,sky,.30*band)];
  };
  // One patch across the full width, so the centre line has no seam.
  for(const [y0,y1] of [[nose,screenBase.y],[backBase.y,tail]])patch(out,(u,v)=>{
    const y=mix(y0,y1,u),s=section(y),x=mix(-s[1][0],s[1][0],v);
    return [x,y,mix(s[0][1],s[1][1],Math.abs(x)/s[1][0])];
  },step,(p,n)=>topColour(p,n));
  // The shoulder above the crease: a pale reflection along its top.
  facet(1,nose,tail,(p,n,u,v)=>{
    let c=paintFor(n);
    if(v>.72)c=mixC(c,mixC(sky,skyHigh,(v-.72)/.28),.42*(v-.72)/.28+.18);
    return [c];
  },(p)=>inArch(p[1],p[2]));
  // The flank: a dark horizon line right under the crease.
  facet(2,nose,tail,(p,n)=>{
    let c=paintFor(n);
    const below=crease(p[1])-p[2];
    if(below<.045)c=scaleC(c,.70+.30*smooth(.02,.045,below));
    return [c];
  },(p)=>inArch(p[1],p[2])||inIntake(p[1],p[2]));
  // Satin black skirt all round, and the floor.
  facet(3,nose,tail,(p,n)=>[scaleC(satin,.8+.2*Math.max(0,n[2])),0],(p)=>inArch(p[1],p[2]));
  for(const side of sides)patch(out,(u,v)=>{
    const y=mix(nose-.06,tail+.04,u),s=section(y);
    return [side*mix(s[4][0]-.02,0,v),y,sill];
  },step*2.4,(p)=>Math.abs(p[0])>.55&&arches.some(a=>Math.abs(p[1]-a)<.42)?null:[scaleC(satin,.55),0],{crisp:false});

  // ---- front: blade nose, black lamp band, bumper with intakes, splitter.
  const noseWidth=z=>{const s=section(nose);return z>=s[3][1]?mix(s[3][0],s[2][0],(z-s[3][1])/(s[2][1]-s[3][1])):mix(s[4][0],s[3][0],(z-sill)/(skirt-sill))};
  const faceY=z=>nose-.075*(section(nose)[2][1]-z)/(section(nose)[2][1]-sill);
  patch(out,(u,v)=>{
    const z=mix(sill,section(nose)[2][1],v),w=noseWidth(z);
    return [mix(-w,w,u),faceY(z),z];
  },step*.8,(p,n)=>{
    const [x,,z]=p,a=Math.abs(x);
    if(z>.452)return [paintFor(n)];
    if(z>.355)return [scaleC(satin,.75),0];
    if(z>skirt){
      if(a>.24&&a<.54&&z>.275&&z<.335)return [void_,0];
      return [paintFor(n)];
    }
    return [satin,0];
  });
  // Intake slots: a dark back wall a little behind the bumper.
  for(const side of sides)patch(out,(u,v)=>[side*mix(.24,.54,u),faceY(.30)-.03,mix(.275,.335,v)],.01,()=>[scaleC(void_,.6),0],{crisp:false});
  // The lamp units: 26 x 8 cm lenses in the band, light material inside a thin frame.
  for(const side of sides){
    patch(out,(u,v)=>[side*(sportsLamp[0]+mix(-.13,.13,u)),faceY(.405)+.006,mix(.365,.445,v)],.009,(p,n,u,v)=>{
      const frame=u<.05||u>.95||v<.12||v>.88;
      if(frame)return [rgb('2b2c2e'),0];
      const cell=Math.floor(u*4)%2;
      return [rgb(cell?'d9e0e8':'c6ced8'),2];
    },{crisp:false,thick:.002});
  }
  // Splitter: a thin black lip 4 cm ahead of the bumper, 10 cm above the road.
  const lipY=faceY(.115)+.04;
  patch(out,(u,v)=>[mix(-.84,.84,u),mix(faceY(.115)-.04,lipY,v),.115],.014,()=>[rgb('1a1b1d'),0]);
  patch(out,(u,v)=>[mix(-.84,.84,u),lipY,mix(.10,.13,v)],.009,()=>[rgb('2a2b2e'),0]);
  // Closed pop-up lamp lids: two panel lines on the bonnet.
  const bonnetZ=(x,y)=>{const s=section(y);return mix(s[0][1],s[1][1],Math.abs(x)/s[1][0])+.002};
  for(const side of sides){
    const x0=.30,x1=.75,y0=1.56,y1=1.74,pt=(x,y)=>[side*x,y,bonnetZ(x,y)];
    line(out,[pt(x0,y0),pt(x1,y0),pt(x1,y1),pt(x0,y1),pt(x0,y0)],.003,scaleC(rosso,.22),12);
  }

  // ---- rear: Kamm tail, smoked panel with the light bar, bumper, diffuser.
  const tailS=section(tail);
  const tailWidth=z=>{
    for(let k=0;k<4;k++){const [x0,z0]=tailS[k],[x1,z1]=tailS[k+1];if(z<=z0&&z>=z1)return k===0?tailS[1][0]:mix(x0,x1,(z0-z)/Math.max(1e-6,z0-z1))}
    return tailS[4][0];
  };
  patch(out,(u,v)=>{const z=mix(sill,tailS[0][1],v),w=tailWidth(z);return [mix(-w,w,u),tail,z]},step*.8,(p,n,u,v)=>{
    const [x,,z]=p,w=tailWidth(z),a=Math.abs(x);
    if(z>.745)return [scaleC(rosso,.62)];
    if(z>.60){
      if(z>.645&&z<.695&&a<w-.06)return [scaleC(rgb('c81a14'),.92+.12*Math.cos(a*9)),1];
      return [rgb('151618'),0];
    }
    if(z>.44)return [scaleC(rosso,.58)];
    return [satin,0];
  });
  // Diffuser fins and twin round exhausts.
  for(const fx of [-.62,-.32,.32,.62])for(const s of [-1,1])
    patch(out,(u,v)=>[fx+s*.004,mix(tail-.002,tail-.085,u),mix(sill,.33-.12*u,v)],.012,()=>[rgb('1c1d1f'),0],{crisp:false,thick:.002});
  for(const ex of [-.15,.15]){
    for(let i=0;i<40;i++){
      const a=TAU*i/40,c=Math.cos(a),s=Math.sin(a);
      for(let k=0;k<4;k++){
        const r=.045-.006*k,y=tail-.03+.01*k;
        out.disc([ex+r*c,y,.29+r*s],[-s,0,c],[0,1,0],.0075,.012,k===0?rgb('a5a7ab'):rgb('5d5f63'),0,.98,.002);
      }
    }
    patch(out,(u,v)=>{const r=.039*Math.sqrt(v),a=TAU*u;return [ex+r*Math.cos(a),tail-.005,.29+r*Math.sin(a)]},.008,()=>[rgb('060607'),0],{crisp:false});
  }

  // ---- the cabin.
  const sill3=(y)=>{const s=section(y);return [s[1][0],y,s[1][1]]};
  // Windscreen.
  patch(out,(u,v)=>{
    const y=mix(screenBase.y,roofFront.y,v),z=mix(screenBase.z,roofFront.z,v),w=mix(screenBase.x,roofFront.x,v);
    const x=mix(-w,w,u);
    return [x,y,z-.025*(x/w)**2];
  },step*.85,(p,n,u,v)=>{
    const w=mix(screenBase.x,roofFront.x,v),edge=Math.min(w-Math.abs(p[0]),v*.92,(1-v)*.92);
    if(edge<.022)return [rubber,0];
    return [scaleC(glassTint,1+.25*smooth(.55,1,v)+.10*Math.exp(-(((u-.35-.2*v)/.06)**2))),13];
  });
  // Roof, slightly crowned, peak at mid-wheelbase.
  patch(out,(u,v)=>{
    const y=mix(roofFront.y,roofRear.y,v),w=mix(roofFront.x,roofRear.x,v),x=mix(-w,w,u);
    return [x,y,mix(roofFront.z,roofRear.z,v)+.01*Math.sin(Math.PI*v)-.025*(x/w)**2];
  },step,(p,n)=>[mixC(paintFor(n),sky,.32*Math.exp(-((p[0]/.22)**2)))]);
  // Steep rear window between the buttresses.
  const backHalf=.47;
  patch(out,(u,v)=>{
    const y=mix(roofRear.y,backBase.y,v),z=mix(roofRear.z,backBase.z,v);
    return [mix(-backHalf,backHalf,u),y,z];
  },step*.85,(p,n,u,v)=>{
    const edge=Math.min(backHalf-Math.abs(p[0]),v*.33,(1-v)*.33);
    if(edge<.02)return [rubber,0];
    return [scaleC(glassTint,1+.25*smooth(0,.5,1-v)),13];
  });
  // Side windows from the beltline up to the roof edge, with the buttress
  // (body colour) behind them sweeping down to the engine deck.
  const yFront=h=>mix(screenBase.y-.01,roofFront.y,h),yRear=h=>mix(-.60,roofRear.y+.01,h);
  const yButt=h=>mix(-1.50,roofRear.y,h);
  const sideGlassPoint=(side,y,h)=>{const s=sill3(y);return [side*mix(s[0],roofRear.x+(roofFront.x-roofRear.x)*smooth(roofRear.y,roofFront.y,y),h),y,mix(s[2],1.05,h)]};
  for(const side of sides){
    patch(out,(u,v)=>sideGlassPoint(side,mix(yRear(v),yFront(v),u),v),step*.85,(p,n,u,v)=>{
      const yf=yFront(v),yr=yRear(v),edge=Math.min((yf-p[1])*.8,(p[1]-yr)*.8,v*.30,(1-v)*.30);
      if(edge<.02)return [rubber,0];
      return [scaleC(glassTint,1.05+.22*smooth(.5,1,v)),14];
    });
    // The buttress: outer face continuing the side glass plane.
    patch(out,(u,v)=>sideGlassPoint(side,mix(yButt(v),yRear(v),u),v),step,(p,n,u,v)=>{
      let c=paintFor(n);
      if(v>.80)c=mixC(c,sky,.25);
      return [c];
    });
    // Its inner face, down to the deck beside the rear window and engine cover.
    patch(out,(u,v)=>{
      const h=1-u,top=sideGlassPoint(side,yButt(h),h);
      const deckZ=section(top[1])[0][1];
      return [side*mix(Math.abs(top[0]),backHalf+.03,v),top[1],mix(top[2],deckZ+.002,v)];
    },step,(p,n)=>[scaleC(paintFor(n),.62)]);
  }
  // Engine cover louvres: seven crisp transverse slots, 3 cm wide.
  for(let k=0;k<7;k++){
    const y=-.76-.105*k,z=section(y)[0][1]+.003;
    for(const dy of [-.0075,.0075])line(out,[[-.44,y+dy,z],[.44,y+dy,z]],.0065,void_,0);
    line(out,[[-.44,y+.018,z+.001],[.44,y+.018,z+.001]],.004,mixC(rosso,skyHigh,.45),12);
  }

  // ---- side details: door shut lines, handle, intake recess, mirror, arches.
  for(const side of sides){
    const sp=(y,z)=>sidePoint(side,y,z,.003),dark=scaleC(rosso,.25);
    const doorFront=.78,doorBack=-.50,doorLow=.275;
    const top=y=>section(y)[1][1]-.01;
    const pts=[];
    for(let k=0;k<=8;k++){const z=mix(doorLow,top(doorFront),k/8);pts.push(sp(doorFront+.02*(k/8),z))}
    const onSide=sideNormalOf(side);
    line(out,pts,.003,dark,12,onSide);
    const back=[];
    for(let k=0;k<=8;k++){const z=mix(doorLow,top(doorBack),k/8);back.push(sp(doorBack,z))}
    line(out,back,.003,dark,12,onSide);
    const low=[];
    for(let k=0;k<=16;k++)low.push(sp(mix(doorBack,doorFront,k/16),doorLow));
    line(out,low,.003,dark,12,onSide);
    // Flush handle, a short dark recess under the crease.
    line(out,[sp(-.30,crease(-.30)-.05),sp(-.42,crease(-.42)-.05)],.008,rgb('101012'),0,onSide);
    // Intake recess: walls darkening towards a black back wall, two solid slats.
    const depth=.075,inner=(y,z,d)=>{const q=sidePoint(side,y,z,0),n=sideNormal(y,z);return [q[0]-side*n[0]*d,y,z]};
    const yAt=(z,t)=>mix(intake.back,intake.front-.25*(z-intake.low),t);
    patch(out,(u,v)=>{const z=mix(intake.low,intake.high,v);return inner(yAt(z,u),z,depth)},.012,()=>[void_,0],{crisp:false});
    for(const [z,flip] of [[intake.low,1],[intake.high,-1]])
      patch(out,(u,v)=>inner(yAt(z,u),z,v*depth),.010,(p,n,u,v)=>[scaleC(paintFor([0,0,flip>0?1:0]),.55*(1-v)+.08),0],{crisp:false});
    for(const t of [0,1])patch(out,(u,v)=>{const z=mix(intake.low,intake.high,u);return inner(yAt(z,t),z,v*depth)},.010,(p,n,u,v)=>[scaleC(rosso,.45*(1-v)+.06),0],{crisp:false});
    for(const z of [.435,.51])patch(out,(u,v)=>{const q=inner(yAt(z,u),z,mix(.012,depth,v));return q},.008,()=>[rgb('1d1e20'),0],{thick:.002});
    // Mirror: a solid housing on a short stalk from the door.
    const root=sp(.72,top(.72)+.005);
    line(out,[root,[side*(Math.abs(root[0])+.10),.72,root[2]+.035]],.012,satin,0);
    const centre=[side*(Math.abs(root[0])+.165),.715,root[2]+.05];
    for(let i=0;i<14;i++)for(let j=0;j<8;j++){
      const a=TAU*i/14,b=Math.PI*(j+.5)/8-Math.PI/2,c=Math.cos(b);
      const nrm=[Math.cos(a)*c,Math.sin(b),Math.sin(a)*c];
      const p=[centre[0]+.07*nrm[0],centre[1]+.03*nrm[1],centre[2]+.04*nrm[2]];
      const rear=nrm[1]<-.6;
      out.disc(p,[-nrm[2],0,nrm[0]],cross(nrm,[-nrm[2],0,nrm[0]]),.018,.016,rear?rgb('2c3338'):paintFor(nrm),rear?0:12);
    }
    // Wheel arches: a crisp lip and a black liner, so nothing shows through.
    for(const a of arches){
      const bottom=Math.asin((sill-wheelRadius)/archRadius);
      const n=Math.ceil((Math.PI-2*bottom)*archRadius/.011);
      for(let i=0;i<=n;i++){
        const th=bottom+(Math.PI-2*bottom)*i/n,y=a+archRadius*Math.cos(th),z=wheelRadius+archRadius*Math.sin(th);
        const {x}=sideAt(y,z),tangent=[0,-Math.sin(th),Math.cos(th)],radial=[0,Math.cos(th),Math.sin(th)];
        const paint=z>skirt?paintFor([0,0,.4]):satin;
        out.disc([side*(x+.002),y,z],tangent,[1,0,0],.016,.006,mixC(paint,sky,z>skirt?.12:0),z>skirt?12:0);
        out.disc([side*(x-.012),y-radial[1]*.004,z-radial[2]*.004],tangent,[1,0,0],.016,.012,scaleC(paint,.35),0);
      }
      patch(out,(u,v)=>{
        const th=mix(bottom,Math.PI-bottom,u),y=a+(archRadius+.02)*Math.cos(th),z=wheelRadius+(archRadius+.02)*Math.sin(th);
        const x=mix(sideAt(y,Math.max(z,sill)).x-.02,.42,v),s=section(y);
        // Never above the body surface at this x.
        const roofZ=(x<=s[1][0]?mix(s[0][1],s[1][1],x/s[1][0]):mix(s[1][1],s[2][1],(x-s[1][0])/(s[2][0]-s[1][0])))-.08;
        const clear=wheelRadius+Math.sqrt(Math.max(0,(wheelRadius+.025)**2-(y-a)**2));
        return [side*x,y,z>clear?Math.max(clear,Math.min(z,roofZ)):z];
      },.03,()=>[rgb('0d0d0e'),0],{crisp:false});
    }
  }
  return out;
}

// ---- the wheels ---------------------------------------------------------------------
// Low-profile tyre with a smooth sidewall, deep-dish rim with five broad spokes
// in front of a dark brake disc. Local frame: x outwards, (y,z)=r(cos a, sin a).
function buildSportsWheel(front,step){
  const out=makeCollector(),w=front?tyreHalf.front:tyreHalf.rear,R=wheelRadius;
  const silver=rgb('c9ccd0'),tyre=rgb('1b1b1d'),wall=rgb('222224');
  const at=(x,r,a)=>[x,r*Math.cos(a),r*Math.sin(a)];
  const radial=a=>[0,Math.cos(a),Math.sin(a)],around=a=>[0,-Math.sin(a),Math.cos(a)];
  // Tread with rounded shoulders.
  patch(out,(u,v)=>{const x=mix(-w,w,v),e=Math.max(0,Math.abs(x)-(w-.03))/.03;return at(x*(1-.0*e),R-.02*e*e,TAU*u)},step,()=>[tyre,0],{crisp:false});
  // Sidewalls, slightly bulged.
  for(const s of [1,-1])patch(out,(u,v)=>{const r=mix(rimRadius+.006,R-.02,v);return at(s*(w+.006*Math.sin(Math.PI*v)),r,TAU*u)},s>0?step:step*1.6,(p,n,u,v)=>[scaleC(wall,.85+.3*v),0],{crisp:false});
  // Rim lip, the dish falling inwards, five spokes, hub and brake disc.
  patch(out,(u,v)=>at(w-.004-.012*v,rimRadius-.004*v,TAU*u),step*.6,()=>[scaleC(silver,1.08),0],{crisp:false});
  patch(out,(u,v)=>at(w-.016-.034*v,mix(rimRadius-.006,.205,v),TAU*u),step*.8,(p,n,u,v)=>[scaleC(silver,.95-.25*v),0],{crisp:false});
  const spokeX=w-.05;
  for(let k=0;k<5;k++){
    const a0=TAU*k/5+.31;
    patch(out,(u,v)=>{const r=mix(.055,.208,u),half=mix(.30,.16,u);return at(spokeX+.008*(1-u),r,a0+mix(-half,half,v))},step*.6,(p,n,u,v)=>[scaleC(silver,.88+.18*Math.sin(Math.PI*v)),0],{crisp:true});
  }
  patch(out,(u,v)=>at(spokeX+.012,.058*Math.sqrt(v),TAU*u),step*.6,(p,n,u,v)=>[v<.35?silver:rgb('1e1f21'),0],{crisp:false});
  patch(out,(u,v)=>at(w-.12,mix(.07,.19,v),TAU*u),step,(p,n,u,v)=>[rgb(v>.15&&v<.9?'393a3d':'2a2b2d'),0],{crisp:false});
  // Inside of the barrel, dark.
  patch(out,(u,v)=>at(mix(w-.05,-w+.02,v),rimRadius-.012,TAU*u),step*1.8,()=>[rgb('202123'),0],{crisp:false});
  return {out,w};
}

// ---- pairing ---------------------------------------------------------------------------
// Pairs each of the n points A with one of the n points B. Both are given as
// flat xyz arrays in comparable coordinates. Recursive bisection: split both at
// the same count along the longer axis of A's box, by selection, not sorting.
function pairByBisection(A,B,n){
  const ia=new Int32Array(n),ib=new Int32Array(n),result=new Int32Array(n);
  for(let i=0;i<n;i++){ia[i]=i;ib[i]=i}
  const select=(idx,keys,lo,hi,k,axis)=>{
    // Hoare selection: afterwards idx[lo..k) <= idx[k] <= idx(k..hi).
    while(hi-lo>1){
      const pivot=keys[3*idx[(lo+hi)>>1]+axis];
      let i=lo,j=hi-1;
      while(i<=j){
        while(keys[3*idx[i]+axis]<pivot)i++;
        while(keys[3*idx[j]+axis]>pivot)j--;
        if(i<=j){const t=idx[i];idx[i]=idx[j];idx[j]=t;i++;j--}
      }
      if(k<=j)hi=j+1;else if(k>=i)lo=i;else return;
    }
  };
  const stack=[[0,n]];
  while(stack.length){
    const [lo,hi]=stack.pop(),count=hi-lo;
    if(count===1){result[ia[lo]]=ib[lo];continue}
    let best=0,extent=-1;
    for(let axis=0;axis<3;axis++){
      let min=Infinity,max=-Infinity;
      for(let i=lo;i<hi;i++){const v=A[3*ia[i]+axis];if(v<min)min=v;if(v>max)max=v}
      for(let i=lo;i<hi;i++){const v=B[3*ib[i]+axis];if(v<min)min=v;if(v>max)max=v}
      if(max-min>extent){extent=max-min;best=axis}
    }
    const mid=lo+(count>>1);
    select(ia,A,lo,hi,mid,best);select(ib,B,lo,hi,mid,best);
    stack.push([lo,mid],[mid,hi]);
  }
  return result;
}

// Builds `count` splats with `build(step)`, choosing the step so the shape
// uses most of them; the rest are hidden at `hideAt`.
const lastStep=new Map();
function fitted(build,count,step0,hideAt,key=build){
  let step=lastStep.get(key)??step0,shape=build(step);
  for(let k=0;k<6&&(shape.length>count||shape.length<.94*count);k++){
    step*=Math.sqrt(shape.length/(.97*count));
    shape=build(step);
  }
  lastStep.set(key,step);
  while(shape.length>count)shape.pop();
  const hidden=shape.length;
  for(let i=hidden;i<count;i++){
    const r=i*2654435761%1000/1000;
    shape.push({p:hideAt(r,i),axes:[[.003,0,0],[0,.003,0],[0,0,.003]],c:[0,0,0],material:0,opacity:0});
  }
  return {shape,step,visible:hidden};
}

// ---- small 3D helpers for records ------------------------------------------------------
function axesToSplat(a){
  const s=a.map(len);
  const e0=a[0].map(v=>v/(s[0]||1));
  let e1=a[1].map((v,i)=>v-dot(a[1],e0)*e0[i]);
  const l1=len(e1)||1;e1=e1.map(v=>v/l1);
  const e2=cross(e0,e1);
  const m00=e0[0],m10=e0[1],m20=e0[2],m01=e1[0],m11=e1[1],m21=e1[2],m02=e2[0],m12=e2[1],m22=e2[2];
  const trace=m00+m11+m22;
  let q;
  if(trace>0){const r=Math.sqrt(1+trace)*2;q=[.25*r,(m21-m12)/r,(m02-m20)/r,(m10-m01)/r]}
  else if(m00>m11&&m00>m22){const r=Math.sqrt(1+m00-m11-m22)*2;q=[(m21-m12)/r,.25*r,(m01+m10)/r,(m02+m20)/r]}
  else if(m11>m22){const r=Math.sqrt(1+m11-m00-m22)*2;q=[(m02-m20)/r,(m01+m10)/r,.25*r,(m12+m21)/r]}
  else{const r=Math.sqrt(1+m22-m00-m11)*2;q=[(m10-m01)/r,(m02+m20)/r,(m12+m21)/r,.25*r]}
  const n=Math.hypot(...q);
  return {axes:s.map(v=>Math.max(v,.0015)),rotation:q.map(v=>v/n)};
}

// ---- the targets ------------------------------------------------------------------------
// Builds the sports car record of every splat of `car` (a rally car), in the
// packed records (16 floats each) of splat-format.js.
export function makeSportsTargets(car){
  const count=car.count,out=new Float32Array(count*recordFloats);
  const rally=new Float32Array(count*recordFloats);
  for(let i=0;i<count;i++)packSplat(rally,i,car.data,i,1);
  const write=(i,s,type)=>{
    const {axes,rotation}=axesToSplat(s.axes);
    out.set([...s.p,s.opacity,...axes,type,...rotation,...s.c,s.material],i*recordFloats);
  };
  // Lamp beams and brake glow keep their own partners.
  const fixed=new Set();
  for(const part of car.parts){
    if(part.name==='beam'){
      const shift=[part.side*sportsLamp[0]-part.side*lampMount.x,sportsLamp[1]-lampMount.y,sportsLamp[2]-lampMount.z];
      for(let i=part.first;i<part.first+part.count;i++){
        const k=i*recordFloats;
        out.set(rally.subarray(k,k+recordFloats),k);
        for(let d=0;d<3;d++)out[k+d]+=shift[d];
        fixed.add(i);
      }
    }
    if(part.name==='brakeGlow')for(let i=part.first;i<part.first+part.count;i++){
      write(i,{p:[part.side*.45,tail-.03,.67],axes:[[.34,0,0],[0,.03,0],[0,0,.028]],c:rgb('ff2d14'),material:4,opacity:.58},rally[i*recordFloats+7]);
      fixed.add(i);
    }
  }
  // Body: all other body splats pair with the sports body by place.
  const ids=[];
  for(let i=0;i<car.body.count;i++)if(!fixed.has(i))ids.push(i);
  const body=fitted(buildSportsBody,ids.length,.0218,(r,i)=>[mix(-.4,.4,(i*.618)%1),mix(-1.3,1.3,r),mix(.3,.55,(i*.382)%1)]);
  // Comparable coordinates: the rally body stretched onto the sports car's box.
  const A=new Float32Array(ids.length*3),B=new Float32Array(ids.length*3);
  const box=(get,n)=>{const lo=[1/0,1/0,1/0],hi=[-1/0,-1/0,-1/0];for(let i=0;i<n;i++){const p=get(i);for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k])}}return {lo,hi}};
  const ra=box(i=>[rally[ids[i]*16],rally[ids[i]*16+1],rally[ids[i]*16+2]],ids.length);
  const sb=box(i=>body.shape[i].p,body.visible);
  ids.forEach((id,i)=>{for(let k=0;k<3;k++)A[3*i+k]=mix(sb.lo[k],sb.hi[k],(rally[id*16+k]-ra.lo[k])/(ra.hi[k]-ra.lo[k]))});
  body.shape.forEach((s,i)=>{for(let k=0;k<3;k++)B[3*i+k]=s.p[k]});
  const pairs=pairByBisection(A,B,ids.length);
  ids.forEach((id,i)=>write(id,body.shape[pairs[i]],rally[id*16+7]));
  // Wheels: built once per axle, paired in the wheel's own frame.
  car.wheels.forEach((wheel,wi)=>{
    const front=wheelLayout[wi].pivot[1]>0,side=Math.sign(wheelLayout[wi].pivot[0]);
    const from=wheelLayout[wi].pivot,to=sportsWheelLayout[wi].pivot;
    let half=0;
    const built=fitted(step=>{const b=buildSportsWheel(front,step);half=b.w;return b.out},wheel.count,front?.02425:.02522,()=>[0,0,0],front?"front":"rear");
    const n=wheel.count,Aw=new Float32Array(n*3),Bw=new Float32Array(n*3);
    for(let i=0;i<n;i++){
      const k=(wheel.first+i)*16;
      Aw[3*i]=side*(rally[k]-from[0])*half/.157;Aw[3*i+1]=rally[k+1]-from[1];Aw[3*i+2]=rally[k+2]-from[2];
      const p=built.shape[i].p;Bw[3*i]=p[0];Bw[3*i+1]=p[1];Bw[3*i+2]=p[2];
    }
    const wp=pairByBisection(Aw,Bw,n);
    for(let i=0;i<n;i++){
      const s=built.shape[wp[i]];
      // Into body space around the sports hub, mirrored for the left wheels.
      const p=[to[0]+side*s.p[0],to[1]+s.p[1],to[2]+s.p[2]];
      write(wheel.first+i,{...s,p,axes:s.axes.map(a=>[side*a[0],a[1],a[2]])},rally[(wheel.first+i)*16+7]);
    }
  });
  return out;
}

// The rally car with its sports car targets attached (car.morph).
export function makePlayerCar(){
  const car=makeRallyCar();
  car.morph=makeSportsTargets(car);
  return car;
}

// Wheel hubs for a morph state t (0 rally, 1 sports), written into `out`.
export function morphPivots(t,out=wheelLayout.map(()=>[0,0,0])){
  for(let i=0;i<4;i++)for(let k=0;k<3;k++)out[i][k]=mix(wheelLayout[i].pivot[k],sportsWheelLayout[i].pivot[k],t);
  return out;
}

// The driving model for a morph state t: wheel positions, wheelbase, a lower
// centre of mass and the footprint for collisions.
const sportsSpec=specAt(1);
function specAt(t){
  return {...defaultCar,
    wheels:defaultCar.wheels.map((w,i)=>({...w,x:mix(w.x,sportsWheelLayout[i].pivot[0],t),y:mix(w.y,sportsWheelLayout[i].pivot[1],t)})),
    wheelbase:mix(wheelbase,sportsWheelbase,t),cgHeight:mix(defaultCar.cgHeight,.40,t),
    footprint:[mix(1.17,1.22,t),mix(.81,.86,t)]};
}
export function morphSpec(t){
  return t<=0?defaultCar:t>=1?sportsSpec:specAt(t);
}

// The car shader's blend. The rally record is already in p, s, q, surface.
// Each splat starts after a short delay (front first, with some grain), so
// the change runs over the car as a wave; splats that travel far arc upwards.
// Wheels follow their hubs exactly and do not arc.
export const carMorphShader=`
uniform float carMorph;
uniform int morphOffset,morphCount;
void morphCar(int index,inout vec4 p,inout vec4 s,inout vec4 q,inout vec4 surface){
  int k=morphOffset+index*4;
  ivec3 uv=ivec3(k%2048,(k/2048)%cloudRows,k/2048/cloudRows);
  vec4 p2=texelFetch(cloud,uv,0),s2=texelFetch(cloud,uv+ivec3(1,0,0),0);
  vec4 q2=texelFetch(cloud,uv+ivec3(2,0,0),0),c2=texelFetch(cloud,uv+ivec3(3,0,0),0);
  float t=carMorph,arc=0.;
  vec3 travel=p2.xyz-p.xyz;
  if(s.w<5.){
    uint h=uint(index)*2654435761u;h^=h>>15;h*=2246822519u;h^=h>>13;
    float grain=float(h&1023u)/1023.;
    float delay=.42*clamp(.5-.22*p.y,0.,1.)+.28*grain;
    t=smoothstep(0.,1.,clamp(carMorph*1.7-delay,0.,1.));
    arc=.16*length(travel)*sin(3.14159265*t);
  }
  p.xyz+=travel*t;p.z+=arc;
  p.w=mix(p.w,p2.w,t);
  s.xyz=mix(s.xyz,s2.xyz,t);
  q=normalize(mix(q,dot(q,q2)<0.?-q2:q2,t));
  surface.rgb=mix(surface.rgb,c2.rgb,t);
  if(t>=.5)surface.a=c2.a;
}
`;
