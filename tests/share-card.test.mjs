import assert from 'node:assert/strict';
import {practiceCardData,dailyCardData,multiplayerCardData,gridLayout,fitFont,drawShareCard,outcomeFor,shareCardFilename,shareCardAlt,cardWidth,cardHeight,cardUrl} from '../lib/share-card.ts';

assert.equal(cardWidth,1080);assert.equal(cardHeight,1350);assert.equal(cardUrl,'movie-in-three-clues.vercel.app');
const r=(points,solvedOn=points?(4-points/100):0)=>({title:'TOP SECRET TITLE',year:1999,language:'X',points,solvedOn});
// Outcomes
assert.deepEqual([r(300),r(200),r(100),r(0)].map(outcomeFor),['c1','c2','c3','miss']);
// Practice data
const p=practiceCardData('survival','mixed',[r(300),r(0),r(100),r(0),r(0)],{isNewBest:true,personalBest:400});
assert.equal(p.score,400);assert.equal(p.mode,'SURVIVAL MODE');assert.deepEqual(p.cells,['c1','miss','c3','miss','miss']);
assert.equal(p.stats[0].value,'♡♡♡');assert.equal(p.stats[1].value,'2');assert.equal(p.badge,'NEW PERSONAL BEST');
assert.equal(practiceCardData('classic','tv',[r(0)]).badge,undefined);
assert.deepEqual(practiceCardData('blitz','indian',[]).cells,['miss'],'empty run still draws a cell');
// Daily
const d=dailyCardData({number:12,date:'2026-12-03',score:200,marks:['miss','hit']},4);
assert.deepEqual(d.cells,['miss','c2','unused']);assert.equal(d.stats[0].value,'CLUE 2');assert.equal(d.stats[1].value,'4 DAYS');
assert.equal(dailyCardData({number:1,date:'2026-12-03',score:0,marks:['miss','skip','miss']}).stats[0].value,'NOT TODAY');
// Multiplayer rank
const mp=multiplayerCardData({totalRounds:3,matchMode:'individual',me:{id:'b'},players:[{id:'a',name:'A',score:500},{id:'b',name:'B',score:300},{id:'c',name:'C',score:300}],recap:[{round:0,solvers:[{id:'b',name:'B',clue:1}]},{round:2,solvers:[{id:'b',name:'B',clue:3}]}]});
assert.deepEqual(mp.cells,['c1','miss','c3']);assert.equal(mp.stats[0].value,'#2 of 3');assert.equal(mp.badge,undefined);

// Grid layout fits the box, stays inside, centers rows
for(const n of [1,3,5,10,17,30,36,60]){
 const box={x:80,y:896,w:920,h:290},g=gridLayout(Array(n).fill('c1'),box,{maxSize:104,maxCells:36});
 assert.equal(g.cells.length+g.hidden,n);assert.ok(g.cells.length<=36);
 for(const c of g.cells){assert.ok(c.x>=box.x&&c.x+c.size<=box.x+box.w,`x in box n=${n}`);assert.ok(c.y>=box.y&&c.y+c.size<=box.y+box.h,`y in box n=${n}`);}
 assert.ok(g.size>=24,'cells stay tappable-size readable');
}
assert.equal(gridLayout([],{x:0,y:0,w:100,h:100}).cells.length,0);
assert.equal(gridLayout(Array(60).fill('miss'),{x:0,y:0,w:920,h:290},{maxCells:36}).hidden,24);
assert.equal(fitFont(px=>px*10,100,500),50);assert.equal(fitFont(px=>px*10,40,5000),40);assert.equal(fitFont(px=>px*10,100,1,30),30);

// Drawing with a recording mock context: never throws, never draws a title
const texts=[],calls=[];
const grad={addColorStop(){}};
const ctx=new Proxy({},{get:(_,k)=>k==='measureText'?(s=>({width:String(s).length*18})):k==='createLinearGradient'||k==='createRadialGradient'?()=>grad:k==='fillText'?(s=>texts.push(s)):(()=>{calls.push(k)}),set:()=>true});
for(const data of [p,d,mp,practiceCardData('classic','mixed',Array(50).fill(r(300)))]){texts.length=0;drawShareCard(ctx,data);
 assert.ok(texts.includes(cardUrl)||texts.some(t=>t.includes(cardUrl)),'url on card');assert.ok(texts.includes(String(data.score)),'score on card');assert.ok(!texts.some(t=>/SECRET/.test(t)),'spoiler-free');}
assert.ok(shareCardFilename(p).endsWith('.png')&&!/\s/.test(shareCardFilename(p)));
assert.ok(shareCardAlt(p).includes('No spoilers'));
console.log('share card tests passed');
