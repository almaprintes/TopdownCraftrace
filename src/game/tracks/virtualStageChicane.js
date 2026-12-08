import {pxToMeters} from '../cars/speedUnits.js';
import {isoraGateDistance} from './rallyDrivingProfile.js';

export function virtualChicanePenaltyMs(lowestKmh,limitKmh){
  if(!Number.isFinite(lowestKmh))return 60000; // No valid passage.
  if(lowestKmh<limitKmh)return 0;
  const excess=Math.max(1,Math.ceil(lowestKmh-limitKmh));
  return excess<=5?10000:excess<=10?20000:60000;
}

export function createVirtualStageChicane(rule,center,metrics){
  if(!rule||!metrics||!Number.isFinite(rule.limitKmh)||rule.limitKmh<10||
    !Number.isFinite(rule.fromM)||rule.fromM<0||!Number.isFinite(rule.toM)||rule.toM<=rule.fromM)
    return null;
  const project=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)
    ?pxToMeters((isoraGateDistance(center,metrics.cum,{a:p,b:p})??Infinity)-(metrics.stageFrom??0))
    :Infinity;
  const from=project(rule.entry),to=project(rule.exit);
  // Pinned roadbook coordinates outrank rounded stage kilometre labels.
  const projected=Number.isFinite(from)&&Number.isFinite(to)&&
    Math.abs(from-rule.fromM)<80&&Math.abs(to-rule.toM)<80&&to-from>120;
  const warning=(rule.warningM??[300,200,100]).filter(Number.isFinite).sort((a,b)=>a-b);
  return {from:projected?from:rule.fromM,to:projected?to:rule.toM,limit:rule.limitKmh,
    warning,lowest:Infinity,passed:false,closed:false,penaltyMs:0,announced:Infinity,
    phase:null,phaseUntil:0,displayToken:''};
}

export function advanceVirtualStageChicane(state,meters,kmh,onRoad,ms){
  if(!state||!Number.isFinite(meters)||!Number.isFinite(kmh))return null;
  const clear=state.from-meters;
  if(!state.closed){
    if(clear>0){
      const warning=state.warning.find(n=>clear<=n);
      if(warning!==undefined&&warning<state.announced){
        state.announced=warning;state.phase={type:'warning',meters:warning};state.phaseUntil=ms+2300;
      }
    }else if(meters<=state.to){
      if(onRoad)state.lowest=Math.min(state.lowest,Math.max(0,kmh));
      if(!state.passed&&state.lowest<state.limit){
        state.passed=true;
        state.phase={type:'go'};state.phaseUntil=ms+1750;
      }
      if(!state.passed){
        state.phase={type:'brake'};state.phaseUntil=ms+200;
      }
    }else{
      state.closed=true;
      state.penaltyMs=virtualChicanePenaltyMs(state.lowest,state.limit);
      if(state.penaltyMs){
        state.phase={type:'penalty',seconds:state.penaltyMs/1000};state.phaseUntil=ms+3500;
      }
    }
  }
  return ms<state.phaseUntil?state.phase:null;
}

export function mountVirtualStageChicaneNotice(scene){
  if(typeof document==='undefined')return null;
  const root=document.createElement('div');
  root.setAttribute('role','status');
  root.dataset.virtualChicane='';
  Object.assign(root.style,{position:'fixed',top:'max(18%,calc(env(safe-area-inset-top,0px) + 52px))',
    left:'50%',transform:'translateX(-50%)',zIndex:'2147481000',pointerEvents:'none',whiteSpace:'nowrap',
    color:'#fff',font:'800 clamp(12px,2.1vmin,18px) system-ui',fontVariantNumeric:'tabular-nums',
    padding:'8px 13px',border:'2px solid currentColor',borderRadius:'9px',background:'#142030ee',
    boxShadow:'0 4px 16px #0009',display:'none'});
  document.body.appendChild(root);
  scene.events.once('shutdown',()=>root.remove());
  return root;
}

export function showVirtualStageChicaneNotice(root,message,limit,english){
  if(!root)return;
  if(!message){root.style.display='none';return;}
  const {type,meters,seconds}=message;
  root.style.color=type==='go'?'#9df4b6':type==='brake'||type==='penalty'?'#ff8b76':'#ffce79';
  const label=english?'VIRTUAL CHICANE':'CHICANE VIRTUAL';
  root.textContent=type==='warning'?`${label} · ${meters} m · <${limit} km/h`:
    type==='brake'?`${english?'BRAKE':'FRENA'} · <${limit} km/h`:
    type==='go'?`GO! · ${english?'CHICANE OK':'CHICANE SUPERADA'}`:
      `+${seconds} s · ${label}`;
  root.style.display='block';
}
