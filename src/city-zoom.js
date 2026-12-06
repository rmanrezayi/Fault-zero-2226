(() => {
  "use strict";
  const FZ = window.FZ = window.FZ || {};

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

  // Real capital coordinates for accurate city dive (never drops into empty desert!)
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
    const layer = document.getElementById("cityZoomLayer");
    const canvas = document.getElementById("cityCanvas");
    const ctx = canvas.getContext("2d", { alpha: false });

    const tileCache = new Map();
    const TILE_SIZE = 256;
    const MIN_EXIT_ZOOM = 5.15;
    const MAX_CITY_ZOOM = 18.4;

    let cLng = 51.389, cLat = 35.689, cZoom = 6.0;
    let targetDive = null; // Smooth Google-Earth zoom animation { sLng, sLat, sZ, eLng, eLat, eZ, t0, dur }
    let activeCountry = null;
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
      // 100% Free OpenStreetMap standard tiles (ZERO API KEY, z=5..18 shows countries -> provinces -> cities -> streets -> buildings!)
      entry.img.src = `https://tile.openstreetmap.org/${z}/${wx}/${y}.png`;
      if (tileCache.size > 420) {
        const firstKey = tileCache.keys().next().value;
        tileCache.delete(firstKey);
      }
      tileCache.set(key, entry);
      return entry;
    }

    // Pre-warm tiles around a coordinate before handoff so zoom-in is instant!
    function prewarm(lng, lat, z) {
      const zi = Math.max(5, Math.min(16, Math.round(z)));
      const tx = Math.floor(lon2tile(lng, zi));
      const ty = Math.floor(lat2tile(lat, zi));
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          getTile(zi, tx + dx, ty + dy, true);
        }
      }
    }

    // Draw parent tile cropped smoothly while child tile is still loading (Google Earth progressive refinement!)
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
          ctx.drawImage(
            pEntry.img,
            subX * srcW, subY * srcW, srcW, srcW,
            px, py, ts + 0.6, ts + 0.6
          );
          return true;
        }
      }
      return false;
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
        : "سطح کشور و مرزها";
      const prof = activeCountry ? callbacks.getProfile(activeCountry) : { name: "زمین ۲۲۲۶" };
      document.getElementById("cityChipTitle").textContent = `🏙️ ${prof.name} — ${scaleTxt}`;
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

        ctx.fillStyle = nightTheme ? "#091826" : "#dce6ec";
        ctx.fillRect(0, 0, W, H);

        const halfCols = Math.ceil(W / (2 * ts)) + 1;
        const halfRows = Math.ceil(H / (2 * ts)) + 1;
        const baseX = Math.floor(cxTile), baseY = Math.floor(cyTile);

        ctx.save();
        if (nightTheme) {
          // Crisp, readable tactical dark-atlas palette (roads, coastlines, parks & buildings clearly visible!)
          ctx.filter = "invert(88%) hue-rotate(192deg) saturate(1.30) brightness(1.08) contrast(1.06)";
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

        // Subtle atmospheric edge vignette in night mode
        if (nightTheme) {
          const vig = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.36, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
          vig.addColorStop(0, "rgba(0,0,0,0)");
          vig.addColorStop(1, "rgba(2,10,20,0.42)");
          ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
        }

        // Draw 2226 Tactical Infrastructure Nodes when zoomed into metro/city level (z >= 10.5)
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
            ctx.fillStyle = "rgba(5,18,32,0.90)"; ctx.fill();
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
      }
      requestAnimationFrame(renderCity);
    }
    requestAnimationFrame(renderCity);

    // Smooth Pan & Cursor-Centered Zoom (just like Google Earth!)
    const pts = new Map();
    let drag = null, pinch = null;

    function zoomAroundScreenPoint(screenX, screenY, newZ) {
      const zInt = Math.max(5, Math.min(18, Math.floor(cZoom)));
      const oldTs = TILE_SIZE * Math.pow(2, cZoom - zInt);
      const oldCx = lon2tile(cLng, zInt);
      const oldCy = lat2tile(cLat, zInt);
      // World coordinate under cursor BEFORE zoom
      const cursorTileX = oldCx + (screenX - W * 0.5) / oldTs;
      const cursorTileY = oldCy + (screenY - H * 0.5) / oldTs;
      const cursorLng = tile2lon(cursorTileX, zInt);
      const cursorLat = tile2lat(cursorTileY, zInt);

      cZoom = Math.min(MAX_CITY_ZOOM, newZ);

      // Keep cursorLng/cursorLat pinned right under screenX/screenY AFTER zoom!
      const nzInt = Math.max(5, Math.min(18, Math.floor(cZoom)));
      const newTs = TILE_SIZE * Math.pow(2, cZoom - nzInt);
      const newCurX = lon2tile(cursorLng, nzInt);
      const newCurY = lat2tile(cursorLat, nzInt);
      cLng = tile2lon(newCurX - (screenX - W * 0.5) / newTs, nzInt);
      cLat = Math.max(-82, Math.min(82, tile2lat(newCurY - (screenY - H * 0.5) / newTs, nzInt)));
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
        const zInt = Math.max(5, Math.min(18, Math.floor(cZoom)));
        const ts = TILE_SIZE * Math.pow(2, cZoom - zInt);
        cLng = tile2lon(lon2tile(drag.lng, zInt) - (e.clientX - drag.sx) / ts, zInt);
        cLat = Math.max(-82, Math.min(82, tile2lat(lat2tile(drag.lat, zInt) - (e.clientY - drag.sy) / ts, zInt)));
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

    // Smooth entry: if smoothDive=true (button click), gently dive from z=6.0 -> targetZoom!
    // If smoothDive=false (wheel scroll from globe), enter at EXACT matched z_merc with ZERO jump!
    function enter(country, realLng, realLat, initialZoom = 5.5, smoothDive = false, diveTargetZoom = 15.2) {
      activeCountry = country;
      cLng = realLng;
      cLat = realLat;
      cZoom = Math.max(MIN_EXIT_ZOOM + 0.05, Math.min(MAX_CITY_ZOOM, initialZoom));
      targetDive = smoothDive
        ? { sLng: realLng, sLat: realLat, sZ: Math.max(6.2, cZoom), eLng: realLng, eLat: realLat, eZ: diveTargetZoom, t0: performance.now(), dur: 1350 }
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
      // Return to exact drifted position & matched scale on the 3D globe!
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
