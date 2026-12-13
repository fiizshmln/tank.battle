// How crowded the arena is: more followers + stars -> more regular enemy tanks alive at once.
//
// GitHub has no free, token-less API for profile *visitors* (traffic data needs an admin token), so followers + stars
// is the closest real public signal. Everything here uses public, unauthenticated endpoints and can never fail the build:
// if nothing can be read, the defaults from CFG are used.

const UA = "tank-battle-profile (+https://github.com)";
const H = { "User-Agent": UA, Accept: "application/vnd.github+json" };

export const ENEMY_MIN = 3;
export const ENEMY_MAX = 7;

// score 0 -> 3 enemies, 1 -> 3, 3 -> 4, 7 -> 5, 15 -> 6, 31+ -> 7 (capped so the 54x21 arena stays readable)
export function enemySlotsFor(score) {
  const s = Math.max(0, Number(score) || 0);
  return Math.max(ENEMY_MIN, Math.min(ENEMY_MAX, Math.round(2 + Math.log2(1 + s))));
}

async function json(url, fetchImpl) {
  const res = await fetchImpl(url, { headers: H });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// "1.2k" / "3,450" -> number
export function parseCount(txt) {
  const t = String(txt).trim().toLowerCase().replace(/,/g, "");
  const n = parseFloat(t);
  if (Number.isNaN(n)) return 0;
  return Math.round(t.endsWith("k") ? n * 1000 : t.endsWith("m") ? n * 1e6 : n);
}

export function parseFollowersHtml(html) {
  const m = html.match(/<span[^>]*>\s*([\d.,]+\s*[kKmM]?)\s*<\/span>\s*(?:<!--.*?-->\s*)?followers/s);
  return m ? parseCount(m[1]) : null;
}

// -> { followers, stars, source } or null when nothing could be read
export async function fetchPopularity(user, { fetchImpl = fetch } = {}) {
  const u = encodeURIComponent(user);
  let followers = null, stars = 0, source = "";
  try {
    followers = (await json(`https://api.github.com/users/${u}`, fetchImpl)).followers ?? 0;
    source = "api";
    try {
      for (let page = 1; page <= 5; page++) {
        const repos = await json(`https://api.github.com/users/${u}/repos?per_page=100&type=owner&page=${page}`, fetchImpl);
        for (const r of repos) if (!r.fork) stars += r.stargazers_count || 0;
        if (repos.length < 100) break;
      }
    } catch (e) {
      console.warn(`[popularity] stars unavailable (${e.message}), counting followers only`);
    }
  } catch (e) {
    console.warn(`[popularity] REST API unavailable (${e.message}), trying the profile page`);
    try {
      const res = await fetchImpl(`https://github.com/${u}`, { headers: { "User-Agent": UA } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      followers = parseFollowersHtml(await res.text());
      source = "profile page";
    } catch (e2) {
      console.warn(`[popularity] profile page unavailable (${e2.message})`);
    }
  }
  if (followers === null) return null;
  return { followers, stars, source };
}
