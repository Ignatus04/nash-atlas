import vm from "node:vm";
import fs from "node:fs";
import assert from "node:assert/strict";
let requests=0;
const ctx=vm.createContext({CFG:{supabaseUrl:"https://test.invalid",supabaseKey:"public"},fetch:async(url,opt)=>{
  const data=JSON.parse(opt.body);
  assert.deepEqual(Object.keys(data),["city","theme","names"]);
  assert.deepEqual(data.names,["Музей","Парк"]);
  requests++;
  return data.theme==="nature"?{ok:false,status:429}:{ok:true,json:async()=>({items:[{id:1,why:"Панорама города"},{id:45,why:"Нет такой точки"}]})};
}});
vm.runInContext(fs.readFileSync("site/js/walk-ai.js","utf8"),ctx);
const candidates=[{name:"private",note:"hidden"},{name:"Музей",sight:"https://ru.wikipedia.org/?curid=1",lat:32},{name:"Парк",sight:"https://ru.wikipedia.org/?curid=2"}];
for(let i=0;i<2;i++){
  const result=await ctx.rankCitySights("Осло","all",candidates);
  assert.equal(result.length,1);
  assert.equal(result[0].p,candidates[2]);
}
assert.equal(requests,1);
await assert.rejects(ctx.rankCitySights("Осло","nature",candidates),/limit/);
console.log("PASS public fields only, cache, invalid ID, quota");
const wishes=ctx.walkPreferences("Хочу парки и смотровые, без музеев");
assert(!wishes.allowed({name:"Музей города"}));
assert(!wishes.allowed({category:"museum"}));
assert(wishes.liked({category:"park"}));
assert(wishes.liked({category:"viewpoint"}));
console.log("PASS free text interests and exclusions");
const saved=[{name:"Музей",note:"secret",lat:61,url:"private"},{name:"Парк",lng:5}];
const picked=await ctx.rankSavedWalk("Берген","all",saved);
assert(picked.has(saved[1]));
assert.equal(requests,3);
console.log("PASS saved selection only submits names");
