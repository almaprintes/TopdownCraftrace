import {formatRaceResultTime} from '../ui/raceResultTime.js';
import {getLanguage} from '../i18n/index.js';
import {resultAvatarUrl,resultPortrait} from '../ui/raceResultsPresentation.js';
import {normalizeStoryIdentity,STORY_LIVERIES,STORY_STYLE_IDS} from './storyIdentity.js';
import {STORY_POINTS,storyDriver} from './storyLeague.js';

export const T=(es,en)=>getLanguage()==='en'?en:es;
export const node=(tag,text='',cls='')=>{
  const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;
};
export function control(text,action,cls=''){
  const b=node('button',text,cls);b.type='button';b.onclick=action;return b;
}
const names={apex:'Apex',aurora:'Aurora',teide:'Teide',atlantic:'Atlántico',lime:'Sprint',
 dusk:'Night Run',silver:'Silverline',lava:'Lava'};
export const styleName=k=>({
 attack:T('Ataque','Attack'),smooth:T('Fluidez','Smooth'),strategic:T('Estrategia','Strategy'),
 consistent:T('Regularidad','Consistency'),preciso:T('Precisión','Precision'),constante:T('Regularidad','Consistency'),
 táctica:T('Estrategia','Strategy'),táctico:T('Estrategia','Strategy'),
 agresivo:T('Ataque','Attack'),agresiva:T('Ataque','Attack'),precisa:T('Precisión','Precision'),
 rápido:T('Velocidad','Speed'),rápida:T('Velocidad','Speed'),
 arriesgada:T('Riesgo','Risk-taking'),promesa:T('Joven promesa','Rising star')
}[k]||k);
const svgElement=(name,attrs={})=>{
 const x=document.createElementNS('http://www.w3.org/2000/svg',name);
 for(const [k,v] of Object.entries(attrs))x.setAttribute(k,v);
 return x;
};
function helmet(palette,number){
 const [lit,shade]=STORY_LIVERIES[palette]||STORY_LIVERIES.silver;
 const wrap=node('span','','tdr-story-helmet');
 const svg=svgElement('svg',{viewBox:'0 0 64 64','aria-hidden':'true',focusable:'false'});
 svg.append(svgElement('rect',{width:64,height:64,rx:9,fill:'#07121c'}));
 const path=(d,fill,stroke='#07121c',width=0)=>svgElement('path',{d,fill,stroke,'stroke-width':width,'stroke-linejoin':'round'});
 svg.append(path('M6 57L58 5V20L21 57Z',shade),path('M12 41L13 28Q15 12 32 10Q50 9 54 28L53 45L47 53H21L15 48Z',lit,'#101722',2),
   path('M17 37L24 42H52L47 53H21L15 48Z',shade),
   path('M25 25L54 25L53 38L46 42H24L19 36L20 30Z','#132332','#233a49',1.8),
   path('M26 27H49L47 30H24Z','#d4e5e9'),
   path('M27 12L37 10L32 23H25Z',shade));
 if(number){
  const n=svgElement('text',{x:35,y:50,'text-anchor':'middle',fill:'#f0f7fd','font-size':9,
   'font-family':'system-ui','font-weight':900});n.textContent=String(number);svg.append(n);
 }
 wrap.append(svg);return wrap;
}
export function storyPortrait(p){
 const id=normalizeStoryIdentity(p.identity);
 if(p.id==='human')return id.avatar==='account'&&resultAvatarUrl({human:true})?
   resultPortrait({name:p.name,human:true}):helmet(id.avatar,id.number);
 if(resultAvatarUrl({aiId:p.id}))return resultPortrait({name:p.name,aiId:p.id});
 const i=Number(p.id.split('-').at(-1))||0;
 return helmet(Object.keys(STORY_LIVERIES)[i%Object.keys(STORY_LIVERIES).length],null);
}
export function storyIdentityFields({identity,required=false,prefix='story'}={}){
 const value=normalizeStoryIdentity(identity),wrap=node('div','','tdr-story-identity');
 const field=node('fieldset','','tdr-story-choices');
 field.append(node('legend',T('Avatar del piloto','Driver avatar')));
 const choices=node('div','','tdr-story-avatar-options'),inputs=[];
 const account=Boolean(resultAvatarUrl({human:true}));
 for(const k of [...Object.keys(STORY_LIVERIES),...(account?['account']:[])]){
  const label=node('label','','tdr-story-avatar-option'),radio=node('input');radio.type='radio';radio.name=prefix+'-avatar';
  radio.value=k;radio.checked=value.avatar===k;radio.required=required;inputs.push(radio);
  label.append(radio,storyPortrait({id:'human',name:T('Mi cuenta','My account'),identity:{avatar:k}}),
   node('small',names[k]||T('Mi cuenta','My account')));choices.append(label);
 }
 field.append(choices);wrap.append(field);
 const opts=node('div','','tdr-story-identity-meta');
 const input=(labelText,example,initial,type='text')=>{
   const label=node('label',labelText),f=node('input');
   f.type=type;if(type==='number'){f.min='1';f.max='99';f.step='1';f.inputMode='numeric';}
   else f.maxLength=40;
   f.value=initial??'';f.placeholder=example;label.append(f);opts.append(label);return f;
 };
 const no=input(T('Dorsal (opcional)','Race number (optional)'),'27',value.number,'number');
 const home=input(T('Procedencia (opcional)','Hometown (optional)'),T('Ej. Tenerife','E.g. Tenerife'),value.home);
 const label=node('label',T('Estilo (opcional)','Style (optional)')),style=node('select');
 for(const k of ['',...STORY_STYLE_IDS]){const opt=node('option',k?styleName(k):T('Sin definir','Not set'));opt.value=k;style.append(opt);}
 style.value=value.style;label.append(style);opts.append(label);wrap.append(opts);
 return {element:wrap,read:()=>normalizeStoryIdentity({avatar:inputs.find(x=>x.checked)?.value,number:no.value,home:home.value,style:style.value})};
}
export function standingsUi(s,rows,openDriver,{activeCount=null}={}){
 const table=node('section','','tdr-story-board');
 const head=node('header','','tdr-story-board-head');
 head.append(node('h2',T('Clasificación','Standings')),node('span',activeCount===null?
  T('Temporada finalizada','Season complete'):activeCount+T(' pilotos activos',' active drivers')));
 table.append(head);
 if(!rows.some(p=>p.starts))table.append(node('p',T('Todos parten de cero. La primera prueba ordena la clasificación.',
   'Everyone starts at zero. The first event sets the standings.')));
 const columns=node('div','','tdr-story-rank-columns');
 columns.append(node('span','POS'),node('span',T('PILOTO','DRIVER')),node('span',T('ÚLTIMA','LAST')),node('span','PTS'));table.append(columns);
 const list=node('ol','','tdr-story-standings');
 for(const row of rows){
   const p=storyDriver(s,row.id),li=node('li');
   const name=node('span','','tdr-story-rank-driver');
   name.append(storyPortrait(p??{id:row.id,name:row.name}),node('strong',row.name));
   if(row.id==='human:'+s.human.generation)name.append(node('small',T('TÚ','YOU'),'tdr-story-you'));
   if(activeCount!==null&&!row.active)name.append(node('small',T('RETIRADO','RETIRED'),'tdr-story-retired'));
   const fields=[node('span',row.rank??'—','tdr-story-rank-place'),name,node('span',row.last?'P'+row.last:'—','tdr-story-rank-last'),node('b',row.points)];
   if(p){
    const select=control('',()=>openDriver(row.id),'tdr-story-rank-row');
    select.dataset.driver=row.id;select.setAttribute('aria-label',T('Abrir ficha de ','Open driver card for ')+row.name);
    select.append(...fields);li.append(select);
   }else{const staticRow=node('div','','tdr-story-rank-row');staticRow.append(...fields);li.append(staticRow);}
   li.dataset.active=String(row.active);list.append(li);
 }
 table.append(list);
 const rules=node('details','','tdr-story-detail');
 rules.append(node('summary',T('Sistema de puntos','Scoring')),
  node('p',T('Puntúan los 10 primeros por prueba: ','The top ten score in each event: ')+STORY_POINTS.join(' · ')),
  node('p',T('A igualdad de puntos, cuentan los mejores puestos. Los puntos se reinician cada temporada; el Elo no.',
   'Best finishes break points ties. Points reset each season; Elo does not.')));
 table.append(rules);return table;
}
export function journalUi(feed,course,openDriver,{compact=false,openReport=null,openDebut=null,openPodium=null,teaser=null,frontPage=false,pressTrackFigure=null,shareNews=null,openPreview=null,preview=null}={}){
 const has=(id,name)=>id?control(name,()=>openDriver(id),'tdr-story-link'):node('b',name);
 const list=node('ol','','tdr-story-journal');
 if(!feed.length){
  list.append(node('li',T('La parrilla ya está lista. Aquí aparecerán las noticias tras la primera prueba.',
   'The grid is ready. News will appear here after the first event.')));return list;
 }
 const featured=frontPage?(feed.find(e=>['opening','qualifying','season','result','debut'].includes(e.kind))):null;
 for(const e of featured?[featured,...feed.filter(e=>e!==featured)]:feed){
  const item=node('li','',compact?'is-compact':'');
  item.dataset.kind=e.kind;
  if(e===featured)item.classList.add('tdr-press-feature');
  const tag={opening:T('NUEVA TEMPORADA','NEW SEASON'),qualifying:T('CLASIFICACIÓN · PREVIA','QUALIFYING · PREVIEW'),debut:T('DEBUT','DEBUT'),result:T('RESULTADO','RESULT'),leader:T('NUEVO LÍDER','NEW LEADER'),
   season:T('CAMPEONATO','CHAMPIONSHIP'),roster:T('RELEVO EN PARRILLA','GRID CHANGE'),
   succession:T('NUEVA GENERACIÓN','NEW GENERATION')}[e.kind];
  item.append(node('small',(e===featured?T('PORTADA','FRONT PAGE')+' / ':'')+tag+' · T'+e.season+(['debut','opening'].includes(e.kind)?'':' / '+T('P','R')+e.slot),'tdr-story-news-kicker'));
  const editorial=e.kind==='debut'?e:e.kind==='result'?teaser?.(e.event):preview?.(e);
  const line=node(frontPage?'h2':'p');
  if(editorial){
   line.append(node('strong',editorial.headline));
  }else if(['result','season'].includes(e.kind)){
   e.names.forEach((name,i)=>{if(i)line.append(' / ');line.append(has(e.ids[i],name));});
   if(e.kind==='result')line.append(e.names.length>1?T(' ganan en ',' win at '):T(' gana en ',' wins at '),course(e.track),'.');
   else line.append(e.names.length>1?T(' ganan la temporada',' win the season'):T(' gana la temporada',' wins the season'),' · '+e.points+' pts.');
  }else if(e.kind==='leader')line.append(has(e.id,e.name),T(' lidera con ',' leads on ')+e.points+' pts.');
  else line.append(has(e.id,e.name),T(' se retira a los ',' retires at ')+e.age+'. ',has(e.nextId,e.nextName),T(' toma su plaza.',' takes their seat.'));
  item.append(line);
  if(e===featured){const figure=pressTrackFigure?.(e.track,course(e.track));if(figure)item.append(figure);}
  if(editorial&&!compact)item.append(node('p',editorial.lead,'tdr-story-news-teaser'));
  if(e.kind==='debut'&&openDebut)item.append(control(T('Leer noticia del debut','Read the debut story'),openDebut,'tdr-story-article-link'));
  if(editorial&&openPreview&&['opening','qualifying'].includes(e.kind))
   item.append(control(e.kind==='opening'?T('Leer apertura de temporada','Read season opener'):T('Leer crónica de clasificación','Read qualifying report'),
    ()=>openPreview(e),'tdr-story-article-link'));
  if(e.kind==='season'&&openPodium)item.append(control(T('Ver podio del campeonato','View championship podium'),()=>openPodium(e.season),'tdr-story-article-link'));
  if(e.kind==='result'&&openReport){
   const read=control(T('Leer crónica','Read report'),()=>openReport(e.event),'tdr-story-article-link');
   read.setAttribute('aria-label',T('Leer crónica de ','Read report for ')+course(e.track)+' · T'+e.season+'/'+e.slot);
   item.append(read);
  }
  if(shareNews){
   const edition=e.kind==='debut'?T('EDICIÓN INAUGURAL','INAUGURAL EDITION'):e.kind==='result'?
    T('EDICIÓN ','EDITION ')+String(e.event).padStart(2,'0'):'T'+e.season+' / '+T('P','R')+e.slot;
   const actions=node('div','','tdr-press-news-actions');
   const read=item.querySelector('.tdr-story-article-link');
   if(read)actions.append(read);
   actions.append(shareNews({headline:line.textContent,lead:editorial?.lead??tag,edition,
    track:e.track,venue:e.track?course(e.track):'',slug:e.kind==='debut'?'debut':e.kind+'-'+e.event,
    podium:editorial?.podium??editorial?.report?.podium?.slice(0,3).map(p=>({rank:p.rank,name:editorial.name(p.id),time:formatRaceResultTime(p.ms)}))}));
   item.append(actions);
  }
  list.append(item);
 }
 return list;
}
