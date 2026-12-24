'use client';
import {useEffect,useLayoutEffect,useRef,useState,type FormEvent} from 'react';
import {MovieTitleInput} from '@/components/movie-title-input';
import {buildSpotlightPool,cluePoints,pickSpotlight,type Spotlight} from '@/lib/idle-mode';
import {posterUrl,type PosterSources} from '@/lib/poster-peek';
import {playJuice} from '@/lib/juice-sound';
import {awardProgress} from '@/lib/progression-store';

/* The spotlight in attract mode: one film at a time asks "Can you name it?", and a tap opens one quick question.
   Loaded only once the page has gone idle, because it needs the movie bank. */

export type Question=Spotlight&{clues:readonly string[];matches:(guess:string)=>boolean};

let loading:Promise<{pool:Spotlight[];ask:(spot:Spotlight)=>Question}>|null=null;
function load(){
 loading??=Promise.all([import('@/lib/movie-bank'),import('@/lib/game'),import('@/lib/poster-wall'),
  fetch('/posters/sources.json').then(r=>{if(!r.ok)throw Error('posters');return r.json() as Promise<PosterSources>;})])
  .then(([{movies},{matches},{posterWall},sources])=>({
   pool:buildSpotlightPool(movies,sources,posterWall),
   ask:(spot:Spotlight)=>({...spot,clues:movies[spot.id].clues,matches:(guess:string)=>matches(guess,movies[spot.id])}),
  })).catch(e=>{loading=null;throw e;});
 return loading;
}

const recent:number[]=[];
const cycleMs=9500,firstMs=1600;
/** The wall posters that can be seen right now. The spotlight card lifts off one of them. */
function tiles(){
 return [...document.querySelectorAll<HTMLImageElement>('.cinema-backdrop-reel img')].map(img=>({img,box:img.getBoundingClientRect()}))
  .filter(t=>t.box.right>0&&t.box.left<innerWidth&&t.box.bottom>0&&t.box.top<innerHeight);
}
const slugOf=(img:HTMLImageElement)=>/\/posters\/(.+)\.webp/.exec(img.src)?.[1]??'';

export function SpotlightCard({onQuestion}:{onQuestion:(q:Question|null)=>void}){
 const [shown,setShown]=useState<{q:Question;key:number}|null>(null),card=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  let live=true,timer:ReturnType<typeof setTimeout>,key=0;
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  async function next(){
   try{
    const {pool,ask}=await load();if(!live)return;
    const seen=tiles().filter(t=>t.box.width>0).map(t=>slugOf(t.img));
    const spot=pickSpotlight(pool,{recent,onScreen:seen});if(!spot)return;
    recent.push(spot.id);if(recent.length>24)recent.shift();
    const q=ask(spot);setShown({q,key:++key});onQuestion(q);
    // Reduced motion gets one still spotlight.
    if(!still)timer=setTimeout(next,cycleMs);
   }catch{if(live)timer=setTimeout(next,cycleMs);}
  }
  timer=setTimeout(next,firstMs);
  return()=>{live=false;clearTimeout(timer);onQuestion(null);};
 },[onQuestion]);
 // Start the card exactly over a wall poster, so it looks like that tile lit up, turned over and came forward.
 useLayoutEffect(()=>{
  const el=card.current;if(!el)return;
  const near=tiles().filter(t=>t.box.left>=0&&t.box.right<=innerWidth&&t.box.top>=0&&t.box.bottom<=innerHeight);
  const from=near[Math.floor(Math.random()*near.length)]?.box,to=el.getBoundingClientRect();
  if(from&&to.width){
   el.style.setProperty('--fx',`${from.left+from.width/2-to.left-to.width/2}px`);
   el.style.setProperty('--fy',`${from.top+from.height/2-to.top-to.height/2}px`);
   el.style.setProperty('--fs',`${Math.min(1,from.width/to.width)}`);
  }
  el.classList.add('is-in');
 },[shown?.key]);
 if(!shown)return null;
 return <div className="idle-stage" key={shown.key}>
  <div className="idle-spot" ref={card} data-idle-spot data-film={shown.q.id}>
   <div className="idle-art"><img src={posterUrl(shown.q.slug)} alt="" draggable={false}/><b>?</b></div>
   <div className="idle-ask">
    <span className="idle-points">{cluePoints[0]} points · Clue 1</span>
    <p className="idle-clue">{shown.q.clues[0]}</p>
    <strong className="idle-name">Can you name it?</strong>
    <span className="idle-go">Tap to guess</span>
   </div>
  </div>
 </div>;
}

export function SpotlightQuiz({q,onClose}:{q:Question;onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),input=useRef<HTMLInputElement>(null),done=useRef<HTMLButtonElement>(null);
 const [stage,setStage]=useState(0),[guess,setGuess]=useState(''),[note,setNote]=useState(''),[result,setResult]=useState<{points:number;xp:number}|null>(null);
 useEffect(()=>{
  const el=dialog.current,before=document.activeElement as HTMLElement|null;
  if(el&&!el.open)el.showModal();
  input.current?.focus({preventScroll:true});
  return()=>{el?.close();before?.focus?.({preventScroll:true});};
 },[]);
 useEffect(()=>{if(result)done.current?.focus({preventScroll:true});},[result]);
 function finish(solved:boolean){
  const points=solved?cluePoints[stage]:0;
  // A solve counts like a solo round on the same clue. A miss records nothing.
  const award=solved?awardProgress({kind:'round',id:`idle:${Date.now()}`,at:Date.now(),mode:'classic',solvedOn:stage+1,streak:0,tv:false}):null;
  playJuice(solved?'correct':'reveal');
  setResult({points,xp:award?.xp??0});
 }
 function nextClue(message:string){
  if(stage>=2)return finish(false);
  setStage(stage+1);setGuess('');setNote(message);playJuice('clue');input.current?.focus({preventScroll:true});
 }
 function submit(e:FormEvent){
  e.preventDefault();if(!guess.trim())return;
  if(q.matches(guess))finish(true);else nextClue(`Not “${guess.trim()}”. Here’s another clue.`);
 }
 return <dialog ref={dialog} className="idle-quiz" aria-labelledby="idle-quiz-title" data-solved={result?!!result.points:undefined}
  onCancel={e=>{e.preventDefault();onClose();}}
  // The title box keeps Escape to close its suggestions. With none showing, Escape closes the question.
  onKeyDownCapture={e=>{if(e.key==='Escape'&&(e.target as HTMLElement).getAttribute('aria-expanded')!=='true'){e.preventDefault();e.stopPropagation();onClose();}}}>
  <div className="idle-quiz-top">
   <h2 id="idle-quiz-title">{result?(result.points?'Nailed it':'Here it was'):'Name that film'}</h2>
   <button type="button" className="idle-x" aria-label="Close and go back to home" onClick={onClose}>×</button>
  </div>
  {!result?<>
   <ol className="idle-ladder" aria-label="Clues">{cluePoints.map((points,i)=><li key={points} data-state={i<stage?'old':i===stage?'now':'shut'}>
    <b>{points}</b><span>{i<=stage?q.clues[i]:'Locked'}</span></li>)}</ol>
   <form onSubmit={submit}>
    <label className="sr-only" htmlFor="idle-guess">Movie title</label>
    <MovieTitleInput id="idle-guess" value={guess} onChange={setGuess} disabled={false} inputRef={input} placeholder="Movie title"/>
    <button type="submit" className="idle-btn">Guess</button>
   </form>
   <p className="idle-note" role="status">{note}</p>
   <button type="button" className="idle-skip" onClick={()=>nextClue('')}>{stage<2?`Next clue (${cluePoints[stage+1]} points)`:'Reveal the answer'}</button>
  </>:<div className="idle-reveal" role="status">
   <img src={posterUrl(q.slug)} width={400} height={600} alt={`Poster of ${q.title}`}/>
   <p className="idle-title">{q.title}</p><p className="idle-year">{q.year}</p>
   <p className="idle-score">{result.points?`${result.points} points${result.xp?` · +${result.xp} XP`:''}`:'No points this time'}</p>
   <button type="button" ref={done} className="idle-btn" onClick={onClose}>Back to home</button>
  </div>}
 </dialog>;
}
