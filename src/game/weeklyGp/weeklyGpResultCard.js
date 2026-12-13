import {getLanguage} from '../i18n/index.js';
import {resultPortrait} from '../ui/raceResultsPresentation.js';
import {formatRaceResultGap,formatRaceResultTime} from '../ui/raceResultTime.js';
import './weeklyGpResultCard.css';

export function weeklyGpResultCard(report,driverName){
 const {player,winner,runnerUp,standings}=report??{};
 if(!player||!winner||!runnerUp)return null;
 const en=getLanguage()==='en',t=(es,enText)=>en?enText:es;
 const element=(tag,cls='',text='')=>{
  const node=document.createElement(tag);node.className=cls;node.textContent=text;return node;
 };
 const winning=player.rank===1;
 const card=element('section','tdr-gp-receipt');
 card.dataset.won=String(winning);
 const own=element('div','tdr-gp-receipt-own');
 const ordinal=element('strong','','P'+player.rank);
 const position=element('div');
 position.append(element('small','',t('TU PUESTO EN META','YOUR FINISH POSITION')),
  ordinal,element('span','',' / '+standings.length));
 const elapsed=element('div','tdr-gp-receipt-clock');
 elapsed.append(element('small','',t('TIEMPO TOTAL','TOTAL TIME')),
  element('time','',formatRaceResultTime(player.ms)));
 own.append(position,elapsed);
 const win=element('div','tdr-gp-receipt-winner');
 const human=winner.id==='human',name=driverName(winner.id);
 const line=element('div');
 line.append(element('small','',t('GANADOR','WINNER')),element('strong','',name));
 const gap=winning?runnerUp.gap:player.gap;
 const delta=gap===0?t('Mismo crono · decide el orden oficial','Same time · official order decides'):
  winning?t('Victoria por ','Winning margin ')+formatRaceResultGap(gap).slice(1):
   formatRaceResultGap(gap)+t(' al ganador',' to the winner');
 win.append(resultPortrait({human,name,aiId:human?null:winner.id}),line,element('span','tdr-gp-receipt-gap',delta));
 card.append(own,win);return card;
}
