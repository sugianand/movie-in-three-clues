import {bdLanes,bdPhrase,beatTime,type BdTrack} from '@/lib/beat';

/* The note highway: four lanes drawn on one canvas in simple perspective. The game owns the notes and the clock and calls draw() once a frame. */
export type LiveNote={beat:number;lane:number;time:number;state:'live'|'hit'|'gone'};
type Spark={x:number;y:number;vx:number;vy:number;life:number;size:number;color:string};
type Word={text:string;lane:number;life:number;color:string};
export type Highway={
 resize:()=>void;laneAt:(clientX:number)=>number;
 hit:(lane:number,perfect:boolean)=>void;miss:(lane:number)=>void;press:(lane:number)=>void;
 drop:(lane:number|null,right:boolean)=>void;
 draw:(f:{t:number;notes:readonly LiveNote[];phrase:number;out:readonly boolean[];locked:number;calling:boolean;mult:number})=>void;
};
const depth=1.9,far=1/(1+depth);

export function createHighway(canvas:HTMLCanvasElement,track:BdTrack):Highway{
 const g=canvas.getContext('2d')!,css=getComputedStyle(canvas),v=(k:string,f:string)=>css.getPropertyValue(k).trim()||f;
 const lanes=[1,2,3,4].map(i=>v(`--bd-${i}`,'#22d3ee')),gold=v('--bd-gold','#ffd65c'),bad=v('--bd-no','#ff5c7a'),display=v('--gz-display','sans-serif');
 const approach=Math.max(1.25,Math.min(2.1,60/track.bpm*3.1));
 let w=0,h=0,wide=0,laneW=0,hitY=0;
 const beam=lanes.map(()=>0),ring=lanes.map(()=>0),sparks:Spark[]=[],words:Word[]=[];
 let flash=0,flashColor=gold,shake=0,lastT=performance.now();
 function resize(){
  const box=canvas.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);
  w=box.width;h=box.height;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);g.setTransform(dpr,0,0,dpr,0,0);
  wide=w;laneW=wide/bdLanes;hitY=h-Math.max(20,Math.min(34,h*.08));
 }
 resize();
 const zAt=(p:number)=>1/(1+depth*(1-p)),yAt=(z:number)=>(z-far)/(1-far)*hitY,xAt=(edge:number,z:number)=>w/2+(edge-bdLanes/2)*laneW*z;
 const burst=(x:number,y:number,color:string,n:number,force:number)=>{for(let i=0;i<n;i++){const a=-Math.PI*(.1+.8*Math.random()),s=force*(.35+Math.random()*.9);sparks.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:1,size:2+Math.random()*4,color});}if(sparks.length>220)sparks.splice(0,sparks.length-220);};
 const say=(text:string,lane:number,color:string)=>{for(let i=words.length-1;i>=0;i--)if(words[i].lane===lane)words.splice(i,1);words.push({text,lane,life:1,color});};
 function pill(x:number,y:number,pw:number,ph:number){g.beginPath();g.roundRect(x-pw/2,y-ph/2,pw,ph,ph/2);}
 return {
  resize,
  laneAt:clientX=>{const box=canvas.getBoundingClientRect();return Math.max(0,Math.min(bdLanes-1,Math.floor((clientX-box.left)/Math.max(1,box.width)*bdLanes)));},
  press:lane=>{beam[lane]=Math.max(beam[lane],.55);},
  hit(lane,perfect){beam[lane]=1;ring[lane]=1;burst(xAt(lane+.5,1),hitY,lanes[lane],perfect?14:7,perfect?330:220);say(perfect?'Perfect':'Good',lane,perfect?'#fff':lanes[lane]);},
  miss(lane){say('Miss',lane,bad);},
  drop(lane,right){flash=1;flashColor=right?gold:bad;shake=right?1:.5;if(right&&lane!==null)for(let i=0;i<bdLanes;i++)burst(xAt(i+.5,1),hitY,i===lane?gold:lanes[i],i===lane?40:14,520);},
  draw({t,notes,phrase,out,locked,calling,mult}){
   const now=performance.now(),dt=Math.min(.05,(now-lastT)/1000);lastT=now;
   g.clearRect(0,0,w,h);g.save();
   if(shake>0){shake=Math.max(0,shake-dt*3.2);g.translate((Math.random()-.5)*9*shake,(Math.random()-.5)*9*shake);}
   const beatLen=60/track.bpm,pulse=Math.max(0,1-((t%beatLen+beatLen)%beatLen)/beatLen*1.6);
   // Level meters down both sides of the road. They reach further with every layer the player unlocks.
   const rows=Math.max(6,Math.floor(hitY/22)),beatNo=Math.floor(t/beatLen*2);
   for(let i=0;i<rows;i++){
    const y=(i+.5)*hitY/rows,z=far+y/hitY*(1-far),gap=xAt(0,z)-8;if(gap<6)continue;
    const level=(.25+.75*Math.abs(Math.sin(i*12.9898+beatNo*4.1414)))*(.3+.7*pulse)*(.22+.195*mult),len=gap*Math.min(1,level),bh=hitY/rows*.56;
    g.globalAlpha=.3+.15*mult;g.fillStyle=lanes[i%mult];g.fillRect(gap-len,y-bh/2,len,bh);g.fillRect(w-gap,y-bh/2,len,bh);
   }
   g.globalAlpha=1;
   // The road
   const road=g.createLinearGradient(0,0,0,hitY);road.addColorStop(0,'rgba(8,9,20,0)');road.addColorStop(.25,'rgba(8,9,20,.72)');road.addColorStop(1,'rgba(8,9,20,.9)');
   g.fillStyle=road;g.beginPath();g.moveTo(xAt(0,far),0);g.lineTo(xAt(4,far),0);g.lineTo(xAt(4,1),hitY);g.lineTo(w,h);g.lineTo(0,h);g.lineTo(xAt(0,1),hitY);g.fill();
   for(let l=0;l<bdLanes;l++){
    const power=Math.max(beam[l],locked===l?.5+pulse*.3:0);
    if(power>0.01&&!out[l]){const b=g.createLinearGradient(0,hitY,0,hitY*.15);b.addColorStop(0,locked===l?gold:lanes[l]);b.addColorStop(1,'transparent');g.globalAlpha=power*.62;g.fillStyle=b;g.beginPath();g.moveTo(xAt(l,far),0);g.lineTo(xAt(l+1,far),0);g.lineTo(xAt(l+1,1),hitY);g.lineTo(xAt(l,1),hitY);g.fill();g.globalAlpha=1;}
    beam[l]=Math.max(0,beam[l]-dt*4.2);ring[l]=Math.max(0,ring[l]-dt*3.4);
   }
   g.lineWidth=1.5;
   for(let e=0;e<=bdLanes;e++){const line=g.createLinearGradient(0,0,0,hitY);line.addColorStop(0,'transparent');line.addColorStop(1,e%bdLanes?'rgba(255,255,255,.2)':'rgba(255,255,255,.6)');g.strokeStyle=line;g.beginPath();g.moveTo(xAt(e,far),0);g.lineTo(xAt(e,1),hitY);g.stroke();}
   // Beat lines roll in with the music; the first beat of a bar is brighter.
   for(let b=Math.max(phrase*bdPhrase-4,Math.ceil(t/beatLen));b*beatLen<t+approach;b++){const z=zAt(1-(b*beatLen-t)/approach),y=yAt(z);g.globalAlpha=Math.min(1,(z-far)*2.4)*(b%4===0?.5:.2);g.strokeStyle='#fff';g.lineWidth=b%4===0?2:1;g.beginPath();g.moveTo(xAt(0,z),y);g.lineTo(xAt(4,z),y);g.stroke();}
   g.globalAlpha=1;
   // The drop: a gold bar across all four lanes.
   const dropAt=beatTime(track,(phrase+1)*bdPhrase),pd=1-(dropAt-t)/approach;
   if(pd>0&&pd<1.04){
    const z=zAt(pd),y=yAt(z),bh=34*z;g.globalAlpha=Math.min(1,pd*5);
    g.fillStyle=gold;g.beginPath();g.moveTo(xAt(0,z),y-bh/2);g.lineTo(xAt(4,z),y-bh/2);g.lineTo(xAt(4,z),y+bh/2);g.lineTo(xAt(0,z),y+bh/2);g.fill();
    g.fillStyle='#15110a';g.font=`900 ${Math.round(21*z)}px ${display}`;g.textAlign='center';g.textBaseline='middle';g.fillText('THE DROP',w/2,y+1);g.globalAlpha=1;
   }
   // Receptors
   for(let l=0;l<bdLanes;l++){
    const x=xAt(l+.5,1),size=1+ring[l]*.22+(calling&&!out[l]?pulse*.07:0);g.globalAlpha=out[l]&&calling?.25:1;
    pill(x,hitY,laneW*.84*size,32*size);g.fillStyle='rgba(8,9,20,.85)';g.fill();g.lineWidth=3+ring[l]*4;g.strokeStyle=calling&&!out[l]?gold:ring[l]>.05?'#fff':lanes[l];g.stroke();g.globalAlpha=1;
   }
   // Notes, far ones first so near ones sit on top.
   for(let i=notes.length-1;i>=0;i--){
    const n=notes[i];if(n.state==='hit')continue;
    const p=1-(n.time-t)/approach;if(p<=0||p>1.16)continue;
    const z=zAt(p),y=yAt(z),x=xAt(n.lane+.5,z),nw=laneW*.82*z,nh=30*z;
    g.globalAlpha=Math.min(1,p*6)*(n.state==='gone'?.25:1);
    g.fillStyle=lanes[n.lane];if(n.state==='live'){g.save();g.globalAlpha*=.28;pill(x,y,nw*1.16,nh*1.75);g.fill();g.restore();}
    pill(x,y,nw,nh);g.fill();g.fillStyle='rgba(255,255,255,.92)';pill(x,y-nh*.08,nw*.52,nh*.28);g.fill();g.globalAlpha=1;
   }
   for(let i=sparks.length-1;i>=0;i--){const s=sparks[i];s.life-=dt*1.9;if(s.life<=0){sparks.splice(i,1);continue;}s.vy+=900*dt;s.x+=s.vx*dt;s.y+=s.vy*dt;g.globalAlpha=Math.min(1,s.life*1.6);g.fillStyle=s.color;g.fillRect(s.x-s.size/2,s.y-s.size/2,s.size,s.size);}
   g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
   for(let i=words.length-1;i>=0;i--){const q=words[i];q.life-=dt*2.1;if(q.life<=0){words.splice(i,1);continue;}g.globalAlpha=Math.min(1,q.life*2.2);g.font=`900 ${Math.round(Math.min(18,laneW*.17))}px ${display}`;const x=xAt(q.lane+.5,1),y=hitY-38-(1-q.life)*22;g.lineWidth=5;g.strokeStyle='rgba(8,9,20,.85)';g.strokeText(q.text,x,y);g.fillStyle=q.color;g.fillText(q.text,x,y);}
   g.globalAlpha=1;
   if(flash>0){g.globalAlpha=flash*.5;const f=g.createLinearGradient(0,hitY,0,0);f.addColorStop(0,flashColor);f.addColorStop(1,'transparent');g.fillStyle=f;g.fillRect(-12,-12,w+24,h+24);g.globalAlpha=1;flash=Math.max(0,flash-dt*2.2);}
   if(mult>1){g.globalAlpha=(.12+.1*mult)*pulse;g.fillStyle=lanes[mult-1];g.fillRect(0,hitY-2,w,4);g.globalAlpha=1;}
   g.restore();
  },
 };
}
