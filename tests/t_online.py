"""Operation Bot Nap end to end against the test database: picking a name, posting mission times to the Everyone
board and a special board, touch and laptop times kept apart, the leaderboard screen, the offline queue, the
update banner, names shared with the other games on the same web address, deleting an agent in every game, the
moderator's self-test and the rules' lookup limits."""
import asyncio, json, sys
from playwright.async_api import async_playwright
from common import Checks, SITE, bad_logs, browser, claim, device, mock_dump, mock_reset, mock_stats, moderator, win

BOARD = "Nap Test Board 2026"
ck = Checks()


async def rows(page, coll, board="everyone"):
    return await page.evaluate("async ([b, c]) => (await fetchBoard(b, c)).map(r => r.n + '|' + r.t)", [board, coll])


async def main():
    async with async_playwright() as p:
        br = await browser(p); mock_reset()
        mctx, mod, mlogs = await moderator(br, BOARD)
        ck("special board created", "is ready" in await mod.inner_text("#admOut"))
        await mod.fill("#admMinV", "1"); await mod.click("#admMin"); await mod.wait_for_timeout(300)
        d = mock_dump()
        ck("minimum version goes to config/botnap and no other game's", d.get("config/botnap", {}).get("minVer", {}).get("int") == 1 and "config/app" not in d and "config/ddmx" not in d)

        actx, A, alogs = await device(br)
        ck("first launch asks for an agent name", await A.is_visible("#online") and "pick your agent name" in (await A.inner_text("#olTitle")).lower())
        await A.evaluate("() => { $('start').click(); }"); await A.wait_for_timeout(200)
        await A.keyboard.press("Escape"); await A.keyboard.press("Enter"); await A.wait_for_timeout(100)
        ck("Start, Escape and Enter wait for a name", await A.is_visible("#online") and await A.evaluate("() => state === 'menu' && cardKind === 'menu'"))
        await A.evaluate("() => { save.best.toystore = { keys: 99.9 }; writeSave(); }")
        code = await claim(A, "Golden Falcon")
        d = mock_dump()
        ck("name stored and on the Everyone board", "pilots/golden-falcon" in d and "boards/everyone/members/golden-falcon" in d)
        ck("times set before picking a name move to the new name", await A.evaluate("() => save.cur === 'Golden Falcon' && save.best.toystore.keys === 99.9 && Object.keys(save.agents).length === 1"))
        ck("recovery code is never stored readable", code not in json.dumps(d))
        await A.click("#olJoinB"); await A.fill("#olFam", BOARD.lower().replace(" ", "-")); await A.keyboard.press("Enter"); await A.wait_for_timeout(700)
        ck("special board joined, and Enter in the box works", "You joined Test Family" in await A.inner_text("#olBody"))
        fam = await A.evaluate("b => boardIdOf(b)", BOARD)
        await A.click("#olPlay"); await A.wait_for_timeout(200)
        ck("Play now opens the briefing", await A.evaluate("() => cardKind === 'brief' && $('online').hidden"))

        # times
        await win(A, secs=61.234)
        ck("a win posts the time and says so", "Time saved to the Laptop leaderboards on your 2 boards" in await A.inner_text("#rOnline"), await A.inner_text("#rOnline"))
        ck("the time is on Everyone and the special board", await rows(A, "bn_m1_spy_keys") == ["Golden Falcon|61234"] and await rows(A, "bn_m1_spy_keys", fam) == ["Golden Falcon|61234"])
        stored = mock_dump()["boards/everyone/bn_m1_spy_keys/golden-falcon"]
        ck("only name, time, date and version are stored", sorted(stored) == ["d", "g", "n", "t", "v"], stored)
        await win(A, secs=70); ck("a slower time doesn't replace it", await rows(A, "bn_m1_spy_keys") == ["Golden Falcon|61234"])
        await win(A, secs=50, used="mouse"); ck("a faster mouse time does", await rows(A, "bn_m1_spy_keys") == ["Golden Falcon|50000"])
        await win(A, secs=80, used="touch"); ck("touch times go to their own list", await rows(A, "bn_m1_spy_touch") == ["Golden Falcon|80000"] and await rows(A, "bn_m1_spy_keys") == ["Golden Falcon|50000"])
        await win(A, "icecream", "special", 95); ck("mission 2 on Special Forces has its own list", await rows(A, "bn_m2_special_keys") == ["Golden Falcon|95000"])
        await win(A, "bikeshop", "spy", 61); ck("mission 3 has its own list", await rows(A, "bn_m3_spy_keys") == ["Golden Falcon|61000"])
        await win(A, "firestation", "spy", 62); ck("mission 4 has its own list", await rows(A, "bn_m4_spy_keys") == ["Golden Falcon|62000"])
        await win(A, "library", "spy", 63); ck("mission 5 has its own list", await rows(A, "bn_m5_spy_keys") == ["Golden Falcon|63000"])
        await win(A, secs=9); ck("an impossible time isn't sent", "too fast" in await A.inner_text("#rOnline") and await A.evaluate("() => ol.queue.length") == 0)
        await win(A, "training", "spy", 40); ck("the training room has no leaderboard", not await A.is_visible("#rOnline") and not await A.is_visible("#lbWon") and not [k for k in mock_dump() if "undefined" in k])

        # leaderboard screen
        await win(A, "icecream", "special", 99); await A.click("#lbWon"); await A.wait_for_timeout(700)
        t = await A.evaluate("() => [lb.map, lb.sp, lb.ctl, $('lbBody').textContent, [...$('lbMap').options].map(o => o.textContent).join(), [...$('lbSp').options].map(o => o.textContent).join()]")
        ck("See the leaderboard opens the mission just played", t[:3] == ["icecream", "special", "keys"] and "Golden Falcon" in t[3] and "1:35.0" in t[3], t)
        ck("missions and difficulties are listed", t[4:] == ["Toy Store,Ice Cream Shop,Bike Shop,Fire Station,Library", "Spy,Soldier,Special Forces"], t[4:])
        await A.keyboard.press("Escape"); ck("Escape closes the leaderboard and stays on the results", await A.evaluate("() => $('board').hidden && cardKind === 'won'"))

        # offline queue
        await actx.set_offline(True); await win(A, "icecream", "spy", 44)
        ck("offline: the time waits", "offline" in (await A.inner_text("#rOnline")).lower() and await A.evaluate("() => ol.queue.length") == 1)
        await actx.set_offline(False); await A.evaluate("() => { dispatchEvent(new Event('online')); }"); await A.wait_for_timeout(1200)
        ck("back online: it posts", await rows(A, "bn_m2_spy_keys") == ["Golden Falcon|44000"])

        # a brother or sister on the same device
        await A.click("#home"); await A.click("#riderNew"); await A.wait_for_timeout(200); await claim(A, "Rusty Pickle 7"); await A.click("#olClose")
        ck("a second agent starts with clean records", await A.evaluate("() => save.cur === 'Rusty Pickle 7' && !save.best.toystore && !!save.agents['Golden Falcon'].best.toystore"))
        await A.select_option("#riderSel", "Golden Falcon"); await A.reload(); await A.wait_for_timeout(1500)
        ck("the chosen agent is remembered", await A.evaluate("() => save.cur === 'Golden Falcon' && save.best.toystore.mouse === 50 && $('online').hidden"))
        ck("status line names the agent and boards", "Playing as Golden Falcon on Everyone + 1 special board" in await A.inner_text("#olStatus"), await A.inner_text("#olStatus"))

        # update banner
        await mod.fill("#admMinV", "99"); await mod.click("#admMin"); await mod.wait_for_timeout(300)
        octx, old, _ = await device(br); await old.wait_for_timeout(400)
        ck("an old version sees the Refresh banner", await old.evaluate("() => !$('updBanner').hidden")); await octx.close()
        await mod.fill("#admMinV", "1"); await mod.click("#admMin"); await mod.wait_for_timeout(300)

        # a pilot from Sky Spangled on the same web address
        ectx, E, elogs = await device(br)
        sky = await E.evaluate("""async () => { const S = await signUpAnon(), nm = 'Swift Narwhal 42', pid = pilotId(nm), code = genCode(), h = keyHashOf(code), gid = randId(16), d = today();
          await fsCommit(S, [wCreate(P.pilot(pid), { name: nm, gid, n: 1, lu: S.uid, created: d, seen: d }), wCreate(P.link(pid, S.uid), { k: h, g: gid, d, dv: 'computer' }), wCreate(P.key(h), { p: pid, g: gid }), wSet(P.priv(pid), { h })]);
          await fsCommit(S, [wCreate(P.member('everyone', pid), { n: nm, g: gid, d })]);
          await fsCommit(S, [wCreate(P.time('everyone', 't_canyon_regular_keys', pid), { n: nm, g: gid, t: 100000, pen: 0, pl: 'racer', d, v: 14 }), wCreate(P.time('everyone', 'dd_pine_regular_touch', pid), { n: nm, g: gid, t: 100000, pl: 'bike', d, v: 9 })]);
          const chId = randId(20); await fsCommit(S, [wCreate('ch/' + chId, { by: pid, n: nm, map: 'canyon', sp: 'regular', pl: 'racer', ctl: 'keys', t: 100000, pen: 0, g: '1:', d, v: 14 })]);
          localStorage.setItem('skyspangled.online.v1', JSON.stringify({ v: 2, auth: { uid: S.uid, refresh: S.refresh }, pilots: [{ id: pid, name: nm, gid, code, h, boards: [] }], queue: [], myCh: [chId] })); localStorage.removeItem('operationbotnap.online.v1');
          return { pid, chId, raw: localStorage.getItem('skyspangled.online.v1') }; }""")
        await E.reload(); await E.wait_for_timeout(1700)
        ck("a Sky Spangled pilot is ready here with no code", await E.evaluate("() => hasPilot() && save.cur === 'Swift Narwhal 42' && $('online').hidden"))
        await win(E, secs=40); ck("it posts mission times under the same name", "Swift Narwhal 42|40000" in await rows(E, "bn_m1_spy_keys"))
        ck("the other game's save is never written", await E.evaluate("() => localStorage.getItem('skyspangled.online.v1')") == sky["raw"])
        await E.evaluate("() => showOnline('pilot')"); await E.wait_for_timeout(300); await E.click("#olDel"); await E.click("#olDelYes")
        await E.wait_for_function("() => /was deleted/.test($('olBody').textContent)", timeout=20000)
        left = [k for k in mock_dump() if sky["pid"] in k or sky["chId"] in k]
        ck("deleting an agent clears all three games", not left, left)

        # moderator
        await mod.click("#admUse"); await mod.wait_for_timeout(300); await mod.click("#admTest")
        await mod.wait_for_function("() => /check\\(s\\) failed|All security checks passed/.test($('admOut').textContent)", timeout=60000)
        st = await mod.inner_text("#admOut"); ck("security self-test all pass", "All security checks passed" in st, [x for x in st.split("\n") if "FAIL" in x])
        await mod.select_option("#admColl", "bn_m1_spy_keys"); await mod.click("#admPub"); await mod.click("#admTimes"); await mod.wait_for_timeout(500)
        await mod.click("#admOut [data-t='golden-falcon']"); await mod.wait_for_timeout(500)
        ck("the moderator can remove one time", await rows(A, "bn_m1_spy_keys") == [])
        await mod.click("#admExit"); ck("leaving the moderator page goes back to the menu", await mod.evaluate("() => !$('card').hidden && cardKind === 'menu'"))

        s = mock_stats(); ck("rule lookups stay within limits (10 a write, 20 a batch)", s["lookupsMaxOp"] <= 10 and s["lookupsMaxBatch"] <= 20, s)
        for nm, lg in (("moderator", mlogs), ("A", alogs), ("E", elogs)): ck("no page errors or outside requests: " + nm, not bad_logs(lg), bad_logs(lg)[:4])
        await br.close()
    ck.exit("online")

asyncio.run(main())
