'use client';
import {useCallback,useEffect,useRef,useState,type PointerEvent} from 'react';
import {ArrowRight,Link2,LockKeyhole,RotateCcw,Trophy,Users} from 'lucide-react';
import {Art} from '@/components/cap-game';
import {CountUp,StreakBadge,usePrimeJuice} from '@/components/juice';
import {movies} from '@/lib/game';
import {juice} from '@/lib/juice';
import {playJuice} from '@/lib/juice-sound';
import {buildPosterIndex,posterMap,posterSourcesUrl,posterUrl,type PosterSources} from '@/lib/poster-peek';
import {pointsForClue,poolIndices} from '@/lib/practice';
import {awardProgress} from '@/lib/progression-store';
import {buildQfDeck,parseQfBest,parseQfChallenge,qfMaxPoints,qfNext,qfOver,qfPick,qfReveal,qfRounds,qfSettled,qfShareText,qfSolved,qfStorageKey,qfStreak,qfTotal,qfVerdict,startQf,type QfChallenge,type QfRun} from '@/lib/quick-five';
import {newSeed} from '@/lib/rewind';
import {cardFrameDelta} from '@/lib/stage-scroll';

const num=(n:number)=>n.toLocaleString('en-US');
const readBest=()=>{try{return parseQfBest(localStorage.getItem(qfStorageKey));}catch{return 0;}};

const headerSpace=76;
/** Once someone is playing, the whole card belongs on screen. On a short screen a reveal keeps its title and next button in view. */
function frame(el:HTMLElement|null){
 if(!el)return;
 const by=cardFrameDelta(el.getBoundingClientRect(),headerSpace,window.innerHeight,el.dataset.phase==='reveal'?'bottom':'top');
 if(by)window.scrollBy({top:by,behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
}

/** The hero card: five real rounds, playable without leaving the home screen. The poster is the glass behind the clues. */
export function QuickFive({onHost}:{onHost:()=>void}){
 const [posters,setPosters]=useState<Map<number,string>|null>(null),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 const [run,setRun]=useState<QfRun|null>(null),[ended,setEnded]=useState(false),[dare,setDare]=useState<QfChallenge|null>(null),[best,setBest]=useState({score:0,fresh:false});
 const [say,setSay]=useState(''),[note,setNote]=useState(''),[fallback,setFallback]=useState('');
 const card=useRef<HTMLDivElement>(null),ask=useRef<HTMLHeadingElement>(null),next=useRef<HTMLButtonElement>(null),score=useRef<HTMLHeadingElement>(null),runId=useRef('');
 usePrimeJuice();

 const deal=useCallback((map:Map<number,string>,seed:string)=>{
  const deck=buildQfDeck(poolIndices('mixed','all',i=>map.has(i)),movies,seed);
  runId.current=`${seed}:${Date.now()}`;
  setRun(startQf(seed,deck));setEnded(false);setNote('');setFallback('');
 },[]);
 useEffect(()=>{
  let live=true;
  fetch(posterSourcesUrl).then(r=>{if(!r.ok)throw new Error('poster list');return r.json();}).then(d=>{
   if(!live)return;
   const map=posterMap(buildPosterIndex(d as PosterSources),movies,movies.keys()),from=parseQfChallenge(new URLSearchParams(window.location.search).get('five'));
   setPosters(map);setDare(from);setBest({score:readBest(),fresh:false});deal(map,from?.seed??newSeed());
   if(from)card.current?.scrollIntoView({block:'center'});
  }).catch(()=>{if(live)setFailed(true);});
  return()=>{live=false;};
 },[attempt,deal]);

 const round=run?.deck[run.pos],settled=!!run&&qfSettled(run),last=settled?run.log[run.pos]:null,movie=round?movies[round.id]:null,total=run?qfTotal(run):0,target=dare&&run?.seed===dare.seed?dare.target:0;
 const phase=!run||!round?'load':ended?'end':settled?'reveal':'play';
 // The next poster is fetched early, so it is ready behind the glass when its round starts.
 const upcoming=run&&posters?posters.get(run.deck[run.pos+1]?.id):undefined;
 useEffect(()=>{if(upcoming){const img=new Image();img.src=posterUrl(upcoming);}},[upcoming]);

 const focus=(to:{current:HTMLElement|null})=>requestAnimationFrame(()=>{to.current?.focus({preventScroll:true});frame(card.current);});
 function update(r:QfRun){
  setRun(r);
  if(!qfSettled(r)||!movie)return;
  const x=r.log[r.pos];
  if(x.clue)juice('correct',{points:x.points,streak:qfStreak(r)});else juice('wrong',{target:card.current});
  setSay(x.clue?`Correct. ${movie.title}. ${x.points} points.`:`Out of guesses. It was ${movie.title}.`);
  focus(next);
 }
 function pick(option:number){
  if(!run||!round)return;
  const r=qfPick(run,option);if(r===run)return;
  update(r);
  if(!qfSettled(r)){juice('wrong',{target:card.current});setSay(`Not ${movies[option].title}. Clue ${r.clue+1}: ${round.clues[r.clue]}`);focus(ask);}
 }
 function more(){
  if(!run||!round)return;
  const r=qfReveal(run);if(r===run)return;
  setRun(r);playJuice('clue');setSay(`Clue ${r.clue+1}: ${round.clues[r.clue]}`);focus(ask);
 }
 function onward(){
  if(!run)return;
  if(!qfOver(run)){const r=qfNext(run);setRun(r);playJuice('round');setSay(`Round ${r.pos+1} of ${qfRounds}. Clue 1: ${r.deck[r.pos].clues[0]}`);focus(ask);return;}
  const points=qfTotal(run),fresh=points>best.score;
  if(fresh)try{localStorage.setItem(qfStorageKey,JSON.stringify({best:points}));}catch{}
  setBest({score:Math.max(points,best.score),fresh});setEnded(true);setSay('');
  awardProgress({kind:'five',id:`qf:${runId.current}`,at:Date.now(),solves:qfSolved(run),points});
  if(target?points>target:points>=1200)juice('win');else playJuice('finish');
  focus(score);
 }
 function again(){
  if(!posters)return;
  setDare(null);if(new URLSearchParams(window.location.search).has('five'))window.history.replaceState(null,'',window.location.pathname);
  deal(posters,newSeed());playJuice('round');focus(ask);
 }
 async function share(){
  if(!run)return;
  const text=qfShareText(run);setFallback('');
  try{if(typeof navigator.share==='function'){await navigator.share({text});setNote('Shared.');return;}}
  catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);setNote('Copied. They get the same five.');}
  catch{setFallback(text);setNote('Copy the text below.');}
 }

 /* The card leans towards the mouse. CSS ignores this for touch and reduced motion. */
 const lean=(e:PointerEvent<HTMLDivElement>)=>{
  const el=card.current;if(!el||e.pointerType!=='mouse')return;
  const b=e.currentTarget.getBoundingClientRect(),x=(e.clientX-b.left)/b.width-.5,y=(e.clientY-b.top)/b.height-.5;
  el.style.setProperty('--qf-x',x.toFixed(3));el.style.setProperty('--qf-y',y.toFixed(3));
 };

 return <section className="gz-demo qf" id="quick-five" aria-labelledby="qf-title" onPointerMove={lean} onPointerLeave={()=>{card.current?.style.removeProperty('--qf-x');card.current?.style.removeProperty('--qf-y');}}>
  <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{say}</p>
  <div className="gz-card qf-card" ref={card} data-phase={phase} data-clue={run?.clue??0} data-hit={!!last?.clue} data-started={!!run&&(run.pos>0||run.clue>0||settled)}>
   <div className="qf-glass" aria-hidden="true">{round&&movie&&posters&&<Art key={`${run?.seed}${round.id}`} slug={posters.get(round.id)} title="" className="qf-poster"/>}</div>
   <div className="gz-card-top">
    <h2 id="qf-title" className="gz-live"><i aria-hidden="true"/>Quick Five</h2>
    <span className="qf-pips" role="img" aria-label={run?`Round ${run.pos+1} of ${qfRounds}`:'Five rounds'}>{Array.from({length:qfRounds},(_,i)=><i key={i} data-clue={run?.log[i]?.clue} data-now={i===run?.pos&&!ended}/>)}</span>
    <span className="gz-timer qf-score"><CountUp value={total} duration={600}/><span className="sr-only"> points</span></span>
   </div>

   {phase==='load'&&(failed
    ?<div className="qf-fail"><p>The posters didn’t load.</p><button type="button" className="qf-btn" onClick={()=>{setFailed(false);setAttempt(a=>a+1);}}><RotateCcw size={18} aria-hidden="true"/>Try again</button></div>
    :<div className="qf-bones" aria-hidden="true"><i/><i/><i/><b/><b/><b/><b/></div>)}

   {phase==='play'&&run&&round&&<div className="qf-play" key={run.pos}>
    {target>0&&run.pos===0&&<p className="qf-dare"><Trophy size={17} aria-hidden="true"/>A friend scored {num(target)} on these five. Beat it.</p>}
    <ol className="qf-clues">{round.clues.map((c,i)=><li key={i} data-state={i<run.clue?'old':i===run.clue?'now':'shut'}>
     {i<=run.clue?<><span className="gz-pts">{pointsForClue(i)}</span><p>{c}</p></>
      :i===run.clue+1?<button type="button" onClick={more}><span className="gz-pts">{pointsForClue(i)}</span><span>Show clue {i+1}</span><ArrowRight size={18} aria-hidden="true"/></button>
      :<><span className="gz-pts"><LockKeyhole size={17} aria-hidden="true"/></span><p>Clue {i+1}</p></>}
    </li>)}</ol>
    <h3 className="qf-ask" tabIndex={-1} ref={ask}>What’s the title?</h3>
    <div className="qf-options">{round.options.map(o=><button type="button" key={o} disabled={run.out.includes(o)} data-long={movies[o].title.length>22} onClick={()=>pick(o)}>{movies[o].title}</button>)}</div>
   </div>}

   {phase==='reveal'&&run&&movie&&last&&<div className="qf-reveal">
    {last.clue>0&&<StreakBadge streak={qfStreak(run)}/>}
    <p className="qf-stamp" data-hit={last.clue>0}>{last.clue?`+${last.points}`:'Missed'}</p>
    <h3>{movie.title}</h3>
    <p className="qf-meta">{movie.year} · {movie.language}</p>
    <button type="button" className="qf-btn qf-btn-main" ref={next} onClick={onward}>{qfOver(run)?'See your score':`Round ${run.pos+2}`}<ArrowRight size={20} aria-hidden="true"/></button>
   </div>}

   {phase==='end'&&run&&<div className="qf-end">
    <h3 tabIndex={-1} ref={score} aria-label={`${total} of ${qfMaxPoints} points`}><CountUp value={total}/><small>/{num(qfMaxPoints)}</small></h3>
    <p className="qf-verdict">{target?total>target?`You beat them by ${num(total-target)}.`:total===target?'Dead even. Run it again.':`${num(target-total)} short of ${num(target)}.`:qfVerdict(total)}</p>
    <ul className="qf-reel">{run.log.map(x=><li key={x.id} data-clue={x.clue}><Art slug={posters?.get(x.id)} title={movies[x.id].title} className="qf-thumb"/><b>{x.points||'0'}</b><span className="sr-only">{movies[x.id].title}, {x.clue?`solved on clue ${x.clue}`:'missed'}</span></li>)}</ul>
    <p className="qf-best">{best.fresh&&total>0?'New best':`Your best: ${num(best.score)}`}</p>
    <button type="button" className="qf-btn qf-btn-main" onClick={onHost}><Users size={20} aria-hidden="true"/>Now play your friends</button>
    <div className="qf-pair"><button type="button" className="qf-btn" onClick={again}><RotateCcw size={18} aria-hidden="true"/>Five more</button><button type="button" className="qf-btn" onClick={()=>void share()}><Link2 size={18} aria-hidden="true"/>Challenge</button></div>
    <p className="qf-note" role="status">{note}</p>
    {fallback&&<textarea className="practice-share-text" readOnly rows={4} aria-label="Result text to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}
   </div>}
  </div>
 </section>;
}
