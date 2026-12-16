// The ten role mascots, as plain shapes on a 200 by 200 board. The screen draws them as SVG and the poster as canvas paths,
// so both always match. `fill` names a slot: main, pop, ink or white.
import type {RoleId} from './end-credits.ts';

export type Slot='main'|'pop'|'ink'|'white'|'none';
export type Shape={d:string;fill:Slot;stroke?:Slot;width?:number};
const o=(x:number,y:number,r:number,ry=r)=>`M${x-r} ${y}a${r} ${ry} 0 1 0 ${r*2} 0a${r} ${ry} 0 1 0 ${-r*2} 0Z`;
const box=(x:number,y:number,w:number,h:number,r:number)=>`M${x+r} ${y}h${w-2*r}a${r} ${r} 0 0 1 ${r} ${r}v${h-2*r}a${r} ${r} 0 0 1 ${-r} ${r}h${2*r-w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2*r-h}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
const star=(x:number,y:number,big:number,small:number,n=5)=>Array.from({length:n*2},(_,i)=>{const a=-Math.PI/2+i*Math.PI/n,r=i%2?small:big;return `${i?'L':'M'}${(x+Math.cos(a)*r).toFixed(1)} ${(y+Math.sin(a)*r).toFixed(1)}`;}).join('')+'Z';
/** Two eyes and a mouth. `mood` bends the mouth: up is a smile, down is not. */
const face=(x:number,y:number,k=1,mood=1,gap=20):Shape[]=>[
 {d:o(x-gap*k,y,8*k,11*k)+o(x+gap*k,y,8*k,11*k),fill:'ink'},
 {d:o(x-(gap-3)*k,y-4*k,2.8*k)+o(x+(gap+3)*k,y-4*k,2.8*k),fill:'white'},
 {d:`M${x-13*k} ${y+20*k}q${13*k} ${14*k*mood} ${26*k} 0`,fill:'none',stroke:'ink',width:6*k},
];
const line=8;

export const mascots:Record<RoleId,readonly Shape[]>={
 breakout:[{d:star(100,104,86,46),fill:'pop',stroke:'ink',width:line},{d:'M52 92q48-26 96 0l-6 26q-20 10-38-6h-8q-18 16-38 6Z',fill:'ink'},{d:'M64 98l14-4M122 94l12 2',fill:'none',stroke:'white',width:5},{d:'M84 130q16 16 32 0',fill:'none',stroke:'ink',width:7}],
 sniper:[{d:o(96,106,84),fill:'pop',stroke:'ink',width:line},{d:o(96,106,60),fill:'main',stroke:'ink',width:line},{d:o(96,106,37),fill:'white',stroke:'ink',width:line},...face(96,100,.72),{d:'M128 74L184 18M184 18h-24M184 18v24',fill:'none',stroke:'ink',width:11}],
 night:[{d:'M126 14A88 88 0 1 0 188 142A74 74 0 0 1 126 14Z',fill:'pop',stroke:'ink',width:line},{d:'M50 102q9 9 18 0M86 102q9 9 18 0',fill:'none',stroke:'ink',width:7},{d:o(80,130,7,9),fill:'ink'},{d:star(158,62,15,6,4)+star(184,96,9,4,4)+star(150,104,7,3,4),fill:'white'}],
 ensemble:[{d:o(56,78,44),fill:'pop',stroke:'ink',width:line},{d:o(146,74,44),fill:'white',stroke:'ink',width:line},{d:o(102,130,58),fill:'main',stroke:'ink',width:line},{d:o(44,66,5,7)+o(68,66,5,7),fill:'white'},{d:o(134,62,5,7)+o(158,62,5,7),fill:'ink'},...face(102,122,1)],
 regular:[{d:box(22,34,156,150,24),fill:'white',stroke:'ink',width:line},{d:'M46 34h108a24 24 0 0 1 24 24v18H22V58a24 24 0 0 1 24-24Z',fill:'pop',stroke:'ink',width:line},{d:'M64 18v32M136 18v32',fill:'none',stroke:'ink',width:13},...face(100,118,1.1)],
 stunt:[{d:'M16 118a84 84 0 0 1 168 0v34a22 22 0 0 1-22 22H38a22 22 0 0 1-22-22Z',fill:'pop',stroke:'ink',width:line},{d:'M86 35q14-2 28 0v46H86Z',fill:'white'},{d:box(34,84,132,56,26),fill:'ink'},{d:o(76,112,10,14)+o(124,112,10,14),fill:'white'},{d:o(79,112,5,7)+o(127,112,5,7),fill:'ink'},{d:'M78 157h44',fill:'none',stroke:'ink',width:7}],
 detective:[{d:'M132 134l48 48',fill:'none',stroke:'ink',width:30},{d:'M136 138l42 42',fill:'none',stroke:'pop',width:15},{d:o(86,86,70),fill:'white',stroke:'ink',width:20},{d:o(86,86,70),fill:'none',stroke:'pop',width:7},...face(86,82,1.15,-.7),{d:'M50 62l20 5M122 60l-20 8',fill:'none',stroke:'ink',width:7}],
 roller:[{d:o(112,108,78),fill:'ink'},{d:o(94,100,78),fill:'pop',stroke:'ink',width:line},{d:o(94,100,58),fill:'none',stroke:'ink',width:5},...face(94,92,1.15),{d:star(168,34,20,7,4),fill:'white'}],
 everyone:[{d:'M78 42q48 14 100-8q16 70-14 112q-24 28-54 10q-34-28-32-114Z',fill:'white',stroke:'ink',width:line},{d:o(122,84,8,11)+o(156,78,8,11),fill:'ink'},{d:'M128 128q14-18 28-6',fill:'none',stroke:'ink',width:7},{d:'M14 64q46 18 98 2q8 70-18 106q-20 22-44 6Q16 148 14 64Z',fill:'pop',stroke:'ink',width:line},{d:o(44,104,8,11)+o(80,104,8,11),fill:'white'},{d:'M42 132q20 24 42 0Z',fill:'white',stroke:'white',width:5}],
 survivor:[{d:'M100 180C34 134 14 100 20 68C26 32 76 22 100 60C124 22 174 32 180 68C186 100 166 134 100 180Z',fill:'pop',stroke:'ink',width:line},...face(100,92,1.15),{d:'M138 36l34 34M142 64l26-24',fill:'none',stroke:'white',width:15},{d:'M40 78l-10 12l12 8l-8 12',fill:'none',stroke:'ink',width:6}],
};
