# Operation Bot Nap

A first-person spy laser-tag adventure for the dirtMXflight Arcade. Runaway bots are up past bedtime, and a junior agent with a laser gadget zaps them back to sleep. Plays with thumbs on a phone or tablet, and with a mouse, a trackpad or just the keyboard on a laptop.

**Play:** https://dirtmxflight.github.io/operation-bot-nap/

**Five missions so far.** Save the Toy Store, Save the Ice Cream Shop, Save the Bike Shop, Save the Fire Station and Save the Library, each on Spy, Soldier and Special Forces, plus a small training room. Harder settings add jobs as well as sharper bots. Gear: four laser settings (Whisper, Popcorn, Prism, Stargazer), a wind-up mouse that lures bots, a shield vest, a dirt bike to ride in the Bike Shop, a fire hose in the Fire Station, and mirrors that bounce the laser in the Library. The web version has agent names and leaderboards, shared with Sky Spangled and Dust Devil MX.

**Running.** Hold Shift or X (or tap Run on a touch screen) for up to 3 seconds of speed. The bar takes 7 seconds to refill, and bots hear running from farther away. The numbers are in `RUN` in `src/g3_play.js`.

**The Library.** Its Hushers can't see but hear everything: rugs are silent, creaky boards are loud, and the Noise bar shows how far you can be heard. Story lamps hide around corners, so the laser has to bounce off a mirror. Each lamp has one right turn of its mirror (the tests check this) and the glass glints when you have it.

**Tilt to aim.** A setting on phones and tablets, off to start with. While Aim is on, turning the device moves the crosshair. iPhones and iPads ask permission first, and the claude.ai copy can't read motion at all.

**Fun modes.** Paint trails, Tiny bots and Moon bounce open after beating the target time in one, two and three different missions. Fun rounds never save a time or reach a leaderboard.

## Build and test

Clone [arcade-online](https://github.com/dirtMXflight/arcade-online) and [sky-spangled](https://github.com/dirtMXflight/sky-spangled) next to this repo first: the build reads the shared online layer, and the tests read the database rules.

    python3 src/build.py                        # offline file: dist/operation-bot-nap.html, no network needed
    python3 src/build.py index.html --online    # web copy
    python3 tests/run.py [name ...]             # the game's own tests; the names are listed at the top of the file
    python3 ../arcade-online/kit/release.py     # everything, with a pass/fail table (see RELEASE.md in arcade-online)

## Adding a mission

1. Add the level to `LEVELS` in `src/g1_levels.js` with the next `number` (1 to 12) and list it in the menu loop in `g5_game.js` and the two level lists in `g1_core.js`.
2. Its leaderboards need nothing else. The database rules already allow missions 1 to 12 (`bn_m1_...` to `bn_m12_...`). Never reuse or change a mission's number, because its times are stored under it.
3. Add it to the `shop`, `bikes`, `fire` and `library` style tests in `tests/run.py` and to `launchlink.ids` in `release.json`.

4. Its times show on [Launch Pad](https://github.com/dirtMXflight/dirtmxflight.github.io): add the mission's `spy`, `soldier` and `special` collections to Bot Nap's `leaders.boards` in `games.json` there.

A mission doesn't have to use the key, bell and exit jobs. The Fire Station has none of them: see `links` (poles and ladders between floors), `pups` and `engine` in its level. The Library uses `hush` (sound rules) and `story` (mirrors, lamps and the storyteller's desk).

## Where things are

| File | What it holds |
| --- | --- |
| `src/g1_core.js` | Settings and math |
| `src/g1_levels.js` | The text maps, bots and jobs of each level, plus walls, line of sight and paths |
| `src/g2_input.js` | Touch, mouse, trackpad and keyboard |
| `src/g3_play.js` | The agent, auto-aim, the laser, the bots and the mission. No drawing |
| `src/g4_scene.js` | The levels, the bots and effects in three.js |
| `src/g5_game.js` | Sounds, music, display, menus and the main loop |
| `src/bn_online.js` | Bot Nap's adapter for the shared online layer: its leaderboards, wording and security self-test |
| `online-config.js` | Database settings for the web copy. Not secret: the database rules protect the data |
| `index.html` | The web copy, built from `src/` |

Numbers worth tuning after a playtest: `DIFFS` in `g1_levels.js` (how hard the bots are), `ASSIST` (auto-aim), `LASERS` and `KINDS` (bots) in `g3_play.js`, and `readInput` (arrow and stick turning) and `lookDrag` (thumb look speed) in `g2_input.js`.

Three.js r128 is included under the MIT license.
