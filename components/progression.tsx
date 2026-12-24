'use client';
import {useCallback,useEffect,useMemo,useRef,useState,useSyncExternalStore,type ComponentType} from 'react';
import {createPortal} from 'react-dom';
import {Dialog} from 'radix-ui';
import {Award,CalendarCheck,Check,Clapperboard,Crosshair,Crown,Flame,Gem,Lock,Medal,Moon,Rocket,Sparkles,Star,Target,Ticket,Trophy,Tv,Users,X,Zap} from 'lucide-react';
import {achievements,awardNotice,achievementProgress,levelInfo,matchEventFromResult,parseProgression,progressionStorageKey,type Achievement,type Award as ProgressAward,type AwardNotice,type ProgressionState} from '@/lib/progression';
import {awardProgress,progressionEventName,readProgression} from '@/lib/progression-store';
import {packsEarned} from '@/lib/packs-earned';
import type {PassportResult} from '@/lib/movie-night-passport';

type Icon=ComponentType<{size?:number;'aria-hidden'?:boolean|'true'|'false'}>;
const icons:Record<string,Icon>={
 'first-blood':Crosshair,'clue-1-sniper':Target,'one-shot-legend':Gem,'daily-3':CalendarCheck,'daily-7':CalendarCheck,'daily-30':Crown,'daily-one-take':Zap,
 'blitz-10':Rocket,'binge-watcher':Tv,'host-with-the-most':Clapperboard,'first-win':Medal,'champion':Trophy,'squad-regular':Users,'perfect-game':Sparkles,
 'on-fire':Flame,'night-owl':Moon,'century':Award,'clean-sweep':Ticket,'sweep-7':CalendarCheck,'perfect-twelve':Gem,'rising-star':Star,
};
type Toast=AwardNotice&{id:number};
/** Awards can land back to back (last round, then the match), so keep two at most. */
const maxToasts=2;

function Ring({progress,level,size=44,stroke=4}:{progress:number;level:number;size?:number;stroke?:number}){
 const r=(size-stroke)/2,c=2*Math.PI*r;
 return <span className="pg-ring" style={{width:size,height:size}} aria-hidden="true">
  <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}><defs><linearGradient id={`pg-g${size}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--gz-c,#22d3ee)"/><stop offset=".55" stopColor="var(--gz-a,#3d63f5)"/><stop offset="1" stopColor="var(--gz-b,#a855f7)"/></linearGradient></defs>
   <circle className="pg-ring-track" cx={size/2} cy={size/2} r={r} strokeWidth={stroke} fill="none"/>
   <circle className="pg-ring-fill" cx={size/2} cy={size/2} r={r} strokeWidth={stroke} fill="none" stroke={`url(#pg-g${size})`} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c*(1-Math.max(0.02,progress))} transform={`rotate(-90 ${size/2} ${size/2})`}/>
  </svg><b>{level}</b></span>;
}

const noopSubscribe=()=>()=>{};
function readRaw(){try{return localStorage.getItem(progressionStorageKey);}catch{return null;}}
function subscribeProgress(cb:()=>void){
 const onStorage=(e:StorageEvent)=>{if(e.key===progressionStorageKey||e.key===null)cb();};
 window.addEventListener(progressionEventName,cb);window.addEventListener('storage',onStorage);
 return()=>{window.removeEventListener(progressionEventName,cb);window.removeEventListener('storage',onStorage);};
}
export function ProgressionHud(){
 const mounted=useSyncExternalStore(noopSubscribe,()=>true,()=>false),raw=useSyncExternalStore(subscribeProgress,readRaw,()=>null),state=useMemo<ProgressionState>(()=>parseProgression(raw),[raw]),[open,setOpen]=useState(false),[toasts,setToasts]=useState<Toast[]>([]);
 const seq=useRef(0),timers=useRef(new Map<number,ReturnType<typeof setTimeout>>());
 const dismiss=useCallback((id:number)=>{clearTimeout(timers.current.get(id));timers.current.delete(id);setToasts(t=>t.filter(x=>x.id!==id));},[]);
 const push=useCallback((notice:AwardNotice)=>{
  const id=++seq.current;
  setToasts(t=>[...t.filter(x=>x.kind!=='xp'),{...notice,id}].slice(-maxToasts));
  timers.current.set(id,setTimeout(()=>dismiss(id),notice.kind==='xp'?3200:notice.kind==='level'?7000:6000));
 },[dismiss]);
 useEffect(()=>{
  function onAward(e:Event){
   const award=(e as CustomEvent<ProgressAward>).detail;if(!award)return;
   const notice=awardNotice(award);if(!notice)return;
   let packs=0;try{packs=packsEarned(readProgression(localStorage).xp,award.xp);}catch{}
   const won=packs?`${packs===1?'Poster pack':`${packs} poster packs`} earned`:'';
   push(won?{...notice,detail:notice.detail?`${notice.detail} · ${won}`:won}:notice);
  }
  window.addEventListener(progressionEventName,onAward);
  const pending=timers.current;
  return()=>{window.removeEventListener(progressionEventName,onAward);pending.forEach(clearTimeout);pending.clear();};
 },[push]);
 const info=levelInfo(state.xp);
 return <>
  <Dialog.Root open={open} onOpenChange={setOpen}>
   <Dialog.Trigger asChild>
    <button type="button" className="pg-badge" aria-label={`Profile, level ${info.level} ${info.rank}`} title={`Level ${info.level} · ${info.rank}`}>
     <Ring progress={info.progress} level={info.level}/>
     <span className="pg-badge-rank" aria-hidden="true">{info.rank}</span>
    </button>
   </Dialog.Trigger>
   <Dialog.Portal>
    <Dialog.Overlay className="pg-overlay"/>
    <Dialog.Content className="pg-sheet" aria-describedby="pg-profile-desc">
     <ProfileBody state={state}/>
    </Dialog.Content>
   </Dialog.Portal>
  </Dialog.Root>
  {mounted&&createPortal(<div className="pg-toasts" role="region" aria-label="Progress notifications">
   <div aria-live="polite" aria-atomic="false" className="pg-toasts-live">
    {toasts.map(t=>{const Icon=t.icon==='xp'?Zap:t.icon==='level'?Star:icons[t.icon]??Award;
     return <div key={t.id} className={`pg-toast pg-toast-${t.kind}`}>
      <span className="pg-toast-icon" aria-hidden="true"><Icon size={t.kind==='xp'?16:22}/></span>
      <div className="pg-toast-copy"><strong>{t.title}</strong>{t.detail&&<span>{t.detail}</span>}</div>
      {t.kind!=='xp'&&<button type="button" className="pg-toast-view" onClick={()=>{dismiss(t.id);setOpen(true);}}>View</button>}
      <button type="button" className="pg-toast-close" aria-label={`Dismiss: ${t.title}`} onClick={()=>dismiss(t.id)}><X size={14} aria-hidden="true"/></button>
     </div>;})}
   </div>
  </div>,document.body)}
 </>;
}

function ProfileBody({state}:{state:ProgressionState}){
 const info=levelInfo(state.xp),s=state.stats;
 const unlocked=achievements.filter(a=>a.id in state.unlocked).length;
 const stats:[string,number][]=[['Rounds played',s.rounds],['Titles solved',s.solves],['Clue 1 solves',s.firstClueSolves],['Best streak',s.bestRunStreak],['Best Daily streak',s.bestDailyStreak],['Matches played',s.matches],['Matches won',s.wins],['Best Blitz run',s.bestBlitzSolved]];
 return <>
  <div className="pg-sheet-head">
   <Ring progress={info.progress} level={info.level} size={84} stroke={7}/>
   <div><span className="pg-eyebrow">YOUR PROFILE</span><Dialog.Title className="pg-rank">{info.rank}</Dialog.Title><p className="pg-level">Level {info.level} of 25 · {info.xp.toLocaleString()} XP</p></div>
   <Dialog.Close className="pg-close" aria-label="Close profile"><X size={20} aria-hidden="true"/></Dialog.Close>
  </div>
  <div className="pg-xp">
   <div className="pg-xp-bar" role="progressbar" aria-label="XP to next level" aria-valuemin={0} aria-valuemax={info.max?1:info.span} aria-valuenow={info.max?1:info.into}><span style={{width:`${Math.round(info.progress*100)}%`}}/></div>
   <p id="pg-profile-desc">{info.max?'Max level reached. You are a Legend.':`${(info.nextLevelAt!-info.xp).toLocaleString()} XP to level ${info.level+1}${info.nextRank&&levelInfo(info.nextLevelAt!).rank!==info.rank?` · new rank ${levelInfo(info.nextLevelAt!).rank}`:''}`}. Earn XP from every round, Daily, Blitz run and match; earlier clues pay more. Saved on this device.</p>
  </div>
  <dl className="pg-stats">{stats.map(([k,v])=><div key={k}><dd>{v.toLocaleString()}</dd><dt>{k}</dt></div>)}</dl>
  {/* A full page load on purpose: the profile opens from any screen, and the film lives at "/". */}
  {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
  <a className="pg-film" href="/?credits=1"><Clapperboard size={20} aria-hidden="true"/><span><strong>Roll my End Credits</strong>See which role your play gets you</span></a>
  <div className="pg-ach-head"><h3>Achievements</h3><b>{unlocked}/{achievements.length}</b></div>
  <ul className="pg-ach-grid" aria-label={`${unlocked} of ${achievements.length} achievements unlocked`}>{achievements.map(a=><AchievementCard key={a.id} a={a} state={state}/>)}</ul>
 </>;
}
function AchievementCard({a,state}:{a:Achievement;state:ProgressionState}){
 const p=achievementProgress(a,state),Icon=icons[a.id]??Award;
 return <li className={`pg-ach${p.unlocked?' is-unlocked':''}`}>
  <span className="pg-ach-icon" aria-hidden="true">{p.unlocked?<Icon size={20}/>:<Lock size={17}/>}</span>
  <div><strong>{a.title}</strong><p>{a.how}</p>
   {p.unlocked?<span className="pg-ach-state"><Check size={13} aria-hidden="true"/>Unlocked · +{a.xp} XP</span>
    :<span className="pg-ach-state">Locked · {p.current}/{p.target} · +{a.xp} XP</span>}
  </div>
 </li>;
}

/** Renders nothing; records a finished multiplayer match once per match id. */
export function ProgressionRecorder({result}:{result:PassportResult&{host?:string;settings?:{collection?:string}}}){
 useEffect(()=>{
  try{const event=matchEventFromResult(result);if(event)awardProgress(event);}catch{}
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[result.code,result.roundStarted,result.status]);
 return null;
}
