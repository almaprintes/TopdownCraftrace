import {clock,formatGap,rankDuel} from './duelState.js';
const BASE=import.meta.env?.BASE_URL||'/';
import './photoFinish.css';

const make=(tag,copy='',cls='')=>{
  const node=document.createElement(tag);
  node.className=cls;
  node.textContent=copy;
  return node;
};

export function mountPhotoFinish(host,entry,{trackName,actionLabel,onClose,en=false}){
  const times=rankDuel(entry);
  if(times.length!==2)return null;
  const tie=times[1].gap===0;
  const screen=make('div','','tdr-duel-sheet tdr-photo-finish');
  screen.dataset.course=entry.tracks?.[0]||'';
  screen.dataset.tie=String(tie);
  screen.setAttribute('role','dialog');
  screen.setAttribute('aria-modal','true');
  screen.setAttribute('aria-label',en?'Photo finish: pass-and-play results':'Foto finish: resultado del duelo por turnos');

  const page=make('section','','tdr-photo-page');
  const top=make('header','','tdr-photo-top');
  const brand=make('div','','tdr-photo-brand');
  const logo=make('img');logo.src=BASE+'assets/logo.webp';logo.alt='';
  brand.append(logo,make('span',en?'PHOTO FINISH':'FOTO FINISH'));
  top.append(brand,make('span',trackName,'tdr-photo-course'));

  const stage=make('div','','tdr-photo-stage');
  const road=make('div','','tdr-photo-road');
  road.setAttribute('aria-hidden','true');
  road.append(make('i','','tdr-photo-checkers'));
  const hero=make('div','','tdr-photo-hero');
  hero.append(make('p',tie?(en?'SAME TIME':'MISMO TIEMPO'):(en?'FINISH MARGIN':'MARGEN EN META')),
    make('h1',tie?(en?'Tie':'Empate'):formatGap(times[1].gap,en?'en':'es')));
  const pilots=make('ol','','tdr-photo-pilots');
  pilots.setAttribute('aria-label',en?'Driver times':'Tiempos de los pilotos');
  times.forEach((p,i)=>{
    const car=make('img','','tdr-photo-car');
    car.alt='';car.src=BASE+'assets/skins/skin_helix_spark.webp';car.width=256;car.height=512;car.decoding='async';
    car.dataset.lane=String(i);
    road.append(car);
    const panel=make('li','','tdr-photo-pilot');
    const text=make('div','','tdr-photo-ident');
    text.append(make('span',tie?(en?'TIE':'EMPATE'):i===0?(en?'WINNER':'GANADOR'):(en?'2ND PLACE':'2.º PUESTO')),make('strong',p.name));
    const time=make('time',clock(p.time));time.dateTime='PT'+(p.time/1000).toFixed(3)+'S';
    panel.append(text,time);pilots.append(panel);
  });
  stage.append(road,hero);
  const foot=make('footer','','tdr-photo-foot');
  foot.append(make('p',en?'Pass-and-play · Finish illustration':'Duelo por turnos · Recreación de meta'));
  const go=make('button',actionLabel,'tdr-photo-go');go.type='button';
  go.addEventListener('click',()=>{screen.remove();onClose?.();},{once:true});
  foot.append(go);
  page.append(top,stage,pilots,foot);
  screen.append(page);host.append(screen);go.focus({preventScroll:true});
  return screen;
}
