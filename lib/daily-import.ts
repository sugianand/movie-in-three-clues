import {dailyMovie,dailyStats,type DailyProfile} from './daily.ts';
import {movies} from './game.ts';
import type {DailyResult} from './daily-types.ts';

/* Rebuilds a Daily Premiere profile from the old backend's public `state` reply, so moving the API to a new
   database keeps every player's streak.

   That reply carries today's game, the last 7 results, the totals (played, wins, points, current and best
   streak) and a histogram of every score ever posted (performance.counts: 300/200/100/0). Today's game and
   the last 7 results are copied as they are. Older results are rebuilt from the histogram and laid out on
   the calendar so that every total, the histogram, the current streak and the best streak come out exactly
   the same. Only the dates and clue-by-clue marks of results older than the last 7 are approximations, and
   the game never shows those (the view only ever sends the last 7). */

const dayMs=86400000;
const datePattern=/^\d{4}-\d{2}-\d{2}$/;
const shift=(date:string,days:number)=>new Date(Date.parse(date+'T00:00:00Z')+days*dayMs).toISOString().slice(0,10);
const isCount=(v:unknown):v is number=>Number.isInteger(v)&&(v as number)>=0&&(v as number)<=100000;
const isScore=(v:unknown):v is number=>v===0||v===100||v===200||v===300;
const isMark=(v:unknown):v is DailyResult['marks'][number]=>v==='miss'||v==='skip'||v==='hit';
const isMarks=(v:unknown):v is DailyResult['marks']=>Array.isArray(v)&&v.length<=3&&v.every(isMark);
const bucket=(score:number)=>score===300?0:score===200?1:score===100?2:3;
const marksFor=(score:number):DailyResult['marks']=>score===300?['hit']:score===200?['miss','hit']:score===100?['miss','miss','hit']:['miss','miss','miss'];

type LegacyView={date:string;stage:number;done:boolean;score:number;guesses:(string|null)[];marks:DailyResult['marks'];answer:{title:string}|null;version:number;history:DailyResult[];stats:{played:number;wins:number;streak:number;bestStreak:number;points:number};counts:number[]|null};

/** Validates the untrusted reply. Anything unexpected means "nothing to import". */
export function parseLegacyDailyView(input:unknown):LegacyView|null{
 if(!input||typeof input!=='object')return null;
 const v=input as Record<string,unknown>,stats=v.stats as Record<string,unknown>|undefined;
 if(typeof v.date!=='string'||!datePattern.test(v.date)||Number.isNaN(Date.parse(v.date)))return null;
 if(!Number.isInteger(v.stage)||(v.stage as number)<0||(v.stage as number)>2||typeof v.done!=='boolean'||!isScore(v.score))return null;
 if(!isMarks(v.marks)||!Number.isInteger(v.version)||(v.version as number)<1)return null;
 const guesses=Array.isArray(v.guesses)?v.guesses:[];
 if(guesses.length>3||!guesses.every(g=>g===null||(typeof g==='string'&&g.length<=150)))return null;
 if(!Array.isArray(v.history)||v.history.length>31)return null;
 const history:DailyResult[]=[];
 for(const row of v.history as Record<string,unknown>[]){
  if(!row||typeof row.date!=='string'||!datePattern.test(row.date)||!isScore(row.score)||!isMarks(row.marks))return null;
  if(history.length&&history[history.length-1].date>=row.date)return null;
  history.push({date:row.date,score:row.score,marks:[...row.marks]});
 }
 if(!stats||!['played','wins','streak','bestStreak','points'].every(k=>isCount(stats[k])))return null;
 const perf=(v.performance as {counts?:unknown}|undefined)?.counts;
 const counts=Array.isArray(perf)&&perf.length===4&&perf.every(isCount)?perf as number[]:null;
 const answer=v.answer&&typeof v.answer==='object'&&typeof (v.answer as {title?:unknown}).title==='string'?{title:(v.answer as {title:string}).title}:null;
 return {date:v.date,stage:v.stage as number,done:v.done,score:v.score,guesses:v.marks.map((_,i)=>typeof guesses[i]==='string'?guesses[i] as string:null),marks:[...v.marks],answer,version:v.version as number,history,stats:stats as LegacyView['stats'],counts};
}

/** Scores of the results older than the visible ones: from the histogram, or (older backends) from the totals. */
function olderScores(view:LegacyView){
 const recent=[0,0,0,0];for(const row of view.history)recent[bucket(row.score)]++;
 const olderPlayed=view.stats.played-view.history.length;
 if(olderPlayed<=0)return [];
 const fromCounts=view.counts?view.counts.map((n,i)=>n-recent[i]):null;
 if(fromCounts&&fromCounts.every(n=>n>=0)&&fromCounts.reduce((a,b)=>a+b,0)===olderPlayed)return fromCounts.flatMap((n,i)=>Array<number>(n).fill([300,200,100,0][i]));
 const recentWins=view.history.filter(r=>r.score>0).length,recentPoints=view.history.reduce((n,r)=>n+r.score,0);
 const wins=Math.min(olderPlayed,Math.max(0,view.stats.wins-recentWins));
 const scores=Array<number>(wins).fill(100);let spare=Math.max(0,view.stats.points-recentPoints-wins*100);
 for(let i=0;spare>=100&&i<wins*2;i++){const k=i%wins;if(scores[k]<300){scores[k]+=100;spare-=100;}}
 return [...scores,...Array<number>(olderPlayed-wins).fill(0)];
}

/** Returns the profile to store (and the version the player's open page already holds), or null when there is nothing to keep. */
export function profileFromLegacyView(input:unknown,now=Date.now()):{profile:DailyProfile;version:number}|null{
 const view=parseLegacyDailyView(input);
 if(!view||(!view.stats.played&&!view.history.length&&!view.marks.length))return null;
 const known=view.answer&&movies.some(m=>m.title===view.answer!.title)?view.answer.title:dailyMovie(view.date).title;
 const recent=view.history.filter(r=>r.date<=view.date);
 const scores=olderScores({...view,history:recent});
 const wins=scores.filter(s=>s>0).sort((a,b)=>a-b);let losses=scores.length-wins.length;
 const older:DailyResult[]=[];
 let cursor=recent[0]?.date??view.date;
 const place=(score:number)=>{cursor=shift(cursor,-1);older.push({date:cursor,score,marks:marksFor(score)});};
 // A day with a miss, or no game at all, ends a run of wins.
 const separate=()=>{if(losses>0){losses--;place(0);}else cursor=shift(cursor,-1);};
 const sorted=()=>[...older].sort((a,b)=>a.date<b.date?-1:1);
 // 1. Lengthen the run of wins the visible results open with: always when that run is the current streak
 //    (so the streak survives the move), otherwise only if that is where the best streak must have been.
 let lead=0;
 while(lead<recent.length&&recent[lead].score>0&&(lead===0||shift(recent[lead-1].date,1)===recent[lead].date))lead++;
 const visible=dailyStats(recent,view.date);
 const extend=recent.length&&visible.streak===recent.length?view.stats.streak-lead
  :lead&&view.stats.bestStreak>visible.bestStreak&&view.stats.bestStreak-lead<=wins.length?view.stats.bestStreak-lead:0;
 for(let n=extend;n>0&&wins.length;n--)place(wins.pop()!);
 if(recent.length)separate();
 // 2. The best streak, if it is longer than anything laid out so far.
 const best=dailyStats([...sorted(),...recent],view.date).bestStreak;
 if(view.stats.bestStreak>best&&wins.length){for(let n=Math.min(view.stats.bestStreak,wins.length);n>0;n--)place(wins.pop()!);separate();}
 // 3. Everything else: single wins, each followed by a miss or an empty day, then the remaining misses.
 while(wins.length){place(wins.pop()!);separate();}
 while(losses>0){losses--;place(0);}
 const profile:DailyProfile={date:view.date,title:known,stage:view.stage,done:view.done,score:view.done?view.score:0,guesses:view.guesses,marks:view.marks,history:[...sorted(),...recent],...(view.done?{doneAt:now}:{})};
 return {profile,version:view.version};
}
