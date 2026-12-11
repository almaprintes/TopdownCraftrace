import { TRACK_REGISTRY } from '../tracks/trackRegistry.js';
import { getJinamarVenue } from '../jinamar/nativeVenueData.js';
import { JINAMAR_NATIVE_TRACK } from '../jinamar/nativeVenue.mjs';
import {hasAlternativeSkins,selectedCarSkinFile} from '../skins/carSkins.js';
import {attachCarPreviewFallback,carPreviewCandidates} from '../ui/carPreviewAssets.js';
import './duelGrid.css';

const BASE=import.meta.env?.BASE_URL||'/';
const svgNS='http://www.w3.org/2000/svg';
function node(tag,text='',cls=''){
  const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;
}
export function duelRoutePath(centerline){
  const pts=(centerline||[]).filter(p=>Number.isFinite(p?.x)&&Number.isFinite(p?.y));
  if(pts.length<2)return '';
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const p of pts){x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);}
  const scale=Math.min(118/Math.max(1,x1-x0),64/Math.max(1,y1-y0));
  const ox=(128-(x1-x0)*scale)/2,oy=(74-(y1-y0)*scale)/2;
  const step=Math.max(1,Math.floor(pts.length/160));
  return pts.filter((_,i)=>i%step===0||i===pts.length-1)
    .map((p,i)=>(i?'L':'M')+((p.x-x0)*scale+ox).toFixed(1)+' '+((p.y-y0)*scale+oy).toFixed(1)).join('');
}

export function mountDuelVenueCard({name,photo,english=false}){
  const say=(es,en)=>english?en:es;
  const root=node('section','','tdr-grid-venue');
  root.setAttribute('aria-label',say('Pista elegida y coche de serie','Selected track and stock car'));
  const picture=node('img','','tdr-grid-photo');picture.alt='';picture.decoding='async';picture.hidden=true;
  const cover=node('div','','tdr-grid-veil');
  const head=node('header','','tdr-grid-venue-head');
  const label=node('span','','tdr-grid-venue-label'),title=node('h2');
  head.append(label,title);
  const model=node('img','','tdr-grid-car');model.alt='';model.src=BASE+'assets/cars/workshop/helix_spark.webp';model.decoding='async';
  const foot=node('footer','','tdr-grid-venue-foot');
  const spec=node('div','','tdr-grid-spec');
  const carLabel=node('span',say('MISMO COCHE · SIN MEJORAS','SAME CAR · NO UPGRADES')),carName=node('strong','HÉLIX SPARK');
  spec.append(carLabel,carName);
  let stopFallback=()=>{};
  const setPracticeCar=car=>{
    root.setAttribute('aria-label',say('Pista y coche de práctica','Practice track and car'));
    carLabel.textContent=say('COCHE DE PRÁCTICA','PRACTICE CAR');
    carName.textContent=car?.name||'—';
    stopFallback();
    if(!car){model.hidden=true;model.removeAttribute('src');return;}
    const skin=hasAlternativeSkins(car.id)?selectedCarSkinFile(car.id,car,{dev:true}):null;
    const photo=skin?BASE+'assets/skins/'+encodeURIComponent(skin):BASE+'assets/cars/workshop/'+encodeURIComponent(car.id)+'.webp';
    stopFallback=attachCarPreviewFallback(model,[...new Set([photo,...carPreviewCandidates(car.id,car,BASE)])]);
  };
  const svg=document.createElementNS(svgNS,'svg');svg.classList.add('tdr-grid-map');svg.setAttribute('viewBox','0 0 128 74');svg.setAttribute('aria-hidden','true');
  const line=document.createElementNS(svgNS,'path'),edge=document.createElementNS(svgNS,'path');
  line.classList.add('tdr-grid-map-line');edge.classList.add('tdr-grid-map-edge');svg.append(edge,line);
  foot.append(spec,svg);
  root.append(picture,cover,head,model,foot);
  const update=id=>{
    root.dataset.course=id;
    title.textContent=name(id);
    const art=photo(id);
    picture.hidden=!art;
    if(art){picture.src=BASE+art;picture.onerror=()=>{picture.hidden=true;};}else picture.removeAttribute('src');
    const native=id===JINAMAR_NATIVE_TRACK;
    const track=TRACK_REGISTRY[id];
    label.textContent=native?say('JINÁMAR · DOS PASADAS','JINÁMAR · TWO PASSES'):
      track?.closed===false?say('RALLY · DE SALIDA A META','RALLY · START TO FINISH'):say('CIRCUITO · UNA VUELTA','CIRCUIT · ONE LAP');
    const path=duelRoutePath(native?getJinamarVenue()?.seats?.A?.raceCenterline:track?.raceCenterline);
    line.setAttribute('d',path);edge.setAttribute('d',path);
  };
  return {root,update,setPracticeCar};
}
