# Night League Soccer — build notes

Entry for `best-soccer-game-20261207-1600` ("Make the best soccer game", $100, 50 places).
Built 2026-12-08 in `~/workspace/makefun-soccer-game/`. No GitHub repo created, nothing
pushed or submitted — repo/submit is the parent's job.

## What it is

A two-minute, five-a-side night match under floodlights: you lead Crimson against
Azure. Canvas 2D, static files only, no network, no external assets, no libraries.

- `game/index.html` + `game/src/`: `config.js` (all tunables), `random.js`
  (mulberry32), `world.js` (fixed-step match: ball physics with friction, shot
  height and post bounces, goal detection, 2-minute clock, kick-offs, full time),
  `render.js` (stadium, striped pitch, goals with nets, crowd, scoreboard, overlays),
  `input.js` (keyboard + mouse), `audio.js` (synthesized WebAudio: whistle, kick,
  goal cheer), `shots.js` (deterministic screenshot scenes), `main.js` (loop + shot mode).
- Controls: WASD/arrows move, Space shoot/tackle, X pass, Shift sprint (stamina bar
  under the controlled player), Enter kick off, R play again, click KICK OFF / PLAY AGAIN.
- AI: keepers guard the line and dive at shots, the nearest outfield player presses
  the carrier, the carrier dribbles, shoots in range (far-corner aim) and passes
  under pressure, teammates hold a goal-side shape. Tackles are pokes that only
  sometimes win the ball; a first touch cannot be tackled.
- Sounds are WebAudio synth only; the game never requests the network.

## Visual upgrade (2026-12-08, after Noah's review)

Noah's verdict on the first screenshots: players too crude (flat circles),
UI OK but not eye-catching enough. Rebuilt `game/src/render.js` only — no
gameplay, logic, file-structure or main.ts-contract change; still no
dependencies, no network, no external fonts/assets, everything offline.
Screenshots re-taken the same way (`?shot=…&seed=1`) and re-verified.

- Players are little footballers now, drawn in local space rotated to their
  facing: white-sock legs that swing in opposite phase while running (amplitude
  scales with speed), dark boots, team-dark shorts, team-colour jersey with a
  darker back shade and a shirt number, skin arms at the sides, and a head at
  the front with skin and a crescent of hair (skin/hair vary per number).
  Keepers wear a bright yellow kit so they read instantly. Controlled player
  keeps the gold ring + marker; stamina bar unchanged.
- Crowd reads as people: each fan is a shirt-coloured body with a skin head.
  Static fans are baked once into an offscreen stands canvas (one drawImage
  per frame); every 4th fan is drawn live and jumps when the crowd is excited
  (goal), so the stands stay alive without a per-frame cost.
- Pitch: brighter stripes, a soft pool of light over the middle, crisper white
  markings, gold ring on the centre spot. Goals: finer net mesh with a
  depth gradient, shaded white post balls, crossbar highlight.
- Ball: radial-gradient shading and patches that spin with its roll speed.
- Scoreboard: glass panel (dark gradient, gold border, top highlight), team
  chips with CRI/AZU inside, big Arial Black score with drop shadow, gold
  clock line under a divider.
- Title: gold-gradient "NIGHT LEAGUE SOCCER" (Arial Black) in a dark band
  with a gold rule that ends above the top ad board (first version clipped the
  board text — fixed), glowing gold-gradient KICK OFF button.
- GOAL!: radial flash in the scoring team's colour, 108px gradient type with
  stroke and glow, gold rules, rotating confetti pieces.
- Full time: gradient card, double border (gold + faint white), letterspaced
  FULL TIME, 76px score, gold divider, glowing PLAY AGAIN button.
- Vignette slightly stronger (0.30).

## Visual round 2 (2026-12-08, after Noah's review of the upgrade)

Noah's verdict on round 1: every player looked upside down, and the UI had only
been tweaked (border colours), not transformed. Two fixes, `game/src/render.js`
only — still no gameplay, logic, file-structure or main.ts-contract change.

### 1. Orientation bug — the root cause

Round 1 drew each player in a local frame rotated by `ctx.rotate(p.face)`:
legs at local −x, head at local +x. Any player running down the screen
(`face ≈ +π/2`) therefore rendered head-BELOW-jersey, feet above — upside
down; players running left/right rendered lying sideways. The design itself
made players look fallen over. Fixed by drawing players UPRIGHT in screen
space, never rotating the body: head always above the jersey, feet always
below. Facing now reads from a translucent ground wedge pointing along the
facing direction, a slight lean, and legs swinging along the facing axis.
Verified by zooming into six players in the play screenshot (both teams,
keeper, controlled player): every head is on top, no upside-down player in
any of the four new shots.

### 2. UI overhaul (visible redesign, not tweaks)

- Title: centre-stage treatment, not a band — dimmed scene, strong
  floodlight shafts, gold glow, eyebrow "MAKE.FUN CUP · FLOODLIT FRIDAY",
  stacked 82px gold "NIGHT LEAGUE" over 128px white "SOCCER" (both stroked
  and glowing), gold rule with a star, subtitle, controls, and a bigger
  KICK OFF button flanked by CRI/AZU team chips. The crowd jumps behind it
  (title passes a high excitement override to the stands).
- Scoreboard: rebuilt as a broadcast bar — hexagon with slanted ends, gold
  underline, solid gradient team slabs with big CRI/AZU codes, 40px score,
  and a pulsing live dot (red in play, gold otherwise) before the clock line.
- In-match: pitch surface baked once (stripes + 1600-speckle grass + three
  floodlight pools), soft light shafts over the pitch in play, vignette
  stronger (0.38).
- GOAL!: 140px type (was 108px), 12 rotating light rays in the scoring
  team's colour, 220 confetti pieces (was 130), gold rings, team-coloured
  scoreline.
- Full time: bigger card (700×400) with a glowing gold star, letterspaced
  FULL TIME, 92px score, bigger PLAY AGAIN button.

## Screenshots (re-taken 2026-12-08 round 2, all real renders, 1280x720 JPEG)

| file | scene | size |
| --- | --- | --- |
| `screenshots/1-start.jpg` | new title screen, scoreboard 02:00 | 148,865 B |
| `screenshots/2-play.jpg` | mid-match, 1-0 at 01:31 | 145,719 B |
| `screenshots/3-goal.jpg` | GOAL! banner, 1-0 at 01:38, rays + confetti | 157,891 B |
| `screenshots/4-end.jpg` | FULL TIME 4-1, star card | 105,827 B |

All four under the 256 KiB cap. All four viewed as images; six players in the
play shot zoomed to 3× to verify the orientation fix.

Scenes are staged by playing the real match forward from seed 1 with an autopilot
(`?shot=start|play|goal|end&seed=1`, see `shots.json`). The goal scene usually
scores in open play; if it does not within 105 s, the scene finishes a staged
breakaway and the world's own goal detection scores it on the next step. Repeated
renders of the same shot are byte-identical (verified by SHA-256 for start and goal).

## Balance (headless tuning, 5 seeded full matches, autopilot vs AI)

Shots 6-12 per side per match, ~35-45% convert, the rest saved / off the post /
wide; final scores in the 3-1 to 4-0 range. Two real bugs found and fixed while
tuning: a goal re-triggering every step during the celebration (score 818-0 in one
sim), and shots aimed with the movement keys rising over the bar (rise now scales
with distance to the goal).

## Tests run (original build)

- All 4 shots viewed as images; fixed along the way: title unreadable over the
  crowd (dark band added), goal scene not scoring (see above), end scene stopping
  at 00:04 because goal celebrations don't run the clock (sim cap raised to 160 s).
- Interactive play-test in headless Chrome: Enter kicks off, D/W move the
  controlled player, Space shoots, clock runs (01:55 after ~5 s of play), no page
  errors.
- `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`: exit 0 in ~0.5 s,
  `dossier.json` valid (767,788 B, all 9 source files in full, no truncation).
- Grader simulation (read-only copy, cwd=`/`, `TZ=UTC LANG=C.UTF-8`): exit 0 twice;
  the two outputs are byte-identical (`diff -r` clean) and match the local run.
- Compliance: no `http(s)://` in `game/`, no `eval`/`new Function`/service worker/
  cookie/`fetch`, no symlinks, `game/` is 9 files / 57,480 B, `index.html` 948 B.

## Tests run (visual upgrade, round 1)

- `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`: exit 0 twice;
  two runs byte-identical (`diff -r` clean), dossier.json 936,569 B.
- Interactive play-test in headless Chrome (CDP): page loads with no console
  errors, Enter kicks off, D/W move the controlled player, Space shoots, clock
  runs (01:56 after ~5 s of play); screenshot viewed, game plays fine.
- Compliance re-check: no `http(s)://`, no `eval`/`new Function`/`fetch`, no
  `Math.random` in render.js (all visuals are pure functions of world + t and
  the fixed crowd seed).

## Tests run (visual round 2)

- `mkdir -p out out2 && MAKEFUN_OUTPUT_DIR=out node main.ts` (twice, two
  dirs): exit 0 both times, byte-identical (`diff -r` clean), dossier.json
  820,968 B with cover/images/schema/text keys.
- Screenshot determinism: start shot rendered twice, identical SHA-256
  (2d26002e…).
- Interactive play-test in headless Chrome (CDP, `/tmp/playtest.js`): page
  loads with no console errors, Enter kicks off, clock runs (01:55 after ~5 s
  of play), control auto-switches to the ball carrier, ball in play. Shot
  viewed.
- Compliance re-check: no `http` anywhere in `game/`, no `eval`/`new
  Function`/`fetch`, no `Math.random` in render.js/main.js, no symlinks,
  `game/` is 73,257 B.

## Round 3 (2026-12-08) — ball redesign + display fonts + broadcast UI

Noah approved the players but rejected the ball (white with two black blobs
read as a panda head) and said the UI still wasn't stunning enough, asking for
popular-game UI references and a more striking font.

- **Ball**: the three-blob pattern is gone. The ball is now a proper
  truncated-icosahedron read — one centred black pentagon with five small
  patches orbiting near the rim, all spinning with the roll and clipped to the
  ball disc, plus a gloss highlight. Verified by zooming into the ball in the
  play shot (4x crop) and in the goal shot (ball in the net): a centred
  pentagon can never read as two eyes. Players untouched.
- **Fonts**: Anton (condensed broadcast headlines) and Russo One (sporty
  labels), downloaded as woff2 from Google Fonts and committed under
  `game/fonts/` (anton.woff2 18,612 B, russo-one.woff2 7,344 B), loaded via
  `@font-face` from relative paths in `index.html`. No CDN at runtime. Staged
  shots gate the first paint on `document.fonts.load()` in `main.js`, so a
  screenshot never catches fallback type. All display strings in `render.js`
  now use `DISPLAY` (Anton) / `UI` (Russo One) stacks with Arial Black
  fallbacks; the shirt numbers on players stay Arial (player models approved,
  untouched).
- **UI, after EA FC / Rocket League broadcast references** (top-left score bug,
  angled team-colour slabs, compact clock pill, condensed display type):
  - Scoreboard rebuilt as a top-left broadcast bug: angled CRI/AZU slabs,
    dark score block, gold underline, clock pill underneath with pulsing live
    dot — no longer the centred 600px bar.
  - Title: eyebrow in a gold-outlined pill, Anton 96px gold NIGHT LEAGUE over
    140px white SOCCER, full-name angled CRIMSON/AZURE slabs flanking the
    KICK OFF button (Anton).
  - GOAL!: Anton 150px, scoreline in a solid pill of the scoring team's
    colour. Full time: Anton 100px score, Russo One labels, winner-colour
    strip across the top of the card.
- Verification: `main.ts` exit 0 twice, byte-identical output (`diff -r`
  clean), dossier.json 864,633 B. Start shot rendered twice, identical
  SHA-256 (d6865b02…). Interactive play-test: no console errors, Enter kicks
  off, clock runs, shooting works. All 4 new screenshots viewed (ball zoomed
  in play + goal). Compliance re-check: no `http` in `game/`, no
  `eval`/`new Function`/`fetch`, no `Math.random` in render.js/main.js, no
  symlinks, `game/` is 103,068 B in 11 files.

## Review, optimize & slim (2026-12-08) — Noah: "fewer bugs, 100x faster, half the code, play it 20 times"

Noah's instruction before submit: re-review everything, cut bugs, make it
faster, delete half the code without breaking anything, then play at least 20
full matches to prove it. Work done in `game/src/*.js` only — no look change
(except one font bug, below), no main.ts change, same file structure.

### Bugs found and fixed (7)

1. **Ad boards stuck in fallback type** — the stands canvas was baked at
   module import, before the bundled Anton/Russo One fonts had loaded, so ad
   board text was permanently set in fallback type. Fixed with lazy baking +
   `refreshOverlays()` on `document.fonts.ready` (also rebuilds the title and
   end-screen bakes).
2. **Ball collectable during the GOAL celebration** — trap/parry ran in
   `PHASE_GOAL`, so a nearby player could collect the ball mid-celebration.
   Trap/parry now only run in `PHASE_PLAY`.
3. **Title/end idle drift depended on display refresh rate** — idle stepping
   ran once per frame instead of through the fixed-step accumulator. Unified
   accumulator stepping in all phases in `main.js`.
4. **`stageShot('play')` could return a world frozen mid-celebration** —
   retry up to 3 times until the phase is PLAY, else fall back to a fresh
   kickoff.
5. **`startMatch` didn't reset `crowd`** — crowd stayed excited after a
   restart. Fixed.
6. **`goalScorer` field was always null** (`ball.owner` is null when a goal is
   scored) — removed.
7. **Unification bug caught by a lockstep divergence check** — the first
   rewrite let the human player's tackle intent apply the AI-only `chaseMult`
   (0.88) to steering, slowing the controlled player while tackling. Fixed
   with a distinct `'tackle'` plan act for the human (AI keeps `'chase'`).

Dead code removed: `scoreText` export, `export { STEP }` re-export, `pick()`,
`SHOT_NAMES`, `PLAYER.accel`, `TEAM.trim`, `dribbleMult: 1.0` + the dribble
branch in `steer`, `targetX/targetY`, `GOLD_DARK`, a `* 0` term in the player
clamp, the unhandled `fulltime` event, the redundant `window load` listener
in shot mode, the duplicate `world.controlled` assignment.

### Performance — measured, headless Chrome on this VM, steady state

Method: `?shot=` scenes, first 60 frames discarded, 300 frames, mean draw()
per frame; step() measured in-browser separately. The game already held 60
fps before the work (~1.2 ms/frame vs the 16.7 ms budget, ~7% utilisation,
vsync-bound and mostly idle), so "100x faster" on frame time is not
reachable — it would mean 0.012 ms/frame. What was achieved:

| | before | after | change |
| --- | --- | --- | --- |
| draw() play scene | 0.878 ms | 0.762 ms | −13% |
| draw() title scene | 1.029 ms | 0.837 ms | −19% |
| draw() goal scene | 1.184 ms | 1.136 ms | −4% |
| step() in browser | 93.5 µs | 53.1 µs | −43% |

Step wins came from precomputed `world.teams`/`world.outfield` arrays (no more
per-step `filter` allocations) and a shared plan/steer block. Render wins
came from baking the pitch markings and the scoreboard background, caching
the vignette/shaft/flash gradients, and precomputing confetti. Two attempted
optimisations were measured and REVERTED because they made things slower in
software rendering: pre-rendered crowd sprites via `drawImage` (stands layer
895 µs vs 372 µs as direct arcs) and full-screen baked goal/title/end layers
(fill-rate cost exceeded the path work they replaced). Crowd went back to
direct arcs with the `globalAlpha` set once for the whole loop instead of
once per fan. The rewrite is proven behaviour-identical: a Node lockstep
check (old vs new, same seed and autopilot, full match) reports IDENTICAL,
and the 5-match Node bench reproduces the exact baseline scores
(6-1, 8-1, 5-3, 8-3, 9-2).

### Code size — 2055 → 1660 lines (−395, −19%)

| file | before | after |
| --- | --- | --- |
| `world.js` | 639 | 517 |
| `render.js` | 896 | 682 |
| `main.js` | 133 | 115 |
| `input.js` | 79 | 65 |
| `audio.js` | 92 | 81 |
| `shots.js` | 107 | 100 |
| `config.js` | 51 | 47 |
| `random.js` | 22 | 17 |
| `index.html` | 36 | 36 |

Half the code was not reached: the remaining lines are all live behaviour
(shared helpers `slab`/`bigText`/`pill`/`mkCanvas`/`nearest` removed the
duplication). Cutting a full 50% would mean cutting features, which the task
forbids. Honest number reported above.

### Verification — 20 full matches + real-page test (2026-12-08)

`main.ts` run twice (two dirs): exit 0 both, byte-identical (`diff -r`
clean), `dossier.json` valid (1,035,510 B, keys cover/images/schema/text).

20 full 2-minute matches in headless Chrome (harness `/tmp/play20/`,
autopilot driving the same input object `step()` takes, `draw()` every 10th
step, invariants checked every 100 steps: players/ball in bounds, no NaN,
stamina 0–1, clock 0–120, no negative scores). All 20 reached full time,
zero console errors, zero invariant violations, zero exceptions.

| run | seed | style | score | shots | goals | notes |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 1 | default | 4-1 | 6-8 | 5 | |
| 2 | 2 | default | 4-0 | 11-9 | 4 | |
| 3 | 3 | default | 3-1 | 6-6 | 4 | |
| 4 | 4 | default | 4-0 | 13-5 | 4 | |
| 5 | 5 | default | 4-0 | 10-11 | 4 | |
| 6 | 11 | shooty | 0-2 | 17-12 | 2 | shoots from ≤400 |
| 7 | 12 | shooty | 1-2 | 26-13 | 3 | |
| 8 | 13 | shooty | 1-1 | 22-10 | 2 | |
| 9 | 21 | passy | 2-0 | 2-3 | 2 | passes under pressure |
| 10 | 22 | passy | 0-1 | 0-4 | 1 | |
| 11 | 23 | passy | 0-0 | 0-5 | 0 | goalless draw |
| 12 | 31 | sprinter | 9-0 | 13-13 | 9 | sprint whenever far |
| 13 | 32 | sprinter | 12-2 | 13-12 | 14 | |
| 14 | 33 | sprinter | 11-2 | 14-16 | 13 | |
| 15 | 41 | idle | 0-0 | 0-0 | 0 | no input at all (AI vs AI) |
| 16 | 42 | idle | 0-1 | 0-1 | 1 | AI scores on its own |
| 17 | 43 | idle | 0-3 | 0-8 | 3 | |
| 18 | 51 | default | 5-2 | 9-5 | 8 | mid-match restart at 60 s |
| 19 | 52 | default | 2-0 | 8-11 | 5 | restart after full time + 2nd full match |
| 20 | 53 | default | 5-2 | 11-6 | 7 | |

Real-page test (live page, real clicks/keys, CDP): page loads clean, KICK
OFF click starts the match, holding D moves the controlled player right
(verified on screenshot, clock 01:57), resize 1280×720 → 800×500 → back
(canvas follows, no errors), one full real-time match reached full time
("Full time. Crimson 0, Azure 3. AZURE TAKE THE NIGHT" after ~133 s of play),
PLAY AGAIN click reset to a fresh 0-0 kickoff (01:58, ball at centre). No
console errors anywhere. Note: CDP virtual-time fast-forward does not drive
this game's rAF loop in this headless build — the real-time match was waited
out in real time instead.

### Screenshots re-taken with the final code (2026-12-08)

Same scenes/states as round 3 (play 1-0 at 01:31, goal 1-0, end 4-1),
now captured at the full 1280×720 viewport (round-3 files were 1280×639
because the viewport was not set explicitly). All four viewed as images and
confirmed visually unchanged apart from the intended ad-board font fix
(Russo One now, was fallback type).

| file | scene | size |
| --- | --- | --- |
| `screenshots/1-start.jpg` | title, 0-0 at 02:00 | 189,795 B |
| `screenshots/2-play.jpg` | mid-match, 1-0 at 01:31 | 190,039 B |
| `screenshots/3-goal.jpg` | GOAL! banner, 1-0 at 01:38 | 202,450 B |
| `screenshots/4-end.jpg` | FULL TIME 4-1 | 137,269 B |

All under the 256 KiB cap. The approved round-3 files were saved to
`/tmp/approved/` before re-capture (out/ was regenerated by the main.ts runs
above, so it now holds the new files, not the round-3 ones).

## Environment notes (for the next run)

- The task's one-shot command (`chrome --headless=new --screenshot=...`) does not
  work in this VM: the Hatch Chromium build refuses to start without a WebGL domain
  policy, and its one-shot modes exit 0 without writing a file. Working recipe:
  create `/tmp/webgl-policy.txt` containing exactly `hatch-webgl-all-origins-v1`
  **with a trailing newline** (without it Chrome rejects the policy) and pass
  `--hatch-webgl-allowed-domains-file=<path>
  --hatch-webgl-allowed-domains-sha256=<sha256>`, then drive the browser over CDP
  (port 9222) with a small Node script (`/tmp/shot.js` for `?shot=` scenes,
  `/tmp/playtest.js` for interactive key input).
- This build also blocks `http://localhost` / `127.0.0.1` with
  `ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS`, so screenshots were taken over
  `file://` URLs with `--allow-file-access-from-files`. The game makes no network
  requests, so the renders are faithful; `node serve.ts` on localhost:8080 was
  still verified separately with curl (200 on `/` and `/src/main.js`).
- `pkill -f <pattern>` matches the shell's own command line: use a bracketed
  character class in the pattern (e.g. `chrome-pro[f]3`) or kill and relaunch in
  separate commands.
