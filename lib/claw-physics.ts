// Claw Machine physics: round capsules in a box, in units where the pit is 400 wide. No DOM and no clock, so it can be tested.
// Positions are Verlet (velocity is position minus last position), which keeps a small pile calm and cheap.
export type Ball={id:number;x:number;y:number;px:number;py:number;a:number;va:number};
export type Pit={h:number;balls:Ball[]};
export const pitW=400,ballR=39,pitStep=1/120;
/** How close to a wall the claw can get. */
export const clawMin=26;
const gravity=1500,passes=8;

export const addBall=(p:Pit,id:number,x:number,y=-ballR):Ball=>{const b={id,x,y,px:x,py:y,a:0,va:0};p.balls.push(b);return b;};
/** Velocity in units a second. */
export const push=(b:Ball,vx:number,vy:number)=>{b.px-=vx*pitStep;b.py-=vy*pitStep;};

/** One fixed step. `lean` is sideways gravity (the boat), from -1 to 1. */
export function stepPit(p:Pit,lean=0){
 const g=gravity*pitStep*pitStep;
 for(const b of p.balls){
  let vx=(b.x-b.px)*.997,vy=(b.y-b.py)*.997;
  const v=Math.hypot(vx,vy),top=ballR*.4;if(v>top){vx*=top/v;vy*=top/v;}
  b.px=b.x;b.py=b.y;b.x+=vx+g*lean;b.y+=vy+g;
  // Weighted at the bottom, like a wobble toy: capsules roll a little, then their posters swing back upright.
  b.va+=(vx/ballR/pitStep*5-b.a*60-b.va*5)*pitStep;b.a+=b.va*pitStep;
 }
 for(let n=0;n<passes;n++){
  for(let i=0;i<p.balls.length;i++)for(let j=i+1;j<p.balls.length;j++){
   const a=p.balls[i],b=p.balls[j];let dx=b.x-a.x;const dy=b.y-a.y,d2=dx*dx+dy*dy;
   if(d2>=4*ballR*ballR)continue;
   // Two capsules exactly in line would balance for ever.
   if(Math.abs(dx)<.01)dx=(i+j)%2?.01:-.01;
   const d=Math.sqrt(dx*dx+dy*dy)||.01,k=(2*ballR-d)/d/2;
   a.x-=dx*k;a.y-=dy*k;b.x+=dx*k;b.y+=dy*k;
  }
  for(const b of p.balls){
   if(b.x<ballR)b.x=ballR;else if(b.x>pitW-ballR)b.x=pitW-ballR;
   if(b.y>p.h-ballR){b.y=p.h-ballR;if(!n)b.px+=(b.x-b.px)*.05;}
  }
 }
}
/** The capsule a claw coming down at `x` would touch first. `off` is how far off its centre that is, in radii. */
export function under(balls:readonly Ball[],x:number):{id:number;off:number;y:number}|null{
 let hit:{id:number;off:number;y:number}|null=null;
 for(const b of balls){
  const off=(x-b.x)/ballR;if(Math.abs(off)>.96)continue;
  const y=b.y-ballR*Math.sqrt(1-off*off);
  if(!hit||y<hit.y)hit={id:b.id,off,y};
 }
 return hit;
}
/** Is there a fair opening to come down and hold this capsule? A sliver at the edge doesn't count. */
export function reachable(balls:readonly Ball[],id:number,grip:number):boolean{
 const b=balls.find(x=>x.id===id);if(!b)return false;
 let open=0;
 for(let k=-6;k<=6;k++){const x=b.x+k/6*grip*ballR*.9;if(x>=clawMin&&x<=pitW-clawMin&&under(balls,x)?.id===id)open++;}
 return open>=4;
}
/** Kicks the pile up. With `lift`, those capsules go highest, so something buried can come out on top. */
export function kick(p:Pit,rng:()=>number,power=1,lift:readonly number[]=[]){
 for(const b of p.balls){const up=lift.includes(b.id)?1.5:.55+rng()*.5;push(b,(rng()-.5)*620*power,-680*up*power);}
}
