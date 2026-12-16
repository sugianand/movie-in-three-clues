import type {PassportResult} from './movie-night-passport.ts';
import {survivalTier} from './survival.ts';

/* Per-device progression: XP, levels, ranks and achievements. Pure and storage-agnostic; the
   browser wiring lives in progression-store.ts. Every award is keyed by an event id and each
   id is only ever counted once, so a refresh, a re-render or a second tab cannot double-award. */

export const progressionStorageKey='three-clues-progression-v1';
const MAX_EVENTS=400;

/* ---------- Levels and ranks ---------- */
export const maxLevel=25;
export const ranks=[
 {name:'Extra',from:1},
 {name:'Stand-in',from:4},
 {name:'Bit Part',from:7},
 {name:'Supporting',from:10},
 {name:'Lead',from:13},
 {name:'Headliner',from:16},
 {name:'Director',from:19},
 {name:'Auteur',from:22},
 {name:'Legend',from:25},
] as const;
/** Total XP needed to reach a level. Level 1 is 0; the curve is gentle early and steep late. */
export function xpForLevel(level:number):number{
 const l=Math.min(maxLevel,Math.max(1,Math.floor(level)));
 return l<=1?0:Math.round(60*Math.pow(l-1,1.75)/5)*5;
}
export function rankForLevel(level:number){
 let rank:(typeof ranks)[number]=ranks[0];
 for(const r of ranks)if(level>=r.from)rank=r;
 return rank;
}
export function levelForXp(xp:number):number{
 const total=Number.isFinite(xp)?Math.max(0,xp):0;
 let level=1;
 while(level<maxLevel&&total>=xpForLevel(level+1))level++;
 return level;
}
export type LevelInfo={level:number;rank:string;nextRank:string|null;xp:number;into:number;span:number;progress:number;max:boolean;nextLevelAt:number|null};
export function levelInfo(xp:number):LevelInfo{
 const total=Number.isFinite(xp)?Math.max(0,Math.floor(xp)):0,level=levelForXp(total),max=level>=maxLevel;
 const start=xpForLevel(level),end=max?start:xpForLevel(level+1),span=max?0:end-start,into=total-start;
 const rank=rankForLevel(level),nextRank=ranks.find(r=>r.from>level)?.name??null;
 return {level,rank:rank.name,nextRank,xp:total,into,span,progress:max?1:Math.min(1,into/span),max,nextLevelAt:max?null:end};
}

/* ---------- Events ---------- */
export type ProgressEvent=
 |{kind:'round';id:string;at:number;mode:'classic'|'blitz'|'survival';solvedOn:number;streak:number;tv:boolean;index?:number}
 |{kind:'run';id:string;at:number;mode:'classic'|'blitz'|'survival';rounds:number;solved:number;total:number;bestStreak:number}
 |{kind:'rewind';id:string;at:number;placed:number;daily:boolean;perfect:boolean}
 |{kind:'cap';id:string;at:number;hits:number;bestStreak:number}
 |{kind:'five';id:string;at:number;solves:number;points:number}
 |{kind:'scratch';id:string;at:number;hits:number;points:number;daily:boolean}
 |{kind:'string';id:string;at:number;groups:number;points:number;daily:boolean}
 |{kind:'sweep';id:string;at:number;stars:number;streak:number}
 |{kind:'faceoff';id:string;at:number;won:boolean;solves:number}
 |{kind:'main';id:string;at:number;players:number;titles:number}
 |{kind:'read';id:string;at:number;solves:number;points:number}
 |{kind:'box';id:string;at:number;nights:number;solves:number;won:boolean}
 |{kind:'cut';id:string;at:number;hits:number;clean:number;won:boolean}
 |{kind:'scroll';id:string;at:number;hits:number;streak:number}
 |{kind:'claw';id:string;at:number;hits:number;won:boolean}
 |{kind:'beat';id:string;at:number;solves:number;accuracy:number}
 |{kind:'fuse';id:string;at:number;solves:number;won:boolean}
 |{kind:'seen';id:string;at:number;rounds:number;solves:number}
 |{kind:'take';id:string;at:number;picks:number;hits:number}
 |{kind:'jump';id:string;at:number;hits:number;bosses:number}
 |{kind:'hop';id:string;at:number;found:boolean;points:number;friend:boolean}
 |{kind:'warm';id:string;at:number;found:boolean;points:number;friend:boolean}
 |{kind:'tic';id:string;at:number;hits:number;won:boolean}
 |{kind:'daily';id:string;at:number;score:number;streak:number}
 |{kind:'match';id:string;at:number;won:boolean;solves:number;firstClues:number;rounds:number;host:boolean;tv:boolean;elimination?:boolean};

const clueXp=[60,40,25];
const int=(n:unknown,max=1e9)=>typeof n==='number'&&Number.isFinite(n)&&n>0?Math.min(max,Math.floor(n)):0;

/** XP is more generous for earlier clues, wins and streaks. Never negative, never fractional. */
export function xpForEvent(event:ProgressEvent):number{
 switch(event.kind){
  case 'round':{
   const clue=int(event.solvedOn,3);
   if(!clue)return 5;
   const streakBonus=Math.min(Math.max(int(event.streak,99)-1,0),10)*4;
   // Survival: the deeper into the run (a tier every 5 titles), the bigger the bonus, capped at +40.
   const depthBonus=event.mode==='survival'?Math.min(survivalTier(int(event.index,9999)),8)*5:0;
   return clueXp[clue-1]+streakBonus+depthBonus;
  }
  case 'run':{
   const rounds=int(event.rounds,999),solved=Math.min(rounds,int(event.solved,999));
   if(!rounds)return 0;
   let xp=15;
   if(event.mode==='blitz')xp+=solved*5+Math.min(100,Math.floor(int(event.total)/50)*5);
   if(solved===rounds&&rounds>=5)xp+=50;
   return xp;
  }
  // Rewind: 12 XP a poster in the right spot (capped), plus the Daily Reel and clean-sweep bonuses.
  case 'rewind':return 10+int(event.placed,40)*12+(event.daily?40:0)+(event.perfect?50:0);
  // Cap or No Cap: a coin flip is right half the time, so a call pays less than a placed poster and streaks add the rest.
  case 'cap':return event.hits>0?10+int(event.hits,60)*5+int(event.bestStreak,20)*4:5;
  // Quick Five: a short home-screen run, so it tops out well under a Practice run.
  case 'five':return 5+int(event.solves,5)*5+Math.floor(int(event.points,1500)/100);
  // Scratch Off: winners pay by how much foil was left, plus a bonus for the daily roll.
  case 'scratch':return 10+int(event.hits,5)*10+Math.floor(int(event.points,3000)/50)+(event.daily?30:0);
  // Red String: every group found pays, and a clean board (1,000 points) adds another 50.
  case 'string':return 10+int(event.groups,4)*15+Math.floor(int(event.points,1000)/20)+(event.daily?30:0);
  // Daily Four: all four dailies in one day, plus 5 XP for each of the twelve stars.
  case 'sweep':return 100+int(event.stars,12)*5;
  // Face-Off: `won` is only set against the bot, so handing the phone over can't farm wins.
  case 'faceoff':return 15+int(event.solves,20)*8+(event.won?35:0);
  // Main Character: the whole crew shares one phone, so it pays for titles called across the table.
  case 'main':return event.titles>0?15+int(event.titles,40)*4+(event.players>1?10:0):5;
  // Left on Read: solves pay, and reading the plot early pays a bit more.
  case 'read':return 5+int(event.solves,8)*8+Math.floor(int(event.points,2400)/60);
  // Box Office: a full run is 18 titles, so nights cleared and solves both pay. A tour pays for its extra nights only.
  case 'box':return 5+int(event.nights,20)*12+int(event.solves,60)*4+(event.won?40:0);
  // Director's Cut: a full reel is about 50 posters in two minutes, so each one pays little and clean scenes pay the rest.
  case 'cut':return 5+int(event.hits,60)*2+int(event.clean,10)*6+(event.won?20:0);
  // Doomscroll: a typical feed is 25 to 45 right answers in two minutes.
  case 'scroll':return 5+int(event.hits,150)*3+int(event.streak,30)*2;
  // Claw Machine: a prize takes about ten seconds to work out and grab, and there are 24 of them.
  case 'claw':return 5+int(event.hits,24)*5+(event.won?30:0);
  // Tic Tac Show: pays for the squares this player ends up with. `won` is only set against the bot, same as Face-Off.
  case 'tic':return 8+int(event.hits,9)*7+(event.won?30:0);
  // Beat Drop: a track is eight titles in two or three minutes. Titles pay most, and playing in time pays the rest.
  case 'beat':return 5+int(event.solves,8)*8+Math.floor(int(event.accuracy,100)/4);
  // Short Fuse: pays per bomb passed on. On a shared phone that is an average player's share, and `won` is only set against the bots.
  case 'fuse':return 8+int(event.solves,16)*3+(event.won?30:0);
  // Never Seen It: a round takes a few minutes and the whole table shares one phone, so it pays for rounds played, plus a little for every faker caught.
  case 'seen':return 8+int(event.rounds,8)*8+int(event.solves,8)*4;
  // Hot Takes: there is no skill in having an opinion, so a bracket pays for the taps. Calling a friend's picks pays for the right ones too.
  case 'take':return 2+Math.floor(int(event.picks,31)/2)+int(event.hits,31);
  // Jump Cut: a cut is a few seconds long, so each one pays a little and the bosses pay more.
  case 'jump':return 3+int(event.hits,90)*2+int(event.bosses,10)*5;
  // Star Hop: a flight takes a minute or two. A hand-picked route pays a flat rate, because it can be as easy as two sequels.
  case 'hop':return event.found?event.friend?10:15+Math.floor(int(event.points,1500)/40):4;
  // Getting Warmer: a hunt takes two or three minutes. A movie a friend picked pays a flat rate, so links to yourself are not worth making.
  case 'warm':return event.found?event.friend?15:20+Math.floor(int(event.points,1000)/20):8;
  case 'daily':{
   const score=int(event.score,300),streakBonus=score>0?Math.min(int(event.streak,99),30)*5:0;
   return (score>=300?150:score>=200?110:score>=100?75:20)+streakBonus;
  }
  case 'match':{
   const rounds=int(event.rounds,99),solves=Math.min(int(event.solves,99),rounds||99),first=Math.min(int(event.firstClues,99),solves);
   let xp=40+solves*15+first*10;
   if(event.won)xp+=60;
   if(event.host)xp+=15;
   if(rounds>0&&solves===rounds)xp+=50;
   return xp;
  }
 }
}

/* ---------- State ---------- */
export type ProgressStats={
 rounds:number;solves:number;firstClueSolves:number;tvSolves:number;
 bestRunStreak:number;blitzRuns:number;bestBlitzSolved:number;bestSurvival:number;practiceRuns:number;
 dailyPlayed:number;dailySolved:number;daily300:number;bestDailyStreak:number;
 matches:number;wins:number;hosted:number;perfectGames:number;nightOwl:number;eliminationWins:number;
 sweeps:number;perfectSweeps:number;bestSweepStreak:number;
};
export type ProgressionState={v:1;xp:number;stats:ProgressStats;unlocked:Record<string,number>;events:string[]};
export const emptyStats=():ProgressStats=>({rounds:0,solves:0,firstClueSolves:0,tvSolves:0,bestRunStreak:0,blitzRuns:0,bestBlitzSolved:0,bestSurvival:0,practiceRuns:0,dailyPlayed:0,dailySolved:0,daily300:0,bestDailyStreak:0,matches:0,wins:0,hosted:0,perfectGames:0,nightOwl:0,eliminationWins:0,sweeps:0,perfectSweeps:0,bestSweepStreak:0});
export const emptyProgression=():ProgressionState=>({v:1,xp:0,stats:emptyStats(),unlocked:{},events:[]});

export function parseProgression(raw:unknown):ProgressionState{
 try{
  const data=typeof raw==='string'?JSON.parse(raw):raw;
  if(!data||typeof data!=='object')return emptyProgression();
  const d=data as {stats?:Record<string,unknown>;unlocked?:Record<string,unknown>;events?:unknown;xp?:unknown},stats=emptyStats();
  for(const key of Object.keys(stats) as (keyof ProgressStats)[])stats[key]=int(d.stats?.[key]);
  const unlocked:Record<string,number>={};
  if(d.unlocked&&typeof d.unlocked==='object')for(const a of achievements){const t=d.unlocked[a.id];if(typeof t==="number")unlocked[a.id]=t;}
  const events=Array.isArray(d.events)?[...new Set((d.events as unknown[]).filter((e):e is string=>typeof e==='string'&&e.length<=80))].slice(-MAX_EVENTS):[];
  return {v:1,xp:int(d.xp),stats,unlocked,events};
 }catch{return emptyProgression();}
}

/* ---------- Achievements ---------- */
export type Achievement={id:string;title:string;how:string;target:number;xp:number;progress:(s:ProgressStats)=>number};
export const achievements:readonly Achievement[]=[
 {id:'first-blood',title:'First Blood',how:'Make your first correct guess.',target:1,xp:25,progress:s=>s.solves},
 {id:'clue-1-sniper',title:'Clue 1 Sniper',how:'Guess 5 titles on the very first clue.',target:5,xp:50,progress:s=>s.firstClueSolves},
 {id:'one-shot-legend',title:'One-Shot Legend',how:'Guess 25 titles on the first clue.',target:25,xp:120,progress:s=>s.firstClueSolves},
 {id:'daily-3',title:'Daily Habit',how:'Reach a 3 day Daily Premiere streak.',target:3,xp:50,progress:s=>s.bestDailyStreak},
 {id:'daily-7',title:'Week of Premieres',how:'Reach a 7 day Daily Premiere streak.',target:7,xp:100,progress:s=>s.bestDailyStreak},
 {id:'daily-30',title:'Daily Devotee',how:'Reach a 30 day Daily Premiere streak.',target:30,xp:300,progress:s=>s.bestDailyStreak},
 {id:'daily-one-take',title:'One Take',how:'Solve a Daily Premiere on clue 1.',target:1,xp:60,progress:s=>s.daily300},
 {id:'blitz-10',title:'Blitz Brain',how:'Solve 10 or more titles in one Blitz run.',target:10,xp:100,progress:s=>s.bestBlitzSolved},
 {id:'last-one-standing',title:'Last One Standing',how:'Survive 20 or more titles in one Survival run.',target:20,xp:120,progress:s=>s.bestSurvival},
 {id:'binge-watcher',title:'Binge-watcher',how:'Guess a TV show.',target:1,xp:30,progress:s=>s.tvSolves},
 {id:'host-with-the-most',title:'Host with the Most',how:'Host a multiplayer match to the final scores.',target:1,xp:40,progress:s=>s.hosted},
 {id:'first-win',title:'Top of the Bill',how:'Win a multiplayer match.',target:1,xp:60,progress:s=>s.wins},
 {id:'champion',title:'Box Office Champ',how:'Win 5 multiplayer matches.',target:5,xp:150,progress:s=>s.wins},
 {id:'sole-survivor',title:'Sole Survivor',how:'Win an Elimination match.',target:1,xp:90,progress:s=>s.eliminationWins},
 {id:'squad-regular',title:'Squad Regular',how:'Finish 5 multiplayer matches.',target:5,xp:70,progress:s=>s.matches},
 {id:'perfect-game',title:'Perfect Game',how:'Solve every title in a run of 5+ rounds or a full match.',target:1,xp:100,progress:s=>s.perfectGames},
 {id:'on-fire',title:'On Fire',how:'Solve 8 titles in a row in Practice.',target:8,xp:80,progress:s=>s.bestRunStreak},
 {id:'night-owl',title:'Night Owl',how:'Finish a round between midnight and 5am.',target:1,xp:40,progress:s=>s.nightOwl},
 {id:'century',title:'Century',how:'Play 100 Practice rounds.',target:100,xp:150,progress:s=>s.rounds},
 {id:'clean-sweep',title:'Clean Sweep',how:'Finish all four dailies in one day.',target:1,xp:80,progress:s=>s.sweeps},
 {id:'sweep-7',title:'Full Reel Week',how:'Sweep the Daily Four 7 days in a row.',target:7,xp:200,progress:s=>s.bestSweepStreak},
 {id:'perfect-twelve',title:'Perfect Twelve',how:'Sweep the Daily Four with all 12 stars.',target:1,xp:250,progress:s=>s.perfectSweeps},
 {id:'rising-star',title:'Rising Star',how:'Reach level 10.',target:10,xp:100,progress:()=>0},
];
const levelAchievement='rising-star';
export function achievementProgress(a:Achievement,state:ProgressionState){
 const current=a.id===levelAchievement?levelForXp(state.xp):a.progress(state.stats);
 return {current:Math.min(current,a.target),target:a.target,unlocked:a.id in state.unlocked};
}

/* ---------- Applying an event ---------- */
export type Award={eventId:string;duplicate:boolean;xp:number;bonusXp:number;levelBefore:number;levelAfter:number;leveledUp:boolean;unlocked:Achievement[]};

export type AwardNotice={kind:'xp'|'level'|'achievement';title:string;detail:string;icon:string};
/** One pop-up per award, however much it unlocked, so a big finish never stacks cards over the result. */
export function awardNotice(award:Award):AwardNotice|null{
 const n=award.unlocked.length;
 if(award.leveledUp)return {kind:'level',icon:'level',title:'Level up!',detail:`Level ${award.levelAfter} · ${rankForLevel(award.levelAfter).name}${n?` · ${n} ${n===1?'achievement':'achievements'}`:''}`};
 if(n===1)return {kind:'achievement',icon:award.unlocked[0].id,title:'Achievement unlocked',detail:`${award.unlocked[0].title} · +${award.unlocked[0].xp} XP`};
 if(n)return {kind:'achievement',icon:award.unlocked[0].id,title:`${n} achievements`,detail:`${award.unlocked[0].title} and ${n-1} more · +${award.unlocked.reduce((sum,a)=>sum+a.xp,0)} XP`};
 return award.xp>0?{kind:'xp',icon:'xp',title:`+${award.xp} XP`,detail:''}:null;
}

function isNightOwl(at:number){const d=new Date(at);return Number.isFinite(d.getTime())&&d.getHours()<5;}

function updateStats(prev:ProgressStats,event:ProgressEvent):ProgressStats{
 const s={...prev};
 if(isNightOwl(event.at)&&event.kind!=='run')s.nightOwl=1;
 switch(event.kind){
  case 'round':{
   const clue=int(event.solvedOn,3);
   s.rounds++;
   if(clue){s.solves++;if(clue===1)s.firstClueSolves++;if(event.tv)s.tvSolves++;}
   s.bestRunStreak=Math.max(s.bestRunStreak,int(event.streak,9999));
   break;
  }
  case 'run':{
   const rounds=int(event.rounds,999),solved=Math.min(rounds,int(event.solved,999));
   if(!rounds)break;
   s.practiceRuns++;
   if(event.mode==='blitz'){s.blitzRuns++;s.bestBlitzSolved=Math.max(s.bestBlitzSolved,solved);}
   if(event.mode==='survival')s.bestSurvival=Math.max(s.bestSurvival,solved);
   if(solved===rounds&&rounds>=5)s.perfectGames++;
   s.bestRunStreak=Math.max(s.bestRunStreak,int(event.bestStreak,9999));
   break;
  }
  case 'daily':{
   const score=int(event.score,300);
   s.dailyPlayed++;
   if(score>0){s.dailySolved++;s.solves++;if(score>=300){s.daily300++;s.firstClueSolves++;}}
   s.bestDailyStreak=Math.max(s.bestDailyStreak,int(event.streak,9999));
   break;
  }
  case 'sweep':{
   s.sweeps++;if(int(event.stars,12)===12)s.perfectSweeps++;
   s.bestSweepStreak=Math.max(s.bestSweepStreak,int(event.streak,9999));
   break;
  }
  case 'match':{
   const rounds=int(event.rounds,99),solves=Math.min(int(event.solves,99),rounds||99),first=Math.min(int(event.firstClues,99),solves);
   s.matches++;
   if(event.won)s.wins++;
   if(event.won&&event.elimination)s.eliminationWins++;
   if(event.host)s.hosted++;
   s.solves+=solves;s.firstClueSolves+=first;
   if(event.tv&&solves>0)s.tvSolves++;
   if(rounds>0&&solves===rounds)s.perfectGames++;
   break;
  }
 }
 return s;
}

export function applyEvent(input:ProgressionState,event:ProgressEvent):{state:ProgressionState;award:Award}{
 const state=parseProgression(input),levelBefore=levelForXp(state.xp);
 const noop=(duplicate:boolean):Award=>({eventId:event.id,duplicate,xp:0,bonusXp:0,levelBefore,levelAfter:levelBefore,leveledUp:false,unlocked:[]});
 if(!event||typeof event.id!=='string'||!event.id||event.id.length>80)return {state,award:noop(false)};
 if(state.events.includes(event.id))return {state,award:noop(true)};
 const at=Number.isFinite(event.at)?event.at:Date.now();
 const stats=updateStats(state.stats,{...event,at});
 const next:ProgressionState={...state,xp:state.xp+xpForEvent(event),stats,unlocked:{...state.unlocked},events:[...state.events,event.id].slice(-MAX_EVENTS)};
 const baseXp=next.xp-state.xp,unlocked:Achievement[]=[];
 // Achievement bonus XP can itself reach a level goal, so settle until nothing new unlocks.
 for(let pass=0;pass<4;pass++){
  const fresh=achievements.filter(a=>!(a.id in next.unlocked)&&achievementProgress(a,next).current>=a.target);
  if(!fresh.length)break;
  for(const a of fresh){next.unlocked[a.id]=at||1;next.xp+=a.xp;unlocked.push(a);}
 }
 const levelAfter=levelForXp(next.xp);
 return {state:next,award:{eventId:event.id,duplicate:false,xp:next.xp-state.xp,bonusXp:next.xp-state.xp-baseXp,levelBefore,levelAfter,leveledUp:levelAfter>levelBefore,unlocked}};
}

/* ---------- Event builders ---------- */
/** Multiplayer final results to a match event. Spectators and unfinished rooms yield null. */
export function matchEventFromResult(result:PassportResult&{host?:string;settings?:{collection?:string}},at:number=Date.now()):ProgressEvent|null{
 if(result.status!=='finished'||result.me.spectator||!result.code)return null;
 const me=result.players.find(p=>p.id===result.me.id);if(!me)return null;
 const mine=result.recap.flatMap(r=>r.solvers.filter(s=>s.id?s.id===me.id:s.name===me.name));
 const won=result.winnerIds?.length?result.winnerIds.includes(me.id):result.matchMode==='teams'?result.winners.includes(result.teams.find(t=>t.id===result.me.team)?.name??''):result.winners.includes(me.name);
 const elimination=(result as {matchMode?:string}).matchMode==='elimination';
 const stamp=typeof result.roundStarted==='number'&&Number.isFinite(result.roundStarted)?Math.floor(result.roundStarted):`legacy:${result.seriesMatches}`;
 return {kind:'match',id:`m:${result.code}:${stamp}`,at,won,solves:mine.length,firstClues:mine.filter(s=>s.clue===1).length,rounds:elimination?result.recap.length:result.totalRounds,host:result.host===me.id,tv:result.settings?.collection==='shows',...(elimination?{elimination:true}:{})};
}
