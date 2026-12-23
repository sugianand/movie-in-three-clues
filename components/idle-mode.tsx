'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {BrandMark} from '@/components/brand-mark';
import {canIdle,idleDelay,idleDelayKey,idleWaitLeft,realMove,type IdleSurroundings,type Point} from '@/lib/idle-mode';

/*
 * Attract mode for the home screen (app/idle.css). After a minute with no input the page fades back and the
 * poster wall takes over. Any input brings the page straight back: nothing is navigated, scrolled or refocused.
 */

const overlays='[aria-modal="true"],[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"],dialog[open],.theme-transition,.ti,[data-radix-popper-content-wrapper]';
const fields='input,textarea,select,[contenteditable="true"],[contenteditable=""]';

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
 const [idle,setIdle]=useState(false);
 const active=useRef(false),last=useRef(0),shield=useRef<HTMLDivElement>(null);

 const enter=useCallback(()=>{active.current=true;document.documentElement.dataset.idle='1';setIdle(true);},[]);
 const leave=useCallback(()=>{active.current=false;delete document.documentElement.dataset.idle;setIdle(false);},[]);

 useEffect(()=>{
  let delay=idleDelay(null);try{delay=idleDelay(localStorage.getItem(idleDelayKey));}catch{}
  let timer:ReturnType<typeof setTimeout>,release:ReturnType<typeof setTimeout>,pointer:Point|null=null,swallow=false;
  last.current=Date.now();
  const arm=(ms:number)=>{clearTimeout(timer);timer=setTimeout(check,ms);};
  // One timer that re-arms itself, so input only has to note the time.
  function check(){
   if(active.current){if(!canIdle(look()))wake();else arm(1000);return;}
   const left=idleWaitLeft(Date.now(),last.current,delay);
   if(left>0)return arm(left);
   if(!canIdle(look())){last.current=Date.now();return arm(delay);}
   enter();arm(1000);
  }
  function wake(){last.current=Date.now();if(active.current){leave();arm(delay);}}
  const onMove=(e:PointerEvent)=>{const to={x:e.clientX,y:e.clientY},from=pointer;pointer=to;if(realMove(from,to))wake();else if(!from&&!active.current)last.current=Date.now();};
  // The tap that wakes the page must not also press whatever sits underneath, so the layer stays (unseen) until the click lands.
  const onDown=(e:PointerEvent)=>{
   pointer={x:e.clientX,y:e.clientY};
   if(!active.current){last.current=Date.now();return;}
   swallow=true;shield.current?.classList.add('is-leaving');delete document.documentElement.dataset.idle;
   clearTimeout(release);release=setTimeout(()=>{swallow=false;wake();},600);
  };
  const onClick=(e:MouseEvent)=>{if(!swallow)return;e.preventDefault();e.stopPropagation();swallow=false;clearTimeout(release);wake();};
  const onKey=(e:KeyboardEvent)=>{
   // A key that only wakes the page does nothing else: no scrolling, no following the focused link.
   if(active.current&&!e.metaKey&&!e.ctrlKey&&!e.altKey){e.preventDefault();e.stopPropagation();}
   wake();
  };
  const onWheel=(e:WheelEvent)=>{if(active.current)e.preventDefault();wake();};
  const onTouch=()=>{if(!swallow)wake();};
  const onOther=()=>{if(!swallow)wake();};
  const onVisibility=()=>wake();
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
   clearTimeout(timer);clearTimeout(release);delete document.documentElement.dataset.idle;active.current=false;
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
 },[enter,leave]);

 if(!idle)return null;
 return <div className="idle-root">
  <div className="idle-layer" ref={shield} aria-hidden="true">
   <div className="idle-dim"/>
   <div className="idle-badge"><BrandMark/><span>Tap anywhere to play</span></div>
  </div>
 </div>;
}
