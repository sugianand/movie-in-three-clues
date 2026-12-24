'use client';
import {isRepeatedDailyGuess,dailyRepeatMessage} from '@/lib/daily-repeat';
import {dailySkipConfirmation} from '@/lib/daily-skip';
import {createDailyClock} from '@/lib/daily-clock';
import {shouldAutoOpenDaily} from '@/lib/daily-rollover';
import {DailyPerformance} from '@/components/daily-performance';
import {MovieTitleInput} from '@/components/movie-title-input';
import {useEffect,useRef,useState} from 'react';
import {ArrowRight,CalendarDays,Copy,Flame,Share2,Lock,LoaderCircle,Ticket} from 'lucide-react';
import {ShareCardButton} from '@/components/share-card-button';
import {dailyCardData} from '@/lib/share-card';
import {usePrimeJuice} from '@/components/juice';
import {DailyResult} from '@/components/daily-result';
import {juice} from '@/lib/juice';
import type {DailyView} from '@/lib/daily-types';
import {dailyDraftKey,readDailyDraft,sameDailyProgress,writeDailyDraft} from '@/lib/daily-draft';
import {dailyStreakStatus} from '@/lib/daily-streak';
import {dailyChallengeFromSearch,dailyChallengeLink,dailyChallengeReply,dailyChallengeState,type DailyChallenge} from '@/lib/daily-challenge';
import {dailyRequest} from '@/lib/daily-request';
import {dailyShareText} from '@/lib/daily-share';
import {cardFrameDelta} from '@/lib/stage-scroll';
import {DailyFourNext} from '@/components/daily-four';
import {notePremiere} from '@/lib/daily-four-store';
import {awardProgress} from '@/lib/progression-store';
import {SubmitScorePrompt} from '@/components/leaderboard';
import {AlertDialog,AlertDialogContent,AlertDialogHeader,AlertDialogTitle,AlertDialogDescription,AlertDialogFooter,AlertDialogCancel} from '@/components/ui/alert-dialog';
const passKey='three-clues-daily-pass';
function resultText(d:DailyView,received:DailyChallenge|null){const reply=received?dailyChallengeReply(received.target,d.score,received.date,d.date):'';return dailyShareText({number:d.number,score:d.score,marks:d.marks,streak:d.stats.streak},dailyChallengeLink(window.location.origin,d.score,d.date),reply);}
export function DailyPremiere({onBack}:{onBack:()=>void}){
 const [data,setData]=useState<DailyView|null>(null),[guess,setGuess]=useState(''),[revealOpen,setRevealOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[storageWarning,setStorageWarning]=useState(''),[shareFallback,setShareFallback]=useState(''),[now,setNow]=useState(Date.now()),[challengeLink,setChallengeLink]=useState<DailyChallenge|null>(null),[justFinished,setJustFinished]=useState(false);
 usePrimeJuice();
 const clock=useRef<((elapsedNow:number)=>number)|null>(null),rolloverDate=useRef('');
 const token=useRef(''),lock=useRef(false),latest=useRef<DailyView|null>(null),alive=useRef(true),field=useRef<HTMLInputElement>(null);
 async function request(action='state'){
  if(action==='guess'&&isRepeatedDailyGuess(guess,latest.current?.guesses)){setError(dailyRepeatMessage);return;}
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  const previous=latest.current;
  try{
   const next=await dailyRequest({action,token:token.current,date:previous?.date,version:previous?.version,guess});if(!alive.current)return;
   let restored='';
   if(!previous)try{restored=readDailyDraft(sessionStorage.getItem(dailyDraftKey(token.current)),next);}catch{}
   const elapsedAt=performance.now();clock.current=createDailyClock(next.serverNow,Date.now(),elapsedAt);setNow(clock.current(elapsedAt));
   const dateChanged=!!previous&&next.date!==previous.date;
   latest.current=next;setData(next);
   if(dateChanged)setJustFinished(false);else if(next.done&&previous&&!previous.done)setJustFinished(true);
   if(action==='guess'&&previous&&previous.date===next.date){if(next.done&&next.score>0)juice('correct',{points:next.score});else if(next.done||next.stage>previous.stage)juice('wrong');}
   if(next.done)awardProgress({kind:'daily',id:`d:${next.date}`,at:Date.now(),score:next.score,streak:next.stats.streak});
   notePremiere(next);
   // A background refresh must not erase typing; changed progress invalidates the draft.
   setGuess(value=>sameDailyProgress(previous,next)?value:restored);
   if(!sameDailyProgress(previous,next))setRevealOpen(false);
   if(dateChanged)setShareFallback('');
   setNotice(dateChanged?'Today’s new Daily Premiere is ready.':action==='guess'?(next.done?(next.score?'You got it! Your result is saved.':'That’s a wrap. Tomorrow is another movie.'):next.stage>previous!.stage?'Not quite. Here’s your next clue.':'Your progress is up to date.'):action==='skip'?(next.done?'Movie revealed. Your result is saved.':'Next clue revealed.'):restored?'Your unfinished guess is back. Review it, then tap Guess.':'');
  }catch(e){if(alive.current)setError(e instanceof Error?e.message:'Connection lost. Please try again.');}
  finally{lock.current=false;if(alive.current){setBusy(false);if(action!=='state')setTimeout(()=>field.current?.focus(),0);}}
 }
 useEffect(()=>{
  alive.current=true;
  setChallengeLink(dailyChallengeFromSearch(window.location.search));
  try{const saved=localStorage.getItem(passKey);token.current=saved&&/^[0-9a-f-]{36}$/i.test(saved)?saved:crypto.randomUUID();localStorage.setItem(passKey,token.current);}
  catch{token.current||=crypto.randomUUID();setStorageWarning('Browser storage is blocked. Your progress lasts while this screen stays open.');}
  void request();const timer=setInterval(()=>{if(clock.current)setNow(clock.current(performance.now()));},1000);
  const sync=()=>{if(document.visibilityState==='visible')void request();};document.addEventListener('visibilitychange',sync);
  return()=>{alive.current=false;clearInterval(timer);document.removeEventListener('visibilitychange',sync);};
 },[]);
 useEffect(()=>{
  if(!data||!shouldAutoOpenDaily(data.date,data.nextAt,now,rolloverDate.current,document.visibilityState==='visible'))return;
  rolloverDate.current=data.date;void request();
 },[data,now]);
 useEffect(()=>{
  if(!data||!token.current)return;
  try{const key=dailyDraftKey(token.current),draft=writeDailyDraft(data,guess);if(draft)sessionStorage.setItem(key,draft);else sessionStorage.removeItem(key);}catch{}
 },[data,guess]);
 // The answer must never appear off screen: once the last guess is in, bring the reveal up and move focus to it.
 useEffect(()=>{
  if(!justFinished)return;
  const title=document.querySelector<HTMLElement>('.daily-answer'),card=title?.closest<HTMLElement>('.daily-screen');if(!title||!card)return;
  const header=document.querySelector('.tc-header')?.getBoundingClientRect().bottom??0;
  title.focus({preventScroll:true});
  window.scrollTo({top:Math.max(0,window.scrollY+card.getBoundingClientRect().top-Math.max(0,header)-10),behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 },[justFinished]);
 // After a miss or skip on a small screen, keep the new clue and the guess box in view together.
 const stage=data&&!data.done?data.stage:0;
 useEffect(()=>{
  if(!stage||window.innerWidth>760)return;
  const id=setTimeout(()=>{
   const clue=document.querySelector('.daily-area .clue.active'),form=document.querySelector('.daily-area .daily-screen form');if(!clue||!form)return;
   const delta=cardFrameDelta({top:clue.getBoundingClientRect().top,bottom:form.getBoundingClientRect().bottom},Math.max(0,document.querySelector('.tc-header')?.getBoundingClientRect().bottom??0),window.visualViewport?.height??window.innerHeight);
   if(delta)window.scrollBy({top:delta,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  },60);
  return()=>clearTimeout(id);
 },[stage]);
 function attempt(i:number){const mark=data?.marks[i];if(!mark)return null;const label=mark==='hit'?'Correct':mark==='skip'?'Skipped':'Not quite';return <p className={`daily-attempt daily-attempt-${mark}`}><strong>{label}</strong>{data?.guesses?.[i]&&<span>{data.guesses[i]}</span>}</p>;}
 const skipConfirmation=dailySkipConfirmation(data?.stage??0);
 const repeatedGuess=isRepeatedDailyGuess(guess,data?.guesses);
 const expired=!!data&&now>=data.nextAt;
 async function copy(){if(!data)return;const text=resultText(data,challengeLink);try{await navigator.clipboard.writeText(text);setShareFallback('');setNotice('Spoiler-free result copied.');}catch{setShareFallback(text);setNotice('Copy your result below.');}}
 async function share(){if(!data)return;const text=resultText(data,challengeLink);try{if(navigator.share){await navigator.share({text});setNotice('Result shared.');}else{await navigator.clipboard.writeText(text);setNotice('Spoiler-free result copied.');}}catch(e){if(e instanceof Error&&e.name==='AbortError')return;setShareFallback(text);setNotice('Copy your result below.');}}
 const remaining=data?Math.max(0,Math.ceil((data.nextAt-now)/1000)):0;
 const countdown=`${String(Math.floor(remaining/3600)).padStart(2,'0')}:${String(Math.floor(remaining%3600/60)).padStart(2,'0')}:${String(remaining%60).padStart(2,'0')}`;
 const streakStatus=data?dailyStreakStatus({streak:data.stats.streak,done:data.done,score:data.score}):'';
 const challenge=!challengeLink||!data?null:dailyChallengeState(challengeLink.target,data.score,data.done,data.stage,challengeLink.date,data.date);
 return <section className="daily-area"><div className="daily-nav"><button className="text-button" onClick={onBack}>Back to movie night</button><span className="daily-badge"><CalendarDays size={16}/>ONE MOVIE. EVERY DAY.</span></div>
 <div className="daily-heading"><div><span className="eyebrow">YOUR DAILY DOSE OF CINEMA</span><h1>DAILY <em>PREMIERE.</em></h1></div><p>A fresh title. Three chances.<br/>The same mystery for everyone.</p></div>
 {challenge&&<div className={`daily-challenge daily-challenge-${challenge.outcome}`} role="status"><span>FRIEND CHALLENGE</span><strong>{challenge.headline}</strong><small>{challenge.detail}</small></div>}
 {storageWarning&&<p className="notice">{storageWarning}</p>}
 {!data?<div className="daily-screen"><LoaderCircle className="spin"/><p>Opening today’s envelope…</p>{error&&<p className="error" role="alert">{error}</p>}<button className="secondary" disabled={busy} onClick={()=>void request()}>Try again</button></div>:<div className="daily-grid"><div className="daily-screen"><div className="daily-topline"><span className="eyebrow">PREMIERE #{data.number}</span><span>{new Date(data.date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})}</span></div>
 {data.done?<DailyResult key={data.date} data={data} fresh={justFinished}><pre className="daily-grid-preview" aria-label="What gets shared">{resultText(data,challengeLink)}</pre><button className="primary wide" onClick={()=>void share()}><Share2 size={18}/>Share spoiler-free result</button><button type="button" className="daily-copy" onClick={()=>void copy()}><Copy size={16} aria-hidden="true"/>Copy text</button>{notice&&<p className="daily-feedback" role="status">{notice}</p>}{shareFallback&&<textarea className="daily-share-text" readOnly aria-label="Copyable daily result" value={shareFallback} onFocus={e=>e.target.select()}/>}{!expired&&<div className="daily-countdown"><span>Next premiere in</span><b>{countdown}</b><small>New movie at midnight UTC{data.score>0?` · come back for day ${data.stats.streak+1}`:' · start a new streak'}</small></div>}<DailyFourNext/><a className="daily-encore" href="?practice=1"><span><strong>Want one more?</strong><small>Practice solo: unlimited three-clue movies</small></span><ArrowRight size={20} aria-hidden="true"/></a>{data.score>0&&<SubmitScorePrompt board="daily" useDailyToken score={data.score} payload={{}}/>}<details className="daily-recap daily-image"><summary>Image card for stories</summary><ShareCardButton data={dailyCardData(data,data.stats.streak)} label="Share image card (1080×1350)"/></details><details className="daily-recap" open={!data.score}><summary>Revisit the three clues</summary>{data.clues.map((clue,i)=><div key={i}><p><b>0{i+1}</b>{clue}</p>{attempt(i)}</div>)}</details></DailyResult>:<>{data.stats.streak>0&&<p className="daily-stake"><span aria-hidden="true">🔥</span> <strong>{data.stats.streak} day streak on the line.</strong> Solve today to keep it.</p>}<h2 className="daily-question">What’s today’s movie?</h2><p className="daily-instructions">One guess per clue, no timer. A miss opens the next clue for fewer points.</p><div className="clues">{[0,1,2].map(i=><div key={i} className={`clue ${i>data.stage?'locked':i===data.stage?'active':''}`}><span className="clue-num">0{i+1}</span><div><span className="clue-points">{(3-i)*100} POINTS</span><p>{i<=data.stage?data.clues[i]:<><Lock size={14}/>Still under wraps</>}</p>{attempt(i)}</div></div>)}</div><span className="sr-only" aria-live="polite">Clue {data.stage+1}: {data.clues[data.stage]}</span><form onSubmit={e=>{e.preventDefault();void request('guess');}}><label htmlFor="daily-guess">Your movie title</label><div className="guess-row"><MovieTitleInput inputRef={field} id="daily-guess" value={guess} onChange={setGuess} placeholder="Trust your movie memory…" disabled={busy||expired}/><button className="primary" disabled={busy||expired||repeatedGuess||!guess.trim()}>{busy?'Checking…':'Guess'}</button></div></form>{repeatedGuess&&<p className="notice" role="status">{dailyRepeatMessage}</p>}<button className="text-button daily-skip" disabled={busy||expired} onClick={()=>setRevealOpen(true)}>{data.stage<2?`Skip to clue ${data.stage+2} · ${(2-data.stage)*100} pts`:'Give up and reveal movie'}</button></>}
 {!data.done&&<p className="daily-feedback" role="status">{notice}</p>}{error&&<div role="alert"><p className="error">{error}</p><button className="secondary" disabled={busy} onClick={()=>void request()}>Recover saved progress</button></div>}
 {(!data.done||expired)&&<div className="daily-reset">{expired?<button className="primary" disabled={busy} onClick={()=>void request()}>Play the new Daily Premiere</button>:<><CalendarDays size={17}/><span>Next premiere in <b>{countdown}</b><small>Resets at midnight UTC</small></span></>}</div>}</div>
 <aside className="daily-sidebar"><section className="daily-stats"><span className="eyebrow">YOUR BOX OFFICE</span><div className="daily-streak"><Flame size={27}/><strong>{data.stats.streak}</strong><span>day win streak</span><small role="status">{streakStatus}</small></div><div className="daily-stat-grid"><div><b>{data.stats.played}</b><span>Played</span></div><div><b>{data.stats.played?Math.round(data.stats.wins/data.stats.played*100):0}%</b><span>Win rate</span></div><div><b>{data.stats.bestStreak}</b><span>Best streak</span></div><div><b>{data.stats.points}</b><span>Total points</span></div></div><p className="quiet">Your daily stats follow this browser. No account needed.</p></section>{data.performance&&<DailyPerformance performance={data.performance}/>}<section className="daily-history"><span className="eyebrow">RECENT PREMIERES</span>{data.history.length?data.history.slice().reverse().map(row=><div className="daily-history-row" key={row.date}><span>{row.date.slice(5)}</span><span aria-label={row.marks.join(', ')}>{row.marks.map((m,i)=><i key={i} className={`history-${m}`}/>)}</span><b>{row.score} pts</b></div>):<p>Your first premiere starts here. Finish today’s movie to open your record.</p>}</section><div className="daily-party"><Ticket size={26}/><h2>Make it a movie night.</h2><p>Bring your friends for five rounds of room-code multiplayer.</p><button className="secondary wide" onClick={onBack}>Back to party play</button></div></aside></div>}
 <AlertDialog open={revealOpen} onOpenChange={open=>{if(!busy)setRevealOpen(open);}}><AlertDialogContent className="leave-dialog"><AlertDialogHeader><AlertDialogTitle>{skipConfirmation.title}</AlertDialogTitle><AlertDialogDescription>{skipConfirmation.description}</AlertDialogDescription></AlertDialogHeader>{error&&<p className="error" role="alert">{error}</p>}<AlertDialogFooter><AlertDialogCancel disabled={busy}>Keep guessing</AlertDialogCancel><button className="leave-confirm" disabled={busy||expired} onClick={()=>void request('skip')}>{busy?'Saving…':skipConfirmation.confirm}</button></AlertDialogFooter></AlertDialogContent></AlertDialog>
 </section>;
}
