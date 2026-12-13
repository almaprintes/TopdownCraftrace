import {selectorPhotoUrl} from '../tracks/trackSelectorPhotos.js';
import {T,node,control,storyPortrait} from './storyLeagueUi.js';
import {pressShareButton} from './storyPressShare.js';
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

export function campaignPressArticle(article,{track,venue,edition,cover}){
 article.classList.add('tdr-press','tdr-press-article');
 article.prepend(pressMasthead(edition));
 if(cover)article.querySelector('h2')?.after(pressShareButton({...cover,track,venue,edition}));
 const copy=article.querySelector('.tdr-chronicle-copy');
 const figure=pressTrackFigure(track,venue);
 if(figure)copy?.querySelector('.tdr-chronicle-lead')?.after(figure);
 const podium=article.querySelector('.tdr-chronicle-podium');
 if(podium?.children.length)podium.before(node('h3',T('El podio','The podium'),'tdr-press-rule'));
 return article;
}

export function campaignDebutArticle(story,venue,openDriver,continueCareer){
 const article=node('article','','tdr-press tdr-press-article tdr-press-debut');
 const byline=node('div','','tdr-press-debut-driver');
 const info=node('div');info.append(control(story.pilot.name,openDriver,'tdr-story-link'),node('small',story.info));
 byline.append(storyPortrait(story.pilot),info);
 const copy=node('section','','tdr-chronicle-copy');
 copy.append(node('p',story.lead,'tdr-chronicle-lead'));
 const figure=pressTrackFigure(story.track,venue);
 if(figure)copy.append(figure);
 for(const paragraph of story.paragraphs)copy.append(node('p',paragraph));
 article.append(pressMasthead(T('EDICIÓN INAUGURAL','INAUGURAL EDITION')),
  node('p',T('CAMPAÑA · TEMPORADA 1 · DEBUT','CAMPAIGN · SEASON 1 · DEBUT'),'tdr-chronicle-kicker'),
  node('h2',story.headline),pressShareButton({headline:story.headline,lead:story.lead,
   track:story.track,venue,edition:T('EDICIÓN INAUGURAL','INAUGURAL EDITION'),slug:'debut'}),byline,copy);
 if(continueCareer)article.append(control(T('Continuar a Campaña','Continue to Campaign'),continueCareer,'tdr-story-article-link'));
 return article;
}
