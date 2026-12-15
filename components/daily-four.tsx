'use client';
import {useEffect,useMemo,useRef,useState,useSyncExternalStore,type ComponentType,type MouseEvent} from 'react';
import {ArrowRight,Clapperboard,Coins,Flame,ImageDown,Link2,Rewind,Share2,Star,Trophy} from 'lucide-react';
import {ShareCardButton} from '@/components/share-card-button';
import {dfCardData,dfCount,dfGames,dfLine,dfMaxStars,dfNext,dfShareText,dfStars,dfStarsEach,dfSwept,dfToday,dfTotal,parseDfSave,type DfGame} from '@/lib/daily-four';
import {dfEventName,dfKeys,markDfSeen} from '@/lib/daily-four-store';
import {juice} from '@/lib/juice';
import {cardFrameDelta} from '@/lib/stage-scroll';
import {liveStreak,rewindDay,untilNextReel} from '@/lib/rewind';

const icons:Record<DfGame,ComponentType<{size?:number;'aria-hidden'?:boolean|'true'}>>={premiere:Clapperboard,string:Link2,scratch:Coins,reel:Rewind};
/** Screens that a ticket can open. `home` is the strip itself. */
export type DfScreen=DfGame|'home';
export const dfOpenEvent='three-clues-open';
const open=(to:DfScreen)=>window.dispatchEvent(new CustomEvent<DfScreen>(dfOpenEvent,{detail:to}));
const follow=(e:MouseEvent,to:DfScreen)=>{if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();open(to);};

/* ---------- Live view of the four saves ---------- */
const snapshot=()=>{try{return JSON.stringify(dfKeys.map(k=>localStorage.getItem(k)));}catch{return '[]';}};
function subscribe(cb:()=>void){
 window.addEventListener(dfEventName,cb);window.addEventListener('storage',cb);
 return()=>{window.removeEventListener(dfEventName,cb);window.removeEventListener('storage',cb);};
}
/** Null until the browser takes over, because the server cannot know what was played. */
function useDailyFour(){
 const raw=useSyncExternalStore(subscribe,snapshot,()=>null),[now,setNow]=useState(()=>Date.now());
 useEffect(()=>{const id=setInterval(()=>setNow(Date.now()),30_000);return()=>clearInterval(id);},[]);
 const day=rewindDay(now);
 const view=useMemo(()=>{
  if(raw===null)return null;
  const [four,reel,scratch,string]=JSON.parse(raw) as (string|null)[];
  return dfToday(parseDfSave(four),{reel,scratch,string},day);
 },[raw,day]);
 return {view,day,now};
}

/** Scrolls just enough to show something that opened off screen. */
function frame(el:HTMLElement|null){
 if(!el)return;
 const top=cardFrameDelta(el.getBoundingClientRect(),document.querySelector('.tc-header')?.getBoundingClientRect().bottom??0,window.innerHeight);
 if(top)window.scrollBy({top,behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}

const Stars=({n}:{n:number})=><span className="df-stars" role="img" aria-label={`${n} of ${dfStarsEach} stars`}>{Array.from({length:dfStarsEach},(_,i)=><Star key={i} size={20} aria-hidden="true" data-on={i<n}/>)}</span>;

/** The landing strip: four tickets that light up and get stamped, and a fifth stub for the sweep. */
export function DailyFour(){
 const {view,day,now}=useDailyFour(),strip=useRef<HTMLDivElement>(null),noteRef=useRef<HTMLParagraphElement>(null),textRef=useRef<HTMLTextAreaElement>(null),cardRef=useRef<HTMLDivElement>(null),[live,setLive]=useState(false),[card,setCard]=useState(false),[note,setNote]=useState(''),[fallback,setFallback]=useState('');
 const results=view?.save.results??{},half=view?.open??[],done=dfCount(results),swept=dfSwept(results),stars=dfTotal(results),next=dfNext(results,half);
 const streak=view?liveStreak(view.save.streak,day):0,seen=view?.save.seen??[];
 const fresh=dfGames.filter(g=>results[g.id]!==undefined&&!seen.includes(g.id)).map(g=>g.id),freshKey=fresh.join();

 // New stamps wait until the strip is on screen, so nobody misses them.
 useEffect(()=>{
  const el=strip.current;if(!el)return;
  if(typeof IntersectionObserver==='undefined'){const id=setTimeout(()=>setLive(true),0);return()=>clearTimeout(id);}
  const io=new IntersectionObserver(([e])=>{if(e.isIntersecting){setLive(true);io.disconnect();}},{threshold:.35});
  io.observe(el);return()=>io.disconnect();
 },[]);
 useEffect(()=>{
  if(!live||!freshKey)return;
  const all=swept?setTimeout(()=>juice('win'),900):undefined;
  const id=setTimeout(()=>markDfSeen(day,dfGames.map(g=>g.id).filter(g=>freshKey.split(',').includes(g)||seen.includes(g))),2200);
  return()=>{clearTimeout(all);clearTimeout(id);};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[live,freshKey,swept,day]);

 // Whatever Share and Card open sits under the strip, which on a phone is below the screen.
 useEffect(()=>{if(note)frame(textRef.current??noteRef.current);},[note,fallback]);
 useEffect(()=>{
  const el=cardRef.current;if(!card||!el)return;
  // The image arrives a moment after the panel opens, so follow it until it is in.
  if(typeof ResizeObserver==='undefined'){frame(el);return;}
  const ro=new ResizeObserver(()=>{frame(el);if(el.querySelector('img'))ro.disconnect();});
  ro.observe(el);return()=>ro.disconnect();
 },[card]);

 async function share(){
  const text=dfShareText(results,day,streak);setFallback('');setNote('');
  try{if(typeof navigator.share==='function'){await navigator.share({text});setNote('Shared.');return;}}
  catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);setNote('Copied. Paste it anywhere.');}
  catch{setFallback(text);setNote('Copy the text below.');}
 }

 return <section className="df" id="daily-four" aria-labelledby="df-title" data-live={live}>
  <div className="df-head">
   <div><h2 id="df-title" tabIndex={-1}>Daily Four</h2><p>Four puzzles a day. Three stars in each.</p></div>
   <p className="df-meta">{streak>0&&<span className="df-flame"><Flame size={18} aria-hidden="true"/>{streak} day sweep streak</span>}{view&&<span>New strip in {untilNextReel(now)}</span>}</p>
  </div>
  <div className="df-strip" ref={strip}>
   <ul>{dfGames.map(g=>{const n=results[g.id],Icon=icons[g.id],played=n!==undefined;
    return <li key={g.id}><a href={g.href} className="df-ticket" data-game={g.id} data-done={played} data-fresh={fresh.includes(g.id)} data-next={next?.id===g.id} onClick={e=>follow(e,g.id)}>
     <span className="df-ticket-top"><Icon size={26} aria-hidden="true"/>{!played&&<span className="df-go">{half.includes(g.id)?'Finish it':'Play'}<ArrowRight size={17} aria-hidden="true"/></span>}</span>
     <strong>{g.name}</strong>
     {played?<><span className="df-stamp">{dfLine(g.id,n)}</span><Stars n={dfStars(g.id,n)}/></>:<span className="df-blurb">{g.blurb}</span>}
    </a></li>;})}</ul>
   <div className="df-prize" data-won={swept} data-fresh={swept&&fresh.length>0}>
    {swept?<>
     <p className="df-prize-big"><b>{stars}</b><span>of {dfMaxStars} stars</span></p>
     <strong>{stars===dfMaxStars?'Perfect twelve.':'Clean sweep.'}</strong>
     <div className="df-prize-actions"><button type="button" onClick={()=>void share()}><Share2 size={18} aria-hidden="true"/>Share</button><button type="button" aria-expanded={card} aria-controls="df-card" onClick={()=>setCard(c=>!c)}><ImageDown size={18} aria-hidden="true"/>Card</button></div>
    </>:<>
     <p className="df-prize-big"><Trophy size={28} aria-hidden="true"/><b>{done}/{dfGames.length}</b></p>
     <strong>Clean sweep</strong>
     <span className="df-blurb">Finish all four today for bonus XP.</span>
    </>}
   </div>
  </div>
  <p className="df-note" ref={noteRef} role="status">{note}</p>
  {fallback&&<textarea ref={textRef} className="practice-share-text" readOnly rows={7} aria-label="Result text to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}
  <div id="df-card" ref={cardRef}>{card&&swept&&<ShareCardButton data={dfCardData(results,day,streak)}/>}</div>
 </section>;
}

/** Sits on a finished daily's result: where the strip stands, and one tap to the next puzzle. */
export function DailyFourNext(){
 const {view}=useDailyFour();if(!view)return null;
 const {results}=view.save,done=dfCount(results),next=dfNext(results,view.open);
 if(!done)return null;
 return <div className="df-next" data-won={!next}>
  <span className="df-pips" aria-hidden="true">{dfGames.map(g=>{const Icon=icons[g.id];return <i key={g.id} data-game={g.id} data-done={results[g.id]!==undefined}><Icon size={18}/></i>;})}</span>
  <p><strong>{next?`Daily Four: ${done} of ${dfGames.length} done`:'Clean sweep'}</strong><span>{dfTotal(results)} of {dfMaxStars} stars</span></p>
  <a href={next?next.href:'/'} data-game={next?.id} onClick={e=>follow(e,next?next.id:'home')}>{next?`Next: ${next.name}`:'See your strip'}<ArrowRight size={19} aria-hidden="true"/></a>
 </div>;
}
