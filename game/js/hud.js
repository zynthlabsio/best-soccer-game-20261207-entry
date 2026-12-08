// EMBER DERBY — HUD: the cockpit panels around the pitch (plain DOM).
// Left: cup ladder, match goals, squad. Right: match stats, possession,
// momentum, The Call. Top bar: round, score, clock. Bottom: ticker.
(function () {
  'use strict';

  function el(id) { return document.getElementById(id); }
  function fmtClock(g) {
    if (g.goldenGoal && g.phase === 'playing') return "90:00+";
    var m = Math.floor(g.clockMin);
    var s = Math.floor((g.clockMin - m) * 60);
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function ladderHTML(g) {
    var rows = '';
    var names = ['QF', 'SF', 'F'];
    for (var i = 0; i < 3; i++) {
      var res = g.results[i];
      var label = names[i] + ' · ' + (i === 0 ? 'CINDER' : i === 1 ? 'VOSS' : 'PALE GATE');
      var mark = '';
      if (res) mark = res.won ? ' ✓ ' + res.score[0] + '–' + res.score[1] : ' ✗ ' + res.score[0] + '–' + res.score[1];
      else if (i === g.roundIndex) mark = ' ● LIVE';
      rows += '<div class="ladder-row' + (i === g.roundIndex ? ' live' : '') + '"><span>' + label + '</span><b>' + mark + '</b></div>';
    }
    return rows;
  }

  function goalsHTML(g) {
    var rows = '';
    var defs = [
      ['opener', 'Score the opener'],
      ['lead', 'Lead at the break'],
      ['win', 'Win the tie'],
    ];
    for (var i = 0; i < defs.length; i++) {
      var st = g.goals[defs[i][0]];
      var icon = st === 'done' ? '✓' : st === 'missed' ? '✗' : '○';
      rows += '<div class="goal-row ' + st + '"><span>' + icon + '</span> ' + defs[i][1] + '</div>';
    }
    return rows;
  }

  function squadHTML(g) {
    var rows = '';
    for (var i = 0; i < g.players.length; i++) {
      var p = g.players[i];
      if (p.side !== 0) continue;
      rows += '<div class="squad-row"><span class="dot" style="background:' + p.color + '"></span>' + p.name + ' <em>' + p.role + '</em></div>';
    }
    return rows;
  }

  function statsHTML(g) {
    var s = g.stats;
    function row(label, h, a) {
      return '<div class="stat-row"><b>' + h + '</b><span>' + label + '</span><b>' + a + '</b></div>';
    }
    return row('Shots', s.shots[0], s.shots[1])
      + row('On target', s.onTarget[0], s.onTarget[1])
      + row('Passes', s.passes[0], s.passes[1])
      + row('Saves', s.saves[0], s.saves[1]);
  }

  function theCall(g) {
    if (g.phase === 'title') return 'NEXT: Kick off the ' + g.round.name.toLowerCase() + ' — Harbourlight vs ' + g.round.opp.name + '.';
    if (g.phase === 'champions') return 'NEXT: Champions of the Ember Cup. Lift it, Harbourlight!';
    if (g.phase === 'fulltime') return 'NEXT: ' + (g.roundIndex < 2 ? 'SEMI-FINAL' : 'THE FINAL') + ' — keep the run going.';
    if (g.phase === 'knockedout') return 'NEXT: Run it back — Enter restarts the cup.';
    if (g.phase === 'halftime') return 'NEXT: Second half — ' + (g.home > g.away ? 'protect the lead.' : g.home < g.away ? 'chase the game.' : 'break the deadlock.');
    if (g.goldenGoal) return 'NEXT: Golden goal — the next goal wins the tie.';
    if (g.phase === 'goal') return 'NEXT: ' + (g.lastScorer ? g.lastScorer.name + ' wheels away — ' : '') + g.home + ' – ' + g.away + ' at Pier 9.';
    if (g.home < g.away) return 'NEXT: Chase an equaliser — work it to OKAFOR.';
    if (g.home > g.away) return 'NEXT: Protect the lead — keep the ball, pick the moment.';
    return 'NEXT: Find the opener — IBE pulls the strings.';
  }

  function update(g) {
    el('round-label').textContent = g.round.name
      + (g.goldenGoal && g.phase === 'playing' ? ' · GOLDEN GOAL' : '')
      + ' · EMBER CUP';
    el('score-home').textContent = g.home;
    el('score-away').textContent = g.away;
    el('clock').textContent = fmtClock(g);
    el('opp-label').textContent = g.round.opp.name;
    el('ladder').innerHTML = ladderHTML(g);
    el('match-goals').innerHTML = goalsHTML(g);
    el('squad').innerHTML = squadHTML(g);
    el('match-stats').innerHTML = statsHTML(g);
    var tot = g.stats.poss[0] + g.stats.poss[1];
    var share = tot > 0.5 ? Math.round((g.stats.poss[0] / tot) * 100) : 50;
    el('poss-fill').style.width = share + '%';
    el('poss-label').textContent = 'Possession ' + share + '% – ' + (100 - share) + '%';
    var mom = Math.max(-100, Math.min(100, (share - 50) * 2 + (g.home - g.away) * 12));
    el('momentum-marker').style.left = (50 + mom / 2) + '%';
    el('the-call').textContent = theCall(g);
    el('ticker').textContent = g.commentary.slice(0, 3).join('  ·  ') || '—';
    var btn = el('action-button');
    var label = 'KICK OFF';
    if (g.phase === 'playing') label = g.goldenGoal ? 'GOLDEN GOAL' : 'PLAYING';
    else if (g.phase === 'goal') label = 'GOAL!';
    else if (g.phase === 'halftime') label = 'SECOND HALF';
    else if (g.phase === 'fulltime' || g.phase === 'champions') label = g.roundIndex < 2 && g.phase === 'fulltime' ? 'NEXT ROUND' : 'PLAY AGAIN';
    else if (g.phase === 'knockedout') label = 'RUN IT BACK';
    else if (g.phase === 'paused') label = 'RESUME';
    btn.textContent = label;
    btn.disabled = g.phase === 'playing' || g.phase === 'goal';
    document.body.dataset.phase = g.phase;
  }

  window.DERBY_HUD = { update: update, fmtClock: fmtClock };
})();
