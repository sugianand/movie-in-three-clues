// Quick Five: five rounds played right on the home screen. One guess per clue, like a real match: a wrong tap
// crosses that title out and opens the next clue. Pure rules only (no DOM, no clock).
import type {Movie} from './movie-bank.ts';
import {buildFaceoffDeck,type FoRound} from './faceoff.ts';
import {pointsForClue,shareSquare} from './practice.ts';

export const qfRounds=5,qfMaxPoints=qfRounds*pointsForClue(0);
export const qfStorageKey='three-clues-five-v1';
export const qfUrl='https://movie-in-three-clues.vercel.app/';
/** `clue` is 1 to 3, or 0 for a miss. */
export type QfResult={id:number;clue:number;points:number};
export type QfRun={
 seed:string;deck:FoRound[];pos:number;
 clue:0|1|2;      // newest clue on the table
 out:number[];    // titles already crossed out this round
 log:QfResult[];
};

/** The card is small, so only titles whose clues are all quick to read are dealt. */
export const qfClueMax=110;
const snappy=(m:Movie)=>m.clues.every(c=>c.replace(/\s*Title hint:.*$/,'').length<=qfClueMax);
/** `ids` must be in a stable order, so a link deals the same five rounds. Options are checked by the Face-Off deck rules. */
export const buildQfDeck=(ids:readonly number[],bank:readonly Movie[],seed:string)=>buildFaceoffDeck(ids.filter(i=>snappy(bank[i])),bank,`five:${seed}`,qfRounds);
export const startQf=(seed:string,deck:FoRound[]):QfRun=>({seed,deck,pos:0,clue:0,out:[],log:[]});
/** True once the round on the table has a result. */
export const qfSettled=(r:QfRun)=>r.log.length>r.pos;
export const qfOver=(r:QfRun)=>qfSettled(r)&&r.pos>=r.deck.length-1;
const settle=(r:QfRun,clue:number):QfRun=>({...r,log:[...r.log,{id:r.deck[r.pos].id,clue,points:clue?pointsForClue(clue-1):0}]});

export function qfPick(r:QfRun,option:number):QfRun{
 const round=r.deck[r.pos];
 if(!round||qfSettled(r)||!round.options.includes(option)||r.out.includes(option))return r;
 if(option===round.id)return settle(r,r.clue+1);
 const next={...r,out:[...r.out,option]};
 return r.clue>=2?settle(next,0):{...next,clue:(r.clue+1) as 1|2};
}
/** Opens the next clue without guessing. */
export const qfReveal=(r:QfRun):QfRun=>qfSettled(r)||r.clue>=2?r:{...r,clue:(r.clue+1) as 1|2};
export const qfNext=(r:QfRun):QfRun=>!qfSettled(r)||qfOver(r)?r:{...r,pos:r.pos+1,clue:0,out:[]};

export const qfTotal=(r:Pick<QfRun,'log'>)=>r.log.reduce((s,x)=>s+x.points,0);
export const qfSolved=(r:Pick<QfRun,'log'>)=>r.log.filter(x=>x.clue>0).length;
export function qfStreak(r:Pick<QfRun,'log'>){let n=0;for(let i=r.log.length-1;i>=0&&r.log[i].clue>0;i--)n++;return n;}
const verdicts:readonly [number,string][]=[[qfMaxPoints,'Flawless. Every title on clue one.'],[1200,'Main character energy.'],[800,'You clearly watch things.'],[400,'Solid trailer. Run the sequel.'],[0,'Rough cut. Run it back.']];
export const qfVerdict=(points:number)=>verdicts.find(([min])=>points>=min)?.[1]??verdicts[verdicts.length-1][1];

/* ---------- Personal best (this browser only) ---------- */
export function parseQfBest(raw:string|null|undefined):number{
 try{const n=JSON.parse(raw||'{}')?.best;return typeof n==='number'&&Number.isFinite(n)&&n>0?Math.min(qfMaxPoints,Math.floor(n)):0;}catch{return 0;}
}

/* ---------- Links and sharing: squares only, never a title ---------- */
export type QfChallenge={seed:string;target:number};
export function parseQfChallenge(value:string|null|undefined):QfChallenge|null{
 const m=/^([a-z0-9]{4,12})\.(\d{1,4})$/.exec(value??'');
 return m?{seed:m[1],target:Math.min(qfMaxPoints,Number(m[2]))}:null;
}
export const qfChallengeUrl=(r:Pick<QfRun,'seed'|'log'>)=>`${qfUrl}?five=${r.seed}.${qfTotal(r)}`;
export const qfSquares=(r:Pick<QfRun,'log'>)=>r.log.map(x=>shareSquare({points:x.points,solvedOn:x.clue})).join('');
export const qfShareText=(r:Pick<QfRun,'seed'|'log'>)=>`Three Clues · Quick Five 🎬\n${qfSquares(r)} ${qfTotal(r)}/${qfMaxPoints}\nSame five, your turn: ${qfChallengeUrl(r)}`;
