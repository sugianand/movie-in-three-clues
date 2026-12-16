import assert from 'node:assert/strict';
import {emojiPlots} from '../lib/emoji-plots.ts';
import {movies,activeMovieIds} from '../lib/game.ts';
import {poolIndices,practicePools} from '../lib/practice.ts';
import {parseChallenge} from '../lib/rewind.ts';
import {shareCardAlt} from '../lib/share-card.ts';
import {applyEvent,emptyProgression,xpForEvent} from '../lib/progression.ts';
import {dmShareText,dmUrl,emojisIn,helpLor,judge,lorCardData,lorMaxEmoji,lorRunLength,lorShareText,lorThread,lorTotal,lorWorth,nextLor,parseDm,parseLorBests,playLor,plotFor,roundDone,roundPoints,sameWorld,saveLorBest,startDm,startLor,titleCode} from '../lib/left-on-read.ts';

const idOf=t=>activeMovieIds.find(i=>movies[i].title===t),m=t=>movies[idOf(t)];

// Every plot belongs to a playable title and is three different texts of pure, sendable emoji.
const seen=new Map();
for(const [title,texts] of Object.entries(emojiPlots)){
 assert.ok(idOf(title)!==undefined,`${title} is not an active title`);
 assert.equal(texts.length,3);assert.equal(new Set(texts).size,3,title);
 for(const t of texts){
  assert.equal(emojisIn(t).join(''),t,`${title}: ${t} has something that is not an emoji`);
  assert.ok(emojisIn(t).length>=2,title);
  assert.ok(!seen.has(t),`${title} repeats a text from ${seen.get(t)}`);seen.set(t,title);
 }
}
assert.ok(Object.keys(emojiPlots).length>=150);
assert.equal(plotFor({title:'constructor'}),undefined);

// Same seed, same chat; four fair options each.
for(const {value} of practicePools){
 const ids=poolIndices(value,'all');
 assert.ok(ids.filter(i=>plotFor(movies[i])).length>=40,value);
 for(let n=0;n<40;n++){
  const a=startLor(value,`seed${n}`,ids,movies);
  assert.deepEqual(a,startLor(value,`seed${n}`,ids,movies));
  assert.equal(a.rounds.length,lorRunLength);assert.equal(new Set(a.rounds.map(r=>r.id)).size,lorRunLength);
  for(const r of a.rounds){
   assert.equal(new Set(r.options).size,4);assert.ok(r.options.includes(r.id));
   for(const o of r.options)if(o!==r.id){assert.equal(movies[o].region,movies[r.id].region);assert.ok(!sameWorld(movies[o],movies[r.id]));}
  }
 }
}

// Judging: typos count, siblings, strangers and repeats are free.
const round=t=>({id:idOf(t),texts:emojiPlots[t],options:[],helped:false,plays:[]});
const say=(t,g,plays=[])=>judge({...round(t),plays},g,movies,activeMovieIds).kind;
assert.equal(say('Titanic','titanc'),'hit');
assert.equal(say('Titanic','Jaws'),'miss');
assert.equal(say('Titanic','my cousin’s wedding video'),'unknown');
assert.equal(say('Toy Story','Toy Story 3'),'world');
assert.equal(say('Alien','Aliens'),'world');
assert.equal(say('Titanic','jaws',[{said:'Jaws',hit:false}]),'repeat');
assert.ok(!sameWorld(m('Titanic'),m('Jaws')));

// Scoring: 300, 200, 100, halved with options, nothing after three misses.
const miss={said:'Jaws',hit:false},hit={said:'Titanic',hit:true},huh={said:null};
let run=startDm({id:idOf('Titanic'),texts:emojiPlots['Titanic']},activeMovieIds,movies);
assert.equal(lorWorth(run.rounds[0]),300);
assert.equal(lorTotal(playLor(run,hit)),300);
assert.equal(lorTotal(playLor(playLor(run,huh),hit)),200);
assert.equal(lorTotal(playLor(playLor(playLor(run,huh),miss),hit)),100);
assert.equal(lorTotal(playLor(helpLor(run),hit)),150);
const lost=[miss,huh,miss].reduce(playLor,run);
assert.ok(roundDone(lost.rounds[0]));assert.equal(roundPoints(lost.rounds[0]),0);
assert.equal(playLor(lost,hit),lost,'a finished round is closed');assert.equal(helpLor(lost),lost);
assert.equal(nextLor(lost),lost,'a DM is one round');
const long=startLor('mixed','abcd123',poolIndices('mixed','all'),movies);
assert.equal(nextLor(long),long);assert.equal(nextLor(playLor(long,hit)).pos,1);

// The chat: never names the title before the round is over, and ends on the poster.
const talk=lorThread(playLor(playLor(run,miss),huh).rounds[0],movies,0);
assert.deepEqual(talk.filter(x=>x.kind==='emoji').map(x=>x.text),[...emojiPlots['Titanic']]);
assert.ok(!talk.some(x=>x.text.includes('Titanic')));
assert.equal(lorThread(lost.rounds[0],movies,3).at(-1).text,'Titanic');
assert.ok(lorThread(lost.rounds[0],movies,0).some(x=>x.read));
// Giving up on the last text says what the button says.
assert.deepEqual(lorThread([huh,huh,huh].reduce(playLor,run).rounds[0],movies,0).filter(x=>x.from==='me').map(x=>x.text),['huh??','huh??','no clue']);
assert.ok(lorThread(playLor(run,hit).rounds[0],movies,0).some(x=>x.loved));

// Text your own: round trips, survives a URL, and can only ever carry emoji.
assert.equal(new Set(activeMovieIds.map(i=>titleCode(movies[i]))).size,new Set(activeMovieIds.map(i=>`${movies[i].title}|${movies[i].year}`)).size);
for(const t of Object.keys(emojiPlots)){
 const dm={id:idOf(t),texts:emojiPlots[t]},url=new URL(dmUrl(dm,movies)),back=parseDm(url.searchParams.get('read'),movies,activeMovieIds);
 assert.equal(movies[back.id].title,t);assert.deepEqual(back.texts,[...dm.texts]);
 assert.equal(parseChallenge(url.searchParams.get('read')),null);
}
// Six of the longest emojis in every text still make a link that opens.
const couple='👩🏽‍❤️‍💋‍👨🏽'.repeat(lorMaxEmoji),wide={id:idOf('Titanic'),texts:[couple,couple,couple]};
assert.deepEqual(parseDm(new URL(dmUrl(wide,movies)).searchParams.get('read'),movies,activeMovieIds),wide);
assert.deepEqual(emojisIn('call me 🚢 now 👨‍👩‍👧‍👦!'),['🚢','👨‍👩‍👧‍👦']);
assert.equal(emojisIn('🚢'.repeat(20)).length,lorMaxEmoji);
const code=titleCode(m('Titanic')),pack=s=>[...s].map(c=>c.codePointAt(0).toString(36)).join('-');
for(const bad of [null,'','dm.x',`dm.${code}.${pack('hi')}.${pack('🚢')}.${pack('🚢')}`,`dm.${code}.${pack('🚢')}.${pack('🚢')}`,`dm.0000000.${pack('🚢')}.${pack('🚢')}.${pack('🚢')}`,`dm.${code}.zzzzzzzzz.${pack('🚢')}.${pack('🚢')}`,`dm.${code}.${pack('🚢'.repeat(9))}.${pack('🚢')}.${pack('🚢')}`])assert.equal(parseDm(bad,movies,activeMovieIds),null,String(bad));
assert.ok(!dmShareText({id:idOf('Titanic'),texts:emojiPlots['Titanic']},movies).includes('Titanic'));

// Bests, sharing and XP.
assert.deepEqual(parseLorBests('nope'),{});assert.deepEqual(parseLorBests('{"bests":{"tv":900,"indian":-2}}'),{tv:900});
assert.ok(saveLorBest({},'tv',100).isBest);assert.ok(!saveLorBest({tv:100},'tv',100).isBest);assert.ok(!saveLorBest({},'tv',0).isBest);
const shared=lorShareText(long);
assert.ok(shared.includes(`?read=mixed.abcd123.0`));
for(const r of long.rounds)assert.ok(!r.texts.some(t=>shared.includes(t)));
assert.deepEqual(parseChallenge('mixed.abcd123.900'),{pool:'mixed',seed:'abcd123',target:900});
assert.match(shareCardAlt(lorCardData(long,false)),/8 chats/);
const ev={kind:'read',id:'r:1',at:1,solves:8,points:2400};
assert.equal(xpForEvent(ev),109);assert.equal(applyEvent(applyEvent(emptyProgression(),ev).state,ev).state.xp,applyEvent(emptyProgression(),ev).state.xp);
console.log('Left on Read: plots, options, judging, scoring, chat, own texts and sharing passed.');
