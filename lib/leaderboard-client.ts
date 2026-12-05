import {isBoard,submittedKey,type Board,type SubmittedRecord} from './leaderboard.ts';

/* Browser side of the leaderboards. The backend is deployed separately from the Vercel frontend, so every call here
   must fail quietly: a missing, old or broken backend means "unavailable" and the UI simply does not render. */
export const profileKey='three-clues-leaderboard-v1';
export type Profile={playerId:string;token:string;nickname:string;submitted:SubmittedRecord};
export type BoardRow={rank:number;nickname:string;score:number;extra:number;you:boolean};
export type BoardData={board:Board;period:string;entries:BoardRow[];you:{rank:number;nickname:string;score:number;extra:number}|null;total:number};
export type SubmitResult={improved:boolean;rank:number;total:number;score:number;extra:number;nickname:string;period:string};

export function readProfile(storage?:Pick<Storage,'getItem'>):Profile|null{
 try{
  const s=storage??(typeof localStorage==='undefined'?undefined:localStorage);
  const data=JSON.parse(s?.getItem(profileKey)??'null');
  if(!data||typeof data.playerId!=='string'||typeof data.token!=='string'||typeof data.nickname!=='string')return null;
  const submitted:SubmittedRecord={};
  if(data.submitted&&typeof data.submitted==='object')for(const [k,v] of Object.entries(data.submitted as Record<string,{score?:unknown;extra?:unknown}>))if(v&&typeof v.score==='number'&&typeof v.extra==='number')submitted[k]={score:v.score,extra:v.extra};
  return {playerId:data.playerId,token:data.token,nickname:data.nickname,submitted};
 }catch{return null;}
}
export function writeProfile(profile:Profile,storage?:Pick<Storage,'setItem'>){
 try{(storage??localStorage).setItem(profileKey,JSON.stringify(profile));return true;}catch{return false;}
}
export function rememberSubmission(profile:Profile,board:Board,period:string,value:{score:number;extra:number}){
 const next:Profile={...profile,submitted:{...profile.submitted,[submittedKey(board,period)]:value}};
 // keep the record small: only the most recent 40 board/period pairs
 const keys=Object.keys(next.submitted);if(keys.length>40)for(const k of keys.slice(0,keys.length-40))delete next.submitted[k];
 writeProfile(next);return next;
}
const hex=(n:number)=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>b.toString(16).padStart(2,'0')).join('');

async function call<T>(url:string,init?:RequestInit,timeoutMs=8000):Promise<T>{
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
 try{
  const response=await fetch(url,{...init,cache:'no-store',signal:controller.signal});
  const raw=await response.text();let data:unknown=null;
  try{data=JSON.parse(raw);}catch{/* HTML 404 from an old backend */}
  if(!response.ok||!data||typeof data!=='object')throw new LeaderboardUnavailable(response.status,data&&typeof data==='object'&&typeof (data as {error?:unknown}).error==='string'?(data as {error:string}).error:'');
  return data as T;
 }catch(e){if(e instanceof LeaderboardUnavailable)throw e;throw new LeaderboardUnavailable(0,'');}
 finally{clearTimeout(timer);}
}
/** status 0 = network or timeout. 4xx with a message is a user-facing problem; anything else means "treat as unavailable". */
export class LeaderboardUnavailable extends Error{status:number;constructor(status:number,message:string){super(message||'Leaderboards are unavailable.');this.status=status;}
 get userFacing(){return this.status>=400&&this.status<500&&this.status!==404&&this.status!==405&&this.message!=='Leaderboards are unavailable.';}}

export const fetchBoard=(board:Board,playerId?:string)=>call<BoardData&{ok:boolean}>(`/api/leaderboard?board=${board}${playerId?`&playerId=${encodeURIComponent(playerId)}`:''}`).then(d=>{
 if(!d||!isBoard(d.board)||!Array.isArray(d.entries))throw new LeaderboardUnavailable(0,'');return d as BoardData;});
const post=<T,>(path:string,body:unknown)=>call<T>(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});

export async function createProfile(nickname:string):Promise<Profile>{
 const playerId=crypto.randomUUID(),token=hex(32);
 const res=await post<{nickname:string}>('/api/leaderboard/register',{playerId,token,nickname});
 const profile:Profile={playerId,token,nickname:res.nickname,submitted:{}};
 writeProfile(profile);return profile;
}
export const submitScore=(profile:Profile,board:Board,payload:Record<string,unknown>)=>post<SubmitResult>('/api/leaderboard/submit',{...payload,board,playerId:profile.playerId,token:profile.token});

/* Availability probe: once per page load, and a failure is remembered for 30 minutes so a backend that has no
   leaderboards does not get a request on every visit. */
const downKey='three-clues-leaderboard-down';
let probe:Promise<boolean>|null=null;
export function leaderboardAvailable():Promise<boolean>{
 if(typeof window==='undefined')return Promise.resolve(false);
 probe??=(async()=>{
  try{const t=Number(sessionStorage.getItem(downKey)||0);if(t&&Date.now()-t<30*60000)return false;}catch{}
  try{await fetchBoard('xp');return true;}
  catch{try{sessionStorage.setItem(downKey,String(Date.now()));}catch{}return false;}
 })();
 return probe;
}
