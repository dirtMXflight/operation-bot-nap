#!/usr/bin/env python3
"""Join the pieces into one HTML file that runs with no network.

    python3 src/build.py            writes dist/operation-bot-nap.html
"""
import pathlib

SRC = pathlib.Path(__file__).resolve().parent
OUT = SRC.parent / "dist" / "operation-bot-nap.html"
PARTS = ["g1_core.js", "g1_levels.js", "g2_input.js", "g3_play.js", "g4_scene.js", "g5_game.js"]


def read(name):
    return (SRC / name).read_text(encoding="utf-8")


def build():
    libs, game = read("three.js"), "\n".join(read(p) for p in PARTS)
    for name, js in (("three.js", libs), ("game", game)):
        if "</script" in js.lower():
            raise SystemExit(f"{name} contains a closing script tag, which would cut the page short")
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Operation Bot Nap</title>
<meta name="claude:search" content="Operation Bot Nap feel test: a spy laser-tag adventure where you zap runaway bots to sleep. Plays with touch, mouse, trackpad or keyboard only.">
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
<script>
"use strict";
{game}
</script>
</body>
</html>
"""
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(html, encoding="utf-8")
    print(f"{OUT.relative_to(SRC.parent)}  {OUT.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    build()
