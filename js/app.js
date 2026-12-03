/* Wild Fury — app shell: screens, input, camera, game loop
 * Copyright (C) 2026 BREWDad Labs. SPDX-License-Identifier: AGPL-3.0-only */
(function () {
  'use strict';
  const WF = window.WF;
  const { C, Save, Audio, Render, Levels } = WF;
  const $ = id => document.getElementById(id);
  const canvas = $('game-canvas');
  const STEP = 1 / 60;
  const FOCUS_X = 1420; // nothing of interest lies right of this

  let game = null, level = null;
  let mode = 'menu';        // 'menu' | 'play'
  let paused = false, resultShown = false, resultTimer = 0;
  let acc = 0, lastTs = 0, time = 0;
  let scout = false, viewWTarget = 1150, viewWCur = 1150;
  let camX = 0, panX = null, shake = 0;
  let pointer = null;       // { id, kind: 'sling' | 'pan', lastX }
  let currentWorld = 1;
  let hintTimer = 0;
  let shareText = '';
  let rotating = false, lastRec = null, lastPrevBest = 0;
  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const view = { scale: 1, camX: 0, offsetY: 0, viewW: 1150, dpr: 1, shakeX: 0, shakeY: 0 };
  const hud = { ammo: -1, enemies: -1, score: -1, hint: '' };

  // ---------------------------------------------------------------- canvas
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = window.innerWidth, h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    view.dpr = dpr;
    const portraitPhone = h > w * 1.15 && w < 620;
    const showRotate = portraitPhone && mode === 'play';
    if (showRotate && !rotating) { rotating = true; cancelDrag(); if (!paused && !resultShown) setPaused(true); }
    if (!showRotate) rotating = false;
    $('rotate').classList.toggle('hidden', !showRotate);
  }
  function updateView(dt) {
    const w = window.innerWidth, h = window.innerHeight;
    viewWTarget = scout || mode === 'menu' ? FOCUS_X : 1150;
    viewWCur += (viewWTarget - viewWCur) * Math.min(1, dt * 6);
    view.scale = Math.min(w / viewWCur, h / C.WORLD_H);
    view.viewW = w / view.scale;
    view.offsetY = h - C.WORLD_H * view.scale;
    const maxCam = Math.max(0, FOCUS_X - view.viewW);
    let target = 0;
    const p = game && game.activeProjectile();
    if (mode === 'play' && !scout) {
      if (p) { target = p.x - view.viewW * 0.42; panX = null; }
      else if (panX !== null) target = panX;
      else if (game && !game.bird && !game.ended) target = camX;
    }
    target = Math.max(0, Math.min(maxCam, target));
    camX += (target - camX) * Math.min(1, dt * (panX !== null ? 20 : 4.5));
    view.camX = Math.max(0, Math.min(maxCam, camX));
    if (shake > 0.05) {
      shake *= Math.pow(0.002, dt);
      view.shakeX = (Math.random() - 0.5) * shake * 2; view.shakeY = (Math.random() - 0.5) * shake * 2;
    } else { shake = 0; view.shakeX = 0; view.shakeY = 0; }
  }
  function toWorld(cx, cy) {
    const r = canvas.getBoundingClientRect();
    return { x: (cx - r.left) / view.scale + view.camX, y: (cy - r.top - view.offsetY) / view.scale };
  }

  function cancelDrag() {
    if (game && game.dragging) {
      game.dragging = false;
      if (game.bird) { game.bird.x = C.SLING_X; game.bird.y = C.SLING_Y; }
      game.drag = { x: C.SLING_X, y: C.SLING_Y };
    }
    pointer = null;
  }
  function doTap() {
    if (game && game.tap()) {
      if ((Save.data.tapHints || 0) < 8) { Save.data.tapHints = (Save.data.tapHints || 0) + 1; Save.write(); }
      return true;
    }
    return false;
  }

  // ----------------------------------------------------------------- input
  canvas.addEventListener('pointerdown', e => {
    Audio.unlock();
    if (mode !== 'play' || paused || !game || game.ended) return;
    if (game.flying()) { doTap(); return; } // works even while another finger is down
    if (pointer) return;
    const w = toWorld(e.clientX, e.clientY);
    if (game.startDrag(w.x, w.y)) {
      pointer = { id: e.pointerId, kind: 'sling' };
      if (scout) setScout(false);
      panX = null;
    } else {
      pointer = { id: e.pointerId, kind: 'pan', lastX: e.clientX };
      if (panX === null) panX = camX;
    }
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
  });
  canvas.addEventListener('pointermove', e => {
    if (!pointer || e.pointerId !== pointer.id || !game) return;
    if (pointer.kind === 'sling') {
      const w = toWorld(e.clientX, e.clientY);
      game.moveDrag(w.x, w.y);
      Audio.sfx('stretch');
    } else {
      panX = Math.max(0, Math.min(Math.max(0, FOCUS_X - view.viewW), panX - (e.clientX - pointer.lastX) / view.scale));
      pointer.lastX = e.clientX;
    }
  });
  function pointerEnd(e) {
    if (!pointer || e.pointerId !== pointer.id) return;
    const kind = pointer.kind;
    pointer = null;
    if (kind === 'sling' && game && game.release()) { if (!/^Tap/.test(hud.hint || '')) hideHint(); fadeBanner(); }
  }
  canvas.addEventListener('pointerup', pointerEnd);
  canvas.addEventListener('pointercancel', e => { if (pointer && e.pointerId === pointer.id) cancelDrag(); });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  // Keyboard aiming: arrows set angle and power, Enter or Space fires.
  const kb = { pull: 90, ang: 35 };
  function kbAim() {
    if (!game || !game.bird || game.ended) return false;
    if (!game.dragging) { if (!game.startDrag(C.SLING_X, C.SLING_Y)) return false; if (scout) setScout(false); panX = null; }
    const a = kb.ang * Math.PI / 180;
    game.moveDrag(C.SLING_X - kb.pull * Math.cos(a), C.SLING_Y + kb.pull * Math.sin(a));
    return true;
  }
  function topOverlay() {
    const open = Array.from(document.querySelectorAll('.overlay, .screen')).filter(el => !el.classList.contains('hidden'));
    return open.find(el => el.classList.contains('overlay')) || open[0] || null;
  }
  window.addEventListener('keydown', e => {
    if (!$('rotate').classList.contains('hidden')) return; // the rotate prompt covers everything; leave it alone
    const ov = topOverlay();
    if (ov) { // dialogs and menus: keep Tab inside, Escape closes what can be closed
      if (e.key === 'Tab') {
        const f = Array.from(ov.querySelectorAll('button:not([disabled]):not(.locked)')).filter(b => b.offsetParent !== null);
        if (f.length) {
          const i = f.indexOf(document.activeElement);
          if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
          else if (!e.shiftKey && (i === -1 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
        }
      } else if (e.key === 'Escape') {
        if (ov.id === 'overlay-pause') setPaused(false);
        else if (ov.id === 'overlay-help' || ov.id === 'overlay-settings') closeOverlay(ov.id);
        else if (ov.id === 'screen-levels') showScreen('worlds');
        else if (ov.id === 'screen-worlds') showScreen('title');
      }
      return;
    }
    if (mode !== 'play' || paused) return;
    const flying = game && game.flying();
    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if (flying) doTap();
      else if (game && game.dragging && !pointer) { if (game.release()) { if (!/^Tap/.test(hud.hint || '')) hideHint(); fadeBanner(); } }
      else if (!pointer) kbAim();
    } else if (e.code.indexOf('Arrow') === 0 && !pointer && !flying) {
      e.preventDefault();
      const step = e.shiftKey ? 1 : 4;
      if (e.code === 'ArrowUp') kb.ang = Math.min(86, kb.ang + step);
      if (e.code === 'ArrowDown') kb.ang = Math.max(0, kb.ang - step);
      if (e.code === 'ArrowLeft') kb.pull = Math.min(C.MAX_PULL, kb.pull + step);
      if (e.code === 'ArrowRight') kb.pull = Math.max(20, kb.pull - step);
      kbAim();
    } else if (e.code === 'KeyR' && !resultShown) restart();
    else if (e.code === 'KeyP' || e.code === 'Escape') { if (game && game.dragging && e.code === 'Escape') cancelDrag(); else if (!resultShown) setPaused(true); }
  });

  // --------------------------------------------------------------- screens
  const SCREENS = ['title', 'worlds', 'levels'];
  function showScreen(name) {
    SCREENS.forEach(s => $('screen-' + s).classList.toggle('hidden', s !== name));
    if (name === 'title') refreshTitle();
    if (name === 'worlds') refreshWorlds();
    if (name === 'levels') refreshLevels();
    focusFirst($('screen-' + name));
  }
  function starStr(n) { return '<span class="stars">' + '★'.repeat(n) + '<span class="dim">' + '★'.repeat(3 - n) + '</span></span>'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function refreshTitle() {
    $('title-stars').textContent = Save.campaignStars();
    $('title-stars-max').textContent = Levels.CAMPAIGN.length * 3;
    const dOpen = Save.dailyUnlocked(), eOpen = Save.endlessUnlocked();
    $('btn-daily').disabled = !dOpen; $('btn-endless').disabled = !eOpen;
    const today = Save.data.daily[Levels.dailyKey()], streak = Save.dailyStreak(), cleared = Save.endlessCleared();
    $('daily-sub').textContent = !dOpen ? 'Clear site 3-1 to unlock' : (today ? 'Today: ' + today.score.toLocaleString() + ' pts' : 'New site today') + (streak > 1 ? ' · ' + streak + '-day streak' : '');
    $('endless-sub').textContent = !eOpen ? 'Clear Whispering Pines to unlock' : 'Site ' + Save.data.endless.site + (cleared ? ' · ' + cleared + ' cleared' : '');
  }
  function refreshWorlds() {
    const total = Save.campaignStars();
    $('worlds-stars').textContent = total + ' / ' + Levels.CAMPAIGN.length * 3;
    const grid = $('world-grid');
    grid.textContent = '';
    WF.WORLDS.forEach(w => {
      const open = Save.worldUnlocked(w.id), s = Save.worldStars(w.id);
      const card = document.createElement('button');
      card.className = 'card' + (open ? '' : ' locked');
      card.innerHTML = `<div class="top"><span>World ${w.id}</span><span>${open ? '⭐ ' + s + ' / 18' : '🔒'}</span></div>
        <h3>${esc(w.name)}</h3><p>${esc(w.blurb)}</p>
        <div class="foot">${open ? (s === 18 ? 'Fully reclaimed!' : 'Open') : 'Needs ' + w.starsNeeded + ' stars (you have ' + total + ')'}</div>`;
      if (open) card.addEventListener('click', () => { Audio.sfx('click'); currentWorld = w.id; showScreen('levels'); });
      else card.setAttribute('aria-disabled', 'true');
      grid.appendChild(card);
    });
  }
  function refreshLevels() {
    const w = WF.WORLDS[currentWorld - 1];
    $('levels-title').textContent = 'World ' + w.id + ': ' + w.name;
    $('levels-blurb').textContent = w.blurb;
    $('levels-stars').textContent = Save.worldStars(w.id);
    const grid = $('level-grid');
    grid.textContent = '';
    Levels.CAMPAIGN.filter(l => l.world === w.id).forEach(l => {
      const open = Save.levelUnlocked(l), s = Save.starsOf(l.id), best = Save.bestOf(l.id);
      const card = document.createElement('button');
      card.className = 'card level' + (open ? '' : ' locked');
      card.innerHTML = `<div class="num">${open ? l.index : '🔒'}</div><h3>${esc(l.title)}</h3>
        ${open ? starStr(s) : ''}<div class="foot">${open ? (best ? best.toLocaleString() + ' pts' : (l.intro ? '<span class="badge">NEW ANIMAL</span>' : 'Not cleared')) + '<br>3 stars at ' + l.stars[2].toLocaleString() : 'Clear site ' + (l.index - 1)}</div>`;
      if (open) card.addEventListener('click', () => { Audio.sfx('click'); startLevel(l); });
      else card.setAttribute('aria-disabled', 'true');
      grid.appendChild(card);
    });
  }
  function buildRoster() {
    const el = $('roster'), have = Save.unlockedAnimals();
    el.textContent = '';
    WF.ANIMAL_ORDER.forEach(k => {
      const d = WF.WILDLIFE[k], known = have.includes(k);
      const row = document.createElement('div');
      row.className = 'r' + (known ? '' : ' locked');
      const cv = document.createElement('canvas'); cv.width = 88; cv.height = 88;
      Render.portrait(cv, k);
      const txt = document.createElement('div');
      txt.innerHTML = `<strong>${esc(d.name)}</strong>${known ? esc(d.ability + ': ' + d.desc) : 'Meet them later in the campaign.'}`;
      row.appendChild(cv); row.appendChild(txt); el.appendChild(row);
    });
  }

  // -------------------------------------------------------------- overlays
  const focusStack = [];
  function focusFirst(el) { const b = el.querySelector('.primary:not(.hidden):not([disabled])') || el.querySelector('button:not([disabled]):not(.locked)'); if (b) b.focus({ preventScroll: true }); }
  function openOverlay(id) {
    const el = $(id);
    if (el.classList.contains('hidden')) focusStack.push(document.activeElement);
    el.classList.remove('hidden'); focusFirst(el);
  }
  function closeOverlay(id) {
    const el = $(id);
    if (el.classList.contains('hidden')) return;
    el.classList.add('hidden');
    const prev = focusStack.pop();
    if (prev && prev.focus && document.contains(prev) && prev.offsetParent !== null) prev.focus({ preventScroll: true });
    else if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  function syncToggles() {
    document.querySelectorAll('[data-setting]').forEach(b => b.classList.toggle('off', !Save.data.settings[b.dataset.setting]));
    Audio.setSfx(Save.data.settings.sfx); Audio.setMusic(Save.data.settings.music);
    $('btn-mute').textContent = Save.data.settings.sfx || Save.data.settings.music ? '🔊' : '🔇';
  }
  document.querySelectorAll('[data-setting]').forEach(b => b.addEventListener('click', () => {
    Audio.unlock();
    const k = b.dataset.setting;
    Save.data.settings[k] = !Save.data.settings[k];
    Save.writeSettings(); syncToggles(); Audio.sfx('click');
  }));
  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => { Audio.sfx('click'); closeOverlay(b.dataset.close); }));
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { Audio.sfx('click'); showScreen(b.dataset.go); }));

  let resetArmed = false;
  $('btn-reset').addEventListener('click', () => {
    if (!resetArmed) { resetArmed = true; $('btn-reset').textContent = 'Tap again to erase everything'; $('reset-note').textContent = 'This removes all stars, scores and unlocked animals. It cannot be undone.'; return; }
    Save.reset(); resetArmed = false;
    $('btn-reset').textContent = 'Erase all progress'; $('reset-note').textContent = 'Progress erased.';
    refreshTitle();
  });

  // ------------------------------------------------------------- game flow
  function setScout(on) {
    scout = on;
    $('btn-scout').innerHTML = on ? '🎯 <span class="lbl">Aim</span>' : '🔭 <span class="lbl">Scout</span>';
  }
  function showHint(text, seconds) { const h = $('hint'); h.textContent = text; h.classList.remove('hidden'); hintTimer = seconds || 0; hud.hint = text; }
  function hideHint() { $('hint').classList.add('hidden'); hintTimer = 0; hud.hint = ''; }
  function fadeBanner() { $('banner').classList.add('fade'); }

  function buzz(ms) { try { if (Save.data.settings.sfx && !reduceMotion && navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* unsupported */ } }
  function makeGame(lvl) {
    return new WF.Game(lvl, {
      sfx: (n, a) => { Audio.sfx(n, a); if (n === 'launch') buzz(10); else if (n === 'explode') buzz(35); },
      shake: a => { if (!reduceMotion) shake = Math.min(14, Math.max(shake, a)); },
      end: r => { lastPrevBest = Save.bestOf(lvl.id); lastRec = Save.record(lvl, r); resultTimer = 0.7; } // saved the moment the result is decided
    });
  }
  function startLevel(lvl) {
    level = lvl;
    mode = 'play'; paused = false; resultShown = false; resultTimer = 0; acc = 0; $('btn-restart').textContent = '↻'; $('btn-restart').classList.remove('armed');
    game = makeGame(lvl);
    camX = 0; panX = null; pointer = null; setScout(false);
    SCREENS.forEach(s => $('screen-' + s).classList.add('hidden'));
    ['overlay-pause', 'overlay-result', 'overlay-intro'].forEach(closeOverlay);
    $('hud').classList.remove('hidden');
    const b = $('banner'); b.textContent = lvl.parody; b.classList.remove('hidden', 'fade');
    hideHint();
    if (lvl.hint && Save.starsOf(lvl.id) === 0) showHint(lvl.hint);
    Object.assign(hud, { ammo: -1, enemies: -1, score: -1 });
    const w = lvl.world || 0;
    Audio.music(w >= 4 || lvl.daily ? 'tense' : 'bright', [0, 0, 2, -3, 0, 3, -2][w] || 0);
    resize();
    if (lvl.intro && !Save.data.seenIntro[lvl.intro]) showIntro(lvl.intro);
  }
  function restart() { if (level) { Audio.sfx('click'); startLevel(level); } }
  function exitToMenu() {
    mode = 'menu'; paused = false; resultShown = false;
    $('hud').classList.add('hidden'); $('banner').classList.add('hidden'); hideHint();
    ['overlay-pause', 'overlay-result', 'overlay-intro'].forEach(closeOverlay);
    $('rotate').classList.add('hidden');
    Audio.music('menu', 0);
    const from = level;
    game = makeGame(Levels.CAMPAIGN[(Math.max(1, currentWorld) - 1) * 6 + 5]);
    if (from && from.world) { currentWorld = from.world; showScreen('levels'); } else showScreen('title');
  }
  function setPaused(on) {
    if (mode !== 'play' || resultShown) return;
    paused = on;
    if (on) cancelDrag();
    $('pause-level').textContent = (level.world ? 'Site ' + level.id + ' · ' + level.title : level.title) + ' · 3 stars at ' + level.stars[2].toLocaleString();
    if (on) openOverlay('overlay-pause'); else closeOverlay('overlay-pause');
  }
  function showIntro(kind) {
    const d = WF.WILDLIFE[kind];
    paused = true;
    Render.portrait($('intro-canvas'), kind);
    $('intro-name').textContent = d.name;
    $('intro-ability').textContent = d.ability + ' · strong against ' + d.strong;
    $('intro-desc').textContent = d.desc;
    openOverlay('overlay-intro');
    Audio.sfx('unlock');
  }
  $('btn-intro-ok').addEventListener('click', () => {
    Save.data.seenIntro[level.intro] = true; Save.write();
    closeOverlay('overlay-intro'); paused = false; Audio.sfx('click');
    showHint('Tap while flying: ' + WF.WILDLIFE[level.intro].ability, 0);
  });

  function nextTarget() {
    if (!level) return null;
    if (level.endless) return { label: 'Next Site ➜', go: () => startLevel(Levels.endlessSite(level.endless + 1, Save.unlockedAnimals())) };
    if (level.daily) return null;
    const i = Levels.CAMPAIGN.indexOf(level), nxt = Levels.CAMPAIGN[i + 1];
    if (nxt && Save.levelUnlocked(nxt)) return { label: nxt.world !== level.world ? 'Next World ➜' : 'Next ➜', go: () => { currentWorld = nxt.world; startLevel(nxt); } };
    return null;
  }
  function showResult() {
    resultShown = true;
    const r = game.result, prevBest = lastPrevBest, rec = lastRec || { newBest: false, newWorld: null };
    hideHint();
    const title = $('result-title'), spans = $('result-stars').children;
    for (let i = 0; i < 3; i++) spans[i].classList.remove('on');
    $('result-score').textContent = r.score.toLocaleString();
    $('result-extra').textContent = '';
    const nextBtn = $('btn-result-next');
    shareText = ''; $('btn-result-share').textContent = '📋 Copy result';
    if (r.won) {
      title.textContent = 'PERMIT REVOKED!'; title.style.color = 'var(--green)';
      $('result-sub').textContent = 'Wildlife reclaimed “' + level.title + '”.';
      const parts = [];
      if (r.remaining) parts.push(r.remaining + ' spare animal' + (r.remaining > 1 ? 's' : '') + ': +' + r.bonus.toLocaleString());
      if (r.stars < 3) parts.push('3 stars at ' + level.stars[2].toLocaleString());
      $('result-detail').textContent = parts.join(' · ');
      const extra = [];
      if (rec.newBest && prevBest) extra.push('New best!');
      if (rec.newWorld) extra.push('World unlocked: ' + rec.newWorld.name + '!');
      if (level.world && level.world < 6 && !Save.worldUnlocked(level.world + 1)) { const need = WF.WORLDS[level.world].starsNeeded - Save.campaignStars(); if (need > 0) extra.push(need + ' more star' + (need > 1 ? 's' : '') + ' to open ' + WF.WORLDS[level.world].name + '.'); }
      if (level.id === '1-6' && prevBest === 0) extra.push('Endless Sites unlocked!');
      if (level.id === '3-1' && prevBest === 0) extra.push('Daily Site unlocked!');
      if (level.daily) { const st = '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars); shareText = 'Wild Fury Daily ' + level.daily + ': ' + st + ' ' + r.score.toLocaleString() + ' pts · ' + Save.dailyStreak() + '-day streak'; }
      if (level.daily) extra.push('Daily streak: ' + Save.dailyStreak() + '. A new site arrives at midnight UTC.');
      if (level.id === '6-6') extra.push('The land is wild again. Thank you for playing!');
      $('result-extra').textContent = extra.join(' ');
      for (let i = 0; i < r.stars; i++) setTimeout(() => { if (resultShown) { spans[i].classList.add('on'); Audio.sfx('star'); } }, 350 + i * 380);
      const nt = nextTarget();
      nextBtn.classList.toggle('hidden', !nt);
      if (nt) { nextBtn.textContent = nt.label; nextBtn.onclick = () => { Audio.sfx('click'); nt.go(); }; }
    } else {
      title.textContent = 'BULLDOZED... FOR NOW'; title.style.color = 'var(--red)';
      $('result-sub').textContent = r.enemiesLeft + ' developer' + (r.enemiesLeft > 1 ? 's' : '') + ' still on site.';
      $('result-detail').textContent = 'Tip: match each animal to its material and use the mid-air move.';
      if (level.endless) { nextBtn.classList.remove('hidden'); nextBtn.textContent = 'Skip Site ➜'; nextBtn.onclick = () => { Save.data.endless.site = Math.max(Save.data.endless.site, level.endless + 1); Save.write(); startLevel(Levels.endlessSite(level.endless + 1, Save.unlockedAnimals())); }; }
      else nextBtn.classList.add('hidden');
    }
    $('btn-result-share').classList.toggle('hidden', !shareText);
    openOverlay('overlay-result');
  }

  // ---------------------------------------------------------------- wiring
  $('btn-play').addEventListener('click', () => { Audio.unlock(); Audio.sfx('click'); showScreen('worlds'); });
  $('btn-daily').addEventListener('click', () => { Audio.unlock(); Audio.sfx('click'); startLevel(Levels.dailySite()); });
  $('btn-endless').addEventListener('click', () => { Audio.unlock(); Audio.sfx('click'); startLevel(Levels.endlessSite(Save.data.endless.site, Save.unlockedAnimals())); });
  $('btn-help').addEventListener('click', () => { Audio.unlock(); Audio.sfx('click'); buildRoster(); openOverlay('overlay-help'); });
  $('btn-settings').addEventListener('click', () => { Audio.unlock(); Audio.sfx('click'); resetArmed = false; $('btn-reset').textContent = 'Erase all progress'; $('reset-note').textContent = ''; openOverlay('overlay-settings'); });
  document.querySelectorAll('#hud button').forEach(b => b.addEventListener('click', () => b.blur())); // keep Space and Enter for the game
  $('btn-pause').addEventListener('click', () => { Audio.sfx('click'); setPaused(true); });
  $('btn-resume').addEventListener('click', () => { Audio.sfx('click'); setPaused(false); });
  let restartArm = 0;
  $('btn-restart').addEventListener('click', () => {
    const now = performance.now(), btn = $('btn-restart');
    const disarm = () => { restartArm = 0; btn.textContent = '↻'; btn.classList.remove('armed'); btn.setAttribute('aria-label', 'Restart level'); };
    if (now - restartArm < 2000) { disarm(); restart(); return; }
    restartArm = now; btn.textContent = 'Again?'; btn.classList.add('armed'); btn.setAttribute('aria-label', 'Tap again to restart');
    setTimeout(() => { if (performance.now() - restartArm >= 1950) disarm(); }, 2000);
  });
  $('btn-pause-restart').addEventListener('click', restart);
  $('btn-pause-exit').addEventListener('click', () => { Audio.sfx('click'); exitToMenu(); });
  $('btn-rotate-exit').addEventListener('click', () => { Audio.sfx('click'); exitToMenu(); });
  $('btn-mute').addEventListener('click', () => {
    Audio.unlock();
    const on = !(Save.data.settings.sfx || Save.data.settings.music);
    Save.data.settings.sfx = on; Save.data.settings.music = on; Save.writeSettings(); syncToggles();
  });
  $('btn-scout').addEventListener('click', () => { Audio.sfx('click'); setScout(!scout); panX = null; });
  $('btn-result-menu').addEventListener('click', () => { Audio.sfx('click'); exitToMenu(); });
  $('btn-result-retry').addEventListener('click', restart);
  $('btn-result-share').addEventListener('click', () => {
    Audio.sfx('click');
    const done = () => { $('btn-result-share').textContent = '✓ Copied'; };
    try { navigator.clipboard.writeText(shareText).then(done, () => window.prompt('Copy your result:', shareText)); } catch (e) { window.prompt('Copy your result:', shareText); }
  });

  // ------------------------------------------------------------------ loop
  function updateHud() {
    if (mode !== 'play') return;
    const a = game.ammoLeft(), e = game.enemies.length, s = game.score;
    if (a !== hud.ammo) { hud.ammo = a; $('hud-ammo').textContent = a; }
    if (e !== hud.enemies) { hud.enemies = e; $('hud-enemies').textContent = e; }
    if (s !== hud.score) { hud.score = s; $('hud-score').textContent = s.toLocaleString(); }
  }
  function frame(ts) {
    const dt = Math.min(0.1, (ts - lastTs) / 1000 || STEP);
    lastTs = ts; time += dt;
    if (game) {
      if (mode === 'play' && !paused) {
        acc += dt;
        let n = 0;
        while (acc >= STEP && n < 4) { game.step(STEP); acc -= STEP; n++; }
        if (n === 4) acc = 0;
        if (resultTimer > 0 && !resultShown) { resultTimer -= dt; if (resultTimer <= 0) showResult(); }
        if (hintTimer > 0) { hintTimer -= dt; if (hintTimer <= 0) hideHint(); }
        const fl = game.flying();
        if (fl && !hud.hint && (Save.data.tapHints || 0) < 8) showHint('Tap or press Space now: ' + WF.WILDLIFE[fl.kind].ability, 0);
        else if (!fl && /^Tap/.test(hud.hint || '')) hideHint();
      }
      updateView(dt);
      Render.draw(game, view, time);
      updateHud();
    }
    requestAnimationFrame(frame);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { Audio.suspend(); if (mode === 'play' && !resultShown && $('overlay-intro').classList.contains('hidden')) setPaused(true); }
    else Audio.resume();
  });
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));

  function boot() {
    Save.load();
    Render.init(canvas);
    syncToggles();
    Render.portrait($('logo-animal'), 'beaver');
    game = makeGame(Levels.CAMPAIGN[5]);
    Audio.music('menu', 0);
    resize();
    showScreen('title');
    if (!Save.data.helpSeen && Save.campaignStars() === 0) { /* first visit: help is one tap away, do not block */ Save.data.helpSeen = true; Save.write(); }
    requestAnimationFrame(frame);
    // Offline support is optional: inside a sandboxed frame (itch.io, embeds) the browser forbids it, and that must never matter.
    let canWorker = false;
    try { canWorker = window.self === window.top && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol); } catch (e) { canWorker = false; }
    if (canWorker) try {
      const hadWorker = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadWorker) return;
        const t = $('toast'); t.textContent = 'New version ready. Tap to reload.'; t.classList.remove('hidden');
      });
      $('toast').addEventListener('click', () => location.reload());
      window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
    } catch (e) { /* no offline support here; the game itself is unaffected */ }
  }

  // Small surface for automated tests
  WF.App = {
    get game() { return game; }, get mode() { return mode; }, get view() { return view; },
    startLevel, exitToMenu, toScreen(wx, wy) { const r = canvas.getBoundingClientRect(); return { x: (wx - view.camX) * view.scale + r.left, y: wy * view.scale + view.offsetY + r.top }; }
  };
  boot();
})();
