// DEV Race Control: three distinct destinations. Human online racing lives in Online.
import './raceControlHub.css';
import './app-header.css';
const asset=path=>`${import.meta.env?.BASE_URL||'/'}assets/${path}`;
export function mountRaceControlHub(root,{onAction,onExit,language='es'}={}){
  if(!root)return()=>{};
  const en=language==='en',tr=(es,eng)=>en?eng:es;
  const cards=[
    ['rankings','rankings.webp',tr('Récords y clasificaciones','Records and standings'),tr('Circuitos y tramos · tiempos personales, ranking y fantasmas','Circuits and stages · personal times, standings and ghosts')],
    ['pilots','pilots.webp',tr('Pilotos IA','AI drivers'),tr('Parrilla, Elo y trayectoria de los rivales','Grid, Elo and rival careers')],
    ['events','race-pack.webp',tr('Eventos IA','AI events'),tr('Eliminatorias y competición de fin de semana','Knockout and weekend competitions')]
  ];
  root.innerHTML=`<div class="tdr-rc2 tdr-racing-menu" role="region" aria-label="RACE CONTROL">
    <header class="rc2-head tdr-app-header"><button type="button" class="rc2-back tdr-app-back" data-rc2-action="exit">${tr('Volver','Back')}</button>
      <h1 class="tdr-app-title">RACE CONTROL</h1></header>
    <main class="rc2-board rc2-board--unified">${cards.map(([id,photo,title,desc],i)=>`<button type="button" class="rc2-entry" data-rc2-action="${id}" style="--rc2-photo:url('${asset('ui/race-control/'+photo)}')">
      <span class="rc2-entry-index">0${i+1}</span><span class="rc2-entry-copy"><strong>${title}</strong><small>${desc}</small></span><i aria-hidden="true">›</i>
    </button>`).join('')}</main>
    <footer class="rc2-footer">${tr('Para correr con amigos, elige Online en el menú de modos.','To race with friends, choose Online in the mode menu.')}</footer>
  </div>`;
  const handleClick=e=>{const action=e.target.closest?.('[data-rc2-action]')?.dataset.rc2Action;if(action==='exit')onExit?.();else if(cards.some(c=>c[0]===action))onAction?.(action);};
  const handleKey=e=>{if(e.key==='Escape'){e.preventDefault();onExit?.();}};
  root.addEventListener('click',handleClick);root.addEventListener('keydown',handleKey);
  return()=>{root.removeEventListener('click',handleClick);root.removeEventListener('keydown',handleKey);};
}
