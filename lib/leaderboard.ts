/* Global leaderboards: pure rules shared by the Worker routes, the browser client and the tests.
   No I/O here. Everything is injectable (clock, rng) so it can be unit tested. */

export type Board='daily'|'blitz'|'survival'|'xp';
export const boards:readonly Board[]=['daily','blitz','survival','xp'];
export const boardLabels:Record<Board,{tab:string;title:string;unit:string;period:string}>={
 daily:{tab:'Daily Premiere',title:'Daily Premiere',unit:'pts',period:'Today'},
 blitz:{tab:'Blitz',title:'Practice Blitz',unit:'pts',period:'This week'},
 survival:{tab:'Survival',title:'Practice Survival',unit:'titles',period:'This week'},
 xp:{tab:'XP',title:'All-time XP',unit:'XP',period:'All time'},
};
export const isBoard=(v:unknown):v is Board=>typeof v==='string'&&(boards as readonly string[]).includes(v);

export const topSize=50;
export const maxSubmitsPerHour=30;
export const maxNewPlayersPerHour=300;

/* ---------- Periods (all UTC) ---------- */
const dayMs=86400000;
export const dayKey=(now:number)=>new Date(now).toISOString().slice(0,10);
/** ISO-8601 week key such as 2026-W49 (weeks start on Monday, UTC). */
export function weekKey(now:number){
 const d=new Date(Date.UTC(new Date(now).getUTCFullYear(),new Date(now).getUTCMonth(),new Date(now).getUTCDate()));
 const dow=d.getUTCDay()||7;d.setUTCDate(d.getUTCDate()+4-dow);
 const year=d.getUTCFullYear(),jan1=Date.UTC(year,0,1);
 return `${year}-W${String(Math.floor((d.getTime()-jan1)/dayMs/7)+1).padStart(2,'0')}`;
}
export function currentPeriod(board:Board,now:number){return board==='daily'?dayKey(now):board==='xp'?'all':weekKey(now);}
const periodPattern:Record<Board,RegExp>={daily:/^\d{4}-\d{2}-\d{2}$/,blitz:/^\d{4}-W\d{2}$/,survival:/^\d{4}-W\d{2}$/,xp:/^all$/};
/** Missing or "current" means the running period; anything else must be well formed for that board. */
export function resolvePeriod(board:Board,period:unknown,now:number):string|null{
 if(period===undefined||period===null||period===''||period==='current')return currentPeriod(board,now);
 return typeof period==='string'&&periodPattern[board].test(period)?period:null;
}

/* ---------- Nicknames ---------- */
export const nicknameMin=2,nicknameMax=16;
// Deliberately small: strong slurs and sexual/profane words. Matched after leetspeak and punctuation are removed.
const blocklist=['fuck','shit','bitch','cunt','pussy','whore','slut','nigg','fagg','retard','nazi','hitler','penis','vagina','asshole','bastard','porn'];
const leet:Record<string,string>={'0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','8':'b','@':'a','$':'s','!':'i','+':'t'};
export function nicknameKey(name:string){return name.toLowerCase().replace(/[01345678@$!+]/g,c=>leet[c]).replace(/[^\p{L}]/gu,'');}
export function hasBlockedWord(name:string){
 const key=nicknameKey(name),squeezed=key.replace(/(.)\1+/g,'$1');
 return blocklist.some(w=>key.includes(w)||squeezed.includes(w.replace(/(.)\1+/g,'$1')));
}
export type NicknameResult={ok:true;nickname:string}|{ok:false;error:string};
/** Trim, collapse spaces, then check length, characters and the blocklist. The unique tag is added separately. */
export function cleanNickname(input:unknown):NicknameResult{
 if(typeof input!=='string')return {ok:false,error:'Enter a nickname.'};
 const name=input.normalize('NFKC').replace(/\s+/g,' ').trim();
 if([...name].length<nicknameMin)return {ok:false,error:`Nicknames need at least ${nicknameMin} characters.`};
 if([...name].length>nicknameMax)return {ok:false,error:`Nicknames can be at most ${nicknameMax} characters.`};
 if(!/^[\p{L}\p{N}][\p{L}\p{N} _.\-]*$/u.test(name))return {ok:false,error:'Use letters, numbers, spaces, dots, dashes or underscores.'};
 if(!/[\p{L}\p{N}]{2}/u.test(name))return {ok:false,error:'Use at least two letters or numbers in a row.'};
 if(hasBlockedWord(name))return {ok:false,error:'Please pick a friendlier nickname.'};
 return {ok:true,nickname:name};
}
/** Nick -> Nick#4821. rng returns [0,1). */
export function withTag(nickname:string,rng:()=>number=Math.random){return `${nickname}#${String(1000+Math.floor(rng()*9000))}`;}

/* ---------- Identity ---------- */
export const playerIdPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const secretPattern=/^[0-9a-f]{32,128}$/i;
export const isPlayerId=(v:unknown):v is string=>typeof v==='string'&&playerIdPattern.test(v);
export const isSecret=(v:unknown):v is string=>typeof v==='string'&&secretPattern.test(v);
export async function sha256Hex(text:string){
 const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
 return Array.from(new Uint8Array(buf),b=>b.toString(16).padStart(2,'0')).join('');
}
export function timingSafeEqual(a:string,b:string){
 if(a.length!==b.length)return false;
 let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
 return diff===0;
}

/* ---------- Score validation (caps follow the game rules) ---------- */
export const blitzMaxSolved=60;            // 90 s run: at least 1.5 s per title is already superhuman
export const survivalMaxTitles=260;        // larger than the biggest practice pool (257 unique titles)
export const survivalTwoClueTier=3,survivalTierSize=5;
export const xpMax=1_000_000;
export const xpFirstSubmitMax=100_000;
export const xpPerHourMax=40_000;
const whole=(v:unknown,max:number)=>typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=max;
export type Scored={score:number;extra:number};
/** Highest points `titles` solved titles can be worth in Survival: from title 16 clue 3 is gone, so 200 at most. */
export function survivalMaxPoints(titles:number){
 const full=survivalTwoClueTier*survivalTierSize;
 return 300*Math.min(titles,full)+200*Math.max(0,titles-full);
}
/** Blitz: score = points (multiples of 100, 100-300 per solved title), extra = titles solved. */
export function validateBlitz(body:{score?:unknown;solved?:unknown}):Scored{
 const {score,solved}=body;
 if(!whole(solved,blitzMaxSolved)||!whole(score,300*blitzMaxSolved)||!solved)throw Error('That Blitz score is not possible.');
 if((score as number)%100!==0||(score as number)<100*(solved as number)||(score as number)>300*(solved as number))throw Error('That Blitz score is not possible.');
 return {score:score as number,extra:solved as number};
}
/** Survival: score = titles survived, extra = points. */
export function validateSurvival(body:{titles?:unknown;score?:unknown}):Scored{
 const {titles,score}=body;
 if(!whole(titles,survivalMaxTitles)||!titles||!whole(score,300*survivalMaxTitles))throw Error('That Survival score is not possible.');
 const t=titles as number,s=score as number;
 if(s%100!==0||s<100*t||s>survivalMaxPoints(t))throw Error('That Survival score is not possible.');
 return {score:t,extra:s};
}
/** XP: a total. Growth since the previous submit is limited by elapsed time. */
export function validateXp(body:{xp?:unknown},previous?:{xp:number;at:number}|null,now:number=Date.now()):Scored{
 const xp=body.xp;
 if(!whole(xp,xpMax)||!xp)throw Error('That XP total is not possible.');
 const allowed=previous?previous.xp+Math.max(2000,Math.ceil(Math.max(0,now-previous.at)/3600000*xpPerHourMax)):xpFirstSubmitMax;
 if((xp as number)>allowed)throw Error('That XP total grew faster than is possible.');
 return {score:xp as number,extra:0};
}
/** Daily is computed from the server-side session; this only maps a finished profile to an entry. */
export function dailyEntry(profile:{date:string;done:boolean;score:number;doneAt?:number}|null,today:string,now:number):(Scored&{at:number})|null{
 if(!profile||profile.date!==today||!profile.done||!(profile.score>0))return null;
 return {score:profile.score,extra:0,at:Math.min(now,typeof profile.doneAt==='number'?profile.doneAt:now)};
}

/* ---------- Ranking ---------- */
export type Entry={score:number;extra:number;at:number;id:string};
/** Negative when a ranks above b: higher score, then higher extra, then earlier, then id for a stable order. */
export function compareEntries(a:Entry,b:Entry){
 return b.score-a.score||b.extra-a.extra||a.at-b.at||(a.id<b.id?-1:a.id>b.id?1:0);
}
export function isImprovement(next:{score:number;extra:number},old:{score:number;extra:number}|null|undefined){
 return !old||next.score>old.score||(next.score===old.score&&next.extra>old.extra);
}
export function rankOf(entries:Entry[],id:string){
 const sorted=[...entries].sort(compareEntries),i=sorted.findIndex(e=>e.id===id);
 return i<0?null:i+1;
}

/* ---------- Rate limit (fixed hourly window per player) ---------- */
export type RateState={windowStart:number;count:number};
export function takeRateToken(state:RateState|null,now:number,limit:number=maxSubmitsPerHour):{allowed:boolean;next:RateState;retryAfterSec:number}{
 const hour=3600000;
 const fresh=!state||now-state.windowStart>=hour||now<state.windowStart;
 const cur=fresh?{windowStart:now,count:0}:state!;
 if(cur.count>=limit)return {allowed:false,next:cur,retryAfterSec:Math.max(1,Math.ceil((cur.windowStart+hour-now)/1000))};
 return {allowed:true,next:{windowStart:cur.windowStart,count:cur.count+1},retryAfterSec:0};
}

/* ---------- Browser-side record of what this device already submitted ---------- */
export type SubmittedRecord=Record<string,{score:number;extra:number}>;
export const submittedKey=(board:Board,period:string)=>`${board}:${period}`;
/** Offer the prompt when the run beats what this device last sent for the board and period. */
export function shouldPromptSubmit(record:SubmittedRecord,board:Board,period:string,next:{score:number;extra:number}){
 return next.score>0&&isImprovement(next,record[submittedKey(board,period)]);
}
export function formatScore(board:Board,score:number){return `${score.toLocaleString('en-US')} ${boardLabels[board].unit}`;}
