import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {movies} from '../lib/game.ts';
import {peopleOf,rsBank} from '../lib/redstring.ts';
import {emptyProgression,xpForEvent} from '../lib/progression.ts';
import {channelOfEvent} from '../lib/channels.ts';
import {bandOf,bestOf,canMelt,castClue,decodeWm,encodeWm,findTitles,finishWm,genresOf,heatInk,hideTitle,lensColor,lensColumns,newHunt,parseWmLink,parseWmSave,playWm,readHeat,replayWm,startWm,titleShape,wmAnswer,wmBank,wmCardData,wmFacts,wmGuesses,wmHideText,wmIdeas,wmLevels,wmLink,wmPoints,wmPools,wmShareText,wmTrail,wmYears,writeWmSave} from '../lib/warmer.ts';

const id=t=>{const i=wmBank.findIndex(x=>x.title===t);assert.ok(i>=0,t);return i;};
const hunt=(level,code,target=0)=>({level,code,target});

/* ---------- The bank ---------- */
const famous=JSON.parse(readFileSync(new URL('../data/famous-credits.json',import.meta.url),'utf8'));
assert.equal(wmBank.length,rsBank.length+famous.length);
assert.deepEqual(wmBank.slice(0,rsBank.length),rsBank,'the snapshot keeps its order, so other games never move');
assert.equal(new Set(wmBank.map(t=>t.title+t.year)).size,wmBank.length);
const words=new Set(rsBank.flatMap(t=>genresOf(t)));
for(const f of famous){
 assert.ok(movies.some(m=>m.title===f.title&&m.year===f.year&&m.region!=='tv'),`${f.title} is in the main bank`);
 assert.ok(f.director&&f.cast.length>=3&&f.cast.length<=4&&new Set(f.cast).size===f.cast.length,f.title);
 for(const g of genresOf(f))assert.ok(words.has(g),`${f.title}: ${g}`);
}
// Every movie in the main bank can be guessed.
for(const m of movies)if(m.region!=='tv')assert.ok(wmBank.some(t=>t.title===m.title&&t.year===m.year),m.title);
// Links stand for one title each.
assert.equal(new Set(wmBank.map((_,i)=>hideTitle(i).code)).size,wmBank.length);

/* ---------- Heat ---------- */
for(let n=0;n<4000;n++){
 const a=(n*7919)%wmBank.length,b=(n*104729+13)%wmBank.length,r=readHeat(a,b),s=readHeat(b,a);
 if(a===b){assert.equal(r.deg,100);continue;}
 assert.ok(r.deg>=1&&r.deg<100);assert.equal(r.deg,s.deg,'heat works both ways');assert.equal(r.when+s.when,0);
 for(const p of r.people)assert.ok(peopleOf(wmBank[a]).has(p)&&peopleOf(wmBank[b]).has(p));
 for(const g of r.genres)assert.ok(genresOf(wmBank[a]).includes(g)&&genresOf(wmBank[b]).includes(g));
}
assert.ok(readHeat(id('Pulp Fiction'),id('Reservoir Dogs')).deg>readHeat(id('Frozen'),id('Reservoir Dogs')).deg);
assert.ok(readHeat(id('Shrek 2'),id('Shrek the Third')).deg>=80);
assert.ok(readHeat(id('Pathaan'),id('Skyfall')).deg<40,'another industry halves the heat');
assert.deepEqual([0,17,18,40,66,99,100].map(d=>bandOf(d).label),['Freezing','Freezing','Cold','Lukewarm','Hot','On fire','Found it']);

/* ---------- Colour ---------- */
const lum=c=>{const [r,g,b]=c.match(/\d+/g).map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;});return .2126*r+.7152*g+.0722*b;};
for(let d=0;d<=100;d++)assert.ok((lum(heatInk(d))+.05)/(lum('11 12 20')+.05)>=5,`dark text on ${d} degrees`);
for(const l of [0,.5,1])for(const h of [0,.5,1])assert.ok(lensColor(l,h).every(v=>Number.isInteger(v)&&v>=0&&v<=255));
for(let d=1;d<=100;d++)assert.ok(lensColumns(d)>=lensColumns(d-1));
assert.ok(lensColumns(80)<=24,'the camera never spells the title out');

/* ---------- A hunt ---------- */
for(const l of wmLevels){
 assert.ok(wmPools[l.value].length>=60);
 const got=new Set(Array.from({length:300},(_,i)=>wmAnswer(hunt(l.value,`seed${i}`))));
 assert.ok(got.size>50);for(const i of got)assert.ok(wmPools[l.value].includes(i));
}
assert.ok(wmPools.hits.includes(id('Titanic'))&&wmPools.indian.includes(id('RRR'))&&!wmPools.hits.includes(id('RRR')));
const h=hunt('hits','abcd23'),target=wmAnswer(h);
let s=startWm();
assert.equal(wmPoints(s),1000);assert.ok(canMelt(s,0)&&canMelt(s,1)&&!canMelt(s,2));
assert.equal(playWm(h,s,{ice:2}),s);
const cold=wmPools.hits.filter(i=>i!==target);
for(let i=0;i<4;i++)s=playWm(h,s,{guess:cold[i]});
assert.equal(wmPoints(s),680);assert.equal(playWm(h,s,{guess:cold[0]}),s,'no title twice');assert.equal(playWm(h,s,{guess:99999}),s);
const six=playWm(h,s,{ice:2});
assert.equal(six.lineup.length,6);assert.equal(new Set(six.lineup).size,6);assert.ok(six.lineup.includes(target));
for(const g of s.guesses)assert.ok(!six.lineup.includes(g.id));
assert.equal(wmPoints(six),480);assert.equal(playWm(h,six,{ice:2}),six);
const iced=playWm(h,six,{ice:0});assert.ok(iced.who.length>5);assert.equal(playWm(h,iced,{guess:cold[9]}).who,iced.who);
const won=playWm(h,iced,{guess:target});
assert.equal(won.end,'found');assert.equal(wmPoints(won),380);assert.equal(bestOf(won),100);assert.equal(playWm(h,won,{guess:cold[20]}),won);
let lost=startWm();for(let i=0;i<wmGuesses;i++)lost=playWm(h,lost,{guess:cold[i]});
assert.equal(lost.end,'lost');assert.equal(wmPoints(lost),0);

// What the notes say is always true of the answer, and ideas never give it away.
for(let n=0;n<150;n++){
 const l=wmLevels[n%3].value,x=hunt(l,`fact${n}`),t=wmAnswer(x),a=wmBank[t];let st=startWm();
 for(let k=0;k<9;k++){
  const ideas=wmIdeas(x,st);assert.equal(ideas.length,4);assert.equal(new Set(ideas).size,4);assert.ok(!ideas.includes(t));
  for(const i of ideas)assert.ok(!st.guesses.some(g=>g.id===i));
  if(k===0&&l!=='deep')assert.ok(ideas.some(i=>readHeat(i,t).deg>=34),`${a.title} has a warm idea`);
  st=playWm(x,st,{guess:ideas[k%4]});
  const f=wmFacts(st);
  assert.ok(f.from<=a.year&&a.year<=f.to);assert.ok(f.genres.every(g=>genresOf(a).includes(g))&&f.not.every(g=>!genresOf(a).includes(g)));
  assert.ok(f.people.every(p=>peopleOf(a).has(p)));
  assert.ok(f.language===a.language||f.language.startsWith('Not ')&&f.language!==`Not ${a.language}`);
 }
}
assert.deepEqual([wmFacts(startWm()).from,wmFacts(startWm()).to],[...wmYears]);

/* ---------- Clues ---------- */
assert.equal(titleShape('The Dark Knight'),'T__ D___ K_____');assert.equal(titleShape('Toy Story 2'),'T__ S____ 2');assert.equal(titleShape('Spider-Man'),'S_____-M__');
for(let i=0;i<wmBank.length;i++){const c=castClue(i,[]);assert.ok(c.length>8,wmBank[i].title);assert.ok(wmBank[i].title.length<4||!c.toLowerCase().includes(wmBank[i].title.toLowerCase())||wmBank[i].title==='Vikram',`${wmBank[i].title}: ${c}`);}

/* ---------- Typing ---------- */
for(const [typed,title] of [['titanic','Titanic'],['dark knight','The Dark Knight'],['incepton','Inception'],['znmd','Zindagi Na Milegi Dobara'],['spiderman 2','Spider-Man 2'],['up','Up'],['i','I'],['se7en','Se7en'],['les miserables','Les Misérables']])assert.equal(wmBank[findTitles(typed,1)[0]]?.title,title,typed);
assert.deepEqual(findTitles(''),[]);assert.deepEqual(findTitles('zzzzqq'),[]);
for(let i=0;i<wmBank.length;i++)assert.equal(wmBank[findTitles(wmBank[i].title,1)[0]].title.toLowerCase(),wmBank[i].title.toLowerCase());

/* ---------- Links and saves ---------- */
assert.deepEqual(parseWmLink(wmLink({...h,target:480}).split('?warm=')[1]),{...h,target:480});
const mine=hideTitle(id('Inception'));assert.equal(wmAnswer(mine),id('Inception'));assert.ok(!/inception/i.test(wmHideText(mine)));
for(const bad of [null,'','1','hits','hits.abcd23','hits.ABCD.3','me.zzzz.0.1','me.0000.0x','tv.abcd.0','hits.abcd23.99999'])assert.equal(parseWmLink(bad),null,String(bad));
assert.equal(parseWmLink('hits.abcd23.9999').target,1000);
const moves=[{guess:cold[0]},{ice:1},{guess:cold[1]}];
assert.deepEqual(decodeWm(encodeWm(moves)),moves);assert.equal(decodeWm('????'),null);assert.equal(replayWm(h,[...moves,{ice:1}]),null);
let save=parseWmSave(null);assert.equal(save.level,'hits');
save={...save,open:{hunt:h,moves}};assert.deepEqual(parseWmSave(writeWmSave(save)),save);
for(const bad of ['nope','[]','null','{"bests":5,"streak":"x","seen":7,"open":{"hunt":"hits.abcd23.0","moves":"i2"}}']){const p=parseWmSave(bad);assert.equal(p.open,null);assert.equal(p.streak,0);}
const done=finishWm(save,h,won);assert.deepEqual([done.isBest,done.save.bests.hits,done.save.streak,done.save.open],[true,380,1,null]);
assert.equal(finishWm(done.save,h,lost).save.streak,0);assert.equal(finishWm(done.save,h,won).isBest,false);
assert.deepEqual(finishWm(save,mine,playWm(mine,startWm(),{guess:id('Inception')})).save.bests,{},'a friend’s pick never sets a best');
const order=['same1','same1','other2'];let k=0;const seen=[hideTitle(wmAnswer(hunt('hits','same1'))).code];
assert.notEqual(wmAnswer(newHunt('hits',seen,()=>order[k++]??`x${k}yz`)),wmAnswer(hunt('hits','same1')));

/* ---------- Sharing ---------- */
const text=wmShareText(h,won),card=wmCardData(h,won,true);
assert.equal([...wmTrail(won)].length,5);assert.ok(text.includes('Found it in 5 guesses, 2 clues melted')&&text.endsWith('?warm=hits.abcd23.380'));
for(const g of won.guesses)if(wmBank[g.id].title.length>3)assert.ok(!text.includes(wmBank[g.id].title)&&!JSON.stringify(card).includes(wmBank[g.id].title));
assert.equal(card.cells.length,5);assert.equal(card.cells.at(-1),'hi');assert.match(wmShareText(h,lost),/went cold/);

/* ---------- XP ---------- */
assert.equal(xpForEvent({kind:'warm',id:'warm:hits.a',at:0,found:true,points:1000,friend:false}),70);
assert.equal(xpForEvent({kind:'warm',id:'warm:me.a',at:0,found:true,points:1000,friend:true}),15);
assert.equal(xpForEvent({kind:'warm',id:'warm:hits.a',at:0,found:false,points:0,friend:false}),8);
assert.equal(channelOfEvent('warm:hits.abcd23'),'warm');assert.ok(emptyProgression());
console.log('warmer: ok');
