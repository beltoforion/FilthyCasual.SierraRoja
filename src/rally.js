import {Cloud, TAU, rgb, shade, random, interpolate} from './cloud.js';
import {wheelLayout} from './wheels.js';
import {addHeadlight,addRoofLights,insideLampOpening,lampMount,drivingLight} from './headlights.js';

function appendWheel(cloud,wheel){
  const [cx,cy,cz]=wheel.pivot,side=Math.sign(cx);
  const rubber=rgb('242424'),tread=rgb('363534'),alloy=rgb('cbc7bc');
  const brake=rgb('292a28'),well=rgb('171a19'),lip=rgb('ece6cf');
  const timingMark=rgb('e4b85e'),darkSpoke=rgb('62605a');
  const at=(x,r,a)=>[cx+side*x,cy+r*Math.cos(a),cz+r*Math.sin(a)];
  const surface=(x,r,a,sx,sy,sz,c)=>cloud.add(...at(x,r,a),sx,sy,sz,c);
  const profile=[[-.115,.245],[-.117,.277],[-.106,.310],[-.085,.335],
    [-.055,.349],[-.021,.352],[.015,.352],[.052,.349],[.084,.335],
    [.106,.310],[.117,.277],[.116,.245]];
  for(let j=0;j<68;j++){
    const a=TAU*j/68;
    // A tyre paint mark wraps onto the outside shoulder, visible from behind.
    for(const [x,r] of profile){
      surface(x,r,a,.023,.024,.024,rubber);
    }
    for(const sign of [-1,1]){
      for(let ring=0;ring<=10;ring++){
        const r=.024*ring;
        const spoke=Math.cos(5*a-.66*r/.24)>(r>.11?.69:.36);
        const rim=r>.219,hub=r<.070;
        const face=rim||spoke||hub;
        const metal=hub?darkSpoke:rim?lip:(a>2.42&&a<2.88?darkSpoke:alloy);
        surface(sign*(hub?.123:face?.128:.068),r,a,.010,.017,.017,face?metal:brake);
      }
    }
    if(j%2===0)for(const edge of [-1,1]){
      cloud.stroke(at(edge*.009,.350,a+.025),at(edge*.080,.341,a-.040),.009,tread);
    }
  }
  for(let j=0;j<5;j++){
    const a=TAU*j/5;
    cloud.stroke(at(.135,.076,a+.02),at(.130,.214,a+.12),.016,j===2?darkSpoke:lip);
  }
  for(let j=0;j<54;j++){
    const a=TAU*j/54;
    surface(.136,.076,a,.008,.009,.009,darkSpoke);
    surface(.148,.036,a,.005,.006,.006,lip);
  }
  surface(.143,0,0,.009,.030,.030,darkSpoke);
  for(let j=0;j<5;j++){
    const a=j*TAU/5+.28;
    surface(.147,.055,a,.009,.017,.016,well);
    surface(.157,.055,a,.006,.010,.010,alloy);
  }
  // Two narrow workshop chalk strokes cross the rubber shoulder.
  for(const a of [2.52,2.60])for(let i=0;i<8;i++){
    const r=.281+i*.008,x=.135-.097*((r-.281)/.056)**1.85;
    surface(x,r+.005,a+.015*i,.010,.008,.008,timingMark);
  }
  // The valve and balancing weight also make a slow rotation legible.
  surface(.144,.212,2.63,.012,.020,.020,well);
  surface(.142,.226,3.98,.009,.023,.012,lip);
}

// Body sections (station y, half width, height) and the cabin over them.
export const rallyProfile={
  body:[[-2.08,.72,.69],[-1.95,.93,.84],[-1.56,1,.91],[-1.02,1.015,.95],
    [-.48,.96,1],[.52,.94,1],[1.23,.99,.94],[1.82,.91,.86],[2.06,.72,.72]],
  roof:[[-1.43,.67,.91],[-1.34,.73,.975],[-.66,.649,1.46],[-.43,.626,1.51],
    [.27,.616,1.5],[.4,.63,1.46],[.92,.74,1.025],[.97,.735,.985]]};

export function makeRallyCar() {
  const car = new Cloud(68000), rand = random(7);
  // Named runs of splats, so a second shape can give each part its own target.
  const parts=[],mark=(name,side=0)=>parts.push({name,side,first:car.count});
  const orange=rgb('de5218'), white=rgb('efe7d9'), black=rgb('201e21');
  const glass=rgb('36464b'), metal=rgb('c1b6a1');
  function dot(x,y,z,sx,sy,sz,color,light=1,material=color===orange||color===white?12:0) {
    car.add(x,y,z,sx,sy,sz,shade(color,light*rand(.986,1.014)),0,.98,8,0,0,material);
  }
  function line(a,b,r,color) {
    const d=b.map((v,i)=>v-a[i]), n=Math.max(1,Math.ceil(Math.hypot(...d)/(1.25*r)));
    for(let i=0;i<=n;i++)dot(a[0]+d[0]*i/n,a[1]+d[1]*i/n,a[2]+d[2]*i/n,r,r,r,color);
  }
  const {body,roof}=rallyProfile;
  const doorRear=z=>-.565-.145*(z-.53);
  const seam=rgb('7a422d');
  function flank(y,z){
    const w=interpolate(body,y,1),h=interpolate(body,y,2);
    const v=Math.min(1,Math.abs(2*(z-.36)/(h-.36)-1));
    return w*(1-v**4.12)**(1/4.12);
  }
  const stripe=x=>Math.abs(x)<.245||(Math.abs(x)>.283&&Math.abs(x)<.31);
  // Cross-sections are placement functions. Samples have no edges or connectivity.
  mark('shell');
  for(let i=0;i<126;i++){
    const y=-2.08+4.14*i/125, w=interpolate(body,y,1),h=interpolate(body,y,2);
    for(let j=0;j<104;j++){
      const a=TAU*j/104,u=Math.cos(a),v=Math.sin(a);
      // Sample by polar angle so the vertical flanks stay covered between rows.
      const radius=(Math.abs(u)**4.12+Math.abs(v)**4.12)**(-1/4.12);
      const x=w*u*radius;
      const z=.36+(h-.36)*(.5+.5*v*radius);
      if(insideLampOpening(x,y,z))continue;
      if((y<-.74||y>.67)&&v>.45&&Math.abs(x)<.51)continue;
      if(Math.abs(x)>.73&&[-1.29,1.31].some(wy=>(y-wy)**2+(z-.364)**2<.439**2))continue;
      if(v<.90&&Math.abs(x)>.68&&y>-.74&&y<.83&&z>.485&&z<.946)continue;
      const paint=stripe(x)&&(y<-.74||y>.67)&&v>.05?white:orange;
      dot(x,y,z,.040,.034,.027,z<.44?black:paint,.86+.13*Math.max(0,v)-.08*x/w);
    }
    for(let j=0;j<71;j++){
      const x=w*.975*(j/35-1);
      const z=.36+(h-.36)*(.5+.5*(1-Math.abs(x/w)**(2/.48))**(.49/2));
      if(insideLampOpening(x,y,z+.013)||((y<-.74||y>.67)&&Math.abs(x)<.50))continue;
      dot(x,y,z+.013,.030,.032,.017,stripe(x)&&(y<-.74||y>.67)?white:orange,.98-.08*x/w);
    }
  }
  // Sample the livery in longitudinal strips. The boundaries share the same
  // curved panel and stay parallel even where the bonnet flares near its nose.
  const stripeBands=[[-.525,-.314,orange],[-.314,-.290,white],[-.290,-.247,orange],
    [-.247,.247,white],[.247,.290,orange],[.290,.314,white],[.314,.525,orange]];
  mark('livery');
  for(const [back,front] of [[-2.081,-.72],[.64,2.060]]){
    const rows=Math.ceil((front-back)/.025);
    for(let i=0;i<=rows;i++){
      const y=back+(front-back)*i/rows,w=interpolate(body,y,1),h=interpolate(body,y,2);
      for(const [left,right,col] of stripeBands){
        const cols=Math.ceil((right-left)/.016);
        for(let j=0;j<cols;j++){
          const x=left+(right-left)*(j+.5)/cols;
          if(Math.abs(x)<.305&&y> -1.812&&y< -1.523)continue;
          const z=.36+(h-.36)*(.5+.5*(1-Math.abs(x/w)**4.12)**(1/4.12))+.013;
          dot(x,y,z,(right-left)/cols*.68,.020,.011,col,.98-.08*x/w);
        }
      }
    }
  }
  mark('ends');
  for(const [y,w,h] of [[-2.081,.72,.69],[2.061,.72,.72]]){
    for(let j=0;j<66;j++)for(let k=0;k<16;k++){
      const x=w*.98*(2*j/65-1);
      const z=.36+(h-.36)*(.5+.48*(2*k/15-1)*(1-Math.abs(x/w)**(2/.48))**(.49/2));
      if(insideLampOpening(x,y,z))continue;
      if(y>0&&Math.abs(x)<.497&&z>.498&&z<.608)continue;
      dot(x,y,z,.017,.014,.017,orange,.88);
    }
  }
  // The pressed nose folds back into the intake. The radiator and its
  // protective bars sit behind the curved painted opening as on the real panel.
  mark('nose');
  for(let i=0;i<79;i++)for(let j=0;j<15;j++){
    const x=(i/78-.5)*.995,z=.492+j*.0084;
    const end=Math.abs(x)/.499,mid=.553;
    const rim=Math.max(end,Math.abs(z-mid)/.060);
    if(rim>.96){dot(x,2.064,z,.010,.008,.007,orange,.89);continue}
    dot(x,2.014,z,.010,.012,.007,rgb('3a3933'),.78);
    if(j===4||j===8||j===11)dot(x,2.039,z,.011,.009,.005,rgb('68655d'),.93);
    if(i%12===3)dot(x,2.027,z,.004,.009,.007,black,.79);
  }
  mark('cabin');
  for(let i=0;i<83;i++){
    const y=-1.43+2.4*i/82,w=interpolate(roof,y,1),h=interpolate(roof,y,2);
    const rear=y>-1.34&&y<-.66, front=y>.41&&y<.91;
    for(let j=0;j<49;j++){
      const u=j/24-1,border=Math.abs(u);
      let c=white;
      if(rear||front){
        if(border<.932){
          const shine=front?1.06+.21*u+.14*Math.sin(y*13+u*1.5):.88+.24*u+.12*Math.cos(u*3+y*10);
          c=shade(glass,shine*(rear&&Math.floor((y+1.34)*100)%12<2?1.23:1));
        }else if(border<.98)c=black;
      }
      dot(u*w,y,h+.036*(1-u*u),.026,.025,.021,c,1,(rear||front)&&border<.932?13:c===white?12:0);
    }
    for(const side of [-1,1]){
      const n=Math.max(1,Math.round((h-.94)/.03));
      for(let j=0;j<=n;j++){
        const t=j/n;
        const sillZ=.94*(1-t)+h*t,pillar=Math.abs(y-doorRear(sillZ))<.022;
        let c=t<.16?orange:white;
        if(t>.12&&t<.92&&y>-.99&&y<.8){
          c=pillar||t<.19||t>.86?black:
            shade(glass,.72+.3*t+.12*Math.sin(3*y)+.12*Number(side<0));
        }
        const pane=t>.19&&t<.86&&y>-.99&&y<.8&&!pillar;
        dot(side*(w*t+.825*(1-t)),y,sillZ,.025,.025,.025,c,1,pane?14:c===orange||c===white?12:0);
      }
      if(y<-1.08||y>.79){
        // A continuous painted lower turn-under joins the sail to the wing.
        for(let j=0;j<4;j++)dot(side*(.814+.004*j),y,.951+j*.006,.011,.021,.009,white,.90);
      }
    }
  }
  // Rear lighting, rally plate, slatted engine cover and raised lip.
  mark('tailPanel');
  for(let j=0;j<107;j++)for(let k=0;k<17;k++){
    const x=.802*(j/53-1),z=.485+.228*k/16,a=Math.abs(x);
    let c=black;
    if(a>.428&&a<.756&&z>.556&&z<.689)c=shade(a<.673?rgb('c92c20'):rgb('ed873b'),
      (Math.floor((a-.428)*95)%3===0?.82:1)*(z>.65?1.38:.96));
    if(a<.205&&z>.515&&z<.630)c=rgb('e1d9c6');
    dot(x,-2.116+.018*(a/.802)**4,z,.017,.009,.017,c,1,a>.428&&a<.673&&z>.556&&z<.689?1:0);
  }
  const letters=['111100111001111','110101110101101','111101101101111','111001010010010'];
  mark('plate');
  letters.forEach((g,n)=>[...g].forEach((bit,j)=>{
    if(bit==='1')dot(-.123+n*.071+j%3*.015,-2.133,.599-Math.floor(j/3)*.014,.009,.005,.009,black);
  }));
  // The intake is pressed into the engine lid. Each vane terminates under a
  // rounded perimeter bead rather than projecting over the livery.
  mark('lid');
  for(let j=0;j<34;j++)for(let i=0;i<64;i++){
    const x=(i/63-.5)*.636,y=-1.829+j*.0098,z=interpolate(body,y,2);
    const outer=Math.abs(x)>.300||j<3||j>30;
    dot(x,y,z+(outer?.023:-.003),.008,.008,.009,outer?rgb('775849'):rgb('353733'));
    if(!outer&&j%5===3&&Math.abs(x)<.294){
      dot(x,y+.001,z+.012,.009,.0055,.006,rgb('68665e'));
      dot(x,y+.006,z+.016,.008,.004,.004,rgb('938b78'));
    }
  }
  mark('spoiler');
  for(let j=0;j<8;j++)for(let k=0;k<80;k++){
    const y=-1.995+.125*j/7,x=.89*(2*k/79-1);
    dot(x,y,.867+(-1.87-y)*.34-.022*(Math.abs(x)/.89)**5,.023,.016,.018,stripe(x)?white:orange);
  }
  mark('valance');
  // Close the inclined valance between the lower edge of the spoiler and the
  // rear lamp panel. Its steep slope needs its own samples across the seam.
  for(let j=0;j<=31;j++){
    const t=j/31,y=-2.119+.123*t,z=.703+.184*t;
    const w=.784+.087*t;
    for(let i=0;i<148;i++){
      const x=w*(2*(i+.5)/148-1);
      dot(x,y+.010*(x/w)**4,z-.020*(x/w)**6,.010,.008,.010,stripe(x)?white:orange,.91);
    }
  }
  mark('bumpers');
  line([-.88,-2,.904],[.88,-2,.904],.014,rgb('44322a'));
  for(const y of [-2.129,2.073]){
    line([-.80,y,.445],[.80,y,.445],.056,black);
    line([-.79,y*1.008,.465],[.79,y*1.008,.465],.018,metal);
  }
  for(const s of [-1,1]){
    mark('arches',s);
    for(const y of [-1.29,1.31]){
      for(let j=0;j<60;j++){
        const a=.12+(Math.PI-.24)*j/59,c=Math.cos(a),q=Math.sin(a);
        for(let l=0;l<4;l++){
          const r=.417+.011*l,yy=y+r*c,zz=.364+r*q;
          dot(s*(flank(yy,Math.max(.39,zz))+.012*(1-l/4)),yy,zz,.023,.018,.018,l===0?rgb('905035'):orange,.91+.08*q);
        }
        dot(s*.786,y+.392*c,.364+.392*q,.081,.026,.026,rgb('35332e'));
      }
    }
    // Both number and shut line are paint on the same curved exterior skin.
    mark('door',s);
    // Resampling this panel avoids coplanar decals appearing as broken strips.
    for(let i=0;i<=106;i++)for(let j=0;j<=40;j++){
      const y=-.757+i*.0151,z=.480+j*.0118,x=flank(y,z);
      const h=s*(y-.11),v=z-.714,round=h*h+v*v<.176**2;
      const seven=(Math.abs(v-.080)<.016&&Math.abs(h)<.081)||(Math.abs(h-v*.50-.014)<.018&&Math.abs(v)<.093);
      const frontEdge=.70+.10*Math.max(0,(z-.53)/.37);
      const shut=(z>.521&&(Math.abs(y-doorRear(z))<.0085||Math.abs(y-frontEdge)<.0075))||
        (Math.abs(z-.525)<.006&&y>doorRear(z)&&y<frontEdge);
      const c=round?(seven?black:white):shut?seam:orange;
      dot(s*x,y,z,.011,.012,.010,c,round?1:(.87-.065*s+.09*(z-.48)),round&&!seven?12:c===orange?12:0);
    }
    // Continue the same rear edge over the shoulder and up the inclined post.
    mark('shut',s);
    for(let i=0;i<=33;i++){
      const z=.94+i*.015,y=doorRear(z),w=interpolate(roof,y,1),h=interpolate(roof,y,2),t=(z-.94)/(h-.94);
      if(t>1)break;
      dot(s*((1-t)*.825+t*w+.019),y,z,.014,.019,.017,t<.13?seam:black);
    }
    mark('sill',s);
    for(let j=0;j<=91;j++){
      const y=-.85+1.70*j/91,x=flank(y,.49);
      dot(s*(x+.004),y,.49,.010,.018,.010,white,.88);
      dot(s*(x-.013),y,.470,.019,.018,.012,rgb('724734'));
    }
    mark('mirror',s);
    line([s*.967,-.36,.903],[s*.967,-.18,.903],.021,metal);
    line([s*.81,.48,1.055],[s*1.015,.48,1.065],.028,metal);
    dot(s*1.012,.495,1.09,.07,.095,.052,orange);
    mark('headlamp',s);
    addHeadlight(car,s,orange);
  }
  for(const side of [-1,1]){
    mark('brakeGlow',side);
    car.add(side*.55,-2.14,.623,.14,.037,.056,rgb('ff2d14'),0,.58,8,0,0,4);
    mark('beam',side);
    // Overlapping volumes widen along the optical axis. The forward falloff
    // remains continuous even when viewed across the beam in the orbit camera.
    for(let i=0;i<32;i++){
      const d=.12+i*.64;
      car.add(side*(lampMount.x+d*.012),lampMount.y+d,lampMount.z-.030*d,.105+.103*d,.63,.079+.031*d,
        drivingLight.color,0,.070*Math.exp(-d/13),8,0,0,3);
    }
    car.add(side*lampMount.x,lampMount.y+.021,lampMount.z,.119,.024,.116,drivingLight.color,0,.25,8,0,0,3);
  }
  mark('roofLamps');
  addRoofLights(car);
  mark('seats');
  for(const x of [-.38,.38]){
    const upholstery=rgb('383a37');
    car.add(x,-.09,.998,.19,.09,.15,upholstery);
    for(const offset of [-.065,.065])car.stroke([x+offset,-.127,1.127],[x+offset,-.127,1.257],.010,metal);
    car.add(x,-.139,1.291,.119,.060,.062,upholstery);
  }
  mark('floor');
  car.add(0,0,.32,.54,1.15,.095,black);
  mark('exhaust');
  // Weld the silencer under the engine deck and turn two short, hollow tips
  // out below the bumper. The outlet stays dark even in the isolated viewer.
  car.stroke([-.49,-1.69,.359],[-.49,-1.95,.365],.072,rgb('4c4941'));
  for(const x of [-.552,-.448]){
    car.stroke([-.486,-1.89,.365],[x,-2.065,.375],.034,rgb('615c51'));
    for(let i=0;i<30;i++){
      const a=i*TAU/30;
      car.stroke([x+.031*Math.cos(a),-2.048,.376+.025*Math.sin(a)],
        [x+.031*Math.cos(a),-2.140,.383+.025*Math.sin(a)],.006,rgb('887f70'));
    }
    dot(x,-2.130,.383,.024,.007,.018,rgb('262722'));
  }
  car.body={name:'body',first:0,count:car.count};
  car.parts=parts.map((p,i)=>({...p,count:(parts[i+1]?.first??car.count)-p.first}));
  car.wheels=wheelLayout.map(wheel=>{
    const first=car.count;
    appendWheel(car,wheel);
    return {...wheel,first,count:car.count-first};
  });
  return car;
}
