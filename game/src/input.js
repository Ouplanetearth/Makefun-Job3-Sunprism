// Input: keyboard movement, hotbar digits, the light-rotation keys and mouse position in the
// stage's logical coordinates. Clicks are queued; holding the button repeats a dig or place a few
// times a second. Q and E nudge the sun arc, which main hands to the rules.
import { VIEW } from './config.js';

const MOVE_KEYS = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

const DIGIT_KEYS = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3, Numpad5: 4 };

export function createInput(canvas, stage) {
  const held = new Set();
  const mouse = { x: VIEW.width / 2, y: VIEW.height / 2 };
  let down = false;
  let clicks = [];
  let slots = [];
  let rotations = 0;
  let sun = 0;
  let lastRepeat = 0;

  function toStage(event) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / Math.max(1, rect.width)) * VIEW.width;
    const y = ((event.clientY - rect.top) / Math.max(1, rect.height)) * VIEW.height;
    mouse.x = Math.max(0, Math.min(VIEW.width, x));
    mouse.y = Math.max(0, Math.min(VIEW.height, y));
  }

  window.addEventListener('keydown', (event) => {
    if (MOVE_KEYS[event.code]) {
      held.add(MOVE_KEYS[event.code]);
      event.preventDefault();
    }
    if (DIGIT_KEYS[event.code] !== undefined) {
      slots.push(DIGIT_KEYS[event.code]);
      event.preventDefault();
    }
    if (event.code === 'KeyR') {
      rotations += 1;
      event.preventDefault();
    }
    if (event.code === 'KeyQ') {
      sun -= 1;
      event.preventDefault();
    }
    if (event.code === 'KeyE') {
      sun += 1;
      event.preventDefault();
    }
  });

  window.addEventListener('keyup', (event) => {
    if (MOVE_KEYS[event.code]) held.delete(MOVE_KEYS[event.code]);
  });

  window.addEventListener('blur', () => {
    held.clear();
    down = false;
  });

  canvas.addEventListener('mousemove', toStage);
  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    toStage(event);
    down = true;
    clicks.push({ x: mouse.x, y: mouse.y });
    lastRepeat = performance.now();
    event.preventDefault();
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) down = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  stage.addEventListener('mouseleave', () => { down = false; });

  /** Screen-relative walk direction: W goes up the valley, D goes right in isometric space. */
  function move() {
    let x = 0;
    let z = 0;
    if (held.has('up')) { x -= 1; z -= 1; }
    if (held.has('down')) { x += 1; z += 1; }
    if (held.has('left')) { x -= 1; z += 1; }
    if (held.has('right')) { x += 1; z -= 1; }
    const len = Math.hypot(x, z);
    if (len === 0) return { x: 0, z: 0 };
    return { x: x / len, z: z / len };
  }

  function takeClicks(now = 0) {
    if (down && now - lastRepeat > 170) {
      clicks.push({ x: mouse.x, y: mouse.y });
      lastRepeat = now;
    }
    const out = clicks;
    clicks = [];
    return out;
  }

  function takeSlots() {
    const out = slots;
    slots = [];
    return out;
  }

  function takeRotation() {
    const out = rotations > 0;
    rotations = 0;
    return out;
  }

  /** Q / E presses since the last frame: -1, 0 or +1 (or more with fast repeat). */
  function takeSun() {
    const out = Math.max(-1, Math.min(1, sun));
    sun = 0;
    return out;
  }

  return { mouse, takeClicks, takeSlots, takeRotation, takeSun, move, isDown: () => down };
}
