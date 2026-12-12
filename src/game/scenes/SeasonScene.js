import {profileReturn} from '../navigation/gameNavigation.js';
import Phaser from 'phaser';
import {observeAppHeader,appBackLabel,refreshAppWallets} from '../ui/TdrAppHeader.js';
import {loadGarage} from '../garage/garageStore.js';
import {playDomCoinRewardFlight,animateDomCoinBalance,primeCoinRewardSound} from '../ui/coinRewardFlight.js';
import { getCurrentRaceEvent, claimCurrentRaceEvent, RACE_EVENTS } from '../events/raceEvents.js';
import { getLanguage, t } from '../i18n/index.js';
import { INDUCTION_SEASON, seasonText } from '../seasons/seasonCatalog.js';
import { CUPER_SEASON } from '../seasons/cuperCampaign.js';
import campaignInductionRoad from '../../../assets/season/campaign_roads/campaign_induction_road_6000x500.webp';

const BASE=import.meta.env.BASE_URL||'/';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot',"'":'&#39;'}[ch]));
const MATERIAL_ART={scrap:'chatarra.webp',alloy:'aleacion.webp',rubber:'goma.webp',compound:'compuesto.webp',disc:'disco_metalico.webp',spring:'muelle.webp',gear:'engranaje.webp',ecu:'electronica.webp'};
const MATERIAL_NAMES={scrap:{es:'Chatarra',en:'Scrap'},alloy:{es:'Aleación',en:'Alloy'},rubber:{es:'Goma',en:'Rubber'},compound:{es:'Compuesto',en:'Compound'},disc:{es:'Disco',en:'Disc'},spring:{es:'Muelle',en:'Spring'},gear:{es:'Engranaje',en:'Gear'},ecu:{es:'Electrónica',en:'Electronics'}};

export class SeasonScene extends Phaser.Scene {
  constructor(){super('season');this._claimInFlight=false;}
  create(data){this._raceControlReturn=data?.returnRaceControl||null;this.cameras.main.setBackgroundColor('#061019');this._selectedStage=null;this._mount();this.events.once('shutdown',()=>this._unmount());}
  _backFromSeason(){
    const ctx=this._raceControlReturn;
    if(ctx)return this.scene.start('StatsScene',{reopenRaceControl:true,
      onlineFromLobby:ctx.onlineFromLobby===true,raceControlTrackId:ctx.raceControlTrackId,
      liveTrackId:ctx.liveTrackId,liveCarId:ctx.liveCarId,...profileReturn(ctx)});
    return this.scene.start('menu');
  }
  _unmount(){try{this._root?.dispatchEvent(new Event('tdr:season-closed'));}catch{}this._appHeaderDispose?.();this._appHeaderDispose=null;try{this._root?.remove();}catch{}this._root=null;document.getElementById('tdr-season-dom-style')?.remove?.();}
  _mount(){
    this._unmount();const style=document.createElement('style');style.id='tdr-season-dom-style';style.textContent=`
#tdr-season-dom{position:fixed;inset:0;z-index:25000;background:#061019;color:#fff;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;overflow:hidden;user-select:none;-webkit-user-select:none}#tdr-season-dom *{box-sizing:border-box}#tdr-season-dom button{font:inherit;color:inherit}.s-head{height:54px;display:grid;grid-template-columns:82px minmax(0,1fr) 250px;align-items:center;gap:14px;padding:0 20px;background:#0a1b28;border-top:3px solid #d8a73a;border-bottom:1px solid rgba(53,207,255,.45)}.s-back{height:32px;border:1px solid #5b7284;background:#0e1d2a;border-radius:4px;font-size:8px;font-weight:900;line-height:1;display:flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap;padding:0 6px;overflow:hidden}.s-title{font-size:19px;font-weight:1000}.s-sub{font-size:7px;color:#8fa4b5}.s-total{display:grid;grid-template-columns:auto 1fr;gap:10px;align-items:center}.s-count{font-size:11px;font-weight:1000;color:#f0c65a}.s-bar{height:8px;background:#142532}.s-bar>i{display:block;height:100%;background:#35cfff}.season-main{position:relative;height:calc(100% - 54px);overflow:hidden;display:grid;grid-template-rows:352px 116px;row-gap:6px;padding:8px 0 10px}.route-scroll{position:relative;min-height:0;overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch;background:#10261f}.route-inner{position:relative;height:100%;min-width:max-content;display:grid;grid-template-columns:repeat(14,clamp(225px,23vw,270px));column-gap:clamp(36px,4.7vw,68px);padding:0 50vw;align-items:start}.route-scenery{position:absolute;left:0;right:0;top:0;height:100%;pointer-events:none;z-index:0;background-image:url("${campaignInductionRoad}");background-repeat:no-repeat;background-position:center center;background-size:100% 100%;filter:saturate(.94) brightness(.78)}.route-scenery:after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(6,16,25,.16),transparent 24%,transparent 78%,rgba(6,16,25,.18));pointer-events:none}.campaign-road{position:absolute;left:0;right:0;top:242px;height:108px;width:100%;overflow:visible;pointer-events:none;z-index:1}.campaign-road .shoulder{fill:none;stroke:#88949b;stroke-width:38;stroke-linecap:round;stroke-linejoin:round}.campaign-road .asphalt{fill:none;stroke:#252b2f;stroke-width:32;stroke-linecap:round;stroke-linejoin:round}.campaign-road .edge{fill:none;stroke:#d7dde0;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;opacity:.9}.campaign-road .centre{fill:none;stroke:#e8c84d;stroke-width:2.2;stroke-dasharray:15 13;stroke-linecap:round;opacity:.9}.campaign-road .road-upgrade{fill:none;stroke-linecap:round;stroke-linejoin:round}.campaign-road .local{stroke:#313639;stroke-width:25}.campaign-road .regional{stroke:#292f33;stroke-width:30}.campaign-road .fast{stroke:#23292d;stroke-width:36}.campaign-road .motorway{stroke:#1d2327;stroke-width:44}.campaign-road .lane{fill:none;stroke:#f1f3f4;stroke-width:1.8;stroke-dasharray:12 10;opacity:.9}.campaign-road .guard{fill:none;stroke:#9ba8af;stroke-width:2.2;opacity:.9}.campaign-road .dirt{fill:none;stroke:#72543b;stroke-width:49;stroke-linecap:round;opacity:.95}.campaign-road .rough{fill:none;stroke:#6b6f6a;stroke-width:35;stroke-linecap:round}.campaign-road .local-edge{fill:none;stroke:#c9c9bd;stroke-width:2;opacity:.72}.campaign-road .motor-edge{fill:none;stroke:#eef2f3;stroke-width:2.4}.campaign-road .motor-centre{fill:none;stroke:#fff;stroke-width:1.8;stroke-dasharray:9 8;opacity:.92}.mission-slip{position:absolute;left:50%;top:270px;transform:translateX(-50%);width:46px;height:38px;z-index:1;pointer-events:none}.mission-slip:before{content:'';position:absolute;left:4px;right:4px;top:0;height:38px;background:#252b2f;border-left:3px solid #88949b;border-right:3px solid #88949b;border-radius:0 0 16px 16px;clip-path:polygon(18% 0,82% 0,100% 100%,0 100%)}.mission-slip:after{content:'';position:absolute;left:22px;top:4px;height:25px;border-left:2px dashed #d7dde0;opacity:.85}.stage-node[data-road-tier="track"] .mission-slip{opacity:.82;filter:saturate(.55) sepia(.25)}.stage-node[data-road-tier="track"] .mission-slip:before{background:#5c5146;border-color:#8c765f}.stage-node[data-road-tier="local"] .mission-slip:before{background:#343638}.stage-node[data-road-tier="road"] .mission-slip:before{background:#292d30;border-color:#a2a9ad}.stage-node[data-road-tier="fast"] .mission-slip:before{background:#22282c;border-color:#c3cbd0}.stage-node[data-road-tier="local"] .mission-slip{width:48px}.stage-node[data-road-tier="road"] .mission-slip{width:52px}.stage-node[data-road-tier="fast"] .mission-slip{width:56px}.stage-node[data-road-tier="motorway"] .mission-slip{width:62px}.stage-node[data-road-tier="motorway"] .mission-slip:before{border-left-width:4px;border-right-width:4px;background:#1d2327}.stage-node{position:relative;z-index:2;width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding:8px 0 0;border:0;background:transparent}.free-node{grid-row:1}.locked{opacity:.64}.reward-card{position:relative;width:clamp(205px,21.5vw,245px);height:clamp(258px,27vw,308px);display:flex;align-items:center;justify-content:center;background-position:center;background-repeat:no-repeat;background-size:100% 100%;flex:0 0 auto}.reward-card:before{content:'';position:absolute;inset:7% 8% 8%;background:rgba(5,14,21,.72);clip-path:polygon(10% 0,90% 0,100% 9%,100% 91%,90% 100%,10% 100%,0 91%,0 9%);pointer-events:none}.reward-card .node-art{position:relative;z-index:1}.reward-card.blue{background-image:url("${BASE}assets/season/reward_cards/free_blue.svg")}.reward-card.green{background-image:url("${BASE}assets/season/reward_cards/free_green.svg")}.reward-card.purple{background-image:url("${BASE}assets/season/reward_cards/free_purple.svg")}.reward-card.gold{background-image:url("${BASE}assets/season/reward_cards/free_gold.svg")}.reward-card-kicker{position:absolute;top:10%;font-size:13px;font-weight:1000}.node-art{height:67%;width:87%;margin-top:10%;display:flex;align-items:center;justify-content:center}.node-loot{position:relative;width:72%;height:88%;display:grid;place-items:center}.node-loot.car{width:100%;height:100%}.node-loot img{max-width:100%;max-height:92%;object-fit:contain;filter:drop-shadow(0 8px 7px rgba(0,0,0,.5));transition:filter .7s ease,opacity .7s ease}.mystery-car img{filter:brightness(0) drop-shadow(0 0 9px rgba(53,207,255,.42));opacity:.94}.stage-badge{position:absolute;left:50%;top:298px;transform:translate(-50%,-50%);width:40px;height:40px;display:grid;place-items:center;border-radius:50%;background:#fff;color:#15202a;font-size:10px;font-weight:1000;z-index:3}.detail-dock{position:relative;align-self:center;justify-self:center;width:min(94vw,1320px);height:106px;display:grid;grid-template-columns:1.65fr .85fr 1fr .72fr;background:rgba(7,19,29,.96);border:1px solid #587d94;border-radius:10px;overflow:hidden}.detail-cell{padding:7px 12px;border-right:1px solid rgba(255,255,255,.08);display:flex;flex-direction:column;justify-content:center;overflow:hidden}.detail-title{font-size:17px;font-weight:1000}.detail-desc{font-size:9px;color:#a9bac6;margin-top:3px}.detail-label,.detail-kicker{font-size:7px}.detail-value{font-size:11px;color:#6deaff;font-weight:1000}.detail-reward{display:flex;height:46px;align-items:center}.loot{position:relative;width:50px;height:44px;display:grid;place-items:center}.loot.car{width:86px}.loot img{max-width:100%;max-height:44px;object-fit:contain;transition:filter .7s ease}.loot.mystery-car img{filter:brightness(0) drop-shadow(0 0 7px rgba(53,207,255,.42))}.node-qty,.loot-qty{position:absolute;right:0;bottom:0;background:#103829;border-radius:10px;padding:2px 5px;font-size:7px}.claim{height:24px;background:#174b37;border:1px solid #62ffb2;font-size:7px;font-weight:1000}.coming{font-size:7px;color:#d4ad53}.route-label{position:absolute;left:16px;z-index:8}.route-label.free{top:16%}
@media(max-height:620px){.season-main{grid-template-rows:286px 92px;row-gap:4px;padding-top:4px}.detail-dock{height:84px}.route-inner{grid-template-columns:repeat(14,clamp(185px,23vw,220px))}.stage-node{padding-top:6px}.reward-card{width:clamp(170px,21vw,205px);height:clamp(214px,26.5vw,258px)}.campaign-road{top:200px;height:92px}.mission-slip{top:222px}.stage-badge{top:248px;width:36px;height:36px}}`;
    style.textContent+=`
#tdr-season-dom .s-help-trigger{width:100%;min-height:30px;border:1px solid #68c4dc;border-radius:7px;background:#103447;color:#c4f3ff;font-size:9px;font-weight:900;cursor:pointer;padding:4px}
#tdr-season-dom .s-help-overlay{position:absolute;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(1,7,13,.88);backdrop-filter:blur(8px)}
#tdr-season-dom .s-help-panel{width:min(96vw,690px);max-height:88%;overflow-y:auto;border:1px solid #60cddc;border-radius:16px;background:#0a1c2b;padding:22px;color:#fff;box-shadow:0 20px 50px #000}
#tdr-season-dom .s-help-panel h2{font-size:20px;margin:0 0 14px;color:#bdeeff}
#tdr-season-dom .s-help-panel p{font-size:14px;line-height:1.65;white-space:pre-line;margin:10px 0 22px}
#tdr-season-dom .s-help-actions{display:flex;gap:12px;flex-wrap:wrap}
#tdr-season-dom .s-help-actions button{min-height:42px;flex:1;border:1px solid #5bbacf;background:#16374b;border-radius:9px;font-weight:850}
#tdr-season-dom .s-gate{margin:5vh auto 0;max-width:660px;width:92%;padding:30px 24px;text-align:center;border:1px solid #b89a53;border-radius:22px;background:linear-gradient(130deg,#172332,#091521)}
#tdr-season-dom .s-gate h1{font-size:clamp(22px,5vw,34px);color:#f1cf77}
#tdr-season-dom .s-gate strong{display:block;font-size:clamp(28px,6vw,46px);color:#fff;font-variant-numeric:tabular-nums;margin:18px auto}
#tdr-season-dom .s-gate-meter{height:14px;background:#233342;border-radius:14px;overflow:hidden}
#tdr-season-dom .s-gate-meter i{display:block;height:100%;background:linear-gradient(90deg,#36d6ea,#f6d178)}
#tdr-season-dom .s-gate p{font-size:13px;line-height:1.55;color:#d0dbe2}
#tdr-season-dom .detail-cell:last-child{gap:7px}
`;document.head.appendChild(style);const root=document.createElement('div');root.id='tdr-season-dom';this._root=root;document.body.appendChild(root);this._appHeaderDispose=observeAppHeader(root,'.s-head');this._renderDom();}
  _localizedDef(def,lang){if(!def)return null;const title=def.titleKey?t(def.titleKey):(def.title?.[lang]||def.title?.es||def.id),description=def.descriptionKey?t(def.descriptionKey):(def.description?.[lang]||def.description?.es||''),label=def.objective?.labelKey?t(def.objective.labelKey):(def.objective?.label?.[lang]||def.objective?.label?.es||'');return {...def,title,description,objective:{...def.objective,label}};}
  _rewardItems(reward){if(reward?.skin){const skin=reward.skin;return [{type:'car',qty:1,name:skin.name,src:`${BASE}${String(skin.image||'').replace(/^\//,'')}`}];}if(reward?.car?.id){const car=reward.car;return [{type:'car',qty:1,name:car.name,src:`${BASE}${String(car.image||'').replace(/^\//,'')}`}];}const items=[];const coins=Math.max(0,Number(reward?.coins)||0);if(coins)items.push({type:'coin',qty:coins,src:`${BASE}assets/store/coins_2500.webp`});for(const [id,nRaw] of Object.entries(reward?.items||{})){const n=Math.max(0,Number(nRaw)||0),file=MATERIAL_ART[id];if(n&&file)items.push({type:id,qty:n,src:`${BASE}assets/crafting/materials/${file}`});}return items;}
  _rewardGallery(reward,lang,compact=false,mystery=false){return this._rewardItems(reward).map(item=>{const isCoin=item.type==='coin',isCar=item.type==='car';const name=isCar?(mystery?(lang==='en'?'Mystery car':'Coche misterioso'):(item.name?.[lang]||item.name?.es||'Car')):isCoin?(lang==='en'?'Coins':'Monedas'):(MATERIAL_NAMES[item.type]?.[lang]||item.type);const mysteryClass=isCar&&mystery?'mystery-car':'';if(compact)return `<div class="node-loot ${isCoin?'coin':''} ${isCar?'car':''} ${mysteryClass}" title="${esc(name)}"><img src="${item.src}" alt="${esc(name)}">${isCar?'':`<span class="node-qty">${isCoin?item.qty:`×${item.qty}`}</span>`}</div>`;return `<div class="loot ${isCoin?'coin':''} ${isCar?'car':''} ${mysteryClass}" title="${esc(name)}"><img src="${item.src}" alt="${esc(name)}">${isCar?'':`<span class="loot-qty">${isCoin?item.qty:`×${item.qty}`}</span>`}</div>`;}).join('');}
  _renderDom(){
    if(!this._root)return;
    const lang=getLanguage()==='en'?'en':'es',L=seasonText(lang),data=getCurrentRaceEvent();
    if(data.gated){
      const km=Math.max(0,Number(data.mileageMeters)||0)/1000,required=Number(data.requiredMeters)/1000;
      const ratio=clamp(km/Math.max(1,required),0,1);
      this._root.innerHTML=`<header class="s-head"><button class="s-back">${appBackLabel()}</button><div><div class="s-title">CROWN CUPER</div><div class="s-sub">${lang==='en'?'UNLOCK THE NEXT CAMPAIGN':'DESBLOQUEA LA SIGUIENTE TEMPORADA'}</div></div><div class="s-total"><span class="s-count">${Math.floor(km)} / ${required} KM</span><span class="s-bar"><i style="width:${ratio*100}%"></i></span></div></header><section class="s-gate"><h1>🏁 ${lang==='en'?'MASTER THE AVENIR GRIPLINE':'DOMINA EL AVENIR GRIPLINE'}</h1><p>${lang==='en'?'Induction complete! Drive 500 km in your reward car to unlock Crown Cuper. Your odometer has counted from the first movement and never resets.':'¡Inducción completada! Recorre 500 km con el Avenir Gripline para acceder a Crown Cuper. El cuentakilómetros cuenta desde el primer centímetro y nunca se reinicia.'}</p><strong>${km.toFixed(1)} / ${required} km</strong><div class="s-gate-meter"><i style="width:${ratio*100}%"></i></div><p>${lang==='en'?'You already have the Gripline in your garage.':'Ya tienes el Gripline en tu garaje. Selecciónalo y continúa conduciendo.'}</p><button class="s-help-trigger s-gate-go">${lang==='en'?'GO TO GARAGE':'IR AL GARAJE'}</button></section>`;
      this._root.querySelector('.s-back')?.addEventListener('click',()=>this._backFromSeason());
      this._root.querySelector('.s-gate-go')?.addEventListener('click',()=>this.scene.start('GarageScene',{mode:'player'}));
      return;
    }
    const campaign=data.family==='cuper'?CUPER_SEASON:INDUCTION_SEASON;
    if(this._seasonFamily!==data.family){this._seasonFamily=data.family;this._selectedStage=null;}
    const stages=campaign.stages,definitions=data.definitions||RACE_EVENTS;
    const index=data.finished?stages.length:Math.max(0,Number(data.index)||0),current=Math.min(stages.length-1,index);
    if(this._selectedStage===null)this._selectedStage=current;
    this._selectedStage=clamp(Number(this._selectedStage)||0,0,stages.length-1);
    const selected=this._selectedStage,activeProgress=data.progress;
    const activeRatio=data.finished?1:clamp((Number(activeProgress?.value)||0)/Math.max(1,Number(activeProgress?.target)||1),0,1);
    const totalRatio=data.finished?1:clamp((index+activeRatio)/stages.length,0,1);
    const nodes=stages.map((stage,i)=>{
      const def=this._localizedDef(definitions.find(x=>x.id===stage.id),lang);
      const done=data.finished||i<index,active=!data.finished&&i===index,locked=!done&&!active;
      const classes=`${done?'done':''} ${active?'current':''} ${locked?'locked':''} ${selected===i?'selected':''}`;
      const tier=i>=12?'gold':i>=8?'purple':i>=4?'green':'blue';
      const special=Boolean(def?.reward?.car?.id||def?.reward?.skin),mystery=special&&!done;
      return `<button class="stage-node free-node ${classes}" type="button" data-stage="${i}" data-road-tier="${i<3?'track':i<6?'local':i<9?'road':i<12?'fast':'motorway'}" style="grid-column:${i+1}"><span class="reward-card ${tier} ${special?'car-reward':''}"><span class="node-art">${this._rewardGallery(def?.reward,lang,true,mystery)}</span></span><span class="stage-badge">${String(i+1).padStart(2,'0')}</span></button>`;
    }).join('');
    const stage=stages[selected],def=this._localizedDef(definitions.find(x=>x.id===stage.id),lang);
    const selectedDone=data.finished||selected<index,selectedActive=!data.finished&&selected===index,selectedLocked=!selectedDone&&!selectedActive;
    const mystery=Boolean(def?.reward?.car?.id||def?.reward?.skin)&&!selectedDone;
    const progress=selectedActive?data.progress:(selectedDone?{value:def?.objective?.target||1,target:def?.objective?.target||1}:{value:0,target:def?.objective?.target||1});
    const status=selectedDone?L.complete:selectedActive?L.current:L.locked;
    const rewardHtml=this._rewardGallery(def?.reward,lang,false,mystery);
    const title=data.family==='cuper'?CUPER_SEASON.title[lang]:L.induction;
    const subtitle=data.family==='cuper'?CUPER_SEASON.subtitle[lang]:L.subtitle;
    const help=def?.help?.[lang]||def?.help?.es||'';
    const claim=selectedActive&&data.progress?.complete?`<button class="claim">${lang==='en'?'CLAIM':'RECLAMAR'}</button>`:
      selectedLocked?`<div class="coming">🔒 ${L.locked}</div>`:`<div class="coming">${status}</div>`;
    this._root.innerHTML=`<header class="s-head"><button class="s-back">${appBackLabel()}</button><div><div class="s-title">${esc(title)}</div><div class="s-sub">${esc(subtitle)}</div></div><div class="s-total"><span class="s-count">${index} / ${stages.length}</span><span class="s-bar"><i style="width:${totalRatio*100}%"></i></span></div></header><main class="season-main"><div class="route-scroll"><div class="route-inner"><div class="route-scenery"></div>${nodes}</div></div><section class="detail-dock"><div class="detail-cell"><span class="detail-kicker">${L.stage} ${selected+1} · ${status}</span><strong class="detail-title">${esc(def?.title||stage?.[lang]||'')}</strong><span class="detail-desc">${esc(def?.description||'')}</span></div><div class="detail-cell"><span class="detail-label">${lang==='en'?'PROGRESS':'PROGRESO'}</span><strong class="detail-value">${progress?.value||0} / ${progress?.target||1}</strong><span class="s-bar"><i style="width:${clamp((progress?.value||0)/Math.max(1,progress?.target||1),0,1)*100}%"></i></span></div><div class="detail-cell"><span class="detail-label">${lang==='en'?'REWARD':'RECOMPENSA'}</span><div class="detail-reward">${rewardHtml}</div></div><div class="detail-cell">${claim}${help?`<button class="s-help-trigger" type="button">${lang==='en'?'HOW TO':'¿CÓMO SE HACE?'}</button>`:''}</div></section></main>`;
    this._root.querySelector('.s-back')?.addEventListener('click',()=>this._backFromSeason());
    this._root.querySelectorAll('.stage-node').forEach(node=>node.addEventListener('click',()=>{
      if(this._claimInFlight)return;this._selectedStage=Number(node.dataset.stage)||0;this._renderDom();
    }));
    this._root.querySelector('.claim')?.addEventListener('click',()=>this._claimSeasonReward());
    this._root.querySelector('.s-help-trigger')?.addEventListener('click',()=>{
      const overlay=document.createElement('div');overlay.className='s-help-overlay';
      overlay.innerHTML=`<section class="s-help-panel" role="dialog" aria-modal="true"><h2>${esc(def?.title||'')}</h2><p>${esc(help)}</p><div class="s-help-actions"><button class="s-help-close">${lang==='en'?'CLOSE':'CERRAR'}</button><button class="s-help-go">${lang==='en'?'GO TO LOBBY':'IR AL LOBBY'}</button></div></section>`;
      overlay.querySelector('.s-help-close')?.addEventListener('click',()=>overlay.remove());
      overlay.querySelector('.s-help-go')?.addEventListener('click',()=>this.scene.start('menu'));
      overlay.addEventListener('click',e=>{if(e.target===overlay)overlay.remove()});
      this._root.appendChild(overlay);
    });
  }
  async _claimSeasonReward(){
    const root=this._root,button=root?.querySelector('.claim');
    if(this._claimInFlight||!root?.isConnected||!button||button.disabled)return;
    this._claimInFlight=true;button.disabled=true;
    // The clicked stage stays mounted until the flight lands. Currency is
    // persisted immediately by claimCurrentRaceEvent, not by this effect.
    const source=root.querySelector('.detail-reward .loot.coin img')||
      root.querySelector('.stage-node.active .node-loot.coin img');
    const before=Math.max(0,Math.floor(Number(loadGarage().coins)||0));
    if(source)primeCoinRewardSound(this);
    root.dataset.tdrWalletPending='1';
    try{
      const result=claimCurrentRaceEvent();
      if(!result?.ok){
        if(result?.reason==='storage-unavailable'){
          const english=getLanguage()==='en';
          window.alert(english
            ?'The reward was not confirmed on your device. No new claim was granted. Check available storage and retry; do not clear game data.'
            :'No se ha podido guardar la recompensa en este dispositivo. No se ha confirmado un nuevo cobro. Comprueba el espacio disponible y vuelve a intentarlo; no borres los datos del juego.');
        }
        return;
      }
      const amount=Math.max(0,Math.floor(Number(result.event?.reward?.coins)||0));
      if(amount>0){
        const english=getLanguage()==='en';
        try{
          await playDomCoinRewardFlight(this,{
            amount,root,card:source,english,closeEvent:'tdr:season-closed'
          });
          if(root.isConnected)await animateDomCoinBalance(root,{
            from:before,to:before+amount,english,closeEvent:'tdr:season-closed'
          });
        }catch(error){
          console.warn('[TDR season] optional coin animation failed',error);
        }
      }
    }finally{
      delete root.dataset.tdrWalletPending;
      if(root.isConnected&&this._root===root){
        refreshAppWallets(root);
        this._selectedStage=null;
        this._renderDom();
      }
      this._claimInFlight=false;
    }
  }

}