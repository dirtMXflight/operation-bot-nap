/* ======================================================================
   Part 5: sounds, the heads-up display, the cards and the main loop.
   ====================================================================== */
/* ---------- sounds, all made in code ---------- */
let ac = null, out = null;
function wakeAudio() {
  try {
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = save.mute ? 0 : 0.5; out.connect(ac.destination); }
    if (ac.state !== 'running') ac.resume().catch(() => {});
  } catch (_) { ac = null; }
}
function tone(type, f0, f1, len, vol, wait = 0) {
  if (!ac || save.mute) return;
  const t = ac.currentTime + wait, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.02);
}
const SOUND = {
  zap: () => { tone('sine', 1500, 420, 0.13, 0.32); tone('triangle', 2300, 900, 0.07, 0.12); },
  bonk: () => tone('triangle', 520, 300, 0.12, 0.4),
  sleep: () => [784, 659, 523, 392].forEach((f, i) => tone('sine', f, f * 0.97, 0.3, 0.34, i * 0.11)),
  alert: () => { tone('square', 620, 640, 0.09, 0.13); tone('square', 880, 900, 0.14, 0.13, 0.1); },
  huh: () => tone('sine', 420, 640, 0.18, 0.2),
  throw: () => tone('sawtooth', 240, 620, 0.16, 0.09),
  fizz: () => tone('sawtooth', 900, 200, 0.07, 0.05),
  ouch: () => { tone('sawtooth', 190, 80, 0.22, 0.24); tone('square', 1300, 300, 0.1, 0.07); },
  hot: () => tone('triangle', 700, 180, 0.4, 0.26),
  ready: () => tone('sine', 660, 990, 0.12, 0.2),
  dry: () => tone('square', 150, 130, 0.05, 0.1),
  step: () => tone('sine', 95, 60, 0.06, 0.12),
  won: () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.26, 0.32, 0.35 + i * 0.12)),
  out: () => [392, 330, 262].forEach((f, i) => tone('triangle', f, f, 0.3, 0.28, i * 0.16))
};
function toggleMute() { save.mute = !save.mute; writeSave(); if (out) out.gain.value = save.mute ? 0 : 0.5; $('sMute').checked = !save.mute; toast(save.mute ? 'Sound off' : 'Sound on'); }

/* ---------- heads-up display: only touches the page when something changed ---------- */
const shown = {};
const put = (key, v, fn) => { if (shown[key] !== v) { shown[key] = v; fn(v); } };
let toastT = 0, hitT = 0, hurtT = 0, hurtFrom = [0, 0];
function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); toastT = 2.6; }
function hud(dt) {
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on');
  hitT = Math.max(0, hitT - dt); hurtT = Math.max(0, hurtT - dt);
  const cone = coneNow(), px = cone > 0 ? Math.tan(cone) / Math.tan(cam.fov * RAD / 2) * H / 2 : 0;
  put('ring', Math.round(px * 2), v => { const s = $('ring').style; s.width = s.height = v + 'px'; s.marginLeft = s.marginTop = -v / 2 + 'px'; s.opacity = v ? 1 : 0; });
  put('lock', !!aim.target, v => $('ring').classList.toggle('lock', v));
  put('hit', hitT > 0, v => $('hit').classList.toggle('on', v));
  put('energy', Math.ceil(me.energy), v => { $('energy').style.transform = 'scaleX(' + v / 100 + ')'; $('energyN').textContent = v; $('energyBox').classList.toggle('low', v <= 30); });
  put('heat', Math.round(me.heat * 50), v => { $('heat').style.transform = 'scaleX(' + v / 50 + ')'; });
  put('hot', me.hot, v => { $('heatBox').classList.toggle('hot', v); $('heatT').textContent = v ? 'Cooling down' : 'Laser heat'; });
  put('left', bots.filter(b => b.mood !== 'asleep').length, v => { $('left').textContent = v + (v === 1 ? ' bot awake' : ' bots awake'); });
  put('clock', Math.floor(roundT), v => { $('clock').textContent = Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0'); });
  put('sneak', inp.sneak, v => { $('sneakTag').hidden = !v; $('bSneak').classList.toggle('on', v); });
  put('hurt', hurtT > 0, v => { $('hurt').style.opacity = v ? 1 : 0; });
  if (hurtT > 0) { const a = wrapPi(Math.atan2(-(hurtFrom[0] - me.x), -(hurtFrom[1] - me.z)) - me.yaw); $('hurt').style.transform = 'rotate(' + (-a / RAD).toFixed(0) + 'deg)'; }
}
function playEvents() {
  for (const e of fx) {
    if (SOUND[e.kind]) SOUND[e.kind]();
    if (e.kind === 'zap') { showPulse(e); if (e.hit) hitT = 0.14; }
    if (e.kind === 'fizz') spark(e.x, e.y, e.z, 0.5, 0xb48cff);
    if (e.kind === 'sleep') { spark(e.b.x, 1.4, e.b.z, 1.4, 0x7dffe0); toast(e.button ? 'Power button! Lights out.' : 'Bot asleep'); }
    if (e.kind === 'ouch') { hurtT = 0.9; hurtFrom = [e.x, e.z]; try { if (navigator.vibrate && touchOn) navigator.vibrate(30); } catch (_) {} }
    if (e.kind === 'hot') toast('Laser is hot. Give it a second.');
  }
  fx.length = 0;
}

/* ---------- cards: start, pause, results ---------- */
const NAMES = { touch: 'touch', mouse: 'mouse or trackpad', keys: 'keyboard only' };
const secs = t => t.toFixed(1) + ' s';
function card(kind) {
  $('card').hidden = false; document.body.dataset.card = kind;
  $('kicker').textContent = { menu: 'S.N.O.O.Z.E. training room', pause: 'Paused', won: 'Room clear', out: 'Tagged out' }[kind];
  $('title').textContent = { menu: 'Operation Bot Nap', pause: 'Take a breath', won: 'All bots asleep!', out: 'Tagged out!' }[kind];
  $('lead').textContent = { menu: 'Three bots are awake past bedtime. Zap each one until it powers down. A hit on the glowing button on top works in one.', pause: 'The bots are waiting right where you left them.', won: '', out: 'Too much static. Duck behind a crate and let them come to you.' }[kind];
  $('go').textContent = { menu: 'Start', pause: 'Keep going', won: 'Go again', out: 'Try again' }[kind];
  $('restart').hidden = kind !== 'pause';
  $('results').hidden = kind !== 'won' && kind !== 'out';
  $('help').hidden = kind === 'won' || kind === 'out'; $('helpTouch').hidden = !touchOn; $('helpKeys').hidden = touchOn;
  $('card').scrollTop = 0; $('go').focus({ preventScroll: true });
}
function startRound(fromMouse) { resetRound(); releaseAll(); perf.reset(); for (const k in shown) delete shown[k]; begin(fromMouse); }
function resume(fromMouse) { releaseAll(); begin(fromMouse); }
function begin(fromMouse) { wakeAudio(); state = 'play'; $('card').hidden = true; document.body.dataset.card = ''; if (document.activeElement) document.activeElement.blur(); if (fromMouse && !touchOn) grabMouse(); }
function pause() { if (state !== 'play') return; state = 'pause'; releaseAll(); if (locked()) document.exitPointerLock(); card('pause'); }
function mainButton(fromMouse) { if (state === 'pause') resume(fromMouse); else if (state !== 'play') startRound(fromMouse); }
function finishRound(won) {
  state = won ? 'won' : 'out'; if (locked()) document.exitPointerLock(); emit(state, {});
  const how = inp.used.touch ? 'touch' : inp.used.mouse ? 'mouse' : 'keys', old = save.best[how], best = won && !(old <= roundT);
  if (best) { save.best[how] = Math.round(roundT * 10) / 10; writeSave(); }
  const p = perf.report(), rows = [
    [won ? 'Time' : 'Lasted', secs(roundT) + (best && old ? ', new best' : '')],
    ['Best with ' + NAMES[how], save.best[how] ? secs(save.best[how]) : 'none yet'],
    ['Pulses that hit', stats.pulses ? Math.round(stats.hits / stats.pulses * 100) + '%' : 'none fired'],
    ['Times you got zapped', String(stats.tagged)],
    ['Frames per second', p ? p.avg + ' (slowest moments ' + p.low + ')' : 'too short to tell']];
  $('results').replaceChildren(...rows.map(r => { const d = document.createElement('div'); for (const [i, t] of r.entries()) { const s = document.createElement(i ? 'b' : 'span'); s.textContent = t; d.append(s); } return d; }));
  // a beat to enjoy it before the card covers the room
  const at = state; setTimeout(() => { if (state === at) { releaseAll(); card(at); } }, won ? 900 : 500);
}
$('go').addEventListener('click', e => mainButton(e.detail > 0));
$('restart').addEventListener('click', e => startRound(e.detail > 0));

/* ---------- settings ---------- */
function showSettings() {
  $('sCtl').value = save.ctl; $('sStick').value = save.stick; $('sAssist').value = save.assist; $('sLook').value = save.look; $('sAuto').checked = save.autoFire; $('sLefty').checked = save.lefty; $('sMute').checked = !save.mute;
  $('hStick').textContent = save.stick === 'turn' ? 'Push up to walk, left or right to turn' : 'Slide any way to move';
  $('sAssistN').textContent = save.assist ? save.assist + '%' : 'Off'; $('sLookN').textContent = save.look + '%';
}
for (const id of ['sCtl', 'sStick', 'sAssist', 'sLook', 'sAuto', 'sLefty', 'sMute']) $(id).addEventListener('input', () => {
  save.ctl = $('sCtl').value; save.stick = $('sStick').value; save.assist = +$('sAssist').value; save.look = +$('sLook').value; save.autoFire = $('sAuto').checked; save.lefty = $('sLefty').checked; save.mute = !$('sMute').checked;
  if (out) out.gain.value = save.mute ? 0 : 0.5;
  writeSave(); applyCtl(); resize(); showSettings(); $('helpTouch').hidden = !touchOn; $('helpKeys').hidden = touchOn;
});

/* ---------- speed: measure it, and lower sharpness before it feels slow ---------- */
const perf = {
  all: [], recent: 0, n: 0, good: 0,
  reset() { this.all.length = 0; this.recent = this.n = 0; },
  add(ms) {
    if (ms > 500) return;                                               // the tab was asleep
    if (this.all.length < 40000) this.all.push(ms);
    this.recent += ms; if (++this.n < 60) return;
    const avg = this.recent / this.n; this.recent = this.n = 0;
    put('fps', Math.round(1000 / avg), v => { $('fps').textContent = v + ' fps'; });
    if (avg > 22 && scale > 0.6) { scale = Math.max(0.6, scale - 0.15); this.good = 0; resize(); }
  },
  report() {
    if (this.all.length < 60) return null;
    const s = this.all.slice().sort((a, b) => b - a), worst = s.slice(0, Math.max(1, Math.round(s.length * 0.02)));
    const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
    return { avg: Math.round(1000 / mean(s)), low: Math.round(1000 / mean(worst)) };
  }
};

/* ---------- main loop ---------- */
let loopOn = true, last = 0;
function step(dt) {                                                     // small even steps, so slow screens play by the same rules
  const n = Math.max(1, Math.ceil(dt * 60 - 0.25)); for (let i = 0; i < n; i++) update(dt / n);
}
function frame(now) {
  requestAnimationFrame(frame); if (!loopOn) return;
  const ms = last ? now - last : 16; last = now; const dt = Math.min(ms / 1000, 0.1);
  if (state === 'play') { perf.add(ms); step(dt); } else if (state === 'won' || state === 'out') for (const b of bots) if (b.mood === 'asleep') b.sleepT += dt;
  if (state === 'menu') me.yaw = Math.sin(now / 5200) * 0.35;
  playEvents(); draw(dt); hud(dt);
}
addEventListener('blur', () => { releaseAll(); pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

$('ver').textContent = GAME_VERSION; $('verMenu').textContent = 'Feel test ' + GAME_VERSION;
resetRound(); me.x = 10.5; me.yaw = 0;                                  // the start card looks out over the room
applyCtl(); showSettings(); resize(); card('menu');
const makeSigns = () => { signTex = { huh: sign('?', '#ffd45e'), alert: sign('!', '#ff7a5c'), zzz: sign('Zz', '#9fc0ff') }; botView.forEach(v => { v.mood = ''; }); };
if (document.fonts && document.fonts.load) document.fonts.load('110px Anton').then(makeSigns, makeSigns); else makeSigns();
requestAnimationFrame(frame);
