'use client';
import {useEffect,useRef,useState,useSyncExternalStore,type KeyboardEvent} from 'react';
import {Dialog} from 'radix-ui';
import {Check,Music,Sparkles,X} from 'lucide-react';
import {useActiveTheme} from '@/components/theme-fx';
import {cinemaCueFor,type CinemaSoundSnapshot} from '@/lib/cinema-sound';
import {chooseTrack,defaultMusic,duckMusic,matchTrack,musicKey,musicState,musicTension,parseMusic,primeMusic,pulseDuck,serializeMusic,setMusic,trackInfo,unlockMusic,type MusicPick,type MusicScene,type MusicSettings,type TrackId} from '@/lib/music';
import {themeName} from '@/lib/themes';

const nameOf=(id:TrackId)=>trackInfo.find(t=>t.id===id)?.name??'';
const typing=(el:EventTarget|null)=>el instanceof HTMLTextAreaElement||el instanceof HTMLInputElement&&(el.type==='text'||el.type==='search');

/** Little bouncing bars: shown on the track that is playing. Decorative. */
function Eq({live}:{live:boolean}){return <span className={`mu-eq${live?' is-live':''}`} aria-hidden="true"><i/><i/><i/><i/></span>;}

/**
 * Header "Music" button and the soundtrack pop-up. Separate from the Sound (effects) toggle. Off for new players,
 * never starts before a tap or key press, and remembers its settings. It also tells the music engine which screen
 * is showing, ducks the music while the player types or a clue lands, and adds tension in a round's last seconds.
 */
export function MusicPicker({scene,snapshot,tension=false}:Readonly<{scene:MusicScene;snapshot?:CinemaSoundSnapshot|null;tension?:boolean}>){
 const theme=useActiveTheme()??'original';
 const [settings,setSettings]=useState<MusicSettings>(defaultMusic),[loaded,setLoaded]=useState(false),[open,setOpen]=useState(false),[notice,setNotice]=useState('');
 const {playing}=useSyncExternalStore(musicState.subscribe,musicState.get,musicState.server);
 const previous=useRef<CinemaSoundSnapshot|null>(null),cards=useRef<(HTMLButtonElement|null)[]>([]);

 useEffect(()=>{try{setSettings(parseMusic(localStorage.getItem(musicKey)));}catch{}setLoaded(true);primeMusic();},[]);
 useEffect(()=>{if(loaded)setMusic(chooseTrack(settings,theme,scene),settings.volume);},[loaded,settings,theme,scene]);
 useEffect(()=>{musicTension(tension&&settings.on);},[tension,settings.on]);
 useEffect(()=>{const cue=cinemaCueFor(previous.current,snapshot??null);previous.current=snapshot??null;if(cue)pulseDuck(cue==='clue'?2600:1800);},[snapshot]);
 useEffect(()=>{
  const focus=(e:FocusEvent)=>duckMusic('typing',typing(e.target)),blur=(e:FocusEvent)=>duckMusic('typing',typing(e.relatedTarget));
  document.addEventListener('focusin',focus);document.addEventListener('focusout',blur);
  return()=>{document.removeEventListener('focusin',focus);document.removeEventListener('focusout',blur);duckMusic('typing',false);};
 },[]);

 function update(next:MusicSettings,say:string){
  setSettings(next);unlockMusic();
  try{localStorage.setItem(musicKey,serializeMusic(next));setNotice(say);}catch{setNotice(`${say} Your browser blocked saving, so this lasts for this visit.`);}
 }
 const matched=matchTrack(theme,scene==='silent'?'game':scene);
 const options:{pick:MusicPick;track:TrackId}[]=[{pick:'match',track:matched},...trackInfo.map(t=>({pick:t.id,track:t.id}))];
 const choose=(pick:MusicPick)=>update({...settings,on:true,pick},`Music on · ${pick==='match'?`Match my theme (${nameOf(matched)})`:nameOf(pick)}.`);
 function onKey(e:KeyboardEvent,index:number){
  const n=options.length;let next=-1;
  if(e.key==='ArrowRight'||e.key==='ArrowDown')next=(index+1)%n;else if(e.key==='ArrowLeft'||e.key==='ArrowUp')next=(index+n-1)%n;else if(e.key==='Home')next=0;else if(e.key==='End')next=n-1;
  if(next<0)return;e.preventDefault();cards.current[next]?.focus();
 }
 const volume=Math.round(settings.volume*100);

 return <div className="cinema-sound music-picker">
  <Dialog.Root open={open} onOpenChange={setOpen}>
   <Dialog.Trigger asChild>
    <button type="button" className="music-trigger" data-on={settings.on?'true':'false'} aria-label={`Music ${settings.on?'on':'off'}`} title="Music"><Music size={17} aria-hidden="true"/><span>Music</span>{playing&&<Eq live/>}</button>
   </Dialog.Trigger>
   <Dialog.Portal>
    <Dialog.Overlay className="mu-overlay"/>
    <Dialog.Content className="mu-sheet" aria-describedby="mu-desc">
     <div className="mu-head">
      <Dialog.Title className="mu-title">Pick your <span>soundtrack</span></Dialog.Title>
      <Dialog.Close asChild><button type="button" className="mu-close" aria-label="Close music"><X size={20} aria-hidden="true"/></button></Dialog.Close>
     </div>
     <Dialog.Description id="mu-desc" className="mu-lede">Original background music, composed for Three Clues and played live in your browser. Sound effects keep their own switch.</Dialog.Description>
     <div className="mu-controls">
      <button type="button" role="switch" className="mu-switch" aria-checked={settings.on} onClick={()=>update({...settings,on:!settings.on},settings.on?'Music off.':'Music on.')}>
       <span className="mu-switch-track" aria-hidden="true"><span className="mu-switch-thumb"/></span><span className="mu-switch-label">Background music</span><b>{settings.on?'On':'Off'}</b>
      </button>
      <label className="mu-volume" htmlFor="mu-volume"><span>Volume</span>
       <input id="mu-volume" type="range" min={0} max={100} step={5} value={volume} aria-valuetext={`${volume}%`} style={{'--mu-fill':`${volume}%`} as React.CSSProperties}
        onChange={e=>{const v=Number(e.target.value)/100;setSettings(s=>({...s,volume:v}));try{localStorage.setItem(musicKey,serializeMusic({...settings,volume:v}));}catch{}}}/>
       <output htmlFor="mu-volume">{volume}%</output>
      </label>
     </div>
     <div className="mu-grid" role="radiogroup" aria-label="Soundtrack">
      {options.map((o,i)=>{
       const on=settings.pick===o.pick,live=playing===o.track&&(o.pick==='match'?settings.pick==='match':on),match=o.pick==='match',info=trackInfo.find(t=>t.id===o.track)!;
       return <button type="button" role="radio" key={o.pick} ref={el=>{cards.current[i]=el;}} aria-checked={on} tabIndex={on?0:-1}
        className={`mu-card ${match?'mu-card-match':`mu-card-${o.track}`}`} onClick={()=>choose(o.pick)} onKeyDown={e=>onKey(e,i)}>
        <span className="mu-art" aria-hidden="true">{match?<Sparkles size={22}/>:<Music size={20}/>}</span>
        <span className="mu-info">
         <span className="mu-name">{match?'Match my theme':info.name}{on&&<span className="mu-badge"><Check size={13} aria-hidden="true"/>{settings.on?'Playing':'Picked'}</span>}</span>
         <span className="mu-vibe">{match?`${themeName(theme)} theme · now ${nameOf(matched)}`:info.vibe}</span>
         <span className="mu-blurb">{match?'Changes with your theme and with the screen you are on.':info.blurb}</span>
        </span>
        <Eq live={live&&settings.on}/>
       </button>;
      })}
     </div>
     <p className="mu-notice" role="status">{scene==='silent'&&settings.on?'This mode has its own soundtrack, so the background music rests here.':notice}</p>
     <p className="mu-fine">All six tracks are original, written in code for this game. They borrow a mood, never a melody.</p>
    </Dialog.Content>
   </Dialog.Portal>
  </Dialog.Root>
 </div>;
}
