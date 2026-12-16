'use client';
import {useMemo,useSyncExternalStore,type MouseEvent} from 'react';
import {Clapperboard} from 'lucide-react';
import {Mascot} from '@/components/mascot';
import {diaryKey,readDiary} from '@/lib/diary';
import {ecMinGames,ecTotal,makeFilm,roles} from '@/lib/end-credits';
import {parseProgression,progressionStorageKey} from '@/lib/progression';
import {progressionEventName} from '@/lib/progression-store';

const num=(n:number)=>n.toLocaleString('en-US');
const plain=(e:MouseEvent)=>!e.defaultPrevented&&e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey;
const readLog=()=>{try{return `${localStorage.getItem(progressionStorageKey)??''}\n${localStorage.getItem(diaryKey)??''}`;}catch{return '';}};
const watchLog=(cb:()=>void)=>{window.addEventListener(progressionEventName,cb);window.addEventListener('storage',cb);return()=>{window.removeEventListener(progressionEventName,cb);window.removeEventListener('storage',cb);};};

/** The home page strip for End Credits: only for people with some history. */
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
