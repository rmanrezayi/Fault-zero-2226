(() => {
  "use strict";
  const FZ = window.FZ = window.FZ || {};
  const D2R = Math.PI / 180;
  const STORAGE_KEY = "fz2226_builds_v6";

  // Web Mercator projection helpers (1:1 scale bridge with 3D globe, ZERO external tile images)
  const lon2tile = (lon, z) => ((lon + 180) / 360) * Math.pow(2, z);
  const lat2tile = (lat, z) => {
    const r = (Math.max(-84, Math.min(84, lat)) * Math.PI) / 180;
    return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * Math.pow(2, z);
  };
  const tile2lon = (x, z) => (x / Math.pow(2, z)) * 360 - 180;
  const tile2lat = (y, z) => {
    const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, z);
    return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  };
  function transpose3(M) {
    return [M[0],M[3],M[6], M[1],M[4],M[7], M[2],M[5],M[8]];
  }
  const fa = n => String(Math.round(n)).replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[d]);

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function() {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  FZ.CAP_COORDS = {
    IRN: [51.389, 35.689], TUR: [32.859, 39.933], DEU: [11.582, 48.135],
    USA: [-104.990, 39.739], CHN: [108.940, 34.341], RUS: [37.617, 55.755],
    JPN: [135.768, 35.011], ETH: [38.746, 9.030], IND: [79.088, 21.145],
    BRA: [-47.882, -15.794], GBR: [-1.890, 52.486], FRA: [4.835, 45.764],
    EGY: [31.235, 30.044], SAU: [46.675, 24.713], IRQ: [44.366, 33.315],
    PAK: [73.047, 33.684], IDN: [107.619, -6.917], AUS: [149.130, -35.280],
    ZAF: [28.187, -25.746], NGA: [7.495, 9.057], KOR: [127.384, 36.350],
    GRC: [23.727, 37.983], POL: [19.456, 51.759], COL: [-74.072, 4.711],
    ARG: [-64.181, -31.420], SWE: [18.068, 59.329], KEN: [36.821, -1.292],
    NLD: [5.469, 51.441], CHL: [-70.669, -33.448], MEX: [-99.133, 19.432],
    ITA: [12.388, 43.110], NOR: [10.752, 59.913], ESP: [-3.703, 40.416],
    PAN: [-79.519, 8.982], CAN: [-114.071, 51.044], AFG: [69.172, 34.555]
  };

  const BUILD_DEFS = {
    clear:   { name: "پاکسازی آوار",       icon: "🧹", cost: -5, aura: 0,   col: "#94a3b8", desc: "پاکسازی ویرانه و بازیابی +۵ بودجه (SB) از ضایعات فلزی" },
    water:   { name: "قنات عمق و آب‌ساز",   icon: "💧", cost: 15, aura: 2.6, col: "#38bdf8", desc: "+۱۴ آب شیرین · احیای بافت خشک و اعزام تانکر آب" },
    power:   { name: "ژئوترمال ۱۸کم",       icon: "⚡", cost: 18, aura: 3.4, col: "#f5c15d", desc: "+۱۶ انرژی · روشن‌کردن خیابان‌ها و ساختمان‌های اطراف" },
    housing: { name: "مجتمع مسکونی نو",     icon: "🏘️", cost: 20, aura: 2.2, col: "#4ade80", desc: "+۸ انسجام · اسکان بازماندگان در برج‌های سبز ۲۲۲۶" },
    farm:    { name: "گلخانه هیدروپونیک",   icon: "🌿", cost: 16, aura: 2.4, col: "#22c55e", desc: "+۱۰ آب/غذا و +۵ انسجام · گنبد کشاورزی عمودی" },
    defense: { name: "برج دفاع فارادی",     icon: "🛡️", cost: 22, aura: 3.2, col: "#6be4dc", desc: "+۴ پردازش و +۶ انسجام · سپر الکترومغناطیسی شهر" },
    depot:   { name: "مرکز لجستیک و کاروان", icon: "🚚", cost: 12, aura: 2.8, col: "#fb923c", desc: "مرمت خیابان‌ها و اعزام ۲ خودروی نظامی/تدارکاتی جدید" }
  };

  // Distinct 2226 regional biome palettes & wilderness fauna sets
  const BIOME_PALETTES = {
    middle_east:   { base: "#473726", patchA: "#5d462d", patchB: "#342a20", mtn: "#2d231d", mtnHi: "#4c3b2e", oasis: "#224a35", shore: "#877153", dust: "rgba(218,170,104,0.16)", fauna: "desert" },
    main_africa:   { base: "#523d26", patchA: "#6e5130", patchB: "#3a2d1f", mtn: "#34271e", mtnHi: "#54402f", oasis: "#244d33", shore: "#947a57", dust: "rgba(226,174,102,0.18)", fauna: "desert" },
    south_africa:  { base: "#423a27", patchA: "#574b30", patchB: "#2e2b20", mtn: "#27251f", mtnHi: "#464134", oasis: "#244f35", shore: "#827456", dust: "rgba(195,172,115,0.14)", fauna: "savanna" },
    east_africa:   { base: "#3e3c25", patchA: "#544e2d", patchB: "#2a2b1d", mtn: "#26241d", mtnHi: "#444032", oasis: "#255537", shore: "#807552", dust: "rgba(205,168,110,0.15)", fauna: "savanna" },
    west_europe:   { base: "#263835", patchA: "#314943", patchB: "#1d2c2b", mtn: "#232b32", mtnHi: "#3d4a54", oasis: "#1e543d", shore: "#6c7672", dust: "rgba(150,195,198,0.12)", fauna: "forest" },
    eurasia_north: { base: "#2a383c", patchA: "#384b4e", patchB: "#1f2b2f", mtn: "#273038", mtnHi: "#485662", oasis: "#224c3f", shore: "#707d82", dust: "rgba(168,195,208,0.13)", fauna: "tundra" },
    india_block:   { base: "#34412a", patchA: "#495533", patchB: "#253021", mtn: "#2a2c24", mtnHi: "#484a3d", oasis: "#1f5837", shore: "#7d7758", dust: "rgba(190,175,115,0.14)", fauna: "jungle" },
    east_asia:     { base: "#2d3b34", patchA: "#3d4f43", patchB: "#212e29", mtn: "#262c2d", mtnHi: "#434c4e", oasis: "#20543a", shore: "#727b71", dust: "rgba(170,190,175,0.12)", fauna: "forest" },
    se_asia:       { base: "#1f3c2f", patchA: "#2b523e", patchB: "#172d24", mtn: "#1f322a", mtnHi: "#355045", oasis: "#1a613f", shore: "#787c64", dust: "rgba(130,205,175,0.12)", fauna: "jungle" },
    australia_nz:  { base: "#573523", patchA: "#71442b", patchB: "#3e251b", mtn: "#38221b", mtnHi: "#5c392c", oasis: "#254b35", shore: "#9b7256", dust: "rgba(225,148,96,0.18)", fauna: "desert" },
    north_america: { base: "#2b3d35", patchA: "#3f4d3d", patchB: "#202e29", mtn: "#2a2c2b", mtnHi: "#484c4a", oasis: "#21533b", shore: "#747c70", dust: "rgba(172,188,168,0.12)", fauna: "forest" },
    south_america: { base: "#1f3b2c", patchA: "#2c5139", patchB: "#182d22", mtn: "#272924", mtnHi: "#44473e", oasis: "#1b5e3c", shore: "#747a5f", dust: "rgba(140,195,155,0.12)", fauna: "jungle" },
    arctic_west:   { base: "#4f6370", patchA: "#68808e", patchB: "#3a4b57", mtn: "#32414c", mtnHi: "#647a88", oasis: "#3b6572", shore: "#8fa6b5", dust: "rgba(195,222,238,0.16)", fauna: "tundra" },
    antarctica:    { base: "#546978", patchA: "#6d8696", patchB: "#3f515e", mtn: "#344450", mtnHi: "#6e8696", oasis: "#3e6878", shore: "#99b1c0", dust: "rgba(205,228,242,0.16)", fauna: "tundra" }
  };

  // Distinct per-city cultural architectural themes
  const CULTURE_STYLES = {
    persian_me: {
      wallCol: "#b3966e", wallTrim: "#38bdf8",
      roadCol: "#1a1817", roadMark: "rgba(232,188,118,0.34)",
      ruinTop: "#4a3d31", ruinSide: "#241d17",
      bunkerTop: "#5c4d3e", bunkerLit: "#73604b",
      accentCol: "#38bdf8", domeCol: "#1f7a8c",
      vehAccent: "#d97706", flyerCol: "#38bdf8",
      label: "دژ فلات"
    },
    cyber_mega: {
      wallCol: "#64748b", wallTrim: "#c084fc",
      roadCol: "#11161f", roadMark: "rgba(107,228,220,0.36)",
      ruinTop: "#283240", ruinSide: "#121720",
      bunkerTop: "#334155", bunkerLit: "#475569",
      accentCol: "#e879f9", domeCol: "#38bdf8",
      vehAccent: "#06b6d4", flyerCol: "#c084fc",
      label: "ابر‌شهر نئون"
    },
    euro_river: {
      wallCol: "#78716c", wallTrim: "#f5c15d",
      roadCol: "#1c1f24", roadMark: "rgba(226,232,240,0.32)",
      ruinTop: "#443a38", ruinSide: "#211c1b",
      bunkerTop: "#524947", bunkerLit: "#695d5a",
      accentCol: "#f59e0b", domeCol: "#64748b",
      vehAccent: "#84cc16", flyerCol: "#fbbf24",
      label: "شهر سنگی–رود"
    },
    seawall_port: {
      wallCol: "#38bdf8", wallTrim: "#bae6fd",
      roadCol: "#141d24", roadMark: "rgba(125,211,252,0.38)",
      ruinTop: "#2b3d47", ruinSide: "#132028",
      bunkerTop: "#344e5c", bunkerLit: "#46687a",
      accentCol: "#22d3ee", domeCol: "#0284c7",
      vehAccent: "#0ea5e9", flyerCol: "#6be4dc",
      label: "بندر دیوارآبی"
    },
    desert_bunker: {
      wallCol: "#c29b61", wallTrim: "#fb923c",
      roadCol: "#211b15", roadMark: "rgba(251,191,36,0.32)",
      ruinTop: "#54412e", ruinSide: "#291f16",
      bunkerTop: "#69533b", bunkerLit: "#82674a",
      accentCol: "#fb923c", domeCol: "#b45309",
      vehAccent: "#ea580c", flyerCol: "#f5c15d",
      label: "پناهگاه کویری"
    },
    overgrown_citadel: {
      wallCol: "#6b7c59", wallTrim: "#4ade80",
      roadCol: "#19201a", roadMark: "rgba(163,230,53,0.30)",
      ruinTop: "#364035", ruinSide: "#1b211a",
      bunkerTop: "#435241", bunkerLit: "#546951",
      accentCol: "#4ade80", domeCol: "#15803d",
      vehAccent: "#65a30d", flyerCol: "#4ade80",
      label: "دژ جنگلی"
    }
  };

  // Distinct per-city emergency crisis conditions (visualized right inside the city!)
  const CRISIS_TYPES = [
    { id: "martial_siege",  label: "🚨 حکومت نظامی",       pill: "crit" },
    { id: "dust_storm",     label: "🌪️ طوفان غبار سمی",    pill: "warn" },
    { id: "fault_quake",    label: "🌋 شکاف گسل فعال",      pill: "crit" },
    { id: "wildfire_smog",  label: "🔥 حریق و دود سمی",     pill: "crit" },
    { id: "grid_blackout",  label: "⚡ خاموشی اضطراری",     pill: "warn" },
    { id: "flood_breach",   label: "🌊 بحران دیوارآبی",     pill: "crit" }
  ];

  FZ.initCityZoom = function(state, callbacks) {
    const { COUNTRIES, CITIES, BLOCKS, PLATE_MASKS, PROFILES, META_FA } = window.FZ_DATA;
    const layer = document.getElementById("cityZoomLayer");
    const canvas = document.getElementById("cityCanvas");
    const ctx = canvas.getContext("2d", { alpha: false });

    // Persist player builds
    state.cityBuilds = state.cityBuilds || {};
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved && typeof saved === "object") Object.assign(state.cityBuilds, saved);
    } catch {}
    function persistBuilds() {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.cityBuilds)); } catch {}
    }

    // Index countries & cities per plate
    const countriesByPlate = {};
    for (const c of COUNTRIES) (countriesByPlate[c.b] = countriesByPlate[c.b] || []).push(c);

    const citiesByPlate = {};
    const allCities = [];
    const seenKeys = new Set();
    function addCityEntry(name, lng, lat, b, tier, flooded, countryId) {
      const k = `${Math.round(lng * 5)}_${Math.round(lat * 5)}`;
      if (seenKeys.has(k)) return;
      seenKeys.add(k);
      const id = `${b}_${Math.round(lng * 100)}_${Math.round(lat * 100)}`;
      const entry = { id, name, lng, lat, b, tier, flooded: !!flooded, countryId: countryId || null };
      allCities.push(entry);
      (citiesByPlate[b] = citiesByPlate[b] || []).push(entry);
    }
    for (const ct of CITIES) addCityEntry(ct[0], ct[1], ct[2], ct[3], ct[4], ct[5], null);
    for (const c of COUNTRIES) {
      const pt = FZ.CAP_COORDS[c.id] || c.c;
      const gp = PROFILES[c.id];
      const mf = META_FA[c.id];
      const nm = gp ? gp.capital_2226.split("/")[0].trim() : (mf ? mf.cap : c.n);
      addCityEntry(nm, pt[0], pt[1], c.b, gp ? 1 : 2, false, c.id);
    }
    for (const ct of allCities) {
      if (ct.countryId) continue;
      const clist = countriesByPlate[ct.b] || [];
      let best = null, bestD = 1e9;
      for (const c of clist) {
        const d = (c.c[0] - ct.lng) ** 2 + (c.c[1] - ct.lat) ** 2;
        if (d < bestD) { bestD = d; best = c.id; }
      }
      ct.countryId = best;
    }

    // Helper: pick cultural style & unique emergency crisis for each city
    function pickCityCulture(city, rng) {
      if (city.flooded) return "seawall_port";
      const cid = city.countryId || "";
      if (["IRN", "AFG", "IRQ", "SYR", "JOR", "LBN", "AZE", "ARM", "UZB", "TKM", "TJK"].includes(cid)) return "persian_me";
      if (["SAU", "OMN", "YEM", "ARE", "QAT", "KWT", "EGY", "LBY", "DZA", "MAR", "MRT", "AUS", "MEX"].includes(cid)) return "desert_bunker";
      if (["JPN", "KOR", "CHN", "TWN", "USA", "CAN"].includes(cid)) return rng() < 0.78 ? "cyber_mega" : "euro_river";
      if (["NLD", "GBR", "IDN", "PHL", "MYS", "VNM", "THA"].includes(cid)) return rng() < 0.55 ? "seawall_port" : "overgrown_citadel";
      if (city.b === "west_europe" || city.b === "eurasia_north" || cid === "TUR" || cid === "GEO") return "euro_river";
      if (city.b === "south_america" || city.b === "se_asia" || city.b === "india_block" || city.b === "east_africa" || city.b === "south_africa") return "overgrown_citadel";
      const keys = Object.keys(CULTURE_STYLES);
      return keys[Math.floor(rng() * keys.length)];
    }

    // Point-in-ring helper to guarantee sea creatures stay in ocean & land animals stay on land
    function pointInRing(x, y, ring) {
      let inside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
        if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi + 1e-9) + xi)) inside = !inside;
      }
      return inside;
    }
    function pointInMasks(x, y, masks) {
      if (!masks) return false;
      for (let i = 0; i < masks.length; i++) if (pointInRing(x, y, masks[i])) return true;
      return false;
    }

    // ===================== PROCEDURAL PLATE TERRAIN, WAVES, SEA CREATURES, WILDLIFE & MILITARY HIGHWAYS =====================
    const plateTerrainCache = new Map();
    function getPlateTerrain(bid) {
      if (plateTerrainCache.has(bid)) return plateTerrainCache.get(bid);
      const rng = mulberry32(hashStr("terrain_v6_" + bid));
      const clist = countriesByPlate[bid] || [];
      const ctlist = citiesByPlate[bid] || [];
      const masks = (PLATE_MASKS && PLATE_MASKS[bid]) ? PLATE_MASKS[bid] : [];
      const pal = BIOME_PALETTES[bid] || BIOME_PALETTES.middle_east;

      const patches = [];
      const forests = [];
      const mountains = [];
      const rivers = [];
      const craters = [];
      const faults = [];
      const highways = [];
      const militaryConvoys = [];
      const intercityFlyers = [];
      const wildAnimals = [];
      const coastWaves = [];
      const seaCreatures = [];

      // 1. Sample coastline waves & offshore sea creatures directly from PLATE_MASKS!
      for (let ri = 0; ri < masks.length; ri++) {
        const ring = masks[ri];
        if (ring.length < 8) continue;
        // Signed area to determine outward normal
        let area2 = 0;
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i], b = ring[(i + 1) % ring.length];
          area2 += (a[0] * b[1] - b[0] * a[1]);
        }
        const ccw = area2 > 0;
        const step = Math.max(2, Math.floor(ring.length / 44));
        for (let i = 0; i < ring.length - 1; i += step) {
          const p0 = ring[i], p1 = ring[(i + 1) % ring.length];
          const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
          const segLen = Math.hypot(dx, dy);
          if (segLen < 0.08 || segLen > 8) continue;
          // Outward unit normal in (lng, lat)
          const nx = (ccw ? dy : -dy) / segLen;
          const ny = (ccw ? -dx : dx) / segLen;
          const mx = (p0[0] + p1[0]) * 0.5, my = (p0[1] + p1[1]) * 0.5;
          // Verify outward direction actually lands in water
          const testX = mx + nx * 0.35, testY = my + ny * 0.35;
          const sign = pointInMasks(testX, testY, masks) ? -1 : 1;
          const onx = nx * sign, ony = ny * sign;

          coastWaves.push({
            x0: p0[0], y0: p0[1], x1: p1[0], y1: p1[1],
            nx: onx, ny: ony, phase: rng() * 6.28
          });

          // Spawn sea creatures safely offshore (1.1° to 4.2° out into open water!)
          if (seaCreatures.length < 20 && rng() < 0.36) {
            const distOff = 1.1 + rng() * 3.1;
            const cx = mx + onx * distOff;
            const cy = my + ony * distOff;
            if (!pointInMasks(cx, cy, masks) && Math.abs(cy) < 76) {
              const kr = rng();
              seaCreatures.push({
                x: cx, y: cy, homeX: cx, homeY: cy,
                ang: Math.atan2(ony, onx) + Math.PI * 0.5 + (rng() - 0.5) * 0.6,
                turnSpd: (rng() < 0.5 ? 1 : -1) * (0.08 + rng() * 0.14),
                spd: 0.045 + rng() * 0.055,
                kind: kr < 0.45 ? "leviathan" : (kr < 0.78 ? "manta" : "squid"),
                size: 0.75 + rng() * 0.55,
                phase: rng() * 6.28
              });
            }
          }
        }
      }

      // 2. Rich landform patches, forests, shaded 3-tier mountains, rivers, craters, faults & wildlife per country
      for (const c of clist) {
        let minX = 999, maxX = -999, minY = 999, maxY = -999;
        for (const r of c.r) for (const pt of r) {
          if (pt[0] < minX) minX = pt[0]; if (pt[0] > maxX) maxX = pt[0];
          if (pt[1] < minY) minY = pt[1]; if (pt[1] > maxY) maxY = pt[1];
        }
        const spanX = Math.min(30, Math.max(1.5, maxX - minX));
        const spanY = Math.min(24, Math.max(1.5, maxY - minY));
        const pCount = Math.min(13, Math.max(4, Math.floor((spanX * spanY) / 11) + 3));

        for (let i = 0; i < pCount; i++) {
          const px = minX + rng() * (maxX - minX);
          const py = minY + rng() * (maxY - minY);
          const rx = (0.38 + rng() * 1.45) * Math.min(2.4, Math.sqrt(spanX) * 0.38);
          const ry = rx * (0.42 + rng() * 0.56);
          const rot = rng() * Math.PI;
          const roll = rng();
          const kind = roll < 0.36 ? "patchA" : (roll < 0.64 ? "patchB" : (roll < 0.82 ? "oasis" : "ash"));
          const verts = [];
          for (let k = 0; k < 9; k++) {
            const a = (k / 9) * Math.PI * 2;
            const rad = 0.74 + rng() * 0.44;
            const lx = Math.cos(a) * rx * rad, ly = Math.sin(a) * ry * rad;
            verts.push([px + lx * Math.cos(rot) - ly * Math.sin(rot), py + lx * Math.sin(rot) + ly * Math.cos(rot)]);
          }
          patches.push({ kind, verts });

          // Populate mutant wilderness forest canopies inside oasis/forest patches
          if ((kind === "oasis" || (pal.fauna === "forest" || pal.fauna === "jungle") && roll < 0.45) && forests.length < 75) {
            const trees = [];
            const nT = 7 + Math.floor(rng() * 8);
            for (let t = 0; t < nT; t++) {
              trees.push({
                x: px + (rng() - 0.5) * rx * 1.15,
                y: py + (rng() - 0.5) * ry * 1.15,
                r: 0.015 + rng() * 0.025,
                shade: rng()
              });
            }
            forests.push({ cx: px, cy: py, rad: Math.max(rx, ry), trees });
          }
        }

        // 3-tier shaded mountain chains
        const mCount = Math.min(5, Math.max(1, Math.floor((spanX + spanY) / 9)));
        for (let i = 0; i < mCount; i++) {
          const mx = minX + (0.14 + rng() * 0.72) * (maxX - minX);
          const my = minY + (0.14 + rng() * 0.72) * (maxY - minY);
          const rx = (0.35 + rng() * 1.15) * Math.min(2.2, spanX * 0.14);
          const ry = rx * (0.34 + rng() * 0.40);
          const rot = rng() * Math.PI;
          const outer = [], mid = [], peak = [];
          for (let k = 0; k < 9; k++) {
            const a = (k / 9) * Math.PI * 2;
            const r1 = 0.76 + rng() * 0.38;
            const lx = Math.cos(a) * rx * r1, ly = Math.sin(a) * ry * r1;
            const ox = mx + lx * Math.cos(rot) - ly * Math.sin(rot);
            const oy = my + lx * Math.sin(rot) + ly * Math.cos(rot);
            outer.push([ox, oy]);
            mid.push([mx + (ox - mx) * 0.62, my + (oy - my) * 0.62]);
            peak.push([mx + (ox - mx) * 0.28, my + (oy - my) * 0.28]);
          }
          mountains.push({ outer, mid, peak, snowy: Math.abs(my) > 36 || rng() < 0.25 });
        }

        // Winding Rivers / Dried Riverbeds
        if (rng() < 0.80) {
          let rx = minX + (0.2 + rng() * 0.6) * (maxX - minX);
          let ry = minY + (0.2 + rng() * 0.6) * (maxY - minY);
          let ang = rng() * Math.PI * 2;
          const pts = [[rx, ry]];
          const step = Math.min(1.1, Math.max(0.24, (spanX + spanY) * 0.032));
          for (let s = 0; s < 8; s++) {
            ang += (rng() - 0.5) * 0.85;
            rx += Math.cos(ang) * step;
            ry += Math.sin(ang) * step * 0.8;
            pts.push([rx, ry]);
          }
          rivers.push({ pts, dried: pal.fauna === "desert" && rng() < 0.52 });
        }

        // Scorched impact craters & tectonic fault scars
        if (rng() < 0.65) {
          craters.push({
            x: minX + (0.15 + rng() * 0.7) * (maxX - minX),
            y: minY + (0.15 + rng() * 0.7) * (maxY - minY),
            r: 0.08 + rng() * 0.22
          });
        }
        if (rng() < 0.85) {
          let fx = minX + rng() * (maxX - minX), fy = minY + rng() * (maxY - minY);
          let ang = rng() * Math.PI * 2;
          const pts = [[fx, fy]];
          const step = Math.min(1.3, Math.max(0.25, (spanX + spanY) * 0.035));
          for (let s = 0; s < 6; s++) {
            ang += (rng() - 0.5) * 0.95;
            fx += Math.cos(ang) * step; fy += Math.sin(ang) * step * 0.78;
            pts.push([fx, fy]);
          }
          faults.push({ pts, glow: rng() < 0.60 });
        }

        // Wilderness Animals outside cities (deserts, forests, tundra — properly scaled, NO labels!)
        const wGroups = Math.min(3, Math.max(1, Math.floor((spanX + spanY) / 14)));
        for (let g = 0; g < wGroups; g++) {
          if (wildAnimals.length >= 64) break;
          const wx = minX + (0.15 + rng() * 0.7) * (maxX - minX);
          const wy = minY + (0.15 + rng() * 0.7) * (maxY - minY);
          // Keep animals away from city centers
          let nearCity = false;
          for (const ct of ctlist) if (Math.hypot(ct.lng - wx, ct.lat - wy) < 0.18) { nearCity = true; break; }
          if (nearCity) continue;

          const fSet = pal.fauna;
          const isBird = rng() < 0.34;
          const species = isBird ? "vulture"
            : fSet === "desert"  ? (rng() < 0.45 ? "camel" : (rng() < 0.75 ? "jackal" : "gazelle"))
            : fSet === "savanna" ? (rng() < 0.5 ? "gazelle" : "jackal")
            : fSet === "tundra"  ? (rng() < 0.55 ? "wolf" : "stag")
            : (rng() < 0.45 ? "wolf" : (rng() < 0.78 ? "stag" : "boar"));

          const packN = species === "vulture" ? 2 : (species === "boar" ? 1 : (2 + Math.floor(rng() * 3)));
          for (let p = 0; p < packN; p++) {
            wildAnimals.push({
              x: wx + (rng() - 0.5) * 0.08,
              y: wy + (rng() - 0.5) * 0.08,
              homeX: wx, homeY: wy,
              ang: rng() * 6.28,
              spd: species === "vulture" ? (0.016 + rng() * 0.012) : (0.0028 + rng() * 0.0025),
              species,
              phase: rng() * 6.28
            });
          }
        }
      }

      // 3. Extensive Inter-City Highway Network (up to 4 connections per city!) + Military Convoys
      const edgeSeen = new Set();
      for (let i = 0; i < ctlist.length; i++) {
        const a = ctlist[i];
        const dists = [];
        for (let j = 0; j < ctlist.length; j++) {
          if (i === j) continue;
          const b = ctlist[j];
          const d = Math.hypot(a.lng - b.lng, a.lat - b.lat);
          if (d < 22.0) dists.push({ j, d });
        }
        dists.sort((u, v) => u.d - v.d);
        const maxLinks = a.tier === 1 ? 4 : 3;
        for (let k = 0; k < Math.min(maxLinks, dists.length); k++) {
          const j = dists[k].j;
          const key = i < j ? `${i}_${j}` : `${j}_${i}`;
          if (edgeSeen.has(key)) continue;
          edgeSeen.add(key);
          const b = ctlist[j];
          const d = dists[k].d;
          const mx = (a.lng + b.lng) * 0.5 + (rng() - 0.5) * d * 0.18;
          const my = (a.lat + b.lat) * 0.5 + (rng() - 0.5) * d * 0.18;
          const pts = [];
          for (let t = 0; t <= 12; t++) {
            const u = t / 12, inv = 1 - u;
            pts.push([
              inv * inv * a.lng + 2 * inv * u * mx + u * u * b.lng,
              inv * inv * a.lat + 2 * inv * u * my + u * u * b.lat
            ]);
          }
          const primary = k < 2 && (a.tier === 1 || b.tier === 1 || d < 8);
          const broken = !primary && rng() < 0.28;
          const hwIdx = highways.length;
          // Place 1–2 military roadside outposts/checkpoints along major highways
          const outposts = [];
          if (primary && d > 1.8) {
            outposts.push(pts[4], pts[8]);
          } else if (!broken && d > 2.5) {
            outposts.push(pts[6]);
          }
          highways.push({ pts, primary, broken, len: d, outposts });

          // Spawn military & emergency convoys patrolling this highway!
          if (!broken && militaryConvoys.length < 95) {
            const nVeh = primary ? (2 + Math.floor(rng() * 3)) : 1;
            for (let v = 0; v < nVeh; v++) {
              const rKind = rng();
              const kind = rKind < 0.34 ? "apc"
                : rKind < 0.58 ? "missile_truck"
                : rKind < 0.78 ? "mil_convoy"
                : rKind < 0.90 ? "tanker" : "medevac";
              militaryConvoys.push({
                hwIdx,
                u: rng(),
                dir: rng() < 0.5 ? 1 : -1,
                spd: (0.018 + rng() * 0.022) / Math.max(0.6, Math.sqrt(d)),
                kind,
                phase: rng() * 6.28
              });
            }
          }
          // Spawn occasional inter-city military transport VTOLs
          if (primary && intercityFlyers.length < 18 && rng() < 0.35) {
            intercityFlyers.push({
              x0: a.lng, y0: a.lat, x1: b.lng, y1: b.lat,
              u: rng(), dir: rng() < 0.5 ? 1 : -1,
              spd: (0.025 + rng() * 0.02) / Math.max(0.7, Math.sqrt(d)),
              phase: rng() * 6.28
            });
          }
        }
      }

      const result = {
        patches, forests, mountains, rivers, craters, faults,
        highways, militaryConvoys, intercityFlyers, wildAnimals,
        coastWaves, seaCreatures
      };
      plateTerrainCache.set(bid, result);
      return result;
    }

    // ===================== UNIQUE CULTURALLY-DIVERSE 2226 METROPOLIS GENERATOR =====================
    const GRID_HALF = 8;
    const STEP_LAT = 0.0020;
    const cityLayoutCache = new Map();

    function getOrBuildCity(city) {
      if (cityLayoutCache.has(city.id)) return cityLayoutCache.get(city.id);
      const rng = mulberry32(hashStr("city_v6_" + city.id));
      const cosLat = Math.max(0.28, Math.cos(city.lat * D2R));
      const stepLat = STEP_LAT;
      const stepLng = stepLat / cosLat;

      const cultureKey = pickCityCulture(city, rng);
      const style = CULTURE_STYLES[cultureKey];
      const crisis = city.flooded
        ? CRISIS_TYPES[5]
        : CRISIS_TYPES[Math.floor(rng() * 5)];

      // Unique city geometry parameters so NO two cities look alike!
      const cityAngle = (rng() - 0.5) * 0.52; // Each city's street grid rotated uniquely (-15° to +15°)
      const wallSides = cultureKey === "desert_bunker" ? 6
        : cultureKey === "persian_me" ? 10
        : cultureKey === "cyber_mega" ? 4 : 8;
      const wallRad = (city.tier === 1 ? 6.3 : 5.2) + (rng() - 0.5) * 0.6;
      const hasRiver = (cultureKey === "euro_river" || cultureKey === "overgrown_citadel" || rng() < 0.35) && !city.flooded;
      const riverAngle = rng() * Math.PI;
      const riverOffset = (rng() - 0.5) * 2.4;
      const hasUrbanFault = crisis.id === "fault_quake" || rng() < 0.22;
      const faultAngle = rng() * Math.PI;
      const faultOffset = (rng() - 0.5) * 2.0;

      // Unique street spacing & missing/collapsed avenues
      const roadMax = Math.max(3, Math.floor(wallRad));
      const mainH = new Set([0, -1, Math.floor(rng() * 3) + 2, -(Math.floor(rng() * 3) + 2)]);
      const mainV = new Set([0, -1, Math.floor(rng() * 3) + 2, -(Math.floor(rng() * 3) + 2)]);
      const hasRingRoad = cultureKey === "persian_me" || cultureKey === "euro_river" || rng() < 0.55;
      const ringRoadR = Math.max(2.6, wallRad * (0.52 + rng() * 0.14));

      const blocks = new Map();
      const savedMap = state.cityBuilds[city.id] || {};
      const smokeSources = [];
      const roadCracks = [];
      const wrecks = [];
      const barricades = [];
      const urbanAnimals = [];

      for (let gx = -GRID_HALF; gx <= GRID_HALF; gx++) {
        for (let gy = -GRID_HALF; gy <= GRID_HALF; gy++) {
          const dist = Math.hypot(gx, gy);
          const key = `${gx},${gy}`;
          if (dist > GRID_HALF + 0.85) continue;

          // Distance from city river / fault line
          const dRiver = hasRiver ? Math.abs(gx * Math.sin(riverAngle) - gy * Math.cos(riverAngle) - riverOffset) : 99;
          const dFault = hasUrbanFault ? Math.abs(gx * Math.sin(faultAngle) - gy * Math.cos(faultAngle) - faultOffset) : 99;

          let type = "ruin";
          let subBuildings = [];
          const isOutsideWall = dist > wallRad;

          if (gx === 0 && gy === 0) {
            type = "citadel";
          } else if (hasRiver && dRiver < 0.62) {
            type = "river_canal";
          } else if (hasUrbanFault && dFault < 0.52) {
            type = "fault_chasm";
          } else if ((city.flooded || cultureKey === "seawall_port") && (isOutsideWall || (rng() < 0.22 && dist > 2.2))) {
            type = "flooded_ruin";
          } else if (isOutsideWall) {
            const rr = rng();
            type = rr < 0.56 ? "rubble" : (rr < 0.88 ? "ruin" : "camp");
          } else {
            // 200 years post-apocalypse -> ~72% heavily ruined / rubble / emergency camps!
            const rr = rng();
            if (dist <= 1.5 && rr < 0.32) {
              type = rng() < 0.55 ? "bunker" : "old_infra";
            } else if (rr < 0.50) {
              type = "ruin";
            } else if (rr < 0.70) {
              type = "rubble";
            } else if (rr < 0.84) {
              type = "camp";
            } else if (rr < 0.94) {
              type = "bunker";
            } else {
              type = "old_infra";
            }
          }

          const makeSub = (ox, oy, w, h, elev, damaged) => ({
            ox, oy, w, h, elev, damaged,
            litSeed: rng(),
            shape: (cultureKey === "persian_me" && rng() < 0.35) ? "dome"
                 : (cultureKey === "desert_bunker" && rng() < 0.45) ? "hex"
                 : (cultureKey === "cyber_mega" && rng() < 0.45) ? "neon_tower"
                 : "rect",
            hasHelipad: !damaged && rng() < 0.16,
            hasVines: cultureKey === "overgrown_citadel" || rng() < 0.14,
            hasNeon: cultureKey === "cyber_mega" && rng() < 0.52,
            neonCol: rng() < 0.45 ? "#22d3ee" : (rng() < 0.75 ? "#e879f9" : "#f59e0b"),
            hasHazard: damaged && rng() < 0.42,
            collapseSide: Math.floor(rng() * 4)
          });

          if (type === "ruin" || type === "bunker" || type === "flooded_ruin") {
            const layout = rng();
            const isDam = type !== "bunker";
            const tallBoost = cultureKey === "cyber_mega" ? 1.45 : (cultureKey === "desert_bunker" ? 0.72 : 1.0);
            const baseH = (type === "bunker" ? (0.48 + rng() * 0.42) : (0.28 + rng() * 0.75)) * tallBoost;
            if (layout < 0.30) {
              subBuildings.push(makeSub(-0.18, -0.18, 0.30, 0.28, baseH, isDam));
              subBuildings.push(makeSub(+0.18, -0.17, 0.28, 0.30, baseH * 0.85, isDam));
              subBuildings.push(makeSub(-0.17, +0.18, 0.31, 0.28, baseH * 0.72, isDam));
              subBuildings.push(makeSub(+0.19, +0.18, 0.26, 0.27, baseH * 0.95, isDam));
            } else if (layout < 0.58) {
              subBuildings.push(makeSub(-0.20, 0.0, 0.30, 0.64, baseH, isDam));
              subBuildings.push(makeSub(+0.19, -0.17, 0.28, 0.28, baseH * 0.75, isDam));
              subBuildings.push(makeSub(+0.19, +0.17, 0.28, 0.28, baseH * 0.88, isDam));
            } else if (layout < 0.82) {
              subBuildings.push(makeSub(0.0, -0.18, 0.64, 0.26, baseH, isDam));
              subBuildings.push(makeSub(0.0, +0.18, 0.64, 0.26, baseH * 0.82, isDam));
            } else {
              // Courtyard compound / shattered megablock
              subBuildings.push(makeSub(0.0, 0.0, 0.56, 0.56, baseH * 1.1, isDam));
            }
          } else if (type === "camp") {
            const nT = 5 + Math.floor(rng() * 4);
            for (let t = 0; t < nT; t++) {
              subBuildings.push({
                ox: (rng() - 0.5) * 0.58, oy: (rng() - 0.5) * 0.58,
                w: 0.13 + rng() * 0.08, h: 0.09 + rng() * 0.06,
                isMed: t === 0, colIdx: Math.floor(rng() * 3)
              });
            }
          } else if (type === "rubble") {
            subBuildings.push({
              ox: (rng() - 0.5) * 0.24, oy: (rng() - 0.5) * 0.24,
              craterR: 0.17 + rng() * 0.16,
              chunks: Array.from({ length: 9 }, () => ({
                x: (rng() - 0.5) * 0.64, y: (rng() - 0.5) * 0.64, s: 0.05 + rng() * 0.08
              }))
            });
          }

          const playerType = savedMap[key] || null;
          const blk = {
            gx, gy, key,
            baseType: type,
            type: playerType || type,
            builtByPlayer: !!playerType,
            builtAt: 0,
            subBuildings,
            smoke: (type === "ruin" || type === "rubble") && rng() < (crisis.id === "wildfire_smog" ? 0.50 : 0.30),
            smokePhase: rng() * 10
          };
          blocks.set(key, blk);
          if (blk.smoke) smokeSources.push(blk);

          if (dist < wallRad + 1.0 && rng() < 0.48) {
            roadCracks.push({ gx: gx + 0.5, gy: gy + (rng() - 0.5) * 0.6, len: 0.26 + rng() * 0.36 });
          }
          if (dist < wallRad + 0.4 && rng() < 0.26) {
            wrecks.push({ gx: gx + (rng() < 0.5 ? 0.44 : -0.44), gy: gy + (rng() - 0.5) * 0.5, ang: rng() * Math.PI });
          }
        }
      }

      // Military checkpoints & roadblocks
      const gateDist = Math.round(wallRad);
      const cpList = [
        [0, gateDist - 0.5, true], [0, -gateDist + 0.5, true],
        [gateDist - 0.5, 0, false], [-gateDist + 0.5, 0, false],
        [2.5, 0, false], [-2.5, 0, false], [0, 2.5, true], [0, -2.5, true]
      ];
      if (crisis.id === "martial_siege") {
        cpList.push([1.5, 1.5, true], [-1.5, -1.5, true], [1.5, -1.5, false], [-1.5, 1.5, false]);
      }
      for (const [bx, by, h] of cpList) barricades.push({ gx: bx, gy: by, horiz: h });

      // Culturally & crisis-weighted ground vehicles (heavy military presence in emergency!)
      const vehicles = [];
      function spawnVehicle(forcedKind = null) {
        const horiz = rng() < 0.5;
        const laneInt = Math.floor((rng() * 2 - 1) * roadMax);
        const dir = rng() < 0.5 ? 1 : -1;
        const pos = (rng() * 2 - 1) * (roadMax - 0.5);
        const r = rng();
        const kind = forcedKind || (
          crisis.id === "martial_siege"
            ? (r < 0.40 ? "apc" : (r < 0.65 ? "missile_truck" : (r < 0.85 ? "convoy" : "medic")))
            : (r < 0.26 ? "apc" : (r < 0.44 ? "convoy" : (r < 0.62 ? "tanker" : (r < 0.80 ? "buggy" : "medic"))))
        );
        vehicles.push({
          gx: horiz ? pos : (laneInt + 0.5),
          gy: horiz ? (laneInt + 0.5) : pos,
          vx: horiz ? dir : 0, vy: horiz ? 0 : dir,
          kind,
          spd: kind === "buggy" ? (0.58 + rng() * 0.26)
             : kind === "medic" ? (0.50 + rng() * 0.20)
             : kind === "apc"   ? (0.34 + rng() * 0.16)
             : (0.26 + rng() * 0.15),
          phase: rng() * 6.28
        });
      }
      const initV = city.tier === 1 ? 28 : 18;
      for (let i = 0; i < initV; i++) spawnVehicle();
      for (const blk of blocks.values()) {
        if (blk.type === "depot") { spawnVehicle("apc"); spawnVehicle("convoy"); }
        if (blk.type === "water") { spawnVehicle("tanker"); }
      }

      // 2226 Flying Vehicles over the city (Hover-Crafts, Military Patrol VTOLs, Cargo Drones)
      const flyers = [];
      const nFly = (cultureKey === "cyber_mega" ? 9 : 6) + (city.tier === 1 ? 3 : 0);
      for (let i = 0; i < nFly; i++) {
        const ang = rng() * 6.28;
        const r = 1.0 + rng() * (wallRad - 0.6);
        const fr = rng();
        flyers.push({
          gx: Math.cos(ang) * r, gy: Math.sin(ang) * r,
          ang: rng() * 6.28,
          turnSpd: (rng() < 0.5 ? 1 : -1) * (0.14 + rng() * 0.24),
          spd: 0.72 + rng() * 0.58,
          alt: 0.35 + rng() * 0.35, // visual altitude shadow offset
          kind: fr < 0.42 ? "hovercar" : (fr < 0.75 ? "patrol_vtol" : "cargo_drone"),
          phase: rng() * 6.28
        });
      }

      // 2226 Post-Apocalyptic Urban Animals INSIDE the city (small true-to-life scale, NO labels!)
      // Wasteland Dogs (سگ‌های بقای ۲۲۲۶), Mutant Alley Cats (گربه‌های ۲۲۲۶), Ash-Pigeons/Crows (پرنده‌های ۲۲۲۶)
      const nDogs = 8 + Math.floor(rng() * 6);
      for (let i = 0; i < nDogs; i++) {
        urbanAnimals.push({
          kind: "dog",
          gx: (rng() - 0.5) * wallRad * 1.4,
          gy: (rng() - 0.5) * wallRad * 1.4,
          ang: rng() * 6.28,
          spd: 0.14 + rng() * 0.09,
          phase: rng() * 6.28,
          cyberTag: rng() < 0.5
        });
      }
      const nCats = 9 + Math.floor(rng() * 6);
      for (let i = 0; i < nCats; i++) {
        urbanAnimals.push({
          kind: "cat",
          gx: (rng() - 0.5) * wallRad * 1.35,
          gy: (rng() - 0.5) * wallRad * 1.35,
          ang: rng() * 6.28,
          spd: 0.11 + rng() * 0.08,
          phase: rng() * 6.28,
          eyeCol: rng() < 0.5 ? "#38bdf8" : "#fde047"
        });
      }
      const nBirds = 14 + Math.floor(rng() * 10);
      for (let i = 0; i < nBirds; i++) {
        urbanAnimals.push({
          kind: "bird",
          gx: (rng() - 0.5) * wallRad * 1.5,
          gy: (rng() - 0.5) * wallRad * 1.5,
          ang: rng() * 6.28,
          spd: 0.32 + rng() * 0.24,
          phase: rng() * 6.28,
          wingCol: rng() < 0.5 ? "#94a3b8" : "#475569"
        });
      }

      const layout = {
        city, cultureKey, style, crisis,
        cityAngle, cosA: Math.cos(cityAngle), sinA: Math.sin(cityAngle),
        wallSides, wallRad, roadMax, mainH, mainV, hasRingRoad, ringRoadR,
        hasRiver, riverAngle, riverOffset, hasUrbanFault, faultAngle, faultOffset,
        stepLat, stepLng, cosLat,
        blocks, smokeSources, roadCracks, wrecks, barricades,
        vehicles, flyers, urbanAnimals, spawnVehicle,
        fxBursts: [],
        recoveryPct: 14,
        poweredSet: new Set(),
        hydratedSet: new Set()
      };
      recomputeCityMetrics(layout);
      cityLayoutCache.set(city.id, layout);
      return layout;
    }

    function recomputeCityMetrics(layout) {
      let totalInner = 0, healthyPts = 0;
      const powered = new Set(), hydrated = new Set();
      const emitters = [];
      for (const b of layout.blocks.values()) {
        if (b.type === "citadel") emitters.push({ gx: b.gx, gy: b.gy, r: 2.2, power: true, water: true });
        else if (b.type === "power") emitters.push({ gx: b.gx, gy: b.gy, r: 3.5, power: true, water: false });
        else if (b.type === "water" || b.type === "farm") emitters.push({ gx: b.gx, gy: b.gy, r: 2.8, power: false, water: true });
        else if (b.type === "depot" || b.type === "defense") emitters.push({ gx: b.gx, gy: b.gy, r: 2.6, power: true, water: false });
      }
      for (const b of layout.blocks.values()) {
        const dCenter = Math.hypot(b.gx, b.gy);
        let isPow = false, isHyd = false;
        for (const em of emitters) {
          const d = Math.hypot(b.gx - em.gx, b.gy - em.gy);
          if (d <= em.r) { if (em.power) isPow = true; if (em.water) isHyd = true; }
        }
        b.powered = isPow; b.hydrated = isHyd;
        if (isPow) powered.add(b.key);
        if (isHyd) hydrated.add(b.key);
        if (dCenter <= layout.wallRad && b.type !== "river_canal" && b.type !== "fault_chasm") {
          totalInner++;
          if (b.type === "citadel") healthyPts += 1.0;
          else if (b.builtByPlayer && b.type !== "cleared") healthyPts += 2.7;
          else if (b.type === "cleared") healthyPts += 0.45;
          else if (b.type === "bunker") healthyPts += isPow ? 0.72 : 0.28;
          else if (b.type === "old_infra") healthyPts += 0.38;
          else if (b.type === "camp") healthyPts += isHyd ? 0.42 : 0.14;
          else healthyPts += 0.03;
        }
      }
      layout.poweredSet = powered;
      layout.hydratedSet = hydrated;
      layout.recoveryPct = Math.max(6, Math.min(100, Math.round((healthyPts / Math.max(1, totalInner)) * 100)));
    }

    // ===================== RELATIVE NEIGHBOR PLATES CACHE =====================
    let relCache = { activeId: null, driftP: -1, plates: [] };
    function getRelativeNeighborPlates() {
      if (state.driftP <= 0.001) return [];
      if (relCache.activeId === activeBlockId && Math.abs(relCache.driftP - state.driftP) < 1e-4) return relCache.plates;
      const P_actT = transpose3(FZ.getPlateMatrix(activeBlockId, state.driftP));
      const out = [];
      for (const bid in BLOCKS) {
        if (bid === activeBlockId) continue;
        const R_rel = FZ.mul3(P_actT, FZ.getPlateMatrix(bid, state.driftP));
        const blk = BLOCKS[bid];
        const clist = countriesByPlate[bid] || [];
        const projCountries = [];
        for (const c of clist) {
          const rings = [];
          for (const r of c.r) {
            const pr = [];
            for (let i = 0; i < r.length; i++) {
              const [x, y, z] = FZ.llToXYZ(r[i][0], r[i][1]);
              const [rx, ry, rz] = FZ.applyMat(R_rel, x, y, z);
              pr.push(FZ.xyzToLL(rx, ry, rz));
            }
            rings.push(pr);
          }
          projCountries.push({ id: c.id, rings });
        }
        out.push({ bid, c22: blk.c22, countries: projCountries });
      }
      relCache = { activeId: activeBlockId, driftP: state.driftP, plates: out };
      return out;
    }

    // ===================== CAMERA, MOBILE PINCH & BUILD STATE =====================
    const TILE_SIZE = 256;
    const MAX_CITY_ZOOM = 18.4;
    let W = 0, H = 0;
    function getMinExitZoom() { return W < 640 ? 4.10 : 4.90; }

    let cLng = 51.389, cLat = 35.689, cZoom = 6.0;
    let targetDive = null;
    let activeCountry = null;
    let activeBlockId = "middle_east";
    let focusedCity = null;
    let nightTheme = true;
    let buildBarOpen = true;
    let activeTool = "pan";
    let hoverScreen = null;
    let lastRenderT = performance.now();

    function resize() {
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = Math.floor(W * dpr); canvas.height = Math.floor(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener("resize", resize);

    function findNearestCityOnPlate(lng, lat, bid) {
      const list = citiesByPlate[bid] || allCities;
      let best = list[0], bestD = 1e9;
      for (const ct of list) {
        const d = (ct.lng - lng) ** 2 + (ct.lat - lat) ** 2;
        if (d < bestD) { bestD = d; best = ct; }
      }
      return best;
    }

    function buildRingsPath(rings, zInt, cxTile, cyTile, ts, checkWrap = false) {
      const path = new Path2D();
      const halfW = W * 0.5, halfH = H * 0.5;
      const worldPx = Math.pow(2, zInt) * ts;
      for (let ri = 0; ri < rings.length; ri++) {
        const ring = rings[ri];
        if (ring.length < 3) continue;
        if (checkWrap) {
          let wraps = false;
          for (let i = 1; i < ring.length; i++) if (Math.abs(ring[i][0] - ring[i - 1][0]) > 140) { wraps = true; break; }
          if (wraps) continue;
        }
        let dx0 = (lon2tile(ring[0][0], zInt) - cxTile) * ts;
        let wrapOff = 0;
        if (dx0 > worldPx * 0.5) wrapOff = -worldPx;
        else if (dx0 < -worldPx * 0.5) wrapOff = worldPx;
        for (let i = 0; i < ring.length; i++) {
          const sx = halfW + (lon2tile(ring[i][0], zInt) - cxTile) * ts + wrapOff;
          const sy = halfH + (lat2tile(ring[i][1], zInt) - cyTile) * ts;
          if (i === 0) path.moveTo(sx, sy); else path.lineTo(sx, sy);
        }
        path.closePath();
      }
      return path;
    }

    function getViewRotRad() {
      if (state.driftP <= 0.01) return 0;
      const t = Math.max(0, Math.min(1, (9.2 - cZoom) / 4.2));
      if (t <= 0.001) return 0;
      const d0 = FZ.driftedLngLat(cLng, cLat, activeBlockId, state.driftP);
      const dE = FZ.driftedLngLat(cLng + 0.5, cLat, activeBlockId, state.driftP);
      let dLng = ((dE[0] - d0[0] + 540) % 360) - 180;
      return Math.atan2(-(dE[1] - d0[1]), dLng * Math.cos(d0[1] * D2R)) * t;
    }

    // ===================== TOP-DOWN 2D VEHICLE & ANIMAL DRAWING LIBRARY (NO LABELS!) =====================
    function drawVehicleTopDown(x, y, ang, len, kind, accentCol, now, phase, showHeadlights) {
      const w = len * 0.48;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);

      if (showHeadlights) {
        const hlLen = len * (kind === "apc" || kind === "missile_truck" ? 2.5 : 1.9);
        const hlGrad = ctx.createLinearGradient(len * 0.44, 0, len * 0.44 + hlLen, 0);
        hlGrad.addColorStop(0, kind === "tanker" ? "rgba(186,230,253,0.48)" : "rgba(255,244,195,0.52)");
        hlGrad.addColorStop(1, "rgba(255,244,195,0)");
        ctx.fillStyle = hlGrad;
        ctx.beginPath();
        ctx.moveTo(len * 0.44, -w * 0.34);
        ctx.lineTo(len * 0.44 + hlLen, -w * 1.15);
        ctx.lineTo(len * 0.44 + hlLen, +w * 1.15);
        ctx.lineTo(len * 0.44, +w * 0.34);
        ctx.closePath();
        ctx.fill();
      }

      // Ground shadow
      ctx.fillStyle = "rgba(0,0,0,0.42)";
      ctx.fillRect(-len * 0.58 + 1.2, -w * 0.5 + 1.5, len * 1.12, w);

      if (kind === "apc") {
        // Sloped Armored Military APC + Gun Turret
        ctx.fillStyle = "#3f4d3b";
        ctx.beginPath();
        ctx.moveTo(len * 0.54, -w * 0.36); ctx.lineTo(len * 0.54, w * 0.36);
        ctx.lineTo(len * 0.25, w * 0.54); ctx.lineTo(-len * 0.54, w * 0.52);
        ctx.lineTo(-len * 0.54, -w * 0.52); ctx.lineTo(len * 0.25, -w * 0.54);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#65785c"; ctx.lineWidth = 0.7; ctx.stroke();
        // Turret + barrel
        ctx.fillStyle = "#263024";
        ctx.beginPath(); ctx.arc(-len * 0.04, 0, w * 0.34, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = Math.max(1, w * 0.16);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len * 0.62, 0); ctx.stroke();
      } else if (kind === "missile_truck") {
        // Heavy Military Missile / Radar Launcher Truck
        ctx.fillStyle = "#3b4437";
        ctx.fillRect(-len * 0.68, -w * 0.54, len * 0.88, w * 1.08);
        ctx.fillStyle = "#525e4b";
        ctx.fillRect(len * 0.24, -w * 0.48, len * 0.36, w * 0.96);
        // Twin tactical missile canisters
        ctx.fillStyle = "#cbd5e1";
        ctx.fillRect(-len * 0.58, -w * 0.36, len * 0.66, w * 0.26);
        ctx.fillRect(-len * 0.58, +w * 0.10, len * 0.66, w * 0.26);
        ctx.fillStyle = "#ef4444";
        ctx.fillRect(len * 0.02, -w * 0.36, len * 0.08, w * 0.26);
        ctx.fillRect(len * 0.02, +w * 0.10, len * 0.08, w * 0.26);
      } else if (kind === "convoy" || kind === "mil_convoy") {
        ctx.fillStyle = "#475569";
        ctx.fillRect(-len * 0.65, -w * 0.52, len * 0.78, w * 1.04);
        ctx.fillStyle = accentCol || "#d97706";
        ctx.fillRect(len * 0.18, -w * 0.46, len * 0.38, w * 0.92);
      } else if (kind === "tanker") {
        ctx.fillStyle = "#0284c7";
        ctx.fillRect(-len * 0.58, -w * 0.48, len * 0.76, w * 0.96);
        ctx.fillStyle = "#bae6fd";
        ctx.fillRect(-len * 0.48, -w * 0.20, len * 0.52, w * 0.40);
        ctx.fillStyle = "#334155";
        ctx.fillRect(len * 0.20, -w * 0.42, len * 0.34, w * 0.84);
      } else if (kind === "medic" || kind === "medevac") {
        ctx.fillStyle = "#e2e8f0";
        ctx.fillRect(-len * 0.46, -w * 0.48, len * 0.92, w * 0.96);
        const siren = Math.sin(now * 0.020 + phase) > 0;
        ctx.fillStyle = siren ? "#ef4444" : "#3b82f6";
        ctx.beginPath(); ctx.arc(0, 0, Math.max(1.6, w * 0.44), 0, Math.PI * 2); ctx.fill();
      } else {
        // Fast Wasteland Patrol Buggy
        ctx.fillStyle = "#92400e";
        ctx.fillRect(-len * 0.36, -w * 0.44, len * 0.74, w * 0.88);
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(-len * 0.08, -w * 0.28, len * 0.28, w * 0.56);
      }

      // Red taillights
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(-len * 0.60, -w * 0.38, Math.max(1.1, len * 0.09), w * 0.20);
      ctx.fillRect(-len * 0.60, +w * 0.18, Math.max(1.1, len * 0.09), w * 0.20);
      ctx.restore();
    }

    function drawFlyingCraft2226(x, y, ang, sz, kind, col, altPx, now, phase) {
      const tSec = now * 0.001;
      // Offset ground shadow
      ctx.save();
      ctx.translate(x + altPx, y + altPx * 1.18);
      ctx.rotate(ang);
      ctx.fillStyle = "rgba(0,0,0,0.34)";
      ctx.beginPath(); ctx.ellipse(0, 0, sz * 0.85, sz * 0.52, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);

      // Subtle thruster ion trail
      const tr = ctx.createLinearGradient(-sz * 2.2, 0, -sz * 0.4, 0);
      tr.addColorStop(0, "rgba(56,189,248,0)");
      tr.addColorStop(1, kind === "patrol_vtol" ? "rgba(245,193,93,0.55)" : "rgba(107,228,220,0.58)");
      ctx.strokeStyle = tr; ctx.lineWidth = Math.max(1.2, sz * 0.22);
      ctx.beginPath(); ctx.moveTo(-sz * 2.1, -sz * 0.24); ctx.lineTo(-sz * 0.4, -sz * 0.24);
      ctx.moveTo(-sz * 2.1, +sz * 0.24); ctx.lineTo(-sz * 0.4, +sz * 0.24); ctx.stroke();

      if (kind === "patrol_vtol") {
        // Armored Military Tilt-Rotor VTOL / Gunship
        ctx.fillStyle = "#334155";
        ctx.beginPath();
        ctx.moveTo(sz * 0.95, 0); ctx.lineTo(sz * 0.15, -sz * 0.36); ctx.lineTo(-sz * 0.78, -sz * 0.26);
        ctx.lineTo(-sz * 0.78, +sz * 0.26); ctx.lineTo(sz * 0.15, +sz * 0.36);
        ctx.closePath(); ctx.fill();
        // Swept wings + dual spinning ducted rotors
        ctx.fillStyle = "#475569";
        ctx.fillRect(-sz * 0.15, -sz * 0.92, sz * 0.32, sz * 1.84);
        ctx.strokeStyle = "rgba(186,230,253,0.55)"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(0, -sz * 0.78, sz * 0.28, 0, Math.PI * 2);
        ctx.arc(0, +sz * 0.78, sz * 0.28, 0, Math.PI * 2); ctx.stroke();
        // Cockpit glass & scanner strobe
        ctx.fillStyle = col;
        ctx.fillRect(sz * 0.28, -sz * 0.16, sz * 0.32, sz * 0.32);
      } else if (kind === "cargo_drone") {
        // Heavy Quad-Thruster 2226 Cargo Hover-Drone
        ctx.fillStyle = "#475569";
        ctx.fillRect(-sz * 0.55, -sz * 0.42, sz * 1.1, sz * 0.84);
        ctx.fillStyle = "#d97706";
        ctx.fillRect(-sz * 0.35, -sz * 0.26, sz * 0.7, sz * 0.52);
        ctx.fillStyle = "#6be4dc";
        for (const [rx, ry] of [[-0.58,-0.52],[0.58,-0.52],[-0.58,0.52],[0.58,0.52]]) {
          ctx.beginPath(); ctx.arc(rx * sz, ry * sz, sz * 0.18, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        // Sleek 2226 Hover-Car / Spinner
        ctx.fillStyle = "#1e293b";
        ctx.beginPath();
        ctx.moveTo(sz * 0.75, 0); ctx.lineTo(sz * 0.2, -sz * 0.42);
        ctx.lineTo(-sz * 0.65, -sz * 0.32); ctx.lineTo(-sz * 0.65, +sz * 0.32);
        ctx.lineTo(sz * 0.2, +sz * 0.42); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = col; ctx.lineWidth = 0.9; ctx.stroke();
        ctx.fillStyle = "#e0f2fe";
        ctx.fillRect(sz * 0.05, -sz * 0.18, sz * 0.32, sz * 0.36);
      }

      if (Math.sin(tSec * 7 + phase) > 0.55) {
        ctx.fillStyle = "#f45d5d";
        ctx.beginPath(); ctx.arc(-sz * 0.62, 0, Math.max(1.1, sz * 0.14), 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // Top-down 2D Animals (Wilderness & 2226 Post-Apocalyptic Urban Dogs/Cats/Birds — strictly realistic scale, NO text!)
    function drawTopDownAnimal(x, y, ang, s, kind, now, phase, extra) {
      const t = now * 0.006 + phase;
      const stride = Math.sin(t * 2.2) * s * 0.32;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);

      if (kind === "bird" || kind === "vulture") {
        // Offset tiny shadow + flapping wings
        const flap = Math.sin(t * (kind === "bird" ? 4.5 : 1.4));
        const span = s * (kind === "vulture" ? 1.85 : 1.35);
        const wingY = span * (0.45 + 0.55 * Math.abs(flap));
        ctx.fillStyle = "rgba(0,0,0,0.28)";
        ctx.beginPath(); ctx.ellipse(s * 0.9, s * 1.1, s * 0.55, wingY * 0.6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = extra || (kind === "vulture" ? "#3b2f26" : "#64748b");
        ctx.lineWidth = Math.max(1.0, s * 0.42);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(s * 0.15, 0); ctx.quadraticCurveTo(-s * 0.15, -wingY * 0.65, -s * 0.45, -wingY);
        ctx.moveTo(s * 0.15, 0); ctx.quadraticCurveTo(-s * 0.15, +wingY * 0.65, -s * 0.45, +wingY);
        ctx.stroke();
        ctx.fillStyle = kind === "vulture" ? "#574538" : "#cbd5e1";
        ctx.beginPath(); ctx.ellipse(0, 0, s * 0.55, s * 0.24, 0, 0, Math.PI * 2); ctx.fill();
      } else if (kind === "dog" || kind === "wolf" || kind === "jackal") {
        // 2226 Wasteland Hound / Wolf / Desert Jackal (lean scarred silhouette, 4 animated legs + wagging tail)
        const bodyCol = kind === "dog" ? "#6b5442" : (kind === "wolf" ? "#64748b" : "#9c7a4c");
        const ridgeCol = kind === "dog" ? "#292524" : "#334155";
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.beginPath(); ctx.ellipse(s * 0.15, s * 0.22, s * 0.95, s * 0.42, 0, 0, Math.PI * 2); ctx.fill();
        // 4 striding legs
        ctx.strokeStyle = ridgeCol; ctx.lineWidth = Math.max(0.9, s * 0.24);
        ctx.beginPath();
        ctx.moveTo(s * 0.35 + stride, -s * 0.26); ctx.lineTo(s * 0.45 + stride, -s * 0.48);
        ctx.moveTo(s * 0.35 - stride, +s * 0.26); ctx.lineTo(s * 0.45 - stride, +s * 0.48);
        ctx.moveTo(-s * 0.42 - stride, -s * 0.24); ctx.lineTo(-s * 0.52 - stride, -s * 0.46);
        ctx.moveTo(-s * 0.42 + stride, +s * 0.24); ctx.lineTo(-s * 0.52 + stride, +s * 0.46);
        ctx.stroke();
        // Wagging tail
        const wag = Math.sin(t * 3.0) * s * 0.32;
        ctx.strokeStyle = bodyCol; ctx.lineWidth = Math.max(0.8, s * 0.20);
        ctx.beginPath(); ctx.moveTo(-s * 0.65, 0); ctx.quadraticCurveTo(-s * 1.05, wag, -s * 1.25, wag * 1.3); ctx.stroke();
        // Lean torso & armored/bristled spine
        ctx.fillStyle = bodyCol;
        ctx.beginPath(); ctx.ellipse(0, 0, s * 0.78, s * 0.34, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = ridgeCol;
        ctx.fillRect(-s * 0.35, -s * 0.14, s * 0.62, s * 0.28);
        // Snout & pointed ears
        ctx.fillStyle = bodyCol;
        ctx.beginPath(); ctx.ellipse(s * 0.82, 0, s * 0.34, s * 0.22, 0, 0, Math.PI * 2); ctx.fill();
        // Subtle 2226 cyber-collar / optic tag on wasteland street dogs
        if (kind === "dog" && extra) {
          ctx.fillStyle = "#f59e0b";
          ctx.fillRect(s * 0.50, -s * 0.24, Math.max(0.9, s * 0.16), s * 0.48);
        }
      } else if (kind === "cat") {
        // 2226 Mutated Alley Cat (agile slender body, curving tail, faint bioluminescent eyes)
        const tailWave = Math.sin(t * 2.5) * s * 0.45;
        ctx.strokeStyle = "#475569"; ctx.lineWidth = Math.max(0.75, s * 0.20);
        ctx.beginPath(); ctx.moveTo(-s * 0.55, 0); ctx.bezierCurveTo(-s * 0.9, tailWave, -s * 1.2, -tailWave, -s * 1.35, tailWave * 0.6); ctx.stroke();
        ctx.fillStyle = "#64748b";
        ctx.beginPath(); ctx.ellipse(0, 0, s * 0.66, s * 0.28, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(s * 0.66, 0, s * 0.26, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = extra || "#38bdf8";
        ctx.fillRect(s * 0.78, -s * 0.14, Math.max(0.7, s * 0.14), Math.max(0.7, s * 0.10));
        ctx.fillRect(s * 0.78, +s * 0.04, Math.max(0.7, s * 0.14), Math.max(0.7, s * 0.10));
      } else if (kind === "camel" || kind === "stag" || kind === "gazelle" || kind === "boar") {
        const col = kind === "camel" ? "#b8925a" : (kind === "stag" ? "#8c6239" : (kind === "gazelle" ? "#c29b63" : "#4a3728"));
        ctx.fillStyle = "rgba(0,0,0,0.30)";
        ctx.beginPath(); ctx.ellipse(s * 0.2, s * 0.25, s * 1.0, s * 0.46, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.ellipse(0, 0, s * 0.85, s * (kind === "boar" ? 0.50 : 0.36), 0, 0, Math.PI * 2); ctx.fill();
        if (kind === "camel") {
          ctx.fillStyle = "#d4b078";
          ctx.beginPath(); ctx.ellipse(-s * 0.05, 0, s * 0.36, s * 0.26, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.ellipse(s * 0.92, 0, s * 0.30, s * 0.20, 0, 0, Math.PI * 2); ctx.fill();
        if (kind === "stag" || kind === "gazelle") {
          ctx.strokeStyle = "#e2d5be"; ctx.lineWidth = Math.max(0.7, s * 0.14);
          ctx.beginPath();
          ctx.moveTo(s * 0.95, -s * 0.12); ctx.lineTo(s * 1.32, -s * 0.45);
          ctx.moveTo(s * 0.95, +s * 0.12); ctx.lineTo(s * 1.32, +s * 0.45);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    function drawSeaCreature(x, y, ang, sz, kind, now, phase) {
      const t = now * 0.0025 + phase;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);

      // Subtle underwater surface wake
      ctx.strokeStyle = "rgba(186,230,253,0.18)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(sz * 0.9, 0); ctx.lineTo(-sz * 1.8, -sz * 0.85);
      ctx.moveTo(sz * 0.9, 0); ctx.lineTo(-sz * 1.8, +sz * 0.85);
      ctx.stroke();

      if (kind === "leviathan") {
        // Sinuous deep-sea whale / leviathan with faint bioluminescent spots
        const w1 = Math.sin(t * 2.0) * sz * 0.25;
        const w2 = Math.sin(t * 2.0 - 1.2) * sz * 0.38;
        ctx.fillStyle = "rgba(7,26,46,0.78)";
        ctx.beginPath();
        ctx.moveTo(sz * 1.1, 0);
        ctx.quadraticCurveTo(sz * 0.4, -sz * 0.42, -sz * 0.5, -sz * 0.22 + w1);
        ctx.lineTo(-sz * 1.4, -sz * 0.48 + w2);
        ctx.lineTo(-sz * 1.15, w2);
        ctx.lineTo(-sz * 1.4, +sz * 0.48 + w2);
        ctx.lineTo(-sz * 0.5, +sz * 0.22 + w1);
        ctx.quadraticCurveTo(sz * 0.4, +sz * 0.42, sz * 1.1, 0);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = "rgba(107,228,220,0.45)";
        ctx.beginPath(); ctx.arc(sz * 0.3, 0, sz * 0.11, 0, Math.PI * 2);
        ctx.arc(-sz * 0.2, w1 * 0.5, sz * 0.09, 0, Math.PI * 2); ctx.fill();
      } else if (kind === "manta") {
        // Giant abyssal ray flapping wings
        const flap = 0.78 + 0.22 * Math.sin(t * 2.4);
        ctx.fillStyle = "rgba(9,32,54,0.72)";
        ctx.beginPath();
        ctx.moveTo(sz * 0.75, 0);
        ctx.quadraticCurveTo(sz * 0.1, -sz * 1.15 * flap, -sz * 0.55, -sz * 0.25);
        ctx.lineTo(-sz * 1.35, Math.sin(t * 3) * sz * 0.18);
        ctx.lineTo(-sz * 0.55, +sz * 0.25);
        ctx.quadraticCurveTo(sz * 0.1, +sz * 1.15 * flap, sz * 0.75, 0);
        ctx.closePath(); ctx.fill();
      } else {
        // Deep-trench giant squid
        ctx.fillStyle = "rgba(22,28,54,0.74)";
        ctx.beginPath(); ctx.ellipse(sz * 0.35, 0, sz * 0.62, sz * 0.28, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(139,92,246,0.36)"; ctx.lineWidth = 1.2;
        for (let k = -1; k <= 1; k++) {
          ctx.beginPath(); ctx.moveTo(-sz * 0.2, k * sz * 0.12);
          ctx.quadraticCurveTo(-sz * 0.8, k * sz * 0.24 + Math.sin(t * 2.6 + k) * sz * 0.22, -sz * 1.45, k * sz * 0.18);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // ===================== 2.5D ARCHITECTURAL DRAWING HELPERS =====================
    function drawBox25D(x, y, w, h, extPx, topCol, sideCol, edgeCol, shadowAlpha = 0.44) {
      ctx.fillStyle = `rgba(2,6,12,${shadowAlpha})`;
      ctx.fillRect(x + extPx * 0.65, y + extPx * 0.78, w, h);
      ctx.fillStyle = sideCol;
      ctx.beginPath();
      ctx.moveTo(x, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y);
      ctx.lineTo(x + w - extPx * 0.55, y - extPx * 0.72);
      ctx.lineTo(x + w - extPx * 0.55, y + h - extPx * 0.72);
      ctx.lineTo(x - extPx * 0.55, y + h - extPx * 0.72);
      ctx.closePath(); ctx.fill();
      const rx = x - extPx * 0.55, ry = y - extPx * 0.72;
      ctx.fillStyle = topCol;
      ctx.fillRect(rx, ry, w, h);
      if (edgeCol) {
        ctx.strokeStyle = edgeCol; ctx.lineWidth = 0.85;
        ctx.strokeRect(rx, ry, w, h);
      }
      return { rx, ry };
    }

    function drawCityDetailed(layout, zInt, cxTile, cyTile, ts, now, dt) {
      const {
        city, cultureKey, style, crisis, wallSides, wallRad, roadMax,
        mainH, mainV, hasRingRoad, ringRoadR,
        hasRiver, riverAngle, riverOffset, hasUrbanFault, faultAngle, faultOffset,
        blocks, roadCracks, wrecks, barricades, vehicles, flyers, urbanAnimals
      } = layout;

      const pxPerDegLon = (Math.pow(2, zInt) * ts) / 360;
      const blkW = layout.stepLng * pxPerDegLon;
      const blkH = blkW;
      const citySx = W * 0.5 + (lon2tile(city.lng, zInt) - cxTile) * ts;
      const citySy = H * 0.5 + (lat2tile(city.lat, zInt) - cyTile) * ts;
      const cityRadPx = (GRID_HALF + 2.0) * blkW;
      if (citySx + cityRadPx < -80 || citySx - cityRadPx > W + 80 || citySy + cityRadPx < -80 || citySy - cityRadPx > H + 80) return;

      const tSec = now * 0.001;

      ctx.save();
      // Rotate entire city into its unique orientation so NO two cities share the same street grid angle!
      ctx.translate(citySx, citySy);
      ctx.rotate(layout.cityAngle);

      const toX = gx => gx * blkW;
      const toY = gy => -gy * blkH;

      // 1. OUTER SCORCHED WASTELAND OR FLOODED SEA-WALL APRON
      if (city.flooded || cultureKey === "seawall_port") {
        const fg = ctx.createRadialGradient(0, 0, wallRad * blkW * 0.75, 0, 0, (GRID_HALF + 1.8) * blkW);
        fg.addColorStop(0, "rgba(8,48,72,0.18)");
        fg.addColorStop(0.35, "rgba(6,40,64,0.82)");
        fg.addColorStop(1, "rgba(4,24,44,0)");
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.arc(0, 0, (GRID_HALF + 1.8) * blkW, 0, Math.PI * 2); ctx.fill();
      } else {
        const ag = ctx.createRadialGradient(0, 0, wallRad * blkW * 0.35, 0, 0, (GRID_HALF + 1.5) * blkW);
        ag.addColorStop(0, nightTheme ? "rgba(24,27,31,0.94)" : "rgba(72,62,50,0.88)");
        ag.addColorStop(0.65, nightTheme ? "rgba(35,31,27,0.70)" : "rgba(88,72,54,0.60)");
        ag.addColorStop(1, "rgba(25,22,20,0)");
        ctx.fillStyle = ag;
        ctx.beginPath(); ctx.arc(0, 0, (GRID_HALF + 1.5) * blkW, 0, Math.PI * 2); ctx.fill();
      }

      // 2. CULTURALLY-SHAPED PERIMETER FORTIFICATION WALL (Hex / Octagon / Decagon / Square)
      const wR = (wallRad + 0.38) * blkW;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < wallSides; i++) {
        const a = (i / wallSides) * Math.PI * 2 + Math.PI / wallSides;
        const wx = Math.cos(a) * wR, wy = Math.sin(a) * wR;
        if (i === 0) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
      }
      ctx.closePath();
      ctx.fillStyle = nightTheme ? "rgba(16,21,27,0.90)" : "rgba(64,58,50,0.86)";
      ctx.fill();
      ctx.strokeStyle = style.wallCol;
      ctx.lineWidth = Math.max(2.4, blkW * 0.15);
      ctx.stroke();
      ctx.strokeStyle = style.wallTrim;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      // 3. UNIQUE URBAN RIVER OR GLOWING SEISMIC FAULT SLICING THROUGH THE CITY!
      if (hasRiver) {
        const rLen = (GRID_HALF + 1.5) * blkW;
        const cR = Math.cos(riverAngle), sR = Math.sin(riverAngle);
        const ox = sR * riverOffset * blkW, oy = -(-cR * riverOffset * blkH);
        ctx.save();
        ctx.strokeStyle = nightTheme ? "#0c4a6e" : "#0369a1";
        ctx.lineWidth = Math.max(5, blkW * 0.78);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(ox - cR * rLen, oy + sR * rLen);
        ctx.lineTo(ox + cR * rLen, oy - sR * rLen);
        ctx.stroke();
        ctx.strokeStyle = "rgba(125,211,252,0.34)";
        ctx.lineWidth = Math.max(1.5, blkW * 0.18);
        ctx.setLineDash([blkW * 0.3, blkW * 0.25]);
        ctx.lineDashOffset = -tSec * 14;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      if (hasUrbanFault) {
        const fLen = (GRID_HALF + 1.2) * blkW;
        const cF = Math.cos(faultAngle), sF = Math.sin(faultAngle);
        const ox = sF * faultOffset * blkW, oy = cF * faultOffset * blkH;
        ctx.save();
        ctx.strokeStyle = "rgba(244,93,93,0.45)";
        ctx.lineWidth = Math.max(5, blkW * 0.56);
        ctx.beginPath();
        ctx.moveTo(ox - cF * fLen, oy + sF * fLen);
        ctx.lineTo(ox + cF * fLen, oy - sF * fLen);
        ctx.stroke();
        ctx.strokeStyle = "#1c0a0a";
        ctx.lineWidth = Math.max(2.2, blkW * 0.24);
        ctx.stroke();
        ctx.strokeStyle = `rgba(251,146,60,${(0.55 + 0.35 * Math.sin(tSec * 3.5)).toFixed(2)})`;
        ctx.lineWidth = Math.max(1.2, blkW * 0.08);
        ctx.stroke();
        ctx.restore();
      }

      // 4. STREET NETWORK + RING ROAD + BRIDGES + CRACKS + WRECKS + BARRICADES
      if (blkW >= 6) {
        const roadW = Math.max(2.2, blkW * 0.24);
        const mainRoadW = Math.max(3.6, blkW * 0.35);

        ctx.save();
        for (let k = -roadMax; k <= roadMax; k++) {
          const rCoord = k + 0.5;
          const span = Math.sqrt(Math.max(1, (wallRad + 1.1) ** 2 - rCoord * rCoord));
          const isMV = mainV.has(k), isMH = mainH.has(k);
          const vx = toX(rCoord);
          ctx.strokeStyle = nightTheme ? style.roadCol : "#3d3a36";
          ctx.lineWidth = isMV ? mainRoadW : roadW;
          ctx.beginPath(); ctx.moveTo(vx, toY(-span)); ctx.lineTo(vx, toY(span)); ctx.stroke();
          if (blkW >= 20 && isMV) {
            ctx.strokeStyle = style.roadMark; ctx.lineWidth = 1.1; ctx.setLineDash([blkW * 0.14, blkW * 0.14]);
            ctx.beginPath(); ctx.moveTo(vx, toY(-span)); ctx.lineTo(vx, toY(span)); ctx.stroke(); ctx.setLineDash([]);
          }
          const hy = toY(rCoord);
          ctx.strokeStyle = nightTheme ? style.roadCol : "#3d3a36";
          ctx.lineWidth = isMH ? mainRoadW : roadW;
          ctx.beginPath(); ctx.moveTo(toX(-span), hy); ctx.lineTo(toX(span), hy); ctx.stroke();
          if (blkW >= 20 && isMH) {
            ctx.strokeStyle = style.roadMark; ctx.lineWidth = 1.1; ctx.setLineDash([blkW * 0.14, blkW * 0.14]);
            ctx.beginPath(); ctx.moveTo(toX(-span), hy); ctx.lineTo(toX(span), hy); ctx.stroke(); ctx.setLineDash([]);
          }
        }

        // Cultural Ring Boulevard (Persian / European / Radial cities)
        if (hasRingRoad) {
          ctx.strokeStyle = nightTheme ? "#1d222b" : "#44403c";
          ctx.lineWidth = mainRoadW * 1.12;
          ctx.beginPath(); ctx.arc(0, 0, ringRoadR * blkW, 0, Math.PI * 2); ctx.stroke();
          if (blkW >= 20) {
            ctx.strokeStyle = style.roadMark; ctx.lineWidth = 1.1; ctx.setLineDash([blkW * 0.15, blkW * 0.15]);
            ctx.beginPath(); ctx.arc(0, 0, ringRoadR * blkW, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
          }
        }

        // Streetlights in powered districts
        if (blkW >= 18) {
          for (const b of blocks.values()) {
            if (!b.powered) continue;
            const sx = toX(b.gx + 0.5), sy = toY(b.gy + 0.5);
            ctx.fillStyle = nightTheme ? "rgba(255,210,115,0.22)" : "rgba(255,220,140,0.12)";
            ctx.beginPath(); ctx.arc(sx, sy, Math.max(4, blkW * 0.22), 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#fde68a";
            ctx.beginPath(); ctx.arc(sx, sy, Math.max(1.3, blkW * 0.035), 0, Math.PI * 2); ctx.fill();
          }
        }

        // Asphalt cracks, rusted car wrecks & barricades
        if (blkW >= 24) {
          ctx.strokeStyle = nightTheme ? "rgba(75,58,42,0.75)" : "rgba(38,30,24,0.68)";
          ctx.lineWidth = 1.2;
          for (const cr of roadCracks) {
            if (layout.poweredSet.has(`${Math.round(cr.gx)},${Math.round(cr.gy)}`)) continue;
            const sx = toX(cr.gx), sy = toY(cr.gy), L = cr.len * blkW;
            ctx.beginPath(); ctx.moveTo(sx - L * 0.4, sy - L * 0.2); ctx.lineTo(sx, sy + L * 0.1); ctx.lineTo(sx + L * 0.45, sy - L * 0.15); ctx.stroke();
          }
          for (const wr of wrecks) {
            if (layout.poweredSet.has(`${Math.round(wr.gx)},${Math.round(wr.gy)}`)) continue;
            const cw = Math.max(3, blkW * 0.075), ch = cw * 0.52;
            ctx.save(); ctx.translate(toX(wr.gx), toY(wr.gy)); ctx.rotate(wr.ang);
            ctx.fillStyle = "#5c3b28"; ctx.fillRect(-cw * 0.5, -ch * 0.5, cw, ch);
            ctx.fillStyle = "#2b1d15"; ctx.fillRect(-cw * 0.2, -ch * 0.36, cw * 0.42, ch * 0.72);
            ctx.restore();
          }
          for (const bc of barricades) {
            const bw = blkW * 0.26, bh = Math.max(3, blkW * 0.075);
            ctx.save(); ctx.translate(toX(bc.gx), toY(bc.gy));
            if (!bc.horiz) ctx.rotate(Math.PI * 0.5);
            ctx.fillStyle = "#d97706"; ctx.fillRect(-bw * 0.5, -bh * 0.5, bw, bh);
            ctx.fillStyle = "#1e293b";
            ctx.fillRect(-bw * 0.26, -bh * 0.5, bw * 0.22, bh);
            ctx.fillRect(bw * 0.14, -bh * 0.5, bw * 0.18, bh);
            if (Math.sin(now * 0.007 + bc.gx) > 0) {
              ctx.fillStyle = "#ef4444";
              ctx.beginPath(); ctx.arc(bw * 0.48, 0, Math.max(1.8, blkW * 0.032), 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
          }
        }
        ctx.restore();
      }

      // 5. CULTURALLY-UNIQUE 2.5D BUILDINGS, RUINS & PLAYER RECONSTRUCTION
      if (blkW >= 8) {
        const innerPad = blkW * 0.76;
        for (const b of blocks.values()) {
          if (b.type === "river_canal" || b.type === "fault_chasm") continue;
          const sx = toX(b.gx), sy = toY(b.gy);
          const x0 = sx - innerPad * 0.5, y0 = sy - innerPad * 0.5;

          if (b.type === "flooded_ruin") ctx.fillStyle = "rgba(10,54,78,0.78)";
          else if (b.builtByPlayer && b.type !== "cleared") ctx.fillStyle = (b.type === "farm" || b.type === "water") ? "rgba(22,78,56,0.90)" : "rgba(30,48,64,0.90)";
          else if (b.type === "cleared") ctx.fillStyle = "rgba(42,56,64,0.82)";
          else if (b.hydrated) ctx.fillStyle = "rgba(32,64,48,0.78)";
          else ctx.fillStyle = nightTheme ? "rgba(25,29,34,0.84)" : "rgba(82,72,60,0.80)";
          ctx.fillRect(x0, y0, innerPad, innerPad);

          if (b.type === "citadel") {
            // Culturally styled Central Citadel + Sweeping Military Searchlight!
            const r = innerPad * 0.45;
            ctx.fillStyle = "rgba(2,8,16,0.62)";
            ctx.beginPath(); ctx.arc(sx + 4, sy + 5, r, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#1b3648"; ctx.strokeStyle = style.accentCol; ctx.lineWidth = 2.1;
            ctx.beginPath();
            for (let k = 0; k < wallSides; k++) {
              const a = (k / wallSides) * Math.PI * 2 + Math.PI / wallSides;
              const px = sx + Math.cos(a) * r, py = sy + Math.sin(a) * r;
              if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            }
            ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.fillStyle = style.domeCol;
            ctx.beginPath(); ctx.arc(sx, sy, r * 0.52, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#4ade80";
            ctx.beginPath(); ctx.arc(sx, sy, r * 0.22, 0, Math.PI * 2); ctx.fill();
            // Sweeping emergency searchlight beam!
            const sweep = tSec * 0.95;
            const beamLen = blkW * (crisis.id === "martial_siege" ? 4.2 : 2.6);
            const sg = ctx.createRadialGradient(sx, sy, r * 0.2, sx, sy, beamLen);
            sg.addColorStop(0, "rgba(254,240,138,0.34)");
            sg.addColorStop(1, "rgba(254,240,138,0)");
            ctx.fillStyle = sg;
            ctx.beginPath(); ctx.moveTo(sx, sy); ctx.arc(sx, sy, beamLen, sweep - 0.16, sweep + 0.16); ctx.closePath(); ctx.fill();

          } else if (b.type === "water") {
            const r = innerPad * 0.40;
            ctx.fillStyle = "#153042"; ctx.fillRect(x0 + 3, y0 + 3, innerPad - 6, innerPad - 6);
            ctx.fillStyle = "#0ea5e9"; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#38bdf8"; ctx.beginPath(); ctx.arc(sx, sy, r * 0.66, 0, Math.PI * 2); ctx.fill();
            const rip = (tSec * 0.65) % 1;
            ctx.strokeStyle = `rgba(224,242,254,${(1 - rip).toFixed(2)})`; ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.arc(sx, sy, r * (0.25 + rip * 0.72), 0, Math.PI * 2); ctx.stroke();

          } else if (b.type === "power") {
            const ext = Math.max(3, blkW * 0.12);
            const { rx, ry } = drawBox25D(sx - innerPad * 0.36, sy - innerPad * 0.36, innerPad * 0.72, innerPad * 0.72, ext, "#2a3542", "#131b24", "#f5c15d");
            const pulse = 0.68 + 0.32 * Math.sin(tSec * 4.2 + b.gx);
            ctx.fillStyle = `rgba(251,191,36,${pulse.toFixed(2)})`;
            ctx.beginPath(); ctx.arc(rx + innerPad * 0.36, ry + innerPad * 0.36, innerPad * 0.22, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#fffbeb";
            ctx.beginPath(); ctx.arc(rx + innerPad * 0.36, ry + innerPad * 0.36, innerPad * 0.10, 0, Math.PI * 2); ctx.fill();

          } else if (b.type === "housing") {
            const ext = Math.max(4, blkW * 0.15);
            const w1 = innerPad * 0.38, h1 = innerPad * 0.78;
            const p1 = drawBox25D(x0 + innerPad * 0.08, y0 + innerPad * 0.12, w1, h1, ext, "#365063", "#1b2c38", "#86efac");
            const p2 = drawBox25D(x0 + innerPad * 0.54, y0 + innerPad * 0.18, w1, h1 * 0.86, ext * 0.8, "#3e5c6e", "#1e303d", style.accentCol);
            ctx.fillStyle = "#22c55e"; ctx.fillRect(p1.rx + 2, p1.ry + 2, w1 - 4, h1 * 0.30);
            ctx.fillStyle = "#fde68a";
            ctx.fillRect(p1.rx + 3, p1.ry + h1 * 0.45, w1 - 6, Math.max(2, h1 * 0.12));
            ctx.fillRect(p2.rx + 3, p2.ry + h1 * 0.35, w1 - 6, Math.max(2, h1 * 0.12));

          } else if (b.type === "farm") {
            const r = innerPad * 0.25;
            for (const [ox, oy] of [[-0.19, -0.15], [0.19, -0.15], [0, 0.20]]) {
              const dx = sx + ox * innerPad, dy = sy + oy * innerPad;
              ctx.fillStyle = "rgba(2,10,8,0.45)"; ctx.beginPath(); ctx.arc(dx + 2, dy + 3, r, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = "#15803d"; ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = "#4ade80"; ctx.beginPath(); ctx.arc(dx - r * 0.15, dy - r * 0.15, r * 0.56, 0, Math.PI * 2); ctx.fill();
              ctx.strokeStyle = "rgba(187,247,208,0.85)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.stroke();
            }

          } else if (b.type === "defense") {
            const ext = Math.max(5, blkW * 0.17);
            drawBox25D(sx - innerPad * 0.26, sy - innerPad * 0.26, innerPad * 0.52, innerPad * 0.52, ext, "#1e3a48", "#0d1f2a", "#6be4dc");
            const wave = (tSec * 0.55) % 1;
            ctx.strokeStyle = `rgba(107,228,220,${((1 - wave) * 0.72).toFixed(2)})`; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.arc(sx, sy, innerPad * (0.28 + wave * 1.1), 0, Math.PI * 2); ctx.stroke();

          } else if (b.type === "depot") {
            const ext = Math.max(3, blkW * 0.09);
            drawBox25D(x0 + innerPad * 0.08, y0 + innerPad * 0.10, innerPad * 0.84, innerPad * 0.42, ext, "#4a3a28", "#261e16", "#fb923c");
            ctx.fillStyle = "rgba(251,146,60,0.28)"; ctx.fillRect(x0 + innerPad * 0.12, y0 + innerPad * 0.58, innerPad * 0.76, innerPad * 0.30);
            ctx.strokeStyle = "#fb923c"; ctx.lineWidth = 1; ctx.strokeRect(x0 + innerPad * 0.12, y0 + innerPad * 0.58, innerPad * 0.76, innerPad * 0.30);

          } else if (b.type === "cleared") {
            ctx.strokeStyle = "rgba(74,222,128,0.48)"; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
            ctx.strokeRect(x0 + 3, y0 + 3, innerPad - 6, innerPad - 6); ctx.setLineDash([]);

          } else if (b.type === "camp") {
            for (const t of b.subBuildings) {
              const tx = sx + t.ox * innerPad, ty = sy + t.oy * innerPad;
              const tw = t.w * innerPad, th = t.h * innerPad;
              ctx.fillStyle = t.isMed ? "#e2e8f0" : (t.colIdx === 0 ? "#856a47" : (t.colIdx === 1 ? "#4b5d4e" : "#5b6d7c"));
              ctx.fillRect(tx - tw * 0.5, ty - th * 0.5, tw, th);
              if (t.isMed && blkW >= 24) {
                ctx.fillStyle = "#ef4444";
                ctx.fillRect(tx - tw * 0.25, ty - 1, tw * 0.5, 2);
                ctx.fillRect(tx - 1, ty - th * 0.3, 2, th * 0.6);
              }
            }
            if (blkW >= 18) {
              const fl = 0.65 + 0.35 * Math.sin(tSec * 11 + b.gx * 3 + b.gy);
              ctx.fillStyle = `rgba(251,146,60,${fl.toFixed(2)})`;
              ctx.beginPath(); ctx.arc(sx, sy, Math.max(2, blkW * 0.045), 0, Math.PI * 2); ctx.fill();
            }

          } else if (b.type === "rubble") {
            const rb = b.subBuildings[0];
            if (rb) {
              const cx = sx + rb.ox * innerPad, cy = sy + rb.oy * innerPad, cr = rb.craterR * innerPad;
              ctx.fillStyle = "rgba(10,8,8,0.75)"; ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill();
              ctx.strokeStyle = "rgba(115,88,64,0.58)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, cr * 1.14, 0, Math.PI * 2); ctx.stroke();
              ctx.fillStyle = "#57534e";
              for (const ch of rb.chunks) {
                const cs = ch.s * innerPad;
                ctx.fillRect(sx + ch.x * innerPad, sy + ch.y * innerPad, cs, cs * 0.78);
              }
            }

          } else if (b.type === "old_infra") {
            ctx.fillStyle = "#1e3a5f";
            const sw = innerPad * 0.34, sh = innerPad * 0.16;
            for (let r = 0; r < 3; r++) {
              ctx.fillRect(x0 + innerPad * 0.10, y0 + innerPad * (0.14 + r * 0.26), sw, sh);
              ctx.fillRect(x0 + innerPad * 0.54, y0 + innerPad * (0.14 + r * 0.26), sw, sh);
            }
            ctx.strokeStyle = "rgba(125,211,252,0.4)"; ctx.lineWidth = 0.8;
            ctx.strokeRect(x0 + 4, y0 + 4, innerPad - 8, innerPad - 8);

          } else {
            // Culturally-distinct Ruins / Bunkers / Flooded Towers
            const isBunker = b.type === "bunker";
            const isFlooded = b.type === "flooded_ruin";
            for (const sb of b.subBuildings) {
              const sw = sb.w * innerPad, sh = sb.h * innerPad;
              const bx = sx + sb.ox * innerPad - sw * 0.5;
              const by = sy + sb.oy * innerPad - sh * 0.5;
              const ext = Math.max(1.5, sb.elev * blkW * 0.13);

              const topCol = isFlooded ? "#233c48"
                : isBunker ? (b.powered ? style.bunkerLit : style.bunkerTop)
                : (nightTheme ? style.ruinTop : "#665c52");
              const sideCol = isFlooded ? "#12222c" : (isBunker ? "#1b2229" : style.ruinSide);
              const edgeCol = isBunker && b.powered ? "rgba(253,224,71,0.48)" : "rgba(148,163,184,0.22)";

              const { rx, ry } = drawBox25D(bx, by, sw, sh, ext, topCol, sideCol, edgeCol);

              // Cultural architectural roof details!
              if (sb.shape === "dome" && blkW >= 16) {
                // Persian/Middle East cracked turquoise dome or wind-catcher
                ctx.fillStyle = sb.damaged ? "#264e57" : style.domeCol;
                ctx.beginPath(); ctx.arc(rx + sw * 0.5, ry + sh * 0.5, Math.min(sw, sh) * 0.34, 0, Math.PI * 2); ctx.fill();
              } else if (sb.damaged && blkW >= 18) {
                // Jagged collapsed roof pit + exposed steel rebar
                ctx.fillStyle = isFlooded ? "rgba(8,36,54,0.85)" : "rgba(11,9,9,0.84)";
                ctx.fillRect(rx + sw * 0.16, ry + sh * 0.16, sw * 0.68, sh * 0.68);
                ctx.strokeStyle = "rgba(130,122,115,0.52)"; ctx.lineWidth = 0.8;
                ctx.beginPath();
                ctx.moveTo(rx + sw * 0.16, ry + sh * 0.4); ctx.lineTo(rx + sw * 0.84, ry + sh * 0.4);
                ctx.moveTo(rx + sw * 0.48, ry + sh * 0.16); ctx.lineTo(rx + sw * 0.48, ry + sh * 0.84);
                ctx.stroke();
              }
              if (sb.hasVines && blkW >= 20) {
                // Overgrown jungle vines creeping over 2226 ruins
                ctx.fillStyle = "rgba(34,197,94,0.42)";
                ctx.beginPath(); ctx.arc(rx + sw * 0.25, ry + sh * 0.28, Math.min(sw, sh) * 0.26, 0, Math.PI * 2); ctx.fill();
              }
              if (sb.hasNeon && blkW >= 20 && Math.sin(tSec * 6 + sb.litSeed * 20) > -0.3) {
                // Flickering neon holo-sign on Cyber Megalopolis towers
                ctx.fillStyle = sb.neonCol;
                ctx.fillRect(rx + 2, ry + sh - 3, sw - 4, 2.2);
              }
              if (sb.hasHelipad && blkW >= 26) {
                ctx.strokeStyle = "rgba(253,224,71,0.55)"; ctx.lineWidth = 1;
                ctx.beginPath(); ctx.arc(rx + sw * 0.5, ry + sh * 0.5, Math.min(sw, sh) * 0.30, 0, Math.PI * 2); ctx.stroke();
              }
              if (isBunker && b.powered && blkW >= 22) {
                ctx.fillStyle = "rgba(253,224,71,0.82)";
                ctx.fillRect(rx + sw * 0.2, ry + sh * 0.28, sw * 0.6, Math.max(1.6, sh * 0.14));
                ctx.fillRect(rx + sw * 0.2, ry + sh * 0.58, sw * 0.45, Math.max(1.6, sh * 0.14));
              }
              if (sb.hasHazard && !b.powered && blkW >= 22 && Math.sin(tSec * 4.5 + sb.litSeed * 15) > 0.35) {
                ctx.fillStyle = "#f45d5d";
                ctx.beginPath(); ctx.arc(rx + sw * 0.82, ry + sh * 0.18, Math.max(1.4, blkW * 0.028), 0, Math.PI * 2); ctx.fill();
              }
            }
          }
        }
      }

      // 6. ANIMATED URBAN MILITARY & EMERGENCY VEHICLES (z >= 12.6!)
      if (blkW >= 13) {
        const vehLen = Math.max(4.8, Math.min(27, blkW * 0.155));
        const laneOff = Math.max(1.5, blkW * 0.048);
        for (const v of vehicles) {
          const prevGx = v.gx, prevGy = v.gy;
          v.gx += v.vx * v.spd * dt;
          v.gy += v.vy * v.spd * dt;
          const crossX = v.vx !== 0 && Math.floor(prevGx - 0.5) !== Math.floor(v.gx - 0.5);
          const crossY = v.vy !== 0 && Math.floor(prevGy - 0.5) !== Math.floor(v.gy - 0.5);
          if (crossX || crossY) {
            const ix = Math.round(v.gx - 0.5) + 0.5;
            const iy = Math.round(v.gy - 0.5) + 0.5;
            if (Math.hypot(ix, iy) > roadMax - 0.1) {
              v.vx = -v.vx; v.vy = -v.vy;
              v.gx = Math.max(-roadMax + 0.5, Math.min(roadMax - 0.5, v.gx));
              v.gy = Math.max(-roadMax + 0.5, Math.min(roadMax - 0.5, v.gy));
            } else if (Math.sin(now * 0.001 + v.phase * 17) > 0.50) {
              v.gx = ix; v.gy = iy;
              const td = Math.sin(v.phase * 31 + ix * 7) > 0 ? 1 : -1;
              const nvx = -v.vy * td, nvy = v.vx * td;
              v.vx = nvx; v.vy = nvy;
            }
          }
          const sx = toX(v.gx) + (v.vy > 0 ? laneOff : (v.vy < 0 ? -laneOff : 0));
          const sy = toY(v.gy) + (v.vx > 0 ? laneOff : (v.vx < 0 ? -laneOff : 0));
          drawVehicleTopDown(sx, sy, Math.atan2(-v.vy, v.vx), vehLen, v.kind, style.vehAccent, now, v.phase, nightTheme || blkW >= 26);
        }
      }

      // 7. 2226 POST-APOCALYPTIC URBAN ANIMALS INSIDE STREETS & ALLEYWAYS (z >= 14.8, realistic TINY scale, NO labels!)
      if (blkW >= 42) {
        for (const a of urbanAnimals) {
          a.ang += Math.sin(tSec * 1.4 + a.phase) * dt * (a.kind === "bird" ? 1.4 : 0.9);
          a.gx += Math.cos(a.ang) * a.spd * dt;
          a.gy += Math.sin(a.ang) * a.spd * dt;
          if (Math.hypot(a.gx, a.gy) > wallRad - 0.3) {
            a.ang = Math.atan2(-a.gy, -a.gx) + (Math.sin(a.phase) * 0.4);
          }
          // Strictly realistic small scale relative to buildings & vehicles!
          const aSize = a.kind === "dog"  ? Math.max(2.0, Math.min(5.2, blkW * 0.032))
                      : a.kind === "cat"  ? Math.max(1.6, Math.min(4.0, blkW * 0.024))
                      : Math.max(1.5, Math.min(3.8, blkW * 0.022));
          drawTopDownAnimal(toX(a.gx), toY(a.gy), -a.ang, aSize, a.kind, now, a.phase, a.kind === "dog" ? a.cyberTag : (a.kind === "cat" ? a.eyeCol : a.wingCol));
        }
      }

      // 8. RISING SMOKE PLUMES & EMERGENCY ATMOSPHERE PARTICLES (dust streaks / wildfire embers)
      if (blkW >= 6) {
        for (const sb of layout.smokeSources) {
          if (sb.builtByPlayer || sb.powered) continue;
          const u = (tSec * 0.22 + sb.smokePhase) % 1;
          const driftX = u * Math.max(14, blkW * 0.78), driftY = -u * Math.max(16, blkW * 0.88);
          const r = Math.max(4, blkW * (0.18 + u * 0.36));
          ctx.fillStyle = `rgba(38,34,34,${((1 - u) * 0.34).toFixed(2)})`;
          ctx.beginPath(); ctx.arc(toX(sb.gx) + driftX, toY(sb.gy) + driftY, r, 0, Math.PI * 2); ctx.fill();
        }
        if (crisis.id === "wildfire_smog" && blkW >= 18) {
          ctx.fillStyle = "rgba(251,146,60,0.85)";
          for (let e = 0; e < 14; e++) {
            const u = (tSec * 0.35 + e * 0.37) % 1;
            const ex = Math.sin(e * 12.7) * wallRad * blkW * 0.8 + u * 45;
            const ey = Math.cos(e * 9.3) * wallRad * blkW * 0.8 - u * 55;
            ctx.fillRect(ex, ey, 2.2, 2.2);
          }
        }
      }

      // 9. 2226 FLYING VEHICLES GLIDING OVER THE CITY SKYLINE (z >= 12.2!)
      if (blkW >= 10) {
        const flySz = Math.max(4.5, Math.min(20, blkW * 0.14));
        for (const fl of flyers) {
          fl.ang += fl.turnSpd * dt;
          fl.gx += Math.cos(fl.ang) * fl.spd * dt;
          fl.gy += Math.sin(fl.ang) * fl.spd * dt;
          if (Math.hypot(fl.gx, fl.gy) > wallRad + 0.8) {
            fl.ang = Math.atan2(-fl.gy, -fl.gx) + (Math.sin(fl.phase) * 0.35);
          }
          const bob = Math.sin(tSec * 2.5 + fl.phase) * 3;
          drawFlyingCraft2226(toX(fl.gx), toY(fl.gy), -fl.ang, flySz, fl.kind, style.flyerCol, fl.alt * Math.min(34, blkW * 0.45) + bob, now, fl.phase);
        }
      }

      // 10. CONSTRUCTION BURST FX SHOCKWAVES
      for (let i = layout.fxBursts.length - 1; i >= 0; i--) {
        const fx = layout.fxBursts[i];
        const u = (now - fx.t0) / 1100;
        if (u >= 1) { layout.fxBursts.splice(i, 1); continue; }
        ctx.save(); ctx.strokeStyle = fx.col; ctx.globalAlpha = 1 - u; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(toX(fx.gx), toY(fx.gy), blkW * (0.4 + u * 2.4), 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }

      // 11. LIVE INTERACTIVE BUILD BLUEPRINT GHOST UNDER CURSOR!
      if (activeTool !== "pan" && hoverScreen && focusedCity && focusedCity.id === city.id && blkW >= 12) {
        const g = screenToCityGrid(hoverScreen.x, hoverScreen.y, layout, zInt, cxTile, cyTile, ts);
        const blk = g ? blocks.get(`${g.gx},${g.gy}`) : null;
        if (blk && blk.type !== "citadel" && blk.type !== "river_canal" && blk.type !== "fault_chasm") {
          const sx = toX(g.gx), sy = toY(g.gy);
          const def = BUILD_DEFS[activeTool];
          const canAfford = def.cost <= 0 || state.sb >= def.cost;
          const validClear = activeTool !== "clear" || (blk.type === "ruin" || blk.type === "rubble" || blk.type === "flooded_ruin");
          const ok = canAfford && validClear;
          ctx.save();
          if (def.aura > 0) {
            ctx.strokeStyle = ok ? "rgba(107,228,220,0.65)" : "rgba(244,93,93,0.65)";
            ctx.lineWidth = 1.6; ctx.setLineDash([6, 4]);
            ctx.beginPath(); ctx.arc(sx, sy, def.aura * blkW, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
          }
          ctx.fillStyle = ok ? "rgba(74,222,128,0.30)" : "rgba(244,93,93,0.34)";
          ctx.strokeStyle = ok ? "#4ade80" : "#f45d5d"; ctx.lineWidth = 2.2;
          ctx.fillRect(sx - blkW * 0.42, sy - blkH * 0.42, blkW * 0.84, blkH * 0.84);
          ctx.strokeRect(sx - blkW * 0.42, sy - blkH * 0.42, blkW * 0.84, blkH * 0.84);
          ctx.font = `${Math.max(13, Math.min(26, blkW * 0.42))}px sans-serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(def.icon, sx, sy);
          ctx.restore();
        }
      }

      ctx.restore(); // END UNIQUE CITY ROTATION
    }

    function screenToCityGrid(screenX, screenY, layout, zInt, cxTile, cyTile, ts) {
      const [mdx, mdy] = screenDeltaToMapDelta(screenX - W * 0.5, screenY - H * 0.5);
      const tapX = W * 0.5 + mdx, tapY = H * 0.5 + mdy;
      const citySx = W * 0.5 + (lon2tile(layout.city.lng, zInt) - cxTile) * ts;
      const citySy = H * 0.5 + (lat2tile(layout.city.lat, zInt) - cyTile) * ts;
      const dx = tapX - citySx, dy = tapY - citySy;
      // Undo cityAngle rotation
      const lx = dx * layout.cosA + dy * layout.sinA;
      const ly = -dx * layout.sinA + dy * layout.cosA;
      const pxPerDegLon = (Math.pow(2, zInt) * ts) / 360;
      const blkW = layout.stepLng * pxPerDegLon;
      return { gx: Math.round(lx / blkW), gy: Math.round(-ly / blkW) };
    }

    // ===================== CITY UI & BUILD BAR SYNC =====================
    function syncCityUi() {
      if (!focusedCity) focusedCity = findNearestCityOnPlate(cLng, cLat, activeBlockId);
      const layout = focusedCity ? getOrBuildCity(focusedCity) : null;
      const pct = layout ? layout.recoveryPct : 14;

      const zInt = Math.round(cZoom);
      const scaleTxt = zInt >= 16 ? "خیابان‌ها، حیات‌وحش و کاروان‌ها"
        : zInt >= 13 ? (layout ? layout.style.label : "بافت شهری ۲۲۲۶")
        : zInt >= 10 ? "بزرگراه‌های نظامی و زیست‌بوم"
        : "قطعهٔ جداشدهٔ ۲۲۲۶";

      const prof = activeCountry ? callbacks.getProfile(activeCountry) : { name: BLOCKS[activeBlockId]?.label || "قطعه ۲۲۲۶" };
      const titleEl = document.getElementById("cityChipTitle");
      if (titleEl) titleEl.textContent = `🏝️ ${focusedCity ? focusedCity.name : prof.name} — ${scaleTxt}`;
      const zvEl = document.getElementById("cityZoomVal");
      if (zvEl) zvEl.textContent = `زوم ${cZoom.toFixed(1)}/18`;

      const badgeEl = document.getElementById("cityCrisisBadge");
      let statusLabel = layout ? layout.crisis.label : "🚨 بحرانی";
      let cls = layout ? layout.crisis.pill : "crit";
      if (pct >= 85) { statusLabel = "✨ آباد و پایدار"; cls = "good"; }
      else if (pct >= 58) { statusLabel = "🛠️ در حال بازسازی"; cls = "mid"; }
      else if (pct >= 34) { statusLabel = "⚠️ اضطراری"; cls = "warn"; }
      if (badgeEl) {
        badgeEl.className = `crisis-pill ${cls}`;
        badgeEl.textContent = `${statusLabel} (${fa(pct)}٪)`;
      }

      const barEl = document.getElementById("cityBuildBar");
      const toggleBtn = document.getElementById("cityBuildToggle");
      const showBar = state.cityMode && buildBarOpen && cZoom >= 10.4;
      if (barEl) barEl.classList.toggle("hidden", !showBar);
      if (toggleBtn) toggleBtn.classList.toggle("on", showBar);

      if (focusedCity && layout) {
        const bn = document.getElementById("buildCityName");
        const br = document.getElementById("buildRecoveryTxt");
        const bp = document.getElementById("buildProgFill");
        if (bn) bn.textContent = `${focusedCity.name} · ${layout.style.label}`;
        if (br) br.textContent = `آبادانی ${fa(pct)}٪ · ${statusLabel}`;
        if (bp) bp.style.width = `${pct}%`;
      }
    }

    function applyToolAtScreen(screenX, screenY) {
      if (!focusedCity) return false;
      const layout = getOrBuildCity(focusedCity);
      const zInt = Math.max(4, Math.min(18, Math.floor(cZoom)));
      const ts = TILE_SIZE * Math.pow(2, cZoom - zInt);
      const cxTile = lon2tile(cLng, zInt);
      const cyTile = lat2tile(cLat, zInt);
      const g = screenToCityGrid(screenX, screenY, layout, zInt, cxTile, cyTile, ts);
      const blk = g ? layout.blocks.get(`${g.gx},${g.gy}`) : null;
      if (!blk) return false;

      if (activeTool === "pan") {
        const names = {
          citadel: "🏛️ گره تداوم (دژ فرماندهی شهر)",
          river_canal: "🌊 بستر رودخانه و پل‌های اضطراری شهر",
          fault_chasm: "🌋 شکاف گسل فعال ۲۲۲۶ — غیرقابل ساخت‌وساز",
          ruin: "🏚️ برج ویران‌شدهٔ ۲۰۲۶ — با «پاکسازی» یا انتخاب سازه بازسازی کن!",
          rubble: "🕳️ گودال و آوار بحران — آماده پاکسازی (+۵ SB) یا ساخت‌وساز",
          flooded_ruin: "🌊 محلهٔ غرق‌شده — آماده بازسازی یا قنات عمق",
          camp: "⛺ اردوگاه اضطراری پناهندگان — با ساخت مسکن و قنات نجاتشان بده",
          bunker: blk.powered ? "🏢 بلوک بتنی روشن‌شده (دارای برق ژئوترمال)" : "🏢 بلوک بتنی خاموش — نزدیکش ژئوترمال بساز!",
          cleared: "📐 زمین پاکسازی‌شده — آماده ساخت‌وساز ۲۲۲۶"
        };
        const msg = BUILD_DEFS[blk.type]
          ? `${BUILD_DEFS[blk.type].icon} ${BUILD_DEFS[blk.type].name} (فعال و در حال آبادانی)`
          : (names[blk.type] || "قطعهٔ شهری ۲۲۲۶");
        callbacks.toast?.(msg);
        return true;
      }

      if (blk.type === "citadel" || blk.type === "river_canal" || blk.type === "fault_chasm") {
        callbacks.toast?.("این قطعه (مرکز فرماندهی / رودخانه / گسل فعال) قابل ساخت‌وساز نیست!");
        return true;
      }

      const def = BUILD_DEFS[activeTool];
      if (!def) return false;

      if (activeTool === "clear") {
        if (blk.type !== "ruin" && blk.type !== "rubble" && blk.type !== "flooded_ruin") {
          callbacks.toast?.("این بلوک ویرانه نیست؛ روی بلوک‌های ویران یا آوار کلیک کن.");
          return true;
        }
        blk.type = "cleared"; blk.builtByPlayer = true;
        state.sb = Math.min(250, state.sb + 5);
        layout.fxBursts.push({ gx: g.gx, gy: g.gy, col: "#4ade80", t0: performance.now() });
        (state.cityBuilds[layout.city.id] = state.cityBuilds[layout.city.id] || {})[blk.key] = "cleared";
        persistBuilds(); recomputeCityMetrics(layout);
        callbacks.syncHud?.(); syncCityUi();
        callbacks.toast?.("🧹 آوار پاکسازی شد! +۵ بودجه (SB) از ضایعات فلزی بازیابی شد.");
        return true;
      }

      if (state.sb < def.cost) {
        callbacks.toast?.(`بودجه کافی نداری! نیاز به ${fa(def.cost)} 🏛️ (با «🧹 پاکسازی» از ویرانه‌ها بودجه جمع کن)`);
        return true;
      }

      state.sb -= def.cost;
      blk.type = activeTool; blk.builtByPlayer = true; blk.builtAt = performance.now();

      if (activeTool === "water") { state.aqua = Math.min(180, state.aqua + 14); layout.spawnVehicle("tanker"); }
      else if (activeTool === "power") { state.energy = Math.min(180, state.energy + 16); }
      else if (activeTool === "housing") { state.cohesion = Math.min(100, state.cohesion + 8); }
      else if (activeTool === "farm") { state.aqua = Math.min(180, state.aqua + 6); state.cohesion = Math.min(100, state.cohesion + 5); }
      else if (activeTool === "defense") { state.compute = Math.min(99, state.compute + 4); state.cohesion = Math.min(100, state.cohesion + 6); }
      else if (activeTool === "depot") { state.sb = Math.min(250, state.sb + 4); layout.spawnVehicle("apc"); layout.spawnVehicle("convoy"); }

      layout.fxBursts.push({ gx: g.gx, gy: g.gy, col: def.col, t0: performance.now() });
      (state.cityBuilds[layout.city.id] = state.cityBuilds[layout.city.id] || {})[blk.key] = activeTool;
      persistBuilds(); recomputeCityMetrics(layout);
      callbacks.syncHud?.(); syncCityUi();
      callbacks.toast?.(`${def.icon} «${def.name}» در ${layout.city.name} ساخته شد! (آبادانی: ${fa(layout.recoveryPct)}٪)`);
      return true;
    }

    // ===================== MAIN 60 FPS PROCEDURAL 2226 WORLD RENDERER =====================
    function renderCity(now) {
      const dt = Math.min(0.05, (now - lastRenderT) / 1000);
      lastRenderT = now;

      if (state.cityMode) {
        if (targetDive) {
          const td = targetDive;
          const t = Math.min(1, (now - td.t0) / td.dur);
          const e = 1 - Math.pow(1 - t, 3);
          cLng  = td.sLng + (td.eLng - td.sLng) * e;
          cLat  = td.sLat + (td.eLat - td.sLat) * e;
          cZoom = td.sZ   + (td.eZ   - td.sZ)   * e;
          if (t >= 1) targetDive = null;
          syncCityUi();
        }

        const zInt = Math.max(4, Math.min(18, Math.floor(cZoom)));
        const scaleFactor = Math.pow(2, cZoom - zInt);
        const ts = TILE_SIZE * scaleFactor;
        const cxTile = lon2tile(cLng, zInt);
        const cyTile = lat2tile(cLat, zInt);
        const viewRot = getViewRotRad();
        const tSec = now * 0.001;
        const terrain = getPlateTerrain(activeBlockId);
        const pal = BIOME_PALETTES[activeBlockId] || BIOME_PALETTES.middle_east;

        // 1. DEEP 2226 OCEAN + SUBTLE TECTONIC GRID
        const ocGrad = ctx.createRadialGradient(W * 0.35, H * 0.30, Math.min(W, H) * 0.08, W * 0.5, H * 0.5, Math.max(W, H) * 0.88);
        if (nightTheme) {
          ocGrad.addColorStop(0, "#0c3d5e");
          ocGrad.addColorStop(0.55, "#051e36");
          ocGrad.addColorStop(1, "#020b18");
        } else {
          ocGrad.addColorStop(0, "#1c5e88");
          ocGrad.addColorStop(0.55, "#0f3a5e");
          ocGrad.addColorStop(1, "#061d34");
        }
        ctx.fillStyle = ocGrad;
        ctx.fillRect(0, 0, W, H);

        ctx.save();
        ctx.strokeStyle = "rgba(107,228,220,0.055)"; ctx.lineWidth = 1;
        const gridStepPx = Math.max(48, ts * 0.5);
        const ox = ((-cxTile * ts) % gridStepPx + gridStepPx) % gridStepPx;
        const oy = ((-cyTile * ts) % gridStepPx + gridStepPx) % gridStepPx;
        ctx.beginPath();
        for (let x = ox; x < W; x += gridStepPx) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
        for (let y = oy; y < H; y += gridStepPx) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
        ctx.stroke();
        ctx.restore();

        ctx.save();
        if (Math.abs(viewRot) > 0.0005) {
          ctx.translate(W * 0.5, H * 0.5);
          ctx.rotate(viewRot);
          ctx.translate(-W * 0.5, -H * 0.5);
        }

        // 1b. DEEP-SEA & COASTAL OCEAN CREATURES (NO LABELS! Only in open ocean water!)
        if (cZoom < 13.6) {
          const seaSz = Math.max(5.5, Math.min(20, (cZoom - 3.6) * 2.1));
          for (const sc of terrain.seaCreatures) {
            sc.ang += sc.turnSpd * dt;
            sc.x += Math.cos(sc.ang) * sc.spd * dt;
            sc.y += Math.sin(sc.ang) * sc.spd * dt;
            if (Math.hypot(sc.x - sc.homeX, sc.y - sc.homeY) > 1.8) {
              sc.ang = Math.atan2(sc.homeY - sc.y, sc.homeX - sc.x);
            }
            const sx = W * 0.5 + (lon2tile(sc.x, zInt) - cxTile) * ts;
            const sy = H * 0.5 + (lat2tile(sc.y, zInt) - cyTile) * ts;
            if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;
            drawSeaCreature(sx, sy, -sc.ang, seaSz * sc.size, sc.kind, now, sc.phase);
          }
        }

        // 2. NEIGHBORING SEPARATED PLATES IN EXACT 2226 DRIFTED POSITIONS
        if (cZoom < 10.5) {
          const neighbors = getRelativeNeighborPlates();
          for (let ni = 0; ni < neighbors.length; ni++) {
            const np = neighbors[ni];
            const baseCol = `rgb(${Math.round(np.c22[0]*0.82)},${Math.round(np.c22[1]*0.82)},${Math.round(np.c22[2]*0.82)})`;
            for (let ci = 0; ci < np.countries.length; ci++) {
              const nc = np.countries[ci];
              const pPath = buildRingsPath(nc.rings, zInt, cxTile, cyTile, ts, true);
              ctx.fillStyle = nc.id === state.homeId ? "#227a4d" : (state.scanned.has(nc.id) ? "#59338c" : baseCol);
              ctx.fill(pPath);
              ctx.strokeStyle = "rgba(145,215,215,0.34)"; ctx.lineWidth = 0.85; ctx.stroke(pPath);
            }
          }
        }

        // 3. CONTINENTAL SHELF, SANDY SHORELINE RIM & ANIMATED ROLLING COASTAL WAVES!
        const plateCountries = countriesByPlate[activeBlockId] || [];
        let maskRings = (PLATE_MASKS && PLATE_MASKS[activeBlockId]) ? PLATE_MASKS[activeBlockId] : null;
        if (!maskRings || !maskRings.length) {
          maskRings = [];
          for (const c of plateCountries) for (const r of c.r) maskRings.push(r);
        }
        const platePath = buildRingsPath(maskRings, zInt, cxTile, cyTile, ts, false);

        // Animated rolling coastal waves moving INWARD toward the continent's beaches!
        if (cZoom < 13.8) {
          ctx.save();
          ctx.lineCap = "round";
          const waveReach = Math.max(0.08, Math.min(0.45, 2.2 / Math.pow(2, cZoom - 4.2)));
          for (let w = 0; w < terrain.coastWaves.length; w++) {
            const cw = terrain.coastWaves[w];
            const x0 = W * 0.5 + (lon2tile(cw.x0, zInt) - cxTile) * ts;
            const y0 = H * 0.5 + (lat2tile(cw.y0, zInt) - cyTile) * ts;
            if (x0 < -140 || x0 > W + 140 || y0 < -140 || y0 > H + 140) continue;
            const x1 = W * 0.5 + (lon2tile(cw.x1, zInt) - cxTile) * ts;
            const y1 = H * 0.5 + (lat2tile(cw.y1, zInt) - cyTile) * ts;
            // Two staggered wave crests rolling smoothly from offshore toward the shore!
            for (let k = 0; k < 2; k++) {
              const u = (tSec * 0.34 + cw.phase + k * 0.5) % 1;
              const offDeg = (1 - u) * waveReach; // starts offshore, rolls in to 0 at beach!
              const pxOff = offDeg * ((Math.pow(2, zInt) * ts) / 360);
              const oxw = cw.nx * pxOff, oyw = -cw.ny * pxOff;
              ctx.strokeStyle = `rgba(186,230,253,${(Math.sin(u * Math.PI) * 0.42).toFixed(2)})`;
              ctx.lineWidth = Math.max(1.1, 1.8 * (1 - u * 0.4));
              ctx.beginPath();
              ctx.moveTo(x0 + oxw, y0 + oyw);
              ctx.lineTo(x1 + oxw, y1 + oyw);
              ctx.stroke();
            }
          }
          ctx.restore();
        }

        // Multi-tiered continental shelf & sandy/rocky coastal margin
        ctx.save();
        ctx.lineJoin = "round";
        ctx.strokeStyle = "rgba(18,128,162,0.22)";
        ctx.lineWidth = Math.min(38, Math.max(12, 14 * (cZoom / 5.5)));
        ctx.stroke(platePath);
        ctx.strokeStyle = "rgba(56,189,215,0.34)";
        ctx.lineWidth = Math.min(18, Math.max(6, 7 * (cZoom / 5.5)));
        ctx.stroke(platePath);
        ctx.strokeStyle = pal.shore;
        ctx.lineWidth = Math.min(7, Math.max(2.6, 3.2 * (cZoom / 6.0)));
        ctx.stroke(platePath);
        ctx.restore();

        // 4. STRICT CLIP TO THE ACTIVE SEPARATED TECTONIC PLATE!
        ctx.save();
        ctx.clip(platePath);

        // 4a. Base 2226 Biome Surface
        ctx.fillStyle = nightTheme ? pal.base : pal.patchA;
        ctx.fillRect(-W * 0.25, -H * 0.25, W * 1.5, H * 1.5);

        // 4b. Rich Biome Patches, 3-Tier Shaded Mountains, Rivers, Forests, Craters & Faults
        if (cZoom < 15.2) {
          const macroFade = Math.max(0.24, Math.min(1, (15.2 - cZoom) / 3.2));
          ctx.save();
          ctx.globalAlpha = macroFade * (nightTheme ? 0.68 : 0.80);
          for (const p of terrain.patches) {
            const pPath = buildRingsPath([p.verts], zInt, cxTile, cyTile, ts, false);
            ctx.fillStyle = p.kind === "patchA" ? pal.patchA
              : p.kind === "patchB" ? pal.patchB
              : p.kind === "oasis" ? pal.oasis : "#252020";
            ctx.fill(pPath);
          }

          // Winding Rivers & Dried Riverbeds
          ctx.lineCap = "round"; ctx.lineJoin = "round";
          for (const rv of terrain.rivers) {
            ctx.beginPath();
            for (let i = 0; i < rv.pts.length; i++) {
              const sx = W * 0.5 + (lon2tile(rv.pts[i][0], zInt) - cxTile) * ts;
              const sy = H * 0.5 + (lat2tile(rv.pts[i][1], zInt) - cyTile) * ts;
              if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
            }
            ctx.strokeStyle = rv.dried ? "rgba(74,56,42,0.62)" : "rgba(14,116,144,0.72)";
            ctx.lineWidth = Math.max(1.8, (cZoom - 4) * 0.85);
            ctx.stroke();
            if (!rv.dried) {
              ctx.strokeStyle = "rgba(125,211,252,0.34)";
              ctx.lineWidth = Math.max(0.8, (cZoom - 4) * 0.25);
              ctx.stroke();
            }
          }

          // 3-Tier Topographic Mountain Chains
          for (const m of terrain.mountains) {
            const oPath = buildRingsPath([m.outer], zInt, cxTile, cyTile, ts, false);
            const mPath = buildRingsPath([m.mid], zInt, cxTile, cyTile, ts, false);
            const pPath = buildRingsPath([m.peak], zInt, cxTile, cyTile, ts, false);
            ctx.fillStyle = pal.mtn; ctx.fill(oPath);
            ctx.strokeStyle = "rgba(195,180,155,0.16)"; ctx.lineWidth = 1.0; ctx.stroke(oPath);
            ctx.fillStyle = pal.mtnHi; ctx.fill(mPath); ctx.stroke(mPath);
            ctx.fillStyle = m.snowy ? "rgba(215,232,242,0.52)" : "rgba(18,16,18,0.48)";
            ctx.fill(pPath);
          }

          // Impact Craters
          for (const cr of terrain.craters) {
            const sx = W * 0.5 + (lon2tile(cr.x, zInt) - cxTile) * ts;
            const sy = H * 0.5 + (lat2tile(cr.y, zInt) - cyTile) * ts;
            const rPx = cr.r * ((Math.pow(2, zInt) * ts) / 360);
            if (sx + rPx < -20 || sx - rPx > W + 20 || sy + rPx < -20 || sy - rPx > H + 20) continue;
            ctx.fillStyle = "rgba(12,9,9,0.55)"; ctx.beginPath(); ctx.arc(sx, sy, rPx, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = "rgba(130,104,78,0.45)"; ctx.lineWidth = 1.2; ctx.stroke();
          }

          // Top-down Wilderness Forest Tree Canopies (appear at z >= 9.2!)
          if (cZoom >= 9.2) {
            const pxPerDeg = (Math.pow(2, zInt) * ts) / 360;
            for (const f of terrain.forests) {
              const fcx = W * 0.5 + (lon2tile(f.cx, zInt) - cxTile) * ts;
              const fcy = H * 0.5 + (lat2tile(f.cy, zInt) - cyTile) * ts;
              const fr = f.rad * pxPerDeg;
              if (fcx + fr < -30 || fcx - fr > W + 30 || fcy + fr < -30 || fcy - fr > H + 30) continue;
              for (const tr of f.trees) {
                const tx = W * 0.5 + (lon2tile(tr.x, zInt) - cxTile) * ts;
                const ty = H * 0.5 + (lat2tile(tr.y, zInt) - cyTile) * ts;
                const rad = Math.max(2.2, Math.min(18, tr.r * pxPerDeg));
                ctx.fillStyle = "rgba(0,0,0,0.32)"; ctx.beginPath(); ctx.arc(tx + rad * 0.25, ty + rad * 0.3, rad, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = tr.shade > 0.5 ? "#1f4d36" : "#183b2a";
                ctx.beginPath(); ctx.arc(tx, ty, rad, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = "rgba(74,222,128,0.22)";
                ctx.beginPath(); ctx.arc(tx - rad * 0.2, ty - rad * 0.2, rad * 0.52, 0, Math.PI * 2); ctx.fill();
              }
            }
          }
          ctx.restore();

          // Glowing Tectonic Fault Scars
          ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
          for (const fl of terrain.faults) {
            ctx.beginPath();
            for (let i = 0; i < fl.pts.length; i++) {
              const sx = W * 0.5 + (lon2tile(fl.pts[i][0], zInt) - cxTile) * ts;
              const sy = H * 0.5 + (lat2tile(fl.pts[i][1], zInt) - cyTile) * ts;
              if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
            }
            if (fl.glow) {
              ctx.strokeStyle = "rgba(244,93,93,0.28)"; ctx.lineWidth = Math.max(3, cZoom * 0.52); ctx.stroke();
            }
            ctx.strokeStyle = fl.glow ? "rgba(251,146,60,0.72)" : "rgba(20,16,14,0.75)";
            ctx.lineWidth = 1.4; ctx.stroke();
          }
          ctx.restore();
        }

        // 4c. Political Borders & Home/Scanned Country Tints
        const borderFade = Math.max(0, Math.min(1, (12.8 - cZoom) / 4.2));
        if (borderFade > 0.03) {
          for (const c of plateCountries) {
            const cPath = buildRingsPath(c.r, zInt, cxTile, cyTile, ts, false);
            const isMine = c.id === state.homeId;
            const isScanned = state.scanned.has(c.id);
            if (isMine) {
              ctx.fillStyle = `rgba(38,148,92,${(0.18 * borderFade).toFixed(2)})`; ctx.fill(cPath);
              ctx.strokeStyle = `rgba(134,239,172,${(0.86 * borderFade).toFixed(2)})`; ctx.lineWidth = 2.0; ctx.stroke(cPath);
            } else if (isScanned) {
              ctx.fillStyle = `rgba(108,63,168,${(0.20 * borderFade).toFixed(2)})`; ctx.fill(cPath);
              ctx.strokeStyle = `rgba(216,180,254,${(0.75 * borderFade).toFixed(2)})`; ctx.lineWidth = 1.6; ctx.stroke(cPath);
            } else {
              ctx.strokeStyle = `rgba(215,235,225,${(0.32 * borderFade).toFixed(2)})`; ctx.lineWidth = 1.0; ctx.stroke(cPath);
            }
          }
        }

        // 4d. EXTENSIVE INTER-CITY MILITARY HIGHWAYS, ROADSIDE OUTPOSTS & LIVE MILITARY CONVOYS!
        if (cZoom < 14.8) {
          ctx.save();
          ctx.lineCap = "round"; ctx.lineJoin = "round";
          for (const hw of terrain.highways) {
            ctx.beginPath();
            for (let i = 0; i < hw.pts.length; i++) {
              const sx = W * 0.5 + (lon2tile(hw.pts[i][0], zInt) - cxTile) * ts;
              const sy = H * 0.5 + (lat2tile(hw.pts[i][1], zInt) - cyTile) * ts;
              if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
            }
            const baseW = hw.primary ? Math.max(2.2, (cZoom - 4.0) * 0.72) : Math.max(1.2, (cZoom - 4.2) * 0.42);
            if (hw.broken) {
              ctx.strokeStyle = "rgba(115,98,84,0.48)"; ctx.lineWidth = baseW;
              ctx.setLineDash([5, 5]); ctx.stroke(); ctx.setLineDash([]);
            } else {
              // Dark asphalt highway shoulder + tactical amber center divider
              ctx.strokeStyle = "rgba(16,20,24,0.72)"; ctx.lineWidth = baseW + 1.8; ctx.stroke();
              ctx.strokeStyle = hw.primary ? "rgba(245,193,93,0.48)" : "rgba(175,165,145,0.36)";
              ctx.lineWidth = Math.max(0.9, baseW * 0.34);
              if (cZoom >= 8.2) ctx.setLineDash([6, 6]);
              ctx.stroke(); ctx.setLineDash([]);
            }
            // Roadside Military Outposts / Watchtowers at z >= 8.5
            if (cZoom >= 8.5 && hw.outposts.length) {
              for (const op of hw.outposts) {
                const sx = W * 0.5 + (lon2tile(op[0], zInt) - cxTile) * ts;
                const sy = H * 0.5 + (lat2tile(op[1], zInt) - cyTile) * ts;
                if (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) continue;
                ctx.fillStyle = "#1e293b"; ctx.fillRect(sx - 3.5, sy - 3.5, 7, 7);
                ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = 1; ctx.strokeRect(sx - 3.5, sy - 3.5, 7, 7);
              }
            }
          }

          // Animated Military & Emergency Convoys patrolling inter-city highways!
          if (cZoom >= 6.2) {
            const convLen = Math.max(4.5, Math.min(18, (cZoom - 5.0) * 2.1));
            for (const cv of terrain.militaryConvoys) {
              cv.u += cv.dir * cv.spd * dt;
              if (cv.u >= 1) { cv.u = 1; cv.dir = -1; }
              else if (cv.u <= 0) { cv.u = 0; cv.dir = 1; }
              const pts = terrain.highways[cv.hwIdx].pts;
              const fIdx = cv.u * (pts.length - 1);
              const i0 = Math.floor(fIdx), i1 = Math.min(pts.length - 1, i0 + 1), fr = fIdx - i0;
              const lng = pts[i0][0] + (pts[i1][0] - pts[i0][0]) * fr;
              const lat = pts[i0][1] + (pts[i1][1] - pts[i0][1]) * fr;
              const sx = W * 0.5 + (lon2tile(lng, zInt) - cxTile) * ts;
              const sy = H * 0.5 + (lat2tile(lat, zInt) - cyTile) * ts;
              if (sx < -25 || sx > W + 25 || sy < -25 || sy > H + 25) continue;

              if (cZoom < 8.6) {
                // Crisp tactical convoy blip at macro zoom
                ctx.fillStyle = cv.kind === "apc" || cv.kind === "missile_truck" ? "#fb923c" : (cv.kind === "medevac" ? "#ef4444" : "#fde047");
                ctx.beginPath(); ctx.arc(sx, sy, 2.3, 0, Math.PI * 2); ctx.fill();
              } else {
                // Detailed top-down military APC / Missile Truck / Convoy!
                const sx0 = W * 0.5 + (lon2tile(pts[i0][0], zInt) - cxTile) * ts;
                const sy0 = H * 0.5 + (lat2tile(pts[i0][1], zInt) - cyTile) * ts;
                const sx1 = W * 0.5 + (lon2tile(pts[i1][0], zInt) - cxTile) * ts;
                const sy1 = H * 0.5 + (lat2tile(pts[i1][1], zInt) - cyTile) * ts;
                const ang = Math.atan2((sy1 - sy0) * cv.dir, (sx1 - sx0) * cv.dir);
                drawVehicleTopDown(sx, sy, ang, convLen, cv.kind, "#d97706", now, cv.phase, nightTheme);
              }
            }
          }

          // Inter-city Heavy Military VTOLs flying between cities
          if (cZoom >= 7.2 && cZoom < 13.8) {
            const flSz = Math.max(4.5, Math.min(13, (cZoom - 6.0) * 1.6));
            for (const f of terrain.intercityFlyers) {
              f.u += f.dir * f.spd * dt;
              if (f.u >= 1) { f.u = 1; f.dir = -1; } else if (f.u <= 0) { f.u = 0; f.dir = 1; }
              const lng = f.x0 + (f.x1 - f.x0) * f.u;
              const lat = f.y0 + (f.y1 - f.y0) * f.u;
              const sx = W * 0.5 + (lon2tile(lng, zInt) - cxTile) * ts;
              const sy = H * 0.5 + (lat2tile(lat, zInt) - cyTile) * ts;
              if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) continue;
              const ang = Math.atan2(-(f.y1 - f.y0) * f.dir, (f.x1 - f.x0) * f.dir);
              drawFlyingCraft2226(sx, sy, ang, flSz, "patrol_vtol", "#f5c15d", flSz * 1.4, now, f.phase);
            }
          }
          ctx.restore();
        }

        // 4e. TOP-DOWN WILDERNESS ANIMALS OUTSIDE CITIES (z >= 10.6, realistic small scale, NO labels!)
        if (cZoom >= 10.6 && cZoom < 16.5) {
          const wScale = Math.max(2.2, Math.min(7.5, (cZoom - 9.4) * 1.25));
          for (const wa of terrain.wildAnimals) {
            wa.ang += Math.sin(tSec * 0.8 + wa.phase) * dt * 0.6;
            wa.x += Math.cos(wa.ang) * wa.spd * dt;
            wa.y += Math.sin(wa.ang) * wa.spd * dt;
            if (Math.hypot(wa.x - wa.homeX, wa.y - wa.homeY) > 0.25) {
              wa.ang = Math.atan2(wa.homeY - wa.y, wa.homeX - wa.x);
            }
            const sx = W * 0.5 + (lon2tile(wa.x, zInt) - cxTile) * ts;
            const sy = H * 0.5 + (lat2tile(wa.y, zInt) - cyTile) * ts;
            if (sx < -25 || sx > W + 25 || sy < -25 || sy > H + 25) continue;
            drawTopDownAnimal(sx, sy, -wa.ang, wScale, wa.species, now, wa.phase, null);
          }
        }

        // 4f. CULTURALLY-UNIQUE 2226 POST-APOCALYPTIC CITIES
        const plateCities = citiesByPlate[activeBlockId] || [];
        if (cZoom >= 10.2) {
          let nearest = null, bestD = 1e9;
          for (const ct of plateCities) {
            const d = (ct.lng - cLng) ** 2 + (ct.lat - cLat) ** 2;
            if (d < bestD) { bestD = d; nearest = ct; }
          }
          if (nearest && (!focusedCity || focusedCity.id !== nearest.id)) {
            focusedCity = nearest;
            syncCityUi();
          }
          for (const ct of plateCities) {
            const sx = W * 0.5 + (lon2tile(ct.lng, zInt) - cxTile) * ts;
            const sy = H * 0.5 + (lat2tile(ct.lat, zInt) - cyTile) * ts;
            if (sx < -W * 1.1 || sx > W * 2.1 || sy < -H * 1.1 || sy > H * 2.1) continue;
            drawCityDetailed(getOrBuildCity(ct), zInt, cxTile, cyTile, ts, now, dt);
          }
        }

        // 4g. MACRO CITY CRISIS BEACONS & LABELS (z = 4.2 .. 13.0)
        if (cZoom < 13.2) {
          const labelAlpha = Math.max(0, Math.min(1, (13.2 - cZoom) / 1.8));
          ctx.save();
          ctx.globalAlpha = labelAlpha;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          for (const ct of plateCities) {
            if (ct.tier === 2 && cZoom < 5.6) continue;
            const sx = W * 0.5 + (lon2tile(ct.lng, zInt) - cxTile) * ts;
            const sy = H * 0.5 + (lat2tile(ct.lat, zInt) - cyTile) * ts;
            if (sx < -60 || sx > W + 60 || sy < -40 || sy > H + 40) continue;

            const builtCount = state.cityBuilds[ct.id] ? Object.keys(state.cityBuilds[ct.id]).length : 0;
            const isRebuilding = builtCount >= 3, isSafe = builtCount >= 8;
            const beaconCol = isSafe ? "#4ade80" : (isRebuilding ? "#38bdf8" : (ct.flooded ? "#38bdf8" : "#f45d5d"));

            const pulse = (tSec * 0.75 + ct.lng * 0.17) % 1;
            ctx.strokeStyle = beaconCol; ctx.globalAlpha = labelAlpha * (1 - pulse) * 0.68; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.arc(sx, sy, (ct.tier === 1 ? 7 : 5) + pulse * (ct.tier === 1 ? 18 : 12), 0, Math.PI * 2); ctx.stroke();

            ctx.globalAlpha = labelAlpha;
            ctx.fillStyle = "rgba(4,14,24,0.92)"; ctx.beginPath(); ctx.arc(sx, sy, ct.tier === 1 ? 5.5 : 3.8, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = beaconCol; ctx.lineWidth = 1.8; ctx.stroke();

            const tag = isSafe ? "✨" : (isRebuilding ? "🛠️" : (ct.flooded ? "🌊" : "🚨"));
            ctx.font = ct.tier === 1 ? "900 11.5px Tahoma,sans-serif" : "700 10px Tahoma,sans-serif";
            ctx.strokeStyle = "rgba(2,10,18,0.94)"; ctx.lineWidth = 3.5;
            const txt = `${tag} ${ct.name}`;
            ctx.strokeText(txt, sx, sy - 13);
            ctx.fillStyle = ct.tier === 1 ? "#fffbeb" : "#d8f0f2";
            ctx.fillText(txt, sx, sy - 13);
          }
          ctx.restore();
        }

        // 4h. Atmospheric Post-Apocalyptic Dust/Smog Vignette
        const dustGrad = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.25, W * 0.5, H * 0.5, Math.max(W, H) * 0.76);
        dustGrad.addColorStop(0, "rgba(0,0,0,0)");
        dustGrad.addColorStop(1, nightTheme ? "rgba(8,4,4,0.34)" : pal.dust);
        ctx.fillStyle = dustGrad;
        ctx.fillRect(-W * 0.25, -H * 0.25, W * 1.5, H * 1.5);

        ctx.restore(); // END ACTIVE PLATE CLIP MASK
        ctx.restore(); // END VIEW ROTATION
      }
      requestAnimationFrame(renderCity);
    }
    requestAnimationFrame(renderCity);

    // ===================== SMOOTH MOBILE PINCH + DOUBLE-TAP + PAN + CLICK-TO-BUILD =====================
    function screenDeltaToMapDelta(dx, dy) {
      const r = -getViewRotRad();
      const c = Math.cos(r), s = Math.sin(r);
      return [dx * c - dy * s, dx * s + dy * c];
    }

    const pts = new Map();
    let drag = null, pinch = null, ptrMoved = false;
    let lastTapT = 0, lastTapX = 0, lastTapY = 0;

    // Prevent Telegram WebView / mobile browsers from hijacking pinch or pull-to-refresh
    canvas.addEventListener("touchstart", e => { if (state.cityMode && e.touches.length >= 2) e.preventDefault(); }, { passive: false });
    canvas.addEventListener("touchmove", e => { if (state.cityMode) e.preventDefault(); }, { passive: false });

    function zoomAroundScreenPoint(screenX, screenY, newZ) {
      const [mdx, mdy] = screenDeltaToMapDelta(screenX - W * 0.5, screenY - H * 0.5);
      const zInt = Math.max(4, Math.min(18, Math.floor(cZoom)));
      const oldTs = TILE_SIZE * Math.pow(2, cZoom - zInt);
      const oldCx = lon2tile(cLng, zInt);
      const oldCy = lat2tile(cLat, zInt);
      const cursorLng = tile2lon(oldCx + mdx / oldTs, zInt);
      const cursorLat = tile2lat(oldCy + mdy / oldTs, zInt);

      cZoom = Math.min(MAX_CITY_ZOOM, newZ);

      const [nmdx, nmdy] = screenDeltaToMapDelta(screenX - W * 0.5, screenY - H * 0.5);
      const nzInt = Math.max(4, Math.min(18, Math.floor(cZoom)));
      const newTs = TILE_SIZE * Math.pow(2, cZoom - nzInt);
      cLng = tile2lon(lon2tile(cursorLng, nzInt) - nmdx / newTs, nzInt);
      cLat = Math.max(-82, Math.min(82, tile2lat(lat2tile(cursorLat, nzInt) - nmdy / newTs, nzInt)));
      syncCityUi();
    }

    canvas.addEventListener("pointerdown", e => {
      if (!state.cityMode) return;
      targetDive = null;
      ptrMoved = false;
      try { canvas.setPointerCapture(e.pointerId); } catch {}
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size >= 2) {
        drag = null;
        const a = [...pts.values()];
        pinch = {
          prevD: Math.max(12, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y)),
          prevMx: (a[0].x + a[1].x) * 0.5,
          prevMy: (a[0].y + a[1].y) * 0.5
        };
      } else {
        drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, lng: cLng, lat: cLat };
      }
    });

    window.addEventListener("pointermove", e => {
      if (!state.cityMode) return;
      hoverScreen = { x: e.clientX, y: e.clientY };
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size >= 2) {
        ptrMoved = true;
        const a = [...pts.values()];
        const d = Math.max(12, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y));
        const mx = (a[0].x + a[1].x) * 0.5, my = (a[0].y + a[1].y) * 0.5;
        if (!pinch) { pinch = { prevD: d, prevMx: mx, prevMy: my }; return; }
        // First apply pan from midpoint movement
        const [pdx, pdy] = screenDeltaToMapDelta(mx - pinch.prevMx, my - pinch.prevMy);
        const zInt = Math.max(4, Math.min(18, Math.floor(cZoom)));
        const ts = TILE_SIZE * Math.pow(2, cZoom - zInt);
        cLng = tile2lon(lon2tile(cLng, zInt) - pdx / ts, zInt);
        cLat = Math.max(-82, Math.min(82, tile2lat(lat2tile(cLat, zInt) - pdy / ts, zInt)));
        // Then apply incremental pinch scale around midpoint
        const ratio = Math.max(0.75, Math.min(1.45, d / Math.max(12, pinch.prevD)));
        const nextZ = cZoom + Math.log2(ratio) * 1.15;
        pinch.prevD = d; pinch.prevMx = mx; pinch.prevMy = my;
        if (nextZ < getMinExitZoom()) exitToMatchingGlobe();
        else zoomAroundScreenPoint(mx, my, nextZ);
      } else if (drag && drag.id === e.pointerId) {
        if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) ptrMoved = true;
        if (ptrMoved) {
          const [mdx, mdy] = screenDeltaToMapDelta(e.clientX - drag.sx, e.clientY - drag.sy);
          const zInt = Math.max(4, Math.min(18, Math.floor(cZoom)));
          const ts = TILE_SIZE * Math.pow(2, cZoom - zInt);
          cLng = tile2lon(lon2tile(drag.lng, zInt) - mdx / ts, zInt);
          cLat = Math.max(-82, Math.min(82, tile2lat(lat2tile(drag.lat, zInt) - mdy / ts, zInt)));
        }
      }
    });

    const endPtr = e => {
      const wasTap = !ptrMoved && pts.size === 1 && e.type === "pointerup" && e.target === canvas;
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (pts.size === 1) {
        const [id, p] = [...pts.entries()][0];
        drag = { id, sx: p.x, sy: p.y, lng: cLng, lat: cLat };
      } else drag = null;

      if (wasTap && state.cityMode) {
        const now = performance.now();
        // Double-tap anywhere in pan mode -> smooth zoom in (+2.2 levels) on mobile!
        if (activeTool === "pan" && now - lastTapT < 310 && Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < 38) {
          lastTapT = 0;
          const [mdx, mdy] = screenDeltaToMapDelta(e.clientX - W * 0.5, e.clientY - H * 0.5);
          const zInt = Math.max(4, Math.min(18, Math.floor(cZoom)));
          const ts = TILE_SIZE * Math.pow(2, cZoom - zInt);
          const tLng = tile2lon(lon2tile(cLng, zInt) + mdx / ts, zInt);
          const tLat = Math.max(-82, Math.min(82, tile2lat(lat2tile(cLat, zInt) + mdy / ts, zInt)));
          targetDive = { sLng: cLng, sLat: cLat, sZ: cZoom, eLng: tLng, eLat: tLat, eZ: Math.min(MAX_CITY_ZOOM, cZoom + 2.3), t0: now, dur: 460 };
          return;
        }
        lastTapT = now; lastTapX = e.clientX; lastTapY = e.clientY;

        if (cZoom < 12.2) {
          const zInt = Math.max(4, Math.min(18, Math.floor(cZoom)));
          const ts = TILE_SIZE * Math.pow(2, cZoom - zInt);
          const cxTile = lon2tile(cLng, zInt), cyTile = lat2tile(cLat, zInt);
          const [mdx, mdy] = screenDeltaToMapDelta(e.clientX - W * 0.5, e.clientY - H * 0.5);
          const tapX = W * 0.5 + mdx, tapY = H * 0.5 + mdy;
          const plateCities = citiesByPlate[activeBlockId] || [];
          let hitCity = null, bestPx = 36;
          for (const ct of plateCities) {
            const sx = W * 0.5 + (lon2tile(ct.lng, zInt) - cxTile) * ts;
            const sy = H * 0.5 + (lat2tile(ct.lat, zInt) - cyTile) * ts;
            const d = Math.hypot(sx - tapX, sy - tapY);
            if (d < bestPx) { bestPx = d; hitCity = ct; }
          }
          if (hitCity) {
            focusedCity = hitCity; buildBarOpen = true;
            targetDive = { sLng: cLng, sLat: cLat, sZ: cZoom, eLng: hitCity.lng, eLat: hitCity.lat, eZ: 15.2, t0: now, dur: 1050 };
            callbacks.toast?.(`🏙️ ورود به بافت شهری ۲۲۲۶ «${hitCity.name}»`);
          }
        } else {
          applyToolAtScreen(e.clientX, e.clientY);
        }
      }
    };
    window.addEventListener("pointerup", endPtr);
    window.addEventListener("pointercancel", endPtr);

    canvas.addEventListener("wheel", e => {
      if (!state.cityMode) return;
      e.preventDefault();
      targetDive = null;
      const nextZ = cZoom + (-e.deltaY * 0.0022);
      if (nextZ < getMinExitZoom()) exitToMatchingGlobe();
      else zoomAroundScreenPoint(e.clientX, e.clientY, nextZ);
    }, { passive: false });

    document.getElementById("cityZoomIn").onclick = () => {
      targetDive = { sLng: cLng, sLat: cLat, sZ: cZoom, eLng: cLng, eLat: cLat, eZ: Math.min(MAX_CITY_ZOOM, cZoom + 1.8), t0: performance.now(), dur: 380 };
    };
    document.getElementById("cityZoomOut").onclick = () => {
      if (cZoom - 1.8 < getMinExitZoom()) exitToMatchingGlobe();
      else targetDive = { sLng: cLng, sLat: cLat, sZ: cZoom, eLng: cLng, eLat: cLat, eZ: cZoom - 1.8, t0: performance.now(), dur: 380 };
    };
    const themeBtn = document.getElementById("cityThemeBtn");
    if (themeBtn) {
      themeBtn.onclick = () => {
        nightTheme = !nightTheme;
        themeBtn.textContent = nightTheme ? "☀️ روز غبارآلود" : "🌙 شب تاکتیکی";
      };
    }
    const buildToggle = document.getElementById("cityBuildToggle");
    if (buildToggle) {
      buildToggle.onclick = () => {
        if (cZoom < 13.8) {
          focusedCity = findNearestCityOnPlate(cLng, cLat, activeBlockId);
          buildBarOpen = true;
          if (focusedCity) targetDive = { sLng: cLng, sLat: cLat, sZ: cZoom, eLng: focusedCity.lng, eLat: focusedCity.lat, eZ: 15.2, t0: performance.now(), dur: 1050 };
        } else {
          buildBarOpen = !buildBarOpen;
        }
        syncCityUi();
      };
    }

    const toolsRow = document.getElementById("buildToolsRow");
    if (toolsRow) {
      toolsRow.querySelectorAll(".btool").forEach(btn => {
        btn.onclick = () => {
          activeTool = btn.dataset.tool || "pan";
          toolsRow.querySelectorAll(".btool").forEach(b => b.classList.toggle("active", b === btn));
          canvas.style.cursor = activeTool === "pan" ? "grab" : "crosshair";
          const hintEl = document.getElementById("buildToolHint");
          if (hintEl) {
            hintEl.textContent = activeTool === "pan"
              ? "حالت حرکت نقشه و بررسی بلوک‌ها"
              : `${BUILD_DEFS[activeTool].icon} ${BUILD_DEFS[activeTool].desc}`;
          }
        };
      });
    }

    document.getElementById("exitCityBtn").onclick = () => exitToMatchingGlobe(true);

    function enter(country, realLng, realLat, initialZoom = 5.4, smoothDive = false, diveTargetZoom = 15.2) {
      activeCountry = country;
      activeBlockId = country ? country.b : "middle_east";
      cLng = realLng; cLat = realLat;
      pts.clear(); drag = null; pinch = null;
      cZoom = Math.max(getMinExitZoom() + 0.08, Math.min(MAX_CITY_ZOOM, initialZoom));
      focusedCity = findNearestCityOnPlate(realLng, realLat, activeBlockId);
      buildBarOpen = true;
      targetDive = smoothDive
        ? {
            sLng: realLng, sLat: realLat, sZ: Math.max(6.2, cZoom),
            eLng: focusedCity ? focusedCity.lng : realLng,
            eLat: focusedCity ? focusedCity.lat : realLat,
            eZ: diveTargetZoom, t0: performance.now(), dur: 1250
          }
        : null;
      state.cityMode = true;
      document.body.classList.add("city-mode");
      layer.classList.add("active");
      layer.style.opacity = "1";
      syncCityUi();
    }

    function exitToMatchingGlobe(flyOutToSpace = false) {
      if (!state.cityMode) return;
      targetDive = null;
      pts.clear(); drag = null; pinch = null;
      state.cityMode = false;
      document.body.classList.remove("city-mode");
      layer.style.opacity = "0";
      layer.classList.remove("active");
      if (activeCountry) {
        const drifted = FZ.driftedLngLat(cLng, cLat, activeCountry.b, state.driftP);
        state.camLng = drifted[0]; state.camLat = drifted[1];
      }
      callbacks.onExitCityZoom(flyOutToSpace);
    }

    return { enter, exit: () => exitToMatchingGlobe(false), prewarm: () => {} };
  };
})();
