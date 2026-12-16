'use client';
import {useId,useRef,useState} from 'react';
import {Search} from 'lucide-react';
import {findTitles,wmBank} from '@/lib/warmer';

const titleOf=(id:number)=>wmBank[id].title;
const everything=()=>true;
/** Type a title, pick it from the list. `only` limits what can be picked, and `missing` says why something is not there. */
export function TitleSearch({label,action,onPick,taken,busyText,auto,only=everything,missing='Nothing by that name with credits on file. It won’t cost you a guess.',already=t=>`You already tried ${t}.`}:{label:string;action:string;onPick:(id:number)=>void;taken:readonly number[];busyText:string;auto?:boolean;only?:(id:number)=>boolean;missing?:string;already?:(title:string)=>string}){
 const [text,setText]=useState(''),[nope,setNope]=useState(''),id=useId(),input=useRef<HTMLInputElement>(null);
 const found=findTitles(text,only===everything?6:30).filter(i=>only(i)&&!taken.includes(i)).slice(0,5);
 const pick=(i:number)=>{setText('');setNope('');if(window.matchMedia?.('(pointer:coarse)').matches)input.current?.blur();else input.current?.focus({preventScroll:true});onPick(i);};
 function submit(){
  if(!text.trim())return;
  const best=findTitles(text,only===everything?1:30).find(only);
  if(best!==undefined&&taken.includes(best))setNope(already(titleOf(best)));
  else if(best===undefined)setNope(only===everything?'We have no credits for that one, so it can’t be measured. No guess spent.':missing);
  else if(found.length===1||titleOf(best).toLowerCase()===text.trim().toLowerCase())pick(best);
  else setNope('Pick the one you mean from the list.');
 }
 return <form className="wm-search" onSubmit={e=>{e.preventDefault();submit();}}>
  <label htmlFor={id}>{label}</label>
  <div><Search size={22} aria-hidden="true"/><input id={id} ref={input} type="text" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="go" autoFocus={auto} placeholder="Type a title" value={text} onChange={e=>{setText(e.target.value);setNope('');}}/><button type="submit" className="practice-primary">{action}</button></div>
  {found.length>0&&<ul aria-label="Matching titles">{found.map(i=><li key={i}><button type="button" onClick={()=>pick(i)}>{titleOf(i)}<small>{wmBank[i].year}</small></button></li>)}</ul>}
  <p role="status">{nope||(text.trim().length>=2&&!found.length?missing:busyText)}</p>
 </form>;
}
