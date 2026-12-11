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
  document.dispatchEvent(new CustomEvent("languagechange", { detail: safe }));
}

document.querySelectorAll(".lang-toggle").forEach((button) => {
  button.addEventListener("click", () => {
    applyLanguage(currentLang() === "zh" ? "en" : "zh");
  });
});

applyLanguage(new URLSearchParams(location.search).get("lang") || localStorage.getItem("ecr-lang") || "en");

