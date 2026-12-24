import type {PodiumStep} from '@/lib/podium';

const place=['1st','2nd','3rd'];
/** Top three of a finished match. Read in rank order; drawn with first place in the middle. */
export function FinalPodium({steps}:{steps:PodiumStep[]}){
 if(!steps.length)return null;
 return <ol className="final-podium" aria-label="Final podium">{steps.map(step=><li key={step.rank} data-rank={step.rank}>
  <ul>{step.entries.map(entry=><li key={entry.id} className={entry.you?'is-you':''}><span>{entry.name}{entry.you&&<small>YOU</small>}</span><b>{entry.score}<span className="sr-only"> points</span></b></li>)}</ul>
  <strong>{place[step.rank-1]}</strong>
 </li>)}</ol>;
}
