/**
 * FitnessKind Webseite KI-Agent (Google Gemini Anbindung + lokaler Smart-Fallback)
 *
 * Funktionen:
 * 1. HTML-Funktions-Erkennung & lernender Funktions-Speicher (speichert akzeptierte neue
 *    Bearbeitungsfunktionen dauerhaft in localStorage + Cloud und bietet sie künftig direkt an).
 * 2. Seiten-Weiterleitungs-Prüfer (erkennt & klassifiziert interne Links, FitnessKind-Links
 *    und externe Weiterleitungen, die von der Webseite wegführen, inkl. Direkt-Korrektur).
 * 3. Natürlicher Auftrags-Chat (Nutzer beschreibt in normalem Deutsch, was geändert werden soll;
 *    Google Gemini API oder lokaler Befehls-Engine setzt die Änderungen direkt im Entwurf um).
 */
(function (global) {
  "use strict";

  const LEARNED_TOOLS_KEY = "fk_webseite_agent_learned_tools";
  const GEMINI_KEY_STORAGE = "fk_gemini_api_key";
  const GEMINI_MODEL_STORAGE = "fk_gemini_model";
  const DEFAULT_MODEL = "gemini-2.0-flash";

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getGeminiConfig() {
    let apiKey = "";
    let model = DEFAULT_MODEL;
    try {
      apiKey = localStorage.getItem(GEMINI_KEY_STORAGE) || "";
      model = localStorage.getItem(GEMINI_MODEL_STORAGE) || DEFAULT_MODEL;
    } catch (_) {}
    if (!apiKey && global.FITNESSKIND_CLOUD_CONFIG && global.FITNESSKIND_CLOUD_CONFIG.geminiApiKey) {
      apiKey = String(global.FITNESSKIND_CLOUD_CONFIG.geminiApiKey);
    }
    return { apiKey: apiKey.trim(), model: model.trim() || DEFAULT_MODEL };
  }

  function saveGeminiConfig(apiKey, model) {
    try {
      const k = String(apiKey || "").trim();
      if (k) localStorage.setItem(GEMINI_KEY_STORAGE, k);
      else localStorage.removeItem(GEMINI_KEY_STORAGE);
      localStorage.setItem(GEMINI_MODEL_STORAGE, String(model || DEFAULT_MODEL).trim() || DEFAULT_MODEL);
    } catch (_) {}
  }

  function loadLearnedTools() {
    try {
      const raw = localStorage.getItem(LEARNED_TOOLS_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr;
      }
    } catch (_) {}
    return [];
  }

  function saveLearnedToolsLocal(tools) {
    try {
      localStorage.setItem(LEARNED_TOOLS_KEY, JSON.stringify(tools || []));
    } catch (_) {}
  }

  async function persistLearnedTools(tools) {
    saveLearnedToolsLocal(tools);
    try {
      if (global.FKCloud && global.FKCloud.saveAgentLearnedTools) {
        await global.FKCloud.saveAgentLearnedTools(tools);
      }
    } catch (_) {}
  }

  async function syncLearnedToolsFromCloud() {
    try {
      if (global.FKCloud && global.FKCloud.getAgentLearnedTools) {
        const cloudTools = await global.FKCloud.getAgentLearnedTools();
        if (Array.isArray(cloudTools) && cloudTools.length) {
          const local = loadLearnedTools();
          const byId = {};
          local.forEach(t => { if (t && t.id) byId[t.id] = t; });
          cloudTools.forEach(t => { if (t && t.id) byId[t.id] = t; });
          const merged = Object.values(byId);
          saveLearnedToolsLocal(merged);
          return merged;
        }
      }
    } catch (_) {}
    return loadLearnedTools();
  }

  // ---- Google Gemini REST Call ----
  async function callGoogleGemini(promptText, systemInstruction, expectJson) {
    const cfg = getGeminiConfig();
    if (!cfg.apiKey) {
      throw new Error("Kein Google Gemini API-Key hinterlegt.");
    }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const body = {
      contents: [{ role: "user", parts: [{ text: promptText }] }],
      generationConfig: { temperature: 0.25 }
    };
    if (systemInstruction) {
      body.systemInstruction = { parts: [{ text: systemInstruction }] };
    }
    if (expectJson) {
      body.generationConfig.responseMimeType = "application/json";
    }
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const msg = (data && data.error && data.error.message) ? data.error.message : ("HTTP " + resp.status);
      throw new Error("Google API Fehler: " + msg);
    }
    const text = data && data.candidates && data.candidates[0] &&
      data.candidates[0].content && data.candidates[0].content.parts
      ? data.candidates[0].content.parts.map(p => p.text || "").join("")
      : "";
    return text;
  }

  // ---- 1. HTML-Funktions-Analyse (erkennt unbekannte / spezielle HTML-Funktionen) ----
  const FEATURE_DETECTORS = [
    {
      id: "tool_video_player",
      name: "Video- & Medien-Steuerung",
      description: "Steuert eingebettete <video>-Elemente (Autoplay, Endlosschleife, Stummschaltung, abgerundete Ecken).",
      test: (doc, html) => !!doc.querySelector("video") || /<video\b/i.test(html),
      selector: "video",
      controls: [
        { key: "loop", label: "Endlosschleife (Loop)", type: "toggle", defaultVal: true },
        { key: "muted", label: "Stummgeschaltet", type: "toggle", defaultVal: true },
        { key: "borderRadius", label: "Ecken-Abrundung (px)", type: "range", min: 0, max: 32, defaultVal: 14 }
      ]
    },
    {
      id: "tool_embed_iframe",
      name: "Karten / YouTube Embed-Steuerung",
      description: "Passt Höhe, Rahmen und Schatten von eingebetteten <iframe>-Elementen (z. B. Google Maps, YouTube) an.",
      test: (doc, html) => !!doc.querySelector("iframe") || /<iframe\b/i.test(html),
      selector: "iframe",
      controls: [
        { key: "height", label: "Embed-Höhe (px)", type: "range", min: 180, max: 720, defaultVal: 360 },
        { key: "borderRadius", label: "Abrundung (px)", type: "range", min: 0, max: 28, defaultVal: 14 }
      ]
    },
    {
      id: "tool_form_builder",
      name: "Formular- & Eingabefeld-Editor",
      description: "Erkennt <form>- und <input>-Bereiche (z. B. Probetraining-Formular) und erlaubt Styling von Feldern & Submit-Button.",
      test: (doc, html) => !!doc.querySelector("form, input, textarea, select") || /<form\b/i.test(html),
      selector: "form",
      controls: [
        { key: "accentColor", label: "Button-Farbe", type: "color", defaultVal: "#dc2626" },
        { key: "padding", label: "Innenabstand (px)", type: "range", min: 8, max: 40, defaultVal: 20 }
      ]
    },
    {
      id: "tool_accordion_faq",
      name: "FAQ / Akkordeon-Steuerung",
      description: "Erkennt aufklappbare <details>/<summary>-Bereiche und steuert Standardzustand & Akzentrahmen.",
      test: (doc, html) => !!doc.querySelector("details, summary") || /<details\b/i.test(html),
      selector: "details",
      controls: [
        { key: "openAll", label: "Alle standardmäßig geöffnet", type: "toggle", defaultVal: false },
        { key: "accentColor", label: "Rahmen-Akzentfarbe", type: "color", defaultVal: "#dc2626" }
      ]
    },
    {
      id: "tool_countdown_timer",
      name: "Countdown / Aktions-Timer",
      description: "Erkennt Timer- oder Countdown-Elemente (data-countdown, .countdown, <time>) für zeitlich begrenzte Studio-Angebote.",
      test: (doc, html) => !!doc.querySelector("[data-countdown], .countdown, .timer, time") || /countdown|timer/i.test(html),
      selector: "[data-countdown], .countdown, .timer, time",
      controls: [
        { key: "accentColor", label: "Timer-Farbe", type: "color", defaultVal: "#ef4444" },
        { key: "fontSize", label: "Schriftgröße (px)", type: "range", min: 14, max: 56, defaultVal: 28 }
      ]
    },
    {
      id: "tool_table_styler",
      name: "Tabellen- & Preisvergleich-Editor",
      description: "Erkennt HTML-Tabellen (<table>) und steuert Kopfzeilen-Farbe, Zeilenabstand und Rahmen.",
      test: (doc, html) => !!doc.querySelector("table") || /<table\b/i.test(html),
      selector: "table",
      controls: [
        { key: "accentColor", label: "Kopfzeilen-Farbe", type: "color", defaultVal: "#dc2626" },
        { key: "borderRadius", label: "Ecken-Radius (px)", type: "range", min: 0, max: 24, defaultVal: 12 }
      ]
    },
    {
      id: "tool_progress_meter",
      name: "Fortschritts- & Auslastungsbalken",
      description: "Erkennt <progress>, <meter> oder Auslastungsbalken und steuert Balkenfarbe und Höhe.",
      test: (doc, html) => !!doc.querySelector("progress, meter, .progress, .progress-bar") || /<progress\b|<meter\b/i.test(html),
      selector: "progress, meter, .progress, .progress-bar",
      controls: [
        { key: "accentColor", label: "Balkenfarbe", type: "color", defaultVal: "#22c55e" },
        { key: "height", label: "Balkenhöhe (px)", type: "range", min: 6, max: 32, defaultVal: 14 }
      ]
    },
    {
      id: "tool_marquee_ticker",
      name: "Laufschrift / News-Ticker",
      description: "Erkennt <marquee> oder Laufband-Banner und erlaubt Farbe, Größe und Tempo-Anpassung.",
      test: (doc, html) => !!doc.querySelector("marquee, .ticker, .marquee") || /<marquee\b|marquee/i.test(html),
      selector: "marquee, .ticker, .marquee",
      controls: [
        { key: "accentColor", label: "Hintergrundfarbe", type: "color", defaultVal: "#dc2626" },
        { key: "fontSize", label: "Textgröße (px)", type: "range", min: 12, max: 36, defaultVal: 18 }
      ]
    },
    {
      id: "tool_dialog_popup",
      name: "PopUp / Dialog-Steuerung",
      description: "Erkennt native <dialog>- oder Modal-Elemente im eingefügten HTML.",
      test: (doc, html) => !!doc.querySelector("dialog, [role='dialog'], .modal") || /<dialog\b/i.test(html),
      selector: "dialog, [role='dialog'], .modal",
      controls: [
        { key: "borderRadius", label: "Fenster-Radius (px)", type: "range", min: 4, max: 32, defaultVal: 16 },
        { key: "accentColor", label: "Rahmenfarbe", type: "color", defaultVal: "#dc2626" }
      ]
    },
    {
      id: "tool_css_vars",
      name: "Eigene CSS-Variablen",
      description: "Erkennt benutzerdefinierte CSS-Variablen (--*) im HTML/Style-Block und macht sie steuerbar.",
      test: (_doc, html) => /--[a-z0-9-]+\s*:/i.test(html),
      selector: ":root",
      controls: [
        { key: "accentColor", label: "Primär-Akzent", type: "color", defaultVal: "#dc2626" }
      ]
    }
  ];

  async function analyzeHtmlForNewFeatures(htmlString) {
    const raw = String(htmlString || "");
    const parser = new DOMParser();
    const doc = parser.parseFromString(raw, "text/html");
    const detected = [];
    const seen = new Set();

    FEATURE_DETECTORS.forEach(det => {
      try {
        if (det.test(doc, raw)) {
          seen.add(det.id);
          detected.push({
            id: det.id,
            name: det.name,
            description: det.description,
            selector: det.selector,
            controls: det.controls,
            source: "local"
          });
        }
      } catch (_) {}
    });

    // Wenn Google Gemini angebunden ist, zusätzlich tiefere KI-Erkennung ausführen
    const cfg = getGeminiConfig();
    if (cfg.apiKey && raw.trim().length > 20) {
      try {
        const snippet = raw.slice(0, 7500);
        const sys = `Du analysierst HTML-Code für einen Fitnessstudio-Webseiten-Editor.
Erkenne spezielle HTML/CSS/JS-Funktionen im Code, die ein Standard-Texteditor nicht abdeckt (z. B. Buchungs-Widget, BMI-Rechner, Galerie, Karte, Countdown, Newsletter, Slider, Tabs).
Antworte ausschließlich als JSON-Objekt: {"features":[{"id":"tool_...","name":"Kurzer deutscher Name","description":"Kurze deutsche Beschreibung","selector":"CSS-Selektor","controls":[{"key":"accentColor|fontSize|borderRadius|height|padding","label":"Deutsches Label","type":"color|range","min":8,"max":48,"defaultVal":"#dc2626"}]}]}. Max 4 Einträge.`;
        const out = await callGoogleGemini("Analysiere diesen HTML-Code:\n" + snippet, sys, true);
        const parsed = JSON.parse(out);
        if (parsed && Array.isArray(parsed.features)) {
          parsed.features.forEach(f => {
            const fid = String(f.id || ("tool_ai_" + Math.random().toString(36).slice(2, 7)));
            if (!seen.has(fid) && f.name) {
              seen.add(fid);
              detected.push({
                id: fid,
                name: String(f.name),
                description: String(f.description || "Von Google KI erkannte HTML-Funktion."),
                selector: String(f.selector || "*"),
                controls: Array.isArray(f.controls) && f.controls.length ? f.controls : [
                  { key: "accentColor", label: "Akzentfarbe", type: "color", defaultVal: "#dc2626" }
                ],
                source: "google_gemini"
              });
            }
          });
        }
      } catch (_) {
        // Fallback auf lokale Analyse bleibt aktiv
      }
    }

    return detected;
  }

  // ---- 2. Weiterleitungs-Prüfer (Intern vs. FitnessKind-Plattform vs. Extern) ----
  const OWN_PLATFORM_FILES = ["webapp.html", "index.html", "webseite.html"];

  function classifyRedirectTarget(rawHref) {
    const href = String(rawHref || "").trim();
    if (!href || href === "#" || href.startsWith("#")) {
      return {
        category: "internal",
        label: "Intern (gleiche Webseite)",
        leavesSite: false,
        detail: "Springt zu einem Bereich auf dieser Webseite."
      };
    }
    if (/^javascript:/i.test(href)) {
      return {
        category: "internal",
        label: "Intern (Skript-Aktion)",
        leavesSite: false,
        detail: "Löst eine Aktion auf der Seite aus."
      };
    }
    if (/^(mailto:|tel:)/i.test(href)) {
      return {
        category: "external",
        label: "Extern (E-Mail / Anruf)",
        leavesSite: true,
        detail: "Öffnet eine externe App außerhalb der Webseite."
      };
    }

    const cleanFile = href.split("?")[0].split("#")[0].replace(/^\.\//, "").toLowerCase();
    if (OWN_PLATFORM_FILES.includes(cleanFile)) {
      return {
        category: "platform",
        label: "FitnessKind-Plattform",
        leavesSite: cleanFile !== "webseite.html",
        detail: cleanFile === "webseite.html"
          ? "Bleibt auf der FitnessKind-Webseite."
          : `Leitet weiter zu FitnessKind (${cleanFile}).`
      };
    }

    if (/^https?:\/\//i.test(href) || /^\/\//.test(href)) {
      try {
        const u = new URL(href.startsWith("//") ? "https:" + href : href);
        const curHost = (window.location && window.location.hostname) ? window.location.hostname.toLowerCase() : "";
        if (curHost && u.hostname.toLowerCase() === curHost) {
          return {
            category: "internal",
            label: "Intern (gleiche Domain)",
            leavesSite: false,
            detail: `Gleiche Domain (${u.hostname}).`
          };
        }
        return {
          category: "external",
          label: "Extern (führt von Webseite weg!)",
          leavesSite: true,
          detail: `Verlässt die Webseite zu „${u.hostname}“.`
        };
      } catch (_) {
        return {
          category: "external",
          label: "Extern (führt von Webseite weg!)",
          leavesSite: true,
          detail: "Führt zu einer externen Adresse."
        };
      }
    }

    // Relativer Pfad zu einer anderen Datei/Unterseite
    return {
      category: "internal",
      label: "Intern (Unterseite)",
      leavesSite: false,
      detail: `Relativer Seitenpfad (${href}).`
    };
  }

  function scanHtmlForRedirects(htmlString) {
    const raw = String(htmlString || "");
    const parser = new DOMParser();
    const doc = parser.parseFromString(raw, "text/html");
    const items = [];

    // 1. <a href="...">
    doc.querySelectorAll("a[href]").forEach((a, idx) => {
      const href = a.getAttribute("href") || "";
      const cls = classifyRedirectTarget(href);
      items.push({
        index: idx,
        kind: "link",
        tag: "a",
        text: (a.textContent || "").trim() || a.getAttribute("aria-label") || a.getAttribute("title") || "(Link ohne Text)",
        href,
        target: a.getAttribute("target") || "",
        category: cls.category,
        label: cls.label,
        leavesSite: cls.leavesSite,
        detail: cls.detail
      });
    });

    // 2. <form action="...">
    doc.querySelectorAll("form[action]").forEach((f, idx) => {
      const action = f.getAttribute("action") || "";
      const cls = classifyRedirectTarget(action);
      items.push({
        index: idx,
        kind: "form",
        tag: "form",
        text: f.getAttribute("aria-label") || "Formular-Weiterleitung",
        href: action,
        target: f.getAttribute("target") || "",
        category: cls.category,
        label: cls.label,
        leavesSite: cls.leavesSite,
        detail: cls.detail
      });
    });

    // 3. <meta http-equiv="refresh">
    doc.querySelectorAll('meta[http-equiv="refresh" i]').forEach((m, idx) => {
      const content = m.getAttribute("content") || "";
      const match = content.match(/url\s*=\s*([^\s;]+)/i);
      const url = match ? match[1] : content;
      const cls = classifyRedirectTarget(url);
      items.push({
        index: idx,
        kind: "meta",
        tag: "meta",
        text: "Automatische Meta-Weiterleitung",
        href: url,
        target: "",
        category: cls.category,
        label: cls.label,
        leavesSite: cls.leavesSite,
        detail: cls.detail
      });
    });

    // 4. Inline onclick / window.location Weiterleitungen
    const jsRedirRe = /(?:window\.)?location(?:\.href)?\s*=\s*['"]([^'"]+)['"]|window\.open\(\s*['"]([^'"]+)['"]/gi;
    let m;
    let jsIdx = 0;
    while ((m = jsRedirRe.exec(raw)) !== null) {
      const url = m[1] || m[2] || "";
      if (!url || url.includes("webseite.html?preview=")) continue;
      const cls = classifyRedirectTarget(url);
      items.push({
        index: jsIdx++,
        kind: "script",
        tag: "script",
        text: "JavaScript-Weiterleitung",
        href: url,
        target: "",
        category: cls.category,
        label: cls.label,
        leavesSite: cls.leavesSite,
        detail: cls.detail
      });
    }

    return items;
  }

  // ---- 3. Natürlicher Auftrags-Parser (Google Gemini + lokaler Smart-Interpreter) ----
  const COLOR_WORDS = {
    "rot": "#ef4444", "red": "#ef4444",
    "blau": "#3b82f6", "blue": "#3b82f6",
    "grün": "#22c55e", "gruen": "#22c55e", "green": "#22c55e",
    "gelb": "#facc15", "gold": "#f59e0b", "yellow": "#facc15",
    "orange": "#f97316",
    "lila": "#a855f7", "violett": "#8b5cf6", "purple": "#a855f7",
    "pink": "#ec4899", "rosa": "#f472b6",
    "cyan": "#06b6d4", "türkis": "#06b6d4", "tuerkis": "#06b6d4",
    "weiß": "#ffffff", "weiss": "#ffffff", "white": "#ffffff",
    "schwarz": "#111827", "black": "#111827"
  };

  function extractColorsFromText(lowerText) {
    const found = [];
    const hexMatches = lowerText.match(/#[0-9a-f]{6}\b/gi) || [];
    hexMatches.forEach(h => found.push(h));
    Object.keys(COLOR_WORDS).forEach(w => {
      if (new RegExp("\\b" + w + "\\w*", "i").test(lowerText)) {
        const hex = COLOR_WORDS[w];
        if (!found.includes(hex)) found.push(hex);
      }
    });
    return found;
  }

  function parseLocalGermanInstruction(prompt, context) {
    const raw = String(prompt || "").trim();
    const low = raw.toLowerCase();
    const actions = [];
    const notes = [];

    // Weiterleitungen prüfen?
    if (/weiterleit|redirect|links?\s*(prüf|pruef|check|scan)/i.test(low)) {
      actions.push({ type: "scan_redirects" });
      notes.push("Ich prüfe alle Weiterleitungen und Links auf der Webseite.");
      return { reply: notes.join(" "), actions };
    }

    // HTML analysieren?
    if (/analysier|funktion.*erkenn|html.*prüf|html.*pruef/i.test(low)) {
      actions.push({ type: "analyze_html" });
      notes.push("Ich analysiere den aktuellen HTML-Code nach zusätzlichen Bearbeitungsfunktionen.");
      return { reply: notes.join(" "), actions };
    }

    // Externe Links automatisch auf _blank?
    if (/extern.*neuen?\s*tab|_blank/i.test(low)) {
      actions.push({ type: "fix_external_blank" });
      notes.push("Alle externen Links werden auf „Im neuen Tab öffnen“ gesetzt.");
      return { reply: notes.join(" "), actions };
    }

    // Farbschema Hell / Dunkel (Builder-Modus)
    if (/(hell|light)\s*(mode|modus|schema|design|theme)|mach.*heller\s*hintergrund/i.test(low)) {
      actions.push({ type: "set_theme", mode: "light" });
      notes.push("Farbschema auf Hell umgestellt.");
    } else if (/(dunkel|dark)\s*(mode|modus|schema|design|theme)/i.test(low)) {
      actions.push({ type: "set_theme", mode: "dark" });
      notes.push("Farbschema auf Dunkel umgestellt.");
    }

    // Neuen Baustein / Bereich einfügen?
    if (/(füg|fueg|erstell|bau|mach).*(baustein|bereich|sektion|abschnitt|banner|aktion|faq|countdown|kursplan|preise|öffnungszeiten|bewertung|kontakt)/i.test(low)) {
      if (/faq|akkordeon|fragen/i.test(low)) {
        actions.push({
          type: "insert_html_block",
          title: "FAQ – Häufige Fragen",
          html: `<div style="max-width:860px;margin:0 auto;padding:28px;border-radius:16px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.03);">\n  <h2 style="margin:0 0 16px;">Häufige Fragen (FAQ)</h2>\n  <details open style="margin-bottom:10px;padding:12px 14px;border:1px solid rgba(255,255,255,0.12);border-radius:10px;"><summary style="font-weight:700;cursor:pointer;">Kann ich ein kostenloses Probetraining machen?</summary><p style="margin:8px 0 0;">Ja! Komm einfach vorbei oder melde dich direkt über unsere WebApp an.</p></details>\n  <details style="margin-bottom:10px;padding:12px 14px;border:1px solid rgba(255,255,255,0.12);border-radius:10px;"><summary style="font-weight:700;cursor:pointer;">Welche Öffnungszeiten habt ihr?</summary><p style="margin:8px 0 0;">Montag bis Freitag von 06:00 bis 23:00 Uhr sowie am Wochenende von 08:00 bis 21:00 Uhr.</p></details>\n</div>`
        });
        notes.push("Neuen FAQ-/Akkordeon-Bereich eingefügt (und direkt für Funktions-Erkennung verfügbar).");
      } else if (/countdown|timer|aktion|angebot|sommer/i.test(low)) {
        actions.push({
          type: "insert_html_block",
          title: "Aktions-Banner & Countdown",
          html: `<div class="countdown" data-countdown="2026-12-31" style="max-width:880px;margin:0 auto;padding:30px 24px;border-radius:18px;text-align:center;background:linear-gradient(135deg,#dc2626,#7f1d1d);color:#fff;">\n  <div style="font-size:12px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;opacity:0.9;">LIMITIERTES STUDIO-ANGEBOT</div>\n  <h2 style="margin:8px 0 10px;font-size:28px;">Jetzt starten &amp; 0 € Startpaket sichern!</h2>\n  <p style="margin:0 0 16px;opacity:0.92;">Nur noch für kurze Zeit – sichere dir jetzt deinen Mitgliedschafts-Vorteil.</p>\n  <a href="webapp.html" style="display:inline-block;padding:12px 26px;border-radius:10px;background:#fff;color:#111827;font-weight:800;text-decoration:none;">Jetzt sichern</a>\n</div>`
        });
        notes.push("Neues Aktions- & Countdown-Banner eingefügt.");
      } else if (/formular|probetraining|kontakt/i.test(low)) {
        actions.push({
          type: "insert_html_block",
          title: "Probetraining-Formular",
          html: `<form action="#probetraining" style="max-width:680px;margin:0 auto;padding:28px;border-radius:16px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.03);display:flex;flex-direction:column;gap:12px;">\n  <h2 style="margin:0;">Kostenloses Probetraining vereinbaren</h2>\n  <input type="text" placeholder="Dein Name" style="padding:11px;border-radius:8px;border:1px solid #444;background:#16161f;color:#fff;">\n  <input type="email" placeholder="Deine E-Mail-Adresse" style="padding:11px;border-radius:8px;border:1px solid #444;background:#16161f;color:#fff;">\n  <button type="submit" style="padding:12px;border:none;border-radius:10px;background:#dc2626;color:#fff;font-weight:700;cursor:pointer;">Termin anfragen</button>\n</form>`
        });
        notes.push("Neues Probetraining-Formular eingefügt.");
      } else {
        const blockType = /kurs/i.test(low) ? "courses"
          : /preis|tarif/i.test(low) ? "pricing"
          : /öffnungs|oeffnungs|standort/i.test(low) ? "hours"
          : /bewertung|review/i.test(low) ? "reviews"
          : /highlight|bereich/i.test(low) ? "highlights"
          : "cta";
        actions.push({ type: "add_section", blockType });
        notes.push("Neuen Studio-Baustein hinzugefügt.");
      }
    }

    // Element-Styling Befehle (auf aktuell ausgewähltes Element oder Standard-Überschrift)
    const elPatch = {};
    let hasElChange = false;

    // Text ersetzen: z. B. 'ändere text zu "..."' oder 'text auf "..."'
    const quoteMatch = raw.match(/[„"']([^„"']{2,140})["“']/);
    if (quoteMatch && /(text|überschrift|ueberschrift|titel|änder|aender|setz|schreib|heiß|heiss)/i.test(low) && !/übermal|uebermal|neuer\s*preis/i.test(low)) {
      elPatch.text = quoteMatch[1];
      hasElChange = true;
      notes.push(`Text auf „${quoteMatch[1]}“ geändert.`);
    }

    // Übermalen + neuer Preis
    if (/übermal|uebermal/i.test(low)) {
      elPatch.decor = Object.assign({}, elPatch.decor || {}, { overpaint: true });
      const priceMatch = raw.match(/(\d+[,.]\d{2}\s*€?)/);
      if (priceMatch) {
        elPatch.decor.overpaintNewText = priceMatch[1].includes("€") ? priceMatch[1] : (priceMatch[1] + " €");
      } else if (quoteMatch) {
        elPatch.decor.overpaintNewText = quoteMatch[1];
      }
      hasElChange = true;
      notes.push("Element übermalt" + (elPatch.decor.overpaintNewText ? ` (neuer Text: ${elPatch.decor.overpaintNewText})` : "") + ".");
    }

    // Texteditor Dekorationen
    if (/durchgestrichen|durchstreich/i.test(low)) {
      elPatch.decor = Object.assign({}, elPatch.decor || {}, { strike: true });
      hasElChange = true; notes.push("Durchgestrichen aktiviert.");
    }
    if (/unterstreich|unterstrich/i.test(low)) {
      elPatch.decor = Object.assign({}, elPatch.decor || {}, { underline: true });
      hasElChange = true; notes.push("Unterstreichen aktiviert.");
    }
    if (/markier/i.test(low)) {
      elPatch.decor = Object.assign({}, elPatch.decor || {}, { highlight: true });
      hasElChange = true; notes.push("Markieren aktiviert.");
    }
    if (/einkreis|kreis/i.test(low)) {
      elPatch.decor = Object.assign({}, elPatch.decor || {}, { circle: true });
      hasElChange = true; notes.push("Einkreisen aktiviert.");
    }

    // Animationen
    if (/hüpf|huepf|spring/i.test(low)) { elPatch.animation = "bounce"; hasElChange = true; notes.push("Animation „Hüpfen“ gesetzt."); }
    else if (/aufblas|puls/i.test(low)) { elPatch.animation = "inflate"; hasElChange = true; notes.push("Animation „Aufblasen“ gesetzt."); }
    else if (/platz|explod/i.test(low)) { elPatch.animation = "pop"; hasElChange = true; notes.push("Animation „Platzen“ gesetzt."); }
    else if (/rotier|dreh/i.test(low)) { elPatch.animation = "spin"; hasElChange = true; notes.push("Animation „Um eigene Achse rotieren“ gesetzt."); }
    else if (/spiegel/i.test(low)) { elPatch.animation = "mirror"; hasElChange = true; notes.push("„Spiegelverkehrt“ aktiviert."); }
    else if (/keine\s*animation|animation\s*(aus|entfern)/i.test(low)) { elPatch.animation = "none"; hasElChange = true; notes.push("Animation entfernt."); }

    // Lesbarkeit
    if (/verblass/i.test(low)) { elPatch.readability = "faded"; hasElChange = true; notes.push("Lesbarkeit auf „Verblassen“ gesetzt."); }
    else if (/kräftig|kraeftig|fett/i.test(low)) { elPatch.readability = "bold"; hasElChange = true; notes.push("Lesbarkeit auf „Kräftig“ gesetzt."); }
    else if (/\bheller\b/i.test(low)) { elPatch.readability = "lighter"; hasElChange = true; notes.push("Lesbarkeit auf „Heller“ gesetzt."); }
    else if (/\bdunkler\b/i.test(low)) { elPatch.readability = "darker"; hasElChange = true; notes.push("Lesbarkeit auf „Dunkler“ gesetzt."); }

    // Größe
    if (/größer|groesser|vergrößer|vergroesser/i.test(low)) {
      actions.push({ type: "resize_element", delta: 3 });
      notes.push("Element vergrößert.");
    } else if (/kleiner|verkleiner/i.test(low)) {
      actions.push({ type: "resize_element", delta: -3 });
      notes.push("Element verkleinert.");
    }

    // Farben & Farbverlauf
    const colors = extractColorsFromText(low);
    if (/verlauf|gradient/i.test(low)) {
      elPatch.colorMode = "gradient";
      elPatch.gradStart = colors[0] || "#ef4444";
      elPatch.gradEnd = colors[1] || "#f59e0b";
      elPatch.gradAngle = "90deg";
      if (/hintergrund/i.test(low)) elPatch.colorTarget = "bg";
      hasElChange = true;
      notes.push(`Farbverlauf (${elPatch.gradStart} → ${elPatch.gradEnd}) angewendet.`);
    } else if (colors.length > 0 && !/akzent/i.test(low)) {
      elPatch.colorMode = "solid";
      elPatch.solidColor = colors[0];
      if (/hintergrund/i.test(low)) elPatch.colorTarget = "bg";
      hasElChange = true;
      notes.push(`Farbe ${colors[0]} angewendet.`);
    } else if (colors.length > 0 && /akzent/i.test(low)) {
      actions.push({ type: "set_theme", accentColor: colors[0] });
      notes.push(`Akzentfarbe auf ${colors[0]} gesetzt.`);
    }

    if (hasElChange) {
      actions.push({ type: "style_element", patch: elPatch });
    }

    if (!actions.length) {
      return {
        reply: "Ich habe den Auftrag verstanden, konnte ihn aber lokal noch keinem direkten Befehl zuordnen. Tipp: Wähle zuerst ein Element aus oder verbinde oben rechts über das Zahnrad-Icon deinen Google Gemini API-Key für freie KI-Umsetzungen! Beispiele: „Mach die Überschrift größer mit rot-gold Farbverlauf“, „Übermale den Preis mit 29,90 €“, „Füge ein FAQ ein“, „Prüfe alle Weiterleitungen“.",
        actions: []
      };
    }

    return { reply: notes.join(" "), actions };
  }

  async function processAgentInstruction(prompt, context) {
    const cfg = getGeminiConfig();
    if (cfg.apiKey) {
      try {
        const sys = `Du bist der integrierte FitnessKind Webseite-KI-Agent.
Du erhältst einen Auftrag auf Deutsch vom Studiobesitzer und den aktuellen Kontext der Webseite.
Antworte AUSSCHLIESSLICH als JSON-Objekt mit diesem Schema:
{
  "reply": "Kurze freundliche deutsche Bestätigung, was du umgesetzt hast",
  "actions": [
    { "type": "style_element", "patch": { "text": "...", "colorMode": "solid|gradient|none", "colorTarget": "text|bg", "solidColor": "#hex", "gradStart": "#hex", "gradEnd": "#hex", "gradAngle": "90deg", "readability": "normal|lighter|darker|faded|bold", "animation": "none|bounce|inflate|pop|spin|mirror", "decor": { "strike": false, "underline": false, "highlight": false, "circle": false, "overpaint": false, "overpaintNewText": "" } } },
    { "type": "resize_element", "delta": 3 },
    { "type": "set_theme", "mode": "dark|light", "accentColor": "#hex", "studioName": "..." },
    { "type": "insert_html_block", "title": "...", "html": "<div ...>...</div>" },
    { "type": "add_section", "blockType": "hero|highlights|pricing|courses|hours|reviews|cta|footer" },
    { "type": "scan_redirects" },
    { "type": "analyze_html" },
    { "type": "fix_external_blank" }
  ]
}
Gib nur die Aktionen zurück, die wirklich zum Auftrag passen.`;
        const ctxJson = JSON.stringify({
          mode: context.mode,
          selectedElement: context.selectedElement || null,
          sections: context.sections || []
        });
        const rawOut = await callGoogleGemini(`Kontext: ${ctxJson}\n\nAuftrag des Nutzers: ${prompt}`, sys, true);
        const parsed = JSON.parse(rawOut);
        if (parsed && Array.isArray(parsed.actions)) {
          return {
            reply: String(parsed.reply || "Änderungen wurden per Google KI umgesetzt."),
            actions: parsed.actions,
            via: "google_gemini"
          };
        }
      } catch (err) {
        const fallback = parseLocalGermanInstruction(prompt, context);
        fallback.reply = `(Google KI Hinweis: ${err.message} – lokal ausgeführt) ` + fallback.reply;
        return fallback;
      }
    }
    return parseLocalGermanInstruction(prompt, context);
  }

  // ---- Agent-UI Modal / Drawer einhängen ----
  function openAgentModal(host) {
    // Vorheriges Agent-Modal entfernen
    const existing = document.getElementById("fkWbAgentModal");
    if (existing) existing.remove();

    let activeTab = "chat"; // "chat" | "features" | "redirects"
    let showSettings = false;
    let detectedProposals = [];
    let learnedTools = loadLearnedTools();
    let redirectResults = [];
    const chatMessages = [
      {
        role: "agent",
        text: "Hallo! Ich bin dein FitnessKind Webseite-Agent. Sag mir einfach, was ich ändern soll – oder prüfe Weiterleitungen und erkenne neue Funktionen in deinem HTML-Code."
      }
    ];

    const modal = document.createElement("div");
    modal.id = "fkWbAgentModal";
    modal.className = "wb-modal-overlay wb-agent-overlay";
    modal.innerHTML = `
      <div class="wb-modal-box wb-agent-box">
        <div class="wb-agent-head">
          <div class="wb-agent-title-wrap">
            <span class="wb-agent-badge">KI-AGENT</span>
            <div>
              <h3>FitnessKind Webseite-Agent</h3>
              <div class="wb-agent-conn" id="wbAgentConnStatus"></div>
            </div>
          </div>
          <div class="wb-agent-head-btns">
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbAgentToggleCfg">Google-Anbindung</button>
            <button type="button" class="wb-mini-btn" id="wbAgentCloseBtn" title="Schließen">×</button>
          </div>
        </div>

        <!-- Google Gemini Anbindung (Einstellungen) -->
        <div class="wb-agent-cfg" id="wbAgentCfgBox" style="display:none;">
          <div class="wb-agent-cfg-row">
            <div class="wb-field" style="flex:1;">
              <label for="wbGeminiKeyInput">Google Gemini API-Key (lokal im Browser gespeichert)</label>
              <input type="password" id="wbGeminiKeyInput" placeholder="AIza...">
            </div>
            <div class="wb-field" style="width:185px;">
              <label for="wbGeminiModelSelect">Modell</label>
              <select id="wbGeminiModelSelect">
                <option value="gemini-2.0-flash">gemini-2.0-flash</option>
                <option value="gemini-2.5-flash">gemini-2.5-flash</option>
                <option value="gemini-1.5-flash">gemini-1.5-flash</option>
              </select>
            </div>
          </div>
          <div class="wb-agent-cfg-actions">
            <span id="wbGeminiTestStatus" class="wb-agent-cfg-hint">Ohne API-Key arbeitet der Agent im lokalen Smart-Modus.</span>
            <div style="display:flex; gap:6px;">
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbGeminiTestBtn">Testen</button>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="wbGeminiSaveBtn">Speichern</button>
            </div>
          </div>
          <details style="margin-top:8px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-size:12px;line-height:1.45;color:#1e293b;">
            <summary style="cursor:pointer;font-weight:700;color:#0f172a;">Wo finde ich den Google Gemini API-Key? (Anleitung &amp; Direktlinks)</summary>
            <ol style="margin:6px 0 5px 18px;padding:0;">
              <li><a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer" style="color:#dc2626;font-weight:600;">Google AI Studio (API-Keys)</a> öffnen und mit deinem Google-Konto anmelden.</li>
              <li>Auf <strong>Create API key</strong> klicken und ein Google-Cloud-Projekt auswählen.</li>
              <li>Schlüssel (<code>AIza...</code>) kopieren, oben einfügen, auf <strong>Testen</strong> und <strong>Speichern</strong> klicken.</li>
            </ol>
            <div style="color:#475569;font-size:11.5px;">
              <strong>Verlängerung &amp; Kontingent:</strong> Der Schlüssel läuft nicht ab. Bei Limit-Fehlern (HTTP 429) Kontingent/Abrechnung unter <a href="https://console.cloud.google.com/billing" target="_blank" rel="noopener noreferrer" style="color:#dc2626;font-weight:600;">Google Cloud Abrechnung</a> prüfen oder neuen Key erzeugen.
            </div>
          </details>
        </div>

        <!-- Tabs -->
        <div class="wb-agent-tabs">
          <button type="button" class="wb-agent-tab active" data-atab="chat">Auftrag (Chat)</button>
          <button type="button" class="wb-agent-tab" data-atab="features">HTML-Funktionen &amp; Gelerntes</button>
          <button type="button" class="wb-agent-tab" data-atab="redirects">Seiten-Weiterleitungen</button>
        </div>

        <!-- Tab 1: Chat / Auftrag -->
        <div class="wb-agent-pane" id="wbAgentPaneChat">
          <div class="wb-agent-chat-log" id="wbAgentChatLog"></div>
          <div class="wb-agent-quick-prompts">
            <button type="button" class="wb-pill" data-qp="Mach das Element größer mit rot-gold Farbverlauf">Rot-Gold Verlauf &amp; größer</button>
            <button type="button" class="wb-pill" data-qp="Übermale den Preis mit 29,90 €">Preis übermalen (29,90 €)</button>
            <button type="button" class="wb-pill" data-qp="Füge ein FAQ ein">FAQ einfügen</button>
            <button type="button" class="wb-pill" data-qp="Füge ein Aktions-Banner mit Countdown ein">Countdown-Aktion</button>
            <button type="button" class="wb-pill" data-qp="Prüfe alle Weiterleitungen">Weiterleitungen prüfen</button>
          </div>
          <form class="wb-agent-input-row" id="wbAgentChatForm">
            <input type="text" id="wbAgentPromptInput" placeholder="Sag dem Agent, was er tun soll… (z. B. „Lass die Überschrift hüpfen“)">
            <button type="submit" class="onboarding-btn-primary wt-preview-btn" id="wbAgentSendBtn">Ausführen</button>
          </form>
        </div>

        <!-- Tab 2: HTML-Funktionen erkennen & dauerhaft lernen -->
        <div class="wb-agent-pane" id="wbAgentPaneFeatures" style="display:none;">
          <div class="wb-agent-pane-bar">
            <span>Erkennt unbekannte HTML-Funktionen, schlägt Bearbeitungen vor und speichert sie dauerhaft.</span>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="wbAgentAnalyzeBtn">HTML jetzt analysieren</button>
          </div>
          <div class="wb-agent-section-label">Vorgeschlagene neue Funktionen</div>
          <div id="wbAgentProposalsList" class="wb-agent-list"></div>
          <div class="wb-agent-section-label" style="margin-top:14px;">Dauerhaft gespeicherte Funktionen (<span id="wbLearnedCount">0</span>)</div>
          <div id="wbAgentLearnedList" class="wb-agent-list"></div>
        </div>

        <!-- Tab 3: Seiten-Weiterleitungen prüfen -->
        <div class="wb-agent-pane" id="wbAgentPaneRedirects" style="display:none;">
          <div class="wb-agent-pane-bar">
            <div class="wb-redir-summary" id="wbRedirSummary">Noch nicht geprüft.</div>
            <div style="display:flex; gap:6px;">
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbRedirFixBlankBtn" style="display:none;">Alle externen → neuer Tab</button>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="wbRedirScanBtn">Weiterleitungen prüfen</button>
            </div>
          </div>
          <div id="wbRedirList" class="wb-agent-list"></div>
        </div>
      </div>
    `;

    const parentHost = host.modalParent || document.body;
    parentHost.appendChild(modal);

    function refreshConnBadge() {
      const cfg = getGeminiConfig();
      const el = document.getElementById("wbAgentConnStatus");
      if (!el) return;
      if (cfg.apiKey) {
        el.innerHTML = `<span class="wb-conn-dot is-on"></span> Google Gemini verbunden (${esc(cfg.model)})`;
      } else {
        el.innerHTML = `<span class="wb-conn-dot"></span> Lokaler Smart-Modus (Google API optional unter „Google-Anbindung“)`;
      }
    }

    function switchTab(tab) {
      activeTab = tab;
      modal.querySelectorAll("[data-atab]").forEach(b => b.classList.toggle("active", b.getAttribute("data-atab") === tab));
      document.getElementById("wbAgentPaneChat").style.display = tab === "chat" ? "flex" : "none";
      document.getElementById("wbAgentPaneFeatures").style.display = tab === "features" ? "flex" : "none";
      document.getElementById("wbAgentPaneRedirects").style.display = tab === "redirects" ? "flex" : "none";
      if (tab === "features") renderFeaturesTab();
      if (tab === "redirects" && !redirectResults.length) runRedirectScan();
    }

    function renderChat() {
      const log = document.getElementById("wbAgentChatLog");
      if (!log) return;
      log.innerHTML = chatMessages.map(m => `
        <div class="wb-chat-msg ${m.role === "user" ? "is-user" : "is-agent"}">
          <div class="wb-chat-bubble">${esc(m.text)}</div>
        </div>
      `).join("");
      log.scrollTop = log.scrollHeight;
    }

    function renderFeaturesTab() {
      const propBox = document.getElementById("wbAgentProposalsList");
      const learnBox = document.getElementById("wbAgentLearnedList");
      const cntEl = document.getElementById("wbLearnedCount");
      if (cntEl) cntEl.textContent = String(learnedTools.length);

      const learnedIds = new Set(learnedTools.map(t => t.id));
      const newOnes = detectedProposals.filter(p => !learnedIds.has(p.id));

      if (!newOnes.length) {
        propBox.innerHTML = `<div class="wb-agent-empty">${detectedProposals.length ? "Alle erkannten Funktionen sind bereits gespeichert!" : "Klicke auf „HTML jetzt analysieren“ oder füge HTML-Code ein, um neue Funktionen zu erkennen."}</div>`;
      } else {
        propBox.innerHTML = newOnes.map((p, idx) => `
          <div class="wb-agent-card">
            <div class="wb-agent-card-main">
              <strong>${esc(p.name)} ${p.source === "google_gemini" ? '<span class="wb-mini-tag">Google KI</span>' : ""}</strong>
              <p>${esc(p.description)}</p>
              <small>Erkannt für Selektor: <code>${esc(p.selector)}</code></small>
            </div>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" data-learn-idx="${idx}">+ Übernehmen &amp; merken</button>
          </div>
        `).join("");

        propBox.querySelectorAll("[data-learn-idx]").forEach(btn => {
          btn.addEventListener("click", async () => {
            const item = newOnes[Number(btn.getAttribute("data-learn-idx"))];
            if (!item) return;
            const savedItem = Object.assign({ savedAt: Date.now(), values: {} }, item);
            learnedTools.push(savedItem);
            await persistLearnedTools(learnedTools);
            if (typeof host.onLearnedToolsChanged === "function") host.onLearnedToolsChanged(learnedTools);
            renderFeaturesTab();
          });
        });
      }

      if (!learnedTools.length) {
        learnBox.innerHTML = `<div class="wb-agent-empty">Noch keine benutzerdefinierten Funktionen gespeichert. Übernommene Funktionen stehen künftig dauerhaft bereit.</div>`;
      } else {
        learnBox.innerHTML = learnedTools.map((t, idx) => `
          <div class="wb-agent-card is-learned">
            <div class="wb-agent-card-main">
              <strong>${esc(t.name)}</strong>
              <p>${esc(t.description)}</p>
              <div class="wb-learned-controls">
                ${(t.controls || []).map((c, ci) => {
                  const curVal = (t.values && t.values[c.key] != null) ? t.values[c.key] : c.defaultVal;
                  if (c.type === "color") {
                    return `<label class="wb-mini-lbl">${esc(c.label)} <input type="color" data-lt="${idx}" data-ck="${esc(c.key)}" value="${esc(curVal || "#dc2626")}"></label>`;
                  }
                  if (c.type === "toggle") {
                    return `<label class="wb-check-row"><input type="checkbox" data-lt="${idx}" data-ck="${esc(c.key)}" ${curVal ? "checked" : ""}> ${esc(c.label)}</label>`;
                  }
                  return `<label class="wb-mini-lbl">${esc(c.label)} <input type="range" min="${c.min || 0}" max="${c.max || 60}" value="${esc(curVal || 14)}" data-lt="${idx}" data-ck="${esc(c.key)}"></label>`;
                }).join("")}
              </div>
            </div>
            <div style="display:flex; flex-direction:column; gap:6px;">
              <button type="button" class="onboarding-btn-primary wt-preview-btn" data-apply-lt="${idx}">Anwenden</button>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" data-del-lt="${idx}">Entfernen</button>
            </div>
          </div>
        `).join("");

        learnBox.querySelectorAll("[data-lt]").forEach(inp => {
          const ev = inp.type === "checkbox" ? "change" : "input";
          inp.addEventListener(ev, () => {
            const ti = Number(inp.getAttribute("data-lt"));
            const ck = inp.getAttribute("data-ck");
            learnedTools[ti].values = learnedTools[ti].values || {};
            learnedTools[ti].values[ck] = inp.type === "checkbox" ? inp.checked : inp.value;
          });
        });

        learnBox.querySelectorAll("[data-apply-lt]").forEach(btn => {
          btn.addEventListener("click", async () => {
            const tool = learnedTools[Number(btn.getAttribute("data-apply-lt"))];
            if (!tool) return;
            await persistLearnedTools(learnedTools);
            if (typeof host.applyLearnedTool === "function") host.applyLearnedTool(tool);
          });
        });

        learnBox.querySelectorAll("[data-del-lt]").forEach(btn => {
          btn.addEventListener("click", async () => {
            learnedTools.splice(Number(btn.getAttribute("data-del-lt")), 1);
            await persistLearnedTools(learnedTools);
            if (typeof host.onLearnedToolsChanged === "function") host.onLearnedToolsChanged(learnedTools);
            renderFeaturesTab();
          });
        });
      }
    }

    async function runHtmlAnalysis() {
      const btn = document.getElementById("wbAgentAnalyzeBtn");
      if (btn) { btn.disabled = true; btn.textContent = "Analysiert…"; }
      const html = await host.getHtmlAsync();
      detectedProposals = await analyzeHtmlForNewFeatures(html);
      if (btn) { btn.disabled = false; btn.textContent = "HTML jetzt analysieren"; }
      renderFeaturesTab();
      return detectedProposals;
    }

    async function runRedirectScan() {
      const btn = document.getElementById("wbRedirScanBtn");
      if (btn) { btn.disabled = true; btn.textContent = "Prüft…"; }
      const html = await host.getHtmlAsync();
      redirectResults = scanHtmlForRedirects(html);
      if (btn) { btn.disabled = false; btn.textContent = "Weiterleitungen prüfen"; }
      renderRedirectsTab();
      return redirectResults;
    }

    function renderRedirectsTab() {
      const sumEl = document.getElementById("wbRedirSummary");
      const listEl = document.getElementById("wbRedirList");
      const fixBtn = document.getElementById("wbRedirFixBlankBtn");

      const internalCnt = redirectResults.filter(r => r.category === "internal").length;
      const platformCnt = redirectResults.filter(r => r.category === "platform").length;
      const externalCnt = redirectResults.filter(r => r.category === "external").length;

      if (sumEl) {
        sumEl.innerHTML = `
          <span class="wb-rbadge is-int">${internalCnt} Intern</span>
          <span class="wb-rbadge is-plat">${platformCnt} FitnessKind</span>
          <span class="wb-rbadge is-ext">${externalCnt} Extern (verlassen Webseite)</span>
        `;
      }
      if (fixBtn) {
        fixBtn.style.display = externalCnt > 0 ? "inline-flex" : "none";
      }

      if (!redirectResults.length) {
        listEl.innerHTML = `<div class="wb-agent-empty">Keine Links oder Weiterleitungen auf dieser Seite gefunden.</div>`;
        return;
      }

      listEl.innerHTML = redirectResults.map((r, i) => `
        <div class="wb-agent-card wb-redir-card is-${r.category}">
          <div class="wb-agent-card-main">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <strong>${esc(r.text)}</strong>
              <span class="wb-rbadge is-${r.category === "internal" ? "int" : r.category === "platform" ? "plat" : "ext"}">${esc(r.label)}</span>
              ${r.target === "_blank" ? `<span class="wb-mini-tag">Neuer Tab</span>` : ""}
            </div>
            <div class="wb-redir-url">Ziel: <code>${esc(r.href)}</code></div>
            <small>${esc(r.detail)}</small>
          </div>
          ${r.leavesSite && r.kind === "link" && r.target !== "_blank" ? `
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" data-blank-href="${esc(r.href)}">Neuer Tab</button>
          ` : ""}
        </div>
      `).join("");

      listEl.querySelectorAll("[data-blank-href]").forEach(btn => {
        btn.addEventListener("click", () => {
          const href = btn.getAttribute("data-blank-href");
          if (typeof host.fixExternalLinksBlank === "function") {
            host.fixExternalLinksBlank(href);
            redirectResults.forEach(r => { if (r.href === href) r.target = "_blank"; });
            renderRedirectsTab();
          }
        });
      });
    }

    async function handleChatSubmit(text) {
      const clean = String(text || "").trim();
      if (!clean) return;
      chatMessages.push({ role: "user", text: clean });
      renderChat();

      const sendBtn = document.getElementById("wbAgentSendBtn");
      if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = "Arbeitet…"; }

      const ctx = typeof host.getContext === "function" ? host.getContext() : {};
      const result = await processAgentInstruction(clean, ctx);

      for (const act of (result.actions || [])) {
        if (act.type === "scan_redirects") {
          switchTab("redirects");
          await runRedirectScan();
        } else if (act.type === "analyze_html") {
          switchTab("features");
          await runHtmlAnalysis();
        } else if (act.type === "fix_external_blank") {
          if (typeof host.fixExternalLinksBlank === "function") host.fixExternalLinksBlank(null);
        } else if (typeof host.executeAction === "function") {
          host.executeAction(act);
        }
      }

      chatMessages.push({ role: "agent", text: result.reply || "Erledigt!" });
      renderChat();
      if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = "Ausführen"; }
    }

    // Events
    document.getElementById("wbAgentCloseBtn").addEventListener("click", () => modal.remove());
    modal.addEventListener("click", (e) => { if (e.target === modal) modal.remove(); });

    modal.querySelectorAll("[data-atab]").forEach(btn => {
      btn.addEventListener("click", () => switchTab(btn.getAttribute("data-atab")));
    });

    document.getElementById("wbAgentToggleCfg").addEventListener("click", () => {
      showSettings = !showSettings;
      const box = document.getElementById("wbAgentCfgBox");
      if (box) box.style.display = showSettings ? "flex" : "none";
      if (showSettings) {
        const cfg = getGeminiConfig();
        document.getElementById("wbGeminiKeyInput").value = cfg.apiKey;
        document.getElementById("wbGeminiModelSelect").value = cfg.model;
      }
    });

    document.getElementById("wbGeminiSaveBtn").addEventListener("click", () => {
      const k = document.getElementById("wbGeminiKeyInput").value;
      const m = document.getElementById("wbGeminiModelSelect").value;
      saveGeminiConfig(k, m);
      refreshConnBadge();
      document.getElementById("wbGeminiTestStatus").textContent = k.trim() ? "Google API-Key gespeichert." : "API-Key entfernt (lokaler Modus aktiv).";
    });

    document.getElementById("wbGeminiTestBtn").addEventListener("click", async () => {
      const st = document.getElementById("wbGeminiTestStatus");
      const k = document.getElementById("wbGeminiKeyInput").value;
      const m = document.getElementById("wbGeminiModelSelect").value;
      saveGeminiConfig(k, m);
      refreshConnBadge();
      st.textContent = "Verbindung zu Google Gemini wird getestet…";
      try {
        const reply = await callGoogleGemini("Antworte kurz mit OK.", "", false);
        st.textContent = "Verbindung erfolgreich! Antwort: " + reply.slice(0, 40);
      } catch (err) {
        st.textContent = "Test fehlgeschlagen: " + err.message;
      }
    });

    document.getElementById("wbAgentChatForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = document.getElementById("wbAgentPromptInput");
      const txt = inp ? inp.value : "";
      if (inp) inp.value = "";
      handleChatSubmit(txt);
    });

    modal.querySelectorAll("[data-qp]").forEach(btn => {
      btn.addEventListener("click", () => handleChatSubmit(btn.getAttribute("data-qp")));
    });

    document.getElementById("wbAgentAnalyzeBtn").addEventListener("click", runHtmlAnalysis);
    document.getElementById("wbRedirScanBtn").addEventListener("click", runRedirectScan);
    document.getElementById("wbRedirFixBlankBtn").addEventListener("click", () => {
      if (typeof host.fixExternalLinksBlank === "function") {
        host.fixExternalLinksBlank(null);
        redirectResults.forEach(r => { if (r.leavesSite && r.kind === "link") r.target = "_blank"; });
        renderRedirectsTab();
      }
    });

    refreshConnBadge();
    renderChat();
    syncLearnedToolsFromCloud().then(tools => {
      learnedTools = tools;
      if (activeTab === "features") renderFeaturesTab();
    });

    if (host.initialTab) switchTab(host.initialTab);
    if (host.autoAnalyzeHtml) {
      switchTab("features");
      runHtmlAnalysis();
    }
  }

  global.FKWebseiteAgent = {
    openAgentModal,
    analyzeHtmlForNewFeatures,
    scanHtmlForRedirects,
    classifyRedirectTarget,
    loadLearnedTools,
    persistLearnedTools,
    syncLearnedToolsFromCloud,
    getGeminiConfig,
    saveGeminiConfig
  };
})(window);
