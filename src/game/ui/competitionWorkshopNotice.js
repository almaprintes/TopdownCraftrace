import "./competitionWorkshopNotice.css";
import {settleCompetitionWorkshop} from '../ai/circuitWorkshopRuntime.js';
import {currentAiCareerScope} from '../ai/aiPilotCareerScope.js';
import {GARAGE_ITEMS} from '../garage/partsCatalog.js';
import {getLanguage} from '../i18n/index.js';

export function settleCurrentWorkshop(scope,receipts){
  return settleCompetitionWorkshop(scope,receipts,{activeScope:currentAiCareerScope});
}

const enNames={scrap:'Scrap',rubber:'Rubber',compound:'Compound',alloy:'Alloy',disc:'Brake disc',spring:'Spring',gear:'Gear'};

export function attachWorkshopNotice(body,{scope,receipts,ids,settle=()=>settleCurrentWorkshop(scope,receipts)}){
  if(!ids?.length)return;
  const en=getLanguage()==='en';
  const notice=document.createElement('p');notice.className='tdr-competition-workshop-notice';
  notice.setAttribute('role','status');
  body.append(notice);
  const run=async()=>{
    notice.textContent=en?'Saving workshop reward…':'Guardando premio del taller…';
    const result=await settle();
    if(!notice.isConnected)return;
    if(ids.every(id=>result[id])){
      const items={};
      for(const id of ids)for(const [material,n] of Object.entries(result[id].items))items[material]=(items[material]??0)+n;
      const label=en?'Sent to workshop':'Enviado al taller';
      const text=Object.entries(items).map(([id,n])=>n+' × '+(en?enNames[id]??id:GARAGE_ITEMS[id]?.name??id)).join(' · ');
      notice.textContent=label+' · '+text;
    }else{
      notice.textContent=en?'Workshop reward pending. ':'Premio pendiente en el taller. ';
      const retry=document.createElement('button');retry.type='button';
      retry.textContent=en?'Retry reward':'Reintentar premio';
      retry.onclick=()=>void run();notice.append(retry);
    }
  };
  void run();
}
