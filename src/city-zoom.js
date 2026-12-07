(() => {
  "use strict";
  const FZ = window.FZ = window.FZ || {};
  const D2R = Math.PI / 180;
  const STORAGE_KEY = "fz2226_builds_v7";
  const WORLD_RING_CCW = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];

  const fa = n => String(Math.round(n)).replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[d]);
  function transpose3(M) {
    return [M[0],M[3],M[6], M[1],M[4],M[7], M[2],M[5],M[8]];
  }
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

  // Persian display names for key cities listed in English in cities.json
  const CITY_FA_MAP = {
    "Baku": "باکو", "Tbilisi": "تفلیس", "Yerevan": "ایروان", "Ashgabat": "عشق‌آباد",
    "Doha": "دوحه", "Manama": "منامه", "Muscat": "مسقط", "Amman": "امان",
    "Beirut": "بیروت", "Kuwait City": "کویت", "Sanaa": "صنعا", "Nicosia": "نیکوزیا",
    "Kyoto": "کیوتو", "Shanghai": "شانگهای", "Hong Kong": "هنگ‌کنگ", "Taipei": "تایپه",
    "Mumbai": "بمبئی", "Kolkata": "کلکته", "Dhaka": "داکا", "Jakarta": "جاکارتا",
    "Singapore": "سنگاپور", "Bangkok": "بانکوک", "Hanoi": "هانوی", "Manila": "مانیل",
    "Sydney": "سیدنی", "Melbourne": "ملبورن", "Auckland": "اوکلند",
    "Los Angeles": "لس‌آنجلس", "San Francisco": "سانفرانسیسکو", "Chicago": "شیکاگو",
    "Miami": "میامی", "Houston": "هیوستون", "Washington,  D.C.": "واشنگتن",
    "Toronto": "تورنتو", "Vancouver": "ونکوور", "Ottawa": "اتاوا",
    "Rio de Janeiro": "ریودوژانیرو", "Lima": "لیما", "Athens": "آتن",
    "Kyiv": "کی‌یف", "Warsaw": "ورشو", "Prague": "پراگ", "Budapest": "بوداپست",
    "Lisbon": "لیسبون", "Stockholm": "استکهلم", "Dublin": "دوبلین",
    "Cape Town": "کیپ‌تاون", "Algiers": "الجزیره", "Tunis": "تونس",
    "Rabat": "رباط", "Tripoli": "طرابلس", "Khartoum": "خارطوم", "Tashkent": "تاشکند"
  };

  FZ.CAP_COORDS = {
    IRN: [51.389, 35.689], TUR: [32.859, 39.933], DEU: [13.405, 52.520],
    USA: [-74.006, 40.713], CHN: [116.407, 39.904], RUS: [37.617, 55.755],
    JPN: [139.753, 35.685], ETH: [38.746, 9.030], IND: [77.209, 28.614],
    BRA: [-43.173, -22.907], GBR: [-0.127, 51.507], FRA: [2.352, 48.856],
    EGY: [31.235, 30.044], SAU: [46.675, 24.713], IRQ: [44.366, 33.315],
    PAK: [73.047, 33.684], IDN: [106.845, -6.208], AUS: [151.209, -33.868],
    ZAF: [28.047, -26.204], NGA: [3.379, 6.524], KOR: [126.978, 37.566],
    GRC: [23.727, 37.983], POL: [21.012, 52.230], COL: [-74.072, 4.711],
    ARG: [-58.381, -34.603], SWE: [18.068, 59.329], KEN: [36.821, -1.292],
    NLD: [4.904, 52.367], CHL: [-70.669, -33.448], MEX: [-99.133, 19.432],
    ITA: [12.496, 41.902], NOR: [10.752, 59.913], ESP: [-3.703, 40.416],
    PAN: [-79.519, 8.982], CAN: [-79.383, 43.653], AFG: [69.172, 34.555]
  };

  const BUILD_DEFS = {
    clear:   { name: "پاکسازی آوار",       icon: "🧹", cost: -5, auraM: 0,   col: "#94a3b8", desc: "پاکسازی ویرانه و بازیابی +۵ بودجه (SB) از ضایعات فلزی" },
    water:   { name: "قنات عمق و آب‌ساز",   icon: "💧", cost: 15, auraM: 650, col: "#38bdf8", desc: "+۱۴ آب شیرین · احیای محله و اعزام تانکر آب" },
    power:   { name: "ژئوترمال ۱۸کم",       icon: "⚡", cost: 18, auraM: 900, col: "#f5c15d", desc: "+۱۶ انرژی · روشن‌کردن خیابان‌ها و برج‌های اطراف" },
    housing: { name: "مجتمع مسکونی نو",     icon: "🏘️", cost: 20, auraM: 550, col: "#4ade80", desc: "+۸ انسجام · اسکان بازماندگان در برج‌های سبز ۲۲۲۶" },
    farm:    { name: "گلخانه هیدروپونیک",   icon: "🌿", cost: 16, auraM: 600, col: "#22c55e", desc: "+۱۰ آب/غذا و +۵ انسجام · گنبد کشاورزی عمودی" },
    defense: { name: "برج دفاع فارادی",     icon: "🛡️", cost: 22, auraM: 850, col: "#6be4dc", desc: "+۴ پردازش و +۶ انسجام · سپر الکترومغناطیسی منطقه" },
    depot:   { name: "مرکز لجستیک و کاروان", icon: "🚚", cost: 12, auraM: 700, col: "#fb923c", desc: "مرمت مسیر و اعزام خودروهای نظامی و امدادی جدید" }
  };

  const REGION_CRISES = {
    middle_east:   { badge: "🏜️ خشکسالی فلات و گسل",  pill: "crit", desc: "کم‌آبی شدید فلات، طوفان ریزگرد و تنش خطوط انرژی عمق." },
    main_africa:   { badge: "🌪️ طوفان شن و گرمای بحرانی", pill: "crit", desc: "پیشروی صحرا، گرمای فرسایشی و بحران دسترسی به آب شیرین." },
    east_africa:   { badge: "🌋 گسل کافتی شرق آفریقا", pill: "crit", desc: "گسترش شکاف تکتونیکی شرق آفریقا و فعالیت آتشفشانی منطقه." },
    south_africa:  { badge: "⚡ خاموشی شبکه و خشکسالی", pill: "warn", desc: "افت ذخایر آب حوضه جنوبی و فشار بر زیرساخت انرژی." },
    west_europe:   { badge: "🌊 طغیان ساحلی و زمستان کسلر", pill: "warn", desc: "پیشروی دریای شمال/مدیترانه و افت شدید دما زیر قفس کسلر." },
    eurasia_north: { badge: "❄️ یخبندان دائمی کسلر",   pill: "crit", desc: "کاهش نور خورشید، زمستان طولانی و فرسایش خطوط انتقال انرژی." },
    india_block:   { badge: "🔥 گرمای مرطوب و موسمی",  pill: "crit", desc: "موج‌های گرمای مرگبار، فشار جمعیتی و طوفان‌های سهمگین اقیانوسی." },
    east_asia:     { badge: "🌋 حلقهٔ آتش و دیوارآبی", pill: "crit", desc: "زلزله‌های فرورانش آرام و محاصرهٔ کلان‌شهرهای ساحلی پشت دیوارآبی." },
    se_asia:       { badge: "🌊 غرقاب مجمع‌الجزایر",    pill: "crit", desc: "بالا آمدن ۲۸ متری آب و بازپس‌گیری شهرها توسط جنگل‌های جهش‌یافته." },
    australia_nz:  { badge: "🔥 اَبَرحریق و خشکی قاره", pill: "crit", desc: "آتش‌سوزی‌های گسترده و انزوای کامل اقیانوسی." },
    north_america: { badge: "🌊 دیوارآبی و گسل‌های غربی", pill: "crit", desc: "غرقاب سواحل شرقی اطلس، گسل سن‌آندریاس در غرب و بحران شبکه برق." },
    south_america: { badge: "🔥 نابودی آمازون و گسل آند", pill: "crit", desc: "تغییر اقلیم ناشی از خاکستر آمازون و زلزله‌های رشته‌کوه آند." },
    arctic_west:   { badge: "❄️ یخبندان و شکاف قطبی",  pill: "warn", desc: "ذوب و یخبندان ناپایدار، انزوای تدارکاتی و تاریکی قطبی." },
    antarctica:    { badge: "❄️ سرمای مطلق و شکاف یخ",  pill: "warn", desc: "ناپایداری صفحات یخی و پایگاه‌های پژوهشی منزوی." }
  };

  const REGION_FAUNA = {
    middle_east: "desert", main_africa: "desert", australia_nz: "desert",
    south_africa: "savanna", east_africa: "savanna",
    west_europe: "forest", east_asia: "forest", north_america: "forest",
    india_block: "jungle", se_asia: "jungle", south_america: "jungle",
    eurasia_north: "tundra", arctic_west: "tundra", antarctica: "tundra"
  };

  const EMPTY_FC = { type: "FeatureCollection", features: [] };

  // Helper: fetch JSON with strict timeout so slow/blocked CDNs fail fast
  async function fetchJsonTimeout(url, ms = 4200) {
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), ms);
    try {
      const res = await fetch(url, { signal: ctrl.signal, mode: "cors" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } finally {
      clearTimeout(tid);
    }
  }

  // Probe real Vector Tile providers in order (CARTO Global Vector -> OpenFreeMap Vector -> Styled CARTO Raster Failsafe)
  async function probeVectorProvider(skipIds = new Set()) {
    // Provider A: CARTO Free Global Vector Tiles (Fastly/Cloudflare CDN — works reliably behind Opera VPN!)
    if (!skipIds.has("carto_vec")) {
      try {
        const st = await fetchJsonTimeout("https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json", 4200);
        const srcObj = st.sources && (st.sources.carto || Object.values(st.sources).find(s => s.type === "vector"));
        if (srcObj) {
          let vecSource = { type: "vector", maxzoom: srcObj.maxzoom || 14 };
          if (Array.isArray(srcObj.tiles) && srcObj.tiles.length) {
            vecSource.tiles = srcObj.tiles;
          } else if (srcObj.url) {
            const tj = await fetchJsonTimeout(srcObj.url, 3800);
            if (Array.isArray(tj.tiles) && tj.tiles.length) {
              vecSource.tiles = tj.tiles;
              vecSource.maxzoom = tj.maxzoom || 14;
            } else {
              vecSource.url = srcObj.url;
            }
          }
          if (vecSource.tiles || vecSource.url) {
            return {
              id: "carto_vec",
              label: "وکتوری ۳D",
              kind: "vector",
              source: vecSource,
              glyphs: st.glyphs || "https://tiles.basemaps.cartocdn.com/fonts/{fontstack}/{range}.pbf",
              fontReg: ["Open Sans Regular", "Noto Sans Regular"],
              fontBold: ["Open Sans Bold", "Noto Sans Bold"]
            };
          }
        }
      } catch {}
    }

    // Provider B: OpenFreeMap Global Vector Tiles (OpenMapTiles schema, 100% free, no API key)
    if (!skipIds.has("ofm_vec")) {
      try {
        const tj = await fetchJsonTimeout("https://tiles.openfreemap.org/planet", 4200);
        if (Array.isArray(tj.tiles) && tj.tiles.length) {
          return {
            id: "ofm_vec",
            label: "وکتوری ۳D",
            kind: "vector",
            source: { type: "vector", tiles: tj.tiles, maxzoom: tj.maxzoom || 14 },
            glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
            fontReg: ["Noto Sans Regular"],
            fontBold: ["Noto Sans Bold"]
          };
        }
      } catch {}
    }

    // Provider C: Ultimate Failsafe — Styled CARTO Dark Raster inside MapLibre (zero blank screens ever!)
    return {
      id: "carto_raster",
      label: "نقشه پشتیبان ۲۲۲۶",
      kind: "raster",
      source: {
        type: "raster",
        tiles: [
          "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
          "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png",
          "https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png"
        ],
        tileSize: 256,
        maxzoom: 19
      },
      glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
      fontReg: ["Noto Sans Regular"],
      fontBold: ["Noto Sans Bold"]
    };
  }

  FZ.initCityZoom = function(state, callbacks) {
    const { COUNTRIES, CITIES, BLOCKS, PROFILES, META_FA } = window.FZ_DATA;
    const V7 = window.FZ_V7_DATA || { PLATE_MASKS_V7: {}, FLOOD_ZONES: [], CITY_CRISES: {}, WORLD_LANDMARKS: [] };
    const { PLATE_MASKS_V7, FLOOD_ZONES, CITY_CRISES, WORLD_LANDMARKS } = V7;

    const layer = document.getElementById("cityZoomLayer");
    const mapContainer = document.getElementById("maplibreContainer");
    const fxCanvas = document.getElementById("cityFxCanvas");
    const fctx = fxCanvas.getContext("2d");

    // Persist GPS-anchored player builds
    state.cityBuildsV7 = state.cityBuildsV7 || {};
    state.cityBuilds = state.cityBuilds || {};
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved && typeof saved === "object") Object.assign(state.cityBuildsV7, saved);
    } catch {}
    function persistBuilds() {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.cityBuildsV7)); } catch {}
    }

    // Index countries & cities by plate
    const countriesByPlate = {};
    for (const c of COUNTRIES) (countriesByPlate[c.b] = countriesByPlate[c.b] || []).push(c);

    const citiesByPlate = {};
    const allCities = [];
    const seenKeys = new Set();
    function addCityEntry(rawName, lng, lat, b, tier, flooded, countryId) {
      const k = `${Math.round(lng * 4)}_${Math.round(lat * 4)}`;
      if (seenKeys.has(k)) return;
      seenKeys.add(k);
      const name = CITY_FA_MAP[rawName] || rawName;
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

    function getCrisisForCity(city) {
      if (!city) return REGION_CRISES[activeBlockId] || REGION_CRISES.middle_east;
      const exact = CITY_CRISES[city.name];
      if (exact) return exact;
      for (const key in CITY_CRISES) {
        if (city.name.includes(key) || key.includes(city.name)) return CITY_CRISES[key];
      }
      if (city.flooded) {
        return { badge: "🌊 غرقاب ۲۸متری و دیوارآبی", pill: "crit", desc: "زیر آب رفتن بخش‌های ساحلی و نبرد برای حفظ دیوارآبی شهر." };
      }
      return REGION_CRISES[city.b] || REGION_CRISES.middle_east;
    }

    function getCityRecoveryPct(city) {
      if (!city) return 14;
      const list = state.cityBuildsV7[city.id] || [];
      let pts = 14;
      for (const item of list) pts += (item.type === "clear" ? 4 : 11);
      return Math.min(100, pts);
    }

    function findNearestCityOnPlate(lng, lat, bid) {
      const list = citiesByPlate[bid] || allCities;
      let best = list[0], bestD = 1e9;
      for (const ct of list) {
        const d = (ct.lng - lng) ** 2 + (ct.lat - lat) ** 2;
        if (d < bestD) { bestD = d; best = ct; }
      }
      return best;
    }

    // ===================== HIGH-CONTRAST 2226 POST-APOCALYPTIC MAPLIBRE STYLE BUILDER =====================
    function buildApocStyle(provider, night) {
      const landBg     = night ? "#1f1c18" : "#594a39";
      const woodCol    = night ? "#1a3827" : "#2f5439";
      const grassCol   = night ? "#283324" : "#4f593b";
      const sandCol    = night ? "#3d3020" : "#7a603f";
      const iceCol     = night ? "#485d6b" : "#89a1b0";
      const urbanCol   = night ? "#2a2724" : "#615649";
      const waterCol   = night ? "#072a45" : "#114970";
      const riverCol   = night ? "#0f4769" : "#1a6591";
      const roadMinor  = night ? "#3b3833" : "#4a433c";
      const roadSec    = night ? "#4a4339" : "#3b352f";
      const roadMajor  = night ? "#13171d" : "#26221e";
      const roadCase   = night ? "#7a6144" : "#8c6d46";
      const roadDash   = night ? "#f5c15d" : "#fde047";
      const bridgeCol  = night ? "#64748b" : "#78716c";
      const oceanDeep  = night ? "#041628" : "#0b3252";
      const labelMain  = night ? "#f5ebd8" : "#fffbeb";
      const labelHalo  = night ? "#090f16" : "#221a12";
      const bldLow     = night ? "#474038" : "#756757";
      const bldMid     = night ? "#5c5348" : "#877664";
      const bldTall    = night ? "#3b5066" : "#586878";

      const sources = {
        "flood-zones-src":       { type: "geojson", data: EMPTY_FC },
        "plate-borders-src":     { type: "geojson", data: EMPTY_FC },
        "shallow-rift-mask-src": { type: "geojson", data: EMPTY_FC },
        "deep-ocean-mask-src":   { type: "geojson", data: EMPTY_FC },
        "rift-edge-src":         { type: "geojson", data: EMPTY_FC },
        "drifted-neighbors-src": { type: "geojson", data: EMPTY_FC }
      };

      const layers = [
        { id: "bg-land", type: "background", paint: { "background-color": landBg } }
      ];

      if (provider.kind === "vector") {
        sources.basemap_vec = provider.source;
        const fReg = provider.fontReg;
        const fBold = provider.fontBold;

        layers.push(
          // 1. REAL EARTH BIOMES & LANDCOVER RE-STYLED FOR 2226
          { id: "lc-sand", type: "fill", source: "basemap_vec", "source-layer": "landcover",
            filter: ["match", ["get", "class"], ["sand", "rock"], true, false],
            paint: { "fill-color": sandCol, "fill-opacity": 0.78 } },
          { id: "lc-grass", type: "fill", source: "basemap_vec", "source-layer": "landcover",
            filter: ["match", ["get", "class"], ["grass", "farmland", "wetland"], true, false],
            paint: { "fill-color": grassCol, "fill-opacity": 0.65 } },
          { id: "lc-wood", type: "fill", source: "basemap_vec", "source-layer": "landcover",
            filter: ["==", ["get", "class"], "wood"],
            paint: { "fill-color": woodCol, "fill-opacity": 0.88 } },
          { id: "lc-ice", type: "fill", source: "basemap_vec", "source-layer": "landcover",
            filter: ["==", ["get", "class"], "ice"],
            paint: { "fill-color": iceCol, "fill-opacity": 0.80 } },
          { id: "lu-urban", type: "fill", source: "basemap_vec", "source-layer": "landuse",
            filter: ["match", ["get", "class"], ["residential", "commercial", "industrial", "suburb", "neighbourhood"], true, false],
            paint: { "fill-color": urbanCol, "fill-opacity": 0.72 } },
          { id: "lu-park", type: "fill", source: "basemap_vec", "source-layer": "park",
            paint: { "fill-color": woodCol, "fill-opacity": 0.62 } },
          { id: "lu-military", type: "fill", source: "basemap_vec", "source-layer": "landuse",
            filter: ["==", ["get", "class"], "military"],
            paint: { "fill-color": "#4f2124", "fill-opacity": 0.58 } },

          // 2. REAL OCEANS, BAYS, RIVERS & CANALS
          { id: "water-fill", type: "fill", source: "basemap_vec", "source-layer": "water",
            paint: { "fill-color": waterCol } },
          { id: "water-shore", type: "line", source: "basemap_vec", "source-layer": "water",
            paint: { "line-color": "rgba(56,189,248,0.42)", "line-width": 1.2 } },
          { id: "waterway-line", type: "line", source: "basemap_vec", "source-layer": "waterway",
            paint: {
              "line-color": riverCol,
              "line-width": ["interpolate", ["linear"], ["zoom"], 6, 1.0, 12, 3.0, 16, 7.5]
            } },

          // 3. REAL STREETS, HIGHWAYS, RAILWAYS & BRIDGES (High-contrast weathered 2226 roads!)
          { id: "roads-rail", type: "line", source: "basemap_vec", "source-layer": "transportation",
            minzoom: 9.5, filter: ["==", ["get", "class"], "rail"],
            paint: { "line-color": "#785f47", "line-width": 1.3, "line-dasharray": [4, 4] } },
          { id: "roads-minor", type: "line", source: "basemap_vec", "source-layer": "transportation",
            minzoom: 11, filter: ["match", ["get", "class"], ["minor", "service", "track", "path"], true, false],
            paint: {
              "line-color": roadMinor,
              "line-width": ["interpolate", ["exponential", 1.5], ["zoom"], 11.5, 0.9, 15, 3.6, 18, 11]
            } },
          { id: "roads-secondary", type: "line", source: "basemap_vec", "source-layer": "transportation",
            minzoom: 8, filter: ["match", ["get", "class"], ["secondary", "tertiary"], true, false],
            paint: {
              "line-color": roadSec,
              "line-width": ["interpolate", ["exponential", 1.5], ["zoom"], 8.5, 1.0, 13, 3.4, 17, 13]
            } },
          { id: "roads-primary-casing", type: "line", source: "basemap_vec", "source-layer": "transportation",
            minzoom: 5.5, filter: ["match", ["get", "class"], ["primary", "trunk", "motorway"], true, false],
            paint: {
              "line-color": roadCase,
              "line-width": ["interpolate", ["exponential", 1.5], ["zoom"], 6, 2.0, 11, 5.2, 16, 17]
            } },
          { id: "roads-primary", type: "line", source: "basemap_vec", "source-layer": "transportation",
            minzoom: 5.5, filter: ["match", ["get", "class"], ["primary", "trunk", "motorway"], true, false],
            paint: {
              "line-color": roadMajor,
              "line-width": ["interpolate", ["exponential", 1.5], ["zoom"], 6, 1.2, 11, 3.4, 16, 13]
            } },
          { id: "roads-motorway-dash", type: "line", source: "basemap_vec", "source-layer": "transportation",
            minzoom: 7, filter: ["match", ["get", "class"], ["motorway", "trunk", "primary"], true, false],
            paint: {
              "line-color": roadDash,
              "line-opacity": 0.68,
              "line-width": ["interpolate", ["linear"], ["zoom"], 7, 0.7, 15, 1.7],
              "line-dasharray": [5, 5]
            } },
          { id: "roads-bridge", type: "line", source: "basemap_vec", "source-layer": "transportation",
            minzoom: 10.5, filter: ["==", ["get", "brunnel"], "bridge"],
            paint: {
              "line-color": bridgeCol,
              "line-width": ["interpolate", ["exponential", 1.5], ["zoom"], 11, 2.4, 16, 13]
            } },

          // 4. REAL 3D EXTRUDED POST-APOCALYPTIC BUILDINGS OF EVERY CITY ON EARTH!
          { id: "buildings-2d", type: "fill", source: "basemap_vec", "source-layer": "building",
            minzoom: 11.5, maxzoom: 13.0,
            paint: { "fill-color": bldLow, "fill-opacity": 0.80 } },
          { id: "buildings-3d", type: "fill-extrusion", source: "basemap_vec", "source-layer": "building",
            minzoom: 12.5,
            paint: {
              "fill-extrusion-color": [
                "interpolate", ["linear"], ["to-number", ["coalesce", ["get", "render_height"], ["get", "height"], 14]],
                0, bldLow,
                22, bldMid,
                75, bldTall
              ],
              "fill-extrusion-height": ["to-number", ["coalesce", ["get", "render_height"], ["get", "height"], 14]],
              "fill-extrusion-base": ["to-number", ["coalesce", ["get", "render_min_height"], 0]],
              "fill-extrusion-opacity": 0.94
            } },
          { id: "buildings-outline", type: "line", source: "basemap_vec", "source-layer": "building",
            minzoom: 13.8,
            paint: { "line-color": "rgba(245,193,93,0.18)", "line-width": 0.7 } },

          // 5. REAL STREET, WATER & DISTRICT LABELS
          { id: "water-labels", type: "symbol", source: "basemap_vec", "source-layer": "water_name",
            minzoom: 5,
            layout: {
              "text-field": ["coalesce", ["get", "name:fa"], ["get", "name:latin"], ["get", "name"]],
              "text-font": fReg,
              "text-size": ["interpolate", ["linear"], ["zoom"], 5, 10, 12, 13]
            },
            paint: { "text-color": "#7dd3fc", "text-halo-color": "#020c18", "text-halo-width": 1.6 } },
          { id: "road-labels", type: "symbol", source: "basemap_vec", "source-layer": "transportation_name",
            minzoom: 12.0,
            layout: {
              "symbol-placement": "line",
              "text-field": ["coalesce", ["get", "name:fa"], ["get", "name:latin"], ["get", "name"]],
              "text-font": fReg,
              "text-size": ["interpolate", ["linear"], ["zoom"], 12.5, 10, 16, 12.5]
            },
            paint: { "text-color": "#fde68a", "text-halo-color": labelHalo, "text-halo-width": 1.6 } },
          { id: "place-suburb", type: "symbol", source: "basemap_vec", "source-layer": "place",
            minzoom: 11.0, filter: ["match", ["get", "class"], ["suburb", "neighbourhood", "quarter", "town"], true, false],
            layout: {
              "text-field": ["coalesce", ["get", "name:fa"], ["get", "name:latin"], ["get", "name"]],
              "text-font": fBold,
              "text-size": ["interpolate", ["linear"], ["zoom"], 11.5, 10.5, 15, 13]
            },
            paint: { "text-color": "#e2e8f0", "text-halo-color": labelHalo, "text-halo-width": 1.8 } },
          { id: "place-city", type: "symbol", source: "basemap_vec", "source-layer": "place",
            minzoom: 8.5, filter: ["==", ["get", "class"], "city"],
            layout: {
              "text-field": ["coalesce", ["get", "name:fa"], ["get", "name:latin"], ["get", "name"]],
              "text-font": fBold,
              "text-size": ["interpolate", ["linear"], ["zoom"], 9, 12, 14, 15]
            },
            paint: { "text-color": labelMain, "text-halo-color": labelHalo, "text-halo-width": 2.0 } }
        );
      } else {
        // Failsafe Styled Raster with warm 2226 apocalyptic sepia/ash grading!
        sources.basemap_raster = provider.source;
        layers.push(
          { id: "raster-base", type: "raster", source: "basemap_raster",
            paint: {
              "raster-brightness-min": night ? 0.04 : 0.14,
              "raster-brightness-max": night ? 0.88 : 1.0,
              "raster-contrast": 0.25,
              "raster-saturation": -0.35,
              "raster-hue-rotate": 18
            } },
          { id: "raster-apoc-tint", type: "background",
            paint: { "background-color": night ? "rgba(62,42,22,0.16)" : "rgba(115,82,42,0.20)" } }
        );
      }

      // Common 2226 Tectonic Plate Masks, 28m Submerged Flood Zones, Country Borders & Drifted Neighbor Continents!
      layers.push(
        { id: "flood-zones-fill", type: "fill", source: "flood-zones-src",
          paint: { "fill-color": "rgba(5, 52, 84, 0.68)" } },
        { id: "flood-zones-seawall", type: "line", source: "flood-zones-src",
          paint: { "line-color": "#38bdf8", "line-width": 2.6, "line-dasharray": [4, 2] } },
        { id: "plate-borders-fill", type: "fill", source: "plate-borders-src",
          paint: {
            "fill-color": ["get", "fillCol"],
            "fill-opacity": ["interpolate", ["linear"], ["zoom"], 5, 0.16, 11.5, 0.0]
          } },
        { id: "plate-borders-line", type: "line", source: "plate-borders-src",
          paint: {
            "line-color": ["get", "lineCol"],
            "line-width": ["interpolate", ["linear"], ["zoom"], 4, 1.4, 10, 2.0, 14, 0.6],
            "line-opacity": ["interpolate", ["linear"], ["zoom"], 5, 0.85, 13, 0.22]
          } },
        { id: "shallow-rift-mask-fill", type: "fill", source: "shallow-rift-mask-src",
          paint: { "fill-color": "rgba(4, 34, 56, 0.72)" } },
        { id: "deep-ocean-mask-fill", type: "fill", source: "deep-ocean-mask-src",
          paint: { "fill-color": oceanDeep } },
        { id: "rift-shelf-glow", type: "line", source: "rift-edge-src",
          paint: { "line-color": "rgba(56, 189, 215, 0.30)", "line-width": 10 } },
        { id: "rift-shore-line", type: "line", source: "rift-edge-src",
          paint: { "line-color": "rgba(107, 228, 220, 0.70)", "line-width": 1.9 } },
        { id: "drifted-neighbors-fill", type: "fill", source: "drifted-neighbors-src",
          maxzoom: 10.5,
          paint: { "fill-color": ["get", "fillCol"], "fill-opacity": 0.92 } },
        { id: "drifted-neighbors-line", type: "line", source: "drifted-neighbors-src",
          maxzoom: 10.5,
          paint: { "line-color": "rgba(145,215,215,0.38)", "line-width": 0.9 } }
      );

      return {
        version: 8,
        name: "Fault Zero 2226 Post-Apocalyptic",
        light: {
          anchor: "viewport",
          color: night ? "#ffd9a0" : "#fff4d6",
          intensity: night ? 0.55 : 0.68,
          position: [1.4, 210, 38]
        },
        glyphs: provider.glyphs,
        sources,
        layers
      };
    }

    // ===================== DYNAMIC GEOJSON GENERATORS FOR ACTIVE SEPARATED PLATE =====================
    function buildPlateGeoJSONs(bid) {
      const pm = PLATE_MASKS_V7[bid] || { dry: [], shallow: [] };
      const shallowMask = pm.dry.length
        ? { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [WORLD_RING_CCW, ...pm.dry] } }] }
        : EMPTY_FC;
      const deepMask = pm.shallow.length
        ? { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [WORLD_RING_CCW, ...pm.shallow] } }] }
        : EMPTY_FC;
      const riftEdge = {
        type: "FeatureCollection",
        features: pm.dry.map(r => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: r } }))
      };

      const borderFeats = [];
      for (const c of (countriesByPlate[bid] || [])) {
        const isMine = c.id === state.homeId;
        const isScan = state.scanned.has(c.id);
        for (const r of c.r) {
          if (r.length < 4) continue;
          const closed = (r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) ? r : [...r, r[0]];
          borderFeats.push({
            type: "Feature",
            properties: {
              id: c.id,
              fillCol: isMine ? "#22c55e" : (isScan ? "#a855f7" : "#000000"),
              lineCol: isMine ? "#86efac" : (isScan ? "#d8b4fe" : "rgba(215,235,225,0.45)")
            },
            geometry: { type: "Polygon", coordinates: [closed] }
          });
        }
      }

      const neighFeats = [];
      if (state.driftP > 0.01) {
        const P_actT = transpose3(FZ.getPlateMatrix(bid, state.driftP));
        for (const obid in BLOCKS) {
          if (obid === bid) continue;
          const R_rel = FZ.mul3(P_actT, FZ.getPlateMatrix(obid, state.driftP));
          const blk = BLOCKS[obid];
          const baseCol = `rgb(${Math.round(blk.c22[0]*0.82)},${Math.round(blk.c22[1]*0.82)},${Math.round(blk.c22[2]*0.82)})`;
          for (const c of (countriesByPlate[obid] || [])) {
            for (const r of c.r) {
              if (r.length < 4) continue;
              const pr = [];
              let wraps = false;
              for (let i = 0; i < r.length; i++) {
                const [x, y, z] = FZ.llToXYZ(r[i][0], r[i][1]);
                const [rx, ry, rz] = FZ.applyMat(R_rel, x, y, z);
                const ll = FZ.xyzToLL(rx, ry, rz);
                if (i > 0 && Math.abs(ll[0] - pr[i - 1][0]) > 140) { wraps = true; break; }
                pr.push([ll[0], Math.max(-83.5, Math.min(83.5, ll[1]))]);
              }
              if (wraps || pr.length < 4) continue;
              pr.push(pr[0]);
              neighFeats.push({
                type: "Feature",
                properties: { fillCol: c.id === state.homeId ? "#227a4d" : (state.scanned.has(c.id) ? "#59338c" : baseCol) },
                geometry: { type: "Polygon", coordinates: [pr] }
              });
            }
          }
        }
      }

      const floodFeats = FLOOD_ZONES.filter(fz => fz.b === bid).map(fz => ({
        type: "Feature",
        properties: { label: fz.label },
        geometry: { type: "Polygon", coordinates: [fz.poly] }
      }));

      return {
        shallowMask, deepMask, riftEdge,
        plateBorders: { type: "FeatureCollection", features: borderFeats },
        driftedNeighbors: { type: "FeatureCollection", features: neighFeats },
        floodZones: { type: "FeatureCollection", features: floodFeats }
      };
    }

    // ===================== LIVE AMBIENT LIFE CACHE =====================
    const ambientCache = new Map();
    function getPlateAmbient(bid) {
      if (ambientCache.has(bid)) return ambientCache.get(bid);
      const rng = mulberry32(hashStr("amb_v7_" + bid));
      const pm = PLATE_MASKS_V7[bid] || { dry: [], shallow: [] };
      const fauna = REGION_FAUNA[bid] || "desert";

      const coastWaves = [];
      const seaCreatures = [];
      const wildAnimals = [];

      for (const ring of pm.dry) {
        if (ring.length < 8) continue;
        const step = Math.max(2, Math.floor(ring.length / 40));
        for (let i = 0; i < ring.length - 1; i += step) {
          const p0 = ring[i], p1 = ring[(i + 1) % ring.length];
          const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
          const L = Math.hypot(dx, dy);
          if (L < 0.08 || L > 8) continue;
          const nx = -dy / L, ny = dx / L;
          coastWaves.push({ x0: p0[0], y0: p0[1], x1: p1[0], y1: p1[1], nx, ny, phase: rng() * 6.28 });
          if (seaCreatures.length < 18 && rng() < 0.34) {
            const dOff = 0.8 + rng() * 2.6;
            const sx = (p0[0] + p1[0]) * 0.5 + nx * dOff;
            const sy = (p0[1] + p1[1]) * 0.5 + ny * dOff;
            if (Math.abs(sy) < 76) {
              const kr = rng();
              seaCreatures.push({
                x: sx, y: sy, homeX: sx, homeY: sy,
                ang: Math.atan2(ny, nx) + Math.PI * 0.5,
                turnSpd: (rng() < 0.5 ? 1 : -1) * (0.09 + rng() * 0.14),
                spd: 0.04 + rng() * 0.05,
                kind: kr < 0.45 ? "leviathan" : (kr < 0.78 ? "manta" : "squid"),
                size: 0.75 + rng() * 0.55,
                phase: rng() * 6.28
              });
            }
          }
        }
      }

      for (const c of (countriesByPlate[bid] || [])) {
        if (wildAnimals.length >= 52) break;
        const nPack = 2 + Math.floor(rng() * 2);
        const isBird = rng() < 0.32;
        const species = isBird ? "vulture"
          : fauna === "desert"  ? (rng() < 0.45 ? "camel" : (rng() < 0.75 ? "jackal" : "gazelle"))
          : fauna === "savanna" ? (rng() < 0.5 ? "gazelle" : "jackal")
          : fauna === "tundra"  ? (rng() < 0.55 ? "wolf" : "stag")
          : (rng() < 0.48 ? "wolf" : (rng() < 0.80 ? "stag" : "boar"));
        const wx = c.c[0] + (rng() - 0.5) * 2.2;
        const wy = c.c[1] + (rng() - 0.5) * 1.8;
        for (let k = 0; k < nPack; k++) {
          wildAnimals.push({
            x: wx + (rng() - 0.5) * 0.07, y: wy + (rng() - 0.5) * 0.07,
            homeX: wx, homeY: wy, ang: rng() * 6.28,
            spd: species === "vulture" ? 0.015 : 0.0028,
            species, phase: rng() * 6.28
          });
        }
      }

      const data = { coastWaves, seaCreatures, wildAnimals };
      ambientCache.set(bid, data);
      return data;
    }

    const cityActorsCache = new Map();
    function getCityActors(city) {
      if (cityActorsCache.has(city.id)) return cityActorsCache.get(city.id);
      const rng = mulberry32(hashStr("actors_v7_" + city.id));
      const cosL = Math.max(0.28, Math.cos(city.lat * D2R));
      const radLat = 0.028, radLng = radLat / cosL;

      const smokes = Array.from({ length: 14 }, () => ({
        lng: city.lng + (rng() - 0.5) * radLng * 1.6,
        lat: city.lat + (rng() - 0.5) * radLat * 1.6,
        phase: rng() * 10
      }));
      const flyers = Array.from({ length: 8 }, () => {
        const fr = rng();
        return {
          lng: city.lng + (rng() - 0.5) * radLng * 1.7,
          lat: city.lat + (rng() - 0.5) * radLat * 1.7,
          ang: rng() * 6.28,
          turnSpd: (rng() < 0.5 ? 1 : -1) * (0.14 + rng() * 0.22),
          spd: 0.0020 + rng() * 0.0018,
          kind: fr < 0.42 ? "hovercar" : (fr < 0.78 ? "patrol_vtol" : "cargo_drone"),
          phase: rng() * 6.28
        };
      });
      const convoys = Array.from({ length: 12 }, () => {
        const cr = rng();
        const horiz = rng() < 0.5;
        return {
          lng: city.lng + (rng() - 0.5) * radLng * 1.5,
          lat: city.lat + (rng() - 0.5) * radLat * 1.5,
          ang: horiz ? (rng() < 0.5 ? 0 : Math.PI) : (rng() < 0.5 ? Math.PI * 0.5 : -Math.PI * 0.5),
          spd: 0.00075 + rng() * 0.00055,
          kind: cr < 0.36 ? "apc" : (cr < 0.58 ? "missile_truck" : (cr < 0.78 ? "tanker" : "medic")),
          phase: rng() * 6.28
        };
      });
      const urbanAnimals = [];
      for (let i = 0; i < 10; i++) urbanAnimals.push({ kind: "dog", lng: city.lng + (rng() - 0.5) * radLng * 1.1, lat: city.lat + (rng() - 0.5) * radLat * 1.1, ang: rng() * 6.28, spd: 0.00022, phase: rng() * 6.28, extra: rng() < 0.5 });
      for (let i = 0; i < 10; i++) urbanAnimals.push({ kind: "cat", lng: city.lng + (rng() - 0.5) * radLng * 1.1, lat: city.lat + (rng() - 0.5) * radLat * 1.1, ang: rng() * 6.28, spd: 0.00018, phase: rng() * 6.28, extra: rng() < 0.5 ? "#38bdf8" : "#fde047" });
      for (let i = 0; i < 14; i++) urbanAnimals.push({ kind: "bird", lng: city.lng + (rng() - 0.5) * radLng * 1.3, lat: city.lat + (rng() - 0.5) * radLat * 1.3, ang: rng() * 6.28, spd: 0.00052, phase: rng() * 6.28, extra: rng() < 0.5 ? "#94a3b8" : "#475569" });

      const obj = { smokes, flyers, convoys, urbanAnimals, radLat, radLng, fxBursts: [] };
      cityActorsCache.set(city.id, obj);
      return obj;
    }

    // ===================== MAPLIBRE INSTANCE + AUTOMATIC PROVIDER FALLBACK =====================
    let map = null;
    let mapLoaded = false;
    let initInProgress = false;
    let rtlRegistered = false;
    let currentProvider = null;
    const failedProviders = new Set();
    let tileErrorCount = 0;
    let hasReceivedVectorTile = false;

    let activeCountry = null;
    let activeBlockId = "middle_east";
    let focusedCity = null;
    let selectedLandmark = null;
    let nightTheme = true;
    let pitch3D = true;
    let buildBarOpen = true;
    let activeTool = "pan";
    let hoverLngLat = null;
    let enteredAt = 0;
    let isProgrammaticMove = false;
    let W = window.innerWidth, H = window.innerHeight;

    function getMinExitMapZoom() { return W < 640 ? 3.05 : 3.85; }

    function resizeFx() {
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      W = window.innerWidth; H = window.innerHeight;
      fxCanvas.width = Math.floor(W * dpr);
      fxCanvas.height = Math.floor(H * dpr);
      fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (map) map.resize();
    }
    resizeFx();
    window.addEventListener("resize", resizeFx);

    function applyPlateDataToMap() {
      if (!map || !mapLoaded) return;
      const g = buildPlateGeoJSONs(activeBlockId);
      map.getSource("shallow-rift-mask-src")?.setData(g.shallowMask);
      map.getSource("deep-ocean-mask-src")?.setData(g.deepMask);
      map.getSource("rift-edge-src")?.setData(g.riftEdge);
      map.getSource("plate-borders-src")?.setData(g.plateBorders);
      map.getSource("drifted-neighbors-src")?.setData(g.driftedNeighbors);
      map.getSource("flood-zones-src")?.setData(g.floodZones);
    }

    async function switchToNextProvider() {
      if (!currentProvider || currentProvider.id === "carto_raster") return;
      failedProviders.add(currentProvider.id);
      const next = await probeVectorProvider(failedProviders);
      currentProvider = next;
      tileErrorCount = 0;
      hasReceivedVectorTile = false;
      if (map) {
        mapLoaded = false;
        map.setStyle(buildApocStyle(currentProvider, nightTheme));
        callbacks.toast?.(`🔄 اتصال نقشه به سرور جایگزین (${currentProvider.label}) برقرار شد.`);
      }
      syncCityUi();
    }

    async function ensureMapAsync(initLng, initLat, initMapZ, smoothDive, targetMz) {
      if (map) {
        map.resize();
        isProgrammaticMove = true;
        map.jumpTo({ center: [initLng, initLat], zoom: initMapZ, pitch: 0, bearing: 0 });
        if (mapLoaded) applyPlateDataToMap();
        if (smoothDive) {
          const destLng = focusedCity ? focusedCity.lng : initLng;
          const destLat = focusedCity ? focusedCity.lat : initLat;
          setTimeout(() => {
            if (!state.cityMode || !map) return;
            flyMapTo(destLng, destLat, targetMz, pitch3D ? 46 : 0, 1250);
          }, 50);
        } else {
          setTimeout(() => { isProgrammaticMove = false; }, 120);
        }
        return;
      }
      if (initInProgress) return;
      if (typeof window.maplibregl === "undefined") {
        callbacks.toast?.("⚠️ کتابخانه نقشه وکتوری هنوز لود نشده؛ چند ثانیه صبر کن و دوباره امتحان کن.");
        return;
      }
      initInProgress = true;
      callbacks.toast?.("🛰️ در حال اتصال به سرور نقشهٔ وکتوری ۳D...");

      if (!rtlRegistered) {
        rtlRegistered = true;
        try {
          window.maplibregl.setRTLTextPlugin(
            "https://unpkg.com/@mapbox/mapbox-gl-rtl-text@0.2.3/mapbox-gl-rtl-text.min.js",
            true
          );
        } catch {}
      }

      currentProvider = await probeVectorProvider(failedProviders);
      initInProgress = false;
      if (!state.cityMode) return;

      map = new window.maplibregl.Map({
        container: mapContainer,
        style: buildApocStyle(currentProvider, nightTheme),
        center: [initLng, initLat],
        zoom: initMapZ,
        minZoom: 2.6,
        maxZoom: 17.8,
        pitch: 0,
        bearing: 0,
        antialias: true,
        attributionControl: { compact: true }
      });

      map.on("load", () => {
        mapLoaded = true;
        applyPlateDataToMap();
        syncCityUi();
      });

      map.on("style.load", () => {
        mapLoaded = true;
        applyPlateDataToMap();
        syncCityUi();
      });

      map.on("sourcedata", e => {
        if (e.sourceId === "basemap_vec" && e.tile && e.tile.state === "loaded") {
          hasReceivedVectorTile = true;
        }
      });

      // Automatic runtime failover if a vector provider's tiles fail after TileJSON succeeded!
      map.on("error", e => {
        if (currentProvider && currentProvider.kind === "vector" && (e.sourceId === "basemap_vec" || !hasReceivedVectorTile)) {
          tileErrorCount++;
          if (tileErrorCount === 5 && !hasReceivedVectorTile) {
            switchToNextProvider();
          }
        }
      });

      // Safety watchdog: if 6.5s after entering vector mode 0 tiles loaded, switch automatically to fallback!
      setTimeout(() => {
        if (state.cityMode && map && currentProvider && currentProvider.kind === "vector" && !hasReceivedVectorTile) {
          switchToNextProvider();
        }
      }, 6500);

      map.on("move", () => {
        if (!state.cityMode) return;
        const c = map.getCenter();
        const mz = map.getZoom();
        if (!isProgrammaticMove && (performance.now() - enteredAt) > 650 && mz <= getMinExitMapZoom()) {
          exitToMatchingGlobe(false);
          return;
        }
        const near = findNearestCityOnPlate(c.lng, c.lat, activeBlockId);
        if (near && (!focusedCity || focusedCity.id !== near.id)) focusedCity = near;
        if (pitch3D && currentProvider?.kind === "vector" && !isProgrammaticMove && mz >= 12.8 && map.getPitch() < 35) {
          map.easeTo({ pitch: 45, duration: 450 });
        } else if (mz < 11.0 && map.getPitch() > 4 && !isProgrammaticMove) {
          map.easeTo({ pitch: 0, duration: 350 });
        }
        syncCityUi();
        positionLandmarkPopover();
      });

      map.on("mousemove", e => {
        hoverLngLat = e.lngLat;
      });

      // Click handling: 1) 40 Landmarks (hit-tested cleanly in screen pixels), 2) Macro Cities, 3) Street Construction!
      map.on("click", e => {
        if (!state.cityMode || !mapLoaded) return;
        const px = e.point.x, py = e.point.y;

        // 1. Check 40 Iconic Landmarks on active plate (28px hit radius)
        let hitLm = null, bestLmD = 28;
        for (const lm of WORLD_LANDMARKS) {
          if (lm.b !== activeBlockId) continue;
          const pt = map.project([lm.lng, lm.lat]);
          const d = Math.hypot(pt.x - px, pt.y - py);
          if (d < bestLmD) { bestLmD = d; hitLm = lm; }
        }
        if (hitLm) { openLandmarkPopover(hitLm); return; }

        // 2. Check Macro City Beacons (z < 11.6)
        if (map.getZoom() < 11.6) {
          let hitCity = null, bestCtD = 30;
          for (const ct of (citiesByPlate[activeBlockId] || [])) {
            if (ct.tier === 2 && map.getZoom() < 5.0) continue;
            const pt = map.project([ct.lng, ct.lat]);
            const d = Math.hypot(pt.x - px, pt.y - py);
            if (d < bestCtD) { bestCtD = d; hitCity = ct; }
          }
          if (hitCity) {
            closeLandmarkPopover();
            focusedCity = hitCity;
            buildBarOpen = true;
            flyMapTo(hitCity.lng, hitCity.lat, 14.3, (pitch3D && currentProvider?.kind === "vector") ? 48 : 0, 1250);
            const cr = getCrisisForCity(hitCity);
            callbacks.toast?.(`🏙️ ${hitCity.name} — ${cr.badge}`);
            return;
          }
          closeLandmarkPopover();
          return;
        }

        // 3. Street-level GPS construction!
        closeLandmarkPopover();
        if (activeTool !== "pan") placeBuildingAtGPS(e.lngLat.lng, e.lngLat.lat);
      });

      if (smoothDive) {
        const destLng = focusedCity ? focusedCity.lng : initLng;
        const destLat = focusedCity ? focusedCity.lat : initLat;
        setTimeout(() => {
          if (!state.cityMode || !map) return;
          flyMapTo(destLng, destLat, targetMz, (pitch3D && currentProvider?.kind === "vector") ? 46 : 0, 1300);
          if (focusedCity) {
            const cr = getCrisisForCity(focusedCity);
            callbacks.toast?.(`🏙️ ${focusedCity.name} · ${cr.badge} (${currentProvider.label})`);
          }
        }, 120);
      } else {
        setTimeout(() => { isProgrammaticMove = false; }, 160);
      }
      syncCityUi();
    }

    function flyMapTo(lng, lat, targetMz, targetPitch = 0, dur = 1100) {
      if (!map) return;
      isProgrammaticMove = true;
      map.flyTo({ center: [lng, lat], zoom: targetMz, pitch: targetPitch, duration: dur, essential: true });
      setTimeout(() => { isProgrammaticMove = false; syncCityUi(); }, dur + 90);
    }

    // ===================== LIQUID GLASS EDUCATIONAL LANDMARK POPOVER =====================
    const lmPop = document.getElementById("landmarkPopover");
    function closeLandmarkPopover() {
      selectedLandmark = null;
      if (lmPop) lmPop.classList.remove("open");
    }
    function positionLandmarkPopover() {
      if (!selectedLandmark || !lmPop || !lmPop.classList.contains("open") || !map || !state.cityMode) return;
      const pt = map.project([selectedLandmark.lng, selectedLandmark.lat]);
      const pw = lmPop.offsetWidth || 326, ph = lmPop.offsetHeight || 295;
      const pad = 12, gap = 16, topSafe = 114, botSafe = 104;
      let place = "place-top", left = pt.x - pw / 2, top = pt.y - ph - gap;
      if (top < topSafe) { place = "place-bottom"; top = pt.y + gap; }
      left = Math.max(pad, Math.min(W - pw - pad, left));
      top = Math.max(topSafe, Math.min(H - botSafe - ph, top));
      lmPop.classList.remove("place-top", "place-bottom");
      lmPop.classList.add(place);
      lmPop.style.left = `${left.toFixed(1)}px`;
      lmPop.style.top = `${top.toFixed(1)}px`;
      lmPop.style.setProperty("--tail-x", `${Math.max(24, Math.min(pw - 24, pt.x - left)).toFixed(1)}px`);
    }
    function openLandmarkPopover(lm) {
      selectedLandmark = lm;
      document.getElementById("lmName").textContent = lm.name;
      document.getElementById("lmOrig").textContent = lm.orig;
      const bdg = document.getElementById("lmStatusBadge");
      bdg.className = "lg-badge " + (lm.status === "former" ? "former" : "ruins");
      bdg.textContent = lm.status === "former" ? "🌊 تخریب/غرق کامل (سابق)" : "🏛️ بقایای بازمانده در ۲۲۲۶";
      document.getElementById("lmFate").textContent = `📌 سرنوشت ۲۲۲۶: ${lm.fate}`;
      document.getElementById("lmBuilder").textContent = lm.builder;
      document.getElementById("lmEra").textContent = lm.era;
      document.getElementById("lmPurpose").textContent = lm.purpose;
      document.getElementById("lmFact").textContent = lm.fact;
      lmPop.classList.add("open");
      requestAnimationFrame(positionLandmarkPopover);
    }
    document.getElementById("lmClose").onclick = closeLandmarkPopover;

    // ===================== REAL GPS-ANCHORED 2226 CITY CONSTRUCTION =====================
    function placeBuildingAtGPS(lng, lat) {
      if (!focusedCity) focusedCity = findNearestCityOnPlate(lng, lat, activeBlockId);
      const def = BUILD_DEFS[activeTool];
      if (!def || !focusedCity) return;

      if (activeTool === "clear") {
        state.sb = Math.min(250, state.sb + 5);
      } else {
        if (state.sb < def.cost) {
          callbacks.toast?.(`بودجه کافی نداری! نیاز به ${fa(def.cost)} 🏛️ (با «🧹 پاکسازی» از ویرانه‌ها بودجه جمع کن)`);
          return;
        }
        state.sb -= def.cost;
        if (activeTool === "water") state.aqua = Math.min(180, state.aqua + 14);
        else if (activeTool === "power") state.energy = Math.min(180, state.energy + 16);
        else if (activeTool === "housing") state.cohesion = Math.min(100, state.cohesion + 8);
        else if (activeTool === "farm") { state.aqua = Math.min(180, state.aqua + 6); state.cohesion = Math.min(100, state.cohesion + 5); }
        else if (activeTool === "defense") { state.compute = Math.min(99, state.compute + 4); state.cohesion = Math.min(100, state.cohesion + 6); }
        else if (activeTool === "depot") state.sb = Math.min(250, state.sb + 4);
      }

      const arr = state.cityBuildsV7[focusedCity.id] = state.cityBuildsV7[focusedCity.id] || [];
      arr.push({ type: activeTool, lng: +lng.toFixed(5), lat: +lat.toFixed(5), t: performance.now() });
      state.cityBuilds[focusedCity.id] = state.cityBuilds[focusedCity.id] || {};
      state.cityBuilds[focusedCity.id][`${arr.length}`] = activeTool;
      persistBuilds();

      const actors = getCityActors(focusedCity);
      actors.fxBursts.push({ lng, lat, col: def.col, t0: performance.now() });
      if (activeTool === "depot") actors.convoys.push({ lng, lat, ang: Math.random() * 6.28, spd: 0.0008, kind: "apc", phase: Math.random() * 6 });
      else if (activeTool === "water") actors.convoys.push({ lng, lat, ang: Math.random() * 6.28, spd: 0.0007, kind: "tanker", phase: Math.random() * 6 });

      callbacks.syncHud?.();
      syncCityUi();
      const pct = getCityRecoveryPct(focusedCity);
      callbacks.toast?.(activeTool === "clear"
        ? `🧹 آوار پاکسازی شد (+۵ 🏛️) · آبادانی ${focusedCity.name}: ${fa(pct)}٪`
        : `${def.icon} «${def.name}» در ${focusedCity.name} ساخته شد! (آبادانی: ${fa(pct)}٪)`);
    }

    // ===================== LIVE FX OVERLAY DRAWING HELPERS =====================
    function drawVehicle(x, y, ang, len, kind, now, phase) {
      const w = len * 0.48;
      fctx.save(); fctx.translate(x, y); fctx.rotate(ang);
      const hl = len * 2.1;
      const g = fctx.createLinearGradient(len * 0.4, 0, len * 0.4 + hl, 0);
      g.addColorStop(0, kind === "tanker" ? "rgba(186,230,253,0.48)" : "rgba(255,244,195,0.52)");
      g.addColorStop(1, "rgba(255,244,195,0)");
      fctx.fillStyle = g;
      fctx.beginPath(); fctx.moveTo(len * 0.4, -w * 0.35); fctx.lineTo(len * 0.4 + hl, -w * 1.15);
      fctx.lineTo(len * 0.4 + hl, w * 1.15); fctx.lineTo(len * 0.4, w * 0.35); fctx.closePath(); fctx.fill();

      fctx.fillStyle = "rgba(0,0,0,0.42)";
      fctx.fillRect(-len * 0.55 + 1.2, -w * 0.5 + 1.4, len * 1.1, w);

      if (kind === "apc") {
        fctx.fillStyle = "#485943"; fctx.fillRect(-len * 0.52, -w * 0.52, len * 1.04, w * 1.04);
        fctx.fillStyle = "#263024"; fctx.beginPath(); fctx.arc(0, 0, w * 0.34, 0, Math.PI * 2); fctx.fill();
        fctx.strokeStyle = "#cbd5e1"; fctx.lineWidth = Math.max(1, w * 0.16);
        fctx.beginPath(); fctx.moveTo(0, 0); fctx.lineTo(len * 0.64, 0); fctx.stroke();
      } else if (kind === "missile_truck") {
        fctx.fillStyle = "#3f4a3b"; fctx.fillRect(-len * 0.62, -w * 0.52, len * 1.2, w * 1.04);
        fctx.fillStyle = "#cbd5e1"; fctx.fillRect(-len * 0.52, -w * 0.32, len * 0.64, w * 0.24);
        fctx.fillRect(-len * 0.52, +w * 0.08, len * 0.64, w * 0.24);
      } else if (kind === "tanker") {
        fctx.fillStyle = "#0284c7"; fctx.fillRect(-len * 0.56, -w * 0.46, len * 0.78, w * 0.92);
        fctx.fillStyle = "#334155"; fctx.fillRect(len * 0.22, -w * 0.42, len * 0.32, w * 0.84);
      } else {
        fctx.fillStyle = "#e2e8f0"; fctx.fillRect(-len * 0.46, -w * 0.46, len * 0.92, w * 0.92);
        fctx.fillStyle = Math.sin(now * 0.02 + phase) > 0 ? "#ef4444" : "#3b82f6";
        fctx.beginPath(); fctx.arc(0, 0, Math.max(1.5, w * 0.42), 0, Math.PI * 2); fctx.fill();
      }
      fctx.restore();
    }

    function drawFlyer(x, y, ang, sz, kind, now, phase) {
      const alt = sz * 1.5;
      fctx.save(); fctx.translate(x + alt, y + alt * 1.15); fctx.rotate(ang);
      fctx.fillStyle = "rgba(0,0,0,0.30)";
      fctx.beginPath(); fctx.ellipse(0, 0, sz * 0.8, sz * 0.46, 0, 0, Math.PI * 2); fctx.fill();
      fctx.restore();

      fctx.save(); fctx.translate(x, y); fctx.rotate(ang);
      const tr = fctx.createLinearGradient(-sz * 2.2, 0, -sz * 0.3, 0);
      tr.addColorStop(0, "rgba(56,189,248,0)"); tr.addColorStop(1, "rgba(107,228,220,0.62)");
      fctx.strokeStyle = tr; fctx.lineWidth = Math.max(1.2, sz * 0.22);
      fctx.beginPath(); fctx.moveTo(-sz * 2.1, -sz * 0.22); fctx.lineTo(-sz * 0.3, -sz * 0.22);
      fctx.moveTo(-sz * 2.1, +sz * 0.22); fctx.lineTo(-sz * 0.3, +sz * 0.22); fctx.stroke();

      fctx.fillStyle = kind === "patrol_vtol" ? "#334155" : "#1e293b";
      fctx.beginPath();
      fctx.moveTo(sz * 0.9, 0); fctx.lineTo(sz * 0.15, -sz * 0.40);
      fctx.lineTo(-sz * 0.72, -sz * 0.28); fctx.lineTo(-sz * 0.72, +sz * 0.28);
      fctx.lineTo(sz * 0.15, +sz * 0.40); fctx.closePath(); fctx.fill();
      if (kind === "patrol_vtol") {
        fctx.fillStyle = "#475569"; fctx.fillRect(-sz * 0.14, -sz * 0.86, sz * 0.28, sz * 1.72);
      }
      fctx.fillStyle = kind === "patrol_vtol" ? "#f5c15d" : "#38bdf8";
      fctx.fillRect(sz * 0.2, -sz * 0.16, sz * 0.32, sz * 0.32);
      if (Math.sin(now * 0.007 + phase) > 0.5) {
        fctx.fillStyle = "#f45d5d"; fctx.beginPath(); fctx.arc(-sz * 0.55, 0, 1.3, 0, Math.PI * 2); fctx.fill();
      }
      fctx.restore();
    }

    function drawAnimal(x, y, ang, s, kind, now, phase, extra) {
      const t = now * 0.006 + phase;
      const stride = Math.sin(t * 2.2) * s * 0.32;
      fctx.save(); fctx.translate(x, y); fctx.rotate(ang);
      if (kind === "bird" || kind === "vulture") {
        const wingY = s * (kind === "vulture" ? 1.8 : 1.35) * (0.45 + 0.55 * Math.abs(Math.sin(t * (kind === "bird" ? 4.4 : 1.5))));
        fctx.strokeStyle = extra || (kind === "vulture" ? "#3b2f26" : "#94a3b8");
        fctx.lineWidth = Math.max(1.0, s * 0.42); fctx.lineCap = "round";
        fctx.beginPath();
        fctx.moveTo(s * 0.15, 0); fctx.quadraticCurveTo(-s * 0.15, -wingY * 0.65, -s * 0.45, -wingY);
        fctx.moveTo(s * 0.15, 0); fctx.quadraticCurveTo(-s * 0.15, +wingY * 0.65, -s * 0.45, +wingY);
        fctx.stroke();
      } else if (kind === "dog" || kind === "wolf" || kind === "jackal") {
        const col = kind === "dog" ? "#785a44" : (kind === "wolf" ? "#64748b" : "#a17d4f");
        fctx.strokeStyle = "#292524"; fctx.lineWidth = Math.max(0.85, s * 0.24);
        fctx.beginPath();
        fctx.moveTo(s * 0.35 + stride, -s * 0.24); fctx.lineTo(s * 0.45 + stride, -s * 0.46);
        fctx.moveTo(s * 0.35 - stride, +s * 0.24); fctx.lineTo(s * 0.45 - stride, +s * 0.46);
        fctx.moveTo(-s * 0.4 - stride, -s * 0.22); fctx.lineTo(-s * 0.5 - stride, -s * 0.44);
        fctx.moveTo(-s * 0.4 + stride, +s * 0.22); fctx.lineTo(-s * 0.5 + stride, +s * 0.44);
        fctx.stroke();
        fctx.fillStyle = col;
        fctx.beginPath(); fctx.ellipse(0, 0, s * 0.78, s * 0.34, 0, 0, Math.PI * 2); fctx.fill();
        fctx.beginPath(); fctx.ellipse(s * 0.80, 0, s * 0.32, s * 0.21, 0, 0, Math.PI * 2); fctx.fill();
        if (kind === "dog" && extra) {
          fctx.fillStyle = "#f59e0b"; fctx.fillRect(s * 0.48, -s * 0.22, Math.max(0.8, s * 0.16), s * 0.44);
        }
      } else if (kind === "cat") {
        const tw = Math.sin(t * 2.6) * s * 0.45;
        fctx.strokeStyle = "#64748b"; fctx.lineWidth = Math.max(0.7, s * 0.2);
        fctx.beginPath(); fctx.moveTo(-s * 0.55, 0); fctx.quadraticCurveTo(-s * 1.0, tw, -s * 1.3, -tw * 0.5); fctx.stroke();
        fctx.fillStyle = "#64748b";
        fctx.beginPath(); fctx.ellipse(0, 0, s * 0.65, s * 0.28, 0, 0, Math.PI * 2); fctx.fill();
        fctx.beginPath(); fctx.arc(s * 0.65, 0, s * 0.25, 0, Math.PI * 2); fctx.fill();
        fctx.fillStyle = extra || "#38bdf8";
        fctx.fillRect(s * 0.76, -s * 0.12, Math.max(0.7, s * 0.14), Math.max(0.7, s * 0.10));
        fctx.fillRect(s * 0.76, +s * 0.03, Math.max(0.7, s * 0.14), Math.max(0.7, s * 0.10));
      } else {
        const col = kind === "camel" ? "#b8925a" : (kind === "stag" ? "#8c6239" : (kind === "gazelle" ? "#c29b63" : "#4a3728"));
        fctx.fillStyle = col;
        fctx.beginPath(); fctx.ellipse(0, 0, s * 0.85, s * 0.38, 0, 0, Math.PI * 2); fctx.fill();
        fctx.beginPath(); fctx.ellipse(s * 0.88, 0, s * 0.28, s * 0.19, 0, 0, Math.PI * 2); fctx.fill();
      }
      fctx.restore();
    }

    function drawSeaCreature(x, y, ang, sz, kind, now, phase) {
      const t = now * 0.0025 + phase;
      fctx.save(); fctx.translate(x, y); fctx.rotate(ang);
      fctx.strokeStyle = "rgba(186,230,253,0.18)"; fctx.lineWidth = 1.1;
      fctx.beginPath(); fctx.moveTo(sz * 0.9, 0); fctx.lineTo(-sz * 1.7, -sz * 0.8);
      fctx.moveTo(sz * 0.9, 0); fctx.lineTo(-sz * 1.7, +sz * 0.8); fctx.stroke();

      if (kind === "leviathan") {
        const w1 = Math.sin(t * 2) * sz * 0.25, w2 = Math.sin(t * 2 - 1.2) * sz * 0.36;
        fctx.fillStyle = "rgba(7,26,46,0.78)";
        fctx.beginPath();
        fctx.moveTo(sz * 1.1, 0); fctx.quadraticCurveTo(sz * 0.4, -sz * 0.42, -sz * 0.5, -sz * 0.22 + w1);
        fctx.lineTo(-sz * 1.4, -sz * 0.48 + w2); fctx.lineTo(-sz * 1.15, w2); fctx.lineTo(-sz * 1.4, +sz * 0.48 + w2);
        fctx.lineTo(-sz * 0.5, +sz * 0.22 + w1); fctx.quadraticCurveTo(sz * 0.4, +sz * 0.42, sz * 1.1, 0);
        fctx.closePath(); fctx.fill();
        fctx.fillStyle = "rgba(107,228,220,0.48)";
        fctx.beginPath(); fctx.arc(sz * 0.3, 0, sz * 0.11, 0, Math.PI * 2); fctx.fill();
      } else {
        const flap = 0.78 + 0.22 * Math.sin(t * 2.4);
        fctx.fillStyle = "rgba(9,32,54,0.74)";
        fctx.beginPath();
        fctx.moveTo(sz * 0.75, 0); fctx.quadraticCurveTo(sz * 0.1, -sz * 1.1 * flap, -sz * 0.55, -sz * 0.24);
        fctx.lineTo(-sz * 1.3, 0); fctx.lineTo(-sz * 0.55, +sz * 0.24);
        fctx.quadraticCurveTo(sz * 0.1, +sz * 1.1 * flap, sz * 0.75, 0); fctx.closePath(); fctx.fill();
      }
      fctx.restore();
    }

    // ===================== LIVE 60 FPS TACTICAL FX + NATIVE PERSIAN LANDMARKS & CITY BEACONS =====================
    let lastFxT = performance.now();
    function renderFx(now) {
      const dt = Math.min(0.05, (now - lastFxT) / 1000);
      lastFxT = now;

      if (state.cityMode && map && mapLoaded) {
        fctx.clearRect(0, 0, W, H);
        const mz = map.getZoom();
        const tSec = now * 0.001;
        const amb = getPlateAmbient(activeBlockId);

        // 1. ROLLING COASTAL WAVES & OFFSHORE SEA CREATURES (z < 11.5)
        if (mz < 11.5) {
          const seaSz = Math.max(5.5, Math.min(19, (mz - 2.6) * 2.2));
          for (const sc of amb.seaCreatures) {
            sc.ang += sc.turnSpd * dt;
            sc.x += Math.cos(sc.ang) * sc.spd * dt;
            sc.y += Math.sin(sc.ang) * sc.spd * dt;
            if (Math.hypot(sc.x - sc.homeX, sc.y - sc.homeY) > 1.8) sc.ang = Math.atan2(sc.homeY - sc.y, sc.homeX - sc.x);
            const pt = map.project([sc.x, sc.y]);
            if (pt.x < -40 || pt.x > W + 40 || pt.y < -40 || pt.y > H + 40) continue;
            drawSeaCreature(pt.x, pt.y, -sc.ang, seaSz * sc.size, sc.kind, now, sc.phase);
          }

          fctx.save(); fctx.lineCap = "round";
          const wavePx = Math.max(8, Math.min(34, (mz - 2.5) * 4.2));
          for (let i = 0; i < amb.coastWaves.length; i++) {
            const cw = amb.coastWaves[i];
            const p0 = map.project([cw.x0, cw.y0]);
            if (p0.x < -120 || p0.x > W + 120 || p0.y < -120 || p0.y > H + 120) continue;
            const p1 = map.project([cw.x1, cw.y1]);
            for (let k = 0; k < 2; k++) {
              const u = (tSec * 0.34 + cw.phase + k * 0.5) % 1;
              const off = (1 - u) * wavePx;
              fctx.strokeStyle = `rgba(186,230,253,${(Math.sin(u * Math.PI) * 0.42).toFixed(2)})`;
              fctx.lineWidth = Math.max(1.1, 1.8 * (1 - u * 0.4));
              fctx.beginPath();
              fctx.moveTo(p0.x + cw.nx * off, p0.y - cw.ny * off);
              fctx.lineTo(p1.x + cw.nx * off, p1.y - cw.ny * off);
              fctx.stroke();
            }
          }
          fctx.restore();
        }

        // 2. WILDERNESS ANIMALS OUTSIDE CITIES (z 9.2..14.8, NO labels!)
        if (mz >= 9.2 && mz <= 14.8) {
          const wScale = Math.max(2.2, Math.min(7.0, (mz - 8.2) * 1.2));
          for (const wa of amb.wildAnimals) {
            wa.ang += Math.sin(tSec * 0.8 + wa.phase) * dt * 0.6;
            wa.x += Math.cos(wa.ang) * wa.spd * dt;
            wa.y += Math.sin(wa.ang) * wa.spd * dt;
            if (Math.hypot(wa.x - wa.homeX, wa.y - wa.homeY) > 0.25) wa.ang = Math.atan2(wa.homeY - wa.y, wa.homeX - wa.x);
            const pt = map.project([wa.x, wa.y]);
            if (pt.x < -25 || pt.x > W + 25 || pt.y < -25 || pt.y > H + 25) continue;
            drawAnimal(pt.x, pt.y, -wa.ang, wScale, wa.species, now, wa.phase, null);
          }
        }

        // 3. FOCUSED CITY LIVE ACTORS & PLAYER-BUILT GPS MEGASTRUCTURES (z >= 10.5!)
        if (focusedCity && mz >= 10.5) {
          const actors = getCityActors(focusedCity);
          const builtList = state.cityBuildsV7[focusedCity.id] || [];

          for (const b of builtList) {
            const pt = map.project([b.lng, b.lat]);
            if (pt.x < -50 || pt.x > W + 50 || pt.y < -50 || pt.y > H + 50) continue;
            const def = BUILD_DEFS[b.type];
            if (!def) continue;
            const r = Math.max(9, Math.min(24, (mz - 9.5) * 3.1));
            if (def.auraM > 0) {
              const pulse = (tSec * 0.55 + b.lng) % 1;
              fctx.strokeStyle = def.col; fctx.globalAlpha = (1 - pulse) * 0.55; fctx.lineWidth = 1.6;
              fctx.beginPath(); fctx.arc(pt.x, pt.y, r * (1.2 + pulse * 2.2), 0, Math.PI * 2); fctx.stroke();
              fctx.globalAlpha = 1;
            }
            fctx.fillStyle = "rgba(6, 20, 34, 0.92)"; fctx.strokeStyle = def.col; fctx.lineWidth = 2.2;
            fctx.beginPath(); fctx.arc(pt.x, pt.y, r, 0, Math.PI * 2); fctx.fill(); fctx.stroke();
            fctx.font = `${Math.round(r * 1.05)}px sans-serif`;
            fctx.textAlign = "center"; fctx.textBaseline = "middle";
            fctx.fillText(def.icon, pt.x, pt.y + 1);
          }

          const recPct = getCityRecoveryPct(focusedCity);
          const smokeCount = Math.max(2, Math.round(actors.smokes.length * (1 - recPct / 120)));
          for (let i = 0; i < smokeCount; i++) {
            const sm = actors.smokes[i];
            const pt = map.project([sm.lng, sm.lat]);
            if (pt.x < -50 || pt.x > W + 50 || pt.y < -50 || pt.y > H + 50) continue;
            const u = (tSec * 0.22 + sm.phase) % 1;
            const r = Math.max(6, (mz - 9.5) * 3.8 * (0.45 + u * 0.9));
            fctx.fillStyle = `rgba(34,30,30,${((1 - u) * 0.34).toFixed(2)})`;
            fctx.beginPath(); fctx.arc(pt.x + u * 34, pt.y - u * 44, r, 0, Math.PI * 2); fctx.fill();
          }

          if (mz >= 11.8) {
            const vLen = Math.max(6, Math.min(22, (mz - 10.6) * 2.8));
            for (const cv of actors.convoys) {
              cv.lng += Math.cos(cv.ang) * cv.spd * dt;
              cv.lat += Math.sin(cv.ang) * cv.spd * dt;
              if (Math.hypot((cv.lng - focusedCity.lng) / actors.radLng, (cv.lat - focusedCity.lat) / actors.radLat) > 1.2) {
                cv.ang += Math.PI + (Math.sin(cv.phase) * 0.5);
              }
              const pt = map.project([cv.lng, cv.lat]);
              if (pt.x < -30 || pt.x > W + 30 || pt.y < -30 || pt.y > H + 30) continue;
              drawVehicle(pt.x, pt.y, -cv.ang, vLen, cv.kind, now, cv.phase);
            }
          }

          if (mz >= 11.6) {
            const fSz = Math.max(5.5, Math.min(18, (mz - 10.2) * 2.2));
            for (const fl of actors.flyers) {
              fl.ang += fl.turnSpd * dt;
              fl.lng += Math.cos(fl.ang) * fl.spd * dt;
              fl.lat += Math.sin(fl.ang) * fl.spd * dt;
              if (Math.hypot((fl.lng - focusedCity.lng) / actors.radLng, (fl.lat - focusedCity.lat) / actors.radLat) > 1.35) {
                fl.ang = Math.atan2(focusedCity.lat - fl.lat, focusedCity.lng - fl.lng);
              }
              const pt = map.project([fl.lng, fl.lat]);
              if (pt.x < -35 || pt.x > W + 35 || pt.y < -35 || pt.y > H + 35) continue;
              drawFlyer(pt.x, pt.y, -fl.ang, fSz, fl.kind, now, fl.phase);
            }
          }

          if (mz >= 14.0) {
            for (const a of actors.urbanAnimals) {
              a.ang += Math.sin(tSec * 1.4 + a.phase) * dt * (a.kind === "bird" ? 1.5 : 0.9);
              a.lng += Math.cos(a.ang) * a.spd * dt;
              a.lat += Math.sin(a.ang) * a.spd * dt;
              if (Math.hypot((a.lng - focusedCity.lng) / actors.radLng, (a.lat - focusedCity.lat) / actors.radLat) > 1.0) {
                a.ang = Math.atan2(focusedCity.lat - a.lat, focusedCity.lng - a.lng);
              }
              const pt = map.project([a.lng, a.lat]);
              if (pt.x < -20 || pt.x > W + 20 || pt.y < -20 || pt.y > H + 20) continue;
              const sz = a.kind === "dog" ? Math.max(2.2, Math.min(4.8, (mz - 13.0) * 1.15))
                       : a.kind === "cat" ? Math.max(1.8, Math.min(3.8, (mz - 13.0) * 0.88))
                       : Math.max(1.6, Math.min(3.6, (mz - 13.0) * 0.82));
              drawAnimal(pt.x, pt.y, -a.ang, sz, a.kind, now, a.phase, a.extra);
            }
          }

          for (let i = actors.fxBursts.length - 1; i >= 0; i--) {
            const fx = actors.fxBursts[i];
            const u = (now - fx.t0) / 1100;
            if (u >= 1) { actors.fxBursts.splice(i, 1); continue; }
            const pt = map.project([fx.lng, fx.lat]);
            fctx.save(); fctx.strokeStyle = fx.col; fctx.globalAlpha = 1 - u; fctx.lineWidth = 2.6;
            fctx.beginPath(); fctx.arc(pt.x, pt.y, 12 + u * 64, 0, Math.PI * 2); fctx.stroke(); fctx.restore();
          }

          if (activeTool !== "pan" && hoverLngLat && mz >= 11.8) {
            const def = BUILD_DEFS[activeTool];
            const pt = map.project([hoverLngLat.lng, hoverLngLat.lat]);
            const canAfford = def.cost <= 0 || state.sb >= def.cost;
            fctx.save();
            fctx.fillStyle = canAfford ? "rgba(74,222,128,0.24)" : "rgba(244,93,93,0.28)";
            fctx.strokeStyle = canAfford ? "#4ade80" : "#f45d5d";
            fctx.lineWidth = 2; fctx.setLineDash([5, 3]);
            fctx.beginPath(); fctx.arc(pt.x, pt.y, 24, 0, Math.PI * 2); fctx.fill(); fctx.stroke();
            fctx.setLineDash([]);
            fctx.font = "18px sans-serif"; fctx.textAlign = "center"; fctx.textBaseline = "middle";
            fctx.fillText(def.icon, pt.x, pt.y + 1);
            fctx.restore();
          }
        }

        // 4. MACRO 2226 CRISIS CITY BEACONS (Native Crisp Persian RTL — zero glyph server dependency!)
        if (mz < 11.6) {
          const alpha = Math.max(0, Math.min(1, (11.6 - mz) / 1.4));
          fctx.save();
          fctx.textAlign = "center"; fctx.textBaseline = "middle";
          for (const ct of (citiesByPlate[activeBlockId] || [])) {
            if (ct.tier === 2 && mz < 5.0) continue;
            const pt = map.project([ct.lng, ct.lat]);
            if (pt.x < -70 || pt.x > W + 70 || pt.y < -30 || pt.y > H + 30) continue;
            const pct = getCityRecoveryPct(ct);
            const col = pct >= 80 ? "#4ade80" : (pct >= 45 ? "#38bdf8" : (ct.flooded ? "#38bdf8" : "#f45d5d"));
            const tag = pct >= 80 ? "✨" : (pct >= 45 ? "🛠️" : (ct.flooded ? "🌊" : "🚨"));

            const pulse = (tSec * 0.72 + ct.lng * 0.17) % 1;
            fctx.strokeStyle = col; fctx.globalAlpha = alpha * (1 - pulse) * 0.65; fctx.lineWidth = 1.5;
            fctx.beginPath(); fctx.arc(pt.x, pt.y, (ct.tier === 1 ? 6 : 4) + pulse * (ct.tier === 1 ? 17 : 11), 0, Math.PI * 2); fctx.stroke();

            fctx.globalAlpha = alpha;
            fctx.fillStyle = "rgba(4,14,24,0.92)";
            fctx.beginPath(); fctx.arc(pt.x, pt.y, ct.tier === 1 ? 5.2 : 3.6, 0, Math.PI * 2); fctx.fill();
            fctx.strokeStyle = col; fctx.lineWidth = 1.8; fctx.stroke();

            fctx.font = ct.tier === 1 ? "800 11.5px Tahoma,sans-serif" : "700 10px Tahoma,sans-serif";
            fctx.strokeStyle = "rgba(2,10,18,0.95)"; fctx.lineWidth = 3.6;
            const label = `${tag} ${ct.name}`;
            fctx.strokeText(label, pt.x, pt.y - 13);
            fctx.fillStyle = ct.tier === 1 ? "#fffbeb" : "#d8f0f2";
            fctx.fillText(label, pt.x, pt.y - 13);
          }
          fctx.restore();
        }

        // 5. 40 ICONIC LANDMARKS & NATURAL WONDERS ("بقایای ..." & "... سابق") — ALWAYS CRISP & CLICKABLE!
        fctx.save();
        fctx.textAlign = "center"; fctx.textBaseline = "middle";
        for (const lm of WORLD_LANDMARKS) {
          if (lm.b !== activeBlockId) continue;
          const pt = map.project([lm.lng, lm.lat]);
          if (pt.x < -80 || pt.x > W + 80 || pt.y < -40 || pt.y > H + 40) continue;
          const isFormer = lm.status === "former";
          const col = isFormer ? "#f45d5d" : "#f5c15d";
          const ic = isFormer ? "🌊"
            : lm.cat === "mountain" ? "⛰️"
            : lm.cat === "forest" ? "🌲"
            : lm.cat === "bridge" ? "🌉"
            : lm.cat === "river" ? "💧" : "🏛️";

          // Glowing diamond/pin beacon
          const glow = 0.65 + 0.35 * Math.sin(tSec * 3.2 + lm.lng);
          fctx.fillStyle = isFormer ? `rgba(244,93,93,${(0.24 * glow).toFixed(2)})` : `rgba(245,193,93,${(0.24 * glow).toFixed(2)})`;
          fctx.beginPath(); fctx.arc(pt.x, pt.y, 12, 0, Math.PI * 2); fctx.fill();
          fctx.strokeStyle = col; fctx.lineWidth = 1.6; fctx.stroke();

          fctx.fillStyle = col;
          fctx.beginPath(); fctx.arc(pt.x, pt.y, 4.2, 0, Math.PI * 2); fctx.fill();

          if (mz >= 4.2) {
            fctx.font = "800 10.8px Tahoma,sans-serif";
            fctx.strokeStyle = "rgba(3,12,22,0.96)"; fctx.lineWidth = 3.5;
            const txt = `${ic} ${lm.name}`;
            fctx.strokeText(txt, pt.x, pt.y + 18);
            fctx.fillStyle = isFormer ? "#fecaca" : "#fef08a";
            fctx.fillText(txt, pt.x, pt.y + 18);
          }
        }
        fctx.restore();
      }
      requestAnimationFrame(renderFx);
    }
    requestAnimationFrame(renderFx);

    // ===================== CITY UI & CONTROLS SYNC =====================
    function syncCityUi() {
      const mz = map ? map.getZoom() : 5;
      const dispZ = Math.min(18.5, mz + 1.0);
      if (!focusedCity && map) {
        const c = map.getCenter();
        focusedCity = findNearestCityOnPlate(c.lng, c.lat, activeBlockId);
      }
      const crisis = getCrisisForCity(focusedCity);
      const pct = getCityRecoveryPct(focusedCity);

      const provTag = currentProvider ? currentProvider.label : "در حال اتصال...";
      const scaleTxt = dispZ >= 15.0 ? provTag
        : dispZ >= 12.0 ? `نقشه شهر ۲۲۲۶ · ${provTag}`
        : `قطعهٔ جداشدهٔ ۲۲۲۶ (v7.1)`;

      const prof = activeCountry ? callbacks.getProfile(activeCountry) : { name: BLOCKS[activeBlockId]?.label || "قطعه ۲۲۲۶" };
      const titleEl = document.getElementById("cityChipTitle");
      if (titleEl) titleEl.textContent = `🏝️ ${focusedCity ? focusedCity.name : prof.name} — ${scaleTxt}`;
      const zvEl = document.getElementById("cityZoomVal");
      if (zvEl) zvEl.textContent = `زوم ${dispZ.toFixed(1)}/18`;

      const badgeEl = document.getElementById("cityCrisisBadge");
      let statusLabel = crisis.badge, cls = crisis.pill;
      if (pct >= 85) { statusLabel = "✨ آباد و پایدار"; cls = "good"; }
      else if (pct >= 55) { statusLabel = "🛠️ در حال بازسازی"; cls = "mid"; }
      if (badgeEl) {
        badgeEl.className = `crisis-pill ${cls}`;
        badgeEl.textContent = `${statusLabel} (${fa(pct)}٪)`;
      }

      const barEl = document.getElementById("cityBuildBar");
      const toggleBtn = document.getElementById("cityBuildToggle");
      const showBar = state.cityMode && buildBarOpen && mz >= 11.4;
      if (barEl) barEl.classList.toggle("hidden", !showBar);
      if (toggleBtn) toggleBtn.classList.toggle("on", showBar);

      const pBtn = document.getElementById("cityPitchBtn");
      if (pBtn) pBtn.classList.toggle("on", pitch3D);

      if (focusedCity) {
        const bn = document.getElementById("buildCityName");
        const br = document.getElementById("buildRecoveryTxt");
        const bp = document.getElementById("buildProgFill");
        if (bn) bn.textContent = focusedCity.name;
        if (br) br.textContent = `آبادانی ${fa(pct)}٪ · ${statusLabel}`;
        if (bp) bp.style.width = `${pct}%`;
      }
    }

    document.getElementById("cityZoomIn").onclick = () => {
      if (map) flyMapTo(map.getCenter().lng, map.getCenter().lat, Math.min(17.6, map.getZoom() + 1.8), map.getPitch(), 380);
    };
    document.getElementById("cityZoomOut").onclick = () => {
      if (!map) return;
      if (map.getZoom() - 1.8 <= getMinExitMapZoom()) exitToMatchingGlobe(false);
      else flyMapTo(map.getCenter().lng, map.getCenter().lat, map.getZoom() - 1.8, map.getZoom() - 1.8 < 11.5 ? 0 : map.getPitch(), 380);
    };
    const pitchBtn = document.getElementById("cityPitchBtn");
    if (pitchBtn) {
      pitchBtn.onclick = () => {
        pitch3D = !pitch3D;
        pitchBtn.textContent = pitch3D ? "📐 3D" : "🗺️ 2D";
        if (map) map.easeTo({ pitch: pitch3D && map.getZoom() >= 11.5 ? 48 : 0, duration: 450 });
        syncCityUi();
      };
    }
    const themeBtn = document.getElementById("cityThemeBtn");
    if (themeBtn) {
      themeBtn.onclick = () => {
        nightTheme = !nightTheme;
        themeBtn.textContent = nightTheme ? "☀️ روز غبارآلود" : "🌙 شب تاکتیکی";
        if (map && currentProvider) {
          mapLoaded = false;
          map.setStyle(buildApocStyle(currentProvider, nightTheme));
        }
      };
    }
    const buildToggle = document.getElementById("cityBuildToggle");
    if (buildToggle) {
      buildToggle.onclick = () => {
        if (!map) return;
        if (map.getZoom() < 12.8) {
          focusedCity = findNearestCityOnPlate(map.getCenter().lng, map.getCenter().lat, activeBlockId);
          buildBarOpen = true;
          if (focusedCity) flyMapTo(focusedCity.lng, focusedCity.lat, 14.4, (pitch3D && currentProvider?.kind === "vector") ? 48 : 0, 1050);
        } else {
          buildBarOpen = !buildBarOpen;
          syncCityUi();
        }
      };
    }

    const toolsRow = document.getElementById("buildToolsRow");
    if (toolsRow) {
      toolsRow.querySelectorAll(".btool").forEach(btn => {
        btn.onclick = () => {
          activeTool = btn.dataset.tool || "pan";
          toolsRow.querySelectorAll(".btool").forEach(b => b.classList.toggle("active", b === btn));
          if (map) map.getCanvas().style.cursor = activeTool === "pan" ? "grab" : "crosshair";
          const hintEl = document.getElementById("buildToolHint");
          if (hintEl) {
            hintEl.textContent = activeTool === "pan"
              ? "حالت حرکت نقشه و بررسی بناها و خیابان‌ها"
              : `${BUILD_DEFS[activeTool].icon} ${BUILD_DEFS[activeTool].desc}`;
          }
        };
      });
    }

    document.getElementById("exitCityBtn").onclick = () => exitToMatchingGlobe(true);

    // ===================== PUBLIC ENTRY / EXIT API =====================
    function enter(country, realLng, realLat, initialZoom256 = 5.4, smoothDive = false, diveTargetZoom256 = 15.1) {
      activeCountry = country;
      activeBlockId = country ? country.b : "middle_east";
      focusedCity = findNearestCityOnPlate(realLng, realLat, activeBlockId);
      closeLandmarkPopover();
      buildBarOpen = true;
      enteredAt = performance.now();

      const startMz = Math.max(getMinExitMapZoom() + 0.15, Math.min(17.5, initialZoom256 - 1.0));
      const targetMz = Math.max(12.0, Math.min(17.5, diveTargetZoom256 - 1.0));

      state.cityMode = true;
      document.body.classList.add("city-mode");
      layer.classList.add("active");
      layer.style.opacity = "1";
      syncCityUi();

      ensureMapAsync(realLng, realLat, startMz, smoothDive, targetMz);
    }

    function exitToMatchingGlobe(flyOutToSpace = false) {
      if (!state.cityMode) return;
      closeLandmarkPopover();
      if (map && activeCountry) {
        const c = map.getCenter();
        const drifted = FZ.driftedLngLat(c.lng, c.lat, activeCountry.b, state.driftP);
        state.camLng = drifted[0];
        state.camLat = drifted[1];
      }
      state.cityMode = false;
      document.body.classList.remove("city-mode");
      layer.style.opacity = "0";
      layer.classList.remove("active");
      callbacks.onExitCityZoom(flyOutToSpace);
    }

    return { enter, exit: () => exitToMatchingGlobe(false), prewarm: () => {} };
  };
})();
