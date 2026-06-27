const airportData = {
  HongKong: { code: "HKG", name: "香港", region: "Asia" },
  Tokyo: { code: "TYO", name: "东京", region: "Asia" },
  Seoul: { code: "SEL", name: "首尔", region: "Asia" },
  Bangkok: { code: "BKK", name: "曼谷", region: "Asia" },
  Singapore: { code: "SIN", name: "新加坡", region: "Asia" },
  Dubai: { code: "DXB", name: "迪拜", region: "Middle East" },
  Doha: { code: "DOH", name: "多哈", region: "Middle East" },
  Istanbul: { code: "IST", name: "伊斯坦布尔", region: "Europe" },
  London: { code: "LON", name: "伦敦", region: "Europe" },
  Paris: { code: "PAR", name: "巴黎", region: "Europe" },
  Rome: { code: "ROM", name: "罗马", region: "Europe" },
  Barcelona: { code: "BCN", name: "巴塞罗那", region: "Europe" },
  NewYork: { code: "NYC", name: "纽约", region: "North America" },
  Toronto: { code: "YYZ", name: "多伦多", region: "North America" },
  Vancouver: { code: "YVR", name: "温哥华", region: "North America" },
  LosAngeles: { code: "LAX", name: "洛杉矶", region: "North America" },
};

const supplierProfiles = [
  { id: "ndc", label: "航司 NDC", priceFactor: 1.0, reliability: 93, changeFlex: 82 },
  { id: "ota", label: "OTA 组合", priceFactor: 0.92, reliability: 78, changeFlex: 58 },
  { id: "gds", label: "GDS 联运", priceFactor: 1.08, reliability: 96, changeFlex: 88 },
  { id: "lcc", label: "廉航接驳", priceFactor: 0.78, reliability: 66, changeFlex: 40 },
];

const agentVoices = [
  {
    role: "产品经理",
    stance: "用户不是在买航段，而是在买一段不会崩的旅程。默认结果要能解释为什么推荐，购买前要给出风险账单。",
  },
  {
    role: "架构师",
    stance: "票源、价格缓存、锁价、支付、出票要拆成 Provider Adapter。原型先 mock，生产环境接 NDC/GDS/OTA 后保持 UI 和优化器不变。",
  },
  {
    role: "消费者",
    stance: "我愿意为了省钱接受一次自助转机，但不想半夜换机场，也不想每段行李规则不同。排序必须可切换。",
  },
  {
    role: "机票伤患者",
    stance: "便宜票最怕隐藏成本：误机不保护、退改签割裂、行李另买、签证过境、分开出票客服互相甩锅。必须红字提醒。",
  },
];

let legs = [
  { from: "HongKong", to: "Tokyo", date: "2026-09-12", stay: 3 },
  { from: "Tokyo", to: "Paris", date: "2026-09-16", stay: 5 },
  { from: "Paris", to: "HongKong", date: "2026-09-24", stay: 0 },
];
let searchResults = [];
let selectedResult = null;
let liveFareQuotes = [];

const $ = (selector) => document.querySelector(selector);
const money = (value) => `$${Math.round(value).toLocaleString()}`;

function cityOptions(selected) {
  return Object.entries(airportData)
    .map(([key, city]) => `<option value="${key}" ${key === selected ? "selected" : ""}>${city.name} (${city.code})</option>`)
    .join("");
}

function renderLegs() {
  $("#legsList").innerHTML = legs
    .map(
      (leg, index) => `
        <article class="leg-card" data-index="${index}">
          <label>出发
            <select class="leg-from">${cityOptions(leg.from)}</select>
          </label>
          <label>到达
            <select class="leg-to">${cityOptions(leg.to)}</select>
          </label>
          <label>日期
            <input class="leg-date" type="date" value="${leg.date}" />
          </label>
          <label>停留天数
            <input class="leg-stay" type="number" min="0" max="30" value="${leg.stay}" />
          </label>
          <button class="remove-leg wide" ${legs.length <= 1 ? "disabled" : ""}>删除航段</button>
        </article>
      `,
    )
    .join("");
}

function readLegsFromDom() {
  legs = [...document.querySelectorAll(".leg-card")].map((card) => ({
    from: card.querySelector(".leg-from").value,
    to: card.querySelector(".leg-to").value,
    date: card.querySelector(".leg-date").value,
    stay: Number(card.querySelector(".leg-stay").value),
  }));
}

function baseDistance(fromKey, toKey) {
  const regions = [airportData[fromKey].region, airportData[toKey].region];
  if (regions[0] === regions[1]) return 620;
  if (regions.includes("Europe") && regions.includes("Asia")) return 4100;
  if (regions.includes("North America") && regions.includes("Asia")) return 5200;
  if (regions.includes("North America") && regions.includes("Europe")) return 3600;
  return 2800;
}

function createFlightOption(leg, supplier, legIndex, packageIndex) {
  const distance = baseDistance(leg.from, leg.to);
  const cabinFactor = { "经济舱": 1, "超级经济舱": 1.62, "商务舱": 3.1 }[$("#cabin").value];
  const daySeed = new Date(leg.date).getDate() || 11;
  const variance = 0.86 + ((daySeed + legIndex * 7 + packageIndex * 5) % 18) / 100;
  const quote = liveFareQuotes.find((item) => item.from === airportData[leg.from].code && item.to === airportData[leg.to].code);
  const mockPrice = (distance * 0.11 + 88 + leg.stay * 4) * supplier.priceFactor * variance * cabinFactor;
  const price = quote?.found ? Number(quote.price) * supplier.priceFactor * cabinFactor : mockPrice;
  const duration = Math.round(distance / 470 + 2 + ((legIndex + packageIndex) % 4));
  const selfTransfer = supplier.id === "ota" || supplier.id === "lcc";
  const layover = selfTransfer ? 85 + ((daySeed + packageIndex * 19) % 150) : 70 + ((daySeed + packageIndex * 13) % 90);
  const carrier = {
    ndc: "CX Direct/NDC",
    ota: "MixFare OTA",
    gds: "Interline GDS",
    lcc: "LiteConnect",
  }[supplier.id];

  return {
    from: airportData[leg.from],
    to: airportData[leg.to],
    date: leg.date,
    supplier,
    carrier,
    price,
    duration,
    layover,
    selfTransfer,
    protected: supplier.id === "gds" || supplier.id === "ndc",
    quote,
  };
}

function buildPackages() {
  const allowSelfTransfer = $("#allowSelfTransfer").checked;
  const allowSeparateTickets = $("#allowSeparateTickets").checked;
  const includeTrains = $("#includeTrains").checked;
  const travelers = Number($("#travelers").value);
  const bags = Number($("#bags").value);
  const riskTolerance = Number($("#riskTolerance").value);

  const viableSuppliers = supplierProfiles.filter((supplier) => {
    if (!allowSelfTransfer && ["ota", "lcc"].includes(supplier.id)) return false;
    if (!allowSeparateTickets && supplier.id === "ota") return false;
    if (!includeTrains && supplier.id === "lcc") return false;
    return true;
  });

  return viableSuppliers.map((supplier, packageIndex) => {
    const flights = legs.map((leg, legIndex) => createFlightOption(leg, supplier, legIndex, packageIndex));
    const bagFees = flights.length * bags * (supplier.id === "lcc" ? 58 : supplier.id === "ota" ? 32 : 18);
    const total = flights.reduce((sum, flight) => sum + flight.price, 0) * travelers + bagFees;
    const time = flights.reduce((sum, flight) => sum + flight.duration, 0);
    const riskyLayovers = flights.filter((flight) => flight.layover < 130 && flight.selfTransfer).length;
    const separatePenalty = supplier.id === "ota" ? 14 : supplier.id === "lcc" ? 22 : 0;
    const risk = Math.min(96, Math.max(8, 100 - supplier.reliability + riskyLayovers * 18 + separatePenalty + (6 - riskTolerance) * 4));
    const flex = supplier.changeFlex - (bags > 1 ? 6 : 0);
    const score = Math.round(100 - risk * 0.42 - total / 190 - time * 0.42 + flex * 0.16);
    const savings = Math.max(0, Math.round((1 - total / (total / supplier.priceFactor * 1.11)) * 100));

    return {
      id: supplier.id,
      label: supplier.label,
      flights,
      total,
      time,
      risk,
      flex,
      score,
      savings,
      warnings: buildWarnings(supplier.id, riskyLayovers, bags),
    };
  });
}

function buildWarnings(supplierId, riskyLayovers, bags) {
  const warnings = [];
  if (supplierId === "ota") warnings.push("分开出票：前段延误可能不保护后段。");
  if (supplierId === "lcc") warnings.push("廉航/接驳组合：需重新托运行李，建议预留更长缓冲。");
  if (riskyLayovers > 0) warnings.push(`${riskyLayovers} 段自助转机缓冲偏短。`);
  if (bags > 0 && ["ota", "lcc"].includes(supplierId)) warnings.push("行李额可能需要逐段购买，价格以支付页为准。");
  if (warnings.length === 0) warnings.push("联运保护较完整，仍需在锁价时确认退改签规则。");
  return warnings;
}

function sortResults() {
  const mode = $("#sortMode").value;
  const sorted = [...searchResults];
  if (mode === "cheap") sorted.sort((a, b) => a.total - b.total);
  if (mode === "fast") sorted.sort((a, b) => a.time - b.time);
  if (mode === "safe") sorted.sort((a, b) => a.risk - b.risk);
  if (mode === "balanced") sorted.sort((a, b) => b.score - a.score);
  return sorted;
}

function riskClass(risk) {
  if (risk < 24) return "risk-low";
  if (risk < 48) return "risk-mid";
  return "risk-high";
}

function renderResults() {
  const sorted = sortResults();
  $("#resultsList").innerHTML = sorted
    .map(
      (result) => `
        <article class="result-card">
          <div class="result-head">
            <div>
              <div class="route-title">
                ${legs.map((leg) => airportData[leg.from].code).join(" → ")} → ${airportData[legs.at(-1).to].code}
                <span class="badge">${result.label}</span>
              </div>
              <span>${result.flights.length} 段 · ${result.time}h 飞行/连接 · 节省约 ${result.savings}%</span>
            </div>
            <div class="price-block">
              <strong>${money(result.total)}</strong>
              <span>${$("#travelers").value} 人含预估行李</span>
            </div>
          </div>
          <div class="flight-stack">
            ${result.flights
              .map(
                (flight) => `
                  <div class="flight-line">
                    <strong>${flight.from.code} → ${flight.to.code}</strong>
                    <span>${flight.date} · ${flight.carrier}</span>
                    <span>${flight.duration}h · 转机 ${flight.layover}m</span>
                    <span>${flight.quote?.found ? `Travelpayouts ${money(flight.quote.price)}` : "模拟价"}</span>
                  </div>
                `,
              )
              .join("")}
          </div>
          <div class="score-grid">
            <div><span>综合分</span><strong>${result.score}</strong></div>
            <div><span>风险</span><strong class="${riskClass(result.risk)}">${result.risk}/100</strong></div>
            <div><span>退改弹性</span><strong>${result.flex}</strong></div>
            <div><span>出票方式</span><strong>${result.id === "gds" ? "联运" : "组合"}</strong></div>
          </div>
          <div class="result-actions">
            <button class="ghost-button" data-select="${result.id}">查看购买包</button>
            <button class="primary-button" data-buy="${result.id}">模拟购买</button>
          </div>
        </article>
      `,
    )
    .join("");

  $("#metricRoutes").textContent = sorted.length;
  $("#metricSavings").textContent = sorted.length ? `${Math.max(...sorted.map((item) => item.savings))}%` : "--";
  $("#metricRisk").textContent = sorted.length ? `${Math.min(...sorted.map((item) => item.risk))}/100` : "--";

  if (!selectedResult && sorted[0]) selectedResult = sorted[0];
  renderPurchasePack();
}

function renderLiveFareStatus(status, detail = "") {
  const statusNode = $("#liveFareStatus");
  if (!statusNode) return;
  statusNode.innerHTML = `
    <strong>${status}</strong>
    <span>${detail}</span>
  `;
}

async function fetchLiveFareQuotes() {
  readLegsFromDom();
  const payload = legs.map((leg) => ({
    from: airportData[leg.from].code,
    to: airportData[leg.to].code,
    date: leg.date,
  }));

  renderLiveFareStatus("查询中", "正在从 Travelpayouts 拉取缓存最低价。");

  try {
    const response = await fetch(`/api/travelpayouts?legs=${encodeURIComponent(JSON.stringify(payload))}`);
    const data = await response.json();

    if (!response.ok) {
      liveFareQuotes = [];
      renderLiveFareStatus("未连接", data.setup || data.error || "需要配置服务端 token。");
      runSearch();
      return;
    }

    liveFareQuotes = data.quotes || [];
    const found = liveFareQuotes.filter((quote) => quote.found).length;
    renderLiveFareStatus("已补价", `${found}/${liveFareQuotes.length} 段有缓存价格；最终价格以购买页为准。`);
    runSearch();
  } catch (error) {
    liveFareQuotes = [];
    renderLiveFareStatus("查询失败", "网络或 API 暂时不可用，已保留模拟组合。");
    runSearch();
  }
}

function renderPurchasePack() {
  if (!selectedResult) {
    $("#purchasePack").innerHTML = `<div class="purchase-box"><p>先搜索一次，购买包会显示锁价、出票和风险检查。</p></div>`;
    $("#selectedScore").textContent = "--";
    return;
  }

  $("#selectedScore").textContent = selectedResult.score;
  $("#purchasePack").innerHTML = `
    <div class="purchase-box">
      <h3>${selectedResult.label}</h3>
      <p>${money(selectedResult.total)} · ${selectedResult.flights.length} 段 · ${selectedResult.time}h · 风险 ${selectedResult.risk}/100</p>
    </div>
    <div class="risk-row"><span>锁价状态</span><strong>可模拟锁价 10 分钟</strong></div>
    <div class="risk-row"><span>乘客姓名</span><strong>待支付前校验</strong></div>
    <div class="risk-row"><span>行李一致性</span><strong>${Number($("#bags").value) > 0 ? "需逐段确认" : "无需托运"}</strong></div>
    <div class="purchase-box">
      <h3>风险提示</h3>
      <p>${selectedResult.warnings.join(" ")}</p>
    </div>
    <button class="primary-button" id="buySelected">进入模拟购买</button>
  `;
}

function renderAgents() {
  $("#agentBoard").innerHTML = agentVoices
    .map((agent, index) => {
      const verdict = selectedResult
        ? index === 0
          ? `推荐 ${selectedResult.label}，但购买页必须先展示 ${selectedResult.warnings.length} 条风险。`
          : index === 1
            ? `下一步接真实票源时保留 Provider Adapter，当前算法可直接复用。`
            : index === 2
              ? `按 ${money(selectedResult.total)} 的价格，如果风险低于 45 我会继续。`
              : `我会盯住 ${selectedResult.risk}/100 风险，尤其是分开出票和行李规则。`
        : "等待搜索结果后给出裁决。";
      return `
        <article class="agent-card">
          <header><strong>${agent.role}</strong><span>Agent ${index + 1}</span></header>
          <p>${agent.stance}</p>
          <p><strong>裁决：</strong>${verdict}</p>
        </article>
      `;
    })
    .join("");
}

function runSearch() {
  readLegsFromDom();
  searchResults = buildPackages().filter((result) => result.total <= Number($("#budget").value) || $("#budget").value === "");
  selectedResult = sortResults()[0] || null;
  renderResults();
  renderAgents();
}

function openCheckout(result) {
  selectedResult = result;
  renderPurchasePack();
  $("#checkoutSummary").innerHTML = `
    <div class="modal-check"><span>价格</span><strong>${money(result.total)}</strong></div>
    <div class="modal-check"><span>锁价</span><strong>模拟成功</strong></div>
    <div class="modal-check"><span>出票</span><strong>${result.id === "gds" || result.id === "ndc" ? "受保护订单" : "多订单组合"}</strong></div>
    <div class="modal-check"><span>风险</span><strong class="${riskClass(result.risk)}">${result.warnings.join(" ")}</strong></div>
  `;
  $("#checkoutDialog").showModal();
}

function bindEvents() {
  $("#addLeg").addEventListener("click", () => {
    const last = legs.at(-1);
    legs.push({ from: last.to, to: "Singapore", date: last.date, stay: 2 });
    renderLegs();
  });

  $("#legsList").addEventListener("click", (event) => {
    if (!event.target.matches(".remove-leg")) return;
    readLegsFromDom();
    legs.splice(Number(event.target.closest(".leg-card").dataset.index), 1);
    renderLegs();
  });

  $("#searchTrips").addEventListener("click", runSearch);
  $("#fetchLiveFares").addEventListener("click", fetchLiveFareQuotes);
  $("#sortMode").addEventListener("change", renderResults);
  $("#riskTolerance").addEventListener("input", () => {
    const labels = ["", "极保守", "保守", "平衡", "灵活", "冒险"];
    $("#riskLabel").textContent = labels[$("#riskTolerance").value];
  });

  $("#loadDemo").addEventListener("click", () => {
    legs = [
      { from: "HongKong", to: "London", date: "2026-10-03", stay: 4 },
      { from: "London", to: "Rome", date: "2026-10-08", stay: 3 },
      { from: "Rome", to: "Istanbul", date: "2026-10-12", stay: 2 },
      { from: "Istanbul", to: "HongKong", date: "2026-10-15", stay: 0 },
    ];
    $("#travelers").value = 2;
    $("#budget").value = 4200;
    $("#bags").value = 1;
    $("#allowSelfTransfer").checked = true;
    $("#allowSeparateTickets").checked = true;
    renderLegs();
    runSearch();
  });

  $("#loadCanadaDemo").addEventListener("click", () => {
    legs = [
      { from: "HongKong", to: "Toronto", date: "2026-10-06", stay: 5 },
      { from: "Toronto", to: "Vancouver", date: "2026-10-12", stay: 4 },
      { from: "Vancouver", to: "HongKong", date: "2026-10-17", stay: 0 },
    ];
    $("#travelers").value = 1;
    $("#budget").value = 2800;
    $("#bags").value = 1;
    $("#allowSelfTransfer").checked = true;
    $("#allowSeparateTickets").checked = true;
    liveFareQuotes = [];
    renderLegs();
    renderLiveFareStatus("待查询", "点击查询缓存票价，使用 Travelpayouts 后端代理。");
    runSearch();
  });

  $("#resetPlan").addEventListener("click", () => {
    legs = [{ from: "HongKong", to: "Tokyo", date: "2026-09-12", stay: 3 }];
    searchResults = [];
    selectedResult = null;
    liveFareQuotes = [];
    renderLegs();
    renderLiveFareStatus("待查询", "点击查询缓存票价，使用 Travelpayouts 后端代理。");
    renderResults();
    renderAgents();
  });

  $(".results-panel").addEventListener("click", (event) => {
    const tab = event.target.closest(".tab");
    if (tab) {
      document.querySelectorAll(".tab").forEach((button) => button.classList.remove("active"));
      document.querySelectorAll(".tab-view").forEach((view) => view.classList.remove("active"));
      tab.classList.add("active");
      $(`#${tab.dataset.tab}View`).classList.add("active");
    }

    const selectId = event.target.dataset.select;
    const buyId = event.target.dataset.buy;
    if (selectId) {
      selectedResult = searchResults.find((result) => result.id === selectId);
      renderPurchasePack();
      renderAgents();
    }
    if (buyId) openCheckout(searchResults.find((result) => result.id === buyId));
  });

  $(".purchase-panel").addEventListener("click", (event) => {
    if (event.target.id === "buySelected" && selectedResult) openCheckout(selectedResult);
  });
}

renderLegs();
bindEvents();
runSearch();
