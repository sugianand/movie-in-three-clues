'use client';
import {useCallback,useEffect,useMemo,useRef,useState,type CSSProperties} from 'react';
import {createPortal} from 'react-dom';
import {Bomb as BombIcon,Bot,Heart,HeartCrack,Pause,Play,Plus,RotateCcw,Share2,Users,X} from 'lucide-react';
import {Art} from '@/components/cap-game';
import {Mascot} from '@/components/end-credits';
import {FuseBomb} from '@/components/fuse-bomb';
import {usePrimeJuice} from '@/components/juice';
import {ShareCardButton} from '@/components/share-card-button';
import {creditsOf} from '@/lib/directors-cut';
import {botTaps,burn,cleanName,dawdle,fuAwards,fuBotNames,fuCardData,fuDefaults,fuFaces,fuFuses,fuLevels,fuMaxPlayers,fuMinPlayers,fuMissLockMs,fuMissMs,fuNameMax,fuNeeds,fuOver,fuPlace,fuseDealer,fuShareText,fuStandings,fuStorageKey,fuTricks,moodOf,nextBomb,parseFuPrefs,settleTrick,startFuse,tapPoster,tickMs,withResult,type FuGame,type FuPrefs,type FuQuestion} from '@/lib/fuse';
import {activeMovieIds,movies} from '@/lib/game';
import {juice,vibrate} from '@/lib/juice';
import {playFuse,playJuice} from '@/lib/juice-sound';
import {buildPosterIndex,posterMap,posterSourcesUrl,posterUrl,type PosterSources} from '@/lib/poster-peek';
import {poolIndices,practicePools,type PracticePool} from '@/lib/practice';
import {awardProgress} from '@/lib/progression-store';
import {newSeed} from '@/lib/rewind';

const readPrefs=():FuPrefs=>{try{return parseFuPrefs(localStorage.getItem(fuStorageKey));}catch{return fuDefaults;}};
const reduced=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const buzz=(p:number|number[])=>{try{navigator.vibrate?.(p);}catch{}};
const titleOf=(id:number)=>movies[id].title;
const vars=(v:Record<string,string|number>)=>v as CSSProperties;
const active=new Set(activeMovieIds);
const start6=[0,1,2,3,4,5];
/** Handing the phone over is free for this long. After that the fuse burns while you stall. */
const graceMs=2600;

function dealerFor(posters:Map<number,string>,pool:PracticePool,seed:string){
 const all=[...posters.keys()].filter(i=>(pool==='mixed'?movies[i].region!=='tv':movies[i].region===pool)&&(active.has(i)||!!creditsOf(movies[i])));
 return fuseDealer(poolIndices(pool,'all',i=>posters.has(i)),all,movies,seed);
}

const Hearts=({n,of,broke}:{n:number;of:number;broke?:boolean})=><span className="fz-hearts" role="img" aria-label={`${n} of ${of} lives left`}>{Array.from({length:of},(_,i)=>i===n&&broke?<HeartCrack key={i} data-state="broke"/>:<Heart key={i} data-state={i<n?'full':'gone'}/>)}<b aria-hidden="true">{n}</b></span>;

type Phase='setup'|'hand'|'play'|'boom'|'end';

export function ShortFuse({onBack}:{onBack:()=>void}){
 const [posters,setPosters]=useState<Map<number,string>|null>(null),[prefs,setPrefs]=useState<FuPrefs>(readPrefs);
 const [phase,setPhase]=useState<Phase>('setup'),[game,setGame]=useState<FuGame|null>(null),[question,setQuestion]=useState<FuQuestion|null>(null);
 const [mood,setMood]=useState<0|1|2>(0),[paused,setPaused]=useState(false),[seats,setSeats]=useState(start6),[locked,setLocked]=useState(false),[say,setSay]=useState(''),[note,setNote]=useState(''),[fallback,setFallback]=useState('');
 const heading=useRef<HTMLHeadingElement>(null),arena=useRef<HTMLDivElement>(null),bomb=useRef<HTMLSpanElement>(null),go=useRef<HTMLButtonElement>(null),resume=useRef<HTMLButtonElement>(null);
 const ref=useRef<FuGame|null>(null),deal=useRef<((n:number)=>FuQuestion)|null>(null),q=useRef<FuQuestion|null>(null),shownAt=useRef(0),lockTill=useRef(0);
 usePrimeJuice();

 useEffect(()=>{
  let live=true;
  fetch(posterSourcesUrl).then(r=>{if(!r.ok)throw new Error('poster list');return r.json();}).then(d=>{if(live)setPosters(posterMap(buildPosterIndex(d as PosterSources),movies,movies.keys()));}).catch(()=>{if(live)setPosters(new Map());});
  return()=>{live=false;};
 },[]);
 useEffect(()=>{try{localStorage.setItem(fuStorageKey,JSON.stringify(prefs));}catch{}},[prefs]);
 const inArena=phase==='hand'||phase==='play'||phase==='boom',screen=inArena?'arena':phase;
 useEffect(()=>{if(screen!=='arena'){window.scrollTo({top:0});heading.current?.focus({preventScroll:true});}},[screen]);
 // The arena covers the page, so everything behind it is switched off for the keyboard and screen readers.
 useEffect(()=>{
  if(!inArena)return;
  const el=arena.current,others=[...document.body.children].filter((c):c is HTMLElement=>c instanceof HTMLElement&&c!==el&&!c.inert),scroll=document.documentElement.style.overflow;
  others.forEach(c=>{c.inert=true;});document.documentElement.style.overflow='hidden';el?.focus({preventScroll:true});
  return()=>{others.forEach(c=>{c.inert=false;});document.documentElement.style.overflow=scroll;};
 },[inArena]);
 useEffect(()=>{if(paused)resume.current?.focus();else if(phase==='hand'||phase==='boom')go.current?.focus({preventScroll:true});else if(phase==='play')arena.current?.focus({preventScroll:true});},[paused,phase,game?.turn]);

 const put=(g:FuGame)=>{ref.current=g;setGame(g);setMood(moodOf(g));};
 /** Puts the next question under the bomb and shows who gets it. */
 const hand=useCallback((g:FuGame)=>{
  const next=deal.current!(g.turn),set=settleTrick(g,next,reduced());
  q.current=next;setQuestion(next);setSeats(start6);setLocked(false);lockTill.current=0;shownAt.current=performance.now();put(set);setPhase('hand');
  const p=set.players[set.holder];setSay(`${set.solo?p.bot?`${p.name} has the bomb.`:'You have the bomb.':`Pass the bomb to ${p.name}.`}${set.trick?` ${fuTricks[set.trick].name}.`:''}`);
 },[]);
 function begin(){
  if(!posters?.size)return;
  const seed=newSeed();deal.current=dealerFor(posters,prefs.pool,seed);
  const names=prefs.solo?['You',...fuBotNames]:prefs.names.map((n,i)=>n.trim()||`Player ${i+1}`);
  setPaused(false);setNote('');setFallback('');playJuice('round');
  hand(startFuse({seed,names,fuse:prefs.fuse,lives:prefs.lives,solo:prefs.solo}));
 }
 function quit(){setPaused(false);setGame(null);ref.current=null;setPhase('setup');}
 /** The new holder has the phone. Posters up, fuse on. */
 const grab=useCallback((early=false)=>{
  const g=ref.current,next=q.current;if(!g||!next)return;
  if(!early&&performance.now()-shownAt.current<450)return; // a double tap on the last poster must not start the next player's turn
  put({...g,held:0});setPhase('play');
  setSay(`${next.lead} ${next.rule}. ${fuNeeds(g,next)>1?'Find both. ':''}${next.options.map((o,i)=>`${i+1}, ${titleOf(o)}`).join('. ')}.`);
 },[]);
 const blow=useCallback((g:FuGame)=>{
  put(g);setPhase('boom');playFuse('boom');buzz([120,40,260]);shownAt.current=performance.now();
  const p=g.players[g.holder];setSay(`Boom. ${g.solo&&!p.bot?'You':p.name} blew up. ${p.lives>0?`${p.lives} ${p.lives===1?'life':'lives'} left.`:'Out of the game.'}`);
 },[]);
 const tap=useCallback((id:number,bot=false)=>{
  const g=ref.current,now=q.current;if(!g||!now||performance.now()<lockTill.current&&!bot||g.players[g.holder].bot!==bot)return;
  const {game:next,result}=tapPoster(g,now,id);if(result==='none')return;
  if(result==='miss'){put(next);lockTill.current=performance.now()+fuMissLockMs;setLocked(true);setTimeout(()=>setLocked(false),fuMissLockMs);playJuice('wrong');if(!bot)vibrate('wrong');setSay(`${titleOf(id)} is wrong. ${fuMissMs/1000} seconds off the fuse.`);return;}
  if(result==='half'){put(next);playJuice('clue');setSay('One more.');return;}
  playFuse('pass');if(!bot)vibrate('correct');hand(next);
 },[hand]);
 const onward=useCallback(()=>{
  const g=ref.current;if(!g||performance.now()-shownAt.current<500)return;
  if(!fuOver(g)){playJuice('round');hand(nextBomb(g));return;}
  const won=fuStandings(g)[0]===0;setPhase('end');
  if(g.solo){setPrefs(p=>withResult(p,won));if(won)juice('win');else playJuice('finish');}else juice('win');
  awardProgress({kind:'fuse',id:`fuse:${g.seed}`,at:Date.now(),won:g.solo&&won,solves:g.solo?g.players[0].passes:Math.ceil(g.players.reduce((n,p)=>n+p.passes,0)/g.players.length)});
 },[hand]);

 const turn=game?.turn??-1,holder=game?game.players[game.holder]:null,isBot=!!holder?.bot,trick=game?.trick??null,fresh=!!game&&game.roundPasses===0;
 // Against the bots nobody passes a phone, so the hand-over is just a beat to see who has it.
 useEffect(()=>{
  if(phase!=='hand'||paused)return;
  if(game?.solo){const t=setTimeout(()=>grab(true),isBot?650:fresh||trick?1700:1000);return()=>clearTimeout(t);}
  if(fresh)return; // a new bomb waits to be lit
  let last=performance.now(),waited=0;
  const id=setInterval(()=>{const now=performance.now(),g=ref.current,ms=now-last;last=now;waited+=ms;if(g&&waited>graceMs)ref.current=dawdle(g,ms);},100);
  return()=>clearInterval(id);
 },[phase,paused,turn,game?.solo,isBot,fresh,trick,grab]);

 // The clock: burns the fuse, ticks, and plays the bots. Pausing or leaving the tab stops all of it.
 useEffect(()=>{
  if(phase!=='play'||paused)return;
  const g0=ref.current,now0=q.current;if(!g0||!now0)return;
  const plan=isBot?botTaps(g0,now0,prefs.level).filter(t=>!g0.crossed.includes(t.id)&&!g0.found.includes(t.id)):[];
  let last=performance.now(),next=0,tock=false;
  const id=setInterval(()=>{
   const now=performance.now(),g=ref.current;if(!g)return;
   const after=burn(g,now-last);last=now;ref.current=after;
   if(after.blown){blow(after);return;}
   const m=moodOf(after);setMood(m);
   if(now>=next){next=now+tickMs(after);tock=!tock;playFuse(tock?'tick':'tock',m);if(m===2&&!isBot)buzz(12);
    if(!reduced())bomb.current?.animate([{transform:`scale(${1.05+m*.035}) rotate(${(tock?1:-1)*(1+m*2)}deg)`},{transform:'none'}],{duration:Math.min(260,tickMs(after)),easing:'ease-out'});}
   if(plan.length&&after.held>=plan[0].at)tap(plan.shift()!.id,true);
  },50);
  return()=>clearInterval(id);
 },[phase,paused,turn,isBot,prefs.level,blow,tap]);
 // Musical chairs: two pairs of posters trade seats every so often.
 useEffect(()=>{
  if(phase!=='play'||paused||trick!=='swap')return;
  const id=setInterval(()=>setSeats(s=>{const a=[0,1,2,3,4,5].sort(()=>Math.random()-.5),n=[...s];[n[a[0]],n[a[1]]]=[n[a[1]],n[a[0]]];[n[a[2]],n[a[3]]]=[n[a[3]],n[a[2]]];return n;}),1500);
  return()=>clearInterval(id);
 },[phase,paused,trick,turn]);
 useEffect(()=>{
  if(!inArena)return;
  const hide=()=>{if(document.hidden&&phase!=='boom')setPaused(true);};
  document.addEventListener('visibilitychange',hide);return()=>document.removeEventListener('visibilitychange',hide);
 },[inArena,phase]);
 useEffect(()=>{if(inArena&&deal.current&&posters)for(const o of deal.current(turn+1).options){const s=posters.get(o);if(s)new Image().src=posterUrl(s);}},[inArena,turn,posters]);
 useEffect(()=>{
  if(!inArena)return;
  const key=(e:KeyboardEvent)=>{
   if(e.repeat||e.metaKey||e.ctrlKey||e.altKey)return;
   if(e.key==='Escape'){e.preventDefault();if(phase!=='boom')setPaused(p=>!p);return;}
   const at=/^(?:Digit|Numpad)([1-6])$/.exec(e.code);
   if(at&&phase==='play'&&!paused&&q.current){e.preventDefault();tap(q.current.options[seats.indexOf(Number(at[1])-1)]);}
  };
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[inArena,phase,paused,seats,tap]);

 async function send(text:string){
  setFallback('');
  try{if(typeof navigator.share==='function'){await navigator.share({text});setNote('Shared.');return;}}
  catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);setNote('Copied. Paste it anywhere.');}
  catch{setFallback(text);setNote('Copy the text below.');}
 }
 const set=<K extends keyof FuPrefs>(k:K,v:FuPrefs[K])=>setPrefs(p=>({...p,[k]:v}));
 const rename=(i:number,v:string)=>set('names',prefs.names.map((n,k)=>k===i?cleanName(v):n));
 const order=useMemo(()=>game&&phase==='end'?fuStandings(game):[],[game,phase]);
 const you=(i:number)=>game?.solo&&i===0;
 const face=(i:number)=>fuFaces[game!.players[i].face];
 const needs=game&&question?fuNeeds(game,question):1,out=!!holder&&holder.lives<=0;

 return <section className="practice-area fz-area" aria-labelledby="fz-title">
  <div className="practice-nav"><button type="button" className="text-button" onClick={onBack}>Back to game intro</button>{phase==='end'&&<span className="practice-badge">SHORT FUSE</span>}</div>

  {phase==='setup'&&<div className="practice-panel fz-setup">
   <div className="fz-intro">
    <div>
     <h1 id="fz-title" tabIndex={-1} ref={heading}>Short <em>Fuse</em></h1>
     <p className="practice-lede">One phone, one lit bomb. Tap a poster that fits and pass it on. Nobody knows how long the fuse is, and whoever is holding it when it blows loses a life.</p>
    </div>
    <span className="fz-hero" aria-hidden="true"><FuseBomb mood={1}/></span>
   </div>
   <ul className="fz-rules">
    <li><b>2 fit</b><span>Six posters, two right answers. Tap either one.</span></li>
    <li data-tone="bad"><b>-3s</b><span>A wrong tap burns three seconds of fuse.</span></li>
    <li data-tone="fun"><b>Fast?</b><span>Pass inside 3.5 seconds and the next player gets a dirty trick.</span></li>
   </ul>
   <fieldset className="practice-field"><legend>Who’s in</legend><div className="fo-rivals">
    <button type="button" aria-pressed={!prefs.solo} onClick={()=>set('solo',false)}><Users size={24} aria-hidden="true"/><span><b>Friends</b><small>2 to 8, pass one phone round</small></span></button>
    <button type="button" aria-pressed={prefs.solo} onClick={()=>set('solo',true)}><Bot size={24} aria-hidden="true"/><span><b>Three bots</b><small>{prefs.streak>0?`You’re on ${prefs.streak} in a row`:prefs.best>0?`Best run: ${prefs.best} in a row`:'Just you against the table'}</small></span></button>
   </div></fieldset>
   {prefs.solo?<fieldset className="practice-field"><legend>Bots</legend><div className="practice-choices">{fuLevels.map(l=><button type="button" key={l.value} aria-pressed={l.value===prefs.level} onClick={()=>set('level',l.value)}>{l.label}</button>)}</div></fieldset>
   :<fieldset className="practice-field"><legend>Players, in passing order</legend><ul className="fz-names">
    {prefs.names.map((n,i)=><li key={i} style={vars({'--me':fuFaces[i].color})}><span><Mascot id={fuFaces[i].role}/></span><input type="text" aria-label={`Player ${i+1} name`} maxLength={fuNameMax} placeholder={`Player ${i+1}`} autoComplete="off" value={n} onChange={e=>rename(i,e.target.value)}/>
     {prefs.names.length>fuMinPlayers&&<button type="button" aria-label={`Remove ${n.trim()||`player ${i+1}`}`} onClick={()=>set('names',prefs.names.filter((_,k)=>k!==i))}><X size={20} aria-hidden="true"/></button>}</li>)}
    {prefs.names.length<fuMaxPlayers&&<li className="fz-add"><button type="button" onClick={()=>set('names',[...prefs.names,''])}><Plus size={20} aria-hidden="true"/>Add player</button></li>}
   </ul></fieldset>}
   <div className="fz-trio">
    <fieldset className="practice-field"><legend>Lives</legend><div className="practice-choices">{[1,2,3].map(n=><button type="button" key={n} aria-pressed={n===prefs.lives} onClick={()=>set('lives',n)}>{n}</button>)}</div></fieldset>
    <fieldset className="practice-field"><legend>Fuse</legend><div className="practice-choices">{fuFuses.map(f=><button type="button" key={f.value} aria-pressed={f.value===prefs.fuse} title={f.hint} onClick={()=>set('fuse',f.value)}>{f.label}</button>)}</div></fieldset>
    <fieldset className="practice-field"><legend>Posters</legend><div className="practice-choices">{practicePools.map(o=><button type="button" key={o.value} aria-pressed={o.value===prefs.pool} onClick={()=>set('pool',o.value)}>{o.label}</button>)}</div></fieldset>
   </div>
   <button type="button" className="practice-primary fz-start" disabled={!posters?.size} onClick={begin}><BombIcon size={20} aria-hidden="true"/>{posters?posters.size?'Light the fuse':'Posters didn’t load. Refresh to try again':'Loading posters…'}</button>
  </div>}

  {inArena&&game&&question&&holder&&createPortal(<div ref={arena} className="fz-arena" role="dialog" aria-modal="true" aria-label="Short Fuse game" tabIndex={-1} data-phase={phase} data-mood={mood} data-paused={paused} style={vars({'--me':face(game.holder).color})}>
   <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{say}</p>
   <div className="fz-stage" inert={paused}>
    <header className="fz-hud">
     <ol data-many={game.players.length>5}>{game.players.map((p,i)=><li key={i} data-on={i===game.holder} data-out={p.lives<=0} style={vars({'--c':face(i).color})}><span><Mascot id={face(i).role}/></span><b>{p.name}</b><Hearts n={p.lives} of={game.lives}/></li>)}</ol>
     <button type="button" className="fz-pause" aria-label="Pause" onClick={()=>setPaused(true)}><Pause size={20} aria-hidden="true"/></button>
    </header>

    {phase==='hand'&&<div className="fz-hand" key={`h${turn}`} data-solo={game.solo}>
     <div className="fz-toss" aria-hidden="true"><Mascot id={face(game.holder).role}/><FuseBomb mood={mood}/></div>
     <p>{game.solo?isBot?'Over to':fresh?`Bomb ${game.round+1}`:'It’s back':fresh?`Bomb ${game.round+1} starts with`:'Pass it to'}</p>
     <h2 data-long={holder.name.length>8}>{game.solo&&!isBot?'Your turn':holder.name}</h2>
     {trick&&<div className="fz-trick"><b>{fuTricks[trick].name}</b><span>{isBot?'A dirty trick from the last player.':fuTricks[trick].line}</span></div>}
     {!game.solo&&<button type="button" ref={go} onClick={()=>grab()}>{fresh?'Light it':'I’ve got it'}</button>}
    </div>}

    {phase==='play'&&<div className="fz-play" key={`p${turn}`}>
     <div className="fz-ask">
      <span className="fz-hold" ref={bomb}><FuseBomb mood={mood}/>{game.crossed.length>0&&<i key={game.crossed.length} aria-hidden="true">-3s</i>}</span>
      <div><p>{isBot?`${holder.name}: `:''}{question.lead}</p><h2 data-kind={question.kind}>{question.rule}</h2>{needs>1&&<strong>Find both. {game.found.length}/2</strong>}</div>
     </div>
     <ol className="fz-grid" data-trick={isBot?undefined:trick??undefined} data-locked={locked} data-bot={isBot}>{question.options.map((o,i)=>{
      const s=seats[i],state=game.crossed.includes(o)?'wrong':game.found.includes(o)?'right':'';
      return <li key={o} style={vars({'--x3':s%3-i%3,'--y3':Math.floor(s/3)-Math.floor(i/3),'--x6':s-i})}><button type="button" data-state={state} disabled={!!state||isBot} onClick={()=>tap(o)}>
       <Art slug={posters?.get(o)} title={titleOf(o)} className="fz-art"/><b>{titleOf(o)}</b><kbd aria-hidden="true">{s+1}</kbd></button></li>;})}</ol>
    </div>}

    {phase==='boom'&&<div className="fz-boom" data-out={out}>
     <div className="fz-blast" aria-hidden="true">
      <svg viewBox="0 0 400 400"><path className="fz-burst" d="M200 6l32 78 62-60-6 88 86-22-48 74 72 36-76 26 52 72-84-14 14 88-64-58-40 82-34-80-66 56 10-86-88 18 54-72-74-30 74-34-50-72 86 20-8-86 64 56z"/><path className="fz-burst-in" d="M200 70l22 56 46-40-6 62 62-12-36 52 52 26-56 18 34 52-58-10 8 60-44-42-28 56-22-56-46 38 8-60-62 12 38-50-52-22 52-24-34-50 60 14-4-60 44 40z"/></svg>
      {Array.from({length:22},(_,i)=><i key={i} style={vars({'--a':`${i*360/22+(i%3)*7}deg`,'--d':`${34+(i*37)%40}vmin`,'--s':`${8+(i*13)%18}px`,'--t':`${.7+(i%5)*.13}s`,'--h':['#ffd23f','#ff7a4d','#fff','#23243a'][i%4]})}/>)}
      <Mascot id={face(game.holder).role} className="fz-sooty"/>
     </div>
     <h2>{game.solo&&!isBot?'You blew up':`${holder.name} blew up`}</h2>
     <Hearts n={holder.lives} of={game.lives} broke/>
     {out&&<p className="fz-outline">{game.solo&&!isBot?`That’s you out, ${['','1st','2nd','3rd','4th'][fuPlace(game,0)]} of 4.`:'Out of the game.'}</p>}
     <div className="fz-missed"><p>{question.lead} <b>{question.rule}</b></p><ul>{question.fits.map(o=><li key={o}><Art slug={posters?.get(o)} title={titleOf(o)} className="fz-art"/><span>{titleOf(o)}</span></li>)}</ul></div>
     <button type="button" ref={go} onClick={onward}>{fuOver(game)?'See the results':'Next bomb'}</button>
    </div>}
   </div>
   {paused&&<div className="fo-paused"><div><h2>Paused</h2><p>The fuse is out for now. {game.solo&&holder.name==='You'?'You have':`${holder.name} has`} the bomb.</p><button ref={resume} type="button" className="practice-primary" onClick={()=>setPaused(false)}><Play size={18} aria-hidden="true"/>Resume</button><button type="button" className="fo-quit" onClick={quit}>End game</button></div></div>}
  </div>,document.body)}

  {phase==='end'&&game&&order.length>0&&<div className="practice-panel practice-end-panel fz-end" style={vars({'--me':face(you(0)?0:order[0]).color})}>
   <div className="fz-champ">
    <span aria-hidden="true"><Mascot id={face(game.solo?0:order[0]).role} className={game.solo&&order[0]!==0?'fz-sooty':''}/></span>
    <div><h1 id="fz-title" tabIndex={-1} ref={heading}>{game.solo?order[0]===0?<>You <em>made it.</em></>:<>{['','1st','2nd','3rd','4th'][fuPlace(game,0)]} <em>of 4.</em></>:<>{game.players[order[0]].name} <em>wins.</em></>}</h1>
    <p className="practice-lede">{game.solo?order[0]===0?prefs.streak>1?`${prefs.streak} wins in a row. The bots want a word.`:'Three bots down. Not a scratch on you. Mostly.':'The bots are high-fiving. Go again.':`Last one standing after ${game.log.length} ${game.log.length===1?'bomb':'bombs'}.`}</p></div>
   </div>
   {fuAwards(game).length>0&&<ul className="fz-awards">{fuAwards(game).map(a=><li key={a.title} style={vars({'--c':face(a.player).color})}><Mascot id={face(a.player).role}/><div><small>{a.title}</small><b>{game.players[a.player].name}</b><span>{a.line}</span></div></li>)}</ul>}
   <ol className="fz-table">{order.map((i,n)=>{const p=game.players[i];return <li key={i} style={vars({'--c':face(i).color})} data-you={you(i)}><i>{n+1}</i><span><Mascot id={face(i).role}/></span><b>{p.name}</b><em>{p.passes} {p.passes===1?'pass':'passes'}</em><Hearts n={p.lives} of={game.lives}/></li>;})}</ol>
   <div className="practice-actions">
    <button type="button" className="practice-primary" onClick={begin}><RotateCcw size={18} aria-hidden="true"/>Light another</button>
    <button type="button" className="practice-share" onClick={()=>void send(fuShareText(game))}><Share2 size={18} aria-hidden="true"/>Share result</button>
    <button type="button" className="text-button" onClick={quit}>Change setup</button>
   </div>
   <p className="practice-share-note" role="status">{note}</p>
   {fallback&&<textarea className="practice-share-text" readOnly rows={5} aria-label="Result text to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}
   <ShareCardButton data={fuCardData(game)}/>
  </div>}
 </section>;
}
