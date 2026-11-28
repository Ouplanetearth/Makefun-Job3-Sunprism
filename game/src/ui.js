// The DOM side of the game: the title card, the crisp HUD (relic pips, tide clock, score, hotbar) and
// the victory/defeat summary. Everything is written once per change and read from the run state; the
// buttons call back into main.js so the canvas stays the only place the game is simulated.
import { HOTBAR, RELIC_COUNT, TIDE_MAX, TIDE_PERIOD } from './config.js';

const ICONS = {
  pick: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M7 25 21 11" stroke="#c58a4c" stroke-width="3.4" stroke-linecap="round"/><path d="M11 9c5-4 11-3 15 1-4-1-8 0-11 3-2-2-3-3-4-4z" fill="#dfe6f2"/><path d="M11 9c4-5 12-4 15 1" stroke="#8ff5ff" stroke-width="1.4" fill="none" opacity=".9"/></svg>`,
  stone: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 6 27 12 16 18 5 12z" fill="#c8cede"/><path d="M5 12 16 18v9L5 21z" fill="#8d96a8"/><path d="M27 12 16 18v9l11-6z" fill="#6d7688"/><path d="M11 10.5 16 8l5 2.5-5 2.6z" fill="#e8edf7" opacity=".5"/></svg>`,
  mirror: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 24 20 6l4 2.4L12 26.4z" fill="#8ff5ff" opacity=".28"/><path d="M10 23 21 7l3 2-11 16z" fill="#bffaff"/><path d="M12 22 21 9" stroke="#fff" stroke-width="1.6" opacity=".85"/><circle cx="24" cy="9" r="2.4" fill="#ffe9a8"/></svg>`,
  prism: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 5 28 25H4z" fill="#ff8fd6" opacity=".22"/><path d="M16 7 25 23H7z" fill="#ffc8ec"/><path d="M16 7 16 23H7z" fill="#b06ad6"/><path d="M16 7 25 23 16 23z" fill="#ffca63" opacity=".85"/><path d="M16 7v16" stroke="#fff6dc" stroke-width="1.1" opacity=".8"/></svg>`,
  torch: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 27V15" stroke="#b7834f" stroke-width="3" stroke-linecap="round"/><path d="M16 4c4 4 6 6 6 9a6 6 0 1 1-12 0c0-3 2-5 6-9z" fill="#ff9d3d"/><path d="M16 8c2 2 3 4 3 5.6a3 3 0 1 1-6 0c0-1.6 1-3.4 3-5.6z" fill="#ffe9a8"/><circle cx="16" cy="14" r="9" fill="#ffca63" opacity=".12"/></svg>`,
};

const emptyPips = () => Array.from({ length: RELIC_COUNT }, () => '<span class="pip"></span>').join('');
const fmtTime = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export function createUi() {
  const el = {
    hud: document.getElementById('hud'),
    title: document.getElementById('title'),
    end: document.getElementById('end'),
    start: document.getElementById('start'),
    restart: document.getElementById('restart'),
    pips: document.getElementById('relic-pips'),
    relicCount: document.getElementById('relic-count'),
    tideCount: document.getElementById('tide-count'),
    tideValue: document.getElementById('tide-value'),
    tideLevel: document.getElementById('tide-level'),
    tideFill: document.getElementById('tide-fill'),
    score: document.getElementById('score'),
    toast: document.getElementById('toast'),
    hotbar: document.getElementById('hotbar'),
    endCard: document.getElementById('end-card'),
    endKicker: document.getElementById('end-kicker'),
    endTitle: document.getElementById('end-title'),
    endLine: document.getElementById('end-line'),
    endRelics: document.getElementById('end-relics'),
    endMined: document.getElementById('end-mined'),
    endPlaced: document.getElementById('end-placed'),
    endTime: document.getElementById('end-time'),
    endScore: document.getElementById('end-score'),
  };

  const cache = new Map();
  const callbacks = { onStart: () => {}, onRestart: () => {}, onSelect: () => {} };

  el.pips.innerHTML = emptyPips();

  el.hotbar.innerHTML = HOTBAR.map((item, i) => `
    <div class="slot" data-slot="${i}">
      <span class="key">${i + 1}</span>
      <span class="count" data-count="${i}"></span>
      <span class="icon">${ICONS[item.kind] ?? ''}</span>
      <span class="name">${item.name}</span>
    </div>`).join('');
  const slots = [...el.hotbar.querySelectorAll('.slot')];
  const counts = HOTBAR.map((_, i) => el.hotbar.querySelector(`[data-count="${i}"]`));
  slots.forEach((slot, i) => slot.addEventListener('click', () => callbacks.onSelect(i)));

  el.start.addEventListener('click', (event) => {
    event.stopPropagation();
    callbacks.onStart();
  });
  el.restart.addEventListener('click', (event) => {
    event.stopPropagation();
    callbacks.onRestart();
  });

  function set(key, node, value, prop = 'textContent') {
    if (cache.get(key) === value) return;
    cache.set(key, value);
    node[prop] = value;
  }

  function update(game) {
    const { run } = game;
    const lit = game.litCount();
    set('relics', el.relicCount, `${lit} / ${RELIC_COUNT}`);
    const pips = el.pips.children;
    game.relics.forEach((relic, i) => {
      const cls = `pip${relic.lit ? ' lit' : relic.drowned ? ' lost' : ''}`;
      if (pips[i].className !== cls) pips[i].className = cls;
    });
    const seconds = Math.max(0, Math.ceil(run.nextSurge));
    set('tideCount', el.tideCount, String(seconds));
    set('tideLevel', el.tideLevel, `LV ${Math.min(TIDE_MAX, Math.ceil(run.tide + (run.tideTarget > run.tide ? 0.35 : 0)))} / ${TIDE_MAX}`);
    set('tideFill', el.tideFill, `${Math.max(0, Math.min(100, (run.nextSurge / TIDE_PERIOD) * 100))}%`, 'style.width');
    const danger = run.nextSurge <= 5 || run.tideTarget >= TIDE_MAX - 1;
    if (el.tideValue.classList.contains('danger') !== danger) el.tideValue.classList.toggle('danger', danger);
    set('score', el.score, String(run.score));

    HOTBAR.forEach((item, i) => {
      const count = item.kind === 'pick' ? '∞' : String(run.inventory[item.cost ? Object.keys(item.cost)[0] : 'stone'] ?? 0);
      counts[i].textContent = count;
      const empty = item.kind !== 'pick' && count === '0';
      if (slots[i].classList.contains('empty') !== empty) slots[i].classList.toggle('empty', empty);
      if (slots[i].classList.contains('active') !== (i === run.selected)) slots[i].classList.toggle('active', i === run.selected);
    });

    const shown = run.toast.life > 0;
    if (shown) set('toastText', el.toast, run.toast.text);
    if (el.toast.classList.contains('show') !== shown) el.toast.classList.toggle('show', shown);
  }

  function showTitle() {
    el.title.classList.remove('hidden');
    el.hud.classList.add('hidden');
    el.end.classList.add('hidden');
    cache.clear();
  }

  function showPlay() {
    el.title.classList.add('hidden');
    el.end.classList.add('hidden');
    el.hud.classList.remove('hidden');
    cache.clear();
  }

  function showEnd(result) {
    el.end.classList.remove('hidden');
    el.hud.classList.remove('hidden');
    el.endCard.classList.toggle('lost', !result.won);
    el.endKicker.textContent = result.won ? 'The Valley Blazes' : 'The Tide Has Won';
    el.endTitle.textContent = result.won ? 'All Six Relics Lit' : 'Swallowed By Shadow';
    el.endLine.textContent = result.won
      ? 'Golden light floods every spire and the shadow-tide breaks against the dawn.'
      : 'The valley floor is gone beneath the dark. One more mirror, one more minute of light.';
    el.endRelics.textContent = `${result.relics} / ${RELIC_COUNT}`;
    el.endMined.textContent = String(result.mined);
    el.endPlaced.textContent = String(result.placed);
    el.endTime.textContent = fmtTime(result.time);
    el.endScore.textContent = String(result.score);
  }

  return {
    update,
    showTitle,
    showPlay,
    showEnd,
    on: (name, fn) => { callbacks[name] = fn; },
    startButton: el.start,
  };
}
