// Warna tank.
//  - MC (player)  : ungu TETAP, tidak ikut random.
//  - Musuh random : tiap slot punya hue berbeda (tanpa ungu & tanpa hijau/emas); kepekatannya mengikuti
//                   tingkat kontribusi (level 1..4) dari contribution graph. Berlaku di TANK, bukan tembok.
//  - Boss (Raja)  : emas, 1 entitas permanen, 2 nyawa; setelah kena 1 peluru warnanya jadi 'terluka' (selang-seling emas/gelap).
export const HUES = [0, 28, 185, 335, 215, 305, 165, 10]; // merah, oranye, cyan, pink, biru, magenta, teal, coral

function hsl(h, s, l) {
  s /= 100; l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * c).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

export function rampColor(theme, hue, level) {
  const i = Math.max(1, Math.min(4, level)) - 1;
  return hsl(hue, theme.sat, theme.ramp[i]);
}

// 6 warna piksel tank (index 2 = piksel tengah, dipakai juga untuk peluru)
export function tankColors(theme, k, hurt = false) {
  if (k.kind === "P") return theme.mc;
  if (k.boss) return hurt ? theme.bossHurt : Array(6).fill(theme.boss);
  return Array(6).fill(rampColor(theme, HUES[k.slot % HUES.length], k.level));
}

// campur warna tembok dengan sel kosong -> efek opacity untuk GIF (yang tidak punya alpha parsial)
export function mix(hexA, hexB, a) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [A, B] = [p(hexA), p(hexB)];
  return "#" + A.map((v, i) => Math.round(v * a + B[i] * (1 - a)).toString(16).padStart(2, "0")).join("");
}
