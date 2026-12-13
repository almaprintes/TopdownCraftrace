const validId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9:_-]{0,191}$/i.test(id);
const time=ms=>Number.isSafeInteger(ms)&&ms>=1000&&ms<=7200000;
const modes=new Set(['rally-stage','rally-full','campaign','jinamar','weekly-gp','local-duel']);
const fixedMaterial=new Set(['rally-full','local-duel']);
export function cleanWorkshopReceipt(r){
  if(r?.version!==1||!validId(r.id)||!modes.has(r.kind)||!r.id.startsWith(r.kind+':')||
     !Number.isSafeInteger(r.baseMs)||r.baseMs<0||r.baseMs>450000||
     !Number.isSafeInteger(r.bonusMs)||r.bonusMs<0||r.bonusMs>Math.round(r.baseMs*.10)||
     (fixedMaterial.has(r.kind)?(r.baseMs!==0||r.bonusMs!==0):r.baseMs<1000)||
     (r.kind==='local-duel'&&!/^local-duel:\d{4}-\d{2}-\d{2}$/.test(r.id)))return null;
  return {version:1,id:r.id,kind:r.kind,baseMs:r.baseMs,bonusMs:r.bonusMs};
}

export function competitionWorkshopReceipt(kind,key,humanMs,rivalTimes=[],limitMs=450000){
  if(!validId(key))return null;
  if(fixedMaterial.has(kind))return cleanWorkshopReceipt({version:1,id:kind+':'+key,kind,baseMs:0,bonusMs:0});
  if(!time(humanMs)||!Number.isSafeInteger(limitMs)||limitMs<1000||limitMs>450000)return null;
  const rivals=rivalTimes.filter(time).sort((a,b)=>a-b);
  const reference=rivals.length?rivals[Math.floor((rivals.length-1)/2)]:limitMs;
  const baseMs=Math.min(humanMs,reference,limitMs);
  const ahead=rivals.filter(ms=>ms>humanMs).length;
  return cleanWorkshopReceipt({version:1,id:kind+':'+key,kind,baseMs,
    bonusMs:rivals.length?Math.round(baseMs*.10*ahead/rivals.length):0});
}

export function appendWorkshopReceipts(state,receipts){
  const pending=receipts.map(cleanWorkshopReceipt).filter(Boolean);
  if(!pending.length)return state;
  const previous=Array.isArray(state.workshopReceipts)?state.workshopReceipts:[];
  const known=new Set(previous.map(r=>r?.id));
  const added=pending.filter(r=>!known.has(r.id)&&known.add(r.id));
  return added.length?{...state,workshopReceipts:[...previous,...added]}:state;
}
