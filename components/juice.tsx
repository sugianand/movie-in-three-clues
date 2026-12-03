'use client';
import {useEffect,useRef,useState} from 'react';
import {countUpValue,streakLabel,streakTier} from '@/lib/juice-math';
import {juice,primeJuiceAudio} from '@/lib/juice';

/** Prime audio on the first gesture so async cues (daily, rooms) can play. */
export function usePrimeJuice(){useEffect(()=>{primeJuiceAudio();},[]);}

/** Counts from 0 up to `value` once on mount (and re-counts from the old value on change). Honors reduced motion. */
export function CountUp({value,duration=1100}:{value:number;duration?:number}){
 const [shown,setShown]=useState(value),from=useRef(0);
 useEffect(()=>{
  const start=from.current,reduce=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if(reduce||start===value){from.current=value;setShown(value);return;}
  setShown(start);let raf=0;const t0=performance.now();
  const step=(now:number)=>{const t=Math.min(1,(now-t0)/duration);setShown(countUpValue(start,value,t));if(t<1)raf=requestAnimationFrame(step);else from.current=value;};
  raf=requestAnimationFrame(step);
  return()=>{cancelAnimationFrame(raf);from.current=value;};
 },[value,duration]);
 return <span className="juice-count">{shown}</span>;
}

/** Flame badge that grows and glows with the streak. Decorative; the Streak stat carries the accessible value. */
export function StreakBadge({streak}:{streak:number}){
 const tier=streakTier(streak);
 return <div className="juice-streak-slot" aria-hidden="true">{tier>0&&<span key={streak} className="juice-streak" data-tier={tier}>🔥 {streakLabel(streak)}</span>}</div>;
}

/** Wraps a number so a change slides the new value in (text stays the plain number). */
export function Tick({value}:{value:number|string}){return <span key={String(value)} className="juice-tick">{value}</span>;}

type RoomShape={status:string;roundStarted:number;stage:number;winners:string[];me:{id:string;solved:boolean;attempt:number;gain:number;spectator:boolean};players:{id:string;name:string}[]};
/** Multiplayer feedback driven by state transitions only (never on first load or reconnect). */
export function useRoomJuice(game:RoomShape|null|undefined){
 const prev=useRef<RoomShape|null>(null);
 useEffect(()=>{primeJuiceAudio();},[]);
 useEffect(()=>{
  const p=prev.current;prev.current=game??null;
  if(!p||!game||game.me.spectator)return;
  if(p.status==='playing'&&game.status==='playing'&&p.roundStarted===game.roundStarted){
   if(!p.me.solved&&game.me.solved)juice('correct',{points:game.me.gain,sound:false});
   else if(!game.me.solved&&game.me.attempt!==p.me.attempt&&game.me.attempt===game.stage)juice('wrong');
  }
  if(p.status!=='finished'&&game.status==='finished'){
   const mine=game.players.find(x=>x.id===game.me.id)?.name;
   if(mine&&game.winners.includes(mine))juice('win');
  }
 },[game]);
}
