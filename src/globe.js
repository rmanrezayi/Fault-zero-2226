(() => {
  "use strict";
  const FZ = window.FZ = window.FZ || {};
  const D2R = Math.PI / 180;
  const R2D = 180 / Math.PI;

  // ===================== 3x3 Orthogonal Spherical Matrix Math (ZERO Trig Per Vertex!) =====================
  function mul3(A, B) {
    return [
      A[0]*B[0] + A[1]*B[3] + A[2]*B[6],  A[0]*B[1] + A[1]*B[4] + A[2]*B[7],  A[0]*B[2] + A[1]*B[5] + A[2]*B[8],
      A[3]*B[0] + A[4]*B[3] + A[5]*B[6],  A[3]*B[1] + A[4]*B[4] + A[5]*B[7],  A[3]*B[2] + A[4]*B[5] + A[5]*B[8],
      A[6]*B[0] + A[7]*B[3] + A[8]*B[6],  A[6]*B[1] + A[7]*B[4] + A[8]*B[7],  A[6]*B[2] + A[7]*B[5] + A[8]*B[8]
    ];
  }
  function rx(a) { const c = Math.cos(a), s = Math.sin(a); return [1,0,0, 0,c,-s, 0,s,c]; }
  function ry(a) { const c = Math.cos(a), s = Math.sin(a); return [c,0,s, 0,1,0, -s,0,c]; }
  function rz(a) { const c = Math.cos(a), s = Math.sin(a); return [c,-s,0, s,c,0, 0,0,1]; }

  function llToXYZ(lng, lat) {
    const l = lng * D2R, p = lat * D2R, cp = Math.cos(p);
    return [cp * Math.sin(l), Math.sin(p), cp * Math.cos(l)];
  }
  function xyzToLL(x, y, z) {
    return [Math.atan2(x, z) * R2D, Math.asin(Math.max(-1, Math.min(1, y))) * R2D];
  }
  function applyMat(M, x, y, z) {
    return [
      M[0]*x + M[1]*y + M[2]*z,
      M[3]*x + M[4]*y + M[5]*z,
      M[6]*x + M[7]*y + M[8]*z
    ];
  }
  function applyMatT(M, x, y, z) {
    return [
      M[0]*x + M[3]*y + M[6]*z,
      M[1]*x + M[4]*y + M[7]*z,
      M[2]*x + M[5]*y + M[8]*z
    ];
  }

  // Rigid spherical rotation matrix for a tectonic plate at drift progress p in [0, 1]
  // Guaranteed tear-free across poles & ±180°, and exact inverse is simply its transpose!
  FZ.llToXYZ = llToXYZ;
  FZ.xyzToLL = xyzToLL;
  FZ.mul3 = mul3;
  FZ.applyMat = applyMat;
  FZ.applyMatT = applyMatT;
  const ID3 = [1,0,0, 0,1,0, 0,0,1];
  const plateCache = { p: -1, mats: {} };

  FZ.getPlateMatrix = function(blockId, p) {
    if (p <= 0.0001) return ID3;
    if (Math.abs(plateCache.p - p) > 1e-5) {
      plateCache.p = p;
      plateCache.mats = {};
      const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      const BLOCKS = window.FZ_DATA.BLOCKS;
      for (const id in BLOCKS) {
        const b = BLOCKS[id];
        const l0 = b.pivot[0] * D2R, p0 = b.pivot[1] * D2R;
        const l1 = (b.pivot[0] + b.dLng * e) * D2R;
        const p1 = Math.max(-84, Math.min(84, b.pivot[1] + b.dLat * e)) * D2R;
        const rot = b.rot * e * D2R;
        // P = Ry(l1) * Rx(-p1) * Rz(rot) * Rx(p0) * Ry(-l0)
        plateCache.mats[id] = mul3(mul3(ry(l1), rx(-p1)), mul3(rz(rot), mul3(rx(p0), ry(-l0))));
      }
    }
    return plateCache.mats[blockId] || ID3;
  };

  FZ.driftedLngLat = function(lng, lat, blockId, p) {
    if (p <= 0.0001) return [lng, lat];
    const M = FZ.getPlateMatrix(blockId, p);
    const [x, y, z] = llToXYZ(lng, lat);
    const [dx, dy, dz] = applyMat(M, x, y, z);
    return xyzToLL(dx, dy, dz);
  };

  FZ.undriftLngLat = function(driftedLng, driftedLat, blockId, p) {
    if (p <= 0.0001) return [driftedLng, driftedLat];
    const M = FZ.getPlateMatrix(blockId, p);
    const [x, y, z] = llToXYZ(driftedLng, driftedLat);
    const [ox, oy, oz] = applyMatT(M, x, y, z);
    return xyzToLL(ox, oy, oz);
  };

  FZ.initGlobeEngine = function(state, callbacks) {
    const { COUNTRIES, CITIES, BLOCKS } = window.FZ_DATA;
    const canvas = document.getElementById("globeCanvas");
    const ctx = canvas.getContext("2d", { alpha: false });

    // ===================== PRECOMPUTE FLAT 3D UNIT VECTORS ONCE AT STARTUP (100x FASTER!) =====================
    const compiledCountries = COUNTRIES.map(c => {
      const rings = [];
      let sumX = 0, sumY = 0, sumZ = 0, totalV = 0;
      for (const r of c.r) {
        const n = r.length;
        const buf = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          const [x, y, z] = llToXYZ(r[i][0], r[i][1]);
          buf[i*3] = x; buf[i*3+1] = y; buf[i*3+2] = z;
          sumX += x; sumY += y; sumZ += z; totalV++;
        }
        rings.push(buf);
      }
      const len = Math.hypot(sumX, sumY, sumZ) || 1;
      const cx = sumX / len, cy = sumY / len, cz = sumZ / len;
      // Bounding cosine for instant back-hemisphere culling
      let minDot = 1.0;
      for (const buf of rings) {
        for (let i = 0; i < buf.length; i += 3) {
          const d = buf[i]*cx + buf[i+1]*cy + buf[i+2]*cz;
          if (d < minDot) minDot = d;
        }
      }
      const sinRadius = Math.sqrt(Math.max(0, 1 - minDot * minDot));
      const [cux, cuy, cuz] = llToXYZ(c.c[0], c.c[1]);
      return {
        raw: c, id: c.id, b: c.b,
        rings, cx, cy, cz, sinRadius,
        cux, cuy, cuz
      };
    });

    const compiledCities = CITIES.map(ct => {
      const [x, y, z] = llToXYZ(ct[1], ct[2]);
      return { name: ct[0], lng: ct[1], lat: ct[2], b: ct[3], tier: ct[4], flooded: ct[5], x, y, z };
    });

    // ===================== 1. STARFIELD & RARE DEEP-SPACE VISITORS =====================
    const stars = Array.from({ length: 175 }, () => ({
      x: Math.random(), y: Math.random(), r: 0.5 + Math.random() * 1.35,
      a: 0.25 + Math.random() * 0.65, tw: Math.random() * Math.PI * 2
    }));

    // Rare, random passing spacecraft & cosmic creatures drifting occasionally in deep space
    const spaceVisitors = [];
    let nextVisitorAt = performance.now() + 5500 + Math.random() * 7000;
    function spawnSpaceVisitor(now) {
      const fromLeft = Math.random() < 0.5;
      const isCreature = Math.random() < 0.38; // 62% rare scout ship/cruiser, 38% ethereal cosmic creature
      const yStart = 0.08 + Math.random() * 0.84;
      const yEnd = Math.max(0.06, Math.min(0.94, yStart + (Math.random() - 0.5) * 0.36));
      const dur = isCreature ? (24 + Math.random() * 14) : (14 + Math.random() * 10);
      spaceVisitors.push({
        kind: isCreature ? "cosmic_leviathan" : (Math.random() < 0.5 ? "scout_ship" : "dreadnought"),
        t0: now, dur,
        x0: fromLeft ? -0.06 : 1.06, y0: yStart,
        x1: fromLeft ? 1.06 : -0.06, y1: yEnd,
        scale: isCreature ? (0.75 + Math.random() * 0.55) : (0.65 + Math.random() * 0.50),
        phase: Math.random() * 6.28
      });
    }
    function drawSpaceVisitors(now, spaceFade) {
      if (spaceFade <= 0.15) return;
      if (now >= nextVisitorAt && spaceVisitors.length < 1) {
        spawnSpaceVisitor(now);
        nextVisitorAt = now + 15000 + Math.random() * 20000;
      }
      const tSec = now * 0.001;
      for (let i = spaceVisitors.length - 1; i >= 0; i--) {
        const sv = spaceVisitors[i];
        const u = (now - sv.t0) / (sv.dur * 1000);
        if (u >= 1) { spaceVisitors.splice(i, 1); continue; }
        const sx = (sv.x0 + (sv.x1 - sv.x0) * u) * W;
        const sy = (sv.y0 + (sv.y1 - sv.y0) * u) * H + Math.sin(tSec * 1.1 + sv.phase) * 9;
        const ang = Math.atan2((sv.y1 - sv.y0) * H, (sv.x1 - sv.x0) * W);
        const fade = Math.sin(Math.min(1, u) * Math.PI) * spaceFade;

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(ang);
        ctx.globalAlpha = Math.min(0.82, fade * 0.85);
        const s = sv.scale;

        if (sv.kind === "cosmic_leviathan") {
          // Ethereal deep-space cosmic jellyfish / void-whale gliding silently
          const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 18 * s);
          glow.addColorStop(0, "rgba(192,132,252,0.48)");
          glow.addColorStop(0.5, "rgba(56,189,248,0.18)");
          glow.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = glow;
          ctx.beginPath(); ctx.arc(0, 0, 18 * s, 0, Math.PI * 2); ctx.fill();
          // Translucent bell
          ctx.fillStyle = "rgba(216,180,254,0.58)";
          ctx.beginPath();
          ctx.ellipse(2 * s, 0, 6.5 * s, 4.2 * s, 0, -Math.PI * 0.5, Math.PI * 0.5);
          ctx.quadraticCurveTo(-2 * s, 0, 2 * s, -4.2 * s);
          ctx.fill();
          // Undulating bioluminescent tendrils
          ctx.strokeStyle = "rgba(107,228,220,0.45)";
          ctx.lineWidth = 1.0 * s;
          for (let t = -1; t <= 1; t++) {
            ctx.beginPath();
            ctx.moveTo(-2 * s, t * 2.2 * s);
            const w1 = Math.sin(tSec * 3.4 + sv.phase + t) * 3.2 * s;
            const w2 = Math.cos(tSec * 2.8 + sv.phase + t) * 4.5 * s;
            ctx.bezierCurveTo(-9 * s, t * 2.5 * s + w1, -15 * s, t * 3.0 * s - w2, -23 * s, t * 2.4 * s + w2);
            ctx.stroke();
          }
        } else if (sv.kind === "scout_ship") {
          // Sleek dark alien/deep-space triangular scout craft + faint plasma trail
          const tr = ctx.createLinearGradient(-34 * s, 0, -3 * s, 0);
          tr.addColorStop(0, "rgba(56,189,248,0)");
          tr.addColorStop(1, "rgba(107,228,220,0.68)");
          ctx.strokeStyle = tr; ctx.lineWidth = 1.6 * s;
          ctx.beginPath(); ctx.moveTo(-34 * s, 0); ctx.lineTo(-3 * s, 0); ctx.stroke();
          ctx.fillStyle = "#cbd5e1";
          ctx.beginPath();
          ctx.moveTo(8 * s, 0); ctx.lineTo(-5 * s, -4.5 * s); ctx.lineTo(-2.5 * s, 0); ctx.lineTo(-5 * s, 4.5 * s);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = "#38bdf8";
          ctx.beginPath(); ctx.arc(-3 * s, 0, 1.5 * s, 0, Math.PI * 2); ctx.fill();
        } else {
          // Distant silent needle-cruiser with twin amber thrusters & slow strobe
          const tr = ctx.createLinearGradient(-40 * s, 0, -5 * s, 0);
          tr.addColorStop(0, "rgba(245,193,93,0)");
          tr.addColorStop(1, "rgba(251,191,36,0.55)");
          ctx.strokeStyle = tr; ctx.lineWidth = 1.2 * s;
          ctx.beginPath(); ctx.moveTo(-40 * s, -1.8 * s); ctx.lineTo(-5 * s, -1.8 * s);
          ctx.moveTo(-40 * s, 1.8 * s); ctx.lineTo(-5 * s, 1.8 * s); ctx.stroke();
          ctx.fillStyle = "#94a3b8";
          ctx.beginPath();
          ctx.moveTo(11 * s, 0); ctx.lineTo(2 * s, -2.6 * s); ctx.lineTo(-7 * s, -2.2 * s);
          ctx.lineTo(-7 * s, 2.2 * s); ctx.lineTo(2 * s, 2.6 * s);
          ctx.closePath(); ctx.fill();
          if (Math.sin(tSec * 5 + sv.phase) > 0.65) {
            ctx.fillStyle = "#f45d5d";
            ctx.beginPath(); ctx.arc(4 * s, 0, 1.3 * s, 0, Math.PI * 2); ctx.fill();
          }
        }
        ctx.restore();
      }
    }

    // ===================== 2. BATCHED CATASTROPHIC KESSLER DEBRIS CAGE (920 fragments, 4 draw calls!) =====================
    const ORBIT_PLANES = [
      { tiltX: 0.34, tiltZ: -0.24, weight: 0.44, rMin: 1.08, rMax: 1.38 },
      { tiltX: 0.54, tiltZ: +0.48, weight: 0.24, rMin: 1.10, rMax: 1.34 },
      { tiltX: 1.18, tiltZ: -0.35, weight: 0.18, rMin: 1.07, rMax: 1.28 },
      { tiltX: 0.85, tiltZ: +0.92, weight: 0.14, rMin: 1.04, rMax: 1.24 }
    ];
    const DEBRIS_COUNT = 920;
    const debris = [];
    for (let i = 0; i < DEBRIS_COUNT; i++) {
      const rv = Math.random();
      let acc = 0, plane = ORBIT_PLANES[0];
      for (const pl of ORBIT_PLANES) { acc += pl.weight; if (rv <= acc) { plane = pl; break; } }
      const tx = plane.tiltX + (Math.random() - 0.5) * 0.20;
      const tz = plane.tiltZ + (Math.random() - 0.5) * 0.24;
      const r = plane.rMin + Math.random() * (plane.rMax - plane.rMin);
      const dir = (i % 9 === 0) ? -1 : 1;
      const spd = dir * (0.20 + Math.random() * 0.40) / Math.sqrt(r);
      const kr = Math.random();
      const kind = (r < 1.10 && kr < 0.24) ? 3 : (kr < 0.56 ? 0 : (kr < 0.84 ? 1 : 2));
      debris.push({
        ang: Math.random() * Math.PI * 2, spd, r,
        cosTx: Math.cos(tx), sinTx: Math.sin(tx),
        cosTz: Math.cos(tz), sinTz: Math.sin(tz),
        kind,
        sz: kind === 0 ? (0.8 + Math.random() * 1.1)
          : kind === 1 ? (1.5 + Math.random() * 2.2)
          : kind === 2 ? (1.9 + Math.random() * 2.4)
          : (1.4 + Math.random() * 2.0),
        spin: Math.random() * Math.PI * 2,
        spinSpd: (Math.random() - 0.5) * 5.0
      });
    }

    // ===================== 3. REALISTIC CLIMATE-DRIVEN CLOUD SYSTEM (2026 Clean -> 2226 Disrupted & Kessler-Dimmed!) =====================
    // Fewer, scientifically accurate cloud systems:
    //  - Type "itcz": Equatorial convergence over oceans (thins out in 2226 due to solar dimming)
    //  - Type "frontal": Mid-latitude storm tracks over N.Atlantic, N.Pacific, Southern Ocean (shifts & speeds up in 2226)
    //  - Type "rift_storm": Geothermal/tectonic vapor & ash-tinted storm fronts that ONLY spawn after continents split!
    let cSeed = 7331;
    const crand = () => { cSeed = (cSeed * 1664525 + 1013904223) >>> 0; return cSeed / 4294967296; };

    const cloudPuffs = [];
    function addBand(lng, lat, spd, type, count, spreadLng, spreadLat, sizeScale) {
      for (let i = 0; i < count; i++) {
        const frac = count > 1 ? (i / (count - 1) - 0.5) : 0;
        cloudPuffs.push({
          lng: lng + frac * spreadLng + (crand() - 0.5) * 4,
          lat: lat + Math.sin(frac * 2.8) * spreadLat + (crand() - 0.5) * 2.2,
          spd,
          type, // "itcz" | "frontal" | "rift_storm"
          rx: (4.8 + crand() * 5.2) * sizeScale,
          ry: (2.2 + crand() * 2.5) * sizeScale,
          baseA: 0.34 + crand() * 0.24
        });
      }
    }

    // Real 2026 ITCZ ocean bands (avoids Sahara, Arabia, Iran, Outback!)
    addBand(-140, 4,  -1.4, "itcz", 5, 28, 3.0, 1.0);
    addBand(-32,  2,  -1.3, "itcz", 4, 20, 2.5, 0.9);
    addBand(76,  -3,  -1.2, "itcz", 4, 22, 3.0, 0.95);
    addBand(155,  3,  -1.5, "itcz", 5, 26, 3.2, 1.0);
    // Real 2026 Mid-latitude Storm Tracks (42°–58° N/S)
    addBand(-35, 50,  +2.6, "frontal", 5, 24, 4.5, 1.1);
    addBand(165, 47,  +2.8, "frontal", 5, 26, 4.5, 1.1);
    addBand(-150,-48, +3.1, "frontal", 5, 30, 3.5, 1.05);
    addBand(25, -50,  +3.0, "frontal", 5, 28, 3.5, 1.05);
    addBand(125,-46,  +2.9, "frontal", 4, 24, 3.5, 1.0);
    // 2226 Tectonic Rift & Ocean-Gap Supercells (ONLY materialize as driftP & Kessler debris rise!)
    addBand(46,  -8,  +1.9, "rift_storm", 4, 16, 4.0, 1.15); // Indian Ocean / East Africa split trench
    addBand(-16, 12,  +2.2, "rift_storm", 4, 18, 4.2, 1.1);  // Widened Mid-Atlantic rift
    addBand(132, 18,  +2.4, "rift_storm", 4, 18, 4.0, 1.1);  // West Pacific subduction steam front
    addBand(-88, -6,  +2.0, "rift_storm", 4, 16, 3.8, 1.05); // Panama / East Pacific rift

    // Pre-render 2 lightweight sprites: crisp 2026 white cloud + smoky 2226 Kessler/rift storm cloud
    function makeCloudSprite(c0, c1, c2) {
      const cv = document.createElement("canvas");
      cv.width = 64; cv.height = 64;
      const gctx = cv.getContext("2d");
      const g = gctx.createRadialGradient(32, 32, 3, 32, 32, 30);
      g.addColorStop(0.0, c0); g.addColorStop(0.45, c1); g.addColorStop(1.0, c2);
      gctx.fillStyle = g; gctx.fillRect(0, 0, 64, 64);
      return cv;
    }
    const cloudWhite = makeCloudSprite("rgba(255,255,255,0.88)", "rgba(232,246,255,0.45)", "rgba(215,236,250,0)");
    const cloudDust  = makeCloudSprite("rgba(222,208,188,0.82)", "rgba(176,162,150,0.40)", "rgba(130,122,120,0)");
    const cloudRift  = makeCloudSprite("rgba(240,185,135,0.78)", "rgba(148,164,178,0.38)", "rgba(95,120,140,0)");

    let W = 0, H = 0, CX = 0, CY = 0, BASE_R = 240;
    function resize() {
      // Cap DPR to 1.5 for guaranteed 60fps on laptops & high-DPI phones
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = Math.floor(W * dpr); canvas.height = Math.floor(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      CX = W * 0.5; CY = H * 0.5;
      BASE_R = Math.min(W, H) * (W < 640 ? 0.42 : 0.40);
    }
    resize();
    window.addEventListener("resize", resize);

    // Exact 1:1 pixel-scale bridge between 3D orthographic globe and Web Mercator tile zoom at camLat
    function getEquivMercatorZoom(zVal = state.zoom, latDeg = state.camLat) {
      const cosLat = Math.max(0.25, Math.cos(latDeg * D2R));
      return Math.log2((2 * Math.PI * BASE_R * zVal * cosLat) / 256);
    }
    function getGlobeZoomForMercator(zMerc, latDeg = state.camLat) {
      const cosLat = Math.max(0.25, Math.cos(latDeg * D2R));
      return (256 * Math.pow(2, zMerc)) / (2 * Math.PI * BASE_R * cosLat);
    }

    // Build camera rotation matrix C from (camLng, camLat) ONCE per frame
    let camMat = ID3;
    function updateCamMat() {
      const l0 = state.camLng * D2R, p0 = state.camLat * D2R;
      const cl = Math.cos(l0), sl = Math.sin(l0), cp = Math.cos(p0), sp = Math.sin(p0);
      camMat = [
        cl,       0,  -sl,
        -sp * sl, cp, -sp * cl,
        cp * sl,  sp,  cp * cl
      ];
    }

    function projectWorldXYZ(x, y, z, R, cx, cy) {
      const sx = camMat[0]*x + camMat[1]*y + camMat[2]*z;
      const sy = camMat[3]*x + camMat[4]*y + camMat[5]*z;
      const sz = camMat[6]*x + camMat[7]*y + camMat[8]*z;
      return { x: cx + sx * R, y: cy - sy * R, z: sz, visible: sz > 0 };
    }

    function projectToScreen(lng, lat, altMult = 1.0) {
      const [x, y, z] = llToXYZ(lng, lat);
      return projectWorldXYZ(x, y, z, BASE_R * state.zoom * altMult, CX, CY);
    }

    // Reusable buffers to avoid GC pauses during 60fps animation
    const clipX = new Float32Array(2048);
    const clipY = new Float32Array(2048);

    function projectRingFast(buf, M, R, cx, cy) {
      const n = buf.length / 3;
      const m0=M[0], m1=M[1], m2=M[2], m3=M[3], m4=M[4], m5=M[5], m6=M[6], m7=M[7], m8=M[8];
      let anyVis = false, allVis = true;
      for (let i = 0; i < n; i++) {
        const b = i * 3;
        const z = m6*buf[b] + m7*buf[b+1] + m8*buf[b+2];
        if (z > 0) anyVis = true; else allVis = false;
      }
      if (!anyVis) return 0;

      if (allVis) {
        for (let i = 0; i < n; i++) {
          const b = i * 3;
          const x = buf[b], y = buf[b+1], z = buf[b+2];
          clipX[i] = cx + (m0*x + m1*y + m2*z) * R;
          clipY[i] = cy - (m3*x + m4*y + m5*z) * R;
        }
        return n;
      }

      let outN = 0;
      let lastExitAng = null;
      const pushPt = (px, py) => { if (outN < 2040) { clipX[outN] = px; clipY[outN] = py; outN++; } };
      for (let i = 0; i < n; i++) {
        const b1 = i * 3, b2 = ((i + 1) % n) * 3;
        const ax = m0*buf[b1] + m1*buf[b1+1] + m2*buf[b1+2];
        const ay = m3*buf[b1] + m4*buf[b1+1] + m5*buf[b1+2];
        const az = m6*buf[b1] + m7*buf[b1+1] + m8*buf[b1+2];
        const bx = m0*buf[b2] + m1*buf[b2+1] + m2*buf[b2+2];
        const by = m3*buf[b2] + m4*buf[b2+1] + m5*buf[b2+2];
        const bz = m6*buf[b2] + m7*buf[b2+1] + m8*buf[b2+2];
        const aIn = az > 0, bIn = bz > 0;
        if (aIn) pushPt(cx + ax * R, cy - ay * R);
        if (aIn !== bIn) {
          const t = az / (az - bz + 1e-9);
          let ix = ax + (bx - ax) * t, iy = ay + (by - ay) * t;
          const m = Math.hypot(ix, iy) || 1; ix /= m; iy /= m;
          const ang = Math.atan2(iy, ix);
          if (!aIn && bIn && lastExitAng !== null) {
            let diff = ang - lastExitAng;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const steps = Math.max(2, Math.ceil(Math.abs(diff) / 0.22));
            for (let s = 1; s < steps; s++) {
              const a = lastExitAng + (diff * s) / steps;
              pushPt(cx + Math.cos(a) * R, cy - Math.sin(a) * R);
            }
            lastExitAng = null;
          } else if (aIn && !bIn) {
            lastExitAng = ang;
          }
          pushPt(cx + ix * R, cy - iy * R);
        }
      }
      return outN >= 3 ? outN : 0;
    }

    function lerpCol(c1, c2, t) {
      return `rgb(${Math.round(c1[0]+(c2[0]-c1[0])*t)},${Math.round(c1[1]+(c2[1]-c1[1])*t)},${Math.round(c1[2]+(c2[2]-c1[2])*t)})`;
    }

    // ULTRA-FAST Batched Kessler Debris Rendering (ZERO save/restore per particle!)
    function drawCatastrophicKessler(frontHalf, R, dt, cx, cy) {
      if (state.kesslerAlpha <= 0.01) return;
      const spaceFade = Math.max(0, Math.min(1, (3.4 - state.zoom) / 2.0));
      if (spaceFade <= 0.01) return;
      const alpha = state.kesslerAlpha * spaceFade;

      // Dusty orbital haze bands (3 strokes total)
      const bands = [
        { rot: -0.24, rx: 1.24, ry: 0.36, w: 18, col: `rgba(215,175,115,${(alpha * 0.07).toFixed(3)})` },
        { rot: +0.46, rx: 1.21, ry: 0.44, w: 12, col: `rgba(180,205,225,${(alpha * 0.05).toFixed(3)})` },
        { rot: -0.95, rx: 1.18, ry: 0.56, w: 9,  col: `rgba(244,120,90,${(alpha * 0.04).toFixed(3)})` }
      ];
      for (const b of bands) {
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(b.rot);
        ctx.strokeStyle = b.col; ctx.lineWidth = b.w * Math.min(1.5, state.zoom);
        ctx.beginPath();
        if (!frontHalf) ctx.ellipse(0, 0, R * b.rx, R * b.ry, 0, Math.PI, Math.PI * 2);
        else ctx.ellipse(0, 0, R * b.rx, R * b.ry, 0, 0, Math.PI);
        ctx.stroke(); ctx.restore();
      }

      // Compute positions once on back pass, render in 4 batched paths!
      const p0 = new Path2D(), p1 = new Path2D(), p2 = new Path2D(), p3Line = new Path2D(), p3Dot = new Path2D();
      for (let i = 0; i < DEBRIS_COUNT; i++) {
        const d = debris[i];
        if (!frontHalf) {
          d.ang += d.spd * dt;
          d.spin += d.spinSpd * dt;
          const cA = Math.cos(d.ang), sA = Math.sin(d.ang);
          const x0 = cA * d.r, z0 = sA * d.r;
          const y1 = -z0 * d.sinTx, z1 = z0 * d.cosTx;
          d.x2 = x0 * d.cosTz - y1 * d.sinTz;
          d.y2 = x0 * d.sinTz + y1 * d.cosTz;
          d.z2 = z1;
          d.cA = cA; d.sA = sA;
        }
        const isFront = d.z2 >= 0;
        if (isFront !== frontHalf) continue;
        if (!frontHalf && (d.x2 * d.x2 + d.y2 * d.y2) < 0.96) continue;
        const sx = cx + d.x2 * R, sy = cy + d.y2 * R;
        if (sx < -15 || sx > W + 15 || sy < -15 || sy > H + 15) continue;

        const s = d.sz;
        if (d.kind === 0) {
          p0.rect(sx - s * 0.5, sy - s * 0.5, s, s);
        } else if (d.kind === 1) {
          const cs = Math.cos(d.spin) * s, sn = Math.sin(d.spin) * s;
          p1.moveTo(sx + cs, sy + sn);
          p1.lineTo(sx - 0.7 * sn, sy + 0.7 * cs);
          p1.lineTo(sx - 0.9 * cs, sy - 0.9 * sn);
          p1.lineTo(sx + 0.5 * sn, sy - 0.5 * cs);
          p1.closePath();
        } else if (d.kind === 2) {
          const cs = Math.cos(d.spin) * s, sn = Math.sin(d.spin) * s;
          const px = -sn * 0.36, py = cs * 0.36;
          p2.moveTo(sx - cs - px, sy - sn - py);
          p2.lineTo(sx + cs - px, sy + sn - py);
          p2.lineTo(sx + cs + px, sy + sn + py);
          p2.lineTo(sx - cs + px, sy - sn + py);
          p2.closePath();
        } else {
          const vx = -d.sA * d.cosTz * d.spd, vy = (-d.sA * d.sinTz - d.cA * d.sinTx * d.cosTz) * d.spd;
          const vm = Math.hypot(vx, vy) || 1;
          const tl = 5 + s * 2.2;
          p3Line.moveTo(sx - (vx / vm) * tl, sy - (vy / vm) * tl);
          p3Line.lineTo(sx, sy);
          p3Dot.rect(sx - s * 0.45, sy - s * 0.45, s * 0.9, s * 0.9);
        }
      }

      ctx.fillStyle = frontHalf ? `rgba(235,243,252,${(alpha * 0.80).toFixed(2)})` : `rgba(148,163,184,${(alpha * 0.48).toFixed(2)})`;
      ctx.fill(p0);
      ctx.fillStyle = frontHalf ? `rgba(216,225,236,${(alpha * 0.88).toFixed(2)})` : `rgba(115,130,148,${(alpha * 0.54).toFixed(2)})`;
      ctx.fill(p1);
      ctx.fillStyle = frontHalf ? `rgba(250,204,95,${(alpha * 0.88).toFixed(2)})` : `rgba(180,140,70,${(alpha * 0.48).toFixed(2)})`;
      ctx.fill(p2);
      ctx.strokeStyle = `rgba(255,112,48,${(alpha * 0.82).toFixed(2)})`;
      ctx.lineWidth = 1.4;
      ctx.stroke(p3Line);
      ctx.fillStyle = `rgba(255,244,195,${(alpha * 0.95).toFixed(2)})`;
      ctx.fill(p3Dot);
    }

    // Hit-test directly in 3D sphere coordinates (fast & works even without storing polygon arrays!)
    let hitCache = [];
    function pointInFlatPoly(px, py, pts) {
      let inside = false;
      for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
        const xi = pts[i], yi = pts[i+1], xj = pts[j], yj = pts[j+1];
        if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside;
      }
      return inside;
    }
    function findCountryAtScreen(mx, my) {
      for (let i = hitCache.length - 1; i >= 0; i--) {
        if (pointInFlatPoly(mx, my, hitCache[i].pts)) return hitCache[i].raw;
      }
      return null;
    }

    function findNearestDriftedCountry(lng, lat) {
      const [tx, ty, tz] = llToXYZ(lng, lat);
      let best = null, bestDot = -2;
      for (let i = 0; i < compiledCountries.length; i++) {
        const cc = compiledCountries[i];
        const M = FZ.getPlateMatrix(cc.b, state.driftP);
        const dx = M[0]*cc.cux + M[1]*cc.cuy + M[2]*cc.cuz;
        const dy = M[3]*cc.cux + M[4]*cc.cuy + M[5]*cc.cuz;
        const dz = M[6]*cc.cux + M[7]*cc.cuy + M[8]*cc.cuz;
        const dot = dx*tx + dy*ty + dz*tz;
        if (dot > bestDot) { bestDot = dot; best = cc.raw; }
      }
      return best;
    }

    // ===================== CONTINUOUS MOBILE + DESKTOP ZOOM BRIDGE =====================
    function getHandoffZMerc() {
      return W < 640 ? 4.35 : 5.15;
    }
    function getMaxGlobeZoom() {
      return Math.max(16, getGlobeZoomForMercator(getHandoffZMerc() + 0.75, state.camLat));
    }

    let lastPrewarmT = 0;
    function handleZoomProgress(now) {
      if (state.phase !== "playing" || state.cityMode) return;
      const zMerc = getEquivMercatorZoom(state.zoom);
      const handoffZ = getHandoffZMerc();
      if (zMerc >= handoffZ - 0.8 && now - lastPrewarmT > 250) {
        lastPrewarmT = now;
        const centerHit = findCountryAtScreen(CX, CY) || findNearestDriftedCountry(state.camLng, state.camLat);
        if (centerHit && callbacks.prewarmCityTiles) {
          const realLL = FZ.undriftLngLat(state.camLng, state.camLat, centerHit.b, state.driftP);
          callbacks.prewarmCityTiles(realLL[0], realLL[1], Math.max(5, Math.round(zMerc)));
        }
      }
      if (zMerc >= handoffZ) {
        const centerHit = findCountryAtScreen(CX, CY) || findNearestDriftedCountry(state.camLng, state.camLat);
        if (centerHit) {
          const realLL = FZ.undriftLngLat(state.camLng, state.camLat, centerHit.b, state.driftP);
          // Clear active globe pointers so city canvas receives clean next gesture
          pointers.clear(); pinch = null; camDrag = null;
          callbacks.enterCityZoom(centerHit, realLL[0], realLL[1], Math.max(handoffZ + 0.08, zMerc), false);
        }
      }
    }

    // Pointer, Touch & Wheel controls (smooth mobile pinch-to-zoom + double-tap!)
    let camDrag = null, camMoved = false, pinch = null;
    let lastTapT = 0, lastTapX = 0, lastTapY = 0;
    const pointers = new Map();

    // Prevent Telegram WebView / Mobile browser from hijacking 2-finger pinch or pull-to-refresh
    canvas.addEventListener("touchstart", e => { if (!state.cityMode && e.touches.length >= 2) e.preventDefault(); }, { passive: false });
    canvas.addEventListener("touchmove", e => { if (!state.cityMode) e.preventDefault(); }, { passive: false });

    canvas.addEventListener("pointerdown", e => {
      if (state.cityMode) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      state.targetCam = null;
      try { canvas.setPointerCapture(e.pointerId); } catch {}
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      camMoved = false;
      if (pointers.size >= 2) {
        camDrag = null;
        const a = [...pointers.values()];
        pinch = {
          prevD: Math.max(12, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y)),
          prevMx: (a[0].x + a[1].x) * 0.5,
          prevMy: (a[0].y + a[1].y) * 0.5
        };
      } else if (pointers.size === 1) {
        camDrag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, lng: state.camLng, lat: state.camLat };
      }
    });

    window.addEventListener("pointermove", e => {
      if (state.cityMode || !pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size >= 2) {
        camMoved = true;
        const a = [...pointers.values()];
        const d = Math.max(12, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y));
        const mx = (a[0].x + a[1].x) * 0.5, my = (a[0].y + a[1].y) * 0.5;
        if (!pinch) {
          pinch = { prevD: d, prevMx: mx, prevMy: my };
          return;
        }
        const ratio = Math.max(0.75, Math.min(1.45, d / Math.max(12, pinch.prevD)));
        const oldZoom = state.zoom;
        state.zoom = Math.max(0.85, Math.min(getMaxGlobeZoom(), oldZoom * Math.pow(ratio, 1.18)));
        // Pan & gently steer toward pinch midpoint for effortless mobile zoom!
        const sens = 110 / (BASE_R * oldZoom);
        state.camLng -= (mx - pinch.prevMx) * sens;
        state.camLat = Math.max(-80, Math.min(80, state.camLat + (my - pinch.prevMy) * sens));
        if (ratio > 1.005 && state.phase === "playing") {
          const dx = (mx - CX) / (BASE_R * oldZoom);
          const dy = (my - CY) / (BASE_R * oldZoom);
          if (dx * dx + dy * dy < 0.9) {
            const pull = (1 - 1 / ratio) * 44;
            state.camLng += dx * pull;
            state.camLat = Math.max(-80, Math.min(80, state.camLat - dy * pull));
          }
        }
        pinch.prevD = d; pinch.prevMx = mx; pinch.prevMy = my;
        handleZoomProgress(performance.now());
      } else if (camDrag && camDrag.id === e.pointerId) {
        const dx = e.clientX - camDrag.sx, dy = e.clientY - camDrag.sy;
        if (Math.hypot(dx, dy) > 6) camMoved = true;
        if (camMoved) {
          const sens = 110 / (BASE_R * state.zoom);
          state.camLng = camDrag.lng - dx * sens;
          state.camLat = Math.max(-80, Math.min(80, camDrag.lat + dy * sens));
        }
      }
    });

    const endPointer = e => {
      const wasTap = !camMoved && pointers.size === 1 && e.type === "pointerup" && e.target === canvas;
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (pointers.size === 1) {
        const [id, pt] = [...pointers.entries()][0];
        camDrag = { id, sx: pt.x, sy: pt.y, lng: state.camLng, lat: state.camLat };
      } else camDrag = null;
      if (wasTap && state.phase === "playing" && !state.cityMode) {
        const now = performance.now();
        if (now - lastTapT < 310 && Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < 38) {
          // Double-tap on globe -> smooth zoom in (enters 2226 detailed map cleanly on mobile!)
          lastTapT = 0;
          const hit = findCountryAtScreen(e.clientX, e.clientY) || findNearestDriftedCountry(state.camLng, state.camLat);
          if (hit) {
            const targetZ = Math.min(getMaxGlobeZoom(), state.zoom * 2.15);
            const cur = FZ.driftedLngLat(hit.c[0], hit.c[1], hit.b, state.driftP);
            state.targetCam = {
              sLng: state.camLng, sLat: state.camLat, sZ: state.zoom,
              eLng: cur[0], eLat: cur[1], eZ: targetZ,
              t0: now, dur: 520,
              onDone: () => handleZoomProgress(performance.now())
            };
          }
          return;
        }
        lastTapT = now; lastTapX = e.clientX; lastTapY = e.clientY;
        const hit = findCountryAtScreen(e.clientX, e.clientY);
        if (hit) callbacks.onCountryTap(hit);
        else callbacks.onOceanTap();
      }
    };
    window.addEventListener("pointerup", endPointer);
    window.addEventListener("pointercancel", endPointer);

    canvas.addEventListener("wheel", e => {
      if (state.cityMode) return;
      e.preventDefault();
      state.targetCam = null;
      const oldZoom = state.zoom;
      const factor = Math.exp(-e.deltaY * 0.0014);
      state.zoom = Math.max(0.85, Math.min(getMaxGlobeZoom(), oldZoom * factor));
      if (e.deltaY < 0 && state.phase === "playing") {
        const dx = (e.clientX - CX) / (BASE_R * oldZoom);
        const dy = (e.clientY - CY) / (BASE_R * oldZoom);
        if (dx*dx + dy*dy < 0.85) {
          const pull = (1 - 1 / factor) * 48;
          state.camLng += dx * pull;
          state.camLat = Math.max(-80, Math.min(80, state.camLat - dy * pull));
        }
      }
      handleZoomProgress(performance.now());
    }, { passive: false });

    // ===================== MAIN 60 FPS RENDER LOOP =====================
    let lastFrameT = performance.now();
    function render(now) {
      const dt = Math.min(0.05, (now - lastFrameT) / 1000);
      lastFrameT = now;

      if (!state.cityMode) {
        if (state.targetCam) {
          const tc = state.targetCam;
          const t = Math.min(1, (now - tc.t0) / tc.dur);
          const e = 1 - Math.pow(1 - t, 3);
          let dLng = ((tc.eLng - tc.sLng + 540) % 360) - 180;
          state.camLng = tc.sLng + dLng * e;
          state.camLat = tc.sLat + (tc.eLat - tc.sLat) * e;
          state.zoom   = tc.sZ + (tc.eZ - tc.sZ) * e;
          if (t >= 1) {
            const done = tc.onDone; state.targetCam = null;
            if (done) done();
          }
        } else if (state.phase === "intro" && !camDrag) {
          state.camLng += dt * 6.5;
        }
        state.cloudAngle += dt;
        updateCamMat();

        // Lightweight JS camera quake during peak rupture (replaces laggy CSS transform shake!)
        let qx = 0, qy = 0;
        if (state.phase === "collapsing" && state.driftP > 0.08 && state.driftP < 0.82) {
          const qAmp = Math.sin(state.driftP * Math.PI) * 3.2;
          qx = (Math.random() - 0.5) * 2 * qAmp;
          qy = (Math.random() - 0.5) * 2 * qAmp;
        }
        const cx = CX + qx, cy = CY + qy;
        const R = BASE_R * state.zoom;
        const p = state.driftP;

        // Space background
        ctx.fillStyle = "#020810";
        ctx.fillRect(0, 0, W, H);

        // Stars (skip when deeply zoomed into continent)
        const spaceFade = Math.max(0, Math.min(1, (3.2 - state.zoom) / 1.8));
        if (spaceFade > 0.02) {
          ctx.fillStyle = `rgba(215,240,255,${(0.55 * spaceFade).toFixed(2)})`;
          for (let i = 0; i < stars.length; i++) {
            const s = stars[i];
            ctx.fillRect(s.x * W, s.y * H, s.r * 1.4, s.r * 1.4);
          }
        }
        drawSpaceVisitors(now, spaceFade);

        // Back half of Kessler Debris Cage
        drawCatastrophicKessler(false, R, dt, cx, cy);

        // Atmospheric Fresnel Glow (only when rim is on screen)
        if (state.zoom < 3.6) {
          const halo = ctx.createRadialGradient(cx, cy, R * 0.94, cx, cy, R * 1.15);
          // Atmosphere shifts slightly from pure blue (2026) to dusty cyan-amber (2226) due to Kessler/aerosols
          halo.addColorStop(0, p > 0.5 ? "rgba(84,186,232,0.44)" : "rgba(65,175,250,0.46)");
          halo.addColorStop(0.55, p > 0.5 ? "rgba(115,170,210,0.12)" : "rgba(65,175,250,0.14)");
          halo.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = halo;
          ctx.beginPath(); ctx.arc(cx, cy, R * 1.15, 0, Math.PI * 2); ctx.fill();
        }

        ctx.save();
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();

        // Sunlit 3D Ocean gradient (dims slightly in 2226 from Kessler solar dimming)
        const oceanGrad = ctx.createRadialGradient(cx - R * 0.34, cy - R * 0.34, R * 0.08, cx, cy, R * 1.08);
        oceanGrad.addColorStop(0, lerpCol([26, 108, 168], [15, 70, 104], p));
        oceanGrad.addColorStop(0.52, lerpCol([11, 58, 102], [7, 34, 58], p));
        oceanGrad.addColorStop(1, lerpCol([3, 18, 38], [2, 10, 20], p));
        ctx.fillStyle = oceanGrad;
        ctx.fillRect(0, 0, W, H);

        // Precompute combined Camera * Plate 3x3 matrix ONCE per block (only 14 blocks!)
        const combinedMats = {};
        for (const bid in BLOCKS) {
          combinedMats[bid] = mul3(camMat, FZ.getPlateMatrix(bid, p));
        }

        // Render 177 Real Countries with instant back-face culling + zero per-vertex trig!
        const nextHitCache = state.phase === "playing" ? [] : null;
        ctx.lineJoin = "bevel";
        for (let ci = 0; ci < compiledCountries.length; ci++) {
          const cc = compiledCountries[ci];
          const M = combinedMats[cc.b];
          // Quick bounding-sphere back-face culling
          const czCenter = M[6]*cc.cx + M[7]*cc.cy + M[8]*cc.cz;
          if (czCenter < -cc.sinRadius - 0.12) continue;

          const blk = BLOCKS[cc.b];
          const isMine = state.phase === "playing" && cc.id === state.homeId;
          const isScanned = state.phase === "playing" && state.scanned.has(cc.id);
          const isSelected = state.selectedCountry && state.selectedCountry.id === cc.id;
          const hasFuse = state.phase === "playing" && state.activeFuses.some(f => f.targetId === cc.id);

          ctx.beginPath();
          let drewAny = false;
          for (let ri = 0; ri < cc.rings.length; ri++) {
            const outN = projectRingFast(cc.rings[ri], M, R, cx, cy);
            if (outN < 3) continue;
            drewAny = true;
            ctx.moveTo(clipX[0], clipY[0]);
            for (let k = 1; k < outN; k++) ctx.lineTo(clipX[k], clipY[k]);
            ctx.closePath();
            if (nextHitCache) {
              const pts = new Float32Array(outN * 2);
              for (let k = 0; k < outN; k++) { pts[k*2] = clipX[k]; pts[k*2+1] = clipY[k]; }
              nextHitCache.push({ raw: cc.raw, pts });
            }
          }
          if (!drewAny) continue;

          if (hasFuse) ctx.fillStyle = "#b91c1c";
          else if (isMine) ctx.fillStyle = "#2b9e63";
          else if (isScanned) ctx.fillStyle = "#6c3fa8";
          else ctx.fillStyle = lerpCol(blk.c26, blk.c22, p);
          ctx.fill();

          ctx.strokeStyle = isSelected ? "#ffffff" : hasFuse ? "#fca5a5" : isMine ? "#86efac" : isScanned ? "#d8b4fe" : "rgba(180,235,230,0.42)";
          ctx.lineWidth = isSelected ? 2.2 : (isMine || hasFuse ? 1.6 : 0.75);
          ctx.stroke();
        }
        if (nextHitCache) hitCache = nextHitCache;

        // ===================== REALISTIC CLIMATE-EVOLVING CLOUDS (~58 puffs total — super fast!) =====================
        const cloudFade = Math.max(0, Math.min(1, (3.4 - state.zoom) / 1.9));
        if (cloudFade > 0.02) {
          const degToPx = (R * Math.PI) / 180;
          const kess = state.kesslerAlpha; // 0 in 2026 -> 1 in 2226
          const turbBoost = 1 + kess * 0.75; // Disrupted jet streams blow faster in 2226!
          ctx.save();
          for (let i = 0; i < cloudPuffs.length; i++) {
            const pf = cloudPuffs[i];
            let alphaMult = 1.0;
            let sprite = cloudWhite;

            if (pf.type === "rift_storm") {
              // Geothermal/tectonic vapor storms ONLY form once continents split!
              if (p < 0.15) continue;
              alphaMult = Math.min(1, (p - 0.15) / 0.55) * 0.92;
              sprite = cloudRift;
            } else if (pf.type === "itcz") {
              // Solar dimming from Kessler debris & aerosol drought thins equatorial rain clouds by ~45%!
              alphaMult = 1 - kess * 0.48;
              sprite = kess > 0.45 ? cloudDust : cloudWhite;
            } else {
              // Mid-latitude fronts become sparser & slightly smoky in 2226
              alphaMult = 1 - kess * 0.30;
              sprite = kess > 0.55 ? cloudDust : cloudWhite;
            }

            const pLng = pf.lng + state.cloudAngle * pf.spd * turbBoost;
            const pt = projectToScreen(pLng, pf.lat, 1.006);
            if (!pt.visible || pt.z < 0.10) continue;

            const foreshorten = 0.42 + 0.58 * pt.z;
            const wPx = pf.rx * degToPx * 1.15 * foreshorten;
            const hPx = pf.ry * degToPx * 1.15 * (0.65 + 0.35 * pt.z);
            if (pt.x + wPx < 0 || pt.x - wPx > W || pt.y + hPx < 0 || pt.y - hPx > H) continue;

            ctx.globalAlpha = Math.min(0.76, pf.baseA * alphaMult * cloudFade * (0.50 + 0.50 * pt.z));
            ctx.drawImage(sprite, pt.x - wPx, pt.y - hPx, wPx * 2, hPx * 2);
          }
          ctx.restore();
        }

        // Day/Night spherical shading & subtle atmospheric rim
        const shadeGrad = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.35, R * 0.20, cx, cy, R * 1.06);
        shadeGrad.addColorStop(0, p > 0.5 ? "rgba(255,245,220,0.05)" : "rgba(255,255,255,0.08)");
        shadeGrad.addColorStop(0.58, "rgba(0,0,0,0)");
        shadeGrad.addColorStop(1, "rgba(0,6,18,0.60)");
        ctx.fillStyle = shadeGrad; ctx.fillRect(0, 0, W, H);

        // Cities (appear smoothly as you zoom in!)
        if (state.zoom >= 1.55) {
          const showMinor = state.zoom >= 2.6;
          ctx.textAlign = "right"; ctx.textBaseline = "middle";
          ctx.lineWidth = 3; ctx.strokeStyle = "rgba(3,12,22,0.88)";
          for (let i = 0; i < compiledCities.length; i++) {
            const ct = compiledCities[i];
            if (ct.tier === 2 && !showMinor) continue;
            const M = combinedMats[ct.b];
            const sz = M[6]*ct.x + M[7]*ct.y + M[8]*ct.z;
            if (sz < 0.18) continue;
            const sx = cx + (M[0]*ct.x + M[1]*ct.y + M[2]*ct.z) * R;
            const sy = cy - (M[3]*ct.x + M[4]*ct.y + M[5]*ct.z) * R;
            if (sx < -30 || sx > W + 30 || sy < -20 || sy > H + 20) continue;
            const cidKey = `${ct.b}_${Math.round(ct.lng * 100)}_${Math.round(ct.lat * 100)}`;
            const rebuiltN = (state.cityBuilds && state.cityBuilds[cidKey]) ? Object.keys(state.cityBuilds[cidKey]).length : 0;
            if (p > 0.85 && ct.tier === 1 && rebuiltN < 6) {
              const rp = ((now * 0.0009 + ct.lng * 0.13) % 1);
              ctx.strokeStyle = rebuiltN >= 2 ? `rgba(56,189,248,${(1 - rp).toFixed(2)})` : `rgba(244,93,93,${(1 - rp).toFixed(2)})`;
              ctx.lineWidth = 1.3;
              ctx.beginPath(); ctx.arc(sx, sy, 3.5 + rp * 11, 0, Math.PI * 2); ctx.stroke();
            }
            ctx.fillStyle = rebuiltN >= 6 ? "#4ade80" : (ct.flooded ? "#38bdf8" : (p > 0.85 ? "#fb923c" : "#fde047"));
            ctx.beginPath(); ctx.arc(sx, sy, ct.tier === 1 ? 3.1 : 2.0, 0, Math.PI * 2); ctx.fill();
            ctx.font = ct.tier === 1 ? "800 11px Tahoma,sans-serif" : "600 9.5px Tahoma,sans-serif";
            ctx.strokeText(ct.name, sx - 6, sy);
            ctx.fillStyle = ct.flooded ? "#bae6fd" : (ct.tier === 1 ? "#fff8d6" : "#e5f2f5");
            ctx.fillText(ct.name, sx - 6, sy);
          }
        }
        ctx.restore();

        // Recon satellite arc
        if (state.reconArc) {
          const arc = state.reconArc;
          const t = Math.min(1, (now - arc.t0) / arc.dur);
          ctx.save(); ctx.strokeStyle = "#c084fc"; ctx.lineWidth = 2.6; ctx.setLineDash([6, 4]);
          ctx.beginPath();
          let started = false, headPt = null;
          for (let i = 0; i <= Math.floor(28 * t); i++) {
            const u = i / 28;
            let dLng = ((arc.to[0] - arc.from[0] + 540) % 360) - 180;
            const pt = projectToScreen(arc.from[0] + dLng * u, arc.from[1] + (arc.to[1] - arc.from[1]) * u, 1.0 + Math.sin(u * Math.PI) * 0.15);
            if (pt.z > -0.15) {
              if (!started) { ctx.moveTo(pt.x, pt.y); started = true; } else ctx.lineTo(pt.x, pt.y);
              headPt = pt;
            }
          }
          ctx.stroke();
          if (headPt) { ctx.setLineDash([]); ctx.fillStyle = "#fde047"; ctx.beginPath(); ctx.arc(headPt.x, headPt.y, 4.5, 0, Math.PI * 2); ctx.fill(); }
          ctx.restore();
        }

        // Front half of Kessler Debris Cage
        drawCatastrophicKessler(true, R, dt, cx, cy);
        callbacks.onFrame();
      }
      requestAnimationFrame(render);
    }
    requestAnimationFrame(render);

    return {
      projectToScreen,
      getEquivMercatorZoom,
      getGlobeZoomForMercator,
      getHandoffZMerc,
      getSize: () => ({ W, H })
    };
  };
})();
