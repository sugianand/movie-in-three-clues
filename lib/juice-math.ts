// Pure helpers behind the game-feel layer (confetti, streak badge, count-up, haptics).
export type JuiceKind='correct'|'wrong'|'win'|'best'|'streak';

/** 0 = hidden (streak under 2), 1..4 = the badge grows and glows as the streak climbs. */
export function streakTier(streak:number){
 const n=Math.floor(Number.isFinite(streak)?streak:0);
 if(n<2)return 0;if(n<4)return 1;if(n<6)return 2;if(n<10)return 3;return 4;
}
export const streakLabel=(streak:number)=>streakTier(streak)?`x${Math.floor(streak)}`:'';

/** Streak after a round: +1 on a correct answer, back to 0 on a miss. */
export const nextStreak=(streak:number,correct:boolean)=>correct?Math.max(0,Math.floor(streak))+1:0;

export const easeOutCubic=(t:number)=>1-Math.pow(1-Math.min(1,Math.max(0,t)),3);
/** Value shown `t` (0..1) of the way through a count-up from `from` to `to`. */
export const countUpValue=(from:number,to:number,t:number)=>Math.round(from+(to-from)*easeOutCubic(t));

/** Particle budget: capped so low-end phones stay smooth. `big` is for personal bests and wins. */
export function confettiCount(big:boolean,viewportWidth:number){
 const base=big?150:64,scale=viewportWidth<520?.6:1;
 return Math.max(20,Math.min(big?160:70,Math.round(base*scale)));
}
export const confettiDuration=(big:boolean)=>big?3000:2000;

export function vibrationPattern(kind:JuiceKind):number[]{
 switch(kind){
  case 'correct':return [18,40,28];
  case 'wrong':return [60];
  case 'streak':return [14,30,14,30,30];
  case 'win':case 'best':return [24,50,24,50,60];
 }
}
export const scorePopText=(points:number)=>`${points<0?'-':'+'}${Math.abs(Math.round(points))}`;
