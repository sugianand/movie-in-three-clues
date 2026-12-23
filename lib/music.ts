import type {ThemeId} from './themes.ts';
import {sharedAudio,onJuiceCue} from './juice-sound.ts';
import {lookahead,tickMs,volumeGain} from './music/clock.ts';
import {createDesk,createPlayer,type Desk,type Player} from './music/engine.ts';
import {tracks} from './music/tracks/index.ts';
import {trackIds,type TrackId} from './music/types.ts';

/*
 * Background music. Six original tracks, composed in code (lib/music/tracks) and synthesized live with Web Audio on
 * the game's one shared audio context. No audio files and no outside services. This file holds the player's settings,
 * which track fits which theme and screen, and the small controller the header's Music button drives.
 */
export {trackIds,type TrackId};
export const trackInfo:readonly {id:TrackId;name:string;vibe:string;blurb:string}[]=[
 {id:'lofi-lobby',name:'Lo-fi Lobby',vibe:'Chill lo-fi',blurb:'Dusty keys, soft boom-bap and vinyl crackle.'},
 {id:'vibe-shift',name:'Vibe Shift',vibe:'Tamil indie-pop groove',blurb:'Bouncy bass, a bright synth hook and airy pads.'},
 {id:'red-light',name:'Red Light',vibe:'Creepy playground march',blurb:'Recorder, marching snare and a music box that turns.'},
 {id:'upside-down',name:'Upside Down',vibe:'80s synth dread',blurb:'Pulsing arpeggios, warm analog pads and a slow build.'},
 {id:'mass-entry',name:'Mass Entry',vibe:'Tamil mass hero BGM',blurb:'Frame drums, heavy 808, brass stabs, a whistle and “hey!”'},
 {id:'golden-age',name:'Golden Age',vibe:'Old Hollywood fanfare',blurb:'Brass, sweeping strings, timpani and harp.'},
];

/* ---------- Settings ---------- */
export const musicKey='three-clues-music-v1';
export type MusicPick='match'|TrackId;
export type MusicSettings={on:boolean;volume:number;pick:MusicPick};
/** New players start with the music off; it never plays before they ask for it. */
export const defaultMusic:MusicSettings={on:false,volume:.6,pick:'match'};
const isTrack=(v:unknown):v is TrackId=>trackIds.includes(v as TrackId);

export function parseMusic(raw:unknown):MusicSettings{
 if(typeof raw!=='string')return {...defaultMusic};
 try{
  const o=JSON.parse(raw) as Record<string,unknown>|null;
  if(!o||typeof o!=='object'||o.v!==1)return {...defaultMusic};
  const volume=typeof o.volume==='number'&&Number.isFinite(o.volume)?Math.max(0,Math.min(1,o.volume)):defaultMusic.volume;
  return {on:o.on===true,volume,pick:o.pick==='match'||isTrack(o.pick)?o.pick:'match'};
 }catch{return {...defaultMusic};}
}
export function serializeMusic(s:MusicSettings){
 return JSON.stringify({v:1,on:!!s.on,volume:Math.round(Math.max(0,Math.min(1,s.volume))*100)/100,pick:s.pick==='match'||isTrack(s.pick)?s.pick:'match'});
}

/* ---------- Which track plays where ---------- */
/** menu: home, lobbies and waiting. game: a round or a solo mode. results: the end of a match. silent: a mode with its own music. */
export type MusicScene='menu'|'game'|'results'|'silent';
/** "Match my theme": each theme gets its own track; the original look changes with the screen. */
export function matchTrack(theme:ThemeId,scene:Exclude<MusicScene,'silent'>):TrackId{
 if(theme==='premiere')return 'golden-age';
 if(theme==='midnight')return 'upside-down';
 if(theme==='arena')return 'red-light';
 return scene==='menu'?'lofi-lobby':scene==='results'?'mass-entry':'vibe-shift';
}
export function chooseTrack(s:MusicSettings,theme:ThemeId,scene:MusicScene):TrackId|null{
 if(!s.on||scene==='silent')return null;
 return s.pick==='match'?matchTrack(theme,scene):s.pick;
}
/** Screens that run their own soundtrack (Beat Drop, Jump Cut) keep the background music quiet. */
export function sceneFor({inRoom,status,screen}:{inRoom:boolean;status?:string|null;screen:string}):MusicScene{
 if(inRoom)return status==='playing'||status==='reveal'?'game':status==='finished'?'results':'menu';
 if(screen==='beat'||screen==='jump')return 'silent';
 return screen==='landing'||screen==='rooms'||screen==='credits'||screen==='packs'?'menu':'game';
}

/* ---------- The controller (browser only) ---------- */
let desk:Desk|null=null,ctx:AudioContext|null=null,live:{id:TrackId;player:Player}|null=null,leaving:Player[]=[];
let timer:ReturnType<typeof setInterval>|null=null,pulseTimer:ReturnType<typeof setTimeout>|null=null;
let want:TrackId|null=null,gain=volumeGain(defaultMusic.volume),unlocked=false,hidden=false,tense=false,pulseUntil=0,primed=false;
const ducks=new Set<string>(),listeners=new Set<()=>void>();
let state:{playing:TrackId|null}={playing:null};
const idle={playing:null};
export const musicState={
 subscribe(fn:()=>void){listeners.add(fn);return()=>{listeners.delete(fn);};},
 get:()=>state,
 server:():{playing:TrackId|null}=>idle,
};
function emit(){const playing=live?.id??null;if(playing!==state.playing){state={playing};listeners.forEach(l=>l());}}

function tick(){
 if(!ctx)return;
 const horizon=ctx.currentTime+lookahead(hidden);
 live?.player.scheduleUntil(horizon);
 leaving=leaving.filter(p=>{p.scheduleUntil(horizon);return !p.done();});
 if(!live&&!leaving.length&&timer){clearInterval(timer);timer=null;}
}
function sync(){
 if(typeof window==='undefined')return;
 if(desk&&ctx)desk.volume.gain.setTargetAtTime(gain,ctx.currentTime,.05);
 const target=hidden?null:want;
 if(live?.id===target)return;
 if(live){live.player.fadeOut(target?1.6:1.1);leaving.push(live.player);live=null;}
 if(target&&unlocked){
  if(!desk){const shared=sharedAudio();if(shared){ctx=shared.ctx;desk=createDesk(ctx,shared.master);desk.volume.gain.value=gain;}}
  const def=tracks[target];
  if(desk&&ctx&&def){
   const p=createPlayer(desk,def,{at:ctx.currentTime+.08,fadeIn:leaving.length?1.6:2,seed:Math.floor(Math.random()*9973)+1});
   p.tension(tense);live={id:target,player:p};applyDuck();
   if(!timer)timer=setInterval(tick,tickMs);
   tick();
  }
 }
 emit();
}
function applyDuck(){
 if(!desk||!ctx)return;
 const down=ducks.size>0||performance.now()<pulseUntil;
 desk.duck.gain.setTargetAtTime(down?.6:1,ctx.currentTime,down?.06:.3);
}

/** What should be playing (null for nothing) and how loud (the 0 to 1 slider). */
export function setMusic(track:TrackId|null,volume:number){want=track;gain=volumeGain(volume);sync();}
/** Call from a tap or key press: browsers only let audio start after one. */
export function unlockMusic(){if(!unlocked){unlocked=true;sync();}}
/** Hold the music down (about 40%) while something needs the player's ears: typing a guess, a clue landing. */
export function duckMusic(reason:string,on:boolean){if(on)ducks.add(reason);else ducks.delete(reason);applyDuck();}
export function pulseDuck(ms:number){
 if(typeof performance==='undefined')return;
 pulseUntil=Math.max(pulseUntil,performance.now()+ms);applyDuck();
 if(pulseTimer)clearTimeout(pulseTimer);pulseTimer=setTimeout(applyDuck,pulseUntil-performance.now()+20);
}
/** The last seconds of a round: a ticking, rising layer over whatever is playing. */
export function musicTension(on:boolean){tense=on;live?.player.tension(on);}

/** Once on the client: unlock on the first gesture, duck under game cues, and rest while the tab is hidden. */
export function primeMusic(){
 if(primed||typeof document==='undefined')return;primed=true;
 const unlock=()=>unlockMusic();
 document.addEventListener('pointerdown',unlock,{passive:true});document.addEventListener('keydown',unlock);
 onJuiceCue(()=>pulseDuck(1300));
 document.addEventListener('visibilitychange',()=>{hidden=document.visibilityState==='hidden';sync();});
}
