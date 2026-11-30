/* Wild Fury — synthesized sound effects and music (Web Audio, no files)
 * Copyright (C) 2026 BREWDad Labs. SPDX-License-Identifier: AGPL-3.0-only */
(function () {
  'use strict';
  const WF = window.WF;
  let ctx = null, master = null, sfxGain = null, musicGain = null;
  let sfxOn = true, musicOn = true;
  const last = {};

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
      sfxGain = ctx.createGain(); sfxGain.gain.value = sfxOn ? 1 : 0; sfxGain.connect(master);
      musicGain = ctx.createGain(); musicGain.gain.value = musicOn ? 1 : 0; musicGain.connect(master);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  function throttled(key, ms) {
    const now = performance.now();
    if (last[key] && now - last[key] < ms) return true;
    last[key] = now;
    return false;
  }
  function tone(f0, f1, dur, type, vol, when, dest) {
    const c = ctx; if (!c) return;
    const t = (when || c.currentTime), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g); g.connect(dest || sfxGain);
    o.start(t); o.stop(t + dur + 0.02);
  }
  let noiseBuf = null;
  function noise(dur, freq, vol, when, type, dest) {
    const c = ctx; if (!c) return;
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t = when || c.currentTime, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = noiseBuf; src.loop = true;
    f.type = type || 'lowpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    src.connect(f); f.connect(g); g.connect(dest || sfxGain);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  }

  const SFX = {
    click() { tone(660, 880, 0.06, 'triangle', 0.08); },
    stretch() { if (!throttled('stretch', 90)) tone(150, 210, 0.06, 'triangle', 0.05); },
    launch() { tone(200, 620, 0.2, 'sine', 0.16); noise(0.14, 2400, 0.06, 0, 'highpass'); },
    ability(kind) {
      if (kind === 'falcon') { tone(1100, 300, 0.25, 'sawtooth', 0.1); noise(0.25, 3000, 0.08, 0, 'highpass'); }
      else if (kind === 'beaver') { tone(300, 700, 0.12, 'square', 0.08); tone(700, 300, 0.12, 'square', 0.06, ctx.currentTime + 0.06); }
      else if (kind === 'porcupine') { [0, 0.04, 0.08].forEach(d => tone(1500, 900, 0.08, 'triangle', 0.09, ctx.currentTime + d)); }
      else if (kind === 'turtle') { tone(500, 90, 0.3, 'triangle', 0.16); }
      else if (kind === 'grizzly') { tone(150, 50, 0.45, 'sawtooth', 0.22); noise(0.4, 500, 0.2); }
      else if (kind === 'skunk') { noise(0.5, 900, 0.22); tone(240, 60, 0.4, 'sawtooth', 0.12); }
    },
    hit(mat) {
      if (throttled('hit' + mat, 45)) return;
      if (mat === 'glass') { tone(1700, 2600, 0.1, 'triangle', 0.1); noise(0.12, 5000, 0.08, 0, 'highpass'); }
      else if (mat === 'wood') { noise(0.1, 900, 0.18); tone(190, 120, 0.08, 'square', 0.06); }
      else if (mat === 'concrete' || mat === 'rock') { noise(0.16, 420, 0.24); }
      else if (mat === 'steel' || mat === 'girder') { tone(620, 580, 0.25, 'square', 0.07); tone(930, 900, 0.2, 'sine', 0.06); }
      else if (mat === 'ground') { noise(0.12, 260, 0.2); }
      else noise(0.1, 600, 0.14);
    },
    thud(v) { if (!throttled('thud', 70)) noise(0.1, 240, Math.min(0.2, 0.05 + v / 3000)); },
    break(mat) {
      if (throttled('break' + mat, 40)) return;
      if (mat === 'glass') { noise(0.3, 6000, 0.14, 0, 'highpass'); tone(2400, 1200, 0.2, 'triangle', 0.08); }
      else if (mat === 'wood') { noise(0.22, 1200, 0.22); tone(160, 70, 0.16, 'sawtooth', 0.08); }
      else if (mat === 'steel') { tone(420, 140, 0.35, 'square', 0.1); noise(0.2, 1500, 0.12); }
      else noise(0.3, 500, 0.26);
    },
    explode() { if (throttled('explode', 60)) return; noise(0.7, 320, 0.45); tone(140, 30, 0.6, 'sawtooth', 0.25); },
    ouch() { if (!throttled('ouch', 120)) tone(520, 380, 0.09, 'square', 0.05); },
    enemyDown() { tone(520, 160, 0.26, 'sawtooth', 0.12); tone(780, 1200, 0.12, 'triangle', 0.08, ctx.currentTime + 0.05); },
    star() { tone(880, 1320, 0.22, 'triangle', 0.14); tone(1760, 2640, 0.2, 'sine', 0.06); },
    win() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, f * 1.01, 0.22, 'triangle', 0.14, ctx.currentTime + i * 0.1)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.94, 0.26, 'sawtooth', 0.09, ctx.currentTime + i * 0.16)); },
    unlock() { [659, 784, 988, 1318].forEach((f, i) => tone(f, f, 0.18, 'square', 0.07, ctx.currentTime + i * 0.08)); }
  };

  function sfx(name, arg) {
    if (!sfxOn || !ensure() || ctx.state !== 'running') return;
    const fn = SFX[name];
    if (fn) { try { fn(arg); } catch (e) { /* ignore audio errors */ } }
  }

  // ------------------------------------------------------------------ music
  // Two 8-bar loops scheduled a little ahead of the audio clock.
  const midi = n => 440 * Math.pow(2, (n - 69) / 12);
  const TRACKS = {
    menu: { bpm: 96, chords: [[48, 55, 60, 64], [45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59]],
      melody: [72, 0, 76, 0, 79, 0, 76, 0, 72, 0, 69, 0, 72, 0, 0, 0, 77, 0, 76, 0, 72, 0, 69, 0, 71, 0, 74, 0, 67, 0, 0, 0] },
    bright: { bpm: 118, chords: [[48, 55, 60, 64], [43, 50, 55, 59], [45, 52, 57, 60], [41, 48, 53, 57]],
      melody: [76, 0, 79, 76, 72, 0, 74, 76, 74, 0, 71, 0, 67, 0, 0, 0, 72, 0, 76, 72, 69, 0, 72, 76, 77, 0, 76, 0, 72, 0, 0, 0] },
    tense: { bpm: 124, chords: [[45, 52, 57, 60], [41, 48, 53, 57], [48, 55, 60, 64], [43, 50, 55, 59]],
      melody: [69, 0, 72, 0, 76, 74, 72, 0, 69, 0, 65, 0, 69, 0, 0, 0, 72, 0, 76, 0, 79, 76, 72, 0, 74, 0, 71, 0, 67, 0, 0, 0] }
  };
  let track = null, trackName = '', step = 0, nextTime = 0, timer = null, transpose = 0;

  function scheduleStep(t) {
    const tr = track, bar = Math.floor(step / 8) % 8, chord = tr.chords[Math.floor(bar / 2) % tr.chords.length];
    const s8 = 60 / tr.bpm / 2, inBar = step % 8, tp = transpose;
    if (inBar === 0 || inBar === 4) tone(midi(chord[0] - 12 + tp), midi(chord[0] - 12 + tp), s8 * 1.8, 'triangle', 0.09, t, musicGain);
    if (inBar === 3 || inBar === 6) tone(midi(chord[1] - 12 + tp), midi(chord[1] - 12 + tp), s8 * 0.9, 'triangle', 0.06, t, musicGain);
    const arp = chord[1 + (inBar % 3)] + tp;
    tone(midi(arp), midi(arp), s8 * 0.8, 'square', 0.014, t, musicGain);
    const m = tr.melody[step % tr.melody.length];
    if (m && bar >= 2) tone(midi(m + tp), midi(m + tp), s8 * 1.6, 'triangle', 0.045, t, musicGain);
    if (inBar % 2 === 1) noise(0.03, 7000, 0.012, t, 'highpass', musicGain);
    if (inBar === 2 || inBar === 6) noise(0.07, 1800, 0.02, t, 'bandpass', musicGain);
  }
  function pump() {
    if (!ctx || !track || !musicOn || ctx.state !== 'running') return;
    if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.05;
    while (nextTime < ctx.currentTime + 0.25) {
      scheduleStep(nextTime);
      nextTime += 60 / track.bpm / 2;
      step++;
    }
  }
  function music(name, semis) {
    transpose = semis || 0;
    if (name === trackName) return;
    trackName = name;
    track = TRACKS[name] || null;
    step = 0; nextTime = 0;
    if (!timer) timer = setInterval(pump, 80);
  }

  WF.Audio = {
    unlock: ensure, sfx, music,
    setSfx(on) { sfxOn = on; if (sfxGain) sfxGain.gain.value = on ? 1 : 0; },
    setMusic(on) { musicOn = on; if (musicGain) musicGain.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.05); },
    suspend() { if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); },
    resume() { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); }
  };
})();
