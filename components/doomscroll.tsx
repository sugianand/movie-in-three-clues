'use client';
import {useCallback,useEffect,useRef,useState,type CSSProperties,type PointerEvent as ReactPointerEvent,type MouseEvent as ReactMouseEvent} from 'react';
import {createPortal} from 'react-dom';
import {BatteryCharging,BatteryLow,BatteryWarning,Calendar,Check,ChevronsUp,Flame,Heart,Link2,MessageCircle,Pause,Play,Quote,RotateCcw,Smartphone,Smile,Star,Trophy,Tv,Users,X,Zap,ZoomIn,type LucideIcon} from 'lucide-react';
import {Art} from '@/components/cap-game';
import {CountUp,usePrimeJuice} from '@/components/juice';
import {ShareCardButton} from '@/components/share-card-button';
import {launchConfetti} from '@/lib/confetti';
import {answerPost,batteryAt,buildFeed,dieOut,dsBest,dsBigCharge,dsCalmFeed,dsCardData,dsCharge,dsChannels,dsClock,dsDawn,dsEnding,dsFinished,dsHeat,dsHits,dsHourLine,dsMultiplier,dsShareText,dsStorageKey,dsStrips,nextPost,parseDsBests,pictureOptions,saveDsBest,screenTime,settled,startScroll,type DsBests,type DsKind,type DsLog,type DsPost,type DsRun} from '@/lib/doomscroll';
import {movies} from '@/lib/game';
import {juice,vibrate} from '@/lib/juice';
import {playChain,playJuice} from '@/lib/juice-sound';
import {buildPosterIndex,posterMap,posterSourcesUrl,posterUrl,type PosterSources} from '@/lib/poster-peek';
import {poolIndices,practicePools,type PracticePool} from '@/lib/practice';
import {awardProgress} from '@/lib/progression-store';
import {newSeed,parseChallenge} from '@/lib/rewind';

const reduced=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const readBests=()=>{try{return parseDsBests(localStorage.getItem(dsStorageKey));}catch{return {};}};
const writeBests=(bests:DsBests)=>{try{localStorage.setItem(dsStorageKey,JSON.stringify({bests}));}catch{}};
const param=(k:string)=>new URLSearchParams(window.location.search).get(k);
const firstChallenge=()=>parseChallenge(param('scroll'));
const poolLabel=(p:PracticePool)=>practicePools.find(o=>o.value===p)?.label??'';
const icons:Record<DsKind,LucideIcon>={zoom:ZoomIn,first:Calendar,emoji:Smile,cast:Star,cap:MessageCircle,clue:Quote,glitch:Tv,link:Users};
const n=(v:number)=>v.toLocaleString('en-US');
const postIds=(p:DsPost)=>[...p.posters,...p.options.flatMap(o=>o.id===undefined||!pictureOptions(p)?[]:[o.id])];
/** A tap that becomes a scroll needs this many pixels. */
const flick=64;

/* ---------- One post ---------- */
function Post({post,log,slugs,live,onPick}:{post:DsPost;log:DsLog|undefined;slugs:Map<number,string>;live:boolean;onPick:(i:number,e:ReactMouseEvent<HTMLButtonElement>)=>void}){
 const Icon=icons[post.kind],pics=pictureOptions(post),state=(i:number)=>!log?undefined:i===post.answer?'right':i===log.pick?'wrong':'rest';
 const src=(id:number)=>{const s=slugs.get(id);return s?`url(${posterUrl(s)})`:undefined;};
 return <article className="ds-post" data-kind={post.kind} data-mark={log?.mark} data-charger={post.charger} data-options={post.options.length} data-live={live} inert={!live}>
  <div className="ds-ask">
   <p>{post.charger?<><BatteryCharging size={18} aria-hidden="true"/>Charger: +{dsBigCharge}%</>:<><Icon size={18} aria-hidden="true"/>{dsChannels[post.kind]}</>}</p>
   <h2 tabIndex={-1}>{log?post.fact:post.ask}</h2>
  </div>
  {post.text&&(post.kind==='emoji'?<p className="ds-emoji">{post.text}</p>:<p className="ds-quote">{post.text}</p>)}
  {post.kind==='zoom'&&<div className="ds-media"><span className="ds-zoom"><i style={{backgroundImage:src(post.posters[0]),transformOrigin:`${post.look[0]}% ${post.look[1]}%`}}/></span></div>}
  {post.kind==='glitch'&&<div className="ds-media"><span className="ds-glitch">{post.strips.map((own,at)=><i key={own} style={{backgroundImage:src(post.posters[0]),backgroundPosition:`50% ${own/(dsStrips-1)*100}%`,'--at':log?own:at,'--off':log?0:(at%2?1:-1)*(3+own%3*2)} as CSSProperties}/>)}</span></div>}
  {post.kind==='cap'&&<div className="ds-media"><span className="ds-one"><Art slug={slugs.get(post.posters[0])} title={movies[post.posters[0]].title} className="ds-art"/></span></div>}
  {post.kind==='link'&&<div className="ds-media ds-trio">{post.posters.map(id=><figure key={id}><Art slug={slugs.get(id)} title={movies[id].title} className="ds-art"/><figcaption>{movies[id].title}</figcaption></figure>)}</div>}
  <div className={pics?'ds-tiles':'ds-answers'} role="group" aria-label="Answers">{post.options.map((o,i)=><button type="button" key={i} data-pick={i} data-state={state(i)} disabled={!!log} onClick={e=>onPick(i,e)}>
   {pics&&o.id!==undefined&&<Art slug={slugs.get(o.id)} title={o.label} className="ds-art"/>}
   <b>{o.label}</b>
   {log&&post.kind==='first'&&o.id!==undefined&&<em>{movies[o.id].year}</em>}
   {state(i)==='right'?<Check className="ds-tick" size={20} aria-hidden="true"/>:state(i)==='wrong'?<X className="ds-tick" size={20} aria-hidden="true"/>:null}
  </button>)}</div>
 </article>;
}

/* ---------- The mode ---------- */
type Phase='setup'|'play'|'dead'|'end';
export function DoomscrollGame({onBack}:{onBack:()=>void}){
 const [slugs,setSlugs]=useState<Map<number,string>|null>(null),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 const [bests,setBests]=useState<DsBests>(readBests),[pool,setPool]=useState<PracticePool>('mixed'),[challenge,setChallenge]=useState(firstChallenge);
 const [calm,setCalm]=useState(()=>challenge?param('calm')==='1':reduced());
 const [phase,setPhase]=useState<Phase>('setup'),[run,setRun]=useState<DsRun|null>(null),[paused,setPaused]=useState(false);
 const [isBest,setIsBest]=useState(false),[announce,setAnnounce]=useState(''),[note,setNote]=useState(''),[fallback,setFallback]=useState('');
 const heading=useRef<HTMLHeadingElement>(null),shell=useRef<HTMLDivElement>(null),track=useRef<HTMLDivElement>(null),cell=useRef<HTMLSpanElement>(null);
 const runRef=useRef<DsRun|null>(null),runId=useRef(''),spent=useRef(0),advanceIn=useRef(0),shots=useRef(new Map<number,HTMLImageElement>());
 usePrimeJuice();
 const commit=useCallback((r:DsRun)=>{runRef.current=r;setRun(r);},[]);

 useEffect(()=>{
  let on=true;
  fetch(posterSourcesUrl).then(r=>{if(!r.ok)throw new Error('poster list');return r.json();}).then(d=>{if(on)setSlugs(posterMap(buildPosterIndex(d as PosterSources),movies,movies.keys()));}).catch(()=>{if(on)setFailed(true);});
  return()=>{on=false;};
 },[attempt]);
 const playing=phase==='play'||phase==='dead',screen=playing?'play':phase;
 useEffect(()=>{window.scrollTo({top:0});if(screen!=='play')heading.current?.focus({preventScroll:true});},[screen]);
 // The feed covers the page while it runs, so the page behind must not scroll or take focus.
 useEffect(()=>{
  if(!playing)return;
  const root=document.documentElement,was=root.style.overflow,behind=[...document.querySelectorAll<HTMLElement>('body header, body main')];
  root.style.overflow='hidden';behind.forEach(b=>{b.inert=true;});
  return()=>{root.style.overflow=was;behind.forEach(b=>{b.inert=false;});};
 },[playing]);
 const target=challenge&&run?.seed===challenge.seed&&run.pool===challenge.pool&&run.calm===(param('calm')==='1')?challenge.target:0;

 const load=useCallback((r:DsRun)=>{
  if(!slugs)return;
  for(const p of r.posts.slice(r.pos,r.pos+4))for(const id of postIds(p)){const s=slugs.get(id);if(s&&!shots.current.has(id)){const img=new Image();img.src=posterUrl(s);shots.current.set(id,img);}}
 },[slugs]);
 const home=(q='?scroll=1')=>window.history.replaceState(null,'',q);
 function begin(p:PracticePool,seed:string){
  if(!slugs)return;
  const all=[...slugs.keys()].filter(i=>p==='mixed'?movies[i].region!=='tv':movies[i].region===p);
  const r=startScroll(p,seed,buildFeed(poolIndices(p,'all',i=>slugs.has(i)),all,movies,seed,calm?dsCalmFeed:undefined),calm);
  runId.current=`scroll:${Date.now()}`;shots.current.clear();spent.current=0;advanceIn.current=0;load(r);commit(r);
  setIsBest(false);setNote('');setFallback('');setPaused(false);setAnnounce('');setPhase('play');playJuice('round');
 }
 function fresh(){setChallenge(null);home();begin(run?.pool??pool,newSeed());}
 function toSetup(){setPhase('setup');runRef.current=null;setRun(null);setChallenge(null);setPaused(false);home();}

 const finish=useCallback((r:DsRun)=>{
  const {bests:next,isBest:best}=saveDsBest(readBests(),r),beat=target>0&&r.likes>target;
  writeBests(next);setBests(next);setIsBest(best);setPhase('end');
  if(best&&r.likes>0||beat)juice('best');else playJuice('finish');
  setAnnounce(`${dsEnding(r)} ${n(r.likes)} likes, ${dsHits(r)} right.${best&&r.likes>0?' New best!':''}${target?beat?' You beat the challenge!':` The score to beat was ${n(target)}.`:''}`);
 },[target]);
 /** The run is over: pay the XP right away, show the dead phone for a moment, then the results. */
 const close=useCallback((r:DsRun)=>{
  commit(r);setPhase('dead');
  if(r.log.length)awardProgress({kind:'scroll',id:runId.current,at:Date.now(),hits:dsHits(r),streak:r.bestStreak});
  if(dsFinished(r))launchConfetti({big:true});else{playJuice('wrong');vibrate('wrong');}
 },[commit]);
 useEffect(()=>{
  if(phase!=='dead')return;
  const t=setTimeout(()=>{const r=runRef.current;if(r)finish(r);},1700);return()=>clearTimeout(t);
 },[phase,finish]);

 const advance=useCallback(()=>{
  const r=runRef.current;if(!r||!settled(r))return;
  advanceIn.current=0;
  const next=nextPost(r);if(next.over){close(next);return;}
  spent.current=0;load(next);commit(next);
 },[close,commit,load]);
 // Each post opens with focus on its question, so a screen reader reads it and Tab goes to its answers.
 useEffect(()=>{if(phase==='play'&&!paused)shell.current?.querySelector<HTMLElement>('.ds-post[data-live=true] h2')?.focus({preventScroll:true});},[phase,paused,run?.pos,run?.seed]);

 const hearts=useCallback((x:number,y:number,text:string,big:boolean)=>{
  const box=shell.current;if(!box)return;
  const el=document.createElement('div');el.className='ds-burst';el.setAttribute('aria-hidden','true');el.style.left=`${x}px`;el.style.top=`${y}px`;
  const gain=document.createElement('b');gain.textContent=text;el.appendChild(gain);
  if(!reduced())for(let i=0;i<(big?14:8);i++){
   const h=document.createElement('i'),side=(Math.random()-.5)*190;h.textContent='♥';
   h.style.setProperty('--x',`${side}px`);h.style.setProperty('--y',`${-110-Math.random()*190}px`);h.style.setProperty('--r',`${side*.3}deg`);h.style.setProperty('--s',`${.7+Math.random()*1.3}`);h.style.animationDelay=`${Math.random()*120}ms`;el.appendChild(h);
  }
  box.appendChild(el);setTimeout(()=>el.remove(),1200);
 },[]);

 const answer=useCallback((pick:number,at?:{x:number;y:number})=>{
  const r=runRef.current;if(!r||r.over||settled(r))return;
  const next=answerPost(r,pick,spent.current);if(next===r)return;
  if(next.log.length===r.log.length){close(next);return;}
  const last=next.log[next.log.length-1],p=r.posts[r.pos];
  if(last.mark==='hit'){
   const up=dsMultiplier(next.streak)>dsMultiplier(r.streak);
   if(at)hearts(at.x,at.y,`+${last.likes}`,up||p.charger);
   playChain(Math.min(14,next.streak));if(up)playJuice('streak');vibrate(up?'streak':'correct');
   setAnnounce(`Right. Plus ${last.likes} likes. Battery ${Math.round(next.battery)} percent.`);
  }else if(last.mark==='miss'){playJuice('wrong');vibrate('wrong');setAnnounce(`Wrong. ${p.fact}. Battery ${Math.round(next.battery)} percent.`);}
  if(next.over){close(next);return;}
  commit(next);
  if(last.mark==='skip'){setAnnounce(`Skipped. Battery ${Math.round(next.battery)} percent.`);advance();return;}
  const hour=!next.calm&&!!dsHourLine(next.log.length);
  advanceIn.current=next.calm?last.mark==='hit'?1300:3200:hour?1900:last.mark==='hit'?700:1800;
 },[advance,close,commit,hearts]);
 const scrollOn=useCallback(()=>{const r=runRef.current;if(!r||r.over)return;if(settled(r))advance();else answer(-1);},[advance,answer]);

 /* One clock for the whole run: it drains the battery, waits for posters and turns the page after a verdict. */
 useEffect(()=>{
  if(phase!=='play'||paused)return;
  let raf=0,last=performance.now(),waited=0,pos=-1;
  const step=(now:number)=>{
   raf=requestAnimationFrame(step);
   const r=runRef.current,dt=Math.min(120,now-last);last=now;if(!r||r.over)return;
   if(pos!==r.pos){pos=r.pos;waited=0;}
   if(settled(r)){if(advanceIn.current>0){advanceIn.current-=dt;if(advanceIn.current<=0)advance();}}
   else if(waited<5000&&postIds(r.posts[r.pos]).some(id=>shots.current.get(id)?.complete===false))waited+=dt;
   else spent.current+=dt;
   const left=batteryAt(r,spent.current),box=cell.current;
   if(box){const shown=Math.ceil(left);if(box.dataset.n!==String(shown)){box.dataset.n=String(shown);box.textContent=`${shown}`;shell.current?.setAttribute('data-low',String(left<=20));}box.parentElement?.style.setProperty('--lvl',`${left}%`);}
   if(left<=0&&!settled(r))close(dieOut(r));
  };
  raf=requestAnimationFrame(step);return()=>cancelAnimationFrame(raf);
 },[phase,paused,advance,close]);

 useEffect(()=>{
  if(phase!=='play')return;
  const key=(e:KeyboardEvent)=>{
   if(e.repeat||e.metaKey||e.ctrlKey||e.altKey)return;
   if(e.key==='Escape'||e.key==='p'||e.key==='P'){e.preventDefault();setPaused(p=>!p);return;}
   if(paused)return;
   if(e.key==='ArrowDown'||e.key==='PageDown'){e.preventDefault();scrollOn();return;}
   const b=/^[1-4]$/.test(e.key)?shell.current?.querySelector<HTMLButtonElement>(`.ds-post[data-live=true] [data-pick="${Number(e.key)-1}"]`):null;
   if(b){e.preventDefault();b.click();}
  };
  const hide=()=>{if(document.hidden)setPaused(true);};
  window.addEventListener('keydown',key);document.addEventListener('visibilitychange',hide);
  return()=>{window.removeEventListener('keydown',key);document.removeEventListener('visibilitychange',hide);};
 },[phase,paused,scrollOn]);

 /* Swiping: the feed follows the finger, and a flick up moves on. A wheel does the same, one post a spin. */
 const drag=useRef<{id:number;y:number;at:number;moved:boolean}|null>(null),blockClick=useRef(0),wheel=useRef({sum:0,at:0,hold:0});
 const pull=(px:number|null)=>{const t=track.current;if(!t)return;t.style.setProperty('--drag',`${px??0}px`);t.dataset.held=String(px!==null);};
 const down=(e:ReactPointerEvent)=>{if(paused||phase!=='play'||e.button!==0||drag.current)return;drag.current={id:e.pointerId,y:e.clientY,at:performance.now(),moved:false};};
 const move=(e:ReactPointerEvent<HTMLDivElement>)=>{
  const d=drag.current;if(!d||d.id!==e.pointerId)return;
  const dy=e.clientY-d.y;if(!d.moved&&Math.abs(dy)<12)return;
  if(!d.moved){d.moved=true;try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}}
  pull(dy<0?dy:dy*.2);
 };
 const lift=(e:ReactPointerEvent,cancelled=false)=>{
  const d=drag.current;if(!d||d.id!==e.pointerId)return;drag.current=null;if(!d.moved)return;
  const dy=e.clientY-d.y,fast=dy/Math.max(1,performance.now()-d.at)<-.5&&dy<-30;
  blockClick.current=performance.now()+80;pull(null);if(!cancelled&&(dy<-flick||fast))scrollOn();
 };
 const spin=(e:React.WheelEvent)=>{
  const now=performance.now(),w=wheel.current;if(paused||now<w.hold)return;
  if(now-w.at>220)w.sum=0;w.at=now;w.sum+=e.deltaY;
  if(w.sum>90){w.sum=0;w.hold=now+750;scrollOn();}
 };
 const pick=(i:number,e:ReactMouseEvent<HTMLButtonElement>)=>{
  if(performance.now()<blockClick.current)return;
  const b=e.currentTarget.getBoundingClientRect(),o=shell.current?.getBoundingClientRect();
  answer(i,{x:(e.clientX||b.left+b.width/2)-(o?.left??0),y:(e.clientY||b.top+b.height/2)-(o?.top??0)});
 };

 async function send(text:string){
  setFallback('');
  try{if(typeof navigator.share==='function'){await navigator.share({text});setNote('Shared.');return;}}
  catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);setNote('Copied. Paste it anywhere.');}
  catch{setFallback(text);setNote('Copy the text below.');}
 }

 const mult=dsMultiplier(run?.streak??0),best=dsBest(bests,run?.pool??pool,run?.calm??calm),done=run?run.log.length:0;
 const clock=dsClock(done),hour=run&&!run.calm&&settled(run)&&!run.over?dsHourLine(done):'',last=run?.log[run.pos];
 const play=playing&&run&&slugs?<div ref={shell} className="ds-play" role="dialog" aria-modal="true" aria-label="Doomscroll" data-phase={phase} data-heat={mult} data-calm={run.calm} style={{'--dawn':`${Math.round((run.calm?0:dsDawn(done))*100)}%`} as CSSProperties}>
  <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{announce}</p>
  <div className="ds-side ds-night" aria-hidden="true">{run.calm?<><b>{Math.min(run.posts.length,run.pos+1)}</b><span>of {run.posts.length} posts</span></>:<><b>{clock.split(' ')[0]}</b><span>{clock.split(' ')[1]}</span></>}</div>
  <div className="ds-phone">
   <div className="ds-bar">
    <b className="ds-time">{run.calm?`${Math.min(run.posts.length,run.pos+1)}/${run.posts.length}`:clock}</b>
    {target>0&&<span className="ds-beat" data-won={run.likes>target}>{run.likes>target?'Beaten!':`Beat ${n(target)}`}</span>}
    <span className="ds-battery" data-mark={last?.mark} key={last&&last.mark!=='skip'?`b${run.pos}`:'b'} role="img" aria-label={`Battery ${Math.ceil(run.battery)} percent`} style={{'--lvl':`${run.battery}%`} as CSSProperties}><i/><Zap size={14} aria-hidden="true"/><span ref={cell}>{Math.ceil(run.battery)}</span></span>
    <button type="button" className="ds-pause" aria-label="Pause" onClick={()=>setPaused(true)}><Pause size={20} aria-hidden="true"/></button>
   </div>
   <div className="ds-feed" onPointerDown={down} onPointerMove={move} onPointerUp={e=>lift(e)} onPointerCancel={e=>lift(e,true)} onWheel={spin}>
    <div className="ds-track" ref={track} style={{'--pos':run.pos} as CSSProperties}>
     {run.posts.slice(Math.max(0,run.pos-1),run.pos+2).map((p,k)=>{const i=Math.max(0,run.pos-1)+k;return <div className="ds-slot" key={`${run.seed}-${i}`} style={{'--i':i} as CSSProperties}><Post post={p} log={run.log[i]} slugs={slugs} live={i===run.pos&&phase==='play'&&!paused} onPick={pick}/></div>;})}
    </div>
    <div className="ds-rail">
     <div className="ds-like" key={`l${run.likes}`}><Heart size={32} aria-hidden="true"/><b>{run.likes>=1e4?`${(Math.floor(run.likes/100)/10).toFixed(1)}K`:n(run.likes)}</b><span className="sr-only">likes</span></div>
     <div className="ds-heat" data-heat={mult} key={`h${mult}`}><Flame size={32} aria-hidden="true"/><b>{mult>1?`×${mult}`:run.streak}</b><span>{dsHeat(run.streak)}</span></div>
     <button type="button" className="ds-skip" aria-label={last?'Next post':'Skip this post, costs 8 percent battery'} onClick={scrollOn}><ChevronsUp size={28} aria-hidden="true"/><span>{last?'Next':'Skip'}</span></button>
    </div>
    {hour&&<p className="ds-hour" key={hour} role="status">{hour}</p>}
   </div>
   {phase==='dead'&&<div className="ds-dead">{dsFinished(run)?<BatteryCharging size={72} aria-hidden="true"/>:<BatteryWarning size={72} aria-hidden="true"/>}<b>{dsEnding(run)}</b></div>}
   {paused&&phase==='play'&&<div className="ds-dead ds-paused" role="group" aria-label="Paused"><h2>Paused</h2><button type="button" className="practice-primary" autoFocus onClick={()=>setPaused(false)}><Play size={20} aria-hidden="true"/>Keep scrolling</button><button type="button" className="ds-quiet" onClick={toSetup}>Put the phone down</button></div>}
  </div>
  <ul className="ds-side ds-keys" aria-hidden="true"><li><kbd>1</kbd>to<kbd>4</kbd>answer</li><li><kbd>↓</kbd>skip, costs 8%</li><li><kbd>Esc</kbd>pause</li></ul>
 </div>:null;

 const times=run&&phase==='end'?screenTime(run):[],wrong=run&&phase==='end'?run.log.map((l,i)=>({l,p:run.posts[i],i})).filter(x=>x.l.mark!=='hit'):[];
 return <section className="practice-area ds-area" aria-label="Doomscroll">
  <div className="practice-nav"><button type="button" className="text-button" onClick={onBack}>Back to game intro</button>{phase==='end'&&run&&<span className="practice-badge">DOOMSCROLL · {poolLabel(run.pool).toUpperCase()}</span>}</div>
  {play&&createPortal(play,document.body)}

  {phase==='setup'&&<div className="practice-panel ds-setup">
   <div className="ds-intro">
    <div className="ds-intro-copy">
     <h1 id="ds-title" tabIndex={-1} ref={heading}>Doom<em>scroll</em></h1>
     <p className="practice-lede">It’s 11 PM and the feed never stops. Every post is a five-second movie puzzle. How late can you stay up?</p>
     <ul className="ds-rules">
      <li><b><BatteryLow size={20} aria-hidden="true"/></b>Your battery is always draining. When it dies, the night is over.</li>
      <li><b><Zap size={18} aria-hidden="true"/>{dsCharge}%</b>Right answers charge it. Every tenth post is a charger worth {dsBigCharge}%.</li>
      <li><b><Flame size={18} aria-hidden="true"/>×5</b>Streaks go viral. 5, 10 and 20 in a row multiply your likes.</li>
     </ul>
    </div>
    <FeedArt/>
   </div>
   {failed&&<p className="ds-error" role="alert">The posters didn’t load. <button type="button" className="text-button" onClick={()=>{setFailed(false);setAttempt(a=>a+1);}}>Try again</button></p>}
   {challenge&&<div className="ds-dare"><strong>Beat {n(challenge.target)} likes</strong><p>A friend sent you their feed. Same posts, same order. {poolLabel(challenge.pool)}{calm?', no clock':''}.</p></div>}
   {!challenge&&<><fieldset className="practice-field"><legend>Feed</legend><div className="practice-choices">{practicePools.map(o=><button type="button" key={o.value} aria-pressed={o.value===pool} onClick={()=>setPool(o.value)}>{o.label}</button>)}</div></fieldset>
   <fieldset className="practice-field"><legend>Battery</legend><div className="practice-choices"><button type="button" aria-pressed={!calm} onClick={()=>setCalm(false)}>Always draining</button><button type="button" aria-pressed={calm} onClick={()=>setCalm(true)}>No clock</button></div></fieldset></>}
   <p className="ds-mode-note">{calm?`${dsCalmFeed} posts, as long as you like on each. Only a wrong answer or a skip costs battery.`:'Tap to answer. Swipe up to skip, but it costs 8%.'}</p>
   <div className="ds-go"><button type="button" className="practice-primary" disabled={!slugs} onClick={()=>challenge?begin(challenge.pool,challenge.seed):begin(pool,newSeed())}>{!slugs?'Loading the feed…':challenge?'Accept the challenge':'Start scrolling'}</button>{challenge?<button type="button" className="text-button" onClick={toSetup}>Open my own feed</button>:best?<span>Your best: <b>{n(best)}</b></span>:null}</div>
  </div>}

  {phase==='end'&&run&&<div className="practice-panel practice-end-panel">
   <p className="sr-only" role="status">{announce}</p>
   <h1 id="ds-title" tabIndex={-1} ref={heading} aria-label={`${n(run.likes)} likes.`}><CountUp value={run.likes}/> <em>likes.</em></h1>
   <p className="ds-verdict">{dsEnding(run)}</p>
   {isBest&&run.likes>0&&<p className="practice-newbest"><Trophy size={18} aria-hidden="true"/>New best!</p>}
   {target>0&&<p className="ds-versus" data-won={run.likes>target}>{run.likes>target?`Challenge beaten by ${n(run.likes-target)} likes.`:run.likes===target?'Dead heat. Exactly the same score.':`${n(target-run.likes)} likes short of ${n(target)}.`}</p>}
   <div className="practice-stats"><div><b>{dsHits(run)}</b><span>Right answers</span></div><div><b>{run.bestStreak}</b><span>Best streak</span></div><div><b>{n(best)}</b><span>Personal best</span></div></div>
   <div className="practice-actions">
    <button type="button" className="practice-primary" onClick={fresh}><RotateCcw size={18} aria-hidden="true"/>One more scroll</button>
    <button type="button" className="practice-share" onClick={()=>void send(dsShareText(run))}><Link2 size={18} aria-hidden="true"/>Challenge a friend</button>
    <button type="button" className="text-button" onClick={toSetup}>Change setup</button>
   </div>
   <p className="practice-share-note" role="status">{note||'Your link opens the same feed in the same order, with your likes to beat.'}</p>
   {fallback&&<textarea className="practice-share-text" readOnly rows={5} aria-label="Result text to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}
   {times.length>0&&<><h2 className="ds-sub">Your screen time</h2>
   <ul className="ds-times">{times.map(t=>{const Icon=icons[t.kind];return <li key={t.kind} data-kind={t.kind}><Icon size={22} aria-hidden="true"/><span>{dsChannels[t.kind]}</span><i aria-hidden="true"><u style={{width:`${t.right/t.seen*100}%`}}/></i><b>{t.right} of {t.seen}</b></li>;})}</ul></>}
   {wrong.length>0&&<><h2 className="ds-sub">The ones that got away</h2>
   <ol className="ds-missed">{wrong.map(({l,p,i})=>{const ans=p.options[p.answer],id=ans.id??p.posters[0];return <li key={i}><Art slug={slugs?.get(id)} title={movies[id].title} className="ds-art"/><div><small>{dsChannels[p.kind]}{l.mark==='skip'?' · skipped':''}</small><b>{p.fact}</b>{p.text&&<p>{p.text}</p>}{l.mark==='miss'&&<span>You said {p.options[l.pick].label}</span>}</div></li>;})}</ol></>}
   <ShareCardButton data={dsCardData(run,isBest)}/>
  </div>}
 </section>;
}

/** Decoration for the setup panel and the landing tile: a small phone with a feed that keeps moving. */
function FeedArt(){
 const pic=(s:string)=>({'--p':`url(${posterUrl(s)})`}) as CSSProperties;
 return <span className="ds-mini" aria-hidden="true"><span className="ds-mini-bar"><b>11:48</b><i/></span>
  <span className="ds-mini-feed"><span className="ds-mini-track">{[0,1].map(k=><span key={k}>
   <i className="ds-mini-post" data-a="1" style={pic('jaws')}><u/></i>
   <i className="ds-mini-post" data-a="2"><q>🚢🧊💥</q></i>
   <i className="ds-mini-post" data-a="3"><u style={pic('pathaan')}/><u style={pic('inception')}/></i>
  </span>)}</span></span>
  <span className="ds-mini-like"><Heart size={22}/><Heart size={16}/><Heart size={13}/></span>
 </span>;
}
export function DoomscrollHomeLink({onOpen}:{onOpen:()=>void}){
 return <a href="?scroll=1" className="rw-tile ds-tile" onClick={e=>{if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();onOpen();}}>
  <span className="rw-tile-copy"><small><Smartphone size={15} aria-hidden="true"/>New: endless feed</small><strong>Doomscroll</strong><span>Five-second movie puzzles, forever. Right answers charge your phone. How late can you stay up?</span></span>
  <FeedArt/>
 </a>;
}
