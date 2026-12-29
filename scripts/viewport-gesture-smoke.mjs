import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const css=html.match(/<style id="tdr-viewport-gesture-policy">([\s\S]*?)<\/style>/)[1];
const script=html.match(/<script id="tdr-viewport-gesture-guard">([\s\S]*?)<\/script>/)[1];
assert.ok(html.indexOf('id="tdr-viewport-gesture-guard"')<html.indexOf('id="app"'));
assert.match(html,/initial-scale=1,maximum-scale=1,user-scalable=no/);
assert.match(css,/:where\(html,body,body \*\)\s*\{touch-action:manipulation\}/);
assert.match(css,/#app>canvas\s*\{touch-action:none\}/);
assert.doesNotMatch(css,/!important/); // preserve per-control gestures and nested scroll
const listeners=new Map();
vm.runInNewContext(script,{document:{addEventListener(type,fn,opts){
  assert.equal(opts.capture,true);
  assert.equal(opts.passive,false);
  assert.ok(!listeners.has(type));
  listeners.set(type,fn);
}}});
assert.deepEqual([...listeners.keys()],['gesturestart','gesturechange','gestureend','dblclick']);
for(const type of listeners.keys()){
  let blocked=0;
  listeners.get(type)({cancelable:true,target:{closest:()=>null},preventDefault(){blocked++}});
  assert.equal(blocked,1,type);
  listeners.get(type)({cancelable:false,preventDefault(){assert.fail('noncancelable gesture')}});
}
let blocked=0;
listeners.get('dblclick')({cancelable:true,target:{closest:()=>({})},preventDefault(){blocked++}});
assert.equal(blocked,0,'text editing must retain native double-click selection');
for(const type of ['touchstart','touchmove','touchend','pointerdown','pointermove','pointerup','click']){
  assert.ok(!listeners.has(type),'must not steal '+type);
}
const style=readFileSync(new URL('../src/style.css',import.meta.url),'utf8');
assert.match(style,/body\{[^}]*touch-action:none/);
console.log('[viewport-gesture-smoke] OK: root, nested DOM, canvas, nonpassive gesture guards, editable text and all driving pointer events preserved.');
