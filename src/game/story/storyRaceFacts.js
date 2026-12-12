const time=(v,min=1)=>Number.isSafeInteger(v)&&v>=min&&v<=7200000;
const uniqueIds=(rows,ids)=>new Set(rows.map(r=>r?.id)).size===rows.length&&rows.every(r=>r&&ids.has(r.id));
const parts=(list,max)=>Array.isArray(list)&&list.length>=1&&list.length<=max&&list.every(v=>time(v));
const total=list=>list.reduce((a,b)=>a+b,0);

// Write only bounded and independently verifiable facts into career history.
export function normalizeStoryRaceFacts(input,finishers,kind) {
 if(!input||typeof input!=='object'||!Array.isArray(finishers)||!finishers.length||
   finishers.some(r=>!r||typeof r.id!=='string'||!time(r.elapsedMs,1000)))return null;
 const official=new Map(finishers.map(row=>[row.id,row.elapsedMs])),out={};
 if(kind==='circuit'){
  if(Array.isArray(input.grid)&&input.grid.length===official.size&&uniqueIds(input.grid,official)&&
     input.grid.every((r,i,a)=>time(r.lapMs,1000)&&(!i||r.lapMs>=a[i-1].lapMs))){
   out.grid=input.grid.map(({id,lapMs})=>({id,lapMs}));
  }
  if(Array.isArray(input.laps)&&input.laps.length<=official.size&&uniqueIds(input.laps,official)){
   const recorded=input.laps.filter(r=>parts(r.times,5)&&Math.abs(total(r.times)-official.get(r.id))<=r.times.length);
   if(recorded.length)out.laps=recorded.map(({id,times})=>({id,times:[...times]}));
  }
  if(Number.isSafeInteger(input.humanContacts)&&input.humanContacts>=0&&input.humanContacts<=10000)
   out.humanContacts=input.humanContacts;
 }else if(kind==='rally'){
  if(time(input.penaltyMs,0)&&input.penaltyMs<official.get('human'))out.penaltyMs=input.penaltyMs;
  if(parts(input.humanSplits,8)&&Math.abs(total(input.humanSplits)+(out.penaltyMs??0)-official.get('human'))<=input.humanSplits.length)
   out.humanSplits=[...input.humanSplits];
  if(Array.isArray(input.rallyOrder)&&input.rallyOrder.length===official.size&&
     new Set(input.rallyOrder).size===official.size&&input.rallyOrder.every(id=>official.has(id)))
   out.rallyOrder=[...input.rallyOrder];
  if(Array.isArray(input.rallySplits)&&input.rallySplits.length===official.size&&uniqueIds(input.rallySplits,official)&&
     input.rallySplits.every(({id,times})=>parts(times,3)&&times.length===3&&
       times[0]<times[1]&&times[1]<times[2]&&times[2]+(id==='human'?(out.penaltyMs??0):0)===official.get(id)))
   out.rallySplits=input.rallySplits.map(({id,times})=>({id,times:[...times]}));
 }
 return Object.keys(out).length?out:null;
}
