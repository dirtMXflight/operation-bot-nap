#!/usr/bin/env python3
"""Join the pieces into one HTML file.

    python3 src/build.py                        offline file: dist/operation-bot-nap.html, no network requests, online features off
    python3 src/build.py index.html --online    web copy: also loads online-config.js from next to it
    --core PATH      the shared online layer (default: ../../arcade-online/online_core.js, a clone of
                     https://github.com/dirtMXflight/arcade-online next to this repo; or set ARCADE_ONLINE_CORE)
    --rules PATH     also writes src/firestore.rules from the shared rules, with the name pattern
                     filled in, for the test database (arcade-online/kit/mockfb.js)

online_core.js is never edited or copied here. Its version and a short SHA-256 are stamped into the page.
"""
import argparse, hashlib, os, pathlib, re

SRC = pathlib.Path(__file__).resolve().parent
PARTS = ["g1_core.js", "g1_levels.js", "g2_input.js", "g3_play.js", "g4_scene.js", "g5_game.js"]


def read(name):
    return (SRC / name).read_text(encoding="utf-8")


def read_core(path):
    path = pathlib.Path(path or os.environ.get("ARCADE_ONLINE_CORE") or SRC / "../../arcade-online/online_core.js")
    if not path.is_file():
        raise SystemExit(f"Missing the shared online layer: clone https://github.com/dirtMXflight/arcade-online next to this repo, or pass --core PATH (looked for {path})")
    code = path.read_text(encoding="utf-8")
    ver = (re.search(r"core version ([0-9.]+)", code) or [None, "?"])[1]
    return code, f"online_core.js {ver} (sha256 {hashlib.sha256(code.encode()).hexdigest()[:12]}) from github.com/dirtMXflight/arcade-online"


def write_rules(rules_in, core):
    """Fill the name pattern into the shared rules, the same way Sky Spangled's build does."""
    words = {k: "|".join(re.findall(r"'([A-Za-z]+)'", re.search(rf"const {k} = \[(.*?)\];", core, re.S)[1])) for k in ("NAME_TITLES", "NAME_ADJ", "NAME_NOUN")}
    pattern = f"^(({words['NAME_TITLES']}) )?({words['NAME_ADJ']}) ({words['NAME_NOUN']})( ([2-9]|[1-9][0-9]))?$"
    (SRC / "firestore.rules").write_text(pathlib.Path(rules_in).read_text(encoding="utf-8").replace("NAME_PATTERN_HERE", pattern), encoding="utf-8")


def build():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("out", nargs="?", default=str(SRC.parent / "dist" / "operation-bot-nap.html"))
    ap.add_argument("--online", action="store_true")
    ap.add_argument("--core")
    ap.add_argument("--rules")
    a = ap.parse_args()
    core, stamp = read_core(a.core)
    libs, game = read("three.js"), "\n".join([*(read(p) for p in PARTS), f"/* {stamp} */", core, read("bn_online.js")])
    for name, js in (("three.js", libs), ("game", game)):
        if "</script" in js.lower():
            raise SystemExit(f"{name} contains a closing script tag, which would cut the page short")
    config = '<script src="online-config.js"></script>\n' if a.online else ""
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Operation Bot Nap</title>
<meta name="description" content="Operation Bot Nap: a spy laser-tag adventure. Sneak through the town's shops at night and zap runaway bots to sleep.">
<meta name="claude:search" content="Operation Bot Nap: a spy laser-tag adventure where you zap runaway bots to sleep. Plays with touch, mouse, trackpad or keyboard only.">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="theme-color" content="#0b1230">
<meta name="mobile-web-app-capable" content="yes">
<style>
{read('fonts.css')}
{read('style.css')}
</style>
</head>
<body>
{read('body.html')}
<script>
{libs}
</script>
{config}<script>
"use strict";
{game}
</script>
</body>
</html>
"""
    out = pathlib.Path(a.out)
    out.parent.mkdir(exist_ok=True)
    out.write_text(html, encoding="utf-8")
    if a.rules:
        write_rules(a.rules, core)
    print(f"{out.name}  {out.stat().st_size / 1024:.0f} KB  {'web' if a.online else 'offline'}  {stamp}")


if __name__ == "__main__":
    build()
