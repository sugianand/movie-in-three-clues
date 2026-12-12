'use client';
import {useEffect,useMemo,useSyncExternalStore,type CSSProperties} from 'react';
import {createPortal} from 'react-dom';
import {applyTheme,parseTheme,readSavedTheme,themeKey,type ThemeId} from '@/lib/themes';

/*
 * Theme decorations. Purely visual, aria-hidden and pointer-events:none (see app/themes-fx.css).
 * - The back layer sits inside <main> right after the poster wall (z-index -1), so it frames the
 *   page edges above the posters but always below text, panels and controls.
 * - The top layer is portalled to <body> and only draws a thin strip along the very top edge
 *   (string lights / marquee bulbs / red-green light), above the sticky header but clear of its buttons.
 * Original renders nothing.
 */

type Pt=[number,number];
function seeded(seed:number){let s=seed%2147483647||1;return()=>(s=s*16807%2147483647)/2147483647;}
function smooth(points:Pt[],closed=false){
 if(points.length<3)return '';
 const f=(n:number)=>n.toFixed(1);
 let d=`M${f(points[0][0])} ${f(points[0][1])}`;
 for(let i=1;i<points.length-1;i++){const [x,y]=points[i],[nx,ny]=points[i+1];d+=`Q${f(x)} ${f(y)} ${f((x+nx)/2)} ${f((y+ny)/2)}`;}
 const last=points[points.length-1];d+=`L${f(last[0])} ${f(last[1])}`;return closed?d+'Z':d;
}
export type Vine={body:string[];pods:Pt[];root:Pt};
/** Grows tapering, curling tendrils (filled outlines, not strokes) from (x,y) towards `angle`. */
export function grow(seed:number,origins:{x:number;y:number;angle:number;len:number;width:number}[]):Vine{
 const r=seeded(seed),body:string[]=[],pods:Pt[]=[];
 function tendril(x:number,y:number,a:number,len:number,width:number,depth:number){
  const steps=Math.max(8,Math.round(len/7)),seg=len/steps,line:Pt[]=[[x,y]];
  const curl=(r()<.5?-1:1)*(.012+r()*.03);let wobble=(r()-.5)*.08;
  for(let i=1;i<=steps;i++){
   const t=i/steps;wobble+=(r()-.5)*.06;a+=wobble*.5+curl*Math.pow(t,2.2)*9;
   x+=Math.cos(a)*seg;y+=Math.sin(a)*seg;line.push([x,y]);
   if(depth>0&&i>3&&i<steps-4&&r()<.11)tendril(x,y,a+(r()<.5?-1:1)*(.55+r()*.7),len*(.22+r()*.3)*(1-t*.5),Math.max(3,width*(1-t)*.6),depth-1);
   if(depth>0&&r()<.025)pods.push([x+(r()-.5)*10,y+(r()-.5)*10]);
  }
  const left:Pt[]=[],right:Pt[]=[];
  line.forEach((p,i)=>{
   const q=line[Math.min(i+1,line.length-1)],o=line[Math.max(i-1,0)],dx=q[0]-o[0],dy=q[1]-o[1],m=Math.hypot(dx,dy)||1;
   const t=i/(line.length-1),w=(width*Math.pow(1-t,.85))/2+.35;
   left.push([p[0]-dy/m*w,p[1]+dx/m*w]);right.push([p[0]+dy/m*w,p[1]-dx/m*w]);
  });
  body.push(smooth([...left,...right.reverse()],true));
 }
 origins.forEach(o=>tendril(o.x,o.y,o.angle,o.len,o.width*1.7,2));
 return {body,pods,root:[origins[0].x,origins[0].y]};
}

const flips={none:undefined,x:'matrix(-1 0 0 1 400 0)',y:'matrix(1 0 0 -1 0 400)',xy:'matrix(-1 0 0 -1 400 400)'};
export type Flip=keyof typeof flips;
/** Vine art drawn from the top-left (or left-middle) of a 400x400 box; `flip` mirrors it into another corner. */
export function VineSvg({vine,className,id,flip='none'}:{vine:Vine;className:string;id:string;flip?:Flip}){
 return <svg className={className} viewBox="0 0 400 400" preserveAspectRatio="xMinYMin meet" aria-hidden="true" focusable="false">
  <defs><radialGradient id={`${id}-root`}><stop offset="0" stopColor="#000" stopOpacity=".85"/><stop offset=".55" stopColor="#12020a" stopOpacity=".45"/><stop offset="1" stopColor="#12020a" stopOpacity="0"/></radialGradient><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#020001"/><stop offset=".5" stopColor="#1a0408"/><stop offset="1" stopColor="#4a0b16"/></linearGradient></defs>
  <g transform={flips[flip]}>
   <circle cx={vine.root[0]} cy={vine.root[1]} r="120" fill={`url(#${id}-root)`}/>
   {vine.body.map((d,i)=><path key={i} d={d} fill={`url(#${id})`} stroke="#ff2448" strokeOpacity=".32" strokeWidth=".9"/>)}
   {vine.pods.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={2.2+(i%3)} fill="#ff3355" fillOpacity=".55"/>)}
  </g>
 </svg>;
}

function StrangerBack(){
 const corners=useMemo(()=>[
  grow(11,[{x:0,y:0,angle:.25,len:330,width:15},{x:0,y:0,angle:.75,len:290,width:13},{x:0,y:0,angle:1.25,len:340,width:14},{x:0,y:30,angle:.05,len:200,width:9},{x:20,y:0,angle:1.5,len:210,width:9}]),
  grow(29,[{x:0,y:0,angle:.35,len:300,width:14},{x:0,y:0,angle:.9,len:330,width:15},{x:0,y:0,angle:1.35,len:260,width:11},{x:30,y:0,angle:1.1,len:180,width:8}]),
  grow(47,[{x:0,y:0,angle:.2,len:280,width:13},{x:0,y:0,angle:.8,len:320,width:15},{x:0,y:0,angle:1.3,len:300,width:12}]),
  grow(73,[{x:0,y:0,angle:.4,len:310,width:14},{x:0,y:0,angle:1.0,len:280,width:13},{x:0,y:20,angle:.1,len:220,width:9}]),
 ],[]);
 const sides=useMemo(()=>[grow(91,[{x:0,y:200,angle:-.5,len:170,width:11},{x:0,y:200,angle:.15,len:200,width:12},{x:0,y:200,angle:.7,len:160,width:10}]),grow(113,[{x:0,y:200,angle:-.3,len:190,width:12},{x:0,y:200,angle:.5,len:170,width:11}])],[]);
 const spores=useMemo(()=>{const r=seeded(7);return Array.from({length:18},()=>({x:r()*100,y:20+r()*80,s:2+r()*4,d:14+r()*16,delay:-r()*30,drift:(r()-.5)*80}));},[]);
 return <>
  <div className="fx-flash"/>
  {corners.map((v,i)=><VineSvg key={i} vine={v} id={`fx-vg-${i}`} flip={(['none','x','y','xy'] as const)[i]} className={`fx-vine fx-vine-corner fx-vine-c${i}`}/>)}
  {sides.map((v,i)=><VineSvg key={i} vine={v} id={`fx-vs-${i}`} flip={i?'x':'none'} className={`fx-vine fx-vine-side fx-vine-s${i}`}/>)}
  <div className="fx-spores">{spores.map((s,i)=><i key={i} style={{left:`${s.x}%`,top:`${s.y}%`,width:s.s,height:s.s,animationDuration:`${s.d}s`,animationDelay:`${s.delay}s`,'--drift':`${s.drift}px`} as CSSProperties}/>)}</div>
 </>;
}
function StrangerTop(){
 return <div className="fx-lights">{Array.from({length:48},(_,i)=><span key={i}><i/></span>)}</div>;
}

const neon={fill:'none',stroke:'currentColor',strokeWidth:6,strokeLinejoin:'round' as const};
function SquidBack(){
 return <>
  <svg className="fx-sq fx-sq-circle" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><circle cx="50" cy="50" r="44" {...neon}/></svg>
  <svg className="fx-sq fx-sq-tri" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d="M50 8 93 86H7Z" {...neon}/></svg>
  <svg className="fx-sq fx-sq-square" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><rect x="8" y="8" width="84" height="84" {...neon}/></svg>
  <div className="fx-sq-rail fx-sq-rail-l"/><div className="fx-sq-rail fx-sq-rail-r"/>
  <svg className="fx-dalgona" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
   <defs><radialGradient id="fx-dal" cx=".42" cy=".38" r=".7"><stop offset="0" stopColor="#f4c36a"/><stop offset=".6" stopColor="#d48a2c"/><stop offset="1" stopColor="#8f4f12"/></radialGradient></defs>
   <circle cx="100" cy="100" r="96" fill="url(#fx-dal)"/>
   <circle cx="100" cy="100" r="96" fill="none" stroke="#6d3a0c" strokeWidth="5" strokeOpacity=".5"/>
   {[[60,58,5],[140,70,4],[72,140,6],[130,138,3],[100,40,3],[45,100,4],[158,110,5],[110,160,4]].map(([x,y,r],i)=><circle key={i} cx={x} cy={y} r={r} fill="#fff3d0" fillOpacity=".28"/>)}
   <path d="M100 52 112 86 148 87 119 108 130 143 100 122 70 143 81 108 52 87 88 86Z" fill="none" stroke="#5c2f07" strokeWidth="4" strokeOpacity=".7" strokeLinejoin="round" strokeDasharray="7 4"/>
  </svg>
  <svg className="fx-stairs" viewBox="0 0 240 200" aria-hidden="true" focusable="false">
   {Array.from({length:6},(_,i)=>{const x=20+i*30,y=160-i*24;return <g key={i}><path d={`M${x} ${y}l30-12v24l-30 12Z`} fill="#ff6fae"/><path d={`M${x} ${y}l30-12 26 10-30 12Z`} fill="#ffc2dc"/><path d={`M${x} ${y}v24l-26-10v-24Z`} fill="#c83c80"/></g>;})}
   <path d="M200 40l26 10v130l-26-10Z" fill="#4dd6c8" fillOpacity=".7"/><path d="M40 168l-26-10v30l26 10Z" fill="#ffd166" fillOpacity=".75"/>
  </svg>
  <div className="fx-tag" aria-hidden="true"><span>456</span></div>
 </>;
}
function SquidTop(){return <div className="fx-light-bar"><i className="fx-light-green"/><i className="fx-light-red"/></div>;}

function CinemaBack(){
 return <>
  <div className="fx-leak fx-leak-a"/><div className="fx-leak fx-leak-b"/>
  <div className="fx-film fx-film-l"><div/></div><div className="fx-film fx-film-r"><div/></div>
  <div className="fx-curtain fx-curtain-l"/><div className="fx-curtain fx-curtain-r"/>
  <div className="fx-grain"/>
 </>;
}
function CinemaTop(){return <div className="fx-marquee">{Array.from({length:70},(_,i)=><i key={i}/>)}</div>;}

function subscribeTheme(onChange:()=>void){
 const observer=new MutationObserver(onChange);
 observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-cinema-theme']});
 return()=>observer.disconnect();
}
/** The theme currently applied to <html> (null during server render). */
export function useActiveTheme():ThemeId|null{
 const raw=useSyncExternalStore(subscribeTheme,()=>document.documentElement.dataset.cinemaTheme??'',()=>null);
 return raw===null?null:parseTheme(raw);
}

export function ThemeFx(){
 const theme=useActiveTheme();
 useEffect(()=>{
  // The boot script in layout.tsx usually set this already; this is the fallback.
  if(!document.documentElement.dataset.cinemaTheme)applyTheme(readSavedTheme());
  function sync(event:StorageEvent){if(event.key!==themeKey&&event.key!==null)return;applyTheme(parseTheme(event.newValue));}
  window.addEventListener('storage',sync);
  return()=>window.removeEventListener('storage',sync);
 },[]);
 if(!theme||theme==='original')return null;
 const back=theme==='midnight'?<StrangerBack/>:theme==='arena'?<SquidBack/>:<CinemaBack/>;
 const top=theme==='midnight'?<StrangerTop/>:theme==='arena'?<SquidTop/>:<CinemaTop/>;
 return <>
  <div className={`theme-fx theme-fx-${theme}`} aria-hidden="true">{back}</div>
  {createPortal(<div className={`theme-fx-top theme-fx-top-${theme}`} aria-hidden="true">{top}</div>,document.body)}
 </>;
}
