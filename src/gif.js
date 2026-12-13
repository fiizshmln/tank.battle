// Render ke GIF animasi. Ukuran piksel = persis sel contribution graph GitHub (kotak 10px, jarak 3px).
// Jarak antar piksel transparan, jadi GIF yang sama tampil bagus di mode terang maupun gelap.
// Frame disimpan sebagai delta (piksel yang tidak berubah = transparan) supaya file kecil.
import gifenc from "gifenc";
const { GIFEncoder } = gifenc;
import { spriteAt } from "./simulate.js";
import { tankColors, mix } from "./colors.js";

export const PITCH = 13;  // sama dengan calendar GitHub: kotak 10px + jarak 3px
export const BOX = 10;

const BOOM_FRAMES = [
  [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]],
  [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]],
  [[2, -1], [2, 0], [2, 1], [-2, -1], [-2, 0], [-2, 1], [-1, 2], [0, 2], [1, 2], [-1, -2], [0, -2], [1, -2], [0, 0]],
  [[2, 2], [-2, 2], [2, -2], [-2, -2], [0, 1], [0, -1]],
];

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

export function renderGif(sim, cfg, t) {
  const { N, W, H, tanks, walls, explosions } = sim;
  const GAP = PITCH - BOX;
  const w = W * PITCH - GAP, h = H * PITCH - GAP;

  // palet: 0 = transparan, lalu semua warna tema
  const palette = [[0, 0, 0]];
  const idx = new Map();
  const col = (hex) => {
    if (!idx.has(hex)) { idx.set(hex, palette.length); palette.push(rgb(hex)); }
    return idx.get(hex);
  };
  col(t.empty);
  t.boom.forEach(col);
  for (const k of tanks) { tankColors(t, k).forEach(col); if (k.boss) tankColors(t, k, true).forEach(col); }
  // opacity tembok -> campuran warna tembok + sel kosong (GIF tidak punya alpha parsial)
  const wallCol = (o) => col(mix(t.wall, t.empty, o));
  [1, 0.8, 0.6, 0.4, 0.2].forEach(wallCol);

  const box = (buf, gx, gy, c) => {
    const x0 = gx * PITCH, y0 = gy * PITCH;
    for (let y = 0; y < BOX; y++) {
      const edgeY = y === 0 || y === BOX - 1;
      for (let x = 0; x < BOX; x++) {
        if (edgeY && (x === 0 || x === BOX - 1)) continue; // sudut membulat (rx ~2 seperti calendar)
        buf[(y0 + y) * w + x0 + x] = c;
      }
    }
  };

  // dasar: grid kosong + tembok (statis)
  const base = new Uint8Array(w * h); // 0 = transparan
  const emptyC = col(t.empty);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) box(base, x, y, emptyC);

  // indeks ledakan per tick
  const boomAt = Array.from({ length: N }, () => []);
  for (const e of explosions)
    BOOM_FRAMES.forEach((fr, f) => {
      const a = e.t + f * cfg.BOOM_TICKS;
      for (let i = a; i < Math.min(N, a + cfg.BOOM_TICKS); i++) boomAt[i].push({ e, fr, f });
    });

  const wptr = walls.map(() => 0), wop = walls.map(() => 0);
  const gif = GIFEncoder();
  let prev = null;
  for (let i = 0; i < N; i++) {
    const cur = base.slice();
    walls.forEach((p, wi) => {
      while (wptr[wi] < p.ch.length && p.ch[wptr[wi]][0] <= i) wop[wi] = p.ch[wptr[wi]++][1];
      if (wop[wi] > 0) box(cur, p.x, p.y, wallCol(+wop[wi].toFixed(2)));
    });
    for (const k of tanks) {
      const s = k.series[i];
      const pal = tankColors(t, k, k.boss && s.h < k.hpMax);   // Raja terluka (nyawa 1) = warna lain
      if (s.v) {
        const sp = spriteAt(s.a);
        for (let n = 0; n < 6; n++) {
          const gx = s.x - 1 + sp[n][0], gy = s.y - 1 + sp[n][1];
          if (gx >= 0 && gy >= 0 && gx < W && gy < H) box(cur, gx, gy, col(pal[n]));
        }
      }
      for (const bs of k.bseries) {   // semua slot peluru (MC bisa beruntun)
        const b = bs[i];
        if (b.al && b.x >= 0 && b.y >= 0 && b.x < W && b.y < H) box(cur, b.x, b.y, col(pal[2]));
      }
    }
    for (const { e, fr, f } of boomAt[i])
      fr.forEach(([dx, dy], j) => {
        const x = e.x + dx, y = e.y + dy;
        if (x >= 0 && y >= 0 && x < W && y < H) box(cur, x, y, col(t.boom[(x * 7 + y * 13 + j + f) % t.boom.length]));
      });

    if (!prev) {
      gif.writeFrame(cur, w, h, { palette, transparent: true, transparentIndex: 0, delay: cfg.TICK_MS, repeat: 0, dispose: 1 });
    } else {
      const d = new Uint8Array(w * h);
      for (let p = 0; p < d.length; p++) d[p] = cur[p] === prev[p] ? 0 : cur[p];
      gif.writeFrame(d, w, h, { transparent: true, transparentIndex: 0, delay: cfg.TICK_MS, dispose: 1 });
    }
    prev = cur;
  }
  gif.finish();
  return { data: gif.bytes(), w, h };
}
