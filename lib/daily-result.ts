import type {DailyResult} from './daily-types.ts';

export function dailyVerdict(score:number){
 return score===300?'FIRST-CLUE LEGEND':score===200?'SOLVED ON CLUE TWO':score===100?'SAVED BY THE LAST CLUE':'THE FINAL REVEAL';
}
/** One tile per clue: green on the solving clue, dark for a spent clue, blank for one never needed. */
export function dailyTiles(marks:DailyResult['marks']){
 return [0,1,2].map(i=>{
  const mark=marks[i]??'unused';
  return {mark,icon:mark==='hit'?'✓':mark==='miss'?'✕':mark==='skip'?'–':'·',label:mark==='hit'?'Solved':mark==='miss'?'Missed':mark==='skip'?'Skipped':'Not needed'};
 });
}
