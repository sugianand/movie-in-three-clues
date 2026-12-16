'use client';
import {useCallback,useEffect,useMemo,useRef,useState,useSyncExternalStore,type AnimationEvent,type CSSProperties,type MouseEvent,type PointerEvent} from 'react';
import {createPortal} from 'react-dom';
import {ArrowRight,ChevronLeft,ChevronRight,Clapperboard,ImageDown,Link2,Pause,Play,RotateCcw,X} from 'lucide-react';
import {LogoSymbol} from '@/components/brand-mark';
import {CountUp,usePrimeJuice} from '@/components/juice';
import {diaryKey,readDiary,type GameId} from '@/lib/diary';
import {bests,castRole,chemistry,cleanName,clockLine,decodeFilm,ecFirstShare,ecMinGames,ecNameMax,ecPeak,ecReady,ecShareText,ecTop,ecTotal,filmUrl,gameName,hourName,makeFilm,roles,roleWhy,rollOf,sampleFilm,sceneMs,scenesOf,topQuiz,type EcFilm,type RoleId,type SceneId} from '@/lib/end-credits';
import {mascots,type Slot} from '@/lib/end-credits-art';
import {posterHeight,posterWidth,renderFilmPoster,titleLines} from '@/lib/end-credits-card';
import {juice} from '@/lib/juice';
import {playJuice,type SoundCue} from '@/lib/juice-sound';
import {parseProgression,progressionStorageKey} from '@/lib/progression';
import {progressionEventName,readProgression} from '@/lib/progression-store';
import {shareOrDownload} from '@/lib/share-card';

const nameKey='three-clues-credits-v1';
const reduced=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const readName=()=>{try{return cleanName(JSON.parse(localStorage.getItem(nameKey)||'{}')?.name);}catch{return '';}};
const readMine=():EcFilm=>{const p=readProgression(typeof localStorage==='undefined'?undefined:localStorage);return makeFilm(readDiary(localStorage,p),p,readName());};
const num=(n:number)=>n.toLocaleString('en-US');
const vars=(v:Record<string,string|number>)=>v as CSSProperties;
const plain=(e:MouseEvent)=>!e.defaultPrevented&&e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey;

/** Whose film it is. Friends are "they" unless the link carries a name. */
type Voice={kind:'mine'|'friend'|'sample';who:string;your:string;you:string};
const voiceOf=(kind:Voice['kind'],f:EcFilm):Voice=>kind==='friend'?{kind,who:f.name||'Your friend',your:'their',you:f.name||'your friend'}:{kind,who:'You',your:'your',you:'you'};

export function Mascot({id,className=''}:{id:RoleId;className?:string}){
 const r=roles[id],ink=r.ink==='#ffffff'?'#0d0a1c':r.ink,color=(s:Slot)=>s==='main'?r.bg:s==='pop'?r.pop:s==='ink'?ink:s==='white'?'#fff':'none';
 return <svg className={`ec-mascot ${className}`} viewBox="0 0 200 200" aria-hidden="true" focusable="false" strokeLinecap="round" strokeLinejoin="round">{mascots[id].map((s,i)=><path key={i} d={s.d} fill={color(s.fill)} stroke={s.stroke?color(s.stroke):undefined} strokeWidth={s.width}/>)}</svg>;
}

/* ---------- Scenes ---------- */
const cues:Partial<Record<SceneId,SoundCue>>={leader:'tick',total:'round',first:'clue',clock:'clue',best:'streak',poster:'finish'};
/** The size of one giant line of type, so a 4 digit number and a 1 digit number both fill the width. */
const fill=(s:string)=>vars({'--chars':Math.max(2,s.length)});

function say(scene:SceneId,f:EcFilm,v:Voice):string{
 const role=castRole(f),peak=ecPeak(f),total=ecTotal(f);
 switch(scene){
  case 'leader':return v.kind==='friend'?`End Credits, starring ${v.who}.`:v.kind==='sample'?'End Credits. This is a sample film.':'End Credits, starring you.';
  case 'total':return `${v.who} finished ${total} games with ${f.right} right answers on ${f.days} different ${f.days===1?'day':'days'}.`;
  case 'top':return '';
  case 'first':return `${ecFirstShare(f)}% of ${v.your} solves needed just one clue: ${f.first} of ${f.solves}.`;
  case 'clock':return peak===null?'':`Most games were played around ${hourName(peak)}. ${clockLine(peak)}`;
  case 'best':return `Personal bests: ${bests(f).map(b=>`${b.value} ${b.label}`).join(', ')}.`;
  case 'role':return `${v.who} ${v.kind==='friend'?'was':'were'} cast as ${role.name}. ${role.line} ${roleWhy(f,role.id)}.`;
  case 'roll':return `Credits. ${rollOf(f).map(r=>`${r.job}: ${r.names.join(', ')}`).join('. ')}.`;
  default:return 'The end.';
 }
}

function Leader({v}:{v:Voice}){
 return <><div className="ec-leader" aria-hidden="true"><i/><u/><u/>{[3,2,1].map((n,i)=><b key={n} style={vars({'--i':i})}>{n}</b>)}</div>
  <div className="ec-title"><LogoSymbol size={76}/><h2>End <em>Credits</em></h2><p>{v.kind==='friend'?<>Starring {v.who}</>:v.kind==='sample'?'A sample film':'Starring you'}</p></div></>;
}
function Total({f,v}:{f:EcFilm;v:Voice}){
 const n=ecTotal(f),strip=<span>{Array.from({length:12},(_,i)=><i key={i}>{i%2?'ADMIT ONE':'3C'}</i>)}</span>;
 return <><div className="ec-tape" aria-hidden="true">{strip}{strip}</div>
  <div className="ec-copy"><p className="ec-kicker">{v.who} showed up for</p><h2 className="ec-giant" style={fill(String(n))}><CountUp value={n} duration={1500}/></h2><p className="ec-next">games, start to finish</p>
   <p className="ec-note">{num(f.right)} right {f.right===1?'answer':'answers'}{f.days>0&&<> on {num(f.days)} different {f.days===1?'day':'days'}</>}.</p></div>
  <div className="ec-tape ec-tape-b" aria-hidden="true">{strip}{strip}</div></>;
}
function TopGames({f,v,onDone}:{f:EcFilm;v:Voice;onDone:()=>void}){
 const quiz=useMemo(()=>topQuiz(f),[f]),top=ecTop(f).slice(0,5),[pick,setPick]=useState<GameId|null>(null),open=!!quiz&&!pick;
 const result=useRef<HTMLHeadingElement>(null);
 function answer(id:GameId){if(!quiz||pick)return;setPick(id);onDone();juice(id===quiz.answer?'correct':'wrong',{target:id===quiz.answer?undefined:document.querySelector('.ec-stage')});requestAnimationFrame(()=>result.current?.focus({preventScroll:true}));}
 useEffect(()=>{if(!quiz)onDone();},[quiz]);// eslint-disable-line react-hooks/exhaustive-deps
 if(open)return <div className="ec-copy ec-quiz"><p className="ec-kicker">Pop quiz</p><h2>Which game did {v.you} play the most?</h2>
  <div>{quiz.options.map((id,i)=><button type="button" key={id} style={vars({'--i':i})} onClick={()=>answer(id)}>{gameName(id)}</button>)}</div></div>;
 const best=top[0],hit=pick===quiz?.answer;
 return <div className="ec-copy ec-top"><p className="ec-kicker">{!quiz?'No favourites':hit?'Called it':'Plot twist'}</p><h2 tabIndex={-1} ref={result}>{quiz?<>It was {gameName(best.id)}.</>:<>{v.who} could not pick just one.</>}</h2>
  <ol>{top.map((t,i)=><li key={t.id} style={vars({'--i':i,'--w':t.n/best.n})}><span>{gameName(t.id)}</span><i/><b>{num(t.n)}</b></li>)}</ol></div>;
}
function First({f,v}:{f:EcFilm;v:Voice}){
 const p=ecFirstShare(f);
 return <><div className="ec-frames" aria-hidden="true">{Array.from({length:100},(_,i)=><i key={i} data-on={i<p} style={vars({'--i':i})}/>)}</div>
  <div className="ec-copy"><h2 className="ec-giant" style={fill(`${p}%`)}><CountUp value={p} duration={1600}/>%</h2><p className="ec-next">of {v.your} solves needed just one clue.</p><p className="ec-note">{num(f.first)} out of {num(f.solves)}. {p>=40?'The other two clues are filing a complaint.':p>=20?'The rest got the full trailer.':'Patience is also a strategy.'}</p></div></>;
}
function Clock({f}:{f:EcFilm}){
 const peak=ecPeak(f)??0;
 return <><div className="ec-clock" aria-hidden="true">{f.hours.map((n,h)=><i key={h} data-peak={h===peak} style={vars({'--h':h,'--n':n})}/>)}<span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span></div>
  <div className="ec-copy"><p className="ec-kicker">Peak screen time</p><h2 className="ec-giant" style={fill(hourName(peak))}>{hourName(peak)}</h2><p className="ec-next">{clockLine(peak)}</p></div></>;
}
function Best({f}:{f:EcFilm}){
 const [a,...rest]=bests(f);
 return <div className="ec-copy"><p className="ec-kicker">For the highlight reel</p><h2 className="ec-giant ec-echo" style={fill(String(a.value))}>{[4,3,2,1].map(i=><s key={i} aria-hidden="true" style={vars({'--i':i})}>{a.value}</s>)}<CountUp value={a.value} duration={900}/></h2><p className="ec-next">{a.label}</p>
  {rest.length>0&&<ul className="ec-bests">{rest.map((b,i)=><li key={b.id} style={vars({'--i':i})}><b>{num(b.value)}</b>{b.label}</li>)}</ul>}</div>;
}
function RoleReveal({f,v}:{f:EcFilm;v:Voice}){
 const role=castRole(f),{the,lines}=titleLines(role.name),long=Math.max(...lines.map(l=>l.length));
 function onAnimationStart(e:AnimationEvent){if(e.animationName==='ec-iris')juice('win');}
 return <><div className="ec-hush" aria-hidden="true"><p>{v.kind==='friend'?`And ${v.who} was cast as`:'And you were cast as'}</p></div>
  <div className="ec-reveal" onAnimationStart={onAnimationStart}><div className="ec-rays" aria-hidden="true"/><Mascot id={role.id}/>
   <div className="ec-copy"><h2 style={vars({'--chars':long})}><small>{the}</small>{lines.map((l,i)=><span key={l} style={vars({'--i':i})}>{l}</span>)}</h2><p className="ec-next">{role.line}</p><p className="ec-note">{roleWhy(f,role.id)}</p></div></div></>;
}
function Roll({f}:{f:EcFilm}){
 return <div className="ec-roll"><dl>{rollOf(f).map(r=><div key={r.job}><dt>{r.job}</dt>{r.names.map(n=><dd key={n}>{n}</dd>)}</div>)}<div className="ec-roll-end"><LogoSymbol size={64}/><p>No posters were harmed in the making of this film.</p></div></dl></div>;
}

/* ---------- The last frame: share it, or answer a friend's film with your own ---------- */
function MyPoster({film,onName,onReplay}:{film:EcFilm;onName:(name:string)=>void;onReplay:()=>void}){
 const [image,setImage]=useState<{file:File;url:string}|null>(null),[note,setNote]=useState(''),[copyText,setCopyText]=useState(''),[busy,setBusy]=useState(false);
 const role=castRole(film);
 useEffect(()=>{
  let off=false,url='';
  const wait=setTimeout(()=>void renderFilmPoster(film).then(blob=>{if(off)return;url=URL.createObjectURL(blob);setImage({file:new File([blob],`three-clues-end-credits-${role.id}.png`,{type:'image/png'}),url});}).catch(e=>{if(!off)setNote(e instanceof Error?e.message:'Image export is unavailable.');}),250);
  return()=>{off=true;clearTimeout(wait);if(url)setTimeout(()=>URL.revokeObjectURL(url),4000);};
 },[film,role.id]);
 async function share(){
  if(!image||busy)return;setBusy(true);setNote('');
  try{const r=await shareOrDownload(image.file,ecShareText(film));setNote(r==='shared'?'Shared.':r==='downloaded'?'Saved the poster to your downloads.':'');}finally{setBusy(false);}
 }
 async function copy(){
  const text=ecShareText(film);
  try{await navigator.clipboard.writeText(text);setCopyText('');setNote('Copied. Friends can watch your film from the link.');}
  catch{setCopyText(text);setNote('Copy this text to share your film.');}
 }
 return <div className="ec-end">
  <div className="ec-poster">{image?/* eslint-disable-next-line @next/next/no-img-element */<img src={image.url} width={posterWidth} height={posterHeight} alt={`Poster: ${film.name||'you'} as ${role.name}. ${role.line}`}/>:<span style={{background:role.bg}}><Mascot id={role.id}/></span>}</div>
  <div className="ec-end-side">
   <h2>That’s a wrap.</h2>
   <label>Name on the poster<input type="text" maxLength={ecNameMax} autoComplete="nickname" placeholder="Optional" defaultValue={film.name} onChange={e=>onName(e.target.value)}/></label>
   <button type="button" className="ec-btn ec-btn-main" disabled={!image||busy} onClick={()=>void share()}><ImageDown size={20} aria-hidden="true"/>{image?'Share my poster':'Printing the poster…'}</button>
   <button type="button" className="ec-btn" onClick={()=>void copy()}><Link2 size={20} aria-hidden="true"/>Copy film link</button>
   <button type="button" className="ec-btn ec-btn-quiet" onClick={onReplay}><RotateCcw size={18} aria-hidden="true"/>Watch again</button>
   {copyText&&<textarea readOnly rows={3} aria-label="Film link to copy" value={copyText} onFocus={e=>e.currentTarget.select()}/>}
   <p role="status">{note}</p>
  </div>
 </div>;
}
function GuestEnd({film,mine,v,onMine,onReplay}:{film:EcFilm;mine:EcFilm;v:Voice;onMine:()=>void;onReplay:()=>void}){
 const ready=ecReady(mine),c=chemistry(mine,film),left=ecMinGames-ecTotal(mine),friend=v.kind==='friend';
 return <div className="ec-end ec-guest">
  {friend&&ready?<><div className="ec-pair" aria-hidden="true"><span style={{background:castRole(mine).bg}}><Mascot id={castRole(mine).id}/></span><span style={{background:castRole(film).bg}}><Mascot id={castRole(film).id}/></span></div>
   <div className="ec-end-side"><p className="ec-kicker">You and {v.you}</p><h2 className="ec-giant" style={fill('100')}><CountUp value={c.score} duration={1500}/>%</h2><p className="ec-next">{c.title}</p><p className="ec-note">{c.line}</p>
    <button type="button" className="ec-btn ec-btn-main" onClick={onMine}>Roll my own film<ArrowRight size={20} aria-hidden="true"/></button><button type="button" className="ec-btn ec-btn-quiet" onClick={onReplay}><RotateCcw size={18} aria-hidden="true"/>Watch again</button></div></>
  :<><div className="ec-pair" aria-hidden="true"><span style={{background:castRole(film).bg}}><Mascot id={castRole(film).id}/></span><span className="ec-unknown">?</span></div>
   <div className="ec-end-side"><h2>Who are you going to be?</h2><p className="ec-next">{ready?'Your own film is ready.':`Finish ${left} ${left===1?'game':'games'} and your film is ready.`}</p>
    <button type="button" className="ec-btn ec-btn-main" onClick={onMine}>{ready?'Roll my film':'Start playing'}<ArrowRight size={20} aria-hidden="true"/></button><button type="button" className="ec-btn ec-btn-quiet" onClick={onReplay}><RotateCcw size={18} aria-hidden="true"/>Watch again</button></div></>}
 </div>;
}

/* ---------- The player ---------- */
function Player({film,mine,kind,start,onClose,onName,onMine}:{film:EcFilm;mine:EcFilm;kind:Voice['kind'];start:'first'|'last';onClose:()=>void;onName:(n:string)=>void;onMine:()=>void}){
 const scenes=useMemo(()=>scenesOf(film),[film]),v=voiceOf(kind,film),role=castRole(film);
 const [at,setAt]=useState(start==='last'?scenes.length-1:0),[paused,setPaused]=useState(false),[held,setHeld]=useState(false),[answered,setAnswered]=useState(false),[run,setRun]=useState(0);
 const scene=scenes[Math.min(at,scenes.length-1)],ms=scene==='top'?(answered?5600:0):sceneMs[scene],last=at>=scenes.length-1;
 const layer=useRef<HTMLDivElement>(null),hold=useRef<{timer:ReturnType<typeof setTimeout>|undefined;was:boolean}>({timer:undefined,was:false});
 const end=scenes.length-1,go=useCallback((to:number)=>{setAt(Math.max(0,Math.min(end,to)));setAnswered(false);setRun(n=>n+1);setPaused(false);},[end,setPaused]);
 useEffect(()=>{layer.current?.focus({preventScroll:true});const was=document.documentElement.style.overflow;document.documentElement.style.overflow='hidden';return()=>{document.documentElement.style.overflow=was;};},[]);
 useEffect(()=>{const cue=cues[scene];if(cue)playJuice(cue);},[scene,run]);
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{
   const el=e.target as HTMLElement|null,typing=!!el?.closest('input,textarea');
   if(e.key==='Escape'){e.preventDefault();onClose();return;}
   if(typing||e.metaKey||e.ctrlKey||e.altKey)return;
   if(e.key==='ArrowRight'){e.preventDefault();if(at<scenes.length-1)go(at+1);}
   else if(e.key==='ArrowLeft'){e.preventDefault();go(at-1);}
   else if(e.key===' '&&!el?.closest('button')){e.preventDefault();if(ms)setPaused(p=>!p);}
   else if(e.key==='Tab'){ // keep Tab inside the film
    const all=[...(layer.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input,textarea')??[])].filter(n=>n.offsetParent!==null);if(!all.length)return;
    const first=all[0],end=all[all.length-1],now=document.activeElement;
    if(e.shiftKey&&(now===first||now===layer.current)){e.preventDefault();end.focus();}else if(!e.shiftKey&&now===end){e.preventDefault();first.focus();}
   }
  };
  const hide=()=>{if(document.hidden)setPaused(true);};
  window.addEventListener('keydown',key);document.addEventListener('visibilitychange',hide);
  return()=>{window.removeEventListener('keydown',key);document.removeEventListener('visibilitychange',hide);};
 },[at,go,ms,onClose,scenes.length]);
 useEffect(()=>{const h=hold.current;return()=>clearTimeout(h.timer);},[]);
 // Press and hold pauses, like any story. The click that follows a hold must not skip the scene.
 const down=(e:PointerEvent)=>{if(e.button!==0)return;hold.current.was=false;clearTimeout(hold.current.timer);hold.current.timer=setTimeout(()=>{hold.current.was=true;setHeld(true);},240);};
 const up=()=>{clearTimeout(hold.current.timer);setHeld(false);};
 const tap=(by:1|-1)=>()=>{if(hold.current.was){hold.current.was=false;return;}if(by<0||!last)go(at+by);};
 const press={onPointerDown:down,onPointerUp:up,onPointerCancel:up,onPointerLeave:up,onContextMenu:(e:MouseEvent)=>e.preventDefault()};
 const stopped=paused||held,done=useCallback(()=>setAnswered(true),[]);
 return createPortal(<div className="ec-play" ref={layer} tabIndex={-1} role="dialog" aria-modal="true" aria-label="End Credits" data-scene={scene} data-paused={stopped} style={vars({'--ec-role':role.bg,'--ec-role-ink':role.ink,'--ec-role-pop':role.pop})}>
  <p className="sr-only" role="status" aria-live="polite">{say(scene,film,v)}</p>
  <button type="button" className="ec-tap ec-tap-back" aria-label="Previous scene" disabled={at===0} onClick={tap(-1)} {...press}><ChevronLeft aria-hidden="true"/></button>
  <button type="button" className="ec-tap ec-tap-next" aria-label="Next scene" disabled={last} onClick={tap(1)} {...press}><ChevronRight aria-hidden="true"/></button>
  <div className="ec-stage">
   <div className="ec-scene" key={`${scene}-${run}`} data-scene={scene}>
    {scene==='leader'?<Leader v={v}/>:scene==='total'?<Total f={film} v={v}/>:scene==='top'?<TopGames f={film} v={v} onDone={done}/>:scene==='first'?<First f={film} v={v}/>:scene==='clock'?<Clock f={film}/>:scene==='best'?<Best f={film}/>:scene==='role'?<RoleReveal f={film} v={v}/>:scene==='roll'?<Roll f={film}/>
     :kind==='mine'?<MyPoster film={film} onName={onName} onReplay={()=>go(0)}/>:<GuestEnd film={film} mine={mine} v={v} onMine={onMine} onReplay={()=>go(0)}/>}
   </div>
   <div className="ec-bar">
    <div className="ec-ticks" aria-hidden="true">{scenes.map((s,i)=><i key={s} data-state={i<at?'done':i>at?'todo':ms?'now':'wait'}>{i===at&&ms>0&&<b key={`${run}-${ms}`} style={{animationDuration:`${ms}ms`}} onAnimationEnd={()=>{if(!last)go(at+1);}}/>}</i>)}</div>
    <div className="ec-tools">{kind==='sample'&&<span>Sample film</span>}
     <button type="button" className="ec-pause" aria-pressed={paused} aria-label={paused?'Play':'Pause'} hidden={!ms} onClick={()=>setPaused(p=>!p)}>{paused?<Play size={20} aria-hidden="true"/>:<Pause size={20} aria-hidden="true"/>}</button>
     <button type="button" aria-label="Close the film" onClick={onClose}><X size={22} aria-hidden="true"/></button></div>
   </div>
  </div>
 </div>,document.body);
}

/* ---------- The screen before the film ---------- */
type Linked={film:EcFilm|null;broken:boolean};
function readLink():Linked{const q=new URLSearchParams(window.location.search),code=q.get('credits');if(!code||code==='1')return {film:null,broken:false};const film=decodeFilm(code,q.get('by'));return {film,broken:!film};}

export function EndCredits({onBack}:{onBack:()=>void}){
 const [link,setLink]=useState(readLink),[mine,setMine]=useState(readMine),[play,setPlay]=useState<{kind:Voice['kind'];start:'first'|'last'}|null>(null),[seen,setSeen]=useState(false);
 const opener=useRef<HTMLButtonElement>(null);
 usePrimeJuice();
 const ready=ecReady(mine),total=ecTotal(mine),friend=link.film,left=ecMinGames-total,guest=friend?voiceOf('friend',friend):null;
 const open=(kind:Voice['kind'],start:'first'|'last'='first')=>setPlay({kind,start});
 const close=useCallback(()=>{setPlay(null);setSeen(true);requestAnimationFrame(()=>opener.current?.focus({preventScroll:true}));},[]);
 const named=useRef(mine);
 const setName=useCallback((raw:string)=>{const name=cleanName(raw);if(name===named.current.name)return;try{localStorage.setItem(nameKey,JSON.stringify({name}));}catch{}named.current={...named.current,name};setMine(named.current);},[]);
 // "Roll mine" after a friend's film: drop their link, then run yours, or go and play if there is nothing to show yet.
 function rollMine(){window.history.replaceState(null,'','?credits=1');setLink({film:null,broken:false});if(ready)open('mine');else{setPlay(null);onBack();}}
 const film=play?.kind==='friend'&&friend?friend:play?.kind==='sample'?sampleFilm:mine;
 return <section className="practice-area ec-area" aria-label="End Credits">
  <div className="practice-nav"><button type="button" className="text-button" onClick={onBack}>Back to game intro</button></div>
  {play&&<Player key={play.kind} film={film} mine={mine} kind={play.kind} start={play.start} onClose={close} onName={setName} onMine={rollMine}/>}
  <div className="practice-panel ec-setup">
   <div className="ec-setup-copy">
    <h1>{guest?<>{friend!.name||'A friend'} sent you <em>their film</em></>:<>End <em>Credits</em></>}</h1>
    <p className="practice-lede">{guest?'One minute, all about how they play. Stick around for how well you two go together.':'One minute, all about how you play. It ends with the role you were born for.'}</p>
    {link.broken&&<p className="ec-broken" role="status">{ready?'That film link is damaged, so here is yours instead.':'That film link is damaged. Ask your friend to copy it again.'}</p>}
    {!guest&&!ready&&<div className="ec-slate"><span aria-hidden="true">{Array.from({length:ecMinGames},(_,i)=><i key={i} data-on={i<total}/>)}</span><p>{total?`${total} of ${ecMinGames} games in the can. `:''}Finish {left} {total?'more ':''}{left===1?'game':'games'} of anything and your film is ready.</p></div>}
    <div className="ec-go">
     {guest?<button type="button" className="practice-primary" ref={opener} onClick={()=>open('friend')}><Play size={20} aria-hidden="true"/>{seen?'Watch it again':'Watch it'}</button>
      :ready?<button type="button" className="practice-primary" ref={opener} onClick={()=>open('mine')}><Play size={20} aria-hidden="true"/>{seen?'Watch it again':'Roll my film'}</button>
      :<button type="button" className="practice-primary" ref={opener} onClick={()=>open('sample')}><Play size={20} aria-hidden="true"/>Watch a sample</button>}
     {guest?ready&&<button type="button" className="ec-second" onClick={rollMine}>Roll mine instead</button>:ready?seen&&<button type="button" className="ec-second" onClick={()=>open('mine','last')}>Go to my poster</button>:<button type="button" className="ec-second" onClick={onBack}>Pick a game</button>}
    </div>
    {!guest&&ready&&<p className="ec-facts">{num(total)} games and {num(mine.right)} right answers so far. It is made from play saved in this browser, and grows as you play.</p>}
   </div>
   <div className="ec-fan" aria-hidden="true">{(['roller','sniper','night'] as const).map(id=><span key={id} style={{background:roles[id].bg,color:roles[id].ink}}><Mascot id={id}/><b>{roles[id].name}</b></span>)}</div>
  </div>
 </section>;
}

/* ---------- Home page strip: only for people with some history ---------- */
const readLog=()=>{try{return `${localStorage.getItem(progressionStorageKey)??''}\n${localStorage.getItem(diaryKey)??''}`;}catch{return '';}};
const watchLog=(cb:()=>void)=>{window.addEventListener(progressionEventName,cb);window.addEventListener('storage',cb);return()=>{window.removeEventListener(progressionEventName,cb);window.removeEventListener('storage',cb);};};
export function EndCreditsBanner({onOpen}:{onOpen:()=>void}){
 const log=useSyncExternalStore(watchLog,readLog,()=>'');
 const total=useMemo(()=>{if(!log.trim())return 0;try{const p=parseProgression(localStorage.getItem(progressionStorageKey));return ecTotal(makeFilm(readDiary(localStorage,p),p));}catch{return 0;}},[log]);
 if(!total)return null;
 const left=ecMinGames-total;
 return <a href="?credits=1" className="ec-home" onClick={e=>{if(!plain(e))return;e.preventDefault();onOpen();}}>
  <span className="ec-home-copy"><strong>{left>0?'Your film is in production':'Your End Credits are ready'}</strong><span>{left>0?`Finish ${left} more ${left===1?'game':'games'} to see which role you get.`:`${num(total)} games, one minute, and a role with your name on it.`}</span>{left<=0&&<em><Clapperboard size={19} aria-hidden="true"/>Roll my film</em>}</span>
  <span className="ec-home-art" aria-hidden="true">{(['ensemble','everyone','breakout','stunt','survivor'] as const).map(id=><i key={id} style={{background:roles[id].bg}}><Mascot id={id}/></i>)}</span>
 </a>;
}
