import {TAU,rgb,shade} from './cloud.js';

// Local optical centres. The painted bucket follows the bonnet rake, while
// the reflector aims the light forward and slightly down the road.
export const lampMount={x:.696,y:1.946,z:.753};
export const rallyLights={x:[-.462,-.154,.154,.462],y:.296,z:1.735};
export const drivingLight={color:[.88,.94,1.0],range:152};
const toe=.10,rake=.37,uX=Math.cos(toe),uY=-Math.sin(toe);
const nX=-uY*Math.cos(rake),nY=uX*Math.cos(rake),nZ=Math.sin(rake);
const vX=uY*nZ,vY=-uX*nZ,vZ=Math.cos(rake);
const width=.124,height=.130;
// Stagger neighbouring spokes of a reflector by a golden-ratio fraction
// of one radial step so highlights cannot pick out concentric sample rings.
const radialOffset=i=>(i*.6180339887498949)%1;
// The lamp's own axes: across the lens, up the lens and out of it (left-hand lamp mirrored).
export const lampAxes={u:[uX,uY,0],v:[vX,vY,vZ],n:[nX,nY,nZ],width,height};

export function insideLampOpening(x,y,z){
  if(y<1.70||z<.52||Math.abs(x)<.49)return false;
  const dx=Math.abs(x)-lampMount.x,dy=y-lampMount.y,dz=z-lampMount.z;
  const u=dx*uX+dy*uY,v=dx*vX+dy*vY+dz*vZ,n=dx*nX+dy*nY+dz*nZ;
  return n>-.132&&(u/.158)**2+(v/.161)**2<1;
}

export function addHeadlight(cloud,side,paint){
  const seal=rgb('393735'),alloy=rgb('c5c6bf'),silver=rgb('d4d2c9'),glass=rgb('dee3dd');
  function sample(u,v,n,sx,sy,sz,col,alpha=.98,mat=0){
    // Seat the lens and its bezel proud of the rolled edge. The housing
    // stays recessed in the wing and the optical centre is unchanged.
    if(mat!==12)n+=.027;
    const x=side*(lampMount.x+u*uX+v*vX+n*nX),y=lampMount.y+u*uY+v*vY+n*nY,z=lampMount.z+v*vZ+n*nZ;
    cloud.add(x,y,z,sx,sy,sz,col,side*Math.atan2(uY,uX),alpha,8,0,0,mat);
  }
  for(let i=0;i<80;i++){
    const angle=TAU*i/80,c=Math.cos(angle),s=Math.sin(angle);
    // A flared pressed-steel surround continues rearward into the front wing.
    for(let k=0;k<15;k++){
      const t=k/14,shoulder=Math.sin(t*Math.PI*.7);
      sample((width+.017+.037*shoulder)*c,(height+.017+.040*shoulder)*s-.018*t,
        -.006-.29*t,.015,.022,.015,shade(paint,.89+.12*s-.055*c),.99,12);
    }
    // The hem overlaps the aperture cut in the original pressed body panel.
    for(let k=0;k<5;k++){
      const t=k/4;
      sample((width+.013+.038*t)*c,(height+.013+.033*t)*s,-.009-.041*t,
        .011,.012,.011,shade(paint,.89+.12*s-.055*c),.99,12);
    }
    // At the inboard lower corner the front valance is farther forward
    // than the tilted lens. Fold the wing back onto this part of the valance.
    const bridge=Math.max(0,(-s*.82-c*.65+.12)/1.21);
    for(let k=0;k<9;k++){
      const t=k/8;
      sample((width+.014+.047*t)*c,(height+.014+.045*t)*s,.002+t*.043*bridge,
        .009,.013,.010,shade(paint,.93+.08*s-.04*c),.99,12);
    }
    for(let g=0;g<6;g++)sample((width+.002)*c,(height+.002)*s,-.05+g*.009,.008,.008,.008,shade(seal,.82+.10*s));
    sample((width+.009)*c,(height+.009)*s,.003,.007,.006,.007,seal);
    sample((width+.005)*c,(height+.005)*s,.010,.007,.006,.007,shade(alloy,.81+.18*Math.max(0,s)));
    for(let j=0;j<=12;j++){
      const r=(j+radialOffset(i))/13,u=width*r*c,v=height*r*s;
      const n=-.048+.046*r*r;
      const belt=Math.exp(-((r*s+.36-.15*r*c)**2)/.045);
      const glint=.53-.17*r*s+.29*belt+.09*r*c+.025*Math.cos(5*angle)*r;
      sample(u,v,n,.011,.011,.011,shade(silver,glint),.99,2);
      if(i%2===0&&j%2===0)sample(u,v,.010+.013*(1-r*r),.013,.0035,.013,glass,.20);
    }
  }
  // The ribbed glass breaks up reflections across the concave metal bowl.
  for(let i=-5;i<=5;i++){
    const u=i*.020,edge=height*Math.sqrt(1-(u/width)**2);
    for(let v=-edge+.009;v<edge;v+=.015){
      const r2=(u/width)**2+(v/height)**2;
      sample(u,v,.016+.013*(1-r2),.0032,.004,.012,glass,.50);
    }
  }
  sample(0,0,-.023,.027,.022,.022,seal);
  sample(0,0,-.006,.016,.018,.016,rgb('ffe7bc'),.97,2);
  for(const a of [.36,2.52,4.52])sample((width+.011)*Math.cos(a),(height+.011)*Math.sin(a),.008,.004,.004,.004,alloy);
}

export function addRoofLights(cloud){
  const {x:centers,y,z}=rallyLights;
  const housing=rgb('383b38'),rim=rgb('737976'),gasket=rgb('303230'),chrome=rgb('c5cdc9');
  for(const s of [-1,1]){
    cloud.stroke([s*.641,.11,1.479],[s*.621,.22,1.589],.026,housing);
    cloud.stroke([s*.641,.34,1.477],[s*.621,.22,1.589],.023,housing);
    cloud.stroke([s*.640,.064,1.480],[s*.640,.351,1.480],.022,rim);
  }
  cloud.stroke([-.653,.216,1.586],[.653,.216,1.586],.029,housing);
  for(const x of centers){
    cloud.stroke([x,.216,1.582],[x,.219,1.650],.032,rim);
    // The stamped rear shell closes down to the mounting boss. Both sides
    // and the unlit fluted glass remain present in a portable PLY export.
    for(let j=0;j<56;j++){
      const a=j*TAU/56,c=Math.cos(a),s=Math.sin(a);
      for(let k=0;k<8;k++){
        const t=k/7,r=.119*Math.sin((.12+.88*t)*Math.PI*.5);
        cloud.add(x+r*c,y-.126+.116*t,z+r*s,.014,.016,.014,
          shade(housing,.84+.24*t+.10*s),0,.99);
      }
      for(let k=0;k<3;k++){
        const r=.112+.006*k;
        cloud.add(x+r*c,y+.002,z+r*s,.007,.009,.007,k===0?gasket:k===1?chrome:rim);
      }
      for(let k=1;k<=10;k++){
        const r=(k-1+radialOffset(j))*.0108,n=r/.108,glint=.65+.22*Math.exp(-((n*s+.31-.13*c)**2)/.027)-.12*n*s;
        cloud.add(x+r*c,y-.023+.021*n*n,z+r*s,.013,.012,.013,shade(chrome,glint),0,.99,8,0,0,2);
      }
    }
    for(let a=-4;a<=4;a++){
      const u=a*.021,edge=Math.sqrt(.106**2-u*u);
      for(let v=-edge+.005;v<edge;v+=.013){
        const n=(u*u+v*v)/.106**2;
        cloud.add(x+u,y+.015-.012*n,z+v,.0038,.003,.011,chrome,0,.49);
      }
    }
    cloud.add(x,y-.022,z,.015,.013,.013,chrome,0,.98,8,0,0,2);
    cloud.add(x,y+.008,z,.086,.013,.086,drivingLight.color,0,.38,8,0,0,3);
  }
}
