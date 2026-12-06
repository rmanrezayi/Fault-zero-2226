(() => {
  "use strict";
  const FZ = window.FZ = window.FZ || {};
  const fa = n => String(Math.floor(n)).replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[d]);

  FZ.openArsenalModal = function(state, targetCountry, helpers) {
    const RULES = window.FZ_DATA.RULES;
    const modal = document.getElementById("modal");
    const title = document.getElementById("modalTitle");
    const sub = document.getElementById("modalSub");
    const body = document.getElementById("modalBody");
    const tProf = targetCountry ? helpers.getProfile(targetCountry) : null;
    const mult = (1 + state.ph / 100).toFixed(2);
    const cdLeft = Math.max(0, state.nextWeaponDay - state.day);

    title.textContent = tProf ? `☢️ زرادخانه فراتر از اتم ← هدف: ${tProf.name}` : "☢️ زرادخانه ۱۲ فاجعه (فراتر از اتم)";
    sub.innerHTML = `بودجه حاکمیت (SB): <b>${fa(state.sb)}</b> · حرارت شخصی (PH): <b style="color:#f5c15d">${fa(state.ph)}</b> (ضریب بازگشت ×${mult}) · بدهی سیاره (GD): <b style="color:#f45d5d">${state.gd.toFixed(1)}</b>${cdLeft > 0 ? `<br><span style="color:#fca5a5">سقف کنش: ${fa(cdLeft)} روز تا شلیک بعدی باقی مانده (۱ شلیک هر ۲۱ روز)</span>` : ""}`;

    body.innerHTML = RULES.disasters.map(d => {
      const canFire = Boolean(targetCountry && targetCountry.id !== state.homeId && cdLeft === 0 && state.sb >= d.sb && state.energy >= d.energy);
      return `<div class="deal-row">
        <div>
          <strong>${d.icon} ${fa(d.num)}) ${d.name} <span style="color:var(--cyan);font-size:9.5px">(فیوز ${fa(d.fuse)} روز)</span></strong>
          <small>${d.summary}</small>
          <small class="good">خنثی‌سازی: ${d.counter}</small>
          <small class="warn">بازگشت ضربه (×${mult}): ${d.backfire}</small>
          <small style="color:var(--gold)">هزینه: ${fa(d.sb)} SB${d.energy ? " + " + fa(d.energy) + " انرژی" : ""} · PH +${fa(d.ph)} · GD +${d.gd}</small>
        </div>
        <button type="button" class="deal-act danger" data-fire="${d.id}" ${canFire ? "" : "disabled"}>${targetCountry ? "قفل فیوز" : "انتخاب هدف"}</button>
      </div>`;
    }).join("");

    body.querySelectorAll("[data-fire]").forEach(btn => {
      btn.onclick = () => {
        const d = RULES.disasters.find(x => x.id === btn.dataset.fire);
        if (!d || !targetCountry) return;
        state.sb -= d.sb;
        state.energy -= d.energy;
        state.ph += d.ph;
        state.gd = +(state.gd + d.gd).toFixed(1);
        state.nextWeaponDay = state.day + RULES.weapon_cooldown_days;
        state.activeFuses.push({
          weaponId: d.id,
          weaponName: d.name,
          icon: d.icon,
          targetId: targetCountry.id,
          targetName: tProf.name,
          detonateDay: state.day + d.fuse,
          ph: d.ph
        });
        helpers.setCassandra(`${d.icon} فیوز ${fa(d.fuse)} روزه قفل شد: «${d.name}» به سمت ${tProf.name} (اجرا در روز ${fa(state.day + d.fuse)})!`);
        helpers.toast(`${d.icon} فیوز «${d.name}» قفل شد! هزینه پرداخت گردید و بازگشتی نیست.`);
        helpers.syncHud();
        modal.classList.remove("open");
      };
    });

    modal.classList.add("open");
  };

  FZ.openThroneModal = function(state, helpers) {
    const RULES = window.FZ_DATA.RULES;
    const modal = document.getElementById("modal");
    document.getElementById("modalTitle").textContent = `👑 پروتکل تخت و فشار پایان فصل (روز ${fa(state.day)} از ۱۰۰)`;
    const aFactor = state.quotaPct < 40 ? 0.60 : (state.quotaPct > 100 ? 0.80 : 1.00);
    const cs = (Math.sqrt(state.tiles) * (state.cohesion / 100) * (1 - 0.15 * Math.max(0, state.clusterN - 5)) * aFactor).toFixed(2);
    document.getElementById("modalSub").innerHTML = `امتیاز تداوم فعلی تو (CS): <b style="color:#4ade80">${cs}</b> · بدهی سیاره (GD): <b style="color:#f45d5d">${state.gd.toFixed(1)}/۱۰۰</b> · فشار شکستگی خوشه (FP): <b>${fa(state.clusterFP)}/۱۰۰</b>`;

    const schedHtml = RULES.throne_schedule.map(s => {
      const passed = state.day >= s.execute;
      return `<div class="deal-row">
        <div>
          <strong>${passed ? "✅" : "⏳"} اعلام روز ${fa(s.announce)} ← اجرا روز ${fa(s.execute)}</strong>
          <small>سقف دولت‌های زندهٔ واجد صلاحیت پس از حذف: <b>${fa(s.max_alive)} کشور</b></small>
        </div>
        <span style="color:${s.max_alive===1?"#fde047":"var(--cyan)"};font-weight:900;font-size:11px">${s.max_alive===1?"تنها ۱ برنده":"سقف "+fa(s.max_alive)}</span>
      </div>`;
    }).join("");

    const fusesHtml = state.activeFuses.length
      ? state.activeFuses.map(f => `<div class="deal-row"><div><strong>${f.icon} فیوز فعال: ${f.weaponName} ← ${f.targetName}</strong><small>روز انفجار کاساندرا: روز ${fa(f.detonateDay)} (${fa(Math.max(0, f.detonateDay - state.day))} روز مانده)</small></div></div>`).join("")
      : `<div class="deal-row"><div><strong>فیوز فعال در مدار وجود ندارد.</strong><small>با کلیک روی هر کشور رقیب می‌توانی از زرادخانهٔ ۱۲ فاجعه فیوز ۷ روزه قفل کنی.</small></div></div>`;

    const gdHtml = RULES.gd_thresholds.map(g => `
      <div class="deal-row">
        <div><strong>${state.gd >= g.gd ? "🔥 فعال شده" : "🔒"} آستانه GD = ${fa(g.gd)}: ${g.name}</strong><small>${g.desc}</small></div>
      </div>
    `).join("");

    document.getElementById("modalBody").innerHTML =
      `<div style="font-size:11px;color:var(--gold);font-weight:800;margin-bottom:4px">⏱ فیوزهای ۷ روزه کاساندرا:</div>` + fusesHtml +
      `<div style="font-size:11px;color:var(--gold);font-weight:800;margin:8px 0 4px">👑 جدول حذف پروتکل تخت (ضمانت ریاضیِ ۱ برنده):</div>` + schedHtml +
      `<div style="font-size:11px;color:var(--danger);font-weight:800;margin:8px 0 4px">🌍 آستانه‌های بدهی سیاره (GD):</div>` + gdHtml;

    modal.classList.add("open");
  };
})();
