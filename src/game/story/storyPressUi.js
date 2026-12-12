import {selectorPhotoUrl} from '../tracks/trackSelectorPhotos.js';
import {T,node} from './storyLeagueUi.js';
import './storyPressUi.css';

export function pressMasthead(edition){
 const header=node('header','','tdr-press-mast');
 header.append(node('span',T('DIARIO DE MOTOR','MOTORSPORT DAILY')),
  node('strong','Parrilla & Meta'),node('span',edition));
 return header;
}

export function pressTrackFigure(track,venue){
 const src=selectorPhotoUrl(track,false,import.meta.env.BASE_URL);
 if(!src)return null;
 const figure=node('figure','','tdr-press-figure'),img=node('img');
 img.alt='';img.decoding='async';img.addEventListener('error',()=>figure.remove(),{once:true});
 figure.append(img,node('figcaption',T('VISTA DEL JUEGO','IN-GAME VIEW')+' / '+venue));
 img.src=src;
 return figure;
}

export function campaignPressArticle(article,{track,venue,edition}){
 article.classList.add('tdr-press','tdr-press-article');
 article.prepend(pressMasthead(edition));
 const copy=article.querySelector('.tdr-chronicle-copy');
 const figure=pressTrackFigure(track,venue);
 if(figure)copy?.querySelector('.tdr-chronicle-lead')?.after(figure);
 const podium=article.querySelector('.tdr-chronicle-podium');
 if(podium?.children.length)podium.before(node('h3',T('El podio','The podium'),'tdr-press-rule'));
 return article;
}
