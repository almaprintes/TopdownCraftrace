// Display grading only. Keep the PNOA tile, geometry and every object
// in the same place. Apply once per decoded tile; never in the render loop.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const tone=new Float32Array(256);
for(let i=0;i<tone.length;i++){
  const stepped=Math.round(i/16)*16;
  tone[i]=(i*.70+stepped*.30-128)*1.12+128;
}

export function gradeIsoraSceneryPixels(pixels){
  for(let i=0;i<pixels.length;i+=4){
    const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
    const y=(r*54+g*183+b*19)>>8;
    const cMax=Math.max(r,g,b),cMin=Math.min(r,g,b);
    // Warm walls and soil without tinting paved gray or white buildings.
    const earth=clamp((r-b-5)/48,0,1)*clamp((r-g+4)/26,0,1);
    // PNOA scrub/trees are often gray-green. Favor existing chroma; no
    // relabeling or segmentation that could paint over a house or a field.
    const plants=clamp((g-b-2)/24,0,1)*clamp((g-r+11)/18,0,1)*clamp((162-y)/65,0,1);
    const saturation=1.16+.20*clamp((cMax-cMin)/34,0,1);
    const lift=tone[y]-y;
    pixels[i]=y+(r-y)*saturation+lift+earth*11-plants*2;
    pixels[i+1]=y+(g-y)*saturation+lift+earth*5+plants*12;
    pixels[i+2]=y+(b-y)*saturation+lift-earth*6-plants*3;
  }
  return pixels;
}

export function stylizeIsoraSceneryTile(image){
  try{
    const canvas=document.createElement('canvas');
    canvas.width=image.naturalWidth;
    canvas.height=image.naturalHeight;
    const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
    if(!ctx||!canvas.width||!canvas.height)return null;
    ctx.drawImage(image,0,0);
    const frame=ctx.getImageData(0,0,canvas.width,canvas.height);
    gradeIsoraSceneryPixels(frame.data);
    ctx.putImageData(frame,0,0);
    return canvas;
  }catch{return null;}
}
