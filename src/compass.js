// The compass rose of the HUD (#compass): an SVG card that turns with the camera so
// that its N points to the world's north (+y; east is +x), a fixed marker at the top
// for the view direction, the heading in degrees and its 16-point abbreviation, and
// a small arrow for the wind. Each frame sets one CSS variable (--yaw); the text is
// only rewritten when the rounded value changes.
import {cumulusWind} from './water-air.js';
import {rainWind,snowWind} from './weather.js';
import {tornadoWind} from './supercell.js';

const points=['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
export const bearingName=deg=>points[Math.round(((deg%360)+360)%360/22.5)%16];
// Compass bearing (0 north, 90 east) of a world vector.
export const bearing=(x,y)=>(Math.atan2(x,y)*180/Math.PI+360)%360;

// The wind the player sees: near the tornado foot its swirl (while the supercell is on),
// in a thunderstorm the slant of the rain, in snow the drift of the flakes, otherwise
// the wind that moves the clouds. Returns the direction it blows to, in world x/y.
// foot: where the tornado stands now (storm-track.js; its birthplace when not given).
export function windAt(weather,supercell,x,y,foot){
  if(supercell){const w=tornadoWind(x,y,foot);if(Math.hypot(w[0],w[1])>.3)return {to:w,source:'tornado'}}
  if(weather==='storm')return {to:rainWind,source:'rain'};
  if(weather==='snow')return {to:snowWind,source:'snow'};
  return {to:cumulusWind,source:'clouds'};
}

function roseSVG(){
  const parts=[];
  for(let d=0;d<360;d+=5){
    const major=d%90===0,mid=d%45===0,minor=d%15!==0;
    const inner=major?39:mid?41:minor?44.5:42.5;
    parts.push(`<line class="${d===0?'tick north':major||mid?'tick major':minor?'tick minor':'tick'}" x1="0" y1="-46.5" x2="0" y2="${-inner}" transform="rotate(${d})"/>`);
  }
  const letter=(name,d,r,cls)=>{
    const a=d*Math.PI/180,x=(Math.sin(a)*r).toFixed(2),y=(-Math.cos(a)*r).toFixed(2);
    return `<g transform="translate(${x} ${y})"><text class="${cls}">${name}</text></g>`;
  };
  ['N','E','S','W'].forEach((n,i)=>parts.push(letter(n,i*90,31.5,n==='N'?'cardinal north':'cardinal')));
  ['NE','SE','SW','NW'].forEach((n,i)=>parts.push(letter(n,45+i*90,32.5,'ordinal')));
  return `<svg viewBox="-50 -50 100 100" aria-hidden="true">
<circle class="rose-disc" r="48.5"/><circle class="rose-ring" r="46.5"/>
<g class="rose-card">${parts.join('')}
<g class="rose-wind" style="display:none"><path class="wind-head" d="M0 -26.8 3.2 -21.4 0 -22.7 -3.2 -21.4Z"/><path class="wind-tail" d="M0 21.4V25.6M-1.9 26.2 0 24 1.9 26.2"/></g></g>
<circle class="rose-hub" r="19.5"/>
<path class="rose-marker" d="M-4.6 -49.5H4.6L0 -40.5Z"/>
<text class="rose-degrees" y="1.5">—</text><text class="rose-point" y="11"></text>
</svg>`;
}

export function makeCompass(root){
  if(!root)return {update(){},wind(){}};
  root.innerHTML=roseSVG();
  const degrees=root.querySelector('.rose-degrees'),point=root.querySelector('.rose-point');
  const windGroup=root.querySelector('.rose-wind');
  let shownYaw=NaN,shownDegrees=-1,shownWind='',windLabel='';
  function label(deg){root.setAttribute('aria-label','Compass: heading '+deg+'° '+bearingName(deg)+windLabel)}
  return {
    // yaw: compass bearing of the camera's view in degrees (0 north, 90 east).
    update(yaw){
      const fine=Math.round(yaw*10)/10;
      if(fine!==shownYaw){root.style.setProperty('--yaw',fine+'deg');shownYaw=fine}
      const deg=Math.round(yaw)%360;
      if(deg!==shownDegrees){
        degrees.textContent=String(deg).padStart(3,'0')+'°';point.textContent=bearingName(deg);
        shownDegrees=deg;label(deg);root.hidden=false;
      }
    },
    // to: the world direction the wind blows to; the arrow points that way on the card.
    wind({to,source}){
      const towards=Math.round(bearing(to[0],to[1])),key=towards+source;
      if(key===shownWind)return;
      shownWind=key;windGroup.style.display='';
      windGroup.setAttribute('transform','rotate('+towards+')');
      windGroup.dataset.source=source;
      windLabel=' · wind from '+bearingName(towards+180)+(source==='tornado'?' (tornado)':'');
      if(shownDegrees>=0)label(shownDegrees);
    }
  };
}
