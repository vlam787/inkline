// A Mythic finisher is an event: cinematic bars close in, and the set's name sweeps across the screen in its own
// colours over a brush stroke, while the finisher plays out in the world behind.

const LOOK = {
  'x-dragon': { ink: '#0d0c0b', a: '#e0a91b', b: '#c8342a', glow: 'rgba(224,169,27,.55)' },
  'x-night': { ink: '#060a22', a: '#dfe8ff', b: '#7b5cff', glow: 'rgba(123,92,255,.55)' },
  'x-storm': { ink: '#0c1830', a: '#bfe6ff', b: '#3f8fe6', glow: 'rgba(63,143,230,.6)' },
  'x-ember': { ink: '#1a0c06', a: '#ffd27a', b: '#ff5a10', glow: 'rgba(255,90,16,.6)' },
  'x-void': { ink: '#07030f', a: '#f0e0ff', b: '#8a3cf0', glow: 'rgba(138,60,240,.6)' },
};
let el = null, timer = 0;

function build() {
  el = document.createElement('div'); el.className = 'fb'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<i class="fbBar fbTop"></i><i class="fbBar fbBot"></i><div class="fbName"><span class="fbStroke"></span><b></b></div>';
  const css = document.createElement('style');
  css.textContent = `
.fb{position:fixed;inset:0;pointer-events:none;z-index:5;opacity:0;transition:opacity .25s}
.fb.on{opacity:1}
body.fbOn #hud{opacity:0;transition:opacity .25s}
.fbBar{position:absolute;left:0;right:0;height:11vh;background:#050505;transform:scaleY(0);transition:transform .45s cubic-bezier(.2,.9,.3,1)}
.fbTop{top:0;transform-origin:top}.fbBot{bottom:0;transform-origin:bottom}
.fb.on .fbBar{transform:scaleY(1)}
.fbName{position:absolute;left:0;right:0;bottom:15vh;display:grid;justify-items:center;opacity:0}
.fb.on .fbName{animation:fbIn 2.5s cubic-bezier(.15,.9,.25,1) .35s forwards}
@keyframes fbIn{0%{opacity:0;transform:translateX(-14vw) skewX(-12deg)}14%{opacity:1;transform:translateX(1vw) skewX(-4deg)}24%{transform:none}82%{opacity:1;transform:translateX(2vw)}100%{opacity:0;transform:translateX(9vw) skewX(8deg)}}
.fbStroke{position:absolute;top:50%;left:50%;width:min(78vw,980px);height:9vh;margin:-6vh 0 0 calc(min(78vw,980px) / -2);background:var(--fbInk);clip-path:polygon(2% 30%,9% 6%,40% 14%,72% 2%,97% 18%,100% 58%,93% 92%,60% 82%,30% 98%,4% 84%,0 60%);transform:scaleX(0);transform-origin:left;box-shadow:0 0 60px var(--fbGlow)}
.fb.on .fbStroke{animation:fbStroke .5s cubic-bezier(.3,.9,.3,1) .3s forwards}
@keyframes fbStroke{to{transform:scaleX(1)}}
.fbName b{position:relative;font:800 clamp(40px,7.4vw,108px)/1 "Oxanium",sans-serif;letter-spacing:.06em;text-transform:uppercase;background:linear-gradient(100deg,var(--fbB) 0%,var(--fbA) 35%,#fff 50%,var(--fbA) 65%,var(--fbB) 100%);background-size:250% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 18px var(--fbGlow)) drop-shadow(0 4px 0 #000);animation:fbShine 1.6s linear .5s infinite}
@keyframes fbShine{from{background-position:120% 0}to{background-position:-130% 0}}
@media (prefers-reduced-motion:reduce){.fb.on .fbName{animation:none;opacity:1}.fbName b{animation:none}}`;
  document.head.append(css); document.body.append(el);
}

/** show the bars and the set's name for a finisher (ms: how long the finisher runs) */
export function showFinisherBanner(id, name, ms = 2800) {
  if (!el) build();
  const L = LOOK[id] || LOOK['x-dragon'];
  el.style.setProperty('--fbInk', L.ink); el.style.setProperty('--fbA', L.a); el.style.setProperty('--fbB', L.b); el.style.setProperty('--fbGlow', L.glow);
  el.querySelector('b').textContent = name;
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); document.body.classList.add('fbOn');
  clearTimeout(timer); timer = setTimeout(hideFinisherBanner, ms);
}
export function hideFinisherBanner() { clearTimeout(timer); el?.classList.remove('on'); document.body.classList.remove('fbOn'); }
