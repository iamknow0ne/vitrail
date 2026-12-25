// ===== Rules engine and board rendering =====
const G = { run: null, F: null, meta: null, set: null, paused: false, T: 0 };
const TAU = Math.PI * 2, rv = (a, b) => a + Math.random() * (b - a);
function rnd() { const r = G.run; if (!r) return Math.random(); r.rs = (r.rs + 0x6D2B79F5) | 0; let t = Math.imul(r.rs ^ (r.rs >>> 15), 1 | r.rs); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const rint = n => Math.floor(rnd() * n), pickOf = a => a[rint(a.length)];
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rint(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const actScale = a => [1, 2.9, 8.5, 24][a] || 24 * 3 ** (a - 3);
const PWR = n => [0, 10, 26, 48, 84, 130][n] ?? 130 + 60 * (n - 5);
const rot = (cells, n, r) => { for (let i = 0; i < r; i++) cells = cells.map(([x, y]) => [n - 1 - y, x]); return cells; };
const cellsOf = (s, r) => rot(SH[s].c, SH[s].n, r & 3);
const fits = (F, s, r, x, y) => cellsOf(s, r).every(([a, b]) => { a += x; b += y; return a >= 0 && a < COLS && b < ROWS && (b < 0 || !F.b[b][a]); });
const KJ = { '01': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]], '10': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]], '12': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]], '21': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]], '23': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]], '32': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]], '30': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]], '03': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]] };
const KI = { '01': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]], '10': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]], '12': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]], '21': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]], '23': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]], '32': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]], '30': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]], '03': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]] };
const KG = [[0, 0], [1, 0], [-1, 0], [0, -1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 1]];

// ---------- fight setup ----------
function startFight(node) {
  const r = G.run, def = node.t === 'boss' ? BOSS[node.foe] : FOE[node.foe], a = r.act, om = node.omen;
  const kind = node.t === 'boss' ? 2.7 : node.t === 'elite' ? 1.75 : 1 + .14 * r.step;
  let hp = 88 * actScale(a) * kind * (1 + .12 * r.asc) * (om === 'thick' ? 1.4 : 1); hp = Math.round(hp / 5) * 5;
  const cd = Math.max(3, def.cd + (has('hour') ? 2 : 0) - (om === 'hasty' ? 2 : 0) - (r.asc >= 3 ? 1 : 0));
  const F = G.F = { node, def, hp, max: hp, hpv: hp, cd, timer: cd + 2, pi: 0, shield: 0, b: Array.from({ length: ROWS }, () => Array(COLS).fill(null)), q: [], bag: [], hold: null, holds: 0, combo: -1, grace: 0, b2b: false, clears: 0, placed: 0, qn: 0, time: 0, ga: 0, lockT: 0, resets: 0, eff: { fog: 0, swift: 0, hold: om === 'heavy' ? 999 : 0, blind: 0, mirror: 0 }, vig: null, st: 'intro', ct: 1.25, then: null, hist: [], lance: 0, triple: 0, auto: 0, flip: 0, flipA: 0, dark: def.dark ? 1 : 0, p: null, id: 1, power: 0, phase: 0, foeHit: 0, foeY: -1.2, foeS: 1, foeA: 1, atk: 0, idle: 0 };
  const stones = (om === 'rubble' ? 5 : 0) + (r.debt || 0); r.debt = 0; if (stones) raise(F, stones, true);
  while (F.q.length < 6) pushQ(F);
  GFX.enemy(paintFoe(def, node.t !== 'fight')); GFX.palTo = ACTS[a % 4].pal; GFX.fx.seg = ACTS[a % 4].seg;
  SND.S.act = a; SND.S.menu = false; SND.S.boss = node.t === 'boss'; parts.length = 0; view.ox = view.oy = view.ang = 0;
  F.cb = () => { spawn(F); };
  F.p = null; if (node.t === 'boss') { SND.attack(); shake(10); } hud(true);
}
function pushQ(F) {
  if (!F.bag.length) F.bag = shuffle(G.run.deck.map(p => ({ s: p.s, e: p.e })));
  const p = F.bag.pop(); F.qn++; if (!p.e && has('satchel') && F.qn % 8 === 0) p.e = 2; if (!p.e && has('midas') && F.qn % 5 === 0) p.e = 1; F.q.push(p);
}
function spawn(F, given) {
  let q = given; if (!q) { q = F.q.shift(); pushQ(F); if (F.lance > 0) { F.lance--; q = { s: 'I', e: q.e }; } F.holds = has('moth') ? 2 : 1; }
  const n = SH[q.s].n, x = Math.floor((COLS - n) / 2); let y = HID - (n > 2 ? 1 : 0) - (q.s === 'I' || q.s === 'I5' ? 1 : 0);
  F.p = { s: q.s, e: q.e || 0, r: 0, x, y, vx: x, vy: y - 1, va: 0, sp: 0 }; F.ga = 0; F.lockT = 0; F.resets = 0; F.idle = 0; F.st = 'play'; F.botT = .16;
  if (!fits(F, q.s, 0, x, y)) { if (fits(F, q.s, 0, x, y - 1)) F.p.y--; else if (fits(F, q.s, 0, x, y - 2)) F.p.y -= 2; else return topOut(F); }
  if (F.vig && F.b[HID].some((c, i) => c && i > 2 && i < 7)) endVigil(F);
  hud();
}
function topOut(F) {
  if (F.vig) { F.p = null; return endVigil(F, true); }
  const r = G.run; F.p = null; r.candles--; SND.hurt(); buzz([60, 40, 120]); shake(26); flash(.75, .05, .1, .55); GFX.wave(L.cx, L.cy, 1.8); G.hurt = 1;
  if (r.candles <= 0) { const p = r.relics.findIndex(x => x.id === 'phoenix' && !x.off); if (p >= 0) { r.relics.splice(p, 1); r.candles = Math.min(2, r.maxC); callout(tr('Phoenix'), tr('Two flames return'), '#ffb52e'); } }
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (F.b[y][x]) { shatter(F, x, y, .5); if (r.candles > 0) F.b[y][x] = null; }
  F.combo = -1; hud(true);
  if (r.candles <= 0) { F.st = 'lose'; F.ct = 1.7; F.cb = () => UI.over(false); SND.over(); return; }
  if (!document.querySelector('.call')) callout(tr('Overrun'), r.candles > 1 ? tr('{0} candles left', r.candles) : tr('1 candle left'), '#ff5a6e'); wait(F, .9, () => spawn(F));
}
const wait = (F, t, cb) => { F.st = 'clear'; F.ct = t; F.cb = cb; };
// ---------- player actions ----------
const canAct = () => { const F = G.F; return F && F.st === 'play' && F.p && !G.paused && !F.auto; };
const touchLock = F => { if (F.lockT > 0 && F.resets < 14) { F.lockT = 0; F.resets++; } };
function move(d) { if (!canAct()) return false; const F = G.F, p = F.p; if (F.eff.mirror > 0) d = -d; if (viewFlipped(F)) d = -d; if (!fits(F, p.s, p.r, p.x + d, p.y)) { view.vx += d * 26; return false; } p.x += d; p.sp = 0; touchLock(F); SND.move(); view.vx += d * 16; view.va += d * .05; return true; }
const viewFlipped = F => F.flip && G.set.flipCtl;
function rotate(d) {
  if (!canAct()) return; const F = G.F, p = F.p, n = (p.r + d + 4) & 3; if (p.s === 'O' || p.s === 'dot' || p.s === 'slab' || p.s === 'X') { SND.rot(); return; }
  const std = 'JLSTZ'.includes(p.s) && p.s.length === 1, ks = std ? KJ['' + p.r + n] : p.s === 'I' ? KI['' + p.r + n] : KG;
  for (let i = 0; i < ks.length; i++) { const [kx, ky] = ks[i]; if (fits(F, p.s, n, p.x + kx, p.y + ky)) { p.x += kx; p.y += ky; p.r = n; p.sp = 1 + i; p.va -= d * Math.PI / 2; touchLock(F); SND.rot(); buzz(4); view.va += d * .08; return; } } SND.no();
}
function soft() { if (!canAct()) return; const F = G.F, p = F.p; if (fits(F, p.s, p.r, p.x, p.y + 1)) { p.y++; p.sp = 0; F.ga = 0; } else F.lockT += .06; }
const dropY = (F, p) => { let y = p.y; while (fits(F, p.s, p.r, p.x, y + 1)) y++; return y; };
function hard(force) {
  if (!force && !canAct()) return; const F = G.F, p = F.p, y = dropY(F, p), dist = y - p.y; const cs = cellsOf(p.s, p.r), c = COL[SH[p.s].k];
  const cols = {}; for (const [a, b] of cs) cols[a] = Math.min(cols[a] ?? 99, b); for (const a in cols) { const t = xy(p.x + +a, y + cols[a]), s = xy(p.x + +a, p.y + cols[a]); add({ k: 9, x: (t[0] + s[0]) / 2, y: (t[1] + s[1]) / 2, w: Math.hypot(t[0] - s[0], t[1] - s[1]) + L.c, h: L.c * .95, a: Math.atan2(t[1] - s[1], t[0] - s[0]), c, l: .28, al: .55 }); }
  if (dist) p.sp = 0; p.y = y; p.vy = y; p.vx = p.x; p.va = 0; view.vy += 90 + dist * 9; SND.hard(); buzz(14);
  for (const [a, b] of cs) if (!cs.some(([m, n]) => m === a && n === b + 1)) { const t = xy(p.x + a, y + b); for (let i = 0; i < 2; i++) spark(t[0] + rv(-.5, .5) * L.c, t[1] + L.c * .5, rv(-120, 120), rv(-160, -20), c, .35); }
  if (has('chisel')) hurtFoe(F, 1.5 * actScale(G.run.act), 0); lock(F);
}
function hold() {
  if (!canAct()) return; const F = G.F; if (F.holds <= 0 || F.eff.hold > 0) { SND.no(); return; } F.holds--; const h = F.hold, p = F.p; F.hold = { s: p.s, e: p.e }; SND.hold(); buzz(6); const k = F.holds; spawn(F, h || undefined); F.holds = k; if (!h) F.holds = k; hud();
}
function vigil() {
  const F = G.F, r = G.run; if (!F || G.paused || F.vig || !(F.st === 'play') || r.vig < 50) { SND.no(); return; }
  F.vig = { t: r.vig * .13 * (has('eternal') ? 1.5 : 1), n: 0 }; F.vig.max = F.vig.t; r.vig = 0; SND.S.zone = true; SND.set(); SND.zone(); GFX.wave(L.cx, L.cy, 2, .8); flash(1, .95, .8, .5); buzz([20, 30, 60]); callout(tr('Vigil'), tr('Time stops. Stack every line you can.'), '#fff'); hud(true);
}
function endVigil(F, re) {
  const n = F.vig.n; F.vig = null; SND.S.zone = false; SND.set(); hud(true); const rows = []; F.b.forEach((row, y) => row.every(c => c && c.z) && rows.push(y));
  const held = F.p; F.p = null; const back = () => { if (F.st === 'win') return; if (held && fits(F, held.s, held.r, held.x, held.y)) { F.p = held; F.st = 'play'; } else spawn(F, held ? { s: held.s, e: held.e } : undefined); };
  if (!n) { flash(1, 1, 1, .2); return back(); }
  SND.blast(); flash(1, .96, .85, .8); shake(30); GFX.wave(L.cx, L.cy, 2.4, 1.1); GFX.wave(L.cx, L.y0 + L.bh * .8, 1.6, .7); clearRows(F, rows, { vig: n, sh: '' }, back);
}
function useVial(i) {
  const r = G.run, F = G.F, id = r.vials[i]; if (!id || !F || F.st !== 'play' || G.paused) return; const b = F.b; let ok = true;
  if (id === 'hammer') { for (let y = ROWS - 3; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (b[y][x]) shatter(F, x, y, 1); const z = b.splice(ROWS - 3, 3); for (let k = 0; k < 3; k++) b.unshift(Array(COLS).fill(null)); settle(F, 3); SND.clear(3, 2); shake(14); }
  else if (id === 'grav') { collapse(F); SND.hard(); shake(12); const rows = full(F); if (rows.length) { const h = F.p; F.p = null; r.vials.splice(i, 1); clearRows(F, rows, { sh: 'I' }, () => { F.p = h; F.st = 'play'; if (h && !fits(F, h.s, h.r, h.x, h.y)) spawn(F, h); }); return hud(true); } }
  else if (id === 'sun') { hurtFoe(F, F.max * (F.node.t === 'boss' ? .12 : .25), 3); flash(1, .8, .2, .5); SND.zap(); } else if (id === 'sand') { F.timer += 6; SND.zone(); } else if (id === 'lance') F.lance += 3;
  else if (id === 'rewind') { const h = F.hist[Math.max(0, F.hist.length - 3)]; if (!h) ok = false; else { const o = JSON.parse(h); F.b = o.b; F.hold = o.hold; F.q = o.q; F.hist = []; spawn(F, o.p); GFX.wave(L.cx, L.cy, 1.4, -.0 + .8); SND.zone(); } }
  else if (id === 'auto') F.auto = 8; else if (id === 'oil') r.vig = 100; else if (id === 'dust') { r.coins += 12; SND.coin(); } else if (id === 'acid') { for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { const c = b[y][x]; if (!c) continue; if (c.st) { shatter(F, x, y, .8); b[y][x] = null; } else c.cu = 0; } relink(F); SND.clear(2, 3); } else if (id === 'triple') F.triple = 1;
  else if (id === 'wax') { if (r.candles >= r.maxC) ok = false; else r.candles++; } if (!ok) { SND.no(); return; }
  r.vials.splice(i, 1); callout(VIAL[id].n, VIAL[id].d, VIAL[id].h); SND.relic(); buzz(20); if (F.hp <= 0) win(F); hud(true);
}
// ---------- board surgery ----------
function relink(F) { const b = F.b, s = (c, y, x) => { const d = b[y] && b[y][x]; return d && d.id === c.id && !d.st; }; for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { const c = b[y][x]; if (c && !c.st) c.m = (s(c, y - 1, x) ? 1 : 0) | (s(c, y, x + 1) ? 2 : 0) | (s(c, y + 1, x) ? 4 : 0) | (s(c, y, x - 1) ? 8 : 0); } }
const settle = (F, n) => { for (const row of F.b) for (const c of row) if (c) c.oy = (c.oy || 0) - n; relink(F); };
const full = F => F.b.map((r, y) => r.every(c => c && !c.z) ? y : -1).filter(y => y >= 0);
const cell = (F, s, e, o = {}) => ({ k: SH[s].k, e: e || 0, id: F.id, sd: Math.random(), m: 0, oy: 0, ...o });
function collapse(F) { for (let x = 0; x < COLS; x++) { let w = ROWS - 1; for (let y = ROWS - 1; y >= 0; y--) { const c = F.b[y][x]; if (!c) continue; if (c.z) { w = y - 1; continue; } if (y !== w) { F.b[w][x] = c; F.b[y][x] = null; c.oy = (c.oy || 0) - (w - y); } w--; } } relink(F); }
function raise(F, n, quiet) {
  const b = F.b; let hole = rint(COLS); for (let i = 0; i < n; i++) { if (rnd() < .3) hole = rint(COLS); b.shift(); b.push(Array.from({ length: COLS }, (_, x) => x === hole ? null : { k: 'G', st: 1, e: 0, id: 0, sd: Math.random(), m: 0, oy: 0 })); }
  if (!quiet) { for (const row of b) for (const c of row) if (c) c.oy = (c.oy || 0) + n; } relink(F); const p = F.p; if (p) while (!fits(F, p.s, p.r, p.x, p.y) && p.y > -2) p.y--;
}
function lock(F) {
  const p = F.p, cs = cellsOf(p.s, p.r), r = G.run; F.hist.push(JSON.stringify({ b: F.b, hold: F.hold, q: F.q, p: { s: p.s, e: p.e } })); if (F.hist.length > 4) F.hist.shift(); F.id++; r.st.pieces++;
  let spin = false; if (p.sp) { if (p.s === 'T') { let k = 0; for (const [a, b] of [[0, 0], [2, 0], [0, 2], [2, 2]]) { const X = p.x + a, Y = p.y + b; if (X < 0 || X >= COLS || Y >= ROWS || (Y >= 0 && F.b[Y][X])) k++; } spin = k >= 3; } else if (has('spin')) spin = !fits(F, p.s, p.r, p.x - 1, p.y) && !fits(F, p.s, p.r, p.x + 1, p.y) && !fits(F, p.s, p.r, p.x, p.y - 1); }
  let above = true; for (const [a, b] of cs) { const Y = p.y + b, X = p.x + a; if (Y >= HID) above = false; if (Y >= 0) F.b[Y][X] = cell(F, p.s, p.e, SH[p.s].junk ? { st: 1, k: 'G' } : { fl: 1 }); }
  if (p.e === 5) { cs.map(([a, b]) => [p.x + a, p.y + b]).sort((a, b) => b[1] - a[1]).forEach(([x, y]) => { if (y < 0) return; let t = y; while (t + 1 < ROWS && !F.b[t + 1][x]) t++; if (t !== y) { F.b[t][x] = F.b[y][x]; F.b[y][x] = null; F.b[t][x].oy = y - t; } }); }
  if (p.e === 8) { hurtFoe(F, 7 * actScale(r.act), 1); SND.zap(); smashStone(F, 2); const t = xy(p.x + 1, p.y); bolt(t[0], t[1], L.ex, L.ey); }
  relink(F); F.p = null; F.placed++; SND.lock(); r.vig = Math.min(100, r.vig + .4);
  if (has('hole') && F.placed % 10 === 0) { collapse(F); GFX.wave(L.cx, L.cy, 1.5); SND.hard(); }
  if (above && !full(F).length) return topOut(F);
  const rows = full(F), done = () => afterLock(F);
  if (F.vig) { if (rows.length) { for (const y of rows.slice().reverse()) { const [row] = F.b.splice(y, 1); row.forEach(c => { c.z = 1; c.cu = 0; c.oy = 0; }); F.b.push(row); F.vig.n++; } F.vig.t = Math.min(F.vig.max, F.vig.t + .35 * rows.length); relink(F); SND.zoneTick(F.vig.n); GFX.wave(L.cx, L.y0 + L.bh, .8); flash(1, 1, .9, .16); callout(F.vig.n > 1 ? tr('{0} lines', F.vig.n) : tr('1 line'), tr('held in Vigil'), '#fff'); hud(); } return F.hp <= 0 ? win(F) : spawn(F); }
  if (rows.length) return clearRows(F, rows, { sh: p.s, spin }, done);
  if (spin) { callout(tr('Spin'), '', '#c98bff'); score(F, { n: 0, spin, sh: p.s, cells: [] }); }
  else if (F.combo >= 0) { if (has('office') && !F.grace) F.grace = 1; else { F.combo = -1; F.grace = 0; } }
  done();
}
function smashStone(F, n) { const s = []; for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (F.b[y][x]?.st) s.push([x, y]); shuffle(s).slice(0, n).forEach(([x, y]) => { shatter(F, x, y, .9); F.b[y][x] = null; const t = xy(x, y); bolt(t[0], L.y0 - 10, t[0], t[1]); }); return Math.min(n, s.length); }
function clearRows(F, rows, o, done) {
  const b = F.b, r = G.run; const cells = []; let stone = 0, boom = []; F.p = null;
  for (const y of rows) for (let x = 0; x < COLS; x++) { const c = b[y][x]; if (!c) continue; if (c.st) stone++; cells.push(c); if (c.cu) { c.cu = 0; c.keep = 1; const t = xy(x, y); for (let i = 0; i < 3; i++) spark(t[0], t[1], rv(-90, 90), rv(-120, 40), [1, .1, .2], .5); } else { if (c.e === 2) boom.push([x, y]); c.dead = 1; } }
  let extra = 0; for (const [X, Y] of boom) for (let y = Y - 1; y <= Y + 1; y++) for (let x = X - 1; x <= X + 1; x++) { const c = b[y] && b[y][x]; if (c && !c.dead && !c.z) { c.dead = 1; c.keep = 0; extra++; if (c.st) stone++; if (c.e) cells.push(c); } }
  if (boom.length) { const t = xy(boom[0][0], boom[0][1]); GFX.wave(t[0], t[1], 1.6, .7); shake(12); add({ k: 3, x: t[0], y: t[1], w: L.c * 9, h: L.c * 9, c: [1, .45, .1], l: .5, al: 1 }); }
  const mid = xy(4.5, rows[rows.length >> 1]); const n = rows.length; const big = n >= 4 || o.spin;
  rows.forEach((y, i) => { const t = xy(4.5, y); add({ k: 4, x: t[0], y: t[1], w: L.bw * 1.7, h: L.c * 1.7, a: view.ang + F.flipA, c: big ? [1, .85, .5] : [1, .72, .4], l: .24 + n * .03, al: .95 - Math.min(n, 5) * .11, par: .7 }); });
  GFX.wave(mid[0], mid[1], .5 + n * .3, .75); view.vy += 60 * n; shake(3 + n * n * 1.1); if (n >= 3) flash(1, .9, .7, .1 + .08 * Math.min(n, 5)); if (n >= 4) { G.slow = .35; for (let i = 0; i < 14; i++) add({ k: 9, x: mid[0], y: mid[1], w: L.bh * rv(.5, 1.1), h: rv(4, 16), a: rv(0, TAU), c: [1, .8, .45], l: rv(.3, .6), al: .7 }); }
  buzz(n >= 4 ? [30, 20, 60] : 12 + n * 8);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (b[y][x]?.dead) shatter(F, x, y, n >= 3 ? 1.25 : .8, true);
  const after = b.every((row, y) => row.every(c => !c || c.dead)); F.combo++; F.clears++; F.grace = 0;
  score(F, { n, spin: o.spin, sh: o.sh, cells, stone, extra, pc: after, vig: o.vig }, mid);
  if (has('rod') && n >= 3) setTimeout(() => G.F === F && smashStone(F, 6), 180);
  wait(F, .2 + .04 * Math.min(n, 5), () => {
    let k = 0; for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (b[y][x]?.dead) b[y][x] = null; else if (b[y][x]) b[y][x].keep = 0;
    for (const y of rows) if (b[y].every(c => !c)) { b.splice(y, 1); b.unshift(Array(COLS).fill(null)); for (let j = 0; j <= y; j++) for (const c of b[j]) if (c) c.oy = (c.oy || 0) - 1; k++; } relink(F);
    if (F.hp <= 0) return win(F, { n, spin: o.spin });
    if (has('aval') && !o.vig) { collapse(F); const again = full(F); if (again.length) return wait(F, .22, () => clearRows(F, again, { sh: o.sh }, done)); }
    done();
  });
}
function score(F, c, at) {
  const r = G.run, lv = c.spin ? r.lv.t : c.n >= 4 ? r.lv[4] : r.lv[c.n] || 0; const base = c.spin ? [6, 40, 90, 140, 180][Math.min(4, c.n)] : PWR(c.n); const hard = c.n >= 4 || c.spin && c.n > 0;
  c.power = base * (1 + .6 * lv) + 2 * (c.extra || 0); c.mult = 1 + .5 * lv; c.x = 1; c.combo = Math.max(0, F.combo); c.stone = c.stone || 0; if (c.combo) c.mult += .5 * c.combo; c.b2b = hard && F.b2b; if (c.b2b) c.mult += 1; if (c.n) F.b2b = hard;
  const e = [0, 0, 0, 0, 0, 0, 0, 0, 0]; for (const k of c.cells) e[k.e]++;
  if (e[1]) { let g = 0; for (let i = 0; i < e[1]; i++) if (Math.random() < .4) g++; if (g) { r.coins += g; SND.coin(); pop(g > 1 ? tr('+{0} coins', g) : tr('+1 coin'), L.x0 + L.bw / 2, L.y0 + L.bh * .55, '#ffc83d', 18); } } if (e[3]) c.mult += .5 * e[3]; if (e[4]) F.timer++; if (e[6]) c.x *= 1.12 ** e[6]; if (e[7]) r.vig = Math.min(100, r.vig + 5 * e[7]);
  if (c.pc && c.n) { c.power += 100; c.x *= 2; } if (c.vig) { c.mult += .5 * c.vig; if (has('eternal')) c.x *= 1.6; } if (F.triple && c.n) { c.x *= 3; F.triple = 0; }
  const fired = []; for (const q of r.relics) { const d = REL[q.id]; if (!q.off && d.c && c.n + (c.spin ? 1 : 0) > 0 && d.c(c, F)) fired.push(q.id); }
  const dmg = Math.max(1, Math.round(c.power * c.mult * c.x)); if (c.n) { if (!c.vig) r.vig = Math.min(100, r.vig + c.n * 6 * (has('chalice') ? 1.5 : 1)); r.st.lines += c.n; if (hard) F.timer++; }
  r.st.dmg += dmg; r.st.best = Math.max(r.st.best, dmg);
  const base1 = ['', 'single', 'double', 'triple', 'quadruple', 'quintuple'][c.n], cap = w => w[0].toUpperCase() + w.slice(1); let nm = c.vig ? tr('Vigil of {0}', c.n) : c.spin ? base1 ? tr('Spin ' + base1) : tr('Spin, {0} lines', c.n) : base1 ? tr(cap(base1)) : tr('{0} lines', c.n); if (c.b2b && !c.vig) nm = tr('Back-to-back {0}', LANG === 'en' ? lc1(nm) : nm);
  if (c.n) { callout(c.pc ? tr('Immaculate') : nm, `<b>${fmt(c.power)}</b> × <i>${fmt(c.mult * c.x)}</i>`, c.n >= 4 ? '#ffd35c' : c.spin ? '#d39bff' : '#ffeccb', c.n >= 3 || c.vig || c.spin, c.combo > 0 ? tr('Combo {0}', c.combo + 1) : ''); SND.clear(c.n, c.combo); }
  fired.forEach((id, i) => setTimeout(() => { UI.ping(id); SND.tick(i); }, 60 + i * 55)); orbs(F, c, at || [L.cx, L.cy], dmg); hurtFoe(F, dmg, c.n, true); hud(true);
}
const fmt = v => nf(v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e4 ? (v / 1e3).toFixed(1) + 'k' : v % 1 ? (v < 100 ? v.toFixed(1).replace(/\.0$/, '') : Math.round(v)) : v);
function hurtFoe(F, d, tier, delayed) {
  d = Math.round(d); if (F.hp <= 0) return; if (F.shield > 0) { const k = Math.min(F.shield, tier === 1 && F.def.rule && F.node.foe === 'choir' ? d / 2 : d); F.shield -= k; d = Math.round(d - k); if (F.shield < 1) { F.shield = 0; pop(tr('Shield broken'), L.ex, L.ey + 30, '#9fd8ff', 18); } }
  F.hp -= d; if (has('exec') && F.hp > 0 && F.hp <= F.max * .12) { F.hp = 0; pop(tr('Beheaded'), L.ex, L.ey + 34, '#ff5a6e', 20); }
  setTimeout(() => { if (G.F !== F) return; F.foeHit = 1; F.foeR = rv(-.1, .1) * (1 + tier * .3); SND.hit(tier > 2); if (d > 0) pop(fmt(d), L.ex + rv(-26, 26), L.ey + rv(-8, 12), tier >= 4 ? '#ffd35c' : '#fff', Math.min(46, 20 + tier * 5 + Math.log10(d + 1) * 3)); for (let i = 0; i < 4 + tier * 4; i++) shard(L.ex + rv(-20, 20), L.ey + rv(-20, 20), rv(-220, 220), rv(-260, 60), COL[pickAny('ZOLTW')], rv(4, 11), rv(.5, .9)); if (tier >= 3) GFX.wave(L.ex, L.ey, .9); }, delayed ? 330 : 30);
  if (F.node.foe === 'nihil') { const ph = F.hp < F.max * .33 ? 2 : F.hp < F.max * .66 ? 1 : 0; if (ph > F.phase && F.hp > 0) { F.phase = ph; F.dark = ph === 1 ? 1 : 0; SND.attack(); shake(24); GFX.wave(L.ex, L.ey, 2.2); callout(tr(ph === 1 ? 'The light goes out' : 'The window turns'), '', '#ff5a6e', 1); F.timer = Math.min(F.timer, 3); } }
}
const pickAny = s => s[Math.random() * s.length | 0];
function afterLock(F) {
  if (F.hp <= 0) return win(F); for (const k in F.eff) if (F.eff[k] > 0) F.eff[k]--; if (!F.vig) F.timer--; hud();
  if (F.timer <= 0) { attack(F); return wait(F, .55, () => F.hp <= 0 ? win(F) : spawn(F)); } if (F.timer === 1) { SND.warn(); } spawn(F);
}
const INTENT = { stone: ['stone', v => v > 1 ? tr('Raise {0} stone rows', v) : tr('Raise 1 stone row')], curse: ['chain', v => tr('Bind {0} cells', v)], fog: ['fog', v => tr('Fog for {0} pieces', v)], swift: ['wing', v => tr('Fast fall for {0} pieces', v)], hold: ['lock', v => tr('Seal your hold for {0}', v)], junk: ['skull', () => tr('Slip in a stone piece')], blind: ['eye', v => tr('Hide what comes next for {0}', v)], quake: ['bolt', () => tr('Shake the stack')], shield: ['shield', () => tr('Raise a shield')], mirror: ['mirror', v => tr('Reverse controls for {0}', v)], heal: ['heart', () => tr('Mend itself')], flip: ['flip', () => tr('Turn the window over')], steal: ['coin', () => tr('Steal coins, silence a relic')] };
const intent = F => { const s = F.def.pat[F.pi % F.def.pat.length], m = s.match(/^([a-z]+)(\d*)$/); return [m[1], +m[2] || 1]; };
function attack(F) {
  const [t, v0] = intent(F), r = G.run, b = F.b; let v = v0; const a = r.act; F.pi++; F.timer = F.cd - (F.node.t === 'boss' && F.phase ? 1 : 0); F.atk = 1; SND.attack(); shake(12); buzz([25, 30, 25]); GFX.wave(L.ex, L.ey, 1.3); GFX.fx.ab = .02;
  callout(INTENT[t][1](v), F.def.n, '#ff6b7c');
  for (let i = 0; i < 16; i++) { const k = xy(rv(0, 9), rv(HID, ROWS - 1)); add({ k: 3, x: L.ex, y: L.ey, tx: k[0], ty: k[1], w: 26, h: 26, c: [1, .1, .2], l: rv(.3, .55), al: .9, home: 1 }); }
  if (t === 'stone') { v += a >= 2 ? 1 : 0; if (has('net')) v--; if (v > 0) { raise(F, v); view.vy -= 160; if (b[HID - 2]?.some(c => c)) return topOutLater(F); } }
  else if (t === 'curse') { if (has('salt')) pop(tr('Salted'), L.cx, L.cy, '#fff', 20); else { const s = []; b.forEach((row, y) => row.forEach((c, x) => c && !c.st && !c.cu && s.push(c))); shuffle(s).slice(0, v + a).forEach(c => c.cu = 1); } }
  else if (t === 'junk') F.q.splice(1, 0, { s: rnd() < .5 ? 'slab' : 'crag', e: 0 });
  else if (t === 'quake') { for (let y = HID; y < ROWS; y++) { const d = rint(3) - 1; if (d && b[y].some(c => c)) b[y] = b[y].map((_, x) => b[y][(x + d + COLS) % COLS]); } relink(F); shake(26); }
  else if (t === 'shield') F.shield += Math.round(F.max * .13); else if (t === 'heal') F.hp = Math.min(F.max, F.hp + Math.round(F.max * .08)); else if (t === 'flip') { F.flip ^= 1; }
  else if (t === 'steal') { const k = Math.min(r.coins, 3 + a); r.coins -= k; const o = r.relics.filter(x => !x.off); if (o.length) { const q = pickOf(o); q.off = 1; pop(tr('{0} silenced', REL[q.id].n), L.cx, L.cy, '#ff6b7c', 17); } }
  else F.eff[t] = v + 1;
  if (has('spite')) { UI.ping('spite'); hurtFoe(F, 14 * actScale(a), 1); } hud(true);
}
const topOutLater = F => setTimeout(() => { if (G.F === F && F.st !== 'lose' && F.st !== 'win') topOut(F); }, 350);
function win(F, c) {
  if (F.st === 'win') return; F.st = 'win'; F.hp = 0; F.p = null; F.ct = 1.9; const r = G.run; if (F.vig) { F.vig = null; SND.S.zone = false; SND.set(); }
  if (c && (c.spin || c.n >= 3) && has('thorn') && r.candles < r.maxC) { r.candles++; pop(tr('A candle relit'), L.cx, L.cy, '#ffb52e', 20); }
  r.st.fights++; if (F.node.t !== 'fight') r.st.big++; if (F.node.t === 'boss') r.st.boss++; r.relics.forEach(x => delete x.off); G.meta.seen[F.node.foe] = (G.meta.seen[F.node.foe] || 0) + 1;
  setTimeout(() => { SND.die(); G.slow = .9; F.foeA = 0; shake(30); flash(1, .92, .8, .7); GFX.wave(L.ex, L.ey, 2.6, 1.2); buzz([40, 30, 40, 30, 120]); const N = 9, s = L.es / N; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let t = 0; t < 2; t++) { const dx = x - 4, dy = y - 4; add({ k: 8, x: L.ex + dx * s, y: L.ey + dy * s, w: s, h: s, a: 0, va: rv(-9, 9), vx: dx * rv(20, 80) + rv(-50, 50), vy: dy * rv(20, 60) - rv(40, 260), g: 620, c: [1, 1, 1], l: rv(1.1, 1.8), al: 1, par: t, sd: y * N + x }); } for (let i = 0; i < 26; i++) add({ k: 9, x: L.ex, y: L.ey, w: rv(120, 460), h: rv(5, 18), a: rv(0, TAU), c: [1, .85, .55], l: rv(.4, .9), al: .8 }); for (let y = HID; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (F.b[y][x]) { const Y = y, X = x; setTimeout(() => { if (F.b[Y][X]) { shatter(F, X, Y, .7); F.b[Y][X] = null; } }, 350 + (ROWS - y) * 32 + x * 8); } }, 420);
  F.cb = () => UI.reward(F); hud(true);
}
// ---------- autoplayer (the Automaton vial) ----------
function bestMove(F, p) {
  let best = null, bs = -1e9; for (let r = 0; r < 4; r++) for (let x = -3; x < COLS; x++) { if (!fits(F, p.s, r, x, p.y)) continue; let y = p.y; while (fits(F, p.s, r, x, y + 1)) y++; const cs = cellsOf(p.s, r).map(([a, b]) => [a + x, b + y]); const on = (X, Y) => F.b[Y][X] || cs.some(c => c[0] === X && c[1] === Y);
    let lines = 0; for (const Y of new Set(cs.map(c => c[1]))) if (Y >= 0) { let k = 1; for (let X = 0; X < COLS; X++) if (!on(X, Y) || F.b[Y][X]?.z) { k = 0; break; } lines += k; }
    let agg = 0, holes = 0, bump = 0, prev = null; for (let X = 0; X < COLS; X++) { let h = 0; for (let Y = 0; Y < ROWS; Y++) { if (on(X, Y)) { if (!h) h = ROWS - Y; } else if (h) holes++; } agg += h; if (prev !== null) bump += Math.abs(prev - h); prev = h; }
    const s = -.51 * agg + .9 * lines * lines - 1.9 * holes - .18 * bump + y * .02; if (s > bs) { bs = s; best = { r, x }; } } return best;
}
// ---------- time ----------
function update(dt) {
  const F = G.F; if (!F) return; F.time += dt; if (F.vig && F.st === 'play') { F.vig.t -= dt; if (F.vig.t <= 0) endVigil(F); }
  if (F.st !== 'play') { F.ct -= dt; if (F.ct <= 0 && F.cb) { const cb = F.cb; F.cb = null; cb(); } return; }
  const p = F.p; if (!p) return; const r = G.run;
  if (F.auto) { F.botT -= dt; if (F.botT <= 0) { const m = bestMove(F, p); if (m) { if (m.r !== p.r) { p.r = m.r; } p.x = m.x; } F.auto--; return hard(true); } return; }
  let g = [.85, .66, .52, .42][r.act] ?? .36; g *= Math.max(.5, 1 - Math.max(0, F.time - 50) * .004); if (has('feather')) g *= 1.4; if (r.fast) g /= r.fast; if (F.node.omen === 'brisk') g /= 1.4; g /= 1 + .05 * r.asc; if (F.eff.swift) g = Math.min(g, .11); if (F.vig) g = 1e9;
  if (!fits(F, p.s, p.r, p.x, p.y + 1)) { F.lockT += dt; if (F.vig) { F.idle += dt; if (F.idle > 2.5) F.lockT = 9; else F.lockT = Math.min(F.lockT, .3); } if (F.lockT > .55) lock(F); } else { F.lockT = 0; F.ga += dt; while (F.ga > g) { F.ga -= g; if (fits(F, p.s, p.r, p.x, p.y + 1)) { p.y++; p.sp = 0; } } }
}
// ===== view =====
const L = { c: 24, x0: 0, y0: 0, bw: 0, bh: 0, cx: 0, cy: 0, ex: 0, ey: 0, es: 100 }, view = { ox: 0, oy: 0, vx: 0, vy: 0, ang: 0, va: 0, sh: 0 }, parts = [];
const shake = v => { if (G.set.shake) view.sh = Math.min(34, view.sh + v); }, buzz = p => { if (G.set.haptic) try { navigator.vibrate?.(p); } catch {} };
const flash = (r, g, b, a) => { const f = GFX.fx.fl; a *= G.set.flash ? .55 : .12; if (a > f[3]) GFX.fx.fl = [r, g, b, a]; };
const xy = (x, y) => { const F = G.F, a = view.ang + (F ? F.flipA : 0), px = (x + .5) * L.c - L.bw / 2, py = (y - HID + .5) * L.c - L.bh / 2, k = Math.cos(a), s = Math.sin(a); return [L.cx + view.ox + px * k - py * s, L.cy + view.oy + px * s + py * k]; };
const add = p => { if (parts.length > 1100) parts.shift(); p.t = 0; p.a = p.a || 0; parts.push(p); return p; };
const shard = (x, y, vx, vy, c, s, l) => add({ k: 2, x, y, vx, vy, g: 900, a: rv(0, TAU), va: rv(-14, 14), w: s, h: s * rv(.7, 1.4), c, l, al: 1, sd: Math.random() });
const spark = (x, y, vx, vy, c, l) => add({ k: 3, x, y, vx, vy, g: 260, w: 9, h: 9, c: [c[0] + .3, c[1] + .3, c[2] + .3], l, al: 1 });
function shatter(F, x, y, pw) { const c = F.b[y][x]; if (!c || y < HID - 1) return; const [X, Y] = xy(x, y), col = c.st ? [.45, .42, .44] : c.e ? hexc(ENCH[c.e].hex) : COL[c.k], n = parts.length > 700 ? 2 : pw > 1 ? 5 : 4; for (let i = 0; i < n; i++) shard(X + rv(-.4, .4) * L.c, Y + rv(-.4, .4) * L.c, rv(-190, 190) * pw + (x - 4.5) * 16, rv(-330, 60) * pw, col, rv(.3, .72) * L.c, rv(.6, 1.15)); add({ k: 3, x: X, y: Y, w: L.c * 2.6, h: L.c * 2.6, c: col, l: .32, al: .75 }); }
const hexc = h => { if (h.length === 4) h = '#' + [...h.slice(1)].map(c => c + c).join(''); return [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255); };
function bolt(x0, y0, x1, y1) { add({ k: 4, x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.hypot(x1 - x0, y1 - y0) * 1.1, h: 44, a: Math.atan2(y1 - y0, x1 - x0), c: [.45, .6, 1], l: .32, al: 1.2, par: 1.6 }); }
function orbs(F, c, at, d) { const n = Math.min(26, 5 + c.n * 3 + Math.log2(d + 1) | 0); for (let i = 0; i < n; i++) add({ k: 3, x: at[0] + rv(-.5, .5) * L.bw, y: at[1] + rv(-12, 12), tx: L.ex + rv(-14, 14), ty: L.ey + rv(-14, 14), w: rv(12, 26), h: rv(12, 26), c: c.n >= 4 ? [1, .78, .3] : [1, .9, .7], l: rv(.28, .44), al: 1, home: 1, cv: rv(-120, 120), trail: 1 }); }
function drawPiece(s, e, r, cx, cy, sz, al = 1, ang = 0) { const cs = cellsOf(s, r), k = COL[SH[s].k]; let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const [x, y] of cs) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } const j = SH[s].junk; for (const [x, y] of cs) GFX.put(cx + (x - (x0 + x1) / 2) * sz, cy + (y - (y0 + y1) / 2) * sz, sz, sz, 0, j ? 10 : 0, j ? 0 : maskOf(cs, x, y) + (e || 0) * 16, .3 + x * .13 + y * .21, k[0], k[1], k[2], al); }
const maskOf = (cs, x, y) => { const h = (a, b) => cs.some(c => c[0] === a && c[1] === b); return (h(x, y - 1) ? 1 : 0) | (h(x + 1, y) ? 2 : 0) | (h(x, y + 1) ? 4 : 0) | (h(x - 1, y) ? 8 : 0); };
function draw(dt, rdt) {
  const F = G.F, fx = GFX.fx, T = G.T; GFX.begin(); const calm = !G.set.shake;
  view.vx += -view.ox * 420 * rdt; view.vx *= Math.exp(-15 * rdt); view.ox += view.vx * rdt; view.vy += -view.oy * 420 * rdt; view.vy *= Math.exp(-15 * rdt); view.oy += view.vy * rdt; view.va += -view.ang * 300 * rdt; view.va *= Math.exp(-13 * rdt); view.ang += view.va * rdt; if (calm) view.ang = view.ox = view.oy = 0; view.sh *= Math.exp(-7 * rdt);
  const sx = rv(-1, 1) * view.sh * .5, sy = rv(-1, 1) * view.sh * .5; const ox = view.ox, oy = view.oy; view.ox += sx; view.oy += sy;
  const ease = (k, to, sp) => fx[k] += (to - fx[k]) * Math.min(1, rdt * sp); fx.beat *= Math.exp(-5 * rdt); if (SND.poll()) fx.beat = 1; else if (!SND.live && Math.floor(T * 1.6) !== Math.floor((T - rdt) * 1.6)) fx.beat = .7;
  const danger = F && F.st !== 'win' ? Math.max(0, heightOf(F) - 11) / 7 : 0; ease('zone', F?.vig ? 1 : 0, 5); ease('bright', F ? .72 : .95, 3); ease('rage', F && F.node.t === 'boss' ? 1 : 0, 2); ease('ab', .0025 + (F?.vig ? .006 : 0) + danger * .006, 4); ease('dark', F && F.dark && !F.vig && F.st !== 'win' ? .955 - fx.beat * .09 - Math.min(.5, fx.fl[3] * 2) : 0, 8); ease('melt', G.set.shake ? (F?.eff.mirror ? 1 : 0) + (F && !F.vig ? 0 : .12) : 0, 2); ease('sat', G.hurt > 0 ? .2 : 1.08, 5); ease('inv', F?.vig && F.vig.n >= 8 && G.set.flash ? 1 : 0, 8); ease('rays', F ? .13 : .2, 2); G.hurt = Math.max(0, (G.hurt || 0) - rdt);
  fx.fl[3] *= Math.exp(-7 * rdt); fx.ctr = F ? [L.ex / GFX.W, 1 - L.ey / GFX.H] : [.5, .66]; SND.S.tension = F ? Math.min(1, .2 + danger * .4 + Math.max(0, F.combo) * .1 + G.run.act * .1 + (1 - F.hp / F.max) * .25) : 0;
  if (F) {
    F.flipA += (F.flip * Math.PI - F.flipA) * Math.min(1, rdt * 5); const A = view.ang + F.flipA; const pc = ACTS[G.run.act % 4].pal[2];
    // monster
    F.foeY += (0 - F.foeY) * Math.min(1, dt * 3.4); F.foeHit = Math.max(0, F.foeHit - rdt * 3.4); F.atk = Math.max(0, F.atk - rdt * 2.4); F.foeR = (F.foeR || 0) * Math.exp(-6 * rdt); F.hpv += (F.hp - F.hpv) * Math.min(1, rdt * 6);
    if (F.foeA) { const br = 1 + .025 * Math.sin(T * 2.1) + fx.beat * .02, s = L.es * br * (1 + F.atk * .4 - F.foeHit * .1); const ey = L.ey + F.foeY * L.es * 1.3 + F.atk * 26 + Math.sin(T * 1.4) * 2.5; GFX.put(L.ex, ey, s * 1.9, s * 1.9, 0, 3, 0, 0, pc[0], pc[1], pc[2], .32 + fx.beat * .15); GFX.put(L.ex + F.foeHit * rv(-5, 5), ey, s, s, F.foeR, 7, F.foeHit * .75, 0, 1, 1 - F.atk * .4, 1 - F.atk * .4, 1); if (F.shield > 0) GFX.put(L.ex, ey, s * 1.15, s * 1.15, T * .3, 5, 0, 0, .5, .8, 1, .8 + .2 * Math.sin(T * 5)); }
    // well
    const bx = L.cx + view.ox, by = L.cy + view.oy; GFX.put(bx, by, L.bw + 14, L.bh + 14, A, 14, L.bw + 14, L.bh + 14, pc[0], pc[1], pc[2], 1); GFX.put(bx, by, L.bw, L.bh, A, 6, 18, 0, pc[0], pc[1], pc[2], .93);
    if (danger > 0) { const t = xy(4.5, HID); GFX.put(t[0], t[1], L.bw, L.c * 5, A, 4, 0, 0, 1, .06, .1, danger * (.5 + .35 * Math.sin(T * 6))); }
    // stack
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { const c = F.b[y][x]; if (!c || c.dead) continue; if (c.oy) { c.vo = (c.vo || 0) + 95 * dt; const d = c.vo * dt; if (Math.abs(c.oy) <= d + .01) { c.oy = 0; c.vo = 0; } else c.oy -= Math.sign(c.oy) * d; } if (y + (c.oy || 0) < HID - .6) continue; const t = xy(x, y + (c.oy || 0)), k = COL[c.k]; if (c.fl > 0) c.fl -= rdt * 5; const f = 1 + Math.max(0, c.fl || 0) * 1.6 + (c.z ? .25 : 0); GFX.put(t[0], t[1], L.c, L.c, A, c.st ? 10 : 0, (c.m || 0) + c.e * 16 + (c.cu ? 256 : 0), c.sd, k[0] * f, k[1] * f, k[2] * f, 1); if (c.z && x === 5) GFX.put(t[0] - L.c / 2, t[1], L.bw * 1.1, L.c * 1.6, A, 4, 0, 0, 1, .85, .5, .14 + fx.beat * .16); }
    // falling piece
    const p = F.p; if (p) { const cs = cellsOf(p.s, p.r), k = COL[SH[p.s].k], m = Math.min(1, rdt * 32); p.vx += (p.x - p.vx) * m; p.vy += (p.y - p.vy) * m; p.va *= Math.exp(-24 * rdt); const gy = dropY(F, p);
      if (F.node.omen !== 'blind') for (const [a, b] of cs) { if (gy + b < HID) continue; const t = xy(p.x + a, gy + b); GFX.put(t[0], t[1], L.c, L.c, A, 1, maskOf(cs, a, b), 0, k[0] * .8 + .2, k[1] * .8 + .2, k[2] * .8 + .2, 1); }
      const n = SH[p.s].n, mc = (n - 1) / 2, co = Math.cos(p.va), si = Math.sin(p.va); let gx = 0, gyy = 0; for (const [a, b] of cs) { const da = a - mc, db = b - mc, t = xy(p.vx + mc + da * co - db * si, p.vy + mc + da * si + db * co); gx += t[0] / cs.length; gyy += t[1] / cs.length; const f = 1.18 + (F.lockT > 0 ? Math.sin(T * 24) * .18 : 0); GFX.put(t[0], t[1], L.c, L.c, A + p.va, SH[p.s].junk ? 10 : 0, maskOf(cs, a, b) + p.e * 16, .3 + a * .13 + b * .21, k[0] * f, k[1] * f, k[2] * f, 1); }
      GFX.put(gx, gyy, L.c * 7, L.c * 7, 0, 3, 0, 0, k[0], k[1], k[2], .2); fx.lp = [gx / GFX.W, 1 - gyy / GFX.H]; }
    fx.br = [L.cx, GFX.H - L.cy, L.bw / 2, L.bh / 2];
    if (F.eff.fog > 0) { const h = L.bh * .62, t = xy(4.5, ROWS - .5 - h / L.c / 2); GFX.put(t[0], t[1], L.bw, h, A, 13, 0, 0, .55, .5, .62, Math.min(1, F.eff.fog)); }
    // side pieces
    if (F.hold) drawPiece(F.hold.s, F.hold.e, 0, L.hx, L.hy, L.pc, F.holds > 0 && !F.eff.hold ? 1 : .35); const nn = has('moth') ? 5 : 4; if (!F.eff.blind) for (let i = 0; i < nn; i++) { const q = i < F.lance ? { s: 'I', e: F.q[i].e } : F.q[i]; drawPiece(q.s, q.e, 0, L.nx, L.ny + i * L.nh, i ? L.pc * .86 : L.pc, 1); }
  }
  // motes in the light
  for (let i = 0; i < 34; i++) { const s = i * 7.31, x = ((s * 53 + T * (6 + i % 5 * 3)) % (GFX.W + 40)) - 20, y = GFX.H - ((s * 97 + T * (9 + i % 7 * 4)) % (GFX.H + 40)); GFX.put(x + Math.sin(T * .6 + i) * 14, y, 5 + i % 4 * 2, 5 + i % 4 * 2, 0, 3, 0, 0, 1, .86, .6, .22 + .22 * Math.sin(T * 1.3 + i * 2)); }
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t += dt; const u = p.t / p.l; if (u >= 1) { parts.splice(i, 1); continue; } let x = p.x, y = p.y, w = p.w, h = p.h, a = p.al; if (p.home) { const e = u * u * (3 - 2 * u); x = p.x + (p.tx - p.x) * e + Math.sin(u * Math.PI) * (p.cv || 0); y = p.y + (p.ty - p.y) * e; if (p.trail && i % 2 === 0 && parts.length < 800) parts.push({ k: 3, x, y, w: w * .6, h: h * .6, c: p.c, l: .16, al: .5, t: 0, a: 0 }); } else { if (p.vx !== undefined) { p.vy += (p.g || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt; } if (p.va) p.a += p.va * dt; if (p.k === 2 || p.k === 8) a *= Math.min(1, (1 - u) * 3); else if (p.k === 4) { h *= 1 - u * .8; a *= 1 - u; } else if (p.k === 9) { a *= 1 - u; } else a *= 1 - u; } if (p.k === 9 && p.vx === undefined && p.l && p.w > L.c * 1.5 && p.al >= .7) { x += Math.cos(p.a) * u * 80; y += Math.sin(p.a) * u * 80; } GFX.put(x, y, w, h, p.a, p.k, p.par || 0, p.sd || 0, p.c[0], p.c[1], p.c[2], a); }
  view.ox = ox; view.oy = oy; GFX.end(T, rdt);
}
