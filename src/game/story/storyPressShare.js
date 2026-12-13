import {T,node,control} from './storyLeagueUi.js';
import {getLanguage} from '../i18n/index.js';
import {makeStoryPressCover} from './storyPressCover.js';
import '../ui/lap-challenge.css';
import './storyPressShare.css';

export function pressShareButton(data){
 const button=control(T('Compartir imagen','Share image'),()=>openCover(data),'tdr-story-article-link tdr-press-share-link');
 button.setAttribute('aria-label',T('Compartir imagen: ','Share image: ')+data.headline);
 return button;
}

function openCover(data){
 const dialog=node('dialog','','tdr-challenge-dialog tdr-press-share');
 dialog.setAttribute('aria-label',T('Compartir noticia','Share news story'));
 const heading=node('h1',T('Compartir noticia','Share news story'));
 const close=control(T('Cerrar','Close'),()=>dialog.close());
 const header=node('header','','tdr-challenge-share-heading');header.append(heading,close);
 const preview=node('img','','tdr-press-share-preview');preview.alt=data.headline;preview.hidden=true;
 const status=node('p',T('Preparando la portada…','Preparing the front page…'),'tdr-challenge-note');
 status.setAttribute('role','status');
 let url,file,busy=false;
 const share=control(T('Compartir','Share'),async()=>{
  if(!file||busy)return;
  // Call share synchronously from this fresh tap, once the PNG is ready.
  busy=true;
  try{await navigator.share({files:[file]});}
  catch(error){
   if(error?.name!=='AbortError'){
    status.textContent=T('No se pudo compartir aquí. Puedes guardar el PNG.','Could not share here. You can save the PNG instead.');
    download.focus();
   }
  }finally{busy=false;}
 },'tdr-challenge-primary');
 const download=node('a',T('Guardar PNG','Save PNG'),'tdr-challenge-download');
 share.hidden=download.hidden=true;
 const controls=node('div','','tdr-press-share-actions');controls.append(share,download,status);
 const body=node('div','','tdr-press-share-body');body.append(preview,controls);
 dialog.append(header,body);
 dialog.addEventListener('close',()=>{
  if(url)URL.revokeObjectURL(url);
  dialog.remove();
 },{once:true});
 document.body.append(dialog);dialog.showModal();
 makeStoryPressCover({...data,english:getLanguage()==='en'}).then(blob=>{
  if(!dialog.open)return;
  url=URL.createObjectURL(blob);
  const filename='parrilla-y-meta-'+String(data.slug||'noticia').replace(/[^a-z0-9-]/gi,'')+'.png';
  preview.src=url;preview.hidden=false;
  download.href=url;download.download=filename;download.hidden=false;
  try{
   file=new File([blob],filename,{type:'image/png'});
   share.hidden=!(typeof navigator.share==='function'&&navigator.canShare?.({files:[file]}));
  }catch{share.hidden=true;}
  status.textContent='';
 }).catch(()=>{
  if(dialog.open)status.textContent=T('No se pudo preparar la imagen. Cierra y vuelve a intentarlo.','Could not prepare the image. Close and try again.');
 });
}
