import {cleanName} from '../localDuel/duelState.js';

// Read the already validated active race turn, never the player profile or
// the attempt queued in storage for the next turn.
export function activeDuelDriver(scene){
  if(scene?._localDuelIsolation!==true)return null;
  const turn=scene._localDuelTurn;
  if(turn?.leg!==0&&turn?.leg!==1)return null;
  const name=cleanName(turn.driver);
  return name?{name,turn:turn.leg+1}:null;
}
export function duelDriverLabel(scene,{english=false,place='hud'}={}){
  const driver=activeDuelDriver(scene);
  if(!driver||typeof document==='undefined')return null;
  const badge=document.createElement('span');
  badge.className='tdr-active-duel-driver tdr-active-duel-driver--'+place;
  badge.dataset.localDuelDriver=String(driver.turn);
  badge.title=driver.name;
  const turn=document.createElement('small');
  turn.textContent=(english?'TURN ':'TURNO ')+driver.turn+'/2';
  const name=document.createElement('strong');
  name.textContent=driver.name;
  badge.append(turn,name);
  return badge;
}
