// Render ke SVG animasi (SMIL). Semua elemen = piksel bergaya snk (sel 16, dot 12, rx 2).
import { spriteAt } from "./simulate.js";
import { tankColors } from "./colors.js";

const S = 13, O = 0, D = 10;   // sama dengan calendar GitHub (kotak 10px + jarak 3px) dan gif.js

export const THEMES = {
  light: {
    empty: "#ebedf0", border: "rgba(27,31,35,.04)",
    wall: "#30a14e",                                  // satu warna tembok (opacity = kerusakan)
    mc: ["#8250df", "#a475f9", "#8250df", "#6f42c1", "#a475f9", "#6f42c1"], // MC: ungu tetap
    boss: "#d4a72c",                                  // Raja
    bossHurt: ["#d4a72c", "#8a6a0b", "#d4a72c", "#8a6a0b", "#d4a72c", "#8a6a0b"], // Raja setelah kena 1 peluru
    sat: 75, ramp: [80, 66, 52, 40],                  // musuh random: lightness per level kontribusi 1..4
    boom: ["#fb8500", "#f2cc60", "#f85149", "#bf8700"],
  },
  dark: {
    empty: "#161b22", border: "rgba(27,31,35,.04)",
    wall: "#2ea043",
    mc: ["#a371f7", "#d2a8ff", "#a371f7", "#8957e5", "#d2a8ff", "#8957e5"],
    boss: "#f2cc60",
    bossHurt: ["#f2cc60", "#9a6700", "#f2cc60", "#9a6700", "#f2cc60", "#9a6700"],
    sat: 75, ramp: [32, 44, 58, 72],
    boom: ["#ffa657", "#f2cc60", "#ff7b72", "#ffffff"],
  },
};

const f5 = (n) => +n.toFixed(5);

// animasi diskrit (loncat per tick, gaya LCD)
function disc(pts, N, dur, attr, type) {
  const out = [];
  for (const p of pts) if (!out.length || out[out.length - 1].v !== p.v) out.push(p);
  if (out.length < 2) return "";
  const head = type ? `<animateTransform attributeName="transform" type="${type}"` : `<animate attributeName="${attr}"`;
  return `${head} values="${out.map((p) => p.v).join(";")}" keyTimes="${out.map((p) => f5(p.i / (N - 1))).join(";")}" calcMode="discrete" dur="${dur}s" repeatCount="indefinite"/>`;
}

const px = (fill, extra = "", inner = "") =>
  `<rect class="c" x="${O}" y="${O}" width="${D}" height="${D}" rx="2" fill="${fill}"${extra}>${inner}</rect>`;

const BOOM_FRAMES = [
  [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]],
  [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]],
  [[2, -1], [2, 0], [2, 1], [-2, -1], [-2, 0], [-2, 1], [-1, 2], [0, 2], [1, 2], [-1, -2], [0, -2], [1, -2], [0, 0]],
  [[2, 2], [-2, 2], [2, -2], [-2, -2], [0, 1], [0, -1]],
];

export function render(sim, cfg, t) {
  const { N, W, H, tanks, walls, explosions } = sim;
  const dur = f5(((N - 1) * cfg.TICK_MS) / 1000);
  const w = W * S - 3, h = H * S - 3;

  // tembok: opacity berubah per tembakan (1.0 -> 0.8 -> ... -> 0.2 -> hancur)
  const wallSvg = walls.map((p) => {
    const m = new Map([[0, 0]]);
    for (const [i, o] of p.ch) m.set(i, o);
    const pts = [...m].sort((x, y) => x[0] - y[0]).map(([i, v]) => ({ i, v: String(+v.toFixed(2)) }));
    return `<g transform="translate(${p.x * S} ${p.y * S})" opacity="0">${disc(pts, N, dur, "opacity")}${px(t.wall)}</g>`;
  }).join("");

  // tank + peluru
  let tankSvg = "", bulSvg = "";
  for (const k of tanks) {
    const pal = tankColors(t, k);
    const s = k.series;
    const pos = s.map((p, i) => ({ i, v: `${(p.x - 1) * S} ${(p.y - 1) * S}` }));
    const vis = s.map((p, i) => ({ i, v: String(p.v) }));
    let g = `<g transform="translate(${pos[0].v})" opacity="${s[0].v}">${disc(pos, N, dur, null, "translate")}${disc(vis, N, dur, "opacity")}`;
    const palHurt = k.boss ? tankColors(t, k, true) : null;
    for (let n = 0; n < 6; n++) {
      const off = s.map((p, i) => ({ i, v: `${spriteAt(p.a)[n][0] * S} ${spriteAt(p.a)[n][1] * S}` }));
      // Raja: warna piksel berganti saat nyawa tinggal 1
      const fillAnim = k.boss ? disc(s.map((p, i) => ({ i, v: p.h < k.hpMax ? palHurt[n] : pal[n] })), N, dur, "fill") : "";
      g += `<g transform="translate(${off[0].v})">${disc(off, N, dur, null, "translate")}${px(pal[n], "", fillAnim)}</g>`;
    }
    tankSvg += g + "</g>";

    // tiap slot peluru = 1 elemen animasi (MC punya beberapa slot untuk peluru beruntun)
    for (const b of k.bseries) {
      if (!b.some((p) => p.al)) continue;
      const bp = b.map((p, i) => ({ i, v: `${p.x * S} ${p.y * S}` }));
      const bv = b.map((p, i) => ({ i, v: String(p.al) }));
      bulSvg += `<g transform="translate(${bp[0].v})" opacity="${b[0].al}">${disc(bp, N, dur, null, "translate")}${disc(bv, N, dur, "opacity")}${px(pal[2])}</g>`;
    }
  }

  // ledakan (4 frame piksel)
  let boomSvg = "";
  for (const e of explosions) {
    BOOM_FRAMES.forEach((fr, f) => {
      const a = e.t + f * cfg.BOOM_TICKS, z = Math.min(N - 1, a + cfg.BOOM_TICKS);
      if (a > N - 1) return;
      const kt = a === 0 ? "0;" + f5(z / (N - 1)) : `0;${f5(a / (N - 1))};${f5(z / (N - 1))}`;
      const vals = a === 0 ? "1;0" : "0;1;0";
      const cells = fr.map(([dx, dy], i) => {
        const x = e.x + dx, y = e.y + dy;
        if (x < 0 || y < 0 || x >= W || y >= H) return "";
        return `<g transform="translate(${x * S} ${y * S})">${px(t.boom[(x * 7 + y * 13 + i + f) % t.boom.length])}</g>`;
      }).join("");
      boomSvg += `<g opacity="0"><animate attributeName="opacity" values="${vals}" keyTimes="${kt}" calcMode="discrete" dur="${dur}s" repeatCount="indefinite"/>${cells}</g>`;
    });
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Pixel tank battle on GitHub contribution graph">
<style>.c{shape-rendering:geometricPrecision;stroke-width:1px;stroke:${t.border}}</style>
<defs><pattern id="e" width="${S}" height="${S}" patternUnits="userSpaceOnUse"><rect class="c" x="${O}" y="${O}" width="${D}" height="${D}" rx="2" fill="${t.empty}"/></pattern></defs>
<rect width="${w}" height="${h}" fill="url(#e)"/>
${wallSvg}${tankSvg}${bulSvg}${boomSvg}
</svg>`;
}
