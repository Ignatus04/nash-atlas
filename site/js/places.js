"use strict";
/* ---------- places: db ---------- */
async function placeDoc(p){const k=await markerCountry(+p.lat,+p.lng);return {name:String(p.name).slice(0,140),lat:+p.lat,lng:+p.lng,status:p.status??"want",tags:p.tags||[],note:p.note||"",url:safeUrl(p.url),city:p.city||"",list:p.list||"",why:p.why||"",approx:!!p.approx,k:k||"",by:S.me||null,at:Date.now()}}
async function addPlace(p){
  const doc=await placeDoc(p);
  if(!S.db){const id="local-"+Date.now()+Math.random().toString(36).slice(2,6);S.dbPlaces.set(id,{id,...doc});rebuildPlaces();scheduleOverlay();return id}
  const ref=S.db.collection("places").doc(); await ref.set(doc); S.dbPlaces.set(ref.id,{id:ref.id,...doc}); rebuildPlaces(); scheduleOverlay(); return ref.id;
}
function applySeed(lists,quiet){
  S.lists=lists||[]; S.seed=new Map();
  for(const L of S.lists) for(const [id,name,lat,lng,k] of L.items) S.seed.set(id,{id,name,lat,lng,k,list:L.name,status:"want",tags:[],note:"",seed:true});
  if(quiet) return; S._pc=null; rebuildPlaces(); scheduleOverlay(); if(S.sel.type==="home") renderHome();
}
function subscribePlaces(){
  if(!S.db) return;
  // the base lists of places belong to the map (a copy restored from a backup or imported); the file version ships its own
  S.db.doc("meta/seed").onSnapshot(s=>{const L=s.exists?s.data()?.lists:null;if(L)applySeed(L);else if(S.lists!==S.baseLists)applySeed(S.baseLists)});
  const to=setTimeout(()=>status("Не получается загрузить наши места, данные могут быть неполными",6000),10000);
  S.db.collection("places").onSnapshot(snap=>{
    if(!snap.metadata.fromCache) clearTimeout(to);
    S.dbPlaces=new Map(snap.docs.map(d=>[d.id,{id:d.id,...d.data()}])); rebuildPlaces();
    scheduleOverlay();
    // «Мои места» open: redraw only when places were added or removed (a changed mark is already shown), keeping the scroll
    if(S.tab==="places"){const ids=[...S.places.keys()].join();if(ids!==S._plIds){S._plIds=ids;const sc=$("#pbody").scrollTop;renderPlacesTab();$("#pbody").scrollTop=sc}}
    else if(S.tab!=="profile"&&S.sel.type==="home") renderHome();
  },e=>{clearTimeout(to);status("Наши места сейчас недоступны",6000)});
}

