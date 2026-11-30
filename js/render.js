/* Wild Fury — canvas rendering. Everything is drawn in code; there are no image files.
 * Copyright (C) 2026 BREWDad Labs. SPDX-License-Identifier: AGPL-3.0-only */
(function () {
  'use strict';
  const WF = window.WF;
  const C = WF.C, G = C.GROUND_Y, SX = C.SLING_X, SY = C.SLING_Y;
  const TAU = Math.PI * 2;
  let ctx = null;

  const SKY = {
    meadow: ['#4cc3f7', '#c9efff'], suburb: ['#6aa9f8', '#e3efff'], wetland: ['#39cbb8', '#d4faf3'],
    city: ['#7189a6', '#d5dee9'], skyline: ['#51607a', '#aab6c8'], sunset: ['#5b2a4e', '#ff9d5c']
  };
  const circle = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); };
  const ell = (x, y, rx, ry, rot) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU); };
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  const hash = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

  // ------------------------------------------------------------ background
  function background(biome, view, time) {
    const [top, bot] = SKY[biome] || SKY.meadow;
    const g = ctx.createLinearGradient(0, -500, 0, G);
    g.addColorStop(0, top); g.addColorStop(1, bot);
    ctx.fillStyle = g;
    ctx.fillRect(view.camX - 50, -1200, view.viewW + 100, 1200 + G);

    const far = view.camX * 0.6, mid = view.camX * 0.3;
    // sun or moon
    ctx.fillStyle = biome === 'sunset' ? 'rgba(255,214,150,0.9)' : 'rgba(255,255,255,0.55)';
    circle(far + 880, biome === 'sunset' ? 430 : 130, biome === 'sunset' ? 90 : 46); ctx.fill();
    // clouds
    ctx.fillStyle = biome === 'sunset' ? 'rgba(255,190,150,0.35)' : 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 6; i++) {
      const cx = far + ((i * 370 + time * (6 + i)) % 2300) - 200, cy = 70 + hash(i) * 190, s = 0.7 + hash(i + 9) * 0.7;
      ell(cx, cy, 60 * s, 20 * s); ctx.fill();
      ell(cx + 34 * s, cy - 12 * s, 40 * s, 18 * s); ctx.fill();
      ell(cx - 36 * s, cy - 6 * s, 34 * s, 15 * s); ctx.fill();
    }
    // far hills (wild side) fading into skyline (construction side)
    ctx.fillStyle = biome === 'sunset' ? 'rgba(60,20,50,0.45)' : 'rgba(40,90,70,0.28)';
    ctx.beginPath(); ctx.moveTo(far - 300, G);
    for (let x = -300; x <= 2100; x += 60) ctx.lineTo(far + x, G - 90 - Math.sin(x * 0.006) * 50 - Math.sin(x * 0.017) * 22);
    ctx.lineTo(far + 2100, G); ctx.fill();
    ctx.fillStyle = biome === 'sunset' ? 'rgba(45,15,35,0.55)' : 'rgba(30,41,59,0.2)';
    for (let i = 0; i < 12; i++) {
      const x = mid + 640 + i * 105, h = 120 + hash(i + 3) * 230, w = 62 + hash(i + 40) * 30;
      ctx.fillRect(x, G - h, w, h);
      if (i % 4 === 1) { // crane
        ctx.fillRect(x + w / 2 - 3, G - h - 70, 6, 70);
        ctx.fillRect(x + w / 2 - 40, G - h - 70, 120, 5);
        ctx.fillRect(x + w / 2 + 70, G - h - 66, 2, 30);
      }
    }
    // surviving trees behind the slingshot
    for (let i = 0; i < 5; i++) {
      const x = mid * 0.6 - 60 + i * 74 + hash(i + 70) * 20, h = 110 + hash(i + 20) * 70;
      ctx.fillStyle = '#5b3b22'; ctx.fillRect(x - 5, G - h * 0.45, 10, h * 0.45);
      ctx.fillStyle = biome === 'sunset' ? '#3f5f3a' : '#2f8f4e';
      ctx.beginPath(); ctx.moveTo(x, G - h); ctx.lineTo(x + 34, G - h * 0.35); ctx.lineTo(x - 34, G - h * 0.35); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x, G - h * 0.8); ctx.lineTo(x + 42, G - h * 0.18); ctx.lineTo(x - 42, G - h * 0.18); ctx.fill();
    }
    // stumps where the forest was
    for (let x = 400; x < 720; x += 105) {
      ctx.fillStyle = '#6b4526'; ctx.fillRect(x, G - 20, 26, 20);
      ctx.fillStyle = '#d9b184'; ell(x + 13, G - 20, 13, 4); ctx.fill();
      ctx.strokeStyle = '#a97c50'; ctx.lineWidth = 1; ell(x + 13, G - 20, 7, 2); ctx.stroke();
    }
    // ground
    const wet = biome === 'wetland';
    ctx.fillStyle = wet ? '#4d7c2a' : biome === 'sunset' ? '#3f6b35' : '#3fa34d';
    ctx.fillRect(view.camX - 50, G, view.viewW + 100, 20);
    ctx.fillStyle = wet ? '#3f6b22' : '#2f8a3f';
    for (let x = Math.floor((view.camX - 50) / 22) * 22; x < view.camX + view.viewW + 50; x += 22) {
      ctx.beginPath(); ctx.moveTo(x, G + 1); ctx.lineTo(x + 5, G - 7 - hash(x) * 5); ctx.lineTo(x + 10, G + 1); ctx.fill();
    }
    ctx.fillStyle = '#4a321e';
    ctx.fillRect(view.camX - 50, G + 20, view.viewW + 100, 600);
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    for (let x = Math.floor((view.camX - 50) / 90) * 90; x < view.camX + view.viewW + 50; x += 90) {
      ell(x + hash(x) * 60, G + 44 + hash(x + 5) * 60, 14, 5); ctx.fill();
    }
  }

  // ---------------------------------------------------------------- blocks
  function block(b, view) {
    const m = WF.MATERIALS[b.mat], hw = b.w / 2, hh = b.h / 2;
    if (b.mat === 'girder') { // crane cables
      ctx.strokeStyle = 'rgba(30,41,59,0.7)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x - hw + 8, b.y - hh); ctx.lineTo(b.x, b.y - hh - 150);
      ctx.moveTo(b.x + hw - 8, b.y - hh); ctx.lineTo(b.x, b.y - hh - 150);
      ctx.moveTo(b.x, b.y - hh - 150); ctx.lineTo(b.x, -1200);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(b.x, b.y); ctx.rotate(b.angle);
    const long = b.w >= b.h;
    ctx.lineWidth = 2; ctx.strokeStyle = m.stroke; ctx.fillStyle = m.color;
    if (b.mat === 'wood') {
      rr(-hw, -hh, b.w, b.h, 3); ctx.fill();
      ctx.strokeStyle = 'rgba(124,74,29,0.45)'; ctx.lineWidth = 1.2;
      for (let i = 1; i <= 2; i++) {
        ctx.beginPath();
        if (long) { const y = -hh + b.h * i / 3; ctx.moveTo(-hw + 4, y); ctx.bezierCurveTo(-hw / 2, y - 2, hw / 2, y + 2, hw - 4, y); }
        else { const x = -hw + b.w * i / 3; ctx.moveTo(x, -hh + 4); ctx.bezierCurveTo(x - 2, -hh / 2, x + 2, hh / 2, x, hh - 4); }
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      if (long) ctx.fillRect(-hw + 2, -hh + 2, b.w - 4, 3); else ctx.fillRect(-hw + 2, -hh + 2, 3, b.h - 4);
      ctx.strokeStyle = m.stroke; ctx.lineWidth = 2; rr(-hw, -hh, b.w, b.h, 3); ctx.stroke();
    } else if (b.mat === 'glass') {
      ctx.globalAlpha = 0.62; rr(-hw, -hh, b.w, b.h, 2); ctx.fill(); ctx.globalAlpha = 1;
      ctx.save(); rr(-hw, -hh, b.w, b.h, 2); ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3;
      const L = Math.max(b.w, b.h);
      for (let k = -1; k <= 1; k += 2) { ctx.beginPath(); ctx.moveTo(-L * 0.5 + k * L * 0.22, L * 0.3); ctx.lineTo(-L * 0.1 + k * L * 0.22, -L * 0.3); ctx.stroke(); }
      ctx.restore();
      ctx.strokeStyle = m.stroke; ctx.lineWidth = 2; rr(-hw, -hh, b.w, b.h, 2); ctx.stroke();
    } else if (b.mat === 'concrete') {
      ctx.fillRect(-hw, -hh, b.w, b.h);
      ctx.fillStyle = 'rgba(71,85,105,0.35)';
      const n = Math.round(b.w * b.h / 260);
      for (let i = 0; i < n; i++) ctx.fillRect(-hw + 3 + hash(b.seed + i) * (b.w - 8), -hh + 3 + hash(b.seed + i * 3 + 1) * (b.h - 8), 2.5, 2.5);
      ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(-hw, -hh, b.w, 3);
      ctx.strokeRect(-hw, -hh, b.w, b.h);
    } else if (b.mat === 'steel') {
      ctx.fillRect(-hw, -hh, b.w, b.h);
      ctx.fillStyle = '#3d4a5c';
      if (long) { ctx.fillRect(-hw, -hh, b.w, 5); ctx.fillRect(-hw, hh - 5, b.w, 5); } else { ctx.fillRect(-hw, -hh, 5, b.h); ctx.fillRect(hw - 5, -hh, 5, b.h); }
      ctx.fillStyle = '#cbd5e1';
      const L = long ? b.w : b.h, cnt = Math.max(2, Math.round(L / 34));
      for (let i = 0; i < cnt; i++) { const t = -L / 2 + 9 + i * (L - 18) / (cnt - 1); if (long) circle(t, 0, 1.8); else circle(0, t, 1.8); ctx.fill(); }
      ctx.strokeRect(-hw, -hh, b.w, b.h);
    } else if (b.mat === 'tnt') {
      rr(-hw, -hh, b.w, b.h, 9); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#facc15'; ctx.fillRect(-hw + 2, -7, b.w - 4, 14);
      ctx.fillStyle = '#7f1d1d'; ctx.font = '900 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('FUEL', 0, 0.5);
      ctx.fillStyle = '#9ca3af'; ctx.fillRect(-6, -hh - 5, 12, 6);
    } else if (b.mat === 'rock') {
      ctx.fillRect(-hw, -hh, b.w, b.h);
      ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 2;
      for (let y = -hh + 22; y < hh; y += 24) { ctx.beginPath(); ctx.moveTo(-hw, y); ctx.bezierCurveTo(-hw / 3, y + 6, hw / 3, y - 6, hw, y + 2); ctx.stroke(); }
      ctx.fillStyle = '#3fa34d'; rr(-hw - 3, -hh - 4, b.w + 6, 12, 5); ctx.fill();
      ctx.strokeStyle = m.stroke; ctx.lineWidth = 2; ctx.strokeRect(-hw, -hh + 6, b.w, b.h - 6);
    } else if (b.mat === 'girder') {
      ctx.fillRect(-hw, -hh, b.w, b.h);
      ctx.strokeStyle = 'rgba(146,64,14,0.8)'; ctx.lineWidth = 2;
      for (let x = -hw; x < hw - 1; x += b.h) { const x2 = Math.min(hw, x + b.h); ctx.beginPath(); ctx.moveTo(x, -hh); ctx.lineTo(x2, hh); ctx.moveTo(x2, -hh); ctx.lineTo(x, hh); ctx.stroke(); }
      ctx.strokeStyle = m.stroke; ctx.strokeRect(-hw, -hh, b.w, b.h);
    }
    // damage cracks
    if (b.maxHp !== Infinity && b.mat !== 'tnt') {
      const f = b.hp / b.maxHp;
      if (f < 0.7) {
        ctx.strokeStyle = b.mat === 'glass' ? 'rgba(255,255,255,0.9)' : 'rgba(15,23,42,0.6)'; ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-hw * 0.5, -hh * 0.6); ctx.lineTo(hw * 0.05, -hh * 0.05); ctx.lineTo(-hw * 0.2, hh * 0.3); ctx.moveTo(hw * 0.05, -hh * 0.05); ctx.lineTo(hw * 0.5, hh * 0.25);
        if (f < 0.35) { ctx.moveTo(hw * 0.6, -hh * 0.7); ctx.lineTo(hw * 0.15, -hh * 0.3); ctx.lineTo(hw * 0.4, hh * 0.7); ctx.moveTo(-hw * 0.7, hh * 0.6); ctx.lineTo(-hw * 0.2, hh * 0.3); }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // --------------------------------------------------------------- animals
  function eyes(r, lookX, lookY, angry, scale) {
    const s = scale || 1, ex = r * 0.3, ey = -r * 0.18, er = r * 0.24 * s;
    ctx.fillStyle = '#fff';
    circle(ex - er * 0.95, ey, er); ctx.fill(); circle(ex + er * 0.95, ey, er); ctx.fill();
    ctx.fillStyle = '#0f172a';
    circle(ex - er * 0.95 + lookX * er * 0.4, ey + lookY * er * 0.4, er * 0.5); ctx.fill();
    circle(ex + er * 0.95 + lookX * er * 0.4, ey + lookY * er * 0.4, er * 0.5); ctx.fill();
    if (angry) {
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = Math.max(2, r * 0.13); ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - er * 2.1, ey - er * 1.35); ctx.lineTo(ex - er * 0.15, ey - er * 0.75);
      ctx.moveTo(ex + er * 2.1, ey - er * 1.35); ctx.lineTo(ex + er * 0.15, ey - er * 0.75);
      ctx.stroke();
    }
  }

  /* Draws an animal centred at 0,0 facing right. */
  function animalShape(kind, r, lookX, lookY) {
    const d = WF.WILDLIFE[kind];
    ctx.lineJoin = 'round';
    if (kind === 'beaver') {
      ctx.fillStyle = '#4a2f1a'; ctx.save(); ctx.translate(-r * 1.15, r * 0.35); ctx.rotate(-0.5); ell(0, 0, r * 0.7, r * 0.34); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 1; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * r * 0.2, -r * 0.3); ctx.lineTo(i * r * 0.2 + 4, r * 0.3); ctx.stroke(); } ctx.restore();
      ctx.fillStyle = '#7a4f2a'; circle(-r * 0.55, -r * 0.8, r * 0.26); ctx.fill(); circle(r * 0.35, -r * 0.88, r * 0.26); ctx.fill();
      ctx.fillStyle = d.color; circle(0, 0, r); ctx.fill(); ctx.strokeStyle = '#3b2412'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#d9b48a'; ell(r * 0.35, r * 0.35, r * 0.55, r * 0.42); ctx.fill();
      ctx.fillStyle = '#2b1a0e'; ell(r * 0.5, r * 0.12, r * 0.2, r * 0.13); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
      ctx.fillRect(r * 0.3, r * 0.36, r * 0.2, r * 0.36); ctx.strokeRect(r * 0.3, r * 0.36, r * 0.2, r * 0.36);
      ctx.fillRect(r * 0.5, r * 0.36, r * 0.2, r * 0.36); ctx.strokeRect(r * 0.5, r * 0.36, r * 0.2, r * 0.36);
    } else if (kind === 'falcon') {
      ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.moveTo(-r * 0.7, 0); ctx.lineTo(-r * 1.7, -r * 0.25); ctx.lineTo(-r * 1.5, r * 0.15); ctx.lineTo(-r * 1.75, r * 0.5); ctx.lineTo(-r * 0.6, r * 0.5); ctx.fill();
      ctx.fillStyle = d.color; circle(0, 0, r); ctx.fill(); ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#e2e8f0'; ell(r * 0.2, r * 0.45, r * 0.6, r * 0.42); ctx.fill();
      ctx.fillStyle = '#94a3b8'; for (let i = 0; i < 3; i++) { circle(r * (0.0 + i * 0.22), r * (0.4 + (i % 2) * 0.16), r * 0.06); ctx.fill(); }
      ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.1); ctx.quadraticCurveTo(-r * 1.2, -r * 1.25, -r * 1.45, -r * 0.35); ctx.quadraticCurveTo(-r * 0.9, -r * 0.2, -r * 0.55, r * 0.35); ctx.fill();
      ctx.fillStyle = '#fbbf24'; ctx.strokeStyle = '#b45309'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(r * 0.7, -r * 0.05); ctx.quadraticCurveTo(r * 1.45, r * 0.0, r * 1.25, r * 0.5); ctx.quadraticCurveTo(r * 1.0, r * 0.3, r * 0.68, r * 0.38); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (kind === 'porcupine') {
      ctx.fillStyle = '#e7e0d6'; ctx.strokeStyle = '#44403c'; ctx.lineWidth = 1;
      for (let a = Math.PI * 0.62; a <= Math.PI * 1.62; a += 0.17) {
        const len = r * (0.5 + hash(a * 10) * 0.3);
        ctx.beginPath(); ctx.moveTo(Math.cos(a - 0.09) * r * 0.9, Math.sin(a - 0.09) * r * 0.9); ctx.lineTo(Math.cos(a) * (r + len), Math.sin(a) * (r + len)); ctx.lineTo(Math.cos(a + 0.09) * r * 0.9, Math.sin(a + 0.09) * r * 0.9); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = d.color; circle(0, 0, r); ctx.fill(); ctx.strokeStyle = '#292524'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#d6c7b3'; ell(r * 0.4, r * 0.3, r * 0.52, r * 0.45); ctx.fill();
      ctx.fillStyle = '#1c1917'; circle(r * 0.85, r * 0.22, r * 0.14); ctx.fill();
    } else if (kind === 'turtle') {
      ctx.fillStyle = '#86c98a'; ctx.strokeStyle = '#14532d'; ctx.lineWidth = 2;
      ell(-r * 0.55, r * 0.85, r * 0.25, r * 0.18); ctx.fill(); ctx.stroke(); ell(r * 0.45, r * 0.85, r * 0.25, r * 0.18); ctx.fill(); ctx.stroke();
      ell(r * 0.95, r * 0.05, r * 0.42, r * 0.36); ctx.fill(); ctx.stroke();
      ctx.fillStyle = d.color; circle(0, 0, r); ctx.fill(); ctx.strokeStyle = '#14532d'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.strokeStyle = '#1f6f3d'; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.5; const px = -r * 0.1 + Math.cos(a) * r * 0.42, py = Math.sin(a) * r * 0.42; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
      ctx.closePath(); ctx.stroke();
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.5; ctx.beginPath(); ctx.moveTo(-r * 0.1 + Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42); ctx.lineTo(-r * 0.1 + Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9); ctx.stroke(); }
    } else if (kind === 'skunk') {
      ctx.fillStyle = '#18181b'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-r * 0.6, r * 0.5); ctx.bezierCurveTo(-r * 2.2, r * 0.7, -r * 2.1, -r * 1.7, -r * 0.7, -r * 1.35); ctx.bezierCurveTo(-r * 1.4, -r * 0.9, -r * 1.0, -r * 0.2, -r * 0.4, -r * 0.1); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = r * 0.22; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-r * 0.9, r * 0.25); ctx.bezierCurveTo(-r * 1.8, r * 0.2, -r * 1.7, -r * 1.2, -r * 0.95, -r * 1.15); ctx.stroke();
      ctx.fillStyle = d.color; circle(0, 0, r); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.moveTo(r * 0.75, -r * 0.05); ctx.quadraticCurveTo(r * 0.2, -r * 0.6, -r * 0.2, -r * 0.97); ctx.quadraticCurveTo(-r * 0.75, -r * 0.75, -r * 0.9, -r * 0.3); ctx.quadraticCurveTo(-r * 0.2, -r * 0.5, r * 0.75, -r * 0.05); ctx.fill();
      ctx.fillStyle = '#fda4af'; circle(r * 0.88, r * 0.2, r * 0.13); ctx.fill();
    } else if (kind === 'grizzly') {
      ctx.fillStyle = d.color; ctx.strokeStyle = '#2b1709'; ctx.lineWidth = 2.5;
      circle(-r * 0.6, -r * 0.75, r * 0.3); ctx.fill(); ctx.stroke(); circle(r * 0.45, -r * 0.85, r * 0.3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d9a679'; circle(-r * 0.6, -r * 0.75, r * 0.14); ctx.fill(); circle(r * 0.45, -r * 0.85, r * 0.14); ctx.fill();
      ctx.fillStyle = d.color; circle(0, 0, r); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d9a679'; ell(r * 0.38, r * 0.38, r * 0.5, r * 0.4); ctx.fill();
      ctx.fillStyle = '#1c1008'; ell(r * 0.5, r * 0.18, r * 0.18, r * 0.12); ctx.fill();
      ctx.strokeStyle = '#1c1008'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(r * 0.15, r * 0.5); ctx.quadraticCurveTo(r * 0.45, r * 0.62, r * 0.75, r * 0.46); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(r * 0.24, r * 0.53); ctx.lineTo(r * 0.3, r * 0.72); ctx.lineTo(r * 0.38, r * 0.57); ctx.moveTo(r * 0.55, r * 0.57); ctx.lineTo(r * 0.62, r * 0.72); ctx.lineTo(r * 0.68, r * 0.52); ctx.fill();
    }
    eyes(r, lookX, lookY, true, kind === 'turtle' ? 0.8 : 1);
  }

  function animal(p, bob) {
    ctx.save();
    ctx.translate(p.x, p.y + (bob || 0));
    if (p.isQuill) {
      ctx.rotate(Math.atan2(p.vy, p.vx));
      ctx.fillStyle = '#f5f0e8'; ctx.strokeStyle = '#44403c'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-12, -4); ctx.lineTo(-8, 0); ctx.lineTo(-12, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore(); return;
    }
    const spd = Math.hypot(p.vx || 0, p.vy || 0);
    if (spd > 60 && !p.spent) ctx.rotate(Math.max(-0.9, Math.min(0.9, Math.atan2(p.vy, p.vx))));
    else if (p.spent) ctx.rotate(p.rot || 0);
    const lx = spd > 30 ? p.vx / spd : 0.5, ly = spd > 30 ? p.vy / spd * 0.6 : 0;
    animalShape(p.kind, p.radius, p.spent ? 0.3 : lx, p.spent ? 0 : ly);
    ctx.restore();
  }

  // --------------------------------------------------------------- enemies
  const SKIN = ['#fed7aa', '#f5c9a0', '#e0ac7e', '#c68e5f', '#fde2c4'];
  function enemy(e, game) {
    const d = WF.ENEMIES[e.kind], r = e.radius;
    ctx.save();
    ctx.translate(e.x, e.y);
    if (!e.sleeping) ctx.rotate(Math.max(-0.5, Math.min(0.5, e.rot || 0)) * 0.6);
    const scared = e.hurtT > 0 || !!game.activeProjectile() || e.hp < e.maxHp * 0.5;
    // body
    ctx.fillStyle = d.vest; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, r * 0.25, r * 0.98, 0.1, Math.PI - 0.1); ctx.quadraticCurveTo(0, r * 0.2, r * 0.97, r * 0.35); ctx.fill();
    if (e.kind === 'surveyor' || e.kind === 'foreman') { ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-r * 0.5, r * 0.72); ctx.lineTo(r * 0.5, r * 0.72); ctx.stroke(); }
    else { ctx.fillStyle = e.kind === 'ceo' ? '#dc2626' : '#f43f5e'; ctx.beginPath(); ctx.moveTo(-3, r * 0.5); ctx.lineTo(3, r * 0.5); ctx.lineTo(4.5, r * 0.98); ctx.lineTo(-4.5, r * 0.98); ctx.fill(); }
    // face
    ctx.fillStyle = e.hurtT > 0 ? '#fca5a5' : SKIN[e.id % SKIN.length]; ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 2;
    circle(0, -r * 0.05, r * 0.8); ctx.fill(); ctx.stroke();
    // hard hat
    ctx.fillStyle = d.hat; ctx.strokeStyle = 'rgba(15,23,42,0.75)';
    ctx.beginPath(); ctx.arc(0, -r * 0.42, r * 0.8, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    rr(-r * 1.0, -r * 0.5, r * 2.0, r * 0.2, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(-r * 0.12, -r * 1.2, r * 0.24, r * 0.7);
    if (e.kind === 'ceo') { ctx.fillStyle = '#111827'; ctx.font = `900 ${Math.round(r * 0.5)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', 0, -r * 0.82); }
    // eyes
    const ey = -r * 0.08, ex = r * 0.3;
    if (e.blink > 0 || scared) {
      ctx.fillStyle = '#fff'; const er = scared ? r * 0.2 : r * 0.15;
      circle(-ex, ey, er); ctx.fill(); circle(ex, ey, er); ctx.fill();
      ctx.fillStyle = '#0f172a'; circle(-ex - 1, ey, er * 0.5); ctx.fill(); circle(ex - 1, ey, er * 0.5); ctx.fill();
    } else { ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-ex - 4, ey); ctx.lineTo(-ex + 4, ey); ctx.moveTo(ex - 4, ey); ctx.lineTo(ex + 4, ey); ctx.stroke(); }
    if (e.kind === 'architect') { ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.6; circle(-ex, ey, r * 0.26); ctx.stroke(); circle(ex, ey, r * 0.26); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-ex + r * 0.26, ey); ctx.lineTo(ex - r * 0.26, ey); ctx.stroke(); }
    if (e.kind === 'ceo') { ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 2; circle(ex, ey, r * 0.27); ctx.stroke(); }
    // mouth
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2; ctx.fillStyle = '#7f1d1d';
    if (scared) { ell(0, r * 0.38, r * 0.16, r * 0.2); ctx.fill(); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(r * 0.05, r * 0.2, r * 0.3, 0.2, Math.PI - 0.5); ctx.stroke(); }
    if (e.kind === 'foreman') { ctx.fillStyle = '#44403c'; ell(0, r * 0.2, r * 0.36, r * 0.1); ctx.fill(); }
    if (e.hp < e.maxHp * 0.5) { // bandage
      ctx.fillStyle = '#fef3c7'; ctx.strokeStyle = '#d6b88a'; ctx.lineWidth = 1;
      ctx.save(); ctx.translate(-r * 0.42, r * 0.22); ctx.rotate(-0.5); rr(-7, -3, 14, 6, 2); ctx.fill(); ctx.stroke(); ctx.restore();
    }
    ctx.restore();
    if (e.hp < e.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; rr(e.x - 19, e.y - r - 16, 38, 6, 3); ctx.fill();
      ctx.fillStyle = e.hp < e.maxHp * 0.35 ? '#ef4444' : '#f59e0b'; rr(e.x - 18, e.y - r - 15, 36 * Math.max(0.05, e.hp / e.maxHp), 4, 2); ctx.fill();
    }
  }

  // ------------------------------------------------------------- slingshot
  function slingBack() {
    ctx.strokeStyle = '#5c3a21'; ctx.lineWidth = 13; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(SX + 2, G + 2); ctx.lineTo(SX + 2, SY + 30); ctx.lineTo(SX + 18, SY - 14); ctx.stroke();
  }
  function band(game, front) {
    const b = game.bird, pulled = b && (game.dragging || Math.hypot(b.x - SX, b.y - SY) > 2);
    const ax = front ? SX - 16 : SX + 18, ay = SY - 12;
    ctx.strokeStyle = '#2b1810'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ax, ay);
    if (pulled) ctx.lineTo(b.x - b.radius * 0.7 * Math.sign(SX - b.x || 1), b.y); else ctx.lineTo(SX + 1, SY - 6);
    ctx.stroke();
  }
  function slingFront(game) {
    ctx.strokeStyle = '#7c4f2c'; ctx.lineWidth = 13; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(SX + 2, SY + 30); ctx.lineTo(SX - 16, SY - 14); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(SX - 1, SY + 24); ctx.lineTo(SX - 16, SY - 10); ctx.stroke();
    band(game, true);
  }
  function aim(game) {
    if (!game.dragging || !game.bird) return;
    const vx = (SX - game.drag.x) * C.LAUNCH_POWER, vy = (SY - game.drag.y) * C.LAUNCH_POWER;
    for (let i = 1; i <= 16; i++) {
      const t = i * 0.085, px = game.bird.x + vx * t, py = game.bird.y + vy * t + 0.5 * C.GRAVITY * t * t;
      if (py > G) break;
      ctx.fillStyle = `rgba(255,255,255,${0.9 - i * 0.045})`;
      circle(px, py, 4.2 - i * 0.14); ctx.fill();
    }
  }

  // ------------------------------------------------------------------ main
  function draw(game, view, time) {
    const cv = ctx.canvas;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(view.scale * view.dpr, 0, 0, view.scale * view.dpr, (-view.camX * view.scale + view.shakeX) * view.dpr, (view.offsetY + view.shakeY) * view.dpr);

    background(game.level.biome, view, time);

    game.queue.forEach((kind, i) => {
      const r = WF.WILDLIFE[kind].radius;
      animal({ kind, x: SX - 62 - i * 46, y: G - r, radius: r, vx: 0, vy: 0 }, -Math.abs(Math.sin(time * 3 + i * 1.3)) * 4);
    });
    slingBack();
    if (game.bird) band(game, false);

    game.lastTrail.forEach(t => { ctx.fillStyle = 'rgba(255,255,255,0.28)'; circle(t.x, t.y, 3); ctx.fill(); });
    game.trail.forEach(t => { ctx.fillStyle = 'rgba(255,255,255,0.75)'; circle(t.x, t.y, 3.4); ctx.fill(); });

    game.blocks.forEach(b => { if (b.fixed) block(b, view); });
    game.blocks.forEach(b => { if (!b.fixed) block(b, view); });
    game.enemies.forEach(e => enemy(e, game));
    if (game.bird) animal(game.bird);
    game.projectiles.forEach(p => animal(p));
    slingFront(game);
    aim(game);

    game.rings.forEach(r => {
      ctx.strokeStyle = r.color; ctx.globalAlpha = Math.max(0, r.life * 2); ctx.lineWidth = 8;
      circle(r.x, r.y, r.r); ctx.stroke();
      ctx.fillStyle = r.color; ctx.globalAlpha = Math.max(0, r.life * 0.5); ctx.fill();
    });
    ctx.globalAlpha = 1;
    game.particles.forEach(p => {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
      ctx.fillStyle = p.color;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      if (p.shard) { ctx.beginPath(); ctx.moveTo(-p.size, p.size * 0.6); ctx.lineTo(p.size, 0); ctx.lineTo(-p.size * 0.4, -p.size * 0.8); ctx.fill(); }
      else ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      ctx.restore();
    });
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    game.floatTexts.forEach(f => {
      ctx.globalAlpha = Math.min(1, f.life * 2.5);
      ctx.font = '900 19px system-ui, -apple-system, sans-serif';
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 5; ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
    });
    ctx.globalAlpha = 1;
  }

  /* Draws one animal into a small canvas (menus, unlock cards, icons). */
  function portrait(canvas, kind, bg) {
    const c = canvas.getContext('2d'), w = canvas.width, h = canvas.height, prev = ctx;
    ctx = c;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h);
    if (bg) { c.fillStyle = bg; c.fillRect(0, 0, w, h); }
    const r = WF.WILDLIFE[kind].radius, s = Math.min(w, h) / (r * 4.2);
    c.translate(w * 0.56, h * 0.54); c.scale(s, s);
    animalShape(kind, r, 0.5, 0);
    ctx = prev;
  }

  WF.Render = { init(canvas) { ctx = canvas.getContext('2d'); }, draw, portrait };
})();
