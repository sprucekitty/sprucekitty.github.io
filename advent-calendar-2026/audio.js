/* Joulukalenteri 2026 – synthesized Christmas soundscape (Web Audio API, no audio files needed) */
(function () {
  'use strict';
  let ctx = null, master = null, musicGain = null, musicBus = null, sfxGain = null, sfxBus = null, bonusGain = null, bonusBus = null;
  let enabled = false, musicTimer = null, step = 0, nextBar = 0;
  let paused = false, video = false, generation = 0, secretUntil = 0;
  let bonusMode = false, bonusTimer = null, resumeStarted = null;
  const sources = new Set();
  function track(source, nodes, channel) {
    const entry = { source, channel };
    sources.add(entry);
    source.onended = () => { sources.delete(entry); [source, ...nodes].forEach(n => n.disconnect()); };
  }
  function cancelSources(channel) {
    for (const entry of sources) if (!channel || entry.channel === channel) {
      try { entry.source.stop(); } catch { /* already stopped */ }
    }
  }

  const N = n => 440 * Math.pow(2, (n - 69) / 12); // MIDI -> Hz

  function impulse(c, seconds = 2.4, decay = 2.6) {
    const len = c.sampleRate * seconds, buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return buf;
  }
  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    const context = ctx;
    context.addEventListener("statechange", () => {
      if (ctx !== context) return;
      if (context.state === "running") {
        if (enabled && !paused && !video) wake();
      } else if (enabled && !paused && !video) {
        stopMusic(); stopBonusLoop(); clearEffects();
      }
    });
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    const room = impulse(ctx);
    const channel = gain => {
      const input = ctx.createGain(), bus = ctx.createGain(), reverb = ctx.createConvolver(), wet = ctx.createGain();
      input.gain.value = gain; reverb.buffer = room; wet.gain.value = .32;
      input.connect(bus); input.connect(reverb); reverb.connect(wet); wet.connect(bus); bus.connect(master);
      return [input, bus];
    };
    [musicGain, musicBus] = channel(.55);
    [sfxGain, sfxBus] = channel(.8);
    [bonusGain, bonusBus] = channel(.8);
    musicBus.gain.value = bonusBus.gain.value = 0;
  }
  /* music-box / bell voice */
  function bell(freq, t, dur = 1.6, vol = .18, out = musicGain) {
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), g2 = ctx.createGain();
    o1.type = 'sine'; o2.type = 'sine'; o1.frequency.value = freq; o2.frequency.value = freq * 2.756;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
    g2.gain.setValueAtTime(vol * .35, t); g2.gain.exponentialRampToValueAtTime(.0008, t + dur * .35);
    o1.connect(g); o2.connect(g2); g.connect(out); g2.connect(out);
    track(o1, [g], out); track(o2, [g2], out);
    o1.start(t); o2.start(t); o1.stop(t + dur + .05); o2.stop(t + dur + .05);
  }
  function pad(freqs, t, dur, vol = .035) {
    freqs.forEach(f => {
      [-5, 5].forEach(det => {
        const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
        o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
        lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = .5;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * .35); g.gain.linearRampToValueAtTime(0, t + dur);
        o.connect(lp); lp.connect(g); g.connect(musicGain); track(o, [lp, g], musicGain); o.start(t); o.stop(t + dur + .1);
      });
    });
  }
  function noise(t, dur, vol, type = 'bandpass', f0 = 6000, f1 = 6000, out = sfxGain) {
    const len = Math.ceil(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); f.Q.value = 1.2;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
    src.connect(f); f.connect(g); g.connect(out); track(src, [f, g], out); src.start(t); src.stop(t + dur);
  }
  const sleighBells = (t, vol = .05, out = musicGain) => { for (let i = 0; i < 4; i++) noise(t + i * .06, .12, vol, 'highpass', 7000, 9000, out); };

  /* Ambient loop: gentle Cmaj7 – Am7 – Fmaj7 – G6 music-box arpeggios */
  const CHORDS = [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 64]];
  const PATTERN = [0, 2, 1, 3, 2, 1, 3, 2];
  const BEAT = .42;
  function schedule() {
    musicTimer = null;
    if (!enabled || !ctx || paused || video || bonusMode || ctx.state !== 'running') return;
    try {
      if (nextBar < ctx.currentTime) nextBar = ctx.currentTime + .08;
      const t0 = nextBar;
      const bar = Math.floor(step / 8) % 4, chord = CHORDS[bar];
      for (let i = 0; i < 8; i++) {
        const n = chord[PATTERN[i]] + 12 + (i === 7 && bar % 2 ? 12 : 0);
        bell(N(n), t0 + i * BEAT, 1.8, i === 0 ? .14 : .09);
      }
      pad(chord.slice(0, 3).map(n => N(n - 12)), t0, BEAT * 8 + .4);
      bell(N(chord[0] - 12), t0, 2.4, .08);
      if (bar === 3) sleighBells(t0 + BEAT * 6, .03);
      step += 8;
      nextBar += BEAT * 8;
      musicTimer = setTimeout(schedule, Math.max(0, (nextBar - ctx.currentTime - .14) * 1000));
    } catch {
      cancelSources(musicGain);
      nextBar = ctx.currentTime + .08;
      // Recover a failed bar instead of leaving a stale timer ID.
      if (enabled && !paused && !video && !bonusMode && ctx.state === 'running') musicTimer = setTimeout(schedule, 250);
    }
  }
  function setBus(bus, value) {
    if (!ctx || !bus) return;
    bus.gain.cancelScheduledValues(ctx.currentTime);
    bus.gain.setValueAtTime(value, ctx.currentTime);
  }
  function startMusic() {
    if (!ctx || paused || video || bonusMode || musicTimer !== null) return;
    nextBar = ctx.currentTime + .08;
    setBus(musicBus, 1);
    musicGain.gain.cancelScheduledValues(ctx.currentTime);
    musicGain.gain.setValueAtTime(0, ctx.currentTime);
    musicGain.gain.setTargetAtTime(.55, ctx.currentTime, .8);
    schedule();
  }
  function stopMusic() {
    clearTimeout(musicTimer); musicTimer = null;
    setBus(musicBus, 0);
    if (ctx) cancelSources(musicGain);
  }

  const SFX = {
    open() { // whoosh + rising sparkle chime
      const t = ctx.currentTime + .01;
      noise(t, .55, .22, 'bandpass', 500, 4000);
      [72, 76, 79, 84, 88].forEach((n, i) => bell(N(n), t + .18 + i * .07, 1.2, .12, sfxGain));
      sleighBells(t + .1, .06, sfxGain);
    },
    view() { const t = ctx.currentTime + .01; bell(N(79), t, .9, .1, sfxGain); bell(N(84), t + .08, 1, .08, sfxGain); },
    tick() { const t = ctx.currentTime + .005; bell(N(96), t, .25, .035, sfxGain); },
    toggle() { const t = ctx.currentTime + .01; bell(N(76), t, .6, .1, sfxGain); bell(N(83), t + .09, .8, .1, sfxGain); },
    secret() { // Jingle Bells (traditional, public domain) on bells + sparkle
      const t = ctx.currentTime + .05, q = .26;
      const mel = [[64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2], [64, 1], [67, 1], [60, 1.5], [62, .5], [64, 4],
        [65, 1], [65, 1], [65, 1.5], [65, .5], [65, 1], [64, 1], [64, 1], [64, .5], [64, .5], [67, 1], [67, 1], [65, 1], [62, 1], [60, 4]];
      let x = 0;
      mel.forEach(([n, d]) => { bell(N(n + 12), t + x * q, Math.max(.6, d * q * 2), .16, bonusGain); bell(N(n), t + x * q, Math.max(.6, d * q * 2), .06, bonusGain); x += d; });
      secretUntil = t + x * q + 3.2;
      for (let i = 0; i < x; i += 2) sleighBells(t + i * q, .04, bonusGain);
      [60, 64, 67, 72].forEach((n, i) => bell(N(n), t + x * q + i * .05, 3, .1, bonusGain));
    }
  };

  function fadeMaster(value) {
    if (!ctx) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(value, ctx.currentTime, .035);
  }
  function clearEffects() {
    if (ctx) cancelSources(sfxGain);
  }
  function stopBonusLoop() {
    clearTimeout(bonusTimer); bonusTimer = null;
    setBus(bonusBus, 0);
    if (ctx) cancelSources(bonusGain);
    secretUntil = 0;
  }
  function bonusLoop() {
    bonusTimer = null;
    if (!bonusMode || !enabled || !ctx || paused || video || ctx.state !== 'running') return;
    try {
      setBus(bonusBus, 1);
      if (secretUntil <= ctx.currentTime) SFX.secret();
      bonusTimer = setTimeout(bonusLoop, Math.max(100, (secretUntil - ctx.currentTime) * 1000));
    } catch {
      stopBonusLoop();
      if (bonusMode && enabled && !paused && !video) bonusTimer = setTimeout(bonusLoop, 500);
    }
  }
  function ready() {
    resumeStarted = null;
    if (!enabled || paused || video || ctx?.state !== 'running') return;
    fadeMaster(.9);
    setBus(sfxBus, 1);
    if (bonusMode) {
      stopMusic();
      if (bonusTimer === null) bonusLoop();
    } else {
      stopBonusLoop();
      startMusic();
    }
  }
  async function wake() {
    if (!ctx || !enabled || paused || video) return;
    const context = ctx;
    if (context.state === 'running') { ready(); return; }
    const token = ++generation;
    if (resumeStarted === null) resumeStarted = performance.now();
    try {
      await context.resume();
      if (token !== generation || ctx !== context) return;
      ready();
    } catch {
      // Retry on a subsequent user interaction; a stuck context can be replaced there.
    }
  }
  function discardContext() {
    const old = ctx;
    ++generation;
    clearTimeout(musicTimer); musicTimer = null;
    stopBonusLoop();
    cancelSources();
    sources.clear(); secretUntil = 0; resumeStarted = null;
    ctx = master = musicGain = musicBus = sfxGain = sfxBus = bonusGain = bonusBus = null;
    if (old && old.state !== 'closed') old.close().catch(() => {});
  }
  function silence() {
    ++generation; resumeStarted = null;
    stopBonusLoop(); stopMusic(); fadeMaster(0); clearEffects();
    setBus(sfxBus, 0);
  }
  window.XmasAudio = {
    get running() { return ctx?.state === 'running' && (video || (bonusMode ? bonusTimer !== null : musicTimer !== null)); },
    setEnabled(on) {
      if (!on) { enabled = false; silence(); return false; }
      // A stalled resume on iOS may need a fresh context on the next gesture.
      if (ctx && (ctx.state === 'closed' || (ctx.state !== 'running' && resumeStarted !== null && performance.now() - resumeStarted > 1500))) discardContext();
      try { init(); } catch { discardContext(); return false; }
      if (!ctx) return false;
      enabled = true; if (!paused && !video) wake(); return true;
    },
    play(name) {
      if (!enabled || !ctx || paused || video || ctx.state !== 'running' || name === 'secret' || !SFX[name]) return;
      try { SFX[name](); } catch { /* optional audio */ }
    },
    clearEffects,
    setBonus(on) {
      if (bonusMode === !!on) return;
      bonusMode = !!on;
      stopBonusLoop(); stopMusic(); clearEffects();
      // One music mode only. No ambient notes or wet reverb under Jingle Bells.
      if (enabled && !paused && !video) wake();
    },
    setVideo(on) {
      if (video === !!on) return;
      video = !!on;
      if (video) silence(); else if (enabled && !paused) wake();
    },
    suspend() {
      paused = true; silence();
      if (ctx) { const token = generation; setTimeout(() => { if (token === generation && paused) ctx.suspend().catch(() => {}); }, 180); }
    },
    resume() { paused = false; if (ctx && enabled && !video) wake(); }
  };
})();
