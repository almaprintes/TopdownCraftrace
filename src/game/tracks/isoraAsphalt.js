// Display-only paving. Keep the PNOA road markings and terrain visible;
// collision, route length, and the camera still belong to the race ribbon.
const TAIL_BLEND_PX=240;
const CHUNK_SEGMENTS=52;
const clamp01=x=>Math.max(0,Math.min(1,x));
const smoothstep=x=>{const t=clamp01(x);return t*t*(3-2*t);};
const cross=(left,right,t)=>[
  left[0]+(right[0]-left[0])*t,left[1]+(right[1]-left[1])*t
];
const noise=seed=>((Math.imul(seed^0x148bba61,2654435761)>>>16)&0xffff)/65535;

export function makeIsoraAsphaltSections(geom,{edited=false}={}){
  const n=geom.center.length;
  const cumulative=new Float64Array(n);
  for(let i=1;i<n;i++){
    const a=geom.center[i-1],b=geom.center[i];
    cumulative[i]=cumulative[i-1]+Math.hypot(b.x-a.x,b.y-a.y);
  }
  const total=cumulative[n-1]||0;
  // Limit end transitions on exceptionally short Track Studio previews.
  const blend=Math.min(TAIL_BLEND_PX,total*.2);
  return geom.center.map((_,i)=>{
    const tail=blend>0?smoothstep(Math.min(cumulative[i],total-cumulative[i])/blend):0;
    const left=geom.left[i],right=geom.right[i];
    const tone=48+Math.round(4*noise(i)+3*Math.sin(cumulative[i]/2400));
    const surface=(tone<<16)|((tone+2)<<8)|(tone+4);
    return {tail,surface,pts:[left,cross(left,right,.09),cross(left,right,.91),right],
      a:[0,tail*(edited ? .86 : .56),tail*(edited ? .86 : .56),0]};
  });
}

function drawTriangle(g,a,ia,b,ib,c,ic,gradient){
  if(gradient){
    g.fillGradientStyle(a.surface,b.surface,c.surface,c.surface,a.a[ia],b.a[ib],c.a[ic],c.a[ic]);
  }else{
    // Phaser's Canvas renderer does not support vertex alpha gradients.
    g.fillStyle(a.surface,(a.a[ia]+b.a[ib]+c.a[ic])/3);
  }
  g.fillTriangle(...a.pts[ia],...b.pts[ib],...c.pts[ic]);
}

export function paintIsoraAsphaltChunks(scene,geom,edited){
  if(geom.center.length<2||geom.left.length!==geom.center.length||geom.right.length!==geom.center.length)return [];
  const sections=makeIsoraAsphaltSections(geom,{edited});
  const gradient=!!scene.sys.game.renderer.gl;
  const chunks=[];
  for(let from=0;from<sections.length-1;from+=CHUNK_SEGMENTS){
    const to=Math.min(sections.length-1,from+CHUNK_SEGMENTS);
    let x1=Infinity,y1=Infinity,x2=-Infinity,y2=-Infinity;
    const g=scene.add.graphics().setDepth(-20).setVisible(false);
    for(let i=from;i<=to;i++){
      const a=sections[i];
      for(const [x,y] of [a.pts[0],a.pts[3]]){
        x1=Math.min(x,x1); y1=Math.min(y,y1); x2=Math.max(x,x2); y2=Math.max(y,y2);
      }
      if(i===to)continue;
      const b=sections[i+1];
      for(let j=0;j<3;j++){
        drawTriangle(g,a,j,a,j+1,b,j+1,gradient);
        drawTriangle(g,a,j,b,j+1,b,j,gradient);
      }
      // Sparse, deterministic fine aggregate; cost is bounded and confined to
      // visible chunks. No tiling repetition, downloaded atlas, or big canvas.
      const strength=Math.min(a.tail,b.tail);
      for(let k=0;k<2;k++){
        if(strength<=0)continue;
        const t=.1+.8*noise(i*67+k*17+2);
        const [x,y]=cross(cross(a.pts[0],a.pts[3],t),cross(b.pts[0],b.pts[3],t),noise(i*43+k*11+3));
        g.fillStyle(k===0?0xc0ad99:0x151719,strength*(k===0 ? .12 : .22));
        g.fillRect(x,y,1+2*noise(i*59+k*29+17),1.25);
      }
      if(edited&&strength>0){
        // Mark exact authored edges only in edited previews. The official
        // stage doesn't double-paint the longitudinal lines already in PNOA.
        g.lineStyle(2,0xd3c5b0,strength*.76);
        for(const side of [0,3]){
          g.beginPath();
          g.moveTo(...a.pts[side]);
          g.lineTo(...b.pts[side]);
          g.strokePath();
        }
      }
    }
    scene.uiCam?.ignore(g);
    chunks.push({g,x1,y1,x2,y2});
  }
  return chunks;
}
