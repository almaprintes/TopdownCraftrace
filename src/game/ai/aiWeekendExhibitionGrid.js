// Independent of Elo: four bracket members receive a fair reproducible grid
// draw. Resume/retry uses the same grid, while later heats have their own draw.
// This only assigns starting seats, never chooses a finish order or race time.
export function exhibitionGridPilots(eventId,raceId,pilots){
 if(!Array.isArray(pilots)||pilots.length!==4||new Set(pilots).size!==4)return [];
 let seed=2166136261;
 for(const c of String(eventId)+'|'+String(raceId))seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
 const result=pilots.slice();
 for(let i=result.length-1;i>0;i--){
  seed=(seed+0x6d2b79f5)>>>0;
  let t=Math.imul(seed^(seed>>>15),seed|1);
  t^=t+Math.imul(t^(t>>>7),t|61);
  const j=Math.floor((((t^(t>>>14))>>>0)/4294967296)*(i+1));
  [result[i],result[j]]=[result[j],result[i]];
 }
 return result;
}
