import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {movies,activeMovieIds} from '../lib/game.ts';
import {buildPosterIndex,posterMap} from '../lib/poster-peek.ts';
import {poolIndices} from '../lib/practice.ts';
import {peopleOf} from '../lib/redstring.ts';
import {parseChallenge} from '../lib/rewind.ts';
import {shareCardAlt} from '../lib/share-card.ts';
import {applyEvent,emptyProgression,xpForEvent} from '../lib/progression.ts';
import {buildScenes,creditsOf,crosses,cutPoster,dcBest,dcCardData,dcChallengeUrl,dcCleanBonus,dcMarks,dcMultiplier,dcScenes,dcShareText,fitting,flightAt,inAir,letFall,oneWordTitle,parseDcBests,saveDcBest,sceneDone,splitBox,startCut,toLocal,wrapScene,wrongBecause} from '../lib/directors-cut.ts';

const posters=posterMap(buildPosterIndex(JSON.parse(readFileSync(new URL('../public/posters/sources.json',import.meta.url)))),movies,movies.keys());
const has=i=>posters.has(i),active=new Set(activeMovieIds);
const allOf=pool=>[...posters.keys()].filter(i=>active.has(i)||!!creditsOf(movies[i])).filter(i=>pool==='mixed'?movies[i].region!=='tv':movies[i].region===pool);
const deal=(pool,seed)=>buildScenes(poolIndices(pool,'all',has),allOf(pool),movies,seed);
const seeds=Array.from({length:12},(_,i)=>`s${i.toString(36)}x${(i*7919).toString(36)}`);

// Every pool and seed deals ten playable scenes whose right and wrong posters really are right and wrong.
const kinds=new Set();
for(const pool of ['mixed','indian','hollywood','tv'])for(const seed of seeds){
 const scenes=deal(pool,seed);
 assert.equal(scenes.length,dcScenes,`${pool}.${seed}`);
 assert.deepEqual(scenes.filter(s=>s.kind==='clue').length,3);
 assert.equal(scenes.at(-1).kind,'frenzy');
 const rules=scenes.map(s=>s.rule).filter(Boolean);assert.equal(new Set(rules).size,rules.length,'no rule twice');
 for(const s of scenes){
  kinds.add(s.kind);
  assert.ok(s.flights.every(f=>has(f.id)));
  assert.equal(s.length,Math.max(...s.flights.map(f=>f.at+f.air)));
  for(const f of s.flights){
   const m=movies[f.id],y=m.year;
   if(s.kind==='star'||s.kind==='director'){const t=creditsOf(m);assert.ok(t);assert.equal(f.fits,(s.kind==='star'?t.cast:t.director.split(/\s*,\s*/)).includes(s.rule));if(!f.fits)assert.ok(!peopleOf(t).has(s.rule));}
   if(s.kind==='language')assert.equal(f.fits,s.rule.startsWith(`${m.language} `));
   if(s.kind==='title')assert.equal(f.fits,oneWordTitle(m.title));
   if(s.kind==='number')assert.equal(f.fits,/\d/.test(m.title));
   if(s.kind==='year'){
    const n=Number(/\d+/.exec(s.rule)[0]),from=n<100?1900+n:n;
    assert.equal(f.fits,s.rule.startsWith('Before')?y<n:s.rule.endsWith('or later')?y>=n:y>=from&&y<from+10,`${s.rule} ${m.title} ${y}`);
   }
   if(s.kind==='frenzy')assert.ok(f.fits);
   for(const t of [0,f.air/2,f.air]){const p=flightAt(f,t);assert.ok(p.x>=0&&p.x<=1&&p.y>=0&&p.y<=.9);}
   assert.ok(f.air>=2300,'always time to read the title');
  }
  if(s.kind==='clue'){
   assert.equal(s.clues.length,3);assert.equal(s.clueAt.length,3);assert.equal(fitting(s).length,1);
   for(const [k,at] of s.clueAt.entries())assert.equal(s.flights.filter(f=>f.fits&&f.at>=at&&f.at<(s.clueAt[k+1]??Infinity)).length,1,'the right poster flies once per clue');
  }else if(s.kind!=='frenzy'){
   assert.ok(fitting(s).length>=4&&s.flights.some(f=>!f.fits));
   assert.equal(new Set(s.flights.map(f=>f.id)).size,s.flights.length);
   for(let t=0;t<s.length;t+=100)assert.ok(s.flights.filter(f=>inAir(f,t)).length<=6);
  }
 }
}
assert.deepEqual([...kinds].sort(),['clue','director','frenzy','language','number','star','title','year']);
assert.deepEqual(deal('mixed','abcd'),deal('mixed','abcd'));
assert.notDeepEqual(deal('mixed','abcd'),deal('mixed','abce'));

// Scoring: streaks multiply, one swipe through several pays extra, a wrong cut costs a take.
const fl=(id,fits)=>({id,fits,at:0,air:3000,x0:.5,x1:.5,rise:.7,spin:0,tilt:0});
const sc=(kind,flights)=>({kind,lead:'',rule:'r',clues:kind==='clue'?['a','b','c']:[],clueAt:[],flights,length:3000});
const A=sc('year',[fl(1,true),fl(2,true),fl(3,false),fl(4,false),fl(5,false)]),B=sc('clue',[fl(6,true),fl(7,false),fl(6,true)]),F=sc('frenzy',[fl(8,true),fl(9,true)]);
let r=startCut('mixed','abcd',[A,B,F]);
r=cutPoster(r,1);assert.equal(r.points,100);
assert.equal(cutPoster(r,1),r,'a poster is cut once');assert.equal(cutPoster(r,99),r);
r=cutPoster(r,2,{nth:2});assert.equal(r.points,250);assert.equal(r.streak,2);
assert.ok(sceneDone(r));r=wrapScene(r);assert.equal(r.points,250+dcCleanBonus);assert.equal(r.scene,1);
let late=cutPoster(r,6,{clue:2});assert.equal(late.points-r.points,100);
r=cutPoster(r,7);assert.equal(r.takes,2);assert.equal(r.streak,0);
r=cutPoster(r,6,{clue:1});const before=r.points;r=wrapScene(r);assert.equal(r.points,before,'a messy scene pays no bonus');
r=cutPoster(r,8);r=cutPoster(r,9,{nth:2});assert.equal(r.points,before+50+100);
r=wrapScene(r);assert.ok(r.over&&r.takes>0);assert.equal(wrapScene(r),r);assert.equal(cutPoster(r,8),r);
assert.deepEqual(dcMarks(r),['clean','some','clean']);
assert.equal(letFall({...r,streak:5}).streak,0);
let dead=startCut('mixed','abcd',[A,B,F]);for(const id of [3,4,5])dead=cutPoster(dead,id);
assert.ok(dead.over);assert.equal(dead.takes,0);assert.deepEqual(dcMarks(dead),['none']);
assert.deepEqual([0,3,4,9,15].map(dcMultiplier),[1,1,2,3,4]);
assert.equal(startCut('mixed','abcd',[A,B,F],true).scenes.length,2,'still frames skip the frenzy');
assert.equal(wrongBecause(A,{title:'x',year:1999,language:'English'}),'1999');

// The blade.
assert.ok(crosses({x:-50,y:0},{x:50,y:0},20,30));assert.ok(!crosses({x:-50,y:40},{x:50,y:40},20,30));
assert.ok(crosses({x:1,y:1},{x:2,y:2},20,30),'a swipe inside counts');assert.ok(!crosses({x:-50,y:0},{x:-20,y:0},20,30));
const back=toLocal({x:10,y:20},{x:10,y:10,angle:Math.PI/2});assert.ok(Math.abs(back.x-10)<1e-9&&Math.abs(back.y)<1e-9);
const area=p=>Math.abs(p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a.x*b.y-b.x*a.y;},0))/2;
for(const [at,dir] of [[{x:0,y:0},{x:1,y:0}],[{x:50,y:75},{x:1,y:-1}],[{x:-50,y:0},{x:0,y:1}],[{x:0,y:0},{x:0,y:0}],[{x:20,y:-60},{x:3,y:7}]]){
 const [a,b]=splitBox(100,150,at,dir);assert.ok(Math.abs(area(a)+area(b)-15000)<1e-6);assert.ok(Math.min(area(a),area(b))>1500,'no slivers');
}

// Bests, links, cards and XP.
assert.deepEqual(parseDcBests('nope'),{});assert.deepEqual(parseDcBests('{"bests":{"mixed":5,"tv-still":"x","indian":-1}}'),{mixed:5});
const saved=saveDcBest({mixed:5},r);assert.ok(saved.isBest);assert.equal(dcBest(saved.bests,'mixed',false),r.points);
assert.equal(dcBest(saveDcBest({mixed:9999},{...r,still:true}).bests,'mixed',true),r.points,'still frames keep their own best');
const url=new URL(dcChallengeUrl(r));assert.deepEqual(parseChallenge(url.searchParams.get('cut')),{pool:'mixed',seed:'abcd',target:r.points});
assert.equal(new URL(dcChallengeUrl({...r,still:true})).searchParams.get('still'),'1');
assert.match(dcShareText(r),/🟩🟨🟩/);
assert.match(shareCardAlt(dcCardData(r,true)),/3 scenes/);
assert.equal(xpForEvent({kind:'cut',id:'a',at:1,hits:0,clean:0,won:false}),5);
assert.equal(xpForEvent({kind:'cut',id:'a',at:1,hits:999,clean:999,won:true}),5+120+60+20);
const ev={kind:'cut',id:'cut:1',at:1,hits:10,clean:2,won:true},first=applyEvent(emptyProgression(),ev);
assert.equal(first.award.xp>0,true);assert.ok(applyEvent(first.state,ev).award.duplicate);
console.log('directors-cut ok');
