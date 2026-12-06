(() => {
  "use strict";
  const FZ = window.FZ = window.FZ || {};
  const D2R = Math.PI / 180;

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

  // Real capital coordinates for accurate city dive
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

  FZ.initCityZoom = function(state, callbacks) {
    const { COUNTRIES, BLOCKS, PLATE_MASKS } = window.FZ_DATA;
    const layer = document.getElementById("cityZoomLayer");
    const canvas = document.getElementById("cityCanvas");
    const ctx = canvas.getContext("2d", { alpha: false });

    // Index countries by tectonic plate & pre-compile unit 3D rings for fast neighbor projection
    const countriesByPlate = {};
    for (const c of COUNTRIES) {
      (countriesByPlate[c.b] = countriesByPlate[c.b] || []).push(c);
    }

    // Cache for neighboring separated plates transformed into activeBlockId's 2226 local frame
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

    const tileCache = new Map();
    const TILE_SIZE = 256;
    const MIN_EXIT_ZOOM = 5.05;
    const MAX_CITY_ZOOM = 18.4;

    let cLng = 51.389, cLat = 35.689, cZoom = 6.0;
    let targetDive = null;
    let activeCountry = null;
    let activeBlockId = "middle_east";
    let nightTheme = true;
    let W = 0, H = 0;

    function resize() {
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = Math.floor(W * dpr); canvas.height = Math.floor(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener("resize", resize);

    function getTile(z, x, y, allowFetch = true) {
      const maxT = Math.pow(2, z);
      const wx = ((x % maxT) + maxT) % maxT;
      if (y < 0 || y >= maxT) return null;
      const key = `${z}/${wx}/${y}`;
      const existing = tileCache.get(key);
      if (existing) return existing;
      if (!allowFetch) return null;

      const entry = { img: new Image(), ready: false, failed: false, retried: false };
      entry.img.crossOrigin = "anonymous";
      entry.img.onload = () => { entry.ready = true; };
      entry.img.onerror = () => {
        if (!entry.retried) {
          entry.retried = true;
          entry.img.src = `https://a.tile.openstreetmap.fr/osmfr/${z}/${wx}/${y}.png`;
        } else {
          entry.failed = true;
        }
      };
      entry.img.src = `https://tile.openstreetmap.org/${z}/${wx}/${y}.png`;
      if (tileCache.size > 420) {
        const firstKey = tileCache.keys().next().value;
        tileCache.delete(firstKey);
      }
      tileCache.set(key, entry);
      return entry;
    }

    function prewarm(lng, lat, z) {
      const zi = Math.max(5, Math.min(16, Math.round(z)));
      const tx = Math.floor(lon2tile(lng, zi));
      const ty = Math.floor(lat2tile(lat, zi));
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) getTile(zi, tx + dx, ty + dy, true);
      }
    }

    function drawParentFallback(zInt, tx, ty, px, py, ts) {
      for (let dz = 1; dz <= 4; dz++) {
        const pz = zInt - dz;
        if (pz < 4) break;
        const scale = 1 << dz;
        const ptx = Math.floor(tx / scale);
        const pty = Math.floor(ty / scale);
        const pEntry = getTile(pz, ptx, pty, false);
        if (pEntry && pEntry.ready) {
          const subX = ((tx % scale) + scale) % scale;
          const subY = ((ty % scale) + scale) % scale;
          const srcW = TILE_SIZE / scale;
          ctx.drawImage(pEntry.img, subX * srcW, subY * srcW, srcW, srcW, px, py, ts + 0.6, ts + 0.6);
          return true;
        }
      }
      return false;
    }

    // Build a Canvas2D Path2D in current Mercator screen space (handles antimeridian safely!)
    function buildRingsPath(rings, zInt, cxTile, cyTile, ts, checkWrap = false) {
      const path = new Path2D();
      const halfW = W * 0.5, halfH = H * 0.5;
      const worldPx = Math.pow(2, zInt) * ts;
      for (let ri = 0; ri < rings.length; ri++) {
        const ring = rings[ri];
        if (ring.length < 3) continue;
        if (checkWrap) {
          // Skip polygon if any edge jumps across ±180° antimeridian
          let wraps = false;
          for (let i = 1; i < ring.length; i++) {
            if (Math.abs(ring[i][0] - ring[i - 1][0]) > 140) { wraps = true; break; }
          }
          if (wraps) continue;
        }
        // Choose nearest longitudinal wrap copy (-1, 0, +1) to screen center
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

    // Exact tangent-plane rotation at (cLng, cLat) so globe->city handoff has 0.0° jump,
    // smoothly leveling to 0° by z=9.5 so city streets & labels read upright!
    function getViewRotRad() {
      if (state.driftP <= 0.01) return 0;
      const t = Math.max(0, Math.min(1, (9.5 - cZoom) / 4.2));
      if (t <= 0.001) return 0;
      const d0 = FZ.driftedLngLat(cLng, cLat, activeBlockId, state.driftP);
      const dE = FZ.driftedLngLat(cLng + 0.5, cLat, activeBlockId, state.driftP);
      let dLng = ((dE[0] - d0[0] + 540) % 360) - 180;
      const dx = dLng * Math.cos(d0[1] * D2R);
      const dy = -(dE[1] - d0[1]); // canvas Y goes down
      const exactAngle = Math.atan2(dy, dx);
      return exactAngle * t;
    }

    function getTacticalNodes(country) {
      if (!country) return [];
      const isMine = country.id === state.homeId;
      const isScanned = state.scanned.has(country.id);
      if (!isMine && !isScanned) return [];
      const cap = FZ.CAP_COORDS[country.id] || country.c;
      return [
        { name: "گره تداوم (مرکز فرماندهی)", icon: "🏛️", lng: cap[0],         lat: cap[1],         col: "#4ade80" },
        { name: "چاه سنگ اَبَرداغ (۱۸کم)",  icon: "⚡", lng: cap[0] + 0.022, lat: cap[1] + 0.014, col: "#f5c15d" },
        { name: "تأسیسات آب / قنات عمق",    icon: "💧", lng: cap[0] - 0.025, lat: cap[1] + 0.010, col: "#38bdf8" },
        { name: "خوشه پردازش کاساندرا",     icon: "🧠", lng: cap[0] + 0.015, lat: cap[1] - 0.018, col: "#c084fc" },
        { name: "شبکه دفاع فارادی",         icon: "🛡️", lng: cap[0] - 0.018, lat: cap[1] - 0.015, col: "#6be4dc" }
      ];
    }

    function updateCityChip() {
      const zInt = Math.round(cZoom);
      const scaleTxt = zInt >= 17 ? "ساختمان‌ها و کوچه‌ها"
        : zInt >= 15 ? "خیابان‌ها و محلات"
        : zInt >= 12 ? "بافت کلان‌شهر"
        : zInt >= 9  ? "سطح استان و جاده‌ها"
        : "قطعهٔ جداشدهٔ ۲۲۲۶";
      const blkLabel = BLOCKS[activeBlockId]?.label || "قطعه تکتونیکی";
      const prof = activeCountry ? callbacks.getProfile(activeCountry) : { name: blkLabel };
      document.getElementById("cityChipTitle").textContent = `🏝️ ${prof.name} — ${scaleTxt} (v4)`;
      document.getElementById("cityZoomVal").textContent = `زوم ${cZoom.toFixed(1)}/18`;
    }

    function renderCity(now) {
      if (state.cityMode) {
        if (targetDive) {
          const td = targetDive;
          const t = Math.min(1, (now - td.t0) / td.dur);
          const e = 1 - Math.pow(1 - t, 3);
          cLng  = td.sLng + (td.eLng - td.sLng) * e;
          cLat  = td.sLat + (td.eLat - td.sLat) * e;
          cZoom = td.sZ   + (td.eZ   - td.sZ)   * e;
          updateCityChip();
          if (t >= 1) targetDive = null;
        }

        const zInt = Math.max(5, Math.min(18, Math.floor(cZoom)));
        const scaleFactor = Math.pow(2, cZoom - zInt);
        const ts = TILE_SIZE * scaleFactor;
        const cxTile = lon2tile(cLng, zInt);
        const cyTile = lat2tile(cLat, zInt);
        const viewRot = getViewRotRad();

        // 1. DEEP 2226 OCEAN BACKGROUND (matches 3D globe ocean 1:1!)
        const ocGrad = ctx.createRadialGradient(W * 0.35, H * 0.32, Math.min(W, H) * 0.08, W * 0.5, H * 0.5, Math.max(W, H) * 0.88);
        if (nightTheme) {
          ocGrad.addColorStop(0, "#104a70");
          ocGrad.addColorStop(0.55, "#072642");
          ocGrad.addColorStop(1, "#031020");
        } else {
          ocGrad.addColorStop(0, "#2474a8");
          ocGrad.addColorStop(0.6, "#144b78");
          ocGrad.addColorStop(1, "#0b2c4a");
        }
        ctx.fillStyle = ocGrad;
        ctx.fillRect(0, 0, W, H);

        ctx.save();
        if (Math.abs(viewRot) > 0.0005) {
          ctx.translate(W * 0.5, H * 0.5);
          ctx.rotate(viewRot);
          ctx.translate(-W * 0.5, -H * 0.5);
        }

        // 2. DRAW ALL NEIGHBORING SEPARATED PLATES IN THEIR EXACT 2226 DRIFTED POSITIONS!
        //    (So Turkmenistan, Egypt, Greece, India NEVER jump back to 2026 — they stay across the ocean!)
        if (cZoom < 11.5) {
          const neighbors = getRelativeNeighborPlates();
          for (let ni = 0; ni < neighbors.length; ni++) {
            const np = neighbors[ni];
            const baseCol = `rgb(${np.c22[0]},${np.c22[1]},${np.c22[2]})`;
            for (let ci = 0; ci < np.countries.length; ci++) {
              const nc = np.countries[ci];
              const pPath = buildRingsPath(nc.rings, zInt, cxTile, cyTile, ts, true);
              ctx.fillStyle = nc.id === state.homeId ? "#2b9e63" : (state.scanned.has(nc.id) ? "#6c3fa8" : baseCol);
              ctx.fill(pPath);
              ctx.strokeStyle = "rgba(180,235,230,0.42)";
              ctx.lineWidth = 0.85;
              ctx.stroke(pPath);
            }
          }
        }

        // 3. BUILD EXACT DISSOLVED TECTONIC PLATE MASK FOR THE ACTIVE SEPARATED PLATE
        const plateCountries = countriesByPlate[activeBlockId] || [];
        let maskRings = (PLATE_MASKS && PLATE_MASKS[activeBlockId]) ? PLATE_MASKS[activeBlockId] : null;
        if (!maskRings || !maskRings.length) {
          maskRings = [];
          for (const c of plateCountries) for (const r of c.r) maskRings.push(r);
        }
        const platePath = buildRingsPath(maskRings, zInt, cxTile, cyTile, ts, false);

        // Glowing turquoise continental rift coastline around the separated plate
        ctx.save();
        ctx.lineJoin = "round";
        ctx.strokeStyle = "rgba(56,195,215,0.30)";
        ctx.lineWidth = Math.min(14, Math.max(5, 6 * (cZoom / 5.5)));
        ctx.stroke(platePath);
        ctx.strokeStyle = "rgba(130,238,242,0.58)";
        ctx.lineWidth = 1.8;
        ctx.stroke(platePath);
        ctx.restore();

        // 4. STRICT CLIP TO THE ACTIVE SEPARATED TECTONIC PLATE!
        //    Real OpenStreetMap terrain/roads/cities/buildings render ONLY inside this separated landmass!
        ctx.save();
        ctx.clip(platePath);

        // 4a. Base 2226 Country Fills (100% identical to 3D globe at z=5.35, fades smoothly into OSM!)
        const blk = BLOCKS[activeBlockId];
        const baseCol = blk ? `rgb(${blk.c22[0]},${blk.c22[1]},${blk.c22[2]})` : "#6b5c42";
        const osmAlpha = Math.max(0.18, Math.min(0.96, (cZoom - 5.15) / 2.2));

        if (osmAlpha < 0.95) {
          for (const c of plateCountries) {
            const cPath = buildRingsPath(c.r, zInt, cxTile, cyTile, ts, false);
            const isMine = c.id === state.homeId;
            const isScanned = state.scanned.has(c.id);
            ctx.fillStyle = isMine ? "#2b9e63" : (isScanned ? "#6c3fa8" : baseCol);
            ctx.fill(cPath);
          }
        }

        // 4b. REAL OPENSTREETMAP TILES (z=5..18) STRICTLY INSIDE THE CLIPPED PLATE
        const padPx = Math.abs(viewRot) > 0.01 ? Math.hypot(W, H) * 0.14 : 0;
        const halfCols = Math.ceil((W * 0.5 + padPx) / ts) + 1;
        const halfRows = Math.ceil((H * 0.5 + padPx) / ts) + 1;
        const baseX = Math.floor(cxTile), baseY = Math.floor(cyTile);

        ctx.save();
        ctx.globalAlpha = osmAlpha;
        if (nightTheme) {
          ctx.filter = "invert(88%) hue-rotate(192deg) saturate(1.26) brightness(1.06) contrast(1.06)";
        }
        for (let dx = -halfCols; dx <= halfCols; dx++) {
          for (let dy = -halfRows; dy <= halfRows; dy++) {
            const tx = baseX + dx, ty = baseY + dy;
            const px = W * 0.5 + (tx - cxTile) * ts;
            const py = H * 0.5 + (ty - cyTile) * ts;
            const entry = getTile(zInt, tx, ty, true);
            if (entry && entry.ready) {
              ctx.drawImage(entry.img, px, py, ts + 0.6, ts + 0.6);
            } else {
              drawParentFallback(zInt, tx, ty, px, py, ts);
            }
          }
        }
        ctx.restore();

        // 4c. Country Borders & Home-Country Tint INSIDE the plate (fades gently at street level)
        const borderFade = Math.max(0, Math.min(1, (12.5 - cZoom) / 4.5));
        if (borderFade > 0.03) {
          for (const c of plateCountries) {
            const cPath = buildRingsPath(c.r, zInt, cxTile, cyTile, ts, false);
            const isMine = c.id === state.homeId;
            const isScanned = state.scanned.has(c.id);
            if (isMine) {
              ctx.fillStyle = `rgba(43,158,99,${(0.24 * borderFade).toFixed(2)})`;
              ctx.fill(cPath);
              ctx.strokeStyle = `rgba(134,239,172,${(0.88 * borderFade).toFixed(2)})`;
              ctx.lineWidth = 2.0;
              ctx.stroke(cPath);
            } else if (isScanned) {
              ctx.fillStyle = `rgba(108,63,168,${(0.24 * borderFade).toFixed(2)})`;
              ctx.fill(cPath);
              ctx.strokeStyle = `rgba(216,180,254,${(0.75 * borderFade).toFixed(2)})`;
              ctx.lineWidth = 1.6;
              ctx.stroke(cPath);
            } else {
              ctx.strokeStyle = `rgba(215,245,235,${(0.36 * borderFade).toFixed(2)})`;
              ctx.lineWidth = 1.0;
              ctx.stroke(cPath);
            }
          }
        }

        ctx.restore(); // END ACTIVE PLATE CLIP MASK

        // 5. 2226 TACTICAL INFRASTRUCTURE NODES (appear when zoomed into metro/city level z >= 10.5)
        if (cZoom >= 10.5) {
          const nodes = getTacticalNodes(activeCountry);
          const nodeAlpha = Math.min(1, (cZoom - 10.5) / 1.5);
          ctx.save();
          ctx.globalAlpha = nodeAlpha;
          for (const n of nodes) {
            const nx = lon2tile(n.lng, zInt), ny = lat2tile(n.lat, zInt);
            const sx = W * 0.5 + (nx - cxTile) * ts;
            const sy = H * 0.5 + (ny - cyTile) * ts;
            if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;

            ctx.beginPath(); ctx.arc(sx, sy, 16, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(5,18,32,0.92)"; ctx.fill();
            ctx.strokeStyle = n.col; ctx.lineWidth = 2.2; ctx.stroke();
            ctx.font = "14px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText(n.icon, sx, sy + 1);
            ctx.font = "800 10.5px Tahoma,sans-serif";
            ctx.strokeStyle = "rgba(2,10,18,0.95)"; ctx.lineWidth = 3.5;
            ctx.strokeText(n.name, sx, sy + 26);
            ctx.fillStyle = "#f2f9fc"; ctx.fillText(n.name, sx, sy + 26);
          }
          ctx.restore();
        }

        ctx.restore(); // END VIEW ROTATION
      }
      requestAnimationFrame(renderCity);
    }
    requestAnimationFrame(renderCity);

    function screenDeltaToMapDelta(dx, dy) {
      const r = -getViewRotRad();
      const c = Math.cos(r), s = Math.sin(r);
      return [dx * c - dy * s, dx * s + dy * c];
    }

    const pts = new Map();
    let drag = null, pinch = null;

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
      updateCityChip();
    }

    canvas.addEventListener("pointerdown", e => {
      if (!state.cityMode) return;
      targetDive = null;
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
      if (!state.cityMode || !pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size >= 2 && pinch) {
        const a = [...pts.values()];
        const d = Math.max(1, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y));
        const mx = (a[0].x + a[1].x) * 0.5, my = (a[0].y + a[1].y) * 0.5;
        const nextZ = pinch.z + Math.log2(d / pinch.d);
        if (nextZ < MIN_EXIT_ZOOM) exitToMatchingGlobe();
        else zoomAroundScreenPoint(mx, my, nextZ);
      } else if (drag && drag.id === e.pointerId) {
        const [mdx, mdy] = screenDeltaToMapDelta(e.clientX - drag.sx, e.clientY - drag.sy);
        const zInt = Math.max(5, Math.min(18, Math.floor(cZoom)));
        const ts = TILE_SIZE * Math.pow(2, cZoom - zInt);
        cLng = tile2lon(lon2tile(drag.lng, zInt) - mdx / ts, zInt);
        cLat = Math.max(-82, Math.min(82, tile2lat(lat2tile(drag.lat, zInt) - mdy / ts, zInt)));
      }
    });

    const endPtr = e => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (pts.size === 1) {
        const [id, p] = [...pts.entries()][0];
        drag = { id, sx: p.x, sy: p.y, lng: cLng, lat: cLat };
      } else drag = null;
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
        themeBtn.textContent = nightTheme ? "☀️ حالت روز" : "🌙 حالت تاکتیکی";
      };
    }
    document.getElementById("exitCityBtn").onclick = () => exitToMatchingGlobe(true);

    function enter(country, realLng, realLat, initialZoom = 5.4, smoothDive = false, diveTargetZoom = 15.2) {
      activeCountry = country;
      activeBlockId = country ? country.b : "middle_east";
      cLng = realLng;
      cLat = realLat;
      cZoom = Math.max(MIN_EXIT_ZOOM + 0.05, Math.min(MAX_CITY_ZOOM, initialZoom));
      targetDive = smoothDive
        ? { sLng: realLng, sLat: realLat, sZ: Math.max(6.0, cZoom), eLng: realLng, eLat: realLat, eZ: diveTargetZoom, t0: performance.now(), dur: 1350 }
        : null;
      state.cityMode = true;
      layer.classList.add("active");
      layer.style.opacity = "1";
      updateCityChip();
    }

    function exitToMatchingGlobe(flyOutToSpace = false) {
      if (!state.cityMode) return;
      targetDive = null;
      state.cityMode = false;
      layer.style.opacity = "0";
      layer.classList.remove("active");
      if (activeCountry) {
        const drifted = FZ.driftedLngLat(cLng, cLat, activeCountry.b, state.driftP);
        state.camLng = drifted[0];
        state.camLat = drifted[1];
      }
      callbacks.onExitCityZoom(flyOutToSpace);
    }

    return { enter, exit: () => exitToMatchingGlobe(false), prewarm };
  };
})();
