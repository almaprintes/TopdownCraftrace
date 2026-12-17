const tidy=s=>typeof s==='string'?s.trim().replace(/\s+/gu,' '):'';
export function appendRoomDictation(draft,speech,max=160){
 const prefix=String(draft??''),text=tidy(speech);
 if(!text)return prefix;
 let result=prefix;
 const separator=result&&!/\s$/u.test(result)?' ':'';
 if(result.length+separator.length+Array.from(text)[0].length>max)return result;
 result+=separator;
 for(const ch of text){
  if(result.length+ch.length>max)break;
  result+=ch;
 }
 return result;
}

// The browser handles speech recognition. CraftRace never records the voice,
// sends it to the room, or sends the resulting draft without another tap.
export function makeRoomDictation({Recognition,locale='es-ES',emit=()=>{},onDraft=()=>{},timer=globalThis}={}){
 let run=null;
 const notify=state=>emit({state,busy:!!run});
 const cleanup=(r,{abort=false,state='idle',final=false}={})=>{
  if(run!==r)return;
  run=null;timer.clearTimeout(r.limit);timer.clearTimeout(r.finish);
  r.rec.onstart=r.rec.onresult=r.rec.onerror=r.rec.onend=null;
  if(abort)try{r.rec.abort();}catch{}
  const text=final?tidy(r.text):'';
  if(text)onDraft(text);
  notify(text?'draft':state);
 };
 const stop=()=>{
  const r=run;if(!r||r.stopping)return;
  r.stopping=true;
  timer.clearTimeout(r.limit);
  r.finish=timer.setTimeout(()=>cleanup(r,{abort:true,final:true,state:'timeout'}),3500);
  notify('processing');
  try{r.rec.stop();}catch{}
 };
 return {
  available:typeof Recognition==='function',
  get busy(){return !!run;},
  start(){
   if(run||typeof Recognition!=='function')return false;
   let rec;
   try{rec=new Recognition();}catch{notify('unavailable');return false;}
   const r={rec,text:'',stopping:false};run=r;
   rec.lang=locale;rec.continuous=false;rec.interimResults=false;rec.maxAlternatives=1;
   rec.onstart=()=>{
    if(run!==r)return;
    if(r.stopping){try{rec.stop();}catch{}}
    else notify('listening');
   };
   rec.onresult=e=>{
    if(run!==r)return;
    const final=Array.from(e.results??[]).filter(row=>row.isFinal).map(row=>tidy(row[0]?.transcript)).filter(Boolean);
    if(final.length)r.text=final.join(' ');
   };
   rec.onend=()=>cleanup(r,{final:true,state:'empty'});
   rec.onerror=e=>cleanup(r,{abort:true,final:true,state:e.error==='not-allowed'||e.error==='service-not-allowed'?'permission':
    e.error==='no-speech'?'empty':'unavailable'});
   r.limit=timer.setTimeout(stop,12000);
   notify('starting');
   try{rec.start();return true;}catch{cleanup(r,{abort:true,state:'unavailable'});return false;}
  },
  stop,
  abort(){if(run)cleanup(run,{abort:true});}
 };
}
