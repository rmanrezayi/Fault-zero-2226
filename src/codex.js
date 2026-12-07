(() => {
  "use strict";
  const FZ = window.FZ = window.FZ || {};
  const fa = n => String(n).replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[d]);

  const CAT_LABELS = {
    all: "🌐 همه",
    monument: "🏛️ بناها و برج‌ها",
    mountain: "⛰️ کوه‌ها و دره‌ها",
    bridge: "🌉 پل‌ها",
    nature: "🌲 جنگل‌ها و آبراه‌ها"
  };

  FZ.openCodexModal = function(state, helpers) {
    const V7 = window.FZ_V7_DATA || { WORLD_LANDMARKS: [] };
    const BLOCKS = (window.FZ_DATA && window.FZ_DATA.BLOCKS) || {};
    const list = V7.WORLD_LANDMARKS || [];

    const modal = document.getElementById("modal");
    const title = document.getElementById("modalTitle");
    const sub = document.getElementById("modalSub");
    const body = document.getElementById("modalBody");

    let activeCat = "all";
    let activeStatus = "all"; // all | ruins | former
    let searchTerm = "";

    function matchesCat(lm) {
      if (activeCat === "all") return true;
      if (activeCat === "nature") return lm.cat === "forest" || lm.cat === "river";
      return lm.cat === activeCat;
    }

    function render() {
      const filtered = list.filter(lm => {
        if (!matchesCat(lm)) return false;
        if (activeStatus !== "all" && lm.status !== activeStatus) return false;
        if (searchTerm) {
          const q = searchTerm.toLowerCase();
          const hay = `${lm.name} ${lm.orig} ${lm.builder} ${lm.purpose} ${lm.fact} ${BLOCKS[lm.b]?.label || ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      const ruinsN = list.filter(x => x.status === "ruins").length;
      const formerN = list.filter(x => x.status === "former").length;

      title.textContent = "📖 آرشیو دانستنی‌ها و تاریخچهٔ آثار زمین ۲۲۲۶";
      sub.innerHTML = `مجموعهٔ <b>${fa(list.length)} اثر تاریخی و عارضهٔ طبیعی</b> زمین (<b>${fa(ruinsN)} بقایا</b> · <b>${fa(formerN)} سابق/غرق‌شده</b>) — روی نقشه هم با لمس مستقیم خرابه‌ها و قله‌ها باز می‌شود.`;

      const controlsHtml = `
        <div class="codex-search-row">
          <input type="text" id="codexSearchInp" class="codex-search" placeholder="جست‌وجو در نام اثر، سازنده یا کشور (مثلاً: دماوند، برج میلاد، دیوار چین، ونیز...)" value="${searchTerm.replace(/"/g, "&quot;")}" />
          <div class="codex-status-btns">
            <button type="button" class="cstat-btn ${activeStatus==="all"?"active":""}" data-st="all">همه</button>
            <button type="button" class="cstat-btn ${activeStatus==="ruins"?"active":""}" data-st="ruins">بقایا</button>
            <button type="button" class="cstat-btn ${activeStatus==="former"?"active":""}" data-st="former">سابق</button>
          </div>
        </div>
        <div class="tab-row">
          ${Object.entries(CAT_LABELS).map(([k, lbl]) =>
            `<button type="button" class="tab-btn ${activeCat===k?"active":""}" data-cat="${k}">${lbl}</button>`
          ).join("")}
        </div>
      `;

      const cardsHtml = filtered.length ? filtered.map(lm => {
        const isFormer = lm.status === "former";
        const plateLbl = BLOCKS[lm.b]?.label || "";
        return `
          <div class="codex-card ${isFormer ? "is-former" : "is-ruins"}">
            <div class="codex-card-head">
              <div>
                <div class="codex-title">${lm.name}</div>
                <div class="codex-meta">${lm.orig} · <span>${plateLbl}</span></div>
              </div>
              <div class="codex-head-right">
                <span class="codex-badge ${isFormer ? "former" : "ruins"}">${isFormer ? "سابق" : "بقایا"}</span>
                <button type="button" class="codex-fly-btn" data-fly-lm="${lm.id}">📍 روی نقشه</button>
              </div>
            </div>
            <div class="codex-fate"><b>سرنوشت ۲۲۲۶:</b> ${lm.fate}</div>
            <div class="codex-specs">
              <div><small>سازنده / خاستگاه:</small> ${lm.builder}</div>
              <div><small>قدمت / سال ساخت:</small> ${lm.era}</div>
              <div><small>دلیل ساخت و اهمیت:</small> ${lm.purpose}</div>
            </div>
            <div class="codex-fact">💡 <b>دانستنی آموزشی:</b> ${lm.fact}</div>
          </div>
        `;
      }).join("") : `<div class="deal-row"><div><strong>اثری با این فیلتر پیدا نشد.</strong><small>عبارت جست‌وجو یا دسته‌بندی را تغییر بده.</small></div></div>`;

      body.innerHTML = controlsHtml + `<div class="codex-list">${cardsHtml}</div>`;

      const inp = document.getElementById("codexSearchInp");
      if (inp) {
        inp.oninput = e => {
          searchTerm = e.target.value.trim();
          const pos = inp.selectionStart;
          render();
          const nInp = document.getElementById("codexSearchInp");
          if (nInp) { nInp.focus(); nInp.setSelectionRange(pos, pos); }
        };
      }
      body.querySelectorAll("[data-cat]").forEach(b => {
        b.onclick = () => { activeCat = b.dataset.cat; render(); };
      });
      body.querySelectorAll("[data-st]").forEach(b => {
        b.onclick = () => { activeStatus = b.dataset.st; render(); };
      });
      body.querySelectorAll("[data-fly-lm]").forEach(b => {
        b.onclick = () => {
          const lm = list.find(x => x.id === b.dataset.flyLm);
          if (!lm) return;
          modal.classList.remove("open");
          helpers.flyToLandmark?.(lm);
        };
      });
    }

    render();
    modal.classList.add("open");
  };
})();
