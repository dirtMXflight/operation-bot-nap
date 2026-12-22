"""The online screens on every phone and tablet size: the name picker's Claim button is on screen without scrolling,
nothing runs off sideways, long screens scroll by touch, and the menu still shows its Start button."""
import asyncio
from playwright.async_api import async_playwright
from common import Checks, PHONE_SIZES, TABLETS, browser, claim, device, mock_reset

SIZES = [(n, w, h, None) for n, w, h in PHONE_SIZES] + TABLETS
FIT = "sel => { const e = $(sel).getBoundingClientRect(); return e.width > 0 && e.top >= 0 && e.bottom <= innerHeight && e.left >= 0 && e.right <= innerWidth; }"
WIDE = "id => $(id).scrollWidth <= $(id).clientWidth + 1"


async def main():
    ck = Checks()
    async with async_playwright() as p:
        br = await browser(p); mock_reset()
        for name, w, h, ua in SIZES:
            ctx, q, logs = await device(br, w=w, h=h, mobile=True, ua=ua, wait=900); bad = []
            if not await q.evaluate(FIT, "olClaim"): bad.append("Claim needs a scroll")
            if not await q.evaluate(WIDE, "online"): bad.append("picker too wide")
            await claim(q, "Golden Falcon" if name == SIZES[0][0] else f"Golden Otter {SIZES.index((name, w, h, ua)) + 2}")
            if not await q.evaluate(WIDE, "online"): bad.append("My agent too wide")
            await q.evaluate("() => { $('online').hidden = true; menu(); }")
            if not await q.evaluate(FIT, "start"): bad.append("Start hidden on the menu")
            if not await q.evaluate(WIDE, "card"): bad.append("menu too wide")
            await q.evaluate("() => showBoard()"); await q.wait_for_timeout(250)
            if not await q.evaluate(WIDE, "board"): bad.append("leaderboard too wide")
            await q.evaluate("() => { $('board').hidden = true; $('privacy').hidden = false; }")
            r = await q.evaluate("() => { const e = $('privacy'); e.scrollTop = 1e5; return [getComputedStyle(e).touchAction, $('privClose').getBoundingClientRect().bottom <= innerHeight + 1]; }")
            if r != ["pan-y", True]: bad.append("privacy can't scroll to its button")
            if [x for x in logs if "PAGEERROR" in x]: bad.append(logs[:2])
            ck(f"{name} {w}x{h}: online screens fit", not bad, bad); await ctx.close()
        await br.close()
    ck.exit("online layout")

asyncio.run(main())
