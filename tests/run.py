#!/usr/bin/env python3
"""Checks for the feel test. Builds the game, then plays it in headless Chrome.

    pip install playwright pillow
    python3 tests/run.py [name ...]        names: rules aim keys touch mouse run tilt fun level levels gear mission shop bikes fire library phone shopphone bikesphone firephone libraryphone menu layout speed

The game clock is stepped by hand, so results don't depend on this computer's speed.
"""
import os, pathlib, subprocess, sys
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / "dist" / "operation-bot-nap.html").as_uri()
CHROME = os.environ.get("CHROME") or next((c for c in ("/usr/bin/google-chrome", "/opt/pw-browsers/chromium") if os.path.exists(c)), None)
ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
results = []


def check(name, ok, note=""):
    results.append(bool(ok))
    print(("PASS  " if ok else "FAIL  ") + name + (f"  [{note}]" if note != "" else ""), flush=True)


# small helpers that live in the page: step the clock, park bots, face a point
HELP = """
window.run = (sec, fps = 60, each) => { for (let i = 0, n = Math.round(sec * fps); i < n && state === 'play'; i++) { if (each) each(i); step(1 / fps); } fx.length = 0; };
window.fresh = id => { openLevel(id || 'training'); startRound(false); loopOn = false; };
// clear stage: the agent stands mid-room looking up the map, and only the listed bots are awake
window.park = list => { me.x = 10.5; me.z = 14.5; me.yaw = me.pitch = 0; bots.forEach((b, i) => { const p = list[i]; if (p) { b.x = p[0]; b.z = p[1]; b.loop = [[p[0], p[1]]]; b.type = 'lookout'; b.leg = 0; b.hp = 3; b.mood = 'patrol'; b.seen = 0; } else b.mood = 'asleep'; }); };
window.face = (x, y, z) => { me.yaw = Math.atan2(-(x - me.x), -(z - me.z)); me.pitch = Math.atan2(y - me.eye, Math.hypot(x - me.x, z - me.z)); };
window.press = c => dispatchEvent(new KeyboardEvent('keydown', { code: c }));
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
    q = open_page(b, init="localStorage.setItem('operationbotnap.v0', JSON.stringify({ look: 130, best: { keys: 12.3 } }))")
    check("settings and best times from v0.2 carry over", q.evaluate("() => save.look === 130 && save.best.training.keys === 12.3 && JSON.stringify(save.best.toystore || {}) === '{}'"))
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
    p.keyboard.press("Enter"); brief = p.inner_text("#card"); p.keyboard.press("Enter")
    check("Enter opens the briefing, then starts, with no mouse", "Find the workshop key" in brief and p.evaluate("state") == "play" and p.evaluate("levelId") == "toystore")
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
    p.evaluate("chooseLevel('training')"); p.tap("#start"); p.evaluate("() => { loopOn = false; park([[17.5, 8.5]]); }")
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
    p.evaluate("chooseLevel('training')"); p.click("#start"); p.wait_for_timeout(400); p.evaluate("() => { loopOn = false; park([[17.5, 8.5]]); }")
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
    q.evaluate("chooseLevel('training')"); q.click("#start"); q.wait_for_timeout(200); q.evaluate("() => { loopOn = false; park([[17.5, 8.5]]); }")
    y = q.evaluate("me.yaw"); q.mouse.move(700, 400); q.mouse.down(); q.mouse.move(800, 400); q.evaluate("() => run(.03)"); turned = abs(q.evaluate("me.yaw") - y); q.mouse.up()
    n = q.evaluate("stats.pulses"); q.mouse.click(700, 400); q.evaluate("() => run(.05)")
    check("if capture is refused, dragging looks and a click zaps", turned > 0.2 and n == 0 and q.evaluate("stats.pulses") == 1, [round(turned, 2), n])
    check("no errors when refused", not q.errors, q.errors or "")


OVERLAP = """() => { const ids = ['tl', 'tc', 'foot', ...(touchOn ? ['bFire', 'bAim', 'bSneak', 'bRun', 'bPause', ...(mission.prompt ? ['bUse'] : []), ...(gear.has.length > 1 ? ['bSwap'] : []), ...(level.jobs ? ['bMouse'] : [])] : mission.prompt ? ['useTag'] : [])], R = ids.map(i => [i, $(i).getBoundingClientRect()]), bad = [];
  R.forEach(([i, a], k) => { if (a.left < 0 || a.top < 0 || a.right > innerWidth + .5 || a.bottom > innerHeight + .5) bad.push(i + ' off screen'); for (const [j, c] of R.slice(k + 1)) if (a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom) bad.push(i + '/' + j); }); return bad; }"""


def t_run(b):
    p = open_page(b)
    p.evaluate("""() => { window.lane = () => { fresh('toystore'); bots.forEach(b => { b.mood = 'asleep'; }); const L = level;     // the longest straight, empty walk on the map
        let best = [0]; for (let z = 1; z < MAP_H - 1; z++) for (let x = 1, n = 0; x < MAP_W; x++) { n = !blocksAgent(x, z) && cellAt(x, z) !== 'T' ? n + 1 : 0; if (n > best[0]) best = [n, x - n + 1, z]; }
        me.x = best[1] + .5; me.z = best[2] + .5; me.yaw = -Math.PI / 2; return best[0]; }; }""")
    r = p.evaluate("""() => ['', 'ShiftLeft', 'ShiftRight', 'KeyX'].map(k => { lane(); const x = me.x; keys.add('KeyW'); if (k) keys.add(k); run(1); keys.clear(); return +(me.x - x).toFixed(2); })""")
    check("Shift or X runs, and walking is as fast as ever", 3.7 < r[0] <= 4.2 and all(5.5 < x <= 6.5 for x in r[1:]), r)
    r = p.evaluate("""() => [30, 60, 144].map(f => { lane(); let on = 0, back = 0, x0 = me.x; keys.add('KeyW'); keys.add('ShiftLeft'); run(3.6, f, () => { me.x = x0; if (me.running) on += 1 / f; });
        const out = me.puffed && !me.running, sp = Math.hypot(me.vx, me.vz); keys.delete('KeyW'); run(9, f, () => { if (me.puffed) back += 1 / f; }); keys.clear(); return [+on.toFixed(1), out, +sp.toFixed(1), +back.toFixed(1), me.run]; })""")
    check("a full bar lasts 3 s, then it's back to walking until it refills", all(2.9 <= x[0] <= 3.1 and x[1] and x[2] <= 4.3 and 1.3 < x[3] < 1.7 and x[4] == 3 for x in r), r)
    r = p.evaluate("""() => { const o = {}; const go = f => { lane(); keys.add('KeyW'); keys.add('ShiftLeft'); f(); run(.5); const r = me.running; keys.clear(); keys.delete('KeyF'); inp.aim = false; return r; };
        o.still = (lane(), keys.add('ShiftLeft'), run(.5), !me.running && me.run === 3); keys.clear();
        o.aim = !go(() => keys.add('KeyF')); lane(); inp.sneak = true; keys.add('KeyW'); keys.add('ShiftLeft'); run(.4); o.stands = me.running && !me.low && !inp.sneak; keys.clear(); return o; }""")
    check("no running while standing or aiming, and running stands you up", all(r.values()), r)
    r = p.evaluate("""() => { const far = k => { lane(); const o = noise, d = []; keys.add('KeyW'); if (k) keys.add(k); let most = 0; for (const gap of [3, 5, 8]) { lane(); keys.add('KeyW'); if (k) keys.add(k); const b = bots[0]; bots.forEach(q => { q.x = 1.5; q.z = 1.5; q.mood = 'asleep'; }); b.mood = 'patrol'; b.x = me.x + gap; b.z = me.z; b.yaw = -Math.PI / 2; b.home = b.yaw; b.loop = [[b.x, b.z]];
          const x0 = me.x; let heard = false; run(.8, 60, () => { me.x = x0; b.x = x0 + gap; if (b.mood !== 'patrol') heard = true; }); if (heard) most = gap; } keys.clear(); return most; }; return [far(''), far('ShiftLeft')]; }""")
    check("bots hear running from farther away than walking", r[1] > r[0] and r[1] < 8, r)
    r = p.evaluate("() => { fresh('toystore'); keys.add('KeyW'); keys.add('KeyX'); run(.3); hud(.016); const w = $('run').style.transform; me.puffed = true; hud(.016); keys.clear(); return [w, $('runT').textContent, $('runBox').classList.contains('puffed')]; }")
    check("the Run bar shows what's left", r[0] != "scaleX(1)" and r[1:] == ["Catching your breath", True], r)
    # one tap of the zap key at a time, as fast as fingers go, and holding it
    r = p.evaluate("""() => Object.keys(LASERS).map(id => { fresh('toystore'); bots.forEach(b => { b.mood = 'asleep'; }); gear.now = id; if (!gear.has.includes(id)) gear.has.push(id); let first = 0, n = 0; keys.add('Space'); run(6, 60, () => { if (stats.pulses > n) { n = stats.pulses; } if (me.hot && !first) first = roundT; }); keys.clear(); return [id, +(LASERS[id].gap).toFixed(3), +first.toFixed(1)]; })""")
    check("lasers repeat about 1.5 times faster than v3", {x[0]: x[1] for x in r if x[0] != "hose"} == {"whisper": .16, "popcorn": .066, "prism": .42, "stargazer": .64} or len(r) < 4, r)
    check("no errors", not p.errors, p.errors or "")
    p = open_page(b, 844, 390, True)
    p.evaluate("() => { fresh('toystore'); bots.forEach(b => { b.mood = 'asleep'; }); }")
    p.tap("#bRun")
    r = p.evaluate("() => { T.stick = 9; T.mz = 1; run(.4); const a = me.running; T.mz = 0; run(1); const b = T.run; T.stick = null; return [a, b, $('bRun').classList.contains('on')]; }")
    check("a tap on Run keeps you running until you stop", r == [True, False, False], r)
    p.tap("#bRun"); p.tap("#bRun"); check("a second tap switches it off", not p.evaluate("T.run"))
    r = p.evaluate("() => { me.run = 3; me.puffed = false; T.run = true; T.stick = 9; T.mz = 1; const x = me.x, z = me.z; run(3.3, 60, () => { me.x = x; me.z = z; }); T.mz = 0; T.stick = null; return [T.run, me.puffed]; }")
    check("the button lets go when the bar runs out", r == [False, True], r)
    p.context.close()


def t_tilt(b):
    p = open_page(b, 844, 390, True)
    p.evaluate("""() => { window.angle = 0; Object.defineProperty(screen, 'orientation', { configurable: true, value: { get angle() { return angle; } } }); fresh('toystore'); bots.forEach(b => { b.mood = 'asleep'; });
      window.tipBy = (from, to, turn, aim = true) => { angle = turn; tilt.last = null; inp.aim = aim; inp.lookX = inp.lookY = 0; for (let i = 0; i <= 10; i++) { const v = from.map((a, k) => a + (to[k] - a) * i / 10); dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: v[0], beta: v[1], gamma: v[2] })); }
        const r = [Math.round(-inp.lookX / RAD * 10) / 10 + 0, Math.round(inp.lookY / RAD * 10) / 10 + 0]; inp.lookX = inp.lookY = 0; return r; }; }""")
    check("tilt is off until you switch it on", p.evaluate("() => !save.tilt && tipBy([10, 90, 0], [15, 90, 0], 0).join() === '0,0'"))
    r = p.evaluate("""() => { save.tilt = true; return { left: tipBy([10, 90, 0], [15, 90, 0], 0), up: tipBy([10, 88, 0], [10, 93, 0], 0), wideLeft: tipBy([10, 0, -90], [15, 0, -90], 90), wideUp: tipBy([10, 0, -80], [10, 0, -85], 90), otherLeft: tipBy([10, 0, 90], [15, 0, 90], 270), otherUp: tipBy([10, 0, 80], [10, 0, 85], 270), off: tipBy([10, 90, 0], [15, 90, 0], 0, false) }; }""")
    want = {"left": [5, 0], "up": [0, 5], "wideLeft": [5, 0], "wideUp": [0, 5], "otherLeft": [5, 0], "otherUp": [0, 5], "off": [0, 0]}
    check("turning or tipping 5 degrees moves the aim 5 degrees, every way up, only while Aim is on", all(abs(r[k][i] - want[k][i]) < 0.15 for k in want for i in (0, 1)), r)
    r = p.evaluate("() => { save.tiltAmt = 200; const a = tipBy([10, 90, 0], [15, 90, 0], 0); save.tiltAmt = 100; const y = me.yaw; inp.aim = true; T.aim = true; tilt.last = null; for (const a of [10, 12, 14]) dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: a, beta: 90, gamma: 0 })); run(.1); T.aim = false; return [a[0], +((me.yaw - y) / RAD).toFixed(1)]; }")
    check("the speed slider scales it, and the view really turns", abs(r[0] - 10) < .2 and 1 < r[1] < 6, r)
    p.evaluate("() => { save.tilt = false; menu(); $('settings').open = true; showSettings(); }")
    check("the switch shows on a touch screen", p.is_visible("#tiltRow") and not p.is_visible("#tiltAmtRow"))
    p.locator("#sTilt").check(); p.wait_for_timeout(1800)
    check("a device with no tilt readings says so", "No tilt readings" in p.inner_text("#tiltSay") and p.is_visible("#tiltAmtRow"), p.inner_text("#tiltSay"))
    p.evaluate("() => { DeviceOrientationEvent.requestPermission = async () => 'denied'; }"); p.locator("#sTilt").uncheck(); p.locator("#sTilt").click(); p.wait_for_timeout(200)
    check("saying no to motion switches it back off", not p.is_checked("#sTilt") and "said no" in p.inner_text("#tiltSay") and not p.evaluate("save.tilt"))
    check("no errors", not p.errors, p.errors or "")
    p.context.close()
    p = open_page(b); p.evaluate("() => { $('settings').open = true; showSettings(); }")
    check("a laptop never sees the tilt switch", not p.is_visible("#tiltRow")); p.context.close()


def t_fun(b):
    p = open_page(b)
    r = p.evaluate("() => { menu(); return [beaten(), Object.keys(FUNS).map(funOpen), [...$('funRow').children].map(b => b.textContent)]; }")
    check("fun modes start locked", r[0] == 0 and r[1] == [False] * 3 and all("locked" in x for x in r[2][1:]), r)
    p.locator("[data-fun=moon]").click()
    check("tapping a locked one says how to open it", "3 different missions" in p.inner_text("#funSay") and p.evaluate("save.fun") == "", p.inner_text("#funSay"))
    r = p.evaluate("""() => { const o = []; const put = (k, t) => { save.best[k] = { keys: t }; o.push([beaten(), Object.keys(FUNS).filter(funOpen).join()]); };
        put('toystore', DIFFS.spy.time + 5); put('toystore.special', DIFFS.special.time); put('toystore', 60); put('training', 20); put('icecream.soldier', 100); put('bikeshop', 90); return o; }""")
    check("one, two and three beaten missions open them in turn, training doesn't count", r == [[0, ""], [1, "paint"], [1, "paint"], [1, "paint"], [2, "paint,tiny"], [3, "paint,tiny,moon"]], r)
    p.evaluate("() => { menu(); }"); p.locator("[data-fun=paint]").click()
    r = p.evaluate("""() => { fresh('toystore'); const a = fun; me.yaw = 0; keys.add('KeyW'); keys.add('Space'); for (let i = 0; i < 90; i++) { me.energy = 100; step(1 / 60); playEvents(); draw(1 / 60); fx.length = 0; } keys.clear(); const n = paint.mesh.count, m = paint.mesh.instanceMatrix.array; let bad = 0; for (let i = 0; i < n * 16; i++) if (!isFinite(m[i])) bad++;
        for (let i = 0; i < 900; i++) blob(3, 1, 3, 1, 0, 0, .1, 0xffffff); const full = paint.mesh.count; fresh('toystore'); draw(.016); const c = paint.mesh.instanceColor.array; return [a, n > 5 && c.length === 1260 && c[0] + c[1] + c[2] > .5, bad, full, paint.mesh.count]; }""")
    check("paint splats and trails appear, stay within their limit and clear for the next round", r[0] == "paint" and r[1] and r[2] == 0 and r[3] == 420 and r[4] == 0, r)
    r = p.evaluate("""() => { const shot = y => { fresh(); park([[10.5, 9.5], [17.5, 8.5]]); save.assist = 0; face(10.5, y, 9.5); inp.tap = 1; run(.02); return stats.hits; }; save.fun = ''; const a = [shot(.75), shot(BUTTON_Y)]; save.fun = 'tiny'; const b = [shot(.4), shot(BUTTON_Y * .5), shot(1.25)], z = bots[0].mood; draw(.016); return [a, b]; }""")
    check("tiny bots are hit where they are drawn, not where a big one would be", r == [[1, 1], [1, 1, 0]], r)
    r = p.evaluate("""() => { save.fun = 'moon'; fresh('toystore'); bots.forEach(b => { b.mood = 'asleep'; }); let top = 0; keys.add('KeyW'); run(4, 60, () => { me.yaw += .02; top = Math.max(top, me.eye); }); keys.clear(); run(2); return [top, me.hop, me.eye]; }""")
    check("moon bounce lifts you, keeps you under the ceiling and lands you", 1.8 < r[0] < 2.4 and r[1] == 0 and abs(r[2] - 1.6) < .05, r)
    r = p.evaluate("""() => { let sent = 0; const old = hooks.won; hooks.won = () => { sent++; }; const go = f => { save.fun = f; fresh('toystore'); save.best = JSON.parse(JSON.stringify(save.best)); const was = JSON.stringify(save.best); roundT = 41; inp.used = { touch: false, mouse: false, gamepad: false }; finishRound(true); return [JSON.stringify(save.best) === was, sent, /Fun mode.*don’t count/.test($("results").textContent)]; };
        const a = ['paint', 'tiny', 'moon'].map(go), b = go(''); hooks.won = old; return [a, b]; }""")
    check("fun rounds never save a best time or go on a board, and say so", r[0] == [[True, 0, True]] * 3 and r[1] == [False, 1, False], r)
    r = p.evaluate("() => { save.best = {}; save.fun = 'moon'; fresh('toystore'); return fun; }")
    check("a locked mode can't be switched on by a saved setting", r == "", r)
    check("no errors", not p.errors, p.errors or "")
    p.context.close()


def t_layout(b):
    for name, w, h, touch in [("small phone", 667, 375, 1), ("phone", 844, 390, 1), ("phone upright", 390, 844, 1), ("small phone upright", 375, 667, 1), ("tablet", 1180, 820, 1), ("tablet upright", 820, 1180, 1), ("Chromebook", 1366, 768, 0), ("small window", 1024, 600, 0)]:
        p = open_page(b, w, h, bool(touch))
        wide = p.evaluate("() => { $('settings').open = true; return $('card').scrollWidth <= innerWidth && $('start').getBoundingClientRect().bottom < innerHeight; }")
        note = p.evaluate("() => { mainButton(false); const r = [$('card').scrollWidth <= innerWidth, $('start').getBoundingClientRect().bottom < innerHeight]; return r[0] && r[1]; }")
        bad = []
        for lefty, lev in ((False, "training"), (True, "training"), (False, "toystore"), (True, "toystore"), (False, "bikeshop"), (True, "bikeshop"), (False, "firestation"), (True, "firestation"), (False, "library"), (True, "library")):
            p.evaluate("([l, lev]) => { save.lefty = l; applyCtl(); fresh(lev); me.shield = lev !== 'training' ? 50 : 0; mission.bell = me.shield; mission.prompt = me.shield ? 'Stop the bell' : ''; if (me.shield) { mission.key = true; gear.has = ['whisper', 'popcorn', 'stargazer']; if (lev === 'bikeshop') { gear.now = 'stargazer'; mission.prompt = 'Take the trophy'; } if (lev === 'firestation') { grabHose(); mission.engine = true; mission.bell = 0; mission.prompt = 'Climb aboard'; mission.stalled = true; pups.forEach((p, i) => { p.up = i + 1; }); } if (lev === 'library') { mission.bell = 0; mission.prompt = 'Turn the mirror'; me.loud = 6; } } me.energy = 100; aim.target = null; inp.sneak = true; me.low = true; draw(.016); hud(.016); $('fps').textContent = '60 fps'; }", [lefty, lev])
            bad += p.evaluate(OVERLAP)
        check(f"{name} {w}x{h}: nothing overlaps, Start is visible", wide and note and not bad and p.evaluate("touchOn") == bool(touch), bad or "")
        p.context.close()


def t_level(b):
    p = open_page(b)
    r = p.evaluate("""() => Object.keys(LEVELS).map(id => { setLevel(id); const L = level, bad = [];
      if (L.map.some(r => r.length !== MAP_W)) bad.push('uneven rows'); if (L.map.join('').split('P').length !== 2) bad.push('one start needed');
      let pz = L.map.findIndex(r => r.includes('P')), px = L.map[pz].indexOf('P');
      // flood the map from the start, with doors open, ducking through tunnels
      const seen = new Set([px + ',' + pz]), q = [[px, pz]]; while (q.length) { const [x, z] = q.pop(), l = L.links && linkAt(x, z); if (l) { const t = l.to.map(Math.floor); if (!seen.has(t.join())) { seen.add(t.join()); q.push(t); } continue; } for (const [dx, dz] of DIRS.slice(0, 4)) { const c = cellAt(x + dx, z + dz), k = (x + dx) + ',' + (z + dz); if (!seen.has(k) && (!(c in TALL) || 'TKXI'.includes(c))) { seen.add(k); q.push([x + dx, z + dz]); } } }
      L.map.forEach((row, z) => [...row].forEach((c, x) => { if ('.TI'.includes(c) && !seen.has(x + ',' + z)) bad.push('cut off ' + x + ',' + z); }));
      for (const b of L.bots) b.loop.forEach((w, i) => { if (solidAt(Math.floor(w[0]), Math.floor(w[1]))) bad.push('bot in a wall ' + w); const n = b.loop[(i + 1) % b.loop.length]; if (!findPath(w[0], w[1], n[0], n[1]).length) bad.push('bot cannot walk ' + w + ' to ' + n); });
      for (const j of (L.jobs || []).filter(j => !j.rule)) if (!findPath(px + .5, pz + .5, j.spot[0], j.spot[1], guideSolid).length) bad.push('no way to ' + j.id);
      const at = (n, a) => { if (blocksAgent(Math.floor(a[0]), Math.floor(a[a.length - 1])) !== (n === 'on a table')) bad.push(n + ' is misplaced ' + a); };
      if (L.pups) { for (const p of L.pups) { at(p.name, p.at); if (!findPath(px + .5, pz + .5, p.at[0], p.at[1], guideSolid).length) bad.push('no way to ' + p.name); } for (const k of L.links) { at('link', k.from); at('landing', k.to); if (linkAt(Math.floor(k.to[0]), Math.floor(k.to[1]))) bad.push('landing on a pole'); }
        for (const a of L.engine.pads) for (const g of L.engine.grab) if (!findPath(a[0], a[1], g[0], g[1]).length || engineGap(g[0], g[1]) > 1) bad.push('engine bot cannot get from ' + a + ' to ' + g); at('vest', L.vest); at('on a table', L.plan); L.gear.forEach(g => at(g.laser, g.at)); }
      else if (L.story) { const S = L.story; if (findPath(px + .5, pz + .5, S.desk[0], S.desk[1] + 1.5, blocksAgent).length) bad.push('the Story Room can be walked into early');
        for (const q of S.lamps) { at('stand', q.stand); if (!findPath(px + .5, pz + .5, q.stand[0], q.stand[1], blocksAgent).length) bad.push('no way to stand ' + q.stand); if (!S.mirrors.some(m => m.lamp === S.lamps.indexOf(q))) bad.push('lamp without a mirror'); }
        at('vest', L.vest); at('on a table', L.plan); L.gear.forEach(g => at(g.laser, g.at)); (L.wave || []).forEach(b => b.loop.forEach((w, i) => { const n = b.loop[(i + 1) % b.loop.length]; if (!findPath(w[0], w[1], n[0], n[1]).length) bad.push('wave bot cannot walk ' + w); })); }
      else if (L.jobs) { const sp = L.jobs.find(j => j.id === 'power').spot; if (findPath(px + .5, pz + .5, sp[0], sp[1], blocksAgent).length) bad.push('the locked door can be walked around');
        at('vest', L.vest); at('pad', L.pad); at('exit', L.exit.slice(0, 2)); at('on a table', L.key); at('on a table', L.plan); if (L.robot) at('robot', L.robot); L.gear.forEach(g => at(g.laser, g.at)); (L.wave || []).forEach(b => b.loop.forEach((w, i) => { const n = b.loop[(i + 1) % b.loop.length]; if (!findPath(w[0], w[1], n[0], n[1]).length) bad.push('wave bot cannot walk ' + w); })); }
      return id + ': ' + (bad.join('; ') || 'ok'); })""")
    check("every spot, job and bot route can be reached, and locked doors can't be skipped", all(x.endswith("ok") for x in r), r)
    off = p.evaluate("""() => { setLevel('toystore'); let worst = 0; const inside = (x, y, z) => { const c = cellAt(Math.floor(x), Math.floor(z)); return y <= 0 || y >= ROOM_H || (c in TALL && y <= TALL[c] && (c !== 'T' || y >= TUNNEL_H)); };
      // the slow walk takes 1 cm steps and can hop over a clipped corner, so look closely where the game says it hit
      const touches = (x, y, z, d, g) => { for (let f = Math.max(0, g - .0005), k = 0; k < 4000; k++, f += 1e-6) if (inside(x + d[0] * f, y + d[1] * f, z + d[2] * f)) return true; return false; };
      for (let i = 0; i < 3000; i++) { let x, y, z; do { x = 1 + Math.random() * 30; y = .3 + Math.random() * 1.6; z = 1 + Math.random() * 26; } while (inside(x, y, z));
        const a = Math.random() * 7, e = (Math.random() - .5) * 1.6, d = lookDir(a, e); let t = 0; while (t < 30 && !inside(x + d[0] * t, y + d[1] * t, z + d[2] * t)) t += .01;
        const g = rayWorld(x, y, z, d[0], d[1], d[2], 30); if (g - t > .011 || (t - g > .02 && !touches(x, y, z, d, g))) worst++; } return worst; }""")
    check("line of sight matches a slow, careful check on 3,000 random lines", off == 0, off)
    t = p.evaluate("() => { fresh('toystore'); bots.forEach(b => { b.mood = 'asleep'; }); me.x = 2.5; me.z = 20.5; me.yaw = 0; keys.add('KeyW'); let low = 9; run(6, 60, () => { low = Math.min(low, me.eye); }); keys.clear(); return [me.z, low, me.low]; }")
    check("walking into the play tunnel ducks you through and lets you up", t[0] < 15.7 and t[1] < 1.05 and not t[2], t)
    w = p.evaluate("""() => ['toystore', 'icecream', 'bikeshop', 'firestation', 'library'].map(id => { fresh(id); let bad = 0; mission.key = true; for (let i = 0; i < 500; i++) { me.energy = 100; if (i % 25 === 0) { do { me.x = 1.5 + (Math.random() * 29 | 0); me.z = 1.5 + (Math.random() * (MAP_H - 3) | 0); } while (blocksAgent(Math.floor(me.x), Math.floor(me.z))); } keys.clear(); keys.add('KeyW'); if (i % 3) keys.add('KeyA'); me.yaw = Math.random() * 6.28; run(.4, 10);
        if (blocksAgent(Math.floor(me.x), Math.floor(me.z)) || bots.some(b => solidAt(Math.floor(b.x), Math.floor(b.z)))) bad++; } keys.clear(); return [bad, state]; })""")
    check("nobody gets stuck in any shop in 200 s of random running", w == [[0, "play"]] * 5, w)
    s = p.evaluate("() => ['toystore', 'icecream', 'bikeshop', 'firestation', 'library'].map(id => { fresh(id); const a = bots.filter(b => canSee(me.x, me.eye, me.z, b.x, .8, b.z)).length; run(20); return [a, bots.map(b => b.mood).join()]; })")
    check("every starting spot is a safe place to look around", all(x[0] == 0 and "c" not in x[1].replace("patrol", "") for x in s), s)
    check("no errors", not p.errors, p.errors or "")


# A stand-in player for whole missions. It follows the on-screen pointer, zaps what it can see and presses Use.
# `act` turns its wishes into real key presses or thumb positions.
MISSION_PLAYER = """([how, level, careful, seed, place]) => { let sd = (seed || 0) * 7919 + 1; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;   // the same seed plays the same way every time
  save.diff = level; fresh(place || 'toystore'); const down = new Set(), log = [], level_vest = LEVELS[place || 'toystore'].vest; let n = 0, wasJob = '', side = 1;
  const key = (c, on) => { if (down.has(c) === !!on) return; on ? down.add(c) : down.delete(c); dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: c, bubbles: true, cancelable: true })); };
  if (how === 'touch') { setTouchUi(true); T.stick = 9; save.stick = careful ? 'slide' : 'turn'; }   // dodging by thumb needs the Sidesteps setting
  while (state === 'play' && roundT < 400) {
    if (n++ % 6 === 0) {
      const j = jobNow(); if (j && j.id !== wasJob) { wasJob = j.id; log.push(j.id + ' at ' + roundT.toFixed(0)); }
      const t = bots.filter(b => b.mood !== 'asleep' && b.mood !== 'hidden' && Math.hypot(b.x - me.x, b.z - me.z) < (gear.now === 'hose' ? 7.5 : 11) && canSee(me.x, me.eye, me.z, b.x, .8, b.z)).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
      const hush = careful && mission.bell > 0;
      const go = hush ? [LEVELS[levelId].bell[0], LEVELS[levelId].bell[2] + .6] : careful && !mission.vest && (mission.key || (LEVELS[levelId].pups && floorOf(me.z) === 1)) ? [level_vest[0], level_vest[2]] : spotOf(j);
      let gx, gz; if (t) { gx = t.x; gz = t.z; } else { const q = findPath(me.x, me.z, go[0], go[1], guideSolid); const w = q[1] && Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) < 2 ? 1 : 0; [gx, gz] = q[w] || go; }   // never cut across to the far end of a pole
      const e = wrapPi(Math.atan2(-(gx - me.x), -(gz - me.z)) - me.yaw) / RAD, zap = t && Math.abs(e) < 14 && me.heat < .85, waiting = j && j.id === 'exit' && mission.robot && near(LEVELS[levelId].exit.slice(0, 2), 1) || j && j.id === 'hold' && near(go, 1.5), walk = !t && !waiting && Math.abs(e) < 40;
      if (how === 'touch') { T.mx = clamp(-e / 45, -1, 1) + (rnd() - .5) * .2; if (rnd() < .2) side = -side; T.mz = walk && !(careful && me.heat > .5) ? .9 : 0;
        if (careful) { T.mx = t ? side : 0; lookDrag({ x: 0, y: 0, t: 0 }, { clientX: clamp(-(e + (rnd() - .5) * 8) / .32, -60, 60) * .7, clientY: 0, timeStamp: 100 }); } T.fire = zap ? { id: 8 } : null; if (mission.prompt && mission.ask !== 'mirror') { const b = $('bUse'); hud(0); b.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 31, bubbles: true })); } }
      else { key('ArrowLeft', e > (t ? 7 : 10)); key('ArrowRight', e < (t ? -7 : -10)); key('ArrowUp', walk); key('Space', zap); if (rnd() < .2) side = -side; key('KeyD', careful && t && side > 0); key('KeyA', careful && t && side < 0); if (careful && !t && me.heat > .5) key('ArrowUp', false); key('KeyE', !!mission.prompt && n % 12 === 1); }
      if (j && j.id === 'lamps' && !t && near(go, .4)) {               // at a mirror: face it, turn it until a lamp shows, and zap
        const m = mirrors.filter(q => q.lamp !== undefined).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0], q = lampsNow.find(k => k.i === m.lamp), g = q && q.glint, a = wrapPi(Math.atan2(-((g ? g[0] : m.x) - me.x), -((g ? g[2] : m.z) - me.z)) - me.yaw) / RAD, fire = !!g && Math.abs(a) < 12;
        if (how === 'touch') { inp.lookX = 0; me.pitch *= .8; T.mz = 0; T.mx = careful ? 0 : clamp(-a / 45, -1, 1); if (careful) lookDrag({ x: 0, y: 0, t: 0 }, { clientX: clamp(-a / .32, -60, 60) * .5, clientY: 0, timeStamp: 100 }); T.fire = fire ? { id: 8 } : null; if (!g && n % 24 === 1) { const b = $('bUse'); hud(0); b.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 31, bubbles: true })); } }
        else { for (const c of ['ArrowUp', 'KeyA', 'KeyD']) key(c, false); key('ArrowLeft', a > 6); key('ArrowRight', a < -6); key('Space', fire); key('KeyE', !g && n % 24 === 1); }
      }
      const dash = !!window.RUNNER && walk && !t && !me.puffed && (me.running || me.run > 2); if (how === 'touch') T.run = dash; else key('ShiftLeft', dash);   // RUNNER: hurry whenever nobody is around
    }
    step(1 / 60); fx.length = 0;
  }
  for (const c of [...down]) key(c, false); touchReset(); save.stick = 'turn';
  return { state, time: Math.round(roundT), energy: me.energy, shield: me.shield, bells: mission.bells, helpers: mission.helpers, asleep: bots.filter(b => b.mood === 'asleep').length + '/' + bots.length, zapped: stats.tagged, log: log.join(', ') }; }"""


DIFF_NAMES = {"spy": "Spy", "soldier": "Soldier", "special": "Special Forces"}


def t_mission(b):
    p = open_page(b)
    play_all(p, "keys", "toystore")
    p.evaluate(MISSION_PLAYER, ["keys", "spy", 0, 1])
    p.wait_for_function("!document.getElementById('card').hidden")
    check("results show the target time and bots", "Target time" in p.inner_text("#results") and p.inner_text("#title") == "The Toy Store is saved!")
    d = p.evaluate("""() => { fresh('toystore'); bots.forEach(b => { b.mood = 'asleep'; }); const o = {}; me.x = 13.5; me.z = 14.6; me.yaw = 0; keys.add('KeyW'); run(1); o.locked = me.z > 14; mission.key = true; run(1.5); o.opens = me.z < 13.4; keys.clear();
      me.x = 4.5; me.z = 5.5; run(.1); o.alley = !openDoors.has('X'); me.x = 18.5; me.z = 9.6; run(.1); o.prompt = mission.prompt; keys.clear(); inp.use = 1; run(.1); o.power = mission.power; me.x = 4.5; me.z = 5.5; run(.1); o.alley2 = openDoors.has('X'); return o; }""")
    check("doors stay shut until you have earned them", d == {"locked": True, "opens": True, "alley": True, "prompt": "Shut it down", "power": True, "alley2": True}, d)
    v = p.evaluate("() => { fresh('toystore'); me.x = 8.5; me.z = 5.6; run(.05); const a = me.shield; tagAgent(12); const b = [me.shield, me.energy]; tagAgent(50); return [a, ...b, me.shield, me.energy]; }")
    check("the shield vest soaks up static before energy goes", v == [50, 38, 100, 0, 88], v)
    k = p.evaluate("""() => { fresh('toystore'); const o = {}, lone = i => bots.forEach((b, j) => { if (j !== i) { b.mood = 'asleep'; } });
      lone(2); me.x = 15.5; me.z = 18.5; let t = 0; run(8, 60, () => { me.energy = 100; me.x = 15.5; me.z = 18.5; if (mission.bell && !t) t = roundT; }); o.rang = +t.toFixed(1); run(5, 60, () => { me.energy = 100; }); o.helpers = mission.helpers;
      bots.forEach(b => { b.mood = 'asleep'; }); me.x = 9.2; me.z = 14.8; run(.05); o.prompt = mission.prompt; inp.use = 1; run(.05); o.off = mission.bell === 0;
      ringBell(); run(21, 60, () => { me.energy = 100; }); o.ends = mission.bell === 0; ringBell(); run(19, 60, () => { me.energy = 100; }); o.max = mission.helpers; mission.power = true; const n = bots.length; ringBell(); run(19, 60, () => { me.energy = 100; }); o.none = bots.length === n; return o; }""")
    check("a Lookout that keeps you in sight rings the bell, helpers come, and it can be switched off", 2.5 < k["rang"] < 7 and k["helpers"] == 1 and k["prompt"] == "Stop the bell" and k["off"] and k["ends"], k)
    g = p.evaluate("() => { fresh('toystore'); bots.forEach((b, i) => { if (i !== 2) b.mood = 'asleep'; }); run(30, 60, () => { me.energy = 100; me.x = 15.5; me.z = 18.5; if (mission.bell) stopBell('hand'); }); return mission.bells; }")
    check("a bell you switch off stays off for 8 seconds", 2 <= g <= 4, f"{g} rings in 30 s")
    check("never more than two helpers, and none once the charger is off", k["max"] == 2 and k["none"], k)
    check("ducking behind the counter keeps the Lookout calm", p.evaluate("() => { fresh('toystore'); bots.forEach((b, i) => { if (i !== 2) b.mood = 'asleep'; }); me.x = 15.5; me.z = 17.4; inp.sneak = true; run(8); return bots[2].mood; }") == "patrol")
    p.evaluate("() => { pause(); }"); check("pause lists the jobs", "Shut down the bot charging station" in p.inner_text("#jobsBox"))
    p.click("#home"); check("Menu goes back to the start", p.evaluate("state") == "menu" and p.is_visible("#news"))
    check("no errors", not p.errors, p.errors or "")


def t_levels(b):
    p = open_page(b)
    p.keyboard.press("ArrowRight"); p.keyboard.press("ArrowRight"); p.keyboard.press("ArrowRight")
    check("arrow keys pick the difficulty and stop at the end", p.evaluate("save.diff") == "special")
    p.click("#diffRow button:nth-child(2)"); check("a click picks it too", p.evaluate("save.diff") == "soldier" and p.get_attribute("#diffRow button:nth-child(2)", "aria-checked") == "true")
    p.click("#start"); check("the briefing lists the extra job", "Photograph" in p.inner_text("#jobsBox") and "Soldier" in p.inner_text("#kicker"))
    n = p.evaluate("""() => ['spy', 'soldier', 'special'].map(d => { save.diff = d; fresh('toystore'); return [jobs().length, bots.length, bots[0].hp]; })""")
    check("harder levels add jobs, bots and hits", n == [[3, 7, 3], [4, 8, 4], [6, 8, 5]], n)
    q = p.evaluate("""() => ['spy', 'soldier', 'special'].map(d => { save.diff = d; fresh(); park([[10.5, 9.5]]); run(60, 60, () => { if (bots[0].mood === 'patrol') bots[0].home = Math.PI; }); return [state, +roundT.toFixed(1)]; })""")
    check("standing still ends sooner on each harder level", all(x[0] == "out" for x in q) and q[0][1] > q[1][1] > q[2][1] > 4, q)
    e = p.evaluate("""() => { save.diff = 'soldier'; fresh('toystore'); bots.forEach(b => { b.mood = 'asleep'; }); const o = {}; mission.key = mission.power = true; me.x = 29; me.z = 2; run(.1); o.early = state; me.x = 7.5; me.z = 9.6; run(.05); o.prompt = mission.prompt; inp.use = 1; run(.05); o.photo = mission.photo; me.x = 29; me.z = 2; run(.05); o.end = state;
      save.diff = 'special'; fresh('toystore'); bots.forEach(b => { b.mood = 'asleep'; }); ringBell(); run(21); o.bell = state; o.why = lostTo; save.diff = 'spy'; fresh('toystore'); bots.forEach(b => { b.mood = 'asleep'; }); mission.power = true; ringBell(); run(21); o.spy = state; return o; }""")
    check("you can't leave without the photo", [e["early"], e["prompt"], e["photo"], e["end"]] == ["play", "Take a photo", True, "won"], e)
    check("only Special Forces loses when the bell finishes", [e["bell"], e["why"], e["spy"]] == ["out", "bell", "play"], e)
    s = p.evaluate("""() => { save.best = {}; for (const d of ['spy', 'special']) { save.diff = d; fresh('toystore'); roundT = d === 'spy' ? 50 : 70; finishRound(true); } save.diff = 'spy'; return save.best; }""")
    check("best times are kept apart", s == {"toystore": {"keys": 50}, "toystore.special": {"keys": 70}}, s)
    f = p.evaluate("() => { const o = [fov]; $('sView').value = 16; $('sView').dispatchEvent(new Event('input')); o.push(fov, save.view); $('sView').value = 0; $('sView').dispatchEvent(new Event('input')); return o; }")
    check("the view is wider, and the slider changes it", f == [69, 85, 16], f)
    check("no errors", not p.errors, p.errors or "")


def t_gear(b):
    p = open_page(b)
    r = p.evaluate("""() => { const o = {}; const shots = id => { fresh(); park([[17.5, 8.5]]); me.x = me.z = 1.6; gear.now = id; keys.add('Space'); let hot = 0; run(12, 60, () => { if (me.hot && !hot) hot = roundT; }); keys.clear(); return +hot.toFixed(1); };
      o.hot = Object.keys(LASERS).filter(i => i !== 'hose').map(shots);
      const sleep = (id, dist) => { fresh(); park([[10.5, 14.5 - dist], [17.5, 8.5]]); bots[0].hp = 3; gear.now = id; let t = 0; inp.src = 'mouse'; run(6, 60, () => { me.x = 10.5; me.z = 14.5; bots[0].x = 10.5; bots[0].z = 14.5 - dist; me.energy = 100; face(10.5, .8, 14.5 - dist); inp.tap = 1; if (!t && bots[0].mood === 'asleep') t = roundT; }); return +t.toFixed(2); };
      o.near = Object.keys(LASERS).filter(i => i !== 'hose').map(i => sleep(i, 2)); o.far = Object.keys(LASERS).filter(i => i !== 'hose').map(i => sleep(i, 9.5)); return o; }""")
    check("every laser setting overheats if you hold it", all(1.5 < x < 9 for x in r["hot"]), r["hot"])
    check("Prism is best up close and no use far away; Popcorn is quick at range; one Stargazer pulse does it", r["near"][2] < r["near"][0] and r["far"][2] == 0 and 0 < r["far"][1] < r["far"][0] and 0 < r["far"][3] <= .05, r)
    k = p.evaluate("""() => { fresh('toystore'); bots.forEach(b => { b.mood = 'asleep'; }); const o = [gear.has.join()]; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ' })); run(.1); o.push(gear.now); [me.x, me.z] = [22.6, 12.3]; run(.1); o.push(gear.has.join(), gear.now); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ' })); run(.4); o.push(gear.now); dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2' })); o.push(gear.now); return o; }""")
    check("lasers are found, then switched with Q or a number", k == ["whisper", "whisper", "whisper,popcorn", "popcorn", "whisper", "popcorn"], k)
    m = p.evaluate("""() => { fresh('toystore'); bots.forEach((b, i) => { if (i !== 3) b.mood = 'asleep'; }); const b = bots[3]; me.x = 2.5; me.z = 14.6; me.yaw = 0; inp.sneak = true; run(.1); const o = []; inp.mouse = 1; run(.1); o.push(gear.mice, !!gear.mouse); me.x = 7; /* step out of the doorway */ let near = 99, seen = 0; run(8.5, 60, () => { if (gear.mouse) near = Math.min(near, Math.hypot(b.x - gear.mouse.x, b.z - gear.mouse.z)); seen = Math.max(seen, b.mood === 'chase' ? 1 : 0); }); o.push(near < 3); run(1); o.push(!gear.mouse); inp.mouse = 1; run(12); inp.mouse = 1; run(.1); o.push(gear.mice, !!gear.mouse); return o; }""")
    check("the wind-up mouse lures a bot, wears out, and you get two", m == [1, True, True, True, 0, False], m)
    i = p.evaluate("""() => { const slip = z => { fresh('icecream'); bots.forEach(b => { b.mood = 'asleep'; }); mission.key = true; me.x = 15.5; me.z = z; me.yaw = Math.PI / 2; me.vx = -4.2; const x = me.x; me.vz = 0; run(1.5); return +(x - me.x).toFixed(2); }; return [slip(10.8), slip(6.5)]; }""")
    check("you slide on the freezer floor and nowhere else", i[0] < 0.6 and i[1] > 1.2, f"{i} meters to stop")
    b_ = p.evaluate("""() => { save.diff = 'special'; fresh('toystore'); bots.forEach(b => { b.mood = 'asleep'; }); const o = {}; mission.key = mission.power = mission.photo = true; openDoors.add('K'); openDoors.add('X'); o.job = jobNow().id; me.x = 12.5; me.z = 8.9; run(.05); o.ask = mission.prompt; inp.use = 1; run(.05); o.free = mission.robot;
      me.x = 29; me.z = 2; run(.1); o.alone = state; let t = 0; run(30, 60, () => { t = roundT; }); o.end = state; o.t = +t.toFixed(0);
      fresh('toystore'); bots.forEach(b => { b.mood = 'asleep'; }); mission.robot = true; me.x = 2.5; me.z = 20.5; pal.x = 2.5; pal.z = 21.5; me.yaw = 0; keys.add('KeyW'); run(5); keys.clear(); run(3); o.tunnel = pal.z < 17; save.diff = 'spy'; return o; }""")
    check("the freed robot follows you anywhere, and you can't leave without it", [b_["job"], b_["ask"], b_["free"], b_["alone"], b_["end"], b_["tunnel"]] == ["robot", "Free the robot", True, "play", "won", True], b_)
    w = p.evaluate("""() => ['spy', 'soldier'].map(d => { save.diff = d; fresh('icecream'); const n = bots.length; bots.forEach(b => { b.mood = 'asleep'; }); mission.key = true; openDoors.add('K'); me.x = 15.5; me.z = 6.6; run(.05); inp.use = 1; run(.05); const r = [mission.power, bots.length - n]; save.diff = 'spy'; return r; })""")
    check("switching off the freezer computer wakes Rollers: one on Spy, two on Soldier", w == [[True, 1], [True, 2]], w)
    check("no errors", not p.errors, p.errors or "")


def play_all(p, how, place):
    """Every difficulty of one mission, with seeded stand-in players. Harder ones only have to be possible."""
    for d in ("spy", "soldier", "special"):
        runs = [p.evaluate(MISSION_PLAYER, [how, d, 0 if d == "spy" else 1, i, place]) for i in range(3 if d == "spy" else 10)]
        won = sum(r["state"] == "won" for r in runs)
        print("     ", d, [(r["state"], r["time"], r["energy"], r["bells"]) for r in runs])
        check(f"{LEVELS[place]}, {DIFF_NAMES[d]}, {how}: {'always won' if d == 'spy' else 'can be won'}", won == 3 if d == "spy" else won > 0, f"{won} of {len(runs)}")


LEVELS = {"toystore": "Toy Store", "icecream": "Ice Cream Shop", "bikeshop": "Bike Shop", "firestation": "Fire Station", "library": "Library"}


def t_shop(b):
    p = open_page(b); play_all(p, "keys", "icecream"); check("no errors", not p.errors, p.errors or "")


def t_shopphone(b):
    p = open_page(b, 844, 390, True); play_all(p, "touch", "icecream"); check("no errors", not p.errors, p.errors or "")


def t_bikes(b):
    p = open_page(b); play_all(p, "keys", "bikeshop")
    r = p.evaluate("""() => { save.diff = 'spy'; fresh('bikeshop'); bots.forEach(b => { b.mood = 'asleep'; }); const o = {}, press = c => dispatchEvent(new KeyboardEvent('keydown', { code: c }));
      me.x = 5; me.z = 9.6; run(.1); o.shut = !openDoors.has('X'); mission.key = true; openDoors.add('K'); me.x = 9; me.z = 14.6; run(.1); o.ask = mission.prompt; press('KeyE'); run(.1); o.power = mission.power; o.racers = bots.length;
      bots.forEach(b => { b.mood = 'asleep'; b.x = b.z = 25.4; }); me.x = 5; me.z = 9.6; run(.1); o.open = openDoors.has('X');
      me.x = 7; me.z = 6.4; run(.1); o.hop = mission.prompt; press('KeyE'); run(.1); o.on = ride.on; me.yaw = RIGHT; me.x = 3; me.z = 6.8; me.vx = me.vz = 0; keys.add('KeyW'); run(3); o.fast = +Math.hypot(me.vx, me.vz).toFixed(1); keys.clear(); run(2);
      press('KeyC'); run(.1); o.off = !ride.on && Math.hypot(ride.x - me.x, ride.z - me.z) < .5; press('KeyC'); run(.1); o.again = mission.prompt; fresh('bikeshop'); o.reset = !ride.on && ride.x === 7; return o; }""")
    check("the garage opens with the wheel, and the dirt bike rides fast, parks and resets", r == {"shut": True, "ask": "Stop the wheel", "power": True, "racers": 8, "open": True, "hop": "Ride the bike", "on": True, "fast": 7, "off": True, "again": "Ride the bike", "reset": True}, r)
    w = p.evaluate("""() => { fresh('bikeshop'); bots.forEach(b => { b.mood = 'asleep'; }); mission.power = true; openDoors.add('X'); openDoors.add('K'); mission.key = true; ride.on = true; me.x = 5; me.z = 6.8; let bad = 0; keys.add('KeyW'); for (let i = 0; i < 400 && state === 'play'; i++) { ride.on = true; me.yaw = Math.random() * 6.28; run(.5, 10); if (near([28.5, 2.4], 4)) { me.x = 5; me.z = 6.8; } if (blocksAgent(Math.floor(me.x), Math.floor(me.z)) || cellAt(Math.floor(me.x), Math.floor(me.z)) === '#') bad++; } keys.clear(); return [bad, state]; }""")
    check("riding at full speed never goes through a wall, even at 10 fps", w == [0, "play"], w)
    s = p.evaluate("""() => { fresh('bikeshop'); [me.x, me.z] = [17.5, 11.5]; run(.1); const a = gear.now; inp.aim = true; const f = []; for (const id of ['whisper', 'stargazer']) { gear.now = id; for (let i = 0; i < 60; i++) draw(.05); f.push(Math.round(cam.fov)); } inp.aim = false; return [a, ...f]; }""")
    check("Stargazer is in the parts room and its scope zooms in closer", s[0] == "stargazer" and s[2] < s[1] - 10, s)
    check("no errors", not p.errors, p.errors or "")


def t_bikesphone(b):
    p = open_page(b, 844, 390, True); play_all(p, "touch", "bikeshop"); check("no errors", not p.errors, p.errors or "")


def t_fire(b):
    p = open_page(b); play_all(p, "keys", "firestation")
    r = p.evaluate("""() => { save.diff = 'spy'; const nap = () => bots.forEach(b => { b.mood = 'asleep'; }); fresh('firestation'); nap(); const o = {};
      me.x = 9.5; me.z = 4.5; me.yaw = RIGHT; keys.add('KeyW'); run(.6); o.falling = !!me.trip; keys.clear(); run(1.2); o.floor = floorOf(me.z); o.eye = +me.eye.toFixed(1); o.pups = pups.length;
      // out of order on purpose: the gym pup first
      me.x = 21.2; me.z = 21.6; run(.05); o.ask = mission.prompt; press('KeyE'); run(.05); o.one = pups.map(p => p.up).join(); [me.x, me.z] = [17.5, 19.6]; me.yaw = UP; run(3); keys.add('KeyW'); run(1.6); keys.clear(); o.up = floorOf(me.z); run(1.5); o.along = floorOf(pups[2].z) === 1 && Math.hypot(pups[2].x - me.x, pups[2].z - me.z) < 3;
      me.x = 10.2; me.z = 25.5; run(6); o.early = mission.prompt; pups.forEach((q, i) => { q.up = q.up || i + 5; }); run(.05); o.ready = mission.prompt; press('KeyE'); run(.1); o.gun = gear.now;
      me.energy = 100; run(4, 60, () => { me.energy = 100; }); o.came = mission.came > 0; const b = bots.find(q => q.raid); b.x = 9.7; b.z = 21.5; me.x = 16; me.z = 27; run(.1); const w = mission.warm; run(1, 60, () => { me.energy = 100; }); o.stalls = mission.stalled && mission.warm === w && shortOf(jobNow()) === 'Bot on the engine!'; nap(); run(.1); o.goes = !mission.stalled && mission.warm > w; o.shut = !openDoors.has('X');
      run(60, 60, () => { me.energy = 100; nap(); }); o.hold = mission.hold && openDoors.has('X'); o.all = mission.came; me.x = 10.2; me.z = 25.5; run(.05); o.board = mission.prompt; press('KeyE'); run(.05); o.end = state; return o; }""")
    check("poles, ladder, pups in any order, the engine, and the ride out all work", r == {"falling": True, "floor": 1, "eye": 1.6, "pups": 3, "ask": "Wake the pup", "one": "0,0,1", "up": 1, "along": True, "early": "", "ready": "Start the engine", "gun": "hose", "came": True, "stalls": True, "goes": True, "shut": True, "hold": True, "all": 5, "board": "Climb aboard", "end": "won"}, r)
    h = p.evaluate("""() => { save.diff = 'spy'; fresh('firestation'); bots.forEach((b, i) => { if (i !== 1) b.mood = 'asleep'; }); const o = [], b = bots[1]; [me.x, me.z] = [16, 9.6]; me.yaw = LEFT; run(3); o.push(b.mood); pickTarget(.016); o.push(!!aim.target); me.x = 13.8; run(.1); o.push(b.mood); return o; }""")
    check("a pretend hydrant fools auto-aim too, until you walk up to it", h == ["hidden", False, "chase"], h)
    w = p.evaluate("""() => { fresh('firestation'); bots.forEach(b => { b.mood = 'asleep'; }); mission.engine = true; grabHose(); const b = addBot({ type: 'sweeper', loop: [[14.5, 25.5]], raid: [9.7, 25.5] }); b.mood = 'chase'; [me.x, me.z] = [10.6, 25.5]; me.yaw = RIGHT; b.shot = 9; const o = {}, x = b.x; b.x = 13; keys.add('Space'); run(.5); o.back = b.x > 13; balls.push({ x: 13, y: 1.5, z: 25.5, vx: -2, vy: 0, vz: 0, t: 0 }); run(.3); o.wash = balls.length === 0 && stats.tagged === 0; run(3); keys.clear(); o.sleep = b.mood; o.cool = me.heat === 0; me.x = 18.5; me.z = 21.5; run(.1); o.drop = gear.now; me.x = 10.2; run(.05); o.again = mission.prompt; return o; }""")
    check("the hose pushes bots back, washes static away, never overheats and only reaches so far", w == {"back": True, "wash": True, "sleep": "asleep", "cool": True, "drop": "whisper", "again": "Grab the hose"}, w)
    n = p.evaluate("""() => ['spy', 'soldier', 'special'].map(d => { save.diff = d; fresh('firestation'); const r = [jobs().length, pups.length, bots.length]; save.diff = 'spy'; return r; })""")
    check("harder levels add the golden helmet, a hidden pup and more bots", n == [[4, 3, 7], [5, 3, 9], [5, 4, 9]], n)
    s = p.evaluate("""() => { fresh('firestation'); let bad = 0; bots.forEach(b => { if (b.type !== 'hydrant') b.mood = 'chase'; }); for (let i = 0; i < 600; i++) { me.energy = 100; keys.clear(); keys.add('KeyW'); if (i % 3) keys.add('KeyA'); me.yaw = Math.random() * 6.28; run(.4, 10); if (!isFinite(me.x + me.z + me.eye) || (!me.trip && blocksAgent(Math.floor(me.x), Math.floor(me.z))) || bots.some(b => floorOf(b.z) !== floorOf(b.loop[0][1]))) bad++; } keys.clear(); return [bad, state]; }""")
    check("bots stay on their own floor and nobody gets stuck on a pole", s == [0, "play"], s)
    check("no errors", not p.errors, p.errors or "")


def t_firephone(b):
    p = open_page(b, 844, 390, True); play_all(p, "touch", "firestation"); check("no errors", not p.errors, p.errors or "")


def t_library(b):
    p = open_page(b); play_all(p, "keys", "library")
    m = p.evaluate("""() => { save.diff = 'special'; fresh('library'); bots.forEach(b => { b.mood = 'asleep'; }); const o = { turns: [], direct: 0 };
      // from its stand, each lamp shows in exactly one of the four turns of its mirror, even when standing a bit off
      for (const q of lampsNow) { const m = mirrors.find(k => k.lamp === q.i), was = m.a, r = []; for (let a = 0; a < 4; a++) { m.a = a; let n = 0; for (const dx of [-.35, 0, .35]) for (const dz of [-.35, 0, .35]) { me.x = q.stand[0] + dx; me.z = q.stand[1] + dz; if (lampImage(q)) n++; } r.push(n); } m.a = was; o.turns.push(r.sort().join()); }
      for (let x = 1; x < MAP_W - 1; x++) for (let z = 1; z < MAP_H - 1; z++) if (!blocksAgent(x, z) && findPath(16.5, 20.5, x + .5, z + .5, guideSolid).length) for (const q of lampsNow) if (canSee(x + .5, 1.6, z + .5, q.x, LAMP_Y, q.z)) o.direct++;
      save.diff = 'spy'; return o; }""")
    check("every lamp has one right mirror turn, and none can be hit without a mirror", m == {"turns": ["0,0,0,9"] * 5, "direct": 0}, m)
    r = p.evaluate("""() => { save.diff = 'spy'; fresh('library'); bots.forEach(b => { b.mood = 'asleep'; }); const o = {}, q = lampsNow[0], m = mirrors[0]; [me.x, me.z] = q.stand; me.yaw = UP; run(.2);
      o.ask = mission.prompt; o.first = !!q.glint; let n = 0; while (!q.glint && n < 5) { press('KeyE'); run(.2); n++; } o.turned = n > 0 && n < 4; inp.tap = 1; run(.1); o.lit = q.lit; o.left = jobNow().id; o.stays = mission.prompt;
      const x = me.x; [me.x, me.z] = [16, 13]; run(.05); o.early = mission.prompt; [me.x, me.z] = [16.5, 20.5]; lampsNow.forEach(lightLamp); run(.1); o.open = openDoors.has('X'); o.wave = bots.some(b => b.mood !== 'asleep'); [me.x, me.z] = [16, 13.2]; me.yaw = UP; run(.1); o.story = mission.prompt; press('KeyE'); run(.05); o.end = state; o.bots = bots.every(b => b.mood === 'asleep'); return o; }""")
    check("turning, bouncing, the door and the bedtime story all work", r == {"ask": "Turn the mirror", "first": False, "turned": True, "lit": True, "left": "lamps", "stays": "", "early": "", "open": True, "wave": False, "story": "Start the story", "end": "won", "bots": True}, r)
    h = p.evaluate("""() => { const o = {}, set = (x, z) => { save.diff = 'spy'; fresh('library'); bots.forEach((b, i) => { if (i) b.mood = 'asleep'; }); const b = bots[0]; b.x = 15.5; b.z = 17.5; b.loop = [[15.5, 17.5]]; b.yaw = RIGHT; [me.x, me.z] = [x, z]; return b; };
      let b = set(19.5, 17.5); run(4); o.blind = b.mood;                                              // right in front of it, standing still
      const walk = (x, z, dir, ...k) => { const b = set(x, z); me.yaw = dir; k.forEach(c => c === 'sneak' ? inp.sneak = true : keys.add(c)); let worst = 'patrol', loud = 0; run(.05); me.loud = 0; run(1, 60, () => { loud = Math.max(loud, me.loud); if (b.mood !== 'patrol' && worst !== 'chase') worst = b.mood; }); keys.clear(); return [worst, +loud.toFixed(1)]; };
      o.rug = walk(17.3, 17.5, RIGHT, 'KeyW'); o.floor = walk(16.5, 20.5, RIGHT, 'KeyW'); o.creak = walk(14.5, 19.5, RIGHT, 'KeyW'); o.sneak = walk(20.5, 20.5, LEFT, 'KeyW', 'sneak');
      b = set(27.5, 23.5); gear.mouse = { x: 21.5, z: 17.5, yaw: 0, t: 2, squeak: 0 }; run(.4); o.mouse = b.mood; o.fooled = Math.hypot(b.lx - gear.mouse.x, b.lz - gear.mouse.z) < 2; run(6); o.calm = b.mood !== 'chase' && stats.tagged === 0;
      // it throws at the last sound, so stepping away quietly makes it miss
      b = set(19.5, 17.5); noise(19.5, 17.5, 8); run(.7); noise(19.5, 17.5, 8); o.chase = b.mood; [me.x, me.z] = [18.5, 21.5]; run(5); o.missed = stats.tagged === 0; run(8); o.gave = b.mood !== 'chase'; return o; }""")
    check("Hushers see nothing, hear steps and creaks, and follow mice", h["blind"] == "patrol" and h["mouse"] == "curious" and h["fooled"] and h["calm"], h)
    check("rugs are silent, boards creak louder than plain floor", h["rug"][0] == "patrol" and h["rug"][1] == 0 and h["floor"][0] != "patrol" and h["creak"][1] > h["floor"][1] and h["sneak"] == ["patrol", 0], h)
    check("a Husher throws at the sound, not at you, and gives up", h["chase"] == "chase" and h["missed"] and h["gave"], h)
    n = p.evaluate("""() => ['spy', 'soldier', 'special'].map(d => { save.diff = d; fresh('library'); const r = [jobs().length, lampsNow.length, bots.length]; save.diff = 'spy'; return r; })""")
    check("harder levels add the storybook, a fifth lamp and more bots", n == [[2, 4, 5], [3, 4, 7], [3, 5, 8]], n)
    a = p.evaluate("""() => { save.diff = 'spy'; fresh('library'); const b = bots[0]; bots.forEach(b => { b.mood = 'asleep'; }); const bad = []; for (const m of mirrors) for (let a = 0; a < 4; a++) { m.a = a; for (let k = 0; k < 120; k++) { me.x = m.x + (Math.random() - .5) * 5; me.z = m.z + (Math.random() - .5) * 5; if (blocksAgent(Math.floor(me.x), Math.floor(me.z))) continue; const d = lookDir(Math.random() * 6.3, (Math.random() - .5)), h = trace(d, 60); if (h.legs.length > 5 || h.legs.some(l => l.to.some(v => !isFinite(v))) || h.legs.reduce((s, l) => s + l.t, 0) > 60.01) bad.push([m.x, a]); } } return bad.length; }""")
    check("bounces always end, even mirror to mirror", a == 0, a)
    check("no errors", not p.errors, p.errors or "")


def t_libraryphone(b):
    p = open_page(b, 844, 390, True); play_all(p, "touch", "library")
    r = p.evaluate("""() => { save.diff = 'spy'; fresh('library'); bots.forEach(b => { b.mood = 'asleep'; }); [me.x, me.z] = lampsNow[0].stand; me.yaw = UP; run(.2); hud(.016); const b = $('bUse'), a = mirrors[0].a, n = b.textContent; b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, pointerType: 'touch' })); run(.1); return [b.hidden, n, mirrors[0].a !== a]; }""")
    check("the Turn the mirror button turns it", r == [False, "Turn the mirror", True], r); check("no errors", not p.errors, p.errors or "")


def t_menu(b):
    """The way back to the arcade: a real button beside Start, only on the menu."""
    for name, w, h, touch in [("small phone", 667, 375, 1), ("phone", 844, 390, 1), ("phone upright", 390, 844, 1), ("small phone upright", 360, 640, 1), ("tablet", 1180, 820, 1), ("Chromebook", 1366, 768, 0)]:
        p = open_page(b, w, h, bool(touch))
        r = p.evaluate("""() => { const a = $('moreGames').getBoundingClientRect(), s = $('start').getBoundingClientRect(); const o = { big: a.height >= 44, seen: a.bottom <= innerHeight && s.bottom <= innerHeight, beside: Math.abs(a.top - s.top) < 70, in: a.right <= innerWidth }; card('brief'); o.brief = $('moreGames').hidden; return o; }""")
        check(f"{name}: More games is a big button beside Start, menu only", all(r.values()), "" if all(r.values()) else r)
        p.context.close()


def t_phone(b):
    p = open_page(b, 844, 390, True)
    play_all(p, "touch", "toystore")
    p.evaluate("() => { save.diff = 'spy'; }")
    p.evaluate("() => { fresh('toystore'); hud(.016); }"); p.tap("#tc"); p.evaluate("() => hud(.016)")
    check("tapping the job shows the list", p.is_visible("#list") and "back alley" in p.inner_text("#list"))
    check("no errors", not p.errors, p.errors or "")


def t_speed(b):
    p = open_page(b)
    r = p.evaluate("""() => { const o = []; for (const id of ['training', 'toystore', 'icecream', 'bikeshop', 'firestation', 'library']) { fresh(id); let calls = 0, tris = 0; if (level.jobs) { gear.mouse = { x: 5, z: 5, yaw: 0, t: 2, squeak: 1 }; if (level.bell) { mission.bell = 9; sendHelper(); } else if (level.story) { me.loud = 6; } else { mission.engine = true; grabHose(); for (let i = 0; i < 5; i++) addBot({ type: 'sweeper', loop: [level.engine.pads[i % 4]], raid: level.engine.grab[0] }); } }
      for (let i = 0; i < 70; i++) { do { me.x = 1.5 + Math.random() * (MAP_W - 3); me.z = 1.5 + Math.random() * (MAP_H - 3); } while (blocksAgent(Math.floor(me.x), Math.floor(me.z))); me.yaw = Math.random() * 6; for (let k = 0; k < 8; k++) balls[k] = { x: 5 + k, y: 1, z: 5, vx: 0, vy: 0, vz: 0, t: 0 }; showPulse({ x: 5, y: 1, z: 5, hit: 1, id: 'whisper', first: true }); draw(.016); calls = Math.max(calls, renderer.info.render.calls); tris = Math.max(tris, renderer.info.render.triangles); } o.push([id, calls, tris]); }
      fresh('toystore'); bots.forEach(b => { b.mood = 'chase'; }); let t = performance.now(); for (let i = 0; i < 1200; i++) { me.energy = 100; update(1 / 60); fx.length = 0; } o.push(+((performance.now() - t) / 1200).toFixed(3)); t = performance.now(); buildLevel(); o.push(Math.round(performance.now() - t)); return o; }""")
    kb = (ROOT / "dist" / "operation-bot-nap.html").stat().st_size / 1024
    check("under 120 draw calls and 80,000 triangles in every level", all(x[1] < 120 and x[2] < 80000 for x in r[:6]), r[:6])
    check("game rules take under 1 ms a frame with every bot chasing", r[6] < 1, f"{r[6]} ms")
    check("the store is built in under half a second", r[7] < 500, f"{r[7]} ms")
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
                check(f"{n} ran to the end", False, str(e)[:900])
        br.close()
    print(f"\n{sum(results)}/{len(results)} passed")
    sys.exit(0 if all(results) else 1)
