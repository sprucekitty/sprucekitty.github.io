/* Joulukalenteri 2026 – synthesized Christmas soundscape (Web Audio API, no audio files needed) */
(function () {
  'use strict';
  let ctx = null, master = null, musicGain = null, sfxGain = null, reverb = null;
  let enabled = false, musicTimer = null, step = 0, nextBar = 0;
  let paused = false, video = false, generation = 0, secretUntil = 0;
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
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    reverb = ctx.createConvolver(); reverb.buffer = impulse(ctx);
    const wet = ctx.createGain(); wet.gain.value = .32; reverb.connect(wet); wet.connect(master);
    musicGain = ctx.createGain(); musicGain.gain.value = 0; musicGain.connect(master); musicGain.connect(reverb);
    sfxGain = ctx.createGain(); sfxGain.gain.value = .8; sfxGain.connect(master); sfxGain.connect(reverb);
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
    if (!enabled || !ctx || paused || video) return;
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
  }
  function startMusic() {
    if (!ctx || paused || video || musicTimer !== null) return;
    nextBar = ctx.currentTime + .08;
    musicGain.gain.cancelScheduledValues(ctx.currentTime);
    musicGain.gain.setTargetAtTime(secretUntil > ctx.currentTime ? .10 : .55, ctx.currentTime, .8);
    if (secretUntil > ctx.currentTime) musicGain.gain.setTargetAtTime(.55, secretUntil, .8);
    schedule();
  }
  function stopMusic() {
    clearTimeout(musicTimer); musicTimer = null;
    if (ctx) { musicGain.gain.cancelScheduledValues(ctx.currentTime); musicGain.gain.setTargetAtTime(0, ctx.currentTime, .25);
      const end = ctx.currentTime + .8;
      for (const entry of sources) if (entry.channel === musicGain) { try { entry.source.stop(end); } catch {} }
    }
  }

  const SFX = {
    open() { // whoosh + rising sparkle chime
      const t = ctx.currentTime + .01;
      noise(t, .55, .22, 'bandpass', 500, 4000);
      [72, 76, 79, 84, 88].forEach((n, i) => bell(N(n), t + .18 + i * .07, 1.2, .12, sfxGain));
      sleighBells(t + .1, .06, sfxGain);
    },
    view() { const t = ctx.currentTime + .01; bell(N(79), t, .9, .1, sfxGain); bell(N(84), t + .08, 1, .08, sfxGain); },
    locked() {
      const t = ctx.currentTime + .01, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'square'; o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(110, t + .18);
      g.gain.setValueAtTime(.07, t); g.gain.exponentialRampToValueAtTime(.001, t + .22);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1200;
      o.connect(lp); lp.connect(g); g.connect(sfxGain); track(o, [lp, g], sfxGain); o.start(t); o.stop(t + .25);
      const t2 = t + .13, o2 = ctx.createOscillator(), g2 = ctx.createGain(), lp2 = ctx.createBiquadFilter();
      o2.type = 'square'; o2.frequency.value = 98; lp2.type = 'lowpass'; lp2.frequency.value = 1200;
      g2.gain.setValueAtTime(.05, t2); g2.gain.exponentialRampToValueAtTime(.001, t2 + .18);
      o2.connect(lp2); lp2.connect(g2); g2.connect(sfxGain); track(o2, [lp2, g2], sfxGain); o2.start(t2); o2.stop(t2 + .2);
    },
    tick() { const t = ctx.currentTime + .005; bell(N(96), t, .25, .035, sfxGain); },
    toggle() { const t = ctx.currentTime + .01; bell(N(76), t, .6, .1, sfxGain); bell(N(83), t + .09, .8, .1, sfxGain); },
    secret() { // Jingle Bells (traditional, public domain) on bells + sparkle
      const t = ctx.currentTime + .05, q = .26;
      const mel = [[64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2], [64, 1], [67, 1], [60, 1.5], [62, .5], [64, 4],
        [65, 1], [65, 1], [65, 1.5], [65, .5], [65, 1], [64, 1], [64, 1], [64, .5], [64, .5], [67, 1], [67, 1], [65, 1], [62, 1], [60, 4]];
      let x = 0;
      mel.forEach(([n, d]) => { bell(N(n + 12), t + x * q, Math.max(.6, d * q * 2), .16, sfxGain); bell(N(n), t + x * q, Math.max(.6, d * q * 2), .06, sfxGain); x += d; });
      secretUntil = t + x * q + 3.2;
      musicGain.gain.cancelScheduledValues(t);
      musicGain.gain.setTargetAtTime(.10, t, .12);
      musicGain.gain.setTargetAtTime(.55, secretUntil, .8);
      for (let i = 0; i < x; i += 2) sleighBells(t + i * q, .04, sfxGain);
      [60, 64, 67, 72].forEach((n, i) => bell(N(n), t + x * q + i * .05, 3, .1, sfxGain));
    }
  };

  function fadeMaster(value) {
    if (!ctx) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(value, ctx.currentTime, .035);
  }
  function clearEffects() {
    if (!ctx) return;
    cancelSources(sfxGain);
    if (secretUntil > ctx.currentTime && !paused && !video && enabled) {
      musicGain.gain.cancelScheduledValues(ctx.currentTime);
      musicGain.gain.setTargetAtTime(.55, ctx.currentTime, .25);
    }
    secretUntil = 0;
  }
  async function wake() {
    const token = ++generation;
    try {
      await ctx.resume();
      if (token !== generation || !enabled || paused || video || ctx.state !== 'running') return;
      if (musicTimer === null) cancelSources(musicGain);
      fadeMaster(.9); startMusic();
    } catch { /* Optional audio: retry on the next user gesture. */ }
  }
  function silence() {
    ++generation;
    stopMusic(); fadeMaster(0); clearEffects();
    // Remove already scheduled notes before a rapid restart.
    if (ctx) for (const entry of sources) if (entry.channel === musicGain) { try { entry.source.stop(ctx.currentTime + .18); } catch {} }
  }
  window.XmasAudio = {
    get enabled() { return enabled; },
    get running() { return ctx?.state === 'running'; },
    setEnabled(on) {
      if (!on) { enabled = false; silence(); return false; }
      try { init(); } catch { return false; }
      if (!ctx) return false;
      enabled = true; if (!paused && !video) wake(); return true;
    },
    play(name) {
      if (!enabled || !ctx || paused || video || !SFX[name]) return;
      if (name === 'secret' && secretUntil > ctx.currentTime) return;
      try { SFX[name](); } catch { /* optional audio */ }
    },
    clearEffects,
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
