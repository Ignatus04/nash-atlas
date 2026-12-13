"use strict";
/* who sees the map: two links (to look, to edit) and the people who joined */
async function openShare(){
  const a=S.acct, linkUrl=t=>location.origin+location.pathname+"?share="+t;
  const {el,close}=modal("shareBox",`<h2 id="shTitle">Доступ к карте «${esc(a.map.name)}»</h2>
    <section class="sh-sec"><h3>По ссылке</h3>
      <div class="sh-link" data-role="viewer"><div class="sh-txt"><b>Смотреть</b><span>Открывается без входа, менять ничего нельзя</span></div><div class="sh-act"></div></div>
      <div class="sh-link" data-role="editor"><div class="sh-txt"><b>Править</b><span>Человек входит по почте и меняет места и заметки</span></div><div class="sh-act"></div></div></section>
    <section class="sh-sec"><h3>Люди</h3><div id="shPeople" class="sh-people"><p class="hint">Загружаем…</p></div></section>`,{labelledby:"shTitle"});
  let inv=[];
  const draw=async()=>{
    const [{data:i},{data:mem}]=await Promise.all([sb.from("map_invites").select("token,role,created_at").eq("map_id",a.map.id).eq("revoked",false).order("created_at"),sb.from("map_members").select("user_id,role,email").eq("map_id",a.map.id)]);
    inv=i||[];
    el.querySelectorAll(".sh-link").forEach(row=>{const role=row.dataset.role, t=inv.filter(x=>x.role===role).pop(), act=row.querySelector(".sh-act");
      act.innerHTML=t?`<button class="btn small" data-copy="${esc(linkUrl(t.token))}">Скопировать ссылку</button><button class="linkbtn" data-off="${role}">Отключить</button>`
        :`<button class="btn small" data-make="${role}">Создать ссылку</button>`});
    const people=(mem||[]).sort((x,y)=>(x.role==="owner"?-1:0)-(y.role==="owner"?-1:0));
    el.querySelector("#shPeople").innerHTML=people.length>1?people.map(m=>`<div class="sh-person">${avatar(m.email)}<span class="who">${esc(m.email||"без почты")}${m.user_id===a.user.id?" (вы)":""}</span>
        ${m.role==="owner"?`<span class="ap-r">владелец</span>`:`<label class="sr" for="r${m.user_id}">Права ${esc(m.email||"")}</label><select id="r${m.user_id}" data-role="${m.user_id}"><option value="viewer" ${m.role==="viewer"?"selected":""}>смотрит</option><option value="editor" ${m.role==="editor"?"selected":""}>правит</option></select>
        <button class="iconbtn" data-kick="${m.user_id}" aria-label="Закрыть доступ ${esc(m.email||"")}">${ic("x",16)}</button>`}</div>`).join("")
      :`<p class="hint sh-empty">Пока только вы. Человек появится здесь, когда откроет ссылку на правку и войдёт по почте.</p>`;
    el.querySelectorAll("[data-copy]").forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.dataset.copy);b.textContent="Скопировано";setTimeout(()=>{if(b.isConnected)b.textContent="Скопировать ссылку"},1800)}catch(e){prompt("Ссылка",b.dataset.copy)}});
    el.querySelectorAll("[data-make]").forEach(b=>b.onclick=async()=>{b.disabled=true;const {data,error}=await sb.from("map_invites").insert({map_id:a.map.id,role:b.dataset.make}).select().single();
      if(error){b.disabled=false;status("Ссылка не создалась. Проверьте интернет и попробуйте снова.",5000);return}
      try{await navigator.clipboard.writeText(linkUrl(data.token));status("Ссылка создана и скопирована",3000)}catch(e){}draw()});
    el.querySelectorAll("[data-off]").forEach(b=>b.onclick=async()=>{const role=b.dataset.off;await Promise.all(inv.filter(x=>x.role===role).map(x=>sb.from("map_invites").update({revoked:true}).eq("token",x.token)));status(role==="editor"?"Ссылка на правку отключена: по ней больше не войти":"Ссылка на просмотр отключена",4000);draw()});
    el.querySelectorAll("[data-kick]").forEach(b=>b.onclick=async()=>{await sb.from("map_members").delete().eq("map_id",a.map.id).eq("user_id",b.dataset.kick);draw()});
    el.querySelectorAll("select[data-role]").forEach(s=>s.onchange=async()=>{const {error}=await sb.from("map_members").update({role:s.value}).eq("map_id",a.map.id).eq("user_id",s.dataset.role);if(error)status("Права не поменялись. Попробуйте ещё раз.",5000)});
  };
  draw();
}
function shareBanner(){
  if(!CLOUD||!S.acct.share||S.acct.user) return "";
  return `<section class="blk sharebn"><b>Ты смотришь карту «${esc(S.acct.share.name)}»</b><p class="hint">Это чужая карта, по ссылке${S.acct.share.role==="editor"?" можно её править, если войти по почте":" её можно только смотреть"}.</p><button class="btn small" id="shLogin">Войти${S.acct.share.role==="editor"?" и править":""}</button></section>`;
}
function migrateBanner(){
  if(!CLOUD||!S.acct.user||!(S.db instanceof CloudDB)||S.db.ro||!localHasData()) return "";
  try{if(localStorage.getItem("atlas-migrate-hide")===S.acct.map.id)return ""}catch(e){}
  return `<section class="blk sharebn"><b>В этом браузере есть данные без аккаунта</b><p class="hint">Заметки, статусы и фото, сделанные до входа. Перенести их в карту «${esc(S.acct.map.name)}»?</p><div class="row2"><button class="btn small" id="mgGo">Перенести</button><button class="btn small ghost" id="mgNo">Не сейчас</button></div></section>`;
}
function bindBanners(){
  const l=$("#shLogin");if(l)l.onclick=openLogin;
  const g=$("#mgGo");if(g)g.onclick=async()=>{g.disabled=true;if(await uploadRows(localRows(),"данные с устройства")){try{localStorage.setItem("atlas-migrate-hide",S.acct.map.id)}catch(e){}renderHome()}g.disabled=false};
  const n=$("#mgNo");if(n)n.onclick=()=>{try{localStorage.setItem("atlas-migrate-hide",S.acct.map.id)}catch(e){}renderHome()};
}

