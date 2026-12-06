(() => {
  "use strict";
  const FZ = window.FZ = window.FZ || {};
  const D2R = Math.PI / 180;
  const STORAGE_KEY = "fz2226_builds_v5";

  // Web Mercator projection helpers (exact 1:1 scale bridge with 3D globe, ZERO external map images!)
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

  // Deterministic PRNG for consistent 2226 geography, cities, streets & ruins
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

  // Real capital coordinates for accurate 2226 city centers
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

  // Buildable 2226 Reconstruction Structures
  const BUILD_DEFS = {
    clear:   { name: "پاکسازی آوار",       icon: "🧹", cost: -5, aura: 0, col: "#94a3b8", desc: "پاکسازی ویرانه و بازیابی +۵ بودجه (SB) از ضایعات فلزی" },
    water:   { name: "قنات عمق و آب‌ساز",   icon: "💧", cost: 15, aura: 2.6, col: "#38bdf8", desc: "+۱۴ آب شیرین · احیای بافت خشک و اعزام تانکر آب" },
    power:   { name: "ژئوترمال ۱۸کم",       icon: "⚡", cost: 18, aura: 3.4, col: "#f5c15d", desc: "+۱۶ انرژی · روشن‌کردن خیابان‌ها و ساختمان‌های اطراف" },
    housing: { name: "مجتمع مسکونی نو",     icon: "🏘️", cost: 20, aura: 2.2, col: "#4ade80", desc: "+۸ انسجام · اسکان بازماندگان در برج‌های سبز ۲۲۲۶" },
    farm:    { name: "گلخانه هیدروپونیک",   icon: "🌿", cost: 16, aura: 2.4, col: "#22c55e", desc: "+۱۰ آب/غذا و +۵ انسجام · گنبد کشاورزی عمودی" },
    defense: { name: "برج دفاع فارادی",     icon: "🛡️", cost: 22, aura: 3.2, col: "#6be4dc", desc: "+۴ پردازش و +۶ انسجام · سپر الکترومغناطیسی شهر" },
    depot:   { name: "مرکز لجستیک و کاروان", icon: "🚚", cost: 12, aura: 2.8, col: "#fb923c", desc: "مرمت ترک‌های خیابان و اعزام ۲ کامیون زرهی جدید" }
  };

  // Regional biome themes for authentic 2226 post-apocalyptic terrain
  const BIOME_PALETTES = {
    middle_east:   { base: "#473726", patchA: "#5b442b", patchB: "#332920", mtn: "#2d231d", oasis: "#224634", dust: "rgba(218,170,104,0.16)" },
    main_africa:   { base: "#523d26", patchA: "#6b4f2f", patchB: "#3a2d1f", mtn: "#34271e", oasis: "#254a32", dust: "rgba(226,174,102,0.18)" },
    south_africa:  { base: "#423a27", patchA: "#54492e", patchB: "#2e2b20", mtn: "#27251f", oasis: "#244c34", dust: "rgba(195,172,115,0.14)" },
    east_africa:   { base: "#3e3c25", patchA: "#524c2b", patchB: "#2a2b1d", mtn: "#26241d", oasis: "#255236", dust: "rgba(205,168,110,0.15)" },
    west_europe:   { base: "#273836", patchA: "#314742", patchB: "#1e2c2b", mtn: "#232a30", oasis: "#1f503c", dust: "rgba(150,195,198,0.12)" },
    eurasia_north: { base: "#2b393c", patchA: "#37494c", patchB: "#202b2f", mtn: "#283038", oasis: "#234a3e", dust: "rgba(168,195,208,0.13)" },
    india_block:   { base: "#35412b", patchA: "#475232", patchB: "#263122", mtn: "#2a2c24", oasis: "#205536", dust: "rgba(190,175,115,0.14)" },
    east_asia:     { base: "#2d3b34", patchA: "#3b4c41", patchB: "#222e29", mtn: "#262c2d", oasis: "#215139", dust: "rgba(170,190,175,0.12)" },
    se_asia:       { base: "#213c30", patchA: "#2c4f3d", patchB: "#182d25", mtn: "#1f322a", oasis: "#1b5e3e", dust: "rgba(130,205,175,0.12)" },
    australia_nz:  { base: "#573624", patchA: "#6e432b", patchB: "#3e261c", mtn: "#38221b", oasis: "#254935", dust: "rgba(225,148,96,0.18)" },
    north_america: { base: "#2c3d35", patchA: "#3e4b3c", patchB: "#212e29", mtn: "#2a2c2b", oasis: "#22513a", dust: "rgba(172,188,168,0.12)" },
    south_america: { base: "#213b2d", patchA: "#2d4f39", patchB: "#192d23", mtn: "#272924", oasis: "#1c5b3b", dust: "rgba(140,195,155,0.12)" },
    arctic_west:   { base: "#506470", patchA: "#677e8c", patchB: "#3b4c58", mtn: "#32414c", oasis: "#3b6572", dust: "rgba(195,222,238,0.16)" },
    antarctica:    { base: "#556a78", patchA: "#6c8494", patchB: "#40525e", mtn: "#344450", oasis: "#3e6878", dust: "rgba(205,228,242,0.16)" }
  };

  FZ.initCityZoom = function(state, callbacks) {
    const { COUNTRIES, CITIES, BLOCKS, PLATE_MASKS, PROFILES, META_FA } = window.FZ_DATA;
    const layer = document.getElementById("cityZoomLayer");
    const canvas = document.getElementById("cityCanvas");
    const ctx = canvas.getContext("2d", { alpha: false });

    // Load persisted player city builds
    state.cityBuilds = state.cityBuilds || {};
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved && typeof saved === "object") Object.assign(state.cityBuilds, saved);
    } catch {}
    function persistBuilds() {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.cityBuilds)); } catch {}
    }

    // Index countries & build comprehensive 2226 city catalog per tectonic plate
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
    for (const ct of CITIES) {
      addCityEntry(ct[0], ct[1], ct[2], ct[3], ct[4], ct[5], null);
    }
    // Ensure every country has at least its 2226 capital/center as a full explorable 2226 city
    for (const c of COUNTRIES) {
      const pt = FZ.CAP_COORDS[c.id] || c.c;
      const gp = PROFILES[c.id];
      const mf = META_FA[c.id];
      const nm = gp ? gp.capital_2226.split("/")[0].trim() : (mf ? mf.cap : c.n);
      addCityEntry(nm, pt[0], pt[1], c.b, gp ? 1 : 2, false, c.id);
    }

    // Assign nearest countryId to cities lacking one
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

    // ===================== PROCEDURAL PLATE TERRAIN CACHE (2226 Biomes, Faults, Inter-City Highways) =====================
    const plateTerrainCache = new Map();
    function getPlateTerrain(bid) {
      if (plateTerrainCache.has(bid)) return plateTerrainCache.get(bid);
      const rng = mulberry32(hashStr("terrain_" + bid));
      const clist = countriesByPlate[bid] || [];
      const ctlist = citiesByPlate[bid] || [];

      const patches = [];
      const mountains = [];
      const faults = [];
      const highways = [];

      // Generate organic terrain patches & mountain contours anchored to each country
      for (const c of clist) {
        let minX = 999, maxX = -999, minY = 999, maxY = -999;
        for (const r of c.r) for (const pt of r) {
          if (pt[0] < minX) minX = pt[0]; if (pt[0] > maxX) maxX = pt[0];
          if (pt[1] < minY) minY = pt[1]; if (pt[1] > maxY) maxY = pt[1];
        }
        const spanX = Math.min(28, Math.max(1.5, maxX - minX));
        const spanY = Math.min(22, Math.max(1.5, maxY - minY));
        const count = Math.min(10, Math.max(3, Math.floor((spanX * spanY) / 14) + 2));

        for (let i = 0; i < count; i++) {
          const px = minX + rng() * (maxX - minX);
          const py = minY + rng() * (maxY - minY);
          const rx = (0.45 + rng() * 1.65) * Math.min(2.6, Math.sqrt(spanX) * 0.42);
          const ry = rx * (0.45 + rng() * 0.55);
          const rot = rng() * Math.PI;
          const kindRoll = rng();
          const kind = kindRoll < 0.42 ? "patchA" : (kindRoll < 0.72 ? "patchB" : (kindRoll < 0.87 ? "oasis" : "ash"));
          const verts = [];
          const nV = 9;
          for (let k = 0; k < nV; k++) {
            const a = (k / nV) * Math.PI * 2;
            const rad = 0.76 + rng() * 0.42;
            const lx = Math.cos(a) * rx * rad;
            const ly = Math.sin(a) * ry * rad;
            verts.push([
              px + lx * Math.cos(rot) - ly * Math.sin(rot),
              py + lx * Math.sin(rot) + ly * Math.cos(rot)
            ]);
          }
          patches.push({ kind, verts });
        }

        // Topographic mountain ridges (2-step contour polygons)
        const mCount = Math.min(4, Math.max(1, Math.floor((spanX + spanY) / 11)));
        for (let i = 0; i < mCount; i++) {
          const mx = minX + (0.15 + rng() * 0.7) * (maxX - minX);
          const my = minY + (0.15 + rng() * 0.7) * (maxY - minY);
          const rx = (0.35 + rng() * 1.1) * Math.min(2.2, spanX * 0.14);
          const ry = rx * (0.35 + rng() * 0.4);
          const rot = rng() * Math.PI;
          const outer = [], inner = [];
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2;
            const r1 = 0.8 + rng() * 0.35;
            const lx = Math.cos(a) * rx * r1, ly = Math.sin(a) * ry * r1;
            const ox = mx + lx * Math.cos(rot) - ly * Math.sin(rot);
            const oy = my + lx * Math.sin(rot) + ly * Math.cos(rot);
            outer.push([ox, oy]);
            inner.push([mx + (ox - mx) * 0.52, my + (oy - my) * 0.52]);
          }
          mountains.push({ outer, inner });
        }

        // 2226 Tectonic Fault Cracks
        if (rng() < 0.75) {
          const fx0 = minX + rng() * (maxX - minX);
          const fy0 = minY + rng() * (maxY - minY);
          const ang = rng() * Math.PI * 2;
          const segs = 5 + Math.floor(rng() * 4);
          const step = Math.min(1.4, Math.max(0.28, (spanX + spanY) * 0.035));
          const pts = [[fx0, fy0]];
          let x = fx0, y = fy0, a = ang;
          for (let s = 0; s < segs; s++) {
            a += (rng() - 0.5) * 0.9;
            x += Math.cos(a) * step;
            y += Math.sin(a) * step * 0.78;
            pts.push([x, y]);
          }
          faults.push({ pts, glow: rng() < 0.55 });
        }
      }

      // Inter-city 2226 convoy highways (connect each city to its 2 closest neighbors on the same plate)
      const edgeSeen = new Set();
      for (let i = 0; i < ctlist.length; i++) {
        const a = ctlist[i];
        const dists = [];
        for (let j = 0; j < ctlist.length; j++) {
          if (i === j) continue;
          const b = ctlist[j];
          const d = Math.hypot(a.lng - b.lng, a.lat - b.lat);
          if (d < 16.5) dists.push({ j, d });
        }
        dists.sort((u, v) => u.d - v.d);
        for (let k = 0; k < Math.min(2, dists.length); k++) {
          const j = dists[k].j;
          const key = i < j ? `${i}_${j}` : `${j}_${i}`;
          if (edgeSeen.has(key)) continue;
          edgeSeen.add(key);
          const b = ctlist[j];
          // Build a gently curved organic road polyline
          const mx = (a.lng + b.lng) * 0.5 + (rng() - 0.5) * dists[k].d * 0.16;
          const my = (a.lat + b.lat) * 0.5 + (rng() - 0.5) * dists[k].d * 0.16;
          const pts = [];
          for (let t = 0; t <= 8; t++) {
            const u = t / 8, inv = 1 - u;
            pts.push([
              inv * inv * a.lng + 2 * inv * u * mx + u * u * b.lng,
              inv * inv * a.lat + 2 * inv * u * my + u * u * b.lat
            ]);
          }
          highways.push({ pts, broken: rng() < 0.30, phase: rng(), spd: 0.035 + rng() * 0.04 });
        }
      }

      const result = { patches, mountains, faults, highways };
      plateTerrainCache.set(bid, result);
      return result;
    }

    // ===================== PROCEDURAL 2226 POST-APOCALYPTIC METROPOLIS GENERATOR =====================
    // Builds a full 17x17 city block layout with 2.5D buildings, streets, ruins, craters, floodwalls & animated vehicles!
    const GRID_HALF = 8; // gx, gy in [-8..+8]
    const STEP_LAT = 0.0020; // ~222m per block
    const cityLayoutCache = new Map();

    function getOrBuildCity(city) {
      if (cityLayoutCache.has(city.id)) return cityLayoutCache.get(city.id);
      const rng = mulberry32(hashStr("city2226_" + city.id));
      const cosLat = Math.max(0.28, Math.cos(city.lat * D2R));
      const stepLat = STEP_LAT;
      const stepLng = stepLat / cosLat;

      const blocks = new Map(); // key "gx,gy" -> block object
      const savedMap = state.cityBuilds[city.id] || {};
      const smokeSources = [];
      const roadCracks = [];
      const wrecks = [];
      const barricades = [];

      // Determine city perimeter radius (octagonal fortification / sea-wall)
      const wallRad = city.tier === 1 ? 6.4 : 5.4;

      for (let gx = -GRID_HALF; gx <= GRID_HALF; gx++) {
        for (let gy = -GRID_HALF; gy <= GRID_HALF; gy++) {
          const dist = Math.hypot(gx, gy);
          const cheb = Math.max(Math.abs(gx), Math.abs(gy));
          const key = `${gx},${gy}`;

          // Skip corners outside city footprint
          if (dist > GRID_HALF + 0.8) continue;

          let type = "ruin";
          let subBuildings = [];
          const isOutsideWall = dist > wallRad;

          if (gx === 0 && gy === 0) {
            type = "citadel";
          } else if (city.flooded && isOutsideWall) {
            type = "flooded_ruin";
          } else if (isOutsideWall) {
            const rr = rng();
            type = rr < 0.55 ? "rubble" : (rr < 0.85 ? "ruin" : "camp");
          } else {
            // Inside the 2226 perimeter wall — most districts start in CRITICAL/EMERGENCY condition!
            const rr = rng();
            if (dist <= 1.6 && rr < 0.42) {
              type = rng() < 0.5 ? "bunker" : "old_infra";
            } else if (rr < 0.42) {
              type = "ruin";
            } else if (rr < 0.60) {
              type = "rubble";
            } else if (rr < 0.77) {
              type = "camp";
            } else if (rr < 0.92) {
              type = "bunker";
            } else {
              type = "old_infra";
            }
          }

          // Generate 1..4 sub-structures inside this city block for rich architectural density!
          const makeSub = (ox, oy, w, h, elev, damaged) => ({
            ox, oy, w, h, elev, damaged,
            litSeed: rng(),
            rot: (rng() - 0.5) * 0.08,
            notch: Math.floor(rng() * 4),
            hasAntenna: rng() < 0.35,
            hasHazard: damaged && rng() < 0.38
          });

          if (type === "ruin" || type === "bunker" || type === "flooded_ruin") {
            const layout = rng();
            const isDam = type !== "bunker";
            const baseH = type === "bunker" ? (0.45 + rng() * 0.45) : (0.30 + rng() * 0.70);
            if (layout < 0.34) {
              subBuildings.push(makeSub(-0.18, -0.17, 0.30, 0.28, baseH, isDam));
              subBuildings.push(makeSub(+0.18, -0.17, 0.28, 0.30, baseH * 0.85, isDam));
              subBuildings.push(makeSub(-0.17, +0.18, 0.31, 0.28, baseH * 0.75, isDam));
              subBuildings.push(makeSub(+0.19, +0.18, 0.26, 0.27, baseH * 0.95, isDam));
            } else if (layout < 0.68) {
              subBuildings.push(makeSub(-0.19, 0.0, 0.30, 0.62, baseH, isDam));
              subBuildings.push(makeSub(+0.19, -0.16, 0.28, 0.28, baseH * 0.7, isDam));
              subBuildings.push(makeSub(+0.19, +0.17, 0.28, 0.28, baseH * 0.85, isDam));
            } else {
              subBuildings.push(makeSub(0.0, -0.18, 0.62, 0.27, baseH, isDam));
              subBuildings.push(makeSub(0.0, +0.18, 0.62, 0.27, baseH * 0.8, isDam));
            }
          } else if (type === "camp") {
            // 5–7 emergency tents + medical tent + fire barrel
            const nT = 5 + Math.floor(rng() * 3);
            for (let t = 0; t < nT; t++) {
              subBuildings.push({
                ox: (rng() - 0.5) * 0.56,
                oy: (rng() - 0.5) * 0.56,
                w: 0.14 + rng() * 0.08,
                h: 0.10 + rng() * 0.06,
                isMed: t === 0,
                colIdx: Math.floor(rng() * 3)
              });
            }
          } else if (type === "rubble") {
            // Crater + rubble slabs
            subBuildings.push({
              ox: (rng() - 0.5) * 0.25,
              oy: (rng() - 0.5) * 0.25,
              craterR: 0.18 + rng() * 0.14,
              chunks: Array.from({ length: 7 }, () => ({
                x: (rng() - 0.5) * 0.62, y: (rng() - 0.5) * 0.62, s: 0.05 + rng() * 0.07
              }))
            });
          }

          // Override with any player-built structure persisted for this block!
          const playerType = savedMap[key] || null;
          const blk = {
            gx, gy, key,
            lng: city.lng + gx * stepLng,
            lat: city.lat + gy * stepLat,
            baseType: type,
            type: playerType || type,
            builtByPlayer: !!playerType,
            builtAt: 0,
            subBuildings,
            smoke: (type === "ruin" || type === "rubble") && rng() < 0.28,
            smokePhase: rng() * 10
          };
          blocks.set(key, blk);

          if (blk.smoke) smokeSources.push(blk);

          // Add street cracks & wrecked 2026 cars on nearby roads
          if (dist < wallRad + 1.2 && rng() < 0.42) {
            roadCracks.push({
              gx: gx + 0.5, gy: gy + (rng() - 0.5) * 0.6,
              horiz: rng() < 0.5, len: 0.25 + rng() * 0.35, seed: rng()
            });
          }
          if (dist < wallRad + 0.5 && rng() < 0.22) {
            wrecks.push({
              gx: gx + (rng() < 0.5 ? 0.44 : -0.44),
              gy: gy + (rng() - 0.5) * 0.5,
              ang: rng() * Math.PI,
              horiz: rng() < 0.5
            });
          }
        }
      }

      // Fortified Barricades / Checkpoints on main gates and key avenues
      const gateDist = Math.round(wallRad);
      for (const [bx, by, h] of [
        [0, gateDist - 0.5, true], [0, -gateDist + 0.5, true],
        [gateDist - 0.5, 0, false], [-gateDist + 0.5, 0, false],
        [2.5, 0, false], [-2.5, 0, false], [0, 2.5, true], [0, -2.5, true]
      ]) {
        barricades.push({ gx: bx, gy: by, horiz: h });
      }

      // Spawn animated 2226 post-apocalyptic vehicles on the street grid!
      // Roads run along half-integer coordinates (gx = k + 0.5 or gy = k + 0.5)
      const vehicles = [];
      const roadMax = Math.max(3, Math.floor(wallRad));
      function spawnVehicle(forcedKind = null) {
        const horiz = rng() < 0.5;
        const laneInt = Math.floor((rng() * 2 - 1) * roadMax);
        const dir = rng() < 0.5 ? 1 : -1;
        const pos = (rng() * 2 - 1) * (roadMax - 0.5);
        const rKind = rng();
        const kind = forcedKind || (rKind < 0.36 ? "convoy" : (rKind < 0.58 ? "tanker" : (rKind < 0.80 ? "buggy" : "medic")));
        vehicles.push({
          gx: horiz ? pos : (laneInt + 0.5),
          gy: horiz ? (laneInt + 0.5) : pos,
          vx: horiz ? dir : 0,
          vy: horiz ? 0 : dir,
          kind,
          spd: kind === "buggy" ? (0.55 + rng() * 0.25)
             : kind === "medic" ? (0.48 + rng() * 0.20)
             : (0.28 + rng() * 0.16),
          phase: rng() * 6.28
        });
      }
      const initVCount = city.tier === 1 ? 26 : 16;
      for (let i = 0; i < initVCount; i++) spawnVehicle();

      // Add bonus convoy vehicles for any previously built depots
      for (const blk of blocks.values()) {
        if (blk.type === "depot") { spawnVehicle("convoy"); spawnVehicle("tanker"); }
        if (blk.type === "water") { spawnVehicle("tanker"); }
      }

      const layout = {
        city, stepLat, stepLng, cosLat, wallRad, roadMax,
        blocks, smokeSources, roadCracks, wrecks, barricades, vehicles,
        spawnVehicle,
        fxBursts: [],
        recoveryPct: 18,
        poweredSet: new Set(),
        hydratedSet: new Set()
      };
      recomputeCityMetrics(layout);
      cityLayoutCache.set(city.id, layout);
      return layout;
    }

    function recomputeCityMetrics(layout) {
      let totalInner = 0, healthyPts = 0;
      const powered = new Set();
      const hydrated = new Set();

      // First pass: collect power/water/defense auras from Citadel & player-built structures
      const emitters = [];
      for (const b of layout.blocks.values()) {
        if (b.type === "citadel") emitters.push({ gx: b.gx, gy: b.gy, r: 2.3, power: true, water: true });
        else if (b.type === "power") emitters.push({ gx: b.gx, gy: b.gy, r: 3.5, power: true, water: false });
        else if (b.type === "water" || b.type === "farm") emitters.push({ gx: b.gx, gy: b.gy, r: 2.8, power: false, water: true });
        else if (b.type === "depot" || b.type === "defense") emitters.push({ gx: b.gx, gy: b.gy, r: 2.6, power: true, water: false });
      }

      for (const b of layout.blocks.values()) {
        const dCenter = Math.hypot(b.gx, b.gy);
        let isPow = false, isHyd = false;
        for (const em of emitters) {
          const d = Math.hypot(b.gx - em.gx, b.gy - em.gy);
          if (d <= em.r) {
            if (em.power) isPow = true;
            if (em.water) isHyd = true;
          }
        }
        b.powered = isPow;
        b.hydrated = isHyd;
        if (isPow) powered.add(b.key);
        if (isHyd) hydrated.add(b.key);

        if (dCenter <= layout.wallRad) {
          totalInner++;
          if (b.type === "citadel") healthyPts += 1.0;
          else if (b.builtByPlayer && b.type !== "cleared") healthyPts += 2.6;
          else if (b.type === "cleared") healthyPts += 0.45;
          else if (b.type === "bunker") healthyPts += isPow ? 0.72 : 0.30;
          else if (b.type === "old_infra") healthyPts += 0.40;
          else if (b.type === "camp") healthyPts += isHyd ? 0.42 : 0.16;
          else healthyPts += 0.04; // ruin / rubble
        }
      }

      layout.poweredSet = powered;
      layout.hydratedSet = hydrated;
      layout.recoveryPct = Math.max(8, Math.min(100, Math.round((healthyPts / Math.max(1, totalInner)) * 100)));
    }

    // ===================== RELATIVE NEIGHBOR PLATES CACHE (EXACT 2226 DRIFTED POSITIONS) =====================
    let relCache = { activeId: null, driftP: -1, plates: [] };
    function getRelativeNeighborPlates() {
      if (state.driftP <= 0.001) return [];
      if (relCache.activeId === activeBlockId && Math.abs(relCache.driftP - state.driftP) < 1e-4) {
        return relCache.plates;
      }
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

    // ===================== CAMERA, INTERACTION & BUILD STATE =====================
    const TILE_SIZE = 256;
    const MIN_EXIT_ZOOM = 5.05;
    const MAX_CITY_ZOOM = 18.2;

    let cLng = 51.389, cLat = 35.689, cZoom = 6.0;
    let targetDive = null;
    let activeCountry = null;
    let activeBlockId = "middle_east";
    let focusedCity = null;
    let nightTheme = true;
    let buildBarOpen = true;
    let activeTool = "pan"; // pan | clear | water | power | housing | farm | defense | depot
    let hoverScreen = null;
    let W = 0, H = 0;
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

    // Build Canvas2D Path2D in current Mercator screen space
    function buildRingsPath(rings, zInt, cxTile, cyTile, ts, checkWrap = false) {
      const path = new Path2D();
      const halfW = W * 0.5, halfH = H * 0.5;
      const worldPx = Math.pow(2, zInt) * ts;
      for (let ri = 0; ri < rings.length; ri++) {
        const ring = rings[ri];
        if (ring.length < 3) continue;
        if (checkWrap) {
          let wraps = false;
          for (let i = 1; i < ring.length; i++) {
            if (Math.abs(ring[i][0] - ring[i - 1][0]) > 140) { wraps = true; break; }
          }
          if (wraps) continue;
        }
        let dx0 = (lon2tile(ring[0][0], zInt) - cxTile) * ts;
        let wrapOff = 0;
        if (dx0 > worldPx * 0.5) wrapOff = -worldPx;
        else if (dx0 < -worldPx * 0.5) wrapOff = worldPx;
        for (let i = 0; i < ring.length; i++) {
          const sx = halfW + (lon2tile(ring[i][0], zInt) - cxTile) * ts + wrapOff;
          const sy = halfH + (lat2tile(ring[i][1], zInt) - cyTile) * ts;
          if (i === 0) path.moveTo(sx, sy);
          else path.lineTo(sx, sy);
        }
        path.closePath();
      }
      return path;
    }

    // Exact tangent-plane rotation at handoff (0.0° jump), smoothly leveling to 0° by z=9.5
    function getViewRotRad() {
      if (state.driftP <= 0.01) return 0;
      const t = Math.max(0, Math.min(1, (9.5 - cZoom) / 4.2));
      if (t <= 0.001) return 0;
      const d0 = FZ.driftedLngLat(cLng, cLat, activeBlockId, state.driftP);
      const dE = FZ.driftedLngLat(cLng + 0.5, cLat, activeBlockId, state.driftP);
      let dLng = ((dE[0] - d0[0] + 540) % 360) - 180;
      const dx = dLng * Math.cos(d0[1] * D2R);
      const dy = -(dE[1] - d0[1]);
      return Math.atan2(dy, dx) * t;
    }

    // ===================== 2.5D ARCHITECTURAL DRAWING HELPERS =====================
    function drawBox25D(x, y, w, h, extPx, topCol, sideCol, edgeCol, shadowAlpha = 0.42) {
      // Ground shadow
      ctx.fillStyle = `rgba(2,6,12,${shadowAlpha})`;
      ctx.fillRect(x + extPx * 0.65, y + extPx * 0.78, w, h);
      // Right & bottom extruded 3D facade walls
      ctx.fillStyle = sideCol;
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w - extPx * 0.55, y - extPx * 0.72);
      ctx.lineTo(x + w - extPx * 0.55, y + h - extPx * 0.72);
      ctx.lineTo(x - extPx * 0.55, y + h - extPx * 0.72);
      ctx.closePath();
      ctx.fill();
      // Roof deck
      const rx = x - extPx * 0.55, ry = y - extPx * 0.72;
      ctx.fillStyle = topCol;
      ctx.fillRect(rx, ry, w, h);
      if (edgeCol) {
        ctx.strokeStyle = edgeCol;
        ctx.lineWidth = 0.85;
        ctx.strokeRect(rx, ry, w, h);
      }
      return { rx, ry };
    }

    function drawCityDetailed(layout, zInt, cxTile, cyTile, ts, now, dt) {
      const { city, stepLat, stepLng, wallRad, roadMax, blocks, roadCracks, wrecks, barricades, vehicles } = layout;
      const pxPerDegLon = (Math.pow(2, zInt) * ts) / 360;
      const blkW = stepLng * pxPerDegLon;
      const blkH = blkW; // Mercator preserves local aspect ratio (squares stay true squares!)

      // Screen position of city center
      const citySx = W * 0.5 + (lon2tile(city.lng, zInt) - cxTile) * ts;
      const citySy = H * 0.5 + (lat2tile(city.lat, zInt) - cyTile) * ts;
      const cityRadPx = (GRID_HALF + 1.5) * blkW;
      if (citySx + cityRadPx < -60 || citySx - cityRadPx > W + 60 || citySy + cityRadPx < -60 || citySy - cityRadPx > H + 60) {
        return;
      }

      const toSX = (gx) => citySx + gx * blkW;
      const toSY = (gy) => citySy - gy * blkH;

      // 1. OUTER WASTELAND / FLOODED WATER RING
      if (city.flooded) {
        const floodGrad = ctx.createRadialGradient(citySx, citySy, wallRad * blkW * 0.85, citySx, citySy, (GRID_HALF + 1.6) * blkW);
        floodGrad.addColorStop(0, "rgba(10,58,82,0.0)");
        floodGrad.addColorStop(0.28, "rgba(8,46,70,0.78)");
        floodGrad.addColorStop(1, "rgba(5,28,48,0.0)");
        ctx.fillStyle = floodGrad;
        ctx.beginPath(); ctx.arc(citySx, citySy, (GRID_HALF + 1.6) * blkW, 0, Math.PI * 2); ctx.fill();
      } else {
        // Scorched urban ash apron
        const ashGrad = ctx.createRadialGradient(citySx, citySy, wallRad * blkW * 0.4, citySx, citySy, (GRID_HALF + 1.4) * blkW);
        ashGrad.addColorStop(0, nightTheme ? "rgba(28,32,36,0.92)" : "rgba(74,64,52,0.86)");
        ashGrad.addColorStop(0.65, nightTheme ? "rgba(38,34,30,0.68)" : "rgba(92,76,58,0.58)");
        ashGrad.addColorStop(1, "rgba(25,22,20,0)");
        ctx.fillStyle = ashGrad;
        ctx.beginPath(); ctx.arc(citySx, citySy, (GRID_HALF + 1.4) * blkW, 0, Math.PI * 2); ctx.fill();
      }

      // 2. OCTAGONAL 2226 PERIMETER WALL / SEA-WALL ("دیوارآبی" OR FORTIFIED BASTION RING)
      const wR = (wallRad + 0.35) * blkW;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const wx = citySx + Math.cos(a) * wR;
        const wy = citySy + Math.sin(a) * wR;
        if (i === 0) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
      }
      ctx.closePath();
      ctx.fillStyle = nightTheme ? "rgba(19,25,31,0.88)" : "rgba(68,62,54,0.84)";
      ctx.fill();
      ctx.strokeStyle = city.flooded ? "rgba(56,189,248,0.85)" : "rgba(180,162,132,0.72)";
      ctx.lineWidth = Math.max(2.2, blkW * 0.14);
      ctx.stroke();
      ctx.strokeStyle = city.flooded ? "rgba(186,230,253,0.9)" : "rgba(245,193,93,0.45)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      // 3. POST-APOCALYPTIC STREET GRID (visible from z >= 11.4!)
      if (blkW >= 6) {
        const roadW = Math.max(2.2, blkW * 0.24);
        const mainRoadW = Math.max(3.6, blkW * 0.34);

        ctx.save();
        ctx.lineCap = "butt";
        for (let k = -roadMax; k <= roadMax; k++) {
          const rCoord = k + 0.5;
          const isMain = (k === 0 || k === -1 || Math.abs(k) === 4);
          const span = Math.sqrt(Math.max(1, (wallRad + 1.1) ** 2 - rCoord * rCoord));
          // Vertical street
          const vx = toSX(rCoord);
          if (vx >= -30 && vx <= W + 30) {
            ctx.strokeStyle = nightTheme ? "#151a20" : "#3a3835";
            ctx.lineWidth = isMain ? mainRoadW : roadW;
            ctx.beginPath(); ctx.moveTo(vx, toSY(-span)); ctx.lineTo(vx, toSY(span)); ctx.stroke();
            if (blkW >= 20 && isMain) {
              ctx.strokeStyle = nightTheme ? "rgba(245,193,93,0.28)" : "rgba(235,210,150,0.45)";
              ctx.lineWidth = 1.1; ctx.setLineDash([blkW * 0.14, blkW * 0.14]);
              ctx.beginPath(); ctx.moveTo(vx, toSY(-span)); ctx.lineTo(vx, toSY(span)); ctx.stroke();
              ctx.setLineDash([]);
            }
          }
          // Horizontal street
          const hy = toSY(rCoord);
          if (hy >= -30 && hy <= H + 30) {
            ctx.strokeStyle = nightTheme ? "#151a20" : "#3a3835";
            ctx.lineWidth = isMain ? mainRoadW : roadW;
            ctx.beginPath(); ctx.moveTo(toSX(-span), hy); ctx.lineTo(toSX(span), hy); ctx.stroke();
            if (blkW >= 20 && isMain) {
              ctx.strokeStyle = nightTheme ? "rgba(245,193,93,0.28)" : "rgba(235,210,150,0.45)";
              ctx.lineWidth = 1.1; ctx.setLineDash([blkW * 0.14, blkW * 0.14]);
              ctx.beginPath(); ctx.moveTo(toSX(-span), hy); ctx.lineTo(toSX(span), hy); ctx.stroke();
              ctx.setLineDash([]);
            }
          }
        }

        // Streetlights along powered roads (when player powers districts!)
        if (blkW >= 18) {
          for (const b of blocks.values()) {
            if (!b.powered) continue;
            const sx = toSX(b.gx + 0.5), sy = toSY(b.gy + 0.5);
            if (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) continue;
            ctx.fillStyle = nightTheme ? "rgba(255,208,110,0.22)" : "rgba(255,220,140,0.12)";
            ctx.beginPath(); ctx.arc(sx, sy, Math.max(4, blkW * 0.22), 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#fde68a";
            ctx.beginPath(); ctx.arc(sx, sy, Math.max(1.3, blkW * 0.035), 0, Math.PI * 2); ctx.fill();
          }
        }

        // Cracked Asphalt Fissures (in unpowered/unrepaired zones)
        if (blkW >= 24) {
          ctx.strokeStyle = nightTheme ? "rgba(75,58,42,0.72)" : "rgba(38,30,24,0.68)";
          ctx.lineWidth = 1.2;
          for (const cr of roadCracks) {
            const nearKey = `${Math.round(cr.gx)},${Math.round(cr.gy)}`;
            if (layout.poweredSet.has(nearKey)) continue; // Repaired when powered/rebuilt!
            const sx = toSX(cr.gx), sy = toSY(cr.gy);
            if (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) continue;
            const L = cr.len * blkW;
            ctx.beginPath();
            ctx.moveTo(sx - L * 0.4, sy - L * 0.2);
            ctx.lineTo(sx, sy + L * 0.1);
            ctx.lineTo(sx + L * 0.45, sy - L * 0.15);
            ctx.stroke();
          }

          // Abandoned Rusted 2026 Car Wrecks on ruined roads
          for (const wr of wrecks) {
            const nearKey = `${Math.round(wr.gx)},${Math.round(wr.gy)}`;
            if (layout.poweredSet.has(nearKey)) continue;
            const sx = toSX(wr.gx), sy = toSY(wr.gy);
            if (sx < -15 || sx > W + 15 || sy < -15 || sy > H + 15) continue;
            const cw = Math.max(3, blkW * 0.075), ch = cw * 0.52;
            ctx.save(); ctx.translate(sx, sy); ctx.rotate(wr.ang);
            ctx.fillStyle = "#5c3b28";
            ctx.fillRect(-cw * 0.5, -ch * 0.5, cw, ch);
            ctx.fillStyle = "#2b1d15";
            ctx.fillRect(-cw * 0.2, -ch * 0.36, cw * 0.42, ch * 0.72);
            ctx.restore();
          }

          // Fortified Barricades / Checkpoints
          for (const bc of barricades) {
            const sx = toSX(bc.gx), sy = toSY(bc.gy);
            if (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) continue;
            const bw = blkW * 0.24, bh = Math.max(3, blkW * 0.07);
            ctx.save(); ctx.translate(sx, sy);
            if (!bc.horiz) ctx.rotate(Math.PI * 0.5);
            ctx.fillStyle = "#d97706";
            ctx.fillRect(-bw * 0.5, -bh * 0.5, bw, bh);
            ctx.fillStyle = "#1e293b";
            ctx.fillRect(-bw * 0.25, -bh * 0.5, bw * 0.22, bh);
            ctx.fillRect(bw * 0.15, -bh * 0.5, bw * 0.18, bh);
            // Blinking checkpoint light
            if (Math.sin(now * 0.006 + bc.gx) > 0) {
              ctx.fillStyle = "#fbbf24";
              ctx.beginPath(); ctx.arc(bw * 0.48, 0, Math.max(1.8, blkW * 0.03), 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
          }
        }
        ctx.restore();
      }

      // 4. 2.5D EXTRUDED POST-APOCALYPTIC BUILDINGS & PLAYER MEGASTRUCTURES (visible from z >= 11.8!)
      if (blkW >= 8) {
        const innerPad = blkW * 0.76;
        const tSec = now * 0.001;

        for (const b of blocks.values()) {
          const sx = toSX(b.gx), sy = toSY(b.gy);
          if (sx + blkW < -20 || sx - blkW > W + 20 || sy + blkH < -20 || sy - blkH > H + 20) continue;
          const x0 = sx - innerPad * 0.5, y0 = sy - innerPad * 0.5;

          // Parcel ground pad (transforms green/clean when hydrated or rebuilt!)
          if (b.type === "flooded_ruin") {
            ctx.fillStyle = "rgba(12,56,78,0.75)";
          } else if (b.builtByPlayer && b.type !== "cleared") {
            ctx.fillStyle = b.type === "farm" || b.type === "water" ? "rgba(24,78,56,0.88)" : "rgba(32,50,64,0.88)";
          } else if (b.type === "cleared") {
            ctx.fillStyle = "rgba(42,56,64,0.82)";
          } else if (b.hydrated) {
            ctx.fillStyle = "rgba(34,62,48,0.78)";
          } else {
            ctx.fillStyle = nightTheme ? "rgba(27,31,35,0.82)" : "rgba(84,74,62,0.78)";
          }
          ctx.fillRect(x0, y0, innerPad, innerPad);

          if (b.type === "citadel") {
            // 🏛️ CENTRAL CONTINUITY CITADEL (Fortified Octagon + Rotating Radar)
            const r = innerPad * 0.44;
            ctx.fillStyle = "rgba(2,8,16,0.6)";
            ctx.beginPath(); ctx.arc(sx + 4, sy + 5, r, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#1e3a4c";
            ctx.strokeStyle = "#6be4dc";
            ctx.lineWidth = 2;
            ctx.beginPath();
            for (let k = 0; k < 8; k++) {
              const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
              const px = sx + Math.cos(a) * r, py = sy + Math.sin(a) * r;
              if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            }
            ctx.closePath(); ctx.fill(); ctx.stroke();
            // Glowing core & radar sweep
            ctx.fillStyle = "#4ade80";
            ctx.beginPath(); ctx.arc(sx, sy, r * 0.34, 0, Math.PI * 2); ctx.fill();
            const sweep = tSec * 1.4;
            ctx.strokeStyle = "rgba(107,228,220,0.85)";
            ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(sweep) * r * 0.9, sy + Math.sin(sweep) * r * 0.9); ctx.stroke();

          } else if (b.type === "water") {
            // 💧 PLAYER-BUILT DEEP QANAT & WATER CONDENSER
            const r = innerPad * 0.40;
            ctx.fillStyle = "#153042"; ctx.fillRect(x0 + 3, y0 + 3, innerPad - 6, innerPad - 6);
            ctx.fillStyle = "#0ea5e9";
            ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#38bdf8";
            ctx.beginPath(); ctx.arc(sx, sy, r * 0.68, 0, Math.PI * 2); ctx.fill();
            // Animated concentric water ripple
            const rip = ((tSec * 0.65) % 1);
            ctx.strokeStyle = `rgba(224,242,254,${(1 - rip).toFixed(2)})`;
            ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.arc(sx, sy, r * (0.25 + rip * 0.72), 0, Math.PI * 2); ctx.stroke();

          } else if (b.type === "power") {
            // ⚡ PLAYER-BUILT 18KM GEOTHERMAL DEEP-WELL REACTOR
            const ext = Math.max(3, blkW * 0.11);
            const { rx, ry } = drawBox25D(sx - innerPad * 0.36, sy - innerPad * 0.36, innerPad * 0.72, innerPad * 0.72, ext, "#2a3542", "#131b24", "#f5c15d");
            const pulse = 0.68 + 0.32 * Math.sin(tSec * 4.2 + b.gx);
            ctx.fillStyle = `rgba(251,191,36,${pulse.toFixed(2)})`;
            ctx.beginPath(); ctx.arc(rx + innerPad * 0.36, ry + innerPad * 0.36, innerPad * 0.22, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#fffbeb";
            ctx.beginPath(); ctx.arc(rx + innerPad * 0.36, ry + innerPad * 0.36, innerPad * 0.10, 0, Math.PI * 2); ctx.fill();
            // Cooling tower steam ring
            if (blkW >= 22) {
              ctx.fillStyle = "rgba(226,240,255,0.28)";
              ctx.beginPath(); ctx.arc(rx + innerPad * 0.14, ry + innerPad * 0.16 - ((tSec * 8) % 8), innerPad * 0.11, 0, Math.PI * 2); ctx.fill();
            }

          } else if (b.type === "housing") {
            // 🏘️ PLAYER-BUILT REBUILT 2226 ECO-ARCOLOGY APARTMENTS
            const ext = Math.max(4, blkW * 0.14);
            const w1 = innerPad * 0.38, h1 = innerPad * 0.78;
            const p1 = drawBox25D(x0 + innerPad * 0.08, y0 + innerPad * 0.12, w1, h1, ext, "#365063", "#1b2c38", "#86efac");
            const p2 = drawBox25D(x0 + innerPad * 0.54, y0 + innerPad * 0.18, w1, h1 * 0.86, ext * 0.8, "#3e5c6e", "#1e303d", "#6be4dc");
            // Rooftop sky-gardens & glowing warm residential windows
            ctx.fillStyle = "#22c55e";
            ctx.fillRect(p1.rx + 2, p1.ry + 2, w1 - 4, h1 * 0.32);
            ctx.fillStyle = "#fde68a";
            ctx.fillRect(p1.rx + 3, p1.ry + h1 * 0.45, w1 - 6, Math.max(2, h1 * 0.12));
            ctx.fillRect(p2.rx + 3, p2.ry + h1 * 0.35, w1 - 6, Math.max(2, h1 * 0.12));

          } else if (b.type === "farm") {
            // 🌿 PLAYER-BUILT VERTICAL HYDROPONIC GLASS DOMES
            const r = innerPad * 0.25;
            for (const [ox, oy] of [[-0.19, -0.15], [0.19, -0.15], [0, 0.20]]) {
              const dx = sx + ox * innerPad, dy = sy + oy * innerPad;
              ctx.fillStyle = "rgba(2,10,8,0.45)";
              ctx.beginPath(); ctx.arc(dx + 2, dy + 3, r, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = "#15803d";
              ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill();
              ctx.fillStyle = "#4ade80";
              ctx.beginPath(); ctx.arc(dx - r * 0.15, dy - r * 0.15, r * 0.56, 0, Math.PI * 2); ctx.fill();
              ctx.strokeStyle = "rgba(187,247,208,0.85)"; ctx.lineWidth = 1;
              ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.stroke();
            }

          } else if (b.type === "defense") {
            // 🛡️ PLAYER-BUILT FARADAY SHIELD TOWER
            const ext = Math.max(5, blkW * 0.16);
            drawBox25D(sx - innerPad * 0.26, sy - innerPad * 0.26, innerPad * 0.52, innerPad * 0.52, ext, "#1e3a48", "#0d1f2a", "#6be4dc");
            const wave = (tSec * 0.55) % 1;
            ctx.strokeStyle = `rgba(107,228,220,${((1 - wave) * 0.72).toFixed(2)})`;
            ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.arc(sx, sy, innerPad * (0.28 + wave * 1.1), 0, Math.PI * 2); ctx.stroke();

          } else if (b.type === "depot") {
            // 🚚 PLAYER-BUILT LOGISTICS & ROAD REPAIR DEPOT
            const ext = Math.max(3, blkW * 0.09);
            drawBox25D(x0 + innerPad * 0.08, y0 + innerPad * 0.10, innerPad * 0.84, innerPad * 0.42, ext, "#4a3a28", "#261e16", "#fb923c");
            // Amber loading bay stripes
            ctx.fillStyle = "rgba(251,146,60,0.28)";
            ctx.fillRect(x0 + innerPad * 0.12, y0 + innerPad * 0.58, innerPad * 0.76, innerPad * 0.30);
            ctx.strokeStyle = "#fb923c"; ctx.lineWidth = 1;
            ctx.strokeRect(x0 + innerPad * 0.12, y0 + innerPad * 0.58, innerPad * 0.76, innerPad * 0.30);

          } else if (b.type === "cleared") {
            // 🧹 CLEARED LOT READY FOR CONSTRUCTION
            ctx.strokeStyle = "rgba(74,222,128,0.45)";
            ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
            ctx.strokeRect(x0 + 3, y0 + 3, innerPad - 6, innerPad - 6);
            ctx.setLineDash([]);

          } else if (b.type === "camp") {
            // ⛺ EMERGENCY REFUGEE & MEDICAL TRIAGE CAMP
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
            // Flickering campfire barrel
            if (blkW >= 18) {
              const fl = 0.65 + 0.35 * Math.sin(tSec * 11 + b.gx * 3 + b.gy);
              ctx.fillStyle = `rgba(251,146,60,${fl.toFixed(2)})`;
              ctx.beginPath(); ctx.arc(sx, sy, Math.max(2, blkW * 0.045), 0, Math.PI * 2); ctx.fill();
            }

          } else if (b.type === "rubble") {
            // 🕳️ CRATER & COLLAPSED RUBBLE FIELD
            const rb = b.subBuildings[0];
            if (rb) {
              const cx = sx + rb.ox * innerPad, cy = sy + rb.oy * innerPad, cr = rb.craterR * innerPad;
              ctx.fillStyle = "rgba(10,8,8,0.72)";
              ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill();
              ctx.strokeStyle = "rgba(110,85,62,0.55)"; ctx.lineWidth = 1;
              ctx.beginPath(); ctx.arc(cx, cy, cr * 1.12, 0, Math.PI * 2); ctx.stroke();
              ctx.fillStyle = "#57534e";
              for (const ch of rb.chunks) {
                const cs = ch.s * innerPad;
                ctx.fillRect(sx + ch.x * innerPad, sy + ch.y * innerPad, cs, cs * 0.78);
              }
            }

          } else if (b.type === "old_infra") {
            // ☀️ DAMAGED 2026 SOLAR / WATER INFRASTRUCTURE
            ctx.fillStyle = "#1e3a5f";
            const sw = innerPad * 0.34, sh = innerPad * 0.16;
            for (let r = 0; r < 3; r++) {
              ctx.fillRect(x0 + innerPad * 0.10, y0 + innerPad * (0.14 + r * 0.26), sw, sh);
              ctx.fillRect(x0 + innerPad * 0.54, y0 + innerPad * (0.14 + r * 0.26), sw, sh);
            }
            ctx.strokeStyle = "rgba(125,211,252,0.4)"; ctx.lineWidth = 0.8;
            ctx.strokeRect(x0 + 4, y0 + 4, innerPad - 8, innerPad - 8);

          } else {
            // 🏚️ RUINED 2026 SKYSCRAPERS / SURVIVING BRUTALIST BUNKERS / FLOODED RUINS
            const isBunker = b.type === "bunker";
            const isFlooded = b.type === "flooded_ruin";
            for (const sb of b.subBuildings) {
              const sw = sb.w * innerPad, sh = sb.h * innerPad;
              const bx = sx + sb.ox * innerPad - sw * 0.5;
              const by = sy + sb.oy * innerPad - sh * 0.5;
              const ext = Math.max(1.5, sb.elev * blkW * 0.13);

              const topCol = isFlooded ? "#263c47"
                : isBunker ? (b.powered ? "#495866" : "#3a424b")
                : (nightTheme ? "#353332" : "#615951");
              const sideCol = isFlooded ? "#14242d" : (isBunker ? "#1e262e" : "#1c1917");
              const edgeCol = isBunker && b.powered ? "rgba(253,224,71,0.45)" : "rgba(148,163,184,0.22)";

              const { rx, ry } = drawBox25D(bx, by, sw, sh, ext, topCol, sideCol, edgeCol);

              // Hollow collapsed roof pit for ruined 2026 towers!
              if (sb.damaged && blkW >= 18) {
                ctx.fillStyle = isFlooded ? "rgba(8,36,54,0.85)" : "rgba(12,10,10,0.82)";
                ctx.fillRect(rx + sw * 0.18, ry + sh * 0.18, sw * 0.64, sh * 0.64);
                // Cracked roof corner line
                ctx.strokeStyle = "rgba(120,113,108,0.5)"; ctx.lineWidth = 0.8;
                ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx + sw * 0.45, ry + sh * 0.5); ctx.stroke();
              }
              // Warm lit windows on powered bunkers!
              if (isBunker && b.powered && blkW >= 22) {
                ctx.fillStyle = "rgba(253,224,71,0.82)";
                ctx.fillRect(rx + sw * 0.2, ry + sh * 0.28, sw * 0.6, Math.max(1.6, sh * 0.14));
                ctx.fillRect(rx + sw * 0.2, ry + sh * 0.58, sw * 0.45, Math.max(1.6, sh * 0.14));
              }
              // Blinking red emergency hazard LED on damaged ruins
              if (sb.hasHazard && !b.powered && blkW >= 22 && Math.sin(tSec * 4.5 + sb.litSeed * 15) > 0.35) {
                ctx.fillStyle = "#f45d5d";
                ctx.beginPath(); ctx.arc(rx + sw * 0.82, ry + sh * 0.18, Math.max(1.4, blkW * 0.028), 0, Math.PI * 2); ctx.fill();
              }
            }
          }
        }
      }

      // 5. ANIMATED 2226 POST-APOCALYPTIC VEHICLES ON THE STREET NETWORK (z >= 12.6!)
      if (blkW >= 14) {
        const vehLen = Math.max(4.5, Math.min(26, blkW * 0.15));
        const vehW = vehLen * 0.48;
        const laneOff = Math.max(1.5, blkW * 0.048);

        for (const v of vehicles) {
          // Advance vehicle along street grid
          const prevGx = v.gx, prevGy = v.gy;
          v.gx += v.vx * v.spd * dt;
          v.gy += v.vy * v.spd * dt;

          // Check intersection crossing (half-integer points)
          const crossX = v.vx !== 0 && Math.floor(prevGx - 0.5) !== Math.floor(v.gx - 0.5);
          const crossY = v.vy !== 0 && Math.floor(prevGy - 0.5) !== Math.floor(v.gy - 0.5);
          if (crossX || crossY) {
            const ix = Math.round(v.gx - 0.5) + 0.5;
            const iy = Math.round(v.gy - 0.5) + 0.5;
            const outOfBounds = Math.hypot(ix, iy) > roadMax - 0.1;
            if (outOfBounds) {
              // U-turn cleanly at perimeter gate
              v.vx = -v.vx; v.vy = -v.vy;
              v.gx = Math.max(-roadMax + 0.5, Math.min(roadMax - 0.5, v.gx));
              v.gy = Math.max(-roadMax + 0.5, Math.min(roadMax - 0.5, v.gy));
            } else if (Math.sin(now * 0.001 + v.phase * 17) > 0.52) {
              // Smooth 90° turn onto cross-street
              v.gx = ix; v.gy = iy;
              const turnDir = Math.sin(v.phase * 31 + ix * 7) > 0 ? 1 : -1;
              const nvx = -v.vy * turnDir, nvy = v.vx * turnDir;
              v.vx = nvx; v.vy = nvy;
            }
          }

          // Render vehicle with right-hand lane offset & headlights!
          const sx = toSX(v.gx) + (v.vy > 0 ? laneOff : (v.vy < 0 ? -laneOff : 0));
          const sy = toSY(v.gy) + (v.vx > 0 ? laneOff : (v.vx < 0 ? -laneOff : 0));
          if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) continue;

          const ang = Math.atan2(-v.vy, v.vx); // canvas Y is inverted!
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(ang);

          // Headlight glow cone cutting through the twilight dust!
          if (nightTheme || blkW >= 26) {
            const hlLen = vehLen * (v.kind === "convoy" ? 2.4 : 1.8);
            const hlGrad = ctx.createLinearGradient(vehLen * 0.45, 0, vehLen * 0.45 + hlLen, 0);
            hlGrad.addColorStop(0, v.kind === "tanker" ? "rgba(186,230,253,0.52)" : "rgba(255,244,195,0.56)");
            hlGrad.addColorStop(1, "rgba(255,244,195,0)");
            ctx.fillStyle = hlGrad;
            ctx.beginPath();
            ctx.moveTo(vehLen * 0.45, -vehW * 0.35);
            ctx.lineTo(vehLen * 0.45 + hlLen, -vehW * 1.15);
            ctx.lineTo(vehLen * 0.45 + hlLen, +vehW * 1.15);
            ctx.lineTo(vehLen * 0.45, +vehW * 0.35);
            ctx.closePath();
            ctx.fill();
          }

          // Chassis by vehicle type
          if (v.kind === "convoy") {
            ctx.fillStyle = "#475569";
            ctx.fillRect(-vehLen * 0.65, -vehW * 0.52, vehLen * 0.78, vehW * 1.04); // Cargo trailer
            ctx.fillStyle = "#d97706";
            ctx.fillRect(vehLen * 0.18, -vehW * 0.46, vehLen * 0.38, vehW * 0.92); // Armored cab
          } else if (v.kind === "tanker") {
            ctx.fillStyle = "#0284c7";
            ctx.fillRect(-vehLen * 0.58, -vehW * 0.46, vehLen * 0.76, vehW * 0.92);
            ctx.fillStyle = "#bae6fd";
            ctx.fillRect(-vehLen * 0.48, -vehW * 0.22, vehLen * 0.52, vehW * 0.44);
            ctx.fillStyle = "#334155";
            ctx.fillRect(vehLen * 0.20, -vehW * 0.42, vehLen * 0.32, vehW * 0.84);
          } else if (v.kind === "medic") {
            ctx.fillStyle = "#e2e8f0";
            ctx.fillRect(-vehLen * 0.44, -vehW * 0.48, vehLen * 0.88, vehW * 0.96);
            // Flashing red/blue emergency siren!
            const siren = Math.sin(now * 0.018 + v.phase) > 0;
            ctx.fillStyle = siren ? "#ef4444" : "#3b82f6";
            ctx.beginPath(); ctx.arc(0, 0, Math.max(1.8, vehW * 0.45), 0, Math.PI * 2); ctx.fill();
          } else {
            // Fast wasteland patrol buggy
            ctx.fillStyle = "#a16207";
            ctx.fillRect(-vehLen * 0.36, -vehW * 0.42, vehLen * 0.72, vehW * 0.84);
            ctx.fillStyle = "#1e293b";
            ctx.fillRect(-vehLen * 0.1, -vehW * 0.28, vehLen * 0.28, vehW * 0.56);
          }

          // Red brake/taillights
          ctx.fillStyle = "#ef4444";
          ctx.fillRect(-vehLen * 0.60, -vehW * 0.38, Math.max(1.2, vehLen * 0.1), vehW * 0.22);
          ctx.fillRect(-vehLen * 0.60, +vehW * 0.16, Math.max(1.2, vehLen * 0.1), vehW * 0.22);
          ctx.restore();
        }
      }

      // 6. RISING POST-APOCALYPTIC SMOKE PLUMES FROM UN-REPAIRED RUINS
      if (blkW >= 6) {
        const tSec = now * 0.001;
        for (const sb of layout.smokeSources) {
          if (sb.builtByPlayer || sb.powered) continue; // Smoke clears as player rebuilds!
          const sx = toSX(sb.gx), sy = toSY(sb.gy);
          if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;
          const u = (tSec * 0.22 + sb.smokePhase) % 1;
          const driftX = u * Math.max(14, blkW * 0.75);
          const driftY = -u * Math.max(16, blkW * 0.85);
          const r = Math.max(4, blkW * (0.18 + u * 0.34));
          ctx.fillStyle = `rgba(38,34,34,${((1 - u) * 0.34).toFixed(2)})`;
          ctx.beginPath(); ctx.arc(sx + driftX, sy + driftY, r, 0, Math.PI * 2); ctx.fill();
        }
      }

      // 7. CONSTRUCTION BURST FX SHOCKWAVES
      for (let i = layout.fxBursts.length - 1; i >= 0; i--) {
        const fx = layout.fxBursts[i];
        const u = (now - fx.t0) / 1100;
        if (u >= 1) { layout.fxBursts.splice(i, 1); continue; }
        const sx = toSX(fx.gx), sy = toSY(fx.gy);
        ctx.save();
        ctx.strokeStyle = fx.col;
        ctx.globalAlpha = 1 - u;
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(sx, sy, blkW * (0.4 + u * 2.4), 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }

      // 8. LIVE INTERACTIVE BUILD BLUEPRINT GHOST UNDER CURSOR!
      if (activeTool !== "pan" && hoverScreen && focusedCity && focusedCity.id === city.id && blkW >= 12) {
        const [mdx, mdy] = screenDeltaToMapDelta(hoverScreen.x - W * 0.5, hoverScreen.y - H * 0.5);
        const hLng = tile2lon(cxTile + mdx / ts, zInt);
        const hLat = tile2lat(cyTile + mdy / ts, zInt);
        const gx = Math.round((hLng - city.lng) / stepLng);
        const gy = Math.round((hLat - city.lat) / stepLat);
        const blk = blocks.get(`${gx},${gy}`);
        if (blk && blk.type !== "citadel") {
          const sx = toSX(gx), sy = toSY(gy);
          const def = BUILD_DEFS[activeTool];
          const canAfford = def.cost <= 0 || state.sb >= def.cost;
          const validClear = activeTool !== "clear" || (blk.type === "ruin" || blk.type === "rubble" || blk.type === "flooded_ruin");
          const ok = canAfford && validClear;
          ctx.save();
          if (def.aura > 0) {
            ctx.strokeStyle = ok ? "rgba(107,228,220,0.65)" : "rgba(244,93,93,0.65)";
            ctx.lineWidth = 1.6; ctx.setLineDash([6, 4]);
            ctx.beginPath(); ctx.arc(sx, sy, def.aura * blkW, 0, Math.PI * 2); ctx.stroke();
            ctx.setLineDash([]);
          }
          ctx.fillStyle = ok ? "rgba(74,222,128,0.30)" : "rgba(244,93,93,0.34)";
          ctx.strokeStyle = ok ? "#4ade80" : "#f45d5d";
          ctx.lineWidth = 2.2;
          ctx.fillRect(sx - blkW * 0.42, sy - blkH * 0.42, blkW * 0.84, blkH * 0.84);
          ctx.strokeRect(sx - blkW * 0.42, sy - blkH * 0.42, blkW * 0.84, blkH * 0.84);
          ctx.font = `${Math.max(13, Math.min(26, blkW * 0.42))}px sans-serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(def.icon, sx, sy);
          ctx.restore();
        }
      }
    }

    // ===================== CITY UI & BUILD BAR SYNC =====================
    function syncCityUi() {
      if (!focusedCity) focusedCity = findNearestCityOnPlate(cLng, cLat, activeBlockId);
      const layout = focusedCity ? getOrBuildCity(focusedCity) : null;
      const pct = layout ? layout.recoveryPct : 18;

      const zInt = Math.round(cZoom);
      const scaleTxt = zInt >= 16 ? "خیابان‌ها، ساختمان‌ها و کاروان‌ها"
        : zInt >= 13 ? "بافت شهری ۲۲۲۶"
        : zInt >= 10 ? "منطقه و بزرگراه‌ها"
        : "قطعهٔ جداشدهٔ ۲۲۲۶";

      const prof = activeCountry ? callbacks.getProfile(activeCountry) : { name: BLOCKS[activeBlockId]?.label || "قطعه ۲۲۲۶" };
      const titleEl = document.getElementById("cityChipTitle");
      if (titleEl) titleEl.textContent = `🏝️ ${focusedCity ? focusedCity.name : prof.name} — ${scaleTxt}`;
      const zvEl = document.getElementById("cityZoomVal");
      if (zvEl) zvEl.textContent = `زوم ${cZoom.toFixed(1)}/18`;

      const badgeEl = document.getElementById("cityCrisisBadge");
      let statusLabel = "🚨 بحرانی", cls = "crit";
      if (pct >= 85) { statusLabel = "✨ آباد و پایدار"; cls = "good"; }
      else if (pct >= 58) { statusLabel = "🛠️ در حال بازسازی"; cls = "mid"; }
      else if (pct >= 34) { statusLabel = "⚠️ اضطراری"; cls = "warn"; }
      if (badgeEl) {
        badgeEl.className = `crisis-pill ${cls}`;
        badgeEl.textContent = `${statusLabel} (${fa(pct)}٪)`;
      }

      const barEl = document.getElementById("cityBuildBar");
      const toggleBtn = document.getElementById("cityBuildToggle");
      const showBar = state.cityMode && buildBarOpen && cZoom >= 10.2;
      if (barEl) barEl.classList.toggle("hidden", !showBar);
      if (toggleBtn) toggleBtn.classList.toggle("on", showBar);

      if (focusedCity && layout) {
        const bn = document.getElementById("buildCityName");
        const br = document.getElementById("buildRecoveryTxt");
        const bp = document.getElementById("buildProgFill");
        if (bn) bn.textContent = `${focusedCity.name}${focusedCity.flooded ? " (دیوارآبی 🌊)" : ""}`;
        if (br) br.textContent = `آبادانی ${fa(pct)}٪ · ${statusLabel}`;
        if (bp) bp.style.width = `${pct}%`;
      }
    }

    // Place / Clear building on a city block
    function applyToolAtScreen(screenX, screenY) {
      if (!focusedCity) return false;
      const layout = getOrBuildCity(focusedCity);
      const zInt = Math.max(5, Math.min(18, Math.floor(cZoom)));
      const ts = TILE_SIZE * Math.pow(2, cZoom - zInt);
      const cxTile = lon2tile(cLng, zInt);
      const cyTile = lat2tile(cLat, zInt);
      const [mdx, mdy] = screenDeltaToMapDelta(screenX - W * 0.5, screenY - H * 0.5);
      const tapLng = tile2lon(cxTile + mdx / ts, zInt);
      const tapLat = tile2lat(cyTile + mdy / ts, zInt);

      const gx = Math.round((tapLng - layout.city.lng) / layout.stepLng);
      const gy = Math.round((tapLat - layout.city.lat) / layout.stepLat);
      const blk = layout.blocks.get(`${gx},${gy}`);
      if (!blk) return false;

      if (activeTool === "pan") {
        const names = {
          citadel: "🏛️ گره تداوم (مرکز فرماندهی شهر)",
          ruin: "🏚️ برج ویران‌شدهٔ ۲۰۲۶ — با «پاکسازی» یا انتخاب سازه بازسازی کن!",
          rubble: "🕳️ گودال و آوار بحران — آماده پاکسازی (+۵ SB) یا ساخت‌وساز",
          flooded_ruin: "🌊 محلهٔ غرق‌شده در پس‌لرزه — آماده بازسازی یا قنات",
          camp: "⛺ اردوگاه اضطراری پناهندگان — با ساخت مسکن و قنات نجاتشان بده",
          bunker: blk.powered ? "🏢 بلوک بتنی روشن‌شده (دارای برق ژئوترمال)" : "🏢 بلوک بتنی خاموش — نزدیکش نیروگاه ژئوترمال بساز!",
          cleared: "📐 زمین پاکسازی‌شده — آماده ساخت‌وساز ۲۲۲۶"
        };
        const msg = BUILD_DEFS[blk.type]
          ? `${BUILD_DEFS[blk.type].icon} ${BUILD_DEFS[blk.type].name} (فعال و در حال آبادانی)`
          : (names[blk.type] || "قطعهٔ شهری ۲۲۲۶");
        callbacks.toast?.(msg);
        return true;
      }

      if (blk.type === "citadel") {
        callbacks.toast?.("🏛️ مرکز فرماندهی شهر قابل جایگزینی نیست!");
        return true;
      }

      const def = BUILD_DEFS[activeTool];
      if (!def) return false;

      if (activeTool === "clear") {
        if (blk.type !== "ruin" && blk.type !== "rubble" && blk.type !== "flooded_ruin") {
          callbacks.toast?.("این بلوک ویرانه نیست؛ روی بلوک‌های ویران یا آوار کلیک کن.");
          return true;
        }
        blk.type = "cleared";
        blk.builtByPlayer = true;
        state.sb = Math.min(250, state.sb + 5);
        layout.fxBursts.push({ gx, gy, col: "#4ade80", t0: performance.now() });
        (state.cityBuilds[layout.city.id] = state.cityBuilds[layout.city.id] || {})[blk.key] = "cleared";
        persistBuilds();
        recomputeCityMetrics(layout);
        callbacks.syncHud?.();
        syncCityUi();
        callbacks.toast?.("🧹 آوار پاکسازی شد! +۵ بودجه (SB) از ضایعات فلزی بازیابی شد.");
        return true;
      }

      if (state.sb < def.cost) {
        callbacks.toast?.(`بودجه کافی نداری! نیاز به ${fa(def.cost)} 🏛️ (می‌توانی با «🧹 پاکسازی» از ویرانه‌ها بودجه جمع کنی)`);
        return true;
      }

      state.sb -= def.cost;
      blk.type = activeTool;
      blk.builtByPlayer = true;
      blk.builtAt = performance.now();

      // Immediate resource & recovery bonuses!
      if (activeTool === "water") {
        state.aqua = Math.min(180, state.aqua + 14);
        layout.spawnVehicle("tanker");
      } else if (activeTool === "power") {
        state.energy = Math.min(180, state.energy + 16);
      } else if (activeTool === "housing") {
        state.cohesion = Math.min(100, state.cohesion + 8);
      } else if (activeTool === "farm") {
        state.aqua = Math.min(180, state.aqua + 6);
        state.cohesion = Math.min(100, state.cohesion + 5);
      } else if (activeTool === "defense") {
        state.compute = Math.min(99, state.compute + 4);
        state.cohesion = Math.min(100, state.cohesion + 6);
      } else if (activeTool === "depot") {
        state.sb = Math.min(250, state.sb + 4);
        layout.spawnVehicle("convoy");
        layout.spawnVehicle("convoy");
      }

      layout.fxBursts.push({ gx, gy, col: def.col, t0: performance.now() });
      (state.cityBuilds[layout.city.id] = state.cityBuilds[layout.city.id] || {})[blk.key] = activeTool;
      persistBuilds();
      recomputeCityMetrics(layout);
      callbacks.syncHud?.();
      syncCityUi();
      callbacks.toast?.(`${def.icon} «${def.name}» در ${layout.city.name} ساخته شد! (آبادانی: ${fa(layout.recoveryPct)}٪)`);
      return true;
    }

    // ===================== MAIN 60 FPS PROCEDURAL 2226 RENDERER =====================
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

        const zInt = Math.max(5, Math.min(18, Math.floor(cZoom)));
        const scaleFactor = Math.pow(2, cZoom - zInt);
        const ts = TILE_SIZE * scaleFactor;
        const cxTile = lon2tile(cLng, zInt);
        const cyTile = lat2tile(cLat, zInt);
        const viewRot = getViewRotRad();
        const tSec = now * 0.001;

        // 1. DEEP 2226 ABYSSAL OCEAN BACKGROUND + SUBTLE TECTONIC CURRENTS
        const ocGrad = ctx.createRadialGradient(W * 0.35, H * 0.30, Math.min(W, H) * 0.08, W * 0.5, H * 0.5, Math.max(W, H) * 0.88);
        if (nightTheme) {
          ocGrad.addColorStop(0, "#0c3c5c");
          ocGrad.addColorStop(0.55, "#061f38");
          ocGrad.addColorStop(1, "#020c1a");
        } else {
          ocGrad.addColorStop(0, "#1d5d85");
          ocGrad.addColorStop(0.55, "#103a5e");
          ocGrad.addColorStop(1, "#071f36");
        }
        ctx.fillStyle = ocGrad;
        ctx.fillRect(0, 0, W, H);

        // Subtle animated deep-ocean tactical lat/lng grid lines
        ctx.save();
        ctx.strokeStyle = "rgba(107,228,220,0.06)";
        ctx.lineWidth = 1;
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

        // 2. NEIGHBORING SEPARATED PLATES IN EXACT 2226 DRIFTED POSITIONS!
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
              ctx.strokeStyle = "rgba(145,215,215,0.34)";
              ctx.lineWidth = 0.85;
              ctx.stroke(pPath);
            }
          }
        }

        // 3. EXACT DISSOLVED TECTONIC PLATE MASK + GLOWING CONTINENTAL RIFT COASTLINE
        const plateCountries = countriesByPlate[activeBlockId] || [];
        let maskRings = (PLATE_MASKS && PLATE_MASKS[activeBlockId]) ? PLATE_MASKS[activeBlockId] : null;
        if (!maskRings || !maskRings.length) {
          maskRings = [];
          for (const c of plateCountries) for (const r of c.r) maskRings.push(r);
        }
        const platePath = buildRingsPath(maskRings, zInt, cxTile, cyTile, ts, false);

        // Submerged shallow shelf + glowing rift edge
        ctx.save();
        ctx.lineJoin = "round";
        ctx.strokeStyle = "rgba(38,168,195,0.22)";
        ctx.lineWidth = Math.min(26, Math.max(8, 10 * (cZoom / 6)));
        ctx.stroke(platePath);
        ctx.strokeStyle = "rgba(107,228,220,0.62)";
        ctx.lineWidth = 1.9;
        ctx.stroke(platePath);
        ctx.restore();

        // 4. STRICT CLIP TO THE ACTIVE SEPARATED TECTONIC PLATE!
        ctx.save();
        ctx.clip(platePath);

        const pal = BIOME_PALETTES[activeBlockId] || BIOME_PALETTES.middle_east;
        const terrain = getPlateTerrain(activeBlockId);

        // 4a. Base 2226 Biome Surface (darkened subtly in tactical night, warm dusty ochre in daylight!)
        ctx.fillStyle = nightTheme ? pal.base : pal.patchA;
        ctx.fillRect(-W * 0.25, -H * 0.25, W * 1.5, H * 1.5);

        // 4b. Procedural 2226 Biome Patches & Mountain Elevation Contours
        if (cZoom < 14.5) {
          const macroFade = Math.max(0.25, Math.min(1, (14.5 - cZoom) / 3.0));
          ctx.save();
          ctx.globalAlpha = macroFade * (nightTheme ? 0.65 : 0.78);
          for (const p of terrain.patches) {
            const pPath = buildRingsPath([p.verts], zInt, cxTile, cyTile, ts, false);
            ctx.fillStyle = p.kind === "patchA" ? pal.patchA
              : p.kind === "patchB" ? pal.patchB
              : p.kind === "oasis" ? pal.oasis : "#252020";
            ctx.fill(pPath);
          }
          // Mountain ridge topographic contours
          for (const m of terrain.mountains) {
            const oPath = buildRingsPath([m.outer], zInt, cxTile, cyTile, ts, false);
            const iPath = buildRingsPath([m.inner], zInt, cxTile, cyTile, ts, false);
            ctx.fillStyle = pal.mtn;
            ctx.fill(oPath);
            ctx.strokeStyle = "rgba(195,180,155,0.16)";
            ctx.lineWidth = 1.0;
            ctx.stroke(oPath);
            ctx.fillStyle = "rgba(18,16,18,0.42)";
            ctx.fill(iPath);
            ctx.stroke(iPath);
          }
          ctx.restore();

          // 4c. 2226 Tectonic Fault Scars across the separated continent
          ctx.save();
          ctx.lineCap = "round"; ctx.lineJoin = "round";
          for (const fl of terrain.faults) {
            ctx.beginPath();
            for (let i = 0; i < fl.pts.length; i++) {
              const sx = W * 0.5 + (lon2tile(fl.pts[i][0], zInt) - cxTile) * ts;
              const sy = H * 0.5 + (lat2tile(fl.pts[i][1], zInt) - cyTile) * ts;
              if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
            }
            if (fl.glow) {
              ctx.strokeStyle = "rgba(244,93,93,0.28)";
              ctx.lineWidth = Math.max(3, cZoom * 0.5);
              ctx.stroke();
            }
            ctx.strokeStyle = fl.glow ? "rgba(251,146,60,0.68)" : "rgba(20,16,14,0.72)";
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
          ctx.restore();
        }

        // 4d. Country Political Borders & Home/Scanned Highlights (softly fade as you enter street level)
        const borderFade = Math.max(0, Math.min(1, (12.8 - cZoom) / 4.2));
        if (borderFade > 0.03) {
          for (const c of plateCountries) {
            const cPath = buildRingsPath(c.r, zInt, cxTile, cyTile, ts, false);
            const isMine = c.id === state.homeId;
            const isScanned = state.scanned.has(c.id);
            if (isMine) {
              ctx.fillStyle = `rgba(38,148,92,${(0.20 * borderFade).toFixed(2)})`;
              ctx.fill(cPath);
              ctx.strokeStyle = `rgba(134,239,172,${(0.86 * borderFade).toFixed(2)})`;
              ctx.lineWidth = 2.0;
              ctx.stroke(cPath);
            } else if (isScanned) {
              ctx.fillStyle = `rgba(108,63,168,${(0.22 * borderFade).toFixed(2)})`;
              ctx.fill(cPath);
              ctx.strokeStyle = `rgba(216,180,254,${(0.75 * borderFade).toFixed(2)})`;
              ctx.lineWidth = 1.6;
              ctx.stroke(cPath);
            } else {
              ctx.strokeStyle = `rgba(215,235,225,${(0.32 * borderFade).toFixed(2)})`;
              ctx.lineWidth = 1.0;
              ctx.stroke(cPath);
            }
          }
        }

        // 4e. 2226 Inter-City Convoy Highways & Macro Convoy Blips
        if (cZoom < 14.2) {
          ctx.save();
          for (const hw of terrain.highways) {
            ctx.beginPath();
            for (let i = 0; i < hw.pts.length; i++) {
              const sx = W * 0.5 + (lon2tile(hw.pts[i][0], zInt) - cxTile) * ts;
              const sy = H * 0.5 + (lat2tile(hw.pts[i][1], zInt) - cyTile) * ts;
              if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
            }
            ctx.strokeStyle = hw.broken ? "rgba(120,105,92,0.45)" : "rgba(245,193,93,0.42)";
            ctx.lineWidth = Math.max(1.2, (cZoom - 4.5) * 0.35);
            if (hw.broken) ctx.setLineDash([5, 5]);
            ctx.stroke();
            ctx.setLineDash([]);

            // Moving macro armored convoy blip along active highway
            if (!hw.broken && cZoom >= 6.0) {
              const u = (hw.phase + tSec * hw.spd) % 1;
              const fIdx = u * (hw.pts.length - 1);
              const i0 = Math.floor(fIdx), i1 = Math.min(hw.pts.length - 1, i0 + 1), fr = fIdx - i0;
              const mlng = hw.pts[i0][0] + (hw.pts[i1][0] - hw.pts[i0][0]) * fr;
              const mlat = hw.pts[i0][1] + (hw.pts[i1][1] - hw.pts[i0][1]) * fr;
              const msx = W * 0.5 + (lon2tile(mlng, zInt) - cxTile) * ts;
              const msy = H * 0.5 + (lat2tile(mlat, zInt) - cyTile) * ts;
              ctx.fillStyle = "#fde047";
              ctx.beginPath(); ctx.arc(msx, msy, 2.6, 0, Math.PI * 2); ctx.fill();
            }
          }
          ctx.restore();
        }

        // 4f. PROCEDURAL 2226 POST-APOCALYPTIC CITIES (Streets, 2.5D Buildings, Smoke & Vehicles!)
        const plateCities = citiesByPlate[activeBlockId] || [];
        if (cZoom >= 10.2) {
          // Find closest city to screen center to focus UI & build controls on
          let nearest = null, bestD = 1e9;
          for (const ct of plateCities) {
            const d = (ct.lng - cLng) ** 2 + (ct.lat - cLat) ** 2;
            if (d < bestD) { bestD = d; nearest = ct; }
          }
          if (nearest && (!focusedCity || focusedCity.id !== nearest.id)) {
            focusedCity = nearest;
            syncCityUi();
          }
          // Render detailed cities within viewport
          for (const ct of plateCities) {
            const sx = W * 0.5 + (lon2tile(ct.lng, zInt) - cxTile) * ts;
            const sy = H * 0.5 + (lat2tile(ct.lat, zInt) - cyTile) * ts;
            if (sx < -W * 1.1 || sx > W * 2.1 || sy < -H * 1.1 || sy > H * 2.1) continue;
            const layout = getOrBuildCity(ct);
            drawCityDetailed(layout, zInt, cxTile, cyTile, ts, now, dt);
          }
        }

        // 4g. MACRO CITY CRISIS BEACONS & LABELS (at z = 5.3 .. 13.0 — clickable to dive straight into any city!)
        if (cZoom < 13.2) {
          const labelAlpha = Math.max(0, Math.min(1, (13.2 - cZoom) / 1.8));
          ctx.save();
          ctx.globalAlpha = labelAlpha;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";

          for (const ct of plateCities) {
            if (ct.tier === 2 && cZoom < 6.0) continue;
            const sx = W * 0.5 + (lon2tile(ct.lng, zInt) - cxTile) * ts;
            const sy = H * 0.5 + (lat2tile(ct.lat, zInt) - cyTile) * ts;
            if (sx < -60 || sx > W + 60 || sy < -40 || sy > H + 40) continue;

            // Check recovery state (most cities start in critical emergency!)
            const builtCount = state.cityBuilds[ct.id] ? Object.keys(state.cityBuilds[ct.id]).length : 0;
            const isRebuilding = builtCount >= 3;
            const isSafe = builtCount >= 8;
            const beaconCol = isSafe ? "#4ade80" : (isRebuilding ? "#38bdf8" : (ct.flooded ? "#38bdf8" : "#f45d5d"));

            // Pulsing crisis / emergency radar ring
            const pulse = (tSec * 0.75 + (ct.lng * 0.17)) % 1;
            ctx.strokeStyle = beaconCol;
            ctx.globalAlpha = labelAlpha * (1 - pulse) * 0.68;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(sx, sy, (ct.tier === 1 ? 7 : 5) + pulse * (ct.tier === 1 ? 18 : 12), 0, Math.PI * 2);
            ctx.stroke();

            // City fortress node
            ctx.globalAlpha = labelAlpha;
            ctx.fillStyle = "rgba(4,14,24,0.92)";
            ctx.beginPath(); ctx.arc(sx, sy, ct.tier === 1 ? 5.5 : 3.8, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = beaconCol;
            ctx.lineWidth = 1.8;
            ctx.stroke();

            // City name + emergency status tag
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

        // 4h. Subtle 2226 Post-Apocalyptic Atmospheric Dust/Ash Vignette (clears slightly in rebuilt cities!)
        const dustGrad = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.25, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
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

    // ===================== POINTER, PAN, PINCH, WHEEL & CLICK-TO-BUILD =====================
    function screenDeltaToMapDelta(dx, dy) {
      const r = -getViewRotRad();
      const c = Math.cos(r), s = Math.sin(r);
      return [dx * c - dy * s, dx * s + dy * c];
    }

    const pts = new Map();
    let drag = null, pinch = null, ptrMoved = false;

    function zoomAroundScreenPoint(screenX, screenY, newZ) {
      const [mdx, mdy] = screenDeltaToMapDelta(screenX - W * 0.5, screenY - H * 0.5);
      const zInt = Math.max(5, Math.min(18, Math.floor(cZoom)));
      const oldTs = TILE_SIZE * Math.pow(2, cZoom - zInt);
      const oldCx = lon2tile(cLng, zInt);
      const oldCy = lat2tile(cLat, zInt);
      const cursorLng = tile2lon(oldCx + mdx / oldTs, zInt);
      const cursorLat = tile2lat(oldCy + mdy / oldTs, zInt);

      cZoom = Math.min(MAX_CITY_ZOOM, newZ);

      const [nmdx, nmdy] = screenDeltaToMapDelta(screenX - W * 0.5, screenY - H * 0.5);
      const nzInt = Math.max(5, Math.min(18, Math.floor(cZoom)));
      const newTs = TILE_SIZE * Math.pow(2, cZoom - nzInt);
      cLng = tile2lon(lon2tile(cursorLng, nzInt) - nmdx / newTs, nzInt);
      cLat = Math.max(-82, Math.min(82, tile2lat(lat2tile(cursorLat, nzInt) - nmdy / newTs, nzInt)));
      syncCityUi();
    }

    canvas.addEventListener("pointerdown", e => {
      if (!state.cityMode) return;
      targetDive = null;
      ptrMoved = false;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        drag = null;
        const a = [...pts.values()];
        pinch = { d: Math.max(1, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y)), z: cZoom };
      } else {
        drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, lng: cLng, lat: cLat };
      }
    });

    window.addEventListener("pointermove", e => {
      if (!state.cityMode) return;
      hoverScreen = { x: e.clientX, y: e.clientY };
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size >= 2 && pinch) {
        ptrMoved = true;
        const a = [...pts.values()];
        const d = Math.max(1, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y));
        const mx = (a[0].x + a[1].x) * 0.5, my = (a[0].y + a[1].y) * 0.5;
        const nextZ = pinch.z + Math.log2(d / pinch.d);
        if (nextZ < MIN_EXIT_ZOOM) exitToMatchingGlobe();
        else zoomAroundScreenPoint(mx, my, nextZ);
      } else if (drag && drag.id === e.pointerId) {
        if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 6) ptrMoved = true;
        if (ptrMoved) {
          const [mdx, mdy] = screenDeltaToMapDelta(e.clientX - drag.sx, e.clientY - drag.sy);
          const zInt = Math.max(5, Math.min(18, Math.floor(cZoom)));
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
        if (cZoom < 12.2) {
          // Check if player tapped a city marker on the regional 2226 map -> dive right into its streets!
          const zInt = Math.max(5, Math.min(18, Math.floor(cZoom)));
          const ts = TILE_SIZE * Math.pow(2, cZoom - zInt);
          const cxTile = lon2tile(cLng, zInt);
          const cyTile = lat2tile(cLat, zInt);
          const [mdx, mdy] = screenDeltaToMapDelta(e.clientX - W * 0.5, e.clientY - H * 0.5);
          const tapX = W * 0.5 + mdx, tapY = H * 0.5 + mdy;
          const plateCities = citiesByPlate[activeBlockId] || [];
          let hitCity = null, bestPx = 34;
          for (const ct of plateCities) {
            const sx = W * 0.5 + (lon2tile(ct.lng, zInt) - cxTile) * ts;
            const sy = H * 0.5 + (lat2tile(ct.lat, zInt) - cyTile) * ts;
            const d = Math.hypot(sx - tapX, sy - tapY);
            if (d < bestPx) { bestPx = d; hitCity = ct; }
          }
          if (hitCity) {
            focusedCity = hitCity;
            buildBarOpen = true;
            targetDive = { sLng: cLng, sLat: cLat, sZ: cZoom, eLng: hitCity.lng, eLat: hitCity.lat, eZ: 15.0, t0: performance.now(), dur: 1100 };
            callbacks.toast?.(`🏙️ ورود به بافت شهری ۲۲۲۶ «${hitCity.name}» — برای بازسازی ابزار انتخاب کن!`);
          }
        } else {
          // Street-level click -> Inspect / Clear Rubble / Build 2226 Structure!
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
      if (nextZ < MIN_EXIT_ZOOM) exitToMatchingGlobe();
      else zoomAroundScreenPoint(e.clientX, e.clientY, nextZ);
    }, { passive: false });

    // Top controls & Build Toolbar wiring
    document.getElementById("cityZoomIn").onclick = () => {
      targetDive = { sLng: cLng, sLat: cLat, sZ: cZoom, eLng: cLng, eLat: cLat, eZ: Math.min(MAX_CITY_ZOOM, cZoom + 1.8), t0: performance.now(), dur: 380 };
    };
    document.getElementById("cityZoomOut").onclick = () => {
      if (cZoom - 1.8 < MIN_EXIT_ZOOM) exitToMatchingGlobe();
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
          // Smooth dive straight into the nearest city's streets so player can build!
          focusedCity = findNearestCityOnPlate(cLng, cLat, activeBlockId);
          buildBarOpen = true;
          if (focusedCity) {
            targetDive = { sLng: cLng, sLat: cLat, sZ: cZoom, eLng: focusedCity.lng, eLat: focusedCity.lat, eZ: 15.1, t0: performance.now(), dur: 1050 };
          }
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

    function enter(country, realLng, realLat, initialZoom = 5.4, smoothDive = false, diveTargetZoom = 15.0) {
      activeCountry = country;
      activeBlockId = country ? country.b : "middle_east";
      cLng = realLng;
      cLat = realLat;
      cZoom = Math.max(MIN_EXIT_ZOOM + 0.05, Math.min(MAX_CITY_ZOOM, initialZoom));
      focusedCity = findNearestCityOnPlate(realLng, realLat, activeBlockId);
      buildBarOpen = true;
      targetDive = smoothDive
        ? {
            sLng: realLng, sLat: realLat, sZ: Math.max(6.4, cZoom),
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
      state.cityMode = false;
      document.body.classList.remove("city-mode");
      layer.style.opacity = "0";
      layer.classList.remove("active");
      if (activeCountry) {
        const drifted = FZ.driftedLngLat(cLng, cLat, activeCountry.b, state.driftP);
        state.camLng = drifted[0];
        state.camLat = drifted[1];
      }
      callbacks.onExitCityZoom(flyOutToSpace);
    }

    return { enter, exit: () => exitToMatchingGlobe(false), prewarm: () => {} };
  };
})();
