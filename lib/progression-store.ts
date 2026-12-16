import {applyEvent,parseProgression,progressionStorageKey,type Award,type ProgressEvent,type ProgressionState} from './progression.ts';
import {diaryKey,readDiary,recordDiary} from './diary.ts';

export const progressionEventName='three-clues-progression';

export function readProgression(storage?:Pick<Storage,'getItem'>):ProgressionState{
 try{return parseProgression(storage?.getItem(progressionStorageKey)??null);}catch{return parseProgression(null);}
}
export function writeProgression(storage:Pick<Storage,'setItem'>|undefined,state:ProgressionState){
 try{storage?.setItem(progressionStorageKey,JSON.stringify(state));return true;}catch{return false;}
}
/** Storage-safe award: returns null (and never throws) when storage is blocked or the event was already counted. */
export function awardProgress(event:ProgressEvent,storage?:Pick<Storage,'getItem'|'setItem'>):Award|null{
 try{
  const store=storage??(typeof localStorage==='undefined'?undefined:localStorage);
  if(!store)return null;
  const before=readProgression(store),{state,award}=applyEvent(before,event);
  if(award.duplicate||!award.xp&&!award.unlocked.length)return null;
  // Read the diary before the new state is saved: a first diary is built from the log, which must not hold this event yet.
  const diary=readDiary(store,before);
  if(!writeProgression(store,state))return null;
  try{store.setItem(diaryKey,JSON.stringify(recordDiary(diary,event)));}catch{}
  if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent<Award>(progressionEventName,{detail:award}));
  return award;
 }catch{return null;}
}
