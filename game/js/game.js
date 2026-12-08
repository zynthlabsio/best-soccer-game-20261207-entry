// EMBER DERBY — game engine: phases, clock, ball, goals, stats, commentary.
// Owns the match state and exposes the debug handle the playtest driver uses:
// window.__emberDerby = { game, targetGoalX, attackDir, goalMouth }.
import {
  PITCH, GOAL_MOUTH, GOAL_DEPTH, PLAYER_R, BALL_R, DRIBBLE_GAP,
  HALF_SECONDS, MIN_PER_SEC, ROUNDS, MATCH_GOALS, TUNE, HOME_SQUAD,
} from './config.js';

export const midY = () => PITCH.y + PITCH.h / 2;
export const mouthTop = () => midY() - GOAL_MOUTH / 2;
export const mouthBottom = () => midY() + GOAL_MOUTH / 2;
export const goalMouth = () => ({ top: mouthTop(), bottom: mouthBottom(), center: midY() });

// Which way a player attacks this half: +1 = right goal, -1 = left goal.
// Harbourlight attacks right in half 1 and left in half 2; the away side
// always attacks the opposite goal.
export function attackDir(p, half) {
  const homeAttacksRight = half === 1;
  if (p.side === 0) return homeAttacksRight ? 1 : -1;
  return homeAttacksRight ? -1 : 1;
}
export function targetGoalX(p, half) {
  return attackDir(p, half) === 1 ? PITCH.x + PITCH.w : PITCH.x;
}

function spotToXY(spot, side, half) {
  // Formation spots are fractions from a team's own goal. In half 2 the
  // teams swap ends, so the spot flips horizontally.
  const flip = (side === 0) === (half === 1) ? 1 : -1;
  const fx = flip === 1 ? spot[0] : 1 - spot[0];
  return {
    x: PITCH.x + fx * PITCH.w,
    y: PITCH.y + spot[1] * PITCH.h,
  };
}

function makePlayer(spec, side) {
  return {
    name: spec.name,
    role: spec.role,
    side,
    color: spec.color,
    dark: spec.dark,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    hx: 1, // facing x (for dribble offset + shot direction)
    hy: 0,
    stun: 0,
    tackleCd: 0,
    think: 0,
    hasBall: false,
    labelDy: 0, // v2: per-player label offset so names never stack
  };
}

export class DerbyGame {
  constructor(onEvent) {
    this.onEvent = onEvent || (() => {});
    this.roundIndex = 0;
    this.results = []; // { round, score:[h,a], won } per finished round
    this.resetMatch();
    this.phase = 'title';
    this.commentary = [];
    this.say("Welcome to Pier 9 Harbour Bowl — the Ember Cup starts here.");
  }

  get round() { return ROUNDS[this.roundIndex]; }
  get diff() { return this.round.diff; }

  resetMatch() {
    this.home = 0;
    this.away = 0;
    this.half = 1;
    this.halfElapsed = 0;
    this.clockMin = 0;
    this.goldenGoal = false;
    this.celebrate = 0;
    this.lastScorer = null;
    this.lastGoalSide = null;
    this.stats = {
      shots: [0, 0], onTarget: [0, 0], passes: [0, 0],
      saves: [0, 0], poss: [0, 0],
    };
    this.goals = { opener: 'pending', lead: 'pending', win: 'pending' };
    this.players = [];
    HOME_SQUAD.forEach((s, i) => {
      const p = makePlayer(s, 0);
      p.labelDy = (i % 2 === 0 ? -1 : 1) * (8 + (i % 3) * 4);
      this.players.push(p);
    });
    this.round.opp.squad.forEach((s, i) => {
      const p = makePlayer(s, 1);
      p.labelDy = (i % 2 === 0 ? 1 : -1) * (8 + (i % 3) * 4);
      this.players.push(p);
    });
    this.ball = { x: 0, y: 0, vx: 0, vy: 0, owner: null, free: true, lastTouch: null };
    this.kickoff(false);
  }

  // Place both teams in formation; `awayKicksOff` picks who receives.
  kickoff(awayKicksOff) {
    for (const p of this.players) {
      const spec = p.side === 0
        ? HOME_SQUAD.find((s) => s.name === p.name)
        : this.round.opp.squad.find((s) => s.name === p.name);
      const xy = spotToXY(spec.spot, p.side, this.half);
      p.x = xy.x; p.y = xy.y; p.vx = 0; p.vy = 0; p.stun = 0;
      p.hx = attackDir(p, this.half); p.hy = 0;
    }
    const receiver = this.players.find((p) => p.role === 'ST' && p.side === (awayKicksOff ? 1 : 0));
    this.ball.x = PITCH.x + PITCH.w / 2;
    this.ball.y = midY();
    this.ball.vx = 0; this.ball.vy = 0;
    this.ball.owner = receiver;
    this.ball.free = false;
    this.ball.lastTouch = receiver.side;
    receiver.hasBall = true;
    this.activeHome = this.players.find((p) => p.side === 0 && p.role === 'CM');
    this.charge = 0;
    this.charging = false;
  }

  say(text) {
    const stamp = `${Math.floor(this.clockMin)}'`;
    this.commentary.unshift(`${stamp} ${text}`);
    if (this.commentary.length > 40) this.commentary.pop();
    this.onEvent('commentary', text);
  }

  startMatch() {
    this.phase = 'playing';
    this.say(`Kick-off! Harbourlight vs ${this.round.opp.name} — ${this.round.name}.`);
    this.onEvent('kickoff');
  }

  // --- shooting / passing -------------------------------------------------
  shoot(p) {
    const charge = Math.min(1, this.charge / TUNE.chargeTime);
    const dir = attackDir(p, this.half);
    const gx = targetGoalX(p, this.half);
    const dist = Math.abs(gx - p.x);
    const spread = TUNE.shotSpread * (1.15 - charge * 0.65);
    const targetY = midY() + (Math.random() * 2 - 1) * spread;
    const speed = TUNE.shotSpeed + charge * 300;
    const dx = gx - p.x;
    const dy = targetY - p.y;
    const len = Math.hypot(dx, dy) || 1;
    this.ball.owner = null;
    p.hasBall = false;
    this.ball.free = true;
    this.ball.vx = (dx / len) * speed;
    this.ball.vy = (dy / len) * speed;
    this.ball.lastTouch = p.side;
    this.stats.shots[p.side] += 1;
    const onTarget = Math.abs(targetY - midY()) < GOAL_MOUTH / 2;
    if (onTarget) this.stats.onTarget[p.side] += 1;
    this.say(`${p.name} shoots${charge > 0.85 ? ' — full power!' : ''} ${onTarget ? 'on target!' : '... wide!'}`);
    this.onEvent('shoot', { player: p.name, onTarget, dist: Math.round(dist) });
  }

  pass(p) {
    // Best team-mate: furthest upfield, weighted by openness.
    const dir = attackDir(p, this.half);
    let best = null;
    let bestScore = -1e9;
    for (const m of this.players) {
      if (m.side !== p.side || m === p || m.role === 'GK') continue;
      const up = (m.x - p.x) * dir;
      const open = Math.min(...this.players
        .filter((o) => o.side !== p.side)
        .map((o) => Math.hypot(o.x - m.x, o.y - m.y)));
      const score = up * 1.4 + open * 0.8 - Math.hypot(m.x - p.x, m.y - p.y) * 0.4;
      if (score > bestScore) { bestScore = score; best = m; }
    }
    if (!best) return false;
    const dx = best.x - p.x;
    const dy = best.y - p.y;
    const len = Math.hypot(dx, dy) || 1;
    this.ball.owner = null;
    p.hasBall = false;
    this.ball.free = true;
    this.ball.vx = (dx / len) * TUNE.passSpeed;
    this.ball.vy = (dy / len) * TUNE.passSpeed;
    this.ball.lastTouch = p.side;
    this.ball.passTarget = best;
    this.stats.passes[p.side] += 1;
    this.onEvent('pass', { from: p.name, to: best.name });
    return true;
  }

  tackle(p) {
    if (p.tackleCd > 0 || p.stun > 0) return;
    p.tackleCd = TUNE.tackleCooldown;
    const carrier = this.ball.owner;
    if (!carrier || carrier.side === p.side) return;
    const d = Math.hypot(carrier.x - p.x, carrier.y - p.y);
    if (d > TUNE.tackleRange + PLAYER_R) return;
    const chance = p.side === 0 ? TUNE.tackleHuman : 0.3 * this.diff.press + 0.12;
    if (Math.random() < chance) {
      carrier.stun = TUNE.tackleStun;
      carrier.hasBall = false;
      this.ball.owner = null;
      this.ball.free = true;
      this.ball.vx = (Math.random() * 2 - 1) * 160;
      this.ball.vy = (Math.random() * 2 - 1) * 160;
      this.say(`${p.name} wins it back!`);
      this.onEvent('tackle', { by: p.name, won: true });
    } else {
      p.stun = TUNE.tackleFailStun;
      this.onEvent('tackle', { by: p.name, won: false });
    }
  }

  // --- goals, restarts ------------------------------------------------------
  checkGoal() {
    const b = this.ball;
    if (!b.free) return;
    const inMouth = b.y > mouthTop() && b.y < mouthBottom();
    if (b.x > PITCH.x + PITCH.w + BALL_R * 0.4 && inMouth) this.scoreGoal(1, b); // right goal
    else if (b.x < PITCH.x - BALL_R * 0.4 && inMouth) this.scoreGoal(-1, b); // left goal
  }

  scoreGoal(goalDir, b) {
    // The team attacking that goal scores: right goal = home in half 1.
    const scoringSide = (goalDir === 1) === (this.half === 1) ? 0 : 1;
    let scorer = null;
    if (b.lastTouch === scoringSide) {
      scorer = this.players.find((p) => p.hasBall && p.side === scoringSide)
        || this.players.find((p) => p.side === scoringSide && p.role === 'ST');
    }
    if (!scorer) scorer = this.players.find((p) => p.side === scoringSide && p.role === 'ST');
    if (scoringSide === 0) this.home += 1; else this.away += 1;
    this.lastScorer = scorer;
    this.lastGoalSide = scoringSide;
    if (this.home + this.away === 1 && this.goals.opener === 'pending') {
      this.goals.opener = scoringSide === 0 ? 'done' : 'missed';
    }
    this.phase = 'goal';
    this.celebrate = TUNE.celebrateSeconds;
    // Pin the ball in the net so it cannot re-trigger the goal while the
    // celebration plays; kickoff() resets it when play resumes.
    b.vx = 0; b.vy = 0; b.free = false;
    this.confetti = makeConfetti(
      goalDir === 1 ? PITCH.x + PITCH.w : PITCH.x, midY(),
      scoringSide === 0 ? '#19c2b8' : this.round.opp.color,
    );
    this.say(`GOAL! ${scorer.name} scores — ${this.home} – ${this.away} (${Math.floor(this.clockMin)}')`);
    this.onEvent('goal', { scorer: scorer.name, score: [this.home, this.away] });
    if (this.goldenGoal) {
      // Golden goal ends the tie on the spot.
      this.celebrate = Math.min(this.celebrate, 1.4);
      this.pendingGoldenEnd = true;
    }
  }

  outOfBounds() {
    const b = this.ball;
    if (!b.free) return;
    const inMouth = b.y > mouthTop() && b.y < mouthBottom();
    if (b.x >= PITCH.x - 4 && b.x <= PITCH.x + PITCH.w + 4
      && b.y >= PITCH.y - 4 && b.y <= PITCH.y + PITCH.h + 4) return;
    // Crossed a goal line outside the mouth: corner or goal kick.
    if ((b.x < PITCH.x || b.x > PITCH.x + PITCH.w) && !inMouth) {
      const lastDef = b.lastTouch === 0 ? 1 : 0;
      const attacking = b.x > PITCH.x + PITCH.w
        ? (this.half === 1 ? 0 : 1) : (this.half === 1 ? 1 : 0);
      if (b.lastTouch === attacking) {
        // Attacker touched it last over the line: goal kick for the defence.
        this.placeDeadBall(lastDef, 'goal-kick');
        this.say('Goal kick — the keeper takes it.');
      } else {
        this.placeDeadBall(attacking, 'corner');
        this.say('Corner! The crowd rises at Pier 9.');
      }
      return;
    }
    // Over the touchline: kick-in to the team that did not touch it last.
    const side = b.lastTouch === 0 ? 1 : 0;
    this.placeDeadBall(side, 'kick-in');
  }

  placeDeadBall(side, kind) {
    const b = this.ball;
    const taker = this.players.find((p) => p.side === side && p.role !== 'GK'
      && Math.abs(p.y - b.y) < 200) || this.players.find((p) => p.side === side && p.role === 'CM');
    b.x = Math.min(Math.max(b.x, PITCH.x + 30), PITCH.x + PITCH.w - 30);
    b.y = Math.min(Math.max(b.y, PITCH.y + 30), PITCH.y + PITCH.h - 30);
    b.vx = 0; b.vy = 0;
    b.owner = taker;
    b.free = false;
    b.lastTouch = side;
    taker.hasBall = true;
    taker.x = b.x; taker.y = b.y;
    this.onEvent('deadball', { kind, side });
  }

  // --- clock / phases -------------------------------------------------------
  endHalf() {
    if (this.half === 1) {
      if (this.home > this.away && this.goals.lead === 'pending') this.goals.lead = 'done';
      if (this.home < this.away && this.goals.lead === 'pending') this.goals.lead = 'missed';
      this.half = 2;
      this.halfElapsed = 0;
      this.phase = 'halftime';
      this.say(`Half-time: ${this.home} – ${this.away}. Second half at Pier 9.`);
      this.onEvent('halftime', { score: [this.home, this.away] });
      return;
    }
    this.fullTime();
  }

  fullTime() {
    if (this.home === this.away && !this.goldenGoal) {
      this.goldenGoal = true;
      this.phase = 'playing';
      this.say('Level at 90 minutes — GOLDEN GOAL! Next goal wins the tie.');
      this.onEvent('goldengoal');
      return;
    }
    const won = this.home > this.away;
    this.goals.win = won ? 'done' : 'missed';
    this.results.push({ round: this.round.name, score: [this.home, this.away], won });
    this.phase = won && this.roundIndex === 2 ? 'champions' : (won ? 'fulltime' : 'knockedout');
    this.say(won
      ? `Full-time: Harbourlight ${this.home} – ${this.away} ${this.round.opp.short}. Through!`
      : `Full-time: Harbourlight ${this.home} – ${this.away}. Knocked out.`);
    this.onEvent('fulltime', { won, score: [this.home, this.away] });
  }

  nextRound() {
    if (this.roundIndex < 2 && this.results[this.results.length - 1]?.won) {
      this.roundIndex += 1;
      this.resetMatch();
      this.phase = 'title';
      this.say(`${this.round.name} next: Harbourlight vs ${this.round.opp.name}.`);
    } else {
      this.roundIndex = 0;
      this.results = [];
      this.resetMatch();
      this.phase = 'title';
    }
  }

  update(dt) {
    if (this.phase === 'playing') {
      this.halfElapsed += dt;
      this.clockMin = (this.half - 1) * 45 + Math.min(this.halfElapsed, HALF_SECONDS) * MIN_PER_SEC;
      if (this.ball.owner) this.stats.poss[this.ball.owner.side] += dt;
      if (!this.goldenGoal && this.halfElapsed >= HALF_SECONDS) this.endHalf();
    } else if (this.phase === 'goal') {
      this.celebrate -= dt;
      if (this.celebrate <= 0) {
        if (this.pendingGoldenEnd) {
          this.pendingGoldenEnd = false;
          this.fullTime();
        } else {
          // The team that conceded receives the kick-off.
          this.kickoff(this.lastGoalSide === 0);
          this.phase = 'playing';
          this.say('Play resumes at Pier 9.');
        }
      }
    }
    for (const p of this.players) {
      if (p.stun > 0) p.stun -= dt;
      if (p.tackleCd > 0) p.tackleCd -= dt;
    }
    this.updateBall(dt);
  }

  updateBall(dt) {
    const b = this.ball;
    if (b.owner) {
      const o = b.owner;
      b.x = o.x + o.hx * (PLAYER_R + DRIBBLE_GAP);
      b.y = o.y + o.hy * (PLAYER_R + DRIBBLE_GAP);
      b.vx = 0; b.vy = 0;
      return;
    }
    if (!b.free) return;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const f = Math.pow(TUNE.ballFriction, dt);
    b.vx *= f; b.vy *= f;
    if (Math.hypot(b.vx, b.vy) < 12) { b.vx = 0; b.vy = 0; }
    // Post bounce: small circles at the mouth ends on each goal line.
    for (const gx of [PITCH.x, PITCH.x + PITCH.w]) {
      for (const gy of [mouthTop(), mouthBottom()]) {
        const dx = b.x - gx;
        const dy = b.y - gy;
        const d = Math.hypot(dx, dy);
        if (d < BALL_R + 4 && d > 0.01) {
          const nx = dx / d;
          const ny = dy / d;
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) {
            b.vx -= 2 * dot * nx;
            b.vy -= 2 * dot * ny;
            b.vx *= 0.7; b.vy *= 0.7;
            this.onEvent('post');
          }
          b.x = gx + nx * (BALL_R + 4);
          b.y = gy + ny * (BALL_R + 4);
        }
      }
    }
    // Keeper save: a keeper within reach parries a ball crossing the line.
    for (const gk of this.players.filter((p) => p.role === 'GK')) {
      const gx = gk.side === 0
        ? (this.half === 1 ? PITCH.x : PITCH.x + PITCH.w)
        : (this.half === 1 ? PITCH.x + PITCH.w : PITCH.x);
      const nearLine = Math.abs(b.x - gx) < 26;
      const inReach = Math.abs(b.y - gk.y) < TUNE.keeperReach;
      if (nearLine && inReach && Math.abs(b.vx) > 120 && b.lastTouch !== gk.side) {
        const saveChance = gk.side === 0 ? 0.55 : this.diff.gk;
        if (Math.random() < saveChance) {
          b.vx = -b.vx * TUNE.keeperParry;
          b.vy += (Math.random() * 2 - 1) * 220;
          b.x = gx + (b.x > gx ? 1 : -1) * (BALL_R + 6);
          this.stats.saves[gk.side] += 1;
          this.say(`${gk.name} saves! What a stop at Pier 9.`);
          this.onEvent('save', { keeper: gk.name });
        }
      }
    }
    // Pass reception: the intended target collects a slow ball nearby.
    if (b.passTarget) {
      const t = b.passTarget;
      if (Math.hypot(t.x - b.x, t.y - b.y) < PLAYER_R + BALL_R + 6
        && Math.hypot(b.vx, b.vy) < 620) {
        this.giveBall(t);
        b.passTarget = null;
      } else if (Math.hypot(b.vx, b.vy) < 60) {
        b.passTarget = null;
      }
    }
    // Loose ball pickup by the nearest player.
    if (b.vx === 0 && b.vy === 0) {
      let best = null;
      let bd = 1e9;
      for (const p of this.players) {
        if (p.stun > 0) continue;
        const d = Math.hypot(p.x - b.x, p.y - b.y);
        if (d < bd) { bd = d; best = p; }
      }
      if (best && bd < PLAYER_R + BALL_R + 4) this.giveBall(best);
    }
    this.checkGoal();
    this.outOfBounds();
  }

  giveBall(p) {
    if (this.ball.owner) this.ball.owner.hasBall = false;
    this.ball.owner = p;
    this.ball.free = false;
    this.ball.vx = 0; this.ball.vy = 0;
    this.ball.lastTouch = p.side;
    p.hasBall = true;
    if (p.side === 0) this.activeHome = p;
  }

  // --- deterministic screenshot scenes -------------------------------------
  // ?shot=cover|play|goal|result — each scene is a fixed, honest snapshot
  // of the same game at a different moment; stats move forward between them.
  applyShotScene(scene) {
    this.resetMatch();
    if (scene === 'cover') {
      this.phase = 'title';
      return;
    }
    if (scene === 'play') {
      this.phase = 'playing';
      this.half = 1;
      this.halfElapsed = 45;
      this.clockMin = 27;
      this.home = 1; this.away = 0;
      this.stats.shots = [4, 2];
      this.stats.onTarget = [3, 1];
      this.stats.passes = [31, 22];
      this.stats.poss = [52.2, 37.8];
      this.goals.opener = 'done';
      this.commentary.unshift("12' GOAL! OKAFOR scores — 1 – 0");
      const ibe = this.players.find((p) => p.name === 'IBE');
      this.giveBall(ibe);
      ibe.x = PITCH.x + PITCH.w * 0.55;
      ibe.y = midY() - 30;
      ibe.hx = 1;
      // Pin the ball at the carrier's feet (the posed scene is frozen, so
      // the per-frame dribble follow does not run to place it).
      this.ball.x = ibe.x + (PLAYER_R + DRIBBLE_GAP);
      this.ball.y = ibe.y;
      this.activeHome = ibe;
      return;
    }
    if (scene === 'goal') {
      this.phase = 'goal';
      this.half = 2;
      this.halfElapsed = 30;
      this.clockMin = 63;
      this.home = 2; this.away = 0;
      this.celebrate = 99; // hold the celebration still for the shot
      this.stats.shots = [7, 3];
      this.stats.onTarget = [5, 2];
      this.stats.passes = [48, 35];
      this.stats.saves = [1, 3];
      this.stats.poss = [53.1, 36.9];
      this.goals.opener = 'done';
      this.commentary.unshift("63' GOAL! OKAFOR scores — 2 – 0");
      this.lastScorer = this.players.find((p) => p.name === 'OKAFOR');
      this.lastGoalSide = 0;
      // Harbourlight attacks LEFT in half 2: OKAFOR celebrates clear of
      // the keeper (no stacked discs, no stacked labels) by the left goal.
      const ok = this.lastScorer;
      ok.x = PITCH.x + 70;
      ok.y = midY() - 40;
      ok.hx = -1;
      // Nobody holds the ball in a goal scene — clear the stale carrier
      // flag from kickoff, or the declutter logic trusts it.
      this.players.forEach((p) => { p.hasBall = false; });
      this.ball.owner = null;
      this.ball.free = false; // pin the ball in the net for the shot
      this.ball.x = PITCH.x - 12;
      this.ball.y = midY() + 6;
      this.ball.vx = 0; this.ball.vy = 0;
      this.confetti = makeConfetti(PITCH.x, midY(), '#19c2b8');
      return;
    }
    if (scene === 'result') {
      this.phase = 'fulltime';
      this.half = 2;
      this.halfElapsed = HALF_SECONDS;
      this.clockMin = 90;
      this.home = 2; this.away = 1;
      this.stats.shots = [9, 6];
      this.stats.onTarget = [5, 3];
      this.stats.passes = [64, 51];
      this.stats.saves = [2, 3];
      this.stats.poss = [51.3, 38.7];
      this.goals = { opener: 'done', lead: 'done', win: 'done' };
      this.results = [{ round: 'QUARTER-FINAL', score: [2, 1], won: true }];
      this.commentary.unshift("90' FULL-TIME: Harbourlight 2 – 1 CINDER — through to the semi-final!");
      return;
    }
  }
}

// Confetti burst at (x, y) in the scorer's colour — drawn over the pitch,
// never dimming it (v2: the celebration keeps the game visible).
export function makeConfetti(x, y, color) {
  const parts = [];
  const colors = [color, '#ffd166', '#ff9a3c', '#f4efe4', '#ffffff'];
  for (let i = 0; i < 90; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 20 + Math.random() * 130;
    parts.push({
      x: x + Math.cos(a) * r,
      y: y + Math.sin(a) * r * 0.7 - Math.random() * 30,
      c: colors[i % colors.length],
      s: 3 + Math.random() * 4,
      rot: Math.random() * Math.PI,
    });
  }
  return parts;
}
