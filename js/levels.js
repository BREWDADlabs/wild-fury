/* Wild Fury — level builder, campaign, generated sites, daily site
 * Copyright (C) 2026 BREWDad Labs. SPDX-License-Identifier: AGPL-3.0-only */
(function () {
  'use strict';
  const WF = window.WF;
  const G = WF.C.GROUND_Y;
  const MAT = WF.MAT_CODE, EN = WF.ENEMY_CODE;
  const ANIMAL = { b: 'beaver', f: 'falcon', p: 'porcupine', t: 'turtle', s: 'skunk', g: 'grizzly' };

  // ---------------------------------------------------------------- builder
  class Builder {
    constructor() { this.blocks = []; this.enemies = []; }
    box(x, y, w, h, mat, fixed) {
      this.blocks.push({ x, y, w, h, mat, fixed: !!fixed });
      return this;
    }
    enemy(x, base, kind) {
      const k = EN[kind] || kind;
      this.enemies.push({ x, y: base - WF.ENEMIES[k].radius - 1, kind: k });
      return this;
    }
    /* floors: bottom-up list of [pillarMat, roofMat, ...enemyCodes]. Returns the top Y. */
    tower(x, floors, o = {}) {
      const w = o.w || 150, h = o.h || 96, mid = o.mid || 0;
      let cur = o.base || G;
      floors.forEach((fl, f) => {
        const fw = w - f * 14, half = fw * 0.42;
        const pm = MAT[fl[0]], rm = MAT[fl[1]];
        this.box(x - half, cur - h / 2, 22, h, pm);
        this.box(x + half, cur - h / 2, 22, h, pm);
        const hasMid = f < mid;
        if (hasMid) this.box(x, cur - h / 2, 22, h, pm);
        this.box(x, cur - h - 10, fw + 24, 20, rm);
        const ens = fl.slice(2), n = ens.length, inner = 2 * half - 22;
        ens.forEach((code, i) => {
          const ex = hasMid ? x + (i % 2 ? 1 : -1) * half / 2 : x + (i - (n - 1) / 2) * (inner / n);
          this.enemy(ex, cur, code);
        });
        cur -= h + 20;
      });
      return cur;
    }
    ledge(x, topY, w) { return this.box(x, (topY + G) / 2, w, G - topY, 'rock', true); }
    crane(x, topY, w) { return this.box(x, topY + 11, w, 22, 'girder', true); }
    tnt(x, base = G) { return this.box(x, base - 24, 44, 48, 'tnt'); }
    wall(x, m, h = 120, base = G, w = 26) { return this.box(x, base - h / 2, w, h, MAT[m]); }
    stack(x, m, n, base = G, size = 44) {
      for (let i = 0; i < n; i++) this.box(x, base - size / 2 - i * size, size, size, MAT[m]);
      return base - n * size;
    }
    plank(x, supportTop, w, m) { return this.box(x, supportTop - 9, w, 18, MAT[m]); }
  }

  /* Highest score a level can possibly give: every developer, every block fully damaged and broken, all but one animal spare. */
  function scoreCeiling(blocks, enemies, ammoCount) {
    let c = Math.max(0, ammoCount - 1) * WF.C.UNUSED_BONUS;
    enemies.forEach(e => { c += WF.ENEMIES[e.kind].score; });
    blocks.forEach(b => { const m = WF.MATERIALS[b.mat]; if (m.hp !== Infinity) c += m.score + 1.5 * m.hp; });
    return c;
  }
  /* Star targets as a share of that ceiling, so three stars is always reachable. */
  function autoStars(blocks, enemies, ammoCount) {
    const c = scoreCeiling(blocks, enemies, ammoCount), r = v => Math.round(v / 500) * 500;
    return [r(c * 0.3), r(c * 0.5), r(c * 0.68)];
  }

  function finish(b, meta) {
    return Object.assign({ blocks: b.blocks, enemies: b.enemies, stars: autoStars(b.blocks, b.enemies, (meta.ammo || []).length) }, meta);
  }

  // --------------------------------------------------------------- campaign
  // [title, parody banner, ammo codes, build fn, extras]
  const W = [
    // ---- World 1: Whispering Pines (wood, glass)
    [
      ["The 'Luxury' Cul-de-Sac", 'BILLBOARD: "Whispering Pines Estates — named after the 400 pines we just bulldozed!"', 'bbb',
        b => { const t = b.tower(960, [['w', 'w', 'sv']]); b.enemy(960, t, 'sv'); },
        { hint: 'Drag the beaver back on the slingshot, then let go.' }],
      ['Model Home, Model Citizens', 'OPEN HOUSE: "Three bedrooms, two baths, zero remaining wildlife."', 'bbb',
        b => { b.tower(960, [['w', 'w', 'sv'], ['w', 'w', 'sa']]); },
        { hint: 'Tap anywhere while the beaver is flying to use Timber Dash.' }],
      ['Sunroom With a View (of a Parking Lot)', 'BROCHURE: "Floor-to-ceiling windows overlooking where the pond used to be."', 'fbf',
        b => { const t = b.tower(960, [['w', 'w', 'sv'], ['g', 'g', 'sa']]); b.enemy(960, t, 'sv'); },
        { intro: 'falcon' }],
      ['Phase Two: The Twin Villas', 'SIGN: "Now selling Phase Two! Phase One sold out to an investment fund."', 'bfbfb',
        b => { b.tower(850, [['w', 'w', 'sv']]); b.tower(1060, [['g', 'w', 'sa']]); b.enemy(955, G, 'sv'); }],
      ['The Clubhouse', 'NOTICE: "Residents-only clubhouse. Deer will be invoiced."', 'bbff',
        b => { b.tower(960, [['w', 'w', 'sv'], ['g', 'w', 'sa'], ['g', 'w', 'sv']]); }],
      ['Grand Opening Gala', 'RIBBON CUTTING: "Celebrating 40 acres of meadow, now 40 acres of lawn."', 'bfbfb',
        b => {
          const t = b.tower(850, [['w', 'w', 'sv'], ['w', 'w', 'sa']]);
          b.tower(1090, [['w', 'w', 'sa'], ['g', 'w', 'sv']]);
          b.plank(970, t, 150, 'w'); b.enemy(970, t - 18, 'sa');
        }]
    ],
    // ---- World 2: Maple Hollow HOA (concrete, propane)
    [
      ['Row Houses, Row After Row', 'HOA BULLETIN: "All bird songs must be pre-approved by the Acoustics Committee."', 'ppb',
        b => { [800, 960, 1120].forEach((x, i) => b.tower(x, [[i === 1 ? 'w' : 'g', 'w', i === 1 ? 'sa' : 'sv']], { w: 110 })); },
        { intro: 'porcupine' }],
      ['Backyard Grill Master', 'SAFETY TIP: "Store propane tanks next to load-bearing walls for convenience."', 'bpb',
        b => { b.tower(960, [['w', 'w', 'sa'], ['w', 'w', 'sv']]); b.tnt(858); b.enemy(1080, G, 'sv'); },
        { hint: 'Red FUEL tanks explode. Set one off next to a building.' }],
      ['HOA: Habitat Obliteration Assoc.', 'ZONING NOTICE: "Your badger burrow violates Section 4.2: Unapproved Earthworks."', 'pbfp',
        b => { b.tower(850, [['c', 'w', 'sa'], ['w', 'w', 'fo']]); b.tower(1100, [['w', 'c', 'sv'], ['g', 'w', 'sa']]); b.tnt(975); }],
      ['The Privacy Wall', 'NOTICE: "This wall protects residents from seeing nature. You are welcome."', 'fpbf',
        b => { b.wall(820, 'c', 150); b.tower(980, [['w', 'w', 'fo'], ['g', 'w', 'sa']]); b.enemy(880, G, 'sv'); }],
      ['Cul-de-Sac of Three', 'NEWSLETTER: "Reminder: lawns must be exactly 2.5 inches. Squirrels are not exempt."', 'pfbpb',
        b => {
          b.tower(800, [['w', 'w', 'sv'], ['g', 'w', 'sa']], { w: 110 });
          const t = b.tower(960, [['c', 'w', 'fo']], { w: 110 });
          b.tnt(960, t);
          b.tower(1120, [['w', 'w', 'sa'], ['g', 'w', 'sv']], { w: 110 });
        }],
      ['The McMansion', 'LISTING: "9 bedrooms, 11 bathrooms, 1 owner, 0 trees. Motivated seller."', 'bpfpb',
        b => {
          b.tower(960, [['c', 'w', 'fo', 'sa'], ['w', 'w', 'sa', 'sv'], ['g', 'w', 'fo']], { w: 200, mid: 1 });
          b.tnt(840); b.tnt(1080);
        }]
    ],
    // ---- World 3: Mallard Marsh Mall (rock ledges, concrete)
    [
      ['Pump It Dry', 'PRESS RELEASE: "Draining this 10,000-year-old marsh for a 400-space parking lot!"', 'ttf',
        b => { b.tower(960, [['c', 'c', 'sa', 'sv']], { w: 200 }); },
        { intro: 'turtle', hint: 'Lob the turtle high above the roof, then tap to slam straight down.' }],
      ['Overlook Terrace', 'BROCHURE: "Elevated dining with views of the wetland (artist\'s impression)."', 'ttbpf',
        b => { b.ledge(1010, 520, 260); b.tower(1010, [['w', 'c', 'fo'], ['g', 'w', 'sa']], { base: 520 }); b.wall(800, 'w', 90); b.enemy(850, G, 'sv'); }],
      ['The Stairway to Retail', 'DIRECTORY: "Level 1: Shoes. Level 2: More shoes. Former level: herons."', 'tfptb',
        b => {
          b.ledge(880, 555, 180); b.ledge(1090, 500, 220);
          b.tower(880, [['c', 'w', 'sa']], { base: 555, w: 130 });
          b.tower(1090, [['c', 'w', 'fo']], { base: 500 }); b.enemy(1090, 500 - 116, 'sa');
        }],
      ['Parking Deck B', 'SIGN: "Lost your car? It is where the cattails were."', 'ttfptb',
        b => { b.tower(960, [['c', 'c', 'fo', 'sa'], ['c', 'c', 'sa', 'sv'], ['c', 'c', 'ar']], { w: 200, mid: 2 }); }],
      ['The Skywalk', 'MEMO: "The pedestrian bridge spans what the brochure calls a water feature."', 'ftpbtf',
        b => {
          b.ledge(830, 540, 150); b.ledge(1130, 540, 150);
          b.plank(980, 540, 190, 'w'); b.enemy(980, 522, 'sa');
          const t = b.tower(830, [['c', 'w', 'sa']], { base: 540, w: 100 });
          b.tower(1130, [['w', 'w', 'fo']], { base: 540, w: 100 });
          b.enemy(830, t, 'sv'); b.tnt(980);
        }],
      ['Wetland? More Like Strip-Mall Land!', 'GRAND OPENING: "Twelve stores, one drive-thru, and a commemorative duck plaque."', 'tfptbt',
        b => {
          b.tower(790, [['c', 'c', 'sv']], { w: 130 });
          const t = b.tower(960, [['c', 'c', 'fo'], ['g', 'w', 'sa']], { w: 150 });
          b.tower(1130, [['c', 'w', 'sa']], { w: 130 });
          b.tnt(960, t);
        }]
    ],
    // ---- World 4: Greenwash Heights (steel, crane platforms)
    [
      ['The Sales Pavilion', 'BANNER: "Sustainably sourced from 100% former forest."', 'sssb',
        b => {
          b.stack(860, 'w', 2); b.enemy(860, G - 88, 'sa');
          b.stack(960, 'g', 3); b.enemy(960, G - 132, 'sv');
          b.stack(1060, 'w', 2); b.enemy(1060, G - 88, 'sa');
          b.enemy(910, G, 'sv'); b.enemy(1010, G, 'sv');
        },
        { intro: 'skunk' }],
      ['Steel Bones', 'PROGRESS REPORT: "The frame is up. The falcons have been asked to relocate."', 'sfts',
        b => { b.tower(960, [['s', 'c', 'fo'], ['g', 's', 'ar']]); b.tnt(858); b.enemy(1085, G, 'sa'); }],
      ['Crane Game', 'SITE RULES: "Hard hats required. Nests prohibited."', 'fsptf',
        b => {
          b.crane(1000, 410, 230); b.tower(1000, [['g', 'w', 'ar']], { base: 410, w: 140 });
          b.tower(1000, [['w', 'w', 'sa']], { w: 150 }); b.enemy(860, G, 'sv');
        },
        { hint: 'Orange crane platforms never break. Knock things off them.' }],
      ["The 'Eco-Friendly' Condo Tower", 'BROCHURE: "LEED-certified! We painted one balcony green and added a plastic fern."', 'fpsts',
        b => { b.tower(960, [['c', 's', 'fo', 'sa'], ['g', 'c', 'ar'], ['g', 'w', 'ar']], { w: 190, mid: 1 }); b.tnt(835); b.tnt(1085); }],
      ['Hanging Gardens (Plastic)', 'AWARD: "Winner, Best Use of Astroturf on a Suspended Slab."', 'sftpfs',
        b => {
          b.crane(860, 430, 170); b.stack(820, 'g', 1, 430); b.enemy(885, 430, 'sa');
          b.crane(1100, 370, 190); b.tower(1100, [['g', 'w', 'sa']], { base: 370, w: 130 });
          b.tower(985, [['s', 'c', 'fo']], { w: 140 }); b.tnt(1100);
        }],
      ['Greenwash Tower', 'PRESS KIT: "Carbon neutral*. (*Excluding the concrete, steel, glass and everything else.)"', 'fstpst',
        b => { b.tower(960, [['s', 'c', 'fo'], ['c', 's', 'sa'], ['g', 'c', 'ar'], ['g', 'w', 'ar']], { w: 170 }); b.tnt(850); b.enemy(1090, G, 'fo'); }]
    ],
    // ---- World 5: Skyscraper Alley (tall steel)
    [
      ['The Vault Lobby', 'PLAQUE: "On this site stood an oak. It was in the way."', 'ggt',
        b => { b.tower(860, [['s', 's', 'fo']]); b.tower(1080, [['s', 's', 'ar']]); },
        { intro: 'grizzly' }],
      ['Thirty Floors of Beige', 'LEASING: "Every office has a window. Most of them face another office."', 'gfsg',
        b => { b.tower(960, [['s', 'c', 'fo'], ['s', 's', 'ar'], ['g', 's', 'sa']]); b.enemy(1085, G, 'fo'); }],
      ['No Nest Left Behind', 'DEVELOPER MEMO: "Blocking bird migration routes since Q3!"', 'bftsg',
        b => {
          const t = b.tower(850, [['s', 'c', 'fo'], ['g', 's', 'sa'], ['g', 'w', 'ar']]);
          b.tower(1110, [['s', 'c', 'fo'], ['g', 's', 'ar'], ['c', 's', 'ar']]);
          b.plank(980, t, 190, 'w'); b.tnt(980, t - 18);
        }],
      ['The Blast Shield', 'MEMO: "Install a steel wall facing the forest. No reason."', 'gtfsp',
        b => {
          b.wall(800, 's', 170, G, 30);
          b.crane(1010, 400, 200); b.tower(1010, [['g', 's', 'ar']], { base: 400, w: 130 });
          b.tower(1010, [['c', 'c', 'fo', 'sa']], { w: 170 }); b.tnt(880);
        }],
      ['Corner Office Complex', 'JOB POSTING: "Chief Vibes Officer. Must tolerate zero birdsong."', 'gftsgp',
        b => {
          b.tower(900, [['s', 's', 'fo'], ['c', 's', 'ar'], ['g', 's', 'sa'], ['g', 'w', 'ar']], { w: 160 });
          b.tower(1120, [['c', 'c', 'fo'], ['g', 'w', 'sa']], { w: 130 }); b.tnt(1010);
        }],
      ['Skyscraper Alley', 'SKYLINE TOUR: "On your left, a tower. On your right, the same tower."', 'fgtsgp',
        b => {
          b.tower(850, [['s', 'c', 'fo'], ['s', 's', 'ar'], ['g', 's', 'sa'], ['g', 'w', 'ar']], { w: 150 });
          b.tower(1110, [['s', 'c', 'fo'], ['c', 's', 'ar'], ['g', 's', 'ar'], ['c', 's', 'sa']], { w: 150 });
          b.tnt(980);
        }]
    ],
    // ---- World 6: MegaCorp HQ
    [
      ['The Security Gate', 'SIGN: "Authorized personnel only. Raccoons, this means you."', 'pftsg',
        b => { b.wall(780, 'c', 130, G, 30); b.tnt(780, G - 130); b.tower(980, [['s', 'c', 'fo', 'fo'], ['c', 's', 'ar']], { w: 180 }); b.enemy(860, G, 'sa'); }],
      ['The Terraced Campus', 'MASTER PLAN: "Three tiers of synergy carved from one former hillside."', 'tgfspgt',
        b => {
          b.ledge(840, 540, 170); b.ledge(1010, 470, 170); b.ledge(1180, 400, 170);
          b.tower(840, [['c', 'c', 'fo']], { base: 540, w: 130 });
          b.tower(1010, [['s', 'c', 'ar']], { base: 470, w: 130 });
          b.tower(1180, [['g', 's', 'ar'], ['g', 'w', 'sa']], { base: 400, w: 130 });
        }],
      ['Executive Skybox', 'INVITATION: "Join the board for cocktails above what was the tree line."', 'fsgtpfg',
        b => {
          b.crane(800, 440, 160); b.tower(800, [['g', 'w', 'ar']], { base: 440, w: 120 });
          b.crane(990, 330, 170); b.tower(990, [['g', 'w', 'sa']], { base: 330, w: 120 });
          b.crane(1175, 440, 160); b.tower(1175, [['c', 'w', 'fo']], { base: 440, w: 120 });
          b.tower(990, [['s', 'c', 'fo', 'sa']], { w: 170 }); b.tnt(870);
        }],
      ['The Data Bunker', 'SPEC SHEET: "Cooling system uses one river per quarter."', 'gtsfgp',
        b => { b.tower(980, [['s', 's', 'fo', 'fo'], ['s', 'c', 'ar', 'sa'], ['c', 's', 'ar'], ['g', 's', 'ar']], { w: 210, mid: 2 }); b.tnt(845); b.tnt(1115); }],
      ['The Golden Parachute Bridge', 'BOARD MINUTES: "Motion to pave the remaining meadow. Seconded. Lunch."', 'pftsgg',
        b => {
          const t = b.tower(850, [['s', 'c', 'fo'], ['c', 's', 'ar'], ['g', 's', 'sa']]);
          b.tower(1110, [['s', 'c', 'fo'], ['c', 's', 'ar'], ['g', 's', 'ar']]);
          b.plank(980, t, 190, 's'); b.enemy(980, t - 18, 'ce'); b.tnt(980);
        }],
      ['MegaCorp HQ: The Final Zoning Hearing', "FINAL BOSS: \"CEO Vance 'Pave-It' Vanderbuilt's Pentagon of Profit. Veto his permit for good!\"", 'pftsgsg',
        b => {
          b.wall(750, 'c', 130, G, 30); b.tnt(750, G - 130);
          const t = b.tower(990, [['s', 'c', 'fo', 'fo'], ['c', 's', 'ar', 'sa'], ['g', 's', 'ce']], { w: 220, mid: 2 });
          b.enemy(940, t, 'ar'); b.enemy(1040, t, 'sv');
          b.tower(1230, [['c', 'c', 'fo'], ['g', 'w', 'ar']], { w: 120 }); b.tnt(860);
        }]
    ]
  ];

  // Per-level tuning from the look-ahead bot (tests/solve.js): [animals trimmed from the lineup, bot's score].
  // 3 stars needs about 80 percent of the bot's score, 2 stars about 55 percent.
  const TUNE = {"1-1": [0, 8127], "1-2": [0, 9281], "1-3": [0, 9868], "1-4": [0, 10204], "1-5": [0, 13928], "1-6": [0, 16622], "2-1": [0, 10884], "2-2": [0, 10825], "2-3": [0, 16886], "2-4": [0, 13623], "2-5": [1, 18488], "2-6": [0, 18770], "3-1": [0, 8268], "3-2": [0, 16657], "3-3": [0, 13395], "3-4": [0, 24666], "3-5": [0, 17886], "3-6": [0, 20015], "4-1": [0, 11895], "4-2": [0, 15799], "4-3": [0, 13404], "4-4": [1, 17073], "4-5": [0, 12779], "4-6": [2, 20932], "5-1": [0, 8770], "5-2": [0, 18050], "5-3": [0, 25127], "5-4": [0, 13222], "5-5": [2, 18204], "5-6": [2, 29279], "6-1": [1, 15429], "6-2": [0, 19274], "6-3": [0, 19214], "6-4": [2, 25414], "6-5": [1, 31377], "6-6": [2, 28678]};

  /* Removes n animals from a lineup: repeats first (earliest copy of the most common animal), then the weakest. */
  function trimAmmo(ammo, n) {
    const a = ammo.slice(), weak = ['beaver', 'porcupine', 'skunk', 'falcon', 'turtle', 'grizzly'];
    for (let k = 0; k < n && a.length > 3; k++) {
      const cnt = {};
      a.forEach(x => { cnt[x] = (cnt[x] || 0) + 1; });
      const dups = Object.keys(cnt).filter(x => cnt[x] > 1).sort((x, y) => cnt[y] - cnt[x] || weak.indexOf(x) - weak.indexOf(y));
      a.splice(dups.length ? a.indexOf(dups[0]) : a.indexOf(weak.find(w => a.includes(w))), 1);
    }
    return a;
  }

  const CAMPAIGN = [];
  W.forEach((levels, wi) => {
    levels.forEach((L, li) => {
      const b = new Builder();
      L[3](b);
      const lvl = finish(b, Object.assign({
        id: (wi + 1) + '-' + (li + 1), world: wi + 1, index: li + 1,
        title: L[0], parody: L[1], biome: WF.WORLDS[wi].biome,
        ammo: L[2].split('').map(c => ANIMAL[c])
      }, L[4] || {}));
      const tn = TUNE[lvl.id];
      if (tn) {
        if (tn[0]) lvl.ammo = trimAmmo(lvl.ammo, tn[0]);
        const r500 = v => Math.round(v / 500) * 500;
        lvl.stars = [0, r500(tn[1] * 0.55), r500(tn[1] * 0.8)];
      }
      CAMPAIGN.push(lvl);
    });
  });

  // -------------------------------------------------------- generated sites
  function mulberry32(seed) {
    return function () {
      let t = (seed += 0x6D2B79F5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const ADJ = ['Luxury', 'Ultra-Dense', 'Carbon-Neutral*', 'Exclusive', 'Gated', 'Sky-High', 'Artisanal', 'Smart', 'Boutique', 'Transit-Adjacent*'];
  const NOUN = ['Townhomes', 'Parking Deck', 'Condo Spire', 'Data Center', 'Strip Mall', 'Golf Resort', 'Penthouse', 'Storage Units', 'Office Park', 'Outlet Village'];
  const QUOTES = [
    'ZONING PERMIT: "Nature is great, especially from a 40th-floor tinted window!"',
    'HOA BULLETIN: "All migrating geese must pay a $500 air-space toll."',
    'PRESS RELEASE: "Replacing 800 acres of oak forest with a plaza called \'Oak Grove\'."',
    'DEVELOPER MEMO: "If a squirrel lives in it, it counts as unimproved blight."',
    'NOTICE: "The creek has been rerouted through a decorative pipe."',
    'BROCHURE: "Wake up to the sound of nature (recorded, looped, optional)."',
    'SITE SIGN: "Coming soon: something. Trees removed in advance, to be safe."',
    'MEMO: "The owl has been reclassified as a noise complaint."'
  ];

  /* difficulty d: 0 (easy) .. 1 (hard). pool: animals allowed in the lineup. */
  function generate(seed, d, pool, meta) {
    const rng = mulberry32(seed);
    const pick = arr => arr[Math.floor(rng() * arr.length)];
    const b = new Builder();
    // Only use a material the lineup can answer: concrete needs the turtle or grizzly, steel needs the grizzly.
    const okMat = c => c === 'w' || c === 'g' || (c === 'c' && (pool.includes('turtle') || pool.includes('grizzly'))) || (c === 's' && pool.includes('grizzly'));
    const filt = arr => { const r = arr.filter(okMat); return r.length ? r : ['w']; };
    const mats = filt(d < 0.3 ? ['w', 'g', 'w', 'c', 'g'] : d < 0.65 ? ['w', 'g', 'c', 'c', 's'] : ['g', 'c', 'c', 's', 's']);
    const strong = filt(d < 0.3 ? ['w', 'c'] : ['c', 's']);
    const foes = d < 0.3 ? ['sv', 'sa', 'sa', 'fo'] : d < 0.65 ? ['sv', 'sa', 'fo', 'ar'] : ['sa', 'fo', 'ar', 'ar'];
    const maxFloors = d < 0.3 ? 2 : d < 0.65 ? 3 : 4;

    const layouts = [[960], [850, 1100], [800, 960, 1120]];
    const slots = layouts[d < 0.15 ? Math.floor(rng() * 2) : Math.floor(rng() * 3)];
    const w = slots.length === 3 ? 110 : 150;
    let bossPlaced = !meta.boss;
    const wantBridge = slots.length === 2 && rng() < 0.4; // two equal ground towers joined by a skybridge
    let bridgeFloors = 0;

    const grounded = [], tops = [], bases = [];
    const pressure = meta.pressure || 0; // 0..1, grows on endless sites after difficulty tops out
    slots.forEach((x, si) => {
      const kind = rng();
      let base = G;
      if (wantBridge) { /* both towers stay on the ground */ }
      else if (kind < 0.22 && d > 0.2) {              // rock terrace
        base = 540 - Math.floor(rng() * 3) * 30;
        b.ledge(x, base, w + 40);
      } else if (kind < 0.36 && d > 0.4 && slots.length < 3) { // crane platform above a ground frame
        b.tower(x, [[pick(strong), pick(mats), pick(foes)]], { w });
        base = 380 - Math.floor(rng() * 2) * 40;
        b.crane(x, base, w + 50);
      }
      const maxHere = (base < G || w < 150) ? Math.min(2, maxFloors) : maxFloors;
      let floors = 1 + Math.floor(rng() * maxHere);
      if (wantBridge) { floors = Math.min(floors, 3); if (si === 0) bridgeFloors = floors; else floors = bridgeFloors; }
      const spec = [];
      let bossFloor = -1; // highest floor whose pillars leave room for the CEO (radius 29)
      for (let f = floors - 1; f >= 0 && bossFloor < 0; f--) if ((w - f * 14) * 0.42 - 11 >= 30) bossFloor = f;
      for (let f = 0; f < floors; f++) {
        const loadBearing = f < floors - 1;
        const pm = loadBearing ? (floors >= 3 && f === 0 ? pick(filt(['c', 's'])) : pick(filt(strong.concat('c')))) : pick(mats);
        let foe = pick(foes);
        if (!bossPlaced && f === bossFloor) { foe = 'ce'; bossPlaced = true; }
        spec.push([pm, pick(mats), foe]);
      }
      const top = b.tower(x, spec, { w, base });
      if (rng() < 0.3 + pressure * 0.4) b.enemy(x, top, pick(foes));
      grounded.push(base === G || base < 420); tops.push(top); bases.push(base);
    });
    for (let si = 0; si < slots.length - 1; si++) {
      if (rng() < 0.4 + d * 0.2 && grounded[si] && grounded[si + 1]) b.tnt((slots[si] + slots[si + 1]) / 2);
    }
    // Skybridge between two equal ground towers, with someone standing on it
    if (wantBridge && bases[0] === G && bases[1] === G && tops[0] === tops[1]) {
      const mid = (slots[0] + slots[1]) / 2;
      b.plank(mid, tops[0], slots[1] - slots[0] - 60, pick(mats.filter(m => m !== 'g').concat('w')));
      b.enemy(mid, tops[0] - 18, pick(foes));
    }
    // Either a fuel tank or a shield wall in front of the first building
    const front = slots[0] - (w + 40) / 2 - 28, fr = rng();
    if (fr < 0.3) b.tnt(front);
    else if (fr < 0.3 + 0.12 + d * 0.2) b.wall(front, pick(strong), 110 + Math.floor(rng() * 3) * 25, G, 26);

    // Lineup: counters for the materials on site, then random picks
    const used = {};
    b.blocks.forEach(k => { used[k.mat] = (used[k.mat] || 0) + 1; });
    const counter = { wood: 'beaver', glass: 'falcon', concrete: 'turtle', steel: 'grizzly' };
    const want = Object.keys(counter).sort((a, c) => (used[c] || 0) - (used[a] || 0))
      .filter(m => used[m] && pool.includes(counter[m])).map(m => counter[m]);
    const n = Math.max(3, Math.min(6, 1 + Math.ceil(b.enemies.length * 0.8)) - Math.floor(pressure * 2));
    const ammo = [];
    for (let i = 0; i < n; i++) ammo.push(i < want.length && i < n - 1 ? want[i] : pick(pool));
    // deterministic shuffle
    for (let i = ammo.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [ammo[i], ammo[j]] = [ammo[j], ammo[i]]; }

    return finish(b, Object.assign({
      title: 'The ' + pick(ADJ) + ' ' + pick(NOUN), parody: pick(QUOTES),
      biome: pick(['meadow', 'suburb', 'wetland', 'city', 'skyline', 'sunset']), ammo
    }, meta));
  }

  function endlessSite(n, pool) {
    const d = Math.min(1, 0.1 + (n - 1) * 0.03);
    const pressure = Math.max(0, Math.min(1, (n - 31) / 70)); // after site 31: more rooftop developers, fewer animals
    const L = generate(n * 9973 + 1337, d, pool && pool.length ? pool : WF.ANIMAL_ORDER, { id: 'E' + n, endless: n, boss: n % 5 === 0, pressure });
    L.title = 'Site ' + n + ': ' + L.title;
    return L;
  }

  function dailyKey(date) {
    const d = date || new Date();
    return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
  }

  // The Daily is the same for every player, so it only uses animals every player has met by the time it unlocks (site 3-1).
  const DAILY_POOL = ['beaver', 'falcon', 'porcupine', 'turtle'];

  function dailySite(date) {
    const key = dailyKey(date);
    const L = generate(key * 31 + 7, 0.55, DAILY_POOL, { id: 'D' + key, daily: key, boss: key % 3 === 0 });
    L.title = 'Daily Site: ' + L.title;
    return L;
  }

  function getLevel(id) {
    if (id[0] === 'E') return endlessSite(parseInt(id.slice(1), 10), null);
    if (id[0] === 'D') { const k = parseInt(id.slice(1), 10); return dailySite(Number.isFinite(k) ? new Date(Date.UTC(Math.floor(k / 10000), Math.floor(k / 100) % 100 - 1, k % 100)) : undefined); }
    return CAMPAIGN.find(l => l.id === id);
  }

  WF.Levels = { trimAmmo, DAILY_POOL, scoreCeiling, CAMPAIGN, Builder, generate, endlessSite, dailySite, dailyKey, getLevel, autoStars };
})();
