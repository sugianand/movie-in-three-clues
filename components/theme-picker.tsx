'use client';
import {useRef,useState,type KeyboardEvent,type ReactNode} from 'react';
import {Dialog} from 'radix-ui';
import {Check,Palette,X} from 'lucide-react';
import {useActiveTheme} from '@/components/theme-fx';
import {parseTheme,themeKey,themePickEvent,themes,type ThemeId,type ThemePickDetail} from '@/lib/themes';

/** Short, high-contrast one-liners shown on the cards (the longer descriptions live in lib/themes.ts). */
const taglines:Record<ThemeId,string>={
 original:'Glitch-bright lettering, electric blue and the full poster wall.',
 premiere:'Film-strip borders, marquee gold and red velvet. Opening night.',
 midnight:'Creeping vines, flickering lights and the Upside Down.',
 arena:'Neon ○ △ □ on deep teal. Player 456, you are in.',
};

/** Little CSS/SVG scenes that hint at each theme. Decorative only, no logos or characters. */
function Preview({id}:{id:ThemeId}){
 let body:ReactNode;
 if(id==='original')body=<>
  <rect width="240" height="110" fill="#0b0d16"/>
  <rect width="240" height="110" fill="url(#tm-orig)"/>
  <text x="124" y="70" textAnchor="middle" fontSize="44" fontWeight="900" fill="#ff2d9b" fontFamily="Unbounded,Impact,sans-serif">3C</text>
  <text x="116" y="68" textAnchor="middle" fontSize="44" fontWeight="900" fill="#19e3ff" fontFamily="Unbounded,Impact,sans-serif">3C</text>
  <text x="120" y="69" textAnchor="middle" fontSize="44" fontWeight="900" fill="#fff" fontFamily="Unbounded,Impact,sans-serif">3C</text>
  <rect x="0" y="22" width="240" height="3" fill="#19e3ff" opacity=".35"/><rect x="0" y="86" width="240" height="2" fill="#ff2d9b" opacity=".4"/>
 </>;
 else if(id==='premiere')body=<>
  <rect width="240" height="110" fill="#2a0f12"/><rect width="240" height="110" fill="url(#tm-vel)"/>
  <rect y="0" width="240" height="18" fill="#0d0a09"/><rect y="92" width="240" height="18" fill="#0d0a09"/>
  {Array.from({length:14}).map((_,i)=><g key={i}><rect x={6+i*17.5} y="4" width="9" height="10" rx="2" fill="#f1d9a3" opacity=".85"/><rect x={6+i*17.5} y="96" width="9" height="10" rx="2" fill="#f1d9a3" opacity=".85"/></g>)}
  <path d="M96 36 150 55 96 74Z" fill="#e8b84b"/>
  <circle cx="120" cy="55" r="27" fill="none" stroke="#e8b84b" strokeWidth="3"/>
 </>;
 else if(id==='midnight')body=<>
  <rect width="240" height="110" fill="#12060b"/><rect width="240" height="110" fill="url(#tm-up)"/>
  <path d="M0 110C20 80 14 56 36 34S60 8 52 0M240 110c-14-30-4-52-24-70s-22-26-18-40M0 0c26 18 34 36 62 40" fill="none" stroke="#e0364d" strokeWidth="6" strokeLinecap="round"/>
  <path d="M36 34c-8-4-14-2-18 4M216 40c8-2 14 2 16 8" fill="none" stroke="#e0364d" strokeWidth="4" strokeLinecap="round"/>
  <path d="M10 22C70 46 150 4 230 26" fill="none" stroke="#3b2a2f" strokeWidth="1.6"/>
  {[[40,34,'#ffd56b'],[80,38,'#ff6d7e'],[120,30,'#7fd6ff'],[160,24,'#ffd56b'],[200,28,'#ff6d7e']].map(([x,y,c],i)=><g key={i}><circle cx={x as number} cy={y as number} r="9" fill={c as string} opacity=".25"/><circle cx={x as number} cy={y as number} r="4" fill={c as string}/></g>)}
  {[[60,80],[120,92],[170,74],[200,96],[30,96]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r="1.8" fill="#ffd9c4" opacity=".7"/>)}
 </>;
 else body=<>
  <rect width="240" height="110" fill="#06201f"/><rect width="240" height="110" fill="url(#tm-arena)"/>
  <g fill="none" stroke="#ff2e93" strokeWidth="6" strokeLinejoin="round" style={{filter:'drop-shadow(0 0 6px #ff2e93)'}}>
   <circle cx="62" cy="55" r="23"/><path d="M120 31 146 77H94Z"/><rect x="170" y="32" width="46" height="46"/>
  </g>
 </>;
 return <svg className="tm-art" viewBox="0 0 240 110" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
  <defs>
   <radialGradient id="tm-orig" cx="30%" cy="20%" r="90%"><stop offset="0" stopColor="#233a9a" stopOpacity=".8"/><stop offset="1" stopColor="#0b0d16" stopOpacity="0"/></radialGradient>
   <radialGradient id="tm-vel" cx="50%" cy="50%" r="70%"><stop offset="0" stopColor="#7d1f2a"/><stop offset="1" stopColor="#2a0f12" stopOpacity="0"/></radialGradient>
   <radialGradient id="tm-up" cx="50%" cy="100%" r="90%"><stop offset="0" stopColor="#5a1020"/><stop offset="1" stopColor="#12060b" stopOpacity="0"/></radialGradient>
   <radialGradient id="tm-arena" cx="50%" cy="50%" r="80%"><stop offset="0" stopColor="#0f5a52"/><stop offset="1" stopColor="#06201f" stopOpacity="0"/></radialGradient>
  </defs>
  {body}
 </svg>;
}

/** Header "Themes" button. Shown only once the player is inside the game (rooms, Daily, Practice);
 *  the saved theme itself is applied on every screen by the boot script and ThemeFx.
 *  Opens a "How to play"-style modal with one big card per theme. */
export function ThemePicker(){
 const active=useActiveTheme()??'original';
 const [open,setOpen]=useState(false);
 const [notice,setNotice]=useState('');
 const cards=useRef<(HTMLButtonElement|null)[]>([]);

 function choose(value:ThemeId){
  const changed=value!==parseTheme(document.documentElement.dataset.cinemaTheme);
  try{localStorage.setItem(themeKey,value);setNotice('');}catch{setNotice('Theme applied for this visit. Your browser blocked saving.');}
  if(!changed){setOpen(false);return;}
  setOpen(false);
  // ThemeTransition plays the themed intro, then applies the theme midway through.
  window.dispatchEvent(new CustomEvent<ThemePickDetail>(themePickEvent,{detail:{theme:value}}));
 }
 function onKey(e:KeyboardEvent,index:number){
  const n=themes.length;let next=-1;
  if(e.key==='ArrowRight'||e.key==='ArrowDown')next=(index+1)%n;
  else if(e.key==='ArrowLeft'||e.key==='ArrowUp')next=(index+n-1)%n;
  else if(e.key==='Home')next=0;else if(e.key==='End')next=n-1;
  if(next<0)return;
  e.preventDefault();cards.current[next]?.focus();
 }

 return <div className="theme-picker">
  <Dialog.Root open={open} onOpenChange={setOpen}>
   <Dialog.Trigger asChild>
    <button type="button" className="theme-trigger"><Palette size={17} aria-hidden="true"/>Themes</button>
   </Dialog.Trigger>
   <Dialog.Portal>
    <Dialog.Overlay className="tm-overlay"/>
    <Dialog.Content className="tm-sheet" aria-describedby="tm-desc">
     <div className="tm-head">
      <Dialog.Title className="tm-title">Pick your <span>theme</span></Dialog.Title>
      <Dialog.Close asChild><button type="button" className="tm-close" aria-label="Close themes"><X size={20} aria-hidden="true"/></button></Dialog.Close>
     </div>
     <Dialog.Description id="tm-desc" className="tm-lede">Same game, new atmosphere. Switch any time during a match.</Dialog.Description>
     <div className="tm-grid" role="radiogroup" aria-label="Cinema theme">
      {themes.map((t,i)=>{
       const on=active===t.id;
       return <button type="button" role="radio" key={t.id} ref={el=>{cards.current[i]=el;}} className={`tm-card tm-card-${t.id}`} aria-checked={on} tabIndex={on?0:-1}
        onClick={()=>choose(t.id)} onKeyDown={e=>onKey(e,i)}>
        <span className="tm-preview"><Preview id={t.id}/></span>
        <span className="tm-info">
         <span className="tm-name">{t.name}{on&&<span className="tm-badge"><Check size={13} aria-hidden="true"/>Current</span>}</span>
         <span className="tm-tag">{taglines[t.id]}</span>
        </span>
       </button>;
      })}
     </div>
     <p className="tm-notice" role="status">{notice}</p>
    </Dialog.Content>
   </Dialog.Portal>
  </Dialog.Root>
 </div>;
}
