import { GRANADILLA_ATOGO_TRACK_ID } from '../tracks/rallyDrivingProfile.js';
import { buildRallyPacenotes, upcomingRallyPacenote } from '../tracks/rallyPacenotes.js';
import { pxToMeters } from '../cars/speedUnits.js';
import { IS_PROD_BUILD } from '../buildTarget.js';

const ICON = {
  bend: 'M8 32V22Q8 16 15 13L29 6 M19 4L29 6L26 16',
  tight: 'M8 32V20Q8 12 16 12H31 M23 4L31 12L23 20',
  hairpin: 'M7 32V15C7 3 28 3 28 15V29 M21 22L28 29L35 22',
};
const LABEL = {
  es: { bend:'Curva', tight:'Cerrada', hairpin:'Horquilla', left:'izquierda', right:'derecha' },
  en: { bend:'Bend', tight:'Tight', hairpin:'Hairpin', left:'left', right:'right' },
};

export function mountRallyPacenoteHud(scene,host){
  if (IS_PROD_BUILD || scene.trackKey!==GRANADILLA_ATOGO_TRACK_ID ||
      scene._tdrGameMode!=='timeattack' || scene._testMode ||
      scene._tdrEmbeddedReplay || scene.statsEmbeddedReplay) return null;
  const metrics=scene._ttCl;
  const notes=buildRallyPacenotes(scene.track?.meta?.centerline,metrics);
  if (!notes.length) return null;
  const el=document.createElement('div');
  el.className='tdr-rally-note';
  el.hidden=true;
  el.innerHTML=`<svg viewBox="0 0 38 38" aria-hidden="true"><path fill="none" stroke="currentColor"
    stroke-width="4" stroke-linecap="round" stroke-linejoin="round"></path></svg>
    <div><b data-note-type></b><small data-note-direction></small></div><strong data-note-distance></strong>`;
  host.appendChild(el);
  return {el,notes,length:pxToMeters(metrics.stageTo-metrics.stageFrom),active:null,
    path:el.querySelector('path'),type:el.querySelector('[data-note-type]'),
    direction:el.querySelector('[data-note-direction]'),distance:el.querySelector('[data-note-distance]')};
}

export function updateRallyPacenoteHud(state,scene,kmh,language){
  if(!state)return;
  const {el,notes,length}=state;
  const progress=scene.ttHud?.progress01;
  const upcoming=scene._raceStarted&&scene.timing?.started&&!scene._openStageFinished&&
    !scene._sessionReportOpen&&!scene._devModalOpen&&Number.isFinite(progress)
    ?upcomingRallyPacenote(notes,length*progress,kmh,state.active):null;
  if (!upcoming) {
    if(!el.hidden)el.hidden=true;
    state.active=null;
    return;
  }
  const {note,meters}=upcoming;
  if (state.active!==note||language!==state.language){
    const labels=LABEL[language]??LABEL.es;
    el.dataset.direction=note.direction;
    el.dataset.severity=note.severity;
    state.path.setAttribute('d',ICON[note.severity]);
    state.type.textContent=labels[note.severity];
    state.direction.textContent=labels[note.direction];
    state.active=note;
    state.language=language;
  }
  const range=meters<=5?(language==='en'?'NOW':'YA'):`${meters} m`;
  if(state.distance.textContent!==range)state.distance.textContent=range;
  if(el.hidden)el.hidden=false;
}
