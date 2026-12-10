// One-page, text-selectable PDF entirely on device. Standard PDF fonts keep
// the export small and avoid dependencies, requests or print-dialog tricks.
const es={title:'CLASIFICACIÓN ELO',scope:'PARRILLA IA LOCAL · TOP DOWN RACE',date:'Fecha de captura',
 rank:'POS.',name:'PILOTO',elo:'ELO',
 foot:'Progresión de IA de esta partida. No es una clasificación online.'};
const en={title:'ELO RANKING',scope:'LOCAL AI GRID · TOP DOWN RACE',date:'Capture date',
 rank:'POS.',name:'DRIVER',elo:'ELO',
 foot:'AI progression for this game save. This is not an online ranking.'};
// The roster uses Latin-1. PDF literal strings use ASCII octal escapes for
// accented characters, so the stream lengths and xref offsets are byte exact.
const pdfText=value=>String(value??'').normalize('NFC').replace(/[^\x20-\x7e]|[()\\]/gu,ch=>{
 const n=ch.codePointAt(0);
 return n>=32&&n<=255?'\\'+n.toString(8).padStart(3,'0'):'?';
});
export function eloRankingDate(date=new Date()){
 return [String(date.getFullYear()).padStart(4,'0'),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}
export function buildEloRankingPdf(drivers,{language='es',at=new Date()}={}){
 if(!Array.isArray(drivers)||drivers.length!==16||drivers.some(x=>!x?.name||!Number.isFinite(x.elo))||
   new Set(drivers.map(x=>x.name)).size!==16||!(at instanceof Date)||!Number.isFinite(at.getTime()))
  throw Error('Invalid Elo ranking');
 const words=language==='en'?en:es,stamp=eloRankingDate(at), commands=[];
 const fill=(x,y,w,h,c)=>commands.push(c+' rg '+[x,y,w,h].join(' ')+' re f');
 const type=(x,y,n,value,font='F1',color='0.08 0.14 0.19')=>
   commands.push('BT /'+font+' '+n+' Tf '+color+' rg 1 0 0 1 '+x+' '+y+' Tm ('+pdfText(value)+') Tj ET');
 fill(0,670,595,172,'0.035 0.09 0.14');
 fill(0,670,595,5,'0.23 0.77 0.90');
 type(44,791,11,words.scope,'F2','0.49 0.87 1');
 type(42,746,36,words.title,'F2','1 1 1');
 type(44,705,12,words.date+' · '+stamp,'F1','0.85 0.92 0.96');
 fill(42,613,511,36,'0.07 0.16 0.23');
 type(53,626,10,words.rank,'F2','1 1 1');
 type(102,626,10,words.name,'F2','1 1 1');
 type(496,626,10,words.elo,'F2','1 1 1');
 drivers.forEach((p,i)=>{
  const y=613-(i+1)*32;
  fill(42,y+1,511,30,i===0?'0.85 0.95 0.97':i%2===0?'0.94 0.96 0.97':'0.98 0.985 0.99');
  fill(42,y+1,2,30,i===0?'0.19 0.55 0.65':'0.80 0.86 0.90');
  type(53,y+11,12,String(i+1).padStart(2,'0'),'F2','0.15 0.34 0.43');
  type(102,y+11,13,p.name,'F2');
  type(496,y+11,13,String(Math.round(p.elo)),'F2');
 });
 type(42,64,10,words.foot,'F1','0.29 0.39 0.46');
 type(531,64,10,'01 / 01','F1','0.29 0.39 0.46');
 const stream=commands.join('\n')+'\n';
 const objects=[
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  '<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'
 ];
 let document='%PDF-1.4\n';
 const offsets=[0];
 objects.forEach((o,i)=>{offsets.push(document.length);document+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});
 const xref=document.length;
 document+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+
  offsets.slice(1).map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('')+
  'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
 return {bytes:new TextEncoder().encode(document),name:'ranking-elo-ia-'+stamp+'.pdf'};
}
export async function exportEloRankingPdf(drivers,options){
 const {bytes,name}=buildEloRankingPdf(drivers,options),type='application/pdf';
 if(typeof navigator.share==='function'&&typeof navigator.canShare==='function'&&typeof File==='function'){
  const files=[new File([bytes],name,{type})];
  try{
   if(navigator.canShare({files})){await navigator.share({files});return 'shared';}
  }catch(error){if(error?.name==='AbortError')return 'cancelled';}
 }
 const url=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement('a');
 a.href=url;a.download=name;a.style.display='none';
 try{document.body.appendChild(a);a.click();}
 finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
 return 'downloaded';
}
