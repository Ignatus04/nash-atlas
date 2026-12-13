"use strict";
/* ---------- install the online app ---------- */
let installPrompt=null, installedThisSession=false;
const appDisplay=matchMedia("(display-mode: standalone)");
function appInstalled(){return installedThisSession||appDisplay.matches||navigator.standalone===true||matchMedia("(display-mode: fullscreen)").matches}
function installEntry(){return !window.isSecureContext||appInstalled()?"":`<button class="ap-item" data-install>${ic("down")}<span>Установить приложение<small>«Наш атлас» на главном экране телефона</small></span></button>`}
function refreshInstall(){
  document.querySelectorAll("[data-install]").forEach(b=>b.hidden=appInstalled());
  const b=document.querySelector("#installNow");if(b)b.hidden=!installPrompt||appInstalled();
  if(appInstalled()&&document.querySelector("#installBox"))document.querySelector("#installBox [data-close]")?.click();
}
addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;refreshInstall()});
addEventListener("appinstalled",()=>{installedThisSession=true;installPrompt=null;refreshInstall()});
appDisplay.addEventListener?.("change",refreshInstall);
// Delegation also covers profile and home panels redrawn after navigation.
document.addEventListener("click",e=>{if(e.target.closest("[data-install]"))openInstall()});
function installInstructions(){return `<div class="install-steps"><section><h3>Андроид</h3><p>Откройте сайт в Chrome → меню ⋮ → «Установить приложение» или «Добавить на главный экран» → подтвердите установку.</p></section><section><h3>Айфон</h3><p>Откройте сайт в Safari → «Поделиться» → «На экран Домой» → «Добавить». Если есть переключатель «Открывать как веб-приложение», включите его.</p></section></div>`}
// Runs independently of country data and of CSS keyframe/easing support.
function playInstallScene(root){
  const scene=root.querySelector(".ga-install"),button=root.querySelector(".gi-play");if(!scene||!button)return;
  let timers=[],playing=false;
  const clear=()=>{timers.forEach(clearTimeout);timers=[]};
  const label=()=>{button.textContent=playing?"Пауза":"▶ Показать установку";button.setAttribute("aria-pressed",String(playing))};
  const later=(fn,ms)=>timers.push(setTimeout(()=>{if(scene.isConnected&&playing)fn();else clear()},ms));
  const cycle=()=>{
    if(document.hidden){later(cycle,600);return}
    scene.className="ga ga-install gi-running";
    later(()=>scene.classList.add("gi-tapping"),400);
    later(()=>scene.classList.add("gi-menu-open"),1200);
    later(()=>scene.classList.add("gi-select"),2400);
    later(()=>{scene.classList.remove("gi-menu-open","gi-tapping");scene.classList.add("gi-finished")},3600);
    later(cycle,6800);
  };
  button.onclick=()=>{clear();playing=!playing;label();if(playing)cycle()};
  // Reduced motion keeps autoplay off. Explicit playback still explains every step,
  // with the global reduced-motion rule removing movement between these states.
  playing=!matchMedia("(prefers-reduced-motion: reduce)").matches;label();if(playing)cycle();
}

function iosShareIcon(){return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V2m-4 4 4-4 4 4M7 10H4v12h16V10h-3"/></svg>`}
function installArt(){return `<div class="ga ga-install" aria-hidden="true">${[["Андроид","android"],["Айфон","ios"]].map(([name,os])=>`<div class="gi-col"><span>${name}</span><div class="gi-phone gi-${os}"><div class="gi-browser">nash-atlas.ru</div>${os==="android"?'<span class="gi-menu">⋮</span>':`<span class="gi-share">${iosShareIcon()}</span>`}<div class="gi-action"><b>+</b>${os==="android"?"Установить":"На экран Домой"}</div><div class="gi-icon"><svg viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="#13213a"/>
  <circle cx="256" cy="262" r="150" fill="none" stroke="#e9c46a" stroke-width="22"/>
  <ellipse cx="256" cy="262" rx="62" ry="150" fill="none" stroke="#e9c46a" stroke-width="16"/>
  <path d="M112 216h288M112 308h288" stroke="#e9c46a" stroke-width="16" stroke-linecap="round"/>
  <path d="M352 96c-36 0-62 27-62 61 0 44 62 105 62 105s62-61 62-105c0-34-26-61-62-61z" fill="#ff8a5c" stroke="#13213a" stroke-width="14"/>
  <circle cx="352" cy="158" r="20" fill="#13213a"/>
</svg></div><span class="gi-done">✓ На главном экране</span><i class="gi-tap"></i></div></div>`).join("")}</div><button type="button" class="gi-play" aria-pressed="false">▶ Показать установку</button>`}
function openInstall(){
  if(appInstalled())return;
  const {el,close}=modal("installBox",`<h2 id="installTitle">Атлас на главном экране</h2><div class="gd-art">${installArt()}</div><button class="btn primary" id="installNow" ${installPrompt?"":"hidden"}>Установить</button>${installInstructions()}<p class="install-note">Запускайте по иконке, в отдельном окне. Для работы нужен интернет. Войдите в аккаунт, чтобы открыть свои места.</p>`,{labelledby:"installTitle"});
  requestAnimationFrame(()=>playInstallScene(el.querySelector(".gd-art")));
  el.querySelector("#installNow").onclick=async()=>{
    const prompt=installPrompt;if(!prompt)return;
    installPrompt=null;const b=el.querySelector("#installNow");b.disabled=true;
    try{await prompt.prompt();const result=await prompt.userChoice;if(result.outcome==="accepted")close()}
    catch(e){status("Установите приложение через меню браузера.",5000)}
    finally{b.disabled=false;refreshInstall()}
  };
}

