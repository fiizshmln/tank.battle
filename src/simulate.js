// Pixel Tank Battle: arena = pixel screen, tank = 6 pixels (3x3), wall = a group of 3-4 pixels.
// Walls are built from the contribution graph (busier weeks -> more walls).
// It is a free-for-all: the MC, the regular enemies and the boss are all enemies of each other.
// Every decision uses a seeded PRNG -> same data + same seed = same recording.

export const CFG = {
  TICK_MS: 40,            // 1 tick = 40 ms (4 centiseconds, exact for GIF); 1500 ticks = 60 s
  MATCH_SECONDS: 60,      // length of ONE round (including END_HOLD at the end)
  ROUNDS: 2,              // rounds per recording; every round restarts on a new random map
  ROUND_GAP: 8,           // ticks of empty arena between rounds
  WALL_MAX_HITS: 5,       // a wall shape is destroyed by its 5th hit; opacity fades on hits 1..4
  BOSS_RESPAWN: 30,       // the boss is permanent: it comes back this many ticks after dying
  SUBX: 1, SUBY: 3,       // 1 calendar cell = SUBX x SUBY game pixels (default arena: 54x21 pixels)
  MIN_WALLS: 36,          // quiet contribution graph -> seeded filler walls up to this many shapes
  TILE: 3,                // 1 wall tile = 3x3 game pixels
  WALL_P: 0.7,            // wall density (0..1)
  ENEMY_SLOTS: 5,         // max regular enemies alive at once (the boss is not counted). index.js derives it from followers + stars
  ENEMY_ALIVE_MIN: 3,     // regular enemies alive at the start of a round (grows to ENEMY_SLOTS)
  ENEMY_SPAWN_DELAY: 18,  // enemy respawn delay (ticks) + random 0..ENEMY_SPAWN_JITTER
  ENEMY_SPAWN_JITTER: 24,
  PLAYER_MOVE_EVERY: 2,   // the MC moves 1 pixel every 2 ticks
  ROT_STEP: 90,           // degrees turned per tick (90 = crisp LCD-style turns)
  ENEMY_SKILL: 0.98,      // every enemy's intelligence (reaction, aim, fire, speed, planning) = MC x 0.98
  LIVES: 15,              // MC lives per round
  RESPAWN_DELAY: 20,
  INVUL_TICKS: 40,
  FIRE_CD: 5,             // reload time between normal shots (ticks)
  PLAYER_MAX_BULLETS: 1,  // MC bullets in the air for a normal shot (a burst adds one more, so never more than 2)
  PLAYER_REACTION: 0.7,   // per-tick chance the MC dodges an incoming bullet (enemies: x ENEMY_SKILL)
  WALL_SHOT_P: 0.9,       // per-tick chance a tank shoots a wall that blocks its line of fire
  BOSS_HP: 2,             // the boss needs 2 hits to die
  BOSS_HURT_TICKS: 6,     // how long the boss blinks after the first hit (ticks)
  BURST_SHOTS: 2,         // bullets in one MC burst (max 2; 1 = never burst)
  BURST_GAP: 2,           // ticks between the two bullets of a burst
  BURST_CHANCE: 0.2,      // chance that a given MC shot becomes a burst (rare)
  BURST_REST: 90,         // minimum ticks between two bursts (90 ticks = 3.6 s)
  MIN_KILLS: 12,          // preferred recording has at least this many MC kills per round (if possible)
  END_HOLD: 28,           // final ticks: the MC blinks (victory)
  BOOM_TICKS: 2,          // ticks per explosion frame
  ATTEMPTS: 40,           // best recording out of this many seeds per round
};

export const DIRS = [
  { dx: 0, dy: -1 }, // 0 atas
  { dx: 1, dy: 0 },  // 1 kanan
  { dx: 0, dy: 1 },  // 2 bawah
  { dx: -1, dy: 0 }, // 3 kiri
];

// Tank menghadap atas: 6 piksel (index tetap -> warna tiap piksel tetap saat tank berputar)
//  . X .
//  X X X
//  X . X
// Koordinat relatif terhadap pusat tank (0,0).
const REL = [[0, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [1, 1]];
const rotCW = ([x, y]) => [2 - y, x];

// Posisi 6 piksel tank pada sudut `deg` (0 = atas, searah jarum jam). Tiap piksel diputar lalu
// di-snap ke grid 3x3, jadi tetap piksel utuh; di sudut antara (mis. 45 derajat) piksel boleh terlihat
// terpisah. Tidak pernah ada dua piksel di sel yang sama.
const spriteCache = new Map();
export function spriteAt(deg) {
  const a = ((Math.round(deg * 1000) / 1000) % 360 + 360) % 360;
  let c = spriteCache.get(a);
  if (c) return c.px;
  const th = (a * Math.PI) / 180, co = Math.cos(th), si = Math.sin(th);
  const taken = new Set(), px = [];
  for (const [x, y] of REL) {
    const fx = x * co - y * si, fy = x * si + y * co;
    const cand = [];
    for (let gy = -1; gy <= 1; gy++) for (let gx = -1; gx <= 1; gx++) cand.push([gx, gy, (gx - fx) ** 2 + (gy - fy) ** 2]);
    cand.sort((p, q) => p[2] - q[2] || p[1] - q[1] || p[0] - q[0]);
    const pick = cand.find((p) => !taken.has(p[1] * 3 + p[0] + 4));
    taken.add(pick[1] * 3 + pick[0] + 4);
    px.push([pick[0] + 1, pick[1] + 1]);
  }
  c = { px, set: new Set(px.map(([x, y]) => y * 3 + x)) };
  spriteCache.set(a, c);
  return px;
}
const cellsAt = (deg) => { spriteAt(deg); return spriteCache.get(((Math.round(deg * 1000) / 1000) % 360 + 360) % 360).set; };
// sprite 4 arah utama (kompatibilitas)
export const SPR = [0, 1, 2, 3].map((d) => spriteAt(d * 90));

// Bentuk tembok (koordinat dalam kotak 3x3)
const SHAPES = [
  { w: 6, px: [[0, 1], [1, 1], [2, 1]] },                 // 3 piksel berderet
  { w: 4, px: [[0, 0], [0, 1], [1, 1]] },                 // L kecil (3 piksel)
  { w: 3, px: [[0, 0], [0, 1], [0, 2], [1, 2]] },         // L (4 piksel)
  { w: 2, px: [[0, 0], [1, 0], [2, 0], [1, 1]] },         // T
  { w: 2, px: [[0, 0], [1, 0], [0, 1], [1, 1]] },         // kotak 2x2
  { w: 2, px: [[1, 0], [2, 0], [0, 1], [1, 1]] },         // S
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashGrid(grid, salt = "") {
  let h = 2166136261;
  const s = salt + "|" + grid.map((c) => c.join("")).join(",");
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function pickShape(rnd) {
  const tot = SHAPES.reduce((a, s) => a + s.w, 0);
  let r = rnd() * tot;
  let sh = SHAPES[0];
  for (const s of SHAPES) { if ((r -= s.w) < 0) { sh = s; break; } }
  let px = sh.px.map((p) => [...p]);
  for (let i = (rnd() * 4) | 0; i > 0; i--) px = px.map(rotCW);
  if (rnd() < 0.5) px = px.map(([x, y]) => [2 - x, y]);
  const minX = Math.min(...px.map((p) => p[0])), minY = Math.min(...px.map((p) => p[1]));
  px = px.map(([x, y]) => [x - minX, y - minY]);
  const w = Math.max(...px.map((p) => p[0])) + 1, h = Math.max(...px.map((p) => p[1])) + 1;
  const ox = (rnd() * (4 - w)) | 0, oy = (rnd() * (4 - h)) | 0;
  return px.map(([x, y]) => [x + ox, y + oy]);
}

const ri3 = (rnd) => (rnd() * 3) | 0;

function buildArena(grid, cfg, rnd) {
  const T = cfg.TILE, KX = cfg.SUBX, KY = cfg.SUBY, cols = grid.length, rows = grid[0].length;
  const W = Math.ceil((cols * KX) / T) * T, H = rows * KY;
  const TW = W / T, TH = Math.ceil(H / T);
  const tiles = [];
  for (let tc = 0; tc < TW; tc++)
    for (let tr = 0; tr < TH; tr++) {
      // sel calendar yang ditumpuk tile ini
      const c0 = Math.floor((tc * T) / KX), c1 = Math.min(cols - 1, Math.floor((tc * T + T - 1) / KX));
      const r0 = Math.floor((tr * T) / KY), r1 = Math.min(rows - 1, Math.floor((tr * T + T - 1) / KY));
      let act = 0, mx = 0;
      for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) { act += grid[c][r]; mx = Math.max(mx, grid[c][r]); }
      tiles.push({ tc, tr, act, mx, r: rnd(), r2: rnd() });
    }
  const inside = (t) => (px) => t.tc * T + px[0] < W && t.tr * T + px[1] < H;
  const pieces = tiles
    .filter((t) => t.act > 0 && t.r2 < Math.min(1, t.act / 6) * cfg.WALL_P)
    .sort((a, b) => b.act - a.act || a.r - b.r)
    .map((t) => ({ t, px: pickShape(rnd).filter(inside(t)), level: Math.max(1, t.mx) }));
  // kontribusi sepi -> tambah tembok pengisi supaya arena tetap ramai (dibuang duluan kalau arena jadi tidak terhubung)
  if (pieces.length < cfg.MIN_WALLS) {
    const used = new Set(pieces.map((p) => p.t));
    const free = tiles.filter((t) => !used.has(t)).sort((a, b) => a.r - b.r);
    for (const t of free) {
      if (pieces.length >= cfg.MIN_WALLS) break;
      pieces.push({ t, px: pickShape(rnd).filter(inside(t)), level: 2 + ri3(rnd) });
    }
  }

  const evaluate = () => {
    const wall = new Uint8Array(W * H);
    for (const p of pieces) for (const [x, y] of p.px) wall[(p.t.tr * T + y) * W + p.t.tc * T + x] = 1;
    const stand = new Uint8Array(W * H);
    let standN = 0;
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        let ok = 1;
        for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) if (wall[(y + dy) * W + x + dx]) { ok = 0; break; }
        if (ok) { stand[y * W + x] = 1; standN++; }
      }
    // komponen terbesar
    const comp = new Int32Array(W * H).fill(-1);
    let best = [], id = 0;
    for (let i = 0; i < W * H; i++) {
      if (!stand[i] || comp[i] >= 0) continue;
      const q = [i]; comp[i] = id;
      for (let h = 0; h < q.length; h++) {
        const u = q[h], ux = u % W, uy = (u / W) | 0;
        for (const D of DIRS) { const v = (uy + D.dy) * W + ux + D.dx; if (stand[v] && comp[v] < 0) { comp[v] = id; q.push(v); } }
      }
      if (q.length > best.length) best = q;
      id++;
    }
    const main = new Uint8Array(W * H);
    for (const i of best) main[i] = 1;
    return { wall, stand: main, list: best, ratio: best.length / Math.max(1, standN) };
  };

  let ev = evaluate();
  while (pieces.length && ev.ratio < 0.95) { pieces.pop(); ev = evaluate(); }
  const wallPx = [];
  pieces.forEach((p, pid) => { for (const [x, y] of p.px) wallPx.push({ x: p.t.tc * T + x, y: p.t.tr * T + y, level: p.level, pid }); });
  return { W, H, wallPx, wall: ev.wall, stand: ev.stand, list: ev.list, pieces: pieces.length };
}

// Level kontribusi (1..4) tiap slot musuh: diambil dari sel contribution graph yang aktif (deterministik per seed).
function slotLevels(grid, cfg, seed) {
  const rnd = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const pool = [];
  for (const col of grid) for (const v of col) if (v > 0) pool.push(v);
  return Array.from({ length: cfg.ENEMY_SLOTS }, () => (pool.length ? pool[(rnd() * pool.length) | 0] : 1 + ((rnd() * 4) | 0)));
}

export function simulate(grid, cfg = CFG, baseSeed = 1) {
  const levels = slotLevels(grid, cfg, baseSeed);
  const rounds = [];
  for (let r = 0; r < cfg.ROUNDS; r++) {
    // tiap ronde = map baru (seed beda). Jalankan beberapa seed, ambil rekaman terbaik:
    // player selamat sampai waktu habis, banyak kill, sedikit mati.
    let best = null, bestScore = -Infinity, bestAttempt = -1;
    for (let a = 0; a < cfg.ATTEMPTS; a++) {
      const res = play(grid, cfg, (baseSeed + r * 104729 + a * 7919) >>> 0, levels);
      const score = (res.won ? 1000 : 0) + (res.kills >= cfg.MIN_KILLS ? 100 : 0) + res.kills - 2 * res.deaths;
      if (score > bestScore) { best = res; bestScore = score; bestAttempt = a; }
    }
    rounds.push({ ...best, attempt: bestAttempt });
  }
  return merge(rounds, cfg);
}

// Gabungkan semua ronde jadi satu timeline (ronde1 -> jeda -> ronde2 -> jeda -> ...).
function merge(rounds, cfg) {
  const GAP = cfg.ROUND_GAP;
  const N = rounds.reduce((a, r) => a + r.N + GAP, 0);
  const none = { x: 0, y: 0, a: 0, v: 0, h: 1 }, noneB = { x: 0, y: 0, al: 0 };
  const tanks = rounds[0].tanks.map((k0, ti) => {
    const series = [], bseries = k0.bseries.map(() => []);
    for (const r of rounds) {
      series.push(...r.tanks[ti].series);
      bseries.forEach((bs, si) => bs.push(...r.tanks[ti].bseries[si]));
      for (let g = 0; g < GAP; g++) { series.push(none); bseries.forEach((bs) => bs.push(noneB)); }
    }
    return { id: k0.id, kind: k0.kind, boss: !!k0.boss, hpMax: k0.hpMax, slot: k0.slot, level: k0.level, series, bseries };
  });
  const walls = [], explosions = [];
  let off = 0;
  for (const r of rounds) {
    for (const e of r.explosions) explosions.push({ ...e, t: e.t + off });
    const logBy = new Map();
    for (const ev of r.wallLog) (logBy.get(ev.pid) || logBy.set(ev.pid, []).get(ev.pid)).push(ev);
    for (const w of r.walls) {
      const ch = [[off, 1]];
      for (const ev of logBy.get(w.pid) || []) ch.push([off + ev.t, ev.hits >= cfg.WALL_MAX_HITS ? 0 : 1 - ev.hits / cfg.WALL_MAX_HITS]);
      ch.push([off + r.N, 0]);
      walls.push({ x: w.x, y: w.y, ch });
    }
    off += r.N + GAP;
  }
  const W = rounds[0].W, H = rounds[0].H;
  return {
    N, W, H, tanks, walls, explosions, rounds: rounds.length,
    won: rounds.every((r) => r.won), kills: rounds.reduce((a, r) => a + r.kills, 0),
    enemyKills: rounds.reduce((a, r) => a + r.enemyKills, 0),
    shots: rounds.reduce((a, r) => a + r.stats.shots, 0), bursts: rounds.reduce((a, r) => a + r.stats.bursts, 0),
    deaths: rounds.reduce((a, r) => a + r.deaths, 0), livesLeft: rounds[rounds.length - 1].livesLeft,
    pieces: rounds.reduce((a, r) => a + r.pieces, 0), attempt: rounds.map((r) => r.attempt).join(","),
  };
}

const INF = 1 << 28;

function play(grid, cfg, seed, levels) {
  const rnd = mulberry32(seed);
  const ri = (n) => (rnd() * n) | 0;
  const A = buildArena(grid, cfg, rnd);
  const { W, H, wall, stand } = A;
  const MATCH = Math.round((cfg.MATCH_SECONDS * 1000) / cfg.TICK_MS);
  const ENDT = MATCH - cfg.END_HOLD;
  const ROT = cfg.ROT_STEP;
  const TURN_COST = 4;
  let t = 0, lives = cfg.LIVES, kills = 0, enemyKills = 0, deaths = 0, lost = false, endAt = -1, ended = false;
  const stats = { shots: 0, bursts: 0 };
  const explosions = [];
  const tanks = [];
  const heat = new Float32Array(W * H);
  // tembok = bentuk utuh (gabungan beberapa piksel): satu tembakan di piksel mana pun merusak SELURUH bentuk
  const pieceOf = new Int16Array(W * H).fill(-1);
  const pieceCells = [], pieceHits = [];
  for (const w of A.wallPx) { (pieceCells[w.pid] ||= []).push(w.y * W + w.x); pieceOf[w.y * W + w.x] = w.pid; pieceHits[w.pid] = 0; }
  const wallLog = [];                    // {t,pid,hits} -> dipakai renderer untuk opacity tembok
  const mk = (kind, extra = {}) => {
    // MC punya beberapa slot peluru (burst); musuh cuma 1 peluru di udara
    const nb = kind === "P" ? Math.max(1, cfg.BURST_SHOTS) : 1;
    const k = { id: tanks.length, kind, x: 0, y: 0, dir: 1, ang: 90, spin: 1, alive: false, bullets: [], nb, cd: 0, mcd: 0, invul: 0,
      respawnAt: -1, path: [], planT: -99, blocked: 0, hp: 1, hpMax: 1, hurtUntil: 0, burstLeft: 0, burstAt: 0, burstDir: 0,
      lastB: Array.from({ length: nb }, () => ({ x: 0, y: 0 })), bseries: Array.from({ length: nb }, () => []),
      series: [], ...extra };
    tanks.push(k);
    return k;
  };
  const P = mk("P");
  for (let i = 0; i < cfg.ENEMY_SLOTS; i++) mk("E", { slot: i, level: levels[i % levels.length] });
  const boss = mk("E", { boss: true, hp: cfg.BOSS_HP, hpMax: cfg.BOSS_HP });  // Raja: 1 musuh permanen, 2 nyawa
  const enemies = tanks.filter((k) => k.kind === "E");
  const regular = enemies.filter((k) => !k.boss);
  const shuffle = (a) => a.map((v) => [rnd(), v]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);

  // ---------- dasar: hit-test, gerak, rotasi ----------
  const tankPixelAt = (px, py, self) => {
    for (const k of tanks) {
      if (!k.alive || k === self) continue;
      const sx = px - (k.x - 1), sy = py - (k.y - 1);
      if (sx >= 0 && sx < 3 && sy >= 0 && sy < 3 && cellsAt(k.ang).has(sy * 3 + sx)) return k;
    }
    return null;
  };
  const canStandAt = (k, x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= H || !stand[y * W + x]) return false;
    for (const o of tanks) if (o !== k && o.alive && Math.max(Math.abs(o.x - x), Math.abs(o.y - y)) < 3) return false;
    return true;
  };
  const canMoveDir = (k, d) => canStandAt(k, k.x + DIRS[d].dx, k.y + DIRS[d].dy);
  const moveTank = (k, d) => { if (!canMoveDir(k, d)) return false; k.x += DIRS[d].dx; k.y += DIRS[d].dy; return true; };

  // rotasi bertahap: ROT derajat per tick lewat jalur terpendek (tiap tank punya arah putar tetap untuk 180 derajat)
  const settled = (k) => k.ang === k.dir * 90;
  function turnStep(k) {
    const diff0 = ((k.dir * 90 - k.ang + 540) % 360) - 180; // [-180,180)
    const diff = Math.abs(diff0) === 180 ? 180 * k.spin : diff0;
    const st = Math.min(ROT, Math.abs(diff)) * Math.sign(diff);
    k.ang = (k.ang + st + 360) % 360;
  }
  // menghadap arah d; true kalau sudah menghadap (sprite lurus), false kalau masih/baru berputar (makan 1 tick)
  function face(k, d) {
    if (k.dir !== d) { k.dir = d; k.spin = rnd() < 0.5 ? 1 : -1; }
    if (settled(k)) return true;
    turnStep(k);
    return false;
  }

  function rayHit(x, y, d, max, self) {
    let px = x + DIRS[d].dx * 2, py = y + DIRS[d].dy * 2;
    for (let s = 0; s < max; s++) {
      if (px < 0 || py < 0 || px >= W || py >= H || wall[py * W + px]) return null;
      const tk = tankPixelAt(px, py, self);
      if (tk) return { tk, dist: s + 2 };
      px += DIRS[d].dx; py += DIRS[d].dy;
    }
    return null;
  }
  // seperti rayHit tapi boleh menembus maksimal `maxW` sel tembok (tembok itu harus dihancurkan dulu)
  function rayHitThru(x, y, d, max, self, maxW) {
    let px = x + DIRS[d].dx * 2, py = y + DIRS[d].dy * 2, walls = 0;
    for (let s = 0; s < max; s++) {
      if (px < 0 || py < 0 || px >= W || py >= H) return null;
      if (wall[py * W + px] && ++walls > maxW) return null;
      const tk = tankPixelAt(px, py, self);
      if (tk) return { tk, dist: s + 2, walls };
      px += DIRS[d].dx; py += DIRS[d].dy;
    }
    return null;
  }
  // menembak tembok yang menghalangi garis tembak ke lawan (kecerdasan menghancurkan tembok). true = tank sibuk melakukannya
  function wallShot(k, isFoe, cd) {
    let best = null;
    for (let d = 0; d < 4; d++) {
      const r = rayHitThru(k.x, k.y, d, 45, k, 3);
      if (r && r.walls > 0 && isFoe(r.tk) && (!best || r.dist < best.dist)) best = { d, dist: r.dist };
    }
    if (!best || rnd() > cfg.WALL_SHOT_P) return false;
    if (!face(k, best.d)) return true;
    fire(k, cd);
    return true;
  }

  // arah + jarak terdekat dari k ke target (garis lurus tanpa tembok)
  function sees(k, target, max = 45) {
    let best = null;
    for (let d = 0; d < 4; d++) {
      const r = rayHit(k.x, k.y, d, max, k);
      if (r && r.tk === target && (!best || r.dist < best.dist)) best = { d, dist: r.dist };
    }
    return best;
  }

  // peluru mengenai tank: Raja punya BOSS_HP nyawa (kena sekali = terluka & berkedip), tank lain langsung hancur
  function hitTank(k, by) {
    if (k.boss && --k.hp > 0) { k.hurtUntil = t + cfg.BOSS_HURT_TICKS; return; }
    killTank(k, by);
  }
  function killTank(k, by) {
    k.alive = false; k.burstLeft = 0;
    explosions.push({ t, x: k.x, y: k.y });
    if (k.kind === "P") { deaths++; lives--; if (lives > 0) k.respawnAt = t + cfg.RESPAWN_DELAY; else lost = true; }
    else { if (by === P) kills++; else enemyKills++; k.respawnAt = k.boss ? t + cfg.BOSS_RESPAWN : t + cfg.ENEMY_SPAWN_DELAY + ri(cfg.ENEMY_SPAWN_JITTER + 1); }
  }

  const freeSlot = (k) => { for (let i = 0; i < k.nb; i++) if (!k.bullets.some((b) => b.slot === i)) return i; return -1; };
  // lahir di piksel moncong; ikut diproses di stepBullets pada tick yang sama
  const shoot = (k, slot) => { k.bullets.push({ owner: k, slot, x: k.x + DIRS[k.dir].dx, y: k.y + DIRS[k.dir].dy, dir: k.dir, dead: false, ghost: false }); };
  // Normal shots: 1 bullet. The MC sometimes (BURST_CHANCE, at most once per BURST_REST ticks) fires a 2-bullet burst:
  // the first bullet leaves now, the second follows BURST_GAP ticks later (see playerAct).
  function fire(k, cd, allowBurst = true) {
    if (k.cd > 0 || !settled(k) || k.burstLeft > 0) return false;
    const slot = freeSlot(k);
    if (slot < 0) return false;
    if (k.kind === "P") {
      if (k.bullets.length >= cfg.PLAYER_MAX_BULLETS) return false;
      const burst = allowBurst && cfg.BURST_SHOTS > 1 && t >= (k.nextBurstAt || 0) && rnd() < cfg.BURST_CHANCE;
      shoot(k, slot); stats.shots++;
      if (burst) {
        stats.bursts++;
        k.burstLeft = cfg.BURST_SHOTS - 1; k.burstAt = t + cfg.BURST_GAP; k.burstDir = k.dir;
        k.cd = (cfg.BURST_SHOTS - 1) * cfg.BURST_GAP + cd;
        k.nextBurstAt = t + cfg.BURST_REST;
      } else k.cd = cd;
      return true;
    }
    if (k.bullets.length >= k.nb) return false;   // enemies: one bullet in the air
    k.cd = cd;
    shoot(k, slot);
    return true;
  }

  // tembok bisa hancur PER BENTUK: tembakan 1..4 memudarkan seluruh bentuk, tembakan ke-WALL_MAX_HITS menghancurkan seluruh bentuk
  function damageWalls(idxList) {
    for (const pid of new Set(idxList.map((i) => pieceOf[i]))) {
      if (pid < 0 || pieceHits[pid] >= cfg.WALL_MAX_HITS) continue;
      pieceHits[pid]++;
      wallLog.push({ t, pid, hits: pieceHits[pid] });
      if (pieceHits[pid] < cfg.WALL_MAX_HITS) continue;
      for (const i of pieceCells[pid]) wall[i] = 0;
      for (const i of pieceCells[pid]) {
        const x = i % W, y = (i / W) | 0;
        for (let cy = y - 2; cy <= y + 2; cy++)
          for (let cx = x - 2; cx <= x + 2; cx++) {
            if (cx < 1 || cy < 1 || cx >= W - 1 || cy >= H - 1) continue;
            let ok = 1;
            for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) if (wall[(cy + dy) * W + cx + dx]) { ok = 0; break; }
            if (ok) stand[cy * W + cx] = 1;
          }
      }
    }
  }

  // ---------- peluru: semua peluru bergerak serempak 1 sel/tick ----------
  // sel yang ditempati peluru (semua peluru 1 piksel, termasuk peluru Raja)
  const cellsOf = (x, y) => [[x, y]];
  const overlap = (A1, B1) => A1.some(([x, y]) => B1.some(([u, v]) => u === x && v === y));

  function stepBullets() {
    const live = [];
    for (const k of tanks) for (const b of k.bullets) if (!b.dead) live.push(b);
    for (const b of live) {
      const D = DIRS[b.dir];
      b.nx = b.x + D.dx; b.ny = b.y + D.dy; b.fate = null;
      b.cur = cellsOf(b.x, b.y); b.nxt = cellsOf(b.nx, b.ny);
    }
    // 0. tank yang berjalan/berputar ke sel peluru -> kena
    for (const b of live) for (const [cx, cy] of b.cur) { const tk = tankPixelAt(cx, cy, b.owner); if (tk) { b.fate = { hit: tk }; break; } }
    // 1. tembok / batas arena
    for (const b of live) {
      if (b.fate) continue;
      let blocked = false; const idx = [];
      for (const [cx, cy] of b.nxt) {
        if (cx < 0 || cy < 0 || cx >= W || cy >= H) blocked = true;
        else if (wall[cy * W + cx]) { blocked = true; idx.push(cy * W + cx); }
      }
      if (blocked) b.fate = { wall: true, idx };
    }
    // 2. peluru vs peluru: sel tujuan sama ATAU saling bertukar tempat -> keduanya hancur di titik temu
    for (let i = 0; i < live.length; i++)
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i], b = live[j];
        if (a.fate || b.fate || a.owner === b.owner) continue;   // peluru satu tank (burst) tidak saling tabrak
        if (overlap(a.nxt, b.nxt)) a.fate = b.fate = { clash: "cell" };
        else if (overlap(a.nxt, b.cur) && overlap(b.nxt, a.cur)) a.fate = b.fate = { clash: "swap" };
      }
    // 3. peluru vs tank
    for (const b of live) {
      if (b.fate) continue;
      for (const [cx, cy] of b.nxt) { const tk = tankPixelAt(cx, cy, b.owner); if (tk) { b.fate = { hit: tk }; break; } }
    }
    // terapkan
    for (const b of live) {
      const f = b.fate;
      if (!f) { b.x = b.nx; b.y = b.ny; continue; }
      b.dead = true;
      if (f.clash === "cell") { b.x = b.nx; b.y = b.ny; b.ghost = true; } // terlihat bertemu 1 frame lalu hilang
      else if (f.hit && f.hit !== b.owner && !(f.hit.invul > t)) hitTank(f.hit, b.owner);
      else if (f.wall) damageWalls(f.idx);
    }
  }

  function snapshot() {
    for (const k of tanks) {
      let v = k.alive ? 1 : 0;
      if (v && k.invul > t && t % 2 === 1) v = 0; // kedip saat kebal
      if (v && k.hurtUntil > t && t % 2 === 1) v = 0; // Raja berkedip saat kena peluru pertama
      if (v && k === P && endAt >= 0 && (t - endAt) % 2 === 1) v = 0; // kedip menang
      k.series.push({ x: k.x, y: k.y, a: k.ang, v, h: k.hp });
      for (let s = 0; s < k.nb; s++) {
        const b = k.bullets.find((q) => q.slot === s);
        if (b) k.lastB[s] = { x: b.x, y: b.y };
        const lb = k.lastB[s];
        k.bseries[s].push({ x: lb.x, y: lb.y, al: b && (!b.dead || b.ghost) ? 1 : 0 });
      }
      k.bullets = k.bullets.filter((b) => !b.dead);
    }
  }

  // ---------- navigasi: Dijkstra dengan penalti belok (jalur lurus panjang, tidak zig-zag) ----------
  function route(sx, sy, d0, extra = null) {
    const NS = W * H * 4;
    const cost = new Int32Array(NS).fill(INF), prev = new Int32Array(NS).fill(-1);
    const buckets = [];
    const push = (s, c) => { (buckets[c] ||= []).push(s); };
    const s0 = (sy * W + sx) * 4 + d0;
    cost[s0] = 0; push(s0, 0);
    for (let c = 0; c < buckets.length; c++) {
      const b = buckets[c];
      if (!b) continue;
      for (let i = 0; i < b.length; i++) {
        const s = b[i];
        if (cost[s] !== c) continue;
        const dir = s & 3, u = s >> 2, ux = u % W, uy = (u / W) | 0;
        for (const nd of [(dir + 1) & 3, (dir + 3) & 3]) {
          const ns = u * 4 + nd, nc = c + TURN_COST;
          if (nc < cost[ns]) { cost[ns] = nc; prev[ns] = s; push(ns, nc); }
        }
        const vx = ux + DIRS[dir].dx, vy = uy + DIRS[dir].dy;
        if (vx >= 0 && vy >= 0 && vx < W && vy < H && stand[vy * W + vx]) {
          const ns = (vy * W + vx) * 4 + dir, nc = c + 1 + (extra && extra[vy * W + vx] ? 6 : 0);
          if (nc < cost[ns]) { cost[ns] = nc; prev[ns] = s; push(ns, nc); }
        }
      }
    }
    const cc = new Int32Array(W * H).fill(INF), cs = new Int32Array(W * H).fill(-1);
    const cells = [];
    for (let u = 0; u < W * H; u++) {
      for (let d = 0; d < 4; d++) if (cost[u * 4 + d] < cc[u]) { cc[u] = cost[u * 4 + d]; cs[u] = u * 4 + d; }
      if (cc[u] < INF && u !== sy * W + sx) cells.push(u);
    }
    const pathTo = (u) => {
      const path = [];
      let s = cs[u];
      while (s !== -1 && s !== s0) {
        const cell = s >> 2;
        if (!path.length || path[path.length - 1].c !== cell) path.push({ c: cell, x: cell % W, y: (cell / W) | 0 });
        s = prev[s];
      }
      return path.reverse().filter((p) => p.c !== sy * W + sx);
    };
    return { cost: cc, cells, pathTo };
  }

  // sel yang punya garis tembak ke target (jarak minD..maxD)
  function losCells(R, self, tgt, minD, maxD, thru = false) {
    const out = [];
    for (const u of R.cells) {
      const x = u % W, y = (u / W) | 0;
      let d = -1, dd = 0;
      if (Math.abs(x - tgt.x) <= 1 && Math.abs(y - tgt.y) > 1) { d = tgt.y < y ? 0 : 2; dd = Math.abs(y - tgt.y); }
      else if (Math.abs(y - tgt.y) <= 1 && Math.abs(x - tgt.x) > 1) { d = tgt.x < x ? 3 : 1; dd = Math.abs(x - tgt.x); }
      if (d < 0 || dd < minD || dd > maxD) continue;
      const r = thru ? rayHitThru(x, y, d, maxD + 4, self, 3) : rayHit(x, y, d, maxD + 4, self);
      if (r && r.tk === tgt && (!thru || r.walls > 0)) out.push({ u, d, dd, cost: R.cost[u] });
    }
    return out;
  }
  // posisi tembak langsung + posisi tembak yang harus menghancurkan tembok dulu (sedikit lebih mahal)
  const losAny = (R, self, tgt, minD, maxD) => [
    ...losCells(R, self, tgt, minD, maxD),
    ...losCells(R, self, tgt, minD, maxD, true).map((o) => ({ ...o, cost: o.cost + 14 })),
  ];
  const cheb = (x1, y1, x2, y2) => Math.max(Math.abs(x1 - x2), Math.abs(y1 - y2));
  const argMin = (arr, f) => { let b = null, bv = Infinity; for (const a of arr) { const v = f(a); if (v < bv) { bv = v; b = a; } } return b; };
  const sample = (arr, n) => Array.from({ length: Math.min(n, arr.length) }, () => arr[ri(arr.length)]);

  const slow = (k, period) => period + (k.kind === "E" && rnd() > cfg.ENEMY_SKILL ? 1 : 0); // musuh sesekali (2%) telat melangkah
  // ikuti jalur: putar dulu (bertahap), lalu jalan. true = tank sedang melakukan sesuatu
  function follow(k, period) {
    let nx = k.path[0];
    if (!nx) return false;
    if (Math.abs(nx.x - k.x) + Math.abs(nx.y - k.y) !== 1) { k.path = []; return false; }
    const d = nx.x > k.x ? 1 : nx.x < k.x ? 3 : nx.y > k.y ? 2 : 0;
    if (!face(k, d)) return true;
    if (k.mcd > 0) return true;
    if ((k === P || rnd() < k.react * 2) && !incoming(k, 99) && incoming(k, 99, nx.x, nx.y)) return true; // tunggu peluru lewat
    if (moveTank(k, d)) { k.mcd = slow(k, period); k.path.shift(); k.blocked = 0; return true; }
    if (++k.blocked > 10) { k.path = []; k.blocked = 0; k.planT = -99; }
    return true;
  }
  function stepDir(k, d, period) {
    if (!face(k, d)) return true;
    if (k.mcd > 0) return true;
    if (moveTank(k, d)) { k.mcd = slow(k, period); return true; }
    return false;
  }
  // menghindar: pilih satu arah (menjauhi tengah lajur peluru) lalu KONSISTEN sampai peluru lewat
  function dodge(k, dg, period) {
    if (!(k.dodgeDir !== undefined && k.dodgeUntil > t && dg.includes(k.dodgeDir) && canMoveDir(k, k.dodgeDir))) {
      let opts = dg.filter((d) => canMoveDir(k, d));
      // lajur tidak tepat di tengah: hanya boleh menjauh (jangan melangkah ke tengah lajur peluru)
      // (peluru masih jauh -> boleh menyeberangi lajur ke sisi lain kalau sisi dekat terhalang tembok)
      if (dg.pref >= 0 && (dg.dist < 14 || opts.includes(dg.pref))) opts = opts.filter((d) => d === dg.pref);
      if (!opts.length) return false;
      const turn = (d) => Math.abs(((d * 90 - k.ang + 540) % 360) - 180);
      k.dodgeDir = argMin(shuffle(opts), (q) => turn(q));
    }
    k.dodgeUntil = t + 6; // komitmen bergulir selama peluru masih mengancam
    k.path = [];
    return stepDir(k, k.dodgeDir, period);
  }
  // peluru lawan yang menuju lajur tank di (x,y). Mengembalikan arah menghindar [kiri/kanan] atau [atas/bawah],
  // dengan .pref = arah yang menjauhi tengah lajur peluru, .b = pelurunya
  function incoming(k, range, x = k.x, y = k.y) {
    let best = null;
    for (const o of tanks) {
      if (o === k) continue;
      for (const b of o.bullets) {
        if (b.dead) continue;
        const D = DIRS[b.dir];
        let r = null;
        if (D.dx === 0 && Math.abs(b.x - x) <= 1 && (b.y - y) * D.dy < 0 && Math.abs(b.y - y) <= range)
          r = Object.assign([1, 3], { b, dist: Math.abs(b.y - y), pref: x > b.x ? 1 : x < b.x ? 3 : -1 });
        else if (D.dy === 0 && Math.abs(b.y - y) <= 1 && (b.x - x) * D.dx < 0 && Math.abs(b.x - x) <= range)
          r = Object.assign([0, 2], { b, dist: Math.abs(b.x - x), pref: y > b.y ? 2 : y < b.y ? 0 : -1 });
        if (r && (!best || r.dist < best.dist)) best = r;
      }
    }
    return best;
  }

  function pickSpot(minDist) {
    const L = A.list;
    for (let n = 0; n < 200; n++) {
      const u = L[ri(L.length)], x = u % W, y = (u / W) | 0;
      if (!canStandAt(null, x, y)) continue;
      if (tanks.some((o) => o.alive && Math.max(Math.abs(o.x - x), Math.abs(o.y - y)) < minDist)) continue;
      return { x, y };
    }
    return null;
  }

  // ---------- PLAYER ----------
  // Mode bergantian secara acak: hunt (kejar & cari garis tembak), stalk (duel jarak jauh), hold (diam
  // menyapu pandangan), wander (jelajah tempat baru), evade (kabur saat nyawa tinggal 1).
  const MODES = [["hunt", 36], ["stalk", 30], ["hold", 22], ["wander", 12]];
  function pickMode() {
    const ms = lives <= 1 ? [...MODES, ["evade", 30]] : MODES;
    let r = rnd() * ms.reduce((a, m) => a + m[1], 0), m = ms[0][0];
    for (const [name, w] of ms) { if ((r -= w) < 0) { m = name; break; } }
    P.mode = m;
    P.modeUntil = t + (m === "hold" ? 30 + ri(50) : 90 + ri(200));
    P.path = []; P.planT = -99; P.target = null;
  }

  // sel yang berada di lajur tembak musuh (3 piksel lebar, sampai kena tembok) -> jalur player menghindarinya
  function exposureMap(list) {
    const m = new Uint8Array(W * H);
    for (const e of list) {
      for (let d = 0; d < 4; d++) {
        let x = e.x + DIRS[d].dx * 2, y = e.y + DIRS[d].dy * 2;
        for (let n = 0; n < 48 && x >= 0 && y >= 0 && x < W && y < H && !wall[y * W + x]; n++, x += DIRS[d].dx, y += DIRS[d].dy)
          for (let o = -1; o <= 1; o++) {
            const cx = x + (DIRS[d].dx === 0 ? o : 0), cy = y + (DIRS[d].dy === 0 ? o : 0);
            if (cx >= 0 && cy >= 0 && cx < W && cy < H) m[cy * W + cx] = 1;
          }
      }
    }
    return m;
  }

  function playerPlan() {
    P.planT = t;
    const alive = enemies.filter((e) => e.alive);
    P.path = [];
    if (!alive.length || P.mode === "hold") return;
    const R = route(P.x, P.y, P.dir, exposureMap(alive));
    let goal = -1;
    if (P.mode === "wander") {
      const c = argMin(sample(R.cells.filter((u) => R.cost[u] >= 12 && R.cost[u] <= 70), 14), (u) => heat[u] + rnd() * 3);
      if (c !== undefined && c !== null) goal = c;
    } else if (P.mode === "evade") {
      const c = argMin(sample(R.cells.filter((u) => R.cost[u] <= 60), 40), (u) => {
        const x = u % W, y = (u / W) | 0;
        return -2 * Math.min(...alive.map((e) => cheb(x, y, e.x, e.y))) + R.cost[u] * 0.4 + heat[u] * 0.3 + rnd() * 5;
      });
      if (c !== null) goal = c;
    } else {
      if (!P.target || !P.target.alive || t - P.targetT > 120) {
        P.target = alive[ri(alive.length)]; P.targetT = t;
        // sering memilih yang terdekat, kadang acak
        if (rnd() < 0.55) P.target = argMin(alive, (e) => cheb(P.x, P.y, e.x, e.y));
      }
      const tgt = P.target;
      const cands = losAny(R, P, tgt, P.mode === "stalk" ? 12 : 8, 42);
      const c = argMin(cands, (o) => o.cost + heat[o.u] * 0.7 + rnd() * 10);
      if (c) goal = c.u;
      else {
        const near = argMin(sample(R.cells, 60), (u) => cheb(u % W, (u / W) | 0, tgt.x, tgt.y) * 1.5 + R.cost[u] * 0.3 + heat[u] * 0.3 + rnd() * 6);
        if (near !== null) goal = near;
      }
    }
    if (goal >= 0) P.path = R.pathTo(goal);
  }

  function playerAct() {
    if (!P.alive) {
      if (lives > 0 && P.respawnAt >= 0 && t >= P.respawnAt) {
        const c = pickSpot(12);
        if (c) { P.x = c.x; P.y = c.y; P.dir = 1; P.ang = 90; P.alive = true; P.invul = t + cfg.INVUL_TICKS; P.respawnAt = -1; P.path = []; P.mode = null; P.burstLeft = 0; }
      }
      return;
    }
    if (!P.mode || t >= P.modeUntil) pickMode();
    if (P.lastCell !== P.y * W + P.x) { P.lastCell = P.y * W + P.x; heat[P.lastCell] += 3; }
    const PM = cfg.PLAYER_MOVE_EVERY;

    // 1. menghindari peluru
    const dg = incoming(P, 32);
    if (dg) {
      if (P.dodgeUntil > t || rnd() < cfg.PLAYER_REACTION) { if (dodge(P, dg, PM)) { P.burstLeft = 0; return; } }
      else { if (!settled(P)) turnStep(P); return; } // sepersekian detik kaget: tidak ganti arah
      // tidak bisa menghindar (terhalang tembok): tembak balik peluru yang datang lurus -> keduanya hancur
      const b = dg.b, D = DIRS[b.dir];
      if ((D.dx === 0 && b.x === P.x) || (D.dy === 0 && b.y === P.y)) {
        if (face(P, (b.dir + 2) & 3)) { if (fire(P, cfg.FIRE_CD, false)) return; } else return;
      }
    }

    // 1b. peluru beruntun: tank diam membidik, peluru berikutnya keluar tiap BURST_GAP tick
    if (P.burstLeft > 0) {
      if (P.dir !== P.burstDir || !settled(P)) P.burstLeft = 0;
      else {
        if (t >= P.burstAt) {
          const slot = freeSlot(P);
          if (slot >= 0) shoot(P, slot);
          P.burstLeft--; P.burstAt = t + cfg.BURST_GAP;
        }
        return;
      }
    }

    // 2. bidik & tembak musuh yang segaris
    let best = null;
    for (let d = 0; d < 4; d++) {
      const r = rayHit(P.x, P.y, d, 45, P);
      if (r && r.tk.kind === "E" && (!best || r.dist < best.dist)) best = { d, dist: r.dist };
    }
    if (best) {
      if (!P.seen) { P.seen = true; P.reactAt = t + ri(5); }   // sedikit waktu reaksi biar tidak robotik
      if (t >= P.reactAt && rnd() < 0.93) {
        if (!face(P, best.d)) { return; }
        if (fire(P, cfg.FIRE_CD)) { return; }
        if (rnd() < 0.7) return; // menunggu reload sambil membidik
      }
    } else P.seen = false;
    if (!best && wallShot(P, (tk) => tk.kind === "E", cfg.FIRE_CD)) return;   // lawan di balik tembok -> hancurkan tembok

    // 3. sedang berputar menyelesaikan belokan
    if (!settled(P) && !P.path.length) { turnStep(P); return; }

    // 4. perilaku sesuai mode
    if (P.mode === "hold") {
      const near = argMin(enemies.filter((e) => e.alive), (e) => cheb(P.x, P.y, e.x, e.y));
      if (t >= (P.scanAt ?? 0)) {
        P.scanAt = t + 20 + ri(30);
        const open = shuffle([0, 1, 2, 3]).filter((d) => !wall[(P.y + DIRS[d].dy * 3) * W + P.x + DIRS[d].dx * 3]);
        if (near && rnd() < 0.6) {
          const dx = near.x - P.x, dy = near.y - P.y;
          P.scanDir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
        } else P.scanDir = open.length ? open[0] : P.dir;
      }
      face(P, P.scanDir ?? P.dir);
      return;
    }
    
    if (!P.path.length || t - P.planT >= 40) playerPlan();
    if (!follow(P, PM)) {
      // jalur habis / tidak ada tujuan: ganti mode lebih cepat supaya tidak diam/mengulang
      if (!P.path.length && t - P.planT > 6) P.modeUntil = Math.min(P.modeUntil, t + ri(30));
    }
  }

  // ---------- ENEMIES (free-for-all) ----------
  // Nothing is personal: the MC, the regular enemies and the boss are all enemies of each other. Every enemy picks its
  // own target among ALL other living tanks (the nearest one ~55% of the time, otherwise a random one) and shoots
  // whatever tank it sees in a straight line, so enemies also kill each other.
  const ROLES = [["hunter", 34], ["flanker", 26], ["roamer", 20], ["sniper", 20]];
  const foesOf = (k) => tanks.filter((o) => o !== k && o.alive);
  function pickTarget(e) {
    const foes = foesOf(e);
    if (!foes.length) { e.target = null; return null; }
    if (e.target && e.target.alive && t - e.targetT <= 120) return e.target;
    e.targetT = t;
    e.target = rnd() < 0.55 ? argMin(foes, (o) => cheb(e.x, e.y, o.x, o.y)) : foes[ri(foes.length)];
    return e.target;
  }
  // nearest tank (any tank) standing in a straight, wall-free line of fire
  function seesAny(k, max = 45) {
    let best = null;
    for (let d = 0; d < 4; d++) {
      const r = rayHit(k.x, k.y, d, max, k);
      if (r && (!best || r.dist < best.dist)) best = { d, dist: r.dist, tk: r.tk };
    }
    return best;
  }
  function initEnemy(e) {
    const sk = cfg.ENEMY_SKILL;
    e.speed = cfg.PLAYER_MOVE_EVERY;           // same step speed as the MC
    e.eager = 0.93 * sk;                        // per-tick chance to aim and fire when it sees a tank (MC: 0.93)
    e.react = cfg.PLAYER_REACTION * sk;         // chance to dodge a bullet (MC: 0.7)
    e.fireCd = cfg.FIRE_CD + (rnd() > sk ? 1 : 0);
    e.holdUntil = 0; e.path = []; e.planT = -99; e.engage = 0; e.seen = false; e.sprayAt = t + 20 + ri(60);
    e.target = null; e.targetT = -999;
    pickRole(e);
  }
  function pickRole(e) {
    let r = rnd() * ROLES.reduce((a, m) => a + m[1], 0);
    for (const [name, w] of ROLES) { if ((r -= w) < 0) { e.role = name; break; } }
    e.roleUntil = t + 100 + ri(220);
    e.path = []; e.planT = -99;
  }

  function enemyPlan(e) {
    e.planT = t + ri(8);
    e.path = [];
    const tgt = pickTarget(e);
    const foes = foesOf(e);
    const R = route(e.x, e.y, e.dir, foes.length ? exposureMap(foes) : null); // avoid every other tank's firing lanes
    let goal = -1;
    const role = tgt ? e.role : "roamer";
    if (role === "roamer") {
      const c = argMin(sample(R.cells.filter((u) => R.cost[u] >= 10 && R.cost[u] <= 80), 10), () => rnd());
      if (c !== null) goal = c;
    } else if (role === "hunter") {
      const c = argMin(losAny(R, e, tgt, 5, 35), (o) => o.cost + rnd() * 8);
      if (c) goal = c.u;
      else {
        const near = argMin(sample(R.cells, 60), (u) => cheb(u % W, (u / W) | 0, tgt.x, tgt.y) * 1.5 + R.cost[u] * 0.3 + rnd() * 5);
        if (near !== null) goal = near;
      }
    } else if (role === "flanker") {
      // a firing position that is NOT right in front of the target's muzzle
      const pd = DIRS[tgt.dir];
      const cands = losAny(R, e, tgt, 6, 36).filter((o) => {
        const x = o.u % W, y = (o.u / W) | 0;
        return !((pd.dx && Math.sign(x - tgt.x) === pd.dx && Math.abs(y - tgt.y) <= 1) || (pd.dy && Math.sign(y - tgt.y) === pd.dy && Math.abs(x - tgt.x) <= 1));
      });
      cands.sort((p, q) => p.cost - q.cost);
      const c = cands.slice(0, 5)[ri(Math.min(5, cands.length) || 1)];
      if (c) goal = c.u;
      else {
        const c2 = argMin(sample(R.cells, 40), (u) => cheb(u % W, (u / W) | 0, tgt.x, tgt.y) + R.cost[u] * 0.2 + rnd() * 8);
        if (c2 !== null) goal = c2;
      }
    } else if (role === "sniper") {
      const c = argMin(losAny(R, e, tgt, 12, 48), (o) => o.cost * 0.5 - o.dd + rnd() * 6);
      if (c) goal = c.u;
      else {
        const c2 = argMin(sample(R.cells, 40), (u) => Math.abs(cheb(u % W, (u / W) | 0, tgt.x, tgt.y) - 16) + R.cost[u] * 0.2 + rnd() * 5);
        if (c2 !== null) goal = c2;
      }
    }
    if (goal >= 0) e.path = R.pathTo(goal);
    if (!e.path.length && role === "sniper") e.holdUntil = t + 10 + ri(20);
  }

  function enemyAct(e) {
    const EM = e.speed;
    if (t >= e.roleUntil) pickRole(e);
    // still finishing a turn
    if (!settled(e) && !e.engage) { turnStep(e); return; }

    // dodge incoming bullets (from any tank), same range as the MC
    {
      const dg = incoming(e, 32);
      if (dg && (e.dodgeUntil > t || rnd() < e.react) && dodge(e, dg, EM)) return;
    }

    // sees any tank in a straight line -> aim and shoot (same reaction time as the MC)
    const s = seesAny(e, 45);
    if (s) {
      if (!e.seen) { e.seen = true; e.reactAt = t + ri(5); }
      if (t >= e.reactAt && rnd() < e.eager) {
        if (!face(e, s.d)) return;
        if (fire(e, e.fireCd)) return;
        if (rnd() < 0.7) return;
      }
    } else {
      e.seen = false;
      // a tank hides behind a wall -> shoot the wall
      if (wallShot(e, () => true, e.fireCd)) return;
    }

    // warning shot down a corridor (variety, not only when a tank is in sight)
    if (t >= e.sprayAt) {
      e.sprayAt = t + 40 + ri(120);
      if (settled(e) && !e.bullets.length && e.cd <= 0 && rnd() < 0.6) { fire(e, e.fireCd); return; }
    }

    if (t < e.holdUntil) {
      // hold position, occasionally strafe
      if (rnd() < 0.04 && settled(e)) { const d = ((e.dir + (rnd() < 0.5 ? 1 : 3)) & 3); if (canMoveDir(e, d)) stepDir(e, d, EM); }
      return;
    }
    if (!e.path.length || t - e.planT >= 24 + (e.id % 3) * 6) enemyPlan(e);
    if (!follow(e, EM)) {
      // reached the goal: a sniper holds if its target is in sight, other roles pick a new goal
      if (e.role === "sniper" && e.target && e.target.alive && sees(e, e.target, 48)) e.holdUntil = t + 25 + ri(45);
      else if (rnd() < 0.5) e.planT = -99;
    }
  }

  function spawnEnemy(e) {
    const c = pickSpot(16) || pickSpot(8);
    if (!c) return false;
    e.x = c.x; e.y = c.y; e.dir = ri(4); e.ang = e.dir * 90; e.alive = true; e.invul = t + 8; e.respawnAt = -1; e.bullets = []; e.cd = 4; e.hp = e.hpMax; e.hurtUntil = 0;
    initEnemy(e);
    return true;
  }
  const aliveTarget = () => Math.min(cfg.ENEMY_SLOTS, cfg.ENEMY_ALIVE_MIN + Math.floor(((cfg.ENEMY_SLOTS - cfg.ENEMY_ALIVE_MIN + 1) * t) / ENDT));

  // --- init ---
  {
    let bestU = A.list[0], bd = 1e9;
    for (const u of A.list) { const d = Math.abs(u % W - 3) + Math.abs(((u / W) | 0) - (H >> 1)); if (d < bd) { bd = d; bestU = u; } }
    P.x = bestU % W; P.y = (bestU / W) | 0; P.alive = true; P.invul = cfg.INVUL_TICKS; P.mode = null;
  }
  spawnEnemy(boss);
  for (let i = 0; i < cfg.ENEMY_ALIVE_MIN; i++) spawnEnemy(regular[i]);
  for (const e of regular) if (!e.alive) e.respawnAt = 0;
  snapshot();

  while (t < MATCH) {
    t++;
    for (const k of tanks) { if (k.cd > 0) k.cd--; if (k.mcd > 0) k.mcd--; }
    if (!ended && t >= ENDT) { ended = true; if (!lost) endAt = t; }
    if (!ended) {
      // spawn musuh (jumlah hidup naik bertahap)
      if (!boss.alive && boss.respawnAt >= 0 && t >= boss.respawnAt) spawnEnemy(boss);
      let nAlive = regular.filter((e) => e.alive).length;
      for (const e of regular) {
        if (nAlive >= aliveTarget()) break;
        if (!e.alive && e.respawnAt >= 0 && t >= e.respawnAt && spawnEnemy(e)) nAlive++;
      }
      if (t % 30 === 0) for (let i = 0; i < heat.length; i++) heat[i] *= 0.92;
      playerAct();
      for (const e of enemies) if (e.alive) enemyAct(e);
    }
    stepBullets();
    snapshot();
  }

  return { won: !lost, kills, enemyKills, stats, deaths, livesLeft: lives, ticks: t, N: t + 1, W, H, tanks, walls: A.wallPx, pieces: A.pieces, explosions, wallLog };
}
