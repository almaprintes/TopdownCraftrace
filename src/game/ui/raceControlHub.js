// RACE CONTROL 2.0 — DEV visual hub. No online requests, no synthetic player stats.
import './raceControlHub.css';
import './app-header.css';

const asset = path => `${import.meta.env.BASE_URL || '/'}assets/${path}`;
const labels = {
  es:{
    subtitle:'CENTRO DE COMPETICIÓN ONLINE',
    multiplayer:'MULTIJUGADOR', multiplayerSub:'CARRERAS EN DIRECTO · SALAS PRIVADAS',
    beta:'BETA · EN PRUEBAS', tryLive:'ENTRAR EN DIRECTO',
    livePaused:'EN PAUSA', liveNext:'DUELO ONLINE EN JINÁMAR · EN PREPARACIÓN', livePausedAbout:'LAS CLASIFICACIONES Y LOS FANTASMAS SIGUEN DISPONIBLES.',
    rankings:'CLASIFICACIONES', rankingsSub:'MUNDIAL · CONTINENTE · NACIONAL · REGIONAL',
    ghosts:'RIVALES Y FANTASMAS', ghostsSub:'DESAFÍA A PILOTOS DE TU NIVEL',
    versus:'VS GHOST', challenge:'DESAFÍOS',
    events:'EVENTOS', eventsSub:'CAMPEONATOS DE IA · CRÓNICAS',
    pilots:'PILOTOS',pilotsSub:'16 PILOTOS IA · ELO Y PERFIL',
    circuits:'CIRCUITOS',circuitsSub:'PISTAS · HISTORIA · RÉCORDS',
    seasons:'TEMPORADAS',seasonsSub:'PROGRESO Y RECOMPENSAS',
    soon:'PRÓXIMAMENTE', inDev:'EN DESARROLLO',
    build:'VISTA PREVIA · DEV', exit:'VOLVER AL LOBBY',
    about:'MULTIJUGADOR EN PRUEBAS · SALAS PRIVADAS CON CÓDIGO.',
    back:'ATRÁS'
  },
  en:{
    subtitle:'ONLINE COMPETITION CENTER',
    multiplayer:'MULTIPLAYER', multiplayerSub:'LIVE RACING · PRIVATE ROOMS',
    beta:'BETA TEST', tryLive:'PLAY LIVE',
    livePaused:'PAUSED', liveNext:'JINÁMAR ONLINE DUEL · IN DEVELOPMENT', livePausedAbout:'LEADERBOARDS AND GHOSTS ARE STILL AVAILABLE.',
    rankings:'LEADERBOARDS', rankingsSub:'WORLD · CONTINENT · COUNTRY · REGION',
    ghosts:'RIVALS AND GHOSTS', ghostsSub:'CHALLENGE DRIVERS AT YOUR LEVEL',
    versus:'VS GHOST', challenge:'CHALLENGES',
    events:'EVENTS', eventsSub:'AI CHAMPIONSHIPS · REPORTS',
    pilots:'DRIVERS',pilotsSub:'16 AI DRIVERS · ELO AND PROFILES',
    circuits:'TRACKS',circuitsSub:'TRACKS · HISTORY · RECORDS',
    seasons:'SEASONS',seasonsSub:'PROGRESS AND REWARDS',
    soon:'COMING SOON', inDev:'IN DEVELOPMENT',
    build:'PREVIEW · DEV', exit:'BACK TO LOBBY',
    about:'MULTIPLAYER IN BETA · PRIVATE CODE-BASED RACES.',
    back:'BACK'
  }
};

const panel = ({type,photo,title,sub,body='',disabled=false,action='',descriptionId=''}) => `
  <article class="rc2-panel rc2-${type}" style="--rc2-photo:url('${asset(photo)}')">
    <span class="rc2-corner rc2-corner-tl" aria-hidden="true"></span>
    <span class="rc2-corner rc2-corner-br" aria-hidden="true"></span>
    <div class="rc2-panel-content">
      <div class="rc2-heading"><span class="rc2-symbol rc2-symbol-${type}" aria-hidden="true"></span><div class="rc2-heading-text">
        <h2>${title}</h2><p>${sub}</p></div>
      </div>
      ${body}
    </div>
    ${action ? `<button type="button" class="rc2-panel-hit" data-rc2-action="${action}" ${disabled?'aria-disabled="true"':''} aria-label="${title}" ${descriptionId?`aria-describedby="${descriptionId}"`:''}><span class="rc2-visually-hidden">${title}</span></button>` : ''}
    ${!disabled && action ? '<span class="rc2-chevron" aria-hidden="true">»</span>':''}
  </article>`;

/**
 * Mounts a standalone illustrated lobby inside the existing Statistics scene root.
 * Only callbacks change the view: no background polling, no realtime subscription.
 */
export function mountRaceControlHub(root,{onAction,onExit,language='es',legacyLiveEnabled=true}={}) {
  if(!root) return ()=>{};
  const l=labels[language==='en'?'en':'es'];
  // Actual TDR gameplay captures and track artwork (cropped for these cards).
  const art={
    multiplayer:'ui/race-control/live-grid.webp',
    rankings:'ui/race-control/rankings.webp',
    ghosts:'ui/race-control/on-track.webp',
    events:'ui/race-control/race-pack.webp',
    pilots:'ui/race-control/pilots.webp',
    circuits:'ui/race-control/circuits.webp',
    seasons:'ui/race-control/seasons.webp'
  };
  root.innerHTML=`<div class="tdr-rc2" role="region" aria-label="RACE CONTROL 2.0">
    <header class="rc2-head">
      <div class="rc2-head-entry"><button type="button" class="rc2-back tdr-app-back" data-rc2-action="exit" aria-label="${l.exit}">${language==='en'?'Back':'Volver'}</button>
      <div class="rc2-brand"><img src="${asset('logo.webp')}" alt="TOP DOWN RACE"><span>CRAFTRACE</span></div></div>
      <div class="rc2-headline"><h1>RACE CONTROL</h1><div class="rc2-stripes" aria-hidden="true"></div><p>${l.subtitle}</p></div>
      <div class="rc2-headside"><span class="rc2-test-label">${l.build}</span></div>
    </header>
    <main class="rc2-board">
      <div class="rc2-col rc2-col-left">
        ${panel({type:'multiplayer',photo:art.multiplayer,title:l.multiplayer,sub:legacyLiveEnabled?l.multiplayerSub:l.liveNext,
          action:'multiplayer',disabled:!legacyLiveEnabled,descriptionId:'rc2-live-beta',
          body:`<div class="rc2-live-callout"><strong class="rc2-beta" id="rc2-live-beta">${legacyLiveEnabled?l.beta:l.livePaused}</strong>${legacyLiveEnabled?`<span class="rc2-live-cta">${l.tryLive}</span>`:''}</div>`})}
        ${panel({type:'rankings',photo:art.rankings,title:l.rankings,sub:l.rankingsSub,action:'rankings'})}
      </div>
      <div class="rc2-col rc2-col-mid">
        ${panel({type:'ghosts',photo:art.ghosts,title:l.ghosts,sub:l.ghostsSub,
          body:`<div class="rc2-rival-actions"><button type="button" data-rc2-action="ghosts" class="rc2-rival-cyan">${l.versus}<strong>»</strong></button>
            <button type="button" data-rc2-action="ghosts" class="rc2-rival-gold">${l.challenge}<strong>»</strong></button></div>`})}
        ${panel({type:'events',photo:art.events,title:l.events,sub:l.eventsSub,action:'events',
          body:`<span class="rc2-status rc2-status--archive">${language==='en'?'16 AI · WEEKEND':'16 IA · FIN DE SEMANA'}</span>`})}
      </div>
      <div class="rc2-col rc2-col-right">
        ${panel({type:'pilots',photo:art.pilots,title:l.pilots,sub:l.pilotsSub,action:'pilots'})}
        ${panel({type:'circuits',photo:art.circuits,title:l.circuits,sub:l.circuitsSub,action:'circuits',
          body:`<span class="rc2-track-summary">${language==='en'?'TRACK ARCHIVE':'ARCHIVO DE CIRCUITOS'}</span>`})}
        ${panel({type:'seasons',photo:art.seasons,title:l.seasons,sub:l.seasonsSub,action:'seasons'})}
      </div>
    </main>
    <footer class="rc2-footer"><span class="rc2-footer-id">◈ TOP DOWN RACE · CRAFTRACE</span><span class="rc2-footer-note">${legacyLiveEnabled?l.about:l.livePausedAbout}</span></footer>
  </div>`;
  const handleClick=event=>{
    const button=event.target.closest?.('[data-rc2-action]');
    if(!button||!root.contains(button))return;
    const action=button.dataset.rc2Action;
    if(action==='exit'){onExit?.();return;}
    if(button.getAttribute('aria-disabled')==='true')return;
    onAction?.(action);
  };
  const handleKey=event=>{
    if(event.key==='Escape'){event.preventDefault();onExit?.();}
  };
  root.addEventListener('click',handleClick);
  root.addEventListener('keydown',handleKey);
  return ()=>{root.removeEventListener('click',handleClick);root.removeEventListener('keydown',handleKey);};
}
