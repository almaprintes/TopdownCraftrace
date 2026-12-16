export const SPEED_RING_ID='speed-ring';
export const RING=Object.freeze({
  x0:1950,x1:5050,cy:2050,r:1175,w:350,finishX:3550,worldW:7000,worldH:4160
});

// Signed offset is measured in world pixels from the driving centreline.
// Coordinates are shared by the artwork, barriers, timing and thumbnail.
export function speedRingOutline(r=RING.r,spacing=105){
  const {x0,x1,cy}=RING,points=[];
  const line=(from,to,y)=>{
    const n=Math.ceil(Math.abs(to-from)/spacing);
    for(let i=0;i<n;i++)points.push({x:from+(to-from)*i/n,y});
  };
  const arc=(cx,start)=>{
    const n=Math.ceil(Math.PI*r/spacing);
    for(let i=0;i<n;i++){
      const a=start-Math.PI*i/n;
      points.push({x:cx+r*Math.cos(a),y:cy+r*Math.sin(a)});
    }
  };
  line(x0,x1,cy+r);arc(x1,Math.PI/2);line(x1,x0,cy-r);arc(x0,-Math.PI/2);
  return points;
}

export function paintSpeedRingArt({rect,line,dot}){
  const {x0,x1,cy,r,w,finishX,worldW,worldH}=RING;
  const bottom=cy+r,top=cy-r,half=w/2;
  const contour=(rad,width,color)=>line(speedRingOutline(rad),width,color,true);
  rect(0,0,worldW,worldH,'#27313a');
  rect(0,570,worldW,worldH-1140,'#2d3740');
  const infield=cy-560;
  rect(x0-120,infield,x1-x0+240,1140,'#2d413e');
  for(let i=0;i<5;i++)rect(x0-120,infield+i*228,x1-x0+240,114,'#314945');
  contour(r,880,'#171e26');
  contour(r,790,'#454e56');
  contour(r+half+200,22,'#1b242c');
  contour(r+half+90,96,'#3a4249');
  contour(r+half+66,22,'#141920');
  contour(r+half+61,9,'#b7c5d0');
  contour(r-half-32,70,'#59636b');
  contour(r-half-9,8,'#e1a340');
  for(const [a,b] of [[x1,Math.PI/2],[x0,-Math.PI/2]]){
    const rr=r+half+58;
    for(let i=0;i<16;i++){
      const angle=b-i*Math.PI/16;
      const p=[angle,angle-.105].map(t=>({x:a+Math.cos(t)*rr,y:cy+Math.sin(t)*rr}));
      line(p,12,i%3===0?'#e6b250':'#dce4ea');
    }
  }

  // Elevated grandstands with colored seat blocks opposite paddock roofs.
  for(let i=0;i<6;i++){
    const x=2180+i*460,y=bottom+330;
    rect(x+18,y+28,386,208,'#171e27');rect(x,y,386,200,'#667781');
    rect(x,y,386,21,'#b5c5ce');rect(x,y+176,386,24,'#252e37');
    for(let row=0;row<5;row++)for(let col=0;col<10;col++){
      const seed=(i*17+row*13+col*11)%23;
      rect(x+16+col*36,y+29+row*27,28,14,
        seed<11?'#355d78':seed<16?'#8cb8c8':seed<20?'#e1a653':'#c96e52');
    }
    const bx=2190+i*454,by=top+538;
    rect(bx+13,by+16,395,237,'#222c35');rect(bx,by,395,222,'#9babb4');
    rect(bx,by,395,26,'#d7e3e7');rect(bx,by+173,395,21,'#667987');
    rect(bx,by+204,395,18,'#d19e50');rect(bx+178,by+42,44,114,'#627480');
  }
  rect(2270,cy+305,2460,337,'#394651');
  for(let i=0;i<22;i++){
    const x=2310+i*109;
    rect(x,cy+325,3,121,'#657585');rect(x,cy+496,3,126,'#657585');
    if(i%4!==0){
      const offset=i%2?334:526;
      rect(x+28,cy+offset,44,72,i%3===0?'#c28d50':'#92a7b3');
      rect(x+34,cy+offset+20,32,28,'#465b6b');
    }
  }
  rect(finishX-90,bottom+255,180,51,'#daa749');
  rect(finishX-77,bottom+266,154,29,'#25323c');
  for(let x=x0;x<x1;x+=220){
    for(const y of [top,bottom])dot(x,y+(y===top?-324:283),9,'#d0dae2');
  }
}

export function mountSpeedRingScenery(scene){
  const g=scene.add.graphics().setDepth(-85);
  const number=hex=>Number.parseInt(hex.slice(1),16);
  paintSpeedRingArt({
    rect:(x,y,w,h,c)=>g.fillStyle(number(c)).fillRect(x,y,w,h),
    dot:(x,y,r,c)=>g.fillStyle(number(c)).fillCircle(x,y,r),
    line:(pts,w,c,closed)=>g.lineStyle(w,number(c),1).strokePoints(pts,closed,closed)
  });
  scene.uiCam?.ignore?.(g);
  const board=scene.add.text(3500,2070,'SPEED RING',{
    fontFamily:'system-ui, sans-serif',fontSize:'100px',fontStyle:'bold italic',
    color:'#d9e5e5',letterSpacing:8
  }).setOrigin(.5).setDepth(-84);
  scene.uiCam?.ignore?.(board);
  return g;
}
