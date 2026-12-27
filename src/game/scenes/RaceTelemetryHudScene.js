import {isStoryCircuitCamera} from '../story/storyCircuitCamera.js';
import { RaceScene as CurrentRaceScene } from './RaceMobilePerformanceScene.js';
import { mountRaceInstrumentHud, updateRaceInstrumentHud, destroyRaceInstrumentHud } from '../ui/raceInstrumentHud.js';
import { mountRallyPacenoteGuide, updateRallyPacenoteGuide, wantsStageDeviceGuide } from '../ui/rallyPacenoteGuide.js';
import {mountMandatoryStageTurnNotice,updateMandatoryStageTurnNotice} from '../ui/mandatoryStageTurnNotice.js';
import { mountRaceDevFrameDiagnostics } from '../dev/iosRaceFrameDiagnostics.js';
import { setDevRaceTextRenderMode } from '../ui/htmlTextRuntime.js';

function safeDestroy(obj){if(!obj)return;try{obj.destroy?.(true);}catch{}}
function isIOSDevice(){try{return /iPad|iPhone|iPod/.test(navigator.userAgent)||((navigator.platform==='MacIntel')&&navigator.maxTouchPoints>1);}catch{return false;}}

function retireLegacyRaceUi(scene){
  scene._updateGrowthDiag=()=>{};
  scene._growthDiagAccum=0;
  scene._growthDiagLast='';
  for(const key of ['raceInfoHud','competitionHud','minimapSportFrame','_perfDiagText','_renderPerfText','_isoText','_diagText','_touchDbg','_dbgText','_lapBreakdownText','_growthDiagText','_bufferDiagText','_rendererDiagText','devBox','devTitle','devInfo','devBtnMap','devTuneBtn','_simpleRaceTop','_simpleRaceBottom']){
    safeDestroy(scene[key]);
    scene[key]=null;
  }
  scene._updateRaceInfoHud=()=>{};
  scene._pinRaceInfoHud=()=>{};
  scene._buildRaceInfoHud=()=>{};
  scene._syncCompetitionHud=()=>{};
  scene._pinCompetitionHud=()=>{};
  scene._pinMinimapSportFrame=()=>{};
  scene._layoutMinimapSportFrame=()=>{};
  scene._centerMinimapInsideSportFrame=()=>{};
  scene._hideRaceDebugOnly=()=>{};
  scene._dbgSet=()=>{};
  scene._perfDiagEnabled=false;
  scene._renderPerfEnabled=false;
  scene._isoModes=null;
  scene._lapBreakdown=null;
  try{scene._perfStats?.clear?.();}catch{}
}

export class RaceScene extends CurrentRaceScene {
  create(data){
    const result=super.create(data);
    if(isIOSDevice()&&this.carBody&&!isStoryCircuitCamera(this)){
      try{
        const cam=this.cameras?.main;
        cam?.stopFollow?.();
        cam?.centerOn?.(this.carBody.x,this.carBody.y);
        cam?.startFollow?.(this.carBody,true,1,1);
        if(cam)cam.roundPixels=false;
      }catch{}
    }

    retireLegacyRaceUi(this);
    mountRaceInstrumentHud(this);
    this._rallyPacenoteGuide=mountRallyPacenoteGuide(this);
    // On iPhone, run the advisory layer from the Scene event as well as the
    // outer frame fallback. This catches alternate wrapper update paths and
    // never depends on a Phaser world draw or the normal HUD text renderer.
    this._rallyDeviceFrame=null;
    if(wantsStageDeviceGuide(this)){
      const tick=time=>{
        if(this._rallyDeviceFrame===time)return;
        this._rallyDeviceFrame=time;
        if(!this._rallyPacenoteGuide)this._rallyPacenoteGuide=mountRallyPacenoteGuide(this);
        updateRallyPacenoteGuide(this);
      };
      this._rallyDeviceTick=tick;
      this.events.on('update',tick);
      this.events.once('shutdown',()=>{this.events.off('update',tick);this._rallyDeviceTick=null;});
    }else this._rallyDeviceTick=null;
    this._mandatoryStageTurnShowing=false;
    this._mandatoryStageTurnNotice=mountMandatoryStageTurnNotice(this);
    updateRaceInstrumentHud(this,100);
    // DEV iPhone: run live-race Phaser text without the independent HTML RAF.
    // This is a reversible A/B mode; all non-race scenes remain unchanged.
    if(isIOSDevice()&&!this._tdrEmbeddedReplay&&!this.statsEmbeddedReplay)
      setDevRaceTextRenderMode(this,true);
    mountRaceDevFrameDiagnostics(this);
    this.events?.once?.('shutdown',()=>destroyRaceInstrumentHud(this));
    this.events?.once?.('destroy',()=>destroyRaceInstrumentHud(this));
    return result;
  }

  update(time,delta){
    const result=super.update(time,delta);
    this._mandatoryStageTurnShowing=updateMandatoryStageTurnNotice(this);
    if(this._rallyDeviceTick)this._rallyDeviceTick(time);
    else updateRallyPacenoteGuide(this);
    if(!this._tdrDiagnosticHudOff)updateRaceInstrumentHud(this,delta);
    return result;
  }
}
