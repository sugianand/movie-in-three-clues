'use client';
import {useCallback,useEffect,useMemo,useRef,useState,type CSSProperties} from 'react';
import {createPortal} from 'react-dom';
import {Bot,Check,Lock,Pause,Play,RotateCcw,Share2,Swords,Trophy,Users,X} from 'lucide-react';
import {Art} from '@/components/cap-game';
import {usePrimeJuice} from '@/components/juice';
import {PosterPeek} from '@/components/poster-peek';
import {ShareCardButton} from '@/components/share-card-button';
import {botHurryMs,botLevels,botPlan,buildFaceoffDeck,cleanName,foCardData,foDefaults,foNameMax,foNext,foOver,foPick,foPoints,foRoundMs,foSettled,foShareText,foStage,foStorageKey,foTargets,foTimeout,foTug,foWinner,parseFoPrefs,roundsWon,startFaceoff,type FoMatch,type FoPrefs,type Side} from '@/lib/faceoff';
import {movies,activeMovieIds} from '@/lib/game';
import {juice,vibrate} from '@/lib/juice';
import {playJuice} from '@/lib/juice-sound';
import {buildPosterIndex,posterMap,posterSourcesUrl,posterUrl,type PosterSources} from '@/lib/poster-peek';
import {poolIndices,practicePools} from '@/lib/practice';
import {awardProgress} from '@/lib/progression-store';
import {newSeed} from '@/lib/rewind';

const readPrefs=()=>{try{return parseFoPrefs(localStorage.getItem(foStorageKey));}catch{return foDefaults;}};
const revealMs=3000;
/** Physical keys, laid out like the two-by-two answers, so they work on any keyboard language. */
const keyMap:readonly (readonly [string,string])[][]=[
 [['KeyQ','Q'],['KeyW','W'],['KeyA','A'],['KeyS','S']],
 [['KeyI','I'],['KeyO','O'],['KeyK','K'],['KeyL','L']],
];
const titleOf=(id:number)=>movies[id].title;
type Phase='setup'|'count'|'play'|'reveal'|'end';

/** What both players are looking at: the poster coming into focus and the clues so far. */
function Brief({match,stage,reveal,slug,names,all}:{match:FoMatch;stage:number;reveal:boolean;slug:string|undefined;names:readonly [string,string];all:boolean}){
 const round=match.deck[match.pos],result=reveal?match.log[match.pos]:undefined;
 return <div className="fo-brief" data-poster={!!slug}>
  {slug&&<div className="fo-poster"><PosterPeek key={slug} slug={slug} stage={stage} revealed={reveal} title={titleOf(round.id)}/></div>}
  {result?<div className="fo-answer" key="answer"><small>It was</small><strong>{titleOf(round.id)}</strong><span data-side={result.winner??undefined}>{result.winner===null?'Nobody got it':`${names[result.winner]} +${result.points}`}</span></div>
  :<ol className="fo-clues" key={match.pos}>{round.clues.map((c,i)=>i<=stage&&(all||i===stage)?<li key={i} value={i+1}><b>{foPoints[i]}</b><p>{c}</p></li>:null)}</ol>}
 </div>;
}

export function FaceoffGame({onBack}:{onBack:()=>void}){
 const [posters,setPosters]=useState<Map<number,string>|null>(null),[prefs,setPrefs]=useState<FoPrefs>(readPrefs);
 const [phase,setPhase]=useState<Phase>('setup'),[match,setMatch]=useState<FoMatch|null>(null),[count,setCount]=useState(3);
 const [stage,setStage]=useState(0),[paused,setPaused]=useState(false),[wins,setWins]=useState<[number,number]>([0,0]),[say,setSay]=useState(''),[note,setNote]=useState(''),[fallback,setFallback]=useState('');
 const heading=useRef<HTMLHeadingElement>(null),arena=useRef<HTMLDivElement>(null),bar=useRef<HTMLElement>(null),resume=useRef<HTMLButtonElement>(null);
 const matchRef=useRef<FoMatch|null>(null),elapsed=useRef(0),seed=useRef(''),hurryAt=useRef(Infinity),stageRef=useRef(0);
 const solo=prefs.rival!=='friend',bot=botLevels.find(b=>b.value===prefs.rival);
 const names=useMemo<[string,string]>(()=>[prefs.names[0].trim()||(solo?'You':'Player 1'),solo?`${bot?.label} Bot`:prefs.names[1].trim()||'Player 2'],[prefs.names,solo,bot]);
 usePrimeJuice();

 useEffect(()=>{
  let live=true;
  // The game still works on clues alone, so a failed list just means no pictures.
  fetch(posterSourcesUrl).then(r=>{if(!r.ok)throw new Error('poster list');return r.json();}).then(d=>{if(live)setPosters(posterMap(buildPosterIndex(d as PosterSources),movies,activeMovieIds));}).catch(()=>{if(live)setPosters(new Map());});
  return()=>{live=false;};
 },[]);
 useEffect(()=>{try{localStorage.setItem(foStorageKey,JSON.stringify(prefs));}catch{}},[prefs]);
 const inArena=phase==='count'||phase==='play'||phase==='reveal';
 const screen=inArena?'arena':phase;
 useEffect(()=>{if(screen!=='arena'){window.scrollTo({top:0});heading.current?.focus({preventScroll:true});}},[screen]);

 // The arena covers the page, so everything behind it is switched off for the keyboard and screen readers.
 useEffect(()=>{
  if(!inArena)return;
  const el=arena.current,others=[...document.body.children].filter((c):c is HTMLElement=>c instanceof HTMLElement&&c!==el&&!c.inert),scroll=document.documentElement.style.overflow;
  others.forEach(c=>{c.inert=true;});document.documentElement.style.overflow='hidden';el?.focus({preventScroll:true});
  return()=>{others.forEach(c=>{c.inert=false;});document.documentElement.style.overflow=scroll;};
 },[inArena]);
 useEffect(()=>{if(paused)resume.current?.focus();},[paused]);

 const put=(m:FoMatch)=>{matchRef.current=m;setMatch(m);};
 const stageTo=(s:number)=>{stageRef.current=s;setStage(s);};
 const readOut=(m:FoMatch,s:number)=>{const r=m.deck[m.pos];return `Clue ${s+1}, ${foPoints[s]} points: ${r.clues[s]}${s?'':` Options: ${r.options.map(titleOf).join(', ')}.`}`;};
 function begin(){
  const s=newSeed(),ids=poolIndices(prefs.pool,'all',posters?.size?i=>posters.has(i):undefined);
  seed.current=s;elapsed.current=0;hurryAt.current=Infinity;stageTo(0);
  put(startFaceoff(buildFaceoffDeck(ids,movies,s),prefs.target));
  setCount(3);setPaused(false);setNote('');setFallback('');setPhase('count');setSay('Get ready. First right answer takes the round.');playJuice('tick');
 }
 function quit(){setPaused(false);setMatch(null);matchRef.current=null;setPhase('setup');}

 useEffect(()=>{
  if(phase!=='count'||paused)return;
  const t=setTimeout(()=>{
   if(count>1){setCount(count-1);playJuice('tick');return;}
   playJuice('round');setPhase('play');if(matchRef.current)setSay(readOut(matchRef.current,0));
  },750);
  return()=>clearTimeout(t);
 },[phase,count,paused]);

 const land=useCallback((m:FoMatch)=>{
  matchRef.current=m;setMatch(m);
  if(!foSettled(m))return;
  const r=m.log[m.pos];setPhase('reveal');
  setSay(`${r.winner===null?'Nobody got it.':`${names[r.winner]} gets ${r.points}.`} It was ${titleOf(r.round.id)}. ${names[0]} ${m.scores[0]}, ${names[1]} ${m.scores[1]}.`);
  if(r.winner===null)playJuice('reveal');
  else{vibrate('correct');playJuice(solo&&r.winner===1?'reveal':'correct');}
 },[names,solo]);
 const pick=useCallback((side:Side,option:number)=>{
  const m=matchRef.current;if(!m||phase!=='play'||paused)return;
  // Scored on the clue that is on screen, so nobody loses points to a clue they haven't seen.
  const next=foPick(m,side,option,stageRef.current);if(next===m)return;
  if(option!==m.deck[m.pos].id&&!(solo&&side===1)){
   playJuice('wrong');vibrate('wrong');
   if(solo)hurryAt.current=elapsed.current+botHurryMs;
  }
  if(!foSettled(next))setSay(`${names[side]} is locked out.`);
  land(next);
 },[phase,paused,solo,names,land]);

 // The round clock only runs while the round is on screen: pausing or leaving the tab stops it.
 useEffect(()=>{
  if(phase!=='play'||paused)return;
  let last=performance.now();
  const plan=solo&&matchRef.current?botPlan(matchRef.current.deck[matchRef.current.pos],prefs.rival as 'chill',seed.current):null;
  const tick=()=>{
   const now=performance.now(),m=matchRef.current;elapsed.current+=now-last;last=now;if(!m)return;
   if(bar.current)bar.current.style.transform=`scaleX(${Math.max(0,1-elapsed.current/foRoundMs)})`;
   if(elapsed.current>=foRoundMs){land(foTimeout(m));return;}
   const s=foStage(elapsed.current);
   if(s!==stageRef.current){stageTo(s);playJuice('clue');setSay(readOut(m,s));}
   if(plan&&m.picks[1]===null&&elapsed.current>=Math.min(plan.at,hurryAt.current))pick(1,plan.option);
  };
  const id=setInterval(tick,60);return()=>clearInterval(id);
 },[phase,paused,solo,prefs.rival,land,pick]);
 useEffect(()=>{
  if(!inArena)return;
  const hide=()=>{if(document.hidden)setPaused(true);};
  document.addEventListener('visibilitychange',hide);return()=>document.removeEventListener('visibilitychange',hide);
 },[inArena]);

 useEffect(()=>{
  if(phase!=='reveal'||paused)return;
  const t=setTimeout(()=>{
   const m=matchRef.current;if(!m)return;
   if(foOver(m)){
    const w=foWinner(m);setPhase('end');
    if(w!==null)setWins(v=>w===0?[v[0]+1,v[1]]:[v[0],v[1]+1]);
    if(solo&&w===1)playJuice('finish');else juice('win');
    awardProgress({kind:'faceoff',id:`faceoff:${seed.current}`,at:Date.now(),won:solo&&w===0,solves:roundsWon(m,0)});
    return;
   }
   const next=foNext(m);elapsed.current=0;hurryAt.current=Infinity;stageTo(0);put(next);setPhase('play');setSay(readOut(next,0));playJuice('round');
  },revealMs);
  return()=>clearTimeout(t);
 },[phase,paused,solo]);
 useEffect(()=>{if(match&&posters)for(const r of match.deck.slice(match.pos+1,match.pos+3)){const slug=posters.get(r.id);if(slug)new Image().src=posterUrl(slug);}},[match,posters]);

 useEffect(()=>{
  if(!inArena)return;
  const key=(e:KeyboardEvent)=>{
   if(e.repeat||e.metaKey||e.ctrlKey||e.altKey)return;
   if(e.key==='Escape'){e.preventDefault();setPaused(p=>!p);return;}
   const m=matchRef.current;if(!m)return;
   for(const side of [0,1] as const){
    if(solo&&side===1)continue;
    const i=keyMap[side].findIndex(([code])=>code===e.code),n=solo?['Digit1','Digit2','Digit3','Digit4'].indexOf(e.code):-1,at=i>=0?i:n;
    if(at>=0){e.preventDefault();pick(side,m.deck[m.pos].options[at]);return;}
   }
  };
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[inArena,solo,pick]);

 async function send(text:string){
  setFallback('');
  try{if(typeof navigator.share==='function'){await navigator.share({text});setNote('Shared.');return;}}
  catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);setNote('Copied. Paste it anywhere.');}
  catch{setFallback(text);setNote('Copy the text below.');}
 }

 const set=<K extends keyof FoPrefs>(k:K,v:FoPrefs[K])=>setPrefs(p=>({...p,[k]:v}));
 const round=match?.deck[match.pos],reveal=phase==='reveal',result=reveal&&match?match.log[match.pos]:undefined,slug=round?posters?.get(round.id):undefined;

 function half(side:Side){
  if(!match||!round)return null;
  const mine=match.picks[side],locked=mine!==null&&mine!==round.id,won=result?.winner===side,isBot=solo&&side===1;
  return <section className="fo-half" data-side={side} data-bot={isBot} data-locked={locked&&!reveal} data-won={won} data-lost={reveal&&!won} aria-label={names[side]}>
   <div className="fo-who"><span className="fo-name">{isBot&&<Bot size={20} aria-hidden="true"/>}{names[side]}</span><b className="fo-score" key={match.scores[side]}>{match.scores[side].toLocaleString('en-US')}</b></div>
   {isBot?<div className="fo-bot" aria-hidden="true"><Bot strokeWidth={1.6}/><p>{won?'Too easy.':reveal?'Lucky.':locked?'Locked out':phase==='count'?'Booting up':'Thinking…'}</p></div>:<>
    {/* Phones: each player gets their own copy, the right way up. Wide screens share the one in the middle. */}
    <div className="fo-own" aria-hidden={side===1}><Brief match={match} stage={stage} reveal={reveal} slug={slug} names={names} all={solo}/></div>
    <div className="fo-options">{round.options.map((o,i)=><button type="button" key={`${match.pos}-${o}`} className="fo-option" data-long={titleOf(o).length>26} data-state={reveal?(o===round.id?'right':o===mine?'wrong':'off'):o===mine?'wrong':''}
      disabled={phase!=='play'||mine!==null} onPointerDown={e=>{if(e.button===0){e.preventDefault();pick(side,o);}}} onClick={e=>{if(e.detail===0)pick(side,o);}}>
      <kbd aria-hidden="true">{keyMap[side][i][1]}</kbd><span>{titleOf(o)}</span>{reveal&&o===round.id?<Check size={20} aria-label="Right answer"/>:o===mine&&mine!==round.id?<X size={20} aria-label="Wrong"/>:null}</button>)}
     {locked&&!reveal&&<p className="fo-locked"><Lock size={20} aria-hidden="true"/>Locked out</p>}
    </div></>}
   {won&&<b className="fo-pop" aria-hidden="true">+{result?.points}</b>}
   {phase==='count'&&!isBot&&<div className="fo-count" aria-hidden="true"><b key={count}>{count}</b></div>}
  </section>;
 }

 const w=match?foWinner(match):null;
 return <section className="practice-area fo-area" aria-labelledby="fo-title">
  <div className="practice-nav"><button type="button" className="text-button" onClick={onBack}>Back to game intro</button>{phase==='end'&&<span className="practice-badge">FACE-OFF</span>}</div>

  {phase==='setup'&&<div className="practice-panel fo-setup">
   <div className="fo-intro">
    <div>
     <h1 id="fo-title" tabIndex={-1} ref={heading}>Face-<em>Off</em></h1>
     <p className="practice-lede">Two players, one screen. Read the same clues and tap the title before they do. Tap wrong and you’re locked out of the round.</p>
    </div>
    <div className="fo-phone" aria-hidden="true"><span data-side="1"><i/><i/><i/><i/></span><b>VS</b><span data-side="0"><i/><i/><i/><i/></span></div>
   </div>
   <fieldset className="practice-field"><legend>Against</legend><div className="fo-rivals">
    <button type="button" aria-pressed={!solo} onClick={()=>{set('rival','friend');setWins([0,0]);}}><Users size={24} aria-hidden="true"/><span><b>A friend</b><small>Same screen, right now</small></span></button>
    <button type="button" aria-pressed={solo} onClick={()=>{if(!solo){set('rival','sharp');setWins([0,0]);}}}><Bot size={24} aria-hidden="true"/><span><b>The bot</b><small>Nobody around? Train here</small></span></button>
   </div></fieldset>
   {solo?<fieldset className="practice-field"><legend>Bot level</legend><div className="practice-choices">{botLevels.map(b=><button type="button" key={b.value} aria-pressed={b.value===prefs.rival} onClick={()=>{set('rival',b.value);setWins([0,0]);}}>{b.label}</button>)}</div></fieldset>
   :<><div className="fo-names">{([0,1] as const).map(s=><label key={s} data-side={s}><span>Player {s+1} name</span><input type="text" maxLength={foNameMax} placeholder={`Player ${s+1}`} autoComplete="off" value={prefs.names[s]} onChange={e=>{const v=cleanName(e.target.value);set('names',s===0?[v,prefs.names[1]]:[prefs.names[0],v]);setWins([0,0]);}}/></label>)}</div>
    <p className="fo-tip"><span className="fo-tip-touch">Lay the phone flat between you. The far half is flipped for player 2.</span><span className="fo-tip-keys">Player 1 plays with Q W A S, player 2 with I O K L. Tapping works too.</span></p></>}
   <div className="fo-pair">
    <fieldset className="practice-field"><legend>First to</legend><div className="practice-choices">{foTargets.map(t=><button type="button" key={t.value} aria-pressed={t.value===prefs.target} onClick={()=>set('target',t.value)}>{t.hint}</button>)}</div></fieldset>
    <fieldset className="practice-field"><legend>Pool</legend><div className="practice-choices">{practicePools.map(o=><button type="button" key={o.value} aria-pressed={o.value===prefs.pool} onClick={()=>set('pool',o.value)}>{o.label}</button>)}</div></fieldset>
   </div>
   <button type="button" className="practice-primary fo-start" disabled={!posters} onClick={begin}><Swords size={20} aria-hidden="true"/>{posters?'Start the face-off':'Loading posters…'}</button>
  </div>}

  {inArena&&match&&round&&createPortal(<div ref={arena} className="fo-arena" role="dialog" aria-modal="true" aria-label="Face-Off match" tabIndex={-1} data-solo={solo} data-paused={paused} style={{'--tug':foTug(match)} as CSSProperties}>
   <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{say}</p>
   <div className="fo-turf" aria-hidden="true"><i data-side="1"/><i data-side="0"/><u/></div>
   <div className="fo-board" inert={paused}>
    {half(1)}
    <div className="fo-mid">
     <div className="fo-shared"><Brief match={match} stage={stage} reveal={reveal} slug={slug} names={names} all/></div>
     <div className="fo-strip">
      <span className="fo-worth" data-live={phase==='play'} aria-hidden="true"><b key={stage}>{foPoints[stage]}</b></span>
      <div className="fo-bar" aria-hidden="true"><i ref={el=>{bar.current=el;}} data-stage={stage}/><s/><s/></div>
      <span className="fo-goal">First to {match.target.toLocaleString('en-US')}</span>
      <button type="button" className="fo-pause" aria-label="Pause" onClick={()=>setPaused(true)}><Pause size={20} aria-hidden="true"/></button>
     </div>
    </div>
    {half(0)}
   </div>
   {paused&&<div className="fo-paused"><div><h2>Paused</h2><p>{names[0]} {match.scores[0]}, {names[1]} {match.scores[1]}</p><button ref={resume} type="button" className="practice-primary" onClick={()=>{setPaused(false);arena.current?.focus();}}><Play size={18} aria-hidden="true"/>Resume</button><button type="button" className="fo-quit" onClick={quit}>End match</button></div></div>}
  </div>,document.body)}

  {phase==='end'&&match&&<div className="practice-panel practice-end-panel fo-end" data-winner={w??'draw'}>
   <h1 id="fo-title" tabIndex={-1} ref={heading}>{w===null?<>Dead <em>even.</em></>:solo?(w===0?<>You <em>win.</em></>:<>Bot <em>wins.</em></>):<>{names[w]} <em>wins.</em></>}</h1>
   <div className="fo-final">{([0,1] as const).map(s=><div key={s} data-side={s} data-won={w===s}><span>{names[s]}{w===s&&<Trophy size={18} aria-label="winner"/>}</span><b>{match.scores[s].toLocaleString('en-US')}</b><small>{roundsWon(match,s)} of {match.log.length} rounds</small></div>)}</div>
   {wins[0]+wins[1]>1&&<p className="fo-tally">Today’s tally: <b>{names[0]} {wins[0]}</b> to <b>{wins[1]} {names[1]}</b></p>}
   <div className="practice-actions">
    <button type="button" className="practice-primary" onClick={begin}><RotateCcw size={18} aria-hidden="true"/>Rematch</button>
    <button type="button" className="practice-share" onClick={()=>void send(foShareText(match,names))}><Share2 size={18} aria-hidden="true"/>Share result</button>
    <button type="button" className="text-button" onClick={quit}>Change setup</button>
   </div>
   <p className="practice-share-note" role="status">{note}</p>
   {fallback&&<textarea className="practice-share-text" readOnly rows={4} aria-label="Result text to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}
   <h2 className="cap-sub">Round by round</h2>
   <ol className="fo-log">{match.log.map((r,i)=><li key={i} data-side={r.winner??undefined}><Art slug={posters?.get(r.round.id)} title={titleOf(r.round.id)} className="cap-thumb"/><div><b>{titleOf(r.round.id)}</b><p>{r.winner===null?'Nobody got it':`${names[r.winner]} on clue ${r.clue}`}</p></div><strong>{r.points?`+${r.points}`:'0'}</strong></li>)}</ol>
   <ShareCardButton data={foCardData(match,names)}/>
  </div>}
 </section>;
}

/** Landing tile for the mode. */
export function FaceoffHomeLink({onOpen}:{onOpen:()=>void}){
 return <a href="?faceoff=1" className="rw-tile fo-tile" onClick={e=>{if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();onOpen();}}>
  <span className="fo-phone" aria-hidden="true"><span data-side="1"><i/><i/><i/><i/></span><b>VS</b><span data-side="0"><i/><i/><i/><i/></span></span>
  <span className="rw-tile-copy"><small>New · 2 players</small><strong>Face-Off</strong><span>One screen, two players. First to tap it takes it.</span></span>
 </a>;
}
