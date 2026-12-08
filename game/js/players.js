// EMBER DERBY — player brains (IIFE: classic scripts share one global scope).
// Every player except the human-controlled one is driven here: the AI
// carrier thinks, dribbles and shoots; team-mates spread out; the pressing
// side hunts the ball; keepers hug their line and claim slow balls.
(function () {
  'use strict';
  // Lazy proxies: classic scripts run before the module bootstrap sets
  // window.DERBY_CONFIG, so every read resolves at call time, not load time.
  var CFG = new Proxy({}, { get: function (t, k) { return window.DERBY_CONFIG[k]; } });
  var PITCH = new Proxy({}, { get: function (t, k) { return window.DERBY_CONFIG.PITCH[k]; } });
  var TUNE = new Proxy({}, { get: function (t, k) { return window.DERBY_CONFIG.TUNE[k]; } });

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function midY() { return PITCH.y + PITCH.h / 2; }

  // Where a player stands when the team does not have the ball: their
  // formation spot, pulled toward the ball so the shape stays alive.
  function homeBase(p, game) {
    var spec = p.side === 0
      ? CFG.HOME_SQUAD.find(function (s) { return s.name === p.name; })
      : game.round.opp.squad.find(function (s) { return s.name === p.name; });
    var flip = (p.side === 0) === (game.half === 1) ? 1 : -1;
    var fx = flip === 1 ? spec.spot[0] : 1 - spec.spot[0];
    var bx = PITCH.x + fx * PITCH.w;
    var by = PITCH.y + spec.spot[1] * PITCH.h;
    var pull = p.role === 'GK' ? 0 : 0.28;
    return {
      x: bx + (game.ball.x - bx) * pull,
      y: by + (game.ball.y - by) * pull,
    };
  }

  function moveToward(p, tx, ty, speed, dt) {
    var dx = tx - p.x;
    var dy = ty - p.y;
    var d = Math.hypot(dx, dy);
    if (d < 2) { p.vx = 0; p.vy = 0; return; }
    var step = Math.min(d, speed * dt);
    p.x += (dx / d) * step;
    p.y += (dy / d) * step;
    p.vx = (dx / d) * speed;
    p.vy = (dy / d) * speed;
    p.hx = dx / d;
    p.hy = dy / d;
    p.x = clamp(p.x, PITCH.x - 30, PITCH.x + PITCH.w + 30);
    p.y = clamp(p.y, PITCH.y - 20, PITCH.y + PITCH.h + 20);
  }

  function nearestOpponent(p, game) {
    var best = null;
    var bd = 1e9;
    for (var i = 0; i < game.players.length; i++) {
      var o = game.players[i];
      if (o.side === p.side) continue;
      var d = dist(p, o);
      if (d < bd) { bd = d; best = o; }
    }
    return { opp: best, d: bd };
  }

  // The AI carrier: think, then shoot / pass / dribble.
  function driveCarrier(p, game, dt) {
    p.think -= dt;
    var dir = window.__emberDerby.attackDir(p, game.half);
    var gx = window.__emberDerby.targetGoalX(p, game.half);
    var goalDist = Math.hypot(gx - p.x, midY() - p.y);
    var mark = nearestOpponent(p, game);
    if (p.think <= 0) {
      p.think = TUNE.aiThinkMin + Math.random() * (TUNE.aiThinkMax - TUNE.aiThinkMin);
      var finish = game.diff.finish;
      if (goalDist < TUNE.shootRange && Math.random() < finish + (250 - goalDist) / 500) {
        game.charge = TUNE.chargeTime * (0.55 + Math.random() * 0.45);
        game.shoot(p);
        return;
      }
      if (mark.d < TUNE.passPressure) {
        if (game.pass(p)) return;
      }
    }
    // Dribble at the goal, steering around the nearest marker.
    var tx = gx;
    var ty = midY() + (p.y < midY() ? 60 : -60) * 0.3;
    if (mark.opp && mark.d < 70) {
      var away = Math.atan2(p.y - mark.opp.y, p.x - mark.opp.x);
      tx = p.x + Math.cos(away) * 60 + dir * 40;
      ty = p.y + Math.sin(away) * 60;
    }
    moveToward(p, tx, ty, TUNE.aiSpeed * game.diff.speed, dt);
  }

  // Keeper: hug the line 20 px out, track the ball clamped to the mouth,
  // and claim a slow ball in front of goal, then punt it to the CM.
  function driveKeeper(p, game, dt) {
    var ownGoalX = p.side === 0
      ? (game.half === 1 ? PITCH.x : PITCH.x + PITCH.w)
      : (game.half === 1 ? PITCH.x + PITCH.w : PITCH.x);
    var inward = p.side === 0 ? (game.half === 1 ? 1 : -1) : (game.half === 1 ? -1 : 1);
    var tx = ownGoalX + inward * 20;
    var ty = clamp(game.ball.y, midY() - CFG.GOAL_MOUTH / 2 + 8, midY() + CFG.GOAL_MOUTH / 2 - 8);
    moveToward(p, tx, ty, TUNE.aiSpeed * 1.15, dt);
    var b = game.ball;
    if (b.free && !b.owner && Math.hypot(b.vx, b.vy) < 140
      && Math.abs(b.x - p.x) < 46 && Math.abs(b.y - p.y) < 46) {
      game.giveBall(p);
      var cm = game.players.find(function (q) { return q.side === p.side && q.role === 'CM'; });
      if (cm) {
        var dx = cm.x - p.x;
        var dy = cm.y - p.y;
        var len = Math.hypot(dx, dy) || 1;
        p.hasBall = false;
        game.ball.owner = null;
        game.ball.free = true;
        game.ball.vx = (dx / len) * 480;
        game.ball.vy = (dy / len) * 480;
        game.ball.passTarget = cm;
        game.say(p.name + ' claims it and punts upfield.');
      }
    }
  }

  // One tick of brains for every player. The human-controlled player is
  // moved by input.js instead; `isHuman` marks them so we skip them here.
  function updatePlayers(game, dt, isHuman) {
    var carrier = game.ball.owner;
    var ranked = game.players.slice().sort(function (a, b) {
      return dist(a, game.ball) - dist(b, game.ball);
    });
    var pressers = { 0: ranked.filter(function (p) { return p.side === 0; })[0], 1: ranked.filter(function (p) { return p.side === 1; })[0] };
    var second = { 0: null, 1: null };
    for (var s = 0; s < 2; s++) {
      var list = ranked.filter(function (p) { return p.side === s && p.role !== 'GK'; });
      if (list[1] && Math.random() < game.diff.press) second[s] = list[1];
    }
    for (var i = 0; i < game.players.length; i++) {
      var p = game.players[i];
      if (p.stun > 0) continue;
      if (isHuman(p)) continue;
      if (p.role === 'GK') { driveKeeper(p, game, dt); continue; }
      if (carrier === p) { driveCarrier(p, game, dt); continue; }
      if (carrier && carrier.side !== p.side && (pressers[p.side] === p || second[p.side] === p)) {
        // Press: chase the carrier; the second presser cuts the lane.
        if (second[p.side] === p) {
          var gx = window.__emberDerby.targetGoalX(carrier, game.half);
          moveToward(p, carrier.x + (gx - carrier.x) * 0.25, carrier.y, TUNE.aiSpeed * game.diff.speed, dt);
        } else {
          moveToward(p, carrier.x, carrier.y, TUNE.aiSpeed * game.diff.speed, dt);
        }
        // Close enough to try a tackle.
        if (dist(p, carrier) < TUNE.tackleRange + CFG.PLAYER_R + 4) game.tackle(p);
        continue;
      }
      if (!carrier) {
        // Loose ball: the nearest outfielder goes for it.
        var nearest = ranked.filter(function (q) { return q.side === p.side && q.role !== 'GK'; })[0];
        if (nearest === p) { moveToward(p, game.ball.x, game.ball.y, TUNE.aiSpeed, dt); continue; }
      }
      // Otherwise hold the shape, with the DF shading the ball-goal line.
      var base = homeBase(p, game);
      if (p.role === 'DF' && carrier && carrier.side !== p.side) {
        var ownX = p.side === 0
          ? (game.half === 1 ? PITCH.x : PITCH.x + PITCH.w)
          : (game.half === 1 ? PITCH.x + PITCH.w : PITCH.x);
        base.x = carrier.x + (ownX - carrier.x) * 0.3;
        base.y = carrier.y + (midY() - carrier.y) * 0.3;
      }
      moveToward(p, base.x, base.y, TUNE.aiSpeed * 0.85, dt);
    }
    // Keep players out of each other's space (soft separation).
    for (var a = 0; a < game.players.length; a++) {
      for (var b = a + 1; b < game.players.length; b++) {
        var pa = game.players[a];
        var pb = game.players[b];
        var dx = pb.x - pa.x;
        var dy = pb.y - pa.y;
        var d = Math.hypot(dx, dy);
        var min = CFG.PLAYER_R * 2 - 2;
        if (d > 0.01 && d < min) {
          var push = (min - d) / 2;
          var nx = dx / d;
          var ny = dy / d;
          pa.x -= nx * push; pa.y -= ny * push;
          pb.x += nx * push; pb.y += ny * push;
        }
      }
    }
  }

  window.DERBY_PLAYERS = { updatePlayers: updatePlayers };
})();
