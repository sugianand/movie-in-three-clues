'use client';
import {useEffect,useMemo,useRef,useState,type CSSProperties} from 'react';
import {Armchair,ArrowLeft,ArrowRight,Captions,Clapperboard,Clock,Crown,DoorOpen,Eraser,Flag,History,Hourglass,Link2,LockKeyhole,Megaphone,Meh,MessagesSquare,Minimize2,Moon,PencilLine,Popcorn,RectangleHorizontal,RotateCcw,Shirt,Shuffle,Sparkles,Sunrise,Ticket,Trophy,Type,Umbrella,Undo2,UserPlus,Zap,type LucideIcon} from 'lucide-react';
import {Art} from '@/components/cap-game';
import {CountUp,usePrimeJuice} from '@/components/juice';
import {ShareCardButton} from '@/components/share-card-button';
import {boCardData,boHeadline,boLast,boNights,boPlay,boRound,boShareText,boSolves,boStorageKey,boTarget,boTitles,boTotal,boWorth,crewCard,criticFor,isCriticNight,lastClue,nightSold,nightsPlayed,parseBoxSave,replayBox,saveBoxBest,soldFor,startBox,topSale,type BoMove,type BoRun,type BoSave,type Critic,type SaleStep} from '@/lib/box-office';
import {movies} from '@/lib/game';
import {juice} from '@/lib/juice';
import {playChain,playJuice} from '@/lib/juice-sound';
import {buildPosterIndex,posterMap,posterSourcesUrl,posterUrl,type PosterSources} from '@/lib/poster-peek';
import {poolIndices,practicePools,type PracticePool} from '@/lib/practice';
import {awardProgress} from '@/lib/progression-store';
import {newSeed,parseChallenge} from '@/lib/rewind';
import {stagePageTop} from '@/lib/stage-scroll';

const icons:Record<string,LucideIcon>={popcorn:Popcorn,hypeman:Megaphone,coldopen:Zap,slowburn:Hourglass,throwback:History,freshprint:Sparkles,oneword:Type,longtitle:RectangleHorizontal,subtitles:Captions,merch:Shirt,understudy:UserPlus,screening:Eraser,wordofmouth:MessagesSquare,sleeper:Moon,matinee:Sunrise,finale:Flag,redemption:Undo2,messy:PencilLine,fullhouse:Armchair,onetake:Clapperboard,director:Crown,raincheck:Umbrella,
 latecomer:Clock,walkout:DoorOpen,skeptic:Meh,smallroom:Minimize2};
const tierNames={common:'Crew',rare:'Rare',star:'Star'} as const;
const reduced=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const headerSpace=76; // the sticky header
const readSave=():BoSave=>{try{return parseBoxSave(localStorage.getItem(boStorageKey));}catch{return parseBoxSave(null);}};
const writeSave=(s:BoSave)=>{try{localStorage.setItem(boStorageKey,JSON.stringify(s));}catch{}};
const firstDare=()=>parseChallenge(new URLSearchParams(window.location.search).get('box'));
const idsFor=(p:PracticePool,posters:ReadonlyMap<number,string>|null)=>poolIndices(p,'all',posters?i=>posters.has(i):undefined);
const poolLabel=(p:PracticePool)=>practicePools.find(o=>o.value===p)?.label??'';
const num=(n:number)=>n.toLocaleString('en-US');
const Icon=({id,size}:{id:string;size:number})=>{const I=icons[id]??Ticket;return <I size={size} aria-hidden="true"/>;};

/** The face of a crew card, big enough to read. Used on offers, the setup screen and the results. */
function CardFace({id}:{id:string}){
 const c=crewCard(id);
 return <span className="bo-face" data-tier={c.tier}><span className="bo-face-top"><Icon id={id} size={46}/><em>{tierNames[c.tier]}</em></span><strong>{c.name}</strong><span className="bo-face-text">{c.text}</span></span>;
}
/** The cards you own. The one that is firing jumps and calls out what it added. */
function Crew({crew,fire,spent}:{crew:readonly string[];fire:SaleStep|null;spent:readonly string[]}){
 const [open,setOpen]=useState(''),row=useRef<HTMLUListElement>(null),shown=crew.includes(open)?open:'';
 const firing=fire&&fire.from!=='base'?fire.from:'';
 useEffect(()=>{
  const el=row.current,li=firing?el?.querySelector<HTMLElement>(`[data-id=${firing}]`):null;
  if(el&&li)el.scrollTo({left:li.offsetLeft-el.clientWidth/2+li.offsetWidth/2,behavior:'auto'});
 },[firing]);
 return <div className="bo-crew">
  <ul ref={row} aria-label="Your crew">{crew.map(id=>{const c=crewCard(id);return <li key={id} data-id={id} data-fire={firing===id} data-spent={spent.includes(id)}>
   <button type="button" className="bo-mini" data-tier={c.tier} aria-label={`${c.name}. ${c.text}${spent.includes(id)?'. Used':''}`} aria-expanded={shown===id} onClick={()=>setOpen(shown===id?'':id)}><Icon id={id} size={26}/><b>{c.name}</b></button>
   {firing===id&&fire&&<span className="bo-call" aria-hidden="true">{fire.label}</span>}
  </li>;})}{Array.from({length:Math.max(0,boNights-crew.length)},(_,i)=><li key={`e${i}`} className="bo-empty" aria-hidden="true"/>)}</ul>
  {shown&&<p className="bo-crew-note"><b>{crewCard(shown).name}:</b> {crewCard(shown).text}</p>}
 </div>;
}
function Nights({run}:{run:BoRun}){
 const from=run.night<boNights?0:run.night-boNights+1;
 return <ol className="bo-nights" aria-label="Nights">{Array.from({length:boNights},(_,i)=>{const n=from+i,state=n<run.cleared?'done':n===run.night?'now':'next';
  return <li key={n} data-state={state} data-critic={isCriticNight(n)} aria-current={state==='now'?'step':undefined}><span className="sr-only">Night </span>{n+1}{isCriticNight(n)&&<span className="sr-only">, critic night</span>}</li>;})}</ol>;
}
function CriticNote({critic,label}:{critic:Critic;label:string}){
 return <p className="bo-critic"><span><Icon id={critic.id} size={24}/></span><span><small>{label}</small><b>{critic.name}</b> {critic.rule}</span></p>;
}

export function BoxOfficeGame({onBack}:{onBack:()=>void}){
 const [posters,setPosters]=useState<Map<number,string>|null>(null),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0),[save,setSave]=useState<BoSave>(readSave),[pool,setPool]=useState<PracticePool>('mixed'),[dare,setDare]=useState(firstDare);
 const [run,setRun]=useState<BoRun|null>(null),[target,setTarget]=useState(0),[ended,setEnded]=useState(false),[isBest,setIsBest]=useState(false),[step,setStep]=useState(0),[signed,setSigned]=useState('');
 const [say,setSay]=useState(''),[note,setNote]=useState(''),[fallback,setFallback]=useState('');
 const heading=useRef<HTMLHeadingElement>(null),ask=useRef<HTMLHeadingElement>(null),next=useRef<HTMLButtonElement>(null),stage=useRef<HTMLDivElement>(null),runId=useRef(''),signing=useRef(0);
 usePrimeJuice();
 useEffect(()=>{let live=true;fetch(posterSourcesUrl).then(r=>r.ok?r.json():Promise.reject(new Error('poster list'))).then(d=>{if(live)setPosters(posterMap(buildPosterIndex(d as PosterSources),movies,movies.keys()));}).catch(()=>{if(live)setFailed(true);});return()=>{live=false;};},[attempt]);
 useEffect(()=>()=>window.clearTimeout(signing.current),[]);

 const phase=!run?'setup':ended||run.phase==='over'?'end':run.phase;
 const round=run?boRound(run):undefined,movie=round?movies[round.id]:null,last=run?boLast(run):undefined,total=run?boTotal(run):0;
 const steps=phase==='sold'&&last?last.steps:[],counted=step>=steps.length;         // the sale has finished adding up
 const goal=run?boTarget(run.night):0,sold=run?nightSold(run,run.night):0,shownSold=phase==='sold'&&!counted?sold-(last?.sold??0):sold;
 const shownTotal=phase==='sold'&&!counted?total-(last?.sold??0):total;
 const critic=run?criticFor(run,run.night):null;

 useEffect(()=>{if(phase!=='play'&&phase!=='sold')window.scrollTo({top:0});if(phase==='setup'||phase==='draft'||phase==='won'||phase==='end')heading.current?.focus({preventScroll:true});},[phase]);
 // Keep the answers, or the next button, on screen: short phones would otherwise need a scroll for every title.
 useEffect(()=>{
  const el=stage.current,table=el?.parentElement;if(!el||!table||phase!=='play'&&phase!=='sold')return;
  const top=table.getBoundingClientRect().top+window.scrollY+el.offsetTop-table.offsetTop; // the stage itself is still sliding in
  window.scrollTo({top:stagePageTop({top,bottom:top+el.offsetHeight},headerSpace,window.innerHeight),behavior:reduced()?'auto':'smooth'});
 },[phase,run?.slot,run?.night,run?.clue]);
 useEffect(()=>{if(phase==='play')ask.current?.focus({preventScroll:true});},[phase,run?.slot,run?.night]);
 useEffect(()=>{if(phase==='sold')next.current?.focus({preventScroll:true});},[phase]);
 // Warm the next poster, so it is ready behind the glass when its title opens.
 const warm=run?posters?.get(run.deck[run.night*boTitles+run.slot+1]?.id??-1):undefined;
 useEffect(()=>{if(warm)new Image().src=posterUrl(warm);},[warm]);

 /* The tally: one card at a time, a little faster each time, then the sale lands. */
 useEffect(()=>{
  if(phase!=='sold'||!last?.clue||step>=last.steps.length)return;
  const id=window.setTimeout(()=>{
   const to=step+1;setStep(to);
   if(to<last.steps.length){playChain(to);return;}
   const made=sold>=goal&&sold-last.sold<goal;
   juice(made?'win':'correct',{streak:last.steps.length>3?3:0}); // the sum on the stage is the score pop
  },step===0?450:Math.max(230,560-step*70));
  return()=>window.clearTimeout(id);
 },[phase,step,last,sold,goal]);

 const keep=(s:BoSave)=>{setSave(s);writeSave(s);};
 /** Pays XP and the best score as soon as a run is decided, so leaving before the results never loses them. */
 function file(r:BoRun,s:BoSave):BoSave{
  const b=saveBoxBest(s,r),tour=r.tour;
  if(b.isBest)setIsBest(true);
  awardProgress({kind:'box',id:`bo:${runId.current}${tour?':tour':''}`,at:Date.now(),nights:tour?r.cleared-boNights:r.cleared,solves:tour?r.log.filter(x=>x.night>=boNights&&x.clue>0).length:boSolves(r),won:!tour&&r.cleared>=boNights});
  return b.save;
 }
 function begin(p:PracticePool,seed:string,beat:number){
  const r=startBox(p,seed,idsFor(p,posters),movies);runId.current=`${seed}:${Date.now()}`;
  setRun(r);setTarget(beat);setEnded(false);setIsBest(false);setStep(0);setNote('');setFallback('');setSigned('');
  playJuice('round');setSay(`Night 1. Sell ${boTarget(0)} tickets. Sign your first crew card.`);
 }
 function resume(){
  const l=save.live;if(!l||!posters)return;
  const r=replayBox(l,idsFor(l.pool,posters),movies);runId.current=l.id;
  setRun(r);setTarget(l.target);setEnded(false);setIsBest(false);setStep(99);setNote('');setFallback('');
  setSay(`Back to night ${r.night+1}.`);
 }
 function play(move:BoMove):BoRun|null{
  if(!run)return null;
  const r=boPlay(run,move,movies);if(r===run)return null;
  setRun(r);
  let s:BoSave={...save,live:{pool:r.pool,seed:r.seed,moves:r.moves,id:runId.current,target}};
  // The last title of a night decides it. Look one move ahead and file the result now.
  if(r.phase==='sold'&&r.slot===boTitles-1){const after=boPlay(r,'n',movies);if(after.phase==='over'||after.phase==='won')s=file(after,s);}
  if(r.phase==='over')s={...s,live:null};
  keep(s);return r;
 }
 function sign(i:number){
  if(!run||phase!=='draft'||signed||!run.offer[i])return;
  const id=run.offer[i],go=()=>{
   setSigned('');const r=play(`d${i}`);if(!r)return;
   playJuice('round');announceTitle(r,`${crewCard(id).name} signed. `);
  };
  setSigned(id);playJuice('streak');
  if(reduced())go();else signing.current=window.setTimeout(go,420);
 }
 function announceTitle(r:BoRun,lead=''){const d=boRound(r);setStep(0);if(d)setSay(`${lead}Night ${r.night+1}, title ${r.slot+1} of ${boTitles}. Clue ${r.clue+1}: ${d.clues[r.clue]}`);}
 function guess(i:number){
  if(!run||!round||phase!=='play')return;
  const option=round.options[i],r=play(`g${i}`);if(!r)return;
  if(r.phase==='play'){juice('wrong',{target:stage.current});setSay(`Not ${movies[option].title}. ${r.clue>run.clue?`Clue ${r.clue+1}: ${round.clues[r.clue]}`:'Your understudy covers it, no clue lost.'}`);return;}
  const x=boLast(r);setStep(x.clue&&!reduced()?0:x.steps.length);
  if(!x.clue)juice('wrong',{target:stage.current});else if(reduced())juice('correct');else playJuice('reveal');
  const made=nightSold(r,r.night);
  setSay(x.clue?`Correct, ${movies[x.id].title}. ${x.steps[x.steps.length-1].seats} seats times ${x.steps[x.steps.length-1].hype} hype sells ${x.sold} tickets. ${made} of ${boTarget(r.night)} tonight.`:`No sale. It was ${movies[x.id].title}. ${made} of ${boTarget(r.night)} tonight.`);
 }
 function openClue(){if(!round)return;const r=play('c');if(r){playJuice('clue');setSay(`Clue ${r.clue+1}: ${round.clues[r.clue]}`);ask.current?.focus({preventScroll:true});}}
 function onward(){
  if(!counted){setStep(steps.length);if(last)juice(sold>=goal&&sold-last.sold<goal?'win':'correct');return;} // first press skips the tally
  const r=play('n');if(!r)return;
  if(r.phase==='play'){playJuice('round');announceTitle(r);return;}
  if(r.phase==='draft'){playJuice('round');setSay(`Night ${r.night+1}. Sell ${boTarget(r.night)} tickets.${criticFor(r,r.night)?` Critic tonight: ${criticFor(r,r.night)?.name}. ${criticFor(r,r.night)?.rule}`:''} Sign a crew card.`);return;}
  if(r.phase==='won'){juice('win');setSay(`Sold out. You cleared all six nights with ${boTotal(r)} tickets.`);return;}
  playJuice('finish');setSay(`${boHeadline(r)} ${boTotal(r)} tickets sold.`);
 }
 function tour(){const r=play('t');if(r){playJuice('round');setSay(`On tour. Night ${r.night+1}. Sell ${boTarget(r.night)} tickets.`);}}
 function cashOut(){if(!run)return;setEnded(true);keep({...save,live:null});playJuice('finish');setSay(`${boHeadline(run)} ${total} tickets sold.`);}
 function again(){setDare(null);window.history.replaceState(null,'','?box=1');begin(run?.pool??pool,newSeed(),0);}
 function toSetup(){setRun(null);setEnded(false);setDare(null);window.history.replaceState(null,'','?box=1');}

 const keyRef=useRef((i:number)=>{void i;});
 useEffect(()=>{keyRef.current=i=>{if(phase==='draft')sign(i);else guess(i);};});
 useEffect(()=>{
  if(phase!=='play'&&phase!=='draft')return;
  const key=(e:globalThis.KeyboardEvent)=>{
   const i='1234'.indexOf(e.key);
   if(e.key.length!==1||i<0||e.repeat||e.metaKey||e.ctrlKey||e.altKey||document.querySelector('[role=dialog]'))return;
   e.preventDefault();keyRef.current(i);
  };
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[phase]);

 async function send(){
  if(!run)return;
  const text=boShareText(run);setFallback('');
  try{if(typeof navigator.share==='function'){await navigator.share({text});setNote('Shared.');return;}}
  catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);setNote('Copied. Paste it anywhere.');}
  catch{setFallback(text);setNote('Copy the text below.');}
 }

 const worth=useMemo(()=>run&&phase==='play'?boWorth(run,movies):null,[run,phase]);
 const now:SaleStep|null=phase==='sold'?steps[Math.min(step,steps.length-1)]??null:worth;
 const hidden=!!run&&phase==='play'&&run.crew.some(id=>crewCard(id).secret);
 const spent=run?[...(run.rainUsed?['raincheck']:[]),...(run.freeUsed&&phase!=='draft'?['understudy']:[])]:[];
 const nextCritic=run&&!critic?[run.night+1,run.night+2].find(isCriticNight):undefined;

 return <section className="practice-area rw-area bo-area" aria-labelledby="bo-title" data-phase={phase}>
  <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{say}</p>
  <div className="practice-nav"><button type="button" className="text-button" onClick={onBack}>Back to game intro</button>{run&&<span className="practice-badge">BOX OFFICE · {poolLabel(run.pool).toUpperCase()}</span>}</div>

  {phase==='setup'&&<div className="practice-panel bo-setup">
   <div className="bo-intro">
    <div>
     <h1 id="bo-title" tabIndex={-1} ref={heading}>Box <em>Office.</em></h1>
     <p className="practice-lede">Every title you name sells tickets. Hit the target, sign a crew card, and watch the numbers get silly. Miss it once and the show closes.</p>
     <p className="bo-sum" aria-label="Seats times hype equals tickets sold"><span data-k="seats">100 <small>seats</small></span><i>×</i><span data-k="hype">3 <small>hype</small></span><i>=</i><b>300</b></p>
     <ul className="bo-rules"><li><b>6</b> nights, 3 titles each</li><li><b>22</b> crew cards to build with</li><li><b>2</b> critics a run, each with a new rule</li></ul>
    </div>
    <div className="bo-fan" aria-hidden="true">{['popcorn','wordofmouth','director'].map(id=><div key={id}><CardFace id={id}/></div>)}</div>
   </div>
   {failed&&<p className="rw-error" role="alert">The posters didn’t load. <button type="button" className="text-button" onClick={()=>{setFailed(false);setAttempt(a=>a+1);}}>Try again</button></p>}
   {dare&&<div className="rw-dare"><strong>Beat {num(dare.target)} tickets</strong><p>A friend sent you this run. Same titles, same critics, same cards on offer. {poolLabel(dare.pool)}.</p><button type="button" className="practice-primary" disabled={!posters} onClick={()=>begin(dare.pool,dare.seed,dare.target)}>Accept the challenge</button></div>}
   {save.live&&<div className="bo-resume"><p><b>You have a show running.</b> {poolLabel(save.live.pool)}</p><button type="button" className="practice-primary" disabled={!posters} onClick={resume}>Pick it up<ArrowRight size={20} aria-hidden="true"/></button></div>}
   <div className="bo-start">
    <fieldset className="practice-field"><legend>Pool</legend><div className="practice-choices">{practicePools.map(o=><button type="button" key={o.value} aria-pressed={o.value===pool} onClick={()=>setPool(o.value)}>{o.label}</button>)}</div></fieldset>
    <div className="bo-go"><button type="button" className={save.live||dare?'practice-share':'practice-primary'} disabled={!posters} onClick={()=>begin(pool,newSeed(),0)}>{save.live?'Start over with a new run':'Open the doors'}</button>
    {save.bests[pool]&&<p>Your best: <b>{num(save.bests[pool]?.score??0)}</b> tickets, {save.bests[pool]?.nights} {save.bests[pool]?.nights===1?'night':'nights'}</p>}</div>
   </div>
  </div>}

  {run&&(phase==='draft'||phase==='play'||phase==='sold')&&<div className="bo-table">
   <div className="bo-hud"><button type="button" className="so-quit" aria-label="Back to game intro" onClick={onBack}><ArrowLeft size={20} aria-hidden="true"/></button><Nights run={run}/><p className="bo-total"><b><CountUp value={shownTotal} duration={500}/></b><span>{target?`Beat ${num(target)}`:'Tickets'}</span></p></div>

   {phase==='draft'&&<div className="bo-draft" key={run.night}>
    {run.night>0&&<p className="bo-cleared">{run.rainNight===run.night-1?<><Umbrella size={18} aria-hidden="true"/>Rain Check used. Night {run.night} didn’t sell out, but you’re still in.</>:<><Ticket size={18} aria-hidden="true"/>Night {run.night} made. {num(nightSold(run,run.night-1))} sold.</>}</p>}
    <h1 id="bo-title" tabIndex={-1} ref={heading}>Night {run.night+1}: sell <em>{num(goal)}</em></h1>
    {critic?<CriticNote critic={critic} label="Critic tonight"/>:nextCritic!==undefined&&criticFor(run,nextCritic)&&<CriticNote critic={criticFor(run,nextCritic)!} label={`Coming on night ${nextCritic+1}`}/>}
    {run.offer.length>0?<>
     <h2>Sign one</h2>
     <div className="bo-offer" data-signed={!!signed}>{run.offer.map((id,i)=><button type="button" key={`${id}${run.shuffles}`} style={{'--i':i} as CSSProperties} className="bo-card" data-picked={signed===id} aria-label={`${crewCard(id).name}. ${crewCard(id).text}`} onClick={()=>sign(i)}><CardFace id={id}/></button>)}</div>
     <button type="button" className="practice-share bo-shuffle" disabled={!run.shuffles||!!signed} onClick={()=>{const r=play('r');if(r){playJuice('clue');setSay(`New cards: ${r.offer.map(id=>crewCard(id).name).join(', ')}.`);}}}><Shuffle size={18} aria-hidden="true"/>{run.shuffles?`Shuffle (${run.shuffles} left)`:'No shuffles left'}</button>
    </>:<button type="button" className="practice-primary" onClick={()=>{const r=play('n');if(r)announceTitle(r);}}>Open the doors</button>}
   </div>}

   {(phase==='play'||phase==='sold')&&round&&movie&&<>
    <h1 id="bo-title" className="sr-only">Box Office, night {run.night+1}</h1>
    <div className="bo-goal" data-made={shownSold>=goal}>
     <p><b>Night {run.night+1}</b><span>{num(shownSold)} / {num(goal)}</span></p>
     <div className="bo-bar" role="progressbar" aria-label="Tickets sold tonight" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(goal,shownSold)}><i style={{transform:`scaleX(${Math.min(1,shownSold/goal)})`}}/></div>
    </div>
    <div className="bo-stage" ref={stage} data-phase={phase} data-hit={phase==='sold'?!!last?.clue:undefined} data-clue={run.clue} key={`${run.night}.${run.slot}`}>
     <div className="bo-glass" aria-hidden="true"><Art slug={posters?.get(round.id)} title="" className="bo-poster"/></div>
     <div className="bo-sum" data-live={phase==='sold'} aria-hidden="true">{now?<><span data-k="seats" key={`s${now.seats}`}>{num(now.seats)} <small>seats</small></span><i>×</i><span data-k="hype" key={`h${now.hype}`}>{num(now.hype)} <small>hype</small></span><i>=</i><b data-hot={phase==='sold'&&counted&&soldFor(now)>=1000} key={phase==='sold'&&counted?'done':'run'}>{phase==='sold'&&!counted?'…':num(soldFor(now))}{hidden&&'+'}</b></>:<b className="bo-nosale">No sale</b>}</div>
     {phase==='play'?<div className="bo-play">
      <div className="bo-side">
       {critic&&<p className="bo-tonight"><Icon id={critic.id} size={18}/><b>{critic.name}</b></p>}
       <ol className="bo-clues">{round.clues.map((c,i)=>{const gone=i===0&&critic?.id==='latecomer'||i>lastClue(run);return <li key={i} data-state={gone?'gone':i<run.clue?'old':i===run.clue?'now':'shut'}>
        {gone?<><b aria-hidden="true">{i+1}</b><p>{i===0?'Missed it. The Latecomer':'No clue 3 tonight'}</p></>:i<=run.clue?<><b aria-hidden="true">{i+1}</b><p>{c}</p></>
         :i===run.clue+1?<button type="button" onClick={openClue}><b aria-hidden="true">{i+1}</b><span>Open clue {i+1}</span><ArrowRight size={18} aria-hidden="true"/></button>:<><b aria-hidden="true"><LockKeyhole size={16}/></b><p>Clue {i+1}</p></>}</li>;})}</ol>
      </div>
      <div className="bo-side">
       <h2 tabIndex={-1} ref={ask}>Title {run.slot+1} of {boTitles}</h2>
       <div className="bo-options">{round.options.map((o,i)=><button type="button" key={o} disabled={run.out.includes(o)} data-long={movies[o].title.length>22} onClick={()=>guess(i)}><kbd aria-hidden="true">{i+1}</kbd><span>{movies[o].title}</span></button>)}</div>
      </div>
     </div>:last&&<div className="bo-sold">
      <Art slug={posters?.get(round.id)} title={movie.title} className="bo-shot"/>
      <div>
       <h2>{movie.title}</h2>
       <p>{movie.year} · {movie.language} · {last.clue?`clue ${last.clue}`:'missed'}</p>
       {counted&&run.slot===boTitles-1&&<p className="bo-verdict" data-made={sold>=goal}>{sold>=goal?`Night ${run.night+1} made`:run.crew.includes('raincheck')&&!run.rainUsed?'Short, but you have a Rain Check':`${num(goal-sold)} short`}</p>}
       <button type="button" className="practice-primary" ref={next} onClick={onward}>{!counted?'Skip the count':run.slot<boTitles-1?'Next title':'Close the night'}<ArrowRight size={20} aria-hidden="true"/></button>
      </div>
     </div>}
    </div>
   </>}
   {(phase!=='draft'||run.crew.length>0)&&<Crew crew={run.crew} fire={phase==='sold'&&!counted?steps[step]??null:null} spent={spent}/>}
  </div>}

  {phase==='won'&&run&&<div className="practice-panel practice-end-panel bo-won">
   <h1 id="bo-title" tabIndex={-1} ref={heading}>Sold <em>out.</em></h1>
   <p className="practice-lede">All six nights made, {num(total)} tickets sold. Cash out now, or take the show on tour: your crew stays, the targets keep climbing, and you keep every ticket either way.</p>
   <div className="practice-actions"><button type="button" className="practice-primary" onClick={tour}>Go on tour<ArrowRight size={20} aria-hidden="true"/></button><button type="button" className="practice-share" onClick={cashOut}>Cash out</button></div>
   <Crew crew={run.crew} fire={null} spent={spent}/>
  </div>}

  {phase==='end'&&run&&<div className="practice-panel practice-end-panel">
   <h1 id="bo-title" tabIndex={-1} ref={heading} aria-label={`${total} tickets sold.`}><CountUp value={total}/> <em>sold.</em></h1>
   <p className="bo-headline">{boHeadline(run)}</p>
   {isBest&&<p className="practice-newbest"><Trophy size={18} aria-hidden="true"/>New best!</p>}
   {target>0&&<p className="cap-versus" data-won={total>target}>{total>target?`Challenge beaten by ${num(total-target)} tickets.`:total===target?'Dead heat. Exactly the same score.':`${num(target-total)} tickets short of ${num(target)}.`}</p>}
   <div className="practice-stats"><div><b>{run.cleared}</b><span>Nights made</span></div><div><b>{num(topSale(run))}</b><span>Biggest sale</span></div><div><b>{boSolves(run)}/{run.log.length}</b><span>Titles named</span></div></div>
   <div className="practice-actions">
    <button type="button" className="practice-primary" onClick={again}><RotateCcw size={18} aria-hidden="true"/>New run</button>
    <button type="button" className="practice-share" onClick={()=>void send()}><Link2 size={18} aria-hidden="true"/>Challenge a friend</button>
    <button type="button" className="text-button" onClick={toSetup}>Change pool</button>
   </div>
   <p className="practice-share-note" role="status">{note||'Your link gives them the same titles, critics and cards on offer.'}</p>
   {fallback&&<textarea className="practice-share-text" readOnly rows={5} aria-label="Result text to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}
   <h2>Your crew</h2>
   <Crew crew={run.crew} fire={null} spent={spent}/>
   <h2>The run</h2>
   <ol className="bo-log">{Array.from({length:nightsPlayed(run)},(_,n)=><li key={n} data-made={nightSold(run,n)>=boTarget(n)}>
    <p><b>Night {n+1}</b><span>{num(nightSold(run,n))} / {num(boTarget(n))}</span></p>
    <ul>{run.log.filter(x=>x.night===n).map(x=><li key={x.id} data-clue={x.clue}><Art slug={posters?.get(x.id)} title={movies[x.id].title} className="bo-thumb"/><b>{x.clue?num(x.sold):'0'}</b><span className="sr-only">{movies[x.id].title}, {x.clue?`clue ${x.clue}`:'missed'}</span></li>)}</ul></li>)}</ol>
   <ShareCardButton data={boCardData(run,isBest)}/>
  </div>}
 </section>;
}

/** Landing tile for the mode. The cards are decoration; the link text carries the meaning. */
export function BoxOfficeHomeLink({onOpen}:{onOpen:()=>void}){
 return <a href="?box=1" className="rw-tile bo-tile" onClick={e=>{if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();onOpen();}}>
  <span className="rw-tile-copy"><small>New: build a run</small><strong>Box Office</strong><span>Name titles, stack crew cards, blow past the target.</span></span>
  <span className="bo-tile-art" aria-hidden="true">{['popcorn','onetake','director'].map(id=><i key={id} data-tier={crewCard(id).tier}><Icon id={id} size={40}/><b>{crewCard(id).name}</b></i>)}<s>×3</s></span>
 </a>;
}
