'use client';
import {useEffect,useId,useMemo,useState,useSyncExternalStore,type CSSProperties} from 'react';
import {createPortal} from 'react-dom';

/*
 * Stranger Things ("midnight") vines: living Upside Down tendrils.
 * - EdgeGlimpses: a few small tendrils peeking in from the page edges (inside the fixed .theme-fx back layer).
 * - VineGrapples: thin tendrils that creep out and grip the wordmark, the screen's main heading and the
 *   corners of the main glass panel. Each is an absolutely positioned, aria-hidden, pointer-events:none
 *   overlay appended to its host element, so it scrolls with it and never shifts layout.
 * A tendril is a filled, tapering outline revealed by a mask whose stroke draws on (stroke-dashoffset),
 * so it visibly grows, retracts a little and regrows; its group writhes and twitches with transforms.
 * Under prefers-reduced-motion every animation is off and the vines simply sit there fully grown.
 */

type Pt=[number,number];
function seeded(seed:number){let s=Math.abs(Math.round(seed))%2147483647||1;return()=>(s=s*16807%2147483647)/2147483647;}
const f=(n:number)=>n.toFixed(1);

/** Catmull-Rom through the control points, `n` samples per segment. */
function spline(c:Pt[],n=8):Pt[]{
 const out:Pt[]=[];
 for(let i=0;i<c.length-1;i++){
  const p0=c[Math.max(i-1,0)],p1=c[i],p2=c[i+1],p3=c[Math.min(i+2,c.length-1)];
  for(let k=0;k<n;k++){
   const t=k/n,t2=t*t,t3=t2*t;
   out.push([0,1].map(j=>.5*(2*p1[j]+(-p0[j]+p2[j])*t+(2*p0[j]-5*p1[j]+4*p2[j]-p3[j])*t2+(-p0[j]+3*p1[j]-3*p2[j]+p3[j])*t3)) as Pt);
  }
 }
 out.push(c[c.length-1]);return out;
}
/** Continues a line into a tightening curl, like a fern tip or the show's grasping tendrils. */
function curl(line:Pt[],dir:1|-1,size:number,turns=1.1):Pt[]{
 const out=[...line],n=line.length;
 const [x0,y0]=line[n-2],[x1,y1]=line[n-1];
 let a=Math.atan2(y1-y0,x1-x0),x=x1,y=y1;
 const steps=Math.round(14*turns),total=turns*Math.PI*2;
 for(let i=1;i<=steps;i++){const t=i/steps,step=size*(1-t*.82)*.42;a+=dir*total/steps*(.6+t*.8);x+=Math.cos(a)*step;y+=Math.sin(a)*step;out.push([x,y]);}
 return out;
}
function smooth(points:Pt[],closed=false){
 if(points.length<3)return '';
 let d=`M${f(points[0][0])} ${f(points[0][1])}`;
 for(let i=1;i<points.length-1;i++){const [x,y]=points[i],[nx,ny]=points[i+1];d+=`Q${f(x)} ${f(y)} ${f((x+nx)/2)} ${f((y+ny)/2)}`;}
 const last=points[points.length-1];d+=`L${f(last[0])} ${f(last[1])}`;return closed?d+'Z':d;
}
const widthAt=(w:number,t:number)=>w*Math.pow(1-t,.8)+.45;
function normals(line:Pt[]){
 return line.map((p,i)=>{const q=line[Math.min(i+1,line.length-1)],o=line[Math.max(i-1,0)],dx=q[0]-o[0],dy=q[1]-o[1],m=Math.hypot(dx,dy)||1;return [dx/m,dy/m] as Pt;});
}
function outline(line:Pt[],w:number){
 const tan=normals(line),left:Pt[]=[],right:Pt[]=[];
 line.forEach((p,i)=>{const t=i/(line.length-1),h=widthAt(w,t)/2,[tx,ty]=tan[i];left.push([p[0]-ty*h,p[1]+tx*h]);right.push([p[0]+ty*h,p[1]-tx*h]);});
 return smooth([...left,...right.reverse()],true);
}

export type TendrilSpec={
 /** Centre line, root first. */
 line:Pt[];
 /** Width at the root (px in the svg's user space). */
 w:number;
 /** Seconds before it starts to grow. */
 delay:number;
 seed:number;
 /** Writhe amplitude in degrees (around the root). */
 sway?:number;
 thorns?:boolean;
};
type Built={key:string;center:string;body:string;vein:string;thorns:string;nodes:{x:number;y:number;r:number}[];box:[number,number,number,number];style:CSSProperties};
function build(t:TendrilSpec,i:number):Built{
 const r=seeded(t.seed*31+i),{line,w}=t,tan=normals(line);
 let thorns='';const nodes:Built['nodes']=[];
 if(t.thorns!==false)for(let k=3;k<line.length-6;k+=3+Math.floor(r()*4)){
  const tt=k/(line.length-1),h=widthAt(w,tt)/2;if(h<.9)continue;
  const s=r()<.5?-1:1,[x,y]=line[k],[tx,ty]=tan[k],nx=-ty*s,ny=tx*s,len=h*1.3+1.2;
  thorns+=`M${f(x-tx*h*.9+nx*h*.7)} ${f(y-ty*h*.9+ny*h*.7)}L${f(x+nx*(h+len)+tx*len*.7)} ${f(y+ny*(h+len)+ty*len*.7)}L${f(x+tx*h*.5+nx*h*.7)} ${f(y+ty*h*.5+ny*h*.7)}Z`;
  if(r()<.35)nodes.push({x:x+nx*h*.2,y:y+ny*h*.2,r:Math.max(.8,h*.45)});
 }
 const xs=line.map(p=>p[0]),ys=line.map(p=>p[1]),pad=w*2+8;
 const box:Built['box']=[Math.min(...xs)-pad,Math.min(...ys)-pad,Math.max(...xs)-Math.min(...xs)+pad*2,Math.max(...ys)-Math.min(...ys)+pad*2];
 const [rx,ry]=line[0];
 const style={'--d':`${t.delay.toFixed(2)}s`,'--loop':`${(13+r()*7).toFixed(1)}s`,'--writhe':`${(5+r()*4).toFixed(1)}s`,'--twitch':`${(8+r()*9).toFixed(1)}s`,'--sway':`${(t.sway??3)*(r()<.5?-1:1)}deg`,transformOrigin:`${f(rx)}px ${f(ry)}px`} as CSSProperties;
 return {key:`${i}`,center:smooth(line),body:outline(line,w),vein:outline(line,w*.28),thorns,nodes,box,style};
}

/** Renders tendrils into a <g>; caller supplies the <svg>. */
function Tendrils({specs}:{specs:TendrilSpec[]}){
 const uid=useId().replace(/[^a-zA-Z0-9_-]/g,'');
 const built=useMemo(()=>specs.map(build),[specs]);
 return <>{built.map((b,i)=>{
  const id=`ud${uid}${i}`,maxW=specs[i].w+6;
  return <g key={b.key} className="ud-t" style={b.style}>
   <g className="ud-t-twitch" style={{transformOrigin:b.style.transformOrigin}}>
    <mask id={id} maskUnits="userSpaceOnUse" x={b.box[0]} y={b.box[1]} width={b.box[2]} height={b.box[3]}>
     <path className="ud-t-grow" d={b.center} pathLength={1} fill="none" stroke="#fff" strokeWidth={maxW} strokeLinecap="round" strokeLinejoin="round"/>
    </mask>
    <g mask={`url(#${id})`}>
     {b.thorns&&<path d={b.thorns} fill="#0c0105" stroke="#ff2448" strokeOpacity=".25" strokeWidth=".5"/>}
     <path d={b.body} fill="#0c0105" stroke="#ff2448" strokeOpacity=".3" strokeWidth=".7"/>
     <path className="ud-t-vein" d={b.vein} fill="#ff2a4a" fillOpacity=".24"/>
     {b.nodes.map((n,k)=><circle key={k} cx={n.x} cy={n.y} r={n.r} fill="#ff3355" fillOpacity=".6"/>)}
    </g>
   </g>
  </g>;
 })}</>;
}

/** Random-walk tendril from (x,y) heading `angle`, ending in a curl. */
function sprout(seed:number,x:number,y:number,angle:number,len:number,w:number,delay:number,branches=1):TendrilSpec[]{
 const r=seeded(seed),steps=Math.max(6,Math.round(len/12)),seg=len/steps,line:Pt[]=[[x,y]];
 let a=angle,bend=(r()-.5)*.25;const out:TendrilSpec[]=[];
 for(let i=1;i<=steps;i++){
  bend+=(r()-.5)*.18;a+=bend*.35;x+=Math.cos(a)*seg;y+=Math.sin(a)*seg;line.push([x,y]);
  if(branches>0&&i===Math.round(steps*.45)){branches--;out.push(...sprout(seed+7,x,y,a+(r()<.5?-1:1)*(.7+r()*.4),len*.42,w*.5,delay+.7,0));}
 }
 out.unshift({line:curl(spline(line,3),r()<.5?1:-1,Math.max(6,w*2.4),.9+r()*.5),w,delay,seed,sway:2.5});
 return out;
}

/* ---------- Edge glimpses (back layer) ---------- */
type Spot={cls:string;specs:TendrilSpec[]};
export function EdgeGlimpses(){
 const spots=useMemo<Spot[]>(()=>[
  {cls:'ud-edge-l',specs:sprout(3,0,118,-.35,150,9,.2)},
  {cls:'ud-edge-r',specs:sprout(13,200,70,Math.PI+.4,140,8,.5,0)},
  {cls:'ud-edge-bl',specs:sprout(23,30,200,-1.15,130,9,.8,0)},
  {cls:'ud-edge-br',specs:sprout(37,200,120,Math.PI+.25,150,9,1.1)},
 ],[]);
 return <>{spots.map(s=><svg key={s.cls} className={`ud-edge ${s.cls}`} viewBox="0 0 200 200" aria-hidden="true" focusable="false"><Tendrils specs={s.specs}/></svg>)}</>;
}

/* ---------- Grapples (attached to text and panels) ---------- */
type Kind='word'|'heading'|'panel';
type Box={l:number;t:number;r:number;b:number};
type Layout={W:number;H:number;lines:Box[]};
const headingSel='main h1, main h2.practice-question, main .room-entry h2, main .daily-question';
const panelSel='main .practice-panel, main .daily-screen, main .room-entry .ticket, main .gz-card';
const smallQuery='(max-width:640px)';

function visible(el:Element|null):el is HTMLElement{
 if(!(el instanceof HTMLElement)||!el.isConnected)return false;
 const r=el.getBoundingClientRect();return r.width>8&&r.height>8&&!el.classList.contains('sr-only')&&getComputedStyle(el).visibility!=='hidden';
}
function findHosts():{el:HTMLElement;kind:Kind}[]{
 const out:{el:HTMLElement;kind:Kind}[]=[];
 const word=document.querySelector('.tc-logo-word');if(visible(word))out.push({el:word,kind:'word'});
 const heading=[...document.querySelectorAll(headingSel)].find(visible);if(heading)out.push({el:heading as HTMLElement,kind:'heading'});
 const panel=[...document.querySelectorAll(panelSel)].find(visible);if(panel)out.push({el:panel as HTMLElement,kind:'panel'});
 return out;
}
/** Line boxes of the host's own text (not our overlay), relative to the host's padding box. */
function measure(host:HTMLElement,slot:HTMLElement):Layout{
 const hr=host.getBoundingClientRect(),W=host.offsetWidth,H=host.offsetHeight,lines:Box[]=[];
 const walker=document.createTreeWalker(host,NodeFilter.SHOW_TEXT),range=document.createRange();
 for(let n=walker.nextNode();n;n=walker.nextNode()){
  if(slot.contains(n)||!n.textContent?.trim())continue;
  range.selectNodeContents(n);
  for(const r of range.getClientRects()){
   if(r.width<1)continue;
   const box={l:r.left-hr.left,t:r.top-hr.top,r:r.right-hr.left,b:r.bottom-hr.top},cy=(box.t+box.b)/2;
   const line=lines.find(x=>Math.abs((x.t+x.b)/2-cy)<(x.b-x.t)/2);
   if(line){line.l=Math.min(line.l,box.l);line.r=Math.max(line.r,box.r);line.t=Math.min(line.t,box.t);line.b=Math.max(line.b,box.b);}else lines.push(box);
  }
 }
 lines.sort((a,b)=>a.t-b.t);
 return {W,H,lines:lines.map(l=>({l:Math.round(l.l),t:Math.round(l.t),r:Math.round(l.r),b:Math.round(l.b)}))};
}

function wordSpecs({W,H}:Layout):TendrilSpec[]{
 // Up the left side, over the top of "THREE", down the right and curl; a second one under "CLUES".
 const a=curl(spline([[-7,H+6],[-6,H*.55],[-2,-3],[W*.35,-6],[W*.75,-2],[W+5,H*.25],[W+6,H*.6]],6),1,7,1);
 const b=curl(spline([[W*.15,H+8],[W*.45,H+2],[W*.8,H+5],[W+3,H+1]],6),-1,6,.9);
 return [{line:a,w:3,delay:.4,seed:3,sway:2,thorns:true},{line:b,w:2.3,delay:1.2,seed:5,sway:2.5}];
}
function headingSpecs({lines}:Layout,small:boolean):TendrilSpec[]{
 if(!lines.length)return [];
 const first=lines[0],last=lines[lines.length-1],lh=first.b-first.t,w=Math.min(7.5,Math.max(2.8,lh*.085));
 const cap=first.t+lh*.14;
 const out:TendrilSpec[]=[];
 // Creeps up from the left, hooks over the top-left of the first letter and curls into it.
 out.push({line:curl(spline([[first.l-lh*.7,first.b-lh*.05],[first.l-lh*.2,first.t+lh*.62],[first.l-lh*.1,cap+lh*.12],[first.l+lh*.1,cap-lh*.1],[first.l+lh*.34,cap-lh*.08]],7),1,lh*.18,1.1),w,delay:.3,seed:11,sway:3});
 // From the right of the last line: reaches left, hooks over the top of the last letter and curls down into it.
 const rx=last.r,ry=last.t+lh*.62;
 out.push({line:curl(spline([[rx+lh*.95,ry+lh*.1],[rx+lh*.42,ry],[rx+lh*.12,last.t+lh*.3],[rx-lh*.04,last.t+lh*.12],[rx-lh*.26,last.t+lh*.14]],7),-1,lh*.17,1.1),w:w*.9,delay:.9,seed:23,sway:3.5});
 // A thinner creeper from the same root that slides under the last line, hugging the letters' feet (desktop only).
 if(!small&&last.r-last.l>lh*2){
  const y=last.b-lh*.09,span=Math.min(last.r-last.l,lh*4.2),pts:Pt[]=[[rx+lh*.95,ry+lh*.12],[rx+lh*.35,y-lh*.02]];
  for(let k=1;k<=5;k++)pts.push([rx-span*k/5,y+(k%2?lh*.05:-lh*.02)]);
  out.push({line:curl(spline(pts,6),1,lh*.13,1.2),w:w*.6,delay:1.7,seed:37,sway:1.2});
 }
 return out;
}
function panelSpecs({W}:Layout,small:boolean):TendrilSpec[]{
 const s=small?.62:1,out:TendrilSpec[]=[];
 // Hooks around the rounded top-left corner, then over the top edge and down into the glass.
 out.push({line:curl(spline([[-22*s,100*s],[-10*s,52*s],[-1*s,16*s],[16*s,-2*s],[44*s,-7*s],[66*s,-1*s],[76*s,11*s]],7),1,10*s,1),w:6*s,delay:.6,seed:41,sway:2.5});
 out.push({line:curl(spline([[-16*s,74*s],[-4*s,40*s],[9*s,30*s]],7),-1,9*s,1),w:3.4*s,delay:1.4,seed:43,sway:3,thorns:false});
 if(!small){
  // Top-right: reaches over the top edge from above and grips round the corner, curling onto the side.
  out.push({line:curl(spline([[W-150,-34],[W-96,-16],[W-46,-9],[W-12,-1],[W+5,22],[W+4,54]],7),1,11,1),w:5.5,delay:1.1,seed:47,sway:2.5});
 }
 return out;
}

function subscribeSmall(cb:()=>void){const m=window.matchMedia(smallQuery);m.addEventListener('change',cb);return()=>m.removeEventListener('change',cb);}
function useSmall(){return useSyncExternalStore(subscribeSmall,()=>window.matchMedia(smallQuery).matches,()=>false);}

function Grapple({host,kind,small}:{host:HTMLElement;kind:Kind;small:boolean}){
 const [slot]=useState(()=>{const s=document.createElement('span');s.className=`ud-grip ud-grip-${kind}`;s.setAttribute('aria-hidden','true');return s;});
 const [layout,setLayout]=useState<Layout|null>(null);
 useEffect(()=>{
  const statik=getComputedStyle(host).position==='static';
  host.classList.add('ud-grip-host');if(statik)host.classList.add('ud-grip-static');
  host.appendChild(slot);
  let key='';
  const update=()=>{const next=measure(host,slot),k=JSON.stringify(next);if(k!==key){key=k;setLayout(next);}};
  const ro=new ResizeObserver(update);ro.observe(host);
  document.fonts?.ready.then(()=>{if(slot.isConnected)update();});
  return()=>{ro.disconnect();slot.remove();host.classList.remove('ud-grip-host','ud-grip-static');};
 },[host,slot]);
 const specs=useMemo(()=>!layout?[]:kind==='word'?wordSpecs(layout):kind==='heading'?headingSpecs(layout,small):panelSpecs(layout,small),[layout,kind,small]);
 if(!layout||!specs.length)return null;
 const {W,H}=layout;
 // The svg box matches the host exactly; tendrils spill out as overflow:visible ink, which never adds scrollable overflow.
 return createPortal(<svg className="ud-grip-svg" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true" focusable="false"><Tendrils specs={specs}/></svg>,slot);
}

export function VineGrapples(){
 const small=useSmall();
 const [hosts,setHosts]=useState<{el:HTMLElement;kind:Kind}[]>([]);
 useEffect(()=>{
  let raf=0;
  const scan=()=>{raf=0;const next=findHosts();setHosts(prev=>prev.length===next.length&&prev.every((h,i)=>h.el===next[i].el)?prev:next);};
  const queue=()=>{if(!raf)raf=requestAnimationFrame(scan);};
  const mo=new MutationObserver(queue);mo.observe(document.body,{childList:true,subtree:true});
  queue();
  return()=>{mo.disconnect();cancelAnimationFrame(raf);};
 },[]);
 return <>{hosts.map(h=><Grapple key={`${h.kind}-${small}`+hostKey(h.el)} host={h.el} kind={h.kind} small={small}/>)}</>;
}
const keys=new WeakMap<HTMLElement,number>();let nextKey=1;
function hostKey(el:HTMLElement){let k=keys.get(el);if(!k){k=nextKey++;keys.set(el,k);}return k;}
