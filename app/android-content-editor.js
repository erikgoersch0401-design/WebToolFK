/**
 * FitnessKind Android App – Inhalt-Editor & Cloud-Steuerung
 * Trennt sauber zwischen:
 *   1. Inhalt-Editor (regelmäßig aktualisierte Inhalte: News & Home-Banner, Tipp des Tages & In-App-Banner,
 *      Kurse, Wettkämpfe/Challenges, Preise & Verträge, Studios & Auslastung, Offizielle Trainingspläne)
 *   2. App Build-Editor (zukünftig für neue Funktionen, Feature-Flags & App-Builds)
 *
 * Alle Änderungen werden direkt über Firebase Firestore (window.FKCloud) synchronisiert,
 * damit sie sofort in der FitnessKind Android App (FitnessKindV6) und WebApp bei den Kunden ankommen.
 */
(function (global) {
  "use strict";

  const LOCAL_CACHE_KEY = "fk_android_content_cache_v1";

  const CATEGORIES = [
    { key: "news", label: "Banner-Studio", collection: "news + admin_config", icon: "", desc: "Neuen Banner anlegen, leere Plätze sehen & per Mehrfach-Auswahl überall platzieren" },
    { key: "widgets", label: "Banner-Widgets & APIs", collection: "admin_config", icon: "", desc: "Einheitliches Standard-Banner-Design (4 Modelle), Wetter-API-Key & Fitness-Widgets" },
    { key: "dashboard", label: "Tipp & Hinweise", collection: "admin_config", icon: "", desc: "Studio-Tipp, Community-Hinweis, Gutschein-Aktion & alle Banner-Details" },
    { key: "courses", label: "Kurse & Kurs-Banner", collection: "courses", icon: "", desc: "Kursplan, Trainer, Zeiten, Plätze & Kurs-Banner" },
    { key: "challenges", label: "Wettkämpfe & Challenges", collection: "challenges", icon: "", desc: "Wettkämpfe, Challenges, Schwierigkeitsgrade & Banner" },
    { key: "memberships", label: "Preise & Verträge", collection: "memberships", icon: "", desc: "Tarife, Rabatt-Aktionen, Startpaket, Laufzeit & Leistungen" },
    { key: "studios", label: "Studios & Auslastung", collection: "studios", icon: "", desc: "Standorte, Live-Auslastung, Öffnungszeiten & Kontaktdaten" },
    { key: "plans", label: "Trainingspläne", collection: "training_plans", icon: "", desc: "Offizielle Studio-Trainingspläne mit Übungen & Pausenzeiten" },
    { key: "bitme", label: "BitMe Editor & Rendersystem", collection: "bitme_templates", icon: "", desc: "Manuelles BitMe-Erstellungssystem, Prompt-Renderer, Vorlagen-Bibliothek & KI-Setup" },
    { key: "app_release", label: "App-Update / Release-Metadaten", collection: "admin_config", icon: "", desc: "Android Release-Metadaten (versionCode, Link, Bytes, SHA-256, Notizen) in admin_config/global_dashboard" }
  ];

  const FALLBACK_DESIGN_MODELS = [
    { id: "fitness_dark", name: "FitnessKind Sport Dark", badge: "Sportlich & Kontrast", desc: "Dunkle Carbon-Fläche (#141418), roter Akzentrahmen, Live-Badge & große KPI rechts." },
    { id: "glass_hero", name: "Glassmorphism Hero", badge: "Modern & Glasig", desc: "Verlauf mit Akzent-Glow, transparente Info-Pills und zentrierte Hero-Darstellung." },
    { id: "split_kpi", name: "Split-Dashboard KPI", badge: "Daten-Fokus 2-Spalten", desc: "Links Titel & Kontext, rechts hervorgehobene KPI-Kachel mit Icon und Kennzahl." },
    { id: "minimal_clean", name: "Minimal Clean", badge: "Klar & Kompakt", desc: "Kontraststarker Akzentstreifen links, klare Typografie & kompakte Meta-Chips." }
  ];

  function getWidgetDesignModels() {
    return (global.FKCloud && Array.isArray(global.FKCloud.BANNER_WIDGET_DESIGN_MODELS))
      ? global.FKCloud.BANNER_WIDGET_DESIGN_MODELS
      : FALLBACK_DESIGN_MODELS;
  }

  function getDefaultWidgetsList() {
    if (global.FKCloud && typeof global.FKCloud.normalizeBannerWidgets === "function") {
      return global.FKCloud.normalizeBannerWidgets([]);
    }
    return [
      { id: "w_weather", type: "weather", label: "Studio-Wetter", icon: "", title: "Studio-Wetter", subtitle: "Wetter & Trainings-Check für dein Studio", apiSource: "weather_api", enabled: true, order: 0, accentColor: "#F59E0B", customText: "", weeklyGoal: 3 },
      { id: "w_occupancy", type: "studio_occupancy", label: "Studio-Auslastung", icon: "", title: "Studio-Auslastung", subtitle: "Live-Status & Öffnungszeiten", apiSource: "firestore_studios", enabled: true, order: 1, accentColor: "#10B981", customText: "", weeklyGoal: 3 },
      { id: "w_week", type: "weekly_training", label: "Diese Woche", icon: "", title: "Diese Woche", subtitle: "Geplante Workouts & Gym-Besuche", apiSource: "user_profile", enabled: true, order: 2, accentColor: "#3B82F6", customText: "", weeklyGoal: 3 },
      { id: "w_last", type: "last_workout", label: "Letztes Training", icon: "", title: "Letztes Training", subtitle: "Deine letzte absolvierte Einheit", apiSource: "user_profile", enabled: true, order: 3, accentColor: "#8B5CF6", customText: "", weeklyGoal: 3 },
      { id: "w_course", type: "next_course", label: "Nächster Kurs / Event", icon: "", title: "Nächster Studio-Kurs", subtitle: "Aktuelle Kurse & Termine aus der Cloud", apiSource: "firestore_courses", enabled: true, order: 4, accentColor: "#EC4899", customText: "", weeklyGoal: 3 },
      { id: "w_discover", type: "discover_studio", label: "Studio entdecken", icon: "", title: "Studio entdecken", subtitle: "Weitere Standorte mit Adresse & Auslastung", apiSource: "firestore_studios", enabled: false, order: 5, accentColor: "#06B6D4", customText: "", weeklyGoal: 3 },
      { id: "w_streak", type: "training_streak", label: "Wochenziel & Streak", icon: "", title: "Wochenziel & Streak", subtitle: "Check-In-Fortschritt diese Woche", apiSource: "user_profile", enabled: false, order: 6, accentColor: "#EF4444", customText: "", weeklyGoal: 3 },
      { id: "w_tip", type: "studio_tip", label: "Studio-Tipp", icon: "", title: "Studio-Tipp", subtitle: "Fitness-Hinweis aus dem Inhalts-Manager", apiSource: "cloud_config", enabled: false, order: 7, accentColor: "#EAB308", customText: "", weeklyGoal: 3 }
    ];
  }

  function getNormalizedApiCfg(raw) {
    if (global.FKCloud && typeof global.FKCloud.normalizeWidgetApiConfig === "function") {
      return global.FKCloud.normalizeWidgetApiConfig(raw);
    }
    const r = raw && typeof raw === "object" ? raw : {};
    return {
      weatherProvider: r.weatherProvider === "open_meteo" ? "open_meteo" : "openweathermap",
      weatherApiKey: String(r.weatherApiKey || "").trim(),
      weatherUnits: r.weatherUnits === "imperial" ? "imperial" : "metric",
      weatherFallbackToOpenMeteo: r.weatherFallbackToOpenMeteo !== false,
      customFeedUrl: String(r.customFeedUrl || "").trim(),
      customFeedApiKey: String(r.customFeedApiKey || "").trim()
    };
  }

  function normalizeWidgetsLocal(list) {
    if (global.FKCloud && typeof global.FKCloud.normalizeBannerWidgets === "function") {
      return global.FKCloud.normalizeBannerWidgets(list);
    }
    return Array.isArray(list) && list.length ? list : getDefaultWidgetsList();
  }

  const DASHBOARD_THEMES = {
    Gym: "#1A1A1A",
    "Ernährung": "#2D1E05",
    Motivation: "#052D1E",
    Community: "#1E052D",
    Aktion: "#450A0A"
  };

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatTs(ts) {
    if (!ts) return "–";
    return new Date(Number(ts)).toLocaleString("de-DE", {
      day: "2-digit", month: "2-digit", year: "numeric",
      hour: "2-digit", minute: "2-digit"
    });
  }

  function toDateInputVal(ms) {
    if (!ms) return "";
    const d = new Date(Number(ms));
    if (isNaN(d.getTime())) return "";
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function fromDateInputVal(str) {
    if (!str) return 0;
    const t = Date.parse(str + "T00:00:00");
    return isNaN(t) ? 0 : t;
  }

  function todayGermanDate() {
    const d = new Date();
    return String(d.getDate()).padStart(2, "0") + "." +
      String(d.getMonth() + 1).padStart(2, "0") + "." +
      d.getFullYear();
  }

  function formatEuro(val) {
    return Number(val || 0).toFixed(2).replace(".", ",") + " €";
  }

  // Bild oder animiertes GIF (bis 25 MB!) für die Cloud vorbereiten – KEIN 550-KB-Abbruch mehr!
  async function readAndOptimizeBannerFile(file) {
    if (!file) throw new Error("Keine Datei gewählt");
    if (file.size > 25 * 1024 * 1024) {
      throw new Error("Datei ist größer als 25 MB. Bitte eine Datei unter 25 MB wählen.");
    }
    const isGif = /gif/i.test(file.type || "") || /\.gif$/i.test(file.name || "");
    if (isGif) {
      // Große & kleine GIFs direkt über Firebase Storage (oder automatisches Cloud-Chunking) hochladen – volle Animation bleibt erhalten!
      if (global.FKCloud && typeof global.FKCloud.uploadBannerMedia === "function") {
        const uploaded = await global.FKCloud.uploadBannerMedia(file, "app");
        if (uploaded && uploaded.previewUrl) {
          return uploaded.via === "firebase_storage" ? uploaded.url : uploaded.previewUrl;
        }
      }
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("GIF konnte nicht gelesen werden"));
        reader.onload = () => resolve(String(reader.result || ""));
        reader.readAsDataURL(file);
      });
    }

    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Datei konnte nicht gelesen werden"));
      reader.onload = () => {
        const rawUrl = String(reader.result || "");
        const img = new Image();
        img.onload = () => {
          try {
            const maxW = 1080;
            let w = img.naturalWidth || 800;
            let h = img.naturalHeight || 400;
            if (w > maxW) {
              h = Math.max(1, Math.round(h * (maxW / w)));
              w = maxW;
            }
            const cv = document.createElement("canvas");
            cv.width = w;
            cv.height = h;
            cv.getContext("2d").drawImage(img, 0, 0, w, h);
            let out = cv.toDataURL("image/jpeg", 0.82);
            if (out.length > 420000) out = cv.toDataURL("image/jpeg", 0.65);
            resolve(out);
          } catch (_) {
            resolve(rawUrl);
          }
        };
        img.onerror = () => resolve(rawUrl);
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  function getDefaultDashboardCfg() {
    return {
      tipOfTheDayTitle: "",
      tipOfTheDayContent: "",
      tipOfTheDayBgColor: "#2D1E05",
      rotatorIntervalSec: 8,
      welcomeSubtext: "Willkommen zurück im Studio!",
      bannerWidgetDesignModel: "fitness_dark",
      bannerWidgetAccentColor: "#FF0000",
      widgetApiConfig: getNormalizedApiCfg({}),
      bannerWidgets: getDefaultWidgetsList(),
      homeHeroBannerUrl: "",
      homeHeroBannerActive: false,
      homeHeroBannerFit: "cover",
      homeHeroBannerBgColor: "#14141c",
      trainingBannerUrl: "",
      trainingBannerText: "",
      trainingBannerActive: false,
      trainingBannerFit: "cover",
      trainingBannerBgColor: "#14141c",
      topHotbarBannerUrl: "",
      topHotbarBannerActive: false,
      topHotbarBannerFit: "cover",
      topHotbarBannerBgColor: "#14141c",
      loginBannerUrl: "",
      loginBannerActive: false,
      loginBannerFit: "cover",
      loginBannerBgColor: "#14141c",
      startupBannerUrl: "",
      startupBannerActive: false,
      startupBannerFit: "contain",
      startupBannerBgColor: "#000000",
      startupDurationMs: 1500,
      communityNoticeTitle: "",
      communityNoticeText: "",
      communityNoticeActive: false,
      voucherPromoTitle: "",
      voucherPromoCode: "",
      voucherPromoDesc: "",
      voucherPromoActive: false,
      contentVersion: 1,
      lastPublishedNote: "",
      updatedAt: 0
    };
  }

  const state = {
    loaded: false,
    loading: false,
    cloudOk: false,
    lastSyncAt: 0,
    activeCat: "news",
    selectedId: null,
    rotatorIdx: 0,
    news: [],
    dashboard: getDefaultDashboardCfg(),
    courses: [],
    challenges: [],
    memberships: [],
    studios: [],
    plans: [],
    bitmeTemplates: [],
    bitmeProvider: {},
    syncLog: []
  };

  function saveLocalCache() {
    try {
      localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify({
        lastSyncAt: state.lastSyncAt,
        news: state.news,
        dashboard: state.dashboard,
        courses: state.courses,
        challenges: state.challenges,
        memberships: state.memberships,
        studios: state.studios,
        plans: state.plans,
        syncLog: state.syncLog
      }));
    } catch (_) {}
  }

  function loadLocalCache() {
    try {
      const raw = localStorage.getItem(LOCAL_CACHE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (!d) return;
      if (Array.isArray(d.news)) state.news = d.news;
      if (d.dashboard) state.dashboard = Object.assign(getDefaultDashboardCfg(), d.dashboard);
      if (Array.isArray(d.courses)) state.courses = d.courses;
      if (Array.isArray(d.challenges)) state.challenges = d.challenges;
      if (Array.isArray(d.memberships)) state.memberships = d.memberships;
      if (Array.isArray(d.studios)) state.studios = d.studios;
      if (Array.isArray(d.plans)) state.plans = d.plans;
      if (Array.isArray(d.syncLog)) state.syncLog = d.syncLog;
      if (d.lastSyncAt) state.lastSyncAt = d.lastSyncAt;
    } catch (_) {}
  }
  loadLocalCache();

  async function refreshAllFromCloud() {
    state.loading = true;
    const cloud = global.FKCloud;
    if (!cloud || !cloud.isReady || !cloud.isReady()) {
      state.cloudOk = false;
      state.loading = false;
      return false;
    }
    try {
      const [news, dash, courses, challenges, memberships, studios, plans, syncLog] = await Promise.all([
        cloud.getAppNews ? cloud.getAppNews() : Promise.resolve([]),
        cloud.getAppDashboardConfig ? cloud.getAppDashboardConfig() : Promise.resolve(null),
        cloud.getAllCourses ? cloud.getAllCourses() : Promise.resolve([]),
        cloud.getAllChallenges ? cloud.getAllChallenges() : Promise.resolve([]),
        cloud.getAllMembershipsAdmin ? cloud.getAllMembershipsAdmin() : Promise.resolve([]),
        cloud.getAllStudiosAdmin ? cloud.getAllStudiosAdmin() : Promise.resolve([]),
        cloud.getAllTrainingPlansAdmin ? cloud.getAllTrainingPlansAdmin() : Promise.resolve([]),
        cloud.getAndroidContentSyncLog ? cloud.getAndroidContentSyncLog() : Promise.resolve([])
      ]);
      state.news = news || [];
      if (dash) state.dashboard = Object.assign(getDefaultDashboardCfg(), dash);
      state.courses = courses || [];
      state.challenges = challenges || [];
      state.memberships = memberships || [];
      state.studios = studios || [];
      state.plans = plans || [];
      state.syncLog = syncLog || [];
      state.cloudOk = true;
      state.loaded = true;
      state.lastSyncAt = Date.now();
      saveLocalCache();
      return true;
    } catch (_) {
      state.cloudOk = false;
      return false;
    } finally {
      state.loading = false;
    }
  }

  function getCategoryCount(key) {
    if (key === "news") return state.news.length;
    if (key === "widgets") {
      const list = normalizeWidgetsLocal(state.dashboard && state.dashboard.bannerWidgets);
      return list.filter(w => w.enabled !== false).length;
    }
    if (key === "dashboard") {
      let c = state.dashboard.tipOfTheDayContent ? 1 : 0;
      if (state.dashboard.homeHeroBannerActive) c++;
      if (state.dashboard.trainingBannerActive) c++;
      if (state.dashboard.topHotbarBannerActive) c++;
      if (state.dashboard.loginBannerActive) c++;
      if (state.dashboard.startupBannerActive) c++;
      if (state.dashboard.communityNoticeActive) c++;
      if (state.dashboard.voucherPromoActive) c++;
      return c;
    }
    if (key === "courses") return state.courses.length;
    if (key === "challenges") return state.challenges.length;
    if (key === "memberships") return state.memberships.length;
    if (key === "studios") return state.studios.length;
    if (key === "plans") return state.plans.length;
    if (key === "bitme") return Array.isArray(state.bitmeTemplates) ? state.bitmeTemplates.length : 0;
    return 0;
  }

  async function logCloudChange(category, action, title) {
    const entry = { category, action, title, ts: Date.now() };
    state.syncLog = [entry].concat(state.syncLog).slice(0, 25);
    saveLocalCache();
    if (global.FKCloud && global.FKCloud.appendAndroidContentSyncLog) {
      await global.FKCloud.appendAndroidContentSyncLog(entry);
    }
  }

  // =========================================================================
  // 1. DATEN ZUSAMMENFASSUNG (Eigener Bereich: Inhalte – Android, WebApp, iOS)
  // =========================================================================
  function renderAndroidDataSummary(container, onNavigate) {
    if (!container) return;

    function draw() {
      const cloudReady = !!(global.FKCloud && global.FKCloud.isReady && global.FKCloud.isReady());
      const activeNews = state.news.filter(n => n.isActive !== false).length;
      const activeMemberships = state.memberships.filter(m => m.isActive !== false).length;

      container.innerHTML = `
        <div class="webseite-view ac-summary-view">
          <div class="ac-hero-head">
            <div>
              <h2>Inhalte – Zentrale Inhaltsverwaltung</h2>
              <p class="webseite-subtitle">Alle Inhalte zentral an einem Ort pflegen: <strong>App &amp; WebApp</strong> (Android, WebApp, künftig iOS) sowie die <strong>öffentliche Webseite</strong> – live über Firebase Firestore.</p>
            </div>
            <div class="ac-head-actions">
              <span class="ac-cloud-pill ${cloudReady ? "is-online" : "is-offline"}">
                ${cloudReady ? "● Cloud verbunden (fitnessapp-c2e81)" : "○ Offline (lokaler Cache)"}
              </span>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="acSummaryRefreshBtn">Cloud aktualisieren</button>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="acJumpCloudBtn">Cloud-Status</button>
            </div>
          </div>

          <div class="ac-split-cards">
            <div class="ac-mode-card is-focus">
              <div class="ac-mode-badge">App &amp; WebApp · 1:1 Live-Vorschau</div>
              <h3>App &amp; WebApp Inhalte</h3>
              <p>Einmal bearbeiten, sofort in <b>Android App</b> &amp; <b>WebApp</b> live: <b>Banner, News, Tagestipp, Kurse, Wettkämpfe, Preise/Verträge, Studios &amp; Trainingspläne</b> – mit 2-Wege-Klick in der Vorschau.</p>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acJumpContentBtn">App &amp; WebApp Editor öffnen →</button>
            </div>
            <div class="ac-mode-card">
              <div class="ac-mode-badge is-future">Öffentliche Webseite · Baukasten</div>
              <h3>Webseite Inhalte</h3>
              <p>Aktuelle FitnessKind-Webseite &amp; Webseite-Baukasten direkt bearbeiten (<b>Hero-GIF, 3D-Karussell, Preise-Banner, Bewertungen &amp; Sektionen</b>) mit Live-Vorschau für Desktop, Tablet &amp; Mobil.</p>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acJumpWebseiteBtn">Webseite Inhalte öffnen →</button>
            </div>
          </div>

          <div class="ac-cat-summary-grid">
            ${CATEGORIES.map(cat => {
              const cnt = getCategoryCount(cat.key);
              let sub = `Collection: ${cat.collection}`;
              if (cat.key === "news") sub = `${activeNews} aktiv · Collection: news`;
              if (cat.key === "memberships") sub = `${activeMemberships} aktiv · Collection: memberships`;
              return `
                <button type="button" class="ac-cat-stat-card" data-open-cat="${cat.key}">
                  <div class="ac-cat-stat-top">
                    <span class="ac-cat-icon">${cat.icon}</span>
                    <strong class="ac-cat-count">${cnt}</strong>
                  </div>
                  <div class="ac-cat-stat-title">${esc(cat.label)}</div>
                  <div class="ac-cat-stat-desc">${esc(cat.desc)}</div>
                  <div class="ac-cat-stat-col">${esc(sub)}</div>
                </button>
              `;
            }).join("")}
          </div>

          <div class="webseite-editor-card">
            <div class="ac-log-head">
              <h3>Letzte Cloud-Übertragungen an Kunden-Apps</h3>
              <small>${state.lastSyncAt ? "Stand: " + formatTs(state.lastSyncAt) : "Noch nicht synchronisiert"}</small>
            </div>
            ${state.syncLog.length ? `
              <div class="ac-sync-log-list">
                ${state.syncLog.slice(0, 6).map(item => `
                  <div class="ac-sync-log-row">
                    <span class="ac-log-badge">${esc(item.category || "App")}</span>
                    <span class="ac-log-txt"><strong>${esc(item.action || "Aktualisiert")}:</strong> ${esc(item.title || "")}</span>
                    <span class="ac-log-time">${formatTs(item.ts)}</span>
                  </div>
                `).join("")}
              </div>
            ` : `<p class="ac-empty-hint">Noch keine Änderungen über den Inhalt-Editor protokolliert. Änderungen werden hier automatisch mit Zeitstempel gelistet.</p>`}
          </div>
        </div>
      `;

      document.getElementById("acSummaryRefreshBtn")?.addEventListener("click", async () => {
        const b = document.getElementById("acSummaryRefreshBtn");
        if (b) { b.disabled = true; b.textContent = "Lädt…"; }
        await refreshAllFromCloud();
        draw();
      });
      document.getElementById("acJumpContentBtn")?.addEventListener("click", () => {
        if (onNavigate) onNavigate("inhalte-editor", "news");
      });
      document.getElementById("acJumpWebseiteBtn")?.addEventListener("click", () => {
        if (onNavigate) onNavigate("inhalte-webseite");
      });
      document.getElementById("acJumpCloudBtn")?.addEventListener("click", () => {
        if (onNavigate) onNavigate("inhalte-cloud");
      });
      container.querySelectorAll("[data-open-cat]").forEach(btn => {
        btn.addEventListener("click", () => {
          const key = btn.getAttribute("data-open-cat");
          if (onNavigate) onNavigate("inhalte-editor", key);
        });
      });
    }

    draw();
    if (!state.loaded) {
      refreshAllFromCloud().then(() => {
        if (container.querySelector(".ac-summary-view")) draw();
      });
    }
  }

  // =========================================================================
  // 1b. ANDROID APP ÜBERSICHT (Build & Cloud – ohne Inhalt-Editor)
  // =========================================================================
  function renderAndroidAppOverview(container, callbacks) {
    if (!container) return;
    const cb = callbacks || {};
    const cloudReady = !!(global.FKCloud && global.FKCloud.isReady && global.FKCloud.isReady());

    container.innerHTML = `
      <div class="webseite-view ac-summary-view">
        <div class="ac-hero-head">
          <div>
            <h2>Android App – Übersicht (FitnessKindV6)</h2>
            <p class="webseite-subtitle">Technischer Bereich für App-Funktionen, Builds und Cloud-Anbindung der nativen Android App.</p>
          </div>
          <div class="ac-head-actions">
            <span class="ac-cloud-pill ${cloudReady ? "is-online" : "is-offline"}">
              ${cloudReady ? "● Cloud verbunden (fitnessapp-c2e81)" : "○ Offline (lokaler Cache)"}
            </span>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acAndOpenBuildBtn">App Build-Editor öffnen</button>
          </div>
        </div>

        <div class="ac-split-cards">
          <div class="ac-mode-card is-focus">
            <div class="ac-mode-badge">Android App · Technik &amp; Builds</div>
            <h3>App Build-Editor</h3>
            <p>Konfiguration neuer Funktionen, Feature-Flags, Screens und App-Releases für <strong>FitnessKindV6</strong> (Kotlin/Android).</p>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acAndCardBuildBtn">App Build-Editor öffnen →</button>
          </div>
          <div class="ac-mode-card">
            <div class="ac-mode-badge is-future">Synchronisation</div>
            <h3>Cloud-Status &amp; Verteilung</h3>
            <p>Live-Verbindung zu Firebase Firestore (<code>fitnessapp-c2e81</code>) sowie vollständiges Änderungsprotokoll aller Auslieferungen.</p>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="acAndCardCloudBtn">Cloud-Status prüfen</button>
          </div>
        </div>

        <div class="webseite-editor-card">
          <div class="ac-log-head">
            <h3>Inhalte zentral im eigenen Bereich verwalten</h3>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="acAndJumpInhalteBtn">→ Zu Inhalte wechseln</button>
          </div>
          <p class="ac-empty-hint">Banner, News, Tagestipp, Kurse, Wettkämpfe, Preise/Verträge, Studios und Trainingspläne werden jetzt zentral im Startscreen unter <strong>Inhalte</strong> gepflegt – inklusive systemabhängiger 1:1 Live-Vorschau für Android, WebApp und (bald) iOS.</p>
        </div>
      </div>
    `;

    document.getElementById("acAndOpenBuildBtn")?.addEventListener("click", () => { if (cb.onOpenBuild) cb.onOpenBuild(); });
    document.getElementById("acAndCardBuildBtn")?.addEventListener("click", () => { if (cb.onOpenBuild) cb.onOpenBuild(); });
    document.getElementById("acAndCardCloudBtn")?.addEventListener("click", () => { if (cb.onOpenCloud) cb.onOpenCloud(); });
    document.getElementById("acAndJumpInhalteBtn")?.addEventListener("click", () => { if (cb.onOpenInhalte) cb.onOpenInhalte(); });
  }

  // =========================================================================
  // 2. ANDROID APP INHALT-EDITOR (Alle 7 Bereiche + Live-Smartphone-Vorschau)
  // =========================================================================
  function openAndroidContentEditor(container, initialCategory) {
    if (!container) return;
    if (initialCategory && CATEGORIES.some(c => c.key === initialCategory)) {
      state.activeCat = initialCategory;
    }

    function setToast(msg, isErr) {
      const bar = document.getElementById("acToastBar");
      if (!bar) return;
      if (!msg) { bar.style.display = "none"; return; }
      bar.textContent = msg;
      bar.classList.toggle("is-error", !!isErr);
      bar.style.display = "block";
    }

    let expandedCategory = null;
    let expandedRenderer = null;
    let previewSystem = "android"; // "android" | "webapp" (iOS vorbereitet, ausgegraut)
    let previewWebDevice = "desktop"; // "desktop" | "tablet" | "mobile"
    let previewPhoneKey = "6_1"; // "5_4" | "6_1" | "6_4" | "6_7" | "6_9" (typische Smartphone-Zollgrößen)
    let multiEditMode = false; // Mehrere Inhalte pro Bereich gleichzeitig bearbeiten
    let aiModeOpen = false; // KI-Analyse & Auto-Ausfüll-Modus
    let previewPickMode = true; // Immer aktive 2-Wege-Steuerung: Klick in Vorschau wählt direkt das Element links im Editor
    let pendingAiItems = null; // Optionale KI-Vorbefüllung für Batch-Modus
    let lastAiResult = null;
    let aiFlyerDataUrl = "";

    const PREVIEW_SPECS = {
      android: { w: 390, h: 844, label: "Android", desc: "Android · 390 × 844 px", isMobileFrame: true, isWideGrid: false },
      webapp_desktop: { w: 1280, h: 800, label: "WebApp Desktop", desc: "WebApp · Desktop 1280 × 800 px", isMobileFrame: false, isWideGrid: true },
      webapp_tablet: { w: 768, h: 1024, label: "WebApp Tablet", desc: "WebApp · Tablet 768 × 1024 px", isMobileFrame: false, isWideGrid: true },
      webapp_mobile: { w: 390, h: 844, label: "WebApp Mobil", desc: "WebApp · Mobil 390 × 844 px", isMobileFrame: true, isWideGrid: false }
    };

    const CAT_SCREEN_META = {
      news: { nav: "home", screenTitle: "Home · News & Banner", url: "webapp.fitnesskind.de/#home" },
      widgets: { nav: "home", screenTitle: "Home · Standard-Banner-Widgets", url: "webapp.fitnesskind.de/#home" },
      dashboard: { nav: "home", screenTitle: "Home · In-App-Banner", url: "webapp.fitnesskind.de/#home" },
      training_home: { nav: "training", screenTitle: "Training · Übersicht", url: "webapp.fitnesskind.de/#training" },
      community: { nav: "community", screenTitle: "Community", url: "webapp.fitnesskind.de/#community" },
      crownbot: { nav: "crownbot", screenTitle: "KI-Coach · Crownbot", url: "webapp.fitnesskind.de/#crownbot" },
      voucher: { nav: "home", screenTitle: "Gutscheine & Aktionen", url: "webapp.fitnesskind.de/#gutscheine" },
      login: { nav: "home", screenTitle: "Login-Screen · Banner", url: "webapp.fitnesskind.de/#login" },
      startup: { nav: "home", screenTitle: "App-Neustart · Startup-Effekt", url: "webapp.fitnesskind.de/#startup" },
      courses: { nav: "training", screenTitle: "Training · Kurse", url: "webapp.fitnesskind.de/#kurse" },
      challenges: { nav: "training", screenTitle: "Training · Wettkämpfe", url: "webapp.fitnesskind.de/#wettkaempfe" },
      memberships: { nav: "home", screenTitle: "Mitglied werden · Tarife", url: "webapp.fitnesskind.de/#tarife" },
      studios: { nav: "home", screenTitle: "Studios & Auslastung", url: "webapp.fitnesskind.de/#studios" },
      plans: { nav: "training", screenTitle: "Training · Pläne", url: "webapp.fitnesskind.de/#plaene" },
      bitme: { nav: "home", screenTitle: "BitMe · Editor & Vorlagen", url: "webapp.fitnesskind.de/#bitme" }
    };

    const resolvedMediaCache = new Map();
    let androidScreenOverride = null; // Optionaler Fragment-/Screen-Wechsel innerhalb der mobilen Vorschau
    let dashboardFocusScreen = "home"; // "home" | "training_home" | "community" | "voucher" | "login" | "startup"

    // =========================================================================
    // BANNER-STUDIO: Alle App-Banner-Plätze, Leer-Status & Mehrfach-Auswahl
    // =========================================================================
    const BANNER_SLOTS = [
      { key: "top_hotbar",   label: "Obere Taskleiste",  short: "Top Hotbar",  screen: "home",          size: "44dp · 1dp rot",    icon: "" },
      { key: "login",        label: "Login-Screen",      short: "Login",       screen: "login",         size: "140dp · 2dp rot",   icon: "" },
      { key: "startup",      label: "App-Neustart",      short: "App-Start",   screen: "startup",       size: "Vollbild · Fade-In",icon: "" },
      { key: "home_hero",    label: "Home Hero-Banner",  short: "Home Hero",   screen: "home",          size: "150dp · 2dp rot",   icon: "" },
      { key: "home_rotator", label: "Home-Rotator News", short: "Home News",   screen: "home",          size: "160dp · 3dp rot",   icon: "" },
      { key: "training",     label: "Training-Bereich",  short: "Training",    screen: "training_home", size: "140dp · 2dp rot",   icon: "" }
    ];

    const bannerDraft = {
      editingNewsId: null,
      imageUrl: "",
      title: "",
      content: "",
      theme: "Aktion",
      startIso: "",
      endIso: "",
      isActive: true,
      trainingText: "",
      startupDurationMs: 1500,
      selectedSlots: new Set(["home_hero"]),
      selectedCourses: new Set(),
      selectedChallenges: new Set(),
      perSlotUrls: {},
      perSlotCrops: {},
      onlyEmptyFilter: false
    };

    const APP_ONLY_SLOTS = new Set(["top_hotbar", "login", "startup"]);

    function isSelectionAppOnly() {
      if (state.activeCat === "dashboard" && (dashboardFocusScreen === "login" || dashboardFocusScreen === "startup")) {
        return true;
      }
      if (!isBannerStudioActive()) return false;
      if (bannerDraft.selectedCourses.size > 0 || bannerDraft.selectedChallenges.size > 0) return false;
      if (bannerDraft.selectedSlots.size === 0) return false;
      for (const k of bannerDraft.selectedSlots) {
        if (!APP_ONLY_SLOTS.has(k)) return false;
      }
      return true;
    }

    function getEffectiveSlotCrop(slotKey, rawCrop, explicitFit, explicitBg) {
      const merged = Object.assign({}, rawCrop && typeof rawCrop === "object" ? rawCrop : {});
      if (!merged.fit && (explicitFit === "contain" || explicitFit === "cover")) {
        merged.fit = explicitFit;
      }
      if (!merged.bgColor && explicitBg) {
        merged.bgColor = explicitBg;
      }
      if (global.FKContentEditorTools && typeof global.FKContentEditorTools.defaultCropState === "function") {
        return global.FKContentEditorTools.defaultCropState(merged, slotKey);
      }
      const isStartup = slotKey === "startup";
      return {
        fit: merged.fit === "contain" ? "contain" : (merged.fit === "cover" ? "cover" : (isStartup ? "contain" : "cover")),
        zoom: Number(merged.zoom) >= 0.25 && Number(merged.zoom) <= 3 ? Number(merged.zoom) : 1,
        posX: Number.isFinite(Number(merged.posX)) ? Number(merged.posX) : 50,
        posY: Number.isFinite(Number(merged.posY)) ? Number(merged.posY) : 50,
        bgColor: merged.bgColor || (isStartup ? "#000000" : "#14141c")
      };
    }

    function cropImgStyle(crop, slotKey) {
      const eff = slotKey ? getEffectiveSlotCrop(slotKey, crop) : (crop && typeof crop === "object" ? crop : null);
      if (!eff) return "";
      const fit = eff.fit === "contain" ? "contain" : "cover";
      const posX = Number.isFinite(Number(eff.posX)) ? Number(eff.posX) : 50;
      const posY = Number.isFinite(Number(eff.posY)) ? Number(eff.posY) : 50;
      const zoom = Number(eff.zoom) >= 0.25 && Number(eff.zoom) <= 3 ? Number(eff.zoom) : 1;
      const bg = (fit === "contain" || zoom < 1) && eff.bgColor ? `background:${eff.bgColor};` : "";
      return `${bg}object-fit:${fit};object-position:${posX}% ${posY}%;transform-origin:${posX}% ${posY}%;transform:${zoom !== 1 ? `scale(${zoom})` : "none"};`;
    }

    function openBannerStudioScaler(focusSlotKey) {
      if (!global.FKContentEditorTools) return;
      const slots = [];
      bannerDraft.selectedSlots.forEach(k => {
        const m = BANNER_SLOTS.find(s => s.key === k);
        if (m) slots.push({ key: m.key, label: m.label, icon: m.icon, appOnly: APP_ONLY_SLOTS.has(m.key) });
      });
      bannerDraft.selectedCourses.forEach(cid => {
        const co = state.courses.find(x => (x.id || x.docId) === cid);
        slots.push({ key: "course:" + cid, label: "Kurs: " + ((co && co.title) || cid), icon: "", appOnly: false });
      });
      bannerDraft.selectedChallenges.forEach(chid => {
        const ch = state.challenges.find(x => (x.id || x.docId) === chid);
        slots.push({ key: "challenge:" + chid, label: "Wettkampf: " + ((ch && ch.title) || chid), icon: "", appOnly: false });
      });

      if (focusSlotKey && !slots.some(s => s.key === focusSlotKey)) {
        const m = BANNER_SLOTS.find(s => s.key === focusSlotKey);
        if (m) slots.unshift({ key: m.key, label: m.label, icon: m.icon, appOnly: APP_ONLY_SLOTS.has(m.key) });
      }
      if (!slots.length) {
        slots.push({ key: "home_hero", label: "Home Hero-Banner", icon: "", appOnly: false });
      }

      global.FKContentEditorTools.openBannerCropperModal({
        imageUrl: bannerDraft.imageUrl || "",
        slots,
        activeSlotKey: focusSlotKey || slots[0].key,
        initialCrops: bannerDraft.perSlotCrops,
        phoneKey: previewPhoneKey,
        appOnly: slots.every(s => s.appOnly),
        onApplyMulti: (resultMap, baseUrl) => {
          if (baseUrl && !bannerDraft.imageUrl) {
            bannerDraft.imageUrl = baseUrl;
          } else if (baseUrl && baseUrl !== bannerDraft.imageUrl) {
            bannerDraft.imageUrl = baseUrl;
          }
          Object.keys(resultMap || {}).forEach(k => {
            const entry = resultMap[k];
            if (!entry) return;
            bannerDraft.perSlotUrls[k] = entry.url || baseUrl || bannerDraft.imageUrl;
            bannerDraft.perSlotCrops[k] = entry.crop || null;
          });
          renderEditorPane();
          syncMiniPreview(false);
          const countScaled = Object.keys(resultMap || {}).length;
          setToast(`✓ Individuelle Skalierung für ${countScaled} ${countScaled === 1 ? "Bereich" : "Bereiche"} übernommen – jetzt auf allen Plätzen veröffentlichen!`);
        }
      });
    }

    function getBannerSlotStatus(slotKey) {
      const d = state.dashboard || {};
      if (slotKey === "top_hotbar") {
        const url = String(d.topHotbarBannerUrl || "").trim();
        if (!url) return { status: "empty", label: "LEER", url: "" };
        return { status: d.topHotbarBannerActive ? "live" : "off", label: d.topHotbarBannerActive ? "Aktiv" : "Inaktiv", url };
      }
      if (slotKey === "login") {
        const url = String(d.loginBannerUrl || "").trim();
        if (!url) return { status: "empty", label: "LEER", url: "" };
        return { status: d.loginBannerActive ? "live" : "off", label: d.loginBannerActive ? "Aktiv" : "Inaktiv", url };
      }
      if (slotKey === "startup") {
        const url = String(d.startupBannerUrl || "").trim();
        if (!url) return { status: "empty", label: "LEER", url: "" };
        return { status: d.startupBannerActive ? "live" : "off", label: d.startupBannerActive ? `Aktiv (${d.startupDurationMs || 1500}ms)` : "Inaktiv", url };
      }
      if (slotKey === "home_hero") {
        const url = String(d.homeHeroBannerUrl || "").trim();
        if (!url) return { status: "empty", label: "LEER", url: "" };
        return { status: d.homeHeroBannerActive ? "live" : "off", label: d.homeHeroBannerActive ? "Aktiv" : "Inaktiv", url };
      }
      if (slotKey === "training") {
        const url = String(d.trainingBannerUrl || "").trim();
        const txt = String(d.trainingBannerText || "").trim();
        if (!url && !txt) return { status: "empty", label: "LEER", url: "" };
        return { status: d.trainingBannerActive ? "live" : "off", label: d.trainingBannerActive ? "Aktiv" : "Inaktiv", url };
      }
      if (slotKey === "home_rotator") {
        const activeList = state.news.filter(n => n && n.isActive !== false);
        if (!activeList.length) return { status: "empty", label: "LEER", url: "", count: 0 };
        const firstImg = (activeList.find(n => n.imageUrl) || {}).imageUrl || "";
        return { status: "live", label: `${activeList.length} aktiv`, url: firstImg, count: activeList.length };
      }
      return { status: "empty", label: "LEER", url: "" };
    }

    function getBannerStudioCounts() {
      let liveCount = 0;
      let emptyCount = 0;
      BANNER_SLOTS.forEach(s => {
        const st = getBannerSlotStatus(s.key);
        if (st.status === "empty") emptyCount++;
        else if (st.status === "live") liveCount++;
      });
      const emptyCourses = state.courses.filter(c => c && c.isActive !== false && !String(c.bannerImageUrl || c.imageUrl || "").trim()).length;
      const emptyChallenges = state.challenges.filter(c => c && c.isActive !== false && !String(c.bannerImageUrl || c.imageUrl || "").trim()).length;
      return { total: BANNER_SLOTS.length, liveCount, emptyCount, emptyCourses, emptyChallenges };
    }

    function getSelectedBannerTargetCount() {
      return bannerDraft.selectedSlots.size + bannerDraft.selectedCourses.size + bannerDraft.selectedChallenges.size;
    }

    function isBannerStudioActive() {
      return state.activeCat === "news" && !multiEditMode;
    }

    function resetBannerDraft(initialSlot) {
      bannerDraft.editingNewsId = null;
      bannerDraft.imageUrl = "";
      bannerDraft.title = "";
      bannerDraft.content = "";
      bannerDraft.theme = "Aktion";
      bannerDraft.startIso = "";
      bannerDraft.endIso = "";
      bannerDraft.isActive = true;
      bannerDraft.trainingText = "";
      bannerDraft.startupDurationMs = Number(state.dashboard.startupDurationMs || 1500);
      bannerDraft.selectedSlots = new Set(initialSlot ? [initialSlot] : []);
      bannerDraft.selectedCourses = new Set();
      bannerDraft.selectedChallenges = new Set();
      bannerDraft.perSlotUrls = {};
      bannerDraft.perSlotCrops = {};
      state.selectedId = null;
    }

    function loadSlotIntoBannerDraft(slotKey) {
      const d = state.dashboard || {};
      bannerDraft.editingNewsId = null;
      bannerDraft.selectedSlots = new Set([slotKey]);
      bannerDraft.selectedCourses = new Set();
      bannerDraft.selectedChallenges = new Set();
      bannerDraft.perSlotUrls = {};
      bannerDraft.perSlotCrops = {};
      if (slotKey === "top_hotbar") {
        bannerDraft.imageUrl = d.topHotbarBannerUrl || "";
        bannerDraft.isActive = d.topHotbarBannerActive !== false;
        bannerDraft.perSlotCrops.top_hotbar = getEffectiveSlotCrop("top_hotbar", d.topHotbarBannerCrop, d.topHotbarBannerFit, d.topHotbarBannerBgColor);
      } else if (slotKey === "login") {
        bannerDraft.imageUrl = d.loginBannerUrl || "";
        bannerDraft.isActive = d.loginBannerActive !== false;
        bannerDraft.perSlotCrops.login = getEffectiveSlotCrop("login", d.loginBannerCrop, d.loginBannerFit, d.loginBannerBgColor);
      } else if (slotKey === "startup") {
        bannerDraft.imageUrl = d.startupBannerUrl || "";
        bannerDraft.startupDurationMs = Number(d.startupDurationMs || 1500);
        bannerDraft.isActive = d.startupBannerActive !== false;
        bannerDraft.perSlotCrops.startup = getEffectiveSlotCrop("startup", d.startupBannerCrop, d.startupBannerFit, d.startupBannerBgColor);
      } else if (slotKey === "home_hero") {
        bannerDraft.imageUrl = d.homeHeroBannerUrl || "";
        bannerDraft.isActive = d.homeHeroBannerActive !== false;
        bannerDraft.perSlotCrops.home_hero = getEffectiveSlotCrop("home_hero", d.homeHeroBannerCrop, d.homeHeroBannerFit, d.homeHeroBannerBgColor);
      } else if (slotKey === "training") {
        bannerDraft.imageUrl = d.trainingBannerUrl || "";
        bannerDraft.trainingText = d.trainingBannerText || "";
        bannerDraft.isActive = d.trainingBannerActive !== false;
        bannerDraft.perSlotCrops.training = getEffectiveSlotCrop("training", d.trainingBannerCrop, d.trainingBannerFit, d.trainingBannerBgColor);
      } else if (slotKey === "home_rotator") {
        const firstNews = state.news[0] || null;
        if (firstNews) {
          bannerDraft.editingNewsId = firstNews.id;
          bannerDraft.imageUrl = firstNews.imageUrl || "";
          bannerDraft.title = firstNews.title || "";
          bannerDraft.content = firstNews.content || "";
          bannerDraft.theme = firstNews.theme || "Aktion";
          bannerDraft.startIso = toDateInputVal(firstNews.startTime);
          bannerDraft.endIso = toDateInputVal(firstNews.endTime);
          bannerDraft.isActive = firstNews.isActive !== false;
          if (firstNews.bannerCrop) bannerDraft.perSlotCrops.home_rotator = Object.assign({}, firstNews.bannerCrop);
        }
      }
      const meta = BANNER_SLOTS.find(s => s.key === slotKey);
      if (meta) androidScreenOverride = meta.screen;
      renderEditorPane();
      syncMiniPreview(false);
    }

    function toggleBannerSlotTarget(slotKey, switchPreview) {
      if (!slotKey) return;
      if (bannerDraft.selectedSlots.has(slotKey)) {
        bannerDraft.selectedSlots.delete(slotKey);
      } else {
        bannerDraft.selectedSlots.add(slotKey);
        if (switchPreview) {
          const meta = BANNER_SLOTS.find(s => s.key === slotKey);
          if (meta) androidScreenOverride = meta.screen;
        }
      }
      if (state.activeCat === "news") {
        renderEditorPane();
      }
      syncMiniPreview(false);
      const cnt = getSelectedBannerTargetCount();
      const meta = BANNER_SLOTS.find(s => s.key === slotKey);
      const on = bannerDraft.selectedSlots.has(slotKey);
      setToast(`${on ? "✓ Ausgewählt" : "✕ Abgewählt"}: ${meta ? meta.label : slotKey} (${cnt} Ziel-Plätze aktiv)`);
    }

    function toggleCourseBannerTarget(courseId) {
      if (!courseId) return;
      if (bannerDraft.selectedCourses.has(courseId)) bannerDraft.selectedCourses.delete(courseId);
      else bannerDraft.selectedCourses.add(courseId);
      if (state.activeCat === "news") renderEditorPane();
      syncMiniPreview(false);
      setToast(`Kurs-Ziel ${bannerDraft.selectedCourses.has(courseId) ? "ausgewählt" : "abgewählt"} (${getSelectedBannerTargetCount()} Plätze gesamt)`);
    }

    function toggleChallengeBannerTarget(challengeId) {
      if (!challengeId) return;
      if (bannerDraft.selectedChallenges.has(challengeId)) bannerDraft.selectedChallenges.delete(challengeId);
      else bannerDraft.selectedChallenges.add(challengeId);
      if (state.activeCat === "news") renderEditorPane();
      syncMiniPreview(false);
      setToast(`Wettkampf-Ziel ${bannerDraft.selectedChallenges.has(challengeId) ? "ausgewählt" : "abgewählt"} (${getSelectedBannerTargetCount()} Plätze gesamt)`);
    }

    async function clearBannerSlotInCloud(slotKey) {
      const meta = BANNER_SLOTS.find(s => s.key === slotKey);
      if (!confirm(`Banner auf „${meta ? meta.label : slotKey}“ wirklich entfernen und Platz wieder als LEER markieren?`)) return;
      const cloud = global.FKCloud;
      if (!cloud) { setToast("Cloud nicht verfügbar.", true); return; }
      try {
        if (slotKey === "home_rotator") {
          for (const n of state.news.slice()) {
            await cloud.deleteAppNews(n.id);
          }
          state.news = [];
        } else {
          const patch = Object.assign({}, state.dashboard);
          if (slotKey === "top_hotbar") { patch.topHotbarBannerUrl = ""; patch.topHotbarBannerActive = false; }
          if (slotKey === "login") { patch.loginBannerUrl = ""; patch.loginBannerActive = false; }
          if (slotKey === "startup") { patch.startupBannerUrl = ""; patch.startupBannerActive = false; }
          if (slotKey === "home_hero") { patch.homeHeroBannerUrl = ""; patch.homeHeroBannerActive = false; }
          if (slotKey === "training") { patch.trainingBannerUrl = ""; patch.trainingBannerText = ""; patch.trainingBannerActive = false; }
          patch.contentVersion = Number(patch.contentVersion || 1) + 1;
          state.dashboard = await cloud.saveAppDashboardConfig(patch);
        }
        await logCloudChange("Banner-Studio", "Geleert", meta ? meta.label : slotKey);
        renderCategorySidebar();
        renderEditorPane();
        syncMiniPreview(false);
        setToast(`✓ Platz „${meta ? meta.label : slotKey}“ geleert (jetzt als LEER markiert).`);
      } catch (err) {
        setToast("Fehler beim Leeren: " + (err.message || err), true);
      }
    }

    async function publishBannerDraftToTargets() {
      const cloud = global.FKCloud;
      if (!cloud) { setToast("Cloud nicht verfügbar.", true); return; }
      const totalTargets = getSelectedBannerTargetCount();
      if (totalTargets === 0) {
        setToast("Bitte wähle mindestens einen Platz in der Liste oder direkt in der 1:1 Vorschau aus!", true);
        return;
      }
      const rawUrl = String(bannerDraft.imageUrl || "").trim();
      const needsImage = ["top_hotbar", "login", "startup", "home_hero"].some(k => bannerDraft.selectedSlots.has(k))
        || bannerDraft.selectedCourses.size > 0
        || bannerDraft.selectedChallenges.size > 0;
      if (needsImage && !rawUrl) {
        setToast("Bitte lade zuerst ein Bild / GIF hoch oder trage eine Bild-URL ein.", true);
        return;
      }
      if (bannerDraft.selectedSlots.has("home_rotator") && !String(bannerDraft.title || "").trim()) {
        setToast("Für den Home-Rotator (News) bitte mindestens einen Titel eintragen.", true);
        return;
      }

      const btn = document.getElementById("bsPublishBtn");
      if (btn) { btn.disabled = true; btn.textContent = "Veröffentlicht auf " + totalTargets + " Plätzen…"; }

      try {
        const tools = global.FKContentEditorTools;
        const isGifSrc = !!(tools && typeof tools.isGifUrlOrData === "function" && tools.isGifUrlOrData(rawUrl));

        // Basis-Medium einmalig hochladen; falls ein Bereich einen eigenen statischen Zuschnitt
        // oder Fit-Canvas (z. B. Startup 1080×2400) nutzt, diesen gezielt hochladen.
        // WICHTIG: GIFs werden NIEMALS auf eine statische Canvas eingebettet (Animation bliebe stehen).
        let sharedUrl = rawUrl;
        if (rawUrl && typeof cloud.ensureCompactMediaUrl === "function") {
          sharedUrl = await cloud.ensureCompactMediaUrl(rawUrl, "banners");
        }
        const resolveSlotUrl = async (slotKey, slotCrop) => {
          const custom = bannerDraft.perSlotUrls && bannerDraft.perSlotUrls[slotKey];
          if (custom && custom !== rawUrl) {
            if (typeof cloud.ensureCompactMediaUrl === "function") {
              return await cloud.ensureCompactMediaUrl(custom, "banners");
            }
            return custom;
          }
          // Statisches Bild im Fit-Modus (insb. App-Neustart -> 1080×2400 Canvas mit Hintergrundfarbe einbetten!)
          if (rawUrl && !isGifSrc && slotCrop && slotCrop.fit === "contain" && slotKey === "startup" && tools && typeof tools.composeStaticFitCanvas === "function") {
            const embedded = await tools.composeStaticFitCanvas(rawUrl, slotKey, slotCrop, previewPhoneKey);
            if (embedded && embedded !== rawUrl) {
              if (typeof cloud.ensureCompactMediaUrl === "function") {
                return await cloud.ensureCompactMediaUrl(embedded, "banners");
              }
              return embedded;
            }
          }
          return sharedUrl;
        };

        const publishedLabels = [];

        // 1) Feste App-Slots in admin_config/global_dashboard & app_content
        const dashSlotKeys = ["top_hotbar", "login", "startup", "home_hero", "training"].filter(k => bannerDraft.selectedSlots.has(k));
        if (dashSlotKeys.length > 0) {
          const cfg = Object.assign({}, state.dashboard);
          if (bannerDraft.selectedSlots.has("top_hotbar")) {
            const crop = getEffectiveSlotCrop("top_hotbar", bannerDraft.perSlotCrops.top_hotbar);
            cfg.topHotbarBannerUrl = await resolveSlotUrl("top_hotbar", crop);
            cfg.topHotbarBannerCrop = crop;
            cfg.topHotbarBannerFit = crop.fit;
            cfg.topHotbarBannerBgColor = crop.bgColor;
            cfg.topHotbarBannerActive = bannerDraft.isActive !== false;
            publishedLabels.push("Obere Taskleiste");
          }
          if (bannerDraft.selectedSlots.has("login")) {
            const crop = getEffectiveSlotCrop("login", bannerDraft.perSlotCrops.login);
            cfg.loginBannerUrl = await resolveSlotUrl("login", crop);
            cfg.loginBannerCrop = crop;
            cfg.loginBannerFit = crop.fit;
            cfg.loginBannerBgColor = crop.bgColor;
            cfg.loginBannerActive = bannerDraft.isActive !== false;
            publishedLabels.push("Login-Screen");
          }
          if (bannerDraft.selectedSlots.has("startup")) {
            const crop = getEffectiveSlotCrop("startup", bannerDraft.perSlotCrops.startup);
            cfg.startupBannerUrl = await resolveSlotUrl("startup", crop);
            cfg.startupBannerCrop = crop;
            cfg.startupBannerFit = crop.fit;
            cfg.startupBannerBgColor = crop.bgColor;
            cfg.startupBannerActive = bannerDraft.isActive !== false;
            cfg.startupDurationMs = Math.max(800, Math.min(5000, Math.round(Number(bannerDraft.startupDurationMs || 1500))));
            publishedLabels.push(`App-Neustart (${crop.fit === "contain" ? "Fit" : "Crop"})`);
          }
          if (bannerDraft.selectedSlots.has("home_hero")) {
            const crop = getEffectiveSlotCrop("home_hero", bannerDraft.perSlotCrops.home_hero);
            cfg.homeHeroBannerUrl = await resolveSlotUrl("home_hero", crop);
            cfg.homeHeroBannerCrop = crop;
            cfg.homeHeroBannerFit = crop.fit;
            cfg.homeHeroBannerBgColor = crop.bgColor;
            cfg.homeHeroBannerActive = bannerDraft.isActive !== false;
            publishedLabels.push("Home Hero-Banner");
          }
          if (bannerDraft.selectedSlots.has("training")) {
            const crop = getEffectiveSlotCrop("training", bannerDraft.perSlotCrops.training);
            cfg.trainingBannerUrl = await resolveSlotUrl("training", crop);
            cfg.trainingBannerCrop = crop;
            cfg.trainingBannerFit = crop.fit;
            cfg.trainingBannerBgColor = crop.bgColor;
            cfg.trainingBannerText = String(bannerDraft.trainingText || bannerDraft.title || "").trim();
            cfg.trainingBannerActive = bannerDraft.isActive !== false;
            publishedLabels.push("Training-Bereich");
          }
          cfg.contentVersion = Number(cfg.contentVersion || 1) + 1;
          state.dashboard = await cloud.saveAppDashboardConfig(cfg);
        }

        // 2) Home-Rotator News-Karte (Collection: news)
        if (bannerDraft.selectedSlots.has("home_rotator")) {
          const existingNews = bannerDraft.editingNewsId ? state.news.find(n => n.id === bannerDraft.editingNewsId) : null;
          const themeVal = bannerDraft.theme || "Aktion";
          const savedNews = await cloud.saveAppNews({
            id: existingNews ? existingNews.id : ("news_" + Date.now()),
            title: String(bannerDraft.title || "Neuer Banner").trim(),
            content: String(bannerDraft.content || "").trim(),
            imageUrl: await resolveSlotUrl("home_rotator"),
            bannerCrop: bannerDraft.perSlotCrops.home_rotator || null,
            theme: themeVal,
            bgColor: DASHBOARD_THEMES[themeVal] || "#1A1A1A",
            startTime: fromDateInputVal(bannerDraft.startIso),
            endTime: fromDateInputVal(bannerDraft.endIso),
            isActive: bannerDraft.isActive !== false,
            createdAt: existingNews ? existingNews.createdAt : Date.now()
          });
          const idx = state.news.findIndex(x => x.id === savedNews.id);
          if (idx >= 0) state.news[idx] = savedNews;
          else state.news.unshift(savedNews);
          bannerDraft.editingNewsId = savedNews.id;
          publishedLabels.push("Home-Rotator News");
        }

        // 3) Ausgewählte Kurse (Collection: courses)
        for (const cid of bannerDraft.selectedCourses) {
          const co = state.courses.find(x => (x.id || x.docId) === cid);
          if (!co) continue;
          const slotKey = "course:" + cid;
          const savedCo = await cloud.saveCourseAdmin(Object.assign({}, co, {
            bannerImageUrl: await resolveSlotUrl(slotKey),
            bannerCrop: bannerDraft.perSlotCrops[slotKey] || null
          }));
          const idx = state.courses.findIndex(x => (x.id || x.docId) === (savedCo.id || savedCo.docId));
          if (idx >= 0) state.courses[idx] = savedCo;
          publishedLabels.push("Kurs: " + (co.title || cid));
        }

        // 4) Ausgewählte Wettkämpfe (Collection: challenges)
        for (const chid of bannerDraft.selectedChallenges) {
          const ch = state.challenges.find(x => (x.id || x.docId) === chid);
          if (!ch) continue;
          const slotKey = "challenge:" + chid;
          const savedCh = await cloud.saveChallengeAdmin(Object.assign({}, ch, {
            bannerImageUrl: await resolveSlotUrl(slotKey),
            bannerCrop: bannerDraft.perSlotCrops[slotKey] || null
          }));
          const idx = state.challenges.findIndex(x => (x.id || x.docId) === (savedCh.id || savedCh.docId));
          if (idx >= 0) state.challenges[idx] = savedCh;
          publishedLabels.push("Wettkampf: " + (ch.title || chid));
        }

        await logCloudChange("Banner-Studio", `Live auf ${publishedLabels.length} Platz/Plätzen`, publishedLabels.join(", "));
        renderCategorySidebar();
        renderEditorPane();
        syncMiniPreview(false);
        setToast(`✓ Banner live veröffentlicht auf: ${publishedLabels.join(" · ")}!`);
      } catch (err) {
        setToast("Cloud-Fehler: " + (err.message || err), true);
        if (btn) {
          btn.disabled = false;
          btn.textContent = `Auf ${getSelectedBannerTargetCount()} ausgewählten Plätzen veröffentlichen`;
        }
      }
    }

    function getDisplayMediaSrc(rawUrl) {
      const s = String(rawUrl || "").trim();
      if (!s) return "";
      if (s.startsWith("fkblob://")) {
        return resolvedMediaCache.get(s) || "";
      }
      return s;
    }

    function hydrateCanvasMedia(rootEl) {
      if (!rootEl || !global.FKCloud || typeof global.FKCloud.resolveMediaUrl !== "function") return;
      rootEl.querySelectorAll("img[data-cloud-src]").forEach(imgEl => {
        const raw = imgEl.getAttribute("data-cloud-src") || "";
        if (!raw || !raw.startsWith("fkblob://")) return;
        if (resolvedMediaCache.has(raw)) {
          const cached = resolvedMediaCache.get(raw);
          if (cached && imgEl.getAttribute("src") !== cached) imgEl.src = cached;
          return;
        }
        global.FKCloud.resolveMediaUrl(raw).then(url => {
          if (!url) return;
          resolvedMediaCache.set(raw, url);
          if (imgEl.isConnected) imgEl.src = url;
        }).catch(() => {});
      });
    }

    function getPreviewSpec(sys, webDev, phoneKeyOverride) {
      if (sys === "webapp") {
        return PREVIEW_SPECS["webapp_" + (webDev || "desktop")] || PREVIEW_SPECS.webapp_desktop;
      }
      const pKey = phoneKeyOverride || previewPhoneKey || "6_1";
      const phone = (global.FKContentEditorTools && global.FKContentEditorTools.getPhoneSize)
        ? global.FKContentEditorTools.getPhoneSize(pKey)
        : { key: "6_1", inch: '6.1"', w: 390, h: 844, desc: '6.1" Standard · 390 × 844 dp' };
      return {
        w: phone.w,
        h: phone.h,
        inch: phone.inch,
        label: `Android ${phone.inch}`,
        desc: `Android · ${phone.desc}`,
        isMobileFrame: true,
        isWideGrid: false
      };
    }

    function readVal(id) {
      const el = document.getElementById(id);
      return el ? String(el.value || "").trim() : "";
    }
    function readChecked(id, fallback) {
      const el = document.getElementById(id);
      return el ? !!el.checked : !!fallback;
    }

    let liveWeatherPreviewSample = null;

    function buildModelPreviewCardHtml(model, accentColor, isSelected) {
      const m = model || FALLBACK_DESIGN_MODELS[0];
      const acc = accentColor || "#FF0000";
      const sampleTemp = liveWeatherPreviewSample && liveWeatherPreviewSample.ok ? liveWeatherPreviewSample.tempLabel : "18°C";
      const sampleCond = liveWeatherPreviewSample && liveWeatherPreviewSample.ok ? liveWeatherPreviewSample.condition : "Sonnig · Outdoor & Gym";
      const sampleStudio = liveWeatherPreviewSample && liveWeatherPreviewSample.studio ? liveWeatherPreviewSample.studio : "Bergheim";
      return `
        <button type="button" class="ac-wg-model-card${isSelected ? " is-selected" : ""}" data-select-model="${esc(m.id)}">
          <div class="ac-wg-model-head">
            <strong>${esc(m.name)}</strong>
            <span class="ac-wg-model-badge">${isSelected ? "✓ Aktiv" : esc(m.badge)}</span>
          </div>
          <div class="ac-wg-mini-banner model-${esc(m.id)}" style="--wg-acc:${esc(acc)};">
            ${m.id === "minimal_clean" ? `<span class="ac-wg-accent-strip" style="background:${esc(acc)};"></span>` : ""}
            <div class="ac-wg-mini-top">
              <span class="ac-wg-pill">${esc(sampleStudio)}</span>
              <span class="ac-wg-pill">Wetter-API</span>
            </div>
            <div class="ac-wg-mini-main">
              <div>
                <div class="ac-wg-mini-title">Studio-Wetter</div>
                <div class="ac-wg-mini-sub">${esc(sampleCond)}</div>
              </div>
              <div class="ac-wg-mini-kpi">${esc(sampleTemp)}</div>
            </div>
          </div>
          <small class="ac-wg-model-desc">${esc(m.desc)}</small>
        </button>
      `;
    }

    function readLiveDashboardDraft() {
      const base = state.dashboard || {};
      const out = Object.assign({}, base);
      if (document.getElementById("acDashForm")) {
        Object.assign(out, {
          tipOfTheDayTitle: readVal("acTipTitle") || base.tipOfTheDayTitle || "",
          tipOfTheDayContent: readVal("acTipContent") || base.tipOfTheDayContent || "",
          welcomeSubtext: readVal("acWelcomeSub") || base.welcomeSubtext || "",
          tipOfTheDayBgColor: readVal("acTipColor") || base.tipOfTheDayBgColor || "#2D1E05",
          rotatorIntervalSec: Math.max(3, Math.min(60, Number(readVal("acRotSec") || base.rotatorIntervalSec || 8))),
          homeHeroBannerActive: readChecked("acHomeHeroOn", base.homeHeroBannerActive),
          homeHeroBannerUrl: readVal("acHomeHeroUrl") || base.homeHeroBannerUrl || "",
          trainingBannerActive: readChecked("acTrainBanOn", base.trainingBannerActive),
          trainingBannerUrl: readVal("acTrainBanUrl") || base.trainingBannerUrl || "",
          trainingBannerText: readVal("acTrainBanTxt") || base.trainingBannerText || "",
          topHotbarBannerActive: readChecked("acTopHotbarOn", base.topHotbarBannerActive),
          topHotbarBannerUrl: readVal("acTopHotbarUrl") || base.topHotbarBannerUrl || "",
          loginBannerActive: readChecked("acLoginBanOn", base.loginBannerActive),
          loginBannerUrl: readVal("acLoginBanUrl") || base.loginBannerUrl || "",
          startupBannerActive: readChecked("acStartupBanOn", base.startupBannerActive),
          startupBannerUrl: readVal("acStartupBanUrl") || base.startupBannerUrl || "",
          startupBannerFit: readVal("acStartupFit") || base.startupBannerFit || "contain",
          startupBannerBgColor: readVal("acStartupBg") || base.startupBannerBgColor || "#000000",
          startupDurationMs: Math.max(800, Math.min(5000, Math.round(Number(readVal("acStartupDurMs") || base.startupDurationMs || 1500)))),
          communityNoticeActive: readChecked("acCommOn", base.communityNoticeActive),
          communityNoticeTitle: readVal("acCommTitle") || base.communityNoticeTitle || "",
          communityNoticeText: readVal("acCommTxt") || base.communityNoticeText || "",
          voucherPromoActive: readChecked("acVoucherOn", base.voucherPromoActive),
          voucherPromoTitle: readVal("acVoucherTitle") || base.voucherPromoTitle || "",
          voucherPromoCode: readVal("acVoucherCode") || base.voucherPromoCode || "",
          voucherPromoDesc: readVal("acVoucherDesc") || base.voucherPromoDesc || ""
        });
      }
      if (document.getElementById("acWidgetsForm")) {
        out.bannerWidgetDesignModel = state.dashboard.bannerWidgetDesignModel || "fitness_dark";
        out.bannerWidgetAccentColor = readVal("acWgAccentColor") || state.dashboard.bannerWidgetAccentColor || "#FF0000";
        out.rotatorIntervalSec = Math.max(3, Math.min(60, Number(readVal("acWgRotSec") || base.rotatorIntervalSec || 8)));
        out.widgetApiConfig = getNormalizedApiCfg({
          weatherProvider: readVal("acWgWeatherProvider") || "openweathermap",
          weatherApiKey: readVal("acWgWeatherApiKey"),
          weatherUnits: readVal("acWgWeatherUnits") || "metric",
          weatherFallbackToOpenMeteo: readChecked("acWgWeatherFallback", true),
          customFeedUrl: readVal("acWgCustomFeedUrl"),
          customFeedApiKey: readVal("acWgCustomFeedKey")
        });
        out.bannerWidgets = normalizeWidgetsLocal(state.dashboard.bannerWidgets);
      }
      // Im Banner-Studio Live-Entwurf inkl. individueller Einzelbereich-Skalierung & Fit-Modus sofort spiegeln!
      if (isBannerStudioActive() && bannerDraft.isActive !== false) {
        const draftImg = String(bannerDraft.imageUrl || "").trim();
        const urlFor = k => (bannerDraft.perSlotUrls && bannerDraft.perSlotUrls[k]) || draftImg;
        if (bannerDraft.selectedSlots.has("top_hotbar") && urlFor("top_hotbar")) {
          const c = getEffectiveSlotCrop("top_hotbar", bannerDraft.perSlotCrops.top_hotbar || out.topHotbarBannerCrop, out.topHotbarBannerFit, out.topHotbarBannerBgColor);
          out.topHotbarBannerUrl = urlFor("top_hotbar");
          out.topHotbarBannerCrop = c;
          out.topHotbarBannerFit = c.fit;
          out.topHotbarBannerBgColor = c.bgColor;
          out.topHotbarBannerActive = true;
        }
        if (bannerDraft.selectedSlots.has("login") && urlFor("login")) {
          const c = getEffectiveSlotCrop("login", bannerDraft.perSlotCrops.login || out.loginBannerCrop, out.loginBannerFit, out.loginBannerBgColor);
          out.loginBannerUrl = urlFor("login");
          out.loginBannerCrop = c;
          out.loginBannerFit = c.fit;
          out.loginBannerBgColor = c.bgColor;
          out.loginBannerActive = true;
        }
        if (bannerDraft.selectedSlots.has("startup") && urlFor("startup")) {
          const c = getEffectiveSlotCrop("startup", bannerDraft.perSlotCrops.startup || out.startupBannerCrop, out.startupBannerFit, out.startupBannerBgColor);
          out.startupBannerUrl = urlFor("startup");
          out.startupBannerCrop = c;
          out.startupBannerFit = c.fit;
          out.startupBannerBgColor = c.bgColor;
          out.startupBannerActive = true;
          out.startupDurationMs = Math.max(800, Math.min(5000, Math.round(Number(bannerDraft.startupDurationMs || 1500))));
        }
        if (bannerDraft.selectedSlots.has("home_hero") && urlFor("home_hero")) {
          const c = getEffectiveSlotCrop("home_hero", bannerDraft.perSlotCrops.home_hero || out.homeHeroBannerCrop, out.homeHeroBannerFit, out.homeHeroBannerBgColor);
          out.homeHeroBannerUrl = urlFor("home_hero");
          out.homeHeroBannerCrop = c;
          out.homeHeroBannerFit = c.fit;
          out.homeHeroBannerBgColor = c.bgColor;
          out.homeHeroBannerActive = true;
        }
        if (bannerDraft.selectedSlots.has("training") && (urlFor("training") || bannerDraft.trainingText)) {
          const c = getEffectiveSlotCrop("training", bannerDraft.perSlotCrops.training || out.trainingBannerCrop, out.trainingBannerFit, out.trainingBannerBgColor);
          if (urlFor("training")) out.trainingBannerUrl = urlFor("training");
          out.trainingBannerCrop = c;
          out.trainingBannerFit = c.fit;
          out.trainingBannerBgColor = c.bgColor;
          if (bannerDraft.trainingText) out.trainingBannerText = bannerDraft.trainingText;
          out.trainingBannerActive = true;
        }
      }
      return out;
    }

    // Baut die reinen Banner-Daten (gespeicherte Cloud-Daten + aktueller Live-Entwurf aus dem Formular)
    function collectPreviewBanners(cat) {
      const banners = [];
      const isEditingActiveCat = (cat === state.activeCat);

      if (cat === "news") {
        if (isBannerStudioActive() && bannerDraft.selectedSlots.has("home_rotator")) {
          const t = String(bannerDraft.title || "").trim();
          const c = String(bannerDraft.content || "").trim();
          const img = String(bannerDraft.perSlotUrls.home_rotator || bannerDraft.imageUrl || "").trim();
          const theme = bannerDraft.theme || "Aktion";
          if (t || c || img) {
            banners.push({
              id: bannerDraft.editingNewsId || "__draft__",
              isDraft: true,
              badge: `Entwurf · ${theme}`,
              badgeClass: "is-red",
              bg: DASHBOARD_THEMES[theme] || "#1A1A1A",
              imageUrl: img,
              bannerCrop: bannerDraft.perSlotCrops.home_rotator || null,
              title: t || "Neuer Home-Banner",
              text: c || "Beschreibung erscheint hier…",
              metaLeft: bannerDraft.isActive !== false ? "Aktiv in App" : "Inaktiv",
              facts: [
                "Bereich: Home-Dashboard",
                "Design-Thema: " + theme,
                bannerDraft.startIso ? "Ab: " + bannerDraft.startIso : "Sofort sichtbar",
                bannerDraft.endIso ? "Bis: " + bannerDraft.endIso : "Unbegrenzt"
              ]
            });
          }
        }
        state.news.forEach(n => {
          if (isEditingActiveCat && state.selectedId === n.id && banners.some(b => b.isDraft)) return;
          if (n.isActive === false) return;
          const theme = n.theme || "Gym";
          banners.push({
            id: n.id,
            badge: theme,
            badgeClass: theme === "Aktion" ? "is-red" : "",
            bg: n.bgColor || DASHBOARD_THEMES[theme] || "#1A1A1A",
            imageUrl: n.imageUrl || "",
            bannerCrop: n.bannerCrop || null,
            title: n.title || "News-Banner",
            text: n.content || "",
            metaLeft: n.date || "Aktiv",
            facts: [
              "Collection: news",
              "Theme: " + theme,
              n.startTime ? "Start: " + toDateInputVal(n.startTime) : "Sofort aktiv",
              n.endTime ? "Ende: " + toDateInputVal(n.endTime) : "Kein Enddatum"
            ]
          });
        });
      } else if (cat === "dashboard") {
        const d = readLiveDashboardDraft();
        if (d.tipOfTheDayContent || d.tipOfTheDayTitle) {
          banners.push({
            id: "tip",
            badge: "Home · Studio-Tipp (Cloud)",
            badgeClass: "is-amber",
            bg: d.tipOfTheDayBgColor || "#2D1E05",
            imageUrl: "",
            title: d.tipOfTheDayTitle || "Studio-Tipp",
            text: d.tipOfTheDayContent || "",
            metaLeft: `Rotator: ${d.rotatorIntervalSec || 8}s`,
            facts: ["Bereich: HomeFragment (#cardTip)", "Dokument: admin_config/global_dashboard"]
          });
        }
        if (d.homeHeroBannerActive && d.homeHeroBannerUrl) {
          banners.push({
            id: "hero",
            badge: "Home · Hero-Banner",
            badgeClass: "is-red",
            bg: "#450A0A",
            imageUrl: d.homeHeroBannerUrl,
            title: "Home Hero-Banner",
            text: "Wird als eigene 150dp-Karte (#cardHomeHeroBanner) über dem Dashboard-Rotator angezeigt.",
            metaLeft: "Aktiv",
            facts: ["Position: HomeFragment (#cardHomeHeroBanner)", "Höhe: 150dp · 2dp roter Rahmen"]
          });
        }
        if (d.trainingBannerActive) {
          banners.push({
            id: "tr",
            badge: "Training · Banner",
            badgeClass: "is-green",
            bg: "#052D1E",
            imageUrl: d.trainingBannerUrl || "",
            title: "Training-Banner",
            text: d.trainingBannerText || "Aktionsbanner im Training-Tab",
            metaLeft: "TrainingFragment",
            facts: ["Position: TrainingFragment (#cardTrainingBanner)", "Höhe: 140dp · 2dp roter Rahmen"]
          });
        }
        if (d.communityNoticeActive) {
          banners.push({
            id: "com",
            badge: "Community · Hinweis",
            bg: "#1E052D",
            imageUrl: "",
            title: d.communityNoticeTitle || "Community-Hinweis",
            text: d.communityNoticeText || "",
            metaLeft: "CommunityFragment",
            facts: ["Position: CommunityFragment (#cardCommunityNotice)", "Status: Aktiv"]
          });
        }
        if (d.voucherPromoActive) {
          banners.push({
            id: "vou",
            badge: "Gutschein-Aktion",
            badgeClass: "is-red",
            bg: "#3B0A1A",
            imageUrl: "",
            title: d.voucherPromoTitle || "Gutschein-Aktion",
            text: d.voucherPromoDesc || "",
            metaLeft: d.voucherPromoCode ? `Code: ${d.voucherPromoCode}` : "VoucherActivity",
            facts: ["Position: VoucherActivity (#cardVoucherPromo)", d.voucherPromoCode ? "Code: " + d.voucherPromoCode : "Status: Aktiv"]
          });
        }
      } else if (cat === "courses") {
        if (isEditingActiveCat && document.getElementById("acCourseForm")) {
          const t = readVal("acCoTitle");
          const img = readVal("acCoImgUrl");
          if (t || img) {
            const cDate = readVal("acCoDate") || "Jeden Montag";
            const cTime = readVal("acCoTime") || "18:00 Uhr";
            const cInst = readVal("acCoInst") || "Coach";
            const cDur = readVal("acCoDur") || "60 Min";
            const cStudio = readVal("acCoStudio") || "Alle Studios";
            banners.push({
              id: "__draft__",
              isDraft: true,
              isChallengeCard: true,
              badge: `Entwurf · Kurs`,
              badgeClass: "is-red",
              bg: readVal("acCoColor") || "#4444FF",
              imageUrl: img,
              dateLine: cTime ? `${cDate} · ${cTime}` : cDate,
              title: t || "Neuer Kurs",
              text: readVal("acCoDesc") || `${cInst} · ${cDur} · ${cStudio}`,
              metaLeft: `${cInst} / ${cDur} • ${cStudio}`,
              aboLabel: "Kurs abonnieren",
              facts: [
                "Trainer: " + cInst,
                "Zeit: " + cDate + (cTime ? " · " + cTime : ""),
                "Dauer: " + cDur,
                "Studio: " + cStudio,
                "Plätze: max. " + (readVal("acCoMax") || "20")
              ]
            });
          }
        }
        state.courses.forEach(c => {
          const cid = c.id || c.docId;
          if (isEditingActiveCat && state.selectedId === cid && banners.some(b => b.isDraft)) return;
          if (c.isActive === false) return;
          const cDate = c.date || c.dayOfWeek || "Kursplan";
          const cTime = c.time || "";
          const cInst = c.instructor || c.trainer || "Coach";
          const cDur = c.duration || "60 Min";
          const cStudio = c.studio || "Alle Studios";
          banners.push({
            id: cid,
            isChallengeCard: true,
            badge: cStudio,
            badgeClass: "is-green",
            bg: c.bannerColor || "#4444FF",
            imageUrl: c.bannerImageUrl || c.imageUrl || "",
            bannerCrop: c.bannerCrop || null,
            dateLine: cTime ? `${cDate} · ${cTime}` : cDate,
            title: c.title || "Kurs",
            text: c.description || `${cInst} · ${cDur} · ${cStudio}`,
            metaLeft: `${cInst} / ${cDur} • ${cStudio}`,
            aboLabel: "Kurs abonnieren",
            facts: [
              "Trainer: " + cInst,
              "Termin: " + cDate + (cTime ? " · " + cTime : ""),
              "Dauer: " + cDur,
              "Studio: " + cStudio,
              "Max. Plätze: " + (c.maxParticipants || 20)
            ]
          });
        });
      } else if (cat === "challenges") {
        if (isEditingActiveCat && document.getElementById("acChForm")) {
          const t = readVal("acChTitle");
          const img = readVal("acChImgUrl");
          if (t || img) {
            const chDate = readVal("acChDate") || "Aktuell";
            const chDur = readVal("acChDur") || "4 Wochen";
            const chDiff = readVal("acChDiff") || "Mittel";
            const chStudio = readVal("acChStudio") || "Alle Studios";
            banners.push({
              id: "__draft__",
              isDraft: true,
              isChallengeCard: true,
              badge: `Entwurf · ${chDiff}`,
              badgeClass: "is-red",
              bg: readVal("acChColor") || "#FF4444",
              imageUrl: img,
              dateLine: chDate,
              title: t || "Neuer Wettkampf",
              text: readVal("acChDesc") || "Wettkampf-Beschreibung…",
              metaLeft: `${chDiff} / ${chDur} • ${chStudio}`,
              aboLabel: "Wettkampf beitreten",
              facts: [
                "Kategorie: " + (readVal("acChCat") || "Wettkampf"),
                "Schwierigkeit: " + chDiff,
                "Dauer: " + chDur,
                "Studio: " + chStudio
              ]
            });
          }
        }
        state.challenges.forEach(c => {
          const cid = c.id || c.docId;
          if (isEditingActiveCat && state.selectedId === cid && banners.some(b => b.isDraft)) return;
          if (c.isActive === false) return;
          const chDate = c.date || c.startDate || "Aktuell";
          const chDur = c.duration || "4 Wochen";
          const chDiff = c.difficulty || "Mittel";
          const chStudio = c.studio || "Alle Studios";
          banners.push({
            id: cid,
            isChallengeCard: true,
            badge: chDiff,
            badgeClass: "is-amber",
            bg: c.bannerColor || "#FF4444",
            imageUrl: c.bannerImageUrl || c.imageUrl || "",
            bannerCrop: c.bannerCrop || null,
            dateLine: chDate,
            title: c.title || "Wettkampf",
            text: c.description || "",
            metaLeft: `${chDiff} / ${chDur} • ${chStudio}`,
            aboLabel: "Wettkampf beitreten",
            facts: [
              "Kategorie: " + (c.category || "Wettkampf"),
              "Schwierigkeit: " + chDiff,
              "Dauer: " + chDur,
              "Studio: " + chStudio
            ]
          });
        });
      } else if (cat === "memberships") {
        if (isEditingActiveCat && document.getElementById("acMemForm")) {
          const n = readVal("acMemName");
          if (n) {
            const p = Number(readVal("acMemPrice") || 0);
            const dur = Number(readVal("acMemDur") || 12);
            const promo = readVal("acMemPromo");
            banners.push({
              id: "__draft__",
              isDraft: true,
              badge: promo || "Entwurf · Tarif",
              badgeClass: "is-red",
              bg: "#1A1A1A",
              imageUrl: "",
              title: n,
              priceText: formatEuro(p) + " / Monat",
              priceSub: `${dur} Monate Laufzeit · Startpaket ${formatEuro(readVal("acMemStarter") || 0)}`,
              text: readVal("acMemServices") || "Leistungen des Tarifs…",
              metaLeft: readChecked("acMemActive", true) ? "Aktiv buchbar" : "Inaktiv",
              facts: [
                "Monatspreis: " + formatEuro(p),
                "Laufzeit: " + dur + " Monate",
                "Startpaket: " + formatEuro(readVal("acMemStarter") || 0),
                readVal("acMemDiscM") && Number(readVal("acMemDiscM")) > 0
                  ? `Aktion: ${readVal("acMemDiscM")} Mon. à ${formatEuro(readVal("acMemDiscP") || 0)}`
                  : "Standardtarif"
              ]
            });
          }
        }
        state.memberships.forEach(m => {
          if (isEditingActiveCat && state.selectedId === m.docId && banners.some(b => b.isDraft)) return;
          if (m.isActive === false) return;
          banners.push({
            id: m.docId,
            badge: m.promotionName || m.category || "Mitgliedschaft",
            badgeClass: m.promotionName ? "is-red" : "is-green",
            bg: "#1A1A1A",
            imageUrl: "",
            title: m.name || "Tarif",
            priceText: formatEuro(m.price) + " / Monat",
            priceSub: `${m.minDuration || 12} Monate · Startpaket ${formatEuro(m.starterPackagePrice)}`,
            text: m.services || "",
            metaLeft: m.validUntil ? "Gültig bis " + m.validUntil : "Aktiv buchbar",
            facts: [
              "Monatspreis: " + formatEuro(m.price),
              "Laufzeit: " + (m.minDuration || 12) + " Monate",
              "Startpaket: " + formatEuro(m.starterPackagePrice),
              m.discountedMonthsCount > 0
                ? `Rabatt: ${m.discountedMonthsCount} Mon. à ${formatEuro(m.discountedPrice)}`
                : "Collection: memberships"
            ]
          });
        });
      } else if (cat === "studios") {
        if (isEditingActiveCat && document.getElementById("acStudioForm")) {
          const n = readVal("acStName");
          if (n) {
            const occ = readVal("acStOcc") || "gut besucht";
            banners.push({
              id: "__draft__",
              isDraft: true,
              badge: occ,
              badgeClass: occ === "voll" || occ === "stark besucht" ? "is-red" : (occ === "wenig besucht" ? "is-green" : "is-amber"),
              bg: "#1A1A1A",
              imageUrl: "",
              title: "" + n,
              text: `${readVal("acStAddr") || "Adresse"}\n${readVal("acStHours") || ""}`.trim(),
              metaLeft: readVal("acStPhone") || "Studio-Standort",
              facts: [
                "Auslastung: " + occ,
                "Öffnungszeiten: " + (readVal("acStHours") || "–"),
                "Telefon: " + (readVal("acStPhone") || "–")
              ]
            });
          }
        }
        state.studios.forEach(s => {
          if (isEditingActiveCat && state.selectedId === s.docId && banners.some(b => b.isDraft)) return;
          const occ = s.occupancy || "gut besucht";
          banners.push({
            id: s.docId,
            badge: occ,
            badgeClass: occ === "voll" || occ === "stark besucht" ? "is-red" : (occ === "wenig besucht" ? "is-green" : "is-amber"),
            bg: "#1A1A1A",
            imageUrl: s.bannerImageUrl || "",
            title: "" + (s.name || "Studio"),
            text: `${s.address || ""}\n${s.openingHours || ""}`.trim(),
            metaLeft: s.phone || "Standort",
            facts: [
              "Auslastung: " + occ,
              "Adresse: " + (s.address || "–"),
              "Öffnungszeiten: " + (s.openingHours || "–"),
              "Telefon: " + (s.phone || "–")
            ]
          });
        });
      } else if (cat === "plans") {
        if (isEditingActiveCat && document.getElementById("acPlanForm")) {
          const n = readVal("acPlName");
          if (n) {
            banners.push({
              id: "__draft__",
              isDraft: true,
              badge: `Entwurf · ${readVal("acPlCat") || "Plan"}`,
              badgeClass: "is-red",
              bg: "#1A1A1A",
              imageUrl: "",
              title: "" + n,
              text: readVal("acPlDesc") || "Offizieller Studio-Trainingsplan",
              metaLeft: `${readVal("acPlCreator") || "Studio"} · ${readVal("acPlLoc") || "Alle Studios"}`,
              facts: [
                "Kategorie: " + (readVal("acPlCat") || "Ganzkörper"),
                `Warmup ${readVal("acPlWarm") || 5} Min. / Cooldown ${readVal("acPlCool") || 5} Min.`,
                `Pause Grundüb.: ${readVal("acPlRest") || 120} Sek.`
              ]
            });
          }
        }
        state.plans.forEach(p => {
          if (isEditingActiveCat && state.selectedId === p.docId && banners.some(b => b.isDraft)) return;
          banners.push({
            id: p.docId,
            badge: p.category || "Offizieller Plan",
            badgeClass: "is-green",
            bg: "#1A1A1A",
            imageUrl: "",
            title: "" + (p.name || "Trainingsplan"),
            text: p.description || "Offizieller FitnessKind Studio-Plan",
            metaLeft: `${p.creatorName || "Studio"} · ${p.location || "Alle Studios"}`,
            facts: [
              "Kategorie: " + (p.category || "–"),
              `Warmup: ${p.warmupMinutes || 5} Min.`,
              `Cooldown: ${p.cooldownMinutes || 5} Min.`,
              `Pause: ${p.restBasicSeconds || 120} Sek.`
            ]
          });
        });
      }
      return banners;
    }

    // Baut den Home-Rotator 100% Cloud-gesteuert: aktive Cloud-News + aktivierte Fitness-Banner-Widgets im gewählten Design-Modell
    function buildAndroidHomeRotatorSlides(preferNewsFirst) {
      const d = readLiveDashboardDraft();
      const firstStudio = state.studios[0] || { name: "Bergheim", occupancy: "gut besucht", openingHours: "Mo–So: 06:00 – 23:00", address: "", bannerImageUrl: "" };
      const otherStudio = state.studios[1] || firstStudio;
      const firstCourse = state.courses.find(c => c && c.isActive !== false) || null;
      const apiCfg = getNormalizedApiCfg(d.widgetApiConfig);
      const model = d.bannerWidgetDesignModel || "fitness_dark";
      const globalAccent = d.bannerWidgetAccentColor || "#FF0000";
      const newsSlides = collectPreviewBanners("news");

      const activeWidgets = normalizeWidgetsLocal(d.bannerWidgets).filter(w => w.enabled !== false);
      const widgetSlides = activeWidgets.map(w => {
        const acc = w.accentColor || globalAccent;
        if (w.type === "weather") {
          const wOk = liveWeatherPreviewSample && liveWeatherPreviewSample.ok;
          const kpi = wOk ? liveWeatherPreviewSample.tempLabel : (apiCfg.weatherApiKey ? "Live API" : "Open-Meteo");
          const sub = wOk
            ? `${firstStudio.name}: ${liveWeatherPreviewSample.condition} – ${liveWeatherPreviewSample.fitnessHint}`
            : `${firstStudio.name}: ${w.subtitle || "Wetter & Trainings-Check über Cloud-API"}`;
          return {
            id: w.id,
            pickCat: "widgets",
            isWidget: true,
            widgetType: w.type,
            designModel: model,
            accentColor: acc,
            badge: apiCfg.weatherApiKey ? "Wetter-API" : "Open-Meteo",
            badgeClass: "is-amber",
            bg: "#141418",
            imageUrl: "",
            title: `${w.icon || ""} ${w.title || "Studio-Wetter"}`,
            text: sub,
            kpiValue: kpi,
            kpiSub: firstStudio.name,
            footerLabel: `${w.title || "Studio-Wetter"} · ${firstStudio.name}`,
            facts: [`Design-Modell: ${model}`, `API: ${apiCfg.weatherProvider}`, `Key: ${apiCfg.weatherApiKey ? "Hinterlegt" : "Open-Meteo Fallback"}`]
          };
        }
        if (w.type === "studio_occupancy") {
          const occ = firstStudio.occupancy || "gut besucht";
          return {
            id: w.id,
            pickCat: "widgets",
            isWidget: true,
            widgetType: w.type,
            designModel: model,
            accentColor: acc,
            badge: "Firestore Live",
            badgeClass: occ === "voll" || occ === "stark besucht" ? "is-red" : "is-green",
            bg: "#12261E",
            imageUrl: firstStudio.bannerImageUrl || "",
            title: `${w.icon || ""} ${w.title || "Studio-Auslastung"}`,
            text: `${firstStudio.name}${firstStudio.openingHours ? " · " + firstStudio.openingHours : ""}`,
            kpiValue: occ,
            kpiSub: firstStudio.name,
            footerLabel: `${firstStudio.name} · Auslastung`,
            facts: [`Design-Modell: ${model}`, "Quelle: Firestore studios", `Auslastung: ${occ}`]
          };
        }
        if (w.type === "weekly_training") {
          return {
            id: w.id,
            pickCat: "widgets",
            isWidget: true,
            widgetType: w.type,
            designModel: model,
            accentColor: acc,
            badge: "Profil-Daten",
            bg: "#1B2A4A",
            imageUrl: "",
            title: `${w.icon || ""} ${w.title || "Diese Woche"}`,
            text: w.subtitle || "Deine geplanten Workouts & Check-Ins dieser Woche",
            kpiValue: "Check-Ins",
            kpiSub: "Diese Woche",
            footerLabel: w.title || "Diese Woche",
            facts: [`Design-Modell: ${model}`, "Quelle: Mitglieder-Check-Ins & Trainingskalender"]
          };
        }
        if (w.type === "last_workout") {
          return {
            id: w.id,
            pickCat: "widgets",
            isWidget: true,
            widgetType: w.type,
            designModel: model,
            accentColor: acc,
            badge: "Historie",
            bg: "#261B2E",
            imageUrl: "",
            title: `${w.icon || ""} ${w.title || "Letztes Training"}`,
            text: w.subtitle || "Zuletzt abgeschlossene Trainingseinheit",
            kpiValue: "Letzte Session",
            kpiSub: "Workout-Log",
            footerLabel: w.title || "Letztes Training",
            facts: [`Design-Modell: ${model}`, "Quelle: workout_logs"]
          };
        }
        if (w.type === "next_course") {
          return {
            id: w.id,
            pickCat: "widgets",
            isWidget: true,
            widgetType: w.type,
            designModel: model,
            accentColor: acc,
            badge: "Kursplan",
            badgeClass: "is-green",
            bg: "#1E1630",
            imageUrl: firstCourse ? (firstCourse.bannerImageUrl || "") : "",
            title: `${w.icon || ""} ${firstCourse ? firstCourse.title : (w.title || "Nächster Studio-Kurs")}`,
            text: firstCourse ? `${firstCourse.date || ""} ${firstCourse.time || ""} · ${firstCourse.studio || "Studio"}`.trim() : (w.subtitle || "Aktuelle Studio-Kurse"),
            kpiValue: firstCourse ? (firstCourse.time || "Kurs") : `${state.courses.length} Kurse`,
            kpiSub: firstCourse ? (firstCourse.instructor || "Coach") : "Cloud",
            footerLabel: firstCourse ? firstCourse.title : (w.title || "Kurse"),
            facts: [`Design-Modell: ${model}`, "Quelle: Firestore courses"]
          };
        }
        if (w.type === "discover_studio") {
          return {
            id: w.id,
            pickCat: "widgets",
            isWidget: true,
            widgetType: w.type,
            designModel: model,
            accentColor: acc,
            badge: "Standort",
            bg: "#1F242B",
            imageUrl: otherStudio.bannerImageUrl || "",
            title: `${w.icon || ""} ${w.title || "Studio entdecken"}`,
            text: `${otherStudio.name}${otherStudio.address ? " · " + otherStudio.address : ""}`,
            kpiValue: otherStudio.occupancy || "Offen",
            kpiSub: otherStudio.name,
            footerLabel: otherStudio.name || "Studio",
            facts: [`Design-Modell: ${model}`, "Quelle: Firestore studios"]
          };
        }
        if (w.type === "training_streak") {
          const goal = Math.max(1, Number(w.weeklyGoal || 3));
          return {
            id: w.id,
            pickCat: "widgets",
            isWidget: true,
            widgetType: w.type,
            designModel: model,
            accentColor: acc,
            badge: `Ziel: ${goal}×/Woche`,
            badgeClass: "is-red",
            bg: "#2D1215",
            imageUrl: "",
            title: `${w.icon || ""} ${w.title || "Wochenziel & Streak"}`,
            text: w.subtitle || `Schaffe ${goal} Check-Ins diese Woche`,
            kpiValue: `0 / ${goal}`,
            kpiSub: "Diese Woche",
            footerLabel: w.title || "Wochenziel",
            facts: [`Design-Modell: ${model}`, `Wochenziel: ${goal} Besuche`]
          };
        }
        const tipTxt = String(w.customText || d.tipOfTheDayContent || w.subtitle || "").trim();
        return {
          id: w.id,
          pickCat: "widgets",
          isWidget: true,
          widgetType: w.type,
          designModel: model,
          accentColor: acc,
          badge: "Cloud-Tipp",
          badgeClass: "is-amber",
          bg: d.tipOfTheDayBgColor || "#2D1E05",
          imageUrl: "",
          title: `${w.icon || ""} ${w.title || d.tipOfTheDayTitle || "Studio-Tipp"}`,
          text: tipTxt || "Im WebTool Inhalts-Manager anpassbar",
          kpiValue: "Studio-Info",
          kpiSub: "Cloud",
          footerLabel: w.title || "Studio-Tipp",
          facts: [`Design-Modell: ${model}`, "Quelle: admin_config/global_dashboard"]
        };
      });

      const formattedNews = newsSlides.map(n => Object.assign({}, n, {
        pickCat: "news",
        designModel: model,
        accentColor: globalAccent,
        footerLabel: n.isDraft ? "Live-Entwurf · News" : (n.title || "Studio-News")
      }));

      const combined = preferNewsFirst && formattedNews.length
        ? formattedNews.concat(widgetSlides)
        : widgetSlides.concat(formattedNews);

      if (!combined.length) {
        return [{
          id: "cloud_empty_placeholder",
          pickCat: "widgets",
          isWidget: true,
          designModel: model,
          accentColor: globalAccent,
          badge: "Cloud",
          bg: "#1A1A1A",
          imageUrl: "",
          title: "Keine Cloud-Banner aktiv",
          text: "Aktiviere News oder Banner-Widgets im WebTool Inhalts-Manager.",
          kpiValue: "0 aktiv",
          kpiSub: "Inhalts-Manager",
          footerLabel: "Cloud-Steuerung",
          facts: ["Keine hartcodierten Alt-Newsletter mehr im Code"]
        }];
      }
      return combined;
    }

    // Baut den Payload für die 1:1 WebApp Read-Only Vorschau (inkl. Live-Entwurf aus dem Formular!)
    function buildWebAppPayload(catOverride, shouldNavigate, themeOverride) {
      const cat = catOverride || state.activeCat;
      const newsList = state.news.map(n => Object.assign({}, n));
      const dashObj = readLiveDashboardDraft();
      const coursesList = state.courses.map(c => Object.assign({}, c));
      const challengesList = state.challenges.map(c => Object.assign({}, c));
      let focusTitle = "";

      if (cat === "news" && document.getElementById("acNewsForm")) {
        const t = readVal("acNewsTitle");
        const c = readVal("acNewsContent");
        const img = readVal("acNewsImgUrl");
        if (t || c || img) {
          focusTitle = t || "Neuer Home-Banner";
          const themeVal = readVal("acNewsTheme") || "Gym";
          const draftNews = {
            id: state.selectedId || "__draft__",
            title: focusTitle,
            content: c || "Beschreibung…",
            imageUrl: img,
            theme: themeVal,
            bgColor: DASHBOARD_THEMES[themeVal] || "#1A1A1A",
            isActive: readChecked("acNewsActive", true),
            startTime: 0,
            endTime: 0
          };
          const idx = state.selectedId ? newsList.findIndex(x => x.id === state.selectedId) : -1;
          if (idx >= 0) newsList[idx] = draftNews;
          else newsList.unshift(draftNews);
        }
      } else if (cat === "courses" && document.getElementById("acCourseForm")) {
        const t = readVal("acCoTitle");
        const img = readVal("acCoImgUrl");
        if (t || img) {
          const draftCo = {
            id: state.selectedId || "__draft__",
            title: t || "Neuer Kurs",
            instructor: readVal("acCoInst") || "Coach",
            date: readVal("acCoDate") || "Jeden Montag",
            time: readVal("acCoTime") || "18:00 Uhr",
            duration: readVal("acCoDur") || "60 Min",
            studio: readVal("acCoStudio") || "Alle Studios",
            maxParticipants: Number(readVal("acCoMax") || 20),
            bannerColor: readVal("acCoColor") || "#4444FF",
            bannerImageUrl: img,
            description: readVal("acCoDesc") || ""
          };
          const idx = state.selectedId ? coursesList.findIndex(x => (x.id || x.docId) === state.selectedId) : -1;
          if (idx >= 0) coursesList[idx] = draftCo;
          else coursesList.unshift(draftCo);
        }
      } else if (cat === "challenges" && document.getElementById("acChForm")) {
        const t = readVal("acChTitle");
        const img = readVal("acChImgUrl");
        if (t || img) {
          const draftCh = {
            id: state.selectedId || "__draft__",
            title: t || "Neuer Wettkampf",
            category: readVal("acChCat") || "Wettkampf",
            date: readVal("acChDate") || "Aktuell",
            duration: readVal("acChDur") || "4 Wochen",
            difficulty: readVal("acChDiff") || "Mittel",
            studio: readVal("acChStudio") || "Alle Studios",
            bannerColor: readVal("acChColor") || "#FF4444",
            bannerImageUrl: img,
            description: readVal("acChDesc") || ""
          };
          const idx = state.selectedId ? challengesList.findIndex(x => (x.id || x.docId) === state.selectedId) : -1;
          if (idx >= 0) challengesList[idx] = draftCh;
          else challengesList.unshift(draftCh);
        }
      }

      const mappedCat = (cat === "dashboard" && dashboardFocusScreen && dashboardFocusScreen !== "home")
        ? dashboardFocusScreen
        : cat;

      return {
        type: "fk_android_preview_sync",
        system: "webapp",
        category: mappedCat,
        navigate: shouldNavigate !== false,
        focusNewsTitle: focusTitle,
        theme: themeOverride || (document.body.classList.contains("dark-mode") ? "dark" : "light"),
        data: {
          news: newsList,
          dashboard: dashObj,
          courses: coursesList,
          challenges: challengesList,
          memberships: state.memberships,
          studios: state.studios,
          plans: state.plans
        }
      };
    }

    let androidRotatorIdx = 0;

    function openBannerDetailOverlay(canvasEl, item) {
      if (!canvasEl || !item) return;
      const old = canvasEl.querySelector(".ac-pv-detail-backdrop");
      if (old) old.remove();
      const detail = document.createElement("div");
      detail.className = "ac-pv-detail-backdrop";
      const imgSrc = getDisplayMediaSrc(item.imageUrl);
      detail.innerHTML = `
        <div class="ac-pv-detail-card" role="dialog" aria-label="Geöffneter Banner">
          ${item.imageUrl ? `<img class="ac-pv-detail-img" style="height:180px;border-radius:16px 16px 0 0;" src="${esc(imgSrc)}" data-cloud-src="${esc(item.imageUrl)}" alt="${esc(item.title)}">` : ""}
          <div class="ac-pv-detail-content">
            <div class="ac-pv-detail-head">
              <div>
                <span class="ac-pv-badge ${esc(item.badgeClass || "is-red")}" style="margin-bottom:6px;">${esc(item.badge || "Banner")}</span>
                <h4>${esc(item.title)}</h4>
              </div>
              <button type="button" class="ac-pv-detail-close" aria-label="Banner schließen">×</button>
            </div>
            ${item.aboLabel ? `
              <div class="ac-and-abo-row">
                <span>${esc(item.aboLabel)}</span>
                <span class="ac-and-abo-pill">Abo-Switch · Aktiv</span>
              </div>
            ` : ""}
            ${item.priceText ? `
              <div style="font-size:20px;font-weight:900;color:#FF0000;">${esc(item.priceText)}</div>
              <div style="font-size:12px;opacity:0.75;margin-top:-6px;">${esc(item.priceSub || "")}</div>
            ` : ""}
            ${item.metaLeft && item.isChallengeCard ? `<div style="font-size:12.5px;font-weight:700;opacity:0.85;">${esc(item.metaLeft)}</div>` : ""}
            ${item.text ? `<p class="ac-pv-detail-body">${esc(item.text)}</p>` : ""}
            ${item.facts && item.facts.length ? `
              <div class="ac-pv-detail-facts">
                ${item.facts.map(f => `<span class="ac-pv-detail-fact">${esc(f)}</span>`).join("")}
              </div>
            ` : ""}
            <div class="ac-pv-detail-footer">
              <button type="button" class="onboarding-btn-secondary wt-preview-btn ac-pv-detail-close-btn">Schließen</button>
            </div>
          </div>
        </div>
      `;
      const closeDetail = () => detail.remove();
      detail.addEventListener("click", e => { if (e.target === detail) closeDetail(); });
      detail.querySelector(".ac-pv-detail-close")?.addEventListener("click", closeDetail);
      detail.querySelector(".ac-pv-detail-close-btn")?.addEventListener("click", closeDetail);
      canvasEl.appendChild(detail);
      hydrateCanvasMedia(detail);
    }

    // 1:1 Android FitnessKindV6 Screen-Vorschau (exakt nach FitnessKindV6/README.md:
    // activity_profile.xml + layout_navigation_bar.xml + 4 Haupt-Fragmente + Sub-Screens)
    function renderAndroid1to1Screen(canvasEl, opts) {
      if (!canvasEl) return;
      const requestedCat = (opts && opts.category) || state.activeCat;
      const activeScreen = (opts && opts.screenOverride)
        || (opts && opts.category ? null : androidScreenOverride)
        || ((requestedCat === "dashboard" || requestedCat === "widgets") ? (dashboardFocusScreen || "home") : (requestedCat === "news" ? "home" : requestedCat));

      const isDark = (opts && typeof opts.isDark === "boolean")
        ? opts.isDark
        : document.body.classList.contains("dark-mode");

      const pickActive = !!previewPickMode && !(opts && opts.disablePick);
      canvasEl.classList.toggle("is-dark", isDark);
      canvasEl.classList.toggle("is-pick-mode", pickActive);
      canvasEl.classList.remove("is-wide-grid");

      const activeNav = (activeScreen === "training_home" || activeScreen === "courses" || activeScreen === "challenges" || activeScreen === "plans")
        ? "training"
        : (activeScreen === "community" ? "community" : (activeScreen === "crownbot" ? "crownbot" : "home"));

      const activePhoneKey = (opts && opts.phoneKey) || previewPhoneKey;
      const phoneTools = global.FKContentEditorTools;
      const phoneSpec = (phoneTools && phoneTools.getPhoneSize)
        ? phoneTools.getPhoneSize(activePhoneKey)
        : { inch: '6.1"', w: 390, h: 844 };

      const statusBarHtml = `
        <div class="ac-pv-and-status">
          <span>09:41</span>
          <span>FitnessKindV6 · ${esc(phoneSpec.inch)} (${phoneSpec.w}×${phoneSpec.h} dp)</span>
        </div>
      `;

      const d = readLiveDashboardDraft();
      const bsMode = isBannerStudioActive() && !(opts && opts.disablePick);

      const bsSlotClass = slotKey => {
        if (!bsMode) return "";
        const sel = bannerDraft.selectedSlots.has(slotKey);
        const st = getBannerSlotStatus(slotKey);
        return " ac-and-bs-slot" + (sel ? " is-bs-selected" : (st.status === "empty" ? " is-bs-empty-slot" : ""));
      };
      const bsBadgeHtml = slotKey => {
        if (!bsMode) return "";
        const sel = bannerDraft.selectedSlots.has(slotKey);
        if (sel) return `<span class="ac-and-bs-badge is-selected">✓ Ausgewählt</span>`;
        const st = getBannerSlotStatus(slotKey);
        if (st.status === "empty") return `<span class="ac-and-bs-badge is-empty">LEER · Klick</span>`;
        return `<span class="ac-and-bs-badge is-occupied">Belegt · Klick</span>`;
      };

      const topHotbarActive = !!(d.topHotbarBannerActive && d.topHotbarBannerUrl);
      const topHotbarImgSrc = topHotbarActive ? getDisplayMediaSrc(d.topHotbarBannerUrl) : "";

      const topHotbarHtml = `
        <div class="ac-and-hotbar">
          <span class="ac-and-icon-btn" aria-hidden="true">☰</span>
          <div class="ac-and-tophotbar-banner${bsSlotClass("top_hotbar")}" id="acAndTopHotbarBanner" ${bsMode ? `data-bs-toggle-slot="top_hotbar"` : `data-pick-cat="dashboard" data-pick-focus="home" data-pick-field="acTopHotbarUrl" data-pick-lbl="Obere Taskleiste (Top Hotbar Banner)"`}>
            ${topHotbarActive
              ? `<img src="${esc(topHotbarImgSrc)}" data-cloud-src="${esc(d.topHotbarBannerUrl)}" style="${cropImgStyle(d.topHotbarBannerCrop)}" alt="Top Hotbar Banner">`
              : `<span class="ac-and-tophotbar-placeholder">Top-Hotbar-Banner (44dp · Leer)</span>`}
            ${bsBadgeHtml("top_hotbar")}
          </div>
          <span class="ac-and-icon-btn" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>
          </span>
        </div>
      `;

      const bottomNavHtml = `
        <div class="ac-and-bottomnav">
          <button type="button" class="ac-and-bnav-item${activeNav === "home" ? " is-active" : ""}" data-nav-screen="home">
            <svg viewBox="0 0 24 24"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>
            <span>Home</span>
          </button>
          <button type="button" class="ac-and-bnav-item${activeNav === "training" ? " is-active" : ""}" data-nav-screen="training_home">
            <svg viewBox="0 0 24 24"><path d="M20.57 14.86L22 13.43 20.57 12 17 15.57 8.43 7 12 3.43 10.57 2 9.14 3.43 7.71 2 5.57 4.14 4.14 2.71 2.71 4.14l1.43 1.43L2 7.71l1.43 1.43L2 10.57 3.43 12 7 8.43 15.57 17 12 20.57 13.43 22l1.43-1.43L16.29 22l2.14-2.14 1.43 1.43 1.43-1.43-1.43-1.43L22 16.29z"/></svg>
            <span>Training</span>
          </button>
          <button type="button" class="ac-and-bnav-item${activeNav === "community" ? " is-active" : ""}" data-nav-screen="community">
            <svg viewBox="0 0 24 24"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>
            <span>Community</span>
          </button>
          <button type="button" class="ac-and-bnav-item${activeNav === "crownbot" ? " is-active" : ""}" data-nav-screen="crownbot">
            <svg viewBox="0 0 24 24"><path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5zm14 3c0 .6-.4 1-1 1H6c-.6 0-1-.4-1-1v-1h14v1z"/></svg>
            <span>Crownbot</span>
          </button>
        </div>
      `;

      const wireCommonInteractions = () => {
        hydrateCanvasMedia(canvasEl);

        // 0. Im Banner-Studio-Modus: Direkte Mehrfach-Auswahl der Banner-Plätze direkt in der 1:1 Vorschau!
        if (bsMode) {
          canvasEl.querySelectorAll("[data-bs-toggle-slot]").forEach(el => {
            el.addEventListener("click", ev => {
              if (ev.target && ev.target.closest && ev.target.closest("[data-rot], [data-rot-idx], #acAndStartupReplay")) return;
              ev.preventDefault();
              ev.stopPropagation();
              toggleBannerSlotTarget(el.getAttribute("data-bs-toggle-slot"), false);
            });
          });
          canvasEl.querySelectorAll("[data-bs-toggle-course]").forEach(el => {
            el.addEventListener("click", ev => {
              ev.preventDefault();
              ev.stopPropagation();
              toggleCourseBannerTarget(el.getAttribute("data-bs-toggle-course"));
            });
          });
          canvasEl.querySelectorAll("[data-bs-toggle-challenge]").forEach(el => {
            el.addEventListener("click", ev => {
              ev.preventDefault();
              ev.stopPropagation();
              toggleChallengeBannerTarget(el.getAttribute("data-bs-toggle-challenge"));
            });
          });
        }

        // 1. Navigation innerhalb der mobilen Vorschau (Bottom-Nav & Segmented-Buttons) bleibt IMMER nutzbar
        canvasEl.querySelectorAll("[data-nav-screen]").forEach(btn => {
          btn.addEventListener("click", ev => {
            if (!bsMode && pickActive && btn.hasAttribute("data-pick-cat") && !btn.classList.contains("ac-and-bnav-item") && !btn.closest(".ac-and-seg")) {
              return;
            }
            ev.stopPropagation();
            const targetScreen = btn.getAttribute("data-nav-screen");
            if (!targetScreen) return;
            if (opts && typeof opts.onScreenChange === "function") {
              opts.onScreenChange(targetScreen);
            } else {
              androidScreenOverride = targetScreen;
              renderAndroid1to1Screen(canvasEl, Object.assign({}, opts, { screenOverride: targetScreen }));
              renderPreviewScreenBar();
            }
            if (!bsMode && pickActive && btn.closest(".ac-and-seg") && btn.hasAttribute("data-pick-cat")) {
              jumpToPickedArea(btn.getAttribute("data-pick-cat"), "", btn.getAttribute("data-pick-lbl") || "");
            }
          });
        });

        // 2. 2-Wege-Direkt-Klick auf Inhaltselemente (wenn nicht im Banner-Studio-Multi-Select)
        if (pickActive) {
          canvasEl.querySelectorAll("[data-pick-cat]").forEach(el => {
            if (el.closest(".ac-and-seg") || el.hasAttribute("data-bs-toggle-slot") || el.hasAttribute("data-bs-toggle-course") || el.hasAttribute("data-bs-toggle-challenge")) return;
            if (bsMode && el.hasAttribute("data-nav-screen")) return;
            el.addEventListener("click", ev => {
              if (ev.target && ev.target.closest && ev.target.closest("[data-rot], [data-rot-idx]")) return;
              ev.preventDefault();
              ev.stopPropagation();
              jumpToPickedArea(
                el.getAttribute("data-pick-cat"),
                el.getAttribute("data-pick-id") || "",
                el.getAttribute("data-pick-lbl") || "",
                "",
                el.getAttribute("data-pick-focus") || "",
                el.getAttribute("data-pick-field") || ""
              );
            });
          });
        }
      };

      // ============================================================
      // 0a) LOGIN-SCREEN (1:1 activity_login.xml + #cardLoginBanner 140dp)
      // ============================================================
      if (activeScreen === "login") {
        const loginBanActive = !!(d.loginBannerActive && d.loginBannerUrl);
        const loginImgSrc = loginBanActive ? getDisplayMediaSrc(d.loginBannerUrl) : "";
        canvasEl.innerHTML = `
          ${statusBarHtml}
          <div class="ac-and-hotbar" aria-hidden="true">
            <span class="ac-and-icon-btn">☰</span>
            <span style="font-size:18px;font-weight:800;color:var(--fk-text-primary);">FitnessKind</span>
            <span class="ac-and-icon-btn"></span>
          </div>
          <div class="ac-and-login-wrap">
            <div class="ac-and-login-version">App Version: Beta 6.0</div>
            <div class="ac-and-login-banner${bsSlotClass("login")}" id="acAndLoginBanner" ${bsMode ? `data-bs-toggle-slot="login"` : `data-pick-cat="dashboard" data-pick-focus="login" data-pick-field="acLoginBanUrl" data-pick-lbl="Login-Screen Banner"`}>
              ${loginBanActive
                ? `<img src="${esc(loginImgSrc)}" data-cloud-src="${esc(d.loginBannerUrl)}" style="${cropImgStyle(d.loginBannerCrop)}" alt="Login Screen Banner">`
                : `<span class="ac-and-tophotbar-placeholder">Login-Screen Banner (140dp · Leer)</span>`}
              ${bsBadgeHtml("login")}
            </div>
            <div class="ac-and-login-grid-wrap" aria-hidden="true">
              <div class="ac-and-login-grid">
                <div class="ac-and-login-tile">
                  <svg viewBox="0 0 24 24" width="30" height="30" fill="#FF0000"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>
                  <strong>Anmelden</strong>
                </div>
                <div class="ac-and-login-tile">
                  <svg viewBox="0 0 24 24" width="30" height="30" fill="#888888"><path d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z"/></svg>
                  <strong>Als Gast<br>fortfahren</strong>
                  <small>eingeschränkte Funktionen</small>
                </div>
                <div class="ac-and-login-tile">
                  <svg viewBox="0 0 24 24" width="30" height="30" fill="#888888"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg>
                  <strong>Registrieren</strong>
                  <small>Geeignet für Probetrainings</small>
                </div>
                <div class="ac-and-login-tile">
                  <svg viewBox="0 0 24 24" width="30" height="30" fill="#888888"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>
                  <strong>Mitglied werden</strong>
                  <small>Werde jetzt Teil der King Family</small>
                </div>
              </div>
              <div class="ac-and-login-giveaway">
                <span style="font-size:22px;"></span>
                <span>GEWINNSPIEL</span>
              </div>
            </div>
            <div class="ac-and-login-bottom" aria-hidden="true">Hilfe &amp; Informationen</div>
          </div>
          ${bottomNavHtml}
        `;
        wireCommonInteractions();
        canvasEl.querySelector("#acAndLoginBanner")?.addEventListener((pickActive || bsMode) ? "dblclick" : "click", () => {
          openBannerDetailOverlay(canvasEl, {
            badge: "Login-Screen Banner",
            badgeClass: "is-red",
            imageUrl: d.loginBannerUrl,
            title: "Login-Screen Banner (#cardLoginBanner)",
            text: "Wird in LoginActivity (140dp Höhe, 16dp Radius, 2dp roter Rand) direkt unter der App-Version-Pille angezeigt.",
            facts: ["Feld: loginBannerUrl", "Aktiv: " + (d.loginBannerActive ? "Ja" : "Nein")]
          });
        });
        return;
      }

      // ============================================================
      // 0b) APP-NEUSTART / STARTUP-EFFEKT (1:1 activity_main.xml #startupRoot · ~9:19.5 Handy-Vollbild)
      // ============================================================
      if (activeScreen === "startup") {
        const stActive = !!(d.startupBannerActive && d.startupBannerUrl);
        const stImgSrc = stActive ? getDisplayMediaSrc(d.startupBannerUrl) : "";
        const durMs = Math.max(800, Math.min(5000, Math.round(Number(d.startupDurationMs || 1500))));
        const effStartupCrop = getEffectiveSlotCrop("startup", d.startupBannerCrop, d.startupBannerFit, d.startupBannerBgColor);
        const stBg = effStartupCrop.bgColor || "#000000";
        const stModeLabel = effStartupCrop.fit === "contain" ? "Ganz zeigen (Fit)" : "Füllen (Crop)";
        canvasEl.innerHTML = `
          ${statusBarHtml}
          <div class="ac-and-startup-root${bsSlotClass("startup")}" id="acAndStartupRoot" style="background:${esc(stBg)};" ${bsMode ? `data-bs-toggle-slot="startup"` : `data-pick-cat="dashboard" data-pick-focus="startup" data-pick-field="acStartupBanUrl" data-pick-lbl="App-Neustart / Startup-Banner"`}>
            ${stActive
              ? `<img class="ac-and-startup-img" id="acAndStartupImg" src="${esc(stImgSrc)}" data-cloud-src="${esc(d.startupBannerUrl)}" style="${cropImgStyle(effStartupCrop)}" alt="App Startup Banner">`
              : `<div class="ac-and-startup-empty"><strong>App-Neustart / Startup-Effekt (Leer)</strong><br>Handy-Vollbild (~9:19.5) auf ${esc(stBg)} · Standard: Ganz zeigen (Fit).<br>Klicke hier, um diesen Platz auszuwählen!</div>`}
            <div class="ac-and-startup-safezone" aria-hidden="true"><span>Safe-Zone · Handy-Vollbild (~9:19.5) · ${esc(stModeLabel)}</span></div>
            ${bsBadgeHtml("startup")}
            <div class="ac-and-startup-hud">
              <span>Startup · ${durMs} ms · ${esc(stModeLabel)}</span>
              <button type="button" class="ac-and-startup-replay" id="acAndStartupReplay">▶ Replay</button>
            </div>
          </div>
          ${bottomNavHtml}
        `;
        wireCommonInteractions();
        canvasEl.querySelector("#acAndStartupReplay")?.addEventListener("click", ev => {
          ev.stopPropagation();
          const img = canvasEl.querySelector("#acAndStartupImg");
          if (img) {
            img.style.animation = "none";
            void img.offsetWidth;
            img.style.animation = "fkStartupFadeIn 300ms ease-out forwards";
          }
        });
        return;
      }

      // ============================================================
      // 1) FRAGMENT 0: HOME (1:1 activity_profile.xml + fragment_home.xml)
      // ============================================================
      if (activeScreen === "home") {
        const slides = buildAndroidHomeRotatorSlides(requestedCat === "news");
        if (androidRotatorIdx >= slides.length || androidRotatorIdx < 0) androidRotatorIdx = 0;
        const activeSlide = slides[androidRotatorIdx];
        const slideImgSrc = getDisplayMediaSrc(activeSlide.imageUrl);
        const heroActive = !!(d.homeHeroBannerActive && d.homeHeroBannerUrl);
        const heroImgSrc = heroActive ? getDisplayMediaSrc(d.homeHeroBannerUrl) : "";
        const rotSec = Math.max(3, Math.min(60, Number(d.rotatorIntervalSec || 8)));

        canvasEl.innerHTML = `
          ${statusBarHtml}
          ${topHotbarHtml}
          <div class="ac-and-home-fixed">
            <div class="ac-and-greeting-row">
              <div class="ac-and-greeting">Guten Tag, Sportler</div>
              <span class="ac-and-verified" title="Verifiziert">✓</span>
            </div>
            <span class="ac-and-member-pill" data-pick-cat="memberships" data-pick-lbl="Preise & Verträge">MITGLIED</span>
            <div class="ac-and-avatar-stage">
              <div class="ac-and-avatar-circle">
                <svg viewBox="0 0 24 24" width="60" height="60" fill="currentColor"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>
              </div>
              <span class="ac-and-bitme-btn" title="BitMe 3D">
                <svg viewBox="0 0 24 24"><path d="M7.52 21.48A10.487 10.487 0 0 1 1.55 13H.05C.56 19.16 5.71 24 12 24l.66-.03-3.81-3.81-1.33 1.32zm.89-6.52c-.19 0-.37-.03-.52-.08a1.07 1.07 0 0 1-.4-.24c-.11-.1-.2-.22-.26-.37-.06-.14-.09-.3-.09-.47h-1.3c0 .36.07.68.21.95.14.27.33.5.56.69.24.18.51.32.82.41.3.1.62.15.96.15.37 0 .72-.05 1.03-.15.32-.1.6-.25.83-.44s.42-.43.55-.72c.13-.29.2-.61.2-.97 0-.19-.02-.38-.07-.56a1.67 1.67 0 0 0-.23-.51c-.1-.16-.24-.3-.4-.43-.17-.13-.37-.23-.61-.31.2-.09.37-.2.52-.33.15-.13.27-.27.37-.42.1-.15.17-.3.22-.46.05-.16.07-.32.07-.48 0-.36-.06-.68-.18-.96a1.93 1.93 0 0 0-.51-.69 2.38 2.38 0 0 0-.79-.42c-.3-.1-.64-.14-1.01-.14-.32 0-.62.05-.91.15s-.55.23-.78.41c-.23.18-.41.4-.55.66-.13.26-.2.55-.2.88h1.3c0-.17.03-.32.09-.45s.14-.25.24-.35c.1-.1.22-.18.35-.23.14-.05.29-.08.45-.08.35 0 .62.09.82.28.2.19.3.45.3.78 0 .34-.1.61-.31.81-.2.2-.5.3-.88.3h-.74v1.04h.74c.43 0 .76.1.99.31.23.21.35.51.35.91 0 .37-.11.66-.32.87-.21.21-.51.32-.91.32zM12 0l-.66.03 3.81 3.81 1.33-1.33c3.27 1.55 5.61 4.72 5.96 8.48h1.5C23.44 4.84 18.29 0 12 0z"/></svg>
              </span>
            </div>
            <div class="ac-and-home-row">
              <div class="ac-and-home-left-col">
                <div class="ac-and-quick-icons">
                  <span class="ac-and-checkin-btn" title="Check-In">
                    <svg viewBox="0 0 24 24"><path d="M3 11h8V3H3v8zm2-6h4v4H5V5zm8-2v8h8V3h-8zm6 6h-4V5h4v4zM3 21h8v-8H3v8zm2-6h4v4H5v-4zm13 2h-2v2h2v2h-4v-4h2v-2h-2v-2h4v4zm2-4h-2v2h2v-2zm0 6h-2v2h2v-2z"/></svg>
                  </span>
                  <span class="ac-and-notif-btn" title="Benachrichtigungen">
                    <svg viewBox="0 0 24 24"><path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.89 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"/></svg>
                  </span>
                </div>
                <div class="ac-and-since-card" data-pick-cat="memberships" data-pick-lbl="Preise & Verträge">
                  <span style="opacity:0.7;font-size:11px;">Mitglied seit:</span>
                  <strong>12.12.2026</strong>
                </div>
              </div>
              <div class="ac-and-btn-stack">
                <div class="ac-and-std-btn" data-pick-cat="challenges" data-pick-lbl="Wettkämpfe & Challenges">Steckbrief</div>
                <div class="ac-and-std-btn" data-nav-screen="studios" data-pick-cat="studios" data-pick-lbl="Studios & Auslastung">Studios</div>
              </div>
            </div>
          </div>
          <div class="ac-pv-body" style="padding:16px;">
            ${heroActive ? `
              <div class="ac-and-hero-banner${bsSlotClass("home_hero")}" id="acAndHeroBanner" ${bsMode ? `data-bs-toggle-slot="home_hero"` : `data-pick-cat="dashboard" data-pick-focus="home" data-pick-field="acHomeHeroUrl" data-pick-lbl="Home Hero-Banner"`}>
                <img src="${esc(heroImgSrc)}" data-cloud-src="${esc(d.homeHeroBannerUrl)}" style="${cropImgStyle(d.homeHeroBannerCrop)}" alt="Home Hero Banner">
                <span class="ac-and-hero-pill">Cloud Hero-Banner · 150dp</span>
                ${bsBadgeHtml("home_hero")}
              </div>
            ` : (bsMode ? `
              <div class="ac-and-empty-hero-placeholder${bsSlotClass("home_hero")}" id="acAndHeroBanner" data-bs-toggle-slot="home_hero">
                <strong>Home Hero-Banner (150dp)</strong>
                <span style="font-size:11px;">${bannerDraft.selectedSlots.has("home_hero") ? "✓ Ausgewählt – lade links ein Bild/GIF hoch" : "LEER · Anklicken zum Platzieren"}</span>
                ${bsBadgeHtml("home_hero")}
              </div>
            ` : "")}
            <div class="ac-and-cardtip model-${esc(activeSlide.designModel || d.bannerWidgetDesignModel || "fitness_dark")}${bsSlotClass("home_rotator")}" id="acAndCardTip" ${bsMode ? `data-bs-toggle-slot="home_rotator"` : `data-pick-cat="${esc(activeSlide.pickCat || "news")}" data-pick-id="${esc(activeSlide.id || "")}" data-pick-focus="home" data-pick-field="${activeSlide.pickCat === "dashboard" ? "acTipTitle" : (activeSlide.pickCat === "widgets" ? "acWgAccentColor" : "acNewsTitle")}" data-pick-lbl="${activeSlide.pickCat === "widgets" ? "Banner-Widgets & APIs" : (activeSlide.pickCat === "dashboard" ? "Tipp & In-App-Banner" : "Home-Banner & News")}"`} style="--wg-acc:${esc(activeSlide.accentColor || d.bannerWidgetAccentColor || "#FF0000")};background:${esc(activeSlide.bg || "#1A1A1A")};">
              ${activeSlide.imageUrl ? `<img class="ac-and-cardtip-bg" src="${esc(slideImgSrc)}" data-cloud-src="${esc(activeSlide.imageUrl)}" style="${cropImgStyle(activeSlide.bannerCrop)}" alt="${esc(activeSlide.title)}">` : ""}
              <div class="ac-and-cardtip-scrim"></div>
              ${(activeSlide.designModel || d.bannerWidgetDesignModel) === "minimal_clean" ? `<span class="ac-and-wg-strip" style="background:${esc(activeSlide.accentColor || d.bannerWidgetAccentColor || "#FF0000")};"></span>` : ""}
              ${bsBadgeHtml("home_rotator")}
              <div class="ac-and-cardtip-body ${activeSlide.isWidget && activeSlide.kpiValue ? "has-kpi" : ""}">
                <div class="ac-and-cardtip-main">
                  ${activeSlide.badge ? `<span class="ac-and-wg-chip">${esc(activeSlide.badge)}</span>` : ""}
                  <h4 class="ac-and-cardtip-title">${esc(activeSlide.title)}</h4>
                  <p class="ac-and-cardtip-text">${esc(activeSlide.text || "")}</p>
                </div>
                ${activeSlide.isWidget && activeSlide.kpiValue ? `
                  <div class="ac-and-wg-kpi-box">
                    <strong>${esc(activeSlide.kpiValue)}</strong>
                    <small>${esc(activeSlide.kpiSub || "")}</small>
                  </div>
                ` : ""}
              </div>
              <div class="ac-and-cardtip-footer">
                <button type="button" class="ac-and-rot-btn" data-rot="-1" aria-label="Vorheriger Banner">‹</button>
                <span class="ac-and-cardtip-footer-label">${esc(activeSlide.footerLabel || activeSlide.title)}</span>
                <button type="button" class="ac-and-rot-btn" data-rot="1" aria-label="Nächster Banner">›</button>
              </div>
            </div>
            <div class="ac-and-progress-bar" title="Rotator-Fortschritt (${rotSec} Sek.)">
              <div class="ac-and-progress-fill" style="--fk-rot-dur:${rotSec}s;"></div>
            </div>
            <div class="ac-and-rot-meta">
              <div class="ac-and-rot-dots">
                ${slides.map((_, i) => `<span class="${i === androidRotatorIdx ? "active" : ""}" data-rot-idx="${i}"></span>`).join("")}
              </div>
              <span>${androidRotatorIdx + 1}/${slides.length} · ${rotSec}s</span>
            </div>
          </div>
          ${bottomNavHtml}
        `;

        wireCommonInteractions();

        // Rotator-Pfeile & -Dots funktionieren in JEDEM Modus (auch bei aktivem 2-Wege-Klick!)
        canvasEl.querySelectorAll("[data-rot-idx]").forEach(dot => {
          dot.addEventListener("click", ev => {
            ev.stopPropagation();
            androidRotatorIdx = Number(dot.getAttribute("data-rot-idx")) || 0;
            renderAndroid1to1Screen(canvasEl, opts);
          });
        });

        canvasEl.querySelectorAll("[data-rot]").forEach(rotBtn => {
          rotBtn.addEventListener("click", ev => {
            ev.stopPropagation();
            const dir = Number(rotBtn.getAttribute("data-rot")) || 1;
            androidRotatorIdx = (androidRotatorIdx + dir + slides.length) % slides.length;
            renderAndroid1to1Screen(canvasEl, opts);
          });
        });

        const openHeroDetail = () => openBannerDetailOverlay(canvasEl, {
          badge: "Home Hero-Banner",
          badgeClass: "is-red",
          imageUrl: d.homeHeroBannerUrl,
          title: "Home Hero-Banner",
          text: "Aktiv in HomeFragment (#cardHomeHeroBanner, 150dp Höhe, 2dp roter Rahmen).",
          facts: ["Dokument: admin_config/global_dashboard", "homeHeroBannerActive: true"]
        });
        canvasEl.querySelector("#acAndHeroBanner")?.addEventListener((pickActive || bsMode) ? "dblclick" : "click", openHeroDetail);

        canvasEl.querySelector("#acAndCardTip")?.addEventListener((pickActive || bsMode) ? "dblclick" : "click", ev => {
          if (ev.target && ev.target.closest && ev.target.closest("[data-rot]")) return;
          openBannerDetailOverlay(canvasEl, activeSlide);
        });
        return;
      }

      // ============================================================
      // 2) FRAGMENT 1: TRAINING (1:1 fragment_training.xml)
      // ============================================================
      if (activeScreen === "training_home") {
        const trActive = !!(d.trainingBannerActive && (d.trainingBannerUrl || d.trainingBannerText));
        const trImgSrc = d.trainingBannerUrl ? getDisplayMediaSrc(d.trainingBannerUrl) : "";
        canvasEl.innerHTML = `
          ${statusBarHtml}
          ${topHotbarHtml}
          <h3 class="ac-and-frag-title">Dein Training</h3>
          <div class="ac-pv-body" style="padding:16px;">
            ${trActive ? `
              <div class="ac-and-training-banner${bsSlotClass("training")}" id="acAndTrainBan" ${bsMode ? `data-bs-toggle-slot="training"` : `data-pick-cat="dashboard" data-pick-focus="training_home" data-pick-field="acTrainBanTxt" data-pick-lbl="Training-Banner"`}>
                ${d.trainingBannerUrl ? `<img src="${esc(trImgSrc)}" data-cloud-src="${esc(d.trainingBannerUrl)}" style="${cropImgStyle(d.trainingBannerCrop)}" alt="Training Banner">` : ""}
                ${d.trainingBannerText ? `<div class="ac-and-training-banner-txt">${esc(d.trainingBannerText)}</div>` : ""}
                ${bsBadgeHtml("training")}
              </div>
            ` : (bsMode ? `
              <div class="ac-and-empty-train-placeholder${bsSlotClass("training")}" id="acAndTrainBan" data-bs-toggle-slot="training">
                <strong>Training-Bereich Banner (140dp)</strong>
                <span style="font-size:11px;">${bannerDraft.selectedSlots.has("training") ? "✓ Ausgewählt – lade links ein Bild/GIF hoch" : "LEER · Anklicken zum Platzieren"}</span>
                ${bsBadgeHtml("training")}
              </div>
            ` : "")}
            <div class="ac-and-tile-grid">
              <button type="button" class="ac-and-tile" data-nav-screen="plans" data-pick-cat="plans" data-pick-lbl="Trainingspläne">
                <svg viewBox="0 0 24 24"><path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z"/></svg>
                <span class="ac-and-tile-lbl">Trainingspläne</span>
              </button>
              <button type="button" class="ac-and-tile" data-nav-screen="courses" data-pick-cat="courses" data-pick-lbl="Wettkämpfe & Kurse">
                <svg viewBox="0 0 24 24"><path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>
                <span class="ac-and-tile-lbl">Wettkämpfe<br>und Kurse</span>
              </button>
              <button type="button" class="ac-and-tile" data-pick-cat="plans" data-pick-lbl="Workout-Historie">
                <svg viewBox="0 0 24 24"><path d="M13 3a9 9 0 0 0-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0 0 13 21a9 9 0 0 0 0-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z"/></svg>
                <span class="ac-and-tile-lbl">Historie</span>
              </button>
              <button type="button" class="ac-and-tile" data-pick-cat="dashboard" data-pick-lbl="Vitalwerte">
                <svg viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                <span class="ac-and-tile-lbl">Vitalwerte</span>
              </button>
            </div>
          </div>
          ${bottomNavHtml}
        `;
        wireCommonInteractions();
        if (!pickActive) {
          canvasEl.querySelector("#acAndTrainBan")?.addEventListener("click", () => {
            openBannerDetailOverlay(canvasEl, {
              badge: "Training-Banner",
              badgeClass: "is-green",
              imageUrl: d.trainingBannerUrl,
              title: "Training-Banner",
              text: d.trainingBannerText || "Aktiver Banner in TrainingFragment (#cardTrainingBanner, 140dp Höhe).",
              facts: ["Dokument: admin_config/global_dashboard", "trainingBannerActive: true"]
            });
          });
        }
        return;
      }

      // ============================================================
      // 3) FRAGMENT 2: COMMUNITY (1:1 fragment_community.xml)
      // ============================================================
      if (activeScreen === "community") {
        const comActive = !!(d.communityNoticeActive && (d.communityNoticeTitle || d.communityNoticeText));
        canvasEl.innerHTML = `
          ${statusBarHtml}
          ${topHotbarHtml}
          <h3 class="ac-and-frag-title">Community</h3>
          <div class="ac-pv-body" style="padding:16px;">
            ${comActive ? `
              <div class="ac-and-comm-notice" id="acAndCommNotice" data-pick-cat="dashboard" data-pick-focus="community" data-pick-field="acCommTitle" data-pick-lbl="Community-Hinweis">
                <h4>${esc(d.communityNoticeTitle || "Community-Hinweis")}</h4>
                ${d.communityNoticeText ? `<p>${esc(d.communityNoticeText)}</p>` : ""}
              </div>
            ` : ""}
            <div class="ac-and-search-bar" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>
              <span>Nutzer suchen...</span>
            </div>
            <div class="ac-and-tile-grid">
              <div class="ac-and-tile" data-pick-cat="dashboard" data-pick-lbl="Community">
                <span class="ac-and-tile-badge">2</span>
                <svg viewBox="0 0 24 24"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>
                <span class="ac-and-tile-lbl">Freunde</span>
              </div>
              <div class="ac-and-tile" data-pick-cat="dashboard" data-pick-lbl="Community">
                <span class="ac-and-tile-badge">1</span>
                <svg viewBox="0 0 24 24"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/></svg>
                <span class="ac-and-tile-lbl">Nachrichten</span>
              </div>
              <div class="ac-and-tile" data-nav-screen="studios" data-pick-cat="studios" data-pick-lbl="Studios & Karte">
                <svg viewBox="0 0 24 24"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 0 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>
                <span class="ac-and-tile-lbl">Community Map</span>
              </div>
              <div class="ac-and-tile" data-pick-cat="dashboard" data-pick-lbl="Experience">
                <svg viewBox="0 0 24 24"><path d="M4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm16-4H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-8 12.5v-9l6 4.5-6 4.5z"/></svg>
                <span class="ac-and-tile-lbl">Experience</span>
              </div>
            </div>
          </div>
          ${bottomNavHtml}
        `;
        wireCommonInteractions();
        if (!pickActive) {
          canvasEl.querySelector("#acAndCommNotice")?.addEventListener("click", () => {
            openBannerDetailOverlay(canvasEl, {
              badge: "Community-Hinweis",
              badgeClass: "is-red",
              title: d.communityNoticeTitle || "Community-Hinweis",
              text: d.communityNoticeText || "",
              facts: ["Position: CommunityFragment (#cardCommunityNotice)", "communityNoticeActive: true"]
            });
          });
        }
        return;
      }

      // ============================================================
      // 4) FRAGMENT 3: KI-COACH „CROWNBOT“ (1:1 fragment_ki_coach.xml)
      // ============================================================
      if (activeScreen === "crownbot") {
        canvasEl.innerHTML = `
          ${statusBarHtml}
          ${topHotbarHtml}
          <div class="ac-and-ki-wrap">
            <div class="ac-and-ki-header">
              <div class="ac-and-ki-pill">Modell: Gemini 2.0 Flash</div>
              <span class="ac-and-ki-del" aria-hidden="true"></span>
            </div>
            <div class="ac-and-ki-welcome">
              <h3>Hallo Sportler! Ich bin dein Crownbot.</h3>
              <h4>Womit fangen wir an?</h4>
              <div class="ac-and-ki-chip">Trainingsplan erstellen</div>
              <div class="ac-and-ki-chip">Ziele setzen</div>
              <div class="ac-and-ki-chip">Hilf mir, effizienter zu sein</div>
              <div class="ac-and-ki-chip">Etwas schreiben</div>
              <div class="ac-and-ki-chip">Gib mir Ernährungs-Tipps</div>
            </div>
            <div class="ac-and-ki-input-area" aria-hidden="true">
              <span class="ac-and-ki-circle">+</span>
              <div class="ac-and-ki-field">Nachricht senden...</div>
              <span class="ac-and-ki-circle"></span>
            </div>
          </div>
          ${bottomNavHtml}
        `;
        wireCommonInteractions();
        return;
      }

      // ============================================================
      // 5) VOUCHER ACTIVITY (1:1 activity_voucher.xml)
      // ============================================================
      if (activeScreen === "voucher") {
        const vouActive = !!(d.voucherPromoActive && (d.voucherPromoTitle || d.voucherPromoCode || d.voucherPromoDesc));
        canvasEl.innerHTML = `
          ${statusBarHtml}
          <div class="ac-and-subbar is-voucher" aria-hidden="true">
            <span class="ac-and-icon-btn">←</span>
            <span class="ac-and-subbar-title">Meine Gutscheine</span>
            <span style="width:48px;"></span>
          </div>
          <div class="ac-and-voucher-tabs" aria-hidden="true">
            <div class="ac-and-voucher-tab is-active">Gültig</div>
            <div class="ac-and-voucher-tab">Abgelaufen</div>
          </div>
          <div class="ac-pv-body" style="padding:0 0 16px;">
            ${vouActive ? `
              <div class="ac-and-voucher-promo" id="acAndVoucherPromo" data-pick-cat="dashboard" data-pick-focus="voucher" data-pick-field="acVoucherTitle" data-pick-lbl="Gutschein-Aktion">
                <h4>${esc(d.voucherPromoTitle || "Gutschein-Aktion")}</h4>
                ${d.voucherPromoCode ? `<span class="ac-and-voucher-code">${esc(d.voucherPromoCode)}</span>` : ""}
                ${d.voucherPromoDesc ? `<p>${esc(d.voucherPromoDesc)}</p>` : ""}
              </div>
            ` : `<div class="ac-pv-empty" style="margin:16px;">Gutschein-Aktion aktuell deaktiviert.<br>Aktiviere sie links unter „Tipp & In-App-Banner“.</div>`}
          </div>
          ${bottomNavHtml}
        `;
        wireCommonInteractions();
        if (!pickActive) {
          canvasEl.querySelector("#acAndVoucherPromo")?.addEventListener("click", () => {
            openBannerDetailOverlay(canvasEl, {
              badge: "Gutschein-Aktion",
              badgeClass: "is-red",
              title: d.voucherPromoTitle || "Gutschein-Aktion",
              text: d.voucherPromoDesc || "",
              facts: [
                d.voucherPromoCode ? "Code: " + d.voucherPromoCode : "Ohne Code",
                "Position: VoucherActivity (#cardVoucherPromo)"
              ]
            });
          });
        }
        return;
      }

      // ============================================================
      // 6) SUB-SCREENS: KURSE / WETTKÄMPFE / VERTRÄGE / STUDIOS / PLÄNE
      // ============================================================
      const banners = collectPreviewBanners(activeScreen);
      let subHeader = "";
      if (activeScreen === "courses" || activeScreen === "challenges") {
        subHeader = `
          <div class="ac-and-subbar" aria-hidden="true">
            <span class="ac-and-icon-btn">←</span>
            <span class="ac-and-subbar-title">Wettkämpfe &amp; Kurse</span>
            <span style="width:48px;"></span>
          </div>
          <div class="ac-and-seg">
            <button type="button" class="${activeScreen === "courses" ? "is-active" : ""}" data-nav-screen="courses" data-pick-cat="courses" data-pick-lbl="Kurse & Kurs-Banner">Kurse</button>
            <button type="button" class="${activeScreen === "challenges" ? "is-active" : ""}" data-nav-screen="challenges" data-pick-cat="challenges" data-pick-lbl="Wettkämpfe & Challenges">Wettkämpfe</button>
          </div>
        `;
      } else if (activeScreen === "memberships") {
        subHeader = `
          <div class="ac-and-subbar" aria-hidden="true">
            <span class="ac-and-icon-btn">☰</span>
            <span class="ac-and-subbar-title">Mitglied werden</span>
            <span class="ac-and-subbar-right">Abbrechen</span>
          </div>
        `;
      } else if (activeScreen === "studios") {
        subHeader = `
          <div class="ac-and-subbar" aria-hidden="true">
            <span class="ac-and-icon-btn">←</span>
            <span class="ac-and-subbar-title">Studios</span>
            <span style="width:48px;"></span>
          </div>
        `;
      } else {
        subHeader = `
          <div class="ac-and-subbar" aria-hidden="true">
            <span class="ac-and-icon-btn">←</span>
            <span class="ac-and-subbar-title">Trainingspläne</span>
            <span style="width:48px;"></span>
          </div>
        `;
      }

      const cardsHtml = banners.length
        ? `<div class="ac-pv-grid">
            ${banners.map((b, idx) => {
              const imgSrc = getDisplayMediaSrc(b.imageUrl);
              // 1:1 item_challenge_banner.xml für Kurse & Wettkämpfe (160dp, 3dp #FF0000, 40dp #99000000 Bar)
              if (activeScreen === "courses" || activeScreen === "challenges") {
                const isCourse = activeScreen === "courses";
                const slotGroup = isCourse ? "courses" : "challenges";
                const isSelExtra = bsMode && (isCourse ? bannerDraft.selectedCourses.has(b.id) : bannerDraft.selectedChallenges.has(b.id));
                const effImg = (isSelExtra && (bannerDraft.perSlotUrls[slotGroup] || bannerDraft.imageUrl)) ? (bannerDraft.perSlotUrls[slotGroup] || bannerDraft.imageUrl) : b.imageUrl;
                const effCrop = (isSelExtra && bannerDraft.perSlotCrops[slotGroup]) ? bannerDraft.perSlotCrops[slotGroup] : b.bannerCrop;
                const effImgSrc = getDisplayMediaSrc(effImg);
                const extraAttr = bsMode
                  ? (isCourse ? `data-bs-toggle-course="${esc(b.id || "")}"` : `data-bs-toggle-challenge="${esc(b.id || "")}"`)
                  : `data-pick-cat="${esc(activeScreen)}" data-pick-id="${esc(b.id || "")}" data-pick-lbl="${esc(b.title || "")}"`;
                const extraBadge = bsMode
                  ? (isSelExtra
                      ? `<span class="ac-and-bs-badge is-selected">✓ Ausgewählt</span>`
                      : (!effImg ? `<span class="ac-and-bs-badge is-empty">LEER · Klick</span>` : `<span class="ac-and-bs-badge is-occupied">Belegt · Klick</span>`))
                  : "";
                return `
                  <button type="button" class="ac-and-ch-card${b.isDraft ? " is-draft" : ""}${bsMode ? " ac-and-bs-slot" + (isSelExtra ? " is-bs-selected" : (!effImg ? " is-bs-empty-slot" : "")) : ""}" data-pv-open-idx="${idx}" ${extraAttr} style="background:${esc(b.bg || "#4444FF")};">
                    ${effImg ? `<img class="ac-and-ch-img" src="${esc(effImgSrc)}" data-cloud-src="${esc(effImg)}" style="${cropImgStyle(effCrop)}" alt="${esc(b.title)}">` : ""}
                    ${b.isDraft ? `<span class="ac-and-ch-draft-tag">Entwurf</span>` : ""}
                    ${extraBadge}
                    <div class="ac-and-ch-bar">
                      <svg viewBox="0 0 24 24"><path d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20a2 2 0 0 0 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V9h14v11z"/></svg>
                      <span>${esc(b.dateLine || "Aktuell")}</span>
                      <span class="ac-and-ch-sep"></span>
                      <span class="ac-and-ch-theme">${esc(b.title)}</span>
                    </div>
                  </button>
                `;
              }
              return `
                <button type="button" class="ac-pv-banner-card${b.isDraft ? " is-draft" : ""}" data-pv-open-idx="${idx}" data-pick-cat="${esc(activeScreen)}" data-pick-id="${esc(b.id || "")}" data-pick-lbl="${esc(b.title || "")}" style="background:${esc(b.bg || "#1A1A1A")};">
                  ${b.imageUrl ? `<div class="ac-pv-banner-media"><img src="${esc(imgSrc)}" data-cloud-src="${esc(b.imageUrl)}" alt="${esc(b.title)}"></div>` : ""}
                  <div class="ac-pv-banner-body">
                    <div class="ac-pv-banner-top-row">
                      <span class="ac-pv-badge ${esc(b.badgeClass || "")}">${esc(b.badge || "Banner")}</span>
                      ${b.isDraft ? `<span class="ac-pv-badge is-red">Live-Entwurf</span>` : ""}
                    </div>
                    <h4 class="ac-pv-banner-title">${esc(b.title)}</h4>
                    ${b.priceText ? `
                      <div class="ac-pv-price-row">
                        <span class="ac-pv-price-main">${esc(b.priceText)}</span>
                        <span class="ac-pv-price-sub">${esc(b.priceSub || "")}</span>
                      </div>
                    ` : ""}
                    ${b.text ? `<p class="ac-pv-banner-text">${esc(b.text)}</p>` : ""}
                    <div class="ac-pv-banner-meta">
                      <span>${esc(b.metaLeft || "")}</span>
                      <span class="ac-pv-open-cta">${pickActive ? "Im Editor wählen" : "Details ↗"}</span>
                    </div>
                  </div>
                </button>
              `;
            }).join("")}
          </div>`
        : `<div class="ac-pv-empty">Noch kein aktiver Eintrag in dieser Kategorie.</div>`;

      canvasEl.innerHTML = `
        ${statusBarHtml}
        ${subHeader}
        <div class="ac-pv-body">
          ${cardsHtml}
        </div>
        ${activeScreen === "memberships" ? "" : bottomNavHtml}
      `;

      wireCommonInteractions();

      canvasEl.querySelectorAll("[data-pv-open-idx]").forEach(btn => {
        btn.addEventListener(pickActive ? "dblclick" : "click", () => {
          const item = banners[Number(btn.getAttribute("data-pv-open-idx"))];
          openBannerDetailOverlay(canvasEl, item);
        });
      });
    }

    // Skaliert das Vorschau-System exakt passend in die verfügbare Anzeigefläche
    function fitPreviewElement(outerStageEl, bezelEl, targetEl, sys, webDev, phoneKey) {
      if (!outerStageEl || !bezelEl || !targetEl) return;
      const spec = getPreviewSpec(sys || previewSystem, webDev || previewWebDevice, phoneKey || previewPhoneKey);
      const stRect = outerStageEl.getBoundingClientRect();
      const availW = Math.max(150, Math.floor(stRect.width) - 20);
      const availH = Math.max(180, Math.floor(stRect.height) - 20);
      const scale = Math.min(availW / spec.w, availH / spec.h);
      const boxW = Math.max(120, Math.floor(spec.w * scale));
      const boxH = Math.max(100, Math.floor(spec.h * scale));

      bezelEl.classList.toggle("is-webapp", !spec.isMobileFrame);
      bezelEl.style.width = boxW + "px";
      bezelEl.style.height = boxH + "px";
      bezelEl.style.minHeight = "0";

      targetEl.style.width = spec.w + "px";
      targetEl.style.height = spec.h + "px";
      targetEl.style.transformOrigin = "top left";
      targetEl.style.transform = `scale(${scale})`;
    }

    let miniWebAppReady = false;

    function renderInchSelectorBar() {
      const bar = document.getElementById("acInchBar");
      const webSysBtn = document.querySelector('#acMiniSysSwitch [data-sys="webapp"]');
      const andSysBtn = document.querySelector('#acMiniSysSwitch [data-sys="android"]');
      const webDevRow = document.getElementById("acMiniWebDevRow");
      const appOnly = isSelectionAppOnly();

      if (webSysBtn) {
        webSysBtn.disabled = appOnly;
        webSysBtn.classList.toggle("is-disabled", appOnly);
        webSysBtn.title = appOnly
          ? "Reiner App-Banner – Skalierung für Desktop/Web nicht möglich"
          : "WebApp-Vorschau öffnen";
      }
      if (appOnly && previewSystem === "webapp") {
        previewSystem = "android";
        if (webSysBtn) webSysBtn.classList.remove("active");
        if (andSysBtn) andSysBtn.classList.add("active");
      }
      if (webDevRow) {
        webDevRow.style.display = previewSystem === "webapp" ? "flex" : "none";
      }

      const titleEl = document.getElementById("acPreviewTitle");
      if (titleEl) {
        const spec = getPreviewSpec(previewSystem, previewWebDevice, previewPhoneKey);
        titleEl.textContent = `1:1 Vorschau · ${spec.label}`;
      }

      if (!bar) return;
      if (previewSystem !== "android") {
        bar.style.display = "none";
        return;
      }
      bar.style.display = "flex";
      const tools = global.FKContentEditorTools;
      const phones = (tools && tools.PHONE_SIZES) ? tools.PHONE_SIZES : [
        { key: "5_4", inch: '5.4"', name: "Kompakt", w: 360, h: 780 },
        { key: "6_1", inch: '6.1"', name: "Standard", w: 390, h: 844 },
        { key: "6_4", inch: '6.4"', name: "Mittel", w: 412, h: 915 },
        { key: "6_7", inch: '6.7"', name: "Groß", w: 430, h: 932 },
        { key: "6_9", inch: '6.9"', name: "Ultra", w: 440, h: 956 }
      ];
      bar.innerHTML = phones.map(p => `
        <button type="button" class="ac-inch-pill${previewPhoneKey === p.key ? " is-active" : ""}" data-phone-inch="${p.key}" title="${esc(p.name)} · ${p.w}×${p.h} dp">${esc(p.inch)}</button>
      `).join("") + (appOnly
        ? `<span class="ac-inch-lock-hint" title="Reiner App-Banner (Top Hotbar / Login / App-Start) – Desktop/Web nicht verfügbar">Nur App</span>`
        : "");

      bar.querySelectorAll("[data-phone-inch]").forEach(btn => {
        btn.addEventListener("click", () => {
          previewPhoneKey = btn.getAttribute("data-phone-inch") || "6_1";
          syncMiniPreview(false);
        });
      });
    }

    function renderPreviewScreenBar() {
      const bar = document.getElementById("acPreviewScreenBar");
      if (!bar) return;
      const screens = [
        { key: "home", label: "Home", slots: ["top_hotbar", "home_hero", "home_rotator"] },
        { key: "training_home", label: "Training", slots: ["training"] },
        { key: "login", label: "Login", slots: ["login"] },
        { key: "startup", label: "App-Start", slots: ["startup"] },
        { key: "courses", label: "Kurse", slots: [] },
        { key: "challenges", label: "Wettkämpfe", slots: [] }
      ];
      const curScr = androidScreenOverride || (state.activeCat === "dashboard" ? (dashboardFocusScreen || "home") : (state.activeCat === "news" ? "home" : state.activeCat));
      bar.innerHTML = screens.map(s => {
        const hasSel = s.slots.some(k => bannerDraft.selectedSlots.has(k))
          || (s.key === "courses" && bannerDraft.selectedCourses.size > 0)
          || (s.key === "challenges" && bannerDraft.selectedChallenges.size > 0);
        const hasEmpty = s.slots.some(k => getBannerSlotStatus(k).status === "empty")
          || (s.key === "courses" && state.courses.some(c => c && c.isActive !== false && !String(c.bannerImageUrl || c.imageUrl || "").trim()))
          || (s.key === "challenges" && state.challenges.some(c => c && c.isActive !== false && !String(c.bannerImageUrl || c.imageUrl || "").trim()));
        const dot = hasSel
          ? `<span class="ac-pv-screen-dot is-sel" title="Ziel ausgewählt"></span>`
          : (hasEmpty ? `<span class="ac-pv-screen-dot" title="Leerer Banner-Platz vorhanden"></span>` : "");
        return `<button type="button" class="ac-pv-screen-pill${curScr === s.key ? " is-active" : ""}" data-pv-scr="${s.key}">${dot}${esc(s.label)}</button>`;
      }).join("");
      bar.querySelectorAll("[data-pv-scr]").forEach(btn => {
        btn.addEventListener("click", () => {
          androidScreenOverride = btn.getAttribute("data-pv-scr");
          syncMiniPreview(false);
        });
      });
    }

    function syncMiniPreview(shouldNavigate) {
      const miniCanvas = document.getElementById("acLivePreviewCanvas");
      const miniWebFrame = document.getElementById("acLiveWebAppFrame");
      const outerStage = document.getElementById("acPhoneStage");
      const miniBezel = document.getElementById("acPhoneBezel");

      if (shouldNavigate) {
        androidScreenOverride = null;
      }

      renderInchSelectorBar();
      renderPreviewScreenBar();

      if (previewSystem === "android") {
        if (miniCanvas) miniCanvas.style.display = "flex";
        if (miniWebFrame) miniWebFrame.style.display = "none";
        if (miniCanvas) {
          renderAndroid1to1Screen(miniCanvas, {
            category: state.activeCat,
            screenOverride: androidScreenOverride,
            phoneKey: previewPhoneKey
          });
          fitPreviewElement(outerStage, miniBezel, miniCanvas, "android", previewWebDevice, previewPhoneKey);
        }
      } else {
        if (miniCanvas) miniCanvas.style.display = "none";
        if (miniWebFrame) {
          miniWebFrame.style.display = "block";
          if (!miniWebFrame.getAttribute("src")) {
            miniWebFrame.setAttribute("src", `webapp.html?androidPreview=1&readonly=1&v=${Date.now()}`);
          }
          fitPreviewElement(outerStage, miniBezel, miniWebFrame, "webapp", previewWebDevice);
          if (miniWebFrame.contentWindow && miniWebAppReady) {
            const webCat = androidScreenOverride || state.activeCat;
            miniWebFrame.contentWindow.postMessage(buildWebAppPayload(webCat, shouldNavigate || !!androidScreenOverride), "*");
            miniWebFrame.contentWindow.postMessage({ type: "fk_preview_pick_mode", active: previewPickMode }, "*");
          }
        }
      }
      if (typeof expandedRenderer === "function") {
        expandedRenderer(shouldNavigate);
      }
    }

    function flashEditorCard() {
      const card = document.querySelector("#acEditorPane .ac-form-card, #acEditorPane .ac-batch-list");
      if (!card) return;
      card.classList.remove("ac-flash-target");
      void card.offsetWidth;
      card.classList.add("ac-flash-target");
      card.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    // 2-Wege-Ziel-Sprung aus der Live-Vorschau direkt ins passende Editor-Element
    function jumpToPickedArea(catKey, itemId, label, itemTitle, focusDashScreen, focusFieldId) {
      if (!catKey || !CATEGORIES.some(c => c.key === catKey)) return;
      state.activeCat = catKey;
      multiEditMode = false;
      if (catKey === "dashboard" && focusDashScreen) {
        dashboardFocusScreen = focusDashScreen;
      }
      updateQuickBarStates();

      // Konkreten Eintrag auswählen, falls angeklickt
      let pickedId = null;
      if (itemId && itemId !== "__draft__" && itemId !== "tip_fallback" && itemId !== "tip" && itemId !== "week" && itemId !== "occ" && itemId !== "lastw" && itemId !== "discover") {
        pickedId = itemId;
      } else if (itemTitle) {
        const lower = String(itemTitle).toLowerCase();
        if (catKey === "news") {
          const hit = state.news.find(n => (n.title || "").toLowerCase() === lower);
          if (hit) pickedId = hit.id;
        }
      }
      state.selectedId = pickedId;
      renderCategorySidebar();
      renderEditorPane();
      syncMiniPreview(true);
      flashEditorCard();

      if (focusFieldId) {
        const fEl = document.getElementById(focusFieldId);
        if (fEl) {
          fEl.scrollIntoView({ behavior: "smooth", block: "center" });
          try { fEl.focus({ preventScroll: true }); } catch (_) {}
        }
      }

      const catMeta = CATEGORIES.find(c => c.key === catKey);
      setToast(`Direkt ausgewählt: ${label || (catMeta ? catMeta.label : catKey)} (Doppelklick in Vorschau = Detailansicht)`);
    }

    function updateQuickBarStates() {
      const bMulti = document.getElementById("acQuickMultiBtn");
      const bAi = document.getElementById("acQuickAiBtn");
      const bPick = document.getElementById("acQuickPickBtn");
      const bPickMini = document.getElementById("acPreviewPickBtn");
      if (bMulti) {
        bMulti.classList.toggle("is-active", multiEditMode);
        bMulti.disabled = state.activeCat === "dashboard" || state.activeCat === "widgets";
      }
      if (bAi) bAi.classList.toggle("is-active", aiModeOpen);
      if (bPick) {
        bPick.classList.toggle("is-active", previewPickMode);
        bPick.textContent = previewPickMode ? "2-Wege-Klick: AN" : "2-Wege-Klick: AUS";
      }
      if (bPickMini) bPickMini.classList.toggle("is-active", previewPickMode);
    }

    function openQuickBannerScaler() {
      if (!global.FKContentEditorTools) return;
      // Im Banner-Studio immer die Einzelbereich-Skalierung mit allen ausgewählten Plätzen öffnen
      if (isBannerStudioActive()) {
        openBannerStudioScaler();
        return;
      }
      const candidates = [
        { id: "acNewsImgUrl", img: "acNewsImgPrev", label: "Home-Banner", slotKey: "home_rotator", appOnly: false },
        { id: "acTopHotbarUrl", img: "acTopHotbarPrev", label: "Top-Hotbar-Banner", slotKey: "top_hotbar", appOnly: true },
        { id: "acLoginBanUrl", img: "acLoginBanPrev", label: "Login-Screen Banner", slotKey: "login", appOnly: true },
        { id: "acStartupBanUrl", img: "acStartupBanPrev", label: "App-Neustart / Startup-Banner", slotKey: "startup", appOnly: true },
        { id: "acHomeHeroUrl", img: "acHomeHeroPrev", label: "Home Hero-Banner", slotKey: "home_hero", appOnly: false },
        { id: "acTrainBanUrl", img: "acTrainBanPrev", label: "Training-Banner", slotKey: "training", appOnly: false },
        { id: "acCoImgUrl", img: "acCoImgPrev", label: "Kurs-Banner", slotKey: "courses", appOnly: false },
        { id: "acChImgUrl", img: "acChImgPrev", label: "Wettkampf-Banner", slotKey: "challenges", appOnly: false }
      ];
      let target = candidates.find(c => !!document.getElementById(c.id));
      if (!target) {
        state.activeCat = "news";
        multiEditMode = false;
        renderCategorySidebar();
        renderEditorPane();
        updateQuickBarStates();
        openBannerStudioScaler();
        return;
      }
      const urlInput = document.getElementById(target.id);
      const prevImg = document.getElementById(target.img);
      global.FKContentEditorTools.openBannerCropperModal({
        imageUrl: urlInput ? urlInput.value.trim() : "",
        title: target.label,
        slotKey: target.slotKey,
        appOnly: target.appOnly,
        phoneKey: previewPhoneKey,
        preset: (previewSystem === "webapp" && !target.appOnly) ? "webapp" : "android",
        onApply: croppedUrl => {
          if (urlInput) {
            urlInput.value = croppedUrl;
            urlInput.dispatchEvent(new Event("input", { bubbles: true }));
          }
          if (prevImg) { prevImg.src = croppedUrl; prevImg.style.display = "block"; }
          syncMiniPreview(false);
          setToast("✓ Banner perfekt zugeschnitten & skaliert – jetzt in Cloud speichern!");
        }
      });
    }

    function applySingleAiItemToEditor(cat, item) {
      if (!item) return;
      state.activeCat = cat;
      state.selectedId = null;
      multiEditMode = false;
      renderCategorySidebar();
      renderEditorPane();
      updateQuickBarStates();

      const setV = (id, v) => {
        const el = document.getElementById(id);
        if (el && v !== undefined && v !== null) {
          el.value = String(v);
          el.classList.add("ac-ai-filled");
        }
      };
      const setC = (id, v) => {
        const el = document.getElementById(id);
        if (el && typeof v === "boolean") el.checked = v;
      };

      if (cat === "news") {
        setV("acNewsTitle", item.title || "");
        setV("acNewsTheme", item.theme || "Aktion");
        setV("acNewsContent", item.content || "");
        if (item.startIso) setV("acNewsStart", item.startIso);
        if (item.endIso) setV("acNewsEnd", item.endIso);
        setC("acNewsActive", item.isActive !== false);
        if (aiFlyerDataUrl) {
          setV("acNewsImg", aiFlyerDataUrl);
          const pi = document.getElementById("acNewsImgPrev");
          if (pi) { pi.src = aiFlyerDataUrl; pi.style.display = "block"; }
        }
      } else if (cat === "memberships") {
        setV("acMemName", item.name || "");
        setV("acMemPromo", item.promotionName || "");
        setV("acMemPrice", item.price != null ? item.price : 29.9);
        setV("acMemStarter", item.starterPackagePrice != null ? item.starterPackagePrice : 19);
        setV("acMemDur", item.minDuration != null ? item.minDuration : 12);
        setV("acMemDiscM", item.discountedMonthsCount != null ? item.discountedMonthsCount : 0);
        setV("acMemDiscP", item.discountedPrice != null ? item.discountedPrice : 0);
        setV("acMemFrom", item.validFrom || "");
        setV("acMemUntil", item.validUntil || "");
        setV("acMemServices", item.services || "");
        setC("acMemActive", item.isActive !== false);
      } else if (cat === "courses") {
        setV("acCoTitle", item.title || "");
        setV("acCoDay", item.dayOfWeek || "Montag");
        setV("acCoTime", item.time || "18:00");
        setV("acCoTrainer", item.trainer || "");
        setV("acCoStudio", item.studio || "Bergheim");
        setV("acCoMax", item.maxParticipants != null ? item.maxParticipants : 20);
        setV("acCoDesc", item.description || "");
        if (aiFlyerDataUrl) setV("acCoImg", aiFlyerDataUrl);
      } else if (cat === "challenges") {
        setV("acChTitle", item.title || "");
        setV("acChDiff", item.difficulty || "Mittel");
        setV("acChStart", item.startDate || "");
        setV("acChEnd", item.endDate || "");
        setV("acChReward", item.reward || "");
        setV("acChDesc", item.description || "");
        if (aiFlyerDataUrl) setV("acChImg", aiFlyerDataUrl);
      } else if (cat === "studios") {
        setV("acStName", item.name || "");
        setV("acStOcc", item.occupancy || "gut besucht");
        setV("acStAddr", item.address || "");
        setV("acStPhone", item.phone || "");
        setV("acStHours", item.openingHours || "Mo–So: 06:00 – 23:00");
      } else if (cat === "plans") {
        setV("acPlName", item.name || "");
        setV("acPlCat", item.category || "Ganzkörper");
        setV("acPlCreator", item.creatorName || "FitnessKind Studio");
        setV("acPlLoc", item.location || "Alle Studios");
        setV("acPlWarm", item.warmupMinutes != null ? item.warmupMinutes : 5);
        setV("acPlCool", item.cooldownMinutes != null ? item.cooldownMinutes : 5);
        setV("acPlRest", item.restBasicSeconds != null ? item.restBasicSeconds : 120);
        setV("acPlDesc", item.description || "");
        setV("acPlEx", item.exercisesJson || "[]");
      } else if (cat === "dashboard") {
        setV("acTipTitle", item.tipOfTheDayTitle || "");
        setV("acTipContent", item.tipOfTheDayContent || "");
      }

      androidRotatorIdx = 0;
      syncMiniPreview(true);
      flashEditorCard();
      setToast("KI hat alle erkannten Werte sauber ins Formular eingetragen – prüfen & in Cloud speichern!");
    }

    function renderAiModePanel() {
      const host = document.getElementById("acAiPanelHost");
      if (!host) return;
      if (!aiModeOpen) {
        host.style.display = "none";
        host.innerHTML = "";
        return;
      }
      host.style.display = "block";
      const hasGeminiKey = !!(localStorage.getItem("fk_wb_ai_key") || "").trim();
      const catOpts = `<option value="auto">Automatisch erkennen (empfohlen)</option>` +
        CATEGORIES.map(c => `<option value="${c.key}">${esc(c.label)}</option>`).join("");

      host.innerHTML = `
        <div class="ac-ai-panel">
          <div class="ac-ai-head">
            <div>
              <strong>KI-Modus – Inhalte analysieren &amp; Werte automatisch eintragen</strong>
              <small>Text, Flyer-Infos, Preislisten oder Kurspläne einfügen – die KI erkennt Bereich, Preise, Zeiten, Daten &amp; Übungen automatisch (${hasGeminiKey ? "Google Gemini + Smart-Engine" : "Sofort-Analyse aktiv · Gemini optional"}).</small>
            </div>
            <button type="button" class="wb-mini-btn" id="acCloseAiBtn" aria-label="KI-Modus schließen">×</button>
          </div>

          <div class="ac-ai-examples">
            <span>Schnell-Test:</span>
            <button type="button" class="ac-mini-pill-btn" data-ai-demo="pricing">Preis-Aktion</button>
            <button type="button" class="ac-mini-pill-btn" data-ai-demo="courses">3 Kurse gleichzeitig</button>
            <button type="button" class="ac-mini-pill-btn" data-ai-demo="banner">Home-Banner</button>
            <button type="button" class="ac-mini-pill-btn" data-ai-demo="plan">Trainingsplan</button>
          </div>

          <textarea id="acAiInput" rows="4" class="ac-ai-textarea" placeholder="Füge hier beliebigen Text ein – z. B.:&#10;Sommer-Tarif All-In: 34,90 € / Monat, 12 Monate Laufzeit, Startpaket 19,00 €, 2 Monate gratis! Gültig 01.06.2026 bis 31.08.2026.&#10;- Alle Studios inklusive&#10;- Getränke-Flatrate &amp; Kurse"></textarea>

          <div class="ac-ai-controls">
            <select id="acAiTargetCat">${catOpts}</select>
            <label class="ac-mini-pill-btn" style="cursor:pointer;">
              Flyer / Bild anhängen
              <input type="file" id="acAiFileInput" accept="image/*" style="display:none;">
            </label>
            <span id="acAiFileBadge" class="ac-empty-hint" style="margin:0;">${aiFlyerDataUrl ? "✓ Bild angehängt" : ""}</span>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acAiRunBtn" style="margin-left:auto;">Analysieren &amp; Werte erkennen</button>
          </div>

          <div id="acAiResultBox"></div>
        </div>
      `;

      const demos = {
        pricing: "Neujahrs-Tarif Premium All-In\nAktion: Neujahrs-Deal 2027\nMonatspreis: 34,90 € / Monat\nLaufzeit: 12 Monate, Startpaket: 19,00 €\n2 Monate gratis am Start! Gültig 01.01.2027 bis 31.01.2027\n- 24/7 Zugang zu allen FitnessKind Studios\n- Alle Live-Kurse inklusive\n- Mineralgetränke-Flatrate & Wellness",
        courses: "HIIT Power | Montag 18:00 - 19:00 | Trainer: Marc | Studio Bergheim | max. 20 Plätze\nRückenfit & Mobility | Dienstag 17:30 - 18:30 | Trainer: Anna | Studio Bergheim | max. 16 Plätze\nIndoor Cycling | Donnerstag 19:00 - 20:00 | Trainer: Kevin | Studio Euskirchen | max. 24 Plätze",
        banner: "Sommer-Aktion: Freunde werben & 1 Monat gratis!\nBring jetzt deinen Trainingspartner mit ins Studio. Für jedes neue Mitglied bekommst du einen kompletten Trainingsmonat geschenkt. Gültig ab 01.06.2026 bis 31.08.2026.",
        plan: "Ganzkörper Kraft Einsteiger\nWarmup 8 Minuten, Cooldown 5 Minuten, Pause 90 Sekunden\nBankdrücken 4x10\nKniebeugen 4x10\nLatzug breit 3x12\nSchulterdrücken 3x12\nPlank 3x60"
      };

      document.getElementById("acCloseAiBtn")?.addEventListener("click", () => {
        aiModeOpen = false;
        updateQuickBarStates();
        renderAiModePanel();
      });

      host.querySelectorAll("[data-ai-demo]").forEach(btn => {
        btn.addEventListener("click", () => {
          const inp = document.getElementById("acAiInput");
          if (inp) inp.value = demos[btn.getAttribute("data-ai-demo")] || "";
        });
      });

      document.getElementById("acAiFileInput")?.addEventListener("change", async e => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        try {
          aiFlyerDataUrl = await readAndOptimizeBannerFile(f);
          const b = document.getElementById("acAiFileBadge");
          if (b) b.textContent = `✓ ${f.name} bereit`;
        } catch (err) {
          setToast(err.message || "Bildfehler", true);
        }
      });

      function renderResultBox() {
        const box = document.getElementById("acAiResultBox");
        if (!box || !lastAiResult) return;
        const catMeta = CATEGORIES.find(c => c.key === lastAiResult.category) || CATEGORIES[0];
        const items = lastAiResult.items || [];
        const first = items[0] || {};
        const chips = Object.keys(first)
          .filter(k => first[k] !== "" && first[k] !== null && first[k] !== undefined && k !== "isActive")
          .slice(0, 10)
          .map(k => `<span class="ac-ai-chip"><strong>${esc(k)}:</strong> ${esc(String(first[k]).slice(0, 60))}</span>`)
          .join("");

        box.innerHTML = `
          <div class="ac-ai-result">
            <div class="ac-ai-res-head">
              <span><strong>Erkannt (${esc(lastAiResult.source)}):</strong> ${catMeta.icon} <b>${esc(catMeta.label)}</b> · ${items.length} ${items.length === 1 ? "Eintrag" : "Einträge"}</span>
              <div class="ac-ai-res-btns">
                <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acAiApplySingleBtn">✓ Werte ins Formular eintragen</button>
                ${items.length > 1 && lastAiResult.category !== "dashboard" ? `<button type="button" class="onboarding-btn-secondary wt-preview-btn" id="acAiApplyBatchBtn">Alle ${items.length} im Mehrfach-Modus öffnen</button>` : ""}
              </div>
            </div>
            <div class="ac-ai-chips">${chips}</div>
          </div>
        `;

        document.getElementById("acAiApplySingleBtn")?.addEventListener("click", () => {
          applySingleAiItemToEditor(lastAiResult.category, items[0]);
        });
        document.getElementById("acAiApplyBatchBtn")?.addEventListener("click", () => {
          state.activeCat = lastAiResult.category;
          pendingAiItems = items.map(it => Object.assign({}, it));
          multiEditMode = true;
          renderCategorySidebar();
          renderEditorPane();
          updateQuickBarStates();
          syncMiniPreview(true);
          setToast(`Alle ${items.length} erkannten Einträge im Mehrfach-Modus geladen – jetzt prüfen & zusammen speichern!`);
        });
      }

      document.getElementById("acAiRunBtn")?.addEventListener("click", async () => {
        const raw = document.getElementById("acAiInput")?.value?.trim() || "";
        const forced = document.getElementById("acAiTargetCat")?.value || "auto";
        if (!raw && !aiFlyerDataUrl) {
          setToast("Bitte erst Text einfügen oder ein Bild anhängen.", true);
          return;
        }
        const btn = document.getElementById("acAiRunBtn");
        if (btn) { btn.disabled = true; btn.textContent = "Analysiert…"; }
        try {
          lastAiResult = await global.FKContentEditorTools.analyzeWithOptionalGemini(raw, aiFlyerDataUrl, forced);
          renderResultBox();
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = "Analysieren & Werte erkennen"; }
        }
      });

      if (lastAiResult) renderResultBox();
    }

    async function saveBatchItemsForCategory(cat, rows) {
      const cloud = global.FKCloud;
      if (!cloud) { setToast("Cloud nicht verfügbar.", true); return; }
      let savedCount = 0;

      for (const r of rows) {
        if (cat === "news") {
          if (!String(r.title || "").trim()) continue;
          const saved = await cloud.saveAppNews({
            id: r.id || "",
            title: String(r.title).trim(),
            content: String(r.content || "").trim(),
            theme: r.theme || "Gym",
            imageUrl: r.imageUrl || "",
            date: r.date || todayGermanDate(),
            isActive: r.isActive !== false,
            startTime: Number(r.startTime || 0),
            endTime: Number(r.endTime || 0)
          });
          const idx = state.news.findIndex(x => x.id === saved.id);
          if (idx >= 0) state.news[idx] = saved; else state.news.unshift(saved);
          savedCount++;
        } else if (cat === "memberships") {
          if (!String(r.name || "").trim()) continue;
          const saved = await cloud.saveMembershipAdmin({
            docId: r.docId || "",
            name: String(r.name).trim(),
            promotionName: String(r.promotionName || "").trim(),
            price: Number(r.price || 0),
            starterPackagePrice: Number(r.starterPackagePrice || 0),
            minDuration: Number(r.minDuration || 12),
            discountedMonthsCount: Number(r.discountedMonthsCount || 0),
            discountedPrice: Number(r.discountedPrice || 0),
            isDiscountAtStart: true,
            orderIndex: Number(r.orderIndex || 0),
            validFrom: r.validFrom || "",
            validUntil: r.validUntil || "",
            isActive: r.isActive !== false,
            services: String(r.services || "").trim()
          });
          const idx = state.memberships.findIndex(x => x.docId === saved.docId);
          if (idx >= 0) state.memberships[idx] = saved; else state.memberships.push(saved);
          savedCount++;
        } else if (cat === "courses") {
          if (!String(r.title || "").trim()) continue;
          const saved = await cloud.saveCourseAdmin({
            docId: r.docId || "",
            title: String(r.title).trim(),
            dayOfWeek: r.dayOfWeek || "Montag",
            time: r.time || "18:00",
            trainer: r.trainer || "",
            studio: r.studio || "Bergheim",
            maxParticipants: Number(r.maxParticipants || 20),
            imageUrl: r.imageUrl || "",
            description: r.description || ""
          });
          const idx = state.courses.findIndex(x => x.docId === saved.docId);
          if (idx >= 0) state.courses[idx] = saved; else state.courses.push(saved);
          savedCount++;
        } else if (cat === "challenges") {
          if (!String(r.title || "").trim()) continue;
          const saved = await cloud.saveChallengeAdmin({
            docId: r.docId || "",
            title: String(r.title).trim(),
            difficulty: r.difficulty || "Mittel",
            startDate: r.startDate || "",
            endDate: r.endDate || "",
            reward: r.reward || "",
            imageUrl: r.imageUrl || "",
            description: r.description || ""
          });
          const idx = state.challenges.findIndex(x => x.docId === saved.docId);
          if (idx >= 0) state.challenges[idx] = saved; else state.challenges.push(saved);
          savedCount++;
        } else if (cat === "studios") {
          if (!String(r.name || "").trim()) continue;
          const saved = await cloud.saveStudioAdmin({
            docId: r.docId || "",
            name: String(r.name).trim(),
            occupancy: r.occupancy || "gut besucht",
            address: r.address || "",
            phone: r.phone || "",
            openingHours: r.openingHours || "Mo–So: 06:00 – 23:00",
            googleMapsUrl: r.googleMapsUrl || ""
          });
          const idx = state.studios.findIndex(x => x.docId === saved.docId);
          if (idx >= 0) state.studios[idx] = saved; else state.studios.push(saved);
          savedCount++;
        } else if (cat === "plans") {
          if (!String(r.name || "").trim()) continue;
          const saved = await cloud.saveTrainingPlanAdmin({
            docId: r.docId || "",
            id: r.id || Date.now(),
            name: String(r.name).trim(),
            category: r.category || "Ganzkörper",
            creatorName: r.creatorName || "FitnessKind Studio",
            location: r.location || "Alle Studios",
            warmupMinutes: Number(r.warmupMinutes || 5),
            cooldownMinutes: Number(r.cooldownMinutes || 5),
            restBasicSeconds: Number(r.restBasicSeconds || 120),
            restIsoSeconds: 60,
            description: r.description || "",
            exercisesJson: r.exercisesJson || "[]"
          });
          const idx = state.plans.findIndex(x => x.docId === saved.docId);
          if (idx >= 0) state.plans[idx] = saved; else state.plans.push(saved);
          savedCount++;
        }
      }

      const catMeta = CATEGORIES.find(c => c.key === cat);
      if (savedCount > 0) {
        await logCloudChange(catMeta ? catMeta.label : cat, "Mehrfach gespeichert", `${savedCount} Einträge aktualisiert`);
        renderCategorySidebar();
        syncMiniPreview(true);
        setToast(`✓ ${savedCount} Einträge in „${catMeta ? catMeta.label : cat}“ gleichzeitig in der Cloud gespeichert!`);
      } else {
        setToast("Keine ausgefüllten Einträge zum Speichern gefunden.", true);
      }
    }

    function renderPhonePreview(shouldNavigate) {
      syncMiniPreview(shouldNavigate);
    }

    function openEnlargedMobilePreview() {
      const existing = document.getElementById("acEnlargedPreviewOverlay");
      if (existing) existing.remove();
      expandedCategory = androidScreenOverride || (state.activeCat === "news" || state.activeCat === "dashboard" ? (state.activeCat === "dashboard" ? dashboardFocusScreen : "home") : state.activeCat);

      const expAppOnly = isSelectionAppOnly();
      let expSystem = expAppOnly ? "android" : previewSystem;
      let expWebDev = previewWebDevice;
      let expPhoneKey = previewPhoneKey;
      let expWebReady = false;

      const expPhones = (global.FKContentEditorTools && global.FKContentEditorTools.PHONE_SIZES) || [
        { key: "5_4", inch: '5.4"', name: "Kompakt", w: 360, h: 780 },
        { key: "6_1", inch: '6.1"', name: "Standard", w: 390, h: 844 },
        { key: "6_4", inch: '6.4"', name: "Mittel", w: 412, h: 915 },
        { key: "6_7", inch: '6.7"', name: "Groß", w: 430, h: 932 },
        { key: "6_9", inch: '6.9"', name: "Ultra", w: 440, h: 956 }
      ];

      const screenTabs = [
        { key: "home", label: "Home" },
        { key: "training_home", label: "Training" },
        { key: "community", label: "Community" },
        { key: "crownbot", label: "Crownbot" },
        { key: "login", label: "Login" },
        { key: "startup", label: "App-Start" },
        { key: "courses", label: "Kurse" },
        { key: "challenges", label: "Wettkämpfe" },
        { key: "voucher", label: "Gutscheine" },
        { key: "memberships", label: "Verträge" },
        { key: "studios", label: "Studios" },
        { key: "plans", label: "Pläne" }
      ];
      let previewTheme = document.body.classList.contains("dark-mode") ? "dark" : "light";

      const overlay = document.createElement("div");
      overlay.id = "acEnlargedPreviewOverlay";
      overlay.className = "ac-enlarged-overlay";
      overlay.innerHTML = `
        <div class="ac-enlarged-shell${expSystem === "webapp" && expWebDev !== "mobile" ? " is-wide" : ""}" id="acEnlargedShell" role="dialog" aria-modal="true" aria-label="1:1 Vorschau">
          <div class="ac-enlarged-bar">
            <div class="ac-enlarged-title">
              <strong id="acExpTitleText"></strong>
            </div>
            <div class="ac-sys-switch" id="acExpSysSwitch" role="group" aria-label="System wählen">
              <button type="button" class="ac-sys-btn${expSystem === "android" ? " active" : ""}" data-exp-sys="android">Android</button>
              <button type="button" class="ac-sys-btn${expSystem === "webapp" ? " active" : ""}${expAppOnly ? " is-disabled" : ""}" data-exp-sys="webapp" ${expAppOnly ? 'disabled title="Reiner App-Banner – Desktop/Web nicht möglich"' : ""}>WebApp</button>
              <button type="button" class="ac-sys-btn is-disabled" disabled title="iOS App noch nicht entwickelt">iOS <span class="ac-sys-ios-hint">Bald</span></button>
            </div>
            <div class="ac-inch-bar" id="acExpInchBar" style="display:${expSystem === "android" ? "flex" : "none"};background:transparent;border:none;padding:0;">
              ${expPhones.map(p => `<button type="button" class="ac-inch-pill${expPhoneKey === p.key ? " is-active" : ""}" data-exp-phone="${p.key}" title="${esc(p.name)} · ${p.w}×${p.h} dp">${esc(p.inch)}</button>`).join("")}
            </div>
            <div class="ac-web-dev-row" id="acExpWebDevRow" style="display:${expSystem === "webapp" ? "flex" : "none"};">
              <button type="button" class="ac-web-dev-btn${expWebDev === "desktop" ? " active" : ""}" data-exp-dev="desktop">Desktop</button>
              <button type="button" class="ac-web-dev-btn${expWebDev === "tablet" ? " active" : ""}" data-exp-dev="tablet">Tablet</button>
              <button type="button" class="ac-web-dev-btn${expWebDev === "mobile" ? " active" : ""}" data-exp-dev="mobile">Mobil</button>
            </div>
            <div class="ac-enlarged-tabs" id="acExpScreenTabs">
              ${screenTabs.map(t => `
                <button type="button" class="ac-exp-tab${expandedCategory === t.key ? " active" : ""}" data-exp-cat="${t.key}">${esc(t.label)}</button>
              `).join("")}
            </div>
            <div class="ac-enlarged-actions">
              <button type="button" class="wb-crop-btn-secondary" id="acExpThemeBtn">${previewTheme === "dark" ? "Hell" : "Dunkel"}</button>
              <button type="button" class="wb-crop-close-x" id="acExpCloseBtn" aria-label="Schließen">×</button>
            </div>
          </div>
          <div class="ac-enlarged-stage" id="acEnlargedStage">
            <div class="ac-enlarged-stage-wrap" id="acEnlargedStageWrap">
              <div class="ac-enlarged-mobile-frame" id="acEnlargedMobileFrame">
                <div id="acExpandedPreviewCanvas" class="ac-pv-canvas"></div>
                <iframe id="acExpandedWebAppFrame" class="ac-webapp-ro-frame" style="display:none;" title="WebApp 1:1 Vorschau (Nur Ansicht)"></iframe>
              </div>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);

      const expShell = document.getElementById("acEnlargedShell");
      const expWrap = document.getElementById("acEnlargedStageWrap");
      const expBox = document.getElementById("acEnlargedMobileFrame");
      const expCanvas = document.getElementById("acExpandedPreviewCanvas");
      const expWebFrame = document.getElementById("acExpandedWebAppFrame");
      const expTitle = document.getElementById("acExpTitleText");
      const expDevRow = document.getElementById("acExpWebDevRow");
      const expInchBar = document.getElementById("acExpInchBar");

      function fitAndDrawEnlarged(shouldNavigate) {
        if (!expWrap || !expBox) return;
        const spec = getPreviewSpec(expSystem, expWebDev, expPhoneKey);
        if (expTitle) expTitle.textContent = `1:1 Vorschau (${spec.desc} · Nur Ansicht)`;
        if (expShell) expShell.classList.toggle("is-wide", expSystem === "webapp" && expWebDev !== "mobile");
        if (expDevRow) expDevRow.style.display = expSystem === "webapp" ? "flex" : "none";
        if (expInchBar) expInchBar.style.display = expSystem === "android" ? "flex" : "none";

        const rect = expWrap.getBoundingClientRect();
        const availW = Math.max(200, Math.floor(rect.width));
        const availH = Math.max(260, Math.floor(rect.height));

        const scale = Math.min(1, availW / spec.w);
        const boxW = Math.min(availW, Math.floor(spec.w * scale));
        const boxH = availH;
        const targetH = Math.round(boxH / scale);

        expBox.classList.toggle("is-webapp-frame", !spec.isMobileFrame);
        expBox.style.width = boxW + "px";
        expBox.style.height = boxH + "px";
        expBox.style.position = "relative";

        const activeTarget = expSystem === "android" ? expCanvas : expWebFrame;
        if (expCanvas) expCanvas.style.display = expSystem === "android" ? "flex" : "none";
        if (expWebFrame) expWebFrame.style.display = expSystem === "webapp" ? "block" : "none";

        if (activeTarget) {
          activeTarget.style.width = spec.w + "px";
          activeTarget.style.height = (scale < 1 ? targetH : boxH) + "px";
          activeTarget.style.transformOrigin = "top left";
          activeTarget.style.transform = scale < 1 ? `scale(${scale})` : "none";
        }

        if (expSystem === "android" && expCanvas) {
          renderAndroid1to1Screen(expCanvas, {
            category: expandedCategory === "home" ? "news" : expandedCategory,
            screenOverride: expandedCategory,
            phoneKey: expPhoneKey,
            isDark: previewTheme === "dark",
            onScreenChange: nextScreen => {
              expandedCategory = nextScreen;
              overlay.querySelectorAll("[data-exp-cat]").forEach(b => b.classList.toggle("active", b.getAttribute("data-exp-cat") === nextScreen));
              fitAndDrawEnlarged(true);
            }
          });
        } else if (expSystem === "webapp" && expWebFrame) {
          if (!expWebFrame.getAttribute("src")) {
            expWebFrame.setAttribute("src", `webapp.html?androidPreview=1&readonly=1&big=${Date.now()}`);
          }
          if (expWebFrame.contentWindow && expWebReady) {
            expWebFrame.contentWindow.postMessage(
              buildWebAppPayload(expandedCategory === "home" ? "news" : expandedCategory, shouldNavigate !== false, previewTheme),
              "*"
            );
          }
        }
      }

      expWebFrame?.addEventListener("load", () => {
        expWebReady = true;
        setTimeout(() => fitAndDrawEnlarged(true), 120);
      });

      expandedRenderer = fitAndDrawEnlarged;

      overlay.querySelectorAll("[data-exp-sys]").forEach(btn => {
        btn.addEventListener("click", () => {
          if (btn.disabled) return;
          expSystem = btn.getAttribute("data-exp-sys") || "android";
          overlay.querySelectorAll("[data-exp-sys]").forEach(b => b.classList.toggle("active", b === btn));
          requestAnimationFrame(() => {
            fitAndDrawEnlarged(true);
            setTimeout(() => fitAndDrawEnlarged(true), 60);
          });
        });
      });

      overlay.querySelectorAll("[data-exp-phone]").forEach(btn => {
        btn.addEventListener("click", () => {
          expPhoneKey = btn.getAttribute("data-exp-phone") || "6_1";
          overlay.querySelectorAll("[data-exp-phone]").forEach(b => b.classList.toggle("is-active", b === btn));
          fitAndDrawEnlarged(false);
        });
      });

      overlay.querySelectorAll("[data-exp-dev]").forEach(btn => {
        btn.addEventListener("click", () => {
          expWebDev = btn.getAttribute("data-exp-dev") || "desktop";
          overlay.querySelectorAll("[data-exp-dev]").forEach(b => b.classList.toggle("active", b === btn));
          requestAnimationFrame(() => {
            fitAndDrawEnlarged(false);
            setTimeout(() => fitAndDrawEnlarged(false), 60);
          });
        });
      });

      overlay.querySelectorAll("[data-exp-cat]").forEach(btn => {
        btn.addEventListener("click", () => {
          expandedCategory = btn.getAttribute("data-exp-cat");
          overlay.querySelectorAll("[data-exp-cat]").forEach(b => b.classList.toggle("active", b === btn));
          fitAndDrawEnlarged(true);
        });
      });

      document.getElementById("acExpThemeBtn").addEventListener("click", e => {
        previewTheme = previewTheme === "dark" ? "light" : "dark";
        e.target.textContent = previewTheme === "dark" ? "Hell" : "Dunkel";
        fitAndDrawEnlarged(false);
      });

      let expObs = null;
      if (typeof ResizeObserver !== "undefined" && expWrap) {
        expObs = new ResizeObserver(() => fitAndDrawEnlarged(false));
        expObs.observe(expWrap);
      }
      requestAnimationFrame(() => fitAndDrawEnlarged(true));

      const closeExp = () => {
        expandedRenderer = null;
        if (expObs) { try { expObs.disconnect(); } catch (_) {} }
        window.removeEventListener("keydown", onEsc);
        overlay.remove();
      };
      const onEsc = e => { if (e.key === "Escape") closeExp(); };
      window.addEventListener("keydown", onEsc);
      document.getElementById("acExpCloseBtn").addEventListener("click", closeExp);
      overlay.addEventListener("click", e => { if (e.target === overlay) closeExp(); });
    }

    function renderCategorySidebar() {
      const list = document.getElementById("acCatList");
      if (!list) return;
      list.innerHTML = CATEGORIES.map(cat => `
        <button type="button" class="ac-cat-nav-btn${state.activeCat === cat.key ? " active" : ""}" data-cat="${cat.key}">
          <span class="ac-cat-nav-text">
            <strong>${esc(cat.label)}</strong>
            <small>${esc(cat.collection)}</small>
          </span>
          <span class="ac-cat-nav-count">${getCategoryCount(cat.key)}</span>
        </button>
      `).join("");

      list.querySelectorAll("[data-cat]").forEach(btn => {
        btn.addEventListener("click", () => {
          state.activeCat = btn.getAttribute("data-cat");
          state.selectedId = null;
          if (state.activeCat === "dashboard") multiEditMode = false;
          updateQuickBarStates();
          renderCategorySidebar();
          renderEditorPane();
          renderPhonePreview(true);
        });
      });
    }

    function bindImageUpload(fileInputId, urlInputId, previewImgId, onUpdated) {
      const fi = document.getElementById(fileInputId);
      const ui = document.getElementById(urlInputId);
      const pi = document.getElementById(previewImgId);
      if (fi) {
        // Direkt neben jedem Bild-Upload einen prominenten "Zuschneiden & Skalieren"-Button einblenden
        const dropLabel = fi.closest("label");
        if (dropLabel && dropLabel.parentElement && !dropLabel.parentElement.querySelector(`[data-crop-for="${urlInputId}"]`)) {
          const cropBtn = document.createElement("button");
          cropBtn.type = "button";
          cropBtn.className = "ac-inline-crop-btn";
          cropBtn.setAttribute("data-crop-for", urlInputId);
          cropBtn.textContent = "Bild / GIF zuschneiden & skalieren";
          cropBtn.addEventListener("click", () => {
            if (!global.FKContentEditorTools) return;
            global.FKContentEditorTools.openBannerCropperModal({
              imageUrl: ui ? ui.value.trim() : "",
              title: "Banner",
              preset: previewSystem === "webapp" ? "webapp" : "android",
              onApply: croppedUrl => {
                if (ui) {
                  ui.value = croppedUrl;
                  ui.dispatchEvent(new Event("input", { bubbles: true }));
                }
                if (pi) { pi.src = croppedUrl; pi.style.display = "block"; }
                if (onUpdated) onUpdated(croppedUrl);
                setToast("✓ Banner perfekt skaliert – jetzt in Cloud speichern!");
              }
            });
          });
          dropLabel.insertAdjacentElement("afterend", cropBtn);
        }

        fi.addEventListener("change", async e => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          setToast(`Bild „${file.name}“ wird für die Cloud optimiert…`);
          try {
            const url = await readAndOptimizeBannerFile(file);
            if (ui) ui.value = url;
            if (pi) { pi.src = url; pi.style.display = "block"; }
            if (onUpdated) onUpdated(url);
            setToast(`Bild „${file.name}“ bereit – bei Bedarf direkt auf „ Zuschneiden & skalieren“ klicken!`);
          } catch (err) {
            setToast(err.message || "Upload-Fehler", true);
          }
        });
      }
      if (ui) {
        ui.addEventListener("input", () => {
          const v = ui.value.trim();
          if (pi) {
            if (v) { pi.src = v; pi.style.display = "block"; }
            else { pi.removeAttribute("src"); pi.style.display = "none"; }
          }
          if (onUpdated) onUpdated(v);
        });
      }
    }

    function renderEditorPane() {
      const pane = document.getElementById("acEditorPane");
      if (!pane) return;
      const cat = state.activeCat;
      const meta = CATEGORIES.find(c => c.key === cat) || CATEGORIES[0];

      // MEHRFACH-BEARBEITUNG (Batch-Modus: mehrere Inhalte pro Bereich gleichzeitig bearbeiten!)
      if (multiEditMode && cat !== "dashboard" && cat !== "widgets" && global.FKContentEditorTools) {
        let baseItems = [];
        if (cat === "news") baseItems = state.news;
        else if (cat === "courses") baseItems = state.courses;
        else if (cat === "challenges") baseItems = state.challenges;
        else if (cat === "memberships") baseItems = state.memberships;
        else if (cat === "studios") baseItems = state.studios;
        else if (cat === "plans") baseItems = state.plans;

        const combined = pendingAiItems ? baseItems.concat(pendingAiItems) : baseItems;
        pendingAiItems = null;

        global.FKContentEditorTools.renderBatchEditorPane(pane, {
          cat,
          meta,
          items: combined,
          onExitBatch: () => {
            multiEditMode = false;
            updateQuickBarStates();
            renderEditorPane();
          },
          onOpenCropper: (imgUrl, title, applyCb) => {
            global.FKContentEditorTools.openBannerCropperModal({
              imageUrl: imgUrl,
              title,
              preset: previewSystem === "webapp" ? "webapp" : "android",
              onApply: applyCb
            });
          },
          onLiveChange: () => syncMiniPreview(false),
          onSaveAll: async updatedRows => {
            await saveBatchItemsForCategory(cat, updatedRows);
          }
        });
        return;
      }

      // ---- 0. BITME EDITOR, VORLAGEN & PROMPT-RENDERSYSTEM (Aufgaben 2, 3 & 4) ----
      if (cat === "bitme") {
        pane.innerHTML = `<div id="acBitMeStudioHost" style="padding:4px 0;"></div>`;
        const host = document.getElementById("acBitMeStudioHost");
        if (!host || !global.FKBitMe) {
          pane.innerHTML = `<div role="alert" style="padding:14px;color:#dc2626;">BitMe-Engine nicht geladen.</div>`;
          return;
        }
        const editorHandle = global.FKBitMe.renderEditor(host, {
          mode: "studio",
          templates: state.bitmeTemplates || [],
          aiProviderCfg: state.bitmeProvider || {},
          sourceLabel: "Cloud (bitme_templates & Storage bitme_templates/)",
          onSave: async ({ config, blob, ext, templateName }) => {
            if (!global.FKCloud || typeof global.FKCloud.uploadBitMeRender !== "function") {
              throw new Error("Cloud-Sync nicht bereit.");
            }
            const up = await global.FKCloud.uploadBitMeRender("studio", blob, ext, true);
            const saved = await global.FKCloud.saveBitMeTemplate({
              name: templateName,
              promptUsed: config.promptUsed || "",
              imageUrl: up.url,
              storagePath: up.storagePath,
              ext: up.ext,
              version: config.version,
              config
            });
            state.bitmeTemplates = [saved].concat((state.bitmeTemplates || []).filter(x => x.id !== saved.id));
            logCloudChange("BitMe", "Vorlage gespeichert", saved.name);
            setToast(`BitMe-Vorlage „${saved.name}“ gerendert & in der Cloud gespeichert.`);
          },
          onDeleteTemplate: async id => {
            const found = (state.bitmeTemplates || []).find(x => x.id === id);
            if (global.FKCloud && typeof global.FKCloud.deleteBitMeTemplate === "function") {
              await global.FKCloud.deleteBitMeTemplate(id, found && found.storagePath);
            }
            state.bitmeTemplates = (state.bitmeTemplates || []).filter(x => x.id !== id);
            setToast("BitMe-Vorlage gelöscht.");
          },
          onSaveAiProvider: async cfg => {
            if (!global.FKCloud || typeof global.FKCloud.saveBitMeRenderProvider !== "function") {
              throw new Error("Cloud-Sync nicht bereit.");
            }
            const res = await global.FKCloud.saveBitMeRenderProvider(cfg);
            state.bitmeProvider = res;
            return res;
          }
        });
        if (global.FKCloud && typeof global.FKCloud.subscribeBitMeTemplates === "function") {
          global.FKCloud.subscribeBitMeTemplates(list => {
            state.bitmeTemplates = list;
            if (editorHandle && typeof editorHandle.setTemplates === "function") editorHandle.setTemplates(list);
          });
        }
        if (global.FKCloud && typeof global.FKCloud.subscribeBitMeRenderProvider === "function") {
          global.FKCloud.subscribeBitMeRenderProvider(cfg => { state.bitmeProvider = cfg || {}; });
        }
        return;
      }

      // ---- 0b. APP-UPDATE / RELEASE-METADATEN (nur Studio Manager / Admin -> Firestore admin_config/global_dashboard) ----
      if (cat === "app_release") {
        const formatBerlinTs = ms => {
          if (!ms || !Number.isFinite(Number(ms)) || Number(ms) <= 0) return "Noch nicht gespeichert";
          try {
            const d = new Date(Number(ms));
            return d.toLocaleString("de-DE", {
              timeZone: "Europe/Berlin",
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit"
            }) + " Uhr (MEZ)";
          } catch (_) {
            return new Date(Number(ms)).toISOString();
          }
        };
        const formatBytesReadable = bytes => {
          const n = Number(bytes) || 0;
          if (n <= 0) return "0 Bytes";
          if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(2).replace(".", ",") + " MB (" + n.toLocaleString("de-DE") + " Bytes)";
          return (n / 1024).toFixed(1).replace(".", ",") + " KB (" + n.toLocaleString("de-DE") + " Bytes)";
        };

        const d = state.dashboard || {};
        const initUpdatedAt = Number(d.androidReleaseUpdatedAt || d.updatedAt || 0) || 0;

        pane.innerHTML = `
          <div class="ace-section-head">
            <div>
              <h3>App-Update / Release-Metadaten</h3>
              <p>Nur Studio Manager (Admin). Schreibt gezielt die Android-Updater-Felder inkl. <code>updatedAt</code> in <code>admin_config/global_dashboard</code> (ohne Community- oder Banner-Inhalte zu überschreiben). Member/WebApp haben keinen Schreib- oder Verwaltungszugriff.</p>
            </div>
          </div>

          <div class="ace-card" style="padding:16px;margin-bottom:14px;">
            <div id="aceRelSourceBar" style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;padding:10px 12px;border-radius:8px;background:rgba(15,23,42,0.06);border:1px solid rgba(15,23,42,0.12);font-size:12.5px;margin-bottom:14px;">
              <div><strong>Quelle:</strong> <span id="aceRelSourceText">Firestore admin_config/global_dashboard</span></div>
              <div><strong>Stand (Europe/Berlin):</strong> <span id="aceRelUpdatedText">${esc(formatBerlinTs(initUpdatedAt))}</span></div>
            </div>

            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px;">
              <button type="button" class="ace-btn ace-btn-ghost" id="btnAceRelReloadCloud">Aus Cloud neu laden</button>
              <button type="button" class="ace-btn ace-btn-ghost" id="btnAceRelPrefillGithub">Aus GitHub Latest Release vorbefüllen</button>
            </div>

            <div id="aceRelErrorBox" role="alert" style="display:none;padding:10px 12px;border-radius:8px;background:rgba(220,38,38,0.10);border:1px solid #dc2626;color:#b91c1c;font-size:12.5px;font-weight:600;margin-bottom:12px;"></div>
            <div id="aceRelWarnBox" style="display:none;padding:10px 12px;border-radius:8px;background:rgba(217,119,6,0.12);border:1px solid #d97706;color:#92400e;font-size:12.5px;font-weight:600;margin-bottom:12px;"></div>
            <div id="aceRelSuccessBox" style="display:none;padding:10px 12px;border-radius:8px;background:rgba(22,163,74,0.10);border:1px solid #16a34a;color:#15803d;font-size:12.5px;font-weight:600;margin-bottom:12px;"></div>

            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
              <label class="ace-field">
                <span>versionCode (positive ganze Zahl, Pflicht)</span>
                <input type="number" id="aceRelVersionCode" min="1" step="1" placeholder="z. B. 4" value="${esc(d.androidLatestVersionCode ? String(d.androidLatestVersionCode) : "")}">
              </label>

              <label class="ace-field">
                <span>versionName</span>
                <input type="text" id="aceRelVersionName" placeholder="z. B. 2.1.4" value="${esc(d.androidLatestVersionName || "")}">
              </label>

              <label class="ace-field">
                <span>Release-Tag</span>
                <input type="text" id="aceRelTag" placeholder="z. B. v2.1-b4" value="${esc(d.androidReleaseTag || "")}">
              </label>

              <label class="ace-field">
                <span>Commit-Zahl (echte Commits)</span>
                <input type="number" id="aceRelCommitCount" min="0" step="1" placeholder="z. B. 2" value="${esc(d.androidUpdateCommitCount !== undefined && d.androidUpdateCommitCount !== null ? String(d.androidUpdateCommitCount) : "0")}">
              </label>
            </div>

            <div style="margin-top:12px;">
              <label class="ace-field">
                <span>Download-Link (https://..., Pflicht)</span>
                <input type="url" id="aceRelDownloadUrl" placeholder="https://github.com/erikgoersch0401-design/FitnessKindV6/releases/download/v2.1-b4/FitnessKindV6-release-b4.apk" value="${esc(d.androidApkDownloadUrl || "")}">
              </label>
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin-top:12px;">
              <label class="ace-field">
                <span>Dateigröße (Bytes, Pflicht für Android-Installer)</span>
                <input type="number" id="aceRelSizeBytes" min="0" step="1" placeholder="z. B. 94746228" value="${esc(d.androidApkSizeBytes ? String(d.androidApkSizeBytes) : "")}">
                <small id="aceRelSizeHint" style="color:#64748b;font-size:11.5px;margin-top:4px;display:block;">${esc(formatBytesReadable(d.androidApkSizeBytes || 0))}</small>
              </label>

              <label class="ace-field">
                <span>SHA-256-Prüfsumme (genau 64 Hex-Zeichen)</span>
                <input type="text" id="aceRelSha256" maxlength="64" spellcheck="false" style="font-family:monospace;" placeholder="64 Hex-Zeichen (0-9, a-f)" value="${esc(d.androidApkSha256 || "")}">
                <small id="aceRelShaHint" style="color:#64748b;font-size:11.5px;margin-top:4px;display:block;"></small>
              </label>
            </div>

            <div style="margin-top:12px;">
              <label class="ace-field">
                <span>Release-Notizen</span>
                <textarea id="aceRelNotes" rows="4" placeholder="Kurze Übersicht der Änderungen in diesem Android-Release...">${esc(d.androidReleaseNotes || "")}</textarea>
              </label>
            </div>

            <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:16px;">
              <button type="button" class="ace-btn ace-btn-primary" id="btnAceRelSave">Release-Metadaten speichern</button>
            </div>
          </div>
        `;

        const elVc = document.getElementById("aceRelVersionCode");
        const elVn = document.getElementById("aceRelVersionName");
        const elTag = document.getElementById("aceRelTag");
        const elCommits = document.getElementById("aceRelCommitCount");
        const elUrl = document.getElementById("aceRelDownloadUrl");
        const elSize = document.getElementById("aceRelSizeBytes");
        const elSha = document.getElementById("aceRelSha256");
        const elNotes = document.getElementById("aceRelNotes");
        const elSizeHint = document.getElementById("aceRelSizeHint");
        const elShaHint = document.getElementById("aceRelShaHint");
        const elSource = document.getElementById("aceRelSourceText");
        const elUpdated = document.getElementById("aceRelUpdatedText");
        const elErr = document.getElementById("aceRelErrorBox");
        const elWarn = document.getElementById("aceRelWarnBox");
        const elOk = document.getElementById("aceRelSuccessBox");
        const btnReload = document.getElementById("btnAceRelReloadCloud");
        const btnGithub = document.getElementById("btnAceRelPrefillGithub");
        const btnSave = document.getElementById("btnAceRelSave");

        const setBox = (el, msg) => {
          if (!el) return;
          if (msg) {
            el.textContent = msg;
            el.style.display = "block";
          } else {
            el.textContent = "";
            el.style.display = "none";
          }
        };

        const validateFields = () => {
          const errors = [];
          const warnings = [];
          const vcRaw = String((elVc && elVc.value) || "").trim();
          const vcNum = Number(vcRaw);
          if (!vcRaw || !Number.isInteger(vcNum) || vcNum < 1) {
            errors.push("versionCode muss eine positive ganze Zahl (>= 1) sein.");
          }

          const urlRaw = String((elUrl && elUrl.value) || "").trim();
          if (!/^https:\/\/[^\s]+$/i.test(urlRaw)) {
            errors.push("Download-Link muss eine gültige https://-Adresse sein.");
          }

          const commitsRaw = String((elCommits && elCommits.value) || "0").trim();
          const commitsNum = commitsRaw === "" ? 0 : Number(commitsRaw);
          if (!Number.isInteger(commitsNum) || commitsNum < 0) {
            errors.push("Commit-Zahl muss eine ganze Zahl >= 0 sein.");
          }

          const sizeRaw = String((elSize && elSize.value) || "").trim();
          const sizeNum = sizeRaw === "" ? 0 : Number(sizeRaw);
          if (sizeRaw !== "" && (!Number.isInteger(sizeNum) || sizeNum < 0)) {
            errors.push("Dateigröße (Bytes) muss eine ganze Zahl >= 0 sein.");
          } else if (sizeNum <= 0) {
            warnings.push("Dateigröße ist leer oder 0 Bytes: Der Android-Updater lehnt Downloads ohne gültige Byte-Größe aus Sicherheitsgründen ab.");
          }
          if (elSizeHint) elSizeHint.textContent = formatBytesReadable(sizeNum);

          const shaRaw = String((elSha && elSha.value) || "").trim().toLowerCase();
          if (shaRaw === "") {
            if (elShaHint) {
              elShaHint.textContent = "Leer (0 / 64 Hex-Zeichen) – Android lehnt Installation ohne SHA-256 ab.";
              elShaHint.style.color = "#b45309";
            }
            warnings.push("SHA-256 ist leer: Der Android-Updater lehnt Downloads ohne 64-stellige SHA-256-Prüfsumme aus Sicherheitsgründen ab.");
          } else if (/^[0-9a-f]{64}$/.test(shaRaw)) {
            if (elShaHint) {
              elShaHint.textContent = "Gültig: 64 / 64 Hex-Zeichen.";
              elShaHint.style.color = "#15803d";
            }
          } else {
            if (elShaHint) {
              elShaHint.textContent = `Ungültig: ${shaRaw.length} / 64 Zeichen (nur 0-9 und a-f erlaubt).`;
              elShaHint.style.color = "#dc2626";
            }
            errors.push("SHA-256 muss genau 64 Hex-Zeichen enthalten oder leer bleiben.");
          }

          setBox(elWarn, warnings.join(" "));
          return {
            ok: errors.length === 0,
            errors,
            warnings,
            payload: {
              androidLatestVersionCode: vcNum,
              androidLatestVersionName: String((elVn && elVn.value) || "").trim(),
              androidReleaseTag: String((elTag && elTag.value) || "").trim(),
              androidUpdateCommitCount: commitsNum,
              androidApkDownloadUrl: urlRaw,
              androidApkSizeBytes: sizeNum,
              androidApkSha256: shaRaw,
              androidReleaseNotes: String((elNotes && elNotes.value) || "").trim()
            }
          };
        };

        const populateForm = (rec, srcLabel) => {
          if (!rec) return;
          if (elVc) elVc.value = rec.androidLatestVersionCode > 0 ? String(rec.androidLatestVersionCode) : "";
          if (elVn) elVn.value = rec.androidLatestVersionName || "";
          if (elTag) elTag.value = rec.androidReleaseTag || "";
          if (elCommits) elCommits.value = String(Math.max(0, Number(rec.androidUpdateCommitCount) || 0));
          if (elUrl) elUrl.value = rec.androidApkDownloadUrl || "";
          if (elSize) elSize.value = rec.androidApkSizeBytes > 0 ? String(rec.androidApkSizeBytes) : "";
          if (elSha) elSha.value = (rec.androidApkSha256 || "").toLowerCase();
          if (elNotes) elNotes.value = rec.androidReleaseNotes || "";
          if (elSource && srcLabel) elSource.textContent = srcLabel;
          if (elUpdated) elUpdated.textContent = formatBerlinTs(rec.updatedAt || rec.androidReleaseUpdatedAt || 0);
          validateFields();
        };

        const loadFromCloud = async (silent) => {
          if (!global.FKCloud || typeof global.FKCloud.getAppReleaseMetadata !== "function") {
            if (!silent) setBox(elErr, "Cloud-Verbindung ist nicht initialisiert.");
            return;
          }
          try {
            const fresh = await global.FKCloud.getAppReleaseMetadata();
            if (fresh) {
              state.dashboard = Object.assign({}, state.dashboard || {}, fresh);
              populateForm(fresh, fresh.source || "Firestore admin_config/global_dashboard");
              if (!silent) {
                setBox(elErr, "");
                setBox(elOk, "Release-Metadaten frisch aus Firestore admin_config/global_dashboard geladen.");
              }
            }
          } catch (err) {
            if (!silent) setBox(elErr, err && err.message ? err.message : String(err));
          }
        };

        [elVc, elVn, elTag, elCommits, elUrl, elSize, elSha].forEach(inp => {
          if (inp) inp.addEventListener("input", () => {
            setBox(elErr, "");
            validateFields();
          });
        });

        if (btnReload) {
          btnReload.addEventListener("click", async () => {
            btnReload.disabled = true;
            setBox(elOk, "");
            setBox(elErr, "");
            await loadFromCloud(false);
            btnReload.disabled = false;
          });
        }

        if (btnGithub) {
          btnGithub.addEventListener("click", async () => {
            btnGithub.disabled = true;
            setBox(elErr, "");
            setBox(elOk, "");
            try {
              const resp = await fetch("https://api.github.com/repos/erikgoersch0401-design/FitnessKindV6/releases/latest", {
                headers: { Accept: "application/vnd.github+json" }
              });
              if (!resp.ok) throw new Error(`GitHub API meldet HTTP ${resp.status}.`);
              const rel = await resp.json();
              const assets = Array.isArray(rel.assets) ? rel.assets : [];
              const apkAsset = assets.find(a => a && /\.apk$/i.test(String(a.name || "")));
              const metaAsset = assets.find(a => a && String(a.name || "").toLowerCase() === "release-meta.json");
              let metaJson = null;
              if (metaAsset && metaAsset.browser_download_url) {
                try {
                  const mr = await fetch(metaAsset.browser_download_url);
                  if (mr.ok) metaJson = await mr.json();
                } catch (_) {}
              }
              const assetSha = apkAsset && typeof apkAsset.digest === "string" && apkAsset.digest.startsWith("sha256:")
                ? apkAsset.digest.slice(7)
                : "";
              const tagName = String((metaJson && metaJson.tagName) || rel.tag_name || "").trim();
              const vcFromTag = (/-b(\d+)$/.exec(tagName) || [])[1];
              const prefill = {
                androidLatestVersionCode: Number((metaJson && metaJson.versionCode) || vcFromTag || 0),
                androidLatestVersionName: String((metaJson && metaJson.versionName) || rel.name || tagName).trim(),
                androidReleaseTag: tagName,
                androidUpdateCommitCount: Number((metaJson && metaJson.commitCount) || 1),
                androidApkDownloadUrl: String((apkAsset && apkAsset.browser_download_url) || "").trim(),
                androidApkSizeBytes: Number((metaJson && metaJson.apkSizeBytes) || (apkAsset && apkAsset.size) || 0),
                androidApkSha256: String((metaJson && metaJson.apkSha256) || assetSha || "").trim().toLowerCase(),
                androidReleaseNotes: String((metaJson && metaJson.releaseNotes) || (rel.body || "").split("<!-- FK_RELEASE_META")[0] || "").trim(),
                updatedAt: rel.published_at ? Date.parse(rel.published_at) : Date.now()
              };
              populateForm(prefill, "GitHub Latest Release (vorbefüllt – noch nicht in Firestore gespeichert)");
              setBox(elOk, `Werte aus GitHub-Release ${tagName || "(latest)"} übernommen. Bitte prüfen und auf „Release-Metadaten speichern“ klicken.`);
            } catch (err) {
              setBox(elErr, "GitHub-Release konnte nicht geladen werden: " + (err && err.message ? err.message : String(err)));
            } finally {
              btnGithub.disabled = false;
            }
          });
        }

        if (btnSave) {
          btnSave.addEventListener("click", async () => {
            setBox(elOk, "");
            const check = validateFields();
            if (!check.ok) {
              setBox(elErr, check.errors.join(" "));
              return;
            }
            if (!global.FKCloud || typeof global.FKCloud.saveAppReleaseMetadata !== "function") {
              setBox(elErr, "Cloud-Sync nicht bereit – bitte zuerst Firebase verbinden.");
              return;
            }
            btnSave.disabled = true;
            setBox(elErr, "");
            try {
              const saved = await global.FKCloud.saveAppReleaseMetadata(check.payload);
              state.dashboard = Object.assign({}, state.dashboard || {}, saved);
              saveCache();
              await loadFromCloud(true);
              logCloudChange("App-Release", "Metadaten gespeichert", `Build ${saved.androidLatestVersionCode} (${saved.androidLatestVersionName || saved.androidReleaseTag || "Release"})`);
              const warnSuffix = check.warnings.length ? " Hinweis: Ohne gültige SHA-256/Byte-Größe blockiert Android die Installation." : "";
              setBox(elOk, `Release-Metadaten (Build ${saved.androidLatestVersionCode}) gespeichert & zurückgelesen · Stand: ${formatBerlinTs(saved.updatedAt)}.${warnSuffix}`);
              setToast(`Release-Metadaten (Build ${saved.androidLatestVersionCode}) in Firestore gespeichert.`);
            } catch (err) {
              setBox(elErr, "Speichern fehlgeschlagen: " + (err && err.message ? err.message : String(err)));
            } finally {
              btnSave.disabled = false;
            }
          });
        }

        validateFields();
        loadFromCloud(true);
        return;
      }

      // ---- 1. BANNER-STUDIO (Alle App-Banner-Plätze · Leer-Status · Mehrfach-Auswahl Liste + Vorschau) ----
      if (cat === "news") {
        const counts = getBannerStudioCounts();
        const selCount = getSelectedBannerTargetCount();
        const visibleSlots = bannerDraft.onlyEmptyFilter
          ? BANNER_SLOTS.filter(s => getBannerSlotStatus(s.key).status === "empty")
          : BANNER_SLOTS;
        const previewSrc = getDisplayMediaSrc(bannerDraft.imageUrl);
        const showNewsFields = bannerDraft.selectedSlots.has("home_rotator");
        const showTrainText = bannerDraft.selectedSlots.has("training");
        const showStartupDur = bannerDraft.selectedSlots.has("startup");

        pane.innerHTML = `
          <div class="bs-studio">
            <div class="ac-pane-head">
              <div>
                <h3>Banner-Studio (Alle App-Plätze)</h3>
                <p>Lege einen Banner an und wähle per <strong>Mehrfach-Auswahl</strong> in der Liste <strong>oder direkt in der 1:1 Vorschau</strong>, wo er erscheinen soll.</p>
              </div>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="bsNewBannerBtn">+ Neuer Banner</button>
            </div>

            <!-- STATUS-ÜBERSICHT: Welche Banner sind belegt & welche sind noch LEER -->
            <div class="bs-status-card">
              <div class="bs-status-head">
                <div class="bs-status-title-wrap">
                  <h4>Banner-Plätze &amp; Ziel-Auswahl</h4>
                  <span class="bs-meter-pill ${counts.emptyCount > 0 ? "has-empty" : ""}">
                    ${counts.liveCount}/${counts.total} aktiv · ${counts.emptyCount > 0 ? `${counts.emptyCount} noch LEER` : "Alle belegt ✓"}
                  </span>
                  ${selCount > 0 ? `<span class="bs-meter-pill">${selCount} Ziel${selCount === 1 ? "" : "e"} gewählt</span>` : ""}
                </div>
                <div class="bs-status-actions">
                  <button type="button" class="bs-chip-btn${bannerDraft.onlyEmptyFilter ? " is-active" : ""}" id="bsFilterEmptyBtn">
                    ${bannerDraft.onlyEmptyFilter ? "✓ Nur leere Plätze" : `Nur leere (${counts.emptyCount})`}
                  </button>
                  <button type="button" class="bs-chip-btn" id="bsSelectAllEmptyBtn">Alle leeren wählen</button>
                  <button type="button" class="bs-chip-btn" id="bsClearSelBtn">Auswahl leeren</button>
                </div>
              </div>

              <div class="bs-slot-strip" id="bsSlotStrip">
                ${visibleSlots.length ? visibleSlots.map(slot => {
                  const st = getBannerSlotStatus(slot.key);
                  const isSel = bannerDraft.selectedSlots.has(slot.key);
                  const isAppOnly = APP_ONLY_SLOTS.has(slot.key);
                  const effThumbUrl = (isSel && (bannerDraft.perSlotUrls[slot.key] || bannerDraft.imageUrl))
                    ? (bannerDraft.perSlotUrls[slot.key] || bannerDraft.imageUrl)
                    : st.url;
                  const slotCrop = isSel
                    ? getEffectiveSlotCrop(slot.key, bannerDraft.perSlotCrops[slot.key])
                    : (slot.key === "startup" ? getEffectiveSlotCrop("startup", state.dashboard.startupBannerCrop, state.dashboard.startupBannerFit, state.dashboard.startupBannerBgColor) : null);
                  const hasCustomCrop = !!(isSel && bannerDraft.perSlotCrops[slot.key] && bannerDraft.perSlotCrops[slot.key].customized);
                  const thumbSrc = effThumbUrl ? getDisplayMediaSrc(effThumbUrl) : "";
                  return `
                    <div class="bs-slot-tile${st.status === "empty" ? " is-empty" : ""}${isSel ? " is-selected" : ""}" data-bs-slot="${slot.key}" role="checkbox" aria-checked="${isSel ? "true" : "false"}" tabindex="0">
                      <div class="bs-slot-top">
                        <span class="bs-slot-check">${isSel ? "✓" : ""}</span>
                        <span class="bs-slot-state is-${st.status}">${hasCustomCrop ? "✓ Skaliert" : esc(st.label)}</span>
                      </div>
                      <div class="bs-slot-thumb">
                        ${effThumbUrl
                          ? `<img src="${esc(thumbSrc)}" data-cloud-src="${esc(effThumbUrl)}" style="${cropImgStyle(slotCrop, slot.key)}" alt="${esc(slot.label)}">`
                          : `<span>${slot.icon} Noch leer</span>`}
                      </div>
                      <div class="bs-slot-name">${slot.icon} ${esc(slot.label)}</div>
                      <div class="bs-slot-meta">
                        <span>${esc(slot.size)}${isAppOnly ? " · " : ""}</span>
                        <span class="bs-slot-mini-btns">
                          ${effThumbUrl ? `<button type="button" class="bs-slot-icon-btn" data-bs-scale="${slot.key}" title="Diesen Bereich einzeln skalieren">Zuschnitt</button>` : ""}
                          <button type="button" class="bs-slot-icon-btn" data-bs-eye="${slot.key}" title="In 1:1 Vorschau anzeigen">Vorschau</button>
                          ${st.status !== "empty" ? `<button type="button" class="bs-slot-icon-btn" data-bs-edit="${slot.key}" title="Aktuellen Banner bearbeiten">Bearbeiten</button>` : ""}
                          ${st.status !== "empty" ? `<button type="button" class="bs-slot-icon-btn" data-bs-clear="${slot.key}" title="Platz leeren">✕</button>` : ""}
                        </span>
                      </div>
                    </div>
                  `;
                }).join("") : `<div class="ac-empty-hint" style="grid-column:1/-1;">Alle festen App-Banner-Plätze sind aktuell belegt!</div>`}
              </div>

              ${(state.courses.length || state.challenges.length) ? `
                <details class="bs-extra-targets" ${(bannerDraft.selectedCourses.size || bannerDraft.selectedChallenges.size) ? "open" : ""}>
                  <summary>
                    <span>Auch auf Kurse &amp; Wettkämpfe legen ${counts.emptyCourses + counts.emptyChallenges > 0 ? `(${counts.emptyCourses + counts.emptyChallenges} noch ohne Banner)` : "(alle belegt)"}</span>
                    <span>${bannerDraft.selectedCourses.size + bannerDraft.selectedChallenges.size} gewählt ▾</span>
                  </summary>
                  ${state.courses.length ? `
                    <div style="margin-top:8px;font-size:11px;font-weight:800;opacity:0.75;">Kurse (${state.courses.length})</div>
                    <div class="bs-extra-list">
                      ${state.courses.map(c => {
                        const cid = c.id || c.docId;
                        const hasBan = !!String(c.bannerImageUrl || c.imageUrl || "").trim();
                        const isSel = bannerDraft.selectedCourses.has(cid);
                        return `<button type="button" class="bs-extra-pill${!hasBan ? " is-empty" : ""}${isSel ? " is-selected" : ""}" data-bs-course="${esc(cid)}">${isSel ? "✓" : (!hasBan ? "" : "●")} ${esc(c.title || "Kurs")}${!hasBan ? " (Leer)" : ""}</button>`;
                      }).join("")}
                    </div>
                  ` : ""}
                  ${state.challenges.length ? `
                    <div style="margin-top:10px;font-size:11px;font-weight:800;opacity:0.75;">Wettkämpfe / Challenges (${state.challenges.length})</div>
                    <div class="bs-extra-list">
                      ${state.challenges.map(c => {
                        const chid = c.id || c.docId;
                        const hasBan = !!String(c.bannerImageUrl || c.imageUrl || "").trim();
                        const isSel = bannerDraft.selectedChallenges.has(chid);
                        return `<button type="button" class="bs-extra-pill${!hasBan ? " is-empty" : ""}${isSel ? " is-selected" : ""}" data-bs-challenge="${esc(chid)}">${isSel ? "✓" : (!hasBan ? "" : "●")} ${esc(c.title || "Wettkampf")}${!hasBan ? " (Leer)" : ""}</button>`;
                      }).join("")}
                    </div>
                  ` : ""}
                </details>
              ` : ""}
            </div>

            <!-- COMPOSER: Banner-Bild / GIF + kontextsensitive Optionen -->
            <form class="bs-composer" id="acNewsForm">
              <div class="bs-step-head">
                <span class="bs-step-title"><span class="bs-step-num">1</span> Banner-Foto / animiertes GIF &amp; Inhalt</span>
                <label class="wb-check-row" style="margin:0;">
                  <input type="checkbox" id="acNewsActive" ${bannerDraft.isActive !== false ? "checked" : ""}> Direkt aktiv schalten
                </label>
              </div>

              <div class="bs-dropzone" id="bsDropzone">
                <div class="bs-media-preview">
                  <img id="acNewsImgPrev" src="${esc(previewSrc)}" data-cloud-src="${esc(bannerDraft.imageUrl)}" style="${bannerDraft.imageUrl ? "" : "display:none;"}" alt="Banner Vorschau">
                  <span id="bsMediaEmptyLbl" style="${bannerDraft.imageUrl ? "display:none;" : ""}">Foto / GIF<br>hier ablegen</span>
                </div>
                <div class="bs-media-controls">
                  <input type="text" id="acNewsImgUrl" placeholder="Bild- / GIF-URL (https://..., Base64 oder Upload)" value="${esc(bannerDraft.imageUrl)}">
                  <div class="bs-media-btn-row">
                    <label class="wb-upload-chip" style="margin:0;">Foto / GIF hochladen (bis 25 MB)<input type="file" id="acNewsImgFile" accept="image/*" style="display:none;"></label>
                    <button type="button" class="bs-chip-btn" id="bsCropMediaBtn">Jeden Bereich einzeln skalieren</button>
                  </div>
                </div>
              </div>

              ${bannerDraft.selectedSlots.size > 0 ? `
                <div class="bs-slot-fit-panel" id="bsSlotFitPanel">
                  <div class="bs-slot-fit-head">
                    <strong>Darstellungsmodus &amp; Hintergrund pro gewähltem Platz</strong>
                    <small>App-Neustart nutzt standardmäßig <b>Ganz zeigen (Fit)</b> + <code>1080×2400</code>-Canvas für statische Bilder (GIFs bleiben animiert).</small>
                  </div>
                  <div class="bs-slot-fit-list">
                    ${Array.from(bannerDraft.selectedSlots).map(sk => {
                      const slotMeta = BANNER_SLOTS.find(x => x.key === sk);
                      const eff = getEffectiveSlotCrop(sk, bannerDraft.perSlotCrops[sk]);
                      const isContain = eff.fit === "contain";
                      return `
                        <div class="bs-slot-fit-row" data-bs-fit-row="${sk}">
                          <span class="bs-slot-fit-label">${slotMeta ? `${slotMeta.icon} ${esc(slotMeta.label)}` : esc(sk)}</span>
                          <div class="bs-fit-toggle" role="group" aria-label="Darstellungsmodus für ${esc(slotMeta ? slotMeta.label : sk)}">
                            <button type="button" class="bs-fit-btn${isContain ? " active" : ""}" data-bs-set-fit="${sk}" data-fit="contain">Ganz zeigen (Fit)</button>
                            <button type="button" class="bs-fit-btn${!isContain ? " active" : ""}" data-bs-set-fit="${sk}" data-fit="cover">Füllen (Crop)</button>
                          </div>
                          <label class="bs-fit-bg-pick" title="Hintergrundfarbe im Fit-Modus">
                            <span>Rand</span>
                            <input type="color" data-bs-set-bg="${sk}" value="${esc(eff.bgColor || (sk === "startup" ? "#000000" : "#14141c"))}">
                          </label>
                          <button type="button" class="bs-chip-btn" data-bs-panel-scale="${sk}" title="Im Vollbild-Skalierer mit Safe-Zone anpassen">Zuschnitt</button>
                        </div>
                      `;
                    }).join("")}
                  </div>
                </div>
              ` : ""}

              <div class="bs-aspect-warnings" id="bsAspectWarnings"></div>

              ${showNewsFields ? `
                <div class="ac-grid-2">
                  <div class="wb-field">
                    <label>News-Titel (für Home-Rotator) *</label>
                    <input type="text" id="acNewsTitle" placeholder="z. B. Sommer-Aktion: 2 Monate gratis!" value="${esc(bannerDraft.title)}">
                  </div>
                  <div class="wb-field">
                    <label>Design-Thema (DashboardThemes)</label>
                    <select id="acNewsTheme">
                      ${Object.keys(DASHBOARD_THEMES).map(t => `<option value="${esc(t)}" ${bannerDraft.theme === t ? "selected" : ""}>${esc(t)}</option>`).join("")}
                    </select>
                  </div>
                </div>
                <div class="wb-field">
                  <label>News-Beschreibung (Home-Rotator &amp; Detailseite)</label>
                  <textarea id="acNewsContent" rows="2" placeholder="Kurzer Text für das Home-Dashboard…">${esc(bannerDraft.content)}</textarea>
                </div>
                <div class="ac-grid-2">
                  <div class="wb-field">
                    <label>Anzeigen ab (optional)</label>
                    <input type="date" id="acNewsStart" value="${esc(bannerDraft.startIso)}">
                  </div>
                  <div class="wb-field">
                    <label>Anzeigen bis (optional)</label>
                    <input type="date" id="acNewsEnd" value="${esc(bannerDraft.endIso)}">
                  </div>
                </div>
              ` : ""}

              ${showTrainText ? `
                <div class="wb-field">
                  <label>Training-Banner Unterzeile (optional, erscheint im dunklen Balken unten)</label>
                  <input type="text" id="bsTrainTextInput" placeholder="z. B. Neue HIIT-Kurse ab Montag!" value="${esc(bannerDraft.trainingText)}">
                </div>
              ` : ""}

              ${showStartupDur ? `
                <div class="wb-field">
                  <label>App-Neustart Anzeigedauer (800–5000 ms, inkl. 300ms Fade-In)</label>
                  <input type="number" id="bsStartupDurInput" min="800" max="5000" step="100" value="${Math.max(800, Math.min(5000, Number(bannerDraft.startupDurationMs || 1500)))}">
                </div>
              ` : ""}

              <div class="ac-form-actions">
                <span class="ac-empty-hint">
                  Tipp: Klicke rechts in der <strong>1:1 Vorschau</strong> auf beliebige Banner-Plätze, um sie zur Mehrfach-Auswahl hinzuzufügen!
                </span>
                <button type="submit" class="onboarding-btn-primary wt-preview-btn" id="bsPublishBtn" ${selCount === 0 ? "disabled" : ""}>
                  Auf ${selCount} ausgewählten ${selCount === 1 ? "Platz" : "Plätzen"} veröffentlichen
                </button>
              </div>
            </form>

            <!-- Bestehende News-Einträge im Home-Rotator -->
            ${state.news.length ? `
              <div class="bs-status-card">
                <div class="bs-status-head">
                  <div class="bs-status-title-wrap">
                    <h4>Bestehende Home-Rotator News (${state.news.length})</h4>
                  </div>
                </div>
                <div class="bs-news-list">
                  ${state.news.map(n => `
                    <button type="button" class="ac-item-pill${bannerDraft.editingNewsId === n.id ? " active" : ""}" data-bs-edit-news="${esc(n.id)}">
                      <span class="ac-dot ${n.isActive !== false ? "on" : "off"}"></span>
                      <span>${esc(n.title || "Ohne Titel")}</span>
                      <span data-bs-del-news="${esc(n.id)}" title="News löschen" style="margin-left:4px;opacity:0.7;">✕</span>
                    </button>
                  `).join("")}
                </div>
              </div>
            ` : ""}
          </div>
        `;

        hydrateCanvasMedia(pane);

        // "+ Neuer Banner" Button
        document.getElementById("bsNewBannerBtn")?.addEventListener("click", () => {
          resetBannerDraft(null);
          renderEditorPane();
          syncMiniPreview(false);
          setToast("Neuer Banner gestartet – lade ein Bild/GIF hoch und wähle beliebig viele Plätze aus!");
        });

        // Filter & Schnell-Auswahl
        document.getElementById("bsFilterEmptyBtn")?.addEventListener("click", () => {
          bannerDraft.onlyEmptyFilter = !bannerDraft.onlyEmptyFilter;
          renderEditorPane();
        });
        document.getElementById("bsSelectAllEmptyBtn")?.addEventListener("click", () => {
          BANNER_SLOTS.forEach(s => {
            if (getBannerSlotStatus(s.key).status === "empty") bannerDraft.selectedSlots.add(s.key);
          });
          renderEditorPane();
          syncMiniPreview(false);
          setToast(`✓ Alle leeren Plätze ausgewählt (${getSelectedBannerTargetCount()} Plätze aktiv).`);
        });
        document.getElementById("bsClearSelBtn")?.addEventListener("click", () => {
          bannerDraft.selectedSlots.clear();
          bannerDraft.selectedCourses.clear();
          bannerDraft.selectedChallenges.clear();
          renderEditorPane();
          syncMiniPreview(false);
        });

        // Slot-Karten (Multi-Select + Skalieren + Auge + Bearbeiten + Leeren)
        pane.querySelectorAll("[data-bs-slot]").forEach(tile => {
          tile.addEventListener("click", ev => {
            const scaleBtn = ev.target.closest("[data-bs-scale]");
            if (scaleBtn) {
              ev.stopPropagation();
              const sk = scaleBtn.getAttribute("data-bs-scale");
              if (!bannerDraft.selectedSlots.has(sk)) {
                bannerDraft.selectedSlots.add(sk);
              }
              openBannerStudioScaler(sk);
              return;
            }
            const eye = ev.target.closest("[data-bs-eye]");
            if (eye) {
              ev.stopPropagation();
              const sk = eye.getAttribute("data-bs-eye");
              const m = BANNER_SLOTS.find(x => x.key === sk);
              if (m) { androidScreenOverride = m.screen; syncMiniPreview(false); }
              return;
            }
            const editBtn = ev.target.closest("[data-bs-edit]");
            if (editBtn) {
              ev.stopPropagation();
              loadSlotIntoBannerDraft(editBtn.getAttribute("data-bs-edit"));
              return;
            }
            const clearBtn = ev.target.closest("[data-bs-clear]");
            if (clearBtn) {
              ev.stopPropagation();
              clearBannerSlotInCloud(clearBtn.getAttribute("data-bs-clear"));
              return;
            }
            toggleBannerSlotTarget(tile.getAttribute("data-bs-slot"), true);
          });
        });

        // Kurse & Wettkämpfe Extra-Ziele
        pane.querySelectorAll("[data-bs-course]").forEach(b => {
          b.addEventListener("click", () => toggleCourseBannerTarget(b.getAttribute("data-bs-course")));
        });
        pane.querySelectorAll("[data-bs-challenge]").forEach(b => {
          b.addEventListener("click", () => toggleChallengeBannerTarget(b.getAttribute("data-bs-challenge")));
        });

        // Bestehende News bearbeiten / löschen
        pane.querySelectorAll("[data-bs-edit-news]").forEach(b => {
          b.addEventListener("click", async ev => {
            const del = ev.target.closest("[data-bs-del-news]");
            if (del) {
              ev.stopPropagation();
              const delId = del.getAttribute("data-bs-del-news");
              const item = state.news.find(x => x.id === delId);
              if (!item || !confirm(`News „${item.title}“ wirklich löschen?`)) return;
              try {
                await global.FKCloud.deleteAppNews(delId);
                state.news = state.news.filter(x => x.id !== delId);
                if (bannerDraft.editingNewsId === delId) bannerDraft.editingNewsId = null;
                renderCategorySidebar(); renderEditorPane(); syncMiniPreview(false);
                setToast(`✓ News „${item.title}“ gelöscht.`);
              } catch (err) { setToast("Fehler: " + err.message, true); }
              return;
            }
            const nid = b.getAttribute("data-bs-edit-news");
            const item = state.news.find(x => x.id === nid);
            if (!item) return;
            bannerDraft.editingNewsId = item.id;
            bannerDraft.imageUrl = item.imageUrl || "";
            bannerDraft.title = item.title || "";
            bannerDraft.content = item.content || "";
            bannerDraft.theme = item.theme || "Aktion";
            bannerDraft.startIso = toDateInputVal(item.startTime);
            bannerDraft.endIso = toDateInputVal(item.endTime);
            bannerDraft.isActive = item.isActive !== false;
            bannerDraft.selectedSlots = new Set(["home_rotator"]);
            androidScreenOverride = "home";
            renderEditorPane();
            syncMiniPreview(false);
          });
        });

        // Seitenverhältnis-Warnung für alle gewählten Plätze im Füllen-(Crop)-Modus prüfen
        const refreshBannerStudioAspectWarnings = () => {
          const warnBox = document.getElementById("bsAspectWarnings");
          const prevImg = document.getElementById("acNewsImgPrev");
          if (!warnBox) return;
          const tools = global.FKContentEditorTools;
          if (!tools || typeof tools.checkAspectRatioWarning !== "function" || !bannerDraft.imageUrl) {
            warnBox.innerHTML = "";
            return;
          }
          const natW = prevImg ? Number(prevImg.naturalWidth || 0) : 0;
          const natH = prevImg ? Number(prevImg.naturalHeight || 0) : 0;
          if (!natW || !natH) {
            warnBox.innerHTML = "";
            return;
          }
          const warns = [];
          bannerDraft.selectedSlots.forEach(sk => {
            const eff = getEffectiveSlotCrop(sk, bannerDraft.perSlotCrops[sk]);
            const res = tools.checkAspectRatioWarning(natW, natH, sk, eff.fit, previewPhoneKey);
            if (res && res.warn) warns.push(res);
          });
          if (!warns.length) {
            warnBox.innerHTML = "";
            return;
          }
          warnBox.innerHTML = warns.map(w => `
            <div class="ac-crop-aspect-warn">
              <span>${esc(w.message)}</span>
              <button type="button" class="ac-warn-fix-btn" data-bs-fix-fit="${esc(w.slotKey)}">→ Auf „Ganz zeigen (Fit)“ umstellen</button>
            </div>
          `).join("");
          warnBox.querySelectorAll("[data-bs-fix-fit]").forEach(btn => {
            btn.addEventListener("click", () => {
              const sk = btn.getAttribute("data-bs-fix-fit");
              const cur = getEffectiveSlotCrop(sk, bannerDraft.perSlotCrops[sk]);
              bannerDraft.perSlotCrops[sk] = Object.assign({}, cur, { fit: "contain" });
              delete bannerDraft.perSlotUrls[sk];
              renderEditorPane();
              syncMiniPreview(false);
              setToast("✓ Darstellungsmodus auf „Ganz zeigen (Fit)“ umgestellt – nichts wird abgeschnitten.");
            });
          });
        };

        // Per-Slot Fit/Crop & Hintergrundfarbe direkt im Banner-Studio umschalten
        pane.querySelectorAll("[data-bs-set-fit]").forEach(btn => {
          btn.addEventListener("click", () => {
            const sk = btn.getAttribute("data-bs-set-fit");
            const nextFit = btn.getAttribute("data-fit") === "contain" ? "contain" : "cover";
            const cur = getEffectiveSlotCrop(sk, bannerDraft.perSlotCrops[sk]);
            bannerDraft.perSlotCrops[sk] = Object.assign({}, cur, { fit: nextFit });
            delete bannerDraft.perSlotUrls[sk];
            renderEditorPane();
            syncMiniPreview(false);
          });
        });
        pane.querySelectorAll("[data-bs-set-bg]").forEach(inp => {
          inp.addEventListener("input", () => {
            const sk = inp.getAttribute("data-bs-set-bg");
            const cur = getEffectiveSlotCrop(sk, bannerDraft.perSlotCrops[sk]);
            bannerDraft.perSlotCrops[sk] = Object.assign({}, cur, { bgColor: inp.value || "#000000" });
            delete bannerDraft.perSlotUrls[sk];
            syncMiniPreview(false);
          });
        });
        pane.querySelectorAll("[data-bs-panel-scale]").forEach(btn => {
          btn.addEventListener("click", () => openBannerStudioScaler(btn.getAttribute("data-bs-panel-scale")));
        });

        const prevImgEl = document.getElementById("acNewsImgPrev");
        if (prevImgEl) {
          prevImgEl.addEventListener("load", refreshBannerStudioAspectWarnings);
          if (prevImgEl.complete && prevImgEl.naturalWidth) refreshBannerStudioAspectWarnings();
        }

        // Bild-Upload, Drag & Drop und Cropper
        const updateDraftImg = url => {
          const next = String(url || "").trim();
          if (next !== bannerDraft.imageUrl) {
            bannerDraft.perSlotUrls = {};
          }
          bannerDraft.imageUrl = next;
          const prev = document.getElementById("acNewsImgPrev");
          const emptyLbl = document.getElementById("bsMediaEmptyLbl");
          const disp = getDisplayMediaSrc(bannerDraft.imageUrl);
          if (prev) {
            if (bannerDraft.imageUrl) { prev.src = disp; prev.setAttribute("data-cloud-src", bannerDraft.imageUrl); prev.style.display = "block"; }
            else { prev.removeAttribute("src"); prev.style.display = "none"; }
          }
          if (emptyLbl) emptyLbl.style.display = bannerDraft.imageUrl ? "none" : "";
          hydrateCanvasMedia(pane);
          refreshBannerStudioAspectWarnings();
          syncMiniPreview(false);
        };

        document.getElementById("acNewsImgUrl")?.addEventListener("input", e => updateDraftImg(e.target.value));
        document.getElementById("acNewsImgFile")?.addEventListener("change", async e => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          setToast(`Medium „${file.name}“ wird für die Cloud optimiert…`);
          try {
            const url = await readAndOptimizeBannerFile(file);
            const inp = document.getElementById("acNewsImgUrl");
            if (inp) inp.value = url;
            updateDraftImg(url);
            setToast(`✓ „${file.name}“ geladen – wähle jetzt beliebig viele Ziel-Plätze in Liste oder Vorschau!`);
          } catch (err) { setToast(err.message || "Upload-Fehler", true); }
        });

        const dz = document.getElementById("bsDropzone");
        if (dz) {
          dz.addEventListener("dragover", ev => { ev.preventDefault(); dz.classList.add("is-dragover"); });
          dz.addEventListener("dragleave", () => dz.classList.remove("is-dragover"));
          dz.addEventListener("drop", async ev => {
            ev.preventDefault();
            dz.classList.remove("is-dragover");
            const file = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
            if (!file) return;
            try {
              const url = await readAndOptimizeBannerFile(file);
              const inp = document.getElementById("acNewsImgUrl");
              if (inp) inp.value = url;
              updateDraftImg(url);
              setToast(`✓ „${file.name}“ per Drag & Drop übernommen!`);
            } catch (err) { setToast(err.message || "Upload-Fehler", true); }
          });
        }

        document.getElementById("bsCropMediaBtn")?.addEventListener("click", () => {
          openBannerStudioScaler();
        });

        // Live-Bindung aller Text/Option-Felder
        document.getElementById("acNewsActive")?.addEventListener("change", e => { bannerDraft.isActive = !!e.target.checked; syncMiniPreview(false); });
        document.getElementById("acNewsTitle")?.addEventListener("input", e => { bannerDraft.title = e.target.value; syncMiniPreview(false); });
        document.getElementById("acNewsContent")?.addEventListener("input", e => { bannerDraft.content = e.target.value; syncMiniPreview(false); });
        document.getElementById("acNewsTheme")?.addEventListener("change", e => { bannerDraft.theme = e.target.value; syncMiniPreview(false); });
        document.getElementById("acNewsStart")?.addEventListener("change", e => { bannerDraft.startIso = e.target.value; });
        document.getElementById("acNewsEnd")?.addEventListener("change", e => { bannerDraft.endIso = e.target.value; });
        document.getElementById("bsTrainTextInput")?.addEventListener("input", e => { bannerDraft.trainingText = e.target.value; syncMiniPreview(false); });
        document.getElementById("bsStartupDurInput")?.addEventListener("input", e => { bannerDraft.startupDurationMs = Number(e.target.value || 1500); syncMiniPreview(false); });

        document.getElementById("acNewsForm")?.addEventListener("submit", async e => {
          e.preventDefault();
          await publishBannerDraftToTargets();
        });
        return;
      }

      // ---- 1b. BANNER-WIDGETS & APIs (4 einheitliche Design-Modelle + API-Keys + Fitness-Widgets) ----
      if (cat === "widgets") {
        const d = state.dashboard || {};
        const curModel = d.bannerWidgetDesignModel || "fitness_dark";
        const curAccent = d.bannerWidgetAccentColor || "#FF0000";
        const apiCfg = getNormalizedApiCfg(d.widgetApiConfig);
        const widgets = normalizeWidgetsLocal(d.bannerWidgets);
        const models = getWidgetDesignModels();

        pane.innerHTML = `
          <form class="ac-form-card" id="acWidgetsForm">
            <div class="ac-pane-head">
              <div>
                <h3>Banner-Widgets &amp; APIs (Standard-Design)</h3>
                <p>Lege ein einheitliches Standard-Banner-Design aus 4 Modellen fest und verknüpfe es mit API-Keys (z. B. Studio-Wetter) sowie fitnessrelevanten Studio-Widgets.</p>
              </div>
              <span class="ac-cloud-pill is-online">${widgets.filter(w => w.enabled).length} / ${widgets.length} Widgets aktiv</span>
            </div>

            <div class="ac-form-title">1. Einheitliches Standard-Banner Design-Modell (4 Modelle)</div>
            <div class="ac-wg-models-grid">
              ${models.map(m => buildModelPreviewCardHtml(m, curAccent, m.id === curModel)).join("")}
            </div>

            <div class="ac-grid-2" style="margin-top:10px;">
              <div class="wb-field">
                <label>Globale Widget-Akzentfarbe</label>
                <div style="display:flex;align-items:center;gap:10px;">
                  <input type="color" id="acWgAccentColor" value="${esc(curAccent)}" style="height:38px;width:72px;">
                  <small class="ac-empty-hint">Steuert Rahmen, Highlight-Leisten &amp; Badges in Android &amp; WebApp</small>
                </div>
              </div>
              <div class="wb-field">
                <label>Rotator-Wechselzeit (Sekunden)</label>
                <input type="number" id="acWgRotSec" min="3" max="60" value="${Number(d.rotatorIntervalSec || 8)}">
              </div>
            </div>

            <hr class="ac-divider">
            <div class="ac-form-title">2. API-Keys &amp; Wetter-/Daten-Schnittstelle (Cloud-gesteuert)</div>
            <div class="ac-grid-3">
              <div class="wb-field">
                <label>Wetter-API Quelle</label>
                <select id="acWgWeatherProvider">
                  <option value="openweathermap" ${apiCfg.weatherProvider === "openweathermap" ? "selected" : ""}>OpenWeatherMap (mit API-Key)</option>
                  <option value="open_meteo" ${apiCfg.weatherProvider === "open_meteo" ? "selected" : ""}>Open-Meteo (ohne API-Key)</option>
                </select>
              </div>
              <div class="wb-field">
                <label>Wetter API-Key (OpenWeatherMap)</label>
                <div style="display:flex;gap:6px;">
                  <input type="password" id="acWgWeatherApiKey" placeholder="z. B. 8e8239e9..." value="${esc(apiCfg.weatherApiKey)}" autocomplete="off" style="flex:1;">
                  <button type="button" class="bs-chip-btn" id="acWgToggleKeyBtn" title="API-Key anzeigen/verbergen" aria-pressed="false" aria-label="API-Key anzeigen oder verbergen" style="display:grid;place-items:center;padding:6px 10px;"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg></button>
                </div>
              </div>
              <div class="wb-field">
                <label>Temperatur-Einheit</label>
                <select id="acWgWeatherUnits">
                  <option value="metric" ${apiCfg.weatherUnits !== "imperial" ? "selected" : ""}>Celsius (°C · metrisch)</option>
                  <option value="imperial" ${apiCfg.weatherUnits === "imperial" ? "selected" : ""}>Fahrenheit (°F · imperial)</option>
                </select>
              </div>
            </div>

            <label class="wb-check-row" style="margin:6px 0 10px;">
              <input type="checkbox" id="acWgWeatherFallback" ${apiCfg.weatherFallbackToOpenMeteo ? "checked" : ""}>
              Open-Meteo als automatischen Live-Fallback nutzen, falls kein OpenWeatherMap-Key hinterlegt ist
            </label>
            <details style="margin:0 0 10px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-size:12px;line-height:1.45;color:#1e293b;">
              <summary style="cursor:pointer;font-weight:700;color:#0f172a;">Wo finde ich den OpenWeatherMap API-Key? (Anleitung &amp; Direktlinks)</summary>
              <ol style="margin:6px 0 5px 18px;padding:0;">
                <li>Bei <a href="https://home.openweathermap.org/users/sign_up" target="_blank" rel="noopener noreferrer" style="color:#dc2626;font-weight:600;">OpenWeatherMap registrieren / anmelden</a>.</li>
                <li>Direkt zu <a href="https://home.openweathermap.org/api_keys" target="_blank" rel="noopener noreferrer" style="color:#dc2626;font-weight:600;">My API keys</a> wechseln und den Standard-Key kopieren (oder neuen Namen eingeben → <strong>Generate</strong>).</li>
                <li>Key oben eintragen und speichern (Hinweis: neue OpenWeatherMap-Keys brauchen bis zu 15–120 Minuten zur Aktivierung; solange springt Open-Meteo automatisch ein).</li>
              </ol>
              <div style="color:#475569;font-size:11.5px;">
                <strong>Verlängerung &amp; Tarif:</strong> Der kostenlose Free-API-Key läuft nicht ab. Für höhere Abruf-Limits Tarif unter <a href="https://home.openweathermap.org/billing_plans" target="_blank" rel="noopener noreferrer" style="color:#dc2626;font-weight:600;">OpenWeatherMap Billing Plans</a> prüfen.
              </div>
            </details>

            <div class="ac-grid-2">
              <div class="wb-field">
                <label>Optionale Custom Feed / Fitness-API URL</label>
                <input type="text" id="acWgCustomFeedUrl" placeholder="https://api.dein-studio.de/..." value="${esc(apiCfg.customFeedUrl)}">
              </div>
              <div class="wb-field">
                <label>Custom API-Key (optional)</label>
                <input type="password" id="acWgCustomFeedKey" placeholder="Bearer / API-Key" value="${esc(apiCfg.customFeedApiKey)}" autocomplete="off">
              </div>
            </div>

            <div class="ac-wg-test-row">
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="acTestWeatherApiBtn">Wetter-API jetzt live testen</button>
              <span id="acWeatherTestOut" class="ac-empty-hint">${liveWeatherPreviewSample && liveWeatherPreviewSample.ok ? `✓ ${esc(liveWeatherPreviewSample.studio)}: ${esc(liveWeatherPreviewSample.tempLabel)} · ${esc(liveWeatherPreviewSample.condition)} (${esc(liveWeatherPreviewSample.provider)})` : "Prüft Live-Wetterdaten für das erste Studio mit deiner Cloud-Konfiguration."}</span>
            </div>

            <hr class="ac-divider">
            <div class="ac-form-title">3. Fitnessstudio-Banner-Widgets (Reihenfolge, Status &amp; Inhalte)</div>
            <div class="ac-wg-list" id="acWgListContainer">
              ${widgets.map((w, idx) => `
                <div class="ac-wg-row${w.enabled ? " is-enabled" : ""}" data-wg-idx="${idx}">
                  <div class="ac-wg-row-head">
                    <label class="wb-check-row" style="margin:0;font-weight:800;">
                      <input type="checkbox" data-wg-enable="${idx}" ${w.enabled ? "checked" : ""}>
                      <span>${esc(w.icon)} ${esc(w.label)}</span>
                    </label>
                    <span class="ac-log-badge">${esc(w.apiSource)}</span>
                    <div class="ac-wg-order-btns">
                      <button type="button" class="bs-chip-btn" data-wg-up="${idx}" ${idx === 0 ? "disabled" : ""} title="Nach oben">↑</button>
                      <button type="button" class="bs-chip-btn" data-wg-down="${idx}" ${idx === widgets.length - 1 ? "disabled" : ""} title="Nach unten">↓</button>
                    </div>
                  </div>
                  <div class="ac-wg-row-fields">
                    <div class="wb-field"><label>Banner-Titel</label><input type="text" data-wg-title="${idx}" value="${esc(w.title)}"></div>
                    <div class="wb-field"><label>Untertitel / Hinweis</label><input type="text" data-wg-sub="${idx}" value="${esc(w.subtitle)}"></div>
                    <div class="wb-field"><label>Akzent</label><input type="color" data-wg-color="${idx}" value="${esc(w.accentColor || curAccent)}" style="height:36px;width:54px;"></div>
                  </div>
                  ${w.type === "training_streak" ? `
                    <div class="wb-field" style="max-width:220px;">
                      <label>Wochenziel (Check-Ins pro Woche)</label>
                      <input type="number" min="1" max="14" data-wg-goal="${idx}" value="${Math.max(1, Number(w.weeklyGoal || 3))}">
                    </div>
                  ` : ""}
                  ${w.type === "studio_tip" ? `
                    <div class="wb-field">
                      <label>Tipp-Inhalt (erscheint nur wenn ausgefüllt &amp; Widget aktiv)</label>
                      <textarea rows="2" data-wg-custom="${idx}" placeholder="z. B. Diese Woche Fokus auf Grundübungen &amp; saubere Technik!">${esc(w.customText || d.tipOfTheDayContent || "")}</textarea>
                    </div>
                  ` : ""}
                </div>
              `).join("")}
            </div>

            <div class="ac-form-actions">
              <span class="ac-empty-hint">Version v${Number(d.contentVersion || 1)} · Gilt sofort für Android App &amp; WebApp</span>
              <button type="submit" class="onboarding-btn-primary wt-preview-btn" id="acSaveWidgetsBtn">Banner-Widgets, Design-Modell &amp; API-Keys in Cloud speichern</button>
            </div>
          </form>
        `;

        pane.querySelectorAll("[data-select-model]").forEach(btn => {
          btn.addEventListener("click", () => {
            state.dashboard.bannerWidgetDesignModel = btn.getAttribute("data-select-model") || "fitness_dark";
            renderEditorPane();
            syncMiniPreview(false);
            setToast(`✓ Design-Modell gewechselt: ${btn.querySelector("strong")?.textContent || state.dashboard.bannerWidgetDesignModel}`);
          });
        });

        document.getElementById("acWgToggleKeyBtn")?.addEventListener("click", () => {
          const btn = document.getElementById("acWgToggleKeyBtn");
          const ki = document.getElementById("acWgWeatherApiKey");
          if (!ki || !btn) return;
          const isHiddenNow = ki.type !== "password";
          ki.type = isHiddenNow ? "password" : "text";
          btn.setAttribute("aria-pressed", isHiddenNow ? "false" : "true");
          btn.innerHTML = isHiddenNow
            ? `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>`
            : `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a21.77 21.77 0 0 1 5.06-5.94"/><path d="M9.9 4.24A10.94 10.94 0 0 1 12 5c7 0 11 7 11 7a21.8 21.8 0 0 1-3.17 4.35"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
        });

        document.getElementById("acTestWeatherApiBtn")?.addEventListener("click", async () => {
          const outEl = document.getElementById("acWeatherTestOut");
          const btn = document.getElementById("acTestWeatherApiBtn");
          if (btn) { btn.disabled = true; btn.textContent = "Lädt…"; }
          try {
            const firstStudio = state.studios[0] || { name: "Bergheim", latitude: 50.9547, longitude: 6.6394 };
            const testCfg = getNormalizedApiCfg({
              weatherProvider: readVal("acWgWeatherProvider"),
              weatherApiKey: readVal("acWgWeatherApiKey"),
              weatherUnits: readVal("acWgWeatherUnits"),
              weatherFallbackToOpenMeteo: readChecked("acWgWeatherFallback", true)
            });
            const res = await global.FKCloud.fetchStudioWeatherForWidget(firstStudio, testCfg);
            liveWeatherPreviewSample = res;
            if (res && res.ok) {
              if (outEl) outEl.textContent = `✓ ${res.studio}: ${res.emoji} ${res.tempLabel} · ${res.condition} (${res.provider})`;
              renderEditorPane();
              syncMiniPreview(false);
            } else {
              if (outEl) outEl.textContent = `Fehler: ${(res && res.error) || "Abruf fehlgeschlagen"}`;
            }
          } catch (err) {
            if (outEl) outEl.textContent = "Fehler: " + (err && err.message ? err.message : err);
          } finally {
            if (btn) { btn.disabled = false; btn.textContent = "Wetter-API jetzt live testen"; }
          }
        });

        const syncWidgetRowsFromDom = () => {
          const curList = normalizeWidgetsLocal(state.dashboard.bannerWidgets);
          curList.forEach((w, idx) => {
            const en = pane.querySelector(`[data-wg-enable="${idx}"]`);
            const ti = pane.querySelector(`[data-wg-title="${idx}"]`);
            const su = pane.querySelector(`[data-wg-sub="${idx}"]`);
            const co = pane.querySelector(`[data-wg-color="${idx}"]`);
            const go = pane.querySelector(`[data-wg-goal="${idx}"]`);
            const cu = pane.querySelector(`[data-wg-custom="${idx}"]`);
            if (en) w.enabled = !!en.checked;
            if (ti) w.title = ti.value.trim() || w.label;
            if (su) w.subtitle = su.value.trim();
            if (co) w.accentColor = co.value || "#FF0000";
            if (go) w.weeklyGoal = Math.max(1, Math.min(14, Number(go.value || 3)));
            if (cu) w.customText = cu.value.trim();
          });
          state.dashboard.bannerWidgets = curList;
          state.dashboard.bannerWidgetAccentColor = readVal("acWgAccentColor") || "#FF0000";
          state.dashboard.rotatorIntervalSec = Math.max(3, Math.min(60, Number(readVal("acWgRotSec") || 8)));
          state.dashboard.widgetApiConfig = getNormalizedApiCfg({
            weatherProvider: readVal("acWgWeatherProvider"),
            weatherApiKey: readVal("acWgWeatherApiKey"),
            weatherUnits: readVal("acWgWeatherUnits"),
            weatherFallbackToOpenMeteo: readChecked("acWgWeatherFallback", true),
            customFeedUrl: readVal("acWgCustomFeedUrl"),
            customFeedApiKey: readVal("acWgCustomFeedKey")
          });
        };

        pane.querySelectorAll("[data-wg-up], [data-wg-down]").forEach(btn => {
          btn.addEventListener("click", () => {
            syncWidgetRowsFromDom();
            const isUp = btn.hasAttribute("data-wg-up");
            const idx = Number(btn.getAttribute(isUp ? "data-wg-up" : "data-wg-down"));
            const arr = normalizeWidgetsLocal(state.dashboard.bannerWidgets);
            const swapWith = isUp ? idx - 1 : idx + 1;
            if (swapWith < 0 || swapWith >= arr.length) return;
            const tmp = arr[idx];
            arr[idx] = arr[swapWith];
            arr[swapWith] = tmp;
            arr.forEach((w, i) => { w.order = i; });
            state.dashboard.bannerWidgets = arr;
            renderEditorPane();
            syncMiniPreview(false);
          });
        });

        pane.querySelectorAll("[data-wg-enable], [data-wg-title], [data-wg-sub], [data-wg-color], [data-wg-goal], [data-wg-custom], #acWgAccentColor, #acWgRotSec, #acWgWeatherProvider, #acWgWeatherApiKey, #acWgWeatherUnits, #acWgWeatherFallback").forEach(el => {
          el.addEventListener(el.type === "checkbox" || el.tagName === "SELECT" ? "change" : "input", () => {
            syncWidgetRowsFromDom();
            syncMiniPreview(false);
          });
        });

        document.getElementById("acWidgetsForm")?.addEventListener("submit", async e => {
          e.preventDefault();
          syncWidgetRowsFromDom();
          const btn = document.getElementById("acSaveWidgetsBtn");
          const cfg = Object.assign({}, state.dashboard, {
            contentVersion: Number(state.dashboard.contentVersion || 1) + 1
          });
          if (btn) { btn.disabled = true; btn.textContent = "Speichert in Cloud…"; }
          try {
            state.dashboard = await global.FKCloud.saveAppDashboardConfig(cfg);
            await logCloudChange("Banner-Widgets & APIs", "Veröffentlicht", `Modell: ${state.dashboard.bannerWidgetDesignModel}`);
            renderCategorySidebar();
            renderEditorPane();
            syncMiniPreview(false);
            setToast("✓ Banner-Widgets, Design-Modell & API-Keys in Firestore (admin_config) gespeichert!");
          } catch (err) {
            setToast("Cloud-Fehler: " + (err && err.message ? err.message : err), true);
            if (btn) { btn.disabled = false; btn.textContent = "Banner-Widgets, Design-Modell & API-Keys in Cloud speichern"; }
          }
        });
        return;
      }

      // ---- 2. TIPP DES TAGES & IN-APP-BANNER (admin_config/global_dashboard & app_content) ----
      if (cat === "dashboard") {
        const d = state.dashboard;
        pane.innerHTML = `
          <div class="ac-pane-head">
            <div>
              <h3>${meta.icon} ${esc(meta.label)}</h3>
              <p>${esc(meta.desc)} (Firestore: <code>admin_config/global_dashboard</code> &amp; <code>app_content</code>)</p>
            </div>
          </div>

          <form class="ac-form-card" id="acDashForm">
            <div class="ac-form-title">Home-Dashboard &amp; Tipp des Tages</div>
            <div class="ac-grid-2">
              <div class="wb-field">
                <label>Tipp-Überschrift</label>
                <input type="text" id="acTipTitle" value="${esc(d.tipOfTheDayTitle)}">
              </div>
              <div class="wb-field">
                <label>Rotator-Wechselzeit (Sekunden)</label>
                <input type="number" id="acRotSec" min="3" max="60" value="${Number(d.rotatorIntervalSec || 8)}">
              </div>
            </div>
            <div class="wb-field">
              <label>Tipp des Tages (Text)</label>
              <textarea id="acTipContent" rows="3">${esc(d.tipOfTheDayContent)}</textarea>
            </div>
            <div class="ac-grid-2">
              <div class="wb-field">
                <label>Begrüßungs-Unterzeile (Home)</label>
                <input type="text" id="acWelcomeSub" value="${esc(d.welcomeSubtext)}">
              </div>
              <div class="wb-field">
                <label>Tipp-Hintergrundfarbe</label>
                <input type="color" id="acTipColor" value="${esc(d.tipOfTheDayBgColor || "#2D1E05")}" style="height:38px;width:72px;">
              </div>
            </div>

            <hr class="ac-divider">
            <div class="ac-form-title">🆕 App-Rahmen &amp; Start-Banner (Obere Taskleiste, Login-Screen &amp; App-Neustart)</div>

            <label class="wb-check-row"><input type="checkbox" id="acTopHotbarOn" ${d.topHotbarBannerActive ? "checked" : ""}> 1. Obere Taskleiste (Top Hotbar · 44dp Foto/GIF statt Logo · Nur App) aktivieren</label>
            <div class="ac-banner-upload-row">
              <img id="acTopHotbarPrev" class="ac-mini-banner-prev" src="${esc(d.topHotbarBannerUrl)}" style="${d.topHotbarBannerUrl ? "" : "display:none;"}" alt="">
              <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
                <input type="text" id="acTopHotbarUrl" placeholder="https://..., GIF oder fkblob:// (topHotbarBannerUrl)" value="${esc(d.topHotbarBannerUrl)}">
                <div class="bs-media-btn-row">
                  <label class="wb-upload-chip" style="margin:0;">Top-Hotbar Foto / GIF hochladen<input type="file" id="acTopHotbarFile" accept="image/*" style="display:none;"></label>
                  <button type="button" class="bs-chip-btn" data-dash-scale="top_hotbar">Einzeln skalieren</button>
                </div>
              </div>
            </div>

            <label class="wb-check-row" style="margin-top:10px;"><input type="checkbox" id="acLoginBanOn" ${d.loginBannerActive ? "checked" : ""}> 2. Login-Screen Banner (140dp unter App-Version · Nur App) aktivieren</label>
            <div class="ac-banner-upload-row">
              <img id="acLoginBanPrev" class="ac-mini-banner-prev" src="${esc(d.loginBannerUrl)}" style="${d.loginBannerUrl ? "" : "display:none;"}" alt="">
              <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
                <input type="text" id="acLoginBanUrl" placeholder="https://..., GIF oder fkblob:// (loginBannerUrl)" value="${esc(d.loginBannerUrl)}">
                <div class="bs-media-btn-row">
                  <label class="wb-upload-chip" style="margin:0;">Login-Banner Foto / GIF hochladen<input type="file" id="acLoginBanFile" accept="image/*" style="display:none;"></label>
                  <button type="button" class="bs-chip-btn" data-dash-scale="login">Einzeln skalieren</button>
                </div>
              </div>
            </div>

            <label class="wb-check-row" style="margin-top:10px;"><input type="checkbox" id="acStartupBanOn" ${d.startupBannerActive ? "checked" : ""}> 3. App-Neustart / Startup-Effekt (Handy-Vollbild ~9:19.5 + 300ms Fade-In · Nur App) aktivieren</label>
            <div class="ac-banner-upload-row">
              <img id="acStartupBanPrev" class="ac-mini-banner-prev" src="${esc(d.startupBannerUrl)}" style="${d.startupBannerUrl ? "" : "display:none;"}" alt="">
              <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
                <input type="text" id="acStartupBanUrl" placeholder="https://..., GIF oder fkblob:// (startupBannerUrl)" value="${esc(d.startupBannerUrl)}">
                <div class="ac-grid-3" style="align-items:end;">
                  <div class="bs-media-btn-row">
                    <label class="wb-upload-chip" style="margin:0;">Startup Foto / GIF hochladen<input type="file" id="acStartupBanFile" accept="image/*" style="display:none;"></label>
                    <button type="button" class="bs-chip-btn" data-dash-scale="startup">Einzeln skalieren</button>
                  </div>
                  <div class="wb-field" style="margin:0;">
                    <label>Darstellungsmodus</label>
                    <select id="acStartupFit">
                      <option value="contain" ${(d.startupBannerFit || (d.startupBannerCrop && d.startupBannerCrop.fit) || "contain") === "contain" ? "selected" : ""}>Ganz zeigen (Fit) – Standard</option>
                      <option value="cover" ${(d.startupBannerFit || (d.startupBannerCrop && d.startupBannerCrop.fit)) === "cover" ? "selected" : ""}>Füllen (Crop)</option>
                    </select>
                  </div>
                  <div class="ac-grid-2" style="gap:6px;">
                    <div class="wb-field" style="margin:0;">
                      <label>Randfarbe</label>
                      <input type="color" id="acStartupBg" value="${esc(d.startupBannerBgColor || (d.startupBannerCrop && d.startupBannerCrop.bgColor) || "#000000")}">
                    </div>
                    <div class="wb-field" style="margin:0;">
                      <label>Dauer (ms)</label>
                      <input type="number" id="acStartupDurMs" min="800" max="5000" step="100" value="${Math.max(800, Math.min(5000, Number(d.startupDurationMs || 1500)))}">
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <hr class="ac-divider">
            <div class="ac-form-title">Home-Aktionsbanner &amp; Training-Banner</div>
            <label class="wb-check-row"><input type="checkbox" id="acHomeHeroOn" ${d.homeHeroBannerActive ? "checked" : ""}> Home Hero-Banner (150dp über Dashboard-Rotator) aktivieren</label>
            <div class="ac-banner-upload-row">
              <img id="acHomeHeroPrev" class="ac-mini-banner-prev" src="${esc(d.homeHeroBannerUrl)}" style="${d.homeHeroBannerUrl ? "" : "display:none;"}" alt="">
              <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
                <input type="text" id="acHomeHeroUrl" placeholder="https://... oder Bild hochladen" value="${esc(d.homeHeroBannerUrl)}">
                <div class="bs-media-btn-row">
                  <label class="wb-upload-chip" style="margin:0;">Home-Banner hochladen<input type="file" id="acHomeHeroFile" accept="image/*" style="display:none;"></label>
                  <button type="button" class="bs-chip-btn" data-dash-scale="home_hero">Einzeln skalieren</button>
                </div>
              </div>
            </div>

            <label class="wb-check-row" style="margin-top:8px;"><input type="checkbox" id="acTrainBanOn" ${d.trainingBannerActive ? "checked" : ""}> Training-Kopfbereich-Banner aktivieren</label>
            <div class="ac-banner-upload-row">
              <img id="acTrainBanPrev" class="ac-mini-banner-prev" src="${esc(d.trainingBannerUrl)}" style="${d.trainingBannerUrl ? "" : "display:none;"}" alt="">
              <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
                <input type="text" id="acTrainBanUrl" placeholder="Banner-Bild-URL für Training-Screen" value="${esc(d.trainingBannerUrl)}">
                <input type="text" id="acTrainBanTxt" placeholder="Kurzer Banner-Text (z. B. Neue Kurse ab Montag!)" value="${esc(d.trainingBannerText)}">
                <div class="bs-media-btn-row">
                  <label class="wb-upload-chip" style="margin:0;">Training-Banner hochladen<input type="file" id="acTrainBanFile" accept="image/*" style="display:none;"></label>
                  <button type="button" class="bs-chip-btn" data-dash-scale="training">Einzeln skalieren</button>
                </div>
              </div>
            </div>

            <hr class="ac-divider">
            <div class="ac-form-title">Community-Hinweis &amp; Gutschein-Aktion</div>
            <label class="wb-check-row"><input type="checkbox" id="acCommOn" ${d.communityNoticeActive ? "checked" : ""}> Community-Ankündigung aktiv</label>
            <div class="ac-grid-2">
              <div class="wb-field"><label>Hinweis-Titel</label><input type="text" id="acCommTitle" value="${esc(d.communityNoticeTitle)}" placeholder="z. B. Bring-a-Friend Wochenende"></div>
              <div class="wb-field"><label>Hinweis-Text</label><input type="text" id="acCommTxt" value="${esc(d.communityNoticeText)}" placeholder="Trainiere Samstag kostenlos mit Freunden!"></div>
            </div>

            <label class="wb-check-row" style="margin-top:6px;"><input type="checkbox" id="acVoucherOn" ${d.voucherPromoActive ? "checked" : ""}> Gutschein-Aktion in App anzeigen</label>
            <div class="ac-grid-3">
              <div class="wb-field"><label>Aktionstitel</label><input type="text" id="acVoucherTitle" value="${esc(d.voucherPromoTitle)}" placeholder="Gratis Protein-Shake"></div>
              <div class="wb-field"><label>Gutschein-Code</label><input type="text" id="acVoucherCode" value="${esc(d.voucherPromoCode)}" placeholder="FIT2026"></div>
              <div class="wb-field"><label>Kurzbeschreibung</label><input type="text" id="acVoucherDesc" value="${esc(d.voucherPromoDesc)}" placeholder="An der Theke vorzeigen"></div>
            </div>

            <div class="ac-form-actions">
              <span class="ac-empty-hint">Version v${Number(d.contentVersion || 1)} · Zuletzt: ${formatTs(d.updatedAt)}</span>
              <button type="submit" class="onboarding-btn-primary wt-preview-btn" id="acSaveDashBtn">In Cloud veröffentlichen</button>
            </div>
          </form>
        `;

        bindImageUpload("acTopHotbarFile", "acTopHotbarUrl", "acTopHotbarPrev", url => {
          state.dashboard.topHotbarBannerUrl = url;
          dashboardFocusScreen = "home";
          androidScreenOverride = null;
          renderPhonePreview(true);
        });
        bindImageUpload("acLoginBanFile", "acLoginBanUrl", "acLoginBanPrev", url => {
          state.dashboard.loginBannerUrl = url;
          dashboardFocusScreen = "login";
          androidScreenOverride = null;
          renderPhonePreview(true);
        });
        bindImageUpload("acStartupBanFile", "acStartupBanUrl", "acStartupBanPrev", url => {
          state.dashboard.startupBannerUrl = url;
          dashboardFocusScreen = "startup";
          androidScreenOverride = null;
          renderPhonePreview(true);
        });
        bindImageUpload("acHomeHeroFile", "acHomeHeroUrl", "acHomeHeroPrev", url => {
          state.dashboard.homeHeroBannerUrl = url;
          dashboardFocusScreen = "home";
          androidScreenOverride = null;
          renderPhonePreview(true);
        });
        bindImageUpload("acTrainBanFile", "acTrainBanUrl", "acTrainBanPrev", url => {
          state.dashboard.trainingBannerUrl = url;
          dashboardFocusScreen = "training_home";
          androidScreenOverride = null;
          renderPhonePreview(true);
        });

        const dashScaleMap = {
          top_hotbar: { inputId: "acTopHotbarUrl", prevId: "acTopHotbarPrev", urlKey: "topHotbarBannerUrl", cropKey: "topHotbarBannerCrop", fitKey: "topHotbarBannerFit", bgKey: "topHotbarBannerBgColor", screen: "home", appOnly: true },
          login:      { inputId: "acLoginBanUrl",  prevId: "acLoginBanPrev",  urlKey: "loginBannerUrl",     cropKey: "loginBannerCrop",     fitKey: "loginBannerFit",     bgKey: "loginBannerBgColor",     screen: "login", appOnly: true },
          startup:    { inputId: "acStartupBanUrl",prevId: "acStartupBanPrev",urlKey: "startupBannerUrl",   cropKey: "startupBannerCrop",   fitKey: "startupBannerFit",   bgKey: "startupBannerBgColor",   screen: "startup", appOnly: true },
          home_hero:  { inputId: "acHomeHeroUrl",  prevId: "acHomeHeroPrev",  urlKey: "homeHeroBannerUrl",  cropKey: "homeHeroBannerCrop",  fitKey: "homeHeroBannerFit",  bgKey: "homeHeroBannerBgColor",  screen: "home", appOnly: false },
          training:   { inputId: "acTrainBanUrl",  prevId: "acTrainBanPrev",  urlKey: "trainingBannerUrl",  cropKey: "trainingBannerCrop",  fitKey: "trainingBannerFit",  bgKey: "trainingBannerBgColor",  screen: "training_home", appOnly: false }
        };
        pane.querySelectorAll("[data-dash-scale]").forEach(btn => {
          btn.addEventListener("click", () => {
            if (!global.FKContentEditorTools) return;
            const sk = btn.getAttribute("data-dash-scale");
            const cfg = dashScaleMap[sk];
            if (!cfg) return;
            const inp = document.getElementById(cfg.inputId);
            const prev = document.getElementById(cfg.prevId);
            const rawUrl = (inp ? inp.value.trim() : "") || state.dashboard[cfg.urlKey] || "";
            const resolvedUrl = rawUrl.startsWith("fkblob://") ? (resolvedMediaCache.get(rawUrl) || "") : rawUrl;
            const spec = global.FKContentEditorTools.getSlotSpec ? global.FKContentEditorTools.getSlotSpec(sk) : null;
            const effInitial = getEffectiveSlotCrop(sk, state.dashboard[cfg.cropKey], state.dashboard[cfg.fitKey], state.dashboard[cfg.bgKey]);
            global.FKContentEditorTools.openBannerCropperModal({
              imageUrl: resolvedUrl || rawUrl,
              slotKey: sk,
              appOnly: cfg.appOnly,
              phoneKey: previewPhoneKey,
              slots: [{
                key: sk,
                label: spec ? spec.label : sk,
                imageUrl: resolvedUrl || rawUrl,
                crop: effInitial
              }],
              onApplyMulti: resultMap => {
                const entry = resultMap && resultMap[sk];
                if (!entry) return;
                if (entry.url && !rawUrl.startsWith("fkblob://")) {
                  state.dashboard[cfg.urlKey] = entry.url;
                  if (inp) inp.value = entry.url;
                  if (prev) { prev.src = entry.url; prev.style.display = "block"; }
                }
                if (entry.crop) {
                  state.dashboard[cfg.cropKey] = entry.crop;
                  state.dashboard[cfg.fitKey] = entry.crop.fit;
                  state.dashboard[cfg.bgKey] = entry.crop.bgColor;
                  if (sk === "startup") {
                    const fitSel = document.getElementById("acStartupFit");
                    const bgInp = document.getElementById("acStartupBg");
                    if (fitSel) fitSel.value = entry.crop.fit;
                    if (bgInp) bgInp.value = entry.crop.bgColor || "#000000";
                  }
                }
                dashboardFocusScreen = cfg.screen;
                androidScreenOverride = null;
                syncMiniPreview(false);
                setToast(`✓ Skalierung für „${spec ? spec.label : sk}“ übernommen – jetzt in Cloud veröffentlichen!`);
              }
            });
          });
        });

        const dashFocusMap = {
          acTipTitle: "home", acTipContent: "home", acWelcomeSub: "home", acTipColor: "home", acRotSec: "home",
          acTopHotbarOn: "home", acTopHotbarUrl: "home",
          acLoginBanOn: "login", acLoginBanUrl: "login",
          acStartupBanOn: "startup", acStartupBanUrl: "startup", acStartupFit: "startup", acStartupBg: "startup", acStartupDurMs: "startup",
          acHomeHeroOn: "home", acHomeHeroUrl: "home",
          acTrainBanOn: "training_home", acTrainBanUrl: "training_home", acTrainBanTxt: "training_home",
          acCommOn: "community", acCommTitle: "community", acCommTxt: "community",
          acVoucherOn: "voucher", acVoucherTitle: "voucher", acVoucherCode: "voucher", acVoucherDesc: "voucher"
        };

        // Live-Vorschau beim Tippen & automatischer Screen-Fokus auf das passende Fragment
        Object.keys(dashFocusMap).forEach(id => {
          const el = document.getElementById(id);
          if (!el) return;
          const syncDashDraft = () => {
            state.dashboard.tipOfTheDayTitle = document.getElementById("acTipTitle").value;
            state.dashboard.tipOfTheDayContent = document.getElementById("acTipContent").value;
            state.dashboard.welcomeSubtext = document.getElementById("acWelcomeSub").value;
            state.dashboard.tipOfTheDayBgColor = document.getElementById("acTipColor").value;
            state.dashboard.rotatorIntervalSec = Number(document.getElementById("acRotSec").value || 8);
            state.dashboard.topHotbarBannerActive = document.getElementById("acTopHotbarOn").checked;
            state.dashboard.topHotbarBannerUrl = document.getElementById("acTopHotbarUrl").value.trim();
            state.dashboard.loginBannerActive = document.getElementById("acLoginBanOn").checked;
            state.dashboard.loginBannerUrl = document.getElementById("acLoginBanUrl").value.trim();
            state.dashboard.startupBannerActive = document.getElementById("acStartupBanOn").checked;
            state.dashboard.startupBannerUrl = document.getElementById("acStartupBanUrl").value.trim();
            const stFitVal = (document.getElementById("acStartupFit")?.value === "cover") ? "cover" : "contain";
            const stBgVal = document.getElementById("acStartupBg")?.value || "#000000";
            state.dashboard.startupBannerFit = stFitVal;
            state.dashboard.startupBannerBgColor = stBgVal;
            state.dashboard.startupBannerCrop = Object.assign(
              getEffectiveSlotCrop("startup", state.dashboard.startupBannerCrop, stFitVal, stBgVal),
              { fit: stFitVal, bgColor: stBgVal }
            );
            state.dashboard.startupDurationMs = Math.max(800, Math.min(5000, Number(document.getElementById("acStartupDurMs").value || 1500)));
            state.dashboard.homeHeroBannerActive = document.getElementById("acHomeHeroOn").checked;
            state.dashboard.homeHeroBannerUrl = document.getElementById("acHomeHeroUrl").value.trim();
            state.dashboard.trainingBannerActive = document.getElementById("acTrainBanOn").checked;
            state.dashboard.trainingBannerUrl = document.getElementById("acTrainBanUrl").value.trim();
            state.dashboard.trainingBannerText = document.getElementById("acTrainBanTxt").value;
            state.dashboard.communityNoticeActive = document.getElementById("acCommOn").checked;
            state.dashboard.communityNoticeTitle = document.getElementById("acCommTitle").value;
            state.dashboard.communityNoticeText = document.getElementById("acCommTxt").value;
            state.dashboard.voucherPromoActive = document.getElementById("acVoucherOn").checked;
            state.dashboard.voucherPromoTitle = document.getElementById("acVoucherTitle").value;
            state.dashboard.voucherPromoCode = document.getElementById("acVoucherCode").value;
            state.dashboard.voucherPromoDesc = document.getElementById("acVoucherDesc").value;
            dashboardFocusScreen = dashFocusMap[id] || "home";
            androidScreenOverride = null;
            renderPhonePreview(true);
          };
          el.addEventListener((el.type === "checkbox" || el.tagName === "SELECT") ? "change" : "input", syncDashDraft);
          el.addEventListener("focus", () => {
            const target = dashFocusMap[id] || "home";
            if (dashboardFocusScreen !== target || androidScreenOverride) {
              dashboardFocusScreen = target;
              androidScreenOverride = null;
              renderPhonePreview(true);
            }
          });
        });

        document.getElementById("acDashForm")?.addEventListener("submit", async e => {
          e.preventDefault();
          const btn = document.getElementById("acSaveDashBtn");
          const stFitVal = (document.getElementById("acStartupFit")?.value === "cover") ? "cover" : "contain";
          const stBgVal = document.getElementById("acStartupBg")?.value || "#000000";
          const effStCrop = Object.assign(
            getEffectiveSlotCrop("startup", state.dashboard.startupBannerCrop, stFitVal, stBgVal),
            { fit: stFitVal, bgColor: stBgVal }
          );
          let startupUrlFinal = document.getElementById("acStartupBanUrl").value.trim();
          const tools = global.FKContentEditorTools;
          if (startupUrlFinal && stFitVal === "contain" && tools && !tools.isGifUrlOrData(startupUrlFinal) && typeof tools.composeStaticFitCanvas === "function") {
            try {
              const embedded = await tools.composeStaticFitCanvas(startupUrlFinal, "startup", effStCrop, previewPhoneKey);
              if (embedded) startupUrlFinal = embedded;
            } catch (_) {}
          }
          const cfg = Object.assign({}, state.dashboard, {
            tipOfTheDayTitle: document.getElementById("acTipTitle").value.trim(),
            tipOfTheDayContent: document.getElementById("acTipContent").value.trim(),
            tipOfTheDayBgColor: document.getElementById("acTipColor").value,
            rotatorIntervalSec: Number(document.getElementById("acRotSec").value || 8),
            welcomeSubtext: document.getElementById("acWelcomeSub").value.trim(),
            topHotbarBannerActive: document.getElementById("acTopHotbarOn").checked,
            topHotbarBannerUrl: document.getElementById("acTopHotbarUrl").value.trim(),
            loginBannerActive: document.getElementById("acLoginBanOn").checked,
            loginBannerUrl: document.getElementById("acLoginBanUrl").value.trim(),
            startupBannerActive: document.getElementById("acStartupBanOn").checked,
            startupBannerUrl: startupUrlFinal,
            startupBannerCrop: effStCrop,
            startupBannerFit: stFitVal,
            startupBannerBgColor: stBgVal,
            startupDurationMs: Math.max(800, Math.min(5000, Math.round(Number(document.getElementById("acStartupDurMs").value || 1500)))),
            homeHeroBannerActive: document.getElementById("acHomeHeroOn").checked,
            homeHeroBannerUrl: document.getElementById("acHomeHeroUrl").value.trim(),
            trainingBannerActive: document.getElementById("acTrainBanOn").checked,
            trainingBannerUrl: document.getElementById("acTrainBanUrl").value.trim(),
            trainingBannerText: document.getElementById("acTrainBanTxt").value.trim(),
            communityNoticeActive: document.getElementById("acCommOn").checked,
            communityNoticeTitle: document.getElementById("acCommTitle").value.trim(),
            communityNoticeText: document.getElementById("acCommTxt").value.trim(),
            voucherPromoActive: document.getElementById("acVoucherOn").checked,
            voucherPromoTitle: document.getElementById("acVoucherTitle").value.trim(),
            voucherPromoCode: document.getElementById("acVoucherCode").value.trim(),
            voucherPromoDesc: document.getElementById("acVoucherDesc").value.trim(),
            contentVersion: Number(state.dashboard.contentVersion || 1) + 1
          });
          if (btn) { btn.disabled = true; btn.textContent = "Veröffentlicht…"; }
          try {
            state.dashboard = await global.FKCloud.saveAppDashboardConfig(cfg);
            await logCloudChange("Tipp & In-App-Banner", "Veröffentlicht", state.dashboard.tipOfTheDayTitle);
            renderCategorySidebar();
            renderEditorPane();
            renderPhonePreview();
            setToast("✓ Dashboard-Inhalte & In-App-Banner in Firestore (admin_config) veröffentlicht!");
          } catch (err) {
            setToast("Cloud-Fehler: " + (err.message || err), true);
            if (btn) { btn.disabled = false; btn.textContent = "In Cloud veröffentlichen"; }
          }
        });
        return;
      }

      // ---- 3. KURSE & KURS-BANNER (Collection: courses) ----
      if (cat === "courses") {
        let cur = state.courses.find(c => c.id === state.selectedId) || null;
        pane.innerHTML = `
          <div class="ac-pane-head">
            <div>
              <h3>${meta.icon} ${esc(meta.label)}</h3>
              <p>${esc(meta.desc)} (Firestore-Collection: <code>courses</code>)</p>
            </div>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acNewCourseBtn">+ Neuer Kurs</button>
          </div>
          <div class="ac-items-strip">
            ${state.courses.length ? state.courses.map(c => `
              <button type="button" class="ac-item-pill${cur && cur.id === c.id ? " active" : ""}" data-edit-id="${esc(c.id)}">
                <span class="ac-color-dot" style="background:${esc(c.bannerColor || "#4444FF")};"></span>
                <span>${esc(c.title)}</span>
              </button>
            `).join("") : `<span class="ac-empty-hint">Noch keine Kurse vorhanden.</span>`}
          </div>
          <form class="ac-form-card" id="acCourseForm">
            <div class="ac-form-title">${cur ? "Kurs bearbeiten" : "Neuen Kurs anlegen"}</div>
            <div class="ac-grid-2">
              <div class="wb-field"><label>Kurstitel *</label><input type="text" id="acCoTitle" required placeholder="z. B. HIIT Power Workout" value="${esc(cur ? cur.title : "")}"></div>
              <div class="wb-field"><label>Trainer / Coach *</label><input type="text" id="acCoInst" required placeholder="z. B. Lisa M." value="${esc(cur ? cur.instructor : "")}"></div>
            </div>
            <div class="ac-grid-3">
              <div class="wb-field"><label>Datum / Wochentag</label><input type="text" id="acCoDate" placeholder="z. B. Jeden Montag / 15.12.2026" value="${esc(cur ? cur.date : "")}"></div>
              <div class="wb-field"><label>Uhrzeit</label><input type="text" id="acCoTime" placeholder="z. B. 18:00 Uhr" value="${esc(cur ? cur.time : "")}"></div>
              <div class="wb-field"><label>Dauer</label><input type="text" id="acCoDur" placeholder="z. B. 60 Min" value="${esc(cur ? cur.duration : "60 Min")}"></div>
            </div>
            <div class="ac-grid-3">
              <div class="wb-field"><label>Studio</label><input type="text" id="acCoStudio" placeholder="Alle Studios" value="${esc(cur ? cur.studio : "Alle Studios")}"></div>
              <div class="wb-field"><label>Max. Teilnehmer</label><input type="number" id="acCoMax" min="1" max="200" value="${Number(cur ? cur.maxParticipants : 20)}"></div>
              <div class="wb-field"><label>Banner-Farbe</label><input type="color" id="acCoColor" value="${esc(cur ? cur.bannerColor : "#4444FF")}" style="height:38px;width:72px;"></div>
            </div>
            <div class="wb-field">
              <label>Kurs-Banner Bild (optional)</label>
              <div class="ac-banner-upload-row">
                <img id="acCoImgPrev" class="ac-mini-banner-prev" src="${esc(cur ? cur.bannerImageUrl : "")}" style="${cur && cur.bannerImageUrl ? "" : "display:none;"}" alt="">
                <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
                  <input type="text" id="acCoImgUrl" placeholder="https://... oder Kurs-Banner hochladen" value="${esc(cur ? cur.bannerImageUrl : "")}">
                  <label class="wb-upload-chip">Kurs-Banner hochladen<input type="file" id="acCoImgFile" accept="image/*" style="display:none;"></label>
                </div>
              </div>
            </div>
            <div class="wb-field"><label>Beschreibung</label><textarea id="acCoDesc" rows="3" placeholder="Was erwartet die Teilnehmer im Kurs?">${esc(cur ? cur.description : "")}</textarea></div>
            <div class="ac-form-actions">
              ${cur ? `<button type="button" class="wb-tpl-btn ac-btn-danger" id="acDelCourseBtn">Kurs löschen</button>` : `<span></span>`}
              <button type="submit" class="onboarding-btn-primary wt-preview-btn" id="acSaveCourseBtn">Kurs in Cloud speichern</button>
            </div>
          </form>
        `;
        document.getElementById("acNewCourseBtn")?.addEventListener("click", () => { state.selectedId = null; renderEditorPane(); });
        pane.querySelectorAll("[data-edit-id]").forEach(b => b.addEventListener("click", () => { state.selectedId = b.getAttribute("data-edit-id"); renderEditorPane(); }));
        bindImageUpload("acCoImgFile", "acCoImgUrl", "acCoImgPrev");
        document.getElementById("acCourseForm")?.addEventListener("submit", async e => {
          e.preventDefault();
          const btn = document.getElementById("acSaveCourseBtn");
          const item = {
            id: cur ? cur.id : ("co_" + Date.now()),
            title: document.getElementById("acCoTitle").value.trim(),
            instructor: document.getElementById("acCoInst").value.trim(),
            date: document.getElementById("acCoDate").value.trim(),
            time: document.getElementById("acCoTime").value.trim(),
            duration: document.getElementById("acCoDur").value.trim(),
            studio: document.getElementById("acCoStudio").value.trim(),
            maxParticipants: Number(document.getElementById("acCoMax").value || 20),
            bannerColor: document.getElementById("acCoColor").value,
            bannerImageUrl: document.getElementById("acCoImgUrl").value.trim(),
            description: document.getElementById("acCoDesc").value.trim()
          };
          if (btn) { btn.disabled = true; btn.textContent = "Speichert…"; }
          try {
            const saved = await global.FKCloud.saveCourseAdmin(item);
            const idx = state.courses.findIndex(x => x.id === saved.id);
            if (idx >= 0) state.courses[idx] = saved; else state.courses.push(saved);
            state.selectedId = saved.id;
            await logCloudChange("Kurse", idx >= 0 ? "Bearbeitet" : "Erstellt", saved.title);
            renderCategorySidebar(); renderEditorPane(); renderPhonePreview();
            setToast(`✓ Kurs „${saved.title}“ in Firestore (courses) gespeichert – sofort für alle Kunden sichtbar!`);
          } catch (err) {
            setToast("Cloud-Fehler: " + err.message, true);
            if (btn) { btn.disabled = false; btn.textContent = "Kurs in Cloud speichern"; }
          }
        });
        document.getElementById("acDelCourseBtn")?.addEventListener("click", async () => {
          if (!cur || !confirm(`Kurs „${cur.title}“ wirklich aus der Cloud löschen?`)) return;
          try {
            await global.FKCloud.deleteCourseAdmin(cur.id);
            state.courses = state.courses.filter(x => x.id !== cur.id);
            await logCloudChange("Kurse", "Gelöscht", cur.title);
            state.selectedId = null;
            renderCategorySidebar(); renderEditorPane(); renderPhonePreview();
            setToast(`✓ Kurs „${cur.title}“ gelöscht.`);
          } catch (err) { setToast("Fehler: " + err.message, true); }
        });
        return;
      }

      // ---- 4. WETTKÄMPFE & CHALLENGES (Collection: challenges) ----
      if (cat === "challenges") {
        let cur = state.challenges.find(c => c.id === state.selectedId) || null;
        pane.innerHTML = `
          <div class="ac-pane-head">
            <div>
              <h3>${meta.icon} ${esc(meta.label)}</h3>
              <p>${esc(meta.desc)} (Firestore-Collection: <code>challenges</code>)</p>
            </div>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acNewChBtn">+ Neuer Wettkampf</button>
          </div>
          <div class="ac-items-strip">
            ${state.challenges.length ? state.challenges.map(c => `
              <button type="button" class="ac-item-pill${cur && cur.id === c.id ? " active" : ""}" data-edit-id="${esc(c.id)}">
                <span class="ac-color-dot" style="background:${esc(c.bannerColor || "#FF4444")};"></span>
                <span>${esc(c.title)}</span>
              </button>
            `).join("") : `<span class="ac-empty-hint">Noch keine Wettkämpfe/Challenges vorhanden.</span>`}
          </div>
          <form class="ac-form-card" id="acChForm">
            <div class="ac-form-title">${cur ? "Wettkampf bearbeiten" : "Neuen Wettkampf / Challenge anlegen"}</div>
            <div class="ac-grid-2">
              <div class="wb-field"><label>Titel *</label><input type="text" id="acChTitle" required placeholder="z. B. 30-Tage Plank Challenge" value="${esc(cur ? cur.title : "")}"></div>
              <div class="wb-field"><label>Kategorie</label><input type="text" id="acChCat" placeholder="Wettkampf / Kraft / Ausdauer" value="${esc(cur ? cur.category : "Wettkampf")}"></div>
            </div>
            <div class="ac-grid-3">
              <div class="wb-field"><label>Datum</label><input type="text" id="acChDate" placeholder="z. B. 01.01.2027" value="${esc(cur ? cur.date : "")}"></div>
              <div class="wb-field"><label>Dauer</label><input type="text" id="acChDur" placeholder="z. B. 4 Wochen" value="${esc(cur ? cur.duration : "")}"></div>
              <div class="wb-field"><label>Schwierigkeit</label>
                <select id="acChDiff">
                  ${["Leicht", "Mittel", "Schwer", "Profi"].map(df => `<option value="${df}" ${(cur && cur.difficulty === df) ? "selected" : ""}>${df}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="ac-grid-2">
              <div class="wb-field"><label>Studio</label><input type="text" id="acChStudio" value="${esc(cur ? cur.studio : "Alle Studios")}"></div>
              <div class="wb-field"><label>Banner-Farbe</label><input type="color" id="acChColor" value="${esc(cur ? cur.bannerColor : "#FF4444")}" style="height:38px;width:72px;"></div>
            </div>
            <div class="wb-field">
              <label>Wettkampf-Banner Bild (optional)</label>
              <div class="ac-banner-upload-row">
                <img id="acChImgPrev" class="ac-mini-banner-prev" src="${esc(cur ? cur.bannerImageUrl : "")}" style="${cur && cur.bannerImageUrl ? "" : "display:none;"}" alt="">
                <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
                  <input type="text" id="acChImgUrl" placeholder="https://... oder Banner hochladen" value="${esc(cur ? cur.bannerImageUrl : "")}">
                  <label class="wb-upload-chip">Wettkampf-Banner hochladen<input type="file" id="acChImgFile" accept="image/*" style="display:none;"></label>
                </div>
              </div>
            </div>
            <div class="wb-field"><label>Beschreibung &amp; Preise</label><textarea id="acChDesc" rows="3" placeholder="Regeln, Ziel &amp; Gewinne…">${esc(cur ? cur.description : "")}</textarea></div>
            <div class="ac-form-actions">
              ${cur ? `<button type="button" class="wb-tpl-btn ac-btn-danger" id="acDelChBtn">Wettkampf löschen</button>` : `<span></span>`}
              <button type="submit" class="onboarding-btn-primary wt-preview-btn" id="acSaveChBtn">In Cloud speichern</button>
            </div>
          </form>
        `;
        document.getElementById("acNewChBtn")?.addEventListener("click", () => { state.selectedId = null; renderEditorPane(); });
        pane.querySelectorAll("[data-edit-id]").forEach(b => b.addEventListener("click", () => { state.selectedId = b.getAttribute("data-edit-id"); renderEditorPane(); }));
        bindImageUpload("acChImgFile", "acChImgUrl", "acChImgPrev");
        document.getElementById("acChForm")?.addEventListener("submit", async e => {
          e.preventDefault();
          const btn = document.getElementById("acSaveChBtn");
          const item = {
            id: cur ? cur.id : ("ch_" + Date.now()),
            title: document.getElementById("acChTitle").value.trim(),
            category: document.getElementById("acChCat").value.trim(),
            date: document.getElementById("acChDate").value.trim(),
            duration: document.getElementById("acChDur").value.trim(),
            difficulty: document.getElementById("acChDiff").value,
            studio: document.getElementById("acChStudio").value.trim(),
            bannerColor: document.getElementById("acChColor").value,
            bannerImageUrl: document.getElementById("acChImgUrl").value.trim(),
            description: document.getElementById("acChDesc").value.trim()
          };
          if (btn) { btn.disabled = true; btn.textContent = "Speichert…"; }
          try {
            const saved = await global.FKCloud.saveChallengeAdmin(item);
            const idx = state.challenges.findIndex(x => x.id === saved.id);
            if (idx >= 0) state.challenges[idx] = saved; else state.challenges.push(saved);
            state.selectedId = saved.id;
            await logCloudChange("Wettkämpfe", idx >= 0 ? "Bearbeitet" : "Erstellt", saved.title);
            renderCategorySidebar(); renderEditorPane(); renderPhonePreview();
            setToast(`✓ Wettkampf „${saved.title}“ in Firestore (challenges) gespeichert!`);
          } catch (err) {
            setToast("Cloud-Fehler: " + err.message, true);
            if (btn) { btn.disabled = false; btn.textContent = "In Cloud speichern"; }
          }
        });
        document.getElementById("acDelChBtn")?.addEventListener("click", async () => {
          if (!cur || !confirm(`Wettkampf „${cur.title}“ wirklich löschen?`)) return;
          try {
            await global.FKCloud.deleteChallengeAdmin(cur.id);
            state.challenges = state.challenges.filter(x => x.id !== cur.id);
            await logCloudChange("Wettkämpfe", "Gelöscht", cur.title);
            state.selectedId = null;
            renderCategorySidebar(); renderEditorPane(); renderPhonePreview();
            setToast(`✓ Wettkampf „${cur.title}“ gelöscht.`);
          } catch (err) { setToast("Fehler: " + err.message, true); }
        });
        return;
      }

      // ---- 5. PREISE & VERTRÄGE (Collection: memberships – exakt wie MembershipEntity.kt) ----
      if (cat === "memberships") {
        let cur = state.memberships.find(m => m.docId === state.selectedId) || null;
        pane.innerHTML = `
          <div class="ac-pane-head">
            <div>
              <h3>${meta.icon} ${esc(meta.label)}</h3>
              <p>${esc(meta.desc)} (Firestore-Collection: <code>memberships</code> – wirkt sofort in „Mitglied werden“)</p>
            </div>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acNewMemBtn">+ Neuer Tarif / Aktion</button>
          </div>
          <div class="ac-items-strip">
            ${state.memberships.length ? state.memberships.map(m => `
              <button type="button" class="ac-item-pill${cur && cur.docId === m.docId ? " active" : ""}" data-edit-id="${esc(m.docId)}">
                <span class="ac-dot ${m.isActive !== false ? "on" : "off"}"></span>
                <span>${esc(m.name)} (${formatEuro(m.price)})</span>
              </button>
            `).join("") : `<span class="ac-empty-hint">Noch keine Verträge in der Cloud.</span>`}
          </div>
          <form class="ac-form-card" id="acMemForm">
            <div class="ac-form-title">${cur ? "Vertrag / Tarif bearbeiten" : "Neuen Vertrag / Tarif anlegen"}</div>
            <div class="ac-grid-2">
              <div class="wb-field"><label>Vertragsname *</label><input type="text" id="acMemName" required placeholder="z. B. Premium All-In" value="${esc(cur ? cur.name : "")}"></div>
              <div class="wb-field"><label>Aktionsname (optional)</label><input type="text" id="acMemPromo" placeholder="z. B. Neujahrs-Special" value="${esc(cur ? cur.promotionName : "")}"></div>
            </div>
            <div class="ac-grid-3">
              <div class="wb-field"><label>Monatspreis (€) *</label><input type="number" step="0.01" id="acMemPrice" required value="${cur ? Number(cur.price) : 29.90}"></div>
              <div class="wb-field"><label>Startpaket (€)</label><input type="number" step="0.01" id="acMemStarter" value="${cur ? Number(cur.starterPackagePrice) : 29.00}"></div>
              <div class="wb-field"><label>Mindestlaufzeit (Mon.)</label><input type="number" min="1" max="24" id="acMemDur" value="${cur ? Number(cur.minDuration) : 12}"></div>
            </div>
            <div class="ac-grid-3">
              <div class="wb-field"><label>Rabatt-Monate (Anzahl)</label><input type="number" min="0" max="24" id="acMemDiscM" value="${cur ? Number(cur.discountedMonthsCount) : 0}"></div>
              <div class="wb-field"><label>Rabatt-Preis (€ / Mon.)</label><input type="number" step="0.01" id="acMemDiscP" value="${cur ? Number(cur.discountedPrice) : 0}"></div>
              <div class="wb-field"><label>Reihenfolge</label><input type="number" min="0" id="acMemOrd" value="${cur ? Number(cur.orderIndex) : state.memberships.length}"></div>
            </div>
            <div class="ac-grid-3">
              <div class="wb-field"><label>Gültig ab (TT.MM.JJJJ)</label><input type="text" id="acMemFrom" value="${esc(cur && cur.validFrom ? cur.validFrom : todayGermanDate())}"></div>
              <div class="wb-field"><label>Gültig bis (leer = unbegrenzt)</label><input type="text" id="acMemUntil" placeholder="TT.MM.JJJJ" value="${esc(cur ? cur.validUntil : "")}"></div>
              <div class="wb-field" style="justify-content:flex-end;">
                <label class="wb-check-row" style="margin-top:18px;">
                  <input type="checkbox" id="acMemActive" ${(!cur || cur.isActive !== false) ? "checked" : ""}> Tarif aktiv buchbar
                </label>
              </div>
            </div>
            <div class="wb-field">
              <label>Leistungen (eine pro Zeile)</label>
              <textarea id="acMemServices" rows="4" placeholder="24/7 Zugang zu allen Studios&#10;Alle Kurse inklusive&#10;Mineralgetränke-Flatrate">${esc(cur ? cur.services : "")}</textarea>
            </div>
            <div class="ac-form-actions">
              ${cur ? `<button type="button" class="wb-tpl-btn ac-btn-danger" id="acDelMemBtn">Vertrag löschen</button>` : `<span></span>`}
              <button type="submit" class="onboarding-btn-primary wt-preview-btn" id="acSaveMemBtn">Vertrag in Cloud speichern</button>
            </div>
          </form>
        `;
        document.getElementById("acNewMemBtn")?.addEventListener("click", () => { state.selectedId = null; renderEditorPane(); });
        pane.querySelectorAll("[data-edit-id]").forEach(b => b.addEventListener("click", () => { state.selectedId = b.getAttribute("data-edit-id"); renderEditorPane(); }));
        document.getElementById("acMemForm")?.addEventListener("submit", async e => {
          e.preventDefault();
          const btn = document.getElementById("acSaveMemBtn");
          const item = {
            docId: cur ? cur.docId : "",
            name: document.getElementById("acMemName").value.trim(),
            promotionName: document.getElementById("acMemPromo").value.trim(),
            price: Number(document.getElementById("acMemPrice").value || 0),
            starterPackagePrice: Number(document.getElementById("acMemStarter").value || 0),
            minDuration: Number(document.getElementById("acMemDur").value || 12),
            discountedMonthsCount: Number(document.getElementById("acMemDiscM").value || 0),
            discountedPrice: Number(document.getElementById("acMemDiscP").value || 0),
            isDiscountAtStart: true,
            orderIndex: Number(document.getElementById("acMemOrd").value || 0),
            validFrom: document.getElementById("acMemFrom").value.trim(),
            validUntil: document.getElementById("acMemUntil").value.trim(),
            isActive: document.getElementById("acMemActive").checked,
            services: document.getElementById("acMemServices").value.trim()
          };
          if (btn) { btn.disabled = true; btn.textContent = "Speichert…"; }
          try {
            const saved = await global.FKCloud.saveMembershipAdmin(item);
            const idx = state.memberships.findIndex(x => x.docId === saved.docId);
            if (idx >= 0) state.memberships[idx] = saved; else state.memberships.push(saved);
            state.selectedId = saved.docId;
            await logCloudChange("Preise & Verträge", idx >= 0 ? "Aktualisiert" : "Erstellt", `${saved.name} (${formatEuro(saved.price)})`);
            renderCategorySidebar(); renderEditorPane(); renderPhonePreview();
            setToast(`✓ Tarif „${saved.name}“ in Firestore (memberships) gespeichert – sofort in Android & WebApp aktiv!`);
          } catch (err) {
            setToast("Cloud-Fehler: " + err.message, true);
            if (btn) { btn.disabled = false; btn.textContent = "Vertrag in Cloud speichern"; }
          }
        });
        document.getElementById("acDelMemBtn")?.addEventListener("click", async () => {
          if (!cur || !confirm(`Vertrag „${cur.name}“ unwiderruflich aus der Cloud löschen?`)) return;
          try {
            await global.FKCloud.deleteMembershipAdmin(cur.docId);
            state.memberships = state.memberships.filter(x => x.docId !== cur.docId);
            await logCloudChange("Preise & Verträge", "Gelöscht", cur.name);
            state.selectedId = null;
            renderCategorySidebar(); renderEditorPane(); renderPhonePreview();
            setToast(`✓ Vertrag „${cur.name}“ gelöscht.`);
          } catch (err) { setToast("Fehler: " + err.message, true); }
        });
        return;
      }

      // ---- 6. STUDIOS & AUSLASTUNG (Collection: studios) ----
      if (cat === "studios") {
        let cur = state.studios.find(s => s.docId === state.selectedId) || null;
        pane.innerHTML = `
          <div class="ac-pane-head">
            <div>
              <h3>${meta.icon} ${esc(meta.label)}</h3>
              <p>${esc(meta.desc)} (Firestore-Collection: <code>studios</code>)</p>
            </div>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acNewStudioBtn">+ Neues Studio</button>
          </div>
          <div class="ac-items-strip">
            ${state.studios.length ? state.studios.map(s => `
              <button type="button" class="ac-item-pill${cur && cur.docId === s.docId ? " active" : ""}" data-edit-id="${esc(s.docId)}">
                <span>${esc(s.name)}</span>
              </button>
            `).join("") : `<span class="ac-empty-hint">Noch keine Studios in der Cloud.</span>`}
          </div>
          <form class="ac-form-card" id="acStudioForm">
            <div class="ac-form-title">${cur ? "Studio bearbeiten" : "Neues Studio anlegen"}</div>
            <div class="ac-grid-2">
              <div class="wb-field"><label>Studio-Name *</label><input type="text" id="acStName" required placeholder="z. B. FitnessKind Bergheim" value="${esc(cur ? cur.name : "")}"></div>
              <div class="wb-field"><label>Aktuelle Auslastung (Home-Anzeige)</label>
                <select id="acStOcc">
                  ${["wenig besucht", "gut besucht", "stark besucht", "voll"].map(o => `<option value="${o}" ${(cur && cur.occupancy === o) ? "selected" : ""}>${o}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="ac-grid-2">
              <div class="wb-field"><label>Adresse</label><input type="text" id="acStAddr" placeholder="Musterstraße 12, 50126 Bergheim" value="${esc(cur ? cur.address : "")}"></div>
              <div class="wb-field"><label>Telefon</label><input type="text" id="acStPhone" placeholder="+49 ..." value="${esc(cur ? cur.phone : "")}"></div>
            </div>
            <div class="ac-grid-2">
              <div class="wb-field"><label>Öffnungszeiten</label><input type="text" id="acStHours" value="${esc(cur ? cur.openingHours : "Mo–So: 06:00 – 23:00")}"></div>
              <div class="wb-field"><label>Google Maps URL (optional)</label><input type="text" id="acStMaps" value="${esc(cur ? cur.googleMapsUrl : "")}"></div>
            </div>
            <div class="ac-form-actions">
              ${cur ? `<button type="button" class="wb-tpl-btn ac-btn-danger" id="acDelStBtn">Studio löschen</button>` : `<span></span>`}
              <button type="submit" class="onboarding-btn-primary wt-preview-btn" id="acSaveStBtn">Studio in Cloud speichern</button>
            </div>
          </form>
        `;
        document.getElementById("acNewStudioBtn")?.addEventListener("click", () => { state.selectedId = null; renderEditorPane(); });
        pane.querySelectorAll("[data-edit-id]").forEach(b => b.addEventListener("click", () => { state.selectedId = b.getAttribute("data-edit-id"); renderEditorPane(); }));
        document.getElementById("acStudioForm")?.addEventListener("submit", async e => {
          e.preventDefault();
          const btn = document.getElementById("acSaveStBtn");
          const item = {
            docId: cur ? cur.docId : "",
            name: document.getElementById("acStName").value.trim(),
            occupancy: document.getElementById("acStOcc").value,
            address: document.getElementById("acStAddr").value.trim(),
            phone: document.getElementById("acStPhone").value.trim(),
            openingHours: document.getElementById("acStHours").value.trim(),
            googleMapsUrl: document.getElementById("acStMaps").value.trim()
          };
          if (btn) { btn.disabled = true; btn.textContent = "Speichert…"; }
          try {
            const saved = await global.FKCloud.saveStudioAdmin(item);
            const idx = state.studios.findIndex(x => x.docId === saved.docId);
            if (idx >= 0) state.studios[idx] = saved; else state.studios.push(saved);
            state.selectedId = saved.docId;
            await logCloudChange("Studios", idx >= 0 ? "Aktualisiert" : "Erstellt", `${saved.name} (${saved.occupancy})`);
            renderCategorySidebar(); renderEditorPane(); renderPhonePreview();
            setToast(`✓ Studio „${saved.name}“ in Firestore (studios) aktualisiert!`);
          } catch (err) {
            setToast("Cloud-Fehler: " + err.message, true);
            if (btn) { btn.disabled = false; btn.textContent = "Studio in Cloud speichern"; }
          }
        });
        document.getElementById("acDelStBtn")?.addEventListener("click", async () => {
          if (!cur || !confirm(`Studio „${cur.name}“ wirklich löschen?`)) return;
          try {
            await global.FKCloud.deleteStudioAdmin(cur.docId);
            state.studios = state.studios.filter(x => x.docId !== cur.docId);
            await logCloudChange("Studios", "Gelöscht", cur.name);
            state.selectedId = null;
            renderCategorySidebar(); renderEditorPane(); renderPhonePreview();
            setToast(`✓ Studio „${cur.name}“ gelöscht.`);
          } catch (err) { setToast("Fehler: " + err.message, true); }
        });
        return;
      }

      // ---- 7. OFFIZIELLE TRAININGSPLÄNE (Collection: training_plans) ----
      if (cat === "plans") {
        let cur = state.plans.find(p => p.docId === state.selectedId) || null;
        pane.innerHTML = `
          <div class="ac-pane-head">
            <div>
              <h3>${meta.icon} ${esc(meta.label)}</h3>
              <p>${esc(meta.desc)} (Firestore-Collection: <code>training_plans</code>)</p>
            </div>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acNewPlanBtn">+ Neuer Trainingsplan</button>
          </div>
          <div class="ac-items-strip">
            ${state.plans.length ? state.plans.map(p => `
              <button type="button" class="ac-item-pill${cur && cur.docId === p.docId ? " active" : ""}" data-edit-id="${esc(p.docId)}">
                <span>${esc(p.name)}</span>
              </button>
            `).join("") : `<span class="ac-empty-hint">Noch keine offiziellen Trainingspläne in der Cloud.</span>`}
          </div>
          <form class="ac-form-card" id="acPlanForm">
            <div class="ac-form-title">${cur ? "Trainingsplan bearbeiten" : "Neuen offiziellen Trainingsplan anlegen"}</div>
            <div class="ac-grid-2">
              <div class="wb-field"><label>Planname *</label><input type="text" id="acPlName" required placeholder="z. B. Ganzkörper Einsteiger" value="${esc(cur ? cur.name : "")}"></div>
              <div class="wb-field"><label>Kategorie</label><input type="text" id="acPlCat" placeholder="Ganzkörper / Push-Pull / Abnehmen" value="${esc(cur ? cur.category : "Ganzkörper")}"></div>
            </div>
            <div class="ac-grid-2">
              <div class="wb-field"><label>Ersteller / Studio</label><input type="text" id="acPlCreator" value="${esc(cur ? cur.creatorName : "FitnessKind Studio")}"></div>
              <div class="wb-field"><label>Standort</label><input type="text" id="acPlLoc" value="${esc(cur ? cur.location : "Alle Studios")}"></div>
            </div>
            <div class="ac-grid-3">
              <div class="wb-field"><label>Warmup (Min.)</label><input type="number" id="acPlWarm" min="0" value="${cur ? Number(cur.warmupMinutes) : 5}"></div>
              <div class="wb-field"><label>Cooldown (Min.)</label><input type="number" id="acPlCool" min="0" value="${cur ? Number(cur.cooldownMinutes) : 5}"></div>
              <div class="wb-field"><label>Pause Grundüb. (Sek.)</label><input type="number" id="acPlRest" min="15" value="${cur ? Number(cur.restBasicSeconds) : 120}"></div>
            </div>
            <div class="wb-field"><label>Beschreibung</label><textarea id="acPlDesc" rows="2">${esc(cur ? cur.description : "")}</textarea></div>
            <div class="wb-field">
              <label>Übungen (JSON-Liste oder eine Übung pro Zeile)</label>
              <textarea id="acPlEx" rows="4" class="wb-code-area" placeholder="Bankdrücken&#10;Kniebeugen&#10;Latzug">${esc(cur ? cur.exercisesJson : "[]")}</textarea>
            </div>
            <div class="ac-form-actions">
              ${cur ? `<button type="button" class="wb-tpl-btn ac-btn-danger" id="acDelPlanBtn">Plan löschen</button>` : `<span></span>`}
              <button type="submit" class="onboarding-btn-primary wt-preview-btn" id="acSavePlanBtn">Plan in Cloud speichern</button>
            </div>
          </form>
        `;
        document.getElementById("acNewPlanBtn")?.addEventListener("click", () => { state.selectedId = null; renderEditorPane(); });
        pane.querySelectorAll("[data-edit-id]").forEach(b => b.addEventListener("click", () => { state.selectedId = b.getAttribute("data-edit-id"); renderEditorPane(); }));
        document.getElementById("acPlanForm")?.addEventListener("submit", async e => {
          e.preventDefault();
          const btn = document.getElementById("acSavePlanBtn");
          let rawEx = document.getElementById("acPlEx").value.trim();
          if (rawEx && !rawEx.startsWith("[")) {
            const lines = rawEx.split("\n").map(l => l.trim()).filter(Boolean);
            rawEx = JSON.stringify(lines.map(name => ({ name, sets: 3, reps: "12", weight: 0 })));
          }
          const item = {
            docId: cur ? cur.docId : "",
            id: cur ? cur.id : Date.now(),
            name: document.getElementById("acPlName").value.trim(),
            category: document.getElementById("acPlCat").value.trim(),
            creatorName: document.getElementById("acPlCreator").value.trim(),
            location: document.getElementById("acPlLoc").value.trim(),
            warmupMinutes: Number(document.getElementById("acPlWarm").value || 5),
            cooldownMinutes: Number(document.getElementById("acPlCool").value || 5),
            restBasicSeconds: Number(document.getElementById("acPlRest").value || 120),
            restIsoSeconds: 60,
            description: document.getElementById("acPlDesc").value.trim(),
            exercisesJson: rawEx || "[]"
          };
          if (btn) { btn.disabled = true; btn.textContent = "Speichert…"; }
          try {
            const saved = await global.FKCloud.saveTrainingPlanAdmin(item);
            const idx = state.plans.findIndex(x => x.docId === saved.docId);
            if (idx >= 0) state.plans[idx] = saved; else state.plans.push(saved);
            state.selectedId = saved.docId;
            await logCloudChange("Trainingspläne", idx >= 0 ? "Aktualisiert" : "Erstellt", saved.name);
            renderCategorySidebar(); renderEditorPane(); renderPhonePreview();
            setToast(`✓ Trainingsplan „${saved.name}“ in Firestore (training_plans) gespeichert!`);
          } catch (err) {
            setToast("Cloud-Fehler: " + err.message, true);
            if (btn) { btn.disabled = false; btn.textContent = "Plan in Cloud speichern"; }
          }
        });
        document.getElementById("acDelPlanBtn")?.addEventListener("click", async () => {
          if (!cur || !confirm(`Trainingsplan „${cur.name}“ wirklich löschen?`)) return;
          try {
            await global.FKCloud.deleteTrainingPlanAdmin(cur.docId);
            state.plans = state.plans.filter(x => x.docId !== cur.docId);
            await logCloudChange("Trainingspläne", "Gelöscht", cur.name);
            state.selectedId = null;
            renderCategorySidebar(); renderEditorPane(); renderPhonePreview();
            setToast(`✓ Trainingsplan „${cur.name}“ gelöscht.`);
          } catch (err) { setToast("Fehler: " + err.message, true); }
        });
      }
    }

    const cloudReady = !!(global.FKCloud && global.FKCloud.isReady && global.FKCloud.isReady());
    container.innerHTML = `
      <div class="ac-editor-shell">
        <div class="wb-topbar">
          <div class="wb-topbar-left">
            <div class="wb-title-block">
              <strong>Inhalt-Editor (App &amp; WebApp)</strong>
              <div class="wb-ver-line">
                <span class="ac-cloud-pill ${cloudReady ? "is-online" : "is-offline"}" id="acTopCloudPill">
                  ${cloudReady ? "● Live-Cloud aktiv (fitnessapp-c2e81)" : "○ Offline"}
                </span>
                <span class="wb-version-pill" id="acSyncTimePill">${state.lastSyncAt ? "Sync: " + formatTs(state.lastSyncAt) : "Bereit"}</span>
              </div>
            </div>
          </div>
          <div class="wb-topbar-right">
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="acReloadCloudBtn">↻ Aus Cloud laden</button>
          </div>
        </div>

        <!-- Schnellaktionen-Leiste: Banner hinzufügen, skalieren, Mehrfach-Modus, KI-Modus, Vorschau-Klick-Tool -->
        <div class="ac-quick-bar" id="acQuickBar">
          <button type="button" class="ac-quick-btn is-primary" id="acQuickAddBannerBtn">+ Banner hinzufügen</button>
          <button type="button" class="ac-quick-btn" id="acQuickScaleBannerBtn">Banner skalieren</button>
          <button type="button" class="ac-quick-btn" id="acQuickMultiBtn">Mehrere bearbeiten</button>
          <button type="button" class="ac-quick-btn is-ai" id="acQuickAiBtn">KI-Modus</button>
          <button type="button" class="ac-quick-btn is-active" id="acQuickPickBtn" title="2-Wege-Steuerung: Klick in der Vorschau wählt direkt das passende Element im Editor">2-Wege-Klick: AN</button>
        </div>

        <div class="wb-toast-bar" id="acToastBar" style="display:none;"></div>

        <div class="ac-workspace">
          <aside class="ac-sidebar">
            <div class="wb-panel-head"><span>Studio-Inhalte (Cloud)</span></div>
            <div class="ac-cat-list" id="acCatList"></div>
          </aside>

          <section class="ac-main-col">
            <div id="acAiPanelHost" style="display:none;"></div>
            <div class="ac-main-pane" id="acEditorPane"></div>
          </section>

          <aside class="ac-phone-col">
            <div class="wb-panel-head">
              <span id="acPreviewTitle">1:1 Vorschau</span>
              <div class="ac-preview-head-btns">
                <button type="button" class="ac-pick-toggle-btn is-active" id="acPreviewPickBtn" title="2-Wege-Klick in Vorschau ein-/ausschalten">Klick-Auswahl</button>
                <button type="button" class="ac-expand-btn" id="acExpandPreviewBtn" title="Live-Vorschau groß öffnen">⤢ Vergrößern</button>
              </div>
            </div>
            <div class="ac-sys-bar">
              <div class="ac-sys-switch" id="acMiniSysSwitch" role="group" aria-label="Vorschau-System wählen">
                <button type="button" class="ac-sys-btn active" data-sys="android">Android</button>
                <button type="button" class="ac-sys-btn" data-sys="webapp">WebApp</button>
                <button type="button" class="ac-sys-btn is-disabled" disabled title="iOS App noch nicht entwickelt">iOS <span class="ac-sys-ios-hint">Bald</span></button>
              </div>
              <div class="ac-web-dev-row" id="acMiniWebDevRow" style="display:none;">
                <button type="button" class="ac-web-dev-btn active" data-web-dev="desktop">Desktop</button>
                <button type="button" class="ac-web-dev-btn" data-web-dev="tablet">Tablet</button>
                <button type="button" class="ac-web-dev-btn" data-web-dev="mobile">Mobil</button>
              </div>
            </div>
            <div class="ac-inch-bar" id="acInchBar" aria-label="Smartphone-Zollgröße wählen"></div>
            <div class="ac-pv-screen-bar" id="acPreviewScreenBar" aria-label="Vorschau-Screen wählen"></div>
            <div class="ac-phone-stage ac-phone-stage-real" id="acPhoneStage">
              <div class="ac-phone-bezel" id="acPhoneBezel">
                <div id="acLivePreviewCanvas" class="ac-pv-canvas"></div>
                <iframe id="acLiveWebAppFrame" class="ac-webapp-ro-frame" style="display:none;" title="WebApp 1:1 Vorschau (Nur Ansicht)"></iframe>
              </div>
            </div>
          </aside>
        </div>
      </div>
    `;

    const outerStage = document.getElementById("acPhoneStage");
    const miniWebFrame = document.getElementById("acLiveWebAppFrame");
    const miniWebDevRow = document.getElementById("acMiniWebDevRow");
    const miniTitleEl = document.getElementById("acPreviewTitle");
    const editorPaneEl = document.getElementById("acEditorPane");

    // Quick-Action-Bar Events
    document.getElementById("acQuickAddBannerBtn")?.addEventListener("click", () => {
      state.activeCat = "news";
      multiEditMode = false;
      resetBannerDraft(null);
      renderCategorySidebar();
      renderEditorPane();
      updateQuickBarStates();
      syncMiniPreview(true);
      setToast("Neuer Banner gestartet – Foto/GIF laden & Plätze in der Liste oder 1:1 Vorschau mehrfach auswählen!");
    });

    document.getElementById("acQuickScaleBannerBtn")?.addEventListener("click", openQuickBannerScaler);

    document.getElementById("acQuickMultiBtn")?.addEventListener("click", () => {
      if (state.activeCat === "dashboard") {
        setToast("Tipp & In-App-Banner zeigt bereits alle 5 Banner gleichzeitig an!");
        return;
      }
      multiEditMode = !multiEditMode;
      updateQuickBarStates();
      renderEditorPane();
    });

    document.getElementById("acQuickAiBtn")?.addEventListener("click", () => {
      aiModeOpen = !aiModeOpen;
      updateQuickBarStates();
      renderAiModePanel();
    });

    const togglePickMode = () => {
      previewPickMode = !previewPickMode;
      updateQuickBarStates();
      syncMiniPreview(false);
      setToast(
        previewPickMode
          ? "2-Wege-Klick AKTIV: Klick auf Elemente in der Vorschau wählt sie sofort links im Editor aus (Doppelklick = Detailansicht)."
          : "Detail-Vorschau-Modus: Klick auf Banner öffnet jetzt direkt die Detailansicht."
      );
    };
    document.getElementById("acQuickPickBtn")?.addEventListener("click", togglePickMode);
    document.getElementById("acPreviewPickBtn")?.addEventListener("click", togglePickMode);

    // Live-Vorschau reagiert sofort beim Tippen / Hochladen im Editor-Formular
    if (editorPaneEl) {
      const onLiveEdit = () => {
        androidRotatorIdx = 0;
        syncMiniPreview(false);
      };
      editorPaneEl.addEventListener("input", onLiveEdit);
      editorPaneEl.addEventListener("change", onLiveEdit);
    }

    const refitMini = () => {
      const spec = getPreviewSpec(previewSystem, previewWebDevice);
      if (miniTitleEl) miniTitleEl.textContent = `1:1 Vorschau · ${spec.label}`;
      if (miniWebDevRow) miniWebDevRow.style.display = previewSystem === "webapp" ? "flex" : "none";
      syncMiniPreview(false);
    };

    if (global._fkAcMsgHandler) {
      global.removeEventListener("message", global._fkAcMsgHandler);
    }
    global._fkAcMsgHandler = ev => {
      if (!ev || !ev.data) return;
      if (ev.data.type === "fk_android_preview_ready") {
        const mf = document.getElementById("acLiveWebAppFrame");
        if (mf && ev.source === mf.contentWindow) {
          miniWebAppReady = true;
          syncMiniPreview(true);
        }
      } else if (ev.data.type === "fk_preview_picked" && ev.data.category) {
        jumpToPickedArea(ev.data.category, "", "", ev.data.itemTitle || "", ev.data.focusScreen || "", ev.data.focusField || "");
      }
    };
    global.addEventListener("message", global._fkAcMsgHandler);

    miniWebFrame?.addEventListener("load", () => {
      miniWebAppReady = true;
      setTimeout(() => syncMiniPreview(true), 120);
    });

    document.querySelectorAll("#acMiniSysSwitch [data-sys]").forEach(btn => {
      btn.addEventListener("click", () => {
        const nextSys = btn.getAttribute("data-sys") || "android";
        if (btn.disabled || (nextSys === "webapp" && isSelectionAppOnly())) {
          setToast("Reiner App-Banner – für diesen Bereich gibt es nur Smartphone-Größen (kein Desktop/Web).", true);
          return;
        }
        previewSystem = nextSys;
        document.querySelectorAll("#acMiniSysSwitch [data-sys]").forEach(b => b.classList.toggle("active", b === btn));
        requestAnimationFrame(() => {
          refitMini();
          syncMiniPreview(true);
        });
      });
    });

    document.querySelectorAll("#acMiniWebDevRow [data-web-dev]").forEach(btn => {
      btn.addEventListener("click", () => {
        previewWebDevice = btn.getAttribute("data-web-dev") || "desktop";
        document.querySelectorAll("#acMiniWebDevRow [data-web-dev]").forEach(b => b.classList.toggle("active", b === btn));
        requestAnimationFrame(refitMini);
      });
    });

    if (global._fkAcPhoneObs) { try { global._fkAcPhoneObs.disconnect(); } catch (_) {} }
    if (typeof ResizeObserver !== "undefined" && outerStage) {
      global._fkAcPhoneObs = new ResizeObserver(refitMini);
      global._fkAcPhoneObs.observe(outerStage);
    }
    requestAnimationFrame(refitMini);

    document.getElementById("acExpandPreviewBtn")?.addEventListener("click", openEnlargedMobilePreview);

    document.getElementById("acReloadCloudBtn")?.addEventListener("click", async () => {
      setToast("Lade aktuelle Daten aus Firebase Firestore…");
      const ok = await refreshAllFromCloud();
      renderCategorySidebar();
      renderEditorPane();
      syncMiniPreview(true);
      const pill = document.getElementById("acSyncTimePill");
      if (pill && state.lastSyncAt) pill.textContent = "Sync: " + formatTs(state.lastSyncAt);
      setToast(ok ? "✓ Alle 7 Inhaltsbereiche frisch aus der Cloud geladen." : "Cloud derzeit nicht erreichbar.", !ok);
    });

    renderCategorySidebar();
    renderEditorPane();
    updateQuickBarStates();
    syncMiniPreview(true);

    if (!state.loaded) {
      refreshAllFromCloud().then(ok => {
        if (!document.getElementById("acCatList")) return;
        renderCategorySidebar();
        renderEditorPane();
        renderPhonePreview(true);
        const pill = document.getElementById("acSyncTimePill");
        if (ok && pill) pill.textContent = "Sync: " + formatTs(state.lastSyncAt);
      });
    }
  }

  // =========================================================================
  // 3. APP BUILD-EDITOR (Vorbereitet für Phase 2: Neue Funktionen & Builds)
  // =========================================================================
  function renderAndroidBuildEditor(container, onOpenContent) {
    if (!container) return;
    container.innerHTML = `
      <div class="webseite-view">
        <div class="ac-hero-head">
          <div>
            <h2>Android App – Build-Editor (Neue Funktionen)</h2>
            <p class="webseite-subtitle">Getrennt vom Inhalt-Editor: Hier werden zukünftig neue App-Funktionen, Module, Feature-Flags und App-Builds konfiguriert.</p>
          </div>
          <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acBuildToContentBtn">→ Zu Inhalte wechseln</button>
        </div>

        <div class="ac-build-grid">
          <div class="webseite-editor-card">
            <h3>Funktions-Module &amp; Feature-Flags</h3>
            <p class="ac-empty-hint">Ein-/Ausschalten einzelner App-Bereiche (z. B. BitMe 3D, Community Map, CrownBot KI, Vitalwerte, Gewinnspiele) je Studio – geplant für Ausbaustufe 2.</p>
          </div>
          <div class="webseite-editor-card">
            <h3>Neue Screens &amp; Workflows</h3>
            <p class="ac-empty-hint">Struktur-Editor für neue Funktionen in <strong>FitnessKindV6</strong> (Kotlin/Android + WebApp-Spiegelung) mit direkter GitHub-/Build-Vorbereitung.</p>
          </div>
          <div class="webseite-editor-card">
            <h3>App-Versionen &amp; Rollout</h3>
            <p class="ac-empty-hint">Versionsverwaltung, Mindest-App-Version in Firestore und gestaffelte Freigabe für Studiomitglieder.</p>
          </div>
        </div>
      </div>
    `;
    document.getElementById("acBuildToContentBtn")?.addEventListener("click", () => {
      if (onOpenContent) onOpenContent();
    });
  }

  // =========================================================================
  // 4. CLOUD-STATUS & SYNC-ÜBERSICHT (inkl. Standard-Banner-Widgets & API-Keys)
  // =========================================================================
  function renderAndroidCloudStatus(container) {
    if (!container) return;
    let statusTestOut = "";

    function draw() {
      const cloudReady = !!(global.FKCloud && global.FKCloud.isReady && global.FKCloud.isReady());
      const d = state.dashboard || getDefaultDashboardCfg();
      const curModel = d.bannerWidgetDesignModel || "fitness_dark";
      const curAccent = d.bannerWidgetAccentColor || "#FF0000";
      const apiCfg = getNormalizedApiCfg(d.widgetApiConfig);
      const widgets = normalizeWidgetsLocal(d.bannerWidgets);
      const activeWgCount = widgets.filter(w => w.enabled).length;
      const models = getWidgetDesignModels();

      container.innerHTML = `
        <div class="webseite-view">
          <div class="ac-hero-head">
            <div>
              <h2>Cloud-Verteilung (Android App &amp; WebApp)</h2>
              <p class="webseite-subtitle">Alle Speicherungen im Inhalt-Editor landen direkt in Firebase Firestore (<code>fitnessapp-c2e81</code>) und erreichen die Kunden-Apps in Echtzeit.</p>
            </div>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acStatusSyncBtn">↻ Cloud-Status prüfen</button>
          </div>

          <div class="webseite-editor-card">
            <div class="ac-log-head">
              <div>
                <h3>Standard-Banner-Widgets · Design-Modell &amp; API-Keys</h3>
                <p class="webseite-subtitle" style="margin:2px 0 0;">Einheitliches Design für alle dynamischen Fitness-Banner (${activeWgCount} / ${widgets.length} Widgets aktiv · Keine unnötigen Werte wie UV-Index).</p>
              </div>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="acCloudJumpWidgetsBtn">→ Fitness-Widgets im Inhalts-Manager öffnen</button>
            </div>

            <div class="ac-wg-models-grid" style="margin-top:10px;">
              ${models.map(m => `
                <button type="button" class="ac-wg-model-card${m.id === curModel ? " is-selected" : ""}" data-cloud-model="${esc(m.id)}">
                  <div class="ac-wg-model-head">
                    <strong>${esc(m.name)}</strong>
                    <span class="ac-wg-model-badge">${m.id === curModel ? "✓ Aktiv" : esc(m.badge)}</span>
                  </div>
                  <div class="ac-wg-mini-banner model-${esc(m.id)}" style="--wg-acc:${esc(curAccent)};">
                    ${m.id === "minimal_clean" ? `<span class="ac-wg-accent-strip" style="background:${esc(curAccent)};"></span>` : ""}
                    <div class="ac-wg-mini-top">
                      <span class="ac-wg-pill">${esc((state.studios[0] && state.studios[0].name) || "Bergheim")}</span>
                      <span class="ac-wg-pill">${esc(apiCfg.weatherApiKey ? "Wetter-API" : "Open-Meteo")}</span>
                    </div>
                    <div class="ac-wg-mini-main">
                      <div>
                        <div class="ac-wg-mini-title">Studio-Wetter</div>
                        <div class="ac-wg-mini-sub">Trainings-Check fürs Gym</div>
                      </div>
                      <div class="ac-wg-mini-kpi">18°C</div>
                    </div>
                  </div>
                  <small class="ac-wg-model-desc">${esc(m.desc)}</small>
                </button>
              `).join("")}
            </div>

            <div class="ac-grid-3" style="margin-top:12px;align-items:end;">
              <div class="wb-field">
                <label>Wetter-API Quelle</label>
                <select id="acCloudWeatherProv">
                  <option value="openweathermap" ${apiCfg.weatherProvider === "openweathermap" ? "selected" : ""}>OpenWeatherMap (API-Key)</option>
                  <option value="open_meteo" ${apiCfg.weatherProvider === "open_meteo" ? "selected" : ""}>Open-Meteo (ohne Key)</option>
                </select>
              </div>
              <div class="wb-field">
                <label>OpenWeatherMap API-Key</label>
                <input type="password" id="acCloudWeatherKey" placeholder="z. B. 8e8239e9..." value="${esc(apiCfg.weatherApiKey)}" autocomplete="off">
              </div>
              <div class="wb-field">
                <label>Globale Widget-Akzentfarbe</label>
                <input type="color" id="acCloudWidgetAccent" value="${esc(curAccent)}" style="height:38px;width:72px;">
              </div>
            </div>

            <div class="ac-wg-test-row" style="margin-top:10px;">
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acCloudSaveApiBtn">Modell &amp; API-Key in Cloud speichern</button>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="acCloudTestWeatherBtn">Live-Wetter testen</button>
              <span id="acCloudWeatherMsg" class="ac-empty-hint">${esc(statusTestOut || (apiCfg.weatherApiKey ? "OpenWeatherMap API-Key hinterlegt." : "Noch kein API-Key hinterlegt (Open-Meteo Fallback aktiv)."))}</span>
            </div>
            <details style="margin-top:10px;padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;font-size:12px;line-height:1.45;color:#1e293b;">
              <summary style="cursor:pointer;font-weight:700;color:#0f172a;">Wo finde ich den OpenWeatherMap API-Key? (Anleitung &amp; Direktlinks)</summary>
              <ol style="margin:6px 0 5px 18px;padding:0;">
                <li>Bei <a href="https://home.openweathermap.org/users/sign_up" target="_blank" rel="noopener noreferrer" style="color:#dc2626;font-weight:600;">OpenWeatherMap anmelden / registrieren</a>.</li>
                <li>Zu <a href="https://home.openweathermap.org/api_keys" target="_blank" rel="noopener noreferrer" style="color:#dc2626;font-weight:600;">My API keys</a> gehen, den Schlüssel kopieren und oben einfügen.</li>
                <li>Auf <strong>Modell &amp; API-Key in Cloud speichern</strong> und danach auf <strong>Live-Wetter testen</strong> klicken (neue Keys brauchen bis zu 2 Stunden zur Aktivierung; Open-Meteo übernimmt solange automatisch).</li>
              </ol>
              <div style="color:#475569;font-size:11.5px;">
                <strong>Verlängerung &amp; Tarif:</strong> Free-Keys laufen nicht ab. Für höhere Limits Tarif unter <a href="https://home.openweathermap.org/billing_plans" target="_blank" rel="noopener noreferrer" style="color:#dc2626;font-weight:600;">OpenWeatherMap Billing Plans</a> verwalten.
              </div>
            </details>
          </div>

          <div class="webseite-editor-card">
            <div class="ac-log-head">
              <h3>Verbundene Firestore-Collections</h3>
              <span class="ac-cloud-pill ${cloudReady ? "is-online" : "is-offline"}">${cloudReady ? "● Online" : "○ Offline"}</span>
            </div>
            <div class="ac-col-table">
              ${CATEGORIES.map(c => `
                <div class="ac-col-row">
                  <span><strong>${esc(c.label)}</strong></span>
                  <code>${esc(c.collection)}</code>
                  <span class="ac-col-cnt">${getCategoryCount(c.key)} Einträge</span>
                  <span class="ac-col-ok">${cloudReady ? "✓ Live verbunden" : "Cache"}</span>
                </div>
              `).join("")}
            </div>
          </div>

          <div class="webseite-editor-card">
            <h3>Änderungsprotokoll (Cloud-Push-Historie)</h3>
            ${state.syncLog.length ? `
              <div class="ac-sync-log-list">
                ${state.syncLog.map(item => `
                  <div class="ac-sync-log-row">
                    <span class="ac-log-badge">${esc(item.category || "App")}</span>
                    <span class="ac-log-txt"><strong>${esc(item.action || "Gespeichert")}:</strong> ${esc(item.title || "")}</span>
                    <span class="ac-log-time">${formatTs(item.ts)}</span>
                  </div>
                `).join("")}
              </div>
            ` : `<p class="ac-empty-hint">Noch keine Cloud-Änderungen protokolliert.</p>`}
          </div>
        </div>
      `;

      container.querySelectorAll("[data-cloud-model]").forEach(btn => {
        btn.addEventListener("click", () => {
          state.dashboard.bannerWidgetDesignModel = btn.getAttribute("data-cloud-model") || "fitness_dark";
          draw();
        });
      });

      document.getElementById("acCloudSaveApiBtn")?.addEventListener("click", async () => {
        const b = document.getElementById("acCloudSaveApiBtn");
        if (b) { b.disabled = true; b.textContent = "Speichert…"; }
        try {
          const prov = document.getElementById("acCloudWeatherProv")?.value || "openweathermap";
          const key = (document.getElementById("acCloudWeatherKey")?.value || "").trim();
          const acc = document.getElementById("acCloudWidgetAccent")?.value || "#FF0000";
          const nextCfg = Object.assign({}, state.dashboard, {
            bannerWidgetAccentColor: acc,
            widgetApiConfig: Object.assign(getNormalizedApiCfg(state.dashboard.widgetApiConfig), {
              weatherProvider: prov,
              weatherApiKey: key
            }),
            contentVersion: Number(state.dashboard.contentVersion || 1) + 1
          });
          state.dashboard = await global.FKCloud.saveAppDashboardConfig(nextCfg);
          await logCloudChange("Cloud-Widgets", "Aktualisiert", `Modell ${state.dashboard.bannerWidgetDesignModel}`);
          statusTestOut = "✓ Modell & API-Key in Cloud gespeichert!";
          draw();
        } catch (err) {
          statusTestOut = "Fehler: " + (err && err.message ? err.message : err);
          if (b) { b.disabled = false; b.textContent = "Modell & API-Key in Cloud speichern"; }
          const m = document.getElementById("acCloudWeatherMsg");
          if (m) m.textContent = statusTestOut;
        }
      });

      document.getElementById("acCloudTestWeatherBtn")?.addEventListener("click", async () => {
        const m = document.getElementById("acCloudWeatherMsg");
        if (m) m.textContent = "Lädt Wetter-API…";
        const firstStudio = state.studios[0] || { name: "Bergheim", latitude: 50.9547, longitude: 6.6394 };
        const res = await global.FKCloud.fetchStudioWeatherForWidget(firstStudio, {
          weatherProvider: document.getElementById("acCloudWeatherProv")?.value || "openweathermap",
          weatherApiKey: (document.getElementById("acCloudWeatherKey")?.value || "").trim(),
          weatherFallbackToOpenMeteo: true
        });
        statusTestOut = res && res.ok
          ? `✓ ${res.studio}: ${res.emoji} ${res.tempLabel} · ${res.condition} (${res.provider})`
          : `${(res && res.error) || "Test fehlgeschlagen"}`;
        if (m) m.textContent = statusTestOut;
      });

      document.getElementById("acCloudJumpWidgetsBtn")?.addEventListener("click", () => {
        global._pendingAndroidCat = "widgets";
        if (typeof global.selectPlatform === "function") {
          global.selectPlatform("inhalte", "inhalte-editor");
        }
      });

      document.getElementById("acStatusSyncBtn")?.addEventListener("click", async () => {
        await refreshAllFromCloud();
        draw();
      });
    }
    draw();
    if (!state.loaded) {
      refreshAllFromCloud().then(() => { if (container.querySelector(".ac-col-table")) draw(); });
    }
  }

  global.FKAndroidContentEditor = {
    renderAndroidDataSummary,
    renderAndroidAppOverview,
    openAndroidContentEditor,
    renderAndroidBuildEditor,
    renderAndroidCloudStatus,
    refreshAllFromCloud,
    CATEGORIES
  };
})(window);
