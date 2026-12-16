import type {CSSProperties} from 'react';
import {Clapperboard,Crown,Heart,Popcorn,Timer} from 'lucide-react';
import {MainCharacterArt} from '@/components/main-character-art';
import {FuseBomb} from '@/components/fuse-bomb';
import {Disguise} from '@/components/faker-art';
import {Mascot} from '@/components/mascot';
import type {ChannelId} from '@/lib/channels';
import {posterUrl} from '@/lib/poster-peek';

/* What each channel of the home-screen TV is showing. Decoration only: every scene is aria-hidden and
   loops in CSS (app/channels.css), sized in --u so one drawing fits both a desktop and a phone screen. */

const pic=(slug:string,more:Record<string,string|number>={})=>({'--p':`url(${posterUrl(slug)})`,...more}) as CSSProperties;
const feed=[['jaws','coco','pathaan'],['inception','barbie','parasite'],['dangal','titanic','shrek']];
/** Every poster the scenes use, so the TV can load them before someone starts flipping. */
export const channelPosters=[...new Set([...feed.flat(),'the-departed','django-unchained','the-revenant','gladiator','jurassic-park','interstellar','the-matrix','spirited-away','3-idiots'])];
const foil='M30 64 150 34 44 128 160 92 40 190 166 150 46 250 168 206 60 296 160 262';

export function ChannelArt({id}:{id:ChannelId}){
 return <span className="ch-art" data-ch={id} aria-hidden="true">{scene(id)}</span>;
}
function scene(id:ChannelId){
 switch(id){
  case 'rooms':return <><span className="ch-code">{['3','C','L','U'].map((c,i)=><b key={i} style={{'--i':i} as CSSProperties}>{c}</b>)}</span><span className="ch-crew">{[0,1,2,3,4,5].map(i=><i key={i} style={{'--i':i} as CSSProperties}><u/><u/></i>)}</span></>;
  case 'scroll':return <><span className="ch-feed">{feed.map((col,i)=><span key={i}>{[...col,...col].map((s,k)=><i key={k} style={pic(s)}/>)}</span>)}</span><span className="ch-hearts">{[0,1,2,3,4].map(i=><Heart key={i} style={{'--i':i} as CSSProperties}/>)}</span></>;
  case 'jump':return <span className="ch-jump">{([['Wipe!','jaws'],['Older!','titanic'],['Flip it!','shrek'],['Find it!','inception']] as const).map(([w,p],i)=><i key={w} style={pic(p,{'--i':i})}><u/><b>{w}</b></i>)}</span>;
  case 'take':return <span className="ch-take"><i style={pic('titanic')}/><i style={pic('inception')}/><b>VS</b></span>;
  case 'hop':return <span className="ch-hop">{([['titanic',2,94],['inception',140,30],['the-dark-knight',280,94],['interstellar',426,10]] as const).map(([p,x,y],i)=><i key={p} style={pic(p,{'--i':i,'--x':x,'--y':y})}/>)}<svg viewBox="0 0 540 290"><path d="M58 176C110 40 150 40 196 112S290 250 336 176 420 30 482 92"/><g><path d="M26 0L-18 -17L-8 0L-18 17Z"/></g></svg></span>;
  case 'seen':return <span className="ch-seen"><s/>{(['detective','breakout','survivor','everyone'] as const).map((r,i)=><i key={r} style={{'--i':i} as CSSProperties}><Mascot id={r}/>{i===1&&<Disguise/>}</i>)}</span>;
  case 'fuse':return <span className="ch-fuse">{['dangal','titanic','shrek','coco'].map((p,i)=><i key={p} style={pic(p,{'--i':i})}/>)}<s><FuseBomb mood={2}/></s></span>;
  case 'beat':return <span className="ch-beat"><s>{[0,1,2,3,1,0,2].map((l,i)=><u key={i} style={{'--l':l,'--i':i} as CSSProperties}/>)}</s>{['jaws','coco','pathaan','inception'].map((p,i)=><i key={p} style={pic(p,{'--i':i})}/>)}</span>;
  case 'warm':return <span className="ch-warm"><i style={pic('jaws')}/><s><u/></s>{['12°','47°','88°'].map((t,i)=><b key={t} style={{'--i':i} as CSSProperties}>{t}</b>)}</span>;
  case 'tic':return <span className="ch-tic">{[null,null,'fight-club','titanic','inception',null,'jaws',null,null].map((p,i)=><i key={i} style={p?pic(p,{'--i':i}):undefined}>{p?i===3?<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="12"/></svg>:<svg viewBox="0 0 40 40"><path d="M9 9l22 22M31 9L9 31"/></svg>:null}</i>)}<u/></span>;
  case 'claw':return <span className="ch-claw">{['jaws','coco','pathaan','inception','the-matrix','shrek','dangal'].map((p,i)=><i key={p} style={pic(p,{'--i':i})}/>)}<s><u/><u/></s></span>;
  case 'cut':return <span className="ch-cut">{['jaws','titanic','pathaan'].map((s,i)=><i key={s} style={pic(s,{'--i':i})}><u/><u/></i>)}<s/></span>;
  case 'box':return <span className="ch-cards"><i><Popcorn/><b>Popcorn Guy</b></i><i><Clapperboard/><b>One Take</b></i><i><Crown/><b>Director’s Chair</b></i><s>×3</s></span>;
  case 'main':return <span className="ch-main"><MainCharacterArt/><i>Act it</i><i>Noises only</i><i>One-star review</i><i>Trailer voice</i></span>;
  case 'read':return <span className="ch-chat"><i>🐀👨‍🍳🍲</i><s>wait</s><i>🚢🧊💥</i><s>I know this</s></span>;
  case 'string':return <span className="ch-string">{['the-departed','django-unchained','the-revenant'].map((s,i)=><i key={s} style={pic(s,{'--i':i})}/>)}<svg viewBox="0 0 520 280"><path pathLength="1" d="M100 46Q180 130 260 62T420 40"/>{[[100,46],[260,62],[420,40]].map(([x,y])=><circle key={x} cx={x} cy={y} r="11"/>)}</svg></span>;
  case 'faceoff':return <span className="ch-duel"><i>{[0,1,2,3].map(k=><u key={k}/>)}</i><i>{[0,1,2,3].map(k=><u key={k}/>)}</i><b>VS</b></span>;
  case 'scratch':return <span className="ch-foil"><i style={pic('jaws')}/><svg viewBox="0 0 200 300"><defs><linearGradient id="ch-metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff2b8"/><stop offset=".35" stopColor="#d1921b"/><stop offset=".6" stopColor="#ffe58a"/><stop offset="1" stopColor="#b0740d"/></linearGradient><mask id="ch-hole"><rect width="200" height="300" fill="#fff"/><path d={foil} pathLength="1" fill="none" stroke="#000" strokeWidth="40" strokeLinecap="round" strokeLinejoin="round"/></mask></defs><rect width="200" height="300" rx="14" fill="url(#ch-metal)" mask="url(#ch-hole)"/><g className="ch-coin" style={{offsetPath:`path('${foil}')`}}><circle r="27" fill="#ffd65c" stroke="#8a5a05" strokeWidth="4"/><text textAnchor="middle" y="8">3C</text></g></svg></span>;
  case 'cap':return <span className="ch-swipe"><i style={pic('gladiator')}><b>No cap</b></i><i style={pic('shrek')}><b>Cap</b></i></span>;
  case 'rewind':return <span className="ch-line">{([['jurassic-park','1993'],['inception','2010'],['barbie','2023']] as const).map(([s,y],i)=><i key={s} style={pic(s,{'--i':i})}><b>{y}</b></i>)}</span>;
  case 'daily':return <span className="ch-today"><i style={pic('interstellar')}/><span>{[300,200,100].map((n,i)=><b key={n} style={{'--i':i} as CSSProperties}>{n}</b>)}</span></span>;
  case 'practice':return <span className="ch-blitz"><i style={pic('the-matrix')}/><i style={pic('spirited-away')}/><i style={pic('3-idiots')}/><span><Timer/></span></span>;
 }
}
