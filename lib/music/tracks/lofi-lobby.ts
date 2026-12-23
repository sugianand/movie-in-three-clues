import {chord,line,sectionAt,steps,vary} from '../compose.ts';
import type {Hit,TrackDef} from '../types.ts';

/*
 * Lo-fi Lobby: chill lo-fi beats for menus and waiting rooms. E-flat major, 76 BPM, lazy swing.
 * Dusty electric piano on jazzy ii-V-I-vi changes, a round bass, soft boom-bap drums, vinyl dust and tape wobble.
 * Every chord voicing and melody here is original.
 */
const sections=[{name:'intro',bars:4},{name:'beat',bars:8},{name:'tune',bars:8},{name:'turn',bars:8},{name:'drift',bars:4}] as const;
// [bass, voicing]. A: Fm9 Bb13 Ebmaj9 Cm9.  C: Abmaj7 Gm7 Fm7 Bb7sus.
const home:readonly (readonly [number,readonly number[]])[]=[[41,[56,60,63,67]],[46,[56,62,67]],[39,[55,58,62,65]],[48,[51,55,58,62]]];
const turn:readonly (readonly [number,readonly number[]])[]=[[44,[55,60,63]],[43,[53,58,62]],[41,[51,56,60]],[46,[56,63,65]]];
const tune:readonly (readonly (readonly [number,number,number])[])[]=[
 [[0,72,3],[3,70,1],[4,68,4],[10,67,2],[12,65,4]],
 [[2,67,2],[4,70,6],[12,74,4]],
 [[0,75,6],[6,74,2],[8,70,8]],
 [[4,67,2],[6,70,2],[8,72,8]],
 [[0,72,2],[2,75,2],[4,74,4],[10,72,2],[12,70,4]],
 [[0,68,6],[8,67,2],[10,65,6]],
 [[0,67,4],[4,70,4],[8,75,6]],
 [[2,74,4],[8,72,8]],
];
const answer:readonly (readonly (readonly [number,number,number])[])[]=[
 [[4,72,2],[6,75,6]],[[2,74,2],[4,70,8]],[[0,68,4],[6,72,2],[8,70,6]],[[0,65,2],[2,68,2],[4,70,10]],
];
const below=(n:number)=>[53,51,50,48,46,44,43,41,39,38,36,34].find(x=>x<n)??n;

export const lofiLobby:TrackDef={
 id:'lofi-lobby',bpm:76,swing:.22,root:3,scale:[0,2,4,5,7,9,11],keyName:'E♭ major',
 sections,loopFrom:4,delayBeats:.75,feedback:.32,reverb:.3,trim:.4,pump:0,tone:5600,wobble:9,human:16,
 mix:{
  keys:{gain:1.25,rev:.35,dly:.12},kick:{gain:1.1},snare:{gain:.7,rev:.25},rim:{gain:.7,pan:-.2,rev:.2},hat:{gain:.7,pan:.25},openHat:{gain:.35,pan:.3},
  bass:{gain:1.1},pad:{gain:.55,rev:.5},crackle:{gain:.9,pan:-.1},glock:{gain:.5,pan:.2,rev:.5,dly:.3},
 },
 bar(bar,rand){
  const sec=sectionAt(sections,bar),out:Hit[]=[],turnBars=sec.name==='turn',[root,voicing]=(turnBars?turn:home)[sec.bar%4];
  const next=(turnBars?turn:home)[(sec.bar+1)%4][0];
  // Dust on the record, everywhere.
  for(let i=0,k=4+Math.floor(rand()*6);i<k;i++)out.push({at:rand()*16,v:'crackle',vel:.25+rand()*.7,len:.2});
  // The keys: a lazy chord, a soft push on the "and" of two, and a re-strike.
  out.push(...chord(voicing,0,7,'keys',.62),...chord(voicing.slice(-2),7,2,'keys',.34),...chord(voicing,10,6,'keys',.5));
  if(sec.name==='intro'||sec.name==='turn'||sec.name==='drift')out.push(...chord(voicing.map(n=>n-12).slice(0,3),0,16,'pad',.4,{x:900}));
  const drums=sec.name!=='intro'||sec.bar===3;
  if(sec.name!=='intro'){
   out.push({at:0,v:'bass',n:root,vel:.85,len:5,x:320},{at:6,v:'bass',n:root+12,vel:.5,len:2,x:320},{at:10,v:'bass',n:root,vel:.7,len:3,x:320},{at:14,v:'bass',n:below(next),vel:.55,len:2,x:320});
  }
  if(drums&&sec.name!=='drift'){
   const fill=sec.last&&sec.name!=='intro';
   out.push(...vary(steps(sec.name==='intro'?'..........X.....':fill?'X......x..X..x..':'X......x..X.....','kick',.85),rand));
   if(sec.name!=='intro')out.push(...vary(steps('....X.......X...','snare',.62),rand),...vary(steps('.......o.......o','rim',.6),rand));
   out.push(...vary(steps(sec.name==='turn'?'x.x.x.x.x.x.x.o.':'x.o.x.oxx.o.x.ox','hat',.7),rand,.3));
   if(sec.name==='turn'&&sec.bar%2===1)out.push({at:14,v:'openHat',vel:.6,len:2});
  }
  if(sec.name==='drift'){out.push(...steps('X.........X.....','kick',.5),...steps('....o.......o...','rim',.7));}
  if(sec.name==='tune')out.push(...line(tune[sec.bar],'keys',.8));
  if(sec.name==='turn'&&sec.bar>=4)out.push(...line(answer[sec.bar-4],'glock',.5));
  if(sec.name==='intro'&&sec.bar<2)out.push(...line(answer[sec.bar+2],'glock',.4));
  return out;
 },
};
