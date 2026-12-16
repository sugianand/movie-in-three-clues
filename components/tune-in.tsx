'use client';
import {useCallback,useEffect,useRef,useState,type CSSProperties} from 'react';
import {createPortal} from 'react-dom';
import {ArrowLeft,RotateCcw} from 'lucide-react';
import {LogoSymbol} from '@/components/brand-mark';
import {ChannelArt} from '@/components/channel-art';
import {loadScreen,screenReady} from '@/components/game-screens';
import {useSnow} from '@/hooks/use-snow';
import {channelById,channelNumber,type ChannelId} from '@/lib/channels';
import {playJuice,playStatic} from '@/lib/juice-sound';
import {screenName,tuneMs,type ScreenId} from '@/lib/screens';

/** `link` means someone arrived straight from a link, so the page under the cover is not the one they came from. */
export type Tuning={to:ScreenId;key:number;link:boolean};
const opened=new Set<ScreenId>();
const calmNow=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Where the picture grows from: the TV when it is in view, or a bright line across the middle like an old set switching on. */
function origin(){
 const r=document.querySelector('.ch-glass')?.getBoundingClientRect(),w=window.innerWidth,h=window.innerHeight;
 if(!r||r.bottom<h*.2||r.top>h*.8)return `inset(49.7% 0% 49.7% 0% round 0px)`;
 return `inset(${Math.max(0,r.top)}px ${Math.max(0,w-r.right)}px ${Math.max(0,h-r.bottom)}px ${Math.max(0,r.left)}px round 26px)`;
}

/**
 * The jump between the home page and a game: the channel fills the screen, the game loads behind it, and a burst of static cuts to it.
 * It never takes focus, and any tap or key cuts straight to the game as soon as that is here. `onCut` swaps the screen, `onDone` removes the cover.
 */
export function TuneIn({to,link,onCut,onBack,onDone}:{to:ScreenId;link:boolean;onCut:()=>void;onBack:()=>void;onDone:()=>void}){
 const [phase,setPhase]=useState<'in'|'cut'|'lost'>('in'),[slow,setSlow]=useState(false),[tries,setTries]=useState(0),[from]=useState(()=>link?'none':origin());
 const [noise,snow]=useSnow(),retry=useRef<HTMLButtonElement>(null),live=useRef({onCut,onDone});
 useEffect(()=>{live.current={onCut,onDone};});
 const art=to!=='credits'&&to!=='packs',number=art?channelNumber(to as ChannelId):'';

 useEffect(()=>{
  let over=false,skipped=false;const timers:ReturnType<typeof setTimeout>[]=[];
  const calm=calmNow(),until=performance.now()+tuneMs({calm,link,again:opened.has(to)});
  const later=(f:()=>void,ms:number)=>{timers.push(setTimeout(()=>{if(!over)f();},ms));};
  const cut=()=>{if(over||!screenReady(to))return;over=true;timers.forEach(clearTimeout);opened.add(to);playStatic(.6);snow(260);setPhase('cut');live.current.onCut();setTimeout(()=>live.current.onDone(),calm?0:280);};
  const ready=()=>{const left=until-performance.now();if(skipped||left<=0)cut();else later(cut,left);};
  const skip=(e:Event)=>{if((e as KeyboardEvent).repeat)return;skipped=true;cut();};
  if(tries===0&&!link){snow(230);playStatic(.5);later(()=>playJuice('clue'),180);}
  later(()=>setSlow(true),900);
  loadScreen(to).then(ready).catch(()=>{if(!over){over=true;setPhase('lost');snow(500);}});
  window.addEventListener('pointerdown',skip);window.addEventListener('keydown',skip);
  return()=>{over=true;timers.forEach(clearTimeout);window.removeEventListener('pointerdown',skip);window.removeEventListener('keydown',skip);};
 },[to,link,tries,snow]);
 useEffect(()=>{if(phase==='lost')retry.current?.focus();},[phase]);
 // A site update can retire the old files under an open tab. A fresh load of the same link picks up the new ones.
 const again=useCallback(()=>{if(tries>0){window.location.reload();return;}setSlow(false);setPhase('in');setTries(n=>n+1);},[tries]);

 return createPortal(<div className="ti ch" data-phase={phase} style={{'--ti-from':from} as CSSProperties}>
  <div className="ti-picture">
   {art?<span className="ch-show" data-ch={to}><ChannelArt id={to as ChannelId}/></span>:<span className="ch-show ti-plain"><LogoSymbol size={180}/></span>}
   <span className="ti-shade" aria-hidden="true"/>
   {number&&<span className="ti-osd" aria-hidden="true">CH {number}</span>}
   <div className="ti-copy">
    {phase==='lost'?<>
     <strong>No signal</strong><p>{screenName(to)} didn’t load. Check your connection.</p>
     <div className="ti-actions"><button type="button" ref={retry} onClick={again}><RotateCcw size={20} aria-hidden="true"/>Try again</button><button type="button" onClick={onBack}><ArrowLeft size={20} aria-hidden="true"/>Back to the TV</button></div>
    </>:<><strong aria-hidden="true">{screenName(to)}</strong>{art&&<p aria-hidden="true">{channelById(to as ChannelId).tag}</p>}<span className="ti-bar" data-on={slow} aria-hidden="true"/></>}
   </div>
   <p className="sr-only" role="status">{phase==='in'?`Opening ${screenName(to)}.`:phase==='lost'?`${screenName(to)} didn’t load.`:''}</p>
  </div>
  <canvas ref={noise} className="ti-noise" width="160" height="100" data-on="false" aria-hidden="true"/>
  <span className="ch-tube" aria-hidden="true"/>
 </div>,document.body);
}
