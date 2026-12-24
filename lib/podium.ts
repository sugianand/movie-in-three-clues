export type PodiumEntry={id:string;name:string;score:number;you?:boolean};
export type PodiumStep={rank:number;entries:PodiumEntry[]};
type Row=PodiumEntry&{out?:boolean;outRound?:number|null};

/**
 * The top three places of a finished match. Equal results share a place and the next one is
 * skipped (1, 1, 3). In Elimination, lasting longer beats points: survivors first by score,
 * then everyone knocked out, latest round first.
 */
export function podium(rows:Row[],elimination=false):PodiumStep[]{
 const out=(row:Row)=>elimination&&!!row.out;
 const compare=(a:Row,b:Row)=>Number(out(a))-Number(out(b))||(out(a)?(b.outRound??0)-(a.outRound??0):b.score-a.score);
 const sorted=[...rows].sort((a,b)=>compare(a,b)||b.score-a.score||a.name.localeCompare(b.name));
 const steps:PodiumStep[]=[];
 sorted.forEach((row,i)=>{
  const entry={id:row.id,name:row.name,score:row.score,...(row.you?{you:true}:{})};
  const tied=i>0&&!compare(sorted[i-1],row),last=steps.at(-1);
  if(tied){if(last&&last.entries.some(e=>e.id===sorted[i-1].id))last.entries.push(entry);}
  else if(i<3)steps.push({rank:i+1,entries:[entry]});
 });
 return steps;
}
