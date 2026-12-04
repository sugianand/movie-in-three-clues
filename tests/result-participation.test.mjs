import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {playedLastMatch} from '../lib/result-participation.ts';

const resultPlayers=[{id:'p1'},{id:'p2'}];
assert.equal(playedLastMatch('finished','p1',resultPlayers),true,'a completed-match participant keeps personal results');
assert.equal(playedLastMatch('finished','p3',resultPlayers),false,'a player seated between matches cannot inherit the prior result');
assert.equal(playedLastMatch('playing','p1',resultPlayers),false,'personal results stay hidden during active play');
assert.equal(playedLastMatch('finished','same-name',resultPlayers),false,'participation is matched by stable ID');

const page=readFileSync(new URL('../app/page.tsx',import.meta.url),'utf8');
assert.match(page,/const playedLastMatch=!!game&&completedMatchIncludes\(game\.status,game\.me\.id,resultPlayers\)/);
assert.match(page,/playedLastMatch&&<PersonalMatchSummary/);
assert.match(page,/playedLastMatch&&<MovieNightPassport result=\{resultGame!\}/);
assert.match(page,/playedLastMatch&&roomTab==='game'&&<MatchShare[^\n]+game=\{resultGame!\}/);
assert.match(page,/playedLastMatch&&<MultiplayerResultCard result=\{resultGame!\}/);
assert.match(page,/!game\.me\.spectator&&!seriesComplete&&<><section className="rematch-ready"/,'between-match joiners keep rematch readiness controls');
console.log('PASS: completed-match rewards remain participant-only while between-match joiners keep their rematch seat.');
