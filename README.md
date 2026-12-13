# Pixel Tank Battle for your GitHub Profile

An animated, LCD "Brick Game" style **tank battle** generated from your own GitHub contribution graph.
Your purple tank fights colorful enemy tanks and a golden boss inside an arena built from your contribution data.

![Preview of the generated tank battle](docs/preview.gif)

**100% free. No token, no secrets, no paid API, no third-party account.**
It runs on GitHub Actions (free for public repositories) and only reads public GitHub pages.

---

## Table of contents

1. [Features](#1-features)
2. [How it works](#2-how-it-works)
3. [Quick start (use it on your own profile)](#3-quick-start-use-it-on-your-own-profile)
4. [Upload to GitHub (manual route)](#4-upload-to-github-manual-route)
5. [Show it on your profile](#5-show-it-on-your-profile)
6. [Run it locally](#6-run-it-locally)
7. [Configuration](#7-configuration)
8. [Project structure](#8-project-structure)
9. [Troubleshooting](#9-troubleshooting)
10. [FAQ and limitations](#10-faq-and-limitations)
11. [License and credits](#11-license-and-credits)

---

## 1. Features

| Feature | Details |
|---|---|
| Arena from your data | 54 x 21 pixel arena. Busier contribution weeks become more walls. Quiet graphs get filler walls so the arena is never empty. |
| Free-for-all battle | The MC (purple), the regular enemies and the boss are **all enemies of each other**. Nothing is personal: enemies pick their own targets, shoot whatever is in their line of fire and also destroy each other. |
| Crowd size = your popularity | The number of regular enemy tanks alive at once grows with your **followers + stars** (3 for a new account up to 7). |
| Rare 2-bullet burst | The MC normally fires single shots. Only occasionally (roughly 1 shot in 10, and never more often than every 3.6 s) it fires a **burst of exactly 2 bullets**. It never has more than 2 bullets in the air. |
| Boss with 2 lives | The golden boss needs **2 hits**. After the first hit it blinks and changes color. It respawns with full health. |
| Destructible walls | A hit damages the whole wall shape (opacity 100 -> 80 -> 60 -> 40 -> 20 %). The 5th hit destroys it. |
| Smart enemies | Enemy intelligence = MC x 0.98: same reaction, aim, speed and path planning minus 2 %. Roles: hunter, flanker, roamer, sniper. |
| Light and dark | Two GIFs and two SVGs. The GIFs have transparent gaps, so they look right in both themes. |
| New game every run | Each run creates a new random map and a new recording (best of 40 simulated seeds per round, 2 rounds of 60 s). |

Tank colors: MC is always purple. Each regular enemy has its own hue (intensity follows a contribution level). The boss is gold.

---

## 2. How it works

1. **Read your contribution graph** from the public page `github.com/users/<you>/contributions` (no login, no token).
   If that page is unreachable it falls back to a free community mirror. Contributions shown publicly on your profile are used.
2. **Read your followers and stars** from the public GitHub API (or the public profile page as a fallback).
   If this fails for any reason the default enemy count is used. It can never break the build.
3. **Simulate** the match tick by tick (40 ms per tick) with a seeded random generator.
4. **Render** GIF and SVG for light and dark mode.
5. **Publish** the four files to a branch called `output`, which your profile README links to.

The workflow runs every 12 hours, on every push to `main`, and on demand.

---

## 3. Quick start (use it on your own profile)

This takes about 5 minutes and needs **no installation, no token and no secret**. You only need a GitHub account.

1. **Copy the project to your account.** On this repository's page click the green **Use this template** button
   and choose **Create a new repository** (or click **Fork**). Name the new repository whatever you like
   (for example `tank-battle`), set it to **Public**, and create it.
   Do not name it exactly like your username (see the note in [section 5](#5-show-it-on-your-profile)).
   No template button? Use the manual route in [section 4](#4-upload-to-github-manual-route).
2. **Enable and run the workflow.** Open the **Actions** tab of your new repository. If GitHub shows
   *"I understand my workflows, go ahead and enable them"*, click it. Select **Generate Tank Battle**, click
   **Run workflow**, and wait about 1 to 2 minutes for the green check mark.
3. **Check the result.** A branch called `output` now exists. This address must show the animation
   (replace `YOURNAME` and `YOURREPO` with your username and the exact repository name):
   `https://raw.githubusercontent.com/YOURNAME/YOURREPO/output/tank-battle.gif`
4. **Show it on your profile.** Paste the snippet from [section 5](#5-show-it-on-your-profile) into the `README.md`
   of your special profile repository (`YOURNAME/YOURNAME`).

From now on it updates itself every 12 hours. A run takes roughly a minute of free GitHub Actions time.

> **Maintainer note:** to show the **Use this template** button on your own copy of this project, enable
> **Settings -> General -> Template repository**.

---

## 4. Upload to GitHub (manual route)

Use this if you downloaded the project as a zip instead of using the template button.

> **The most common mistake:** `package.json`, `src/` and the hidden folder `.github/` must be directly in the
> **root** of the repository. If they end up inside an extra folder (for example `tank-profile/.github/...`),
> GitHub ignores the workflow and the Action never runs.

Unzip the project first (on Windows: right-click the zip, **Extract All**). Open the extracted folder. You should see
`package.json`, `src`, `test`, `docs` and `.github` right there. If hidden folders are not visible, enable
**View -> Show -> Hidden items** in Windows Explorer.

### 4.0 Create an empty repository

1. Go to <https://github.com/new>.
2. Repository name: for example `tank-battle`. Choose **Public**.
3. Do **not** add a README, `.gitignore` or license.
4. Click **Create repository**.

> Do **not** name this repository exactly like your username. A repository called `USERNAME/USERNAME` is your profile
> repository and its README is shown on your profile page. Keep the generator in a separate repository.

### 4.1 Option A: Git from CMD or a terminal (recommended)

```bat
cd C:\path\to\the\extracted\folder

npm install
npm run doctor

git config --global user.name  "Your Name"
git config --global user.email "your-github-email@example.com"

git init -b main
git add .
git commit -m "feat: pixel tank battle"
git remote add origin https://github.com/USERNAME/tank-battle.git
git push -u origin main
```

* `npm install` and `npm run doctor` are optional. They only check that the folder layout is correct.
  (Install [Node.js 20+](https://nodejs.org) and [Git](https://git-scm.com/downloads) first.)
* The first `git push` opens a browser window to sign in (Git Credential Manager). Use that.
* If the terminal asks for a password, your account password does not work there. Use the browser sign-in,
  [GitHub Desktop](https://desktop.github.com/), or the website upload in option C. (If you push with a classic
  Personal Access Token anyway, it needs the **`workflow`** scope, otherwise GitHub rejects
  `.github/workflows/tank.yml` and the Action will never exist. The generator itself never needs a token.)
* If `git init -b main` fails (old Git): run `git init`, then `git branch -M main`.
* Later updates: `git add .`, `git commit -m "message"`, `git push`.

### 4.2 Option B: VS Code

1. **File -> Open Folder...** and select the extracted folder (the one that contains `package.json`).
2. Open **Source Control** (`Ctrl+Shift+G`) and click **Initialize Repository**.
3. Open the terminal (``Ctrl+` ``) and run `git branch -M main`.
4. In Source Control click **+** next to **Changes** (stage all), type a message, click **Commit**.
5. Click **Publish Branch**, sign in with GitHub when asked, choose the existing repository or create a **public** one.
6. Later updates: stage, **Commit**, **Sync Changes**.

### 4.3 Option C: GitHub website (no Git needed)

1. Open your new empty repository and click **uploading an existing file**.
2. Drag the **contents** of the extracted folder into the page (select everything inside the folder, not the folder itself).
3. Make sure `.github` was included. Hidden folders are sometimes skipped by the browser upload.
   Check by opening the repository: you must see a `.github` folder.
4. If `.github` is missing, click **Add file -> Create new file**, type `.github/workflows/tank.yml` as the name
   (typing the slashes creates the folders), paste the content of this project's `.github/workflows/tank.yml`, and commit.
5. Commit the upload to `main`.

### 4.4 Run the workflow for the first time

1. Open the repository's **Actions** tab. If GitHub shows *"I understand my workflows, go ahead and enable them"*, click it.
2. Select **Generate Tank Battle** in the left list and click **Run workflow**.
3. Wait about 1 to 2 minutes for the green check mark.
4. A new branch called **`output`** now exists and contains `tank-battle.gif`, `tank-battle-dark.gif`,
   `tank-battle.svg` and `tank-battle-dark.svg`.

You do not need to change any setting. The workflow asks for its own write permission
(`permissions: contents: write`), which GitHub grants automatically. If your account or organization forces read-only
workflows, see [Troubleshooting](#9-troubleshooting).

---

## 5. Show it on your profile

Your profile README is the `README.md` of the special repository **`USERNAME/USERNAME`** (same name as your username).
Create it if it does not exist, then paste this. Replace `USERNAME` with your username and `tank-battle` with the
**exact** name of your generator repository (names with dots or dashes must match character for character):

```md
<picture>
  <source media="(prefers-color-scheme: dark)"  srcset="https://raw.githubusercontent.com/USERNAME/tank-battle/output/tank-battle-dark.gif">
  <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/USERNAME/tank-battle/output/tank-battle.gif">
  <img alt="Pixel tank battle" src="https://raw.githubusercontent.com/USERNAME/tank-battle/output/tank-battle.gif" width="100%">
</picture>
```

`width="100%"` stretches the animation to the full width of your profile column (the GIF itself is 699 px wide).
Use `width="80%"` or a fixed number such as `width="700"` for a smaller picture.
The picture refreshes every time the workflow runs. GitHub's image cache can delay a change by a few minutes.
The generator repository must be **public**, otherwise the images cannot be shown on your profile.

---

## 6. Run it locally

Requires [Node.js 20+](https://nodejs.org). Optional, the workflow does not need it.

```bash
npm install          # once
npm test             # about 5 seconds
npm run doctor       # checks the repository layout
npm run mock         # generates from fake data, works offline -> dist/
```

With your real data:

```bash
# macOS / Linux
GITHUB_USER=yourname node src/index.js
```
```bat
:: Windows CMD
set GITHUB_USER=yourname
node src/index.js
```
```powershell
# Windows PowerShell
$env:GITHUB_USER="yourname"; node src/index.js
```

Environment variables (all optional except `GITHUB_USER`):

| Variable | Purpose |
|---|---|
| `GITHUB_USER` | GitHub username to read (required unless you pass `--mock`) |
| `ENEMY_SLOTS` | Force the number of regular enemies (for example `6`) instead of deriving it from followers + stars |
| `MAP_SEED` | Any number. Gives the same map and recording every time (default: random every run) |
| `OUT_DIR` | Output folder (default `dist`) |

Output files: `dist/tank-battle.gif`, `dist/tank-battle-dark.gif`, `dist/tank-battle.svg`, `dist/tank-battle-dark.svg`.
A generation takes roughly 15 to 30 seconds.

---

## 7. Configuration

All gameplay settings live in the `CFG` object at the top of `src/simulate.js`.

| Parameter | Default | Meaning |
|---|---|---|
| `MATCH_SECONDS` | 60 | Length of one round |
| `ROUNDS` | 2 | Rounds per recording (new map each) |
| `LIVES` | 15 | MC lives per round |
| `BURST_SHOTS` | 2 | Bullets in one MC burst (maximum 2, `1` disables bursts) |
| `BURST_CHANCE` | 0.2 | Chance that a given MC shot becomes a burst |
| `BURST_REST` | 90 | Minimum ticks between two bursts (90 ticks = 3.6 s) |
| `BURST_GAP` | 2 | Ticks between the two bullets of a burst |
| `PLAYER_MAX_BULLETS` | 1 | MC bullets in the air for a normal shot |
| `FIRE_CD` | 5 | Reload time between shots (ticks) |
| `BOSS_HP` | 2 | Hits needed to destroy the boss |
| `BOSS_RESPAWN` | 30 | Ticks before the boss returns |
| `ENEMY_SKILL` | 0.98 | Enemy intelligence relative to the MC |
| `ENEMY_SLOTS` / `ENEMY_ALIVE_MIN` | 5 / 3 | Defaults for the enemy count. Normally overridden from followers + stars |
| `WALL_MAX_HITS` | 5 | Hits to destroy a wall shape |
| `WALL_P` / `MIN_WALLS` | 0.7 / 36 | Wall density / minimum number of wall shapes |
| `ATTEMPTS` | 40 | Seeds simulated per round to keep the best recording |

Followers + stars to enemy count: `0 -> 3`, `3 -> 4`, `7 -> 5`, `15 -> 6`, `31 or more -> 7` (see `enemySlotsFor` in
`src/popularity.js`). Colors live in `THEMES` (`src/render.js`) and `HUES` (`src/colors.js`).

GIFs are about 4 MB each. GitHub does not display README images above roughly 10 MB, and the generator prints a warning
above 8 MB. Lower `MATCH_SECONDS` or `ROUNDS` if you make rounds longer.

---

## 8. Project structure

```text
.
├── .github/
│   └── workflows/
│       └── tank.yml          # test -> generate -> publish to the "output" branch (every 12 h / manual / push)
├── docs/
│   └── preview.gif           # sample used by this README
├── scripts/
│   └── doctor.mjs            # npm run doctor: checks the repository layout
├── src/
│   ├── index.js              # entry point: read data -> simulate -> write GIF/SVG
│   ├── contributions.js      # contribution graph (public page + community mirror) and mock data
│   ├── popularity.js         # followers + stars -> number of enemies (never fatal)
│   ├── simulate.js           # game core: arena, tanks, AI, bullets, boss, burst, CFG
│   ├── render.js             # animated SVG output and color themes
│   ├── gif.js                # animated GIF output (delta frames, transparent gaps)
│   └── colors.js             # tank colors
├── test/
│   └── sanity.mjs            # automated tests (npm test)
├── .gitignore
├── package.json
├── package-lock.json
└── README.md
```

---

## 9. Troubleshooting

### The Action does not run or does not appear

| Check | Fix |
|---|---|
| Is `.github/workflows/tank.yml` in the **root** of the repo? | Open the repo on GitHub. If you only see a single folder such as `tank-profile/`, you uploaded a parent folder. Re-upload the **contents** so that `.github` sits at the root. |
| Is the `.github` folder there at all? | Browser upload can skip hidden folders. Create the file by hand: **Add file -> Create new file** -> `.github/workflows/tank.yml`. |
| Did `git push` complain about the `workflow` scope? | A Personal Access Token without the `workflow` scope cannot push workflow files. Use the browser sign-in / GitHub Desktop, or the website upload. |
| Actions tab says workflows are disabled | Click **I understand my workflows, go ahead and enable them**. In *Settings -> Actions -> General* choose **Allow all actions and reusable workflows**. |
| The repo is a fork | Workflows are disabled on forks until you enable them in the Actions tab. |
| The default branch has another name | The push trigger listens to `main` and `master`. **Run workflow** (manual) works on any branch. |
| It worked before but stopped | GitHub pauses scheduled workflows after 60 days without repository activity. Open Actions and re-enable it, or make a small commit. |

### The Action runs but fails

| Message / symptom | Fix |
|---|---|
| `Permission denied` / `403` in **Publish to the "output" branch** | *Settings -> Actions -> General -> Workflow permissions -> Read and write permissions -> Save*, then re-run. Organization-owned repos may be restricted by the organization. Use a personal account. |
| `npm ci` fails | `package-lock.json` was not uploaded. It must be in the repo root. |
| `Could not read the contribution graph` | GitHub or the mirror was temporarily unavailable or rate limiting. Click **Re-run jobs**. Also check that the repository owner is a user account with a public profile. |
| `enemies: 5 (default, popularity could not be read)` | Only a notice. Followers and stars could not be read, so the default crowd size was used. |
| A test fails | The log shows the exact `FAIL` line. It means a code change broke a rule. Restore the original file. |

### The image does not show on the profile

| Cause | Fix |
|---|---|
| The workflow has not completed yet, so no `output` branch exists | Run the workflow first |
| The generator repository is private | Make it public |
| Wrong `USERNAME` or repository name in the URL | Compare it with the address bar of your generator repository |
| It shows an old picture | GitHub caches images. Wait a few minutes or hard refresh (`Ctrl+F5`) |

---

## 10. FAQ and limitations

**Is it really free?** Yes. GitHub Actions is free for public repositories. The workflow needs no secret, no
Personal Access Token and no paid service. The only credential in play is the temporary token GitHub creates for each
run on its own. It is what lets the workflow update the `output` branch and you never see or manage it.
A private repository would use your free monthly Actions minutes (a run takes about a minute).

**Why followers + stars and not profile visitors?** GitHub offers no free public data about profile visitors.
Traffic statistics exist only for repositories and need an admin token. Followers + stars are public and token-less.

**Are my private contributions included?** Only if you enable **Include private contributions on my profile** in your
GitHub profile settings. They then appear in the public graph (without details) and are used automatically.

**Can I make the game longer or shorter?** Yes, change `MATCH_SECONDS` and `ROUNDS` in `CFG`. Keep GIFs under 8 MB.

**Can I get the same result twice?** Run locally with `MAP_SEED=123`. On GitHub every run is a new game on purpose.

---

## 11. License and credits

Released under the [MIT License](LICENSE). You may use, copy, modify and share it, including on your own profile.
Please keep the license file with it.

This is an independent, community project. It is not affiliated with or endorsed by GitHub.
The visual style is inspired by LCD "Brick Game" tank games and by GitHub's own contribution graph.
