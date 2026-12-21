#!/usr/bin/env python3
"""Checks for the feel test. Builds the game, then plays it in headless Chrome.

    pip install playwright pillow
    python3 tests/run.py [name ...]        names: rules aim keys touch mouse layout speed

The game clock is stepped by hand, so results don't depend on this computer's speed.
"""
import os, pathlib, subprocess, sys
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / "dist" / "operation-bot-nap.html").as_uri()
CHROME = os.environ.get("CHROME", "/opt/pw-browsers/chromium")
ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
results = []


def check(name, ok, note=""):
    results.append(bool(ok))
    print(("PASS  " if ok else "FAIL  ") + name + (f"  [{note}]" if note != "" else ""), flush=True)


# small helpers that live in the page: step the clock, park bots, face a point
HELP = """
window.run = (sec, fps = 60, each) => { for (let i = 0, n = Math.round(sec * fps); i < n && state === 'play'; i++) { if (each) each(i); step(1 / fps); } fx.length = 0; };
window.fresh = () => { startRound(false); loopOn = false; };
// clear stage: the agent stands mid-room looking up the map, and only the listed bots are awake
window.park = list => { me.x = 10.5; me.z = 14.5; me.yaw = me.pitch = 0; bots.forEach((b, i) => { const p = list[i]; if (p) { b.x = p[0]; b.z = p[1]; b.loop = [[p[0], p[1]]]; b.type = 'lookout'; b.leg = 0; b.hp = 3; b.mood = 'patrol'; b.seen = 0; } else b.mood = 'asleep'; }); };
window.face = (x, y, z) => { me.yaw = Math.atan2(-(x - me.x), -(z - me.z)); me.pitch = Math.atan2(y - me.eye, Math.hypot(x - me.x, z - me.z)); };
window.offBy = (x, z) => Math.abs(wrapPi(Math.atan2(-(x - me.x), -(z - me.z)) - me.yaw)) / RAD;
"""


def open_page(browser, w=1366, h=768, touch=False, init="", **kw):
    ctx = browser.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch, **kw)
    pg = ctx.new_page()
    pg.errors, pg.net = [], []
    pg.on("pageerror", lambda e: pg.errors.append(str(e)))
    pg.on("console", lambda m: pg.errors.append(m.text) if m.type == "error" else None)
    pg.on("request", lambda r: pg.net.append(r.url) if r.url.startswith("http") else None)
    if init:
        pg.add_init_script(init)
    pg.goto(URL)
    pg.wait_for_function("signTex !== null")
    pg.evaluate("() => { loopOn = false; " + HELP + " }")
    return pg


def t_rules(b):
    p = open_page(b)
    check("opens offline with no errors", not p.errors and not p.net, p.errors or p.net or "")
    pulses = p.evaluate("""() => [30, 60, 144].map(f => { fresh(); park([]); bots[0].mood = 'patrol'; bots[0].x = 17.5; bots[0].z = 8.5; me.x = me.z = 1.6;
        keys.add('Space'); let hot = 0; run(7, f, () => { if (me.hot && !hot) hot = roundT; }); keys.clear(); return [stats.pulses, +hot.toFixed(1)]; })""")
    check("laser rate and overheating match at 30, 60 and 144 fps", max(x[0] for x in pulses) - min(x[0] for x in pulses) <= 1 and all(3 < x[1] < 6 for x in pulses), pulses)
    check("a cooled laser works again", p.evaluate("() => { fresh(); park([[17.5, 8.5]]); me.hot = true; me.heat = 1; run(2.5); const n = stats.pulses; inp.tap = 1; run(.1); return !me.hot && stats.pulses === n + 1; }"))
    check("three body hits put a bot to sleep", p.evaluate("() => { fresh(); park([[10.5, 9.5], [17.5, 8.5]]); save.assist = 0; const n = []; for (let i = 0; i < 3; i++) { bots[0].x = 10.5; bots[0].z = 9.5; face(10.5, .75, 9.5); me.wait = 0; inp.tap = 1; run(.02); n.push(bots[0].mood); } save.assist = 100; return n[1] !== 'asleep' && n[2] === 'asleep'; }"))
    check("one hit on the power button does it", p.evaluate("() => { fresh(); park([[10.5, 9.5], [17.5, 8.5]]); face(10.5, BUTTON_Y, 9.5); inp.tap = 1; run(.02); return bots[0].mood === 'asleep'; }"))
    check("pulses stop at walls", p.evaluate("() => { fresh(); park([[17.5, 8.5]]); me.x = 10.5; me.z = 8.5; face(17.5, .8, 8.5); inp.tap = 1; run(.02); return stats.pulses === 1 && stats.hits === 0; }"))
    hide = p.evaluate("""() => [false, true].map(s => { fresh(); park([[8.9, 8.5]]); bots[0].home = Math.PI; bots[0].yaw = Math.PI; me.x = 8.5; me.z = 13.6;
        run(4, 60, () => { inp.sneak = s; bots[0].yaw = Math.PI; bots[0].home = Math.PI - Math.sin(roundT * .55) * 1.5; }); return bots[0].mood; })""")
    check("sneaking behind a crate hides you, standing doesn't", hide[0] == "chase" and hide[1] == "patrol", hide)
    walls = p.evaluate("""() => { fresh(); let bad = 0; for (let i = 0; i < 400; i++) { me.energy = 100; const k = ['KeyW','KeyA','KeyS','KeyD']; keys.clear(); keys.add(k[Math.random() * 4 | 0]); keys.add(k[Math.random() * 4 | 0]); me.yaw = Math.random() * 6; run(.4, 10);
        for (const o of [me, ...bots]) if (solidAt(Math.floor(o.x), Math.floor(o.z)) || !isFinite(o.x + o.z)) bad++; } keys.clear(); return [bad, state]; }""")
    check("nobody ends up inside a wall in 160 s of random running at 10 fps", walls == [0, "play"], walls)
    out = p.evaluate("() => { fresh(); park([[10.5, 9.5]]); run(60, 60, () => { if (bots[0].mood === 'patrol') bots[0].home = Math.PI; }); return [state, stats.tagged, +roundT.toFixed(1)]; }")
    check("standing still gets you tagged out, but not quickly", out[0] == "out" and out[2] > 12, out)
    seen = p.evaluate("() => { fresh(); const a = bots.some(b => canSee(me.x, me.eye, me.z, b.x, .8, b.z)); run(3); return [a, bots.map(b => b.mood).join()]; }")
    check("no bot can see the starting spot right away", seen == [False, "patrol,patrol,patrol"], seen)
    check("no errors while playing", not p.errors, p.errors or "")


def t_aim(b):
    p = open_page(b)
    r = p.evaluate("""() => { fresh(); const o = {};
      const pick = (src, off, aimOn) => { inp.src = src; inp.aim = !!aimOn; aim.target = null; aim.keep = 0; face(10.5, .8, 6.5); me.yaw += off * RAD; pickTarget(.016); return !!aim.target; };
      park([[10.5, 6.5]]); o.wide = [pick('touch', 11), pick('keys', 13), pick('mouse', 11), pick('mouse', 3.5), pick('touch', 20), pick('touch', 8, true)]; inp.aim = false;
      park([[10.5, 6.5], [12.3, 6.5]]); inp.src = 'touch'; aim.target = null; face(12.3, .8, 6.5); me.yaw += 3 * RAD; pickTarget(.016); o.nearest = bots.indexOf(aim.target);
      park([[17.5, 8.5]]); me.x = 10.5; me.z = 8.5; face(17.5, .8, 8.5); pickTarget(.016); o.wall = aim.target;
      const pull = (src, f, busy) => { fresh(); park([[10.5, 6.5]]); inp.src = src; face(10.5, .8, 6.5); me.yaw += 8 * RAD; const y = me.yaw; if (busy) keys.add('Space'); me.hot = true; me.heat = 1; for (let i = 0; i < f * .4; i++) { me.heat = 1; readInput(1 / f); pickTarget(1 / f); turnView(1 / f); } keys.clear(); return +(Math.abs(me.yaw - y) / RAD).toFixed(2); };
      o.pull = [pull('touch', 30, 1), pull('touch', 60, 1), pull('touch', 120, 1)]; o.idle = pull('touch', 60, 0); o.mouse = pull('mouse', 60, 1);
      const shot = src => { fresh(); park([[10.5, 6.5], [17.5, 8.5]]); inp.src = src; face(10.5, .8, 6.5); me.yaw += 7 * RAD; inp.tap = 1; run(.016); return stats.hits; };
      o.shot = [shot('touch'), shot('keys'), shot('mouse')];
      save.assist = 0; o.off = [shot('touch'), pull('touch', 60, 1)]; save.assist = 100; return o; }""")
    check("the circle is wide for thumbs and keys, narrow for a mouse", r["wide"] == [True, True, False, True, False, False], r["wide"])
    check("it picks the bot nearest the crosshair", r["nearest"] == 1)
    check("it never locks on through a wall", r["wall"] is None)
    check("the pull is the same at 30, 60 and 120 fps", max(r["pull"]) - min(r["pull"]) < 0.35 and min(r["pull"]) > 2, r["pull"])
    check("the view never moves by itself when you do nothing", r["idle"] == 0, r["idle"])
    check("a mouse is never pulled", r["mouse"] == 0)
    check("near misses count with thumbs and keys, not with a mouse", r["shot"] == [1, 1, 0], r["shot"])
    check("auto-aim can be turned off", r["off"] == [0, 0], r["off"])


# A stand-in player that may only press keys. It reads the map to walk, then turns and zaps.
KEY_PLAYER = """() => { fresh(); const down = new Set();
  const key = (c, on) => { if (down.has(c) === on) return; on ? down.add(c) : down.delete(c); dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: c, bubbles: true, cancelable: true })); };
  let n = 0;
  while (state === 'play' && roundT < 120) {
    if (n++ % 6 === 0) {                                      // decides ten times a second, like a person would at best
      const awake = bots.filter(b => b.mood !== 'asleep').sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
      const t = awake.find(b => canSee(me.x, me.eye, me.z, b.x, .8, b.z)), g = t || awake[0];
      let gx = g.x, gz = g.z; if (!t) { const path = findPath(me.x, me.z, g.x, g.z); [gx, gz] = path[Math.min(1, path.length - 1)] || [gx, gz]; }
      const e = wrapPi(Math.atan2(-(gx - me.x), -(gz - me.z)) - me.yaw) / RAD, tol = t ? 7 : 12;
      key('ArrowLeft', e > tol); key('ArrowRight', e < -tol);
      key('ArrowUp', !t && Math.abs(e) < 40); key('Space', !!t && Math.abs(e) < 12 && me.heat < .85);
      key('KeyD', !!t && Math.floor(roundT) % 2 === 0); key('KeyA', !!t && Math.floor(roundT) % 2 === 1);
    }
    step(1 / 60); fx.length = 0;
  }
  for (const c of [...down]) key(c, false);
  return { state, time: +roundT.toFixed(1), energy: me.energy, hits: stats.hits, pulses: stats.pulses, used: inp.used, src: inp.src }; }"""


def t_keys(b):
    p = open_page(b)
    p.keyboard.press("Enter")
    check("Enter starts, with no mouse", p.evaluate("state") == "play")
    r = p.evaluate(KEY_PLAYER)
    check("a whole round can be won with keys alone", r["state"] == "won" and not r["used"]["mouse"] and not r["used"]["touch"], r)
    p.wait_for_function("!document.getElementById('card').hidden")
    check("results name the right controls", "keyboard only" in p.inner_text("#results"))
    p.keyboard.press("Enter")
    check("Enter plays again", p.evaluate("state") == "play")
    p.evaluate("() => { loopOn = false; park([[17.5, 8.5]]); }")
    y = p.evaluate("() => me.yaw"); p.keyboard.down("ArrowLeft"); p.evaluate("() => run(.05)"); p.keyboard.up("ArrowLeft"); p.evaluate("() => run(.4)"); tap = p.evaluate("() => me.yaw") - y
    y = p.evaluate("() => me.yaw"); p.keyboard.down("ArrowLeft"); p.evaluate("() => run(1)"); p.keyboard.up("ArrowLeft"); hold = p.evaluate("() => me.yaw") - y
    check("a tap turns a little, a hold turns fast", 0.8 < tap * 57.3 < 3 and 75 < hold * 57.3 < 115, f"{tap * 57.3:.1f} and {hold * 57.3:.0f} degrees")
    jerk = p.evaluate("""() => [30, 60].map(f => { fresh(); park([[17.5, 8.5], [10.5, 6.5]]); me.yaw = 1.2; let v = 0, y = me.yaw, worst = 0; keys.add('ArrowRight'); inp.src = 'keys';
        run(1.2, f, i => { if (i === Math.round(f * .75)) keys.clear(); const n = wrapPi(me.yaw - y) * f / RAD; y = me.yaw; if (i) worst = Math.max(worst, Math.abs(n - v) * f / 60); v = n; }); keys.clear(); return +worst.toFixed(1); })""")
    check("arrow turning never lurches, even crossing a bot", max(jerk) < 32, f"biggest speed change per 1/60 s: {jerk} degrees/s")
    pit = p.evaluate("() => { me.pitch = 0; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' })); dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp' })); const z = me.z; run(.5); const r = [me.pitch > .1, Math.abs(me.z - z) < .05]; releaseAll(); return r; }")
    check("holding F, the arrows move the aim and feet stay put", pit == [True, True], pit)
    p.keyboard.down("KeyW"); p.evaluate("() => dispatchEvent(new Event('blur'))")
    check("losing focus lets go of keys and pauses", p.evaluate("() => keys.size === 0 && state === 'pause'")); p.keyboard.up("KeyW")
    p.keyboard.press("p"); check("P pauses and unpauses", p.evaluate("state") == "play")
    check("no errors", not p.errors, p.errors or "")


def t_touch(b):
    p = open_page(b, 844, 390, True)
    p.tap("#go"); p.evaluate("() => { loopOn = false; park([[17.5, 8.5]]); }")
    cdp = p.context.new_cdp_session(p)
    pts = {}
    def send(kind): cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in pts.items()]})
    def down(i, x, y): pts[i] = (x, y); send("touchStart")
    def move(i, x, y): pts[i] = (x, y); send("touchMove")
    def up(i):                                                            # lists only the finger that lifted
        x, y = pts.pop(i); cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": [{"x": x, "y": y, "id": i}]})
    z = p.evaluate("me.z"); down(1, 150, 260); move(1, 150, 200); p.evaluate("() => run(.4)")
    check("left thumb walks", z - p.evaluate("me.z") > 0.8)
    drift = p.evaluate("me.yaw"); move(1, 158, 200); p.evaluate("() => run(.3)")
    check("a slightly crooked thumb still walks straight", abs(p.evaluate("me.yaw") - drift) < 0.01)
    move(1, 204, 260); p.evaluate("() => { me.x = 10.5; me.z = 12; run(1); }"); spun = (drift - p.evaluate("me.yaw")) * 57.3
    check("left thumb turns on the spot, no swiping", 110 < spun < 170 and p.evaluate("Math.hypot(me.vx, me.vz)") < 0.05, f"{spun:.0f} degrees in 1 s")
    up(1); down(1, 150, 260); move(1, 150, 200); p.evaluate("() => { run(.3); me.yaw = 0; }")                # thumb down fresh, walking straight
    y = p.evaluate("me.yaw"); down(2, 520, 180); move(2, 580, 180); p.evaluate("() => run(.05)")
    check("right thumb looks while the left one walks", p.evaluate("me.yaw") < y - 0.1 and p.evaluate("T.mz") > 0.8)
    box = p.evaluate("() => { const r = $('bFire').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }")
    n = p.evaluate("stats.pulses"); down(3, *box); p.evaluate("() => run(.6)")
    three = p.evaluate("() => [stats.pulses, T.mz > .8, !!T.look, !!T.fire]")
    check("three fingers at once: walk, look and zap", three[0] - n >= 2 and three[1:] == [True, True, True], three)
    up(2); y = p.evaluate("me.yaw"); move(3, box[0] - 50, box[1]); p.evaluate("() => run(.05)")
    check("sliding on Zap turns the view too", p.evaluate("me.yaw") > y + 0.05)
    up(3); up(1); check("letting go stops everything", p.evaluate("() => { readInput(.016); return !inp.fire && inp.mx === 0 && inp.mz === 0; }"))
    slow, fast = p.evaluate("""() => [400, 80].map(ms => { inp.lookX = 0; const l = { x: 0, y: 0, t: 0 }; for (let i = 1; i <= 8; i++) lookDrag(l, { clientX: i * 25, clientY: 0, timeStamp: ms * i / 8 }); const v = inp.lookX / RAD; inp.lookX = inp.lookY = 0; return Math.round(v); })""")
    check("a quick flick turns much further than a slow drag", 55 < slow < 110 and fast > 150, f"{slow} and {fast} degrees over 200 px")
    p.tap("#bAim"); a = p.evaluate("() => { readInput(.016); return inp.aim; }"); p.tap("#bAim"); a2 = p.evaluate("() => { readInput(.016); return inp.aim; }")
    check("Aim switches on with a tap and off with another", a and not a2)
    p.tap("#bSneak"); check("Sneak works", p.evaluate("inp.sneak"))
    p.tap("#bPause"); check("Pause works", p.evaluate("state") == "pause")
    check("no errors", not p.errors, p.errors or "")
    # the same round, played by drags instead of keys
    r = p.evaluate("""() => { fresh(); let n = 0; inp.src = 'touch'; inp.used.touch = true; save.stick = 'slide'; T.stick = 9;
      while (state === 'play' && roundT < 120) { if (n++ % 6 === 0) {
          const awake = bots.filter(b => b.mood !== 'asleep').sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
          const t = awake.find(b => canSee(me.x, me.eye, me.z, b.x, .8, b.z)), g = t || awake[0]; let gx = g.x, gz = g.z;
          if (!t) { const q = findPath(me.x, me.z, g.x, g.z); [gx, gz] = q[Math.min(1, q.length - 1)] || [gx, gz]; }
          const e = wrapPi(Math.atan2(-(gx - me.x), -(gz - me.z)) - me.yaw) / RAD + (Math.random() - .5) * 12;       // a thumb is never exact
          const px = clamp(-e / .32, -60, 60) * .7; lookDrag({ x: 0, y: 0, t: 0 }, { clientX: px, clientY: 0, timeStamp: 100 });
          T.mz = t ? 0 : Math.abs(e) < 50 ? 1 : 0; T.mx = t ? (Math.floor(roundT) % 2 ? .8 : -.8) : 0; T.fire = t && Math.abs(e) < 14 && me.heat < .85 ? { id: 9 } : null; }
        step(1 / 60); fx.length = 0; } touchReset(); save.stick = 'turn'; return [state, +roundT.toFixed(1), me.energy, stats.hits + '/' + stats.pulses]; }""")
    check("a shaky-thumbed player can win a round", r[0] == "won", r)
    r = p.evaluate("""() => { fresh(); let n = 0; T.stick = 9;
      while (state === 'play' && roundT < 120) { if (n++ % 9 === 0) {
          const awake = bots.filter(b => b.mood !== 'asleep').sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
          const t = awake.find(b => canSee(me.x, me.eye, me.z, b.x, .8, b.z)), g = t || awake[0]; let gx = g.x, gz = g.z;
          if (!t) { const q = findPath(me.x, me.z, g.x, g.z); [gx, gz] = q[Math.min(1, q.length - 1)] || [gx, gz]; }
          const e = wrapPi(Math.atan2(-(gx - me.x), -(gz - me.z)) - me.yaw) / RAD;
          T.mx = clamp(-e / 45, -1, 1) + (Math.random() - .5) * .3; T.mz = t || Math.abs(e) > 50 ? 0 : .9; T.fire = t && Math.abs(e) < 16 && me.heat < .85 ? { id: 8 } : null; }
        step(1 / 60); fx.length = 0; } touchReset(); return [state, +roundT.toFixed(1), me.energy, stats.hits + '/' + stats.pulses]; }""")
    check("a round can be won with just the left thumb and Zap", r[0] == "won", r)
    check("a keyboard on a touch device clears the thumb buttons", p.evaluate("() => { fresh(); setTouchUi(true); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); const r = !touchOn; releaseAll(); return r; }"))


def t_mouse(b):
    p = open_page(b)
    p.click("#go"); p.wait_for_timeout(400); p.evaluate("() => { loopOn = false; park([[17.5, 8.5]]); }")
    check("Start captures the mouse", p.evaluate("locked()"))
    y = p.evaluate("me.yaw"); p.mouse.move(700, 400); p.mouse.move(760, 400); p.evaluate("() => run(.03)")
    check("moving the mouse looks around", p.evaluate("me.yaw") != y and p.evaluate("inp.src") == "mouse")
    p.mouse.down(); p.evaluate("() => run(.6)"); n = p.evaluate("stats.pulses"); p.mouse.up()
    check("holding the button keeps zapping", n >= 2, n)
    p.mouse.down(button="right"); a = p.evaluate("() => { readInput(.016); return inp.aim; }"); p.mouse.up(button="right")
    check("right button aims", a and not p.evaluate("() => { readInput(.016); return inp.aim; }"))
    p.evaluate("() => document.exitPointerLock()"); p.wait_for_timeout(300)
    check("Esc (mouse let go) pauses", p.evaluate("state") == "pause")
    check("no errors", not p.errors, p.errors or "")
    q = open_page(b, init="Element.prototype.requestPointerLock = () => Promise.reject(new DOMException('no', 'SecurityError'))")
    q.click("#go"); q.wait_for_timeout(200); q.evaluate("() => { loopOn = false; park([[17.5, 8.5]]); }")
    y = q.evaluate("me.yaw"); q.mouse.move(700, 400); q.mouse.down(); q.mouse.move(800, 400); q.evaluate("() => run(.03)"); turned = abs(q.evaluate("me.yaw") - y); q.mouse.up()
    n = q.evaluate("stats.pulses"); q.mouse.click(700, 400); q.evaluate("() => run(.05)")
    check("if capture is refused, dragging looks and a click zaps", turned > 0.2 and n == 0 and q.evaluate("stats.pulses") == 1, [round(turned, 2), n])
    check("no errors when refused", not q.errors, q.errors or "")


OVERLAP = """() => { const ids = ['tl', 'tc', 'foot', ...(touchOn ? ['bFire', 'bAim', 'bSneak', 'bPause'] : [])], R = ids.map(i => [i, $(i).getBoundingClientRect()]), bad = [];
  R.forEach(([i, a], k) => { if (a.left < 0 || a.top < 0 || a.right > innerWidth + .5 || a.bottom > innerHeight + .5) bad.push(i + ' off screen'); for (const [j, c] of R.slice(k + 1)) if (a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom) bad.push(i + '/' + j); }); return bad; }"""


def t_layout(b):
    for name, w, h, touch in [("small phone", 667, 375, 1), ("phone", 844, 390, 1), ("phone upright", 390, 844, 1), ("small phone upright", 375, 667, 1), ("tablet", 1180, 820, 1), ("tablet upright", 820, 1180, 1), ("Chromebook", 1366, 768, 0), ("small window", 1024, 600, 0)]:
        p = open_page(b, w, h, bool(touch))
        wide = p.evaluate("() => { $('settings').open = true; return $('card').scrollWidth <= innerWidth && $('go').getBoundingClientRect().bottom < innerHeight; }")
        bad = []
        for lefty in (False, True):
            p.evaluate("l => { save.lefty = l; applyCtl(); fresh(); me.energy = 100; aim.target = null; inp.sneak = true; draw(.016); hud(.016); $('fps').textContent = '60 fps'; }", lefty)
            bad += p.evaluate(OVERLAP)
        check(f"{name} {w}x{h}: nothing overlaps, Start is visible", wide and not bad and p.evaluate("touchOn") == bool(touch), bad or "")
        p.context.close()


def t_speed(b):
    p = open_page(b)
    r = p.evaluate("""() => { fresh(); let calls = 0, tris = 0; for (let i = 0; i < 60; i++) { me.x = 1.6 + Math.random() * 18.8; me.z = 1.6 + Math.random() * 12.8; me.yaw = Math.random() * 6; for (let k = 0; k < 8; k++) balls[k] = { x: 5 + k, y: 1, z: 5, vx: 0, vy: 0, vz: 0, t: 0 }; showPulse({ x: 5, y: 1, z: 5, hit: 1 }); draw(.016); calls = Math.max(calls, renderer.info.render.calls); tris = Math.max(tris, renderer.info.render.triangles); }
      fresh(); park([[10.5, 6.5], [11.5, 4.5], [7.5, 9.5]]); const t = performance.now(); for (let i = 0; i < 1800; i++) { me.energy = 100; update(1 / 60); fx.length = 0; } return [calls, tris, +((performance.now() - t) / 1800).toFixed(3)]; }""")
    kb = (ROOT / "dist" / "operation-bot-nap.html").stat().st_size / 1024
    check("under 120 draw calls and 80,000 triangles", r[0] < 120 and r[1] < 80000, f"{r[0]} calls, {r[1]} triangles")
    check("game rules take under 1 ms a frame", r[2] < 1, f"{r[2]} ms")
    check("offline file under 1.2 MB", kb < 1200, f"{kb:.0f} KB")


TESTS = {k[2:]: v for k, v in list(globals().items()) if k.startswith("t_")}
if __name__ == "__main__":
    subprocess.run([sys.executable, str(ROOT / "src" / "build.py")], check=True)
    with sync_playwright() as pw:
        br = pw.chromium.launch(executable_path=CHROME if os.path.exists(CHROME) else None, args=ARGS)
        for n in sys.argv[1:] or TESTS:
            print(f"\n{n}")
            try:
                TESTS[n](br)
            except Exception as e:                                       # a crash is a failure, not a reason to skip the rest
                check(f"{n} ran to the end", False, str(e)[:400])
        br.close()
    print(f"\n{sum(results)}/{len(results)} passed")
    sys.exit(0 if all(results) else 1)
