/* NR Mart Executive Dashboard — Interactive Analytics Engine */
const DEMO_USER = "judge";
const DEMO_PASS = "nrmart2024";

const VIEW_LABELS = {
  overview: "1. ภาพรวม (Overview)",
  branches: "2. สาขา & พื้นที่ (Q1)",
  seasonality: "3. ฤดูกาล & การกระจาย (Q2)",
  discounts: "4. ส่วนลด & ช่องทาง (Q3–Q4)",
  customers: "5. ลูกค้า & ตารางบิล (Q5)",
  quality: "6. คุณภาพข้อมูล 4 มิติ (ระดับชาติ)",
};

const MONTH_LABELS = {
  "2024-01": "ม.ค.", "2024-02": "ก.พ.", "2024-03": "มี.ค.", "2024-04": "เม.ย.",
  "2024-05": "พ.ค.", "2024-06": "มิ.ย.", "2024-07": "ก.ค.", "2024-08": "ส.ค.",
  "2024-09": "ก.ย.", "2024-10": "ต.ค.", "2024-11": "พ.ย.", "2024-12": "ธ.ค.",
};

const state = {
  bundle: null,
  filtered: [],
  activeView: "overview",
  sortBy: "dt",
  sortDir: "desc",
  charts: {},
  initialLoadMs: 0,
};

const fmtNum = (n, dec = 0) =>
  Number(n || 0).toLocaleString("th-TH", { minimumFractionDigits: dec, maximumFractionDigits: dec });

const fmtBaht = (n) => `${fmtNum(n, 2)} ฿`;

function $(id) {
  return document.getElementById(id);
}

/* ---------- Auth ---------- */
function initAuth() {
  const isAuth = sessionStorage.getItem("nrmart_auth") === "1";
  if (isAuth) {
    showApp();
  }

  $("login-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const u = $("username").value.trim();
    const p = $("password").value.trim();
    if (u === DEMO_USER && p === DEMO_PASS) {
      $("login-error").classList.add("hidden");
      sessionStorage.setItem("nrmart_auth", "1");
      showApp();
    } else {
      $("login-error").classList.remove("hidden");
    }
  });

  $("demo-login-btn").addEventListener("click", () => {
    $("username").value = DEMO_USER;
    $("password").value = DEMO_PASS;
    sessionStorage.setItem("nrmart_auth", "1");
    showApp();
  });

  $("btn-logout").addEventListener("click", () => {
    sessionStorage.removeItem("nrmart_auth");
    $("app-shell").classList.add("hidden");
    $("login-screen").classList.remove("hidden");
  });
}

function showApp() {
  $("login-screen").classList.add("hidden");
  $("app-shell").classList.remove("hidden");
  if (!state.bundle) {
    loadData();
  }
}

/* ---------- Data Loading & States ---------- */
async function loadData(simulateError = false) {
  const t0 = performance.now();
  $("state-loading").classList.remove("hidden");
  $("state-error").classList.add("hidden");
  $("state-empty").classList.add("hidden");
  $("views-container").classList.add("hidden");

  try {
    if (simulateError) {
      throw new Error("จำลองข้อผิดพลาดการเชื่อมต่อเซิร์ฟเวอร์ (Simulated Network Error)");
    }
    if (window.NRMART_BUNDLE) {
      state.bundle = window.NRMART_BUNDLE;
    } else {
      const res = await fetch("data/clean/dashboard_bundle.json");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.bundle = await res.json();
    }
    state.initialLoadMs = Math.max(1, Math.round(performance.now() - t0));

    populateFilterOptions();
    renderAuditAndQuality();
    applyFilters();
  } catch (err) {
    $("state-loading").classList.add("hidden");
    $("views-container").classList.add("hidden");
    $("error-message").textContent = `รายละเอียด: ${err.message} — กรุณากดปุ่ม "ลองใหม่อีกครั้ง" เพื่อโหลดข้อมูลใหม่`;
    $("state-error").classList.remove("hidden");
  }
}

function populateFilterOptions() {
  const monthSel = $("f-month");
  if (monthSel.options.length <= 1) {
    Object.entries(MONTH_LABELS).forEach(([k, label]) => {
      const opt = document.createElement("option");
      opt.value = k;
      opt.textContent = `${label} 2024 (${k})`;
      monthSel.appendChild(opt);
    });
  }

  const brSel = $("f-branch");
  if (brSel.options.length <= 1) {
    state.bundle.branches.forEach((b) => {
      const opt = document.createElement("option");
      opt.value = b.branch_code;
      opt.textContent = `${b.branch_code} — ${b.branch_name} (${b.province})`;
      brSel.appendChild(opt);
    });
  }
}

/* ---------- Filtering Engine ---------- */
function applyFilters() {
  if (!state.bundle) return;
  const t0 = performance.now();

  const fMonth = $("f-month").value;
  const fBranch = $("f-branch").value;
  const fChannel = $("f-channel").value;
  const fCat = $("f-category").value;
  const fSeg = $("f-segment").value;
  const fSearch = $("f-search").value.trim().toLowerCase();

  const branchNameMap = Object.fromEntries(
    state.bundle.branches.map((b) => [b.branch_code, `${b.branch_code} ${b.branch_name} ${b.province}`.toLowerCase()])
  );

  const out = [];
  for (const o of state.bundle.orders) {
    if (fMonth !== "ALL" && o.m !== fMonth) continue;
    if (fBranch !== "ALL" && o.b !== fBranch) continue;
    if (fChannel !== "ALL" && o.ch !== fChannel) continue;
    if (fSeg !== "ALL" && o.s !== fSeg) continue;
    if (fCat !== "ALL" && !o.cats[fCat]) continue;
    if (fSearch) {
      const hay = `${o.id.toLowerCase()} ${branchNameMap[o.b] || ""}`;
      if (!hay.includes(fSearch)) continue;
    }

    if (fCat === "ALL") {
      out.push(o);
    } else {
      const [cNs, cGp, cQ] = o.cats[fCat];
      out.push({ ...o, ns: cNs, gp: cGp, q: cQ });
    }
  }

  state.filtered = out;
  $("state-loading").classList.add("hidden");
  $("state-error").classList.add("hidden");

  if (out.length === 0 && state.activeView !== "quality") {
    $("views-container").classList.add("hidden");
    $("state-empty").classList.remove("hidden");
    $("active-filter-summary").textContent = "พบ 0 บิลที่ตรงกับเงื่อนไข";
  } else {
    $("state-empty").classList.add("hidden");
    $("views-container").classList.remove("hidden");
    $("active-filter-summary").textContent = `แสดงข้อมูล ${fmtNum(out.length)} บิล (จากทั้งหมด ${fmtNum(state.bundle.orders.length)} บิล)`;
    renderAllViews();
  }

  const filterMs = Math.max(1, Math.round(performance.now() - t0));
  $("perf-telemetry").textContent = `Initial Load: ${state.initialLoadMs} ms | Filter Latency: ${filterMs} ms`;
}

function resetFilters() {
  $("f-month").value = "ALL";
  $("f-branch").value = "ALL";
  $("f-channel").value = "ALL";
  $("f-category").value = "ALL";
  $("f-segment").value = "ALL";
  $("f-search").value = "";
  applyFilters();
}

/* ---------- Chart Helpers ---------- */
const fmtShortBaht = (v) => (Math.abs(v) >= 1000 ? `฿${(v / 1000).toFixed(0)}K` : `฿${Math.round(v)}`);

function makeGrad(ctx, cTop, cBot) {
  const g = ctx.createLinearGradient(0, 0, 0, 300);
  g.addColorStop(0, cTop);
  g.addColorStop(1, cBot);
  return g;
}

function initChartDefaults() {
  if (typeof Chart === "undefined") return;
  if (typeof ChartDataLabels !== "undefined" && !Chart.registry.plugins.get("datalabels")) {
    Chart.register(ChartDataLabels);
  }
  Chart.defaults.font.family = '"Noto Sans Thai", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  Chart.defaults.font.size = 12;
  Chart.defaults.color = "#475569";
  Chart.defaults.plugins.legend.labels.usePointStyle = true;
  Chart.defaults.plugins.legend.labels.boxWidth = 9;
  Chart.defaults.plugins.legend.labels.padding = 14;
  Chart.defaults.plugins.tooltip.backgroundColor = "rgba(15, 23, 42, 0.92)";
  Chart.defaults.plugins.tooltip.padding = 10;
  Chart.defaults.plugins.tooltip.cornerRadius = 8;
  Chart.defaults.plugins.tooltip.titleFont = { weight: "700", size: 13 };
  if (Chart.defaults.plugins.datalabels) {
    Chart.defaults.plugins.datalabels.display = false;
  }
}

function renderChart(canvasId, buildConfig) {
  if (typeof Chart === "undefined") {
    const wrap = $(canvasId)?.parentElement;
    if (wrap) {
      wrap.innerHTML = `<div style="display:grid;place-items:center;height:100%;color:var(--text-muted);font-size:13px;text-align:center;padding:16px;">ไม่สามารถโหลดไลบรารีกราฟ (Chart.js) ในโหมดออฟไลน์ได้<br/>กรุณาเชื่อมต่ออินเทอร์เน็ตหรือดูตัวเลขสรุปในตารางด้านล่าง</div>`;
    }
    return;
  }
  if (state.charts[canvasId]) {
    state.charts[canvasId].destroy();
  }
  const ctx = $(canvasId).getContext("2d");
  const config = typeof buildConfig === "function" ? buildConfig(ctx) : buildConfig;
  state.charts[canvasId] = new Chart(ctx, config);
}

function setInsight(id, what, soWhat, nowWhat) {
  $(id).innerHTML = `
    <div><strong>What:</strong> ${what}</div>
    <div><strong>So What:</strong> ${soWhat}</div>
    <div><strong>Now What:</strong> ${nowWhat}</div>
  `;
}

/* ---------- Render All Views ---------- */
function renderAllViews() {
  const rows = state.filtered;
  const branches = state.bundle.branches;
  const branchMap = Object.fromEntries(branches.map((b) => [b.branch_code, b]));

  const totOrders = rows.length;
  const totSales = rows.reduce((s, r) => s + r.ns, 0);
  const totGp = rows.reduce((s, r) => s + r.gp, 0);
  const totQty = rows.reduce((s, r) => s + r.q, 0);
  const marginPct = totSales ? (totGp / totSales) * 100 : 0;
  const aov = totOrders ? totSales / totOrders : 0;

  // 1. KPI Cards
  $("kpi-cards").innerHTML = `
    <div class="kpi-card" data-goto="branches">
      <div class="kpi-label">ยอดขายสุทธิรวม (Net Sales)</div>
      <div class="kpi-value">${fmtBaht(totSales)}</div>
      <div class="kpi-sub positive">จาก ${fmtNum(totOrders)} บิล (${fmtNum(totQty)} ชิ้น) • คลิกดูสาขา →</div>
    </div>
    <div class="kpi-card" data-goto="branches">
      <div class="kpi-label">กำไรขั้นต้น (Gross Profit)</div>
      <div class="kpi-value">${fmtBaht(totGp)}</div>
      <div class="kpi-sub positive">Gross Margin เฉลี่ย ${marginPct.toFixed(2)}%</div>
    </div>
    <div class="kpi-card" data-goto="discounts">
      <div class="kpi-label">ยอดซื้อเฉลี่ยต่อบิล (AOV)</div>
      <div class="kpi-value">${fmtBaht(aov)}</div>
      <div class="kpi-sub">เฉลี่ย ${(totOrders ? totQty / totOrders : 0).toFixed(2)} ชิ้น/บิล • คลิกดูส่วนลด →</div>
    </div>
    <div class="kpi-card" data-goto="customers">
      <div class="kpi-label">สัดส่วนลูกค้า Walk-in</div>
      <div class="kpi-value">${(totOrders ? (rows.filter((r) => r.s === "Non-Member").length / totOrders) * 100 : 0).toFixed(1)}%</div>
      <div class="kpi-sub">คลิกดูโอกาสแปลงเป็นสมาชิก →</div>
    </div>
  `;

  // Aggregate by Branch
  const brAgg = {};
  branches.forEach((b) => {
    brAgg[b.branch_code] = { ...b, orders: 0, ns: 0, gp: 0, q: 0 };
  });
  for (const r of rows) {
    const a = brAgg[r.b];
    if (!a) continue;
    a.orders += 1;
    a.ns += r.ns;
    a.gp += r.gp;
    a.q += r.q;
  }
  const brList = Object.values(brAgg)
    .map((b) => ({
      ...b,
      margin: b.ns ? (b.gp / b.ns) * 100 : 0,
      aov: b.orders ? b.ns / b.orders : 0,
      perSqm: b.floor_area_sqm ? b.ns / b.floor_area_sqm : 0,
    }))
    .sort((a, b) => b.ns - a.ns);

  const topBr = brList[0];
  const lowMarginBr = [...brList].sort((a, b) => a.margin - b.margin)[0];

  // Overview & Branch Bar Charts
  const buildBrChart = (ctx) => ({
    type: "bar",
    data: {
      labels: brList.map((b) => `${b.branch_code} ${b.branch_name}`),
      datasets: [
        {
          label: "ยอดขายสุทธิ (฿)",
          data: brList.map((b) => Math.round(b.ns)),
          backgroundColor: makeGrad(ctx, "#1d4ed8", "#60a5fa"),
          borderRadius: 7,
          borderSkipped: false,
        },
        {
          label: "กำไรขั้นต้น (฿)",
          data: brList.map((b) => Math.round(b.gp)),
          backgroundColor: makeGrad(ctx, "#059669", "#34d399"),
          borderRadius: 7,
          borderSkipped: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 22 } },
      plugins: {
        datalabels: {
          display: true,
          anchor: "end",
          align: "top",
          offset: 2,
          color: "#334155",
          font: { size: 10.5, weight: "700" },
          formatter: (v) => fmtShortBaht(v),
        },
        tooltip: {
          callbacks: { label: (c) => `${c.dataset.label}: ${fmtBaht(c.raw)}` },
        },
      },
      scales: {
        x: { grid: { display: false } },
        y: {
          beginAtZero: true,
          grid: { color: "#e2e8f0" },
          ticks: { callback: (v) => fmtShortBaht(v) },
          title: { display: true, text: "บาท (THB)" },
        },
      },
    },
  });
  renderChart("chart-ov-branch", buildBrChart);
  renderChart("chart-br-bar", buildBrChart);

  setInsight(
    "ins-ov-branch",
    `${topBr.branch_code} ${topBr.branch_name} มียอดขายสูงสุด (${fmtBaht(topBr.ns)}, Margin ${topBr.margin.toFixed(2)}%) ขณะที่ ${lowMarginBr.branch_code} ${lowMarginBr.branch_name} มี Margin ต่ำสุด (${lowMarginBr.margin.toFixed(2)}%)`,
    "สาขาที่มี Margin ต่ำกำลังขายสินค้ากลุ่มกำไรบางหรือลดราคาสูงเกินไป ทำให้กำไรขั้นต้นไม่โตตามยอดขาย",
    `ยกระดับการคุมส่วนลดและปรับ Product Mix ของ ${lowMarginBr.branch_code} ให้ใกล้เคียง ${topBr.branch_code}`
  );
  setInsight(
    "ins-br-bar",
    `${topBr.branch_code} ทำกำไรสูงสุด ${fmtBaht(topBr.gp)} ส่วน ${lowMarginBr.branch_code} ทำกำไร ${fmtBaht(lowMarginBr.gp)}`,
    "ความแตกต่างของ Margin ระหว่างสาขาสูงสุดและต่ำสุดห่างกันชัดเจน",
    "ตรวจสอบโครงสร้างสินค้าขายดีและสัดส่วนส่วนลดของสาขาที่ Margin ต่ำกว่า 25%"
  );

  // Branch Scatter: Area vs Margin %
  renderChart("chart-br-scatter", {
    type: "scatter",
    data: {
      datasets: [
        {
          label: "สาขา NR Mart (พื้นที่ ตร.ม. vs Margin %)",
          data: brList.map((b) => ({
            x: b.floor_area_sqm,
            y: Number(b.margin.toFixed(2)),
            label: `${b.branch_code} ${b.branch_name}`,
          })),
          backgroundColor: brList.map((b) => (b.margin < 25 ? "#dc2626" : "#1d4ed8")),
          borderColor: "#ffffff",
          borderWidth: 2,
          pointRadius: brList.map((b) => (b.margin < 25 ? 10 : 8)),
          pointHoverRadius: 12,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 20, right: 24 } },
      plugins: {
        datalabels: {
          display: true,
          align: "top",
          offset: 6,
          color: "#0f172a",
          font: { size: 11, weight: "700" },
          formatter: (v) => `${v.label} (${v.y}%)`,
        },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.raw.label}: พื้นที่ ${ctx.raw.x} ตร.ม., Margin ${ctx.raw.y}%`,
          },
        },
      },
      scales: {
        x: { min: 90, max: 350, grid: { color: "#e2e8f0" }, title: { display: true, text: "พื้นที่ขาย (ตร.ม.)" } },
        y: { beginAtZero: true, max: 45, grid: { color: "#e2e8f0" }, ticks: { callback: (v) => `${v}%` }, title: { display: true, text: "Gross Margin (%)" } },
      },
    },
  });
  setInsight(
    "ins-br-scatter",
    `B01 นางรอง (180 ตร.ม.) ทำยอดขายต่อ ตร.ม. สูงสุด ส่วน ${lowMarginBr.branch_code} (${lowMarginBr.floor_area_sqm} ตร.ม.) อยู่จุดต่ำสุดด้าน Margin (${lowMarginBr.margin.toFixed(2)}%)`,
    "ขนาดพื้นที่ไม่ใช่ตัวกำหนดความสามารถในการทำกำไรทั้งหมด แต่ขึ้นอยู่กับสัดส่วนสินค้าที่ขายได้",
    "ขยายพื้นที่วางสินค้ากลุ่ม Margin สูง (เช่น ของใช้ส่วนตัว) ในสาขาขนาดเล็ก"
  );

  // Branch Table
  $("tbl-branches").querySelector("tbody").innerHTML = brList
    .map(
      (b) => `
      <tr>
        <td><strong>${b.branch_code}</strong></td>
        <td>${b.branch_name}</td>
        <td>${b.province}</td>
        <td class="num">${fmtNum(b.floor_area_sqm)}</td>
        <td class="num">${fmtNum(b.orders)}</td>
        <td class="num">${fmtNum(b.ns, 2)}</td>
        <td class="num">${fmtNum(b.gp, 2)}</td>
        <td class="num"><span class="pill ${b.margin >= 32 ? "pill-green" : b.margin < 25 ? "pill-red" : "pill-amber"}">${b.margin.toFixed(2)}%</span></td>
        <td class="num">${fmtNum(b.aov, 2)}</td>
        <td class="num">${fmtNum(b.perSqm, 2)}</td>
      </tr>`
    )
    .join("");

  // Monthly Trend
  const mKeys = Object.keys(MONTH_LABELS);
  const mAgg = Object.fromEntries(mKeys.map((m) => [m, { ns: 0, gp: 0, orders: 0 }]));
  for (const r of rows) {
    if (mAgg[r.m]) {
      mAgg[r.m].ns += r.ns;
      mAgg[r.m].gp += r.gp;
      mAgg[r.m].orders += 1;
    }
  }
  renderChart("chart-ov-monthly", (ctx) => ({
    type: "line",
    data: {
      labels: mKeys.map((m) => MONTH_LABELS[m]),
      datasets: [
        {
          label: "ยอดขายสุทธิ (฿)",
          data: mKeys.map((m) => Math.round(mAgg[m].ns)),
          borderColor: "#1d4ed8",
          backgroundColor: makeGrad(ctx, "rgba(29,78,216,0.24)", "rgba(29,78,216,0.01)"),
          borderWidth: 2.5,
          pointRadius: 4,
          pointBackgroundColor: "#1d4ed8",
          fill: true,
          tension: 0.3,
        },
        {
          label: "กำไรขั้นต้น (฿)",
          data: mKeys.map((m) => Math.round(mAgg[m].gp)),
          borderColor: "#059669",
          backgroundColor: makeGrad(ctx, "rgba(5,150,105,0.20)", "rgba(5,150,105,0.01)"),
          borderWidth: 2.5,
          pointRadius: 4,
          pointBackgroundColor: "#059669",
          fill: true,
          tension: 0.3,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        tooltip: {
          callbacks: { label: (c) => `${c.dataset.label}: ${fmtBaht(c.raw)}` },
        },
      },
      scales: {
        x: { grid: { display: false } },
        y: {
          beginAtZero: true,
          grid: { color: "#e2e8f0" },
          ticks: { callback: (v) => fmtShortBaht(v) },
          title: { display: true, text: "บาท (THB)" },
        },
      },
    },
  }));
  const peakM = [...mKeys].sort((a, b) => mAgg[b].ns - mAgg[a].ns)[0];
  const lowM = [...mKeys].sort((a, b) => mAgg[a].ns - mAgg[b].ns)[0];
  setInsight(
    "ins-ov-monthly",
    `ยอดขายพีกสุดในเดือน ${MONTH_LABELS[peakM]} (${fmtBaht(mAgg[peakM].ns)}) และต่ำสุดในเดือน ${MONTH_LABELS[lowM]} (${fmtBaht(mAgg[lowM].ns)})`,
    "ยอดขายมีความผันผวนตามเทศกาลปีใหม่ สงกรานต์ และปลายปีอย่างชัดเจน",
    `เตรียมสต็อกสินค้าล่วงหน้าก่อนเข้าเดือน ${MONTH_LABELS[peakM]} และจัดโปรโมชันกระตุ้นยอดช่วงโลว์ (${MONTH_LABELS[lowM]})`
  );

  // Key Insights List on Overview
  $("ov-insights-list").innerHTML = [
    `<strong>1. สาขาผู้นำ vs สาขาต้องเร่งแก้:</strong> B04 เมืองนครราชสีมา ทำกำไรสูงสุด (37.40% Margin) ขณะที่ B03 ประโคนชัย เหลือ 19.88% ทั้งที่ขายได้ 2,458.50 ฿/ตร.ม.`,
    `<strong>2. ส่วนลด 5% คุ้มค่าที่สุด:</strong> ให้ AOV 402.97 ฿ และกำไรเฉลี่ย 152.39 ฿/บิล ส่วนลด 15%–20% ทำให้เกิดรายการขาดทุน 220 รายการ`,
    `<strong>3. LINE เติบโตก้าวกระโดดปลายปี:</strong> ขยับสัดส่วนจาก 2.02% (ม.ค.) เป็น 34.66% (พ.ย.) แซง Online ขึ้นมาเป็นช่องทางดิจิทัลอันดับ 1`,
    `<strong>4. ฤดูกาลกำไรพีกในเดือน ก.ค. (48.92% Margin):</strong> หนุนโดยหมวด <em>ของใช้ส่วนตัว</em> ที่ทำยอดขายสูงสุดในเดือน ก.ค.`,
    `<strong>5. โอกาสจากลูกค้า Walk-in (Non-Member):</strong> สร้างกำไรขั้นต้นถึง 292,041 ฿ (Margin 34.87%) เหมาะแก่การทำแคมเปญดึงเข้าสู่ระบบสมาชิก`,
  ]
    .map((t) => `<div style="padding:8px 12px; background:var(--surface-alt); border-radius:8px;">${t}</div>`)
    .join("");

  // Distribution 1: Histogram of Order Value (AOV)
  const bins = [
    { label: "0–150 ฿", min: 0, max: 150, count: 0 },
    { label: "151–300 ฿", min: 150, max: 300, count: 0 },
    { label: "301–500 ฿", min: 300, max: 500, count: 0 },
    { label: "501–800 ฿", min: 500, max: 800, count: 0 },
    { label: "> 800 ฿", min: 800, max: Infinity, count: 0 },
  ];
  for (const r of rows) {
    const b = bins.find((x) => r.ns > x.min && r.ns <= x.max) || bins[0];
    b.count += 1;
  }
  renderChart("chart-dist-aov", (ctx) => ({
    type: "bar",
    data: {
      labels: bins.map((b) => b.label),
      datasets: [
        {
          label: "จำนวนบิล",
          data: bins.map((b) => b.count),
          backgroundColor: makeGrad(ctx, "#0284c7", "#38bdf8"),
          borderRadius: 8,
          borderSkipped: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 22 } },
      plugins: {
        datalabels: {
          display: true,
          anchor: "end",
          align: "top",
          color: "#0f172a",
          font: { size: 11, weight: "700" },
          formatter: (v) => `${fmtNum(v)} บิล`,
        },
      },
      scales: {
        x: { grid: { display: false }, title: { display: true, text: "ช่วงยอดซื้อสุทธิต่อบิล (บาท)" } },
        y: { beginAtZero: true, grid: { color: "#e2e8f0" }, title: { display: true, text: "จำนวนบิล" } },
      },
    },
  }));
  const topBin = [...bins].sort((a, b) => b.count - a.count)[0];
  setInsight(
    "ins-dist-aov",
    `บิลส่วนใหญ่อยู่ในช่วง ${topBin.label} (${fmtNum(topBin.count)} บิล หรือ ${(totOrders ? (topBin.count / totOrders) * 100 : 0).toFixed(1)}%)`,
    "การกระจายตัวเบ้ขวา (Right-skewed) มีบิลขนาดเล็ก-กลางเป็นฐานหลัก และมีบิลใหญ่ (> 800 ฿) ช่วยดึงค่าเฉลี่ย",
    "จัดชุด Bundle ราคา 350–500 ฿ เพื่อดันลูกค้ากลุ่ม 151–300 ฿ ให้ขยับขนาดตะกร้าขึ้น"
  );

  // Distribution 2: Margin % Range (Min-Median-Max) by Discount Tier
  const dKeys = [0, 5, 10, 15, 20];
  const dMargins = Object.fromEntries(dKeys.map((d) => [d, []]));
  for (const r of rows) {
    if (dMargins[r.d] && r.ns > 0) dMargins[r.d].push((r.gp / r.ns) * 100);
  }
  const marginStats = dKeys.map((d) => {
    const arr = dMargins[d].sort((a, b) => a - b);
    if (!arr.length) return { d, min: 0, med: 0, max: 0 };
    const mid = Math.floor(arr.length / 2);
    return { d, min: Number(arr[0].toFixed(1)), med: Number(arr[mid].toFixed(1)), max: Number(arr[arr.length - 1].toFixed(1)) };
  });
  renderChart("chart-dist-margin", {
    type: "bar",
    data: {
      labels: marginStats.map((s) => `ลด ${s.d}%`),
      datasets: [
        {
          label: "ช่วง Min–Max Margin %",
          data: marginStats.map((s) => [s.min, s.max]),
          backgroundColor: "rgba(37,99,235,0.2)",
          borderColor: "#2563eb",
          borderWidth: 1.5,
          borderRadius: 6,
        },
        {
          label: "ค่ามัธยฐาน (Median Margin %)",
          data: marginStats.map((s) => s.med),
          type: "line",
          borderColor: "#dc2626",
          backgroundColor: "#dc2626",
          borderWidth: 2.5,
          pointRadius: 5,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        datalabels: {
          display: (c) => c.datasetIndex === 1,
          align: "top",
          offset: 4,
          color: "#dc2626",
          font: { size: 11, weight: "700" },
          formatter: (v) => `${v}%`,
        },
      },
      scales: {
        x: { grid: { display: false } },
        y: { grid: { color: "#e2e8f0" }, ticks: { callback: (v) => `${v}%` }, title: { display: true, text: "Gross Margin (%)" } },
      },
    },
  });
  setInsight(
    "ins-dist-margin",
    `ส่วนลด 15%–20% ทำให้ค่าต่ำสุด (Min) ของบิลติดลบชัดเจน ขณะที่ส่วนลด 5% มีค่ามัธยฐาน Margin สูงแข็งแรง`,
    "การกระจายตัวของกำไรแปรผกผันกับการลดราคาเกิน 10%",
    "กำหนดเกณฑ์ห้ามให้ส่วนลดเกิน 10% กับสินค้าที่ Margin ตั้งต้นต่ำกว่า 25%"
  );

  // Category Bar
  const catNames = ["ของใช้ส่วนตัว", "ของใช้ในบ้าน", "อาหารแห้ง", "เครื่องปรุงรส", "เครื่องดื่ม", "ขนมขบเคี้ยว"];
  const catAgg = Object.fromEntries(catNames.map((c) => [c, { ns: 0, gp: 0 }]));
  for (const r of rows) {
    for (const [c, vals] of Object.entries(r.cats)) {
      if (catAgg[c]) {
        catAgg[c].ns += vals[0];
        catAgg[c].gp += vals[1];
      }
    }
  }
  const catSorted = catNames.map((c) => ({ c, ...catAgg[c] })).sort((a, b) => b.ns - a.ns);
  renderChart("chart-cat-bar", (ctx) => ({
    type: "bar",
    data: {
      labels: catSorted.map((x) => x.c),
      datasets: [
        {
          label: "ยอดขายสุทธิ (฿)",
          data: catSorted.map((x) => Math.round(x.ns)),
          backgroundColor: makeGrad(ctx, "#1d4ed8", "#60a5fa"),
          borderRadius: 7,
          borderSkipped: false,
        },
        {
          label: "กำไรขั้นต้น (฿)",
          data: catSorted.map((x) => Math.round(x.gp)),
          backgroundColor: makeGrad(ctx, "#059669", "#34d399"),
          borderRadius: 7,
          borderSkipped: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 22 } },
      plugins: {
        datalabels: {
          display: true,
          anchor: "end",
          align: "top",
          color: "#334155",
          font: { size: 10.5, weight: "700" },
          formatter: (v) => fmtShortBaht(v),
        },
        tooltip: {
          callbacks: { label: (c) => `${c.dataset.label}: ${fmtBaht(c.raw)}` },
        },
      },
      scales: {
        x: { grid: { display: false } },
        y: {
          beginAtZero: true,
          grid: { color: "#e2e8f0" },
          ticks: { callback: (v) => fmtShortBaht(v) },
          title: { display: true, text: "บาท (THB)" },
        },
      },
    },
  }));
  setInsight(
    "ins-cat-bar",
    `หมวด "${catSorted[0].c}" ทำยอดขายสูงสุด (${fmtBaht(catSorted[0].ns)}) และทำกำไรขั้นต้นสูงสุด (${fmtBaht(catSorted[0].gp)})`,
    "หมวดของใช้ส่วนตัวและของใช้ในบ้านเป็นแกนหลักในการสร้างกำไรให้ร้าน",
    "วางแผนจัดพื้นที่ Shelf และสต็อกรับช่วงพีกของแต่ละหมวด (ของใช้ส่วนตัว ก.ค., ของใช้ในบ้าน ม.ค., เครื่องดื่ม พ.ย.)"
  );

  // Discount Impact & Table (Q3)
  const discAgg = Object.fromEntries(dKeys.map((d) => [d, { orders: 0, ns: 0, gp: 0, lossOrders: 0 }]));
  for (const r of rows) {
    const da = discAgg[r.d];
    if (da) {
      da.orders += 1;
      da.ns += r.ns;
      da.gp += r.gp;
      if (r.ll > 0) da.lossOrders += 1;
    }
  }
  const discList = dKeys.map((d) => {
    const x = discAgg[d];
    return {
      d,
      ...x,
      margin: x.ns ? (x.gp / x.ns) * 100 : 0,
      aov: x.orders ? x.ns / x.orders : 0,
      gpPerOrd: x.orders ? x.gp / x.orders : 0,
    };
  });
  renderChart("chart-disc-impact", (ctx) => ({
    type: "bar",
    data: {
      labels: discList.map((x) => `ลด ${x.d}%`),
      datasets: [
        {
          label: "AOV (บาท)",
          data: discList.map((x) => Number(x.aov.toFixed(1))),
          backgroundColor: makeGrad(ctx, "#1d4ed8", "#60a5fa"),
          borderRadius: 7,
          borderSkipped: false,
          yAxisID: "y",
        },
        {
          label: "Gross Margin (%)",
          data: discList.map((x) => Number(x.margin.toFixed(1))),
          type: "line",
          borderColor: "#d97706",
          backgroundColor: "#d97706",
          borderWidth: 3,
          pointRadius: 5,
          yAxisID: "y1",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 22 } },
      plugins: {
        datalabels: {
          display: true,
          align: (c) => (c.datasetIndex === 1 ? "top" : "end"),
          anchor: (c) => (c.datasetIndex === 1 ? "center" : "end"),
          offset: 4,
          color: (c) => (c.datasetIndex === 1 ? "#b45309" : "#1e3a8a"),
          font: { size: 11, weight: "700" },
          formatter: (v, c) => (c.datasetIndex === 1 ? `${v}%` : `฿${Math.round(v)}`),
        },
      },
      scales: {
        x: { grid: { display: false } },
        y: { beginAtZero: true, position: "left", grid: { color: "#e2e8f0" }, ticks: { callback: (v) => `฿${v}` }, title: { display: true, text: "AOV (บาท)" } },
        y1: { beginAtZero: true, max: 48, position: "right", grid: { drawOnChartArea: false }, ticks: { callback: (v) => `${v}%` }, title: { display: true, text: "Margin (%)" } },
      },
    },
  }));
  setInsight(
    "ins-disc-impact",
    `ส่วนลด 5% ให้ AOV สูงสุด (${fmtBaht(discList[1].aov)}) และ Margin ${discList[1].margin.toFixed(2)}% ส่วนลด 20% เหลือ Margin เพียง ${discList[4].margin.toFixed(2)}%`,
    "ส่วนลดเกิน 10% ไม่ช่วยเพิ่มขนาดตะกร้า แต่ทำลายกำไรขั้นต้นอย่างหนัก",
    "ใช้นโยบายส่วนลด 5% แบบมีขั้นต่ำต่อบิล และยกเลิกส่วนลด 15–20% แบบเหมาทั้งบิล"
  );

  $("tbl-discounts").querySelector("tbody").innerHTML = discList
    .map(
      (x) => `
      <tr>
        <td><strong>${x.d}%</strong></td>
        <td class="num">${fmtNum(x.orders)}</td>
        <td class="num">${fmtNum(x.ns, 2)}</td>
        <td class="num">${fmtNum(x.gp, 2)}</td>
        <td class="num"><span class="pill ${x.margin >= 30 ? "pill-green" : x.margin < 20 ? "pill-red" : "pill-amber"}">${x.margin.toFixed(2)}%</span></td>
        <td class="num">${fmtNum(x.aov, 2)}</td>
        <td class="num">${fmtNum(x.gpPerOrd, 2)}</td>
        <td class="num">${x.lossOrders > 0 ? `<span class="pill pill-red">${fmtNum(x.lossOrders)} บิล</span>` : "0"}</td>
      </tr>`
    )
    .join("");

  // Channel Mix Stacked 100% (Q4)
  const chNames = ["หน้าร้าน", "LINE", "Online", "Unknown"];
  const chColors = ["#1d4ed8", "#059669", "#d97706", "#94a3b8"];
  const chMonth = Object.fromEntries(mKeys.map((m) => [m, { หน้าร้าน: 0, LINE: 0, Online: 0, Unknown: 0, tot: 0 }]));
  for (const r of rows) {
    if (chMonth[r.m]) {
      chMonth[r.m][r.ch] = (chMonth[r.m][r.ch] || 0) + r.ns;
      chMonth[r.m].tot += r.ns;
    }
  }
  renderChart("chart-chan-mix", {
    type: "bar",
    data: {
      labels: mKeys.map((m) => MONTH_LABELS[m]),
      datasets: chNames.map((ch, idx) => ({
        label: ch,
        data: mKeys.map((m) => (chMonth[m].tot ? Number(((chMonth[m][ch] / chMonth[m].tot) * 100).toFixed(1)) : 0)),
        backgroundColor: chColors[idx],
        borderRadius: 3,
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        datalabels: {
          display: (c) => c.dataset.data[c.dataIndex] >= 10,
          color: "#ffffff",
          font: { size: 10, weight: "700" },
          formatter: (v) => `${Math.round(v)}%`,
        },
        tooltip: {
          callbacks: { label: (c) => `${c.dataset.label}: ${c.raw}%` },
        },
      },
      scales: {
        x: { stacked: true, grid: { display: false } },
        y: { stacked: true, max: 100, ticks: { callback: (v) => `${v}%` }, title: { display: true, text: "สัดส่วนยอดขาย (%)" } },
      },
    },
  });
  setInsight(
    "ins-chan-mix",
    `ช่องทาง LINE เพิ่มสัดส่วนจาก ${chMonth["2024-01"].tot ? ((chMonth["2024-01"].LINE / chMonth["2024-01"].tot) * 100).toFixed(1) : 0}% (ม.ค.) เป็น ${chMonth["2024-11"].tot ? ((chMonth["2024-11"].LINE / chMonth["2024-11"].tot) * 100).toFixed(1) : 0}% (พ.ย.)`,
    "พฤติกรรมลูกค้าชุมชนหันมาสั่งซื้อผ่านแชท LINE OA เพิ่มขึ้นอย่างรวดเร็วในช่วงครึ่งปีหลัง",
    "จัดสรรงบพัฒนา LINE OA Catalog และระบบรับออเดอร์อัตโนมัติรองรับปี 2568"
  );

  // Customer Segments (Q5)
  const segNames = ["Bronze", "Non-Member", "Silver", "Gold"];
  const segAgg = Object.fromEntries(segNames.map((s) => [s, { orders: 0, ns: 0, gp: 0 }]));
  for (const r of rows) {
    if (segAgg[r.s]) {
      segAgg[r.s].orders += 1;
      segAgg[r.s].ns += r.ns;
      segAgg[r.s].gp += r.gp;
    }
  }
  const segList = segNames.map((s) => {
    const x = segAgg[s];
    return {
      s,
      ...x,
      margin: x.ns ? (x.gp / x.ns) * 100 : 0,
      aov: x.orders ? x.ns / x.orders : 0,
    };
  });
  renderChart("chart-cust-seg", (ctx) => ({
    type: "bar",
    data: {
      labels: segList.map((x) => (x.s === "Non-Member" ? "Walk-in (Non-Member)" : x.s)),
      datasets: [
        {
          label: "ยอดขายสุทธิ (฿)",
          data: segList.map((x) => Math.round(x.ns)),
          backgroundColor: makeGrad(ctx, "#1d4ed8", "#60a5fa"),
          borderRadius: 7,
          borderSkipped: false,
        },
        {
          label: "กำไรขั้นต้น (฿)",
          data: segList.map((x) => Math.round(x.gp)),
          backgroundColor: makeGrad(ctx, "#059669", "#34d399"),
          borderRadius: 7,
          borderSkipped: false,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 22 } },
      plugins: {
        datalabels: {
          display: true,
          anchor: "end",
          align: "top",
          color: "#334155",
          font: { size: 10.5, weight: "700" },
          formatter: (v) => fmtShortBaht(v),
        },
        tooltip: {
          callbacks: { label: (c) => `${c.dataset.label}: ${fmtBaht(c.raw)}` },
        },
      },
      scales: {
        x: { grid: { display: false } },
        y: {
          beginAtZero: true,
          grid: { color: "#e2e8f0" },
          ticks: { callback: (v) => fmtShortBaht(v) },
          title: { display: true, text: "บาท (THB)" },
        },
      },
    },
  }));
  setInsight(
    "ins-cust-seg",
    `Walk-in สร้างกำไรขั้นต้น ${fmtBaht(segAgg["Non-Member"].gp)} ขณะที่ Gold มี AOV สูงสุด (${fmtBaht(segList[3].aov)})`,
    "ลูกค้า Walk-in ยังไม่ถูกเก็บข้อมูลเข้า CRM ทำให้เสียโอกาสทำตลาดซ้ำ",
    "จัดโปรโมชันสมัครสมาชิกฟรีหน้าเคาน์เตอร์ (รับคูปอง 5%) และทำโปรแกรม VIP รักษากลุ่ม Gold"
  );

  $("tbl-segments").querySelector("tbody").innerHTML = segList
    .map(
      (x) => `
      <tr>
        <td><strong>${x.s === "Non-Member" ? "Non-Member (Walk-in)" : x.s}</strong></td>
        <td class="num">${fmtNum(x.orders)}</td>
        <td class="num">${fmtNum(x.ns, 2)}</td>
        <td class="num">${fmtNum(x.gp, 2)}</td>
        <td class="num">${x.margin.toFixed(2)}%</td>
        <td class="num">${fmtNum(x.aov, 2)}</td>
      </tr>`
    )
    .join("");

  renderOrdersTable(branchMap);
}

function renderOrdersTable(branchMap) {
  const dir = state.sortDir === "asc" ? 1 : -1;
  const sorted = [...state.filtered].sort((a, b) => {
    const va = a[state.sortBy];
    const vb = b[state.sortBy];
    if (typeof va === "number") return (va - vb) * dir;
    return String(va).localeCompare(String(vb)) * dir;
  });

  $("tbl-orders").querySelector("tbody").innerHTML = sorted
    .slice(0, 100)
    .map(
      (r) => `
      <tr>
        <td><code>${r.id}</code></td>
        <td>${r.dt}</td>
        <td>${r.b} (${branchMap[r.b]?.branch_name || ""})</td>
        <td>${r.ch}</td>
        <td>${r.s}</td>
        <td class="num">${r.d}%</td>
        <td class="num">${fmtNum(r.ns, 2)}</td>
        <td class="num ${r.gp < 0 ? "pill-red" : ""}">${fmtNum(r.gp, 2)}</td>
      </tr>`
    )
    .join("");
}

function renderAuditAndQuality() {
  const a = state.bundle.audit;
  const rows = [
    ["branches.csv", a.branches.raw_rows, a.branches.clean_rows, "ข้อมูลสาขาทั้ง 5 แห่งครบถ้วนและเป็นมาตรฐาน"],
    ["products.csv", a.products.raw_rows, a.products.clean_rows, `ลบ product_id ซ้ำ ${a.products.duplicates_removed} แถว, ปรับหมวดหมู่ ${a.products.categories_standardized} แถว, เติม cost_price ${a.products.missing_cost_imputed} รายการ`],
    ["customers.csv", a.customers.raw_rows, a.customers.clean_rows, `แปลงวันเกิด พ.ศ. ${a.customers.be_dates_converted} แถว, gender ว่าง ${a.customers.missing_gender} แถว, อายุผิดปกติ ${a.customers.invalid_age} ราย`],
    ["orders.csv", a.orders.raw_rows, a.orders.clean_rows, `ลบซ้ำ ${a.orders.duplicates_removed}, แปลง พ.ศ. ${a.orders.be_dates_converted}, ตัดเกิน Cutoff ${a.orders.after_cutoff_removed}, ตัดสาขา B06 ${a.orders.orphan_branch_removed}, แก้ส่วนลดทศนิยม ${a.orders.discount_decimal_fixed}`],
    ["order_items.csv", a.order_items.raw_rows, a.order_items.clean_rows, `ตัด Orphan order ${a.order_items.orphan_order_removed}, Orphan product ${a.order_items.orphan_product_removed}, qty<=0 ${a.order_items.qty_nonpos_removed}, ล้าง ฿ ${a.order_items.price_currency_fixed}, เติมราคาว่าง ${a.order_items.price_missing_imputed}`],
  ];
  $("tbl-audit").querySelector("tbody").innerHTML = rows
    .map(
      (r) => `
      <tr>
        <td><strong>${r[0]}</strong></td>
        <td class="num">${fmtNum(r[1])}</td>
        <td class="num">${fmtNum(r[2])}</td>
        <td>${r[3]}</td>
      </tr>`
    )
    .join("");
}

/* ---------- Navigation, Export & Modals ---------- */
function switchView(view) {
  state.activeView = view;
  document.querySelectorAll(".nav-tab").forEach((t) => {
    t.classList.toggle("active", t.dataset.view === view);
  });
  document.querySelectorAll(".view-panel").forEach((p) => {
    p.classList.toggle("hidden", p.id !== `view-${view}`);
  });

  if (view === "overview") {
    $("crumb-sep").classList.add("hidden");
    $("crumb-current").textContent = "";
  } else {
    $("crumb-sep").classList.remove("hidden");
    $("crumb-current").textContent = VIEW_LABELS[view] || view;
  }

  if (view === "quality") {
    $("state-empty").classList.add("hidden");
    $("views-container").classList.remove("hidden");
  } else if (state.filtered.length === 0 && state.bundle) {
    $("views-container").classList.add("hidden");
    $("state-empty").classList.remove("hidden");
  }
}

function exportCsv() {
  if (!state.filtered.length) return;
  const header = ["order_id", "order_date", "branch_code", "channel", "segment", "discount_pct", "qty", "net_sales", "gross_profit"];
  const lines = [header.join(",")];
  for (const r of state.filtered) {
    lines.push([r.id, r.dt, r.b, `"${r.ch}"`, `"${r.s}"`, r.d, r.q, r.ns, r.gp].join(","));
  }
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `nrmart_filtered_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function bindEvents() {
  document.querySelectorAll(".nav-tab").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  document.addEventListener("click", (e) => {
    const gotoEl = e.target.closest("[data-goto]");
    if (gotoEl) switchView(gotoEl.dataset.goto);
  });

  $("crumb-home").addEventListener("click", () => switchView("overview"));
  ["f-month", "f-branch", "f-channel", "f-category", "f-segment"].forEach((id) => {
    $(id).addEventListener("change", applyFilters);
  });
  $("f-search").addEventListener("input", applyFilters);
  $("btn-reset").addEventListener("click", resetFilters);
  $("btn-empty-reset").addEventListener("click", resetFilters);
  $("btn-export-csv").addEventListener("click", exportCsv);
  $("btn-print").addEventListener("click", () => window.print());

  $("btn-sim-error").addEventListener("click", () => loadData(true));
  $("btn-retry").addEventListener("click", () => loadData(false));

  $("btn-quick-guide").addEventListener("click", () => $("guide-modal").classList.remove("hidden"));
  $("btn-close-guide").addEventListener("click", () => $("guide-modal").classList.add("hidden"));

  document.querySelectorAll("#tbl-orders th[data-sort]").forEach((th) => {
    th.addEventListener("click", () => {
      const col = th.dataset.sort;
      if (state.sortBy === col) {
        state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
      } else {
        state.sortBy = col;
        state.sortDir = "desc";
      }
      const branchMap = Object.fromEntries(state.bundle.branches.map((b) => [b.branch_code, b]));
      renderOrdersTable(branchMap);
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initChartDefaults();
  initAuth();
  bindEvents();
});
