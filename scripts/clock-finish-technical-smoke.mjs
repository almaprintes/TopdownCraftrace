import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mountClockFinishTechnical} from '../src/game/localDuel/clockFinishTechnical.js';
const key=name=>name.replace(/-([a-z])/g,(_,x)=>x.toUpperCase());
const match=(n,selector)=>{
  if(selector.startsWith('.'))return selector.slice(1).split('.').every(c=>n.className.split(' ').includes(c));
  const attr=selector.match(/^\[data-([\w-]+)(?:="([^"]+)")?\]$/);
  if(attr)return attr[2]===undefined?key(attr[1]) in n.dataset:n.dataset[key(attr[1])]===attr[2];
  return n.tagName===selector.toUpperCase();
};
function node(tag='div',cls='',label=''){
 const n={tagName:tag.toUpperCase(),className:cls,textContent:label,dataset:{},hidden:false,children:[],parentElement:null,attrs:{},
  setAttribute(k,v){n.attrs[k]=v},
  append(...items){items.forEach(x=>{if(x.parentElement)x.parentElement.children=x.parentElement.children.filter(y=>y!==x);n.children.push(x);x.parentElement=n;})},
  prepend(x){if(x.parentElement)x.parentElement.children=x.parentElement.children.filter(y=>y!==x);n.children.unshift(x);x.parentElement=n},
  querySelectorAll(sel){const out=[];for(const child of n.children){if(match(child,sel))out.push(child);out.push(...child.querySelectorAll(sel));}return out},
  querySelector(sel){return n.querySelectorAll(sel)[0]||null},
  get previousElementSibling(){const p=n.parentElement;return p?.children[p.children.indexOf(n)-1]||null;}};
 return n;
}
const root=node();root.ownerDocument={createElement:tag=>node(tag)};
const [pace,drive,laps]=['resumen','conduccion','vueltas'].map(id=>{const p=node('section');p.dataset.reportPage=id;root.append(p);return p;});
const [paceTab,driveTab,lapTab]=['resumen','conduccion','vueltas'].map(id=>{const p=node('button');p.dataset.reportTab=id;root.append(p);return p;});
const headline=node('div','headline'),best=node(),speed=node();speed.append(node('small','','PUNTA'),node('strong','','84 km/h'));headline.append(best,speed);
const metrics=node('div','grid');const consistency=node('small','','Consistencia σ'),delta=node('small','','Delta vueltas');metrics.append(consistency,delta);
const button=node('button','','PROBAR FANTASMA');button.click=()=>true;
const diagnostic=node();diagnostic.dataset.ghostDiagnostic='';
pace.append(headline,metrics,button,diagnostic);
const bars=node('div','bars'),braking=node('div','grid compact');drive.append(bars,braking);
const table=node('div','f1laps'),legend=node('div','f1legend'),insight=node('div','insight');
const heading=node('small','','LECTURA DE LA TANDA');insight.append(heading,node('p','','Buen ritmo'));
laps.append(node('h3','','Vueltas · Sectores'),table,legend,insight);
assert.equal(mountClockFinishTechnical(root),true);
assert.equal(root.dataset.clockTechnical,'1');assert.equal(driveTab.hidden,true);
assert.equal(paceTab.textContent,'RITMO Y CONDUCCIÓN');assert.equal(lapTab.textContent,'VUELTAS Y SECTORES');
assert.equal(headline.hidden,true);assert.equal(metrics.children[0],speed);
assert.equal(consistency.textContent,'Regularidad');assert.equal(delta.textContent,'Mejor a peor vuelta');
const board=pace.querySelector('.tdr-clock-tech-board');
assert.ok(board.children[0].children.includes(metrics));
assert.ok(board.children[1].children.includes(bars));assert.ok(board.children[1].children.includes(braking));
assert.equal(pace.querySelector('.tdr-clock-tech-diagnostic').children[1],button);
assert.equal(button.click(),true);
assert.equal(laps.querySelector('.tdr-clock-tech-lap-scroll').children[0],table);
assert.equal(laps.querySelector('.tdr-clock-tech-times').children[2],legend);
assert.equal(laps.querySelector('.tdr-clock-tech-trend').children[1],insight);
assert.equal(insight.children[0],heading);
assert.equal(mountClockFinishTechnical(root),false,'idempotent');
const css=readFileSync('src/game/localDuel/clockFinishTechnical.css','utf8');
assert.match(css,/\.tdr-clock-tech-lap-scroll\{[\s\S]*?overflow:auto/);
assert.match(css,/\.tdr-report-tab\[hidden\]\{display:none!important\}/);
const graph=readFileSync('src/game/ui/sessionEngineerTrendRuntime.js','utf8');
assert.match(graph,/card\.closest\?\.\('\[data-clock-technical\]'\)/);
assert.match(graph,/makeSvg\(rows,compact\)/);
assert.match(graph,/compact\?360:760/);
const finish=readFileSync('src/game/localDuel/arcadeFinish.js','utf8');
assert.match(finish,/mountClockFinishOverview\(root,modal,report,en\);\s*mountClockFinishTechnical\(root,en\)/);
console.log('PASS clock technical: two direct tabs, original telemetry, sector rows, coaching anchor and optional diagnostic retained.');
