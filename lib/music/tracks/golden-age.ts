import {chord,line,sectionAt,steps,vary} from '../compose.ts';
import type {Hit,TrackDef} from '../types.ts';

/*
 * Golden Age: an old-Hollywood fanfare for the Classic Cinema theme. B-flat major with a borrowed minor four
 * (the lush "iv" colour of studio-era scores), 92 BPM. Brass section, string ensemble, timpani, harp, glockenspiel,
 * cymbal swells and pizzicato bass. The fanfare and the string tune are original.
 */
const sections=[{name:'call',bars:4},{name:'strings',bars:8},{name:'fanfare',bars:8},{name:'romance',bars:8},{name:'coda',bars:4}] as const;
type Ch=readonly [bass:number,voicing:readonly number[]];
const Bb:Ch=[46,[58,62,65]],Eb:Ch=[51,[58,63,67]],F7:Ch=[41,[57,60,63,65]],Gm:Ch=[43,[58,62,67]],Cm:Ch=[48,[55,60,63]],Ebm:Ch=[51,[54,58,63]];
const prog:Record<string,readonly Ch[]>={
 call:[Bb,Bb,Eb,F7],
 strings:[Bb,Gm,Eb,F7,Bb,Gm,Ebm,F7],
 fanfare:[Bb,Eb,F7,Bb,Gm,Cm,Ebm,F7],
 romance:[Eb,Ebm,Bb,Gm,Cm,F7,Bb,F7],
 coda:[Bb,Eb,Bb,F7],
};
const fanfare:readonly (readonly (readonly [number,number,number])[])[]=[
 [[0,58,4],[4,65,4],[8,70,6],[14,69,1],[15,67,1]],
 [[0,67,4],[4,70,2],[6,75,6],[12,74,2],[14,72,2]],
 [[0,72,6],[6,69,2],[8,65,4],[12,69,4]],
 [[0,70,12]],
 [[0,74,4],[4,70,4],[8,67,4],[12,70,4]],
 [[0,75,6],[6,72,2],[8,67,8]],
 [[0,70,4],[4,66,4],[8,63,8]],
 [[0,65,4],[4,69,4],[8,72,4],[12,75,4]],
];
const song:readonly (readonly (readonly [number,number,number])[])[]=[
 [[0,74,8],[8,72,4],[12,70,4]],
 [[0,67,10],[10,70,2],[12,74,4]],
 [[0,75,8],[8,74,4],[12,72,4]],
 [[0,72,12],[12,69,4]],
 [[0,70,6],[6,72,2],[8,74,8]],
 [[0,79,8],[8,77,4],[12,74,4]],
 [[0,75,8],[8,78,8]],
 [[0,77,8],[8,75,4],[12,72,4]],
];
const romance:readonly (readonly (readonly [number,number,number])[])[]=[
 [[0,70,6],[6,75,2],[8,79,8]],[[0,78,8],[8,75,4],[12,70,4]],[[0,74,12],[12,77,4]],[[0,79,8],[8,74,8]],
 [[0,75,6],[6,72,2],[8,67,8]],[[0,69,6],[6,72,2],[8,77,8]],[[0,74,16]],[[0,72,8],[8,69,4],[12,65,4]],
];
function roll(from:number,to:number,count:number,note:number,vel0:number,vel1:number):Hit[]{
 return Array.from({length:count},(_,i)=>({at:from+i*(to-from)/count,v:'timpani' as const,n:note,vel:vel0+(vel1-vel0)*i/(count-1),len:1}));
}

export const goldenAge:TrackDef={
 id:'golden-age',bpm:92,swing:0,root:10,scale:[0,2,4,5,7,8,9,11],keyName:'B♭ major (with a borrowed minor iv)',
 sections,loopFrom:4,delayBeats:.5,feedback:.18,reverb:.75,trim:.47,pump:0,human:10,
 mix:{
  strings:{gain:1.1,pan:-.15,rev:.55},brass:{gain:1.05,pan:.15,rev:.45},timpani:{gain:1,rev:.4},pizz:{gain:1,pan:-.1,rev:.3},
  harp:{gain:.9,pan:-.35,rev:.5},glock:{gain:.55,pan:.35,rev:.5,dly:.15},crash:{gain:.5,rev:.4},swell:{gain:.7,rev:.5},march:{gain:.45,pan:.2,rev:.4},choir:{gain:.5,rev:.6},
 },
 bar(bar,rand){
  const sec=sectionAt(sections,bar),out:Hit[]=[],p=prog[sec.name],[bass,voicing]=p[sec.bar%p.length],top=voicing.map(n=>n+12);
  const low=bass<45?bass+12:bass;   // timpani tuned to the chord root
  if(sec.name==='call'){
   if(sec.bar===0)out.push(...roll(0,16,16,46,.25,.8),{at:0,v:'swell',vel:.9,len:16});
   if(sec.bar===1)out.push({at:0,v:'crash',vel:.8,len:4},{at:0,v:'timpani',n:46,vel:1,len:4},...line(fanfare[0],'brass',.95),...chord(voicing,0,16,'strings',.5));
   if(sec.bar===2)out.push({at:0,v:'timpani',n:51,vel:.8,len:4},...chord(voicing,0,16,'strings',.75),...chord(voicing.map(n=>n-12),0,16,'brass',.5),...line([[8,70,4],[12,75,4]],'brass',.8));
   if(sec.bar===3)out.push(...chord(voicing,0,16,'strings',.7),...line([[0,77,8],[8,72,8]],'brass',.85),...roll(8,16,12,53,.3,.9));
   return out;
  }
  // Pizzicato walking bass under everything but the coda.
  if(sec.name!=='coda')out.push(...[0,4,8,12].map((at,i)=>({at,v:'pizz' as const,n:i%2?bass+7:bass,vel:i===0?.9:.65,len:2})));
  if(sec.name==='strings'){
   out.push(...chord(voicing,0,16,'strings',.55),...line(song[sec.bar],'strings',.85));
   if(sec.bar>=4)out.push(...line(song[sec.bar].map(([a,n,l])=>[a,n-12,l] as const),'brass',.45));
   if(sec.bar%2===1)out.push(...line([[12,top[2]+12,2],[14,top[1]+12,2]],'glock',.5));
   out.push({at:0,v:'timpani',n:low,vel:.55,len:4});
  }
  if(sec.name==='fanfare'){
   if(sec.bar===0)out.push({at:0,v:'crash',vel:.7,len:4});
   out.push(...line(fanfare[sec.bar],'brass',.95),...chord(voicing.map(n=>n-12),0,7,'brass',.5),...chord(voicing.map(n=>n-12),8,7,'brass',.45),...chord(voicing,0,16,'strings',.5));
   out.push({at:0,v:'timpani',n:low,vel:.85,len:4},{at:8,v:'timpani',n:low+7>53?low-5:low+7,vel:.6,len:4});
   out.push(...vary(steps(sec.bar===7?'X.x.X.x.rrrrX.X.':'X..x....X..x....','march',.75),rand));
  }
  if(sec.name==='romance'){
   out.push(...chord(voicing,0,16,'strings',.6),...line(romance[sec.bar],'strings',.9),...chord(top,0,16,'choir',.35));
   // Harp climbing the chord in eighths.
   const harp=[...voicing,...top];out.push(...harp.concat(harp.slice(1,3).map(n=>n+12)).slice(0,8).map((n,i)=>({at:i*2,v:'harp' as const,n,vel:.55+i*.04,len:2})));
   if(sec.bar===0||sec.bar===4)out.push({at:0,v:'timpani',n:low,vel:.5,len:4});
  }
  if(sec.name==='coda'){
   out.push(...chord(voicing,0,16,'strings',.5),...line([[0,top[2]+12,4],[4,top[1]+12,4],[8,top[0]+12,8]],'glock',.45));
   out.push(...[0,4,8,12].map(at=>({at,v:'harp' as const,n:voicing[at/4%voicing.length]+12,vel:.5,len:4})));
   if(sec.bar===3)out.push(...roll(0,16,20,53,.25,1),{at:0,v:'swell',vel:.8,len:16},...chord(voicing.map(n=>n-12),0,16,'brass',.6));
  }
  return out;
 },
};
