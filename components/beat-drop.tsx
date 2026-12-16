'use client';
import {useCallback,useEffect,useRef,useState,type CSSProperties,type PointerEvent as ReactPointerEvent} from 'react';
import {createPortal} from 'react-dom';
import {Headphones,Link2,Pause,Play,RotateCcw,Square,Trophy,Volume2,VolumeX} from 'lucide-react';
import {createHighway,type Highway,type LiveNote} from '@/components/beat-highway';
import {Art} from '@/components/cap-game';
import {CountUp} from '@/components/juice';
import {ShareCardButton} from '@/components/share-card-button';
import {accuracy,bdBest,bdCallFrom,bdCardData,bdGood,bdLayers,bdMult,bdOver,bdPhrase,bdPoints,bdShareText,bdSolved,bdStorageKey,bdTitles,bdTrack,bdTracks,bdVerdict,beatTime,buildBeatDeck,callDrop,chartFor,hitNote,isBdTrack,judge,layerFill,missNote,parseBdSave,saveBdBest,startBeat,strayTap,syncAfter,type BdRun,type BdSave,type BdTrackId} from '@/lib/beat';
import {startMusic,type BeatMusic} from '@/lib/beat-music';
import {launchConfetti} from '@/lib/confetti';
import {movies} from '@/lib/game';
import {vibrate} from '@/lib/juice';
import {buildPosterIndex,posterMap,posterSourcesUrl,posterUrl,type PosterSources} from '@/lib/poster-peek';
import {poolIndices,practicePools,type PracticePool} from '@/lib/practice';
import {awardProgress} from '@/lib/progression-store';
import {newSeed,parseChallenge} from '@/lib/rewind';

const reduced=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const readSave=():BdSave=>{try{return parseBdSave(localStorage.getItem(bdStorageKey));}catch{return parseBdSave(null);}};
const writeSave=(s:BdSave)=>{try{localStorage.setItem(bdStorageKey,JSON.stringify(s));}catch{}};
const param=(k:string)=>new URLSearchParams(window.location.search).get(k);
const firstTrack=(saved:BdTrackId)=>{const t=param('track');return isBdTrack(t)?t:saved;};
const poolLabel=(p:PracticePool)=>practicePools.find(o=>o.value===p)?.label??'';
const num=(n:number)=>n.toLocaleString('en-US');
const laneKeys=['D','F','J','K'];
/** D F J K, the number row, or the arrow keys. */
const laneOf=(key:string)=>{const at=['d','f','j','k'].indexOf(key.toLowerCase());return at>=0?at:/^[1-4]$/.test(key)?Number(key)-1:['ArrowLeft','ArrowDown','ArrowUp','ArrowRight'].indexOf(key);};
const leadBeats=4,dropGrace=.2;
type Phase='setup'|'play'|'end';
type Flash={key:number;tone:'right'|'wrong'|'lost'|'pass'|'hint';head:string;text:string;id?:number};

export function BeatDrop({onBack}:{onBack:()=>void}){
 const [save,setSave]=useState<BdSave>(readSave),[challenge,setChallenge]=useState(()=>parseChallenge(param('beat')));
 const [posters,setPosters]=useState<Map<number,string>|null>(null),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 const [track,setTrack]=useState<BdTrackId>(()=>firstTrack(save.track)),[pool,setPool]=useState<PracticePool>('mixed'),[still,setStill]=useState(()=>param('still')==='1'||reduced()),[hearing,setHearing]=useState(false);
 const [phase,setPhase]=useState<Phase>('setup'),[run,setRun]=useState<BdRun|null>(null),[paused,setPaused]=useState<false|'menu'|1|2|3>(false),[calling,setCalling]=useState(false),[locked,setLocked]=useState(-1),[flash,setFlash]=useState<Flash|null>(null);
 const [isBest,setIsBest]=useState(false),[announce,setAnnounce]=useState(''),[note,setNote]=useState(''),[fallback,setFallback]=useState('');
 const heading=useRef<HTMLHeadingElement>(null),shell=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null);
 const music=useRef<BeatMusic|null>(null),road=useRef<Highway|null>(null),runRef=useRef<BdRun|null>(null),notes=useRef<LiveNote[]>([]),phraseAt=useRef(0),lock=useRef(-1),callOn=useRef(false),sync=useRef(save.sync),ending=useRef(false),flashes=useRef(0),saveRef=useRef(save),timers=useRef<ReturnType<typeof setTimeout>[]>([]);
 const keep=useCallback((s:BdSave)=>{saveRef.current=s;setSave(s);writeSave(s);},[]);
 const commit=useCallback((r:BdRun)=>{runRef.current=r;setRun(r);},[]);

 useEffect(()=>{
  let live=true;
  fetch(posterSourcesUrl).then(r=>{if(!r.ok)throw new Error('poster list');return r.json();}).then(d=>{if(live)setPosters(posterMap(buildPosterIndex(d as PosterSources),movies,poolIndices('mixed','all').concat(poolIndices('tv','all'))));}).catch(()=>{if(live)setFailed(true);});
  return()=>{live=false;};
 },[attempt]);
 useEffect(()=>{window.scrollTo({top:0});if(phase==='play')shell.current?.focus({preventScroll:true});else heading.current?.focus({preventScroll:true});},[phase]);
 const quiet=useCallback(()=>{music.current?.stop();music.current=null;timers.current.forEach(clearTimeout);timers.current=[];setHearing(false);},[]);
 useEffect(()=>quiet,[quiet]);
 const playing=phase==='play';
 useEffect(()=>{
  if(!playing)return;
  const root=document.documentElement,was=root.style.overflow,behind=[...document.querySelectorAll<HTMLElement>('body header, body main')];
  root.style.overflow='hidden';behind.forEach(b=>{b.inert=true;});
  return()=>{root.style.overflow=was;behind.forEach(b=>{b.inert=false;});};
 },[playing]);

 /* ---------- Setup: hear a track before you play it ---------- */
 const hear=useCallback((id:BdTrackId)=>{
  quiet();const t=bdTrack(id),m=startMusic(t,{muted:false,layers:1});music.current=m;setHearing(true);
  // One phrase, with a layer added every bar, then it stops by itself.
  timers.current=[1,2,3].map(n=>setTimeout(()=>m.layers(n+1),beatTime(t,n*4)*1000));
  timers.current.push(setTimeout(()=>{if(music.current===m){m.finish();music.current=null;setHearing(false);}},beatTime(t,bdPhrase)*1000));
 },[quiet]);
 function choose(id:BdTrackId){setTrack(id);keep({...saveRef.current,track:id});if(hearing)hear(id);}

 /* ---------- A run ---------- */
 const say=useCallback((f:Omit<Flash,'key'>)=>setFlash({...f,key:++flashes.current}),[]);
 const readOut=(r:BdRun)=>{const d=r.deck[r.pos];return d?`Title ${r.pos+1} of ${r.deck.length}, clue ${r.clue+1}. ${d.clues[r.clue]}`:'';};
 /** Puts the notes for the phrase that is about to start on the road. */
 const load=useCallback((r:BdRun)=>{
  const t=bdTrack(r.track),from=phraseAt.current*bdPhrase;
  notes.current=r.still||bdOver(r)?[]:chartFor(t,r.seed,r.pos,r.clue).map(n=>({...n,time:beatTime(t,from+n.beat),state:'live' as const}));
  lock.current=-1;callOn.current=false;setLocked(-1);setCalling(false);
 },[]);
 function begin(p:PracticePool,seed:string,id:BdTrackId,calm:boolean){
  if(!posters)return;quiet();
  const deck=buildBeatDeck(poolIndices(p,'all',i=>posters.has(i)),movies,seed);if(deck.length<bdTitles)return;
  for(const d of deck)for(const o of d.options)new Image().src=posterUrl(posters.get(o)!);
  const r=startBeat(id,p,seed,deck,calm);phraseAt.current=0;ending.current=false;sync.current=saveRef.current.sync;
  music.current=startMusic(bdTrack(id),{muted:saveRef.current.muted,leadBeats,riser:!calm});
  commit(r);load(r);setIsBest(false);setNote('');setFallback('');setPaused(false);setPhase('play');
  if(calm)setFlash(null);else say({tone:'hint',head:'Tap the notes',text:'On the drop, tap the movie'});
  setAnnounce(readOut(r));
 }
 const finish=useCallback((r:BdRun)=>{
  const s=saveRef.current,b=saveBdBest(s.bests,r),hit=b.isBest&&r.points>0;
  keep({...s,bests:b.bests,sync:sync.current});setIsBest(hit);setPaused(false);setPhase('end');
  if(hit||bdSolved(r)===r.deck.length)launchConfetti({big:true});
 },[keep]);
 /** The drop, with the poster that was called (or none). */
 const resolve=useCallback((pick:number|null)=>{
  const r=runRef.current;if(!r||ending.current||bdOver(r))return;
  const round=r.deck[r.pos],next=callDrop(r,pick);if(next===r)return;
  const right=pick===round.id,closed=next.pos>r.pos,m=music.current;
  if(pick!==null){m?.drop(right);road.current?.drop(round.options.indexOf(pick),right);vibrate(right?'correct':'wrong');}
  m?.layers(bdMult(next.combo));
  const film=movies[round.id];
  if(right)say({tone:'right',head:`+${num(next.log[next.log.length-1].gain)}`,text:film.title,id:round.id});
  else if(closed)say({tone:'lost',head:'It was',text:film.title,id:round.id});
  else if(pick!==null)say({tone:'wrong',head:'Not that one',text:`Clue ${next.clue+1}`});
  else say({tone:'pass',head:`Clue ${next.clue+1}`,text:`Now worth ${bdPoints[next.clue]}`});
  setAnnounce(`${right?`Right. ${film.title}.`:closed?`It was ${film.title}.`:pick!==null?'Wrong.':''} ${readOut(next)}`);
  phraseAt.current++;commit(next);load(next);
  if(bdOver(next)){
   // The log is final here, so the XP is too, even if the player leaves before the results.
   ending.current=true;awardProgress({kind:'beat',id:`beat:${Date.now()}`,at:Date.now(),solves:bdSolved(next),accuracy:next.still?0:accuracy(next)});
   m?.finish();timers.current.push(setTimeout(()=>{music.current=null;finish(next);},1900));
  }
 },[commit,finish,load,say]);

 /** One tap on a lane: a note while they fall, a poster on the way to the drop. `stamp` is when the finger landed. */
 const tap=useCallback((lane:number,stamp?:number)=>{
  const r=runRef.current,m=music.current;if(!r||!m||ending.current||bdOver(r))return;
  if(r.still){resolve(r.deck[r.pos].options[lane]);return;}
  const t=m.at(stamp),from=phraseAt.current*bdPhrase,song=bdTrack(r.track);
  road.current?.press(lane);
  let near:LiveNote|null=null;
  for(const n of notes.current)if(n.lane===lane&&n.state!=='hit'&&(!near||Math.abs(n.time-t)<Math.abs(near.time-t)))near=n;
  const off=near?t-near.time-sync.current:9;
  if(near&&Math.abs(off)<.3)sync.current=syncAfter(sync.current,off);
  const h=near?.state==='live'?judge(off):null;
  if(near&&h){
   const struck=near;notes.current=notes.current.map(n=>n===struck?{...n,state:'hit'}:n);const up=hitNote(r,h);commit(up);m.pluck(lane,h==='perfect');m.layers(bdMult(up.combo));road.current?.hit(lane,h==='perfect');
   try{navigator.vibrate?.(8);}catch{}
   return;
  }
  if(t>=beatTime(song,from+bdCallFrom)){
   const pick=r.deck[r.pos].options[lane];if(r.out.includes(pick))return;
   if(t>=beatTime(song,from+bdPhrase)){resolve(pick);return;}
   if(lock.current!==lane){lock.current=lane;setLocked(lane);m.pluck(lane,true);setAnnounce(`${movies[pick].title} picked.`);}
   return;
  }
  // Nothing there. Taps between titles are free; taps into a busy road cost a little combo.
  if(notes.current.some(n=>n.state==='live'&&Math.abs(n.time-t)<.6)){const s=strayTap(r);if(s!==r){commit(s);m.layers(bdMult(s.combo));}m.stray();}
 },[commit,resolve]);

 const live=playing&&!!run&&!run.still,shownTrack=run?.track;
 useEffect(()=>{
  const el=canvas.current;if(!live||!el||!shownTrack)return;
  const song=bdTrack(shownTrack),r=createHighway(el,song);road.current=r;
  const watch=new ResizeObserver(()=>r.resize());watch.observe(el);let raf=0;
  const step=()=>{
   raf=requestAnimationFrame(step);
   const g=runRef.current,m=music.current;if(!g||!m)return;
   const t=m.at(),from=phraseAt.current*bdPhrase;
   if(!ending.current){
    for(const n of notes.current)if(n.state==='live'&&t-sync.current>n.time+bdGood){
     n.state='gone';const s=missNote(runRef.current!);commit(s);m.layers(bdMult(s.combo));r.miss(n.lane);
    }
    if(!callOn.current&&t>=beatTime(song,from+bdCallFrom)){callOn.current=true;setCalling(true);}
    const drop=beatTime(song,from+bdPhrase);
    if(lock.current>=0&&t>=drop)resolve(g.deck[g.pos].options[lock.current]);
    else if(t-sync.current>drop+dropGrace)resolve(null);
   }
   const now=runRef.current!,round=now.deck[now.pos];
   r.draw({t,notes:notes.current,phrase:ending.current?1e6:phraseAt.current,out:round?round.options.map(o=>now.out.includes(o)):[],locked:lock.current,calling:callOn.current,mult:bdMult(now.combo)});
  };
  raf=requestAnimationFrame(step);
  return()=>{cancelAnimationFrame(raf);watch.disconnect();road.current=null;};
 },[live,shownTrack,commit,resolve]);

 /* ---------- Pause, with a count back in ---------- */
 const hold=useCallback(()=>{if(!playing||ending.current)return;music.current?.pause();setPaused('menu');},[playing]);
 const back=useCallback(()=>setPaused(3),[]);
 useEffect(()=>{
  if(typeof paused!=='number')return;
  const id=setTimeout(()=>{if(paused>1)setPaused((paused-1) as 1|2);else{setPaused(false);void music.current?.resume();shell.current?.focus({preventScroll:true});}},550);
  return()=>clearTimeout(id);
 },[paused]);
 useEffect(()=>{
  if(!playing)return;
  const key=(e:KeyboardEvent)=>{
   if(e.metaKey||e.ctrlKey||e.altKey)return;
   if(!e.repeat&&(e.key==='Escape'||e.key==='p'||e.key==='P')){e.preventDefault();if(paused==='menu')back();else hold();return;}
   if(paused||e.repeat)return;
   const lane=laneOf(e.key);if(lane>=0){e.preventDefault();tap(lane,e.timeStamp);}
  };
  const hide=()=>{if(document.hidden)hold();};
  window.addEventListener('keydown',key);document.addEventListener('visibilitychange',hide);
  return()=>{window.removeEventListener('keydown',key);document.removeEventListener('visibilitychange',hide);};
 },[playing,paused,tap,hold,back]);

 const home=()=>window.history.replaceState(null,'','?beat=1');
 function toSetup(){quiet();keep({...saveRef.current,sync:sync.current});setPhase('setup');setPaused(false);runRef.current=null;setRun(null);setChallenge(null);home();}
 function fresh(){const r=runRef.current;setChallenge(null);home();begin(r?.pool??pool,newSeed(),r?.track??track,r?.still??still);}
 function toggleMute(){const muted=!saveRef.current.muted;music.current?.mute(muted);keep({...saveRef.current,muted});}
 async function send(text:string){
  setFallback('');
  try{if(typeof navigator.share==='function'){await navigator.share({text});setNote('Shared.');return;}}
  catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);setNote('Copied. Paste it anywhere.');}
  catch{setFallback(text);setNote('Copy the text below.');}
 }

 const round=run?.deck[Math.min(run.pos,run.deck.length-1)],mult=bdMult(run?.combo??0),target=challenge&&run&&run.seed===challenge.seed&&run.pool===challenge.pool?challenge.target:0;
 const over=!!run&&bdOver(run),calm=!!run?.still,stop=(e:ReactPointerEvent)=>e.preventDefault();
 const play=playing&&run&&round?<div ref={shell} className="bd-play" role="dialog" aria-modal="true" aria-label="Beat Drop" tabIndex={-1} data-still={calm} data-calling={calling} data-mult={mult} style={{'--bd-beat':`${60/bdTrack(run.track).bpm}s`} as CSSProperties}>
  <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announce}</p>
  <div className="bd-hud">
   <div className="bd-score"><b>{num(run.points)}</b><span>{target?`Beat ${num(target)}`:'Points'}</span></div>
   <div className="bd-combo" data-on={run.combo>1}><b>{run.combo}</b><span>Combo</span></div>
   <button type="button" className="bd-round" aria-label={save.muted?'Turn the music on':'Mute the music'} aria-pressed={save.muted} onPointerDown={stop} onClick={toggleMute}>{save.muted?<VolumeX size={22} aria-hidden="true"/>:<Volume2 size={22} aria-hidden="true"/>}</button>
   <button type="button" className="bd-round" aria-label="Pause" onClick={hold}><Pause size={22} aria-hidden="true"/></button>
  </div>
  <ol className="bd-layers" aria-label={`${mult} of 4 layers playing`}>{bdLayers.map((l,i)=><li key={l} data-on={i<mult}><i style={{transform:`scaleX(${i<mult?1:i===mult?layerFill(run.combo):0})`}}/><span>{l}</span></li>)}<li className="bd-mult" key={`x${mult}`}>×{mult}</li></ol>
  <div className="bd-floor">
   <section className="bd-clues" aria-label="Clues">
    <div className="bd-set" role="img" aria-label={`Title ${Math.min(run.pos+1,run.deck.length)} of ${run.deck.length}`}>{run.deck.map((_,i)=><i key={i} data-state={run.log[i]?`c${run.log[i].clue}`:i===run.pos?'now':undefined}/>)}</div>
    {!over&&<ol key={run.pos}>{round.clues.slice(0,run.clue+1).map((c,i)=><li key={i} data-now={i===run.clue}><b>{bdPoints[i]}</b><p>{c}</p></li>)}</ol>}
    {calm&&!over&&<button type="button" className="bd-next" onClick={()=>resolve(null)}>{run.clue<2?`Show clue ${run.clue+2}`:'Skip this one'}</button>}
   </section>
   <div className="bd-stage">
    {!calm&&<div className="bd-road"><canvas ref={canvas} aria-hidden="true" onPointerDown={e=>{e.preventDefault();const l=road.current?.laneAt(e.clientX);if(l!==undefined&&!paused)tap(l,e.timeStamp);}}/></div>}
    {flash&&<div className="bd-flash" key={flash.key} data-tone={flash.tone} aria-hidden="true">{flash.id!==undefined&&<Art slug={posters?.get(flash.id)} title={movies[flash.id].title} className="bd-art"/>}<span><b>{flash.head}</b><em>{flash.text}</em></span></div>}
    <div className="bd-pads">{round.options.map((o,i)=>{const out=run.out.includes(o);return <button type="button" key={o} className="bd-pad" data-lane={i+1} data-out={out} data-picked={locked===i} disabled={over||calm&&out} aria-disabled={out} aria-label={`${movies[o].title}${out?', crossed out':locked===i?', picked':''}`}
     onPointerDown={e=>{if(calm)return;e.preventDefault();if(!paused)tap(i,e.timeStamp);}} onClick={e=>{if(calm||e.detail===0)tap(i);}}><Art slug={posters?.get(o)} title={movies[o].title} className="bd-art"/><b>{movies[o].title}</b><kbd aria-hidden="true">{calm?i+1:laneKeys[i]}</kbd></button>;})}</div>
   </div>
   <ul className="bd-list" aria-label="Set list">{run.log.map(x=><li key={x.id} data-clue={x.clue}><Art slug={posters?.get(x.id)} title={movies[x.id].title} className="bd-art"/><span><b>{movies[x.id].title}</b><small>{x.clue?`+${num(x.gain)}`:'Missed'}</small></span></li>)}</ul>
  </div>
  {paused&&<div className="bd-paused">{paused==='menu'?<div role="group" aria-label="Paused"><h2>Paused</h2><button type="button" className="practice-primary" autoFocus onClick={back}><Play size={20} aria-hidden="true"/>Keep playing</button><button type="button" className="bd-quiet" onClick={toSetup}>End the set</button></div>:<strong key={paused} role="status">{paused}</strong>}</div>}
 </div>:null;

 const picked=bdTrack(track),best=bdBest(save.bests,run??{track,pool:challenge?.pool??pool,still});
 return <section className="practice-area bd-area" aria-label="Beat Drop">
  <div className="practice-nav"><button type="button" className="text-button" onClick={()=>{quiet();onBack();}}>Back to game intro</button>{phase==='end'&&run&&<span className="practice-badge">{run.still?'BEAT DROP':bdTrack(run.track).name.toUpperCase()} · {poolLabel(run.pool).toUpperCase()}</span>}</div>
  {play&&createPortal(play,document.body)}

  {phase==='setup'&&<div className="practice-panel bd-setup">
   <div className="bd-intro">
    <div className="bd-intro-copy">
     <h1 id="bd-title" tabIndex={-1} ref={heading}>Beat <em>Drop</em></h1>
     <p className="practice-lede">Tap the notes in time while you read the clue. When the beat drops, hit the right movie.</p>
     <ul className="bd-rules">
      <li><b>300</b>Call it on the first clue for the most. Not sure? Let the drop pass and get another clue.</li>
      <li><b>×4</b>Your combo builds the song. More layers, more points.</li>
      <li><Headphones size={24} aria-hidden="true"/>Sound on. Headphones are fine: the game learns your timing as you tap.</li>
     </ul>
    </div>
    <BeatArt/>
   </div>
   {failed&&<p className="bd-error" role="alert">The posters didn’t load. <button type="button" className="text-button" onClick={()=>{setFailed(false);setAttempt(a=>a+1);}}>Try again</button></p>}
   {challenge&&<div className="bd-dare"><strong>Beat {num(challenge.target)} points</strong><p>A friend sent you this set. Same titles, same notes. {poolLabel(challenge.pool)}{still?'':`, ${picked.name}`}.</p></div>}
   {!challenge&&<>
    <fieldset className="practice-field"><legend>How you play</legend><div className="practice-choices"><button type="button" aria-pressed={!still} onClick={()=>setStill(false)}>On the beat</button><button type="button" aria-pressed={still} onClick={()=>setStill(true)}>No rhythm</button></div></fieldset>
    {still&&<p className="bd-mode-note">Same clues and posters, no notes and no clock. Every right answer adds a layer to the song.</p>}
    <fieldset className="practice-field"><legend>Track</legend><div className="bd-tracks">{bdTracks.map(t=>{const b=bdBest(save.bests,{track:t.id,pool,still:false});return <button type="button" key={t.id} className="bd-track" data-track={t.id} data-live={hearing&&t.id===track} aria-pressed={t.id===track} style={{'--bd-beat':`${60/t.bpm}s`} as CSSProperties} onClick={()=>choose(t.id)}><span className="bd-eq" aria-hidden="true"><i/><i/><i/><i/><i/></span><b>{t.name}</b><span>{t.style}, {t.bpm} BPM</span>{!still&&<small>{t.level}{b?` · best ${num(b)}`:''}</small>}</button>;})}</div></fieldset>
    <fieldset className="practice-field"><legend>Pool</legend><div className="practice-choices">{practicePools.map(o=><button type="button" key={o.value} aria-pressed={o.value===pool} onClick={()=>setPool(o.value)}>{o.label}</button>)}</div></fieldset>
   </>}
   <div className="bd-go"><button type="button" className="practice-primary" disabled={!posters} onClick={()=>challenge?begin(challenge.pool,challenge.seed,track,still):begin(pool,newSeed(),track,still)}>{!posters?'Loading posters…':challenge?'Accept the challenge':'Start the set'}</button>
    <button type="button" className="bd-hear" onClick={()=>hearing?quiet():hear(track)}>{hearing?<><Square size={17} aria-hidden="true"/>Stop</>:<><Play size={18} aria-hidden="true"/>Hear {picked.name}</>}</button>
    {challenge?<button type="button" className="text-button" onClick={toSetup}>Play my own set</button>:still&&best?<span>Your best: <b>{num(best)}</b></span>:null}</div>
  </div>}

  {phase==='end'&&run&&<div className="practice-panel practice-end-panel">
   <p className="sr-only" role="status">{bdSolved(run)} of {run.deck.length} titles.{isBest?' New best!':''}</p>
   <h1 id="bd-title" tabIndex={-1} ref={heading} aria-label={`${run.points} points.`}><CountUp value={run.points}/> <em>points.</em></h1>
   <p className="bd-verdict">{bdVerdict(run)}</p>
   {isBest&&<p className="practice-newbest"><Trophy size={18} aria-hidden="true"/>New best!</p>}
   {target>0&&<p className="bd-versus" data-won={run.points>target}>{run.points>target?`Challenge beaten by ${num(run.points-target)} points.`:run.points===target?'Dead heat. Exactly the same score.':`${num(target-run.points)} points short of ${num(target)}.`}</p>}
   <div className="practice-stats"><div><b>{bdSolved(run)}/{run.deck.length}</b><span>Titles</span></div>{run.still?<div><b>×{bdMult(run.bestCombo)}</b><span>Best layer</span></div>:<div><b>{accuracy(run)}%</b><span>On beat</span></div>}<div><b>{run.still?num(best):run.bestCombo}</b><span>{run.still?'Personal best':'Best combo'}</span></div></div>
   {!run.still&&<div className="bd-tally" role="img" aria-label={`${run.perfect} perfect, ${run.good} good, ${run.missed} missed`}>{([['perfect',run.perfect],['good',run.good],['missed',run.missed]] as const).map(([k,n])=>n>0&&<span key={k} data-kind={k} style={{flexGrow:n}}/>)}<p>{run.perfect} perfect, {run.good} good, {run.missed} missed</p></div>}
   <div className="practice-actions">
    <button type="button" className="practice-primary" onClick={fresh}><RotateCcw size={18} aria-hidden="true"/>Play another set</button>
    <button type="button" className="practice-share" onClick={()=>void send(bdShareText(run))}><Link2 size={18} aria-hidden="true"/>Challenge a friend</button>
    <button type="button" className="text-button" onClick={toSetup}>Change track</button>
   </div>
   <p className="practice-share-note" role="status">{note||'Your link plays the same titles and notes, with your score to beat.'}</p>
   {fallback&&<textarea className="practice-share-text" readOnly rows={5} aria-label="Result text to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}
   <h2 className="bd-sub">Tonight’s set list</h2>
   <ol className="bd-haul">{run.log.map(x=><li key={x.id} data-clue={x.clue}><Art slug={posters?.get(x.id)} title={movies[x.id].title} className="bd-art"/><b>{movies[x.id].title}</b><small>{x.clue?`+${num(x.gain)} on clue ${x.clue}`:'Missed'}</small></li>)}</ol>
   <ShareCardButton data={bdCardData(run,isBest)}/>
  </div>}
 </section>;
}

/** Decoration for the setup panel: four lanes playing themselves. */
function BeatArt(){
 return <span className="bd-demo" aria-hidden="true"><span className="bd-demo-road">{[0,1,2,3,2,1].map((l,i)=><u key={i} style={{'--l':l,'--i':i} as CSSProperties}/>)}</span><span className="bd-demo-pads">{['jaws','pathaan','titanic','shrek'].map(p=><i key={p} style={{'--p':`url(${posterUrl(p)})`} as CSSProperties}/>)}</span></span>;
}
