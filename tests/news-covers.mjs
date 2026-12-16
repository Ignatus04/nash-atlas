import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {preview,trustedPage,entries,images} from "../supabase/functions/beta-news-covers/metadata.mjs";
const url="https://www.bbc.co.uk/news/articles/sample",host="bbc.com",pic="https://ichef.bbci.co.uk/cover.jpg";
for(const bad of ["https://example.com/","http://www.bbc.com/news","https://bbc.com@example.com/news","https://bbc.com:8080/news","https://news.google.com/articles/abc","https://www.bbc.com.fake.com/page"])
  assert(!trustedPage(host,bad));
assert.equal(preview(host,url,`<meta content='${pic}?w=50&amp;h=20' property="og:image">`),pic+"?w=50&h=20");
assert.equal(preview(host,url,`<meta name="twitter:image" content="${pic}"><meta property="og:image" content="${pic}?prefer">`),pic+"?prefer");
assert.equal(preview(host,url,`<script><meta property="og:image" content="${pic}"></script><meta property="og:image" content="https://fake.com/photo.jpg"><body><meta property="og:image" content="${pic}">`),undefined);
assert.equal(preview(host,url,`<meta property="og:image" content="https://ichef.bbci.co.uk/default-image.png">`),undefined);
assert.equal(preview("aljazeera.com","https://www.aljazeera.com/news/article",'<meta property="og:image" content="/images/cover.jpg">'),"https://www.aljazeera.com/images/cover.jpg");
const item=u=>`<url><loc>${u}</loc><news:news><news:title><![CDATA[Sample headline of article]]></news:title><news:publication_date>2026-12-01T10:00:00Z</news:publication_date></news:news></url>`;
assert.deepEqual(entries(host,item(url)+item("https://example.com/article")).map(x=>x.url),[url]);
const src=fs.readFileSync("site/js/important.js","utf8");
const {imageHosts,setExpanded,moreCards}=vm.runInNewContext(src.replace("return {bind,draw,normalize};","return {imageHosts,setExpanded,moreCards};")+"\nimportantFeed");
assert.deepEqual(JSON.parse(JSON.stringify(imageHosts)),images);
assert.equal(moreCards([1,2,3,4],String,false),"");
const html=moreCards(Array(12).fill("card"),String,false);
assert.match(html,/news-count">8</);assert.match(html,/aria-expanded="false"/);assert.match(html,/news-overflow" inert/);
const label={},list={},button={setAttribute(k,v){this[k]=v},querySelector:()=>label};
const fold={querySelector:s=>s===".news-more"?button:list};
for(const next of [true,false,true]){
  setExpanded(fold,next);
  assert.equal(list.inert,!next);assert.equal(button["aria-expanded"],String(next));
  assert.equal(label.textContent,next?"Свернуть":"Показать ещё");
}
console.log("PASS article metadata, trusted publisher URLs, feed parity and reversible news disclosure");
