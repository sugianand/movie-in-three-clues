'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowRight,RotateCcw} from 'lucide-react';
import {useLate} from '@/components/game-screens';
/** The same five rounds as lib/quick-five.ts, which needs the movie bank. */
const qfRounds=5;

/* Stand-ins that hold the exact space of two home page cards while their code is on the way, so nothing jumps. */
const quickFive=()=>import('@/components/quick-five').then(m=>m.QuickFive);
export function LateQuickFive({onHost}:{onHost:()=>void}){
 const {Part,failed,again}=useLate(quickFive);
 if(Part)return <Part onHost={onHost}/>;
 return <section className="gz-demo qf" id="quick-five" aria-labelledby="qf-title">
  <div className="gz-card qf-card" data-phase="load" data-clue={0} data-hit={false} data-started={false}>
   <div className="qf-glass" aria-hidden="true"/>
   <div className="gz-card-top">
    <h2 id="qf-title" className="gz-live"><i aria-hidden="true"/>Quick Five</h2>
    <span className="qf-pips" role="img" aria-label="Five rounds">{Array.from({length:qfRounds},(_,i)=><i key={i}/>)}</span>
    <span className="gz-timer qf-score">0<span className="sr-only"> points</span></span>
   </div>
   {failed?<div className="qf-fail"><p>Quick Five didn’t load.</p><button type="button" className="qf-btn" onClick={again}><RotateCcw size={18} aria-hidden="true"/>Try again</button></div>
    :<div className="qf-bones" aria-hidden="true"><i/><i/><i/><b/><b/><b/><b/></div>}
  </div>
 </section>;
}

const packs=()=>import('@/components/poster-packs').then(m=>m.PacksHomeBanner);
export function LatePacksBanner({onOpen}:{onOpen:()=>void}){
 const spot=useRef<HTMLAnchorElement>(null),[near,setNear]=useState(false),{Part}=useLate(packs,near);
 useEffect(()=>{
  const el=spot.current;if(!el)return;
  if(typeof IntersectionObserver==='undefined'){const id=setTimeout(()=>setNear(true),0);return()=>clearTimeout(id);}
  const io=new IntersectionObserver(([e])=>{if(e.isIntersecting){setNear(true);io.disconnect();}},{rootMargin:'1200px 0px'});
  io.observe(el);return()=>io.disconnect();
 },[]);
 if(Part)return <Part onOpen={onOpen}/>;
 return <a ref={spot} href="?packs=1" className="pk-home" onClick={e=>{if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();onOpen();}}>
  <span className="pk-home-copy"><strong>Poster Packs</strong><span>Play anything, earn packs, rip them open. Collect 900 posters.</span><em>Open my packs<ArrowRight size={19} aria-hidden="true"/></em></span>
  <span className="pk-home-art" aria-hidden="true"/>
 </a>;
}
