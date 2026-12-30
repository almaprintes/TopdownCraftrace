// DEV Race Control. A single records browser for circuits and rally stages.
import { StatsScene as PreviousStatsScene } from './StatsTesterExchangeScene.js';
import { getLanguage } from '../i18n/index.js';
import { mountRaceControlHub } from '../ui/raceControlHub.js';
import { mountRaceControlDirectory } from '../ui/raceControlDirectory.js';
import { mountRaceControlRecordsRail,mountLocalRaceControlRecord } from '../ui/raceControlRecordsBrowser.js';
import { raceControlRecordCatalog,selectRaceControlRecord } from '../stats/raceControlRecordCatalog.js';
import { readPersonalCircuitRecords } from '../stats/localRaceRecords.js';
import { readRallyStageBests,rallyStageEdition } from '../stats/rallyStageRecords.js';
import { TRACK_REGISTRY } from '../tracks/trackRegistry.js';
import { isDevSelectableCircuit } from '../tracks/trackUnlocks.js';
import { getTrackPublicName } from '../tracks/trackPublicNames.js';
import { CAR_SPECS } from '../cars/carSpecs.js';
import { observeAppHeader } from '../ui/TdrAppHeader.js';
import rcRecordsCss from '../ui/raceControlRecordsBrowser.css?inline';

const legacyLiveEnabled=false; // Existing legacy rematch route remains paused.
export class StatsScene extends PreviousStatsScene {
  create(data) {
    const onlineEntry=data?.onlineFromLobby===true && data?.statsView!=='overview';
    const enterHub=onlineEntry||data?.reopenRaceControl===true;
    this._rc2Visited=enterHub||!!data?.raceControlTrackId;
    this._rc2Kind='circuit';
    this._rc2Selected={circuit:null,stage:null};
    this._rc2PreferredTrack=enterHub?String(data?.raceControlTrackId||''):null;
    this._rc2LiveCar=enterHub?String(data?.liveCarId||''):null;
    super.create(enterHub?{...data,raceControlTrackId:'',statsView:'overview'}:data);
    this._rc2HeaderDispose=observeAppHeader(this._root,'.rc2-head,.rc2-dir-header');
    this.events.once('shutdown',()=>{this._disposeRaceControlHub();this._rc2HeaderDispose?.();});
    this.events.once('destroy',()=>{this._disposeRaceControlHub();this._rc2HeaderDispose?.();});
    if(enterHub)this._showRaceControlHub();
    if(enterHub&&data?.reopenRaceControlDirectory==='events')this._showRaceControlDirectory('events');
    if(legacyLiveEnabled&&onlineEntry&&data?.live4RematchRoom?.id){
      const next=data.live4RematchRoom;
      void import('../ui/craftraceLiveV2Lobby.js').then(({openCrafRaceLiveV2Lobby})=>{
        if(!this.scene?.isActive?.()||!this._root?.isConnected)return;
        openCrafRaceLiveV2Lobby(this,{trackId:next.track_id,carId:this._rc2LiveCar||next.car_id,
          initialRoom:next,rematchExpectedHumans:data.live4RematchExpectedHumans||1});
      }).catch(error=>console.error('[LIVE 4] Could not open rematch lobby',error));
    }
  }
  _disposeRaceControlHub(){this._rc2Dispose?.();this._rc2Dispose=null;}
  // Personal Statistics has its own purpose and its own return destination.
  // The Progression lobby owns the only ordinary entrance to Race Control.
  _installBroadcastTab(){/* DEV: no duplicate Race Control button in Statistics. */}
  _showRaceControlHub(){
    if(!this._root)return;
    this._closeReplayModal?.();this._stopRaceControlReplay?.();this._disposeRaceControlHub();
    this._raceControlRenderedTrack=null;
    this._rc2Visited=true;
    this._rc2Dispose=mountRaceControlHub(this._root,{
      language:getLanguage(),
      onExit:()=>this._onlineFromLobby?this.scene.start('menu',{}):this._renderCars(),
      onAction:action=>{
        if(action==='rankings')this._renderBroadcastRecords(this._rc2Selected[this._rc2Kind]||this._rc2PreferredTrack||null);
        else if(action==='pilots'||action==='events')this._showRaceControlDirectory(action);
      }
    });
  }
  _showRaceControlDirectory(type){
    if(!this._root)return;
    this._disposeRaceControlHub();this._raceControlRenderedTrack=null;
    this._rc2Dispose=mountRaceControlDirectory(this._root,{
      type,language:getLanguage(),onBack:()=>this._showRaceControlHub(),
      onEventRace:async data=>{
        if(data.gameMode==='offline-ai'){
          if(await globalThis.__tdrWarmRaceScene?.()!==true)throw Error('Módulo de carrera no disponible');
          const module=await import('../ai/offlineFourRaceBridge.js');
          if(typeof module.attachOfflineFourRace!=='function')throw Error('Módulo IA no disponible');
        }
        if(!this._root?.querySelector('.rc2-exhibition'))return;
        this.scene.start('race',{...data,directorReturnOnlineFromLobby:this._onlineFromLobby===true});
      },
      onTrack:trackId=>this._renderBroadcastRecords(trackId)
    });
  }
  _raceControlOnlineTracks(){return this._playableTracks().filter(id=>TRACK_REGISTRY[id]?.closed===true);}
  _recordCatalog(){
    return raceControlRecordCatalog({registry:TRACK_REGISTRY,publishedIds:this._raceControlOnlineTracks(),
      devCircuit:isDevSelectableCircuit,stageEdition:rallyStageEdition,
      circuitRecords:readPersonalCircuitRecords(),stageRecords:readRallyStageBests()});
  }
  _renderBroadcastRecords(trackId=null){
    if(!this._root)return;
    this._disposeRaceControlHub();
    const catalog=this._recordCatalog();
    const rowById=[...catalog.circuits,...catalog.stages].find(row=>row.id===trackId);
    const kind=rowById?.kind||this._rc2Kind||'circuit';
    const selected=selectRaceControlRecord(catalog,kind,trackId||this._rc2Selected[kind]);
    this._rc2Kind=kind;this._rc2Selected[kind]=selected?.id||null;
    const language=getLanguage(),en=language==='en',tr=(es,eng)=>en?eng:es;
    const nameForTrack=track=>getTrackPublicName(track,language);
    const carName=id=>CAR_SPECS[id]?.name||id||'—';
    if(selected?.online){
      super._renderBroadcastRecords(selected.id);
      const pb=this._root.querySelector('.br-pb small');if(pb)pb.textContent=tr('MEJOR TIEMPO LOCAL','LOCAL PERSONAL BEST');
      const age=this._root.querySelector('.br-board-net span');const refresh=this._root.querySelector('[data-br-online]');if(age&&refresh)refresh.title=age.textContent;
      const boardLabel=this._root.querySelector('.br-board-toolbar .br-label');if(boardLabel)boardLabel.textContent=tr('CLASIFICACIÓN ONLINE','ONLINE STANDINGS');
      const trackLabel=this._root.querySelector('.br-hero-head .br-label');if(trackLabel)trackLabel.textContent=tr('CIRCUITO','CIRCUIT');
    }else{
      this._closeReplayModal?.();this._stopRaceControlReplay?.();
      this._raceControlRenderedTrack=selected?.id||null;
      this._root.innerHTML=this._shell(tr('Récords y clasificaciones','Records and standings'),tr('Volver','Back'));
      this._root.querySelector('.sh-body').innerHTML='<div class="br-shell"><div class="br-grid br-grid-online"><section class="br-panel br-circuits"></section><div class="br-main"></div></div></div>';
      mountLocalRaceControlRecord(this._root.querySelector('.br-main'),{selected,language,nameForTrack,carName});
    }
    const body=this._root.querySelector('.sh-body');
    const rail=body?.querySelector('.br-circuits');
    const title=this._root.querySelector('.sh-title');
    if(title)title.textContent=tr('Récords y clasificaciones','Records and standings');
    body?.classList.add('rc-records-body');
    body?.querySelector('.br-topline')?.remove();
    body?.querySelector('.br-foot')?.remove();
    if(rail)mountRaceControlRecordsRail(rail,{catalog,selected:selected?.id,kind,language,nameForTrack,carName,
      onSelect:id=>this._renderBroadcastRecords(id),
      onKind:next=>{if(next===this._rc2Kind)return;this._rc2Kind=next;this._renderBroadcastRecords(this._rc2Selected[next]||null);}});
    const style=document.createElement('style');style.textContent=rcRecordsCss;this._root.append(style);
    const back=this._root.querySelector('.sh-back');
    if(back){
      back.addEventListener('click',event=>{
        event.preventDefault();event.stopImmediatePropagation();
        if(this._rc2Visited)this._showRaceControlHub();else this._renderCars();
      },true);
    }
  }
  _renderCars(){this._disposeRaceControlHub();this._raceControlRenderedTrack=null;super._renderCars();}
}
