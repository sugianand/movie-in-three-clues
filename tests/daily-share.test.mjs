import assert from 'node:assert/strict';
import {dailyGrid,dailyShareText} from '../lib/daily-share.ts';
assert.equal(dailyGrid(['hit']),'🟩⬜⬜');
assert.equal(dailyGrid(['miss','hit']),'⬛🟩⬜');
assert.equal(dailyGrid(['miss','skip','skip']),'⬛⬛⬛');
const link='https://example.test/?daily=1';
assert.equal(dailyShareText({number:76,score:200,marks:['miss','hit'],streak:5},link),`🎬 Three Clues #76 · 200/300 · 🔥 5\n⬛🟩⬜\nCan you beat my 200?\n${link}`);
// A one-day streak and a lost day carry no flame; a friend challenge adds its reply line.
assert(!dailyShareText({number:1,score:300,marks:['hit'],streak:1},link).includes('🔥'));
assert(!dailyShareText({number:1,score:0,marks:['miss','miss','miss'],streak:4},link).includes('🔥'));
assert(dailyShareText({number:1,score:300,marks:['hit']},link,'Challenge result: tied.').split('\n').includes('Challenge result: tied.'));
// Only the listed fields can reach the text, whatever else is passed in.
assert(!dailyShareText({number:1,score:0,marks:['miss','miss','miss'],answer:{title:'SECRET'},clues:['SECRET'],guesses:['SECRET']},link).includes('SECRET'));
console.log('PASS: daily share text is a spoiler-free emoji grid.');
