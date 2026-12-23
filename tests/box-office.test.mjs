import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {movies} from '../lib/game.ts';
import {buildPosterIndex,posterMap} from '../lib/poster-peek.ts';
import {poolIndices,practicePools} from '../lib/practice.ts';
import {applyEvent,emptyProgression,xpForEvent} from '../lib/progression.ts';
import {parseChallenge} from '../lib/rewind.ts';
import {boCardData,boChallengeUrl,boDeckSize,boLast,boNights,boPlay,boRound,boShareText,boSolves,boTarget,boTargets,boTitles,boTotal,boWorth,crewCard,crewCards,criticFor,critics,isCriticNight,lastClue,nightSold,parseBoxSave,replayBox,saveBoxBest,soldFor,startBox} from '../lib/box-office.ts';

const posters=posterMap(buildPosterIndex(JSON.parse(readFileSync(new URL('../public/posters/sources.json',import.meta.url)))),movies,movies.keys());
const idsFor=p=>poolIndices(p,'all',i=>posters.has(i)),ids=idsFor('mixed');
const play=(r,m)=>boPlay(r,m,movies);
const right=r=>`g${boRound(r).options.indexOf(boRound(r).id)}`;
const wrong=r=>`g${boRound(r).options.findIndex(o=>o!==boRound(r).id&&!r.out.includes(o))}`;
const fresh=(seed='tests')=>startBox('mixed',seed,ids,movies);
/** Hands out chosen cards and a chosen critic, whatever the seed offered. */
const table=(crew,o={})=>play({...fresh(),crew:crew.slice(1),offer:[crew[0]??'hypeman'],...o},'d0');
const missTitle=r=>{while(r.phase==='play')r=play(r,wrong(r));return r;};

/* Deals: full decks, seeded, in every pool */
for(const {value} of practicePools){
 const r=startBox(value,'seeded',idsFor(value),movies);
 assert.ok(r.deck.length>=boNights*boTitles+9,`${value} has enough titles for a run and a tour`);
 assert.ok(r.deck.length<=boDeckSize);
 assert.equal(new Set(r.deck.map(d=>d.id)).size,r.deck.length);
 assert.equal(r.offer.length,3);assert.equal(new Set(r.offer).size,3);
 assert.deepEqual(startBox(value,'seeded',idsFor(value),movies),r);
}
assert.notDeepEqual(fresh('aaaa').deck,fresh('bbbb').deck);
// A card that can never fire, or always fires, is never offered.
for(let i=0;i<40;i++){
 assert.ok(!startBox('hollywood',`h${i}xx`,idsFor('hollywood'),movies).offer.includes('subtitles'));
 assert.ok(!startBox('indian',`i${i}xx`,idsFor('indian'),movies).offer.includes('subtitles'));
}
assert.equal(new Set(crewCards.map(c=>c.id)).size,crewCards.length);
assert.equal(crewCards.length,22); // the setup screen says so

/* Base sale: seats times hype, by clue */
{
 let r=table([],{offer:['raincheck']});
 assert.equal(soldFor(boWorth(r,movies)),300);
 r=play(r,'c');assert.equal(soldFor(boWorth(r,movies)),200);
 r=play(r,wrong(r));assert.equal(r.clue,2);assert.equal(r.wrong,1);assert.equal(play(r,'c'),r);
 const hit=play(r,right(r));
 assert.equal(hit.phase,'sold');assert.equal(boLast(hit).sold,100);assert.equal(boLast(hit).clue,3);
 const miss=play(r,wrong(r));
 assert.equal(miss.phase,'sold');assert.equal(boLast(miss).sold,0);assert.equal(boLast(miss).clue,0);
}
/* Moves that don't fit the moment change nothing */
{
 const d=fresh();for(const m of ['g0','c','n','t','d7','zz',''])assert.equal(play(d,m),d,m);
 const p=play(d,'d0');for(const m of ['d0','r','n','t'])assert.equal(play(p,m),p,m);
 const w=wrong(p),q=play(p,w);assert.equal(play(q,w),q,'a crossed out title is spent');
}

/* Crew cards */
const sale=(crew,setup=r=>r,o)=>{const r=setup(table(crew,o));return boLast(play(r,right(r)));};
assert.equal(sale(['popcorn']).sold,480);
assert.equal(sale(['hypeman']).sold,500);
assert.equal(sale(['director']).sold,450);
assert.equal(sale(['coldopen']).sold,700);
assert.equal(sale(['coldopen'],r=>play(r,'c')).sold,200);
assert.equal(sale(['slowburn'],r=>play(play(r,'c'),'c')).sold,700);
assert.equal(sale(['matinee']).sold,600);
assert.equal(sale(['messy'],r=>play(r,wrong(r))).sold,600);
assert.equal(sale(['merch','popcorn']).sold,(100+60+60)*3);
// Additions land before multipliers, whatever order the cards were signed in.
assert.equal(sale(['director','hypeman']).sold,sale(['hypeman','director']).sold);
assert.equal(sale(['director','hypeman']).sold,750);
assert.deepEqual(sale(['director','hypeman']).steps.map(s=>s.from),['base','hypeman','director']);
{ // streaks, the third solve of a night and the comeback
 let r=table(['fullhouse','wordofmouth']);const sold=[];
 for(let i=0;i<3;i++){r=play(r,right(r));sold.push(boLast(r).sold);r=play(r,'n');}
 assert.deepEqual(sold,[500,700,2700]);
 let c=play(missTitle(table(['redemption'])),'n');c=play(c,right(c));assert.equal(boLast(c).sold,1200);
 c=play(c,'n');c=play(c,right(c));assert.equal(boLast(c).sold,300);
}
{ // cards that bend the rules
 const s=table(['screening']);assert.equal(s.out.length,1);assert.ok(!s.out.includes(boRound(s).id));
 let u=table(['understudy']);u=play(u,wrong(u));assert.equal(u.clue,0);assert.ok(u.freeUsed);u=play(u,wrong(u));assert.equal(u.clue,1);
 u=play(play(u,right(u)),'n');u=play(u,wrong(u));assert.equal(u.clue,1,'one free miss a night');
}
// Cards that read the hidden title stay out of the live number, so it never leaks the answer.
for(const id of ['throwback','freshprint','oneword','longtitle','subtitles'])assert.equal(soldFor(boWorth(table([id]),movies)),300,id);
{
 const m=movies[boRound(table(['throwback'])).id];
 assert.equal(sale(['throwback']).sold,m.year<2010?800:300);assert.equal(sale(['freshprint']).sold,m.year>=2010?660:300);
}

/* Critics sit on every third night */
assert.deepEqual([0,1,2,3,4,5,8].map(isCriticNight),[false,false,true,false,false,true,true]);
const withCritic=(id,crew=[])=>table(crew.length?crew:['raincheck'],{night:2,critics:[id,...critics.map(c=>c.id).filter(c=>c!==id)]});
assert.equal(criticFor(withCritic('walkout'),2).id,'walkout');
assert.equal(withCritic('latecomer').clue,1);
{const w=withCritic('walkout');assert.equal(lastClue(w),1);assert.equal(play(play(w,wrong(w)),wrong(play(w,wrong(w)))).phase,'sold');}
assert.equal(soldFor(boWorth(withCritic('skeptic'),movies)),100);
assert.equal(soldFor(boWorth(withCritic('smallroom'),movies)),120);

/* A run: miss the target and it closes, make all six and you choose */
{
 let r=play(fresh(),'d0');
 for(let i=0;i<3;i++)r=play(missTitle(r),'n');
 assert.equal(r.phase,'over');assert.equal(r.cleared,0);assert.equal(boTotal(r),0);
 let k=table(['raincheck']);for(let i=0;i<3;i++)k=play(missTitle(k),'n');
 assert.equal(k.phase,'draft');assert.equal(k.night,1);assert.equal(k.cleared,1);assert.ok(k.rainUsed);assert.equal(k.rainNight,0);
 k=play(k,'d0');for(let i=0;i<3;i++)k=play(missTitle(k),'n');
 assert.equal(k.phase,'over','only once a run');
}
const strong=['director','hypeman','wordofmouth','onetake','sleeper','popcorn','fullhouse','finale','matinee','coldopen','merch'],rank=id=>(strong.indexOf(id)+99)%99;
const draft=r=>`d${r.offer.indexOf([...r.offer].sort((a,b)=>rank(a)-rank(b))[0])}`;
const perfect=(r,until)=>{while(!until(r)&&r.phase!=='over')r=play(r,r.phase==='draft'?r.offer.length?draft(r):'n':r.phase==='play'?right(r):r.phase==='sold'?'n':'t');return r;};
let wins=0;
for(let i=0;i<30;i++)if(perfect(fresh(`run${i}`),r=>r.phase==='won').phase==='won')wins++;
// The deck follows the clue bank, so these 30 seeds move when clues change (about 85% sell out over 300).
assert.ok(wins>=22,`clue-one play with a sensible crew should nearly always sell out (${wins}/30)`);
{
 const seed=Array.from({length:30},(_,i)=>`run${i}`).find(s=>perfect(fresh(s),r=>r.phase==='won').phase==='won');
 const won=perfect(fresh(seed),r=>r.phase==='won');
 assert.equal(won.cleared,6);assert.equal(won.crew.length,6);assert.equal(new Set(won.crew).size,6);assert.equal(won.log.length,18);assert.equal(boSolves(won),18);
 assert.equal(boTotal(won),[0,1,2,3,4,5].reduce((s,n)=>s+nightSold(won,n),0));
 const tour=play(won,'t');assert.equal(tour.phase,'draft');assert.equal(tour.night,6);assert.ok(boTarget(6)>boTarget(5));
 const end=perfect(won,r=>r.phase==='over');assert.equal(end.phase,'over');assert.ok(end.log.length<=end.deck.length);

 /* A save replays to exactly the same table */
 const live={pool:won.pool,seed:won.seed,moves:won.moves,id:'x',target:5};
 assert.deepEqual(replayBox(live,ids,movies),won);
 assert.deepEqual(parseBoxSave(JSON.stringify({bests:{},live})).live,live);

 /* Links and share text carry no titles */
 const text=boShareText(won),link=parseChallenge(new URL(boChallengeUrl(won)).searchParams.get('box'));
 assert.deepEqual(link,{pool:'mixed',seed,target:boTotal(won)});
 for(const x of won.log)assert.ok(!text.includes(movies[x.id].title)||movies[x.id].title.length<4);
 assert.equal(boCardData(won,true).cells.length,18);assert.equal(boCardData(won,true).badge,'NEW BEST');

 const first=saveBoxBest({bests:{},live:null},won);assert.ok(first.isBest);assert.deepEqual(first.save.bests.mixed,{score:boTotal(won),nights:6});
 assert.ok(!saveBoxBest(first.save,won).isBest);
}
assert.ok(boTargets.every((t,i)=>!i||t>boTargets[i-1]));

/* Shuffles: two a run, never a card you own */
{
 const a=fresh('shuffle'),b=play(a,'r'),c=play(b,'r');
 assert.equal(c.shuffles,0);assert.equal(play(c,'r'),c);assert.notDeepEqual(a.offer,b.offer);
 for(let i=0;i<40;i++){const r=perfect(fresh(`own${i}`),x=>x.night===3&&x.phase==='draft');if(r.phase==='draft')assert.ok(r.offer.every(o=>!r.crew.includes(o)&&crewCard(o)));}
}

/* Broken saves load as empty */
for(const raw of [null,'','nope','[]','{"live":{"pool":"mixed","seed":"tests","moves":["x9"]}}','{"live":{"pool":"zzz","seed":"tests","moves":["d0"]}}','{"live":{"pool":"mixed","seed":"../..","moves":["d0"]}}','{"bests":{"mixed":{"score":-4}}}'])assert.deepEqual(parseBoxSave(raw),{bests:{},live:null},String(raw));

/* XP */
const ev=(o={})=>({kind:'box',id:'bo:1',at:1,nights:0,solves:0,won:false,...o});
assert.equal(xpForEvent(ev()),5);assert.equal(xpForEvent(ev({nights:6,solves:18,won:true})),5+72+72+40);
{const s=applyEvent(emptyProgression(),ev({nights:2,solves:5}));const st=s.state??s;assert.equal((applyEvent(st,ev({nights:2,solves:5})).state??applyEvent(st,ev({nights:2,solves:5}))).xp,st.xp);}
console.log('Box Office rules passed: deals, sales, crew cards, critics, runs, saves, links and XP');
