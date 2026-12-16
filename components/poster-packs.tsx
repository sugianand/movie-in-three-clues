'use client';
import {useCallback,useEffect,useMemo,useRef,useState,useSyncExternalStore,type CSSProperties,type KeyboardEvent,type PointerEvent} from 'react';
import {Dialog} from 'radix-ui';
import {ArrowLeft,ArrowRight,Check,ChevronsRight,Crosshair,ImageDown,LayoutGrid,PackageOpen,RefreshCw,X} from 'lucide-react';
import {LogoSymbol} from '@/components/brand-mark';
import {usePrimeJuice} from '@/components/juice';
import {juice,vibrate} from '@/lib/juice';
import {playJuice,playScratch} from '@/lib/juice-sound';
import {renderPullPng,type PkShot} from '@/lib/pack-card';
import {bestCards,buildPkCatalog,chasedSet,newestCards,parsePkSave,pkFinishes,pkPullLine,pkSetReward,pkShareText,pkStorageKey,pkStubsPerPack,pkXp,ripPack,setOwned,syncPacks,xpToNextPack,type PkCard,type PkCatalog,type PkFinish,type PkRip,type PkSave,type PkSet} from '@/lib/packs';
import {posterSourcesUrl,posterUrl,type PosterSources} from '@/lib/poster-peek';
import {parseProgression,progressionStorageKey} from '@/lib/progression';
import {progressionEventName} from '@/lib/progression-store';
import {rewindDay} from '@/lib/rewind';
import {shareOrDownload} from '@/lib/share-card';
import {stagePageTop} from '@/lib/stage-scroll';

const reduced=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const packEvent='three-clues-packs';
const headerSpace=76; // the sticky header

/* ---------- Live save: packs in hand depend on the save, the XP total and the day ---------- */
/** Holds the save when the browser refuses to store it, so a visit still works from start to finish. */
let held:string|null=null;
const item=(key:string)=>{try{return localStorage.getItem(key);}catch{return null;}};
const snapshot=()=>JSON.stringify([held??item(pkStorageKey),item(progressionStorageKey)]);
function subscribe(cb:()=>void){
 const names=[packEvent,progressionEventName,'storage'];names.forEach(n=>window.addEventListener(n,cb));
 return()=>names.forEach(n=>window.removeEventListener(n,cb));
}
function readNow(){
 const [raw,progress]=JSON.parse(snapshot()) as (string|null)[],xp=parseProgression(progress).xp;
 return {save:syncPacks(parsePkSave(raw),xp,rewindDay(Date.now())),xp};
}
function writeSave(save:PkSave){
 const raw=JSON.stringify(save);
 try{localStorage.setItem(pkStorageKey,raw);held=null;}catch{held=raw;}
 window.dispatchEvent(new Event(packEvent));return held===null;
}
/** Stores packs that are due, so today's free one is still there tomorrow even if nothing was ripped. */
function keepDue(){
 const saved=parsePkSave(held??item(pkStorageKey)),due=readNow().save;
 if(JSON.stringify(due)!==JSON.stringify(saved))writeSave(due);
}
/** Null on the server, because only the browser knows what was collected. */
function usePacks(){
 const raw=useSyncExternalStore(subscribe,snapshot,()=>null);
 return useMemo(()=>raw===null?null:readNow(),[raw]);
}

/* ---------- Card ---------- */
/** Light follows the pointer. Everything is a CSS variable on the element, so nothing re-renders. */
function lean(e:PointerEvent<HTMLElement>){
 const el=e.currentTarget,r=el.getBoundingClientRect(),x=Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),y=Math.min(1,Math.max(0,(e.clientY-r.top)/r.height));
 el.style.setProperty('--mx',x.toFixed(3));el.style.setProperty('--my',y.toFixed(3));el.dataset.lean='true';
}
const rest=(e:PointerEvent<HTMLElement>)=>{const el=e.currentTarget;el.style.removeProperty('--mx');el.style.removeProperty('--my');delete el.dataset.lean;};
const tilt={onPointerMove:lean,onPointerLeave:rest,onPointerCancel:rest};

function Face({slug,finish,eager=false}:{slug:string;finish:PkFinish;eager?:boolean}){
 return <span className="pk-face" data-finish={pkFinishes[finish].id}>
  <img src={posterUrl(slug)} alt="" width={400} height={600} loading={eager?'eager':'lazy'} decoding="async" draggable={false}/>
  <i className="pk-foil"/><i className="pk-glare"/>
 </span>;
}
const Back=({glow}:{glow?:PkFinish})=><span className="pk-back" data-finish={glow===undefined?undefined:pkFinishes[glow].id}><LogoSymbol size={96}/></span>;
const FinishTag=({finish}:{finish:PkFinish})=><b className="pk-tag" data-finish={pkFinishes[finish].id}>{pkFinishes[finish].name}</b>;

/* ---------- The wrapper ---------- */
const PackArt=()=><span className="pk-wrap"><i className="pk-crimp"/><LogoSymbol size={120}/><strong>Poster<br/>Pack</strong><small>5 cards</small><i className="pk-sheen"/></span>;
/** Drag across the top to tear it. Either direction works; letting go early lets the foil settle back. */
function Pack({ready,ripping,onTorn}:{ready:boolean;ripping:boolean;onTorn:()=>void}){
 const el=useRef<HTMLDivElement>(null),drag=useRef<{x:number;dir:1|-1|0}|null>(null),t=useRef(0),step=useRef(0),done=useRef(false);
 const set=useCallback((v:number)=>{
  t.current=v;el.current?.style.setProperty('--t',v.toFixed(3));
  const n=Math.floor(v*12);if(n>step.current){playScratch(.8);if(n%3===0)vibrate('streak');}step.current=n;
  if(v>=1&&!done.current){done.current=true;if(el.current)el.current.dataset.open='true';onTorn();}
 },[onTorn]);
 useEffect(()=>{
  if(!ripping||done.current)return;
  if(el.current)el.current.dataset.held='true';
  let raf=0;const from=t.current,start=performance.now(),ms=reduced()?1:520;
  const go=(now:number)=>{const p=Math.min(1,(now-start)/ms);set(from+(1-from)*p*p*(3-2*p));if(p<1)raf=requestAnimationFrame(go);};
  raf=requestAnimationFrame(go);return()=>cancelAnimationFrame(raf);
 },[ripping,set]);
 function move(e:PointerEvent<HTMLDivElement>){
  lean(e);const d=drag.current;if(!d||done.current)return;
  const dx=e.clientX-d.x;if(!d.dir){if(Math.abs(dx)<6)return;d.dir=dx>0?1:-1;e.currentTarget.dataset.dir=d.dir<0?'left':'right';}
  set(Math.max(0,Math.min(1,dx*d.dir/(e.currentTarget.getBoundingClientRect().width*.72))));
 }
 function drop(e:PointerEvent<HTMLDivElement>){
  if(!drag.current)return;drag.current=null;
  if(!done.current){delete e.currentTarget.dataset.held;set(t.current>.8?1:0);}
 }
 return <div ref={el} className="pk-pack" aria-hidden="true" onPointerDown={e=>{if(!ready||done.current||ripping)return;e.currentTarget.setPointerCapture(e.pointerId);e.currentTarget.dataset.held='true';drag.current={x:e.clientX,dir:0};}} onPointerMove={move} onPointerUp={drop} onPointerCancel={e=>{drop(e);rest(e);}} onPointerLeave={rest}>
  <div className="pk-body"><PackArt/></div><i className="pk-light"/><i className="pk-hint"><ChevronsRight size={22}/></i>
  <div className="pk-strip pk-strip-on"><PackArt/></div><div className="pk-strip pk-strip-off"><PackArt/></div>
 </div>;
}

/* ---------- Opening ---------- */
function Opening({rip,catalog,onDone}:{rip:PkRip;catalog:PkCatalog;onDone:()=>void}){
 const [at,setAt]=useState(0),[up,setUp]=useState(false),button=useRef<HTMLButtonElement>(null),area=useRef<HTMLDivElement>(null),flippedAt=useRef(0),pull=rip.pulls[at],card=catalog.cards.get(pull.slug)!,last=at===rip.pulls.length-1;
 useEffect(()=>{button.current?.focus({preventScroll:true});rip.pulls.forEach(p=>{const i=new Image();i.src=posterUrl(p.slug);});},[rip]);
 // Short and sideways phones: start below the page header, so the card, its name and the button share the screen.
 useEffect(()=>{
  const r=area.current?.getBoundingClientRect();if(!r)return;
  window.scrollTo({top:stagePageTop({top:r.top+window.scrollY,bottom:r.bottom+window.scrollY},headerSpace,window.innerHeight),behavior:'instant'});
 },[]);
 function next(){
  if(up){if(performance.now()-flippedAt.current<350)return; // a double tap would skip the card unseen
   if(last)onDone();else{setUp(false);setAt(at+1);playJuice('tick');}return;}
  setUp(true);flippedAt.current=performance.now();
  if(pull.finish===3)juice('win');else if(pull.finish===2)juice('correct');else playJuice(pull.finish?'streak':'clue');
 }
 return <div ref={area} className="pk-open" data-finish={up?pkFinishes[pull.finish].id:undefined}>
  <h1 className="sr-only">Opening a pack</h1>
  <div className="pk-stack">
   {at>0&&!up&&<span key={`gone${at}`} className="pk-gone" aria-hidden="true"><Face slug={rip.pulls[at-1].slug} finish={rip.pulls[at-1].finish} eager/></span>}
   {up&&pull.finish>=2&&<i className="pk-rays" aria-hidden="true"/>}
   {rip.pulls.slice(at+1,at+3).map((p,i)=><span key={p.slug} className="pk-under" style={{'--n':i+1} as CSSProperties} aria-hidden="true"><Back/></span>)}
   <button key={at} ref={at===0?button:undefined} type="button" autoFocus={at>0} className="pk-flip" data-up={up} onClick={next} {...tilt} aria-label={up?last?`${card.title}. See all five cards`:`${card.title}. Next card`:`Flip card ${at+1} of ${rip.pulls.length}`}>
    <span className="pk-turn"><Back glow={pull.finish>=2?pull.finish:undefined}/><Face slug={pull.slug} finish={pull.finish} eager/></span>
   </button>
  </div>
  <div className="pk-caption" aria-live="polite">{up?<><h2>{card.title}</h2><p><FinishTag finish={pull.finish}/><span data-status={pull.status}>{pkPullLine(pull)}</span><span>{card.year}</span></p></>:<h2>{pull.finish>=2?'Something is glowing':`Card ${at+1} of ${rip.pulls.length}`}</h2>}</div>
  <div className="pk-tray" aria-hidden="true">{rip.pulls.map((p,i)=><span key={p.slug} data-on={i<at||(i===at&&up)}>{(i<at||(i===at&&up))&&<Face slug={p.slug} finish={p.finish} eager/>}</span>)}</div>
  <button type="button" className="pk-btn" onClick={()=>{if(rip.pulls.slice(at).some(p=>p.finish>=2))juice('correct');onDone();}}><ChevronsRight size={18} aria-hidden="true"/>Show all five</button>
 </div>;
}

function SharePull({shots,headline,line,text,label}:{shots:PkShot[];headline:string;line:string;text:string;label:string}){
 const key=JSON.stringify(shots),[file,setFile]=useState<File|null>(null),[note,setNote]=useState('');
 // Drawn ahead of the tap, so phones still allow the share sheet to open.
 useEffect(()=>{let live=true;renderPullPng(JSON.parse(key) as PkShot[],headline,line).then(b=>{if(live)setFile(new File([b],'three-clues-pull.png',{type:'image/png'}));}).catch(()=>{if(live)setNote('This browser cannot make the image.');});return()=>{live=false;};},[key,headline,line]);
 return <><button type="button" className="practice-share" disabled={!file} onClick={()=>{if(file)void shareOrDownload(file,text).then(r=>setNote(r==='downloaded'?'Image saved to your downloads.':r==='shared'?'Shared.':''));}}><ImageDown size={19} aria-hidden="true"/>{label}</button><span className="pk-note" role="status">{note}</span></>;
}

function Haul({rip,catalog,left,onAgain,onShelf,onView}:{rip:PkRip;catalog:PkCatalog;left:number;onAgain:()=>void;onShelf:()=>void;onView:(slug:string)=>void}){
 const head=useRef<HTMLHeadingElement>(null),best=rip.pulls[rip.pulls.length-1],fresh=rip.pulls.filter(p=>p.status==='new').length,chase=chasedSet(rip.save,catalog),titleOf=(s:string)=>catalog.cards.get(s)?.title??s;
 useEffect(()=>{head.current?.focus({preventScroll:true});if(rip.sets.length)juice('win');},[rip]);
 return <div className="pk-haul">
  <h1 ref={head} tabIndex={-1}>{best.finish===3?'Gold pull':best.finish===2?'Holo pull':fresh===5?'Five new cards':fresh?`${fresh} new ${fresh===1?'card':'cards'}`:'All doubles'}</h1>
  {rip.sets.map(id=><p key={id} className="pk-setdone"><Check size={20} aria-hidden="true"/><span><b>{catalog.sets.find(s=>s.id===id)?.name}</b> set complete. That’s {pkSetReward} more packs.</span></p>)}
  {rip.stubPacks>0&&<p className="pk-setdone"><Check size={20} aria-hidden="true"/><span>{pkStubsPerPack} stubs from doubles bought you {rip.stubPacks===1?'a pack':`${rip.stubPacks} packs`}.</span></p>}
  <ul className="pk-fan">{rip.pulls.map((p,i)=><li key={p.slug} style={{'--i':i} as CSSProperties}>
   <button type="button" className="pk-mini" onClick={()=>onView(p.slug)} {...tilt} aria-label={`${titleOf(p.slug)}, ${pkFinishes[p.finish].name}. ${pkPullLine(p)}. Open card`}><Face slug={p.slug} finish={p.finish} eager/></button>
   <strong>{titleOf(p.slug)}</strong><span data-status={p.status}>{pkPullLine(p)}</span></li>)}</ul>
  {chase&&<p className="pk-progress">{chase.name} set: {setOwned(rip.save,chase)} of {chase.slugs.length}</p>}
  <div className="practice-actions">
   {left>0?<button type="button" className="practice-primary" onClick={onAgain}><PackageOpen size={20} aria-hidden="true"/>Next pack ({left} left)</button>:<button type="button" className="practice-primary" onClick={onShelf}><LayoutGrid size={20} aria-hidden="true"/>Open my binder</button>}
   <SharePull shots={rip.pulls.map(p=>({slug:p.slug,finish:p.finish,title:titleOf(p.slug)}))} headline={`${pkFinishes[best.finish].name.toUpperCase()} PULL`} line={titleOf(best.slug)} text={pkShareText(rip.pulls,titleOf)} label="Share this pull"/>
   {left>0&&<button type="button" className="pk-btn" onClick={onShelf}>My binder</button>}
  </div>
 </div>;
}

/* ---------- One card, up close ---------- */
function Viewer({slug,save,catalog,onMove,onClose}:{slug:string;save:PkSave;catalog:PkCatalog;onMove:(by:number)=>void;onClose:()=>void}){
 const card=catalog.cards.get(slug),own=save.cards[slug],[turned,setTurned]=useState(''),flipped=turned===slug,flip=()=>{setTurned(flipped?'':slug);playJuice('tick');};
 if(!card||!own)return null;
 const keys=(e:KeyboardEvent)=>{if(e.key==='ArrowRight')onMove(1);else if(e.key==='ArrowLeft')onMove(-1);};
 return <Dialog.Root open onOpenChange={o=>{if(!o)onClose();}}><Dialog.Portal><Dialog.Overlay className="tm-overlay pk-dim"/>
  <Dialog.Content className="pk-view" aria-describedby={undefined} onKeyDown={keys}>
   <Dialog.Close className="tm-close" aria-label="Close card"><X size={20} aria-hidden="true"/></Dialog.Close>
   <button type="button" className="pk-flip pk-flip-big" data-up={!flipped} onClick={flip} {...tilt} aria-label={flipped?'Show the poster':'Turn the card over'}>
    <span className="pk-turn"><span className="pk-info" data-finish={pkFinishes[own.finish].id}><Info card={card}/></span><Face slug={slug} finish={own.finish} eager/></span>
   </button>
   <Dialog.Title>{card.title}</Dialog.Title>
   <p className="pk-view-meta"><FinishTag finish={own.finish}/><span>{card.year}</span>{own.count>1&&<span>Pulled {own.count} times</span>}</p>
   <div className="pk-view-row">
    <button type="button" className="pk-btn" aria-label="Previous card" onClick={()=>onMove(-1)}><ArrowLeft size={20} aria-hidden="true"/></button>
    <button type="button" className="pk-btn" onClick={flip}><RefreshCw size={17} aria-hidden="true"/>{flipped?'Poster':'Turn over'}</button>
    <button type="button" className="pk-btn" aria-label="Next card" onClick={()=>onMove(1)}><ArrowRight size={20} aria-hidden="true"/></button>
   </div>
   {flipped&&<div className="sr-only"><Info card={card}/></div>}
  </Dialog.Content></Dialog.Portal></Dialog.Root>;
}
function Info({card}:{card:PkCard}){
 return <><em>{card.region==='tv'?'TV show':'Movie'}, {card.year}</em><b>{card.title}</b>
  {card.director&&<span><small>Directed by</small>{card.director}</span>}{card.cast.length>0&&<span><small>Starring</small>{card.cast.join(', ')}</span>}
  {!card.director&&<span><small>Language</small>{card.language}</span>}<span><small>Clue 1</small>{card.clue}</span></>;
}

/* ---------- Binder ---------- */
const page=36;
function Binder({save,catalog,onView}:{save:PkSave;catalog:PkCatalog;onView:(slug:string,list:string[])=>void}){
 const [only,setOnly]=useState<'all'|PkFinish>('all'),[shown,setShown]=useState(page);
 const all=newestCards(save.cards).filter(([s])=>catalog.cards.has(s)),list=all.filter(([,c])=>only==='all'||c.finish===only).map(([s])=>s);
 return <section className="pk-binder" aria-labelledby="pk-binder-title">
  <div className="pk-head"><h2 id="pk-binder-title">My binder</h2><p><b>{all.length}</b> of {catalog.slugs.length} cards</p></div>
  {all.length===0?<p className="pk-empty">Rip your first pack and the cards land here.</p>:<>
   <div className="pk-chips" role="group" aria-label="Filter by finish">{(['all',3,2,1,0] as const).map(f=>{const n=f==='all'?all.length:all.filter(([,c])=>c.finish===f).length;return <button key={f} type="button" aria-pressed={only===f} disabled={!n} onClick={()=>{setOnly(f);setShown(page);}}>{f==='all'?'All':pkFinishes[f].name} <span>{n}</span></button>;})}</div>
   <ul className="pk-grid">{list.slice(0,shown).map(s=><li key={s}><button type="button" className="pk-mini" onClick={()=>onView(s,list)} {...tilt} aria-label={`${catalog.cards.get(s)!.title}, ${pkFinishes[save.cards[s].finish].name}. Open card`}><Face slug={s} finish={save.cards[s].finish}/></button></li>)}</ul>
   {list.length>shown&&<button type="button" className="pk-btn pk-more" onClick={()=>setShown(shown+page)}>Show {Math.min(page,list.length-shown)} more</button>}
  </>}
 </section>;
}
function Sets({save,catalog,onChase,onView}:{save:PkSave;catalog:PkCatalog;onChase:(s:PkSet)=>void;onView:(slug:string,list:string[])=>void}){
 const chase=chasedSet(save,catalog),[all,setAll]=useState(false),order=[...catalog.sets].sort((a,b)=>Number(b.id===chase?.id)-Number(a.id===chase?.id)||setOwned(save,b)/b.slugs.length-setOwned(save,a)/a.slugs.length);
 return <section className="pk-sets" aria-labelledby="pk-sets-title">
  <div className="pk-head"><h2 id="pk-sets-title">Sets</h2><p>Chase one and every pack has a card you’re missing from it. Finish it for {pkSetReward} packs.</p></div>
  <ul>{order.slice(0,all?undefined:6).map(s=>{const n=setOwned(save,s),full=n===s.slugs.length,on=s.id===chase?.id;return <li key={s.id} data-on={on&&!full} data-full={full}>
   <div className="pk-set-top"><div><strong>{s.name}</strong><span>{s.role==='director'?'Director':'Star'} · {n} of {s.slugs.length}</span></div>
    {full?<span className="pk-full"><Check size={17} aria-hidden="true"/>Complete</span>:<button type="button" aria-pressed={on} aria-label={`Chase ${s.name}`} onClick={()=>onChase(s)}><Crosshair size={17} aria-hidden="true"/>{on?'Chasing':'Chase'}</button>}</div>
   <div className="pk-set-row" role="group" aria-label={`${s.name} cards`}>{s.slugs.map(slug=>{const own=save.cards[slug],title=catalog.cards.get(slug)!.title;return own?<button key={slug} type="button" className="pk-mini" aria-label={`${title}, ${pkFinishes[own.finish].name}. Open card`} onClick={()=>onView(slug,s.slugs.filter(x=>save.cards[x]))}><Face slug={slug} finish={own.finish}/></button>:<span key={slug} className="pk-gap" title={title}><img src={posterUrl(slug)} alt={`${title}, missing`} width={400} height={600} loading="lazy" decoding="async"/></span>;})}</div>
  </li>;})}</ul>
  {!all&&catalog.sets.length>6&&<button type="button" className="pk-btn pk-more" onClick={()=>setAll(true)}>Show all {catalog.sets.length} sets</button>}
 </section>;
}

export function PosterPacks({onBack}:{onBack:()=>void}){
 usePrimeJuice();
 const live=usePacks(),[catalog,setCatalog]=useState<PkCatalog|null>(null),[failed,setFailed]=useState(false),[tries,setTries]=useState(0);
 const [phase,setPhase]=useState<'shelf'|'rip'|'open'|'haul'>('shelf'),[rip,setRip]=useState<PkRip|null>(null),[view,setView]=useState<{slug:string;list:string[]}|null>(null),[blocked,setBlocked]=useState(false),[count,setCount]=useState(0);
 const title=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{let on=true;fetch(posterSourcesUrl).then(r=>r.ok?r.json():Promise.reject(new Error('poster list'))).then(d=>{if(on)setCatalog(buildPkCatalog(d as PosterSources));}).catch(()=>{if(on)setFailed(true);});return()=>{on=false;};},[tries]);
 useEffect(()=>{title.current?.focus({preventScroll:true});},[]);
 useEffect(()=>{if(live)keepDue();},[live]);
 // The cards are saved the moment the foil gives way, so a refresh never loses or rerolls a pull.
 const torn=useCallback(()=>{
  if(!catalog)return;
  const r=ripPack(readNow().save,catalog,Math.random);if(!r){setPhase('shelf');setCount(c=>c+1);window.dispatchEvent(new Event(packEvent));return;}
  setBlocked(!writeSave(r.save));setRip(r);setPhase('rip');playJuice('round');vibrate('correct');
  setTimeout(()=>{setPhase('open');},reduced()?0:420);
 },[catalog]);
 const shelf=()=>{setPhase('shelf');setRip(null);setCount(c=>c+1);window.scrollTo({top:0});setTimeout(()=>title.current?.focus({preventScroll:true}),0);};
 const save=live?.save,packs=save?.packs??0,xp=live?.xp??0,chase=save&&catalog?chasedSet(save,catalog):undefined,left=xpToNextPack(xp);
 const open=(slug:string,list:string[])=>setView({slug,list});
 const step=(by:number)=>setView(v=>{if(!v)return v;const i=v.list.indexOf(v.slug);return {...v,slug:v.list[(i+by+v.list.length)%v.list.length]};});
 return <section className="practice-area pk-area" aria-label="Poster Packs" data-phase={phase}>
  <div className="practice-nav"><button type="button" className="text-button" onClick={onBack}>Back to game intro</button></div>
  {(phase==='shelf'||phase==='rip')&&<>
   <div className="pk-stage">
    <div className="pk-table">{packs>0||phase==='rip'?<>{packs>1&&<i className="pk-spare" aria-hidden="true"/>}{packs>2&&<i className="pk-spare" aria-hidden="true"/>}<Pack key={count} ready={!!catalog} ripping={phase==='rip'} onTorn={torn}/></>:<div className="pk-none" aria-hidden="true"><LogoSymbol size={84}/></div>}</div>
    <div className="pk-copy">
     <h1 ref={title} tabIndex={-1}>Poster Packs</h1>
     <p className="pk-lede">{save&&!packs?`You’re out of packs. ${left} more XP in any mode gets you the next one, and there’s a free one tomorrow.`:'Drag across the top of the pack to tear it open. Five posters inside, one always Neon or better.'}</p>
     {failed?<button type="button" className="practice-primary" onClick={()=>{setFailed(false);setTries(tries+1);}}>The posters didn’t load. Try again</button>
      :packs>0||!save||phase==='rip'?<button type="button" className="practice-primary pk-go" disabled={!catalog||!packs||phase==='rip'} onClick={()=>setPhase('rip')}><PackageOpen size={22} aria-hidden="true"/>{save?`Rip a pack (${packs})`:'Getting your packs'}</button>
      :<button type="button" className="practice-primary pk-go" onClick={onBack}>Play for XP</button>}
     <div className="pk-next"><div role="progressbar" aria-label="XP to the next pack" aria-valuemin={0} aria-valuemax={pkXp} aria-valuenow={pkXp-left}><span style={{width:`${(pkXp-left)/pkXp*100}%`}}/></div><p>Next pack in {left} XP{save&&save.stubs>0?`. ${save.stubs} of ${pkStubsPerPack} stubs from doubles`:''}</p></div>
     {chase&&save&&<p className="pk-chasing"><Crosshair size={18} aria-hidden="true"/><span>Chasing <b>{chase.name}</b>, {setOwned(save,chase)} of {chase.slugs.length}</span></p>}
    </div>
   </div>
   {blocked&&<p className="notice">This browser is blocking saved data, so your cards only last until you close this tab.</p>}
   {save&&catalog&&phase==='shelf'&&<><Sets save={save} catalog={catalog} onView={open} onChase={s=>{writeSave({...readNow().save,chase:s.id});playJuice('tick');}}/><Binder save={save} catalog={catalog} onView={open}/>
   <div className="pk-fine"><p>Any card: Matte 68%, Neon 22%, Holo 8%, Gold 2%. Last card: Neon 75%, Holo 21%, Gold 4%. Five packs without a Holo or Gold and the sixth always has one. Packs are only earned by playing and nothing here costs money.</p><p>Posters and credits come from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</p></div></>}
  </>}
  {phase==='open'&&rip&&catalog&&<Opening rip={rip} catalog={catalog} onDone={()=>{setPhase('haul');window.scrollTo({top:0});}}/>}
  {phase==='haul'&&rip&&catalog&&<Haul rip={rip} catalog={catalog} left={packs} onAgain={shelf} onShelf={()=>{shelf();setTimeout(()=>document.getElementById('pk-binder-title')?.scrollIntoView({block:'start'}),60);}} onView={s=>open(s,rip.pulls.map(p=>p.slug))}/>}
  {view&&save&&catalog&&<Viewer slug={view.slug} save={save} catalog={catalog} onMove={step} onClose={()=>setView(null)}/>}
 </section>;
}

/** Home banner: how many packs are waiting, and the best cards you own (three samples until then). */
export function PacksHomeBanner({onOpen}:{onOpen:()=>void}){
 const live=usePacks(),packs=live?.save.packs??0,own=live?bestCards(live.save.cards,3):[],xp=live?.xp??0;
 const cards=own.length>=3?own:([{slug:'interstellar',finish:2},{slug:'spider-man-into-the-spider-verse',finish:3},{slug:'enthiran',finish:1}] as {slug:string;finish:PkFinish}[]),total=live?Object.keys(live.save.cards).length:0;
 return <a href="?packs=1" className="pk-home" onClick={e=>{if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();onOpen();}}>
  <span className="pk-home-copy"><strong>Poster Packs</strong><span>{total?`${total} ${total===1?'card':'cards'} in your binder. Play anything to earn more.`:'Play anything, earn packs, rip them open. Collect 900 posters.'}</span>
   <em>{packs>0?`Rip ${packs===1?'a pack':`${packs} packs`}`:live?`Next pack in ${xpToNextPack(xp)} XP`:'Open my packs'}<ArrowRight size={19} aria-hidden="true"/></em></span>
  <span className="pk-home-art" aria-hidden="true">{cards.map(c=><i key={c.slug}><Face slug={c.slug} finish={c.finish}/></i>)}<span className="pk-home-pack"><PackArt/>{packs>0&&<s>{packs}</s>}</span></span>
 </a>;
}
