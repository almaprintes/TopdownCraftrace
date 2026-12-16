import {getLanguage} from '../i18n/index.js';
import {formatRaceResultTime,formatRaceResultGap} from '../ui/raceResultTime.js';
import {storyPoints} from './storyLeague.js';
import './storyFinishReceipt.css';

const tr=(es,en)=>getLanguage()==='en'?en:es;

export function compactRaceReceipt({place,ms,metricLabel,metric,metricDetail,verdict,saved,saveLabel}){
 const make=(tag,copy,cls)=>{const n=document.createElement(tag);if(copy!=null)n.textContent=copy;if(cls)n.className=cls;return n;};
 const root=make('section',null,'tdr-campaign-receipt');
 root.dataset.saved=String(saved);
 const race=make('div',null,'tdr-campaign-score');
 const position=make('span','P'+place,'tdr-campaign-place');
 position.setAttribute('aria-label',tr('Puesto ','Position ')+place);
 const time=make('div',null,'tdr-campaign-clock');
 time.append(make('small',tr('TU CRONO','YOUR TIME')),make('time',formatRaceResultTime(ms)));
 race.append(position,time);
 if(metric){
  const stats=make('div',null,'tdr-campaign-points');
  stats.append(make('small',metricLabel),make('strong',metric));
  if(metricDetail)stats.append(make('small',metricDetail));
  race.append(stats);
 }
 const line=make('div',null,'tdr-campaign-verdict');
 line.append(make('strong',verdict),make('span',saveLabel??(saved?tr('✓ Resultado guardado','✓ Result saved'):
  tr('Resultado sin guardar','Result not saved')),'tdr-campaign-saved'));
 root.append(race,line);return root;
}

export function storyFinishReceipt(result){
 const player=result?.rows?.find(row=>row.id==='human');
 const winner=result?.rows?.find(row=>row.place===1);
 if(!player||!winner)return null;
 const t=tr;
 const coWinner=player.place===1&&result.rows.filter(row=>row.place===1).length>1;
 const delta=player.ms-winner.ms;
 const close=player.place===1?result.rows.find(row=>row.place>1):null;
 const verdict=coWinner?t('Victoria compartida','Shared win'):player.place===1?
  (close&&close.ms>player.ms?t('Victoria por ','Victory by ')+formatRaceResultGap(close.ms-player.ms).slice(1):t('Victoria','Race win')):
  t('Ganó ','Winner: ')+winner.name+(delta>0?' · '+formatRaceResultGap(delta):delta===0?' · '+t('mismo crono','same time'):'');
 return compactRaceReceipt({place:player.place,ms:player.ms,metricLabel:t('CAMPEONATO','CHAMPIONSHIP'),
  metric:'+'+storyPoints(player.place)+' pts',verdict,saved:true});
}
