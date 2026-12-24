'use client';
import {useState} from 'react';
import {grow,VineSvg,type Vine} from '@/components/theme-fx';
import {parseTheme} from '@/lib/themes';

/*
 * What each theme adds while the page sits idle. It all builds slowly: every part is a CSS animation with its
 * own long start (app/idle.css), so the longer the page waits the busier it gets, with no timers or frame loop.
 * The art is simple original shapes. Waking removes the whole layer.
 */

const corners=['none','x','y','xy'] as const;
function vines():Vine[]{
 return [
  grow(5,[{x:0,y:0,angle:.62,len:330,width:13},{x:0,y:60,angle:1.3,len:230,width:8}]),
  grow(17,[{x:0,y:0,angle:.95,len:300,width:12},{x:70,y:0,angle:.2,len:210,width:7}]),
 ];
}
function Vines(){
 const [art]=useState(vines);
 return <>
  {corners.map((flip,i)=><VineSvg key={flip} vine={art[i%2]} id={`idle-v${i}`} flip={flip} className={`idle-vine idle-vine-${i}`}/>)}
  <i className="idle-flicker"/>
 </>;
}

/** A masked sentry: a hood, a blank face plate with one shape on it, a plain coat. */
function Guard({mask,className}:{mask:'circle'|'triangle'|'square';className:string}){
 return <div className={`idle-patrol ${className}`}>
  <svg viewBox="0 0 80 160" focusable="false">
   <g className="idle-legs"><path d="M31 110h9v44h-13z"/><path d="M41 110h9l4 44H41z"/></g>
   <path d="M22 58q18-10 36 0l6 58H16z"/>
   <circle cx="40" cy="30" r="24"/>
   <ellipse className="idle-plate" cx="40" cy="32" rx="16" ry="18"/>
   {mask==='circle'?<circle className="idle-shape" cx="40" cy="32" r="8"/>
    :mask==='triangle'?<path className="idle-shape" d="M40 23l9 16H31z"/>
    :<rect className="idle-shape" x="32.5" y="24.5" width="15" height="15"/>}
  </svg>
 </div>;
}

export function IdleAmbience(){
 const [theme]=useState(()=>parseTheme(document.documentElement.dataset.cinemaTheme));
 return <div className={`idle-fx idle-fx-${theme}`}>
  {theme==='midnight'?<Vines/>
   :theme==='arena'?<><Guard mask="circle" className="idle-patrol-1"/><Guard mask="triangle" className="idle-patrol-2"/><Guard mask="square" className="idle-patrol-3"/></>
   :theme==='premiere'?<><i className="idle-beam"/><i className="idle-grain"/><i className="idle-projector"/></>
   :<><i className="idle-glow idle-glow-1"/><i className="idle-glow idle-glow-2"/><i className="idle-glow idle-glow-3"/></>}
 </div>;
}
