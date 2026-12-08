// EMBER DERBY — canvas renderer: pitch, stadium dressing, players, ball.
// v2 fixes from sweep #225: the ball is big (Ø 20 px) with a dark outline
// and a soft shadow so it reads at thumbnail scale; name labels never
// stack (only the closest-to-ball label shows in a crowd); the goal
// celebration is confetti + a banner only — the pitch is never dimmed;
// the stands carry a deterministic crowd around the pitch.
(function () {
  'use strict';
  var CFG = new Proxy({}, { get: function (t, k) { return window.DERBY_CONFIG[k]; } });
  var PITCH = new Proxy({}, { get: function (t, k) { return window.DERBY_CONFIG.PITCH[k]; } });

  // Deterministic pseudo-random for the crowd (same stands every load).
  function mulberry32(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  var crowd = [];
  (function buildCrowd() {
    var rnd = mulberry32(20261207);
    var palette = ['#ffd166', '#ff9a3c', '#f4efe4', '#19c2b8', '#b388ff', '#ff7a45', '#e8e2d2', '#7fb3a8'];
    function band(x0, y0, x1, y1) {
      for (var x = x0; x < x1; x += 7) {
        for (var y = y0; y < y1; y += 8) {
          if (rnd() < 0.62) crowd.push({ x: x + rnd() * 4, y: y + rnd() * 4, c: palette[(rnd() * palette.length) | 0], r: 1.6 + rnd() * 1.4 });
        }
      }
    }
    band(8, 6, 872, 38); // top stand
    band(8, 522, 872, 554); // bottom stand
    band(8, 42, 40, 518); // left stand
    band(840, 42, 872, 518); // right stand
  })();

  function midY() { return PITCH.y + PITCH.h / 2; }

  function drawPitch(ctx) {
    // Grass: alternating mow stripes.
    for (var i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#2e7d5b' : '#27714f';
      ctx.fillRect(PITCH.x + (i * PITCH.w) / 10, PITCH.y, PITCH.w / 10 + 1, PITCH.h);
    }
    // Stands: dark surround + crowd dots.
    ctx.fillStyle = '#0a1518';
    ctx.fillRect(0, 0, 880, PITCH.y - 4);
    ctx.fillRect(0, PITCH.y + PITCH.h + 4, 880, 560 - PITCH.y - PITCH.h - 4);
    ctx.fillRect(0, PITCH.y, PITCH.x - 4, PITCH.h);
    ctx.fillRect(PITCH.x + PITCH.w + 4, PITCH.y, 880 - PITCH.x - PITCH.w - 4, PITCH.h);
    for (var c = 0; c < crowd.length; c++) {
      ctx.fillStyle = crowd[c].c;
      ctx.beginPath();
      ctx.arc(crowd[c].x, crowd[c].y, crowd[c].r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Chalk.
    ctx.strokeStyle = 'rgba(244,239,228,0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.w / 2, midY(), 62, 0, Math.PI * 2);
    ctx.stroke();
    // Penalty boxes.
    ctx.strokeRect(PITCH.x, midY() - 118, 92, 236);
    ctx.strokeRect(PITCH.x + PITCH.w - 92, midY() - 118, 92, 236);
    ctx.strokeRect(PITCH.x, midY() - 62, 34, 124);
    ctx.strokeRect(PITCH.x + PITCH.w - 34, midY() - 62, 34, 124);
    // Goals + nets.
    drawGoal(ctx, PITCH.x, -1);
    drawGoal(ctx, PITCH.x + PITCH.w, 1);
    // Corner arcs.
    ctx.beginPath();
    ctx.arc(PITCH.x, PITCH.y, 10, 0, Math.PI / 2);
    ctx.arc(PITCH.x + PITCH.w, PITCH.y, 10, Math.PI / 2, Math.PI);
    ctx.arc(PITCH.x + PITCH.w, PITCH.y + PITCH.h, 10, Math.PI, Math.PI * 1.5);
    ctx.arc(PITCH.x, PITCH.y + PITCH.h, 10, Math.PI * 1.5, Math.PI * 2);
    ctx.stroke();
  }

  function drawGoal(ctx, gx, dir) {
    var top = midY() - CFG.GOAL_MOUTH / 2;
    var depth = CFG.GOAL_DEPTH;
    ctx.fillStyle = 'rgba(244,239,228,0.16)';
    ctx.fillRect(dir < 0 ? gx - depth : gx, top, depth, CFG.GOAL_MOUTH);
    ctx.strokeStyle = '#f4efe4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(gx, top);
    ctx.lineTo(gx + dir * depth, top);
    ctx.lineTo(gx + dir * depth, top + CFG.GOAL_MOUTH);
    ctx.lineTo(gx, top + CFG.GOAL_MOUTH);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(244,239,228,0.35)';
    ctx.lineWidth = 1;
    for (var y = top + 12; y < top + CFG.GOAL_MOUTH; y += 12) {
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx + dir * depth, y);
      ctx.stroke();
    }
    for (var x = 6; x < depth; x += 8) {
      ctx.beginPath();
      ctx.moveTo(gx + dir * x, top);
      ctx.lineTo(gx + dir * x, top + CFG.GOAL_MOUTH);
      ctx.stroke();
    }
  }

  function drawPlayer(ctx, p, game) {
    var active = game.activeHome === p && p.side === 0;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + CFG.PLAYER_R + 3, CFG.PLAYER_R, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Disc.
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, CFG.PLAYER_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = p.dark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Gold ring on the human-controlled player.
    if (active) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, CFG.PLAYER_R + 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Ball carrier gets a small ember dot.
    if (p.hasBall) {
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // v2: labels never stack — in a crowd only the player nearest the ball
  // (and the carrier) keeps a visible name; others show a bare disc.
  function drawLabels(ctx, game) {
    var order = game.players.slice().sort(function (a, b) {
      return Math.hypot(a.x - game.ball.x, a.y - game.ball.y)
        - Math.hypot(b.x - game.ball.x, b.y - game.ball.y);
    });
    var shown = [];
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (var i = 0; i < order.length; i++) {
      var p = order[i];
      var crowded = false;
      for (var j = 0; j < shown.length; j++) {
        if (Math.hypot(p.x - shown[j].x, p.y - shown[j].y) < 34) { crowded = true; break; }
      }
      if (crowded && !p.hasBall) continue;
      var ly = p.y - CFG.PLAYER_R - 6 + (p.labelDy || 0);
      if (ly < PITCH.y + 8) ly = p.y + CFG.PLAYER_R + 16;
      // v2: a label box must never cover the ball — skip any label whose
      // box would overlap the ball disc (the ball is the shot's subject).
      var boxW = ctx.measureText(p.name).width + 8;
      var boxX = p.x - boxW / 2;
      var boxY = ly - 9;
      var bx = Math.max(boxX, Math.min(game.ball.x, boxX + boxW));
      var by = Math.max(boxY, Math.min(game.ball.y, boxY + 13));
      if (Math.hypot(bx - game.ball.x, by - game.ball.y) < CFG.BALL_R + 2 && !p.hasBall) continue;
      shown.push(p);
      ctx.fillStyle = 'rgba(13,27,30,0.75)';
      var w = boxW;
      ctx.fillRect(p.x - w / 2, ly - 9, w, 13);
      ctx.fillStyle = '#f4efe4';
      ctx.fillText(p.name, p.x, ly + 2);
    }
  }

  function drawBall(ctx, game) {
    var b = game.ball;
    // Soft shadow + faint ring so the ball reads against any grass stripe.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + CFG.BALL_R + 2, CFG.BALL_R * 0.9, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(13,27,30,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(b.x, b.y, CFG.BALL_R + 3, 0, Math.PI * 2);
    ctx.stroke();
    // v2: big white ball (Ø 20 px) with a dark outline and a pentagon dot.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, b.y, CFG.BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0d1b1e';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#0d1b1e';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawConfetti(ctx, game) {
    if (!game.confetti) return;
    for (var i = 0; i < game.confetti.length; i++) {
      var pt = game.confetti[i];
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.fillStyle = pt.c;
      ctx.fillRect(-pt.s / 2, -pt.s / 4, pt.s, pt.s / 2);
      ctx.restore();
    }
  }

  function banner(ctx, text, sub, color) {
    ctx.font = 'bold 30px system-ui, sans-serif';
    var w = ctx.measureText(text).width + 48;
    if (sub) {
      ctx.font = '12px system-ui, sans-serif';
      w = Math.max(w, ctx.measureText(sub).width + 48);
      ctx.font = 'bold 30px system-ui, sans-serif';
    }
    var x = (880 - w) / 2;
    ctx.fillStyle = 'rgba(13,27,30,0.92)';
    ctx.beginPath();
    ctx.roundRect(x, 10, w, 52, 10);
    ctx.fill();
    ctx.strokeStyle = color || '#ffd166';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = color || '#ffd166';
    ctx.textAlign = 'center';
    ctx.fillText(text, 440, 34);
    if (sub) {
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillStyle = '#f4efe4';
      ctx.fillText(sub, 440, 53);
    }
  }

  function card(ctx, lines, accent) {
    ctx.font = 'bold 26px system-ui, sans-serif';
    var w = 460;
    var h = 40 + lines.length * 30;
    var x = (880 - w) / 2;
    var y = (560 - h) / 2 - 20;
    ctx.fillStyle = 'rgba(13,27,30,0.9)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = accent || '#ffd166';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = accent || '#ffd166';
    ctx.fillText(lines[0], 440, y + 36);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#f4efe4';
    for (var i = 1; i < lines.length; i++) ctx.fillText(lines[i], 440, y + 36 + i * 30);
  }

  function render(ctx, game) {
    ctx.clearRect(0, 0, 880, 560);
    drawPitch(ctx);
    for (var i = 0; i < game.players.length; i++) drawPlayer(ctx, game.players[i], game);
    drawBall(ctx, game);
    drawLabels(ctx, game);
    drawConfetti(ctx, game);
    // Charge bar above the active player while winding up a shot.
    if (game.charging && game.ball.owner === game.activeHome && game.phase === 'playing') {
      var p = game.activeHome;
      var frac = Math.min(1, game.charge / CFG.TUNE.chargeTime);
      ctx.fillStyle = 'rgba(13,27,30,0.8)';
      ctx.fillRect(p.x - 26, p.y - CFG.PLAYER_R - 26, 52, 7);
      ctx.fillStyle = frac > 0.85 ? '#ff9a3c' : '#ffd166';
      ctx.fillRect(p.x - 25, p.y - CFG.PLAYER_R - 25, 50 * frac, 5);
    }
    if (game.phase === 'title') {
      banner(ctx, 'EMBER DERBY',
        'Harbourlight vs ' + game.round.opp.name + ' — ' + game.round.name + ' · Press Enter to kick off');
    } else if (game.phase === 'goal') {
      // v2: celebrate WITHOUT dimming the pitch — banner + confetti only.
      var s = game.lastScorer ? game.lastScorer.name : '';
      banner(ctx, 'GOAL!', Math.floor(game.clockMin) + "' · " + s + ' · ' + game.home + ' – ' + game.away, '#ff9a3c');
    } else if (game.phase === 'halftime') {
      card(ctx, ['HALF-TIME', 'Harbourlight ' + game.home + ' – ' + game.away + ' ' + game.round.opp.short, 'Press Enter for the second half'], '#19c2b8');
    } else if (game.phase === 'fulltime') {
      card(ctx, ['FULL-TIME', 'Harbourlight ' + game.home + ' – ' + game.away + ' ' + game.round.opp.short, 'Through to the ' + (game.roundIndex < 2 ? 'semi-final' : 'final') + '! Press Enter'], '#ffd166');
    } else if (game.phase === 'knockedout') {
      card(ctx, ['KNOCKED OUT', 'Harbourlight ' + game.home + ' – ' + game.away + ' ' + game.round.opp.short, 'Press Enter to run it back'], '#ff7a45');
    } else if (game.phase === 'champions') {
      card(ctx, ['CHAMPIONS!', 'Harbourlight lift the Ember Cup', '3 – 0 on aggregate joy · Press Enter to play again'], '#ffd166');
    } else if (game.phase === 'paused') {
      banner(ctx, 'PAUSED', 'P to resume', '#f4efe4');
    }
  }

  window.DERBY_RENDER = { render: render };
})();
