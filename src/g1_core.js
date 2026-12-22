/* ======================================================================
   Operation Bot Nap, part 1: version, settings and small math helpers.
   Units are meters and radians. +x is right on the map, +z is down.
   A heading (yaw) of 0 looks up the map, toward -z; turning left is +.
   ====================================================================== */
const GAME_VERSION = 'v0.5';
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const RAD = Math.PI / 180;
const wrapPi = a => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };
// how far to move toward a goal this frame, the same at any frame rate
const ease = (k, dt) => 1 - Math.exp(-k * dt);

/* ---------- settings kept on this device ---------- */
const SAVE_KEY = 'operationbotnap.v0';
const DEFAULTS = { ctl: 'auto', assist: 100, look: 100, view: 0, diff: 'spy', level: 'toystore', stick: 'turn', autoFire: false, lefty: false, mute: false, music: true, best: {} };
let save = Object.assign({}, DEFAULTS, { best: {} });
try {
  const s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
  if (s && typeof s === 'object') {
    if (['auto', 'touch', 'laptop'].includes(s.ctl)) save.ctl = s.ctl;
    if (s.view >= -10 && s.view <= 16) save.view = +s.view;
    if (['toystore', 'icecream', 'training'].includes(s.level)) save.level = s.level;
    if (['spy', 'soldier', 'special'].includes(s.diff)) save.diff = s.diff;
    if (['turn', 'slide'].includes(s.stick)) save.stick = s.stick;
    if (s.assist >= 0 && s.assist <= 150) save.assist = +s.assist;
    if (s.look >= 40 && s.look <= 250) save.look = +s.look;
    for (const k of ['autoFire', 'lefty', 'mute']) save[k] = s[k] === true;
    save.music = s.music !== false;
    // best times: one set per level and difficulty, one time per way of playing.
    // A plain level name means Spy, so times from before there were difficulties still count.
    const old = s.best && typeof s.best === 'object' ? s.best : {}, sets = { training: old.training || old };
    for (const l of ['training', 'toystore', 'icecream']) for (const d of ['', '.soldier', '.special']) if (old[l + d] && typeof old[l + d] === 'object') sets[l + d] = old[l + d];
    save.best = {};
    for (const l in sets) { save.best[l] = {}; for (const k of ['touch', 'mouse', 'keys']) if (sets[l][k] > 0 && isFinite(sets[l][k])) save.best[l][k] = +sets[l][k]; }
  }
} catch (_) {}
const writeSave = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {} };
