const UI_STRINGS = {
  strategies: {
    "Retention": { en: "Retention", zh: "保留" },
    "Specification": { en: "Specification", zh: "具體化／補充" },
    "Direct Translation": { en: "Direct Translation", zh: "直譯" },
    "Official Equivalent": { en: "Official Equivalent", zh: "慣用對等" },
    "Generalization": { en: "Generalization", zh: "概括化" },
    "Substitution": { en: "Substitution", zh: "替換" },
    "Omission": { en: "Omission", zh: "省略" },
  },
  lexical: {
    "Named reference": { en: "Named reference", zh: "具名指涉" },
    "Religious iconography": { en: "Religious iconography", zh: "宗教圖像" },
    "Work or document type": { en: "Work or document type", zh: "作品／文書類型" },
    "Object form": { en: "Object form", zh: "器物形制" },
    "Material or technique": { en: "Material or technique", zh: "材質與工藝" },
    "Motif, symbol or subject": { en: "Motif, symbol or subject", zh: "紋飾／象徵／題材" },
  },
  categories: {
    "Books and documents": { en: "Books and documents", zh: "圖書與文獻" },
    "Ceramics and bronze": { en: "Ceramics and bronze", zh: "陶瓷與青銅" },
    "Jades and curios": { en: "Jades and curios", zh: "玉器與珍玩" },
    "Painting": { en: "Painting", zh: "繪畫" },
    "Calligraphy": { en: "Calligraphy", zh: "書法" },
    "Textiles": { en: "Textiles", zh: "織品" },
  },
};

const STRATEGY_COLOURS = {
  "Retention": "#1757d5",
  "Specification": "#1b8067",
  "Direct Translation": "#121212",
  "Official Equivalent": "#a65f00",
  "Generalization": "#d8b600",
  "Substitution": "#6c4bb6",
  "Omission": "#ef4b32",
};

const LEXICAL_COLOURS = {
  "Named reference": "#1757d5",
  "Religious iconography": "#6c4bb6",
  "Work or document type": "#1b8067",
  "Object form": "#121212",
  "Material or technique": "#b4492e",
  "Motif, symbol or subject": "#b79d00",
};

function currentLang() {
  return document.body.dataset.lang === "zh" ? "zh" : "en";
}

function strategyLabel(name) {
  return UI_STRINGS.strategies[name]?.[currentLang()] || name;
}

function lexicalLabel(name) {
  return UI_STRINGS.lexical[name]?.[currentLang()] || name;
}

function categoryLabel(name) {
  return UI_STRINGS.categories[name]?.[currentLang()] || name;
}

const SITE_TEXT_STORAGE_KEY = "ecr-site-text-edits-v1";
const SITE_EDITABLE_SELECTOR = "h1,h2,h3,h4,p,li,th,td,a,button,figcaption,span,small";
let siteEditMode = false;

function sitePageKey() {
  return location.pathname.split("/").pop() || "index.html";
}

function readSiteTextEdits() {
  try {
    return JSON.parse(localStorage.getItem(SITE_TEXT_STORAGE_KEY) || "{}");
  } catch {
    return {};
  }
}

function writeSiteTextEdits(edits) {
  localStorage.setItem(SITE_TEXT_STORAGE_KEY, JSON.stringify(edits));
}

function siteTextElements() {
  return [...document.querySelectorAll(SITE_EDITABLE_SELECTOR)]
    .filter((element) => element !== document.documentElement && element.dataset.en && element.dataset.zh)
    .filter((element) => !element.matches(".lang-toggle, .site-edit-toggle, .site-edit-export, .site-edit-reset"));
}

function siteOverrideCount(page = sitePageKey()) {
  const languageEdits = readSiteTextEdits()[page] || {};
  return Object.values(languageEdits).reduce((sum, values) => sum + Object.keys(values).length, 0);
}

function applySiteTextOverrides() {
  const pageEdits = readSiteTextEdits()[sitePageKey()]?.[currentLang()] || {};
  siteTextElements().forEach((element, index) => {
    element.dataset.siteTextIndex = String(index);
    const saved = pageEdits[index];
    if (typeof saved === "string") element.textContent = saved;
  });
}

function saveSiteTextValue(element) {
  const page = sitePageKey();
  const lang = currentLang();
  const index = element.dataset.siteTextIndex;
  const value = element.textContent.replace(/\s+/g, " ").trim();
  const edits = readSiteTextEdits();
  edits[page] ||= {};
  edits[page][lang] ||= {};
  if (value) edits[page][lang][index] = value;
  else delete edits[page][lang][index];
  writeSiteTextEdits(edits);
  updateSiteEditorUI();
}

function setSiteEditMode(enabled) {
  siteEditMode = enabled;
  document.body.classList.toggle("site-edit-mode", enabled);
  siteTextElements().forEach((element) => {
    element.contentEditable = enabled ? "true" : "false";
    element.spellcheck = true;
  });
  updateSiteEditorUI();
}

function downloadSiteTextEdits() {
  const data = JSON.stringify(readSiteTextEdits(), null, 2);
  const blob = new Blob([data], { type: "application/json;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "website-text-edits.json";
  link.click();
  URL.revokeObjectURL(link.href);
}

function resetCurrentPageText() {
  const page = sitePageKey();
  const edits = readSiteTextEdits();
  if (!edits[page]) return;
  delete edits[page];
  writeSiteTextEdits(edits);
  applyLanguage(currentLang());
  updateSiteEditorUI();
}

function createSiteEditorControls() {
  const controls = document.createElement("aside");
  controls.className = "site-edit-controls";
  controls.setAttribute("aria-label", "Website text editor");
  controls.innerHTML = `
    <div class="site-edit-status" aria-live="polite"></div>
    <div class="site-edit-actions">
      <button class="site-edit-toggle" type="button" aria-pressed="false"></button>
      <button class="site-edit-export" type="button"></button>
      <button class="site-edit-reset" type="button"></button>
    </div>`;
  document.body.append(controls);
  controls.querySelector(".site-edit-toggle").addEventListener("click", () => setSiteEditMode(!siteEditMode));
  controls.querySelector(".site-edit-export").addEventListener("click", downloadSiteTextEdits);
  controls.querySelector(".site-edit-reset").addEventListener("click", () => {
    const message = currentLang() === "zh" ? "重設這一頁的所有文字修改？" : "Reset all text edits on this page?";
    if (window.confirm(message)) resetCurrentPageText();
  });
}

function updateSiteEditorUI() {
  const controls = document.querySelector(".site-edit-controls");
  if (!controls) return;
  const total = siteOverrideCount();
  const pageCount = siteOverrideCount(sitePageKey());
  const toggle = controls.querySelector(".site-edit-toggle");
  const exportButton = controls.querySelector(".site-edit-export");
  const resetButton = controls.querySelector(".site-edit-reset");
  toggle.textContent = siteEditMode
    ? (currentLang() === "zh" ? "完成編輯" : "Finish editing")
    : (currentLang() === "zh" ? "編輯網站文字" : "Edit website text");
  toggle.setAttribute("aria-pressed", String(siteEditMode));
  exportButton.textContent = currentLang() === "zh" ? "匯出文字修改" : "Export text edits";
  exportButton.disabled = total === 0;
  resetButton.textContent = currentLang() === "zh" ? "重設本頁" : "Reset page";
  resetButton.disabled = pageCount === 0;
  controls.querySelector(".site-edit-status").textContent = siteEditMode
    ? (currentLang() === "zh" ? "點擊有虛線的文字即可修改" : "Click any outlined text to edit")
    : (currentLang() === "zh" ? `${pageCount} 項本頁修改` : `${pageCount} edits on this page`);
}

function applyLanguage(lang) {
  const safe = lang === "zh" ? "zh" : "en";
  document.body.dataset.lang = safe;
  document.documentElement.lang = safe === "zh" ? "zh-Hant" : "en";
  document.querySelectorAll("[data-en][data-zh]").forEach((element) => {
    if (element instanceof HTMLOptionElement || element instanceof HTMLInputElement) {
      element.textContent = element.dataset[safe];
    } else {
      element.textContent = element.dataset[safe];
    }
  });
  document.querySelectorAll(".lang-toggle").forEach((button) => {
    button.textContent = safe === "zh" ? "EN" : "繁中";
  });
  localStorage.setItem("ecr-lang", safe);
  const url = new URL(location.href);
  url.searchParams.set("lang", safe);
  history.replaceState(null, "", url);
  applySiteTextOverrides();
  setSiteEditMode(siteEditMode);
  document.dispatchEvent(new CustomEvent("languagechange", { detail: safe }));
}

document.querySelectorAll(".lang-toggle").forEach((button) => {
  button.addEventListener("click", () => {
    applyLanguage(currentLang() === "zh" ? "en" : "zh");
  });
});

createSiteEditorControls();
document.addEventListener("input", (event) => {
  const element = event.target.closest?.("[data-site-text-index]");
  if (siteEditMode && element) saveSiteTextValue(element);
});
document.addEventListener("blur", (event) => {
  const element = event.target.closest?.("[data-site-text-index]");
  if (!siteEditMode || !element || element.textContent.trim()) return;
  element.textContent = element.dataset[currentLang()];
  saveSiteTextValue(element);
}, true);
document.addEventListener("click", (event) => {
  const link = event.target.closest?.("a[data-site-text-index]");
  if (siteEditMode && link && !event.metaKey && !event.ctrlKey) event.preventDefault();
}, true);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && siteEditMode) setSiteEditMode(false);
});

applyLanguage(new URLSearchParams(location.search).get("lang") || localStorage.getItem("ecr-lang") || "en");

