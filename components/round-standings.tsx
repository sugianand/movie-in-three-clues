'use client';
import {useEffect,useState} from 'react';
import {Film} from 'lucide-react';
import {buildPosterIndex,posterSlugFor,posterSourcesUrl,posterUrl,type PosterIndex,type PosterSources} from '@/lib/poster-peek';
import {roundStandings,type StandingsPlayer} from '@/lib/round-standings';

let posterIndex:Promise<PosterIndex|null>|null=null;
/** Loads the poster list once per visit. Called while a round is playing, so the reveal has its poster ready. */
export function warmRevealPosters(){
 posterIndex??=fetch(posterSourcesUrl).then(r=>r.ok?r.json():null).then(d=>d?buildPosterIndex(d as PosterSources):null).catch(()=>null);
 return posterIndex;
}

/** The answer's poster, or the film icon when there is none on file. Decorative: the title is the heading next to it. */
export function RevealPoster({title,year,shows}:{title:string;year:number|null;shows:boolean}){
 const [slug,setSlug]=useState<string|null>(null),[failed,setFailed]=useState(false);
 useEffect(()=>{let live=true;setSlug(null);setFailed(false);void warmRevealPosters().then(index=>{if(live&&index)setSlug(posterSlugFor(index,{title,year:year??0,region:shows?'tv':'hollywood'})??null);});return()=>{live=false;};},[title,year,shows]);
 if(!slug||failed)return <Film className="large-icon" size={42} aria-hidden="true"/>;
 return <div className="reveal-poster" aria-hidden="true"><img src={posterUrl(slug)} alt="" width={180} height={270} decoding="async" onError={()=>setFailed(true)}/></div>;
}

type Solver={id:string;name:string;clue:number;ms?:number};
/** Who got it on which clue. An older backend sends no list at all, and then there is nothing to show. */
export function RevealSolvers({solvers,me}:{solvers?:Solver[];me:string}){
 if(!solvers?.length)return null;
 return <section className="reveal-solvers" aria-labelledby="reveal-solvers-title">
  <h2 id="reveal-solvers-title">WHO GOT IT, AND WHEN</h2>
  <dl>{[1,2,3].map(clue=>{const rows=solvers.filter(s=>s.clue===clue);return rows.length?<div key={clue}><dt>Clue {clue}</dt>{rows.map(s=><dd key={s.id} className={s.id===me?'is-you':''}>{s.name}{s.ms!==undefined&&<small>{(s.ms/1000).toFixed(1)}s</small>}</dd>)}</div>:null;})}</dl>
 </section>;
}

/** Standings after a reveal: everyone's round, their new total and how far they moved. */
export function RoundStandings({players,me,round,solvedIds}:{players:StandingsPlayer[];me:string;round:number;solvedIds:string[]}){
 const rows=roundStandings(players);
 if(rows.length<2)return null;
 return <section className="round-standings" aria-label={`Standings after round ${round+1}`}>
  <div className="round-standings-heading"><span>STANDINGS AFTER ROUND {round+1}</span></div>
  <ol>{rows.map(row=><li key={row.id} className={`${row.id===me?'is-you':''} ${row.out?'is-out':''}`}>
   <b className="rs-rank">{row.rank}</b>
   <span className={`rs-move ${row.move>0?'up':row.move<0?'down':''}`} aria-label={row.move>0?`up ${row.move}`:row.move<0?`down ${-row.move}`:'no change'}>{row.move>0?`↑${row.move}`:row.move<0?`↓${-row.move}`:'–'}</span>
   <span className="rs-name">{row.name}{row.id===me&&<small>YOU</small>}</span>
   <span className={`rs-gain ${row.gain>0?'plus':row.gain<0?'minus':''}`}>{solvedIds.includes(row.id)?'✓ ':''}{row.gain>0?`+${row.gain}`:row.gain<0?row.gain:'0'}</span>
   <strong className="rs-total">{row.score}</strong>
  </li>)}</ol>
 </section>;
}
