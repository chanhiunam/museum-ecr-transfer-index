const state = {
  records: [],
  originalRecords: [],
  edits: {},
  currentEditId: "",
  analysis: null,
  q: "",
  category: "",
  lexical: "",
  strategy: "",
  checked: false,
  sort: "id",
  order: "asc",
  page: 1,
  perPage: 20,
  networkLimit: 16,
  networkMin: 1,
};

const EDIT_STORAGE_KEY = "ecr-corpus-local-edits-v1";
const CACHE_VERSION = "20261210-official-equivalent";

const chartText = {
  source: { en: "Object facets", zh: "物件面向" },
  target: { en: "ECR strategy", zh: "ECR 策略" },
  empty: { en: "No entries match these filters.", zh: "沒有符合目前篩選的資料。" },
  flows: { en: "strategy labels", zh: "策略標記" },
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

function t(key) {
  return chartText[key]?.[currentLang()] || key;
}

function normalize(text) {
  return String(text || "").toLocaleLowerCase();
}

function filteredRecords() {
  const query = state.q.trim().toLocaleLowerCase();
  return state.records.filter((record) => {
    if (state.category && record.category !== state.category) return false;
    if (state.lexical && !record.terms.some((term) => term.category === state.lexical)) return false;
    if (state.strategy && !record.terms.some((term) =>
      strategiesForTerm(term, record).includes(state.strategy)
      && (!state.lexical || term.category === state.lexical))) return false;
    if (state.checked && !record.humanChecked) return false;
    if (!query) return true;
    const haystack = [
      record.id,
      record.zh,
      record.en,
      record.strategy,
      record.lexicalFocus,
      ...recordLexicalTags(record),
      record.category,
      record.objectType,
      record.dynasty,
      ...record.terms.flatMap((term) => [
        term.zh,
        term.en,
        term.category,
        ...(term.strategies || []),
      ]),
    ].join(" ").toLocaleLowerCase();
    return haystack.includes(query);
  });
}

function recordLexicalTags(record) {
  return record.lexicalTags?.length ? record.lexicalTags : [record.lexicalFocus].filter(Boolean);
}

function strategiesForTerm(term, record) {
  return (term.strategies?.length ? term.strategies : record.strategies)
    .filter((strategy) => UI_STRINGS.strategies[strategy]);
}

function readUrlState() {
  const url = new URLSearchParams(location.search);
  state.q = url.get("q") || "";
  state.category = url.get("category") || "";
  state.lexical = url.get("lexical") || "";
  state.strategy = url.get("strategy") || "";
  state.checked = url.get("checked") === "yes";
  state.sort = url.get("sort") || "id";
  state.order = url.get("order") || "asc";
  state.page = Math.max(1, Number(url.get("page") || "1"));
}

function writeUrlState() {
  const url = new URLSearchParams();
  if (state.q) url.set("q", state.q);
  if (state.category) url.set("category", state.category);
  if (state.lexical) url.set("lexical", state.lexical);
  if (state.strategy) url.set("strategy", state.strategy);
  if (state.checked) url.set("checked", "yes");
  if (state.sort !== "id") url.set("sort", state.sort);
  if (state.order !== "asc") url.set("order", state.order);
  if (state.page > 1) url.set("page", String(state.page));
  url.set("lang", currentLang());
  history.replaceState(null, "", `${location.pathname}?${url.toString()}`);
}

function syncControls() {
  $("#searchInput").value = state.q;
  $("#categorySelect").value = state.category;
  $("#lexicalSelect").value = state.lexical;
  $("#strategySelect").value = state.strategy;
  $("#checkedFilter").checked = state.checked;
}

function populateSelects() {
  const categorySelect = $("#categorySelect");
  const lexicalSelect = $("#lexicalSelect");
  const strategySelect = $("#strategySelect");
  [categorySelect, lexicalSelect, strategySelect].forEach((select) => {
    [...select.options].slice(1).forEach((option) => option.remove());
  });
  state.analysis.categories?.forEach(({ name }) => {
    const option = document.createElement("option");
    option.value = name;
    option.dataset.en = name;
    option.dataset.zh = categoryLabel(name);
    option.textContent = categoryLabel(name);
    categorySelect.append(option);
  });
  state.analysis.lexical.forEach(({ name }) => {
    const option = document.createElement("option");
    option.value = name;
    option.dataset.en = name;
    option.dataset.zh = lexicalLabel(name);
    option.textContent = lexicalLabel(name);
    lexicalSelect.append(option);
  });
  Object.keys(UI_STRINGS.strategies).forEach((name) => {
    const count = termStrategyCount(state.records, name);
    const option = document.createElement("option");
    option.value = name;
    option.dataset.en = name;
    option.dataset.zh = strategyLabel(name);
    option.textContent = `${strategyLabel(name)} (${count})`;
    strategySelect.append(option);
  });
}

function applyFilters(resetPage = true) {
  state.q = $("#searchInput").value.trim();
  state.category = $("#categorySelect").value;
  state.lexical = $("#lexicalSelect").value;
  state.strategy = $("#strategySelect").value;
  state.checked = $("#checkedFilter").checked;
  if (resetPage) state.page = 1;
  writeUrlState();
  render();
}

function setFilters({ q = state.q, category = state.category, lexical = state.lexical, strategy = state.strategy }) {
  state.q = q;
  state.category = category;
  state.lexical = lexical;
  state.strategy = strategy;
  state.page = 1;
  syncControls();
  writeUrlState();
  render();
}

function renderActiveFilters() {
  const items = [];
  if (state.q) items.push(`“${state.q}”`);
  if (state.category) items.push(categoryLabel(state.category));
  if (state.lexical) items.push(lexicalLabel(state.lexical));
  if (state.strategy) items.push(strategyLabel(state.strategy));
  if (state.checked) items.push(currentLang() === "zh" ? "已人工核查" : "Human checked");
  $("#activeFilters").innerHTML = items.map((item) => `<span>${escapeHtml(item)}</span>`).join("");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function readStoredEdits() {
  try {
    return JSON.parse(localStorage.getItem(EDIT_STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function applyStoredEdits(records, edits) {
  return records.map((record) => edits[record.id] ? { ...record, ...edits[record.id] } : record);
}

function saveStoredEdits() {
  localStorage.setItem(EDIT_STORAGE_KEY, JSON.stringify(state.edits));
}

function updateCorpusStats() {
  $("#statEntries").textContent = state.records.length;
  $("#statChecked").textContent = state.records.filter((record) => record.humanChecked).length;
  $("#statTerms").textContent = state.records
    .reduce((total, record) => total + record.terms.length, 0)
    .toLocaleString(currentLang());
}

function renderEditStatus() {
  const count = Object.keys(state.edits).length;
  $("#editStatus").textContent = currentLang() === "zh"
    ? `${count} 筆本地修改，只儲存在目前瀏覽器`
    : `${count} local ${count === 1 ? "edit" : "edits"}, stored in this browser`;
  $("#exportEditedButton").disabled = count === 0;
  $("#resetEditsButton").disabled = count === 0;
}

function downloadBlob(filename, type, text) {
  const blob = new Blob([text], { type });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

function fillEditorSelect(select, names, selected, label) {
  select.replaceChildren();
  names.forEach((name) => {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = label(name);
    option.selected = name === selected;
    select.append(option);
  });
}

function openEditor(record) {
  state.currentEditId = record.id;
  $("#editDialogTitle").textContent = `${record.id} · ${currentLang() === "zh" ? "編輯語料" : "Edit corpus entry"}`;
  $("#editZh").value = record.zh;
  $("#editEn").value = record.en;
  $("#editDynasty").value = record.dynasty || "";
  $("#editObjectType").value = record.objectType || "";
  const categories = [...new Set([
    ...state.analysis.categories.map((item) => item.name),
    record.category,
  ].filter(Boolean))];
  const lexicalNames = [...new Set([
    ...state.analysis.lexical.map((item) => item.name),
    record.lexicalFocus,
  ].filter(Boolean))];
  fillEditorSelect($("#editCategory"), categories, record.category, categoryLabel);
  fillEditorSelect($("#editLexical"), lexicalNames, record.lexicalFocus, lexicalLabel);
  $("#editStrategies").innerHTML = Object.keys(UI_STRINGS.strategies).map((strategy) => `
    <label>
      <input type="checkbox" name="editStrategy" value="${escapeHtml(strategy)}" ${record.strategies.includes(strategy) ? "checked" : ""}>
      <span>${escapeHtml(strategyLabel(strategy))}</span>
    </label>`).join("");
  $("#editTerms").value = record.terms.map((term) =>
    `${term.zh} | ${term.en.trim()} | ${term.category} | ${(term.strategies || record.strategies).join(" + ")}`,
  ).join("\n");
  $("#editChecked").checked = record.humanChecked;
  $("#editDialog").showModal();
}

function parseEditedTerms(value, fallbackStrategies) {
  return value.split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [zh, en, category, strategyText] = line.split("|").map((part) => part.trim());
      if (!zh || !en) throw new Error(currentLang() === "zh" ? "每個詞對都需要中文和英文。" : "Every term pair needs a Chinese and English value.");
      const parsedStrategies = strategyText
        ? strategyText.split(/\s*\+\s*/).filter(Boolean)
        : [...fallbackStrategies];
      if (!parsedStrategies.length || parsedStrategies.some((strategy) => !UI_STRINGS.strategies[strategy])) {
        throw new Error(currentLang() === "zh" ? "每個詞都需要至少一種有效策略。" : "Every term needs at least one valid strategy.");
      }
      return {
        zh,
        en,
        category: category || "Motif, symbol or subject",
        strategies: parsedStrategies,
      };
    });
}

function saveEditedRecord(event) {
  event.preventDefault();
  const index = state.records.findIndex((record) => record.id === state.currentEditId);
  if (index < 0) return;
  const strategies = $$('input[name="editStrategy"]:checked').map((input) => input.value);
  if (!strategies.length) {
    window.alert(currentLang() === "zh" ? "請最少選擇一種翻譯策略。" : "Select at least one translation strategy.");
    return;
  }
  let terms;
  try {
    terms = parseEditedTerms($("#editTerms").value, strategies);
  } catch (error) {
    window.alert(error.message);
    return;
  }
  const lexicalFocus = $("#editLexical").value;
  const updated = {
    ...state.records[index],
    zh: $("#editZh").value.trim(),
    en: $("#editEn").value.trim(),
    dynasty: $("#editDynasty").value.trim(),
    objectType: $("#editObjectType").value.trim(),
    category: $("#editCategory").value,
    lexicalFocus,
    lexicalTags: [...new Set([
      lexicalFocus,
      ...terms.map((term) => term.category).filter(Boolean),
    ])],
    strategies,
    strategy: strategies.join(" + "),
    terms,
    humanChecked: $("#editChecked").checked,
    humanCheckedLabel: $("#editChecked").checked ? "yes" : "no",
  };
  state.records[index] = updated;
  state.edits[updated.id] = updated;
  saveStoredEdits();
  $("#editDialog").close();
  updateCorpusStats();
  renderEditStatus();
  render();
}

function resetLocalEdits() {
  if (!window.confirm(currentLang() === "zh" ? "確定重設所有本地修改？" : "Reset all local edits?")) return;
  state.edits = {};
  localStorage.removeItem(EDIT_STORAGE_KEY);
  state.records = [...state.originalRecords];
  updateCorpusStats();
  renderEditStatus();
  render();
}

function downloadEditedCorpus() {
  downloadBlob("corpus-edited.json", "application/json;charset=utf-8", JSON.stringify(state.records, null, 2));
}

function strategyGroups(records) {
  const groups = {};
  Object.keys(UI_STRINGS.strategies).forEach((key) => { groups[key] = 0; });
  records.forEach((record) => {
    record.strategies.forEach((strategy) => {
      if (groups[strategy] !== undefined) groups[strategy] += 1;
    });
  });
  return groups;
}

function renderStrategyLegend() {
  const root = $("#strategyLegend");
  if (!root) return;
  root.innerHTML = `
    <div class="strategy-legend-copy">
      <strong>${currentLang() === "zh" ? "策略顏色" : "Strategy key"}</strong>
      <span>${currentLang() === "zh" ? "ECR 詞旁的色點是該詞的具體策略，多個色點代表同一詞兼具多種策略；相同中文詞與英文譯法全站共用同一組策略。Strategy 欄保留 gpt_corpus.xlsx 的整個標題策略組。" : "Colour marks beside each ECR term give its strategies; multiple marks mean one term carries multiple strategies. Identical Chinese-term and English-rendering pairs share one strategy set throughout the corpus. The Strategy column preserves the complete title-level coding from gpt_corpus.xlsx."}</span>
    </div>
    <div class="strategy-legend-items">
      ${Object.keys(UI_STRINGS.strategies).map((strategy) =>
        `<span class="strategy-legend-item" style="--strategy-colour:${STRATEGY_COLOURS[strategy]}">${escapeHtml(strategyLabel(strategy))} (${termStrategyCount(state.records, strategy)})</span>`).join("")}
    </div>`;
}

function termStrategyCount(records, strategy) {
  return records.reduce((total, record) => total
    + record.terms.filter((term) => (term.strategies || []).includes(strategy)).length, 0);
}

function strategyTokens(strategies) {
  return strategies.map((strategy) =>
    `<span class="strategy-token" style="--strategy-colour:${STRATEGY_COLOURS[strategy]}">${escapeHtml(strategyLabel(strategy))}</span>`).join("");
}

function termMap(record) {
  const terms = record.terms.length
    ? record.terms
    : [{ zh: record.zh, en: record.en, category: record.lexicalFocus, strategies: record.strategies }];
  const termFilterActive = Boolean(state.lexical || state.strategy);
  return `<div class="term-map${termFilterActive ? " has-term-filter" : ""}">${terms.map((term) => {
    const strategies = strategiesForTerm(term, record);
    const strategyNames = strategies.map(strategyLabel).join(" + ");
    const matchesFilter = (!state.lexical || term.category === state.lexical)
      && (!state.strategy || strategies.includes(state.strategy));
    return `
    <div class="term-map-item${termFilterActive && matchesFilter ? " is-term-match" : ""}" title="${escapeHtml(strategyNames)}" aria-label="${escapeHtml(`${term.zh} → ${term.en.trim()} (${strategyNames})`)}">
      <span class="term-strategy-markers" aria-hidden="true">${strategies.map((strategy) =>
        `<i style="--strategy-colour:${STRATEGY_COLOURS[strategy]}"></i>`).join("")}</span>
      <span class="term-pair"><strong>${escapeHtml(term.zh)}</strong> → ${escapeHtml(term.en.trim())}</span>
    </div>`;
  }).join("")}</div>`;
}

function lexicalTagTokens(record) {
  return `<div class="lexical-tags">${recordLexicalTags(record).map((tag) =>
    `<span>${escapeHtml(lexicalLabel(tag))}</span>`).join("")}</div>`;
}

function renderSankey(records) {
  const svg = $("#sankey");
  const width = Math.max(svg.clientWidth, 720);
  const height = 420;
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.replaceChildren();

  if (!records.length) {
    addSvgText(svg, width / 2, height / 2, t("empty"), 15, "middle");
    return;
  }

  const lexicalTotals = {};
  const flows = {};
  records.forEach((record) => {
    record.terms.forEach((term) => {
      strategiesForTerm(term, record).forEach((strategy) => {
        if (!UI_STRINGS.strategies[strategy]) return;
        lexicalTotals[term.category] = (lexicalTotals[term.category] || 0) + 1;
        flows[`${term.category}|||${strategy}`] = (flows[`${term.category}|||${strategy}`] || 0) + 1;
      });
    });
  });

  const left = Object.entries(lexicalTotals).sort((a, b) => b[1] - a[1]);
  const rightTotals = {};
  Object.entries(flows).forEach(([key, value]) => {
    const strategy = key.split("|||")[1];
    rightTotals[strategy] = (rightTotals[strategy] || 0) + value;
  });
  const right = Object.entries(rightTotals).filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1]);
  const total = left.reduce((sum, [, value]) => sum + value, 0);
  const top = 54;
  const bottom = height - 45;
  const gap = 13;
  const usable = bottom - top - gap * Math.max(0, left.length - 1);
  const leftNodes = [];
  const rightNodes = [];
  let y = top;
  left.forEach(([name, value]) => {
    const h = Math.max(28, value / total * usable);
    leftNodes.push({ name, value, y, h });
    y += h + gap;
  });
  y = top;
  right.forEach(([name, value]) => {
    const h = Math.max(28, value / total * usable);
    rightNodes.push({ name, value, y, h });
    y += h + gap;
  });

  const leftX = Math.min(180, width * 0.2);
  const rightX = width - Math.min(180, width * 0.2);
  const nodeWidth = 15;
  const leftOffsets = {};
  const rightOffsets = {};

  flows && Object.keys(flows).sort().forEach((key) => {
    const [lexical, strategy] = key.split("|||");
    const source = leftNodes.find((node) => node.name === lexical);
    const target = rightNodes.find((node) => node.name === strategy);
    if (!source || !target) return;
    const value = flows[key];
    const sourceOffset = leftOffsets[lexical] || 0;
    const targetOffset = rightOffsets[strategy] || 0;
    const sy = source.y + sourceOffset + ((source.h - Math.min(source.h, total ? (source.value / total) * usable : 1)) * 0);
    const ty = target.y + targetOffset;
    const linkHeight = Math.max(3, (value / total) * usable);
    leftOffsets[lexical] = sourceOffset + linkHeight;
    rightOffsets[strategy] = targetOffset + linkHeight;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    const x1 = leftX + nodeWidth;
    const x2 = rightX;
    path.setAttribute("d", `M${x1},${sy} C${(x1 + x2) / 2},${sy} ${(x1 + x2) / 2},${ty} ${x2},${ty}`);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", STRATEGY_COLOURS[strategy]);
    path.setAttribute("stroke-opacity", "0.34");
    path.setAttribute("stroke-width", linkHeight);
    path.setAttribute("class", "sankey-link");
    path.setAttribute("tabindex", "0");
    path.addEventListener("click", () => setFilters({ lexical, strategy }));
    path.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") setFilters({ lexical, strategy });
    });
    const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
    title.textContent = `${lexicalLabel(lexical)} → ${strategyLabel(strategy)}: ${value}`;
    path.append(title);
    svg.append(path);
  });

  leftNodes.forEach((node) => {
    const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    rect.setAttribute("x", leftX);
    rect.setAttribute("y", node.y);
    rect.setAttribute("width", nodeWidth);
    rect.setAttribute("height", node.h);
    rect.setAttribute("fill", LEXICAL_COLOURS[node.name] || "#121212");
    rect.setAttribute("class", "sankey-node");
    rect.addEventListener("click", () => setFilters({ lexical: node.name }));
    svg.append(rect);
    addSvgText(svg, leftX - 8, node.y + node.h / 2 + 4, lexicalLabel(node.name), 12, "end");
  });

  rightNodes.forEach((node) => {
    const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    rect.setAttribute("x", rightX);
    rect.setAttribute("y", node.y);
    rect.setAttribute("width", nodeWidth);
    rect.setAttribute("height", node.h);
    rect.setAttribute("fill", STRATEGY_COLOURS[node.name]);
    rect.setAttribute("class", "sankey-node");
    rect.addEventListener("click", () => setFilters({ strategy: node.name }));
    svg.append(rect);
    addSvgText(svg, rightX + nodeWidth + 8, node.y + node.h / 2 + 4, strategyLabel(node.name), 12, "start");
  });

  addSvgText(svg, leftX - 8, 25, t("source"), 11, "end");
  addSvgText(svg, rightX + nodeWidth + 8, 25, t("target"), 11, "start");
}

function addSvgText(svg, x, y, value, size = 12, anchor = "start", extra = {}) {
  const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
  text.setAttribute("x", x);
  text.setAttribute("y", y);
  text.setAttribute("font-size", size);
  text.setAttribute("text-anchor", anchor);
  text.setAttribute("fill", extra.fill || "#121212");
  text.setAttribute("font-family", "Helvetica Neue, Helvetica, Arial, sans-serif");
  text.textContent = value;
  svg.append(text);
  return text;
}

function renderHeatmap(records) {
  const root = $("#heatmap");
  root.replaceChildren();
  const lexicalNames = state.analysis.lexical.map((row) => row.name);
  const strategyNames = Object.keys(UI_STRINGS.strategies);
  const totals = Object.fromEntries(lexicalNames.map((name) => [name, 0]));
  const counts = Object.fromEntries(lexicalNames.map((name) => [name, Object.fromEntries(strategyNames.map((s) => [s, 0]))]));

  records.forEach((record) => {
    record.terms.forEach((term) => {
      if (totals[term.category] === undefined) return;
      totals[term.category] += 1;
      strategiesForTerm(term, record).forEach((strategy) => {
        if (counts[term.category][strategy] !== undefined) counts[term.category][strategy] += 1;
      });
    });
  });

  root.append(cellDiv("", "heat-head"));
  strategyNames.forEach((strategy) => root.append(cellDiv(strategyLabel(strategy), "heat-head")));
  lexicalNames.forEach((lexical) => {
    root.append(cellDiv(lexicalLabel(lexical), "row-label"));
    strategyNames.forEach((strategy) => {
      const value = counts[lexical][strategy];
      const share = totals[lexical] ? value / totals[lexical] : 0;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "heat-cell";
      button.style.background = mixColour(STRATEGY_COLOURS[strategy], share);
      button.style.color = share > 0.42 ? "#fffef8" : "#121212";
      button.innerHTML = `<span>${Math.round(share * 100)}%</span><small>${value}/${totals[lexical] || 0}</small>`;
      button.addEventListener("click", () => setFilters({ lexical, strategy }));
      root.append(button);
    });
  });
}

function cellDiv(text, className) {
  const div = document.createElement("div");
  div.className = className;
  div.textContent = text;
  return div;
}

function mixColour(hex, ratio) {
  const color = hex.replace("#", "");
  const r = parseInt(color.slice(0, 2), 16);
  const g = parseInt(color.slice(2, 4), 16);
  const b = parseInt(color.slice(4, 6), 16);
  const t = Math.min(1, Math.max(0, ratio));
  const m = 0.88;
  return `rgb(${Math.round(255 - (255 - r) * t * 1.2)} ${Math.round(245 - (245 - g) * t * 1.2)} ${Math.round(235 - (235 - b) * t * 1.2)})`.replaceAll(",", ",");
}

function renderNetwork(records) {
  const svg = $("#network");
  const width = Math.max(svg.clientWidth, 520);
  const height = 430;
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.replaceChildren();

  const pairGroups = {};
  records.forEach((record) => {
    const seen = new Set();
    record.terms.forEach((term) => {
      const zh = String(term.zh || "").trim();
      const en = String(term.en || "").trim().replace(/[-_\s]+/g, " ");
      const key = `${zh}\u0000${en.toLocaleLowerCase()}\u0000${term.category}`;
      if (!pairGroups[key]) {
        pairGroups[key] = {
          zh,
          en,
          category: term.category,
          weight: 0,
        };
      }
      if (!seen.has(key)) {
        pairGroups[key].weight += 1;
        seen.add(key);
      }
    });
  });
  const links = Object.values(pairGroups)
    .filter((link) => link.weight >= state.networkMin)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, state.networkLimit);

  if (!links.length) {
    addSvgText(svg, width / 2, height / 2, t("empty"), 15, "middle");
    return;
  }

  const zhTerms = [...new Set(links.map((link) => link.zh))].sort((a, b) => {
    const aw = links.filter((link) => link.zh === a).reduce((sum, link) => sum + link.weight, 0);
    const bw = links.filter((link) => link.zh === b).reduce((sum, link) => sum + link.weight, 0);
    return bw - aw;
  });
  const enTerms = [...new Set(links.map((link) => link.en))].sort((a, b) => {
    const aw = links.filter((link) => link.en === a).reduce((sum, link) => sum + link.weight, 0);
    const bw = links.filter((link) => link.en === b).reduce((sum, link) => sum + link.weight, 0);
    return bw - aw;
  });
  const leftX = 100;
  const rightX = width - 115;
  const nodes = new Map();
  zhTerms.forEach((term, index) => {
    nodes.set(`zh:${term}`, { id: `zh:${term}`, label: term, x: leftX, y: 32 + index * ((height - 64) / Math.max(1, zhTerms.length - 1)), side: "zh" });
  });
  enTerms.forEach((term, index) => {
    nodes.set(`en:${term}`, { id: `en:${term}`, label: term, x: rightX, y: 32 + index * ((height - 64) / Math.max(1, enTerms.length - 1)), side: "en" });
  });

  links.forEach((link) => {
    const source = nodes.get(`zh:${link.zh}`);
    const target = nodes.get(`en:${link.en}`);
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    const x1 = source.x + 4;
    const x2 = target.x - 4;
    path.setAttribute("d", `M${x1},${source.y} C${(x1 + x2) / 2},${source.y} ${(x1 + x2) / 2},${target.y} ${x2},${target.y}`);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", LEXICAL_COLOURS[link.category]);
    path.setAttribute("stroke-width", Math.min(7, 1 + link.weight * 0.35));
    path.setAttribute("stroke-opacity", ".36");
    const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
    title.textContent = `${link.zh} → ${link.en}: ${link.weight}`;
    path.append(title);
    svg.append(path);
  });

  nodes.forEach((node) => {
    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    circle.setAttribute("cx", node.x);
    circle.setAttribute("cy", node.y);
    circle.setAttribute("r", 4.5);
    circle.setAttribute("fill", "#121212");
    svg.append(circle);
    const text = addSvgText(
      svg,
      node.side === "zh" ? node.x - 10 : node.x + 10,
      node.y + 4,
      node.label,
      12,
      node.side === "zh" ? "end" : "start",
    );
    text.setAttribute("class", "network-label");
    text.style.cursor = "pointer";
    text.addEventListener("click", () => setFilters({ q: node.label }));
  });
}

function sortedRecords(records) {
  const sorted = [...records];
  sorted.sort((a, b) => {
    const av = normalize(a[state.sort] ?? "");
    const bv = normalize(b[state.sort] ?? "");
    return av.localeCompare(bv, undefined, { numeric: true }) * (state.order === "asc" ? 1 : -1);
  });
  return sorted;
}

function renderTable(records) {
  const tbody = $("#corpusTable tbody");
  tbody.replaceChildren();
  const sorted = sortedRecords(records);
  const pages = Math.max(1, Math.ceil(sorted.length / state.perPage));
  state.page = Math.min(state.page, pages);
  const pageRows = sorted.slice((state.page - 1) * state.perPage, state.page * state.perPage);
  pageRows.forEach((record) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${escapeHtml(record.id)}</td>
      <td><button type="button" class="text-button title-search-button">${escapeHtml(record.en)}</button></td>
      <td>${escapeHtml(record.zh)}</td>
      <td>${termMap(record)}</td>
      <td>${escapeHtml(categoryLabel(record.category))}</td>
      <td>${lexicalTagTokens(record)}</td>
      <td><div class="strategy-cell">${strategyTokens(record.strategies)}</div></td>
      <td><span class="${record.humanChecked ? "status-yes" : "status-no"}">${record.humanChecked ? (currentLang() === "zh" ? "是" : "yes") : (currentLang() === "zh" ? "否" : "no")}</span></td>
      <td><a href="${escapeHtml(record.sourceZh)}" target="_blank" rel="noreferrer">${escapeHtml(record.id)}</a></td>
      <td><button type="button" class="row-edit-button" data-edit-id="${escapeHtml(record.id)}">${currentLang() === "zh" ? "編輯" : "Edit"}</button></td>`;
    row.querySelector(".title-search-button").addEventListener("click", () => setFilters({ q: record.zh }));
    tbody.append(row);
  });
  $("#resultCount").textContent = records.length;
  $("#pageLabel").textContent = `${state.page} / ${pages}`;
  $("#prevPage").disabled = state.page <= 1;
  $("#nextPage").disabled = state.page >= pages;
  renderActiveFilters();
}

function render() {
  const records = filteredRecords();
  updateCorpusStats();
  renderSankey(records);
  renderHeatmap(records);
  renderNetwork(records);
  renderTable(records);
}

function downloadCsv() {
  const records = filteredRecords();
  const headers = ["entry_id", "dynasty", "source_text", "target_text", "strategy", "category", "object_type", "human_checked", "lexical_types", "key_terms", "zh_url", "en_url"];
  const rows = records.map((record) => [
    record.id, record.dynasty, record.zh, record.en, record.strategy, record.category,
    record.objectType, record.humanCheckedLabel, recordLexicalTags(record).join("; "),
    record.terms.map((term) => `${term.zh} -> ${term.en.trim()} [${(term.strategies || record.strategies).join(" + ")}]`).join("; "),
    record.sourceZh, record.sourceEn,
  ]);
  const csv = [headers, ...rows].map((row) => row.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(",")).join("\n");
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "museum-ecr-filtered.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

function attachEvents() {
  $("#searchInput").addEventListener("input", () => applyFilters());
  $("#categorySelect").addEventListener("change", () => applyFilters());
  $("#lexicalSelect").addEventListener("change", () => applyFilters());
  $("#strategySelect").addEventListener("change", () => applyFilters());
  $("#checkedFilter").addEventListener("change", () => applyFilters());
  $("#resetFilters").addEventListener("click", () => {
    state.q = "";
    state.category = "";
    state.lexical = "";
    state.strategy = "";
    state.checked = false;
    state.page = 1;
    syncControls();
    writeUrlState();
    render();
  });
  $("#networkLimit").addEventListener("input", (event) => {
    state.networkLimit = Number(event.target.value);
    $("#networkLimitOut").value = state.networkLimit;
    renderNetwork(filteredRecords());
  });
  $("#networkMin").addEventListener("input", (event) => {
    state.networkMin = Number(event.target.value);
    $("#networkMinOut").value = state.networkMin;
    renderNetwork(filteredRecords());
  });
  $("#exportButton").addEventListener("click", downloadCsv);
  $("#exportEditedButton").addEventListener("click", downloadEditedCorpus);
  $("#resetEditsButton").addEventListener("click", resetLocalEdits);
  $("#closeEditor").addEventListener("click", () => $("#editDialog").close());
  $("#cancelEditor").addEventListener("click", () => $("#editDialog").close());
  $("#editForm").addEventListener("submit", saveEditedRecord);
  $("#corpusTable tbody").addEventListener("click", (event) => {
    const button = event.target.closest("[data-edit-id]");
    if (!button) return;
    const record = state.records.find((item) => item.id === button.dataset.editId);
    if (record) openEditor(record);
  });
  $("#prevPage").addEventListener("click", () => {
    state.page -= 1;
    writeUrlState();
    render();
  });
  $("#nextPage").addEventListener("click", () => {
    state.page += 1;
    writeUrlState();
    render();
  });
  $$("th[data-sort]").forEach((th) => {
    th.addEventListener("click", () => {
      const key = th.dataset.sort;
      if (state.sort === key) state.order = state.order === "asc" ? "desc" : "asc";
      else {
        state.sort = key;
        state.order = "asc";
      }
      state.page = 1;
      writeUrlState();
      render();
    });
  });
  window.addEventListener("resize", () => render());
  document.addEventListener("languagechange", () => {
    populateSelects();
    syncControls();
    renderStrategyLegend();
    renderEditStatus();
    render();
  });
}

async function boot() {
  const [recordsResponse, analysisResponse] = await Promise.all([
    fetch(`data/corpus.json?v=${CACHE_VERSION}`, { cache: "no-store" }),
    fetch(`data/analysis.json?v=${CACHE_VERSION}`, { cache: "no-store" }),
  ]);
  state.originalRecords = await recordsResponse.json();
  state.edits = readStoredEdits();
  state.records = applyStoredEdits(state.originalRecords, state.edits);
  state.analysis = await analysisResponse.json();
  readUrlState();
  $("#statEntries").textContent = state.analysis.n;
  $("#statChecked").textContent = state.analysis.humanChecked.yes || 0;
  populateSelects();
  syncControls();
  attachEvents();
  renderStrategyLegend();
  renderEditStatus();
  render();
}

boot().catch((error) => {
  document.querySelector("main").innerHTML = `<p style="padding:40px">Unable to load the corpus: ${escapeHtml(error.message)}</p>`;
});

