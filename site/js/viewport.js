"use strict";
/* A single mobile viewport owns the map, sheet and bottom navigation. */
let viewportFrame=0;
function syncMobileViewport(){
  cancelAnimationFrame(viewportFrame);viewportFrame=requestAnimationFrame(()=>{
    const root=document.documentElement;
    if(innerWidth>860||root.classList.contains("ios-native")){root.style.removeProperty("--app-height");root.style.removeProperty("--app-top");return}
    const vv=window.visualViewport;if(vv&&Math.abs(vv.scale-1)>.02)return;
    const height=vv?vv.height:innerHeight,top=vv?vv.offsetTop:0;
    const before=root.style.getPropertyValue("--app-height");
    root.style.setProperty("--app-height",height+"px");root.style.setProperty("--app-top",top+"px");
    if(before&&before!==height+"px")dispatchEvent(new Event("resize"));
  });
}
window.visualViewport?.addEventListener("resize",syncMobileViewport);
window.visualViewport?.addEventListener("scroll",syncMobileViewport);
addEventListener("resize",syncMobileViewport);addEventListener("pageshow",syncMobileViewport);
syncMobileViewport();
if(new URLSearchParams(location.search).has("layout")){
  const out=document.createElement("output");out.style.cssText="position:fixed;left:6px;top:6px;z-index:10000;pointer-events:none;white-space:pre-wrap;max-width:calc(100% - 12px);padding:8px;border-radius:8px;background:#08111cee;color:#bfe3ff;font:11px/1.4 monospace";document.body.appendChild(out);
  const report=()=>{const a=document.querySelector("#app").getBoundingClientRect(),n=document.querySelector(".tabbar").getBoundingClientRect(),v=window.visualViewport;
    out.textContent=`β ${window.ATLAS_VER||"local"} · ${document.documentElement.classList.contains("ios-native")?"native-safe":"measured"}
${navigator.standalone?"standalone":"browser"} · reduced-motion: ${matchMedia("(prefers-reduced-motion: reduce)").matches}
screen ${screen.width}×${screen.height} · inner ${innerWidth}×${innerHeight}
visual ${v?.width}×${v?.height} top ${v?.offsetTop}
app ${Math.round(a.top)}…${Math.round(a.bottom)} · nav ${Math.round(n.top)}…${Math.round(n.bottom)}`};
  setInterval(report,1000);report();
}

