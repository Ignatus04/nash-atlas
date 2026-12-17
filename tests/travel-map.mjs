import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const js=name=>fs.readFileSync('site/js/'+name+'.js','utf8');
const storage=new Map([['atlas-layer','safe'],['atlas-beta-pins','invalid']]);
const ctx=vm.createContext({
  localStorage:{getItem:key=>storage.get(key),setItem:(k,v)=>storage.set(k,v)},
  PIN:{want:{},been:{}},SIX:null,inA:()=>true
});
vm.runInContext(js('state')+'\nglobalThis.state=S;',ctx);
const S=ctx.state;
assert.equal(S.layer,'safe');
assert.equal(S.pinMode,'all');
S.layer='travel';
S.area='world';
S.cByK=new Map(['FR','IT','ES','AQ'].map(k=>[k,{}]));
const place=(id,k,status)=>({id,k,status,lat:40,lng:1});
S.seed.set('a',place('a','FR','been'));
for(const p of [place('b','FR','want'),place('c','FR','been'),place('d','IT','want'),place('e','ES',''),place('f','XX','been')]){
  S.dbPlaces.set(p.id,p);
}
ctx.rebuildPlaces();
assert.deepEqual({...ctx.tripProgress()},{total:3,been:1,want:2});
assert.equal(ctx.colorFor('FR'),'var(--pin-been)');
assert.equal(ctx.colorFor('IT'),'var(--pin-want)');
assert.equal(ctx.colorFor('ES'),'#52657e');

const events=js('events');
const modes=['all','want','been'].map(pins=>({dataset:{pins},setAttribute(k,v){this[k]=v}}));
let paints=0;
Object.assign(ctx,{document:{querySelectorAll:()=>modes},paint:()=>paints++,hideTip(){},scheduleOverlay(){}});
vm.runInContext(events.slice(events.indexOf('const pinModes='),events.indexOf('function flagImg')),ctx);
const pins=js('pins');
vm.runInContext(pins.slice(0,pins.indexOf('// chips:'))+'return pts.map(o=>o.p.id).join(",")}',ctx);
Object.assign(ctx,{proj:q=>q,sx:x=>x,T:{applyY:y=>y},W:800,H:600});
modes[1].onclick();
assert.equal(ctx.drawPins([]),'b,d');
assert.equal(ctx.colorFor('FR'),'var(--pin-want)');
assert.equal(ctx.mapPreference('pins',['all','want','been']),'want');
assert.equal(storage.get('atlas-layer'),'safe');
modes[2].onclick();
assert.equal(ctx.drawPins([]),'a,c,f');
assert.equal(ctx.colorFor('IT'),'#52657e');
assert.equal(modes[2]['aria-pressed'],true);
assert.equal(paints,2);
assert.equal(S.places.size,6);
S.filter={ids:new Set(['d','b','a'])};
assert.equal(ctx.drawPins([]),'a');
modes[0].onclick();
assert.equal(ctx.drawPins([]),'a,b,d');
S.filter=null;
S.dbPlaces.set('a',{deleted:true});
S.dbPlaces.get('c').status='want';
ctx.rebuildPlaces();
assert.equal(ctx.colorFor('FR'),'var(--pin-want)');
assert.equal(ctx.tripProgress().been,0);
console.log('PASS travel map: filters, preferences, mixed countries, progress and edits');
