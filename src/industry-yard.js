// The yard of Puerto Sol's industrial quarter: semi-trailers, drums, pallets and
// goods at the loading docks, the fence with its gate and barrier, and the
// ground itself: concrete slabs with joints, the asphalt lane, bay lines,
// arrows, drains, stains, tyre marks and weeds.
//
// Vehicles and goods are templates of hard plates (plates.js), placed once like
// a wall bay: beyond about 60 m a few broad soft splats stand in for them, and a
// meteor or the tornado brings them down like a storey of wall. The fence, the
// gate and the sleepers under the containers are boxes (cloud.js box). Each is built
// in its own place's direction and slope, so every wheel, leg and pallet stands
// on the ground under it; route.townscape.contacts lists those points for the test.
// Marks on the ground are plates of the paint layer (6) that lie in the slope;
// the paving below them is the ground and gets wet with the weather.
import {Cloud,random,rgb,shade,TAU} from './cloud.js';
import {M} from './materials.js';
import {makeParts,makeFrame,groundFrame,faceTone,detailMottle} from './plates.js';
import {due} from './engine/steps.js';

const steel=rgb('3b3d3b'),galvanised=rgb('9aa0a2'),rust=rgb('7a4527'),rubber=rgb('1d1d1c');
const grime=rgb('4b463f'),concrete=rgb('a7a198'),tarmac=rgb('5f5d5a'),paving=rgb('aaa49a'),wood=rgb('b08a5d');
const mixed=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

// The gate in the east fence and the lane that runs from it through the yard.
export const yardGate={x:408,y0:-175.5,y1:-163.5};
const lane={y0:-174.2,y1:-164.8,x0:349.5};
const yardBox={x0:348,y0:-199,x1:408,y1:-146};
// Whether (x,y) is asphalt: the lane from the gate and the apron before the docks.
function onAsphalt(x,y){
  if(y>lane.y0&&y<lane.y1&&x>lane.x0)return true;
  return x>373.2&&x<404.8&&y>-164.9&&y<-146.2;
}

// Letters and digits of five rows by three columns.
const glyphs={
  0:'111101101101111',1:'010110010010111',2:'111001111100111',3:'111001111001111',4:'101101111001001',
  5:'111100111001111',6:'111100111101111',7:'111001010010010',8:'111101111101111',9:'111101111001111',
  A:'010101111101101',C:'111100100100111',E:'111100110100111',G:'111100101101111',L:'100100100100111',
  O:'111101101101111',P:'111101111100100',R:'110101110101101',S:'111100111001111',
  T:'111010010010010',U:'101101101101111',' ':'000000000000000','-':'000000111000000'};
// Writes text on a face (plates.js): its lower left corner at (a,b), each dot `dot` metres.
function lettering(side,text,a,b,dot,c,o={}){
  [...text].forEach((ch,m)=>{
    const g=glyphs[ch]??glyphs[' '];
    for(let row=0;row<5;row++)for(let col=0;col<3;col++){
      if(g[row*3+col]!=='1')continue;
      let run=1;
      while(col+run<3&&g[row*3+col+run]==='1')run++;
      side.rect(a+(m*4+col)*dot,b+(4-row)*dot,a+(m*4+col+run)*dot,b+(5-row)*dot,c,{vary:.01,corners:.6,...o});
      col+=run-1;
    }
  });
}

export function* addIndustryYard({cloud,route,height,facades,obstacle,record,docks}){
  const models=facades.models,inst=facades.instances,rand=random(55021);
  const contacts=record.contacts=[];
  const register=m=>{models.push(m);return models.length-1};

  // A template built for the place (x,y): u points along `yaw`, and it leans with
  // the ground measured over spanU by spanV metres. build gets the parts, the
  // frame and:
  //   stand(C,su,sv,sw,c)  a soft splat of the far level
  //   ground(u,v)          the height of the real ground above the frame's floor there
  //   touch(kind,u,v,w)    records that the point (u,v,w) of the thing rests on the ground
  // even: the renderer's mottling by place is taken out of every colour, so painted
  // sheet stays one colour from plate to plate.
  function prop(seed,x,y,yaw,spanU,spanV,build,{lean=true,slopes=null,even=false}={}){
    const f0=lean?groundFrame(height,x,y,yaw,spanU,spanV):makeFrame(x,y,height(x,y),yaw);
    const [slopeU,slopeV]=slopes??[f0.U[2]/Math.hypot(f0.U[0],f0.U[1]),f0.V[2]/Math.hypot(f0.V[0],f0.V[1])];
    const data=new Cloud(256),rnd=random(seed),z0=height(x,y);
    const add=even?(lx,ly,lz,sx,sy,sz,c,...rest)=>data.add(lx,ly,lz,sx,sy,sz,shade(c,1/detailMottle(x+lx,y+ly,z0+lz)),...rest):(...a)=>data.add(...a);
    const parts=makeParts(add,rnd),frame=makeFrame(0,0,0,yaw,slopeU,slopeV);
    let coarse=-1;
    const world=(u,v,w)=>{const p=frame.at(u,v,w);return [x+p[0],y+p[1],z0+p[2]]};
    const ground=(u,v)=>{const p=world(u,v,0);return (height(p[0],p[1])-p[2])/frame.W[2]};
    const touch=(kind,u,v,w)=>{const p=world(u,v,w);contacts.push({kind,x:p[0],y:p[1],z:p[2]})};
    const stand=(C,su,sv,sw,c,tone=1)=>parts.blob(frame,C,su,sv,sw,shade(c,tone),{material:M.farStandIn});
    // A box in frame f between the corners p and q (in the frame), turned with it; given a
    // width, a beam of that square section from p to q. Pieces of at most 10 m.
    const box=(f,p,q,c,width=0)=>{
      if(width){data.boxBeam(f.at(...p),f.at(...q),width,width,c);return}
      const n=Math.ceil(Math.abs(q[0]-p[0])/10);
      for(let i=0;i<n;i++){
        const u0=p[0]+(q[0]-p[0])*i/n,u1=p[0]+(q[0]-p[0])*(i+1)/n;
        data.box(f.at((u0+u1)/2,(p[1]+q[1])/2,(p[2]+q[2])/2),[Math.abs(u1-u0)/2,Math.abs(q[1]-p[1])/2,Math.abs(q[2]-p[2])/2],{x:f.U,z:f.W},c);
      }
    };
    build({parts,frame,rand:rnd,stand,ground,touch,world,box,fine(){coarse=data.count}});
    let low=Infinity,high=-Infinity,reach=0;
    for(let i=0;i<data.count;i++){
      const k=i*15;
      low=Math.min(low,data.data[k+2]);high=Math.max(high,data.data[k+2]);
      reach=Math.max(reach,Math.hypot(data.data[k],data.data[k+1])+.6);
    }
    const model=register({cloud:data,coarse:coarse<0?data.count:coarse});
    inst.push({x,y,z:z0,c:1,s:0,scale:1,width:1,tint:1,model,centre:(low+high)/2,reach:Math.max(reach,(high-low)/2+.6),unlit:true});
    return {world,frame};
  }

  // ---- the semi-trailer ------------------------------------------------
  // A box trailer of 13.6 m on three axles at the rear and its landing legs at
  // the front. s runs from its rear end forward; the frame's origin lies on the
  // ground under the middle axle.
  const trailerSize={length:13.6,half:1.275,deck:1.2,top:3.98,axles:[1.55,2.86,4.17],legs:10.9,wheel:.535,tyre:.385};
  function trailer(x,y,yaw,{seed,stripe,name,number,wear=.5,seal=0}){
    const T=trailerSize,sA=T.axles[1],cu=Math.cos(yaw),su=Math.sin(yaw);
    // The origin: under the middle axle, sA metres before the rear end at (x,y).
    const ox=x+cu*sA,oy=y+su*sA;
    // It leans as it stands: from the axles to the legs, and across with the ground at the axles.
    const slopes=[(height(x+cu*T.legs,y+su*T.legs)-height(ox,oy))/(T.legs-sA),(height(ox-su,oy+cu)-height(ox+su,oy-cu))/2];
    const built=prop(seed,ox,oy,yaw,T.legs-sA+1,2*T.half,({parts,frame,rand,stand,ground,touch,fine})=>{
      const white=rgb('e4e4df'),alu=rgb('b4b8ba'),chassis=rgb('2c2f31'),inner=rgb('34363a');
      const U=s=>s-sA,H=T.half,D=T.deck,top=T.top,L=T.length;
      // Far level: the box, the chassis and the wheels as soft splats.
      for(const side of [-1,1])for(let i=0;i<7;i++)for(let j=0;j<2;j++)
        stand([U(1+i*1.93),side*H,D+.7+j*1.4],1.2,.05,.85,white,faceTone(frame.dir(0,side,0)));
      for(const end of [0,1])for(let i=0;i<2;i++)for(let j=0;j<2;j++)
        stand([U(end*L),-.64+i*1.28,D+.7+j*1.4],.05,.8,.85,white,faceTone(frame.dir(end?1:-1,0,0)));
      for(let i=0;i<7;i++)stand([U(1+i*1.93),0,top],1.2,.8,.05,white,1.03);
      for(let i=0;i<6;i++)stand([U(1.2+i*2.2),0,D-.12],1.35,.75,.1,chassis);
      for(const side of [-1,1])for(const s of T.axles)stand([U(s),side*1.06,T.wheel],.34,.14,.34,rubber);
      for(const side of [-1,1])stand([U(T.legs),side*.93,.55],.07,.07,.36,chassis);
      fine();

      // A run of tiles along a face from a0 to a1: plates of at most 60 cm that reach
      // over each other, so the wall is one sheet. c: a colour or a function of a.
      const strip=(w,a0,a1,b0,b1,c,o={})=>{
        const n=Math.max(1,Math.ceil((a1-a0)/.6-1e-6));
        for(let i=0;i<n;i++){
          const p=a0+(a1-a0)*i/n,q=a0+(a1-a0)*(i+1)/n;
          w.rect(p,b0,q,b1,typeof c==='function'?c((p+q)/2):c,{cut:false,vary:.012,lap:[.02,0],...o});
        }
      };
      // The underside of the floor. (Nothing stands behind the walls: what lies a hand
      // behind a plate would blend into it.)
      for(let i=0;i<20;i++)for(const v of [-H/2,H/2])
        parts.plate(frame.at(U((i+.5)*L/20),v,D-.008),frame.dir(0,0,-1),frame.dir(1,0,0),H/2+.01,L/40+.015,shade(chassis,.6));

      // Side walls: aluminium rails, sheets riveted to the ribs, the dirt of the road
      // on the lower sheets and behind the wheels, the company's stripe with its name,
      // marker lamps and reflective tape.
      const rows=[[.1,.22,.72],[.22,.4,.5],[.4,.62,.28],[.62,.92,.1],[.92,1.22,.03],[1.22,1.78,-1],[1.78,2.24,0],[2.24,top-D-.1,0]];
      for(const side of [-1,1]){
        const w=parts.face(frame,[U(side>0?L:0),side*H,D],[-side,0,0],[0,0,1],[0,side,0]),hgt=top-D;
        // The share of dirt at a point of the face: more low down and behind the wheels.
        const dirt=(a,share)=>{
          const sAt=side>0?L-a:a,spray=Math.exp(-(((sAt-2.9)/2.1)**2));
          return Math.min(.85,share*(.45+.55*wear)+.3*spray*Math.min(1,share*4));
        };
        for(const [b0,b1,share] of rows)
          strip(w,0,L,b0,b1,share<0?stripe:a=>mixed(white,grime,dirt(a,share)),share<0?{vary:.015}:{});
        strip(w,0,L,0,.1,alu,{vary:.03});
        strip(w,0,L,hgt-.1,hgt,alu,{vary:.03});
        // Streaks run down from the top rail.
        for(let k=0;k<9;k++){
          const a=rand(.4,L-.4),len=rand(.25,.8);
          w.rect(a,hgt-.1-len,a+rand(.025,.06),hgt-.1,mixed(white,grime,rand(.15,.4)),{vary:.02,corners:.4});
        }
        lettering(w,name,1.5,1.325,.07,rgb('f1f0ea'));
        w.rect(L-2.1,1.9,L-1.0,2.32,stripe,{vary:.02});
        lettering(w,number,L-1.98,1.985,.05,rgb('f1f0ea'));
        // Reflective tape and the marker lamps along the bottom rail.
        for(let i=0;i<22;i++)w.rect(.35+i*.6,.025,.75+i*.6,.07,i%2?rgb('d9d6c4'):rgb('d8b12a'),{vary:.02,corners:.6});
        for(let i=0;i<5;i++){
          const a=1+i*(L-2)/4;
          w.rect(a-.06,.075,a+.06,.1,rgb('ff9a1f'),{vary:.02,corners:.5});
        }
        // Ribs stand proud of the sheets, over their joints.
        for(let a=.6;a<L-.3;a+=.6)for(let j=0;j<5;j++)
          w.rect(a-.014,.1+j*(hgt-.2)/5,a+.014,.1+(j+1)*(hgt-.2)/5,shade(white,.8),{cut:false,vary:.02,out:.024,corners:.9,lap:[0,.01]});
        w.emit();
      }
      // The front wall with its connections for air and light.
      {
        const w=parts.face(frame,[U(L),-H,D],[0,1,0],[0,0,1],[1,0,0]),hgt=top-D;
        for(let j=0;j<5;j++)strip(w,0,2*H,.1+j*(hgt-.2)/5,.1+(j+1)*(hgt-.2)/5,mixed(white,grime,j?.03:.12),{lap:[.02,.012]});
        strip(w,0,2*H,0,.1,alu,{vary:.03});
        strip(w,0,2*H,hgt-.1,hgt,alu,{vary:.03});
        for(const a of [0,2*H-.07])for(let j=0;j<5;j++)w.rect(a,.1+j*(hgt-.2)/5,a+.07,.1+(j+1)*(hgt-.2)/5,alu,{vary:.03,lap:[0,.01]});
        w.rect(H-.42,.3,H+.42,.62,shade(steel,.9),{vary:.02});
        for(const [k,c] of [[0,'c2332b'],[1,'e0b623'],[2,'2c2e30'],[3,'2c2e30']])
          w.rect(H-.36+k*.19,.38,H-.24+k*.19,.54,rgb(c),{vary:.02,corners:.2});
        lettering(w,number,.25,hgt-.62,.05,stripe);
        for(const a of [.08,2*H-.16])w.rect(a,hgt-.2,a+.08,hgt-.14,rgb('f2efe0'),{vary:0,corners:.4});
        w.emit();
      }
      // The rear: two doors with their locking bars, hinges and seals.
      {
        const w=parts.face(frame,[U(0),H,D],[0,-1,0],[0,0,1],[-1,0,0]),hgt=top-D,wid=2*H;
        strip(w,0,wid,0,.12,alu,{vary:.03});
        strip(w,0,wid,hgt-.12,hgt,alu,{vary:.03});
        for(const a of [0,wid-.07])for(let j=0;j<5;j++)w.rect(a,.12+j*(hgt-.24)/5,a+.07,.12+(j+1)*(hgt-.24)/5,alu,{cut:false,vary:.03,lap:[0,.01]});
        for(const leaf of [0,1]){
          const a0=.07+leaf*(wid-.14)/2,a1=a0+(wid-.14)/2;
          for(let j=0;j<5;j++)strip(w,a0,a1,.12+j*(hgt-.24)/5,.12+(j+1)*(hgt-.24)/5,mixed(white,grime,[.5,.22,.08,.04,.04][j]*(.5+.5*wear)),{lap:[.02,.012]});
          w.rect(leaf?a0:a1-.02,.12,leaf?a0+.02:a1,hgt-.12,rubber,{vary:.02});
          for(const b of [.3,.72]){
            const a=a0+b*(a1-a0);
            for(let j=0;j<4;j++)w.rect(a-.02,.04+j*(hgt-.08)/4,a+.02,.04+(j+1)*(hgt-.08)/4,shade(galvanised,.95),{cut:false,vary:.02,out:.045,corners:.9,lap:[0,.01]});
            for(const z of [.09,hgt-.09])w.rect(a-.06,z-.04,a+.06,z+.04,shade(galvanised,.7),{cut:false,vary:.03,out:.05,corners:.5});
            w.rect(a-.02,.98,a+(leaf?.34:-.34),1.03,shade(galvanised,1.05),{cut:false,vary:.02,out:.07,corners:.7});
            w.rect(a-.05,.93,a+.05,1.08,shade(galvanised,.6),{cut:false,vary:.02,out:.06,corners:.5});
          }
          for(let j=0;j<5;j++){
            const z=.3+j*.52,a=leaf?a1-.03:a0+.03;
            w.rect(a-.075,z,a+.075,z+.07,shade(alu,.7),{vary:.03,corners:.5});
          }
        }
        for(const a of [.03,wid-.11])w.rect(a,hgt-.09,a+.08,hgt-.03,rgb('c2332b'),{vary:0,corners:.4});
        w.emit();
      }
      // The roof.
      {
        const w=parts.face(frame,[U(0),-H,top],[1,0,0],[0,1,0],[0,0,1]);
        for(let j=0;j<4;j++)strip(w,0,L,j*2*H/4,(j+1)*2*H/4,shade(white,.93),{lap:[.02,.012]});
        w.emit();
      }

      // At a dock: the foam seal round the door, pressed between the wall and the trailer's end.
      if(seal){
        const pad=rgb('1b1c1d');
        for(const side of [-1,1]){
          parts.box(frame,[U(-seal),side*(H-.28),D-.15],[U(.02),side*(H+.16),top+.02],pad,{skip:'bottom back',vary:.03,split:[1,.7]});
          for(let k=0;k<3;k++)parts.plate(frame.at(U(.025),side*(H+.16),D+.5+k*.9),frame.dir(0,side,0),frame.dir(0,0,1),.15,.05,rgb('d8b12a'),{corners:.6});
        }
        parts.box(frame,[U(-seal),-H-.16,top-.2],[U(.02),H+.16,top+.3],pad,{skip:'bottom back',vary:.03,split:[.7,.7]});
      }

      // The chassis: two rails, cross members, the plate with the kingpin.
      for(const side of [-1,1])
        parts.box(frame,[U(.25),side*.38,.84],[U(L-.9),side*.5,D-.01],chassis,{skip:'top',vary:.03,split:[.8,1]});
      for(const s of [.6,1.95,3.5,4.85,6.4,8,9.6,11.2])
        parts.box(frame,[U(s-.05),-.38,.9],[U(s+.05),.38,D-.02],shade(chassis,.85),{skip:'top left right',vary:.05});
      for(let i=0;i<4;i++)parts.plate(frame.at(U(11.05+(i+.5)*2.3/4),0,D-.085),frame.dir(0,0,-1),frame.dir(1,0,0),.62,2.3/8+.015,shade(steel,.8));
      parts.box(frame,[U(11.05),-.62,D-.085],[U(13.35),.62,D-.01],shade(steel,.9),{skip:'top bottom',vary:.04});
      parts.tube(frame,[U(12.2),0,D-.085],[U(12.2),0,D-.2],.045,shade(galvanised,.6),{sides:6});
      parts.disc(frame.at(U(12.2),0,D-.09),frame.dir(0,0,-1),.3,rgb('161514'));

      // Axles, their hangers and air bags, wheels, mudguards.
      for(const s of T.axles){
        const hub=(ground(U(s),1.06)+ground(U(s),-1.06))/2+T.wheel;
        parts.tube(frame,[U(s),-.87,hub],[U(s),.87,hub],.065,shade(chassis,.9),{sides:6,vary:.04});
        for(const side of [-1,1]){
          parts.box(frame,[U(s)+.3,side*.4,.58],[U(s)+.46,side*.52,.86],chassis,{skip:'top',vary:.05});
          parts.bar(frame,[U(s)+.4,side*.46,.62],[U(s),side*.46,hub],.04,shade(chassis,1.1),{sides:2});
          parts.tube(frame,[U(s)-.28,side*.46,hub+.06],[U(s)-.28,side*.46,.86],.11,rgb('1a1a1a'),{sides:8,vary:.05});
          wheel(parts,frame,rand,U(s),side,ground,touch);
          // The mudguard arches over the wheel.
          const wz=ground(U(s),side*1.06)+T.wheel;
          parts.tube(frame,[U(s),side*.85,wz],[U(s),side*1.27,wz],T.wheel+.085,rgb('44474a'),{sides:18,arc:[.56,.94],vary:.02,overlap:1.2});
        }
      }
      // Mudflaps behind the last axle.
      for(const side of [-1,1]){
        const gz=ground(U(.92),side*1.06);
        parts.plate(frame.at(U(.92),side*1.06,gz+.52),frame.dir(-1,0,0),frame.dir(0,0,1),.2,.32,rgb('1b1b1b'),{corners:.9});
        parts.plate(frame.at(U(.915),side*1.06,gz+.6),frame.dir(-1,0,0),frame.dir(0,0,1),.12,.05,rgb('d9d6c8'),{corners:.6});
      }
      // The underrun bar with red and white tape, its brackets, the lamps and the plate.
      for(const side of [-1,1])parts.box(frame,[U(.03),side*.72,.5],[U(.11),side*.8,D-.02],chassis,{skip:'top bottom',vary:.05});
      {
        const w=parts.face(frame,[U(-.01),1.2,.42],[0,-1,0],[0,0,1],[-1,0,0]);
        for(let i=0;i<12;i++)w.rect(i*.2,0,(i+1)*.2,.12,i%2?rgb('e6e3d6'):rgb('c2332b'),{cut:false,vary:.03});
        w.emit();
        parts.box(frame,[U(-.01),-1.2,.42],[U(.09),1.2,.54],shade(alu,.8),{skip:'back',vary:.03,split:[1,.4]});
        const l=parts.face(frame,[U(.0),1.22,.6],[0,-1,0],[0,0,1],[-1,0,0]);
        for(const a of [.05,1.99]){
          l.rect(a,0,a+.4,.16,rgb('17181a'),{cut:false,vary:.02});
          l.rect(a+.02,.02,a+.14,.14,rgb('c2262a'),{vary:.03,corners:.5});
          l.rect(a+.15,.02,a+.25,.14,rgb('f08a1c'),{vary:.03,corners:.5});
          l.rect(a+.26,.02,a+.38,.14,rgb('c2262a'),{vary:.03,corners:.5});
        }
        l.rect(.96,.0,1.48,.13,rgb('e8e6da'),{cut:false,vary:.01});
        lettering(l,number.replace(/[^0-9]/g,'').padStart(4,'0'),1.0,.025,.016,rgb('1a1a1a'));
        l.emit();
      }
      // Side guards between the legs and the first axle.
      for(const side of [-1,1]){
        for(const z of [.52,.86])
          parts.box(frame,[U(5.15),side*1.215,z],[U(10.2),side*1.245,z+.1],shade(alu,side>0?1:.96),{skip:side>0?'right':'left',vary:.03,split:[.6,1]});
        for(const s of [5.4,7.7,9.95])parts.box(frame,[U(s-.03),side*1.17,.5],[U(s+.03),side*1.215,D-.01],shade(alu,.75),{skip:'top bottom',vary:.04});
      }
      // A tool box on the left, the spare wheel in its carrier on the right.
      parts.box(frame,[U(8.5),.62,.5],[U(9.7),1.14,1.02],rgb('3a3d40'),{skip:'top',vary:.04,split:[.6,1]});
      parts.plate(frame.at(U(9.1),1.146,.86),frame.dir(0,1,0),frame.dir(0,0,1),.06,.02,shade(galvanised,.9),{corners:.5});
      parts.tube(frame,[U(7.6),-.72,.62],[U(7.6),-.72,.98],.5,rubber,{sides:14,vary:.06});
      parts.disc(frame.at(U(7.6),-.72,.62),frame.dir(0,0,-1),.5,rgb('161616'));
      parts.disc(frame.at(U(7.6),-.72,.6),frame.dir(0,0,-1),.28,rgb('8f9496'));

      // The landing legs: outer and inner tubes, sand shoes on the ground, the
      // cross shaft, braces and the crank.
      for(const side of [-1,1]){
        const v=side*.93,g=ground(U(T.legs),v);
        parts.box(frame,[U(T.legs)-.075,v-.075,.6],[U(T.legs)+.075,v+.075,D-.01],chassis,{skip:'top bottom',vary:.05});
        parts.box(frame,[U(T.legs)-.055,v-.055,g+.035],[U(T.legs)+.055,v+.055,.6],shade(galvanised,.72),{skip:'top bottom',vary:.05});
        parts.box(frame,[U(T.legs)-.16,v-.14,g],[U(T.legs)+.16,v+.14,g+.035],shade(steel,1.1),{skip:'bottom',vary:.05});
        touch('leg',U(T.legs),v,g);
        parts.bar(frame,[U(T.legs),v,.72],[U(T.legs-.95),side*.46,D-.06],.028,chassis,{sides:2});
        parts.bar(frame,[U(T.legs),v,.72],[U(T.legs),side*.46,D-.06],.028,chassis,{sides:2});
      }
      parts.bar(frame,[U(T.legs)+.02,-.93,.98],[U(T.legs)+.02,.93,.98],.022,shade(galvanised,.8),{sides:2});
      parts.bar(frame,[U(T.legs)+.02,.93,.98],[U(T.legs)+.02,1.2,.98],.016,shade(galvanised,.9),{sides:2});
      parts.bar(frame,[U(T.legs)+.02,1.2,.98],[U(T.legs)+.02,1.2,.74],.016,shade(galvanised,.9),{sides:2});
      parts.bar(frame,[U(T.legs)+.02,1.2,.74],[U(T.legs)+.02,1.3,.74],.02,rgb('1a1a1a'),{sides:2});
    },{slopes,even:true});
    // The car collides with its sides, wheels and legs; rain stops under it.
    const p=(s,v)=>[x+cu*s-su*v,y+su*s+cu*v];
    const roof=height(...p(T.length/2,0))+T.top+.3;
    for(let s=.2;s<=T.length;s+=.8)for(const v of [-1.1,1.1])obstacle(...p(s,v),.3,roof);
    for(const v of [-.55,0,.55]){obstacle(...p(.1,v),.3,roof);obstacle(...p(T.length-.1,v),.3,roof)}
    const corners=[p(0,-T.half),p(0,T.half),p(T.length,-T.half),p(T.length,T.half)];
    const xs=corners.map(c=>c[0]),ys=corners.map(c=>c[1]);
    route.rainShelters.push([Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys),roof]);
    record.vehicles.push({kind:'trailer',x:Math.min(...xs),y:Math.min(...ys),x1:Math.max(...xs),y1:Math.max(...ys),top:roof});
    return built;
  }
  // One wheel of a trailer: tread, side walls, the rim with its hand holes, hub and nuts.
  function wheel(parts,frame,rand,u,side,ground,touch){
    const R=trailerSize.wheel,vIn=side*.8675,vOut=side*1.2525,vc=side*1.06,z=ground(u,vc)+R;
    const tread=rgb('222221'),wall=rgb('1a1a19'),rim=rgb('b9bcbd');
    parts.tube(frame,[u,vIn,z],[u,vOut,z],R,tread,{sides:20,vary:.07,overlap:1.14,
      bands:[[0,.16,shade(tread,.8),R-.012],[.16,.84,tread,R],[.84,1,shade(tread,.8),R-.012]]});
    const N=frame.dir(0,side,0);
    // The outer side wall: a ring of plates round the rim.
    for(let k=0;k<16;k++){
      const a=TAU*k/16,ca=Math.cos(a),sa=Math.sin(a),rm=(R+.3)/2;
      parts.plate(frame.at(u+rm*ca,vOut-side*.012,z+rm*sa),N,frame.dir(ca,0,sa),rm*Math.tan(Math.PI/16)*1.3,(R-.3)/2+.012,
        shade(wall,rand(.85,1.15)*(sa<-.6?.8:1)),{corners:.75});
    }
    // Dust in the tread at the bottom, the rim set back, its hand holes, the hub and nuts.
    parts.disc(frame.at(u,vOut-side*.07,z),N,.305,shade(rim,faceTone(N)*rand(.9,1.02)));
    for(let k=0;k<8;k++){
      const a=TAU*(k+.5)/8;
      parts.plate(frame.at(u+.215*Math.cos(a),vOut-side*.062,z+.215*Math.sin(a)),N,frame.dir(Math.cos(a),0,Math.sin(a)),.03,.045,rgb('101010'),{corners:.05});
    }
    parts.tube(frame,[u,vOut-side*.07,z],[u,vOut-side*.005,z],.105,shade(rim,.8),{sides:8,vary:.03});
    parts.disc(frame.at(u,vOut-side*.004,z),N,.105,shade(rgb('8c3a26'),faceTone(N)));
    for(let k=0;k<10;k++){
      const a=TAU*k/10;
      parts.disc(frame.at(u+.15*Math.cos(a),vOut-side*.058,z+.15*Math.sin(a)),N,.018,rgb('3a3b3c'));
    }
    // The inner side wall, towards the chassis.
    parts.disc(frame.at(u,vIn,z),frame.dir(0,-side,0),R-.01,shade(wall,.9));
    touch('wheel',u,vc,z-R);
  }

  // ---- goods ------------------------------------------------------------
  // Each kind is built for the slope of its place; places that slope alike share a template.
  const shared=new Map();
  function goods(kind,x,y,yaw,build,radius,spanU=1.2,spanV=1.2){
    const f=groundFrame(height,x,y,yaw,spanU,spanV);
    const slopeU=Math.round(f.U[2]/Math.hypot(f.U[0],f.U[1])*250)/250,slopeV=Math.round(f.V[2]/Math.hypot(f.V[0],f.V[1])*250)/250;
    const key=[kind,Math.round(yaw*1000),slopeU,slopeV].join(':');
    let m=shared.get(key);
    if(!m){
      const data=new Cloud(128),rnd=random(7000+shared.size*37);
      const parts=makeParts((...a)=>data.add(...a),rnd),frame=makeFrame(0,0,0,yaw,slopeU,slopeV);
      let coarse=-1;
      const stand=(C,su,sv,sw,c,tone=1)=>parts.blob(frame,C,su,sv,sw,shade(c,tone),{material:M.farStandIn});
      build({parts,frame,rand:rnd,stand,fine(){coarse=data.count}});
      let low=Infinity,high=-Infinity,reach=0;
      for(let i=0;i<data.count;i++){
        const k=i*15;
        low=Math.min(low,data.data[k+2]);high=Math.max(high,data.data[k+2]);
        reach=Math.max(reach,Math.hypot(data.data[k],data.data[k+1])+.4);
      }
      m={high,model:register({cloud:data,coarse:coarse<0?data.count:coarse}),centre:(low+high)/2,reach:Math.max(reach,(high-low)/2+.4)};
      shared.set(key,m);
    }
    const z=height(x,y);
    inst.push({x,y,z,c:1,s:0,scale:1,width:1,tint:rand(.96,1.03),model:m.model,centre:m.centre,reach:m.reach,unlit:true});
    contacts.push({kind:'foot',x,y,z});
    if(radius)obstacle(x,y,radius,z+m.high,z);
  }
  // A EUR pallet, 1.2 by 0.8 m, whose underside is at w=z: boards with gaps on
  // blocks, the bottom boards; top: also the deck from above.
  function pallet(parts,frame,rand,z,deck=true,tone=1){
    const c=()=>shade(mixed(wood,rgb('8d8478'),rand(0,.45)),tone*rand(.82,1.08));
    for(const v of [-.35,0,.35]){
      parts.box(frame,[-.6,v-.05,z],[.6,v+.05,z+.022],c(),{skip:'bottom top',vary:.04});
      for(const u of [-.5275,0,.5275])parts.box(frame,[u-.0725,v-.05,z+.022],[u+.0725,v+.05,z+.1],c(),{skip:'top bottom',vary:.04});
    }
    for(const u of [-.5275,0,.5275])parts.box(frame,[u-.0725,-.4,z+.1],[u+.0725,.4,z+.122],c(),{skip:'top bottom',vary:.04});
    const boards=[[-.4,-.255],[-.2,-.1],[-.05,.05],[.1,.2],[.255,.4]];
    for(const [v0,v1] of boards)parts.box(frame,[-.6,v0,z+.122],[.6,v1,z+.144],c(),{skip:deck?'bottom':'bottom top',vary:.04});
    return z+.144;
  }
  function palletStack(x,y,yaw,count){
    goods('pallets'+count,x,y,yaw,({parts,frame,rand,stand,fine})=>{
      for(let k=0;k<Math.ceil(count/3);k++)stand([0,0,.2+k*.43],.5,.34,.2,wood,.9);
      fine();
      let z=0;
      for(let k=0;k<count;k++)z=pallet(parts,frame,rand,z,k===count-1,k%3===1?.86:1);
    },.75);
  }
  // A 200 litre drum whose foot is at C: chimes, rolling hoops, the lid with its bungs.
  function drum(parts,frame,rand,C,col,{label=true,rusty=.2}={}){
    const [u,v,w]=C,r=.29,h=.88,hoop=shade(col,1.18),body=()=>rand(0,1)<rusty?mixed(col,rust,rand(.3,.6)):col;
    parts.tube(frame,[u,v,w],[u,v,w+h],r,col,{sides:16,vary:.012,overlap:1.1,phase:rand(0,1),
      bands:[[0,.045,shade(col,.7),r+.008],[.045,.33,body(),r],[.33,.375,hoop,r+.012],[.375,.63,col,r],[.63,.675,hoop,r+.012],[.675,.955,body(),r],[.955,1,shade(col,.75),r+.008]]});
    parts.cap(frame,[u,v,w+h-.02],[0,0,1],r-.012,shade(col,.82));
    parts.cap(frame,[u+.16,v+.05,w+h-.012],[0,0,1],.035,shade(galvanised,.9));
    parts.cap(frame,[u-.12,v-.13,w+h-.012],[0,0,1],.02,shade(galvanised,.8));
    if(label){
      const a=rand(0,TAU),N=frame.dir(Math.cos(a),Math.sin(a),0);
      parts.plate(frame.at(u+(r+.02)*Math.cos(a),v+(r+.02)*Math.sin(a),w+.52),N,frame.dir(0,0,1),.1,.075,shade(rgb('e9e4cf'),faceTone(N)),{corners:.7});
      parts.plate(frame.at(u+(r+.034)*Math.cos(a),v+(r+.034)*Math.sin(a),w+.55),N,frame.dir(0,0,1),.035,.035,shade(rgb('c7392b'),faceTone(N)),{corners:.1});
    }
  }
  const drumPaint=['2f5f8a','b5482a','2c2d2e','3f6b4c','c9a227'].map(rgb);
  function drumGroup(x,y,yaw,layout,colours,onPallet=false){
    goods('drums'+layout.length+colours.join('')+(onPallet?'p':''),x,y,yaw,({parts,frame,rand,stand,fine})=>{
      layout.forEach(([u,v],k)=>stand([u,v,.45+(onPallet?.14:0)],.2,.2,.3,drumPaint[colours[k%colours.length]]));
      fine();
      const z=onPallet?pallet(parts,frame,rand,0,true):0;
      layout.forEach(([u,v],k)=>drum(parts,frame,rand,[u,v,z],drumPaint[colours[k%colours.length]]));
    },Math.max(.45,...layout.map(([u,v])=>Math.hypot(u,v)+.3)));
  }
  // A drum lying on its side, axis along u.
  function lyingDrum(x,y,yaw,colour){
    goods('lying'+colour,x,y,yaw,({parts,frame,rand,stand,fine})=>{
      const col=drumPaint[colour],r=.29;
      stand([0,0,r],.32,.2,.2,col);
      fine();
      parts.tube(frame,[-.44,0,r],[.44,0,r],r,col,{sides:16,vary:.012,overlap:1.1,
        bands:[[0,.045,shade(col,.7),r+.008],[.045,.33,mixed(col,rust,.4),r],[.33,.375,shade(col,1.18),r+.012],[.375,.63,col,r],[.63,.675,shade(col,1.18),r+.012],[.675,.955,col,r],[.955,1,shade(col,.75),r+.008]]});
      for(const s of [-1,1]){
        parts.cap(frame,[s*.425,0,r],[s,0,0],r-.012,shade(col,.8));
        parts.cap(frame,[s*.43,.05,r+.16],[s,0,0],.035,shade(galvanised,.9));
      }
      // A dark stain where it leaked.
      parts.plate(frame.at(.5,.1,.004),frame.dir(0,0,1),frame.dir(1,0,0),.22,.3,rgb('2a2826'),{corners:0,opacity:.8});
    },.5,1,.6);
  }
  // A pallet of cartons under stretch film, strapped.
  function wrappedLoad(x,y,yaw,variant){
    const tones=[rgb('b89a6c'),rgb('8f9aa3'),rgb('c9c4b4')],c=tones[variant%3],hgt=[1.05,.8,1.3][variant%3];
    goods('load'+variant,x,y,yaw,({parts,frame,rand,stand,fine})=>{
      stand([0,0,.7],.5,.34,.5,c);
      fine();
      const z=pallet(parts,frame,rand,0,false);
      const layers=Math.round(hgt/.27);
      for(const [o,a,b,n,len,across] of [[[-.58,-.39,z],[1,0,0],[0,0,1],[0,-1,0],1.16,3],[[.58,.39,z],[-1,0,0],[0,0,1],[0,1,0],1.16,3],
          [[.58,-.39,z],[0,1,0],[0,0,1],[1,0,0],.78,2],[[-.58,.39,z],[0,-1,0],[0,0,1],[-1,0,0],.78,2]]){
        const w=parts.face(frame,o,a,b,n);
        for(let j=0;j<layers;j++)for(let i=0;i<across;i++)
          w.rect(i*len/across,j*hgt/layers,(i+1)*len/across,(j+1)*hgt/layers,shade(c,rand(.9,1.06)),{cut:false,gap:.012,vary:.03,corners:.95});
        // The film catches the light in streaks; a label on the long side.
        for(let k=0;k<3;k++){const p=rand(.05,len-.12);w.rect(p,.03,p+rand(.03,.07),hgt-.03,shade(rgb('e9edf0'),.95),{vary:.03,corners:.4})}
        if(across===3){w.rect(.38,hgt*.42,.72,hgt*.42+.2,rgb('f0efe8'),{vary:.01});w.rect(.42,hgt*.42+.05,.6,hgt*.42+.09,rgb('222222'),{vary:0})}
        w.emit();
      }
      const t=parts.face(frame,[-.58,-.39,z+hgt],[1,0,0],[0,1,0],[0,0,1]);
      for(let i=0;i<3;i++)for(let j=0;j<2;j++)t.rect(i*1.16/3,j*.39,(i+1)*1.16/3,(j+1)*.39,shade(c,rand(.95,1.08)),{cut:false,gap:.012,vary:.03});
      t.emit();
    },.8);
  }
  // A wooden crate on skids, boarded, with battens and a stencilled mark.
  function crate(x,y,yaw,stacked){
    goods('crate'+stacked,x,y,yaw,({parts,frame,rand,stand,fine})=>{
      const c=rgb('a58456');
      for(let k=0;k<stacked;k++)stand([0,0,.45+k*.8],.45,.36,.36,c);
      fine();
      for(let k=0;k<stacked;k++){
        const z=k*.8,l=k?.44:.5,b=k?.34:.4;
        for(const v of [-b+.08,b-.08])parts.box(frame,[-l,v-.05,z],[l,v+.05,z+.08],shade(c,.75),{skip:'top bottom',vary:.05});
        for(const [o,a,n,len] of [[[-l,-b,z+.08],[1,0,0],[0,-1,0],2*l],[[l,b,z+.08],[-1,0,0],[0,1,0],2*l],[[l,-b,z+.08],[0,1,0],[1,0,0],2*b],[[-l,b,z+.08],[0,-1,0],[-1,0,0],2*b]]){
          const w=parts.face(frame,o,a,[0,0,1],n);
          for(let j=0;j<5;j++)w.rect(0,j*.14,len,(j+1)*.14,shade(c,rand(.86,1.08)),{cut:false,gap:.008,vary:.03,corners:.97});
          for(const p of [.02,len-.12])w.rect(p,0,p+.1,.7,shade(c,rand(.78,.9)),{cut:false,vary:.03,out:.02});
          if(len>.9){lettering(w,'SOL',.28,.25,.045,rgb('2b2a28'));w.rect(.28,.17,.78,.2,rgb('2b2a28'),{vary:0})}
          w.emit();
        }
        const t=parts.face(frame,[-l,-b,z+.78],[1,0,0],[0,1,0],[0,0,1]);
        for(let j=0;j<5;j++)t.rect(0,j*2*b/5,2*l,(j+1)*2*b/5,shade(c,rand(.9,1.1)),{cut:false,gap:.008,vary:.03});
        t.emit();
      }
    },.75);
  }
  // Sacks on a pallet, laid crosswise layer by layer: each a flat cushion with its print.
  function sacks(x,y,yaw){
    goods('sacks',x,y,yaw,({parts,frame,rand,stand,fine})=>{
      const c=rgb('c9b48c');
      stand([0,0,.5],.5,.34,.35,c);
      fine();
      const z=pallet(parts,frame,rand,0,false);
      for(let layer=0;layer<5;layer++){
        const cross=layer%2,z0=z+.004+layer*.13,last=layer===4;
        for(let i=0;i<(cross?3:2);i++)for(let j=0;j<(cross?1:2);j++){
          const u=(cross?-.39+i*.39:-.29+i*.58)+rand(-.012,.012),v=(cross?0:-.195+j*.39)+rand(-.012,.012);
          const hu=cross?.185:.28,hv=cross?.37:.185,tone=shade(c,rand(.9,1.06));
          parts.box(frame,[u-hu,v-hv,z0],[u+hu,v+hv,z0+.125],tone,{skip:last?'bottom':'bottom top',vary:.03,corners:.55});
          // The print on the end that faces out.
          const end=cross?(i%2?1:-1):(j?1:-1),N=frame.dir(0,end,0);
          parts.plate(frame.at(u,v+end*(hv+.012),z0+.062),N,frame.dir(1,0,0),.035,cross?.1:.15,shade(rgb('3f6b4c'),faceTone(N)),{corners:.5});
          if(last)parts.plate(frame.at(u,v,z0+.137),frame.dir(0,0,1),frame.dir(1,0,0),.06,.12,rgb('3f6b4c'),{corners:.5});
        }
      }
    },.8);
  }
  // An IBC: a white tank in its cage of tubes on a steel pallet, half full.
  function ibc(x,y,yaw){
    goods('ibc',x,y,yaw,({parts,frame,rand,stand,fine})=>{
      stand([0,0,.65],.5,.42,.5,rgb('d9dcd8'));
      fine();
      const z=.14,hgt=1.0,l=.6,b=.5,tank=rgb('e1e4e0'),fill=rgb('aab8b0');
      parts.box(frame,[-l,-b,.1],[l,b,z],shade(galvanised,.8),{skip:'bottom top',vary:.04});
      for(const u of [-.5,0,.5])for(const v of [-.42,.42])parts.box(frame,[u-.06,v-.05,0],[u+.06,v+.05,.1],shade(galvanised,.6),{skip:'top bottom',vary:.05});
      for(const [o,a,n,len] of [[[-l,-b,z],[1,0,0],[0,-1,0],2*l],[[l,b,z],[-1,0,0],[0,1,0],2*l],[[l,-b,z],[0,1,0],[1,0,0],2*b],[[-l,b,z],[0,-1,0],[-1,0,0],2*b]]){
        const w=parts.face(frame,o,a,[0,0,1],n,{lift:-.03});
        w.rect(.03,.02,len-.03,.5,fill,{cut:false,vary:.03,corners:.9});
        w.rect(.03,.5,len-.03,hgt-.02,tank,{cut:false,vary:.03,corners:.9});
        w.emit();
        const cage=parts.face(frame,o,a,[0,0,1],n);
        for(let j=0;j<6;j++)cage.rect(0,.04+j*.185,len,.065+j*.185,shade(galvanised,1.05),{cut:false,vary:.04});
        for(let i=0;i<=6;i++)cage.rect(i*(len-.025)/6,0,i*(len-.025)/6+.025,hgt,shade(galvanised,.9),{cut:false,vary:.04,out:.012});
        if(len>1.1){cage.rect(.3,.42,.9,.78,rgb('f0efe6'),{cut:false,vary:.01,out:.02});lettering(cage,'1993',.44,.55,.02,rgb('1c1c1c'),{out:.03,cut:false})}
        cage.emit();
      }
      const t=parts.face(frame,[-l+.03,-b+.03,z+hgt-.03],[1,0,0],[0,1,0],[0,0,1]);
      t.rect(0,0,2*l-.06,2*b-.06,tank,{cut:false,vary:.03,corners:.9});
      t.emit();
      parts.tube(frame,[0,0,z+hgt-.03],[0,0,z+hgt+.04],.11,rgb('27282a'),{sides:8});
      parts.cap(frame,[0,0,z+hgt+.04],[0,0,1],.11,rgb('303234'));
      parts.tube(frame,[l-.02,0,z+.09],[l+.1,0,z+.09],.04,rgb('b03a2a'),{sides:6});
    },.85);
  }
  // A cable drum standing on its flanges, axis along v.
  function cableDrum(x,y,yaw){
    goods('cable',x,y,yaw,({parts,frame,rand,stand,fine})=>{
      const R=.75,c=rgb('a8875c');
      stand([0,0,R],.5,.35,.5,c);
      fine();
      for(const s of [-1,1]){
        const N=frame.dir(0,s,0);
        parts.tube(frame,[0,s*.42,R],[0,s*.48,R],R,shade(c,.8),{sides:20,vary:.05});
        for(const face of [s*.48,s*.42]){
          const out=face===s*.48?N:N.map(v=>-v);
          // Boards across the flange, cut to the circle.
          for(let k=0;k<9;k++){
            const p=-R+(k+.5)*2*R/9,half=Math.sqrt(Math.max(0,R*R-p*p));
            parts.plate(frame.at(0,face,R+p),out,frame.dir(1,0,0),R/9-.006,half*.97,shade(c,faceTone(out)*rand(.84,1.08)),{corners:.6});
          }
        }
        parts.disc(frame.at(0,s*.485,R),N,.16,shade(steel,faceTone(N)*1.3));
        parts.disc(frame.at(0,s*.49,R),N,.05,rgb('121212'));
        for(let k=0;k<6;k++){const a=TAU*k/6;parts.disc(frame.at(.3*Math.cos(a),s*.487,R+.3*Math.sin(a)),N,.022,rgb('2c2c2c'))}
      }
      parts.tube(frame,[0,-.42,R],[0,.42,R],.52,rgb('1f1f1f'),{sides:16,vary:.05,
        bands:Array.from({length:7},(_,k)=>[k/7,(k+1)/7,shade(rgb('242424'),k%2?.8:1.25),.52+(k%2?0:.012)])});
      // Chocks keep it from rolling.
      for(const s of [-1,1])for(const u of [-.3,.3])parts.box(frame,[u-.09,s*.45-.06,0],[u+.09,s*.45+.06,.07],shade(c,.7),{skip:'bottom',vary:.05});
    },.9,1.2,1);
  }
  // Gas bottles in a mesh cage with a warning sign.
  function gasCage(x,y,yaw){
    goods('gas',x,y,yaw,({parts,frame,rand,stand,fine})=>{
      stand([0,0,.9],.5,.3,.8,rgb('6a7376'));
      fine();
      const l=.75,b=.42,hgt=1.9,bar=shade(galvanised,.85);
      for(const u of [-l,l])for(const v of [-b,b])parts.box(frame,[u-.02,v-.02,0],[u+.02,v+.02,hgt],bar,{skip:'top bottom',vary:.04});
      for(const z of [.04,hgt/2,hgt]){
        for(const v of [-b,b])parts.bar(frame,[-l,v,z],[l,v,z],.018,bar,{sides:2});
        for(const u of [-l,l])parts.bar(frame,[u,-b,z],[u,b,z],.018,bar,{sides:2});
      }
      // The mesh: wires a hand apart read as a grid.
      for(const [o,a,n,len] of [[[-l,-b,0],[1,0,0],[0,-1,0],2*l],[[l,b,0],[-1,0,0],[0,1,0],2*l],[[l,-b,0],[0,1,0],[1,0,0],2*b],[[-l,b,0],[0,-1,0],[-1,0,0],2*b]]){
        const w=parts.face(frame,o,a,[0,0,1],n);
        for(let z=.2;z<hgt-.05;z+=.16)w.rect(0,z-.005,len,z+.005,shade(bar,1.1),{cut:false,vary:.05,corners:.5});
        for(let p=.15;p<len-.05;p+=.15)w.rect(p-.005,0,p+.005,hgt,shade(bar,1.05),{cut:false,vary:.05,corners:.5,out:.006});
        if(len>1&&n[1]<0){
          w.rect(.5,1.15,1.0,1.55,rgb('e8c41d'),{cut:false,vary:.02,out:.015});
          w.rect(.71,1.24,.79,1.46,rgb('1a1a1a'),{cut:false,vary:0,out:.02});
        }
        w.emit();
      }
      parts.box(frame,[-l,-b,hgt],[l,b,hgt+.03],shade(galvanised,.7),{skip:'bottom',vary:.04,split:[.75,.84]});
      const paints=[rgb('8a2f28'),rgb('8a2f28'),rgb('5d6f7a'),rgb('5d6f7a'),rgb('d7d4c8'),rgb('8a2f28')];
      paints.forEach((c,k)=>{
        const u=-.52+(k%3)*.52,v=k<3?-.17:.17;
        parts.tube(frame,[u,v,.02],[u,v,1.45],.115,c,{sides:8,vary:.05,bands:[[0,.82,c,.115],[.82,.92,shade(c,.9),.095],[.92,1,shade(rgb('c9c6ba'),1),.07]]});
        parts.tube(frame,[u,v,1.45],[u,v,1.6],.06,rgb('2a2b2c'),{sides:6});
        parts.cap(frame,[u,v,1.6],[0,0,1],.06,rgb('333435'));
      });
    },1,1.5,.9);
  }

  // ---- the fence -----------------------------------------------------------
  // One panel of welded mesh between two posts, 3 m long (stretched to fit), built from
  // boxes: the post, the concrete board at the foot that reaches into the ground and the top
  // rail close it from afar; the mesh wires, the post's angled arm and three strands of
  // barbed wire are the near detail (a wire thinner than a pixel is drawn by its coverage).
  const fencePanel=(()=>{
    const data=new Cloud(48),post=shade(galvanised,.85),wire=galvanised;
    const slab=(x0,x1,y0,y1,z0,z1,c)=>data.box([(x0+x1)/2,(y0+y1)/2,(z0+z1)/2],[(x1-x0)/2,(y1-y0)/2,(z1-z0)/2],0,c);
    slab(-.03,.03,-.03,.03,-.3,2.25,post);
    slab(.03,3,-.025,.025,-.3,.1,concrete);
    slab(.03,3,-.012,.012,2.16,2.2,post);
    const coarse=data.count;
    slab(.03,3,-.039,-.025,.1,.115,shade(concrete,.72));
    for(let z=.14;z<2.15;z+=.2)slab(.03,3,-.008,.0,z-.0045,z+.0045,wire);
    for(let a=.25;a<2.95;a+=.25)slab(a-.0045,a+.0045,-.016,-.008,.1,2.16,wire);
    data.boxBeam([0,0,2.22],[0,-.28,2.56],.044,.044,post);
    for(let k=0;k<3;k++){
      const v=-.08-k*.09,z=2.32+k*.11;
      data.boxBeam([0,v,z],[3,v,z],.014,.014,shade(galvanised,.75));
    }
    return register({cloud:data,coarse});
  })();
  // The last post of a run, and the stouter posts of the gate.
  const fencePost=(()=>{
    const data=new Cloud(4);
    data.boxUpright(0,0,-.3,2.25,0,.03,.03,shade(galvanised,.85));
    const coarse=data.count;
    data.boxUpright(0,0,2.25,2.28,0,.04,.04,shade(galvanised,.7));
    return register({cloud:data,coarse});
  })();
  function fenceRun(a,b){
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.round(len/3)),cx=(b[0]-a[0])/len,sy=(b[1]-a[1])/len;
    for(let k=0;k<n;k++){
      const x=a[0]+(b[0]-a[0])*k/n,y=a[1]+(b[1]-a[1])*k/n,x1=a[0]+(b[0]-a[0])*(k+1)/n,y1=a[1]+(b[1]-a[1])*(k+1)/n;
      // The panel is level: it stands on the higher of the ground at its two posts.
      const z=Math.max(height(x,y),height(x1,y1));
      inst.push({x,y,z,c:cx,s:sy,scale:1,width:len/n/3,tint:1,model:fencePanel,centre:1.1,reach:3.4,unlit:true});
      obstacle(x,y,.2,z+2.6);
      for(const o of [.25,.5,.75])obstacle(x+(x1-x)*o,y+(y1-y)*o,.2,z+2.6);
    }
    inst.push({x:b[0],y:b[1],z:height(b[0],b[1]),c:cx,s:sy,scale:1,width:1,tint:1,model:fencePost,centre:1.1,reach:1.4,unlit:true});
    obstacle(b[0],b[1],.2,height(...b)+2.6);
  }
  const G=yardGate;
  for(const [a,b] of [[[372.5,-146],[348,-146]],[[348,-146],[348,-199]],[[348,-199],[408,-199]],[[408,-199],[G.x,G.y0]],
      [[G.x,G.y1],[408,-146]],[[408,-146],[405.5,-146]]]){if(due())yield;fenceRun(a,b);}
  // The gate, of boxes: two stout posts, the sliding leaf pushed open along the fence, and a
  // barrier whose boom stands raised. The leaf's frame and the boom are its far level.
  prop(8110,G.x,(G.y0+G.y1)/2,Math.PI/2,12,1,({frame,ground,touch,fine,box})=>{
    const half=(G.y1-G.y0)/2,paint=rgb('2f5d8c');
    // The leaf stands open beside the northern fence, on its rollers; it runs along
    // the ground there, which rises to the north.
    const a0=half+.25,a1=half+11.6,v=.36,g0=ground(a0,v),g1=ground(a1,v),len=a1-a0;
    const leaf=makeFrame(...frame.at(a0,v,g0),frame.yaw,(g1-g0)/len,0);
    box(leaf,[0,-.04,.12],[len,.04,.2],paint);
    box(leaf,[0,-.03,2.1],[len,.03,2.16],paint);
    for(let k=0;k<=6;k++)box(leaf,[k*len/6-.03,-.03,.2],[k*len/6+.03,.03,2.1],paint);
    // The barrier's boom, raised, in red and white.
    const bu=-half+1.2,bv=-1.6,g=ground(bu,bv);
    for(let k=0;k<14;k++){
      const t0=k/14,t1=(k+1)/14;
      box(frame,[bu+.75*t0,bv-.2,g+.9+5.6*t0],[bu+.75*t1,bv-.2,g+.9+5.6*t1],k%2?rgb('c2332b'):rgb('eceadf'),.09);
    }
    fine();
    for(const s of [-1,1]){
      const g=ground(s*half,0);
      box(frame,[s*half-.09,-.09,g-.2],[s*half+.09,.09,g+2.45],paint);
      box(frame,[s*half-.12,-.12,g+2.45],[s*half+.12,.12,g+2.5],shade(paint,.8));
      touch('post',s*half,0,g);
    }
    for(let u=.16;u<len;u+=.16)if(Math.abs((u+len/12)%(len/6)-len/12)>.08)box(leaf,[u-.011,-.011,.2],[u+.011,.011,2.1],shade(paint,1.1));
    box(leaf,[0,0,.2],[len/3,0,2.1],paint,.04);
    for(const u of [.6,len/2,len-.6]){
      const g=ground(a0+u,v),off=g-(g0+(g1-g0)*u/len);
      box(leaf,[u-.06,-.03,off],[u+.06,.03,off+.12],rgb('2a2a2a'));
      box(leaf,[u-.05,-.045,off+.12],[u+.05,.045,.12],shade(steel,1.2));
      touch('roller',a0+u,v,g);
    }
    // Its rail in the ground, across the opening and along the fence.
    for(let i=0;i<12;i++){
      const u0=-half+i*(a1+half)/12,u1=u0+(a1+half)/12,gu=ground((u0+u1)/2,v);
      box(frame,[u0,v-.025,gu],[u1+.01,v+.025,gu+.024],shade(steel,1.3));
    }
    // The barrier's cabinet beside the lane, its lid, the pivot and a sign at the tip.
    box(frame,[bu-.2,bv-.17,g],[bu+.2,bv+.17,g+1.05],rgb('e07b1f'));
    touch('cabinet',bu,bv,g);
    box(frame,[bu-.22,bv-.19,g+1.05],[bu+.22,bv+.19,g+1.1],rgb('d9d6c8'));
    box(frame,[bu-.09,bv-.26,g+.81],[bu+.09,bv-.14,g+.99],rgb('2b2c2d'));
    box(frame,[bu+.42,bv-.28,g+4.23],[bu+.48,bv-.245,g+4.29],rgb('c2332b'));
  },{lean:false});
  for(const y of [G.y0,G.y1]){if(due())yield;obstacle(G.x,y,.3,height(G.x,y)+3);}
  for(let y=G.y1+.6;y<G.y1+12;y+=.8){if(due())yield;obstacle(G.x-.36,y,.2,height(G.x-.36,y)+2.6);}
  obstacle(G.x+1.6,G.y0+1.2,.4,height(G.x+1.6,G.y0+1.2)+4.3);

  // ---- the ground ------------------------------------------------------------
  // Concrete slabs of 5 m, each of its own tone, three splats to a slab's side; the
  // lane and the apron before the docks are patched asphalt, which holds puddles.
  const g=record.ground,slab=5,third=slab/3;
  const slabTone=(i,j)=>{const h=Math.sin(i*127.1+j*311.7)*43758.5453;return .93+.12*(h-Math.floor(h))};
  const lie=(x,y)=>[height(x+.5,y)-height(x-.5,y),height(x,y+.5)-height(x,y-.5)];
  for(let x=g.x0+third/2;x<g.x1;x+=third){if(due())yield;for(let y=g.y0+third/2;y<g.y1;y+=third){if(due())yield;
    const i=Math.floor((x-g.x0)/slab),j=Math.floor((y-g.y0)/slab);
    if(onAsphalt(x,y))cloud.add(x,y,height(x,y)+.095,third*.66,third*.66,.032,shade(tarmac,.95),0,.98,5,...lie(x,y),M.asphalt);
    else cloud.add(x,y,height(x,y)+.095,third*.62,third*.62,.032,shade(paving,slabTone(i,j)*rand(.975,1.025)),0,.98,5,...lie(x,y));
  }}
  // The tar in finer splats over its bed: laid in lanes, worn pale where the trucks
  // turn, darker where it was renewed.
  const fine=third/2;
  for(let x=g.x0+fine/2;x<g.x1;x+=fine){if(due())yield;for(let y=g.y0+fine/2;y<g.y1;y+=fine){if(due())yield;
    if(!onAsphalt(x,y))continue;
    const worn=.5+.5*Math.sin(x*.21+1.3*Math.sin(y*.37)),laid=Math.floor((y-g.y0)/3.1)%2;
    cloud.add(x+rand(-.2,.2),y+rand(-.2,.2),height(x,y)+.1,fine*rand(.8,1),fine*rand(.8,1),.03,
      shade(tarmac,(.9+.1*worn+.035*laid)*rand(.95,1.05)),rand(0,3),.9,5,...lie(x,y),M.asphalt);
  }}
  // Marks on the ground: plates of the paint layer that lie in the slope over the paving.
  const lay=makeParts((...a)=>cloud.add(...a),rand,{layer:6,lit:()=>1});
  function mark(x,y,yaw,halfLength,halfWidth,c,{corners=.9,lift=.118,opacity=.96}={}){
    const f=groundFrame(height,x,y,yaw,Math.max(.4,2*halfLength),Math.max(.4,2*halfWidth),lift);
    lay.plate(f.origin,f.W,f.U,halfWidth,halfLength,c,{corners,opacity});
  }
  const line=(x0,y0,x1,y1,width,c,piece=2.5,o={})=>{
    const len=Math.hypot(x1-x0,y1-y0),n=Math.max(1,Math.ceil(len/piece)),yaw=Math.atan2(y1-y0,x1-x0);
    for(let k=0;k<n;k++)mark(x0+(x1-x0)*(k+.5)/n,y0+(y1-y0)*(k+.5)/n,yaw,len/n/2+.01,width/2,shade(c,rand(.93,1.05)),o);
  };
  // Joints between the slabs in and round the fenced yard, where no asphalt lies.
  const jointTone=rgb('56524c');
  const i0=Math.ceil((yardBox.x0-3-g.x0)/slab),i1=Math.floor((g.x1-g.x0)/slab),j0=Math.ceil((yardBox.y0-2-g.y0)/slab),j1=Math.floor((yardBox.y1+2-g.y0)/slab);
  for(let i=i0;i<=i1;i++){if(due())yield;for(let j=j0;j<j1;j++){if(due())yield;
    const x=g.x0+i*slab,y=g.y0+(j+.5)*slab;
    if(!onAsphalt(x,y)&&!inHall(x,y))mark(x,y,Math.PI/2,slab/2+.01,.014,shade(jointTone,rand(.85,1.1)));
  }}
  for(let j=j0;j<=j1;j++){if(due())yield;for(let i=i0;i<i1;i++){if(due())yield;
    const x=g.x0+(i+.5)*slab,y=g.y0+j*slab;
    if(!onAsphalt(x,y)&&!inHall(x,y))mark(x,y,0,slab/2+.01,.014,shade(jointTone,rand(.85,1.1)));
  }}
  function inHall(x,y){return record.buildings.some(b=>x>b.x0-.3&&x<b.x1+.3&&y>b.y0-.3&&y<b.y1+.3)}
  // Cracks in slabs and tar, and the edge of the asphalt against the concrete.
  for(let k=0;k<44;k++){if(due())yield;
    const x=rand(yardBox.x0+4,yardBox.x1-4),y=rand(yardBox.y0+4,yardBox.y1-4);
    if(inHall(x,y))continue;
    const tar=onAsphalt(x,y);
    // A crack keeps its heading and jags about it.
    let px=x,py=y;
    const heading=rand(0,TAU);
    for(let s=0;s<(tar?9:7);s++){if(due())yield;
      const a=heading+rand(-.7,.7),len=rand(.2,.5),nx=px+Math.cos(a)*len,ny=py+Math.sin(a)*len;
      line(px,py,nx,ny,tar?.009:.008,tar?rgb('2b2b2a'):shade(jointTone,.9),3,{opacity:.85});
      px=nx;py=ny;
    }
  }
  // Repairs: slabs cast anew and tar laid later, soft blots of the ground's own material.
  const patch=(x,y,sx,sy,c,material=0)=>cloud.add(x,y,height(x,y)+.1,sx,sy,.02,c,rand(-.2,.2),.9,5,...lie(x,y),material);
  for(const [x,y,l,w] of [[362.5,-157.5,1.5,1.1],[396,-183,1.7,1],[371,-190.5,1,1.3],[354,-151,1,.9]])
    {if(due())yield;for(const o of [-.35,.35]){if(due())yield;patch(x+o*l,y,l*.6,w*.8,shade(paving,.84));}}
  line(lane.x0,lane.y0,G.x+3,lane.y0,.05,shade(tarmac,.6),4);
  line(lane.x0,lane.y1,373.2,lane.y1,.05,shade(tarmac,.6),4);
  // Patches of newer tar in the lane and on the apron.
  for(const [x,y,l,w] of [[392,-169.5,2,.9],[376.5,-171.5,1.3,.8],[388.5,-161.5,1.5,1],[399.5,-153,1.1,1.2],[381,-150.5,.9,1.3],[364,-168,1.6,.7]])
    {if(due())yield;for(const o of [-.35,.35]){if(due())yield;patch(x+o*l,y+rand(-.1,.1),l*.6,w*.8,shade(tarmac,.74),M.asphalt);}}

  // Painted bays before the docks with their numbers, the lane's edge lines and
  // arrows, the stop line and STOP at the gate, a hatched box that is kept clear.
  const yellow=rgb('d9b62b'),white=rgb('e6e3d8');
  docks.forEach((x,k)=>{
    for(const s of [-1.65,1.65])line(x+s,-147.2,x+s,-161.5,.1,yellow,2.4,{opacity:.9});
    const f=groundFrame(height,x,-160.8,0,1,1,.12),w=lay.face(f,[-.26,-.42,0],[1,0,0],[0,1,0],[0,0,1]);
    lettering(w,String(k+1),0,0,.17,yellow,{cut:false,corners:.5});
    w.emit();
  });
  line(docks[0]-1.65,-161.5,docks.at(-1)+1.65,-161.5,.1,yellow,2.4,{opacity:.9});
  for(let x=lane.x0+2;x<G.x-3;x+=6){if(due())yield;line(x,(lane.y0+lane.y1)/2,x+3,(lane.y0+lane.y1)/2,.11,white,3,{opacity:.85});}
  function arrow(x,y,yaw){
    const c=Math.cos(yaw),s=Math.sin(yaw);
    mark(x,y,yaw,1.1,.09,white,{opacity:.88});
    for(let k=0;k<12;k++)mark(x+c*(1.13+k*.065),y+s*(1.13+k*.065),yaw,.036,.42-k*.035,white,{opacity:.88,corners:.6});
  }
  arrow(399,-167.2,Math.PI);arrow(366,-167.2,Math.PI);arrow(383,-171.8,0);
  line(G.x-2.2,G.y0+.8,G.x-2.2,(G.y0+G.y1)/2-.2,.3,white,3,{opacity:.9});
  {
    const f=groundFrame(height,G.x-4.6,(G.y0+3*G.y1)/4,-Math.PI/2,2,2,.12),w=lay.face(f,[-1.5,-.5,0],[1,0,0],[0,1,0],[0,0,1]);
    lettering(w,'STOP',0,0,.2,white,{cut:false,corners:.5});
    w.emit();
  }
  for(let k=0;k<7;k++){if(due())yield;line(374+k*1.1,-164.6,375.6+k*1.1,-162.2,.1,yellow,3,{opacity:.88});}
  for(const [x0,y0,x1,y1] of [[373.6,-164.7,382.6,-164.7],[373.6,-162.1,382.6,-162.1]]){if(due())yield;line(x0,y0,x1,y1,.1,yellow,3,{opacity:.88});}

  // Drains: a slot channel before the docks, gullies and manhole covers.
  const iron=rgb('2f3132');
  for(let x=375;x<403.5;x+=1){if(due())yield;
    mark(x+.5,-162.6,0,.5,.09,shade(iron,rand(.9,1.2)),{corners:.95});
    for(let k=0;k<5;k++){if(due())yield;mark(x+.1+k*.2,-162.6,Math.PI/2,.06,.035,rgb('0f0f0f'),{corners:.4,lift:.122});}
  }
  for(const [x,y] of [[360,-176.5],[392.5,-176.5],[352.5,-190],[380,-181.5],[402,-190.5]]){if(due())yield;
    mark(x,y,0,.3,.3,shade(iron,1.25),{corners:.9});
    for(let k=0;k<5;k++){if(due())yield;mark(x-.2+k*.1,y,Math.PI/2,.22,.022,rgb('0d0d0d'),{corners:.5,lift:.122});}
    mark(x,y,0,.36,.36,shade(concrete,.8),{corners:.9,lift:.114});
  }
  for(const [x,y] of [[368.5,-169.5],[397,-171.5],[357,-160]]){if(due())yield;
    mark(x,y,0,.36,.36,shade(iron,1.35),{corners:0});
    mark(x,y,0,.3,.3,shade(iron,1.05),{corners:0,lift:.121});
    for(let k=0;k<4;k++){if(due())yield;mark(x,y,k*Math.PI/4,.27,.018,shade(iron,1.5),{corners:.5,lift:.124});}
  }
  // Oil and dirt: soft dark stains where trucks stand and turn, tyre marks
  // sweeping from the gate to the docks.
  const stain=(x,y,sx,sy,a,tone,op)=>cloud.add(x,y,height(x,y)+.105,sx,sy,.012,shade(rgb('2b2a28'),tone),a,op,6,
    height(x+.5,y)-height(x-.5,y),height(x,y+.5)-height(x,y-.5));
  for(const x of docks){if(due())yield;for(let k=0;k<3;k++){if(due())yield;stain(x+rand(-.6,.6),-150-k*3.4+rand(-.8,.8),rand(.25,.7),rand(.3,.9),rand(0,3),rand(.8,1.3),rand(.3,.55));}}
  for(let k=0;k<26;k++){if(due())yield;
    const x=rand(352,404),y=rand(-196,-148);
    if(inHall(x,y))continue;
    stain(x,y,rand(.15,.6),rand(.2,.8),rand(0,3),rand(.8,1.4),rand(.2,.45));
  }
  for(const [cx,cy,r,a0,a1] of [[392.5,-160.2,9.4,-Math.PI/2,-.12],[386,-160.5,9.2,-Math.PI/2,-.1],[399,-158.5,10.8,-Math.PI/2,-.2]])
    {if(due())yield;for(const off of [-.95,.95]){if(due())yield;for(let a=a0;a<a1;a+=.085){if(due())yield;
      const rr=r+off,x=cx+rr*Math.cos(a),y=cy+rr*Math.sin(a);
      stain(x,y,.36,.13,a+Math.PI/2,.7,.3+.12*Math.sin(a*7+off));
    }}}
  for(const off of [-.95,.95]){if(due())yield;for(let x=352;x<406;x+=.9){if(due())yield;stain(x,(lane.y0+lane.y1)/2+2.3+off+.12*Math.sin(x*.21),.52,.12,0,.75,.2+.1*Math.sin(x*.9+off));}}
  // Weeds: tufts along the foot of the fence and in the joints at the yard's edges.
  const weedTones=['5f6b38','7a7a44','4f5f33','8a8050'].map(rgb);
  function tuft(x,y,size){
    const z=height(x,y)+.09;
    for(let k=0;k<6;k++){
      const a=rand(0,TAU),lean=rand(.04,.2)*size,h=rand(.1,.26)*size;
      const dx=Math.cos(a)*lean,dy=Math.sin(a)*lean,len=Math.hypot(lean,h);
      cloud.add(x+dx/2,y+dy/2,z+h/2,len*.44,.013*size,.013*size,shade(weedTones[Math.floor(rand(0,4))],rand(.8,1.15)),a,.95,12,
        h*dx/(lean*lean),h*dy/(lean*lean),M.grass);
    }
  }
  for(const [a,b] of [[[372.5,-146],[348,-146]],[[348,-146],[348,-199]],[[348,-199],[408,-199]],[[408,-199],[G.x,G.y0]],[[G.x,G.y1],[408,-146]]]){if(due())yield;
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]),nx=-(b[1]-a[1])/len,ny=(b[0]-a[0])/len;
    for(let d=rand(0,1.5);d<len;d+=rand(.5,2.6)){if(due())yield;
      const side=rand(0,1)<.5?-1:1,o=rand(.08,.4)*side;
      tuft(a[0]+(b[0]-a[0])*d/len+nx*o,a[1]+(b[1]-a[1])*d/len+ny*o,rand(.7,1.5));
    }
  }
  for(let k=0;k<70;k++){if(due())yield;
    const i=Math.floor(rand(i0,i1+1)),y=rand(yardBox.y0+1,yardBox.y1-1),x=g.x0+i*slab;
    const edge=Math.min(x-yardBox.x0,yardBox.x1-x,y-yardBox.y0,yardBox.y1-y);
    if(edge>9||onAsphalt(x,y)||inHall(x,y))continue;
    tuft(x+rand(-.03,.03),y,rand(.4,.8));
  }

  // Sleepers carry the container stacks where the ground falls away under them.
  for(const k of record.stacks){if(due())yield;
    const f=makeFrame(k.x,k.y,0,k.along?0:Math.PI/2);
    for(const u of [-2.7,-.9,.9,2.7]){if(due())yield;
      const under=Math.min(...[-1.3,0,1.3].map(v=>{const p=f.at(u,v,0);return height(p[0],p[1])}));
      if(k.z-under<.03)continue;
      cloud.boxUpright(...f.at(u,0,0).slice(0,2),under-.04,k.z,f.yaw,.13,1.32,shade(rgb('5b4a3a'),rand(.85,1.1)),{layer:12});
      for(const v of [-1.32,1.32]){if(due())yield;const p=f.at(u,v,0);contacts.push({kind:'sleeper',x:p[0],y:p[1],z:under})}
    }
  }

  // ---- vehicles and goods in the yard ------------------------------------------
  // A trailer backed up to the open dock, another parked on its legs by the containers.
  trailer(docks[1],-146.42,-Math.PI/2,{seed:9001,stripe:rgb('2f5d8c'),name:'SOL CARGO',number:'T-07',wear:.55,seal:.4});
  trailer(386.4,-186.6,Math.PI,{seed:9002,stripe:rgb('a8372b'),name:'RUTA SUR',number:'T-12',wear:.8});

  // Before docks 3 and 4, towards the gate: stacks of pallets, wrapped loads,
  // drums in rows and on pallets, crates, sacks, a tank, a cable drum.
  const row=[[0,0],[.62,0],[1.24,0],[0,.62],[.62,.62],[1.24,.62]];
  palletStack(389.9,-157.3,.04,6);
  drumGroup(391.3,-157.6,0,row,[0,0,1,0,4,0]);
  lyingDrum(394.3,-158.4,.5,1);
  wrappedLoad(395.7,-157.2,-.03,0);
  drumGroup(397.5,-157.3,.02,[[-.3,-.2],[.3,-.2],[-.3,.2],[.3,.2]],[0],true);
  crate(399.4,-157.2,.05,2);
  ibc(401.3,-157.1,0);
  sacks(390,-153.6,0);
  palletStack(391.8,-153.5,-.05,3);
  wrappedLoad(393.6,-153.4,.02,1);
  wrappedLoad(395.1,-153.5,0,2);
  cableDrum(397.4,-153.3,.1);
  drumGroup(399.4,-153.6,0,[[0,0],[.62,0],[1.24,0],[1.86,0]],[2,2,3,2]);
  palletStack(401.6,-150,Math.PI/2,8);
  crate(399.8,-149.6,0,1);
  gasCage(402.9,-147.3,0);
  // Before dock 1.
  palletStack(376.2,-152.4,0,8);
  wrappedLoad(377.8,-152.5,.03,2);
  wrappedLoad(379.3,-152.4,0,0);
  drumGroup(381.2,-152.6,0,[[-.3,-.2],[.3,-.2],[-.3,.2],[.3,.2]],[1],true);
  drumGroup(376.3,-155.3,0,row,[3,3,2,3,3,1]);
  lyingDrum(379.3,-156,-.4,3);
  sacks(380.9,-155.4,Math.PI/2);
  palletStack(376.1,-148.2,Math.PI/2,3);
  // By the parked trailer.
  palletStack(389.2,-189.6,.1,6);
  drumGroup(390.8,-190.2,0,[[0,0],[.62,0],[0,.62]],[4,2,4]);
}
