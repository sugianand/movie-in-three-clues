import assert from 'node:assert/strict';
import {chooseTrack,defaultMusic,matchTrack,parseMusic,sceneFor,serializeMusic,trackIds,trackInfo} from '../lib/music.ts';
import {barSeconds,dueCount,hitTime,lookahead,loopBar,stepSeconds,volumeGain} from '../lib/music/clock.ts';
import {sectionAt,seeded,songBars,steps} from '../lib/music/compose.ts';
import {instruments,unpitched} from '../lib/music/instruments.ts';
import {tracks} from '../lib/music/tracks/index.ts';

/* ---------- Settings ---------- */
assert.deepEqual(parseMusic(null),defaultMusic,'nothing saved: defaults');
assert.equal(defaultMusic.on,false,'music is off for new players');
assert.deepEqual(parseMusic('not json'),defaultMusic,'garbage: defaults');
assert.deepEqual(parseMusic(JSON.stringify({on:true,volume:.4,pick:'red-light'})),defaultMusic,'an unversioned value is ignored');
assert.deepEqual(parseMusic(serializeMusic({on:true,volume:.35,pick:'golden-age'})),{on:true,volume:.35,pick:'golden-age'},'round trip');
assert.deepEqual(parseMusic(JSON.stringify({v:1,on:'yes',volume:7,pick:'theme-song'})),{on:false,volume:1,pick:'match'},'bad fields are clamped or reset');
assert.equal(parseMusic(JSON.stringify({v:1,on:true,volume:Number.NaN})).volume,defaultMusic.volume,'NaN volume falls back');
assert.equal(JSON.parse(serializeMusic({on:true,volume:.123456,pick:'match'})).volume,.12,'volume is stored rounded');

/* ---------- Theme matching ---------- */
assert.equal(matchTrack('original','menu'),'lofi-lobby');
assert.equal(matchTrack('original','game'),'vibe-shift');
assert.equal(matchTrack('original','results'),'mass-entry');
for(const scene of ['menu','game','results']){
 assert.equal(matchTrack('premiere',scene),'golden-age');assert.equal(matchTrack('midnight',scene),'upside-down');assert.equal(matchTrack('arena',scene),'red-light');
}
const on={on:true,volume:.6,pick:'match'};
assert.equal(chooseTrack({...on,on:false},'arena','game'),null,'off means silence');
assert.equal(chooseTrack(on,'arena','silent'),null,'modes with their own music stay quiet');
assert.equal(chooseTrack({...on,pick:'mass-entry'},'midnight','menu'),'mass-entry','a pinned track beats the theme');
assert.equal(chooseTrack(on,'midnight','menu'),'upside-down');
assert.equal(sceneFor({inRoom:true,status:'lobby',screen:'rooms'}),'menu');
assert.equal(sceneFor({inRoom:true,status:'playing',screen:'rooms'}),'game');
assert.equal(sceneFor({inRoom:true,status:'reveal',screen:'rooms'}),'game');
assert.equal(sceneFor({inRoom:true,status:'finished',screen:'rooms'}),'results');
assert.equal(sceneFor({inRoom:false,screen:'landing'}),'menu');
assert.equal(sceneFor({inRoom:false,screen:'daily'}),'game');
assert.equal(sceneFor({inRoom:false,screen:'beat'}),'silent');

/* ---------- Scheduler maths ---------- */
assert.equal(stepSeconds(120),.125);assert.equal(barSeconds(120),2);
assert.equal(hitTime(10,4,120),10.5,'beat two of a 120 BPM bar');
assert.equal(hitTime(10,1,120,.2),10+.125*1.2,'odd sixteenths swing late');
assert.equal(hitTime(10,2,120,.2),10.25,'even sixteenths stay put');
assert.deepEqual(Array.from({length:12},(_,n)=>loopBar(n,8,4)),[0,1,2,3,4,5,6,7,4,5,6,7],'the intro plays once, then the loop');
assert.equal(loopBar(5,4,4),3,'a loop with no body never divides by zero');
assert.ok(lookahead(true)>1&&lookahead(false)<.5,'hidden tabs look further ahead');
assert.equal(dueCount([1,2,3,4],2.5),2);assert.equal(dueCount([],9),0);
assert.equal(volumeGain(0),0);assert.equal(volumeGain(1),1);assert.ok(volumeGain(.5)<.5&&volumeGain(.5)>.25);assert.equal(volumeGain(-3),0);assert.equal(volumeGain(Number.NaN),0);
const a=seeded(7),b=seeded(7);assert.deepEqual([a(),a(),a()],[b(),b(),b()],'seeded randomness repeats');
assert.deepEqual(sectionAt([{name:'a',bars:2},{name:'b',bars:3}],3),{name:'b',bar:1,bars:3,last:false});
assert.equal(sectionAt([{name:'a',bars:2},{name:'b',bars:3}],4).last,true);
assert.deepEqual(steps('X.xo','kick').map(h=>[h.at,h.vel]),[[0,1],[2,.72],[3,.4]]);

/* ---------- Every track: shape, sections, and every note in its key ---------- */
assert.ok(Object.keys(tracks).every(id=>trackIds.includes(id)),'only known tracks are registered');
assert.equal(trackIds.length,6);
assert.deepEqual(trackInfo.map(t=>t.id).sort(),[...trackIds].sort());
const banned=/squid|stranger|anirudh|abhyank|pink soldier|way back/i;
for(const info of trackInfo)assert.ok(!banned.test(info.name+info.vibe+info.blurb),`${info.id}: the UI names a vibe, never a show or composer`);
for(const [id,t] of Object.entries(tracks)){
 assert.equal(t.id,id);
 assert.ok(t.bpm>=60&&t.bpm<=120,`${id}: tempo ${t.bpm}`);
 const bars=songBars(t.sections);
 assert.ok(bars>=32&&bars<=64,`${id}: ${bars} bars`);
 assert.ok(t.sections.length>=4,`${id}: has sections`);
 assert.ok(t.loopFrom>0&&t.loopFrom<bars,`${id}: loops after its intro`);
 const scale=new Set(t.scale);let notes=0,quiet=0;
 for(let bar=0;bar<bars;bar++){
  const hits=t.bar(bar,seeded(bar+1));
  if(!hits.length)quiet++;
  for(const h of hits){
   assert.ok(h.v in instruments,`${id}: unknown voice ${h.v}`);
   assert.ok(h.at>=0&&h.at<16,`${id} bar ${bar}: ${h.v} at ${h.at} is outside the bar`);
   assert.ok(h.vel>0&&h.vel<=1,`${id} bar ${bar}: ${h.v} velocity ${h.vel}`);
   assert.ok(h.len>0,`${id} bar ${bar}: ${h.v} has a length`);
   if(unpitched.has(h.v))continue;
   assert.equal(typeof h.n,'number',`${id} bar ${bar}: ${h.v} needs a note`);
   const pc=(((h.n-t.root)%12)+12)%12;notes++;
   assert.ok(scale.has(pc),`${id} bar ${bar}: ${h.v} note ${h.n} is outside ${t.keyName}`);
   assert.ok(h.n>=24&&h.n<=96,`${id}: note ${h.n} out of range`);
   if(h.v==='sub'&&h.x!==undefined)assert.ok(scale.has((((h.x-t.root)%12)+12)%12),`${id}: 808 slide lands in key`);
  }
 }
 assert.equal(quiet,0,`${id}: no empty bars`);
 assert.ok(notes>bars*4,`${id}: enough notes`);
}
console.log(`PASS: music settings, theme matching, scheduler maths, and ${Object.keys(tracks).length} tracks stay in key.`);
