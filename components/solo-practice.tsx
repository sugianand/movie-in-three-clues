'use client';
import {useEffect,useRef,useState} from 'react';
import {Dices,Flame,Lock,Trophy} from 'lucide-react';
import {MovieTitleInput} from '@/components/movie-title-input';
import {movies} from '@/lib/game';
import {practicePools,practiceEras,practiceLengths,poolCount,buildDeck,runLength,resolveGuess,guessMatches,pointsForClue,summarize,currentStreak,updateBest,readBests,writeBests,type PracticePool,type PracticeEra,type PracticeLength,type PracticeRound,type PracticeBests} from '@/lib/practice';

const poolLabel=(pool:PracticePool)=>practicePools.find(p=>p.value===pool)?.label??'';
export function SoloPractice({onBack}:{onBack:()=>void}){
 const [phase,setPhase]=useState<'setup'|'run'|'end'>('setup');
 const [pool,setPool]=useState<PracticePool>('mixed'),[era,setEra]=useState<PracticeEra>('all'),[length,setLength]=useState<PracticeLength>(5);
 const [deck,setDeck]=useState<number[]>([]),[idx,setIdx]=useState(0),[stage,setStage]=useState(0),[guess,setGuess]=useState('');
 const [wrong,setWrong]=useState<string[]>([]),[over,setOver]=useState<PracticeRound|null>(null),[results,setResults]=useState<PracticeRound[]>([]);
 const [bests,setBests]=useState<PracticeBests>({}),[newBest,setNewBest]=useState(false),[announce,setAnnounce]=useState('');
 const heading=useRef<HTMLHeadingElement>(null),field=useRef<HTMLInputElement>(null),nextButton=useRef<HTMLButtonElement>(null),endHeading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{try{setBests(readBests(localStorage));}catch{}},[]);
 const total=phase==='setup'?0:runLength(deck,length),movie=phase==='run'?movies[deck[idx]]:null;
 useEffect(()=>{
  const o={preventScroll:true};
  if(phase==='setup')heading.current?.focus(o);
  else if(phase==='end')endHeading.current?.focus(o);
  else if(over)nextButton.current?.focus(o);
  else field.current?.focus(o);
 },[phase,idx,over]);
 useEffect(()=>{window.scrollTo({top:0});},[phase,idx]);
 const count=poolCount(pool,era),rounds=length===0?count:Math.min(length,count);
 function start(){
  const next=buildDeck(pool,era,length);
  if(!next.length)return;
  setDeck(next);setIdx(0);setStage(0);setGuess('');setWrong([]);setOver(null);setResults([]);setNewBest(false);
  setAnnounce(`Round 1 of ${length===0?'endless':next.length}. Clue 1: ${movies[next[0]].clues[0]}`);setPhase('run');
 }
 function settle(points:number,solvedOn:number,lead:string){
  if(!movie)return;
  const round:PracticeRound={title:movie.title,year:movie.year,language:movie.language,points,solvedOn};
  setOver(round);setResults(r=>[...r,round]);setGuess('');
  setAnnounce(`${lead} The answer is ${movie.title}, ${movie.year}, ${movie.language}.`);
 }
 function submit(){
  if(!movie||over||!guess.trim())return;
  const ok=guessMatches(guess,movie),out=resolveGuess(stage,ok);
  if(out.done){settle(out.points,ok?stage+1:0,ok?`Correct! ${out.points} points.`:'Not quite. No points this round.');return;}
  setWrong(w=>{const n=[...w];n[stage]=guess.trim();return n;});setGuess('');setStage(out.nextClue);
  setAnnounce(`Not quite. Clue ${out.nextClue+1} of 3, worth ${pointsForClue(out.nextClue)} points: ${movie.clues[out.nextClue]}`);
 }
 function reveal(){
  if(!movie||over)return;
  if(stage>=2){settle(0,0,'Revealed.');return;}
  setWrong(w=>{const n=[...w];n[stage]='';return n;});setStage(stage+1);
  setAnnounce(`Clue ${stage+2} of 3, worth ${pointsForClue(stage+1)} points: ${movie.clues[stage+1]}`);
 }
 function finish(list:PracticeRound[]){
  const summary=summarize(list),update=updateBest(readBests(typeof localStorage==='undefined'?undefined:localStorage),pool,summary);
  writeBests(typeof localStorage==='undefined'?undefined:localStorage,update.bests);
  setBests(update.bests);setNewBest(update.isNew);setPhase('end');
  setAnnounce(`Run complete. ${summary.total} points, ${summary.solved} of ${summary.rounds} solved.${update.isNew?' New best!':''}`);
 }
 function next(){
  if(!over)return;
  if(idx+1>=total){finish(results);return;}
  const n=idx+1;setIdx(n);setStage(0);setGuess('');setWrong([]);setOver(null);
  setAnnounce(`Round ${n+1} of ${length===0?'endless':total}. Clue 1: ${movies[deck[n]].clues[0]}`);
 }
 const choice=<T extends string|number,>(legend:string,options:readonly {value:T;label:string}[],value:T,set:(v:T)=>void)=>
  <fieldset className="practice-field"><legend>{legend}</legend><div className="practice-choices">{options.map(o=><button type="button" key={String(o.value)} aria-pressed={o.value===value} onClick={()=>set(o.value)}>{o.label}</button>)}</div></fieldset>;
 const summary=summarize(results),streak=currentStreak(results),best=bests[pool];
 return <section className="practice-area" aria-labelledby="practice-title">
  <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announce}</p>
  <div className="practice-nav"><button type="button" className="text-button" onClick={onBack}>Back to game intro</button>{phase!=='setup'&&<span className="practice-badge">{poolLabel(pool).toUpperCase()}</span>}</div>
  {phase==='setup'&&<div className="practice-panel">
   <span className="practice-eyebrow">NO TIMER. NO ROOM. JUST YOU.</span>
   <h1 id="practice-title" tabIndex={-1} ref={heading}>SOLO <em>PRACTICE.</em></h1>
   <p className="practice-lede">Three clues per title, revealed when you ask. Warm up on a pool you choose.</p>
   {choice('Pool',practicePools,pool,setPool)}
   {choice('Release era',practiceEras,era,setEra)}
   {choice('Run length',practiceLengths,length,v=>setLength(v as PracticeLength))}
   <div className="practice-count"><Dices size={22} aria-hidden="true"/><div><strong>{count} {pool==='tv'?'shows':'titles'} in this pool</strong><span>{rounds} {rounds===1?'round':'rounds'} this run{length===0?' · stop any time':''} · 300 / 200 / 100 points{best?` · Your best here: ${best.score}`:''}</span></div></div>
   <button type="button" className="practice-start" disabled={count<1} onClick={start}>Start practice</button>
  </div>}
  {phase==='run'&&movie&&<div className="practice-panel">
   <h1 id="practice-title" className="sr-only">Solo practice</h1>
   <div className="practice-score" aria-label="Score">
    <div><b>{length===0?`${idx+1}`:`${idx+1}/${total}`}</b><span>{length===0?'Round':'Round'}</span></div>
    <div><b>{summary.total}</b><span>Points</span></div>
    <div><b><Flame size={22} aria-hidden="true"/>{streak}</b><span>Streak</span></div>
    {length===0&&<button type="button" className="text-button practice-end" onClick={()=>finish(results)}>End run</button>}
   </div>
   <h2 className="practice-question">{movie.region==='tv'?'Which show is this?':'Which movie is this?'}</h2>
   <div className="clues practice-clues">{[0,1,2].map(i=><div key={i} className={`clue ${over?'':i>stage?'locked':i===stage?'active':''}`}><span className="clue-num">0{i+1}</span><div><span className="clue-points">{pointsForClue(i)} POINTS</span><p>{over||i<=stage?movie.clues[i]:<><Lock size={14} aria-hidden="true"/> Still under wraps</>}</p>{i<stage&&!over&&<p className="practice-attempt">{wrong[i]?`Not quite: ${wrong[i]}`:'Skipped'}</p>}</div></div>)}</div>
   {over?<div className="practice-reveal" data-solved={over.points>0}>
    <span className="practice-eyebrow">{over.points?`SOLVED ON CLUE ${over.solvedOn}`:'THE ANSWER'}</span>
    <h2>{over.title}</h2>
    <p className="practice-meta">{over.year} · {over.language}</p>
    <div className="practice-gain">{over.points?`+${over.points}`:'+0'}<span>points</span></div>
    <button type="button" ref={nextButton} className="practice-primary" onClick={next}>{idx+1>=total?'See results':'Next round'}</button>
   </div>:<>
    <form onSubmit={e=>{e.preventDefault();submit();}}>
     <label htmlFor="practice-guess" className="practice-label">Your guess for clue {stage+1}</label>
     <div className="guess-row"><MovieTitleInput inputRef={field} id="practice-guess" value={guess} onChange={setGuess} placeholder="Trust your memory…" disabled={false}/><button type="submit" className="practice-primary" disabled={!guess.trim()}>Guess</button></div>
    </form>
    <button type="button" className="text-button practice-skip" onClick={reveal}>{stage<2?`Reveal next clue · worth ${pointsForClue(stage+1)} pts`:'Give up and show the answer'}</button>
   </>}
  </div>}
  {phase==='end'&&<div className="practice-panel practice-end-panel">
   <span className="practice-eyebrow">RUN COMPLETE · {poolLabel(pool).toUpperCase()}</span>
   <h1 id="practice-title" tabIndex={-1} ref={endHeading}>{summary.total} <em>POINTS.</em></h1>
   {newBest&&<p className="practice-newbest"><Trophy size={18} aria-hidden="true"/>New best!</p>}
   <div className="practice-stats"><div><b>{summary.solved}/{summary.rounds}</b><span>Solved</span></div><div><b>{summary.bestStreak}</b><span>Best streak</span></div><div><b>{best?.score??0}</b><span>Personal best</span></div></div>
   <ol className="practice-rounds" aria-label="Round by round">{results.map((r,i)=><li key={i} data-solved={r.points>0}><span className="practice-round-n">{i+1}</span><span className="practice-round-title">{r.title}<small>{r.year}</small></span><b>{r.points?`+${r.points}`:'0'}</b></li>)}</ol>
   {!results.length&&<p className="practice-lede">No rounds finished this time.</p>}
   <div className="practice-actions"><button type="button" className="practice-primary" onClick={start}>Play again</button><button type="button" className="text-button" onClick={()=>setPhase('setup')}>Change settings</button><button type="button" className="text-button" onClick={onBack}>Back</button></div>
  </div>}
 </section>;
}
