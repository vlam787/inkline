// The tester link: opening the game with ?tester asks for the tester phrase (see tester.js), and
// ?tester=off turns tester mode off in this browser. Either way the page then reloads without it,
// because the theme and the wallet read tester mode once, when the game starts.
import { isTesterOn, unlockTester, lockTester, testerAsk } from '../tester.js';

const gate = document.getElementById('testerGate'), $ = id => document.getElementById(id);

// the files that read tester mode: fetched fresh first, so a browser still holding copies from before an
// update (GitHub Pages lets it keep them 10 minutes) doesn't reload into code that ignores tester mode
const READERS = ['src/tester.js', 'src/theme.js', 'src/main.js', 'src/view/walletui.js', 'src/view/customui.js', 'src/view/testergate.js'];
async function reloadClean() {
  await Promise.all(READERS.map(f => fetch(f, { cache: 'reload' }).catch(() => null)));
  const u = new URL(location.href); u.searchParams.delete('tester');
  location.replace(u.toString());
}

const ask = testerAsk();
if (ask === 'off') { lockTester(); reloadClean(); }
else if (ask === 'ask' && isTesterOn()) reloadClean();   // already on in this browser
else if (ask === 'ask' && gate) {
  gate.classList.add('show');
  const input = $('tgPhrase'), msg = $('tgMsg');
  setTimeout(() => input.focus(), 50);
  // typing here is not playing: keep keys away from the game
  for (const t of ['keydown', 'keyup']) gate.addEventListener(t, e => { if (e.key !== 'Escape') e.stopPropagation(); });
  $('tgForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (await unlockTester(input.value)) { msg.textContent = 'Tester mode is on. Reloading…'; reloadClean(); return; }
    msg.textContent = 'That isn\u2019t the tester phrase.'; input.select();
  });
  const close = () => { gate.classList.remove('show'); const u = new URL(location.href); u.searchParams.delete('tester'); history.replaceState(null, '', u); };
  $('tgClose').addEventListener('click', close);
  gate.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
}
