import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const read=path=>readFileSync(new URL("../site/"+path,import.meta.url),"utf8");
const data=s=>JSON.parse(read("data/flight"+s+".json"));
const base=data("s").nodes, world=data("-world"), other=data("-links");
const ids=new Set([...Object.keys(base),...Object.keys(data("-airports")),...Object.keys(data("-extra"))]);
const routes=new Set();
for(const k of ids)for(const b of ((base[k]?.to||"")+(other[k]||"")).match(/.../g)||[])routes.add(k+b);
const initial=routes.size;
for(const [k,s] of Object.entries(world.links)){
  assert(ids.has(k)&&/^(?:[A-Z]{3})+$/.test(s));
  const codes=s.match(/.../g);
  assert.equal(new Set(codes).size,codes.length);
  for(const b of codes){
    assert(ids.has(b)&&k!==b);
    routes.add(k+b);
  }
}
assert(Object.keys(world.links).length>3700);
for(const pair of ["LHRJFK","SYDMEL","GRUEZE","DXBDEL","SVOLED","NBOJNB"])assert(routes.has(pair),pair);
const overlay=read("js/overlay.js");
const ctx={};
vm.runInNewContext(overlay.slice(overlay.indexOf("const WORLD_CITIES"),overlay.indexOf("function drawCities")),ctx);
assert(ctx.worldCityVisible("GB","London",true,new Set()));
assert(!ctx.worldCityVisible("RU","Moscow",true,new Set()));
assert(ctx.worldCityVisible("RU","Moscow",true,new Set(["RU"])));
assert(ctx.cityRankAtScale(8)>ctx.cityRankAtScale(4));
console.log("PASS",initial,"->",routes.size,"direct routes, shared city thresholds");
