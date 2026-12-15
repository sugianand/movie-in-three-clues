'use client';
import {useCallback,useEffect,useMemo,useRef,useState,type PointerEvent} from 'react';
import {ArrowLeft,ArrowRight,Check,Flame,Link2,RotateCcw,Trophy,X} from 'lucide-react';
import {CountUp,usePrimeJuice} from '@/components/juice';
import {ShareCardButton} from '@/components/share-card-button';
import {buildCapDeck,callCard,capBonusEvery,capBonusMs,capCardData,capHits,capMissMs,capMultiplier,capRemaining,capShareText,capStartMs,capStorageKey,capTimeDelta,capToNext,parseCapBests,saveCapBest,startCap,swipeCall,type CapAnswer,type CapBests,type CapCard,type CapRun} from '@/lib/cap';
import {launchConfetti} from '@/lib/confetti';
import {movies,activeMovieIds} from '@/lib/game';
import {juice,vibrate} from '@/lib/juice';
import {playJuice} from '@/lib/juice-sound';
import {buildPosterIndex,posterMap,posterSourcesUrl,posterUrl,type PosterSources} from '@/lib/poster-peek';
import {poolIndices,practicePools,type PracticePool} from '@/lib/practice';
import {awardProgress} from '@/lib/progression-store';
import {newSeed,parseChallenge} from '@/lib/rewind';

const reduced=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const readBests=()=>{try{return parseCapBests(localStorage.getItem(capStorageKey));}catch{return {};}};
const writeBests=(bests:CapBests)=>{try{localStorage.setItem(capStorageKey,JSON.stringify({bests}));}catch{}};
// `?cap=pool.seed.score` has the same shape as a Rewind link.
const firstChallenge=()=>parseChallenge(new URLSearchParams(window.location.search).get('cap'));
const poolLabel=(p:PracticePool)=>practicePools.find(o=>o.value===p)?.label??'';
const secs=(ms:number)=>Math.ceil(ms/1000);
/** Ignore a second tap that lands before the next card can be seen. */
const callGapMs=260;

export function Art({slug,title,className}:{slug:string|undefined;title:string;className:string}){
 const [failed,setFailed]=useState(false);
 return slug&&!failed
  // eslint-disable-next-line @next/next/no-img-element
  ?<img className={className} src={posterUrl(slug)} alt="" draggable={false} width={400} height={600} onError={()=>setFailed(true)}/>
  :<span className={`${className} cap-noart`} aria-hidden="true">{title}</span>;
}
/** The card reads like a meme: the clue is the caption, the poster is the picture. */
function CardFace({card,slug}:{card:CapCard;slug:string|undefined}){
 return <><p className="cap-caption">{card.clue}</p><div className="cap-pic"><Art slug={slug} title={movies[card.id].title} className="cap-art"/><h2 className="cap-title">{movies[card.id].title}</h2></div></>;
}
const verdictFor=(a:CapAnswer)=>a.card.real?'No cap. That clue is real.':`Cap. That clue is from ${movies[a.card.from].title}.`;

export function CapGame({onBack}:{onBack:()=>void}){
 const [posters,setPosters]=useState<Map<number,string>|null>(null),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 const [bests,setBests]=useState<CapBests>(readBests),[pool,setPool]=useState<PracticePool>('mixed'),[challenge,setChallenge]=useState(firstChallenge);
 const [phase,setPhase]=useState<'setup'|'count'|'run'|'end'>('setup'),[run,setRun]=useState<CapRun|null>(null),[count,setCount]=useState(3),[left,setLeft]=useState(capStartMs);
 const [isBest,setIsBest]=useState(false),[announce,setAnnounce]=useState(''),[note,setNote]=useState(''),[fallback,setFallback]=useState('');
 const heading=useRef<HTMLHeadingElement>(null),top=useRef<HTMLDivElement>(null),deckBox=useRef<HTMLDivElement>(null);
 const startedAt=useRef(0),lastCall=useRef(0),runRef=useRef<CapRun|null>(null),drag=useRef<{id:number;x:number;y:number;at:number}|null>(null);
 usePrimeJuice();

 useEffect(()=>{
  let live=true;
  fetch(posterSourcesUrl).then(r=>{if(!r.ok)throw new Error('poster list');return r.json();}).then(d=>{if(live)setPosters(posterMap(buildPosterIndex(d as PosterSources),movies,activeMovieIds));}).catch(()=>{if(live)setFailed(true);});
  return()=>{live=false;};
 },[attempt]);
 const screen=phase==='count'?'run':phase;
 useEffect(()=>{window.scrollTo({top:0});if(screen!=='run')heading.current?.focus({preventScroll:true});},[screen]);
 const only=useMemo(()=>posters?(i:number)=>posters.has(i):undefined,[posters]);
 const target=challenge&&run?.seed===challenge.seed&&run.pool===challenge.pool?challenge.target:0;

 const say=(c:CapCard|undefined)=>c?`${movies[c.id].title}. Clue: ${c.clue}`:'';
 function begin(p:PracticePool,seed:string){
  const next=startCap(p,seed,buildCapDeck(poolIndices(p,'all',only),movies,seed));
  runRef.current=next;setRun(next);setLeft(capStartMs);setCount(3);setIsBest(false);setNote('');setFallback('');setPhase('count');
  setAnnounce('Get ready. Left arrow for cap, right arrow for no cap.');
 }
 function fresh(){setChallenge(null);window.history.replaceState(null,'','?cap=1');begin(run?.pool??pool,newSeed());}
 function toSetup(){setPhase('setup');setRun(null);setChallenge(null);window.history.replaceState(null,'','?cap=1');}

 // 3, 2, 1: time to find the buttons and for the first posters to load.
 useEffect(()=>{
  if(phase!=='count')return;
  const t=setTimeout(()=>{
   if(count>1){setCount(count-1);playJuice('tick');return;}
   startedAt.current=Date.now();lastCall.current=0;playJuice('round');setPhase('run');setAnnounce(say(runRef.current?.deck[0]));
  },700);
  return()=>clearTimeout(t);
 },[phase,count]);

 const finish=useCallback(()=>{
  const done=runRef.current;if(!done)return;
  const {bests:nextBests,isBest:best}=saveCapBest(readBests(),done.pool,done.points),hits=capHits(done);
  writeBests(nextBests);setBests(nextBests);setIsBest(best);setPhase('end');
  const beat=target>0&&done.points>target;
  if(best||beat)juice('best');else playJuice('finish');
  if(done.answers.length)awardProgress({kind:'cap',id:`cap:${startedAt.current}`,at:Date.now(),hits,bestStreak:done.bestStreak});
  setAnnounce(`Time’s up. ${done.points} points, ${hits} of ${done.answers.length} calls right.${best?' New best!':''}${target?beat?' You beat the challenge!':` The score to beat was ${target}.`:''}`);
 },[target]);
 useEffect(()=>{
  if(phase!=='run')return;
  const tick=()=>{const r=runRef.current;if(!r)return;const ms=capRemaining(r,startedAt.current,Date.now());setLeft(ms);if(ms<=0||r.pos>=r.deck.length)finish();};
  tick();const id=setInterval(tick,100);document.addEventListener('visibilitychange',tick);
  return()=>{clearInterval(id);document.removeEventListener('visibilitychange',tick);};
 },[phase,finish]);
 useEffect(()=>{if(run&&posters)for(const c of run.deck.slice(run.pos+2,run.pos+6)){const slug=posters.get(c.id);if(slug)new Image().src=posterUrl(slug);}},[run,posters]);

 /** The called card is thrown off the table as a copy, so the next one is live straight away. */
 function toss(saidReal:boolean,hit:boolean){
  const el=top.current;if(!el||reduced()||!el.animate)return;
  const r=el.getBoundingClientRect(),from=el.style.transform||'none',ghost=el.cloneNode(true) as HTMLElement,side=saidReal?1:-1;
  ghost.classList.add('cap-ghost');ghost.dataset.lean=saidReal?'real':'cap';ghost.dataset.hit=String(hit);ghost.style.setProperty('--lean','1');ghost.setAttribute('aria-hidden','true');
  // offsetWidth ignores the drag rotation that getBoundingClientRect includes.
  Object.assign(ghost.style,{width:`${el.offsetWidth}px`,height:`${el.offsetHeight}px`,left:`${r.left+r.width/2-el.offsetWidth/2}px`,top:`${r.top+r.height/2-el.offsetHeight/2}px`,transform:'none'});
  const tilt=/rotate\(([-\d.]+)deg\)/.exec(from)?.[1]??'0';
  // A clipped full-screen layer, so a card leaving the right edge never widens the page on phones.
  const layer=document.createElement('div');layer.className='cap-air';layer.setAttribute('aria-hidden','true');layer.appendChild(ghost);document.body.appendChild(layer);
  const fly=ghost.animate([{transform:`rotate(${tilt}deg)`},{transform:`translate(${side*36}px,-8px) rotate(${side*7}deg)`,offset:.32},{transform:`translate(${side*(window.innerWidth*.6+el.offsetWidth)}px,40px) rotate(${side*32}deg)`}],{duration:520,easing:'cubic-bezier(.4,0,.7,1)'});
  fly.onfinish=fly.oncancel=()=>layer.remove();
 }
 function call(saidReal:boolean){
  const before=runRef.current,now=Date.now();
  if(phase!=='run'||!before||now-lastCall.current<callGapMs||capRemaining(before,startedAt.current,now)<=0)return;
  lastCall.current=now;
  const next=callCard(before,saidReal);if(next===before)return;
  const a=next.answers[next.answers.length-1],up=capMultiplier(next.streak)>capMultiplier(before.streak);
  toss(saidReal,a.hit);
  runRef.current=next;setRun(next);setLeft(capRemaining(next,startedAt.current,now));
  if(a.hit){
   vibrate(up?'streak':'correct');playJuice(up?'streak':'correct');
   // Only the top multiplier gets confetti: it would cover the next clue every few cards otherwise.
   if(up&&capMultiplier(next.streak)===4)launchConfetti({big:false});
  }else juice('wrong',{target:deckBox.current});
  setAnnounce(`${a.hit?'Right.':'Wrong.'} ${verdictFor(a)} ${say(next.deck[next.pos])}`);
 }
 const callRef=useRef(call);
 useEffect(()=>{callRef.current=call;});
 useEffect(()=>{
  if(phase!=='run')return;
  const key=(e:KeyboardEvent)=>{
   if(e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')||document.querySelector('[role=dialog]'))return;
   e.preventDefault();callRef.current(e.key==='ArrowRight');
  };
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[phase]);

 /* ---------- Swipe ---------- */
 function lean(el:HTMLElement,dx:number,dy:number){
  el.style.transform=dx||dy?`translate(${dx}px,${dy*.35}px) rotate(${Math.max(-16,Math.min(16,dx/14))}deg)`:'';
  el.style.setProperty('--lean',String(Math.min(1,Math.abs(dx)/90)));el.dataset.lean=dx>8?'real':dx<-8?'cap':'';
 }
 function down(e:PointerEvent<HTMLDivElement>){
  if(phase!=='run'||e.button!==0||drag.current)return;
  try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}
  drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,at:performance.now()};e.currentTarget.dataset.held='true';
 }
 function move(e:PointerEvent<HTMLDivElement>){const d=drag.current;if(d?.id===e.pointerId)lean(e.currentTarget,e.clientX-d.x,e.clientY-d.y);}
 function up(e:PointerEvent<HTMLDivElement>,cancelled=false){
  const d=drag.current,el=e.currentTarget;if(d?.id!==e.pointerId)return;
  drag.current=null;el.dataset.held='false';
  const said=cancelled?null:swipeCall(e.clientX-d.x,e.clientY-d.y,performance.now()-d.at,window.innerWidth);
  if(said!==null)call(said);
  lean(el,0,0);
 }

 async function send(text:string){
  setFallback('');
  try{if(typeof navigator.share==='function'){await navigator.share({text});setNote('Shared.');return;}}
  catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);setNote('Copied. Paste it anywhere.');}
  catch{setFallback(text);setNote('Copy the text below.');}
 }

 const card=run?.deck[run.pos],under=run?.deck[run.pos+1],last=run?.answers[run.answers.length-1],mult=capMultiplier(run?.streak??0),toNext=capToNext(run?.streak??0);
 const delta=last&&run?capTimeDelta(last.hit,run.streak):0,hits=run?capHits(run):0,live=phase==='run';
 return <section className="practice-area cap-area" aria-labelledby="cap-title" data-heat={phase==='run'?mult:1}>
  <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announce}</p>
  <div className="practice-nav"><button type="button" className="text-button" onClick={onBack}>Back to game intro</button>{run&&<span className="practice-badge">CAP OR NO CAP · {poolLabel(run.pool).toUpperCase()}</span>}</div>

  {phase==='setup'&&<div className="practice-panel cap-setup">
   <div className="cap-intro">
    <div className="cap-intro-copy">
     <h1 id="cap-title" tabIndex={-1} ref={heading}>Cap or <em>no cap?</em></h1>
     <p className="practice-lede">You get a poster and a clue. Is it really that title’s clue, or did we swap in someone else’s? You have {secs(capStartMs)} seconds.</p>
     <ul className="cap-rules">
      <li><span className="cap-key" data-side="cap"><ArrowLeft size={18} aria-hidden="true"/>Cap</span>It’s a lie. The clue belongs to another title.</li>
      <li><span className="cap-key" data-side="real">No cap<ArrowRight size={18} aria-hidden="true"/></span>It’s the truth. Clue and poster match.</li>
      <li><span className="cap-key" data-side="heat"><Flame size={18} aria-hidden="true"/>Streak</span>Climb to ×4 points. {capBonusEvery} in a row adds {secs(capBonusMs)} seconds, a miss costs {secs(capMissMs)}.</li>
     </ul>
    </div>
    <div className="cap-fan" aria-hidden="true"><i/><i/><div className="cap-card cap-sample"><p className="cap-caption">A forgetful companion helps search for a missing child.</p><div className="cap-pic"><Art slug="gladiator" title="Gladiator" className="cap-art"/></div><span className="cap-stamp" data-side="cap">CAP</span></div></div>
   </div>
   {failed&&<p className="cap-error" role="alert">The posters didn’t load. <button type="button" className="text-button" onClick={()=>{setFailed(false);setAttempt(a=>a+1);}}>Try again</button></p>}
   {challenge?<div className="cap-dare"><strong>Beat {challenge.target.toLocaleString('en-US')} points</strong><p>A friend sent you this deck. Same cards, same order. {poolLabel(challenge.pool)}.</p><div className="practice-actions"><button type="button" className="practice-primary" disabled={!posters} onClick={()=>begin(challenge.pool,challenge.seed)}>{posters?'Accept the challenge':'Loading posters…'}</button><button type="button" className="text-button" onClick={toSetup}>Play my own deck</button></div></div>:<>
    <fieldset className="practice-field"><legend>Pool</legend><div className="practice-choices">{practicePools.map(o=><button type="button" key={o.value} aria-pressed={o.value===pool} onClick={()=>setPool(o.value)}>{o.label}</button>)}</div></fieldset>
    <div className="cap-go"><button type="button" className="practice-primary" disabled={!posters} onClick={()=>begin(pool,newSeed())}>{posters?'Start swiping':'Loading posters…'}</button>{bests[pool]?<span>Your best: <b>{bests[pool]?.toLocaleString('en-US')}</b></span>:null}</div>
   </>}
  </div>}

  {(phase==='count'||phase==='run')&&run&&<div className="cap-table">
   <h1 id="cap-title" className="sr-only">Cap or No Cap</h1>
   <div className="cap-hud">
    <div className="cap-score"><b>{run.points.toLocaleString('en-US')}</b><span>{target?`Beat ${target.toLocaleString('en-US')}`:'Points'}</span></div>
    <div className="cap-clock" role="timer" aria-label={`${secs(left)} seconds left`} data-urgent={live&&left<=10_000}><b aria-hidden="true">{secs(left)}</b>{delta!==0&&<em key={run.pos} data-up={delta>0} aria-hidden="true">{delta>0?'+':'−'}{Math.abs(delta)/1000}s</em>}</div>
    <div className="cap-mult" data-heat={mult}><b key={mult}><Flame size={20} aria-hidden="true"/>×{mult}</b><span>{toNext?`${toNext} to ×${mult+1}`:`${run.streak} in a row`}</span></div>
    <div className="cap-bar" aria-hidden="true"><i style={{transform:`scaleX(${Math.min(1,left/capStartMs)})`}}/></div>
   </div>
   <div className="cap-stage">
    <div ref={deckBox} className="cap-deck">
     {under&&<div className="cap-card cap-under" aria-hidden="true" key={`u${run.pos}`}><CardFace card={under} slug={posters?.get(under.id)}/></div>}
     {card&&<div ref={top} key={run.pos} className="cap-card cap-top" data-ready={live} onPointerDown={down} onPointerMove={move} onPointerUp={e=>up(e)} onPointerCancel={e=>up(e,true)} onDragStart={e=>e.preventDefault()}>
      <CardFace card={card} slug={posters?.get(card.id)}/>
      <span className="cap-stamp" data-side="cap" aria-hidden="true">CAP</span><span className="cap-stamp" data-side="real" aria-hidden="true">NO CAP</span>
     </div>}
     {phase==='count'&&<div className="cap-count" aria-hidden="true"><b key={count}>{count}</b></div>}
    </div>
    <button type="button" className="cap-call" data-side="cap" disabled={!live} onClick={()=>call(false)}><ArrowLeft size={24} aria-hidden="true"/><span><b>Cap</b><small>It’s a lie</small></span></button>
    <button type="button" className="cap-call" data-side="real" disabled={!live} onClick={()=>call(true)}><span><b>No cap</b><small>It’s legit</small></span><ArrowRight size={24} aria-hidden="true"/></button>
   </div>
   <div className="cap-receipt" aria-hidden="true">{last?<div key={run.pos} data-hit={last.hit}>{last.hit?<Check size={20}/>:<X size={20}/>}<p>{last.card.real?<>No cap, that one’s <b>real</b></>:<>Cap! That’s from <b>{movies[last.card.from].title}</b></>}</p>{last.hit&&<strong>+{last.gain}</strong>}</div>:<p className="cap-hint">Swipe the card, tap a button, or use the arrow keys</p>}</div>
  </div>}

  {phase==='end'&&run&&<div className="practice-panel practice-end-panel">
   <h1 id="cap-title" tabIndex={-1} ref={heading} aria-label={`${run.points} points.`}><CountUp value={run.points}/> <em>points.</em></h1>
   {isBest&&<p className="practice-newbest"><Trophy size={18} aria-hidden="true"/>New best!</p>}
   {target>0&&<p className="cap-versus" data-won={run.points>target}>{run.points>target?`Challenge beaten by ${(run.points-target).toLocaleString('en-US')} points.`:run.points===target?'Dead heat. Exactly the same score.':`${(target-run.points).toLocaleString('en-US')} points short of ${target.toLocaleString('en-US')}.`}</p>}
   <div className="practice-stats"><div><b>{hits}/{run.answers.length}</b><span>Right calls</span></div><div><b>{run.bestStreak}</b><span>Best streak</span></div><div><b>{(bests[run.pool]??0).toLocaleString('en-US')}</b><span>Personal best</span></div></div>
   <div className="practice-actions">
    <button type="button" className="practice-primary" onClick={fresh}><RotateCcw size={18} aria-hidden="true"/>Run it back</button>
    <button type="button" className="practice-share" disabled={!run.answers.length} onClick={()=>void send(capShareText(run))}><Link2 size={18} aria-hidden="true"/>Challenge a friend</button>
    <button type="button" className="text-button" onClick={toSetup}>Change pool</button>
   </div>
   <p className="practice-share-note" role="status">{note||'Your link deals the same cards in the same order, with your score to beat.'}</p>
   {fallback&&<textarea className="practice-share-text" readOnly rows={4} aria-label="Result text to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}
   {run.answers.length>0&&<><h2 className="cap-sub">The receipts</h2>
    <ol className="cap-receipts">{run.answers.map((a,i)=><li key={i} data-hit={a.hit}>
     <Art slug={posters?.get(a.card.id)} title={movies[a.card.id].title} className="cap-thumb"/>
     <div><b>{movies[a.card.id].title}</b><p>“{a.card.clue}”</p><p className="cap-truth" data-real={a.card.real}>{a.card.real?'No cap, it’s real':<>Cap, it’s from <strong>{movies[a.card.from].title}</strong></>}</p></div>
     <span className="cap-mark">{a.hit?<><Check size={18} aria-hidden="true"/>+{a.gain}</>:<><X size={18} aria-hidden="true"/>Fooled</>}</span></li>)}</ol>
    <ShareCardButton data={capCardData(run,isBest)}/></>}
  </div>}
 </section>;
}

/** Landing tile for the mode. The stamped card is decoration; the link text carries the meaning. */
export function CapHomeLink({onOpen}:{onOpen:()=>void}){
 return <a href="?cap=1" className="rw-tile cap-tile" onClick={e=>{if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();onOpen();}}>
  <span className="cap-tile-art" aria-hidden="true"><i style={{backgroundImage:`url(${posterUrl('shrek')})`}}/><i style={{backgroundImage:`url(${posterUrl('gladiator')})`}}/><u>CAP</u></span>
  <span className="rw-tile-copy"><small>60 seconds</small><strong>Cap or No Cap</strong><span>Real clue or a lie? Swipe to call it.</span></span>
 </a>;
}
