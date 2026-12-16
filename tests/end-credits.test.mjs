import assert from 'node:assert/strict';
import {diaryKey,emptyDiary,gameIds,gameOf,parseDiary,recordDiary,rightIn,seedDiary} from '../lib/diary.ts';
import {auditions,bests,castRole,chemistry,cleanName,decodeFilm,ecMinGames,ecPeak,ecReady,ecShareText,ecTop,ecTotal,encodeFilm,filmUrl,makeFilm,roleIds,roles,roleWhy,rollOf,sampleFilm,sceneMs,scenesOf,topQuiz} from '../lib/end-credits.ts';
import {mascots} from '../lib/end-credits-art.ts';
import {channels} from '../lib/channels.ts';
import {emptyProgression,progressionStorageKey} from '../lib/progression.ts';
import {awardProgress} from '../lib/progression-store.ts';

const at=(h,day=16)=>new Date(2026,11,day,h,5).getTime();
const memory=(init={})=>{const m=new Map(Object.entries(init));return {getItem:k=>m.get(k)??null,setItem:(k,v)=>void m.set(k,v),m};};

// Every game on the TV, plus Quick Five, has a place in the diary.
assert.deepEqual([...gameIds].sort(),[...channels.map(c=>c.id),'five'].sort());

// Awards write the diary once each, in the right hour and day.
{
 const s=memory();
 awardProgress({kind:'cap',id:`cap:${at(23)}`,at:at(23),hits:12,bestStreak:4},s);
 awardProgress({kind:'cap',id:`cap:${at(23)}`,at:at(23),hits:12,bestStreak:4},s); // a repeat counts for nothing
 awardProgress({kind:'round',id:`p${at(1,17)}:1`,at:at(1,17),mode:'classic',solvedOn:1,streak:1,tv:false},s);
 awardProgress({kind:'run',id:`r${at(1,17)}`,at:at(1,17),mode:'classic',rounds:5,solved:1,total:300,bestStreak:1},s);
 const d=parseDiary(s.m.get(diaryKey));
 assert.deepEqual(d.games,{cap:1,practice:1});assert.equal(d.right,13);
 assert.equal(d.hours[23],1);assert.equal(d.hours[1],1);assert.equal(d.hours.reduce((a,b)=>a+b),2);
 assert.deepEqual(d.days,['2026-12-16','2026-12-17']);assert.equal(d.since,at(23));
}
// A blocked diary never blocks the XP.
{
 const s=memory(),set=s.setItem;s.setItem=(k,v)=>{if(k===diaryKey)throw Error('full');set(k,v);};
 assert.ok(awardProgress({kind:'cap',id:'cap:1',at:at(9),hits:1,bestStreak:1},s));assert.ok(s.m.get(progressionStorageKey));
}
// Someone who already played gets a diary rebuilt from the log, without counting the new game twice.
{
 const p=emptyProgression();p.events=[`p${at(22)}:1`,`r${at(22)}`,`qf:abc:${at(0)}`,`bo:abc:${at(2)}`,`bo:abc:${at(2)}:tour`,'d:2026-12-01','sw:2026-12-01','mystery:1'];p.stats.matches=6;p.stats.solves=40;p.stats.practiceRuns=3;p.stats.dailyPlayed=1;p.xp=900;
 const d=seedDiary(p,at(12,20));
 assert.deepEqual(d.games,{practice:3,five:1,box:1,daily:1,rooms:6});assert.equal(d.right,40);
 assert.equal(d.hours[22],1);assert.equal(d.hours[0],1);assert.equal(d.hours[2],1);assert.ok(d.days.includes('2026-12-01'));
 const s=memory({[progressionStorageKey]:JSON.stringify(p)});
 awardProgress({kind:'five',id:`qf:x:${at(3)}`,at:at(3),solves:2,points:500},s);
 assert.equal(parseDiary(s.m.get(diaryKey)).games.five,2);
}
assert.equal(gameOf({kind:'sweep',id:'sw:1'}),null);assert.equal(gameOf({kind:'box',id:'bo:1:tour'}),null);assert.equal(gameOf({kind:'match',id:'m:1'}),'rooms');
assert.equal(rightIn({kind:'run',id:'r1',at:1,mode:'classic',rounds:5,solved:5,total:1,bestStreak:1}),0);
// Broken saves
for(const raw of [null,'','nope','3','[]{'])assert.equal(parseDiary(raw),null);
assert.deepEqual(parseDiary('{"games":{"cap":-3,"claw":"9","evil":4},"hours":[1,"x"],"days":["2026-12-01","<b>",4],"right":1e99}').games,{});
assert.equal(recordDiary(emptyDiary(),{kind:'claw',id:'claw:1',at:NaN,hits:1,won:false}).games.claw,1);

/* ---------- Films ---------- */
const film=(o={})=>({...sampleFilm,level:3,right:5,days:1,solves:0,first:0,streak:0,daily:0,blitz:0,survival:0,wins:0,awards:0,hours:Array(24).fill(0),...o,games:{...Object.fromEntries(gameIds.map(id=>[id,0])),...(o.games??{cap:1,claw:1,practice:1})}});
assert.equal(ecReady(film({games:{cap:ecMinGames-1}})),false);assert.equal(ecReady(film({games:{cap:ecMinGames}})),true);
assert.deepEqual(scenesOf(film()),['leader','total','top','role','roll','poster']); // nothing to show, no scene
assert.equal(scenesOf(sampleFilm).length,9);
for(const s of scenesOf(sampleFilm))assert.ok(sceneMs[s]>=0);
assert.equal(sceneMs.poster,0);assert.equal(sceneMs.top,0); // the two that wait for a tap
{
 const p=emptyProgression();p.xp=500;p.stats.solves=10;p.stats.firstClueSolves=99;
 const d=emptyDiary();d.games={cap:2,claw:1};d.hours[5]=2;d.hours[9]=1;
 const f=makeFilm(d,p,'  Max\u0000‮  the   Very Long Name Indeed ');
 assert.equal(f.first,10);assert.equal(f.right,10);assert.equal(ecTotal(f),3);assert.equal(ecPeak(f),5);assert.equal(f.hours[5],9);assert.ok(f.hours[9]>0);
 assert.ok(Array.from(f.name).length<=16);assert.doesNotMatch(f.name,/[\u0000-\u001f‮]|\s{2}/);
 d.hours=Array(24).fill(0);d.hours[4]=2;assert.equal(ecPeak(makeFilm(d,p)),null); // two games are not a habit
}
assert.equal(cleanName(null),'');assert.equal(cleanName('😀'.repeat(40)),'😀'.repeat(16));

// Links survive the round trip, and nothing odd gets in.
{
 const f={...sampleFilm,name:'Zoë & Co'},u=new URL(filmUrl(f));
 assert.deepEqual(decodeFilm(u.searchParams.get('credits'),u.searchParams.get('by')),f);
 const code=encodeFilm(sampleFilm),[v,a,b,h]=code.split('.');
 for(const bad of [null,'','1',`2.${a}.${b}.${h}`,`${code}.x`,`1.${a}.${b}.123`,`1.${a}-1.${b}.${h}`,`1.${a}.${b}-1-1-1.${h}`,`1.${a}.1-2.${h}`,`1.${a.replace(/^\w+/,'zzzzz')}.${b}.${h}`,`1.${a}.${b.replace(/^\w+/,'-5')}.${h}`,`1.${a.replace(/^\w+/,'0')}.${b}.${h}`,`1.${a}.${b.replace(/[^-]+/g,'0')}.${h}`])assert.equal(decodeFilm(bad),null,String(bad));
 assert.ok(code.length<140);
}

/* ---------- Casting ---------- */
const casts={
 breakout:film(),
 sniper:film({solves:20,first:12}),
 night:film({hours:[9,9,4,...Array(21).fill(0)]}),
 ensemble:film({games:{rooms:5,main:2,cap:1}}),
 regular:film({games:{daily:9,scratch:3},daily:9}),
 stunt:film({games:{cap:6,scroll:5,claw:1}}),
 detective:film({games:{practice:6,read:4,claw:1}}),
 roller:film({games:{claw:8,box:2,cap:1}}),
 everyone:film({games:Object.fromEntries(gameIds.slice(0,13).map(id=>[id,1]))}),
 survivor:film({survival:24,games:{practice:3,cap:2}}),
};
for(const id of roleIds){
 assert.equal(castRole(casts[id]).id,id,`${id}: ${JSON.stringify(auditions(casts[id]))}`);
 const r=roles[id];assert.ok(roles[r.costar]&&r.costar!==id);assert.ok(mascots[id].length>2);
 assert.ok(roleWhy(casts[id],id).length>8);assert.doesNotMatch(roleWhy(casts[id],id),/NaN|undefined/);
 // Text on the role colour has to be readable (WCAG AA for body text).
 const lum=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2];},[x,y]=[lum(r.bg),lum(r.ink)].sort((p,q)=>q-p);
 assert.ok((x+.05)/(y+.05)>=4.5,`${id} contrast`);
 for(const s of mascots[id])assert.doesNotMatch(s.d,/NaN|undefined/);
}

// The quiz has one right answer, always on offer, and stays the same for the same film.
{
 const q=topQuiz(sampleFilm);assert.equal(q.answer,'scroll');assert.equal(new Set(q.options).size,4);assert.ok(q.options.includes('scroll'));assert.deepEqual(topQuiz(sampleFilm),q);
 assert.equal(topQuiz(film()),null); // a three-way tie has no answer
 assert.equal(topQuiz(film({games:{cap:3}})),null);
 const two=topQuiz(film({games:{cap:3,claw:1}}));assert.equal(new Set(two.options).size,4);
}
assert.deepEqual(ecTop(sampleFilm).slice(0,2).map(t=>t.id),['scroll','cap']);
assert.ok(bests(sampleFilm).length<=4&&bests(sampleFilm).length>0);assert.equal(bests(film()).length,0);
for(const f of [...Object.values(casts),sampleFilm])for(const {job,names} of rollOf(f)){assert.ok(job&&names.length);for(const n of names)assert.doesNotMatch(n,/NaN|undefined/);}

// Chemistry is mutual, bounded, and higher for people who play alike.
{
 const all=Object.values(casts);
 for(const a of all)for(const b of all){const c=chemistry(a,b);assert.equal(c.score,chemistry(b,a).score);assert.ok(c.score>=4&&c.score<=99&&c.title&&c.line);}
 assert.ok(chemistry(sampleFilm,sampleFilm).score>chemistry(casts.roller,casts.detective).score);
}
assert.match(ecShareText(sampleFilm),/\?credits=1\./);
console.log('end-credits: ok');
