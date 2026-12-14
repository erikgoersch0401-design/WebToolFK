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
    { key: "news", label: "Home-Banner & News", collection: "news", icon: "📰", desc: "Aktions-Banner & News-Karten im Home-Dashboard-Rotator" },
    { key: "dashboard", label: "Tipp & In-App-Banner", collection: "admin_config", icon: "🔥", desc: "Tipp des Tages, Training-/Community-Banner & Gutschein-Aktionen" },
    { key: "courses", label: "Kurse & Kurs-Banner", collection: "courses", icon: "🗓️", desc: "Kursplan, Trainer, Zeiten, Plätze & Kurs-Banner" },
    { key: "challenges", label: "Wettkämpfe & Challenges", collection: "challenges", icon: "🏆", desc: "Wettkämpfe, Challenges, Schwierigkeitsgrade & Banner" },
    { key: "memberships", label: "Preise & Verträge", collection: "memberships", icon: "💳", desc: "Tarife, Rabatt-Aktionen, Startpaket, Laufzeit & Leistungen" },
    { key: "studios", label: "Studios & Auslastung", collection: "studios", icon: "🏢", desc: "Standorte, Live-Auslastung, Öffnungszeiten & Kontaktdaten" },
    { key: "plans", label: "Trainingspläne", collection: "training_plans", icon: "🏋️", desc: "Offizielle Studio-Trainingspläne mit Übungen & Pausenzeiten" }
  ];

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
      tipOfTheDayTitle: "🔥 Tipp des Tages",
      tipOfTheDayContent: "0,5 L Wasser vor jeder Mahlzeit! Trinke mindestens 30 Minuten vor dem Essen ein großes Glas Wasser.",
      tipOfTheDayBgColor: "#2D1E05",
      rotatorIntervalSec: 8,
      welcomeSubtext: "Willkommen zurück im Studio!",
      homeHeroBannerUrl: "",
      homeHeroBannerActive: false,
      trainingBannerUrl: "",
      trainingBannerText: "",
      trainingBannerActive: false,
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
    if (key === "dashboard") {
      let c = 1; // Tipp des Tages
      if (state.dashboard.homeHeroBannerActive) c++;
      if (state.dashboard.trainingBannerActive) c++;
      if (state.dashboard.communityNoticeActive) c++;
      if (state.dashboard.voucherPromoActive) c++;
      return c;
    }
    if (key === "courses") return state.courses.length;
    if (key === "challenges") return state.challenges.length;
    if (key === "memberships") return state.memberships.length;
    if (key === "studios") return state.studios.length;
    if (key === "plans") return state.plans.length;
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
              <h2>Inhalte – Zentrale Cloud-Übersicht</h2>
              <p class="webseite-subtitle">Alle dynamischen Studio-Inhalte zentral pflegen und live an <strong>Android App</strong>, <strong>WebApp</strong> und künftig <strong>iOS</strong> ausliefern.</p>
            </div>
            <div class="ac-head-actions">
              <span class="ac-cloud-pill ${cloudReady ? "is-online" : "is-offline"}">
                ${cloudReady ? "● Cloud verbunden (fitnessapp-c2e81)" : "○ Offline (lokaler Cache)"}
              </span>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="acSummaryRefreshBtn">Cloud aktualisieren</button>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acSummaryOpenEditorBtn">Inhalt-Editor öffnen</button>
            </div>
          </div>

          <div class="ac-split-cards">
            <div class="ac-mode-card is-focus">
              <div class="ac-mode-badge">Aktiv · Zentraler Inhalt-Editor</div>
              <h3>Inhalt-Editor (App &amp; WebApp)</h3>
              <p>Regelmäßig aktualisierte Studio-Inhalte einmal bearbeiten und sofort über Firebase Firestore ausliefern: <b>Banner, News, Tagestipp, Kurse, Wettkämpfe, Preise/Verträge, Studios &amp; Trainingspläne</b>.</p>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acJumpContentBtn">Inhalt-Editor starten →</button>
            </div>
            <div class="ac-mode-card">
              <div class="ac-mode-badge is-future">Ziel-Systeme · 1:1 Live-Vorschau</div>
              <h3>Android · WebApp · iOS (Bald)</h3>
              <p>Die Live-Vorschau passt sich direkt an das gewählte System an: <b>Android</b> (Mobil 390 px), <b>WebApp</b> (Desktop, Tablet &amp; Mobil) sowie <b>iOS</b> (vorbereitet, aktuell ausgegraut).</p>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="acJumpCloudBtn">Cloud-Status ansehen</button>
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
      document.getElementById("acSummaryOpenEditorBtn")?.addEventListener("click", () => {
        if (onNavigate) onNavigate("inhalte-editor", "news");
      });
      document.getElementById("acJumpContentBtn")?.addEventListener("click", () => {
        if (onNavigate) onNavigate("inhalte-editor", "news");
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
    let multiEditMode = false; // Mehrere Inhalte pro Bereich gleichzeitig bearbeiten
    let aiModeOpen = false; // KI-Analyse & Auto-Ausfüll-Modus
    let previewPickMode = false; // Anklickbares Tool in Vorschau -> springt direkt zum Bereich im Editor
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
      dashboard: { nav: "home", screenTitle: "Home · In-App-Banner", url: "webapp.fitnesskind.de/#home" },
      courses: { nav: "training", screenTitle: "Training · Kurs-Banner", url: "webapp.fitnesskind.de/#kurse" },
      challenges: { nav: "training", screenTitle: "Training · Wettkämpfe", url: "webapp.fitnesskind.de/#wettkaempfe" },
      memberships: { nav: "home", screenTitle: "Mitglied werden · Tarife", url: "webapp.fitnesskind.de/#tarife" },
      studios: { nav: "home", screenTitle: "Studios & Auslastung", url: "webapp.fitnesskind.de/#studios" },
      plans: { nav: "training", screenTitle: "Training · Pläne", url: "webapp.fitnesskind.de/#plaene" }
    };

    function getPreviewSpec(sys, webDev) {
      if (sys === "webapp") {
        return PREVIEW_SPECS["webapp_" + (webDev || "desktop")] || PREVIEW_SPECS.webapp_desktop;
      }
      return PREVIEW_SPECS.android;
    }

    function readVal(id) {
      const el = document.getElementById(id);
      return el ? String(el.value || "").trim() : "";
    }
    function readChecked(id, fallback) {
      const el = document.getElementById(id);
      return el ? !!el.checked : !!fallback;
    }

    // Baut die reinen Banner-Daten (gespeicherte Cloud-Daten + aktueller Live-Entwurf aus dem Formular)
    function collectPreviewBanners(cat) {
      const banners = [];
      const isEditingActiveCat = (cat === state.activeCat);

      if (cat === "news") {
        if (isEditingActiveCat && document.getElementById("acNewsForm")) {
          const t = readVal("acNewsTitle");
          const c = readVal("acNewsContent");
          const img = readVal("acNewsImg");
          const theme = readVal("acNewsTheme") || "Gym";
          if (t || c || img) {
            banners.push({
              id: "__draft__",
              isDraft: true,
              badge: `Entwurf · ${theme}`,
              badgeClass: "is-red",
              bg: DASHBOARD_THEMES[theme] || "#1A1A1A",
              imageUrl: img,
              title: t || "Neuer Home-Banner",
              text: c || "Beschreibung erscheint hier…",
              metaLeft: readChecked("acNewsActive", true) ? "Aktiv in App" : "Inaktiv",
              facts: [
                "Bereich: Home-Dashboard",
                "Design-Thema: " + theme,
                readVal("acNewsStart") ? "Ab: " + readVal("acNewsStart") : "Sofort sichtbar",
                readVal("acNewsEnd") ? "Bis: " + readVal("acNewsEnd") : "Unbegrenzt"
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
            bg: DASHBOARD_THEMES[theme] || "#1A1A1A",
            imageUrl: n.imageUrl || "",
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
        const d = (isEditingActiveCat && document.getElementById("acDashForm")) ? {
          tipOfTheDayTitle: readVal("acTipTitle") || state.dashboard.tipOfTheDayTitle,
          tipOfTheDayContent: readVal("acTipContent") || state.dashboard.tipOfTheDayContent,
          homeHeroBannerActive: readChecked("acHeroAct", state.dashboard.homeHeroBannerActive),
          homeHeroBannerTitle: readVal("acHeroTitle") || state.dashboard.homeHeroBannerTitle,
          homeHeroBannerUrl: readVal("acHeroImg") || state.dashboard.homeHeroBannerUrl,
          trainingBannerActive: readChecked("acTrAct", state.dashboard.trainingBannerActive),
          trainingBannerTitle: readVal("acTrTitle") || state.dashboard.trainingBannerTitle,
          trainingBannerText: readVal("acTrText") || state.dashboard.trainingBannerText,
          trainingBannerUrl: readVal("acTrImg") || state.dashboard.trainingBannerUrl,
          communityNoticeActive: readChecked("acComAct", state.dashboard.communityNoticeActive),
          communityNoticeTitle: readVal("acComTitle") || state.dashboard.communityNoticeTitle,
          communityNoticeText: readVal("acComText") || state.dashboard.communityNoticeText,
          voucherPromoActive: readChecked("acVouAct", state.dashboard.voucherPromoActive),
          voucherPromoTitle: readVal("acVouTitle") || state.dashboard.voucherPromoTitle,
          voucherPromoText: readVal("acVouText") || state.dashboard.voucherPromoText
        } : state.dashboard;

        banners.push({
          id: "tip",
          badge: "Home · Tagestipp",
          badgeClass: "is-amber",
          bg: "#2D1E05",
          imageUrl: d.homeHeroBannerActive ? (d.homeHeroBannerUrl || "") : "",
          title: d.tipOfTheDayTitle || "🔥 Tipp des Tages",
          text: d.tipOfTheDayContent || "",
          metaLeft: "Home-Dashboard",
          facts: ["Bereich: HomeFragment", "Dokument: admin_config/global_dashboard"]
        });
        if (d.homeHeroBannerActive) {
          banners.push({
            id: "hero",
            badge: "Home · Aktions-Banner",
            badgeClass: "is-red",
            bg: "#450A0A",
            imageUrl: d.homeHeroBannerUrl || "",
            title: d.homeHeroBannerTitle || "Home Aktions-Banner",
            text: "Wird prominent im Home-Bereich von Android & WebApp eingeblendet.",
            metaLeft: "Aktiv",
            facts: ["Position: Home-Screen", "Echtzeit-Sync via Firestore"]
          });
        }
        if (d.trainingBannerActive) {
          banners.push({
            id: "tr",
            badge: "Training · Banner",
            badgeClass: "is-green",
            bg: "#052D1E",
            imageUrl: d.trainingBannerUrl || "",
            title: d.trainingBannerTitle || "Training-Aktion",
            text: d.trainingBannerText || "",
            metaLeft: "Training-Tab",
            facts: ["Position: TrainingFragment", "Status: Aktiv"]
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
            metaLeft: "Community-Tab",
            facts: ["Position: CommunityFragment", "Status: Aktiv"]
          });
        }
        if (d.voucherPromoActive) {
          banners.push({
            id: "vou",
            badge: "Gutschein / Gewinnspiel",
            badgeClass: "is-red",
            bg: "#3B0A1A",
            imageUrl: "",
            title: d.voucherPromoTitle || "Gutschein-Aktion",
            text: d.voucherPromoText || "",
            metaLeft: "Gutschein-Banner",
            facts: ["Position: Home & Gutscheine", "Status: Aktiv"]
          });
        }
      } else if (cat === "courses") {
        if (isEditingActiveCat && document.getElementById("acCourseForm")) {
          const t = readVal("acCoTitle");
          const img = readVal("acCoImg");
          if (t || img) {
            banners.push({
              id: "__draft__",
              isDraft: true,
              badge: `Entwurf · ${readVal("acCoDay") || "Kurs"}`,
              badgeClass: "is-red",
              bg: "#1A1A22",
              imageUrl: img,
              title: t || "Neuer Kurs",
              text: readVal("acCoDesc") || `${readVal("acCoTrainer") || "Trainer"} · ${readVal("acCoStudio") || "Studio"}`,
              metaLeft: `${readVal("acCoTime") || "Uhrzeit"} · ${readVal("acCoMax") || "20"} Plätze`,
              facts: [
                "Tag: " + (readVal("acCoDay") || "–"),
                "Uhrzeit: " + (readVal("acCoTime") || "–"),
                "Trainer: " + (readVal("acCoTrainer") || "–"),
                "Studio: " + (readVal("acCoStudio") || "–")
              ]
            });
          }
        }
        state.courses.forEach(c => {
          if (isEditingActiveCat && state.selectedId === c.docId && banners.some(b => b.isDraft)) return;
          banners.push({
            id: c.docId,
            badge: c.dayOfWeek || "Kurs",
            badgeClass: "is-green",
            bg: "#171720",
            imageUrl: c.imageUrl || "",
            title: c.title || "Kurs",
            text: c.description || `${c.trainer || ""} · ${c.studio || ""}`,
            metaLeft: `${c.time || ""} · max. ${c.maxParticipants || 20} Plätze`,
            facts: [
              "Tag: " + (c.dayOfWeek || "–"),
              "Uhrzeit: " + (c.time || "–"),
              "Trainer: " + (c.trainer || "–"),
              "Studio: " + (c.studio || "–")
            ]
          });
        });
      } else if (cat === "challenges") {
        if (isEditingActiveCat && document.getElementById("acChalForm")) {
          const t = readVal("acChTitle");
          const img = readVal("acChImg");
          if (t || img) {
            banners.push({
              id: "__draft__",
              isDraft: true,
              badge: `Entwurf · ${readVal("acChDiff") || "Challenge"}`,
              badgeClass: "is-red",
              bg: "#231217",
              imageUrl: img,
              title: t || "Neue Challenge",
              text: readVal("acChDesc") || "Wettkampf-Beschreibung…",
              metaLeft: readVal("acChReward") ? "🏆 " + readVal("acChReward") : "Wettkampf",
              facts: [
                "Schwierigkeit: " + (readVal("acChDiff") || "Mittel"),
                "Zeitraum: " + (readVal("acChStart") || "–") + " bis " + (readVal("acChEnd") || "–"),
                "Preis/Belohnung: " + (readVal("acChReward") || "–")
              ]
            });
          }
        }
        state.challenges.forEach(c => {
          if (isEditingActiveCat && state.selectedId === c.docId && banners.some(b => b.isDraft)) return;
          banners.push({
            id: c.docId,
            badge: c.difficulty || "Challenge",
            badgeClass: "is-amber",
            bg: "#1F1419",
            imageUrl: c.imageUrl || "",
            title: c.title || "Wettkampf",
            text: c.description || "",
            metaLeft: c.reward ? "🏆 " + c.reward : `${c.startDate || ""} – ${c.endDate || ""}`,
            facts: [
              "Level: " + (c.difficulty || "Mittel"),
              "Start: " + (c.startDate || "–"),
              "Ende: " + (c.endDate || "–"),
              "Preis: " + (c.reward || "–")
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
              bg: "#1B1114",
              imageUrl: "",
              title: n,
              priceText: formatEuro(p) + " / Monat",
              priceSub: `${dur} Monate Laufzeit · Startpaket ${formatEuro(readVal("acMemStarter") || 0)}`,
              text: readVal("acMemServices") || "Leistungen des Tarifs…",
              metaLeft: readChecked("acMemActive", true) ? "Buchbar in App" : "Inaktiv",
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
            badge: m.promotionName || "Mitgliedschaft",
            badgeClass: m.promotionName ? "is-red" : "is-green",
            bg: "#181820",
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
              bg: "#161B22",
              imageUrl: "",
              title: "🏢 " + n,
              text: `${readVal("acStAddr") || "Adresse"}\n${readVal("acStHours") || ""}`,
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
            bg: "#161B22",
            imageUrl: "",
            title: "🏢 " + (s.name || "Studio"),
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
              bg: "#161E1B",
              imageUrl: "",
              title: "🏋️ " + n,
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
            badge: p.category || "Trainingsplan",
            badgeClass: "is-green",
            bg: "#141D1A",
            imageUrl: "",
            title: "🏋️ " + (p.name || "Trainingsplan"),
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

    // Baut den Payload für die 1:1 WebApp Read-Only Vorschau (inkl. Live-Entwurf aus dem Formular!)
    function buildWebAppPayload(catOverride, shouldNavigate, themeOverride) {
      const cat = catOverride || state.activeCat;
      const newsList = state.news.map(n => Object.assign({}, n));
      const dashObj = Object.assign({}, state.dashboard);
      let focusTitle = "";

      if (cat === "news" && document.getElementById("acNewsForm")) {
        const t = readVal("acNewsTitle");
        const c = readVal("acNewsContent");
        const img = readVal("acNewsImg");
        if (t || c || img) {
          focusTitle = t || "Neuer Home-Banner";
          const draftNews = {
            id: state.selectedId || "__draft__",
            title: focusTitle,
            content: c || "Beschreibung…",
            imageUrl: img,
            theme: readVal("acNewsTheme") || "Gym",
            isActive: readChecked("acNewsActive", true),
            startTime: 0,
            endTime: 0
          };
          const idx = state.selectedId ? newsList.findIndex(x => x.id === state.selectedId) : -1;
          if (idx >= 0) newsList[idx] = draftNews;
          else newsList.unshift(draftNews);
        }
      } else if (cat === "dashboard" && document.getElementById("acDashForm")) {
        dashObj.tipOfTheDayTitle = readVal("acTipTitle") || dashObj.tipOfTheDayTitle;
        dashObj.tipOfTheDayContent = readVal("acTipContent") || dashObj.tipOfTheDayContent;
        dashObj.homeHeroBannerActive = readChecked("acHeroAct", dashObj.homeHeroBannerActive);
        dashObj.homeHeroBannerTitle = readVal("acHeroTitle") || dashObj.homeHeroBannerTitle;
        dashObj.homeHeroBannerUrl = readVal("acHeroImg") || dashObj.homeHeroBannerUrl;
      }

      return {
        type: "fk_android_preview_sync",
        system: "webapp",
        category: cat,
        navigate: shouldNavigate !== false,
        focusNewsTitle: focusTitle,
        theme: themeOverride || (document.body.classList.contains("dark-mode") ? "dark" : "light"),
        data: {
          news: newsList,
          dashboard: dashObj,
          courses: state.courses,
          challenges: state.challenges,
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
      detail.innerHTML = `
        <div class="ac-pv-detail-card" role="dialog" aria-label="Geöffneter Banner">
          ${item.imageUrl ? `<img class="ac-pv-detail-img" src="${esc(item.imageUrl)}" alt="${esc(item.title)}">` : ""}
          <div class="ac-pv-detail-content">
            <div class="ac-pv-detail-head">
              <div>
                <span class="ac-pv-badge ${esc(item.badgeClass || "is-red")}" style="margin-bottom:6px;">${esc(item.badge || "Banner")}</span>
                <h4>${esc(item.title)}</h4>
              </div>
              <button type="button" class="ac-pv-detail-close" aria-label="Banner schließen">×</button>
            </div>
            ${item.priceText ? `
              <div style="font-size:20px;font-weight:900;color:#dc2626;">${esc(item.priceText)}</div>
              <div style="font-size:12px;opacity:0.75;margin-top:-6px;">${esc(item.priceSub || "")}</div>
            ` : ""}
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
    }

    // 1:1 Android FitnessKindV6 Screen-Vorschau (activity_profile.xml + fragment_home.xml + layout_navigation_bar.xml)
    // KEINE App-Emulation: Navigation, Profil, Check-In & App-Buttons sind gesperrt – NUR die Banner sind sichtbar & öffnen sich bei Klick!
    function renderAndroid1to1Screen(canvasEl, opts) {
      if (!canvasEl) return;
      const cat = (opts && opts.category) || state.activeCat;
      const isDark = (opts && typeof opts.isDark === "boolean")
        ? opts.isDark
        : document.body.classList.contains("dark-mode");

      const sMeta = CAT_SCREEN_META[cat] || CAT_SCREEN_META.news;
      const banners = collectPreviewBanners(cat);

      const pickActive = !!previewPickMode && !(opts && opts.disablePick);
      canvasEl.classList.toggle("is-dark", isDark);
      canvasEl.classList.toggle("is-pick-mode", pickActive);
      canvasEl.classList.remove("is-wide-grid");

      const bottomNavHtml = `
        <div class="ac-and-bottomnav" aria-hidden="true">
          <div class="ac-and-bnav-item${sMeta.nav === "home" ? " is-active" : ""}" data-pick-cat="news" data-pick-lbl="Home-Banner & News">
            <svg viewBox="0 0 24 24"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>
            <span>Home</span>
          </div>
          <div class="ac-and-bnav-item${sMeta.nav === "training" ? " is-active" : ""}" data-pick-cat="plans" data-pick-lbl="Trainingspläne">
            <svg viewBox="0 0 24 24"><path d="M13.5 5.5c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zM9.8 8.9L7 23h2.1l1.8-8 2.1 2v6h2v-7.5l-2.1-2 .6-3C14.8 12 16.8 13 19 13v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1L6 8.3V13h2V9.6l1.8-.7"/></svg>
            <span>Training</span>
          </div>
          <div class="ac-and-bnav-item" data-pick-cat="dashboard" data-pick-lbl="Community-Hinweis & In-App-Banner">
            <svg viewBox="0 0 24 24"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>
            <span>Community</span>
          </div>
          <div class="ac-and-bnav-item" data-pick-cat="dashboard" data-pick-lbl="Tipp & In-App-Banner">
            <svg viewBox="0 0 24 24"><path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5zm14 3c0 .6-.4 1-1 1H6c-.6 0-1-.4-1-1v-1h14v1z"/></svg>
            <span>Crownbot</span>
          </div>
        </div>
      `;

      // HOME SCREEN (1:1 activity_profile.xml + fragment_home.xml mit cardTip Dashboard-Rotator)
      if (cat === "news" || cat === "dashboard") {
        const slides = banners.length ? banners.slice() : [];
        if (!slides.length) {
          slides.push({
            id: "tip_fallback",
            badge: "Home · Tagestipp",
            badgeClass: "is-amber",
            bg: "#2D1E05",
            imageUrl: state.dashboard.homeHeroBannerActive ? (state.dashboard.homeHeroBannerUrl || "") : "",
            title: state.dashboard.tipOfTheDayTitle || "🔥 Tipp des Tages",
            text: state.dashboard.tipOfTheDayContent || "0.5L Wasser vor jeder Mahlzeit!",
            metaLeft: "Home-Dashboard",
            facts: ["Standardkarte aus HomeFragment.kt"]
          });
        }
        if (androidRotatorIdx >= slides.length || androidRotatorIdx < 0) androidRotatorIdx = 0;
        const activeSlide = slides[androidRotatorIdx];
        const cardPickCat = (activeSlide.id === "tip" || activeSlide.id === "tip_fallback" || activeSlide.id === "hero" || activeSlide.id === "tr" || activeSlide.id === "com" || activeSlide.id === "vou") ? "dashboard" : "news";

        canvasEl.innerHTML = `
          <div class="ac-pv-and-status">
            <span>09:41</span>
            <span>FitnessKindV6 · Android · 5G</span>
          </div>
          <div class="ac-and-hotbar" aria-hidden="true">
            <span class="ac-and-icon-btn">☰</span>
            <span class="ac-and-logo-box">FK</span>
            <span class="ac-and-icon-btn">👤</span>
          </div>
          <div class="ac-and-home-fixed">
            <div class="ac-and-greeting">Guten Tag, Sportler</div>
            <span class="ac-and-member-pill" data-pick-cat="memberships" data-pick-lbl="Preise & Verträge">MITGLIED</span>
            <div class="ac-and-avatar-stage">
              <span class="ac-and-float-btn is-bell">🔔</span>
              <span class="ac-and-float-btn is-bitme">◎</span>
              <span class="ac-and-float-btn is-checkin">●</span>
              <div class="ac-and-avatar-circle">
                <svg viewBox="0 0 24 24" width="60" height="60" fill="currentColor"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>
              </div>
            </div>
            <div class="ac-and-home-row">
              <div class="ac-and-since-card" data-pick-cat="memberships" data-pick-lbl="Preise & Verträge">
                <span style="opacity:0.7;font-size:11px;">Mitglied seit:</span>
                <strong>12. Dezember 2026</strong>
              </div>
              <div class="ac-and-btn-stack">
                <div class="ac-and-std-btn" data-pick-cat="challenges" data-pick-lbl="Wettkämpfe & Challenges">Steckbrief</div>
                <div class="ac-and-std-btn" data-pick-cat="studios" data-pick-lbl="Studios & Auslastung">Studios</div>
              </div>
            </div>
          </div>
          <div class="ac-pv-body" style="padding:14px 16px;">
            <div class="ac-and-cardtip" id="acAndCardTip" data-pick-cat="${cardPickCat}" data-pick-id="${esc(activeSlide.id || "")}" data-pick-lbl="${cardPickCat === "dashboard" ? "Tipp & In-App-Banner" : "Home-Banner & News"}" style="background:${esc(activeSlide.bg || "#1A1A1A")};">
              ${activeSlide.imageUrl ? `<img class="ac-and-cardtip-bg" src="${esc(activeSlide.imageUrl)}" alt="${esc(activeSlide.title)}"><div class="ac-and-cardtip-scrim"></div>` : ""}
              <div class="ac-and-cardtip-body">
                <span class="ac-pv-badge ${esc(activeSlide.badgeClass || "")}">${esc(activeSlide.badge || "News-Banner")}</span>
                <h4 class="ac-and-cardtip-title">${esc(activeSlide.title)}</h4>
                <p class="ac-and-cardtip-text">${esc(activeSlide.text || "")}</p>
              </div>
              <div class="ac-and-cardtip-footer">
                <button type="button" class="ac-and-rot-btn" data-rot="-1" aria-label="Vorheriger Banner">‹</button>
                <span>${pickActive ? "🎯 Anklicken → im Editor öffnen" : esc(activeSlide.title) + " · Antippen zum Öffnen"}</span>
                <button type="button" class="ac-and-rot-btn" data-rot="1" aria-label="Nächster Banner">›</button>
              </div>
            </div>
            ${slides.length > 1 ? `
              <div class="ac-and-rot-dots">
                ${slides.map((_, i) => `<span class="${i === androidRotatorIdx ? "active" : ""}"></span>`).join("")}
              </div>
            ` : ""}
          </div>
          ${bottomNavHtml}
        `;

        if (pickActive) {
          canvasEl.querySelectorAll("[data-pick-cat]").forEach(el => {
            el.addEventListener("click", ev => {
              ev.preventDefault();
              ev.stopPropagation();
              jumpToPickedArea(
                el.getAttribute("data-pick-cat"),
                el.getAttribute("data-pick-id") || "",
                el.getAttribute("data-pick-lbl") || ""
              );
            });
          });
          return;
        }

        const cardTip = canvasEl.querySelector("#acAndCardTip");
        cardTip?.addEventListener("click", ev => {
          const rotBtn = ev.target && ev.target.closest ? ev.target.closest("[data-rot]") : null;
          if (rotBtn) {
            ev.stopPropagation();
            const dir = Number(rotBtn.getAttribute("data-rot")) || 1;
            androidRotatorIdx = (androidRotatorIdx + dir + slides.length) % slides.length;
            renderAndroid1to1Screen(canvasEl, opts);
            return;
          }
          openBannerDetailOverlay(canvasEl, activeSlide);
        });
        return;
      }

      // SUB-SCREENS (1:1 Android Activity-Header + Banner-Karten – nur Banner anklickbar zum Öffnen)
      let subHeader = "";
      if (cat === "courses" || cat === "challenges") {
        subHeader = `
          <div class="ac-and-subbar" aria-hidden="true">
            <span class="ac-and-icon-btn">←</span>
            <span class="ac-and-subbar-title">Entdecken</span>
            <span style="width:40px;"></span>
          </div>
          <div class="ac-and-seg">
            <span class="${cat === "courses" ? "is-active" : ""}" data-pick-cat="courses" data-pick-lbl="Kurse & Kurs-Banner">Kurse</span>
            <span class="${cat === "challenges" ? "is-active" : ""}" data-pick-cat="challenges" data-pick-lbl="Wettkämpfe & Challenges">Wettkämpfe</span>
          </div>
        `;
      } else if (cat === "memberships") {
        subHeader = `
          <div class="ac-and-subbar" aria-hidden="true">
            <span class="ac-and-icon-btn">☰</span>
            <span class="ac-and-subbar-title">Schritt 1 / 10 · Vertrag</span>
            <span class="ac-and-subbar-right">Abbrechen</span>
          </div>
        `;
      } else if (cat === "studios") {
        subHeader = `
          <div class="ac-and-subbar" aria-hidden="true">
            <span class="ac-and-icon-btn">←</span>
            <span class="ac-and-subbar-title">Studios</span>
            <span style="width:40px;"></span>
          </div>
        `;
      } else {
        subHeader = `
          <div class="ac-and-subbar" aria-hidden="true">
            <span class="ac-and-icon-btn">←</span>
            <span class="ac-and-subbar-title">Trainingspläne</span>
            <span style="width:40px;"></span>
          </div>
        `;
      }

      const cardsHtml = banners.length
        ? `<div class="ac-pv-grid">
            ${banners.map((b, idx) => `
              <button type="button" class="ac-pv-banner-card${b.isDraft ? " is-draft" : ""}" data-pv-open-idx="${idx}" data-pick-cat="${esc(cat)}" data-pick-id="${esc(b.id || "")}" data-pick-lbl="${esc(b.title || "")}" style="background:${esc(b.bg || "#1A1A1A")};">
                ${b.imageUrl ? `<div class="ac-pv-banner-media"><img src="${esc(b.imageUrl)}" alt="${esc(b.title)}"></div>` : ""}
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
                    <span class="ac-pv-open-cta">${pickActive ? "🎯 Im Editor wählen" : "Banner öffnen ↗"}</span>
                  </div>
                </div>
              </button>
            `).join("")}
          </div>`
        : `<div class="ac-pv-empty">Noch kein aktiver Eintrag in dieser Kategorie.</div>`;

      canvasEl.innerHTML = `
        <div class="ac-pv-and-status">
          <span>09:41</span>
          <span>FitnessKindV6 · Android · 5G</span>
        </div>
        ${subHeader}
        <div class="ac-pv-body">
          ${cardsHtml}
        </div>
        ${cat === "memberships" ? "" : bottomNavHtml}
      `;

      if (pickActive) {
        canvasEl.querySelectorAll("[data-pick-cat]").forEach(el => {
          el.addEventListener("click", ev => {
            ev.preventDefault();
            ev.stopPropagation();
            jumpToPickedArea(
              el.getAttribute("data-pick-cat"),
              el.getAttribute("data-pick-id") || "",
              el.getAttribute("data-pick-lbl") || ""
            );
          });
        });
        return;
      }

      canvasEl.querySelectorAll("[data-pv-open-idx]").forEach(btn => {
        btn.addEventListener("click", () => {
          const item = banners[Number(btn.getAttribute("data-pv-open-idx"))];
          openBannerDetailOverlay(canvasEl, item);
        });
      });
    }

    // Skaliert das Vorschau-System exakt passend in die verfügbare Anzeigefläche
    function fitPreviewElement(outerStageEl, bezelEl, targetEl, sys, webDev) {
      if (!outerStageEl || !bezelEl || !targetEl) return;
      const spec = getPreviewSpec(sys || previewSystem, webDev || previewWebDevice);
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

    function syncMiniPreview(shouldNavigate) {
      const miniCanvas = document.getElementById("acLivePreviewCanvas");
      const miniWebFrame = document.getElementById("acLiveWebAppFrame");
      const outerStage = document.getElementById("acPhoneStage");
      const miniBezel = document.getElementById("acPhoneBezel");

      if (previewSystem === "android") {
        if (miniCanvas) miniCanvas.style.display = "flex";
        if (miniWebFrame) miniWebFrame.style.display = "none";
        if (miniCanvas) {
          renderAndroid1to1Screen(miniCanvas, { category: state.activeCat });
          fitPreviewElement(outerStage, miniBezel, miniCanvas, "android");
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
            miniWebFrame.contentWindow.postMessage(buildWebAppPayload(state.activeCat, shouldNavigate), "*");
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

    // 🎯 Ziel-Sprung aus dem Vorschau-Klick-Tool
    function jumpToPickedArea(catKey, itemId, label, itemTitle) {
      if (!catKey || !CATEGORIES.some(c => c.key === catKey)) return;
      state.activeCat = catKey;
      multiEditMode = false;
      updateQuickBarStates();

      // Konkreten Eintrag auswählen, falls angeklickt
      let pickedId = null;
      if (itemId && itemId !== "__draft__" && itemId !== "tip_fallback") {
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

      const catMeta = CATEGORIES.find(c => c.key === catKey);
      setToast(`🎯 Direkt ausgewählt: ${label || (catMeta ? catMeta.label : catKey)}`);
    }

    function updateQuickBarStates() {
      const bMulti = document.getElementById("acQuickMultiBtn");
      const bAi = document.getElementById("acQuickAiBtn");
      const bPick = document.getElementById("acQuickPickBtn");
      const bPickMini = document.getElementById("acPreviewPickBtn");
      if (bMulti) {
        bMulti.classList.toggle("is-active", multiEditMode);
        bMulti.disabled = state.activeCat === "dashboard";
      }
      if (bAi) bAi.classList.toggle("is-active", aiModeOpen);
      if (bPick) bPick.classList.toggle("is-active", previewPickMode);
      if (bPickMini) bPickMini.classList.toggle("is-active", previewPickMode);
    }

    function openQuickBannerScaler() {
      if (!global.FKContentEditorTools) return;
      // Findet das aktive Bild-Input im aktuellen Formular oder wechselt direkt zu Home-Banner
      const candidates = [
        { id: "acNewsImg", img: "acNewsImgPrev", label: "Home-Banner" },
        { id: "acHeroImg", img: "acHeroImgPrev", label: "Home Aktions-Banner" },
        { id: "acCoImg", img: "acCoImgPrev", label: "Kurs-Banner" },
        { id: "acChImg", img: "acChImgPrev", label: "Challenge-Banner" }
      ];
      let target = candidates.find(c => !!document.getElementById(c.id));
      if (!target) {
        state.activeCat = "news";
        multiEditMode = false;
        renderCategorySidebar();
        renderEditorPane();
        updateQuickBarStates();
        target = candidates[0];
      }
      const urlInput = document.getElementById(target.id);
      const prevImg = document.getElementById(target.img);
      global.FKContentEditorTools.openBannerCropperModal({
        imageUrl: urlInput ? urlInput.value.trim() : "",
        title: target.label,
        preset: previewSystem === "webapp" ? "webapp" : "android",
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
        setV("acTipTitle", item.tipOfTheDayTitle || "🔥 Tipp des Tages");
        setV("acTipContent", item.tipOfTheDayContent || "");
      }

      androidRotatorIdx = 0;
      syncMiniPreview(true);
      flashEditorCard();
      setToast("✨ KI hat alle erkannten Werte sauber ins Formular eingetragen – prüfen & in Cloud speichern!");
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
        CATEGORIES.map(c => `<option value="${c.key}">${c.icon} ${esc(c.label)}</option>`).join("");

      host.innerHTML = `
        <div class="ac-ai-panel">
          <div class="ac-ai-head">
            <div>
              <strong>✨ KI-Modus – Inhalte analysieren &amp; Werte automatisch eintragen</strong>
              <small>Text, Flyer-Infos, Preislisten oder Kurspläne einfügen – die KI erkennt Bereich, Preise, Zeiten, Daten &amp; Übungen automatisch (${hasGeminiKey ? "Google Gemini + Smart-Engine" : "Sofort-Analyse aktiv · Gemini optional"}).</small>
            </div>
            <button type="button" class="wb-mini-btn" id="acCloseAiBtn" aria-label="KI-Modus schließen">×</button>
          </div>

          <div class="ac-ai-examples">
            <span>Schnell-Test:</span>
            <button type="button" class="ac-mini-pill-btn" data-ai-demo="pricing">💳 Preis-Aktion</button>
            <button type="button" class="ac-mini-pill-btn" data-ai-demo="courses">🗓️ 3 Kurse gleichzeitig</button>
            <button type="button" class="ac-mini-pill-btn" data-ai-demo="banner">📰 Home-Banner</button>
            <button type="button" class="ac-mini-pill-btn" data-ai-demo="plan">🏋️ Trainingsplan</button>
          </div>

          <textarea id="acAiInput" rows="4" class="ac-ai-textarea" placeholder="Füge hier beliebigen Text ein – z. B.:&#10;Sommer-Tarif All-In: 34,90 € / Monat, 12 Monate Laufzeit, Startpaket 19,00 €, 2 Monate gratis! Gültig 01.06.2026 bis 31.08.2026.&#10;- Alle Studios inklusive&#10;- Getränke-Flatrate &amp; Kurse"></textarea>

          <div class="ac-ai-controls">
            <select id="acAiTargetCat">${catOpts}</select>
            <label class="ac-mini-pill-btn" style="cursor:pointer;">
              📷 Flyer / Bild anhängen
              <input type="file" id="acAiFileInput" accept="image/*" style="display:none;">
            </label>
            <span id="acAiFileBadge" class="ac-empty-hint" style="margin:0;">${aiFlyerDataUrl ? "✓ Bild angehängt" : ""}</span>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acAiRunBtn" style="margin-left:auto;">✨ Analysieren &amp; Werte erkennen</button>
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
                ${items.length > 1 && lastAiResult.category !== "dashboard" ? `<button type="button" class="onboarding-btn-secondary wt-preview-btn" id="acAiApplyBatchBtn">📚 Alle ${items.length} im Mehrfach-Modus öffnen</button>` : ""}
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
          setToast(`📚 Alle ${items.length} erkannten Einträge im Mehrfach-Modus geladen – jetzt prüfen & zusammen speichern!`);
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
          if (btn) { btn.disabled = false; btn.textContent = "✨ Analysieren & Werte erkennen"; }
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
      expandedCategory = state.activeCat;

      let expSystem = previewSystem;
      let expWebDev = previewWebDevice;
      let expWebReady = false;

      const screenTabs = [
        { key: "news", label: "Home-Banner" },
        { key: "dashboard", label: "In-App-Banner" },
        { key: "courses", label: "Kurse" },
        { key: "challenges", label: "Wettkämpfe" },
        { key: "memberships", label: "Verträge" },
        { key: "studios", label: "Studios" },
        { key: "plans", label: "Trainingspläne" }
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
              <button type="button" class="ac-sys-btn${expSystem === "webapp" ? " active" : ""}" data-exp-sys="webapp">WebApp</button>
              <button type="button" class="ac-sys-btn is-disabled" disabled title="iOS App noch nicht entwickelt">iOS <span class="ac-sys-ios-hint">Bald</span></button>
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
              <button type="button" class="wb-crop-btn-secondary" id="acExpThemeBtn">${previewTheme === "dark" ? "☀ Hell" : "☾ Dunkel"}</button>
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

      function fitAndDrawEnlarged(shouldNavigate) {
        if (!expWrap || !expBox) return;
        const spec = getPreviewSpec(expSystem, expWebDev);
        if (expTitle) expTitle.textContent = `1:1 Vorschau (${spec.desc} · Nur Ansicht)`;
        if (expShell) expShell.classList.toggle("is-wide", expSystem === "webapp" && expWebDev !== "mobile");
        if (expDevRow) expDevRow.style.display = expSystem === "webapp" ? "flex" : "none";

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
            category: expandedCategory,
            isDark: previewTheme === "dark"
          });
        } else if (expSystem === "webapp" && expWebFrame) {
          if (!expWebFrame.getAttribute("src")) {
            expWebFrame.setAttribute("src", `webapp.html?androidPreview=1&readonly=1&big=${Date.now()}`);
          }
          if (expWebFrame.contentWindow && expWebReady) {
            expWebFrame.contentWindow.postMessage(
              buildWebAppPayload(expandedCategory, shouldNavigate !== false, previewTheme),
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
          expSystem = btn.getAttribute("data-exp-sys") || "android";
          overlay.querySelectorAll("[data-exp-sys]").forEach(b => b.classList.toggle("active", b === btn));
          requestAnimationFrame(() => {
            fitAndDrawEnlarged(true);
            setTimeout(() => fitAndDrawEnlarged(true), 60);
          });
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
        e.target.textContent = previewTheme === "dark" ? "☀ Hell" : "☾ Dunkel";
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
          <span class="ac-cat-nav-icon">${cat.icon}</span>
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
        // Direkt neben jedem Bild-Upload einen prominenten "✂ Zuschneiden & Skalieren"-Button einblenden
        const dropLabel = fi.closest("label");
        if (dropLabel && dropLabel.parentElement && !dropLabel.parentElement.querySelector(`[data-crop-for="${urlInputId}"]`)) {
          const cropBtn = document.createElement("button");
          cropBtn.type = "button";
          cropBtn.className = "ac-inline-crop-btn";
          cropBtn.setAttribute("data-crop-for", urlInputId);
          cropBtn.textContent = "✂ Bild / GIF zuschneiden & skalieren";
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
            setToast(`Bild „${file.name}“ bereit – bei Bedarf direkt auf „✂ Zuschneiden & skalieren“ klicken!`);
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
      if (multiEditMode && cat !== "dashboard" && global.FKContentEditorTools) {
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

      // ---- 1. HOME-BANNER & NEWS (Collection: news) ----
      if (cat === "news") {
        let cur = state.news.find(n => n.id === state.selectedId) || null;
        pane.innerHTML = `
          <div class="ac-pane-head">
            <div>
              <h3>${meta.icon} ${esc(meta.label)}</h3>
              <p>${esc(meta.desc)} (Firestore-Collection: <code>news</code>)</p>
            </div>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acNewNewsBtn">+ Neuer Banner / News</button>
          </div>

          <div class="ac-items-strip">
            ${state.news.length ? state.news.map(n => `
              <button type="button" class="ac-item-pill${cur && cur.id === n.id ? " active" : ""}" data-edit-id="${esc(n.id)}">
                <span class="ac-dot ${n.isActive !== false ? "on" : "off"}"></span>
                <span>${esc(n.title || "Ohne Titel")}</span>
              </button>
            `).join("") : `<span class="ac-empty-hint">Noch keine News/Banner in der Cloud – lege rechts den ersten an!</span>`}
          </div>

          <form class="ac-form-card" id="acNewsForm">
            <div class="ac-form-title">${cur ? "Banner / News bearbeiten" : "Neuen Home-Banner / News anlegen"}</div>
            <div class="ac-grid-2">
              <div class="wb-field">
                <label>Titel *</label>
                <input type="text" id="acNewsTitle" required placeholder="z. B. Sommer-Aktion: 2 Monate gratis!" value="${esc(cur ? cur.title : "")}">
              </div>
              <div class="wb-field">
                <label>Design-Thema (DashboardThemes)</label>
                <select id="acNewsTheme">
                  ${Object.keys(DASHBOARD_THEMES).map(t => `<option value="${esc(t)}" ${(cur && cur.theme === t) ? "selected" : ""}>${esc(t)}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="wb-field">
              <label>Inhalt / Text *</label>
              <textarea id="acNewsContent" rows="3" required placeholder="Beschreibung für das Home-Dashboard & News-Detail…">${esc(cur ? cur.content : "")}</textarea>
            </div>
            <div class="wb-field">
              <label>Banner-Bild / GIF (URL oder Upload für Cloud)</label>
              <div class="ac-banner-upload-row">
                <img id="acNewsImgPrev" class="ac-mini-banner-prev" src="${esc(cur ? cur.imageUrl : "")}" style="${cur && cur.imageUrl ? "" : "display:none;"}" alt="">
                <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
                  <input type="text" id="acNewsImgUrl" placeholder="https://... oder Bild hochladen" value="${esc(cur ? cur.imageUrl : "")}">
                  <label class="wb-upload-chip">Bild / GIF hochladen (Cloud-optimiert)<input type="file" id="acNewsImgFile" accept="image/*" style="display:none;"></label>
                </div>
              </div>
            </div>
            <div class="ac-grid-3">
              <div class="wb-field">
                <label>Anzeigen ab</label>
                <input type="date" id="acNewsStart" value="${toDateInputVal(cur && cur.startTime)}">
              </div>
              <div class="wb-field">
                <label>Anzeigen bis</label>
                <input type="date" id="acNewsEnd" value="${toDateInputVal(cur && cur.endTime)}">
              </div>
              <div class="wb-field" style="justify-content:flex-end;">
                <label class="wb-check-row" style="margin-top:18px;">
                  <input type="checkbox" id="acNewsActive" ${(!cur || cur.isActive !== false) ? "checked" : ""}> In App aktiv anzeigen
                </label>
              </div>
            </div>
            <div class="ac-form-actions">
              ${cur ? `<button type="button" class="wb-tpl-btn ac-btn-danger" id="acDeleteNewsBtn">Aus Cloud löschen</button>` : `<span></span>`}
              <button type="submit" class="onboarding-btn-primary wt-preview-btn" id="acSaveNewsBtn">☁ In Cloud speichern (sofort live)</button>
            </div>
          </form>
        `;

        document.getElementById("acNewNewsBtn")?.addEventListener("click", () => {
          state.selectedId = null;
          renderEditorPane();
        });
        pane.querySelectorAll("[data-edit-id]").forEach(b => {
          b.addEventListener("click", () => {
            state.selectedId = b.getAttribute("data-edit-id");
            renderEditorPane();
          });
        });
        bindImageUpload("acNewsImgFile", "acNewsImgUrl", "acNewsImgPrev");

        document.getElementById("acNewsForm")?.addEventListener("submit", async e => {
          e.preventDefault();
          const btn = document.getElementById("acSaveNewsBtn");
          const themeVal = document.getElementById("acNewsTheme").value;
          const payload = {
            id: cur ? cur.id : ("news_" + Date.now()),
            title: document.getElementById("acNewsTitle").value.trim(),
            content: document.getElementById("acNewsContent").value.trim(),
            imageUrl: document.getElementById("acNewsImgUrl").value.trim(),
            theme: themeVal,
            bgColor: DASHBOARD_THEMES[themeVal] || "#1A1A1A",
            startTime: fromDateInputVal(document.getElementById("acNewsStart").value),
            endTime: fromDateInputVal(document.getElementById("acNewsEnd").value),
            isActive: document.getElementById("acNewsActive").checked,
            createdAt: cur ? cur.createdAt : Date.now()
          };
          if (!payload.title) return;
          if (btn) { btn.disabled = true; btn.textContent = "Synchronisiert…"; }
          try {
            const saved = await global.FKCloud.saveAppNews(payload);
            const idx = state.news.findIndex(x => x.id === saved.id);
            if (idx >= 0) state.news[idx] = saved;
            else state.news.unshift(saved);
            state.selectedId = saved.id;
            await logCloudChange("Home-Banner & News", idx >= 0 ? "Bearbeitet" : "Erstellt", saved.title);
            renderCategorySidebar();
            renderEditorPane();
            renderPhonePreview();
            setToast(`✓ „${saved.title}“ in Firestore (news) gespeichert – sofort bei allen Kunden live!`);
          } catch (err) {
            setToast("Cloud-Fehler: " + (err.message || err), true);
            if (btn) { btn.disabled = false; btn.textContent = "☁ In Cloud speichern (sofort live)"; }
          }
        });

        document.getElementById("acDeleteNewsBtn")?.addEventListener("click", async () => {
          if (!cur || !confirm(`„${cur.title}“ wirklich aus der Cloud löschen?`)) return;
          try {
            await global.FKCloud.deleteAppNews(cur.id);
            state.news = state.news.filter(x => x.id !== cur.id);
            await logCloudChange("Home-Banner & News", "Gelöscht", cur.title);
            state.selectedId = null;
            renderCategorySidebar();
            renderEditorPane();
            renderPhonePreview();
            setToast(`✓ „${cur.title}“ aus der Cloud gelöscht.`);
          } catch (err) {
            setToast("Fehler beim Löschen: " + err.message, true);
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
            <div class="ac-form-title">Home-Aktionsbanner &amp; Training-Banner</div>
            <label class="wb-check-row"><input type="checkbox" id="acHomeHeroOn" ${d.homeHeroBannerActive ? "checked" : ""}> Eigenes Hintergrundbild für Tipp-Kachel (Home) aktivieren</label>
            <div class="ac-banner-upload-row">
              <img id="acHomeHeroPrev" class="ac-mini-banner-prev" src="${esc(d.homeHeroBannerUrl)}" style="${d.homeHeroBannerUrl ? "" : "display:none;"}" alt="">
              <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
                <input type="text" id="acHomeHeroUrl" placeholder="https://... oder Bild hochladen" value="${esc(d.homeHeroBannerUrl)}">
                <label class="wb-upload-chip">Home-Banner hochladen<input type="file" id="acHomeHeroFile" accept="image/*" style="display:none;"></label>
              </div>
            </div>

            <label class="wb-check-row" style="margin-top:8px;"><input type="checkbox" id="acTrainBanOn" ${d.trainingBannerActive ? "checked" : ""}> Training-Kopfbereich-Banner aktivieren</label>
            <div class="ac-banner-upload-row">
              <img id="acTrainBanPrev" class="ac-mini-banner-prev" src="${esc(d.trainingBannerUrl)}" style="${d.trainingBannerUrl ? "" : "display:none;"}" alt="">
              <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
                <input type="text" id="acTrainBanUrl" placeholder="Banner-Bild-URL für Training-Screen" value="${esc(d.trainingBannerUrl)}">
                <input type="text" id="acTrainBanTxt" placeholder="Kurzer Banner-Text (z. B. Neue Kurse ab Montag!)" value="${esc(d.trainingBannerText)}">
                <label class="wb-upload-chip">Training-Banner hochladen<input type="file" id="acTrainBanFile" accept="image/*" style="display:none;"></label>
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
              <button type="submit" class="onboarding-btn-primary wt-preview-btn" id="acSaveDashBtn">☁ In Cloud veröffentlichen</button>
            </div>
          </form>
        `;

        bindImageUpload("acHomeHeroFile", "acHomeHeroUrl", "acHomeHeroPrev", url => { state.dashboard.homeHeroBannerUrl = url; renderPhonePreview(); });
        bindImageUpload("acTrainBanFile", "acTrainBanUrl", "acTrainBanPrev", url => { state.dashboard.trainingBannerUrl = url; renderPhonePreview(); });

        // Live-Vorschau beim Tippen
        ["acTipTitle", "acTipContent", "acWelcomeSub", "acTipColor", "acRotSec", "acHomeHeroOn", "acCommOn", "acCommTitle", "acCommTxt", "acVoucherOn", "acVoucherTitle", "acVoucherCode"].forEach(id => {
          const el = document.getElementById(id);
          if (!el) return;
          el.addEventListener(el.type === "checkbox" ? "change" : "input", () => {
            state.dashboard.tipOfTheDayTitle = document.getElementById("acTipTitle").value;
            state.dashboard.tipOfTheDayContent = document.getElementById("acTipContent").value;
            state.dashboard.welcomeSubtext = document.getElementById("acWelcomeSub").value;
            state.dashboard.tipOfTheDayBgColor = document.getElementById("acTipColor").value;
            state.dashboard.rotatorIntervalSec = Number(document.getElementById("acRotSec").value || 8);
            state.dashboard.homeHeroBannerActive = document.getElementById("acHomeHeroOn").checked;
            state.dashboard.communityNoticeActive = document.getElementById("acCommOn").checked;
            state.dashboard.communityNoticeTitle = document.getElementById("acCommTitle").value;
            state.dashboard.communityNoticeText = document.getElementById("acCommTxt").value;
            state.dashboard.voucherPromoActive = document.getElementById("acVoucherOn").checked;
            state.dashboard.voucherPromoTitle = document.getElementById("acVoucherTitle").value;
            state.dashboard.voucherPromoCode = document.getElementById("acVoucherCode").value;
            renderPhonePreview();
          });
        });

        document.getElementById("acDashForm")?.addEventListener("submit", async e => {
          e.preventDefault();
          const btn = document.getElementById("acSaveDashBtn");
          const cfg = Object.assign({}, state.dashboard, {
            tipOfTheDayTitle: document.getElementById("acTipTitle").value.trim(),
            tipOfTheDayContent: document.getElementById("acTipContent").value.trim(),
            tipOfTheDayBgColor: document.getElementById("acTipColor").value,
            rotatorIntervalSec: Number(document.getElementById("acRotSec").value || 8),
            welcomeSubtext: document.getElementById("acWelcomeSub").value.trim(),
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
            if (btn) { btn.disabled = false; btn.textContent = "☁ In Cloud veröffentlichen"; }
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
              <button type="submit" class="onboarding-btn-primary wt-preview-btn" id="acSaveCourseBtn">☁ Kurs in Cloud speichern</button>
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
            if (btn) { btn.disabled = false; btn.textContent = "☁ Kurs in Cloud speichern"; }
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
              <button type="submit" class="onboarding-btn-primary wt-preview-btn" id="acSaveChBtn">☁ In Cloud speichern</button>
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
            if (btn) { btn.disabled = false; btn.textContent = "☁ In Cloud speichern"; }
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
              <button type="submit" class="onboarding-btn-primary wt-preview-btn" id="acSaveMemBtn">☁ Vertrag in Cloud speichern</button>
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
            if (btn) { btn.disabled = false; btn.textContent = "☁ Vertrag in Cloud speichern"; }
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
                <span>🏢 ${esc(s.name)}</span>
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
              <button type="submit" class="onboarding-btn-primary wt-preview-btn" id="acSaveStBtn">☁ Studio in Cloud speichern</button>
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
            if (btn) { btn.disabled = false; btn.textContent = "☁ Studio in Cloud speichern"; }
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
                <span>🏋️ ${esc(p.name)}</span>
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
              <button type="submit" class="onboarding-btn-primary wt-preview-btn" id="acSavePlanBtn">☁ Plan in Cloud speichern</button>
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
            if (btn) { btn.disabled = false; btn.textContent = "☁ Plan in Cloud speichern"; }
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
          <button type="button" class="ac-quick-btn" id="acQuickScaleBannerBtn">✂ Banner skalieren</button>
          <button type="button" class="ac-quick-btn" id="acQuickMultiBtn">📚 Mehrere bearbeiten</button>
          <button type="button" class="ac-quick-btn is-ai" id="acQuickAiBtn">✨ KI-Modus</button>
          <button type="button" class="ac-quick-btn" id="acQuickPickBtn" title="Bereich direkt in der 1:1 Vorschau anklicken">🎯 Vorschau-Klick-Tool</button>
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
                <button type="button" class="ac-pick-toggle-btn" id="acPreviewPickBtn" title="Bereich direkt in der Vorschau anklicken">🎯</button>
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
      state.selectedId = null;
      multiEditMode = false;
      renderCategorySidebar();
      renderEditorPane();
      updateQuickBarStates();
      syncMiniPreview(true);
      document.getElementById("acNewsTitle")?.focus();
      setToast("Neuer Home-Banner bereit – Titel, Text & Bild eintragen oder direkt skalieren!");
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
          ? "🎯 Vorschau-Klick-Tool AKTIV: Klicke in der 1:1 Vorschau auf einen beliebigen Bereich, um direkt dorthin zu springen!"
          : "Vorschau-Klick-Tool deaktiviert – Banner-Öffnen wieder aktiv."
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
        jumpToPickedArea(ev.data.category, "", "", ev.data.itemTitle || "");
      }
    };
    global.addEventListener("message", global._fkAcMsgHandler);

    miniWebFrame?.addEventListener("load", () => {
      miniWebAppReady = true;
      setTimeout(() => syncMiniPreview(true), 120);
    });

    document.querySelectorAll("#acMiniSysSwitch [data-sys]").forEach(btn => {
      btn.addEventListener("click", () => {
        previewSystem = btn.getAttribute("data-sys") || "android";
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
            <h3>🧩 Funktions-Module &amp; Feature-Flags</h3>
            <p class="ac-empty-hint">Ein-/Ausschalten einzelner App-Bereiche (z. B. BitMe 3D, Community Map, CrownBot KI, Vitalwerte, Gewinnspiele) je Studio – geplant für Ausbaustufe 2.</p>
          </div>
          <div class="webseite-editor-card">
            <h3>🛠️ Neue Screens &amp; Workflows</h3>
            <p class="ac-empty-hint">Struktur-Editor für neue Funktionen in <strong>FitnessKindV6</strong> (Kotlin/Android + WebApp-Spiegelung) mit direkter GitHub-/Build-Vorbereitung.</p>
          </div>
          <div class="webseite-editor-card">
            <h3>📦 App-Versionen &amp; Rollout</h3>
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
  // 4. CLOUD-STATUS & SYNC-ÜBERSICHT (Änderungen an Kunden)
  // =========================================================================
  function renderAndroidCloudStatus(container) {
    if (!container) return;
    function draw() {
      const cloudReady = !!(global.FKCloud && global.FKCloud.isReady && global.FKCloud.isReady());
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
              <h3>Verbundene Firestore-Collections</h3>
              <span class="ac-cloud-pill ${cloudReady ? "is-online" : "is-offline"}">${cloudReady ? "● Online" : "○ Offline"}</span>
            </div>
            <div class="ac-col-table">
              ${CATEGORIES.map(c => `
                <div class="ac-col-row">
                  <span>${c.icon} <strong>${esc(c.label)}</strong></span>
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
