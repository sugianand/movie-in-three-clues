import type {PracticeMode,PracticePool,PracticeRound} from './practice.ts';
import {survivalLives,survivalMaxLives,survivalTitles} from './survival.ts';

/* Spoiler-free 1080x1350 PNG result card drawn with <canvas>. Only scores and clue outcomes ever reach the card: no titles, clues or guesses. */
export const cardWidth=1080,cardHeight=1350;
export const cardUrl='movie-in-three-clues.vercel.app';
export const cardUrlHref='https://movie-in-three-clues.vercel.app/';

export type CellOutcome='c1'|'c2'|'c3'|'miss'|'skip'|'unused'|'placed'|'hi'|'mid'|'low';
export type ShareCardStat={label:string;value:string};
export type ShareCardData={
 kind:'practice'|'daily'|'multiplayer'|'rewind'|'cap'|'faceoff'|'scratch'|'string'|'four'|'main'|'read'|'box'|'cut'|'scroll'|'claw'|'tic'|'warm'|'beat'|'fuse'|'seen'|'hop'|'jump';
 mode:string;          // chip text, e.g. SURVIVAL
 subtitle:string;      // pool, premiere number, match format
 score:number;
 scoreLabel:string;    // e.g. POINTS
 cells:CellOutcome[];
 stats:ShareCardStat[]; // streak, rank, lives... max 3 shown
 badge?:string;        // e.g. NEW BEST
 tagline:string;
 gridTitle?:string;                // defaults to CLUE BY CLUE
 legend?:[CellOutcome,string][];    // defaults to the three clues plus MISS
};

const poolNames:Record<PracticePool,string>={mixed:'Mixed movies',indian:'Indian',hollywood:'Hollywood',tv:'TV shows'};
const safeText=(v:string,max=40)=>String(v).replace(/[\u0000-\u001f]/g,' ').slice(0,max);
export const outcomeFor=(r:Pick<PracticeRound,'points'|'solvedOn'>):CellOutcome=>r.points>0?(['c1','c2','c3'] as const)[r.solvedOn-1]??'c3':'miss';

const modeNames:Record<PracticeMode,string>={classic:'CLASSIC',blitz:'BLITZ',survival:'SURVIVAL'};
export function practiceCardData(mode:PracticeMode,pool:PracticePool,rounds:PracticeRound[],o:{bestStreak?:number;isNewBest?:boolean;personalBest?:number;peek?:boolean}={}):ShareCardData{
 const score=rounds.reduce((s,r)=>s+r.points,0),solved=rounds.filter(r=>r.points>0).length;
 let streak=0,best=0;for(const r of rounds){streak=r.points>0?streak+1:0;best=Math.max(best,streak);}
 const stats:ShareCardStat[]=[];
 if(mode==='survival'){stats.push({label:'LIVES',value:'♥'.repeat(survivalLives(rounds))+'♡'.repeat(survivalMaxLives-survivalLives(rounds))},{label:'SURVIVED',value:String(survivalTitles(rounds))});}
 else stats.push({label:'SOLVED',value:`${solved}/${rounds.length}`});
 stats.push({label:'BEST STREAK',value:String(o.bestStreak??best)});
 if(o.personalBest&&stats.length<3)stats.push({label:'PERSONAL BEST',value:String(o.personalBest)});
 return {kind:'practice',mode:`${modeNames[mode]} MODE`,subtitle:`Solo practice · ${o.peek?'Poster Peek · ':''}${poolNames[pool]}`,score,scoreLabel:'POINTS',cells:rounds.length?rounds.map(outcomeFor):['miss'],stats,badge:o.isNewBest&&score>0?'NEW PERSONAL BEST':undefined,
  tagline:mode==='survival'?'How long can you last?':mode==='blitz'?'90 seconds. Beat my score.':'Can you beat my score?'};
}
export function dailyCardData(r:{number:number;date:string;score:number;marks:('hit'|'miss'|'skip')[]},streak?:number):ShareCardData{
 const hit=r.marks.indexOf('hit');
 const cells:CellOutcome[]=[0,1,2].map(i=>{const m=r.marks[i];return m==='hit'?(['c1','c2','c3'] as const)[i]:m==='skip'?'skip':m==='miss'?'miss':'unused';});
 const stats:ShareCardStat[]=[{label:'SOLVED ON',value:hit>=0?`CLUE ${hit+1}`:'NOT TODAY'}];
 if(streak!==undefined&&streak>0)stats.push({label:'DAILY STREAK',value:`${streak} ${streak===1?'DAY':'DAYS'}`});
 return {kind:'daily',mode:'DAILY PREMIERE',subtitle:`#${r.number} · ${safeText(r.date,10)}`,score:r.score,scoreLabel:'OF 300 POINTS',cells,stats,tagline:r.score===300?'One clue. That is all I needed.':'Same movie for everyone. Your turn.'};
}
type MpShape={totalRounds:number;matchMode:string;me:{id:string};players:{id:string;name:string;score:number;out?:boolean}[];recap:{round:number;solvers:{id?:string;name:string;clue:number}[]}[]};
export function multiplayerCardData(r:MpShape):ShareCardData{
 const me=r.players.find(p=>p.id===r.me.id);
 const score=me?.score??0,out=!!me?.out,rank=1+r.players.filter(p=>!!p.out===out?p.score>score:!p.out).length; // Elimination: survivors rank above anyone knocked out
 const cells=Array.from({length:r.totalRounds},(_,round)=>{
  const solve=r.recap.find(x=>x.round===round)?.solvers.find(p=>p.id?p.id===r.me.id:p.name===me?.name);
  return solve&&solve.clue>=1&&solve.clue<=3?(['c1','c2','c3'] as const)[solve.clue-1]:'miss' as CellOutcome;
 });
 return {kind:'multiplayer',mode:'MOVIE NIGHT',subtitle:`${r.matchMode==='teams'?'Teams':r.matchMode==='elimination'?'Elimination':'Free for all'} · ${r.totalRounds} ${r.totalRounds===1?'round':'rounds'}`,score,scoreLabel:'POINTS',cells,
  stats:[{label:'RANK',value:`#${rank} of ${r.players.length}`},{label:'SOLVED',value:`${cells.filter(c=>c!=='miss').length}/${cells.length}`}],badge:rank===1?'WINNER':undefined,tagline:rank===1?'Run it back?':'Rematch?'};
}

/* Layout helpers (pure) */
export type Placed={x:number;y:number;size:number;outcome:CellOutcome};
/** Wordle-style grid: centered rows, square cells sized to fit the box. At most `maxCells` are drawn; `hidden` counts the rest. */
export function gridLayout(cells:CellOutcome[],box:{x:number;y:number;w:number;h:number},o:{gap?:number;maxCells?:number;maxSize?:number}={}){
 const gap=o.gap??14,maxCells=o.maxCells??40,maxSize=o.maxSize??120;
 const shown=cells.slice(0,maxCells),n=shown.length,hidden=cells.length-n;
 if(!n)return {cells:[] as Placed[],hidden,size:0,cols:0};
 let best={size:0,cols:1};
 for(let cols=1;cols<=n;cols++){
  const rows=Math.ceil(n/cols),size=Math.min(maxSize,Math.floor((box.w-gap*(cols-1))/cols),Math.floor((box.h-gap*(rows-1))/rows));
  if(size>=best.size)best={size,cols};
 }
 const {size,cols}=best,rows=Math.ceil(n/cols),totalH=rows*size+(rows-1)*gap;
 const placed:Placed[]=[];
 for(let i=0;i<n;i++){
  const row=Math.floor(i/cols),inRow=row===rows-1?n-row*cols:cols,rowW=inRow*size+(inRow-1)*gap;
  placed.push({x:Math.round(box.x+(box.w-rowW)/2+(i%cols)*(size+gap)),y:Math.round(box.y+(box.h-totalH)/2+row*(size+gap)),size,outcome:shown[i]});
 }
 return {cells:placed,hidden,size,cols};
}
/** Largest font size (down to `min`) whose measured width fits `maxWidth`. */
export function fitFont(measure:(px:number)=>number,start:number,maxWidth:number,min=20){
 let px=start;while(px>min&&measure(px)>maxWidth)px-=2;return px;
}
export const outcomeColors:Record<CellOutcome,{fill:string;ink:string}>={
 c1:{fill:'#c6ff3d',ink:'#0b0d12'},c2:{fill:'#ffd23f',ink:'#0b0d12'},c3:{fill:'#ff8a3d',ink:'#0b0d12'},
 miss:{fill:'#2a2f48',ink:'#8e97b8'},skip:{fill:'#1e2236',ink:'#8e97b8'},unused:{fill:'#14172a',ink:'#4b5273'},placed:{fill:'#c6ff3d',ink:'#0b0d12'},
 hi:{fill:'#c6ff3d',ink:'#0b0d12'},mid:{fill:'#ffd23f',ink:'#0b0d12'},low:{fill:'#ff8a3d',ink:'#0b0d12'},
};
export const outcomeGlyph=(o:CellOutcome)=>o==='c1'?'1':o==='c2'?'2':o==='c3'?'3':o==='miss'?'×':o==='skip'?'–':o==='hi'?'★':o==='placed'||o==='mid'||o==='low'?'✓':'·';
export const shareCardFilename=(d:Pick<ShareCardData,'kind'|'mode'>)=>`three-clues-${d.kind}-${d.mode.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}.png`;
export const shareCardAlt=(d:ShareCardData)=>`Three Clues ${d.mode} result card: ${d.score} ${d.scoreLabel.toLowerCase()}. ${d.cells.length} ${d.kind==='rewind'?'placements':d.kind==='cap'?'calls':d.kind==='scratch'?'tickets':d.kind==='string'?'guesses':d.kind==='four'?'puzzles':d.kind==='main'||d.kind==='box'||d.kind==='beat'?'titles':d.kind==='read'?'chats':d.kind==='cut'?'scenes':d.kind==='scroll'?'posts':d.kind==='claw'?'prizes':d.kind==='tic'?'squares':d.kind==='warm'?'guesses':d.kind==='fuse'?'bombs':d.kind==='seen'?'rounds':d.kind==='hop'?'hops':d.kind==='jump'?'cuts':'clue outcomes'} shown as colored squares. No spoilers.`;

const A='#3d63f5',B='#a855f7',C='#22d3ee',LIME='#c6ff3d';
const display="Unbounded,'Arial Black',system-ui,sans-serif",body="Outfit,'DM Sans',ui-sans-serif,system-ui,sans-serif";
type Ctx=CanvasRenderingContext2D;
function rr(ctx:Ctx,x:number,y:number,w:number,h:number,r:number){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
function text(ctx:Ctx,s:string,x:number,y:number,font:string,fill:string|CanvasGradient,align:CanvasTextAlign='left',spacing='0px'){
 ctx.font=font;ctx.fillStyle=fill;ctx.textAlign=align;ctx.textBaseline='alphabetic';
 if('letterSpacing' in ctx)(ctx as Ctx&{letterSpacing:string}).letterSpacing=spacing;
 ctx.fillText(s,x,y);
 if('letterSpacing' in ctx)(ctx as Ctx&{letterSpacing:string}).letterSpacing='0px';
}
/** Draws the whole card onto a 1080x1350 context. */
export function drawShareCard(ctx:Ctx,d:ShareCardData){
 const W=cardWidth,H=cardHeight;
 const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#0b0d1a');bg.addColorStop(.55,'#150f2e');bg.addColorStop(1,'#0a1630');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
 const glow=(x:number,y:number,r:number,c:string)=>{const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,c);g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);};
 glow(900,260,620,'rgba(168,85,247,.38)');glow(120,1180,640,'rgba(34,211,238,.24)');glow(540,640,520,'rgba(61,99,245,.18)');
 ctx.strokeStyle='rgba(255,255,255,.14)';ctx.lineWidth=3;rr(ctx,28,28,W-56,H-56,44);ctx.stroke();
 // Logo
 const lg=ctx.createLinearGradient(80,70,170,160);lg.addColorStop(0,C);lg.addColorStop(.5,A);lg.addColorStop(1,'#ff2bd6');ctx.fillStyle='#07080f';rr(ctx,80,72,92,92,26);ctx.fill();ctx.strokeStyle=lg;ctx.lineWidth=5;ctx.stroke();
 // The 3C monogram with its cyan and magenta split.
 for(const [dx,fill] of [[-3,'#00f0ff'],[3,'#ff2bd6'],[0,'#fff']] as const)text(ctx,'3C',124+dx,134,`900 44px ${display}`,fill,'center','-5px');
 text(ctx,'THREE',196,113,`900 38px ${display}`,'#fff','left','-1px');text(ctx,'CLUES',196,158,`900 38px ${display}`,'#fff','left','-1px');
 // Mode chip
 ctx.font=`800 30px ${body}`;const chipText=d.mode,cw=Math.min(W-160,ctx.measureText(chipText).width+72);
 ctx.fillStyle='rgba(198,255,61,.12)';rr(ctx,80,226,cw,64,32);ctx.fill();ctx.strokeStyle='rgba(198,255,61,.6)';ctx.lineWidth=3;ctx.stroke();
 text(ctx,chipText,80+cw/2,268,`800 30px ${body}`,LIME,'center','3px');
 const sub=fitFont(px=>{ctx.font=`600 ${px}px ${body}`;return ctx.measureText(d.subtitle).width;},34,920);
 text(ctx,d.subtitle,80,342,`600 ${sub}px ${body}`,'rgba(255,255,255,.78)');
 if(d.badge){ctx.font=`900 26px ${body}`;const bw=ctx.measureText(d.badge).width+48;ctx.fillStyle=LIME;rr(ctx,W-80-bw,236,bw,48,24);ctx.fill();text(ctx,d.badge,W-80-bw/2,270,`900 26px ${body}`,'#0b0d12','center','2px');}
 // Score
 const scoreStr=String(d.score),sp=fitFont(px=>{ctx.font=`900 ${px}px ${display}`;return ctx.measureText(scoreStr).width;},260,920,90);
 const sg=ctx.createLinearGradient(80,380,W-80,574);sg.addColorStop(0,C);sg.addColorStop(.5,'#6f8bff');sg.addColorStop(1,B);
 text(ctx,scoreStr,80,574,`900 ${sp}px ${display}`,sg,'left','-6px');
 text(ctx,d.scoreLabel,84,628,`800 34px ${body}`,'rgba(255,255,255,.7)','left','5px');
 // Stat pills
 const stats=d.stats.slice(0,3),gap=20,pw=(920-gap*(stats.length-1))/Math.max(1,stats.length);
 stats.forEach((s,i)=>{
  const x=80+i*(pw+gap);ctx.fillStyle='rgba(255,255,255,.07)';rr(ctx,x,664,pw,136,28);ctx.fill();ctx.strokeStyle='rgba(255,255,255,.16)';ctx.lineWidth=2;ctx.stroke();
  const vf=fitFont(px=>{ctx.font=`900 ${px}px ${display}`;return ctx.measureText(s.value).width;},46,pw-40,22);
  text(ctx,s.value,x+pw/2,731,`900 ${vf}px ${display}`,'#fff','center');text(ctx,s.label,x+pw/2,776,`800 21px ${body}`,'rgba(255,255,255,.62)','center','3px');
 });
 // Grid
 text(ctx,d.gridTitle??'CLUE BY CLUE',80,872,`800 24px ${body}`,'rgba(255,255,255,.62)','left','5px');
 const grid=gridLayout(d.cells,{x:80,y:896,w:920,h:290},{maxSize:104,gap:14,maxCells:36});
 for(const c of grid.cells){
  const col=outcomeColors[c.outcome];ctx.fillStyle=col.fill;rr(ctx,c.x,c.y,c.size,c.size,Math.round(c.size*.22));ctx.fill();
  if(c.outcome==='c1'||c.outcome==='c2'||c.outcome==='c3'||c.outcome==='placed'){ctx.shadowColor=col.fill;ctx.shadowBlur=18;rr(ctx,c.x,c.y,c.size,c.size,Math.round(c.size*.22));ctx.fill();ctx.shadowBlur=0;}
  text(ctx,outcomeGlyph(c.outcome),c.x+c.size/2,c.y+c.size/2+Math.round(c.size*.17),`900 ${Math.round(c.size*.5)}px ${display}`,col.ink,'center');
 }
 if(grid.hidden>0)text(ctx,`+${grid.hidden} more`,W-80,872,`800 24px ${body}`,'rgba(255,255,255,.62)','right','2px');
 // Legend
 const legend:[CellOutcome,string][]=d.legend??[['c1','CLUE 1'],['c2','CLUE 2'],['c3','CLUE 3'],['miss','MISS']];
 let lx=80;for(const [o,l] of legend){ctx.fillStyle=outcomeColors[o].fill;rr(ctx,lx,1196,26,26,8);ctx.fill();text(ctx,l,lx+38,1218,`700 22px ${body}`,'rgba(255,255,255,.7)','left','1px');ctx.font=`700 22px ${body}`;lx+=38+ctx.measureText(l).width+36;}
 // Footer
 const fg=ctx.createLinearGradient(80,0,W-80,0);fg.addColorStop(0,C);fg.addColorStop(.5,A);fg.addColorStop(1,B);ctx.fillStyle=fg;rr(ctx,80,1258,920,64,20);ctx.fill();
 const tf=fitFont(px=>{ctx.font=`800 ${px}px ${body}`;return ctx.measureText(`${d.tagline}  ·  ${cardUrl}`).width;},27,860,16);
 text(ctx,`${d.tagline}  ·  ${cardUrl}`,W/2,1299,`800 ${tf}px ${body}`,'#fff','center');
}

/** Wait (briefly) for the page fonts so the card matches the app; falls back silently. */
async function loadFonts(){
 try{
  const f=(typeof document!=='undefined'?document.fonts:undefined);if(!f)return;
  await Promise.race([Promise.all([f.load(`900 64px Unbounded`),f.load(`800 30px Outfit`),f.load(`600 30px Outfit`)]),new Promise(r=>setTimeout(r,1500))]);
 }catch{}
}
export async function renderShareCardPng(d:ShareCardData):Promise<Blob>{
 await loadFonts();
 const canvas=document.createElement('canvas');canvas.width=cardWidth;canvas.height=cardHeight;
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image export is unavailable here. You can still share the text result.');
 drawShareCard(ctx,d);
 return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Image export failed. Try the text result.')),'image/png'));
}
/** Native share with the PNG when the browser can; otherwise tells the caller to download it. */
export async function shareOrDownload(file:File,text:string):Promise<'shared'|'downloaded'|'cancelled'>{
 try{
  if(typeof navigator!=='undefined'&&typeof navigator.share==='function'&&navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:'Three Clues',text});return 'shared';}
 }catch(e){if((e as Error)?.name==='AbortError')return 'cancelled';}
 const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
 return 'downloaded';
}
