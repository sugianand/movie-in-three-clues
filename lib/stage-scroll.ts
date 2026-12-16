type StageGame={status:string;roundStarted:number};
type StageBox={top:number;bottom:number};

/** Names the moments that put something new on the stage. The lobby has none, and clue changes must never move a page someone is typing on. */
export function stageMoment(game:StageGame|null|undefined){
 return game&&['playing','reveal','finished'].includes(game.status)?`${game.status}:${game.roundStarted}`:'';
}

/**
 * How far to scroll so the stage starts just under the sticky header, or 0 when its key content is already in view.
 * `stage` runs from the top of the stage to the last thing a player needs to see, in viewport coordinates.
 */
export function stageScrollDelta(stage:StageBox,headerBottom:number,viewportHeight:number,gap=10){
 if(stage.top>=headerBottom&&stage.bottom<=viewportHeight)return 0;
 const delta=Math.round(stage.top-headerBottom-gap);
 return Math.abs(delta)<8?0:delta;
}

/** Where the page should sit for a new stage: at the very top when the stage fits there, else just far enough down to show it. `top` and `bottom` are measured from the top of the page. */
export const stagePageTop=(stage:StageBox,headerBottom:number,viewportHeight:number)=>Math.max(0,cardFrameDelta(stage,headerBottom,viewportHeight,'bottom',8));

/**
 * The smallest scroll that puts a card between the sticky header and the bottom of the screen, or 0 when it already fits there.
 * A card taller than that space shows its `keep` end: the top while there is something to read, the bottom when that is where the next button is.
 */
export function cardFrameDelta(card:StageBox,headerBottom:number,viewportHeight:number,keep:'top'|'bottom'='top',gap=14){
 const up=card.top-headerBottom,down=card.bottom+gap-viewportHeight,fits=down<=up;
 const delta=Math.round(up>=0&&down<=0?0:fits?(up<0?up:down):keep==='top'?up:down);
 return Math.abs(delta)<=4?0:delta;
}
