export function playedLastMatch(status:string,playerId:string,resultPlayers:ReadonlyArray<{id:string}>){
 return status==='finished'&&resultPlayers.some(player=>player.id===playerId);
}
