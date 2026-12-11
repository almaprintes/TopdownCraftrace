export const RECALVI_PROCEDURE_TRACK='rally-adeje-karting-club-tenerife-recalvi-short';
export const RALLY_SLOT_MS=60_000;
export const RALLY_COUNTDOWN_MS=5_000;

export function procedureOrder(rivals,humanElo,reverse=false){
  const rows=[...rivals,{id:'human',elo:humanElo}]
    .sort((a,b)=>(b.elo-a.elo)||a.id.localeCompare(b.id));
  if(reverse)rows.reverse();
  return rows.map((row,index)=>({...row,index,startsAt:index*RALLY_SLOT_MS}));
}

// Release a reference only after it would have gone through the same gate
// on the simulated clock. Approach/countdown delays never advance that clock.
export function postedAt(rows,gate,nowMs){
  return rows.filter(r=>r.id!=='human'&&Number.isFinite(r.times?.[gate])&&
    r.startsAt+r.times[gate]<=nowMs)
    .map(r=>({id:r.id,elapsedMs:r.times[gate]}))
    .sort((a,b)=>a.elapsedMs-b.elapsedMs||a.id.localeCompare(b.id));
}

const midpoint=g=>g?.a&&g?.b?{x:(g.a.x+g.b.x)/2,y:(g.a.y+g.b.y)/2}:null;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const between=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
export function procedureLine(points,finish){
  const center=midpoint(finish);
  if(!center||!Array.isArray(points)||points.length<2)return null;
  let index=0,point=null,best=Infinity;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],len=distance(a,b);
    if(!(len>0))continue;
    const t=Math.max(0,Math.min(1,((center.x-a.x)*(b.x-a.x)+(center.y-a.y)*(b.y-a.y))/len**2));
    const p=between(a,b,t),err=distance(center,p);
    if(err<best){point=p;index=i;best=err;}
  }
  if(!point)return null;
  const forward=(points[index].x-points[index-1].x)*finish.normal.x+
    (points[index].y-points[index-1].y)*finish.normal.y>0;
  const runout=[point,...(forward?points.slice(index):points.slice(0,index).reverse())];
  const length=runout.slice(1).reduce((sum,p,i)=>sum+distance(runout[i],p),0);
  // Condensed arcade control: stay on the authored runout, without drawing a
  // fake extension of the road to the real, more distant road-book STOP.
  if(length<150)return null;
  let left=length*.68;
  for(let i=1;i<runout.length;i++){
    const a=runout[i-1],b=runout[i],d=distance(a,b);
    if(d>0&&left<=d)return {...between(a,b,left/d),nx:(b.x-a.x)/d,ny:(b.y-a.y)/d,
      width:Math.min(95,Math.max(52,Number(b.width)||80))};
    left-=d;
  }
  return null;
}
