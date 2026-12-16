// Fixed publisher endpoints only. No user-provided hosts or arbitrary redirects.
export const catalogs={
  "aljazeera.com":"https://www.aljazeera.com/news-sitemap.xml",
  "france24.com":"https://www.france24.com/sitemaps/en/news.xml",
  "apnews.com":"https://apnews.com/ap-sitemap.xml",
  "ndtv.com":"https://www.ndtv.com/sitemap/google-news-sitemap",
  "thehindu.com":"https://www.thehindu.com/sitemap/googlenews/all/all.xml",
  "independent.co.uk":"https://www.independent.co.uk/sitemaps/googlenews",
  "straitstimes.com":"https://www.straitstimes.com/googlenews.xml",
  "arabnews.com":"https://www.arabnews.com/sitemap.xml"
};
export const images={
 "bbc.com":["ichef.bbci.co.uk"],"theguardian.com":["i.guim.co.uk"],
 "france24.com":["s.france24.com"],"irrawaddy.com":["www.irrawaddy.com"],
 "dawn.com":["i.dawn.com"],"news.sky.com":["news.sky.com","e3.365dm.com"],
 "abc.net.au":["www.abc.net.au","live-production.wc.abc-cdn.net.au","live-production.wcms.abc-cdn.net.au"],
 "scmp.com":["cdn.i-scmp.com"],"indianexpress.com":["images.indianexpress.com"],
 "rappler.com":["www.rappler.com"],"nypost.com":["nypost.com"],"aljazeera.com":["www.aljazeera.com"],
 "kyivindependent.com":["assets.kyivindependent.com"],"radiookapi.net":["photos.radiookapi.net"],
 "apnews.com":["dims.apnews.com","assets.apnews.com"],"thehindu.com":["th-i.thgim.com"],
 "ndtv.com":["c.ndtvimg.com","i.ndtvimg.com"],"arabnews.com":["www.arabnews.com"],
 "independent.co.uk":["static.independent.co.uk"],"straitstimes.com":["cassette.sphdigital.com.sg","static.straitstimes.com.sg"]
};
function safe(value,base){
  try{
    if(!value||value.length>2048)return;
    const u=new URL(value,base);
    if(u.protocol==="https:"&&!u.port&&!u.username&&!u.password&&u.pathname.length>1)return u;
  }catch{}
}
export function trustedPage(host,value){
  const u=safe(value);
  if(!u||!Object.hasOwn(images,host))return;
  const h=u.hostname.replace(/^www\./,"");
  if(h===host||host==="bbc.com"&&h==="bbc.co.uk")return u.href;
}
function unescapeHtml(value){
  return value.replace(/&(?:amp|quot|apos|lt|gt|#\d+|#x[0-9a-f]+);/gi,s=>{
    const v=s.slice(1,-1).toLowerCase();
    if(v[0]!=="#")return {amp:"&",quot:'"',apos:"'",lt:"<",gt:">"}[v];
    const n=Number(v[1]==="x"?"0x"+v.slice(2):v.slice(1));
    return n>0&&n<=0x10ffff?String.fromCodePoint(n):"";
  });
}
export function preview(host,url,html){
  if(!trustedPage(host,url))return;
  const head=html.split(/<\/head\s*>|<body\b/i,1)[0].replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>/gi,"");
  let best,score=0;
  for(const [tag] of head.matchAll(/<meta\s[^>]{1,4096}>/gi)){
    const attrs=Object.create(null);
    for(const [,key,d,s,b] of tag.matchAll(/\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g))attrs[key.toLowerCase()]=unescapeHtml(d??s??b);
    const name=(attrs.property||attrs.name||"").toLowerCase();
    const priority=/^og:image(?::secure_url|:url)?$/.test(name)?2:/^twitter:image(?::src)?$/.test(name)?1:0;
    if(priority<=score)continue;
    const u=safe(attrs.content,url);
    if(!u||!images[host].includes(u.hostname)||/(?:logo|placeholder|default[-_]?image|favicon|\.svg$|sprite)/i.test(u.pathname))continue;
    best=u.href;score=priority;
  }
  return best;
}
export function entries(host,xml){
  const out=[];
  const field=(s,k)=>unescapeHtml((s.match(new RegExp("<"+k+"[^>]*>([\\s\\S]*?)</"+k+">","i"))?.[1]||"").trim().replace(/^<!\[CDATA\[|\]\]>$/g,""));
  for(const [block] of xml.matchAll(/<url(?:\s[^>]*)?>[\s\S]*?<\/url>/gi)){
    const title=field(block,"news:title"),at=Date.parse(field(block,"news:publication_date")),url=trustedPage(host,field(block,"loc"));
    if(title.length>=16&&title.length<=400&&url&&Number.isFinite(at))out.push({host,title,at,url});
  }
  return out;
}
