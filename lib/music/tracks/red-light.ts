import {chord,line,sectionAt,steps,vary} from '../compose.ts';
import type {Hit,TrackDef} from '../types.ts';

/*
 * Red Light: a creepy playground march. G major, 112 BPM, straight time. A recorder-like lead over an oom-pah of
 * pizzicato bass and toy piano, a marching snare with rolls, claps and a glockenspiel. Halfway through, the same tune
 * turns to G minor on a detuned music box over a low drone: the cheerfulness was never real.
 * The tune, its minor twist and the countermelody are original.
 */
const sections=[{name:'box',bars:4},{name:'march',bars:8},{name:'skip',bars:8},{name:'eerie',bars:8},{name:'clap',bars:4}] as const;
type N=readonly (readonly [number,number,number])[];
const tune:readonly N[]=[
 [[0,67,2],[2,71,2],[4,74,2],[6,71,2],[8,72,2],[10,76,2],[12,74,4]],
 [[0,74,2],[2,72,2],[4,71,2],[6,72,2],[8,69,4],[12,66,4]],
 [[0,67,2],[2,71,2],[4,74,2],[6,79,2],[8,78,2],[10,76,2],[12,74,4]],
 [[0,76,2],[2,72,2],[4,69,2],[6,66,2],[8,67,8]],
];
/** The same tune with a skip: long-short pairs. */
const skip=(n:N):N=>n.map(([at,note,len])=>len===2?[at+(at%4===2?1:0),note,at%4===0?3:1] as const:[at,note,len] as const);
/** Turned to minor: B to B-flat, E to E-flat. */
const minor=(note:number)=>{const pc=note%12;return pc===11||pc===4?note-1:note;};
const counter:readonly N[]=[[[4,79,2],[12,79,2]],[[4,78,2],[12,74,2]],[[4,83,2],[12,79,2]],[[4,78,2],[8,79,4]]];
// Per half bar: [bass, chord]. G | C, G | D, G | Em, D | G.
const harmony=[[[43,[59,62,67]],[48,[60,64,67]]],[[43,[59,62,67]],[50,[57,62,66]]],[[43,[59,62,67]],[52,[59,64,67]]],[[50,[57,62,66]],[43,[59,62,67]]]] as const;
const dark=[[43,[58,62,67]],[51,[58,63,67]],[48,[60,63,67]],[50,[57,62,66]]] as const;   // Gm, Eb, Cm, D

export const redLight:TrackDef={
 id:'red-light',bpm:112,swing:0,root:7,scale:[0,2,3,4,5,7,8,9,11],keyName:'G major, turning to G minor',
 sections,loopFrom:4,delayBeats:.75,feedback:.25,reverb:.45,trim:.47,pump:0,human:9,
 mix:{
  recorder:{gain:1.15,pan:.05,rev:.35,dly:.1},march:{gain:.85,pan:-.12,rev:.25},kick:{gain:1},pizz:{gain:1.6,pan:-.05},toyPiano:{gain:.9,pan:.3,rev:.3},
  glock:{gain:.6,pan:-.3,rev:.4,dly:.2},musicBox:{gain:1.1,pan:.15,rev:.6,dly:.25},clap:{gain:.6,pan:.2,rev:.35},pad:{gain:.7,rev:.5},crash:{gain:.35,rev:.3},swell:{gain:.6,rev:.4},whistle:{gain:.7,rev:.5,dly:.2},
 },
 bar(bar,rand){
  const sec=sectionAt(sections,bar),out:Hit[]=[],q=sec.bar%4;
  if(sec.name==='box'){
   // A music box, alone, then the drummer sneaks in.
   if(sec.bar<3)out.push(...line(tune[sec.bar],'musicBox',.7).map(h=>({...h,n:h.n!+12})));
   if(sec.bar===2)out.push(...steps('........oooooooo','march',.6));
   if(sec.bar===3)out.push(...steps('rrrrrrrrrrrrX.X.','march',.9).map((h,i)=>({...h,vel:Math.min(1,.25+i*.035)})),{at:0,v:'swell',vel:.7,len:12},{at:12,v:'kick',vel:.8,len:1},{at:14,v:'kick',vel:.8,len:1});
   return out;
  }
  if(sec.name==='eerie'){
   // Half speed, minor, slightly out of tune: two bars for every bar of the tune.
   const half=tune[Math.floor(sec.bar/2)%4],from=(sec.bar%2)*8;
   for(const [at,n,len] of half)if(at>=from&&at<from+8)out.push({at:(at-from)*2,v:'musicBox',n:minor(n)+12,vel:.75,len:len*2,det:-22+rand()*10});
   const [bass,ch]=dark[Math.floor(sec.bar/2)%4];
   if(sec.bar%2===0)out.push(...chord(ch.map(n=>n-12),0,32,'pad',.55,{x:700}),{at:0,v:'pizz',n:bass-12,vel:.7,len:4});
   out.push(...chord(ch,4,2,'toyPiano',.3,{det:-15}),...chord(ch,12,2,'toyPiano',.25));
   out.push(...steps('X...............','kick',.55),...steps(sec.bar%2?'........o.o.o...':'....o.......o...','march',.5));
   if(sec.bar===7)out.push({at:0,v:'swell',vel:.8,len:16});
   return out;
  }
  // The march: oom on the beat, pah off it.
  const [[b1,c1],[b2,c2]]=harmony[q];
  out.push({at:0,v:'pizz',n:b1,vel:.9,len:2},{at:8,v:'pizz',n:b2,vel:.85,len:2});
  out.push(...chord(c1,4,2,'toyPiano',.45),...chord(c2,12,2,'toyPiano',.45));
  out.push(...steps('X.......X.......','kick',.8));
  if(sec.name==='clap'){
   // Playground clapping game: snare cadence, claps, and the recorder calling out.
   out.push(...vary(steps(sec.last?'X.x.X.xxrrrrrrrr':'X.oxX.oxX.oxXrX.','march',.85),rand),...steps(sec.bar%2?'X.X.X...X.X.X.X.':'X...X...X...X.X.','clap',.8));
   if(sec.bar===1)out.push(...line([[0,79,2],[2,76,2],[4,79,4]],'recorder',.7));
   if(sec.bar===2)out.push(...line([[0,74,2],[2,71,2],[4,74,4]],'recorder',.65));
   if(sec.last)out.push({at:0,v:'swell',vel:.7,len:16});
   return out;
  }
  const snare=sec.last?'X.x.X.x.rrrrrrX.':q===3?'X.xoX.x.X.xorrX.':'X..xX.x.X..xX.x.';
  out.push(...vary(steps(snare,'march',.85),rand));
  if(sec.bar===0)out.push({at:0,v:'crash',vel:.6,len:4});
  if(sec.name==='march'){
   out.push(...vary(line(tune[q],'recorder',.85),rand,.1));
   if(sec.bar>=4)out.push(...line(tune[q],'glock',.45).map(h=>({...h,n:h.n!+12})));
  }else{
   out.push(...vary(line(skip(tune[q]),'recorder',.85),rand,.1),...line(counter[q],'whistle',.45),...steps('....X.......X...','clap',.6));
   if(sec.bar>=4)out.push(...line(skip(tune[q]),'musicBox',.4).map(h=>({...h,n:h.n!+12})));
  }
  return out;
 },
};
