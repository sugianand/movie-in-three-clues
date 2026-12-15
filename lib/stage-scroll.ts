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
