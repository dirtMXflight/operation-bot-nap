/* ======================================================================
   Part 4: everything you see in 3D. The room is one mesh with its lamp
   light painted into the corners once at the start, so even a slow
   Chromebook only has to draw it.
   ====================================================================== */
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.autoClear = false; renderer.setClearColor(0x0b1230);
const world = new THREE.Scene(), hands = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(59, 1, 0.05, 60); cam.rotation.order = 'YXZ';
const handCam = new THREE.PerspectiveCamera(50, 1, 0.01, 5);

/* ---------- mesh builder: colored boxes, drums and balls in one mesh ---------- */
const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
class Shape {
  constructor() { this.p = []; this.c = []; }
  // add a three.js shape; tint gets (position, normal) and returns a color
  add(geo, m, tint) {
    const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      this.p.push(v.x, v.y, v.z); this.c.push(...tint(v, n));
    }
    return this;
  }
  quad(a, b, c, d, ca, cb, cc, cd) { for (const [q, k] of [[a, ca], [b, cb], [c, cc], [a, ca], [c, cc], [d, cd]]) { this.p.push(...q); this.c.push(...k); } }
  mesh() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true }));
  }
}
const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
// simple fixed shading for things that move: brighter on top and on one side
const toy = h => { const c = hex(h); return (v, n) => { const k = 0.62 + 0.3 * Math.max(0, n.y) + 0.16 * n.x + 0.1 * n.z; return c.map(q => Math.min(1, q * k)); }; };
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), drum = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n), ball = (r, n = 12) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7));

/* ---------- the room, with lamp light baked in ---------- */
const LAMPS = [[3.4, 3.0, 14.5], [6, 3.0, 3.5], [15, 3.0, 3], [8.5, 3.0, 9], [17.5, 3.0, 9], [5, 3.0, 13], [15, 3.0, 13.2]];
const lightMemo = new Map();
function lightAt(x, y, z, n) {
  const key = x.toFixed(2) + y.toFixed(2) + z.toFixed(2) + n; let c = lightMemo.get(key); if (c) return c;
  c = [0.24, 0.29, 0.48];                                                // moonlit blue everywhere
  const px = x + n[0] * 0.06, py = y + n[1] * 0.06, pz = z + n[2] * 0.06;
  for (const l of LAMPS) {
    const dx = l[0] - px, dy = l[1] - py, dz = l[2] - pz, d = Math.hypot(dx, dy, dz);
    if (d > 9) continue;
    const f = Math.max(0, (dx * n[0] + dy * n[1] + dz * n[2]) / d) * 0.8 + 0.2, k = f * 3.4 / (2.2 + d * d * 0.5) * (canSee(px, py, pz, l[0], l[1], l[2]) ? 1 : 0.16);
    c[0] += k * 1.0; c[1] += k * 0.72; c[2] += k * 0.38;
  }
  const low = y < 0.4 && !n[1] ? 0.72 + y * 0.7 : 1; c = c.map(q => q * low);   // soft dark line where walls meet the floor
  lightMemo.set(key, c); return c;
}
function buildRoom() {
  const s = new Shape();
  const face = (a, b, c, d, n, col) => { const k = hex(col), t = q => { const l = lightAt(q[0], q[1], q[2], n); return [Math.min(1, k[0] * l[0]), Math.min(1, k[1] * l[1]), Math.min(1, k[2] * l[2])]; }; s.quad(a, b, c, d, t(a), t(b), t(c), t(d)); };
  // floor in half-meter tiles, so lamp pools look round; ceiling in big ones
  for (let z = 1; z < MAP_H - 1; z += 0.5) for (let x = 1; x < MAP_W - 1; x += 0.5) {
    if (solidAt(Math.floor(x), Math.floor(z))) continue;
    face([x, 0, z], [x, 0, z + 0.5], [x + 0.5, 0, z + 0.5], [x + 0.5, 0, z], [0, 1, 0], (Math.floor(x) + Math.floor(z)) % 2 ? 0x8f9bc4 : 0x7683b0);
  }
  for (let z = 1; z < MAP_H - 1; z++) for (let x = 1; x < MAP_W - 1; x++) face([x, 3.2, z], [x + 1, 3.2, z], [x + 1, 3.2, z + 1], [x, 3.2, z + 1], [0, -1, 0], 0x4a5688);
  // sides of every block that touch open floor
  const TOYS = [0xe8574f, 0xf2b63c, 0x4fb38a, 0x5b8df0, 0xd77bd0];
  for (let z = 0; z < MAP_H; z++) for (let x = 0; x < MAP_W; x++) {
    const c = MAP[z][x], h = TALL[c]; if (!h) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (x + dx < 0 || z + dz < 0 || x + dx >= MAP_W || z + dz >= MAP_H) continue;
      const o = TALL[cellAt(x + dx, z + dz)] || 0; if (o >= h) continue;
      const n = [dx, 0, dz], fx = dx ? x + (dx > 0 ? 1 : 0) : 0, fz = dz ? z + (dz > 0 ? 1 : 0) : 0;
      // the two ends of this side, in the order that faces outward
      const e = dx > 0 ? [[fx, z + 1], [fx, z]] : dx < 0 ? [[fx, z], [fx, z + 1]] : dz > 0 ? [[x, fz], [x + 1, fz]] : [[x + 1, fz], [x, fz]];
      const strip = (y0, y1, col, u0 = 0, u1 = 1, out = 0) => {
        const P = (u, y) => [lerp(e[0][0], e[1][0], u) + dx * out, y, lerp(e[0][1], e[1][1], u) + dz * out];
        face(P(u0, y0), P(u1, y0), P(u1, y1), P(u0, y1), n, col);
      };
      if (c === '#') { strip(0, 0.4, 0x3d4a86); strip(0.4, 1.1, 0x5a69ad); strip(1.1, 1.2, 0xf0a94e); strip(1.2, 2.2, 0x9aa8dc); strip(2.2, 3.2, 0x8896cd); }
      else if (c === 'C') { strip(0, 1, 0xa9713d); strip(0.06, 0.16, 0xe0a565, 0, 1, 0.012); strip(0.84, 0.94, 0xe0a565, 0, 1, 0.012); strip(0.16, 0.84, 0xe0a565, 0.04, 0.14, 0.012); strip(0.16, 0.84, 0xe0a565, 0.86, 0.96, 0.012); }
      else {
        strip(0, h, 0x39427a);
        for (let k = 0; k < 3; k++) {                                    // toy boxes on three shelves
          const y = 0.12 + k * 0.7; strip(y - 0.09, y, 0xd8c7a0, 0, 1, 0.02);
          for (let j = 0; j < 3; j++) { const r = (x * 7 + z * 13 + k * 5 + j * 3 + (dx + 2) * 2 + dz) % 11; strip(y, y + 0.28 + (r % 4) * 0.07, TOYS[r % 5], 0.06 + j * 0.31, 0.06 + j * 0.31 + 0.26, 0.015); }
        }
      }
    }
    if (c !== '#') face([x, h, z], [x, h, z + 1], [x + 1, h, z + 1], [x + 1, h, z], [0, 1, 0], c === 'C' ? 0xc98d50 : 0x59639c);
  }
  // hanging lamps: dark shade, bright bulb
  for (const l of LAMPS) { s.add(drum(0.12, 0.36, 0.2), at(l[0], 3.02, l[2]), () => hex(0x23305f)); s.add(drum(0.3, 0.3, 0.02), at(l[0], 2.91, l[2]), () => hex(0xffe2a6)); }
  // two tall windows on the far wall with a night sky, and one on the left
  const sky = (v, top) => v > top - 0.5 ? hex(0x3f62c4) : hex(0x6f93ea);
  for (const [x, z, side] of [[11, 1.02, 0], [5.5, 1.02, 0], [1.02, 12.5, 1]]) for (const [a, b] of [[-0.62, -0.03], [0.03, 0.62]]) for (const [y0, y1] of [[1.35, 1.95], [2.0, 2.7]]) {
    const P = (u, y) => side ? [x, y, z - u] : [x + u, y, z], c0 = sky(y0, 2.7), c1 = sky(y1, 2.7);
    s.quad(P(a, y0), P(b, y0), P(b, y1), P(a, y1), c0, c0, c1, c1);
  }
  return s.mesh();
}
world.add(buildRoom()); lightMemo.clear();

/* ---------- small pictures drawn in code: faces, signs, glow ---------- */
function picture(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; }
const faceTex = {}; for (const [mood, col, eyes] of [['patrol', '#7ff0ff', 'dot'], ['curious', '#ffd45e', 'wide'], ['chase', '#ff7a5c', 'cross'], ['asleep', '#5a74c8', 'shut']]) faceTex[mood] = picture(128, 80, g => {
  g.fillStyle = '#0d1536'; g.fillRect(0, 0, 128, 80); g.strokeStyle = g.fillStyle = col; g.lineWidth = 7; g.lineCap = 'round';
  for (const [x, s] of [[40, 1], [88, -1]]) {
    g.beginPath();
    if (eyes === 'dot') { g.arc(x, 34, 9, 0, 7); g.fill(); } else if (eyes === 'wide') { g.arc(x, 34, 12, 0, 7); g.stroke(); }
    else if (eyes === 'cross') { g.moveTo(x - 13 * s, 22); g.lineTo(x + 11 * s, 34); g.stroke(); g.beginPath(); g.arc(x, 42, 7, 0, 7); g.fill(); } else { g.arc(x, 28, 12, 0.3, Math.PI - 0.3); g.stroke(); }
  }
  g.beginPath(); if (eyes === 'asleep' || eyes === 'shut') g.arc(64, 60, 5, 0, 7); else { g.moveTo(52, 62); g.lineTo(76, 62); } g.stroke();
});
const sign = (txt, col) => picture(128, 128, g => { g.font = '110px Anton, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 14; g.lineJoin = 'round'; g.strokeStyle = '#0b1230'; g.strokeText(txt, 64, 68); g.fillStyle = col; g.fillText(txt, 64, 68); });
let signTex = null;                                                     // made once the font has loaded
const glowTex = picture(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const shadeTex = picture(64, 64, g => { const r = g.createRadialGradient(32, 32, 6, 32, 32, 32); r.addColorStop(0, 'rgba(5,8,28,.6)'); r.addColorStop(1, 'rgba(5,8,28,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const glowMat = col => new THREE.SpriteMaterial({ map: glowTex, color: col, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });

/* ---------- bots: wheels, a screen and an antenna, so never mistaken for people ---------- */
const BOT_LOOK = { sweeper: [0x49b8a6, 0xf2b63c], lookout: [0xe07a4f, 0x7ad0f0] };
const SCREEN = new THREE.PlaneGeometry(0.46, 0.29), BUTTON = ball(0.1), SHADE = new THREE.PlaneGeometry(1.3, 1.3);
function makeBot(type) {
  const [main, trim] = BOT_LOOK[type], s = new Shape(), g = new THREE.Group(), body = new THREE.Group();
  for (const x of [-0.33, 0.33]) s.add(drum(0.19, 0.19, 0.12), at(x, 0.19, 0.03, 0, 0, Math.PI / 2), toy(0x2a3158)).add(drum(0.08, 0.08, 0.14, 8), at(x, 0.19, 0.03, 0, 0, Math.PI / 2), toy(trim));
  s.add(ball(0.09), at(0, 0.09, 0.3), toy(0x2a3158));
  s.add(drum(0.36, 0.31, 0.5, 18), at(0, 0.47, 0), toy(main)).add(drum(0.38, 0.38, 0.07, 18), at(0, 0.74, 0), toy(trim));
  s.add(box(0.62, 0.46, 0.46), at(0, 1.02, 0), toy(main)).add(box(0.54, 0.37, 0.04), at(0, 1.02, -0.235), toy(0x1a2350));
  s.add(drum(0.05, 0.08, 0.1, 8), at(-0.35, 1.02, 0, 0, 0, Math.PI / 2), toy(trim)).add(drum(0.05, 0.08, 0.1, 8), at(0.35, 1.02, 0, 0, 0, -Math.PI / 2), toy(trim));
  s.add(drum(0.025, 0.04, 0.2, 8), at(0, 1.34, 0), toy(0xc9d3f2)).add(drum(0.11, 0.13, 0.05, 12), at(0, 1.43, 0), toy(0x2a3158));
  if (type === 'sweeper') { s.add(drum(0.09, 0.09, 0.72, 10), at(0, 0.1, -0.4, 0, 0, Math.PI / 2), toy(trim)); for (const x of [-0.3, 0.3]) s.add(box(0.05, 0.06, 0.24), at(x, 0.18, -0.3), toy(0x2a3158)); }
  else s.add(drum(0.1, 0.1, 0.16, 12), at(0, 0.95 - 0.42, -0.36, Math.PI / 2), toy(0xe9f2ff)).add(drum(0.3, 0.34, 0.06, 18), at(0, 1.27, 0), toy(trim));
  const mesh = s.mesh(), screen = new THREE.Mesh(SCREEN, new THREE.MeshBasicMaterial({ map: faceTex.patrol })), button = new THREE.Mesh(BUTTON, new THREE.MeshBasicMaterial({ color: 0x66ffe0 }));
  screen.position.set(0, 1.02, -0.262); screen.rotation.y = Math.PI; button.position.set(0, BUTTON_Y, 0);
  const shade = new THREE.Mesh(SHADE, new THREE.MeshBasicMaterial({ map: shadeTex, transparent: true, depthWrite: false })); shade.rotation.x = -Math.PI / 2; shade.position.y = 0.012;
  const icon = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); icon.scale.set(0.42, 0.42, 1); icon.visible = false;
  body.add(mesh, screen, button); g.add(body, shade, icon); world.add(g);
  return { g, body, mesh, screen, button, icon, mood: '' };
}
const botView = BOT_SPAWNS.map(s => makeBot(s.type));

/* ---------- laser pulses, sparks and static balls, all reused ---------- */
const beamGeo = box(1, 1, 1); beamGeo.translate(0, 0, -0.5);
const pool = (n, make) => Array.from({ length: n }, () => { const o = make(); o.visible = false; world.add(o); return o; });
const addMat = c => new THREE.MeshBasicMaterial({ color: c, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
const beams = pool(4, () => new THREE.Mesh(beamGeo, addMat(0x59ffd0))), sparks = pool(6, () => new THREE.Sprite(glowMat(0x7dffe0)));
const ballView = pool(8, () => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), new THREE.MeshBasicMaterial({ color: 0xfff3b0 })), h = new THREE.Sprite(glowMat(0xb48cff)); h.scale.set(0.62, 0.62, 1); m.add(h); return m; });
let nextBeam = 0, nextSpark = 0;
const spark = (x, y, z, size, col) => { const s = sparks[nextSpark++ % sparks.length]; s.position.set(x, y, z); s.material.color.setHex(col); s.userData.t = 0; s.userData.size = size; s.visible = true; };

/* ---------- the gadget in your hand: a chunky toy flashlight ---------- */
const gadget = new THREE.Group();
{
  const s = new Shape(), side = Math.PI / 2;
  s.add(drum(0.075, 0.075, 0.24, 18), at(0, 0, 0, side), toy(0xffc53d)).add(drum(0.078, 0.078, 0.03, 18), at(0, 0, 0.05, side), toy(0xe8574f));
  s.add(drum(0.12, 0.078, 0.1, 18), at(0, 0, -0.165, -side), toy(0x3fb7a4)).add(drum(0.125, 0.125, 0.035, 18), at(0, 0, -0.225, side), toy(0xf4f6ff));
  s.add(drum(0.028, 0.028, 0.03, 10), at(0, 0.085, -0.03), toy(0xe8574f)).add(ball(0.078), at(0, 0, 0.125), toy(0x3fb7a4));
  s.add(ball(0.085), at(0.012, -0.075, 0.07), toy(0xf0c49c));                                     // mitten-simple hand
  for (let i = 0; i < 4; i++) s.add(drum(0.072, 0.072, 0.03, 12), at(0.03, -0.12 - i * 0.012, 0.14 + i * 0.027, side - 0.4), toy(i % 2 ? 0xf4f6ff : 0x6f93ea));   // pajama cuff
  s.add(drum(0.09, 0.12, 0.34, 14), at(0.055, -0.225, 0.4, side - 0.4), toy(0xc9a26b));                                               // trench coat sleeve
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.1, 18), new THREE.MeshBasicMaterial({ color: 0x59ffd0 })); lens.position.z = -0.243; lens.rotation.y = Math.PI;
  gadget.add(s.mesh(), lens); gadget.userData.lens = lens; hands.add(gadget);
}
const flash = new THREE.Sprite(glowMat(0x7dffe0)); flash.scale.set(0.22, 0.22, 1); hands.add(flash);
let kick = 0, sway = 0, bobX = 0, bobY = 0;

/* ---------- screen size, and sharpness that drops before the speed does ---------- */
let scale = 1, W = 0, H = 0, fov = 59;
function resize() {
  W = innerWidth; H = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, touchOn ? 1.5 : 2) * scale); renderer.setSize(W, H, false);
  cam.aspect = handCam.aspect = W / H; fov = W < H ? 78 : H < 480 ? 54 : 59;
}
addEventListener('resize', resize);

/* ---------- draw one frame ---------- */
const tmp = new THREE.Vector3();
function draw(dt) {
  const zoom = inp.aim && state === 'play' ? 0.6 : 1, f = fov * zoom;
  cam.fov += (f - cam.fov) * ease(16, dt); cam.updateProjectionMatrix();
  cam.position.set(me.x, me.eye, me.z); cam.rotation.set(me.pitch, me.yaw, 0);

  bots.forEach((b, i) => {
    const v = botView[i], asleep = b.mood === 'asleep', s = asleep ? Math.min(1, b.sleepT * 2.2) : 0;
    v.g.position.set(b.x, 0, b.z); v.body.rotation.set(-0.3 * s, b.yaw, asleep ? 0 : Math.sin(roundT * 9 + i) * 0.012, 'YXZ'); v.body.position.y = -0.05 * s;
    v.body.scale.setScalar(1 + b.flash * 0.06);
    const mood = b.mood === 'search' ? 'curious' : b.mood;
    if (v.mood !== mood) {
      v.mood = mood; v.screen.material.map = faceTex[mood]; v.button.material.color.setHex(asleep ? 0x3a4a86 : mood === 'chase' ? 0xff7a5c : mood === 'curious' ? 0xffd45e : 0x66ffe0);
      const t = signTex && { curious: signTex.huh, chase: signTex.alert, asleep: signTex.zzz }[mood]; v.icon.visible = !!t; if (t) { v.icon.material.map = t; v.icon.material.needsUpdate = true; }
    }
    const k = 1 + b.flash * 0.5; v.mesh.material.color.setRGB(k, k, k);
    v.icon.position.set(0, 1.92 + (asleep ? Math.sin(b.sleepT * 1.6) * 0.07 : 0), 0);
  });
  ballView.forEach((m, i) => { const p = balls[i]; m.visible = !!p; if (p) { m.position.set(p.x, p.y, p.z); m.rotation.set(p.t * 9, p.t * 7, 0); } });
  for (const b of beams) if (b.visible) { b.userData.t += dt; const u = 1 - b.userData.t / 0.15; if (u <= 0) b.visible = false; else { b.material.opacity = u; b.scale.x = b.scale.y = 0.008 + 0.014 * u; } }
  for (const s of sparks) if (s.visible) { s.userData.t += dt; const u = s.userData.t / 0.28; if (u >= 1) s.visible = false; else { s.scale.setScalar(s.userData.size * (0.5 + u)); s.material.opacity = 1 - u; } }

  // the gadget sways a little with steps and turns, and hops when it pulses
  kick = Math.max(0, kick - dt * 6); const v = Math.hypot(me.vx, me.vz) / 4.2; sway += v * dt * 9;
  bobX = Math.sin(sway) * 0.008 * v; bobY = -Math.abs(Math.cos(sway)) * 0.011 * v;
  const hand = save.lefty ? -1 : 1, narrow = Math.min(1, W / H), in_ = inp.aim ? 0.35 : 1;
  gadget.position.set(hand * (0.23 * in_ * (0.5 + 0.5 * narrow)) + bobX, (inp.aim ? -0.25 : -0.2) + bobY + kick * 0.01, -0.62 + kick * 0.04); gadget.scale.set(hand * 0.62, 0.62, 0.62);
  gadget.rotation.set(0.07 + kick * 0.08, hand * 0.1 * in_, 0);
  flash.position.set(gadget.position.x - hand * 0.015, gadget.position.y + 0.012, gadget.position.z - 0.17); flash.material.opacity = kick * 0.75; flash.visible = kick > 0.02;
  gadget.userData.lens.material.color.setHex(me.hot ? 0xff7a5c : me.heat > 0.7 ? 0xffd45e : 0x59ffd0);
  handCam.updateProjectionMatrix();

  renderer.info.reset(); renderer.clear(); renderer.render(world, cam);
  if (state === 'play' || state === 'pause') { renderer.clearDepth(); renderer.render(hands, handCam); }
}
renderer.info.autoReset = false;

// a pulse just fired: show it leaving the gadget's lens
function showPulse(o) {
  kick = 1;
  const b = beams[nextBeam++ % beams.length], hand = save.lefty ? -1 : 1;
  tmp.set(hand * (inp.aim ? 0.09 : 0.24 * (0.5 + 0.5 * Math.min(1, W / H))), -0.2, -0.95).applyEuler(cam.rotation); b.position.set(me.x + tmp.x, me.eye + tmp.y, me.z + tmp.z);
  tmp.set(o.x, o.y, o.z); const l = b.position.distanceTo(tmp); b.lookAt(2 * b.position.x - o.x, 2 * b.position.y - o.y, 2 * b.position.z - o.z); b.scale.set(0.03, 0.03, l);
  b.userData.t = 0; b.visible = true; b.material.opacity = 1; spark(o.x, o.y, o.z, o.hit ? 0.7 : 0.3, 0x7dffe0);
}
