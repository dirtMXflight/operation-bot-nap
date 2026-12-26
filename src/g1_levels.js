/* ======================================================================
   Part 1b: levels. Each one is a text map you can sketch on graph paper,
   one letter per square meter, plus lists of bots, lamps and jobs.

     #  wall                     S  tall shelf (hides you standing)
     C  crate, D  counter, W  workbench (low: they hide you sneaking)
     B  giant stuffed bear       G  the bots' charging station
     T  play tunnel: you duck through, bots don't fit
     K  door that needs the key  X  door that opens when the power is off
     O  diner table (low)        F  steel freezer rack       H  garden hedge
     N  giant ice cream cone     I  icy floor: slow to start and slow to stop
     Q  bike on a stand, always two letters side by side (low)
     J  stack of tires (tall)    Y  hay bale (low)
     M  bunk bed, always two letters side by side (tall)
     L  rug: quiet to walk on     Z  creaky boards: loud, even sneaking   E  a mirror on a stand
     R  the fire engine (tall)   U  fire hydrant (low)     V  low wall around a roof
     P  the agent's starting spot                         .  floor
   ====================================================================== */
const ROOM_H = 3.2, TUNNEL_H = 1.1;
const TALL = { '#': ROOM_H, S: 2.2, C: 1.0, D: 1.0, W: 0.95, B: 2.0, G: 1.9, O: 0.9, F: 2.1, H: 2.0, N: 2.6, Q: 0.95, J: 1.7, Y: 0.9, M: 1.75, R: 2.3, U: 0.9, V: 0.8, T: ROOM_H, K: ROOM_H, X: ROOM_H };
const UP = 0, DOWN = Math.PI, LEFT = Math.PI / 2, RIGHT = -Math.PI / 2;     // headings on the map

/* ---------- how hard the bots are ----------
   hurt    energy lost to one static ball          react  seconds before a bot that spots you throws
   gap     seconds between throws                  speed  how fast static flies, meters a second
   lead    0 throws at you, 1 throws where you're going
   notice  how quickly they're sure they saw you   range  how far they see, in meters
   ears    how far a laser pulse is heard          tough  extra hits to fall asleep
   ring    seconds in a Lookout's sight before it rings    helpers  most that can come
   circle  size of the auto-aim circle             time   seconds to beat, for the mission */
const DIFFS = {
  spy: { name: 'Spy', rank: 0, say: 'Quiet and clever. Bots are slow to notice you.', hurt: 12, react: 0.9, gap: 1.9, speed: 6.5, lead: 0, notice: 1, range: 13, ears: 6, tough: 0, ring: 2.5, helpers: 2, circle: 1, time: 180 },
  soldier: { name: 'Soldier', rank: 1, say: 'Sharper bots, one more of them, and an extra job.', hurt: 12, react: 0.75, gap: 1.6, speed: 7.5, lead: 0.4, notice: 1.4, range: 14, ears: 8, tough: 1, ring: 1.8, helpers: 3, circle: 0.85, time: 150 },
  special: { name: 'Special Forces', rank: 2, say: 'Fast, tough bots. Never let the bell finish ringing.', hurt: 16, react: 0.5, gap: 1.2, speed: 9, lead: 0.8, notice: 1.9, range: 15, ears: 9, tough: 2, ring: 1.5, helpers: 4, circle: 0.67, time: 120 }
};
const diff = () => DIFFS[save.diff];

const LEVELS = {
  training: {
    name: 'Training room', short: 'Training room', face: RIGHT, view: [10.5, 14.5, UP],
    map: [
      '######################',
      '#....................#',
      '#..S....CC......S....#',
      '#..S............S....#',
      '#..S............S....#',
      '#.......CC...........#',
      '#............####....#',
      '#...C........#.......#',
      '#...C........#.......#',
      '#............#.......#',
      '#..SSS.......#..CC...#',
      '#............#.......#',
      '#.......C....#.......#',
      '#######............C.#',
      '#.P..................#',
      '######################'
    ],
    bots: [
      { type: 'sweeper', loop: [[11.5, 9.5], [11.5, 4.5], [6.5, 4.5], [6.5, 9.5]] },
      { type: 'sweeper', loop: [[18.5, 2.5], [18.5, 5.5], [13.5, 4.5], [13.5, 1.5]] },
      { type: 'lookout', loop: [[17.5, 8.5]], face: 4 }
    ],
    lamps: [[3.4, 14.5], [6, 3.5], [15, 3], [8.5, 9], [17.5, 9], [5, 13], [15, 13.2]],
    zones: [], windows: [[11, 1.02, 0], [5.5, 1.02, 0], [1.02, 12.5, 1]], signs: []
  },

  toystore: {
    name: 'Save the Toy Store', short: 'Toy Store', number: 1, face: UP, view: [15.5, 23.4, UP],
    map: [
      '################################',
      '#..............................#',
      '#.C............................#',
      '#.....CC.......C......CC.......#',
      '####X###########################',
      '#.........#..........#.........#',
      '#..SSSS...#.WWW......#...S.....#',
      '#.........K......GG..#...S.....#',
      '#..SSSS...#......GG..#....WWW..#',
      '#.........#..........#.........#',
      '#..SSSS.CC#.W........#.......S.#',
      '#.........#.W....C...#..C....S.#',
      '#.........#..........#.........#',
      '##..#########K########..####..##',
      '#..............................#',
      '#..............................#',
      '##T#####..DDDDDDDDDDDD..########',
      '##T#...........................#',
      '##T#...........................#',
      '#..............................#',
      '#..SSS...CC...SSSS..CC...SSSS..#',
      '#..............................#',
      '#.B..SSSS...CC..SSSS..CC..SSS..#',
      '#..............................#',
      '####..##########################',
      '#........#######################',
      '#...P....#######################',
      '################################'
    ],
    bots: [
      { type: 'sweeper', loop: [[10.5, 18.5], [5.5, 18.5], [7.5, 21.5], [11.5, 21.5]] },
      { type: 'sweeper', loop: [[18.5, 21.5], [28.5, 21.5], [28.5, 18.5], [18.5, 18.5]] },
      { type: 'lookout', loop: [[15.5, 14.5]], face: DOWN },
      { type: 'sweeper', loop: [[8.5, 11.5], [1.5, 11.5], [1.5, 7.5], [8.5, 7.5]] },
      { type: 'sweeper', loop: [[23.5, 11.5], [23.5, 5.5], [28.5, 5.5], [28.5, 9.5]] },
      { type: 'lookout', loop: [[15.5, 9.5]], face: DOWN },
      { type: 'sweeper', loop: [[12.5, 1.5], [26.5, 1.5]] },
      { type: 'lookout', loop: [[26.5, 14.6]], face: LEFT, from: 1 }        // from: the difficulty rank it first shows up on
    ],
    lamps: [[4.5, 25.5], [5, 21.3], [12, 21.3], [20, 21.3], [27.5, 21.3], [9, 17.6], [16, 17.9], [24, 17.6], [6, 14.7], [16, 14.6], [26, 14.7],
      [2.2, 7.4], [7.6, 9.3], [13.5, 7.6], [17, 11], [26.5, 7.4], [25, 11], [4.5, 2], [14, 2], [26, 2]],
    // floor and wall colors by room: [x0, z0, x1, z1, floor A, floor B, skirting, lower wall, stripe, upper wall]
    zones: [
      { name: 'alley', at: [0, 0, 32, 4], outdoors: true, colors: [0x5d678f, 0x59638b, 0x3b3550, 0x8a5a5c, 0x8a5a5c, 0x7d5054] },
      { name: 'stockroom', at: [0, 4, 10, 13], colors: [0x8d93ad, 0x838aa6, 0x3a4678, 0x6a7bb0, 0xf0a94e, 0x9fabd6] },
      { name: 'workshop', at: [10, 4, 21, 13], colors: [0xa98a6a, 0x9d7f60, 0x4a3b5c, 0xc0694e, 0xffd27a, 0xc9b7a8] },
      { name: 'office', at: [21, 4, 32, 13], colors: [0x5f9a86, 0x588f7d, 0x2f4a63, 0x4a8f86, 0xffd27a, 0xb9d6c6] },
      { name: 'corridor', at: [0, 13, 32, 16.5], colors: [0x9aa3cf, 0x7f8abb, 0x3d4a86, 0x6d74bd, 0xffc15e, 0xb3bbea] },
      { name: 'shop', at: [0, 16.5, 32, 28], colors: [0xf0dcc0, 0xc58fa6, 0x4b3f7c, 0x3fa79a, 0xffc15e, 0xf0c9c0] }
    ],
    windows: [[12, 23.98, 2], [18, 23.98, 2], [24, 23.98, 2]],
    signs: [
      { t: 'Toy Store', x: 16, y: 2.72, z: 14.02, face: DOWN, w: 4.4, col: '#ffd45e' },
      { t: 'Stockroom', x: 5.1, y: 2.2, z: 14.02, face: DOWN, w: 1.8, col: '#b9c8ff' },
      { t: 'Workshop', x: 11.6, y: 2.2, z: 14.02, face: DOWN, w: 1.8, col: '#ffb38a' },
      { t: 'Office', x: 25.2, y: 2.2, z: 14.02, face: DOWN, w: 1.4, col: '#9af0d0' },
      { t: 'Workshop', x: 9.98, y: 2.2, z: 5.9, face: LEFT, w: 1.8, col: '#ffb38a' },
      { t: 'Alley', x: 6, y: 2.2, z: 5.02, face: DOWN, w: 1.2, col: '#b9c8ff' },
      { t: 'Play tunnel', x: 2.5, y: 1.62, z: 19.03, face: DOWN, w: 1.6, col: '#ffd45e' }
    ],
    // jobs in order; the pointer on screen leads to each one's spot
    jobs: [
      { id: 'key', text: 'Find the workshop key', short: 'Find the key', spot: [26.5, 9.5] },
      { id: 'power', text: 'Shut down the bot charging station', short: 'Shut down the charger', spot: [18.5, 10.5] },
      { id: 'robot', from: 2, text: 'Free the toy robot and walk it out', short: 'Free the toy robot', spot: [12.5, 8.5] },
      { id: 'photo', from: 1, text: 'Photograph Madame Wideawake’s takeover plan', short: 'Photograph the plan', spot: [7.5, 9.5] },
      { id: 'exit', text: 'Get out through the back alley', short: 'Get out the back', spot: [29, 2] },
      { id: 'quiet', from: 2, rule: true, text: 'Never let the alarm bell finish ringing' }
    ],
    brief: 'Madame Wideawake wants every toy in town switched on all night, starting here. The key was last seen on the office desk. Her Lookouts ring a bell for help, so be quick or be quiet.',
    key: [26.5, 1.25, 8.5], vest: [8.5, 1.0, 5.6], plan: [8.5, 1.12, 10.5], station: [18, 8], robot: [12.5, 7.6], gear: [{ laser: 'popcorn', at: [22.6, 1.0, 12.3] }], bell: [9.2, 1.45, 14.04], pad: [30.3, 14.5], exit: [29, 2, 1.3],
    words: {
      saved: 'The Toy Store is saved!', savedLead: 'The lights are out, and its bots will help the shopkeeper in the morning.',
      key: 'Got the workshop key!', door: 'Workshop open', locked: 'Locked. The key is in the office.', use: 'Shut it down', power: 'Charging station is off. Now get out the back!',
      act: 'Take a photo', acted: 'Got the plan on camera!'
    },
    hints: [
      { at: [3, 23, 7, 24], keys: 'Press C to sneak. Low crates hide you then.', touch: 'Tap Sneak. Low crates hide you then.' },
      { at: [1, 18.6, 4, 21], keys: 'The play tunnel sneaks past the front counter.', touch: 'The play tunnel sneaks past the front counter.' }
    ]
  },

  icecream: {
    name: 'Save the Ice Cream Shop', short: 'Ice Cream Shop', number: 2, face: -0.8, view: [12.5, 18.4, UP],
    map: [
      '################################',
      '#........#IIIIIIIIIII#.........#',
      '#.FF..FF.#IIFFIIIFFII#.WWW..WW.#',
      '#........#IIIIIIIIIII#.........#',
      '#.FF..FF.#IFIIIGGIIFI#..WWWW...#',
      '#........#IFIIIGGIIFI#.........#',
      '#.CC...S.#IIIIIIIIIII#.CC....S.#',
      '#......S.#IIFFIIIFFII#.......S.#',
      '#........#IIIIIIIIIII#.........#',
      '###..#########K########..####.##',
      '#..............................#',
      '#..............................#',
      '#####..DDDDDDDDDDDDDD..####T####',
      '#.........................#T#..#',
      '#..............................#',
      '#..OO...OO...N...OO...OO.......#',
      '#..............................#',
      '#..OO...OO.......OO...OO...CC..#',
      '#..............................#',
      '######..###########..###########',
      '#..............................#',
      '#..............................#',
      '#....HHCC.....C.......CC.......#',
      '#P....H........................#',
      '################################'
    ],
    bots: [
      { type: 'roller', loop: [[24.5, 16.5], [24.5, 18.5], [12.5, 18.5], [12.5, 16.5]] },
      { type: 'lookout', loop: [[13.5, 11.2]], face: DOWN },
      { type: 'sweeper', loop: [[23.5, 8.5], [23.5, 3.5], [29.5, 3.5], [28.5, 8.5]] },
      { type: 'sweeper', loop: [[5.5, 8.5], [5.5, 3.5], [1.5, 3.5], [1.5, 8.5]] },
      { type: 'lookout', loop: [[15.5, 7.5]], face: DOWN },
      { type: 'sweeper', loop: [[28.5, 20.8], [13.5, 20.8]] },
      { type: 'roller', loop: [[20.5, 14.2], [8.5, 14.2]], from: 1 }
    ],
    lamps: [[4.5, 2.5], [4.5, 7], [12.5, 3], [18, 3], [15.5, 7.6], [26, 3.2], [25.5, 7.4], [4, 10.8], [13, 10.8], [21, 10.8], [28.5, 10.8], [5, 14.6], [13, 16.6], [21, 14.6], [28.5, 15.5], [4, 18], [21, 18],
      [2.6, 21], [11, 23.4], [19, 23.4], [27, 23.4]],
    zones: [
      { name: 'storage', at: [0, 0, 10, 9.5], colors: [0xb7a58c, 0xab987f, 0x4b3f7c, 0x9a7bb8, 0xffc15e, 0xd9cbe6] },
      { name: 'freezer', at: [10, 0, 21, 9.5], colors: [0xbfe6ff, 0xa8d8f8, 0x3e65a8, 0x7fb4e6, 0xf4fbff, 0xc6e4fb] },
      { name: 'kitchen', at: [21, 0, 32, 9.5], colors: [0xd8dbe6, 0xaab1c6, 0x43507f, 0x4fa7a0, 0xffd27a, 0xe4ead8] },
      { name: 'counter', at: [0, 9, 32, 12.5], colors: [0xc9b2d0, 0xb79fc2, 0x59407c, 0xe07a9a, 0xfff0c4, 0xf4cfd6] },
      { name: 'parlor', at: [0, 12.5, 32, 19.5], colors: [0xfff0e0, 0xe58aa4, 0x59407c, 0x58b8a8, 0xfff0c4, 0xf8d6cc] },
      { name: 'street', at: [0, 19.5, 32, 25], outdoors: true, colors: [0x66709a, 0x606a94, 0x33365a, 0x8a5a5c, 0xb98a5c, 0x7d5054] }
    ],
    windows: [[3, 18.98, 2], [10.5, 18.98, 2], [14.5, 18.98, 2], [25.5, 18.98, 2], [11, 20.02, 0], [15, 20.02, 0], [24, 20.02, 0]],
    signs: [
      { t: 'Ice Cream', x: 9.6, y: 2.72, z: 10.02, face: DOWN, w: 4.2, col: '#ffb3cc' },
      { t: 'Freezer', x: 16.2, y: 2.2, z: 10.02, face: DOWN, w: 1.7, col: '#a8e4ff' },
      { t: 'Storage', x: 6.3, y: 2.2, z: 10.02, face: DOWN, w: 1.5, col: '#d9c2ff' },
      { t: 'Kitchen', x: 26, y: 2.2, z: 10.02, face: DOWN, w: 1.5, col: '#9af0d0' },
      { t: 'Delivery hatch', x: 27.5, y: 1.62, z: 14.03, face: DOWN, w: 1.5, col: '#ffd45e' },
      { t: 'Ice Cream Shop', x: 13, y: 2.85, z: 20.03, face: DOWN, w: 2.6, col: '#ffb3cc' }
    ],
    jobs: [
      { id: 'key', text: 'Find the freezer key in the kitchen', short: 'Find the freezer key', spot: [25.5, 5.5] },
      { id: 'power', text: 'Switch off the computer in the freezer', short: 'Switch off the computer', spot: [15.5, 6.5] },
      { id: 'photo', from: 1, text: 'Save the secret recipe book', short: 'Save the recipe book', spot: [2.5, 5.5] },
      { id: 'exit', text: 'Get back to your scooter on Main Street', short: 'Get to your scooter', spot: [28.5, 21.5] },
      { id: 'quiet', from: 2, rule: true, text: 'Never let the alarm bell finish ringing' }
    ],
    brief: 'Madame Wideawake runs hot, so she hid a computer in the freezer to stay cool. Switch it off before the ice cream melts. The freezer floor is slippery, and the round Roller bots are fast.',
    key: [25.5, 1.25, 4.5], vest: [4.5, 1.0, 1.6], plan: [2.7, 1.12, 6.5], book: true, station: [16, 5], bell: [19.4, 1.45, 10.04], pad: [1.6, 10.6], exit: [28.5, 21.5, 1.3],
    gear: [{ laser: 'popcorn', at: [22, 1.0, 10.6] }, { laser: 'prism', at: [11.5, 1.0, 8.4] }],
    // switching the computer off wakes these up, so the way out isn't the way in
    wave: [{ type: 'roller', loop: [[10.5, 14.2], [24.5, 14.2], [24.5, 18.5], [6.5, 18.5]], face: RIGHT }, { type: 'roller', loop: [[8.5, 20.8], [24.5, 20.8]], face: RIGHT, from: 1 }],
    words: {
      saved: 'The Ice Cream Shop is saved!', savedLead: 'Not one scoop melted, and the Rollers will deliver cones in the morning.',
      key: 'Got the freezer key!', door: 'Freezer open. Watch your step!', locked: 'Locked. The key is in the kitchen.', use: 'Switch it off', power: 'Computer off! That woke more Rollers. Get to your scooter!',
      act: 'Take the book', acted: 'Got the recipe book!'
    },
    hints: [
      { at: [5, 20, 9, 22], keys: 'Two doors lead in. A mouse (G) lures bots away.', touch: 'Two doors lead in. The Mouse button lures bots away.' },
      { at: [25, 13, 31, 16], keys: 'The delivery hatch leads to the kitchen.', touch: 'The delivery hatch leads to the kitchen.' }
    ]
  },

  bikeshop: {
    name: 'Save the Bike Shop', short: 'Bike Shop', number: 3, face: LEFT, view: [15.5, 23.3, UP],
    map: [
      '################################',
      '#..............................#',
      '#..............................#',
      '#.....YYYY..........YYYY.......#',
      '#.....Y......YYYYY.....Y..J....#',
      '#.....YYY.............YY.......#',
      '#..............................#',
      '#..............................#',
      '####XX##########################',
      '#............#.......#.........#',
      '#............#.SS.SS.#..WWW....#',
      '#...JJ.......#.......T.........#',
      '#.......GG...#.SS.SS.#.......S.#',
      '#.W..QQ.GG.QQ#.......#.......S.#',
      '#.W..........#.SS.SS.#...QQ..S.#',
      '#............#.......#.........#',
      '#...CC.......#.......#.........#',
      '#######K#######..########..#####',
      '#..............................#',
      '#..QQ..QQ...DDDDDDS..QQ..QQ....#',
      '#.................S............#',
      '#..QQ..QQ.........J...QQ..QQ.J.#',
      '#.J..........QQ................#',
      '#..............................#',
      '#####..#############..##########',
      '#..............................#',
      '#......CC........C.....HH...P..#',
      '################################'
    ],
    bots: [
      { type: 'sweeper', loop: [[2.5, 20.5], [3.5, 23.3], [10.5, 23.3], [10.5, 20.5]] },
      { type: 'sweeper', loop: [[28.5, 20.5], [20.5, 20.5], [20.5, 18.6], [28.5, 18.6]] },
      { type: 'lookout', loop: [[12.5, 18.4]], face: DOWN },
      { type: 'sweeper', loop: [[23.5, 15.5], [23.5, 11.8], [27.5, 11.8], [27.5, 15.5]] },
      { type: 'sweeper', loop: [[14.5, 9.5], [14.5, 15.5], [20.4, 15.5], [20.4, 9.5]] },
      { type: 'lookout', loop: [[6.5, 10.5]], face: DOWN },
      { type: 'sweeper', loop: [[3.5, 15.3], [11.5, 15.3], [11.5, 11.4], [3.5, 12.4]] },
      { type: 'lookout', loop: [[29.5, 18.6]], face: LEFT, from: 1 }
    ],
    lamps: [[7.6, 4.5], [15.5, 5.9], [22, 4.5], [29.6, 7.4], [1.5, 7.4],
      [3, 10], [10.5, 10.4], [6, 14.8], [11, 15.6], [17.5, 9.5], [17.5, 13.4], [23.5, 10.4], [28, 11], [25.5, 15.6],
      [4, 18.8], [10.5, 19.6], [20, 18.8], [28, 19], [6, 22.4], [16, 21.6], [25.5, 22.6],
      [3, 25.4], [12.5, 26.6], [22.5, 25.4], [29.6, 26.6]],
    zones: [
      { name: 'track', at: [0, 0, 32, 8], outdoors: true, colors: [0xb07c50, 0xa87449, 0x5a4038, 0x7a5a4e, 0xf4f6ff, 0x8a5a5c] },
      { name: 'workshop', at: [0, 8, 13.5, 17], colors: [0x8f98b4, 0x858eaa, 0x3a4678, 0x4f86c6, 0xffc15e, 0xb4c6e4] },
      { name: 'parts', at: [13.5, 8, 21.95, 17], colors: [0xb7a58c, 0xab987f, 0x4b3f7c, 0x8a78c0, 0xffc15e, 0xd0c8ea] },
      { name: 'office', at: [21.95, 8, 32, 17], colors: [0x5f9a86, 0x588f7d, 0x2f4a63, 0x4a8f86, 0xffd27a, 0xb9d6c6] },
      { name: 'showroom', at: [0, 17, 32, 24.5], colors: [0xe6e3ee, 0xc9c6da, 0x3a4678, 0xe88a4a, 0xf4f6ff, 0xf6dcc0] },
      { name: 'street', at: [0, 24.5, 32, 28], outdoors: true, colors: [0x66709a, 0x606a94, 0x33365a, 0x8a5a5c, 0xb98a5c, 0x7d5054] }
    ],
    windows: [[9, 23.98, 2], [12.5, 23.98, 2], [16.5, 23.98, 2], [25.5, 23.98, 2], [28.5, 23.98, 2], [9, 25.02, 0], [17, 25.02, 0], [25, 25.02, 0]],
    signs: [
      { t: 'Bike Shop', x: 21.2, y: 2.72, z: 18.02, face: DOWN, w: 4.2, col: '#ffb35e' },
      { t: 'Workshop', x: 9.2, y: 2.2, z: 18.02, face: DOWN, w: 1.8, col: '#a8d0ff' },
      { t: 'Parts', x: 18, y: 2.2, z: 18.02, face: DOWN, w: 1.2, col: '#d9c2ff' },
      { t: 'Office', x: 28, y: 2.2, z: 18.02, face: DOWN, w: 1.4, col: '#9af0d0' },
      { t: 'Test track', x: 7.2, y: 2.2, z: 9.02, face: DOWN, w: 1.8, col: '#ffd45e' },
      { t: 'Parts hatch', x: 22.02, y: 1.62, z: 11.5, face: RIGHT, w: 1.3, col: '#d9c2ff' },
      { t: 'Finish line', x: 28.5, y: 2.5, z: 1.02, face: DOWN, w: 3, col: '#ffffff' },
      { t: 'Bike Shop', x: 13, y: 2.85, z: 25.03, face: DOWN, w: 2.6, col: '#ffb35e' }
    ],
    jobs: [
      { id: 'key', text: 'Find the workshop key in the office', short: 'Find the workshop key', spot: [25.5, 11.5] },
      { id: 'power', text: 'Stop the power wheel in the workshop', short: 'Stop the power wheel', spot: [9, 14.6] },
      { id: 'photo', from: 1, text: 'Rescue the race trophy', short: 'Rescue the trophy', spot: [3.5, 13.8] },
      { id: 'robot', from: 2, text: 'Free the robot mechanic and take it with you', short: 'Free the robot mechanic', spot: [11.4, 10.6] },
      { id: 'exit', text: 'Cross the finish line on the test track', short: 'Get to the finish line', spot: [28.5, 2.4] },
      { id: 'quiet', from: 2, rule: true, text: 'Never let the alarm bell finish ringing' }
    ],
    brief: 'Madame Wideawake hooked the shop’s bikes to a giant power wheel to keep her computers up all night. Stop the wheel and the garage door opens. The Rollers race laps out back, so borrow a dirt bike and beat them to the finish line.',
    key: [25.5, 1.25, 10.5], vest: [28, 1.0, 15.8], plan: [2.6, 1.2, 13.8], trophy: true, station: [9, 13], robot: [11.6, 9.8], bell: [11.4, 1.45, 18.04], pad: [30.3, 22.5], helpTo: [10.5, 20.5], exit: [28.5, 2.4, 1.3],
    bike: [7, 7, RIGHT], finish: [25, 1, 26, 3],
    gear: [{ laser: 'popcorn', at: [1.8, 1.0, 18.8] }, { laser: 'stargazer', at: [17.5, 1.0, 11.5] }],
    // the lap racers on the test track roll out when the garage opens
    wave: [{ type: 'roller', loop: [[28.5, 6.8], [28.5, 1.8], [3, 1.8], [3, 6.8]], face: UP }, { type: 'roller', loop: [[12, 1.8], [3, 1.8], [3, 6.8], [28.5, 6.8], [28.5, 1.8]], face: LEFT, from: 1 }],
    words: {
      saved: 'The Bike Shop is saved!', savedLead: 'What a finish! The Rollers will pump up everyone’s tires in the morning.',
      key: 'Got the workshop key!', door: 'Workshop open', locked: 'Locked. The key is in the office.', use: 'Stop the wheel', power: 'Wheel stopped, garage open! Race to the finish line!',
      door2: 'Garage door open', locked2: 'The garage door runs on the power wheel. Stop it first.', bellAt: 'by the front counter',
      act: 'Take the trophy', acted: 'Got the race trophy!'
    },
    hints: [
      { at: [18, 21.5, 23, 24], keys: 'Press C to sneak. The bikes hide you then.', touch: 'Tap Sneak. The bikes hide you then.' },
      { at: [22, 9, 24, 13], keys: 'The parts hatch hides a new laser.', touch: 'The parts hatch hides a new laser.' }
    ]
  },

  /* The fire station plays differently: no key and no bell. Its three floors sit side by side on one map, joined by
     `links`: step on a link's first spot and you slide (or climb) to its second. Wake the pups in any order, then
     start the engine and keep the bots off it while it warms up. */
  firestation: {
    name: 'Save the Fire Station', short: 'Fire Station', number: 4, face: RIGHT, view: [13.5, 27.4, 0.75],
    map: [
      '################################',
      '#VVVVVVVVVVVVVV#################',
      '#V............V#################',
      '#V.P......C...V#################',
      '#V............V#################',
      '#V....C.......V#################',
      '#VVVVVVVVVVVVVV#################',
      '################################',
      '#MM.MM.MM.#..........#.DDDDDD..#',
      '#.........#..........#.........#',
      '#.........#..........#.........#',
      '#MM.MM.MM.....WWWW.............#',
      '#.............WWWW.......OO.OO.#',
      '#.........#..........#...OO.OO.#',
      '#.SS...SS.#.......U..#.........#',
      '#.........#.CC.......#.S...S...#',
      '#.........#..........#.........#',
      '################################',
      '#..................#...........#',
      '#..................#.WW.....WW.#',
      '#.....RRR..........#...........#',
      '#.....RRR...CC........J........#',
      '#.....RRR.............J....CC..#',
      '#.....RRR..........#...........#',
      '#.....RRR....C.....####..#######',
      '#.....RRR..........#...........#',
      '#.....RRR.............SS.SS.SS.#',
      '#.....................SS.SS.SS.#',
      '#..CC..........U...#...........#',
      '####XXXXXXX#####################',
      '#..............................#',
      '#..............................#',
      '#..............................#',
      '#..............................#',
      '################################'
    ],
    floors: [7, 17],                                                     // map rows that split one floor from the next: nothing is heard across them
    links: [
      { kind: 'pole', from: [11.5, 4.5], to: [15.5, 14.5], yaw: UP },
      { kind: 'pole', from: [5.5, 15.5], to: [2.5, 23.5], yaw: RIGHT },
      { kind: 'pole', from: [25.5, 15.5], to: [25.5, 20.5], yaw: DOWN },
      { kind: 'ladder', from: [17.5, 18.5], to: [19.5, 10.5], yaw: DOWN }
    ],
    bots: [
      { type: 'sweeper', loop: [[3.5, 9.5], [8.5, 9.5], [8.5, 12.5], [3.5, 12.5]] },
      { type: 'hydrant', loop: [[11.7, 9.6]], face: DOWN },
      { type: 'sweeper', loop: [[23.5, 10.5], [29.5, 10.5], [29.5, 14.5], [23.5, 14.5]] },
      { type: 'roller', loop: [[4.5, 18.8], [10.5, 18.8], [10.5, 27.8], [4.5, 27.6]] },
      { type: 'hydrant', loop: [[14.6, 21.6]], face: LEFT },
      { type: 'lookout', loop: [[29.5, 21.0]], face: LEFT },
      { type: 'sweeper', loop: [[20.5, 25.4], [29.5, 25.4], [29.5, 28.4], [20.5, 28.4]] },
      { type: 'hydrant', loop: [[23.5, 13.6]], face: LEFT, from: 1 },
      { type: 'lookout', loop: [[16.5, 26.5]], face: LEFT, from: 1 }
    ],
    lamps: [[2.6, 5.4], [13.3, 5.4], [3, 9.7], [7.5, 9.7], [5, 13], [2.6, 15.6], [12.5, 9.5], [16, 10.4], [19, 14.6], [13, 15.4], [24, 9.7], [28.5, 9.7], [27, 14.6], [23, 14],
      [3, 19], [12, 19], [3, 24.8], [11, 23.4], [16, 21], [15.5, 26.6], [7.5, 28], [22.5, 20.4], [28.5, 20.4], [21, 25.4], [27.2, 25.5], [24.5, 28.4],
      [3, 32.6], [12.5, 32.6], [22, 32.6], [29.5, 32.6]],
    zones: [
      { name: 'roof', at: [0, 0, 16, 7.5], outdoors: true, skyline: true, colors: [0x6d76a4, 0x66709c, 0x33365a, 0x8a5a5c, 0xb98a5c, 0x7d5054] },
      { name: 'dorm', at: [0, 7.5, 10.5, 17.5], colors: [0x9a86b8, 0x8f7bae, 0x3a4678, 0x5f7fc0, 0xffd27a, 0xb8c6ee] },
      { name: 'hall', at: [10.5, 7.5, 21.5, 17.5], colors: [0xc9a27a, 0xbd966e, 0x59382f, 0xc8504a, 0xfff0c4, 0xf2d2b4] },
      { name: 'kitchen', at: [21.5, 7.5, 32, 17.5], colors: [0xf0e6d2, 0x9fc6b4, 0x2f4a63, 0x4a9f8a, 0xfff0c4, 0xe6efd2] },
      { name: 'gym', at: [19.5, 17.5, 32, 24], colors: [0x6f9fc4, 0x6896bb, 0x2f3f6e, 0x4f7be0, 0xffd45e, 0xc0d2f2] },
      { name: 'gear', at: [19.5, 24, 32, 29.5], colors: [0xa89a88, 0x9c8e7c, 0x4b3a3a, 0xd98a3a, 0xf4f6ff, 0xecd2ae] },
      { name: 'bay', at: [0, 17.5, 19.5, 29.95], colors: [0x9aa0b8, 0x9298b0, 0x3a3f5c, 0xd2483f, 0xf4f6ff, 0xe6d8d2] },
      { name: 'street', at: [0, 29.95, 32, 35], outdoors: true, skyline: true, colors: [0x66709a, 0x606a94, 0x33365a, 0x8a5a5c, 0xb98a5c, 0x7d5054] }
    ],
    windows: [[1.02, 9.7, 1], [1.02, 14.5, 1], [3.5, 16.98, 2], [15.5, 8.02, 0], [30.98, 13, 3], [2, 28.98, 2], [14, 28.98, 2], [30.98, 26, 3]],
    signs: [
      { t: 'Bunks', x: 11.02, y: 2.5, z: 12, face: LEFT, w: 1.5, col: '#b9c8ff' },
      { t: 'Kitchen', x: 20.98, y: 2.5, z: 12, face: RIGHT, w: 1.7, col: '#9af0d0' },
      { t: 'Station 4', x: 13.2, y: 2.6, z: 8.03, face: DOWN, w: 2, col: '#ffd45e' },
      { t: 'Slide to the trucks', x: 5.5, y: 2.6, z: 16.97, face: UP, w: 2.2, col: '#ffd45e' },
      { t: 'Slide to the gym', x: 25.5, y: 2.6, z: 16.97, face: UP, w: 2.2, col: '#ffd45e' },
      { t: 'Fire Station', x: 8, y: 2.72, z: 18.03, face: DOWN, w: 4.2, col: '#ff8a70' },
      { t: 'Upstairs', x: 15.6, y: 2.2, z: 18.03, face: DOWN, w: 1.6, col: '#b9c8ff' },
      { t: 'Gym', x: 18.98, y: 2.6, z: 22, face: RIGHT, w: 1.1, col: '#8fc0ff' },
      { t: 'Gear', x: 18.98, y: 2.6, z: 27, face: RIGHT, w: 1.2, col: '#ffb35e' }
    ],
    pups: [
      { name: 'Biscuit', at: [1.7, 16.2], col: 0xffd45e }, { name: 'Pickles', at: [30.2, 16.2], col: 0x7ad98a }, { name: 'Bolt', at: [21.2, 22.6], col: 0x7ab8ff },
      { name: 'Button', at: [30.3, 28.3], col: 0xff9ac0, from: 2 }        // the littlest one hides behind the lockers
    ],
    // warm: seconds for the engine to get going, and bots: how many come for it, both by difficulty
    engine: { at: [7.5, 23.5], half: [1.5, 3.5], warm: [22, 26, 30], bots: [5, 7, 8], pads: [[29.5, 20.4], [1.7, 18.8], [29.4, 27.9], [17.6, 28.2]], grab: [[9.7, 21.5], [5.3, 21.5], [9.7, 25.5], [5.3, 25.5]] },
    jobs: [
      { id: 'pups', text: 'Wake every robot fire pup, in any order', short: 'Wake the fire pups', spot: [1.9, 15.6] },
      { id: 'photo', from: 1, text: 'Save the chief’s golden helmet', short: 'Save the golden helmet', spot: [16, 13.4] },
      { id: 'engine', text: 'Start the fire engine', short: 'Start the fire engine', spot: [10.2, 25.5] },
      { id: 'hold', text: 'Keep the bots off it with the fire hose', short: 'Guard the engine', spot: [10.4, 23.5] },
      { id: 'exit', text: 'Climb aboard and roll out', short: 'Climb aboard', spot: [10.2, 25.5] }
    ],
    brief: 'Madame Wideawake put the station’s robot fire pups in sleep mode so nobody can stop her. Drop in from the roof, slide down the poles and wake them up. Then start the fire engine and grab the hose. Careful: some of those hydrants are not hydrants.',
    vest: [8.9, 1.0, 13.4], plan: [15.9, 1.1, 12.5], helmet: true, garage: true, outro: 2700,
    gear: [{ laser: 'popcorn', at: [22.6, 1.0, 9.2] }, { laser: 'prism', at: [21.4, 1.0, 20.5] }],
    words: {
      saved: 'The Fire Station is saved!', savedLead: 'Lights on, pups aboard! The bots will wash the fire engine in the morning.',
      act: 'Take the helmet', acted: 'Got the golden helmet!', use: 'Start the engine', crew: 'The engine needs its whole crew.',
      power: 'Engine on! Grab the hose and keep the bots off it!', ready: 'The engine is ready! Climb aboard!', locked2: 'The garage opens once the fire engine is warm.', door2: 'The garage is opening'
    },
    hints: [
      { at: [2, 2, 5, 6], keys: 'Walk to the pole to slide down.', touch: 'Walk to the pole to slide down.' },
      { at: [11, 13, 20, 17], keys: 'The pups can be woken in any order.', touch: 'The pups can be woken in any order.' }
    ]
  },

  /* The library plays by ear. Its Hushers have no eyes, only huge ears, so what matters is how loud you are: rugs are
     quiet, bare boards aren't, and creaky boards squeak even when you sneak. The goal is light: laser pulses bounce off
     `story.mirrors`, and each story lamp sits around a corner that only a turned mirror can reach. */
  library: {
    name: 'Save the Library', short: 'Library', number: 5, face: RIGHT, view: [9, 22.6, UP], hush: true, mice: 4,
    map: [
      '################################',
      '##LLLLLLE#############ELLLLLLLE#',
      '########V#############V#######L#',
      '###...ZZL.............L..CC.B#L#',
      '###...ZZL.............L......#L#',
      '###SSSSSL.............L.SSSS.#L#',
      '###.....L.............L.....B#L#',
      '###.....LLLLLLLLLLLLLLL......#L#',
      '###SSSSS..LZ........EL..SSSSS###',
      '###.......LZ########.L.......###',
      '###......SLZ#LLLLLL#.L.......###',
      '###SSSSS.SL.#LLDDLL#.L.SSSS..###',
      '#L#......SL.#LLLLLL#ZL.......###',
      '#L#......SL.#LLLLLL#ZL....ZZZVE#',
      '#L#SSSSS..L.#LLLLLL#ZL.......#L#',
      '#L#.......L.###XX###.L..SSSSS#L#',
      '#L#.......LE.........L.......#L#',
      '#L#.......LLLLLLLLLLLL..SSS..#L#',
      '#EVZZZ..L.....ZZZZ.........CC#L#',
      '###.....L.....ZZZZ....SSS....#L#',
      '###.....LL.WW................###',
      '###WWW..LL........WW.......C.###',
      '###.....LL.WW.........SSS..C.###',
      '###.....LL...................###',
      '########..####..###..........###',
      '#.....C.....C.....##V###########',
      '#.P...............##ELLLLLLLL###',
      '################################'
    ],
    bots: [
      { type: 'husher', loop: [[10.5, 7.5], [21.5, 7.5], [21.5, 17.5], [10.5, 17.5]] },
      { type: 'husher', loop: [[4.5, 7.5], [4.5, 12.5], [8.5, 14.5], [8.5, 9.5]] },
      { type: 'husher', loop: [[24.5, 9.8], [27.5, 9.8], [27.5, 16.5], [23.5, 16.5]] },
      { type: 'sweeper', loop: [[26.5, 20.2], [17.5, 20.2], [17.5, 23.4], [26.5, 23.4]] },
      { type: 'sweeper', loop: [[12.5, 4.5], [19.5, 4.5]] },
      { type: 'husher', loop: [[6.5, 19.7], [6.5, 23.2], [14.5, 23.2], [14.5, 20.5]], from: 1 },
      { type: 'husher', loop: [[23.5, 4.2], [27.5, 7.3]], from: 1 },
      { type: 'lookout', loop: [[16.5, 5.5]], face: DOWN, from: 2 }
    ],
    lamps: [[4, 25.6], [11, 26], [16.4, 25.6], [4.6, 3.7], [9.4, 5.6], [4.6, 9.8], [5.6, 12.8], [5, 16.4], [6.8, 20], [9, 22.2], [15.8, 18.4], [15.8, 21.6], [15.6, 5], [12, 7.4], [19.8, 8.6], [21, 11], [21.4, 16.8], [10.6, 12.4],
      [24.4, 4.2], [26.4, 7], [25.2, 9.6], [27.6, 13], [25, 14], [27.4, 16.4], [22.8, 20.7], [27, 23.4], [21, 23.6], [16, 12.6]],
    zones: [
      { name: 'front hall', at: [0, 24.5, 18.5, 28], colors: [0xc9b79c, 0xbfac90, 0x3f2f4c, 0x6b4a6e, 0xffd27a, 0xe3d2c4] },
      { name: 'story room', at: [12, 9, 20, 15.95], colors: [0x7a5aa8, 0x7a5aa8, 0x3a2a5c, 0x5a4aa0, 0xffd45e, 0xb8a4e4] },
      { name: 'stacks', at: [0, 0, 9.5, 19], colors: [0xb58a62, 0xaa8059, 0x3b2f4a, 0x3f7f78, 0xffd27a, 0xb4d0c0] },
      { name: 'picture books', at: [22, 0, 32, 12.5], colors: [0xc99a6c, 0xbf9062, 0x4b3f7c, 0xd9774f, 0xfff0c4, 0xd9b48e] },
      { name: 'reading room', at: [0, 0, 32, 28], colors: [0xb98f68, 0xae855f, 0x33305a, 0x4a5fa8, 0xffd27a, 0xb6c2e6] }
    ],
    windows: [[4, 26.98, 2], [9, 26.98, 2], [15, 26.98, 2], [1.02, 25.9, 1]],
    signs: [
      { t: 'Shhh! Quiet please', x: 11.6, y: 2.6, z: 25.03, face: DOWN, w: 2.8, col: '#ffd45e' },
      { t: 'Story Room', x: 16, y: 2.72, z: 16.03, face: DOWN, w: 2.6, col: '#ffd45e' },
      { t: 'Stacks', x: 5, y: 2.6, z: 3.03, face: DOWN, w: 1.6, col: '#9af0d0' },
      { t: 'Picture books', x: 26, y: 2.6, z: 3.03, face: DOWN, w: 2.2, col: '#ffb38a' },
      { t: 'Library', x: 15.5, y: 2.72, z: 3.03, face: DOWN, w: 3, col: '#b9c8ff' }
    ],
    /* mirrors: a is which way the glass faces, in eighths of a turn. fixed ones can't be turned.
       lamps: where each one hides, and stand, the spot to turn its mirror and zap from */
    story: {
      desk: [16, 11.5],
      mirrors: [{ at: [8.5, 1.5], a: 1, lamp: 0 }, { at: [1.5, 18.5], a: 2, lamp: 1 }, { at: [30.5, 13.5], a: 1, lamp: 2 }, { at: [22.5, 1.5], a: 3, lamp: 3 }, { at: [30.5, 1.5], a: 3, fixed: true }, { at: [20.5, 26.5], a: 2, lamp: 4 },
        { at: [11.5, 16.5], a: 1 }, { at: [20.5, 8.5], a: 3 }],
      lamps: [{ at: [2.5, 1.5], stand: [8.5, 3.6] }, { at: [1.5, 12.5], stand: [3.6, 18.5] }, { at: [30.5, 19.5], stand: [28.4, 13.5] }, { at: [30.5, 7.5], stand: [22.5, 3.6] }, { at: [28.5, 26.5], stand: [20.5, 24.4], from: 2 }]
    },
    jobs: [
      { id: 'lamps', text: 'Light every story lamp by bouncing your laser off the mirrors', short: 'Light the lamps', spot: [8.5, 3.6] },
      { id: 'photo', from: 1, text: 'Rescue the very first storybook', short: 'Rescue the storybook', spot: [27.4, 4.5] },
      { id: 'story', text: 'Start the bedtime story in the Story Room', short: 'Start the story', spot: [16, 13] }
    ],
    brief: 'Madame Wideawake switched off the story lamps, so nobody gets a bedtime story. Her Hushers can’t see a thing, but they hear everything. Stay on the rugs or sneak. Turn the mirrors, bounce your laser around the corners and light the lamps. Then one good story will put every bot to sleep.',
    vest: [6.5, 1.0, 6.6], plan: [26.5, 1.12, 3.5], book: true, outro: 3200,
    gear: [{ laser: 'stargazer', at: [5.6, 1.0, 23.2] }, { laser: 'popcorn', at: [25.4, 1.0, 12.5] }],
    // opening the Story Room wakes the night shift
    wave: [{ type: 'husher', loop: [[13.5, 17.6], [18.5, 17.6]], face: UP, from: 1 }, { type: 'sweeper', loop: [[12.5, 21.5], [20.5, 20]], face: UP, from: 2 }],
    words: {
      saved: 'The Library is saved!', savedLead: 'Once upon a time... and every last bot nodded off. They will shelve books in the morning.',
      act: 'Take the storybook', acted: 'Got the very first storybook!', use: 'Start the story', power: 'All lamps lit! The Story Room is open.', locked2: 'The Story Room opens when every story lamp is lit.'
    },
    hints: [
      { at: [1, 25, 6, 27], keys: 'Hushers can’t see you, but they hear you. C sneaks.', touch: 'Hushers can’t see you, but they hear you. Tap Sneak.' },
      { at: [8, 18, 10, 24], keys: 'Red rugs are quiet. Creaky boards are not!', touch: 'Red rugs are quiet. Creaky boards are not!' },
      { at: [10, 20, 22, 24], keys: 'A wind-up mouse (G) fools big ears every time.', touch: 'A wind-up mouse fools big ears every time.' }
    ]
  }
};

/* ---------- the level being played ---------- */
let level = null, levelId = '', MAP_W = 0, MAP_H = 0;
const openDoors = new Set();                                            // letters of the doors that are open
function setLevel(id) { levelId = id; level = LEVELS[id]; MAP_W = level.map[0].length; MAP_H = level.map.length; openDoors.clear(); }
const cellAt = (cx, cz) => { if (cz < 0 || cz >= MAP_H || cx < 0 || cx >= MAP_W) return '#'; const c = level.map[cz][cx]; return openDoors.has(c) ? '.' : c; };
// poles and ladders: step on one end and you come out at the other. Bots stay on their own floor and walk around them.
const linkAt = (cx, cz) => (level.links || []).find(l => Math.floor(l.from[0]) === cx && Math.floor(l.from[1]) === cz);
const floorOf = z => (level.floors || []).filter(f => z > f).length;
const solidAt = (cx, cz) => { const c = cellAt(cx, cz); return c in TALL || c === 'E' || !!(level.links && linkAt(cx, cz)); };   // a mirror is solid to walk into, but lines of sight and lasers treat it as glass
// what blocks the agent: like the bots, except that the agent fits in a tunnel
const blocksAgent = (cx, cz) => { const c = cellAt(cx, cz); return c !== 'T' && (c in TALL || c === 'E'); };
const inTunnel = (x, z, r) => { for (let cz = Math.floor(z - r); cz <= Math.floor(z + r); cz++) for (let cx = Math.floor(x - r); cx <= Math.floor(x + r); cx++) if (cellAt(cx, cz) === 'T') return true; return false; };
const zoneAt = (x, z) => level.zones.find(q => x >= q.at[0] && z >= q.at[1] && x < q.at[2] && z < q.at[3]) || null;

// Distance along a ray to the first solid thing, floor and ceiling included.
// Walks the map one square at a time, so big levels cost no more than small ones.
function rayWorld(ox, oy, oz, dx, dy, dz, max) {
  let end = max;
  if (dy < -1e-6) end = Math.min(end, -oy / dy);
  if (dy > 1e-6) end = Math.min(end, (ROOM_H - oy) / dy);
  let cx = Math.floor(ox), cz = Math.floor(oz), t = 0;
  const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ax = Math.abs(dx) < 1e-9 ? Infinity : 1 / Math.abs(dx), az = Math.abs(dz) < 1e-9 ? Infinity : 1 / Math.abs(dz);
  let nx = ax === Infinity ? Infinity : (sx > 0 ? cx + 1 - ox : ox - cx) * ax, nz = az === Infinity ? Infinity : (sz > 0 ? cz + 1 - oz : oz - cz) * az;
  for (let guard = 0; guard < 200 && t <= end; guard++) {
    const out = Math.min(nx, nz, end), c = cellAt(cx, cz);
    if (c in TALL) {
      const lo = c === 'T' ? TUNNEL_H : 0, hi = TALL[c], y = oy + dy * t;
      if (y >= lo && y <= hi) return t;
      const edge = y > hi ? hi : lo, u = (edge - oy) / dy;                // comes down onto the top, or up into a tunnel roof
      if (u >= t && u <= out) return u;
    }
    if (out >= end) break;
    if (nx < nz) { t = nx; nx += ax; cx += sx; } else { t = nz; nz += az; cz += sz; }
  }
  return end;
}
function canSee(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz);
  return d < 1e-6 || rayWorld(ax, ay, az, dx / d, dy / d, dz / d, d) >= d - 1e-4;
}

// push a circle out of every solid square it overlaps, so it slides along walls
function slide(o, r, solid = solidAt) {
  for (let pass = 0; pass < 2; pass++)
    for (let cz = Math.floor(o.z - r); cz <= Math.floor(o.z + r); cz++) for (let cx = Math.floor(o.x - r); cx <= Math.floor(o.x + r); cx++) {
      if (!solid(cx, cz)) continue;
      const nx = clamp(o.x, cx, cx + 1), nz = clamp(o.z, cz, cz + 1), dx = o.x - nx, dz = o.z - nz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d > 1e-6) { o.x = nx + dx / d * r; o.z = nz + dz / d * r; continue; }
      // the center itself is inside the block: leave by the nearest open side
      const out = [[o.x - cx, -1, 0], [cx + 1 - o.x, 1, 0], [o.z - cz, 0, -1], [cz + 1 - o.z, 0, 1]].filter(s => !solid(cx + s[1], cz + s[2])).sort((a, b) => a[0] - b[0])[0];
      if (out) { if (out[1]) o.x = out[1] < 0 ? cx - r : cx + 1 + r; else o.z = out[2] < 0 ? cz - r : cz + 1 + r; }
    }
}

// shortest walk between two spots over open squares; returns the square centers to visit
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function findPath(ax, az, bx, bz, solid = solidAt) {
  const s = Math.floor(az) * MAP_W + Math.floor(ax), g = Math.floor(bz) * MAP_W + Math.floor(bx);
  if (s === g) return [[bx, bz]];
  const from = new Int32Array(MAP_W * MAP_H).fill(-1), q = [s]; from[s] = s;
  for (let i = 0; i < q.length && from[g] < 0; i++) {
    const cx = q[i] % MAP_W, cz = (q[i] / MAP_W) | 0, l = solid === guideSolid && level.links && linkAt(cx, cz);
    if (l) { const n = Math.floor(l.to[1]) * MAP_W + Math.floor(l.to[0]); if (from[n] < 0) { from[n] = q[i]; q.push(n); } continue; }   // the agent's way goes down the pole
    for (const [dx, dz] of DIRS) {
      const n = (cz + dz) * MAP_W + cx + dx;
      if (solid(cx + dx, cz + dz) || from[n] >= 0) continue;
      if (dx && dz && (solid(cx + dx, cz) || solid(cx, cz + dz))) continue;   // no cutting corners
      from[n] = q[i]; q.push(n);
    }
  }
  if (from[g] < 0) return [];
  const out = []; for (let c = g; c !== s; c = from[c]) out.push([c % MAP_W + 0.5, ((c / MAP_W) | 0) + 0.5]);
  return out.reverse();
}
// the agent's own way through: locked doors count as open, because the pointer leads up to them
const guideSolid = (cx, cz) => { const c = cellAt(cx, cz); return (c in TALL || c === 'E') && c !== 'K' && c !== 'X'; };
