/* Timing rules for the music scheduler. Pure maths, no Web Audio, so it is unit tested. */

/** Seconds in one sixteenth note and one 4/4 bar. */
export const stepSeconds=(bpm:number)=>15/bpm;
export const barSeconds=(bpm:number)=>240/bpm;

/** Audio-clock time of a hit `at` sixteenths into a bar that starts at `barStart`. Odd sixteenths lean late by `swing`. */
export function hitTime(barStart:number,at:number,bpm:number,swing=0){
 const step=stepSeconds(bpm);
 return barStart+at*step+(Math.floor(at)%2===1?swing*step:0);
}

/** The song bar to play for the n-th bar since the track started: the intro once, then loop from `loopFrom`. */
export function loopBar(n:number,total:number,loopFrom:number){
 if(n<total)return n;
 const from=Math.max(0,Math.min(loopFrom,total-1));
 return from+((n-total)%(total-from));
}

/** How far ahead to schedule. Hidden tabs only get a timer about once a second, so they look further ahead. */
export const lookahead=(hidden:boolean)=>hidden?1.6:.3;
/** Scheduler tick in ms. */
export const tickMs=40;

/** The slider runs 0 to 1; ears hear loudness on a curve, so the gain follows one. */
export function volumeGain(v:number){
 const x=Math.max(0,Math.min(1,Number.isFinite(v)?v:0));
 return Math.pow(x,1.6);
}

/** Of the hits waiting in time order, how many are due before `horizon`. */
export function dueCount(times:readonly number[],horizon:number){
 let i=0;while(i<times.length&&times[i]<horizon)i++;return i;
}

/** MIDI to Hz. */
export const midiHz=(n:number)=>440*Math.pow(2,(n-69)/12);
