export type StandingsPlayer={id:string;name:string;score:number;gain:number;out?:boolean};
export type StandingsRow=StandingsPlayer&{rank:number;before:number;move:number};

/** Competition ranks (1, 1, 3): tied scores share a rank. */
function ranks(scores:number[]){return scores.map(score=>1+scores.filter(other=>other>score).length);}

/**
 * Standings after a reveal. During a reveal `score` already includes this round's `gain`,
 * so the rank before the round comes from score minus gain. `move` is positive for places gained.
 * Knocked-out players sink to the bottom and never show movement.
 */
export function roundStandings(players:readonly StandingsPlayer[]):StandingsRow[]{
 const live=players.filter(p=>!p.out),now=ranks(live.map(p=>p.score)),then=ranks(live.map(p=>p.score-p.gain));
 const rows:StandingsRow[]=live.map((p,i)=>({...p,rank:now[i],before:then[i],move:then[i]-now[i]}));
 rows.sort((a,b)=>a.rank-b.rank||b.gain-a.gain||a.name.localeCompare(b.name));
 const out=players.filter(p=>p.out).map(p=>({...p,rank:live.length+1,before:live.length+1,move:0}));
 return [...rows,...out];
}
