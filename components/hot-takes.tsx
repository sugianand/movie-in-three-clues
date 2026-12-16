'use client';
import {memo,useCallback,useEffect,useMemo,useRef,useState,type CSSProperties} from 'react';
import {Check,Crown,Hourglass,ImageDown,Play,RefreshCw,Send,Smartphone,Swords,Undo2,X} from 'lucide-react';
import {Art} from '@/components/cap-game';
import {CountUp,usePrimeJuice} from '@/components/juice';
import {juice,vibrate} from '@/lib/juice';
import {playJuice,playSlam} from '@/lib/juice-sound';
import {buildPosterIndex,posterMap,posterSourcesUrl,posterUrl,type PosterSources} from '@/lib/poster-peek';
import {awardProgress} from '@/lib/progression-store';
import {newSeed} from '@/lib/rewind';
import {shareOrDownload} from '@/lib/share-card';
import {agreeOn,bandFor,callRight,cleanName,crownPoints,dealTakes,guessScore,matchAt,matchesIn,newerPicks,nodesOf,outIn,parseTake,parseTkSave,pathOf,roundName,roundsIn,swapTake,takeKey,tkDareText,tkGutSecs,tkNameMax,tkPools,tkSizes,tkStorageKey,tkVerdictText,winnerOf,writeTkSave,type Picks,type Take,type TkPool,type TkSave,type TkSize} from '@/lib/takes';
import {renderTakePng} from '@/lib/takes-card';
import {wmBank} from '@/lib/warmer';

const readSave=()=>{try{return parseTkSave(localStorage.getItem(tkStorageKey));}catch{return parseTkSave(null);}};
const titleOf=(id:number)=>wmBank[id].title;
const listOf=(names:readonly string[])=>names.length<2?names.join(''):`${names.slice(0,-1).join(', ')} and ${names.at(-1)}`;
const calmMotion=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
type Posters=ReadonlyMap<number,string>;
type Phase='setup'|'play'|'crown'|'dare'|'guess'|'verdict';
/** What just happened in the ring: which side was tapped, which side goes through. */
type Blow={right:boolean;through:boolean;coin?:boolean};

/** The bracket, drawn as it fills in. `marks` are the calls on a friend's picks. */
const Bracket=memo(function Bracket({line,picks,posters,marks,label}:{line:readonly number[];picks:Picks;posters:Posters;marks?:readonly boolean[];label:string}){
 const nodes=nodesOf(line,picks),size=line.length,win=winnerOf(line,picks),rounds=roundsIn(size),col=40/rounds;
 const x=(side:number,round:number)=>side===0?50:side<0?col*(round+.5):100-col*(round+.5),spot=new Map(nodes.map(n=>[`${n.round}.${n.i}`,n]));
 return <div className="tk-bracket" data-size={size}>
  <div className="tk-tree" aria-hidden="true" style={{'--col':`${col}cqw`,'--rows':size/2} as CSSProperties}>
   <svg viewBox="0 0 100 100" preserveAspectRatio="none">{[false,true].map(lit=>nodes.map(n=>{
    const next=spot.get(`${n.round+1}.${n.i>>1}`);if(!next||(n.id===win)!==lit)return null;
    const a=x(n.side,n.round),b=x(next.side,next.round),mid=(a+b)/2;
    return <path key={`${n.round}.${n.i}`} data-lit={lit} d={`M${a} ${n.y*100}H${mid}V${next.y*100}H${b}`}/>;}))}</svg>
   {nodes.map(n=>{const call=marks&&n.round>0?marks[size-size/2**(n.round-1)+n.i]:undefined;return <span key={`${n.round}.${n.i}.${n.id}`} data-out={n.out} data-side={n.side} data-win={n.side===0} data-call={call} style={{left:`${x(n.side,n.round)}%`,top:`${n.y*100}%`,'--g':1.42**n.round} as CSSProperties}>
    <Art slug={posters.get(n.id)} title={titleOf(n.id)} className="tk-art"/>{call!==undefined&&<i>{call?<Check/>:<X/>}</i>}</span>;})}
  </div>
  <ul className="sr-only" aria-label={label}>{picks.map((right,i)=>{const m=matchAt(line,picks,i)!;return <li key={i}>{roundName(m.of*2)}: {titleOf(right?m.b:m.a)} beat {titleOf(right?m.a:m.b)}{marks?marks[i]?', called it':', missed it':''}</li>;})}</ul>
 </div>;
});

/** Gut call: the clock stops while the tab is hidden, so nobody comes back to a bracket the coin filled in. */
function GutClock({onOut}:{onOut:()=>void}){
 const [left,setLeft]=useState(tkGutSecs*1000),out=useRef(onOut);
 useEffect(()=>{out.current=onOut;});
 useEffect(()=>{let ms=tkGutSecs*1000,last=performance.now();const id=setInterval(()=>{const t=performance.now();if(!document.hidden)ms-=Math.min(300,t-last);last=t;setLeft(Math.max(0,ms));if(ms<=0){clearInterval(id);out.current();}},80);return()=>clearInterval(id);},[]);
 return <p className="tk-gut" data-hot={left<1500} style={{'--left':left/(tkGutSecs*1000)} as CSSProperties}><Hourglass size={18} aria-hidden="true"/><span><i/></span><b>{Math.ceil(left/1000)}</b></p>;
}

export function HotTakes({onBack}:{onBack:()=>void}){
 const [save,setSave]=useState<TkSave>(readSave),[posters,setPosters]=useState<Posters|null>(null),[phase,setPhase]=useState<Phase>('setup'),[bad,setBad]=useState(false);
 const [line,setLine]=useState<number[]>([]),[picks,setPicks]=useState<boolean[]>([]),[gone,setGone]=useState<number[]>([]),[blow,setBlow]=useState<Blow|null>(null),[times,setTimes]=useState<Record<number,number>>({});
 const [take,setTake]=useState<Take|null>(null),[mine,setMine]=useState(false),[crown,setCrown]=useState<number|null>(null);
 const [say,setSay]=useState(''),[note,setNote]=useState(''),[fallback,setFallback]=useState(''),[image,setImage]=useState<File|null>(null);
 const heading=useRef<HTMLHeadingElement>(null),pending=useRef(0),shown=useRef(0);
 usePrimeJuice();

 /* ---------- Loading ---------- */
 const pictured=useMemo(()=>posters?.size?(id:number)=>posters.has(id):undefined,[posters]);
 const deal=useCallback((pool:TkPool,size:TkSize,map:Posters|null)=>{setGone([]);setLine(dealTakes(pool,size,newSeed(),map?.size?id=>map.has(id):undefined));},[]);
 useEffect(()=>{
  let live=true;
  const ready=(map:Posters)=>{
   if(!live)return;setPosters(map);
   const raw=new URLSearchParams(window.location.search).get('take'),first=readSave(),link=raw&&raw!=='1'?parseTake(raw):null;
   deal(first.pool,first.size,map);
   if(link){setTake(link);setPhase('dare');}
   else if(raw&&raw!=='1'){setBad(true);window.history.replaceState(null,'','?take=1');}
  };
  // Without the poster list the cards show their titles instead, and everything still works.
  fetch(posterSourcesUrl).then(r=>{if(!r.ok)throw new Error('poster list');return r.json();}).then(d=>ready(posterMap(buildPosterIndex(d as PosterSources),wmBank,wmBank.map((_,i)=>i)))).catch(()=>ready(new Map()));
  return()=>{live=false;clearTimeout(pending.current);};
 },[deal]);
 useEffect(()=>{try{localStorage.setItem(tkStorageKey,writeTkSave(save));}catch{}},[save]);

 const top=()=>requestAnimationFrame(()=>{
  window.scrollTo({top:0});heading.current?.focus({preventScroll:true});
  // On a sideways phone the posters would start below the fold.
  if(window.innerHeight<480)heading.current?.closest('.tk-head')?.scrollIntoView({block:'start'});
 });
 function show(next:Phase){clearTimeout(pending.current);setBlow(null);setNote('');setFallback('');setPhase(next);top();}
 function home(){setTake(null);setMine(false);setCrown(null);setBad(false);setPicks([]);deal(save.pool,save.size,posters);window.history.replaceState(null,'','?take=1');show('setup');}

 /* ---------- The ring ---------- */
 const guessing=phase==='guess'&&!!take,field=guessing?take.line:line,truth=guessing?take.picks:null;
 // While guessing, `picks` holds the calls. The bracket itself always follows the friend.
 const told=useMemo(()=>truth?truth.slice(0,picks.length):picks,[truth,picks]);
 const ring=phase==='play'||phase==='guess',match=ring?matchAt(field,told):null,left=match?match.of*2:0;
 const nextUp=match&&match.nth===0?roundName(left):'';
 useEffect(()=>{if(ring)shown.current=performance.now();},[ring,picks.length]);
 // The next few posters load ahead, so a fast tapper never waits for one.
 useEffect(()=>{if(!ring||!posters)return;for(const n of [1,2]){const m=matchAt(field,told,told.length+n);for(const id of m?[m.a,m.b]:[]){const s=posters.get(id);if(s)new Image().src=posterUrl(s);}}},[ring,field,told,posters]);

 function start(l:number[],p:boolean[]=[]){
  setLine(l);setPicks(p);setTimes({});setImage(null);setBad(false);const m=matchAt(l,p)!;
  setSay(`${roundName(m.of*2)}. ${titleOf(m.a)} or ${titleOf(m.b)}?`);playJuice('round');show('play');
 }
 function pick(right:boolean,coin=false){
  if(!match||blow)return;
  const n=picks.length,through=truth?truth[n]:right,hit=right===through,through_=titleOf(through?match.b:match.a),last=n+1===matchesIn(field.length);
  if(!guessing)setTimes(t=>({...t,[n]:performance.now()-shown.current}));
  setBlow({right,through,coin});playSlam(match.round/Math.max(1,roundsIn(field.length)-1));
  if(guessing)setTimeout(()=>playJuice(hit?'correct':'wrong'),120);
  vibrate(hit?'correct':'wrong');
  const next=[...picks,right],seen=truth?truth.slice(0,n+1):next,m=matchAt(field,seen);
  setSay(`${guessing?hit?'Called it. ':'Missed it. ':coin?'The coin picked. ':''}${through_} goes through.${m?` ${m.nth===0?`${roundName(m.of*2)}. `:''}${titleOf(m.a)} or ${titleOf(m.b)}?`:''}`);
  pending.current=window.setTimeout(()=>{
   setBlow(null);setPicks(next);
   if(!last){if(!guessing)setSave(s=>({...s,open:{line,picks:next}}));if(m?.nth===0)playJuice('round');return;}
   if(guessing)verdict(next);else crownIt(next);
  },calmMotion()?guessing?900:200:guessing?1150:560);
 }
 function crownIt(all:boolean[]){
  setSave(s=>({...s,open:null,last:{line,picks:all,name:s.name}}));
  awardProgress({kind:'take',id:`take:me:${takeKey(line)}`,at:Date.now(),picks:all.length,hits:0});
  setSay(`${titleOf(winnerOf(line,all)!)} wins.`);show('crown');juice('win');
 }
 function verdict(calls:boolean[]){
  if(!take||crown===null)return;const s=guessScore(take.line,take.picks,{crown,calls});
  if(!mine)awardProgress({kind:'take',id:`take:them:${takeKey(take.line)}`,at:Date.now(),picks:calls.length,hits:s.hits});
  setSay(`${s.percent} percent. ${bandFor(s.percent)}`);show('verdict');if(s.percent>=55)juice('win');else playJuice('finish');
 }
 const undo=()=>{const p=picks.slice(0,-1);setPicks(p);setSave(s=>({...s,open:p.length?{line,picks:p}:null}));playJuice('tick');const m=matchAt(line,p)!;setSay(`Back to ${titleOf(m.a)} or ${titleOf(m.b)}.`);};
 const pickRef=useRef(pick);useEffect(()=>{pickRef.current=pick;});
 useEffect(()=>{
  if(!ring)return;
  const key=(e:KeyboardEvent)=>{if(e.repeat||e.metaKey||e.ctrlKey||e.altKey||(e.key!=='ArrowLeft'&&e.key!=='ArrowRight'))return;e.preventDefault();pickRef.current(e.key==='ArrowRight');};
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[ring]);

 /* ---------- Sharing ---------- */
 const done=phase==='crown'&&winnerOf(line,picks)!==null,card=useMemo<Take|null>(()=>done?{line,picks,name:save.name}:null,[done,line,picks,save.name]);
 // Drawn ahead of the tap, so phones still allow the share sheet to open.
 useEffect(()=>{
  if(!card||!posters)return;let live=true;
  const id=setTimeout(()=>{renderTakePng(card,posters).then(b=>{if(live)setImage(new File([b],'three-clues-hot-take.png',{type:'image/png'}));}).catch(()=>{});},500);
  return()=>{live=false;clearTimeout(id);};
 },[card,posters]);
 async function share(text:string){
  setFallback('');
  try{if(typeof navigator.share==='function'){await navigator.share({text});setNote('Sent.');return;}}
  catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);setNote('Copied. Paste it in your chat.');}
  catch{setFallback(text);setNote('Copy the text below.');}
 }
 const rename=(v:string)=>{const name=cleanName(v);setSave(s=>({...s,name,last:s.last&&{...s.last,name}}));};
 const shareBits=<><p className="practice-share-note" role="status">{note}</p>{fallback&&<textarea className="practice-share-text" readOnly rows={5} aria-label="Text to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}</>;

 /* ---------- What the bracket says ---------- */
 const winner=done?winnerOf(line,picks)!:null,path=winner===null?[]:pathOf(line,picks,winner),newer=done?newerPicks(line,picks):null;
 const slow=done&&Object.keys(times).length===picks.length?Object.entries(times).map(([n,ms])=>({n:Number(n),ms})).sort((a,b)=>b.ms-a.ms)[0]:null,hard=slow&&slow.ms>=2500?matchAt(line,picks,slow.n):null;
 const versus=done&&take&&!mine&&take.line.join()===line.join()?agreeOn(line,picks,take.picks):null;
 const who=take?.name||'your friend',Who=take?.name||'Your friend';
 const score=phase==='verdict'&&take&&crown!==null?guessScore(take.line,take.picks,{crown,calls:picks}):null,marks=useMemo(()=>take&&(phase==='guess'||phase==='verdict')?callRight(take.picks,picks):undefined,[take,phase,picks]);
 const crownGone=guessing&&crown!==null?outIn(take.line,told,crown):null;

 const side=(right:boolean)=>{
  if(!match)return null;const id=right?match.b:match.a,state=!blow?'':blow.through===right?'in':'out',art=(c:string)=><Art slug={posters?.get(id)} title={titleOf(id)} className={`tk-art ${c}`}/>;
  return <button type="button" className="tk-side" data-right={right} data-state={state} data-tapped={blow?blow.right===right:undefined} aria-label={`${titleOf(id)}, ${wmBank[id].year}`} aria-disabled={!!blow} onClick={()=>pick(right)}>
   <span className="tk-card" key={`${picks.length}.${id}`}>{state==='out'?<>{art('tk-cut')}{art('tk-cut tk-low')}</>:art('')}{guessing&&crown===id&&<em><Crown size={16}/>Your call</em>}</span>
   <b>{titleOf(id)}</b><small>{wmBank[id].year}</small>
  </button>;
 };
 const hit=blow&&blow.right===blow.through;

 return <section className="practice-area tk-area" aria-labelledby="tk-title">
  <div className="tk-room" aria-hidden="true" data-heat={match?Math.max(0,5-Math.log2(left)):0}/>
  <div className="practice-nav"><button type="button" className="text-button" onClick={phase==='setup'?onBack:home}>{phase==='setup'?'Back to game intro':ring?'Leave the bracket':'Back'}</button>
   {phase==='play'&&<button type="button" className="text-button tk-undo" disabled={!picks.length||!!blow} onClick={undo}><Undo2 size={17} aria-hidden="true"/>Take it back</button>}
   {guessing&&<p className="tk-tally"><b>{marks?.filter(Boolean).length??0}</b> of {picks.length} called</p>}
  </div>
  <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{say}</p>

  {phase==='setup'&&<div className="practice-panel tk-setup">
   <div>
    <h1 id="tk-title" tabIndex={-1} ref={heading}>Hot <em>Takes</em></h1>
    <p className="practice-lede">Two posters. Tap the one you’d keep. Do it until one movie is left, then dare a friend to call your picks.</p>
    {bad&&<p className="wm-bad" role="alert">That link is broken or cut short. Ask for it again, or make your own bracket.</p>}
    <fieldset className="practice-field"><legend>Movies</legend><div className="practice-choices">{tkPools.map(p=><button type="button" key={p.value} aria-pressed={save.pool===p.value} onClick={()=>{setSave(s=>({...s,pool:p.value}));deal(p.value,save.size,posters);playJuice('tick');}}>{p.label}</button>)}</div></fieldset>
    <fieldset className="practice-field"><legend>How many?</legend><div className="practice-choices">{tkSizes.map(n=><button type="button" key={n} aria-pressed={save.size===n} onClick={()=>{setSave(s=>({...s,size:n}));deal(save.pool,n,posters);playJuice('tick');}}>{n}</button>)}</div></fieldset>
   </div>
   <div className="tk-go">
    <button type="button" className="practice-primary" disabled={!posters} onClick={()=>start(line)}><Swords size={21} aria-hidden="true"/>Start</button>
    {save.open&&<button type="button" className="practice-share" disabled={!posters} onClick={()=>start(save.open!.line,save.open!.picks)}><Play size={18} aria-hidden="true"/>Carry on, {matchesIn(save.open.line.length)-save.open.picks.length} to go</button>}
    {save.last&&<button type="button" className="practice-share" disabled={!posters} onClick={()=>{setLine(save.last!.line);setPicks(save.last!.picks);setTimes({});setImage(null);show('crown');}}><Crown size={18} aria-hidden="true"/>My last bracket</button>}
    <button type="button" className="tk-toggle" aria-pressed={save.gut} onClick={()=>setSave(s=>({...s,gut:!s.gut}))}><Hourglass size={18} aria-hidden="true"/>Gut call {save.gut?'on':'off'}<small>{tkGutSecs} seconds a match, or a coin picks</small></button>
   </div>
   <div className="tk-lineup"><div><h2>Tonight’s line-up</h2><button type="button" className="practice-share" disabled={!posters} onClick={()=>{deal(save.pool,save.size,posters);playJuice('tick');}}><RefreshCw size={18} aria-hidden="true"/>New line-up</button></div>
    <p>Never seen one? Tap it to swap it.</p>
    <ul data-size={line.length}>{line.map((id,i)=><li key={i}><button type="button" aria-label={`Swap ${titleOf(id)}`} onClick={()=>{const next=swapTake(line,i,save.pool,newSeed(),gone,pictured);setGone(g=>[id,...g].slice(0,40));setLine(next);playJuice('tick');setSay(`${titleOf(id)} is out. ${titleOf(next[i])} is in.`);}}><Art key={id} slug={posters?.get(id)} title={titleOf(id)} className="tk-art"/></button></li>)}</ul></div>
  </div>}

  {phase==='dare'&&take&&<div className="practice-panel tk-dare">
   <h1 id="tk-title" tabIndex={-1} ref={heading}>{mine?'Pass the phone.':take.name?<>How well do you know <em>{take.name}?</em></>:'Know your friend?'}</h1>
   <p className="practice-lede">{mine?'No peeking from the owner of this bracket. ':''}{take.line.length} movies went in and one came out. Call every match the way {mine?'they':who} did. First: who won it all?</p>
   <ul className="tk-faces" data-size={take.line.length} aria-label="Who won it all?">{take.line.map(id=><li key={id}><button type="button" aria-pressed={crown===id} aria-label={`${titleOf(id)}, ${wmBank[id].year}`} onClick={()=>{setCrown(id);playJuice('clue');}}><Art slug={posters?.get(id)} title={titleOf(id)} className="tk-art"/>{crown===id&&<Crown size={30} aria-hidden="true"/>}</button></li>)}</ul>
   <div className="tk-lock"><button type="button" className="practice-primary" disabled={crown===null} onClick={()=>{const m=matchAt(take.line,[])!;setPicks([]);setSay(`${roundName(take.line.length)}. ${titleOf(m.a)} or ${titleOf(m.b)}?`);playJuice('round');show('guess');}}>{crown===null?'Pick their winner':<><Check size={20} aria-hidden="true"/><span>Lock in {titleOf(crown)}</span></>}</button></div>
  </div>}

  {ring&&match&&<>
   <div className="tk-head"><h1 id="tk-title" tabIndex={-1} ref={heading}>{roundName(left)}</h1><p>{match.of>1?`Match ${match.nth+1} of ${match.of}`:guessing?'Which one did they crown?':'Winner takes the crown'}</p>
    {phase==='play'&&save.gut&&!blow&&<GutClock key={picks.length} onOut={()=>pickRef.current(Math.random()<.5,true)}/>}</div>
   <div className="tk-ring" data-final={match.of===1} data-live={!blow}>
    {side(false)}
    <span className="tk-vs" data-hit={guessing&&blow?hit:undefined} aria-hidden="true">{blow?guessing?hit?<Check/>:<X/>:blow.coin?'COIN':null:'VS'}</span>
    {side(true)}
    {nextUp&&!blow&&<span className="tk-banner" key={left} aria-hidden="true"><b>{nextUp}</b></span>}
   </div>
   {guessing&&<p className="tk-hint">{blow?hit?'Called it.':`Nope. ${take.name||'They'} kept ${titleOf(blow.through?match.b:match.a)}.`:crownGone!==null?`${titleOf(crown!)} is out, so your winner call is gone.`:`Which one did ${mine?'they':who} keep?`}</p>}
   <Bracket line={field} picks={told} posters={posters??new Map()} marks={marks} label="Results so far"/>
  </>}

  {phase==='crown'&&winner!==null&&<>
   <div className="practice-panel tk-crown">
    <div className="tk-throne"><span className="tk-rays" aria-hidden="true"/><Art slug={posters?.get(winner)} title={titleOf(winner)} className="tk-art"/><Crown className="tk-hat" aria-hidden="true"/></div>
    <div className="tk-told">
     <h1 id="tk-title" tabIndex={-1} ref={heading}><em>{titleOf(winner)}</em> wins.</h1>
     <p className="practice-lede">It knocked out {listOf(path.map(titleOf))}.</p>
     <ul className="tk-facts">
      {versus&&<li><b>{versus.same} of {versus.of}</b><span>first-round picks the same as {who}{versus.crown?', and the same winner':''}</span></li>}
      {hard&&slow&&<li><b>{(slow.ms/1000).toFixed(slow.ms<9950?1:0)}s</b><span>on your hardest call, {titleOf(hard.a)} or {titleOf(hard.b)}</span></li>}
      {newer&&newer.of>0&&<li><b>{newer.newer} of {newer.of}</b><span>times you kept the newer movie</span></li>}
     </ul>
     <label className="tk-name">Your name on the link<input type="text" maxLength={tkNameMax} autoComplete="nickname" placeholder="Optional" defaultValue={save.name} onChange={e=>rename(e.target.value)}/></label>
     <div className="tk-go">
      <button type="button" className="practice-primary" onClick={()=>void share(tkDareText({line,picks,name:save.name}))}><Send size={19} aria-hidden="true"/>Dare a friend</button>
      <button type="button" className="practice-share" onClick={()=>{setTake({line,picks,name:save.name});setMine(true);setCrown(null);setPicks([]);show('dare');}}><Smartphone size={19} aria-hidden="true"/>Pass the phone</button>
      <button type="button" className="practice-share" disabled={!image} onClick={()=>{if(image)void shareOrDownload(image,'My hot take 👑').then(r=>setNote(r==='downloaded'?'Image saved to your downloads.':r==='shared'?'Shared.':''));}}><ImageDown size={19} aria-hidden="true"/>Share as image</button>
      <button type="button" className="practice-share" onClick={home}><RefreshCw size={19} aria-hidden="true"/>New bracket</button>
      {shareBits}</div>
    </div>
   </div>
   <div className="tk-whole"><h2>The whole bracket</h2><Bracket line={line} picks={picks} posters={posters??new Map()} label="Every match"/></div>
  </>}

  {phase==='verdict'&&take&&score&&crown!==null&&<>
   <div className="practice-panel tk-verdict">
    <div><h1 id="tk-title" tabIndex={-1} ref={heading}>{bandFor(score.percent)}</h1>
     <p className="practice-lede">You called {score.hits} of {matchesIn(take.line.length)}. {score.crown?`You also named the winner up front, worth ${crownPoints} points.`:`${mine?'They':Who} crowned ${titleOf(winnerOf(take.line,take.picks)!)}, not ${titleOf(crown)}.`}</p></div>
    <b className="tk-percent"><CountUp value={score.percent}/>%</b>
    <div className="tk-go">
     <button type="button" className="practice-primary" onClick={()=>{if(mine)setTake(null);setMine(false);start(take.line);}}><Swords size={20} aria-hidden="true"/>My turn, same movies</button>
     <button type="button" className="practice-share" onClick={()=>void share(tkVerdictText(take.line,take.picks,{crown,calls:picks},mine?'':take.name))}><Send size={19} aria-hidden="true"/>Share the score</button>
     <button type="button" className="practice-share" onClick={home}><RefreshCw size={19} aria-hidden="true"/>New line-up</button>
     {shareBits}</div>
   </div>
   <div className="tk-whole"><h2>{take.name?`${take.name}’s bracket`:'Their bracket'}</h2><p>A tick is a match you called. A cross is one you missed.</p><Bracket line={take.line} picks={take.picks} posters={posters??new Map()} marks={marks} label="Every match"/></div>
  </>}
 </section>;
}
