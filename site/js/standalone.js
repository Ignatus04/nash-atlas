"use strict";
/* ---------- standalone (opened outside Claude) ---------- */
const DEFACTO=new Set(["XU","XA","XO","XT","XN"]);
const STANDALONE=!(window.claude&&typeof window.claude.use==="function");
const dataRequests=new Map();
function getData(n){if(dataRequests.has(n))return dataRequests.get(n);const p=loadData(n).catch(e=>{dataRequests.delete(n);throw e});dataRequests.set(n,p);return p}
function resourceUrl(path){const v=window.ATLAS_ASSETS?.[path]||window.ATLAS_VER;return path+(v?"?v="+v:"")}
function loadData(n){if(window.__DATA&&window.__DATA[n])return Promise.resolve(window.__DATA[n]);return fetch(resourceUrl("data/"+n+".json")).then(r=>{if(!r.ok)throw new Error(n);return r.json()})}
class LocalDB{
  constructor(){this.k="atlas:";this.subs=new Map()}
  _get(p){try{const v=localStorage.getItem(this.k+p);return v?JSON.parse(v):null}catch(e){return null}}
  _set(p,v){try{if(v===null)localStorage.removeItem(this.k+p);else localStorage.setItem(this.k+p,JSON.stringify(v))}catch(e){throw {code:"quota_exceeded"}}this._emit(p)}
  _emit(p){const col=p.split("/").slice(0,-1).join("/");for(const [key,fns] of this.subs)if(key===p||key===col)fns.forEach(f=>f())}
  _sub(key,fn){(this.subs.get(key)||this.subs.set(key,new Set()).get(key)).add(fn);fn();return()=>this.subs.get(key).delete(fn)}
  doc(path){const db=this,id=path.split("/").pop();
    const snap=()=>{const d=db._get(path);return {id,exists:!!d,data:()=>d||undefined,metadata:{fromCache:false,hasPendingWrites:false}}};
    return {id,path,get:async()=>snap(),set:async d=>db._set(path,d),update:async d=>{const c=db._get(path);if(!c)throw{code:"invalid_argument"};db._set(path,{...c,...d})},delete:async()=>db._set(path,null),
      onSnapshot:next=>db._sub(path,()=>setTimeout(()=>next(snap()),0))}}
  collection(path){const db=this;
    const docs=()=>{const pre=db.k+path+"/",out=[];for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key&&key.startsWith(pre)&&!key.slice(pre.length).includes("/")){let d=null;try{d=JSON.parse(localStorage.getItem(key))}catch(e){}if(d)out.push({id:key.slice(pre.length),exists:true,data:()=>d})}}return out};
    return {path,doc:id=>db.doc(path+"/"+(id||("l"+Date.now().toString(36)+Math.random().toString(36).slice(2,7)))),
      get:async()=>{const d=docs();return {docs:d,size:d.length,empty:!d.length}},
      onSnapshot:next=>db._sub(path,()=>setTimeout(()=>{const d=docs();next({docs:d,size:d.length,empty:!d.length,metadata:{fromCache:false}})},0))}}
}
const LocalAssets={async upload(blob){
  const url=await new Promise(res=>{const img=new Image();img.onload=()=>{const k=Math.min(1,1000/Math.max(img.width,img.height));const c=document.createElement("canvas");c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext("2d").drawImage(img,0,0,c.width,c.height);res(c.toDataURL("image/jpeg",0.8))};img.src=URL.createObjectURL(blob)});
  const id="a"+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  try{localStorage.setItem("atlas-asset:"+id,url)}catch(e){throw {code:"quota_exceeded"}}
  return {id,url};
}};
function assetUrl(id){if(typeof CloudDB!=="undefined"&&S.db instanceof CloudDB)return S.db.asset(id)||localStorage.getItem("atlas-asset:"+id)||"";return STANDALONE?(localStorage.getItem("atlas-asset:"+id)||""):"/_blob/"+id}

