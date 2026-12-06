(() => {
  "use strict";
  const FZ = window.FZ = window.FZ || {};

  // Web Mercator helpers for OpenStreetMap real street & building tiles (Zoom 11..18 — ZERO API Key!)
  const lon2tile = (lon, z) => ((lon + 180) / 360) * Math.pow(2, z);
  const lat2tile = (lat, z) => {
    const r = (lat * Math.PI) / 180;
    return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * Math.pow(2, z);
  };
  const tile2lon = (x, z) => (x / Math.pow(2, z)) * 360 - 180;
  const tile2lat = (y, z) => {
    const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, z);
    return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  };

  FZ.initCityZoom = function(state, callbacks) {
    const layer = document.getElementById("cityZoomLayer");
    const canvas = document.getElementById("cityCanvas");
    const ctx = canvas.getContext("2d");

    const tileCache = new Map();
    const TILE_SIZE = 256;
    let cLng = 51.39, cLat = 35.69, cZoom = 14.5;
    let activeCountry = null;
    let W = 0, H = 0;

    function resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = Math.floor(W * dpr); canvas.height = Math.floor(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener("resize", resize);

    function getTile(z, x, y) {
      const maxT = Math.pow(2, z);
      const wx = ((x % maxT) + maxT) % maxT;
      if (y < 0 || y >= maxT) return null;
      const key = `${z}/${wx}/${y}`;
      if (tileCache.has(key)) return tileCache.get(key);
      const entry = { img: new Image(), ready: false, failed: false };
      entry.img.crossOrigin = "anonymous";
      entry.img.onload = () => { entry.ready = true; };
      entry.img.onerror = () => {
        // Automatic fallback to OpenStreetMap France if primary OSM tile is slow/blocked
        if (!entry.retried) {
          entry.retried = true;
          entry.img.src = `https://a.tile.openstreetmap.fr/osmfr/${z}/${wx}/${y}.png`;
        } else {
          entry.failed = true;
        }
      };
      // 100% Free OpenStreetMap tiles (ZERO API KEY — shows every real street, alley & building footprint at z15..z18!)
      entry.img.src = `https://tile.openstreetmap.org/${z}/${wx}/${y}.png`;
      if (tileCache.size > 260) {
        const firstKey = tileCache.keys().next().value;
        tileCache.delete(firstKey);
      }
      tileCache.set(key, entry);
      return entry;
    }

    // Build deterministic 2226 Tactical Infrastructure Markers around the real city center!
    function getTacticalNodes(country, baseLng, baseLat) {
      const isMine = country && country.id === state.homeId;
      const isScanned = country && state.scanned.has(country.id);
      if (!isMine && !isScanned) return [];
      return [
        { name: "گره تداوم (مرکز فرماندهی)", icon: "🏛️", dlng: 0.000, dlat: 0.000, col: "#4ade80" },
        { name: "چاه سنگ اَبَرداغ (عمق ۱۸کم)", icon: "⚡", dlng: 0.018, dlat: 0.011, col: "#f5c15d" },
        { name: "تأسیسات آب‌شیرین‌کن / قنات", icon: "💧", dlng: -0.021, dlat: 0.008, col: "#38bdf8" },
        { name: "خوشه پردازش کاساندرا", icon: "🧠", dlng: 0.012, dlat: -0.014, col: "#c084fc" },
        { name: "شبکه دفاع فارادی", icon: "🛡️", dlng: -0.014, dlat: -0.012, col: "#6be4dc" }
      ];
    }

    // Crisp Procedural 2.5D Urban Grid & Extruded Buildings fallback (displayed seamlessly under/before OSM tiles!)
    function drawProceduralUrbanFallback(z) {
      ctx.fillStyle = "#081724";
      ctx.fillRect(0, 0, W, H);
      const scale = Math.pow(2, z - 14) * 58;
      const ox = ((-cLng * 900) % scale + scale) % scale;
      const oy = ((cLat * 900) % scale + scale) % scale;

      // Secondary urban street grid
      ctx.strokeStyle = "rgba(107,228,220,0.12)";
      ctx.lineWidth = 1;
      for (let x = ox - scale; x < W + scale; x += scale) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      }
      for (let y = oy - scale; y < H + scale; y += scale) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }

      // Procedural 2.5D city building footprints when zoomed close
      if (z >= 14.5) {
        ctx.fillStyle = "rgba(30,68,94,0.52)";
        ctx.strokeStyle = "rgba(107,228,220,0.22)";
        ctx.lineWidth = 1;
        const step = Math.max(26, scale * 0.5);
        for (let gx = ox; gx < W; gx += step) {
          for (let gy = oy; gy < H; gy += step) {
            const h = Math.abs(Math.sin(gx * 0.13 + gy * 0.29));
            if (h < 0.25) continue;
            const bw = step * (0.45 + h * 0.32), bh = step * (0.42 + (1 - h) * 0.32);
            ctx.fillRect(gx + 4, gy + 4, bw, bh);
            ctx.strokeRect(gx + 4, gy + 4, bw, bh);
          }
        }
      }
    }

    function updateCityChip() {
      const zInt = Math.round(cZoom);
      const scaleTxt = zInt >= 17 ? "سطح ساختمان‌ها و کوچه‌ها" : (zInt >= 15 ? "سطح محلات و خیابان‌ها" : (zInt >= 13 ? "بافت کلان‌شهر" : "سطح ناحیه"));
      const prof = activeCountry ? callbacks.getProfile(activeCountry) : { name: "شهر واقعی" };
      document.getElementById("cityChipTitle").textContent = `🏙️ ${prof.name} — ${scaleTxt}`;
      document.getElementById("cityZoomVal").textContent = `زوم ${zInt}/18`;
    }

    function renderCity() {
      if (state.cityMode) {
        const zInt = Math.max(11, Math.min(18, Math.round(cZoom)));
        const scaleFactor = Math.pow(2, cZoom - zInt);
        const ts = TILE_SIZE * scaleFactor;
        const cxTile = lon2tile(cLng, zInt);
        const cyTile = lat2tile(cLat, zInt);

        drawProceduralUrbanFallback(cZoom);

        // Draw real OpenStreetMap streets & buildings with dark tactical night-vision filter (ZERO API Key!)
        const halfCols = Math.ceil(W / (2 * ts)) + 1;
        const halfRows = Math.ceil(H / (2 * ts)) + 1;
        const baseX = Math.floor(cxTile), baseY = Math.floor(cyTile);

        ctx.save();
        ctx.filter = "invert(93%) hue-rotate(188deg) saturate(1.15) brightness(0.92) contrast(1.08)";
        for (let dx = -halfCols; dx <= halfCols; dx++) {
          for (let dy = -halfRows; dy <= halfRows; dy++) {
            const tx = baseX + dx, ty = baseY + dy;
            const entry = getTile(zInt, tx, ty);
            if (entry && entry.ready) {
              const px = W * 0.5 + (tx - cxTile) * ts;
              const py = H * 0.5 + (ty - cyTile) * ts;
              ctx.drawImage(entry.img, px, py, ts + 0.5, ts + 0.5);
            }
          }
        }
        ctx.restore();

        // Tactical 2226 HUD scan vignette
        const vig = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.35, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
        vig.addColorStop(0, "rgba(0,0,0,0)");
        vig.addColorStop(1, "rgba(2,10,20,0.58)");
        ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);

        // Draw 2226 Strategic Infrastructure Nodes over the real streets & buildings!
        const originLng = activeCountry ? activeCountry.c[0] : cLng;
        const originLat = activeCountry ? activeCountry.c[1] : cLat;
        const nodes = getTacticalNodes(activeCountry, originLng, originLat);
        for (const n of nodes) {
          const nx = lon2tile(originLng + n.dlng, zInt);
          const ny = lat2tile(originLat + n.dlat, zInt);
          const sx = W * 0.5 + (nx - cxTile) * ts;
          const sy = H * 0.5 + (ny - cyTile) * ts;
          if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;

          ctx.save();
          ctx.beginPath(); ctx.arc(sx, sy, 17, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(5,18,32,0.88)"; ctx.fill();
          ctx.strokeStyle = n.col; ctx.lineWidth = 2.2; ctx.stroke();
          ctx.font = "15px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(n.icon, sx, sy + 1);
          ctx.font = "800 10.5px Tahoma,sans-serif";
          ctx.strokeStyle = "rgba(2,10,18,0.95)"; ctx.lineWidth = 3.5;
          ctx.strokeText(n.name, sx, sy + 27);
          ctx.fillStyle = "#f2f9fc"; ctx.fillText(n.name, sx, sy + 27);
          ctx.restore();
        }
      }
      requestAnimationFrame(renderCity);
    }
    requestAnimationFrame(renderCity);

    // Pan & Zoom interactions inside Deep Urban View (Zooming out < 11 returns smoothly to 3D Globe!)
    const pts = new Map();
    let drag = null, pinch = null;

    canvas.addEventListener("pointerdown", e => {
      if (!state.cityMode) return;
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
        cZoom = pinch.z + Math.log2(d / pinch.d);
        if (cZoom < 10.7) exit();
        else { cZoom = Math.min(18.4, cZoom); updateCityChip(); }
      } else if (drag && drag.id === e.pointerId) {
        const zInt = Math.max(11, Math.min(18, Math.round(cZoom)));
        const ts = TILE_SIZE * Math.pow(2, cZoom - zInt);
        const startX = lon2tile(drag.lng, zInt);
        const startY = lat2tile(drag.lat, zInt);
        cLng = tile2lon(startX - (e.clientX - drag.sx) / ts, zInt);
        cLat = Math.max(-82, Math.min(82, tile2lat(startY - (e.clientY - drag.sy) / ts, zInt)));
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
      cZoom += -e.deltaY * 0.0022;
      if (cZoom < 10.7) exit();
      else { cZoom = Math.min(18.4, cZoom); updateCityChip(); }
    }, { passive: false });

    document.getElementById("cityZoomIn").onclick = () => { cZoom = Math.min(18.2, cZoom + 1.2); updateCityChip(); };
    document.getElementById("cityZoomOut").onclick = () => { cZoom -= 1.2; if (cZoom < 10.7) exit(); else updateCityChip(); };
    document.getElementById("exitCityBtn").onclick = exit;

    function enter(country, realLng, realLat, initialZoom = 15.2) {
      activeCountry = country;
      cLng = realLng;
      cLat = realLat;
      cZoom = initialZoom;
      state.cityMode = true;
      layer.classList.add("active");
      updateCityChip();
    }

    function exit() {
      if (!state.cityMode) return;
      state.cityMode = false;
      layer.classList.remove("active");
      state.zoom = 3.2;
      callbacks.onExitCityZoom();
    }

    return { enter, exit };
  };
})();
