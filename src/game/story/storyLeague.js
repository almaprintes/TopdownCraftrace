import {STORY_SEASON_LENGTH} from './storyState.js';

export const STORY_POINTS = Object.freeze([25,18,15,12,10,8,6,4,2,1]);
export const storyPoints = position => STORY_POINTS[position-1] ?? 0;
const key = (id,generation) => id==='human' ? 'human:'+generation : id;
export const storyDriverKey = p => key(p.id,p.generation);
const roster = s => [s.human,...s.grid,...s.lineage,...s.legends];
export const storyDriver = (s,id) => roster(s).find(p=>storyDriverKey(p)===id);

function sportingCompare(a,b){
  if(a.points!==b.points)return b.points-a.points;
  for(let i=0;i<17;i++)if(a.places[i]!==b.places[i])return b.places[i]-a.places[i];
  return 0;
}
export function storyStandings(s,season,{before=Infinity}={}){
  const current=Math.floor(s.eventNumber/STORY_SEASON_LENGTH)+1;
  const active=new Set([s.human,...s.grid].map(storyDriverKey));
  const names=new Map(roster(s).map(p=>[storyDriverKey(p),p.name]));
  const rows=new Map();
  const entry=(id,name)=>{
    if(!rows.has(id)) rows.set(id,{id,name,active:active.has(id),points:0,starts:0,places:Array(17).fill(0),last:null});
    return rows.get(id);
  };
  if(season===current)for(const id of active)entry(id,names.get(id));
  for(const result of s.results){
    if(result.season!==season||result.event>=before)continue;
    for(const row of result.rows){
      const standing=entry(key(row.id,result.generation),row.name);
      if(!Number.isInteger(row.place)||row.place<1||row.place>17)continue;
      standing.starts++;standing.places[row.place-1]++;standing.points+=storyPoints(row.place);standing.last=row.place;
    }
  }
  const sorted=[...rows.values()].sort((a,b)=>sportingCompare(a,b)||Number(b.active)-Number(a.active)||a.name.localeCompare(b.name));
  let rank=0,previous=null;
  return sorted.map((row,i)=>{
    if(!previous||sportingCompare(row,previous))rank=i+1;
    previous=row;
    return {...row,rank:row.starts?rank:null,wins:row.places[0]};
  });
}
function projectedStanding(row,place,count=1){
  const places=row.places.slice();places[place-1]+=count;
  return {...row,places,points:row.points+storyPoints(place)*count};
}

// Use the very same countback as the standings. Time ties share places in
// Campaign, so even a win for the leader does not rule out a rival also scoring P1.
export function storyTitleOutlook(s,{season,slot,event}){
  const rounds=slot+1,remaining=STORY_SEASON_LENGTH-rounds;
  if(!Number.isInteger(remaining)||remaining<0||remaining>=STORY_SEASON_LENGTH)return null;
  const played=new Set(s.results.filter(r=>r.season===season&&r.event<=event).map(r=>r.slot));
  if(played.size!==rounds||!Array.from({length:rounds},(_,i)=>i).every(i=>played.has(i)))return null;
  const table=storyStandings(s,season,{before:event+1}).filter(row=>row.starts);
  const leader=table[0];
  if(!leader||table.length<2)return null;
  const available=storyPoints(1)*remaining;
  const leaders=table.filter(row=>row.rank===1);
  const worstLeader=projectedStanding(leader,17,remaining);
  const rivals=table.slice(1).map(row=>{
    const best=projectedStanding(row,1,remaining);
    const comparison=sportingCompare(worstLeader,best);
    const needs=remaining===1?Array.from({length:17},(_,i)=>i+1).find(place=>
      sportingCompare(best,projectedStanding(leader,place))<0)??null:null;
    return {row,max:best.points,reachable:comparison>=0,canPass:comparison>0,needs};
  });
  const clinched=leaders.length===1&&!rivals.some(rival=>rival.reachable);
  let guarantee=null;
  if(remaining===1&&!clinched){
    for(let place=1;place<=17;place++){
      const target=projectedStanding(leader,place);
      if(rivals.every(rival=>sportingCompare(target,projectedStanding(rival.row,1))<0))guarantee=place;
      else break;
    }
  }
  return {leader,leaders,rivals,remaining,available,clinched,guarantee};
}

export function storyJournal(s,limit=28){
  const entries=[];
  const withResult=(r,kind,data)=>entries.push({kind,event:r.event+1,season:r.season,slot:r.slot+1,track:r.track,...data});
  for(const r of s.results.slice(-limit)){
    const winners=r.rows.filter(row=>row.place===1);
    if(winners.length)withResult(r,'result',{ids:winners.map(x=>key(x.id,r.generation)),names:winners.map(x=>x.name)});
    const before=storyStandings(s,r.season,{before:r.event}).find(x=>x.rank===1);
    const after=storyStandings(s,r.season,{before:r.event+1}).find(x=>x.rank===1);
    if(after&&r.slot===STORY_SEASON_LENGTH-1){
      const champions=storyStandings(s,r.season,{before:r.event+1}).filter(x=>x.rank===1);
      withResult(r,'season',{ids:champions.map(x=>x.id),names:champions.map(x=>x.name),points:after.points});
    }else if(after&&after.id!==before?.id)withResult(r,'leader',{id:after.id,name:after.name,points:after.points});
  }
  for(const p of s.legends){
    const event=p.eloTrail?.at(-1)?.[0];
    const next=storyDriver(s,p.replacedBy);
    if(!event||!next)continue;
    entries.push({kind:'roster',event,season:Math.floor((event-1)/STORY_SEASON_LENGTH)+1,
      slot:(event-1)%STORY_SEASON_LENGTH+1,id:p.id,name:p.name,age:p.retiredAge,nextId:next.id,nextName:next.name});
  }
  for(const p of s.lineage){
    const event=p.eloTrail?.at(-1)?.[0];
    if(!event)continue;
    entries.push({kind:'succession',event,season:Math.floor((event-1)/STORY_SEASON_LENGTH)+1,
      slot:(event-1)%STORY_SEASON_LENGTH+1,id:storyDriverKey(p),name:p.name,age:p.retiredAge,
      nextId:'human:'+(p.generation+1),nextName:p.successor});
  }
  const order={roster:0,succession:1,season:2,result:3,leader:4};
  return entries.sort((a,b)=>b.event-a.event||order[a.kind]-order[b.kind]).slice(0,limit);
}

// A ceremony is a read of the official season, never a new result or award.
export function storySeasonFinale(s,season){
  if(!Number.isSafeInteger(season)||season<1||season*STORY_SEASON_LENGTH>s.eventNumber)return null;
  const results=s.results.filter(r=>r.season===season);
  if(new Set(results.map(r=>r.slot)).size!==STORY_SEASON_LENGTH||
     !Array.from({length:STORY_SEASON_LENGTH},(_,slot)=>results.some(r=>r.slot===slot)))return null;
  const rows=storyStandings(s,season).filter(row=>row.starts);
  const last=results.find(r=>r.slot===STORY_SEASON_LENGTH-1);
  const player=rows.find(row=>row.id===key('human',last.generation));
  return rows.length&&player?{season,player,podium:rows.filter(row=>row.rank<=3),last}:null;
}
export function pendingStorySeasonFinale(s){
  if(!s?.eventNumber||s.eventNumber%STORY_SEASON_LENGTH)return null;
  const season=s.eventNumber/STORY_SEASON_LENGTH;
  return (s.seasonFinaleSeen??0)<season?storySeasonFinale(s,season):null;
}
export function acknowledgeStorySeasonFinale(s,season){
  return pendingStorySeasonFinale(s)?.season===season?{...s,seasonFinaleSeen:season}:null;
}
