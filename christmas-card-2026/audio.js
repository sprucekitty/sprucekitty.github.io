/* Joulu 2026 – alkuperäiset v5.1.7:n melodiat, erilliset äänikanavat.
 * Jingle Bells ja ambient-musiikki eivät soi samaan aikaan.
 */
(() => {
  'use strict';
  let ctx = null, master = null, musicGain = null, jingleGain = null;
  let musicOutput = null, jingleOutput = null;
  let enabled = false, paused = false, musicTimer = null, jingleTimer = null;
  let step = 0, nextBar = 0, jingleActive = false, nextJingle = 0;
  let desiredMode = 'ambient';
  let generation = 0, resumeStarted = null;
  const sources = new Set();

  const N = n => 440 * Math.pow(2, (n - 69) / 12);
  const canPlay = () => enabled && !paused && ctx?.state === 'running';

  function track(source, nodes, channel) {
    const entry = { source, channel };
    sources.add(entry);
    source.onended = () => {
      sources.delete(entry);
      [source, ...nodes].forEach(n => { try { n.disconnect(); } catch {} });
    };
  }
  function cancelSources(channel) {
    for (const entry of sources) {
      if (entry.channel === channel) {
        try { entry.source.stop(); } catch {}
      }
    }
  }
  function impulse(c, seconds = 2.4, decay = 2.6) {
    const len = Math.ceil(c.sampleRate * seconds);
    const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }
  // Kummallakin kanavalla on oma kaiku. Portti sulkee sekä suoran että
  // kaiutetun signaalin; pelkän sisääntulon mutettaminen jättäisi kaiun soimaan.
  function makeBus(volume, response) {
    const input = ctx.createGain(), output = ctx.createGain();
    const reverb = ctx.createConvolver(), wet = ctx.createGain();
    input.gain.value = volume; output.gain.value = 0;
    reverb.buffer = response; wet.gain.value = .32;
    input.connect(output); input.connect(reverb);
    reverb.connect(wet); wet.connect(output); output.connect(master);
    return {input,output};
  }
  function setGate(bus, value) {
    if (!ctx || !bus) return;
    const now = ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(value,now);
  }
  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const context = ctx;
    master = ctx.createGain(); master.gain.value = .9; master.connect(ctx.destination);
    const response = impulse(ctx);
    const ambient = makeBus(.55,response), intro = makeBus(.8,response);
    musicGain = ambient.input; musicOutput = ambient.output;
    jingleGain = intro.input; jingleOutput = intro.output;
    context.addEventListener('statechange',()=>{
      if (ctx !== context) return;
      if (context.state === 'running') ready();
      else stopAll();
    });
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
  function noise(t, dur, vol, type = 'bandpass', f0 = 6000, f1 = 6000, out = jingleGain) {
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
    if (!canPlay() || jingleActive || desiredMode !== 'ambient') return;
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
      if (canPlay() && !jingleActive && desiredMode === 'ambient') musicTimer = setTimeout(schedule, 250);
    }
  }

  function stopMusic() {
    clearTimeout(musicTimer); musicTimer = null;
    setGate(musicOutput,0);
    cancelSources(musicGain);
  }
  function stopJingle() {
    clearTimeout(jingleTimer); jingleTimer = null;
    setGate(jingleOutput,0);
    cancelSources(jingleGain);
    jingleActive = false; nextJingle = 0;
  }
  function stopAll() { stopMusic(); stopJingle(); }
  function startMusic() {
    if (!canPlay() || desiredMode !== 'ambient' || jingleActive || musicTimer !== null) return;
    setGate(jingleOutput,0);
    setGate(musicOutput,1);
    nextBar = ctx.currentTime + .08;
    schedule();
  }
  // Schedule subsequent phrases slightly ahead of the audio clock.
  // The final chord can decay into the next phrase on the SAME output bus.
  // Ambient stays fully gated throughout active Jingle Bells playback.
  function scheduleJingle() {
    jingleTimer = null;
    if (!canPlay() || desiredMode !== 'jingle' || !jingleActive) return;
    if (nextJingle < ctx.currentTime) nextJingle = ctx.currentTime + .05;
    const t = nextJingle, q = .26;
    try {
      const mel = [[64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2], [64, 1], [67, 1], [60, 1.5], [62, .5], [64, 4],
        [65, 1], [65, 1], [65, 1.5], [65, .5], [65, 1], [64, 1], [64, 1], [64, .5], [64, .5], [67, 1], [67, 1], [65, 1], [62, 1], [60, 4]];
      let x = 0;
      mel.forEach(([n, d]) => { bell(N(n + 12), t + x * q, Math.max(.6, d * q * 2), .16, jingleGain); bell(N(n), t + x * q, Math.max(.6, d * q * 2), .06, jingleGain); x += d; });
      for (let i = 0; i < x; i += 2) sleighBells(t + i * q, .04, jingleGain);
      [60, 64, 67, 72].forEach((n, i) => bell(N(n), t + x * q + i * .05, 3, .1, jingleGain));
      nextJingle = t + x*q + 1.15;
      jingleTimer = setTimeout(scheduleJingle,Math.max(30,(nextJingle-ctx.currentTime-.14)*1000));
    } catch (error) {
      // Keep the intended mode, retry without briefly opening ambient.
      cancelSources(jingleGain);
      nextJingle = ctx.currentTime + .05;
      jingleTimer = setTimeout(scheduleJingle,250);
      console.warn('Jingle Bells audio unavailable',error);
    }
  }
  function startJingle() {
    if (!canPlay() || desiredMode !== 'jingle' || jingleActive) return;
    setGate(musicOutput,0);
    jingleActive = true;
    setGate(jingleOutput,1);
    nextJingle = ctx.currentTime + .05;
    scheduleJingle();
  }
  function applyMode() {
    if (!canPlay()) return;
    if (desiredMode === 'jingle') startJingle();
    else {
      if (jingleActive) stopJingle();
      startMusic();
    }
  }
  function ready() {
    resumeStarted = null;
    applyMode();
  }
  async function wake() {
    if (!ctx || !enabled || paused) return;
    const context = ctx;
    if (context.state === 'running') { ready(); return; }
    const token = ++generation;
    if (resumeStarted === null) resumeStarted = performance.now();
    try {
      await context.resume();
      if (token === generation && ctx === context) ready();
    } catch {
      // Safari voi estää käynnistyksen; seuraava käyttäjäele yrittää uudelleen.
    }
  }
  function discardContext() {
    const old = ctx;
    ++generation;
    stopAll(); sources.clear(); resumeStarted = null;
    ctx = master = musicGain = jingleGain = musicOutput = jingleOutput = null;
    if (old && old.state !== 'closed') old.close().catch(()=>{});
  }

  window.XmasAudio = {
    get running() { return canPlay() && (jingleActive || musicTimer !== null); },
    setEnabled(on) {
      if (!on) { enabled = false; ++generation; resumeStarted = null; stopAll(); return false; }
      if (ctx && (ctx.state === 'closed' ||
        (ctx.state !== 'running' && resumeStarted !== null && performance.now()-resumeStarted>1500))) discardContext();
      try { init(); } catch { discardContext(); return false; }
      if (!ctx) return false;
      enabled = true; if (!paused) wake();
      return true;
    },
    setMode(mode) {
      if (mode !== 'ambient' && mode !== 'jingle') return false;
      if (desiredMode !== mode) { desiredMode = mode; stopAll(); }
      applyMode();
      return true;
    },
    suspend() {
      paused = true; ++generation; resumeStarted = null;
      stopAll();
      if (ctx?.state === 'running') ctx.suspend().catch(()=>{});
    },
    resume() { paused = false; if (enabled) wake(); }
  };
})();
