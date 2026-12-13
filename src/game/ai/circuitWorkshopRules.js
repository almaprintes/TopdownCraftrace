import {OFFLINE_FOUR_TRACKS,OFFLINE_FOUR_LAPS,OFFLINE_RACE_CAPACITIES} from './offlineFourRace.js';

export const CIRCUIT_WORKSHOP_VERSION=1;
export const CIRCUIT_WORKSHOP_SECONDARY_MS=150000;
export const CIRCUIT_WORKSHOP_ROTATION=Object.freeze(['rubber','compound','alloy','disc','spring','gear']);

export function circuitWorkshopMarker(config,rows,origin,{story=false,gp=false,qual=false}={}){
  if(origin!=='circuit-ai'||story||gp||qual||config?.rated!==true||
    !OFFLINE_FOUR_TRACKS.includes(config.trackKey)||!OFFLINE_RACE_CAPACITIES.includes(config.capacity)||
    !OFFLINE_FOUR_LAPS.includes(config.laps)||!Array.isArray(rows)||rows.length!==config.capacity)return null;
  const seats=new Set(rows.map(r=>r?.seat));
  if(seats.size!==config.capacity||!rows.every(r=>Number.isInteger(r?.seat)&&r.seat>=0&&r.seat<config.capacity&&
    Number.isFinite(r.elapsedMs)&&r.elapsedMs>0&&r.lapTimes?.length===config.laps&&
    r.lapTimes.every(time=>Number.isFinite(time)&&time>=1000))||
    rows.filter(r=>r.human&&r.seat===config.humanSeat).length!==1)return null;
  return {version:CIRCUIT_WORKSHOP_VERSION,laps:config.laps};
}

export function cleanCircuitWorkshopMarker(value,routes,finishers){
  const m=value?.workshop;
  return m?.version===CIRCUIT_WORKSHOP_VERSION&&OFFLINE_FOUR_LAPS.includes(m.laps)&&
    routes.length===1&&OFFLINE_FOUR_TRACKS.includes(routes[0])&&OFFLINE_RACE_CAPACITIES.includes(finishers.length)
    ?{version:CIRCUIT_WORKSHOP_VERSION,laps:m.laps}:null;
}

export function circuitWorkshopCredit(row){
  const m=row?.workshop;
  if(row?.eloRule!==1||!m||m.version!==CIRCUIT_WORKSHOP_VERSION)return null;
  const player=row.finishers.find(p=>p.id==='human');
  const rivals=row.finishers.filter(p=>p.id!=='human').map(p=>p.elapsedMs).sort((a,b)=>a-b);
  if(!player||rivals.length===0)return null;
  // Do not pay for time parked, and do not magnify a tiny gap on a large grid.
  const reference=rivals[Math.floor((rivals.length-1)/2)];
  const baseMs=Math.min(player.elapsedMs,reference,m.laps*90000);
  const ahead=rivals.filter(t=>player.elapsedMs<t).length;
  return {baseMs,bonusMs:Math.round(baseMs*.10*ahead/rivals.length)};
}

export function circuitWorkshopItems(credit,carryMs=0,rollIndex=0){
  const creditMs=credit.baseMs+credit.bonusMs;
  const earnedMs=carryMs+creditMs;
  const drops=Math.floor(earnedMs/CIRCUIT_WORKSHOP_SECONDARY_MS);
  const items={scrap:1+Math.floor(creditMs/120000)};
  for(let i=0;i<drops;i++){
    const item=CIRCUIT_WORKSHOP_ROTATION[(rollIndex+i)%CIRCUIT_WORKSHOP_ROTATION.length];
    items[item]=(items[item]||0)+1;
  }
  return {items,carryMs:earnedMs%CIRCUIT_WORKSHOP_SECONDARY_MS,rollIndex:rollIndex+drops};
}
