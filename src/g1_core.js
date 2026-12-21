/* ======================================================================
   Operation Bot Nap, part 1: version, settings, small math helpers and
   the level (a text map, its solid boxes, line of sight and bot paths).
   Units are meters and radians. +x is right on the map, +z is down.
   A heading (yaw) of 0 looks up the map, toward -z; turning left is +.
   ====================================================================== */
const GAME_VERSION = 'v0.2';
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const RAD = Math.PI / 180;
const wrapPi = a => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };
// how far to move toward a goal this frame, the same at any frame rate
const ease = (k, dt) => 1 - Math.exp(-k * dt);

/* ---------- settings kept on this device ---------- */
const SAVE_KEY = 'operationbotnap.v0';
const DEFAULTS = { ctl: 'auto', assist: 100, look: 100, stick: 'turn', autoFire: false, lefty: false, mute: false, best: {} };
let save = Object.assign({}, DEFAULTS);
try {
  const s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
  if (s && typeof s === 'object') {
    if (['auto', 'touch', 'laptop'].includes(s.ctl)) save.ctl = s.ctl;
    if (['turn', 'slide'].includes(s.stick)) save.stick = s.stick;
    if (s.assist >= 0 && s.assist <= 150) save.assist = +s.assist;
    if (s.look >= 40 && s.look <= 250) save.look = +s.look;
    for (const k of ['autoFire', 'lefty', 'mute']) save[k] = s[k] === true;
    if (s.best && typeof s.best === 'object') for (const k of ['touch', 'mouse', 'keys']) if (s.best[k] > 0 && isFinite(s.best[k])) save.best[k] = +s.best[k];
  }
} catch (_) {}
const writeSave = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {} };

/* ---------- the test room ----------
   # wall    S shelf (tall: hides you standing)    C crate (low: hides you sneaking)
   P the agent's starting spot                      . floor */
const MAP = [
  '######################',
  '#....................#',
  '#..S....CC......S....#',
  '#..S............S....#',
  '#..S............S....#',
  '#.......CC...........#',
  '#............####....#',
  '#...C........#.......#',
  '#...C........#.......#',
  '#............#.......#',
  '#..SSS.......#..CC...#',
  '#............#.......#',
  '#.......C....#.......#',
  '#######............C.#',
  '#.P..................#',
  '######################'
];
const MAP_W = MAP[0].length, MAP_H = MAP.length;
const TALL = { '#': 3.2, S: 2.2, C: 1.0 };
const cellAt = (cx, cz) => (cz < 0 || cz >= MAP_H || cx < 0 || cx >= MAP_W) ? '#' : MAP[cz][cx];
const solidAt = (cx, cz) => cellAt(cx, cz) in TALL;

// bots and the loop each one walks while nothing is wrong
const BOT_SPAWNS = [
  { type: 'sweeper', loop: [[11.5, 9.5], [11.5, 4.5], [6.5, 4.5], [6.5, 9.5]] },
  { type: 'sweeper', loop: [[18.5, 2.5], [18.5, 5.5], [13.5, 4.5], [13.5, 1.5]] },
  { type: 'lookout', loop: [[17.5, 8.5]] }
];

// solid boxes: runs of the same block in a row are joined, so there are fewer to test
const BOXES = [];
for (let z = 0; z < MAP_H; z++) for (let x = 0; x < MAP_W; x++) {
  const c = MAP[z][x];
  if (!(c in TALL)) continue;
  let e = x; while (e + 1 < MAP_W && MAP[z][e + 1] === c) e++;
  BOXES.push({ x0: x, x1: e + 1, z0: z, z1: z + 1, h: TALL[c] });
  x = e;
}

// distance along a ray to the first solid thing (walls, shelves, crates, floor, ceiling)
function rayWorld(ox, oy, oz, dx, dy, dz, max) {
  let best = max;
  if (dy < -1e-6) best = Math.min(best, -oy / dy);
  if (dy > 1e-6) best = Math.min(best, (3.2 - oy) / dy);
  for (const b of BOXES) {
    let t0 = 0, t1 = best;
    for (let a = 0; a < 3; a++) {
      const o = a === 0 ? ox : a === 1 ? oy : oz, d = a === 0 ? dx : a === 1 ? dy : dz;
      const lo = a === 0 ? b.x0 : a === 1 ? 0 : b.z0, hi = a === 0 ? b.x1 : a === 1 ? b.h : b.z1;
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { t1 = -1; break; } continue; }
      let n = (lo - o) / d, f = (hi - o) / d; if (n > f) { const s = n; n = f; f = s; }
      if (n > t0) t0 = n; if (f < t1) t1 = f;
      if (t0 > t1) break;
    }
    if (t0 <= t1 && t0 < best) best = t0;
  }
  return best;
}
function canSee(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz);
  return d < 1e-6 || rayWorld(ax, ay, az, dx / d, dy / d, dz / d, d) >= d - 1e-4;
}

// push a circle out of every solid cell it overlaps, so it slides along walls
function slide(o, r) {
  for (let pass = 0; pass < 2; pass++)
    for (let cz = Math.floor(o.z - r); cz <= Math.floor(o.z + r); cz++) for (let cx = Math.floor(o.x - r); cx <= Math.floor(o.x + r); cx++) {
      if (!solidAt(cx, cz)) continue;
      const nx = clamp(o.x, cx, cx + 1), nz = clamp(o.z, cz, cz + 1), dx = o.x - nx, dz = o.z - nz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d > 1e-6) { o.x = nx + dx / d * r; o.z = nz + dz / d * r; continue; }
      // the centre itself is inside the block: leave by the nearest open side
      const out = [[o.x - cx, -1, 0], [cx + 1 - o.x, 1, 0], [o.z - cz, 0, -1], [cz + 1 - o.z, 0, 1]].filter(s => !solidAt(cx + s[1], cz + s[2])).sort((a, b) => a[0] - b[0])[0];
      if (out) { if (out[1]) o.x = out[1] < 0 ? cx - r : cx + 1 + r; else o.z = out[2] < 0 ? cz - r : cz + 1 + r; }
    }
}

// shortest walk between two spots over open cells; returns the cell centres to visit
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function findPath(ax, az, bx, bz) {
  const s = Math.floor(az) * MAP_W + Math.floor(ax), g = Math.floor(bz) * MAP_W + Math.floor(bx);
  if (s === g) return [[bx, bz]];
  const from = new Int32Array(MAP_W * MAP_H).fill(-1), q = [s]; from[s] = s;
  for (let i = 0; i < q.length && from[g] < 0; i++) {
    const cx = q[i] % MAP_W, cz = (q[i] / MAP_W) | 0;
    for (const [dx, dz] of DIRS) {
      const n = (cz + dz) * MAP_W + cx + dx;
      if (solidAt(cx + dx, cz + dz) || from[n] >= 0) continue;
      if (dx && dz && (solidAt(cx + dx, cz) || solidAt(cx, cz + dz))) continue;   // no cutting corners
      from[n] = q[i]; q.push(n);
    }
  }
  if (from[g] < 0) return [];
  const out = []; for (let c = g; c !== s; c = from[c]) out.push([c % MAP_W + 0.5, ((c / MAP_W) | 0) + 0.5]);
  return out.reverse();
}
