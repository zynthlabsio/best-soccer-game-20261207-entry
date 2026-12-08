// EMBER DERBY — synthesized sound: WebAudio whistle, kick, save, cheer.
// No audio files, no network: every sound is an oscillator + noise burst.
(function () {
  'use strict';
  var ctx = null;
  var muted = false;

  function ac() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch (e) { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, vol, when) {
    if (muted) return;
    var c = ac();
    if (!c) return;
    var t = c.currentTime + (when || 0);
    var o = c.createOscillator();
    var g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function noise(dur, vol, when, lowpass) {
    if (muted) return;
    var c = ac();
    if (!c) return;
    var t = c.currentTime + (when || 0);
    var len = Math.floor(c.sampleRate * dur);
    var buf = c.createBuffer(1, len, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource();
    src.buffer = buf;
    var g = c.createGain();
    g.gain.setValueAtTime(vol || 0.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    var out = g;
    if (lowpass) {
      var f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lowpass;
      src.connect(f);
      f.connect(g);
    } else {
      src.connect(g);
    }
    g.connect(c.destination);
    src.start(t);
  }

  var sounds = {
    whistle: function () { tone(2100, 0.16, 'square', 0.05); tone(2100, 0.28, 'square', 0.05, 0.2); },
    kick: function () { tone(140, 0.09, 'sine', 0.22); noise(0.06, 0.12, 0, 900); },
    save: function () { tone(520, 0.12, 'triangle', 0.14); tone(780, 0.16, 'triangle', 0.12, 0.08); },
    cheer: function () {
      noise(1.4, 0.2, 0, 1400);
      tone(523, 0.5, 'triangle', 0.05, 0.05);
      tone(659, 0.5, 'triangle', 0.05, 0.15);
      tone(784, 0.7, 'triangle', 0.06, 0.25);
    },
    // Full-time: three blasts, the third held long.
    fulltime: function () {
      tone(2100, 0.14, 'square', 0.05);
      tone(2100, 0.14, 'square', 0.05, 0.18);
      tone(2100, 0.5, 'square', 0.05, 0.36);
    },
    post: function () { tone(1180, 0.18, 'square', 0.06); },
    tackle: function () { noise(0.1, 0.14, 0, 700); },
    click: function () { tone(660, 0.06, 'sine', 0.08); },
  };

  window.DERBY_AUDIO = {
    play: function (name) { if (sounds[name]) sounds[name](); },
    toggleMute: function () {
      muted = !muted;
      return muted;
    },
    isMuted: function () { return muted; },
    unlock: ac,
  };
})();
