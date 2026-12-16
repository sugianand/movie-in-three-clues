'use client';
import {useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {ArrowRight,ArrowUp,Delete,Forward,Heart,Link2,RotateCcw,Send,Trophy} from 'lucide-react';
import {Art} from '@/components/cap-game';
import {CountUp,usePrimeJuice} from '@/components/juice';
import {MovieTitleInput} from '@/components/movie-title-input';
import {ShareCardButton} from '@/components/share-card-button';
import {movies,activeMovieIds,matches} from '@/lib/game';
import {juice} from '@/lib/juice';
import {playJuice} from '@/lib/juice-sound';
import {dmShareText,emojisIn,helpLor,judge,lorCardData,lorChallengeUrl,lorGrade,lorMaxEmoji,lorRunLength,lorShareText,lorSolves,lorStorageKey,lorTexts,lorThread,lorTotal,lorWorth,nextLor,parseDm,parseLorBests,playLor,roundDone,roundPoints,saveLorBest,solved,startDm,startLor,textsSeen,type LorBests,type LorDm,type LorMessage,type LorPlay,type LorRound,type LorRun} from '@/lib/left-on-read';
import {buildPosterIndex,posterMap,posterSourcesUrl,type PosterSources} from '@/lib/poster-peek';
import {poolIndices,practicePools,type PracticePool} from '@/lib/practice';
import {awardProgress} from '@/lib/progression-store';
import {newSeed,parseChallenge} from '@/lib/rewind';
import {stagePageTop} from '@/lib/stage-scroll';

const allIds=movies.map((_,i)=>i);
/** Every title in the bank can be texted to a friend; playable ones win when two share a name. */
const dmIds=[...activeMovieIds,...allIds.filter(i=>!activeMovieIds.includes(i))];
const headerSpace=76; // the sticky header
const reduced=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const readBests=()=>{try{return parseLorBests(localStorage.getItem(lorStorageKey));}catch{return {};}};
const writeBests=(bests:LorBests)=>{try{localStorage.setItem(lorStorageKey,JSON.stringify({bests}));}catch{}};
const param=()=>new URLSearchParams(window.location.search).get('read');
const poolLabel=(p:PracticePool)=>practicePools.find(o=>o.value===p)?.label??'';
const num=(n:number)=>n.toLocaleString('en-US');
const nth=['first','second','third'];
const gradeLabel={c1:'1 text',c2:'2 texts',c3:'3 texts',miss:'Left on read'} as const;

function Typing(){return <div className="lr-typing" aria-hidden="true"><i/><i/><i/></div>;}

function Bubble({m,round,slug,onForward}:{m:LorMessage;round:LorRound;slug:string|undefined;onForward:()=>void}){
 if(m.kind==='emoji')return <div className="lr-row" data-from="them"><p className="lr-emoji"><span className="sr-only">Text {m.n} of {lorTexts}: </span>{emojisIn(m.text).map((e,i)=><span key={i} style={{animationDelay:`${i*70}ms`}}>{e}</span>)}</p></div>;
 if(m.kind==='poster'){
  const won=solved(round),movie=movies[round.id];
  return <div className="lr-row" data-from="them"><div className="lr-poster"><Art slug={slug} title={movie.title} className="lr-art"/><div><p><span>{won?'It’s':'It was'}</span> <b>{movie.title}</b> <span>({movie.year})</span></p><button type="button" onClick={onForward}><Forward size={17} aria-hidden="true"/>Forward<span className="sr-only"> this emoji plot to a friend</span></button></div></div></div>;
 }
 return <div className="lr-row" data-from={m.from}><p className="lr-bubble"><span className="sr-only">{m.from==='me'?'You: ':'Friend: '}</span>{m.text}{m.loved&&<span className="lr-love"><Heart size={15} aria-hidden="true"/><span className="sr-only"> (loved)</span></span>}</p>{m.read&&<small className="lr-read">Read just now</small>}</div>;
}

/* ---------- Text your own ---------- */
const palette='😀😂😍😭😱😡😴😈👻💀👽🤖🧟👶👦👧👨👩👴👵👮🕵️👸🤴🦸🧙🧛🧜👰🤵💃🕺👯🏃🥷🐶🐱🐭🦁🐯🐻🐼🐒🐘🐎🐑🐷🐔🐧🦅🦇🐍🐢🐠🦈🐙🦋🕷️🦖🐉🌍🌙⭐☀️🌧️⚡❄️🔥🌊🏝️⛰️🌲🌹🌵🍎🍕🍔🍿🎂☕🍺🏠🏰🏢🏫🏥🏙️🚗🚕🚌🚂🚢✈️🚀🛸🚲🏍️⚽🏀🏏🥊🥋🏆🎮🎲🎸🎹🎤🥁🎬🎨🎭📺📞💻📷📚✉️🔑🔒💣🔫🗡️⚔️🏹🛡️💊💉🧬🔬💰💎💍👑👓🎩👠🎈🎁🎄🕰️⏳💔❤️💤💥💨🚪🪄❓❌'.match(/\p{Extended_Pictographic}️?/gu)??[];
function TextYourOwn({onSend,onBack,note,fallback}:{onSend:(text:string)=>void;onBack:()=>void;note:string;fallback:string}){
 const [title,setTitle]=useState(''),[texts,setTexts]=useState<[string,string,string]>(['','','']),[at,setAt]=useState(0);
 const input=useRef<HTMLInputElement>(null),boxes=useRef<(HTMLInputElement|null)[]>([]);
 const id=title.trim()?dmIds.find(i=>movies[i].title===title.trim())??dmIds.find(i=>matches(title,movies[i])):undefined;
 const ready=id!==undefined&&texts.every(Boolean);
 const put=(i:number,v:string)=>setTexts(t=>t.map((x,n)=>n===i?emojisIn(v).join(''):x) as [string,string,string]);
 const missing=id===undefined?'Pick a title first.':texts.some(t=>!t)?`Add emojis to your ${nth[texts.findIndex(t=>!t)]} text.`:'';
 return <form className="lr-own" onSubmit={e=>{e.preventDefault();if(ready)onSend(dmShareText({id:id!,texts},movies));}}>
  <div className="lr-own-title"><label htmlFor="lr-own-title">Which title?</label><MovieTitleInput id="lr-own-title" value={title} onChange={setTitle} disabled={false} inputRef={input} placeholder="Any movie or show" submitLabel="Send to a friend"/></div>
  <fieldset><legend>Your three texts</legend>
   <p>Start vague, end obvious. Up to {lorMaxEmoji} emojis each.</p>
   <div className="lr-own-texts">{texts.map((t,i)=><div key={i} data-now={i===at}>
    <label htmlFor={`lr-own-${i}`}>{i+1}<span className="sr-only">{nth[i]} text</span></label>
    <input id={`lr-own-${i}`} ref={el=>{boxes.current[i]=el;}} value={t} onFocus={()=>setAt(i)} onChange={e=>put(i,e.target.value)} placeholder={['Vague','Warmer','Obvious'][i]} autoComplete="off" spellCheck={false}/>
    <button type="button" disabled={!t} aria-label={`Delete the last emoji of your ${nth[i]} text`} onClick={()=>{put(i,emojisIn(t).slice(0,-1).join(''));setAt(i);}}><Delete size={20} aria-hidden="true"/></button>
   </div>)}</div>
   <div className="lr-palette" role="group" aria-label={`Add to your ${nth[at]} text`}>{palette.map(e=><button type="button" key={e} disabled={emojisIn(texts[at]).length>=lorMaxEmoji} onClick={()=>put(at,texts[at]+e)}>{e}</button>)}</div>
  </fieldset>
  <div className="practice-actions"><button type="submit" className="practice-primary" disabled={!ready}><Send size={18} aria-hidden="true"/>Send to a friend</button><button type="button" className="text-button" onClick={onBack}>Back</button></div>
  <p className="practice-share-note" role="status">{note||missing||'The link opens your chat. It never shows the title.'}</p>
  {fallback&&<textarea className="practice-share-text" readOnly rows={4} aria-label="Message to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}
 </form>;
}

export function LeftOnReadGame({onBack}:{onBack:()=>void}){
 const [posters,setPosters]=useState<Map<number,string>>(()=>new Map()),[bests,setBests]=useState<LorBests>(readBests),[pool,setPool]=useState<PracticePool>('mixed');
 const [dm,setDm]=useState<LorDm|null>(()=>parseDm(param(),movies,dmIds)),[challenge,setChallenge]=useState(()=>parseChallenge(param()));
 const [phase,setPhase]=useState<'setup'|'chat'|'end'|'own'>('setup'),[run,setRun]=useState<LorRun|null>(null),[shown,setShown]=useState(0);
 const [guess,setGuess]=useState(''),[hint,setHint]=useState(''),[isBest,setIsBest]=useState(false),[note,setNote]=useState(''),[fallback,setFallback]=useState('');
 const heading=useRef<HTMLHeadingElement>(null),phone=useRef<HTMLDivElement>(null),log=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null),next=useRef<HTMLButtonElement>(null),startedAt=useRef(0);
 usePrimeJuice();

 // Posters only dress up the answer, so the chat never waits for them.
 useEffect(()=>{
  let live=true;
  fetch(posterSourcesUrl).then(r=>{if(!r.ok)throw new Error('poster list');return r.json();}).then(d=>{if(live)setPosters(posterMap(buildPosterIndex(d as PosterSources),movies,allIds));}).catch(()=>{});
  return()=>{live=false;};
 },[]);
 useEffect(()=>{
  const el=phone.current;window.scrollTo({top:0});
  if(phase!=='chat'){heading.current?.focus({preventScroll:true});return;}
  // On a short screen the chat starts too low, so line it up under the header.
  if(el){const box=el.getBoundingClientRect(),top=stagePageTop({top:box.top+window.scrollY,bottom:box.bottom+window.scrollY},headerSpace,window.innerHeight);if(top)window.scrollTo({top});}
 },[phase]);

 const round=run?.rounds[run.pos],thread=useMemo(()=>round&&run?lorThread(round,movies,run.pos):[],[round,run]);
 const done=!!round&&roundDone(round),caughtUp=shown>=thread.length,typing=phase==='chat'&&!caughtUp&&thread[shown]?.from==='them';
 const target=challenge&&run?.kind==='run'&&run.seed===challenge.seed&&run.pool===challenge.pool?challenge.target:0;

 // The friend "types" before each bubble. Your own bubble lands at once.
 useEffect(()=>{
  if(phase!=='chat'||shown>=thread.length)return;
  const m=thread[shown],wait=m.from==='me'?0:reduced()?120:m.kind==='poster'?750:m.kind==='emoji'?850:620;
  const t=setTimeout(()=>{setShown(shown+1);if(m.kind==='emoji')playJuice('clue');},wait);
  return()=>clearTimeout(t);
 },[phase,shown,thread]);
 useEffect(()=>{const el=log.current;if(el)el.scrollTo({top:el.scrollHeight,behavior:reduced()?'auto':'smooth'});},[shown,typing,run?.pos,round?.helped,hint]);
 useEffect(()=>{if(done&&caughtUp)next.current?.focus({preventScroll:true});},[done,caughtUp]);
 // The dock grows with suggestions and options. Keep the newest text in view when it does.
 useEffect(()=>{
  const el=log.current;if(phase!=='chat'||!el||typeof ResizeObserver==='undefined')return;
  const watch=new ResizeObserver(()=>{el.scrollTop=el.scrollHeight;});watch.observe(el);return()=>watch.disconnect();
 },[phase]);
 // A phone keyboard covers the page instead of shrinking it, so fit the chat into what is left.
 useEffect(()=>{
  const vv=window.visualViewport;if(phase!=='chat'||!vv)return;
  const fit=()=>{
   const el=phone.current;if(!el)return;
   const squeezed=window.innerWidth<=700&&document.activeElement===input.current&&vv.height<screen.height*.68;
   el.style.height=squeezed?`${Math.max(250,Math.floor(vv.height)-12)}px`:'';
   if(squeezed)el.scrollIntoView({block:'start'});
   if(log.current)log.current.scrollTop=log.current.scrollHeight;
  };
  vv.addEventListener('resize',fit);return()=>vv.removeEventListener('resize',fit);
 },[phase]);

 function open(r:LorRun){startedAt.current=Date.now();setRun(r);setShown(0);setGuess('');setHint('');setIsBest(false);setNote('');setFallback('');setPhase('chat');playJuice('round');}
 const begin=(p:PracticePool,seed:string)=>open(startLor(p,seed,poolIndices(p,'all'),movies));
 function clearLink(){setChallenge(null);setDm(null);window.history.replaceState(null,'','?read=1');}
 function toSetup(){clearLink();setRun(null);setNote('');setFallback('');setPhase('setup');}
 function toOwn(){clearLink();setRun(null);setNote('');setFallback('');setPhase('own');}

 const typeHere=()=>{if(window.matchMedia?.('(pointer: fine)').matches)setTimeout(()=>input.current?.focus({preventScroll:true}),0);};
 /** Pays XP and the best score as soon as the last chat is decided, so leaving before the results never loses them. */
 function file(r:LorRun){
  if(r.kind!=='run'||r.pos+1<r.rounds.length||!roundDone(r.rounds[r.pos]))return;
  const points=lorTotal(r),saved=saveLorBest(readBests(),r.pool,points);
  writeBests(saved.bests);setIsBest(saved.isBest);
  awardProgress({kind:'read',id:`read:${startedAt.current}`,at:Date.now(),solves:lorSolves(r),points});
 }
 function play(p:LorPlay){
  if(!run||done||!caughtUp)return;
  const after=playLor(run,p);setRun(after);file(after);setGuess('');setHint('');
  if(p.said===null){playJuice('tick');typeHere();return;}
  if(p.hit)juice('correct',{points:lorWorth(run.rounds[run.pos])});else{juice('wrong',{target:phone.current});typeHere();}
 }
 function reply(said:string){
  if(!round||done||!caughtUp||!said.trim())return;
  const v=judge(round,said,movies,dmIds);
  if(v.kind==='hit'||v.kind==='miss'){play({said:v.title,hit:v.kind==='hit'});return;}
  setHint(v.kind==='unknown'?'Never heard of that one. Check the spelling, this try is free.':v.kind==='world'?'Right world, wrong title. This try is free.':'You already sent that one.');
  input.current?.select();
 }
 function submit(e:FormEvent){e.preventDefault();reply(guess);}
 function help(){if(run&&round&&!round.helped&&!done){setRun(helpLor(run));setHint('');playJuice('tick');}}
 function goOn(){
  if(!run||!done)return;
  if(run.pos+1<run.rounds.length){setRun(nextLor(run));setShown(0);setHint('');typeHere();return;}
  setBests(readBests());setNote('');setFallback('');setPhase('end');
  if(isBest||target>0&&lorTotal(run)>target)juice('best');else playJuice('finish');
 }
 async function send(text:string){
  setFallback('');
  try{if(typeof navigator.share==='function'){await navigator.share({text});setNote('Sent.');return;}}
  catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);setNote('Copied. Paste it into any chat.');}
  catch{setFallback(text);setNote('Copy the text below.');}
 }

 const seenTexts=round?textsSeen(round):1,worth=round?lorWorth(round):300,total=run?lorTotal(run):0;
 return <section className="practice-area lr-area" aria-labelledby="lr-title">
  <div className="practice-nav"><button type="button" className="text-button" onClick={onBack}>Back to game intro</button>{run&&<span className="practice-badge">{run.kind==='dm'?'A FRIEND’S TEXT':`LEFT ON READ · ${poolLabel(run.pool).toUpperCase()}`}</span>}</div>

  {phase==='setup'&&<div className="practice-panel lr-setup">
   <div className="lr-intro">
    <div className="lr-intro-copy">
     <h1 id="lr-title" tabIndex={-1} ref={heading}>{dm?<>You’ve got <em>a text.</em></>:<>Left on <em>read</em></>}</h1>
     <p className="practice-lede">{dm?`A friend turned a ${movies[dm.id].region==='tv'?'show':'movie'} into emojis. Name it in as few texts as you can.`:'A friend texts you a movie in emojis. Reply with the title before they run out of patience.'}</p>
     <ul className="lr-rules"><li><b>300</b>Get it off the first text</li><li><b>200</b>You needed a second one</li><li><b>100</b>Third and last text</li><li><b data-dead="true">0</b>Left on read</li></ul>
    </div>
    {dm?<div className="lr-sample" data-dm="true" aria-hidden="true"><p className="lr-emoji">{emojisIn(dm.texts[0]).map((x,i)=><span key={i}>{x}</span>)}</p><Typing/></div>
    :    <div className="lr-sample" aria-hidden="true"><p className="lr-emoji"><span>👭</span><span>🚪</span><span>💔</span></p><p className="lr-bubble" data-me="true">huh??</p><p className="lr-emoji"><span>👸</span><span>🧊</span><span>⛄</span></p><p className="lr-bubble" data-me="true">Frozen!<span className="lr-love"><Heart size={15}/></span></p></div>}
   </div>
   {dm?<div className="practice-actions"><button type="button" className="practice-primary" onClick={()=>open(startDm(dm,allIds,movies))}>Open the chat</button><button type="button" className="text-button" onClick={toSetup}>Play a full game</button></div>
   :challenge?<div className="cap-dare"><strong>Beat {num(challenge.target)} points</strong><p>A friend sent you this chat. Same {lorRunLength} titles, same emojis. {poolLabel(challenge.pool)}.</p><div className="practice-actions"><button type="button" className="practice-primary" onClick={()=>begin(challenge.pool,challenge.seed)}>Accept the challenge</button><button type="button" className="text-button" onClick={toSetup}>Start my own chat</button></div></div>:<>
    <fieldset className="practice-field"><legend>Pool</legend><div className="practice-choices">{practicePools.map(o=><button type="button" key={o.value} aria-pressed={o.value===pool} onClick={()=>setPool(o.value)}>{o.label}</button>)}</div></fieldset>
    <div className="cap-go"><button type="button" className="practice-primary" onClick={()=>begin(pool,newSeed())}>Open the chat</button><button type="button" className="practice-share lr-own-open" onClick={toOwn}><Send size={18} aria-hidden="true"/>Text your own plot</button>{bests[pool]?<span>Your best: <b>{num(bests[pool]!)}</b></span>:null}</div>
   </>}
  </div>}

  {phase==='own'&&<div className="practice-panel lr-own-panel">
   <h1 id="lr-title" tabIndex={-1} ref={heading}>Text your <em>own plot</em></h1>
   <p className="practice-lede">Turn any title into three emoji texts and send it to a friend. They play it on their phone.</p>
   <TextYourOwn onSend={t=>void send(t)} onBack={toSetup} note={note} fallback={fallback}/>
  </div>}

  {phase==='chat'&&run&&round&&<div className="lr-table" data-dm={run.kind==='dm'}>
   <h1 id="lr-title" className="sr-only">Left on Read</h1>
   <div className="lr-phone" ref={phone}>
    <div className="lr-head">
     <span className="lr-face" aria-hidden="true">🍿</span>
     <div><b>{run.kind==='dm'?'Your friend':'Movie night bestie'}</b><span data-typing={typing}>{typing?'typing…':run.kind==='dm'?'online':`Chat ${run.pos+1} of ${run.rounds.length}`}</span></div>
     <div className="lr-worth" data-done={done}><b key={done?total:worth}>{run.kind==='dm'?(done?roundPoints(round):worth):done?num(total):worth}</b><span>{done&&run.kind==='run'?'total':'points'}</span></div>
     {run.kind==='run'&&<ol className="lr-dots" aria-label="Your chats">{run.rounds.map((r,i)=>{const over=roundDone(r)&&(i<run.pos||caughtUp);return <li key={i} data-grade={over?lorGrade(r):undefined} data-now={i===run.pos}><span className="sr-only">Chat {i+1}: {over?gradeLabel[lorGrade(r)]:i===run.pos?'now':'to come'}</span></li>;})}</ol>}
    </div>
    {/* Focusable so the keyboard can scroll it. */}
    <div className="lr-log" ref={log} role="log" aria-label="Chat" tabIndex={0}>
     {run.rounds.slice(0,run.pos+1).map((r,i)=>{
      const all=i<run.pos,msgs=all?lorThread(r,movies,i):thread.slice(0,shown),over=roundDone(r)&&(all||caughtUp);
      return <div className="lr-round" key={i}>
       {run.kind==='run'&&<p className="lr-day"><span>{movies[r.id].region==='tv'?'TV show':'Movie'} {i+1}</span></p>}
       {msgs.map((m,n)=><Bubble key={n} m={m} round={r} slug={posters.get(r.id)} onForward={()=>void send(dmShareText(r,movies))}/>)}
       {over&&<p className="lr-score" data-grade={lorGrade(r)}>{solved(r)?`+${roundPoints(r)} · ${gradeLabel[lorGrade(r)]}${r.helped?', with options':''}`:'Left on read'}</p>}
      </div>;
     })}
     {typing&&<Typing/>}
    </div>
    <div className="lr-dock">
     {note&&<p className="lr-hint" role="status">{note}</p>}
     {fallback&&<textarea className="practice-share-text" readOnly rows={3} aria-label="Message to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}
     {done?(run.kind==='dm'
      ?<div className="lr-after" data-ready={caughtUp}><button type="button" ref={next} className="practice-primary" disabled={!caughtUp} onClick={toOwn}><Send size={18} aria-hidden="true"/>Text one back</button><button type="button" className="practice-share" disabled={!caughtUp} onClick={()=>{clearLink();begin('mixed',newSeed());}}>Play {lorRunLength} more</button></div>
      :<button type="button" ref={next} className="practice-primary lr-next" disabled={!caughtUp} onClick={()=>{setNote('');setFallback('');goOn();}}>{run.pos+1<run.rounds.length?'Next chat':'See my score'}<ArrowRight size={20} aria-hidden="true"/></button>)
     :<>
      {hint&&<p className="lr-hint" role="status">{hint}</p>}
      {round.helped?<div className="lr-options" role="group" aria-label="Pick a reply">{round.options.map(o=><button type="button" key={o} disabled={!caughtUp||round.plays.some(p=>p.said===movies[o].title)} onClick={()=>reply(movies[o].title)}>{movies[o].title}</button>)}</div>
      :<form className="lr-form" onSubmit={submit}><MovieTitleInput id="lr-guess" value={guess} onChange={v=>{setGuess(v);if(hint)setHint('');}} disabled={false} inputRef={input} placeholder="Reply with a title" submitLabel="Send"/><button type="submit" aria-label="Send" disabled={!caughtUp||!guess.trim()}><ArrowUp size={24} aria-hidden="true"/></button></form>}
      <div className="lr-quick">
       <button type="button" disabled={!caughtUp} onClick={()=>play({said:null})}>{seenTexts<lorTexts?<>huh?? <small>Next text</small></>:<>no clue <small>Give up</small></>}</button>
       {!round.helped&&<button type="button" disabled={!caughtUp} onClick={help}>Show options <small>Half points</small></button>}
      </div>
     </>}
    </div>
   </div>
   {run.kind==='run'&&<aside className="lr-side" aria-hidden="true">
    <div className="lr-total"><b>{num(total)}</b><span>{target?`Beat ${num(target)}`:bests[run.pool]?`Your best: ${num(bests[run.pool]!)}`:'points'}</span></div>
    <ol>{run.rounds.map((r,i)=>{const over=roundDone(r)&&(i<run.pos||caughtUp),now=i===run.pos&&!over;return <li key={i} data-grade={over?lorGrade(r):undefined} data-now={now}><i>{over||now?emojisIn(r.texts[0])[0]:'?'}</i><div><b>{over?movies[r.id].title:now?'Chatting now':`Chat ${i+1}`}</b><span>{over?gradeLabel[lorGrade(r)]:now?`Text ${seenTexts} of ${lorTexts}`:'Not yet'}</span></div>{over&&<strong>{roundPoints(r)}</strong>}</li>;})}</ol>
   </aside>}
  </div>}

  {phase==='end'&&run&&<div className="practice-panel practice-end-panel">
   <h1 id="lr-title" tabIndex={-1} ref={heading} aria-label={`${total} points.`}><CountUp value={total}/> <em>points.</em></h1>
   {isBest&&<p className="practice-newbest"><Trophy size={18} aria-hidden="true"/>New best!</p>}
   {target>0&&<p className="cap-versus" data-won={total>target}>{total>target?`Challenge beaten by ${num(total-target)} points.`:total===target?'Dead heat. Exactly the same score.':`${num(target-total)} points short of ${num(target)}.`}</p>}
   <div className="practice-stats"><div><b>{lorSolves(run)}/{run.rounds.length}</b><span>Solved</span></div><div><b>{run.rounds.filter(r=>lorGrade(r)==='c1').length}</b><span>Off one text</span></div><div><b>{num(bests[run.pool]??0)}</b><span>Personal best</span></div></div>
   <div className="practice-actions">
    <button type="button" className="practice-primary" onClick={()=>{clearLink();begin(run.pool,newSeed());}}><RotateCcw size={18} aria-hidden="true"/>New chat</button>
    <button type="button" className="practice-share" data-link={lorChallengeUrl(run)} onClick={()=>void send(lorShareText(run))}><Link2 size={18} aria-hidden="true"/>Challenge a friend</button>
    <button type="button" className="practice-share" onClick={toOwn}><Send size={18} aria-hidden="true"/>Text your own plot</button>
    <button type="button" className="text-button" onClick={toSetup}>Change pool</button>
   </div>
   <p className="practice-share-note" role="status">{note||'Your link opens the same eight chats, with your score to beat.'}</p>
   {fallback&&<textarea className="practice-share-text" readOnly rows={4} aria-label="Result text to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}
   <h2 className="cap-sub">Scroll back</h2>
   <ol className="lr-back">{run.rounds.map((r,i)=><li key={i} data-grade={lorGrade(r)}>
    <Art slug={posters.get(r.id)} title={movies[r.id].title} className="cap-thumb"/>
    <div><b>{movies[r.id].title}</b><p>{r.texts.map((t,n)=><span key={n} data-seen={n<textsSeen(r)}>{t}</span>)}</p><em>{solved(r)?`+${roundPoints(r)} · ${gradeLabel[lorGrade(r)]}`:'Left on read'}</em></div>
    <button type="button" aria-label={`Forward ${movies[r.id].title} to a friend`} onClick={()=>void send(dmShareText(r,movies))}><Forward size={20} aria-hidden="true"/></button></li>)}</ol>
   <ShareCardButton data={lorCardData(run,isBest)}/>
  </div>}
 </section>;
}

/** Landing banner for the mode. The little chat is decoration; the link text carries the meaning. */
export function LeftOnReadHomeLink({onOpen}:{onOpen:()=>void}){
 return <a href="?read=1" className="rw-tile lr-tile" onClick={e=>{if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();onOpen();}}>
  <span className="rw-tile-copy"><small>New: emoji plots</small><strong>Left on Read</strong><span>A friend texts you a movie in emojis. Name it in three.</span></span>
  <span className="lr-tile-art" aria-hidden="true"><u><i>🐀</i><i>👨‍🍳</i><i>🍲</i></u><s>I know this</s><u><i>🚢</i><i>🧊</i><i>💥</i></u></span>
 </a>;
}
