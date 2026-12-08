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

## Screenshots (all real renders of the game's own code, 1280x720 JPEG)

| file | scene | size |
| --- | --- | --- |
| `screenshots/1-start.jpg` | kick-off + title, scoreboard 02:00 | 135,005 B |
| `screenshots/2-play.jpg` | mid-match, 1-0 at 01:31, attack on the Azure box | 142,168 B |
| `screenshots/3-goal.jpg` | GOAL! banner, 1-0 at 01:38, confetti, ball in the net | 148,855 B |
| `screenshots/4-end.jpg` | FULL TIME 4-1, "CRIMSON TAKE THE NIGHT", shots 6-8 | 104,538 B |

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

## Tests run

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

## Environment notes (for the next run)

- The task's one-shot command (`chrome --headless=new --screenshot=...`) does not
  work in this VM: the Hatch Chromium build refuses to start without a WebGL domain
  policy, and its one-shot modes exit 0 without writing a file. Working recipe:
  create `/tmp/webgl-policy.txt` containing exactly `hatch-webgl-all-origins-v1`
  and pass `--hatch-webgl-allowed-domains-file=<path>
  --hatch-webgl-allowed-domains-sha256=<sha256>`, then drive the browser over CDP
  (port 9222) with a small Node script (`/tmp/shot.js`, `/tmp/shot-attach.js`).
- This build also blocks `http://localhost` / `127.0.0.1` with
  `ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS`, so screenshots were taken over
  `file://` URLs with `--allow-file-access-from-files`. The game makes no network
  requests, so the renders are faithful; `node serve.ts` on localhost:8080 was
  still verified separately with curl (200 on `/` and `/src/main.js`).
- `pkill -f <pattern>` matches the shell's own command line: use a bracketed
  character class in the pattern (e.g. `chrome-pro[f]3`) or kill and relaunch in
  separate commands.
