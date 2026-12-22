/* ======================================================================
   Part 3: the rules of play. The agent, auto-aim, the laser, the bots and
   their static balls. Nothing here draws anything, so tests can run it
   without a screen.
   ====================================================================== */
let state = 'menu';                 // menu, play, pause, won, out
let roundT = 0;                     // seconds on the clock this round
const stats = { pulses: 0, hits: 0, tagged: 0 };
const me = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, eye: 1.6, energy: 100, shield: 0, heat: 0, hot: false, wait: 0, step: 0 };
const bots = [], balls = [], fx = [];
const PLAYER_R = 0.35, BOT_R = 0.42;
const BOT_PARTS = [[0.35, 0.40], [0.75, 0.42], [1.12, 0.36]];            // body: height and size of each hit ball
const BUTTON_Y = 1.52, BUTTON_R = 0.15;                                  // the power button on top: one hit and it sleeps
const BOT_EYE = 1.15;
const emit = (kind, o) => fx.push(Object.assign({ kind }, o));           // sounds and sparks for parts 4 and 5 to show

function resetRound() {
  openDoors.clear(); let px = 1, pz = 1; level.map.forEach((r, z) => { const x = r.indexOf('P'); if (x >= 0) { px = x; pz = z; } });
  Object.assign(me, { x: px + 0.5, z: pz + 0.5, vx: 0, vz: 0, yaw: level.face, pitch: 0, eye: 1.6, energy: 100, shield: 0, heat: 0, hot: false, wait: 0, step: 0 });
  bots.length = balls.length = fx.length = 0; roundT = 0;
  Object.assign(stats, { pulses: 0, hits: 0, tagged: 0 });
  inp.sneak = false; inp.used = { touch: false, mouse: false, keys: false };
  aim.target = null; aim.keep = 0; resetMission(); resetGear(); resetRide();
  level.bots.filter(b => (b.from || 0) <= diff().rank).forEach(addBot);
}
// each kind of bot: hits to fall asleep, walking speed, chasing speed, and how much slower it throws
const KINDS = { sweeper: { hp: 3, walk: 1.5, chase: 2.5, slow: 1 }, lookout: { hp: 4, walk: 1.6, chase: 2.5, slow: 1 }, roller: { hp: 2, walk: 2.7, chase: 3.9, slow: 1.35 } };
function addBot(s) {
  const i = bots.length, face = s.face !== undefined ? s.face : 0;
  bots.push({
    id: i, type: s.type, x: s.loop[0][0], z: s.loop[0][1], yaw: face, home: face, post: face, loop: s.loop, leg: 0, ringT: 0, age: 9, hp: KINDS[s.type].hp + diff().tough, mood: 'patrol', seen: 0,
    t: 0, path: [], pathT: 0, shot: 1.5, lx: 0, lz: 0, flash: 0, sleepT: 0
  });
  return bots[i];
}

/* ---------- auto-aim ----------
   One cone per input: wide for thumbs and keys, narrow for a mouse.
   pull   how strongly the view follows a bot (turning, then up and down)
   drag   how much slower the view turns while a bot is in the circle */
const ASSIST = {
  touch: { cone: 12, yaw: 2.2, pitch: 4, drag: 0.8 },
  keys: { cone: 14, yaw: 2.0, pitch: 5, drag: 1 },
  mouse: { cone: 4, yaw: 0, pitch: 0, drag: 1 },
  aim: { cone: 3, yaw: 0, pitch: 0, drag: 0.75 }
};
const AIM_RANGE = 25;
const aim = { target: null, spot: null, keep: 0, grip: 0 };           // grip: the pull fades in, so the view never lurches
const assistNow = () => ASSIST[inp.aim ? 'aim' : inp.src];
const coneNow = () => assistNow().cone * Math.min(1.25, save.assist / 100) * diff().circle * RAD;
const lookDir = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];

// the part of a bot the agent can see right now: middle first, then head, then wheels
function visibleSpot(b) {
  for (const y of [0.8, 1.2, 0.35]) if (canSee(me.x, me.eye, me.z, b.x, y, b.z)) return [b.x, y, b.z];
  return null;
}
function pickTarget(dt) {
  const cone = coneNow(), f = lookDir(me.yaw, me.pitch);
  aim.keep = Math.max(0, aim.keep - dt);
  let best = null, spot = null, score = Infinity;
  if (cone > 0) for (const b of bots) {
    if (b.mood === 'asleep') continue;
    const dx = b.x - me.x, dz = b.z - me.z, d = Math.hypot(dx, dz);
    if (d > AIM_RANGE) continue;
    const s = visibleSpot(b); if (!s) continue;
    const dy = s[1] - me.eye, l = Math.hypot(dx, dy, dz) || 1;
    // measured to the bot's edge, so big close bots count as "in the circle" sooner
    const a = Math.max(0, Math.acos(clamp((dx * f[0] + dy * f[1] + dz * f[2]) / l, -1, 1)) - Math.atan(0.3 / l));
    // the current target may drift a little outside before it is dropped, so it never flickers between two
    const held = b === aim.target && aim.keep > 0;
    if (a > cone * (held ? 1.25 : 1)) continue;
    const sc = a + d * 0.002 - (held ? 2 * RAD : 0);
    if (sc < score) { score = sc; best = b; spot = s; }
  }
  if (best) aim.keep = 0.25;
  if (best !== aim.target) aim.grip = 0;
  aim.target = best; aim.spot = spot;
}
function turnView(dt) {
  const A = assistNow(), k = save.assist / 100;
  let lx = inp.lookX, ly = inp.lookY; inp.lookX = inp.lookY = 0;
  if (aim.target) { const s = 1 - (1 - A.drag) * Math.min(1, k); lx *= s; ly *= s; }
  me.yaw = wrapPi(me.yaw - lx); me.pitch = clamp(me.pitch + ly, -1.3, 1.3);
  const busy = lx || ly || inp.mx || inp.mz || inp.fire;                 // the view never moves by itself while you do nothing
  if (aim.target && k > 0) {
    const s = aim.spot, dx = s[0] - me.x, dz = s[2] - me.z;
    const ey = wrapPi(Math.atan2(-dx, -dz) - me.yaw), ep = Math.atan2(s[1] - me.eye, Math.hypot(dx, dz)) - me.pitch;
    // never fight a player who is turning away (looking right is a negative turn)
    const away = Math.abs(lx) > 1e-4 && Math.sign(-lx) !== Math.sign(ey);
    aim.grip = busy && !away ? Math.min(1, aim.grip + dt / 0.3) : 0;
    if (A.yaw && busy && !away) me.yaw = wrapPi(me.yaw + ey * ease(A.yaw * k * aim.grip, dt));
    if (A.pitch && busy && !(Math.abs(ly) > 1e-4 && Math.sign(ly) !== Math.sign(ep))) me.pitch += ep * ease(A.pitch * k * aim.grip, dt);
  } else if (!inp.aim && inp.src === 'keys') me.pitch *= 1 - ease(4, dt);   // keyboard only: the view levels itself
  else if (!inp.aim && inp.src === 'touch' && save.stick === 'turn' && inp.mz && !T.look && !T.fire) me.pitch *= 1 - ease(1.5, dt);   // and gently while a thumb walks
}

/* ---------- the agent ---------- */
function moveAgent(dt) {
  me.low = inp.sneak || inTunnel(me.x, me.z, 0.55);                      // you always duck for a tunnel
  if (me.low && ride.on) hopOff();
  const top = inp.aim ? 0 : ride.on ? RIDE_SPEED : me.low ? 1.9 : 4.2;
  const s = Math.sin(me.yaw), c = Math.cos(me.yaw), wx = (inp.mx * c - inp.mz * s) * top, wz = (-inp.mx * s - inp.mz * c) * top;
  const k = ease(cellAt(Math.floor(me.x), Math.floor(me.z)) === 'I' ? 2.4 : ride.on ? 3.5 : 12, dt); me.vx += (wx - me.vx) * k; me.vz += (wz - me.vz) * k;
  me.x += me.vx * dt; me.z += me.vz * dt; slide(me, PLAYER_R, blocksAgent);
  me.eye += ((me.low ? 0.92 : ride.on ? 1.7 : 1.6) - me.eye) * ease(12, dt);
  // footsteps: running can be heard, sneaking can't
  const v = Math.hypot(me.vx, me.vz); me.step += v * dt;
  if (me.step > 1.7) { me.step = 0; if (!me.low) { emit(ride.on ? 'purr' : 'step', {}); noise(me.x, me.z, ride.on ? 8 : 3.5); } }
}
/* ---------- a dirt bike to ride, on levels that have one ----------
   Hop on with Use, hop off by sneaking (or ducking into a tunnel). Fast, but loud, and slow to turn and stop. */
const RIDE_SPEED = 7;
const ride = { x: 0, z: 0, yaw: 0, on: false };
function resetRide() { const b = level.bike; ride.on = false; if (b) [ride.x, ride.z, ride.yaw] = b; }
function hopOff() { Object.assign(ride, { x: me.x, z: me.z, yaw: me.yaw, on: false }); emit('hopOff', {}); }

function noise(x, z, r) {
  for (const b of bots) if ((b.mood === 'patrol' || b.mood === 'search') && Math.hypot(b.x - x, b.z - z) < r) { b.mood = 'curious'; b.t = 0; b.lx = x; b.lz = z; b.seen = Math.max(b.seen, 0.35); }
}

/* ---------- one laser gadget, four settings ----------
   gap   seconds between pulses        heat  how much each pulse warms it (1 is too hot)
   hit   strength of one ray           loud  how far it's heard, compared with Whisper
   fan   side angles of its rays, in degrees      reach  meters
   zoom  how far Aim zooms in, when it has its own scope */
const LASERS = {
  whisper: { name: 'Whisper', gap: 0.24, heat: 0.13, hit: 1, loud: 1, fan: [0], reach: 60 },
  popcorn: { name: 'Popcorn', gap: 0.11, heat: 0.075, hit: 0.65, loud: 2, fan: [0], reach: 60 },
  prism: { name: 'Prism', gap: 0.62, heat: 0.27, hit: 1, loud: 1.4, fan: [-9, -4.5, 0, 4.5, 9], reach: 9 },
  stargazer: { name: 'Stargazer', gap: 0.95, heat: 0.4, hit: 3, loud: 1, fan: [0], reach: 60, zoom: 0.36 }
};
const COOL = 0.34, MICE = 2;
const gear = { has: ['whisper'], now: 'whisper', mice: MICE, mouse: null, got: 0 };
const gun = () => LASERS[gear.now];
function resetGear() { gear.has = level.jobs ? ['whisper'] : Object.keys(LASERS); gear.now = 'whisper'; gear.mice = MICE; gear.mouse = null; gear.got = 0; }
function pickLaser(i) { const id = gear.has[i]; if (id && id !== gear.now) { gear.now = id; me.wait = Math.max(me.wait, 0.25); emit('swap', { id }); } }

// the wind-up mouse rolls ahead of you, then squeaks until the bots nearby come and look
function updateMouse(dt) {
  if (inp.mouse) {
    inp.mouse = 0;
    if (gear.mice > 0 && !gear.mouse) { gear.mice--; gear.mouse = { x: me.x, z: me.z, vx: -Math.sin(me.yaw) * 4.5, vz: -Math.cos(me.yaw) * 4.5, yaw: me.yaw, t: 0, squeak: 1.6 }; emit('wind', {}); }
  }
  const m = gear.mouse; if (!m) return;
  m.t += dt; if (m.t < 1.6) { m.x += m.vx * dt; m.z += m.vz * dt; slide(m, 0.15, blocksAgent); }
  m.squeak -= dt;
  if (m.squeak <= 0) {
    m.squeak = 0.8; emit('squeak', {});
    for (const b of bots) if ((b.mood === 'patrol' || b.mood === 'search' || b.mood === 'curious') && Math.hypot(b.x - m.x, b.z - m.z) < 10) { if (b.mood !== 'curious') b.t = 0; b.mood = 'curious'; b.t = Math.min(b.t, 2); b.lx = m.x; b.lz = m.z; }
  }
  if (m.t > 9) { gear.mouse = null; emit('fizz', { x: m.x, y: 0.1, z: m.z }); }
}
function raySphere(ox, oy, oz, d, x, y, z, r) {
  const cx = x - ox, cy = y - oy, cz = z - oz, t = cx * d[0] + cy * d[1] + cz * d[2], q = cx * cx + cy * cy + cz * cz - t * t;
  if (t < 0 || q > r * r) return Infinity;
  return Math.max(0, t - Math.sqrt(r * r - q));
}
function shoot() {
  let d = lookDir(me.yaw, me.pitch);
  if (aim.target) {                                                     // bend the pulse onto the bot in the circle
    const s = aim.spot, x = s[0] - me.x, y = s[1] - me.eye, z = s[2] - me.z, l = Math.hypot(x, y, z) || 1;
    // but if the crosshair is already on a bot or its power button, the player's own aim wins
    if (hitBot(d, 60).t === Infinity) d = [x / l, y / l, z / l];
  }
  const L = gun(); let hit = false; stats.pulses++;
  L.fan.forEach((a, i) => {                                             // each ray of the fan, turned sideways a little
    const c = Math.cos(a * RAD), s = Math.sin(a * RAD), e = [d[0] * c + d[2] * s, d[1], d[2] * c - d[0] * s];
    const wall = rayWorld(me.x, me.eye, me.z, e[0], e[1], e[2], L.reach), h = hitBot(e, wall), t = Math.min(wall, h.t);
    emit('zap', { x: me.x + e[0] * t, y: me.eye + e[1] * t, z: me.z + e[2] * t, hit: !!h.b, id: gear.now, first: i === 0 });
    if (h.b) { hit = true; zapBot(h.b, h.button, L.hit); }
  });
  if (hit) stats.hits++;
  if (state === 'play') noise(me.x, me.z, diff().ears * L.loud);
}
function hitBot(d, max) {
  let out = { b: null, t: Infinity, button: false };
  const wall = Math.min(max, rayWorld(me.x, me.eye, me.z, d[0], d[1], d[2], max));
  for (const b of bots) {
    if (b.mood === 'asleep') continue;
    const tb = raySphere(me.x, me.eye, me.z, d, b.x, BUTTON_Y, b.z, BUTTON_R);
    let t = Infinity; for (const [y, r] of BOT_PARTS) t = Math.min(t, raySphere(me.x, me.eye, me.z, d, b.x, y, b.z, r));
    const m = Math.min(t, tb);
    if (m < wall && m < out.t) out = { b, t: m, button: tb <= t };
  }
  return out;
}
function zapBot(b, button, hit = 1) {
  if (b.mood === 'asleep') return;
  b.hp -= button ? 9 : hit; b.flash = 1;
  if (b.hp > 0.01) { emit('bonk', { b }); if (b.mood !== 'chase') { b.mood = 'chase'; b.t = 0; b.shot = diff().react; emit('alert', { b }); } b.seen = 1; b.lx = me.x; b.lz = me.z; return; }
  b.mood = 'asleep'; b.sleepT = 0; b.seen = 0; emit('sleep', { b, button });
  if (aim.target === b) { aim.target = null; aim.keep = 0; }
  if (!level.jobs && bots.every(q => q.mood === 'asleep')) finishRound(true);
}
function laser(dt) {
  if (inp.swap) { inp.swap = 0; pickLaser((gear.has.indexOf(gear.now) + 1) % gear.has.length); }
  me.wait = Math.max(0, me.wait - dt);
  me.heat = Math.max(0, me.heat - COOL * dt);
  if (me.hot && me.heat < 0.3) { me.hot = false; emit('ready', {}); }
  const auto = save.autoFire && aim.target && !me.hot;
  const want = inp.fire || inp.tap > 0 || auto;
  if (want && me.wait <= 0) {
    if (inp.tap > 0) inp.tap--;
    if (me.hot) { me.wait = 0.3; inp.tap = 0; emit('dry', {}); return; }
    me.wait = gun().gap; me.heat += gun().heat; shoot();
    if (me.heat >= 1) { me.heat = 1; me.hot = true; emit('hot', {}); }
  }
  inp.tap = Math.min(inp.tap, 1);                                       // remember at most one early tap
}

/* ---------- bots ----------
   patrol > curious (?) > chase (!) > search > patrol, and asleep once zapped */
function botSees(b) {
  const dx = me.x - b.x, dz = me.z - b.z, d = Math.hypot(dx, dz);
  if (d > (me.low ? diff().range * 0.6 : diff().range)) return 0;
  const off = Math.abs(wrapPi(Math.atan2(-dx, -dz) - b.yaw));
  if (off > (b.mood === 'chase' ? 80 : 52) * RAD && d > 1.3) return 0;
  if (!canSee(b.x, BOT_EYE, b.z, me.x, me.eye - 0.1, me.z)) return 0;
  return lerp(2.4, 0.7, clamp((d - 2) / 11, 0, 1)) * (me.low ? 0.55 : 1) * diff().notice;   // how fast it notices
}
function turnTo(b, yaw, rate, dt) { const e = wrapPi(yaw - b.yaw), m = rate * dt; b.yaw = wrapPi(b.yaw + clamp(e, -m, m)); return Math.abs(e); }
function walkTo(b, x, z, speed, dt) {
  b.pathT -= dt;
  if (b.pathT <= 0 || b.gx !== Math.floor(x) || b.gz !== Math.floor(z)) { b.path = findPath(b.x, b.z, x, z); b.pathT = 0.6; b.gx = Math.floor(x); b.gz = Math.floor(z); }
  while (b.path.length > 1 && Math.hypot(b.path[0][0] - b.x, b.path[0][1] - b.z) < 0.3) b.path.shift();
  const p = b.path[0]; if (!p) return true;
  const dx = p[0] - b.x, dz = p[1] - b.z, d = Math.hypot(dx, dz);
  if (b.path.length === 1 && d < 0.15) return true;
  if (turnTo(b, Math.atan2(-dx, -dz), 5, dt) < 0.7) { const m = Math.min(d, speed * dt); b.x += dx / (d || 1) * m; b.z += dz / (d || 1) * m; }
  return false;
}
function throwStatic(b) {
  const D = diff(), v = D.speed, sx = b.x - Math.sin(b.yaw) * 0.5, sz = b.z - Math.cos(b.yaw) * 0.5;
  const ahead = D.lead * Math.hypot(me.x - sx, me.z - sz) / v;           // harder bots throw where you are heading, so weave
  const dx = me.x + me.vx * ahead - sx, dy = me.eye - 0.25 - 0.95, dz = me.z + me.vz * ahead - sz, l = Math.hypot(dx, dy, dz) || 1;
  balls.push({ x: sx, y: 0.95, z: sz, vx: dx / l * v, vy: dy / l * v, vz: dz / l * v, t: 0 }); emit('throw', { b });
}
function updateBot(b, dt) {
  b.flash = Math.max(0, b.flash - dt * 4); b.t += dt; b.age += dt;
  if (b.mood === 'asleep') { b.sleepT += dt; return; }
  const see = botSees(b);
  if (see) { b.seen = Math.min(1, b.seen + see * dt); b.lx = me.x; b.lz = me.z; }
  else if (b.mood !== 'chase') b.seen = Math.max(0, b.seen - 0.25 * dt);
  if (b.mood !== 'chase' && b.seen >= 1) { b.mood = 'chase'; b.t = 0; b.shot = diff().react; b.lost = 0; emit('alert', { b }); }
  else if ((b.mood === 'patrol' || b.mood === 'search') && see && b.seen > 0.3) { b.mood = 'curious'; b.t = 0; emit('huh', { b }); }

  if (b.mood === 'patrol') {
    if (b.type === 'lookout') { if (walkTo(b, b.loop[0][0], b.loop[0][1], 1.6, dt)) turnTo(b, b.home + Math.sin(roundT * 0.55) * 1.5, 1.6, dt); }
    else if (walkTo(b, b.loop[b.leg][0], b.loop[b.leg][1], KINDS[b.type].walk, dt)) b.leg = (b.leg + 1) % b.loop.length;
  } else if (b.mood === 'curious') {                                     // turn and look for a moment, then go and check
    const face = Math.atan2(-(b.lx - b.x), -(b.lz - b.z));
    if (b.t < 0.9 || see) turnTo(b, face, 3, dt);
    else if (walkTo(b, b.lx, b.lz, 1.8, dt) || b.t > 7) { b.mood = 'search'; b.t = 0; b.home = b.yaw; }
  } else if (b.mood === 'search') {
    turnTo(b, b.home + Math.sin(b.t * 1.8) * 1.8, 3, dt);
    if (b.t > 4) { b.mood = 'patrol'; b.seen = 0; b.home = b.post; }
  } else {
    const d = Math.hypot(me.x - b.x, me.z - b.z);
    b.lost = see ? 0 : (b.lost || 0) + dt;
    if (see) turnTo(b, Math.atan2(-(me.x - b.x), -(me.z - b.z)), 4, dt);
    if (!see || d > 6) { if (walkTo(b, b.lx, b.lz, KINDS[b.type].chase, dt) && !see) b.lost += dt; }
    b.shot -= dt;
    // a Lookout that keeps you in sight calls for help
    if (b.type === 'lookout' && level.bell) { b.ringT = see ? b.ringT + dt : 0; if (b.ringT > diff().ring && !mission.bell && roundT > mission.rest) { b.ringT = 0; ringBell(); } }
    if (see && b.shot <= 0) { throwStatic(b); b.shot = diff().gap * KINDS[b.type].slow; }
    if (b.lost > 4) { b.mood = 'search'; b.t = 0; b.home = b.yaw; b.seen = 0.3; }
  }
  // stay out of walls, other bots and the agent
  for (const q of bots) if (q !== b) nudge(b, q.x, q.z, BOT_R * 2, 1);
  nudge(b, me.x, me.z, BOT_R + PLAYER_R + 0.1, 1);
  slide(b, BOT_R);
}
function nudge(b, x, z, r) { const dx = b.x - x, dz = b.z - z, d = Math.hypot(dx, dz); if (d < r && d > 1e-4) { b.x = x + dx / d * r; b.z = z + dz / d * r; } }
function updateBalls(dt) {
  for (let i = balls.length - 1; i >= 0; i--) {
    const p = balls[i]; p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    const c = cellAt(Math.floor(p.x), Math.floor(p.z)), wall = (c in TALL && p.y < TALL[c] && (c !== 'T' || p.y > TUNNEL_H)) || p.y < 0.05 || p.y > 3.2 || p.t > 6;
    const low = p.y < me.eye + 0.2, near = Math.hypot(p.x - me.x, p.z - me.z) < PLAYER_R + 0.12;
    if (near && low) { tagAgent(diff().hurt); stats.tagged++; emit('ouch', { x: p.x - p.vx, z: p.z - p.vz }); balls.splice(i, 1); if (me.energy <= 0) { finishRound(false); return; } }
    else if (wall) { emit('fizz', { x: p.x, y: p.y, z: p.z }); balls.splice(i, 1); }
  }
}

/* ---------- the mission: jobs, doors, the alarm bell ---------- */
const mission = { key: false, power: false, photo: false, robot: false, ask: '', vest: false, bell: 0, bells: 0, helpers: 0, sent: false, rest: 0, call: 0, prompt: '', hints: 0, told: 0 };
const resetMission = () => Object.assign(mission, { key: false, power: false, photo: false, robot: false, ask: '', vest: false, bell: 0, bells: 0, helpers: 0, sent: false, rest: 0, call: 0, prompt: '', hints: 0, told: 0 });
const jobs = () => (level.jobs || []).filter(j => (j.from || 0) <= diff().rank);
const jobDone = id => id === 'exit' || id === 'quiet' ? state === 'won' : mission[id];
const jobNow = () => jobs().find(j => !j.rule && !jobDone(j.id)) || null;
const near = (p, r) => Math.hypot(me.x - p[0], me.z - p[p.length - 1]) < r;
const BELL_TIME = 20, MAX_AWAKE = 8;

function tagAgent(n) {                                                  // the shield vest soaks up static first
  const s = Math.min(me.shield, n); me.shield -= s; me.energy = Math.max(0, me.energy - (n - s));
}
function ringBell() { mission.bell = BELL_TIME; mission.bells++; mission.sent = false; mission.call = 0; emit('bell', {}); }
// once it stops, nobody can ring again for a while, and Lookouts have to spot you afresh
function restBell() { mission.rest = roundT + 8; for (const b of bots) b.ringT = 0; }
function stopBell(how) { if (!mission.bell) return; mission.bell = 0; restBell(); emit('bellOff', { how }); }
function sendHelper() {
  if (mission.power || mission.sent || mission.helpers >= diff().helpers || bots.filter(b => b.mood !== 'asleep').length >= MAX_AWAKE || near(level.pad, 4)) return;
  const [x, z] = level.pad; mission.helpers++; mission.sent = true;     // one helper each time the bell rings
  const b = addBot({ type: 'sweeper', loop: [[x, z], level.helpTo || [6.5, 14.5]], face: LEFT }); b.age = 0; b.mood = 'curious'; b.seen = 0.35; b.lx = me.x; b.lz = me.z; emit('helper', { b });
}
// doors slide open for good when the agent walks up with what they need
function tryDoor(letter, ok, why) {
  if (openDoors.has(letter)) return;
  for (let cz = Math.floor(me.z - 0.9); cz <= Math.floor(me.z + 0.9); cz++) for (let cx = Math.floor(me.x - 0.9); cx <= Math.floor(me.x + 0.9); cx++) {
    if (level.map[cz] && level.map[cz][cx] === letter) {
      if (ok) { openDoors.add(letter); emit('door', { letter }); } else if (roundT > mission.told) { mission.told = roundT + 4; emit('locked', { why }); }
      return;
    }
  }
}
/* the toy robot: once freed it follows you, through tunnels too, and bots pay it no attention */
const pal = { x: 0, z: 0, yaw: 0, path: [], t: 0 };
function updatePal(dt) {
  if (!mission.robot) { [pal.x, pal.z] = level.robot || [0, 0]; pal.yaw = Math.PI; return; }
  const d = Math.hypot(me.x - pal.x, me.z - pal.z); pal.t -= dt; if (d < 1.3) return;
  if (pal.t <= 0) { pal.t = 0.3; pal.path = findPath(pal.x, pal.z, me.x, me.z, blocksAgent); }
  while (pal.path.length > 1 && Math.hypot(pal.path[0][0] - pal.x, pal.path[0][1] - pal.z) < 0.35) pal.path.shift();
  const p = pal.path[0]; if (!p) return;
  const dx = p[0] - pal.x, dz = p[1] - pal.z, l = Math.hypot(dx, dz) || 1, m = Math.min(l, (d > 4 ? 4.6 : 3.4) * dt);
  pal.x += dx / l * m; pal.z += dz / l * m; pal.yaw = wrapPi(pal.yaw + wrapPi(Math.atan2(-dx, -dz) - pal.yaw) * ease(9, dt)); slide(pal, 0.25, blocksAgent);
}
function updateMission(dt) {
  const L = level, has = id => jobs().some(j => j.id === id); updatePal(dt);
  L.gear.forEach((g, i) => { if (!(gear.got & 1 << i) && near(g.at, 1)) { gear.got |= 1 << i; if (!gear.has.includes(g.laser)) gear.has.push(g.laser); gear.now = g.laser; emit('got', { what: g.laser }); } });
  if (!mission.key && near(L.key, 1.25)) { mission.key = true; emit('got', { what: 'key' }); }
  if (!mission.vest && near(L.vest, 0.9)) { mission.vest = true; me.shield = 50; emit('got', { what: 'vest' }); }
  tryDoor('K', mission.key, L.words.locked); tryDoor('X', mission.power, L.words.locked2 || 'This door runs on the charging station. Shut it down first.');
  // things to use: one at a time, named on screen
  const [sx, sz] = L.station, dx = Math.max(sx - 1 - me.x, me.x - sx - 1, 0), dz = Math.max(sz - 1 - me.z, me.z - sz - 1, 0);
  mission.ask = mission.bell && near(L.bell, 1.7) ? 'bell' : !mission.power && Math.hypot(dx, dz) < 1.6 && openDoors.has('K') ? 'power' : !mission.photo && has('photo') && near(L.plan, 1.7) ? 'photo' : !mission.robot && has('robot') && near(L.robot, 1.7) && openDoors.has('K') ? 'robot' : L.bike && !ride.on && !me.low && near([ride.x, ride.z], 1.4) ? 'bike' : '';
  mission.prompt = { bell: 'Stop the bell', power: L.words.use, photo: L.words.act, robot: 'Free the robot', bike: 'Ride the bike', '': '' }[mission.ask];
  if (inp.use) {
    if (mission.ask === 'bell') stopBell('hand');
    else if (mission.ask === 'photo') { mission.photo = true; emit('photo', {}); }
    else if (mission.ask === 'robot') { mission.robot = true; emit('robot', {}); }
    else if (mission.ask === 'bike') { ride.on = true; emit('hopOn', {}); }
    else if (mission.ask === 'power') {
      mission.power = true; emit('power', {}); stopBell('power');
      for (const w of L.wave || []) if ((w.from || 0) <= diff().rank) { const b = addBot(w); b.age = 0; }
    }
    inp.use = 0;
  }
  if (mission.bell) {
    mission.bell = Math.max(0, mission.bell - dt); mission.call -= dt;
    if (mission.call <= 0) {                                            // every few seconds the bell tells the bots nearby where to look
      mission.call = 4;
      for (const b of bots) if ((b.mood === 'patrol' || b.mood === 'search') && Math.hypot(b.x - me.x, b.z - me.z) < 16) { b.mood = 'curious'; b.t = 0; b.lx = me.x; b.lz = me.z; b.seen = Math.max(b.seen, 0.35); }
      if (mission.bell < BELL_TIME - 3) sendHelper();
    }
    if (!mission.bell) { restBell(); emit('bellOff', { how: 'time' }); if (has('quiet')) { finishRound(false, 'bell'); return; } }
  }
  L.hints.forEach((h, i) => { if (!(mission.hints & 1 << i) && me.x > h.at[0] && me.z > h.at[1] && me.x < h.at[2] && me.z < h.at[3]) { mission.hints |= 1 << i; emit('hint', h); } });
  if (near([L.exit[0], L.exit[1]], L.exit[2])) {
    const told = why => { if (roundT > mission.told) { mission.told = roundT + 4; emit('locked', { why }); } };
    if (jobNow().id === 'exit') { if (mission.robot && Math.hypot(pal.x - me.x, pal.z - me.z) > 3.5) told('Wait for your robot friend!'); else finishRound(true); }
    else if (roundT > 5) told('Not yet. Next job: ' + jobNow().short.toLowerCase() + '.');
  }
}

/* one step of the game; dt is seconds */
function update(dt) {
  if (state !== 'play') return;
  roundT += dt;
  readInput(dt); pickTarget(dt); turnView(dt); moveAgent(dt); updateMouse(dt); laser(dt);
  for (const b of bots) { if (state !== 'play') return; updateBot(b, dt); }
  if (state === 'play' && level.jobs) updateMission(dt);
  if (state === 'play') updateBalls(dt);
}
