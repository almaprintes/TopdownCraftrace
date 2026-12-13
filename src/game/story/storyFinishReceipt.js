import {getLanguage} from '../i18n/index.js';
import {formatRaceResultTime,formatRaceResultGap} from '../ui/raceResultTime.js';
import {storyPoints} from './storyLeague.js';
import './storyFinishReceipt.css';

export function storyFinishReceipt(result){
 const player=result?.rows?.find(row=>row.id==='human');
 const winner=result?.rows?.find(row=>row.place===1);
 if(!player||!winner)return null;
 const en=getLanguage()==='en',t=(es,eng)=>en?eng:es;
 const make=(tag,copy,cls)=>{const n=document.createElement(tag);if(copy!=null)n.textContent=copy;if(cls)n.className=cls;return n;};
 const root=make('section',null,'tdr-campaign-receipt');
 root.dataset.saved='true';
 const race=make('div',null,'tdr-campaign-score');
 const position=make('span','P'+player.place,'tdr-campaign-place');
 position.setAttribute('aria-label',t('Puesto ','Position ')+player.place);
 const time=make('div',null,'tdr-campaign-clock');
 time.append(make('small',t('TU CRONO','YOUR TIME')),make('time',formatRaceResultTime(player.ms)));
 const pts=make('div',null,'tdr-campaign-points');
 pts.append(make('small',t('CAMPEONATO','CHAMPIONSHIP')),make('strong','+'+storyPoints(player.place)+' pts'));
 race.append(position,time,pts);
 const line=make('div',null,'tdr-campaign-verdict');
 const coWinner=player.place===1&&result.rows.filter(row=>row.place===1).length>1;
 const delta=player.ms-winner.ms;
 const close=player.place===1?result.rows.find(row=>row.place>1):null;
 const verdict=coWinner?t('Victoria compartida','Shared win'):player.place===1?
  (close&&close.ms>player.ms?t('Victoria por ','Victory by ')+formatRaceResultGap(close.ms-player.ms).slice(1):t('Victoria','Race win')):
  t('Ganó ','Winner: ')+winner.name+(delta>0?' · '+formatRaceResultGap(delta):delta===0?' · '+t('mismo crono','same time'):'');
 line.append(make('strong',verdict),make('span',t('✓ Resultado guardado','✓ Result saved'),'tdr-campaign-saved'));
 root.append(race,line);return root;
}
