'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Coins,Lightbulb,Link2,RotateCcw,Share2,Star,Trophy,X} from 'lucide-react';
import {Art} from '@/components/cap-game';
import {CountUp,usePrimeJuice} from '@/components/juice';
import {ScratchFoil} from '@/components/scratch-foil';
import {ShareCardButton} from '@/components/share-card-button';
import {movies,activeMovieIds} from '@/lib/game';
import {juice} from '@/lib/juice';
import {playJuice} from '@/lib/juice-sound';
import {buildPosterIndex,posterMap,posterSourcesUrl,posterUrl,type PosterSources} from '@/lib/poster-peek';
import {poolIndices,practicePools,type PracticePool} from '@/lib/practice';
import {DailyFourNext} from '@/components/daily-four';
import {noteDaily} from '@/lib/daily-four-store';
import {awardProgress} from '@/lib/progression-store';
import {liveStreak,newSeed,parseChallenge,untilNextReel} from '@/lib/rewind';
import {buildRoll,callTicket,dailyRollSeed,foilKept,goldenTicket,newFoil,parseScratchSave,rollHits,rollTotal,saveDailyRoll,saveRollBest,scratchCardData,scratchClueCost,scratchDay,scratchMax,scratchNumber,scratchShareText,scratchStorageKey,scratchTickets,startRoll,ticketGrade,ticketValue,unpackFoil,type Foil,type ScratchResult,type ScratchRun,type ScratchSave} from '@/lib/scratch';

const readSave=():ScratchSave=>{try{return parseScratchSave(localStorage.getItem(scratchStorageKey));}catch{return parseScratchSave(null);}};
const writeSave=(s:ScratchSave)=>{try{localStorage.setItem(scratchStorageKey,JSON.stringify(s));}catch{}};
// `?scratch=pool.seed.score` has the same shape as a Rewind link.
const firstChallenge=()=>parseChallenge(new URLSearchParams(window.location.search).get('scratch'));
const poolLabel=(p:PracticePool)=>practicePools.find(o=>o.value===p)?.label??'';
const num=(n:number)=>n.toLocaleString('en-US');

/** The roll at a glance: what each ticket paid, where you are, and the golden one at the end. */
function Roll({results,at}:{results:readonly ScratchResult[];at:number}){
 return <ol className="so-roll" aria-label="Tickets">{Array.from({length:scratchTickets},(_,i)=>{
  const r=results[i];
  return <li key={i} data-grade={r?ticketGrade(r,i):undefined} data-now={i===at} data-golden={i===goldenTicket} aria-current={i===at?'step':undefined}>
   {r?r.hit?<b>{r.points}</b>:<X size={18} aria-label="void"/>:i===goldenTicket?<><Star size={15} aria-hidden="true"/><b>×2</b></>:<b>{i+1}</b>}</li>;
 })}</ol>;
}

/** A free ticket on the setup screen: the quickest way to explain the game is to let you scratch one. */
function TryOne(){
 const foil=useRef<Foil>(newFoil()),[value,setValue]=useState(scratchMax);
 return <div className="so-try"><div className="so-ticket"><div className="so-head"><span>Try it</span><b>{value}</b></div><ScratchFoil demo slug="gladiator" foil={foil} onScratch={()=>setValue(ticketValue(foil.current,0))}/></div></div>;
}

export function ScratchGame({onBack}:{onBack:()=>void}){
 const [posters,setPosters]=useState<Map<number,string>|null>(null),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 const [save,setSave]=useState<ScratchSave>(readSave),[now,setNow]=useState(()=>Date.now()),[pool,setPool]=useState<PracticePool>('mixed'),[challenge,setChallenge]=useState(firstChallenge);
 const [run,setRun]=useState<ScratchRun|null>(null),[pos,setPos]=useState(0),[over,setOver]=useState(false),[clues,setClues]=useState(0),[value,setValue]=useState(scratchMax);
 const [day,setDay]=useState(''),[review,setReview]=useState(false),[isBest,setIsBest]=useState(false),[announce,setAnnounce]=useState(''),[note,setNote]=useState(''),[fallback,setFallback]=useState('');
 const heading=useRef<HTMLHeadingElement>(null),next=useRef<HTMLButtonElement>(null),picks=useRef<HTMLDivElement>(null),foil=useRef<Foil>(newFoil()),runId=useRef(''),cluesRef=useRef(0);
 usePrimeJuice();
 const phase=!run?'setup':over?'end':'run';

 useEffect(()=>{
  let live=true;
  fetch(posterSourcesUrl).then(r=>{if(!r.ok)throw new Error('poster list');return r.json();}).then(d=>{if(live)setPosters(posterMap(buildPosterIndex(d as PosterSources),movies,activeMovieIds));}).catch(()=>{if(live)setFailed(true);});
  return()=>{live=false;};
 },[attempt]);
 useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),30_000);return()=>clearInterval(id);},[]);
 useEffect(()=>{window.scrollTo({top:0});if(phase!=='run')heading.current?.focus({preventScroll:true});},[phase]);

 const only=useMemo(()=>posters?(i:number)=>posters.has(i):undefined,[posters]);
 const today=scratchDay(now),saved=save.daily?.day===today?save.daily.results:[],dailyDone=saved.length>=scratchTickets,streakDays=liveStreak(save.streak,today);
 const target=challenge&&run?.kind==='free'&&run.seed===challenge.seed&&run.pool===challenge.pool?challenge.target:0;
 const golden=pos===goldenTicket,ticket=run?.deck[pos],result=run?.results[pos],total=run?rollTotal(run.results):0;

 const keep=(s:ScratchSave)=>{setSave(s);writeSave(s);};
 function load(at:number,onTicket:Foil,used:number){
  foil.current=onTicket;cluesRef.current=used;setPos(at);setClues(used);setValue(ticketValue(onTicket,used,at===goldenTicket));
 }
 function open(r:ScratchRun,onTicket:Foil,used:number){
  const at=Math.min(r.results.length,r.deck.length-1);runId.current=String(Date.now());
  setRun(r);setOver(r.results.length>=r.deck.length);load(at,onTicket,used);setIsBest(false);setNote('');setFallback('');
  setAnnounce(`Ticket ${at+1} of ${r.deck.length}. Scratch the foil, then pick the title.`);
 }
 const print=(p:PracticePool,seed:string)=>buildRoll(poolIndices(p,'all',only),movies,seed);
 /** Files a finished roll. The last call does this, not "Cash in", so leaving early never loses the XP. Safe to repeat for a daily. */
 function file(r:ScratchRun,on:string){
  const points=rollTotal(r.results),daily=r.kind==='daily';
  awardProgress({kind:'scratch',id:daily?`so:${on}`:`so:${runId.current}`,at:Date.now(),hits:rollHits(r.results),points,daily});
  if(daily)noteDaily('scratch',on,points);
 }
 function startDaily(){
  const d=scratchDay(Date.now()),mine=save.daily?.day===d?save.daily:undefined,seed=dailyRollSeed(d);
  const roll=startRoll('daily','mixed',seed,print('mixed',seed),mine?.results??[]),finished=roll.results.length>=roll.deck.length;
  setDay(d);setReview(finished);open(roll,unpackFoil(mine?.foil),mine?.clues??0);if(finished)file(roll,d);
 }
 function startFree(p:PracticePool,seed:string){setDay(scratchDay(Date.now()));setReview(false);open(startRoll('free',p,seed,print(p,seed)),newFoil(),0);}
 function fresh(){setChallenge(null);window.history.replaceState(null,'','?scratch=1');startFree(run?.pool??pool,newSeed());}
 function toSetup(){setRun(null);setOver(false);setChallenge(null);setNow(Date.now());window.history.replaceState(null,'','?scratch=1');}

 /** Daily only: foil and clues are saved as they go, so a refresh never prints a fresh ticket. */
 function keepTicket(){if(run?.kind==='daily'&&!result)keep(saveDailyRoll(save,day,run.results,foil.current,cluesRef.current));}
 const keepRef=useRef(keepTicket);
 useEffect(()=>{keepRef.current=keepTicket;});
 useEffect(()=>{const hide=()=>keepRef.current();window.addEventListener('pagehide',hide);return()=>window.removeEventListener('pagehide',hide);},[]);

 function buyClue(){
  if(!ticket||result||clues>=3)return;
  const n=clues+1;cluesRef.current=n;setClues(n);const worth=ticketValue(foil.current,n,golden);setValue(worth);playJuice('clue');keepTicket();
  setAnnounce(`Clue ${n}: ${ticket.clues[n-1]} The ticket now pays ${worth}.`);
 }
 function call(pick:number){
  if(!run||!ticket||result)return;
  const done=callTicket(run,pick,foil.current,clues);if(done===run)return;
  const r=done.results[pos],m=movies[ticket.id];
  setRun(done);if(done.kind==='daily')keep(saveDailyRoll(save,day,done.results));
  if(done.results.length>=done.deck.length){
   if(done.kind==='free'){const b=saveRollBest(save,done.pool,rollTotal(done.results));setIsBest(b.isBest);keep(b.save);}
   file(done,day);
  }
  if(r.hit)juice(golden?'win':'correct');else juice('wrong',{target:picks.current});
  setAnnounce(r.hit?`Winner! ${m.title}, ${m.year}. ${r.points} points with ${r.left}% of the foil left.`:`Void. It was ${m.title}, ${m.year}.`);
 }
 function goOn(){
  if(!run||!result)return;
  if(pos+1<run.deck.length){load(pos+1,newFoil(),0);window.scrollTo({top:0});playJuice('round');setAnnounce(`Ticket ${pos+2} of ${run.deck.length}.${pos+1===goldenTicket?' Golden ticket, it pays double.':''} Scratch the foil, then pick the title.`);return;}
  const points=rollTotal(run.results),hits=rollHits(run.results),best=isBest;
  setOver(true);
  const beat=target>0&&points>target;
  if(best||beat||hits===run.deck.length)juice('best');else playJuice('finish');
  setAnnounce(`Roll finished. ${points} points, ${hits} of ${run.deck.length} winners.${best?' New best!':''}${target?beat?' You beat the challenge!':` The score to beat was ${target}.`:''}`);
 }
 useEffect(()=>{if(result&&!over)next.current?.focus({preventScroll:true});},[result,over]);
 const callRef=useRef(call);
 useEffect(()=>{callRef.current=call;});
 useEffect(()=>{
  if(phase!=='run'||!ticket)return;
  const key=(e:globalThis.KeyboardEvent)=>{
   const i='1234'.indexOf(e.key);
   if(e.key.length!==1||i<0||e.repeat||e.metaKey||e.ctrlKey||e.altKey||document.querySelector('[role=dialog]'))return;
   e.preventDefault();callRef.current(ticket.options[i]);
  };
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[phase,ticket]);
 // Warm the next poster so its foil never sits over an empty frame.
 useEffect(()=>{const slug=run&&posters?.get(run.deck[pos+1]?.id??-1);if(slug)new Image().src=posterUrl(slug);},[run,pos,posters]);

 async function send(text:string){
  setFallback('');
  try{if(typeof navigator.share==='function'){await navigator.share({text});setNote('Shared.');return;}}
  catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);setNote('Copied. Paste it anywhere.');}
  catch{setFallback(text);setNote('Copy the text below.');}
 }

 return <section className="practice-area rw-area so-area" aria-labelledby="so-title" data-golden={phase==='run'&&golden}>
  <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announce}</p>
  <div className="practice-nav"><button type="button" className="text-button" onClick={onBack}>Back to game intro</button>{run&&<span className="practice-badge">{run.kind==='daily'?`DAILY SCRATCH #${scratchNumber(day)}`:`SCRATCH OFF · ${poolLabel(run.pool).toUpperCase()}`}</span>}</div>

  {phase==='setup'&&<div className="practice-panel so-setup">
   <div className="so-intro">
    <div className="so-intro-copy">
     <h1 id="so-title" tabIndex={-1} ref={heading}>Scratch <em>off.</em></h1>
     <p className="practice-lede">There’s a poster under the foil. Scratch just enough to name it: every ticket starts at {scratchMax} and loses value with each bit of foil you take off.</p>
     <ul className="so-rules">
      <li><Coins size={22} aria-hidden="true"/><span>{scratchTickets} tickets a roll. The last one is golden and pays double.</span></li>
      <li><Lightbulb size={22} aria-hidden="true"/><span>Stuck? Buy up to 3 clues for {scratchClueCost} points each.</span></li>
      <li><X size={22} aria-hidden="true"/><span>One call per ticket. Pick the wrong title and it’s void.</span></li>
     </ul>
    </div>
    <TryOne/>
   </div>
   {failed&&<p className="rw-error" role="alert">The posters didn’t load. <button type="button" className="text-button" onClick={()=>{setFailed(false);setAttempt(a=>a+1);}}>Try again</button></p>}
   {challenge&&<div className="rw-dare"><strong>Beat {num(challenge.target)} points</strong><p>A friend sent you this roll. Same five tickets, {poolLabel(challenge.pool)}.</p><button type="button" className="practice-primary" disabled={!posters} onClick={()=>startFree(challenge.pool,challenge.seed)}>{posters?'Accept the challenge':'Loading posters…'}</button></div>}
   <div className="rw-modes">
    <article className="rw-mode" data-kind="daily">
     <span className="rw-mode-tag">Roll #{scratchNumber(today)}</span><h2>Daily Scratch</h2>
     <p>Today’s {scratchTickets} tickets are the same for everyone. One try.</p>
     {saved.length>0&&<Roll results={saved} at={-1}/>}
     <p className="rw-mode-note">{dailyDone?`Next roll in ${untilNextReel(now)}`:streakDays>0?`Keep your ${streakDays} day streak going`:'New roll at midnight UTC'}{dailyDone&&streakDays>0?` · ${streakDays} day streak`:''}</p>
     <button type="button" className="practice-primary" disabled={!posters} onClick={startDaily}>{!posters?'Loading posters…':dailyDone?'See my tickets':saved.length||save.daily?.day===today?'Finish today’s roll':'Scratch today’s roll'}</button>
    </article>
    <article className="rw-mode" data-kind="endless">
     <span className="rw-mode-tag">No limit</span><h2>Free roll</h2>
     <p>Fresh tickets whenever you like.</p>
     <fieldset className="practice-field"><legend>Pool</legend><div className="practice-choices">{practicePools.map(o=><button type="button" key={o.value} aria-pressed={o.value===pool} onClick={()=>setPool(o.value)}>{o.label}</button>)}</div></fieldset>
     {save.bests[pool]?<p className="rw-mode-note">Your best: {num(save.bests[pool]??0)}</p>:null}
     <button type="button" className="practice-primary" disabled={!posters} onClick={()=>startFree(pool,newSeed())}>Print a roll</button>
    </article>
   </div>
  </div>}

  {phase==='run'&&run&&ticket&&<div className="so-table" data-clues={result?0:clues}>
   <h1 id="so-title" className="sr-only">Scratch Off</h1>
   <div className="so-hud"><button type="button" className="so-quit" aria-label="Back to game intro" onClick={onBack}><ArrowLeft size={20} aria-hidden="true"/></button><Roll results={run.results} at={pos}/><div className="so-total"><b>{num(total)}</b><span>{target?`Beat ${num(target)}`:'Points'}</span></div></div>
   <div className="so-play">
    <div className="so-ticket" key={pos} data-golden={golden} data-result={result?result.hit?'hit':'miss':undefined}>
     <div className="so-head"><span>{golden?'Golden ticket':`Ticket ${pos+1}`}</span><b data-low={value<=(golden?300:150)}>{result?result.points:value}</b></div>
     <ScratchFoil slug={posters?.get(ticket.id)} golden={golden} foil={foil} revealed={!!result} onScratch={()=>setValue(ticketValue(foil.current,cluesRef.current,golden))} onRest={keepTicket}/>
     {result&&<span className="so-stamp" aria-hidden="true">{result.hit?'WINNER':'VOID'}</span>}
    </div>
    <div className="so-side" ref={picks}>
     {!result?<>
      {clues>0?<ol className="so-clues">{ticket.clues.slice(0,clues).map((c,i)=><li key={i}><b aria-hidden="true">{i+1}</b><p>{c}</p></li>)}</ol>:<h2 className="so-ask">What’s under the foil?</h2>}
      <div className="so-options">{ticket.options.map((o,i)=><button type="button" key={o} onClick={()=>call(o)}><kbd aria-hidden="true">{i+1}</kbd><span>{movies[o].title}</span></button>)}</div>
      <button type="button" className="so-buy" disabled={clues>=3} onClick={buyClue}><Lightbulb size={20} aria-hidden="true"/>{clues>=3?'That’s all 3 clues':<>{clues?'Another clue':'Buy a clue'} <b>−{scratchClueCost*(golden?2:1)}</b></>}</button>
     </>:<div className="so-result" data-hit={result.hit}>
      <p className="so-gain">{result.hit?`+${num(result.points)}`:'Void'}</p>
      <h2>{movies[ticket.id].title} <small>{movies[ticket.id].year}</small></h2>
      <p>{result.hit?`Called with ${result.left}% of the foil still on${result.clues?` and ${result.clues} ${result.clues===1?'clue':'clues'}`:''}.`:<>You said <b>{movies[result.pick].title}</b></>}</p>
      <button type="button" ref={next} className="practice-primary" onClick={goOn}>{pos+1<run.deck.length?pos+1===goldenTicket?'Golden ticket':'Next ticket':'Cash in'}<ArrowRight size={20} aria-hidden="true"/></button>
     </div>}
    </div>
   </div>
  </div>}

  {phase==='end'&&run&&<div className="practice-panel practice-end-panel">
   <h1 id="so-title" tabIndex={-1} ref={heading} aria-label={`${total} points.`}><CountUp value={total}/> <em>points.</em></h1>
   {isBest&&<p className="practice-newbest"><Trophy size={18} aria-hidden="true"/>New best!</p>}
   {target>0&&<p className="cap-versus so-versus" data-won={total>target}>{total>target?`Challenge beaten by ${num(total-target)} points.`:total===target?'Dead heat. Exactly the same score.':`${num(target-total)} points short of ${num(target)}.`}</p>}
   <div className="practice-stats"><div><b>{rollHits(run.results)}/{run.results.length}</b><span>Winners</span></div><div><b>{foilKept(run.results)}%</b><span>Foil left</span></div><div><b>{run.kind==='daily'?liveStreak(save.streak,day):num(save.bests[run.pool]??0)}</b><span>{run.kind==='daily'?'Day streak':'Personal best'}</span></div></div>
   {run.kind==='daily'&&<p className="practice-lede">{review?'You’ve already scratched today’s roll. ':''}Next roll in {untilNextReel(now)}.</p>}
   {run.kind==='daily'&&<DailyFourNext/>}
   <div className="practice-actions">
    <button type="button" className="practice-primary" onClick={()=>void send(scratchShareText(run,day))}>{run.kind==='daily'?<><Share2 size={18} aria-hidden="true"/>Share result</>:<><Link2 size={18} aria-hidden="true"/>Challenge a friend</>}</button>
    <button type="button" className="practice-share" onClick={fresh}><RotateCcw size={18} aria-hidden="true"/>{run.kind==='daily'?'Play a free roll':'New roll'}</button>
    <button type="button" className="text-button" onClick={toSetup}>Back to rolls</button>
   </div>
   <p className="practice-share-note" role="status">{note||(run.kind==='free'?'Your link prints the same five tickets, with your score to beat.':'')}</p>
   {fallback&&<textarea className="practice-share-text" readOnly rows={5} aria-label="Result text to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}
   <ol className="so-log">{run.results.map((r,i)=>{const id=run.deck[i].id;return <li key={i} data-hit={r.hit} data-golden={i===goldenTicket}>
    <Art slug={posters?.get(id)} title={movies[id].title} className="so-log-art"/>
    <div><b>{movies[id].title}</b><p>{r.hit?`${r.left}% foil left${r.clues?`, ${r.clues} ${r.clues===1?'clue':'clues'}`:''}`:`You said ${movies[r.pick]?.title??'something else'}`}</p></div>
    <strong>{r.hit?`+${r.points}`:'Void'}</strong></li>;})}</ol>
   <ShareCardButton data={scratchCardData(run,day,isBest)}/>
  </div>}
 </section>;
}

/** Landing tile for the mode. The foil art is decoration; the link text carries the meaning. */
export function ScratchHomeLink({onOpen}:{onOpen:()=>void}){
 return <a href="?scratch=1" className="rw-tile so-tile" onClick={e=>{if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();onOpen();}}>
  <span className="so-tile-art" aria-hidden="true"><i style={{backgroundImage:`url(${posterUrl('jaws')})`}}/><svg viewBox="0 0 60 90" preserveAspectRatio="none"><defs><linearGradient id="so-metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff2b8"/><stop offset=".35" stopColor="#d1921b"/><stop offset=".6" stopColor="#ffe58a"/><stop offset="1" stopColor="#b0740d"/></linearGradient><mask id="so-hole"><rect width="60" height="90" fill="#fff"/><path d="M14 34 44 22 16 48 48 38 20 62 46 54" fill="none" stroke="#000" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round"/></mask></defs><rect width="60" height="90" fill="url(#so-metal)" mask="url(#so-hole)"/></svg><u>3C</u></span>
  <span className="rw-tile-copy"><small>Daily roll</small><strong>Scratch Off</strong><span>Name the poster. Scratch less, win more.</span></span>
 </a>;
}
