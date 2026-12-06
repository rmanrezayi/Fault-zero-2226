(() => {
  "use strict";
  const FZ = window.FZ = window.FZ || {};
  const D2R = Math.PI / 180;

  FZ.driftedLngLat = function(lng, lat, blockId, p) {
    if (p <= 0.0001) return [lng, lat];
    const b = window.FZ_DATA.BLOCKS[blockId];
    if (!b) return [lng, lat];
    const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    const rad = b.rot * e * D2R;
    const cosR = Math.cos(rad), sinR = Math.sin(rad);
    const dx = ((lng - b.pivot[0] + 540) % 360) - 180;
    const dy = lat - b.pivot[1];
    const nLng = ((b.pivot[0] + dx * cosR - dy * sinR + b.dLng * e + 540) % 360) - 180;
    const nLat = Math.max(-88, Math.min(88, b.pivot[1] + dx * sinR + dy * cosR + b.dLat * e));
    return [nLng, nLat];
  };

  // Reverse transform: given drifted coordinate on a block at p=1, return real-world Earth [lng, lat] for OSM city zoom!
  FZ.undriftLngLat = function(driftedLng, driftedLat, blockId, p) {
    if (p <= 0.0001) return [driftedLng, driftedLat];
    const b = window.FZ_DATA.BLOCKS[blockId];
    if (!b) return [driftedLng, driftedLat];
    const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    const rad = -b.rot * e * D2R;
    const cosR = Math.cos(rad), sinR = Math.sin(rad);
    const rx = ((driftedLng - b.dLng * e - b.pivot[0] + 540) % 360) - 180;
    const ry = driftedLat - b.dLat * e - b.pivot[1];
    const origLng = ((b.pivot[0] + rx * cosR - ry * sinR + 540) % 360) - 180;
    const origLat = Math.max(-85, Math.min(85, b.pivot[1] + rx * sinR + ry * cosR));
    return [origLng, origLat];
  };

  FZ.initGlobeEngine = function(state, callbacks) {
    const { COUNTRIES, CITIES, BLOCKS } = window.FZ_DATA;
    const canvas = document.getElementById("globeCanvas");
    const ctx = canvas.getContext("2d");

    // 1. Stars
    const stars = Array.from({ length: 190 }, () => ({
      x: Math.random(), y: Math.random(), r: 0.45 + Math.random() * 1.45,
      a: 0.22 + Math.random() * 0.65, tw: Math.random() * Math.PI * 2
    }));

    // 2. Catastrophic 1,050-fragment Kessler orbital debris cage in 4 intersecting 3D shells
    const ORBIT_PLANES = [
      { tiltX: 0.34, tiltZ: -0.24, weight: 0.44, rMin: 1.09, rMax: 1.38 },
      { tiltX: 0.52, tiltZ: +0.48, weight: 0.24, rMin: 1.11, rMax: 1.34 },
      { tiltX: 1.18, tiltZ: -0.35, weight: 0.18, rMin: 1.08, rMax: 1.28 },
      { tiltX: 0.85, tiltZ: +0.92, weight: 0.14, rMin: 1.04, rMax: 1.24 }
    ];
    const DEBRIS_COUNT = 1050;
    const debris = [];
    for (let i = 0; i < DEBRIS_COUNT; i++) {
      const rv = Math.random();
      let acc = 0, plane = ORBIT_PLANES[0];
      for (const pl of ORBIT_PLANES) { acc += pl.weight; if (rv <= acc) { plane = pl; break; } }
      const tx = plane.tiltX + (Math.random() - 0.5) * 0.20;
      const tz = plane.tiltZ + (Math.random() - 0.5) * 0.24;
      const r = plane.rMin + Math.random() * (plane.rMax - plane.rMin);
      const dir = (i % 9 === 0) ? -1 : 1;
      const spd = dir * (0.20 + Math.random() * 0.42) / Math.sqrt(r);
      const kr = Math.random();
      const kind = (r < 1.11 && kr < 0.22) ? 3 : (kr < 0.56 ? 0 : (kr < 0.84 ? 1 : 2));
      debris.push({
        ang: Math.random() * Math.PI * 2, spd, r,
        cosTx: Math.cos(tx), sinTx: Math.sin(tx),
        cosTz: Math.cos(tz), sinTz: Math.sin(tz),
        kind,
        sz: kind === 0 ? (0.7 + Math.random() * 1.2)
          : kind === 1 ? (1.4 + Math.random() * 2.5)
          : kind === 2 ? (1.8 + Math.random() * 2.6)
          : (1.3 + Math.random() * 2.1),
        spin: Math.random() * Math.PI * 2,
        spinSpd: (Math.random() - 0.5) * 6.5,
        tw: Math.random() * Math.PI * 2
      });
    }

    // 3. Living atmospheric cloud systems (9 spiral cyclones + 44 trade-wind fronts)
    const cloudSystems = [];
    let cSeed = 4219;
    const crand = () => { cSeed = (cSeed * 1664525 + 1013904223) >>> 0; return cSeed / 4294967296; };
    const cycloneSeeds = [
      [-145, 22], [-42, 34], [62, -16], [138, 18], [-78, -32],
      [15, 52], [95, 44], [-115, -24], [175, -38]
    ];
    for (const [clng, clat] of cycloneSeeds) {
      const puffs = [];
      for (let arm = 0; arm < 2; arm++) {
        for (let s = 0; s < 11; s++) {
          const theta = arm * Math.PI + s * 0.44;
          const dist = 1.6 + s * 1.15;
          puffs.push({
            dlng: Math.cos(theta) * dist * 1.35,
            dlat: Math.sin(theta) * dist * 0.78,
            rx: 5.5 + (11 - s) * 0.42,
            ry: 3.4 + (11 - s) * 0.26,
            a: 0.34 + (1 - s / 12) * 0.30
          });
        }
      }
      cloudSystems.push({ lng: clng, lat: clat, spd: 2.2 + crand() * 1.3, puffs });
    }
    for (let i = 0; i < 44; i++) {
      const lng = crand() * 360 - 180;
      const band = i % 3;
      const lat = band === 0 ? (crand() - 0.5) * 26 : (band === 1 ? 26 + crand() * 44 : -26 - crand() * 44);
      const puffs = [], count = 4 + Math.floor(crand() * 6), stretch = 1.6 + crand() * 1.8;
      for (let k = 0; k < count; k++) {
        const frac = (k / Math.max(1, count - 1)) - 0.5;
        puffs.push({
          dlng: frac * 22 * stretch + (crand() - 0.5) * 6,
          dlat: Math.sin(frac * 3.1) * 3.8 + (crand() - 0.5) * 3.5,
          rx: 5.5 + crand() * 8.5, ry: 2.6 + crand() * 4.2, a: 0.24 + crand() * 0.28
        });
      }
      cloudSystems.push({ lng, lat, spd: (band === 0 ? -1.4 : 2.5) + (crand() - 0.5) * 1.2, puffs });
    }

    const cloudSprite = document.createElement("canvas");
    cloudSprite.width = 96; cloudSprite.height = 96;
    const csCtx = cloudSprite.getContext("2d");
    const cg = csCtx.createRadialGradient(48, 48, 4, 48, 48, 46);
    cg.addColorStop(0.0, "rgba(255,255,255,0.92)");
    cg.addColorStop(0.38, "rgba(240,249,255,0.62)");
    cg.addColorStop(0.72, "rgba(215,236,250,0.22)");
    cg.addColorStop(1.0, "rgba(210,235,250,0)");
    csCtx.fillStyle = cg; csCtx.fillRect(0, 0, 96, 96);

    const cloudShadowSprite = document.createElement("canvas");
    cloudShadowSprite.width = 64; cloudShadowSprite.height = 64;
    const shCtx = cloudShadowSprite.getContext("2d");
    const sg = shCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
    sg.addColorStop(0.0, "rgba(2,10,22,0.42)");
    sg.addColorStop(0.6, "rgba(2,10,22,0.14)");
    sg.addColorStop(1.0, "rgba(2,10,22,0)");
    shCtx.fillStyle = sg; shCtx.fillRect(0, 0, 64, 64);

    let W = 0, H = 0, CX = 0, CY = 0, BASE_R = 240;
    function resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = Math.floor(W * dpr); canvas.height = Math.floor(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      CX = W * 0.5; CY = H * 0.5;
      BASE_R = Math.min(W, H) * (W < 640 ? 0.42 : 0.40);
    }
    resize();
    window.addEventListener("resize", resize);

    let cosLat0 = 1, sinLat0 = 0, lng0Rad = 0;
    function updateCamTrig() {
      lng0Rad = state.camLng * D2R;
      const lat0Rad = state.camLat * D2R;
      cosLat0 = Math.cos(lat0Rad); sinLat0 = Math.sin(lat0Rad);
    }
    function toCam3D(lng, lat) {
      const lam = lng * D2R - lng0Rad, phi = lat * D2R;
      const cosPhi = Math.cos(phi), sinPhi = Math.sin(phi), cosLam = Math.cos(lam);
      return [
        cosPhi * Math.sin(lam),
        cosLat0 * sinPhi - sinLat0 * cosPhi * cosLam,
        sinLat0 * sinPhi + cosLat0 * cosPhi * cosLam
      ];
    }
    function projectToScreen(lng, lat, altMult = 1.0) {
      const [x, y, z] = toCam3D(lng, lat);
      const R = BASE_R * state.zoom * altMult;
      return { x: CX + x * R, y: CY - y * R, z, visible: z > 0 };
    }
    function projectClippedRing(ring, blockId, p, R) {
      const n = ring.length;
      if (n < 3) return null;
      const camPts = new Array(n);
      let anyVis = false, allVis = true;
      for (let i = 0; i < n; i++) {
        const [dlng, dlat] = FZ.driftedLngLat(ring[i][0], ring[i][1], blockId, p);
        const pt = toCam3D(dlng, dlat);
        camPts[i] = pt;
        if (pt[2] > 0) anyVis = true; else allVis = false;
      }
      if (!anyVis) return null;
      if (allVis) {
        const out = new Array(n);
        for (let i = 0; i < n; i++) out[i] = [CX + camPts[i][0] * R, CY - camPts[i][1] * R];
        return out;
      }
      const out = [];
      let lastExitAng = null;
      const addLimbArc = (a1, a2) => {
        let diff = a2 - a1;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const steps = Math.max(2, Math.ceil(Math.abs(diff) / 0.14));
        for (let s = 1; s < steps; s++) {
          const ang = a1 + (diff * s) / steps;
          out.push([CX + Math.cos(ang) * R, CY - Math.sin(ang) * R]);
        }
      };
      for (let i = 0; i < n; i++) {
        const a = camPts[i], b = camPts[(i + 1) % n];
        const aIn = a[2] > 0, bIn = b[2] > 0;
        if (aIn) out.push([CX + a[0] * R, CY - a[1] * R]);
        if (aIn && !bIn) {
          const t = a[2] / (a[2] - b[2] + 1e-9);
          let ix = a[0] + (b[0] - a[0]) * t, iy = a[1] + (b[1] - a[1]) * t;
          const m = Math.hypot(ix, iy) || 1; ix /= m; iy /= m;
          out.push([CX + ix * R, CY - iy * R]);
          lastExitAng = Math.atan2(iy, ix);
        } else if (!aIn && bIn) {
          const t = a[2] / (a[2] - b[2] + 1e-9);
          let ix = a[0] + (b[0] - a[0]) * t, iy = a[1] + (b[1] - a[1]) * t;
          const m = Math.hypot(ix, iy) || 1; ix /= m; iy /= m;
          const enterAng = Math.atan2(iy, ix);
          if (lastExitAng !== null) { addLimbArc(lastExitAng, enterAng); lastExitAng = null; }
          out.push([CX + ix * R, CY - iy * R]);
        }
      }
      return out.length >= 3 ? out : null;
    }

    function lerpCol(c1, c2, t) {
      return `rgb(${Math.round(c1[0]+(c2[0]-c1[0])*t)},${Math.round(c1[1]+(c2[1]-c1[1])*t)},${Math.round(c1[2]+(c2[2]-c1[2])*t)})`;
    }

    function drawCatastrophicKessler(frontHalf, R, dt, now) {
      if (state.kesslerAlpha <= 0.01) return;
      const spaceFade = Math.max(0, Math.min(1, (3.6 - state.zoom) / 2.2));
      if (spaceFade <= 0.01) return;
      const alpha = state.kesslerAlpha * spaceFade;
      ctx.save();
      const bands = [
        { rot: -0.24, rx: 1.24, ry: 0.36, w: 22, col: `rgba(215,175,115,${(alpha * 0.075).toFixed(3)})` },
        { rot: +0.46, rx: 1.21, ry: 0.44, w: 14, col: `rgba(180,205,225,${(alpha * 0.055).toFixed(3)})` },
        { rot: -0.95, rx: 1.18, ry: 0.56, w: 10, col: `rgba(244,120,90,${(alpha * 0.045).toFixed(3)})` }
      ];
      for (const b of bands) {
        ctx.save(); ctx.translate(CX, CY); ctx.rotate(b.rot);
        ctx.strokeStyle = b.col; ctx.lineWidth = b.w * Math.min(1.6, state.zoom);
        ctx.beginPath();
        if (!frontHalf) ctx.ellipse(0, 0, R * b.rx, R * b.ry, 0, Math.PI, Math.PI * 2);
        else ctx.ellipse(0, 0, R * b.rx, R * b.ry, 0, 0, Math.PI);
        ctx.stroke(); ctx.restore();
      }
      for (let i = 0; i < DEBRIS_COUNT; i++) {
        const d = debris[i];
        if (!frontHalf) { d.ang += d.spd * dt; d.spin += d.spinSpd * dt; }
        const cA = Math.cos(d.ang), sA = Math.sin(d.ang);
        const x0 = cA * d.r, z0 = sA * d.r;
        const y1 = -z0 * d.sinTx, z1 = z0 * d.cosTx;
        const x2 = x0 * d.cosTz - y1 * d.sinTz, y2 = x0 * d.sinTz + y1 * d.cosTz, z2 = z1;
        const isFront = z2 >= 0;
        if (isFront !== frontHalf) continue;
        if (!frontHalf && (x2 * x2 + y2 * y2) < 0.96) continue;
        const sx = CX + x2 * R, sy = CY + y2 * R;
        if (sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) continue;
        const depthBright = frontHalf ? (0.68 + 0.32 * Math.min(1, z2)) : 0.45;
        const glint = 0.72 + 0.28 * Math.sin(now * 0.006 + d.tw);
        const a = Math.min(1, alpha * depthBright * glint);
        if (d.kind === 0) {
          ctx.fillStyle = frontHalf ? `rgba(235,242,250,${(a * 0.85).toFixed(2)})` : `rgba(148,163,184,${(a * 0.55).toFixed(2)})`;
          ctx.fillRect(sx - d.sz * 0.5, sy - d.sz * 0.5, d.sz, d.sz);
        } else if (d.kind === 1) {
          const s = d.sz, cs = Math.cos(d.spin), sn = Math.sin(d.spin);
          ctx.fillStyle = frontHalf ? `rgba(218,226,235,${(a * 0.92).toFixed(2)})` : `rgba(115,130,148,${(a * 0.62).toFixed(2)})`;
          ctx.beginPath();
          ctx.moveTo(sx + s * cs, sy + s * sn); ctx.lineTo(sx - s * 0.7 * sn, sy + s * 0.7 * cs);
          ctx.lineTo(sx - s * 0.9 * cs, sy - s * 0.9 * sn); ctx.lineTo(sx + s * 0.5 * sn, sy - s * 0.5 * cs);
          ctx.closePath(); ctx.fill();
        } else if (d.kind === 2) {
          ctx.save(); ctx.translate(sx, sy); ctx.rotate(d.spin);
          ctx.fillStyle = frontHalf ? `rgba(250,204,95,${(a * 0.92).toFixed(2)})` : `rgba(180,140,70,${(a * 0.55).toFixed(2)})`;
          ctx.fillRect(-d.sz, -d.sz * 0.36, d.sz * 2, d.sz * 0.72); ctx.restore();
        } else {
          const vx = -sA * d.cosTz * d.spd, vy = (-sA * d.sinTz - cA * d.sinTx * d.cosTz) * d.spd;
          const vm = Math.hypot(vx, vy) || 1;
          ctx.strokeStyle = `rgba(255,115,50,${(a * 0.85).toFixed(2)})`;
          ctx.lineWidth = Math.max(1, d.sz * 0.65);
          ctx.beginPath(); ctx.moveTo(sx - (vx / vm) * (6 + d.sz * 2.5), sy - (vy / vm) * (6 + d.sz * 2.5)); ctx.lineTo(sx, sy); ctx.stroke();
          ctx.fillStyle = `rgba(255,245,195,${a.toFixed(2)})`;
          ctx.beginPath(); ctx.arc(sx, sy, d.sz * 0.62, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    }

    let renderedHitPolys = [];
    let camDrag = null, camMoved = false, pinch = null;
    const pointers = new Map();

    function pointIn2DPoly(px, py, poly) {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
        if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside;
      }
      return inside;
    }

    function findCountryAtScreen(mx, my) {
      for (let i = renderedHitPolys.length - 1; i >= 0; i--) {
        if (pointIn2DPoly(mx, my, renderedHitPolys[i].poly)) return renderedHitPolys[i].c;
      }
      return null;
    }

    function checkAutoCityZoom() {
      if (state.phase !== "playing" || state.cityMode || state.zoom < 5.6) return;
      const centerHit = findCountryAtScreen(CX, CY) || state.selectedCountry || COUNTRIES.find(x => x.id === state.homeId);
      if (centerHit) {
        const realCoords = FZ.undriftLngLat(state.camLng, state.camLat, centerHit.b, state.driftP);
        callbacks.enterCityZoom(centerHit, realCoords[0], realCoords[1], 13);
      }
    }

    canvas.addEventListener("pointerdown", e => {
      if (state.cityMode) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      state.targetCam = null;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      camMoved = false;
      if (pointers.size === 2) {
        camDrag = null;
        const a = [...pointers.values()];
        pinch = { d: Math.max(1, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y)), zoom: state.zoom };
      } else if (pointers.size === 1) {
        camDrag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, lng: state.camLng, lat: state.camLat };
      }
    });

    window.addEventListener("pointermove", e => {
      if (state.cityMode || !pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size >= 2 && pinch) {
        camMoved = true;
        const a = [...pointers.values()];
        const d = Math.max(1, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y));
        state.zoom = Math.max(0.85, Math.min(6.2, pinch.zoom * (d / pinch.d)));
        checkAutoCityZoom();
      } else if (camDrag && camDrag.id === e.pointerId) {
        const dx = e.clientX - camDrag.sx, dy = e.clientY - camDrag.sy;
        if (Math.hypot(dx, dy) > 5) camMoved = true;
        if (camMoved) {
          const sens = 115 / (BASE_R * state.zoom);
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
      state.zoom = Math.max(0.85, Math.min(6.2, state.zoom * Math.exp(-e.deltaY * 0.0018)));
      checkAutoCityZoom();
    }, { passive: false });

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
          state.camLng += dt * 7.0;
        }
        state.cloudAngle += dt;
        updateCamTrig();
        const R = BASE_R * state.zoom, p = state.driftP;
        ctx.clearRect(0, 0, W, H);

        // Stars
        const spaceFade = Math.max(0.15, Math.min(1, (4.0 - state.zoom) / 2.5));
        for (const s of stars) {
          const tw = 0.65 + 0.35 * Math.sin(now * 0.0018 + s.tw);
          ctx.fillStyle = `rgba(215,240,255,${(s.a * tw * spaceFade).toFixed(2)})`;
          ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2); ctx.fill();
        }

        drawCatastrophicKessler(false, R, dt, now);

        const halo = ctx.createRadialGradient(CX, CY, R * 0.93, CX, CY, R * 1.17);
        halo.addColorStop(0, "rgba(70,190,255,0.48)");
        halo.addColorStop(0.5, "rgba(70,190,255,0.15)");
        halo.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(CX, CY, R * 1.17, 0, Math.PI * 2); ctx.fill();

        ctx.save(); ctx.beginPath(); ctx.arc(CX, CY, R, 0, Math.PI * 2); ctx.clip();

        const oceanGrad = ctx.createRadialGradient(CX - R * 0.34, CY - R * 0.34, R * 0.08, CX, CY, R * 1.08);
        oceanGrad.addColorStop(0, lerpCol([26, 108, 168], [16, 76, 114], p));
        oceanGrad.addColorStop(0.52, lerpCol([11, 58, 102], [7, 36, 62], p));
        oceanGrad.addColorStop(1, lerpCol([3, 18, 38], [2, 10, 22], p));
        ctx.fillStyle = oceanGrad; ctx.fillRect(CX - R, CY - R, R * 2, R * 2);

        // Graticule
        ctx.strokeStyle = "rgba(130,215,235,0.09)"; ctx.lineWidth = 0.8;
        for (let lng = -180; lng < 180; lng += 30) {
          ctx.beginPath(); let st = false;
          for (let lat = -80; lat <= 80; lat += 6) {
            const pt = projectToScreen(lng, lat);
            if (pt.visible) { if (!st) { ctx.moveTo(pt.x, pt.y); st = true; } else ctx.lineTo(pt.x, pt.y); } else st = false;
          }
          ctx.stroke();
        }
        for (let lat = -60; lat <= 60; lat += 30) {
          ctx.beginPath(); let st = false;
          for (let lng = -180; lng <= 180; lng += 6) {
            const pt = projectToScreen(lng, lat);
            if (pt.visible) { if (!st) { ctx.moveTo(pt.x, pt.y); st = true; } else ctx.lineTo(pt.x, pt.y); } else st = false;
          }
          ctx.stroke();
        }

        // Countries (14 drifting plates, ZERO dashed lines!)
        const hitPolys = [];
        ctx.save(); ctx.lineJoin = "round";
        ctx.strokeStyle = `rgba(56,195,215,${state.phase === "collapsing" ? 0.44 : 0.28})`;
        ctx.lineWidth = Math.max(3, 6.2 * Math.min(2.2, state.zoom));
        const projList = [];
        for (let ci = 0; ci < COUNTRIES.length; ci++) {
          const c = COUNTRIES[ci], rings2d = [];
          for (let ri = 0; ri < c.r.length; ri++) {
            const poly = projectClippedRing(c.r[ri], c.b, p, R);
            if (poly) rings2d.push(poly);
          }
          if (!rings2d.length) continue;
          projList.push({ c, rings2d });
          ctx.beginPath();
          for (const poly of rings2d) {
            ctx.moveTo(poly[0][0], poly[0][1]);
            for (let k = 1; k < poly.length; k++) ctx.lineTo(poly[k][0], poly[k][1]);
            ctx.closePath();
          }
          ctx.stroke();
        }
        ctx.restore();

        for (const { c, rings2d } of projList) {
          const blk = BLOCKS[c.b];
          const isMine = state.phase === "playing" && c.id === state.homeId;
          const isScanned = state.phase === "playing" && state.scanned.has(c.id);
          const isSelected = state.selectedCountry && state.selectedCountry.id === c.id;
          const hasFuse = state.phase === "playing" && state.activeFuses.some(f => f.targetId === c.id);
          ctx.beginPath();
          for (const poly of rings2d) {
            ctx.moveTo(poly[0][0], poly[0][1]);
            for (let k = 1; k < poly.length; k++) ctx.lineTo(poly[k][0], poly[k][1]);
            ctx.closePath();
            hitPolys.push({ c, poly });
          }
          if (hasFuse) ctx.fillStyle = "#b91c1c";
          else if (isMine) ctx.fillStyle = "#2b9e63";
          else if (isScanned) ctx.fillStyle = "#6c3fa8";
          else ctx.fillStyle = lerpCol(blk.c26, blk.c22, p);
          ctx.fill();
          ctx.strokeStyle = isSelected ? "#ffffff" : hasFuse ? "#fca5a5" : isMine ? "#86efac" : isScanned ? "#d8b4fe" : "rgba(235,245,230,0.40)";
          ctx.lineWidth = isSelected ? 2.4 : (isMine || hasFuse ? 1.8 : 0.75);
          ctx.stroke();
        }
        renderedHitPolys = hitPolys;

        // Clouds inside atmosphere
        const cloudFade = Math.max(0, Math.min(1, (4.0 - state.zoom) / 2.2));
        if (cloudFade > 0.02) {
          const degToPx = (R * Math.PI) / 180;
          ctx.save();
          for (const sys of cloudSystems) {
            const baseLng = sys.lng + state.cloudAngle * sys.spd;
            if (toCam3D(baseLng, sys.lat)[2] < -0.25) continue;
            for (const pf of sys.puffs) {
              const pt = projectToScreen(baseLng + pf.dlng, Math.max(-85, Math.min(85, sys.lat + pf.dlat)), 1.008);
              if (!pt.visible || pt.z < 0.08) continue;
              const foreshorten = 0.42 + 0.58 * pt.z;
              const wPx = pf.rx * degToPx * 1.18 * foreshorten, hPx = pf.ry * degToPx * 1.18 * (0.65 + 0.35 * pt.z);
              if (pt.x + wPx < 0 || pt.x - wPx > W || pt.y + hPx < 0 || pt.y - hPx > H) continue;
              ctx.globalAlpha = pf.a * cloudFade * 0.42 * pt.z;
              ctx.drawImage(cloudShadowSprite, pt.x - wPx * 0.9 + 5, pt.y - hPx * 0.9 + 5, wPx * 1.8, hPx * 1.8);
              ctx.globalAlpha = Math.min(0.82, pf.a * cloudFade * (0.55 + 0.55 * pt.z));
              ctx.drawImage(cloudSprite, pt.x - wPx, pt.y - hPx, wPx * 2, hPx * 2);
            }
          }
          ctx.restore();
        }

        // Inner atmospheric scatter + terminator
        const innerRim = ctx.createRadialGradient(CX, CY, R * 0.80, CX, CY, R);
        innerRim.addColorStop(0, "rgba(120,215,255,0)");
        innerRim.addColorStop(0.84, "rgba(110,205,255,0.10)");
        innerRim.addColorStop(1, "rgba(155,230,255,0.34)");
        ctx.fillStyle = innerRim; ctx.fillRect(CX - R, CY - R, R * 2, R * 2);

        const shadeGrad = ctx.createRadialGradient(CX - R * 0.35, CY - R * 0.35, R * 0.20, CX, CY, R * 1.06);
        shadeGrad.addColorStop(0, "rgba(255,255,255,0.09)");
        shadeGrad.addColorStop(0.56, "rgba(0,0,0,0)");
        shadeGrad.addColorStop(1, "rgba(0,6,18,0.62)");
        ctx.fillStyle = shadeGrad; ctx.fillRect(CX - R, CY - R, R * 2, R * 2);

        // Cities on zoom
        if (state.zoom >= 1.55) {
          const showMinor = state.zoom >= 2.7;
          ctx.textAlign = "right"; ctx.textBaseline = "middle";
          for (const ct of CITIES) {
            const [cname, clng, clat, cblk, tier, flooded] = ct;
            if (tier === 2 && !showMinor) continue;
            const pos = FZ.driftedLngLat(clng, clat, cblk, p);
            const pt = projectToScreen(pos[0], pos[1]);
            if (!pt.visible || pt.z < 0.18 || pt.x < -30 || pt.x > W + 30 || pt.y < -20 || pt.y > H + 20) continue;
            ctx.fillStyle = flooded ? "#38bdf8" : "#fde047";
            ctx.beginPath(); ctx.arc(pt.x, pt.y, tier === 1 ? 3.2 : 2.1, 0, Math.PI * 2); ctx.fill();
            ctx.font = tier === 1 ? "800 11px Tahoma,sans-serif" : "600 9.5px Tahoma,sans-serif";
            ctx.lineWidth = 3; ctx.strokeStyle = "rgba(3,12,22,0.88)"; ctx.strokeText(cname, pt.x - 6, pt.y);
            ctx.fillStyle = flooded ? "#bae6fd" : (tier === 1 ? "#fff8d6" : "#e5f2f5");
            ctx.fillText(cname, pt.x - 6, pt.y);
          }
        }
        ctx.restore();

        // Recon arc
        if (state.reconArc) {
          const arc = state.reconArc;
          const t = Math.min(1, (now - arc.t0) / arc.dur);
          ctx.save(); ctx.strokeStyle = "#c084fc"; ctx.lineWidth = 2.6; ctx.setLineDash([6, 4]);
          ctx.beginPath();
          let started = false, headPt = null;
          for (let i = 0; i <= Math.floor(32 * t); i++) {
            const u = i / 32;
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

        drawCatastrophicKessler(true, R, dt, now);
        callbacks.onFrame();
      }
      requestAnimationFrame(render);
    }
    requestAnimationFrame(render);

    return { projectToScreen, getSize: () => ({ W, H }) };
  };
})();
