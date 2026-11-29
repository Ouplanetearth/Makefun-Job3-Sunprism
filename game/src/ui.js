// The DOM side of the game: the title card, the crisp HUD (shrine pips, live sun arc, tide clock,
// score/chain and hotbar), the mini-map and the victory/defeat summary. It is written once per
// change from the run state; the controls call back into main.js so the canvas stays the only place
// the valley is simulated.
import { HOTBAR, SHRINES, SUN_PHASES, TIDE_MAX, TIDE_PERIOD } from './config.js';

const ICONS = {
  pick: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M7 25 21 11" stroke="#c58a4c" stroke-width="3.4" stroke-linecap="round"/><path d="M11 9c5-4 11-3 15 1-4-1-8 0-11 3-2-2-3-3-4-4z" fill="#dfe6f2"/><path d="M11 9c4-5 12-4 15 1" stroke="#8ff5ff" stroke-width="1.4" fill="none" opacity=".9"/></svg>`,
  stone: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 6 27 12 16 18 5 12z" fill="#f0bd74"/><path d="M5 12 16 18v9L5 21z" fill="#b87a42"/><path d="M27 12 16 18v9l11-6z" fill="#8f5f34"/><path d="M11 10.5 16 8l5 2.5-5 2.6z" fill="#ffe3b0" opacity=".55"/></svg>`,
  mirror: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M8 24 20 6l4 2.4L12 26.4z" fill="#8ff5ff" opacity=".28"/><path d="M10 23 21 7l3 2-11 16z" fill="#bffaff"/><path d="M12 22 21 9" stroke="#fff" stroke-width="1.6" opacity=".85"/><circle cx="24" cy="9" r="2.4" fill="#ffe9a8"/></svg>`,
  prism: `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 5 28 25H4z" fill="#ff8fd6" opacity=".2"/><path d="M16 7 25 23H7z" fill="#ffc8ec"/><path d="M16 7 16 23H7z" fill="#b06ad6"/><path d="M16 7 25 23 16 23z" fill="#ffca63" opacity=".85"/><path d="M16 7v16" stroke="#fff6dc" stroke-width="1.1" opacity=".8"/></svg>`,
  converger: `<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="9.5" fill="none" stroke="#ffe9a8" stroke-width="2.2" opacity=".85"/><circle cx="16" cy="16" r="5.5" fill="none" stroke="#fff6dc" stroke-width="1.2" opacity=".7"/><circle cx="16" cy="5.4" r="2.4" fill="#ff5470"/><circle cx="25.4" cy="21" r="2.4" fill="#4ee08a"/><circle cx="6.6" cy="21" r="2.4" fill="#5aa8ff"/><circle cx="16" cy="16" r="2.6" fill="#fff3c2"/></svg>`,
};

const pipsHtml = () => SHRINES.map((shrine) => `<span class="pip" data-pip="${shrine.key}" style="--pip:${shrine.color}"></span>`).join('');

export function createUi() {
  const el = {
    hud: document.getElementById('hud'),
    title: document.getElementById('title'),
    end: document.getElementById('end'),
    chainBadge: document.getElementById('chain-badge'),
    minimap: document.getElementById('minimap'),
    start: document.getElementById('start'),
    restart: document.getElementById('restart'),
    pips: document.getElementById('shrine-pips'),
    shrineCount: document.getElementById('shrine-count'),
    sunSlider: document.getElementById('sun-slider'),
    sunName: document.getElementById('sun-name'),
    sunDir: document.getElementById('sun-dir'),
    tideCount: document.getElementById('tide-count'),
    tideFill: document.getElementById('tide-fill'),
    tideLevel: document.getElementById('tide-level'),
    score: document.getElementById('score'),
    toast: document.getElementById('toast'),
    hotbar: document.getElementById('hotbar'),
    endCard: document.getElementById('end-card'),
    endKicker: document.getElementById('end-kicker'),
    endTitle: document.getElementById('end-title'),
    endLine: document.getElementById('end-line'),
    endShrines: document.getElementById('end-shrines'),
    endChain: document.getElementById('end-chain'),
    endConvergers: document.getElementById('end-convergers'),
    endMirrors: document.getElementById('end-mirrors'),
    endSun: document.getElementById('end-sun'),
    endScore: document.getElementById('end-score'),
  };

  const mapCtx = el.minimap.getContext('2d');
  const cache = new Map();
  const callbacks = { onStart: () => {}, onRestart: () => {}, onSelect: () => {}, onSun: () => {} };

  el.pips.innerHTML = pipsHtml();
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
  el.sunSlider.addEventListener('input', (event) => {
    event.stopPropagation();
    callbacks.onSun(Number(el.sunSlider.value));
  });
  el.sunSlider.addEventListener('pointerdown', (event) => event.stopPropagation());

  function set(key, node, value, prop = 'textContent') {
    if (cache.get(key) === value) return;
    cache.set(key, value);
    node[prop] = value;
  }

  const shuffle = (x, z) => {
    const n = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
    return n - Math.floor(n);
  };

  /** The valley mini-map: biomes, beams, the shrines, every optic and the walker. */
  function drawMinimap(game) {
    const g = mapCtx;
    const span = game.world.size;
    const pad = 10;
    const box = el.minimap.width - pad * 2;
    const cell = box / span;
    const at = (x, z) => ({ x: pad + (x + 0.5) * cell, y: pad + (z + 0.5) * cell });

    g.clearRect(0, 0, el.minimap.width, el.minimap.height);
    const bg = g.createLinearGradient(0, 0, el.minimap.width, el.minimap.height);
    bg.addColorStop(0, 'rgba(22, 24, 44, 0.95)');
    bg.addColorStop(1, 'rgba(7, 6, 18, 0.97)');
    g.fillStyle = bg;
    g.fillRect(0, 0, el.minimap.width, el.minimap.height);

    // Biome quadrants, each a faint wash of its own colour.
    const quads = [['#f0bd74', 0, 0], ['#7cc06a', 1, 0], ['#63c8d8', 1, 1], ['#8f7bff', 0, 1]];
    for (const [color, qx, qz] of quads) {
      g.fillStyle = `${color}12`;
      g.fillRect(pad + qx * box / 2, pad + qz * box / 2, box / 2, box / 2);
    }
    g.strokeStyle = 'rgba(255, 226, 160, 0.08)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(pad + box / 2, pad);
    g.lineTo(pad + box / 2, pad + box);
    g.moveTo(pad, pad + box / 2);
    g.lineTo(pad + box, pad + box / 2);
    g.stroke();
    g.strokeStyle = 'rgba(255, 209, 102, 0.2)';
    g.strokeRect(pad - 0.5, pad - 0.5, box + 1, box + 1);

    // The white entry rays, so the sun direction reads at a glance.
    const light = game.lightDir();
    const edge = light === 3 ? [span - 0.6, 1] : light === 1 ? [-0.6, 1] : light === 0 ? [1, span - 0.6] : [1, -0.6];
    const p = at(edge[0], edge[1]);
    g.strokeStyle = 'rgba(255, 246, 214, 0.5)';
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(p.x, p.y);
    g.lineTo(p.x + (light === 3 ? -9 : light === 1 ? 9 : 0), p.y + (light === 0 ? -9 : light === 2 ? 9 : 0));
    g.stroke();

    // The tide as a dark wash rising from the bottom.
    const tide = game.run.tide;
    if (tide > 0.05) {
      const y = pad + box - (Math.min(tide, TIDE_MAX) / TIDE_MAX) * box;
      const wash = g.createLinearGradient(0, y, 0, pad + box);
      wash.addColorStop(0, 'rgba(143, 123, 255, 0.2)');
      wash.addColorStop(1, 'rgba(22, 11, 48, 0.55)');
      g.fillStyle = wash;
      g.fillRect(pad, y, box, pad + box - y);
    }

    // The optic network, traced in its own colours.
    for (const seg of game.beams().segments) {
      const a = at(seg.ax - 0.5, seg.az - 0.5);
      const b = at(seg.bx - 0.5, seg.bz - 0.5);
      g.strokeStyle = seg.color === 'r' ? 'rgba(255,84,112,0.42)' : seg.color === 'g' ? 'rgba(78,224,138,0.42)' : seg.color === 'b' ? 'rgba(90,168,255,0.42)' : seg.color === 'gold' ? 'rgba(255,209,102,0.62)' : 'rgba(255,246,214,0.28)';
      g.lineWidth = seg.color === 'gold' ? 1.5 : 0.9;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    }

    for (const [key, piece] of game.pieces) {
      const [x, z] = key.split(',').map(Number);
      const q = at(x, z);
      if (piece.kind === 'mirror') {
        g.fillStyle = '#8ff5ff';
        g.beginPath();
        g.moveTo(q.x, q.y - 3); g.lineTo(q.x + 3, q.y); g.lineTo(q.x, q.y + 3); g.lineTo(q.x - 3, q.y);
        g.closePath();
        g.fill();
      } else if (piece.kind === 'prism') {
        g.fillStyle = '#ff8fd6';
        g.beginPath();
        g.moveTo(q.x, q.y - 3.8); g.lineTo(q.x + 3.4, q.y + 2.5); g.lineTo(q.x - 3.4, q.y + 2.5);
        g.closePath();
        g.fill();
      } else {
        g.strokeStyle = piece.charged ? '#ffe9a8' : 'rgba(255, 233, 168, 0.65)';
        g.lineWidth = piece.charged ? 2 : 1.2;
        g.beginPath();
        g.arc(q.x, q.y, 3.2, 0, Math.PI * 2);
        g.stroke();
        if (piece.charged) {
          g.fillStyle = '#fff3c2';
          g.beginPath();
          g.arc(q.x, q.y, 1.5, 0, Math.PI * 2);
          g.fill();
        }
      }
    }

    for (const shrine of game.shrines) {
      const q = at(shrine.x, shrine.z);
      if (shrine.lit) {
        g.fillStyle = 'rgba(255, 209, 102, 0.25)';
        g.beginPath();
        g.arc(q.x, q.y, 7.5, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = shrine.lit ? '#ffd166' : shrine.drowned ? '#5a4a86' : shrine.color;
      g.beginPath();
      g.moveTo(q.x, q.y - 4.4); g.lineTo(q.x + 4.4, q.y); g.lineTo(q.x, q.y + 4.4); g.lineTo(q.x - 4.4, q.y);
      g.closePath();
      g.fill();
    }

    const ob = at(20, 20);
    g.fillStyle = 'rgba(255, 209, 102, 0.22)';
    g.beginPath();
    g.arc(ob.x, ob.y, 8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = game.sunspire.lit ? '#fff3c2' : '#d3c8ea';
    g.beginPath();
    g.moveTo(ob.x, ob.y - 6.5); g.lineTo(ob.x + 2.6, ob.y + 4.5); g.lineTo(ob.x - 2.6, ob.y + 4.5);
    g.closePath();
    g.fill();

    const me = at(game.player.state.x - 0.5, game.player.state.z - 0.5);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(me.x, me.y, 3, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(255, 202, 99, 0.9)';
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(me.x, me.y, 5.2, 0, Math.PI * 2);
    g.stroke();
  }

  const countFor = (item) => {
    if (!item.cost) return '∞';
    const amounts = Object.entries(item.cost).map(([name, n]) => Math.floor((gameRef?.run.inventory[name] ?? 0) / n));
    return String(Math.min(...amounts));
  };
  let gameRef = null;

  function update(game) {
    gameRef = game;
    const { run } = game;
    const lit = game.litCount();
    set('shrines', el.shrineCount, `${lit} / ${SHRINES.length}`);
    const pips = el.pips.children;
    game.shrines.forEach((shrine, i) => {
      const cls = `pip${shrine.lit ? ' lit' : shrine.drowned ? ' lost' : ''}`;
      if (pips[i].className !== cls) pips[i].className = cls;
    });

    const phase = game.phase();
    set('sunName', el.sunName, phase.name);
    set('sunDir', el.sunDir, `light ▸ ${phase.dir}`);
    if (document.activeElement !== el.sunSlider) el.sunSlider.value = String(run.sunT);

    const seconds = Math.max(0, Math.ceil(run.nextSurge));
    set('tideCount', el.tideCount, `${seconds}s`);
    set('tideLevel', el.tideLevel, `LV ${Math.min(TIDE_MAX, Math.ceil(run.tide + (run.tideTarget > run.tide ? 0.35 : 0)))} / ${TIDE_MAX}`);
    set('tideFill', el.tideFill, `${Math.max(0, Math.min(100, (run.tide / TIDE_MAX) * 100))}%`, 'style.width');
    set('score', el.score, String(run.score));

    const chain = game.beams().chain ?? 1;
    set('chain', el.chainBadge, `CHAIN x${chain}`);
    const hotChain = chain >= 3;
    if (el.chainBadge.classList.contains('hot') !== hotChain) el.chainBadge.classList.toggle('hot', hotChain);

    drawMinimap(game);

    HOTBAR.forEach((item, i) => {
      const count = countFor(item);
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
    el.hud.classList.add('hidden');
    el.endCard.classList.toggle('lost', !result.won);
    el.end.classList.toggle('won', result.won);
    el.endKicker.textContent = result.won ? 'The Valley Awakens' : 'The Tide Has Won';
    el.endTitle.textContent = result.won ? 'Valley Awakened' : 'Swallowed By Shadow';
    el.endLine.textContent = result.won
      ? 'Ruby, emerald and sapphire light braid into one golden sunbeam, the shrines bloom, and the Grand Sunspire crowns the valley.'
      : 'The valley floor is gone beneath the dark. One more splitter, one more converger, one more minute of light.';
    el.endShrines.textContent = `${result.shrines} / ${SHRINES.length}`;
    el.endChain.textContent = `x${result.chain ?? 1}`;
    el.endConvergers.textContent = String(result.convergers ?? 0);
    el.endMirrors.textContent = String(result.mirrors ?? 0);
    el.endSun.textContent = result.sun ?? SUN_PHASES[2].name;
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

/** Kept for the staged-scene boot: the valley's sun-phase names, in arc order. */
export const SUN_NAMES = SUN_PHASES.map((phase) => phase.name);
