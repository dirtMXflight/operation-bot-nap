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
  zap: e => {
    if (!e.first) return;
    if (e.id === 'hose') { tone('sawtooth', 420 + Math.random() * 300, 180, 0.09, 0.035); return; }
    if (e.id === 'popcorn') tone('triangle', 1100, 500, 0.07, 0.34);
    else if (e.id === 'prism') [900, 1130, 1350].forEach((f, i) => tone('sine', f * 1.4, f * 0.5, 0.26, 0.17, i * 0.015));
    else if (e.id === 'stargazer') { tone('sine', 2600, 300, 0.4, 0.3); tone('triangle', 1300, 1900, 0.22, 0.1, 0.05); }
    else { tone('sine', 1500, 420, 0.13, 0.32); tone('triangle', 2300, 900, 0.07, 0.12); }
  },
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
Object.assign(SOUND, {
  got: () => [659, 880, 1175].forEach((f, i) => tone('triangle', f, f, 0.18, 0.28, i * 0.08)),
  door: () => { tone('sine', 180, 320, 0.35, 0.26); tone('triangle', 90, 140, 0.3, 0.2); },
  locked: () => { tone('square', 170, 150, 0.07, 0.12); tone('square', 170, 150, 0.07, 0.12, 0.12); },
  power: () => { tone('sawtooth', 520, 40, 1.3, 0.16); tone('sine', 880, 60, 1.5, 0.26); },
  bell: () => tone('square', 700, 720, 0.1, 0.08),
  bellOff: () => tone('sine', 900, 300, 0.25, 0.22),
  swap: () => { tone('square', 500, 760, 0.05, 0.08); tone('sine', 900, 900, 0.07, 0.12, 0.05); },
  wind: () => [0, 1, 2, 3].forEach(i => tone('square', 260 + i * 60, 240 + i * 60, 0.04, 0.07, i * 0.06)),
  squeak: () => { tone('sine', 1900, 2500, 0.08, 0.1); tone('sine', 2300, 1800, 0.09, 0.08, 0.1); },
  robot: () => [523, 784, 659, 1047].forEach((f, i) => tone('square', f, f, 0.11, 0.08, i * 0.09)),
  photo: () => { tone('square', 2400, 900, 0.04, 0.12); tone('triangle', 1200, 500, 0.08, 0.2, 0.09); },
  helper: () => [300, 400, 520].forEach((f, i) => tone('square', f, f * 1.05, 0.08, 0.08, i * 0.07)),
  hopOn: () => { tone('sawtooth', 60, 170, 0.45, 0.14); tone('square', 45, 120, 0.4, 0.07, 0.1); },
  hopOff: () => tone('sawtooth', 140, 45, 0.3, 0.1),
  purr: () => tone('sawtooth', 88, 104, 0.24, 0.07),
  hint: () => tone('sine', 740, 740, 0.12, 0.1),
  pole: () => tone('sine', 1100, 240, 0.8, 0.14),
  ladder: () => [0, 1, 2, 3].forEach(i => tone('triangle', 300 + i * 70, 280 + i * 70, 0.06, 0.16, i * 0.17)),
  dash: () => { tone('sawtooth', 160, 420, 0.22, 0.06); tone('sine', 260, 620, 0.2, 0.14); },
  puff: () => tone('sine', 380, 170, 0.35, 0.16),
  boing: () => tone('sine', 190, 330, 0.22, 0.07),
  creak: () => { tone('sawtooth', 210, 330, 0.16, 0.05); tone('square', 160, 120, 0.12, 0.05, 0.1); },
  bounce: e => { if (e.first) tone('sine', 2100, 2700, 0.09, 0.12); },
  turn: e => { tone('triangle', 340, 420, 0.1, 0.16); if (e.shows) [1175, 1568].forEach((f, i) => tone('sine', f, f, 0.2, 0.14, 0.12 + i * 0.09)); },
  lit: () => [784, 988, 1175, 1568].forEach((f, i) => tone('sine', f, f, 0.5, 0.2, i * 0.09)),
  story: () => [659, 587, 523, 440, 392, 330, 262].forEach((f, i) => tone('sine', f, f * 0.99, 0.6, 0.2, i * 0.3)),
  land: () => tone('sine', 120, 55, 0.14, 0.26),
  surprise: () => { tone('square', 300, 1200, 0.16, 0.12); tone('triangle', 1400, 900, 0.18, 0.18, 0.14); },
  bark: () => [0, 0.16].forEach(w => { tone('square', 480, 300, 0.09, 0.12, w); tone('triangle', 700, 380, 0.09, 0.2, w); }),
  pup: () => { [0, 0.15].forEach(w => tone('square', 560, 340, 0.09, 0.12, w)); [659, 880, 1175].forEach((f, i) => tone('triangle', f, f, 0.16, 0.22, 0.34 + i * 0.08)); },
  engine: () => { tone('sawtooth', 45, 130, 1.1, 0.16); tone('square', 38, 90, 1, 0.08, 0.1); [740, 988, 740, 988].forEach((f, i) => tone('sine', f, f, 0.26, 0.12, 0.5 + i * 0.27)); },
  ready2: () => { tone('sine', 180, 420, 0.7, 0.2); [740, 988, 740, 988].forEach((f, i) => tone('sine', f, f, 0.24, 0.16, i * 0.25)); }
});
/* tiptoe music: plucked strings while you sneak, and a music box that hurries when a bot is after you */
const PLUCK = [0, null, 7, null, 3, null, 7, 10, 0, null, 8, null, 5, 3, 2, null], BOXY = [12, 15, 19, 15, 24, 19, 15, 19, 12, 15, 20, 15, 23, 20, 17, 14];
const music = { next: 0, i: 0 };
function playMusic() {
  if (!ac || save.mute || !save.music || state !== 'play') { music.next = 0; return; }
  const chased = mission.bell > 0 || (mission.engine && !mission.hold) || bots.some(b => b.mood === 'chase'), beat = chased ? 0.17 : 0.27, now = ac.currentTime;
  if (!music.next || music.next < now) music.next = now + 0.05;
  while (music.next < now + 0.12) {
    const k = music.i++ % 32, n = PLUCK[k % 16], base = k < 16 ? 110 : 98, at_ = music.next - now, hz = s => base * Math.pow(2, s / 12);
    if (n !== null) tone('triangle', hz(n), hz(n) * 0.995, 0.22, 0.13, at_);
    if (chased || k % 8 === 4) tone('sine', hz(BOXY[k % 16]) * 2, hz(BOXY[k % 16]) * 2, 0.3, 0.05, at_);
    music.next += beat * (chased || k % 2 ? 1 : 1.12);                   // a little swing while tiptoeing
  }
}
let ringT = 0;
function playBell(dt) { if (!mission.bell || state !== 'play') { ringT = 0; return; } ringT -= dt; if (ringT <= 0) { ringT = 0.5; tone('triangle', 1245, 1240, 0.3, 0.12); tone('sine', 1660, 1650, 0.24, 0.07); } }
function toggleMute() { save.mute = !save.mute; writeSave(); if (out) out.gain.value = save.mute ? 0 : 0.5; $('sMute').checked = !save.mute; toast(save.mute ? 'Sound off' : 'Sound on'); }

/* ---------- heads-up display: only touches the page when something changed ---------- */
const shown = {};
const put = (key, v, fn) => { if (shown[key] !== v) { shown[key] = v; fn(v); } };
let toastT = 0, hitT = 0, hurtT = 0, hurtFrom = [0, 0];
function toast(t) { $('toast').textContent = t; $('toast').classList.add('on'); toastT = 2 + t.length * 0.03; }
function hud(dt) {
  if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on');
  hitT = Math.max(0, hitT - dt); hurtT = Math.max(0, hurtT - dt);
  const cone = coneNow(), px = cone > 0 ? Math.tan(cone) / Math.tan(cam.fov * RAD / 2) * H / 2 : 0;
  put('ring', Math.round(px * 2), v => { const s = $('ring').style; s.width = s.height = v + 'px'; s.marginLeft = s.marginTop = -v / 2 + 'px'; s.opacity = v ? 1 : 0; });
  put('lock', !!aim.target, v => $('ring').classList.toggle('lock', v));
  put('hit', hitT > 0, v => $('hit').classList.toggle('on', v));
  put('shield', Math.ceil(me.shield), v => { $('shield').style.transform = 'scaleX(' + v / 50 + ')'; $('shieldBox').hidden = !v; });
  put('energy', Math.ceil(me.energy), v => { $('energy').style.transform = 'scaleX(' + v / 100 + ')'; $('energyN').textContent = v; $('energyBox').classList.toggle('low', v <= 30); });
  put('heat', Math.round(me.heat * 50), v => { $('heat').style.transform = 'scaleX(' + v / 50 + ')'; });
  put('run', Math.round(me.run / RUN.full * 50), v => { $('run').style.transform = 'scaleX(' + v / 50 + ')'; $('bRun').style.setProperty('--left', v * 2 + '%'); });   // the touch button is its own bar
  put('puffed', me.puffed, v => { $('runBox').classList.toggle('puffed', v); $('bRun').classList.toggle('puffed', v); $('runT').textContent = v ? 'Catching your breath' : 'Run'; });
  if (me.running) runTold = true;
  if (!runTold && state === 'play' && level.jobs && roundT > 14 && toastT <= 0) { runTold = true; toast(touchOn ? 'Tap Run for a burst of speed' : 'Hold Shift or X to run'); }
  put('hot', me.hot, v => { $('heatBox').classList.toggle('hot', v); });
  put('gun', me.hot ? 'Cooling down' : gun().name + (gear.now === 'hose' ? '' : ' laser'), v => { $('heatT').textContent = v; });
  put('swap', gear.has.length > 1 ? gun().name : '', v => { $('bSwap').textContent = v === 'Fire hose' ? 'Hose' : v; $('bSwap').classList.toggle('ready', !!v); });
  put('hush', !!level.hush, v => { $('noiseBox').hidden = !v; });
  if (level.hush) put('noise', Math.round(clamp(me.loud / 9, 0, 1) * 20), v => { $('noise').style.transform = 'scaleX(' + v / 20 + ')'; $('noiseBox').classList.toggle('loud', v > 10); });
  put('mice', level.jobs ? gear.mice : 0, v => { $('miceTag').hidden = !v; $('miceTag').textContent = v + (v === 1 ? ' mouse' : ' mice'); $('bMouse').classList.toggle('ready', !!v); });
  if (level.jobs) { const j = jobNow(); put('left', j ? shortOf(j) : 'All done', v => { $('left').textContent = v; }); pointer(dt, j); }
  else put('left', bots.filter(b => b.mood !== 'asleep').length, v => { $('left').textContent = v + (v === 1 ? ' bot awake' : ' bots awake'); });
  put('guide', !!level.jobs, v => { $('guide').hidden = !v; });
  put('bellTag', mission.bell > 0, v => { $('bellTag').hidden = !v; });
  put('use', mission.prompt, v => { $('useTag').hidden = !v || touchOn; $('useTag').textContent = 'Press E: ' + v.toLowerCase(); $('bUse').textContent = v; $('bUse').classList.toggle('ready', !!v); });
  put('list', keys.has('Tab') || listT > 0, v => { $('list').hidden = !v; if (v) jobList($('list')); });
  listT = Math.max(0, listT - dt);
  put('clock', Math.floor(roundT), v => { $('clock').textContent = Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0'); });
  put('sneak', !!me.low, v => { $('sneakTag').hidden = !v; $('bSneak').classList.toggle('on', v); });
  put('hurt', hurtT > 0, v => { $('hurt').style.opacity = v ? 1 : 0; });
  if (hurtT > 0) { const a = wrapPi(Math.atan2(-(hurtFrom[0] - me.x), -(hurtFrom[1] - me.z)) - me.yaw); $('hurt').style.transform = 'rotate(' + (-a / RAD).toFixed(0) + 'deg)'; }
}
let runTold = false;                    // mention running once per visit, unless it's already been used
/* the pointer under the clock: which way the next job is, following the halls and not the straight line */
let guideT = 0, guideTo = null, listT = 0;
function pointer(dt, job) {
  if (!job) return;
  guideT -= dt;
  if (guideT <= 0) {
    guideT = 0.4; const spot = spotOf(job), path = findPath(me.x, me.z, spot[0], spot[1], guideSolid);
    // aim for the farthest step along the way that the agent could walk straight to
    guideTo = path[0] || spot; for (const q of path) { if (!canSee(me.x, 0.6, me.z, q[0], 0.6, q[1])) break; guideTo = q; }
    let d = 0, a = [me.x, me.z]; for (const q of path) { const s = Math.hypot(q[0] - a[0], q[1] - a[1]); d += s > 2 ? 3 : s; a = q; }   // a pole or ladder counts as one floor, 3 meters
    put('dist', Math.round(d), v => { $('dist').textContent = v + ' m'; });
  }
  const a = wrapPi(Math.atan2(-(guideTo[0] - me.x), -(guideTo[1] - me.z)) - me.yaw); put('arrow', Math.round(-a / RAD / 5) * 5, v => { $('arrow').style.transform = 'rotate(' + v + 'deg)'; });
}
function jobList(box) {
  box.replaceChildren(...jobs().map(j => { const li = document.createElement('li'); li.textContent = j.text; if (jobDone(j.id)) li.className = 'done'; return li; }));
}
const bellAt = () => level.words.bellAt || 'in the hall';
const GOT = { vest: 'Shield vest! It soaks up static for you.', popcorn: 'Popcorn laser! Fast and loud.', prism: 'Prism laser! A wide fan for bots up close.', stargazer: 'Stargazer laser! Hold Aim to use its scope.' };
function playEvents() {
  for (const e of fx) {
    if (SOUND[e.kind]) SOUND[e.kind](e);
    if (e.kind === 'zap') { showPulse(e); if (e.hit) hitT = 0.14; }
    if (e.kind === 'bounce') { showBounce(e); if (e.hit) hitT = 0.14; }
    if (e.kind === 'turn' && e.shows) toast('There’s the lamp in the mirror! Zap it.');
    if (e.kind === 'lit') { spark(e.q.x, LAMP_Y, e.q.z, 3, 0xffd98a); if (e.left) toast('Story lamp lit! ' + e.left + ' more to go.'); }
    if (e.kind === 'fizz') spark(e.x, e.y, e.z, 0.5, 0xb48cff);
    if (e.kind === 'sleep') { spark(e.b.x, 1.4, e.b.z, 1.4, 0x7dffe0); toast(e.button ? 'Power button! Lights out.' : 'Bot asleep'); }
    if (e.kind === 'ouch') { hurtT = 0.9; hurtFrom = [e.x, e.z]; try { if (navigator.vibrate && touchOn) navigator.vibrate(30); } catch (_) {} }
    if (e.kind === 'got') toast((e.what === 'key' ? level.words.key : GOT[e.what]) + (LASERS[e.what] && gear.got.toString(2).replace(/0/g, '').length === 1 ? (touchOn ? ' Tap its name to switch.' : ' Q switches.') : ''));
    if (e.kind === 'swap') toast(LASERS[e.id].name);
    if (e.kind === 'robot') toast('Your new friend will follow you. Walk it out!');
    if (e.kind === 'hopOn') toast(touchOn ? 'Hang on! Tap Sneak to hop off.' : 'Hang on! C hops off.');
    if (e.kind === 'surprise') { spark(e.b.x, 1.1, e.b.z, 1.6, 0xffd45e); toast('That hydrant is a bot!'); }
    if (e.kind === 'pup') { spark(e.p.x, 0.7, e.p.z, 1.6, e.p.col); toast(e.p.name + ' is awake! ' + (e.left ? e.left + (e.left === 1 ? ' more pup' : ' more pups') + ' to find.' : 'That is the whole crew.')); }
    if (e.kind === 'engine') toast(level.words.power);
    if (e.kind === 'raider' && e.first) toast('Here they come! Water pushes them back.');
    if (e.kind === 'bark') toast('A bot is stopping the engine! Spray it.');
    if (e.kind === 'dropped') toast('That’s as far as the hose goes. Grab it again at the engine.');
    if (e.kind === 'ready2') toast(level.words.ready);
    if (e.kind === 'locked') toast(e.why);
    if (e.kind === 'door') toast(e.letter === 'K' ? level.words.door : level.words.door2 || 'Alley door open');
    if (e.kind === 'power') { toast(level.words.power); if (level.station) spark(level.station[0], 2.2, level.station[1], 3, 0x7dffe0); }
    if (e.kind === 'photo') { toast(level.words.acted); spark(level.plan[0], 1.4, level.plan[2], 1.6, 0xdfe8ff); }
    if (e.kind === 'bell') toast(jobs().some(j => j.id === 'quiet') ? 'The bell! Reach the red box ' + bellAt() + ' before it finishes.' : mission.bells === 1 ? 'A Lookout rang the bell! Turn it off at the red box ' + bellAt() + '.' : 'The bell is ringing!');
    if (e.kind === 'bellOff') toast(e.how === 'time' ? 'The bell stopped' : 'Bell off. Nice and quiet.');
    if (e.kind === 'helper') toast('A helper bot is coming');
    if (e.kind === 'hint') toast(touchOn ? e.touch : e.keys);
    if (e.kind === 'hot') toast('Laser is hot. Give it a second.');
  }
  fx.length = 0;
}

/* ---------- cards: start, briefing, pause, results ---------- */
const NAMES = { touch: 'touch', mouse: 'mouse or trackpad', keys: 'keyboard only' };
const secs = t => t < 60 ? t.toFixed(1) + ' s' : Math.floor(t / 60) + ':' + (t % 60).toFixed(1).padStart(4, '0');
let cardKind = 'menu', lostTo = '';
const hooks = { won: null, menu: null };                                // the online part (bn_online.js) fills these in
function card(kind) {
  const m = !!level.jobs; cardKind = kind;
  $('card').hidden = false; document.body.dataset.card = kind;
  $('kicker').textContent = { menu: 'S.N.O.O.Z.E. needs you', brief: 'Mission ' + level.number + ', ' + diff().name, pause: 'Paused', won: (m ? 'Mission complete, ' : 'Room clear, ') + diff().name, out: 'Tagged out' }[kind];
  $('title').textContent = { menu: 'Operation Bot Nap', brief: level.name, pause: 'Take a breath', won: m ? level.words.saved : 'All bots asleep!', out: lostTo === 'bell' ? 'The bell got through!' : 'Tagged out!' }[kind];
  $('lead').textContent = { menu: 'Madame Wideawake, a computer that never sleeps, has sent her bots to keep the whole town up all night. Zap them to sleep, one building at a time.', brief: level.brief || '', pause: 'The bots are waiting right where you left them.', won: m ? level.words.savedLead + (diff().rank < 2 ? ' Ready for ' + Object.values(DIFFS)[diff().rank + 1].name + '? Pick it on the menu.' : ' That was the hardest setting there is.') : '', out: lostTo === 'bell' ? 'Madame Wideawake heard it. Next time, get to the red box ' + bellAt() + ', or zap Lookouts before they ring.' : 'Too much static. Sneak behind low crates and let them come to you.' }[kind];
  $('start').textContent = { menu: m ? 'See the briefing' : 'Start training', brief: 'Start the mission', pause: 'Keep going', won: 'Play again', out: 'Try again' }[kind];
  $('second').hidden = kind !== 'pause';
  $('home').hidden = kind === 'menu'; $('moreGames').hidden = kind !== 'menu';
  $('results').hidden = kind !== 'won' && kind !== 'out';
  $('diffs').hidden = $('funBox').hidden = kind !== 'menu'; showDiffs(); showFuns();
  $('jobsBox').hidden = !m || (kind !== 'brief' && kind !== 'pause'); if (m) jobList($('jobsList'));
  $('help').hidden = kind === 'won' || kind === 'out' || kind === 'brief'; $('helpTouch').hidden = !touchOn; $('helpKeys').hidden = touchOn;
  $('settings').hidden = kind === 'brief'; $('news').hidden = $('foot2').hidden = $('onlineRow').hidden = kind !== 'menu';
  if (kind !== 'won') $('rOnline').hidden = $('lbWon').hidden = true;
  $('card').scrollTop = 0; $('start').focus({ preventScroll: true });
}
function startRound(fromMouse) { resetRound(); releaseAll(); perf.reset(); toastT = 0; $('toast').classList.remove('on'); listT = guideT = 0; for (const k in shown) delete shown[k]; room.userData.mat.color.setHex(0xffffff); begin(fromMouse); }
function resume(fromMouse) { releaseAll(); begin(fromMouse); }
function begin(fromMouse) { wakeAudio(); state = 'play'; $('card').hidden = true; document.body.dataset.card = ''; if (document.activeElement) document.activeElement.blur(); if (fromMouse && !touchOn) grabMouse(); }
function pause() { if (state !== 'play') return; state = 'pause'; releaseAll(); if (locked()) document.exitPointerLock(); card('pause'); }
function openLevel(id) { if (levelId !== id) showLevel(id); resetRound(); [me.x, me.z, me.yaw] = level.view; }
function menu() { state = 'menu'; openLevel(save.level); card('menu'); if (hooks.menu) hooks.menu(); }
function mainButton(fromMouse) {
  if (state === 'pause') resume(fromMouse);
  else if (state === 'menu' && cardKind === 'menu') { wakeAudio(); if (level.jobs) card('brief'); else startRound(fromMouse); }
  else if (state !== 'play') { if (cardKind === 'brief') flyNote(); startRound(fromMouse); }
}
// the briefing folds itself into a paper airplane and flies off
function flyNote() { const p = $('plane'); p.classList.remove('go'); void p.offsetWidth; p.classList.add('go'); }
function finishRound(won, why = '') {
  lostTo = why;
  state = won ? 'won' : 'out'; if (locked()) document.exitPointerLock(); emit(state, {});
  const had = beaten(), how = inp.used.touch ? 'touch' : inp.used.mouse ? 'mouse' : 'keys', slot = levelId + (save.diff === 'spy' ? '' : '.' + save.diff), bests = save.best[slot] || (save.best[slot] = {}), old = bests[how], best = won && !fun && !(old <= roundT);   // fun modes never count
  if (best) { bests[how] = Math.round(roundT * 10) / 10; writeSave(); }
  const opened = Object.values(FUNS).filter(f => f.need > had && f.need <= beaten()).map(f => f.name);
  if (won && !fun && hooks.won) hooks.won({ level: levelId, diff: save.diff, t: Math.round(roundT * 1000), ctl: inp.used.touch ? 'touch' : 'keys' });
  const p = perf.report(), asleep = bots.filter(b => b.mood === 'asleep').length, rows = [
    [won ? 'Time' : 'Lasted', secs(roundT) + (best && old ? ', new best' : '')],
    ['Best with ' + NAMES[how], bests[how] ? secs(bests[how]) : 'none yet'],
    ...(level.jobs ? [['Target time', secs(diff().time) + (won && roundT <= diff().time ? ', beaten!' : '')], ['Bots put to sleep', asleep + ' of ' + bots.length], level.story ? ['Story lamps lit', lampsNow.filter(q => q.lit).length + ' of ' + lampsNow.length] : level.engine ? ['Fire pups awake', pups.filter(p => p.up).length + ' of ' + pups.length] : ['Times the bell rang', String(mission.bells)]] : []),
    ...(fun ? [['Fun mode', FUNS[fun].name + ' (times don’t count)']] : []), ...(opened.length ? [['Fun mode unlocked', opened.join(', ')]] : []),
    ['Pulses that hit', stats.pulses ? Math.round(stats.hits / stats.pulses * 100) + '%' : 'none fired'],
    ['Times you got zapped', String(stats.tagged)],
    ['Frames per second', p ? p.avg + ' (slowest moments ' + p.low + ')' : 'too short to tell']];
  $('results').replaceChildren(...rows.map(r => { const d = document.createElement('div'); for (const [i, t] of r.entries()) { const s = document.createElement(i ? 'b' : 'span'); s.textContent = t; d.append(s); } return d; }));
  // a beat to enjoy it before the card covers the room
  const at = state; setTimeout(() => { if (state === at) { releaseAll(); card(at); } }, won ? level.outro || (level.jobs ? 1800 : 900) : 500);
}
$('start').addEventListener('click', e => { if (save.tilt && touchOn) askTilt(); mainButton(e.detail > 0); });
$('second').addEventListener('click', e => startRound(e.detail > 0));
$('home').addEventListener('click', menu);
$('tc').addEventListener('pointerdown', e => { if (state === 'play' && level.jobs) { e.preventDefault(); listT = listT > 0 ? 0 : 4; } });

/* ---------- difficulty ---------- */
for (const id in DIFFS) {
  const b = document.createElement('button'); b.type = 'button'; b.dataset.diff = id; b.textContent = DIFFS[id].name; b.setAttribute('role', 'radio');
  b.addEventListener('click', () => setDiff(id)); $('diffRow').append(b);
}
for (const id of ['toystore', 'icecream', 'bikeshop', 'firestation', 'library', 'training']) {
  const b = document.createElement('button'); b.type = 'button'; b.dataset.level = id; b.textContent = LEVELS[id].short; b.setAttribute('role', 'radio');
  b.addEventListener('click', () => chooseLevel(id)); $('levelRow').append(b);
}
function chooseLevel(id) { save.level = id; writeSave(); openLevel(id); card('menu'); }
// Up and Down on the menu step through the missions
function stepLevel(by) { const all = [...$('levelRow').children].map(b => b.dataset.level), i = clamp(all.indexOf(save.level) + by, 0, all.length - 1); chooseLevel(all[i]); }
function showDiffs() {
  for (const b of $('levelRow').children) { const on = b.dataset.level === save.level; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; }
  for (const b of $('diffRow').children) { const on = b.dataset.diff === save.diff; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; }
  $('diffSay').textContent = diff().say;
}
function setDiff(id) { save.diff = id; writeSave(); if (state === 'menu') openLevel(levelId); showDiffs(); }
// Left and Right on the menu step through them
function stepDiff(by) { const all = Object.keys(DIFFS), i = clamp(all.indexOf(save.diff) + by, 0, all.length - 1); setDiff(all[i]); }

/* ---------- fun modes ---------- */
for (const id of ['', ...Object.keys(FUNS)]) {
  const b = document.createElement('button'); b.type = 'button'; b.dataset.fun = id; b.setAttribute('role', 'radio');
  b.addEventListener('click', () => { if (!id || funOpen(id)) { save.fun = id; writeSave(); if (state === 'menu') openLevel(levelId); showFuns(); } else showFuns(id); }); $('funRow').append(b);
}
// asked: a locked one somebody tapped, so the line below says how to open it
function showFuns(asked) {
  const now = funOpen(save.fun) ? save.fun : '', n = beaten(), next = asked || Object.keys(FUNS).find(id => !funOpen(id));
  for (const b of $('funRow').children) {
    const id = b.dataset.fun, on = id === now, open = !id || funOpen(id);
    b.textContent = id ? FUNS[id].name + (open ? '' : ' (locked)') : 'Off'; b.classList.toggle('locked', !open); b.setAttribute('aria-checked', on);
  }
  const how = next && 'To open ' + FUNS[next].name + ', beat the target time in ' + FUNS[next].need + (FUNS[next].need > 1 ? ' different missions' : ' mission') + '. You have ' + n + '.';
  $('funSay').textContent = asked ? how : now ? FUNS[now].say + ' Times don’t count.' : how || 'All open! Times don’t count while one is on.';
}

/* ---------- settings ---------- */
function showSettings() {
  $('sCtl').value = save.ctl; $('sStick').value = save.stick; $('sAssist').value = save.assist; $('sLook').value = save.look; $('sView').value = save.view; $('sViewN').textContent = save.view > 0 ? 'Wider' : save.view < 0 ? 'Narrower' : 'Normal'; $('sAuto').checked = save.autoFire; $('sLefty').checked = save.lefty; $('sMute').checked = !save.mute; $('sMusic').checked = save.music;
  $('hStick').textContent = save.stick === 'turn' ? 'Push up to walk, left or right to turn' : 'Slide any way to move';
  $('sTilt').checked = save.tilt; $('sTiltAmt').value = save.tiltAmt; $('sTiltN').textContent = save.tiltAmt + '%'; $('tiltRow').hidden = !tiltable(); $('tiltAmtRow').hidden = !tiltable() || !save.tilt; $('tiltSay').textContent = tilt.say; $('tiltSay').hidden = !tilt.say || !tiltable();
  $('sAssistN').textContent = save.assist ? save.assist + '%' : 'Off'; $('sLookN').textContent = save.look + '%';
}
for (const id of ['sCtl', 'sStick', 'sAssist', 'sLook', 'sView', 'sAuto', 'sLefty', 'sMute', 'sMusic', 'sTilt', 'sTiltAmt']) $(id).addEventListener('input', () => {
  save.ctl = $('sCtl').value; save.stick = $('sStick').value; save.assist = +$('sAssist').value; save.look = +$('sLook').value; save.view = +$('sView').value; save.autoFire = $('sAuto').checked; save.lefty = $('sLefty').checked; save.mute = !$('sMute').checked; save.music = $('sMusic').checked;
  if (out) out.gain.value = save.mute ? 0 : 0.5;
  const wants = $('sTilt').checked && !save.tilt; save.tilt = $('sTilt').checked; save.tiltAmt = +$('sTiltAmt').value; if (wants) tryTilt(); else if (!save.tilt) tilt.say = '';
  writeSave(); applyCtl(); resize(); showSettings(); $('helpTouch').hidden = !touchOn; $('helpKeys').hidden = touchOn;
});

// just switched on: ask if the device wants asking, then say so if no readings come (the claude.ai copy can't get any)
async function tryTilt() {
  tilt.seen = false; if (!await askTilt()) { showSettings(); return; }
  setTimeout(() => { if (save.tilt && !tilt.seen) { tilt.say = 'No tilt readings here. It works in the web version, on phones and tablets.'; showSettings(); } }, 1500);
}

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
  if (state === 'menu') me.yaw = level.view[2] + Math.sin(now / 5200) * 0.35;
  playEvents(); playMusic(); playBell(dt); draw(dt); hud(dt);
}
addEventListener('blur', () => { releaseAll(); pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

$('ver').textContent = GAME_VERSION; $('verMenu').textContent = GAME_VERSION;
$('newsV').textContent = 'New in ' + GAME_VERSION + ':'; $('newsT').textContent = CHANGELOG[0][1];
// Launch Pad opens a mission with ?map=toystore. Unknown values are ignored, and it isn't saved as the favorite until it's played.
try { const want = new URLSearchParams(location.search).get('map'); if (want && Object.prototype.hasOwnProperty.call(LEVELS, want)) save.level = want; } catch (_) {}
// More games goes to Launch Pad; anywhere but the live site it opens a new tab, so nobody loses the game
if (!(location.hostname === 'dirtmxflight.github.io' && window.top === window)) { $('moreGames').target = '_blank'; $('moreGames').rel = 'noopener'; }
menu(); applyCtl(); showSettings(); resize(); card('menu');
const makeSigns = () => { signTex = { huh: sign('?', '#ffd45e'), alert: sign('!', '#ff7a5c'), zzz: sign('Zz', '#9fc0ff') }; botView.forEach(v => { v.mood = ''; }); pictures.forEach(p => p()); };
if (document.fonts && document.fonts.load) document.fonts.load('110px Anton').then(makeSigns, makeSigns); else makeSigns();
requestAnimationFrame(frame);
