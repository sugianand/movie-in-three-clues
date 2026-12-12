'use client';
import {useEffect,useRef,useState} from 'react';
import {useActiveTheme} from '@/components/theme-fx';
import {Palette} from 'lucide-react';
import {parseTheme,themeKey,themePickEvent,themes,type ThemeId,type ThemePickDetail} from '@/lib/themes';

/** Header "Themes" menu. Shown only once the player is inside the game (rooms, Daily, Practice);
 *  the saved theme itself is applied on every screen by the boot script and ThemeFx. */
export function ThemePicker(){
 const active=useActiveTheme()??'original';
 // The pick shows as selected at once; the page itself switches midway through the transition.
 const [picked,setPicked]=useState<ThemeId|null>(null);
 const theme=picked??active;
 const [notice,setNotice]=useState('');
 const panel=useRef<HTMLDetailsElement>(null);
 useEffect(()=>{
  function dismiss(event:PointerEvent){if(event.target instanceof Node&&!panel.current?.contains(event.target)&&panel.current)panel.current.open=false;}
  document.addEventListener('pointerdown',dismiss);
  return()=>document.removeEventListener('pointerdown',dismiss);
 },[]);
 function choose(value:ThemeId){
  const changed=value!==parseTheme(document.documentElement.dataset.cinemaTheme);
  setPicked(value);window.setTimeout(()=>setPicked(null),1700);
  try{localStorage.setItem(themeKey,value);setNotice('');}catch{setNotice('Theme applied for this visit. Your browser blocked saving.');}
  if(!changed)return;
  // Close the menu and keep focus on its button, then let ThemeTransition play the intro and apply the theme.
  if(panel.current){panel.current.open=false;panel.current.querySelector('summary')?.focus();}
  window.dispatchEvent(new CustomEvent<ThemePickDetail>(themePickEvent,{detail:{theme:value}}));
 }
 return <details ref={panel} className="theme-picker" onKeyDown={e=>{if(e.key==='Escape'&&panel.current){panel.current.open=false;panel.current.querySelector('summary')?.focus();}}}>
  <summary><Palette size={17} aria-hidden="true"/>Themes</summary>
  <div className="theme-popover theme-gallery">
   <div className="theme-gallery-heading"><span>SET THE SCENE</span><strong>Choose your universe.</strong></div>
   <div className="theme-options" role="group" aria-label="Cinema theme">
    {themes.map((t,i)=><button type="button" key={t.id} className={`theme-option theme-option-${t.id}`} aria-pressed={theme===t.id} onClick={()=>choose(t.id)}>
     <span className="theme-art" aria-hidden="true">{t.id==='arena'?'○ △ □':t.id==='midnight'?'UPSIDE DOWN':t.id==='original'?'THREE CLUES':'NOW SHOWING'}</span>
     <span className="theme-option-copy"><span className="theme-option-number" aria-hidden="true">0{i+1}</span><span><strong>{t.name}</strong><small>{t.description}</small></span><span className="theme-option-check" aria-hidden="true">{theme===t.id?'✓':'↗'}</span></span>
    </button>)}
   </div>
   <small className="theme-gallery-note">Your screen, your atmosphere. Switch anytime during a match.</small>
   <p className="theme-notice" role="status">{notice}</p>
  </div>
 </details>;
}
