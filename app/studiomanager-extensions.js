/* ==========================================================================
   FitnessKind Studiomanager Extensions
   - Echte Wiedervorlagen (Cloud + Live-Listener + Erinnerung mit Quelle/Zeit)
   - Briefkopf (PDF) im Inhalte-Bereich (mit Live-DIN-Vorschau, 1:1 Cloud-Sync)
   - System-Mail-Vorlagen (Platzhalter, Vorschau, Testversand, Domain/DNS-Guide)
   Regeln: Keine Emojis in der Oberflaeche, feste einheitliche Popup-Groesse mit
   scrollbarem Inhalt, jede Zahl mit Quelle & Zeitpunkt, Listener-Fehler sichtbar.
   ========================================================================== */
(function (global) {
  "use strict";

  const COMPANY_PROFILE_LS_KEY = "fk_webtool_company_profile_v1";

  const DEFAULT_COMPANY_PROFILE = {
    companyName: "FitnessKind Studiomanagement",
    department: "Kundenservice",
    street: "",
    houseNumber: "",
    zipCode: "",
    city: "",
    country: "Deutschland",
    email: "",
    phone: "",
    footerNote: "DSGVO-konforme Ticket-Dokumentation"
  };

  const SYSTEM_MAIL_PLACEHOLDERS = [
    { token: "{{kunde_name}}", label: "Kundenname", sample: "Max Mustermann" },
    { token: "{{kunde_vorname}}", label: "Vorname", sample: "Max" },
    { token: "{{kunde_email}}", label: "Kunden-E-Mail", sample: "max.mustermann@beispiel.de" },
    { token: "{{studio_name}}", label: "Studio-Name", sample: "FitnessKind Studio Bergheim" },
    { token: "{{datum}}", label: "Datum", sample: "17.12.2026" },
    { token: "{{uhrzeit}}", label: "Uhrzeit", sample: "14:30" },
    { token: "{{termin_titel}}", label: "Termin-Titel", sample: "Personal-Training & Körperanalyse" },
    { token: "{{ticket_nummer}}", label: "Ticket-Nummer", sample: "FK-2026-0142" },
    { token: "{{rechnungs_nummer}}", label: "Rechnungs-Nr.", sample: "RE-2026-1084" },
    { token: "{{betrag}}", label: "Betrag", sample: "49,90 EUR" },
    { token: "{{faellig_am}}", label: "Fällig am", sample: "31.12.2026" },
    { token: "{{aktions_link}}", label: "Aktions-Link", sample: "https://fitnesskind.de/konto" },
    { token: "{{absender_name}}", label: "Absendername", sample: "FitnessKind Kundenservice" },
    { token: "{{absender_adresse}}", label: "Absender-Adresse", sample: "kundenservice@fitnesskind.de" }
  ];

  const STARTER_SYSTEM_TEMPLATES = [
    {
      id: "smt_willkommen",
      name: "Willkommen im Studio",
      category: "willkommen",
      active: true,
      fromName: "FitnessKind Kundenservice",
      fromAddress: "kundenservice@fitnesskind.de",
      subject: "Willkommen bei {{studio_name}}, {{kunde_vorname}}!",
      body: [
        "Hallo {{kunde_name}},",
        "",
        "herzlich willkommen bei {{studio_name}}.",
        "Dein Zugang wurde erfolgreich eingerichtet. Unter folgendem Link kannst du dein Profil und deine Termine einsehen:",
        "{{aktions_link}}",
        "",
        "Bei Fragen antworte einfach direkt auf diese E-Mail.",
        "",
        "Sportliche Grüße",
        "{{absender_name}}"
      ].join("\n")
    },
    {
      id: "smt_passwort",
      name: "Passwort zurücksetzen",
      category: "passwort",
      active: true,
      fromName: "FitnessKind Kundenservice",
      fromAddress: "kundenservice@fitnesskind.de",
      subject: "Passwort zurücksetzen für dein Konto bei {{studio_name}}",
      body: [
        "Hallo {{kunde_name}},",
        "",
        "für die E-Mail-Adresse {{kunde_email}} wurde ein neues Passwort angefordert (Ticket #{{ticket_nummer}}).",
        "Öffne bitte folgenden Link, um ein neues Passwort festzulegen:",
        "{{aktions_link}}",
        "",
        "Falls du diese Anfrage nicht gestellt hast, ignoriere diese Nachricht oder melde dich bei uns.",
        "",
        "Viele Grüße",
        "{{absender_name}}"
      ].join("\n")
    },
    {
      id: "smt_termin",
      name: "Terminbestätigung",
      category: "termin",
      active: true,
      fromName: "FitnessKind Kundenservice",
      fromAddress: "kundenservice@fitnesskind.de",
      subject: "Terminbestätigung: {{termin_titel}} am {{datum}} um {{uhrzeit}} Uhr",
      body: [
        "Hallo {{kunde_name}},",
        "",
        "dein Termin bei {{studio_name}} ist bestätigt:",
        "- Thema: {{termin_titel}}",
        "- Datum: {{datum}}",
        "- Uhrzeit: {{uhrzeit}} Uhr",
        "",
        "Falls sich etwas ändert, melde dich bitte rechtzeitig mit Angabe von Ticket #{{ticket_nummer}}.",
        "",
        "Bis bald im Studio",
        "{{absender_name}}"
      ].join("\n")
    },
    {
      id: "smt_rechnung",
      name: "Rechnung & Zahlungshinweis",
      category: "rechnung",
      active: false,
      fromName: "FitnessKind Buchhaltung",
      fromAddress: "kundenservice@fitnesskind.de",
      subject: "Rechnung {{rechnungs_nummer}} über {{betrag}} (fällig am {{faellig_am}})",
      body: [
        "Hallo {{kunde_name}},",
        "",
        "zu deinem Vertrag bei {{studio_name}} liegt die Rechnung {{rechnungs_nummer}} vor:",
        "- Betrag: {{betrag}}",
        "- Fälligkeit: {{faellig_am}}",
        "",
        "Bei Rückfragen antworte bitte direkt auf diese Nachricht.",
        "",
        "Freundliche Grüße",
        "{{absender_name}}"
      ].join("\n")
    }
  ];

  const CATEGORY_LABELS = {
    willkommen: "Willkommen",
    passwort: "Passwort",
    termin: "Termin",
    rechnung: "Rechnung",
    sonstiges: "Sonstiges"
  };

  const SOURCE_TYPE_LABELS = {
    email: "E-Mail",
    ticket: "Ticket",
    chat: "Service-Chat",
    manuell: "Manuell"
  };

  function esc(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatTimeShort(ts) {
    if (!ts) return "--:--";
    try {
      return new Date(Number(ts)).toLocaleTimeString("de-DE", {
        timeZone: "Europe/Berlin",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch (_) {
      return "--:--";
    }
  }

  function formatDateTimeDe(ts) {
    if (!ts) return "Kein Datum";
    try {
      return new Date(Number(ts)).toLocaleString("de-DE", {
        timeZone: "Europe/Berlin",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      }) + " Uhr";
    } catch (_) {
      return String(ts);
    }
  }

  function toLocalDateInputValue(ts) {
    const d = new Date(Number(ts || Date.now()));
    const pad = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function toLocalTimeInputValue(ts) {
    const d = new Date(Number(ts || Date.now()));
    const pad = n => String(n).padStart(2, "0");
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function parseDateTimeInputs(dateStr, timeStr) {
    const cleanDate = String(dateStr || "").trim();
    const cleanTime = String(timeStr || "09:00").trim() || "09:00";
    if (!cleanDate) return NaN;
    const d = new Date(`${cleanDate}T${cleanTime}:00`);
    return Number.isFinite(d.getTime()) ? d.getTime() : NaN;
  }

  function getDayBounds(nowMs) {
    const d = new Date(nowMs || Date.now());
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
    const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime();
    return { start, end };
  }

  function classifyFollowUp(item, nowMs) {
    if (!item) return "later";
    if (item.status === "done") return "done";
    const now = Number(nowMs || Date.now());
    const due = Number(item.dueAt || 0);
    if (!due || due <= now) return "overdue";
    const { end } = getDayBounds(now);
    if (due <= end) return "today";
    return "later";
  }

  function getActorName(ctx) {
    const cu = (ctx && ctx.currentUser) || global.currentUser || {};
    const full = [cu.firstName, cu.lastName].filter(Boolean).join(" ").trim();
    return full || cu.view_username || cu.save_username || cu.username || "Admin";
  }

  function getActorEmail(ctx) {
    const cu = (ctx && ctx.currentUser) || global.currentUser || {};
    return String(cu.email || "").trim();
  }

  function getEmailDomain(addr) {
    const clean = String(addr || "").trim().toLowerCase();
    const idx = clean.lastIndexOf("@");
    return idx > 0 ? clean.slice(idx + 1) : "";
  }

  function showNoticeToast(message, isError) {
    const existing = document.getElementById("fkExtToast");
    if (existing) existing.remove();
    const el = document.createElement("div");
    el.id = "fkExtToast";
    el.className = "fk-ext-toast" + (isError ? " is-error" : "");
    el.setAttribute("role", "status");
    el.textContent = String(message || "");
    document.body.appendChild(el);
    setTimeout(() => { if (el.isConnected) el.remove(); }, isError ? 5200 : 3400);
  }

  // ================= GLOBAL WIEDERVORLAGEN STORE & LIVE REMINDER =================

  const followUpStore = {
    items: [],
    source: "Noch nicht geladen",
    syncedAt: 0,
    error: "",
    unsub: null,
    tickTimer: null,
    subscribers: new Set(),
    activeCtx: null
  };

  function getFollowUpStats(nowMs) {
    const now = Number(nowMs || Date.now());
    const buckets = { overdue: [], today: [], later: [], done: [] };
    followUpStore.items.forEach(item => {
      const k = classifyFollowUp(item, now);
      buckets[k].push(item);
    });
    buckets.overdue.sort((a, b) => Number(a.dueAt || 0) - Number(b.dueAt || 0));
    buckets.today.sort((a, b) => Number(a.dueAt || 0) - Number(b.dueAt || 0));
    buckets.later.sort((a, b) => Number(a.dueAt || 0) - Number(b.dueAt || 0));
    buckets.done.sort((a, b) => Number(b.doneAt || b.updatedAt || 0) - Number(a.doneAt || a.updatedAt || 0));
    return {
      buckets,
      overdueCount: buckets.overdue.length,
      todayCount: buckets.today.length,
      dueNowAndTodayCount: buckets.overdue.length + buckets.today.length,
      laterCount: buckets.later.length,
      openCount: buckets.overdue.length + buckets.today.length + buckets.later.length,
      doneCount: buckets.done.length,
      totalCount: followUpStore.items.length,
      source: followUpStore.source,
      syncedAt: followUpStore.syncedAt,
      error: followUpStore.error
    };
  }

  function updateGlobalReminderUi() {
    const stats = getFollowUpStats();
    const timeLbl = formatTimeShort(stats.syncedAt);
    const srcLbl = stats.source || "Cloud";

    // 1. Global Reminder Pill im oberen Studiomanager-Header (innerhalb der oberen 100px, nie ueber rote Linie)
    let pill = document.getElementById("fkGlobalFollowUpReminder");
    const homeScreen = document.getElementById("homeScreen");
    const isLoggedIn = !!(homeScreen && homeScreen.style.display !== "none");
    if (!isLoggedIn) {
      if (pill) pill.style.display = "none";
    } else {
      if (!pill) {
        pill = document.createElement("button");
        pill.type = "button";
        pill.id = "fkGlobalFollowUpReminder";
        pill.className = "fk-followup-header-pill";
        pill.addEventListener("click", () => {
          if (typeof global.selectPlatform === "function") {
            global.selectPlatform("nutzer", "nutzer-wiedervorlagen");
          } else if (typeof global.showView === "function") {
            global.showView("nutzer-wiedervorlagen");
          }
        });
        document.body.appendChild(pill);
      }
      pill.style.display = "inline-flex";
      pill.classList.toggle("is-overdue", stats.overdueCount > 0);
      pill.classList.toggle("is-today", stats.overdueCount === 0 && stats.todayCount > 0);
      pill.classList.toggle("is-error", !!stats.error);

      if (stats.error) {
        pill.innerHTML = `
          <span class="fk-fup-pill-dot is-err" aria-hidden="true"></span>
          <span class="fk-fup-pill-main">Wiedervorlagen: Listener-Fehler</span>
          <span class="fk-fup-pill-meta">${esc(srcLbl)} · ${esc(timeLbl)} Uhr</span>`;
        pill.title = `Listener-Fehler (webtool_followups): ${stats.error}`;
      } else {
        pill.innerHTML = `
          <span class="fk-fup-pill-dot ${stats.overdueCount > 0 ? "is-red" : (stats.todayCount > 0 ? "is-amber" : "is-ok")}" aria-hidden="true"></span>
          <span class="fk-fup-pill-main">Wiedervorlagen fällig: <strong>${stats.overdueCount}</strong> · Heute: <strong>${stats.todayCount}</strong></span>
          <span class="fk-fup-pill-meta">Quelle: ${esc(srcLbl)} · ${esc(timeLbl)} Uhr</span>`;
        pill.title = `Offen gesamt: ${stats.openCount} (Fällig: ${stats.overdueCount}, Heute: ${stats.todayCount}, Später: ${stats.laterCount}) · Quelle: ${srcLbl} · Stand: ${timeLbl} Uhr`;
      }
    }

    // 2. Right-Menu Badge unter "Nutzer verwalten" -> "Wiedervorlagen"
    const rmBadge = document.getElementById("umFollowUpRightBadge");
    if (rmBadge) {
      const count = stats.dueNowAndTodayCount;
      rmBadge.textContent = String(count);
      rmBadge.style.display = (count > 0 || stats.error) ? "inline-flex" : "none";
      rmBadge.style.background = stats.overdueCount > 0 || stats.error ? "#dc2626" : "#d97706";
      rmBadge.title = stats.error
        ? `Listener-Fehler: ${stats.error}`
        : `Fällig: ${stats.overdueCount}, Heute: ${stats.todayCount} · Quelle: ${srcLbl} · Stand: ${timeLbl} Uhr`;
    }

    // 3. E-Mail-Management Sidebar Badge (data-um-mcat-count="wiedervorlagen")
    const mailBadge = document.querySelector('[data-um-mcat-count="wiedervorlagen"]');
    if (mailBadge) {
      mailBadge.textContent = String(stats.openCount);
      mailBadge.style.background = stats.overdueCount > 0 ? "#dc2626" : (stats.todayCount > 0 ? "#d97706" : "#e5e7eb");
      mailBadge.style.color = (stats.overdueCount > 0 || stats.todayCount > 0) ? "#ffffff" : "#111111";
      mailBadge.title = stats.error
        ? `Listener-Fehler: ${stats.error}`
        : `Offen: ${stats.openCount} (Fällig: ${stats.overdueCount}, Heute: ${stats.todayCount}) · Quelle: ${srcLbl} · Stand: ${timeLbl} Uhr`;
    }
  }

  function notifyFollowUpSubscribers() {
    updateGlobalReminderUi();
    const stats = getFollowUpStats();
    followUpStore.subscribers.forEach(cb => {
      try { cb(stats); } catch (_) {}
    });
  }

  function startGlobalListeners(ctx) {
    followUpStore.activeCtx = ctx || followUpStore.activeCtx || {};
    if (typeof followUpStore.unsub === "function") {
      try { followUpStore.unsub(); } catch (_) {}
      followUpStore.unsub = null;
    }
    if (followUpStore.tickTimer) {
      clearInterval(followUpStore.tickTimer);
      followUpStore.tickTimer = null;
    }
    if (global.FKCloud && typeof global.FKCloud.subscribeFollowUps === "function") {
      followUpStore.unsub = global.FKCloud.subscribeFollowUps(
        (list, meta) => {
          followUpStore.items = Array.isArray(list) ? list : [];
          followUpStore.source = (meta && meta.source) || "Cloud (webtool_followups)";
          followUpStore.syncedAt = (meta && meta.syncedAt) || Date.now();
          followUpStore.error = (meta && meta.error) || "";
          notifyFollowUpSubscribers();
        },
        err => {
          followUpStore.error = String((err && err.message) || err || "Cloud-Listener fehlgeschlagen");
          followUpStore.syncedAt = Date.now();
          notifyFollowUpSubscribers();
        }
      );
    } else {
      followUpStore.source = "Offline (Cloud-Modul fehlt)";
      followUpStore.syncedAt = Date.now();
      followUpStore.error = "FKCloud.subscribeFollowUps nicht verfügbar";
      notifyFollowUpSubscribers();
    }
    followUpStore.tickTimer = setInterval(() => {
      notifyFollowUpSubscribers();
    }, 30000);
  }

  function stopGlobalListeners() {
    if (typeof followUpStore.unsub === "function") {
      try { followUpStore.unsub(); } catch (_) {}
      followUpStore.unsub = null;
    }
    if (followUpStore.tickTimer) {
      clearInterval(followUpStore.tickTimer);
      followUpStore.tickTimer = null;
    }
    const pill = document.getElementById("fkGlobalFollowUpReminder");
    if (pill) pill.style.display = "none";
  }

  function subscribeFollowUpUi(cb) {
    if (typeof cb !== "function") return () => {};
    followUpStore.subscribers.add(cb);
    return () => followUpStore.subscribers.delete(cb);
  }

  // ================= UNIFORM FIXED-SIZE MODAL HELPER =================

  function openUniformModal({ id, title, subtitle, bodyHtml, footerHtml, onMount, onClose }) {
    const modalId = id || "fkExtUniformModal";
    document.getElementById(modalId)?.remove();

    const scrim = document.createElement("div");
    scrim.id = modalId;
    scrim.className = "fk-ext-modal-scrim";
    scrim.innerHTML = `
      <div class="fk-ext-modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="fk-ext-modal-head">
          <div class="fk-ext-modal-head-txt">
            <h3>${esc(title)}</h3>
            ${subtitle ? `<p>${esc(subtitle)}</p>` : ""}
          </div>
          <button type="button" class="fk-ext-modal-close" data-fk-ext-close aria-label="Schließen">×</button>
        </div>
        <div class="fk-ext-modal-body">${bodyHtml}</div>
        ${footerHtml ? `<div class="fk-ext-modal-foot">${footerHtml}</div>` : ""}
      </div>`;

    const closeModal = () => {
      document.removeEventListener("keydown", onEsc);
      scrim.remove();
      if (typeof onClose === "function") onClose();
    };
    const onEsc = e => {
      if (e.key === "Escape") closeModal();
    };
    document.addEventListener("keydown", onEsc);
    scrim.addEventListener("click", e => {
      if (e.target === scrim) closeModal();
    });
    scrim.querySelectorAll("[data-fk-ext-close]").forEach(btn => {
      btn.addEventListener("click", closeModal);
    });
    document.body.appendChild(scrim);
    if (typeof onMount === "function") onMount(scrim, closeModal);
    return closeModal;
  }

  // ================= WIEDERVORLAGE ANLEGEN / BEARBEITEN / VERSCHIEBEN POPUP =================

  function collectAssigneeSuggestions(ctx) {
    const set = new Set();
    const me = getActorName(ctx);
    if (me) set.add(me);
    set.add("Kundenservice");
    const staffList = (ctx && Array.isArray(ctx.staff) ? ctx.staff : []);
    staffList.forEach(u => {
      const n = [u.firstName, u.lastName].filter(Boolean).join(" ").trim() || u.view_username || u.username;
      if (n) set.add(n);
    });
    followUpStore.items.forEach(it => {
      if (it && it.assignee) set.add(it.assignee);
    });
    return Array.from(set);
  }

  function openFollowUpModal(prefill, ctx) {
    const p = prefill || {};
    const isEdit = !!p.id;
    const defaultDue = Number(p.dueAt) || (Date.now() + 2 * 60 * 60 * 1000);
    const sourceType = p.sourceType || "manuell";
    const sourceLabel = SOURCE_TYPE_LABELS[sourceType] || "Manuell";
    const sourceInfoText = [
      sourceLabel,
      p.sourceNumber ? `#${p.sourceNumber}` : "",
      p.sourceSubject ? p.sourceSubject : ""
    ].filter(Boolean).join(" · ");

    const assignees = collectAssigneeSuggestions(ctx);
    const defaultAssignee = p.assignee || getActorName(ctx);

    const bodyHtml = `
      <div class="fk-ext-info-strip">
        <strong>Herkunft:</strong> <span>${esc(sourceInfoText || "Manuelle Wiedervorlage")}</span>
      </div>
      <div class="fk-ext-form-grid">
        <div class="fk-ext-form-row-2">
          <label class="fk-ext-field">
            <span>Fällig am (Datum) *</span>
            <input type="date" id="fkFupDate" value="${esc(toLocalDateInputValue(defaultDue))}" required>
          </label>
          <label class="fk-ext-field">
            <span>Uhrzeit *</span>
            <input type="time" id="fkFupTime" value="${esc(toLocalTimeInputValue(defaultDue))}" required>
          </label>
        </div>

        <div class="fk-ext-preset-row">
          <span class="fk-ext-preset-lbl">Schnellwahl:</span>
          <button type="button" class="bs-chip-btn fk-fup-preset" data-preset="2h">In 2 Std.</button>
          <button type="button" class="bs-chip-btn fk-fup-preset" data-preset="today17">Heute 17:00</button>
          <button type="button" class="bs-chip-btn fk-fup-preset" data-preset="tomorrow9">Morgen 09:00</button>
          <button type="button" class="bs-chip-btn fk-fup-preset" data-preset="plus3d">+3 Tage</button>
          <button type="button" class="bs-chip-btn fk-fup-preset" data-preset="plus7d">+7 Tage</button>
        </div>

        <label class="fk-ext-field">
          <span>Grund / Aufgabe *</span>
          <textarea id="fkFupReason" rows="3" placeholder="Was soll zum gewählten Zeitpunkt erledigt oder nachgefasst werden?">${esc(p.reason || "")}</textarea>
        </label>

        <div class="fk-ext-form-row-2">
          <label class="fk-ext-field">
            <span>Kunde (Name) *</span>
            <input type="text" id="fkFupCustomerName" value="${esc(p.customerName || "")}" placeholder="Vor- und Nachname des Kunden">
          </label>
          <label class="fk-ext-field">
            <span>Kunden-E-Mail (optional)</span>
            <input type="email" id="fkFupCustomerEmail" value="${esc(p.customerEmail || "")}" placeholder="kunde@beispiel.de">
          </label>
        </div>

        <label class="fk-ext-field">
          <span>Zuständiger (Bearbeiter) *</span>
          <input type="text" id="fkFupAssignee" list="fkFupAssigneeDatalist" value="${esc(defaultAssignee)}" placeholder="Name des zuständigen Mitarbeiters">
          <datalist id="fkFupAssigneeDatalist">
            ${assignees.map(a => `<option value="${esc(a)}"></option>`).join("")}
          </datalist>
        </label>

        <label class="fk-ext-field">
          <span>Betreff / Bezug (optional)</span>
          <input type="text" id="fkFupSubject" value="${esc(p.sourceSubject || "")}" placeholder="z. B. Rückruf zu Vertrag oder Ticket">
        </label>
      </div>
      <div id="fkFupModalMsg" class="fk-ext-form-msg" role="status" aria-live="polite"></div>
    `;

    const footerHtml = `
      <button type="button" class="bs-chip-btn" data-fk-ext-close>Abbrechen</button>
      <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkFupSaveBtn">${isEdit ? "Änderungen speichern" : "Wiedervorlage anlegen"}</button>
    `;

    openUniformModal({
      id: "fkFollowUpModalOverlay",
      title: isEdit ? "Wiedervorlage bearbeiten / verschieben" : "Neue Wiedervorlage anlegen",
      subtitle: "Wird in der Cloud gespeichert und im Studiomanager live erinnert.",
      bodyHtml,
      footerHtml,
      onMount: (scrim, closeModal) => {
        const setDueFromMs = ms => {
          const dEl = scrim.querySelector("#fkFupDate");
          const tEl = scrim.querySelector("#fkFupTime");
          if (dEl) dEl.value = toLocalDateInputValue(ms);
          if (tEl) tEl.value = toLocalTimeInputValue(ms);
        };
        scrim.querySelectorAll(".fk-fup-preset").forEach(btn => {
          btn.addEventListener("click", () => {
            const preset = btn.getAttribute("data-preset");
            const now = new Date();
            if (preset === "2h") {
              setDueFromMs(Date.now() + 2 * 60 * 60 * 1000);
            } else if (preset === "today17") {
              const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 17, 0, 0, 0);
              setDueFromMs(d.getTime());
            } else if (preset === "tomorrow9") {
              const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0, 0, 0);
              setDueFromMs(d.getTime());
            } else if (preset === "plus3d") {
              const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 3, 9, 0, 0, 0);
              setDueFromMs(d.getTime());
            } else if (preset === "plus7d") {
              const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7, 9, 0, 0, 0);
              setDueFromMs(d.getTime());
            }
          });
        });

        scrim.querySelector("#fkFupSaveBtn")?.addEventListener("click", async () => {
          const msgEl = scrim.querySelector("#fkFupModalMsg");
          const saveBtn = scrim.querySelector("#fkFupSaveBtn");
          const dueMs = parseDateTimeInputs(
            scrim.querySelector("#fkFupDate")?.value,
            scrim.querySelector("#fkFupTime")?.value
          );
          const reason = (scrim.querySelector("#fkFupReason")?.value || "").trim();
          const customerName = (scrim.querySelector("#fkFupCustomerName")?.value || "").trim();
          const customerEmail = (scrim.querySelector("#fkFupCustomerEmail")?.value || "").trim();
          const assignee = (scrim.querySelector("#fkFupAssignee")?.value || "").trim();
          const subject = (scrim.querySelector("#fkFupSubject")?.value || "").trim();

          if (!Number.isFinite(dueMs)) {
            if (msgEl) { msgEl.className = "fk-ext-form-msg is-err"; msgEl.textContent = "Bitte ein gültiges Datum und eine Uhrzeit wählen."; }
            return;
          }
          if (!reason) {
            if (msgEl) { msgEl.className = "fk-ext-form-msg is-err"; msgEl.textContent = "Bitte einen Grund bzw. eine Aufgabe eingeben."; }
            return;
          }
          if (!customerName) {
            if (msgEl) { msgEl.className = "fk-ext-form-msg is-err"; msgEl.textContent = "Bitte einen Kundennamen angeben."; }
            return;
          }
          if (!assignee) {
            if (msgEl) { msgEl.className = "fk-ext-form-msg is-err"; msgEl.textContent = "Bitte einen Zuständigen angeben."; }
            return;
          }

          const payload = {
            id: p.id || "",
            sourceType,
            sourceId: p.sourceId || "",
            sourceNumber: p.sourceNumber || "",
            sourceSubject: subject,
            customerName,
            customerEmail,
            customerUid: p.customerUid || "",
            assignee,
            reason,
            dueAt: dueMs,
            status: p.status === "done" && isEdit ? "done" : "open",
            createdAt: p.createdAt || Date.now(),
            createdBy: p.createdBy || getActorName(ctx)
          };

          if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Speichere…"; }
          try {
            if (global.FKCloud && typeof global.FKCloud.saveFollowUp === "function") {
              const saved = await global.FKCloud.saveFollowUp(payload);
              // Lokales sofortiges Feedback bis onSnapshot bestaetigt
              const idx = followUpStore.items.findIndex(x => x.id === saved.id);
              if (idx >= 0) followUpStore.items[idx] = saved;
              else followUpStore.items.push(saved);
              followUpStore.syncedAt = Date.now();
              notifyFollowUpSubscribers();
              showNoticeToast(isEdit ? "Wiedervorlage in der Cloud aktualisiert." : "Wiedervorlage in der Cloud angelegt.");
              closeModal();
            } else {
              throw new Error("Cloud-Modul nicht verfügbar");
            }
          } catch (err) {
            const errTxt = String((err && err.message) || err || "Speichern fehlgeschlagen");
            if (msgEl) { msgEl.className = "fk-ext-form-msg is-err"; msgEl.textContent = "Fehler: " + errTxt; }
            if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = isEdit ? "Änderungen speichern" : "Wiedervorlage anlegen"; }
          }
        });
      }
    });
  }

  // ================= WIEDERVORLAGEN ANSICHT (EIGENSTAENDIG & IN E-MAIL) =================

  function renderFollowUpsView(container, ctx, options) {
    if (!container) return;
    const opts = options || {};
    const embedded = !!opts.embedded;
    let activeTab = opts.initialTab || "alle_offen"; // "alle_offen" | "overdue" | "today" | "later" | "done"
    let searchQuery = "";
    let onlyMine = false;
    const myName = getActorName(ctx).toLowerCase();

    if (!followUpStore.unsub && global.FKCloud && typeof global.FKCloud.subscribeFollowUps === "function") {
      startGlobalListeners(ctx);
    }

    const renderBody = () => {
      if (!container.isConnected) return;
      const stats = getFollowUpStats();
      const timeLbl = formatTimeShort(stats.syncedAt);
      const srcLbl = stats.source || "Cloud (webtool_followups)";
      const metaSuffix = `Quelle: ${srcLbl} · Stand: ${timeLbl} Uhr`;

      const filterList = list => list.filter(it => {
        if (onlyMine && String(it.assignee || "").trim().toLowerCase() !== myName) return false;
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return [it.reason, it.customerName, it.customerEmail, it.assignee, it.sourceSubject, it.sourceNumber, SOURCE_TYPE_LABELS[it.sourceType]]
          .filter(Boolean).join(" ").toLowerCase().includes(q);
      });

      const sectionsToRender = activeTab === "alle_offen"
        ? [
            { key: "overdue", title: "Fällig (überfällig)", tone: "is-overdue", items: filterList(stats.buckets.overdue) },
            { key: "today", title: "Heute fällig", tone: "is-today", items: filterList(stats.buckets.today) },
            { key: "later", title: "Später geplant", tone: "is-later", items: filterList(stats.buckets.later) }
          ]
        : [
            {
              key: activeTab,
              title: activeTab === "overdue" ? "Fällig (überfällig)" : activeTab === "today" ? "Heute fällig" : activeTab === "later" ? "Später geplant" : "Erledigt",
              tone: `is-${activeTab}`,
              items: filterList(stats.buckets[activeTab] || [])
            }
          ];

      const renderCard = item => {
        const bucket = classifyFollowUp(item);
        const badgeLabel = bucket === "overdue" ? "Fällig" : bucket === "today" ? "Heute" : bucket === "later" ? "Später" : "Erledigt";
        const srcTypeLabel = SOURCE_TYPE_LABELS[item.sourceType] || "Manuell";
        const hasJump = (item.sourceType === "ticket" || item.sourceType === "chat") && item.sourceId
          || (item.sourceType === "email" && item.sourceId);

        return `
          <div class="fk-fup-card fk-fup-${bucket}" data-fup-id="${esc(item.id)}">
            <div class="fk-fup-card-top">
              <div class="fk-fup-card-badges">
                <span class="fk-fup-badge is-${bucket}">${esc(badgeLabel)}</span>
                <span class="fk-fup-src-badge">${esc(srcTypeLabel)}${item.sourceNumber ? ` #${esc(item.sourceNumber)}` : ""}</span>
                <span class="fk-fup-due-text">Termin: <strong>${esc(formatDateTimeDe(item.dueAt))}</strong></span>
              </div>
              <div class="fk-fup-card-actions">
                ${item.status !== "done" ? `
                  <button type="button" class="bs-chip-btn fk-fup-act" data-act="done" data-id="${esc(item.id)}">Erledigen</button>
                  <button type="button" class="bs-chip-btn fk-fup-act" data-act="shift1d" data-id="${esc(item.id)}" title="Um 1 Tag verschieben">+1 Tag</button>
                  <button type="button" class="bs-chip-btn fk-fup-act" data-act="shift3d" data-id="${esc(item.id)}" title="Um 3 Tage verschieben">+3 Tage</button>
                  <button type="button" class="bs-chip-btn fk-fup-act" data-act="edit" data-id="${esc(item.id)}">Verschieben / Bearbeiten</button>
                ` : `
                  <button type="button" class="bs-chip-btn fk-fup-act" data-act="reopen" data-id="${esc(item.id)}">Wieder öffnen</button>
                `}
                ${hasJump ? `<button type="button" class="bs-chip-btn fk-fup-act" data-act="jump" data-id="${esc(item.id)}">Zur Quelle</button>` : ""}
                <button type="button" class="bs-chip-btn fk-fup-act is-danger" data-act="delete" data-id="${esc(item.id)}">Löschen</button>
              </div>
            </div>
            <div class="fk-fup-reason">${esc(item.reason || "(kein Grund angegeben)")}</div>
            <div class="fk-fup-meta-row">
              <span><strong>Kunde:</strong> ${esc(item.customerName || "Unbekannt")}${item.customerEmail ? ` (${esc(item.customerEmail)})` : ""}</span>
              <span><strong>Zuständig:</strong> ${esc(item.assignee || "Nicht zugewiesen")}</span>
              ${item.sourceSubject ? `<span><strong>Bezug:</strong> ${esc(item.sourceSubject)}</span>` : ""}
              ${item.status === "done" && item.doneAt ? `<span><strong>Erledigt:</strong> ${esc(formatDateTimeDe(item.doneAt))}${item.doneBy ? ` (${esc(item.doneBy)})` : ""}</span>` : ""}
            </div>
          </div>`;
      };

      const wrapperClass = embedded ? "fk-ext-embedded" : "webseite-view um-view";
      container.innerHTML = `
        <div class="${wrapperClass}">
          ${!embedded ? `
            <div class="ac-hero-head">
              <div>
                <h2>Wiedervorlagen</h2>
                <p class="webseite-subtitle">Echte Wiedervorlagen aus E-Mail, Ticket und Service-Chat mit Datum, Erinnerung, Zuständigkeit und Live-Cloud-Synchronisation.</p>
              </div>
              <div class="ac-head-actions">
                <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkFupNewBtn">Neue Wiedervorlage</button>
              </div>
            </div>
          ` : `
            <div class="fk-ext-embed-head">
              <div>
                <h3 style="margin:0;">Wiedervorlagen (Fällig / Heute / Später)</h3>
                <div class="fk-ext-sub-meta">${esc(metaSuffix)}</div>
              </div>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkFupNewBtn" style="padding:7px 14px;font-size:13px;">Neue Wiedervorlage</button>
            </div>
          `}

          ${stats.error ? `
            <div class="fk-ext-error-banner" role="alert">
              <strong>Cloud-Listener-Fehler (webtool_followups):</strong> ${esc(stats.error)} · Stand: ${esc(timeLbl)} Uhr
            </div>
          ` : `
            <div class="fk-ext-source-bar">
              <span>Live-Status aktiv · <strong>${esc(metaSuffix)}</strong></span>
              <span>Offen gesamt: <strong>${stats.openCount}</strong> (${esc(srcLbl)} · ${esc(timeLbl)} Uhr)</span>
            </div>
          `}

          <div class="fk-fup-kpi-grid">
            <button type="button" class="fk-fup-kpi ${activeTab === "overdue" ? "is-active" : ""} ${stats.overdueCount > 0 ? "is-overdue" : ""}" data-fup-tab="overdue">
              <span class="fk-fup-kpi-num">${stats.overdueCount}</span>
              <span class="fk-fup-kpi-lbl">Fällig (überfällig)</span>
              <span class="fk-fup-kpi-meta">${esc(srcLbl)} · ${esc(timeLbl)} Uhr</span>
            </button>
            <button type="button" class="fk-fup-kpi ${activeTab === "today" ? "is-active" : ""} ${stats.todayCount > 0 ? "is-today" : ""}" data-fup-tab="today">
              <span class="fk-fup-kpi-num">${stats.todayCount}</span>
              <span class="fk-fup-kpi-lbl">Heute</span>
              <span class="fk-fup-kpi-meta">${esc(srcLbl)} · ${esc(timeLbl)} Uhr</span>
            </button>
            <button type="button" class="fk-fup-kpi ${activeTab === "later" ? "is-active" : ""}" data-fup-tab="later">
              <span class="fk-fup-kpi-num">${stats.laterCount}</span>
              <span class="fk-fup-kpi-lbl">Später</span>
              <span class="fk-fup-kpi-meta">${esc(srcLbl)} · ${esc(timeLbl)} Uhr</span>
            </button>
            <button type="button" class="fk-fup-kpi ${activeTab === "done" ? "is-active" : ""}" data-fup-tab="done">
              <span class="fk-fup-kpi-num">${stats.doneCount}</span>
              <span class="fk-fup-kpi-lbl">Erledigt</span>
              <span class="fk-fup-kpi-meta">${esc(srcLbl)} · ${esc(timeLbl)} Uhr</span>
            </button>
          </div>

          <div class="fk-fup-filter-bar">
            <button type="button" class="bs-chip-btn ${activeTab === "alle_offen" ? "is-active" : ""}" data-fup-tab="alle_offen">Alle offenen (${stats.openCount} · ${esc(timeLbl)} Uhr)</button>
            <label class="fk-fup-mine-toggle">
              <input type="checkbox" id="fkFupOnlyMine" ${onlyMine ? "checked" : ""}>
              <span>Nur meine (${esc(getActorName(ctx))})</span>
            </label>
            <input type="search" id="fkFupSearch" class="fk-ext-search-input" value="${esc(searchQuery)}" placeholder="Nach Kunde, Grund, Ticket-Nr. oder Zuständigem filtern…">
          </div>

          <div class="fk-fup-sections">
            ${sectionsToRender.map(sec => `
              <div class="fk-fup-section">
                <div class="fk-fup-section-head ${sec.tone}">
                  <strong>${esc(sec.title)}: ${sec.items.length}</strong>
                  <span>${esc(metaSuffix)}</span>
                </div>
                ${sec.items.length
                  ? sec.items.map(renderCard).join("")
                  : `<div class="fk-fup-empty">Keine Einträge in „${esc(sec.title)}“.</div>`}
              </div>
            `).join("")}
          </div>
        </div>
      `;

      container.querySelector("#fkFupNewBtn")?.addEventListener("click", () => {
        openFollowUpModal({ sourceType: "manuell" }, ctx);
      });
      container.querySelectorAll("[data-fup-tab]").forEach(btn => {
        btn.addEventListener("click", () => {
          activeTab = btn.getAttribute("data-fup-tab") || "alle_offen";
          renderBody();
        });
      });
      container.querySelector("#fkFupOnlyMine")?.addEventListener("change", e => {
        onlyMine = !!e.target.checked;
        renderBody();
      });
      container.querySelector("#fkFupSearch")?.addEventListener("input", e => {
        searchQuery = e.target.value || "";
        const pos = e.target.selectionStart;
        renderBody();
        const inp = container.querySelector("#fkFupSearch");
        if (inp) {
          inp.focus();
          try { inp.setSelectionRange(pos, pos); } catch (_) {}
        }
      });

      container.querySelectorAll(".fk-fup-act").forEach(btn => {
        btn.addEventListener("click", async () => {
          const act = btn.getAttribute("data-act");
          const id = btn.getAttribute("data-id");
          const item = followUpStore.items.find(x => x.id === id);
          if (!item) return;

          if (act === "edit") {
            openFollowUpModal(item, ctx);
            return;
          }
          if (act === "jump") {
            if (item.sourceType === "ticket" || item.sourceType === "chat") {
              if (global.FKUserManagement && typeof global.FKUserManagement.openTicketById === "function") {
                global.FKUserManagement.openTicketById(item.sourceId);
              }
              if (ctx && typeof ctx.onNavigate === "function") ctx.onNavigate("nutzer-chat");
              else if (typeof global.selectPlatform === "function") global.selectPlatform("nutzer", "nutzer-chat");
            } else if (item.sourceType === "email") {
              if (ctx && typeof ctx.onNavigate === "function") ctx.onNavigate("nutzer-email");
              else if (typeof global.selectPlatform === "function") global.selectPlatform("nutzer", "nutzer-email");
            }
            return;
          }
          if (act === "delete") {
            if (!window.confirm(`Wiedervorlage für „${item.customerName || "Kunde"}“ endgültig löschen?`)) return;
            try {
              await global.FKCloud.deleteFollowUp(item.id);
              followUpStore.items = followUpStore.items.filter(x => x.id !== item.id);
              followUpStore.syncedAt = Date.now();
              notifyFollowUpSubscribers();
              showNoticeToast("Wiedervorlage gelöscht.");
            } catch (err) {
              showNoticeToast("Löschen fehlgeschlagen: " + ((err && err.message) || err), true);
            }
            return;
          }

          let patch = null;
          if (act === "done") {
            patch = { status: "done", doneAt: Date.now(), doneBy: getActorName(ctx) };
          } else if (act === "reopen") {
            patch = { status: "open", doneAt: 0, doneBy: "" };
          } else if (act === "shift1d" || act === "shift3d") {
            const days = act === "shift1d" ? 1 : 3;
            const base = Math.max(Date.now(), Number(item.dueAt || Date.now()));
            patch = { dueAt: base + days * 24 * 60 * 60 * 1000, status: "open" };
          }
          if (!patch) return;

          btn.disabled = true;
          try {
            await global.FKCloud.updateFollowUp(item.id, patch);
            Object.assign(item, patch, { updatedAt: Date.now() });
            followUpStore.syncedAt = Date.now();
            notifyFollowUpSubscribers();
            showNoticeToast(
              act === "done" ? "Wiedervorlage als erledigt markiert."
                : act === "reopen" ? "Wiedervorlage wieder geöffnet."
                  : "Wiedervorlage verschoben."
            );
          } catch (err) {
            btn.disabled = false;
            showNoticeToast("Aktualisierung fehlgeschlagen: " + ((err && err.message) || err), true);
          }
        });
      });
    };

    const unsubUi = subscribeFollowUpUi(() => {
      if (!container.isConnected) {
        unsubUi();
        return;
      }
      renderBody();
    });
    renderBody();
  }

  // ================= BRIEFKOPF (PDF) IM BEREICH INHALTE =================

  function readLocalCompanyProfile() {
    try {
      const parsed = JSON.parse(localStorage.getItem(COMPANY_PROFILE_LS_KEY) || "null");
      if (parsed && typeof parsed === "object") return Object.assign({}, DEFAULT_COMPANY_PROFILE, parsed);
    } catch (_) {}
    return Object.assign({}, DEFAULT_COMPANY_PROFILE);
  }

  function normalizeBriefkopfAddress(p) {
    const out = Object.assign({}, DEFAULT_COMPANY_PROFILE, p || {});
    let st = String(out.street || "").trim();
    let hnr = String(out.houseNumber || "").trim();
    if (st && !hnr) {
      const m = st.match(/^([A-Za-zÄÖÜäöüß.\-\s]{2,}?)\s+(\d+[a-zA-Z]?(?:\s*[-/]\s*\d+[a-zA-Z]?)?)$/);
      if (m) {
        st = m[1].trim();
        hnr = m[2].replace(/\s+/g, "").trim();
      }
    }
    out.street = st;
    out.houseNumber = hnr;
    out.zipCode = String(out.zipCode || "").trim();
    out.city = String(out.city || "").trim();
    return out;
  }

  function renderBriefkopfEditor(container) {
    if (!container) return;
    let profile = normalizeBriefkopfAddress(readLocalCompanyProfile());
    let sourceLabel = "Lokaler Cache";
    let syncedAt = Date.now();
    let listenerError = "";
    let unsubComp = null;

    const buildPreviewHtml = p => {
      const cName = String(p.companyName || "Studio (in Briefkopf / Mein Fitnessstudio eintragen)").trim();
      const cDept = String(p.department || "").trim();
      const cStreet = [String(p.street || "").trim(), String(p.houseNumber || "").trim()].filter(Boolean).join(" ").trim() || "Straße & Hausnummer noch offen";
      const cZipCity = [p.zipCode, p.city].filter(Boolean).join(" ").trim() || "PLZ & Stadt noch offen";
      const cCountry = String(p.country || "Deutschland").trim() || "Deutschland";
      const cPhone = String(p.phone || "").trim();
      const cEmail = String(p.email || "").trim();
      const cFooter = String(p.footerNote || "DSGVO-konforme Ticket-Dokumentation").trim();

      return `
        <div class="fk-pdf-paper">
          <div class="fk-pdf-paper-top">
            <div class="fk-pdf-paper-left">
              <div class="fk-pdf-sender-line">${esc(cName)} · ${esc(cStreet)} · ${esc(cZipCity)}</div>
              <div class="fk-pdf-recipient">
                <strong>Max Mustermann</strong>
                <div>Beispielweg 14</div>
                <div>50127 Bergheim</div>
                <div class="fk-pdf-recip-sub">max.mustermann@beispiel.de</div>
                <div class="fk-pdf-recip-id">Kunden-ID: demo_kunde_01</div>
              </div>
            </div>
            <div class="fk-pdf-paper-right">
              <strong>${esc(cName)}</strong>
              ${cDept ? `<div>${esc(cDept)}</div>` : ""}
              <div>${esc(cStreet)}</div>
              <div>${esc(cZipCity)}</div>
              <div>${esc(cCountry)}</div>
              ${cPhone ? `<div>Tel.: ${esc(cPhone)}</div>` : ""}
              ${cEmail ? `<div>E-Mail: ${esc(cEmail)}</div>` : ""}
            </div>
          </div>
          <div class="fk-pdf-red-rule"></div>
          <div class="fk-pdf-doc-title">Ticket #FK-2026-0142 — Ticket-Zusammenfassung &amp; Chat-Protokoll</div>
          <div class="fk-pdf-doc-body">
            Dies ist die Vorschau des Briefkopfs, wie er automatisch im nächsten Ticket-PDF und Sammel-PDF erzeugt wird.
            Alle Änderungen hier werden direkt aus derselben Datenquelle in die PDF-Ausgabe übernommen.
          </div>
          <div class="fk-pdf-paper-footer">
            <span>${esc(cFooter)}</span>
            <span>Seite 1 / 1</span>
          </div>
        </div>
      `;
    };

    const draw = () => {
      if (!container.isConnected) {
        if (typeof unsubComp === "function") { try { unsubComp(); } catch (_) {} unsubComp = null; }
        return;
      }
      const timeLbl = formatTimeShort(syncedAt);
      const isIncomplete = !String(profile.companyName || "").trim()
        || !String(profile.street || "").trim()
        || !String(profile.houseNumber || "").trim()
        || !/^\d{5}$/.test(String(profile.zipCode || "").trim())
        || !String(profile.city || "").trim();

      container.innerHTML = `
        <div class="webseite-view um-view">
          <div class="ac-hero-head">
            <div>
              <h2>Briefkopf (PDF)</h2>
              <p class="webseite-subtitle">Zentrale Pflege der Unternehmensanschrift (immer getrennt: Straße, Hausnummer, PLZ, Stadt) für alle Ticket-PDFs und Compliance-Exporte. Änderungen wirken sich sofort auf jedes neu erzeugte Ticket-PDF aus.</p>
            </div>
            <div class="ac-head-actions">
              <span class="fk-ext-pill ${isIncomplete ? "is-warn" : "is-ok"}">${isIncomplete ? "Anschrift unvollständig" : "Briefkopf vollständig"}</span>
            </div>
          </div>

          ${listenerError ? `
            <div class="fk-ext-error-banner" role="alert">
              <strong>Cloud-Listener-Fehler (webtool_config/company_profile):</strong> ${esc(listenerError)} · Stand: ${esc(timeLbl)} Uhr
            </div>
          ` : `
            <div class="fk-ext-source-bar">
              <span>Datenquelle: <strong>${esc(sourceLabel)}</strong> · Stand: <strong>${esc(timeLbl)} Uhr</strong></span>
              <span>Verwendung: Ticket-PDF-Ersteller &amp; Tages-Export</span>
            </div>
          `}

          <div class="fk-briefkopf-grid">
            <div class="fk-ext-card">
              <h3 class="fk-ext-card-title">Unternehmensdaten pflegen</h3>
              <div class="fk-ext-form-grid">
                <label class="fk-ext-field">
                  <span>Unternehmensname *</span>
                  <input type="text" id="fkBkCompanyName" value="${esc(profile.companyName)}" placeholder="z. B. FitnessKind GmbH &amp; Co. KG">
                </label>
                <label class="fk-ext-field">
                  <span>Abteilung / Zusatz (optional)</span>
                  <input type="text" id="fkBkDept" value="${esc(profile.department)}" placeholder="z. B. Kundenservice &amp; Verwaltung">
                </label>
                <div class="fk-ext-form-row-2">
                  <label class="fk-ext-field">
                    <span>Straße *</span>
                    <input type="text" id="fkBkStreet" value="${esc(profile.street)}" placeholder="z. B. Am Berg">
                  </label>
                  <label class="fk-ext-field">
                    <span>Hausnummer *</span>
                    <input type="text" id="fkBkHouseNo" value="${esc(profile.houseNumber)}" placeholder="z. B. 3 oder 3a">
                  </label>
                </div>
                <div class="fk-ext-form-row-2">
                  <label class="fk-ext-field">
                    <span>PLZ *</span>
                    <input type="text" id="fkBkZip" maxlength="5" inputmode="numeric" value="${esc(profile.zipCode)}" placeholder="z. B. 56070">
                  </label>
                  <label class="fk-ext-field">
                    <span>Stadt *</span>
                    <input type="text" id="fkBkCity" value="${esc(profile.city)}" placeholder="z. B. Koblenz">
                  </label>
                </div>
                <div class="fk-ext-form-row-2">
                  <label class="fk-ext-field">
                    <span>Land</span>
                    <input type="text" id="fkBkCountry" value="${esc(profile.country || "Deutschland")}" placeholder="Deutschland">
                  </label>
                  <label class="fk-ext-field">
                    <span>Telefon (optional)</span>
                    <input type="text" id="fkBkPhone" value="${esc(profile.phone)}" placeholder="z. B. 02271 7552597">
                  </label>
                </div>
                <label class="fk-ext-field">
                  <span>E-Mail (optional)</span>
                  <input type="email" id="fkBkEmail" value="${esc(profile.email)}" placeholder="kundenservice@dein-studio.de">
                </label>
                <label class="fk-ext-field">
                  <span>Fußzeile (PDF)</span>
                  <input type="text" id="fkBkFooter" value="${esc(profile.footerNote)}" placeholder="z. B. DSGVO-konforme Ticket-Dokumentation">
                </label>
              </div>
              <div id="fkBkSaveMsg" class="fk-ext-form-msg" role="status" aria-live="polite"></div>
              <div class="fk-ext-btn-row">
                <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkBkSaveBtn">Briefkopf in Cloud speichern</button>
                <button type="button" class="bs-chip-btn" id="fkBkJumpPdfBtn">Zum Ticket-PDF-Ersteller</button>
              </div>
            </div>

            <div class="fk-ext-card">
              <h3 class="fk-ext-card-title">Live-Vorschau (Ticket-PDF DIN-Briefkopf)</h3>
              <div id="fkBkLivePreview">${buildPreviewHtml(profile)}</div>
            </div>
          </div>
        </div>
      `;

      const readForm = () => ({
        companyName: (container.querySelector("#fkBkCompanyName")?.value || "").trim(),
        department: (container.querySelector("#fkBkDept")?.value || "").trim(),
        street: (container.querySelector("#fkBkStreet")?.value || "").trim(),
        houseNumber: (container.querySelector("#fkBkHouseNo")?.value || "").trim(),
        zipCode: (container.querySelector("#fkBkZip")?.value || "").trim(),
        city: (container.querySelector("#fkBkCity")?.value || "").trim(),
        country: (container.querySelector("#fkBkCountry")?.value || "").trim() || "Deutschland",
        phone: (container.querySelector("#fkBkPhone")?.value || "").trim(),
        email: (container.querySelector("#fkBkEmail")?.value || "").trim(),
        footerNote: (container.querySelector("#fkBkFooter")?.value || "").trim() || "DSGVO-konforme Ticket-Dokumentation"
      });

      const refreshPreviewOnly = () => {
        const prevEl = container.querySelector("#fkBkLivePreview");
        if (prevEl) prevEl.innerHTML = buildPreviewHtml(readForm());
      };
      container.querySelectorAll("#fkBkCompanyName,#fkBkDept,#fkBkStreet,#fkBkHouseNo,#fkBkZip,#fkBkCity,#fkBkCountry,#fkBkPhone,#fkBkEmail,#fkBkFooter")
        .forEach(inp => inp.addEventListener("input", refreshPreviewOnly));

      container.querySelector("#fkBkJumpPdfBtn")?.addEventListener("click", () => {
        if (typeof global.selectPlatform === "function") {
          global.selectPlatform("nutzer", "nutzer-chat");
        }
      });

      container.querySelector("#fkBkSaveBtn")?.addEventListener("click", async () => {
        const btn = container.querySelector("#fkBkSaveBtn");
        const msgEl = container.querySelector("#fkBkSaveMsg");
        const payload = readForm();
        if (!payload.companyName) {
          if (msgEl) { msgEl.className = "fk-ext-form-msg is-err"; msgEl.textContent = "Bitte einen Unternehmensnamen angeben."; }
          return;
        }
        if (payload.zipCode && !/^\d{5}$/.test(payload.zipCode)) {
          if (msgEl) { msgEl.className = "fk-ext-form-msg is-err"; msgEl.textContent = "Die PLZ muss genau 5 Ziffern enthalten (z. B. 56070)."; }
          return;
        }
        profile = Object.assign({}, profile, payload, { updatedAt: Date.now() });
        try { localStorage.setItem(COMPANY_PROFILE_LS_KEY, JSON.stringify(profile)); } catch (_) {}
        if (btn) { btn.disabled = true; btn.textContent = "Speichere…"; }
        try {
          if (global.FKCloud && typeof global.FKCloud.saveCompanyProfile === "function") {
            const saved = await global.FKCloud.saveCompanyProfile(payload);
            profile = normalizeBriefkopfAddress(saved);
            try { localStorage.setItem(COMPANY_PROFILE_LS_KEY, JSON.stringify(profile)); } catch (_) {}
            sourceLabel = "Cloud (webtool_config/company_profile)";
            syncedAt = Date.now();
            listenerError = "";
            global.dispatchEvent(new CustomEvent("fk-company-profile-updated", { detail: profile }));
            if (msgEl) { msgEl.className = "fk-ext-form-msg is-ok"; msgEl.textContent = "Briefkopf in der Cloud gespeichert. Das nächste Ticket-PDF nutzt sofort die neuen Daten."; }
            showNoticeToast("Briefkopf in der Cloud gespeichert.");
          } else {
            global.dispatchEvent(new CustomEvent("fk-company-profile-updated", { detail: profile }));
            if (msgEl) { msgEl.className = "fk-ext-form-msg is-ok"; msgEl.textContent = "Briefkopf lokal gespeichert (Cloud derzeit nicht verbunden)."; }
          }
        } catch (err) {
          const errMsg = String((err && err.message) || err || "Speichern fehlgeschlagen");
          if (msgEl) { msgEl.className = "fk-ext-form-msg is-err"; msgEl.textContent = "Cloud-Fehler: " + errMsg; }
          showNoticeToast("Cloud-Fehler: " + errMsg, true);
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = "Briefkopf in Cloud speichern"; }
        }
      });
    };

    draw();

    if (global.FKCloud && typeof global.FKCloud.subscribeCompanyProfile === "function") {
      unsubComp = global.FKCloud.subscribeCompanyProfile(
        (data, meta) => {
          if (!container.isConnected) {
            if (typeof unsubComp === "function") { try { unsubComp(); } catch (_) {} unsubComp = null; }
            return;
          }
          if (data) profile = normalizeBriefkopfAddress(data);
          sourceLabel = (meta && meta.source) || "Cloud (webtool_config/company_profile)";
          syncedAt = (meta && meta.syncedAt) || Date.now();
          listenerError = "";
          draw();
        },
        err => {
          if (!container.isConnected) return;
          listenerError = String((err && err.message) || err || "Listener-Fehler");
          syncedAt = Date.now();
          draw();
        }
      );
    }
  }

  // ================= SYSTEM-MAILS & EHRLICHE DOMAIN-ANLEITUNG =================

  function renderTemplateText(text, sampleMap) {
    let out = String(text || "");
    const map = sampleMap || {};
    SYSTEM_MAIL_PLACEHOLDERS.forEach(p => {
      const val = map[p.token] != null ? String(map[p.token]) : p.sample;
      out = out.split(p.token).join(val);
    });
    return out;
  }

  function buildDomainGuideHtml(connectedEmail) {
    const connText = connectedEmail
      ? `Aktuell verbundenes Postfach im Studiomanager: <strong>${esc(connectedEmail)}</strong>.`
      : "Aktuell ist noch kein E-Mail-Postfach im Studiomanager verbunden.";

    return `
      <div class="fk-domain-guide">
        <div class="fk-domain-honest-box">
          <strong>Ehrlicher technischer Hinweis zu Adressen wie kundenservice@fitnesskind.de:</strong>
          <p>
            Eine eigene Wunsch-Adresse wie <code>kundenservice@fitnesskind.de</code> funktioniert als <strong>echter Absender und Empfänger</strong> ausschließlich dann, wenn dir die Domain <code>fitnesskind.de</code> gehört und dort ein Mail-Anbieter (z. B. Google Workspace, Microsoft 365, IONOS, Strato, All-Inkl, Posteo Business) oder ein eigener Mailserver eingerichtet ist.
          </p>
          <p>
            Ohne eigene Domain und Mail-Anbieter gibt es kein echtes Postfach unter dieser Adresse. Der Studiomanager täuscht keine Fake-Absender vor: Ohne eigene Domain-Einrichtung wird eine eingetragene Adresse technisch höchstens als <strong>Antwortadresse (Reply-To)</strong> genutzt, während der tatsächliche Versand und Empfang über dein verbundenes Postfach läuft.
          </p>
          <div class="fk-domain-conn-note">${connText}</div>
        </div>

        <div class="fk-domain-steps">
          <div class="fk-domain-step">
            <div class="fk-domain-step-num">1</div>
            <div class="fk-domain-step-body">
              <h4>Eigene Domain registrieren oder verwalten</h4>
              <p>Registriere deine gewünschte Domain (z. B. <code>fitnesskind.de</code>) bei einem Domain-Anbieter mit Zugriff auf die DNS-Zone (z. B. IONOS, Strato, All-Inkl, Hetzner, Cloudflare, DomainFactory).</p>
            </div>
          </div>

          <div class="fk-domain-step">
            <div class="fk-domain-step-num">2</div>
            <div class="fk-domain-step-body">
              <h4>Mail-Anbieter wählen oder eigenen Mailserver einrichten</h4>
              <p>Buche beim Domain-Anbieter ein E-Mail-Paket oder nutze Google Workspace / Microsoft 365 / einen eigenen Mailserver. Lege dort das echte Postfach <code>kundenservice@fitnesskind.de</code> inkl. Passwort oder OAuth-Zugang an.</p>
            </div>
          </div>

          <div class="fk-domain-step">
            <div class="fk-domain-step-num">3</div>
            <div class="fk-domain-step-body">
              <h4>DNS-Einträge (MX, SPF, DKIM, DMARC) bei der Domain eintragen</h4>
              <p>Trage im DNS-Menü deiner Domain die vier Pflicht-Einträge deines Mail-Anbieters ein, damit Empfang und Zustellbarkeit zuverlässig funktionieren:</p>
              <div class="fk-dns-table-wrap">
                <table class="fk-dns-table">
                  <thead>
                    <tr>
                      <th>Typ</th>
                      <th>Host / Name</th>
                      <th>Aufgabe</th>
                      <th>Beispielwert (vom Anbieter übernehmen)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><strong>MX</strong></td>
                      <td><code>@</code></td>
                      <td><strong>Empfang</strong> eingehender E-Mails auf <code>kundenservice@fitnesskind.de</code></td>
                      <td><code>10 mail.dein-anbieter.de</code></td>
                    </tr>
                    <tr>
                      <td><strong>TXT (SPF)</strong></td>
                      <td><code>@</code></td>
                      <td><strong>Senden erlauben:</strong> Legt fest, welche Mailserver im Namen deiner Domain senden dürfen</td>
                      <td><code>v=spf1 include:_spf.anbieter.de ~all</code></td>
                    </tr>
                    <tr>
                      <td><strong>TXT / CNAME (DKIM)</strong></td>
                      <td><code>default._domainkey</code></td>
                      <td><strong>Kryptografische Signatur</strong> ausgehender E-Mails (Schutz vor Spam-Ordner &amp; Fälschung)</td>
                      <td><code>v=DKIM1; k=rsa; p=MIIBIjANBgkq...</code></td>
                    </tr>
                    <tr>
                      <td><strong>TXT (DMARC)</strong></td>
                      <td><code>_dmarc</code></td>
                      <td><strong>Richtlinie &amp; Berichte</strong> für empfangende Mailserver bei SPF/DKIM-Fehlern</td>
                      <td><code>v=DMARC1; p=quarantine; rua=mailto:postmaster@fitnesskind.de</code></td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p class="fk-domain-dns-hint">DNS-Änderungen werden je nach Anbieter innerhalb von 15 Minuten bis 24 Stunden weltweit aktiv.</p>
            </div>
          </div>

          <div class="fk-domain-step">
            <div class="fk-domain-step-num">4</div>
            <div class="fk-domain-step-body">
              <h4>Postfach im Studiomanager verbinden</h4>
              <p>Öffne danach im Studiomanager <strong>Nutzer verwalten → E-Mail-Management → E-Mail-Konto verbinden (Cloud)</strong> und verbinde dein neues Postfach (per IMAP/SMTP oder Google Workspace OAuth). Sobald das Postfach verbunden ist, versenden System-Mails direkt mit dieser echten Absenderadresse.</p>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function openDomainSetupGuideModal(connectedEmail, ctx) {
    openUniformModal({
      id: "fkDomainGuideModalOverlay",
      title: "Eigene E-Mail-Domain einrichten (MX / SPF / DKIM / DMARC)",
      subtitle: "Schritt-für-Schritt-Anleitung für echte Adressen wie kundenservice@fitnesskind.de",
      bodyHtml: buildDomainGuideHtml(connectedEmail),
      footerHtml: `
        <button type="button" class="bs-chip-btn" id="fkDomainGuideJumpMailBtn">Zum E-Mail-Management</button>
        <button type="button" class="onboarding-btn-primary wt-preview-btn" data-fk-ext-close>Verstanden</button>
      `,
      onMount: (scrim, closeModal) => {
        scrim.querySelector("#fkDomainGuideJumpMailBtn")?.addEventListener("click", () => {
          closeModal();
          if (ctx && typeof ctx.onNavigate === "function") ctx.onNavigate("nutzer-email");
          else if (typeof global.selectPlatform === "function") global.selectPlatform("nutzer", "nutzer-email");
        });
      }
    });
  }

  function renderSystemMailsView(container, ctx) {
    if (!container) return;
    let templates = [];
    let selectedId = "";
    let activeSubTab = "templates"; // "templates" | "domain_guide"
    let sourceLabel = "Wird geladen…";
    let syncedAt = Date.now();
    let listenerError = "";
    let connectedEmail = "";
    let connectedChannel = "";
    let unsubTpl = null;
    let lastFocusedField = "fkSmtBody";

    const getSenderDiagnosis = fromAddr => {
      const cleanFrom = String(fromAddr || "").trim();
      const cleanConn = String(connectedEmail || "").trim();
      const fromDom = getEmailDomain(cleanFrom);
      const connDom = getEmailDomain(cleanConn);

      if (!cleanConn) {
        return {
          tone: "is-warn",
          title: "Kein Versand-Postfach verbunden",
          text: cleanFrom
            ? `Für „${cleanFrom}“ ist aktuell kein Postfach verbunden. Eine eigene Adresse wie kundenservice@fitnesskind.de funktioniert als echter Absender/Empfänger nur mit eigener Domain plus Mail-Anbieter oder eigenem Mailserver (MX für Empfang, SPF/DKIM/DMARC für Senden). Verbinde zuerst ein Postfach im E-Mail-Management.`
            : "Bitte zuerst ein E-Mail-Postfach im E-Mail-Management verbinden, damit System-Mails und Testversand gesendet werden können.",
          effectiveFrom: "Kein Postfach verbunden",
          replyToUsed: ""
        };
      }
      if (!cleanFrom || cleanFrom.toLowerCase() === cleanConn.toLowerCase()) {
        return {
          tone: "is-ok",
          title: "Direkter Versand über das verbundene Postfach",
          text: `E-Mails werden direkt über dein verbundenes Postfach (${cleanConn}) versendet und Antworten kommen dort an.`,
          effectiveFrom: cleanConn,
          replyToUsed: ""
        };
      }
      if (fromDom && connDom && fromDom === connDom) {
        return {
          tone: "is-ok",
          title: "Gleiche Domain wie verbundenes Postfach",
          text: `Der Versand läuft über dein verbundenes Postfach (${cleanConn}); Antworten gehen über Reply-To an ${cleanFrom}. Prüfe, dass ${cleanFrom} beim Mail-Anbieter als Postfach oder Alias existiert.`,
          effectiveFrom: cleanConn,
          replyToUsed: cleanFrom
        };
      }
      return {
        tone: "is-warn",
        title: "Abweichende Absender-Domain – nur als Antwortadresse (Reply-To) nutzbar",
        text: `Eine Adresse wie „${cleanFrom}“ funktioniert als echter Absender und Empfänger nur mit eigener Domain plus Mail-Anbieter oder eigenem Mailserver (MX für Empfang, SPF/DKIM/DMARC für Senden). Ohne diese Einrichtung ist sie nur als Anzeige-/Antwortadresse (Reply-To) möglich – der eigentliche Versand und Empfang läuft über dein verbundenes Postfach (${cleanConn}). Es wird keine Fake-Absenderadresse vorgetäuscht.`,
        effectiveFrom: cleanConn,
        replyToUsed: cleanFrom
      };
    };

    const loadConnectionStatus = async () => {
      connectedEmail = "";
      connectedChannel = "";
      if (global.FKCloud) {
        if (typeof global.FKCloud.loadMailCloudConfig === "function") {
          const cfg = await global.FKCloud.loadMailCloudConfig(false).catch(() => null);
          if (cfg && cfg.connected) {
            connectedEmail = String(cfg.email || cfg.user || "").trim();
            connectedChannel = "Cloud-Mail";
          }
        }
        if (!connectedEmail && typeof global.FKCloud.checkLocalMailServiceStatus === "function") {
          const st = await global.FKCloud.checkLocalMailServiceStatus().catch(() => null);
          if (st && st.reachable && st.connected) {
            connectedEmail = String(st.email || "").trim();
            connectedChannel = "Lokal-Backup";
          }
        }
      }
    };

    const draw = () => {
      if (!container.isConnected) {
        if (typeof unsubTpl === "function") { try { unsubTpl(); } catch (_) {} unsubTpl = null; }
        return;
      }
      const timeLbl = formatTimeShort(syncedAt);
      const activeCount = templates.filter(t => t.active).length;
      const metaSuffix = `Quelle: ${sourceLabel} · Stand: ${timeLbl} Uhr`;

      if (!selectedId && templates.length) selectedId = templates[0].id;
      const currentTpl = templates.find(t => t.id === selectedId) || null;
      const defaultTestEmail = connectedEmail || getActorEmail(ctx) || "";

      container.innerHTML = `
        <div class="webseite-view um-view">
          <div class="ac-hero-head">
            <div>
              <h2>System-Mails</h2>
              <p class="webseite-subtitle">Vorlagen für automatische E-Mails (Willkommen, Passwort, Termin, Rechnung) mit Platzhaltern, Vorschau, Testversand und ehrlicher Domain-Einrichtung.</p>
            </div>
            <div class="ac-head-actions">
              <button type="button" class="bs-chip-btn ${activeSubTab === "templates" ? "is-active" : ""}" id="fkSmtTabTemplates">Vorlagen &amp; Testversand</button>
              <button type="button" class="bs-chip-btn ${activeSubTab === "domain_guide" ? "is-active" : ""}" id="fkSmtTabDomain">Eigene Domain (MX / SPF / DKIM / DMARC)</button>
            </div>
          </div>

          ${listenerError ? `
            <div class="fk-ext-error-banner" role="alert">
              <strong>Cloud-Listener-Fehler (webtool_system_mail_templates):</strong> ${esc(listenerError)} · Stand: ${esc(timeLbl)} Uhr
            </div>
          ` : `
            <div class="fk-ext-source-bar">
              <span>Vorlagen gesamt: <strong>${templates.length}</strong> · Aktiv: <strong>${activeCount}</strong> · ${esc(metaSuffix)}</span>
              <span>
                Versand-Postfach: <strong>${connectedEmail ? `${esc(connectedEmail)} (${esc(connectedChannel)})` : "Nicht verbunden"}</strong>
                <button type="button" class="bs-chip-btn" id="fkSmtOpenMailConnectBtn" style="margin-left:8px;padding:3px 9px;font-size:11.5px;">Postfach im E-Mail-Management</button>
              </span>
            </div>
          `}

          ${activeSubTab === "domain_guide" ? `
            <div class="fk-ext-card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
                <h3 class="fk-ext-card-title" style="margin:0;">Einrichtungs-Anleitung: Eigene Domain &amp; DNS</h3>
                <button type="button" class="bs-chip-btn" id="fkSmtDomainPopupBtn">Als Popup öffnen</button>
              </div>
              ${buildDomainGuideHtml(connectedEmail)}
            </div>
          ` : `
            <div class="fk-smt-grid">
              <div class="fk-smt-sidebar">
                <div class="fk-smt-side-head">
                  <strong>Vorlagen (${templates.length})</strong>
                  <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkSmtNewBtn" style="padding:5px 10px;font-size:12px;">Neue Vorlage</button>
                </div>
                <div class="fk-smt-list">
                  ${templates.length ? templates.map(tpl => `
                    <button type="button" class="fk-smt-item ${tpl.id === selectedId ? "is-selected" : ""}" data-smt-id="${esc(tpl.id)}">
                      <div class="fk-smt-item-top">
                        <strong>${esc(tpl.name)}</strong>
                        <span class="fk-smt-status-pill ${tpl.active ? "is-on" : "is-off"}">${tpl.active ? "Aktiv" : "Inaktiv"}</span>
                      </div>
                      <div class="fk-smt-item-sub">${esc(CATEGORY_LABELS[tpl.category] || tpl.category)} · ${esc(tpl.subject || "(kein Betreff)")}</div>
                    </button>
                  `).join("") : `
                    <div class="fk-smt-empty">
                      <p>Noch keine System-Mail-Vorlagen in der Cloud angelegt.</p>
                      <button type="button" class="bs-chip-btn" id="fkSmtSeedBtn">4 Standardvorlagen anlegen (Willkommen, Passwort, Termin, Rechnung)</button>
                    </div>
                  `}
                </div>
              </div>

              <div class="fk-smt-main">
                ${currentTpl ? `
                  <div class="fk-ext-card">
                    <div class="fk-smt-editor-head">
                      <h3 class="fk-ext-card-title" style="margin:0;">Vorlage bearbeiten</h3>
                      <label class="fk-smt-active-switch">
                        <input type="checkbox" id="fkSmtActive" ${currentTpl.active ? "checked" : ""}>
                        <span id="fkSmtActiveLabel">${currentTpl.active ? "Aktiv" : "Inaktiv"}</span>
                      </label>
                    </div>

                    <div class="fk-ext-form-grid">
                      <div class="fk-ext-form-row-2">
                        <label class="fk-ext-field">
                          <span>Vorlagenname *</span>
                          <input type="text" id="fkSmtName" value="${esc(currentTpl.name)}" placeholder="z. B. Willkommen im Studio">
                        </label>
                        <label class="fk-ext-field">
                          <span>Kategorie</span>
                          <select id="fkSmtCategory">
                            ${Object.keys(CATEGORY_LABELS).map(k => `<option value="${esc(k)}" ${currentTpl.category === k ? "selected" : ""}>${esc(CATEGORY_LABELS[k])}</option>`).join("")}
                          </select>
                        </label>
                      </div>

                      <div class="fk-ext-form-row-2">
                        <label class="fk-ext-field">
                          <span>Absendername (Anzeige)</span>
                          <input type="text" id="fkSmtFromName" value="${esc(currentTpl.fromName)}" placeholder="z. B. FitnessKind Kundenservice">
                        </label>
                        <label class="fk-ext-field">
                          <span>Absender- / Antwortadresse (frei eintragbar)</span>
                          <input type="email" id="fkSmtFromAddr" value="${esc(currentTpl.fromAddress)}" placeholder="z. B. kundenservice@fitnesskind.de">
                        </label>
                      </div>

                      <div id="fkSmtSenderDiag" class="fk-smt-diag-box"></div>

                      <div class="fk-smt-placeholders">
                        <div class="fk-smt-ph-title">Platzhalter per Klick einfügen (in Betreff oder Text):</div>
                        <div class="fk-smt-ph-chips">
                          ${SYSTEM_MAIL_PLACEHOLDERS.map(p => `<button type="button" class="bs-chip-btn fk-smt-ph-btn" data-token="${esc(p.token)}" title="Beispiel: ${esc(p.sample)}">${esc(p.label)} (${esc(p.token)})</button>`).join("")}
                        </div>
                      </div>

                      <label class="fk-ext-field">
                        <span>Betreff *</span>
                        <input type="text" id="fkSmtSubject" value="${esc(currentTpl.subject)}" placeholder="Betreff mit Platzhaltern, z. B. Willkommen bei {{studio_name}}">
                      </label>

                      <label class="fk-ext-field">
                        <span>Nachrichtentext *</span>
                        <textarea id="fkSmtBody" rows="8" placeholder="Nachricht mit Platzhaltern schreiben…">${esc(currentTpl.body)}</textarea>
                      </label>
                    </div>

                    <div id="fkSmtSaveMsg" class="fk-ext-form-msg" role="status" aria-live="polite"></div>
                    <div class="fk-ext-btn-row">
                      <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkSmtSaveBtn">Vorlage in Cloud speichern</button>
                      <button type="button" class="bs-chip-btn" id="fkSmtGuideBtn">Anleitung: Eigene Domain (MX/SPF/DKIM/DMARC)</button>
                      <button type="button" class="bs-chip-btn is-danger" id="fkSmtDeleteBtn">Vorlage löschen</button>
                    </div>
                  </div>

                  <div class="fk-ext-card">
                    <h3 class="fk-ext-card-title">Live-Vorschau (mit Beispiel-Platzhaltern) &amp; Testversand</h3>
                    <div id="fkSmtPreviewBox" class="fk-smt-preview-box"></div>

                    <div class="fk-smt-test-row">
                      <label class="fk-ext-field" style="flex:1;min-width:220px;">
                        <span>Testversand an eigene E-Mail-Adresse</span>
                        <input type="email" id="fkSmtTestTo" value="${esc(defaultTestEmail)}" placeholder="deine-adresse@beispiel.de">
                      </label>
                      <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkSmtTestSendBtn" style="align-self:flex-end;">Test-Mail senden</button>
                    </div>
                    <div id="fkSmtTestMsg" class="fk-ext-form-msg" role="status" aria-live="polite"></div>
                  </div>
                ` : `
                  <div class="fk-ext-card">
                    <p style="margin:0;opacity:.78;">Wähle links eine System-Mail-Vorlage aus oder lege eine neue Vorlage an.</p>
                  </div>
                `}
              </div>
            </div>
          `}
        </div>
      `;

      container.querySelector("#fkSmtTabTemplates")?.addEventListener("click", () => {
        activeSubTab = "templates";
        draw();
      });
      container.querySelector("#fkSmtTabDomain")?.addEventListener("click", () => {
        activeSubTab = "domain_guide";
        draw();
      });
      container.querySelector("#fkSmtOpenMailConnectBtn")?.addEventListener("click", () => {
        if (ctx && typeof ctx.onNavigate === "function") ctx.onNavigate("nutzer-email");
        else if (typeof global.selectPlatform === "function") global.selectPlatform("nutzer", "nutzer-email");
      });
      container.querySelector("#fkSmtDomainPopupBtn")?.addEventListener("click", () => {
        openDomainSetupGuideModal(connectedEmail, ctx);
      });

      if (activeSubTab !== "templates") return;

      container.querySelectorAll("[data-smt-id]").forEach(btn => {
        btn.addEventListener("click", () => {
          selectedId = btn.getAttribute("data-smt-id") || "";
          draw();
        });
      });

      container.querySelector("#fkSmtNewBtn")?.addEventListener("click", async () => {
        const draft = {
          id: `smt_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`,
          name: "Neue System-Mail",
          category: "sonstiges",
          active: false,
          fromName: "FitnessKind Kundenservice",
          fromAddress: connectedEmail || "kundenservice@fitnesskind.de",
          subject: "Mitteilung von {{studio_name}}",
          body: "Hallo {{kunde_name}},\n\nhier steht dein Nachrichtentext.\n\nViele Grüße\n{{absender_name}}",
          updatedBy: getActorName(ctx)
        };
        try {
          const saved = await global.FKCloud.saveSystemMailTemplate(draft);
          selectedId = saved.id;
          if (!templates.some(t => t.id === saved.id)) templates.push(saved);
          draw();
          showNoticeToast("Neue Vorlage angelegt.");
        } catch (err) {
          showNoticeToast("Anlegen fehlgeschlagen: " + ((err && err.message) || err), true);
        }
      });

      container.querySelector("#fkSmtSeedBtn")?.addEventListener("click", async e => {
        const b = e.currentTarget;
        b.disabled = true;
        b.textContent = "Lege Standardvorlagen an…";
        try {
          for (const tpl of STARTER_SYSTEM_TEMPLATES) {
            await global.FKCloud.saveSystemMailTemplate(Object.assign({}, tpl, { updatedBy: getActorName(ctx) }));
          }
          selectedId = STARTER_SYSTEM_TEMPLATES[0].id;
          showNoticeToast("4 Standardvorlagen in der Cloud angelegt.");
        } catch (err) {
          showNoticeToast("Fehler: " + ((err && err.message) || err), true);
          b.disabled = false;
          b.textContent = "4 Standardvorlagen anlegen (Willkommen, Passwort, Termin, Rechnung)";
        }
      });

      if (!currentTpl) return;

      const readEditorValues = () => ({
        id: currentTpl.id,
        name: (container.querySelector("#fkSmtName")?.value || "").trim(),
        category: container.querySelector("#fkSmtCategory")?.value || "sonstiges",
        active: !!container.querySelector("#fkSmtActive")?.checked,
        fromName: (container.querySelector("#fkSmtFromName")?.value || "").trim(),
        fromAddress: (container.querySelector("#fkSmtFromAddr")?.value || "").trim(),
        subject: (container.querySelector("#fkSmtSubject")?.value || "").trim(),
        body: container.querySelector("#fkSmtBody")?.value || "",
        createdAt: currentTpl.createdAt || Date.now(),
        updatedBy: getActorName(ctx)
      });

      const updateLivePreviewAndDiag = () => {
        const vals = readEditorValues();
        const diag = getSenderDiagnosis(vals.fromAddress);
        const diagEl = container.querySelector("#fkSmtSenderDiag");
        if (diagEl) {
          diagEl.className = `fk-smt-diag-box ${diag.tone}`;
          diagEl.innerHTML = `
            <div class="fk-smt-diag-head">
              <strong>${esc(diag.title)}</strong>
              <button type="button" class="bs-chip-btn fk-smt-diag-guide-btn" style="padding:3px 9px;font-size:11.5px;">DNS-Anleitung öffnen</button>
            </div>
            <p>${esc(diag.text)}</p>`;
          diagEl.querySelector(".fk-smt-diag-guide-btn")?.addEventListener("click", () => {
            openDomainSetupGuideModal(connectedEmail, ctx);
          });
        }

        const sampleMap = {
          "{{absender_name}}": vals.fromName || "FitnessKind Kundenservice",
          "{{absender_adresse}}": vals.fromAddress || connectedEmail || "kundenservice@fitnesskind.de",
          "{{studio_name}}": (readLocalCompanyProfile().companyName) || "FitnessKind Studio"
        };
        const renderedSubject = renderTemplateText(vals.subject, sampleMap);
        const renderedBody = renderTemplateText(vals.body, sampleMap);
        const prevEl = container.querySelector("#fkSmtPreviewBox");
        if (prevEl) {
          prevEl.innerHTML = `
            <div class="fk-smt-prev-head">
              <div><strong>Technischer Versand über:</strong> ${esc(diag.effectiveFrom)}</div>
              ${diag.replyToUsed ? `<div><strong>Antwortadresse (Reply-To):</strong> ${esc(vals.fromName ? `${vals.fromName} <${diag.replyToUsed}>` : diag.replyToUsed)}</div>` : ""}
              <div><strong>Betreff:</strong> ${esc(renderedSubject || "(kein Betreff)")}</div>
            </div>
            <pre class="fk-smt-prev-body">${esc(renderedBody || "(leer)")}</pre>
          `;
        }
      };

      ["#fkSmtSubject", "#fkSmtBody"].forEach(sel => {
        const el = container.querySelector(sel);
        if (el) el.addEventListener("focus", () => { lastFocusedField = el.id; });
      });

      container.querySelector("#fkSmtActive")?.addEventListener("change", e => {
        const lbl = container.querySelector("#fkSmtActiveLabel");
        if (lbl) lbl.textContent = e.target.checked ? "Aktiv" : "Inaktiv";
      });

      container.querySelectorAll("#fkSmtName,#fkSmtCategory,#fkSmtFromName,#fkSmtFromAddr,#fkSmtSubject,#fkSmtBody")
        .forEach(inp => inp.addEventListener("input", updateLivePreviewAndDiag));

      container.querySelectorAll(".fk-smt-ph-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          const token = btn.getAttribute("data-token") || "";
          const target = container.querySelector(`#${lastFocusedField}`) || container.querySelector("#fkSmtBody");
          if (!target) return;
          const start = typeof target.selectionStart === "number" ? target.selectionStart : target.value.length;
          const end = typeof target.selectionEnd === "number" ? target.selectionEnd : target.value.length;
          target.value = target.value.slice(0, start) + token + target.value.slice(end);
          target.focus();
          try { target.setSelectionRange(start + token.length, start + token.length); } catch (_) {}
          updateLivePreviewAndDiag();
        });
      });

      container.querySelector("#fkSmtGuideBtn")?.addEventListener("click", () => {
        openDomainSetupGuideModal(connectedEmail, ctx);
      });

      container.querySelector("#fkSmtSaveBtn")?.addEventListener("click", async () => {
        const vals = readEditorValues();
        const msgEl = container.querySelector("#fkSmtSaveMsg");
        const saveBtn = container.querySelector("#fkSmtSaveBtn");
        if (!vals.name || !vals.subject) {
          if (msgEl) { msgEl.className = "fk-ext-form-msg is-err"; msgEl.textContent = "Bitte Vorlagenname und Betreff ausfüllen."; }
          return;
        }
        if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Speichere…"; }
        try {
          const saved = await global.FKCloud.saveSystemMailTemplate(vals);
          const idx = templates.findIndex(t => t.id === saved.id);
          if (idx >= 0) templates[idx] = saved;
          else templates.push(saved);
          syncedAt = Date.now();
          if (msgEl) { msgEl.className = "fk-ext-form-msg is-ok"; msgEl.textContent = `Vorlage in der Cloud gespeichert (${formatTimeShort(syncedAt)} Uhr).`; }
          showNoticeToast("System-Mail-Vorlage gespeichert.");
        } catch (err) {
          const errTxt = String((err && err.message) || err || "Speichern fehlgeschlagen");
          if (msgEl) { msgEl.className = "fk-ext-form-msg is-err"; msgEl.textContent = "Cloud-Fehler: " + errTxt; }
          showNoticeToast("Cloud-Fehler: " + errTxt, true);
        } finally {
          if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "Vorlage in Cloud speichern"; }
        }
      });

      container.querySelector("#fkSmtDeleteBtn")?.addEventListener("click", async () => {
        if (!window.confirm(`Vorlage „${currentTpl.name}“ wirklich löschen?`)) return;
        try {
          await global.FKCloud.deleteSystemMailTemplate(currentTpl.id);
          templates = templates.filter(t => t.id !== currentTpl.id);
          selectedId = templates.length ? templates[0].id : "";
          draw();
          showNoticeToast("Vorlage gelöscht.");
        } catch (err) {
          showNoticeToast("Löschen fehlgeschlagen: " + ((err && err.message) || err), true);
        }
      });

      container.querySelector("#fkSmtTestSendBtn")?.addEventListener("click", async () => {
        const vals = readEditorValues();
        const toAddr = (container.querySelector("#fkSmtTestTo")?.value || "").trim();
        const msgEl = container.querySelector("#fkSmtTestMsg");
        const sendBtn = container.querySelector("#fkSmtTestSendBtn");
        if (!toAddr || !toAddr.includes("@")) {
          if (msgEl) { msgEl.className = "fk-ext-form-msg is-err"; msgEl.textContent = "Bitte eine gültige eigene Empfänger-Adresse eingeben."; }
          return;
        }
        const diag = getSenderDiagnosis(vals.fromAddress);
        const sampleMap = {
          "{{absender_name}}": vals.fromName || "FitnessKind Kundenservice",
          "{{absender_adresse}}": vals.fromAddress || connectedEmail || "kundenservice@fitnesskind.de",
          "{{studio_name}}": (readLocalCompanyProfile().companyName) || "FitnessKind Studio"
        };
        const renderedSubject = "[TEST] " + renderTemplateText(vals.subject || vals.name, sampleMap);
        const renderedBody = renderTemplateText(vals.body || "", sampleMap)
          + "\n\n---\nTestversand aus FitnessKind Studiomanager · " + formatDateTimeDe(Date.now());

        if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = "Sende Test-Mail…"; }
        if (msgEl) { msgEl.className = "fk-ext-form-msg"; msgEl.textContent = "Sende über verbundene E-Mail-Anbindung…"; }
        try {
          if (!global.FKCloud || typeof global.FKCloud.sendMailViaConnectedChannel !== "function") {
            throw new Error("E-Mail-Versandmodul nicht verfügbar.");
          }
          const res = await global.FKCloud.sendMailViaConnectedChannel({
            to: toAddr,
            subject: renderedSubject,
            body: renderedBody,
            replyTo: diag.replyToUsed || "",
            fromName: vals.fromName || ""
          });
          const chTxt = res.channel === "cloud" ? "Cloud-Mail" : "Lokal-Backup";
          const replyHint = res.replyTo ? ` · Reply-To: ${res.replyTo}` : "";
          if (msgEl) {
            msgEl.className = "fk-ext-form-msg is-ok";
            msgEl.textContent = `Test-Mail um ${formatTimeShort(Date.now())} Uhr erfolgreich an ${toAddr} gesendet (Kanal: ${chTxt}${res.connectedEmail ? ` · Postfach: ${res.connectedEmail}` : ""}${replyHint}).`;
          }
          showNoticeToast(`Test-Mail an ${toAddr} gesendet.`);
        } catch (err) {
          const errTxt = String((err && err.message) || err || "Testversand fehlgeschlagen");
          if (msgEl) { msgEl.className = "fk-ext-form-msg is-err"; msgEl.textContent = "Testversand fehlgeschlagen: " + errTxt; }
          showNoticeToast("Testversand fehlgeschlagen: " + errTxt, true);
        } finally {
          if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = "Test-Mail senden"; }
        }
      });

      updateLivePreviewAndDiag();
    };

    loadConnectionStatus().then(() => {
      if (container.isConnected) draw();
    });

    if (global.FKCloud && typeof global.FKCloud.subscribeSystemMailTemplates === "function") {
      unsubTpl = global.FKCloud.subscribeSystemMailTemplates(
        (list, meta) => {
          if (!container.isConnected) {
            if (typeof unsubTpl === "function") { try { unsubTpl(); } catch (_) {} unsubTpl = null; }
            return;
          }
          templates = Array.isArray(list) ? list : [];
          sourceLabel = (meta && meta.source) || "Cloud (webtool_system_mail_templates)";
          syncedAt = (meta && meta.syncedAt) || Date.now();
          listenerError = "";
          draw();
        },
        err => {
          if (!container.isConnected) return;
          listenerError = String((err && err.message) || err || "Listener-Fehler");
          syncedAt = Date.now();
          draw();
        }
      );
    } else {
      sourceLabel = "Offline";
      listenerError = "FKCloud.subscribeSystemMailTemplates nicht verfügbar";
      draw();
    }
  }

  global.FKStudioExtensions = {
    startGlobalListeners,
    stopGlobalListeners,
    getFollowUpStats,
    updateGlobalReminderUi,
    openFollowUpModal,
    renderFollowUpsView,
    renderBriefkopfEditor,
    renderSystemMailsView,
    openDomainSetupGuideModal,
    SYSTEM_MAIL_PLACEHOLDERS
  };
})(window);
