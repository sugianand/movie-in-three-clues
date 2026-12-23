import {chord,line,sectionAt,steps,vary} from '../compose.ts';
import type {Hit,TrackDef} from '../types.ts';

/*
 * Upside Down: 80s analog-synth dread. F minor (with the harmonic minor's E natural for the C major chord), 84 BPM.
 * A pedal-tone sequencer arpeggio whose filter slowly opens, a pulsing eighth-note bass, warm detuned pads,
 * a gated drum machine with big reverb, a lonely lead and a breathy choir. Every line here is original; the arpeggio
 * is a pedal pattern (root against moving chord tones), not a rising-and-falling chord figure.
 */
const sections=[{name:'dark',bars:4},{name:'build',bars:8},{name:'pulse',bars:8},{name:'shift',bars:8},{name:'fade',bars:4}] as const;
type Ch=readonly number[];   // root first, then the chord tones above it
const Fm:Ch=[41,53,56,60],Db:Ch=[37,49,53,56],Bbm:Ch=[46,46,49,53],C:Ch=[36,48,52,55],Ab:Ch=[44,44,48,51];
const main=[Fm,Db,Bbm,C],alt=[Fm,Ab,Db,C];
const lead:readonly (readonly (readonly [number,number,number])[])[]=[
 [[0,72,6],[6,68,2],[8,67,8]],
 [[0,65,8],[8,68,4],[12,73,4]],
 [[0,72,8],[8,70,4],[12,65,4]],
 [[0,64,12],[12,67,4]],
 [[0,77,6],[6,75,2],[8,72,8]],
 [[0,73,8],[8,72,4],[12,68,4]],
 [[0,70,12],[12,73,4]],
 [[0,72,4],[4,76,12]],
];
/** Pedal arpeggio: the root on every other sixteenth, chord tones climbing between. Accents fall in threes. */
function arp(ch:Ch,cut:number,vel:number):Hit[]{
 const r=ch[1]+12,up=[ch[2]+12,ch[3]+12,ch[1]+24,ch[3]+12];
 return Array.from({length:16},(_,i)=>({at:i,v:'arp' as const,n:i%2===0?r:up[(i>>1)%4],vel:vel*(i%3===0?1:.7),len:1,x:cut}));
}

export const upsideDown:TrackDef={
 id:'upside-down',bpm:84,swing:0,root:5,scale:[0,2,3,5,7,8,10,11],keyName:'F minor (harmonic)',
 sections,loopFrom:4,delayBeats:.75,feedback:.42,reverb:.6,trim:.38,pump:.25,human:3,
 mix:{
  arp:{gain:1,pan:.2,rev:.3,dly:.3,pump:true},bass:{gain:1,pump:true},pad:{gain:.9,pan:-.1,rev:.55,pump:true},lead:{gain:.95,pan:-.15,rev:.5,dly:.45},
  kick:{gain:1},snare:{gain:.8,rev:.9},hat:{gain:.5,pan:.3},tom:{gain:.8,pan:-.2,rev:.6},glock:{gain:.5,pan:-.35,rev:.7,dly:.4},choir:{gain:.8,rev:.7,pump:true},
  riser:{gain:.6,rev:.4},swell:{gain:.6,rev:.5},crash:{gain:.4,rev:.6},
 },
 bar(bar,rand){
  const sec=sectionAt(sections,bar),out:Hit[]=[],shift=sec.name==='shift',ch=(shift?alt:main)[sec.bar%4],[root]=ch;
  out.push(...chord(ch.slice(1),0,16,'pad',sec.name==='dark'?.55:.7,{x:sec.name==='pulse'?1700:1200}));
  // The arpeggio's filter opens across the build and stays bright until the fade closes it again.
  const cut=sec.name==='dark'?420+sec.bar*60:sec.name==='build'?650+sec.bar*260:sec.name==='fade'?1400-sec.bar*220:shift?3000:2600;
  out.push(...arp(ch,cut,sec.name==='dark'?.55:.8));
  if(sec.name==='dark'||sec.name==='fade'){
   for(let i=0;i<3;i++)if(rand()<.7)out.push({at:Math.floor(rand()*8)*2,v:'glock',n:ch[1+Math.floor(rand()*3)]+24,vel:.35+rand()*.3,len:2});
  }
  if(sec.name!=='dark'&&!(sec.name==='build'&&sec.bar<2))out.push(...Array.from({length:8},(_,i)=>({at:i*2,v:'bass' as const,n:i===7?root+12:root,vel:i%2?.6:.85,len:1.6,x:420})));
  const drums=sec.name==='pulse'||shift;
  if(sec.name==='build'&&sec.bar>=4)out.push(...steps(sec.bar===7?'X...X...X...X.X.':'X.......X.......','kick',.85));
  if(sec.name==='build'&&sec.bar===7)out.push({at:0,v:'riser',vel:.8,len:16});
  if(drums){
   out.push(...steps(sec.bar%4===3?'X.......X.x.....':'X.......X.......','kick',.95),...steps('....X.......X...','snare',.85),...vary(steps('x.x.x.x.x.x.x.x.','hat',.6),rand,.3));
   if(sec.bar===0)out.push({at:0,v:'crash',vel:.7,len:8});
   if(sec.last)out.push(...[53,48,44,41].map((n,i)=>({at:12+i,v:'tom' as const,n,vel:.8,len:1})));
   out.push(...line(lead[(shift?4:0)+sec.bar%4],'lead',shift?.75:.85));
  }
  if(shift)out.push(...chord(ch.slice(2).map(n=>n+12),0,16,'choir',.5));
  if(sec.name==='fade'&&sec.last)out.push({at:0,v:'swell',vel:.8,len:16},...[53,48,44,41].map((n,i)=>({at:12+i,v:'tom' as const,n,vel:.7,len:1})));
  return out;
 },
};
