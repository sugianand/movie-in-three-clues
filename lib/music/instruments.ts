import {midiHz} from './clock.ts';
import type {Voice} from './types.ts';

/*
 * The band. Each voice builds a few Web Audio nodes for one note and lets them stop on their own, so nothing runs per
 * sample in JavaScript. Noise comes from one shared buffer per audio context. Every voice returns when it falls silent,
 * which the player uses to cap how many voices sound at once.
 */
export type Kit={ac:BaseAudioContext;noise:AudioBuffer};
export type Play={kit:Kit;out:AudioNode;t:number;hz:number;vel:number;dur:number;x?:number;det?:number};
type Instrument=(p:Play)=>number;

export function makeNoise(ac:BaseAudioContext){
 const b=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate),d=b.getChannelData(0);
 for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
 return b;
}

/* ---------- Building blocks ---------- */
function osc(ac:BaseAudioContext,type:OscillatorType,hz:number,t:number,end:number,to:AudioNode|AudioParam,detune=0){
 const o=ac.createOscillator();o.type=type;o.frequency.setValueAtTime(hz,t);if(detune)o.detune.setValueAtTime(detune,t);
 o.connect(to as AudioNode);o.start(t);o.stop(end+.02);return o;
}
function noise(kit:Kit,t:number,end:number,to:AudioNode,rate=1){
 const s=kit.ac.createBufferSource();s.buffer=kit.noise;s.loop=true;s.playbackRate.value=rate;
 s.connect(to);s.start(t,Math.random()*1.5);s.stop(end+.02);return s;
}
function filter(ac:BaseAudioContext,type:BiquadFilterType,f:number,q=.7,to?:AudioNode){
 const b=ac.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;if(to)b.connect(to);return b;
}
/** A hit that starts at `peak` (after a 2 ms attack) and dies away exponentially over `decay` seconds. */
function perc(ac:BaseAudioContext,t:number,peak:number,decay:number,to:AudioNode,attack=.002){
 const g=ac.createGain();g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,peak),t+attack);
 g.gain.exponentialRampToValueAtTime(.0001,t+attack+decay);g.connect(to);return g;
}
/** Attack, decay to a sustain level, hold until `off`, then release. Returns the gain node and when it is silent. */
function adsr(ac:BaseAudioContext,t:number,peak:number,a:number,d:number,s:number,off:number,r:number,to:AudioNode){
 const g=ac.createGain(),hold=Math.max(off,t+a+.01);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(peak,t+a);g.gain.setTargetAtTime(peak*s,t+a,d/3);
 g.gain.setTargetAtTime(0,hold,r/4);g.connect(to);
 return {g,end:hold+r};
}
/** A delayed vibrato on one or more oscillators' detune, in cents. */
function vibrato(ac:BaseAudioContext,t:number,end:number,rate:number,cents:number,delay:number,targets:OscillatorNode[]){
 const l=ac.createOscillator(),g=ac.createGain();l.frequency.value=rate;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(0,t+delay);g.gain.linearRampToValueAtTime(cents,t+delay+.35);
 l.connect(g);for(const o of targets)g.connect(o.detune);l.start(t);l.stop(end+.02);
}

/* ---------- Drums ---------- */
const kick:Instrument=({kit:{ac},out,t,vel,x})=>{
 const g=perc(ac,t,vel,.34,out),o=osc(ac,'sine',x??150,t,t+.4,g);o.frequency.exponentialRampToValueAtTime(46,t+.11);
 return t+.4;
};
const sub:Instrument=({kit:{ac},out,t,hz,vel,dur,x})=>{
 const {g,end}=adsr(ac,t,vel*.85,.004,.4,.85,t+dur,.16,out),h=ac.createGain();h.gain.value=.22;h.connect(g);
 const a=osc(ac,'sine',hz*1.9,t,end,g),b=osc(ac,'triangle',hz*2,t,end,h);
 a.frequency.exponentialRampToValueAtTime(hz,t+.045);
 if(x!==undefined){const to=midiHz(x);for(const [o,m] of [[a,1],[b,2]] as const){o.frequency.setValueAtTime(hz*m,t+dur*.55);o.frequency.exponentialRampToValueAtTime(to*m,t+dur);}}
 return end;
};
const snare:Instrument=({kit,out,t,vel})=>{
 const {ac}=kit;noise(kit,t,t+.2,filter(ac,'bandpass',2000,.55,perc(ac,t,vel*.7,.17,out)));
 const o=osc(ac,'triangle',205,t,t+.12,perc(ac,t,vel*.45,.1,out));o.frequency.exponentialRampToValueAtTime(160,t+.05);
 return t+.2;
};
const march:Instrument=({kit,out,t,vel})=>{
 const {ac}=kit,tail=.08+(vel>.8?.05:0);noise(kit,t,t+tail+.02,filter(ac,'highpass',1700,.7,filter(ac,'peaking',3600,1,perc(ac,t,vel*.75,tail,out))));
 osc(ac,'triangle',255,t,t+.07,perc(ac,t,vel*.32,.05,out));
 return t+tail+.03;
};
const clap:Instrument=({kit,out,t,vel})=>{
 const {ac}=kit,g=ac.createGain();g.connect(out);g.gain.setValueAtTime(0,t);
 for(let k=0;k<3;k++){const at=t+k*.011;g.gain.setValueAtTime(vel*.8,at);g.gain.exponentialRampToValueAtTime(vel*.08,at+.009);}
 g.gain.setValueAtTime(vel*.75,t+.033);g.gain.exponentialRampToValueAtTime(.0001,t+.2);
 noise(kit,t,t+.21,filter(ac,'bandpass',1350,1.1,g));
 return t+.21;
};
const hat:Instrument=({kit,out,t,vel})=>{noise(kit,t,t+.05,filter(kit.ac,'highpass',7400,.7,perc(kit.ac,t,vel*.3,.04,out)));return t+.05;};
const openHat:Instrument=({kit,out,t,vel})=>{noise(kit,t,t+.32,filter(kit.ac,'highpass',6800,.7,perc(kit.ac,t,vel*.24,.3,out)));return t+.32;};
const shaker:Instrument=({kit,out,t,vel})=>{noise(kit,t,t+.09,filter(kit.ac,'bandpass',7200,1.4,perc(kit.ac,t,vel*.35,.065,out,.012)));return t+.09;};
const rim:Instrument=({kit,out,t,vel})=>{
 osc(kit.ac,'triangle',1750,t,t+.04,perc(kit.ac,t,vel*.35,.025,out));noise(kit,t,t+.03,filter(kit.ac,'bandpass',2800,2,perc(kit.ac,t,vel*.4,.02,out)));return t+.04;
};
const tom:Instrument=({kit:{ac},out,t,hz,vel})=>{const o=osc(ac,'sine',hz*1.5,t,t+.36,perc(ac,t,vel*.75,.32,out));o.frequency.exponentialRampToValueAtTime(hz,t+.06);return t+.36;};
/** Thappattai-style frame drum, the high open slap. */
const tappu:Instrument=({kit,out,t,vel,x})=>{
 const {ac}=kit;noise(kit,t,t+.09,filter(ac,'bandpass',x??1300,1.6,perc(ac,t,vel*.85,.07,out)));
 const o=osc(ac,'triangle',390,t,t+.11,perc(ac,t,vel*.5,.09,out));o.frequency.exponentialRampToValueAtTime(240,t+.03);
 osc(ac,'sine',610,t,t+.07,perc(ac,t,vel*.14,.06,out));
 return t+.11;
};
/** The low, open stroke of a big frame drum. */
const parai:Instrument=({kit,out,t,vel})=>{
 const {ac}=kit,o=osc(ac,'sine',140,t,t+.34,perc(ac,t,vel*.85,.3,out));o.frequency.exponentialRampToValueAtTime(80,t+.08);
 noise(kit,t,t+.08,filter(ac,'lowpass',750,.7,perc(ac,t,vel*.4,.06,out)));
 return t+.34;
};
const timpani:Instrument=({kit,out,t,hz,vel})=>{
 const {ac}=kit,decay=1.6*(.55+vel*.45),o=osc(ac,'sine',hz*1.015,t,t+decay,perc(ac,t,vel*.7,decay,out,.004));o.frequency.exponentialRampToValueAtTime(hz,t+.2);
 osc(ac,'sine',hz*1.505,t,t+.7,perc(ac,t,vel*.22,.65,out,.004));
 noise(kit,t,t+.06,filter(ac,'lowpass',1000,.7,perc(ac,t,vel*.25,.04,out)));
 return t+decay;
};
const crash:Instrument=({kit,out,t,vel})=>{noise(kit,t,t+1.9,filter(kit.ac,'highpass',4600,.6,perc(kit.ac,t,vel*.3,1.8,out)));return t+1.9;};
/** A cymbal played backwards: it grows over the note and stops dead. */
const swell:Instrument=({kit,out,t,vel,dur})=>{
 const g=kit.ac.createGain();g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vel*.28,t+dur);g.gain.linearRampToValueAtTime(0,t+dur+.05);g.connect(out);
 noise(kit,t,t+dur+.06,filter(kit.ac,'highpass',5200,.6,g));return t+dur+.06;
};
const riser:Instrument=({kit,out,t,vel,dur})=>{
 const g=kit.ac.createGain();g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vel*.32,t+dur);g.gain.linearRampToValueAtTime(0,t+dur+.05);g.connect(out);
 const b=filter(kit.ac,'bandpass',350,2.5,g);b.frequency.exponentialRampToValueAtTime(6500,t+dur);noise(kit,t,t+dur+.06,b);return t+dur+.06;
};
/** Vinyl dust: one tiny click. */
const crackle:Instrument=({kit,out,t,vel})=>{noise(kit,t,t+.012,filter(kit.ac,'bandpass',3200,.7,perc(kit.ac,t,vel*.3,.006,out,.001)));return t+.012;};

/* ---------- Bass and harmony ---------- */
const bass:Instrument=({kit:{ac},out,t,hz,vel,dur,x})=>{
 const {g,end}=adsr(ac,t,vel*.42,.005,.2,.72,t+dur,.07,out),cut=x??500+vel*900,lp=filter(ac,'lowpass',cut*2.2,3.5,g);
 lp.frequency.setTargetAtTime(cut*.8,t,.08);
 const s=ac.createGain();s.gain.value=.65;s.connect(g);
 osc(ac,'sawtooth',hz,t,end,lp);osc(ac,'sine',hz,t,end,s);
 return end;
};
const pizz:Instrument=({kit:{ac},out,t,hz,vel})=>{
 const g=perc(ac,t,vel*.45,.38,out,.003),lp=filter(ac,'lowpass',1800,1,g);lp.frequency.exponentialRampToValueAtTime(420,t+.22);
 osc(ac,'triangle',hz,t,t+.4,lp);osc(ac,'sawtooth',hz,t,t+.4,lp,4);return t+.4;
};
/** Sends one voice to a spot in the stereo field. */
function spread(ac:BaseAudioContext,pan:number,to:AudioNode){const p=ac.createStereoPanner();p.pan.value=pan;p.connect(to);return p;}
const pad:Instrument=({kit:{ac},out,t,hz,vel,dur,x})=>{
 const {g,end}=adsr(ac,t,vel*.11,Math.min(.8,dur*.4),.5,1,t+dur,1.2,out),lp=filter(ac,'lowpass',x??1500,.7,g);
 osc(ac,'sawtooth',hz,t,end,lp);for(const d of [-11,11])osc(ac,'sawtooth',hz,t,end,spread(ac,d/16,lp),d);
 return end;
};
const strings:Instrument=({kit:{ac},out,t,hz,vel,dur,x})=>{
 const {g,end}=adsr(ac,t,vel*.17,Math.min(.22,dur*.3),.4,.92,t+dur,.45,out),lp=filter(ac,'lowpass',x??2800,.5,g);
 const a=osc(ac,'sawtooth',hz,t,end,spread(ac,-.5,lp),-7),b=osc(ac,'sawtooth',hz,t,end,spread(ac,.5,lp),7);
 vibrato(ac,t,end,5.2,9,.3,[a,b]);
 return end;
};
const brass:Instrument=({kit:{ac},out,t,hz,vel,dur})=>{
 const {g,end}=adsr(ac,t,vel*.24,.035,.25,.85,t+dur,.16,out),top=300+vel*2800,lp=filter(ac,'lowpass',300,1.2,g);
 lp.frequency.setValueAtTime(300,t);lp.frequency.linearRampToValueAtTime(top,t+.07);lp.frequency.setTargetAtTime(top*.62,t+.07,.2);
 const a=osc(ac,'sawtooth',hz*.985,t,end,lp,-6),b=osc(ac,'sawtooth',hz*.985,t,end,lp,6);
 for(const o of [a,b])o.frequency.exponentialRampToValueAtTime(hz,t+.05);
 if(dur>.4)vibrato(ac,t,end,5,7,.35,[a,b]);
 return end;
};
const stab:Instrument=({kit:{ac},out,t,hz,vel,dur})=>{
 const len=Math.min(.32,Math.max(.12,dur)),g=perc(ac,t,vel*.22,len,out,.004),lp=filter(ac,'lowpass',600+vel*4800,1.4,g);lp.frequency.exponentialRampToValueAtTime(480,t+len);
 osc(ac,'sawtooth',hz,t,t+len+.01,lp,-12);osc(ac,'sawtooth',hz,t,t+len+.01,lp,12);osc(ac,'square',hz,t,t+len+.01,lp);
 return t+len+.01;
};
const arp:Instrument=({kit:{ac},out,t,hz,vel,dur,x})=>{
 const cut=x??1800,len=Math.max(.12,dur),g=perc(ac,t,vel*.2,len,out,.003),lp=filter(ac,'lowpass',cut*1.8,7,g);lp.frequency.setTargetAtTime(cut*.6,t,.05);
 osc(ac,'sawtooth',hz,t,t+len+.01,lp);osc(ac,'square',hz,t,t+len+.01,lp,-8);
 return t+len+.01;
};
const lead:Instrument=({kit:{ac},out,t,hz,vel,dur,x})=>{
 const {g,end}=adsr(ac,t,vel*.17,.02,.3,.85,t+dur,.12,out),lp=filter(ac,'lowpass',x??3200,1.5,g);
 const a=osc(ac,'sawtooth',hz,t,end,lp),b=osc(ac,'square',hz,t,end,lp,7);
 if(dur>.35)vibrato(ac,t,end,5.5,14,.25,[a,b]);
 return end;
};
const pluck:Instrument=({kit:{ac},out,t,hz,vel,dur})=>{
 const len=.26+Math.min(.5,dur)*.4,g=perc(ac,t,vel*.21,len,out),lp=filter(ac,'lowpass',800+vel*5200,2,g);lp.frequency.exponentialRampToValueAtTime(520,t+.2);
 osc(ac,'sawtooth',hz,t,t+len+.01,lp);osc(ac,'sawtooth',hz,t,t+len+.01,lp,11);
 osc(ac,'sine',hz*2,t,t+.16,perc(ac,t,vel*.07,.14,out));
 return t+len+.01;
};

/* ---------- Melody voices ---------- */
const recorder:Instrument=({kit,out,t,hz,vel,dur})=>{
 const {ac}=kit,{g,end}=adsr(ac,t,vel*.3,.035,.2,.9,t+dur,.07,out);
 const a=osc(ac,'sine',hz,t,end,g),h=ac.createGain();h.gain.value=.12;h.connect(g);const b=osc(ac,'triangle',hz*2,t,end,h);
 const breath=ac.createGain();breath.gain.value=.06*vel;breath.connect(g);noise(kit,t,end,filter(ac,'bandpass',hz*2,4,breath));
 noise(kit,t,t+.04,filter(ac,'bandpass',3500,1,perc(ac,t,vel*.07,.03,out)));
 if(dur>.3)vibrato(ac,t,end,5.2,16,.25,[a,b]);
 return end;
};
const whistle:Instrument=({kit,out,t,hz,vel,dur})=>{
 const {ac}=kit,{g,end}=adsr(ac,t,vel*.27,.02,.2,.9,t+dur,.06,out);
 const a=osc(ac,'sine',hz*.93,t,end,g);a.frequency.exponentialRampToValueAtTime(hz,t+.06);
 const air=ac.createGain();air.gain.value=.05;air.connect(g);noise(kit,t,end,filter(ac,'bandpass',hz,12,air));
 vibrato(ac,t,end,6.2,22,.12,[a]);
 return end;
};
const musicBox:Instrument=({kit:{ac},out,t,hz,vel,det=0})=>{
 osc(ac,'sine',hz,t,t+1.5,perc(ac,t,vel*.28,1.4,out),det);
 osc(ac,'sine',hz*2,t,t+.5,perc(ac,t,vel*.09,.45,out),det);
 osc(ac,'sine',hz*5.04,t,t+.1,perc(ac,t,vel*.05,.08,out),det);
 return t+1.5;
};
const toyPiano:Instrument=({kit:{ac},out,t,hz,vel})=>{
 const c=osc(ac,'sine',hz,t,t+.75,perc(ac,t,vel*.26,.7,out)),m=ac.createGain();
 m.gain.setValueAtTime(hz*2.2,t);m.gain.exponentialRampToValueAtTime(hz*.2,t+.25);m.connect(c.frequency);
 osc(ac,'sine',hz*3.51,t,t+.75,m);
 osc(ac,'sine',hz*2,t,t+.22,perc(ac,t,vel*.06,.2,out));
 return t+.75;
};
const glock:Instrument=({kit:{ac},out,t,hz,vel})=>{
 osc(ac,'sine',hz,t,t+1.25,perc(ac,t,vel*.2,1.2,out));osc(ac,'sine',hz*2.756,t,t+.3,perc(ac,t,vel*.09,.25,out));return t+1.25;
};
/** Electric piano: a gentle FM tone with a short tine on top. */
const keys:Instrument=({kit:{ac},out,t,hz,vel,dur})=>{
 const {g,end}=adsr(ac,t,vel*.24,.004,.5,.45,t+dur,.35,out),c=osc(ac,'sine',hz,t,end,g),m=ac.createGain();
 m.gain.setValueAtTime(hz*1.6*vel,t);m.gain.exponentialRampToValueAtTime(hz*.22,t+.5);m.connect(c.frequency);osc(ac,'sine',hz,t,end,m);
 osc(ac,'sine',hz*7,t,t+.06,perc(ac,t,vel*.03,.05,out));
 return end;
};
const harp:Instrument=({kit:{ac},out,t,hz,vel})=>{
 const lp=filter(ac,'lowpass',3000,.7,out);osc(ac,'triangle',hz,t,t+1.15,perc(ac,t,vel*.26,1.1,lp));osc(ac,'sine',hz*2,t,t+.5,perc(ac,t,vel*.08,.45,lp));return t+1.15;
};
/** A shouted "hey!": two buzzy voices through vowel formants, with a breathy "h" on the front. */
const hey:Instrument=({kit,out,t,hz,vel,dur})=>{
 const {ac}=kit,{g,end}=adsr(ac,t,vel*1.5,.012,.1,.8,t+dur,.08,out),sum=ac.createGain();
 for(const [f,q,lvl] of [[760,5,1],[1250,7,.7],[2700,9,.35]] as const){const l=ac.createGain();l.gain.value=lvl;l.connect(g);sum.connect(filter(ac,'bandpass',f,q,l));}
 for(const d of [-15,15]){const o=osc(ac,'sawtooth',hz*1.05,t,end,sum,d);o.frequency.exponentialRampToValueAtTime(hz*.82,t+dur);}
 noise(kit,t,t+.06,filter(ac,'highpass',1800,.7,perc(ac,t,vel*.22,.05,out)));
 return end;
};
const choir:Instrument=({kit:{ac},out,t,hz,vel,dur})=>{
 const {g,end}=adsr(ac,t,vel*.55,Math.min(.35,dur*.4),.4,.9,t+dur,.6,out),sum=ac.createGain();
 for(const [f,q,lvl] of [[520,4,1],[980,5,.5]] as const){const l=ac.createGain();l.gain.value=lvl;l.connect(g);sum.connect(filter(ac,'bandpass',f,q,l));}
 const a=osc(ac,'sawtooth',hz,t,end,sum),b=osc(ac,'sawtooth',hz,t,end,sum,9);vibrato(ac,t,end,5,10,.3,[a,b]);
 return end;
};

export const instruments:Record<Voice,Instrument>={kick,sub,snare,march,clap,hat,openHat,shaker,rim,tom,tappu,parai,timpani,crash,swell,riser,crackle,bass,pizz,pad,strings,brass,stab,arp,lead,pluck,recorder,whistle,musicBox,toyPiano,glock,keys,harp,hey,choir};
/** Voices that are drums: they take no note. */
export const unpitched:ReadonlySet<Voice>=new Set(['kick','snare','march','clap','hat','openHat','shaker','rim','tappu','parai','crash','swell','riser','crackle']);
