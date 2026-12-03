import {confettiCount,confettiDuration} from './juice-math.ts';
const colors=['#4169ff','#8ea5ff','#ffd166','#ff5d8f','#2ee6a6','#ffffff'];
type P={x:number;y:number;vx:number;vy:number;w:number;h:number;r:number;vr:number;c:string};

/** Dependency-free canvas confetti. Fires once, runs ~2s (3s when `big`), then removes its canvas. */
export function launchConfetti(opts:{big?:boolean;origin?:{x:number;y:number}}={}){
 if(typeof document==='undefined'||typeof window==='undefined'||document.hidden)return;
 if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return;
 const big=!!opts.big,canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 if(!ctx)return;
 const dpr=Math.min(window.devicePixelRatio||1,1.5),w=window.innerWidth,h=window.innerHeight;
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);canvas.className='juice-confetti';canvas.setAttribute('aria-hidden','true');
 canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999';
 document.body.appendChild(canvas);ctx.scale(dpr,dpr);
 const n=confettiCount(big,w),ox=(opts.origin?.x??.5)*w,oy=(opts.origin?.y??(big?.35:.45))*h,duration=confettiDuration(big);
 const ps:P[]=Array.from({length:n},()=>{const a=-Math.PI/2+(Math.random()-.5)*(big?2.6:1.9),s=(big?9:7)+Math.random()*(big?9:6);
  return {x:ox,y:oy,vx:Math.cos(a)*s,vy:Math.sin(a)*s,w:6+Math.random()*6,h:4+Math.random()*5,r:Math.random()*6.28,vr:(Math.random()-.5)*.4,c:colors[Math.floor(Math.random()*colors.length)]};});
 const t0=performance.now();let last=t0,raf=0,done=false;
 const end=()=>{if(done)return;done=true;cancelAnimationFrame(raf);canvas.remove();};
 const frame=(now:number)=>{
  const el=now-t0;if(el>=duration||!canvas.isConnected){end();return;}
  const dt=Math.min(2,(now-last)/16.67);last=now;
  ctx.clearRect(0,0,w,h);const fade=el>duration-500?Math.max(0,(duration-el)/500):1;ctx.globalAlpha=fade;
  for(const p of ps){p.vx*=Math.pow(.985,dt);p.vy=p.vy*Math.pow(.985,dt)+.32*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.r+=p.vr*dt;
   if(p.y>h+20)continue;ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.r);ctx.fillStyle=p.c;ctx.fillRect(-p.w/2,-p.h/2,p.w,p.h);ctx.restore();}
  raf=requestAnimationFrame(frame);
 };
 raf=requestAnimationFrame(frame);
 setTimeout(end,duration+300);
}
