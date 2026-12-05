import {boards,cleanNickname,currentPeriod,dailyEntry,dayKey,isBoard,isImprovement,isPlayerId,isSecret,maxNewPlayersPerHour,resolvePeriod,sha256Hex,takeRateToken,timingSafeEqual,topSize,validateBlitz,validateSurvival,validateXp,withTag,type Board,type Scored} from './leaderboard.ts';

/* Leaderboard server logic. The database is injected (a D1 session in the Worker, a SQLite shim in tests),
   so nothing here imports Cloudflare. Tokens are never stored: only their SHA-256 hash. */
export type Stmt={bind(...values:unknown[]):Stmt;first<T=Record<string,unknown>>():Promise<T|null>;all<T=Record<string,unknown>>():Promise<{results:T[]}>;run():Promise<{meta:{changes:number}}>};
export type Db={prepare(sql:string):Stmt};
export class LeaderboardError extends Error{status:number;retryAfter?:number;constructor(status:number,message:string,retryAfter?:number){super(message);this.status=status;this.retryAfter=retryAfter;}}
const bad=(message:string,status=400)=>new LeaderboardError(status,message);
const validate=<T,>(fn:()=>T)=>{try{return fn();}catch(e){throw bad(e instanceof Error?e.message:'Invalid score.');}};
const dailyTokenPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type Player={id:string;nickname:string;token_hash:string;rate_window:number;rate_count:number};
async function authenticate(db:Db,body:Record<string,unknown>){
 if(!isPlayerId(body.playerId)||!isSecret(body.token))throw bad('Set a nickname first.',401);
 const player=await db.prepare('SELECT id,nickname,token_hash,rate_window,rate_count FROM leaderboard_players WHERE id=?').bind(body.playerId.toLowerCase()).first<Player>();
 if(!player||!timingSafeEqual(player.token_hash,await sha256Hex(body.token)))throw bad('Your leaderboard profile was not recognised.',401);
 return player;
}

export async function registerPlayer(db:Db,body:Record<string,unknown>,now:number,rng:()=>number=Math.random){
 if(!isPlayerId(body.playerId)||!isSecret(body.token))throw bad('Your leaderboard profile is invalid.');
 const id=body.playerId.toLowerCase(),hash=await sha256Hex(body.token);
 const existing=await db.prepare('SELECT nickname,token_hash FROM leaderboard_players WHERE id=?').bind(id).first<{nickname:string;token_hash:string}>();
 if(existing){
  if(!timingSafeEqual(existing.token_hash,hash))throw bad('That profile already exists.',403);
  return {playerId:id,nickname:existing.nickname};
 }
 const cleaned=cleanNickname(body.nickname);
 if(!cleaned.ok)throw bad(cleaned.error);
 const recent=await db.prepare('SELECT COUNT(*) AS n FROM leaderboard_players WHERE created>?').bind(now-3600000).first<{n:number}>();
 if((recent?.n??0)>=maxNewPlayersPerHour)throw new LeaderboardError(429,'Too many new players right now. Try again later.',600);
 for(let attempt=0;attempt<8;attempt++){
  const nickname=withTag(cleaned.nickname,rng);
  try{
   const result=await db.prepare('INSERT INTO leaderboard_players (id,nickname,nickname_key,token_hash,created,rate_window,rate_count) VALUES (?,?,?,?,?,0,0)').bind(id,nickname,nickname.toLowerCase(),hash,now).run();
   if(result.meta.changes)return {playerId:id,nickname};
  }catch(e){
   const msg=e instanceof Error?e.message:'';
   if(!/UNIQUE|constraint/i.test(msg))throw e;
   // Same id registered by a concurrent request: treat as success if the token matches.
   const again=await db.prepare('SELECT nickname,token_hash FROM leaderboard_players WHERE id=?').bind(id).first<{nickname:string;token_hash:string}>();
   if(again)return timingSafeEqual(again.token_hash,hash)?{playerId:id,nickname:again.nickname}:(()=>{throw bad('That profile already exists.',403);})();
  }
 }
 throw bad('Could not reserve that nickname. Try again.',409);
}

type EntryRow={score:number;extra:number;achieved_at:number;player_id:string};
async function rankFor(db:Db,board:string,period:string,row:EntryRow){
 const better=await db.prepare('SELECT COUNT(*) AS n FROM leaderboard_entries WHERE board=? AND period=? AND (score>? OR (score=? AND (extra>? OR (extra=? AND (achieved_at<? OR (achieved_at=? AND player_id<?))))))')
  .bind(board,period,row.score,row.score,row.extra,row.extra,row.achieved_at,row.achieved_at,row.player_id).first<{n:number}>();
 return (better?.n??0)+1;
}
async function totalFor(db:Db,board:string,period:string){return (await db.prepare('SELECT COUNT(*) AS n FROM leaderboard_entries WHERE board=? AND period=?').bind(board,period).first<{n:number}>())?.n??0;}

export async function submitScore(db:Db,body:Record<string,unknown>,now:number){
 if(!isBoard(body.board))throw bad('Unknown leaderboard.');
 const board:Board=body.board,player=await authenticate(db,body);
 const limit=takeRateToken({windowStart:player.rate_window,count:player.rate_count},now);
 await db.prepare('UPDATE leaderboard_players SET rate_window=?,rate_count=? WHERE id=?').bind(limit.next.windowStart,limit.next.count,player.id).run();
 if(!limit.allowed)throw new LeaderboardError(429,'You are submitting too fast. Try again later.',limit.retryAfterSec);
 const period=currentPeriod(board,now);
 let scored:Scored,at=now,proof:string|null=null;
 if(board==='daily'){
  if(typeof body.dailyToken!=='string'||!dailyTokenPattern.test(body.dailyToken))throw bad('Open today’s Daily Premiere first.');
  const row=await db.prepare('SELECT state FROM rooms WHERE code=?').bind('daily:'+body.dailyToken.toLowerCase()).first<{state:string}>();
  let profile=null;try{profile=row?JSON.parse(row.state):null;}catch{profile=null;}
  const entry=dailyEntry(profile,dayKey(now),now);
  if(!entry)throw bad('Finish and solve today’s Daily Premiere to post a score.');
  scored=entry;at=entry.at;proof=await sha256Hex('daily:'+body.dailyToken.toLowerCase());
 }else if(board==='blitz')scored=validate(()=>validateBlitz(body as {score?:unknown;solved?:unknown}));
 else if(board==='survival')scored=validate(()=>validateSurvival(body as {titles?:unknown;score?:unknown}));
 else{
  const prev=await db.prepare('SELECT score,achieved_at FROM leaderboard_entries WHERE board=? AND period=? AND player_id=?').bind('xp','all',player.id).first<{score:number;achieved_at:number}>();
  scored=validate(()=>validateXp(body as {xp?:unknown},prev?{xp:prev.score,at:prev.achieved_at}:null,now));
 }
 const old=await db.prepare('SELECT score,extra,achieved_at,player_id FROM leaderboard_entries WHERE board=? AND period=? AND player_id=?').bind(board,period,player.id).first<EntryRow>();
 let improved=false;
 if(isImprovement(scored,old)){
  try{
   const result=await db.prepare('INSERT INTO leaderboard_entries (board,period,player_id,score,extra,achieved_at,proof) VALUES (?,?,?,?,?,?,?) ON CONFLICT(board,period,player_id) DO UPDATE SET score=excluded.score,extra=excluded.extra,achieved_at=excluded.achieved_at,proof=excluded.proof WHERE excluded.score>leaderboard_entries.score OR (excluded.score=leaderboard_entries.score AND excluded.extra>leaderboard_entries.extra)')
    .bind(board,period,player.id,scored.score,scored.extra,at,proof).run();
   improved=result.meta.changes>0;
  }catch(e){
   if(/UNIQUE|constraint/i.test(e instanceof Error?e.message:''))throw bad('That Daily result was already posted by another profile.',409);
   throw e;
  }
 }
 const mine=await db.prepare('SELECT score,extra,achieved_at,player_id FROM leaderboard_entries WHERE board=? AND period=? AND player_id=?').bind(board,period,player.id).first<EntryRow>();
 if(!mine)throw bad('Could not save that score.',500);
 return {ok:true,board,period,improved,nickname:player.nickname,score:mine.score,extra:mine.extra,rank:await rankFor(db,board,period,mine),total:await totalFor(db,board,period)};
}

export async function readBoard(db:Db,query:{board?:unknown;period?:unknown;playerId?:unknown},now:number){
 if(!isBoard(query.board))throw bad('Unknown leaderboard. Choose one of: '+boards.join(', ')+'.');
 const board:Board=query.board,period=resolvePeriod(board,query.period,now);
 if(!period)throw bad('Unknown period.');
 const playerId=isPlayerId(query.playerId)?query.playerId.toLowerCase():null;
 const rows=(await db.prepare('SELECT e.score,e.extra,e.achieved_at,e.player_id,p.nickname FROM leaderboard_entries e JOIN leaderboard_players p ON p.id=e.player_id WHERE e.board=? AND e.period=? ORDER BY e.score DESC,e.extra DESC,e.achieved_at ASC,e.player_id ASC LIMIT ?').bind(board,period,topSize).all<EntryRow&{nickname:string}>()).results;
 const entries=rows.map((r,i)=>({rank:i+1,nickname:r.nickname,score:r.score,extra:r.extra,you:r.player_id===playerId}));
 let you:{rank:number;nickname:string;score:number;extra:number}|null=null;
 if(playerId){
  const mine=await db.prepare('SELECT e.score,e.extra,e.achieved_at,e.player_id,p.nickname FROM leaderboard_entries e JOIN leaderboard_players p ON p.id=e.player_id WHERE e.board=? AND e.period=? AND e.player_id=?').bind(board,period,playerId).first<EntryRow&{nickname:string}>();
  if(mine)you={rank:await rankFor(db,board,period,mine),nickname:mine.nickname,score:mine.score,extra:mine.extra};
 }
 return {ok:true,board,period,entries,you,total:await totalFor(db,board,period),serverNow:now};
}
