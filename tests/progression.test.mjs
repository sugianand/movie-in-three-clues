import assert from 'node:assert/strict';
import {xpForLevel,levelForXp,levelInfo,rankForLevel,awardNotice,maxLevel,ranks,xpForEvent,applyEvent,emptyProgression,parseProgression,achievements,achievementProgress,matchEventFromResult,progressionStorageKey} from '../lib/progression.ts';
import {awardProgress,readProgression} from '../lib/progression-store.ts';

// Level curve: monotonic, 25 levels, named ranks.
assert.equal(xpForLevel(1),0);assert.equal(maxLevel,25);
for(let l=2;l<=25;l++)assert.ok(xpForLevel(l)>xpForLevel(l-1),`level ${l} needs more xp`);
assert.equal(levelForXp(0),1);assert.equal(levelForXp(-5),1);assert.equal(levelForXp(NaN),1);
assert.equal(levelForXp(xpForLevel(7)),7);assert.equal(levelForXp(xpForLevel(7)-1),6);
assert.equal(levelForXp(1e9),25);
assert.equal(rankForLevel(1).name,'Extra');assert.equal(rankForLevel(4).name,'Stand-in');assert.equal(rankForLevel(25).name,'Legend');
assert.deepEqual(ranks.map(r=>r.name).slice(0,2),['Extra','Stand-in']);
const info=levelInfo(xpForLevel(3)+10);
assert.equal(info.level,3);assert.equal(info.into,10);assert.ok(info.progress>0&&info.progress<1);assert.equal(info.nextRank,'Stand-in');
const top=levelInfo(1e7);assert.ok(top.max&&top.progress===1&&top.nextLevelAt===null&&top.nextRank===null);

// XP rewards earlier clues, streaks, wins.
const round=(solvedOn,streak=1,extra={})=>({kind:'round',id:`r${solvedOn}${streak}`,at:Date.UTC(2026,0,5,15),mode:'classic',solvedOn,streak,tv:false,...extra});
assert.ok(xpForEvent(round(1))>xpForEvent(round(2)));assert.ok(xpForEvent(round(2))>xpForEvent(round(3)));assert.ok(xpForEvent(round(3))>xpForEvent(round(0)));
assert.ok(xpForEvent(round(1,5))>xpForEvent(round(1,1)));
assert.ok(xpForEvent(round(1,500))<=xpForEvent(round(1,11)),'streak bonus is capped');
const match=(o={})=>({kind:'match',id:'m1',at:Date.UTC(2026,0,5,15),won:false,solves:2,firstClues:1,rounds:5,host:false,tv:false,...o});
assert.ok(xpForEvent(match({won:true}))>xpForEvent(match()));assert.ok(xpForEvent(match({firstClues:2}))>xpForEvent(match()));
assert.ok(xpForEvent(match({host:true}))>xpForEvent(match()));assert.ok(xpForEvent(match({solves:5,firstClues:0}))>xpForEvent(match({solves:4,firstClues:0}))+15,'perfect match bonus');
const daily=(score,streak=1)=>({kind:'daily',id:`d${score}${streak}`,at:Date.UTC(2026,0,5,15),score,streak});
assert.ok(xpForEvent(daily(300))>xpForEvent(daily(200))&&xpForEvent(daily(200))>xpForEvent(daily(100))&&xpForEvent(daily(100))>xpForEvent(daily(0)));
assert.ok(xpForEvent(daily(100,7))>xpForEvent(daily(100,1)));
assert.equal(xpForEvent({kind:'run',id:'x',at:0,mode:'classic',rounds:0,solved:0,total:0,bestStreak:0}),0);
for(const e of [round(1),round(0),match(),daily(0),{kind:'round',solvedOn:NaN,streak:-4}])assert.ok(Number.isInteger(xpForEvent(e))&&xpForEvent(e)>=0);

// Idempotent per event id.
let s=emptyProgression();
let r=applyEvent(s,round(1));assert.ok(r.award.xp>0&&!r.award.duplicate);const first=r.state;
r=applyEvent(first,round(1));assert.ok(r.award.duplicate);assert.equal(r.award.xp,0);assert.equal(r.state.xp,first.xp);assert.equal(r.state.stats.rounds,1);
assert.ok(first.unlocked['first-blood'],'first correct guess unlocks First Blood');
assert.equal(applyEvent(first,{...round(1),id:''}).award.xp,0);

// Achievement coverage.
assert.ok(achievements.length>=15&&achievements.length<=24);
assert.equal(new Set(achievements.map(a=>a.id)).size,achievements.length);
let sniper=emptyProgression();
for(let i=0;i<5;i++)sniper=applyEvent(sniper,round(1,1,{id:'s'+i})).state;
assert.ok(sniper.unlocked['clue-1-sniper']);assert.ok(!sniper.unlocked['one-shot-legend']);
for(const [streak,id] of [[3,'daily-3'],[7,'daily-7'],[30,'daily-30']]){
 const st=applyEvent(emptyProgression(),{...daily(100,streak),id:'dd'+streak}).state;
 assert.ok(st.unlocked[id],id);if(streak<30)assert.ok(!st.unlocked['daily-30']);
}
assert.ok(applyEvent(emptyProgression(),daily(300)).state.unlocked['daily-one-take']);
const blitz=(solved,id='b')=>({kind:'run',id,at:Date.UTC(2026,0,5,15),mode:'blitz',rounds:solved+2,solved,total:solved*200,bestStreak:solved});
assert.ok(!applyEvent(emptyProgression(),blitz(9)).state.unlocked['blitz-10']);assert.ok(applyEvent(emptyProgression(),blitz(10)).state.unlocked['blitz-10']);
assert.ok(applyEvent(emptyProgression(),round(2,1,{tv:true})).state.unlocked['binge-watcher']);
assert.ok(!applyEvent(emptyProgression(),round(2)).state.unlocked['binge-watcher']);
assert.ok(applyEvent(emptyProgression(),match({host:true})).state.unlocked['host-with-the-most']);
assert.ok(applyEvent(emptyProgression(),match({won:true})).state.unlocked['first-win']);
assert.ok(applyEvent(emptyProgression(),match({solves:5,rounds:5})).state.unlocked['perfect-game']);
assert.ok(applyEvent(emptyProgression(),{kind:'run',id:'p',at:0,mode:'classic',rounds:5,solved:5,total:900,bestStreak:5}).state.unlocked['perfect-game']);
assert.ok(!applyEvent(emptyProgression(),{kind:'run',id:'p',at:0,mode:'classic',rounds:3,solved:3,total:900,bestStreak:3}).state.unlocked['perfect-game'],'short runs are not perfect games');
// Night owl uses local time.
const night=new Date(2026,0,5,1,30).getTime(),noon=new Date(2026,0,5,12).getTime();
assert.ok(applyEvent(emptyProgression(),round(1,1,{at:night,id:'n'})).state.unlocked['night-owl']);
assert.ok(!applyEvent(emptyProgression(),round(1,1,{at:noon,id:'n'})).state.unlocked['night-owl']);
// Level-up and bonus XP reporting.
const big=applyEvent(emptyProgression(),match({won:true,solves:5,firstClues:5,host:true,id:'big'}));
assert.ok(big.award.leveledUp&&big.award.levelAfter>1&&big.award.bonusXp>0&&big.award.unlocked.length>=3);
assert.equal(big.state.xp,big.award.xp);
// Rising Star is driven by the level, not a counter.
const rich=applyEvent({...emptyProgression(),xp:xpForLevel(10)-5},round(1));
assert.ok(rich.state.unlocked['rising-star']);
const prog=achievementProgress(achievements.find(a=>a.id==='clue-1-sniper'),sniper);assert.deepEqual([prog.current,prog.target,prog.unlocked],[5,5,true]);
const part=achievementProgress(achievements.find(a=>a.id==='clue-1-sniper'),applyEvent(emptyProgression(),round(1)).state);assert.deepEqual([part.current,part.unlocked],[1,false]);

// Parsing is defensive.
for(const bad of [null,undefined,'',  '{', '[]', '42', {xp:'lots'}, {xp:-3,stats:{rounds:'x'}}])assert.deepEqual(parseProgression(bad).stats.rounds,0);
assert.equal(parseProgression({xp:-3}).xp,0);
assert.equal(parseProgression({xp:12.7}).xp,12);
assert.deepEqual(parseProgression({unlocked:{'nope':1,'first-blood':5}}).unlocked,{'first-blood':5});
assert.equal(parseProgression({events:Array.from({length:900},(_,i)=>'e'+i)}).events.length,400);

// Match event extraction.
const result=(o={})=>({status:'finished',code:'ABC234',seriesMatches:1,roundStarted:5000,totalRounds:2,matchMode:'individual',winners:['Me'],winnerIds:['me'],host:'me',settings:{collection:'shows'},me:{id:'me',spectator:false},players:[{id:'me',name:'Me',score:500},{id:'p2',name:'P2',score:100}],teams:[],recap:[{round:0,solvers:[{id:'me',name:'Me',clue:1},{id:'p2',name:'P2',clue:3}],missed:[]},{round:1,solvers:[{id:'me',name:'Me',clue:2}],missed:[]}],...o});
const ev=matchEventFromResult(result(),1);
assert.deepEqual([ev.id,ev.won,ev.solves,ev.firstClues,ev.rounds,ev.host,ev.tv],['m:ABC234:5000',true,2,1,2,true,true]);
assert.equal(matchEventFromResult(result({status:'playing'})),null);
assert.equal(matchEventFromResult(result({me:{id:'me',spectator:true}})),null);
assert.equal(matchEventFromResult(result({winnerIds:['p2'],winners:['P2'],host:'p2'})).won,false);
assert.equal(matchEventFromResult(result({host:'p2'})).host,false);

// Storage wrapper: persists, is idempotent, and never throws.
const mem=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,v),m};};
const store=mem();
const a1=awardProgress(round(1),store);assert.ok(a1&&a1.xp>0);
assert.equal(awardProgress(round(1),store),null,'refresh does not double-award');
assert.equal(readProgression(store).xp,a1.xp);assert.ok(store.m.has(progressionStorageKey));
const blocked={getItem(){throw Error('denied');},setItem(){throw Error('denied');}};
assert.equal(awardProgress(round(1),blocked),null);assert.equal(readProgression(blocked).xp,0);
const full={getItem:()=>null,setItem(){throw Error('quota');}};
assert.equal(awardProgress(round(1),full),null);
assert.equal(awardProgress(round(1),undefined),null);
assert.equal(readProgression(mem()).xp,0);
const corrupt=mem();corrupt.setItem(progressionStorageKey,'{{{');assert.equal(readProgression(corrupt).xp,0);assert.ok(awardProgress(round(1),corrupt));

// Survival: its own mode, depth-scaled XP, and the Last One Standing achievement.
const sround=(index,solvedOn=1,extra={})=>({...round(solvedOn,1,{id:`sv${index}${solvedOn}`}),mode:'survival',index,...extra});
assert.equal(xpForEvent(sround(0)),xpForEvent(round(1)),'first tier has no depth bonus');
assert.equal(xpForEvent(sround(4)),xpForEvent(round(1)));
assert.equal(xpForEvent(sround(5)),xpForEvent(round(1))+5);assert.equal(xpForEvent(sround(10)),xpForEvent(round(1))+10);
assert.ok(xpForEvent(sround(30))>xpForEvent(sround(10)));assert.equal(xpForEvent(sround(500)),xpForEvent(round(1))+40,'depth bonus is capped');
assert.equal(xpForEvent(sround(12,0)),5,'a missed survival title earns only the base amount');
assert.equal(xpForEvent(round(1,1,{index:50})),xpForEvent(round(1)),'classic ignores index');
const survive=(solved,id='sr')=>({kind:'run',id,at:Date.UTC(2026,0,5,15),mode:'survival',rounds:solved+3,solved,total:solved*200,bestStreak:solved});
assert.equal(xpForEvent(survive(25)),15,'survival run end adds no blitz or perfect bonus');
const s19=applyEvent(emptyProgression(),survive(19)),s20=applyEvent(emptyProgression(),survive(20));
assert.equal(s19.state.stats.bestSurvival,19);assert.ok(!s19.state.unlocked['last-one-standing']);
assert.ok(s20.state.unlocked['last-one-standing']);assert.ok(s20.award.unlocked.some(a=>a.id==='last-one-standing'));
const lastOne=achievements.find(a=>a.id==='last-one-standing');
assert.ok(lastOne.xp>0&&lastOne.how&&lastOne.title&&lastOne.target===20);
assert.equal(s20.award.bonusXp,s20.award.unlocked.reduce((n,a)=>n+a.xp,0));assert.ok(s20.award.bonusXp>=lastOne.xp);
assert.deepEqual(achievementProgress(lastOne,s19.state),{current:19,target:20,unlocked:false});
const again=applyEvent(s20.state,survive(20));assert.ok(again.award.duplicate);assert.equal(again.state.xp,s20.state.xp);
const later=applyEvent(s20.state,survive(30,'sr2'));assert.equal(later.award.bonusXp,0,'achievement only pays once');assert.equal(later.state.stats.bestSurvival,30);
assert.equal(applyEvent(emptyProgression(),{...blitz(25),mode:'classic',id:'c25'}).state.stats.bestSurvival,0,'only survival runs count');
assert.equal(parseProgression(JSON.stringify(s20.state)).stats.bestSurvival,20);assert.equal(parseProgression({stats:{}}).stats.bestSurvival,0);
const svMem=mem();assert.ok(awardProgress(sround(5),svMem));assert.equal(awardProgress(sround(5),svMem),null);
// One pop-up per award: a finish that unlocks several things must not stack cards over the result.
{
 const won={eventId:'n',duplicate:false,xp:40,bonusXp:0,levelBefore:2,levelAfter:2,leveledUp:false,unlocked:[]},[first,second,third]=achievements;
 assert.deepEqual(awardNotice(won),{kind:'xp',icon:'xp',title:'+40 XP',detail:''});
 assert.equal(awardNotice({...won,xp:0}),null);
 assert.deepEqual(awardNotice({...won,unlocked:[first]}),{kind:'achievement',icon:first.id,title:'Achievement unlocked',detail:`${first.title} · +${first.xp} XP`});
 assert.deepEqual(awardNotice({...won,unlocked:[first,second,third]}),{kind:'achievement',icon:first.id,title:'3 achievements',detail:`${first.title} and 2 more · +${first.xp+second.xp+third.xp} XP`});
 assert.equal(awardNotice({...won,levelAfter:4,leveledUp:true}).detail,'Level 4 · Stand-in');
 assert.equal(awardNotice({...won,levelAfter:4,leveledUp:true,unlocked:[first]}).detail,'Level 4 · Stand-in · 1 achievement');
}
console.log('PASS: level curve, ranks, XP weights, idempotent awards, achievements, parsing, match events, storage safety.');
{
 const base={kind:'match',id:'m:ELIM:1',at:1e12,won:true,solves:2,firstClues:1,rounds:4,host:false,tv:false,elimination:true};
 const a=applyEvent(emptyProgression(),base);
 assert.ok(a.award.unlocked.some(x=>x.id==='sole-survivor'));assert.equal(a.state.stats.eliminationWins,1);assert.equal(a.state.stats.wins,1);
 const b=applyEvent(emptyProgression(),{...base,id:'m:ELIM:2',won:false});
 assert.ok(!b.award.unlocked.some(x=>x.id==='sole-survivor'));
 console.log('PASS: elimination progression');
}
