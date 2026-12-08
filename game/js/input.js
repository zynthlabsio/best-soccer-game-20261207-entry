// EMBER DERBY — keyboard + mouse input for the human side.
// WASD/arrows move the gold-ringed player (auto-switches to whoever is
// nearest the ball), Space hold = charge a shot, release = shoot,
// X/J = pass (or tackle while defending), Shift = sprint, Enter = the
// phase's main action, P = pause, M = mute.
(function () {
  'use strict';
  // Lazy proxies (see players.js): classic scripts run before the module
  // bootstrap sets window.DERBY_CONFIG.
  var CFG = new Proxy({}, { get: function (t, k) { return window.DERBY_CONFIG[k]; } });
  var TUNE = new Proxy({}, { get: function (t, k) { return window.DERBY_CONFIG.TUNE[k]; } });

  var keys = {};
  var game = null;
  var onAction = null;

  function isHuman(p) { return game && game.activeHome === p; }

  function nearestHomeToBall() {
    var best = null;
    var bd = 1e9;
    for (var i = 0; i < game.players.length; i++) {
      var p = game.players[i];
      if (p.side !== 0 || p.role === 'GK' || p.stun > 0) continue;
      var d = Math.hypot(p.x - game.ball.x, p.y - game.ball.y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  function switchActive() {
    if (!game || game.phase !== 'playing') return;
    if (game.ball.owner && game.ball.owner.side === 0) {
      game.activeHome = game.ball.owner;
      return;
    }
    var near = nearestHomeToBall();
    if (near && near !== game.activeHome) game.activeHome = near;
  }

  function moveActive(dt) {
    var p = game.activeHome;
    if (!p || p.stun > 0) return;
    var dx = 0;
    var dy = 0;
    if (keys.ArrowLeft || keys.KeyA) dx -= 1;
    if (keys.ArrowRight || keys.KeyD) dx += 1;
    if (keys.ArrowUp || keys.KeyW) dy -= 1;
    if (keys.ArrowDown || keys.KeyS) dy += 1;
    if (dx === 0 && dy === 0) { p.vx = 0; p.vy = 0; return; }
    var len = Math.hypot(dx, dy);
    var speed = TUNE.playerSpeed * ((keys.ShiftLeft || keys.ShiftRight) ? TUNE.sprintMul : 1);
    p.x += (dx / len) * speed * dt;
    p.y += (dy / len) * speed * dt;
    p.vx = (dx / len) * speed;
    p.vy = (dy / len) * speed;
    p.hx = dx / len;
    p.hy = dy / len;
    p.x = Math.max(CFG.PITCH.x - 30, Math.min(CFG.PITCH.x + CFG.PITCH.w + 30, p.x));
    p.y = Math.max(CFG.PITCH.y - 20, Math.min(CFG.PITCH.y + CFG.PITCH.h + 20, p.y));
  }

  function primaryAction() {
    if (!game) return;
    if (onAction) onAction(game.phase);
  }

  function onKeyDown(e) {
    if (e.code === 'Space') e.preventDefault();
    keys[e.code] = true;
    if (!game) return;
    if (e.code === 'KeyM') {
      var muted = window.DERBY_AUDIO.toggleMute();
      game.say(muted ? 'Sound off.' : 'Sound on.');
      return;
    }
    if (e.code === 'KeyP') {
      if (game.phase === 'playing') { game.phase = 'paused'; game.say('Paused — P to resume.'); }
      else if (game.phase === 'paused') { game.phase = 'playing'; game.say('Back underway.'); }
      return;
    }
    if (e.code === 'Enter') { primaryAction(); return; }
    if (game.phase !== 'playing') return;
    if (e.code === 'Space') {
      // The ball carrier is always the player you control: if a home
      // team-mate has the ball, control passes to them for the shot.
      if (game.ball.owner && game.ball.owner.side === 0) {
        game.activeHome = game.ball.owner;
      }
      if (game.ball.owner === game.activeHome) {
        game.charging = true;
        game.charge = 0;
      }
    }
    if (e.code === 'KeyX' || e.code === 'KeyJ') {
      var carrier = game.ball.owner;
      if (carrier === game.activeHome) game.pass(game.activeHome);
      else game.tackle(game.activeHome);
    }
  }

  function onKeyUp(e) {
    keys[e.code] = false;
    if (!game) return;
    if (e.code === 'Space' && game.charging) {
      game.charging = false;
      if (game.ball.owner === game.activeHome) {
        game.shoot(game.activeHome);
        window.DERBY_AUDIO.play('kick');
      }
      game.charge = 0;
    }
  }

  window.DERBY_INPUT = {
    bind: function (g, action) {
      game = g;
      onAction = action;
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      var btn = document.getElementById('action-button');
      if (btn) btn.addEventListener('click', primaryAction);
    },
    isHuman: isHuman,
    tick: function (dt) {
      if (!game) return;
      if (game.phase === 'playing') {
        switchActive();
        moveActive(dt);
        if (game.charging && game.ball.owner === game.activeHome) {
          game.charge = Math.min(TUNE.chargeTime, game.charge + dt);
        }
      }
    },
  };
})();
