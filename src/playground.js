// Meteors that fall ahead of the car over about six seconds: where (metres ahead, metres
// to the right) and when (seconds after the start). No more than four are ever on their
// way or in their shock (meteor.js recentLimit): a fifth waits for the first to settle.
const showerPlan=[[150,-28,0],[92,36,1],[176,14,1.95],[68,-40,3],[124,30,4],[54,-10,4.95],[104,46,5.95]];
// meteors: makeMeteors(...) of the game. count: how many fall (5 to 7).
export function makeMeteorShower(meteors,{count=6,lead=1.3}={}){
  let from=0,next=showerPlan.length;
  return {
    get active(){return next<count},
    // Starts a shower at time `now` (seconds, the meteors' clock). False while one is falling.
    start(now){
      if(next<count)return false;
      from=now;next=0;
      return true;
    },
    // Every frame: drops the meteors that are due, ahead of where the car will be when they land.
    step(vehicle,now){
      while(next<count&&now-from>=showerPlan[next][2]){
        const [ahead,side]=showerPlan[next],fx=Math.sin(vehicle.angle),fy=Math.cos(vehicle.angle);
        const far=ahead+Math.max(0,vehicle.speed??0)*lead;
        let done='water';
        // Into the sea none falls: the place is tried on the other side, then nearer.
        for(const [d,l] of [[far,side],[far,-side],[.6*far,0]]){
          done=meteors.dropAt(vehicle.x+fx*d+fy*l,vehicle.y+fy*d-fx*l,now,fx,fy,undefined,vehicle.eyeHeight);
          if(done!=='water')break;
        }
        if(done==='busy')return;
        next++;
      }
    },
    stop(){next=showerPlan.length},
  };
}

// One open disclosure at a time. Keyboard and pointer share the same buttons.
export function setupPlayground(bar=document.getElementById('playground')){
  let active=null;
  function close(focus=false){
    if(!active)return;
    const {trigger,panel}=active;
    trigger.setAttribute('aria-expanded','false');
    panel.hidden=true;active=null;
    if(focus)trigger.focus({preventScroll:true});
  }
  for(const picker of bar.querySelectorAll('.picker')){
    const trigger=picker.querySelector('.trigger'),panel=picker.querySelector('.choices');
    trigger.onclick=()=>{
      const opening=panel.hidden;
      close();
      if(opening){
        panel.hidden=false;trigger.setAttribute('aria-expanded','true');
        active={picker,trigger,panel};
      }
    };
    picker.addEventListener('keydown',e=>{
      if(!['ArrowDown','ArrowUp'].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
      if(panel.hidden)trigger.click();
      const buttons=[...panel.querySelectorAll('button:enabled')],index=buttons.indexOf(e.target);
      const next=e.key==='ArrowDown'?index+1:index<=0?buttons.length-1:index-1;
      buttons[next%buttons.length]?.focus();
    });
    panel.addEventListener('click',e=>{
      if(e.target.closest('button'))close(panel.contains(document.activeElement));
    });
  }
  document.addEventListener('pointerdown',e=>{if(active&&!active.picker.contains(e.target))close()});
  document.addEventListener('focusin',e=>{if(active&&!active.picker.contains(e.target))close()});
  const keys=new Map();
  for(const button of bar.querySelectorAll('button[data-key]')){
    const code=button.dataset.key,kbd=document.createElement('kbd');
    kbd.textContent=code.replace(/^(Key|Digit)/,'');
    button.setAttribute('aria-keyshortcuts',kbd.textContent);
    button.append(kbd);keys.set(code,button);
  }
  addEventListener('keydown',e=>{
    if(e.code==='Escape'&&active){close(true);return}
    const button=keys.get(e.code);
    if(!button||e.repeat||e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]'))return;
    if(!e.target.matches?.('input, select, textarea'))button.click();
  });
  return {close};
}

// A button shows the current choice even when the list is closed.
export function setupChoice(name,initial,change){
  const trigger=document.getElementById(name+'-toggle'),panel=document.getElementById(name+'-panel');
  const buttons=panel.querySelectorAll('button[data-'+name+']');
  function select(value){
    for(const button of buttons){
      const on=button.dataset[name]===value;
      button.setAttribute('aria-pressed',String(on));
      if(!on)continue;
      trigger.querySelector('use').setAttribute('href',button.querySelector('use').getAttribute('href'));
      trigger.querySelector('span').textContent=button.textContent;
      trigger.setAttribute('aria-label',trigger.title+' · '+button.textContent);
    }
    change(value);
  }
  for(const button of buttons)button.onclick=()=>select(button.dataset[name]);
  select(initial);
  return select;
}
