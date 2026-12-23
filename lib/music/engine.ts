import {barSeconds,hitTime,loopBar,midiHz,stepSeconds} from './clock.ts';
import {seeded,songBars} from './compose.ts';
import {instruments,makeNoise,unpitched,type Kit} from './instruments.ts';
import type {Channel,Hit,TrackDef,Voice} from './types.ts';

/*
 * The mixing desk and the track player. A desk lives on one audio context (the game's shared one, or an offline one
 * for rendering previews) and carries the reverb, the glue compressor, a limiter, the volume and the duck. A player
 * reads one track bar by bar and hands each hit to a synthesized voice a little ahead of time.
 */
export type Desk={ac:BaseAudioContext;kit:Kit;input:GainNode;reverb:GainNode;volume:GainNode;duck:GainNode};

/** A small hall: stereo noise that darkens and dies away. Built once per desk. */
function hall(ac:BaseAudioContext,seconds:number){
 const len=Math.floor(ac.sampleRate*seconds),pre=Math.floor(ac.sampleRate*.014),b=ac.createBuffer(2,len,ac.sampleRate);
 for(let c=0;c<2;c++){
  const d=b.getChannelData(c);let y=0;
  for(let i=pre;i<len;i++){const k=(i-pre)/(len-pre),a=.55-.42*k;y+=a*((Math.random()*2-1)-y);d[i]=y*Math.exp(-6.4*k);}
 }
 return b;
}

export function createDesk(ac:BaseAudioContext,dest:AudioNode):Desk{
 const kit={ac,noise:makeNoise(ac)},input=ac.createGain(),glue=ac.createDynamicsCompressor(),limit=ac.createDynamicsCompressor(),volume=ac.createGain(),duck=ac.createGain();
 glue.threshold.value=-20;glue.knee.value=10;glue.ratio.value=2.5;glue.attack.value=.015;glue.release.value=.25;
 limit.threshold.value=-4.5;limit.knee.value=0;limit.ratio.value=20;limit.attack.value=.002;limit.release.value=.12;
 // The compressors add their own make-up gain, so a fixed trim after them sets the final level (about -15 LUFS at full volume).
 const level=ac.createGain();level.gain.value=.8;
 input.connect(glue).connect(limit).connect(level).connect(volume).connect(duck).connect(dest);
 const reverb=ac.createGain(),room=ac.createConvolver(),back=ac.createGain();
 room.buffer=hall(ac,2.4);back.gain.value=.9;reverb.connect(room).connect(back).connect(glue);
 return {ac,kit,input,reverb,volume,duck};
}

export type Player={
 def:TrackDef;
 /** Schedules every hit due before `horizon` (audio-clock seconds). Call it often. */
 scheduleUntil:(horizon:number)=>void;
 /** Fades out over `seconds`, keeps playing under the fade, then lets go. */
 fadeOut:(seconds:number)=>void;
 /** True once a fade-out has finished. */
 done:()=>boolean;
 /** Adds a ticking, rising layer over the track (the last seconds of a round). */
 tension:(on:boolean)=>void;
};

const maxVoices=36;

export function createPlayer(desk:Desk,def:TrackDef,{at,fadeIn=1.4,seed=1,fromBar=0}:{at:number;fadeIn?:number;seed?:number;fromBar?:number}):Player{
 const {ac,kit}=desk,out=ac.createGain(),send=ac.createGain(),bus=ac.createGain(),pump=ac.createGain(),total=songBars(def.sections),step=stepSeconds(def.bpm);
 // The track's fader moves its dry sound and its reverb send together, so fades and the trim reach the reverb too.
 const faders=[out.gain,send.gain];
 for(const f of faders){f.setValueAtTime(0,at);f.linearRampToValueAtTime(def.trim,at+fadeIn);}
 out.connect(desk.input);send.connect(desk.reverb);
 // Optional colour on the whole track: a lowpass (lo-fi) and a slow tape wobble made with a modulated short delay.
 let head:AudioNode=out;
 if(def.tone){const lp=ac.createBiquadFilter();lp.type='lowpass';lp.frequency.value=def.tone;lp.Q.value=.5;lp.connect(head);head=lp;}
 if(def.wobble){
  const wow=ac.createDelay(.05),lfo=ac.createOscillator(),depth=ac.createGain();
  wow.delayTime.value=.012;lfo.frequency.value=.55;depth.gain.value=def.wobble/1731/(2*Math.PI*.55);lfo.connect(depth).connect(wow.delayTime);lfo.start(at);
  wow.connect(head);head=wow;
 }
 bus.connect(head);pump.connect(bus);
 const echo=ac.createDelay(2),loop=ac.createGain(),dark=ac.createBiquadFilter(),wide=ac.createStereoPanner();
 echo.delayTime.value=Math.min(1.9,def.delayBeats*60/def.bpm);loop.gain.value=def.feedback;dark.type='lowpass';dark.frequency.value=3800;wide.pan.value=.3;
 echo.connect(dark).connect(loop).connect(echo);dark.connect(wide).connect(bus);
 const wet=ac.createGain();wet.gain.value=def.reverb;wet.connect(send);

 const strips=new Map<Voice,AudioNode>();
 function strip(v:Voice){
  const s=strips.get(v);if(s)return s;
  const c:Channel=def.mix[v]??{gain:.6},g=ac.createGain(),p=ac.createStereoPanner();
  g.gain.value=c.gain;p.pan.value=c.pan??0;g.connect(p).connect(c.pump?pump:bus);
  if(c.rev){const r=ac.createGain();r.gain.value=c.rev;p.connect(r).connect(wet);}
  if(c.dly){const d=ac.createGain();d.gain.value=c.dly;p.connect(d).connect(echo);}
  strips.set(v,g);return g;
 }

 let bar=Math.max(0,Math.floor(fromBar)),barStart=at,stopAt=Infinity,ends:number[]=[],tense=false,tick=at,riser:{g:GainNode;s:AudioBufferSourceNode}|null=null;
 const queue:{t:number;h:Hit}[]=[];
 function render(){
  const rand=seeded(seed*7919+bar*104729),hits=def.bar(loopBar(bar,total,def.loopFrom),rand);
  for(const h of hits){
   const loose=(h.v==='kick'||h.v==='sub'?.4:1)*def.human/1000;
   queue.push({t:Math.max(barStart,hitTime(barStart,h.at,def.bpm,def.swing)+(rand()-.5)*2*loose),h});
  }
  queue.sort((a,b)=>a.t-b.t);bar++;barStart+=barSeconds(def.bpm);
 }
 function play({t,h}:{t:number;h:Hit}){
  if(t<ac.currentTime-.005)return;                               // a sleepy tab missed it: skip rather than pile up
  ends=ends.filter(e=>e>t);
  const heavy=h.v==='kick'||h.v==='sub'||h.v==='bass';
  if(ends.length>=maxVoices&&!heavy||ends.length>=maxVoices-8&&h.vel<.45)return;
  ends.push(instruments[h.v]({kit,out:strip(h.v),t,hz:h.n===undefined||unpitched.has(h.v)?h.x??0:midiHz(h.n),vel:h.vel,dur:h.len*step,x:h.x,det:h.det}));
  if(def.pump&&h.v==='kick'){
   pump.gain.cancelScheduledValues(t);pump.gain.setValueAtTime(1-def.pump*h.vel,t);pump.gain.setTargetAtTime(1,t+.03,60/def.bpm*.16);
  }
 }
 function tensionTo(horizon:number){
  while(tick<horizon){
   if(tense&&tick>=ac.currentTime){
    const k=Math.round((tick-at)/step),g=strip('hat');
    instruments.hat({kit,out:g,t:tick,hz:0,vel:k%4===0?.75:.45,dur:step});
    if(k%8===4)instruments.rim({kit,out:g,t:tick,hz:0,vel:.35,dur:step});
   }
   tick+=step;
  }
 }
 return {
  def,
  scheduleUntil(horizon){
   const h=Math.min(horizon,stopAt);
   while(barStart<h+.05)render();
   while(queue.length&&queue[0].t<h)play(queue.shift()!);
   tensionTo(h);
  },
  fadeOut(seconds){
   if(stopAt!==Infinity)return;
   const t=ac.currentTime;stopAt=t+seconds;
   for(const f of faders){f.cancelScheduledValues(t);f.setValueAtTime(f.value,t);f.linearRampToValueAtTime(0,stopAt);}
   riser?.s.stop(stopAt);
   setTimeout(()=>{try{out.disconnect();send.disconnect();}catch{}},(seconds+2.5)*1000);
  },
  done:()=>ac.currentTime>=stopAt,
  tension(on){
   if(on===tense)return;tense=on;const t=ac.currentTime;
   if(on){
    // A noise sweep that climbs for ten seconds under the ticking.
    const s=ac.createBufferSource(),b=ac.createBiquadFilter(),g=ac.createGain();
    s.buffer=kit.noise;s.loop=true;b.type='bandpass';b.Q.value=3;b.frequency.setValueAtTime(400,t);b.frequency.exponentialRampToValueAtTime(5200,t+10);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.22,t+10);s.connect(b).connect(g).connect(bus);s.start(t);s.stop(t+11);riser={g,s};
   }else if(riser){riser.g.gain.cancelScheduledValues(t);riser.g.gain.setTargetAtTime(0,t,.08);riser.s.stop(t+.5);riser=null;}
  },
 };
}

/** Renders `seconds` of a track, from bar `fromBar`, on an offline context (used to make the WAV previews). */
export async function renderTrack(ac:OfflineAudioContext,def:TrackDef,seconds:number,fromBar=0){
 const desk=createDesk(ac,ac.destination),p=createPlayer(desk,def,{at:.05,fadeIn:.3,fromBar});
 p.scheduleUntil(seconds);
 return ac.startRendering();
}
