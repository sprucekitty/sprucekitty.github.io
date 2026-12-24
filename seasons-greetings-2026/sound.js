/* Soittorasia, tuuli ja tehosteet: käyttäjän toimittamasta vaihtoehtoisesta prototyypistä, tiedostoton Web Audio -versio. */
(function () {
  'use strict';
  var CFG = window.POSTCARD_CONFIG || {};
  var VOL = CFG.volumes || { music: 0.5, ambience: 0.3, sfx: 0.7 };
  var ctx = null, master = null, musicBus = null, sfxBus = null, ambBus = null;
  var enabled = true, started = false, hidden = false, windOn = false, generation = 0;
  var synthMusic = false, synthAmb = false, noiseBuf = null;
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function ensureCtx() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC(); } catch (e) { return null; }
    master = ctx.createGain(); master.gain.value = enabled ? 1 : 0; master.connect(ctx.destination);
    var conv = ctx.createConvolver(); conv.buffer = impulse(2.8);
    var wet = ctx.createGain(); wet.gain.value = 0.32; conv.connect(wet); wet.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(master); musicBus.connect(conv);
    sfxBus = ctx.createGain(); sfxBus.gain.value = VOL.sfx; sfxBus.connect(master); sfxBus.connect(conv);
    ambBus = ctx.createGain(); ambBus.gain.value = 0; ambBus.connect(master);
    return ctx;
  }
  function impulse(sec) {
    var len = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (var c = 0; c < 2; c++) { var d = buf.getChannelData(c); for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    return buf;
  }
  function noise() {
    if (noiseBuf) return noiseBuf;
    var len = ctx.sampleRate * 2; noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0); for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }
  /* ---------- Soittorasia ---------- */
  function mbNote(t, midi, vel, dur, bus) {
    var f = mtof(midi);
    [[1, 1], [2, 0.32], [3.01, 0.1], [4.2, 0.06]].forEach(function (p, i) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * p[0];
      var a = vel * p[1] * 0.16, d = dur / Math.sqrt(p[0]) / (i ? 1.6 : 1);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(a, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(bus || musicBus);
      o.start(t); o.stop(t + d + 0.05);
    });
  }
  // Alkuperäinen sävelmä, 3/4-tahti. [midi, iskua]
  var MELODY = [
    [76,1],[79,1],[76,1], [72,2],[69,1], [69,1],[72,1],[77,1], [74,3],
    [76,1],[79,1],[84,1], [83,2],[79,1], [81,1],[79,1],[77,1], [74,3],
    [72,1],[76,1],[81,1], [79,2],[76,1], [77,1],[81,1],[84,1], [79,3],
    [77,1],[76,1],[74,1], [71,1],[74,1],[79,1], [76,2],[74,1], [72,3]
  ];
  var CH = { C:[48,52,55], Am:[45,48,52], F:[41,45,48], G:[43,47,50], Em:[40,43,47], Dm:[38,41,45] };
  var PROG = ['C','Am','F','G','C','Em','F','G','Am','Em','F','C','Dm','G','C','C'];
  var SEQ = [], LOOP_BEATS = PROG.length * 3 + 3, BEAT = 60 / 70;
  (function () {
    var b = 0;
    MELODY.forEach(function (n) { SEQ.push({ b: b, m: n[0], v: 0.95, d: 2.6 }); b += n[1]; });
    PROG.forEach(function (name, bar) {
      var c = CH[name];
      [c[0], c[2], c[0] + 12, c[1] + 12, c[0] + 12, c[2]].forEach(function (m, k) { SEQ.push({ b: bar * 3 + k * 0.5, m: m + 12, v: k ? 0.32 : 0.45, d: 1.8 }); });
    });
    SEQ.push({ b: PROG.length * 3, m: 60, v: 0.4, d: 3 }); SEQ.push({ b: PROG.length * 3, m: 67, v: 0.3, d: 3 });
    SEQ.sort(function (a, z) { return a.b - z.b; });
  })();
  var ptr = 0, loopStart = 0;
  function startSynthMusic() {
    if (synthMusic || !ensureCtx()) return;
    synthMusic = true; ptr = 0; loopStart = ctx.currentTime + 0.4;
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setValueAtTime(0.0001, ctx.currentTime);
    musicBus.gain.exponentialRampToValueAtTime(VOL.music, ctx.currentTime + 3);
    setInterval(schedule, 60); schedule();
  }
  function schedule() {
    if (!ctx || ctx.state !== 'running') return;
    var horizon = ctx.currentTime + 0.5;
    while (true) {
      var ev = SEQ[ptr], t = loopStart + ev.b * BEAT;
      if (t > horizon) break;
      if (t >= ctx.currentTime - 0.05) mbNote(t, ev.m, ev.v, ev.d);
      ptr++;
      if (ptr >= SEQ.length) { ptr = 0; loopStart += LOOP_BEATS * BEAT; }
    }
  }
  /* ---------- Tuuli ---------- */
  function startSynthAmbience() {
    if (synthAmb || !ensureCtx()) return;
    synthAmb = true;
    var src = ctx.createBufferSource(); src.buffer = noise(); src.loop = true;
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 0.7;
    var lfo = ctx.createOscillator(), lfoG = ctx.createGain(); lfo.frequency.value = 0.07; lfoG.gain.value = 220;
    lfo.connect(lfoG); lfoG.connect(lp.frequency);
    var g = ctx.createGain(); g.gain.value = 0.11;
    src.connect(lp); lp.connect(g); g.connect(ambBus);
    src.start(); lfo.start();
    ambBus.gain.setValueAtTime(0.0001, ctx.currentTime);
    ambBus.gain.setTargetAtTime(windOn ? VOL.ambience : 0, ctx.currentTime, .35);
  }
  /* ---------- Tehosteet ---------- */
  function noiseBurst(t, type, freq, q, peak, attack, len, endFreq) {
    var n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noise(); f.type = type; f.frequency.setValueAtTime(freq, t); if (q) f.Q.value = q;
    if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, t + len * 0.8);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    n.connect(f); f.connect(g); g.connect(sfxBus); n.start(t, Math.random()); n.stop(t + len + 0.02);
  }
  var SYNTH = {
    open: function () {
      var t0 = ctx.currentTime + 0.02;
      for (var k = 0; k < 16; k++) {
        var t = t0 + k * 0.075 + Math.random() * 0.03, amp = Math.sin((k + 1) / 17 * Math.PI) * 0.5 + 0.15;
        for (var p = 0; p < 3; p++) {
          var o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'triangle'; o.frequency.value = 2400 + Math.random() * 2800;
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05 * amp, t + 0.004);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
          o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.25);
        }
        noiseBurst(t, 'highpass', 6500, 0, 0.12 * amp, 0.002, 0.07);
      }
    },
    page: function () { noiseBurst(ctx.currentTime + 0.01, 'bandpass', 700, 0.9, 0.22, 0.08, 0.4, 2600); },
    flip: function () {
      var t = ctx.currentTime + 0.01;
      noiseBurst(t, 'bandpass', 1800, 1.2, 0.2, 0.03, 0.2);
      var o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = 150;
      og.gain.setValueAtTime(0.0001, t + 0.12); og.gain.exponentialRampToValueAtTime(0.12, t + 0.13); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
      o.connect(og); og.connect(sfxBus); o.start(t + 0.1); o.stop(t + 0.3);
    },
  };
  /* One synthesis context, no files or network required. */
  function syncWind() {
    if (!ctx || !ambBus) return;
    ambBus.gain.cancelScheduledValues(ctx.currentTime);
    ambBus.gain.setTargetAtTime(windOn ? VOL.ambience : 0, ctx.currentTime, .22);
  }
  async function sync() {
    var token = ++generation;
    if (!started || !ctx) return;
    if (!enabled || hidden) {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(0, ctx.currentTime);
      if (ctx.state === 'running') { try { await ctx.suspend(); } catch (_) {} }
      return;
    }
    try { if (ctx.state !== 'running') await ctx.resume(); } catch (_) { return; }
    if (token !== generation || !enabled || hidden) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(1, ctx.currentTime, .1);
    startSynthMusic(); startSynthAmbience(); syncWind();
  }
  window.PostcardSound = {
    begin: function () { started = true; if (enabled && !hidden) ensureCtx(); return sync(); },
    setEnabled: function (on) { enabled = !!on; if (started && enabled) ensureCtx(); return sync(); },
    setHidden: function (on) { hidden = !!on; return sync(); },
    wind: function (on) { windOn = !!on; syncWind(); },
    effect: function (name) { if (enabled && started && !hidden && ctx && ctx.state === 'running' && SYNTH[name]) SYNTH[name](); }
  };
})();
