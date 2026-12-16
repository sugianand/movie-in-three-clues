import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {movies,activeMovieIds} from '../lib/game.ts';
import {buildPosterIndex,posterMap} from '../lib/poster-peek.ts';
import {poolIndices,practicePools} from '../lib/practice.ts';
import {peopleOf,directorsOf} from '../lib/redstring.ts';
import {shareCardAlt} from '../lib/share-card.ts';
import {channelOfEvent} from '../lib/channels.ts';
import {gameOf,rightIn} from '../lib/diary.ts';
import {applyEvent,emptyProgression,xpForEvent} from '../lib/progression.ts';
import {creditsOf,oneWordTitle} from '../lib/directors-cut.ts';
import {alive,botTaps,burn,cleanName,dawdle,fuAwards,fuCardData,fuDefaults,fuFaces,fuFuses,fuLevels,fuMaxPlayers,fuMissMs,fuNameMax,fuNeeds,fuOptions,fuOver,fuPasses,fuPlace,fuQuickMs,fuseDealer,fuShareText,fuStandings,fuWinner,mercyMs,moodOf,nextBomb,nextHolder,parseFuPrefs,settleTrick,startFuse,tapPoster,tickMs,withResult} from '../lib/fuse.ts';

const posters=posterMap(buildPosterIndex(JSON.parse(readFileSync(new URL('../public/posters/sources.json',import.meta.url)))),movies,movies.keys());
const active=new Set(activeMovieIds),has=i=>posters.has(i);
const allOf=pool=>[...posters.keys()].filter(i=>active.has(i)||!!creditsOf(movies[i])).filter(i=>pool==='mixed'?movies[i].region!=='tv':movies[i].region===pool);
const dealer=(pool,seed)=>fuseDealer(poolIndices(pool,'all',has),allOf(pool),movies,seed);

// Every pool deals 150 questions with six different posters, and right and wrong really are right and wrong.
for(const {value:pool} of practicePools)for(const seed of ['abcd23','q7x2kp']){
 const deal=dealer(pool,seed),kinds=new Map();let before=null;
 for(let n=0;n<150;n++){
  const q=deal(n);kinds.set(q.kind,(kinds.get(q.kind)??0)+1);
  assert.equal(q.options.length,fuOptions);assert.equal(new Set(q.options.map(i=>movies[i].title)).size,fuOptions,`${pool} ${q.rule}`);
  assert.ok(q.options.every(has));assert.equal(q.fits.length,q.kind==='clue'?1:2);assert.ok(q.fits.every(i=>q.options.includes(i)));
  assert.ok(q.kind==='star'||q.kind!==before,'same kind twice running');before=q.kind;
  for(const i of q.options){
   const m=movies[i],fits=q.fits.includes(i),t=creditsOf(m);
   if(q.kind==='star'){assert.equal(t.cast.includes(q.rule),fits);if(!fits)assert.ok(!peopleOf(t).has(q.rule));}
   // A supporting part that isn't on file must not count as a wrong answer.
   if(q.rule==='Ajay Devgn'||q.rule==='Kareena Kapoor')assert.ok(fits||!['Gangubai Kathiawadi','Kabhi Khushi Kabhie Gham','Don','Billu'].includes(m.title),`${q.rule} in ${m.title}`);
   if(q.kind==='director')assert.equal(directorsOf(t).includes(q.rule),fits,`${q.rule} ${m.title}`);
   if(q.kind==='language')assert.equal(q.rule.startsWith(m.language),fits);
   if(q.kind==='title')assert.equal(oneWordTitle(m.title),fits);
   if(q.kind==='number')assert.equal(/\d/.test(m.title),fits);
   if(q.kind==='year'){const y=+/\d+/.exec(q.rule)[0],from=q.rule==='90s'?1990:y;assert.equal(/^Before/.test(q.rule)?m.year<y:/later/.test(q.rule)?m.year>=y:m.year>=from&&m.year<from+10,fits,`${q.rule} ${m.year}`);}
  }
  assert.ok(!/undefined|Title hint/.test(`${q.lead} ${q.rule}`));assert.ok(q.rule.length<=96);
 }
 if(pool!=='tv')assert.ok(kinds.get('star')>=20&&(pool==='indian'||kinds.get('director')>=4),`${pool} names`);
 assert.ok(kinds.size>=4,pool);
 // Same seed, same questions, whatever order they are asked for in.
 const again=dealer(pool,seed);assert.deepEqual(again(20),deal(20));assert.deepEqual(again(3),deal(3));
}

// Passing: the bomb goes round the circle, quick passes send a trick, slow ones don't.
const deal=dealer('mixed','abcd23'),q0=deal(0),wrongOf=q=>q.options.filter(o=>!q.fits.includes(o));
const three=o=>({...startFuse({seed:'abcd23',names:['Maya','Leo','Zed'],fuse:'normal',lives:2}),holder:0,left:30000,total:30000,...o});
{
 let g=three();
 assert.equal(g.players.length,3);assert.equal(alive(g),3);assert.equal(new Set(g.players.map(p=>p.face)).size,3);
 g=burn(g,1200);assert.equal(g.left,28800);
 const r=tapPoster(g,q0,q0.fits[0]);assert.equal(r.result,'pass');
 assert.equal(r.game.holder,1);assert.equal(r.game.turn,1);assert.equal(r.game.held,0);assert.equal(r.game.left,28800);assert.ok(r.game.trick);assert.equal(r.game.players[0].passes,1);assert.equal(r.game.players[0].quick,1);
 assert.deepEqual(r.game.closest,{player:0,ms:28800});
 const slow=tapPoster(burn(three(),fuQuickMs),q0,q0.fits[1]);assert.equal(slow.game.trick,null);assert.equal(slow.game.players[0].quick,0);
 assert.equal(tapPoster(g,q0,-1).result,'none');
}
// The same trick never lands twice running.
{let g=three({left:9e5,total:9e5}),last=null;for(let i=0;i<60;i++){const q=deal(g.turn);for(const id of q.fits)if(g.turn===i)g=tapPoster(g,q,id).game;assert.equal(g.turn,i+1);assert.ok(g.trick&&g.trick!==last);last=g.trick;}}
// Double trouble needs both posters, or the only one there is.
{
 const pair=[0,1,2,3,4,5,6,7,8,9].map(deal).find(q=>q.kind!=='clue'),single=Array.from({length:30},(_,i)=>deal(i)).find(q=>q.kind==='clue'),g=three({trick:'double'});
 assert.equal(fuNeeds(g,pair),2);assert.equal(fuNeeds(g,single),1);
 const half=tapPoster(g,pair,pair.fits[0]);assert.equal(half.result,'half');assert.equal(half.game.holder,0);assert.equal(tapPoster(half.game,pair,pair.fits[0]).result,'none');
 assert.equal(tapPoster(half.game,pair,pair.fits[1]).result,'pass');
}
// A wrong tap burns fuse but never blows the bomb by itself, and can't be repeated.
{
 const [a,b]=wrongOf(q0),m=tapPoster(three(),q0,a);assert.equal(m.result,'miss');assert.equal(m.game.left,30000-fuMissMs);assert.equal(m.game.holder,0);assert.equal(tapPoster(m.game,q0,a).result,'none');
 const low=tapPoster(three({left:900}),q0,b);assert.equal(low.game.left,400);assert.equal(low.game.blown,false);assert.equal(tapPoster(three({left:200}),q0,b).game.left,200);
}
// A pass down to the wire leaves the next player time to look, less each time, and keeps the bomb sweating.
{
 const g=tapPoster(three({left:300}),q0,q0.fits[0]).game;assert.equal(g.left,mercyMs(0));assert.equal(g.tight,1);assert.equal(moodOf(g),2);assert.equal(g.closest.ms,300);
 assert.ok(mercyMs(1)<mercyMs(0));assert.equal(mercyMs(50),2600);
}
// Handing the phone over: stalling costs fuse, but it can't blow in mid-air. Tricks always suit the question they land on.
{
 assert.equal(dawdle(three(),2000).left,28000);assert.equal(dawdle(three({left:1800}),9000).left,1500);assert.equal(dawdle(three({left:700}),9000).left,700);assert.equal(dawdle(three({left:700}),9000).blown,false);
 const pair={...q0,fits:q0.options.slice(0,2)},one={...q0,fits:q0.options.slice(0,1)};
 assert.equal(settleTrick(three({trick:'double'}),one).trick,'flip');assert.equal(settleTrick(three({trick:'double'}),pair).trick,'double');
 assert.equal(settleTrick(three({trick:'swap'}),pair).trick,'swap');assert.equal(settleTrick(three({trick:'swap'}),pair,true).trick,'double');assert.equal(settleTrick(three({trick:'blur'}),one,true).trick,'flip');assert.equal(settleTrick(three(),one,true).trick,null);
}
// The bang: the holder loses a life and starts the next bomb, unless they are out.
{
 let g=burn(three({lives:2}),30000);assert.ok(g.blown&&!fuOver(g));assert.equal(g.players[0].lives,1);assert.equal(burn(g,500),g);assert.equal(tapPoster(g,q0,q0.fits[0]).result,'none');
 g=nextBomb(g);assert.equal(g.round,1);assert.equal(g.holder,0);assert.equal(g.turn,1);assert.equal(g.trick,null);assert.ok(!g.blown);
 const f=fuFuses.find(x=>x.value==='normal');assert.ok(g.left>=f.from&&g.left<=f.to);
 g=burn(g,1e6);assert.equal(g.players[0].out,1);assert.equal(alive(g),2);
 g=nextBomb(g);assert.equal(g.holder,1);assert.equal(nextHolder({...g,holder:2}),1);
 g=nextBomb(burn(g,1e6));g=burn(g,1e6);assert.ok(fuOver(g));assert.equal(nextBomb(g),g);
 assert.equal(fuWinner(g),2);assert.deepEqual(fuStandings(g),[2,1,0]);assert.equal(fuPlace(g,0),3);
}
// Against the bots the night ends when you are out.
{
 let g={...startFuse({seed:'s',names:['You','Dolly','Gaffer','Boom'],fuse:'short',lives:1,solo:true}),holder:0};assert.deepEqual(g.players.map(p=>p.bot),[false,true,true,true]);
 g=burn(g,1e6);assert.ok(fuOver(g));assert.equal(fuPlace(g,0),4);assert.match(fuShareText(g),/I finished 4th of 4/);
}
// Every fuse length stays in its range, and the ticking speeds up but levels off before the end.
for(const f of fuFuses)for(let s=0;s<40;s++){const g=startFuse({seed:`x${s}`,names:['a','b'],fuse:f.value,lives:1});assert.ok(g.total>=f.from&&g.total<=f.to);assert.ok(g.holder<2);}
assert.equal(moodOf({left:100,total:100}),0);assert.ok(tickMs({left:100,total:100})>tickMs({left:50,total:100}));assert.equal(tickMs({left:20,total:100}),tickMs({left:1,total:100}));

// Bots: always get there in the end, in order, and whole games finish.
for(const l of fuLevels)for(let s=0;s<8;s++){
 const d=dealer('mixed',`b${s}`);let g=startFuse({seed:`b${s}`,names:['You','Dolly','Gaffer','Boom'],fuse:'normal',lives:2,solo:false}),guard=0;
 while(!fuOver(g)&&guard++<3000){
  if(g.blown){g=nextBomb(g);continue;}
  const q=d(g.turn),turn=g.turn,taps=botTaps(g,q,l.value);assert.deepEqual(botTaps(g,q,l.value),taps);
  assert.ok(taps.every((t,i)=>q.options.includes(t.id)&&(!i||t.at>taps[i-1].at)));assert.ok(taps[0].at>=l.from);
  for(const t of taps){g=burn(g,t.at-g.held);if(g.blown)break;g=tapPoster(g,q,t.id).game;if(g.turn!==turn)break;}
  if(!g.blown)assert.equal(g.turn,turn+1,'a bot got stuck');
 }
 assert.ok(fuOver(g));assert.equal(alive(g),1);assert.equal(g.log.length,g.players.reduce((n,p)=>n+2-p.lives,0));assert.equal(fuPasses(g),g.log.reduce((n,b)=>n+b.passes,0));
 // Sharing names the players and the bangs, never a title.
 const text=fuShareText(g),card=fuCardData(g);assert.ok(text.includes('outlasted 3 friends'));assert.ok(!/undefined|NaN/.test(text+JSON.stringify(card)));assert.equal(card.cells.length,g.log.length);assert.ok(card.cells.length<=15);assert.match(shareCardAlt(card),/bombs shown/);
 for(const a of fuAwards(g))assert.ok(g.players[a.player]&&a.line);
}

// Saved setup survives nonsense.
assert.deepEqual(parseFuPrefs('nope'),fuDefaults);assert.deepEqual(parseFuPrefs(null).names,['','','']);assert.deepEqual(parseFuPrefs('null'),fuDefaults);
assert.deepEqual(parseFuPrefs(JSON.stringify({names:Array(20).fill('Maximilian the Great'),lives:9,pool:'x',fuse:'long',streak:-4,best:3.7})),{...fuDefaults,names:Array(fuMaxPlayers).fill('Maximilian the Great'.slice(0,fuNameMax)),fuse:'long',best:3});
assert.equal(cleanName('  <b>Al\n'),'bAl');assert.equal(fuFaces.length,fuMaxPlayers);assert.equal(new Set(fuFaces.map(f=>f.color)).size,fuMaxPlayers);
assert.deepEqual([withResult({...fuDefaults,streak:2,best:2},true).best,withResult({...fuDefaults,streak:2,best:2},false).streak],[3,0]);

// XP once per game, and the diary and the TV know where it came from.
const e={kind:'fuse',id:'fuse:abc',at:1,solves:9,won:true};
assert.equal(xpForEvent(e),8+27+30);assert.equal(xpForEvent({...e,solves:9999,won:false}),56);assert.equal(channelOfEvent(e.id),'fuse');assert.equal(gameOf(e),'fuse');assert.equal(rightIn(e),9);
const once=applyEvent(emptyProgression(),e).state;assert.equal(applyEvent(once,e).state.xp,once.xp);
console.log('fuse tests passed');
