/** A match report is a projection of the official finishing sheet, never a simulation. */
export function raceChronicle(rows,{grid=[],timeKey='elapsedMs',honorRanks=false}={}){
 if(!Array.isArray(rows)||rows.length<2||new Set(rows.map(r=>r?.id)).size!==rows.length||
  rows.some((r,i)=>typeof r?.id!=='string'||!Number.isSafeInteger(r[timeKey])||r[timeKey]<1000||
    (i>0&&r[timeKey]<rows[i-1][timeKey])))return null;
 const start=new Map(grid.map((r,i)=>[r.id,i+1]));
 const standings=rows.map((r,i)=>({id:r.id,rank:honorRanks&&Number.isInteger(r.place)?r.place:i+1,
  ms:r[timeKey],gap:r[timeKey]-rows[0][timeKey],grid:start.get(r.id)??null}));
 const player=standings.find(r=>r.id==='human')??null;
 const winner=standings[0],runnerUp=standings[1];
 return {
  winner,runnerUp,leaders:standings.filter(r=>r.rank===winner.rank),
  podium:standings.filter(r=>r.rank<=3),standings,player,
  playerChange:player?.grid!=null?player.grid-player.rank:null,
  pole:grid[0]?{id:grid[0].id,lapMs:grid[0].lapMs,finish:standings.find(r=>r.id===grid[0].id)?.rank??null}:null
 };
}
