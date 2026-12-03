import {cinemaSoundKey,parseCinemaSound} from './cinema-sound.ts';
import type {JuiceKind} from './juice-math.ts';
type Note={hz:number;at:number;length:number;type?:OscillatorType;vol?:number};
const cues:Record<JuiceKind|'tick',Note[]>={
 correct:[{hz:523.25,at:0,length:.09},{hz:659.25,at:.08,length:.09},{hz:783.99,at:.16,length:.09},{hz:1046.5,at:.24,length:.2}],
 wrong:[{hz:196,at:0,length:.12,type:'square',vol:.03},{hz:146.83,at:.1,length:.2,type:'square',vol:.03}],
 streak:[{hz:880,at:0,length:.07},{hz:1174.66,at:.07,length:.14}],
 win:[{hz:523.25,at:0,length:.1},{hz:659.25,at:.1,length:.1},{hz:783.99,at:.2,length:.1},{hz:1046.5,at:.3,length:.1},{hz:1318.5,at:.4,length:.3}],
 best:[{hz:523.25,at:0,length:.1},{hz:659.25,at:.1,length:.1},{hz:783.99,at:.2,length:.1},{hz:1046.5,at:.3,length:.1},{hz:1318.5,at:.4,length:.3}],
 tick:[{hz:740,at:0,length:.05,vol:.025}],
};
let ctx:AudioContext|null=null,listening=false;
const enabled=()=>{try{return parseCinemaSound(localStorage.getItem(cinemaSoundKey));}catch{return false;}};
function arm(){
 try{
  const Ctor=window.AudioContext||(window as typeof window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
  if(!Ctor)return null;ctx??=new Ctor();if(ctx.state==='suspended')void ctx.resume();return ctx;
 }catch{return null;}
}
/** Call once on the client; unlocks audio on the first gesture so later (async) cues can play. */
export function primeJuiceAudio(){
 if(typeof document==='undefined'||listening)return;listening=true;
 const unlock=()=>{if(enabled())arm();};
 document.addEventListener('pointerdown',unlock,{passive:true});document.addEventListener('keydown',unlock);
}
/** Synthesized WebAudio blips. Silent unless the header Sound toggle is on. */
export function playJuice(cue:JuiceKind|'tick'){
 if(typeof window==='undefined'||!enabled())return;
 const audio=arm();if(!audio||audio.state!=='running')return;
 try{
  const start=audio.currentTime+.01;
  for(const n of cues[cue]){const o=audio.createOscillator(),g=audio.createGain(),t=start+n.at;
   o.type=n.type??'sine';o.frequency.setValueAtTime(n.hz,t);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(n.vol??.05,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+n.length);
   o.connect(g).connect(audio.destination);o.start(t);o.stop(t+n.length+.02);}
 }catch{}
}
