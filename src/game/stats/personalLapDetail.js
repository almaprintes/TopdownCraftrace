// Read only the saved personal best and its matching lap. No writes or
// borrowing sectors from another car, direction, or merely similar lap.
const finite=value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value))?Number(value):null;
const ms=value=>{const n=finite(value);return n===null?null:Math.round(n);};
const lapTime=row=>ms(row?.lapMs??row?.ms??row?.time);
const valid=(row,total)=>!!row&&row.valid!==false&&row.invalid!==true&&lapTime(row)===total;
const rawCar=row=>typeof row?.carId==='string'&&row.carId!=='stock'?row.carId:null;
const stamp=row=>{const n=finite(row?.recordedAt??row?.t??row?.timestamp);return n>0&&n<=8.64e15?n:null;};
const close=(a,b)=>a!=null&&b!=null&&Math.abs(a-b)<=1;

function fromLap(row,total){
  if(!row)return {sectorsMs:[],penaltyMs:0};
  const knownPenalty=ms(row.penaltyMs??row.chicanePenaltyMs);
  const penaltyMs=knownPenalty>=0&&knownPenalty<total?knownPenalty||0:0;
  let measured=total-penaltyMs;
  const rawTime=ms(row.measuredLapMs??row.rawLapMs);
  if(rawTime>0&&close(rawTime+penaltyMs,total)) measured=rawTime;
  const explicit=row.sectorMs??row.sectorTimes??row.sectors;
  if(Array.isArray(explicit)&&explicit.length>=2&&explicit.length<=8){
    const values=explicit.map(ms);
    if(values.every(v=>Number.isSafeInteger(v)&&v>0)&&Math.abs(values.reduce((a,b)=>a+b,0)-measured)<=3)
      return {sectorsMs:values,penaltyMs};
  }
  // The actual RaceScene records s1 and s2 as elapsed from the start.
  const a=ms(row.s1),b=ms(row.s2);
  if(a>0&&b>a&&b<measured)return {sectorsMs:[a,b-a,measured-b],penaltyMs};
  if(a>0&&a<measured&&b===null)return {sectorsMs:[a,null,null],penaltyMs};
  if(a===null&&b>0&&b<measured)return {sectorsMs:[null,null,measured-b],penaltyMs};
  return {sectorsMs:[],penaltyMs};
}

export function personalLapDetail(record,storage=globalThis.localStorage){
  const id=record?.trackId,total=record?.bestLapMs;
  if(typeof id!=='string'||!Number.isSafeInteger(total)||total<=0)return null;
  const read=prefix=>{try{return JSON.parse(storage.getItem(prefix+id)||'null');}catch{return null;}};
  const official=read('tdr2:ttBest:'),best=valid(official,total)?official:null;
  const raw=read('tdr2:ttHist:');
  const history=Array.isArray(raw)?raw:Array.isArray(raw?.history)?raw.history:[];
  let exact=history.filter(row=>valid(row,total)&&(!rawCar(best)||rawCar(best)===rawCar(row)));
  if(stamp(best))exact=exact.filter(row=>stamp(row)===stamp(best));
  if(exact.length>1&&ms(best?.s1)>0&&ms(best?.s2)>0)
    exact=exact.filter(row=>close(ms(best.s1),ms(row.s1))&&close(ms(best.s2),ms(row.s2)));
  // History may contain multiple equally fast laps. Use the actual PB splits
  // if none can be identified as the one that set it.
  const matched=exact.length===1?exact[0]:null;
  const breakdown=fromLap(matched,total);
  const direct=fromLap(best,total);
  // No borrowed last sector: when exact history verifies a penalty, use only
  // the measured sectors it supplies, even if some are absent.
  const timing=breakdown.sectorsMs.length||breakdown.penaltyMs?breakdown:direct;
  const sameCar=exact.length>0&&exact.every(row=>rawCar(row)===rawCar(exact[0]))?rawCar(exact[0]):null;
  return {...timing,carId:rawCar(best)||rawCar(matched)||sameCar,recordedAt:stamp(best)||stamp(matched)};
}
