'use client';
import {useEffect,useState,type ReactNode} from 'react';
import {Ticket} from 'lucide-react';
import {CountUp} from '@/components/juice';
import {buildPosterIndex,posterSlugFor,posterSourcesUrl,posterUrl,type PosterSources} from '@/lib/poster-peek';
import type {DailyView} from '@/lib/daily-types';
import {dailyTiles,dailyVerdict} from '@/lib/daily-result';

/** The poster for a finished Premiere. Only ever looked up after the server has sent the answer. */
function usePoster(title:string,year:number){
 const [src,setSrc]=useState<string|null>();
 useEffect(()=>{
  let alive=true;
  fetch(posterSourcesUrl).then(r=>r.json()).then(sources=>{const slug=posterSlugFor(buildPosterIndex(sources as PosterSources),{title,year,region:'hollywood'});if(alive)setSrc(slug?posterUrl(slug):null);}).catch(()=>{if(alive)setSrc(null);});
  return()=>{alive=false;};
 },[title,year]);
 return src;
}

/** The pay-off: poster, verdict, points and the three clue tiles, then whatever actions the screen passes in. */
export function DailyResult({data,fresh,children}:{data:DailyView;fresh:boolean;children:ReactNode}){
 const answer=data.answer!,poster=usePoster(answer.title,answer.year);
 return <div className="daily-result" data-fresh={fresh} data-won={data.score>0}>
  <div className="daily-reveal">
   <div className="daily-poster" data-empty={poster===null}>{poster?<img src={poster} alt={`Poster for ${answer.title}`} width={500} height={750} onError={e=>{e.currentTarget.hidden=true;}}/>:<Ticket size={44} aria-hidden="true"/>}</div>
   <div className="daily-verdict">
    <span className="eyebrow">{dailyVerdict(data.score)}</span>
    <h2 className="daily-answer" tabIndex={-1}>{answer.title}</h2>
    <p className="movie-meta">{answer.year} · {answer.language}</p>
    <div className="daily-points"><CountUp value={data.score}/><span>/ 300 points</span></div>
   </div>
  </div>
  <ol className="daily-marks" aria-label={`Result: ${data.marks.join(', ')}`}>{dailyTiles(data.marks).map((t,i)=><li key={i} className={`mark-${t.mark}`}><span aria-hidden="true">{t.icon}</span><small>Clue {i+1}<b>{t.label}</b></small></li>)}</ol>
  {data.stats.streak>0&&data.score>0&&<p className="daily-flame"><span aria-hidden="true">🔥</span> <strong>{data.stats.streak} day streak</strong>{data.stats.streak>1&&data.stats.streak>=data.stats.bestStreak?<em>Your best yet</em>:null}</p>}
  {children}
 </div>;
}
