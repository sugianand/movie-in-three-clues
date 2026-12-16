// Your best score on each channel of the home-screen TV, read from the saves the games already keep in this browser.
// Deliberately loose: a save that is missing, old or broken just means no best is shown. Nothing is written here.
import type {ChannelId} from './channels.ts';

/** Games that keep their best points under `bests`. Practice keeps its own shape, one best per mode and pool. */
const keys:Partial<Record<ChannelId,string>>={
 hop:'three-clues-hop-v1',beat:'three-clues-beat-v1',warm:'three-clues-warm-v1',claw:'three-clues-claw-v1',scroll:'three-clues-scroll-v1',cut:'three-clues-cut-v1',box:'three-clues-box-v1',
 read:'three-clues-read-v1',string:'three-clues-string-v1',scratch:'three-clues-scratch-v1',jump:'three-clues-jump-v1',cap:'three-clues-cap-v1',rewind:'three-clues-rewind-v1',practice:'three-clues-practice-v1',
};
export const bestKeys=Object.entries(keys) as [ChannelId,string][];
export type ChannelBests=Partial<Record<ChannelId,number>>;

const points=(v:unknown):number=>{
 const n=typeof v==='number'?v:v&&typeof v==='object'?(v as {score?:unknown}).score:0;
 return typeof n==='number'&&Number.isFinite(n)&&n>0?Math.floor(n):0;
};
const top=(group:unknown)=>group&&typeof group==='object'?Math.max(0,...Object.values(group).map(points)):0;
/** Practice saves mix pools with other fields, so only whole records count. */
const topRecord=(group:unknown)=>top(group&&typeof group==='object'?Object.values(group).filter(v=>v&&typeof v==='object'):null);

export function bestIn(id:ChannelId,raw:string|null|undefined):number{
 try{
  const d=JSON.parse(raw||'null');if(!d||typeof d!=='object')return 0;
  if(id!=='practice')return top(d.bests);
  return Math.max(topRecord(d),topRecord(d.blitz),topRecord(d.survival),...Object.values(d.peek&&typeof d.peek==='object'?d.peek:{}).map(topRecord));
 }catch{return 0;}
}
/** `raws` is the text of every save, in the order of `bestKeys`. */
export function channelBests(raws:readonly (string|null)[]):ChannelBests{
 const out:ChannelBests={};
 bestKeys.forEach(([id],i)=>{const n=bestIn(id,raws[i]);if(n)out[id]=n;});
 return out;
}
