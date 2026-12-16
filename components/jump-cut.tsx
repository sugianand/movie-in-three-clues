'use client';
import {useCallback,useEffect,useMemo,useRef,useState,type CSSProperties} from 'react';
import {createPortal} from 'react-dom';
import {Clapperboard,Crown,Disc3,Flashlight,Focus,FlipVertical2,Hand,History,Link2,MessageCircleWarning,Pause,Play,Popcorn,Puzzle,RotateCcw,ShoppingBasket,Smartphone,Sparkles,Tag,Trophy,Type,type LucideIcon} from 'lucide-react';
import {Art} from '@/components/cap-game';
import {CountUp,usePrimeJuice} from '@/components/juice';
import {howTo,press,Scene,type Wires} from '@/components/jump-cut-scenes';
import {Mascot} from '@/components/mascot';
import {ShareCardButton} from '@/components/share-card-button';
import type {RoleId} from '@/lib/end-credits';
import {movies} from '@/lib/game';
import {juice,vibrate} from '@/lib/juice';
import {playGroove,playJuice,playSting} from '@/lib/juice-sound';
import {bloopers,bookJc,buildCuts,jcBand,jcBest,jcBosses,jcCalmCuts,jcCardData,jcGames,jcKinds,jcLives,jcNotice,jcScore,jcShareText,jcStorageKey,jcStreak,markCut,parseJcDare,parseJcSave,startJc,type JcDeal,type JcKind,type JcRun,type JcSave} from '@/lib/jump-cut';
import {buildPosterIndex,posterMap,posterSourcesUrl,posterUrl,type PosterSources} from '@/lib/poster-peek';
import {poolIndices,practicePools} from '@/lib/practice';
import {awardProgress} from '@/lib/progression-store';
import {newSeed} from '@/lib/rewind';

const icons:Record<JcKind,LucideIcon>={clap:Clapperboard,focus:Focus,find:Flashlight,pop:Popcorn,older:History,crank:Disc3,fix:Puzzle,hush:Smartphone,dodge:MessageCircleWarning,catch:ShoppingBasket,still:Hand,flip:FlipVertical2,fill:Type,wipe:Sparkles,name:Tag,boss:Crown};
const crew:readonly RoleId[]=['breakout','stunt','everyone'];
const reduced=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const readSave=()=>{try{return parseJcSave(localStorage.getItem(jcStorageKey));}catch{return parseJcSave(null);}};
const titleOf=(id:number)=>movies[id].title,yearOf=(id:number)=>movies[id].year;
const plain=(k:JcKind)=>jcGames[k].order.replace(/!$/,'');
/** The order fills the screen for this long before the clock starts. */
const lead=420;
/** between: the crew and the score. act: a cut is live. after: how it went. */
type Beat='between'|'act'|'after';

export function JumpCut({onBack}:{onBack:()=>void}){
 const [save,setSave]=useState<JcSave>(readSave),[slugs,setSlugs]=useState<ReadonlyMap<number,string>|null>(null),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 const [link]=useState(()=>new URLSearchParams(window.location.search).get('jump')),[dare,setDare]=useState(()=>parseJcDare(link)),[bad,setBad]=useState(()=>!!link&&link!=='1'&&!parseJcDare(link));
 const [screen,setScreen]=useState<'setup'|'play'|'end'>('setup'),[run,setRun]=useState<JcRun|null>(null),[beat,setBeat]=useState<Beat>('between'),[done,setDone]=useState<'hit'|'miss'|null>(null),[paused,setPaused]=useState(false);
 const [isBest,setIsBest]=useState(false),[say,setSay]=useState(''),[note,setNote]=useState(''),[fallback,setFallback]=useState('');
 const heading=useRef<HTMLHeadingElement>(null),shell=useRef<HTMLDivElement>(null),fuse=useRef<HTMLSpanElement>(null);
 const live=useRef<{run:JcRun;beat:Beat;left:number;done:boolean}|null>(null),now=useRef(0),wires=useRef<Wires|null>(null),hush=useRef<()=>void>(()=>{}),runId=useRef(''),shots=useRef(new Map<number,HTMLImageElement>());
 const calm=dare?dare.calm:save.calm??reduced();
 usePrimeJuice();

 useEffect(()=>{
  let on=true;
  fetch(posterSourcesUrl).then(r=>{if(!r.ok)throw new Error('poster list');return r.json();}).then(d=>{if(on)setSlugs(posterMap(buildPosterIndex(d as PosterSources),movies,movies.keys()));}).catch(()=>{if(on)setFailed(true);});
  return()=>{on=false;};
 },[attempt]);
 useEffect(()=>{try{localStorage.setItem(jcStorageKey,JSON.stringify(save));}catch{}},[save]);
 useEffect(()=>{window.scrollTo({top:0});if(screen!=='play')heading.current?.focus({preventScroll:true});else shell.current?.focus({preventScroll:true});},[screen]);
 // The run covers the page, so the page behind must not scroll or take focus.
 useEffect(()=>{
  if(screen!=='play')return;
  const root=document.documentElement,was=root.style.overflow,behind=[...document.querySelectorAll<HTMLElement>('body header, body main')];
  root.style.overflow='hidden';behind.forEach(b=>{b.inert=true;});
  return()=>{root.style.overflow=was;behind.forEach(b=>{b.inert=false;});hush.current();};
 },[screen]);

 const load=useCallback((r:JcRun)=>{for(const c of r.cuts.slice(r.marks.length,r.marks.length+3))for(const id of c.ids){const s=slugs?.get(id);if(s&&!shots.current.has(id)){const img=new Image();img.src=posterUrl(s);shots.current.set(id,img);}}},[slugs]);
 /** How long the crew is on screen before the cut at `nth`. */
 const gap=(r:JcRun)=>{const c=r.cuts[r.marks.length],extra=jcNotice(c.nth,r.deal.calm)&&!r.deal.only;return (c.nth?1150:1500)/Math.min(1.7,c.speed)+(extra?750:0);};
 function begin(deal:JcDeal){
  if(!slugs)return;
  const r=startJc(deal,buildCuts(poolIndices(deal.pool,'all',i=>slugs.has(i)),movies,deal,deal.only?8:undefined));
  runId.current=`jump:${Date.now()}`;shots.current.clear();load(r);now.current=-lead;
  live.current={run:r,beat:'between',left:gap(r),done:false};
  setRun(r);setBeat('between');setDone(null);setPaused(false);setIsBest(false);setNote('');setFallback('');setBad(false);setSay('Get ready.');setScreen('play');playJuice('round');
 }
 const home=()=>window.history.replaceState(null,'','?jump=1');
 function toSetup(){live.current=null;setScreen('setup');setRun(null);setDare(null);setPaused(false);home();}

 const finish=useCallback((r:JcRun)=>{
  live.current=null;const n=jcScore(r),booked=bookJc(readSave(),r),target=dare&&r.deal.seed===dare.seed?dare.target:0;
  setSave(s=>({...booked.save,pool:s.pool,calm:s.calm}));setIsBest(booked.isBest);setScreen('end');
  if(!r.deal.only)awardProgress({kind:'jump',id:runId.current,at:Date.now(),hits:n,bosses:jcBosses(r)});
  if(booked.isBest||target&&n>target)juice('best');else playJuice('finish');
  setSay(`That’s a wrap. ${n} clean cuts.${booked.isBest?' New best!':''}`);
 },[dare]);

 const end=useCallback((hit:boolean)=>{
  const l=live.current;if(!l||l.beat!=='act'||l.done)return;
  const c=l.run.cuts[l.run.marks.length],next=markCut(l.run,hit);
  l.done=true;l.beat='after';l.run=next;hush.current();
  // A miss stays up long enough to read what the answer was.
  l.left=hit?c.kind==='boss'?1100:560/Math.sqrt(c.speed):next.deal.calm?2400:c.kind==='boss'?2300:c.ids.length?1500:950;
  setDone(hit?'hit':'miss');setBeat('after');setRun(next);
  if(hit){if(c.kind==='boss')juice('win');else playSting('clean',c.speed);vibrate('correct');}else{playSting('blooper',Math.min(1.5,c.speed));vibrate('wrong');}
  setSay(hit?c.kind==='boss'?'Boss beaten. One life back.':'Clean.':`Blooper. ${c.why}. ${next.lives} ${next.lives===1?'life':'lives'} left.`);
 },[]);

 /* One clock for everything: the wait, the cut, and the moment after. It waits for posters, and stops while paused. */
 useEffect(()=>{
  if(screen!=='play'||paused)return;
  let raf=0,last=performance.now(),waited=0;
  const step=(t:number)=>{
   raf=requestAnimationFrame(step);
   const dt=Math.min(100,t-last),l=live.current;last=t;if(!l)return;
   if(l.beat==='act'){
    const c=l.run.cuts[l.run.marks.length];now.current+=dt;
    wires.current?.frame?.(now.current);
    if(l.done)return;
    const left=1-Math.max(0,now.current)/c.ms;fuse.current?.style.setProperty('--left',String(Math.max(0,left)));
    if(!l.run.deal.calm&&left<=0)end(!!jcGames[c.kind].keep);
    return;
   }
   l.left-=dt;if(l.left>0)return;
   if(l.beat==='after'){
    if(l.run.over){finish(l.run);return;}
    load(l.run);l.beat='between';l.done=false;l.left=gap(l.run);waited=0;
    const n=jcNotice(l.run.marks.length,l.run.deal.calm);setDone(null);setBeat('between');
    if(n&&!l.run.deal.only)playSting(n,n==='faster'?l.run.cuts[l.run.marks.length].speed:1);
    return;
   }
   const c=l.run.cuts[l.run.marks.length];
   if(waited<4000&&c.ids.some(id=>shots.current.get(id)?.complete===false)){waited+=dt;return;}
   l.beat='act';l.done=false;now.current=-lead;setBeat('act');setSay(`${jcGames[c.kind].order} ${howTo(c,titleOf)}.`);
   playJuice('tick');if(!l.run.deal.calm)hush.current=playGroove(c.ms+lead,c.speed,c.kind==='boss'?1:c.nth);
  };
  raf=requestAnimationFrame(step);return()=>{cancelAnimationFrame(raf);hush.current();};
 },[screen,paused,end,finish,load]);

 useEffect(()=>{
  if(screen!=='play')return;
  const down=(e:KeyboardEvent)=>{
   if(e.repeat&&!e.key.startsWith('Arrow')||e.metaKey||e.ctrlKey||e.altKey)return;
   if(e.key==='Escape'||e.key==='p'||e.key==='P'){e.preventDefault();setPaused(p=>!p);return;}
   if(paused||live.current?.beat!=='act')return;
   // Enter on a focused button should press that button, not play the stage's own shortcut.
   if(e.key==='Enter'&&(e.target as HTMLElement)?.closest?.('button:not(.jc-clap)'))return;
   if(wires.current?.key?.(e))e.preventDefault();
  };
  const away=()=>{if(document.hidden)setPaused(true);};
  window.addEventListener('keydown',down);document.addEventListener('visibilitychange',away);
  return()=>{window.removeEventListener('keydown',down);document.removeEventListener('visibilitychange',away);};
 },[screen,paused]);

 async function send(text:string){
  setFallback('');
  try{if(typeof navigator.share==='function'){await navigator.share({text});setNote('Sent.');return;}}
  catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);setNote('Copied. Paste it in your chat.');}
  catch{setFallback(text);setNote('Copy the text below.');}
 }
 const wire=useCallback((w:Wires|null)=>{wires.current=w;},[]);
 const slug=useCallback((id:number)=>slugs?.get(id),[slugs]);
 const at=run?beat==='after'?run.marks.length-1:run.marks.length:0,cut=run?.cuts[at],score=run?jcScore(run):0,target=run&&dare&&run.deal.seed===dare.seed?dare.target:0;
 const notice=run&&cut&&beat==='between'&&!run.deal.only?jcNotice(cut.nth,run.deal.calm):'',lastMark=run?.marks.at(-1),lost=beat==='between'&&lastMark===false;
 const card=useMemo(()=>screen==='end'&&run?jcCardData(run,isBest):null,[screen,run,isBest]);

 const play=screen==='play'&&run&&cut?<div ref={shell} className="jc-play" role="dialog" aria-modal="true" aria-label="Jump Cut" tabIndex={-1} data-beat={beat} data-kind={beat==='between'?undefined:cut.kind} data-done={done??undefined} style={{'--sp':cut.speed} as CSSProperties}>
  <p className="sr-only" role="status" aria-live="assertive" aria-atomic="true">{say}</p>
  <div className="jc-stage" inert={paused}>
   {beat!=='between'&&<div className="jc-scene" key={cut.nth}><Scene cut={cut} done={done} calm={run.deal.calm} slug={slug} title={titleOf} year={yearOf} end={end} now={now} wire={wire}/><p className="jc-slam" aria-hidden="true" data-long={jcGames[cut.kind].order.length>8}>{jcGames[cut.kind].order}</p></div>}
   {beat==='between'&&<div className="jc-between" data-notice={notice} data-mood={lastMark===undefined?'ready':lastMark?'hit':'miss'}>
    <span className="jc-rays" aria-hidden="true"/>
    <p className="jc-word">{notice==='boss'?'Boss!':notice==='faster'?'Faster!':lastMark===undefined?'Ready?':lastMark?'Clean!':'Blooper!'}</p>
    <p className="jc-count"><small>Cut</small>{cut.nth+1}</p>
    <div className="jc-crew" role="img" aria-label={`${run.lives} of ${jcLives} lives left`}>{crew.map((id,i)=>i<run.lives||lost&&i===run.lives?<span key={id} data-fall={i>=run.lives} style={{'--i':i} as CSSProperties}><Mascot id={id}/></span>:<span key={id} data-gone="true"/>)}</div>
   </div>}
   <div className="jc-hud">
    <div className="jc-lives" aria-hidden="true">{crew.map((id,i)=><Clapperboard key={id} size={20} data-on={i<run.lives}/>)}</div>
    {beat!=='between'?<p className="jc-how"><b>{jcGames[cut.kind].order}</b><span>{howTo(cut,titleOf)}</span></p>:target>0?<p className="jc-how"><b>{score>target?'Beaten!':`Beat ${target}`}</b></p>:<p/>}
    <button type="button" className="jc-pause" aria-label="Pause" {...press(()=>setPaused(true))}><Pause size={20} aria-hidden="true"/></button>
   </div>
   {beat!=='between'&&<p className="jc-keys" aria-hidden="true">{jcGames[cut.kind].keys}</p>}
   {beat!=='between'&&!run.deal.calm&&<span className="jc-fuse" ref={fuse} aria-hidden="true"><i/><b/></span>}
   {beat==='after'&&<p className="jc-verdict" data-hit={done==='hit'}><b>{done==='hit'?cut.kind==='boss'?'Boss beaten!':'Clean!':'Blooper!'}</b>{done==='hit'?cut.kind==='boss'&&run.lives>0&&<span>One life back</span>:<span>{cut.why}.</span>}</p>}
   <span className="jc-wipe-l" aria-hidden="true" key={`${beat==='between'}${cut.nth}`}/>
  </div>
  {paused&&<div className="jc-paused" role="group" aria-label="Paused"><h2>Cut! Take five.</h2><button type="button" className="practice-primary" autoFocus onClick={()=>setPaused(false)}><Play size={20} aria-hidden="true"/>Keep rolling</button><button type="button" className="practice-share" onClick={toSetup}>Leave the set</button></div>}
 </div>:null;

 const missed=run&&screen==='end'?bloopers(run):[],best=jcBest(save,run?.deal.pool??save.pool,run?.deal.calm??calm),met=new Set(save.met),pool=dare?.pool??save.pool;
 return <section className="practice-area jc-area" aria-labelledby="jc-title">
  <div className="practice-nav"><button type="button" className="text-button" onClick={screen==='end'?toSetup:onBack}>{screen==='end'?'Back':'Back to game intro'}</button></div>
  {play&&createPortal(play,document.body)}

  {screen==='setup'&&<div className="practice-panel jc-setup">
   <div className="jc-intro">
    <h1 id="jc-title" tabIndex={-1} ref={heading}>Jump <em>Cut</em></h1>
    <p className="practice-lede">One word on screen. A few seconds to do it. Then it cuts to something else, and it keeps speeding up.</p>
    {bad&&<p className="jc-bad" role="alert">That link is broken or cut short. Ask for it again, or start your own run.</p>}
    {failed&&<p className="jc-bad" role="alert">The posters didn’t load. <button type="button" className="text-button" onClick={()=>{setFailed(false);setAttempt(a=>a+1);}}>Try again</button></p>}
    {dare?<div className="jc-dare"><strong>Beat {dare.target}</strong><p>A friend made {dare.target} clean {dare.target===1?'cut':'cuts'}. You get the same ones, in the same order. {practicePools.find(p=>p.value===dare.pool)?.label}{dare.calm?', no clock':''}.</p></div>:<>
    <fieldset className="practice-field"><legend>Posters</legend><div className="practice-choices">{practicePools.map(p=><button type="button" key={p.value} aria-pressed={save.pool===p.value} onClick={()=>setSave(s=>({...s,pool:p.value}))}>{p.label}</button>)}</div></fieldset>
    <fieldset className="practice-field"><legend>Clock</legend><div className="practice-choices"><button type="button" aria-pressed={!calm} onClick={()=>setSave(s=>({...s,calm:false}))}>Faster and faster</button><button type="button" aria-pressed={calm} onClick={()=>setSave(s=>({...s,calm:true}))}>No clock</button></div></fieldset></>}
    <div className="jc-go"><button type="button" className="practice-primary" disabled={!slugs} onClick={()=>begin(dare?{pool:dare.pool,seed:dare.seed,calm:dare.calm}:{pool,seed:newSeed(),calm})}><Clapperboard size={21} aria-hidden="true"/>{!slugs?'Loading posters…':dare?'Take the dare':'Action!'}</button>
     {dare?<button type="button" className="practice-share" onClick={toSetup}>My own run</button>:best>0&&<p>Your best: <b>{best}</b></p>}</div>
    <p className="jc-note">{calm?`${jcCalmCuts} cuts with all the time you want. Three mistakes and it’s over.`:'Three mistakes and it’s over. Every ninth cut is a boss, and beating it gives a life back.'}</p>
   </div>
   <div className="jc-shelf"><h2>{met.size-(met.has('boss')?1:0)} of {jcKinds.length} found</h2><p>Found one? Tap it to rehearse.</p>
    <ul>{jcKinds.map(k=>{const Icon=icons[k],known=met.has(k);return <li key={k}><button type="button" data-kind={known?k:undefined} disabled={!known||!slugs} aria-label={known?`Rehearse ${plain(k)}`:'Not found yet'} onClick={()=>begin({pool,seed:newSeed(),calm:calm&&!jcGames[k].beat,only:k})}>{known?<Icon aria-hidden="true"/>:<i aria-hidden="true">?</i>}<span>{known?plain(k):''}</span></button></li>;})}</ul></div>
  </div>}

  {screen==='end'&&run&&<div className="practice-panel practice-end-panel jc-end">
   <p className="sr-only" role="status">{say}</p>
   <h1 id="jc-title" tabIndex={-1} ref={heading} aria-label={`${score} clean ${score===1?'cut':'cuts'}`}><CountUp value={score}/> <em>clean {score===1?'cut':'cuts'}</em></h1>
   <p className="jc-band">{run.deal.only?`Rehearsal over. ${plain(run.deal.only)}, ${score} of ${run.marks.length}.`:jcBand(score)}</p>
   {isBest&&<p className="practice-newbest"><Trophy size={18} aria-hidden="true"/>New best!</p>}
   {target>0&&<p className="jc-versus" data-won={score>target}>{score>target?`Dare beaten by ${score-target}.`:score===target?'Dead level with your friend.':`${target-score} short of your friend’s ${target}.`}</p>}
   {!run.deal.only&&<div className="practice-stats"><div><b>{jcStreak(run)}</b><span>In a row</span></div><div><b>{jcBosses(run)}</b><span>Bosses</span></div><div><b>{best}</b><span>Personal best</span></div></div>}
   <div className="practice-actions">
    <button type="button" className="practice-primary" onClick={()=>{if(!run.deal.only){setDare(null);home();}begin({...run.deal,seed:newSeed()});}}><RotateCcw size={18} aria-hidden="true"/>{run.deal.only?'Rehearse again':'Roll again'}</button>
    {!run.deal.only&&<button type="button" className="practice-share" onClick={()=>void send(jcShareText(run))}><Link2 size={18} aria-hidden="true"/>Dare a friend</button>}
    <button type="button" className="practice-share" onClick={toSetup}>{run.deal.only?'Back to the set':'Change setup'}</button>
   </div>
   {!run.deal.only&&<p className="practice-share-note" role="status">{note||'Your link plays the same cuts in the same order, with your score to beat.'}</p>}
   {fallback&&<textarea className="practice-share-text" readOnly rows={5} aria-label="Text to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}
   {missed.length>0&&<><h2>Blooper reel</h2><ol className="jc-reel">{missed.map(c=>{const Icon=icons[c.kind],id=c.kind==='older'||c.kind==='find'||c.kind==='flip'||c.kind==='boss'?c.ids[c.answer]:c.ids[0];return <li key={c.nth} data-kind={c.kind}>{id===undefined?<span><Icon aria-hidden="true"/></span>:<Art slug={slugs?.get(id)} title={titleOf(id)} className="jc-art"/>}<div><small>Cut {c.nth+1}</small><b>{jcGames[c.kind].order}</b><p>{c.why}.</p></div></li>;})}</ol></>}
   {card&&!run.deal.only&&<ShareCardButton data={card}/>}
  </div>}
 </section>;
}
