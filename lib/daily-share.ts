import type {DailyView} from './daily-types.ts';

type ShareResult=Pick<DailyView,'number'|'score'|'marks'>&{streak?:number};
/** One square per clue: green solved it, black was spent, white was never needed. */
export function dailyGrid(marks:DailyView['marks']){
 return [0,1,2].map(i=>marks[i]==='hit'?'🟩':marks[i]?'⬛':'⬜').join('');
}
/** The text a player pastes into a group chat. Spoiler-free: no title, clues or guesses ever reach it. */
export function dailyShareText(r:ShareResult,link:string,reply=''){
 const streak=r.score>0&&(r.streak??0)>1?` · 🔥 ${r.streak}`:'';
 return [`🎬 Three Clues #${r.number} · ${r.score}/300${streak}`,dailyGrid(r.marks),...(reply?[reply]:[]),r.score===300?'One clue. Beat that.':r.score?`Can you beat my ${r.score}?`:'This one got me. Can you get it?',link].join('\n');
}
