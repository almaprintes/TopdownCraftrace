// The new race payload wins over the previous garage selection. Only use
// explicitly selected circuit modes; leave Studio/legacy defaults alone.
export function raceLoadingSelection(scene){
  const entry=scene?._raceEntryData;
  const mode=entry?.practiceSession===true?'practice':
    entry?.gameMode==='offline-ai'&&entry.offlineFourRace?'offline-ai':
    entry?.gameMode==='online'&&entry.liveV2RoomId?'online':null;
  const key=entry?.trackKey;
  return mode&&typeof key==='string'&&/^[a-z0-9][a-z0-9_-]{0,95}$/i.test(key)?{mode,key}:null;
}
