/* Wild Fury — progress and settings (localStorage)
 * Copyright (C) 2026 BREWDad Labs. SPDX-License-Identifier: AGPL-3.0-only */
(function () {
  'use strict';
  const WF = window.WF;
  const KEY = 'wild_fury_save_v2';
  const fresh = () => ({ stars: {}, best: {}, seenIntro: {}, endless: { site: 1, cleared: 0 }, daily: {}, settings: { sfx: true, music: true }, helpSeen: false });
  let data = fresh();

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const p = JSON.parse(raw);
      if (!p || typeof p !== 'object') return;
      const d = fresh();
      ['stars', 'best', 'seenIntro', 'daily'].forEach(k => { if (p[k] && typeof p[k] === 'object') d[k] = p[k]; });
      if (p.endless && typeof p.endless === 'object') {
        d.endless.site = Math.max(1, Math.floor(+p.endless.site) || 1);
        d.endless.cleared = Math.max(0, Math.floor(+p.endless.cleared) || 0);
      }
      if (p.settings && typeof p.settings === 'object') {
        d.settings.sfx = p.settings.sfx !== false;
        d.settings.music = p.settings.music !== false;
      }
      d.helpSeen = !!p.helpSeen;
      data = d;
    } catch (e) { /* keep defaults */ }
  }
  function write() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* private mode */ } }

  const starsOf = id => Math.max(0, Math.min(3, Math.floor(+data.stars[id]) || 0));
  const bestOf = id => Math.max(0, Math.floor(+data.best[id]) || 0);
  function campaignStars() { return WF.Levels.CAMPAIGN.reduce((s, l) => s + starsOf(l.id), 0); }
  function worldStars(w) { return WF.Levels.CAMPAIGN.filter(l => l.world === w).reduce((s, l) => s + starsOf(l.id), 0); }
  function worldUnlocked(w) { return campaignStars() >= WF.WORLDS[w - 1].starsNeeded; }
  function levelUnlocked(l) {
    if (!worldUnlocked(l.world)) return false;
    return l.index === 1 || starsOf(l.world + '-' + (l.index - 1)) > 0;
  }
  function unlockedAnimals() {
    return WF.ANIMAL_ORDER.filter(a => a === 'beaver' || data.seenIntro[a]);
  }
  /* Records a finished level. Returns what changed, for the result screen. */
  function record(level, result) {
    const before = campaignStars();
    const out = { newBest: false, newWorld: null };
    if (result.won) {
      if (result.stars > starsOf(level.id)) data.stars[level.id] = result.stars;
      if (result.score > bestOf(level.id)) { data.best[level.id] = result.score; out.newBest = true; }
      if (level.endless) {
        data.endless.cleared = Math.max(data.endless.cleared, level.endless);
        data.endless.site = Math.max(data.endless.site, level.endless + 1);
      }
      if (level.daily) {
        const prev = data.daily[level.daily];
        if (!prev || result.score > prev.score) data.daily[level.daily] = { score: result.score, stars: result.stars };
        const keys = Object.keys(data.daily).sort();
        while (keys.length > 60) delete data.daily[keys.shift()];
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
  function reset() { const s = data.settings; data = fresh(); data.settings = s; write(); }

  WF.Save = {
    load, write, reset, record, starsOf, bestOf, campaignStars, worldStars, worldUnlocked, levelUnlocked, unlockedAnimals, dailyStreak,
    get data() { return data; }
  };
})();
