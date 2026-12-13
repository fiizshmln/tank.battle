import { mkdir, writeFile } from "node:fs/promises";
import { fetchContributions, mockGrid } from "./contributions.js";
import { fetchPopularity, enemySlotsFor } from "./popularity.js";
import { simulate, hashGrid, CFG } from "./simulate.js";
import { render, THEMES } from "./render.js";
import { renderGif } from "./gif.js";

const user = process.env.GITHUB_USER;
const out = process.env.OUT_DIR || "dist";
const mock = process.argv.includes("--mock");

if (!mock && !user) {
  console.error("Set GITHUB_USER (your GitHub username) or run with --mock");
  process.exit(1);
}

const grid = mock ? mockGrid() : await fetchContributions(user);

// Enemy count: ENEMY_SLOTS env override > followers + stars > CFG defaults. Never fatal.
const cfg = { ...CFG };
const forced = Number(process.env.ENEMY_SLOTS);
if (Number.isInteger(forced) && forced >= 1) {
  cfg.ENEMY_SLOTS = forced;
  console.log(`enemies: ${forced} (forced by ENEMY_SLOTS)`);
} else if (!mock) {
  const pop = await fetchPopularity(user);
  if (pop) {
    cfg.ENEMY_SLOTS = enemySlotsFor(pop.followers + pop.stars);
    console.log(`enemies: ${cfg.ENEMY_SLOTS} (followers ${pop.followers} + stars ${pop.stars}, via ${pop.source})`);
  } else {
    console.warn(`enemies: ${cfg.ENEMY_SLOTS} (default, popularity could not be read)`);
  }
}
cfg.ENEMY_ALIVE_MIN = Math.min(cfg.ENEMY_SLOTS, Math.max(2, cfg.ENEMY_SLOTS - 2));

// Every run is a new game on a new random map. Set MAP_SEED to get the exact same result again.
const salt = process.env.MAP_SEED ?? Date.now();
const sim = simulate(grid, cfg, hashGrid(grid, `${user || "mock"}|${salt}`));
console.log(
  `arena ${sim.W}x${sim.H}px | ${sim.pieces} walls | ${sim.rounds} rounds | won=${sim.won} (seed #${sim.attempt}) | ` +
  `MC kills ${sim.kills} | enemy-vs-enemy kills ${sim.enemyKills} | MC shots ${sim.shots} (${sim.bursts} bursts) | ` +
  `lives left ${sim.livesLeft} | ${sim.N} ticks = ${(((sim.N - 1) * cfg.TICK_MS) / 1000).toFixed(1)}s`
);

await mkdir(out, { recursive: true });
const svgs = { light: "tank-battle.svg", dark: "tank-battle-dark.svg" };
const gifs = { light: "tank-battle.gif", dark: "tank-battle-dark.gif" };
for (const [name, file] of Object.entries(svgs)) {
  const svg = render(sim, cfg, THEMES[name]);
  await writeFile(`${out}/${file}`, svg);
  console.log(`${file}  ${(svg.length / 1024).toFixed(0)} KB`);
}
for (const [name, file] of Object.entries(gifs)) {
  const g = renderGif(sim, cfg, THEMES[name]);
  await writeFile(`${out}/${file}`, g.data);
  console.log(`${file}  ${g.w}x${g.h}px  ${(g.data.length / 1024).toFixed(0)} KB`);
  // GitHub refuses to display README images above roughly 10 MB
  if (g.data.length > 8 * 1024 * 1024) console.warn(`WARNING: ${file} is ${(g.data.length / 1048576).toFixed(1)} MB, close to GitHub's 10 MB limit. Lower MATCH_SECONDS or ROUNDS in CFG.`);
}
