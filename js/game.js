/* Wild Fury — simulation: rigid-body physics, abilities, scoring, turn rules. No DOM access.
 * Copyright (C) 2026 BREWDad Labs. SPDX-License-Identifier: AGPL-3.0-only */
(function () {
  'use strict';
  const WF = window.WF;
  const C = WF.C;
  const GROUND_Y = C.GROUND_Y, GRAVITY = C.GRAVITY, SX = C.SLING_X, SY = C.SLING_Y;
  const GROUND_BODY = { x: 0, y: 0, vx: 0, vy: 0, omega: 0, invMass: 0, invInertia: 0, sleeping: false, fixed: true };

  function corners(b) {
    const c = Math.cos(b.angle), s = Math.sin(b.angle), hw = b.w * 0.5, hh = b.h * 0.5;
    return [
      { x: b.x - hw * c + hh * s, y: b.y - hw * s - hh * c },
      { x: b.x + hw * c + hh * s, y: b.y + hw * s - hh * c },
      { x: b.x + hw * c - hh * s, y: b.y + hw * s + hh * c },
      { x: b.x - hw * c - hh * s, y: b.y - hw * s + hh * c }
    ];
  }
  function pointInOBB(px, py, b, eps) {
    const c = Math.cos(-b.angle), s = Math.sin(-b.angle), dx = px - b.x, dy = py - b.y;
    return Math.abs(dx * c - dy * s) <= b.w * 0.5 + eps && Math.abs(dx * s + dy * c) <= b.h * 0.5 + eps;
  }
  function satOBB(a, b) {
    const ca = corners(a), cb = corners(b);
    const axes = [
      { x: Math.cos(a.angle), y: Math.sin(a.angle) }, { x: -Math.sin(a.angle), y: Math.cos(a.angle) },
      { x: Math.cos(b.angle), y: Math.sin(b.angle) }, { x: -Math.sin(b.angle), y: Math.cos(b.angle) }
    ];
    let minOverlap = Infinity, best = null;
    for (let i = 0; i < 4; i++) {
      const ax = axes[i];
      let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
      for (let k = 0; k < 4; k++) {
        const pa = ca[k].x * ax.x + ca[k].y * ax.y, pb = cb[k].x * ax.x + cb[k].y * ax.y;
        if (pa < minA) minA = pa; if (pa > maxA) maxA = pa;
        if (pb < minB) minB = pb; if (pb > maxB) maxB = pb;
      }
      const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
      if (overlap <= 0) return null;
      if (overlap < minOverlap) { minOverlap = overlap; best = { x: ax.x, y: ax.y }; }
    }
    if ((b.x - a.x) * best.x + (b.y - a.y) * best.y < 0) { best.x = -best.x; best.y = -best.y; }
    const pts = [];
    for (let k = 0; k < 4; k++) {
      if (pointInOBB(cb[k].x, cb[k].y, a, 1.5)) pts.push(cb[k]);
      if (pointInOBB(ca[k].x, ca[k].y, b, 1.5)) pts.push(ca[k]);
    }
    if (!pts.length) pts.push({ x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 });
    return { nx: best.x, ny: best.y, overlap: minOverlap, pts };
  }
  const im = o => (o.sleeping || o.fixed ? 0 : o.invMass);
  const ii = o => (o.sleeping || o.fixed ? 0 : o.invInertia);

  function applyContact(a, b, nx, ny, cx, cy) {
    const aim = im(a), bim = im(b), aii = ii(a), bii = ii(b);
    const rAx = cx - a.x, rAy = cy - a.y, rBx = cx - b.x, rBy = cy - b.y;
    const rvx = (b.vx - b.omega * rBy) - (a.vx - a.omega * rAy);
    const rvy = (b.vy + b.omega * rBx) - (a.vy + a.omega * rAx);
    const vn = rvx * nx + rvy * ny;
    if (vn > 0) return 0;
    const rAn = rAx * ny - rAy * nx, rBn = rBx * ny - rBy * nx;
    const denom = aim + bim + rAn * rAn * aii + rBn * rBn * bii;
    if (denom <= 0) return 0;
    const j = -(1 + (-vn > 120 ? 0.1 : 0)) * vn / denom;
    const ix = j * nx, iy = j * ny;
    a.vx -= ix * aim; a.vy -= iy * aim; a.omega -= (rAx * iy - rAy * ix) * aii;
    b.vx += ix * bim; b.vy += iy * bim; b.omega += (rBx * iy - rBy * ix) * bii;
    const tx = -ny, ty = nx;
    const vt = (b.vx - b.omega * rBy - a.vx + a.omega * rAy) * tx + (b.vy + b.omega * rBx - a.vy - a.omega * rAx) * ty;
    const rAt = rAx * ty - rAy * tx, rBt = rBx * ty - rBy * tx;
    const denomT = aim + bim + rAt * rAt * aii + rBt * rBt * bii;
    let jt = -vt / (denomT || 1);
    if (Math.abs(jt) > j * 0.7) jt = Math.sign(jt) * j * 0.7;
    a.vx -= jt * tx * aim; a.vy -= jt * ty * aim; a.omega -= (rAx * jt * ty - rAy * jt * tx) * aii;
    b.vx += jt * tx * bim; b.vy += jt * ty * bim; b.omega += (rBx * jt * ty - rBy * jt * tx) * bii;
    return -vn;
  }

  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  class Game {
    /* hooks: sfx(name, arg), shake(amount) */
    constructor(level, hooks) {
      this.level = level;
      this.hooks = hooks || {};
      this.rngState = hashStr(String(level.id)) + 12345; // gameplay randomness only (kept as plain state so clone() copies it); effects use Math.random
      this.score = 0;
      this.time = 0;
      this.ended = false;
      this.result = null;
      this.winDelay = -1;
      this.settleTimer = 0;
      this.shotTimer = 0;
      this.shotsFired = 0;
      this.pending = [];
      this.particles = [];
      this.floatTexts = [];
      this.trail = [];
      this.lastTrail = [];
      this.rings = [];
      this.dragging = false;
      this.drag = { x: SX, y: SY };

      this.blocks = level.blocks.map((b, i) => {
        const m = WF.MATERIALS[b.mat];
        const mass = Math.max(0.6, b.w * b.h * 0.0012 * m.density);
        const inertia = mass * (b.w * b.w + b.h * b.h) / 12;
        return {
          id: i, x: b.x, y: b.y, w: b.w, h: b.h, angle: 0, vx: 0, vy: 0, omega: 0,
          mat: b.mat, fixed: !!b.fixed, hp: m.hp, maxHp: m.hp, mass, invMass: 1 / mass, invInertia: 1 / inertia,
          sleeping: true, sleepT: 0, seed: (i * 7919) % 97
        };
      });
      this.enemies = level.enemies.map((e, i) => {
        const d = WF.ENEMIES[e.kind];
        return {
          id: i, kind: e.kind, x: e.x, y: e.y, vx: 0, vy: 0, radius: d.radius, hp: d.hp, maxHp: d.hp,
          score: d.score, sleeping: true, sleepT: 0, blink: Math.random() * 3, hurtT: 0, rot: 0
        };
      });
      this.totalEnemies = this.enemies.length;
      this.queue = level.ammo.slice();
      this.projectiles = [];
      this.bird = null;
      this.loadNext();
    }

    /* Deep copy of the simulation state (used by the test bot to look ahead). */
    clone() {
      const g = Object.create(Game.prototype);
      Object.assign(g, this);
      g.hooks = {};
      const cp = a => a.map(o => Object.assign({}, o));
      g.blocks = cp(this.blocks); g.enemies = cp(this.enemies); g.projectiles = cp(this.projectiles);
      g.projectiles.forEach(p => { if (p.pierced) p.pierced = p.pierced.slice(); });
      g.pending = cp(this.pending); g.queue = this.queue.slice();
      g.bird = this.bird ? Object.assign({}, this.bird) : null;
      g.particles = []; g.floatTexts = []; g.rings = []; g.trail = []; g.lastTrail = [];
      g.drag = Object.assign({}, this.drag);
      return g;
    }

    rand() {
      let t = (this.rngState += 0x6D2B79F5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    sleepAll() {
      this.blocks.forEach(b => { if (!b.fixed) { b.sleeping = true; b.vx = 0; b.vy = 0; b.omega = 0; } });
      this.enemies.forEach(e => { e.sleeping = true; e.vx = 0; e.vy = 0; });
    }

    sfx(name, arg) { if (this.hooks.sfx) this.hooks.sfx(name, arg); }
    ammoLeft() { return this.queue.length + (this.bird ? 1 : 0); }
    flying() { return this.projectiles.find(p => !p.isQuill && !p.abilityUsed && !p.spent); }
    activeProjectile() { return this.projectiles.find(p => !p.isQuill); }

    loadNext() {
      this.drag = { x: SX, y: SY };
      this.shotTimer = 0;
      if (!this.queue.length) { this.bird = null; return; }
      const kind = this.queue.shift(), d = WF.WILDLIFE[kind];
      this.bird = { kind, x: SX, y: SY, vx: 0, vy: 0, radius: d.radius, mass: d.mass, age: 0, rot: 0, isQuill: false, abilityUsed: false, spent: false };
    }

    // ------------------------------------------------------------ input
    startDrag(wx, wy) {
      if (this.ended || !this.bird) return false;
      if (Math.hypot(wx - SX, wy - SY) > 90) return false;
      this.dragging = true;
      this.moveDrag(wx, wy);
      return true;
    }
    moveDrag(wx, wy) {
      if (!this.dragging || !this.bird) return;
      let dx = wx - SX, dy = wy - SY;
      const dist = Math.hypot(dx, dy);
      if (dist > C.MAX_PULL) { dx = dx / dist * C.MAX_PULL; dy = dy / dist * C.MAX_PULL; }
      if (SY + dy > GROUND_Y - 6) dy = GROUND_Y - 6 - SY;
      this.drag.x = SX + dx; this.drag.y = SY + dy;
      this.bird.x = this.drag.x; this.bird.y = this.drag.y;
    }
    release() {
      if (!this.dragging) return false;
      this.dragging = false;
      const dx = SX - this.drag.x, dy = SY - this.drag.y;
      if (Math.hypot(dx, dy) < 18) {
        if (this.bird) { this.bird.x = SX; this.bird.y = SY; }
        this.drag = { x: SX, y: SY };
        return false;
      }
      return this.launch(dx, dy);
    }
    launch(dx, dy) {
      if (!this.bird || this.ended) return false;
      const p = this.bird;
      p.vx = dx * C.LAUNCH_POWER; p.vy = dy * C.LAUNCH_POWER;
      p.y = Math.min(p.y, GROUND_Y - p.radius - 1); // a steep pull must not start inside the ground
      this.projectiles.push(p);
      this.bird = null;
      this.settleTimer = 0; this.shotTimer = 0; this.shotsFired++;
      if (this.trail.length) this.lastTrail = this.trail;
      this.trail = [];
      this.sfx('launch');
      return true;
    }
    tap() {
      const p = this.flying();
      if (!p || this.ended) return false;
      this.triggerAbility(p);
      return true;
    }

    // -------------------------------------------------------- abilities
    triggerAbility(p) {
      p.abilityUsed = true;
      this.sfx('ability', p.kind);
      this.text(p.x, p.y - 30, WF.WILDLIFE[p.kind].ability.toUpperCase() + '!', '#fde047');
      if (p.kind === 'beaver') {
        const spd = Math.hypot(p.vx, p.vy) || 400;
        p.vx = p.vx / spd * 980; p.vy = p.vy / spd * 980 * 0.55;
        this.burst(p.x, p.y, '#d97706', 14);
      } else if (p.kind === 'falcon') {
        p.vx = (p.vx < 0 ? -1 : 1) * Math.max(240, Math.min(480, Math.abs(p.vx) * 0.55)); p.vy = 920;
        this.burst(p.x, p.y, '#38bdf8', 16);
      } else if (p.kind === 'porcupine') {
        [-0.24, 0, 0.24].forEach(a => {
          const c = Math.cos(a), s = Math.sin(a);
          this.projectiles.push({
            kind: 'porcupine', x: p.x + 12, y: p.y, vx: (p.vx * c - p.vy * s) * 1.25, vy: (p.vx * s + p.vy * c) * 1.25,
            radius: 8, mass: 1.05, age: 0, rot: 0, isQuill: true, abilityUsed: true, spent: false, pierceLeft: 2
          });
        });
        this.burst(p.x, p.y, '#a8a29e', 14);
      } else if (p.kind === 'turtle') {
        p.vx *= 0.15; p.vy = 1100;
        this.burst(p.x, p.y, '#22c55e', 16);
      } else if (p.kind === 'skunk') {
        this.explode(p.x, p.y, 175, 165, '#4ade80', 'PEW!!', 'skunk');
        p.vx *= 0.25; p.vy = Math.max(p.vy, 0) * 0.5; // the skunk is spent: it drops where it burst instead of flying on
      } else if (p.kind === 'grizzly') {
        this.explode(p.x, p.y, 145, 135, '#f59e0b', 'ROAR!!', 'grizzly');
        p.vy = Math.max(p.vy, 720);
      }
    }

    explode(ex, ey, radius, dmg, color, label, attacker) {
      this.sfx('explode');
      if (this.hooks.shake) this.hooks.shake(radius / 14);
      this.burst(ex, ey, color, 28);
      this.rings.push({ x: ex, y: ey, r: 10, max: radius, color, life: 0.45 });
      this.text(ex, ey - 24, label, '#f87171');
      this.wakeAll();
      this.blocks.forEach(b => {
        if (b.fixed) return;
        const dx = b.x - ex, dy = b.y - ey, dist = Math.hypot(dx, dy);
        if (dist >= radius) return;
        const f = 1 - dist / radius, nx = dist > 1 ? dx / dist : 0, ny = dist > 1 ? dy / dist : -1;
        b.vx += nx * 580 * f; b.vy += (ny * 580 - 160) * f; b.omega += (this.rand() - 0.5) * 8 * f;
        this.damageBlock(b, dmg * f, attacker);
      });
      this.enemies.forEach(e => {
        const dx = e.x - ex, dy = e.y - ey, dist = Math.hypot(dx, dy);
        if (dist >= radius) return;
        const f = 1 - dist / radius, nx = dist > 1 ? dx / dist : 0, ny = dist > 1 ? dy / dist : -1;
        e.vx += nx * 500 * f; e.vy += (ny * 500 - 150) * f;
        this.damageEnemy(e, dmg * 0.9 * f);
      });
    }

    damageBlock(b, dmg, attacker) {
      if (b.hp <= 0 || b.fixed) return;
      let mult = 1;
      if (attacker === 'beaver' && b.mat === 'wood') mult = 2.0;
      else if (attacker === 'falcon' && b.mat === 'glass') mult = 2.6;
      else if (attacker === 'turtle' && b.mat === 'concrete') mult = 2.4;
      else if (attacker === 'grizzly' && b.mat === 'steel') mult = 2.5;
      else if (attacker === 'skunk' && (b.mat === 'wood' || b.mat === 'glass')) mult = 1.6;
      const d = dmg * mult;
      b.hp -= d;
      this.score += Math.round(Math.min(d, b.maxHp) * 1.5);
      if (b.hp <= 0) {
        const m = WF.MATERIALS[b.mat];
        this.score += m.score;
        this.burst(b.x, b.y, m.color, 14, b.mat);
        this.sfx('break', b.mat);
        this.wakeAll();
        if (b.mat === 'tnt') {
          this.pending.push({ t: 0.03, x: b.x, y: b.y });
        }
      }
    }

    damageEnemy(e, dmg) {
      if (e.hp <= 0) return;
      e.hp -= dmg;
      e.hurtT = 0.35;
      if (e.hp <= 0) {
        this.score += e.score;
        this.sfx('enemyDown');
        this.burst(e.x, e.y, WF.ENEMIES[e.kind].hat, 16);
        const quips = ['VETOED!', 'PERMIT DENIED!', 'FIRED!', 'ZONING REJECTED!', 'OVERRULED!'];
        this.text(e.x, e.y - 25, quips[Math.floor(Math.random() * quips.length)], '#4ade80');
        this.text(e.x, e.y - 48, '+' + e.score, '#fde68a');
      } else {
        this.sfx('ouch');
      }
    }

    wakeAll() {
      this.blocks.forEach(b => { b.sleeping = false; b.sleepT = 0; });
      this.enemies.forEach(e => { e.sleeping = false; e.sleepT = 0; });
    }
    wakeNear(x, y, rad) {
      this.blocks.forEach(b => { if (b.sleeping && Math.hypot(b.x - x, b.y - y) < rad) { b.sleeping = false; b.sleepT = 0; } });
      this.enemies.forEach(e => { if (e.sleeping && Math.hypot(e.x - x, e.y - y) < rad) { e.sleeping = false; e.sleepT = 0; } });
    }

    burst(x, y, color, count, mat) {
      if (this.particles.length > 400) return;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2, s = 80 + Math.random() * 260;
        this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 90, size: 3 + Math.random() * 5, color, life: 0.4 + Math.random() * 0.45, rot: Math.random() * 6, shard: mat === 'glass' });
      }
    }
    text(x, y, text, color) { this.floatTexts.push({ x, y, text, color, life: 1.1 }); }

    // ------------------------------------------------------------- step
    step(dt) {
      this.time += dt;
      if (this.ended) { this.stepFx(dt); return; } // result is final: nothing may change the score or the developers
      for (let i = this.pending.length - 1; i >= 0; i--) {
        const q = this.pending[i];
        q.t -= dt;
        if (q.t <= 0) { this.pending.splice(i, 1); this.explode(q.x, q.y, 190, 210, '#ef4444', 'KABOOM!'); }
      }
      this.stepBlocks(dt);
      this.stepProjectiles(dt);
      this.stepEnemies(dt);
      this.separateEnemies();
      this.blocks = this.blocks.filter(b => b.hp > 0);
      this.enemies = this.enemies.filter(e => e.hp > 0);
      this.stepFx(dt);
      this.stepRules(dt);
    }

    stepBlocks(dt) {
      const blocks = this.blocks, sub = 4, sdt = dt / sub;
      for (let s = 0; s < sub; s++) {
        for (let i = 0; i < blocks.length; i++) {
          const b = blocks[i];
          if (b.hp <= 0 || b.sleeping || b.fixed) continue;
          b.vy += GRAVITY * sdt;
          b.x += b.vx * sdt; b.y += b.vy * sdt; b.angle += b.omega * sdt;
          b.vx *= 0.999; b.omega *= 0.995;
          if (b.x < -300 || b.x > C.WORLD_W + 300) this.damageBlock(b, b.hp + 1);
        }
        for (let iter = 0; iter < 8; iter++) {
          for (let i = 0; i < blocks.length; i++) {
            const b = blocks[i];
            if (b.hp <= 0 || b.sleeping || b.fixed) continue;
            const cs = corners(b);
            let maxPen = 0;
            for (let k = 0; k < 4; k++) {
              const pen = cs[k].y - GROUND_Y;
              if (pen > -0.5) {
                if (pen > maxPen) maxPen = pen;
                GROUND_BODY.x = cs[k].x; GROUND_BODY.y = GROUND_Y;
                const imp = applyContact(GROUND_BODY, b, 0, -1, cs[k].x, GROUND_Y);
                if (iter === 0 && imp > 190) { this.damageBlock(b, (imp - 160) * 0.14); this.sfx('thud', imp); }
              }
            }
            if (iter === 0 && maxPen > 0.35) b.y -= (maxPen - 0.35) * 0.8;
          }
          for (let i = 0; i < blocks.length; i++) {
            const a = blocks[i];
            if (a.hp <= 0) continue;
            for (let j = i + 1; j < blocks.length; j++) {
              const b = blocks[j];
              if (b.hp <= 0) continue;
              if ((a.sleeping || a.fixed) && (b.sleeping || b.fixed)) continue;
              const reach = (a.w + a.h + b.w + b.h) * 0.6;
              if (Math.abs(a.x - b.x) > reach || Math.abs(a.y - b.y) > reach) continue;
              const col = satOBB(a, b);
              if (!col) continue;
              if ((a.sleeping || b.sleeping) && Math.hypot(a.vx - b.vx, a.vy - b.vy) > 40) {
                a.sleeping = false; a.sleepT = 0; b.sleeping = false; b.sleepT = 0; // wake first so the sleeper takes the impulse
              }
              if (iter === 0) {
                const aim = im(a), bim = im(b), sum = aim + bim;
                if (sum > 0) {
                  const corr = Math.max(0, col.overlap - 0.35) * 0.6 / sum;
                  a.x -= col.nx * corr * aim; a.y -= col.ny * corr * aim;
                  b.x += col.nx * corr * bim; b.y += col.ny * corr * bim;
                }
              }
              let peak = 0;
              for (let k = 0; k < col.pts.length; k++) {
                const v = applyContact(a, b, col.nx, col.ny, col.pts[k].x, col.pts[k].y);
                if (v > peak) peak = v;
              }
              if (peak > 60) {
                if (a.sleeping) { a.sleeping = false; a.sleepT = 0; }
                if (b.sleeping) { b.sleeping = false; b.sleepT = 0; }
              }
              if (iter === 0 && peak > 145) {
                this.damageBlock(a, (peak - 120) * 0.12);
                this.damageBlock(b, (peak - 120) * 0.12);
                this.sfx('thud', peak);
              }
            }
          }
        }
      }
      for (let i = 0; i < blocks.length; i++) {
        const b = blocks[i];
        if (b.hp <= 0 || b.sleeping || b.fixed) continue;
        if (Math.hypot(b.vx, b.vy) < 16 && Math.abs(b.omega) < 0.15) {
          b.sleepT += dt;
          if (b.sleepT > 0.45) { b.sleeping = true; b.vx = 0; b.vy = 0; b.omega = 0; }
        } else b.sleepT = 0;
      }
    }

    stepProjectiles(dt) {
      const ps = this.projectiles;
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i];
        p.age += dt;
        p.vy += GRAVITY * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        const spd = Math.hypot(p.vx, p.vy);
        p.rot += (p.vx / Math.max(12, p.radius)) * dt * 0.6;
        if (!p.isQuill && !p.spent && spd > 100) {
          const last = this.trail[this.trail.length - 1];
          if (!last || Math.hypot(last.x - p.x, last.y - p.y) > 26) this.trail.push({ x: p.x, y: p.y });
        }
        if (p.y + p.radius >= GROUND_Y && p.vy >= 0) { // never bounce something that is still travelling upward
          p.y = GROUND_Y - p.radius;
          if (Math.abs(p.vy) > 90) { this.sfx('hit', 'ground'); if (!p.spent) this.burst(p.x, GROUND_Y, '#5a8f3c', 6); }
          p.spent = true;
          p.vy = Math.abs(p.vy) < 40 ? 0 : p.vy * -0.42;
          p.vx *= Math.pow(0.18, dt);
          if (Math.abs(p.vx) < 12) p.vx = 0;
        }
        for (let j = 0; j < this.blocks.length; j++) {
          const b = this.blocks[j];
          if (b.hp <= 0) continue;
          const cos = Math.cos(-b.angle), sin = Math.sin(-b.angle), dx = p.x - b.x, dy = p.y - b.y;
          const lx = dx * cos - dy * sin, ly = dx * sin + dy * cos, hw = b.w * 0.5, hh = b.h * 0.5;
          const cx = Math.max(-hw, Math.min(hw, lx)), cy = Math.max(-hh, Math.min(hh, ly));
          const qx = lx - cx, qy = ly - cy, dist = Math.hypot(qx, qy);
          if (dist >= p.radius) continue;
          if (!b.fixed) { b.sleeping = false; b.sleepT = 0; this.wakeNear(b.x, b.y, 140); }
          const rvx = p.vx - b.vx, rvy = p.vy - b.vy, impact = Math.hypot(rvx, rvy);
          if (p.isQuill && p.pierced && p.pierced.indexOf(b.id) >= 0) continue; // already passed through this block
          if (p.isQuill && p.pierceLeft > 0 && (b.mat === 'wood' || b.mat === 'glass')) {
            p.pierceLeft--; (p.pierced = p.pierced || []).push(b.id);
            this.sfx('hit', b.mat);
            this.damageBlock(b, 55, 'porcupine');
            this.burst(p.x, p.y, WF.MATERIALS[b.mat].color, 7, b.mat);
            p.vx *= 0.85; p.vy *= 0.85;
            continue;
          }
          const nlx = dist > 0.001 ? qx / dist : 0, nly = dist > 0.001 ? qy / dist : -1;
          const wc = Math.cos(b.angle), ws = Math.sin(b.angle);
          const nx = nlx * wc - nly * ws, ny = nlx * ws + nly * wc, overlap = p.radius - dist;
          const share = b.fixed ? 1 : 0.7;
          p.x += nx * overlap * share; p.y += ny * overlap * share;
          if (!b.fixed) { b.x -= nx * overlap * 0.3; b.y -= ny * overlap * 0.3; }
          const vn = rvx * nx + rvy * ny, bInv = b.fixed ? 0 : b.invMass;
          if (vn < 0) {
            const jImp = -(1 + 0.35) * vn / (1 / p.mass + bInv);
            p.vx += jImp / p.mass * nx; p.vy += jImp / p.mass * ny;
            if (!b.fixed) {
              b.vx -= jImp * bInv * nx; b.vy -= jImp * bInv * ny;
              const crx = p.x - nx * p.radius - b.x, cry = p.y - ny * p.radius - b.y; // contact point, world space
              b.omega -= (crx * ny - cry * nx) * jImp * b.invInertia * 0.6; // a high hit tips the top away from the shooter
            }
          }
          if (impact > 75) {
            p.spent = true;
            this.sfx('hit', b.mat);
            this.damageBlock(b, impact * p.mass * C.BLOCK_DMG, p.kind);
            this.burst(p.x - nx * p.radius, p.y - ny * p.radius, WF.MATERIALS[b.mat].color, 5, b.mat);
            if (this.hooks.shake && !p.isQuill) this.hooks.shake(Math.min(6, impact * p.mass / 500));
          }
        }
        for (let j = 0; j < this.enemies.length; j++) {
          const e = this.enemies[j];
          if (e.hp <= 0) continue;
          const dx = p.x - e.x, dy = p.y - e.y, dist = Math.hypot(dx, dy);
          if (dist >= p.radius + e.radius) continue;
          e.sleeping = false; e.sleepT = 0;
          this.wakeNear(e.x, e.y, 90);
          const nx = dist > 0.001 ? dx / dist : 0, ny = dist > 0.001 ? dy / dist : -1, overlap = p.radius + e.radius - dist;
          p.x += nx * overlap * 0.5; p.y += ny * overlap * 0.5;
          e.x -= nx * overlap * 0.5; e.y -= ny * overlap * 0.5;
          const impact = Math.hypot(p.vx - e.vx, p.vy - e.vy);
          e.vx += p.vx * 0.45; e.vy += p.vy * 0.45;
          p.vx *= 0.65; p.vy *= 0.65;
          if (impact > 60) { p.spent = true; this.damageEnemy(e, impact * p.mass * C.ENEMY_DMG); }
        }
        if (p.age > 8 || p.x > C.WORLD_W + 200 || p.x < -200) ps.splice(i, 1);
      }
    }

    stepEnemies(dt) {
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        e.blink -= dt;
        if (e.blink < -0.15) e.blink = 2 + Math.random() * 3;
        if (e.hurtT > 0) e.hurtT -= dt;
        if (e.hp <= 0) continue;
        if (e.sleeping) {
          for (let j = 0; j < this.blocks.length; j++) {
            const b = this.blocks[j];
            if (!b.sleeping && !b.fixed && Math.hypot(b.vx, b.vy) > 30 && Math.hypot(b.x - e.x, b.y - e.y) < 110) { e.sleeping = false; e.sleepT = 0; break; }
          }
          if (e.sleeping) continue;
        }
        e.vy += GRAVITY * dt;
        e.x += e.vx * dt; e.y += e.vy * dt;
        e.rot += e.vx / e.radius * dt;
        e.vx *= 0.96;
        if (e.x < -200 || e.x > C.WORLD_W + 200) { this.damageEnemy(e, 9999); continue; }
        if (e.y + e.radius >= GROUND_Y) {
          const impact = Math.abs(e.vy);
          e.y = GROUND_Y - e.radius;
          e.vy = e.vy > 60 ? -e.vy * 0.2 : 0;
          e.vx *= 0.82;
          if (impact > 200) this.damageEnemy(e, (impact - 170) * 0.18);
        }
        for (let j = 0; j < this.blocks.length; j++) {
          const b = this.blocks[j];
          if (b.hp <= 0) continue;
          const cos = Math.cos(-b.angle), sin = Math.sin(-b.angle), dx = e.x - b.x, dy = e.y - b.y;
          const lx = dx * cos - dy * sin, ly = dx * sin + dy * cos, hw = b.w * 0.5, hh = b.h * 0.5;
          const cx = Math.max(-hw, Math.min(hw, lx)), cy = Math.max(-hh, Math.min(hh, ly));
          const qx = lx - cx, qy = ly - cy, dist = Math.hypot(qx, qy);
          if (dist >= e.radius) continue;
          const relV = Math.hypot(e.vx - b.vx, e.vy - b.vy);
          const nlx = dist > 0.001 ? qx / dist : 0, nly = dist > 0.001 ? qy / dist : -1;
          const wc = Math.cos(b.angle), ws = Math.sin(b.angle);
          const nx = nlx * wc - nly * ws, ny = nlx * ws + nly * wc;
          e.x += nx * (e.radius - dist); e.y += ny * (e.radius - dist);
          if (ny < -0.45 && e.vy > 0) { e.vy = 0; e.vx *= 0.9; }
          if (relV > 130) this.damageEnemy(e, (relV - 110) * 0.2);
        }
        if (Math.hypot(e.vx, e.vy) < 18) {
          e.sleepT += dt;
          if (e.sleepT > 0.45) { e.sleeping = true; e.vx = 0; e.vy = 0; }
        } else e.sleepT = 0;
      }
    }

    /* Developers are solid to each other: push overlapping pairs apart. */
    separateEnemies() {
      const es = this.enemies;
      for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) {
        const a = es[i], b = es[j];
        if (a.hp <= 0 || b.hp <= 0 || (a.sleeping && b.sleeping)) continue;
        const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy), min = a.radius + b.radius;
        if (dist >= min || dist < 0.001) continue;
        const nx = dx / dist, ny = dy / dist, push = (min - dist) / 2;
        a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
        const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rv < 0) { a.vx += nx * rv * 0.5; a.vy += ny * rv * 0.5; b.vx -= nx * rv * 0.5; b.vy -= ny * rv * 0.5; }
        if (a.sleeping !== b.sleeping && Math.abs(rv) > 30) { a.sleeping = false; b.sleeping = false; a.sleepT = 0; b.sleepT = 0; }
      }
    }

    stepFx(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.vy += 450 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 6; p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.floatTexts.length - 1; i >= 0; i--) {
        const f = this.floatTexts[i];
        f.y -= 42 * dt; f.life -= dt;
        if (f.life <= 0) this.floatTexts.splice(i, 1);
      }
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.life -= dt; r.r += (r.max - r.r) * Math.min(1, dt * 9);
        if (r.life <= 0) this.rings.splice(i, 1);
      }
    }

    stepRules(dt) {
      if (this.ended) return;
      if (this.enemies.length === 0) {
        if (this.winDelay < 0) this.winDelay = 1.1;
        this.winDelay -= dt;
        if (this.winDelay <= 0) this.finish(true);
        return;
      }
      if (!this.bird) this.shotTimer += dt; else this.shotTimer = 0;
      const moving = this.projectiles.some(p => Math.hypot(p.vx, p.vy) > 35)
        || this.blocks.some(b => !b.sleeping && !b.fixed && Math.hypot(b.vx, b.vy) > 45)
        || this.enemies.some(e => !e.sleeping && Math.hypot(e.vx, e.vy) > 45)
        || this.pending.length > 0
        || this.blocks.some(b => !b.sleeping && !b.fixed) // anything still tumbling or rotating counts as moving
        || this.enemies.some(e => !e.sleeping);
      if (!this.bird && (!moving || this.shotTimer > 14)) {
        this.settleTimer += dt;
        if (this.settleTimer > 0.8 || this.shotTimer > 15) {
          if (moving) this.sleepAll(); // safety cap reached: freeze what is left, judge the scene as it stands
          this.projectiles = [];
          this.settleTimer = 0;
          if (this.queue.length) this.loadNext(); else this.finish(false);
        }
      } else this.settleTimer = 0;
    }

    finish(won) {
      this.ended = true;
      const remaining = this.ammoLeft();
      const bonus = won ? remaining * C.UNUSED_BONUS : 0;
      this.score += bonus;
      let stars = 0;
      if (won) {
        stars = 1;
        if (this.score >= this.level.stars[2]) stars = 3;
        else if (this.score >= this.level.stars[1]) stars = 2;
      }
      this.result = { won, stars, score: this.score, bonus, remaining, enemiesLeft: this.enemies.length };
      this.sfx(won ? 'win' : 'lose');
      if (this.hooks.end) this.hooks.end(this.result);
    }
  }

  WF.Game = Game;
  WF.physics = { corners };
})();
