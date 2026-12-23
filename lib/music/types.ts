/* Shared shapes for the background music. Pure types only, so tests and the audio engine can both import them. */
export const trackIds=['lofi-lobby','vibe-shift','red-light','upside-down','mass-entry','golden-age'] as const;
export type TrackId=typeof trackIds[number];

/** Every sound a track can ask for. Each one is synthesized in lib/music/instruments.ts; there are no audio files. */
export type Voice=
 |'kick'|'sub'|'snare'|'march'|'clap'|'hat'|'openHat'|'shaker'|'rim'|'tom'|'tappu'|'parai'|'timpani'|'crash'|'swell'|'riser'|'crackle'
 |'bass'|'pizz'|'pad'|'strings'|'brass'|'stab'|'arp'|'lead'|'pluck'|'recorder'|'whistle'|'musicBox'|'toyPiano'|'glock'|'keys'|'harp'|'hey'|'choir';

/** One note or drum hit inside a bar. */
export type Hit={
 /** Position in sixteenth notes from the start of the bar (0 to 16, fractions allowed for rolls and triplets). */
 at:number;
 v:Voice;
 /** MIDI note for pitched voices. Drums leave it out. */
 n?:number;
 /** Velocity, 0 to 1. */
 vel:number;
 /** Length in sixteenth notes. */
 len:number;
 /** Voice-specific extra: a drum's pitch in Hz, a filter cutoff, or a slide target in MIDI for `sub`. */
 x?:number;
 /** Detune in cents (the eerie music box). */
 det?:number;
};
export type Section={name:string;bars:number};
/** Mixer strip for one voice inside a track. */
export type Channel={gain:number;pan?:number;rev?:number;dly?:number;pump?:boolean};

export type TrackDef={
 id:TrackId;
 bpm:number;
 /** 0 is straight; .5 would be a full triplet shuffle. Applied to every odd sixteenth. */
 swing:number;
 /** Key centre as a pitch class (0 = C) and the pitch classes, relative to it, that the notes may use. */
 root:number;scale:readonly number[];keyName:string;
 sections:readonly Section[];
 /** After the first pass the loop restarts here, so the intro plays once. */
 loopFrom:number;
 /** Echo time in beats, and how much each echo feeds back. */
 delayBeats:number;feedback:number;
 /** Reverb return level and an output trim used to level the tracks against each other. */
 reverb:number;trim:number;
 /** Sidechain depth on kick hits (0 to 1) for channels marked `pump`. */
 pump:number;
 /** Optional lowpass on the whole track (lo-fi) and a slow pitch wobble in cents (tape wow). */
 tone?:number;wobble?:number;
 /** Timing looseness in milliseconds. */
 human:number;
 mix:Partial<Record<Voice,Channel>>;
 bar:(bar:number,rand:()=>number)=>Hit[];
};
