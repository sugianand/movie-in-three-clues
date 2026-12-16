'use client';
import {createElement,useEffect,useState,type ComponentType} from 'react';
import type {ScreenId} from '@/lib/screens';

/* Every game is its own download, fetched when someone is about to open it. The home page used to carry them all. */
export type GameScreen=ComponentType<{onBack:()=>void}>;
const files:Partial<Record<ScreenId,()=>Promise<GameScreen>>>={
 daily:()=>import('@/components/daily-premiere').then(m=>m.DailyPremiere),
 practice:()=>import('@/components/solo-practice').then(m=>m.SoloPractice),
 rewind:()=>import('@/components/rewind-game').then(m=>m.RewindGame),
 cap:()=>import('@/components/cap-game').then(m=>m.CapGame),
 main:()=>import('@/components/main-character').then(m=>m.MainCharacterGame),
 read:()=>import('@/components/left-on-read').then(m=>m.LeftOnReadGame),
 box:()=>import('@/components/box-office').then(m=>m.BoxOfficeGame),
 cut:()=>import('@/components/directors-cut').then(m=>m.DirectorsCutGame),
 credits:()=>import('@/components/end-credits').then(m=>m.EndCredits),
 claw:()=>import('@/components/claw-machine').then(m=>m.ClawMachineGame),
 fuse:()=>import('@/components/short-fuse').then(m=>m.ShortFuse),
 take:()=>import('@/components/hot-takes').then(m=>m.HotTakes),
 jump:()=>import('@/components/jump-cut').then(m=>m.JumpCut),
 hop:()=>import('@/components/star-hop').then(m=>m.StarHop),
 seen:()=>import('@/components/never-seen').then(m=>m.NeverSeen),
 beat:()=>import('@/components/beat-drop').then(m=>m.BeatDrop),
 warm:()=>import('@/components/getting-warmer').then(m=>m.GettingWarmer),
 tic:()=>import('@/components/tic-tac-show').then(m=>m.TicTacShow),
 scroll:()=>import('@/components/doomscroll').then(m=>m.DoomscrollGame),
 packs:()=>import('@/components/poster-packs').then(m=>m.PosterPacks),
 faceoff:()=>import('@/components/faceoff-game').then(m=>m.FaceoffGame),
 scratch:()=>import('@/components/scratch-game').then(m=>m.ScratchGame),
 string:()=>import('@/components/redstring-game').then(m=>m.RedStringGame),
};
const ready=new Map<ScreenId,GameScreen>(),coming=new Map<ScreenId,Promise<void>>();

/** The game itself, once its code is here. Null for the home page and for rooms, which are part of the page. */
export const showScreen=(id:string,onBack:()=>void)=>{const Screen=ready.get(id as ScreenId);return Screen?createElement(Screen,{key:id,onBack}):null;};
export const screenReady=(id:ScreenId)=>!files[id]||ready.has(id);
/** Safe to call early and often: pointing at a channel is enough to start the download. A failed one can be asked for again. */
export function loadScreen(id:ScreenId):Promise<void>{
 const file=files[id];if(!file||ready.has(id))return Promise.resolve();
 let p=coming.get(id);
 if(!p){p=file().then(screen=>{ready.set(id,screen);}).finally(()=>coming.delete(id));coming.set(id,p);}
 return p;
}
export const warmScreen=(id:ScreenId)=>{loadScreen(id).catch(()=>{});};

/** A part of the home page that needs the movie bank, so it arrives just after the page does. `failed` lets it offer another try. */
export function useLate<P>(load:()=>Promise<ComponentType<P>>,when=true){
 const [Part,setPart]=useState<ComponentType<P>|null>(null),[failed,setFailed]=useState(false),[tries,setTries]=useState(0);
 useEffect(()=>{
  if(!when)return;let live=true;
  load().then(c=>{if(live)setPart(()=>c);}).catch(()=>{if(live)setFailed(true);});
  return()=>{live=false;};
 },[load,when,tries]);
 return {Part,failed,again:()=>{setFailed(false);setTries(n=>n+1);}};
}
