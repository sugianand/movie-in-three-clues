import {beatTime,bdPhrase,type BdTrack,type BdTrackId} from './beat.ts';

/*
 * The Beat Drop band. Every track is written here as drum steps and chords and played with Web Audio, so there are no
 * audio files and nothing borrowed from a real song. Music comes in four layers, and the player's combo decides how many
 * are playing. The same object is the game's clock: the notes on screen follow what is coming out of the speakers.
 */
type Song={
 /** Four chords a phrase, one a bar, as MIDI notes from the bottom up. The last note of each is the top of the tune. */
 chords:readonly (readonly number[])[];
 /** Sixteen steps to a bar. Upper case is louder. */
 kick:string;snare:string;hat:string;bass:string;keys:string;lead:string;
 /** Scale steps for the lead, read in order over two bars. */
 tune:readonly number[];
 voice:'soft'|'saw'|'pluck'|'hard';
};
const songs:Record<BdTrackId,Song>={
 late:{voice:'soft',chords:[[53,57,60,64],[52,55,59,62],[50,53,57,60],[48,52,55,59]],kick:'X.....x.x.X.....',snare:'....X.......X..x',hat:'x.x.x.x.x.x.x.x.',bass:'X.....x...x.....',keys:'X.......x.......',lead:'x...x.x...x.x...',tune:[12,9,7,4,7,9,12,14,12,7]},
 neon:{voice:'saw',chords:[[57,60,64,69],[53,57,60,65],[48,52,55,60],[52,55,59,64]],kick:'X...X...X...X...',snare:'....X.......X...',hat:'..x...x...x...x.',bass:'x.xxx.xxx.xxx.xx',keys:'x.x.x.x.x.x.x.x.',lead:'x.....x...x.x...',tune:[12,15,12,10,7,10,12,15]},
 dhol:{voice:'pluck',chords:[[50,57,62,66],[50,57,62,66],[51,55,58,63],[50,57,62,66]],kick:'X.....x.X.x.....',snare:'..xxx...X.x.x.x.',hat:'x...x...x...x...',bass:'X.....x.x.x.....',keys:'..x...x...x...x.',lead:'x.x.x...x.x.x.x.',tune:[12,13,16,13,12,10,12,13,16,17,16,13]},
 chase:{voice:'hard',chords:[[50,53,57,62],[46,50,53,58],[53,57,60,65],[48,52,55,60]],kick:'X.........X.....',snare:'....X..x.x..X...',hat:'x.xxx.x.x.xxx.x.',bass:'X..x..x...X..x..',keys:'x..x..x.x..x..x.',lead:'x.xx..x.x...x.x.',tune:[12,15,19,15,12,10,7,10]},
};
const hz=(midi:number)=>440*Math.pow(2,(midi-69)/12);

export type BeatMusic={
 /** Seconds into the track at `now` (a performance.now or event timestamp). Negative during the count-in. */
 at:(now?:number)=>number;
 layers:(n:number)=>void;pluck:(lane:number,good:boolean)=>void;stray:()=>void;
 /** The drop landed: a big hit, or a tape stop for a wrong call. `when` is in track seconds. */
 drop:(right:boolean)=>void;
 mute:(on:boolean)=>void;pause:()=>void;resume:()=>Promise<void>;finish:()=>void;stop:()=>void;
};
/** Call from a tap or key press, or the browser keeps it silent. Without Web Audio the clock still runs and the game plays on in silence. */
export function startMusic(track:BdTrack,o:{muted:boolean;layers?:number;leadBeats?:number;riser?:boolean}):BeatMusic{
 const song=songs[track.id],lead=(o.leadBeats??0)*60/track.bpm;
 let ctx:AudioContext|null=null;
 try{const Ctor=window.AudioContext||(window as typeof window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;if(Ctor)ctx=new Ctor({latencyHint:'interactive'});}catch{}
 if(ctx?.state==='suspended')void ctx.resume().catch(()=>{});

 /* ---------- Clock: the page clock, steered by the audio clock once that is running ---------- */
 const open=.12;                                                 // track time 0 sits this long after the start, plus the count-in
 const zero=(ctx?.currentTime??0)+open+lead;                     // audio time of track second 0
 let base=performance.now()+(open+lead)*1000,held:number|null=null,done=false,steered=false;
 const raw=(now:number)=>held??(now-base)/1000;
 function steer(){
  if(!ctx||ctx.state!=='running'||held!==null)return;
  const real=ctx.currentTime-zero-(ctx.outputLatency||ctx.baseLatency||0),off=real-raw(performance.now());
  if(!steered&&ctx.currentTime===0)return;
  // The first reading, or a jump (a phone call, a sleepy tab), snaps. After that it only leans, so the notes never stutter.
  base-=off*1000*(!steered||Math.abs(off)>.06?1:.06);steered=true;
 }

 /* ---------- The desk ---------- */
 const out=ctx?.createGain(),comp=ctx?.createDynamicsCompressor(),ceiling=ctx?.createDynamicsCompressor(),tone=ctx?.createBiquadFilter(),pump=ctx?.createGain(),echo=ctx?.createDelay(1),echoBack=ctx?.createGain();
 let noise:AudioBuffer|null=null;
 if(ctx&&out&&comp&&ceiling&&tone&&pump&&echo&&echoBack){
  out.gain.value=o.muted?0:1.05;comp.threshold.value=-18;comp.ratio.value=4;
  ceiling.threshold.value=-5;ceiling.knee.value=2;ceiling.ratio.value=20;ceiling.attack.value=.001;ceiling.release.value=.09;
  tone.type='lowpass';tone.frequency.value=18000;
  pump.connect(tone);echo.delayTime.value=60/track.bpm*.75;echoBack.gain.value=.28;echo.connect(echoBack).connect(echo);echo.connect(tone);
  tone.connect(comp).connect(ceiling).connect(out).connect(ctx.destination);
  noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
 }
 function env(t:number,peak:number,length:number,to:AudioNode,attack=.004){
  const g=ctx!.createGain();g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,peak),t+attack);g.gain.exponentialRampToValueAtTime(.0001,t+Math.max(attack+.01,length));g.connect(to);return g;
 }
 function osc(type:OscillatorType,f:number,t:number,length:number,to:AudioNode,slide?:number,detune=0){
  const v=ctx!.createOscillator();v.type=type;v.frequency.setValueAtTime(f,t);if(slide)v.frequency.exponentialRampToValueAtTime(slide,t+length*.7);v.detune.value=detune;v.connect(to);v.start(t);v.stop(t+length+.03);
 }
 function hiss(t:number,length:number,peak:number,type:BiquadFilterType,f:number,q=.8,to:AudioNode=tone!){
  const s=ctx!.createBufferSource(),b=ctx!.createBiquadFilter();s.buffer=noise;b.type=type;b.frequency.value=f;b.Q.value=q;s.connect(b).connect(env(t,peak,length,to));s.start(t,Math.random()*.5,length+.03);
 }
 function soft(type:OscillatorType,f:number,t:number,length:number,peak:number,cut:number,to:AudioNode,spread=0,attack=.004){
  const lp=ctx!.createBiquadFilter();lp.type='lowpass';lp.frequency.setValueAtTime(cut,t);lp.frequency.exponentialRampToValueAtTime(Math.max(120,cut*.35),t+length);lp.Q.value=2;lp.connect(env(t,peak,length,to,attack));
  osc(type,f,t,length,lp,undefined,-spread);if(spread)osc(type,f,t,length,lp,undefined,spread);
 }

 /* ---------- The players ---------- */
 const beatLen=60/track.bpm,v=song.voice;
 function kick(t:number,loud:boolean){
  osc('sine',v==='soft'?118:165,t,.26,env(t,loud?.95:.6,.28,tone!),44);
  if(v!=='soft')hiss(t,.02,.2,'highpass',2500);
  pump!.gain.cancelScheduledValues(t);pump!.gain.setValueAtTime(v==='saw'?.35:.6,t);pump!.gain.linearRampToValueAtTime(1,t+beatLen*.6);
 }
 function snare(t:number,loud:boolean){
  // The dhol's high side is a tight wooden slap; the others are a noise snare.
  if(v==='pluck'){osc('triangle',loud?430:350,t,.07,env(t,loud?.5:.3,.09,tone!),240);hiss(t,.045,loud?.85:.45,'bandpass',2300,1.2);return;}
  hiss(t,v==='soft'?.14:.2,loud?.9:.28,'bandpass',v==='soft'?1800:2500,.5);osc('triangle',210,t,.1,env(t,loud?.35:.1,.11,tone!),150);
 }
 const chordAt=(step:number)=>song.chords[Math.floor(step/16)%song.chords.length];
 let want=Math.max(1,o.layers??1),next=0,riserAt=-1;
 function play(step:number,t:number){
  const s=step%16,chord=chordAt(step),on=(p:string)=>p[s]!=='.',loud=(p:string)=>p[s]==='X',breath=o.riser!==false&&step%(bdPhrase*4)>=56;
  // The last half bar of a phrase holds its breath: the drums drop out and a riser climbs to the drop.
  if(!breath){
   if(on(song.kick))kick(t,loud(song.kick));
   if(on(song.snare))snare(t,loud(song.snare));
   if(on(song.hat)||want>3&&s%2===0)hiss(t,s%4===2?.07:.03,want>2?.34:.24,'highpass',7600);
  }else if(step!==riserAt&&step%(bdPhrase*4)===56){
   riserAt=step;const len=beatLen*2,src=ctx!.createBufferSource(),b=ctx!.createBiquadFilter(),g=ctx!.createGain();
   src.buffer=noise;src.loop=true;b.type='bandpass';b.Q.value=2.2;b.frequency.setValueAtTime(400,t);b.frequency.exponentialRampToValueAtTime(7000,t+len);
   g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.3,t+len);g.gain.linearRampToValueAtTime(0,t+len+.02);src.connect(b).connect(g).connect(tone!);src.start(t);src.stop(t+len+.05);
   for(let i=0;i<8;i++)snare(t+i*len/8,i>5);
  }
  if(s===0)for(const n of chord.slice(0,3))soft(v==='soft'?'triangle':'sawtooth',hz(n),t,beatLen*3.8,v==='soft'?.09:.032,v==='soft'?1600:2200,pump!,7,.06);
  if(want>1&&on(song.bass)&&!breath)soft(v==='soft'?'triangle':v==='pluck'?'triangle':'sawtooth',hz(chord[0]-12),t,beatLen*(loud(song.bass)?.8:.3),v==='soft'||v==='pluck'?.42:.2,v==='hard'?1600:1100,pump!);
  if(want>2&&on(song.keys)){
   if(v==='saw'||v==='hard')soft('square',hz(chord[(s/2|0)%chord.length]+12),t,beatLen*.4,.1,5200,pump!);
   else for(const n of chord.slice(1))soft(v==='pluck'?'sawtooth':'sine',hz(n+12),t,beatLen*(v==='pluck'?.18:1.1),v==='pluck'?.09:.1,v==='pluck'?5200:2600,pump!);
  }
  if(want>3&&on(song.lead)&&!breath){
   let k=0;for(let i=0;i<step%32;i++)if(song.lead[i%16]!=='.')k++;
   const n=chord[0]+12+song.tune[k%song.tune.length],g=env(t,v==='soft'?.24:.16,beatLen*.5,tone!);
   osc(v==='soft'?'sine':v==='pluck'?'sawtooth':'square',hz(n),t,beatLen*.5,g);g.connect(echo!);
  }
 }
 const stepTime=(step:number)=>beatTime(track,step/4);
 if(ctx&&tone&&lead)for(let i=0;i<(o.leadBeats??0);i++){const t=zero-lead+i*beatLen;hiss(t,.05,.35,'highpass',6000);osc('square',i?880:1320,t,.05,env(t,.12,.06,tone));}
 const timer=setInterval(()=>{
  steer();if(!ctx||done||held!==null||ctx.state!=='running')return;
  const horizon=ctx.currentTime+.18;
  while(zero+stepTime(next)<horizon){const t=zero+stepTime(next);if(t>=ctx.currentTime-.02)play(next,Math.max(t,ctx.currentTime));next++;}
 },30);

 const ready=()=>!!ctx&&!!tone&&ctx.state==='running';
 return {
  at:(now=performance.now())=>raw(now),
  layers:n=>{want=Math.max(1,Math.min(4,n));},
  pluck(lane,good){
   if(!ready()||!ctx)return;
   const t=ctx.currentTime,step=Math.max(0,Math.floor(raw(performance.now())/beatLen*4)),chord=chordAt(step),n=chord[lane%chord.length]+12,g=env(t,good?.34:.2,.34,tone!,.002);
   osc(v==='soft'?'triangle':v==='pluck'?'sawtooth':'square',hz(n),t,.3,g);if(good)osc('sine',hz(n+12),t,.22,g);g.connect(echo!);
  },
  stray(){if(!ready()||!ctx)return;const t=ctx.currentTime;osc('square',92,t,.06,env(t,.14,.07,tone!),70);},
  drop(right){
   if(!ready()||!ctx)return;
   const t=ctx.currentTime;
   if(right){
    osc('sine',190,t,.7,env(t,1,.75,tone!),34);hiss(t,1.3,.4,'highpass',5200);
    for(const n of chordAt(Math.max(0,next-1)))soft('sawtooth',hz(n+12),t,1.1,.05,5200,echo!,10);
    for(const n of chordAt(Math.max(0,next-1)))soft('sawtooth',hz(n+12),t,1.1,.07,6400,tone!,10);
   }else{
    osc('sawtooth',220,t,.5,env(t,.26,.5,tone!),38);
    // The room goes underwater for a beat, then opens up again.
    tone!.frequency.cancelScheduledValues(t);tone!.frequency.setValueAtTime(420,t);tone!.frequency.setValueAtTime(420,t+beatLen*1.5);tone!.frequency.exponentialRampToValueAtTime(18000,t+beatLen*4);
   }
  },
  mute(on){if(ctx&&out)out.gain.setTargetAtTime(on?0:1.05,ctx.currentTime,.02);},
  pause(){if(held!==null)return;held=raw(performance.now());void ctx?.suspend().catch(()=>{});},
  async resume(){
   if(held===null||done)return;
   // A browser that refuses to wake the audio must not freeze the game.
   await Promise.race([ctx?.resume().catch(()=>{}),new Promise(r=>setTimeout(r,400))]);
   if(held===null||done)return;
   base=performance.now()-held*1000;held=null;
  },
  finish(){
   if(done)return;done=true;clearInterval(timer);
   if(ready()&&ctx){const t=ctx.currentTime+.02;for(const n of song.chords[0]){soft('sawtooth',hz(n),t,2.4,.05,5200,tone!,9);soft('triangle',hz(n+12),t,2.4,.05,4000,echo!,4);}osc('sine',160,t,.6,env(t,.8,.6,tone!),36);hiss(t,1.6,.24,'highpass',6000);}
   setTimeout(()=>void ctx?.close().catch(()=>{}),3200);
  },
  stop(){
   if(done)return;done=true;clearInterval(timer);
   if(ctx&&out){out.gain.setTargetAtTime(0,ctx.currentTime,.04);setTimeout(()=>void ctx?.close().catch(()=>{}),250);}
  },
 };
}
