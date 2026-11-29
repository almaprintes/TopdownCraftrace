// DEV-only competition reward preview. Pure calculation; no wallet, storage,
// ads, online ranking or entitlement side effects. Reference distance is in
// published world pixels, NOT measured driving distance or wall-clock time.
export const COMPETITION_REWARD_VERSION=1;
export const COMPETITION_DISTANCE_UNIT=12000;
const FIELD=Object.freeze({2:1,4:2,17:4});
const DIFFICULTY=Object.freeze({1:.75,2:1,3:1.25});
export function competitionRewardPreview(config,rows,lapDistancePx){
 const {capacity,laps,difficulty,humanSeat}=config||{};
 if(!Object.hasOwn(FIELD,capacity)||!Object.hasOwn(DIFFICULTY,difficulty)||
    ![1,3,5,10,20].includes(laps)||!Number.isInteger(humanSeat)||humanSeat<0||humanSeat>=capacity||
    !Number.isFinite(lapDistancePx)||lapDistancePx<=0||lapDistancePx>1000000||
    !Array.isArray(rows)||rows.length!==capacity)return null;
 const seats=new Set();
 for(const r of rows){
   if(!r||!Number.isInteger(r.seat)||r.seat<0||r.seat>=capacity||seats.has(r.seat)||
     !Number.isFinite(r.elapsedMs)||r.elapsedMs<=0||
     !Array.isArray(r.lapTimes)||r.lapTimes.length!==laps||
     !r.lapTimes.every(ms=>Number.isFinite(ms)&&ms>0))return null;
   seats.add(r.seat);
 }
 const ranked=[...rows].sort((a,b)=>a.elapsedMs-b.elapsedMs||a.seat-b.seat);
 const position=ranked.findIndex(r=>r.seat===humanSeat)+1;
 const distanceUnits=lapDistancePx*laps/COMPETITION_DISTANCE_UNIT;
 const beaten=(capacity-position)/(capacity-1);
 const baseRate=2,bonusRate=FIELD[capacity]*DIFFICULTY[difficulty]*beaten;
 // Floor once at race end; no inflated reward for every started lap/unit.
 const base=Math.max(1,Math.floor(distanceUnits*baseRate));
 const total=Math.max(base,Math.floor(distanceUnits*(baseRate+bonusRate)));
 return Object.freeze({version:COMPETITION_REWARD_VERSION,position,capacity,laps,difficulty,
   distanceUnits,base,bonus:total-base,total});
}
