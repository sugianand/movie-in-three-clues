'use client';
import {useCallback,useEffect,useMemo,useRef,useState,type CSSProperties} from 'react';
import {ArrowLeft,Ban,Bot,Calendar,Check,Clapperboard,Flag,MessageCircle,RotateCcw,Send,Share2,Star,Trophy,Type,Users,X,Zap} from 'lucide-react';
import {Art} from '@/components/cap-game';
import {usePrimeJuice} from '@/components/juice';
import {ShareCardButton} from '@/components/share-card-button';
import {foNameMax} from '@/lib/faceoff';
import {juice,vibrate} from '@/lib/juice';
import {playJuice,playMark} from '@/lib/juice-sound';
import {buildPosterIndex,posterMap,posterSourcesUrl,type PosterSources} from '@/lib/poster-peek';
import {awardProgress} from '@/lib/progression-store';
import {newSeed} from '@/lib/rewind';
import {answersFor,botMove,buildTtBoard,canPlay,colOf,findTitles,openGame,other,parseTtLink,parseTtStore,playTt,replayTt,rowOf,saveGame,squaresOf,startTt,ttBank,ttBots,ttCardData,ttLastCall,ttLink,ttMaxTurns,ttName,ttOptions,ttResultLine,ttShareText,ttStorageKey,ttTurnMs,ttTurnText,writeTtStore,type Side,type TtAxis,type TtGame,type TtMove,type TtPrefs,type TtRival,type TtSaved,type TtStore} from '@/lib/tic-tac-show';

const readStore=()=>{try{return parseTtStore(localStorage.getItem(ttStorageKey));}catch{return parseTtStore(null);}};
const titleOf=(id:number)=>ttBank[id].title;
const marks=['X','O'] as const;
/** How long a pick stays on screen before the poster lands on the board, and how long the bot mulls it over. */
const verdictMs=750,botMs=1900,botLookMs=800;
type Table={rival:TtRival;side:Side};
type Phase='setup'|'invite'|'play';

function Mark({side,draw}:{side:Side;draw?:boolean}){
 return <svg className="tt-mark" data-side={side} data-draw={draw} viewBox="0 0 100 100" aria-hidden="true">{side===0?<><path pathLength={1} d="M24 22Q50 46 77 79"/><path pathLength={1} d="M77 21Q49 48 23 78"/></>:<path pathLength={1} d="M56 19C30 17 17 36 20 55c3 20 22 29 39 24 18-5 25-23 20-38C75 27 64 20 50 20"/>}</svg>;
}
function AxisIcon({axis}:{axis:TtAxis}){const I=axis.kind==='star'?Star:axis.kind==='director'?Clapperboard:axis.kind==='decade'?Calendar:Type;return <I size={16} aria-hidden="true"/>;}
const axisText=(a:TtAxis)=>a.kind==='director'?`Directed by ${a.label}`:a.label;

export function TicTacShow({onBack}:{onBack:()=>void}){
 const [store,setStore]=useState<TtStore>(readStore),[posters,setPosters]=useState<Map<number,string>>(new Map());
 const [phase,setPhase]=useState<Phase>('setup'),[game,setGame]=useState<TtGame|null>(null),[table,setTable]=useState<Table>({rival:'bot',side:0});
 const [cell,setCell]=useState<number|null>(null),[picked,setPicked]=useState<number|null>(null),[typed,setTyped]=useState(''),[nope,setNope]=useState('');
 const [botCell,setBotCell]=useState<number|null>(null),[say,setSay]=useState(''),[note,setNote]=useState(''),[fallback,setFallback]=useState(''),[bad,setBad]=useState(false),[tally,setTally]=useState<[number,number]>([0,0]);
 const prefs=store.prefs,heading=useRef<HTMLHeadingElement>(null),banner=useRef<HTMLDivElement>(null),sheet=useRef<HTMLDialogElement>(null),bar=useRef<HTMLElement>(null),secs=useRef<HTMLElement>(null),spent=useRef(0),running=useRef(false),busy=useRef(false);
 usePrimeJuice();

 const board=useMemo(()=>game?buildTtBoard(game.seed):null,[game?.seed]); // eslint-disable-line react-hooks/exhaustive-deps
 const state=useMemo(()=>board&&game?replayTt(board,game.moves)??startTt():null,[board,game]);
 const last=state?.log.at(-1),end=state?.end??null;
 const bot=ttBots.find(b=>b.value===prefs.bot)!;
 const names=useMemo<[string,string]>(()=>{
  const raw=game?.names??['',''];
  return [0,1].map(i=>raw[i].trim()||(table.rival==='friend'?`Player ${i+1}`:i===table.side?'You':table.rival==='bot'?`The ${bot.label}`:'Your friend')) as [string,string];
 },[game,table,bot]);
 /** Names for anything that leaves this device, where "You" would be the wrong person. */
 const sentNames=useMemo<[string,string]>(()=>names.map((n,i)=>n==='You'?table.rival==='bot'?'Me':`Player ${marks[i]}`:n==='Your friend'?`Player ${marks[i]}`:n) as [string,string],[names,table.rival]);
 const mine=!!state&&!end&&(table.rival==='friend'||state.turn===table.side);
 const waiting=table.rival==='text'&&!!state&&!end&&!mine;

 useEffect(()=>{
  let live=true;
  // Titles are enough to play with, so a failed list just means no pictures.
  fetch(posterSourcesUrl).then(r=>{if(!r.ok)throw new Error('poster list');return r.json();}).then(d=>{if(live)setPosters(posterMap(buildPosterIndex(d as PosterSources),ttBank,ttBank.map((_,i)=>i)));}).catch(()=>{});
  return()=>{live=false;};
 },[]);
 useEffect(()=>{try{localStorage.setItem(ttStorageKey,writeTtStore(store));}catch{}},[store]);

 /* ---------- Getting to a table ---------- */
 const reset=()=>{setCell(null);setPicked(null);setTyped('');setNope('');setBotCell(null);setNote('');setFallback('');spent.current=0;running.current=false;busy.current=false;};
 const sitDown=useCallback((g:TtGame,t:Table)=>{
  reset();setGame(g);setTable(t);setPhase('play');
  if(t.rival==='text')window.history.replaceState(null,'',new URL(ttLink(g)).search);
  requestAnimationFrame(()=>{window.scrollTo({top:0});heading.current?.focus({preventScroll:true});});
 },[]);
 useEffect(()=>{
  const code=new URLSearchParams(window.location.search).get('tic');
  if(!code||code==='1')return;
  const link=parseTtLink(code);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  if(!link){setBad(true);window.history.replaceState(null,'','?tic=1');return;}
  const open=openGame(store.games,link),g:TtGame={seed:open.seed,answer:open.answer,clock:open.clock,names:open.names,moves:open.moves};
  if(open.known){setStore(s=>saveGame(s,{...g,side:open.side,at:Date.now()}));sitDown(g,{rival:'text',side:open.side});}
  else{setGame(g);setTable({rival:'text',side:open.side});setPhase('invite');}
 },[]); // eslint-disable-line react-hooks/exhaustive-deps
 const setPref=<K extends keyof TtPrefs>(k:K,v:TtPrefs[K])=>{setStore(s=>({...s,prefs:{...s.prefs,[k]:v}}));setTally([0,0]);};
 const setName=(i:Side,v:string)=>setPref('names',i===0?[ttName(v),prefs.names[1]]:[prefs.names[0],ttName(v)]);
 function deal(side:Side=0){
  const me=prefs.names[0],them=prefs.rival==='friend'?prefs.names[1]:'';
  const g:TtGame={seed:newSeed(),answer:prefs.answer,clock:prefs.clock,names:side===0?[me,them]:[them,me],moves:[]};
  playJuice('round');sitDown(g,{rival:prefs.rival,side});
  if(prefs.rival!=='text')window.history.replaceState(null,'','?tic=1');
 }
 function again(){
  if(table.rival==='text'){
   // The new game is yours to open, against the same person.
   const g:TtGame={seed:newSeed(),answer:game!.answer,clock:game!.clock,names:[game!.names[table.side],game!.names[other(table.side)]],moves:[]};
   playJuice('round');sitDown(g,{rival:'text',side:0});return;
  }
  deal(other(table.side));
 }
 function accept(){
  const me=prefs.names[0].trim()||game!.names[table.side],g:TtGame={...game!,names:table.side===0?[me,game!.names[1]]:[game!.names[0],me]};
  setStore(s=>saveGame(s,{...g,side:table.side,at:Date.now()}));playJuice('round');sitDown(g,{rival:'text',side:table.side});
 }
 function leave(){reset();setGame(null);setPhase('setup');setBad(false);window.history.replaceState(null,'','?tic=1');requestAnimationFrame(()=>{window.scrollTo({top:0});heading.current?.focus({preventScroll:true});});}

 /* ---------- Taking a turn ---------- */
 const commit=useCallback((move:TtMove)=>{
  if(!game||!board||!state)return;
  const next=playTt(board,state,move);if(next===state)return;
  const entry=next.log.at(-1)!,g={...game,moves:[...game.moves,move]},who=names[entry.side],where=`${axisText(colOf(board,move.cell))} and ${axisText(rowOf(board,move.cell))}`;
  setGame(g);setCell(null);setPicked(null);setTyped('');setNope('');setBotCell(null);spent.current=0;running.current=false;busy.current=false;
  if(table.rival==='text'){setStore(s=>saveGame(s,{...g,side:table.side,at:Date.now()}));window.history.replaceState(null,'',new URL(ttLink(g)).search);}
  if(entry.hit){playMark(entry.steal?'steal':entry.side===0?'x':'o');vibrate('correct');}
  const lost=next.end&&table.rival!=='friend'&&next.end.winner===other(table.side);
  setSay(`${who} ${entry.id===null?'passed':entry.hit?`${entry.steal?'stole':'took'} ${where} with ${titleOf(entry.id)}`:`tried ${titleOf(entry.id)} for ${where}, and it doesn’t fit`}. ${next.end?ttResultLine(next,names):`${names[next.turn]} to play.`}`);
  if(next.end){
   const w=next.end.winner;
   if(w!==null)setTally(t=>{const me=table.rival==='friend'?(w===table.side?0:1):w===table.side?0:1;return me===0?[t[0]+1,t[1]]:[t[0],t[1]+1];});
   setTimeout(()=>{if(lost||w===null)playJuice('finish');else juice('win');banner.current?.scrollIntoView({block:'nearest',behavior:'smooth'});},650);
   awardProgress({kind:'tic',id:`tic:${g.seed}`,at:Date.now(),hits:squaresOf(next,table.side),won:table.rival==='bot'&&w===table.side});
  }
 },[game,board,state,names,table]);
 // A texted game can also end on the other phone. The squares count the first time the result is opened here.
 useEffect(()=>{if(phase==='play'&&end&&table.rival==='text'&&state&&game)awardProgress({kind:'tic',id:`tic:${game.seed}`,at:Date.now(),hits:squaresOf(state,table.side),won:false});},[phase,end,table,state,game]);

 const answer=useCallback((id:number)=>{
  if(cell===null||!board||!state||busy.current)return;
  busy.current=true;setPicked(id);
  if(!answersFor(board,state,cell).includes(id)){playJuice('wrong');vibrate('wrong');}
  setTimeout(()=>commit({cell,id}),verdictMs);
 },[cell,board,state,commit]);
 function send(id:number){
  if(state?.used.includes(id)&&cell!==null&&!answersFor(board!,state,cell).includes(id)){setNope(`${titleOf(id)} is already on this board. Name another one.`);return;}
  answer(id);
 }
 const found=findTitles(typed);
 function submitTyped(){
  const [best]=findTitles(typed,1);
  if(typed.trim().length<2)return;
  if(best===undefined)setNope('We have no credits for that one, so it can’t count. Try another title.');else if(found.length===1||titleOf(best).toLowerCase()===typed.trim().toLowerCase())send(best);else setNope('Pick the title you mean from the list.');
 }
 const posterPick=game?.answer==='pick',timed=!!game?.clock;
 const choices=useMemo(()=>board&&state&&cell!==null&&!state.end&&posterPick?ttOptions(board,state,cell,posters.size?id=>posters.has(id):undefined):[],[board,state,cell,posterPick,posters]);

 useEffect(()=>{
  const d=sheet.current;if(!d)return;
  if(cell!==null&&!d.open){d.showModal();d.scrollTop=0;}else if(cell===null&&d.open)d.close();
 },[cell]);
 const openCell=(c:number)=>{
  if(!board||!state)return;
  if(end){setCell(c);return;}
  if(!mine||busy.current||!canPlay(board,state,c))return;
  setCell(c);setTyped('');setNope('');playJuice('tick');if(timed)running.current=true;
 };

 // One clock for the whole turn. It starts with the first square you open and keeps going if you change your mind.
 useEffect(()=>{
  if(phase!=='play'||!mine||!timed)return;
  let before=performance.now(),beep=5;
  const paint=(left:number)=>{if(bar.current)bar.current.style.transform=`scaleX(${left/ttTurnMs})`;if(secs.current)secs.current.textContent=String(Math.ceil(left/1000));};
  paint(ttTurnMs-spent.current);
  const id=setInterval(()=>{
   const now=performance.now(),gap=Math.min(250,now-before);before=now;
   if(!running.current||busy.current||document.hidden)return;
   spent.current+=gap;const left=Math.max(0,ttTurnMs-spent.current),s=Math.ceil(left/1000);
   paint(left);
   if(s<=beep&&s>0){beep=s-1;playJuice('tick');}
   if(left<=0){const at=cell??state!.squares.findIndex((_,i)=>canPlay(board!,state!,i));playJuice('wrong');commit({cell:at,id:null});}
  },100);
  return()=>clearInterval(id);
 },[phase,mine,timed,cell,state,board,commit]);

 useEffect(()=>{
  if(phase!=='play'||table.rival!=='bot'||!state||!board||end||state.turn===table.side)return;
  const move=botMove(board,state,prefs.bot,Math.random);
  const look=setTimeout(()=>setBotCell(move.cell),botLookMs),go=setTimeout(()=>commit(move),botMs+(state.log.length?500:0));
  return()=>{clearTimeout(look);clearTimeout(go);};
 },[phase,table,state,board,end,prefs.bot,commit]);

 async function share(text:string){
  setFallback('');
  try{if(typeof navigator.share==='function'){await navigator.share({text});setNote('Sent.');return;}}
  catch(e){if((e as Error)?.name==='AbortError')return;}
  try{await navigator.clipboard.writeText(text);setNote(table.rival==='text'?'Copied. Paste it in your chat.':'Copied. Paste it anywhere.');}
  catch{setFallback(text);setNote('Copy the text below.');}
 }
 const turnText=()=>ttTurnText({...game!,names:game!.names},state!,sentNames);

 /* ---------- Screens ---------- */
 const nameField=(i:Side,label:string,ph:string)=><label data-side={i}><span>{label}</span><input type="text" maxLength={foNameMax} placeholder={ph} autoComplete="off" value={prefs.names[i]} onChange={e=>setName(i,e.target.value)}/></label>;
 const openGames=store.games.map(g=>({g,s:replayTt(buildTtBoard(g.seed),g.moves)})).filter((x):x is {g:TtSaved;s:NonNullable<typeof x.s>}=>!!x.s&&!x.s.end);
 const at=cell!==null&&board&&state?{col:colOf(board,cell),row:rowOf(board,cell),square:state.squares[cell]}:null;
 const turnsLeft=state?ttMaxTurns-state.log.length:99;
 const lastCall=!end&&turnsLeft<=ttLastCall;
 const headline=!state?'':end?end.winner===null?'Dead even.':table.rival!=='friend'&&end.winner===table.side?'You win.':table.rival!=='friend'&&names[end.winner]==='Your friend'?'They win.':`${names[end.winner]} wins.`
  :waiting?state.log.length===1&&last?.hit?'You’re on the board.':last?.hit?'Square taken.':'No luck.':mine?table.rival==='friend'?`${names[state.turn]}, go.`:'Your move.':`${names[state.turn]} is thinking`;
 const told=!state||!last?null:`${names[last.side]} ${last.id===null?'ran out of time or passed':last.hit?`${last.steal?'stole a square':'took a square'} with ${titleOf(last.id)}`:`tried ${titleOf(last.id)}. Doesn’t fit`}.`;

 return <section className="practice-area tt-area" aria-labelledby="tt-title">
  <div className="practice-nav"><button type="button" className="text-button" onClick={phase==='setup'?onBack:leave}>{phase==='setup'?'Back to game intro':'Leave the board'}</button></div>

  {phase==='setup'&&<div className="practice-panel tt-setup">
   <div className="tt-intro">
    <div>
     <h1 id="tt-title" tabIndex={-1} ref={heading}>Tic Tac <em>Show</em></h1>
     <p className="practice-lede">Stars across the top, rules down the side. Name a movie that fits both and the square is yours. Three in a row wins.</p>
     {bad&&<p className="tt-bad" role="alert">That game link is broken or cut short. Ask for it again, or start a new one.</p>}
    </div>
    <div className="tt-demo" aria-hidden="true">{[0,1,0,null,0,1,1,null,0].map((s,i)=><i key={i} style={{'--i':i} as CSSProperties}>{s===null?null:<Mark side={s as Side}/>}</i>)}<u/></div>
   </div>
   {openGames.length>0&&<div className="tt-open"><h2>Games on the go</h2><ul>{openGames.map(({g,s})=>{const yours=s.turn===g.side;return <li key={g.seed}><button type="button" onClick={()=>sitDown(g,{rival:'text',side:g.side})}><span className="tt-mini" aria-hidden="true">{s.squares.map((q,i)=><i key={i} data-side={q?.side}/>)}</span><span><b>{g.names[other(g.side)].trim()||'Your friend'}</b><small data-yours={yours}>{yours?'Your move':'Waiting for them'}</small></span></button></li>;})}</ul></div>}
   <fieldset className="practice-field"><legend>Who’s playing</legend><div className="tt-rivals">{([['bot','The bot','Right now, right here',Bot],['text','Text a friend','Take turns by link. No app, no sign-up',MessageCircle],['friend','Same screen','Pass the phone, or share the keyboard',Users]] as const).map(([v,label,hint,I])=><button type="button" key={v} aria-pressed={prefs.rival===v} onClick={()=>setPref('rival',v)}><I size={26} aria-hidden="true"/><span><b>{label}</b><small>{hint}</small></span></button>)}</div></fieldset>
   {prefs.rival==='bot'&&<fieldset className="practice-field"><legend>Bot</legend><div className="practice-choices">{ttBots.map(b=><button type="button" key={b.value} aria-pressed={b.value===prefs.bot} onClick={()=>setPref('bot',b.value)}>{b.label}</button>)}</div></fieldset>}
   {prefs.rival!=='bot'&&<div className="tt-names" data-one={prefs.rival==='text'}>{prefs.rival==='text'?nameField(0,'Your name, so they know who’s winning','Your name'):<>{nameField(0,'X plays as','Player 1')}{nameField(1,'O plays as','Player 2')}</>}</div>}
   <div className="tt-pair">
    <fieldset className="practice-field"><legend>Answers</legend><div className="practice-choices"><button type="button" aria-pressed={prefs.answer==='pick'} onClick={()=>setPref('answer','pick')}>Four posters</button><button type="button" aria-pressed={prefs.answer==='type'} onClick={()=>setPref('answer','type')}>Type it (hard)</button></div></fieldset>
    <fieldset className="practice-field"><legend>Clock</legend><div className="practice-choices"><button type="button" aria-pressed={prefs.clock} onClick={()=>setPref('clock',true)}>30 seconds a turn</button><button type="button" aria-pressed={!prefs.clock} onClick={()=>setPref('clock',false)}>No clock</button></div></fieldset>
   </div>
   <button type="button" className="practice-primary tt-start" onClick={()=>deal()}><X size={22} strokeWidth={4} aria-hidden="true"/>{prefs.rival==='text'?'Make the first move':'Deal the board'}</button>
   <ul className="tt-rules"><li><b>Miss, and your turn is gone.</b> The square stays open.</li><li><b>One steal each.</b> Name another title that fits their square and it flips to you. Miss and the steal is spent.</li><li><b>Top four names on the credits count.</b> Cameos don’t. A title can be used once.</li></ul>
  </div>}

  {phase==='invite'&&game&&board&&state&&<div className="practice-panel tt-invite">
   <div className="tt-demo" aria-hidden="true">{state.squares.map((q,i)=><i key={i} style={{'--i':i} as CSSProperties}>{q&&<Mark side={q.side}/>}</i>)}</div>
   <div>
    <h1 id="tt-title" tabIndex={-1} ref={heading}>{game.names[other(table.side)].trim()||'A friend'} wants to <em>play.</em></h1>
    <p className="practice-lede">{end?ttResultLine(state,sentNames):'Name a movie that fits both sides of a square to take it, then send the board back. Three in a row wins.'}</p>
    <p className="tt-youre"><Mark side={table.side}/>You’re {marks[table.side]}</p>
    <div className="tt-names" data-one="true">{nameField(0,'Your name','Your name')}</div>
    <button type="button" className="practice-primary" onClick={accept}>{end?'See the board':'Play my move'}</button>
   </div>
  </div>}

  {phase==='play'&&game&&board&&state&&<div className="tt-table" data-turn={end?undefined:state.turn} data-over={!!end}>
   <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{say}</p>
   <div className="tt-side">
    <div className="tt-players">{([0,1] as const).map(s=><div key={s} data-side={s} data-on={!end&&state.turn===s} data-won={end?.winner===s}><Mark side={s}/><span><b>{names[s]}</b><small>{squaresOf(state,s)} {squaresOf(state,s)===1?'square':'squares'}{state.steals[s]>0&&!end?<em><Zap size={13} aria-hidden="true"/>steal ready</em>:null}</small></span></div>)}</div>
    <div className="tt-banner" ref={banner} data-side={end?end.winner??undefined:state.turn}>
     <h1 id="tt-title" tabIndex={-1} ref={heading}>{end?.winner!=null&&<Trophy size={26} aria-hidden="true"/>}{headline}{!mine&&!end&&!waiting&&<span className="tt-dots" aria-hidden="true"><i/><i/><i/></span>}</h1>
     <p>{end?<>{ttResultLine(state,names)} Tap any square to see what else fits.</>:waiting?'Now send it over. The whole game is inside the link.':told??(mine?'Pick a square to start.':'They go first.')}</p>
     {lastCall&&<p className="tt-last">Last call: {turnsLeft} {turnsLeft===1?'turn':'turns'} left, then most squares wins.</p>}
    </div>
   </div>

   <div className="tt-frame"><div className="tt-grid" role="group" aria-label="Board">
    <span className="tt-corner" aria-hidden="true"><Mark side={0}/><Mark side={1}/></span>
    {board.cols.map(c=><span key={c.label} className="tt-col" data-long={c.label.split(' ').some(w=>w.length>9)}><AxisIcon axis={c}/><b>{c.label}</b>{c.kind==='director'&&<small>director</small>}</span>)}
    {board.rows.map((r,y)=>[<span key={r.label} className="tt-row" data-long={r.label.split(' ').some(w=>w.length>8)}><AxisIcon axis={r}/><b>{r.label}</b>{r.kind==='director'&&<small>director</small>}</span>,
     ...board.cols.map((c,x)=>{
      const i=y*3+x,q=state.squares[i],can=end?true:mine&&canPlay(board,state,i),fresh=last?.cell===i&&last.hit,miss=last?.cell===i&&!last.hit&&last.id!==null,inLine=!!end?.line?.includes(i);
      return <button type="button" key={i} className="tt-cell" data-cell={i} data-side={q?.side} data-steal={!end&&!!q&&can} data-look={botCell===i} data-miss={miss?state.log.length:undefined} data-line={inLine} data-dim={!!end?.line&&!inLine} aria-disabled={!can} onClick={()=>openCell(i)}
       aria-label={`${axisText(c)}, ${axisText(r)}: ${q?`${names[q.side]} with ${titleOf(q.id)}${!end&&can?'. Steal it':''}`:'open'}`}>
       {q?<span className="tt-owned" key={q.id} data-fresh={fresh}><Art slug={posters.get(q.id)} title={titleOf(q.id)} className="tt-art"/><Mark side={q.side} draw={fresh}/></span>:<span className="tt-empty" aria-hidden="true">{miss?<b key={state.log.length}>Nope</b>:null}</span>}
       {!end&&!!q&&can&&<span className="tt-zap" aria-hidden="true"><Zap size={15}/></span>}
      </button>;
     })])}
    {end?.line&&<svg className="tt-strike" data-side={end.winner} viewBox="0 0 300 300" preserveAspectRatio="none" aria-hidden="true"><line pathLength={1} {...strike(end.line)}/></svg>}
   </div></div>

   <div className="tt-after">
    {(waiting||end)&&<div className="tt-actions">
     {table.rival==='text'&&<button type="button" className="practice-primary" onClick={()=>void share(turnText())}><Send size={19} aria-hidden="true"/>{end?'Send the final board':'Send my move'}</button>}
     {end&&<button type="button" className={table.rival==='text'?'practice-share':'practice-primary'} onClick={again}><RotateCcw size={18} aria-hidden="true"/>Rematch</button>}
     {end&&table.rival!=='text'&&<button type="button" className="practice-share" onClick={()=>void share(ttShareText(state,sentNames))}><Share2 size={18} aria-hidden="true"/>Share result</button>}
     {waiting&&<button type="button" className="text-button" onClick={leave}>Start another game</button>}
     <p className="practice-share-note" role="status">{note}</p>
     {fallback&&<textarea className="practice-share-text" readOnly rows={5} aria-label="Text to copy" value={fallback} onFocus={e=>e.currentTarget.select()}/>}
     {waiting&&<p className="tt-hint">When they’ve moved, they send the board back. Open their link here and it’s your turn. This game stays under “Games on the go”.</p>}
    </div>}
    {table.rival!=='text'&&tally[0]+tally[1]>1&&end&&<p className="tt-tally">Tonight: {table.rival==='bot'?'You':names[table.side]} <b>{tally[0]}</b> to <b>{tally[1]}</b> {names[other(table.side)]}</p>}
    {state.log.length>0&&<div className="tt-log"><h2>Turn by turn</h2><ol>{state.log.map((e,i)=>({e,i})).reverse().map(({e,i})=><li key={i} data-side={e.side} data-hit={e.hit}><Mark side={e.side}/><span><b>{e.id===null?'Passed':titleOf(e.id)}</b><small>{colOf(board,e.cell).label}, {rowOf(board,e.cell).label}</small></span>{e.hit?e.steal?<Zap size={18} aria-label="Stolen"/>:<Check size={18} aria-label="Fits"/>:<Ban size={18} aria-label="Missed"/>}</li>)}</ol></div>}
    {end&&<ShareCardButton data={ttCardData(state,sentNames)}/>}
   </div>

   <dialog ref={sheet} className="tt-sheet" aria-labelledby="tt-ask" data-side={state.turn} data-picked={picked!==null} onCancel={e=>{e.preventDefault();if(!busy.current)setCell(null);}} onClick={e=>{if(e.target===e.currentTarget&&!busy.current)setCell(null);}}>
    {at&&cell!==null&&<div className="tt-ask">
     <h2 id="tt-ask"><span><AxisIcon axis={at.col}/>{axisText(at.col)}</span><i aria-hidden="true">+</i><span><AxisIcon axis={at.row}/>{axisText(at.row)}</span></h2>
     {end?<><p className="tt-lead">{board.fits[cell].length} {board.fits[cell].length===1?'title fits':'titles fit'} this square.</p><ul className="tt-fits">{board.fits[cell].map(id=><li key={id}><Art slug={posters.get(id)} title={titleOf(id)} className="tt-art"/><span>{titleOf(id)}</span></li>)}</ul></>
     :<>
      {at.square&&<p className="tt-lead tt-stealing"><Zap size={18} aria-hidden="true"/>Stealing it from {names[at.square.side]}. One shot.</p>}
      {game.clock&&<div className="tt-clock"><div><i ref={el=>{bar.current=el;}}/></div><b ref={el=>{secs.current=el;}} aria-hidden="true"/></div>}
      {game.answer==='pick'?<div className="tt-choices">{choices.map(id=><button type="button" key={id} disabled={picked!==null} data-state={picked===null?'':id===picked?board.fits[cell].includes(id)?'right':'wrong':'off'} onClick={()=>answer(id)}><Art slug={posters.get(id)} title={titleOf(id)} className="tt-art"/><span>{titleOf(id)}</span>{picked===id&&(board.fits[cell].includes(id)?<Check className="tt-stamp" strokeWidth={4} aria-label="Fits"/>:<X className="tt-stamp" strokeWidth={4} aria-label="Doesn’t fit"/>)}</button>)}</div>
      :<form className="tt-type" onSubmit={e=>{e.preventDefault();submitTyped();}}>
       <label htmlFor="tt-guess">Name a title that fits both</label>
       <input id="tt-guess" type="text" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" autoFocus placeholder="Start typing a title" value={picked!==null?titleOf(picked):typed} readOnly={picked!==null} data-state={picked===null?undefined:board.fits[cell].includes(picked)?'right':'wrong'} onChange={e=>{setTyped(e.target.value);setNope('');}}/>
       {picked===null&&found.length>0&&<ul aria-label="Matching titles">{found.map(id=><li key={id}><button type="button" onClick={()=>send(id)}>{titleOf(id)}</button></li>)}</ul>}
       <p className="tt-nope" role="status">{nope||(typed.trim().length>=2&&!found.length?'Nothing by that name with credits on file. No penalty, try another.':'')}</p>
      </form>}
     </>}
     <div className="tt-foot"><button type="button" className="text-button" disabled={picked!==null} onClick={()=>setCell(null)}><ArrowLeft size={17} aria-hidden="true"/>Back to the board</button>{!end&&<button type="button" className="text-button" disabled={picked!==null} onClick={()=>commit({cell,id:null})}><Flag size={17} aria-hidden="true"/>Pass my turn</button>}</div>
    </div>}
   </dialog>
  </div>}
 </section>;
}
/** End points of the winning line on a 300 by 300 board, pushed a little past the outer squares. */
function strike(line:readonly number[]){
 const p=(i:number)=>[50+(i%3)*100,50+Math.floor(i/3)*100],[a,b]=[p(line[0]),p(line[2])],dx=Math.sign(b[0]-a[0])*38,dy=Math.sign(b[1]-a[1])*38;
 return {x1:a[0]-dx,y1:a[1]-dy,x2:b[0]+dx,y2:b[1]+dy};
}
