/**
 * app.js
 * Logika Simulasi Sistem Pengolahan Kelapa Sawit (TBS ke CPO) Berbasis Kinerja 8 Mesin Industri.
 */
document.addEventListener("DOMContentLoaded", () => {
  const baseMachines = [
    {
      id: "M-01",
      name: "Loading Ramp & Apron Conveyor",
      station: "Penerimaan & Pengumpan TBS",
      baseCap: 48.0,
      basePower: 15.0,
      baseTemp: 40,
      baseMtbf: 430,
      mttr: 1.2,
      desc: "Pintu hidrolik 8-bay dan apron conveyor yang menerima TBS dari truk kebun serta menyalurkannya ke lori rebusan."
    },
    {
      id: "M-02",
      name: "Horizontal Sterilizer (2 Unit)",
      station: "Perebusan Uap 3 Bar (130°C)",
      baseCap: 40.0,
      basePower: 22.0,
      baseTemp: 130,
      baseMtbf: 310,
      mttr: 2.5,
      desc: "Dua bejana tekan paralel bertekanan 2.8–3.0 bar untuk menonaktifkan enzim lipase (menahan FFA) dan melunakkan berondolan."
    },
    {
      id: "M-03",
      name: "Hoisting Crane & Auto-Feeder",
      station: "Transfer Lori ke Thresher",
      baseCap: 42.0,
      basePower: 18.5,
      baseTemp: 52,
      baseMtbf: 360,
      mttr: 1.5,
      desc: "Overhead gantry crane pengangkat lori rebusan yang menuangkan TBS matang ke bunch elevator secara kontinu."
    },
    {
      id: "M-04",
      name: "Rotary Drum Thresher",
      station: "Penebahan (Pemisahan Jangkos)",
      baseCap: 39.0,
      basePower: 30.0,
      baseTemp: 66,
      baseMtbf: 290,
      mttr: 2.0,
      desc: "Drum silinder berkisi yang membanting tandan rebus untuk memisahkan brondolan dari janjangan kosong (EFB)."
    },
    {
      id: "M-05",
      name: "Steam-Heated Digester (2 Unit)",
      station: "Pelumatan Daging Buah (95°C)",
      baseCap: 37.5,
      basePower: 37.0,
      baseTemp: 94,
      baseMtbf: 260,
      mttr: 2.2,
      desc: "Ketel pengaduk bersuhu 90–95°C untuk melumatkan mesocarp sawit agar sel minyak pecah sebelum masuk ke Screw Press."
    },
    {
      id: "M-06",
      name: "Twin Screw Press (2 Unit)",
      station: "Pengempaan Ulir Ganda (Bottleneck)",
      baseCap: 35.0,
      basePower: 45.0,
      baseTemp: 88,
      baseMtbf: 210,
      mttr: 3.0,
      desc: "Stasiun pengempaan bertekanan tinggi untuk mengekstrak Crude Palm Oil (CPO); menjadi bottleneck utama lini jika input > 35 T/j."
    },
    {
      id: "M-07",
      name: "Vibrating Screen & Sand Cyclone",
      station: "Penyaringan Serabut & Pasir",
      baseCap: 41.0,
      basePower: 15.0,
      baseTemp: 82,
      baseMtbf: 340,
      mttr: 1.5,
      desc: "Ayakan getar double-deck dan hydrocyclone untuk memisahkan serabut kasar serta pasir silika dari minyak mentah."
    },
    {
      id: "M-08",
      name: "CST, Oil Purifier & Tangki CPO",
      station: "Pemurnian & Penyimpanan Akhir",
      baseCap: 43.0,
      basePower: 28.0,
      baseTemp: 90,
      baseMtbf: 320,
      mttr: 2.0,
      desc: "Continuous Settling Tank & vacuum purifier sentrifugal untuk memurnikan CPO (<0.15% kadar air) sebelum dipompa ke tangki timbun."
    }
  ];

  const state = {
    scenarioName: "Baseline Normal",
    arrival: 32,
    hours: 14,
    pressRpm: 100,
    maintenance: "normal",
    ripeness: "optimal",
    faults: {},
    selectedMachine: "M-06",
    running: true,
    speed: 3,
    simMinute: 0,
    machineResults: [],
    summary: {},
    experimentLog: []
  };

  const ctrlArrival = document.getElementById("ctrlArrival");
  const ctrlHours = document.getElementById("ctrlHours");
  const ctrlPressRpm = document.getElementById("ctrlPressRpm");
  const ctrlMaintenance = document.getElementById("ctrlMaintenance");
  const ctrlRipeness = document.getElementById("ctrlRipeness");

  const toastEl = document.getElementById("toast");
  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2500);
  }

  const plant3D = new window.PalmOilPlant3D("factory3dCanvas", "labelsLayer", (machineId) => {
    state.selectedMachine = machineId;
    updateInspector();
    renderMachineStrip();
  });

  function evaluateSystem() {
    const pmFactor = state.maintenance === "strict" ? 1.28 : state.maintenance === "poor" ? 0.68 : 1.0;
    const overtimeHours = Math.max(0, state.hours - 14);
    const thermalStress = 1 + Math.pow(overtimeHours / 10, 1.45) * 0.48;
    const pressStress = state.pressRpm > 105 ? 1 + ((state.pressRpm - 105) / 25) * 0.55 : 1.0;

    const ripenessCapFactor = state.ripeness === "unripe" ? 0.91 : state.ripeness === "overripe" ? 0.97 : 1.0;
    const baseOer = state.ripeness === "optimal" ? 21.8 : state.ripeness === "unripe" ? 18.6 : 20.9;
    const baseFfa = state.ripeness === "optimal" ? 2.4 : state.ripeness === "unripe" ? 2.1 : 4.8;

    let incomingFlow = state.arrival;
    let totalWip = 0;
    let totalPowerKw = 0;
    let maxUtil = 0;
    let bottleneckMachine = null;
    let sumAvailability = 0;
    let sumOee = 0;
    let maxTemp = 0;

    const results = baseMachines.map((m) => {
      const isFaulted = Boolean(state.faults[m.id]);

      let effCap = m.baseCap * ripenessCapFactor;
      if (m.id === "M-06") {
        effCap *= state.pressRpm / 100;
      }
      if (isFaulted) {
        effCap *= 0.35;
      }

      const localStress = m.id === "M-06" ? thermalStress * pressStress : thermalStress;
      const effMtbf = (m.baseMtbf * pmFactor) / localStress;
      const availability = isFaulted ? 0.42 : Math.min(0.992, effMtbf / (effMtbf + m.mttr));

      const serviceRate = effCap * availability;
      const util = (incomingFlow / serviceRate) * 100;

      const actualOut = Math.min(incomingFlow, serviceRate);
      const excessRate = Math.max(0, incomingFlow - serviceRate);
      const queueTons = excessRate > 0 ? excessRate * (state.hours * 0.45) : Math.max(0.1, (util / 100) * 0.45);

      const loadRatio = Math.min(1.35, util / 100);
      const tempC = Math.round(
        m.baseTemp + (loadRatio - 0.75) * 18 + overtimeHours * 1.1 + (m.id === "M-06" ? (state.pressRpm - 100) * 0.25 : 0)
      );
      const powerKw =
        m.basePower *
        (0.45 + 0.55 * loadRatio) *
        (m.id === "M-06" ? Math.pow(state.pressRpm / 100, 1.45) : 1);

      const performance = Math.min(1.0, incomingFlow / effCap);
      const quality = Math.max(0.88, 0.99 - Math.max(0, util - 95) * 0.0025);
      const oee = availability * Math.max(0.65, performance) * quality * 100;

      const level = isFaulted || util >= 100 ? "crit" : util >= 85 ? "warn" : "ok";

      if (util > maxUtil) {
        maxUtil = util;
        bottleneckMachine = { id: m.id, name: m.name, util };
      }

      totalWip += queueTons;
      totalPowerKw += powerKw;
      sumAvailability += availability * 100;
      sumOee += oee;
      if (tempC > maxTemp) maxTemp = tempC;

      incomingFlow = actualOut;

      return {
        ...m,
        isFaulted,
        effCap,
        serviceRate,
        incoming: util > 100 ? (serviceRate * util) / 100 : actualOut,
        actualOut,
        util,
        queue: queueTons,
        temp: tempC,
        power: powerKw,
        availability: availability * 100,
        oee,
        level
      };
    });

    const overloadPenalty = Math.max(0, maxUtil - 92) * 0.032;
    const pressSpeedLoss =
      state.pressRpm > 110 ? (state.pressRpm - 110) * 0.025 : state.pressRpm < 90 ? (90 - state.pressRpm) * 0.03 : 0;
    const totalLosses = 1.35 + overloadPenalty + pressSpeedLoss + (state.ripeness === "unripe" ? 0.65 : 0);

    const effOer = Math.max(15.0, baseOer - (totalLosses - 1.35) * 0.72);
    const effFfa = baseFfa + (state.hours > 18 ? (state.hours - 18) * 0.14 : 0) + (totalWip > 12 ? 0.45 : 0);

    const dailyTbsProcessed = incomingFlow * state.hours;
    const dailyCpoTons = dailyTbsProcessed * (effOer / 100);

    state.machineResults = results;
    state.summary = {
      dailyTbsProcessed,
      dailyCpoTons,
      effOer,
      effFfa,
      maxUtil,
      bottleneckMachine,
      totalWip,
      totalLosses,
      avgAvailability: sumAvailability / results.length,
      avgOee: sumOee / results.length,
      totalPowerKw,
      maxTemp
    };

    plant3D.updateState(results, state, dailyCpoTons);
    renderAllUI();
  }

  function renderAllUI() {
    const s = state.summary;

    document.getElementById("valArrival").textContent = `${state.arrival} Ton/jam`;
    document.getElementById("valHours").textContent = `${state.hours} Jam/hari`;
    document.getElementById("valPressRpm").textContent = `${state.pressRpm}%`;
    document.getElementById("activeScenarioBadge").textContent = `SKENARIO AKTIF: ${state.scenarioName.toUpperCase()}`;

    document.getElementById("kpiCpo").innerHTML = `${s.dailyCpoTons.toFixed(1)} <span>Ton/hari</span>`;
    document.getElementById("kpiOer").innerHTML = `Rendemen OER: <b>${s.effOer.toFixed(2)}%</b> · Kadar FFA: <b>${s.effFfa.toFixed(2)}%</b>`;

    document.getElementById("kpiBottleneck").innerHTML = `${s.maxUtil.toFixed(1)}<span>%</span>`;
    document.getElementById("kpiBottleneckName").innerHTML = `Mesin Kritis: <b>${s.bottleneckMachine.id} ${s.bottleneckMachine.name}</b>`;

    document.getElementById("kpiWip").innerHTML = `${s.totalWip.toFixed(1)} <span>Ton TBS</span>`;
    document.getElementById("kpiLosses").innerHTML = `Oil Losses Ampas/Sludge: <b>${s.totalLosses.toFixed(2)}%</b>`;

    document.getElementById("kpiOee").innerHTML = `${s.avgOee.toFixed(1)}<span>%</span>`;
    document.getElementById("kpiEnergy").innerHTML = `Daya Aktif: <b>${Math.round(s.totalPowerKw)} kW</b> · Suhu Maks: <b>${s.maxTemp}°C</b>`;

    renderMachineStrip();
    updateInspector();
    renderCausalDiagnosis();
    renderMachineTable();
    drawAllCharts();
  }

  function renderMachineStrip() {
    const strip = document.getElementById("machineStrip");
    if (!strip) return;
    strip.innerHTML = state.machineResults
      .map(
        (m) => `
        <div class="strip-item ${m.level === "crit" ? "crit" : m.level === "warn" ? "warn" : ""} ${
          state.selectedMachine === m.id ? "selected" : ""
        }" data-mid="${m.id}">
          <span>${m.id}</span>
          <strong>${m.name.split(" ")[0]}</strong>
          <small>${m.isFaulted ? "RUSAK" : m.util.toFixed(0) + "%"}</small>
        </div>`
      )
      .join("");

    strip.querySelectorAll(".strip-item").forEach((el) => {
      el.addEventListener("click", () => {
        state.selectedMachine = el.dataset.mid;
        updateInspector();
        renderMachineStrip();
      });
    });
  }

  function updateInspector() {
    const m = state.machineResults.find((x) => x.id === state.selectedMachine) || state.machineResults[5];
    if (!m) return;

    document.getElementById("inspCode").textContent = m.id;
    document.getElementById("inspName").textContent = m.name;
    document.getElementById("inspDesc").textContent = m.desc;
    document.getElementById("inspUtil").textContent = `${m.util.toFixed(1)}%`;
    document.getElementById("inspCap").textContent = `${m.serviceRate.toFixed(1)} T/j`;
    document.getElementById("inspTemp").textContent = `${m.temp} °C`;
    document.getElementById("inspQueue").textContent = `${m.queue.toFixed(1)} Ton`;
    document.getElementById("inspAvail").textContent = `${m.availability.toFixed(1)}%`;

    const stEl = document.getElementById("inspStatus");
    if (m.isFaulted) {
      stEl.textContent = "BREAKDOWN";
      stEl.className = "insp-state crit";
    } else if (m.util >= 100) {
      stEl.textContent = "BOTTLENECK";
      stEl.className = "insp-state crit";
    } else if (m.util >= 85) {
      stEl.textContent = "BEBAN TINGGI";
      stEl.className = "insp-state warn";
    } else {
      stEl.textContent = "OPTIMAL";
      stEl.className = "insp-state";
    }
  }

  function renderCausalDiagnosis() {
    const listEl = document.getElementById("causalList");
    const badgeEl = document.getElementById("systemHealthBadge");
    const s = state.summary;
    const items = [];

    if (s.maxUtil >= 100) {
      items.push(
        `<li class="crit"><strong>Kalau input TBS (${state.arrival} T/j) melampaui kapasitas ${s.bottleneckMachine.id} (${s.bottleneckMachine.name}):</strong> Maka terjadi <i>bottleneck</i> (ρ = ${s.maxUtil.toFixed(
          1
        )}%), tumpukan antrean WIP mencapai <b>${s.totalWip.toFixed(1)} Ton</b>, dan stasiun hilir mengalami kekurangan umpan (<i>starvation</i>).</li>`
      );
    } else if (s.maxUtil >= 85) {
      items.push(
        `<li class="warn"><strong>Kalau utilisasi ${s.bottleneckMachine.id} berada pada ${s.maxUtil.toFixed(
          1
        )}%:</strong> Maka lini pengolahan berada dekat titik jenuh; fluktuasi kedatangan truk TBS akan langsung memicu antrean di Loading Ramp.</li>`
      );
    } else {
      items.push(
        `<li><strong>Kalau laju TBS ${state.arrival} T/j seimbang dengan kapasitas mesin:</strong> Maka seluruh 8 stasiun beroperasi pada zona optimal (ρ puncak ${s.maxUtil.toFixed(
          1
        )}%) dengan aliran kontinu.</li>`
      );
    }

    if (state.hours > 16) {
      items.push(
        `<li class="warn"><strong>Kalau jam kerja dinaikkan menjadi ${state.hours} jam/hari:</strong> Maka output CPO harian memang meningkat ke <b>${s.dailyCpoTons.toFixed(
          1
        )} Ton</b>, namun waktu jeda maintenance menyusut sehingga suhu kerja naik ke <b>${s.maxTemp}°C</b> dan Availability turun menjadi <b>${s.avgAvailability.toFixed(
          1
        )}%</b>.</li>`
      );
    } else {
      items.push(
        `<li><strong>Kalau durasi operasi dijaga ${state.hours} jam/hari:</strong> Maka tersedia waktu ${
          24 - state.hours
        } jam untuk perawatan preventif &amp; pendinginan mesin, mempertahankan Availability <b>${s.avgAvailability.toFixed(1)}%</b>.</li>`
      );
    }

    if (state.pressRpm > 110) {
      items.push(
        `<li class="warn"><strong>Kalau RPM Screw Press dipaksa ke ${state.pressRpm}%:</strong> Maka daya listrik melonjak ke <b>${Math.round(
          s.totalPowerKw
        )} kW</b> dan tekanan berlebih memecah biji sawit sehingga <i>oil losses</i> naik menjadi <b>${s.totalLosses.toFixed(2)}%</b>.</li>`
      );
    }

    const activeFaults = Object.keys(state.faults).filter((k) => state.faults[k]);
    if (activeFaults.length > 0) {
      items.push(
        `<li class="crit"><strong>Kalau terjadi kerusakan pada ${activeFaults.join(", ")}:</strong> Maka kapasitas stasiun tersebut anjlok 65%, memaksa penurunan kapasitas seluruh lini secara berantai.</li>`
      );
    }

    listEl.innerHTML = items.join("");

    if (s.maxUtil >= 100 || activeFaults.length > 0) {
      badgeEl.textContent = "Bottleneck / Kritis";
      badgeEl.className = "health-badge crit";
    } else if (s.maxUtil >= 85 || state.hours > 17) {
      badgeEl.textContent = "Waspada Beban";
      badgeEl.className = "health-badge warn";
    } else {
      badgeEl.textContent = "Sistem Optimal";
      badgeEl.className = "health-badge";
    }
  }

  function renderMachineTable() {
    const tbody = document.getElementById("machineTableBody");
    if (!tbody) return;
    tbody.innerHTML = state.machineResults
      .map((m) => {
        const label = m.isFaulted ? "BREAKDOWN" : m.util >= 100 ? "BOTTLENECK" : m.util >= 85 ? "TINGGI" : "OPTIMAL";
        const cls = m.level === "crit" ? "crit" : m.level === "warn" ? "warn" : "";
        return `
          <tr>
            <td><b>${m.id}</b></td>
            <td><strong>${m.name}</strong><br><small style="color:#52657d">${m.station}</small></td>
            <td>${m.effCap.toFixed(1)} T/j</td>
            <td>${m.incoming.toFixed(1)} T/j</td>
            <td><b>${m.util.toFixed(1)}%</b></td>
            <td>${m.queue.toFixed(1)} Ton</td>
            <td>${m.temp} °C</td>
            <td>${m.power.toFixed(1)} kW</td>
            <td>${m.availability.toFixed(1)}%</td>
            <td><span class="tbl-badge ${cls}">${label}</span></td>
          </tr>`;
      })
      .join("");
  }

  function setupCanvas(id, defaultH) {
    const canvas = document.getElementById(id);
    if (!canvas) return null;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.parentElement.clientWidth || 500;
    const h = Number(canvas.getAttribute("height")) || defaultH;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function drawAllCharts() {
    const u = setupCanvas("utilChart", 250);
    if (u && state.machineResults.length) {
      const { ctx, w, h } = u;
      const pad = { top: 22, right: 16, bottom: 32, left: 44 };
      const cw = w - pad.left - pad.right;
      const ch = h - pad.top - pad.bottom;
      const maxY = Math.max(120, Math.ceil(state.summary.maxUtil / 10) * 10);

      ctx.font = "10px 'IBM Plex Mono', monospace";
      ctx.strokeStyle = "#e2e8f0";
      for (let i = 0; i <= 4; i++) {
        const y = pad.top + (ch * i) / 4;
        const val = Math.round(maxY - (maxY * i) / 4);
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(w - pad.right, y);
        ctx.stroke();
        ctx.fillStyle = "#52657d";
        ctx.textAlign = "right";
        ctx.fillText(`${val}%`, pad.left - 6, y + 3);
      }

      const y100 = pad.top + ch - (100 / maxY) * ch;
      ctx.strokeStyle = "#dc2626";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(pad.left, y100);
      ctx.lineTo(w - pad.right, y100);
      ctx.stroke();
      ctx.setLineDash([]);

      const slot = cw / state.machineResults.length;
      const bw = Math.min(34, slot * 0.56);
      state.machineResults.forEach((m, idx) => {
        const bh = Math.min(ch, (m.util / maxY) * ch);
        const x = pad.left + idx * slot + (slot - bw) / 2;
        const y = pad.top + ch - bh;
        ctx.fillStyle = m.level === "crit" ? "#dc2626" : m.level === "warn" ? "#d97706" : "#1557a8";
        ctx.fillRect(x, y, bw, bh);

        ctx.fillStyle = "#0f294a";
        ctx.textAlign = "center";
        ctx.fillText(`${m.util.toFixed(0)}%`, x + bw / 2, y - 5);
        ctx.fillStyle = "#52657d";
        ctx.fillText(m.id, x + bw / 2, h - 10);
      });
    }

    const mb = setupCanvas("massChart", 250);
    if (mb && state.summary.effOer) {
      const { ctx, w, h } = mb;
      const oer = Number(state.summary.effOer.toFixed(1));
      const items = [
        { label: "CPO", val: oer, color: "#d97706" },
        { label: "Kernel", val: 5.5, color: "#1557a8" },
        { label: "Jangkos (EFB)", val: 22.0, color: "#0284c7" },
        { label: "Fiber+Shell", val: 20.0, color: "#475569" },
        { label: "Kondensat/Air", val: Number((100 - oer - 47.5).toFixed(1)), color: "#94a3b8" }
      ];
      const pad = { top: 22, right: 16, bottom: 32, left: 42 };
      const cw = w - pad.left - pad.right;
      const ch = h - pad.top - pad.bottom;
      const slot = cw / items.length;
      const bw = Math.min(44, slot * 0.52);

      ctx.font = "10px 'IBM Plex Mono', monospace";
      items.forEach((it, idx) => {
        const bh = (it.val / 60) * ch;
        const x = pad.left + idx * slot + (slot - bw) / 2;
        const y = pad.top + ch - bh;
        ctx.fillStyle = it.color;
        ctx.fillRect(x, y, bw, bh);
        ctx.fillStyle = "#0f294a";
        ctx.textAlign = "center";
        ctx.fillText(`${it.val}%`, x + bw / 2, y - 5);
        ctx.fillStyle = "#52657d";
        ctx.fillText(it.label, x + bw / 2, h - 10);
      });
    }

    const ts = setupCanvas("timeSeriesChart", 250);
    if (ts && state.summary.dailyCpoTons) {
      const { ctx, w, h } = ts;
      const pad = { top: 24, right: 20, bottom: 32, left: 46 };
      const cw = w - pad.left - pad.right;
      const ch = h - pad.top - pad.bottom;
      const cpoRate = state.summary.dailyCpoTons / state.hours;

      ctx.strokeStyle = "#cbd5e1";
      ctx.font = "10px 'IBM Plex Mono', monospace";
      ctx.beginPath();
      ctx.moveTo(pad.left, pad.top);
      ctx.lineTo(pad.left, pad.top + ch);
      ctx.lineTo(w - pad.right, pad.top + ch);
      ctx.stroke();

      ctx.strokeStyle = "#1557a8";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let hr = 0; hr <= state.hours; hr++) {
        const x = pad.left + (hr / 24) * cw;
        const y = pad.top + ch - ((cpoRate * hr) / 260) * ch;
        if (hr === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.strokeStyle = "#dc2626";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let hr = 0; hr <= state.hours; hr++) {
        const x = pad.left + (hr / 24) * cw;
        const wipVal = Math.min(250, (state.summary.totalWip / state.hours) * hr);
        const y = pad.top + ch - (wipVal / 260) * ch;
        if (hr === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      ctx.fillStyle = "#1557a8";
      ctx.fillText("— Akumulasi CPO (Ton)", pad.left + 10, pad.top + 12);
      ctx.fillStyle = "#dc2626";
      ctx.fillText("— Antrean WIP (Ton)", pad.left + 165, pad.top + 12);
      ctx.fillStyle = "#52657d";
      ctx.fillText("0 Jam", pad.left, h - 10);
      ctx.fillText("12 Jam", pad.left + cw * 0.5 - 15, h - 10);
      ctx.fillText("24 Jam", w - pad.right - 34, h - 10);
    }

    const fg = setupCanvas("fatigueChart", 250);
    if (fg) {
      const { ctx, w, h } = fg;
      const pad = { top: 24, right: 20, bottom: 32, left: 46 };
      const cw = w - pad.left - pad.right;
      const ch = h - pad.top - pad.bottom;

      ctx.strokeStyle = "#cbd5e1";
      ctx.font = "10px 'IBM Plex Mono', monospace";
      ctx.beginPath();
      ctx.moveTo(pad.left, pad.top);
      ctx.lineTo(pad.left, pad.top + ch);
      ctx.lineTo(w - pad.right, pad.top + ch);
      ctx.stroke();

      ctx.strokeStyle = "#15803d";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let hr = 8; hr <= 24; hr++) {
        const x = pad.left + ((hr - 8) / 16) * cw;
        const drop = hr > 14 ? Math.pow((hr - 14) / 10, 1.5) * 16 : 0;
        const avail = Math.max(60, 98.5 - drop);
        const y = pad.top + ch - ((avail - 50) / 55) * ch;
        if (hr === 8) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      const activeX = pad.left + ((state.hours - 8) / 16) * cw;
      ctx.strokeStyle = "#d97706";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(activeX, pad.top);
      ctx.lineTo(activeX, pad.top + ch);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#15803d";
      ctx.fillText("— Availability Mesin (%)", pad.left + 10, pad.top + 12);
      ctx.fillStyle = "#b45309";
      ctx.fillText(`| Jam Kerja Aktif: ${state.hours}j`, pad.left + 170, pad.top + 12);
      ctx.fillStyle = "#52657d";
      ctx.fillText("8 Jam", pad.left, h - 10);
      ctx.fillText("16 Jam", pad.left + cw * 0.5 - 15, h - 10);
      ctx.fillText("24 Jam", w - pad.right - 34, h - 10);
    }
  }

  function recordScenario() {
    const s = state.summary;
    state.experimentLog.push({
      run: `RUN-${String(state.experimentLog.length + 1).padStart(2, "0")}`,
      name: state.scenarioName,
      arrival: `${state.arrival} T/j`,
      hours: `${state.hours} jam`,
      rpm: `${state.pressRpm}%`,
      bottleneck: `${s.bottleneckMachine.id} (${s.maxUtil.toFixed(0)}%)`,
      cpo: `${s.dailyCpoTons.toFixed(1)} Ton`,
      oer: `${s.effOer.toFixed(2)}%`,
      oee: `${s.avgOee.toFixed(1)}%`,
      losses: `${s.totalLosses.toFixed(2)}%`
    });
    renderExperimentLog();
    showToast(`Skenario "${state.scenarioName}" disimpan ke tabel perbandingan`);
  }

  function renderExperimentLog() {
    const tbody = document.getElementById("scenarioLogBody");
    if (!tbody) return;
    tbody.innerHTML = state.experimentLog
      .map(
        (r) => `
        <tr>
          <td><b>${r.run}</b></td>
          <td>${r.name}</td>
          <td>${r.arrival}</td>
          <td>${r.hours}</td>
          <td>${r.rpm}</td>
          <td>${r.bottleneck}</td>
          <td><b>${r.cpo}</b></td>
          <td>${r.oer}</td>
          <td>${r.oee}</td>
          <td>${r.losses}</td>
        </tr>`
      )
      .join("");
  }

  function applyPreset(key) {
    state.faults = {};
    document.querySelectorAll(".fault-btn").forEach((b) => b.classList.remove("active"));

    const presets = {
      baseline: { name: "Baseline Normal", arrival: 32, hours: 14, pressRpm: 100, maintenance: "normal", ripeness: "optimal" },
      high_prod: { name: "Produksi Ditingkatkan (+65%)", arrival: 53, hours: 14, pressRpm: 105, maintenance: "normal", ripeness: "optimal" },
      long_hours: { name: "Jam Kerja Dinaikkan (22 Jam)", arrival: 33, hours: 22, pressRpm: 100, maintenance: "normal", ripeness: "optimal" },
      overload_all: { name: "Beban Puncak + 20 Jam + PM Minim", arrival: 48, hours: 20, pressRpm: 120, maintenance: "poor", ripeness: "unripe" },
      optimized: { name: "Optimasi Seimbang + PM Ketat", arrival: 35, hours: 16, pressRpm: 102, maintenance: "strict", ripeness: "optimal" }
    };
    const p = presets[key] || presets.baseline;
    state.scenarioName = p.name;
    state.arrival = p.arrival;
    state.hours = p.hours;
    state.pressRpm = p.pressRpm;
    state.maintenance = p.maintenance;
    state.ripeness = p.ripeness;

    ctrlArrival.value = p.arrival;
    ctrlHours.value = p.hours;
    ctrlPressRpm.value = p.pressRpm;
    ctrlMaintenance.value = p.maintenance;
    ctrlRipeness.value = p.ripeness;

    document.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.preset === key);
    });

    evaluateSystem();
    showToast(`Skenario aktif: ${p.name}`);
  }

  document.querySelectorAll(".preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => applyPreset(btn.dataset.preset));
  });

  [ctrlArrival, ctrlHours, ctrlPressRpm, ctrlMaintenance, ctrlRipeness].forEach((el) => {
    el.addEventListener("input", () => {
      state.scenarioName = "Kustom What-If";
      state.arrival = Number(ctrlArrival.value);
      state.hours = Number(ctrlHours.value);
      state.pressRpm = Number(ctrlPressRpm.value);
      state.maintenance = ctrlMaintenance.value;
      state.ripeness = ctrlRipeness.value;
      document.querySelectorAll(".preset-btn").forEach((b) => b.classList.remove("active"));
      evaluateSystem();
    });
  });

  document.querySelectorAll(".fault-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mid = btn.dataset.fault;
      state.faults[mid] = !state.faults[mid];
      btn.classList.toggle("active", state.faults[mid]);
      state.scenarioName = state.faults[mid] ? `Gangguan Mesin ${mid}` : "Kustom What-If";
      state.selectedMachine = mid;
      evaluateSystem();
      showToast(state.faults[mid] ? `Simulasi Breakdown pada ${mid}` : `Mesin ${mid} kembali normal`);
    });
  });

  document.querySelectorAll(".cam-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".cam-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      plant3D.setCameraPreset(btn.dataset.cam);
    });
  });

  const mobileNav = document.getElementById("mobileNav");
  const menuBtn = document.getElementById("menuBtn");
  if (menuBtn && mobileNav) {
    menuBtn.addEventListener("click", () => mobileNav.classList.toggle("open"));
  }

  document.querySelectorAll(".tab-btn[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.view;
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === target));
      document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${target}`));
      if (mobileNav) mobileNav.classList.remove("open");
      requestAnimationFrame(() => {
        plant3D.onResize();
        drawAllCharts();
      });
    });
  });

  const btnToggleSim = document.getElementById("btnToggleSim");
  btnToggleSim.addEventListener("click", () => {
    state.running = !state.running;
    btnToggleSim.textContent = state.running ? "⏸ Jeda" : "▶ Lanjut";
    document.getElementById("engineDot").classList.toggle("paused", !state.running);
    plant3D.updateState(state.machineResults, state, state.summary.dailyCpoTons);
  });

  document.getElementById("btnResetSim").addEventListener("click", () => {
    state.simMinute = 0;
    applyPreset("baseline");
  });

  document.getElementById("simSpeed").addEventListener("change", (e) => {
    state.speed = Number(e.target.value);
    plant3D.updateState(state.machineResults, state, state.summary.dailyCpoTons);
  });

  document.getElementById("btnSaveScenario").addEventListener("click", recordScenario);
  document.getElementById("btnRecordLog").addEventListener("click", recordScenario);
  document.getElementById("btnClearLog").addEventListener("click", () => {
    state.experimentLog = [];
    renderExperimentLog();
  });

  document.getElementById("btnExportCsv").addEventListener("click", () => {
    const headers = ["Run", "Skenario", "Input_TBS", "Jam_Kerja", "Press_RPM", "Bottleneck", "CPO_Harian", "OER", "OEE", "Oil_Losses"];
    const rows = [
      headers,
      ...state.experimentLog.map((r) => [r.run, r.name, r.arrival, r.hours, r.rpm, r.bottleneck, r.cpo, r.oer, r.oee, r.losses])
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "laporan_simulasi_mesin_pks_cpo.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast("Laporan CSV berhasil diunduh");
  });

  setInterval(() => {
    if (!state.running) return;
    state.simMinute = (state.simMinute + state.speed * 2) % (state.hours * 60);
    const curH = String(Math.floor(state.simMinute / 60)).padStart(2, "0");
    const curM = String(state.simMinute % 60).padStart(2, "0");
    const maxH = String(state.hours).padStart(2, "0");
    document.getElementById("simClockDisplay").textContent = `Operasi: ${curH}:${curM} / ${maxH}:00`;
  }, 500);

  evaluateSystem();
  recordScenario();
  window.addEventListener("resize", drawAllCharts);
});
