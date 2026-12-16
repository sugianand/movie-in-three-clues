// The channel TV on the home screen: which game is on which channel, what the guide shows, and how a surf slows down.
// Pure rules only (no DOM, no clock). What you have played comes from the progression log, so nothing new is stored.
import type {ProgressionState} from './progression.ts';

export type ChannelId='rooms'|'jump'|'take'|'hop'|'seen'|'fuse'|'beat'|'warm'|'tic'|'claw'|'scroll'|'cut'|'box'|'main'|'read'|'string'|'faceoff'|'scratch'|'cap'|'rewind'|'daily'|'practice';
export type ChannelGroup='all'|'solo'|'friends'|'daily';
export type Channel={id:ChannelId;name:string;tag:string;line:string;query:string;groups:readonly Exclude<ChannelGroup,'all'>[]};

/** In channel order. `id` is also the screen the home page opens, and `query` is its link. */
export const channels:readonly Channel[]=[
 {id:'rooms',name:'Movie Night',tag:'2 to 8 players',line:'Share a room code. Everyone races the same three clues.',query:'?play=1',groups:['friends']},
 {id:'jump',name:'Jump Cut',tag:'Tiny fast games',line:'One word, a few seconds, go. Then it cuts to the next one, faster.',query:'?jump=1',groups:['solo']},
 {id:'take',name:'Hot Takes',tag:'Pick a winner',line:'Two posters, one survives. Crown your winner, then dare a friend to call your picks.',query:'?take=1',groups:['solo','friends']},
 {id:'hop',name:'Star Hop',tag:'Race to a movie',line:'Start at one movie, finish at another. Hop through the stars they share.',query:'?hop=1',groups:['solo']},
 {id:'seen',name:'Never Seen It',tag:'Find the faker',line:'Everyone knows the movie except one of you. Ask around, then point.',query:'?seen=1',groups:['friends']},
 {id:'fuse',name:'Short Fuse',tag:'Pass the bomb',line:'One phone, one lit bomb. Tap a movie that fits, then pass it fast.',query:'?fuse=1',groups:['solo','friends']},
 {id:'beat',name:'Beat Drop',tag:'Play the music',line:'Tap the beat with four posters. Call the right one on the drop.',query:'?beat=1',groups:['solo']},
 {id:'warm',name:'Getting Warmer',tag:'Hot or cold',line:'A hidden movie on a heat camera. Guess anything, follow the temperature.',query:'?warm=1',groups:['solo']},
 {id:'tic',name:'Tic Tac Show',tag:'3 in a row',line:'Name a movie that fits the square to claim it. Play a bot, or text a friend your move.',query:'?tic=1',groups:['solo','friends']},
 {id:'claw',name:'Claw Machine',tag:'Grab the movie',line:'Three clues, nine capsules, one wobbly claw. Grab the right one.',query:'?claw=1',groups:['solo']},
 {id:'scroll',name:'Doomscroll',tag:'Endless feed',line:'Five-second puzzles on a dying battery. How late can you stay up?',query:'?scroll=1',groups:['solo']},
 {id:'cut',name:'Director’s Cut',tag:'Swipe to slice',line:'Posters fly. A rule drops. Slice only the ones that fit.',query:'?cut=1',groups:['solo']},
 {id:'box',name:'Box Office',tag:'Build a run',line:'Name titles, stack crew cards, blow past the target.',query:'?box=1',groups:['solo']},
 {id:'main',name:'Main Character',tag:'Party, one phone',line:'Phone on your forehead. Friends act it out. Tilt when you get it.',query:'?main=1',groups:['friends']},
 {id:'read',name:'Left on Read',tag:'Emoji plots',line:'A friend texts you a movie in emojis. Name it in three.',query:'?read=1',groups:['solo']},
 {id:'string',name:'Red String',tag:'Daily board',line:'16 posters, 4 secret links. Pin the four that share a star.',query:'?string=1',groups:['solo','daily']},
 {id:'faceoff',name:'Face-Off',tag:'2 on one phone',line:'One screen, split in two. First to tap it takes it.',query:'?faceoff=1',groups:['friends']},
 {id:'scratch',name:'Scratch Off',tag:'Daily roll',line:'Name the poster under the foil. Scratch less, win more.',query:'?scratch=1',groups:['solo','daily']},
 {id:'cap',name:'Cap or No Cap',tag:'60 seconds',line:'Real clue or a lie? Swipe to call it.',query:'?cap=1',groups:['solo']},
 {id:'rewind',name:'Rewind',tag:'Daily reel',line:'Which came out first? Build the timeline.',query:'?rewind=1',groups:['solo','daily']},
 {id:'daily',name:'Premiere',tag:'One a day',line:'One movie, three clues, the same for everyone today.',query:'?daily=1',groups:['solo','daily']},
 {id:'practice',name:'Solo Practice',tag:'Classic, Blitz, Survival',line:'Three clues a title, as many titles as you can take.',query:'?practice=1',groups:['solo']},
];
export const channelGroups:readonly {id:ChannelGroup;label:string}[]=[{id:'all',label:'All'},{id:'solo',label:'Solo'},{id:'friends',label:'With friends'},{id:'daily',label:'Daily'}];
/** The TV starts on the newest game. */
export const firstChannel:ChannelId='jump';

export const channelById=(id:ChannelId)=>channels.find(c=>c.id===id)!;
export const channelNumber=(id:ChannelId)=>String(channels.findIndex(c=>c.id===id)+1).padStart(2,'0');
export const channelsIn=(group:ChannelGroup)=>group==='all'?channels:channels.filter(c=>c.groups.includes(group));

/** The next (or previous) channel in the list, wrapping round. A channel outside the list starts it from the top. */
export function stepChannel(list:readonly Channel[],from:ChannelId,by:1|-1):ChannelId{
 const at=list.findIndex(c=>c.id===from);
 return at<0?list[0].id:list[(at+by+list.length)%list.length].id;
}

/** Progression ids start with a short code for the game that earned them. */
const prefixes:Record<string,ChannelId>={m:'rooms',jump:'jump',take:'take',hop:'hop',seen:'seen',fuse:'fuse',beat:'beat',warm:'warm',tic:'tic',claw:'claw',scroll:'scroll',cut:'cut',bo:'box',main:'main',read:'read',rs:'string',faceoff:'faceoff',so:'scratch',cap:'cap',rw:'rewind',d:'daily'};
export function channelOfEvent(id:string):ChannelId|null{
 const head=id.split(':')[0];
 if(Object.hasOwn(prefixes,head))return prefixes[head];
 return /^[pr]\d+$/.test(head)?'practice':null;
}
export type Watched={last:ChannelId|null;played:ReadonlySet<ChannelId>};
/** Which games this device has finished at least once, and the latest one. The log keeps 400 events, so the totals fill in older play. */
export function watchedFrom(state:Pick<ProgressionState,'events'|'stats'>):Watched{
 const played=new Set<ChannelId>();let last:ChannelId|null=null;
 for(const e of state.events){const c=channelOfEvent(e);if(c){played.add(c);last=c;}}
 if(state.stats.matches>0)played.add('rooms');
 if(state.stats.dailyPlayed>0)played.add('daily');
 if(state.stats.practiceRuns>0)played.add('practice');
 return {last,played};
}

export type SurfStop={id:ChannelId;wait:number};
export const surfMinStops=10;
/** However many channels there are, a surf is over in about this long, in ms. */
const surfMost=4300;
/**
 * A surf runs forward through the list and slows down until it lands. It never lands where it started,
 * and it lands on a game you have not played while there is one. `wait` is the pause before each flip, in ms.
 */
export function surfPlan(list:readonly Channel[],from:ChannelId,played:ReadonlySet<ChannelId>,rng:()=>number):SurfStop[]{
 const others=list.filter(c=>c.id!==from);if(!others.length)return [];
 const fresh=others.filter(c=>!played.has(c.id)),pool=fresh.length?fresh:others;
 const target=pool[Math.min(pool.length-1,Math.floor(rng()*pool.length))].id,ids:ChannelId[]=[];
 let at=from;
 do{at=stepChannel(list,at,1);ids.push(at);}while(ids.length<surfMinStops||at!==target);
 const waits=ids.map((_,i)=>70+330*Math.pow(i/(ids.length-1),3)),rush=Math.min(1,surfMost/waits.reduce((a,b)=>a+b,0));
 return ids.map((id,i)=>({id,wait:Math.round(waits[i]*rush)}));
}
