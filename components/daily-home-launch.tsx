'use client';
import {useEffect,useRef,useState} from 'react';
import type {DailyView} from '@/lib/daily-types';
import {dailyHomeStatus} from '@/lib/daily-home';
import {dailyRequest} from '@/lib/daily-request';
import {createDailyClock} from '@/lib/daily-clock';

const passKey='three-clues-daily-pass';

export function DailyHomeLaunch({className,onOpen}:{className:string;onOpen:()=>void}){
 const [view,setView]=useState<DailyView|null>(null),[now,setNow]=useState(Date.now());
 const latest=useRef<DailyView|null>(null),clock=useRef<((elapsedNow:number)=>number)|null>(null);
 useEffect(()=>{
  let active=true,pending=false;
  async function refresh(){
   if(pending)return;
   let token='';try{token=localStorage.getItem(passKey)??'';}catch{return;}
   if(!/^[0-9a-f-]{36}$/i.test(token))return;
   pending=true;
   try{
    const next:DailyView=await dailyRequest({action:'state',token},8000);if(!active)return;
    const elapsedAt=performance.now();clock.current=createDailyClock(next.serverNow,Date.now(),elapsedAt);
    latest.current=next;setView(next);setNow(clock.current(elapsedAt));
   }catch{}finally{pending=false;}
  }
  const retry=()=>void refresh(),resume=()=>{if(document.visibilityState==='visible')retry();};
  retry();
  const timer=window.setInterval(()=>{
   if(document.visibilityState!=='visible'||!clock.current)return;
   const current=clock.current(performance.now());setNow(current);
   if(latest.current&&current>=latest.current.nextAt)void refresh();
  },30_000);
  window.addEventListener('online',retry);document.addEventListener('visibilitychange',resume);
  return()=>{active=false;window.clearInterval(timer);window.removeEventListener('online',retry);document.removeEventListener('visibilitychange',resume);};
 },[]);
 const status=view?dailyHomeStatus(view,view.nextAt,now):'Today’s movie is ready';
 return <button className={`${className} daily-home-launch`} onClick={onOpen}><span>Daily Premiere</span><small role="status">{status}</small></button>;
}
