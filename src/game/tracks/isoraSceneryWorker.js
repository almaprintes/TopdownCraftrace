import {gradeIsoraSceneryPixels} from './isoraSceneryGrade.js';

self.onmessage=({data:{id,bitmap}})=>{
  try{
    const canvas=new OffscreenCanvas(bitmap.width,bitmap.height);
    const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
    ctx.drawImage(bitmap,0,0);
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
    gradeIsoraSceneryPixels(pixels.data,canvas.width,canvas.height);
    ctx.putImageData(pixels,0,0);
    const painted=canvas.transferToImageBitmap();
    self.postMessage({id,painted},[painted]);
  }catch{
    self.postMessage({id,painted:null});
  }finally{
    bitmap.close();
  }
};
