'use client';
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState,type KeyboardEvent,type PointerEvent} from 'react';
import {Flame,Link2,Plus,Rewind,Share2,Trophy} from 'lucide-react';
import {CountUp,usePrimeJuice} from '@/components/juice';
import {ShareCardButton} from '@/components/share-card-button';
import {movies,activeMovieIds} from '@/lib/game';
import {juice} from '@/lib/juice';
import {playJuice} from '@/lib/juice-sound';
import {buildPosterIndex,posterMap,posterSourcesUrl,posterUrl,type PosterSources} from '@/lib/poster-peek';
import {buildDeck,poolCount,poolIndices,practicePools,type PracticePool} from '@/lib/practice';
import {DailyFourNext} from '@/components/daily-four';
import {noteDaily} from '@/lib/daily-four-store';
import {awardProgress} from '@/lib/progression-store';
import {buildReel,dailySeed,dealNext,liveStreak,newSeed,parseChallenge,parseRewindSave,placeCard,placedCount,replayDaily,rewindCardData,rewindDailyCards,rewindDay,rewindMaxHearts,rewindNumber,rewindShareText,rewindStorageKey,saveDailyMarks,saveEndless,startRun,untilNextReel,type RewindRun,type RewindSave} from '@/lib/rewind';

const yearOf=(id:number)=>movies[id].year;
const reduced=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const readSave=()=>{try{return parseRewindSave(localStorage.getItem(rewindStorageKey));}catch{return parseRewindSave(null);}};
const writeSave=(s:RewindSave)=>{try{localStorage.setItem(rewindStorageKey,JSON.stringify(s));}catch{}};
const firstChallenge=()=>parseChallenge(new URLSearchParams(window.location.search).get('rewind'));
const dragSlop=8;

/** The year spins back (or forward) to where the poster belongs. Decorative: the live region says the year. */
function YearRoll({year}:{year:number}){
 const [shown,setShown]=useState(year);
 useEffect(()=>{
  if(reduced())return;
  const from=2026,t0=performance.now();let raf=0;
  const step=(now:number)=>{const t=Math.min(1,(now-t0)/650);setShown(Math.round(from+(year-from)*(1-Math.pow(1-t,3))));if(t<1)raf=requestAnimationFrame(step);};
  raf=requestAnimationFrame(step);
  return()=>cancelAnimationFrame(raf);
 },[year]);
 return <span aria-hidden="true">{shown}</span>;
}

/** A poster with a titled fallback, so a missing image never leaves a blank card. */
function Poster({slug,title,className,eager=false}:{slug:string|undefined;title:string;className:string;eager?:boolean}){
 const [failed,setFailed]=useState(false);
 return slug&&!failed
  // eslint-disable-next-line @next/next/no-img-element
  ?<img className={className} src={posterUrl(slug)} alt="" draggable={false} loading={eager?'eager':'lazy'} width={400} height={600} onError={()=>setFailed(true)}/>
  :<span className={`${className} rw-noposter`} aria-hidden="true">{title}</span>;
}

export function RewindGame({onBack}:{onBack:()=>void}){
 const [posters,setPosters]=useState<Map<number,string>|null>(null),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 const [save,setSave]=useState<RewindSave>(readSave),[now,setNow]=useState(()=>Date.now());
 const [challenge,setChallenge]=useState(firstChallenge),[pool,setPool]=useState<PracticePool>('mixed');
 const [run,setRun]=useState<RewindRun|null>(null),[day,setDay]=useState(''),[isBest,setIsBest]=useState(false),[review,setReview]=useState(false);
 const [announce,setAnnounce]=useState(''),[note,setNote]=useState(''),[fallback,setFallback]=useState('');
 const [hot,setHot]=useState(-1),[dragging,setDragging]=useState(false);
 const heading=useRef<HTMLHeadingElement>(null),strip=useRef<HTMLDivElement>(null),hand=useRef<HTMLDivElement>(null);
 const flyFrom=useRef<DOMRect|null>(null),byKey=useRef(false),runId=useRef('');
 const drag=useRef<{id:number;x:number;y:number;px:number;py:number;moved:boolean;raf:number}|null>(null),hotRef=useRef(-1);
 usePrimeJuice();
 const phase=!run?'setup':run.state==='over'?'end':'run';

 useEffect(()=>{
  let live=true;
  fetch(posterSourcesUrl).then(r=>{if(!r.ok)throw new Error('poster list');return r.json();}).then(d=>{if(live)setPosters(posterMap(buildPosterIndex(d as PosterSources),movies,activeMovieIds));}).catch(()=>{if(live)setFailed(true);});
  return()=>{live=false;};
 },[attempt]);
 useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),30_000);return()=>clearInterval(id);},[]);
 useEffect(()=>{window.scrollTo({top:0});if(phase!=='run')heading.current?.focus({preventScroll:true});},[phase]);

 const only=useMemo(()=>posters?(i:number)=>posters.has(i):undefined,[posters]);
 const today=rewindDay(now),saved=save.daily?.day===today?save.daily.marks:[],dailyDone=saved.length>=rewindDailyCards,streakDays=liveStreak(save.streak,today);
 const target=challenge&&run?.kind==='endless'&&run.seed===challenge.seed?challenge.target:0;

 // One entry per title, in bank order, so a seed deals the same reel on every device.
 const reel=useCallback((p:PracticePool,seed:string,size?:number)=>{
  const ids=buildDeck(p,'all',0,()=>0,only);
  return buildReel(poolIndices(p,'all',only).filter(i=>ids.includes(i)),yearOf,seed,size);
 },[only]);
 function open(next:RewindRun){
  byKey.current=false;runId.current=String(Date.now());
  setRun(next);setIsBest(false);setNote('');setFallback('');setHot(-1);
  const held=movies[next.deck[next.pos]],first=movies[next.deck[0]];
  if(next.state==='placing')setAnnounce(`The timeline starts with ${first.title}, ${first.year}. Place ${held.title}: is it older or newer?`);
 }
 function startDaily(){
  const d=rewindDay(Date.now()),marks=save.daily?.day===d?save.daily.marks:[],seed=dailySeed(d);
  const r=replayDaily(seed,reel('mixed',seed,rewindDailyCards+1),marks,yearOf);
  setDay(d);setReview(marks.length>=rewindDailyCards);open(r);if(r.state==='over')file(r,d);
 }
 function startEndless(p:PracticePool,seed:string){setDay(rewindDay(Date.now()));setReview(false);open(startRun('endless',p,seed,reel(p,seed),yearOf));}
 function fresh(){setChallenge(null);window.history.replaceState(null,'','?rewind=1');startEndless(run?.pool??pool,newSeed());}
 function toSetup(){setRun(null);setChallenge(null);setNow(Date.now());window.history.replaceState(null,'','?rewind=1');}

 const flawless=(r:RewindRun)=>r.kind==='daily'&&placedCount(r.marks)===r.marks.length;
 /** Files a finished reel. The last poster does this, not the results screen, so leaving early never loses the XP. Safe to repeat for a daily. */
 function file(r:RewindRun,on:string){
  const placed=placedCount(r.marks),daily=r.kind==='daily';
  if(r.marks.length)awardProgress({kind:'rewind',id:daily?`rw:${on}`:`rw:${runId.current}`,at:Date.now(),placed,daily,perfect:flawless(r)});
  if(daily)noteDaily('reel',on,placed);
 }
 function settle(r:RewindRun){
  let best=false;
  if(r.kind==='endless'){const b=saveEndless(save,r.pool,r.points);best=b.isBest;setIsBest(best);setSave(b.save);writeSave(b.save);}
  file(r,day);
  return best;
 }
 function finish(done:RewindRun,best=isBest){
  const placed=placedCount(done.marks),perfect=flawless(done);
  const beat=target>0&&done.points>target;
  if(best||beat||perfect)juice('best');else playJuice('finish');
  setAnnounce(`Reel over. ${placed} of ${done.marks.length} posters in the right spot, ${done.points} points.${best?' New personal best!':''}${target?beat?' You beat the challenge!':` The score to beat was ${target}.`:''}`);
 }
 function deal(){
  if(run?.state!=='placed')return;
  const next=dealNext(run);setRun(next);
  if(next.state==='over'){finish(next);return;}
  playJuice('tick');setAnnounce(`Next: ${movies[next.deck[next.pos]].title}. Where does it go?`);
 }
 function place(slot:number,keyboard:boolean){
  if(run?.state!=='placing')return;
  const next=placeCard(run,slot,yearOf),hit=next.marks[next.marks.length-1],movie=movies[run.deck[run.pos]];
  byKey.current=keyboard;flyFrom.current=hand.current?.getBoundingClientRect()??null;
  setRun(next);setHot(-1);
  if(next.kind==='daily'){const s=saveDailyMarks(save,day,next.marks,next.marks.length>=next.deck.length-1);setSave(s);writeSave(s);}
  if(dealNext(next).state==='over')settle(next);
  if(hit)juice('correct',{streak:next.streak});else juice('wrong',{target:strip.current});
  setAnnounce(`${hit?`Right spot! ${movie.title} is from ${movie.year}. ${next.gain} points.`:`Not quite. ${movie.title} is from ${movie.year}.${next.kind==='endless'?` ${next.hearts} ${next.hearts===1?'heart':'hearts'} left.`:''}`}`);
 }

 // Auto-deal after the year has landed. Misses stay up longer so the right year sinks in.
 const dealRef=useRef(deal);
 useEffect(()=>{dealRef.current=deal;});
 const state=run?.state,lastHit=run?.marks[run.marks.length-1],pos=run?.pos??0;
 useEffect(()=>{
  if(state!=='placed')return;
  const t=setTimeout(()=>dealRef.current(),lastHit?1500:2500);
  return()=>clearTimeout(t);
 },[state,pos,lastHit]);

 // The poster flies from your hand to its place on the timeline.
 useLayoutEffect(()=>{
  const box=strip.current;if(!box||!state||state==='over')return;
  const card=box.querySelector<HTMLElement>('[data-fresh=true]')??(state==='placing'&&pos===1?box.querySelector<HTMLElement>('.rw-card'):null);
  if(state==='placed'&&card)box.scrollLeft=card.offsetLeft+card.offsetWidth/2-box.clientWidth/2;
  if(state==='placing'&&byKey.current){const slots=box.querySelectorAll<HTMLElement>('.rw-slot'),i=card?[...slots].findIndex(s=>s.offsetLeft>card.offsetLeft):0;slots[Math.max(0,i)]?.focus({preventScroll:true});}
  const from=flyFrom.current;flyFrom.current=null;
  const art=card?.querySelector<HTMLElement>('.rw-card-art');
  if(state!=='placed'||!from||!art||reduced()||!art.animate)return;
  const to=art.getBoundingClientRect(),ghost=art.cloneNode(true) as HTMLElement;
  ghost.className='rw-ghost';ghost.setAttribute('aria-hidden','true');
  Object.assign(ghost.style,{left:`${to.left}px`,top:`${to.top}px`,width:`${to.width}px`,height:`${to.height}px`});
  document.body.appendChild(ghost);art.style.visibility='hidden';
  const done=()=>{ghost.remove();art.style.visibility='';};
  const fly=ghost.animate([{transform:`translate(${from.left-to.left}px,${from.top-to.top}px) scale(${from.width/to.width})`},{transform:'translate(0,-14px) scale(1.12)',offset:.78},{transform:'none'}],{duration:520,easing:'cubic-bezier(.3,.8,.3,1)'});
  fly.onfinish=done;
  return()=>{fly.cancel();done();};
 },[state,pos]);
 // Warm the next few posters so each deal is instant.
 useEffect(()=>{if(run&&posters)for(const id of run.deck.slice(run.pos+1,run.pos+4)){const slug=posters.get(id);if(slug)new Image().src=posterUrl(slug);}},[run,posters]);

 /* ---------- Drag: the poster follows the finger, the nearest gap lights up, the strip scrolls at its edges ---------- */
 const setHotSlot=(i:number)=>{if(hotRef.current!==i){hotRef.current=i;setHot(i);if(i>=0)playJuice('tick');}};
 function aim(x:number,y:number){
  const box=strip.current;if(!box)return;
  const r=box.getBoundingClientRect();
  if(y<r.top-70||y>r.bottom+50){setHotSlot(-1);return;}
  let best=-1,far=Infinity;
  box.querySelectorAll<HTMLElement>('.rw-slot').forEach((s,i)=>{const b=s.getBoundingClientRect(),d=Math.abs(b.left+b.width/2-x);if(d<far){far=d;best=i;}});
  setHotSlot(best);
 }
 function edgeScroll(){
  const d=drag.current,box=strip.current;if(!d||!box)return;
  const r=box.getBoundingClientRect(),zone=56,push=hotRef.current<0?0:d.px<r.left+zone?d.px-r.left-zone:d.px>r.right-zone?d.px-r.right+zone:0;
  // Re-aim as the strip moves under a finger that is holding still.
  if(push){box.scrollLeft+=Math.max(-9,Math.min(9,push/5));aim(d.px,d.py);}
  d.raf=requestAnimationFrame(edgeScroll);
 }
 function down(e:PointerEvent<HTMLDivElement>){
  if(run?.state!=='placing'||e.button!==0||drag.current)return;
  try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}
  drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,px:e.clientX,py:e.clientY,moved:false,raf:requestAnimationFrame(edgeScroll)};
 }
 function move(e:PointerEvent<HTMLDivElement>){
  const d=drag.current;if(!d||d.id!==e.pointerId)return;
  const dx=e.clientX-d.x,dy=e.clientY-d.y;d.px=e.clientX;d.py=e.clientY;
  if(!d.moved&&Math.hypot(dx,dy)<dragSlop)return;
  if(!d.moved){d.moved=true;setDragging(true);}
  e.currentTarget.style.transform=`translate(${dx}px,${dy-(e.pointerType==='touch'?64:0)}px) rotate(${Math.max(-10,Math.min(10,dx/18))}deg) scale(.62)`;
  aim(e.clientX,e.clientY);
 }
 function drop(e:PointerEvent<HTMLDivElement>,cancelled=false){
  const d=drag.current;if(!d||d.id!==e.pointerId)return;
  cancelAnimationFrame(d.raf);drag.current=null;setDragging(false);
  const slot=hotRef.current;hotRef.current=-1;setHot(-1);
  if(d.moved&&!cancelled&&slot>=0)place(slot,false);
  e.currentTarget.style.transform='';
 }
 useEffect(()=>()=>{if(drag.current)cancelAnimationFrame(drag.current.raf);},[]);
 function arrows(e:KeyboardEvent<HTMLDivElement>){
  const slots=[...(strip.current?.querySelectorAll<HTMLElement>('.rw-slot')??[])],i=slots.indexOf(document.activeElement as HTMLElement);
  const to=i<0?-1:e.key==='ArrowLeft'?i-1:e.key==='ArrowRight'?i+1:e.key==='Home'?0:e.key==='End'?slots.length-1:-1;
  if(to<0||to>=slots.length)return;
  e.preventDefault();slots[to].focus();slots[to].scrollIntoView({block:'nearest',inline:'center',behavior:reduced()?'auto':'smooth'});
 }
 function jump(decade:number){
  const box=strip.current,i=run?.line.findIndex(c=>c.year>=decade)??-1,card=i<0?null:box?.querySelectorAll<HTMLElement>('.rw-card')[i];
  if(box&&card)box.scrollTo({left:card.offsetLeft-60,behavior:reduced()?'auto':'smooth'});
 }

 async function send(text:string){
  setFallback('');
  try{if(typeof navigator.share==='function'){await navigator.share({text});setNote('Shared.');return;}}
  catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);setNote('Copied. Paste it anywhere.');}
  catch{setFallback(text);setNote('Copy the text below.');}
 }

 const held=run&&run.state!=='over'?movies[run.deck[run.pos]]:null,heldSlug=run&&held?posters?.get(run.deck[run.pos]):undefined;
 const decades=run?[...new Set(run.line.map(c=>Math.floor(c.year/10)*10))]:[];
 const count=posters?poolCount(pool,'all',only):0,placed=run?placedCount(run.marks):0;
 const squares=(marks:boolean[])=><span className="rw-marks" role="img" aria-label={`${placedCount(marks)} of ${marks.length} placed right`}>{marks.map((m,i)=><i key={i} data-hit={m}/>)}</span>;
 return <section className="practice-area rw-area" aria-labelledby="rewind-title" data-dragging={dragging}>
  <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announce}</p>
  <div className="practice-nav"><button type="button" className="text-button" onClick={onBack}>Back to game intro</button>{run&&<span className="practice-badge">{run.kind==='daily'?`DAILY REEL #${rewindNumber(day)}`:`REWIND · ${practicePools.find(p=>p.value===run.pool)?.label.toUpperCase()}`}</span>}</div>

  {phase==='setup'&&<div className="practice-panel rw-setup">
   <span className="practice-eyebrow">WHICH CAME OUT FIRST?</span>
   <h1 id="rewind-title" tabIndex={-1} ref={heading}>RE<em>WIND.</em></h1>
   <p className="practice-lede">You get a poster. Drop it on the timeline in the right spot, oldest to newest. Every poster you place makes the next gap tighter.</p>
   {failed&&<p className="rw-error" role="alert">The posters didn’t load. <button type="button" className="text-button" onClick={()=>{setFailed(false);setAttempt(a=>a+1);}}>Try again</button></p>}
   {challenge&&<div className="rw-dare"><span className="rw-dare-tag">YOU’VE BEEN CHALLENGED</span><strong>Beat {challenge.target.toLocaleString('en-US')} points</strong><p>Same posters, same order. {practicePools.find(p=>p.value===challenge.pool)?.label}, {rewindMaxHearts} hearts.</p><button type="button" className="practice-primary" disabled={!posters} onClick={()=>startEndless(challenge.pool,challenge.seed)}>{posters?'Accept the challenge':'Loading posters…'}</button></div>}
   <div className="rw-modes">
    <article className="rw-mode" data-kind="daily">
     <span className="rw-mode-tag">Reel #{rewindNumber(today)}</span><h2>Daily Reel</h2>
     <p>{rewindDailyCards} posters, the same for everyone. One try a day.</p>
     {saved.length>0&&squares(saved)}
     <p className="rw-mode-note">{dailyDone?`Next reel in ${untilNextReel(now)}`:streakDays>0?`Keep your ${streakDays} day streak going`:'New reel at midnight UTC'}{dailyDone&&streakDays>0?` · ${streakDays} day streak`:''}</p>
     <button type="button" className="practice-primary" disabled={!posters} onClick={startDaily}>{!posters?'Loading posters…':dailyDone?'See my reel':saved.length?'Finish today’s reel':'Play today’s reel'}</button>
    </article>
    <article className="rw-mode" data-kind="endless">
     <span className="rw-mode-tag">{rewindMaxHearts} hearts</span><h2>Endless</h2>
     <p>Keep placing until you run out of hearts.</p>
     <fieldset className="practice-field"><legend>Pool</legend><div className="practice-choices">{practicePools.map(o=><button type="button" key={o.value} aria-pressed={o.value===pool} onClick={()=>setPool(o.value)}>{o.label}</button>)}</div></fieldset>
     <p className="rw-mode-note">{posters?`${count} posters`:'Counting posters…'}{save.bests[pool]?` · Your best: ${save.bests[pool]?.toLocaleString('en-US')}`:''}</p>
     <button type="button" className="practice-primary" disabled={!posters||count<2} onClick={()=>startEndless(pool,newSeed())}>Start endless</button>
    </article>
   </div>
  </div>}

  {phase==='run'&&run&&held&&<div className="practice-panel rw-table">
   <h1 id="rewind-title" className="sr-only">Rewind</h1>
   <div className="rw-hud" aria-label="Score">
    <div><b>{run.kind==='daily'?<>{run.marks.length+(run.state==='placing'?1:0)}<small>/{run.deck.length-1}</small></>:placed}</b><span>{run.kind==='daily'?'Poster':'Placed'}</span></div>
    <div><b>{run.points.toLocaleString('en-US')}</b><span>{target?`Beat ${target.toLocaleString('en-US')}`:'Points'}</span></div>
    <div data-lit={run.streak>1}><b><Flame size={18} aria-hidden="true"/>{run.streak}</b><span>Streak</span></div>
    {run.kind==='endless'&&<div role="img" aria-label={`${run.hearts} of ${rewindMaxHearts} hearts left`}><b className="rw-hearts" aria-hidden="true">{Array.from({length:rewindMaxHearts},(_,i)=><i key={i} data-on={i<run.hearts}>{i<run.hearts?'❤️':'🖤'}</i>)}</b><span>Hearts</span></div>}
   </div>
   <div className="rw-hand" data-state={run.state} data-hit={run.state==='placed'?lastHit:undefined}>
    {run.state==='placing'?<>
     <div key={run.pos} ref={hand} className="rw-held" onPointerDown={down} onPointerMove={move} onPointerUp={e=>drop(e)} onPointerCancel={e=>drop(e,true)} onDragStart={e=>e.preventDefault()}>
      <Poster slug={heldSlug} title={held.title} className="rw-held-art" eager/><span className="rw-year-mask" aria-hidden="true">????</span>
     </div>
     <div className="rw-ask"><h2>{held.title}</h2><p>{run.marks.length?`Where does it go?`:<>Older or newer? <b>Drag the poster</b> down, or tap a <b>+</b> gap.</>}</p></div>
    </>:<div className="rw-verdict">
     <span className="rw-verdict-tag">{lastHit?run.streak>2?`${run.streak} IN A ROW`:'RIGHT SPOT':'NOT QUITE'}</span>
     <strong className="rw-verdict-year"><span className="sr-only">{held.year}</span><YearRoll key={run.pos} year={held.year}/></strong>
     <p>{held.title}{lastHit?<b> +{run.gain}</b>:null}</p>
     <button type="button" className="text-button" onClick={deal}>{run.hearts<=0||run.pos+1>=run.deck.length?'See results':'Next poster'}</button>
    </div>}
   </div>
   {decades.length>1&&run.line.length>4&&<div className="rw-decades" data-long={run.line.length>7} role="group" aria-label="Jump to a decade">{decades.map(d=><button type="button" key={d} onClick={()=>jump(d)}>{d}s</button>)}</div>}
   <div className="rw-film" data-miss={run.state==='placed'&&!lastHit}>
    <div ref={strip} className="rw-strip" role="group" aria-label="Timeline, oldest to newest" onKeyDown={arrows} data-state={run.state}>
     <div className="rw-track">
      <span className="rw-end" aria-hidden="true">OLDER</span>
      {run.line.map((c,i)=>{const prev=run.line[i-1],m=movies[c.id];return [
       <button type="button" key={`s${i}`} className="rw-slot" data-hot={hot===i} aria-disabled={run.state!=='placing'} aria-label={prev?`Place between ${movies[prev.id].title} (${prev.year}) and ${m.title} (${c.year})`:`Place before ${m.title} (${c.year})`} onClick={e=>place(i,e.detail===0)}><Plus size={18} aria-hidden="true"/></button>,
       <figure key={c.id} className="rw-card" data-mark={c.mark} data-fresh={i===run.lastSlot&&run.marks.length>0}><div className="rw-card-art"><Poster slug={posters?.get(c.id)} title={m.title} className="rw-card-img" eager/></div><figcaption><b>{c.year}</b><span>{m.title}</span></figcaption></figure>];})}
      <button type="button" className="rw-slot" data-hot={hot===run.line.length} aria-disabled={run.state!=='placing'} aria-label={`Place after ${movies[run.line[run.line.length-1].id].title} (${run.line[run.line.length-1].year})`} onClick={e=>place(run.line.length,e.detail===0)}><Plus size={18} aria-hidden="true"/></button>
      <span className="rw-end" aria-hidden="true">NEWER</span>
     </div>
    </div>
   </div>
   {run.kind==='endless'&&<button type="button" className="text-button rw-quit" onClick={()=>{const over:RewindRun={...run,state:'over'};setRun(over);finish(over,dealNext(run).state==='over'?isBest:settle(over));}}>End run</button>}
  </div>}

  {phase==='end'&&run&&<div className="practice-panel practice-end-panel">
   <span className="practice-eyebrow">{run.kind==='daily'?`DAILY REEL #${rewindNumber(day)}`:run.hearts<=0?'OUT OF HEARTS':'THAT’S A WRAP'}</span>
   <h1 id="rewind-title" tabIndex={-1} ref={heading} aria-label={`${run.points} points.`}><CountUp value={run.points}/> <em>POINTS.</em></h1>
   {isBest&&<p className="practice-newbest"><Trophy size={18} aria-hidden="true"/>New best!</p>}
   {target>0&&<p className="rw-versus" data-won={run.points>target}>{run.points>target?`Challenge beaten by ${(run.points-target).toLocaleString('en-US')} points.`:run.points===target?'Dead heat. Exactly the same score.':`${(target-run.points).toLocaleString('en-US')} points short of ${target.toLocaleString('en-US')}.`}</p>}
   <div className="practice-stats"><div><b>{placed}/{run.marks.length}</b><span>Right spot</span></div><div><b>{run.bestStreak}</b><span>Best streak</span></div><div><b>{run.kind==='daily'?liveStreak(save.streak,day):(save.bests[run.pool]??0).toLocaleString('en-US')}</b><span>{run.kind==='daily'?'Day streak':'Personal best'}</span></div></div>
   {run.kind==='daily'&&<p className="practice-lede">{review?'You’ve already played today’s reel. ':''}Next reel in {untilNextReel(now)}.</p>}
   {run.kind==='daily'&&<DailyFourNext/>}
   <div className="practice-actions">
    <button type="button" className="practice-primary" onClick={()=>void send(rewindShareText(run,day))}>{run.kind==='daily'?<><Share2 size={18} aria-hidden="true"/>Share result</>:<><Link2 size={18} aria-hidden="true"/>Challenge a friend</>}</button>
    <button type="button" className="practice-share" onClick={fresh}><Rewind size={18} aria-hidden="true"/>{run.kind==='daily'?'Play endless':'New reel'}</button>
    <button type="button" className="text-button" onClick={toSetup}>All Rewind modes</button>
   </div>
   {run.kind==='endless'&&<p className="practice-lede rw-link-note">Your link deals the same posters in the same order, with your score to beat.</p>}
   <p className="practice-share-note" role="status">{note}</p>
   {fallback&&<textarea className="practice-share-text" readOnly rows={4} aria-label="Result text to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}
   <h2 className="rw-reel-title">Your reel</h2>
   <ol className="rw-reel">{run.line.map(c=><li key={c.id} data-mark={c.mark}><Poster slug={posters?.get(c.id)} title={movies[c.id].title} className="rw-reel-img"/><b>{c.year}</b><span>{movies[c.id].title}</span><small>{c.mark==='start'?'Opening card':c.mark==='hit'?'Right spot':'Missed'}</small></li>)}</ol>
   {run.marks.length>0&&<ShareCardButton data={rewindCardData(run,day,isBest)}/>}
  </div>}
 </section>;
}

/** Landing tile for the mode. The fanned posters are decoration; the link text carries the meaning. */
export function RewindHomeLink({onOpen}:{onOpen:()=>void}){
 return <a href="?rewind=1" className="rw-tile" onClick={e=>{if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();onOpen();}}>
  <span className="rw-tile-fan" aria-hidden="true">{['jurassic-park','inception','barbie'].map(s=><i key={s} style={{backgroundImage:`url(${posterUrl(s)})`}}/>)}</span>
  <span className="rw-tile-copy"><small>Daily reel</small><strong><Rewind size={18} aria-hidden="true"/>Rewind</strong><span>Which came out first? Build the timeline.</span></span>
 </a>;
}
