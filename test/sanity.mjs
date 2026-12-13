// Fast tests (~10 s). Run: npm test
import { readFileSync } from "node:fs";
import { simulate, CFG, hashGrid } from "../src/simulate.js";
import { mockGrid, parseContributionHtml, parseMirrorJson, toGrid, fetchContributions } from "../src/contributions.js";
import { enemySlotsFor, parseFollowersHtml, parseCount, fetchPopularity } from "../src/popularity.js";
import { render, THEMES } from "../src/render.js";
import { renderGif } from "../src/gif.js";

let fails = 0;
const ok = (cond, msg) => { console.log(`${cond ? "PASS" : "FAIL"}  ${msg}`); if (!cond) fails++; };

// ---------- game rules ----------
const cfg = { ...CFG, ROUNDS: 1, ATTEMPTS: 6, ENEMY_SLOTS: 5 };
const grid = mockGrid();
const sim = simulate(grid, cfg, hashGrid(grid, "test"));
const P = sim.tanks.find((k) => k.kind === "P");
const boss = sim.tanks.find((k) => k.boss);

ok(boss.hpMax === 2 && CFG.BOSS_HP === 2, "the boss has 2 lives");
let skip = 0, died = 0;
for (let i = 1; i < boss.series.length; i++) {
  const a = boss.series[i - 1], b = boss.series[i];
  if (b.h === 0 && a.h === 2) skip++;
  if (b.h === 0 && a.h === 1) died++;
}
ok(skip === 0, "the boss never dies from a single bullet");
ok(died > 0, `the boss died after 2 hits (${died}x)`);

let conc = 0;
for (let i = 0; i < sim.N; i++) conc = Math.max(conc, P.bseries.filter((bs) => bs[i].al).length);
ok(CFG.BURST_SHOTS === 2, "a burst is exactly 2 bullets");
ok(conc <= 2, `the MC never has more than 2 bullets in the air (max ${conc})`);
ok(sim.shots > 10, `the MC shoots (${sim.shots} shots)`);
ok(sim.bursts / sim.shots <= 0.35, `bursts are rare (${sim.bursts} of ${sim.shots} shots = ${((100 * sim.bursts) / sim.shots).toFixed(0)}%)`);
ok(sim.tanks.filter((k) => k.kind === "E").every((k) => k.bseries.length === 1), "enemies have at most 1 bullet in the air");
ok(sim.enemyKills > 0, `free-for-all: enemies also destroy each other (${sim.enemyKills} kills)`);
ok(sim.kills > 0, `the MC destroys enemies (${sim.kills} kills)`);
const regular = sim.tanks.filter((k) => k.kind === "E" && !k.boss);
ok(regular.length === 5, "ENEMY_SLOTS controls the number of regular enemy tanks");

let oob = 0;
for (const k of sim.tanks) for (const bs of k.bseries) for (const b of bs) if (b.al && (b.x < 0 || b.y < 0 || b.x >= sim.W || b.y >= sim.H)) oob++;
ok(oob === 0, "no bullet leaves the arena");

// ---------- rendering ----------
const svg = render(sim, cfg, THEMES.dark);
ok(svg.startsWith("<svg") && svg.trimEnd().endsWith("</svg>"), "SVG renders");
const gif = renderGif(sim, cfg, THEMES.light);
ok(Buffer.from(gif.data.slice(0, 6)).toString() === "GIF89a", "GIF renders");
ok(gif.data.length < 10 * 1024 * 1024, `GIF is under 10 MB (${(gif.data.length / 1048576).toFixed(2)} MB)`);

// ---------- contribution graph parsing (no network) ----------
const html = `<table><tr>
<td tabindex="-1" data-ix="0" style="width: 10px" data-date="2026-12-06" id="c0" data-level="0" role="gridcell" class="ContributionCalendar-day"></td>
<td data-level="3" data-date="2026-12-07" class="ContributionCalendar-day"></td>
<td data-date="2026-12-08" data-level="4"></td></tr></table>`;
const cells = parseContributionHtml(html);
ok(cells.length === 3 && cells[1].level === 3 && cells[2].level === 4, "HTML parser reads data-date / data-level in any attribute order");
const g2 = toGrid(cells);
ok(g2.length === 1 && g2[0][0] === 0 && g2[0][1] === 3 && g2[0][2] === 4, "toGrid places days on the right weekday rows");
ok(parseMirrorJson({ contributions: [{ date: "2026-12-07", count: 5, level: 2 }] })[0].level === 2, "mirror JSON parser works");
const fake = (map) => async (url) => {
  for (const [k, v] of Object.entries(map)) if (url.includes(k)) return v;
  return { ok: false, status: 404, text: async () => "", json: async () => ({}) };
};
const res = (body, status = 200) => ({ ok: status < 400, status, text: async () => (typeof body === "string" ? body : JSON.stringify(body)), json: async () => body });
const viaFake = await fetchContributions("someone", { fetchImpl: fake({ "github.com/users/someone/contributions": res(html) }) });
ok(viaFake.length === 1, "fetchContributions reads the GitHub graph without any token");

// ---------- popularity -> enemy count ----------
ok(enemySlotsFor(0) === 3 && enemySlotsFor(7) === 5 && enemySlotsFor(31) === 7 && enemySlotsFor(100000) === 7, "enemy count: 3 (new account) ... 7 (popular), capped");
ok(parseCount("1.2k") === 1200 && parseCount("3,450") === 3450 && parseCount("12") === 12, "count parser handles 1.2k and 3,450");
ok(parseFollowersHtml('<span class="text-bold color-fg-default">1.2k</span>\n followers') === 1200, "profile-page followers parser works");
const pop = await fetchPopularity("someone", {
  fetchImpl: fake({
    "/repos": res([{ stargazers_count: 10, fork: false }, { stargazers_count: 99, fork: true }]),
    "api.github.com/users/someone": res({ followers: 4 }),
  }),
});
ok(pop && pop.followers === 4 && pop.stars === 10, "followers + stars read from the public API (forks ignored)");
ok((await fetchPopularity("someone", { fetchImpl: fake({}) })) === null, "popularity failure is non-fatal (returns null -> defaults)");

// ---------- workflow guard ----------
const wf = readFileSync(new URL("../.github/workflows/tank.yml", import.meta.url), "utf8");
ok(!/secrets\./.test(wf), "workflow uses no secrets / tokens");
ok(/contents:\s*write/.test(wf), "workflow can push the output branch");

console.log(fails ? `\n${fails} test(s) FAILED` : "\nAll tests passed");
process.exit(fails ? 1 : 0);
