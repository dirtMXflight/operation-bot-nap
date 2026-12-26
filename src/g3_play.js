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
let fun = '';                         // the fun mode of this round, or '' for a normal one
const PLAYER_R = 0.35, BOT_R = 0.42;
const BOT_PARTS = [[0.35, 0.40], [0.75, 0.42], [1.12, 0.36]];            // body: height and size of each hit ball
const BUTTON_Y = 1.52, BUTTON_R = 0.15;                                  // the power button on top: one hit and it sleeps
const BOT_EYE = 1.15;
const emit = (kind, o) => fx.push(Object.assign({ kind }, o));           // sounds and sparks for parts 4 and 5 to show

function resetRound() {
  fun = funOpen(save.fun) ? save.fun : ''; openDoors.clear(); let px = 1, pz = 1; level.map.forEach((r, z) => { const x = r.indexOf('P'); if (x >= 0) { px = x; pz = z; } });
  Object.assign(me, { x: px + 0.5, z: pz + 0.5, vx: 0, vz: 0, yaw: level.face, pitch: 0, eye: 1.6, energy: 100, shield: 0, heat: 0, hot: false, wait: 0, step: 0, trip: null, calm: 0, run: RUN.full, running: false, puffed: false, still: 0, hop: 0, hopV: 0, loud: 0 });
  bots.length = balls.length = fx.length = 0; roundT = 0;
  Object.assign(stats, { pulses: 0, hits: 0, tagged: 0 });
  inp.sneak = inp.run = false; inp.used = { touch: false, mouse: false, keys: false };
  aim.target = null; aim.keep = 0; resetMission(); resetGear(); resetRide();
  level.bots.filter(b => (b.from || 0) <= diff().rank).forEach(addBot);
}
// each kind of bot: hits to fall asleep, walking speed, chasing speed, and how much slower it throws
const KINDS = { sweeper: { hp: 3, walk: 1.5, chase: 2.5, slow: 1 }, lookout: { hp: 4, walk: 1.6, chase: 2.5, slow: 1 }, roller: { hp: 2, walk: 2.7, chase: 3.9, slow: 1.35 }, hydrant: { hp: 2, walk: 1.5, chase: 3, slow: 1.1 }, husher: { hp: 3, walk: 1.4, chase: 3, slow: 1.1 } };
function addBot(s) {
  const i = bots.length, face = s.face !== undefined ? s.face : 0;
  bots.push({
    id: i, type: s.type, x: s.loop[0][0], z: s.loop[0][1], yaw: face, home: face, post: face, loop: s.loop, leg: 0, ringT: 0, age: 9, hp: KINDS[s.type].hp + diff().tough, mood: s.type === 'hydrant' ? 'hidden' : 'patrol', seen: 0, raid: s.raid || null, on: false,
    t: 0, path: [], pathT: 0, shot: 1.5, lx: 0, lz: 0, heard: -9, flash: 0, sleepT: 0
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
const coneNow = () => assistNow().cone * Math.min(1.25, save.assist / 100) * diff().circle * (gun().push ? 1.4 : 1) * RAD;                 // the hose is forgiving
const lookDir = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];

// tiny bots are half the size, and so is everything you can hit on them
const botSize = () => fun === 'tiny' ? 0.5 : 1;
// the part of a bot the agent can see right now: middle first, then head, then wheels
function visibleSpot(b) {
  const k = botSize(); for (const y of [0.8 * k, 1.2 * k, 0.35 * k]) if (canSee(me.x, me.eye, me.z, b.x, y, b.z)) return [b.x, y, b.z];
  return null;
}
function pickTarget(dt) {
  const cone = coneNow(), f = lookDir(me.yaw, me.pitch);
  aim.keep = Math.max(0, aim.keep - dt);
  let best = null, spot = null, score = Infinity;
  if (cone > 0) for (const b of bots) {
    if (b.mood === 'asleep' || b.mood === 'hidden') continue;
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
  if (cone > 0 && !best && level.story) { const m = aimByMirror(cone, f); if (m) { best = m.to; spot = m.spot; } }   // nothing straight ahead: look in the mirrors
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
  else if (!inp.aim && gun().push && inp.src === 'touch' && !T.look && !ly) me.pitch *= 1 - ease(3, dt);   // the hose levels off by itself between bots
  else if (!inp.aim && inp.src === 'touch' && save.stick === 'turn' && inp.mz && !T.look && !T.fire) me.pitch *= 1 - ease(1.5, dt);   // and gently while a thumb walks
}

/* ---------- the agent ---------- */
function moveAgent(dt) {
  if (me.trip) { rideLink(dt); return; }
  me.low = inp.sneak || inTunnel(me.x, me.z, 0.55);                      // you always duck for a tunnel
  if (me.low && ride.on) hopOff();
  updateRun(dt);
  const top = inp.aim ? 0 : ride.on ? RIDE_SPEED : me.low ? 1.9 : me.running ? RUN.speed : 4.2;
  const s = Math.sin(me.yaw), c = Math.cos(me.yaw), wx = (inp.mx * c - inp.mz * s) * top, wz = (-inp.mx * s - inp.mz * c) * top;
  const k = ease(cellAt(Math.floor(me.x), Math.floor(me.z)) === 'I' ? 2.4 : ride.on ? 3.5 : fun === 'moon' ? 5 : 12, dt); me.vx += (wx - me.vx) * k; me.vz += (wz - me.vz) * k;
  me.x += me.vx * dt; me.z += me.vz * dt; slide(me, PLAYER_R, blocksAgent);
  moonHop(dt); me.eye += ((me.low ? 0.92 : ride.on ? 1.7 : 1.6) + me.hop - me.eye) * ease(12, dt);
  const l = level.links && linkAt(Math.floor(me.x), Math.floor(me.z));
  if (l) { me.trip = { l, t: 0, x: me.x, z: me.z, there: false }; me.vx = me.vz = 0; inp.sneak = me.low = false; emit(l.kind, {}); return; }
  // footsteps: walking can be heard, running from farther away, and sneaking not at all
  const v = Math.hypot(me.vx, me.vz), floor = cellAt(Math.floor(me.x), Math.floor(me.z)); me.step += v * dt; me.loud = Math.max(0, me.loud - 7 * dt);
  if (me.step > (me.running ? 2.1 : 1.7)) {
    me.step = 0;
    if (floor === 'Z') { emit('creak', {}); noise(me.x, me.z, me.low ? 3.2 : me.running ? 8 : 6); }
    else if (floor === 'L') { if (me.running) { emit('step', {}); noise(me.x, me.z, 3); } }
    else if (!me.low) { emit(ride.on ? 'purr' : 'step', {}); noise(me.x, me.z, ride.on ? 8 : me.running ? RUN.loud : 3.5); }
  }
}
/* ---------- running: a burst of speed from a bar that empties, like the boost in Sky Spangled ----------
   full   seconds of running in a full bar      rest   seconds to fill it again
   again  how full it must be before you can run once it has run out */
const RUN = { full: 3, rest: 7, again: 0.9, speed: 6.5, loud: 5 };
function updateRun(dt) {
  const moving = Math.hypot(inp.mx, inp.mz) > 0.2, can = inp.run && moving && !inp.aim && !ride.on && !me.puffed && !inTunnel(me.x, me.z, 0.55), was = me.running;
  if (can && inp.sneak) inp.sneak = me.low = false;                      // running stands you up
  me.running = can;
  if (can) { me.run = Math.max(0, me.run - dt); if (!was) emit('dash', {}); if (!me.run) { me.puffed = true; me.running = false; runOff(); emit('puff', {}); } }
  else { me.run = Math.min(RUN.full, me.run + dt * RUN.full / RUN.rest); if (me.puffed && me.run >= RUN.again) me.puffed = false; }
  me.still = moving ? 0 : me.still + dt; if (T.run && T.runId === null && me.still > 0.8) runOff();   // a tapped Run ends when you stop
}
/* ---------- fun modes ----------
   Each one opens when you beat the target time in one more mission, on any difficulty. They change how a round
   looks and feels, so times from them are never saved. */
const FUNS = {
  paint: { name: 'Paint trails', need: 1, say: 'Your laser splats paint and everyone leaves a trail.' },
  tiny: { name: 'Tiny bots', need: 2, say: 'Half-size bots. Good luck hitting them.' },
  moon: { name: 'Moon bounce', need: 3, say: 'Low gravity. You bounce, and bots float off to sleep.' }
};
const beaten = () => Object.keys(LEVELS).filter(l => LEVELS[l].number && Object.keys(DIFFS).some(d => Object.values(save.best[l + (d === 'spy' ? '' : '.' + d)] || {}).some(t => t <= DIFFS[d].time))).length;
const funOpen = id => !!id && Object.prototype.hasOwnProperty.call(FUNS, id) && beaten() >= FUNS[id].need;
const MOON = { g: 1.62, v: 1.15 };                                       // the moon's real gravity, in meters per second per second
function moonHop(dt) {
  if (fun !== 'moon') return;
  if (me.hop <= 0 && !me.low && !ride.on && Math.hypot(me.vx, me.vz) > 1.5) { me.hopV = MOON.v; emit('boing', {}); }
  me.hopV -= MOON.g * dt; me.hop = Math.max(0, me.hop + me.hopV * dt); if (!me.hop) me.hopV = 0;
}
/* ---------- poles and ladders ----------
   A pole drops you through the floor and a ladder lifts you through the ceiling. Halfway you change places on the map. */
const TRIP = 0.45;                                                       // seconds for each half
function rideLink(dt) {
  const p = me.trip, l = p.l, down = l.kind === 'pole'; p.t += dt;
  if (!p.there) {
    const u = Math.min(1, p.t / TRIP); me.x = lerp(p.x, l.from[0], u * 0.6); me.z = lerp(p.z, l.from[1], u * 0.6); me.eye = lerp(me.eye, down ? 0.1 : 3.1, u * u);
    if (u >= 1) { p.there = true; p.t = 0; [me.x, me.z] = l.to; me.yaw = l.yaw; me.pitch = 0; aim.target = null; }
    return;
  }
  const u = Math.min(1, p.t / TRIP); me.eye = lerp(down ? 3.1 : 0.1, 1.6, down ? u * u : u);
  if (u < 1) return;
  me.trip = null; me.eye = 1.6; me.calm = 1.2; emit('land', {}); if (down) noise(me.x, me.z, 3.5);
  pups.forEach((q, i) => { if (q.up && !mission.engine) { q.wait = 0.45 * (i + 1); q.go = l.to; q.path = []; } });   // the pups come down after you, one by one
}
/* ---------- a dirt bike to ride, on levels that have one ----------
   Hop on with Use, hop off by sneaking (or ducking into a tunnel). Fast, but loud, and slow to turn and stop. */
const RIDE_SPEED = 7;
const ride = { x: 0, z: 0, yaw: 0, on: false };
function resetRide() { const b = level.bike; ride.on = false; if (b) [ride.x, ride.z, ride.yaw] = b; }
function hopOff() { Object.assign(ride, { x: me.x, z: me.z, yaw: me.yaw, on: false }); emit('hopOff', {}); }

/* A noise that carries r meters. Bots with eyes come to look; Hushers have better ears and act on sound alone. */
function noise(x, z, r) {
  me.loud = Math.max(me.loud, r);
  for (const b of bots) if (b.type === 'husher') hear(b, x, z, r * (1.2 + 0.15 * diff().rank)); else if ((b.mood === 'patrol' || b.mood === 'search') && Math.hypot(b.x - x, b.z - z) < r && floorOf(b.z) === floorOf(z)) { b.mood = 'curious'; b.t = 0; b.lx = x; b.lz = z; b.seen = Math.max(b.seen, 0.35); }
}

/* A Husher hears something: the first sound makes it curious, and a second one while it's checking starts the chase.
   lure: a wind-up mouse, which always fools it and never makes it cross. */
function hear(b, x, z, reach, lure) {
  if (b.mood === 'asleep' || Math.hypot(b.x - x, b.z - z) >= reach) return;
  const again = b.mood === 'curious' && roundT - b.first > 0.5;
  b.lx = x; b.lz = z; b.lost = 0;
  if (lure) { if (b.mood !== 'curious') b.t = 0.6; b.mood = 'curious'; b.t = Math.min(b.t, 2); b.first = roundT; return; }
  b.heard = roundT;
  if (again) { b.mood = 'chase'; b.t = 0; b.shot = diff().react; emit('alert', { b }); }
  else if (b.mood === 'patrol' || b.mood === 'search') { b.mood = 'curious'; b.t = 0.4; b.first = roundT; emit('huh', { b }); }
}
// chasing by ear: it goes where the last sound came from and throws at that spot, so move on quietly and it misses
function chaseSound(b, dt) {
  const d = Math.hypot(b.lx - b.x, b.lz - b.z), open = canSee(b.x, BOT_EYE, b.z, b.lx, 1.2, b.lz); b.lost += dt; b.shot -= dt;
  if (d > 4.5 || !open) walkTo(b, b.lx, b.lz, KINDS.husher.chase, dt);
  const off = d > 0.3 ? turnTo(b, Math.atan2(-(b.lx - b.x), -(b.lz - b.z)), open ? 3 : 0, dt) : 0;
  if (open && off < 0.5 && b.shot <= 0 && roundT - b.heard < 1.4) { throwStatic(b, true); b.shot = diff().gap * KINDS.husher.slow; }
  if (b.lost > 3) { b.mood = 'search'; b.t = 0; b.home = b.yaw; }
}

/* ---------- one laser gadget, four settings ----------
   gap   seconds between pulses        heat  how much each pulse warms it (1 is too hot)
   hit   strength of one ray           loud  how far it's heard, compared with Whisper
   fan   side angles of its rays, in degrees      reach  meters
   zoom  how far Aim zooms in, when it has its own scope */
const LASERS = {
  whisper: { name: 'Whisper', gap: 0.16, heat: 0.087, hit: 1, loud: 1, fan: [0], reach: 60 },
  popcorn: { name: 'Popcorn', gap: 0.066, heat: 0.046, hit: 0.65, loud: 2, fan: [0], reach: 60 },
  prism: { name: 'Prism', gap: 0.42, heat: 0.195, hit: 1, loud: 1.4, fan: [-9, -4.5, 0, 4.5, 9], reach: 9 },
  stargazer: { name: 'Stargazer', gap: 0.64, heat: 0.285, hit: 3, loud: 1, fan: [0], reach: 60, zoom: 0.36 },
  hose: { name: 'Fire hose', gap: 0.08, heat: 0, hit: 0.15, loud: 0.6, fan: [0], reach: 9, push: 0.13 }   // only while you guard the fire engine
};
const COOL = 0.34, MICE = 2;
const gear = { has: ['whisper'], now: 'whisper', mice: MICE, mouse: null, got: 0 };
const gun = () => LASERS[gear.now];
function resetGear() { gear.has = level.jobs ? ['whisper'] : Object.keys(LASERS).filter(k => k !== 'hose'); gear.now = 'whisper'; gear.mice = level.mice || MICE; gear.mouse = null; gear.got = 0; }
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
    for (const b of bots) if (b.type === 'husher') hear(b, m.x, m.z, 12, true);
    else if ((b.mood === 'patrol' || b.mood === 'search' || b.mood === 'curious') && Math.hypot(b.x - m.x, b.z - m.z) < 10 && floorOf(b.z) === floorOf(m.z)) { if (b.mood !== 'curious') b.t = 0; b.mood = 'curious'; b.t = Math.min(b.t, 2); b.lx = m.x; b.lz = m.z; }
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
    const own = trace(d, 60); if (!own.b && !own.lamp) d = [x / l, y / l, z / l];
  }
  const L = gun(); let hit = false; stats.pulses++;
  L.fan.forEach((a, i) => {                                             // each ray of the fan, turned sideways a little
    const c = Math.cos(a * RAD), s = Math.sin(a * RAD), e = [d[0] * c + d[2] * s, d[1], d[2] * c - d[0] * s];
    const h = trace(e, L.reach), end = h.legs[0], t = end.t, one = h.legs.length === 1;
    emit('zap', { x: end.to[0], y: end.to[1], z: end.to[2], hit: one && !!h.b, id: gear.now, first: i === 0, far: t >= L.reach || !one });
    h.legs.slice(1).forEach((q, k) => emit('bounce', { from: q.from, x: q.to[0], y: q.to[1], z: q.to[2], hit: k === h.legs.length - 2 && !!(h.b || h.lamp), id: gear.now, first: i === 0 && k === 0 }));
    if (h.lamp) lightLamp(h.lamp);
    if (h.b) { hit = true; zapBot(h.b, L.push ? false : h.button, L.hit); }
    if (L.push) {                                                       // water shoves bots back and washes static out of the air
      if (h.b) { h.b.x += e[0] * L.push; h.b.z += e[2] * L.push; slide(h.b, BOT_R); }
      for (let k = balls.length - 1; k >= 0; k--) { const p = balls[k]; if (raySphere(me.x, me.eye, me.z, e, p.x, p.y, p.z, 0.45) < t) { emit('fizz', { x: p.x, y: p.y, z: p.z }); balls.splice(k, 1); } }
    }
  });
  if (hit) stats.hits++;
  if (state === 'play') noise(me.x, me.z, diff().ears * L.loud);
}
/* ---------- mirrors ----------
   Where a pulse goes, leg by leg: it stops at a wall, a bot or a story lamp, and bounces off mirrors. */
const MIRROR_W = 0.6, MIRROR_H = 2.5, LAMP_Y = 1.5, LAMP_R = 0.32, BOUNCES = 4;
const mirrors = [], lampsNow = [];                                       // this round's mirrors, and the story lamps in play
const facing = m => [Math.cos(m.a * Math.PI / 4), Math.sin(m.a * Math.PI / 4)];   // the way the glass faces, on the map
function resetStory() {
  mirrors.length = lampsNow.length = 0; const s = level.story; if (!s) return;
  for (const m of s.mirrors) mirrors.push({ x: m.at[0], z: m.at[1], a: m.a, fixed: !!m.fixed, lamp: m.lamp });
  s.lamps.forEach((q, i) => { if ((q.from || 0) <= diff().rank) lampsNow.push({ i, x: q.at[0], z: q.at[1], stand: q.stand, lit: false, glint: null }); });
}
function hitMirror(o, d, max) {
  let out = null;
  for (const m of mirrors) {
    const n = facing(m), k = d[0] * n[0] + d[2] * n[1]; if (Math.abs(k) < 1e-6) continue;
    const t = ((m.x - o[0]) * n[0] + (m.z - o[2]) * n[1]) / k; if (t < 1e-3 || t >= (out ? out.t : max)) continue;
    const y = o[1] + d[1] * t, side = (o[0] + d[0] * t - m.x) * -n[1] + (o[2] + d[2] * t - m.z) * n[0];
    if (Math.abs(side) <= MIRROR_W && y > 0 && y < MIRROR_H) out = { t, d: [d[0] - 2 * k * n[0], d[1], d[2] - 2 * k * n[1]] };
  }
  return out;
}
function trace(d, reach) {
  const legs = []; let o = [me.x, me.eye, me.z], left = reach;
  for (let n = 0; ; n++) {
    let t = rayWorld(o[0], o[1], o[2], d[0], d[1], d[2], left), lamp = null; const m = mirrors.length && n < BOUNCES ? hitMirror(o, d, t) : null; if (m) t = m.t;
    const h = hitBot(d, t, o); if (h.b) t = h.t;
    for (const q of lampsNow) { const u = raySphere(o[0], o[1], o[2], d, q.x, LAMP_Y, q.z, LAMP_R); if (u < t) { t = u; lamp = q; } }
    const to = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t]; legs.push({ from: o, to, t });
    if (lamp || h.b || !m) return { legs, b: lamp ? null : h.b, button: h.button, lamp };
    o = to; d = m.d; left -= t;
  }
}
// what something looks like in a mirror: the same spot, flipped to the far side of the glass
const flip = (m, p) => { const n = facing(m), k = 2 * ((p[0] - m.x) * n[0] + (p[2] - m.z) * n[1]); return [p[0] - k * n[0], p[1], p[2] - k * n[1]]; };
const toward = p => { const x = p[0] - me.x, y = p[1] - me.eye, z = p[2] - me.z, l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
// where an unlit lamp shows up in the mirrors from here, if it does: through one mirror, or two in a row
function lampImage(q, ok = () => true) {
  for (const m of mirrors) {
    if (Math.hypot(m.x - me.x, m.z - me.z) > 8) continue;
    for (const k of [null, ...mirrors]) {
      if (k === m) continue;
      const p = flip(m, k ? flip(k, [q.x, LAMP_Y, q.z]) : [q.x, LAMP_Y, q.z]), d = toward(p);
      if (ok(d) && trace(d, 60).lamp === q) return p;
    }
  }
  return null;
}
// auto-aim works in mirrors, too: for story lamps, and for bots around a corner
function aimByMirror(cone, f) {
  const inside = d => Math.acos(clamp(d[0] * f[0] + d[1] * f[1] + d[2] * f[2], -1, 1)) < cone;
  for (const q of lampsNow) if (!q.lit) { const p = lampImage(q, inside); if (p) return { to: q, spot: p }; }
  for (const b of bots) if (b.mood !== 'asleep' && b.mood !== 'hidden') for (const m of mirrors) {
    if (Math.hypot(m.x - me.x, m.z - me.z) > 12) continue;
    const p = flip(m, [b.x, 0.8 * botSize(), b.z]), d = toward(p); if (inside(d) && trace(d, AIM_RANGE).b === b) return { to: b, spot: p };
  }
  return null;
}
function lightLamp(q) {
  if (q.lit) return;
  q.lit = true; q.glint = null; const left = lampsNow.filter(p => !p.lit).length; if (aim.target === q) { aim.target = null; aim.keep = 0; }
  emit('lit', { q, left }); for (const b of bots) if (b.type === 'husher') hear(b, q.stand[0], q.stand[1], 9, true);   // it chimes, and big ears turn
  if (left) return;
  mission.power = true; openDoors.add('X'); emit('power', {}); for (const w of level.wave || []) if ((w.from || 0) <= diff().rank) addBot(w).age = 0;
}
let glintT = 0;
function updateStory(dt) {                                               // a few times a second, note which lamps can be seen in a mirror
  glintT -= dt; if (glintT > 0) return; glintT = 0.12;
  for (const q of lampsNow) q.glint = q.lit ? null : lampImage(q);
}

function hitBot(d, max, o = [me.x, me.eye, me.z]) {
  let out = { b: null, t: Infinity, button: false }; const k = botSize();
  const wall = Math.min(max, rayWorld(o[0], o[1], o[2], d[0], d[1], d[2], max));
  for (const b of bots) {
    if (b.mood === 'asleep') continue;
    const tb = raySphere(o[0], o[1], o[2], d, b.x, BUTTON_Y * k, b.z, BUTTON_R * k);
    let t = Infinity; for (const [y, r] of BOT_PARTS) t = Math.min(t, raySphere(o[0], o[1], o[2], d, b.x, y * k, b.z, r * k));
    const m = Math.min(t, tb);
    if (m < wall && m < out.t) out = { b, t: m, button: tb <= t };
  }
  return out;
}
function zapBot(b, button, hit = 1) {
  if (b.mood === 'asleep') return;
  b.hp -= button ? 9 : hit; b.flash = 1;
  if (b.mood === 'hidden') emit('surprise', { b });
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
  if (b.type === 'husher') return 0;                                     // all ears, no eyes
  if (me.calm > 0 && b.mood !== 'chase') return 0;                       // a moment to look around after sliding down a pole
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
function throwStatic(b, bySound) {
  const D = diff(), at = bySound ? { x: b.lx, z: b.lz, vx: 0, vz: 0 } : me, v = D.speed * (fun === 'moon' ? 0.75 : 1), sx = b.x - Math.sin(b.yaw) * 0.5, sz = b.z - Math.cos(b.yaw) * 0.5;
  const from = 0.95 * botSize(), ahead = D.lead * Math.hypot(at.x - sx, at.z - sz) / v;           // harder bots throw where you are heading, so weave
  const dx = at.x + at.vx * ahead - sx, dy = me.eye - 0.25 - from, dz = at.z + at.vz * ahead - sz, l = Math.hypot(dx, dy, dz) || 1;
  balls.push({ x: sx, y: from, z: sz, vx: dx / l * v, vy: dy / l * v, vz: dz / l * v, t: 0 }); emit('throw', { b });
}
function updateBot(b, dt) {
  b.flash = Math.max(0, b.flash - dt * 4); b.t += dt; b.age += dt;
  if (b.mood === 'asleep') { b.sleepT += dt; return; }
  if (b.mood === 'hidden') {                                             // a pretend hydrant waits until you come close
    if (Math.hypot(me.x - b.x, me.z - b.z) < 2.7 && !me.calm && canSee(b.x, 0.8, b.z, me.x, me.eye, me.z)) { b.mood = 'chase'; b.t = 0; b.seen = 1; b.lost = 0; b.shot = diff().react + 0.4; b.lx = me.x; b.lz = me.z; emit('surprise', { b }); }
    return;
  }
  if (b.type === 'husher' && Math.hypot(me.x - b.x, me.z - b.z) < 1.05) hear(b, me.x, me.z, 2);   // bumping into one gives you away
  const see = botSees(b);
  if (b.raid) { raidEngine(b, see, dt); return; }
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
  } else if (b.type === 'husher') chaseSound(b, dt);
  else {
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
  makeRoom(b);
}
// stay out of walls, other bots and the agent
function makeRoom(b) {
  for (const q of bots) if (q !== b) nudge(b, q.x, q.z, BOT_R * 2, 1);
  nudge(b, me.x, me.z, BOT_R + PLAYER_R + 0.1, 1);
  slide(b, BOT_R);
}
// a bot sent to stop the fire engine: it heads for the engine, not for you, but throws static on the way
function raidEngine(b, see, dt) {
  b.on = engineGap(b.x, b.z) < 1;
  if (!b.on) walkTo(b, b.raid[0], b.raid[1], KINDS[b.type].walk * 1.1, dt); else turnTo(b, Math.atan2(-(level.engine.at[0] - b.x), 0), 4, dt);
  b.shot -= dt; if (see && b.shot <= 0) { throwStatic(b); b.shot = diff().gap * 1.5 * KINDS[b.type].slow; }
  makeRoom(b);
}
// how far a spot is from the side of the engine
function engineGap(x, z) { const E = level.engine; return Math.hypot(Math.max(Math.abs(x - E.at[0]) - E.half[0], 0), Math.max(Math.abs(z - E.at[1]) - E.half[1], 0)); }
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
const FRESH = { key: false, power: false, photo: false, robot: false, ask: '', vest: false, bell: 0, bells: 0, helpers: 0, sent: false, rest: 0, call: 0, prompt: '', hints: 0, told: 0, engine: false, warm: 0, hold: false, came: 0, stalled: false, stalls: 0 };
const mission = Object.assign({}, FRESH), resetMission = () => { Object.assign(mission, FRESH); resetPups(); resetStory(); };
const jobs = () => (level.jobs || []).filter(j => (j.from || 0) <= diff().rank);
const jobDone = id => id === 'exit' || id === 'quiet' ? state === 'won' : id === 'story' ? state === 'won' : id === 'pups' ? pups.every(p => p.up) : id === 'lamps' ? lampsNow.every(q => q.lit) : mission[id];
const jobNow = () => jobs().find(j => !j.rule && !jobDone(j.id)) || null;
// where a job is right now, and its line on screen: these change while you wake the pups and guard the engine
function spotOf(j) {
  if (j.id === 'pups') { const go = p => { const q = findPath(me.x, me.z, p.x, p.z, guideSolid); return q.length || 999; }, left = pups.filter(p => !p.up).map(p => ({ p, d: go(p) })).sort((a, b) => a.d - b.d).map(q => q.p); return left.length ? [left[0].x, left[0].z] : j.spot; }
  if (j.id === 'lamps') { const far = q => findPath(me.x, me.z, ...q.stand, guideSolid).length || 999, left = lampsNow.filter(q => !q.lit).map(q => [far(q), q.stand]).sort((a, b) => a[0] - b[0]); return left.length ? left[0][1] : j.spot; }
  if (j.id === 'hold') { const b = bots.find(q => q.on && q.mood !== 'asleep'); if (b) return [b.x, b.z]; }
  return j.spot;
}
function shortOf(j) {
  if (j.id === 'pups') return j.short + ' (' + pups.filter(p => p.up).length + ' of ' + pups.length + ')';
  if (j.id === 'lamps') return j.short + ' (' + lampsNow.filter(q => q.lit).length + ' of ' + lampsNow.length + ')';
  if (j.id === 'hold') return mission.stalled ? 'Bot on the engine!' : 'Engine warming up: ' + Math.floor(mission.warm * 100) + '%';
  return j.short;
}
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
  follow(pal, me, dt);
}
function follow(o, lead, dt) {
  const d = Math.hypot(lead.x - o.x, lead.z - o.z); o.t -= dt; if (d < 1.3) return;
  if (o.t <= 0) { o.t = 0.3; o.path = findPath(o.x, o.z, lead.x, lead.z, blocksAgent); }
  while (o.path.length > 1 && Math.hypot(o.path[0][0] - o.x, o.path[0][1] - o.z) < 0.35) o.path.shift();
  const p = o.path[0]; if (!p) return;
  const dx = p[0] - o.x, dz = p[1] - o.z, l = Math.hypot(dx, dz) || 1, m = Math.min(l, (d > 4 ? 4.6 : 3.4) * dt);
  o.x += dx / l * m; o.z += dz / l * m; o.yaw = wrapPi(o.yaw + wrapPi(Math.atan2(-dx, -dz) - o.yaw) * ease(9, dt)); slide(o, 0.25, blocksAgent);
}
/* the robot fire pups: woken in any order, then they trot along in a line behind you until they hop on the engine */
const pups = [];
function resetPups() {
  pups.length = 0;
  for (const q of level.pups || []) if ((q.from || 0) <= diff().rank) pups.push({ name: q.name, col: q.col, x: q.at[0], z: q.at[1], yaw: q.at[0] < 16 ? RIGHT : LEFT, path: [], t: 0, up: 0, wait: 0, go: null, y: 0 });
}
function updatePups(dt) {
  let lead = me;
  pups.filter(p => p.up).sort((a, b) => a.up - b.up).forEach((p, i) => {
    if (mission.engine) { const s = [level.engine.at[0], level.engine.at[1] - 2.4 + i * 1.15], k = ease(6, dt); p.x += (s[0] - p.x) * k; p.z += (s[1] - p.z) * k; p.y += (2.02 - p.y) * k; p.yaw = i % 2 ? RIGHT : LEFT; return; }
    if (p.wait > 0) { p.wait -= dt; if (p.wait <= 0) { [p.x, p.z] = p.go; p.y = 2.4; } return; }
    p.y = Math.max(0, p.y - 7 * dt);
    if (!me.trip) follow(p, lead, dt); lead = p;
  });
}
/* guarding the fire engine: it warms up by itself, but not while a bot has its hands on it */
const ofRank = list => list[diff().rank];
function guardEngine(dt) {
  const E = level.engine, all = ofRank(E.bots), secs = ofRank(E.warm), was = mission.stalled;
  mission.stalled = bots.some(b => b.on && b.mood !== 'asleep'); if (mission.stalled && !was) { mission.stalls++; emit('bark', {}); }
  if (!mission.stalled) mission.warm = Math.min(1, mission.warm + dt / secs);
  // the next bot comes once the engine is warm enough, or sooner when none are left
  const about = bots.filter(b => b.raid && b.mood !== 'asleep').length;
  if (mission.came < all && about < MAX_AWAKE - 3 && mission.warm * secs > 1 + mission.came * (secs - 6) / all) {
    const spots = E.pads.filter(p => !near(p, 4)), at = spots[(mission.came * 3 + 1) % spots.length] || E.pads[0], n = mission.came++;
    const b = addBot({ type: n % 3 === 2 ? 'roller' : 'sweeper', loop: [at], raid: E.grab[n % E.grab.length] }); b.age = 0; b.mood = 'chase'; b.shot = 1.5; emit('raider', { b, first: n === 0 });
  }
  if (mission.warm >= 1) { mission.hold = mission.power = true; openDoors.add('X'); emit('ready2', {}); }
}
function updateMission(dt) {
  const L = level, has = id => jobs().some(j => j.id === id); updatePal(dt); updatePups(dt);
  L.gear.forEach((g, i) => { if (!(gear.got & 1 << i) && near(g.at, 1)) { gear.got |= 1 << i; if (!gear.has.includes(g.laser)) gear.has.push(g.laser); gear.now = g.laser; emit('got', { what: g.laser }); } });
  if (L.key && !mission.key && near(L.key, 1.25)) { mission.key = true; emit('got', { what: 'key' }); }
  if (!mission.vest && near(L.vest, 0.9)) { mission.vest = true; me.shield = 50; emit('got', { what: 'vest' }); }
  tryDoor('K', mission.key, L.words.locked); tryDoor('X', mission.power, L.words.locked2 || 'This door runs on the charging station. Shut it down first.');
  // things to use: one at a time, named on screen
  mission.ask = askNow(has);
  mission.prompt = { bell: 'Stop the bell', power: L.words.use, photo: L.words.act, robot: 'Free the robot', bike: 'Ride the bike', pup: 'Wake the pup', engine: L.words.use, hose: 'Grab the hose', board: 'Climb aboard', mirror: 'Turn the mirror', story: L.words.use, '': '' }[mission.ask];
  if (inp.use) { inp.use = 0; if (useIt()) return; }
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
  if (L.engine) {
    if (mission.engine && !mission.hold) guardEngine(dt);
    // the hose only reaches around the engine
    if (gear.now === 'hose' && engineGap(me.x, me.z) > HOSE_REACH) { gear.has = gear.has.filter(k => k !== 'hose'); gear.now = gear.has[gear.has.length - 1]; emit('dropped', {}); }
    return;
  }
  if (L.story) { updateStory(dt); return; }
  if (near([L.exit[0], L.exit[1]], L.exit[2])) {
    if (jobNow().id === 'exit') { if (mission.robot && Math.hypot(pal.x - me.x, pal.z - me.z) > 3.5) tell('Wait for your robot friend!'); else finishRound(true); }
    else if (roundT > 5) tell('Not yet. Next job: ' + jobNow().short.toLowerCase() + '.');
  }
}
const HOSE_REACH = 8.5;
const tell = why => { if (roundT > mission.told) { mission.told = roundT + 4; emit('locked', { why }); } };
// the one thing within reach that Use would do right now
function askNow(has) {
  const L = level;
  if (L.story) {
    if (!mission.photo && has('photo') && near(L.plan, 1.7)) return 'photo';
    if (near(L.story.desk, 2) && openDoors.has('X')) { if (jobNow().id === 'story') return 'story'; tell('Not yet. Next job: ' + jobNow().short.toLowerCase() + '.'); return ''; }
    return mirrorNear() ? 'mirror' : '';
  }
  if (L.engine) {
    if (pups.some(p => !p.up && near([p.x, p.z], 1.5))) return 'pup';
    if (!mission.photo && has('photo') && near(L.plan, 1.8)) return 'photo';
    if (engineGap(me.x, me.z) > 1.6) return '';
    if (mission.hold) return 'board';
    if (mission.engine) return gear.has.includes('hose') ? '' : 'hose';
    if (jobNow().id === 'engine') return 'engine';
    if (roundT > 5) tell(L.words.crew + ' Next job: ' + jobNow().short.toLowerCase() + '.');
    return '';
  }
  const [sx, sz] = L.station, dx = Math.max(sx - 1 - me.x, me.x - sx - 1, 0), dz = Math.max(sz - 1 - me.z, me.z - sz - 1, 0);
  return mission.bell && near(L.bell, 1.7) ? 'bell' : !mission.power && Math.hypot(dx, dz) < 1.6 && openDoors.has('K') ? 'power' : !mission.photo && has('photo') && near(L.plan, 1.7) ? 'photo' : !mission.robot && has('robot') && near(L.robot, 1.7) && openDoors.has('K') ? 'robot' : L.bike && !ride.on && !me.low && near([ride.x, ride.z], 1.4) ? 'bike' : '';
}
// the mirror you can reach. One that has done its job stays put, so nobody turns it away by mistake.
const mirrorNear = () => mirrors.find(m => !m.fixed && Math.hypot(m.x - me.x, m.z - me.z) < 2.7 && !(m.lamp !== undefined && !lampsNow.some(q => q.i === m.lamp && !q.lit)));
function grabHose() { if (!gear.has.includes('hose')) gear.has.push('hose'); gear.now = 'hose'; }
// do it; true when that finished the round
function useIt() {
  const ask = mission.ask;
  if (ask === 'bell') stopBell('hand');
  else if (ask === 'photo') { mission.photo = true; emit('photo', {}); }
  else if (ask === 'robot') { mission.robot = true; emit('robot', {}); }
  else if (ask === 'bike') { ride.on = true; emit('hopOn', {}); }
  else if (ask === 'pup') { const p = pups.find(q => !q.up && near([q.x, q.z], 1.5)); p.up = 1 + pups.filter(q => q.up).length; emit('pup', { p, left: pups.filter(q => !q.up).length }); }
  else if (ask === 'engine') { mission.engine = true; me.energy = 100; grabHose(); emit('engine', {}); }   // the pups top up your energy, too
  else if (ask === 'hose') { grabHose(); emit('swap', { id: 'hose' }); }
  else if (ask === 'mirror') { const m = mirrorNear(); m.a = (m.a + 1) % 4; glintT = 0; updateStory(0); emit('turn', { m, shows: lampsNow.some(q => q.glint) }); }
  else if (ask === 'story') {                                            // once upon a time, and everyone nods off, nearest first
    balls.length = 0; bots.filter(b => b.mood !== 'asleep').sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z)).forEach((b, i) => { b.mood = 'asleep'; b.sleepT = -0.25 * i; }); emit('story', {}); finishRound(true); return true;
  }
  else if (ask === 'board') { finishRound(true); return true; }
  else if (ask === 'power') {
    mission.power = true; emit('power', {}); stopBell('power');
    for (const w of level.wave || []) if ((w.from || 0) <= diff().rank) { const b = addBot(w); b.age = 0; }
  }
  return false;
}

/* one step of the game; dt is seconds */
function update(dt) {
  if (state !== 'play') return;
  roundT += dt; me.calm = Math.max(0, me.calm - dt);
  readInput(dt); pickTarget(dt); turnView(dt); moveAgent(dt); updateMouse(dt); if (!me.trip) laser(dt);
  for (const b of bots) { if (state !== 'play') return; updateBot(b, dt); }
  if (state === 'play' && level.jobs) updateMission(dt);
  if (state === 'play') updateBalls(dt);
}
