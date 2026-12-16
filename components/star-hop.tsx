'use client';
import {Fragment,useCallback,useEffect,useMemo,useRef,useState,type CSSProperties} from 'react';
import {Compass,Film,Flag,Ghost,RefreshCw,Rocket,Send,Share2,Timer,TimerOff,Trophy,Wand2} from 'lucide-react';
import {Art} from '@/components/cap-game';
import {CountUp,usePrimeJuice} from '@/components/juice';
import {ShareCardButton} from '@/components/share-card-button';
import {StarField} from '@/components/star-field';
import {TitleSearch} from '@/components/title-search';
import {juice,vibrate} from '@/lib/juice';
import {playJuice,playWarp} from '@/lib/juice-sound';
import {buildPosterIndex,posterMap,posterSourcesUrl,type PosterSources} from '@/lib/poster-peek';
import {awardProgress} from '@/lib/progression-store';
import {newSeed} from '@/lib/rewind';
import {ask,buildWeb,clockText,dealRoute,finishHop,goodNames,hereOf,hop,hopCardData,hopDareText,hopLink,hopPoints,hopShareText,hopsTo,packOpen,parseHopLink,parseHopSave,placeAt,routeKey,shCost,shLevels,shortestRoute,shStorageKey,startHop,trendOf,unpackOpen,type HopRoute,type HopRun,type HopSave,type HopStep,type HopWeb} from '@/lib/star-hop';
import {wmBank} from '@/lib/warmer';

const readSave=()=>{try{return parseHopSave(localStorage.getItem(shStorageKey));}catch{return parseHopSave(null);}};
const titleOf=(id:number)=>wmBank[id].title;
const num=(n:number)=>n.toLocaleString('en-US');
const hops=(n:number)=>`${n} ${n===1?'hop':'hops'}`;
const calmMotion=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
type Phase='setup'|'build'|'fly';
type Posters=ReadonlyMap<number,string>;

/** A flight as a string of posters, with the name that joins each pair. */
function RouteMap({from,steps,posters,label,tone}:{from:number;steps:readonly HopStep[];posters:Posters;label:string;tone?:'best'|'ghost'}){
 return <div className="sh-map" data-tone={tone}><h2>{label}</h2><ol>
  {[{id:from,via:'',at:0},...steps].map((s,i)=><Fragment key={i}><li style={{'--i':i} as CSSProperties}>
   {i>0&&<span className="sh-via"><span className="sr-only">through </span>{s.via}</span>}
   <Art slug={posters.get(s.id)} title={titleOf(s.id)} className="sh-art"/><b>{titleOf(s.id)}</b>
  </li></Fragment>)}
 </ol></div>;
}

export function StarHop({onBack}:{onBack:()=>void}){
 const [save,setSave]=useState<HopSave>(readSave),[web,setWeb]=useState<HopWeb|null>(null),[posters,setPosters]=useState<Posters>(new Map());
 const [phase,setPhase]=useState<Phase>('setup'),[deal,setDeal]=useState<HopRoute|null>(null),[run,setRun]=useState<HopRun|null>(null),[ghost,setGhost]=useState<HopRun|null>(null),[dare,setDare]=useState(false),[bad,setBad]=useState(false);
 const [name,setName]=useState(''),[jump,setJump]=useState(0),[secs,setSecs]=useState(0),[isBest,setIsBest]=useState(false),[say,setSay]=useState(''),[note,setNote]=useState(''),[fallback,setFallback]=useState('');
 const [ends,setEnds]=useState<[number|null,number|null]>([null,null]);
 const clock=useRef(0),heading=useRef<HTMLHeadingElement>(null),fan=useRef<HTMLDivElement>(null),here=useRef<HTMLDivElement>(null);
 usePrimeJuice();

 /* ---------- Loading ---------- */
 const reroll=useCallback((w:HopWeb,level:HopSave['level'],seen:readonly string[],not?:HopRoute|null)=>setDeal(dealRoute(w,level,newSeed(),not?[routeKey(not),...seen]:seen)),[]);
 useEffect(()=>{
  let live=true;
  const ready=(map:Posters)=>{
   if(!live)return;
   const w=buildWeb(map.size?map.keys():undefined),raw=new URLSearchParams(window.location.search).get('hop'),first=readSave();
   setPosters(map);setWeb(w);
   const link=raw&&raw!=='1'?parseHopLink(w,raw):null;
   if(link){setDeal(link.route);setGhost(link.ghost);setDare(true);return;}
   if(raw&&raw!=='1'){setBad(true);window.history.replaceState(null,'','?hop=1');}
   reroll(w,first.level,first.seen);
  };
  // Without the poster list the cards show their titles instead, and everything still works.
  fetch(posterSourcesUrl).then(r=>{if(!r.ok)throw new Error('poster list');return r.json();}).then(d=>ready(posterMap(buildPosterIndex(d as PosterSources),wmBank,wmBank.map((_,i)=>i)))).catch(()=>ready(new Map()));
  return()=>{live=false;};
 },[reroll]);
 useEffect(()=>{try{localStorage.setItem(shStorageKey,JSON.stringify(save));}catch{}},[save]);
 const open=useMemo(()=>web&&save.open?unpackOpen(web,save.open):null,[web,save.open]);

 // A refresh in the middle of a flight comes back through its own link.
 const back=dare&&open&&deal&&routeKey(open.run.route)===routeKey(deal)?open:null;

 const route=run?.route??deal,dist=useMemo(()=>web&&route?hopsTo(web,route.to):null,[web,route]);
 const par=route&&dist?dist.get(route.from)!:0;

 /* ---------- The clock. It stops while the tab is hidden. ---------- */
 const flying=phase==='fly'&&!!run&&!run.end;
 useEffect(()=>{
  if(!flying)return;let last=performance.now();
  const id=setInterval(()=>{const t=performance.now();if(!document.hidden)clock.current+=Math.min(1,(t-last)/1000);last=t;setSecs(Math.floor(clock.current));},200);
  return()=>clearInterval(id);
 },[flying]);

 const top=()=>requestAnimationFrame(()=>{window.scrollTo({top:0});heading.current?.focus({preventScroll:true});});
 function launch(r:HopRun,g:HopRun|null){
  clock.current=r.secs;setSecs(r.secs);setRun(r);setGhost(g);setName('');setPhase('fly');setDare(false);setBad(false);setIsBest(false);setNote('');setFallback('');setJump(n=>n+1);playWarp(1);
  setSay(`You are at ${titleOf(hereOf(r))}. Get to ${titleOf(r.route.to)}.`);window.history.replaceState(null,'',new URL(hopLink(r.route,g)).search);top();
 }
 function home(){setPhase('setup');setRun(null);setGhost(null);setDare(false);setNote('');setFallback('');window.history.replaceState(null,'','?hop=1');if(web)reroll(web,save.level,save.seen,route);top();}

 function finish(done:HopRun){
  const f=finishHop(save,done,par),points=hopPoints(done,par);setSave(f.save);setIsBest(f.isBest);setRun(done);setName('');
  awardProgress({kind:'hop',id:`hop:${routeKey(done.route)}`,at:Date.now(),found:done.end==='there',points,friend:done.route.level==='me'});
  if(done.end==='there')juice('win');else{playJuice('finish');vibrate('wrong');}
  setSay(done.end==='there'?`You made it to ${titleOf(done.route.to)} in ${hops(done.steps.length)}. ${points} points.`:`Flight over. The shortest way was ${hops(par)}.`);top();
 }
 function go(id:number){
  if(!web||!run||!dist)return;
  const next=hop(web,run,name,id,Math.floor(clock.current));if(next===run)return;
  const by=trendOf(dist,next).at(-1)!;setJump(n=>n+1);playWarp(by);
  if(next.end){finish(next);return;}
  vibrate(by>0?'correct':'wrong');setRun(next);setName('');setSave(s=>({...s,open:packOpen(next,ghost)}));
  setSay(`${by>0?'Closer.':by<0?'Further away.':'No closer.'} You are at ${titleOf(id)}, ${hops(dist.get(id)!)} away.`);
  requestAnimationFrame(()=>{heading.current?.focus({preventScroll:true});const y=here.current?.getBoundingClientRect().top??0;if(y<0||y>window.innerHeight*.5)window.scrollTo({top:window.scrollY+y-90,behavior:calmMotion()?'auto':'smooth'});});
 }
 function follow(p:string){
  setName(n=>n===p?'':p);playJuice('tick');
  // On a phone the posters open below the fold.
  requestAnimationFrame(()=>{const el=fan.current;if(el&&el.getBoundingClientRect().top>window.innerHeight*.62)el.scrollIntoView({block:'start',behavior:calmMotion()?'auto':'smooth'});});
 }
 function navigate(){
  if(!web||!run||!dist)return;const next=ask(run);if(next===run)return;
  setRun(next);playJuice('clue');if(next.steps.length)setSave(s=>({...s,open:packOpen(next,ghost)}));
  setSay(`The navigator says follow ${goodNames(web,dist,hereOf(next)).join(' or ')}.`);
 }
 async function share(text:string){
  setFallback('');
  try{if(typeof navigator.share==='function'){await navigator.share({text});setNote('Sent.');return;}}
  catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);setNote('Copied. Paste it in your chat.');}
  catch{setFallback(text);setNote('Copy the text below.');}
 }
 const shareBits=<><p className="practice-share-note" role="status">{note}</p>{fallback&&<textarea className="practice-share-text" readOnly rows={5} aria-label="Text to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}</>;

 /* ---------- Screens ---------- */
 const at=run?hereOf(run):-1,left=dist?.get(at)??0,trend=run&&dist?trendOf(dist,run).at(-1):undefined,names=web&&at>=0?web.namesOf(at):[];
 const asked=!!run?.asked.includes(run.steps.length),good=web&&dist&&asked&&run&&!run.end?goodNames(web,dist,at):[];
 const films=web&&name?web.filmsOf(name).filter(x=>x!==at):[],been=new Set(run?[run.route.from,...run.steps.map(s=>s.id)]:[]);
 const rival=ghost&&dist?placeAt(dist,ghost,secs):null,along=(n:number)=>`${Math.max(0,Math.min(100,(par-n)/Math.max(1,par)*100))}%`;
 const best=useMemo(()=>web&&route&&run?.end?shortestRoute(web,route.from,route.to):[],[web,route,run?.end]);
 const points=run?hopPoints(run.end?run:{...run,secs},par):0,ghostPoints=ghost?hopPoints(ghost,par):0;
 const headline=!run?'':run.end==='there'?'Touchdown!':run.end==='quit'?'Lost in space.':trend===undefined?'Pick a name.':trend>0?left===1?'So close!':'Closer!':trend<0?'Wrong way.':'No closer.';

 const ticket=(a:number|null,b:number|null,mid:string)=><div className="sh-ticket">
  {[a,b].map((id,i)=><figure key={i} data-end={i}>{id===null?<span className="sh-art sh-empty" aria-hidden="true"><Film size={34}/></span>:<Art key={id} slug={posters.get(id)} title={titleOf(id)} className="sh-art"/>}<figcaption><small>{i?'Finish':'Start'}</small><b>{id===null?'Pick one':titleOf(id)}</b></figcaption></figure>)}
  <p><svg viewBox="0 0 120 60" aria-hidden="true"><path d="M4 50C30 4 90 4 116 50"/><g><path d="M9 0L-7 -7L-3 0L-7 7Z"/></g></svg><span>{mid}</span></p>
 </div>;

 return <section className="practice-area sh-area" aria-labelledby="sh-title">
  <StarField jump={jump}/>
  <div className="practice-nav"><button type="button" className="text-button" onClick={phase==='setup'&&!dare?onBack:home}>{phase==='setup'&&!dare?'Back to game intro':flying?'Leave the flight':'Back'}</button>
   {flying&&<p className="sh-stats">{!run.calm&&<span><Timer size={18} aria-hidden="true"/><b>{clockText(secs)}</b></span>}<span><b>{run.steps.length}</b> {run.steps.length===1?'hop':'hops'}</span><span className="sh-worth">Worth <b>{num(points)}</b></span></p>}
  </div>

  {phase==='setup'&&<div className="practice-panel sh-setup">
   <div>
    <h1 id="sh-title" tabIndex={-1} ref={heading}>{dare?ghost?<>Race your <em>friend.</em></>:<>Find the <em>way.</em></>:<>Star <em>Hop</em></>}</h1>
    <p className="practice-lede">{dare&&ghost?`They made it in ${hops(ghost.steps.length)}${ghost.calm?'':` and ${clockText(ghost.secs)}`}. Their ghost flies next to you.`:'Start at one movie, finish at another. Pick someone in it, then hop to another movie they made.'}</p>
    {bad&&<p className="wm-bad" role="alert">That link is broken or cut short. Ask for it again, or fly your own.</p>}
    {!dare&&<fieldset className="practice-field"><legend>Where to?</legend><div className="practice-choices">{shLevels.map(l=><button type="button" key={l.value} aria-pressed={save.level===l.value} onClick={()=>{setSave(s=>({...s,level:l.value}));if(web)reroll(web,l.value,save.seen,deal);playJuice('tick');}}>{l.label}</button>)}</div></fieldset>}
   </div>
   <div className="sh-next" key={deal?routeKey(deal):'none'}>{ticket(deal?.from??null,deal?.to??null,par?`${hops(par)} at best`:'Charting')}</div>
   <div className="sh-go">
    <button type="button" className="practice-primary" disabled={!deal} onClick={()=>launch(back?.run??startHop(deal!,save.calm),ghost)}><Rocket size={21} aria-hidden="true"/>{back?'Carry on':'Launch'}</button>
    {dare?<button type="button" className="practice-share" onClick={home}>Fly my own</button>:<>
     {open&&<button type="button" className="practice-share" onClick={()=>launch(open.run,open.ghost)}><Compass size={19} aria-hidden="true"/>Carry on to {titleOf(open.run.route.to)}</button>}
     <button type="button" className="practice-share" disabled={!web} onClick={()=>{if(web)reroll(web,save.level,save.seen,deal);playJuice('tick');}}><RefreshCw size={19} aria-hidden="true"/>Different route</button>
     <button type="button" className="practice-share" disabled={!web} onClick={()=>{setEnds([null,null]);setNote('');setFallback('');setPhase('build');top();}}><Wand2 size={19} aria-hidden="true"/>Pick both movies</button></>}
    <button type="button" className="sh-calm" aria-pressed={!save.calm} onClick={()=>setSave(s=>({...s,calm:!s.calm}))}>{save.calm?<TimerOff size={18} aria-hidden="true"/>:<Timer size={18} aria-hidden="true"/>}Speed bonus {save.calm?'off':'on'}</button>
    {!dare&&save.bests[save.level]&&<p className="wm-record"><Trophy size={18} aria-hidden="true"/>Best {num(save.bests[save.level]!)}</p>}
   </div>
  </div>}

  {phase==='build'&&web&&<div className="practice-panel sh-setup">
   <div>
    <h1 id="sh-title" tabIndex={-1} ref={heading}>Pick <em>both</em></h1>
    <p className="practice-lede">Any two movies. If there is a way between them, we will find it.</p>
    {(()=>{const k=ends[0]===null?0:1;return ends[0]!==null&&ends[1]!==null?null:<TitleSearch key={k} label={k?'Where does it finish?':'Where does it start?'} action={k?'Finish here':'Start here'} auto taken={ends[0]===null?[]:[ends[0]]} only={web.has} missing="We can’t reach that one. Try another title." already={t=>`You already start at ${t}.`} busyText="" onPick={id=>{setEnds(e=>e[0]===null?[id,null]:[e[0],id]);playJuice('clue');}}/>;})()}
   </div>
   <div className="sh-next">{ticket(ends[0],ends[1],ends[0]!==null&&ends[1]!==null?`${hops(hopsTo(web,ends[1]).get(ends[0])!)} at best`:'')}</div>
   {ends[0]!==null&&<div className="sh-go">
    {ends[1]!==null&&<><button type="button" className="practice-primary" onClick={()=>void share(hopDareText({from:ends[0]!,to:ends[1]!,level:'me'}))}><Send size={19} aria-hidden="true"/>Send to a friend</button>
    <button type="button" className="practice-share" onClick={()=>launch(startHop({from:ends[0]!,to:ends[1]!,level:'me'},save.calm),null)}><Rocket size={19} aria-hidden="true"/>Fly it myself</button></>}
    <button type="button" className="practice-share" onClick={()=>{setEnds([null,null]);setNote('');setFallback('');}}><RefreshCw size={19} aria-hidden="true"/>Start over</button>
    {shareBits}</div>}
  </div>}

  {phase==='fly'&&run&&web&&dist&&<>
   <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{say}</p>
   {!run.end&&<div className="sh-track" role="img" aria-label={`You are ${hops(left)} away.${rival?` Your friend is ${rival.left?`${hops(rival.left)} away`:'there already'}.`:''}`}>
    <span><i style={{width:along(left)}}/>{Array.from({length:par+1},(_,i)=><u key={i} style={{left:`${i/par*100}%`}}/>)}
     {rival&&<b className="sh-ghost" style={{left:along(rival.left)}}><Ghost size={19}/></b>}<b className="sh-ship" key={jump} style={{left:along(left)}}><Rocket size={21}/></b></span>
   </div>}

   {!run.end?<div className="sh-table">
    <div className="sh-here" ref={here} key={run.steps.length} data-by={trend}>
     <span className="sh-orbit" aria-hidden="true"><i/><i/></span>
     <Art slug={posters.get(at)} title={titleOf(at)} className="sh-art"/>
     <div><small>You are at</small><b>{titleOf(at)}</b><span>{wmBank[at].year}</span></div>
    </div>
    <div className="sh-goal"><Art slug={posters.get(run.route.to)} title={titleOf(run.route.to)} className="sh-art"/>
     <div><small><Flag size={15} aria-hidden="true"/>Get to</small><b>{titleOf(run.route.to)}</b><p>With {web.namesOf(run.route.to).join(', ')}</p></div></div>

    <div className="sh-main">
     <div className="sh-head"><h1 id="sh-title" tabIndex={-1} ref={heading}>{headline}</h1><p><b>{left}</b> {left===1?'hop':'hops'} away</p></div>
     <ul className="sh-names" aria-label={`People in ${titleOf(at)}`}>{names.map(p=>{const n=web.filmsOf(p).length-1;return <li key={p}><button type="button" aria-pressed={p===name} data-good={good.includes(p)} onClick={()=>follow(p)}>{good.includes(p)&&<Compass size={18} aria-hidden="true"/>}<b>{p}</b><small>{n} more {n===1?'movie':'movies'}{good.includes(p)&&<span className="sr-only">, the navigator’s pick</span>}</small></button></li>;})}</ul>
     <div className="sh-fan" ref={fan} data-open={!!name}>{name?<><h2>Hop with {name}</h2><ul key={name}>{films.map((id,i)=><li key={id} style={{'--i':i} as CSSProperties}><button type="button" data-goal={id===run.route.to} data-been={been.has(id)} aria-label={`Hop to ${titleOf(id)}, ${wmBank[id].year}${id===run.route.to?', the finish':been.has(id)?', already visited':''}`} onClick={()=>go(id)}><Art slug={posters.get(id)} title={titleOf(id)} className="sh-art"/>{id===run.route.to?<span>Finish</span>:been.has(id)?<span>Been there</span>:null}</button></li>)}</ul></>
      :<p>Who can get you to {titleOf(run.route.to)}? Pick a name to see where they go.</p>}</div>
     <div className="sh-tools"><button type="button" className="practice-share" disabled={asked} onClick={navigate}><Compass size={19} aria-hidden="true"/>{asked?'Follow the lit name':`Ask the navigator, −${shCost}`}</button><button type="button" className="text-button" onClick={()=>finish({...run,secs:Math.floor(clock.current),end:'quit'})}>Give up and show me</button></div>
    </div>
   </div>
   :<div className="sh-end">
    <div className="practice-panel sh-result" data-end={run.end}>
     <div><h1 id="sh-title" tabIndex={-1} ref={heading}>{headline}</h1>
      <p className="practice-lede">{run.end==='there'?run.steps.length===par?`${hops(par)}. Nobody can do it in fewer.`:`${hops(run.steps.length)}. It can be done in ${par}.`:`It can be done in ${hops(par)}. Here is how.`}{run.end==='there'&&!run.calm?` Time ${clockText(run.secs)}.`:''}</p>
      {ghost&&<p className="sh-versus">{points>ghostPoints?`You beat your friend by ${num(points-ghostPoints)}.`:points===ghostPoints?'Dead level with your friend.':`Your friend got ${num(ghostPoints)}.`}</p>}
      {isBest&&<p className="wm-record"><Trophy size={18} aria-hidden="true"/>New best</p>}</div>
     <b className="sh-points"><CountUp value={points}/><small>points</small></b>
     <div className="sh-go">
      <button type="button" className="practice-primary" onClick={home}><Rocket size={20} aria-hidden="true"/>Next flight</button>
      <button type="button" className="practice-share" onClick={()=>void share(hopShareText(web,run))}><Share2 size={19} aria-hidden="true"/>{run.end==='there'?'Race a friend':'Send it to a friend'}</button>
      <button type="button" className="practice-share" onClick={()=>launch(startHop(run.route,save.calm),ghost)}><RefreshCw size={19} aria-hidden="true"/>Fly it again</button>
      {shareBits}</div>
    </div>
    {run.steps.length>0&&<RouteMap from={run.route.from} steps={run.steps} posters={posters} label={run.end==='there'?'Your flight':'How far you got'}/>}
    {ghost&&<RouteMap from={run.route.from} steps={ghost.steps} posters={posters} label="Your friend’s flight" tone="ghost"/>}
    {(run.end==='quit'||run.steps.length>par)&&ghost?.steps.length!==par&&<RouteMap from={run.route.from} steps={best} posters={posters} label="A shortest way" tone="best"/>}
    <ShareCardButton data={hopCardData(web,run,isBest)}/>
   </div>}
  </>}
 </section>;
}
