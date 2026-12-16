'use client';
import {useEffect,useLayoutEffect,useRef,useState,type CSSProperties,type MouseEvent as ReactMouseEvent,type PointerEvent as ReactPointerEvent,type RefObject} from 'react';
import {Art} from '@/components/cap-game';
import {Mascot} from '@/components/mascot';
import {playChain,playJuice,playScratch} from '@/lib/juice-sound';
import {clapAt,clapHit,clapZone,crankTurns,drops,fixOrder,focusGive,focusSpot,jcGames,jcSeats,kernels,litSeats,type Cut,type JcKind} from '@/lib/jump-cut';
import {posterUrl} from '@/lib/poster-peek';

/* The sixteen little stages of Jump Cut. Each one only knows how to be played: it calls `end` once, and the run does the rest.
   The run owns the clock. `now` holds the ms since the order was given, and whatever a stage hands to `wire` is called on every tick of it. */
export type Act={
 cut:Cut;done:'hit'|'miss'|null;calm:boolean;
 slug:(id:number)=>string|undefined;title:(id:number)=>string;year:(id:number)=>number;
 end:(hit:boolean)=>void;
 now:RefObject<number>;wire:(w:Wires|null)=>void;
};
/** What a stage wants to hear about. `key` returns true when it used the key. */
export type Wires={frame?:(ms:number)=>void;key?:(e:KeyboardEvent)=>boolean};
const vars=(v:Record<string,string|number>)=>v as CSSProperties;
/** Keeps the run pointed at this render's handlers. */
function useWired(a:Act,w:Wires){
 const {wire}=a;
 useLayoutEffect(()=>{wire(w);return()=>wire(null);});
}
const pressed:{el:Element|null}={el:null};
/**
 * Acts the moment a finger lands. A click would be too late for this game, and browsers drop the click of a tap that comes right after a drag.
 * Clicks with no finger behind them (Enter, screen readers) still count.
 */
export const press=(fn:()=>void)=>({
 onPointerDown:(e:ReactPointerEvent)=>{if(e.button)return;pressed.el=e.currentTarget;fn();},
 onClick:(e:ReactMouseEvent)=>{if(pressed.el===e.currentTarget){pressed.el=null;return;}fn();},
});
const isTap=(e:KeyboardEvent)=>e.key===' '||e.key==='Enter';
/** 1 to n, or null. */
const digit=(e:KeyboardEvent,n:number)=>{const k=Number(e.key);return Number.isInteger(k)&&k>=1&&k<=n?k-1:null;};

function Clap(a:Act){
 const needle=useRef<HTMLElement>(null),[from,to]=clapZone(a.cut),go=()=>{if(!a.done&&a.now.current>0)a.end(clapHit(a.cut,a.now.current));};
 useWired(a,{frame:ms=>{needle.current?.style.setProperty('--x',String(clapAt(a.cut,ms)));},key:e=>{if(!isTap(e))return false;go();return true;}});
 return <button type="button" className="jc-clap" aria-label="Clap" {...press(go)}>
  <svg viewBox="0 0 320 268" aria-hidden="true"><g className="jc-stick"><path d="M18 78 298 34 304 70 24 114Z" fill="#fff" stroke="#0b0c14" strokeWidth="8" strokeLinejoin="round"/><path d="M60 71.500l34-5.300 -16 40 -34 5.300zM128 61l34-5.300-16 40-34 5.300zM196 50l34-5.300-16 40-34 5.300zM262 40l31-5-16 40-31 5z" fill="#0b0c14"/></g>
   <rect x="18" y="114" width="286" height="146" rx="12" fill="#0b0c14"/><path d="M18 120h286v30H18z" fill="#fff" stroke="#0b0c14" strokeWidth="8"/><path d="M50 122h34l-18 26H32zM118 122h34l-18 26h-34zM186 122h34l-18 26h-34zM254 122h34l-18 26h-34z" fill="#0b0c14"/>
   <g fill="#fff" fontFamily="var(--gz-display)" fontWeight="900"><text x="38" y="188" fontSize="15">SCENE</text><text x="38" y="234" fontSize="40">{a.cut.nth+1}</text><text x="178" y="188" fontSize="15">TAKE</text><text x="178" y="234" fontSize="40">1</text></g><path d="M160 166v84" stroke="#fff" strokeWidth="4"/></svg>
  <span className="jc-dial" aria-hidden="true" style={vars({'--from':from,'--to':to})}><u/><i ref={needle}/></span>
 </button>;
}

function Focus(a:Act){
 const {at,from}=focusSpot(a.cut),give=focusGive(a.cut.hard),[v,setV]=useState(from),held=useRef(0),last=useRef(0),near=Math.abs(v-at)<=give,id=a.cut.ids[0];
 const set=(n:number)=>{if(!a.done)setV(Math.max(0,Math.min(100,n)));};
 useWired(a,{
  // It has to stay sharp for a moment, so sweeping straight past does not count.
  frame:ms=>{held.current=near?held.current+Math.max(0,ms-last.current):0;last.current=ms;if(held.current>240)a.end(true);},
  key:e=>{const by=e.key==='ArrowLeft'||e.key==='ArrowDown'?-4:e.key==='ArrowRight'||e.key==='ArrowUp'?4:0;if(!by)return false;set(v+by);return true;},
 });
 const off=a.done==='hit'?0:Math.max(0,Math.abs(v-at)-give*.5);
 return <div className="jc-focus" data-near={near}>
  <span className="jc-finder"><span style={vars({'--blur':off*.085})}><Art slug={a.slug(id)} title={a.title(id)} className="jc-art"/></span><i/><i/><i/><i/><b>REC</b></span>
  <input type="range" min={0} max={100} step={1} value={v} aria-label="Lens" aria-valuetext={near?'Sharp':'Blurry'} onChange={e=>set(Number(e.target.value))}/>
 </div>;
}

function Find(a:Act){
 const box=useRef<HTMLDivElement>(null),start=useRef<{x:number;y:number;far:boolean}|null>(null);
 const light=(x:number,y:number)=>{const b=box.current,r=b?.getBoundingClientRect();if(!b||!r)return;b.style.setProperty('--x',`${x-r.left}px`);b.style.setProperty('--y',`${y-r.top}px`);};
 const move=(e:ReactPointerEvent)=>{light(e.clientX,e.clientY);const s=start.current;if(s&&Math.hypot(e.clientX-s.x,e.clientY-s.y)>14)s.far=true;};
 useWired(a,{});
 // A finger drags the torch about. Only a tap that stays put is a pick.
 return <div className="jc-find" ref={box} data-n={a.cut.ids.length} onPointerDown={e=>{start.current={x:e.clientX,y:e.clientY,far:false};light(e.clientX,e.clientY);}} onPointerMove={move} onPointerCancel={()=>{start.current=null;}}>
  <div className="jc-wall">{a.cut.ids.map((id,i)=><button type="button" key={id} aria-label={a.title(id)} data-right={a.done?i===a.cut.answer:undefined} onFocus={e=>{const r=e.currentTarget.getBoundingClientRect();if(e.currentTarget.matches(':focus-visible'))light(r.left+r.width/2,r.top+r.height/2);}} onPointerUp={()=>{if(start.current&&!start.current.far)a.end(i===a.cut.answer);}} onClick={()=>{if(!start.current)a.end(i===a.cut.answer);start.current=null;}}><Art slug={a.slug(id)} title={a.title(id)} className="jc-art"/></button>)}</div>
  <span className="jc-dark" aria-hidden="true"/>
 </div>;
}

const puff='M50 12c12-12 32-2 29 13 17-3 25 18 11 27 12 12-1 31-17 26-2 16-25 19-32 5-13 10-32-3-26-18C-2 60 0 37 17 36 8 20 28 5 42 15c2-3 5-4 8-3Z';
const Popped=()=><svg viewBox="0 0 100 100" aria-hidden="true"><path d={puff} fill="#fff8e0" stroke="#0b0c14" strokeWidth="5"/><path d="M36 40q10-10 18 0M56 56q10-6 14 6M34 62q8 8 16 2" fill="none" stroke="#e9b44c" strokeWidth="6" strokeLinecap="round"/></svg>;
function Pop(a:Act){
 const n=kernels(a.cut),[gone,setGone]=useState<readonly number[]>([]);
 const pop=(i:number)=>{if(a.done||gone.includes(i))return;const next=[...gone,i];setGone(next);playChain(next.length);if(next.length>=n)a.end(true);};
 useWired(a,{key:e=>{if(e.key!==' ')return false;const i=Array.from({length:n},(_,k)=>k).find(k=>!gone.includes(k));if(i!==undefined)pop(i);return true;}});
 return <div className="jc-pop"><span className="jc-pan" aria-hidden="true"/><div>{Array.from({length:n},(_,i)=><button type="button" key={i} data-gone={gone.includes(i)} aria-label={gone.includes(i)?'Popped':'Kernel'} aria-disabled={gone.includes(i)} {...press(()=>pop(i))}
  style={vars({'--i':i,'--dx':a.cut.dice[i]*2-1,'--dy':a.cut.dice[15-i]*2-1})}>{gone.includes(i)?<Popped/>:<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 14C76 30 88 62 70 78 58 90 42 90 30 78 12 62 24 30 50 14Z" fill="#ffc531" stroke="#0b0c14" strokeWidth="6"/><path d="M38 66q12 10 24 0" fill="none" stroke="#fff2b8" strokeWidth="7" strokeLinecap="round"/></svg>}</button>)}</div></div>;
}

function Older(a:Act){
 const pick=(i:number)=>{if(!a.done)a.end(i===a.cut.answer);};
 useWired(a,{key:e=>{if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return false;pick(e.key==='ArrowLeft'?0:1);return true;}});
 return <div className="jc-older">{a.cut.ids.map((id,i)=><button type="button" key={id} data-right={a.done?i===a.cut.answer:undefined} {...press(()=>pick(i))}><Art slug={a.slug(id)} title={a.title(id)} className="jc-art"/><b>{a.done?a.year(id):a.title(id)}</b></button>)}</div>;
}

function Crank(a:Act){
 const need=crankTurns(a.cut.hard),wheel=useRef<HTMLButtonElement>(null),[turn,setTurn]=useState(0),held=useRef<{id:number;at:number;moved:boolean}|null>(null),total=useRef(0),clicks=useRef(0);
 const angle=(e:ReactPointerEvent)=>{const r=wheel.current!.getBoundingClientRect();return Math.atan2(e.clientY-r.top-r.height/2,e.clientX-r.left-r.width/2)/(Math.PI*2);};
 const add=(by:number)=>{
  if(a.done)return;total.current+=by;setTurn(total.current);
  const c=Math.floor(Math.abs(total.current)*5);if(c>clicks.current){clicks.current=c;playJuice('tick');}
  if(Math.abs(total.current)>=need)a.end(true);
 };
 useWired(a,{key:e=>{if(e.key!==' ')return false;add(.2);return true;}});
 const p=Math.min(1,Math.abs(turn)/need),id=a.cut.ids[0];
 return <div className="jc-crank" style={vars({'--p':a.done==='hit'?1:p})}>
  <span className="jc-screen" aria-hidden="true"><Art slug={a.slug(id)} title={a.title(id)} className="jc-art"/></span>
  <button type="button" ref={wheel} aria-label={`Crank, ${Math.round(p*100)} percent`} style={vars({'--turn':`${turn}turn`})}
   onPointerDown={e=>{held.current={id:e.pointerId,at:angle(e),moved:false};try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}}}
   onPointerMove={e=>{const h=held.current;if(!h||h.id!==e.pointerId)return;const at=angle(e);let by=at-h.at;by-=Math.round(by);if(Math.abs(by)<.004)return;h.at=at;h.moved=true;add(by);}}
   onPointerUp={()=>{if(held.current&&!held.current.moved)add(.14);held.current=null;}} onPointerCancel={()=>{held.current=null;}}>
   <svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="92" fill="#fff" stroke="#0b0c14" strokeWidth="9"/>{[0,60,120,180,240,300].map(d=><circle key={d} cx="100" cy="48" r="19" fill="#0b0c14" transform={`rotate(${d+30} 100 100)`}/>)}<path d="M100 100 100 24" stroke="#ff3d6e" strokeWidth="20" strokeLinecap="round"/><circle cx="100" cy="24" r="22" fill="#ff3d6e" stroke="#0b0c14" strokeWidth="8"/><circle cx="100" cy="100" r="14" fill="#0b0c14"/></svg>
  </button>
 </div>;
}

function Fix(a:Act){
 const [order,setOrder]=useState(()=>fixOrder(a.cut)),[held,setHeld]=useState<number|null>(null),s=a.slug(a.cut.ids[0]);
 const tap=(i:number)=>{
  if(a.done)return;
  if(held===null||held===i){setHeld(held===i?null:i);playJuice('tick');return;}
  const next=[...order];[next[i],next[held]]=[next[held],next[i]];setOrder(next);setHeld(null);playChain(2);
  if(next.every((x,k)=>x===k))a.end(true);
 };
 useWired(a,{});
 return <div className="jc-fix" data-noart={!s}>{order.map((p,i)=><button type="button" key={p} aria-label={`Piece ${i+1}${order[i]===i?'':', out of place'}`} aria-pressed={held===i} {...press(()=>tap(i))} style={{order:i,backgroundImage:s?`url(${posterUrl(s)})`:undefined,backgroundPosition:`${p%2*100}% ${Math.floor(p/2)*50}%`}}>{s?null:p+1}</button>)}</div>;
}

function Hush(a:Act){
 const lit=litSeats(a.cut),[on,setOn]=useState(0),[off,setOff]=useState<readonly number[]>([]);
 const hush=(seat:number)=>{if(a.done||off.includes(seat)||!lit.slice(0,on).some(l=>l.seat===seat))return;const next=[...off,seat];setOff(next);playChain(next.length+1);if(next.length>=lit.length)a.end(true);};
 useWired(a,{frame:ms=>{const n=lit.filter(l=>ms>=l.at*a.cut.ms).length;if(n!==on){setOn(n);playJuice('tick');}},key:e=>{if(e.key!==' ')return false;const l=lit.slice(0,on).find(x=>!off.includes(x.seat));if(l)hush(l.seat);return true;}});
 return <div className="jc-hush"><span className="jc-beam" aria-hidden="true"/><div>{Array.from({length:jcSeats},(_,i)=>{const glow=lit.slice(0,on).some(l=>l.seat===i)&&!off.includes(i);return <button type="button" key={i} data-lit={glow} data-off={off.includes(i)} tabIndex={glow?0:-1} aria-label={glow?'Phone on':'Quiet seat'} {...press(()=>hush(i))}><i/><u/>{off.includes(i)&&<b aria-hidden="true">Sorry!</b>}</button>;})}</div></div>;
}

const spoilers=['He dies!','It was a dream!','She did it!','The dog lives!','Big twist!','They break up!'];
function Lanes(a:Act){
 const good=a.cut.kind==='catch',fall=drops(a.cut),box=useRef<HTMLDivElement>(null),[lane,setLane]=useState(1),landed=useRef(0),[got,setGot]=useState(0);
 const go=(l:number)=>{if(!a.done)setLane(Math.max(0,Math.min(2,l)));},aim=(e:ReactPointerEvent)=>{const r=box.current!.getBoundingClientRect();go(Math.floor((e.clientX-r.left)/r.width*3));};
 useWired(a,{
  frame:ms=>{
   const at=ms/a.cut.ms;
   box.current?.querySelectorAll<HTMLElement>('.jc-drop').forEach((el,i)=>{const d=fall[i],y=(at-d.from)/(d.land-d.from);el.style.setProperty('--y',String(y));el.dataset.on=String(y>0&&(good?i>=landed.current:y<1.35));});
   while(landed.current<fall.length&&at>=fall[landed.current].land){
    const hit=fall[landed.current].lane===lane;landed.current++;
    if(good?!hit:hit){a.end(false);return;}
    if(good){setGot(landed.current);playChain(landed.current+1);if(landed.current===fall.length)a.end(true);}
   }
  },
  key:e=>{const by=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;if(!by)return false;go(lane+by);return true;},
 });
 return <div className="jc-lanes" ref={box} data-good={good} onPointerDown={aim} onPointerMove={aim}>
  <span className="jc-tracks" aria-hidden="true"><i/><i/><i/></span>
  {fall.map((d,i)=><span className="jc-drop" key={i} aria-hidden="true" style={vars({'--l':d.lane})}>{good?<Popped/>:<b>{spoilers[(i+Math.floor(a.cut.dice[15]*6))%6]}</b>}</span>)}
  <span className="jc-me" aria-hidden="true" style={vars({'--l':lane})}>{good?<svg viewBox="0 0 120 120"><path d="M14 30h92l-14 84H28Z" fill="#fff" stroke="#0b0c14" strokeWidth="7" strokeLinejoin="round"/><path d="M34 34h16l3 76H41ZM70 34h16l-7 76H67Z" fill="#ff3d3d"/><path d="M12 30q10-18 24-10 10-16 25-6 16-10 25 6 16-6 22 10Z" fill={got?'#fff2c4':'#0b0c14'} stroke="#0b0c14" strokeWidth="6" strokeLinejoin="round"/></svg>:<Mascot id="stunt"/>}</span>
  <span className="jc-pads">{[-1,1].map(by=><button type="button" key={by} aria-label={by<0?'Move left':'Move right'} onClick={e=>{if(e.detail===0)go(lane+by);}}/>)}</span>
 </div>;
}

const begs=['Push me','Go on','Just once','Everyone does'];
function Still(a:Act){
 const [n,setN]=useState(0),touch=()=>{if(!a.done&&a.now.current>0)a.end(false);};
 useWired(a,{frame:ms=>{const k=Math.min(3,Math.max(0,Math.floor(ms/a.cut.ms*4)));if(k!==n)setN(k);},key:e=>{if(e.key==='Tab'||e.key==='Shift')return false;touch();return true;}});
 return <div className="jc-still" onPointerDown={touch}><svg viewBox="0 0 220 40" aria-hidden="true"><path d="M20 6l16 26L52 6M94 6l16 26L126 6M168 6l16 26L200 6" fill="none" stroke="#0b0c14" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round"/></svg><button type="button" tabIndex={-1} onClick={touch}><span>{a.done==='hit'?'Fine.':begs[n]}</span></button></div>;
}

function Flip(a:Act){
 useWired(a,{});
 return <div className="jc-flip" data-n={a.cut.ids.length}>{a.cut.ids.map((id,i)=><button type="button" key={id} data-down={i===a.cut.answer&&a.done!=='hit'} data-right={a.done?i===a.cut.answer:undefined} aria-label={`${a.title(id)}${i===a.cut.answer?', upside down':''}`} style={vars({'--r':a.cut.dice[i]*2-1})} {...press(()=>a.end(i===a.cut.answer))}><Art slug={a.slug(id)} title={a.title(id)} className="jc-art"/></button>)}</div>;
}

function Choice({a,labels,className}:{a:Act;labels:readonly string[];className:string}){
 return <div className={className} role="group" aria-label="Answers">{labels.map((l,i)=><button type="button" key={l} data-right={a.done?i===a.cut.answer:undefined} {...press(()=>a.end(i===a.cut.answer))}>{l}</button>)}</div>;
}
const pickKeys=(a:Act,n:number)=>(e:KeyboardEvent)=>{const i=digit(e,n);if(i===null)return false;a.end(i===a.cut.answer);return true;};

function Fill(a:Act){
 useWired(a,{key:pickKeys(a,3)});
 const sign=a.cut.options[3]??'',real=a.cut.options[a.cut.answer],longest=Math.max(...sign.split(' ').map(w=>w.length));
 return <div className="jc-fill"><p className="jc-sign" style={vars({'--n':longest})}><span className="sr-only">{sign.replace('_',' blank ')}</span>{sign.split(' ').map((w,k)=><span key={k} aria-hidden="true">{[...w].map((c,i)=>c==='_'?<b key={i} data-in={a.done==='hit'}>{a.done?real:'?'}</b>:<i key={i}>{c}</i>)}</span>)}</p><Choice a={a} labels={a.cut.options.slice(0,3)} className="jc-letters"/></div>;
}

const wipeCols=8,wipeRows=12;
function Wipe(a:Act){
 const cv=useRef<HTMLCanvasElement>(null),cells=useRef(new Set<number>()),last=useRef<{x:number;y:number}|null>(null),band=useRef(0),dice=a.cut.dice,id=a.cut.ids[0];
 useEffect(()=>{
  const c=cv.current,ctx=c?.getContext('2d');if(!c||!ctx)return;
  ctx.globalCompositeOperation='source-over';
  const g=ctx.createLinearGradient(0,0,c.width,c.height);g.addColorStop(0,'#b7a68b');g.addColorStop(.5,'#8d7b60');g.addColorStop(1,'#a8967a');ctx.fillStyle=g;ctx.fillRect(0,0,c.width,c.height);
  for(let i=0;i<260;i++){const r=dice[i%16]*7919*(i+1)%1,q=dice[(i+5)%16]*6101*(i+3)%1;ctx.fillStyle=i%3?'rgba(255,255,255,.2)':'rgba(50,36,16,.22)';ctx.beginPath();ctx.arc(r*c.width,q*c.height,1+i%5,0,7);ctx.fill();}
  ctx.fillStyle='rgba(50,36,16,.5)';ctx.font='900 44px Unbounded,system-ui,sans-serif';ctx.textAlign='center';ctx.save();ctx.translate(c.width/2,c.height/2);ctx.rotate(-.12);ctx.fillText('wash me',0,12);ctx.restore();
 },[dice]);
 const rub=(x:number,y:number)=>{
  const c=cv.current,ctx=c?.getContext('2d');if(!c||!ctx||a.done)return;
  const p=last.current??{x,y},R=.17;last.current={x,y};
  ctx.globalCompositeOperation='destination-out';ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=c.width*R*2;ctx.beginPath();ctx.moveTo(p.x*c.width,p.y*c.height);ctx.lineTo(x*c.width+.1,y*c.height);ctx.stroke();
  const steps=Math.max(1,Math.ceil(Math.hypot(x-p.x,y-p.y)/.06));
  for(let s=0;s<=steps;s++){const qx=p.x+(x-p.x)*s/steps,qy=p.y+(y-p.y)*s/steps;for(let i=0;i<wipeCols*wipeRows;i++){const dx=(i%wipeCols+.5)/wipeCols-qx,dy=((Math.floor(i/wipeCols)+.5)/wipeRows-qy)*1.5;if(dx*dx+dy*dy<R*R)cells.current.add(i);}}
  playScratch(.4);if(cells.current.size>=wipeCols*wipeRows*.7)a.end(true);
 };
 const move=(e:ReactPointerEvent<HTMLDivElement>)=>{const r=e.currentTarget.getBoundingClientRect();rub((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);};
 const swipe=()=>{const y=(band.current%6+.5)/6;band.current++;last.current={x:0,y};rub(1,y);last.current=null;};
 useWired(a,{key:e=>{if(e.key!==' ')return false;swipe();return true;}});
 return <div className="jc-wipe"><div onPointerDown={e=>{last.current=null;move(e);}} onPointerMove={move} onPointerLeave={()=>{last.current=null;}}><Art slug={a.slug(id)} title={a.title(id)} className="jc-art"/><canvas ref={cv} width={320} height={480} aria-hidden="true"/></div><button type="button" className="sr-only" onClick={swipe}>Wipe a strip</button></div>;
}

function Name(a:Act){
 const id=a.cut.ids[0];useWired(a,{key:pickKeys(a,3)});
 return <div className="jc-name"><span className="jc-crop" data-open={!!a.done} style={vars({'--ox':`${20+a.cut.dice[0]*60}%`,'--oy':`${14+a.cut.dice[1]*38}%`,'--z':[2.3,2.8,3.3][a.cut.hard]})}><Art slug={a.slug(id)} title="?" className="jc-art"/></span><Choice a={a} labels={a.cut.options} className="jc-titles"/></div>;
}

function Boss(a:Act){
 const [n,setN]=useState(1),pick=(i:number)=>{if(!a.done)a.end(i===a.cut.answer);};
 useWired(a,{frame:ms=>{const k=Math.min(3,1+Math.floor(Math.max(0,ms)/(a.calm?2600:a.cut.ms*.2)));if(k!==n){setN(k);playJuice('clue');}},key:pickKeys(a,4)});
 return <div className="jc-boss"><ol aria-live="polite">{a.cut.clues.slice(0,a.done?3:n).map((c,i)=><li key={i}><b>{i+1}</b><span>{c}</span></li>)}</ol><div>{a.cut.ids.map((id,i)=><button type="button" key={id} aria-label={a.title(id)} data-right={a.done?i===a.cut.answer:undefined} {...press(()=>pick(i))}><Art slug={a.slug(id)} title={a.title(id)} className="jc-art"/></button>)}</div></div>;
}

const scenes:Record<JcKind,(a:Act)=>React.JSX.Element>={clap:Clap,focus:Focus,find:Find,pop:Pop,older:Older,crank:Crank,fix:Fix,hush:Hush,dodge:Lanes,catch:Lanes,still:Still,flip:Flip,fill:Fill,wipe:Wipe,name:Name,boss:Boss};
export function Scene(a:Act){const S=scenes[a.cut.kind];return <S {...a}/>;}
/** Find it names its movie; every other order says it all. */
export const howTo=(c:Cut,title:(id:number)=>string)=>c.kind==='find'?title(c.ids[c.answer]):jcGames[c.kind].how;
