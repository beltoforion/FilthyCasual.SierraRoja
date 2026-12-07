// The playground bar over the scene: the weather on the left, the forces on the right.
//
// The bar itself is plain HTML (index.html, #playground). This module gives it what the
// markup cannot: a tooltip for each button that says what is special about it, with its
// key; the keys of buttons that name one (data-key); a menu the bar folds into where the
// window is narrow; the place of the wind rose below it; and a hint for the first visit.
//
// A NEW FORCE is two lines:
//   index.html, in the Forces group before #reset-environment:
//     <button id="fire" type="button" data-key="KeyF" title="What makes it special, in one sentence">Fire</button>
//   main.js, with the other handlers of the bar:
//     el('fire').onclick=startFire;
// data-key (a KeyboardEvent.code such as KeyF) is optional: the key then presses the button
// and is shown on it. Nothing else has to be touched: the tooltip, the wrapping and the
// menu take the button as it comes. A button that can be on or off sets aria-pressed.
//
// Also here: the meteor shower (makeMeteorShower), a force made of the meteor system as it is.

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
          done=meteors.dropAt(vehicle.x+fx*d+fy*l,vehicle.y+fy*d-fx*l,now,fx,fy);
          if(done!=='water')break;
        }
        if(done==='busy')return;
        next++;
      }
    },
    stop(){next=showerPlan.length},
  };
}

const store={
  get(key){try{return globalThis.localStorage?.getItem(key)??null}catch{return null}},
  set(key,value){try{globalThis.localStorage?.setItem(key,value)}catch{}},
};
const keyName=code=>code.replace(/^Key|^Digit/,'');

// Sets up the bar. bar: #playground; stage: the element it lies in; loading: the progress
// element of the start (the hint waits until it has gone).
export function setupPlayground({bar=document.getElementById('playground'),stage=bar?.parentElement,loading=document.getElementById('loading'),hintKey='splatdrive-hint-forces'}={}){
  if(!bar)return null;
  const toggle=bar.querySelector('.play-toggle'),panel=bar.querySelector('.play-panel'),hint=document.getElementById('play-hint');
  const buttons=[...panel.querySelectorAll('button')];
  // Tooltips: the title becomes a tooltip of the bar's own (the browser's would come late,
  // small and without the key); the name for screen readers stays.
  const tip=document.createElement('div');
  tip.className='play-tip';tip.setAttribute('role','tooltip');tip.id='play-tip';tip.hidden=true;
  stage.append(tip);
  for(const button of buttons){
    if(button.dataset.key&&!button.querySelector('kbd')){
      const kbd=document.createElement('kbd');kbd.textContent=keyName(button.dataset.key);button.append(' ',kbd);
    }
    if(button.title){button.dataset.tip=button.title;button.removeAttribute('title');button.setAttribute('aria-describedby','play-tip')}
  }
  let tipFor=null;
  function showTip(button){
    if(!button?.dataset.tip){hideTip();return}
    tipFor=button;
    const key=button.querySelector('kbd')?.textContent;
    tip.textContent=button.dataset.tip;
    if(key){const kbd=document.createElement('kbd');kbd.textContent=key;tip.append(' ',kbd)}
    tip.hidden=false;
    // Under the button, inside the stage.
    const b=button.getBoundingClientRect(),s=stage.getBoundingClientRect(),w=tip.offsetWidth;
    const left=Math.min(s.width-w-10,Math.max(10,b.left-s.left+b.width/2-w/2));
    tip.style.left=left+'px';tip.style.top=(b.bottom-s.top+9)+'px';
    tip.style.setProperty('--arrow',(b.left-s.left+b.width/2-left)+'px');
  }
  function hideTip(){tipFor=null;tip.hidden=true}
  panel.addEventListener('pointerover',e=>{const b=e.target.closest?.('button');if(b)showTip(b)});
  panel.addEventListener('pointerout',e=>{if(e.target.closest?.('button')===tipFor&&!tipFor?.contains(e.relatedTarget))hideTip()});
  panel.addEventListener('focusin',e=>{if(e.target.matches?.('button:focus-visible'))showTip(e.target)});
  panel.addEventListener('focusout',hideTip);
  // Keys of the buttons that name one: the key presses the button. Not while typing, in a
  // dialog, with a modifier, or held down.
  const keys=new Map(buttons.filter(b=>b.dataset.key).map(b=>[b.dataset.key,b]));
  addEventListener('keydown',e=>{
    const button=keys.get(e.code);
    if(!button||e.repeat||e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]'))return;
    if(e.target?.matches?.('input, select, textarea'))return;
    button.click();
  });
  // The menu: where the window is narrow the bar is one button that opens the panel (the
  // style sheet decides when; here only open and shut).
  const open=on=>{bar.classList.toggle('open',on);toggle.setAttribute('aria-expanded',String(on));if(!on)hideTip()};
  toggle.onclick=()=>open(!bar.classList.contains('open'));
  addEventListener('pointerdown',e=>{if(bar.classList.contains('open')&&!bar.contains(e.target))open(false)});
  addEventListener('keydown',e=>{if(e.code==='Escape'&&bar.classList.contains('open')){open(false);toggle.focus()}});
  // The wind rose lies below the bar, however many rows it has: its lower edge as --play-bottom.
  const measure=()=>{
    const folded=getComputedStyle(toggle).display!=='none';
    // With the menu open the rose stays where it is (under the menu's button); the hint counts.
    const box=(folded&&bar.classList.contains('open')?toggle:bar).getBoundingClientRect(),s=stage.getBoundingClientRect();
    if(box.height)stage.style.setProperty('--play-bottom',Math.round(box.bottom-s.top)+'px');
    if(!folded&&bar.classList.contains('open'))open(false);
  };
  if(globalThis.ResizeObserver)new ResizeObserver(measure).observe(bar);
  addEventListener('resize',measure);measure();
  // The hint of the first visit: one line under the bar once the world stands, until it is
  // closed or a force is used; never again after that.
  function dismiss(){
    if(!hint||hint.hidden)return;
    hint.hidden=true;store.set(hintKey,'1');
  }
  if(hint&&store.get(hintKey)===null){
    const show=()=>{
      if(store.get(hintKey)!==null)return;
      const count=Number((document.getElementById('splats')?.textContent??'').replace(/\D/g,''));
      const number=hint.querySelector('[data-splats]');
      if(number&&count>=1e6)number.textContent=Math.round(count/1e6)+' million';
      hint.hidden=false;
    };
    const wait=()=>setTimeout(show,4200);
    if(!loading||loading.hidden)wait();
    else{
      const gone=new MutationObserver(()=>{if(loading.hidden){gone.disconnect();wait()}});
      gone.observe(loading,{attributes:true,attributeFilter:['hidden']});
    }
    hint.querySelector('button')?.addEventListener('click',dismiss);
    bar.querySelector('.play-forces')?.addEventListener('click',e=>{if(e.target.closest('button'))dismiss()});
  }
  return {open,dismiss,measure};
}
