"use strict";
/* ---------- sharing: a picture for stories, an invite to the shared map, «тоже хочу» ---------- */
async function inviteLink(role){
  const a=S.acct; if(!CLOUD||!a?.user||!a.map) return null;
  if(a.role!=="owner") return null;
  const {data:i}=await sb.from("map_invites").select("token").eq("map_id",a.map.id).eq("role",role).eq("revoked",false).order("created_at",{ascending:false}).limit(1);
  let t=i?.[0]?.token;
  if(!t){const {data,error}=await sb.from("map_invites").insert({map_id:a.map.id,role}).select().single();if(error)return null;t=data.token}
  return location.origin+location.pathname+"?share="+t;
}
async function shareOut(o){ // the phone's share sheet when there is one, otherwise copy the link
  try{if(navigator.share&&(!o.files||navigator.canShare?.({files:o.files}))){await navigator.share(o);return "shared"}}catch(e){if(e?.name==="AbortError")return "cancel"}
  if(o.url){try{await navigator.clipboard.writeText(o.url);return "copied"}catch(e){}}
  return "none";
}
async function invitePeople(){
  if(!CLOUD){status("Совместная карта работает на сайте nash-atlas.ru");return}
  if(!S.acct?.user){status("Войдите, чтобы пригласить друзей в свою карту",3500);openLogin();return}
  if(S.acct.role!=="owner"){status("Пригласить людей может владелец карты",3500);return}
  const url=await inviteLink("editor"); if(!url){status("Ссылка не создалась. Проверьте интернет и попробуйте снова.",5000);return}
  const r=await shareOut({title:"Наш атлас",text:`Присоединяйся к карте «${S.acct.map.name}»: будем вместе отмечать, куда хотим поехать`,url});
  if(r==="copied") status("Ссылка-приглашение скопирована. Отправьте её другу",3500);
}
// who wants to go: {userId: 1}; the author of a place that is marked «Хотим» counts too
function fansOf(p){const f={...(p.fans||{})};if(p.status==="want"&&p.by&&!(p.by in f))f[p.by]=1;return Object.keys(f)}
let membersP=null;
function loadMembers(){if(!CLOUD||!S.acct?.map)return Promise.resolve(new Map());
  if(!membersP) membersP=sb.from("map_members").select("user_id,email").eq("map_id",S.acct.map.id).then(({data})=>new Map((data||[]).map(m=>[m.user_id,m.email]))).catch(()=>new Map());
  return membersP}
function fansHTML(p){if(!(CLOUD&&S.acct?.user&&S.db&&S.canWrite))return "";
  const me=S.acct.user.id, f=fansOf(p), mine=f.includes(me);
  return `<section class="blk fans"><h2>Хотят поехать <span>${f.length||""}</span></h2><div class="fans-row"><span class="fans-av" id="fansAv"></span>
    <button class="btn small${mine?"":" primary"}" id="fanBtn" aria-pressed="${mine}">${mine?"Я хочу ✓":"Я тоже хочу"}</button></div></section>`}
function bindFans(p,save){const b=$("#fanBtn"); if(!b) return;
  const draw=()=>loadMembers().then(m=>{const box=$("#fansAv");if(!box)return;const cur=S.places.get(p.id)||p;box.innerHTML=fansOf(cur).map(u=>`<span title="${esc(m.get(u)||"участник карты")}">${avatar(m.get(u)||"?")}</span>`).join("")});
  draw();
  b.onclick=()=>{const me=S.acct.user.id, cur=S.places.get(p.id)||p, f={...(cur.fans||{})};
    if(cur.status==="want"&&cur.by&&!(cur.by in f))f[cur.by]=1;
    const on=!(me in f); if(on)f[me]=1; else delete f[me];
    const patch={fans:f}; if(on&&cur.status!=="want")patch.status="want";
    save(patch, on?"отмечено":"снято"); b.setAttribute("aria-pressed",on); b.textContent=on?"Я хочу ✓":"Я тоже хочу"; b.classList.toggle("primary",!on);
    const h=document.querySelector(".fans h2 span"); if(h)h.textContent=Object.keys(f).length||""; draw()};
}
function openShareMenu(){
  const all=[...S.places.values()], nbS=new Set(all.filter(p=>p.status==="been").map(p=>p.k).filter(Boolean)), nb=nbS.size, nk=new Set(all.filter(p=>p.status==="want").map(p=>p.k).filter(k=>k&&!nbS.has(k))).size;
  const {el,close}=modal("shMenu",`<h2 id="smT">Поделиться</h2>
    <button class="sm-opt" id="smCard"><span class="sm-ic">${ic("share",22)}</span><span><b>Картинка для сторис</b><small>${nk||nb?`${nb?`Был в ${nb}, `:""}хочу ${nb?"ещё ":""}в ${nk} ${ruPlural(nk,"стране","странах","странах")}: карта, флаги и ссылка на вашу карту`:"Отметьте места «Хотим» или «Были», и соберётся картинка с картой и флагами"}</small></span></button>
    ${CLOUD?`<button class="sm-opt" id="smInv"><span class="sm-ic">${ic("user",22)}</span><span><b>Пригласить друзей</b><small>Ссылка, по которой друг войдёт и будет отмечать места на вашей карте</small></span></button>`:""}`,{labelledby:"smT"});
  el.querySelector("#smCard").onclick=()=>{close();shareCard()};
  const iv=el.querySelector("#smInv"); if(iv) iv.onclick=()=>{close();invitePeople()};
}
/* the picture: the world with the countries we want to go to, big numbers, flags, the site address */
async function shareCard(){
  const all=[...S.places.values()], want=all.filter(p=>p.status==="want"), been=all.filter(p=>p.status==="been");
  if(!want.length&&!been.length){status("Отметьте места «Хотим» или «Были», и будет чем поделиться",3500);return}
  const beenK=new Set(been.map(p=>p.k).filter(Boolean));
  const byK=d3.rollup(want.filter(p=>!beenK.has(p.k)),v=>v.length,p=>p.k), ks=[...byK.keys()].filter(Boolean); // countries still to go to
  const W0=1080,H0=1920, c=document.createElement("canvas"); c.width=W0;c.height=H0; const g=c.getContext("2d");
  try{await document.fonts?.ready}catch(e){}
  const bg=g.createLinearGradient(0,0,0,H0); bg.addColorStop(0,"#0b1526"); bg.addColorStop(1,"#13243d"); g.fillStyle=bg; g.fillRect(0,0,W0,H0);
  // glow behind the map
  const gl=g.createRadialGradient(W0/2,900,40,W0/2,900,620); gl.addColorStop(0,"rgba(255,138,92,.16)"); gl.addColorStop(1,"rgba(255,138,92,0)"); g.fillStyle=gl; g.fillRect(0,300,W0,1300);
  g.fillStyle="#eef1f6"; g.font="700 46px Unbounded, Manrope, sans-serif"; g.textBaseline="alphabetic"; g.fillText("Наш атлас",80,150);
  // two numbers: where I've been and where I still want to go
  const LOC=n=>ruPlural(n,"стране","странах","странах"), ACC=n=>ruPlural(n,"страну","страны","стран");
  const big=(label,n,col,x0,sub,word)=>{g.fillStyle="#9aa7bb";g.font="600 38px Manrope, sans-serif";g.fillText(label,x0,300);
    g.fillStyle=col;g.font="700 170px Unbounded, Manrope, sans-serif";g.fillText(String(n),x0-6,470);
    g.fillStyle="#eef1f6";g.font="700 44px Manrope, sans-serif";g.fillText(word(n),x0,532);
    g.fillStyle="#9aa7bb";g.font="500 34px Manrope, sans-serif";g.fillText(sub,x0,580)};
  const pl=n=>`${n} ${ruPlural(n,"место","места","мест")}`;
  if(beenK.size&&ks.length){big("Был в",beenK.size,"#5fd0ff",80,pl(been.length),LOC);big("Хочу ещё в",ks.length,"#ff8a5c",570,pl(want.length),ACC)}
  else if(beenK.size) big("Был в",beenK.size,"#5fd0ff",80,pl(been.length),LOC);
  else big("Хочу побывать в",ks.length,"#ff8a5c",80,pl(want.length),LOC);
  // map
  // the inhabited world edge to edge (no Antarctica), the countries we want to go to lit up
  const land={type:"FeatureCollection",features:S.countries.filter(f=>f.properties.k!=="AQ")};
  const pj=d3.geoNaturalEarth1().fitExtent([[48,640],[W0-48,1150]],land);
  const thinP=d3.geoPath({stream:o=>pj.stream(thin(o,0.4))},g);
  g.save();
  const lit=k=>beenK.has(k)?"#5fd0ff":byK.has(k)?"#ff8a5c":null;
  for(const f of S.countries){if(f.properties.k==="AQ"||lit(f.properties.k))continue;g.beginPath();thinP(f);g.fillStyle="#22324c";g.fill();g.strokeStyle="#0b1526";g.lineWidth=1.2;g.stroke()}
  for(const f of S.countries){const c=lit(f.properties.k);if(!c)continue;g.shadowColor=c;g.shadowBlur=14;g.beginPath();thinP(f);g.fillStyle=c;g.fill()}
  g.shadowBlur=0;
  // one small dot per 16 px, so thousands of places don't turn into a blot
  const seen=new Set(); g.fillStyle="rgba(255,255,255,.92)";
  for(const p of [...want,...been]){const xy=pj([p.lng,p.lat]);if(!xy)continue;const key=Math.round(xy[0]/16)+","+Math.round(xy[1]/16);if(seen.has(key))continue;seen.add(key);g.beginPath();g.arc(xy[0],xy[1],4.2,0,7);g.fill()}
  g.restore();
  // flags of the countries with the most places
  const allK=[...beenK,...ks.sort((a,b)=>byK.get(b)-byK.get(a))], top=allK.slice(0,8), fl=await Promise.all(top.map(k=>new Promise(res=>{const src=S.flags?.[k];if(!src)return res(null);const im=new Image();im.onload=()=>res(im);im.onerror=()=>res(null);im.src=src})));
  let x=80; const fy=1230;
  top.forEach((k,i)=>{const im=fl[i]; if(!im) return; g.save(); g.beginPath(); g.arc(x+44,fy+44,44,0,7); g.clip(); g.drawImage(im,x,fy,88,88); g.restore();
    g.strokeStyle="rgba(255,255,255,.35)"; g.lineWidth=3; g.beginPath(); g.arc(x+44,fy+44,44,0,7); g.stroke(); x+=108});
  g.fillStyle="#cfd8e6"; g.font="600 38px Manrope, sans-serif";
  const names=top.slice(0,4).map(k=>S.cByK.get(k)?.properties.ru||k); let line=names.join(", ")+(allK.length>4?` и ещё ${allK.length-4}`:"");
  while(g.measureText(line).width>W0-160&&names.length>1){names.pop();line=names.join(", ")+` и ещё ${allK.length-names.length}`}
  g.fillText(line,80,1390);
  // footer
  g.fillStyle="rgba(255,255,255,.08)"; g.fillRect(80,1480,W0-160,2); // the bottom ~300 px stay free: stories put their reply bar there
  g.fillStyle="#9aa7bb"; g.font="500 20px Manrope, sans-serif";g.fillText("Границы: © OpenStreetMap contributors · Terrae · ODbL",80,1455);
  g.fillStyle="#eef1f6"; g.font="700 44px Manrope, sans-serif"; g.fillText("nash-atlas.ru",80,1570);
  g.fillStyle="#9aa7bb"; g.font="500 34px Manrope, sans-serif"; g.fillText("Карта виз, безопасности и мест, куда хочется",80,1626);
  const blob=await new Promise(res=>c.toBlob(res,"image/png")); if(!blob){status("Не получилось собрать картинку",4000);return}
  const url=await inviteLink("viewer").catch(()=>null)||"https://nash-atlas.ru/";
  const file=new File([blob],"nash-atlas.png",{type:"image/png"}), src=URL.createObjectURL(blob);
  const {el,close}=modal("cardBox",`<h2 id="cbT">Поделиться картой</h2><img class="cb-img" src="${src}" alt="Картинка: был в ${beenK.size}, хочу ещё в ${ks.length} ${ruPlural(ks.length,"стране","странах","странах")}">
    <p class="hint">${url.includes("share=")?"Вместе с картинкой отправится ссылка: по ней друг увидит вашу карту целиком, но ничего не сможет изменить.":"Войдите в аккаунт, чтобы вместе с картинкой отправлять ссылку на вашу карту."}</p>
    <div class="ck-acts"><button class="btn primary" id="cbShare">Поделиться</button><a class="btn" id="cbSave" href="${src}" download="nash-atlas.png">Сохранить картинку</a></div>`,{labelledby:"cbT"});
  el.querySelector("#cbShare").onclick=async()=>{const r=await shareOut({files:[file],title:"Наш атлас",text:beenK.size?`Был в ${beenK.size} ${ruPlural(beenK.size,"стране","странах","странах")}${ks.length?`, хочу ещё в ${ks.length}`:""}. Моя карта:`:`Хочу побывать в ${ks.length} ${ruPlural(ks.length,"стране","странах","странах")}. Моя карта:`,url});
    if(r==="copied")status("Ссылка скопирована, картинку можно сохранить кнопкой рядом",4000);else if(r==="none")status("Сохраните картинку кнопкой рядом",3500)};
}

