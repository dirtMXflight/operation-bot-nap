# Operation Bot Nap

A first-person spy laser-tag adventure for the dirtMXflight Arcade. Runaway bots are up past bedtime, and a junior agent with a laser gadget zaps them back to sleep. Plays with thumbs on a phone or tablet, and with a mouse, a trackpad or just the keyboard on a laptop.

**Status: two missions (v0.5).** Save the Toy Store and Save the Ice Cream Shop, each on Spy, Soldier and Special Forces, plus a small training room. Harder settings add jobs as well as sharper bots. Gear so far: three laser settings (Whisper, Popcorn, Prism), a wind-up mouse that lures bots, and a shield vest.

## Build and test

    python3 src/build.py            # writes dist/operation-bot-nap.html, one file that runs offline
    pip install playwright && python3 tests/run.py

`tests/run.py` takes names to run part of the suite: `rules aim keys touch mouse level levels gear mission shop phone shopphone layout speed`. `mission`, `shop`, `phone` and `shopphone` play whole missions on every difficulty, with keys and with touch.

## Where things are

| File | What it holds |
| --- | --- |
| `src/g1_core.js` | Settings and math |
| `src/g1_levels.js` | The text maps, bots and jobs of each level, plus walls, line of sight and paths |
| `src/g2_input.js` | Touch, mouse, trackpad and keyboard |
| `src/g3_play.js` | The agent, auto-aim, the laser, the bots and the mission. No drawing |
| `src/g4_scene.js` | The levels, the bots and effects in three.js |
| `src/g5_game.js` | Sounds, music, display, menus and the main loop |

Numbers worth tuning after a playtest: `DIFFS` in `g1_levels.js` (how hard the bots are), `ASSIST` (auto-aim), `LASERS` and `KINDS` (bots) in `g3_play.js`, and `readInput` (arrow and stick turning) and `lookDrag` (thumb look speed) in `g2_input.js`.

Three.js r128 is included under the MIT license.
