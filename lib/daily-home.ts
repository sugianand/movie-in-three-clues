import type {DailyView} from './daily-types.ts';

type DailyHomeState=Pick<DailyView,'done'|'score'|'stage'|'stats'>;

export function dailyHomeCountdown(nextAt:number,now:number){
 if(!Number.isFinite(nextAt)||!Number.isFinite(now)||nextAt<=now)return 'ready now';
 const minutes=Math.max(1,Math.ceil((nextAt-now)/60_000));
 if(minutes<60)return `${minutes}m`;
 const hours=Math.floor(minutes/60),remainder=minutes%60;
 return remainder?`${hours}h ${String(remainder).padStart(2,'0')}m`:`${hours}h`;
}

export function dailyHomeStatus({done,score,stage,stats}:DailyHomeState,nextAt?:number,now?:number){
 const countdown=typeof nextAt==='number'&&typeof now==='number'?dailyHomeCountdown(nextAt,now):'';
 if(done)return score>0
  ?`${stats.streak} day streak secured${countdown?` · Next in ${countdown}`:''}`
  :countdown?`Fresh movie in ${countdown}`:'Come back tomorrow for a fresh movie';
 if(stage>0)return `Clue ${stage+1} waiting${stats.streak>0?` · ${stats.streak} day streak at stake`:''}`;
 if(stats.streak>0)return `${stats.streak} day streak · Play to extend`;
 return 'Today’s movie is ready';
}
