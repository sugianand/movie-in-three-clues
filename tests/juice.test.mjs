import assert from 'node:assert/strict';
import {streakTier,streakLabel,nextStreak,countUpValue,easeOutCubic,confettiCount,confettiDuration,vibrationPattern,scorePopText} from '../lib/juice-math.ts';

assert.deepEqual([0,1,2,3,4,5,6,9,10,25].map(streakTier),[0,0,1,1,2,2,3,3,4,4]);
assert.equal(streakTier(NaN),0);assert.equal(streakLabel(1),'');assert.equal(streakLabel(3),'x3');
let s=0;for(const ok of [true,true,true,false,true])s=nextStreak(s,ok);
assert.equal(s,1);assert.equal(nextStreak(7,false),0);
assert.equal(countUpValue(0,300,0),0);assert.equal(countUpValue(0,300,1),300);assert.equal(countUpValue(100,40,1),40);
assert.ok(countUpValue(0,300,.5)>150,'eases out');assert.equal(easeOutCubic(2),1);assert.equal(easeOutCubic(-1),0);
assert.ok(confettiCount(true,1200)<=160&&confettiCount(false,1200)<=70);assert.ok(confettiCount(true,360)<confettiCount(true,1200));
assert.ok(confettiDuration(false)<=2000&&confettiDuration(true)>confettiDuration(false));
for(const k of ['correct','wrong','streak','win','best'])assert.ok(vibrationPattern(k).every(n=>n>0&&n<=100));
assert.equal(scorePopText(300),'+300');assert.equal(scorePopText(-100),'-100');
console.log('juice tests passed');
