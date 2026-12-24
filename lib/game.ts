import popularAmerican from '../data/popular-american.json' with {type:'json'};
import {defaultSettings,parseSettings,collections,eras,teams,clueSeconds,roundCount,eliminationMinPlayers,eliminationMaxPlayers,type GameSettings} from './game-settings.ts';
import {movies} from './movie-bank.ts';
import {nearTitle,sameTitle,titleKey} from './title-match.ts';
import {isRevealReaction,revealReactionCounts,type RevealReaction} from './reveal-reactions.ts';
export {movies};
export const roundCountdownMs=3000;
const selectedAmerican=new Set(popularAmerican);
export const seriesGoal=3;
export const activeMovieIds=movies.flatMap((m,i)=>m.region==='indian'||m.region==='tv'||selectedAmerican.has(m.title)?[i]:[]);

export type TeamScore={id:string;name:string;score:number;members:number};
export type Player={out?:number;ready?:boolean;roundReady?:boolean;doubleUsed?:boolean;solvedStage?:number;solveMs?:number;speedBonus?:number;guesses?:string[];team?:string;id:string;token:string;name:string;score:number;solved:boolean;attempt:number;gain:number};
export type Spectator={id:string;token:string;name:string;joined:number};
export type MovieResult={title:string;plays:number;players:number;first:number;second:number;third:number;missed:number};
export type RoundRecap={round:number;title:string;solvers:{id?:string;name:string;clue:number;points:number;ms?:number}[];missed:string[];totals:{id?:string;name:string;score:number}[]};
export type FastestSolve={name:string;title:string;clue:number;points:number;ms:number};
export type RoundSpotlight={solved:number;players:number;fastest:{name:string;clue:number;points:number;ms:number}|null};
export type SeriesMatch={match:number;winners:string[]};
export type Room={eliminations?:{round:number;ids:string[]}[];code:string;created:number;host:string;status:'lobby'|'playing'|'reveal'|'finished';round:number;started:number;deck:number[];players:Player[];spectators?:Spectator[];version:number;seen?:number[];stats?:Record<string,MovieResult>;cycle?:number;settings?:GameSettings;notice?:string;teamNames?:Record<string,string>;matchMode?:string;recap?:RoundRecap[];seriesMatches?:number;seriesWins?:Record<string,number>;seriesPoints?:Record<string,number>;seriesSolves?:Record<string,number>;seriesFirstClues?:Record<string,number>;seriesFastest?:{name:string;ms:number};seriesHistory?:SeriesMatch[];seriesChampions?:string[];defendingChampions?:string[];defendingTitleStreak?:number;reactions?:Record<string,RevealReaction>;result?:{winners:string[];winnerIds?:string[];teams:TeamScore[];settings?:Pick<GameSettings,'difficulty'|'speedBonus'>}};
export function player(name:unknown,token=crypto.randomUUID()):Player{if(typeof name!=='string'||!name.trim()||name.trim().length>20)throw Error('Use a name between 1 and 20 characters.');return {id:crypto.randomUUID(),token,name:name.trim(),score:0,solved:false,attempt:-1,gain:0};}
export function newRoom(code:string,p:Player,now=Date.now()):Room{return {code,created:now,host:p.id,status:'lobby',round:0,started:0,deck:[],players:[p],version:0,seen:[],stats:{},cycle:1,settings:{...defaultSettings}};}
export function spectator(p:Player,now=Date.now()):Spectator{return {id:p.id,token:p.token,name:p.name,joined:now};}
export function stage(r:Room,now:number){return Math.min(2,Math.max(0,Math.floor((now-r.started)/(clueSeconds(r.settings)*1000))));}
export function speedBonus(r:Room,now:number){
 if(!r.settings?.speedBonus)return 0;
 const clueMs=clueSeconds(r.settings)*1000,elapsed=Math.max(0,(now-r.started)%clueMs),remaining=Math.max(0,clueMs-elapsed);
 return Math.max(5,Math.ceil(remaining/clueMs*10)*5);
}
export const isElimination=(r:Room)=>r.matchMode==='elimination';
export const alivePlayers=(r:Room)=>isElimination(r)?r.players.filter(p=>p.out===undefined):r.players;
/** Eliminate everyone tied for the lowest round score; if that would be everyone left, nobody goes. Idempotent per round. */
export function eliminate(r:Room){
 if(!isElimination(r))return;r.eliminations??=[];
 if(r.eliminations.some(e=>e.round===r.round))return;
 const alive=alivePlayers(r),low=Math.min(...alive.map(p=>p.solved?p.gain:Math.min(0,p.gain)));
 const bottom=alive.filter(p=>(p.solved?p.gain:Math.min(0,p.gain))===low);
 const ids=bottom.length===alive.length||alive.length<2?[]:bottom.map(p=>p.id);
 for(const p of r.players)if(ids.includes(p.id))p.out=r.round;
 r.eliminations.push({round:r.round,ids});
}
export function advance(r:Room,now:number){
 if(r.status!=='playing'||!(now-r.started>=clueSeconds(r.settings)*3000||alivePlayers(r).every(p=>p.solved)))return;
 r.status='reveal';r.stats??={};const movie=movies[r.deck[r.round]];
 const result=r.stats[movie.title]??{title:movie.title,plays:0,players:0,first:0,second:0,third:0,missed:0};
 result.plays++;result.players+=alivePlayers(r).length;
 for(const p of alivePlayers(r)){if(!p.solved)result.missed++;else if((p.solvedStage??p.attempt)===0)result.first++;else if((p.solvedStage??p.attempt)===1)result.second++;else result.third++;}
 r.stats[movie.title]=result;eliminate(r);
 r.recap??=[];
 if(!r.recap.some(row=>row.round===r.round)){
  const standings=r.matchMode==='teams'?teamScores(r):r.players;
  r.recap.push({round:r.round,title:movie.title,solvers:r.players.filter(p=>p.solved).sort((a,b)=>(a.solvedStage??a.attempt)-(b.solvedStage??b.attempt)||(a.solveMs??Infinity)-(b.solveMs??Infinity)||a.name.localeCompare(b.name)).map(p=>({id:p.id,name:p.name,clue:(p.solvedStage??p.attempt)+1,points:p.gain,...(p.solveMs===undefined?{}:{ms:p.solveMs})})),missed:r.players.filter(p=>!p.solved).map(p=>p.name),totals:standings.map(row=>({id:row.id,name:row.name,score:row.score}))});
 }
}
export function eligibleMovies(settings:GameSettings=defaultSettings){return activeMovieIds.map(i=>({m:movies[i],i})).filter(({m})=>(settings.collection==='mixed'?m.region!=='tv':m.region===(settings.collection==='shows'?'tv':settings.collection))&&(settings.era==='all'||(settings.era==='classic'?m.year<2010:m.year>=2010))).map(({i})=>i);}
export function chooseDeck(r:Room){
 const count=roundCount(r.settings);const pool=eligibleMovies(r.settings);if(pool.length<count)throw Error('Choose a collection with enough movies for this match.');
 // Older saved rooms have no history; at least preserve their last full deck.
 const seen=new Set(r.seen??r.deck);const previous=new Set(r.deck);const deck:number[]=[];
 r.cycle??=1;
 while(deck.length<count){
  let available=pool.filter(i=>!seen.has(i)&&!deck.includes(i));
  if(!available.length){for(const i of pool)seen.delete(i);r.cycle++;available=pool.filter(i=>!deck.includes(i));}
  // Avoid the previous match at a pool boundary when other movies are available.
  const fresher=available.filter(i=>!previous.has(i));if(fresher.length)available=fresher;
  const pick=available[crypto.getRandomValues(new Uint32Array(1))[0]%available.length];deck.push(pick);seen.add(pick);
 }
 r.seen=[...seen];r.deck=deck;
}
const titleKeys=new Map<typeof movies[number],ReturnType<typeof titleKey>[]>();
function keysFor(m:typeof movies[number]){
 let keys=titleKeys.get(m);
 if(!keys){keys=[m.title,...m.aliases].map(titleKey);titleKeys.set(m,keys);}
 return keys;
}
export function matches(guess:string,m:typeof movies[number]){
 // "Titanic (1997)" is right, but a year from a different film is not.
 const x=titleKey(guess.replace(/\s*\((\d{4})\)\s*$/,(suffix,year)=>Number(year)===m.year?'':suffix)),answers=keysFor(m);
 if(answers.some(answer=>sameTitle(x,answer)))return true;
 // An exact title for another film is never a typo for this one (Alien vs Aliens).
 if(movies.some(other=>other!==m&&keysFor(other).some(answer=>sameTitle(x,answer))))return false;
 return answers.some(answer=>nearTitle(x,answer));
}
export function assignTeams(r:Room){
 for(const p of r.players)if(!teams.some(t=>t.id===p.team))p.team=r.players.filter(x=>x.team==='purple').length<=r.players.filter(x=>x.team==='gold').length?'purple':'gold';
}
export function balanceTeams(r:Room){
 r.players.forEach((p,index)=>{p.team=teams[index%teams.length].id;});
}
function teamScores(r:Room,hidden=false):TeamScore[]{return teams.map(t=>({...t,name:r.teamNames?.[t.id]??t.name,members:r.players.filter(p=>p.team===t.id).length,score:r.players.filter(p=>p.team===t.id).reduce((n,p)=>n+p.score-(hidden?p.gain:0),0)}));}
function winners(r:Room){if(isElimination(r)){const a=alivePlayers(r),hi=Math.max(...a.map(p=>p.score));return (a.length===1?a:a.filter(p=>p.score===hi)).map(p=>p.name);}const rows=r.matchMode==='teams'?teamScores(r):r.players;return rows.filter(p=>p.score===Math.max(...rows.map(x=>x.score))).map(p=>p.name);}
function winningPlayerIds(r:Room){
 if(isElimination(r)){const a=alivePlayers(r),hi=Math.max(...a.map(p=>p.score));return (a.length===1?a:a.filter(p=>p.score===hi)).map(p=>p.id);}
 if(r.matchMode!=='teams'){const high=Math.max(...r.players.map(p=>p.score));return r.players.filter(p=>p.score===high).map(p=>p.id);}
 const scores=teamScores(r),high=Math.max(...scores.map(t=>t.score));const winningTeams=new Set(scores.filter(t=>t.score===high).map(t=>t.id));
 return r.players.filter(p=>p.team&&winningTeams.has(p.team)).map(p=>p.id);
}
function finishMatch(r:Room){
 const winningIds=winningPlayerIds(r),matchWinners=winners(r);r.status='finished';delete r.reactions;r.result={winners:matchWinners,winnerIds:[...winningIds],teams:teamScores(r),settings:{difficulty:r.settings?.difficulty??defaultSettings.difficulty,speedBonus:!!r.settings?.speedBonus}};r.seriesMatches=(r.seriesMatches??0)+1;r.seriesWins??={};
 for(const id of winningIds)r.seriesWins[id]=(r.seriesWins[id]??0)+1;
 r.seriesPoints??={};for(const player of r.players)r.seriesPoints[player.id]=(r.seriesPoints[player.id]??0)+player.score;
 r.seriesSolves??={};r.seriesFirstClues??={};
 for(const player of r.players){
  const solves=(r.recap??[]).flatMap(row=>row.solvers).filter(solver=>solver.id?solver.id===player.id:solver.name===player.name);
  r.seriesSolves[player.id]=(r.seriesSolves[player.id]??0)+solves.length;
  r.seriesFirstClues[player.id]=(r.seriesFirstClues[player.id]??0)+solves.filter(solver=>solver.clue===1).length;
  for(const solve of solves)if(solve.ms!==undefined&&(!r.seriesFastest||solve.ms<r.seriesFastest.ms))r.seriesFastest={name:player.name,ms:solve.ms};
 }
 r.seriesHistory??=[];r.seriesHistory.push({match:r.seriesMatches,winners:[...matchWinners]});
 const seriesHigh=Math.max(0,...Object.values(r.seriesWins));
 if(seriesHigh>=seriesGoal)r.seriesChampions=r.players.filter(player=>(r.seriesWins?.[player.id]??0)===seriesHigh).map(player=>player.name);
}
function hasSeriesChampion(r:Room){return Math.max(0,...Object.values(r.seriesWins??{}))>=seriesGoal;}
function seriesChampionNames(r:Room){
 if(r.seriesChampions?.length)return [...r.seriesChampions];
 const high=Math.max(0,...Object.values(r.seriesWins??{}));
 return high<seriesGoal?[]:r.players.filter(player=>(r.seriesWins?.[player.id]??0)===high).map(player=>player.name);
}
function championshipStreak(r:Room){
 const current=[...seriesChampionNames(r)].sort(),defending=[...(r.defendingChampions??[])].sort();
 if(!current.length)return 0;
 const retained=current.length===defending.length&&current.every((name,index)=>name===defending[index]);
 return retained?(r.defendingTitleStreak??1)+1:1;
}
export function comebackHighlight(recap:RoundRecap[]|undefined,winningNames:string[]){
 const first=recap?.[0];if(!first||!winningNames.length)return null;
 const ranked=[...first.totals].sort((a,b)=>b.score-a.score);
 const rank=(name:string)=>{const row=ranked.find(x=>x.name===name);return row?1+ranked.filter(x=>x.score>row.score).length:1;};
 const winner=[...winningNames].sort((a,b)=>rank(b)-rank(a))[0],start=rank(winner);
 return start>1?`${winner} climbed from ${start}${start===2?'nd':start===3?'rd':'th'} after round 1 to win.`:`${winner} led after round 1 and held on.`;
}
export function fastestSolve(recap:RoundRecap[]|undefined):FastestSolve|null{
 const solves:FastestSolve[]=[];
 for(const row of recap??[])for(const s of row.solvers)if(s.ms!==undefined)solves.push({name:s.name,title:row.title,clue:s.clue,points:s.points,ms:s.ms});
 return solves.sort((a,b)=>a.ms-b.ms||a.clue-b.clue||a.name.localeCompare(b.name))[0]??null;
}
export function roundSpotlight(r:Room):RoundSpotlight|null{
 if(r.status!=='reveal')return null;
 const row=r.recap?.find(item=>item.round===r.round);if(!row)return null;
 const fastest=row.solvers.filter(s=>s.ms!==undefined).sort((a,b)=>(a.ms??Infinity)-(b.ms??Infinity)||a.clue-b.clue||a.name.localeCompare(b.name))[0];
 return {solved:row.solvers.length,players:row.solvers.length+row.missed.length,fastest:fastest?{name:fastest.name,clue:fastest.clue,points:fastest.points,ms:fastest.ms!}:null};
}
export function promoteSpectators(r:Room){
 const waiting=r.spectators??[];let count=Math.min(waiting.length,Math.max(0,8-r.players.length));
 if((r.settings?.mode??'individual')==='teams'&&(r.players.length+count)%2)count--;
 if(count<1)return 0;
 for(const watcher of waiting.splice(0,count))r.players.push({id:watcher.id,token:watcher.token,name:watcher.name,score:0,solved:false,attempt:-1,gain:0});
 if(r.settings?.mode==='teams')assignTeams(r);return count;
}
export function leaveRoom(r:Room,token:string){
 const watcher=r.spectators?.find(p=>p.token===token);if(watcher){r.spectators=r.spectators!.filter(p=>p.id!==watcher.id);r.notice=`${watcher.name} stopped watching.`;return;}
 const p=r.players.find(p=>p.token===token);if(!p)throw Error('Player session not found.');
 const wasHost=p.id===r.host,wasRunning=r.status==='playing'||r.status==='reveal';
 const keepGoing=isElimination(r)&&wasRunning&&(p.out!==undefined||alivePlayers(r).length>2);
 r.players=r.players.filter(x=>x.id!==p.id);
 if(wasHost)r.host=r.players[0]?.id??'';
 if(keepGoing){r.notice=`${p.name} left the room.${wasHost&&r.players.length?` ${r.players[0].name} is now the host.`:''}`;return;}
 if(r.status!=='lobby'){
  r.status='lobby';r.round=0;r.started=0;delete r.result;delete r.matchMode;
  delete r.reactions;delete r.eliminations;
  r.players.forEach(x=>{delete x.out;x.score=0;x.gain=0;x.solved=false;x.attempt=-1;x.ready=false;x.roundReady=false;delete x.guesses;delete x.solveMs;delete x.speedBonus;});
 }
 r.notice=`${p.name} left the room.${wasRunning?' The match ended; get ready for a new game.':''}${wasHost&&r.players.length?` ${r.players[0].name} is now the host.`:''}`;
}
// The body is untrusted JSON; each action validates the fields it reads.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function act(r:Room,token:string,body:any,now=Date.now()){
 advance(r,now);const p=r.players.find(p=>p.token===token);if(!p){if(r.spectators?.some(p=>p.token===token))throw Error('Spectators can watch this match and will join the next one when a seat is available.');throw Error('Your player session is no longer available. Rejoin the room.');}
 // Older open tabs omit this stamp; current clients bind actions to one round instance.
 if((body.action==='guess'||body.action==='next'||body.action==='round-ready'||body.action==='react')&&body.roundStarted!==undefined&&body.roundStarted!==r.started)throw Error('That action belongs to an earlier round. Try again in the current round.');
 if(body.action==='ready'){
  if(r.status!=='lobby'&&r.status!=='finished')throw Error('Readiness opens in the lobby or after the final reveal.');
  if(r.status==='finished'&&hasSeriesChampion(r))throw Error('This Movie Night Series is complete. Start a new series before readying up.');
  if(typeof body.ready!=='boolean')throw Error('Choose a valid rematch status.');
  p.ready=body.ready;return;
 }
 if(body.action==='reset-series'){
  if(p.id!==r.host)throw Error('Only the host can start a new series.');
  if(r.status!=='lobby'&&r.status!=='finished')throw Error('A new series can only start before or between games.');
  const champions=seriesChampionNames(r);if(champions.length){r.defendingTitleStreak=championshipStreak(r);r.defendingChampions=champions;}
  r.seriesMatches=0;r.seriesWins={};r.seriesPoints={};r.seriesSolves={};r.seriesFirstClues={};delete r.seriesFastest;delete r.seriesChampions;r.seriesHistory=[];r.players.forEach(player=>player.ready=false);
  r.notice=`${p.name} started a new Movie Night Series.`;return;
 }
 if(body.action==='transfer-host'){
  if(p.id!==r.host)throw Error('Only the host can pass hosting.');
  if(r.status!=='lobby'&&r.status!=='finished')throw Error('Hosting can only change before or between games.');
  if(typeof body.playerId!=='string'||body.playerId===p.id)throw Error('Choose another active player to host.');
  const nextHost=r.players.find(player=>player.id===body.playerId);
  if(!nextHost)throw Error('Choose another active player to host.');
  r.host=nextHost.id;r.notice=`${nextHost.name} is now the host.`;return;
 }
 if(body.action==='remove-player'){
  if(p.id!==r.host)throw Error('Only the host can remove a player.');
  if(r.status!=='lobby'&&r.status!=='finished')throw Error('Players can only be removed before or between games.');
  if(typeof body.playerId!=='string'||body.playerId===p.id)throw Error('Choose another active player to remove.');
  const target=r.players.find(player=>player.id===body.playerId);
  if(!target)throw Error('Choose another active player to remove.');
  r.players=r.players.filter(player=>player.id!==target.id);r.notice=`${target.name} was removed by the host.`;return;
 }
 if(body.action==='balance-teams'){
  if(p.id!==r.host)throw Error('Only the host can balance teams.');
  if(r.status!=='lobby'&&r.status!=='finished')throw Error('Teams can only be balanced before or between games.');
  if(r.settings?.mode!=='teams')throw Error('Switch to Teams before balancing players.');
  if(r.players.length<2||r.players.length%2)throw Error('Balancing needs an even number of active players. Invite one more player.');
  balanceTeams(r);r.players.forEach(x=>x.ready=false);
  const size=r.players.length/2;r.notice=`${p.name} balanced the teams ${size}–${size}.`;return;
 }
 if(body.action==='round-ready'){
  if(r.status!=='reveal')throw Error('Round readiness opens after the answer is revealed.');
  if(body.round!==r.round||body.roundStarted!==r.started)throw Error('That ready signal belongs to an earlier round.');
  if(typeof body.ready!=='boolean')throw Error('Choose a valid round readiness status.');
  p.roundReady=body.ready;return;
 }
 if(body.action==='react'){
  if(r.status!=='reveal')throw Error('Reactions open after the answer is revealed.');
  if(body.round!==r.round||body.roundStarted!==r.started)throw Error('That reaction belongs to an earlier round.');
  if(!isRevealReaction(body.reaction))throw Error('Choose a valid reaction.');
  r.reactions??={};r.reactions[p.id]=body.reaction;return;
 }
 if(body.action==='rename-team'){
  if(r.status!=='lobby'&&r.status!=='finished')throw Error('Team names are locked during a game.');
  if(r.settings?.mode!=='teams'||!teams.some(t=>t.id===p.team))throw Error('Join a team before naming it.');
  if(typeof body.name!=='string')throw Error('Enter a team name.');
  const name=body.name.trim().replace(/\s+/g,' ');
  if(!name||name.length>24)throw Error('Use a team name between 1 and 24 characters.');
  if(teams.some(t=>t.id!==p.team&&(r.teamNames?.[t.id]??t.name).toLowerCase()===name.toLowerCase()))throw Error('The other team already has that name. Choose a different one.');
  r.teamNames??={};r.teamNames[p.team!]=name;return;
 }
 if(body.action==='team'){
  if(r.status!=='lobby'&&r.status!=='finished')throw Error('Teams are locked during a game.');
  if(r.settings?.mode!=='teams'||!teams.some(t=>t.id===body.team))throw Error('Choose a valid team in team mode.');
  p.team=body.team;p.ready=false;if(r.status==='finished')r.players.forEach(x=>x.ready=false);return;
 }
 if(body.action==='settings'){
  if(p.id!==r.host)throw Error('Only the host can change the settings.');
  if(r.status!=='lobby'&&r.status!=='finished')throw Error('Settings can only change before or between games.');
  const settings=parseSettings(body.settings);if(eligibleMovies(settings).length<5)throw Error('Choose a collection with enough movies for this match.');r.settings=settings;if(settings.mode==='teams')assignTeams(r);r.players.forEach(x=>x.ready=false);return;
 }
 if(body.action==='start'||body.action==='next'||body.action==='replay'){
  if(p.id!==r.host)throw Error('Only the host can do that.');
  if(body.countdown!==undefined&&typeof body.countdown!=='boolean')throw Error('Choose a valid countdown option.');
  if(body.action==='start'||body.action==='replay'){
   if(r.status!==(body.action==='start'?'lobby':'finished'))throw Error('The game has already moved on.');
   if(hasSeriesChampion(r))throw Error('Start a new Movie Night Series before playing another match.');
   promoteSpectators(r);if(r.players.length<2)throw Error('At least two players are needed.');
   if(r.settings?.mode==='teams'){assignTeams(r);const counts=teamScores(r).map(t=>t.members);if(!counts[0]||counts[0]!==counts[1])throw Error('Team play needs two equally sized teams (2, 4, 6 or 8 players). Choose your teams before starting.');}
   if(r.settings?.mode==='elimination'&&(r.players.length<eliminationMinPlayers||r.players.length>eliminationMaxPlayers))throw Error(`Elimination needs ${eliminationMinPlayers}-${eliminationMaxPlayers} players.`);
   r.matchMode=r.settings?.mode??'individual';delete r.eliminations;r.players.forEach(x=>{delete x.out;});delete r.notice;delete r.result;delete r.reactions;r.recap=[];chooseDeck(r);r.round=0;r.players.forEach(p=>{p.score=0;p.doubleUsed=false;p.ready=false;});
  }else {if(r.status!=='reveal'||body.round!==r.round)throw Error('Wait for the round to finish.');if(r.round===r.deck.length-1||(isElimination(r)&&alivePlayers(r).length<2)){finishMatch(r);return;}r.round++;}
  delete r.reactions;r.status='playing';r.started=now+(body.countdown?roundCountdownMs:0);r.players.forEach(p=>{p.solved=false;p.attempt=-1;p.gain=0;p.guesses=[];p.roundReady=false;delete p.solvedStage;delete p.solveMs;delete p.speedBonus;});
 }else if(body.action==='guess'){
  if(r.status!=='playing')throw Error('This round has ended.');if(now<r.started)throw Error('Wait for the opening countdown to finish.');const s=stage(r,now);if(body.round!==r.round||body.stage!==s)throw Error('A new clue has appeared. Read it and submit again.');
  if(p.out!==undefined)throw Error('You have been eliminated. Watch the rest of the match from the stands.');
  if(p.solved)throw Error('You already got this movie.');if(p.attempt===s)throw Error('You have used this guess. Wait for the next clue.');
  if(typeof body.guess!=='string'||!body.guess.trim()||body.guess.length>150)throw Error('Enter a movie title.');
  if(body.doubleDown!==undefined&&typeof body.doubleDown!=='boolean')throw Error('Choose a valid Double Down option.');
  if(body.doubleDown&&p.doubleUsed)throw Error('Double Down has already been used this match.');
  const guessKey=titleKey(body.guess);if(p.guesses?.some(guess=>guess===body.guess.trim()||sameTitle(titleKey(guess),guessKey)))throw Error('You already tried that title this round. Choose a different guess.');
  p.attempt=s;p.guesses??=[];p.guesses.push(body.guess.trim());if(body.doubleDown)p.doubleUsed=true;
  if(matches(body.guess,movies[r.deck[r.round]])){p.solved=true;p.solvedStage=s;p.solveMs=Math.max(0,now-(r.started+s*clueSeconds(r.settings)*1000));p.speedBonus=speedBonus(r,now);const points=(3-s)*100*(body.doubleDown?2:1)+p.speedBonus;p.gain+=points;p.score+=points;}else if(body.doubleDown){p.gain-=100;p.score-=100;}advance(r,now);
 }else throw Error('Unknown action.');
}
export type RevealSolver={id:string;name:string;clue:number;ms?:number};
/** Who got the title that was just revealed: earliest clue first, then fastest within the clue. */
function revealSolvers(r:Room):RevealSolver[]{
 return r.players.filter(p=>p.solved).map(p=>({id:p.id,name:p.name,clue:(p.solvedStage??p.attempt)+1,...(p.solveMs===undefined?{}:{ms:p.solveMs})})).sort((a,b)=>a.clue-b.clue||(a.ms??Infinity)-(b.ms??Infinity)||a.name.localeCompare(b.name));
}
export function view(r:Room,token:string,now=Date.now()){
 advance(r,now);const watcher=r.spectators?.find(p=>p.token===token),me=r.players.find(p=>p.token===token);if(!me&&!watcher)throw Error('Player session not found.');const s=stage(r,now);const reveal=r.status==='reveal'||r.status==='finished';const m=movies[r.deck[r.round]];
 const settings={...defaultSettings,...r.settings};const pool=eligibleMovies(settings);const seen=new Set(r.seen??r.deck);
 const winningNames=r.status==='finished'?(r.result?.winners??winners(r)):[];
 const encoreRounds=r.status==='lobby'||!me?[]:(r.recap??[]).flatMap(row=>row.solvers.filter(solver=>solver.id===me.id));
 const encoreSolves=encoreRounds.length+(r.status==='playing'&&me?.solved?1:0);
 const encoreFirstClues=encoreRounds.filter(solver=>solver.clue===1).length+(r.status==='playing'&&me?.solved&&me.solvedStage===0?1:0);
 const visibleClues=r.status==='lobby'||r.status==='playing'&&now<r.started?[]:m.clues.slice(0,reveal?3:s+1);
 const elim=isElimination(r)||(r.status==='lobby'&&settings.mode==='elimination');
 const lastElim=isElimination(r)&&(r.status==='reveal'||r.status==='finished')?r.eliminations?.find(e=>e.round===r.round)??null:null;
 const elimView=elim?{alive:r.status==='lobby'?r.players.length:alivePlayers(r).length,out:isElimination(r)?r.players.filter(p=>p.out!==undefined).map(p=>({id:p.id,name:p.name,round:p.out!})):[],last:lastElim?{round:lastElim.round,ids:[...lastElim.ids],names:lastElim.ids.map(id=>r.players.find(p=>p.id===id)?.name).filter((n):n is string=>!!n),none:lastElim.ids.length===0}:null,history:(r.eliminations??[]).map(e=>({round:e.round,ids:[...e.ids]}))}:null;
 return {features:['elimination','reveal-solvers'],solvers:r.status==='reveal'?revealSolvers(r):[],elimination:elimView,seriesGoal,seriesMatches:r.seriesMatches??0,seriesHistory:(r.seriesHistory??[]).map(row=>({match:row.match,winners:[...row.winners]})),seriesFastest:r.seriesFastest?{...r.seriesFastest}:null,seriesChampions:seriesChampionNames(r),defendingChampions:[...(r.defendingChampions??[])],defendingTitleStreak:r.defendingTitleStreak??(r.defendingChampions?.length?1:0),titleStreak:hasSeriesChampion(r)?championshipStreak(r):0,totalRounds:r.status==='lobby'?roundCount(settings):(r.deck.length||roundCount(settings)),notice:r.notice??null,settings,resultSettings:r.status==='finished'&&r.result?.settings?{...r.result.settings}:{difficulty:settings.difficulty,speedBonus:settings.speedBonus},teamOptions:teams.map(t=>({...t,name:r.teamNames?.[t.id]??t.name})),clueSeconds:clueSeconds(settings),matchMode:r.matchMode??settings.mode,teams:r.status==='finished'&&r.result?r.result.teams:teamScores(r,r.status==='playing'),poolOptions:collections.flatMap(c=>eras.map(e=>({collection:c.value,era:e.value,count:eligibleMovies({collection:c.value,era:e.value}).length}))),answerYear:reveal?m?.year:null,answerLanguage:reveal?m?.language:null,totalMovieCount:eligibleMovies({...settings,era:'all'}).length,movieCount:pool.length,rotationCycle:r.cycle??1,unseenCount:pool.filter(i=>!seen.has(i)).length,report:r.status==='finished'&&me?.id===r.host?Object.values(r.stats??{}):[],recap:r.status==='finished'?(r.recap??[]):[],roundSpotlight:roundSpotlight(r),roundGuesses:reveal?r.players.map(p=>({id:p.id,name:p.name,guesses:[...(p.guesses??[])],solved:p.solved})):[],reactions:r.status==='reveal'?revealReactionCounts(Object.values(r.reactions??{})):[],comeback:r.status==='finished'?comebackHighlight(r.recap,winningNames):null,fastest:r.status==='finished'?fastestSolve(r.recap):null,code:r.code,status:r.status,round:r.round,roundStarted:r.started,stage:s,serverNow:now,deadline:r.started+(s+1)*clueSeconds(settings)*1000,roundEnd:r.started+clueSeconds(settings)*3000,host:r.host,version:r.version,me:{out:me?.out!==undefined,spectator:!!watcher,matchSolves:encoreSolves,matchFirstClues:encoreFirstClues,ready:!!me?.ready,roundReady:!!me?.roundReady,reaction:r.status==='reveal'&&me?r.reactions?.[me.id]??null:null,doubleUsed:!!me?.doubleUsed,speedBonus:me?.speedBonus??0,guesses:watcher?[]:[...(me?.guesses??[])],team:me?.team,id:(me??watcher)!.id,solved:me?.solved??false,attempt:me?.attempt??-1,gain:me?.gain??0},spectators:(r.spectators??[]).map(p=>({id:p.id,name:p.name})),clues:visibleClues,answer:reveal?m.title:null,players:r.players.map(p=>({out:p.out!==undefined,outRound:p.out??null,ready:!!p.ready,roundReady:!!p.roundReady,seriesWins:r.seriesWins?.[p.id]??0,seriesPoints:r.seriesPoints?.[p.id]??0,seriesSolves:r.seriesSolves?.[p.id]??0,seriesFirstClues:r.seriesFirstClues?.[p.id]??0,team:p.team,id:p.id,name:p.name,score:reveal||r.status==='lobby'?p.score:p.score-p.gain,gain:reveal?p.gain:0})),winnerIds:r.status==='finished'?[...(r.result?.winnerIds??[])]:[],winners:winningNames};
}
