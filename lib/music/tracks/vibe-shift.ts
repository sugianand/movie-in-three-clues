import {chord,line,sectionAt,steps,vary} from '../compose.ts';
import type {Hit,TrackDef} from '../types.ts';

/*
 * Vibe Shift: a modern Tamil indie-pop groove. F-sharp minor, 104 BPM, a light swing. A syncopated bass that jumps
 * octaves, dance-pop drums with a tabla-like rim "tak", offbeat synth plucks, airy pads, a bright lead hook with echoes
 * and vocal "ooh" chops. The groove, hook and changes are original.
 */
const sections=[{name:'glow',bars:4},{name:'groove',bars:8},{name:'hook',bars:8},{name:'flip',bars:8},{name:'float',bars:4}] as const;
type N=readonly (readonly [number,number,number])[];
// [bass root, pad voicing]: F#m7 Dmaj7 A E, then Bm7 C#m7 Dmaj7 E.
const home=[[42,[57,61,64,66]],[38,[57,61,62,66]],[45,[57,61,64,69]],[40,[56,59,64,68]]] as const;
const flip=[[47,[57,59,62,66]],[49,[56,59,61,64]],[38,[57,61,62,66]],[40,[56,59,64,68]]] as const;
const hook:readonly N[]=[
 [[0,73,2],[2,76,2],[4,78,3],[7,76,1],[8,73,2],[10,71,2],[12,73,4]],
 [[0,74,3],[3,73,1],[4,71,2],[6,69,2],[8,66,6],[14,69,2]],
 [[0,73,2],[2,76,2],[4,81,3],[7,80,1],[8,78,2],[10,76,2],[12,73,4]],
 [[0,71,3],[3,73,1],[4,71,2],[6,68,2],[8,64,8]],
];
const answer:readonly N[]=[
 [[0,78,4],[4,76,4],[8,74,4],[12,73,4]],
 [[0,71,6],[6,73,2],[8,68,8]],
 [[0,69,2],[2,73,2],[4,78,6],[10,76,2],[12,74,4]],
 [[0,76,8],[8,80,4],[12,83,4]],
];
/** The bass: root, octave pops and a fifth, pushed off the beat. */
const groove=[[0,0,3],[3,12,1],[6,0,2],[8,0,1],[10,12,2],[13,0,1],[14,7,2]] as const;
const groove2=[[0,0,2],[2,0,1],[4,12,2],[7,0,1],[8,7,2],[11,0,1],[12,12,2],[14,12,1],[15,7,1]] as const;

export const vibeShift:TrackDef={
 id:'vibe-shift',bpm:104,swing:.1,root:6,scale:[0,2,3,5,7,8,10],keyName:'F♯ minor',
 sections,loopFrom:4,delayBeats:.75,feedback:.35,reverb:.4,trim:.38,pump:.45,human:7,
 mix:{
  kick:{gain:1.05},clap:{gain:.85,rev:.35},hat:{gain:.55,pan:.25},openHat:{gain:.4,pan:.3},shaker:{gain:.45,pan:-.3},rim:{gain:.7,pan:-.2,rev:.2},
  bass:{gain:1.1,pump:true},pad:{gain:.85,rev:.55,pump:true},pluck:{gain:.9,pan:.15,rev:.3,dly:.3,pump:true},lead:{gain:.95,pan:-.05,rev:.35,dly:.35},
  choir:{gain:.6,pan:-.2,rev:.5,dly:.25,pump:true},glock:{gain:.55,pan:.3,rev:.5,dly:.3},riser:{gain:.6,rev:.3},crash:{gain:.45,rev:.4},
 },
 bar(bar,rand){
  const sec=sectionAt(sections,bar),out:Hit[]=[],q=sec.bar%4,[root,pad]=(sec.name==='flip'?flip:home)[q];
  out.push(...chord(pad,0,16,'pad',sec.name==='glow'||sec.name==='float'?.6:.45,{x:sec.name==='glow'?1100:2400}));
  if(sec.name==='glow'||sec.name==='float'){
   // Soft and filtered: the hook glimmers through, claps creep in at the end.
   out.push(...line(hook[q],'glock',.45),...[2,6,10,14].flatMap(at=>chord(pad.slice(2),at,1,'pluck',.35)));
   if(sec.name==='float'){out.push(...line(hook[q],'lead',.45).map(h=>({...h,x:1100})));if(sec.bar>=2)out.push(...steps(sec.last?'XXXXXXXXrrrrrrrr':'x.x.x.x.x.x.x.x.','clap',.6));if(sec.bar===2)out.push({at:0,v:'riser',vel:.8,len:32});}
   if(sec.name==='glow'&&sec.last)out.push({at:8,v:'riser',vel:.7,len:8},...steps('........x.x.xxxx','clap',.6));
   return out;
  }
  const four=sec.name==='hook';
  out.push(...steps(four?'X...X...X...X...':'X.....x...X..x..','kick',1),...steps('....X.......X...','clap',.85));
  out.push(...vary(steps(four?'xoxoXoxoxoxoXoxo':'x.xox.xox.xox.xo','hat',.7),rand,.3),...vary(steps('...x.....x..x...','rim',.8),rand));
  if(four)out.push(...steps('..x...x...x...x.','openHat',.7));else out.push(...vary(steps('.x.x.x.x.x.x.x.x','shaker',.6),rand,.4));
  if(sec.bar===0)out.push({at:0,v:'crash',vel:.7,len:8});
  for(const [at,o,len] of sec.name==='flip'?groove2:groove)out.push({at,v:'bass',n:root+o,vel:at%4===0?.95:.75,len,x:650});
  if(sec.name==='groove'){
   out.push(...[2,6,10,14].flatMap(at=>chord(pad.slice(2),at,1,'pluck',.6)));
   if(sec.bar>=4)out.push(...line(hook[q].slice(0,3),'glock',.5));
  }
  if(four){
   out.push(...line(hook[q],'lead',.9));
   // Sixteenth-note pluck ripples under the hook.
   const ripple=[...pad.slice(1),pad[1]+12];out.push(...Array.from({length:8},(_,i)=>({at:i*2+(i%4===3?1:0),v:'pluck' as const,n:ripple[i%ripple.length]+12,vel:i%2===0?.5:.34,len:1})));
  }
  if(sec.name==='flip'){
   out.push(...line(answer[q],'lead',.8),...[2,10].flatMap(at=>chord(pad.slice(-2),at,2,'choir',.6)));
   out.push(...[2,6,10,14].flatMap(at=>chord(pad.slice(2),at,1,'pluck',.5)));
  }
  if(sec.last)out.push(...steps('............XXXX','clap',.6));
  return out;
 },
};
