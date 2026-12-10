'use client';
import {useEffect,useRef,useState} from 'react';
import {Volume2,VolumeX} from 'lucide-react';
import {cinemaCueFor,cinemaSoundKey,parseCinemaSound,type CinemaSoundSnapshot} from '@/lib/cinema-sound';
import {playJuice,primeJuiceAudio} from '@/lib/juice-sound';

/** Header Sound toggle. Plays a short chime when switched on, and multiplayer cues (round, clue, correct, reveal, finish). */
export function CinemaSound({snapshot}:Readonly<{snapshot?:CinemaSoundSnapshot|null}>){
 const [enabled,setEnabled]=useState(false),[notice,setNotice]=useState('');
 const previous=useRef<CinemaSoundSnapshot|null>(null);
 useEffect(()=>{try{setEnabled(parseCinemaSound(localStorage.getItem(cinemaSoundKey)));}catch{}primeJuiceAudio();},[]);
 useEffect(()=>{const cue=cinemaCueFor(previous.current,snapshot??null);previous.current=snapshot??null;if(enabled&&cue)playJuice(cue);},[enabled,snapshot]);
 function toggle(){const next=!enabled;setEnabled(next);setNotice(next?'Sound on.':'Sound off.');try{localStorage.setItem(cinemaSoundKey,next?'on':'off');}catch{}if(next)playJuice('on',true);}
 return <div className="cinema-sound"><button type="button" aria-pressed={enabled} aria-label={`Game sound ${enabled?'on':'off'}`} title="Game sound" onClick={toggle}>{enabled?<Volume2 size={17}/>:<VolumeX size={17}/>}<span>{enabled?'Sound on':'Sound off'}</span></button><span className="sr-only" role="status">{notice}</span></div>;
}
