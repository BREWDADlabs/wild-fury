/* Wild Fury — progress and settings (localStorage)
 * Copyright (C) 2026 BREWDad Labs. SPDX-License-Identifier: AGPL-3.0-only */
(function () {
  'use strict';
  const WF = window.WF;
  const KEY = 'wild_fury_save_v2';            // progress
  const SETTINGS_KEY = 'wild_fury_settings_v1'; // sound and music, kept apart so a settings change can never touch progress
  const fresh = () => ({ epoch: 0, stars: {}, best: {}, seenIntro: {}, endless: { site: 1 }, daily: {}, tapHints: 0, settings: { sfx: true, music: true }, helpSeen: false });
  let data = fresh();

  const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const num = (v, d) => { v = Math.floor(+v); return Number.isFinite(v) && v >= 0 ? v : d; };

  function readProgress() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const p = JSON.parse(raw);
      return p && typeof p === 'object' ? p : null;
    } catch (e) { return null; }
  }
  function readSettings(legacy) {
    const s = { sfx: true, music: true };
    let src = legacy;
    try { const raw = localStorage.getItem(SETTINGS_KEY); if (raw) src = JSON.parse(raw); } catch (e) { /* defaults */ }
    if (src && typeof src === 'object') { s.sfx = src.sfx !== false; s.music = src.music !== false; }
    return s;
  }
  function load() {
    const p = readProgress(), d = fresh();
    if (p) {
      d.epoch = num(p.epoch, 0);
      d.stars = obj(p.stars); d.best = obj(p.best); d.seenIntro = obj(p.seenIntro); d.daily = obj(p.daily);
      d.endless.site = Math.max(1, num(obj(p.endless).site, 1));
      d.tapHints = num(p.tapHints, 0);
      d.helpSeen = !!p.helpSeen;
    }
    d.settings = readSettings(p && p.settings);
    data = d;
  }
  /* Fold what another tab stored into this tab's data: progress only ever grows. */
  function mergeFrom(p) {
    const e = num(p.epoch, 0);
    if (e > data.epoch) { // progress was erased in another tab: adopt that, drop our stale copy
      const s = data.settings; data = fresh(); data.settings = s; data.epoch = e;
    }
    if (e < data.epoch) return;
    const mx = (a, b) => { Object.keys(obj(b)).forEach(k => { const v = Math.floor(+b[k]) || 0; if (v > (Math.floor(+a[k]) || 0)) a[k] = v; }); };
    mx(data.stars, p.stars); mx(data.best, p.best);
    Object.keys(obj(p.seenIntro)).forEach(k => { if (p.seenIntro[k]) data.seenIntro[k] = true; });
    Object.keys(obj(p.daily)).forEach(k => {
      const q = obj(p.daily[k]), mine = data.daily[k];
      if (!mine || (+q.score || 0) > (+mine.score || 0)) data.daily[k] = { score: num(q.score, 0), stars: num(q.stars, 0) };
    });
    data.endless.site = Math.max(data.endless.site, num(obj(p.endless).site, 1));
    data.tapHints = Math.max(data.tapHints, num(p.tapHints, 0));
    if (p.helpSeen) data.helpSeen = true;
  }
  function write() {
    try {
      const stored = readProgress();
      if (stored) mergeFrom(stored);
      const out = { epoch: data.epoch, stars: data.stars, best: data.best, seenIntro: data.seenIntro, endless: data.endless, daily: data.daily, tapHints: data.tapHints, helpSeen: data.helpSeen };
      localStorage.setItem(KEY, JSON.stringify(out));
    } catch (e) { /* private mode or full */ }
    writeSettings();
  }
  function writeSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(data.settings)); } catch (e) { /* ignore */ } }

  const starsOf = id => Math.max(0, Math.min(3, Math.floor(+data.stars[id]) || 0));
  const bestOf = id => Math.max(0, Math.floor(+data.best[id]) || 0);
  function campaignStars() { return WF.Levels.CAMPAIGN.reduce((s, l) => s + starsOf(l.id), 0); }
  function worldStars(w) { return WF.Levels.CAMPAIGN.filter(l => l.world === w).reduce((s, l) => s + starsOf(l.id), 0); }
  function worldUnlocked(w) { return campaignStars() >= WF.WORLDS[w - 1].starsNeeded; }
  function levelUnlocked(l) {
    if (!worldUnlocked(l.world)) return false;
    return l.index === 1 || starsOf(l.world + '-' + (l.index - 1)) > 0;
  }
  /* An animal counts as unlocked once the site that introduces it has been cleared (just seeing the card is not enough). */
  function unlockedAnimals() {
    const have = { beaver: true };
    WF.Levels.CAMPAIGN.forEach(l => { if (l.intro && starsOf(l.id) > 0) have[l.intro] = true; });
    return WF.ANIMAL_ORDER.filter(a => have[a]);
  }
  const endlessUnlocked = () => starsOf('1-6') > 0;
  const dailyUnlocked = () => starsOf('3-1') > 0;
  /* Endless sites actually won (skipped sites do not count). */
  function endlessCleared() { return Object.keys(data.stars).filter(k => k[0] === 'E' && data.stars[k] > 0).length; }

  /* Records a finished level and writes it to disk straight away. Returns what changed. */
  function record(level, result) {
    const before = campaignStars();
    const out = { newBest: false, newWorld: null };
    if (result.won) {
      if (result.stars > starsOf(level.id)) data.stars[level.id] = result.stars;
      if (result.score > bestOf(level.id)) { data.best[level.id] = result.score; out.newBest = true; }
      if (level.endless) data.endless.site = Math.max(data.endless.site, level.endless + 1);
      if (level.daily) {
        const prev = data.daily[level.daily];
        if (!prev || result.score > prev.score) data.daily[level.daily] = { score: result.score, stars: result.stars };
        const keys = Object.keys(data.daily).sort();
        while (keys.length > 800) delete data.daily[keys.shift()];
      }
      const after = campaignStars();
      WF.WORLDS.forEach(w => { if (w.starsNeeded > before && w.starsNeeded <= after) out.newWorld = w; });
    }
    write();
    return out;
  }
  function dailyStreak() {
    let n = 0;
    const d = new Date();
    if (!data.daily[WF.Levels.dailyKey(d)]) d.setUTCDate(d.getUTCDate() - 1);
    while (data.daily[WF.Levels.dailyKey(d)]) { n++; d.setUTCDate(d.getUTCDate() - 1); }
    return n;
  }
  function reset() {
    const s = data.settings, e = Math.max(data.epoch, (readProgress() || {}).epoch | 0) + 1;
    data = fresh(); data.settings = s; data.epoch = e;
    try { localStorage.setItem(KEY, JSON.stringify({ epoch: e, stars: {}, best: {}, seenIntro: {}, endless: { site: 1 }, daily: {}, tapHints: 0, helpSeen: true })); } catch (err) { /* ignore */ }
    writeSettings();
  }

  WF.Save = {
    load, write, writeSettings, reset, record, starsOf, bestOf, campaignStars, worldStars, worldUnlocked, levelUnlocked, unlockedAnimals, endlessUnlocked, dailyUnlocked, dailyStreak, endlessCleared,
    get data() { return data; }
  };
})();
