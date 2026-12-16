'use client';
import {useCallback,useEffect,useRef,useState,type CSSProperties,type MouseEvent,type PointerEvent} from 'react';
import {createPortal} from 'react-dom';
import {ArrowRight,Eye,Pause,Play,Plus,RefreshCw,RotateCcw,Share2,Trophy,X} from 'lucide-react';
import {Art} from '@/components/cap-game';
import {Mascot} from '@/components/end-credits';
import {Disguise,FakerArt} from '@/components/faker-art';
import {usePrimeJuice} from '@/components/juice';
import {ShareCardButton} from '@/components/share-card-button';
import {movies} from '@/lib/game';
import {juice,vibrate} from '@/lib/juice';
import {playFuse,playJuice} from '@/lib/juice-sound';
import {canSteal,cleanName,dealNs,judgeNs,nsAwards,nsAwayPoints,nsCardData,nsCaughtPoints,nsDefaults,nsFaces,nsHeadline,nsHint,nsIndices,nsLapChoices,nsMaxPlayers,nsMinPlayers,nsOver,nsPools,nsRoundChoices,nsSaveKey,nsShareText,nsStandings,nsStealMs,nsStolePoints,nsStorageKey,nsTalkMs,nsWins,nsWinnerText,parseNsPrefs,parseNsSave,saveNs,settleNs,startNs,swapNs,type NsCall,type NsGame,type NsPrefs,type NsResult,type NsRound} from '@/lib/never-seen';
import {buildPosterIndex,posterMap,posterSourcesUrl,posterUrl,type PosterSources} from '@/lib/poster-peek';
import {awardProgress} from '@/lib/progression-store';
import {newSeed} from '@/lib/rewind';

const readPrefs=():NsPrefs=>{try{return parseNsPrefs(localStorage.getItem(nsStorageKey));}catch{return nsDefaults;}};
const readTable=()=>{try{return parseNsSave(localStorage.getItem(nsSaveKey));}catch{return null;}};
const writeTable=(g:NsGame|null)=>{try{if(g)localStorage.setItem(nsSaveKey,saveNs(g));else localStorage.removeItem(nsSaveKey);}catch{}};
const vars=(v:Record<string,string|number>)=>v as CSSProperties;
const faceOf=(i:number)=>nsFaces[i%nsFaces.length];
const buzz=(p:number|number[])=>{try{navigator.vibrate?.(p);}catch{}};
/** A press shorter than this counts as a tap, which leaves the card open until the next tap. */
const tapMs=260;

type Phase='setup'|'pass'|'card'|'talk'|'point'|'accuse'|'reveal'|'steal'|'verdict'|'end';

/** Face down until you hold it. Both kinds of card have the same shape and the same light, so the glow on your face says nothing. */
function SecretCard({round,player,hint,posters,open,setOpen}:{round:NsRound;player:number;hint:boolean;posters:Map<number,string>|null;open:boolean;setOpen:(open:boolean)=>void}){
 const m=movies[round.movie],faking=round.fakers.includes(player),thing=m.region==='tv'?'show':'movie',at=useRef(0),latched=useRef(false);
 const down=(e:PointerEvent<HTMLButtonElement>)=>{if(e.button!==0)return;at.current=performance.now();if(open){latched.current=false;return;}latched.current=true;try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}setOpen(true);buzz(8);};
 const up=()=>{if(!at.current)return;const held=performance.now()-at.current;at.current=0;if(held>tapMs||!latched.current)setOpen(false);};
 const key=(e:MouseEvent)=>{if(e.detail===0)setOpen(!open);}; // a key press or a screen reader, where there is nothing to hold
 return <button type="button" className="ns-card" data-open={open} aria-pressed={open} aria-label={open?`${faking?`You have never seen it.${hint?` ${nsHint(m)}.`:''} Act natural.`:`${m.title}, ${m.year}. You have seen it.`} Press to hide.`:'Your secret card. Press to look.'} onPointerDown={down} onPointerUp={up} onPointerCancel={()=>{at.current=0;setOpen(false);}} onContextMenu={e=>e.preventDefault()} onClick={key}>
  <span className="ns-flip" aria-hidden="true">
   <span className="ns-back"><FakerArt/><b>Hold to look</b><small>Let go to hide it</small></span>
   <span className="ns-front">{open&&<>
    <Art slug={posters?.get(faking?round.decoys[0]:round.movie)} title={faking?'':m.title} className={faking?'ns-art ns-fog':'ns-art'}/>
    <span className="ns-secret" data-long={!faking&&m.title.length>22}><small>{faking?hint?nsHint(m):'No hint. Good luck.':`You’ve seen this ${thing}`}</small><b>{faking?'You’ve never seen it':m.title}</b><em>{faking?'Act natural.':m.year}</em></span>
   </>}</span>
  </span>
 </button>;
}

export function NeverSeen({onBack}:{onBack:()=>void}){
 const [posters,setPosters]=useState<Map<number,string>|null>(null),[prefs,setPrefs]=useState<NsPrefs>(readPrefs),[table,setTable]=useState<NsGame|null>(readTable);
 const [phase,setPhase]=useState<Phase>('setup'),[game,setGame]=useState<NsGame|null>(null),[round,setRound]=useState<NsRound|null>(null);
 const [seat,setSeat]=useState(0),[open,setOpen]=useState(false),[looked,setLooked]=useState(false),[turn,setTurn]=useState(0),[extra,setExtra]=useState(false),[late,setLate]=useState(false),[count,setCount]=useState(3);
 const [accused,setAccused]=useState(0),[stamped,setStamped]=useState(false),[result,setResult]=useState<NsResult|null>(null),[pick,setPick]=useState<number|null>(null),[paused,setPaused]=useState(false);
 const [say,setSay]=useState(''),[note,setNote]=useState(''),[fallback,setFallback]=useState('');
 const heading=useRef<HTMLHeadingElement>(null),arena=useRef<HTMLDivElement>(null),go=useRef<HTMLButtonElement>(null),resume=useRef<HTMLButtonElement>(null),bar=useRef<HTMLElement>(null),shownAt=useRef(0);
 usePrimeJuice();

 useEffect(()=>{
  let live=true;
  fetch(posterSourcesUrl).then(r=>{if(!r.ok)throw new Error('poster list');return r.json();}).then(d=>{if(live)setPosters(posterMap(buildPosterIndex(d as PosterSources),movies,movies.keys()));}).catch(()=>{if(live)setPosters(new Map());});
  return()=>{live=false;};
 },[]);
 useEffect(()=>{try{localStorage.setItem(nsStorageKey,JSON.stringify(prefs));}catch{}},[prefs]);
 const staged=phase!=='setup'&&phase!=='end',screen=staged?'arena':phase;
 useEffect(()=>{if(screen!=='arena'){window.scrollTo({top:0});heading.current?.focus({preventScroll:true});}},[screen]);
 // The arena covers the page, so everything behind it is switched off. The screen stays on while the table talks.
 useEffect(()=>{
  if(!staged)return;
  const el=arena.current,others=[...document.body.children].filter((c):c is HTMLElement=>c instanceof HTMLElement&&c!==el&&!c.inert),scroll=document.documentElement.style.overflow;
  others.forEach(c=>{c.inert=true;});document.documentElement.style.overflow='hidden';
  let lock:{release:()=>Promise<void>}|null=null,gone=false;
  const hold=()=>{if(document.hidden){setOpen(false);return;}const w=(navigator as Navigator&{wakeLock?:{request:(t:'screen')=>Promise<{release:()=>Promise<void>}>}}).wakeLock;void w?.request('screen').then(l=>{if(gone)void l.release();else lock=l;}).catch(()=>{});};
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!e.repeat){e.preventDefault();setOpen(false);setPaused(p=>!p);}};
  hold();document.addEventListener('visibilitychange',hold);window.addEventListener('keydown',key);
  return()=>{gone=true;others.forEach(c=>{c.inert=false;});document.documentElement.style.overflow=scroll;document.removeEventListener('visibilitychange',hold);window.removeEventListener('keydown',key);void lock?.release().catch(()=>{});};
 },[staged]);
 useEffect(()=>{if(!staged)return;shownAt.current=performance.now();if(paused)resume.current?.focus();else (go.current??arena.current)?.focus({preventScroll:true});},[staged,paused,phase,seat,stamped]);
 /** The same thumb that pressed the last button must not press the next one by accident. */
 const ready=()=>performance.now()-shownAt.current>380;

 /* ---------- A round ---------- */
 const deal=useCallback((g:NsGame)=>{
  const next=dealNs(g,nsIndices(g.pool,i=>!posters?.size||posters.has(i)));
  for(const i of [next.movie,...next.decoys,...next.lineup]){const s=posters?.get(i);if(s)new Image().src=posterUrl(s);}
  setGame(g);setRound(next);setSeat(0);setOpen(false);setLooked(false);setTurn(0);setExtra(false);setLate(false);setStamped(false);setResult(null);setPick(null);setPhase('pass');
  setSay(`Round ${g.round+1} of ${g.rounds}. Pass the phone to ${g.names[0]}.`);
 },[posters]);
 function begin(){writeTable(null);setTable(null);setPaused(false);setNote('');setFallback('');playJuice('round');deal(startNs({seed:newSeed(),names:prefs.names,pool:prefs.pool,rounds:prefs.rounds,laps:prefs.laps,twists:prefs.twists}));}
 function carryOn(){if(!table)return;setPaused(false);setNote('');setFallback('');playJuice('round');deal(table);}
 function quit(){setPaused(false);setGame(null);setRound(null);setTable(readTable());setPhase('setup');}
 function look(next:boolean){setOpen(next);if(next)setLooked(true);}
 function passOn(){
  if(!game||!ready())return;setOpen(false);playFuse('pass');
  if(seat+1<game.names.length){setSeat(seat+1);setLooked(false);setPhase('pass');setSay(`Pass the phone to ${game.names[seat+1]}.`);return;}
  setPhase('talk');if(round)setSay(`Phone in the middle. ${round.prompts[0]} ${game.names[round.order[0]]} starts.`);
 }
 function swap(){if(!game||!round)return;playJuice('clue');const g=swapNs(game,round);deal(g);setSay(`New movie, new cards. Start again with ${g.names[0]}.`);}

 const n=game?.names.length??1,lap=Math.floor(turn/n),laps=game?.laps??1,speaker=round&&game?round.order[turn%n]:0,lastTurn=turn+1>=(extra?laps+1:laps)*n;
 function spoke(){
  if(!game||!round||!ready())return;shownAt.current=performance.now();setLate(false);
  if(lastTurn){vote();return;}
  const next=turn+1,fresh=next%n===0;setTurn(next);playJuice(fresh?'round':'tick');setSay(`${fresh?`${round.prompts[Math.floor(next/n)]} `:''}${game.names[round.order[next%n]]}’s turn.`);
 }
 function vote(){setCount(3);setPhase('point');setSay('Get ready to point.');}
 useEffect(()=>{
  if(phase!=='point'||paused)return;
  playJuice(count>0?'tick':'streak');buzz(count>0?20:[60,40,160]);
  const t=setTimeout(()=>{if(count>0)setCount(count-1);else{setPhase('accuse');setSay('Who got the most fingers?');}},count>0?850:2100);
  return()=>clearTimeout(t);
 },[phase,count,paused]);

 const settle=useCallback((call:NsCall,named=false)=>{
  if(!game||!round)return;
  const x=judgeNs(game,round,call,named),g=settleNs(game,round,x),text=nsHeadline(game,x);
  setResult(x);setGame(g);setPhase('verdict');writeTable(nsOver(g)?null:g);
  setSay(`${text.title}. ${text.line} It was ${movies[round.movie].title}.`);
  if(x.outcome==='caught'||x.outcome==='legit')juice('correct');else if(x.outcome==='away'||x.outcome==='stole'){juice('correct',{sound:false});playJuice('win');}else playJuice('finish');
 },[game,round]);
 function call(who:NsCall){
  if(!ready()||!round||!game)return;
  if(who===null&&!extra){setExtra(true);setTurn(laps*n);setPhase('talk');playJuice('round');setSay(`It’s a tie. One more question. ${round.prompts[laps]} ${game.names[round.order[0]]} starts.`);return;}
  if(typeof who!=='number'){settle(who);return;}
  setAccused(who);setStamped(false);setPhase('reveal');setSay(`${game.names[who]}. Have you seen it?`);
 }
 const guilty=!!round&&round.fakers.includes(accused);
 useEffect(()=>{
  if(phase!=='reveal'||stamped||paused)return;
  let i=0;const roll=setInterval(()=>{playFuse(i++%2?'tock':'tick',Math.min(2,Math.floor(i/5)));},130);
  const t=setTimeout(()=>{setStamped(true);playFuse('boom');buzz([160]);setSay(`${game?.names[accused]} ${guilty?'has never seen it':'has seen it'}.`);},2300);
  return()=>{clearInterval(roll);clearTimeout(t);};
 },[phase,stamped,paused,guilty,accused,game?.names]);
 function afterStamp(){if(!round||!ready())return;if(canSteal(round,accused)){setPhase('steal');setSay(`Last chance. Name it. ${round.lineup.map(i=>movies[i].title).join('. ')}.`);}else settle(accused);}
 function steal(id:number){
  if(!round||pick!==null||!ready())return;setPick(id);const right=id===round.movie;
  if(right){playJuice('best');vibrate('win');}else{playJuice('wrong');vibrate('wrong');}
  setSay(right?'That’s it.':`No. It was ${movies[round.movie].title}.`);
 }
 useEffect(()=>{if(pick===null||phase!=='steal'||paused||!round)return;const t=setTimeout(()=>settle(accused,pick===round.movie),1500);return()=>clearTimeout(t);},[pick,phase,paused,round,accused,settle]);

 // One clock for a player's turn and for the last chance. Pausing holds it.
 const clock=phase==='steal'&&pick===null?nsStealMs:phase==='talk'&&prefs.clock?nsTalkMs:0,spent=useRef(0);
 useEffect(()=>{spent.current=0;},[phase,turn]);
 useEffect(()=>{
  if(!clock||paused)return;
  let last=performance.now(),said=0;
  const id=setInterval(()=>{
   const now=performance.now();if(!document.hidden)spent.current+=now-last;last=now;const left=clock-spent.current,s=Math.ceil(left/1000);
   if(bar.current)bar.current.style.transform=`scaleX(${Math.max(0,left/clock)})`;
   if(left>0&&s<=5&&s!==said){said=s;playFuse('tick',2);}
   if(left<=0){clearInterval(id);if(phase==='steal')setPick(-1);else setLate(true);playJuice('wrong');buzz([90,50,90]);}
  },80);
  return()=>clearInterval(id);
 },[clock,paused,turn,phase]);

 function onward(){
  if(!game||!ready())return;
  if(!nsOver(game)){playJuice('round');deal(game);return;}
  setPhase('end');juice('win');
  awardProgress({kind:'seen',id:`seen:${game.seed}`,at:Date.now(),rounds:game.log.length,solves:game.log.filter(x=>x.outcome==='caught').length});
 }
 async function send(text:string){
  setFallback('');
  try{if(typeof navigator.share==='function'){await navigator.share({text});setNote('Shared.');return;}}
  catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);setNote('Copied. Paste it anywhere.');}
  catch{setFallback(text);setNote('Copy the text below.');}
 }
 const set=<K extends keyof NsPrefs>(k:K,v:NsPrefs[K])=>setPrefs(p=>({...p,[k]:v}));
 const color=!game||!round?'#ffd23f':phase==='pass'||phase==='card'?faceOf(seat).color:phase==='talk'?faceOf(speaker).color:phase==='reveal'||phase==='steal'?faceOf(accused).color:phase==='verdict'&&result?.faker!=null?faceOf(result.faker).color:'#ffd23f';
 const face=(i:number)=><span className="ns-face" style={vars({'--c':faceOf(i).color})}><Mascot id={faceOf(i).role}/></span>;
 const headline=game&&result?nsHeadline(game,result):null,film=round?movies[round.movie]:null,order=game&&phase==='end'?nsStandings(game):[],away=game?game.log.filter(x=>x.outcome==='away').length:0;

 return <section className="practice-area fz-area ns-area" aria-labelledby="ns-title">
  <div className="practice-nav"><button type="button" className="text-button" onClick={onBack}>Back to game intro</button>{phase==='end'&&<span className="practice-badge">NEVER SEEN IT</span>}</div>

  {phase==='setup'&&<div className="practice-panel fz-setup">
   <div className="fz-intro">
    <div>
     <h1 id="ns-title" tabIndex={-1} ref={heading}>Never <em>Seen It</em></h1>
     <p className="practice-lede">Everyone gets the same secret movie, except one of you. The faker has no idea what it is and has to talk like a fan. Ask around, then point.</p>
    </div>
    <span className="fz-hero ns-hero"><FakerArt/></span>
   </div>
   <ul className="fz-rules">
    <li data-tone="fun"><b>{nsAwayPoints}</b><span>The faker walks away and nobody noticed.</span></li>
    <li><b>{nsCaughtPoints}</b><span>You caught the faker. Everyone else scores.</span></li>
    <li data-tone="bad"><b>{nsStolePoints}</b><span>Caught, but the faker can still name the movie and steal it.</span></li>
   </ul>
   {table&&<div className="ns-resume"><p><b>Round {table.round+1} of {table.rounds} is waiting</b><span>{table.names.join(', ')}</span></p><button type="button" className="practice-primary" disabled={!posters} onClick={carryOn}><Play size={18} aria-hidden="true"/>Carry on</button></div>}
   <fieldset className="practice-field"><legend>Players, in the order you’re sitting</legend><ul className="fz-names">
    {prefs.names.map((name,i)=><li key={i} style={vars({'--me':faceOf(i).color})}><span><Mascot id={faceOf(i).role}/></span><input type="text" aria-label={`Player ${i+1} name`} maxLength={12} placeholder={`Player ${i+1}`} autoComplete="off" value={name} onChange={e=>set('names',prefs.names.map((x,k)=>k===i?cleanName(e.target.value):x))}/>
     {prefs.names.length>nsMinPlayers&&<button type="button" aria-label={`Remove ${name.trim()||`player ${i+1}`}`} onClick={()=>set('names',prefs.names.filter((_,k)=>k!==i))}><X size={20} aria-hidden="true"/></button>}</li>)}
    {prefs.names.length<nsMaxPlayers&&<li className="fz-add"><button type="button" onClick={()=>set('names',[...prefs.names,''])}><Plus size={20} aria-hidden="true"/>Add player</button></li>}
   </ul></fieldset>
   <div className="fz-trio">
    <fieldset className="practice-field"><legend>Movies</legend><div className="practice-choices">{nsPools.map(o=><button type="button" key={o.value} aria-pressed={o.value===prefs.pool} onClick={()=>set('pool',o.value)}>{o.label}</button>)}</div></fieldset>
    <fieldset className="practice-field"><legend>Rounds</legend><div className="practice-choices">{nsRoundChoices.map(v=><button type="button" key={v} aria-pressed={v===prefs.rounds} onClick={()=>set('rounds',v)}>{v}</button>)}</div></fieldset>
    <fieldset className="practice-field"><legend>Questions a round</legend><div className="practice-choices">{nsLapChoices.map(v=><button type="button" key={v} aria-pressed={v===prefs.laps} onClick={()=>set('laps',v)}>{v}</button>)}</div></fieldset>
    <fieldset className="practice-field"><legend>House rules</legend><div className="practice-choices">
     <button type="button" aria-pressed={prefs.hint} onClick={()=>set('hint',!prefs.hint)}>Faker gets a hint</button>
     <button type="button" aria-pressed={prefs.twists} onClick={()=>set('twists',!prefs.twists)}>Plot twists</button>
     <button type="button" aria-pressed={prefs.clock} onClick={()=>set('clock',!prefs.clock)}>20 second clock</button></div></fieldset>
   </div>
   {prefs.twists&&<p className="ns-fine">Plot twists: after round one, now and then everybody has seen it. Or nobody has.</p>}
   <button type="button" className="practice-primary fz-start" disabled={!posters} onClick={begin}><Eye size={20} aria-hidden="true"/>{posters?'Deal the cards':'Loading posters…'}</button>
  </div>}

  {staged&&game&&round&&film&&createPortal(<div ref={arena} className="fz-arena ns-arena" role="dialog" aria-modal="true" aria-label="Never Seen It game" tabIndex={-1} data-phase={phase} data-paused={paused} style={vars({'--me':color})}>
   <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{say}</p>
   <div className="fz-stage" inert={paused}>
    <header className="ns-hud"><p>Round {Math.min(game.rounds,result?game.round:game.round+1)} <span>of {game.rounds}</span></p>
     {phase==='talk'&&<p className="ns-lap">{extra?'Tie-break':laps>1?`Question ${lap+1} of ${laps}`:'One question'}</p>}
     <button type="button" className="fz-pause" aria-label="Pause" onClick={()=>{setOpen(false);setPaused(true);}}><Pause size={20} aria-hidden="true"/></button></header>

    {phase==='pass'&&<div className="fz-hand ns-hand" key={`p${seat}`}>
     <div className="fz-toss" aria-hidden="true"><Mascot id={faceOf(seat).role}/></div>
     <p>Pass it to</p><h2 data-long={game.names[seat].length>8}>{game.names[seat]}</h2>
     <p className="ns-away">Everyone else, look away.</p>
     <button type="button" ref={go} onClick={()=>{if(ready())setPhase('card');}}>I’m {game.names[seat]}</button>
    </div>}

    {phase==='card'&&<div className="ns-deal" key={`c${seat}`}>
     <SecretCard round={round} player={seat} hint={prefs.hint} posters={posters} open={open} setOpen={look}/>
     <div className="ns-deal-side">
      <h2>{game.names[seat]}, this is <em>your card</em></h2>
      <p>Keep it to yourself. One player at this table gets a very different one.</p>
      <button type="button" className="ns-big" disabled={!looked} onClick={passOn}>{looked?seat+1<n?<>Hide it and pass on<ArrowRight size={22} aria-hidden="true"/></>:<>Done. Phone in the middle</>:'Look at your card first'}</button>
      <button type="button" className="ns-swap" data-on={looked} disabled={!looked} onClick={swap}><RefreshCw size={17} aria-hidden="true"/>Not a fair pick? Swap it for everyone</button>
     </div>
    </div>}

    {phase==='talk'&&<div className="ns-talk">
     <h2 key={lap} className="ns-ask">{round.prompts[lap]}</h2>
     <div className="ns-ring" style={vars({'--n':n})}>
      <i className="ns-beam" style={vars({'--turn':`${turn*360/n}deg`})}/>
      <ol>{round.order.map((p,k)=>{const a=(k/n)*2*Math.PI-Math.PI/2;return <li key={p} data-on={k===turn%n} data-done={k<turn%n} aria-current={k===turn%n} style={vars({'--x':Math.cos(a).toFixed(4),'--y':Math.sin(a).toFixed(4)})}>{face(p)}<b>{game.names[p]}</b></li>;})}</ol>
      <div className="ns-now" data-late={late}><strong key={turn} data-long={game.names[speaker].length>7}>{game.names[speaker]}</strong><span>{late?'Time’s up. Say something!':'has the floor'}</span>{prefs.clock&&<s aria-hidden="true"><i ref={bar} key={turn}/></s>}</div>
     </div>
     <div className="ns-foot"><button type="button" ref={go} className="ns-big" onClick={spoke}>{lastTurn?'Time to point':<>Next: {game.names[round.order[(turn+1)%n]]}<ArrowRight size={22} aria-hidden="true"/></>}</button>
      {!lastTurn&&<button type="button" className="ns-swap" data-on="true" onClick={()=>{if(ready())vote();}}>We know already. Point now</button>}</div>
    </div>}

    {phase==='point'&&<div className="ns-count" data-n={count} key={count}><p>{count>0?'Fingers ready. Point at the faker on':'Hold it there.'}</p><h2>{count>0?count:'Point!'}</h2></div>}

    {phase==='accuse'&&<div className="ns-accuse">
     <h2>Who got the most fingers?</h2>
     <ul data-n={n}>{game.names.map((name,i)=><li key={i} style={vars({'--c':faceOf(i).color})}><button type="button" onClick={()=>call(i)}><Mascot id={faceOf(i).role}/><b>{name}</b></button></li>)}</ul>
     <div className="ns-others"><button type="button" onClick={()=>call(null)}>{extra?'Still a tie':'It’s a tie'}</button>{game.twists&&game.round>0&&<button type="button" onClick={()=>call('nobody')}>We think nobody’s faking</button>}</div>
    </div>}

    {phase==='reveal'&&<div className="ns-reveal" data-stamped={stamped} data-guilty={guilty}>
     <div className="ns-suspect" aria-hidden="true"><i/><Mascot id={faceOf(accused).role}/>{stamped&&guilty&&<Disguise/>}</div>
     <p>{game.names[accused]}…</p>
     {stamped?<h2 className="ns-stamp">{guilty?<>Never<br/>seen it</>:<>Has<br/>seen it</>}</h2>:<h2 className="ns-wait">Have you seen it?</h2>}
     {stamped?<button type="button" ref={go} className="ns-big" onClick={afterStamp}>{canSteal(round,accused)?'One last chance':'So who was it?'}</button>:<span className="ns-big ns-ghost" aria-hidden="true"/>}
    </div>}

    {phase==='steal'&&<div className="ns-steal">
     <div className="ns-steal-top">{face(accused)}<div><h2>{game.names[accused]}, name it</h2><p>One tap. Get it right and you steal {nsStolePoints}.</p></div></div>
     <s className="ns-bar" aria-hidden="true"><i ref={bar}/></s>
     <ol>{round.lineup.map(i=><li key={i}><button type="button" disabled={pick!==null} data-state={pick===null?'':i===round.movie?'right':i===pick?'wrong':'rest'} onClick={()=>steal(i)}><Art slug={posters?.get(i)} title={movies[i].title} className="ns-art"/><b>{movies[i].title}</b></button></li>)}</ol>
    </div>}

    {phase==='verdict'&&result&&headline&&<div className="ns-verdict" data-outcome={result.outcome}>
     <div className="ns-what"><Art slug={posters?.get(round.movie)} title={film.title} className="ns-art"/>{result.faker!==null&&<span className="ns-culprit" aria-hidden="true"><Mascot id={faceOf(result.faker).role}/><Disguise/></span>}</div>
     <div className="ns-story">
      <h2 data-long={headline.title.length>14}>{headline.title}</h2>
      <p>{headline.line}</p>
      <p className="ns-film">It was <b>{film.title}</b> ({film.year})</p>
      <ol className="ns-scores" data-many={n>5}>{nsStandings(game).map(i=><li key={i}>{face(i)}<b>{game.names[i]}</b>{result.gains[i]>0&&<em>+{result.gains[i]}</em>}<strong>{game.scores[i]}</strong></li>)}</ol>
      <button type="button" ref={go} className="ns-big" onClick={onward}>{nsOver(game)?<><Trophy size={22} aria-hidden="true"/>See who won</>:<>Round {game.round+1}<ArrowRight size={22} aria-hidden="true"/></>}</button>
     </div>
    </div>}
   </div>
   {paused&&<div className="fo-paused"><div><h2>Paused</h2><p>{game.log.length?'Finished rounds are saved on this phone.':'Nothing is lost while you’re here.'}</p><button ref={resume} type="button" className="practice-primary" onClick={()=>setPaused(false)}><Play size={18} aria-hidden="true"/>Resume</button><button type="button" className="fo-quit" onClick={quit}>Leave the table</button></div></div>}
  </div>,document.body)}

  {phase==='end'&&game&&order.length>0&&<div className="practice-panel practice-end-panel fz-end" style={vars({'--me':faceOf(order[0]).color})}>
   <div className="fz-champ ns-win" data-long={nsWinnerText(game).length>7}>
    <span className="ns-champ" aria-hidden="true"><Mascot id={faceOf(order[0]).role}/><Disguise/></span>
    <div><h1 id="ns-title" tabIndex={-1} ref={heading}>{nsWinnerText(game)} <em>{nsWins(game)}.</em></h1>
    <p className="practice-lede">{game.log.length} rounds, {away||'no'} clean {away===1?'getaway':'getaways'}. Nobody here can be trusted.</p></div>
   </div>
   {nsAwards(game).length>0&&<ul className="fz-awards">{nsAwards(game).map(a=><li key={a.title} style={vars({'--c':faceOf(a.player).color})}><Mascot id={faceOf(a.player).role}/><div><small>{a.title}</small><b>{game.names[a.player]}</b><span>{a.line}</span></div></li>)}</ul>}
   <ol className="ns-scores ns-final">{order.map(i=><li key={i}><i>{1+order.filter(k=>game.scores[k]>game.scores[i]).length}</i>{face(i)}<b>{game.names[i]}</b><strong>{game.scores[i]}</strong></li>)}</ol>
   <div className="practice-actions">
    <button type="button" className="practice-primary" onClick={begin}><RotateCcw size={18} aria-hidden="true"/>Deal again</button>
    <button type="button" className="practice-share" onClick={()=>void send(nsShareText(game))}><Share2 size={18} aria-hidden="true"/>Share result</button>
    <button type="button" className="text-button" onClick={quit}>Change setup</button>
   </div>
   <p className="practice-share-note" role="status">{note}</p>
   {fallback&&<textarea className="practice-share-text" readOnly rows={6} aria-label="Result text to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}
   <ShareCardButton data={nsCardData(game)}/>
  </div>}
 </section>;
}
