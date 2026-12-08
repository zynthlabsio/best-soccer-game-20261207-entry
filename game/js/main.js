// EMBER DERBY — bootstrap: wires the engine, input, HUD and renderer,
// runs the frame loop, and exposes the handles the driver and the kit use.
import { DerbyGame, goalMouth, attackDir, targetGoalX } from './game.js';
import * as CFG from './config.js';

window.DERBY_CONFIG = {
  PITCH: CFG.PITCH,
  GOAL_MOUTH: CFG.GOAL_MOUTH,
  GOAL_DEPTH: CFG.GOAL_DEPTH,
  PLAYER_R: CFG.PLAYER_R,
  BALL_R: CFG.BALL_R,
  TUNE: CFG.TUNE,
  HOME_SQUAD: CFG.HOME_SQUAD,
  ROUNDS: CFG.ROUNDS,
};
window.DERBY = { ROUNDS: CFG.ROUNDS, HOME_SQUAD: CFG.HOME_SQUAD };

const canvas = document.getElementById('pitch');
const ctx = canvas.getContext('2d');

const game = new DerbyGame((event, data) => {
  if (event === 'goal') window.DERBY_AUDIO.play('cheer');
  else if (event === 'save') window.DERBY_AUDIO.play('save');
  else if (event === 'post') window.DERBY_AUDIO.play('post');
  else if (event === 'tackle' && data && data.won) window.DERBY_AUDIO.play('tackle');
  else if (event === 'kickoff' || event === 'halftime') window.DERBY_AUDIO.play('whistle');
  else if (event === 'fulltime') window.DERBY_AUDIO.play('fulltime');
});

window.__emberDerby = {
  game,
  goalMouth,
  attackDir: (p) => attackDir(p, game.half),
  targetGoalX: (p) => targetGoalX(p, game.half),
};
window.DerbyGame = DerbyGame;

function primaryAction(phase) {
  window.DERBY_AUDIO.unlock();
  window.DERBY_AUDIO.play('click');
  if (phase === 'title') game.startMatch();
  else if (phase === 'halftime') {
    game.kickoff(game.away > game.home ? false : true);
    game.phase = 'playing';
    game.say('Second half underway at Pier 9.');
  } else if (phase === 'fulltime' || phase === 'champions') game.nextRound();
  else if (phase === 'knockedout') game.nextRound();
  else if (phase === 'paused') game.phase = 'playing';
}

window.DERBY_INPUT.bind(game, primaryAction);

// Deterministic screenshot scenes: ?shot=cover|play|goal|result
const shot = new URLSearchParams(location.search).get('shot');
if (shot) game.applyShotScene(shot);
// In a posed screenshot scene the simulation is frozen: the frame shows
// exactly the scripted moment (no tackle can steal the ball mid-capture,
// no AI drift), while live play (?shot= absent) runs normally.
const frozenScene = Boolean(shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!frozenScene && (game.phase === 'playing' || game.phase === 'goal')) {
    window.DERBY_INPUT.tick(dt);
    window.DERBY_PLAYERS.updatePlayers(game, dt, window.DERBY_INPUT.isHuman);
    game.update(dt);
  } else if (game.phase === 'paused') {
    // Frozen: render only.
  } else if (game.phase === 'title' || game.phase === 'halftime') {
    // Idle drift: players hold formation, ball rests at the spot.
  }
  window.DERBY_RENDER.render(ctx, game);
  window.DERBY_HUD.update(game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
