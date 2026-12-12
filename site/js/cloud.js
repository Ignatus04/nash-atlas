"use strict";
/* ---------- cloud: accounts, a map per account, sharing by link (Supabase; website only) ---------- */
const CFG=window.ATLAS_CFG||{};
const CLOUD=!!(CFG.supabaseUrl&&CFG.supabaseKey&&window.supabase&&!window.__DATA);
let sb=null;
function shrinkToDataUrl(blob){return new Promise(res=>{const img=new Image();img.onload=()=>{const k=Math.min(1,1000/Math.max(img.width,img.height));const c=document.createElement("canvas");c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext("2d").drawImage(img,0,0,c.width,c.height);res(c.toDataURL("image/jpeg",0.8))};img.src=URL.createObjectURL(blob)})}
const newId=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
class CloudDB{
  constructor(mapId,o={}){this.map=mapId;this.ro=!!o.readonly;this.token=o.token||null;this.cache=new Map();this.subs=new Map();this.assetWait=new Map()}
  async load(){
    if(this.token){const {data,error}=await sb.rpc("shared_map",{t:this.token});if(error||!data)throw error||new Error("link");
      this.info=data;this.map=data.map.id;for(const d of data.docs)this.cache.set(d.path,d.data);return}
    for(let from=0;;from+=1000){
      const {data,error}=await sb.from("docs").select("path,data").eq("map_id",this.map).not("path","like","assets/%").order("path").range(from,from+999);
      if(error)throw error; data.forEach(d=>this.cache.set(d.path,d.data)); if(data.length<1000)break}
    this.chan=sb.channel("docs-"+this.map).on("postgres_changes",{event:"*",schema:"public",table:"docs",filter:"map_id=eq."+this.map},pl=>{
      const row=pl.eventType==="DELETE"?pl.old:pl.new; if(!row?.path) return;
      if(pl.eventType==="DELETE") this.cache.delete(row.path); else this.cache.set(row.path,row.data);
      this._emit(row.path)}).subscribe();
  }
  close(){try{this.chan&&sb.removeChannel(this.chan)}catch(e){}}
  _emit(p){const col=p.split("/").slice(0,-1).join("/");for(const [key,fns] of this.subs)if(key===p||key===col)fns.forEach(f=>f())}
  _sub(key,fn){(this.subs.get(key)||this.subs.set(key,new Set()).get(key)).add(fn);fn();return()=>this.subs.get(key)?.delete(fn)}
  async _set(path,data){
    if(this.ro) throw {code:"permission_denied"};
    const had=this.cache.has(path), old=this.cache.get(path);
    if(data===null) this.cache.delete(path); else this.cache.set(path,data);
    this._emit(path);
    const q=data===null?sb.from("docs").delete().eq("map_id",this.map).eq("path",path):sb.from("docs").upsert({map_id:this.map,path,data,updated_at:new Date().toISOString()});
    const {error}=await q;
    S.syncErr=!!error;
    if(error){ if(had) this.cache.set(path,old); else this.cache.delete(path); this._emit(path); status("Не получилось сохранить: "+(navigator.onLine?"нет доступа или ошибка сервера":"нет интернета"),5000); throw error }
  }
  async putMany(rows){ // [{path,data}]
    for(let i=0;i<rows.length;i+=400){const part=rows.slice(i,i+400).map(r=>({map_id:this.map,path:r.path,data:r.data,updated_at:new Date().toISOString()}));
      const {error}=await sb.from("docs").upsert(part); if(error) throw error; part.forEach(r=>{if(!r.path.startsWith("assets/"))this.cache.set(r.path,r.data)})}
    const ps=new Set(rows.map(r=>r.path)),cols=new Set(rows.map(r=>r.path.split("/").slice(0,-1).join("/")));
    for(const [key,fns] of this.subs) if(ps.has(key)||cols.has(key)) fns.forEach(f=>f());
  }
  doc(path){const db=this,id=path.split("/").pop();
    const snap=()=>{const d=db.cache.get(path);return {id,exists:d!==undefined,data:()=>d,metadata:{fromCache:false,hasPendingWrites:false}}};
    return {id,path,get:async()=>snap(),set:d=>db._set(path,d),update:async d=>{const c=db.cache.get(path);if(!c)throw{code:"invalid_argument"};return db._set(path,{...c,...d})},delete:()=>db._set(path,null),
      onSnapshot:next=>db._sub(path,()=>setTimeout(()=>next(snap()),0))}}
  collection(path){const db=this;
    const docs=()=>{const pre=path+"/",out=[];for(const [p,d] of db.cache)if(p.startsWith(pre)&&!p.slice(pre.length).includes("/"))out.push({id:p.slice(pre.length),exists:true,data:()=>d});return out};
    return {path,doc:id=>db.doc(path+"/"+(id||newId("c"))),
      get:async()=>{const d=docs();return {docs:d,size:d.length,empty:!d.length}},
      onSnapshot:next=>db._sub(path,()=>setTimeout(()=>{const d=docs();next({docs:d,size:d.length,empty:!d.length,metadata:{fromCache:false}})},0))}}
  asset(id){ // photos are fetched one by one when shown
    const p="assets/"+id; if(this.cache.has(p)) return this.cache.get(p).url;
    if(!this.assetWait.has(id)) this.assetWait.set(id,(this.token?sb.rpc("shared_asset",{t:this.token,p}):sb.from("docs").select("data").eq("map_id",this.map).eq("path",p).maybeSingle())
      .then(({data})=>{const d=this.token?data:data?.data;if(d){this.cache.set(p,d);if(S.sel.type==="place"){const pl=S.places.get(S.sel.id);if(pl)renderPlace(pl)}}}).catch(()=>{}));
    return "";
  }
}
const CloudAssets={async upload(blob){const url=await shrinkToDataUrl(blob);const id=newId("a");await S.db._set("assets/"+id,{url});S.db.cache.set("assets/"+id,{url});return {id,url}}};

/* which map is open, and who we are */
S.acct={user:null,maps:[],map:null,role:null,share:null};
const OAUTH_LABEL={yandex:["custom:yandex","Войти через Яндекс ID"],google:["google","Войти через Google"]};
function oauthList(){return (CFG.oauth||[]).filter(k=>OAUTH_LABEL[k]).map(k=>({id:OAUTH_LABEL[k][0],label:OAUTH_LABEL[k][1]}))}
function oauthErrorFromUrl(){const u=new URL(location.href),h=new URLSearchParams(location.hash.slice(1));
  const e=u.searchParams.get("error_description")||h.get("error_description")||u.searchParams.get("error")||h.get("error");
  if(!e) return; ["error","error_code","error_description"].forEach(k=>u.searchParams.delete(k));
  history.replaceState(null,"",u.pathname+(u.search||""));
  setTimeout(()=>status(/access_denied|denied/i.test(e)?"Вход отменён.":"Войти не получилось. Попробуйте ещё раз или войдите по почте.",6000),800)}
function addFromUrl(){const u=new URL(location.href),q=u.searchParams;
  const t=[q.get("add"),q.get("addtext"),q.get("addtitle")].filter(Boolean); if(!t.length) return;
  ["add","addtext","addtitle"].forEach(k=>q.delete(k)); history.replaceState(null,"",u.pathname+(q.toString()?"?"+q:"")+u.hash);
  const sp=splitShared(t.join("\n")); setTimeout(()=>{openAdd();const i=$("#addUrl");if(!i)return;i.value=sp.url;if(sp.name)$("#addName").value=sp.name;i.dispatchEvent(new Event("input"))},900)}
function shareTokenFromUrl(){const u=new URL(location.href);return u.searchParams.get("share")}
function dropShareParam(){const u=new URL(location.href);if(u.searchParams.has("share")){u.searchParams.delete("share");history.replaceState(null,"",u.pathname+(u.search?u.search:"")+u.hash)}}
async function myMaps(){
  const {data,error}=await sb.from("map_members").select("role,map_id,maps(id,name,owner)").eq("user_id",S.acct.user.id);
  if(error) throw error; return (data||[]).filter(r=>r.maps).map(r=>({id:r.maps.id,name:r.maps.name,owner:r.maps.owner,role:r.role}));
}
async function openCloud(){
  sb=window.supabase.createClient(CFG.supabaseUrl,CFG.supabaseKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:"pkce"}});
  oauthErrorFromUrl();
  const {data:{session}}=await sb.auth.getSession();
  S.acct.user=session?.user||null;
  homeCountryCheck(S.acct.user);
  recordConsent(S.acct.user);
  sb.auth.onAuthStateChange((ev,s)=>{const was=S.acct.user?.id||null,now=s?.user?.id||null;if(ev==="SIGNED_OUT"||(ev==="SIGNED_IN"&&was!==now))setTimeout(()=>location.reload(),50)});
  const tok=shareTokenFromUrl();
  if(tok&&S.acct.user){ // joining a shared map
    try{const {data:mid,error}=await sb.rpc("accept_invite",{t:tok});if(error)throw error;localStorage.setItem("atlas-map",mid);dropShareParam();status("Карта добавлена в твои карты",4000)}
    catch(e){status("Ссылка не работает: её отозвали или она неверная",6000);dropShareParam()}
  }
  if(tok&&!S.acct.user){ // a look without an account
    try{const db=new CloudDB(null,{token:tok,readonly:true});await db.load();S.acct.share={token:tok,role:db.info.role,name:db.info.map.name};S.acct.map={id:db.map,name:db.info.map.name};S.acct.role="viewer";return db}
    catch(e){status("Ссылка не работает: её отозвали или она неверная",6000);dropShareParam()}
  }
  if(!S.acct.user) return null;
  let maps=await myMaps();
  if(!maps.some(m=>m.role==="owner")){const {data,error}=await sb.from("maps").insert({name:"Мой атлас"}).select().single();if(!error){maps=await myMaps()}}
  S.acct.maps=maps;
  let want=null;try{want=localStorage.getItem("atlas-map")}catch(e){}
  const m=maps.find(x=>x.id===want)||maps.find(x=>x.role==="owner")||maps[0];
  if(!m) return null;
  S.acct.map=m; S.acct.role=m.role;
  const db=new CloudDB(m.id,{readonly:m.role==="viewer"}); await db.load(); return db;
}
function switchMap(id){try{localStorage.setItem("atlas-map",id)}catch(e){}location.reload()}
function localHasData(){for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&(k.startsWith("atlas:")||k.startsWith("atlas-asset:")))return true}return false}
function localRows(){const rows=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k)continue;let v;try{v=JSON.parse(localStorage.getItem(k))}catch(e){v=localStorage.getItem(k)}
  if(k.startsWith("atlas:"))rows.push({path:k.slice(6),data:v});else if(k.startsWith("atlas-asset:"))rows.push({path:"assets/"+k.slice(12),data:{url:localStorage.getItem(k)}})}return rows}
async function uploadRows(rows,what){
  if(!(S.db instanceof CloudDB)||S.db.ro){status("Сюда нельзя записывать");return false}
  status(`Переношу ${what}…`,0);
  try{await S.db.putMany(rows);status(`Готово: перенесено ${rows.length} ${ruPlural(rows.length,"запись","записи","записей")}`,5000);return true}
  catch(e){status("Не получилось перенести, попробуй ещё раз",6000);return false}
}

