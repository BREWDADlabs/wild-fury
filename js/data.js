/* Wild Fury — shared constants and definitions
 * Copyright (C) 2026 BREWDad Labs. SPDX-License-Identifier: AGPL-3.0-only */
(function () {
  'use strict';
  const WF = (window.WF = window.WF || {});

  WF.C = {
    WORLD_W: 1700, WORLD_H: 720, GROUND_Y: 600,
    SLING_X: 220, SLING_Y: 495,
    LAUNCH_POWER: 9.0, MAX_PULL: 125, GRAVITY: 780,
    BLOCK_DMG: 0.05, ENEMY_DMG: 0.08, // damage = impact speed x mass x this. 0.05: only turtle and grizzly one-shot concrete, only grizzly one-shots steel
    UNUSED_BONUS: 3000
  };

  WF.WILDLIFE = {
    beaver:    { name: 'Barnaby Beaver',    radius: 20, mass: 2.2, color: '#9a6a3a', ability: 'Timber Dash', desc: 'Tap mid-air to chomp-dash forward. Double damage to wood.', strong: 'wood' },
    falcon:    { name: 'Pip Falcon',        radius: 17, mass: 1.6, color: '#475569', ability: 'Mach Dive',   desc: 'Tap mid-air to dive almost straight down. Lob it over a wall, then drop it on the other side. Shatters glass.', strong: 'glass' },
    porcupine: { name: 'Bramble Porcupine', radius: 19, mass: 1.9, color: '#6b5d52', ability: 'Quill Burst', desc: 'Tap mid-air to fire 3 quills that pierce wood and glass.', strong: 'wood & glass' },
    turtle:    { name: 'Sheldon Turtle',    radius: 23, mass: 3.4, color: '#2f9e55', ability: 'Shell Slam',  desc: 'Tap mid-air to drop straight down. Crushes concrete.', strong: 'concrete' },
    skunk:     { name: 'Spritz Skunk',      radius: 20, mass: 2.1, color: '#27272a', ability: 'Stink Bomb',  desc: 'Tap mid-air for an area blast that flings debris.', strong: 'wood, glass and clusters' },
    grizzly:   { name: 'Goliath Grizzly',   radius: 28, mass: 5.2, color: '#6b4226', ability: 'Apex Roar',   desc: 'Tap mid-air for a shockwave and heavy slam. Wrecks steel.', strong: 'steel' }
  };
  WF.ANIMAL_ORDER = ['beaver', 'falcon', 'porcupine', 'turtle', 'skunk', 'grizzly'];

  WF.MATERIALS = {
    wood:     { hp: 70,  density: 0.9, color: '#c2854c', stroke: '#7c4a1d', score: 150 },
    glass:    { hp: 36,  density: 0.7, color: '#8fdcff', stroke: '#0284c7', score: 180 },
    concrete: { hp: 145, density: 1.8, color: '#a3acb9', stroke: '#566173', score: 250 },
    steel:    { hp: 230, density: 2.5, color: '#5b6b80', stroke: '#1e293b', score: 350 },
    tnt:      { hp: 22,  density: 1.0, color: '#dc2626', stroke: '#7f1d1d', score: 400 },
    rock:     { hp: Infinity, density: 3, color: '#6b5a48', stroke: '#3b2f25', score: 0 },
    girder:   { hp: Infinity, density: 3, color: '#f59e0b', stroke: '#92400e', score: 0 }
  };
  WF.MAT_CODE = { w: 'wood', g: 'glass', c: 'concrete', s: 'steel' };

  WF.ENEMIES = {
    surveyor:  { name: 'Surveyor Stan',      radius: 19, hp: 85,  hat: '#facc15', vest: '#eab308', score: 800 },
    salesman:  { name: 'Salesman Chad',      radius: 20, hp: 110, hat: '#38bdf8', vest: '#0284c7', score: 1000 },
    foreman:   { name: 'Foreman Frank',      radius: 22, hp: 160, hat: '#fb923c', vest: '#ea580c', score: 1200 },
    architect: { name: 'Architect Sterling', radius: 22, hp: 195, hat: '#e2e8f0', vest: '#1e293b', score: 1500 },
    ceo:       { name: 'CEO Vance "Pave-It" Vanderbuilt', radius: 29, hp: 500, hat: '#fbbf24', vest: '#111827', score: 3000 }
  };
  WF.ENEMY_CODE = { sv: 'surveyor', sa: 'salesman', fo: 'foreman', ar: 'architect', ce: 'ceo' };

  // starsNeeded = total campaign stars required to open the world
  WF.WORLDS = [
    { id: 1, name: 'Whispering Pines',   biome: 'meadow',  starsNeeded: 0,  blurb: 'A meadow, freshly renamed after the trees it replaced.' },
    { id: 2, name: 'Maple Hollow HOA',   biome: 'suburb',  starsNeeded: 8,  blurb: 'Concrete, propane tanks and strongly worded notices.' },
    { id: 3, name: 'Mallard Marsh Mall', biome: 'wetland', starsNeeded: 20, blurb: 'A 10,000-year-old marsh with excellent parking.' },
    { id: 4, name: 'Greenwash Heights',  biome: 'city',    starsNeeded: 32, blurb: 'Steel frames, crane platforms and one plastic fern.' },
    { id: 5, name: 'Skyscraper Alley',   biome: 'skyline', starsNeeded: 46, blurb: 'Towers tall enough to block the migration route.' },
    { id: 6, name: 'MegaCorp HQ',        biome: 'sunset',  starsNeeded: 60, blurb: 'The final zoning hearing.' }
  ];
})();
