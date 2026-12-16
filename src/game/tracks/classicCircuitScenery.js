// Original top-down illustrations. Coordinates attach to the existing road,
// but the illustration never writes to the road, collision or timing data.
const scene = (title,base,field,shade,foliage,accent,feature,flora,water=0)=>
  Object.freeze({title,base,field,shade,foliage:Object.freeze(foliage),accent,feature,flora,water});
const TREES=[0x285843,0x347756,0x52924e,0x83a953];
const PINES=[0x163f43,0x245757,0x397863,0x68a079];
const PALMS=[0x165b58,0x1d7f63,0x39995e,0xa0bf62];
const DRY=[0x485354,0x626e53,0x7d8554,0xa8a16b];

export const CLASSIC_SCENERY=Object.freeze({
  'f1-imola':scene('Colinas y villas de terracota',0x567947,0x74884a,0x3f653e,TREES,0xbf5837,'villa','orchard'),
  'f1-baku':scene('Paseo de piedra junto al mar',0xa08365,0xc0a37c,0x897660,DRY,0xdbc699,'harbor','tree',0x34778b),
  'f1-jeddah':scene('Palmeral junto a la cornisa',0xb8996e,0xc6ad81,0xa78a60,PALMS,0xe5cf9f,'promenade','palm',0x287a85),
  'f1-melbourne':scene('Parque del lago',0x426c56,0x5d8057,0x305b50,TREES,0xd7ae58,'lake','tree',0x328c92),
  'f1-miami':scene('Club costero y pistas deportivas',0x498b70,0x61a074,0x367b61,PALMS,0xdd6d4a,'court','palm'),
  'f1-monte-carlo':scene('Puerto y terrazas mediterráneas',0x9a875e,0xb19a71,0x817650,TREES,0xc65f3e,'marina','orchard',0x307b99),
  'f1-sakhir':scene('Dunas y pabellones',0xb38658,0xd0a36d,0x9a704a,DRY,0xb94f42,'paddock','rock'),
  'f1-shanghai':scene('Jardín de agua y pabellones',0x4a7455,0x6e8b59,0x315e50,TREES,0xa45137,'garden','tree',0x357c73),
  'chicane-vale':scene('Campos y una granja racing',0x6f8746,0xa1a452,0x4c743f,TREES,0xdb8b43,'farm','orchard'),
  'forest-endurance':scene('Bosque y cabañas de madera',0x3d6553,0x557752,0x2d544b,PINES,0x9e6643,'lodge','pine'),
  'offroad-raven-hollow':scene('Barranco de roca rojiza',0x936a49,0xa77952,0x785442,DRY,0xc48655,'canyon','rock'),
  'switchback-park':scene('Colinas y miradores',0x5b825b,0x779462,0x466c53,PINES,0x9d7355,'overlook','pine'),
  'technical-ridge':scene('Cantera y casetas técnicas',0x676f61,0x888a72,0x545e58,DRY,0xcf844c,'quarry','rock')
});

const mix=(a,b,t)=>a+(b-a)*t;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const point=p=>Array.isArray(p)?{x:p[0],y:p[1]}:p;
const sq=n=>n*n;
function hash(s){let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;}
function rng(s){let h=hash(s);return ()=>((h=Math.imul(h,1664525)+1013904223>>>0)/4294967296);}
function segmentDistance(x,y,a,b){
  const u=b.x-a.x,v=b.y-a.y,den=u*u+v*v;
  const t=den?clamp(((x-a.x)*u+(y-a.y)*v)/den,0,1):0;
  return Math.hypot(x-a.x-u*t,y-a.y-v*t);
}

// Off-track decoration passes a conservative clearance test against every
// segment, including the opposite branch of hairpins. This tests each
// footprint (not just the center) and reserves a readable edge buffer.
export function makeClassicSceneryClearance(geom){
  const points=geom.center.map(point);
  const rows=points.map((a,i)=>{
    const j=(i+1)%points.length,b=points[j];
    const radius=Math.max(
      ...[geom.left,geom.right].flatMap(side=>[[side[i],a],[side[j],b]])
      .map(([edge,c])=>{const p=point(edge);return Math.hypot(p.x-c.x,p.y-c.y);})
    );
    return {a,b,radius};
  });
  return (x,y,r)=>{
    for(const {a,b,radius} of rows){
      const pad=r+radius+14;
      if(x<Math.min(a.x,b.x)-pad||x>Math.max(a.x,b.x)+pad||y<Math.min(a.y,b.y)-pad||y>Math.max(a.y,b.y)+pad)continue;
      if(segmentDistance(x,y,a,b)<pad)return false;
    }
    return true;
  };
}

export function planClassicScenery(id,geom,w,h,start){
  const theme=CLASSIC_SCENERY[id];
  if(!theme||!geom?.center?.length||geom.left?.length!==geom.center.length||geom.right?.length!==geom.center.length)return null;
  const points=geom.center.map(point),rand=rng(id),clear=makeClassicSceneryClearance(geom),props=[];
  const place=(kind,x,y,r,angle)=>{
    if(props.length>=112)return false;
    const padding=r+16;
    if(x-padding<0||y-padding<0||x+padding>w||y+padding>h||!clear(x,y,r))return false;
    if(props.some(p=>sq(p.x-x)+sq(p.y-y)<sq((p.kind===theme.feature||kind===theme.feature?1.06:.86)*(p.r+r))))return false;
    props.push({kind,x,y,r,angle,seed:rand()});
    return true;
  };
  const n=points.length;
  let startIndex=0,dist=Infinity;
  if(start)for(let i=0;i<n;i++){
    const p=points[i],d=sq(start.x-p.x)+sq(start.y-p.y);
    if(d<dist){dist=d;startIndex=i;}
  }
  // The spare ground next to the grid gets one readable landmark. Secondary
  // landmarks are sparse so curves and marshal zones remain distinct.
  for(const [offset,side] of [[-Math.round(n*.034),1],[-Math.round(n*.017),-1],[10,1],[Math.round(n*.29),-1],[Math.round(n*.61),1],[Math.round(n*.82),-1]]){
    const i=(startIndex+offset+n)%n,p=points[i],a=points[(i+7)%n],b=points[(i+n-7)%n];
    const r=(theme.water?103:82)+rand()*13,angle=Math.atan2(a.y-b.y,a.x-b.x);
    const nx=-Math.sin(angle)*side,ny=Math.cos(angle)*side;
    for(const d of [r+104,r+134,r+178,r+243]){
      if(place(theme.feature,p.x+nx*d,p.y+ny*d,r,angle))break;
    }
  }
  const route=points.reduce((sum,p,i)=>sum+Math.hypot(p.x-points[(i+1)%n].x,p.y-points[(i+1)%n].y),0);
  const step=Math.max(142,route/46),edgeSamples=[];
  let travelled=step;
  for(let k=0;k<n;k++){
    const i=(startIndex+k)%n,p=points[i],b=points[(i+n-1)%n];
    travelled+=Math.hypot(p.x-b.x,p.y-b.y);if(travelled<step)continue;travelled-=step;
    const a=points[(i+6)%n],z=points[(i+n-6)%n],angle=Math.atan2(a.y-z.y,a.x-z.x);
    const nx=-Math.sin(angle),ny=Math.cos(angle);
    for(const side of [1,-1]){
      const r=theme.flora==='palm'?33+rand()*12:23+rand()*19;
      const edge=point((side===1?geom.left:geom.right)[i]),width=Math.hypot(p.x-edge.x,p.y-edge.y);
      const d=width+r+18+rand()*17;
      for(const extra of [0,45,95])if(place(theme.flora,p.x+side*nx*(d+extra),p.y+side*ny*(d+extra),r,angle+rand()*1.7))break;
      edgeSamples.push({p,nx,ny,side,d,r,angle});
    }
  }
  for(const {p,nx,ny,side,d,r,angle} of edgeSamples){
    if(props.length>=112)break;
    if(rand()<.43){
      const f=d+55+rand()*120;
      place(theme.flora,p.x+side*nx*f+(rand()-.5)*95,p.y+side*ny*f+(rand()-.5)*95,r*.85,angle);
    }
  }
  return {theme,props};
}

function ellipse(g,c,x,y,w,h,alpha=1){g.fillStyle(c,alpha);g.fillEllipse(x,y,w,h,12);}
function rect(g,c,x,y,w,h,alpha=1){g.fillStyle(c,alpha);g.fillRect(x,y,w,h);}
function poly(g,c,pts,alpha=1){g.fillStyle(c,alpha);g.fillPoints(pts.map(([x,y])=>({x,y})),true);}
function line(g,c,width,x,y,z,w,alpha=1){g.lineStyle(width,c,alpha);g.lineBetween(x,y,z,w);}
function shade(color,f){return [16,8,0].reduce((v,s)=>v|(Math.round((color>>>s&255)*f)<<s),0);}
function ovalPoly(g,c,x,y,rx,ry,seed){
 const pts=[];for(let i=0;i<11;i++){const a=i/11*Math.PI*2,t=.88+.16*Math.sin(i*2.7+seed);pts.push([x+Math.cos(a)*rx*t,y+Math.sin(a)*ry*t]);}
 poly(g,c,pts);
}

function flora(g,p,t){
  const {x,y,r,angle,seed,kind}=p,[deep,mid,green,light]=t.foliage;
  if(kind==='rock'){
    ellipse(g,0x272d24,x+r*.23,y+r*.24,r*1.50,r*.82,.23);
    poly(g,t.shade,[[x-r*.76,y+r*.13],[x-r*.39,y-r*.46],[x+r*.17,y-r*.55],[x+r*.66,y-r*.15],[x+r*.8,y+r*.37],[x,y+r*.61]]);
    poly(g,t.field,[[x-r*.76,y+r*.13],[x-r*.39,y-r*.46],[x+r*.17,y-r*.55],[x+r*.66,y-r*.15],[x-r*.12,y+r*.08]]);
    line(g,t.accent,2,x-r*.28,y-r*.25,x+r*.33,y-r*.26,.48);return;
  }
  if(kind==='palm'){
    ellipse(g,0x1c342d,x+r*.38,y+r*.32,r*1.20,r*.74,.31);
    line(g,0x805337,r*.11,x,y,x+r*.25,y+r*.40);
    for(let i=0;i<7;i++){
      const a=i/7*6.283+angle,dx=Math.cos(a),dy=Math.sin(a),l=r*(.70+(i%3)*.10);
      poly(g,i%3===0?green:mid,[[x,y],[x+dx*l*.56-dy*r*.16,y+dy*l*.56+dx*r*.16],[x+dx*l,y+dy*l],[x+dx*l*.53+dy*r*.12,y+dy*l*.53-dx*r*.12]]);
      line(g,light,1.9,x,y,x+dx*l*.84,y+dy*l*.84,.58);
    }
    ellipse(g,0xa08c50,x,y,r*.25,r*.24);return;
  }
  const ornamental=kind==='orchard';
  ellipse(g,0x183a2d,x+r*.27,y+r*.28,r*1.64,r*1.28,.31);
  if(kind==='pine'){
    ovalPoly(g,deep,x,y,r*.73,r*.72,seed);
    for(let k=0;k<4;k++)ovalPoly(g,k%2?mid:green,x-r*.16+(k%2)*r*.23,y+r*(.26-k*.22),r*(.52-k*.067),r*.32,seed+k);
    ellipse(g,light,x-r*.14,y-r*.30,r*.29,r*.21,.48);return;
  }
  ovalPoly(g,deep,x,y,r*.77,r*.72,seed);
  for(let k=0;k<4;k++){
    const a=k*1.57+seed,ax=x+r*Math.cos(a)*.29,ay=y+r*Math.sin(a)*.26;
    ovalPoly(g,k%2?green:mid,ax,ay,r*.47,r*.44,seed+k);
    ellipse(g,light,ax-r*.11,ay-r*.13,r*.30,r*.20,.65);
  }
  if(ornamental)for(let k=0;k<4;k++)ellipse(g,k%2?0xd39b4a:0xb97941,x+Math.cos(k*2)*r*.4,y+Math.sin(k*2)*r*.3,3.8,3.8,.85);
}

function feature(g,p,t){
 const {x,y,r,kind}=p;
 const pool=t.water;
 ellipse(g,t.shade,x+r*.07,y+r*.12,r*1.95,r*1.44,.42);
 if(pool){
   ovalPoly(g,t.field,x,y,r*.92,r*.76,p.seed);
   ovalPoly(g,shade(pool,.72),x,y,r*.82,r*.66,p.seed);
   ovalPoly(g,pool,x-r*.06,y-r*.06,r*.72,r*.57,p.seed);
   for(let j=0;j<7;j++){
     const yy=y+r*(-.33+j*.099),s=(j%3)*r*.07;
     line(g,0xc2eadc,1.8,x-r*.44+s,yy,x-r*.10+s,yy+r*.006,.27);
     line(g,0xb2ded2,1.5,x+r*.12+s,yy+r*.031,x+r*.33+s,yy+r*.036,.26);
   }
   if(kind==='marina'||kind==='harbor'||kind==='promenade'){
     rect(g,0xd2ba89,x-r*.63,y+r*.46,r*1.43,r*.10);
     for(const m of [-.42,-.01,.36]){
       rect(g,0xaa8764,x+r*m,y+r*.14,r*.055,r*.37);
       if(kind!=='promenade'){
         poly(g,0xf2eee3,[[x+r*(m+.11),y+r*.34],[x+r*(m+.13),y+r*.12],[x+r*(m+.18),y+r*.06],[x+r*(m+.23),y+r*.15],[x+r*(m+.22),y+r*.35]]);
         line(g,t.accent,2.1,x+r*(m+.18),y+r*.14,x+r*(m+.17),y+r*.30);
       }
     }
   }else if(kind==='garden'){
     line(g,0xdaaa78,r*.11,x-r*.79,y+r*.05,x+r*.72,y-r*.02);
     line(g,0x9f4b39,1.8,x-r*.67,y+r*.10,x+r*.67,y+r*.037);
     rect(g,t.accent,x+r*.42,y-r*.62,r*.26,r*.18);
   }else{
     for(const k of [-.60,-.18,.44])ellipse(g,t.foliage[2],x+r*k,y+r*.57,r*.25,r*.14);
   }
   return;
 }
 if(kind==='court'){
   rect(g,0x2c6771,x-r*.76,y-r*.56,r*1.52,r*1.1);
   rect(g,0x54a59d,x-r*.68,y-r*.49,r*1.36,r*.96);
   for(const a of [-.57,.53])line(g,0xf2e5b3,2,x+r*a,y-r*.43,x+r*a,y+r*.42,.95);
   line(g,0xf2e5b3,2,x,y-r*.47,x,y+r*.46);
   line(g,0xf2e5b3,2,x-r*.57,y-r*.34,x+r*.53,y-r*.34);
   line(g,0xf2e5b3,2,x-r*.57,y+r*.34,x+r*.53,y+r*.34);
   return;
 }
 if(kind==='canyon'||kind==='quarry'||kind==='overlook'){
   for(let j=0;j<4;j++)ovalPoly(g,j%2?t.field:t.shade,x+r*(.13*j-.12),y+r*(-.08*j+.02),r*(.74-.085*j),r*(.54-.055*j),p.seed+j*.2);
   line(g,t.accent,3,x-r*.41,y+r*.12,x+r*.46,y-r*.19,.55);
   if(kind==='quarry')for(let j=0;j<4;j++)rect(g,t.accent,x-r*.55+j*r*.13,y+r*.38,r*.09,r*.081,.85);
   return;
 }
 // Roof ridge, shaded eaves and compact forecourt illustrate a building from
 // above, rather than a flat rectangle or an unrelated stock photograph.
 const building=(bx,by,bw,bh,swatch)=>{
   rect(g,0x22302a,bx+10,by+10,bw,bh,.33);
   rect(g,kind==='lodge'?0x655343:0xe1ceac,bx,by,bw,bh);
   poly(g,shade(swatch,.76),[[bx-5,by-5],[bx+bw+5,by-5],[bx+bw+5,by+bh*.70],[bx-5,by+bh*.70]]);
   poly(g,swatch,[[bx-5,by-5],[bx+bw+5,by-5],[bx+bw-2,by+bh*.31],[bx+2,by+bh*.31]]);
   line(g,shade(swatch,1.24),2,bx+2,by+bh*.31,bx+bw-2,by+bh*.31,.88);
   for(let j=0;j<3;j++)rect(g,0x485e55,bx+8+j*(bw-15)*.47,by+bh*.76,5,bh*.15);
 };
 poly(g,t.field,[[x-r*.83,y-r*.32],[x-r*.55,y-r*.62],[x+r*.58,y-r*.57],[x+r*.83,y+r*.20],[x+r*.61,y+r*.64],[x-r*.75,y+r*.47]]);
 const muted=shade(t.accent,.83);
 building(x-r*.68,y-r*.43,r*.84,r*.46,t.accent);
 building(x+r*.26,y-r*.15,r*.38,r*.37,muted);
 if(kind==='farm'||kind==='villa'){
   for(let j=0;j<6;j++)ellipse(g,t.foliage[j%2+1],x-r*.51+j*r*.17,y+r*.43,r*.13,r*.17);
 }else if(kind==='paddock'){
   for(let j=0;j<6;j++)rect(g,j%2?0xf3ddad:0xcf9360,x-r*.55+j*r*.17,y+r*.36,r*.096,r*.13);
 }
}

export function paintClassicScenery(g,id,geom,w,h,start){
  const plan=planClassicScenery(id,geom,w,h,start);
  if(!plan)return null;
  const {theme:t,props}=plan,rand=rng(id+'-terrain');
  rect(g,t.base,0,0,w,h);
  // Broad irregular fields give the artwork a readable silhouette at any
  // camera zoom. Repeated detail is small; there is no translucent full-map
  // texture, weather effect, filter, mask, or new object per tree.
  for(let y=-230;y<h;y+=360)for(let x=-280;x<w;x+=465){
    const a=90+rand()*125,b=64+rand()*108,xx=x+rand()*465,yy=y+rand()*350;
    ovalPoly(g,rand()<.52?t.field:t.shade,xx,yy,a,b,rand());
    if(!['rock','palm'].includes(t.flora)){
      for(let j=0;j<4;j++)line(g,t.foliage[2],2,xx-a*.48,yy-b*.27+j*b*.17,xx+a*.44,yy-b*.31+j*b*.17,.26);
    }
  }
  for(const p of props)if(p.kind===t.feature)feature(g,p,t);else flora(g,p,t);
  return plan;
}
