// Which screen a link opens, and how long the tune-in between two screens lasts. Pure rules only (no DOM, no clock).
import {channels,type ChannelId} from './channels.ts';

export type ScreenId=ChannelId|'credits'|'packs';
/** In the order they win when a link carries more than one. A room invite (`room=`) beats them all. */
const linked:readonly ScreenId[]=['daily','practice','rewind','cap','main','read','box','cut','credits','claw','hop','take','jump','fuse','seen','beat','warm','tic','scroll','packs','faceoff','scratch','string','rooms'];
const keyOf=(id:ScreenId)=>id==='rooms'?'play':id;
/** The link that opens a screen fresh. */
export const screenQuery=(id:ScreenId)=>`?${keyOf(id)}=1`;
export const screenName=(id:ScreenId)=>id==='credits'?'End Credits':id==='packs'?'Poster Packs':channels.find(c=>c.id===id)!.name;

/** Null for the home page, and for a room invite, which has its own path. */
export function screenFromSearch(search:string):ScreenId|null{
 const q=new URLSearchParams(search);
 return q.get('room')?.trim()?null:linked.find(id=>q.has(keyOf(id)))??null;
}
/**
 * Runs before first paint (inlined in app/layout.tsx). A link straight into a game shows "Tuning in" instead of a flash of the home page.
 * app/tune-in.css lifts the cover by itself after a while, so a script that never loads cannot leave anyone stuck behind it.
 */
export const tuneBootScript=`try{var q=new URLSearchParams(location.search);if(!(q.get('room')||'').trim()&&${JSON.stringify(linked.map(keyOf))}.some(function(k){return q.has(k)}))document.documentElement.dataset.tune='1';}catch(e){}`;

/** The shortest time the tune-in stays up, in ms. The second visit to a channel is quicker, a link has already waited, and reduced motion never waits. */
export const tuneMs=({calm,link,again}:{calm:boolean;link:boolean;again:boolean})=>calm||link?0:again?300:640;

/* ---------- Typing a channel number, like a remote ---------- */
export type Dial={typed:string;to:ChannelId|null;done:boolean};
/** Two digits finish a number. One digit waits for a second, and `dialNow` settles it when none comes. */
export function dial(typed:string,digit:string):Dial{
 const next=`${typed}${digit}`.slice(-2);
 return next.length<2?{typed:next,to:null,done:false}:dialNow(next);
}
export function dialNow(typed:string):Dial{
 const n=Number(typed);
 return {typed,to:/^\d{1,2}$/.test(typed)?channels[n-1]?.id??null:null,done:true};
}
