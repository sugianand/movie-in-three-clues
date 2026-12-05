export const collections=[{value:'mixed',label:'Mixed cinema',description:'135 Indian + 122 American'},{value:'indian',label:'Indian cinema',description:'135 Hindi, Tamil, Telugu, Kannada & Malayalam favorites'},{value:'hollywood',label:'American cinema',description:'122 popular Hollywood favorites'},{value:'shows',label:'TV shows',description:'107 hit series from around the world'}] as const;
export const eras=[{value:'all',label:'All years'},{value:'classic',label:'Before 2010'},{value:'modern',label:'2010 onward'}] as const;
export const difficulties=[{value:'easy',label:'Easy',seconds:30},{value:'normal',label:'Normal',seconds:15},{value:'hard',label:'Hard',seconds:10}] as const;
export const teams=[{id:'purple',name:'Team Purple'},{id:'gold',name:'Team Gold'}] as const;
export const matchLengths=[{rounds:3,label:'Quick Match'},{rounds:5,label:'Classic'},{rounds:10,label:'Marathon'}] as const;
export type GameSettings={rounds?:3|5|10;collection:'mixed'|'indian'|'hollywood'|'shows';era:'all'|'classic'|'modern';mode?:'individual'|'teams'|'elimination';difficulty?:'easy'|'normal'|'hard';speedBonus?:boolean};
export const defaultSettings:GameSettings={collection:'mixed',era:'all',mode:'individual',difficulty:'normal',speedBonus:false};
export function parseSettings(value:unknown):GameSettings{
 if(!value||typeof value!=='object')throw Error('Choose a movie collection and era.');
 const s=value as GameSettings;
 if(!collections.some(c=>c.value===s.collection)||!eras.some(e=>e.value===s.era))throw Error('Choose a valid movie collection and era.');
 if(s.mode!==undefined&&!['individual','teams','elimination'].includes(s.mode))throw Error('Choose individual, team or elimination play.');
 if(s.difficulty!==undefined&&!difficulties.some(d=>d.value===s.difficulty))throw Error('Choose a valid difficulty.');
 if(s.rounds!==undefined&&!matchLengths.some(m=>m.rounds===s.rounds))throw Error('Choose 3, 5 or 10 rounds.');
 if(s.speedBonus!==undefined&&typeof s.speedBonus!=='boolean')throw Error('Choose a valid Speed Bonus option.');
 return {...(s.rounds===undefined?{}:{rounds:s.rounds}),collection:s.collection,era:s.era,mode:s.mode??'individual',difficulty:s.difficulty??'normal',speedBonus:s.speedBonus??false};
}
export function settingsLabel(s:GameSettings){return `${collections.find(c=>c.value===s.collection)?.label??'Mixed cinema'} · ${eras.find(e=>e.value===s.era)?.label??'All years'} · ${s.mode==='teams'?'Teams':s.mode==='elimination'?'Elimination':'Solo'} · ${difficulties.find(d=>d.value===(s.difficulty??'normal'))?.label} · ${s.mode==='elimination'?'last one standing':`${s.rounds??5} rounds`}${s.speedBonus?' · Speed Bonus':''}`;}
export function clueSeconds(s?:GameSettings){return difficulties.find(d=>d.value===s?.difficulty)?.seconds??15;}

export const eliminationRoundCap=10,eliminationMinPlayers=3,eliminationMaxPlayers=8;
export function roundCount(s?:GameSettings){return s?.mode==='elimination'?eliminationRoundCap:s?.rounds??5;}
