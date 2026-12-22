// The stage reel on screen: a strip of stage cards sliding under a centre marker, fast at first and easing to a stop
// (reelplan.js has the motion), with a tick for every card that passes and a lock-in sound when it lands.
import { reelSchedule } from './reelplan.js';

const CARD = 168;   // px per card, gap included

export function createReelView(box, audio) {
  let raf = 0, timers = [];
  function stop() { cancelAnimationFrame(raf); for (const t of timers) clearTimeout(t); timers = []; }
  /** reel: { slots, land, quick }; label(stageId) -> text; elapsedMs: how far in it already is (a late screen catches up) */
  function spin(reel, label, elapsedMs = 0) {
    stop();
    box.replaceChildren();
    const win = document.createElement('div'); win.className = 'reelWin';
    const strip = document.createElement('div'); strip.className = 'reelStrip';
    const cards = reel.slots.map((id, i) => { const c = document.createElement('div'); c.className = 'reelCard'; c.dataset.i = i; c.textContent = label(id); strip.append(c); return c; });
    const mark = document.createElement('div'); mark.className = 'reelMark';
    win.append(strip, mark); box.append(win);
    const plan = reelSchedule(reel.slots.length, reel.land, reel.quick);
    const place = pos => { strip.style.transform = `translateX(${win.clientWidth / 2 - (pos + 0.5) * CARD}px)`; };
    const t0 = performance.now() - elapsedMs;
    for (const t of plan.tickTimes) if (t > elapsedMs && t < plan.durationMs) timers.push(setTimeout(() => audio.play('reelTick'), t - elapsedMs));
    return new Promise(resolve => {
      const done = () => { place(reel.land); cards[reel.land]?.classList.add('landed'); audio.play('reelLock'); resolve(); };
      if (elapsedMs >= plan.durationMs) { done(); return; }
      const step = () => {
        const t = performance.now() - t0;
        if (t >= plan.durationMs) { done(); return; }
        place(plan.at(t)); raf = requestAnimationFrame(step);
      };
      place(plan.at(elapsedMs)); raf = requestAnimationFrame(step);
    });
  }
  return { spin, stop };
}
