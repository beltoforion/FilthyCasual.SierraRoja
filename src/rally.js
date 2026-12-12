import {Cloud, TAU, rgb, shade, random, interpolate, clamp} from './cloud.js';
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

export const rallyOrange=rgb('ed6119');
export const rallyRoundel={y:.11,z:.714,radius:.211};

export function makeRallyCar() {
  const car = new Cloud(75655), rand = random(7);
  // Named runs of splats, so a second shape can give each part its own target.
  const parts=[],mark=(name,side=0)=>parts.push({name,side,first:car.count});
  const orange=rallyOrange,white=rgb('f6ecd7'),black=rgb('18191e'),navy=rgb('17243a');
  const amber=rgb('ffac36'),rubber=rgb('25242a'),grille=rgb('303642');
  const glass=rgb('283844'),metal=rgb('ccc6b7');
  function dot(x,y,z,sx,sy,sz,color,light=1,material=color===orange||color===white?12:0,grade=0) {
    car.add(x,y,z,sx,sy,sz,shade(color,light*rand(.986,1.014)),0,.98,8,0,grade,material);
  }
  const tint=(a,b,t)=>a.map((c,i)=>c+(b[i]-c)*clamp(t,0,1));
  const {body,roof}=rallyProfile;
  const doorRear=z=>-.565-.145*(z-.53),doorFront=z=>.70+.10*Math.max(0,(z-.53)/.37);
  const roofSlope=y=>(interpolate(roof,y+.01,2)-interpolate(roof,y-.01,2))/.02;
  const seam=rgb('823719');
  function flank(y,z){
    const w=interpolate(body,y,1),h=interpolate(body,y,2);
    const v=Math.min(1,Math.abs(2*(z-.36)/(h-.36)-1));
    return w*(1-v**4.12)**(1/4.12);
  }
  const stripe=x=>Math.abs(x)<.247?white:Math.abs(Math.abs(x)-.302)<.012?navy:orange;
  const sideBand=z=>z>.533&&z<.675?(z<.552||z>.655?white:navy):null;
  // The backing of the two bumpers and lamp/grille panels is dark too.
  function backing(x,y,z){
    const a=Math.abs(x);
    if((y<-1.992||y>1.977)&&z<.48&&a<.83)return navy;
    if(y< -2.044&&z<.702&&a<.752)return navy;
    if(y>2.022&&z<.661&&a<.533)return black;
  }
  // Curve the corners of the nose back around the tilted lamp bezels,
  // bringing the sheet metal underneath their inboard edges.
  const noseY=(x,y,z)=>y-.078*clamp((Math.abs(x)-.378)/.177,0,1)*
    clamp((z-.557)/.146,0,1)*clamp((y-1.915)/.145,0,1);
  // Raise the last part of the bonnet and engine cover to meet the
  // crowned glass. The full livery follows the sheet metal to the seal.
  const frontSeal=.896,rearSeal=-1.323;
  function scuttle(x,y){
    const t=y>0?(y-frontSeal)/.202:(rearSeal-y)/.167;
    if(t<=-.5||t>=1)return 0;
    const rise=(y>0?.100:.083)-.033*(x/.74)**2;
    return rise*(1-clamp(t,0,1))**2*clamp(2+4*t,0,1)*clamp((.78-Math.abs(x))/.25,0,1);
  }
  // Tuck the shoulder beneath the side window seal.
  const shoulderZ=(x,y,z)=>z-.043*clamp((Math.abs(x)-.57)/.199,0,1)*
    clamp((z-.935)/.054,0,1)*clamp((1.21-Math.abs(y))/.24,0,1);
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
      const paint=(y<-.74||y>.67)&&v>.05?stripe(x):orange;
      const belt=Math.abs(y)<1&&Math.abs(x)>.75&&sideBand(z);
      dot(x,noseY(x,y,z),shoulderZ(x,y,z)+(v>.72?scuttle(x,y):0),.041,.039,.030,backing(x,y,z)||belt||(z<.400?rubber:paint),.92+.10*Math.max(0,v)-.04*x/w);
    }
    for(let j=0;j<71;j++){
      // Stop under the cabin rail. Over the door the outer samples
      // belong to the separately painted panel with the start number.
      const reach=.975-.154*clamp((.67-Math.abs(y))/.15,0,1);
      const x=w*reach*(j/35-1);
      const z=.36+(h-.36)*(.5+.5*(1-Math.abs(x/w)**(2/.48))**(.49/2));
      if(insideLampOpening(x,y,z+.013)||((y<-.74||y>.67)&&Math.abs(x)<.50))continue;
      dot(x,noseY(x,y,z),shoulderZ(x,y,z+.013)+scuttle(x,y),.032,.035,.021,(y<-.74||y>.67)?stripe(x):orange,.98-.08*x/w);
    }
  }
  // Sample the livery in longitudinal strips. The boundaries share the same
  // curved panel and stay parallel even where the bonnet flares near its nose.
  const stripeBands=[[-.525,-.314,orange],[-.314,-.290,navy],[-.290,-.247,orange],
    [-.247,.247,white],[.247,.290,orange],[.290,.314,navy],[.314,.525,orange]];
  mark('livery');
  for(const [back,front] of [[-2.081,-.72],[.64,2.060]]){
    const rows=Math.ceil((front-back)/.025);
    for(let i=0;i<=rows;i++){
      const y=back+(front-back)*i/rows,w=interpolate(body,y,1),h=interpolate(body,y,2);
      const grade=(interpolate(body,y+.01,2)-interpolate(body,y-.01,2))/.02;
      for(const [left,right,col] of stripeBands){
        const cols=Math.ceil((right-left)/.016);
        for(let j=0;j<cols;j++){
          const x=left+(right-left)*(j+.5)/cols;
          if(Math.abs(x)<.305&&y> -1.812&&y< -1.523)continue;
          const z=.36+(h-.36)*(.5+.5*(1-Math.abs(x/w)**4.12)**(1/4.12))+.013;
          const slope=grade+(scuttle(x,y+.005)-scuttle(x,y-.005))/.010;
          dot(x,noseY(x,y,z),z+scuttle(x,y),(right-left)/cols,.032,.017,col,
            1-.045*x/w,col===navy?0:12,slope);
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
      dot(x,noseY(x,y,z),z,.022,.017,.025,backing(x,y,z)||orange,.95);
    }
  }
  // Recessed grille in a dark surround with amber lenses at the ends.
  mark('nose');
  for(let i=0;i<116;i++)for(let j=0;j<13;j++){
    const x=(i/115-.5)*1.114,z=.507+j*.0135,a=Math.abs(x);
    const rim=j===0||j===12||i===0||i===115;
    const lens=a>.397&&a<.532&&j>2&&j<9;
    const bar=a<.368&&j%3===0,fin=a<.368&&i%9===3;
    const c=rim?navy:lens?amber:bar?grille:fin?rubber:black;
    dot(x,2.098-(bar||rim||lens?0:.013)-.040*(a/.56)**6,z,.012,.014,.014,
      c,lens&&j>6?1.27:1);
  }
  mark('cabin');
  for(let i=0;i<83;i++){
    const y=-1.43+2.4*i/82,w=interpolate(roof,y,1),h=interpolate(roof,y,2);
    const slope=roofSlope(y);
    const rear=y>-1.34&&y<-.66, front=y>.41&&y<.91;
    for(let j=0;j<49;j++){
      // Two interleaved rows make a narrow continuous seal at the foot
      // of each screen.
      if(i<2||i>80){
        const edge=i<2?rearSeal:frontSeal,f=(2*j+i%2)/48.5-1;
        const x=.934*interpolate(roof,edge,1)*f;
        const z=interpolate(roof,edge,2)+.036*(1-.934**2*f*f);
        dot(x,edge,z+.005,.019,.014,.015,black);
        continue;
      }
      const u=j/24-1,border=Math.abs(u);
      if(y<-1.34||y>.91){
        // The narrow return is hidden under the striped outer skin.
        dot(u*w,y,h-.018,.033,.031,.016,stripe(u*w));
        continue;
      }
      let c=rear||front?orange:white;
      if(rear||front){
        if(border<.925){
          const shine=front?1.13+.16*u+.09*Math.sin(y*9+u*1.5):1+.18*u+.10*Math.cos(u*3+y*7);
          c=shade(glass,shine*(rear&&Math.floor((y+1.34)*100)%12<2?1.23:1));
          if((rear&&y>-.688)||(front&&y<.441))c=black;
        }else if(border<.98)c=black;
      }
      const pane=(rear||front)&&c!==black&&border<.925;
      dot(u*w,y,h+.036*(1-u*u),.035,.043,.020,c,1,pane?13:c===white||c===orange?12:0,slope);
    }
    for(const side of [-1,1]){
      const n=Math.max(1,Math.round((h-.94)/.03));
      for(let j=0;j<=n;j++){
        // Anchor two rows to each gasket. The top follows the roof,
        // the lower edge stays level as the pane narrows at the ends.
        const z=n<5?.94+(h-.94)*j/n:j<=2?.94+.034*j:
          j>=n-2?h-.029*(n-j):1.008+(h-.058-1.008)*(j-2)/(n-4);
        const t=(z-.94)/(h-.94||1),pillar=Math.abs(y-doorRear(z))<.021;
        const window=y>-1.059&&y<.811&&j>=2&&j<=n-2;
        const gasket=pillar||j===2||j===n-2||y<-1.013||y>.774;
        const pane=window&&!gasket;
        const c=window?(pane?shade(glass,.78+.38*t+.09*Math.sin(3*y)+.06*Number(side<0)):black):
          t>.917&&y>-.66&&y<.41?white:orange;
        dot(side*(w*t+.825*(1-t)),y,z,.025,.034,j===2?.016:.024,c,1,pane?14:c===orange||c===white?12:0,
          j>2?slope*t:0);
      }
      if(y<-1.08||y>.79){
        // A continuous painted lower turn-under joins the sail to the wing.
        for(let j=0;j<4;j++)dot(side*(.814+.004*j),y,.951+j*.006,.017,.026,.014,orange,.97);
      }
    }
  }
  // Rear lighting, rally plate, slatted engine cover and raised lip.
  const letters=['111100111001111','110101110101101','111101101101111','111001010010010'];
  mark('tailPanel');
  for(let j=0;j<107;j++)for(let k=0;k<17;k++){
    const x=.802*(j/53-1),z=.485+.228*k/16,a=Math.abs(x);
    const lens=a>.388&&a<.758&&z>.548&&z<.681;
    const ring=a>.367&&a<.777&&z>.534&&z<.699;
    const plate=a<.216&&z>.512&&z<.641;
    const digit=Math.floor((j-43)/6),col=(j-43)%6;
    const ink=digit>=0&&digit<4&&col<3&&k>=4&&k<=8&&letters[digit][(8-k)*3+col]==='1';
    let c=plate?(ink?black:white):ring?black:navy;
    if(lens)c=shade(a<.663?rgb('e53427'):amber,(j%3===0?.85:1)*(z>.639?1.33:1));
    if(lens&&k===5)c=a<.663?rgb('ff8d71'):rgb('ffe09f');
    dot(x,-2.129+.018*(a/.802)**4-(lens?.009:0),z,plate?.017:.018,.014,plate?.016:.017,c,1,
      lens&&a<.663&&k>5?1:0);
  }
  mark('plate');
  letters.forEach((g,n)=>[...g].forEach((bit,j)=>{
    if(bit==='1')dot(.802*((43+n*6+j%3)/53-1),-2.147,.485+.228*(8-Math.floor(j/3))/16,.009,.008,.009,black);
  }));
  // The intake is pressed into the engine lid. Each vane terminates under a
  // rounded perimeter bead rather than projecting over the livery.
  mark('lid');
  for(let j=0;j<34;j++)for(let i=0;i<64;i++){
    const x=(i/63-.5)*.636,y=-1.829+j*.0098,z=interpolate(body,y,2);
    const outer=Math.abs(x)>.300||j<3||j>30;
    dot(x,y,z+(outer?.023:-.003),.008,.008,.009,outer?navy:black);
    if(!outer&&j%5===3&&Math.abs(x)<.294){
      dot(x,y+.001,z+.012,.009,.0055,.006,grille);
      dot(x,y+.006,z+.016,.008,.004,.004,rgb('787d81'));
    }
  }
  mark('spoiler');
  for(let j=0;j<8;j++)for(let k=0;k<80;k++){
    const y=-1.995+.125*j/7,x=.89*(2*k/79-1);
    dot(x,y,.867+(-1.87-y)*.34-.022*(Math.abs(x)/.89)**5,.023,.016,.018,stripe(x));
  }
  mark('valance');
  // Close the inclined valance between the lower edge of the spoiler and the
  // rear lamp panel. Its steep slope needs its own samples across the seam.
  for(let j=0;j<16;j++){
    const t=j/15,y=-2.119+.123*t,z=.703+.184*t;
    const w=.784+.087*t;
    for(let i=0;i<94;i++){
      // Keep boundary columns at fixed x as the panel widens.
      const u=Math.abs(i-46.5),x=Math.sign(i-46.5)*
        (u<20?u*.016:.32+(w-.32)*(u-20)/27);
      dot(x,y+.010*(x/w)**4,z-.020*(x/w)**6,.018,.014,.017,
        j===15?navy:stripe(x),.98);
    }
  }
  mark('bumpers');
  for(const y of [-2.154,2.12]){
    for(let i=-36;i<=36;i++){
      const x=.842*i/36,bend=Math.sign(y)*.136*(x/.842)**8;
      dot(x,y-bend,.443,.033,.039,.052,navy);
      dot(x,y+Math.sign(y)*.035-bend,.463,.030,.013,.008,metal,.9);
    }
    dot(0,y-Math.sign(y)*.008,.394,.682,.041,.024,black);
  }
  for(const s of [-1,1]){
    mark('arches',s);
    for(const y of [-1.29,1.31]){
      // Rolled arch extensions, a dark wheel well and a satin inner bead.
      for(let j=0;j<80;j++){
        const a=.127+(Math.PI-.254)*j/79,c=Math.cos(a),q=Math.sin(a);
        for(let l=0;l<7;l++){
          const r=.400+.013*l,yy=y+r*c,zz=.364+r*q;
          const flare=(.051-.043*(l/6)**2)*(.61+.39*q);
          dot(s*(flank(yy,Math.max(.428,zz))+flare),yy,zz,.022,.017,.017,
            l<2?rubber:orange,.89+.14*q+.076*l/6);
        }
        dot(s*.822,y+.392*c,.364+.392*q,.109,.024,.024,black);
      }
      // Flexible mud flaps behind both wheels, kicked back at the bottom.
      for(let i=0;i<12;i++)for(let j=0;j<16;j++){
        const t=j/15,x=.683+.307*i/11;
        dot(s*x,y-.397-.061*t*t,.441-.315*t,.025,.018,.022,j===1?grille:rubber);
      }
    }
    // Both number and shut line are paint on the same curved exterior skin.
    mark('door',s);
    // Resampling this panel avoids coplanar decals appearing as broken strips.
    for(let i=0;i<=106;i++)for(let j=0;j<=40;j++){
      const y=-.757+i*.0151,z=.480+j*.0118,x=flank(y,z);
      const h=s*(y-rallyRoundel.y),v=z-rallyRoundel.z,d=rallyRoundel.radius-Math.hypot(h,v);
      const seven=Math.min(Math.max(Math.abs(v-.105)-.022,Math.abs(h)-.103),
        Math.max(Math.abs(h-v*.50-.019)-.022,Math.abs(v)-.124));
      const ground=sideBand(z)||orange;
      const edge=tint(ground,navy,.5+d/.016);
      const field=tint(edge,white,.5+(d-.012)/.016);
      const c=tint(field,navy,.5-seven/.016);
      const gloss=seven>0&&(d>=.012||d<0&&ground!==navy);
      dot(s*x,y,z,seven<0?.011:.012,.012,.011,c,d>0?1:(.918-.034*s+.115*(z-.48)),gloss?12:0);
    }
    // Continue the same rear edge over the shoulder and up the inclined post.
    mark('shut',s);
    for(const edge of [doorRear,doorFront])for(let i=0;i<24;i++){
      const z=.528+.422*i/23,y=edge(z);
      dot(s*(flank(y,z)+.009),y,z,.007,.005,.021,seam);
    }
    for(let i=0;i<56;i++){
      const y=doorRear(.528)+(doorFront(.528)-doorRear(.528))*i/55;
      dot(s*(flank(y,.528)+.009),y,.528,.007,.025,.004,seam);
    }
    // A continuous painted rail follows each inclined pillar.
    for(const [a,b] of [[-1.324,-.674],[.421,.931]])for(let i=0;i<64;i++){
      const y=a+(b-a)*i/63,w=interpolate(roof,y,1),h=interpolate(roof,y,2);
      const t=1-.023/(h-.94);
      dot(s*(w*t+.825*(1-t)+.008),y,h-.023,.026,.034,.028,orange,1,12,roofSlope(y));
    }
    for(let i=0;i<=33;i++){
      const z=.94+i*.015,y=doorRear(z),w=interpolate(roof,y,1),h=interpolate(roof,y,2),t=(z-.94)/(h-.94);
      if(t>1)break;
      dot(s*((1-t)*.825+t*w+.019),y,z,.014,.019,.017,t<.13?seam:t>.93?orange:black);
    }
    mark('sill',s);
    for(let j=0;j<=91;j++){
      const y=-.85+1.70*j/91,x=flank(y,.49);
      for(let k=0;k<4;k++){
        dot(s*(x-.006*k),y,.489-.021*k,.017,.022,.020,k===3?navy:orange,.9-.045*k);
      }
    }
    mark('mirror',s);
    // A slim door pull and a short stem carrying a bullet mirror.
    for(let i=0;i<16;i++){
      const y=-.397+.174*i/15;
      dot(s*(flank(y,.882)+.014),y,.882,.014,.014,.012,metal);
    }
    for(let i=0;i<8;i++)dot(s*(.801+.029*i),.479,1.048+.004*i,.029,.019,.016,navy);
    for(let i=0;i<16;i++)for(let j=0;j<8;j++){
      const a=i/16*TAU,t=Math.min(1,j/5),r=j>5?(j===6?.70:.24):Math.sin(.5*Math.PI*t);
      const x=1.006+.089*r*Math.cos(a),z=1.108+.062*r*Math.sin(a);
      const lens=j>=6;
      dot(s*x,.446+.136*Math.cos(.5*Math.PI*t)-(lens?.019:0),z,.026,lens?.012:.028,.022,
        lens?rgb('8895a4'):j===5?navy:orange,lens?.92+.2*Math.sin(a):1);
    }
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
    const upholstery=rgb('212832');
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
