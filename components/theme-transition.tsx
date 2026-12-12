'use client';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {applyTheme,themeName,themePickEvent,type ThemeId,type ThemePickDetail} from '@/lib/themes';
import {grow,VineSvg} from '@/components/theme-fx';

/*
 * Short full-screen intro played when the player picks a theme. The overlay covers the screen,
 * the theme is applied while it is opaque, then it clears. It never takes focus; Escape or a
 * click skips it. Reduced-motion players get a brief cross-fade with the text only.
 * The change is announced in an aria-live region.
 */
const FULL=1600,FULL_SWAP=620,CALM=1000,CALM_SWAP=380;
const copy:Record<ThemeId,{line:string;kicker:string}>={
 midnight:{kicker:'Hawkins, 1983',line:'Taking you into the Upside Down…'},
 arena:{kicker:'○ △ □',line:'Player 456, the game is about to begin…'},
 premiere:{kicker:'Classic Cinema',line:'Now showing…'},
 original:{kicker:'Three Clues',line:'Back to the lobby…'},
};

function Art({theme}:{theme:ThemeId}){
 const vines=useMemo(()=>theme==='midnight'?[grow(5,[{x:0,y:0,angle:.3,len:340,width:18},{x:0,y:0,angle:.85,len:360,width:20},{x:0,y:0,angle:1.3,len:330,width:16}]),grow(17,[{x:0,y:0,angle:.4,len:350,width:19},{x:0,y:0,angle:1.0,len:330,width:17},{x:0,y:0,angle:1.4,len:300,width:14}])]:[],[theme]);
 if(theme==='midnight')return <>{[0,1,2,3].map(i=><VineSvg key={i} vine={vines[i%2]} id={`tt-v${i}`} flip={(['none','x','y','xy'] as const)[i]} className={`tt-vine tt-vine-${i}`}/>)}</>;
 if(theme==='arena')return <div className="tt-shapes">
  <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>
  <svg viewBox="0 0 100 100"><path d="M50 10 90 84H10Z"/></svg>
  <svg viewBox="0 0 100 100"><rect x="12" y="12" width="76" height="76"/></svg>
 </div>;
 if(theme==='premiere')return <div className="tt-leader"><div className="tt-leader-ring"/><div className="tt-leader-sweep"/><div className="tt-leader-cross"/><b>3</b><b>2</b><b>1</b></div>;
 return <div className="tt-glitch"><i/><i/><i/><i/><i/></div>;
}

export function ThemeTransition(){
 const [run,setRun]=useState<{theme:ThemeId;key:number;calm:boolean}|null>(null);
 const [message,setMessage]=useState('');
 const timers=useRef<number[]>([]),pending=useRef<ThemeId|null>(null);
 const clear=useCallback(()=>{timers.current.forEach(t=>window.clearTimeout(t));timers.current=[];},[]);
 const finish=useCallback(()=>{clear();if(pending.current){applyTheme(pending.current);pending.current=null;}setRun(null);},[clear]);
 useEffect(()=>{
  function onPick(event:Event){
   const theme=(event as CustomEvent<ThemePickDetail>).detail?.theme;if(!theme)return;
   clear();if(pending.current)applyTheme(pending.current);
   const calm=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
   pending.current=theme;setRun({theme,key:Date.now(),calm});
   setMessage(`${themeName(theme)} theme on.`);
   timers.current.push(window.setTimeout(()=>{applyTheme(theme);pending.current=null;},calm?CALM_SWAP:FULL_SWAP));
   timers.current.push(window.setTimeout(()=>setRun(null),calm?CALM:FULL));
  }
  window.addEventListener(themePickEvent,onPick);
  return()=>{window.removeEventListener(themePickEvent,onPick);clear();};
 },[clear]);
 useEffect(()=>{
  if(!run)return;
  function onKey(e:KeyboardEvent){if(e.key==='Escape')finish();}
  window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey);
 },[run,finish]);
 return <>
  <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{message}</p>
  {run&&createPortal(<div key={run.key} className={`theme-transition tt-${run.theme}${run.calm?' tt-calm':''}`} aria-hidden="true" onClick={finish}>
   {!run.calm&&<Art theme={run.theme}/>}
   <div className="tt-copy"><span>{copy[run.theme].kicker}</span><p>{copy[run.theme].line}</p></div>
   <small className="tt-skip">Tap or press Esc to skip</small>
  </div>,document.body)}
 </>;
}
