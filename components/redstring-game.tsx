'use client';
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState,type CSSProperties} from 'react';
import {ArrowLeft,ArrowRight,Heart,Lightbulb,Link2,RotateCcw,Share2,Shuffle,Trophy,X} from 'lucide-react';
import {Art} from '@/components/cap-game';
import {CountUp,usePrimeJuice} from '@/components/juice';
import {ShareCardButton} from '@/components/share-card-button';
import {juice} from '@/lib/juice';
import {playJuice} from '@/lib/juice-sound';
import {buildPosterIndex,posterMap,posterSourcesUrl,posterUrl,type PosterSources} from '@/lib/poster-peek';
import {shuffle} from '@/lib/practice';
import {DailyFourNext} from '@/components/daily-four';
import {noteDaily} from '@/lib/daily-four-store';
import {awardProgress} from '@/lib/progression-store';
import {buildRsBoard,buyRsClue,groupOf,judge,linkLine,nextClue,parseRsChallenge,parseRsSave,pullString,replayRs,rsBank,rsCardData,rsClueCost,rsDailySeed,rsDay,rsGroupSize,rsGroups,rsHearts,rsLevels,rsMaxPoints,rsMistakes,rsNumber,rsPoints,rsShareText,rsStorageKey,rsWon,saveRsBest,saveRsDaily,startRs,type RsBoard,type RsGroup,type RsLevel,type RsRun,type RsSave} from '@/lib/redstring';
import {liveStreak,newSeed,untilNextReel} from '@/lib/rewind';

const reduced=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const readSave=():RsSave=>{try{return parseRsSave(localStorage.getItem(rsStorageKey));}catch{return parseRsSave(null);}};
const writeSave=(s:RsSave)=>{try{localStorage.setItem(rsStorageKey,JSON.stringify(s));}catch{}};
const firstChallenge=()=>parseRsChallenge(new URLSearchParams(window.location.search).get('string'));
const levelLabel=(l:RsLevel)=>rsLevels.find(o=>o.value===l)?.label??'';
const num=(n:number)=>n.toLocaleString('en-US');
/** Posters hang a little crooked, always the same way for the same title. */
const tilt=(id:number)=>((id*37)%7-3)*.7;
/** Longest word in a title, so the caption can shrink instead of breaking it. */
const longest=(title:string)=>Math.max(...title.split(/[\s-]+/).map(w=>w.length));
const names=(ids:readonly number[])=>ids.map(id=>rsBank[id].title);

/* ---------- The string ---------- */
type Pt={x:number;y:number};
export type StringState='slack'|'tight'|'snap';
/** One length of string between two pins. It hangs until it is pulled tight. */
const strand=(a:Pt,b:Pt,tight:boolean)=>{
 const len=Math.hypot(b.x-a.x,b.y-a.y)||1,sag=tight?0:Math.min(54,14+len*.2),bow=tight?0:(1-Math.abs(b.x-a.x)/len)*26;
 return `M${a.x} ${a.y}Q${(a.x+b.x)/2+bow} ${(a.y+b.y)/2+sag} ${b.x} ${b.y}`;
};
function Strings({pins,state}:{pins:readonly Pt[];state:StringState}){
 return <svg className="rs-strings" data-state={state} aria-hidden="true" focusable="false">
  {pins.slice(1).map((p,i)=><g key={i}><path className="rs-strand-shade" pathLength={1} d={strand(pins[i],p,state==='tight')}/><path className="rs-strand" pathLength={1} d={strand(pins[i],p,state==='tight')}/></g>)}
  {pins.map((p,i)=><g key={i} className="rs-pin" style={{transformOrigin:`${p.x}px ${p.y}px`}}><circle className="rs-pin-shade" cx={p.x+2} cy={p.y+4} r="9"/><circle className="rs-pin-head" cx={p.x} cy={p.y} r="9"/><circle className="rs-pin-shine" cx={p.x-3} cy={p.y-3} r="2.6"/></g>)}
 </svg>;
}

/** A finished group: four posters, one name. */
function CaseRow({group,at,slugs,found}:{group:RsGroup;at:number;slugs:Map<number,string>;found:boolean}){
 return <li className="rs-case" data-group={at} data-found={found}>
  <span className="rs-case-art" aria-hidden="true">{group.ids.map(id=><span key={id} data-poster={id}><Art slug={slugs.get(id)} title={rsBank[id].title} className="rs-case-img"/></span>)}</span>
  <div><p className="rs-case-role">{group.role==='star'?'All four star':'All four directed by'}</p><h3>{group.name.replace(', ',' and ')}</h3><p className="rs-case-titles">{names(group.ids).join(', ')}</p></div>
 </li>;
}

/** The setup screen shows the trick once: four posters, one string, one name. */
const demo=['the-departed','catch-me-if-you-can','django-unchained','the-revenant'];
const demoPins:Pt[]=[{x:52,y:42},{x:148,y:26},{x:244,y:46},{x:340,y:28}];
function Demo(){
 return <div className="rs-demo" aria-hidden="true">
  <div className="rs-demo-wall">{demo.map((slug,i)=><i key={slug} style={{backgroundImage:`url(${posterUrl(slug)})`,left:`${demoPins[i].x/392*100}%`,top:`${(demoPins[i].y-14)/196*100}%`,'--rs-tilt':`${[-4,3,-2,4][i]}deg`} as CSSProperties}/>)}
   <svg viewBox="0 0 392 196" className="rs-strings" data-state="slack">{demoPins.slice(1).map((p,i)=><path key={i} className="rs-strand" pathLength={1} style={{animationDelay:`${.5+i*.35}s`}} d={strand(demoPins[i],p,false)}/>)}{demoPins.map((p,i)=><g key={i} className="rs-pin" style={{transformOrigin:`${p.x}px ${p.y}px`,animationDelay:`${.3+i*.35}s`}}><circle className="rs-pin-head" cx={p.x} cy={p.y} r="8"/><circle className="rs-pin-shine" cx={p.x-3} cy={p.y-3} r="2.4"/></g>)}</svg></div>
  <p><span>All four star</span><b>Leonardo DiCaprio</b></p>
 </div>;
}

export function RedStringGame({onBack}:{onBack:()=>void}){
 const [slugs,setSlugs]=useState<Map<number,string>|null>(null),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 const [save,setSave]=useState<RsSave>(readSave),[now,setNow]=useState(()=>Date.now()),[level,setLevel]=useState<RsLevel>('stars'),[challenge,setChallenge]=useState(firstChallenge);
 const [run,setRun]=useState<RsRun|null>(null),[wall,setWall]=useState<number[]>([]),[picks,setPicks]=useState<number[]>([]),[ending,setEnding]=useState(false);
 const [pull,setPull]=useState<StringState>('slack'),[pins,setPins]=useState<Pt[]>([]),[toast,setToast]=useState<{text:string;tone:'warn'|'bad'|'good';n:number;float:string}|null>(null);
 const [day,setDay]=useState(''),[review,setReview]=useState(false),[isBest,setIsBest]=useState(false),[announce,setAnnounce]=useState(''),[note,setNote]=useState(''),[fallback,setFallback]=useState('');
 const heading=useRef<HTMLHeadingElement>(null),hud=useRef<HTMLDivElement>(null),board=useRef<HTMLDivElement>(null),grid=useRef<HTMLDivElement>(null),finish=useRef<HTMLButtonElement>(null),rects=useRef<Map<string,DOMRect>|null>(null),timers=useRef<number[]>([]),busy=useRef(false),runId=useRef(''),toastN=useRef(0);
 usePrimeJuice();
 const phase=!run?'setup':ending?'end':'run';

 useEffect(()=>{
  let live=true;
  fetch(posterSourcesUrl).then(r=>{if(!r.ok)throw new Error('poster list');return r.json();}).then(d=>{if(live)setSlugs(posterMap(buildPosterIndex(d as PosterSources),rsBank,rsBank.keys()));}).catch(()=>{if(live)setFailed(true);});
  return()=>{live=false;};
 },[attempt]);
 useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),30_000);return()=>clearInterval(id);},[]);
 useEffect(()=>{window.scrollTo({top:0});if(phase!=='run')heading.current?.focus({preventScroll:true});},[phase]);
 useEffect(()=>()=>{timers.current.forEach(clearTimeout);},[]);
 const later=(fn:()=>void,ms:number)=>{timers.current.push(window.setTimeout(fn,reduced()?0:ms));};

 const ids=useMemo(()=>slugs?[...rsBank.keys()].filter(i=>slugs.has(i)):[],[slugs]);
 const today=rsDay(now),startedToday=save.daily?.day===today,doneToday=save.streak.last===today,streakDays=liveStreak(save.streak,today);
 const target=challenge&&run?.kind==='free'&&run.seed===challenge.seed&&run.level===challenge.level?challenge.target:0;
 const points=run?rsPoints(run):0,open=run?wall.filter(id=>!run.solved.includes(groupOf(run.board,id))):[];
 const hints=run?run.clues.filter(i=>!run.solved.includes(i)):[],canBuy=!!run&&nextClue(run)>=0;

 const keep=(s:RsSave)=>{setSave(s);writeSave(s);};
 /** On a short screen the bottom posters push the hearts under the page header, and the verdict with them. */
 const hudAway=()=>(hud.current?.getBoundingClientRect().bottom??Infinity)<110;
 /** `full` is for screen readers, and for a verdict that has to float because the hearts are out of view. */
 const say=(text:string,tone:'warn'|'bad'|'good',full=text)=>{setToast({text,tone,n:++toastN.current,float:hudAway()?full:''});setAnnounce(full);};
 useEffect(()=>{if(!toast)return;const id=setTimeout(()=>setToast(null),toast.float?3600:2600);return()=>clearTimeout(id);},[toast]);

 function begin(r:RsRun,seen=false){
  runId.current=String(Date.now());busy.current=false;rects.current=null;
  setRun(r);setWall(r.board.tiles);setPicks([]);setPull('slack');setEnding(r.over);setReview(seen);setIsBest(false);setNote('');setFallback('');setToast(null);
  setAnnounce('Sixteen posters. Pin four that share a star or a director, then pull the string.');
 }
 const lay=(seed:string,l:RsLevel|'daily'):RsBoard|null=>buildRsBoard(ids,rsBank,seed,l);
 function startDaily(){
  const d=rsDay(Date.now()),seed=rsDailySeed(d),b=lay(seed,'daily');if(!b){setFailed(true);return;}
  const r=replayRs(seed,b,save.daily?.day===d?save.daily:undefined);
  setDay(d);begin(r,r.over);if(r.over)noteDaily('string',d,rsPoints(r));
 }
 function startFree(l:RsLevel,seed:string){const b=lay(seed,l);if(!b){setFailed(true);return;}setDay(rsDay(Date.now()));begin(startRs('free',l,seed,b));}
 function fresh(){setChallenge(null);window.history.replaceState(null,'','?string=1');startFree(run?.kind==='free'?run.level:level,newSeed());}
 function toSetup(){setRun(null);setEnding(false);setChallenge(null);setNow(Date.now());window.history.replaceState(null,'','?string=1');}

 /* ---------- Where the pins go ---------- */
 const measure=useCallback(()=>{
  const box=board.current;if(!box)return;
  const o=box.getBoundingClientRect();
  setPins(picks.flatMap(id=>{const r=box.querySelector(`[data-tile="${id}"]`)?.getBoundingClientRect();return r?[{x:Math.round(r.left-o.left+r.width/2),y:Math.round(r.top-o.top+9)}]:[];}));
 },[picks]);
 useLayoutEffect(measure,[measure,run,wall]);
 useEffect(()=>{
  const box=board.current;if(!box||typeof ResizeObserver==='undefined')return;
  const ro=new ResizeObserver(()=>measure());ro.observe(box);return()=>ro.disconnect();
 },[measure,phase]);

 /* ---------- Posters fly to where they belong (FLIP) ---------- */
 const remember=()=>{
  if(reduced()||!board.current)return;
  rects.current=new Map([...board.current.querySelectorAll<HTMLElement>('[data-poster]')].map(el=>[el.dataset.poster??'',el.getBoundingClientRect()]));
 };
 useLayoutEffect(()=>{
  const old=rects.current;rects.current=null;if(!old||!board.current)return;
  for(const el of board.current.querySelectorAll<HTMLElement>('[data-poster]')){
   const a=old.get(el.dataset.poster??''),b=el.getBoundingClientRect();
   if(!a||!b.width||Math.abs(a.left-b.left)+Math.abs(a.top-b.top)<2)continue;
   el.animate?.([{transform:`translate(${a.left-b.left+(a.width-b.width)/2}px,${a.top-b.top+(a.height-b.height)/2}px) scale(${a.width/b.width})`,zIndex:3},{transform:'none',zIndex:3}],{duration:560,easing:'cubic-bezier(.2,1.1,.3,1)'});
  }
 },[run,wall]);

 function toggle(id:number){
  if(!run||run.over||busy.current)return;
  if(picks.includes(id)){setPicks(picks.filter(p=>p!==id));playJuice('tick');return;}
  if(picks.length>=rsGroupSize){say('Four pins max. Take one out first.','warn');return;}
  setPicks([...picks,id]);playJuice('tick');
 }
 function settle(r:RsRun){
  const score=rsPoints(r),won=rsWon(r);let next=save,best=false;
  if(r.kind==='daily')next=saveRsDaily(save,day,r);
  else{const b=saveRsBest(save,r.level,score);next=b.save;best=b.isBest;}
  keep(next);setIsBest(best);
  awardProgress({kind:'string',id:r.kind==='daily'?`rs:${day}`:`rs:${runId.current}`,at:Date.now(),groups:r.solved.length,points:score,daily:r.kind==='daily'});
  if(r.kind==='daily')noteDaily('string',day,score);
  if(won)juice('win');else playJuice('finish');
 }
 function pullIt(){
  if(!run||busy.current||picks.length!==rsGroupSize)return;
  const v=judge(run,picks);
  if(v==='invalid')return;
  if(v==='repeat'){say('You already tried those four.','warn');return;}
  const r=pullString(run,picks);busy.current=true;
  if(v==='hit'){
   const g=run.board.groups[groupOf(run.board,picks[0])];
   setPull('tight');
   later(()=>{
    remember();setRun(r);setPicks([]);setPull('slack');busy.current=false;
    if(!r.over){juice('correct');say(`${g.name}. ${rsGroups-r.solved.length} groups to go.`,'good');}
    else setAnnounce(`${g.name}. All four groups linked. ${rsPoints(r)} points.`);
    if(r.over)settle(r);else if(r.kind==='daily')keep(saveRsDaily(save,day,r));
   },420);
  }else{
   setPull('snap');juice('wrong',{target:grid.current});setRun(r);
   if(r.over){settle(r);say('That was your last heart.','bad');}
   else{
    if(r.kind==='daily')keep(saveRsDaily(save,day,r));
    const text=v==='close'?'So close. Three of them link.':'No link there.';
    say(text,v==='close'?'warn':'bad',`${text} ${r.hearts} ${r.hearts===1?'heart':'hearts'} left.`);
   }
   later(()=>{setPicks([]);setPull('slack');busy.current=false;},620);
  }
 }
 function clue(){
  if(!run||busy.current||!canBuy)return;
  const r=buyRsClue(run),g=r.board.groups[r.clues[r.clues.length-1]];
  setRun(r);playJuice('clue');if(r.kind==='daily')keep(saveRsDaily(save,day,r));
  const text=`Clue: ${g.name} is ${g.role==='star'?'in the cast of':'the director of'} four of these.`;
  if(hudAway())say(text,'warn');else setAnnounce(text);
 }
 function mix(){if(!run||busy.current)return;remember();setWall(w=>shuffle(w));playJuice('tick');}
 useEffect(()=>{if(run?.over&&!ending)finish.current?.focus({preventScroll:true});},[run?.over,ending]);

 async function send(text:string){
  setFallback('');
  try{if(typeof navigator.share==='function'){await navigator.share({text});setNote('Shared.');return;}}
  catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);setNote('Copied. Paste it anywhere.');}
  catch{setFallback(text);setNote('Copy the text below.');}
 }

 return <section className="practice-area rw-area rs-area" aria-labelledby="rs-title">
  <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announce}</p>
  <div className="practice-nav"><button type="button" className="text-button" onClick={onBack}>Back to game intro</button>{run&&<span className="practice-badge">{run.kind==='daily'?`DAILY STRING #${rsNumber(day)}`:`RED STRING · ${levelLabel(run.level).toUpperCase()}`}</span>}</div>

  {phase==='setup'&&<div className="practice-panel rs-setup">
   <div className="rs-intro">
    <div className="rs-intro-copy">
     <h1 id="rs-title" tabIndex={-1} ref={heading}>Red <em>string.</em></h1>
     <p className="practice-lede">It’s all connected. Sixteen posters hide four groups of four, and each group shares a star or a director. Pin four, pull the string, see if it holds.</p>
     <ul className="rs-rules">
      <li><Heart size={22} aria-hidden="true"/><span>{rsHearts} hearts. A wrong four snaps the string and costs one.</span></li>
      <li><Lightbulb size={22} aria-hidden="true"/><span>Up to 3 clues. Each one names a link and costs {rsClueCost} points.</span></li>
      <li><Link2 size={22} aria-hidden="true"/><span>Only the top four names on a title count, and every board has one solution.</span></li>
     </ul>
    </div>
    <Demo/>
   </div>
   {failed&&<p className="rw-error" role="alert">The posters didn’t load. <button type="button" className="text-button" onClick={()=>{setFailed(false);setAttempt(a=>a+1);}}>Try again</button></p>}
   {challenge&&<div className="rw-dare"><strong>Beat {num(challenge.target)} points</strong><p>A friend sent you this board. Same sixteen posters, {levelLabel(challenge.level)}.</p><button type="button" className="practice-primary" disabled={!slugs} onClick={()=>startFree(challenge.level,challenge.seed)}>{slugs?'Accept the challenge':'Loading posters…'}</button></div>}
   <div className="rw-modes">
    <article className="rw-mode" data-kind="daily">
     <span className="rw-mode-tag">Board #{rsNumber(today)}</span><h2>Daily String</h2>
     <p>One board a day, the same for everyone. One try.</p>
     <p className="rw-mode-note">{doneToday?`Next board in ${untilNextReel(now)}`:streakDays>0?`Keep your ${streakDays} day streak going`:'New board at midnight UTC'}{doneToday&&streakDays>0?` · ${streakDays} day streak`:''}</p>
     <button type="button" className="practice-primary" disabled={!slugs} onClick={startDaily}>{!slugs?'Loading posters…':doneToday?'See my board':startedToday?'Finish today’s board':'Open today’s board'}</button>
    </article>
    <article className="rw-mode" data-kind="endless">
     <span className="rw-mode-tag">No limit</span><h2>Free board</h2>
     <fieldset className="practice-field"><legend>Level</legend><div className="practice-choices">{rsLevels.map(o=><button type="button" key={o.value} aria-pressed={o.value===level} onClick={()=>setLevel(o.value)}>{o.label}</button>)}</div></fieldset>
     <p className="rw-mode-note">{rsLevels.find(o=>o.value===level)?.hint}.{save.bests[level]?` Your best: ${num(save.bests[level]??0)}`:''}</p>
     <button type="button" className="practice-primary" disabled={!slugs} onClick={()=>startFree(level,newSeed())}>Open a board</button>
    </article>
   </div>
  </div>}

  {phase==='run'&&run&&slugs&&<div className="rs-table">
   <h1 id="rs-title" className="sr-only">Red String</h1>
   {toast?.float&&<p className="rs-float" key={`f${toast.n}`} data-tone={toast.tone} aria-hidden="true">{toast.float}</p>}
   <div className="rs-hud" ref={hud}>
    <button type="button" className="rs-quit" aria-label="Back to game intro" onClick={onBack}><ArrowLeft size={20} aria-hidden="true"/></button>
    <span className="rs-hearts" role="img" aria-label={`${run.hearts} of ${rsHearts} hearts left`}>{Array.from({length:rsHearts},(_,i)=><Heart key={i} size={24} aria-hidden="true" data-on={i<run.hearts}/>)}</span>
    {toast?<p className="rs-toast" key={toast.n} data-tone={toast.tone} aria-hidden="true">{toast.text}</p>:<p className="rs-toast rs-goal" aria-hidden="true">{run.over?rsWon(run)?'Case closed.':'Out of hearts.':'Pin four that share a star or director'}</p>}
    <div className="rs-total"><b>{num(points)}</b><span>{target?`Beat ${num(target)}`:'Points'}</span></div>
   </div>
   {hints.length>0&&!run.over&&<ul className="rs-hints">{hints.map(i=><li key={i}><Lightbulb size={17} aria-hidden="true"/><span><b>{run.board.groups[i].name}</b> {linkLine(run.board.groups[i]).replace('all four','four of these')}</span></li>)}</ul>}
   <div className="rs-board" ref={board} data-count={run.over?0:open.length}>
    {(run.solved.length>0||run.over)&&<ol className="rs-cases" aria-label="Groups">{[...run.solved,...(run.over?run.board.groups.map((_,i)=>i).filter(i=>!run.solved.includes(i)):[])].map(i=><CaseRow key={i} group={run.board.groups[i]} at={i} slugs={slugs} found={run.solved.includes(i)}/>)}</ol>}
    {!run.over&&<div className="rs-grid" ref={grid} role="group" aria-label="Posters">{open.map(id=>{const t=rsBank[id],on=picks.includes(id);
     return <button type="button" key={id} className="rs-tile" data-tile={id} data-poster={id} aria-pressed={on} aria-label={`${t.title}, ${t.year}`} onClick={()=>toggle(id)}>
      <span className="rs-photo" style={{'--rs-tilt':`${tilt(id)}deg`,'--rs-word':longest(t.title)} as CSSProperties}><Art slug={slugs.get(id)} title={t.title} className="rs-img"/><span className="rs-cap">{t.title}</span></span></button>;})}</div>}
    <Strings pins={pins} state={pull}/>
   </div>
   {run.over
    ?<div className="rs-bar rs-bar-over"><button type="button" ref={finish} className="practice-primary rs-pull" onClick={()=>setEnding(true)}>See the results<ArrowRight size={20} aria-hidden="true"/></button></div>
    :<div className="rs-bar">
     <button type="button" className="rs-tool" onClick={mix}><Shuffle size={19} aria-hidden="true"/><span>Shuffle</span></button>
     <button type="button" className="rs-tool" disabled={!picks.length} onClick={()=>{if(!busy.current)setPicks([]);}}><X size={20} aria-hidden="true"/><span>Unpin</span></button>
     <button type="button" className="rs-tool rs-clue" disabled={!canBuy} onClick={clue} aria-label={canBuy?`Buy a clue for ${rsClueCost} points`:'No clues left'}><Lightbulb size={19} aria-hidden="true"/><span>Clue</span><b>−{rsClueCost}</b></button>
     <button type="button" className="practice-primary rs-pull" data-ready={picks.length===rsGroupSize} disabled={picks.length!==rsGroupSize} onClick={pullIt}>{picks.length===rsGroupSize?'Pull the string':`Pin ${rsGroupSize-picks.length} more`}</button>
    </div>}
  </div>}

  {phase==='end'&&run&&slugs&&<div className="practice-panel practice-end-panel">
   <h1 id="rs-title" tabIndex={-1} ref={heading} aria-label={`${points} points.`}><CountUp value={points}/> <em>points.</em></h1>
   {isBest&&<p className="practice-newbest"><Trophy size={18} aria-hidden="true"/>New best!</p>}
   {points===rsMaxPoints&&<p className="practice-newbest">Flawless. No mistakes, no clues.</p>}
   {target>0&&<p className="cap-versus rs-versus" data-won={points>target}>{points>target?`Challenge beaten by ${num(points-target)} points.`:points===target?'Dead heat. Exactly the same score.':`${num(target-points)} points short of ${num(target)}.`}</p>}
   <div className="practice-stats"><div><b>{run.solved.length}/{rsGroups}</b><span>Groups</span></div><div><b>{rsMistakes(run)}</b><span>Mistakes</span></div><div><b>{run.kind==='daily'?liveStreak(save.streak,day):num(save.bests[run.level]??0)}</b><span>{run.kind==='daily'?'Day streak':'Personal best'}</span></div></div>
   {run.kind==='daily'&&<p className="practice-lede">{review?'You’ve already cracked today’s board open. ':''}Next board in {untilNextReel(now)}.</p>}
   {run.kind==='daily'&&<DailyFourNext/>}
   <div className="practice-actions">
    <button type="button" className="practice-primary" onClick={()=>void send(rsShareText(run,day))}>{run.kind==='daily'?<><Share2 size={18} aria-hidden="true"/>Share result</>:<><Link2 size={18} aria-hidden="true"/>Challenge a friend</>}</button>
    <button type="button" className="practice-share" onClick={fresh}><RotateCcw size={18} aria-hidden="true"/>{run.kind==='daily'?'Play a free board':'New board'}</button>
    <button type="button" className="text-button" onClick={toSetup}>Back to boards</button>
   </div>
   <p className="practice-share-note" role="status">{note||(run.kind==='free'?'Your link opens the same sixteen posters, with your score to beat.':'')}</p>
   {fallback&&<textarea className="practice-share-text" readOnly rows={7} aria-label="Result text to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}
   {run.tries.length>0&&<ol className="rs-tries" aria-label="Your guesses">{run.tries.map((t,i)=>{const homes=t.map(id=>groupOf(run.board,id)),hit=homes.every(h=>h===homes[0]);return <li key={i}>{homes.map((h,j)=><i key={j} data-group={h}/>)}<span className="sr-only">{`${names(t).join(', ')}: ${hit?'linked':'no link'}`}</span></li>;})}</ol>}
   <ol className="rs-cases" aria-label="Groups">{run.board.groups.map((g,i)=><CaseRow key={i} group={g} at={i} slugs={slugs} found={run.solved.includes(i)}/>)}</ol>
   <ShareCardButton data={rsCardData(run,day,isBest)}/>
  </div>}
 </section>;
}

/** Landing tile for the mode. The little wall is decoration; the link text carries the meaning. */
export function RedStringHomeLink({onOpen}:{onOpen:()=>void}){
 const at:Pt[]=[{x:24,y:14},{x:72,y:24},{x:120,y:12}];
 return <a href="?string=1" className="rw-tile rs-home" onClick={e=>{if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();onOpen();}}>
  <span className="rs-home-art" aria-hidden="true">{['the-departed','django-unchained','the-revenant'].map((s,i)=><i key={s} style={{backgroundImage:`url(${posterUrl(s)})`}} data-i={i}/>)}<svg viewBox="0 0 144 84">{at.slice(1).map((p,i)=><path key={i} d={strand(at[i],p,false)}/>)}{at.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r="5"/>)}</svg></span>
  <span className="rw-tile-copy"><small>Daily board</small><strong>Red String</strong><span>16 posters, 4 secret links. Pin the four that share a star.</span></span>
 </a>;
}
