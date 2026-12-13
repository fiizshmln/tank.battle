// Checks that the repo is laid out the way GitHub Actions needs it. Run: npm run doctor
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let bad = 0;
const check = (cond, ok, fix) => { console.log(`${cond ? "OK   " : "FAIL "} ${ok}${cond ? "" : `\n       -> ${fix}`}`); if (!cond) bad++; };

const major = Number(process.versions.node.split(".")[0]);
check(major >= 20, `Node.js ${process.versions.node}`, "Install Node.js 20 or newer from https://nodejs.org");
for (const f of ["package.json", "package-lock.json", "src/index.js", "src/simulate.js", ".github/workflows/tank.yml"])
  check(existsSync(join(root, f)), `${f} exists`, `${f} is missing. For the workflow: it must be at .github/workflows/tank.yml in the REPO ROOT (hidden folder!).`);
const wf = existsSync(join(root, ".github/workflows/tank.yml")) ? readFileSync(join(root, ".github/workflows/tank.yml"), "utf8") : "";
check(/contents:\s*write/.test(wf), "workflow has `permissions: contents: write`", "Add `permissions: contents: write` to the workflow");
check(!/secrets\./.test(wf), "workflow uses no secrets", "Remove every `secrets.` reference; none are needed");
console.log(bad ? `\n${bad} problem(s) found.` : "\nEverything looks good. Commit and push the repo ROOT (the folder that contains package.json and .github).");
process.exit(bad ? 1 : 0);
