import { directedGateCrossingFraction } from '../timing/subframeGateClock.js';
import { pxToMeters } from '../cars/speedUnits.js';

// Roadbook manoeuvres are independent of timing sectors and nearest-route
// projection. A route may cross itself; progress alone is not proof of passage.
const point=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y);
const gateValid=g=>point(g?.a)&&point(g?.b)&&point(g?.normal)&&
  Math.hypot(g.b.x-g.a.x,g.b.y-g.a.y)>0&&Math.hypot(g.normal.x,g.normal.y)>0;
const midpoint=g=>({x:(g.a.x+g.b.x)/2,y:(g.a.y+g.b.y)/2});
const side=(p,g)=>{
  const dx=g.b.x-g.a.x,dy=g.b.y-g.a.y;
  const orient=Math.sign(-dy*g.normal.x+dx*g.normal.y);
  return orient*(dx*(p.y-g.a.y)-dy*(p.x-g.a.x));
};
const crossing=(before,after,g,backward=false)=>{
  const s0=side(before,g),s1=side(after,g);
  // Half-open crossing: a car stopped exactly on a gate cannot count twice.
  if(backward?!(s0>=0&&s1<0):!(s0<=0&&s1>0))return null;
  const directed=backward?{...g,normal:{x:-g.normal.x,y:-g.normal.y}}:g;
  return directedGateCrossingFraction(before,after,directed);
};

export function createMandatoryStageTurns(track){
  const authored=track?.meta?.mandatoryTurns;
  if(!Array.isArray(authored)||authored.length===0)return null;
  const valid=authored.every(rule=>typeof rule.id==='string'&&gateValid(rule.entry)&&
    gateValid(rule.exit)&&Array.isArray(rule.gates)&&rule.gates.length>=4&&
    rule.gates.every(gateValid));
  return {valid,turns:valid?authored.map(rule=>({rule,entered:false,count:0,complete:false,missed:false,completedAt:null})):[]};
}

export function mandatoryTurnsComplete(state){
  return !state||(state.valid&&state.turns.every(t=>t.complete));
}
export function mandatoryStageFinishAllowed(scene){
  const authored=scene?.track?.meta?.meta?.mandatoryTurns;
  return (!Array.isArray(authored)||authored.length===0||!!scene._mandatoryStageTurns)&&
    mandatoryTurnsComplete(scene?._mandatoryStageTurns);
}

function intersectsInterior(a,b,region){
  if(!point(region)||!(region.radius>0))return false;
  const dx=b.x-a.x,dy=b.y-a.y,d2=dx*dx+dy*dy;
  const t=d2>0?Math.max(0,Math.min(1,((region.x-a.x)*dx+(region.y-a.y)*dy)/d2)):0;
  return Math.hypot(a.x+t*dx-region.x,a.y+t*dy-region.y)<region.radius;
}
function reset(turn,missed){
  turn.entered=false;turn.count=0;turn.missed=missed;
}

export function tickMandatoryStageTurns(state,before,after,now=0){
  if(!state?.valid||!point(before)||!point(after))return;
  for(const turn of state.turns){
    if(turn.complete)continue;
    const {rule}=turn;
    // Swept motion through the island is not a legal shortcut between gates.
    if(turn.entered&&intersectsInterior(before,after,rule.forbiddenInterior)){
      reset(turn,true);continue;
    }
    const hits=[];
    const add=(g,i)=>{
      for(const backward of [false,true]){
        const t=crossing(before,after,g,backward);
        if(t!==null)hits.push({t,i,backward});
      }
    };
    add(rule.entry,-1);rule.gates.forEach((g,i)=>add(g,i));add(rule.exit,rule.gates.length);
    hits.sort((a,b)=>a.t-b.t);
    for(const {i,backward} of hits){
      if(turn.complete)break;
      if(i===-1){
        if(backward)reset(turn,turn.entered||turn.missed);
        else{turn.entered=true;turn.count=0;turn.missed=false;}
      }else if(i===rule.gates.length){
        if(!backward){
          if(turn.entered&&turn.count===rule.gates.length){turn.complete=true;turn.completedAt=now;turn.missed=false;}
          else reset(turn,true);
        }
      }else if(turn.entered){
        if(backward&&i<turn.count)turn.count=i;
        else if(!backward&&i===turn.count)turn.count++;
      }
    }
  }
}

export function rejectMissingMandatoryTurns(state){
  if(!state?.valid)return;
  for(const turn of state.turns)if(!turn.complete)reset(turn,true);
}

export function mandatoryTurnNotice(state,car,now=0,stageMeters=null){
  if(!state?.valid||!point(car))return null;
  const turn=state.turns.find(t=>!t.complete);
  if(!turn){
    const last=state.turns.at(-1);
    return last&&now-last.completedAt<1800?{type:'complete',rule:last.rule,count:last.count}:null;
  }
  const {rule,count}=turn;
  if(turn.missed)return {type:'return',rule,count:0};
  if(turn.entered)return {type:count===rule.gates.length?'exit':'turn',rule,count};
  // The same road may pass close to the roundabout earlier in the stage.
  // Use longitudinal progress only to silence early notices, never to validate.
  if(Number.isFinite(stageMeters)&&Number.isFinite(rule.roadbookKm)&&
     Math.abs(stageMeters-rule.roadbookKm*1000)>(rule.warningM??150)+100)return null;
  const entry=midpoint(rule.entry),meters=pxToMeters(Math.hypot(car.x-entry.x,car.y-entry.y));
  return meters<=(rule.warningM??150)?{type:'approach',rule,count,meters:Math.ceil(meters/10)*10}:null;
}

// AI follows ordered distance along a route, not nearest position; audit that
// the shared path actually traverses every gate before producing any times.
export function mandatoryTurnPathValid(track,points){
  const state=createMandatoryStageTurns(track);
  if(!state)return true;
  if(!state.valid||!Array.isArray(points)||points.length<2)return false;
  const xy=p=>Array.isArray(p)?{x:p[0],y:p[1]}:p;
  for(let i=1;i<points.length;i++)tickMandatoryStageTurns(state,xy(points[i-1]),xy(points[i]),i);
  return mandatoryTurnsComplete(state);
}
