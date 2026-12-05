import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {cleanNickname,hasBlockedWord,withTag,weekKey,dayKey,currentPeriod,resolvePeriod,validateBlitz,validateSurvival,validateXp,survivalMaxPoints,dailyEntry,compareEntries,rankOf,isImprovement,takeRateToken,shouldPromptSubmit,submittedKey,isPlayerId,sha256Hex,blitzMaxSolved,survivalMaxTitles} from '../lib/leaderboard.ts';
import {registerPlayer,submitScore,readBoard,LeaderboardError} from '../lib/leaderboard-server.ts';
import {poolIndices} from '../lib/practice.ts';
import {movies} from '../lib/game.ts';
import {dailyAction,openDaily,dailyMovie} from '../lib/daily.ts';

const throws=(fn,re)=>assert.throws(fn,e=>re.test(e.message));
// Nicknames
assert.deepEqual(cleanNickname('  Nick   Fury '),{ok:true,nickname:'Nick Fury'});
assert.equal(cleanNickname('a').ok,false);assert.equal(cleanNickname('x'.repeat(17)).ok,false);assert.equal(cleanNickname('x'.repeat(16)).ok,true);
assert.equal(cleanNickname('   ').ok,false);assert.equal(cleanNickname(5).ok,false);
assert.equal(cleanNickname('bad<script>').ok,false);assert.equal(cleanNickname('Nick#4821').ok,false);
assert.equal(cleanNickname('Ünal_99').ok,true);
for(const w of ['fuck','F.u.c.k','sh1t','b!tch','fuuuck','N4ZI'])assert.equal(hasBlockedWord(w),true,w);
for(const w of ['Documentary','Grape','Peacock','Dickens','Class'])assert.equal(hasBlockedWord(w),false,w);
assert.equal(cleanNickname('xXfuckXx').ok,false);
assert.equal(withTag('Nick',()=>0),'Nick#1000');assert.equal(withTag('Nick',()=>0.9999999),'Nick#9999');
// Periods
assert.equal(dayKey(Date.UTC(2026,11,5,23,59)),'2026-12-05');
assert.equal(weekKey(Date.UTC(2026,11,5)),'2026-W49');assert.equal(weekKey(Date.UTC(2026,11,6,23)),'2026-W49');assert.equal(weekKey(Date.UTC(2026,11,7)),'2026-W50');
assert.equal(weekKey(Date.UTC(2021,0,3)),'2020-W53');assert.equal(weekKey(Date.UTC(2024,11,30)),'2025-W01');
assert.equal(currentPeriod('xp',0),'all');assert.equal(currentPeriod('daily',Date.UTC(2026,0,2)),'2026-01-02');
assert.equal(resolvePeriod('blitz','current',Date.UTC(2026,11,5)),'2026-W49');assert.equal(resolvePeriod('blitz','nope',0),null);assert.equal(resolvePeriod('daily','2026-01-01',0),'2026-01-01');assert.equal(resolvePeriod('blitz','2026-01-01',0),null);
// Caps match the game: biggest pool fits, Blitz is one 90s run
const unique=p=>new Set(poolIndices(p,'all').map(i=>movies[i].title)).size;
assert.ok(survivalMaxTitles>=Math.max(...['mixed','indian','hollywood','tv'].map(unique)));
// Blitz / Survival
assert.deepEqual(validateBlitz({score:900,solved:5}),{score:900,extra:5});
throws(()=>validateBlitz({score:1600,solved:5}),/not possible/);throws(()=>validateBlitz({score:400,solved:5}),/not possible/);throws(()=>validateBlitz({score:950,solved:5}),/not possible/);
throws(()=>validateBlitz({score:100,solved:0}),/not possible/);throws(()=>validateBlitz({score:100*61,solved:61}),/not possible/);throws(()=>validateBlitz({score:'900',solved:5}),/not possible/);throws(()=>validateBlitz({score:-100,solved:1}),/not possible/);
assert.equal(validateBlitz({score:300*blitzMaxSolved,solved:blitzMaxSolved}).extra,blitzMaxSolved);
assert.equal(survivalMaxPoints(15),4500);assert.equal(survivalMaxPoints(20),4500+1000);
assert.deepEqual(validateSurvival({titles:20,score:5500}),{score:20,extra:5500});
throws(()=>validateSurvival({titles:20,score:5600}),/not possible/);throws(()=>validateSurvival({titles:0,score:0}),/not possible/);throws(()=>validateSurvival({titles:10,score:900}),/not possible/);
// XP
assert.equal(validateXp({xp:1200}).score,1200);throws(()=>validateXp({xp:100001}),/XP/);throws(()=>validateXp({xp:-5}),/XP/);throws(()=>validateXp({xp:1.5}),/XP/);
assert.equal(validateXp({xp:5000},{xp:1000,at:0},3600000).score,5000);throws(()=>validateXp({xp:60000},{xp:1000,at:0},3600000),/faster/);
assert.equal(validateXp({xp:41000},{xp:1000,at:0},3600000).score,41000);
// Daily
const today='2026-12-05',now=Date.UTC(2026,11,5,10);
assert.deepEqual(dailyEntry({date:today,done:true,score:200,doneAt:now-1000},today,now),{score:200,extra:0,at:now-1000});
assert.equal(dailyEntry({date:today,done:true,score:200,doneAt:now+99999},today,now).at,now,'future timestamps are clamped');
assert.equal(dailyEntry({date:today,done:true,score:200},today,now).at,now);
assert.equal(dailyEntry({date:today,done:false,score:0},today,now),null);assert.equal(dailyEntry({date:today,done:true,score:0},today,now),null);assert.equal(dailyEntry({date:'2026-12-04',done:true,score:300},today,now),null);assert.equal(dailyEntry(null,today,now),null);
// Ranking and ties
const E=(id,score,extra,at)=>({id,score,extra,at});
const list=[E('c',200,0,5),E('a',300,0,9),E('b',300,0,2),E('d',300,0,2)];
assert.deepEqual([...list].sort(compareEntries).map(e=>e.id),['b','d','a','c']);
assert.equal(rankOf(list,'b'),1);assert.equal(rankOf(list,'d'),2);assert.equal(rankOf(list,'c'),4);assert.equal(rankOf(list,'zz'),null);
assert.ok(compareEntries(E('x',5,10,9),E('y',5,9,1))<0,'extra breaks score ties before time');
assert.equal(isImprovement({score:5,extra:1},null),true);assert.equal(isImprovement({score:5,extra:1},{score:5,extra:1}),false);assert.equal(isImprovement({score:5,extra:2},{score:5,extra:1}),true);assert.equal(isImprovement({score:4,extra:99},{score:5,extra:1}),false);
// Rate limit
let st=null;for(let i=0;i<30;i++){const r=takeRateToken(st,1000+i);assert.equal(r.allowed,true);st=r.next;}
const blocked=takeRateToken(st,5000);assert.equal(blocked.allowed,false);assert.ok(blocked.retryAfterSec>3500&&blocked.retryAfterSec<=3600);
assert.equal(takeRateToken(st,1000+3600000).allowed,true,'window resets after an hour');
// Client record
assert.equal(shouldPromptSubmit({},'blitz','2026-W49',{score:300,extra:3}),true);assert.equal(shouldPromptSubmit({},'blitz','2026-W49',{score:0,extra:0}),false);
assert.equal(shouldPromptSubmit({[submittedKey('blitz','2026-W49')]:{score:300,extra:3}},'blitz','2026-W49',{score:300,extra:3}),false);
assert.equal(shouldPromptSubmit({[submittedKey('blitz','2026-W48')]:{score:900,extra:9}},'blitz','2026-W49',{score:300,extra:3}),true);

// ---- Server logic against a real SQLite (the production migration) ----
function makeDb(){
 const sql=new DatabaseSync(':memory:');
 sql.exec('CREATE TABLE rooms (code text PRIMARY KEY NOT NULL, state text NOT NULL, version integer DEFAULT 0 NOT NULL, created integer NOT NULL)');
 for(const part of readFileSync(new URL('../drizzle/0001_leaderboards.sql',import.meta.url),'utf8').split('--> statement-breakpoint'))sql.exec(part);
 const make=(text,args=[])=>({bind:(...v)=>make(text,v),first:async()=>sql.prepare(text).get(...args)??null,all:async()=>({results:sql.prepare(text).all(...args)}),run:async()=>({meta:{changes:Number(sql.prepare(text).run(...args).changes)}})});
 return {prepare:t=>make(t),sql};
}
const uuid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,secret=n=>String(n).padStart(2,'0').repeat(16);
const fail=async(p,status,re)=>{try{await p;}catch(e){assert.ok(e instanceof LeaderboardError,String(e));assert.equal(e.status,status);if(re)assert.match(e.message,re);return e;}assert.fail('expected failure');};
const db=makeDb(),rng=()=>0.5;
const reg=(n,name)=>registerPlayer(db,{playerId:uuid(n),token:secret(n),nickname:name},now,rng);
const a=await reg(1,'Alice');assert.equal(a.nickname,'Alice#5500');
assert.deepEqual(await reg(1,'Whatever'),a,'registering twice returns the stored nickname');
await fail(registerPlayer(db,{playerId:uuid(1),token:secret(2),nickname:'Alice'},now),403);
await fail(reg(2,'Alice'),409,/reserve/);// constant rng: the tag is always taken, so it gives up cleanly
let seq=0;const rng2=()=>((seq++%9000)+0.5)/9000;
const reg2=(n,name)=>registerPlayer(db,{playerId:uuid(n),token:secret(n),nickname:name},now,rng2);
const a2=await reg2(2,'Alice');assert.match(a2.nickname,/^Alice#\d{4}$/);assert.notEqual(a2.nickname,a.nickname);
await fail(reg(3,'fuck'),400,/friendlier/);await fail(reg(3,'x'),400);await fail(registerPlayer(db,{playerId:'nope',token:secret(3),nickname:'Zed'},now),400);
const bob=await reg2(3,'Bob'),cara=await reg2(4,'Cara');

const sub=(n,body,at=now)=>submitScore(db,{playerId:uuid(n),token:secret(n),...body},at);
// Auth
await fail(submitScore(db,{playerId:uuid(1),token:secret(9),board:'blitz',score:300,solved:1},now),401);
await fail(submitScore(db,{playerId:uuid(99),token:secret(9),board:'blitz',score:300,solved:1},now),401);
await fail(sub(1,{board:'nope'}),400);
// Blitz: best per player per week
let r=await sub(1,{board:'blitz',score:900,solved:5});assert.equal(r.improved,true);assert.equal(r.rank,1);
r=await sub(1,{board:'blitz',score:600,solved:3});assert.equal(r.improved,false);assert.equal(r.score,900,'a worse run never replaces the best');
r=await sub(2,{board:'blitz',score:1200,solved:6});assert.equal(r.rank,1);
r=await sub(3,{board:'blitz',score:1200,solved:6},now+60000);assert.equal(r.rank,2,'ties go to whoever got there first');
await fail(sub(3,{board:'blitz',score:99999,solved:5}),400,/not possible/);
// Next week is a fresh board
r=await sub(1,{board:'blitz',score:300,solved:1},now+8*86400000);assert.equal(r.rank,1);assert.equal(r.total,1);
// Survival: titles first, points break ties
await sub(1,{board:'survival',titles:12,score:2500});await sub(2,{board:'survival',titles:12,score:3000});r=await sub(3,{board:'survival',titles:14,score:2800});assert.equal(r.rank,1);
let board=await readBoard(db,{board:'survival',playerId:uuid(1)},now);assert.deepEqual(board.entries.map(e=>e.nickname.split('#')[0]+':'+e.score+'/'+e.extra),['Bob:14/2800','Alice:12/3000','Alice:12/2500']);
assert.deepEqual(board.entries.map(e=>e.you),[false,false,true]);assert.equal(board.you.rank,3);assert.equal(board.total,3);
// Reading never exposes ids or hashes
assert.ok(!JSON.stringify(board).match(/token|hash|0000000/));
board=await readBoard(db,{board:'blitz',playerId:uuid(4)},now);assert.equal(board.you,null);assert.equal(board.entries.length,3);
await fail(readBoard(db,{board:'x'},now),400);await fail(readBoard(db,{board:'blitz',period:'bad'},now),400);
// XP keeps the max and limits jumps
r=await sub(1,{board:'xp',xp:1500});assert.equal(r.rank,1);r=await sub(1,{board:'xp',xp:900});assert.equal(r.improved,false);assert.equal(r.score,1500);
await fail(sub(1,{board:'xp',xp:90000}),400,/faster/);
// Daily is computed from the server-side session, never the client
const dtoken='11111111-1111-4111-8111-111111111111';
const putDaily=(p,t=dtoken)=>db.sql.prepare('INSERT OR REPLACE INTO rooms (code,state,version,created) VALUES (?,?,1,?)').run('daily:'+t,JSON.stringify(p),now);
await fail(sub(1,{board:'daily',dailyToken:dtoken}),400,/Finish/);
const profile=openDaily(null,now);
putDaily(profile);await fail(sub(1,{board:'daily',dailyToken:dtoken,score:300}),400,/Finish/,'an unfinished session cannot post, whatever the client claims');
const answer=dailyMovie(profile.date).title;dailyAction(profile,'guess',answer,now-5000);assert.equal(profile.score,300);putDaily(profile);
r=await sub(1,{board:'daily',dailyToken:dtoken,score:1});assert.equal(r.score,300,'client score is ignored');assert.equal(r.rank,1);
const second=sub(2,{board:'daily',dailyToken:dtoken});await fail(second,409,/already posted/);
// Same player twice is a no-op; yesterday's session is rejected
r=await sub(1,{board:'daily',dailyToken:dtoken});assert.equal(r.improved,false);
const old=openDaily(null,now-86400000);dailyAction(old,'guess',dailyMovie(old.date).title,now-86400000);putDaily(old,'22222222-2222-4222-8222-222222222222');
await fail(sub(2,{board:'daily',dailyToken:'22222222-2222-4222-8222-222222222222'}),400,/Finish/);
// Second finisher at 200 points ranks below the 300
const t2='33333333-3333-4333-8333-333333333333',p2=openDaily(null,now);dailyAction(p2,'guess','zzzz not it',now-9000);dailyAction(p2,'guess',answer,now-8000);assert.equal(p2.score,200);putDaily(p2,t2);
r=await sub(2,{board:'daily',dailyToken:t2});assert.equal(r.rank,2);
// Rate limit: 30 per hour per player
const rl=await reg2(5,'Rate');let last;
for(let i=0;i<30;i++)last=await sub(5,{board:'xp',xp:100+i},now+i);
const limited=await fail(sub(5,{board:'xp',xp:500},now+31),429,/too fast/);assert.ok(limited.retryAfter>0);
await sub(5,{board:'xp',xp:600},now+3600001);
// Registration flood cap
const flood=makeDb();let n=0;
for(;n<300;n++)flood.sql.prepare('INSERT INTO leaderboard_players (id,nickname,nickname_key,token_hash,created) VALUES (?,?,?,?,?)').run('f'+n,'F#'+n,'f#'+n,'h',now);
await fail(registerPlayer(flood,{playerId:uuid(7),token:secret(7),nickname:'Late'},now,rng2),429);
assert.ok(isPlayerId(uuid(1))&&!isPlayerId('x')&&(await sha256Hex('a')).length===64);
console.log('leaderboard tests passed');
