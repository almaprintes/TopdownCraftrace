import {ISORA_RALLY_TRACK_ID} from './rallyDrivingProfile.js';

export function makeIsoraStudioRaceTrack(base,edited){
  if(base?.id!==ISORA_RALLY_TRACK_ID||edited?.meta?.trackId!==ISORA_RALLY_TRACK_ID||
    edited.worldW!==base.worldW||edited.worldH!==base.worldH||edited.closed!==false)
    throw Error('Aripe–Chío debe conservar el mapa y la pista abierta.');
  const point=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y)&&
    p.x>=0&&p.x<=base.worldW&&p.y>=0&&p.y<=base.worldH;
  const gate=g=>point(g?.a)&&point(g?.b)&&Number.isFinite(g.normal?.x)&&
    Number.isFinite(g.normal?.y)&&Math.hypot(g.normal.x,g.normal.y)>.5;
  if(!gate(edited.startLine)||!gate(edited.finishLine)||edited.checkpoints?.length!==2||!edited.checkpoints.every(gate))
    throw Error('Conserva la salida, la meta y los dos controles antes de correr.');
  if(!point(edited.start)||!Number.isFinite(edited.start.r)||
    !Number.isFinite(edited.trackWidth)||edited.trackWidth<30||edited.trackWidth>260||
    !Array.isArray(edited.centerline)||edited.centerline.length<20||edited.centerline.length>30000||
    !edited.centerline.every(point))
    throw Error('El trazado editado no es válido.');
  // Carry only the geometry from the editor. The orthophoto, world transform,
  // car scale, stage physics and race identity always come from main.
  return {...base,start:{...edited.start},trackWidth:edited.trackWidth,
    centerline:edited.centerline.map(p=>({x:p.x,y:p.y,
      width:Number.isFinite(p.width)&&p.width>=30&&p.width<=260?p.width:edited.trackWidth})),
    startLine:edited.startLine,finishLine:edited.finishLine,checkpoints:edited.checkpoints,
    grid:null,trackShape:null,checkpointMode:'authored'};
}
