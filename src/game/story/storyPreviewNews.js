import {GP_RACE_LAPS} from '../weeklyGp/weeklyGpState.js';
import {formatRaceResultTime} from '../ui/raceResultTime.js';
import {STORY_EVENTS,STORY_SEASON_LENGTH,storyRound} from './storyState.js';
import {storyCircuitQualifying} from './storyCircuitWeekend.js';
import {pendingStorySeasonFinale,storySeasonFinale} from './storyLeague.js';

export function storyPreviewJournal(s,limit=36){
 const current=storyRound(s), live=storyCircuitQualifying(s);
 const archive=s.results.slice(-limit);
 const seasons=new Map(archive.filter(r=>r.slot===0).map(r=>[r.season,r.track]));
 if(current.playable&&!pendingStorySeasonFinale(s)&&!seasons.has(current.season))
  seasons.set(current.season,current.slot===0?current.key:STORY_EVENTS[(3*(current.season-1))%STORY_SEASON_LENGTH].key);
 const openings=[...seasons].map(([season,track])=>({kind:'opening',event:(season-1)*STORY_SEASON_LENGTH+1,season,slot:1,track}));
 const qualifying=archive.filter(r=>Array.isArray(r.facts?.grid)).map(r=>({
  kind:'qualifying',event:r.event+1,season:r.season,slot:r.slot+1,track:r.track
 }));
 if(live)qualifying.push({kind:'qualifying',event:s.eventNumber+1,season:current.season,slot:current.slot+1,track:current.key,live:true});
 return [...openings,...qualifying];
}

export function storyPreviewNews(s,entry,{venue,language='es'}){
 const t=(es,en)=>language==='en'?en:es;
 const gap=ms=>new Intl.NumberFormat(language==='en'?'en':'es-ES',{minimumFractionDigits:3,maximumFractionDigits:3}).format(ms/1000)+' s';
 if(entry.kind==='opening'){
  const last=entry.season>1?storySeasonFinale(s,entry.season-1):null;
  const champions=last?.podium.filter(p=>p.rank===1)??[];
  const opener=STORY_EVENTS.find(r=>r.key===entry.track);
  const names=champions.map(p=>p.name).join(t(' y ',' and '));
  return {
   headline:t('Bandera verde para la temporada '+entry.season,'Green flag for season '+entry.season),
   lead:t(venue+' abre un campeonato de '+STORY_SEASON_LENGTH+' pruebas entre circuitos y tramos de rally.',
     venue+' opens a '+STORY_SEASON_LENGTH+'-round championship spanning circuits and rally stages.'),
   paragraphs:[
    champions.length===1?t(names+' llega como campeón de la última temporada, con '+champions[0].points+' puntos. Todos vuelven a cero en la clasificación del campeonato.',
     names+' took last season’s title with '+champions[0].points+' points. Everyone starts from zero in the championship standings.'):
    champions.length>1?t(names+' compartieron el título con '+champions[0].points+' puntos. El campeonato vuelve a empezar de cero.',
     names+' shared the title with '+champions[0].points+' points. The championship starts again from zero.'):
    t('La clasificación arranca con todos a cero. Las primeras posiciones del campeonato se decidirán en pista.',
      'Everyone starts on zero. The first championship standings will be decided on track.'),
    opener?.kind==='rally'?t('El primer reto es contra el cronómetro: salidas escalonadas y cada segundo cuenta hasta la meta.',
      'The first test is against the clock: staggered starts and every second counts to the finish.'):
    t('La primera batalla será por la pole. La clasificación decidirá la parrilla antes del Gran Premio a '+GP_RACE_LAPS+' vueltas.',
      'The first battle is for pole. Qualifying sets the grid for the '+GP_RACE_LAPS+'-lap Grand Prix.')
   ]
  };
 }
 const result=s.results.find(r=>r.event+1===entry.event);
 const official=entry.live?storyCircuitQualifying(s):result?.facts?.grid;
 const names=new Map((entry.live?[s.human,...s.grid]:result?.rows??[]).map(p=>[p.id,p.name]));
 const rows=official?.map((row,i)=>({...row,name:names.get(row.id),rank:i+1}));
 if(!rows||rows.length<2||rows.some(r=>!r.name||!Number.isSafeInteger(r.lapMs)))return null;
 const [pole,second,third]=rows,player=rows.find(p=>p.id==='human');
 if(!player)return null;
 const margin=second.lapMs-pole.lapMs,equal=margin===0;
 const front=equal?t(second.name+' marcó el mismo tiempo y figura segundo en la parrilla oficial.',
  second.name+' set the same time and is second on the official grid.'):
  t(second.name+' se quedó a '+gap(margin)+' de la pole.',second.name+' missed pole by '+gap(margin)+'.');
 return {
  headline:t(pole.name+' firma la pole en '+venue,pole.name+' takes pole at '+venue),
  lead:t('Con '+formatRaceResultTime(pole.lapMs)+', '+pole.name+' encabeza la parrilla. '+front,
   pole.name+' leads the grid with '+formatRaceResultTime(pole.lapMs)+'. '+front),
  paragraphs:[
   ...(third?[t(third.name+' abre la segunda fila con '+formatRaceResultTime(third.lapMs)+'; los tres primeros quedaron en '+gap(third.lapMs-pole.lapMs)+'.',
    third.name+' starts on row two with '+formatRaceResultTime(third.lapMs)+'; the top three were split by '+gap(third.lapMs-pole.lapMs)+'.')]:[]),
   player.rank===1?t(pole.name+' tiene pista libre en la salida. El Gran Premio se decide a '+GP_RACE_LAPS+' vueltas, no a una.',
    pole.name+' has clear track at the start. The Grand Prix is decided over '+GP_RACE_LAPS+' laps, not one.'):
   t(player.name+' saldrá P'+player.rank+' con '+formatRaceResultTime(player.lapMs)+' ('+gap(player.lapMs-pole.lapMs)+' de diferencia con la pole). El Gran Premio se decide a '+GP_RACE_LAPS+' vueltas.',
    player.name+' starts P'+player.rank+' with '+formatRaceResultTime(player.lapMs)+' ('+gap(player.lapMs-pole.lapMs)+' off pole). The Grand Prix is decided over '+GP_RACE_LAPS+' laps.')
  ],
  podium:rows.slice(0,3).map(p=>({rank:p.rank,name:p.name,time:formatRaceResultTime(p.lapMs)}))
 };
}
