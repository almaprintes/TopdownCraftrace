import {stylizeIsoraSceneryTile} from './isoraSceneryGrade.js';

export function createIsoraSceneryClient(){
  let worker=null,sequence=0,stopped=false,busy=false;
  const waiting=new Map();
  function stopWorker(){
    worker?.terminate();
    worker=null;
    busy=false;
    for(const entry of waiting.values())entry.finish(null);
    waiting.clear();
  }
  try{
    if(typeof createImageBitmap==='function'&&typeof OffscreenCanvas==='function'){
      worker=new Worker(new URL('./isoraSceneryWorker.js',import.meta.url),{type:'module'});
      worker.onerror=stopWorker;
      worker.onmessageerror=stopWorker;
      worker.onmessage=({data:{id,painted}})=>{
        const entry=waiting.get(id);
        waiting.delete(id);
        busy=false;
        entry?.finish(painted);
        if(!entry)painted?.close();
        pump();
      };
    }
  }catch{stopWorker();}
  // At most one expensive job in flight, so discarded tiles cannot pile
  // up ahead of the visible map. Decode and paint off the racing thread.
  function pump(){
    if(!worker||busy||stopped)return;
    let job=null,best=Infinity;
    for(const entry of waiting){
      const rank=entry[1].priority();
      if(job===null||rank<best){job=entry;best=rank;}
    }
    if(!job)return;
    const [id,{image}]=job;
    busy=true;
    createImageBitmap(image).then(bitmap=>{
      if(!worker||!waiting.has(id)){
        bitmap.close();
        busy=false;
        pump();
        return;
      }
      try{worker.postMessage({id,bitmap},[bitmap]);}
      catch{bitmap.close();stopWorker();}
    }).catch(()=>{
      const entry=waiting.get(id);
      waiting.delete(id);
      busy=false;
      entry?.finish(null);
      pump();
    });
  }
  return {
    paint(image,onPaint,priority=()=>0){
      if(stopped)return ()=>{};
      if(!worker){
        onPaint(stylizeIsoraSceneryTile(image,false));
        return ()=>{};
      }
      const id=++sequence;
      waiting.set(id,{image,priority,finish(painted){
        let canvas=null;
        if(painted){
          try{
            canvas=document.createElement('canvas');
            canvas.width=painted.width;
            canvas.height=painted.height;
            const ctx=canvas.getContext('2d',{alpha:false});
            if(ctx)ctx.drawImage(painted,0,0);
            else canvas=null;
          }catch{canvas=null;}
          painted.close();
        }
        onPaint(canvas||stylizeIsoraSceneryTile(image,false));
      }});
      pump();
      return ()=>waiting.delete(id);
    },
    stop(){
      stopped=true;
      waiting.clear();
      stopWorker();
    },
  };
}
