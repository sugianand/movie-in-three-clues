'use client';
import {useCallback,useEffect,useMemo,useRef,useState,useSyncExternalStore,type CSSProperties,type MouseEvent,type PointerEvent} from 'react';
import {ChevronDown,ChevronUp,Play,Shuffle,Square,Trophy} from 'lucide-react';
import {ChannelArt,channelPosters} from '@/components/channel-art';
import {usePrimeJuice} from '@/components/juice';
import {channelById,channelGroups,channelNumber,channels,channelsIn,firstChannel,stepChannel,surfPlan,watchedFrom,type ChannelGroup,type ChannelId} from '@/lib/channels';
import {warmScreen} from '@/components/game-screens';
import {useSnow} from '@/hooks/use-snow';
import {bestKeys,channelBests} from '@/lib/channel-bests';
import {dial,dialNow,type Dial} from '@/lib/screens';
import {vibrate} from '@/lib/juice';
import {playJuice,playStatic} from '@/lib/juice-sound';
import {posterUrl} from '@/lib/poster-peek';
import {parseProgression,progressionStorageKey} from '@/lib/progression';
import {progressionEventName} from '@/lib/progression-store';

const reduced=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const plain=(e:MouseEvent)=>!e.defaultPrevented&&e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey;
const readLog=()=>{try{return localStorage.getItem(progressionStorageKey)??'';}catch{return '';}};
const readBests=()=>{try{return JSON.stringify(bestKeys.map(([,key])=>localStorage.getItem(key)));}catch{return '[]';}};
const watchLog=(cb:()=>void)=>{window.addEventListener(progressionEventName,cb);window.addEventListener('storage',cb);return()=>{window.removeEventListener(progressionEventName,cb);window.removeEventListener('storage',cb);};};
/** A drag this long flips the channel. */
const flick=56;
/** The guide points out games you have not tried once only this many are left. */
const leftToName=5;

/** The mode picker: a TV you flip through, with a guide that opens any game in one tap. */
export function ChannelTv({onOpen}:{onOpen:(id:ChannelId,query:string)=>void}){
 const [cur,setCur]=useState<ChannelId>(firstChannel),[group,setGroup]=useState<ChannelGroup>('all'),[dir,setDir]=useState<1|-1>(1);
 const [surfing,setSurfing]=useState(false),[landed,setLanded]=useState(0),[say,setSay]=useState(''),[power,setPower]=useState<'on'|'off'|'boot'>('on'),[near,setNear]=useState(false);
 const set=useRef<HTMLDivElement>(null),picture=useRef<HTMLAnchorElement>(null);
 const curRef=useRef(cur),timer=useRef<ReturnType<typeof setTimeout>>(undefined),hover=useRef<ReturnType<typeof setTimeout>>(undefined),dialing=useRef<ReturnType<typeof setTimeout>>(undefined),typed=useRef('');
 const [osd,setOsd]=useState(''),section=useRef<HTMLElement>(null);
 usePrimeJuice();
 const log=useSyncExternalStore(watchLog,readLog,()=>''),seen=useMemo(()=>{const state=parseProgression(log||null);const seen=watchedFrom(state),left=channels.length-seen.played.size;return {...seen,nearlyAll:left<=leftToName&&state.events.length<400};},[log]);
 const saves=useSyncExternalStore(watchLog,readBests,()=>'[]'),bests=useMemo(()=>channelBests(JSON.parse(saves) as (string|null)[]),[saves]);
 const list=channelsIn(group),channel=channelById(cur),number=channelNumber(cur);

 /* ---------- Static ---------- */
 const [noise,snow]=useSnow();
 useEffect(()=>()=>{clearTimeout(timer.current);clearTimeout(hover.current);clearTimeout(dialing.current);},[]);

 /* ---------- Tuning ---------- */
 const show=useCallback((id:ChannelId,by:1|-1=1)=>{if(id===curRef.current)return false;curRef.current=id;setDir(by);setCur(id);return true;},[]);
 const line=(id:ChannelId)=>{const c=channelById(id);return `Channel ${Number(channelNumber(id))}, ${c.name}. ${c.line}`;};
 const halt=useCallback(()=>{clearTimeout(timer.current);setSurfing(false);},[]);
 const flip=useCallback((by:1|-1)=>{
  halt();const id=stepChannel(channelsIn(group),curRef.current,by);
  if(show(id,by)){snow(230);playStatic(.5);setSay(line(id));}
 },[group,halt,show,snow]);
 const land=useCallback(()=>{halt();setLanded(n=>n+1);playJuice('streak');vibrate('streak');setSay(`Landed on ${line(curRef.current)}`);},[halt]);
 const surf=useCallback(()=>{
  const plan=surfPlan(channelsIn(group),curRef.current,seen.played,Math.random);if(!plan.length)return;
  clearTimeout(timer.current);
  if(reduced()){show(plan[plan.length-1].id);land();return;}
  setSurfing(true);setSay('Surfing.');let i=0;
  const next=()=>{const stop=plan[i++];show(stop.id);snow(Math.min(170,stop.wait*.7));playStatic(.25);if(i<plan.length)timer.current=setTimeout(next,plan[i].wait);else timer.current=setTimeout(land,260);};
  timer.current=setTimeout(next,plan[0].wait);
 },[group,land,seen.played,show,snow]);
 /* ---------- The remote: type a number while the pointer or the focus is on the TV ---------- */
 useEffect(()=>{
  const settle=(d:Dial)=>{
   typed.current='';
   if(!d.to){setOsd('NO SIGNAL');snow(520);playStatic(.8);setSay(`There is no channel ${Number(d.typed)}.`);dialing.current=setTimeout(()=>setOsd(''),1100);return;}
   setOsd('');setGroup('all');
   if(show(d.to)){snow(230);playStatic(.5);}
   setSay(line(d.to));
  };
  const key=(e:KeyboardEvent)=>{
   const el=section.current,at=e.target as HTMLElement|null;
   if(!el||!/^\d$/.test(e.key)||e.repeat||e.ctrlKey||e.metaKey||e.altKey||at?.closest?.('input,textarea,select,[contenteditable],[role=dialog]'))return;
   if(!el.contains(document.activeElement)&&!el.querySelector('.ch-room')?.matches(':hover'))return;
   halt();clearTimeout(dialing.current);
   const d=dial(typed.current,e.key);typed.current=d.typed;
   if(d.done){settle(d);return;}
   setOsd(`CH ${d.typed}–`);playJuice('tick');dialing.current=setTimeout(()=>settle(dialNow(typed.current)),1000);
  };
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[halt,show,snow]);
 // Whatever is on the screen for a moment starts loading, so Play opens it at once.
 useEffect(()=>{if(!near||surfing)return;const id=setTimeout(()=>warmScreen(cur),600);return()=>clearTimeout(id);},[cur,near,surfing]);

 function pick(g:ChannelGroup){
  halt();setGroup(g);const next=channelsIn(g);
  if(!next.some(c=>c.id===curRef.current)){show(next[0].id);snow(230);playStatic(.5);}
  setSay(`${next.length} channels.`);
 }
 const open=(e:MouseEvent,id:ChannelId)=>{if(!plain(e))return;e.preventDefault();halt();onOpen(id,channelById(id).query);};

 // Posters load as the TV comes near, it switches on as it scrolls in, and its loops rest while it is out of sight.
 useEffect(()=>{
  const el=set.current;if(!el||typeof IntersectionObserver==='undefined')return;
  const load=new IntersectionObserver(([e])=>{if(!e.isIntersecting)return;load.disconnect();for(const s of channelPosters){const img=new Image();img.src=posterUrl(s);}},{rootMargin:'900px 0px'});
  let waiting=!reduced()&&el.getBoundingClientRect().top>window.innerHeight;
  setPower(waiting?'off':'on');
  const view=new IntersectionObserver(([e])=>{setNear(e.isIntersecting);if(waiting&&e.intersectionRatio>=.3){waiting=false;setPower('boot');snow(420);}},{threshold:[0,.3]});
  load.observe(el);view.observe(el);return()=>{load.disconnect();view.disconnect();};
 },[snow]);

 /* ---------- Swiping the picture ---------- */
 const drag=useRef<{id:number;x:number;moved:boolean}|null>(null),blockClick=useRef(0);
 const pull=(px:number)=>{const p=picture.current;if(p){p.style.setProperty('--pull',`${px}px`);p.dataset.held=String(px!==0);}};
 const down=(e:PointerEvent)=>{if(e.button===0&&!drag.current)drag.current={id:e.pointerId,x:e.clientX,moved:false};};
 const move=(e:PointerEvent<HTMLAnchorElement>)=>{
  const d=drag.current;if(!d||d.id!==e.pointerId)return;const dx=e.clientX-d.x;
  if(!d.moved){if(Math.abs(dx)<10)return;d.moved=true;try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}}
  pull(dx);snow(90);
 };
 const lift=(e:PointerEvent,cancelled=false)=>{
  const d=drag.current;if(!d||d.id!==e.pointerId)return;drag.current=null;if(!d.moved)return;
  blockClick.current=performance.now()+80;pull(0);const dx=e.clientX-d.x;if(!cancelled&&Math.abs(dx)>flick)flip(dx<0?1:-1);
 };
 /** Pointing at the guide previews the channel. Touch skips this: a tap there opens the game. */
 const preview=(e:PointerEvent,id:ChannelId)=>{if(e.pointerType!=='mouse'||surfing)return;clearTimeout(hover.current);hover.current=setTimeout(()=>{if(show(id))snow(150);},90);};

 return <section ref={section} className="gz-modes ch" id="channels" aria-labelledby="gz-modes-title">
  <div className="ch-head"><h2 id="gz-modes-title">Pick a mode</h2>
   <div className="ch-groups" role="group" aria-label="Show">{channelGroups.map(g=><button type="button" key={g.id} aria-pressed={g.id===group} onClick={()=>pick(g.id)}>{g.label}</button>)}</div>
  </div>
  <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{say}</p>
  <div className="ch-room">
   <div className="ch-set" ref={set} data-power={power} data-near={near} data-surfing={surfing}>
    <span className="ch-trim" aria-hidden="true"/>
    <div className="ch-glass">
     <a ref={picture} className="ch-picture" href={channel.query} draggable={false} aria-label={`Play ${channel.name}. ${channel.line}${bests[cur]?` Your best is ${bests[cur]}.`:''}`} onClick={e=>{if(performance.now()<blockClick.current){e.preventDefault();return;}open(e,cur);}} onPointerDown={down} onPointerMove={move} onPointerUp={e=>lift(e)} onPointerCancel={e=>lift(e,true)}>
      <span className="ch-show" key={cur} data-ch={cur} style={{'--dir':dir} as CSSProperties}>
       <ChannelArt id={cur}/>
       <span className="ch-copy"><small>{channel.tag}{bests[cur]&&<em>Your best {bests[cur].toLocaleString('en-US')}</em>}</small><strong>{channel.name}</strong><span>{channel.line}</span></span>
      </span>
      <span className="ch-play" key={`p${landed}`} data-landed={landed>0&&!surfing}><Play size={20} aria-hidden="true"/>Play</span>
     </a>
     <canvas ref={noise} className="ch-noise" width="128" height="84" data-on="false" aria-hidden="true"/>
     <span className="ch-osd" key={`o${cur}`} aria-hidden="true">{osd||`CH ${number}`}</span>
     <span className="ch-tube" aria-hidden="true"/>
    </div>
    <div className="ch-panel">
     <button type="button" className="ch-knob" aria-label="Previous channel" onClick={()=>flip(-1)}><ChevronDown size={26} aria-hidden="true"/></button>
     <button type="button" className="ch-knob" aria-label="Next channel" onClick={()=>flip(1)}><ChevronUp size={26} aria-hidden="true"/></button>
     <button type="button" className="ch-surf" data-live={surfing} onClick={()=>surfing?land():surf()}>{surfing?<><Square size={18} aria-hidden="true"/>Stop here</>:<><Shuffle size={20} aria-hidden="true"/>Surprise me</>}</button>
     <span className="ch-grill" aria-hidden="true"><kbd>Type a number</kbd></span>
    </div>
   </div>
   <ol className="ch-guide" aria-label="Channel guide">{list.map(c=><li key={c.id}><a href={c.query} data-on={c.id===cur} onClick={e=>open(e,c.id)} onFocus={()=>warmScreen(c.id)} onPointerDown={()=>warmScreen(c.id)} onPointerEnter={e=>preview(e,c.id)} onPointerLeave={()=>clearTimeout(hover.current)}>
    <i aria-hidden="true">{channelNumber(c.id)}</i><b>{c.name}</b>
    {seen.last===c.id?<em data-kind="last">Last played</em>:seen.nearlyAll&&!seen.played.has(c.id)?<em data-kind="new">Not tried yet</em>:bests[c.id]?<em data-kind="best"><Trophy size={15} aria-hidden="true"/><span className="sr-only">Your best </span>{bests[c.id]!.toLocaleString('en-US')}</em>:<em>{c.tag}</em>}
   </a></li>)}</ol>
  </div>
 </section>;
}
