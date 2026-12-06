(() => {
  "use strict";
  const FZ = window.FZ = window.FZ || {};
  const fa = n => String(Math.floor(n)).replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[d]);

  FZ.openDoomsdayTable = function(state, targetName, helpers) {
    const RULES = window.FZ_DATA.RULES;
    const modal = document.getElementById("modal");
    const title = document.getElementById("modalTitle");
    const sub = document.getElementById("modalSub");
    const body = document.getElementById("modalBody");
    let activeTab = "contracts";

    function render() {
      title.textContent = `🤝 میز مذاکره آخرالزمانی · ${targetName}`;
      sub.innerHTML = `قراردادهای فعال: <b>${fa(state.contracts.length)}/${fa(RULES.max_active_contracts)}</b> · اندازه خوشه: <b>N=${fa(state.clusterN)}</b> · فشار شکستگی (FP): <b style="color:${state.clusterFP>=70?"#f45d5d":"#6be4dc"}">${fa(state.clusterFP)}/۱۰۰</b>`;

      const tabs = `
        <div class="tab-row">
          <button type="button" class="tab-btn ${activeTab==="contracts"?"active":""}" data-tab="contracts">📜 ۶ قرارداد پایه</button>
          <button type="button" class="tab-btn ${activeTab==="leak"?"active":""}" data-tab="leak">📡 افشاگری (Leak)</button>
          <button type="button" class="tab-btn ${activeTab==="traps"?"active":""}" data-tab="traps">🪤 تله دیپلماتیک</button>
          <button type="button" class="tab-btn ${activeTab==="active"?"active":""}" data-tab="active">📂 فعال (${fa(state.contracts.length)})</button>
        </div>
      `;

      let content = "";
      if (activeTab === "contracts") {
        content = RULES.contracts.map(c => {
          const cCost = c.sign_cost.compute || 0;
          const eCost = c.sign_cost.energy || 0;
          const can = state.contracts.length < RULES.max_active_contracts && state.compute >= cCost && state.energy >= eCost;
          return `<div class="deal-row">
            <div>
              <strong>${c.name} <span style="color:var(--cyan);font-size:9.5px">(${c.members} · ${fa(c.duration)} دور)</span></strong>
              <small>${c.effect}</small>
              <small class="good">وفاداری: ${c.loyalty}</small>
              <small class="warn">خیانت (${c.risk}): ${c.betrayal}</small>
              <small style="color:var(--gold)">امضا: ${fa(cCost)} Compute${eCost ? " + " + fa(eCost) + " انرژی" : ""} · نگهداری هر دور: ۱ Compute</small>
            </div>
            <button type="button" class="deal-act" data-sign="${c.id}" ${can ? "" : "disabled"}>امضا</button>
          </div>`;
        }).join("");
      } else if (activeTab === "leak") {
        const pLeak = Math.max(5, Math.min(95, 45 + 10 * state.techInfo + 5 * 2 + 5 * 1 - 10 * 1 - 5 * 1));
        content = `
          <div class="deal-row">
            <div>
              <strong>📡 عملیات سرقت و افشاگری در Global Wire</strong>
              <small>فرمول: P = 45 + 10I + 5S + 5A − 10D − 5C → احتمال موفقیت فعلی تو: <b style="color:#fde047">${fa(pLeak)}٪</b></small>
              <small>هزینه کل عملیات (سرنخ + نفوذ + انتشار): <b>۷ Compute</b> · پیمان مخفی هدف برای کل ۱۹۵ کشور افشا و غیرقابل‌حذف می‌شود.</small>
            </div>
            <button type="button" class="deal-act purple" id="runLeakBtn" ${state.compute >= 7 ? "" : "disabled"}>اجرای افشا</button>
          </div>
          <div class="deal-row">
            <div>
              <strong>🛡️ عملیات ضدافشا (Counter-Leak)</strong>
              <small>هزینه ۴ Compute — قبل از انتشار نهایی، یک افشاگری علیه خودت را خنثی کن.</small>
            </div>
            <button type="button" class="deal-act" id="runCounterLeak" ${state.compute >= 4 ? "" : "disabled"}>فعال‌سازی</button>
          </div>
        `;
      } else if (activeTab === "traps") {
        const pDet = Math.max(5, Math.min(90, 20 + 15 * 1 + 10 * 1 - 15 * state.techInfo));
        content = `<div style="font-size:10px;color:#fde68a;margin-bottom:6px">احتمال لو رفتن تله توسط هدف (P_detect): <b>${fa(pDet)}٪</b> (بسته به ضدجاسوسی هدف و فناوری تو)</div>` +
          RULES.traps.map(t => {
            const cCost = t.cost.compute || 0;
            const oCost = t.cost.ore || 0;
            const can = state.compute >= cCost && state.ore >= oCost;
            return `<div class="deal-row">
              <div>
                <strong>🪤 ${t.name}</strong>
                <small>شرط فعال‌سازی: ${t.trigger}</small>
                <small class="warn">اثر: ${t.effect}</small>
                <small style="color:var(--gold)">هزینه: ${fa(cCost)} Compute${oCost ? " + " + fa(oCost) + " Ore" : ""}</small>
              </div>
              <button type="button" class="deal-act danger" data-trap="${t.id}" ${can ? "" : "disabled"}>کارگذاری</button>
            </div>`;
          }).join("");
      } else {
        if (!state.contracts.length) {
          content = `<div class="deal-row"><div><strong>هیچ قرارداد فعالی نداری.</strong><small>حواست باشد: در خوشه‌های بزرگ‌تر از ۵ عضو، فشار شکستگی (FP) هر روز بالا می‌رود!</small></div></div>`;
        } else {
          content = state.contracts.map((c, idx) => `
            <div class="deal-row">
              <div>
                <strong>${c.name} با ${c.partner}</strong>
                <small>باقی‌مانده: ${fa(c.turnsLeft)} دور · نگهداری: ۱ Compute در روز</small>
              </div>
              <button type="button" class="deal-act danger" data-betray="${idx}">خیانت / خروج</button>
            </div>
          `).join("");
        }
      }

      body.innerHTML = tabs + content;

      body.querySelectorAll("[data-tab]").forEach(btn => {
        btn.onclick = () => { activeTab = btn.dataset.tab; render(); };
      });
      body.querySelectorAll("[data-sign]").forEach(btn => {
        btn.onclick = () => {
          const c = RULES.contracts.find(x => x.id === btn.dataset.sign);
          if (!c) return;
          state.compute -= (c.sign_cost.compute || 0);
          state.energy  -= (c.sign_cost.energy || 0);
          state.contracts.push({ id: c.id, name: c.name, partner: targetName, turnsLeft: c.duration });
          state.clusterN = Math.min(20, state.clusterN + 1);
          helpers.toast(`📜 «${c.name}» با ${targetName} امضا شد (نگهداری روزانه: ۱ Compute).`);
          helpers.syncHud();
          render();
        };
      });
      body.querySelectorAll("[data-trap]").forEach(btn => {
        btn.onclick = () => {
          const t = RULES.traps.find(x => x.id === btn.dataset.trap);
          if (!t) return;
          state.compute -= (t.cost.compute || 0);
          state.ore -= (t.cost.ore || 0);
          const pDet = Math.max(5, Math.min(90, 20 + 15 * 1 + 10 * 1 - 15 * state.techInfo));
          if (Math.random() * 100 < pDet) {
            state.compute = Math.max(0, state.compute - 2);
            helpers.toast(`⚠️ تله «${t.name}» توسط ${targetName} کشف شد! -۲ Compute و افت اعتبار.`);
          } else {
            helpers.toast(`🪤 تله مخفی «${t.name}» در متن قرارداد با ${targetName} کار گذاشته شد!`);
          }
          helpers.syncHud();
          modal.classList.remove("open");
        };
      });
      body.querySelectorAll("[data-betray]").forEach(btn => {
        btn.onclick = () => {
          const idx = Number(btn.dataset.betray);
          const removed = state.contracts.splice(idx, 1)[0];
          state.cohesion = Math.max(0, state.cohesion - 8);
          state.clusterN = Math.max(1, state.clusterN - 1);
          helpers.toast(`🗡️ قرارداد «${removed.name}» شکسته شد! (-۸ انسجام و ۳ روز برچسب عهدشکن)`);
          helpers.syncHud();
          render();
        };
      });
      const leakBtn = document.getElementById("runLeakBtn");
      if (leakBtn) {
        leakBtn.onclick = () => {
          state.compute -= 7;
          const pLeak = Math.max(5, Math.min(95, 45 + 10 * state.techInfo + 10));
          if (Math.random() * 100 <= pLeak) {
            helpers.setCassandra(`⚡ افشاگری Global Wire: پیمان مخفی ${targetName} برای تمام دولت‌ها فاش شد و تحت نظارت جهانی رفت!`);
            helpers.toast("📡 افشاگری موفق بود! سند در Global Wire ثبت و غیرقابل‌حذف شد.");
          } else {
            helpers.toast("❌ عملیات نفوذ شکست خورد؛ دفاع سایبری هدف جلوی افشا را گرفت.");
          }
          helpers.syncHud();
          modal.classList.remove("open");
        };
      }
      const clBtn = document.getElementById("runCounterLeak");
      if (clBtn) {
        clBtn.onclick = () => {
          state.compute -= 4;
          helpers.toast("🛡️ سپر ضدافشا برای این دور فعال شد.");
          helpers.syncHud();
        };
      }
    }

    render();
    modal.classList.add("open");
  };
})();
