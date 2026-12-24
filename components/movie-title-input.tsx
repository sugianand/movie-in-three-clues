'use client';
import {useCallback,useEffect,useState,type CSSProperties,type RefObject} from 'react';
import type catalogFile from '@/data/movie-titles.json';
import {findTitles} from '@/lib/title-search';

// The 1,200 titles load with the first guess box, not with the page. Typing works right away; suggestions join in a moment later.
let titles:typeof catalogFile|null=null;

/** The list flips above the box only when less than about three rows fit below it, as when a phone keyboard is up. Above, it would cover the clue being read. */
const listRoom=140;

export function MovieTitleInput({id,value,onChange,disabled,inputRef,placeholder,submitLabel='Guess'}:{id:string;value:string;onChange:(value:string)=>void;disabled:boolean;inputRef:RefObject<HTMLInputElement|null>;placeholder:string;submitLabel?:string}){
 const [open,setOpen]=useState(false),[active,setActive]=useState(-1),[catalog,setCatalog]=useState(titles),[place,setPlace]=useState<{up:boolean;room:number}>({up:false,room:280});
 useEffect(()=>{if(catalog)return;let live=true;import('@/data/movie-titles.json').then(m=>{titles=m.default;if(live)setCatalog(titles);}).catch(()=>{});return()=>{live=false;};},[catalog]);
 const matches=catalog?findTitles(catalog,value):[],shown=open&&!disabled&&matches.length>0;
 // Opens the list on whichever side of the box has room. The visual viewport shrinks when a phone keyboard is up, so the list sits above the box instead of behind the keys.
 const measure=useCallback(()=>{
  const box=inputRef.current?.getBoundingClientRect();if(!box)return;
  const view=window.visualViewport,bottom=view?view.offsetTop+view.height:window.innerHeight,top=view?.offsetTop??0;
  const below=bottom-box.bottom-10,above=box.top-top-10,up=below<listRoom&&above>below;
  const room=Math.round(Math.max(132,Math.min(280,up?above:below)));
  setPlace(old=>old.up===up&&old.room===room?old:{up,room});
 },[inputRef]);
 useEffect(()=>{
  if(!shown)return;measure();
  const view=window.visualViewport;
  view?.addEventListener('resize',measure);view?.addEventListener('scroll',measure);window.addEventListener('scroll',measure,{passive:true});
  return()=>{view?.removeEventListener('resize',measure);view?.removeEventListener('scroll',measure);window.removeEventListener('scroll',measure);};
 },[shown,measure]);
 const choose=(index:number)=>{onChange(matches[index].title);setOpen(false);setActive(-1);inputRef.current?.focus();};
 return <div className="title-autocomplete" data-placement={place.up?'top':'bottom'} style={{'--title-list-room':`${place.room}px`} as CSSProperties}>
  <input ref={inputRef} id={id} role="combobox" aria-autocomplete="list" aria-expanded={shown} aria-controls={`${id}-options`} aria-activedescendant={shown&&active>=0?`${id}-option-${active}`:undefined} aria-describedby={`${id}-help`} value={value} maxLength={150} autoComplete="off" autoCorrect="off" autoCapitalize="words" spellCheck={false} enterKeyHint="send" placeholder={placeholder} disabled={disabled}
   onFocus={()=>setOpen(true)} onBlur={()=>{setOpen(false);setActive(-1);}}
   onChange={event=>{onChange(event.target.value);setActive(-1);setOpen(true);}}
   onKeyDown={event=>{
    if(event.nativeEvent.isComposing){if(event.key==='Enter')event.preventDefault();return;}
    if(event.key==='Escape'){event.preventDefault();setOpen(false);setActive(-1);}
    if(matches.length&&(event.key==='ArrowDown'||event.key==='ArrowUp')){event.preventDefault();setOpen(true);setActive(index=>event.key==='ArrowDown'?(index+1)%matches.length:(index<=0?matches.length-1:index-1));}
    if(event.key==='Enter'&&shown&&active>=0){event.preventDefault();choose(active);}
   }}/>
  {shown&&<ul id={`${id}-options`} role="listbox" aria-label="Movie titles">{matches.map((movie,index)=><li id={`${id}-option-${index}`} key={`${movie.title}-${movie.year}`} role="option" aria-selected={active===index} onPointerDown={event=>{event.preventDefault();choose(index);}}><span>{movie.title}</span><small>{movie.year}</small></li>)}</ul>}
  <span id={`${id}-help`} className="sr-only">Type two or more characters for suggestions. Use arrow keys and Enter to select. Selecting a title only fills the field; press {submitLabel} to submit.</span>
 </div>;
}
