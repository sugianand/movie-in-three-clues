import {dfStorageKey,dfTotal,parseDfSave,dfFor,recordDf,type DfGame,type DfRaw,type DfSave} from './daily-four.ts';
import {awardProgress} from './progression-store.ts';
import {rewindStorageKey} from './rewind.ts';
import {scratchStorageKey} from './scratch.ts';
import {rsStorageKey} from './redstring-save.ts';

export const dfEventName='three-clues-daily-four';
export const dfKeys=[dfStorageKey,rewindStorageKey,scratchStorageKey,rsStorageKey] as const;
const read=(key:string)=>{try{return localStorage.getItem(key);}catch{return null;}};
export const readDfRaw=():DfRaw=>({reel:read(rewindStorageKey),scratch:read(scratchStorageKey),string:read(rsStorageKey)});
function write(save:DfSave){try{localStorage.setItem(dfStorageKey,JSON.stringify(save));}catch{}window.dispatchEvent(new Event(dfEventName));}

/** Call when a daily is finished (or its finished result is loaded again). Safe to repeat. */
export function noteDaily(game:DfGame,day:string,n:number){
 const r=recordDf(parseDfSave(read(dfStorageKey)),readDfRaw(),day,game,n);
 if(!r.changed)return;
 write(r.save);
 if(r.swept)awardProgress({kind:'sweep',id:`df:${day}`,at:Date.now(),stars:dfTotal(r.save.results),streak:r.save.streak.days});
}
/** The Premiere's progress lives on the server, so each reply updates the strip. */
export function notePremiere(view:{date:string;done:boolean;score:number;stage:number}){
 if(view.done){noteDaily('premiere',view.date,view.score);return;}
 const save=parseDfSave(read(dfStorageKey));
 if(save.day>view.date||(save.day===view.date?save.stage:0)===view.stage)return;
 write({...dfFor(save,view.date),stage:view.stage});
}
export function markDfSeen(day:string,games:DfGame[]){
 const save=parseDfSave(read(dfStorageKey));if(save.day>day)return;
 write({...dfFor(save,day),seen:games});
}
