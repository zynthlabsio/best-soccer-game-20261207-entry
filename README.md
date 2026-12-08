# EMBER DERBY

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/zynthlabsio/best-soccer-game-20261207-entry/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/zynthlabsio/best-soccer-game-20261207-entry/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

**EMBER DERBY** — a 5-a-side arcade soccer game for the
[make.fun bounty "Make the best soccer game"](https://make.fun/bounty/best-soccer-game-20261207-1600).
Harbourlight climbs the Ember Cup at Pier 9 Harbour Bowl: quarter-final vs
Cinder Athletic, semi-final vs Voss United, and the final vs Pale Gate FC.
Each round the opposition gets faster, presses harder, finishes better and
keeps goal better. Win the tie to advance; lose and you are knocked out.
Level at 90 minutes and it goes to golden goal.

## Play it

Open `game/index.html` in a desktop browser — static files only, no network,
no build step. Or serve the folder: `node serve.ts` is not included; any
static server works, e.g. `python3 -m http.server` inside `game/`.

## Controls

- **WASD / arrows** — move the gold-ringed player (auto-switches to whoever
  is nearest the ball)
- **SPACE hold** — charge a shot, release to shoot (full charge = more power,
  less spread)
- **X / J** — pass to the best team-mate, or tackle while defending
- **SHIFT** — sprint
- **ENTER** — kick off / second half / next round
- **P** — pause, **M** — mute

## The match

Two halves of 75 real seconds, shown as 45 minutes each. Goals, corners,
goal kicks and kick-ins all restart instantly, arcade-style. The keeper
claims slow balls and punts upfield; the AI carrier shoots inside 250 px,
passes under pressure and dribbles around markers. Match goals (score the
opener, lead at the break, win the tie), live stats, possession, momentum
and a commentary ticker fill the cockpit around the pitch. Sounds are
synthesized in WebAudio — whistle, kick, save, crowd cheer.

## Screenshots

Four real renders of the game's own code, under `screenshots/`:

1. `1-title.jpg` — kick-off formation under the title banner
2. `2-match.jpg` — 27', 1–0, IBE carrying the ball through midfield
3. `3-goal.jpg` — 63', 2–0, OKAFOR wheels away as the net ripples
4. `4-fulltime.jpg` — full-time 2–1, through to the semi-final

The ball is drawn Ø 20 px with a dark outline so it reads at thumbnail
scale; player labels never stack or cover the ball; the goal celebration
is confetti and a banner over a fully visible pitch; stats move forward
across the four shots.

## Layout

- `game/js/config.js` — pitch, squads, cup ladder, tuning
- `game/js/game.js` — engine: phases, clock, ball, goals, stats, commentary
- `game/js/players.js` — player brains (AI carrier, pressing, keeper)
- `game/js/audio.js` — synthesized sounds
- `game/js/input.js` — keyboard + mouse input
- `game/js/hud.js` — cockpit panels (ladder, stats, possession, The Call)
- `game/js/render.js` — canvas: pitch, stands, players, ball, celebrations
- `game/js/main.js` — bootstrap + frame loop
- `main.ts` — hand-in program: copies `game/` + `screenshots/` and writes
  the dossier with `buildDossier` from `vendor/makefun-game.ts`

## License

MIT — see `LICENSE`.
