import assert from 'node:assert/strict';
import {movies} from '../lib/game.ts';
import {canSteal,dealNs,judgeNs,nsAwards,nsCardData,nsDefaults,nsHeadline,nsHint,nsIndices,nsOver,nsPools,nsPrompts,nsShareText,nsStandings,nsWinnerText,nsWins,parseNsPrefs,parseNsSave,saveNs,settleNs,startNs,swapNs} from '../lib/never-seen.ts';
import {xpForEvent} from '../lib/progression.ts';
import {channelOfEvent} from '../lib/channels.ts';
import {emptyDiary,recordDiary} from '../lib/diary.ts';
import {shareCardAlt} from '../lib/share-card.ts';

const four=['Maya','Leo','Zed','Ana'],table=(o={})=>startNs({seed:'t',names:four,pool:'hits',rounds:3,laps:2,twists:false,...o});

// Pools: well known titles of the right kind, no doubles, and a hint for each that never names it.
for(const {value} of nsPools){
 const ids=nsIndices(value);assert.ok(ids.length>=60,`${value} has ${ids.length}`);assert.equal(new Set(ids.map(i=>movies[i].title)).size,ids.length);
 for(const i of ids){
  const m=movies[i],hint=nsHint(m);assert.equal(m.region,value==='hits'?'hollywood':value);
  assert.match(hint,/^An? [\w -]+ from the \d{4}s$/,hint);assert.ok(hint.includes(String(Math.floor(m.year/10)*10)));
  assert.ok(m.title.length<3||!hint.toLowerCase().includes(m.title.toLowerCase()),`${m.title}: ${hint}`);
  assert.ok(/^An [aeiou]/i.test(hint)||/^A [^aeiou]/i.test(hint),hint);
 }
}
assert.ok(nsIndices('hits',i=>movies[i].year>=2010).every(i=>movies[i].year>=2010));
assert.equal(new Set(nsPrompts).size,nsPrompts.length);for(const p of nsPrompts)assert.ok(!/movie|film|show/i.test(p),p);

// Deals: one faker who could be anyone, a full seating order, a fair line-up, questions that do not repeat within a game.
const fakers=new Set(),starters=new Set(),kinds={none:0,all:0,plain:0};
for(let s=0;s<400;s++){
 const pool=nsPools[s%3].value,bank=nsIndices(pool);let g=table({seed:`s${s}`,pool,rounds:8,laps:2,twists:s%2===0});const asked=[],shown=[];
 while(!nsOver(g)){
  const r=dealNs(g,bank);assert.deepEqual(dealNs(g,bank),r,'the same seed deals the same round');
  assert.deepEqual([...r.order].sort(),[0,1,2,3]);assert.equal(r.prompts.length,3);
  for(let k=0;k<4;k++)assert.equal(r.order[(k+1)%4],(r.order[k]+1)%4,'turns follow the seats');
  assert.equal(new Set(r.lineup).size,6);assert.ok(r.lineup.includes(r.movie)&&r.lineup.every(i=>bank.includes(i)));
  assert.ok(r.decoys[0]!==r.movie&&!shown.includes(r.movie));shown.push(r.movie);asked.push(...r.prompts);
  if(r.twist===null){assert.deepEqual(r.fakers,[r.faker]);kinds.plain++;}else{assert.ok(g.twists&&g.round>0,'round one is always a straight one');assert.equal(r.fakers.length,r.twist==='all'?4:0);kinds[r.twist]++;}
  fakers.add(r.faker);starters.add(r.order[0]);
  g=settleNs(g,r,judgeNs(g,r,s%4));
 }
 assert.equal(new Set(asked).size,Math.min(asked.length,nsPrompts.length));
}
assert.equal(fakers.size,4);assert.equal(starters.size,4);assert.ok(kinds.none>50&&kinds.all>50&&kinds.plain>(kinds.none+kinds.all)*4,JSON.stringify(kinds));

// Swapping a movie nobody should play keeps the round but changes the cards, and the old movie is gone for good.
{const bank=nsIndices('hits'),g=table(),r=dealNs(g,bank),h=swapNs(g,r);assert.equal(h.round,0);assert.deepEqual(h.scores,g.scores);assert.notEqual(dealNs(h,bank).movie,r.movie);assert.ok(h.used.includes(r.movie));}

// Verdicts
const g0=table(),bank=nsIndices('hits'),r0=dealNs(g0,bank),f=r0.faker,other=(f+1)%4,sum=a=>a.reduce((x,y)=>x+y,0);
assert.ok(canSteal(r0,f)&&!canSteal(r0,other)&&!canSteal(r0,null)&&!canSteal(r0,'nobody')&&!canSteal({...r0,twist:'all'},f));
const caught=judgeNs(g0,r0,f);assert.equal(caught.outcome,'caught');assert.equal(caught.gains[f],0);assert.equal(sum(caught.gains),300);
const stole=judgeNs(g0,r0,f,true);assert.equal(stole.outcome,'stole');assert.equal(stole.gains[f],200);assert.equal(sum(stole.gains),200);
for(const call of [other,null,'nobody']){const x=judgeNs(g0,r0,call);assert.equal(x.outcome,'away');assert.equal(x.gains[f],300);assert.equal(sum(x.gains),300);}
const none={...r0,twist:'none',fakers:[]},all={...r0,twist:'all',fakers:[0,1,2,3]};
assert.deepEqual(judgeNs(g0,none,'nobody').gains,[100,100,100,100]);assert.deepEqual(judgeNs(g0,none,2).gains,[0,0,200,0]);assert.deepEqual(judgeNs(g0,none,null).gains,[0,0,0,0]);
for(const call of [0,null,'nobody'])assert.deepEqual(judgeNs(g0,all,call).gains,[100,100,100,100]);
for(const [r,c,n] of [[r0,f],[r0,f,true],[r0,other],[r0,null],[none,'nobody'],[none,1],[none,null],[all,1]]){
 const t=nsHeadline(g0,judgeNs(g0,r,c,n));assert.ok(t.title&&t.line);assert.ok(!/undefined|null/.test(t.title+t.line));assert.ok(!t.line.includes(movies[r.movie].title));
}

// A whole game: totals, places, prizes, XP, and nothing shared gives a title away.
let g=table();const played=[];
for(const how of ['away','caught','away']){const r=dealNs(g,bank);played.push(r.movie);g=settleNs(g,{...r,faker:1,fakers:[1]},judgeNs(g,{...r,faker:1,fakers:[1]},how==='caught'?1:0));}
assert.ok(nsOver(g));assert.deepEqual(g.scores,[100,600,100,100]);assert.deepEqual(nsStandings(g),[1,0,2,3]);assert.equal(nsWinnerText(g),'Leo');assert.equal(nsWins(g),'wins');
assert.deepEqual(nsAwards(g).map(a=>[a.title,a.player]),[['Best actor',1],['Guilty face',0],['Terrible liar',1]]);
assert.equal(nsWinnerText({names:four,scores:[1,1,0,0]}),'Maya and Leo');assert.equal(nsWins({names:four,scores:[1,1,0,0]}),'win');assert.equal(nsWinnerText({names:four,scores:[0,0,0,0]}),'Everyone');
const text=nsShareText(g),card=nsCardData(g);assert.ok(text.includes('Leo wins with 600')&&text.includes('?seen=1'));
for(const i of played)assert.ok(!text.includes(movies[i].title)&&!JSON.stringify(card).includes(movies[i].title));
assert.deepEqual(card.cells,['hi','low','hi']);assert.equal(card.score,600);assert.ok(shareCardAlt(card).includes('3 rounds'));
assert.equal(xpForEvent({kind:'seen',id:'seen:a',at:1,rounds:3,solves:1}),36);assert.ok(xpForEvent({kind:'seen',id:'x',at:1,rounds:999,solves:999})<=104);
assert.equal(channelOfEvent('seen:abc'),'seen');
assert.equal(recordDiary(emptyDiary(),{kind:'seen',id:'seen:a',at:Date.UTC(2026,11,16),rounds:3,solves:1}).games.seen,1);

// Saved setup and a saved table
assert.deepEqual(parseNsPrefs(null),nsDefaults);assert.deepEqual(parseNsPrefs('{bad'),nsDefaults);
assert.deepEqual(parseNsPrefs(JSON.stringify({names:['A','B'],pool:'x',rounds:4,laps:9})),nsDefaults);
assert.equal(parseNsPrefs(JSON.stringify({names:Array(20).fill('Bo<b>')})).names.length,8);assert.equal(parseNsPrefs(JSON.stringify({names:['<i>','b','c']})).names[0],'i');
const mid=settleNs(g0,r0,caught),back=parseNsSave(saveNs(mid));
assert.deepEqual({...back,swaps:0},mid);assert.equal(back.swaps,1,'a refresh deals new cards');
assert.notDeepEqual(dealNs(back,bank),dealNs(mid,bank));
assert.equal(parseNsSave(saveNs(g)),null,'a finished table has nothing to carry on');assert.equal(parseNsSave(saveNs(g0)),null);
const raw=JSON.parse(saveNs(mid));for(const bad of [null,'{','[]',JSON.stringify({...raw,names:['a']}),JSON.stringify({...raw,used:[99999]}),JSON.stringify({...raw,round:2}),JSON.stringify({...raw,log:[{outcome:'caught',faker:9,accused:0,gains:[0,0,0,0]}]})])assert.equal(parseNsSave(bad),null);
assert.deepEqual(parseNsSave(JSON.stringify({...raw,scores:[9e9,0,0,0]})).scores,mid.scores,'scores are added up again from the rounds');
console.log('never seen it ok');
