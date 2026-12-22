"""Finds the shared arcade test kit (arcade-online/kit) for the online tests. The game's own tests are in run.py.

Online tests use the web copy at ARCADE_SITE (default http://127.0.0.1:9160/index.html) and the test database at
ARCADE_MOCK (:9150). arcade-online/kit/release.py builds the copies and starts both servers."""
import os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.environ.get("ARCADE_KIT") or os.path.normpath(os.path.join(HERE, "..", "..", "arcade-online", "kit"))
if not os.path.isfile(os.path.join(KIT, "arcadetest.py")):
    sys.exit("Missing the arcade test kit: clone https://github.com/dirtMXflight/arcade-online next to this repo (looked in " + KIT + ")")
sys.path.insert(0, KIT)
from arcadetest import *   # noqa: E402,F401,F403


async def moderator(br, board=None):
    """Sign in on the moderator page of the test copy, and make a special board when a code is given."""
    ctx, mod, logs = await device(br, url=SITE + "#admin")
    await mod.fill("#admEmail", "mod@test.local"); await mod.fill("#admPass", "modpass123"); await mod.click("#admSign"); await mod.wait_for_timeout(400)
    if board:
        await mod.fill("#admFam", board); await mod.click("#admUse"); await mod.wait_for_timeout(300)
        await mod.fill("#admName", "Test Family"); await mod.click("#admCreate"); await mod.wait_for_timeout(400)
    return ctx, mod, logs


async def claim(page, name):
    """Claim a name through the picker: 'Rusty Pickle 7'."""
    parts = name.split(" ")
    await page.evaluate("p => { pick.t = ''; pick.a = p[0]; pick.n = p[1]; pick.num = p[2] || ''; renderOnline(); }", parts)
    await page.click("#olClaim"); await page.wait_for_selector("#olDone", timeout=8000)
    code = (await page.inner_text(".olcode")).strip()
    await page.click("#olDone"); await page.wait_for_selector("#olPlay")
    return code


async def win(page, level="toystore", diff="spy", secs=60.0, used="keys"):
    """Finish a mission at a chosen time and wait for the results card."""
    await page.evaluate("""([level, diff, secs, used]) => { ['online', 'board', 'share'].forEach(id => { $(id).hidden = true; }); save.diff = diff;
      openLevel(level); startRound(false); loopOn = false; inp.used = { touch: used === 'touch', mouse: used === 'mouse', keys: used === 'keys' }; roundT = secs; finishRound(true); }""", [level, diff, secs, used])
    await page.wait_for_function("() => cardKind === 'won' && !$('card').hidden", timeout=8000)
    await page.wait_for_timeout(900)
