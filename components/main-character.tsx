'use client';
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ArrowDown,ArrowUp,Check,Crown,Pause,Play,Plus,RotateCcw,Share2,SkipForward,Timer,X,Zap} from 'lucide-react';
import {Art} from '@/components/cap-game';
import {CountUp,usePrimeJuice} from '@/components/juice';
import {ShareCardButton} from '@/components/share-card-button';
import {launchConfetti} from '@/lib/confetti';
import {movies} from '@/lib/game';
import {vibrate} from '@/lib/juice';
import {playJuice} from '@/lib/juice-sound';
import {buildMcDeck,mcCall,mcCard,mcCardData,mcCleanName,mcFastest,mcFlip,mcGot,mcHelp,mcMaxPlayers,mcModes,mcName,mcNameMax,mcNextTurn,mcOffLimits,mcOver,mcRemember,mcRestAt,mcSeconds,mcShareText,mcSpin,mcStandings,mcStorageKey,mcStyleAt,mcStyles,mcTilt,mcTurn,mcTurnChoices,mcUp,mcWinners,parseMcSave,startMc,type McGame,type McSave,type McSpin} from '@/lib/main-character';
import {buildPosterIndex,posterMap,posterSourcesUrl,posterUrl,type PosterSources} from '@/lib/poster-peek';
import {poolIndices,practicePools} from '@/lib/practice';
import {awardProgress} from '@/lib/progression-store';
import {newSeed} from '@/lib/rewind';

type Phase='setup'|'pass'|'raise'|'count'|'run'|'time'|'recap'|'end';
type Flash={result:'got'|'skip';title:string};
const read=():McSave=>{try{return parseMcSave(localStorage.getItem(mcStorageKey));}catch{return parseMcSave(null);}};
const write=(s:McSave)=>{try{localStorage.setItem(mcStorageKey,JSON.stringify(s));}catch{}};
const reduced=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const flashMs=620,raiseMs=700;
const resultText={got:'Got it',skip:'Skipped',late:'Out of time'} as const;
const styleName=(id:string)=>mcStyles.find(s=>s.id===id)?.name??'';

/** Biggest type that fits its box without breaking a word: the title has to read from across the room. */
function BigTitle({title}:{title:string}){
 const box=useRef<HTMLDivElement>(null),text=useRef<HTMLHeadingElement>(null);
 useLayoutEffect(()=>{
  const b=box.current,t=text.current;if(!b||!t)return;
  const fit=()=>{
   let lo=20,hi=220;
   // offset sizes ignore the stage's rotation, so this also works when the page is turned for a locked phone.
   while(hi-lo>1){const mid=(lo+hi)>>1;t.style.fontSize=`${mid}px`;if(t.offsetHeight<=b.clientHeight&&t.scrollWidth<=b.clientWidth)lo=mid;else hi=mid;}
   t.style.fontSize=`${lo}px`;
  };
  fit();
  const ro=new ResizeObserver(fit);ro.observe(b);void document.fonts?.ready.then(fit);
  return()=>ro.disconnect();
 },[title]);
 return <div className="mc-title" ref={box}><h2 ref={text}>{title}</h2></div>;
}

export function MainCharacterGame({onBack}:{onBack:()=>void}){
 const [save,setSave]=useState<McSave>(read),[posters,setPosters]=useState<Map<number,string>>(()=>new Map());
 const [phase,setPhase]=useState<Phase>('setup'),[game,setGame]=useState<McGame|null>(null),[count,setCount]=useState(3),[left,setLeft]=useState(60),[paused,setPaused]=useState(false);
 const [flash,setFlash]=useState<Flash|null>(null),[sensed,setSensed]=useState(false),[asked,setAsked]=useState(0),[tapOnly,setTapOnly]=useState(false),[spin,setSpin]=useState<McSpin>(0);
 const [announce,setAnnounce]=useState(''),[note,setNote]=useState(''),[fallback,setFallback]=useState('');
 const heading=useRef<HTMLHeadingElement>(null),stage=useRef<HTMLDivElement>(null),main=useRef<HTMLButtonElement>(null),resume=useRef<HTMLButtonElement>(null),lastName=useRef<HTMLInputElement>(null);
 const gameRef=useRef<McGame|null>(null),leftMs=useRef(0),cardAt=useRef(0),cardMs=useRef(0),armed=useRef(false),flashAt=useRef(0),level=useRef(1),raisedAt=useRef(0),awarded=useRef('');
 usePrimeJuice();
 const tilt=sensed&&!tapOnly,staged=phase!=='setup'&&phase!=='end',name=game?mcName(game.names,mcTurn(game).player):'';
 const put=useCallback((g:McGame)=>{gameRef.current=g;setGame(g);},[]);

 // Posters are a backdrop here, so the game starts without them if they are slow.
 useEffect(()=>{
  let live=true;
  fetch(posterSourcesUrl).then(r=>r.ok?r.json():Promise.reject(new Error('poster list'))).then(d=>{if(live)setPosters(posterMap(buildPosterIndex(d as PosterSources),movies,[...poolIndices('mixed','all'),...poolIndices('tv','all')]));}).catch(()=>{});
  return()=>{live=false;};
 },[]);
 useEffect(()=>{if(phase==='setup'||phase==='end'){window.scrollTo({top:0});heading.current?.focus({preventScroll:true});}else if(phase==='pass'||phase==='recap')main.current?.focus({preventScroll:true});else stage.current?.focus({preventScroll:true});},[phase]);
 useEffect(()=>{if(paused)resume.current?.focus();},[paused]);

 function change(next:Partial<McSave>){const s={...save,...next};setSave(s);write(s);}
 function names(next:string[]){change({names:next});}

 async function begin(){
  const seed=newSeed(),deck=buildMcDeck(poolIndices(save.pool,'all'),movies,seed,save.recent);
  put(startMc({names:save.names,mode:save.mode,pool:save.pool,seconds:save.seconds,turnsEach:save.turnsEach},seed,deck));
  setNote('');setFallback('');setPaused(false);setSpin(0);setPhase('pass');setAnnounce('');
  if(!window.matchMedia?.('(pointer: coarse)').matches)return;
  // Both need the tap that started the game. iPhones ask before sharing motion; a "no" just means buttons.
  const ask=(window.DeviceOrientationEvent as unknown as {requestPermission?:()=>Promise<string>}|undefined)?.requestPermission;
  try{void document.documentElement.requestFullscreen?.({navigationUI:'hide'})?.catch(()=>{});}catch{}
  // Safari only feeds listeners that are added after the answer.
  if(ask){try{await ask.call(window.DeviceOrientationEvent);}catch{}setAsked(n=>n+1);}
 }
 const leaveStage=useCallback(()=>{try{if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});}catch{}},[]);
 function quit(){leaveStage();setPaused(false);setFlash(null);setGame(null);gameRef.current=null;setPhase('setup');}
 useEffect(()=>leaveStage,[leaveStage]);

 /* ---------- The stage owns the screen ---------- */
 useEffect(()=>{
  if(!staged)return;
  const behind=[...document.querySelectorAll<HTMLElement>('.tc-header,main')];behind.forEach(el=>{el.inert=true;});
  const overflow=document.documentElement.style.overflow;document.documentElement.style.overflow='hidden';
  let lock:{release:()=>Promise<void>}|null=null,gone=false;
  const hold=()=>{const w=(navigator as Navigator&{wakeLock?:{request:(t:'screen')=>Promise<{release:()=>Promise<void>}>}}).wakeLock;if(document.visibilityState==='visible')void w?.request('screen').then(l=>{if(gone)void l.release();else lock=l;}).catch(()=>{});};
  hold();document.addEventListener('visibilitychange',hold);
  return()=>{gone=true;behind.forEach(el=>{el.inert=false;});document.documentElement.style.overflow=overflow;document.removeEventListener('visibilitychange',hold);void lock?.release().catch(()=>{});};
 },[staged]);

 /* ---------- Calls ---------- */
 const answer=useCallback((result:'got'|'skip')=>{
  const g=gameRef.current;if(!g||flashAt.current||leftMs.current<=0)return;
  const title=movies[mcCard(g)].title;
  flashAt.current=performance.now();
  put(mcCall(g,result,performance.now()-cardAt.current));setFlash({result,title});
  playJuice(result==='got'?'correct':'reveal');vibrate(result==='got'?'correct':'wrong');
  setAnnounce(`${result==='got'?'Got it':'Skipped'}. ${title}.`);
 },[put]);
 // The colour stays up for a beat, and with tilt until the phone is back upright, so one nod is one call.
 useEffect(()=>{
  if(!flash)return;
  const id=setInterval(()=>{
   if(performance.now()-flashAt.current<flashMs||(tilt&&!armed.current&&performance.now()-flashAt.current<4000))return;
   flashAt.current=0;cardAt.current=performance.now();setFlash(null);
  },60);
  return()=>clearInterval(id);
 },[flash,tilt]);

 const live=phase==='run'&&!paused;
 useEffect(()=>{
  if(!staged)return;
  const feel=(e:DeviceOrientationEvent)=>{
   if(e.beta===null||e.gamma===null||!window.matchMedia?.('(pointer: coarse)').matches)return;
   setSensed(true);
   const up=mcUp(e.beta,e.gamma),z=level.current=level.current*.4+up.z*.6;
   if(phase!=='raise'&&!(phase==='run'||phase==='count'))return;
   if(Math.abs(z)<mcRestAt)setSpin(s=>mcSpin(up,s));
   if(tapOnly||paused)return;
   if(phase==='raise'){
    if(Math.abs(z)>=mcRestAt)raisedAt.current=0;
    else if(!raisedAt.current)raisedAt.current=performance.now();
    else if(performance.now()-raisedAt.current>raiseMs){setCount(3);setPhase('count');}
   }else if(phase==='run'){
    const t=mcTilt(armed.current,z);armed.current=t.armed;if(t.fire)answer(t.fire);
   }
  };
  window.addEventListener('deviceorientation',feel);return()=>window.removeEventListener('deviceorientation',feel);
 },[staged,phase,tapOnly,paused,answer,asked]);
 useEffect(()=>{
  if(!live)return;
  const key=(e:KeyboardEvent)=>{
   if(e.repeat||e.metaKey||e.ctrlKey||e.altKey)return;
   if(e.key==='ArrowDown'){e.preventDefault();answer('got');}
   else if(e.key==='ArrowUp'){e.preventDefault();answer('skip');}
   else if(e.key==='Escape')setPaused(true);
  };
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[live,answer]);

 /* ---------- Clock ---------- */
 useEffect(()=>{
  if(phase!=='count'||paused)return;
  playJuice('tick');
  const t=setTimeout(()=>{
   if(count>1){setCount(count-1);return;}
   // Time left over means this countdown follows a pause, so the turn picks up where it stopped.
   if(leftMs.current<=0){leftMs.current=(gameRef.current?.seconds??60)*1000;cardMs.current=0;setLeft(leftMs.current/1000);}
   armed.current=false;flashAt.current=0;
   playJuice('round');setPhase('run');
  },800);
  return()=>clearTimeout(t);
 },[phase,count,paused]);
 useEffect(()=>{
  if(!live)return;
  let last=performance.now(),shown=Math.ceil(leftMs.current/1000);
  // Paused time is not thinking time: a card carries on from what it had used.
  cardAt.current=last-cardMs.current;
  const id=setInterval(()=>{
   const now=performance.now();leftMs.current-=now-last;last=now;
   const s=Math.max(0,Math.ceil(leftMs.current/1000));
   if(s!==shown){shown=s;setLeft(s);if(s>0&&s<=5)playJuice('tick');}
   if(leftMs.current>0)return;
   clearInterval(id);
   const g=gameRef.current;if(!g)return;
   // The card on the table is listed too: a shout on the buzzer can still be counted on the recap.
   const done=flashAt.current?g:mcCall(g,'late',now-cardAt.current);
   put(done);flashAt.current=0;setFlash(null);setPhase('time');
   playJuice('finish');vibrate('win');setAnnounce(`Time. ${mcGot(mcTurn(done).calls)} titles.`);
  },50);
  return()=>{clearInterval(id);cardMs.current=flashAt.current?0:performance.now()-cardAt.current;};
 },[live,put]);
 useEffect(()=>{if(phase!=='time')return;const t=setTimeout(()=>setPhase('recap'),1500);return()=>clearTimeout(t);},[phase]);
 useEffect(()=>{
  if(phase!=='run'&&phase!=='count')return;
  const hide=()=>{if(document.visibilityState==='hidden')setPaused(true);};
  document.addEventListener('visibilitychange',hide);return()=>document.removeEventListener('visibilitychange',hide);
 },[phase]);

 // The next posters, so a backdrop is never blank.
 useEffect(()=>{if(game&&staged)for(let i=1;i<4;i++){const slug=posters.get(game.deck[(game.pos+i)%game.deck.length]);if(slug)new Image().src=posterUrl(slug);}},[game,staged,posters]);

 function ready(){
  raisedAt.current=0;level.current=1;leftMs.current=0;
  if(tilt){setPhase('raise');setAnnounce('Hold the phone to your forehead, screen facing out.');}
  else{setCount(3);setPhase('count');}
 }
 // With tilt, Resume is pressed with the phone in hand, which reads as a skip. Wait for the forehead again, clock stopped.
 function carryOn(){
  setPaused(false);
  if(tilt){raisedAt.current=0;level.current=1;flashAt.current=0;setFlash(null);setPhase('raise');setAnnounce('Hold the phone to your forehead, screen facing out.');}
  stage.current?.focus();
 }
 function nextUp(){
  const g=gameRef.current;if(!g)return;
  const recent=mcRemember(save.recent,mcTurn(g).calls.map(c=>c.id));change({recent});
  setSpin(0);
  if(!mcOver(g)){put(mcNextTurn(g));setPhase('pass');return;}
  leaveStage();setPhase('end');
  const won=mcWinners(g),titles=g.turns.reduce((s,t)=>s+mcGot(t.calls),0);
  if(won.length){playJuice('win');if(!reduced())launchConfetti({big:true});}
  if(awarded.current!==g.seed){awarded.current=g.seed;awardProgress({kind:'main',id:`main:${g.seed}`,at:Date.now(),players:g.names.length,titles});}
 }
 async function send(text:string){
  setFallback('');
  try{if(typeof navigator.share==='function'){await navigator.share({text});setNote('Shared.');return;}}
  catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);setNote('Copied. Paste it anywhere.');}
  catch{setFallback(text);setNote('Copy the text below.');}
 }

 const card=game?movies[mcCard(game)]:null,style=game?mcStyleAt(game.mode,game.seed,game.pos):mcStyles[0],calls=game?mcTurn(game).calls:[],got=mcGot(calls);
 const offLimits=useMemo(()=>card&&!style.quiet?mcOffLimits(card):[],[card,style]);
 const help=useMemo(()=>card?mcHelp(card):'',[card]);
 const standings=game&&phase==='end'?mcStandings(game):[],winners=game&&phase==='end'?mcWinners(game):[],fastest=game&&phase==='end'?mcFastest(game):null;
 const gotIds=game&&phase==='end'?game.turns.flatMap(t=>t.calls).filter(c=>c.result==='got').map(c=>c.id):[];
 const upNext=game&&!mcOver(game)?mcName(game.names,game.turns.length%game.names.length):'';
 const round=game?Math.floor((game.turns.length-1)/game.names.length)+1:1,modeHint=mcModes.find(m=>m.value===save.mode)!.hint;

 return <section className="practice-area cap-area mc-area" aria-labelledby="mc-heading">
  <div className="practice-nav"><button type="button" className="text-button" onClick={onBack}>Back to game intro</button></div>

  {phase==='setup'&&<div className="practice-panel mc-setup">
   <div className="mc-intro">
    <div>
     <h1 id="mc-heading" tabIndex={-1} ref={heading}>Main <em>Character</em></h1>
     <p className="practice-lede">Put your phone on your forehead. Everyone can see the title except you, so they have to get you there.</p>
     <ol className="mc-steps">
      <li><span className="mc-key" data-call="got"><ArrowDown size={18} aria-hidden="true"/>Tilt down</span>You got it. Next title.</li>
      <li><span className="mc-key" data-call="skip"><ArrowUp size={18} aria-hidden="true"/>Tilt up</span>Skip it. No penalty.</li>
     </ol>
    </div>
    <MainCharacterArt/>
   </div>
   <fieldset className="practice-field"><legend>How friends can help</legend><div className="practice-choices">{mcModes.map(m=><button type="button" key={m.value} aria-pressed={m.value===save.mode} onClick={()=>change({mode:m.value})}>{m.label}</button>)}</div><p className="mc-hint">{modeHint}</p></fieldset>
   <fieldset className="practice-field"><legend>Who’s playing</legend>
    <ol className="mc-crew">{save.names.map((n,i)=><li key={i}><input ref={i===save.names.length-1?lastName:undefined} aria-label={`Name of player ${i+1}`} placeholder={`Player ${i+1}`} maxLength={mcNameMax} value={n} autoComplete="off" onChange={e=>names(save.names.map((x,j)=>j===i?mcCleanName(e.target.value):x))}/>{save.names.length>1&&<button type="button" aria-label={`Remove ${mcName(save.names,i)}`} onClick={()=>names(save.names.filter((_,j)=>j!==i))}><X size={18} aria-hidden="true"/></button>}</li>)}
     {save.names.length<mcMaxPlayers&&<li><button type="button" className="mc-add" onClick={()=>{names([...save.names,'']);requestAnimationFrame(()=>lastName.current?.focus());}}><Plus size={18} aria-hidden="true"/>Add a player</button></li>}</ol>
   </fieldset>
   <div className="mc-options">
    <fieldset className="practice-field"><legend>Titles</legend><div className="practice-choices">{practicePools.map(o=><button type="button" key={o.value} aria-pressed={o.value===save.pool} onClick={()=>change({pool:o.value})}>{o.label}</button>)}</div></fieldset>
    <fieldset className="practice-field"><legend>Clock</legend><div className="practice-choices">{mcSeconds.map(s=><button type="button" key={s} aria-pressed={s===save.seconds} onClick={()=>change({seconds:s})}>{s} sec</button>)}</div></fieldset>
    <fieldset className="practice-field"><legend>Turns each</legend><div className="practice-choices">{mcTurnChoices.map(t=><button type="button" key={t} aria-pressed={t===save.turnsEach} onClick={()=>change({turnsEach:t})}>{t}</button>)}</div></fieldset>
   </div>
   <button type="button" className="practice-primary mc-go" onClick={()=>void begin()}><Play size={20} aria-hidden="true"/>Start the show</button>
   <p className="mc-hint">Switch Sound on up top and the guesser hears every call. No phone handy? Use a laptop or TV: the guesser looks away and a friend presses the down arrow for got it, up for skip.</p>
  </div>}

  {staged&&game&&card&&createPortal(<div ref={stage} className="mc-stage" data-phase={phase} data-spin={phase==='run'||phase==='count'||phase==='raise'?spin:0} data-style={style.id} role="dialog" aria-modal="true" aria-label="Main Character" tabIndex={-1}>
   <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announce}</p>
   <div className="mc-frame">
   {phase==='pass'&&<div className="mc-card mc-pass">
    <p className="mc-kicker">{game.names.length>1?(game.turns.length===1?'First up':'Pass the phone to'):'You’re up'}{game.turnsEach>1?`, round ${round} of ${game.turnsEach}`:''}</p>
    <h2 className="mc-who">{name}</h2>
    <p className="mc-do">{tilt?'Turn the phone sideways and hold it to your forehead, screen facing your friends. The clock starts by itself.':'Face the screen away from you. Friends watch it and press a button when you get one.'}</p>
    <div className="mc-acts"><button type="button" ref={main} className="mc-btn mc-btn-main" onClick={ready}>{tilt?'I’m ready':'Start the clock'}</button>
     {sensed&&<button type="button" className="mc-btn" aria-pressed={tapOnly} onClick={()=>setTapOnly(v=>!v)}>{tapOnly?'Use tilt instead':'Use buttons instead'}</button>}
     <button type="button" className="mc-btn" onClick={quit}>Quit</button></div>
   </div>}
   {phase==='raise'&&<div className="mc-card mc-raise"><p className="mc-who">On your forehead</p><p className="mc-do">Screen facing out. Hold still and it starts.</p><button type="button" className="mc-btn" onClick={()=>{setCount(3);setPhase('count');}}>Start now</button></div>}
   {phase==='count'&&<div className="mc-card mc-count"><p>{name}</p><b key={count}>{count}</b></div>}
   {phase==='run'&&<div className="mc-play" key={game.pos}>
    {posters.get(mcCard(game))&&!flash&&<span className="mc-poster" aria-hidden="true" style={{backgroundImage:`url(${posterUrl(posters.get(mcCard(game))!)})`}}/>}
    <div className="mc-top">
     <div className="mc-rule"><strong>{style.name}</strong><span>{style.rule}</span></div>
     <div className="mc-clock" role="timer" aria-label={`${left} seconds left`} data-urgent={left<=10}><b aria-hidden="true">{left}</b><button type="button" aria-label="Pause" onClick={()=>setPaused(true)}><Pause size={22} aria-hidden="true"/></button></div>
     <div className="mc-tally" aria-label={`${got} so far`}><Check size={26} aria-hidden="true"/><b>{got}</b></div>
    </div>
    <BigTitle title={card.title}/>
    <div className="mc-foot">
     <p className="mc-help"><b>Never seen it?</b> {help}</p>
     {offLimits.length>0&&<p className="mc-ban"><b>Don’t say</b>{offLimits.map(o=><s key={o}>{o}</s>)}</p>}
    </div>
    {!tilt&&<div className="mc-buttons"><button type="button" data-call="skip" disabled={!!flash} onClick={()=>answer('skip')}><SkipForward size={24} aria-hidden="true"/>Skip</button><button type="button" data-call="got" disabled={!!flash} onClick={()=>answer('got')}><Check size={26} aria-hidden="true"/>Got it</button></div>}
   </div>}
   {phase==='run'&&flash&&<div className="mc-flash" data-call={flash.result} aria-hidden="true"><b>{flash.result==='got'?'Got it!':'Skip'}</b><span>{flash.title}</span></div>}
   {phase==='time'&&<div className="mc-card mc-time"><b>Time!</b></div>}
   {phase==='recap'&&<div className="mc-recap">
    <h2><span>{name}</span><b aria-label={`${got} ${got===1?'title':'titles'}`}><CountUp value={got}/></b></h2>
    <p className="mc-do">Wrong tilt, or a shout on the buzzer? Tap a title to change the call.</p>
    <ul>{calls.map((c,i)=><li key={i}><button type="button" data-call={c.result} aria-label={`${movies[c.id].title}: ${resultText[c.result]}. Tap to change.`} onClick={()=>put(mcFlip(game,i))}><Art slug={posters.get(c.id)} title={movies[c.id].title} className="mc-thumb"/><span><b>{movies[c.id].title}</b>{game.mode==='chaos'&&<small>{styleName(c.style)}</small>}</span><em>{c.result==='got'?<Check size={18} aria-hidden="true"/>:c.result==='skip'?<SkipForward size={18} aria-hidden="true"/>:<Timer size={18} aria-hidden="true"/>}{resultText[c.result]}</em></button></li>)}</ul>
    <div className="mc-acts"><button type="button" ref={main} className="mc-btn mc-btn-main" onClick={nextUp}>{mcOver(game)?(game.names.length>1?'See who won':'See my score'):game.names.length>1?`Pass it to ${upNext}`:'Next turn'}</button></div>
   </div>}
   </div>
   {paused&&<div className="mc-paused"><h2>Paused</h2><div className="mc-acts"><button type="button" ref={resume} className="mc-btn mc-btn-main" onClick={carryOn}><Play size={20} aria-hidden="true"/>Resume</button>{sensed&&<button type="button" className="mc-btn" onClick={()=>setTapOnly(v=>!v)}>{tapOnly?'Use tilt instead':'Use buttons instead'}</button>}<button type="button" className="mc-btn" onClick={quit}>Quit game</button></div></div>}
  </div>,document.body)}

  {phase==='end'&&game&&<div className="practice-panel practice-end-panel mc-end">
   <h1 id="mc-heading" tabIndex={-1} ref={heading}>{game.names.length===1?<>{standings[0].got} <em>{standings[0].got===1?'title.':'titles.'}</em></>:winners.length===1?<>{winners[0].name} is the <em>main character.</em></>:winners.length?<>Shared <em>spotlight.</em></>:<>No main <em>character.</em></>}</h1>
   {game.names.length>1&&<ol className="mc-board">{standings.map(s=><li key={s.player} data-first={s.rank===1&&s.got>0}><i aria-hidden="true">{s.rank===1&&s.got>0?<Crown size={22}/>:s.rank}</i><span><b>{s.name}</b><small>{s.skipped?`${s.skipped} skipped`:'No skips'}</small></span><strong aria-label={`${s.got} titles`}>{s.got}</strong></li>)}</ol>}
   {fastest&&<p className="mc-fast"><Zap size={20} aria-hidden="true"/><span>Fastest: <b>{movies[fastest.id].title}</b> in {(fastest.ms/1000).toFixed(1)} seconds{game.names.length>1?`, by ${fastest.name}`:''}</span></p>}
   <div className="practice-actions">
    <button type="button" className="practice-primary" onClick={()=>void begin()}><RotateCcw size={18} aria-hidden="true"/>Run it back</button>
    <button type="button" className="practice-share" onClick={()=>void send(mcShareText(game))}><Share2 size={18} aria-hidden="true"/>Share result</button>
    <button type="button" className="text-button" onClick={quit}>Change setup</button>
   </div>
   <p className="practice-share-note" role="status">{note}</p>
   {fallback&&<textarea className="practice-share-text" readOnly rows={4} aria-label="Result text to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}
   {gotIds.length>0&&<><h2 className="cap-sub">Titles you nailed</h2><ul className="mc-reel">{gotIds.map((id,i)=><li key={i}><Art slug={posters.get(id)} title={movies[id].title} className="mc-reel-art"/><span className="sr-only">{movies[id].title}</span></li>)}</ul></>}
   <ShareCardButton data={mcCardData(game)}/>
  </div>}
 </section>;
}

/** A head, a hand and a phone on the forehead. Decoration only. */
function MainCharacterArt(){
 return <svg className="mc-art" viewBox="0 0 240 200" aria-hidden="true" focusable="false">
  <g className="mc-art-rays" stroke="var(--gz-lime)" strokeWidth="6" strokeLinecap="round"><path d="M120 6v14M54 22l8 12M186 22l-8 12M18 66l13 5M222 66l-13 5"/></g>
  <path d="M34 200c4-34 32-50 86-50s82 16 86 50z" fill="var(--gz-b)"/>
  <path d="M100 134h40v28a20 20 0 0 1-40 0z" fill="#d98e63"/>
  <ellipse cx="120" cy="104" rx="46" ry="50" fill="#f2b184"/>
  <path d="M73 98c-6-44 22-60 47-60s53 16 47 60c-6-14-10-22-12-30-22 8-50 8-70 0-2 8-6 16-12 30z" fill="#23172f"/>
  <path d="M98 112q7 6 14 0M128 112q7 6 14 0" stroke="#23172f" strokeWidth="5" fill="none" strokeLinecap="round"/>
  <path d="M104 130q16 15 32 0z" fill="#fff" stroke="#23172f" strokeWidth="4" strokeLinejoin="round"/>
  <g className="mc-art-phone"><rect x="50" y="44" width="140" height="52" rx="11" fill="#0b0c14" stroke="#fff" strokeWidth="5"/><rect x="60" y="53" width="120" height="34" rx="5" fill="var(--gz-a)"/><rect x="70" y="60" width="100" height="10" rx="5" fill="#fff"/><rect x="86" y="75" width="68" height="6" rx="3" fill="#fff" opacity=".65"/></g>
  <path d="M190 178Q226 132 191 74" stroke="#f2b184" strokeWidth="20" fill="none" strokeLinecap="round"/><path d="M190 200c-4-22 2-36 12-46l22 14c-6 12-8 22-10 32z" fill="var(--gz-b)"/><path d="M186 62h-14M187 74h-15M186 86h-14" stroke="#f2b184" strokeWidth="10" strokeLinecap="round"/>
 </svg>;
}

/** Landing banner for the mode. */
export function MainCharacterHomeLink({onOpen}:{onOpen:()=>void}){
 return <a href="?main=1" className="rw-tile mc-tile" onClick={e=>{if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();onOpen();}}>
  <MainCharacterArt/>
  <span className="rw-tile-copy"><small>Party game, one phone</small><strong>Main Character</strong><span>Phone on your forehead. Friends act it out. Tilt when you get it.</span></span>
  <span className="mc-tile-rules" aria-hidden="true"><i>Act it</i><i>Noises only</i><i>One-star review</i><i>Trailer voice</i></span>
 </a>;
}
