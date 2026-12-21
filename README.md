# Operation Bot Nap

A first-person spy laser-tag adventure for the dirtMXflight Arcade. Runaway bots are up past bedtime, and a junior agent with a laser gadget zaps them back to sleep. Plays with thumbs on a phone or tablet, and with a mouse, a trackpad or just the keyboard on a laptop.

**Status: feel test (v0.2).** One room, three bots, one gadget. This version only answers one question: is zapping bots fun on a phone, a tablet and a laptop?

## Build and test

    python3 src/build.py            # writes dist/operation-bot-nap.html, one file that runs offline
    pip install playwright && python3 tests/run.py

`tests/run.py` takes names to run part of the suite: `rules aim keys touch mouse layout speed`.

## Where things are

| File | What it holds |
| --- | --- |
| `src/g1_core.js` | Settings, math, the text map, walls, line of sight, bot paths |
| `src/g2_input.js` | Touch, mouse, trackpad and keyboard |
| `src/g3_play.js` | The agent, auto-aim, the laser and the bots. No drawing |
| `src/g4_scene.js` | The room, the bots and effects in three.js |
| `src/g5_game.js` | Sounds, display, menus and the main loop |

Numbers worth tuning after a playtest: `ASSIST` (auto-aim), `PULSE_GAP`, `PULSE_HEAT` and `COOL` (laser) in `g3_play.js`, and `readInput` (arrow and stick turning) and `lookDrag` (thumb look speed) in `g2_input.js`.

Three.js r128 is included under the MIT license.
