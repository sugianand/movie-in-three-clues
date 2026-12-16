'use client';
import {useCallback,useEffect,useId,useMemo,useRef,useState,type CSSProperties} from 'react';
import {ArrowDown,ArrowRight,ArrowUp,Calendar,Check,Clapperboard,Flame,Languages,Lock,RotateCcw,Search,Send,Share2,Shuffle,Snowflake,Star,Trophy,X} from 'lucide-react';
import {Art} from '@/components/cap-game';
import {HeatCamera} from '@/components/heat-camera';
import {CountUp,usePrimeJuice} from '@/components/juice';
import {ShareCardButton} from '@/components/share-card-button';
import {juice,vibrate} from '@/lib/juice';
import {playHeat,playJuice} from '@/lib/juice-sound';
import {buildPosterIndex,posterMap,posterSourcesUrl,type PosterSources} from '@/lib/poster-peek';
import {awardProgress} from '@/lib/progression-store';
import {newSeed} from '@/lib/rewind';
import {bandOf,bestOf,canMelt,findTitles,finishWm,genresOf,heatInk,hideTitle,newHunt,parseWmLink,parseWmSave,playWm,replayWm,startWm,titleShape,wmAnswer,wmBank,wmCardData,wmFacts,wmGuesses,wmHideText,wmIce,wmIdeas,wmLevels,wmLink,wmPoints,wmShareText,wmStorageKey,wmYears,writeWmSave,type WmHunt,type WmLevel,type WmMove,type WmReading,type WmSave} from '@/lib/warmer';

const readSave=()=>{try{return parseWmSave(localStorage.getItem(wmStorageKey));}catch{return parseWmSave(null);}};
const titleOf=(id:number)=>wmBank[id].title;
const num=(n:number)=>n.toLocaleString('en-US');
const tint=(deg:number)=>({'--heat':heatInk(deg),'--deg':deg}) as CSSProperties;
type Phase='setup'|'hide'|'play';

/** Why a guess is as warm as it is. Plain facts, in the order that helps most. */
function whyOf(g:WmReading):{icon:typeof Star;text:string;good:boolean}[]{
 const when=g.when===0?'Same year':g.near?`1 or 2 years ${g.when>0?'later':'earlier'}`:`3+ years ${g.when>0?'later':'earlier'}`;
 return [
  {icon:g.when===0?Calendar:g.when>0?ArrowUp:ArrowDown,text:when,good:g.near},
  ...g.people.map(p=>({icon:Star,text:p,good:true})),
  ...(g.genres.length?[{icon:Clapperboard,text:g.genres.join(', '),good:true}]:[{icon:X,text:`Not ${genresOf(wmBank[g.id]).join(' or ')}`,good:false}]),
  ...(g.sameLanguage?[]:[{icon:Languages,text:`Not in ${wmBank[g.id].language}`,good:false}]),
 ];
}

function TitleSearch({label,action,onPick,taken,busyText,auto}:{label:string;action:string;onPick:(id:number)=>void;taken:readonly number[];busyText:string;auto?:boolean}){
 const [text,setText]=useState(''),[nope,setNope]=useState(''),id=useId(),input=useRef<HTMLInputElement>(null);
 const found=findTitles(text,6).filter(i=>!taken.includes(i)).slice(0,5);
 const pick=(i:number)=>{setText('');setNope('');if(window.matchMedia?.('(pointer:coarse)').matches)input.current?.blur();else input.current?.focus({preventScroll:true});onPick(i);};
 function submit(){
  if(!text.trim())return;
  const [best]=findTitles(text,1);
  if(best!==undefined&&taken.includes(best))setNope(`You already tried ${titleOf(best)}.`);
  else if(best===undefined)setNope('We have no credits for that one, so it can’t be measured. No guess spent.');
  else if(found.length===1||titleOf(best).toLowerCase()===text.trim().toLowerCase())pick(best);
  else setNope('Pick the one you mean from the list.');
 }
 return <form className="wm-search" onSubmit={e=>{e.preventDefault();submit();}}>
  <label htmlFor={id}>{label}</label>
  <div><Search size={22} aria-hidden="true"/><input id={id} ref={input} type="text" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="go" autoFocus={auto} placeholder="Type a title" value={text} onChange={e=>{setText(e.target.value);setNope('');}}/><button type="submit" className="practice-primary">{action}</button></div>
  {found.length>0&&<ul aria-label="Matching titles">{found.map(i=><li key={i}><button type="button" onClick={()=>pick(i)}>{titleOf(i)}<small>{wmBank[i].year}</small></button></li>)}</ul>}
  <p role="status">{nope||(text.trim().length>=2&&!found.length?'Nothing by that name with credits on file. It won’t cost you a guess.':busyText)}</p>
 </form>;
}

export function GettingWarmer({onBack}:{onBack:()=>void}){
 const [save,setSave]=useState<WmSave>(readSave),[posters,setPosters]=useState<Map<number,string>>(new Map());
 const [phase,setPhase]=useState<Phase>('setup'),[hunt,setHunt]=useState<WmHunt|null>(null),[moves,setMoves]=useState<WmMove[]>([]),[dare,setDare]=useState<WmHunt|null>(null);
 const [hidden,setHidden]=useState<number|null>(null),[isBest,setIsBest]=useState(false),[demo,setDemo]=useState(8),[say,setSay]=useState(''),[note,setNote]=useState(''),[fallback,setFallback]=useState(''),[bad,setBad]=useState(false);
 const heading=useRef<HTMLHeadingElement>(null),table=useRef<HTMLDivElement>(null);
 usePrimeJuice();

 const state=useMemo(()=>hunt?replayWm(hunt,moves)??startWm():startWm(),[hunt,moves]);
 const target=hunt?wmAnswer(hunt):-1,last=state.guesses.at(-1),before=state.guesses.at(-2),best=bestOf(state),points=wmPoints(state),facts=useMemo(()=>wmFacts(state),[state]);
 const ideas=useMemo(()=>hunt&&!state.end?wmIdeas(hunt,state,posters.size?id=>posters.has(id):undefined):[],[hunt,state,posters]);

 useEffect(()=>{
  let live=true;
  // Without the poster list the camera shows a plain heat blob, and everything else still works.
  fetch(posterSourcesUrl).then(r=>{if(!r.ok)throw new Error('poster list');return r.json();}).then(d=>{if(live)setPosters(posterMap(buildPosterIndex(d as PosterSources),wmBank,wmBank.map((_,i)=>i)));}).catch(()=>{});
  return()=>{live=false;};
 },[]);
 useEffect(()=>{try{localStorage.setItem(wmStorageKey,writeWmSave(save));}catch{}},[save]);
 useEffect(()=>{
  const raw=new URLSearchParams(window.location.search).get('warm');if(!raw||raw==='1')return;
  const link=parseWmLink(raw);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  if(link)setDare(link);else{setBad(true);window.history.replaceState(null,'','?warm=1');}
 },[]);
 // The setup screen's camera warms up and cools down by itself.
 useEffect(()=>{if(phase!=='setup'||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;const steps=[8,22,41,58,74,90,97,97,97,30];let i=0;const t=setInterval(()=>setDemo(steps[i=(i+1)%steps.length]),1100);return()=>clearInterval(t);},[phase]);

 const top=()=>requestAnimationFrame(()=>{window.scrollTo({top:0});heading.current?.focus({preventScroll:true});});
 const start=useCallback((h:WmHunt,from:WmMove[]=[])=>{
  setHunt(h);setMoves(from);setPhase('play');setDare(null);setIsBest(false);setNote('');setFallback('');setBad(false);
  setSay(from.length?'Back on the trail.':'A movie is hidden. Name any title to take its temperature.');playJuice('round');
  window.history.replaceState(null,'',new URL(wmLink(h)).search);top();
 },[]);
 const hide=()=>{setHidden(null);setNote('');setFallback('');setPhase('hide');window.history.replaceState(null,'','?warm=1');top();};
 const leave=()=>{setPhase('setup');setHunt(null);setMoves([]);setDare(null);setNote('');setFallback('');window.history.replaceState(null,'','?warm=1');top();};
 const same=(a:WmHunt,b:WmHunt)=>a.level===b.level&&a.code===b.code;
 const openDare=()=>start(dare!,save.open&&same(save.open.hunt,dare!)?save.open.moves:[]);

 function play(move:WmMove){
  if(!hunt||state.end)return;
  const next=playWm(hunt,state,move);if(next===state)return;
  const list=[...moves,move];setMoves(list);setNote('');
  if('ice' in move){
   playJuice('clue');vibrate('streak');setSay(`${wmIce[move.ice].label}. ${move.ice===2?`One of these is the answer: ${next.lineup.map(titleOf).join(', ')}.`:move.ice===0?next.who:titleShape(titleOf(target))}`);
   setSave(s=>({...s,open:{hunt,moves:list}}));return;
  }
  const g=next.guesses.at(-1)!,was=state.guesses.at(-1);
  table.current?.scrollIntoView({block:'start',behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  if(next.end){
   const done=finishWm(save,hunt,next);setSave(done.save);setIsBest(done.isBest);
   const right=next.end==='found';
   if(right)juice('win');else{playJuice('finish');vibrate('wrong');}
   setSay(right?`Found it: ${titleOf(target)}. ${wmPoints(next)} points.`:`Out of guesses. It was ${titleOf(target)}.`);
   awardProgress({kind:'warm',id:`warm:${hunt.level}.${hunt.code}`,at:Date.now(),found:right,points:wmPoints(next),friend:hunt.level==='me'});
   return;
  }
  playHeat(g.deg,!was?0:Math.sign(g.deg-was.deg) as -1|0|1);if(g.deg>=50)vibrate('correct');
  setSay(`${titleOf(g.id)}: ${g.deg} degrees, ${bandOf(g.deg).label}. ${whyOf(g).map(w=>w.text).join('. ')}. ${wmGuesses-next.guesses.length} guesses left.`);
  setSave(s=>({...s,open:{hunt,moves:list}}));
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
 const end=state.end,left=wmGuesses-state.guesses.length,answer=target>=0?wmBank[target]:null;
 const headline=end==='found'?'Found it!':end==='lost'?'Gone cold.':!last?'Say anything.':!before?`${bandOf(last.deg).label}.`:last.deg>before.deg?last.deg>=66?'Red hot!':'Warmer!':last.deg<before.deg?'Colder.':'Same heat.';
 const trail=[...state.guesses].sort((a,b)=>b.deg-a.deg),span=wmYears[1]-wmYears[0],place=(y:number)=>(y-wmYears[0])/span*100;
 const demoId=useMemo(()=>wmBank.findIndex(t=>t.title==='Jaws'),[]);
 const glow=phase==='play'?end==='found'?100:last?.deg??0:phase==='setup'?demo:20;

 return <section className="practice-area wm-area" aria-labelledby="wm-title" data-hot={phase==='play'&&!!last&&last.deg>=66} style={tint(glow)}>
  <div className="wm-air" aria-hidden="true">{phase==='play'&&Array.from({length:14},(_,i)=><i key={i} style={{'--i':i} as CSSProperties}/>)}</div>
  <div className="practice-nav"><button type="button" className="text-button" onClick={phase==='setup'?onBack:leave}>{phase==='setup'?'Back to game intro':phase==='play'&&!end?'Leave the hunt':'Back'}</button>
   {phase==='play'&&!end&&<p className="wm-left"><b>{left}</b> {left===1?'guess':'guesses'} left<span aria-hidden="true">{Array.from({length:wmGuesses},(_,i)=><i key={i} style={state.guesses[i]&&tint(state.guesses[i].deg)} data-used={!!state.guesses[i]}/>)}</span></p>}
  </div>

  {phase==='setup'&&<div className="practice-panel wm-setup">
   <HeatCamera slug={posters.get(demoId)} title="" best={demo}><b className="wm-spot" style={tint(demo)} aria-hidden="true">{demo}°</b></HeatCamera>
   <div>
    {dare?<>
     <h1 id="wm-title" tabIndex={-1} ref={heading}>{dare.level==='me'?<>A friend hid a <em>movie.</em></>:<>Same movie, <em>your turn.</em></>}</h1>
     <p className="practice-lede">{dare.level==='me'?'They picked one just for you. Ten guesses, and every guess tells you how warm you are.':dare.target?`Your friend found it for ${num(dare.target)} points. Ten guesses, and every guess tells you how warm you are.`:'Your friend never found it. Ten guesses, and every guess tells you how warm you are.'}</p>
     <div className="wm-go"><button type="button" className="practice-primary" onClick={openDare}><Flame size={21} aria-hidden="true"/>{save.open&&same(save.open.hunt,dare)?'Carry on':'Start the hunt'}</button><button type="button" className="text-button" onClick={leave}>Play my own</button></div>
    </>:<>
     <h1 id="wm-title" tabIndex={-1} ref={heading}>Getting <em>Warmer</em></h1>
     <p className="practice-lede">A movie is hiding behind a heat camera. Name any title and it tells you how close you are, and why. Ten guesses.</p>
     {bad&&<p className="wm-bad" role="alert">That link is broken or cut short. Ask for it again, or start your own hunt.</p>}
     <fieldset className="practice-field"><legend>What are we hunting?</legend><div className="practice-choices">{wmLevels.map(l=><button type="button" key={l.value} aria-pressed={save.level===l.value} onClick={()=>setSave(s=>({...s,level:l.value as WmLevel}))}>{l.label}</button>)}</div></fieldset>
     <div className="wm-go">
      {save.open&&<button type="button" className="practice-primary" onClick={()=>start(save.open!.hunt,save.open!.moves)}><Flame size={21} aria-hidden="true"/>Carry on</button>}
      <button type="button" className={save.open?'practice-share':'practice-primary'} onClick={()=>start(newHunt(save.level,save.seen,newSeed))}>{!save.open&&<Flame size={21} aria-hidden="true"/>}{save.open?'New hunt':'Start the hunt'}</button>
      <button type="button" className="practice-share" onClick={hide}><Snowflake size={19} aria-hidden="true"/>Hide one for a friend</button>
     </div>
     {(save.bests[save.level]||save.streak>1)&&<p className="wm-record"><Trophy size={18} aria-hidden="true"/>{save.bests[save.level]?`Best ${num(save.bests[save.level]!)}`:''}{save.bests[save.level]&&save.streak>1?', ':''}{save.streak>1?`${save.streak} found in a row`:''}</p>}
    </>}
   </div>
  </div>}

  {phase==='hide'&&<div className="practice-panel wm-setup">
   <HeatCamera slug={hidden===null?undefined:posters.get(hidden)} title="" best={hidden===null?0:72}/>
   <div>
    <h1 id="wm-title" tabIndex={-1} ref={heading}>{hidden===null?<>Hide a <em>movie</em></>:<>{titleOf(hidden)} <em>is hidden.</em></>}</h1>
    <p className="practice-lede">{hidden===null?'Pick one and send the link. Your friend gets ten guesses to find it.':'The link doesn’t show the title. They only see how warm they are.'}</p>
    <TitleSearch label={hidden===null?'Which movie?':'Changed your mind?'} action="Hide it" taken={[]} busyText="" onPick={id=>{setHidden(id);setNote('');setFallback('');playJuice('clue');}} auto/>
    {hidden!==null&&<div className="wm-go"><button type="button" className="practice-primary" onClick={()=>void share(wmHideText(hideTitle(hidden)))}><Send size={19} aria-hidden="true"/>Send the link</button></div>}
    {shareBits}
   </div>
  </div>}

  {phase==='play'&&hunt&&answer&&<div className="wm-table" ref={table} data-end={end??undefined}>
   <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{say}</p>
   <HeatCamera slug={posters.get(target)} title={answer.title} best={best} reveal={!!end}>
    {!end&&<span className="wm-scale" aria-hidden="true">{state.guesses.map(g=><i key={g.id} style={tint(g.deg)} data-last={g===last}/>)}</span>}
    {!end&&best>0&&<b className="wm-spot" style={tint(best)} aria-hidden="true">{best}°<small>best</small></b>}
   </HeatCamera>

   <div className="wm-main">
    <div className="wm-read" key={end??state.guesses.length} style={tint(end==='found'?100:last?.deg??0)} data-first={!last}>
     <div className="wm-head"><h1 id="wm-title" tabIndex={-1} ref={heading}>{headline}</h1>
      {end?<b className="wm-deg"><CountUp value={points}/><small>points</small></b>:last&&<b className="wm-deg" aria-label={`${last.deg} degrees`}><CountUp value={last.deg} duration={700}/>°</b>}</div>
     {end?<>
       <h2>{answer.title}</h2>
       <p className="wm-about">{answer.year}, {answer.genre.replace(/\s*\/\s*/g,' and ')}, directed by {answer.director}. With {answer.cast.join(', ')}.</p>
       {hunt.target>0&&<p className="wm-versus">{points>hunt.target?`You beat your friend by ${num(points-hunt.target)}.`:points===hunt.target?'Dead level with your friend.':`Your friend got ${num(hunt.target)}.`}</p>}
       {isBest&&<p className="wm-record"><Trophy size={18} aria-hidden="true"/>New best</p>}
       {end==='found'&&save.streak>1&&<p className="wm-record"><Flame size={18} aria-hidden="true"/>{save.streak} found in a row</p>}
      </>
      :last?<><h2>{titleOf(last.id)} <small>{wmBank[last.id].year}</small></h2><p className="wm-lead">The hidden movie is:</p><ul className="wm-why">{whyOf(last).map(w=><li key={w.text} data-good={w.good}><w.icon size={17} aria-hidden="true"/>{w.text}</li>)}</ul></>
      :<p className="wm-about">Name any movie to take its temperature. The same year, genre, stars or director all make it warmer. Only the main cast counts.</p>}
    </div>

    {end?<div className="wm-go">
      <button type="button" className="practice-primary" onClick={()=>start(newHunt(hunt.level==='me'?save.level:hunt.level,save.seen,newSeed))}><RotateCcw size={19} aria-hidden="true"/>Hunt another</button>
      <button type="button" className="practice-share" onClick={()=>void share(wmShareText(hunt,state))}><Share2 size={19} aria-hidden="true"/>Challenge a friend</button>
      <button type="button" className="practice-share" onClick={hide}><Snowflake size={19} aria-hidden="true"/>Hide one</button>
      {shareBits}
     </div>
    :<>
     <TitleSearch key={`${hunt.level}${hunt.code}`} label="Your guess" action="Guess" taken={state.guesses.map(g=>g.id)} busyText="" onPick={id=>play({guess:id})}/>
     {ideas.length>0&&<div className="wm-ideas"><h2><Shuffle size={17} aria-hidden="true"/>Try one of these</h2><p>Never the answer, but one is always at least lukewarm.</p><ul>{ideas.map(id=><li key={id}><button type="button" aria-label={`Try ${titleOf(id)}`} onClick={()=>play({guess:id})}><Art slug={posters.get(id)} title={titleOf(id)} className="wm-art"/></button></li>)}</ul></div>}
    </>}
   </div>

   <div className="wm-side">
    {!end&&<div className="wm-ice"><h2>Three clues, on ice</h2><p>Worth <b>{num(points)}</b> points right now. Melting one costs you.</p><ul>{wmIce.map((c,k)=>{const open=state.ice[k],can=canMelt(state,k);return <li key={c.label} data-open={open} data-k={k}>
     {open?<><small>{c.label}</small>{k===0?<p>{state.who}</p>:k===1?<p className="wm-shape" aria-label={`Title shape: ${answer.title.split(/\s+/).map(w=>`${w[0]}, ${w.length} characters`).join('; ')}`}>{titleShape(answer.title)}</p>
      :<ul className="wm-six">{state.lineup.map(id=>{const gone=state.guesses.some(g=>g.id===id);return <li key={id}><button type="button" disabled={gone} data-gone={gone} aria-label={gone?`${titleOf(id)}, ruled out`:`Guess ${titleOf(id)}`} onClick={()=>play({guess:id})}><Art slug={posters.get(id)} title={titleOf(id)} className="wm-art"/></button></li>;})}</ul>}</>
     :<button type="button" disabled={!can} onClick={()=>play({ice:k as 0|1|2})}>{can?<Snowflake size={22} aria-hidden="true"/>:<Lock size={20} aria-hidden="true"/>}<span><b>{c.label}</b><small>{can?`Melt it for ${c.cost}`:`Opens after ${c.after} guesses`}</small></span></button>}
    </li>;})}</ul></div>}

    {!end&&last&&<div className="wm-file"><h2>What you know</h2>
     <div className="wm-years"><div aria-hidden="true"><i style={{left:`${place(facts.from)}%`,right:`${100-place(facts.to)}%`}}/>{state.guesses.map(g=><u key={g.id} style={{left:`${place(wmBank[g.id].year)}%`,...tint(g.deg)}}/>)}</div><p><Calendar size={17} aria-hidden="true"/>{facts.from===facts.to?`From ${facts.from}`:`Somewhere from ${facts.from} to ${facts.to}`}</p></div>
     <ul className="wm-facts">{facts.people.map(p=><li key={p} data-good="true"><Star size={16} aria-hidden="true"/>{p}</li>)}{facts.genres.map(g=><li key={g} data-good="true"><Check size={16} aria-hidden="true"/>{g}</li>)}{facts.language&&<li data-good={!facts.language.startsWith('Not')}><Languages size={16} aria-hidden="true"/>{facts.language}</li>}{facts.not.map(g=><li key={g}><X size={16} aria-hidden="true"/><s>{g}</s></li>)}</ul>
    </div>}
   </div>

   {trail.length>0&&<div className="wm-trail"><h2>{end?'How it went':'Your trail, warmest first'}</h2><ol>{(end?state.guesses:trail).map(g=><li key={g.id} style={tint(g.deg)} data-last={g===last&&!end}><Art slug={posters.get(g.id)} title={titleOf(g.id)} className="wm-art"/><div><b>{titleOf(g.id)}</b><small>{g.hit?'The answer':[wmBank[g.id].year,...g.people,...g.genres].slice(0,4).join(', ')}</small><i aria-hidden="true"/></div><strong>{g.deg}°</strong>{!end&&g===last&&<span className="wm-new"><ArrowRight size={14} aria-hidden="true"/>latest</span>}</li>)}</ol></div>}
   {end&&<ShareCardButton data={wmCardData(hunt,state,isBest)}/>}
  </div>}
 </section>;
}
