// One catalogue for the Race Control records browser. Track eligibility comes
// from the existing selector and published leaderboard allowlist, not old PBs.
export function raceControlRecordCatalog({registry,publishedIds,devCircuit,stageEdition,circuitRecords,stageRecords}){
  const circuitById=new Map(circuitRecords.map(row=>[row.trackId,row]));
  const stagesById=new Map();
  for(const record of stageRecords){
    if(!stagesById.has(record.trackId))stagesById.set(record.trackId,[]);
    stagesById.get(record.trackId).push(record);
  }
  const published=new Set(publishedIds);
  const circuits=[],stages=[];
  for(const [id,track] of Object.entries(registry)){
    if(track?.meta?.hiddenFromTrackSelect)continue;
    if(stageEdition(id)&&track.closed===false){
      const rows=stagesById.get(id)||[];
      const current=rows.find(row=>row.recordState==='current')||null;
      stages.push({id,track,kind:'stage',record:current,history:rows.filter(row=>row.recordState==='historical'),online:false});
    }else if(track.closed===true&&(published.has(id)||devCircuit(id))){
      circuits.push({id,track,kind:'circuit',record:circuitById.get(id)||null,online:published.has(id)});
    }
  }
  const byName=(a,b)=>String(a.track.name||a.id).localeCompare(String(b.track.name||b.id),'es');
  circuits.sort((a,b)=>Number(b.online)-Number(a.online)||
    (a.online?publishedIds.indexOf(a.id)-publishedIds.indexOf(b.id):byName(a,b)));
  stages.sort(byName);
  return {circuits,stages};
}
export function selectRaceControlRecord(catalog,kind,preferred){
  const rows=kind==='stage'?catalog.stages:catalog.circuits;
  return rows.find(row=>row.id===preferred)||rows.find(row=>row.record)||rows[0]||null;
}
