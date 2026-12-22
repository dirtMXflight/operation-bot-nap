/* ======================================================================
   Part 2: controls. Everything ends up in one place, `inp`, so the game
   never cares which device a player used.
     touch  - left thumb: floating stick. Up and down walk, left and right
              turn (or sidestep, in Settings). Right thumb: drag to look.
              Fire also turns the view while it is held.
     mouse  - captured mouse or trackpad to look, click to zap. If the
              browser won't capture it: drag to look, click to zap.
     keys   - no mouse at all: arrows turn, Space zaps, auto-aim handles
              up and down.
   ====================================================================== */
const inp = {
  src: 'keys',                      // last thing used to look: touch, mouse or keys
  used: { touch: false, mouse: false, keys: false },
  mx: 0, mz: 0,                     // move: right and forward, -1 to 1
  lookX: 0, lookY: 0,               // look since the last update, in radians (right and up are +)
  fire: false, tap: 0,              // held, and single pulses waiting to go
  aim: false, run: false, sneak: false, use: 0, swap: 0, mouse: 0   // use, swap laser and wind-up mouse: one press each
};
const keys = new Set();
const mouse = { fire: false, aim: false, drag: false, moved: 0, everLocked: false, noLock: false };
const T = { stick: null, look: null, fire: null, aimId: null, aimT: 0, aim: false, runId: null, runT: 0, run: false, sx: 0, sy: 0, mx: 0, mz: 0 };
let turnV = 0, pitchV = 0;          // how fast the arrow keys or the stick are turning the view, eased so it never jerks

const prefersTouch = () => {
  try {
    if (matchMedia('(pointer:coarse)').matches) return true;
    return navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent);   // an iPad that calls itself a Mac
  } catch (_) { return false; }
};
let touchOn = false;
function setTouchUi(on) {
  touchOn = on; document.body.classList.toggle('thumbs', on);
  if (on) inp.src = 'touch'; else { if (inp.src === 'touch') inp.src = 'keys'; touchReset(); }
}
function applyCtl() { setTouchUi(save.ctl === 'touch' || (save.ctl === 'auto' && prefersTouch())); document.body.classList.toggle('lefty', save.lefty); }

/* ---------- keyboard ---------- */
const GAME_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyF', 'KeyC', 'KeyE', 'KeyQ', 'KeyG', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Tab', 'ShiftLeft', 'ShiftRight', 'KeyX']);
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;                       // leave browser shortcuts alone
  if (state !== 'play') {
    const onControl = e.target && /^(INPUT|SELECT|BUTTON)$/.test(e.target.tagName);
    if (e.code === 'Enter' && !(e.target && e.target.tagName === 'BUTTON')) { e.preventDefault(); if (!e.repeat) mainButton(false); }
    else if (/^Arrow/.test(e.code) && state === 'menu' && cardKind === 'menu' && !(onControl && e.target.tagName !== 'BUTTON')) { e.preventDefault(); const by = e.code === 'ArrowLeft' || e.code === 'ArrowUp' ? -1 : 1; if (/Left|Right/.test(e.code)) stepDiff(by); else stepLevel(by); }
    else if ((e.code === 'KeyP' || e.code === 'Escape') && state === 'pause' && !e.repeat) resume(false);
    else if (GAME_KEYS.has(e.code) && !onControl && e.code !== 'Tab') e.preventDefault();
    return;
  }
  if (GAME_KEYS.has(e.code)) {
    e.preventDefault();
    if (!e.repeat && e.code === 'Space') inp.tap++;
    if (!e.repeat && e.code === 'KeyE') inp.use = 1;
    if (!e.repeat && e.code === 'KeyQ') inp.swap = 1;
    if (!e.repeat && e.code === 'KeyG') inp.mouse = 1;
    if (!e.repeat && /^Digit[1-4]$/.test(e.code)) pickLaser(+e.code[5] - 1);
    if (!e.repeat && e.code === 'KeyC') inp.sneak = !inp.sneak;
    keys.add(e.code); if (e.code === 'Tab') return;
    if (touchOn && save.ctl === 'auto') setTouchUi(false);              // a keyboard was used, so clear the thumb buttons away
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { inp.src = 'keys'; inp.used.keys = true; }
  }
  if (e.repeat) return;
  if (e.code === 'KeyP' || e.code === 'Escape') pause();
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'KeyR') startRound();
});
addEventListener('keyup', e => { keys.delete(e.code); });

/* ---------- mouse and trackpad ---------- */
const glass = $('glass');           // clear layer over the 3D view that takes clicks, drags and thumbs
const locked = () => document.pointerLockElement === glass;
function grabMouse() {
  if (!glass.requestPointerLock) mouse.noLock = true;                    // phones and iPads never capture a mouse
  if (mouse.noLock || locked()) return;
  const failed = () => {
    // right after Esc some browsers refuse for a second; only give up if it has never worked
    if (!mouse.everLocked) { mouse.noLock = true; toast('Drag to look, click or press Space to zap'); }
    else toast('Click the game to use the mouse');
  };
  const ask = opt => { const p = opt ? glass.requestPointerLock(opt) : glass.requestPointerLock(); return p && p.then ? p : Promise.resolve(); };
  try {
    // raw mouse movement feels steadier; not every system offers it
    ask({ unadjustedMovement: true }).catch(e => e && e.name === 'NotSupportedError' ? ask().catch(failed) : failed());
  } catch (_) { failed(); }
}
document.addEventListener('pointerlockchange', () => {
  if (locked()) mouse.everLocked = true;
  else { mouse.fire = mouse.aim = false; if (state === 'play' && mouse.everLocked) pause(); }
});
let lastPointer = '';
addEventListener('pointerdown', e => { lastPointer = e.pointerType; }, true);
glass.addEventListener('mousedown', e => {
  if (state !== 'play') return;
  if (touchOn) { if (save.ctl !== 'auto' || lastPointer !== 'mouse') return; setTouchUi(false); }   // back from thumbs to a real mouse
  e.preventDefault(); inp.src = 'mouse';
  if (locked()) { if (e.button === 0) { mouse.fire = true; inp.tap++; } if (e.button === 2) mouse.aim = true; return; }
  if (e.button === 2) { mouse.aim = true; return; }
  if (!mouse.noLock) { grabMouse(); return; }
  mouse.drag = true; mouse.moved = 0;
});
addEventListener('mouseup', e => {
  if (e.button === 2) mouse.aim = false;
  if (e.button !== 0) return;
  mouse.fire = false;
  if (mouse.drag) { mouse.drag = false; if (mouse.moved < 5 && state === 'play') inp.tap++; }
});
addEventListener('mousemove', e => {
  if (state !== 'play' || !(locked() || mouse.drag)) return;
  // some systems report one huge jump when the mouse is captured: ignore those
  const dx = e.movementX || 0, dy = e.movementY || 0;
  if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return;
  mouse.moved += Math.abs(dx) + Math.abs(dy);
  if (dx || dy) { inp.src = 'mouse'; inp.used.mouse = true; }
  const k = (locked() ? 0.0024 : 0.0045) * save.look / 100 * (inp.aim ? 0.5 : 1);
  inp.lookX += dx * k; inp.lookY -= dy * k;
});
let wheelT = 0;
glass.addEventListener('wheel', e => { if (state === 'play' && e.timeStamp - wheelT > 250 && Math.abs(e.deltaY) > 3) { wheelT = e.timeStamp; inp.swap = 1; } }, { passive: true });
addEventListener('contextmenu', e => { if (e.target === glass || (e.target.closest && e.target.closest('.tb'))) e.preventDefault(); });

/* ---------- touch ---------- */
const STICK_R = 54;                 // how far the thumb slides for full speed, in screen pixels
function touchReset() {
  T.stick = T.look = T.fire = T.aimId = T.runId = null; T.mx = T.mz = 0; T.aim = T.run = false;
  $('stick').classList.remove('on'); document.querySelectorAll('.tb').forEach(b => b.classList.remove('on'));
}
function lookDrag(l, e) {
  const dx = e.clientX - l.x, dy = e.clientY - l.y, ms = Math.max(1, e.timeStamp - l.t);
  l.x = e.clientX; l.y = e.clientY; l.t = e.timeStamp;
  // slow drags are exact and quick flicks turn further, like a trackpad pointer
  const speed = Math.hypot(dx, dy) / ms, boost = 1 + clamp((speed - 0.35) * 0.9, 0, 1.7);
  const k = 0.32 * RAD * save.look / 100 * (inp.aim ? 0.35 : boost);
  inp.lookX += dx * k; inp.lookY -= dy * k * 0.8;
  inp.src = 'touch'; inp.used.touch = true;
}
function stickTo(e) {
  let dx = e.clientX - T.sx, dy = e.clientY - T.sy; const d = Math.hypot(dx, dy);
  if (d > STICK_R) {                // thumb went past the ring: the ring follows it, so turning back is instant
    T.sx += dx * (1 - STICK_R / d); T.sy += dy * (1 - STICK_R / d); dx *= STICK_R / d; dy *= STICK_R / d;
  }
  const u = Math.min(1, d / STICK_R), dead = 0.14, v = u < dead ? 0 : (u - dead) / (1 - dead), n = Math.hypot(dx, dy) || 1;
  T.mx = dx / n * v; T.mz = -dy / n * v;
  const s = $('stick'); s.style.left = T.sx + 'px'; s.style.top = T.sy + 'px';
  $('knob').style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
}
const newLook = e => ({ id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp });
glass.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' || state !== 'play') return;
  e.preventDefault();
  if (!touchOn) { if (save.ctl !== 'auto') return; setTouchUi(true); }   // a touchscreen laptop: thumbs work too
  try { glass.setPointerCapture(e.pointerId); } catch (_) {}
  const onMoveSide = save.lefty ? e.clientX > innerWidth * 0.55 : e.clientX < innerWidth * 0.45;
  if (onMoveSide) {
    if (T.stick !== null) return;
    T.stick = e.pointerId; T.sx = e.clientX; T.sy = e.clientY; $('stick').classList.add('on'); stickTo(e); inp.used.touch = true;
  } else if (!T.look) T.look = newLook(e);
});
glass.addEventListener('pointermove', e => {
  if (e.pointerId === T.stick) stickTo(e); else if (T.look && e.pointerId === T.look.id) lookDrag(T.look, e);
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) glass.addEventListener(ev, e => {
  if (e.pointerId === T.stick) { T.stick = null; T.mx = T.mz = 0; $('stick').classList.remove('on'); }
  if (T.look && e.pointerId === T.look.id) T.look = null;
});
function thumbButton(id, down, move, up) {
  const b = $(id);
  b.addEventListener('pointerdown', e => { if (state !== 'play') return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (_) {} inp.used.touch = true; inp.src = 'touch'; down(e, b); });
  if (move) b.addEventListener('pointermove', move);
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, e => up && up(e, b));
}
thumbButton('bFire', (e, b) => { if (T.fire) return; T.fire = newLook(e); inp.tap++; b.classList.add('on'); },
  e => { if (T.fire && e.pointerId === T.fire.id) lookDrag(T.fire, e); },
  (e, b) => { if (T.fire && e.pointerId === T.fire.id) { T.fire = null; b.classList.remove('on'); } });
// Aim: a quick tap switches it on or off, and holding works too
let aimWas = false;
thumbButton('bAim', (e, b) => { if (T.aimId) return; T.aimId = newLook(e); T.aimT = e.timeStamp; aimWas = T.aim; T.aim = true; b.classList.add('on'); },
  e => { if (T.aimId && e.pointerId === T.aimId.id) lookDrag(T.aimId, e); },
  (e, b) => { if (!T.aimId || e.pointerId !== T.aimId.id) return; T.aimId = null; if (e.timeStamp - T.aimT > 300 || aimWas) T.aim = false; b.classList.toggle('on', T.aim); });
// Run works the same way: tap it and it stays on until the bar is empty or you stop, or hold it
let runWas = false;
const runOff = () => { T.run = false; $('bRun').classList.remove('on'); };
thumbButton('bRun', (e, b) => { if (T.runId !== null) return; T.runId = e.pointerId; T.runT = e.timeStamp; runWas = T.run; T.run = true; b.classList.add('on'); }, null,
  e => { if (e.pointerId !== T.runId) return; T.runId = null; if (e.timeStamp - T.runT > 300 || runWas) runOff(); });
thumbButton('bUse', () => { inp.use = 1; });
thumbButton('bSwap', () => { inp.swap = 1; });
thumbButton('bMouse', () => { inp.mouse = 1; });
thumbButton('bPause', () => pause());
thumbButton('bSneak', () => { inp.sneak = !inp.sneak; });
for (const ev of ['touchstart', 'touchmove']) document.addEventListener(ev, e => { if (state === 'play' && e.cancelable) e.preventDefault(); }, { passive: false });
for (const ev of ['gesturestart', 'dblclick']) document.addEventListener(ev, e => e.preventDefault());

/* ---------- tilt to aim (off until someone turns it on) ----------
   Only while Aim is on: tip or turn the phone and the crosshair follows, for the last small correction.
   It works from how the phone turned since the last reading, so there is nothing to calibrate. */
const tilt = { last: null, seen: false, say: '' };
const tiltable = () => typeof DeviceOrientationEvent !== 'undefined' && touchOn;
// the phone's rotation as a 3x3 grid, from the angles browsers report (turned about z, then x, then y)
function tiltGrid(a, b, g) {
  const A = Math.sin(a * RAD), a_ = Math.cos(a * RAD), B = Math.sin(b * RAD), b_ = Math.cos(b * RAD), G = Math.sin(g * RAD), g_ = Math.cos(g * RAD);
  return [a_ * g_ - A * B * G, -A * b_, a_ * G + A * B * g_, A * g_ + a_ * B * G, a_ * b_, A * G - a_ * B * g_, -b_ * G, B, b_ * g_];
}
function onTilt(e) {
  if (e.alpha === null || e.beta === null || e.gamma === null) return;
  tilt.seen = true; const m = tiltGrid(e.alpha, e.beta, e.gamma), q = tilt.last; tilt.last = m;
  if (!q || !save.tilt || !inp.aim || state !== 'play') return;
  // the small turn since last time, about the phone's own x and y sides
  const D = (r, c) => q[r] * m[c] + q[r + 3] * m[c + 3] + q[r + 6] * m[c + 6];
  const wx = (D(2, 1) - D(1, 2)) / 2, wy = (D(0, 2) - D(2, 0)) / 2;
  if (Math.hypot(wx, wy) > 0.35) return;                                 // a jump, not a hand
  // then about the sides of the picture, whichever way the phone is held
  const turn = (screen.orientation ? screen.orientation.angle : window.orientation || 0) * RAD, c = Math.cos(turn), s = Math.sin(turn), k = save.tiltAmt / 100;
  inp.lookY += (wx * c - wy * s) * k; inp.lookX -= (wx * s + wy * c) * k;
}
addEventListener('deviceorientation', onTilt);
// iPhones and iPads ask first, and only right after a tap
async function askTilt() {
  tilt.say = '';
  if (save.tilt && typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
    let ok = false; try { ok = await DeviceOrientationEvent.requestPermission() === 'granted'; } catch (_) {}
    if (!ok) { save.tilt = false; writeSave(); tilt.say = 'This device said no to motion, so tilt stays off.'; }
  }
  return save.tilt;
}

/* let go of everything when the game loses focus, or keys stay stuck down */
function releaseAll() {
  keys.clear(); mouse.fire = mouse.aim = mouse.drag = false; touchReset();
  inp.tap = inp.use = inp.swap = inp.mouse = 0; inp.lookX = inp.lookY = 0; turnV = pitchV = 0; inp.run = false;
}

// read every device once per update
function readInput(dt) {
  const k = c => keys.has(c) ? 1 : 0;
  inp.aim = !!(k('KeyF') || mouse.aim || T.aim);
  inp.run = !!(k('ShiftLeft') || k('ShiftRight') || k('KeyX') || T.run);   // X too: tapping Shift five times on Windows opens Sticky Keys
  inp.fire = !!(k('Space') || mouse.fire || T.fire);
  const arrowsAim = inp.aim && inp.src === 'keys';                       // in aim mode the arrows move the crosshair
  let mx = k('KeyD') - k('KeyA'), mz = Math.max(k('KeyW'), arrowsAim ? 0 : k('ArrowUp')) - Math.max(k('KeyS'), arrowsAim ? 0 : k('ArrowDown'));
  const n = Math.hypot(mx, mz); if (n > 1) { mx /= n; mz /= n; }
  // the stick: in 'turn' mode sideways turns the view, and in aim mode the stick moves the crosshair
  const drive = T.stick !== null && (save.stick === 'turn' || inp.aim);
  let sx = 0, sy = 0, tz = T.mz;
  if (drive) {
    sx = stickCurve(T.mx, 0.2); sy = inp.aim ? stickCurve(T.mz, 0.2) : 0;
    // up and down get their own dead zone, so turning on the spot doesn't creep; a curve is still walked at full speed
    tz = inp.aim ? 0 : clamp(Math.sign(T.mz) * Math.max(0, Math.abs(T.mz) - 0.2) * 1.7, -1, 1);
    if (sx || sy) { inp.src = 'touch'; inp.used.touch = true; }
  }
  inp.mx = clamp(mx + (drive ? 0 : T.mx), -1, 1); inp.mz = clamp(mz + tz, -1, 1);
  // turning picks up speed smoothly and glides to a stop, so a tap is a nudge and a hold is a sweep
  const turn = k('ArrowRight') - k('ArrowLeft'), up = arrowsAim ? k('ArrowUp') - k('ArrowDown') : 0, look = save.look / 100;
  const keyTop = (inp.aim ? 34 : 120) * RAD * look, thumbTop = (inp.aim ? 48 : 150) * RAD * look;
  turnV = glide(turnV, turn ? turn * keyTop : sx * thumbTop, turn ? keyTop / 0.35 : thumbTop / 0.14, dt);
  pitchV = glide(pitchV, up ? up * keyTop : sy * thumbTop * 0.7, up ? keyTop / 0.35 : thumbTop / 0.14, dt);
  inp.lookX += turnV * dt; inp.lookY += pitchV * dt;
}
// ignore small sideways wobble, then turn gently at first and faster toward the edge
const stickCurve = (v, dead) => { const u = Math.max(0, Math.abs(v) - dead) / (1 - dead); return Math.sign(v) * Math.pow(u, 1.5); };
// speed up at a steady rate; slow down or change direction quicker, so it never overshoots much
function glide(v, goal, rate, dt) {
  if (!goal || goal * v < 0) { v += (goal - v) * ease(16, dt); return Math.abs(v) < 0.002 && !goal ? 0 : v; }
  if (Math.abs(goal) < Math.abs(v)) return v + (goal - v) * ease(16, dt);
  return v + clamp(goal - v, -rate * dt, rate * dt);
}
