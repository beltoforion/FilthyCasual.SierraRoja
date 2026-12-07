// The flight instruments of the HUD: a small artificial horizon and the readouts a pilot
// flies by (height above the ground and above the sea, vertical speed, throttle, flaps)
// with the stall, terrain, ceiling and turn-back warnings. Built once into the given
// element; update(vehicle) only sets attributes and texts.
const ns='http://www.w3.org/2000/svg';
const svg=(tag,attributes={},parent=null)=>{
  const node=document.createElementNS(ns,tag);
  for(const [k,v] of Object.entries(attributes))node.setAttribute(k,v);
  parent?.append(node);
  return node;
};
const warnings={STALL:'STALL',TERRAIN:'TERRAIN · PULL UP',CEILING:'CEILING',['TURN BACK']:'WORLD’S EDGE · TURN BACK'};

export function makeFlightPanel(root){
  root.replaceChildren();
  // The horizon: sky and ground behind a round window, turned by the bank and shifted by
  // the pitch (2.2 units per degree); the plane's own mark stands still in the middle.
  const dial=svg('svg',{viewBox:'-50 -50 100 100',class:'horizon','aria-hidden':'true'},root);
  const clip=svg('clipPath',{id:'horizon-window'},dial);svg('circle',{r:44},clip);
  const windowed=svg('g',{'clip-path':'url(#horizon-window)'},dial);
  const world=svg('g',{},windowed);
  svg('rect',{x:-150,y:-300,width:300,height:300,class:'horizon-sky'},world);
  svg('rect',{x:-150,y:0,width:300,height:300,class:'horizon-ground'},world);
  svg('line',{x1:-150,x2:150,y1:0,y2:0,class:'horizon-line'},world);
  for(const degrees of [-20,-10,10,20]){
    const y=-2.2*degrees,half=degrees%20?9:15;
    svg('line',{x1:-half,x2:half,y1:y,y2:y,class:'horizon-rung'},world);
  }
  svg('circle',{r:44,class:'horizon-rim'},dial);
  // The bank scale on the rim: marks at 0, 30 and 60 degrees, and a pointer that turns with the horizon.
  for(const degrees of [-60,-30,0,30,60]){
    const a=degrees*Math.PI/180,s=Math.sin(a),c=-Math.cos(a);
    svg('line',{x1:44*s,y1:44*c,x2:(degrees?39:36)*s,y2:(degrees?39:36)*c,class:'horizon-tick'},dial);
  }
  const pointer=svg('path',{d:'M0-35 3.2-28.5H-3.2Z',class:'horizon-pointer'},dial);
  svg('path',{d:'M-26 0H-9L0 6.5 9 0H26',class:'horizon-plane'},dial);
  svg('circle',{r:1.6,class:'horizon-dot'},dial);
  const cell=(label,unit)=>{
    const row=document.createElement('div'),name=document.createElement('small'),value=document.createElement('b'),tail=document.createElement('i');
    name.textContent=label;tail.textContent=unit;row.append(name,value,tail);list.append(row);
    return value;
  };
  const list=document.createElement('div');list.className='flight-values';root.append(list);
  const height=cell('ALT','m AGL'),sea=cell('MSL','m'),climb=cell('V/S','m/s'),throttle=cell('THR','%'),flaps=cell('FLAPS','');
  const warn=document.createElement('strong');warn.className='flight-warn';warn.setAttribute('role','alert');root.append(warn);
  let shown='';
  return {
    update(v){
      const pitch=(v.attitude??0)*180/Math.PI,bank=(v.bank??0)*180/Math.PI;
      world.setAttribute('transform',`rotate(${(-bank).toFixed(1)}) translate(0 ${(2.2*Math.max(-28,Math.min(28,pitch))).toFixed(1)})`);
      pointer.setAttribute('transform',`rotate(${(-bank).toFixed(1)})`);
      height.textContent=String(Math.round(Math.max(0,v.agl??0)));
      sea.textContent=String(Math.round(v.cgz??v.z));
      const rate=v.airborne?v.climb??0:0;
      climb.textContent=(rate<-.05?'−':'+')+Math.abs(rate).toFixed(1);
      throttle.textContent=String(Math.round(100*(v.throttle??0)));
      flaps.textContent=(v.flaps??0)>.5?'DOWN':(v.flaps??0)>.02?'…':'UP';
      const text=warnings[v.warn]??'';
      if(text!==shown){shown=text;warn.textContent=text;warn.dataset.kind=v.warn||''}
    },
  };
}
