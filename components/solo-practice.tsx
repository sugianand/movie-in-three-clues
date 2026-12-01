'use client';
import {useEffect,useRef,useState} from 'react';
import {Dices} from 'lucide-react';
import {practicePools,practiceEras,practiceLengths,poolCount,type PracticePool,type PracticeEra,type PracticeLength} from '@/lib/practice';

export function SoloPractice({onBack}:{onBack:()=>void}){
 const [pool,setPool]=useState<PracticePool>('mixed'),[era,setEra]=useState<PracticeEra>('all'),[length,setLength]=useState<PracticeLength>(5);
 const count=poolCount(pool,era),rounds=length===0?count:Math.min(length,count);
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{heading.current?.focus();},[]);
 const choice=<T extends string|number,>(legend:string,options:readonly {value:T;label:string}[],value:T,set:(v:T)=>void)=>
  <fieldset className="practice-field"><legend>{legend}</legend><div className="practice-choices">{options.map(o=><button type="button" key={String(o.value)} aria-pressed={o.value===value} onClick={()=>set(o.value)}>{o.label}</button>)}</div></fieldset>;
 return <section className="practice-area" aria-labelledby="practice-title">
  <div className="practice-nav"><button type="button" className="text-button" onClick={onBack}>Back to game intro</button></div>
  <div className="practice-panel">
   <span className="practice-eyebrow">NO TIMER. NO ROOM. JUST YOU.</span>
   <h1 id="practice-title" tabIndex={-1} ref={heading}>SOLO <em>PRACTICE.</em></h1>
   <p className="practice-lede">Three clues per title, revealed when you ask. Warm up on a pool you choose.</p>
   {choice('Pool',practicePools,pool,setPool)}
   {choice('Release era',practiceEras,era,setEra)}
   {choice('Run length',practiceLengths,length,v=>setLength(v as PracticeLength))}
   <div className="practice-count"><Dices size={22} aria-hidden="true"/><div><strong>{count} {pool==='tv'?'shows':'titles'} in this pool</strong><span>{rounds} {rounds===1?'round':'rounds'} this run{length===0?' · stop any time':''} · 300 / 200 / 100 points</span></div></div>
   <button type="button" className="practice-start" disabled={count<1}>Start practice</button>
  </div>
 </section>;
}
