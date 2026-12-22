/* ======================================================================
   Operation Bot Nap's adapter for the shared online layer (online_core.js)
   ----------------------------------------------------------------------
   The shared layer (names, boards, pairing, recovery codes, leaderboards,
   sharing, tips, the moderator page) lives in
   https://github.com/dirtMXflight/arcade-online and is built into the game
   by build.py. This file holds only what is Bot Nap's own:

     boards/{b}/bn_m<mission>_<difficulty>_<keys|touch>/{pilot}   best mission times
         fields: n (name), g (pilot generation), t (ms), d (date), v (game version)
     config/botnap   minVer for Operation Bot Nap

   A "map" in the shared layer is a mission here, and a "speed" is a
   difficulty. Mouse and trackpad times count as "keys" (the Laptop tab).
   Names, keys, boards and members are shared with Sky Spangled and Dust
   Devil MX exactly as they are, so a name from any game works in all of them.
   ====================================================================== */
const BN_MISSIONS = Object.keys(LEVELS).filter(id => LEVELS[id].number);      // the training room has no board
const BN_DIFFS = Object.keys(DIFFS);                                          // spy, soldier, special
const BN_TIMES_RE = /^bn_m([1-9]|1[0-2])_(spy|soldier|special)_(keys|touch)$/;   // keep in step with isBnTimes in firestore.rules
const BN_MIN_MS = 15000;                                                      // keep in step with bnTimeOk in firestore.rules
const bnTimesColl = (id, d, ctl) => 'bn_m' + LEVELS[id].number + '_' + d + '_' + ctl;
// all twelve mission slots, so deleting an agent also clears times a newer version of the game posted
const BN_TIME_COLLS = [];
for (let m = 1; m <= 12; m++) for (const d of BN_DIFFS) for (const c of ['keys', 'touch']) BN_TIME_COLLS.push('bn_m' + m + '_' + d + '_' + c);
/* The other games' time collections: deleting an agent or leaving a board here wipes those too (it is the
   same player). Same names as isTimes and isDdTimes in firestore.rules. */
const OTHER_TIME_COLLS = [];
for (const [prefix, maps] of [['t_', ['canyon', 'harbor', 'farm', 'lake']], ['dd_', ['pine', 'gulch', 'arena', 'country', 'town']]])
  for (const m of maps) for (const sp of ['regular', 'fast', 'mega']) for (const c of ['keys', 'touch']) OTHER_TIME_COLLS.push(prefix + m + '_' + sp + '_' + c);

/* ---------- hooks into the game ---------- */
hooks.menu = () => olStatusLine();
let wins = 0;
hooks.won = r => {
  const el = $('rOnline'), mine = ++wins; el.hidden = $('lbWon').hidden = true;
  if (!LEVELS[r.level].number || !olEnabled()) return;
  const say = t => { if (mine === wins) { el.textContent = t; el.hidden = false; } };   // a slow reply from an earlier win stays quiet
  $('lbWon').hidden = false; lb.board = PUBLIC_BOARD;
  if (!hasPilot()) { say('Pick an agent name on the menu to put your times on the leaderboard.'); return; }
  // a time the rules would refuse isn't queued at all, so it can't sit there retrying
  if (r.t < BN_MIN_MS) { say('That time is too fast to be real, so it stays off the leaderboards.'); return; }
  queueTime({ pid: curPilot().id, coll: bnTimesColl(r.level, r.diff, r.ctl), t: r.t, d: today() });
  const more = myBoards().length > 1 ? 's on your ' + myBoards().length + ' boards' : '';
  say('Posting your time...');
  flushQueue().then(() => say('Time saved to the ' + (r.ctl === 'touch' ? 'Touch' : 'Laptop') + ' leaderboard' + more + '. It only changes when you beat your best.'))
    .catch(() => say('You\'re offline. Your time will post the next time the game is online.'));
};
$('lbWon').addEventListener('click', () => showBoard());

/* The shared status line talks about racing, which is the one line there an adapter can't set. */
const coreStatusLine = olStatusLine;
olStatusLine = function () {
  coreStatusLine();
  const el = $('olStatus'); el.textContent = el.textContent.replace('to race on the leaderboards', 'to put your times on the leaderboards');
};

$('riderSel').addEventListener('change', e => { save.cur = e.target.value; writeSave(); showFuns(); });

/* ---------- Bot Nap's own security self-test checks (run by the moderator page) ---------- */
async function bnSelfTest(x) {
  const { A, Bx, C, pid, name, gid, d, fakeBoard, ok, denied, allowed } = x, E = PUBLIC_BOARD;
  const coll = bnTimesColl('toystore', 'spy', 'keys'), tdata = (t, extra) => Object.assign({ n: name, g: gid, t, d, v: verNum() }, extra || {});
  ok('Anyone can read the Everyone board', await allowed(fsQuery(A, P.board(E), coll, 't', 1)));
  ok('A time on a board you haven\'t joined is refused', await denied(fsCommit(A, [wCreate(P.time(fakeBoard, coll, pid), tdata(60000))])));
  ok('Player B can\'t post a time for A', await denied(fsCommit(Bx, [wCreate(P.time(E, coll, pid), tdata(60000))])));
  ok('A time faster than the minimum is refused', await denied(fsCommit(A, [wCreate(P.time(E, coll, pid), tdata(BN_MIN_MS - 1))])));
  ok('A time with extra fields is refused', await denied(fsCommit(A, [wCreate(P.time(E, coll, pid), tdata(60000, { pl: 'bike' }))])));
  ok('A made-up mission is refused', await denied(fsCommit(A, [wCreate(P.time(E, 'bn_m13_spy_keys', pid), tdata(60000))])));
  ok('A made-up difficulty is refused', await denied(fsCommit(A, [wCreate(P.time(E, 'bn_m1_boss_keys', pid), tdata(60000))])));
  ok('Player A can post a real time', await allowed(fsCommit(A, [wCreate(P.time(E, coll, pid), tdata(60000))])));
  ok('A slower time can\'t replace a faster one', await denied(fsCommit(A, [wSet(P.time(E, coll, pid), tdata(70000))])));
  ok('A faster time replaces the old one', await allowed(fsCommit(A, [wSet(P.time(E, coll, pid), tdata(50000))])));
  ok('Player B can\'t delete A\'s time', await denied(fsCommit(Bx, [wDel(P.time(E, coll, pid))])));
  ok('A stranger can\'t change the minimum version', await denied(fsCommit(C, [wSet(P.config(), { minVer: 0 })])));
  // the same player still posts to the other games under the shared rules (removed by the moderator cleanup)
  ok('Sky Spangled times still work for the same agent', await allowed(fsCommit(A, [wCreate(P.time(E, 't_canyon_regular_keys', pid), { n: name, g: gid, t: 100000, pen: 0, pl: 'racer', d, v: 14 })])));
  ok('Dust Devil MX times still work for the same agent', await allowed(fsCommit(A, [wCreate(P.time(E, 'dd_pine_regular_keys', pid), { n: name, g: gid, t: 120000, pl: 'bike', d, v: 9 })])));
}

/* ---------- plug Bot Nap into the shared layer ---------- */
olInit({
  name: 'Operation Bot Nap',
  alsoIn: 'our other games',
  homeUrl: 'https://dirtmxflight.github.io/operation-bot-nap/',
  shareText: 'Come play Operation Bot Nap, a spy laser-tag adventure where you zap runaway bots to sleep. It runs right in the browser:',
  term: { one: 'agent', One: 'Agent', Playing: 'Playing' },
  text: {
    welcome: '<p>Welcome, agent! Pick a name for the leaderboards. It works on any phone or computer, and in Sky Spangled and Dust Devil MX too. It\'s made from fun words, so it never gives away who you are.</p>',
    claimNote: 'Once you claim a name, it\'s yours for good. Already have a pilot or rider name? Tap I already have a name.',
    haveTip: 'Use your name from another device, Sky Spangled or Dust Devil MX, with a pairing code or your recovery code',
    have: '<p>Your name from <b>Sky Spangled</b> or <b>Dust Devil MX</b> works here too.</p>' +
      '<p><b>Have your other device?</b> Get a pairing code here, then approve it on the device you already play on, in any game.</p>',
    pairwait: '<p>On the device you already play on, open <b>My agent</b> here (or <b>My pilot</b> or <b>My rider</b> in our other games), tap <b>Link another device</b> and type this code:</p>',
    playTip: 'Go to your mission. Your times go on the Everyone leaderboard',
    delTip: 'Remove this agent and its times in every game',
    linkdev: '<p>On the new device, open any of our games, tap <b>I already have a name</b> (or <b>I already have a pilot</b>), then <b>Get a pairing code</b>. Type the code it shows:</p>',
    del: me => '<p>Delete <b>' + escapeHtml(me.name) + '</b>? This removes the name, its best times on every board and its challenges, in every game (Sky Spangled and Dust Devil MX too) and on every device. It can\'t be undone.</p>'
  },
  olKey: 'operationbotnap.online.v1',
  importKeys: ['skyspangled.online.v1', 'dustdevilmx.online.v1'],   // our other games on the same web address: same device sign-in, same players
  importChallenges: [['skyspangled.online.v1', 'ch'], ['dustdevilmx.online.v1', 'chd']],   // their challenge ids, so a delete here clears them too
  configDoc: 'botnap',
  chColl: 'ch',                                                     // Bot Nap makes no challenges: these two are only for the moderator's cleanup
  otherChColls: ['chd'],
  timesColl: bnTimesColl,
  ownTimeColls: () => BN_TIME_COLLS,
  otherTimeColls: OTHER_TIME_COLLS,
  isOwnTimeColl: c => BN_TIMES_RE.test(c),
  timeData: (e, me) => ({ n: me.name, g: me.gid, t: e.t, d: e.d, v: verNum() }),
  rowNote: () => '',
  maps: () => BN_MISSIONS.map(id => ({ id, name: LEVELS[id].short })),
  speeds: () => DIFFS,
  curMap: () => LEVELS[levelId].number ? levelId : BN_MISSIONS[0],
  curSpeed: () => save.diff,
  touchMode: () => touchOn,
  inMenu: () => state === 'menu',
  hideMenu: () => { $('card').hidden = true; },
  showMenu: () => menu(),
  readHash: () => { if (/^#admin\b/.test(location.hash) && $('admin').hidden) showAdmin(); },
  selfTest: bnSelfTest,
  local: {
    riders: () => save.agents,
    cur: () => save.cur,
    setCur: n => { save.cur = n; },
    newRider: () => ({ best: {} }),
    write: () => writeSave(),
    // offline copy: one player per device, so the list just shows who that is (and stays hidden)
    fill: () => { const o = document.createElement('option'); o.value = o.textContent = save.cur; $('riderSel').replaceChildren(o); },
    refresh: () => {
      if (!Object.prototype.hasOwnProperty.call(save.agents, save.cur)) save.cur = Object.keys(save.agents)[0];
      olFillRiders(); olStatusLine();
    }
  }
});
