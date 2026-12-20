import { accent } from '../accent.js';

// Gate styles also play on the results card, where you are looking when a run ends:
// Finish Ribbon: a ribbon stretched across the card snaps in the middle and its two ends swing down and fall away.
// Printing Press: the big time itself is stamped onto the card in ink, hard enough to jolt it, and stays there.

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let timers = [];

/** play gate style id on card (the results card element); time: the run's time as text; sound(name) plays a sound */
export function cardFinish(card, id, time, sound = () => {}) {
  for (const t of timers) clearTimeout(t); timers = [];
  if (!card) return;
  card.querySelectorAll('.cfRibbon,#pressStamp').forEach(e => e.remove());
  card.classList.remove('cfJolt'); card.querySelector('#resTime')?.classList.remove('cfStamped');
  if ((id !== 'g-ribbon' && id !== 'g-press')) return;
  const later = (ms, fn) => timers.push(setTimeout(fn, reduced() ? 0 : ms));
  if (id === 'g-ribbon') {
    const r = document.createElement('div'); r.className = 'cfRibbon'; r.style.setProperty('--acc', accent.hex);
    const at = card.querySelector('#resTime'); if (at) r.style.top = `${at.offsetTop + at.offsetHeight / 2 - 17}px`;
    r.innerHTML = '<i class="cfL"></i><i class="cfR"></i>';
    card.append(r);
    later(650, () => { r.classList.add('cut'); sound('crack'); sound('snikt'); });
    later(2600, () => r.classList.add('gone'));
    later(3200, () => r.remove());
  } else {
    // the stamp comes down right where the big time is, with the same text, and takes its place
    const big = card.querySelector('#resTime'), st = document.createElement('div'); st.id = 'pressStamp'; st.textContent = time || big?.textContent || '';
    if (big) { big.classList.add('cfStamped'); st.style.left = `${big.offsetLeft - 16}px`; st.style.top = `${big.offsetTop - 8}px`; }
    card.append(st);
    later(380, () => { card.classList.remove('cfJolt'); void card.offsetWidth; card.classList.add('cfJolt'); sound('thud'); sound('heavyClang'); });
  }
}
