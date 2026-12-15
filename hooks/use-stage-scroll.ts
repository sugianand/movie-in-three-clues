import {useEffect,useRef} from 'react';
import {stageMoment,stageScrollDelta} from '@/lib/stage-scroll';

/** Brings a new round, reveal or result into view. Skips the first snapshot, so a refresh keeps its own scroll position. */
export function useStageScroll(game:{status:string;roundStarted:number}|null|undefined){
 const moment=stageMoment(game),loaded=!!game,previous=useRef<string|null>(null);
 useEffect(()=>{
  const before=previous.current;previous.current=loaded?moment:null;
  if(before===null||!moment||before===moment)return;
  const stage=document.querySelector('.game-grid .screen');if(!stage)return;
  const key=stage.querySelector('.guess-row,h1.answer')??stage;
  const delta=stageScrollDelta({top:stage.getBoundingClientRect().top,bottom:key.getBoundingClientRect().bottom},document.querySelector('.tc-header')?.getBoundingClientRect().bottom??0,window.innerHeight);
  if(delta)window.scrollBy({top:delta,behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 },[loaded,moment]);
}
