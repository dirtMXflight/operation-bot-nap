"""A hacked client writing straight to the test database, aimed at Bot Nap's paths (bn_ times, config/botnap) and at
keeping the three games' lists apart. The shared paths (names, keys, links, boards) are covered by
arcade-online/kit/t_redteam_shared.py. Also: a tampered save and odd addresses must never break or fool the page."""
import asyncio, json, sys
from playwright.async_api import async_playwright
from common import Checks, SITE, browser, device, mock_reset, moderator

BOARD = "Nap Test Board 2026"
ALLOWED = {"claim", "join", "realTime", "fasterTime", "atTheMinimum", "mission12", "library", "joinBoard", "boardTime"}
HACKS = r"""async BOARD => {
  const out = {}, fam = boardIdOf(BOARD), E = 'everyone', S = await signUpAnon(), T = await signUpAnon(), d = today();
  const go = async (s, w) => { try { await fsCommit(s, w); return 'ALLOWED'; } catch (e) { return 'denied ' + e.status; } };
  const nm = 'Rusty Pickle ' + (10 + randInt(80)), pid = pilotId(nm), gid = randId(16), h = keyHashOf(genCode());
  out.claim = await go(S, [wCreate(P.pilot(pid), { name: nm, gid, n: 1, lu: S.uid, created: d, seen: d }), wCreate(P.link(pid, S.uid), { k: h, g: gid, d, dv: 'computer' }), wCreate(P.key(h), { p: pid, g: gid }), wSet(P.priv(pid), { h })]);
  const K = 'bn_m1_spy_keys', K2 = 'bn_m2_soldier_touch', time = x => Object.assign({ n: nm, g: gid, t: 60000, d, v: 1 }, x || {}), put = (c, x, s) => go(s || S, [wCreate(P.time(E, c, pid), time(x))]), over = x => go(S, [wSet(P.time(E, K, pid), time(x))]);
  out.notOnTheBoard = await put(K);
  out.join = await go(S, [wSet(P.member(E, pid), { n: nm, g: gid, d })]);
  out.realTime = await put(K); out.fasterTime = await over({ t: 50000 }); out.slowerTime = await over({ t: 55000 }); out.sameTime = await over({ t: 50000 });
  out.tooFast = await over({ t: 14999 }); out.zero = await over({ t: 0 }); out.negative = await over({ t: -5 });
  out.extraField = await over({ t: 40000, admin: true }); out.wrongName = await over({ t: 40000, n: 'Captain Cool' }); out.wrongGen = await over({ t: 40000, g: randId(16) }); out.htmlName = await over({ t: 40000, n: '<img src=x>' });
  out.missingDate = await go(S, [wSet(P.time(E, K, pid), (() => { const x = time({ t: 40000 }); delete x.d; return x; })())]);
  out.overAnHour = await put(K2, { t: 3600001 }); out.decimal = await put(K2, { t: 60000.5 }); out.text = await put(K2, { t: '60000' }); out.badDate = await put(K2, { d: 'yesterday' }); out.textVersion = await put(K2, { v: 'v1' });
  out.atTheMinimum = await put(K2, { t: 15000 }); out.mission12 = await put('bn_m12_special_touch');
  const L = 'bn_m5_special_keys'; out.libraryTooFast = await put(L, { t: 14999 }); out.library = await put(L); out.libraryOverwrittenByAnother = await go(T, [wSet(P.time(E, L, pid), time({ t: 30000 }))]); out.librarySlower = await go(S, [wSet(P.time(E, L, pid), time({ t: 70000 }))]); out.libraryLampsField = await go(S, [wSet(P.time(E, L, pid), time({ t: 40000, lamps: 5 }))]);
  for (const c of ['bn_m0_spy_keys', 'bn_m13_spy_keys', 'bn_m01_spy_keys', 'bn_m1_boss_keys', 'bn_m1_regular_keys', 'bn_m1_spy_mouse', 'BN_m1_spy_keys', 'bn_m1_spy_keys_x', 'xbn_m1_spy_keys', 'bn_toystore_spy_keys', 'm1_spy_keys', 'bn_']) out['list ' + c] = await put(c);
  out.botNapTimeInSky = await put('t_canyon_regular_keys', { t: 100000 }); out.botNapTimeInDustDevil = await put('dd_pine_regular_keys', { t: 100000 });
  out.skyShaped = await put('bn_m3_spy_keys', { pen: 0, pl: 'racer' }); out.dustDevilShaped = await put('bn_m3_spy_keys', { pl: 'bike' });
  out.otherPersonsTime = await go(T, [wSet(P.time(E, K, pid), time({ t: 30000 }))]); out.someoneElsesId = await go(S, [wCreate(P.time(E, K, 'captain-golden-falcon'), time())]);
  out.deleteOthers = await go(T, [wDel(P.time(E, K, pid))]);
  out.boardNotJoined = await go(S, [wCreate(P.time(fam, K, pid), time())]); out.joinBoard = await go(S, [wCreate(P.member(fam, pid), { n: nm, g: gid, d })]); out.boardTime = await go(S, [wCreate(P.time(fam, K, pid), time())]);
  try { await fsQuery(T, P.board('f' + sha256hex('nope').slice(0, 31)), K, 't', 5); out.readUnknownBoard = 'ALLOWED'; } catch (e) { out.readUnknownBoard = 'denied ' + e.status; }
  out.setMinVersion = await go(S, [wSet('config/botnap', { minVer: 0 })]); out.setSkyMinVersion = await go(S, [wSet('config/app', { minVer: 0 })]);
  try { await httpJson(fsRoot() + '/' + P.board(E) + '/' + K, {}); out.readSignedOut = 'ALLOWED'; } catch (e) { out.readSignedOut = 'denied ' + e.status; }
  return out; }"""


async def main():
    ck = Checks()
    async with async_playwright() as p:
        br = await browser(p); mock_reset(); await moderator(br, BOARD)
        ctx, A, _ = await device(br)
        for k, v in (await A.evaluate(HACKS, BOARD)).items():
            ck(("real player allowed: " if k in ALLOWED else "hacked client refused: ") + k, (v == "ALLOWED") == (k in ALLOWED), v)
        # a tampered save on this device
        for label, bad in (("script names", {"agents": {"<img src=x onerror=alert(1)>": {"best": {}}, "__proto__": {"best": {}}}, "cur": "<b>"}), ("wrong types", {"agents": [1, 2], "cur": 7, "level": "__proto__", "diff": {}, "best": "x"}),
                           ("odd times", {"agents": {"Golden Falcon": {"best": {"toystore": {"keys": "<b>1</b>", "touch": -4, "mouse": 1e999}}}}, "cur": "constructor"}), ("odd library times", {"agents": {"Golden Falcon": {"best": {"library": {"keys": "<b>1</b>", "special_keys": -9}, "library<img>": {"keys": 1}}}}, "level": "library"}), ("empty", {"agents": {}})):
            await A.evaluate("s => { localStorage.setItem('operationbotnap.v0', s); }", json.dumps(bad).replace("Infinity", "1e999"))
            c, P2, logs = ctx, A, []
            A.on("pageerror", lambda e: logs.append(str(e))); await A.reload(); await A.wait_for_timeout(900)
            r = await A.evaluate("() => { const b = save.best.toystore || {}; return [typeof save.cur, Object.keys(b).length, document.querySelectorAll('#card img, #online img').length, !!LEVELS[levelId], !!DIFFS[save.diff]]; }")
            ck("tampered save handled: " + label, r == ["string", 0, 0, True, True] and not logs, (r, logs))
        # odd addresses
        for h in ("#admin%3Cscript%3E", "#ch=AAAA~x", "?map=__proto__", "?map=library%22%3E%3Cimg%20src%3Dx%3E", "?map=%3Cimg%20src%3Dx%3E", "#" + "A" * 5000):
            c, q, logs = await device(br, url=SITE + h, wait=900)
            r = await q.evaluate("() => [document.scripts.length, !!LEVELS[levelId], document.querySelectorAll('img').length]")
            ck("odd address handled: " + h[:30], r == [3, True, 0] and not [x for x in logs if "PAGEERROR" in x], (r, logs[:2])); await c.close()
        # tips on a touch screen: a tap still works, a hold shows the tip and doesn't click
        c, t, _ = await device(br, w=844, h=390, mobile=True)
        await t.evaluate("() => { $('online').hidden = true; }"); await t.locator("#lbBtn").scroll_into_view_if_needed(); await t.tap("#lbBtn"); await t.wait_for_timeout(300)
        ck("a tap opens the leaderboard", await t.is_visible("#board")); await t.evaluate("() => { $('board').hidden = true; }")
        await t.locator("#shareBtn").scroll_into_view_if_needed(); box = await t.locator("#shareBtn").bounding_box(); cdp = await c.new_cdp_session(t)
        await cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": box["x"] + 20, "y": box["y"] + 15}]}); await t.wait_for_timeout(800)
        tip = await t.evaluate("() => { const x = document.querySelector('.tipbox'); return x && !x.hidden ? x.textContent : ''; }")
        await cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []}); await t.wait_for_timeout(300)
        ck("press and hold shows a tip and doesn't press", len(tip) > 10 and not await t.is_visible("#share"), tip)
        await br.close()
    ck.exit("red team")

asyncio.run(main())
