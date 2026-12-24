'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import dynamic from 'next/dynamic';
import {BrandMark} from '@/components/brand-mark';
import {IdleAmbience} from '@/components/idle-ambience';
import type {Question} from '@/components/idle-spotlight';
import {canIdle,idleDelay,idleDelayKey,idleWaitLeft,realMove,type IdleSurroundings,type Point} from '@/lib/idle-mode';

/*
 * Attract mode for the home screen (app/idle.css). After a minute with no input the page fades back and the
 * poster wall takes over. Any input brings the page straight back: nothing is navigated, scrolled or refocused.
 */

const overlays='[aria-modal="true"],[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"],dialog[open],.theme-transition,.ti,[data-radix-popper-content-wrapper]';
const fields='input,textarea,select,[contenteditable="true"],[contenteditable=""]';

// Only an idle page pays for the spotlight and the movie bank behind it.
const SpotlightCard=dynamic(()=>import('@/components/idle-spotlight').then(m=>m.SpotlightCard),{ssr:false});
const SpotlightQuiz=dynamic(()=>import('@/components/idle-spotlight').then(m=>m.SpotlightQuiz),{ssr:false});
/** How long the offer to answer stays after a mouse or key has woken the page. */
const offerMs=9000;

/** Reads what the page is showing. The home screen is the only one with the landing section. */
function look():IdleSurroundings{
 const mine=(el:Element)=>!!el.closest('.idle-root');
 return {
  home:!!document.querySelector('main .gz-landing'),
  overlay:!!document.documentElement.dataset.tune||[...document.querySelectorAll(overlays)].some(el=>!mine(el)&&el.getClientRects().length>0),
  typing:!!document.activeElement?.matches(fields),
  hidden:document.visibilityState==='hidden',
  playing:!!document.querySelector('.qf-card[data-started="true"]:not([data-phase="end"])'),
 };
}

export function IdleMode(){
 const [idle,setIdle]=useState(false),[quiz,setQuiz]=useState<Question|null>(null),[offer,setOffer]=useState<Question|null>(null);
 // 'quiz' is the one state input does not end: the player is answering.
 const mode=useRef<'off'|'idle'|'quiz'>('off'),last=useRef(0),shield=useRef<HTMLDivElement>(null),question=useRef<Question|null>(null),rearm=useRef<()=>void>(()=>{});
 const onQuestion=useCallback((q:Question|null)=>{question.current=q;},[]);

 const enter=useCallback(()=>{mode.current='idle';question.current=null;document.documentElement.dataset.idle='1';setOffer(null);setIdle(true);},[]);
 const leave=useCallback(()=>{mode.current='off';delete document.documentElement.dataset.idle;setIdle(false);setQuiz(null);},[]);
 const ask=useCallback((q:Question)=>{mode.current='quiz';document.documentElement.dataset.idle='1';setOffer(null);setIdle(false);setQuiz(q);},[]);
 const close=useCallback(()=>{leave();last.current=Date.now();rearm.current();},[leave]);

 // A mouse cannot reach the spotlight without waking the page, so the question follows as a small button for a moment.
 useEffect(()=>{
  if(!offer)return;
  const gone=setTimeout(()=>setOffer(null),offerMs),watch=setInterval(()=>{const now=look();if(!now.home||now.overlay||now.playing)setOffer(null);},500);
  return()=>{clearTimeout(gone);clearInterval(watch);};
 },[offer]);

 useEffect(()=>{
  let delay=idleDelay(null);try{delay=idleDelay(localStorage.getItem(idleDelayKey));}catch{}
  let timer:ReturnType<typeof setTimeout>,release:ReturnType<typeof setTimeout>,pointer:Point|null=null,swallow=false;
  last.current=Date.now();
  const arm=(ms:number)=>{clearTimeout(timer);timer=setTimeout(check,ms);};
  // One timer that re-arms itself, so input only has to note the time.
  function check(){
   if(mode.current!=='off'){
    const now=look();
    if(mode.current==='idle'?!canIdle(now):!now.home)wake();
    return arm(1000);
   }
   const left=idleWaitLeft(Date.now(),last.current,delay);
   if(left>0)return arm(left);
   if(!canIdle(look())){last.current=Date.now();return arm(delay);}
   enter();arm(1000);
  }
  function wake(offerAfter=false){
   last.current=Date.now();
   if(mode.current==='off')return;
   const q=question.current;
   leave();arm(delay);
   if(offerAfter&&q)setOffer(q);
  }
  rearm.current=()=>arm(delay);
  const onSpot=(e:Event)=>e.target instanceof Element&&!!e.target.closest('[data-idle-spot]');
  const onMove=(e:PointerEvent)=>{
   const to={x:e.clientX,y:e.clientY},from=pointer;pointer=to;
   if(mode.current==='off'){if(realMove(from,to))last.current=Date.now();}
   else if(mode.current==='idle'&&e.pointerType!=='touch'&&realMove(from,to))wake(true);
  };
  // The tap that wakes the page must not also press whatever sits underneath, so the layer stays (unseen) until the click lands.
  const onDown=(e:PointerEvent)=>{
   pointer={x:e.clientX,y:e.clientY};
   if(mode.current!=='idle'){last.current=Date.now();return;}
   if(onSpot(e)&&question.current)return;
   swallow=true;shield.current?.classList.add('is-leaving');delete document.documentElement.dataset.idle;
   clearTimeout(release);release=setTimeout(()=>{swallow=false;wake();},600);
  };
  const onClick=(e:MouseEvent)=>{
   if(swallow){e.preventDefault();e.stopPropagation();swallow=false;clearTimeout(release);wake();}
   else if(mode.current==='idle'&&onSpot(e)&&question.current){e.stopPropagation();ask(question.current);}
  };
  const onKey=(e:KeyboardEvent)=>{
   if(mode.current!=='idle'){last.current=Date.now();return;}
   const shortcut=e.metaKey||e.ctrlKey||e.altKey;
   // A key that only wakes the page does nothing else: no scrolling, no following the focused link.
   if(!shortcut){e.preventDefault();e.stopPropagation();}
   if(e.key==='Enter'&&!shortcut&&question.current)ask(question.current);
   else wake(e.key!=='Escape');
  };
  const onWheel=(e:WheelEvent)=>{if(mode.current==='quiz')return;if(mode.current==='idle')e.preventDefault();wake(true);};
  const onTouch=(e:TouchEvent)=>{if(!swallow&&mode.current!=='quiz'&&!onSpot(e))wake();};
  const onOther=()=>{if(!swallow&&mode.current!=='quiz')wake();};
  const onVisibility=()=>{if(mode.current!=='quiz')wake();else last.current=Date.now();};
  const capture={capture:true} as const,passive={capture:true,passive:true} as const;
  window.addEventListener('pointermove',onMove,passive);
  window.addEventListener('pointerdown',onDown,capture);
  window.addEventListener('click',onClick,capture);
  window.addEventListener('keydown',onKey,capture);
  window.addEventListener('wheel',onWheel,{capture:true,passive:false});
  window.addEventListener('touchstart',onTouch,passive);
  window.addEventListener('scroll',onOther,passive);
  window.addEventListener('focus',onOther);
  document.addEventListener('focusin',onOther);
  document.addEventListener('visibilitychange',onVisibility);
  arm(delay);
  return()=>{
   clearTimeout(timer);clearTimeout(release);delete document.documentElement.dataset.idle;mode.current='off';
   window.removeEventListener('pointermove',onMove,capture);
   window.removeEventListener('pointerdown',onDown,capture);
   window.removeEventListener('click',onClick,capture);
   window.removeEventListener('keydown',onKey,capture);
   window.removeEventListener('wheel',onWheel,capture);
   window.removeEventListener('touchstart',onTouch,capture);
   window.removeEventListener('scroll',onOther,capture);
   window.removeEventListener('focus',onOther);
   document.removeEventListener('focusin',onOther);
   document.removeEventListener('visibilitychange',onVisibility);
  };
 },[enter,leave,ask]);

 if(!idle&&!quiz&&!offer)return null;
 return <div className="idle-root">
  {idle&&<div className="idle-layer" ref={shield} aria-hidden="true">
   <div className="idle-dim"/>
   <IdleAmbience/>
   <SpotlightCard onQuestion={onQuestion}/>
   <div className="idle-badge"><BrandMark/><span>Tap anywhere to play</span></div>
  </div>}
  {offer&&<button type="button" className="idle-offer" onClick={()=>ask(offer)}>Still want that one? <b>Name it</b></button>}
  {quiz&&<SpotlightQuiz q={quiz} onClose={close}/>}
 </div>;
}
