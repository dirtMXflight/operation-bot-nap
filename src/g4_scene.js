/* ======================================================================
   Part 4: everything you see in 3D. Each level is a few meshes with lamp
   light painted into the corners once at the start, so even a slow
   Chromebook only has to draw it.
   ====================================================================== */
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.autoClear = false; renderer.setClearColor(0x0b1230);
const world = new THREE.Scene(), hands = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(69, 1, 0.05, 60); cam.rotation.order = 'YXZ';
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

/* ---------- small pictures drawn in code: faces, signs, glow ---------- */
function picture(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; }
const faceTex = {}; for (const [mood, col, eyes] of [['patrol', '#7ff0ff', 'dot'], ['curious', '#ffd45e', 'wide'], ['chase', '#ff7a5c', 'cross'], ['asleep', '#5a74c8', 'shut'], ['hush', '#a8ec8f', 'shut']]) faceTex[mood] = picture(128, 80, g => {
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
/* a chunky dirt bike, nose toward +x: [shape, where, color] */
function bikeParts(col) {
  const H = Math.PI / 2, parts = [[box(0.95, 0.32, 0.2), at(0, 0.58, 0), 0x3a4170], [box(0.44, 0.22, 0.28), at(0.14, 0.82, 0), col], [box(0.7, 0.1, 0.22), at(-0.36, 0.86, 0), 0x23284e], [box(0.5, 0.06, 0.2), at(0.66, 0.82, 0, 0, 0, 0.12), col],
    [box(0.34, 0.06, 0.2), at(-0.78, 0.9, 0, 0, 0, -0.25), col], [box(0.09, 0.72, 0.2), at(0.52, 0.7, 0, 0, 0, 0.32), 0xc9d3f2], [box(0.07, 0.07, 0.62), at(0.38, 1.04, 0), 0x23284e], [box(0.05, 0.24, 0.26), at(0.5, 0.98, 0, 0, 0, 0.3), 0xf4f6ff], [box(0.5, 0.09, 0.08), at(-0.4, 0.5, 0.15, 0, 0, 0.2), 0xc9d3f2]];
  for (const x of [-0.6, 0.66]) parts.push([drum(0.36, 0.36, 0.15, 16), at(x, 0.36, 0, H), 0x2a2140], [drum(0.2, 0.2, 0.17, 12), at(x, 0.36, 0, H), 0xf2b63c]);
  return parts;
}
const BIKE_COLORS = [0xe8574f, 0x5b8df0, 0x4fb38a, 0xf2b63c, 0x9a78e0];
const BOT_LOOK = { sweeper: [0x49b8a6, 0xf2b63c], lookout: [0xe07a4f, 0x7ad0f0], roller: [0x9a78e0, 0xffb3cc], pal: [0xffd45e, 0xe8574f], hydrant: [0xd2483f, 0xf4f6ff], husher: [0x5b6fc4, 0xf4a6c0] };
const pictures = [];                                                     // signs with words: drawn again once the font has loaded
function signPicture(text, col) {
  const paint = g => { g.clearRect(0, 0, 512, 128); g.fillStyle = 'rgba(16,24,66,.92)'; g.fillRect(4, 8, 504, 112); g.strokeStyle = col; g.lineWidth = 6; g.strokeRect(8, 12, 496, 104); g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '74px Anton, Impact, sans-serif'; g.fillText(text, 256, 68, 470); };
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; paint(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.anisotropy = 4;
  pictures.push(() => { paint(c.getContext('2d')); t.needsUpdate = true; }); return t;
}
const SCREEN = new THREE.PlaneGeometry(0.46, 0.29), BUTTON = ball(0.1), SHADE = new THREE.PlaneGeometry(1.3, 1.3);
let costume = null;
function makeBot(type) {
  const [main, trim] = BOT_LOOK[type], s = new Shape(), g = new THREE.Group(), body = new THREE.Group();
  if (type === 'roller') s.add(ball(0.36, 16), at(0, 0.36, 0), toy(0x43326b)).add(drum(0.365, 0.365, 0.12, 18), at(0, 0.36, 0, 0, 0, Math.PI / 2), toy(trim));   // rides on one big ball
  else for (const x of [-0.33, 0.33]) s.add(drum(0.19, 0.19, 0.12), at(x, 0.19, 0.03, 0, 0, Math.PI / 2), toy(0x2a3158)).add(drum(0.08, 0.08, 0.14, 8), at(x, 0.19, 0.03, 0, 0, Math.PI / 2), toy(trim));
  if (type !== 'roller') s.add(ball(0.09), at(0, 0.09, 0.3), toy(0x2a3158));
  s.add(drum(0.36, 0.31, 0.5, 18), at(0, 0.47, 0), toy(main)).add(drum(0.38, 0.38, 0.07, 18), at(0, 0.74, 0), toy(trim));
  s.add(box(0.62, 0.46, 0.46), at(0, 1.02, 0), toy(main)).add(box(0.54, 0.37, 0.04), at(0, 1.02, -0.235), toy(0x1a2350));
  s.add(drum(0.05, 0.08, 0.1, 8), at(-0.35, 1.02, 0, 0, 0, Math.PI / 2), toy(trim)).add(drum(0.05, 0.08, 0.1, 8), at(0.35, 1.02, 0, 0, 0, -Math.PI / 2), toy(trim));
  s.add(drum(0.025, 0.04, 0.2, 8), at(0, 1.34, 0), toy(0xc9d3f2)).add(drum(0.11, 0.13, 0.05, 12), at(0, 1.43, 0), toy(0x2a3158));
  if (type === 'sweeper') { s.add(drum(0.09, 0.09, 0.72, 10), at(0, 0.1, -0.4, 0, 0, Math.PI / 2), toy(trim)); for (const x of [-0.3, 0.3]) s.add(box(0.05, 0.06, 0.24), at(x, 0.18, -0.3), toy(0x2a3158)); }
  else if (type === 'lookout') s.add(drum(0.1, 0.1, 0.16, 12), at(0, 0.95 - 0.42, -0.36, Math.PI / 2), toy(0xe9f2ff)).add(drum(0.3, 0.34, 0.06, 18), at(0, 1.27, 0), toy(trim));
  else if (type === 'husher') for (const q of [-1, 1]) {                 // no eyes, two enormous ears
    s.add(drum(0.3, 0.1, 0.16, 18), at(q * 0.5, 1.16, -0.02, 0, 0, -q * Math.PI / 2), toy(main)).add(drum(0.25, 0.25, 0.02, 18), at(q * 0.59, 1.16, -0.02, 0, 0, -q * Math.PI / 2), toy(trim)).add(ball(0.07, 8), at(q * 0.6, 1.16, -0.02), toy(0xf4f6ff));
  }
  const mesh = s.mesh(), screen = new THREE.Mesh(SCREEN, new THREE.MeshBasicMaterial({ map: faceTex.patrol })), button = new THREE.Mesh(BUTTON, new THREE.MeshBasicMaterial({ color: 0x66ffe0 }));
  screen.position.set(0, 1.02, -0.262); screen.rotation.y = Math.PI; button.position.set(0, BUTTON_Y, 0);
  const shade = new THREE.Mesh(SHADE, new THREE.MeshBasicMaterial({ map: shadeTex, transparent: true, depthWrite: false })); shade.rotation.x = -Math.PI / 2; shade.position.y = 0.012;
  const icon = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); icon.scale.set(0.42, 0.42, 1); icon.visible = false;
  body.add(mesh, screen, button); g.add(body, shade, icon); world.add(g);
  if (type === 'hydrant') { if (!costume) costume = mix(hydrantParts()); const c = costume.clone(); g.add(c); g.userData.costume = c; }
  return { g, shade, body, mesh, screen, button, icon, mood: '' };
}

/* a fire hydrant: the real ones just stand there, and a Hydrant bot wears one as a costume */
const hydrantParts = () => { const H = Math.PI / 2; return [[drum(0.3, 0.32, 0.1, 16), at(0, 0.05, 0), 0xb53a32], [drum(0.22, 0.24, 0.56, 16), at(0, 0.36, 0), 0xe0544a], [drum(0.28, 0.28, 0.07, 16), at(0, 0.66, 0), 0xf4f6ff], [ball(0.23, 14), at(0, 0.68, 0), 0xe0544a], [drum(0.06, 0.08, 0.1, 8), at(0, 0.92, 0), 0xf4f6ff],
  [drum(0.09, 0.09, 0.14, 10), at(0.27, 0.46, 0, 0, 0, H), 0xf4f6ff], [drum(0.09, 0.09, 0.14, 10), at(-0.27, 0.46, 0, 0, 0, H), 0xf4f6ff], [drum(0.12, 0.12, 0.12, 12), at(0, 0.44, -0.25, H), 0xf4f6ff]]; };
/* a robot fire pup: boxy body, screen for a face, floppy ears and a little helmet. Nose toward -z. */
function makePup(col) {
  const g = new THREE.Group(), body = new THREE.Group(), tail = mix([[drum(0.025, 0.04, 0.24, 8), at(0, 0.1, 0.04, 0.5), 0x2a3158], [ball(0.05, 8), at(0, 0.22, 0.1), 0xe8574f]]);
  const legs = []; for (const x of [-0.13, 0.13]) for (const z of [-0.17, 0.17]) legs.push([drum(0.05, 0.06, 0.2, 8), at(x, 0.1, z), 0x2a3158]);
  const mesh = mix([...legs, [box(0.36, 0.26, 0.54), at(0, 0.31, 0), col], [box(0.38, 0.08, 0.2), at(0, 0.36, 0.02), 0xf4f6ff], [box(0.38, 0.32, 0.3), at(0, 0.6, -0.3), col], [box(0.33, 0.24, 0.03), at(0, 0.6, -0.455), 0x1a2350], [box(0.07, 0.24, 0.16), at(-0.23, 0.6, -0.28, 0, 0, -0.2), 0x59407c], [box(0.07, 0.24, 0.16), at(0.23, 0.6, -0.28, 0, 0, 0.2), 0x59407c],
    [drum(0.24, 0.26, 0.04, 16), at(0, 0.77, -0.28), 0xd2483f], [ball(0.19, 14), at(0, 0.78, -0.28), 0xe0544a], [box(0.1, 0.12, 0.03), at(0, 0.86, -0.46), 0xffd45e]]);
  const screen = new THREE.Mesh(SCREEN, new THREE.MeshBasicMaterial({ map: faceTex.asleep })); screen.scale.set(0.66, 0.74, 1); screen.position.set(0, 0.6, -0.475); screen.rotation.y = Math.PI;
  const glow = new THREE.Sprite(glowMat(col)); glow.scale.set(1.5, 1.5, 1); glow.position.y = 0.5;
  tail.position.set(0, 0.4, 0.26); body.add(mesh, screen, tail); body.scale.setScalar(1.2); g.add(body, glow); return { g, body, screen, tail, glow };
}
/* the fire engine, nose toward +z. It's one moving piece, so it can roll out at the end. */
function makeEngine() {
  const H = Math.PI / 2, red = 0xd9443b, dark = 0x8f2c2c, white = 0xf4f6ff, steel = 0xb9c4e0, glass_ = 0x7fc4ee, parts = [
    [box(2.6, 1.35, 4.5), at(0, 1.15, -1.1), red], [box(2.64, 0.14, 6.86), at(0, 0.95, 0), white], [box(2.6, 0.5, 2.2), at(0, 0.75, 2.3), red], [box(2.5, 1.05, 1.9), at(0, 1.5, 2.2), red], [box(2.3, 0.62, 1.94), at(0, 1.62, 2.24), glass_], [box(2.52, 0.12, 2), at(0, 2.08, 2.2), white],
    [box(2.62, 0.3, 0.2), at(0, 0.48, 3.42), steel], [box(1.1, 0.5, 0.08), at(0, 0.9, 3.42), dark], [box(1.5, 0.12, 0.3), at(0, 2.2, 2.5), 0x23284e], [box(2.3, 0.1, 4.2), at(0, 1.86, -1.1), dark]];
  for (const x of [-0.9, 0.9]) parts.push([ball(0.15, 10), at(x, 0.85, 3.42), 0xffe9a8]);
  for (const s of [-1, 1]) {
    for (const z of [-2.2, 2.0]) parts.push([drum(0.5, 0.5, 0.3, 18), at(s * 1.2, 0.5, z, 0, 0, H), 0x23284e], [drum(0.24, 0.24, 0.34, 14), at(s * 1.2, 0.5, z, 0, 0, H), steel]);
    for (const z of [-2.6, -1.4, -0.2]) parts.push([box(0.05, 0.62, 1), at(s * 1.31, 1.42, z), steel], [box(0.07, 0.05, 0.4), at(s * 1.32, 1.42, z), 0x23284e]);
    parts.push([new THREE.TorusGeometry(0.26, 0.07, 8, 18), at(s * 1.34, 1.42, 0.85, 0, H), 0xffd45e], [box(0.06, 0.06, 4.2), at(s * 0.45, 2.02, -1.1), steel]);
  }
  for (let i = 0; i < 9; i++) parts.push([box(0.9, 0.05, 0.06), at(0, 2.02, -3 + i * 0.47), steel]);
  const g = new THREE.Group(), glow = c => { const s = new THREE.Sprite(glowMat(c)); s.scale.set(1.5, 1.5, 1); return s; }, lights = [-0.55, 0.55].map((x, i) => { const s = glow(i ? 0x6f93ea : 0xff7a5c), b = mix([[box(0.42, 0.2, 0.26), at(0, 0, 0), i ? 0x5b8df0 : 0xe8574f]]); b.position.set(x, 2.32, 2.5); s.position.set(x, 2.4, 2.5); g.add(b, s); return s; });
  g.add(mix(parts)); return { g, lights };
}

const botView = [];
function viewFor(i, type) {                                             // bots can join mid-mission, so their looks are made on demand
  let v = botView[i]; if (v && v.type === type) return v;
  if (v) world.remove(v.g); v = botView[i] = makeBot(type); v.type = type; return v;
}

/* ---------- levels: walls, floors and furniture, with lamp light baked in ---------- */
const DEFAULT_COLORS = [0x8f9bc4, 0x7683b0, 0x3d4a86, 0x5a69ad, 0xf0a94e, 0x9aa8dc];
const BOOKS = [0xc8504a, 0x3f7f78, 0xe0a04e, 0x4f6fc0, 0x8a5aa8, 0xe8dcc0];
const TOYS = [0xe8574f, 0xf2b63c, 0x4fb38a, 0x5b8df0, 0xd77bd0];
const SCENERY = 'KXBNQJMRU';                                               // squares drawn as things, not as blocks
const CHUNK = 8;                                                        // meters per mesh: only the ones in view get drawn
const lightMemo = new Map();
function lightAt(x, y, z, n) {
  const key = x.toFixed(2) + y.toFixed(2) + z.toFixed(2) + n; let c = lightMemo.get(key); if (c) return c;
  const zn = zoneAt(x + n[0] * 0.1, z + n[2] * 0.1), out = !!(zn && zn.outdoors);
  c = out ? [0.36, 0.43, 0.7] : [0.24, 0.29, 0.48];                      // moonlit blue everywhere, brighter outside
  const px = x + n[0] * 0.06, py = Math.min(y + n[1] * 0.06, 3.1), pz = z + n[2] * 0.06;
  for (const l of level.lamps) {
    const dx = l[0] - px, dy = 3 - py, dz = l[1] - pz, d = Math.hypot(dx, dy, dz);
    if (d > 9) continue;
    const f = Math.max(0, (dx * n[0] + dy * n[1] + dz * n[2]) / d) * 0.8 + 0.2, k = f * 3.4 / (2.2 + d * d * 0.5) * (canSee(px, py, pz, l[0], 3, l[1]) ? 1 : 0.16);
    c[0] += k * 1.0; c[1] += k * 0.72; c[2] += k * 0.38;
  }
  const low = y < 0.4 && !n[1] ? 0.72 + y * 0.7 : 1; c = c.map(q => q * low);   // soft dark line where walls meet the floor
  lightMemo.set(key, c); return c;
}
function buildLevel() {
  const shapes = new Map();
  const chunk = (x, z) => { const k = floorOf(z) + ',' + Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK); if (!shapes.has(k)) shapes.set(k, new Shape()); return shapes.get(k); };
  const lit = (q, n, k) => { const l = lightAt(q[0], q[1], q[2], n); return [Math.min(1, k[0] * l[0]), Math.min(1, k[1] * l[1]), Math.min(1, k[2] * l[2])]; };
  const face = (a, b, c, d, n, col) => { const k = hex(col); chunk((a[0] + c[0]) / 2, (a[2] + c[2]) / 2).quad(a, b, c, d, lit(a, n, k), lit(b, n, k), lit(c, n, k), lit(d, n, k)); };
  // round things (bears, lamps, machine parts) use one lamp-light value for the spot they stand on
  const prop = (x, z, geo, m, col) => { const l = lightAt(x, 1.2, z, [0, 1, 0]), t = toy(col); chunk(x, z).add(geo, m, (v, n) => t(v, n).map((q, i) => Math.min(1, q * Math.min(1.25, l[i] + 0.25)))); };
  const zoneColors = (x, z) => { const q = zoneAt(x, z); return q ? q.colors : DEFAULT_COLORS; };
  const isOut = (x, z) => { const q = zoneAt(x, z); return !!(q && q.outdoors); };

  // rugs have a darker border where they meet the boards
  const rug = (x, z) => { const q = (a, b) => 'LE'.includes(cellAt(Math.floor(a), Math.floor(b))); return q(x - 0.5, z) && q(x + 0.5, z) && q(x, z - 0.5) && q(x, z + 0.5) ? 0xb8465a : 0x96304e; };
  // floor in half-meter tiles, so lamp pools look round; ceiling in big ones
  for (let z = 1; z < MAP_H - 1; z += 0.5) for (let x = 1; x < MAP_W - 1; x += 0.5) {
    const c = cellAt(Math.floor(x), Math.floor(z)); if (c in TALL && c !== 'T' && !SCENERY.includes(c)) continue;
    const k = zoneColors(x + 0.25, z + 0.25), f = level.finish;
    if (f && x >= f[0] && z >= f[1] && x < f[2] && z < f[3]) { face([x, 0, z], [x, 0, z + 0.5], [x + 0.5, 0, z + 0.5], [x + 0.5, 0, z], [0, 1, 0], (x + z) * 2 % 2 ? 0xffffff : 0x23284e); continue; }   // checkered line
    face([x, 0, z], [x, 0, z + 0.5], [x + 0.5, 0, z + 0.5], [x + 0.5, 0, z], [0, 1, 0], c === 'T' ? 0xf2b63c : c === 'L' ? rug(x, z) : c === 'Z' ? (z * 2 % 2 ? 0x6e4a34 : 0x8a6244) : (Math.floor(x) + Math.floor(z)) % 2 ? k[0] : k[1]);
  }
  for (let z = 1; z < MAP_H - 1; z++) for (let x = 1; x < MAP_W - 1; x++) {
    const c = level.map[z][x]; if (c === '#' || isOut(x + 0.5, z + 0.5)) continue;
    const y = c === 'T' ? TUNNEL_H : ROOM_H; face([x, y, z], [x + 1, y, z], [x + 1, y, z + 1], [x, y, z + 1], [0, -1, 0], c === 'T' ? 0x5b8df0 : 0x4a5688);
  }
  // a roof at night: over the low wall there's a skyline instead of walls
  const skyline = (P, x, z, dx, dz) => {
    const k = x * 7 + z * 13, tall = 1 + (k % 5) * 0.32, q = (u0, u1, y0, y1, col) => { const c = hex(col); chunk(x, z).quad(P(u0, y0), P(u1, y0), P(u1, y1), P(u0, y1), c, c, c, c); };
    q(0, 1, tall, ROOM_H, 0x0b1230); q(0, 1, 0, tall, k % 2 ? 0x1c2756 : 0x222f63);
    for (let i = 0; i < 2; i++) for (let y = 0.9; y < tall - 0.25; y += 0.4) if ((k + i * 3 + Math.round(y * 10)) % 3) q(0.18 + i * 0.4, 0.38 + i * 0.4, y, y + 0.2, (k + i) % 4 ? 0xe0a95e : 0x3a4c8c);
  };
  // sides of every block that touch open floor
  for (let z = 0; z < MAP_H; z++) for (let x = 0; x < MAP_W; x++) {
    const c = level.map[z][x], h = TALL[c]; if (!h || SCENERY.includes(c)) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (x + dx < 0 || z + dz < 0 || x + dx >= MAP_W || z + dz >= MAP_H) continue;
      const oc = level.map[z + dz][x + dx], n = [dx, 0, dz], fx = dx ? x + (dx > 0 ? 1 : 0) : 0, fz = dz ? z + (dz > 0 ? 1 : 0) : 0;
      let o = SCENERY.includes(oc) ? 0 : TALL[oc] || 0, base = 0;
      if (c === '#' && oc === 'T') o = 0;                               // tunnel walls
      if (c === 'T') { if (oc === '#' || oc === 'T') continue; base = TUNNEL_H; }
      if (o >= h) continue;
      // the two ends of this side, in the order that faces outward
      const e = dx > 0 ? [[fx, z + 1], [fx, z]] : dx < 0 ? [[fx, z], [fx, z + 1]] : dz > 0 ? [[x, fz], [x + 1, fz]] : [[x + 1, fz], [x, fz]];
      const strip = (y0, y1, col, u0 = 0, u1 = 1, out = 0) => {
        y0 = Math.max(y0, base); if (y1 <= y0) return;
        const P = (u, y) => [lerp(e[0][0], e[1][0], u) + dx * out, y, lerp(e[0][1], e[1][1], u) + dz * out];
        face(P(u0, y0), P(u1, y0), P(u1, y1), P(u0, y1), n, col);
      };
      if (c === '#' && oc === 'T') strip(0, TUNNEL_H, (x + z) % 2 ? 0xe8574f : 0x4fb38a);
      else if (c === '#' && zoneAt(x + 0.5 + dx * 0.6, z + 0.5 + dz * 0.6) && zoneAt(x + 0.5 + dx * 0.6, z + 0.5 + dz * 0.6).skyline) skyline((u, y) => [lerp(e[0][0], e[1][0], u), y, lerp(e[0][1], e[1][1], u)], x, z, dx, dz);
      else if (c === '#' || c === 'T') {
        const k = zoneColors(x + 0.5 + dx * 0.6, z + 0.5 + dz * 0.6);
        strip(0, 0.4, k[2]); strip(0.4, 1.1, k[3]); strip(1.1, 1.2, k[4]); strip(1.2, 2.2, k[5]); strip(2.2, 3.2, k[5]);
        if (c === 'T') { strip(TUNNEL_H, TUNNEL_H + 0.16, 0xffd45e, 0, 1, 0.03); }
      } else if (c === 'C') { strip(0, 1, 0xa9713d); strip(0.06, 0.16, 0xe0a565, 0, 1, 0.012); strip(0.84, 0.94, 0xe0a565, 0, 1, 0.012); strip(0.16, 0.84, 0xe0a565, 0.04, 0.14, 0.012); strip(0.16, 0.84, 0xe0a565, 0.86, 0.96, 0.012); }
      else if (c === 'D') { strip(0, 1, level.trophy ? (x % 2 ? 0x3e65c2 : 0x4f7be0) : level.book ? (x % 2 ? 0xe58aa4 : 0xf4b6c6) : x % 2 ? 0x3fa79a : 0x47b5a7); strip(0.88, 1, 0xffd45e, 0, 1, 0.02); strip(0, 0.12, 0x2f3a72, 0, 1, 0.012); }
      else if (c === 'W') { strip(0, 0.95, 0x2b3264); strip(0.8, 0.95, 0xc98d50, 0, 1, 0.03); strip(0, 0.8, 0x9a6636, 0.04, 0.14, 0.01); strip(0, 0.8, 0x9a6636, 0.86, 0.96, 0.01); }
      else if (c === 'O') { strip(0, 0.9, 0x43326b); strip(0.74, 0.9, 0xf4fbff, 0, 1, 0.03); strip(0, 0.66, 0xe58aa4, 0.1, 0.9, 0.01); }
      else if (c === 'H') { strip(0, 2, 0x2f7a55); for (let k = 0; k < 4; k++) strip(0.2 + k * 0.45, 0.42 + k * 0.45, k % 2 ? 0x3f9a68 : 0x358a5e, (k % 2) * 0.12, 0.88 + (k % 2) * 0.12, 0.02); }
      else if (c === 'F') {                                              // steel racks full of ice cream tubs
        strip(0, 2.1, 0x5f7fae);
        for (let k = 0; k < 3; k++) { const y = 0.1 + k * 0.68; strip(y - 0.07, y, 0xe9f4ff, 0, 1, 0.02); for (let j = 0; j < 3; j++) { const r = (x * 5 + z * 11 + k * 3 + j * 7) % 5; strip(y, y + 0.36, [0xffb3cc, 0xfff0c4, 0x9be3c4, 0xc08a5a, 0xc9b2ff][r], 0.05 + j * 0.32, 0.05 + j * 0.32 + 0.26, 0.015); strip(y + 0.36, y + 0.43, 0xffffff, 0.03 + j * 0.32, 0.33 + j * 0.32, 0.02); } }
      }
      else if (c === 'V' && level.hush) { strip(0, 0.8, 0x7a4f38); strip(0.7, 0.8, 0xe0a04e, 0, 1, 0.03); strip(0.12, 0.6, 0x8f6046, 0.1, 0.9, 0.012); }
      else if (c === 'V') { strip(0, 0.8, 0x7d5054); strip(0.66, 0.8, 0xb9a8a0, 0, 1, 0.03); strip(0.3, 0.34, 0x6a4348, 0, 1, 0.01); }
      else if (c === 'Y') { strip(0, 0.9, 0xd9a94e); for (let k = 0; k < 4; k++) strip(0.1 + k * 0.2, 0.16 + k * 0.2, k % 2 ? 0xf0c874 : 0xc08f3a, 0, 1, 0.01); strip(0, 0.9, 0xb5613d, 0.24, 0.3, 0.018); strip(0, 0.9, 0xb5613d, 0.7, 0.76, 0.018); }
      else if (c === 'G') { strip(0, 1.9, 0x343d78); strip(0.15, 0.3, 0xffc15e, 0, 1, 0.015); strip(1.6, 1.75, 0xffc15e, 0, 1, 0.015); strip(0.45, 1.45, 0x232a5c, 0.12, 0.88, 0.015); }
      else if (level.hush) {                                             // shelves of books, no two rows alike
        strip(0, h, 0x5a3c30);
        for (let k = 0; k < 3; k++) {
          const y = 0.12 + k * 0.7; strip(y - 0.09, y, 0xa8764a, 0, 1, 0.02);
          for (let j = 0, u = 0.05; j < 7; j++) { const r = (x * 7 + z * 13 + k * 5 + j * 3 + (dx + 2) * 2 + dz) % 11, w = 0.09 + (r % 3) * 0.022; if (r !== 4) strip(y, y + 0.36 + (r % 4) * 0.055, BOOKS[r % 6], u, u + w, 0.015); u += w + 0.018; }
        }
      }
      else {
        strip(0, h, 0x39427a);
        for (let k = 0; k < 3; k++) {                                    // toy boxes on three shelves
          const y = 0.12 + k * 0.7; strip(y - 0.09, y, 0xd8c7a0, 0, 1, 0.02);
          for (let j = 0; j < 3; j++) { const r = (x * 7 + z * 13 + k * 5 + j * 3 + (dx + 2) * 2 + dz) % 11; strip(y, y + 0.28 + (r % 4) * 0.07, TOYS[r % 5], 0.06 + j * 0.31, 0.06 + j * 0.31 + 0.26, 0.015); }
        }
      }
    }
    if (c !== '#' && c !== 'T') face([x, h, z], [x, h, z + 1], [x + 1, h, z + 1], [x + 1, h, z], [0, 1, 0], { C: 0xc98d50, D: 0xffe0a0, W: 0xc98d50, G: 0x4a5598, O: 0xf4fbff, H: 0x46a873, F: 0xdcecff, Y: 0xf0c874, V: level.hush ? 0xc98d50 : 0xcbbab2 }[c] || 0x59639c);
    // a few loose things on tables, picked by position so they're always the same
    const r = (x * 5 + z * 3) % 7, cx = x + 0.5, cz = z + 0.5;
    if (c === 'W' && r < 5) { prop(cx - 0.2, cz, box(0.22, 0.16, 0.22), at(cx - 0.2, 1.03, cz, 0, r), TOYS[r]); if (r % 2) prop(cx + 0.22, cz, ball(0.1, 8), at(cx + 0.22, 1.05, cz + 0.1), TOYS[(r + 2) % 5]); }
    if (c === 'D' && x % 5 === 1 && !level.hush) { prop(cx, cz, box(0.42, 0.26, 0.36), at(cx, 1.13, cz), 0xe8574f); prop(cx, cz, box(0.36, 0.2, 0.05), at(cx, 1.36, cz + 0.05, 0.3), 0x9ff0e0); }
    if (c === 'C' && r === 2) { prop(cx, cz, ball(0.2, 10), at(cx, 1.2, cz), TOYS[(x + z) % 5]); }
  }
  // giant ice cream cones, and sundaes on the diner tables
  for (let z = 0; z < MAP_H; z++) for (let x = 0; x < MAP_W; x++) {
    const c = level.map[z][x], cx = x + 0.5, cz = z + 0.5;
    if (c === 'N') {
      prop(cx, cz, drum(0.5, 0.5, 0.16, 18), at(cx, 0.08, cz), 0x59407c); prop(cx, cz, drum(0.5, 0.12, 1.3, 16), at(cx, 0.8, cz), 0xe0a565);
      prop(cx, cz, ball(0.52, 16), at(cx, 1.6, cz), 0xffb3cc); prop(cx, cz, ball(0.42, 16), at(cx, 2.1, cz), 0xfff0c4); prop(cx, cz, ball(0.32, 14), at(cx, 2.5, cz), 0x9be3c4); prop(cx, cz, ball(0.11, 10), at(cx, 2.84, cz), 0xe8574f);
    }
    if (c === 'O' && x % 2) { prop(cx, cz, drum(0.13, 0.07, 0.22, 10), at(cx, 1.01, cz), 0xcfeaff); prop(cx, cz, ball(0.13, 10), at(cx, 1.17, cz), [0xffb3cc, 0xfff0c4, 0x9be3c4][x % 3]); prop(cx, cz, ball(0.04, 6), at(cx, 1.31, cz), 0xe8574f); }
  }
  // bikes on low stands (two squares each) and stacks of tires
  for (let z = 0; z < MAP_H; z++) for (let x = 0; x < MAP_W; x++) {
    const c = level.map[z][x], cz = z + 0.5;
    if (c === 'J') for (let k = 0; k < 5; k++) prop(x + 0.5, cz, new THREE.TorusGeometry(0.3, 0.165, 8, 16), at(x + 0.5 + ((x + k * 2) % 3 - 1) * 0.03, 0.17 + k * 0.33, cz, Math.PI / 2), k === 3 ? 0xe8574f : k % 2 ? 0x4a4672 : 0x3a3560);
    if (c !== 'Q' || level.map[z][x - 1] === 'Q') continue;
    const cx = x + 1, turn = new THREE.Matrix4().makeRotationY(z % 2 ? 0 : Math.PI).setPosition(cx, 0.1, cz);
    prop(cx, cz, box(1.9, 0.12, 0.5), at(cx, 0.06, cz), 0x59639c); for (const [g, m, col] of bikeParts(BIKE_COLORS[(x + z) % 5])) prop(cx, cz, g, turn.clone().multiply(m), col);
  }
  // bunk beds (two squares each) and real hydrants
  for (let z = 0; z < MAP_H; z++) for (let x = 0; x < MAP_W; x++) {
    const c = level.map[z][x], cz = z + 0.5;
    if (c === 'U') for (const [g, m, col] of hydrantParts()) prop(x + 0.5, cz, g, new THREE.Matrix4().makeTranslation(x + 0.5, 0, cz).multiply(m), col);
    if (c !== 'M' || level.map[z][x - 1] === 'M' && (x - level.map[z].indexOf('M')) % 3) continue;
    const cx = x + 1, B = (w, h, d, dx, y, dz, col) => prop(cx, cz, box(w, h, d), at(cx + dx, y, cz + dz), col);
    for (const sx of [-0.93, 0.93]) for (const sz of [-0.42, 0.42]) B(0.08, 1.7, 0.08, sx, 0.85, sz, 0x8a5a3c);
    for (const [y, col] of [[0.42, 0xe8574f], [1.28, 0x5b8df0]]) { B(1.9, 0.12, 0.9, 0, y - 0.08, 0, 0x8a5a3c); B(1.8, 0.16, 0.82, 0, y + 0.05, 0, 0xf4f6ff); B(1.25, 0.18, 0.86, 0.26, y + 0.06, 0, (x + z) % 2 ? col : 0x4fb38a); B(0.36, 0.14, 0.6, -0.66, y + 0.16, 0, 0xfff0c4); }
  }
  // fire poles and ladders, with the hole at one end and the way out at the other
  for (const l of level.links || []) {
    const disc = (x, y, z, r, col, up) => { const g = new THREE.CircleGeometry(r, 24); chunk(x, z).add(g, at(x, y, z, up ? -Math.PI / 2 : Math.PI / 2), () => hex(col)); }, [ax, az] = l.from, [bx, bz] = [l.to[0] + Math.sin(l.yaw) * 0.6, l.to[1] + Math.cos(l.yaw) * 0.6], R = Math.PI / 2;   // you land just in front of the pole
    if (l.kind === 'pole') {
      const top = isOut(ax, az) ? 2.3 : ROOM_H, gold = 0xffd45e;
      disc(ax, 0.012, az, 0.62, 0xffc15e, true); disc(ax, 0.018, az, 0.5, 0x080c22, true); prop(ax, az, drum(0.055, 0.055, top, 10), at(ax, top / 2, az), gold);
      if (top < ROOM_H) prop(ax, az, ball(0.11, 10), at(ax, top, az), 0xe8574f);
      disc(bx, ROOM_H - 0.012, bz, 0.62, 0xffc15e, false); disc(bx, ROOM_H - 0.02, bz, 0.5, 0x080c22, false); prop(bx, bz, drum(0.055, 0.055, ROOM_H, 10), at(bx, ROOM_H / 2, bz), gold); prop(bx, bz, drum(0.5, 0.5, 0.06, 20), at(bx, 0.03, bz), 0x5b8df0);
    } else {
      disc(ax, ROOM_H - 0.012, az, 0.5, 0x080c22, false); disc(ax, 0.012, az, 0.56, 0x66ffd6, true); disc(ax, 0.016, az, 0.48, 0x8d95b4, true);
      for (const s of [-0.26, 0.26]) prop(ax, az, box(0.07, ROOM_H, 0.07), at(ax + s, ROOM_H / 2, az - 0.36), 0xffc15e);
      for (let y = 0.3; y < ROOM_H; y += 0.36) prop(ax, az, drum(0.03, 0.03, 0.5, 8), at(ax, y, az - 0.36, 0, 0, R), 0xf4f6ff);
      disc(bx, 0.012, bz, 0.56, 0x8d95b4, true); disc(bx, 0.016, bz, 0.46, 0x59639c, true);
    }
  }
  // giant stuffed bears
  for (let z = 0; z < MAP_H; z++) for (let x = 0; x < MAP_W; x++) if (level.map[z][x] === 'B') {
    const cx = x + 0.5, cz = z + 0.5, fur = 0xd79a5e, soft = 0xf5d9ae, P = (r, dx, y, dz, col, n = 12) => prop(cx, cz, ball(r, n), at(cx + dx, y, cz + dz), col);
    P(0.52, 0, 0.6, 0, fur, 16); P(0.36, 0, 0.6, -0.24, soft, 14); P(0.4, 0, 1.42, 0, fur, 16); P(0.17, 0, 1.34, -0.32, soft); P(0.06, 0, 1.4, -0.48, 0x2a2140, 8);
    for (const q of [-1, 1]) { P(0.14, q * 0.3, 1.76, 0, fur, 10); P(0.05, q * 0.15, 1.52, -0.36, 0x2a2140, 8); P(0.2, q * 0.36, 0.2, -0.34, fur, 10); P(0.17, q * 0.5, 0.78, -0.16, fur, 10); }
    prop(cx, cz, box(0.3, 0.12, 0.08), at(cx, 1.05, cz - 0.4), 0xe8574f);
  }
  // hanging lamps indoors, wall lights in an alley, street lamps on a street
  for (const l of level.lamps) {
    const s = chunk(l[0], l[1]);
    if (isOut(l[0], l[1]) && l[1] > 4) { s.add(drum(0.05, 0.08, 2.9, 8), at(l[0], 1.45, l[1]), toy(0x3a4678)); s.add(drum(0.1, 0.26, 0.16), at(l[0], 3.02, l[1]), () => hex(0x23305f)); s.add(ball(0.17), at(l[0], 2.88, l[1]), () => hex(0xffe2a6)); continue; }
    if (isOut(l[0], l[1])) { s.add(box(0.3, 0.16, 0.5), at(l[0], 2.9, 3.72), () => hex(0x23305f)); s.add(box(0.24, 0.05, 0.42), at(l[0], 2.8, 3.68), () => hex(0xffe2a6)); continue; }
    s.add(drum(0.12, 0.36, 0.2), at(l[0], 3.02, l[1]), () => hex(0x23305f)); s.add(drum(0.3, 0.3, 0.02), at(l[0], 2.91, l[1]), () => hex(0xffe2a6));
  }
  // tall windows with a night sky; side 0 faces down the map, 1 faces right, 2 faces up
  const sky = v => v > 2.2 ? hex(0x3f62c4) : hex(0x6f93ea);
  for (const [x, z, side] of level.windows) for (const [a, b] of [[-0.62, -0.03], [0.03, 0.62]]) for (const [y0, y1] of [[1.35, 1.95], [2.0, 2.7]]) {
    const P = (u, y) => side === 1 ? [x, y, z - u] : side === 3 ? [x, y, z + u] : [side === 2 ? x - u : x + u, y, z], lamp = side === 0 && isOut(x, z), c0 = lamp ? hex(0xffb95e) : sky(y0), c1 = lamp ? hex(0xffe2a6) : sky(y1);   // from the street, shop windows glow
    chunk(x, z).quad(P(a, y0), P(b, y0), P(b, y1), P(a, y1), c0, c0, c1, c1);
  }
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  for (const [k, s] of shapes) { const m = s.mesh(); m.material = mat; m.userData.floor = parseInt(k, 10); g.add(m); }
  // stars and a moon over whatever is outdoors
  const skies = level.zones.filter(q => q.outdoors);
  if (skies.length) {
    const oz = (skies[0].at[1] + skies[skies.length - 1].at[3]) / 2;
    const st = new Shape(); for (let i = 0; i < 46; i++) { const a = i * 2.4, y = 9 + (i * 7) % 16, r = 26, q = 0.07 + (i % 3) * 0.04; st.add(box(q, q, q), at(MAP_W / 2 + Math.cos(a) * r, y, oz + Math.sin(a) * r), () => hex(0xdfe8ff)); }
    st.add(ball(1.5, 18), at(MAP_W + 18, 12, oz), () => hex(0xfff0c4)); const m = st.mesh(); m.material = mat; m.frustumCulled = false; g.add(m);
  }
  for (const q of level.signs) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(q.w, q.w * 0.25), new THREE.MeshBasicMaterial({ map: signPicture(q.t, q.col), transparent: true }));
    m.position.set(q.x, q.y, q.z); m.rotation.y = q.face + Math.PI; m.userData.floor = floorOf(q.z); g.add(m);
  }
  lightMemo.clear(); g.userData.mat = mat; return g;
}

// what each laser setting looks like: lens and beam color, then beam width
const LASER_LOOK = { whisper: [0x59ffd0, 1], popcorn: [0xffc94a, 0.7], prism: [0xff8ee0, 0.8], stargazer: [0x8fc0ff, 1.7], hose: [0x8fdcff, 3] };

/* ---------- mission things that move or change: doors, key, vest, bell, charger, exit ---------- */
const mix = (list, col) => { const s = new Shape(); for (const [g, m, c] of list) s.add(g, m, toy(c || col)); return s.mesh(); };
function buildProps() {
  const g = new THREE.Group(), L = level, p = { g, doors: [] }; if (!L.jobs) return p;
  const H = Math.PI / 2;
  for (let z = 0; z < MAP_H; z++) for (let x = 0; x < MAP_W; x++) {
    const c = L.map[z][x]; if (c !== 'K' && c !== 'X') continue;
    const across = /[#X]/.test(L.map[z][x - 1]) && /[#X]/.test(L.map[z][x + 1]);    // does the wall run left to right here?
    const col = c === 'K' ? 0xe07a4f : 0x4f7be0; let m = mix([[box(1, 3.2, 0.24), at(0, 1.6, 0), col], [box(0.8, 1.1, 0.28), at(0, 2.1, 0), c === 'K' ? 0xc9623b : 0x3e65c2], [box(0.8, 0.9, 0.28), at(0, 0.75, 0), c === 'K' ? 0xc9623b : 0x3e65c2], [ball(0.1), at(0.33, 1.3, 0.15), 0xffd45e], [ball(0.1), at(0.33, 1.3, -0.15), 0xffd45e]]);
    if (L.garage && c === 'X') m = mix([0, 1, 2, 3].flatMap(i => [[box(1, 0.78, 0.2), at(0, 0.4 + i * 0.8, 0), i % 2 ? 0xe6e9f6 : 0xf4f6ff], [box(1, 0.05, 0.24), at(0, 0.02 + i * 0.8, 0), 0xb0b8d8], ...(i === 2 ? [[box(0.7, 0.4, 0.22), at(0, 2, 0), 0x3f62c4]] : [])]));
    m.position.set(x + 0.5, 0, z + 0.5); if (!across) m.rotation.y = H; g.add(m); p.doors.push({ m, letter: c, x: x + 0.5, z: z + 0.5, across, u: 0, way: across && L.map[z][x + 1] === c ? -1 : 1 });   // way: double doors part in the middle
  }
  const glow = (col, size) => { const s = new THREE.Sprite(glowMat(col)); s.scale.set(size, size, 1); return s; };
  if (L.key) { p.key = new THREE.Group(); p.key.add(mix([[new THREE.TorusGeometry(0.13, 0.045, 8, 16), at(0, 0.16, 0), 0xffd45e], [box(0.07, 0.34, 0.06), at(0, -0.14, 0), 0xffd45e], [box(0.14, 0.06, 0.06), at(0.08, -0.27, 0), 0xffd45e], [box(0.11, 0.06, 0.06), at(0.07, -0.15, 0), 0xffd45e]]), glow(0xffb84a, 1));
  p.key.position.set(...L.key); g.add(p.key); }
  p.vest = new THREE.Group(); p.vest.add(mix([[box(0.42, 0.44, 0.18), at(0, 0, 0), 0x5b8df0], [box(0.12, 0.2, 0.18), at(-0.15, 0.3, 0), 0x5b8df0], [box(0.12, 0.2, 0.18), at(0.15, 0.3, 0), 0x5b8df0], [box(0.44, 0.08, 0.2), at(0, -0.1, 0), 0xffd45e]]), glow(0x5b8df0, 1.1));
  p.vest.position.set(...L.vest); g.add(p.vest);
  // Madame Wideawake's plan: a rolled-out sheet with a moon crossed out
  p.plan = new THREE.Group(); if (L.book) p.plan.add(mix([[box(0.4, 0.1, 0.5), at(0, 0, 0), 0xfff0c4], [box(0.44, 0.03, 0.54), at(0, 0.06, 0), 0xe58aa4], [box(0.44, 0.03, 0.54), at(0, -0.06, 0), 0xe58aa4], [ball(0.08), at(0, 0.09, -0.04), 0xffffff], [box(0.05, 0.02, 0.2), at(0, 0.085, 0.12), 0xe0a565]]), glow(0xffb3cc, 1.3));
  else if (L.trophy) p.plan.add(mix([[drum(0.2, 0.09, 0.28, 16), at(0, 0.2, 0), 0xffd45e], [drum(0.04, 0.04, 0.16, 8), at(0, 0, 0), 0xffd45e], [box(0.26, 0.12, 0.26), at(0, -0.12, 0), 0x59407c], [new THREE.TorusGeometry(0.09, 0.025, 8, 14), at(0.2, 0.22, 0), 0xffd45e], [new THREE.TorusGeometry(0.09, 0.025, 8, 14), at(-0.2, 0.22, 0), 0xffd45e]]), glow(0xffb84a, 1.3));
  else if (L.helmet) p.plan.add(mix([[drum(0.3, 0.34, 0.05, 20), at(0, -0.02, 0), 0xffc53d], [ball(0.24, 16), at(0, 0, 0), 0xffd45e], [box(0.05, 0.1, 0.42), at(0, 0.2, 0), 0xf0a92e], [box(0.16, 0.2, 0.04), at(0, 0.12, 0.25, -0.2), 0xe8574f]]), glow(0xffb84a, 1.4));
  else { const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.46), new THREE.MeshBasicMaterial({ map: picture(256, 192, g => { g.fillStyle = '#2f55b8'; g.fillRect(0, 0, 256, 192); g.strokeStyle = 'rgba(255,255,255,.28)'; for (let i = 16; i < 256; i += 24) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 192); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); } g.strokeStyle = '#fff'; g.lineWidth = 7; g.strokeRect(24, 92, 56, 66); g.strokeRect(96, 66, 60, 92); g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(198, 54, 27, 0, 7); g.fill(); g.strokeStyle = '#ff7a5c'; g.lineWidth = 9; g.beginPath(); g.moveTo(166, 86); g.lineTo(230, 22); g.stroke(); }) })); sheet.rotation.x = -0.9; p.plan.add(sheet, glow(0x7aa5ff, 1.3)); }
  p.plan.position.set(...L.plan); p.plan.rotation.y = Math.PI; g.add(p.plan);   // faces the way you walk up to it
  p.mouse = mix([[ball(0.13, 12), at(0, 0.12, 0), 0xc9d3f2], [ball(0.09, 10), at(0, 0.1, -0.13), 0xc9d3f2], [ball(0.06, 8), at(-0.08, 0.24, -0.08), 0xffb3cc], [ball(0.06, 8), at(0.08, 0.24, -0.08), 0xffb3cc], [ball(0.03, 6), at(0, 0.11, -0.22), 0xe8574f], [box(0.03, 0.14, 0.03), at(0, 0.28, 0.06), 0xffd45e], [box(0.15, 0.07, 0.03), at(0, 0.36, 0.06), 0xffd45e]]);
  g.add(p.mouse);
  if (L.robot) { p.pal = makeBot('pal'); world.remove(p.pal.g); p.pal.g.scale.setScalar(0.62); p.pal.icon.visible = false; g.add(p.pal.g); }
  // laser settings lying around: a lens in that setting's color
  p.gear = L.gear.map(q => { const m = new THREE.Group(), col = LASER_LOOK[q.laser][0]; m.add(mix([[drum(0.15, 0.15, 0.09, 18), at(0, 0, 0, H), col], [drum(0.19, 0.19, 0.05, 18), at(0, 0, 0, H), 0xf4f6ff], [box(0.06, 0.13, 0.06), at(0, -0.22, 0), 0xe8574f]]), glow(col, 1)); m.position.set(...q.at); g.add(m); return m; });
  if (L.engine) { p.engine = makeEngine(); p.engine.g.position.set(L.engine.at[0], 0, L.engine.at[1]); g.add(p.engine.g); p.pups = L.pups.map(q => { const v = makePup(q.col); g.add(v.g); return v; }); for (const q of L.engine.pads) { const m = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 24), new THREE.MeshBasicMaterial({ color: 0xffc15e })); m.rotation.x = -H; m.position.set(q[0], 0.02, q[1]); g.add(m); } return p; }
  if (L.story) {
    // mirrors on stands, story lamps on pillars, and the storyteller in the Story Room
    p.mirrors = L.story.mirrors.map(q => {
      const m = new THREE.Group(), glass = new THREE.Mesh(new THREE.BoxGeometry(1.08, 1.86, 0.05), new THREE.MeshBasicMaterial({ color: 0xbfe2ff }));
      const shine = mix([-0.22, 0.12].map((x, i) => [box(i ? 0.05 : 0.12, 1.5, 0.056), at(x, 0, 0, 0, 0, -0.32), 0xffffff])); glass.position.y = shine.position.y = 1.45;
      m.add(mix([[box(1.24, 0.09, 0.12), at(0, 2.42, 0), 0xffc15e], [box(1.24, 0.09, 0.12), at(0, 0.48, 0), 0xffc15e], [box(0.09, 2.03, 0.12), at(-0.58, 1.45, 0), 0xffc15e], [box(0.09, 2.03, 0.12), at(0.58, 1.45, 0), 0xffc15e], [drum(0.06, 0.06, 0.4, 10), at(0, 0.26, 0), 0x59407c], [drum(0.32, 0.38, 0.1, 18), at(0, 0.05, 0), q.fixed ? 0x3a3560 : 0x59407c]]), glass, shine);
      m.position.set(q.at[0], 0, q.at[1]); g.add(m); return { m, a: null };
    });
    p.lamps = L.story.lamps.map(q => {
      const m = new THREE.Group(), globe = new THREE.Mesh(ball(0.27, 16), new THREE.MeshBasicMaterial({ color: 0x55679f })), halo = glow(0xffd98a, 2.6), hint = glow(0xffe9a8, 0.7); hint.material.depthTest = false;
      m.add(mix([[drum(0.24, 0.32, 0.12, 16), at(0, 0.06, 0), 0x59407c], [drum(0.07, 0.1, 1.05, 12), at(0, 0.64, 0), 0xffc15e], [drum(0.24, 0.12, 0.12, 16), at(0, 1.2, 0), 0xffc15e], [drum(0.05, 0.2, 0.12, 12), at(0, 1.8, 0), 0xffc15e]]), globe, halo); globe.position.y = halo.position.y = LAMP_Y;
      m.position.set(q.at[0], 0, q.at[1]); const mark = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.48, 24), new THREE.MeshBasicMaterial({ color: 0xffd98a })); mark.rotation.x = -H; mark.position.set(q.stand[0], 0.02, q.stand[1]);
      g.add(m, hint, mark); return { m, globe, halo, hint, mark };   // mark: a ring on the floor to stand in
    });
    const teller = makeBot('pal'), [dx, dz] = L.story.desk; world.remove(teller.g); teller.icon.visible = false; teller.g.position.set(dx, 0.62, dz - 0.1); teller.body.rotation.y = DOWN; teller.g.scale.setScalar(0.92);
    const seat = mix([[box(1.7, 0.6, 0.9), at(0, 0.32, 0), 0xe8574f], [box(0.24, 0.3, 0.9), at(-0.74, 0.76, 0), 0xe8574f], [box(0.24, 0.3, 0.9), at(0.74, 0.76, 0), 0xe8574f], [box(1.7, 1.5, 0.24), at(0, 1.05, -0.5), 0xd2483f]]); seat.position.set(dx, 0, dz);
    const page = mix([[box(0.34, 0.03, 0.42), at(-0.17, 0, 0, 0, 0, -0.2), 0xfff0c4], [box(0.34, 0.03, 0.42), at(0.17, 0, 0, 0, 0, 0.2), 0xfff0c4], [box(0.72, 0.02, 0.46), at(0, -0.05, 0), 0x4f6fc0]]); page.position.set(dx, 1.18, dz + 0.62); page.rotation.x = 0.7;
    p.teller = teller; p.tellerGlow = glow(0xffd98a, 3.4); p.tellerGlow.position.set(dx, 1.5, dz); g.add(teller.g, seat, page, p.tellerGlow); return p;
  }
  // charging station: a glowing core on top and coils on the front
  p.core = new THREE.Mesh(drum(0.34, 0.42, 0.7, 16), new THREE.MeshBasicMaterial({ color: 0x66ffe0 })); p.core.position.set(L.station[0], 2.25, L.station[1]);
  p.coreGlow = glow(0x59ffd0, 2.6); p.coreGlow.position.copy(p.core.position); p.lever = mix([[box(0.12, 0.44, 0.12), at(0, 0.2, 0), 0xf4f6ff], [ball(0.12), at(0, 0.45, 0), 0xe8574f]]);
  p.lever.position.set(L.station[0], 0.85, L.station[1] + 1.1); if (L.book) p.core.scale.set(1, 0.7, 1);
  // the bike shop's power wheel spins on top of its station; the dirt bike waits outside
  if (L.trophy) { p.wheel = mix([[new THREE.TorusGeometry(0.62, 0.08, 8, 26), at(0, 0, 0), 0xffc15e], ...[0, 1, 2, 3].map(i => [box(1.2, 0.05, 0.05), at(0, 0, 0, 0, 0, i * Math.PI / 4), 0xf4f6ff])]); p.wheel.position.set(L.station[0], 2.42, L.station[1]); p.core.scale.set(0.45, 0.5, 0.45); p.core.position.y = p.coreGlow.position.y = 2.42; g.add(p.wheel); }
  if (L.bike) { p.bike = new THREE.Group(); p.bike.add(mix(bikeParts(0xff7a2a)), glow(0xffb84a, 2)); p.bike.children[1].position.y = 0.7; g.add(p.bike); }
  p.bell = new THREE.Group(); p.bell.add(mix([[box(0.5, 0.6, 0.1), at(0, 0, 0), 0x343d78], [ball(0.17, 14), at(0, 0.06, 0.1), 0xe8574f], [box(0.2, 0.09, 0.1), at(0, -0.2, 0.05), 0xffd45e]])); p.bellGlow = glow(0xff7a5c, 1.15); p.bell.add(p.bellGlow); p.bellGlow.position.set(0, 0.06, 0.25);
  p.bell.position.set(...L.bell);
  p.pad = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 24), new THREE.MeshBasicMaterial({ color: 0xffc15e })); p.pad.rotation.x = -H; p.pad.position.set(L.pad[0], 0.02, L.pad[1]);
  // the way out: the agent's scooter by a glowing ring
  p.exit = new THREE.Mesh(new THREE.RingGeometry(L.exit[2] - 0.16, L.exit[2], 32), new THREE.MeshBasicMaterial({ color: 0x66ffd6 })); p.exit.rotation.x = -H; p.exit.position.set(L.exit[0], 0.02, L.exit[1]);
  const sc = mix([[drum(0.2, 0.2, 0.09), at(-0.45, 0.2, 0, H), 0x2a3158], [drum(0.2, 0.2, 0.09), at(0.45, 0.2, 0, H), 0x2a3158], [box(0.8, 0.1, 0.24), at(0, 0.27, 0), 0x3fb7a4], [box(0.4, 0.34, 0.24), at(0.36, 0.5, 0), 0x3fb7a4], [box(0.44, 0.09, 0.26), at(0.36, 0.71, 0), 0xf0c49c], [box(0.08, 0.8, 0.1), at(-0.42, 0.62, 0, 0, 0, -0.16), 0x3fb7a4], [box(0.07, 0.07, 0.6), at(-0.36, 1.04, 0), 0x2a3158], [ball(0.1), at(-0.52, 0.88, 0), 0xffe2a6]]);
  sc.position.set(L.exit[0] + 1.3, 0, L.exit[1] - 0.9); g.add(p.core, p.coreGlow, p.lever, p.bell, p.pad, p.exit, sc);
  return p;
}
function drawProps(dt) {
  const p = props; if (!level.jobs) return;
  const t = clock;
  if (p.key) { p.key.visible = !mission.key; p.key.rotation.y = t * 2; p.key.position.y = level.key[1] + Math.sin(t * 2.4) * 0.05; }
  p.plan.visible = jobs().some(j => j.id === 'photo') && !((level.book || level.trophy || level.helmet) && mission.photo); p.plan.children[1].visible = !mission.photo;
  p.gear.forEach((m, i) => { m.visible = !(gear.got & 1 << i); m.rotation.y = t * 1.8; });
  const mo = gear.mouse; p.mouse.visible = !!mo; if (mo) { p.mouse.position.set(mo.x, Math.abs(Math.sin(t * 14)) * (mo.t > 1.6 ? 0.05 : 0.015), mo.z); p.mouse.rotation.y = mo.yaw + (mo.t > 1.6 ? Math.sin(t * 5) * 0.5 : 0); }
  if (p.pal) { const on = jobs().some(j => j.id === 'robot'); p.pal.g.visible = on; p.pal.g.position.set(pal.x, 0, pal.z); p.pal.body.rotation.y = pal.yaw; p.pal.body.position.y = mission.robot ? Math.abs(Math.sin(t * 6)) * 0.05 : 0; p.pal.screen.material.map = faceTex[mission.robot ? 'patrol' : 'curious']; p.pal.button.material.color.setHex(mission.robot ? 0x66ffe0 : 0xffd45e); }
  p.vest.visible = !mission.vest; p.vest.rotation.y = t * 1.4;
  for (const d of p.doors) { d.u += ((openDoors.has(d.letter) ? 1 : 0) - d.u) * ease(6, dt); if ((level.bike || level.garage) && d.letter === 'X') { d.m.scale.y = 1 - d.u * 0.92; d.m.position.y = ROOM_H * d.u * 0.92; } else d.m.position[d.across ? 'x' : 'z'] = (d.across ? d.x : d.z) + d.u * 0.94 * d.way; }   // a garage door rolls up, the others slide
  if (p.engine) { drawEngine(p, t, dt); return; }
  if (p.mirrors) { drawStory(p, t, dt); return; }
  p.coreGlow.visible = !mission.power; p.core.material.color.setHex(mission.power ? 0x2b3568 : 0x66ffe0); p.coreGlow.material.opacity = 0.55 + 0.2 * Math.sin(t * 2.5); p.pad.material.color.setHex(mission.power ? 0x3a4a86 : 0xffc15e);
  p.lever.rotation.x += ((mission.power ? 2.2 : 0.3) - p.lever.rotation.x) * ease(8, dt);
  if (p.wheel) { p.spin = lerp(p.spin === undefined ? 3 : p.spin, mission.power ? 0 : 3, ease(1.2, dt)); p.wheel.rotation.z -= p.spin * dt; }
  if (p.bike) { p.bike.visible = !ride.on; p.bike.position.set(ride.x, 0, ride.z); p.bike.rotation.y = ride.yaw + Math.PI / 2; }
  p.bellGlow.visible = mission.bell > 0; p.bellGlow.material.opacity = 0.4 + 0.3 * Math.sin(t * 6);   // about one soft pulse a second
  p.exit.visible = mission.power; p.exit.scale.setScalar(1 + 0.04 * Math.sin(t * 3));
}
/* the library: mirrors turn, lamps glow, and a lamp you could hit twinkles in the glass */
function drawStory(p, t, dt) {
  p.mirrors.forEach((v, i) => {
    const m = mirrors[i], go = Math.PI / 2 - m.a * Math.PI / 4; if (v.a === null) v.a = go;
    v.a += Math.atan2(Math.sin(2 * (go - v.a)), Math.cos(2 * (go - v.a))) / 2 * ease(10, dt); v.m.rotation.y = v.a;   // both sides are glass, so half a turn is no turn
  });
  p.lamps.forEach((v, i) => {
    const q = lampsNow.find(k => k.i === i); v.m.visible = !!q; v.hint.visible = !!(q && q.glint); v.mark.visible = !!q && !q.lit; if (!q) return;
    v.globe.material.color.setHex(q.lit ? 0xffe9b0 : 0x55679f); v.halo.visible = q.lit; v.halo.material.opacity = 0.6 + 0.08 * Math.sin(t * 2 + i);
    if (q.glint) { const d = toward(q.glint), h = hitMirror([me.x, me.eye, me.z], d, 60), k = (h ? h.t : 2) - 0.05; v.hint.position.set(me.x + d[0] * k, me.eye + d[1] * k, me.z + d[2] * k); v.hint.scale.setScalar(0.42 + 0.1 * Math.sin(t * 4)); }
  });
  const on = state === 'won'; p.teller.screen.material.map = faceTex[on ? 'patrol' : 'asleep']; p.teller.button.material.color.setHex(on ? 0x66ffe0 : 0x3a4a86); p.tellerGlow.visible = on || mission.power; p.tellerGlow.material.opacity = on ? 0.75 : 0.3 + 0.1 * Math.sin(t * 2.2);
}
/* the fire engine and its pups */
let out_ = 0;                                                            // seconds since you climbed aboard
function drawEngine(p, t, dt) {
  p.engine.g.visible = floorOf(me.z) === floorOf(level.engine.at[1]); const on = mission.engine, z = level.engine.at[1] + out_ * out_ * 0.68;
  p.engine.g.position.set(level.engine.at[0] + (on ? Math.sin(t * 41) * 0.006 : 0), 0, z);
  p.engine.lights.forEach((s, i) => { s.visible = on; s.material.opacity = 0.45 + 0.35 * Math.sin(t * 5 + i * Math.PI); });   // under one soft pulse a second
  p.pups.forEach((v, i) => {
    const q = pups[i]; v.g.visible = !!q && !(q.wait > 0) && floorOf(q.z) === floorOf(me.z); if (!q) return;
    v.g.position.set(q.x, q.y, q.z + (on ? z - level.engine.at[1] : 0)); v.body.rotation.set(0, q.yaw, 0); v.body.position.y = q.up ? Math.abs(Math.sin(t * 7 + i)) * 0.05 : Math.sin(t * 1.6 + i) * 0.008;
    v.screen.material.map = faceTex[q.up ? 'patrol' : 'asleep']; v.tail.rotation.z = q.up ? Math.sin(t * 13 + i) * 0.5 : 0; v.glow.visible = !q.up; v.glow.material.opacity = 0.3 + 0.12 * Math.sin(t * 2.2);
  });
}
// once the round is won you ride in the front seat, out through the garage door
function rollOut(dt) {
  if (state !== 'won' || !level.engine) { out_ = 0; return; }
  out_ += dt; const [x, z] = level.engine.at; me.x += (x - me.x) * ease(9, dt); me.z = lerp(me.z, z + 3.6 + out_ * out_ * 0.68, ease(12, dt)); me.eye += (1.95 - me.eye) * ease(8, dt); me.yaw += wrapPi(DOWN - me.yaw) * ease(8, dt); me.pitch *= 1 - ease(8, dt);
}

/* ---------- show a level; each one is built once and kept ---------- */
const built = {}; let room = null, props = null, clock = 0;
function showLevel(id) {
  if (room) world.remove(room, props.g);
  setLevel(id); if (!built[id]) built[id] = { room: buildLevel(), props: buildProps() };
  room = built[id].room; props = built[id].props; world.add(room, props.g); room.userData.mat.color.setHex(0xffffff);
}

/* ---------- laser pulses, sparks and static balls, all reused ---------- */
const beamGeo = box(1, 1, 1); beamGeo.translate(0, 0, -0.5);
const pool = (n, make) => Array.from({ length: n }, () => { const o = make(); o.visible = false; world.add(o); return o; });
const addMat = c => new THREE.MeshBasicMaterial({ color: c, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
const beams = pool(10, () => new THREE.Mesh(beamGeo, addMat(0x59ffd0))), sparks = pool(12, () => new THREE.Sprite(glowMat(0x7dffe0)));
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
// handlebars, while you ride
const bars = mix([[box(0.62, 0.035, 0.035), at(0, 0, 0), 0x23284e], [box(0.13, 0.055, 0.055), at(-0.3, 0, 0), 0xff7a2a], [box(0.13, 0.055, 0.055), at(0.3, 0, 0), 0xff7a2a], [box(0.2, 0.16, 0.03), at(0, 0.03, -0.05, -0.3), 0xf4f6ff], [box(0.12, 0.03, 0.035), at(0, 0.03, -0.03, -0.3), 0xe8574f]]); hands.add(bars);
// the fire hose nozzle, while you guard the engine
const hoseView = mix([[drum(0.05, 0.075, 0.26, 16), at(0, 0, -0.1, -Math.PI / 2), 0xffd45e], [drum(0.085, 0.085, 0.05, 16), at(0, 0, 0.04, Math.PI / 2), 0xf4f6ff], [drum(0.075, 0.085, 0.5, 16), at(0.02, -0.06, 0.28, Math.PI / 2 - 0.25), 0xe0544a], [box(0.04, 0.16, 0.05), at(0, -0.1, 0), 0x23284e], [ball(0.085), at(0.012, -0.09, 0.1), 0xf0c49c]]); hands.add(hoseView);
const flash = new THREE.Sprite(glowMat(0x7dffe0)); flash.scale.set(0.22, 0.22, 1); hands.add(flash);
let kick = 0, sway = 0, bobX = 0, bobY = 0;

/* ---------- screen size, and sharpness that drops before the speed does ---------- */
let scale = 1, W = 0, H = 0, fov = 69;
function resize() {
  W = innerWidth; H = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, touchOn ? 1.5 : 2) * scale); renderer.setSize(W, H, false);
  cam.aspect = handCam.aspect = W / H; fov = (W < H ? 86 : H < 480 ? 64 : 69) + save.view;
}
addEventListener('resize', resize);

/* ---------- draw one frame ---------- */
const tmp = new THREE.Vector3();
function draw(dt) {
  const zoom = inp.aim && state === 'play' ? gun().zoom || 0.6 : 1, f = fov * zoom + (me.running && state === 'play' ? 5 : 0);   // running widens the view a touch
  cam.fov += (f - cam.fov) * ease(16, dt); cam.updateProjectionMatrix();
  rollOut(dt); cam.position.set(me.x, me.eye, me.z); cam.rotation.set(me.pitch, me.yaw, 0);

  clock += dt; drawProps(dt);
  const here = floorOf(me.z); if (level.floors) for (const m of room.children) if (m.userData.floor !== undefined) m.visible = m.userData.floor === here;   // the other floors can't be seen, so don't draw them
  for (let i = bots.length; i < botView.length; i++) botView[i].g.visible = false;
  bots.forEach((b, i) => {
    const v = viewFor(i, b.type), asleep = b.mood === 'asleep', s = asleep ? clamp(b.sleepT * 2.2, 0, 1) : 0;
    v.g.position.set(b.x, asleep && fun === 'moon' ? Math.min(1.25, b.sleepT * 0.4) + Math.sin(b.sleepT * 1.3 + i) * 0.06 : 0, b.z); v.g.visible = floorOf(b.z) === here; v.shade.visible = Math.hypot(b.x - me.x, b.z - me.z) < 13; v.g.scale.setScalar(Math.min(1, 0.05 + b.age * 1.6) * botSize()); v.body.rotation.set(-0.3 * s, b.yaw, asleep ? 0 : Math.sin(roundT * 9 + i) * 0.012, 'YXZ'); v.body.position.y = -0.05 * s;
    v.body.scale.setScalar(1 + b.flash * 0.06);
    if (b.type === 'hydrant') {                                          // the costume pops up and off when it's found out
      const c = v.g.userData.costume, hid = b.mood === 'hidden'; c.userData.u = hid ? 0 : Math.min(1, (c.userData.u || 0) + dt * 2.5); const u = c.userData.u;
      c.visible = u < 1; c.position.set(0, u * 1.9, 0); c.rotation.set(u * 2.4, b.yaw, 0); c.scale.setScalar(1 - u * 0.6); v.body.visible = !hid; if (hid) { c.scale.set(1 + 0.012 * Math.sin(clock * 5), 1, 1); v.icon.visible = false; v.mood = 'hidden'; return; }
    }
    const mood = b.mood === 'search' ? 'curious' : b.mood;
    if (v.mood !== mood) {
      v.mood = mood; v.screen.material.map = faceTex[b.type === 'husher' && mood === 'patrol' ? 'hush' : mood]; v.button.material.color.setHex(asleep ? 0x3a4a86 : mood === 'chase' ? 0xff7a5c : mood === 'curious' ? 0xffd45e : 0x66ffe0);
      const t = signTex && { curious: signTex.huh, chase: signTex.alert, asleep: signTex.zzz }[mood]; v.icon.visible = !!t; if (t) { v.icon.material.map = t; v.icon.material.needsUpdate = true; }
    }
    const k = 1 + b.flash * 0.5; v.mesh.material.color.setRGB(k, k, k);
    v.icon.position.set(0, 1.92 + (asleep ? Math.sin(b.sleepT * 1.6) * 0.07 : 0), 0);
  });
  ballView.forEach((m, i) => { const p = balls[i]; m.visible = !!p; if (p) { m.position.set(p.x, p.y, p.z); m.rotation.set(p.t * 9, p.t * 7, 0); } });
  drawWater(dt); drawPaint();
  for (const b of beams) if (b.visible) { b.userData.t += dt; const u = 1 - b.userData.t / 0.15; if (u <= 0) b.visible = false; else { b.material.opacity = u; b.scale.x = b.scale.y = (0.008 + 0.014 * u) * b.userData.wide; } }
  for (const s of sparks) if (s.visible) { s.userData.t += dt; const u = s.userData.t / 0.28; if (u >= 1) s.visible = false; else { s.scale.setScalar(s.userData.size * (0.5 + u)); s.material.opacity = 1 - u; } }

  // the gadget sways a little with steps and turns, and hops when it pulses
  kick = Math.max(0, kick - dt * 6); const v = Math.hypot(me.vx, me.vz) / 4.2; sway += v * dt * 9;
  bobX = Math.sin(sway) * 0.008 * v; bobY = -Math.abs(Math.cos(sway)) * 0.011 * v;
  // when the store is saved, its lights go down for the night
  if (room) { const w = state === 'won' && level.jobs ? level.engine ? 0.8 : 0.38 : 1, c = room.userData.mat.color; const q = c.r + (w - c.r) * ease(2.2, dt); c.setRGB(q, q, lerp(1, q, 0.8)); }
  const hand = save.lefty ? -1 : 1, narrow = Math.min(1, W / H), in_ = inp.aim ? 0.35 : 1;
  gadget.position.set(hand * (0.23 * in_ * (0.5 + 0.5 * narrow)) + bobX, (inp.aim ? -0.25 : -0.2) + bobY + kick * 0.01, -0.62 + kick * 0.04); gadget.scale.set(hand * 0.62, 0.62, 0.62);
  gadget.rotation.set(0.07 + kick * 0.08, hand * 0.1 * in_, 0);
  flash.position.set(gadget.position.x - hand * 0.015, gadget.position.y + 0.012, gadget.position.z - 0.17); flash.material.opacity = kick * 0.75; flash.visible = kick > 0.02;
  hoseView.visible = gear.now === 'hose'; gadget.visible = !hoseView.visible && !(state === 'won' && level.engine); if (hoseView.visible) { hoseView.position.copy(gadget.position); hoseView.scale.copy(gadget.scale); hoseView.rotation.set(0.05, hand * 0.08, 0); }
  gadget.userData.lens.material.color.setHex(me.hot ? 0xff7a5c : me.heat > 0.75 ? 0xff9a5c : LASER_LOOK[gear.now][0]);
  bars.visible = ride.on; if (ride.on) { bars.position.set(0, -0.31 + Math.sin(clock * 38) * 0.0015, -0.72); bars.rotation.z = clamp(-inp.mx * 0.12, -0.12, 0.12); }
  handCam.updateProjectionMatrix();

  renderer.info.reset(); renderer.clear(); renderer.render(world, cam);
  if (state === 'play' || state === 'pause') { renderer.clearDepth(); renderer.render(hands, handCam); }
}
renderer.info.autoReset = false;
// water from the hose: a stream of blobs that arcs a little and splashes where it lands
const drops = pool(14, () => new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 0), new THREE.MeshBasicMaterial({ color: 0xa8e4ff, transparent: true, opacity: 0.85 })));
let nextDrop = 0;
function showWater(o) {
  const hand = save.lefty ? -1 : 1, d = drops[nextDrop++ % drops.length];
  tmp.set(hand * 0.2, -0.2, -0.8).applyEuler(cam.rotation); d.userData = { t: 0, a: [me.x + tmp.x, me.eye + tmp.y, me.z + tmp.z], b: [o.x, o.y, o.z], hit: o.hit }; d.visible = true;
}
function drawWater(dt) {
  for (const d of drops) if (d.visible) {
    const q = d.userData, l = Math.hypot(q.b[0] - q.a[0], q.b[2] - q.a[2]); q.t += dt * 16 / Math.max(1, l);
    if (q.t >= 1) { d.visible = false; spark(...q.b, q.hit ? 0.8 : 0.45, 0x8fdcff); continue; }
    d.position.set(lerp(q.a[0], q.b[0], q.t), lerp(q.a[1], q.b[1], q.t) + Math.sin(q.t * Math.PI) * 0.12, lerp(q.a[2], q.b[2], q.t)); d.scale.setScalar(0.7 + q.t * 1.3); d.rotation.set(q.t * 9, q.t * 5, 0);
  }
}

/* paint trails: one pool of flat blobs, used again and again, so a painted room costs a single draw call */
const PAINT = [0xff5d8f, 0xffc53d, 0x59ffd0, 0x7aa5ff, 0xb48cff, 0xff8a4a, 0x9be35a], BLOBS = 420;
const paint = { mesh: null, next: 0, t: 0, was: new Map(), m: new THREE.Matrix4(), c: new THREE.Color() };
function blob(x, y, z, nx, ny, nz, size, col) {
  if (!paint.mesh) {
    const g = new THREE.CircleGeometry(1, 14), p = g.attributes.position;
    for (let i = 1; i < p.count; i++) { const k = 0.82 + 0.3 * Math.abs(Math.sin(((i - 1) % 14) * 2.3)); p.setXY(i, p.getX(i) * k, p.getY(i) * k); }   // a bit splashy
    paint.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), BLOBS);
    paint.mesh.setColorAt(0, paint.c); paint.mesh.count = 0;            // three.js sizes the color list by the count at this moment, so ask before zeroing it
    paint.mesh.frustumCulled = false; world.add(paint.mesh);
  }
  const i = paint.next++ % BLOBS, up = 0.012 + (i % 40) * 0.0003;       // each a hair above the last, so they never flicker
  paint.m.lookAt(tmp.set(nx, ny, nz), new THREE.Vector3(), new THREE.Vector3(ny ? 1 : 0, ny ? 0 : 1, 0)); paint.m.scale(tmp.set(size, size * (0.8 + (i % 5) * 0.08), 1)); paint.m.setPosition(x + nx * up, y + ny * up, z + nz * up);
  paint.mesh.setMatrixAt(i, paint.m); paint.mesh.setColorAt(i, paint.c.setHex(col)); paint.mesh.count = Math.min(BLOBS, paint.next);
  paint.mesh.instanceMatrix.needsUpdate = paint.mesh.instanceColor.needsUpdate = true;
}
// where a pulse landed: work out which way that surface faces, and splat it
function splat(o) {
  if (fun !== 'paint' || o.hit || o.far) return;
  const top = TALL[cellAt(Math.floor(o.x), Math.floor(o.z))] || 0, ex = Math.abs(o.x - Math.round(o.x)), ez = Math.abs(o.z - Math.round(o.z));
  const n = o.y < 0.04 ? [0, 1, 0] : o.y > ROOM_H - 0.04 ? [0, -1, 0] : top && Math.abs(o.y - top) < 0.03 && me.eye > top ? [0, 1, 0] : ex < ez ? [Math.sign(me.x - o.x) || 1, 0, 0] : [0, 0, Math.sign(me.z - o.z) || 1];
  blob(o.x, o.y, o.z, ...n, 0.1 + (paint.next % 4) * 0.035, PAINT[(paint.next * 3) % PAINT.length]);
}
// everyone who walks leaves a trail in their own color
function drawPaint() {
  if (roundT < paint.t || fun !== 'paint') { paint.next = 0; paint.was.clear(); if (paint.mesh) paint.mesh.count = 0; }
  paint.t = roundT; if (fun !== 'paint' || state !== 'play') return;
  const drop = (id, o, col) => {
    const q = paint.was.get(id); if (q && Math.hypot(o.x - q[0], o.z - q[1]) < 0.5) return;
    paint.was.set(id, [o.x, o.z]); if (q) blob(o.x, 0.012, o.z, 0, 1, 0, 0.13, col);
  };
  if (!me.trip) drop('me', me, PAINT[2]);
  bots.forEach((b, i) => { if (b.mood !== 'asleep' && b.mood !== 'hidden') drop(i, b, PAINT[(i * 2) % 7]); });
}

// after a mirror: the same beam, from the glass to wherever it went next
function showBounce(o) {
  const look = LASER_LOOK[o.id], b = beams[nextBeam++ % beams.length]; spark(o.x, o.y, o.z, o.hit ? 0.7 : 0.3, look[0]);
  b.position.set(...o.from); const l = Math.hypot(o.x - o.from[0], o.y - o.from[1], o.z - o.from[2]); b.lookAt(2 * o.from[0] - o.x, 2 * o.from[1] - o.y, 2 * o.from[2] - o.z); b.scale.set(0.03, 0.03, l);
  b.userData.t = 0; b.userData.wide = look[1]; b.visible = true; b.material.opacity = 1; b.material.color.setHex(look[0]);
}
// a pulse just fired: show it leaving the gadget's lens
function showPulse(o) {
  if (o.id === 'hose') showWater(o);
  else spark(o.x, o.y, o.z, o.hit ? 0.7 : 0.3, LASER_LOOK[o.id][0]);
  if (o.first && o.id !== 'hose') kick = 1;
  splat(o); const look = LASER_LOOK[o.id];
  // the gadget is drawn with its own lens, so a wider view needs the beam to start farther out
  const b = beams[nextBeam++ % beams.length], hand = save.lefty ? -1 : 1, wide = Math.tan(cam.fov * RAD / 2) / Math.tan(59 * RAD / 2);
  tmp.set(hand * (inp.aim ? 0.09 : 0.24 * (0.5 + 0.5 * Math.min(1, W / H))), -0.2, -0.95); tmp.x *= wide; tmp.y *= wide; tmp.applyEuler(cam.rotation); b.position.set(me.x + tmp.x, me.eye + tmp.y, me.z + tmp.z);
  tmp.set(o.x, o.y, o.z); const l = b.position.distanceTo(tmp); b.lookAt(2 * b.position.x - o.x, 2 * b.position.y - o.y, 2 * b.position.z - o.z); b.scale.set(0.03, 0.03, l);
  b.userData.t = 0; b.userData.wide = look[1]; b.visible = true; b.material.opacity = 1; b.material.color.setHex(look[0]);
}
