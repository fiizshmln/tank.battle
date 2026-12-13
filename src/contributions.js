// Contribution graph -> grid[col][row] holding a level 0..4
//   col = week (left -> right), row = weekday (0 = Sunday ... 6 = Saturday)
//
// 100% free and token-less. Only public pages/endpoints are used:
//   1. https://github.com/users/<user>/contributions            (GitHub's own public graph fragment)
//   2. https://github-contributions-api.jogruber.de/v4/<user>    (free community mirror, used only if #1 fails)

const UA = "tank-battle-profile (+https://github.com)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getText(url, { tries = 3, headers = {}, fetchImpl = fetch } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetchImpl(url, { headers: { "User-Agent": UA, ...headers } });
      if (res.ok) return await res.text();
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (e) {
      lastErr = e;
    }
    if (i < tries - 1) await sleep(1500 * (i + 1));
  }
  throw lastErr;
}

export async function fetchContributions(user, { fetchImpl = fetch } = {}) {
  const errors = [];
  try {
    return await viaHtml(user, fetchImpl);
  } catch (e) {
    errors.push(`github.com: ${e.message}`);
    console.warn(`[contrib] github.com graph failed (${e.message}), trying the community mirror`);
  }
  try {
    return await viaMirror(user, fetchImpl);
  } catch (e) {
    errors.push(`mirror: ${e.message}`);
  }
  throw new Error(`Could not read the contribution graph of "${user}" (${errors.join(" | ")})`);
}

// ---- source 1: GitHub's public HTML fragment ----
export function parseContributionHtml(html) {
  const byDate = new Map();
  for (const m of html.matchAll(/<(?:td|rect)\b[^>]*\bdata-date="[^"]+"[^>]*>/g)) {
    const tag = m[0];
    const date = tag.match(/\bdata-date="([^"]+)"/)[1];
    const level = Number(tag.match(/\bdata-level="(\d)"/)?.[1] ?? 0);
    byDate.set(date, Math.max(0, Math.min(4, level)));
  }
  return [...byDate].map(([date, level]) => ({ date, level }));
}

async function viaHtml(user, fetchImpl) {
  const html = await getText(`https://github.com/users/${encodeURIComponent(user)}/contributions`, { fetchImpl });
  const cells = parseContributionHtml(html);
  if (!cells.length) throw new Error("no contribution cells found");
  return toGrid(cells);
}

// ---- source 2: community mirror (JSON) ----
export function parseMirrorJson(json) {
  const list = json?.contributions;
  if (!Array.isArray(list)) throw new Error("unexpected mirror response");
  return list
    .filter((d) => typeof d?.date === "string")
    .map((d) => ({ date: d.date, level: Math.max(0, Math.min(4, Number(d.level) || 0)) }));
}

async function viaMirror(user, fetchImpl) {
  const text = await getText(`https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(user)}?y=last`, { fetchImpl });
  const cells = parseMirrorJson(JSON.parse(text));
  if (!cells.length) throw new Error("no contribution cells found");
  return toGrid(cells);
}

export function toGrid(cells) {
  cells = [...cells].sort((a, b) => a.date.localeCompare(b.date));
  const firstDow = new Date(cells[0].date + "T00:00:00Z").getUTCDay();
  const cols = Math.ceil((cells.length + firstDow) / 7);
  const grid = Array.from({ length: cols }, () => Array(7).fill(0));
  cells.forEach((c, i) => {
    const pos = i + firstDow;
    grid[Math.floor(pos / 7)][pos % 7] = c.level;
  });
  return grid;
}

// Deterministic fake data for local tests (node src/index.js --mock)
export function mockGrid(cols = 53) {
  let s = 1337;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  return Array.from({ length: cols }, () =>
    Array.from({ length: 7 }, (_, r) => {
      if (r === 0 || r === 6) return rnd() < 0.18 ? 1 + Math.floor(rnd() * 2) : 0; // quiet weekends
      return rnd() < 0.55 ? 1 + Math.floor(rnd() * 4) : 0;
    })
  );
}
