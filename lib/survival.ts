import type {PracticeRound} from './practice.ts';

/* Survival: endless titles, three lives, a miss costs a heart, and the run gets harder every five titles. Pure rules only. */
export const survivalMaxLives=3;
export const survivalTierSize=5;
/** From this tier on the easiest clue (clue 3, 100 pts) is taken away. */
export const survivalTwoClueTier=3;

/** Tier of the title at zero-based position `index`: titles 1-5 are tier 0, 6-10 tier 1, and so on. */
export function survivalTier(index:number){return Math.max(0,Math.floor((Number.isFinite(index)?index:0)/survivalTierSize));}
export type SurvivalRules={tier:number;clueCount:2|3;seconds:number};
/** Per-title rules: the answer timer shrinks 5s a tier (40s down to a 15s floor) and clue 3 disappears from tier 3 (title 16). */
export function survivalRules(index:number):SurvivalRules{
 const tier=survivalTier(index);
 return {tier,clueCount:tier>=survivalTwoClueTier?2:3,seconds:Math.max(15,40-5*tier)};
}
/** True on the first title of a new tier above 0 (for the "level up" banner). */
export const survivalLevelUp=(index:number)=>index>0&&index%survivalTierSize===0;
export const survivalTimeMs=(index:number)=>survivalRules(index).seconds*1000;
export function survivalRemainingMs(startedAt:number,now:number,index:number){const d=survivalTimeMs(index);return Math.max(0,Math.min(d,startedAt+d-now));}

/** One guess per clue, but the last available clue (clue 2 or 3) ends the title. Points stay 300/200/100. */
export function survivalResolve(clue:number,correct:boolean,clueCount:2|3){
 const points=[300,200,100][clue]??0;
 if(correct)return {solved:true,points,done:true,nextClue:clue};
 return clue>=clueCount-1?{solved:false,points:0,done:true,nextClue:clue}:{solved:false,points:0,done:false,nextClue:clue+1};
}
/** Lives left: every title with no points (missed, skipped or timed out) costs one. */
export function survivalLives(rounds:Pick<PracticeRound,'points'>[],max:number=survivalMaxLives){
 return Math.max(0,max-rounds.filter(r=>r.points<=0).length);
}
export const survivalOver=(rounds:Pick<PracticeRound,'points'>[],max:number=survivalMaxLives)=>survivalLives(rounds,max)<=0;
export function hearts(lives:number,max:number=survivalMaxLives){
 const n=Math.max(0,Math.min(max,Math.floor(lives)));return '❤️'.repeat(n)+'🖤'.repeat(max-n);
}
/** Titles cleared = titles solved (a run is as long as its misses allow). */
export const survivalTitles=(rounds:Pick<PracticeRound,'points'>[])=>rounds.filter(r=>r.points>0).length;

const square=(r:Pick<PracticeRound,'points'|'solvedOn'>)=>r.points>0?(['🟩','🟨','🟧'][r.solvedOn-1]??'🟧'):'⬛';
const maxSquares=30;
/** Spoiler-free squares; long runs are trimmed to the latest titles so the text stays short. */
export function survivalSquares(rounds:Pick<PracticeRound,'points'|'solvedOn'>[]){
 if(!rounds.length)return '⬛';
 const cut=rounds.length>maxSquares?rounds.length-maxSquares:0;
 return (cut?'…':'')+rounds.slice(cut).map(square).join('');
}
export function survivalShareBody(rounds:PracticeRound[]){
 const total=rounds.reduce((s,r)=>s+r.points,0),titles=survivalTitles(rounds),lives=survivalLives(rounds);
 return `${survivalSquares(rounds)}\n${hearts(lives)} ${titles} ${titles===1?'title':'titles'} survived · ${total} pts`;
}
