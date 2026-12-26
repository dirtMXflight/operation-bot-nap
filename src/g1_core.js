/* ======================================================================
   Operation Bot Nap, part 1: version, settings and small math helpers.
   Units are meters and radians. +x is right on the map, +z is down.
   A heading (yaw) of 0 looks up the map, toward -z; turning left is +.
   ====================================================================== */
const GAME_VERSION = 'v5';
const CHANGELOG = [
  ['v5', 'Save the Library! The Hushers can\'t see you, but they hear everything. Stay on the rugs, turn the mirrors, bounce your laser around corners to light the story lamps, then start a bedtime story that puts every bot to sleep.'],
  ['v4', 'Run! Hold Shift or X, or tap Run, for a burst of speed. Your laser fires faster too. Beat the target times to open three fun modes: Paint trails, Tiny bots and Moon bounce. On a phone or tablet you can also tilt to aim.'],
  ['v3', 'Save the Fire Station! Slide down the poles, wake the robot fire pups in any order, then grab the hose and guard the fire engine. Watch out for hydrants that are not hydrants. Plus, More games is now a big button.'],
  ['v2', 'Save the Bike Shop! Stop the giant power wheel, hop on a dirt bike and beat the Rollers to the finish line. Plus the new Stargazer laser with a scope.'],
  ['v1', 'Online leaderboards! On the web version, pick an agent name made from fun words (your name from Sky Spangled or Dust Devil MX works too) and see who saves each shop fastest.'],
  ['v0.5', 'Save the Ice Cream Shop! Plus two new laser settings, a wind-up mouse, and a toy robot to rescue.'],
  ['v0.4', 'A wider view, and three difficulty levels: Spy, Soldier and Special Forces.'],
  ['v0.3', 'The first real mission: save the Toy Store.'],
  ['v0.2', 'Smoother arrow keys and easier turning with your thumb.'],
  ['v0.1', 'The first test: one room and three sleepy bots.']
];
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const RAD = Math.PI / 180;
const wrapPi = a => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };
// how far to move toward a goal this frame, the same at any frame rate
const ease = (k, dt) => 1 - Math.exp(-k * dt);

/* ---------- settings kept on this device ---------- */
const SAVE_KEY = 'operationbotnap.v0';
const DEFAULTS = { fun: '', tilt: false, tiltAmt: 100, ctl: 'auto', assist: 100, look: 100, view: 0, diff: 'spy', level: 'toystore', stick: 'turn', autoFire: false, lefty: false, mute: false, music: true };
const STARTER = 'Agent 1';          // holds the records until someone picks an online name
/* agents: each player's own records, by agent name. cur: who is playing on this device now.
   save.best is a shortcut to the current agent's best times and is never stored by itself. */
let save = Object.assign({}, DEFAULTS, { agents: { [STARTER]: { best: {} } }, cur: STARTER });
Object.defineProperty(save, 'best', { get: () => save.agents[save.cur].best, set: b => { save.agents[save.cur].best = b; } });
const fmt = t => { const m = Math.floor(t / 60), s = Math.floor((t - m * 60) * 10 + 1e-6) / 10; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); };
const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// best times: one set per level and difficulty, one time per way of playing. Anything odd is dropped.
// A plain level name means Spy, so times from before there were difficulties still count.
function cleanBest(b) {
  const old = b && typeof b === 'object' ? b : {}, out = {};
  for (const l of ['training', 'toystore', 'icecream', 'bikeshop', 'firestation', 'library']) for (const d of ['', '.soldier', '.special']) {
    const s = old[l + d]; if (!s || typeof s !== 'object') continue;
    out[l + d] = {}; for (const k of ['touch', 'mouse', 'keys']) if (s[k] > 0 && isFinite(s[k])) out[l + d][k] = +s[k];
  }
  return out;
}
try {
  const s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
  if (s && typeof s === 'object') {
    if (['auto', 'touch', 'laptop'].includes(s.ctl)) save.ctl = s.ctl;
    if (s.view >= -10 && s.view <= 16) save.view = +s.view;
    if (['toystore', 'icecream', 'bikeshop', 'firestation', 'library', 'training'].includes(s.level)) save.level = s.level;
    if (['spy', 'soldier', 'special'].includes(s.diff)) save.diff = s.diff;
    if (['turn', 'slide'].includes(s.stick)) save.stick = s.stick;
    if (s.assist >= 0 && s.assist <= 150) save.assist = +s.assist;
    if (s.look >= 40 && s.look <= 250) save.look = +s.look;
    if (s.tiltAmt >= 40 && s.tiltAmt <= 250) save.tiltAmt = +s.tiltAmt;
    if (['paint', 'tiny', 'moon'].includes(s.fun)) save.fun = s.fun;       // checked again before each round: it may not be unlocked
    for (const k of ['autoFire', 'lefty', 'mute', 'tilt']) save[k] = s[k] === true;
    save.music = s.music !== false;
    if (s.agents && typeof s.agents === 'object') {
      const all = {};
      for (const n of Object.keys(s.agents).slice(0, 50)) if (/^[A-Z][A-Za-z0-9 ]{0,39}$/.test(n)) all[n] = { best: cleanBest(s.agents[n] && s.agents[n].best) };
      if (Object.keys(all).length) { save.agents = all; save.cur = Object.prototype.hasOwnProperty.call(all, s.cur) ? s.cur : Object.keys(all)[0]; }
    } else {                        // saves from before v1 had one player; the first builds had only the training room
      const old = s.best && typeof s.best === 'object' ? s.best : {};
      save.best = cleanBest(Object.assign({ training: old }, old));
    }
  }
} catch (_) {}
const writeSave = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {} };
