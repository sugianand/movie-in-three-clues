import {chord,line,sectionAt,steps,vary} from '../compose.ts';
import type {Hit,TrackDef} from '../types.ts';

/*
 * Mass Entry: a Tamil mass hero-intro BGM. D Phrygian dominant (D Eb F# G A Bb C), 96 BPM.
 * Thappattai-style frame-drum slaps in a 3+3+2 kuthu pulse, low parai strokes, heavy sliding 808, punchy brass stabs
 * on D and E-flat major, a whistle hook, shouted "hey!" hits, a riser and a big drop. The hook, stabs and brass line
 * are original.
 */
const sections=[{name:'arrive',bars:4},{name:'build',bars:4},{name:'drop',bars:8},{name:'march',bars:8},{name:'tease',bars:4},{name:'again',bars:4}] as const;
type N=readonly (readonly [number,number,number])[];
const D=[62,66,69],Eb=[63,67,70],Gm=[55,58,62],Cm=[60,63,67];
const hook:readonly N[]=[
 [[0,74,3],[3,74,1],[4,81,4],[8,79,2],[10,78,2],[12,79,4]],
 [[0,78,3],[3,79,1],[4,78,2],[6,75,2],[8,74,6],[14,72,2]],
 [[0,70,3],[3,70,1],[4,75,4],[8,74,2],[10,75,2],[12,79,4]],
 [[0,78,6],[6,75,2],[8,74,8]],
];
const horns:readonly N[]=[[[0,67,6],[6,70,2],[8,74,8]],[[0,75,6],[6,74,2],[8,70,8]],[[0,72,6],[6,70,2],[8,67,4],[12,63,4]],[[0,66,8],[8,62,8]]];
const drop=[{ch:D,b:38},{ch:D,b:38},{ch:Eb,b:39},{ch:D,b:38}],march=[{ch:Gm,b:43},{ch:Eb,b:39},{ch:Cm,b:48},{ch:D,b:38}];
const kuthu='X.oX.oX.X.oX.oX.',double='XoXoX.xoXoXoX.xo';

export const massEntry:TrackDef={
 id:'mass-entry',bpm:96,swing:.06,root:2,scale:[0,1,4,5,7,8,10],keyName:'D Phrygian dominant',
 sections,loopFrom:4,delayBeats:.5,feedback:.3,reverb:.4,trim:.28,pump:.4,human:8,
 mix:{
  kick:{gain:1.05},sub:{gain:1.05},tappu:{gain:.95,pan:.18,rev:.15},parai:{gain:.95,pan:-.15,rev:.15},clap:{gain:.8,rev:.45},shaker:{gain:.55,pan:.35},
  stab:{gain:1.1,rev:.3,pump:true},brass:{gain:1,pan:-.1,rev:.35,pump:true},whistle:{gain:1,pan:.08,rev:.45,dly:.3},lead:{gain:.5,pan:.25,rev:.3,dly:.2,pump:true},
  hey:{gain:1,rev:.4,dly:.15},pad:{gain:.7,rev:.5,pump:true},riser:{gain:.8,rev:.3},crash:{gain:.5,rev:.4},swell:{gain:.6,rev:.4},
 },
 bar(bar,rand){
  const sec=sectionAt(sections,bar),out:Hit[]=[],q=sec.bar%4;
  const heyAt=(at:number,vel=.9)=>out.push({at,v:'hey',n:57,vel,len:2});
  if(sec.name==='arrive'){
   // A drone and the whistle in a big empty room, one slap per beat, then the crowd.
   out.push(...chord([38,45,50],0,16,'pad',.7,{x:600}));
   if(sec.bar<2)out.push(...line(hook[sec.bar],'whistle',.8));
   out.push(...steps(sec.bar<3?'X.......X.......':'X...X...X.X.rrrr','tappu',.75),...steps('X...............','parai',.8));
   if(sec.bar===3)heyAt(0,1);
   return out;
  }
  const {ch,b}=(sec.name==='march'?march:drop)[q];
  if(sec.name==='build'){
   out.push(...chord([38,45,50],0,16,'pad',.6,{x:500+sec.bar*250}),...vary(steps(sec.bar<2?'X..X..X.X..X..X.':kuthu,'tappu',.85),rand),...steps('X.....X...X.....','parai',.8),...chord(ch,0,2,'stab',.8));
   out.push(...steps(sec.bar<2?'x.x.x.x.x.x.x.x.':'xxxxxxxxxxxxxxxx','shaker',.5+sec.bar*.1));
   if(sec.bar<2)out.push(...line(hook[sec.bar+2],'whistle',.6));
   if(sec.bar===2)out.push({at:0,v:'riser',vel:.9,len:32});
   if(sec.bar===3){
    // The last beat is held breath: everything stops for the "hey!".
    out.push(...steps('rrrrrrrr','tappu',.9).map((h,i)=>({...h,vel:.4+i*.04})),...steps('X.X.X.X.','clap',.8));heyAt(12,1);
   }
   return out;
  }
  if(sec.name==='tease'){
   out.push(...steps('X.....X...X.....','parai',.85),...vary(steps('X...X...X...X.o.','tappu',.7),rand));
   out.push({at:0,v:'sub',n:b,vel:.9,len:6,x:b+7},{at:8,v:'sub',n:b+7,vel:.8,len:6,x:b});
   if(sec.bar<2)out.push(...line(hook[sec.bar].slice(0,3),'whistle',.7));
   if(sec.bar===2)out.push({at:0,v:'riser',vel:.9,len:32},...chord(ch,0,2,'stab',.7),...chord(ch,6,2,'stab',.7));
   if(sec.bar===3){out.push(...steps('rrrrrrrr','tappu',.9).map((h,i)=>({...h,vel:Math.min(1,.4+i*.04)})),...steps('XXXXXXXX','clap',.75));heyAt(12,1);}
   return out;
  }
  // Drop, march and the second drop share the engine room.
  const big=sec.name!=='march';
  out.push(...steps('X.....X...X.....','kick',1),{at:0,v:'sub',n:b,vel:1,len:5},{at:6,v:'sub',n:b,vel:.85,len:4},{at:10,v:'sub',n:b,vel:.9,len:5,x:q===3?b+7:undefined});
  out.push(...vary(steps(big?kuthu:double,'tappu',.9),rand),...steps('X.....X...X.....','parai',.7),...steps('....X.......X...','clap',.9),...vary(steps('xxXxxxXxxxXxxxXx','shaker',.6),rand,.3));
  if(sec.bar===0)out.push({at:0,v:'crash',vel:.9,len:8});
  if(big){
   out.push(...chord(ch,0,2,'stab',1),...chord(ch,3,2,'stab',.85),...chord(ch,6,2,'stab',.9),...chord(ch,10,4,'brass',.7));
   out.push(...line(hook[q],'whistle',.95));
   if(sec.bar>=4||sec.name==='again')out.push(...line(hook[q],'lead',.6).map(h=>({...h,n:h.n!-12})));
   if(q===1||q===3)heyAt(12);
   if(sec.name==='again')heyAt(0,.8);
  }else{
   out.push(...line(horns[q],'brass',.9),...chord(ch,0,2,'stab',.8),...chord(ch,12,2,'stab',.7));
   if(q===1||q===3)out.push(...line([[8,81,2],[10,79,2],[12,78,4]],'whistle',.75));
   if(q===0||q===2)heyAt(0,.85);
  }
  if(sec.last&&sec.name!=='again')out.push(...steps('............rrrr','tappu',.8));
  return out;
 },
};
