'use client';
import {useCallback,useEffect,useId,useRef,useState,type KeyboardEvent} from 'react';
import {Dialog} from 'radix-ui';
import {Trophy,X,LoaderCircle} from 'lucide-react';
import {boards,boardLabels,currentPeriod,formatScore,shouldPromptSubmit,submittedKey,nicknameMax,cleanNickname,type Board} from '@/lib/leaderboard';
import {createProfile,fetchBoard,leaderboardAvailable,readProfile,rememberSubmission,submitScore,LeaderboardUnavailable,type BoardData,type Profile,type SubmitResult} from '@/lib/leaderboard-client';
import {readProgression} from '@/lib/progression-store';

const dailyPassKey='three-clues-daily-pass';
const medals=['🥇','🥈','🥉'];
const medalName=['Gold','Silver','Bronze'];

/** True once the backend has answered a leaderboard request; false (and stays false) when it is missing or broken. */
export function useLeaderboardAvailable(){
 const [available,setAvailable]=useState(false);
 useEffect(()=>{let live=true;void leaderboardAvailable().then(ok=>{if(live)setAvailable(ok);});return()=>{live=false;};},[]);
 return available;
}
const message=(e:unknown,fallback:string)=>e instanceof LeaderboardUnavailable&&e.userFacing?e.message:fallback;

function NicknameField({onSave,busy,idPrefix}:{onSave:(name:string)=>void;busy:boolean;idPrefix:string}){
 const [name,setName]=useState(''),[error,setError]=useState('');
 return <form className="lb-nick" onSubmit={e=>{e.preventDefault();const c=cleanNickname(name);if(!c.ok){setError(c.error);return;}setError('');onSave(c.nickname);}}>
  <label htmlFor={`${idPrefix}-nick`}>Pick a nickname</label>
  <div className="lb-nick-row"><input id={`${idPrefix}-nick`} value={name} maxLength={nicknameMax} autoComplete="nickname" spellCheck={false} aria-invalid={!!error} aria-describedby={`${idPrefix}-nick-hint`} onChange={e=>{setName(e.target.value);setError('');}} placeholder="e.g. PopcornPro"/><button type="submit" className="lb-btn" disabled={busy||!name.trim()}>{busy?'Saving…':'Save'}</button></div>
  <p id={`${idPrefix}-nick-hint`} className={error?'lb-error':'lb-hint'} role={error?'alert':undefined}>{error||'2–16 characters. We add a number tag like #4821 so names stay unique. No account needed.'}</p>
 </form>;
}

function Rows({data}:{data:BoardData}){
 const {board}=data;
 if(!data.entries.length)return <p className="lb-empty">No scores yet. Be the first on the board.</p>;
 return <ol className="lb-list" aria-label={`${boardLabels[board].title} top ${data.entries.length}`}>
  {data.entries.map(r=><li key={r.rank} className={`lb-row${r.you?' is-you':''}${r.rank<=3?` lb-top lb-top-${r.rank}`:''}`} aria-current={r.you?'true':undefined}>
   <span className="lb-rank" aria-label={r.rank<=3?`${medalName[r.rank-1]}, rank ${r.rank}`:`Rank ${r.rank}`}>{r.rank<=3?<span aria-hidden="true">{medals[r.rank-1]}</span>:r.rank}</span>
   <span className="lb-name">{r.nickname}{r.you&&<em>You</em>}</span>
   <b className="lb-score">{formatScore(board,r.score)}</b>
  </li>)}
 </ol>;
}

function LeaderboardBody({initialBoard,uid}:{initialBoard:Board;uid:string}){
 const [board,setBoard]=useState<Board>(initialBoard),[profile,setProfile]=useState<Profile|null>(()=>readProfile()),[loaded,setLoaded]=useState<{key:string;data:BoardData|null}|null>(null);
 const [busy,setBusy]=useState(false),[note,setNote]=useState(''),[reload,setReload]=useState(0),tabs=useRef<(HTMLButtonElement|null)[]>([]);
 const key=`${board}:${reload}`,state:'loading'|'ready'|'error'=loaded?.key!==key?'loading':loaded.data?'ready':'error',data=loaded?.key===key?loaded.data:null;
 useEffect(()=>{
  let live=true;
  fetchBoard(board,readProfile()?.playerId).then(d=>{if(live)setLoaded({key,data:d});}).catch(()=>{if(live)setLoaded({key,data:null});});
  return()=>{live=false;};
 },[board,key]);
 function onTabKey(e:KeyboardEvent,i:number){
  const n=boards.length,to=e.key==='ArrowRight'?(i+1)%n:e.key==='ArrowLeft'?(i+n-1)%n:e.key==='Home'?0:e.key==='End'?n-1:-1;
  if(to<0)return;e.preventDefault();setBoard(boards[to]);tabs.current[to]?.focus();
 }
 async function postXp(nickname?:string){
  setBusy(true);setNote('');
  try{
   let p=profile;if(!p){if(!nickname)return;p=await createProfile(nickname);setProfile(p);}
   const xp=readProgression().xp;if(!xp){setNote('Earn some XP first, then post it here.');return;}
   const r=await submitScore(p,'xp',{xp});setProfile(rememberSubmission(p,'xp','all',{score:r.score,extra:r.extra}));
   setNote(r.improved?`Posted ${r.score.toLocaleString('en-US')} XP. You are #${r.rank}.`:`You are #${r.rank} with ${r.score.toLocaleString('en-US')} XP.`);setReload(n=>n+1);
  }catch(e){setNote(message(e,'Could not post your XP right now.'));}
  finally{setBusy(false);}
 }
 const [xp]=useState(()=>readProgression().xp);
 return <>
    <Dialog.Description id={`${uid}-desc`} className="lb-desc">{profile?<>Playing as <b>{profile.nickname}</b>. Scores reset daily and weekly (UTC) except XP.</>:'Scores reset daily and weekly (UTC) except XP. Post a score to pick a nickname.'}</Dialog.Description>
    <div className="lb-tabs" role="tablist" aria-label="Leaderboards">
     {boards.map((b,i)=><button key={b} ref={el=>{tabs.current[i]=el;}} type="button" role="tab" id={`${uid}-tab-${b}`} aria-selected={board===b} aria-controls={`${uid}-panel`} tabIndex={board===b?0:-1} className="lb-tab" onClick={()=>setBoard(b)} onKeyDown={e=>onTabKey(e,i)}>{boardLabels[b].tab}</button>)}
    </div>
    <div className="lb-panel" role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-tab-${board}`} aria-busy={state==='loading'} tabIndex={0}>
     <p className="lb-period">{boardLabels[board].title} · {boardLabels[board].period}{data?` · ${data.total.toLocaleString('en-US')} ${data.total===1?'player':'players'}`:''}</p>
     {state==='loading'&&<p className="lb-status" role="status"><LoaderCircle className="spin" size={18} aria-hidden="true"/>Loading scores…</p>}
     {state==='error'&&<div className="lb-status" role="status"><p>Could not load this board.</p><button type="button" className="lb-btn" onClick={()=>setReload(n=>n+1)}>Try again</button></div>}
     {data&&<>
      <Rows data={data}/>
      {data.you&&!data.entries.some(r=>r.you)&&<p className="lb-yourank">You: <b>#{data.you.rank}</b> · {data.you.nickname} · {formatScore(board,data.you.score)}</p>}
      {!data.you&&board!=='xp'&&<p className="lb-hint">{board==='daily'?'Solve today’s Daily Premiere, then post your score from the result screen.':'Finish a '+(board==='blitz'?'Blitz':'Survival')+' run in Solo Practice to post a score.'}</p>}
     </>}
     {board==='xp'&&<div className="lb-xp">
      {!profile?<NicknameField idPrefix={uid} busy={busy} onSave={n=>void postXp(n)}/>:<button type="button" className="lb-btn lb-btn-wide" disabled={busy||!xp} onClick={()=>void postXp()}>{busy?'Posting…':`Post my XP (${xp.toLocaleString('en-US')})`}</button>}
      {!xp&&<p className="lb-hint">Play a round to earn XP first.</p>}
     </div>}
     <p className="lb-note" role="status" aria-live="polite">{note}</p>
    </div>
 </>;
}

export function LeaderboardDialog({open,onOpenChange,initialBoard='daily'}:{open:boolean;onOpenChange:(open:boolean)=>void;initialBoard?:Board}){
 const uid=useId(),opener=useRef<HTMLElement|null>(null);
 return <Dialog.Root open={open} onOpenChange={onOpenChange}>
  <Dialog.Portal>
   <Dialog.Overlay className="lb-overlay"/>
   <Dialog.Content className="lb-sheet" aria-describedby={`${uid}-desc`} onOpenAutoFocus={()=>{opener.current=document.activeElement instanceof HTMLElement?document.activeElement:null;}} onCloseAutoFocus={e=>{e.preventDefault();opener.current?.focus();}}>
    <div className="lb-head">
     <div><span className="lb-eyebrow">GLOBAL</span><Dialog.Title className="lb-title">Leader<em>boards</em></Dialog.Title></div>
     <Dialog.Close className="lb-close" aria-label="Close leaderboards"><X size={20} aria-hidden="true"/></Dialog.Close>
    </div>
    <LeaderboardBody initialBoard={initialBoard} uid={uid}/>
   </Dialog.Content>
  </Dialog.Portal>
 </Dialog.Root>;
}

/** Home page entry. Renders nothing at all unless the backend answers leaderboard requests. */
export function LeaderboardHomeLink(){
 const available=useLeaderboardAvailable(),[open,setOpen]=useState(false);
 if(!available)return null;
 return <>
  <button type="button" className="lb-home-link" onClick={()=>setOpen(true)}><Trophy size={17} aria-hidden="true"/>Leaderboards<span className="lb-home-tag">New</span></button>
  <LeaderboardDialog open={open} onOpenChange={setOpen}/>
 </>;
}

/** "Post your score" card for the end of a Practice run or the Daily result. Hidden when unavailable or nothing new to post. */
export function SubmitScorePrompt({board,payload,score,extra=0,newBest=false,useDailyToken=false}:{board:Exclude<Board,'xp'>;payload:Record<string,unknown>;score:number;extra?:number;newBest?:boolean;useDailyToken?:boolean}){
 const available=useLeaderboardAvailable(),uid=useId();
 const [profile,setProfile]=useState<Profile|null>(()=>readProfile()),[busy,setBusy]=useState(false),[error,setError]=useState(''),[result,setResult]=useState<SubmitResult|null>(null),[open,setOpen]=useState(false);
 const [period]=useState(()=>currentPeriod(board,Date.now())),already=!!profile?.submitted[submittedKey(board,period)];
 const offer=available&&(result!==null||shouldPromptSubmit(profile?.submitted??{},board,period,{score,extra}));
 const post=useCallback(async(nickname?:string)=>{
  setBusy(true);setError('');
  try{
   let p=profile;if(!p){if(!nickname)return;p=await createProfile(nickname);setProfile(p);}
   const body:Record<string,unknown>={...payload};
   if(useDailyToken)try{body.dailyToken=localStorage.getItem(dailyPassKey)??'';}catch{body.dailyToken='';}
   const r=await submitScore(p,board,body);
   setProfile(rememberSubmission(p,board,r.period,{score:r.score,extra:r.extra}));setResult(r);
  }catch(e){setError(message(e,'Could not reach the leaderboard. Your score is still saved on this device.'));}
  finally{setBusy(false);}
 },[profile,payload,board,useDailyToken]);
 if(!available)return null;
 if(!offer)return already?<div className="lb-prompt lb-prompt-quiet"><button type="button" className="lb-btn lb-btn-ghost" onClick={()=>setOpen(true)}><Trophy size={16} aria-hidden="true"/>View leaderboard</button><LeaderboardDialog open={open} onOpenChange={setOpen} initialBoard={board}/></div>:null;
 return <section className="lb-prompt" aria-label="Post your score to the leaderboard">
  {result?<>
   <p className="lb-prompt-title" role="status"><Trophy size={18} aria-hidden="true"/>{result.improved?`Posted! You are #${result.rank} of ${result.total.toLocaleString('en-US')} ${board==='daily'?'today':'this week'}.`:`You already have a better score. You are #${result.rank}.`}</p>
   <button type="button" className="lb-btn" onClick={()=>setOpen(true)}>View leaderboard</button>
  </>:<>
   <p className="lb-prompt-title"><Trophy size={18} aria-hidden="true"/>{newBest?'New best! ':''}Submit your score</p>
   <p className="lb-hint">{board==='daily'?'Post today’s Daily result.':`Post ${formatScore(board,score)} to this week’s ${boardLabels[board].title} board.`}{profile?` As ${profile.nickname}.`:''}</p>
   {profile?<button type="button" className="lb-btn lb-btn-wide" disabled={busy} onClick={()=>void post()}>{busy?'Posting…':'Submit score'}</button>:<NicknameField idPrefix={uid} busy={busy} onSave={n=>void post(n)}/>}
   {error&&<p className="lb-error" role="alert">{error}</p>}
  </>}
  <LeaderboardDialog open={open} onOpenChange={setOpen} initialBoard={board}/>
 </section>;
}
