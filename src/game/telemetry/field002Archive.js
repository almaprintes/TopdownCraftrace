import {listFieldSessions,exportFieldSession,removeFieldSession} from './field002Store.mjs';
import {downloadField002} from './field002Capture.mjs';
import './field002.css';

export async function openField002Archive(host,T){
 if(host.querySelector('.tdr-ft002-archive'))return;
 const el=(tag,copy)=>{const n=document.createElement(tag);if(copy)n.textContent=copy;return n;};
 const dialog=el('dialog');dialog.className='tdr-ft002-archive';
 const title=el('h2','PrediSync 002');title.id='tdr-ft002-archive-title';dialog.setAttribute('aria-labelledby',title.id);
 const header=el('header'),line=el('p',T('Sesiones guardadas en este dispositivo. Nada se sube.', 'Sessions saved on this device. Nothing is uploaded.'));
 const button=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b;};
 header.append(title,button(T('Cerrar','Close'),()=>dialog.close()));
 const list=el('div');list.className='tdr-ft002-list';list.textContent=T('Buscando sesiones…','Loading sessions…');
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dialog.append(header,line,list);host.append(dialog);dialog.showModal();
 try{
  const sessions=(await listFieldSessions()).sort((a,b)=>b.startedAt.localeCompare(a.startedAt));
  list.replaceChildren();
  if(!sessions.length)list.append(el('p',T('Todavía no hay grabaciones.','No captures yet.')));
  for(const s of sessions){
   const row=el('article');
   const label=el('span',s.trackId+' · '+s.carId);
   const detail=el('small',new Date(s.startedAt).toLocaleString()+' · '+s.samples.toLocaleString()+
    T(' muestras',' samples')+(s.endedReason?'':T(' · recuperación',' · recovery')));
   const actions=el('div');
   const save=button(T('Preparar archivo','Prepare file'),async()=>{
    save.disabled=true;
    try{
     const prepared=await exportFieldSession(s.id);
     if(!prepared)throw Error('capture missing');
     save.textContent=T('Descargar','Download');
     save.onclick=()=>downloadField002(prepared); // keep Safari's download inside the user's gesture
    }catch{save.textContent=T('Reintentar','Retry');}
    finally{save.disabled=false;}
   });
   const del=button(T('Borrar','Delete'),()=>{
    if(!confirm(T('¿Borrar la copia local de esta sesión?', 'Delete the local copy of this session?')))return;
    del.disabled=true;
    void removeFieldSession(s.id).then(()=>row.remove()).catch(()=>{del.disabled=false;});
   });
   actions.append(save,del);row.append(label,detail,actions);list.append(row);
  }
 }catch{list.textContent=T('No se pudo leer el almacenamiento local.','Could not read local storage.');}
}
