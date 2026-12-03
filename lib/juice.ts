import {launchConfetti} from './confetti.ts';
import {playJuice,primeJuiceAudio} from './juice-sound.ts';
import {scorePopText,streakTier,vibrationPattern,type JuiceKind} from './juice-math.ts';

export {primeJuiceAudio};
const reduced=()=>typeof window!=='undefined'&&!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function vibrate(kind:JuiceKind){
 try{if(typeof navigator!=='undefined'&&typeof navigator.vibrate==='function')navigator.vibrate(vibrationPattern(kind));}catch{}
}
function temp(el:HTMLElement,ms:number){document.body.appendChild(el);setTimeout(()=>el.remove(),ms);}
function pop(text:string,tone:'gain'|'big'){
 const el=document.createElement('div');el.className=`juice-pop juice-pop-${tone}`;el.textContent=text;el.setAttribute('aria-hidden','true');temp(el,1500);
}
function flash(){
 const el=document.createElement('div');el.className='juice-flash';el.setAttribute('aria-hidden','true');temp(el,600);
}
function shake(target?:Element|null){
 const el=target??document.querySelector('.guess-row');if(!el)return;
 el.classList.remove('juice-shake');void (el as HTMLElement).offsetWidth;el.classList.add('juice-shake');
 el.classList.add('juice-wrong');
 setTimeout(()=>{el.classList.remove('juice-shake');el.classList.remove('juice-wrong');},650);
}
/** One entry point: confetti, score pop, shake/flash, haptics and sound for a game moment. Safe on the server and without APIs. */
export function juice(kind:JuiceKind,o:{points?:number;streak?:number;target?:Element|null;sound?:boolean;haptics?:boolean}={}){
 if(typeof document==='undefined')return;
 const sound=o.sound!==false;
 if(kind==='correct'){
  if(o.points!==undefined)pop(scorePopText(o.points),'gain');
  launchConfetti({big:false});
  if(sound)playJuice('correct');
  if(o.haptics!==false)vibrate(streakTier(o.streak??0)>0?'streak':'correct');
 }else if(kind==='wrong'){
  shake(o.target);if(!reduced())flash();
  if(sound)playJuice('wrong');if(o.haptics!==false)vibrate('wrong');
 }else if(kind==='win'||kind==='best'){
  launchConfetti({big:true});if(sound)playJuice(kind);if(o.haptics!==false)vibrate(kind);
 }else if(kind==='streak'){if(sound)playJuice('streak');}
}
