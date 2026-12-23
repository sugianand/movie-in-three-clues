import {cinemaSoundKey,parseCinemaSound} from './cinema-sound.ts';
import type {JuiceKind} from './juice-math.ts';

/**
 * One shared WebAudio engine for every game sound (header Sound toggle, Practice, Daily, rooms).
 * Sounds are synthesized, so there are no audio files. A master gain plus a compressor keep the
 * cues clearly audible on laptop and phone speakers without clipping.
 */
export type Note={hz:number;at:number;length:number;type?:OscillatorType;vol?:number};
export type SoundCue=JuiceKind|'tick'|'clue'|'round'|'reveal'|'finish'|'on';

const cues:Record<SoundCue,Note[]>={
 on:[{hz:659.25,at:0,length:.09},{hz:987.77,at:.08,length:.16}],
 round:[{hz:392,at:0,length:.1},{hz:523.25,at:.1,length:.16}],
 clue:[{hz:880,at:0,length:.07,vol:.6},{hz:1318.5,at:.06,length:.1,vol:.45}],
 reveal:[{hz:587.33,at:0,length:.14},{hz:440,at:.13,length:.24}],
 finish:[{hz:392,at:0,length:.12},{hz:523.25,at:.11,length:.12},{hz:659.25,at:.22,length:.12},{hz:783.99,at:.33,length:.3}],
 correct:[{hz:523.25,at:0,length:.1},{hz:659.25,at:.08,length:.1},{hz:783.99,at:.16,length:.1},{hz:1046.5,at:.24,length:.26}],
 wrong:[{hz:220,at:0,length:.14,type:'square',vol:.45},{hz:155.56,at:.12,length:.26,type:'square',vol:.45}],
 streak:[{hz:880,at:0,length:.08},{hz:1174.66,at:.07,length:.18}],
 win:[{hz:523.25,at:0,length:.11},{hz:659.25,at:.1,length:.11},{hz:783.99,at:.2,length:.11},{hz:1046.5,at:.3,length:.11},{hz:1318.5,at:.4,length:.4}],
 best:[{hz:523.25,at:0,length:.11},{hz:659.25,at:.1,length:.11},{hz:783.99,at:.2,length:.11},{hz:1046.5,at:.3,length:.11},{hz:1318.5,at:.4,length:.4}],
 tick:[{hz:740,at:0,length:.05,vol:.35}],
};

let ctx:AudioContext|null=null,master:GainNode|null=null,listening=false;
export const soundEnabled=()=>{try{return parseCinemaSound(localStorage.getItem(cinemaSoundKey));}catch{return false;}};

function engine(){
 try{
  const Ctor=window.AudioContext||(window as typeof window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
  if(!Ctor)return null;
  if(!ctx){
   ctx=new Ctor();
   const comp=ctx.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=4;
   master=ctx.createGain();master.gain.value=.9;master.connect(comp).connect(ctx.destination);
  }
  if(ctx.state==='suspended')void ctx.resume();
  return ctx;
 }catch{return null;}
}

/** The one shared context and its master bus, for the background music. Call only after a tap or key press. */
export function sharedAudio():{ctx:AudioContext;master:GainNode}|null{
 if(typeof window==='undefined')return null;
 const audio=engine();return audio&&master?{ctx:audio,master}:null;
}
let cueListener:((cue:SoundCue|'sting')=>void)|null=null;
/** The music listens here so it can duck under each game cue. */
export function onJuiceCue(listener:((cue:SoundCue|'sting')=>void)|null){cueListener=listener;}

/** Call once on the client; unlocks audio on the first tap or key press so later cues can play. */
export function primeJuiceAudio(){
 if(typeof document==='undefined'||listening)return;listening=true;
 const unlock=()=>{if(soundEnabled())engine();};
 document.addEventListener('pointerdown',unlock,{passive:true});document.addEventListener('keydown',unlock);
}

function schedule(audio:AudioContext,notes:Note[]){
 const start=audio.currentTime+.01;
 for(const n of notes){
  const t=start+n.at,peak=.22*(n.vol??1);
  // Two layered voices (the tone plus a soft octave) sound fuller than a bare sine on small speakers.
  for(const [mult,share] of [[1,1],[2,.25]] as const){
   const o=audio.createOscillator(),g=audio.createGain();
   o.type=n.type??(mult===1?'triangle':'sine');o.frequency.setValueAtTime(n.hz*mult,t);
   g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,peak*share),t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+n.length);
   o.connect(g).connect(master!);o.start(t);o.stop(t+n.length+.03);
  }
 }
}

/** Plays a cue if the Sound toggle is on (or force is set, used by the toggle itself). */
export function playJuice(cue:SoundCue,force=false){
 if(typeof window==='undefined'||(!force&&!soundEnabled()))return;
 const audio=engine();if(!audio||!master)return;
 cueListener?.(cue);
 try{
  if(audio.state==='running')schedule(audio,cues[cue]);
  else void audio.resume().then(()=>schedule(audio,cues[cue])).catch(()=>{});
 }catch{}
}

let grit:AudioBuffer|null=null,gritAt=0;
/** Coin on foil: a short burst of filtered noise, brighter the faster the coin moves (speed runs 0 to 1). */
export function playScratch(speed:number){
 if(typeof window==='undefined'||!soundEnabled())return;
 const now=performance.now();if(now-gritAt<45)return;gritAt=now;
 const audio=engine();if(!audio||!master||audio.state!=='running')return;
 try{
  if(!grit){grit=audio.createBuffer(1,Math.floor(audio.sampleRate*.5),audio.sampleRate);const d=grit.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}
  const src=audio.createBufferSource(),band=audio.createBiquadFilter(),g=audio.createGain(),t=audio.currentTime,v=Math.max(0,Math.min(1,speed));
  src.buffer=grit;band.type='bandpass';band.frequency.value=2400+v*3200;band.Q.value=.8;
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.05+v*.12,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+.09);
  src.connect(band).connect(g).connect(master);src.start(t,Math.random()*.38,.1);
 }catch{}
}

/** Box Office: each crew card that fires plays the next note up, so a long chain sounds like one. */
export function playChain(step:number){
 if(typeof window==='undefined'||!soundEnabled())return;
 const audio=engine();if(!audio||!master||audio.state!=='running')return;
 const scale=[0,2,4,7,9],n=Math.min(14,Math.max(0,step)),hz=392*Math.pow(2,(scale[n%5]+12*Math.floor(n/5))/12);
 try{schedule(audio,[{hz,at:0,length:.12},{hz:hz*1.5,at:.03,length:.1,vol:.35}]);}catch{}
}

/** Director's Cut: a quick swish that falls in pitch, plus a short thud. Every extra poster in one swipe swishes higher. */
export function playSlice(nth=1){
 if(typeof window==='undefined'||!soundEnabled())return;
 const audio=engine();if(!audio||!master||audio.state!=='running')return;
 try{
  if(!grit){grit=audio.createBuffer(1,Math.floor(audio.sampleRate*.5),audio.sampleRate);const d=grit.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}
  const src=audio.createBufferSource(),band=audio.createBiquadFilter(),g=audio.createGain(),t=audio.currentTime,top=5200+Math.min(4,nth)*900;
  src.buffer=grit;band.type='bandpass';band.Q.value=1.4;band.frequency.setValueAtTime(top,t);band.frequency.exponentialRampToValueAtTime(900,t+.16);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.3,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+.18);
  src.connect(band).connect(g).connect(master);src.start(t,Math.random()*.25,.2);
  schedule(audio,[{hz:196*Math.pow(2,Math.min(4,nth-1)*3/12),at:.02,length:.09,vol:.5}]);
 }catch{}
}

/** Claw Machine: the winch going down, the claw snapping shut, a capsule slipping out, and the pile rattling. */
export function playClaw(kind:'down'|'close'|'slip'|'shake'){
 if(typeof window==='undefined'||!soundEnabled())return;
 const audio=engine();if(!audio||!master||audio.state!=='running')return;
 const notes:Record<typeof kind,Note[]>={
  down:Array.from({length:6},(_,i)=>({hz:240-i*16,at:i*.06,length:.07,type:'square' as const,vol:.16})),
  close:[{hz:1180,at:0,length:.04,type:'square',vol:.3},{hz:620,at:.04,length:.07,type:'square',vol:.3}],
  slip:[{hz:520,at:0,length:.12,vol:.6},{hz:390,at:.1,length:.12,vol:.6},{hz:262,at:.2,length:.2,vol:.6}],
  shake:Array.from({length:7},(_,i)=>({hz:300+(i*137)%260,at:i*.045,length:.05,vol:.45})),
 };
 try{schedule(audio,notes[kind]);}catch{}
}

/** Tic Tac Show: two strokes for an X, one long curl for an O, and a rip when a square is stolen. */
export function playMark(kind:'x'|'o'|'steal'){
 if(typeof window==='undefined'||!soundEnabled())return;
 const audio=engine();if(!audio||!master||audio.state!=='running')return;
 const notes:Record<typeof kind,Note[]>={
  x:[{hz:523,at:0,length:.09,vol:.7},{hz:784,at:.13,length:.16,vol:.8}],
  o:[392,494,587,698].map((hz,i)=>({hz,at:i*.06,length:.1,vol:.6})),
  steal:[{hz:880,at:0,length:.05,type:'square',vol:.25},{hz:440,at:.06,length:.05,type:'square',vol:.25},{hz:988,at:.16,length:.22,vol:.8}],
 };
 try{schedule(audio,notes[kind]);}catch{}
}

/** Getting Warmer: the pitch is the temperature, climbing when a guess is warmer than the last one and falling when it is colder. */
export function playHeat(deg:number,by:-1|0|1){
 if(typeof window==='undefined'||!soundEnabled())return;
 const audio=engine();if(!audio||!master||audio.state!=='running')return;
 const top=196*Math.pow(2,Math.max(0,Math.min(100,deg))/100*2.2);
 try{schedule(audio,[[0,-5],[.09,-2],[.18,0]].map(([at,n])=>({hz:top*Math.pow(2,by*n/12),at,length:at===.18?.3:.1,vol:.7})));}catch{}
}

/** Short Fuse: a wooden tick that climbs as the bomb gets nervous, the toss to the next player, and the bang. */
export function playFuse(kind:'tick'|'tock'|'pass'|'boom',mood=0){
 if(typeof window==='undefined'||!soundEnabled())return;
 const audio=engine();if(!audio||!master||audio.state!=='running')return;
 try{
  if(kind!=='boom'){
   const up=1+mood*.22;
   schedule(audio,kind==='pass'?[{hz:392,at:0,length:.07},{hz:587,at:.05,length:.07},{hz:880,at:.1,length:.12,vol:.8}]:[{hz:(kind==='tick'?920:690)*up,at:0,length:.045,type:'square',vol:.16+mood*.07}]);
   return;
  }
  if(!grit){grit=audio.createBuffer(1,Math.floor(audio.sampleRate*.5),audio.sampleRate);const d=grit.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}
  const t=audio.currentTime,src=audio.createBufferSource(),low=audio.createBiquadFilter(),g=audio.createGain(),sub=audio.createOscillator(),sg=audio.createGain();
  src.buffer=grit;src.loop=true;low.type='lowpass';low.frequency.setValueAtTime(5200,t);low.frequency.exponentialRampToValueAtTime(120,t+1.1);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.75,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+1.3);
  sub.type='sine';sub.frequency.setValueAtTime(150,t);sub.frequency.exponentialRampToValueAtTime(34,t+.7);
  sg.gain.setValueAtTime(.0001,t);sg.gain.exponentialRampToValueAtTime(.7,t+.01);sg.gain.exponentialRampToValueAtTime(.0001,t+.9);
  src.connect(low).connect(g).connect(master);sub.connect(sg).connect(master);src.start(t);src.stop(t+1.35);sub.start(t);sub.stop(t+.95);
 }catch{}
}

/** The channel TV: a short hiss of static with a click on the front. `level` runs 0 to 1. */
export function playStatic(level=.5){
 if(typeof window==='undefined'||!soundEnabled())return;
 const audio=engine();if(!audio||!master||audio.state!=='running')return;
 try{
  if(!grit){grit=audio.createBuffer(1,Math.floor(audio.sampleRate*.5),audio.sampleRate);const d=grit.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}
  const src=audio.createBufferSource(),high=audio.createBiquadFilter(),g=audio.createGain(),t=audio.currentTime,v=Math.max(0,Math.min(1,level));
  src.buffer=grit;high.type='highpass';high.frequency.value=1400;
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.02+v*.12,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+.08+v*.16);
  src.connect(high).connect(g).connect(master);src.start(t,Math.random()*.2,.28);
  schedule(audio,[{hz:150,at:0,length:.04,type:'square',vol:.3}]);
 }catch{}
}

/** Star Hop: a rush of air that opens up and falls away, landing on a note that says closer, sideways or further. */
export function playWarp(by:-1|0|1){
 if(typeof window==='undefined'||!soundEnabled())return;
 const audio=engine();if(!audio||!master||audio.state!=='running')return;
 try{
  if(!grit){grit=audio.createBuffer(1,Math.floor(audio.sampleRate*.5),audio.sampleRate);const d=grit.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}
  const src=audio.createBufferSource(),band=audio.createBiquadFilter(),g=audio.createGain(),t=audio.currentTime;
  src.buffer=grit;src.loop=true;band.type='bandpass';band.Q.value=1.1;band.frequency.setValueAtTime(260,t);band.frequency.exponentialRampToValueAtTime(3600,t+.3);band.frequency.exponentialRampToValueAtTime(420,t+.62);
  g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.34,t+.28);g.gain.exponentialRampToValueAtTime(.0001,t+.64);
  src.connect(band).connect(g).connect(master);src.start(t);src.stop(t+.66);
  const land=by>0?[523.25,783.99,1046.5]:by<0?[392,311.13,233.08]:[440,440];
  schedule(audio,land.map((hz,i)=>({hz,at:.4+i*.08,length:i===land.length-1?.26:.1,vol:.75})));
 }catch{}
}

/** Hot Takes: a poster slams down. `heat` runs 0 (first round) to 1 (the final), and a synthesized crowd gets louder with it. */
export function playSlam(heat:number){
 if(typeof window==='undefined'||!soundEnabled())return;
 const audio=engine();if(!audio||!master||audio.state!=='running')return;
 try{
  if(!grit){grit=audio.createBuffer(1,Math.floor(audio.sampleRate*.5),audio.sampleRate);const d=grit.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}
  const t=audio.currentTime,v=Math.max(0,Math.min(1,heat)),long=.5+v*1.1;
  const thud=audio.createOscillator(),tg=audio.createGain();
  thud.frequency.setValueAtTime(170,t);thud.frequency.exponentialRampToValueAtTime(42,t+.2);tg.gain.setValueAtTime(.5,t);tg.gain.exponentialRampToValueAtTime(.0001,t+.28);
  thud.connect(tg).connect(master);thud.start(t);thud.stop(t+.3);
  for(const [hz,q] of [[620,1.3],[1250,2],[2300,2.4]] as const){
   const src=audio.createBufferSource(),band=audio.createBiquadFilter(),g=audio.createGain();
   src.buffer=grit;src.loop=true;src.playbackRate.value=.8+hz/9000;band.type='bandpass';band.Q.value=q;band.frequency.setValueAtTime(hz*.8,t);band.frequency.linearRampToValueAtTime(hz*1.15,t+long*.4);
   g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.03+v*.13,t+.12+v*.1);g.gain.exponentialRampToValueAtTime(.0001,t+long);
   src.connect(band).connect(g).connect(master);src.start(t);src.stop(t+long+.02);
  }
 }catch{}
}

/** Jump Cut: short stings between cuts, all played quicker as the run speeds up. */
export function playSting(kind:'clean'|'blooper'|'faster'|'boss',speed=1){
 if(typeof window==='undefined'||!soundEnabled())return;
 const audio=engine();if(!audio||!master||audio.state!=='running')return;
 const tunes:Record<typeof kind,readonly (readonly [hz:number,at:number,length:number])[]>={
  clean:[[523.25,0,.09],[659.25,.1,.09],[783.99,.2,.09],[1046.5,.3,.2]],
  blooper:[[392,0,.14],[369.99,.15,.14],[349.23,.3,.14],[233.08,.45,.34]],
  faster:[[392,0,.07],[523.25,.08,.07],[659.25,.16,.07],[783.99,.24,.07],[1046.5,.32,.07],[1318.5,.4,.24]],
  boss:[[110,0,.24],[110,.26,.12],[130.81,.4,.24],[103.83,.66,.5]],
 };
 cueListener?.('sting');
 try{schedule(audio,tunes[kind].map(([hz,at,length])=>({hz,at:at/speed,length:length/speed,type:kind==='blooper'||kind==='boss'?'square' as const:undefined,vol:kind==='boss'?.5:.6})));}catch{}
}
/** Jump Cut: a bass and hat loop under one cut. It climbs in the last second, and the function it returns cuts it dead. */
export function playGroove(ms:number,speed:number,tune:number):()=>void{
 if(typeof window==='undefined'||!soundEnabled())return()=>{};
 const audio=engine();if(!audio||!master||audio.state!=='running')return()=>{};
 try{
  if(!grit){grit=audio.createBuffer(1,Math.floor(audio.sampleRate*.5),audio.sampleRate);const d=grit.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}
  const out=audio.createGain(),t0=audio.currentTime+.02,step=.17/speed,n=Math.min(160,Math.floor(ms/1000/step)),riff=[[0,0,7,0,10,0,7,5],[0,7,0,3,0,7,12,10],[0,0,12,0,5,0,3,5]][tune%3];
  out.gain.value=.55;out.connect(master);
  for(let i=0;i<n;i++){
   const t=t0+i*step,late=i>=n-6,o=audio.createOscillator(),g=audio.createGain();
   o.type='square';o.frequency.value=98*Math.pow(2,(riff[i%8]+(late?i-n+18:0))/12);
   g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(late?.14:.1,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+step*.85);o.connect(g).connect(out);o.start(t);o.stop(t+step);
   if(i%2||late){const s=audio.createBufferSource(),h=audio.createBiquadFilter(),v=audio.createGain();s.buffer=grit;h.type='highpass';h.frequency.value=6500;v.gain.setValueAtTime(i%4===2?.09:.05,t);v.gain.exponentialRampToValueAtTime(.0001,t+.04);s.connect(h).connect(v).connect(out);s.start(t,.1,.05);}
  }
  return()=>{try{out.gain.cancelScheduledValues(audio.currentTime);out.gain.setTargetAtTime(0,audio.currentTime,.012);setTimeout(()=>out.disconnect(),120);}catch{}};
 }catch{return()=>{};}
}
