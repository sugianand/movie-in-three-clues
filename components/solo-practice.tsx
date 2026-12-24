'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ChevronDown,Dices,Flame,Heart,Lock,RotateCcw,Share2,SlidersHorizontal,Trophy,Zap} from 'lucide-react';
import {AlertDialog,AlertDialogContent,AlertDialogHeader,AlertDialogTitle,AlertDialogDescription,AlertDialogFooter,AlertDialogCancel} from '@/components/ui/alert-dialog';
import {nearMiss,nearMissText,verdicts,solveTime,highlights,type NearMiss,parseSetup,setupSummary,soloDefaults,soloSetupKey} from '@/lib/solo';
import {MovieTitleInput} from '@/components/movie-title-input';
import {CountUp,StreakBadge,Tick,usePrimeJuice} from '@/components/juice';
import {juice} from '@/lib/juice';
import {playJuice} from '@/lib/juice-sound';
import {ShareCardButton} from '@/components/share-card-button';
import {practiceCardData} from '@/lib/share-card';
import {survivalRules,survivalLives,survivalOver,survivalResolve,survivalRemainingMs,survivalTimeMs,survivalLevelUp,survivalTitles,survivalMaxLives,hearts} from '@/lib/survival';
import {movies,activeMovieIds} from '@/lib/game';
import {PosterPeek} from '@/components/poster-peek';
import {buildPosterIndex,posterMap,posterUrl,peekBonus,peekMinTitles,posterSourcesUrl,type PosterIndex,type PosterSources} from '@/lib/poster-peek';
import {awardProgress} from '@/lib/progression-store';
import {SubmitScorePrompt} from '@/components/leaderboard';
import {practicePools,practiceEras,practiceLengths,poolCount,buildDeck,runLength,resolveGuess,guessMatches,pointsForClue,summarize,currentStreak,updateBest,readBests,writeBests,bestFor,blitzDurationMs,blitzRemainingMs,blitzUrgent,formatClock,blitzFlashFor,buildShareText,type PracticeMode,type PracticePool,type PracticeEra,type PracticeLength,type PracticeRound,type PracticeBests} from '@/lib/practice';

const clock=()=>Date.now();
const coachSteps=['Read one clue','Name the title','Fewer clues, more points'];
const modeCards=[{value:'classic',icon:'🎬',name:'Classic',tag:'Chill',blurb:'No timer. 5, 10 or endless rounds. Warm up at your own pace.'},{value:'blitz',icon:'⚡',name:'Blitz',tag:'90 seconds',blurb:'One clock for the whole run. Solve as many as you can before it hits zero.'},{value:'survival',icon:'❤️',name:'Survival',tag:'3 lives',blurb:'Endless titles. Every miss costs a heart, and it gets harder every 5 titles.'}] as const;
const poolLabel=(pool:PracticePool)=>practicePools.find(p=>p.value===pool)?.label??'';
export function SoloPractice({onBack}:{onBack:()=>void}){
 const [phase,setPhase]=useState<'setup'|'run'|'end'>('setup');
 const [pool,setPool]=useState<PracticePool>('mixed'),[era,setEra]=useState<PracticeEra>('all'),[length,setLength]=useState<PracticeLength>(5);
 const [deck,setDeck]=useState<number[]>([]),[idx,setIdx]=useState(0),[stage,setStage]=useState(0),[guess,setGuess]=useState('');
 const [wrong,setWrong]=useState<string[]>([]),[over,setOver]=useState<PracticeRound|null>(null),[results,setResults]=useState<PracticeRound[]>([]);
 const [mode,setMode]=useState<PracticeMode>('classic'),[titleLeft,setTitleLeft]=useState(0),[levelUp,setLevelUp]=useState(false),[remaining,setRemaining]=useState(blitzDurationMs),[shareNote,setShareNote]=useState(''),[shareFallback,setShareFallback]=useState('');
 const titleStart=useRef(0),timeUpRef=useRef<()=>void>(()=>{}),startedAt=useRef(0),resultsRef=useRef<PracticeRound[]>([]),phaseRef=useRef<'setup'|'run'|'end'>('setup'),flashTimer=useRef<ReturnType<typeof setTimeout>>(undefined),urgentSaid=useRef(false),settledAt=useRef(0),hud=useRef<HTMLDivElement>(null),revealCard=useRef<HTMLDivElement>(null),clueList=useRef<HTMLDivElement>(null);
 const [peek,setPeek]=useState(false),[runPeek,setRunPeek]=useState(false),[posterIndex,setPosterIndex]=useState<PosterIndex|null>(null),[peekFailed,setPeekFailed]=useState(false);
 const blitz=mode==='blitz',survival=mode==='survival',progressMode:PracticeMode=blitz?'blitz':survival?'survival':'classic';
 usePrimeJuice();
 const [miss,setMiss]=useState<{title:string;near:NearMiss|null}|null>(null),titleShownAt=useRef(0);
 const [custom,setCustom]=useState(false),[firstRun,setFirstRun]=useState(false),[leaving,setLeaving]=useState(false),backButton=useRef<HTMLButtonElement>(null);
 const [bests,setBests]=useState<PracticeBests>({}),[newBest,setNewBest]=useState(false),[announce,setAnnounce]=useState('');
 const heading=useRef<HTMLHeadingElement>(null),field=useRef<HTMLInputElement>(null),nextButton=useRef<HTMLButtonElement>(null),endHeading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{try{
  setBests(readBests(localStorage));
  const raw=localStorage.getItem(soloSetupKey);setFirstRun(!raw);
  const s=raw?parseSetup(raw):soloDefaults;setMode(s.mode);setPool(s.pool);setEra(s.era);setLength(s.length);setPeek(s.peek);
 }catch{}},[]);
 useEffect(()=>{
  // Every run uses the posters for the answer card; only Poster Peek needs them before it can start.
  if((!peek&&phase!=='run')||posterIndex)return;
  let live=true;
  fetch(posterSourcesUrl).then(r=>{if(!r.ok)throw new Error('poster list');return r.json();}).then(d=>{if(live){setPosterIndex(buildPosterIndex(d as PosterSources));}}).catch(()=>{if(live){setPeekFailed(true);setPeek(false);}});
  return()=>{live=false;};
 },[peek,posterIndex,phase]);
 const posters=useMemo(()=>posterIndex?posterMap(posterIndex,movies,activeMovieIds):null,[posterIndex]);
 const peekReady=peek&&!!posters,only=peekReady&&posters?(i:number)=>posters.has(i):undefined;
 const effLength:PracticeLength=blitz||survival?0:length;
 const rules=survival?survivalRules(idx):null,clueCount=rules?.clueCount??3;
 const total=phase==='setup'?0:runLength(deck,effLength),movie=phase==='run'?movies[deck[idx]]:null;
 useEffect(()=>{
  const o={preventScroll:true};
  if(phase==='setup')heading.current?.focus(o);
  else if(phase==='end')endHeading.current?.focus(o);
  // On phones a box that still has the keyboard up keeps it, so the next title starts with no extra tap.
  else if(over){if(!(document.activeElement===field.current&&window.matchMedia('(pointer:coarse)').matches))nextButton.current?.focus(o);}
  else field.current?.focus(o);
 },[phase,idx,over]);
 useEffect(()=>{if(phase!=='run')window.scrollTo({top:0});else hud.current?.scrollIntoView({block:'start'});},[phase,idx]);
 useEffect(()=>{if(over)revealCard.current?.scrollIntoView({block:'nearest'});},[over]);
 // A new clue can land under the guess dock or the phone keyboard.
 useEffect(()=>{if(stage>0&&!over)clueList.current?.querySelector('.clue.active')?.scrollIntoView({block:'nearest'});},[stage,over]);
 const count=poolCount(pool,era,only),rounds=effLength===0?count:Math.min(effLength,count);
 // Only a run with something in it is worth asking about; a title nobody has touched is not.
 const partWay=phase==='run'&&(results.length>0||stage>0||!!guess.trim());
 /** `as` starts another mode straight from the results, with the same pool and era. */
 function start(as:PracticeMode=mode){
  const blitz=as==='blitz',survival=as==='survival',effLength:PracticeLength=blitz||survival?0:length;
  clearTimeout(flashTimer.current);setMode(as);
  const next=buildDeck(pool,era,effLength,Math.random,only);
  if(!next.length)return;
  setRunPeek(peekReady);setFirstRun(false);
  try{localStorage.setItem(soloSetupKey,JSON.stringify({mode:as,pool,era,length,peek}));}catch{}
  setDeck(next);setIdx(0);setStage(0);setGuess('');setWrong([]);setOver(null);setResults([]);setNewBest(false);setShareNote('');setShareFallback('');
  resultsRef.current=[];phaseRef.current='run';urgentSaid.current=false;startedAt.current=Date.now();setRemaining(blitzDurationMs);
  setLevelUp(false);setMiss(null);titleShownAt.current=clock();setAnnounce(`${peekReady?'Poster Peek is on. The poster sharpens with every clue. ':''}${blitz?'Blitz started, 90 seconds. ':survival?'Survival started. 3 lives. ':''}Round 1 of ${effLength===0?'endless':next.length}. Clue 1: ${movies[next[0]].clues[0]}`);setPhase('run');
 }
 function settle(base:number,solvedOn:number,lead:string){
  if(!movie)return;
  const bonus=runPeek&&base>0?peekBonus(solvedOn):0,points=base+bonus;
  const round:PracticeRound={title:movie.title,year:movie.year,language:movie.language,points,solvedOn,ms:clock()-titleShownAt.current,...(runPeek?{bonus}:{})};
  setOver(round);settledAt.current=clock();resultsRef.current=[...resultsRef.current,round];setResults(resultsRef.current);setGuess('');
  if(points>0)juice('correct',{points,streak:currentStreak(resultsRef.current)});else if(lead.startsWith('Not quite')||survival)juice('wrong');
  awardProgress({kind:'round',id:`p${startedAt.current}:${resultsRef.current.length}`,at:clock(),mode:progressMode,solvedOn:points>0?solvedOn:0,streak:currentStreak(resultsRef.current),tv:movie.region==='tv',index:idx});
  const left=survival?survivalLives(resultsRef.current):0;
  setAnnounce(`${lead} The answer is ${movie.title}, ${movie.year}, ${movie.language}.${survival&&points<=0?(left>0?` You lost a life. ${left} ${left===1?'life':'lives'} left.`:' No lives left. Game over.'):''}`);
  if(blitz){clearTimeout(flashTimer.current);flashTimer.current=setTimeout(()=>advance(),blitzFlashFor(round));}
 }
 function submit(){
  if(!movie||over||!guess.trim())return;
  if(blitz&&blitzRemainingMs(startedAt.current,clock())<=0){finish(resultsRef.current);return;}
  const ok=guessMatches(guess,movie),out=survival?survivalResolve(stage,ok,clueCount):resolveGuess(stage,ok);
  const near=ok?null:nearMiss(guess,movie,movies.map(m=>m.title));
  setMiss(ok?null:{title:guess.trim(),near});
  if(out.done){settle(out.points,ok?stage+1:0,ok?`Correct! ${out.points+(runPeek?peekBonus(stage+1):0)} points${runPeek?`, including a ${peekBonus(stage+1)} point Poster Peek bonus`:''}.`:`Not quite. No points this round.${near?` ${nearMissText[near]}`:''}`);return;}
  setWrong(w=>{const n=[...w];n[stage]=guess.trim();return n;});setGuess('');setStage(out.nextClue);juice('wrong');
  setAnnounce(`Not quite. ${near?`${nearMissText[near]} `:''}Clue ${out.nextClue+1} of ${clueCount}, worth ${pointsForClue(out.nextClue)} points: ${movie.clues[out.nextClue]}`);
 }
 function reveal(){
  if(!movie||over)return;
  if(blitz&&blitzRemainingMs(startedAt.current,clock())<=0){finish(resultsRef.current);return;}
  setMiss(null);
  if(stage>=clueCount-1){settle(0,0,'Revealed.');return;}
  setWrong(w=>{const n=[...w];n[stage]='';return n;});setStage(stage+1);playJuice('clue');
  setAnnounce(`Clue ${stage+2} of ${clueCount}, worth ${pointsForClue(stage+1)} points: ${movie.clues[stage+1]}`);
 }
 function finish(list:PracticeRound[]){
  if(phaseRef.current==='end')return;
  phaseRef.current='end';clearTimeout(flashTimer.current);
  const summary=summarize(list),update=updateBest(readBests(typeof localStorage==='undefined'?undefined:localStorage),pool,summary,mode,runPeek);
  writeBests(typeof localStorage==='undefined'?undefined:localStorage,update.bests);
  setBests(update.bests);setNewBest(update.isNew);setPhase('end');if(update.isNew&&summary.total>0)juice('best');
  awardProgress({kind:'run',id:`r${startedAt.current}`,at:clock(),mode:progressMode,rounds:summary.rounds,solved:summary.solved,total:summary.total,bestStreak:summary.bestStreak});
  setAnnounce(`${blitz?"Time's up. ":survival?'Game over. ':''}Run complete. ${summary.total} points, ${summary.solved} of ${summary.rounds} solved.${update.isNew?' New best!':''}`);
 }
 const advanceRef=useRef<()=>void>(()=>{});
 function advance(){advanceRef.current();}
 function next(){
  if(!over)return;
  if(idx+1>=total||(survival&&survivalOver(resultsRef.current))){finish(resultsRef.current);return;}
  const n=idx+1,up=survival&&survivalLevelUp(n);setIdx(n);setStage(0);if(!blitz)setGuess('');setWrong([]);setOver(null);setLevelUp(up);setMiss(null);titleShownAt.current=clock();
  setAnnounce(`${up?`Level up. ${survivalRules(n).seconds} seconds a title${survivalRules(n).clueCount===2?', and only two clues':''}. `:''}Round ${n+1} of ${effLength===0?'endless':total}. Clue 1: ${movies[deck[n]].clues[0]}`);
 }
 useEffect(()=>{advanceRef.current=()=>{if(phaseRef.current==='run'&&blitzRemainingMs(startedAt.current,Date.now())>0)next();else finish(resultsRef.current);};});
 useEffect(()=>{
  if(phase!=='run'||!blitz)return;
  const tick=()=>{
   const rem=blitzRemainingMs(startedAt.current,Date.now());setRemaining(rem);
   if(blitzUrgent(rem)&&!urgentSaid.current){urgentSaid.current=true;setAnnounce('10 seconds left.');}
   if(rem<=0)finish(resultsRef.current);
  };
  tick();const id=setInterval(tick,200);document.addEventListener('visibilitychange',tick);
  return()=>{clearInterval(id);document.removeEventListener('visibilitychange',tick);};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[phase,blitz]);
 useEffect(()=>{timeUpRef.current=()=>{if(phaseRef.current==='run')settle(0,0,'Time is up.');};});
 useEffect(()=>{
  if(phase!=='run'||!survival||over)return;
  titleStart.current=Date.now();
  const tick=()=>{const rem=survivalRemainingMs(titleStart.current,Date.now(),idx);setTitleLeft(rem);if(rem<=0){clearInterval(id);timeUpRef.current();}};
  const id=setInterval(tick,200);tick();document.addEventListener('visibilitychange',tick);
  return()=>{clearInterval(id);document.removeEventListener('visibilitychange',tick);};
 },[phase,survival,idx,over]);
 useEffect(()=>()=>clearTimeout(flashTimer.current),[]);
 async function share(){
  const text=buildShareText(mode,pool,results,undefined,runPeek);setShareFallback('');
  try{
   if(typeof navigator!=='undefined'&&typeof navigator.share==='function'){await navigator.share({text});setShareNote('Shared.');return;}
  }catch(e){if((e as Error)?.name==='AbortError'){setShareNote('');return;}}
  try{await navigator.clipboard.writeText(text);setShareNote('Copied to clipboard.');}
  catch{setShareFallback(text);setShareNote('Copy the text below.');}
 }
 const modePicker=<fieldset className="practice-field mode-field"><legend>Mode</legend><div className="mode-cards">{modeCards.map(c=><button type="button" key={c.value} className="mode-card" data-mode={c.value} aria-pressed={mode===c.value} aria-label={c.name} aria-describedby={`mode-desc-${c.value}`} onClick={()=>setMode(c.value)}><span className="mode-icon" aria-hidden="true">{c.icon}</span><span className="mode-name" aria-hidden="true">{c.name}</span><span className="mode-tag" aria-hidden="true">{c.tag}</span><span className="mode-blurb" id={`mode-desc-${c.value}`}>{c.blurb}</span></button>)}</div></fieldset>;
 const choice=<T extends string|number,>(legend:string,options:readonly {value:T;label:string}[],value:T,set:(v:T)=>void)=>
  <fieldset className="practice-field"><legend>{legend}</legend><div className="practice-choices">{options.map(o=><button type="button" key={String(o.value)} aria-pressed={o.value===value} onClick={()=>set(o.value)}>{o.label}</button>)}</div></fieldset>;
 const high=highlights(results),other:PracticeMode=mode==='blitz'?'survival':'blitz';
 const summary=summarize(results),streak=currentStreak(results),best=bestFor(bests,pool,mode,phase==='setup'?peekReady:runPeek),urgent=blitz&&blitzUrgent(remaining),lives=survivalLives(results),titleUrgent=survival&&!over&&titleLeft<=5000;
 return <section className="practice-area" aria-labelledby="practice-title">
  <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announce}</p>
  <div className="practice-nav"><button type="button" ref={backButton} className="text-button" onClick={()=>{if(partWay)setLeaving(true);else onBack();}}>Back to game intro</button>{phase!=='setup'&&<span className="practice-badge">{runPeek?'🖼️ PEEK · ':''}{blitz?'BLITZ · ':survival?'SURVIVAL · ':''}{poolLabel(pool).toUpperCase()}</span>}{phase==='run'&&(blitz||survival||length===0)&&<button type="button" className="text-button practice-end" onClick={()=>finish(resultsRef.current)}>End run</button>}</div>
  {phase==='setup'&&<div className="practice-panel">
   <span className="practice-eyebrow">{blitz?'BEAT THE CLOCK. JUST YOU.':survival?'HOW LONG CAN YOU LAST?':'NO TIMER. NO ROOM. JUST YOU.'}</span>
   <h1 id="practice-title" tabIndex={-1} ref={heading}>SOLO <em>PRACTICE.</em></h1>
   {firstRun?<ol className="solo-coach" aria-label="How to play">{coachSteps.map((step,i)=><li key={step}><b aria-hidden="true">{i+1}</b>{step}</li>)}</ol>:<p className="practice-lede">Three clues per title, revealed when you ask. Fewer clues, more points.</p>}
   {modePicker}
   <p className="practice-lede solo-rule">{blitz?'One 90 second clock, even if you switch tabs. A wrong guess or skip reveals the next clue.':survival?`${survivalMaxLives} lives. A miss, skip or timeout costs one. The timer shrinks from ${survivalRules(0).seconds}s to ${survivalRules(99).seconds}s, and from title 16 there are only two clues.`:`No timer. ${length===0?'Endless titles, stop any time':`${rounds} ${rounds===1?'title':'titles'}`} · 300 / 200 / 100 points.`}{best?<b> Your best here: {best.score}</b>:null}</p>
   <button type="button" className="practice-start" disabled={count<1||(peek&&!peekReady)} onClick={()=>start()}>Start practice</button>
   <button type="button" className="solo-custom" aria-expanded={custom} aria-controls="solo-custom-panel" onClick={()=>setCustom(v=>!v)}><SlidersHorizontal size={18} aria-hidden="true"/><span><b>Customize</b><small>{setupSummary({mode,pool,era,length,peek})}</small></span><ChevronDown size={18} aria-hidden="true"/></button>
   {peek&&!peekReady&&<p className="peek-note" role="status">Loading posters…</p>}
   {peekFailed&&!peek&&<p className="peek-note" role="status">Couldn’t load the poster list. Poster Peek is off.</p>}
   {(custom||count<1)&&<div id="solo-custom-panel" className="solo-custom-panel">
    {choice('Pool',practicePools,pool,setPool)}
    {choice('Release era',practiceEras,era,setEra)}
    {!blitz&&!survival&&choice('Run length',practiceLengths,length,v=>setLength(v as PracticeLength))}
   <div className="peek-toggle" data-on={peek}><button type="button" role="switch" aria-checked={peek} id="peek-switch" aria-describedby="peek-desc" onClick={()=>{setPeekFailed(false);setPeek(v=>!v);}}><span className="peek-toggle-icon" aria-hidden="true">🖼️</span><span className="peek-toggle-text"><b>Poster Peek</b><span id="peek-desc">The poster sharpens with every clue. Bonus points for solving early (+{peekBonus(1)} on clue 1). Only titles with a poster are used.</span></span><span className="peek-switch" aria-hidden="true"><i/></span></button>{peekReady&&count<peekMinTitles&&<p className="peek-note" role="status">{count===0?'No titles with posters match these filters. Try another pool or era.':`Only ${count} ${count===1?'title has':'titles have'} a poster with these filters. You can still start with fewer.`}</p>}</div>
    <p className="practice-lede solo-rule" role="status"><Dices size={16} aria-hidden="true"/> {count} {pool==='tv'?'shows':'titles'} {peekReady?'with posters ':''}in this pool</p>
   </div>}
  </div>}
  {phase==='run'&&movie&&<div className="practice-panel solo-run">
   <h1 id="practice-title" className="sr-only">Solo practice</h1>
   <div ref={hud} className="practice-score" aria-label="Score">
    {blitz?<div className="practice-timer" data-urgent={urgent} role="timer" aria-label="Time left"><b>{formatClock(remaining)}</b><span>Timer keeps running</span></div>:<div><b>{effLength===0?`${idx+1}`:`${idx+1}/${total}`}</b><span>{survival?'Title':'Round'}</span></div>}
    {survival&&<div className="survival-lives" role="img" aria-label={`Lives: ${lives} of ${survivalMaxLives}`} data-lost={over&&over.points<=0}><b aria-hidden="true">{[...Array(survivalMaxLives)].map((_,i)=><span key={i} className="survival-heart" data-on={i<lives} data-just-lost={over!==null&&over.points<=0&&i===lives}>{i<lives?'❤️':'🖤'}</span>)}</b><span>Lives</span></div>}
    <div><b>{summary.total}</b><span>Points</span></div>
    <div><b><Flame size={22} aria-hidden="true"/>{streak}</b><span>Streak</span></div>
   </div>
   {survival&&!over&&rules&&<div className="survival-timer" data-urgent={titleUrgent} role="timer" aria-label="Time left for this title"><div className="survival-timer-bar"><i style={{width:`${Math.min(100,titleLeft/survivalTimeMs(idx)*100)}%`}}/></div><span>{Math.ceil(titleLeft/1000)}s · LEVEL {rules.tier+1}{rules.clueCount===2?' · 2 CLUES':''}</span></div>}
   {survival&&levelUp&&!over&&rules&&<p className="survival-levelup" aria-hidden="true">LEVEL UP · {rules.seconds}s a title{rules.clueCount===2?' · clue 3 removed':''}</p>}
   <StreakBadge streak={streak}/>
   <h2 className="practice-question">{movie.region==='tv'?'Which show is this?':'Which movie is this?'}</h2>
   {over&&(()=>{const slug=!runPeek?posters?.get(deck[idx]):undefined,record=!!best&&best.score>0&&summary.total>best.score&&summary.total-over.points<=best.score;return <div key={idx} ref={revealCard} className="practice-reveal solo-reveal" data-solved={over.points>0} data-clue={over.solvedOn} data-flash={blitz}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {slug&&<img className="solo-poster" src={posterUrl(slug)} alt="" onError={e=>{e.currentTarget.hidden=true;}}/>}
    <div className="solo-answer">
     <span className="solo-verdict">{verdicts[over.points?over.solvedOn:0]}</span>
     <span className="practice-eyebrow">{over.points?`SOLVED ON CLUE ${over.solvedOn}${over.ms!==undefined?` · ${solveTime(over.ms)}`:''}`:'THE ANSWER'}</span>
     <h2>{over.title}</h2>
     <p className="practice-meta">{over.year} · {over.language}</p>
     <div className="practice-gain">{over.points?`+${over.points}`:'+0'}<span>points</span></div>
     {runPeek&&!!over.bonus&&<p className="peek-bonus-line">🖼️ Includes +{over.bonus} Poster Peek bonus</p>}
     {!over.points&&miss&&<p className="solo-miss-line">You said {miss.title}.{miss.near?` ${nearMissText[miss.near]}`:''}</p>}
     {streak>1&&<p className="solo-streak-line">🔥 {streak} in a row</p>}
     {record&&<p className="solo-record">🏆 You just passed your best ({best.score})</p>}
     {survival&&over.points<=0&&<p className="survival-lost" role="status">{lives>0?`−1 ❤️ · ${lives} ${lives===1?'life':'lives'} left`:'No hearts left. Game over.'}</p>}
    </div>
   </div>;})()}
   {(()=>{const slug=runPeek?posters?.get(deck[idx]):undefined,cluesBlock=<div ref={clueList} className="clues practice-clues">{[0,1,2].map(i=>survival&&clueCount===2&&i===2&&!over?<div key={i} className="clue locked survival-removed"><span className="clue-num">03</span><div><span className="clue-points">REMOVED</span><p><Lock size={14} aria-hidden="true"/> No third clue at this level</p></div></div>:<div key={i} className={`clue ${over?'':i>stage?'locked':i===stage?'active':''}`}><span className="clue-num">0{i+1}</span><div><span className="clue-points">{pointsForClue(i)} POINTS</span><p>{over||i<=stage?movie.clues[i]:<><Lock size={14} aria-hidden="true"/> Still under wraps</>}</p>{i<stage&&!over&&<p className="practice-attempt">{wrong[i]?`Not quite: ${wrong[i]}`:'Skipped'}</p>}</div></div>)}</div>;return slug?<div className="peek-stage"><PosterPeek key={`${idx}:${slug}`} slug={slug} stage={stage} revealed={!!over} title={movie.title}/>{cluesBlock}</div>:cluesBlock;})()}
   <div className="solo-dock" data-over={!!over}>
    {!over&&miss&&<p key={stage} className="solo-miss" data-near={!!miss.near}>{miss.near?nearMissText[miss.near]:`Nope, not ${miss.title}.`} <span>Here’s another clue.</span></p>}
    <form onSubmit={e=>{e.preventDefault();if(!over)submit();else if(!blitz&&clock()-settledAt.current>500)next();}}>
     <label htmlFor="practice-guess" className="practice-label">{!over?`Your guess for clue ${stage+1}`:blitz?'Keep typing, next title is coming':'Press Enter for the next one'}</label>
     <div className="guess-row"><MovieTitleInput inputRef={field} id="practice-guess" value={guess} onChange={setGuess} placeholder={over?'Ready when you are…':'Trust your memory…'} disabled={false}/>
      {over&&!blitz?<button type="button" ref={nextButton} className="practice-primary" onPointerDown={e=>e.preventDefault()} onClick={next}>{idx+1>=total||(survival&&lives<=0)?'See results':'Next round'}</button>:<button type="submit" className="practice-primary" disabled={!!over||!guess.trim()}>Guess</button>}</div>
    </form>
    {!over&&<button type="button" className="text-button practice-skip" onPointerDown={e=>e.preventDefault()} onClick={reveal}>{stage<clueCount-1?<span>Reveal next clue · worth <Tick value={pointsForClue(stage+1)}/> pts</span>:blitz?'Skip and show the answer':'Give up and show the answer'}</button>}
   </div>
  </div>}
  {phase==='end'&&<div className="practice-panel practice-end-panel">
   <span className="practice-eyebrow">{blitz?"TIME'S UP":survival?'GAME OVER':'RUN COMPLETE'} · {poolLabel(pool).toUpperCase()}</span>
   <h1 id="practice-title" tabIndex={-1} ref={endHeading} aria-label={`${summary.total} POINTS.`}><CountUp value={summary.total}/> <em>POINTS.</em></h1>
   {survival&&<p className="survival-endhearts" aria-label="Final lives"><span aria-hidden="true">{hearts(lives)}</span></p>}
   {newBest&&<p className="practice-newbest"><Trophy size={18} aria-hidden="true"/>New best!</p>}
   {!newBest&&!!best?.score&&<p className="solo-chase">{summary.total===best.score?'You tied your best. One more point beats it.':`${best.score-summary.total} short of your best (${best.score}).`}</p>}
   <div className="solo-again">
    <button type="button" className="practice-primary" onClick={()=>start()}><RotateCcw size={18} aria-hidden="true"/>Play again</button>
    <button type="button" className="practice-share" onClick={()=>start(other)}>{other==='blitz'?<><Zap size={18} aria-hidden="true"/>Try Blitz</>:<><Heart size={18} aria-hidden="true"/>Try Survival</>}</button>
   </div>
   <div className="practice-stats solo-stats"><div><b>{survival?survivalTitles(results):`${summary.solved}/${summary.rounds}`}</b><span>{survival?'Titles survived':'Solved'}</span></div><div><b>{summary.bestStreak}</b><span>Best streak</span></div><div><b>{high.snipes}</b><span>Clue 1 snipes</span></div><div><b>{high.fastestMs===null?'–':solveTime(high.fastestMs)}</b><span>Fastest solve</span></div><div><b>{best?.score??0}</b><span>Personal best</span></div></div>
   {(blitz||survival)&&!runPeek&&summary.total>0&&<SubmitScorePrompt board={blitz?'blitz':'survival'} newBest={newBest} score={blitz?summary.total:survivalTitles(results)} extra={blitz?summary.solved:summary.total} payload={blitz?{score:summary.total,solved:summary.solved}:{titles:survivalTitles(results),score:summary.total}}/>}
   {runPeek&&<p className="peek-bonus-line peek-bonus-total">🖼️ Poster Peek bonus: <b>+{summary.bonus??0}</b> points included in your score. Poster Peek runs keep their own personal bests{(blitz||survival)?' and stay off the leaderboard':''}.</p>}
   <ol className="practice-rounds" aria-label="Round by round">{results.map((r,i)=><li key={i} data-solved={r.points>0} data-clue={r.solvedOn}><span className="practice-round-n">{i+1}</span><span className="practice-round-title">{r.title}<small>{r.year}</small><small className="solo-how">{r.points?`Clue ${r.solvedOn}`:'Missed'}</small>{!!r.bonus&&<small className="peek-round-bonus">🖼️ incl. +{r.bonus} Peek bonus</small>}</span><b>{r.points?`+${r.points}`:'0'}</b></li>)}</ol>
   {!results.length&&<p className="practice-lede">No rounds finished this time.</p>}
   <div className="practice-actions"><button type="button" className="practice-share" onClick={share}><Share2 size={18} aria-hidden="true"/>Share result</button><button type="button" className="text-button" onClick={()=>setPhase('setup')}>Change settings</button><button type="button" className="text-button" onClick={onBack}>Back</button></div>
   <p className="practice-share-note" role="status">{shareNote}</p>
   {results.length>0&&<ShareCardButton data={practiceCardData(mode,pool,results,{bestStreak:summary.bestStreak,isNewBest:newBest,personalBest:best?.score,peek:runPeek})}/>}
   {shareFallback&&<textarea className="practice-share-text" readOnly rows={3} aria-label="Result text to copy" value={shareFallback} onFocus={e=>e.currentTarget.select()}/>}
  </div>}
  {/* A timed run keeps going behind the question; if it ends there, the results replace it. */}
  <AlertDialog open={leaving&&phase==='run'} onOpenChange={setLeaving}><AlertDialogContent className="leave-dialog" onCloseAutoFocus={e=>{if(phaseRef.current==='run'){e.preventDefault();backButton.current?.focus({preventScroll:true});}}}><AlertDialogHeader><AlertDialogTitle>Leave this run?</AlertDialogTitle><AlertDialogDescription>{summary.total>0?`Your ${summary.total} points so far won’t count toward your best. `:'This run won’t be saved. '}{blitz||survival?'The clock is still running.':''}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Keep playing</AlertDialogCancel><button type="button" className="leave-confirm" onClick={onBack}>Leave run</button></AlertDialogFooter></AlertDialogContent></AlertDialog>
 </section>;
}
