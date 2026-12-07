(() => {
  "use strict";
  try { window.Telegram?.WebApp?.ready?.(); window.Telegram?.WebApp?.expand?.(); window.Telegram?.WebApp?.disableVerticalSwipes?.(); } catch {}

  const FZ = window.FZ = window.FZ || {};
  const { COUNTRIES, BLOCKS, META_FA, PROFILES, RULES } = window.FZ_DATA;
  const $ = id => document.getElementById(id);
  const fa = n => String(Math.floor(n)).replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[d]);

  const state = {
    phase: "intro", // intro | collapsing | playing
    cityMode: false,
    driftP: 0,
    homeId: "IRN",
    camLng: 48, camLat: 20, zoom: 1.0,
    targetCam: null,
    // Unified Grok + GPT normalized sovereign state (100-day season)
    day: 1,
    sb: 100,
    aqua: 100,
    energy: 100,
    ore: 60,
    compute: 18,
    food: 100,
    pu: 100,
    cohesion: 100,
    tiles: 14,
    quotaPct: 72,
    ph: 0,
    gd: 25.0,
    clusterN: 1,
    clusterFP: 0,
    techInfo: 2,
    aliveCount: COUNTRIES.length,
    nextWeaponDay: 1,
    contracts: [],
    activeFuses: [],
    scanned: new Set(),
    selectedCountry: null,
    reconArc: null,
    kesslerAlpha: 0,
    cloudAngle: 0
  };

  let toastTimer = null;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3400);
  }
  function setCassandra(msg) { $("cassandraText").textContent = msg; }

  function formatTehran(d) {
    try {
      return new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false
      }).format(d);
    } catch { return new Date(d.getTime() + 3.5 * 3600000).toISOString().slice(11, 19); }
  }
  function formatOffset(d, off) {
    const s = new Date(d.getTime() + off * 3600000);
    return `${String(s.getUTCHours()).padStart(2, "0")}:${String(s.getUTCMinutes()).padStart(2, "0")}:${String(s.getUTCSeconds()).padStart(2, "0")}`;
  }

  function getProfile(c) {
    if (!c) return { name: "—", cap: "—", tzOff: 0, tzStr: "UTC+0", plate: "—", pop: "—", resTxt: "—", weakness: "—", tension: "—" };
    const gp = PROFILES[c.id];
    const mf = META_FA[c.id];
    const hash = [...(c.id + c.n)].reduce((a, ch) => ((a * 31 + ch.charCodeAt(0)) >>> 0), 7);
    const tzOff = gp ? gp.tzOff : (mf ? mf.tz : Math.round(c.c[0] / 15));
    const tzStr = mf ? mf.tzStr : (tzOff >= 0 ? `UTC+${tzOff}` : `UTC${tzOff}`);
    const popM = c.p > 100000 ? (c.p / 1e6).toFixed(1) : (2.4 + (hash % 45) * 0.8).toFixed(1);
    const r = gp ? gp.res : {
      aqua: 3 + (hash % 7), geo_watts: 4 + ((hash >> 2) % 6),
      abyssal_ore: 3 + ((hash >> 4) % 7), compute: 3 + ((hash >> 6) % 7), stability: 5 + (hash % 4)
    };
    return {
      name: gp ? `${gp.fa} (${gp.title_2226})` : (mf ? mf.fa : `${c.n} (دولت بازمانده)`),
      cap: gp ? `مرکز ۲۲۲۶: ${gp.capital_2226}` : (mf ? `مرکز: ${mf.cap}` : "فلات مرتفع بازمانده"),
      tzOff, tzStr,
      plate: BLOCKS[c.b]?.label || "قطعه تکتونیکی آزاد",
      pop: `${fa(popM.split(".")[0])}.${fa(popM.split(".")[1])}M · PU=${fa(100)}`,
      resTxt: `💧${fa(r.aqua)} ⚡${fa(r.geo_watts)} 🪨${fa(r.abyssal_ore)} 🧠${fa(r.compute)}`,
      weakness: gp ? gp.weakness : "وابستگی شبکه انرژی به چاه‌های عمیق و مسیر کابل دریایی",
      tension: gp ? gp.tension.text : "تنش مرزی بر سر کریدورهای آب و تجارت اقیانوسی"
    };
  }

  function syncHud() {
    $("vSb").textContent = fa(state.sb);
    $("vAqua").textContent = fa(state.aqua);
    $("vEnergy").textContent = fa(state.energy);
    $("vCompute").textContent = fa(state.compute);
    $("vCoh").textContent = fa(state.cohesion);
    $("vDay").textContent = `${fa(state.day)}/۱۰۰`;
    $("vAlive").textContent = fa(state.aliveCount);
    $("vGd").textContent = state.gd.toFixed(1);
    const setBar = (id, val, max) => { const el = $(id); if (el) el.style.width = `${Math.max(4, Math.min(100, (val / max) * 100)).toFixed(0)}%`; };
    setBar("bSb", state.sb, 180);
    setBar("bAqua", state.aqua, 150);
    setBar("bEnergy", state.energy, 150);
    setBar("bCompute", state.compute, 50);
    setBar("bCoh", state.cohesion, 100);
  }

  function getCountryCurrentCenter(isoId, p = state.driftP) {
    const c = COUNTRIES.find(x => x.id === isoId) || COUNTRIES[0];
    return FZ.driftedLngLat(c.c[0], c.c[1], c.b, p);
  }

  function flyTo(lng, lat, z, dur = 1150, onDone = null) {
    state.targetCam = { sLng: state.camLng, sLat: state.camLat, sZ: state.zoom, eLng: lng, eLat: lat, eZ: z, t0: performance.now(), dur, onDone };
  }

  // ==================== شبیه‌ساز تیک روزانه (۱۰۰ روز فصل + فیوز ۷ روزه + پروتکل تخت) ====================
  function advanceSeasonDay(steps = 1) {
    for (let s = 0; s < steps; s++) {
      if (state.day >= 100) { toast("🏆 فصل ۱۰۰ روزه به پایان رسید!"); break; }
      state.day++;

      // Daily income & contract upkeep (GPT + Grok unified)
      const homeProf = PROFILES[state.homeId];
      const baseRes = homeProf ? homeProf.res : { aqua: 6, geo_watts: 7, compute: 6 };
      state.sb = Math.min(180, state.sb + 6);
      state.compute = Math.max(0, state.compute + Math.max(1, Math.round(baseRes.compute / 3)) - state.contracts.length);
      state.energy = Math.min(150, state.energy + Math.round(baseRes.geo_watts / 2));

      // Contract duration countdown
      for (let i = state.contracts.length - 1; i >= 0; i--) {
        state.contracts[i].turnsLeft--;
        if (state.contracts[i].turnsLeft <= 0) {
          const fin = state.contracts.splice(i, 1)[0];
          state.compute += 1;
          toast(`✅ قرارداد «${fin.name}» با وفاداری تمام شد (+۱ Compute).`);
        }
      }

      // Grok's Accounting Cluster FP pressure when N > 5
      if (state.clusterN > 5) {
        const M = state.day >= 56 ? 2.0 : 1.0;
        state.clusterFP = Math.min(100, state.clusterFP + (state.clusterN - 5) * 1.5 * M);
      }

      // Resolve 7-day Cassandra Fuses!
      for (let i = state.activeFuses.length - 1; i >= 0; i--) {
        const f = state.activeFuses[i];
        if (state.day >= f.detonateDay) {
          state.activeFuses.splice(i, 1);
          const backfireCoh = Math.round(4 * (1 + state.ph / 100));
          state.cohesion = Math.max(10, state.cohesion - backfireCoh);
          setCassandra(`💥 اجرای فیوز کاساندرا: «${f.weaponName}» به ${f.targetName} اصابت کرد! (بازگشت ضربه روی انسجام تو: -${fa(backfireCoh)})`);
          toast(`💥 «${f.weaponName}» روی ${f.targetName} اجرا شد!`);
        }
      }

      // Grok's Throne Protocol eliminations (Day 77->32, 84->16, 91->4, 96->2, 100->1)
      const shift = state.gd >= 70 ? 7 : 0;
      for (const th of RULES.throne_schedule) {
        if (state.day === th.execute - shift && state.aliveCount > th.max_alive) {
          state.aliveCount = th.max_alive;
          setCassandra(`👑 پروتکل تخت اجرا شد! سقف بازماندگان به ${fa(th.max_alive)} کشور کاهش یافت.`);
          toast(`👑 حذف پروتکل تخت: اکنون فقط ${fa(th.max_alive)} دولت در جهان باقی مانده‌اند!`);
        }
      }

      // Every 3 days (72h) Cassandra broadcast
      if (state.day % 3 === 0 && !state.activeFuses.length) {
        const hints = [
          "پژواک کاساندرا: تنش در حوضه آبریز شرق مدیترانه بالاست — دو پیمان مخفی در حال شکل‌گیری‌اند.",
          "پژواک کاساندرا: از روز ۴۲ بازپس‌گیری زمین‌های نجنگیده آغاز می‌شود؛ کمپرها اول غرق می‌شوند!",
          "پژواک کاساندرا: پنجره‌ی کسلر بالای عرض ۳۵ درجه باز شد — بهترین زمان برای ماهواره شناسایی."
        ];
        setCassandra(hints[(state.day / 3) % hints.length]);
      }
    }
    syncHud();
  }

  // ==================== پنجره Liquid Glass با تیزی اشاره‌گر ====================
  const redact = txt => `<span class="redacted">🔒 ${txt} <i class="rmask"></i></span>`;

  function closePopover() {
    state.selectedCountry = null;
    $("countryPopover").classList.remove("open");
  }

  function positionPopover() {
    const pop = $("countryPopover");
    if (!state.selectedCountry || !pop.classList.contains("open") || state.cityMode) return;
    const c = state.selectedCountry;
    const cur = FZ.driftedLngLat(c.c[0], c.c[1], c.b, state.driftP);
    const pt = globeEngine.projectToScreen(cur[0], cur[1]);
    if (!pt.visible) { pop.style.opacity = "0"; pop.style.pointerEvents = "none"; return; }
    pop.style.opacity = ""; pop.style.pointerEvents = "";
    const { W, H } = globeEngine.getSize();
    const pw = pop.offsetWidth || 302, ph = pop.offsetHeight || 280;
    const pad = 12, gap = 16, topSafe = 86, botSafe = 96;
    let place = "place-top", left = pt.x - pw / 2, top = pt.y - ph - gap;
    if (top < topSafe) { place = "place-bottom"; top = pt.y + gap; }
    left = Math.max(pad, Math.min(W - pw - pad, left));
    top = Math.max(topSafe, Math.min(H - botSafe - ph, top));
    pop.classList.remove("place-top", "place-bottom");
    pop.classList.add(place);
    pop.style.left = `${left.toFixed(1)}px`;
    pop.style.top = `${top.toFixed(1)}px`;
    pop.style.setProperty("--tail-x", `${Math.max(22, Math.min(pw - 22, pt.x - left)).toFixed(1)}px`);
  }

  function openCountryPopover(c) {
    state.selectedCountry = c;
    const prof = getProfile(c);
    const isMine = c.id === state.homeId;
    const isScanned = state.scanned.has(c.id);
    const canSee = isMine || isScanned;

    $("lgName").textContent = prof.name;
    $("lgCap").textContent = prof.cap;
    const badge = $("lgBadge");
    badge.className = "lg-badge " + (isMine ? "mine" : isScanned ? "scanned" : "");
    badge.textContent = isMine ? "قلمرو تو 👑" : (isScanned ? "رصد ماهواره‌ای 🛰️" : "رقیب (اطلاعات قفل)");
    $("lgTzLabel").textContent = `زمان محلی (${prof.tzStr})`;
    $("lgRift").textContent = prof.plate;

    ["cPop", "cWater", "cMil", "cSecret"].forEach(id => $(id).classList.toggle("classified", !canSee));
    if (canSee) {
      $("lgPop").textContent = prof.pop;
      $("lgWater").textContent = prof.resTxt;
      $("lgMil").textContent = prof.tension;
      $("lgSecret").textContent = prof.weakness;
    } else {
      $("lgPop").innerHTML = redact("جمعیت و PU");
      $("lgWater").innerHTML = redact("ظرفیت منابع ۱–۱۰");
      $("lgMil").innerHTML = redact("تنش و آمادگی دفاعی");
      $("lgSecret").innerHTML = redact("نقطه ضعف استراتژیک (مه جنگ)");
    }

    $("lgSpyBtn").style.display = isMine ? "none" : "";
    $("lgStrikeBtn").style.display = isMine ? "none" : "";
    $("lgNegBtn").textContent = isMine ? "🏙️ نمای شهری" : "🤝 مذاکره";

    $("countryPopover").classList.add("open");
    syncClocks();
    requestAnimationFrame(positionPopover);
  }

  function syncClocks() {
    const now = new Date();
    const teh = formatTehran(now);
    $("vTehran").textContent = teh;
    if (state.selectedCountry) {
      const prof = getProfile(state.selectedCountry);
      $("lgTehranTime").textContent = teh;
      $("lgLocalTime").textContent = formatOffset(now, prof.tzOff);
    }
  }
  setInterval(syncClocks, 1000);

  // ==================== انیمیشن ۵ ثانیه‌ای جدایش ۱۴ قطعه‌قاره ====================
  const TIMELINE_BEATS = [
    { at: 0.00, tag: "دسامبر ۲۰۲۶ · نقطه صفر", msg: "شورای امنیت فلج شد؛ بحران آب دیتاسنترها و اختلال تنگه هرمز اوج گرفت..." },
    { at: 0.20, tag: "۲۰۵۵ · چاه‌های عمق پرومتئوس", msg: "حفاری عمق ۱۸ کیلومتری روی گسل‌های قاره‌ای؛ کشف «اهرم تکتونیکی»!" },
    { at: 0.40, tag: "۲۰۷۹ · عملیات جدایش (THE SEVERANCE)", msg: "۱۴ قطعه‌قاره از هم شکافتند و در سرتاسر اقیانوس‌های زمین پخش شدند!" },
    { at: 0.68, tag: "۲۰۸۴ · شبِ کوری (فاجعهٔ کسلر)", msg: "هزاران ماهواره متلاشی شدند؛ مدار زمین در قفس مرگبار زباله‌های فضایی قفل شد!" },
    { at: 0.88, tag: "۲۲۲۶ · پروتکل تخت", msg: "فصل ۱۰۰ روزه آغاز می‌شود — از میان تمام دولت‌ها در پایان فقط ۱ برنده باقی می‌ماند." }
  ];

  function runFiveSecondCollapse() {
    if (state.phase === "collapsing") return;
    state.homeId = $("homeSelect").value;
    state.phase = "collapsing";
    state.targetCam = null;
    closePopover();
    $("introOverlay").classList.add("hidden");
    $("gameHud").classList.remove("active");
    $("collapseHud").classList.add("active");

    const DURATION = 5000, t0 = performance.now();
    const startLng = state.camLng, startLat = state.camLat;
    const targetHome = getCountryCurrentCenter(state.homeId, 1);

    function step(now) {
      const p = Math.min(1, (now - t0) / DURATION);
      $("yearCounter").textContent = Math.round(2026 + (p * p * 0.35 + p * 0.65) * 200);
      $("collapseBar").style.width = `${(p * 100).toFixed(1)}%`;
      let beat = TIMELINE_BEATS[0];
      for (const b of TIMELINE_BEATS) if (p >= b.at) beat = b;
      $("collapseTag").textContent = beat.tag;
      $("collapseMsg").textContent = beat.msg;

      const driftP = Math.max(0, Math.min(1, (p - 0.10) / 0.82));
      state.driftP = driftP;
      const spinLng = startLng + p * 75;
      const blend = p < 0.72 ? 0 : (p - 0.72) / 0.28;
      let dL = ((targetHome[0] - spinLng + 540) % 360) - 180;
      state.camLng = spinLng + dL * blend;
      state.camLat = startLat * (1 - p) + targetHome[1] * p;
      state.zoom = 0.94 + Math.sin(p * Math.PI) * 0.08;
            state.kesslerAlpha = p < 0.56 ? 0 : Math.min(1, (p - 0.56) / 0.32);

      if (p < 1) requestAnimationFrame(step);
      else {
                $("collapseHud").classList.remove("active");
        state.driftP = 1; state.kesslerAlpha = 1;
        state.phase = "playing";
        $("gameHud").classList.add("active");
        const homeObj = COUNTRIES.find(x => x.id === state.homeId);
        flyTo(targetHome[0], targetHome[1], 2.55, 1250, () => { if (homeObj) openCountryPopover(homeObj); });
        toast(`سال ۲۲۲۶ آغاز شد · روز ۱ از فصل ۱۰۰ روزه («${getProfile(homeObj).name}»).`);
      }
    }
    requestAnimationFrame(step);
  }

  // ==================== راه‌اندازی دو موتور کره ۳D و زوم پیوسته گوگل‌ارثی ====================
  let globeEngine = null;
  const cityZoom = FZ.initCityZoom(state, {
    getProfile,
    syncHud,
    toast,
    setCassandra,
    onExitCityZoom: (flyOut) => {
      if (globeEngine) {
        const exitMerc = (globeEngine.getHandoffZMerc ? globeEngine.getHandoffZMerc() : 5.1) - 0.25;
        const matchedZ = Math.max(1.2, Math.min(18.0, globeEngine.getGlobeZoomForMercator(exitMerc, state.camLat)));
        state.zoom = matchedZ;
        if (flyOut) flyTo(state.camLng, state.camLat, 2.2, 700);
      }
    }
  });

  globeEngine = FZ.initGlobeEngine(state, {
    onCountryTap: c => openCountryPopover(c),
    onOceanTap: () => closePopover(),
    onFrame: positionPopover,
    prewarmCityTiles: (lng, lat, z) => cityZoom.prewarm(lng, lat, z),
    enterCityZoom: (country, realLng, realLat, z, smoothDive = false) => {
      closePopover();
      cityZoom.enter(country, realLng, realLat, z, smoothDive);
    }
  });

  const helpers = {
    toast, setCassandra, syncHud, getProfile,
    flyToLandmark: (lm) => {
      closePopover();
      cityZoom.flyToLandmark(lm);
    }
  };

  function launchRecon() {
    const c = state.selectedCountry;
    if (!c || c.id === state.homeId) return;
    if (state.compute < 3) { toast("توان پردازش کافی نداری! (نیاز به ۳ 🧠)"); return; }
    state.compute -= 3; syncHud();
    const from = getCountryCurrentCenter(state.homeId, state.driftP);
    const to = FZ.driftedLngLat(c.c[0], c.c[1], c.b, state.driftP);
    state.reconArc = { from, to, t0: performance.now(), dur: 1150 };
    toast("🛰️ میکروماهواره شناسایی از شکاف کسلر عبور کرد...");
    setTimeout(() => {
      state.scanned.add(c.id);
      if (state.selectedCountry && state.selectedCountry.id === c.id) openCountryPopover(c);
      toast("📡 تصویربرداری کامل شد! نقطه ضعف مخفی و منابع کشور باز شد.");
      setTimeout(() => { state.reconArc = null; }, 1500);
    }, 1200);
  }

  function zoomIntoCountryCity(c) {
    if (!c) c = COUNTRIES.find(x => x.id === state.homeId);
    closePopover();
    const pt = FZ.CAP_COORDS[c.id] || c.c;
    // Smooth Google-Earth dive: starts at country level (z=6.2) and glides into streets & buildings (z=15.4)!
    cityZoom.enter(c, pt[0], pt[1], 6.2, true, 15.1);
  }

  // اتصال دکمه‌ها
  $("startCollapseBtn").onclick = runFiveSecondCollapse;
  $("nextDayBtn").onclick = () => advanceSeasonDay(1);
  $("replayIntroBtn").onclick = () => {
    cityZoom.exit(); closePopover();
    $("gameHud").classList.remove("active");
    $("introOverlay").classList.remove("hidden");
    state.phase = "intro"; state.driftP = 0; state.kesslerAlpha = 0; state.reconArc = null;
    flyTo(48, 20, 1.0, 900);
  };
  $("locateBtn").onclick = () => {
    cityZoom.exit();
    const hc = getCountryCurrentCenter(state.homeId, state.driftP);
    const ho = COUNTRIES.find(x => x.id === state.homeId);
    flyTo(hc[0], hc[1], 3.1, 950, () => { if (ho) openCountryPopover(ho); });
  };
  $("globeViewBtn").onclick = () => { cityZoom.exit(); closePopover(); flyTo(state.camLng, 14, 1.0, 900); };
  $("cityQuickBtn").onclick = () => zoomIntoCountryCity(state.selectedCountry || COUNTRIES.find(x => x.id === state.homeId));

  $("lgClose").onclick = closePopover;
  $("lgSpyBtn").onclick = launchRecon;
  $("lgCityBtn").onclick = () => zoomIntoCountryCity(state.selectedCountry);
  $("lgStrikeBtn").onclick = () => FZ.openArsenalModal(state, state.selectedCountry, helpers);
  $("lgNegBtn").onclick = () => {
    if (!state.selectedCountry) return;
    if (state.selectedCountry.id === state.homeId) zoomIntoCountryCity(state.selectedCountry);
    else FZ.openDoomsdayTable(state, getProfile(state.selectedCountry).name, helpers);
  };

  $("dockHome").onclick = () => $("locateBtn").click();
  $("dockCity").onclick = () => {
    if (state.cityMode) cityZoom.toggleBuildDrawer();
    else zoomIntoCountryCity(state.selectedCountry || COUNTRIES.find(x => x.id === state.homeId));
  };
  $("dockTable").onclick = () => FZ.openDoomsdayTable(state, state.selectedCountry ? getProfile(state.selectedCountry).name : "شورای منطقه‌ای", helpers);
  $("dockArsenal").onclick = () => FZ.openArsenalModal(state, state.selectedCountry, helpers);
  $("dockThrone").onclick = () => FZ.openThroneModal(state, helpers);
  $("dockCodex").onclick = () => FZ.openCodexModal(state, helpers);
  $("cassandraBar").onclick = () => FZ.openThroneModal(state, helpers);
  $("modalClose").onclick = () => $("modal").classList.remove("open");
  const mtc = $("modalTopClose"); if (mtc) mtc.onclick = () => $("modal").classList.remove("open");

  syncHud();
  syncClocks();
})();
