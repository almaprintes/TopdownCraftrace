import {AI_ELO_PILOTS,rollEloAiDie} from './craftraceAiEloLeague.js';
import {live4GDriverSkill} from './craftraceLive4GDriverSkill.js';
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));

export function selectJinamarPilot({previousId,rng=Math.random}={}){
  const pool=AI_ELO_PILOTS.filter(p=>p.id!==previousId);
  return pool[Math.floor(clamp(Number(rng())||0,0,.999999999)*pool.length)];
}

export function jinamarPilotPlan(pilot,rng=Math.random,familiarity=0){
  const elo=Number(pilot?.elo)||1350,experience=clamp((elo-900)/900,0,1);
  const style=String(pilot?.style||'');
  const attack=/agresiv|arriesgad/.test(style)?1:/táctic|constante/.test(style)?-1:0;
  const skill=live4GDriverSkill(elo,rollEloAiDie(elo,rng));
  // Reuse corner judgment, moderated for this narrow duel; same car, cap, rules, and line.
  return {cornerSkill:{...skill,hesitation:skill.hesitation*.45*(1-.24*clamp(Number(familiarity)||0,0,1))},lateralAccel:1430+140*experience+30*attack,
    minCornerSpeed:122+6*experience,cornerRisk:clamp(.27+.07*experience+.02*attack,.24,.35)};
}
