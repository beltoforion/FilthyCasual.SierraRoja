import {rgb,shade,random,TAU} from './cloud.js';

// Weekly produce market on the gravel apron south of Puerto Sol. Each stall
// has its own level frame, with the feet individually planted on the slope.
export function addMarket(cloud,route,height,obstacle){
  const rand=random(956713),wood=rgb('976b46'),pine=rgb('c09667'),steel=rgb('4e5960');
  const linen=rgb('e8d8ae'),cloth=['b3543e','3a7867','cc973e','557582','a94a40','7d885d','cc8a49'].map(rgb);
  const goods=[['d5442e','de5932','ad3b26'],['dd8725','f5ae35','c76a23'],['779748','b9b64f','528449'],
    ['977248','d7a364','b58341'],['64394e','965b6f','598543']].map(box=>box.map(rgb));
  const crate=rgb('b38658'),rubber=rgb('393936');
  function frame(cx,cy,a){
    const c=Math.cos(a),s=Math.sin(a),z=height(cx,cy);
    const pt=(u,v,h)=>[cx+c*u-s*v,cy+s*u+c*v,z+h];
    const add=(u,v,h,su,sv,sh,col,angle=0)=>cloud.add(...pt(u,v,h),su,sv,sh,col,a+angle,.985);
    const line=(u,v,h,u2,v2,h2,r,col,w=r)=>cloud.stroke(pt(u,v,h),pt(u2,v2,h2),r,col,.99,0,w);
    const foot=(u,v)=>{const [x,y]=pt(u,v,0);return height(x,y)-z-.045};
    return {add,line,pt,foot};
  }
  function display(f,u,v,z,type){
    const {add,line}=f;
    add(u,v,z+.022,.27,.18,.044,shade(crate,.74));
    for(const sy of [-1,1])for(const h of [.075,.157])line(u-.38,v+sy*.27,z+h,u+.38,v+sy*.27,z+h,.045,crate,.033);
    for(const sx of [-1,1])for(const h of [.075,.157])line(u+sx*.37,v-.28,z+h,u+sx*.37,v+.28,z+h,.044,pine,.033);
    for(let i=0;i<5;i++)for(let j=0;j<3;j++){
      const uu=u+(i-2)*.131+rand(-.018,.018),vv=v+(j-1)*.142+rand(-.015,.015);
      const h=z+.17+rand(.005,.051),col=goods[type][Math.floor(rand(0,3))],r=rand(.065,.086);
      add(uu,vv,h,type===3?r*1.52:r,type===2?r*1.12:r*.94,r*rand(.83,1.08),shade(col,rand(.85,1.12)),rand(-.45,.45));
      if(type<3&&i%2===0)add(uu+.017,vv,h+r,.022,.011,.014,goods[2][2]);
    }
  }
  function stall(cx,cy,a,index,w,d){
    const f=frame(cx,cy,a),{add,line,foot,pt}=f,col=cloth[index%cloth.length],eave=2.18+.14*(index%3);
    const hx=w*.5,hy=d*.5,ridge=.52+(index%2)*.22;
    const roof=(u,v)=>eave+ridge*(1-Math.abs(v)/hy)-.105*(1-(u/hx)**2)*(.25+.75*(v/hy)**2);
    for(const side of [-1,1]){
      for(const end of [-1,1]){
        const u=(hx-.14)*end,v=(hy-.13)*side;
        line(u,v,foot(u,v),u,v,eave+.025,.051,index%3===0?pine:steel);
        line(u,v,eave-.43,u-end*.48,v,eave,.030,steel);
        const [x,y]=pt(u,v,0);obstacle(x,y,.10,pt(u,v,eave)[2]);
      }
      line(-hx,hy*side,eave,hx,hy*side,eave,.044,wood);
      line(side*hx,-hy,eave,side*hx,0,eave+ridge,.04,pine);
      line(side*hx,0,eave+ridge,side*hx,hy,eave,.04,pine);
    }
    const nx=Math.ceil(w/.148),ny=Math.ceil(d/.15);
    for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++){
      const u=(i/nx-.5)*w,v=(j/ny-.5)*d;
      const stripe=index%3!==2&&Math.floor((i+.4)/(index%2?3:4))%2===0;
      const c=stripe?linen:col;
      add(u,v,roof(u,v),.12,.13,.084,shade(c,rand(.946,1.052)*(v>0?.90:1)));
      if(j===0||j===ny){
        const border=roof(u,v)-.11-.035*Math.cos(i*.93);
        add(u,v,border,.13,.06,.153,shade(c,.84));
      }
    }
    route.rainShelters.push(Object.assign([cx-Math.abs(Math.cos(a))*hx-Math.abs(Math.sin(a))*hy,cy-Math.abs(Math.sin(a))*hx-Math.abs(Math.cos(a))*hy,
      cx+Math.abs(Math.cos(a))*hx+Math.abs(Math.sin(a))*hy,cy+Math.abs(Math.sin(a))*hx+Math.abs(Math.cos(a))*hy,height(cx,cy)+eave+ridge],{openBelow:true}));
    const front=.49*hy;
    for(const u of [-hx+.37,hx-.37])for(const v of [front-.35,front+.35])line(u,v,foot(u,v),u,v,.92,.056,wood);
    for(let u=-hx+.20;u<hx-.16;u+=.20){
      add(u,front,.91,.17,.42,.063,pine);
      add(u,front+.40,.71,.16,.053,.18,shade(col,.79));
    }
    for(let k=0;k<Math.floor((w-.40)/.87);k++)display(f,-hx+.61+k*.89,front,.99,(index+k)%goods.length);
    display(f,-hx+.47,-hy-.12,foot(-hx+.47,-hy-.12)+.12,(index+2)%goods.length);
    if(index%2===0){
      const sy=-hy*.37;for(let i=0;i<3;i++)display(f,hx-.46,sy,.14+i*.20,(index+3)%goods.length);
    }
  }
  // Counters alternate between facing the aisle and the eastern approach.
  const layout=[[486,-118.4,1.37,4.7,2.7],[482.5,-107.2,-2.83,5.0,2.8],[475,-120.0,.22,4.1,2.5],
    [469.3,-107.4,-2.78,4.4,2.6],[459.7,-118.7,.45,5.25,2.7],[451,-107.6,-2.9,4.2,2.8],[445,-119,.29,5.1,3.0]];
  layout.forEach(([x,y,a,w,d],i)=>stall(x,y,a,i,w,d));
  function bench(x,y,a){
    const {line,foot}=frame(x,y,a);
    for(const u of [-.78,.78]){
      line(u,-.19,foot(u,-.19),u,-.19,.47,.055,steel);
      line(u,.19,foot(u,.19),u,.22,.93,.055,steel);
    }
    for(const v of [-.18,.0,.18])line(-1.04,v,.49,1.04,v,.49,.11,wood,.053);
    for(const h of [.72,.88])line(-1.04,.24,h,1.04,.24,h,.095,pine,.061);
  }
  function bicycle(x,y,a,col){
    const {line,add}=frame(x,y,a);
    for(const u of [-.55,.55]){
      for(let j=0;j<26;j++){
        const s=j*TAU/26,t=(j+1)*TAU/26;
        line(u+.32*Math.cos(s),0,.35+.32*Math.sin(s),u+.32*Math.cos(t),0,.35+.32*Math.sin(t),.047,rubber);
        if(j%3===0)line(u,0,.35,u+.30*Math.cos(s),0,.35+.30*Math.sin(s),.013,steel);
      }
    }
    for(const [u,z,v,h] of [[-.55,.35,-.19,.78],[-.55,.35,.04,.32],[.04,.32,-.19,.78],[-.19,.78,.39,.75],
      [.39,.75,.04,.32],[.39,.75,.55,.35],[.39,.75,.38,1.0],[-.19,.78,-.23,.90]])line(u,0,z,v,0,h,.037,col);
    add(-.23,0,.92,.12,.083,.045,rubber);line(.38,-.20,1,.38,.20,1,.027,steel);
  }
  bench(488,-105.9,.05);bench(462.6,-123,.14);
  bicycle(487.6,-106.5,.20,cloth[0]);bicycle(479.4,-106.2,-.26,cloth[1]);
  // Customers and vendors leave the centre of the aisle open to the driver.
  const wear=['577782','aa5a43','caa953','e3d3b0','416b53'].map(rgb);
  for(const [i,[x,y,a,w,d]] of layout.entries()){
    for(let j=0;j<(i%3?1:2);j++){
      const f=frame(x-Math.sin(a)*(j?d*.69:-d*.24)+Math.cos(a)*w*.19,y+Math.cos(a)*(j?d*.69:-d*.24)+Math.sin(a)*w*.19,a);
      const {line,add}=f,col=wear[(i+j)%5],skin=rgb(['ad7859','c29573','986b53'][(i+j)%3]),pants=rgb('575d62');
      for(const leg of [-1,1]){
        const u=.13*leg;
        line(u,0,.87,u+leg*.048,.055*leg,.44,.105,pants);line(u+leg*.048,.055*leg,.44,u,.084*leg,.10,.079,pants);
        add(u,.06+.084*leg,.072,.089,.133,.067,rubber);
      }
      add(0,0,1.15,.22,.149,.30,col);add(0,.01,1.56,.116,.122,.151,skin);add(0,-.013,1.68,.125,.129,.072,shade(wood,.51));
      line(-.19,0,1.32,-.31,.10,1.10,.07,col);line(-.31,.10,1.10,-.27,.31,1.08,.054,skin);
      line(.19,0,1.32,.27,-.015,1.08,.07,col);line(.27,-.015,1.08,.29,.05,.92,.054,skin);
      if(j)add(.30,.055,.78,.13,.071,.15,pine);
    }
  }
}
