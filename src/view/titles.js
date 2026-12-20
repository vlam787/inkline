// Board titles (cosmetics.js title slot): a short tag beside a name on the leaderboards, styled by rarity.
// Plain ink, blue, red with a drip under the last letter, or gold with a slow shine running across it.
import { itemById } from '../cosmetics.js';

const CSS = `
.btitle{display:inline-block;margin-left:.5em;padding:0 .35em;font:700 .72em/1.5 inherit;letter-spacing:.04em;text-transform:uppercase;vertical-align:middle;white-space:nowrap;border:1.5px solid currentColor;border-radius:2px;color:var(--ink,#0d0c0b)}
.btitle.rare{color:#2f6fd6}
.btitle.epic{color:var(--red,#e0301e);position:relative}
.btitle.epic::after{content:'';position:absolute;right:.45em;bottom:-.45em;width:.28em;height:.5em;background:currentColor;border-radius:0 0 50% 50%/0 0 70% 70%}
.btitle.legendary{color:#9a7420;border-color:#c9a45c;background:linear-gradient(100deg,#f6e7b8 0 40%,#fffaf0 48%,#f6e7b8 56% 100%) 0 0/300% 100%;animation:btshine 3.2s linear infinite}
@keyframes btshine{from{background-position:150% 0}to{background-position:-150% 0}}
/* Mythic: each set's own colours, moving through the letters, a glow that breathes and a border that runs round */
.btitle.mythic{--a:#fff;--b:#888;--c:#000;position:relative;color:transparent;border:0;padding:.05em .45em;isolation:isolate;
  background:linear-gradient(90deg,var(--a),var(--b),var(--c),var(--b),var(--a)) 0 0/250% 100%;-webkit-background-clip:text;background-clip:text;
  animation:btflow 2.4s linear infinite;filter:drop-shadow(0 0 .25em color-mix(in srgb,var(--b) 70%,transparent))}
.btitle.mythic::before{content:'';position:absolute;inset:0;z-index:-1;padding:1.5px;border-radius:2px;
  background:conic-gradient(from var(--ang,0deg),var(--a),var(--b),var(--c),var(--b),var(--a));
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;animation:btspin 3s linear infinite}
.btitle.mythic::after{content:'✦';position:absolute;right:-.55em;top:-.6em;font-size:.8em;color:var(--a);-webkit-text-fill-color:var(--a);animation:bttwinkle 1.6s ease-in-out infinite}
.btitle.mythic[data-m=x-dragon]{--a:#ffe08a;--b:#e0a91b;--c:#c8342a}
.btitle.mythic[data-m=x-night]{--a:#ffffff;--b:#8fa8ff;--c:#6b3fd6}
.btitle.mythic[data-m=x-storm]{--a:#ffffff;--b:#7fe7ff;--c:#2f6fd6}
.btitle.mythic[data-m=x-ember]{--a:#fff1a8;--b:#ff8a1e;--c:#d8241a}
.btitle.mythic[data-m=x-void]{--a:#e9d8ff;--b:#9b5cff;--c:#1a0f2e}
@property --ang{syntax:'<angle>';inherits:false;initial-value:0deg}
@keyframes btflow{to{background-position:-250% 0}}
@keyframes btspin{to{--ang:360deg}}
@keyframes bttwinkle{0%,100%{opacity:.2;transform:scale(.6) rotate(0)}50%{opacity:1;transform:scale(1.1) rotate(45deg)}}
@media(prefers-reduced-motion:reduce){.btitle.legendary,.btitle.mythic,.btitle.mythic::before,.btitle.mythic::after{animation:none}}`;
let styled = false;
/** an element for title id (or null for no title) */
export function titleEl(id) {
  const it = itemById(id);
  if (!it || (it.slot !== 'title' && it.slot !== 'mythic')) return null;
  if (!styled && typeof document !== 'undefined') { const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); styled = true; }
  const e = document.createElement('span'); e.className = `btitle ${it.tier}`; if (it.tier === 'mythic') e.dataset.m = it.id; e.textContent = it.name; return e;
}
