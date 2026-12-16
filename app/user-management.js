// =========================================================================
// FitnessKind WebTool — Nutzer verwalten (Kunden & Intern getrennt)
//   - Kunden: Mitglieder, Interessenten & Gäste (Firestore: users)
//   - Intern: Mitarbeiter & Admins (Firestore: webtool_admins)
// =========================================================================
(function (global) {
  "use strict";

  const LOCAL_CACHE_KEY = "fk_webtool_user_mgmt_cache_v1";

  const PERMISSION_DEFS = [
    { key: "webapp",   short: "WebApp",   label: "Web App & Studios",          desc: "Dashboard, Studios, Check-Ins, Kurse & Service" },
    { key: "inhalte",  short: "Inhalte",  label: "Inhalte verwalten",          desc: "Banner-Studio, News, Kurse, Pläne & Vorschau" },
    { key: "webseite", short: "Webseite", label: "Webseite & Baukasten",       desc: "Öffentliche Webseite, Baukasten & Zeitplaner" },
    { key: "kunden",   short: "Kunden",   label: "Nutzer: Kunden verwalten",   desc: "Mitglieder, Interessenten & Gäste bearbeiten" },
    { key: "intern",   short: "Intern",   label: "Nutzer: Intern & Admins",    desc: "Mitarbeiter & Admin-Zugänge verwalten" },
    { key: "finanzen", short: "Finanzen", label: "Verträge & Bankverbindung",  desc: "Tarife, Preise & SEPA-Bankdaten pflegen" }
  ];

  const STAFF_PRESETS = [
    {
      label: "Studioleitung",
      perms: { webapp: true, inhalte: true, webseite: true, kunden: true, intern: false, finanzen: true }
    },
    {
      label: "Trainer",
      perms: { webapp: true, inhalte: true, webseite: false, kunden: true, intern: false, finanzen: false }
    },
    {
      label: "Redakteur / Marketing",
      perms: { webapp: false, inhalte: true, webseite: true, kunden: false, intern: false, finanzen: false }
    },
    {
      label: "Kundenservice",
      perms: { webapp: true, inhalte: false, webseite: false, kunden: true, intern: false, finanzen: false }
    },
    {
      label: "Empfang & Service",
      perms: { webapp: true, inhalte: false, webseite: false, kunden: true, intern: false, finanzen: false }
    }
  ];

  const STAFF_CATEGORIES = [
    { key: "studioleitung", label: "Studioleitung" },
    { key: "trainer", label: "Trainer" },
    { key: "redakteur", label: "Redakteur / Marketing" },
    { key: "kundenservice", label: "Kundenservice" },
    { key: "empfang", label: "Empfang & Service" }
  ];
  const state = {
    customers: [],
    internals: [],
    loaded: false,
    loading: false,
    lastSyncAt: 0,
    unsubCustomers: null,
    unsubInternals: null,
    custFilter: "all",       // all | member | prospect | guest | conflict | blocked
    custStudio: "all",
    custSearch: "",
    intFilter: "all",        // all | admin | staff | verified | blocked
    intSearch: "",
    activeView: "uebersicht", // uebersicht | kunden | intern
    activeContainer: null,
    activeCtx: null,
    toastTimer: null,
    live: { status: "off", error: "", lastEventAt: 0 },
    migration: {
      running: false,
      done: false,
      error: "",
      progress: null,
      summary: null
    }
  };

  function esc(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatTs(ts) {
    const n = Number(ts || 0);
    if (!n) return "—";
    try {
      return new Date(n).toLocaleString("de-DE", {
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit"
      });
    } catch (_) {
      return "—";
    }
  }

  function formatEuro(num) {
    const n = Number(num || 0);
    if (!Number.isFinite(n)) return "0,00 €";
    return n.toFixed(2).replace(".", ",") + " €";
  }

  // Verbindliche Regel 1.3: Liest AUSSCHLIESSLICH accountStatus (keine Heuristik!)
  function getCustomerStatusKey(u) {
    if (!u || u.needsAccountStatusMigration) return "unmigrated";
    const s = String(u.accountStatus || "").trim().toLowerCase();
    if (s === "member" || s === "prospect" || s === "guest" || s === "former_member") return s;
    return "unmigrated";
  }

  function getCustomerStatusLabel(key) {
    if (key === "member") return "Mitglied";
    if (key === "guest") return "Gast";
    if (key === "prospect") return "Interessent";
    if (key === "former_member") return "Interessent (ehemalig)";
    return "Migration offen";
  }

  function getInitials(u) {
    const fn = String((u && u.firstName) || "").trim();
    const ln = String((u && u.lastName) || "").trim();
    if (fn || ln) return ((fn[0] || "") + (ln[0] || "")).toUpperCase() || "U";
    const vn = String((u && (u.view_username || u.username)) || "U").trim();
    return vn.slice(0, 2).toUpperCase();
  }

  // Profilbild aus der Cloud (https/data direkt, fkblob wird aufgelöst),
  // sonst Initialen-Kreis. Online-Punkt aus isOnline (Cloud-Feld der App).
  function avatarHtml(u, size, urlOverride) {
    const s = size || 40;
    const url = String(urlOverride !== undefined ? urlOverride : ((u && u.profilePicUrl) || "")).trim();
    const dot = u && u.isOnline
      ? `<span title="Online" style="position:absolute;right:0;bottom:0;width:11px;height:11px;border-radius:50%;background:#22c55e;border:2px solid #fff;z-index:2;"></span>` : "";
    const initials = `<span class="um-avatar is-cust" style="width:${s}px;height:${s}px;position:absolute;inset:0;">${esc(getInitials(u))}</span>`;
    if (url && url !== "default") {
      const direct = /^(https?:|data:)/i.test(url);
      let renderUrl = url;
      const ver = Number((u && (u.photoUpdatedAt || u.updatedAt)) || 0);
      if (/^https?:/i.test(url) && ver > 0 && !/[?&]v=/.test(url)) {
        renderUrl = url + (url.includes("?") ? "&v=" : "?v=") + ver;
      }
      return `<span style="position:relative;display:inline-block;width:${s}px;height:${s}px;flex:0 0 ${s}px;">
        ${initials}
        <img ${direct ? `src="${esc(renderUrl)}"` : `data-um-avatar="${esc(url)}"`} alt="" loading="lazy"
          style="width:${s}px;height:${s}px;border-radius:50%;object-fit:cover;display:block;background:#e5e7eb;position:absolute;inset:0;z-index:1;"
          onerror="this.remove()">${dot}</span>`;
    }
    return `<span style="position:relative;display:inline-block;width:${s}px;height:${s}px;flex:0 0 ${s}px;">
      ${initials}${dot}</span>`;
  }
  // Liste: Community-Foto + Studiofoto nebeneinander (Studio nur Mitglieder)
  function dualPhotoHtml(c) {
    const isMember = getCustomerStatusKey(c) === "member";
    return `<span style="display:inline-flex;gap:6px;align-items:flex-start;">
      <span style="text-align:center;">${avatarHtml(c, 40)}
        <div style="font-size:8px;font-weight:700;background:#2563eb;color:#fff;border-radius:3px;padding:0 3px;margin-top:1px;">COMMUNITY</div></span>
      ${isMember ? `<span style="text-align:center;">${avatarHtml(c, 40, c.internalPhotoUrl || "")}
        <div style="font-size:8px;font-weight:700;background:#b45309;color:#fff;border-radius:3px;padding:0 3px;margin-top:1px;">STUDIO</div></span>` : ""}
    </span>`;
  }
  function resolveAvatarImages(root) {
    (root || document).querySelectorAll("img[data-um-avatar]").forEach(img => {
      const raw = img.getAttribute("data-um-avatar") || "";
      if (raw.startsWith("fkblob://") && global.FKCloud && typeof global.FKCloud.resolveMediaRef === "function") {
        global.FKCloud.resolveMediaRef(raw).then(resolved => { if (resolved) img.src = resolved; }).catch(() => {});
      } else {
        img.src = raw;
      }
    });
  }

  function getFullName(u) {
    const full = [u && u.firstName, u && u.lastName].filter(Boolean).join(" ").trim();
    return full || (u && (u.view_username || u.username)) || "Unbekannt";
  }

  function saveLocalCache() {
    try {
      localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify({
        customers: state.customers,
        internals: state.internals,
        lastSyncAt: state.lastSyncAt
      }));
    } catch (_) {}
  }

  function loadLocalCache() {
    try {
      const raw = localStorage.getItem(LOCAL_CACHE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (d && Array.isArray(d.customers)) state.customers = d.customers;
      if (d && Array.isArray(d.internals)) state.internals = d.internals;
      if (d && d.lastSyncAt) state.lastSyncAt = Number(d.lastSyncAt);
    } catch (_) {}
  }
  loadLocalCache();

  function getKnownStudios(ctx) {
    const set = new Set(["Bergheim", "Pulheim", "Kerpen", "Frechen"]);
    if (ctx && Array.isArray(ctx.studios)) {
      ctx.studios.forEach(s => {
        const name = typeof s === "string" ? s : (s && s.name);
        if (name) set.add(String(name).trim());
      });
    }
    state.customers.forEach(c => {
      if (c && c.favStudio) set.add(String(c.favStudio).trim());
      if (c && c.favoriteStudio) set.add(String(c.favoriteStudio).trim());
    });
    return Array.from(set).filter(Boolean).sort((a, b) => a.localeCompare(b, "de"));
  }

  function getKnownContracts(ctx) {
    if (ctx && Array.isArray(ctx.contracts) && ctx.contracts.length) {
      return ctx.contracts.map(c => ({
        name: String(c.name || c.title || "").trim(),
        price: Number(c.price || c.monthlyPrice || 0),
        duration: Number(c.minDuration || c.durationMonths || 12)
      })).filter(x => x.name);
    }
    return [
      { name: "FitnessKind Basis", price: 29.90, duration: 12 },
      { name: "FitnessKind Premium", price: 39.90, duration: 12 },
      { name: "FitnessKind Flex (monatlich)", price: 49.90, duration: 1 }
    ];
  }

  function isCloudReady() {
    if (!global.FKCloud) return false;
    // Cloud lazy initialisieren: isReady() ist sonst beim ersten Öffnen
    // false (db noch null), der Live-Listener wuerde nie starten und die
    // Liste sich erst nach manuellem Aktualisieren selbst updaten.
    if (typeof global.FKCloud.init === "function") {
      try { global.FKCloud.init(); } catch (_) {}
    }
    return typeof global.FKCloud.isReady === "function" && global.FKCloud.isReady();
  }

  function ensureCurrentAdminSeeded(ctx) {
    const cu = ctx && ctx.currentUser;
    if (!cu || state.internals.length > 0) return;
    if (cu.isWebToolAdmin || cu.isAdmin) {
      state.internals = [{
        docId: cu.docId || cu.uid || "local_admin_1",
        uid: cu.uid || "WT-ADMIN-LOCAL",
        view_username: cu.view_username || "Admin",
        save_username: (cu.save_username || cu.view_username || "admin").toLowerCase(),
        firstName: cu.firstName || "",
        lastName: cu.lastName || "",
        email: cu.email || "",
        phone: cu.phone || "",
        role: cu.role === "staff" ? "staff" : "studio_admin",
        staffTitle: cu.staffTitle || "Administrator",
        studio: cu.studio || "Alle Studios",
        isAdmin: cu.role !== "staff",
        isWebToolAdmin: true,
        verified: cu.verified !== false,
        isBlocked: false,
        permissions: cu.permissions || { webapp: true, inhalte: true, webseite: true, kunden: true, intern: true, finanzen: true },
        notes: cu.notes || "",
        createdAt: cu.createdAt || Date.now(),
        lastLoginAt: Date.now()
      }];
    }
  }

  function showToast(msg, isError) {
    const existing = document.getElementById("umFloatingToast");
    if (existing) existing.remove();
    const el = document.createElement("div");
    el.id = "umFloatingToast";
    el.className = "um-toast" + (isError ? " is-error" : "");
    el.textContent = msg;
    document.body.appendChild(el);
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      if (el.isConnected) el.remove();
    }, 3600);
  }

  function startRealtimeSubscriptions() {
    if (!isCloudReady()) return;
    if (!state.unsubCustomers && typeof global.FKCloud.subscribeAllUsers === "function") {
      state.live.status = "connecting";
      state.unsubCustomers = global.FKCloud.subscribeAllUsers(users => {
        if (Array.isArray(users)) {
          const next = users.filter(u => !u.isWebToolAdmin && !u.isServiceAccount && u.uid !== "kundenservice" && u.uid !== "admin");
          const strip = list => JSON.stringify(list.map(u => {
            const c = Object.assign({}, u);
            delete c.isTyping; delete c.isOnline; delete c.lastLoginAt;
            return c;
          }));
          const onlyStatusChanged = state.customers.length && strip(state.customers) === strip(next);
          state.customers = next;
          state.lastSyncAt = Date.now();
          state.loaded = true;
          state.live.status = "live";
          state.live.error = "";
          state.live.lastEventAt = Date.now();
          saveLocalCache();
          if (!onlyStatusChanged) rerenderCurrent();
        }
      }, err => {
        state.live.status = "error";
        state.live.error = err && err.message ? err.message : String(err || "Listener-Fehler");
        state.unsubCustomers = null;
        rerenderCurrent();
      });
    }
    if (!state.unsubInternals && typeof global.FKCloud.subscribeWebToolAdmins === "function") {
      state.unsubInternals = global.FKCloud.subscribeWebToolAdmins(admins => {
        if (Array.isArray(admins)) {
          state.internals = admins;
          state.lastSyncAt = Date.now();
          state.loaded = true;
          saveLocalCache();
          rerenderCurrent();
        }
      });
    }
  }

  async function refreshFromCloud(ctx, silent) {
    state.loading = true;
    const cloud = global.FKCloud;
    if (ctx && Array.isArray(ctx.members) && ctx.members.length && !state.customers.length) {
      state.customers = ctx.members.slice();
    }
    ensureCurrentAdminSeeded(ctx);

    if (cloud && isCloudReady()) {
      try {
        const [users, admins] = await Promise.all([
          typeof cloud.getAllUsersAdmin === "function" ? cloud.getAllUsersAdmin() : Promise.resolve(null),
          typeof cloud.getAllWebToolAdmins === "function" ? cloud.getAllWebToolAdmins() : Promise.resolve(null)
        ]);
        if (Array.isArray(users)) state.customers = users.filter(u => !u.isWebToolAdmin && !u.isServiceAccount && u.uid !== "kundenservice" && u.uid !== "admin");
        if (Array.isArray(admins) && (admins.length > 0 || !state.internals.length)) {
          state.internals = admins;
          ensureCurrentAdminSeeded(ctx);
        }
        if (!state._catPhotoSynced && typeof cloud.syncCategoryPhotosFromStaff === "function") {
          state._catPhotoSynced = true;
          cloud.syncCategoryPhotosFromStaff().catch(() => {});
        }
        state.lastSyncAt = Date.now();
        state.loaded = true;
        saveLocalCache();
        startRealtimeSubscriptions();
        if (!silent) showToast("✓ Nutzerdaten aus der Cloud aktualisiert.");
      } catch (err) {
        if (!silent) showToast("Cloud-Abruf fehlgeschlagen: " + (err.message || err), true);
      }
    } else if (!silent) {
      showToast("Offline-Modus: Lokaler Cache wird angezeigt.");
    }
    state.loading = false;
    rerenderCurrent();
  }

  function rerenderCurrent() {
    if (!state.activeContainer || !state.activeContainer.isConnected) return;
    if (state.activeView === "warnungen") {
      renderWarnings(state.activeContainer, state.activeCtx);
    } else if (state.activeView === "kunden") {
      drawCustomers(state.activeContainer, state.activeCtx);
    } else if (state.activeView === "intern") {
      drawInternal(state.activeContainer, state.activeCtx);
    } else {
      drawOverview(state.activeContainer, state.activeCtx);
    }
    resolveAvatarImages(state.activeContainer);
    updateWarningBadge();
  }

  async function runAccountStatusMigration(ctx, silent) {
    if (!isCloudReady() || !global.FKCloud || typeof global.FKCloud.migrateUsersAccountStatus !== "function") {
      return null;
    }
    if (state.migration.running) return state.migration.summary;
    state.migration.running = true;
    state.migration.error = "";
    state.migration.progress = { checked: 0, total: state.customers.length || 0 };
    rerenderCurrent();

    try {
      const summary = await global.FKCloud.migrateUsersAccountStatus(prog => {
        state.migration.progress = prog;
        if (state.activeView === "kunden") rerenderCurrent();
      });
      state.migration.summary = summary;
      state.migration.done = true;
      state.migration.running = false;
      // Nach Migration aktuelle User-Dokumente frisch aus Firestore laden
      if (typeof global.FKCloud.getAllUsersAdmin === "function") {
        const freshUsers = await global.FKCloud.getAllUsersAdmin();
        if (Array.isArray(freshUsers)) {
          state.customers = freshUsers.filter(u => !u.isWebToolAdmin && !u.isServiceAccount && u.uid !== "kundenservice" && u.uid !== "admin");
          state.lastSyncAt = Date.now();
          state.loaded = true;
          saveLocalCache();
        }
      }
      startRealtimeSubscriptions();
      rerenderCurrent();
      if (!silent || (summary && summary.migrated > 0)) {
        showToast(
          `✓ Migration: ${summary.checked} User geprüft, ${summary.migrated} angepasst ` +
          `(${summary.members} Mitglieder, ${summary.prospects} Interessenten, ${summary.guests} Gäste), ` +
          `${summary.conflicts} Konflikte`
        );
      }
      return summary;
    } catch (err) {
      state.migration.running = false;
      state.migration.error = err && err.message ? err.message : String(err);
      rerenderCurrent();
      if (!silent) showToast("Migrations-Fehler: " + state.migration.error, true);
      return null;
    }
  }

  function getStats() {
    let members = 0, prospects = 0, guests = 0, formerMembers = 0, unmigrated = 0, custConflicts = 0, custBlocked = 0;
    state.customers.forEach(c => {
      const st = getCustomerStatusKey(c);
      if (st === "member") members++;
      else if (st === "guest") guests++;
      else if (st === "prospect") prospects++;
      else if (st === "former_member") formerMembers++;
      else unmigrated++;
      if (c.accountStatusConflict || st === "unmigrated") custConflicts++;
      if (c.isBlocked) custBlocked++;
    });

    let admins = 0, staff = 0, verified = 0, intBlocked = 0;
    state.internals.forEach(a => {
      if (a.role === "staff" && !a.isAdmin) staff++;
      else admins++;
      if (a.verified) verified++;
      if (a.isBlocked) intBlocked++;
    });

    return {
      customersTotal: state.customers.length,
      members, prospects, guests, formerMembers, unmigrated, custConflicts, custBlocked,
      internalsTotal: state.internals.length,
      admins, staff, verified, intBlocked
    };
  }

  // =========================================================================
  // 1. ÜBERSICHT (Saubere Trennung zwischen Kunden & Intern)
  // =========================================================================
  function drawOverview(container, ctx) {
    const s = getStats();
    const online = isCloudReady();
    const recentCustomers = state.customers.slice(0, 5);
    const recentInternals = state.internals.slice(0, 5);

    container.innerHTML = `
      <div class="webseite-view um-view">
        <div class="ac-hero-head">
          <div>
            <h2>Nutzer verwalten</h2>
            <p class="webseite-subtitle">Alle Konten zentral in der Cloud gespeichert – intern klar getrennt zwischen <strong>Kunden</strong> (Mitglieder, Interessenten &amp; Gäste) und <strong>Intern</strong> (Mitarbeiter &amp; Admins).</p>
          </div>
          <div class="ac-head-actions">
            <span class="ac-cloud-pill ${online ? "is-online" : "is-offline"}">
              ${online ? "● Cloud verbunden" : "○ Offline (lokaler Cache)"}
            </span>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="umRefreshOverviewBtn">↻ Aktualisieren</button>
          </div>
        </div>

        <div class="um-split-cards">
          <div class="um-group-card is-kunden">
            <div class="um-group-card-top">
              <span class="um-group-badge is-blue">Kunden · App &amp; WebApp (users)</span>
              <strong class="um-group-total">${s.customersTotal}</strong>
            </div>
            <h3>Kunden verwalten</h3>
            <p>Alle Studio-Mitglieder, Interessenten und temporären Gäste – Verträge, Studios, Status, Kontaktdaten und Sperrungen verwalten.</p>
            <div class="um-kpi-pills">
              <span class="um-kpi-pill is-green">Mitglieder: <b>${s.members}</b></span>
              <span class="um-kpi-pill is-blue">Interessenten: <b>${s.prospects}</b></span>
              <span class="um-kpi-pill is-amber">Gäste: <b>${s.guests}</b></span>
              <span class="um-kpi-pill is-blue">Interessenten (ehemalig): <b>${s.formerMembers}</b></span>
              ${s.custConflicts > 0 ? `<span class="um-kpi-pill is-red">⚠ Konflikte: <b>${s.custConflicts}</b></span>` : ""}
              ${s.custBlocked > 0 ? `<span class="um-kpi-pill is-gray">Gesperrt: <b>${s.custBlocked}</b></span>` : ""}
            </div>
            <div class="um-group-actions">
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="umGoKundenBtn">Kunden öffnen →</button>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="umQuickNewKundeBtn">+ Neuer Kunde</button>
            </div>
          </div>

          <div class="um-group-card is-intern">
            <div class="um-group-card-top">
              <span class="um-group-badge is-red">Intern · WebTool (webtool_admins)</span>
              <strong class="um-group-total">${s.internalsTotal}</strong>
            </div>
            <h3>Intern (Mitarbeiter &amp; Admins)</h3>
            <p>WebTool-Zugänge für Geschäftsführung, Studioleitung, Trainer und Empfang – inkl. Rollen, Bereichs-Rechten und Verifizierung.</p>
            <div class="um-kpi-pills">
              <span class="um-kpi-pill is-red">Admins: <b>${s.admins}</b></span>
              <span class="um-kpi-pill is-purple">Mitarbeiter: <b>${s.staff}</b></span>
              <span class="um-kpi-pill is-green">Verifiziert: <b>${s.verified}</b></span>
              ${s.intBlocked > 0 ? `<span class="um-kpi-pill is-gray">Gesperrt: <b>${s.intBlocked}</b></span>` : ""}
            </div>
            <div class="um-group-actions">
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="umGoInternBtn">Intern öffnen →</button>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="umQuickNewInternBtn">+ Interner Nutzer</button>
            </div>
          </div>
        </div>

        <div class="um-overview-lists">
          <div class="webseite-editor-card um-mini-panel">
            <div class="um-mini-head">
              <h4>Zuletzt gespeicherte Kunden</h4>
              <button type="button" class="bs-chip-btn" id="umJumpKundenLink">Alle (${s.customersTotal}) →</button>
            </div>
            ${recentCustomers.length ? `
              <div class="um-mini-list">
                ${recentCustomers.map(c => {
                  const st = getCustomerStatusKey(c);
                  return `
                    <div class="um-mini-row" data-um-edit-cust="${esc(c.docId || c.uid)}">
                      ${dualPhotoHtml(c)}
                      <div class="um-mini-info">
                        <strong>${esc(getFullName(c))}</strong>
                        <small>@${esc(c.view_username || c.save_username)} · ${esc(c.favStudio || "Bergheim")}</small>
                      </div>
                      <span class="um-status-pill is-${st}">${esc(getCustomerStatusLabel(st))}</span>
                    </div>
                  `;
                }).join("")}
              </div>
            ` : `<p class="ac-empty-hint">Noch keine Kunden geladen. Klicke auf „+ Neuer Kunde“ oder aktualisiere die Cloud.</p>`}
          </div>

          <div class="webseite-editor-card um-mini-panel">
            <div class="um-mini-head">
              <h4>Interne Konten (Mitarbeiter &amp; Admins)</h4>
              <button type="button" class="bs-chip-btn" id="umJumpInternLink">Alle (${s.internalsTotal}) →</button>
            </div>
            ${recentInternals.length ? `
              <div class="um-mini-list">
                ${recentInternals.map(a => {
                  const isAdm = a.role !== "staff";
                  return `
                    <div class="um-mini-row" data-um-edit-int="${esc(a.docId || a.uid)}">
                      ${avatarHtml(a, 40)}
                      <div class="um-mini-info">
                        <strong>${esc(getFullName(a))}</strong>
                        <small>@${esc(a.view_username)} · ${esc(a.staffTitle || (isAdm ? "Administrator" : "Mitarbeiter"))}</small>
                      </div>
                      <span class="um-status-pill ${isAdm ? "is-admin" : "is-staff"}">${isAdm ? "Admin" : "Mitarbeiter"}</span>
                    </div>
                  `;
                }).join("")}
              </div>
            ` : `<p class="ac-empty-hint">Noch keine internen Konten geladen.</p>`}
          </div>
        </div>
      </div>
    `;

    const navigate = target => {
      if (ctx && typeof ctx.onNavigate === "function") ctx.onNavigate(target);
      else if (target === "nutzer-kunden") renderCustomers(container, ctx);
      else if (target === "nutzer-intern") renderInternal(container, ctx);
    };

    document.getElementById("umRefreshOverviewBtn")?.addEventListener("click", () => refreshFromCloud(ctx, false));
    document.getElementById("umGoKundenBtn")?.addEventListener("click", () => navigate("nutzer-kunden"));
    document.getElementById("umJumpKundenLink")?.addEventListener("click", () => navigate("nutzer-kunden"));
    document.getElementById("umGoInternBtn")?.addEventListener("click", () => navigate("nutzer-intern"));
    document.getElementById("umJumpInternLink")?.addEventListener("click", () => navigate("nutzer-intern"));

    document.getElementById("umQuickNewKundeBtn")?.addEventListener("click", () => openCustomerModal(null, ctx));
    document.getElementById("umQuickNewInternBtn")?.addEventListener("click", () => openInternalModal(null, ctx));

    container.querySelectorAll("[data-um-edit-cust]").forEach(row => {
      row.addEventListener("click", () => {
        const id = row.getAttribute("data-um-edit-cust");
        const found = state.customers.find(x => (x.docId || x.uid) === id);
        if (found) openCustomerModal(found, ctx);
      });
    });
    container.querySelectorAll("[data-um-edit-int]").forEach(row => {
      row.addEventListener("click", () => {
        const id = row.getAttribute("data-um-edit-int");
        const found = state.internals.find(x => (x.docId || x.uid) === id);
        if (found) openInternalModal(found, ctx);
      });
    });
  }

  // =========================================================================
  // 2. KUNDEN VERWALTEN (Mitglieder, Interessenten & Gäste)
  // =========================================================================
  function drawCustomers(container, ctx) {
    const s = getStats();
    const studios = getKnownStudios(ctx);
    const q = state.custSearch.trim().toLowerCase();

    const filtered = state.customers.filter(c => {
      const st = getCustomerStatusKey(c);
      const isConf = !!(c.accountStatusConflict || st === "unmigrated");
      if (state.custFilter === "member" && st !== "member") return false;
      if (state.custFilter === "prospect" && st !== "prospect") return false;
      if (state.custFilter === "guest" && st !== "guest") return false;
      if (state.custFilter === "conflict" && !isConf) return false;
      if (state.custFilter === "blocked" && !c.isBlocked) return false;
      if (state.custStudio !== "all") {
        const cStudio = String(c.favStudio || c.favoriteStudio || "").trim();
        if (cStudio !== state.custStudio) return false;
      }
      if (q) {
        const hay = [
          c.profileName, c.view_username, c.save_username, c.firstName, c.lastName,
          c.email, c.phoneMobile, c.uid, c.contract, c.membershipTier, c.favStudio, c.accountStatusConflictReason
        ].filter(Boolean).join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const conflictList = state.customers.filter(c => !!(c.accountStatusConflict || getCustomerStatusKey(c) === "unmigrated"));
    const mig = state.migration;
    let migBannerHtml = "";
    if (mig.running) {
      const p = mig.progress || { checked: 0, total: state.customers.length };
      migBannerHtml = `
        <div class="um-mig-banner is-running" id="umMigrationBanner">
          <span>⏳ <strong>accountStatus-Migration läuft…</strong> ${p.checked || 0}${p.total ? ` / ${p.total}` : ""} User geprüft</span>
        </div>
      `;
    } else if (mig.error) {
      migBannerHtml = `
        <div class="um-mig-banner is-error" id="umMigrationBanner">
          <span>⚠ <strong>Migration fehlgeschlagen:</strong> ${esc(mig.error)}</span>
          <button type="button" class="bs-chip-btn" id="umRetryMigBtn">↻ Erneut versuchen</button>
        </div>
      `;
    } else if (mig.summary) {
      const sm = mig.summary;
      migBannerHtml = `
        <div class="um-mig-banner ${conflictList.length > 0 ? "is-warn" : "is-ok"}" id="umMigrationBanner">
          <span>
            ${conflictList.length > 0 ? "⚠" : "✓"}
            <strong>Migration: ${sm.checked} User geprüft, ${sm.migrated} angepasst</strong>
            (${sm.members} Mitglieder, ${sm.prospects} Interessenten, ${sm.guests} Gäste) ·
            <strong>aktuell ${state.customers.length} User gesamt</strong>,
            <strong>${conflictList.length} ${conflictList.length === 1 ? "Konflikt" : "Konflikte"}</strong>
          </span>
          <button type="button" class="bs-chip-btn" id="umRetryMigBtn">↻ Erneut prüfen</button>
        </div>
      `;
    }

    container.innerHTML = `
      <div class="webseite-view um-view">
        <div class="ac-hero-head">
          <div>
            <h2>Kunden verwalten</h2>
            <p class="webseite-subtitle">Mitglieder, Interessenten und Gäste (Firestore: <code>users</code> · verbindliche Quelle: <code>accountStatus</code>).</p>
          </div>
          <div class="ac-head-actions">
            <span class="ac-cloud-pill ${state.live.status === "live" ? "is-online" : ""}" id="umLivePill">${state.live.status === "live" ? "● Live verbunden" : (state.live.status === "error" ? "⚠ Live-Fehler: " + esc(state.live.error) : "○ Live verbindet…")}</span>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="umCustRefreshBtn">↻ Aktualisieren</button>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="umNewCustomerBtn">+ Neuen Kunden anlegen</button>
          </div>
        </div>

        ${(mig.running || mig.error) ? migBannerHtml : ""}

        ${false && conflictList.length > 0 ? `
          <div class="um-conflict-panel" id="umConflictPanel">
            <div class="um-conflict-head">
              <strong>⚠ Status-Konflikte prüfen (${conflictList.length})</strong>
              <small>Diese Konten wurden nicht geraten, sondern markiert. Bitte Status bestätigen oder per Bearbeiten korrigieren.</small>
            </div>
            <div class="um-conflict-list">
              ${conflictList.map(c => {
                const cid = c.docId || c.uid;
                const st = getCustomerStatusKey(c);
                const confirmSt = (st === "member" || st === "prospect" || st === "guest") ? st : "prospect";
                return `
                  <div class="um-conflict-row">
                    <div class="um-conflict-info">
                      <div>
                        <strong>${esc(getFullName(c))}</strong>
                        <span class="um-user-sub"> · Login-ID: <code>${esc(c.save_username || c.view_username)}</code> · <span class="um-uid-chip">${esc(c.uid)}</span></span>
                      </div>
                      <div class="um-conflict-reason">${esc(c.accountStatusConflictReason || "Konflikt prüfen")}</div>
                    </div>
                    <div class="um-conflict-actions">
                      <span class="um-status-pill is-${st}">${esc(getCustomerStatusLabel(st))}</span>
                      <button type="button" class="um-act-btn is-ok" data-um-confirm-conflict="${esc(cid)}" data-um-confirm-status="${confirmSt}" title="Zugewiesenen Status bestätigen und Konflikt entfernen">✓ Bestätigen</button>
                      <button type="button" class="um-act-btn" data-um-cedit="${esc(cid)}" title="Status und Daten korrigieren">✎ Korrigieren</button>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          </div>
        ` : ""}

        <div class="um-toolbar">
          <div class="um-filter-pills" role="tablist" aria-label="Kunden-Filter">
            <button type="button" class="um-filter-pill${state.custFilter === "all" ? " active" : ""}" data-um-cfilter="all">Alle (${s.customersTotal})</button>
            <button type="button" class="um-filter-pill${state.custFilter === "member" ? " active" : ""}" data-um-cfilter="member">Mitglieder (${s.members})</button>
            <button type="button" class="um-filter-pill${state.custFilter === "prospect" ? " active" : ""}" data-um-cfilter="prospect">Interessenten (${s.prospects})</button>
            <button type="button" class="um-filter-pill${state.custFilter === "guest" ? " active" : ""}" data-um-cfilter="guest">Gäste (${s.guests})</button>
            <button type="button" class="um-filter-pill${state.custFilter === "former_member" ? " active" : ""}" data-um-cfilter="former_member">Interessenten (ehemalig) (${s.formerMembers})</button>
            <button type="button" class="um-filter-pill${state.custFilter === "conflict" ? " active" : ""}${s.custConflicts > 0 ? " is-conflict-pill" : ""}" data-um-cfilter="conflict">⚠ Konflikte (${s.custConflicts})</button>
            <button type="button" class="um-filter-pill${state.custFilter === "blocked" ? " active" : ""}" data-um-cfilter="blocked">Gesperrt (${s.custBlocked})</button>
          </div>
          <div class="um-search-group">
            <select id="umCustStudioSel" class="um-select" aria-label="Nach Studio filtern">
              <option value="all">Alle Studios</option>
              ${studios.map(st => `<option value="${esc(st)}" ${state.custStudio === st ? "selected" : ""}>${esc(st)}</option>`).join("")}
            </select>
            <input type="search" id="umCustSearchInput" class="um-search-input" placeholder="Suchen: Name, Login-ID, Profilname, E-Mail, UID…" value="${esc(state.custSearch)}">
          </div>
        </div>

        <div class="um-table-wrap">
          ${filtered.length ? `
            <table class="um-table" id="umCustomerTable" style="table-layout:fixed;width:100%;border-collapse:collapse;"><style>#umCustomerTable th,#umCustomerTable td{border-right:1px solid #d1d5db;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}#umCustomerTable td .um-user-sub,#umCustomerTable td .um-cell-sub{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}#umCustomerTable th:last-child,#umCustomerTable td:last-child{border-right:none;}#umCustomerTable thead th{border-bottom:2px solid #9ca3af;}</style>
              <colgroup>
                <col data-um-col="fotos" style="width:120px;">
                <col data-um-col="name" style="width:280px;">
                <col data-um-col="status" style="width:150px;">
                <col data-um-col="studio" style="width:190px;">
                <col data-um-col="kontakt" style="width:220px;">
                <col data-um-col="seit" style="width:120px;">
                <col data-um-col="verwalten" style="width:210px;">
              </colgroup>
              <thead>
                <tr>
                  <th style="position:relative;">Fotos<span data-um-resize="fotos" title="Spalte ziehen" style="position:absolute;right:0;top:0;width:8px;height:100%;cursor:col-resize;background:linear-gradient(to right,transparent 3px,#9ca3af 3px,#9ca3af 5px,transparent 5px);"></span></th>
                  <th style="position:relative;">Name<span data-um-resize="name" title="Spalte ziehen" style="position:absolute;right:0;top:0;width:8px;height:100%;cursor:col-resize;background:linear-gradient(to right,transparent 3px,#9ca3af 3px,#9ca3af 5px,transparent 5px);"></span></th>
                  <th style="position:relative;">Status<span data-um-resize="status" title="Spalte ziehen" style="position:absolute;right:0;top:0;width:8px;height:100%;cursor:col-resize;background:linear-gradient(to right,transparent 3px,#9ca3af 3px,#9ca3af 5px,transparent 5px);"></span></th>
                  <th style="position:relative;">Studio &amp; Vertrag<span data-um-resize="studio" title="Spalte ziehen" style="position:absolute;right:0;top:0;width:8px;height:100%;cursor:col-resize;background:linear-gradient(to right,transparent 3px,#9ca3af 3px,#9ca3af 5px,transparent 5px);"></span></th>
                  <th style="position:relative;">Kontakt<span data-um-resize="kontakt" title="Spalte ziehen" style="position:absolute;right:0;top:0;width:8px;height:100%;cursor:col-resize;background:linear-gradient(to right,transparent 3px,#9ca3af 3px,#9ca3af 5px,transparent 5px);"></span></th>
                  <th style="position:relative;">Dabei seit<span data-um-resize="seit" title="Spalte ziehen" style="position:absolute;right:0;top:0;width:8px;height:100%;cursor:col-resize;background:linear-gradient(to right,transparent 3px,#9ca3af 3px,#9ca3af 5px,transparent 5px);"></span></th>
                  <th class="um-col-actions" style="text-align:left;">Verwalten</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.map(c => {
                  const id = c.docId || c.uid;
                  const st = getCustomerStatusKey(c);
                  const openPay = Number(c.openPayments || 0);
                  const isConf = !!(c.accountStatusConflict || st === "unmigrated");
                  return `
                    <tr class="${c.isBlocked ? "is-blocked-row" : ""}${isConf ? " is-conflict-row" : ""}">
                      <td>${dualPhotoHtml(c)}</td>
                      <td>
                        <div class="um-user-name">${esc(getFullName(c))}</div>
                        <div class="um-user-sub">${esc(c.profileName || c.view_username || c.save_username)} · Login-ID: <code>${esc(c.save_username || c.view_username)}</code> · <span class="um-uid-chip">${esc(c.uid)}</span></div>
                      </td>
                      <td>
                        <div class="um-badge-stack">
                          <span class="um-status-pill is-${st}">${esc(getCustomerStatusLabel(st))}</span>
                          ${isConf ? `<span class="um-status-pill is-conflict" title="${esc(c.accountStatusConflictReason || "Konflikt prüfen")}">⚠ Konflikt</span>` : ""}
                          ${c.isBlocked ? `<span class="um-status-pill is-blocked">Gesperrt</span>` : ""}
                        </div>
                      </td>
                      <td>
                        <div class="um-cell-strong">${esc(c.favStudio || c.favoriteStudio || "—")}</div>
                        <div class="um-cell-sub">${esc(c.membershipTier || c.contract || "Kein Vertrag")}${openPay > 0 ? ` · <span class="um-open-pay">Offen: ${formatEuro(openPay)}</span>` : ""}</div>
                      </td>
                      <td>
                        <div class="um-cell-strong">${esc(c.email || "—")}</div>
                        <div class="um-cell-sub">${esc(c.phoneMobile || c.phoneLandline || "Kein Telefon")}</div>
                      </td>
                      <td>
                        <div class="um-cell-sub">${esc(c.memberSince || "—")}</div>
                      </td>
                      <td class="um-col-actions" style="text-align:left;">
                        <div class="um-row-actions" style="justify-content:flex-start;">
                          <button type="button" class="um-act-btn" data-um-cedit="${esc(id)}" title="Bearbeiten">✎ Bearbeiten</button>
                          <button type="button" class="um-act-btn ${c.isBlocked ? "is-ok" : "is-warn"}" data-um-cblock="${esc(id)}" title="${c.isBlocked ? "Entsperren" : "Sperren"}">${c.isBlocked ? "🔓" : "🔒"}</button>
                          <button type="button" class="um-act-btn is-danger" data-um-cdel="${esc(id)}" title="Kunde löschen">🗑</button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          ` : `
            <div class="um-empty-state">
              <p><strong>Keine Kunden gefunden</strong></p>
              <p>Passe Filter oder Suchbegriff an oder lege einen neuen Kunden an.</p>
            </div>
          `}
        </div>
      </div>
    `;

    // Spaltenbreiten: ziehen + merken
    (() => {
      const table = document.getElementById("umCustomerTable");
      if (!table) return;
      try {
        const saved = JSON.parse(localStorage.getItem("fk_um_col_widths") || "{}");
        table.querySelectorAll("col[data-um-col]").forEach(col => {
          const w = saved[col.getAttribute("data-um-col")];
          if (w) col.style.width = w + "px";
        });
      } catch (_) {}
      table.querySelectorAll("[data-um-resize]").forEach(handle => {
        handle.addEventListener("mousedown", ev => {
          ev.preventDefault();
          const key = handle.getAttribute("data-um-resize");
          const col = table.querySelector(`col[data-um-col="${key}"]`);
          if (!col) return;
          const startX = ev.clientX;
          const startW = col.getBoundingClientRect().width;
          const MIN_W = { fotos: 112, name: 170, status: 130, studio: 140, kontakt: 160, seit: 95, verwalten: 190 };
          const move = e2 => { col.style.width = Math.max(MIN_W[key] || 90, startW + (e2.clientX - startX)) + "px"; };
          const up = () => {
            document.removeEventListener("mousemove", move);
            document.removeEventListener("mouseup", up);
            try {
              const saved = JSON.parse(localStorage.getItem("fk_um_col_widths") || "{}");
              saved[key] = Math.round(col.getBoundingClientRect().width);
              localStorage.setItem("fk_um_col_widths", JSON.stringify(saved));
            } catch (_) {}
          };
          document.addEventListener("mousemove", move);
          document.addEventListener("mouseup", up);
        });
      });
    })();
    document.getElementById("umCustRefreshBtn")?.addEventListener("click", async () => {
      await refreshFromCloud(ctx, false);
      await runAccountStatusMigration(ctx, true);
    });
    document.getElementById("umRetryMigBtn")?.addEventListener("click", () => runAccountStatusMigration(ctx, false));
    document.getElementById("umNewCustomerBtn")?.addEventListener("click", () => openCustomerModal(null, ctx));

    container.querySelectorAll("[data-um-confirm-conflict]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-um-confirm-conflict");
        const confirmSt = btn.getAttribute("data-um-confirm-status") || "prospect";
        const found = state.customers.find(x => (x.docId || x.uid) === id);
        if (!found) return;
        try {
          if (isCloudReady() && typeof global.FKCloud.resolveAccountStatusConflict === "function") {
            const res = await global.FKCloud.resolveAccountStatusConflict(found, confirmSt);
            if (res && res.user) {
              const idx = state.customers.findIndex(x => (x.docId || x.uid) === id);
              if (idx >= 0) state.customers[idx] = res.user;
            }
          } else {
            Object.assign(found, {
              accountStatus: confirmSt,
              accountStatusUpdatedAt: Date.now(),
              accountStatusUpdatedBy: "webtool_admin",
              accountStatusConflict: false,
              accountStatusConflictReason: "",
              needsAccountStatusMigration: false,
              isMember: confirmSt === "member",
              isGuest: confirmSt === "guest",
              userLabel: confirmSt === "member" ? "First_Level User" : (confirmSt === "guest" ? "Gast" : "Second_Stage User")
            });
          }
          saveLocalCache();
          drawCustomers(container, ctx);
          showToast(`✓ Status „${getCustomerStatusLabel(confirmSt)}“ für „${found.profileName || found.view_username}“ bestätigt.`);
        } catch (err) {
          showToast("Fehler beim Bestätigen: " + (err.message || err), true);
        }
      });
    });

    container.querySelectorAll("[data-um-cfilter]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.custFilter = btn.getAttribute("data-um-cfilter") || "all";
        drawCustomers(container, ctx);
      });
    });

    document.getElementById("umCustStudioSel")?.addEventListener("change", e => {
      state.custStudio = e.target.value || "all";
      drawCustomers(container, ctx);
    });

    const searchInp = document.getElementById("umCustSearchInput");
    if (searchInp) {
      searchInp.addEventListener("input", e => {
        state.custSearch = e.target.value;
        const pos = e.target.selectionStart;
        drawCustomers(container, ctx);
        const re = document.getElementById("umCustSearchInput");
        if (re) { re.focus(); try { re.setSelectionRange(pos, pos); } catch (_) {} }
      });
    }

    container.querySelectorAll("[data-um-cedit]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-um-cedit");
        const found = state.customers.find(x => (x.docId || x.uid) === id);
        if (found) openCustomerModal(found, ctx);
      });
    });

    container.querySelectorAll("[data-um-cblock]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-um-cblock");
        const found = state.customers.find(x => (x.docId || x.uid) === id);
        if (!found) return;
        const nextBlocked = !found.isBlocked;
        try {
          if (isCloudReady() && typeof global.FKCloud.updateCustomerUserAdmin === "function") {
            const res = await global.FKCloud.updateCustomerUserAdmin(found, { isBlocked: nextBlocked });
            if (res && res.user) {
              const idx = state.customers.findIndex(x => (x.docId || x.uid) === id);
              if (idx >= 0) state.customers[idx] = res.user;
            }
          } else {
            found.isBlocked = nextBlocked;
          }
          saveLocalCache();
          drawCustomers(container, ctx);
          showToast(nextBlocked ? `🔒 Kunde „${found.view_username}“ gesperrt.` : `🔓 Kunde „${found.view_username}“ wieder entsperrt.`);
        } catch (err) {
          showToast("Fehler beim Sperren: " + (err.message || err), true);
        }
      });
    });

    container.querySelectorAll("[data-um-cdel]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-um-cdel");
        const found = state.customers.find(x => (x.docId || x.uid) === id);
        if (!found) return;
        if (!confirm(`Kundenkonto „${getFullName(found)} (@${found.view_username})“ wirklich dauerhaft aus der Cloud löschen?`)) return;
        try {
          if (isCloudReady() && typeof global.FKCloud.deleteUserAccount === "function") {
            await global.FKCloud.deleteUserAccount(found);
          }
          state.customers = state.customers.filter(x => (x.docId || x.uid) !== id);
          saveLocalCache();
          drawCustomers(container, ctx);
          showToast(`✓ Kunde „${found.view_username}“ dauerhaft gelöscht.`);
        } catch (err) {
          showToast("Fehler beim Löschen: " + (err.message || err), true);
        }
      });
    });
  }

  // =========================================================================
  // 3. INTERN VERWALTEN (Mitarbeiter & Admins im WebTool)
  // =========================================================================
  function drawInternal(container, ctx) {
    const s = getStats();
    const q = state.intSearch.trim().toLowerCase();
    const cu = ctx && ctx.currentUser;
    const myId = cu ? (cu.docId || cu.uid) : "";

    const filtered = state.internals.filter(a => {
      const isAdm = a.role !== "staff";
      if (state.intFilter === "admin" && !isAdm) return false;
      if (state.intFilter === "staff" && isAdm) return false;
      if (state.intFilter === "verified" && !a.verified) return false;
      if (state.intFilter === "blocked" && !a.isBlocked) return false;
      if (state.intFilter.startsWith("cat:") && !(Array.isArray(a.categories) && a.categories.includes(state.intFilter.slice(4)))) return false;
      if (q) {
        const hay = [
          a.view_username, a.save_username, a.firstName, a.lastName,
          a.email, a.phone, a.staffTitle, a.studio, a.uid
        ].filter(Boolean).join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const activeAdminCount = state.internals.filter(a => a.role !== "staff" && !a.isBlocked).length;

    container.innerHTML = `
      <div class="webseite-view um-view">
        <div class="ac-hero-head">
          <div>
            <h2>Intern verwalten (Mitarbeiter &amp; Admins)</h2>
            <p class="webseite-subtitle">WebTool-Zugänge &amp; Rollen (Firestore-Collection: <code>webtool_admins</code>). Sauber getrennt von Kunden-Konten (WebApp / Android).</p>
          </div>
          <div class="ac-head-actions">
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="umIntRefreshBtn">↻ Aktualisieren</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="umCentralBtn">Zentrale Steckbriefe bearbeiten</button>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="umNewInternalBtn">+ Interne Nutzer anlegen</button>
          </div>
        </div>

        ${ctx && ctx.currentUser && ctx.currentUser.role !== "staff" ? `
        <div id="umCentralSection" style="display:none;border:1px solid #d1d5db;border-radius:12px;padding:14px;margin:12px 0;">
          <strong>Zentrale Profile (nur Admins)</strong>
          <p style="opacity:.75;margin:4px 0 10px;">Community-Foto und Biografie der zentralen Kategorie-Profile, zum Beispiel Kundenservice. Kein Studiofoto. Gesteuert wird zentral hier im WebTool, nicht ueber die Apps.</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;">
            ${STAFF_CATEGORIES.map(cat => `<button type="button" class="bs-chip-btn" data-um-central="${cat.key}">✎ ${esc(cat.label)}-Profil</button>`).join("")}
            <button type="button" class="bs-chip-btn" data-um-central="admin">✎ Admin-Profil</button>
          </div>
          <div id="umCentralEditor" style="margin-top:12px;"></div>
        </div>` : ""}
        <div id="umNewCatSection" style="display:none;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0;">
          <strong>Internen Nutzer anlegen als:</strong>
          ${STAFF_CATEGORIES.map(cat => `<button type="button" class="bs-chip-btn" data-um-new-cat="${cat.key}">+ ${esc(cat.label)}</button>`).join("")}
          <button type="button" class="bs-chip-btn" data-um-new-cat="admin">+ Admin</button>
        </div>
        <div class="um-toolbar">
          <div class="um-filter-pills" role="tablist" aria-label="Intern-Filter">
            <button type="button" class="um-filter-pill${state.intFilter === "all" ? " active" : ""}" data-um-ifilter="all">Alle Intern (${s.internalsTotal})</button>
            <button type="button" class="um-filter-pill${state.intFilter === "admin" ? " active" : ""}" data-um-ifilter="admin">Admins (${s.admins})</button>
            <button type="button" class="um-filter-pill${state.intFilter === "staff" ? " active" : ""}" data-um-ifilter="staff">Mitarbeiter (${s.staff})</button>
            <button type="button" class="um-filter-pill${state.intFilter === "verified" ? " active" : ""}" data-um-ifilter="verified">Verifiziert (${s.verified})</button>
            <button type="button" class="um-filter-pill${state.intFilter === "blocked" ? " active" : ""}" data-um-ifilter="blocked">Gesperrt (${s.intBlocked})</button>
            ${STAFF_CATEGORIES.map(cat => `<button type="button" class="um-filter-pill${state.intFilter === "cat:" + cat.key ? " active" : ""}" data-um-ifilter="cat:${cat.key}">${esc(cat.label)} (${state.internals.filter(x => Array.isArray(x.categories) && x.categories.includes(cat.key)).length})</button>`).join("")}
          </div>
          <div class="um-search-group">
            <input type="search" id="umIntSearchInput" class="um-search-input" placeholder="Suchen: Name, @User, Position, E-Mail, Studio…" value="${esc(state.intSearch)}">
          </div>
        </div>

        <div class="um-table-wrap">
          ${filtered.length ? `
            <table class="um-table" id="umInternalTable" style="table-layout:fixed;width:100%;border-collapse:collapse;"><style>#umInternalTable th,#umInternalTable td{border-right:1px solid #d1d5db;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}#umInternalTable th:last-child,#umInternalTable td:last-child{border-right:none;}#umInternalTable thead th{border-bottom:2px solid #9ca3af;}</style>
              <colgroup>
                <col data-um-icol="name" style="width:300px;">
                <col data-um-icol="rolle" style="width:160px;">
                <col data-um-icol="rechte" style="width:240px;">
                <col data-um-icol="kontakt" style="width:220px;">
                <col data-um-icol="login" style="width:140px;">
                <col data-um-icol="verwalten" style="width:210px;">
              </colgroup>
              <thead>
                <tr>
                  <th style="position:relative;">Mitarbeiter / Admin<span data-um-iresize="name" title="Spalte ziehen" style="position:absolute;right:0;top:0;width:8px;height:100%;cursor:col-resize;background:linear-gradient(to right,transparent 3px,#9ca3af 3px,#9ca3af 5px,transparent 5px);"></span></th>
                  <th style="position:relative;">Rolle &amp; Status<span data-um-iresize="rolle" title="Spalte ziehen" style="position:absolute;right:0;top:0;width:8px;height:100%;cursor:col-resize;background:linear-gradient(to right,transparent 3px,#9ca3af 3px,#9ca3af 5px,transparent 5px);"></span></th>
                  <th style="position:relative;">Berechtigungen &amp; Studio<span data-um-iresize="rechte" title="Spalte ziehen" style="position:absolute;right:0;top:0;width:8px;height:100%;cursor:col-resize;background:linear-gradient(to right,transparent 3px,#9ca3af 3px,#9ca3af 5px,transparent 5px);"></span></th>
                  <th style="position:relative;">Kontakt<span data-um-iresize="kontakt" title="Spalte ziehen" style="position:absolute;right:0;top:0;width:8px;height:100%;cursor:col-resize;background:linear-gradient(to right,transparent 3px,#9ca3af 3px,#9ca3af 5px,transparent 5px);"></span></th>
                  <th style="position:relative;">Letzter Login<span data-um-iresize="login" title="Spalte ziehen" style="position:absolute;right:0;top:0;width:8px;height:100%;cursor:col-resize;background:linear-gradient(to right,transparent 3px,#9ca3af 3px,#9ca3af 5px,transparent 5px);"></span></th>
                  <th class="um-col-actions" style="text-align:left;">Verwalten</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.map(a => {
                  const id = a.docId || a.uid;
                  const isAdm = a.role !== "staff";
                  const isSelf = !!(myId && (id === myId || a.uid === myId));
                  const isProtected = isSelf || (isAdm && !a.isBlocked && activeAdminCount <= 1);
                  const perms = a.permissions || {};
                  const activePermLabels = PERMISSION_DEFS.filter(p => isAdm || perms[p.key]).map(p => p.short || p.label);
                  return `
                    <tr class="${a.isBlocked ? "is-blocked-row" : ""}">
                      <td>
                        <div class="um-user-cell">
                          <span class="um-avatar is-int">${esc(getInitials(a))}</span>
                          <div>
                            <div class="um-user-name">${esc(getFullName(a))}${isSelf ? ` <span class="um-self-pill">Du</span>` : ""}</div>
                            <div class="um-user-sub">${esc(a.profileName || a.view_username)} · Login-ID: <code>${esc(a.save_username || a.view_username)}</code> · ${esc(a.staffTitle || (isAdm ? "Administrator" : "Mitarbeiter"))}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div class="um-badge-stack">
                          <span class="um-status-pill ${isAdm ? "is-admin" : "is-staff"}">${isAdm ? "Admin" : "Mitarbeiter"}</span>
                          <span class="um-status-pill ${a.verified ? "is-member" : "is-guest"}">${a.verified ? "Verifiziert ✓" : "Prüfung offen"}</span>
                          ${a.isBlocked ? `<span class="um-status-pill is-blocked">Gesperrt</span>` : ""}
                        </div>
                      </td>
                      <td>
                        <div class="um-cell-strong">${esc(a.studio || "Alle Studios")}</div>
                        <div class="um-perm-chips">
                          ${isAdm
                            ? `<span class="um-perm-chip is-all">Vollzugriff (Alle Bereiche)</span>`
                            : (activePermLabels.length
                                ? activePermLabels.map(l => `<span class="um-perm-chip">${esc(l)}</span>`).join("")
                                : `<span class="um-perm-chip">Keine Bereiche</span>`)}
                        </div>
                      </td>
                      <td>
                        <div class="um-cell-strong">${esc(a.email || "—")}</div>
                        <div class="um-cell-sub">${esc(a.phone || "Kein Telefon")}</div>
                      </td>
                      <td>
                        <div class="um-cell-sub">${formatTs(a.lastLoginAt || a.createdAt)}</div>
                      </td>
                      <td class="um-col-actions" style="text-align:left;">
                        <div class="um-row-actions" style="justify-content:flex-start;">
                          <button type="button" class="um-act-btn" data-um-iedit="${esc(id)}" title="Bearbeiten">✎ Bearbeiten</button>
                          <button type="button" class="um-act-btn ${a.isBlocked ? "is-ok" : "is-warn"}" data-um-iblock="${esc(id)}" ${isProtected && !a.isBlocked ? "disabled title='Eigenes Konto oder letzter aktiver Admin geschützt'" : `title="${a.isBlocked ? "Entsperren" : "Sperren"}"`}>${a.isBlocked ? "🔓" : "🔒"}</button>
                          <button type="button" class="um-act-btn is-danger" data-um-idel="${esc(id)}" ${isProtected ? "disabled title='Eigenes Konto oder letzter aktiver Admin kann nicht gelöscht werden'" : "title='Internes Konto löschen'"}>🗑</button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join("")}
              </tbody>
            </table>
          ` : `
            <div class="um-empty-state">
              <p><strong>Keine internen Konten gefunden</strong></p>
              <p>Lege einen Mitarbeiter oder Admin für das WebTool an.</p>
            </div>
          `}
        </div>
      </div>
    `;

    document.getElementById("umIntRefreshBtn")?.addEventListener("click", () => refreshFromCloud(ctx, false));
    (() => {
      const table = document.getElementById("umInternalTable");
      if (!table) return;
      try {
        const saved = JSON.parse(localStorage.getItem("fk_um_icol_widths") || "{}");
        table.querySelectorAll("col[data-um-icol]").forEach(col => {
          const w = saved[col.getAttribute("data-um-icol")];
          if (w) col.style.width = w + "px";
        });
      } catch (_) {}
      const MIN_W = { name: 200, rolle: 130, rechte: 170, kontakt: 160, login: 110, verwalten: 190 };
      table.querySelectorAll("[data-um-iresize]").forEach(handle => {
        handle.addEventListener("mousedown", ev => {
          ev.preventDefault();
          const key = handle.getAttribute("data-um-iresize");
          const col = table.querySelector(`col[data-um-icol="${key}"]`);
          if (!col) return;
          const startX = ev.clientX;
          const startW = col.getBoundingClientRect().width;
          const move = e2 => { col.style.width = Math.max(MIN_W[key] || 90, startW + (e2.clientX - startX)) + "px"; };
          const up = () => {
            document.removeEventListener("mousemove", move);
            document.removeEventListener("mouseup", up);
            try {
              const saved = JSON.parse(localStorage.getItem("fk_um_icol_widths") || "{}");
              saved[key] = Math.round(col.getBoundingClientRect().width);
              localStorage.setItem("fk_um_icol_widths", JSON.stringify(saved));
            } catch (_) {}
          };
          document.addEventListener("mousemove", move);
          document.addEventListener("mouseup", up);
        });
      });
    })();
    const showSectionPopup = (sectionId, title) => {
      const section = document.getElementById(sectionId);
      if (!section) return;
      const bd = document.createElement("div");
      bd.className = "um-modal-backdrop";
      bd.innerHTML = `<div class="um-modal-sheet" role="dialog" aria-modal="true" style="width:min(920px,94vw);height:min(88vh,940px);overflow-y:auto;">
        <div class="um-modal-head"><div><h3>${esc(title)}</h3></div>
        <button type="button" class="um-modal-close" aria-label="Schließen">✕</button></div>
        <div class="um-modal-form" id="umSectionPopupBody"></div></div>`;
      document.body.appendChild(bd);
      const body = bd.querySelector("#umSectionPopupBody");
      const placeholder = document.createComment("section-home");
      section.parentNode.insertBefore(placeholder, section);
      section.style.display = sectionId === "umNewCatSection" ? "flex" : "block";
      body.appendChild(section);
      const closePopup = () => {
        section.style.display = "none";
        placeholder.parentNode.insertBefore(section, placeholder);
        placeholder.remove();
        bd.remove();
      };
      bd.querySelector(".um-modal-close").addEventListener("click", closePopup);
      bd.addEventListener("click", e => { if (e.target === bd) closePopup(); });
      section.querySelectorAll("[data-um-new-cat]").forEach(b => b.addEventListener("click", closePopup));
    };
    document.getElementById("umNewInternalBtn")?.addEventListener("click", () => showSectionPopup("umNewCatSection", "Interne Nutzer anlegen"));
    document.getElementById("umCentralBtn")?.addEventListener("click", () => showSectionPopup("umCentralSection", "Zentrale Steckbriefe bearbeiten"));
    container.querySelectorAll("[data-um-central]").forEach(btn => {
      btn.addEventListener("click", async () => {
        // Ausgewaehlte Kategorie rot umrahmen, andere nicht
        container.querySelectorAll("[data-um-central]").forEach(b => {
          b.style.outline = b === btn ? "2px solid #dc2626" : "";
          b.style.outlineOffset = b === btn ? "2px" : "";
        });
        // Nicht gespeicherte Eingaben werden verworfen + Warnung
        const prevName = document.getElementById("umCentralName");
        if (prevName && prevName.dataset.dirty === "1") {
          const warn = document.createElement("div");
          warn.textContent = "⚠ Nicht gespeicherte Änderungen wurden verworfen.";
          warn.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#b45309;color:#fff;padding:10px 16px;border-radius:10px;z-index:9999;font-weight:600;";
          document.body.appendChild(warn);
          setTimeout(() => warn.remove(), 3500);
        }
        const key = btn.getAttribute("data-um-central");
        const cat = STAFF_CATEGORIES.find(c => c.key === key) || (key === "admin" ? { key: "admin", label: "Admin" } : null);
        // Kategorie ohne Nutzer: erst anlegen
        const hasUser = key === "admin"
          ? state.internals.some(x => x.role !== "staff")
          : state.internals.some(x => Array.isArray(x.categories) && x.categories.includes(key));
        if (!hasUser) {
          const box0 = document.getElementById("umCentralEditor");
          if (box0) box0.innerHTML = `<p style="padding:14px;border:1px dashed #9ca3af;border-radius:10px;">Bitte lege erst mindestens einen Nutzer für die Kategorie <strong>${esc(cat ? cat.label : key)}</strong> an. Danach kannst du hier den zentralen Steckbrief pflegen.</p>`;
          return;
        }
        const box = document.getElementById("umCentralEditor");
        if (!box || !cat) return;
        const prof = (global.FKCloud && global.FKCloud.getCentralProfile) ? await global.FKCloud.getCentralProfile(key) : null;
        box.innerHTML = `
          <div style="max-width:420px;margin:0 auto;border:1px solid #d1d5db;border-radius:16px;padding:20px;text-align:center;">
            <span style="text-align:center;display:inline-block;">
              <span id="umCentralAvatarSlot">${avatarHtml({ view_username: cat.label, profilePicUrl: (prof && prof.profilePicUrl) || "default", photoUpdatedAt: (prof && (prof.photoUpdatedAt || prof.updatedAt)) || 0 }, 110)}</span>
              <div style="font-size:9px;font-weight:700;background:#2563eb;color:#fff;border-radius:3px;padding:1px 4px;margin-top:2px;">COMMUNITY</div>
            </span>
            <div style="text-align:left;margin-top:14px;">
              <label><strong>Anzeigename</strong></label>
              <input type="text" id="umCentralName" value="${esc((prof && prof.view_username) || cat.label)}" style="width:100%;">
              <label style="display:block;margin-top:8px;"><strong>Biografie</strong></label>
              <textarea id="umCentralBio" rows="3" style="width:100%;">${esc((prof && prof.bio) || "")}</textarea>
              <label style="display:block;margin-top:8px;"><strong>Social Media-Nutzernamen (nur Name, ohne @)</strong></label>
              <input type="text" id="umCentralInsta" value="${esc(((prof && prof.instagram) || "").replace(/^@/, ""))}" placeholder="Instagram" style="width:100%;">
              <input type="text" id="umCentralTiktok" value="${esc(((prof && prof.tiktok) || "").replace(/^@/, ""))}" placeholder="TikTok" style="width:100%;margin-top:8px;">
              <input type="text" id="umCentralX" value="${esc(((prof && prof.xPlatform) || "").replace(/^@/, ""))}" placeholder="X" style="width:100%;margin-top:8px;">
              <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
                <button type="button" class="bs-chip-btn" id="umCentralPhotoBtn">Community-Foto hochladen</button>
                <input type="file" id="umCentralPhotoFile" accept="image/*" style="display:none;">
                <button type="button" class="onboarding-btn-primary wt-preview-btn" id="umCentralSaveBtn">Profil speichern</button>
                <span id="umCentralMsg" style="align-self:center;"></span>
              </div>
            </div>
          </div>`;
        resolveAvatarImages(box);
        ["umCentralName", "umCentralBio", "umCentralInsta", "umCentralTiktok", "umCentralX"].forEach(id => {
          document.getElementById(id)?.addEventListener("input", () => {
            const n = document.getElementById("umCentralName");
            if (n) n.dataset.dirty = "1";
          });
        });
        const fileInp = document.getElementById("umCentralPhotoFile");
        document.getElementById("umCentralPhotoBtn")?.addEventListener("click", () => fileInp && fileInp.click());
        fileInp?.addEventListener("change", async () => {
          const file = fileInp.files && fileInp.files[0];
          if (!file || !global.FKCloud) return;
          if (file.type === "image/gif" || /\.gif$/i.test(file.name || "")) {
            const msg = document.getElementById("umCentralMsg");
            if (msg) msg.textContent = "⚠ GIFs sind hier nicht erlaubt, nur Bilder.";
            fileInp.value = "";
            return;
          }
          const url = await global.FKCloud.uploadCentralPhoto(key, file);
          const msg = document.getElementById("umCentralMsg");
          if (msg) msg.textContent = url ? "✓ Foto gespeichert" : "Foto-Upload fehlgeschlagen";
          if (url) {
            const now = Date.now();
            const slot = document.getElementById("umCentralAvatarSlot");
            if (slot) {
              slot.innerHTML = avatarHtml({ view_username: cat.label, profilePicUrl: url, photoUpdatedAt: now }, 110);
            } else {
              const bustUrl = url + (url.includes("?") ? "&v=" : "?v=") + now;
              box.querySelectorAll("img").forEach(img => { img.src = bustUrl; img.style.display = "block"; });
            }
            state.internals.forEach(item => {
              if (Array.isArray(item.categories) && item.categories.includes(key)) {
                item.profilePicUrl = url;
                item.photoUpdatedAt = now;
              }
            });
          }
        });
        document.getElementById("umCentralSaveBtn")?.addEventListener("click", async () => {
          if (!global.FKCloud) return;
          const name = document.getElementById("umCentralName").value.trim() || cat.label;
          await global.FKCloud.saveCentralProfile(key, {
            uid: key, view_username: name, profileName: name,
            save_username: key, firstName: name, lastName: "",
            bio: document.getElementById("umCentralBio").value.trim(),
            instagram: document.getElementById("umCentralInsta").value.trim().replace(/^@/, ""),
            tiktok: document.getElementById("umCentralTiktok").value.trim().replace(/^@/, ""),
            xPlatform: document.getElementById("umCentralX").value.trim().replace(/^@/, "")
          });
          const msg = document.getElementById("umCentralMsg");
          if (msg) msg.textContent = "✓ Gespeichert";
          const n = document.getElementById("umCentralName");
          if (n) n.dataset.dirty = "";
        });
      });
    });
    container.querySelectorAll("[data-um-new-cat]").forEach(btn => {
      btn.addEventListener("click", () => openInternalModal(null, ctx, btn.getAttribute("data-um-new-cat")));
    });

    container.querySelectorAll("[data-um-ifilter]").forEach(btn => {
      btn.addEventListener("click", () => {
        state.intFilter = btn.getAttribute("data-um-ifilter") || "all";
        drawInternal(container, ctx);
      });
    });

    const searchInp = document.getElementById("umIntSearchInput");
    if (searchInp) {
      searchInp.addEventListener("input", e => {
        state.intSearch = e.target.value;
        const pos = e.target.selectionStart;
        drawInternal(container, ctx);
        const re = document.getElementById("umIntSearchInput");
        if (re) { re.focus(); try { re.setSelectionRange(pos, pos); } catch (_) {} }
      });
    }

    container.querySelectorAll("[data-um-iedit]").forEach(btn => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-um-iedit");
        const found = state.internals.find(x => (x.docId || x.uid) === id);
        if (found) openInternalModal(found, ctx);
      });
    });

    container.querySelectorAll("[data-um-iblock]").forEach(btn => {
      btn.addEventListener("click", async () => {
        if (btn.disabled) return;
        const id = btn.getAttribute("data-um-iblock");
        const found = state.internals.find(x => (x.docId || x.uid) === id);
        if (!found) return;
        const nextBlocked = !found.isBlocked;
        try {
          if (isCloudReady() && typeof global.FKCloud.setWebToolAdminBlocked === "function" && found.docId) {
            await global.FKCloud.setWebToolAdminBlocked(found.docId, nextBlocked);
          }
          found.isBlocked = nextBlocked;
          saveLocalCache();
          drawInternal(container, ctx);
          showToast(nextBlocked ? `🔒 Zugang „${found.view_username}“ gesperrt.` : `🔓 Zugang „${found.view_username}“ entsperrt.`);
        } catch (err) {
          showToast("Fehler beim Sperren: " + (err.message || err), true);
        }
      });
    });

    container.querySelectorAll("[data-um-idel]").forEach(btn => {
      btn.addEventListener("click", async () => {
        if (btn.disabled) return;
        const id = btn.getAttribute("data-um-idel");
        const found = state.internals.find(x => (x.docId || x.uid) === id);
        if (!found) return;
        if (!confirm(`Internes Konto „${getFullName(found)} (@${found.view_username})“ wirklich dauerhaft löschen?`)) return;
        try {
          if (isCloudReady() && typeof global.FKCloud.deleteWebToolAdmin === "function" && found.docId) {
            await global.FKCloud.deleteWebToolAdmin(found.docId);
          }
          state.internals = state.internals.filter(x => (x.docId || x.uid) !== id);
          saveLocalCache();
          drawInternal(container, ctx);
          showToast(`✓ Internes Konto „${found.view_username}“ gelöscht.`);
        } catch (err) {
          showToast("Fehler beim Löschen: " + (err.message || err), true);
        }
      });
    });
  }

  // =========================================================================
  // 4. MODAL: KUNDE ANLEGEN / BEARBEITEN
  // =========================================================================
  // Verlauf wie im Browser: Zurueck/Vor durch angeklickte Kundenkarten
  const modalHistory = { stack: [], index: -1 };
  function passwordProblems(pw) {
    const problems = [];
    if (!pw || pw.length < 6) problems.push("mindestens 6 Zeichen");
    if (!/[A-Z]/.test(pw || "")) problems.push("ein Großbuchstabe");
    if (!/[a-z]/.test(pw || "")) problems.push("ein Kleinbuchstabe");
    if (!(/\d/.test(pw || "") || /[^A-Za-z0-9]/.test(pw || ""))) problems.push("eine Zahl oder ein Sonderzeichen");
    return problems;
  }
  function passwordChecklistHtml(idPrefix) {
    return `<div id="${idPrefix}PwCheck" style="font-size:13px;margin-top:6px;line-height:1.6;">
      <div data-pw-rule="len">○ mindestens 6 Zeichen</div>
      <div data-pw-rule="upper">○ ein Großbuchstabe</div>
      <div data-pw-rule="lower">○ ein Kleinbuchstabe</div>
      <div data-pw-rule="numspec">○ eine Zahl oder ein Sonderzeichen</div>
      <div data-pw-rule="match">○ beide Passwörter identisch</div>
    </div>`;
  }
  function bindPasswordChecklist(pwId, pw2Id, checkId) {
    const pw = document.getElementById(pwId), pw2 = document.getElementById(pw2Id), box = document.getElementById(checkId);
    if (!pw || !box) return;
    const upd = () => {
      const v = pw.value || "", v2 = pw2 ? (pw2.value || "") : "";
      const rules = {
        len: v.length >= 6, upper: /[A-Z]/.test(v), lower: /[a-z]/.test(v),
        numspec: /\d/.test(v) || /[^A-Za-z0-9]/.test(v),
        match: !!v && v === v2
      };
      box.querySelectorAll("[data-pw-rule]").forEach(el => {
        const ok = rules[el.getAttribute("data-pw-rule")];
        el.textContent = (ok ? "✓ " : "○ ") + el.textContent.slice(2);
        el.style.color = ok ? "#16a34a" : "#6b7280";
        el.style.fontWeight = ok ? "700" : "400";
      });
    };
    pw.addEventListener("input", upd);
    if (pw2) pw2.addEventListener("input", upd);
    upd();
  }
  function openCustomerModal(existing, ctx, navMode) {
    if (existing && navMode !== "back" && navMode !== "forward") {
      const id = existing.docId || existing.uid;
      if (!modalHistory.stack[modalHistory.index] || modalHistory.stack[modalHistory.index].id !== id) {
        modalHistory.stack = modalHistory.stack.slice(0, modalHistory.index + 1);
        modalHistory.stack.push({ id, user: existing });
        modalHistory.index = modalHistory.stack.length - 1;
      }
    }
    document.getElementById("umModalBackdrop")?.remove();
    const isEdit = !!existing;
    const c = existing || {};
    const rawStatusKey = isEdit ? getCustomerStatusKey(c) : "member";
    const curStatus = (rawStatusKey === "member" || rawStatusKey === "prospect" || rawStatusKey === "guest" || rawStatusKey === "former_member") ? rawStatusKey : "prospect";
    const studios = getKnownStudios(ctx);
    const contracts = getKnownContracts(ctx);
    const curStudio = c.favStudio || c.favoriteStudio || studios[0] || "Bergheim";
    const curTier = c.membershipTier || (curStatus === "member" ? (c.contract || "") : "");
    const statusAuditHint = isEdit && c.accountStatusUpdatedBy
      ? `Status zuletzt gesetzt: ${formatTs(c.accountStatusUpdatedAt)} (${c.accountStatusUpdatedBy})`
      : "";

    const friendIdSet = new Set(Array.isArray(c.friendIds) ? c.friendIds : []);
    state.customers.forEach(x => {
      if (Array.isArray(x.friendIds) && (x.friendIds.includes(c.uid) || x.friendIds.includes(c.docId))) {
        friendIdSet.add(x.uid || x.docId);
      }
    });
    const friendList = Array.from(friendIdSet).map(fid => {
      const f = state.customers.find(x => x.uid === fid || x.docId === fid);
      const since = (c.friendSince && (c.friendSince[fid] || c.friendSince[f && f.uid])) || 0;
      return { id: fid, user: f || null, since: Number(since || 0) };
    });
    const groupIds = Array.isArray(c.groupIds) ? c.groupIds : [];
    const planCount = (c.ownTrainingPlans || []).length + (c.savedTrainingPlans || []).length + (c.subscribedTrainingPlans || []).length;

    const backdrop = document.createElement("div");
    backdrop.id = "umModalBackdrop";
    backdrop.className = "um-modal-backdrop";
    backdrop.innerHTML = `
      <div class="um-modal-sheet" role="dialog" aria-modal="true" aria-label="${isEdit ? "Kunde bearbeiten" : "Neuen Kunden anlegen"}" style="width:min(920px,94vw);height:min(88vh,940px);max-height:88vh;overflow-y:auto;">
        <div class="um-modal-head">
          <div style="display:flex;align-items:center;gap:14px;flex:1;">
            ${isEdit ? `<div style="text-align:center;">
              <span data-um-photo="${esc(c.profilePicUrl || "")}" data-um-photo-label="Community" title="Groß anzeigen" style="cursor:pointer;display:inline-block;">${avatarHtml(c, 56)}</span>
              <div style="font-size:10px;font-weight:700;letter-spacing:.04em;background:#2563eb;color:#fff;border-radius:4px;padding:1px 4px;margin-top:2px;">COMMUNITY</div>
            </div>
            ${curStatus === "member" ? `<div style="text-align:center;">
              <span id="umInternalPhotoHead" data-um-photo="${esc(c.internalPhotoUrl || "")}" data-um-photo-label="Studio intern" title="Groß anzeigen" style="cursor:pointer;display:inline-block;">${c.internalPhotoUrl
                ? `<img data-um-avatar="${esc(c.internalPhotoUrl)}" alt="" style="width:56px;height:56px;border-radius:50%;object-fit:cover;display:block;background:#e5e7eb;">`
                : `<span class="um-avatar is-cust" style="width:56px;height:56px;opacity:.45;">${esc(getInitials(c))}</span>`}</span>
              <div style="font-size:10px;font-weight:700;letter-spacing:.04em;background:#b45309;color:#fff;border-radius:4px;padding:1px 4px;margin-top:2px;">STUDIO INTERN</div>
            </div>` : ""}` : ""}
            <div style="flex:1;text-align:center;">
            <h3>${isEdit ? `Verwalten von ${esc(getFullName(c))}` : "Neuen Kunden anlegen"}</h3>
            <small>${isEdit ? `UID: ${esc(c.uid)} · Firestore: users` : "Wird direkt in Firebase Firestore (users) gespeichert"}</small>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;">
            <div style="display:flex;gap:6px;">
              <button type="button" id="umModalBackBtn" title="Zurück zur vorherigen Person" ${modalHistory.index > 0 ? "" : "disabled"}
                style="width:36px;height:32px;border-radius:8px;border:1px solid rgba(0,0,0,.15);cursor:${modalHistory.index > 0 ? "pointer" : "default"};opacity:${modalHistory.index > 0 ? "1" : ".35"};background:${modalHistory.index > 0 ? "#fff" : "#9ca3af"};color:${modalHistory.index > 0 ? "#111" : "#374151"};">←</button>
              <button type="button" id="umModalForwardBtn" title="Vor zur nächsten Person" ${modalHistory.index < modalHistory.stack.length - 1 ? "" : "disabled"}
                style="width:36px;height:32px;border-radius:8px;border:1px solid rgba(0,0,0,.15);cursor:${modalHistory.index < modalHistory.stack.length - 1 ? "pointer" : "default"};opacity:${modalHistory.index < modalHistory.stack.length - 1 ? "1" : ".35"};background:${modalHistory.index < modalHistory.stack.length - 1 ? "#fff" : "#9ca3af"};color:${modalHistory.index < modalHistory.stack.length - 1 ? "#111" : "#374151"};">→</button>
            </div>
            <button type="button" class="um-modal-close" id="umModalCloseBtn" aria-label="Schließen">✕</button>
          </div>
        </div>

        ${isEdit ? `
        <div class="um-filter-pills" role="tablist" aria-label="Kundenbereiche" style="margin:10px 0;">
          <button type="button" class="um-filter-pill active" data-um-tab="stammdaten">Stammdaten</button>
          <button type="button" class="um-filter-pill" data-um-tab="community">Community</button>
          <button type="button" class="um-filter-pill" data-um-tab="training">Training</button>
          <button type="button" class="um-filter-pill" data-um-tab="crownbot">CrownBot</button>
        </div>` : ""}
        <div data-um-panel="stammdaten">
        <form class="um-modal-form" id="umCustomerForm">
          <div class="um-form-section">Status &amp; Zugangsdaten</div>
          ${isEdit && c.accountStatusConflict ? `
            <div class="um-form-error" style="display:block;">
              ⚠ Status-Konflikt: ${esc(c.accountStatusConflictReason || "Bitte Status prüfen")} — beim Speichern wird der Konflikt als geprüft entfernt (updatedBy: webtool_admin).
            </div>
          ` : ""}
          <div class="um-grid-2">
            <div class="wb-field">
              <label>Kundenstatus (accountStatus) *</label>
              <select id="umCustStatus">
                <option value="member" ${curStatus === "member" ? "selected" : ""}>Mitglied (member)</option>
                <option value="prospect" ${curStatus === "prospect" ? "selected" : ""}>Interessent (prospect)</option>
                <option value="guest" ${curStatus === "guest" ? "selected" : ""}>Gast (guest)</option>
                <option value="former_member" ${curStatus === "former_member" ? "selected" : ""} ${(curStatus === "member" || curStatus === "former_member") ? "" : "disabled"}>Interessent (ehemalig) – nur aus Mitglied</option>
              </select>
              ${statusAuditHint ? `<small style="opacity:0.7;font-size:11px;">${esc(statusAuditHint)}</small>` : ""}
            </div>
            <div class="wb-field">
              <label>Stammstudio</label>
              <select id="umCustStudio">
                ${studios.map(st => `<option value="${esc(st)}" ${curStudio === st ? "selected" : ""}>${esc(st)}</option>`).join("")}
              </select>
            </div>
          </div>

          <div class="um-grid-2">
            <div class="wb-field">
              <label>Nutzername (Login-ID) *</label>
              <input type="text" id="umCustUsername" required placeholder="z. B. max.muster" value="${esc(c.save_username || c.view_username || "")}">
            </div>
            <div class="wb-field">
              <label>Profilname (Anzeigename)</label>
              <input type="text" id="umCustProfileName" placeholder="z. B. Max Fitness" value="${esc(c.profileName || c.view_username || "")}">
            </div>
          </div>

          <div class="wb-field">
            <label>${isEdit ? "Neues Passwort (leer = unverändert)" : "Passwort *"}</label>
            <div class="um-pw-wrap">
              <input type="password" id="umCustPassword" ${isEdit ? "" : "required"} placeholder="${isEdit ? "Optional neu setzen…" : "Passwort eingeben…"}" autocomplete="new-password">
              <button type="button" class="um-pw-eye" data-um-eye="umCustPassword" title="Passwort anzeigen"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg></button>
            </div>
            <div class="um-pw-wrap" style="margin-top:8px;">
              <input type="password" id="umCustPassword2" ${isEdit ? "" : "required"} placeholder="Passwort wiederholen…" autocomplete="new-password">
              <button type="button" class="um-pw-eye" data-um-eye="umCustPassword2" title="Passwort anzeigen"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg></button>
            </div>
            ${passwordChecklistHtml("umCust")}
          </div>

          <div class="um-form-section">Persönliche Daten &amp; Kontakt</div>
          <div class="um-grid-2">
            <div class="wb-field"><label>Vorname</label><input type="text" id="umCustFirst" value="${esc(c.firstName || "")}"></div>
            <div class="wb-field"><label>Nachname</label><input type="text" id="umCustLast" value="${esc(c.lastName || "")}"></div>
          </div>
          <div class="um-grid-3">
            <div class="wb-field"><label>E-Mail</label><input type="email" id="umCustEmail" value="${esc(c.email || "")}"></div>
            <div class="wb-field"><label>Mobiltelefon</label><input type="text" id="umCustMobile" value="${esc(c.phoneMobile || "")}"></div>
            <div class="wb-field"><label>Geburtsdatum</label><input type="text" id="umCustBirth" placeholder="TT.MM.JJJJ" value="${esc(c.birthDate || "")}"></div>
          </div>
          <div class="um-grid-4">
            <div class="wb-field" style="grid-column:span 2;"><label>Straße</label><input type="text" id="umCustStreet" value="${esc(c.street || "")}"></div>
            <div class="wb-field"><label>Hausnr.</label><input type="text" id="umCustHouse" value="${esc(c.houseNumber || "")}"></div>
            <div class="wb-field"><label>PLZ</label><input type="text" id="umCustZip" value="${esc(c.zipCode || "")}"></div>
          </div>
          <div class="um-grid-2">
            <div class="wb-field"><label>Ort</label><input type="text" id="umCustCity" value="${esc(c.city || "")}"></div>
            <div class="wb-field"><label>Festnetz</label><input type="text" id="umCustLandline" value="${esc(c.phoneLandline || "")}"></div>
          </div>
          ${isEdit && curStatus === "member" ? `
          <div class="um-form-section">Studiofoto (intern, nur Mitarbeiter)</div>
          <div style="display:flex;align-items:center;gap:16px;">
            <span id="umInternalPhotoPreview" data-um-photo="${esc(c.internalPhotoUrl || "")}" data-um-photo-label="Studio intern" title="Groß anzeigen" style="cursor:pointer;display:inline-block;">${c.internalPhotoUrl
              ? `<img data-um-avatar="${esc(c.internalPhotoUrl)}" alt="" style="width:72px;height:72px;border-radius:50%;object-fit:cover;display:block;background:#e5e7eb;">`
              : `<span class="um-avatar is-cust" style="width:72px;height:72px;opacity:.45;">${esc(getInitials(c))}</span>`}</span>
            <div>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="umInternalCamBtn">📷 Bild jetzt aufnehmen</button>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="umInternalUploadBtn">Bild hochladen</button>
              <input type="file" id="umInternalFile" accept="image/*" style="display:none;">
              <div id="umInternalCamWrap" style="display:none;margin-top:10px;">
                <video id="umInternalVideo" autoplay playsinline style="width:320px;max-width:100%;border-radius:10px;background:#111;"></video>
                <div style="margin-top:8px;">
                  <button type="button" class="onboarding-btn-primary wt-preview-btn" id="umInternalSnapBtn">Foto machen</button>
                  <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="umInternalCamCancelBtn">Abbrechen</button>
                </div>
              </div>
              <small style="display:block;opacity:.75;margin-top:6px;">Internes Erkennungsfoto für Check-in. Der Nutzer kann es nicht selbst ändern.</small>
            </div>
          </div>` : ""}

          <div class="um-form-section">Vertrag &amp; Zahlungen</div>
          <div class="um-grid-3">
            <div class="wb-field">
              <label>Vertrag / Tarif</label>
              <input type="text" id="umCustTier" list="umContractsDatalist" placeholder="z. B. FitnessKind Premium" value="${esc(curTier)}">
              <datalist id="umContractsDatalist">
                ${contracts.map(ct => `<option value="${esc(ct.name)}"></option>`).join("")}
              </datalist>
            </div>
            <div class="wb-field"><label>Monatsbeitrag (€)</label><input type="number" step="0.01" min="0" id="umCustPrice" value="${Number(c.membershipPrice || 0)}"></div>
            <div class="wb-field"><label>Offene Zahlungen (€)</label><input type="number" step="0.01" min="0" id="umCustOpenPay" value="${Number(c.openPayments || 0)}"></div>
          </div>

          <div class="wb-field">
            <label>Interne Notiz</label>
            <textarea id="umCustNotes" rows="2" placeholder="Optionaler Vermerk für Mitarbeiter…">${esc(c.adminNotes || "")}</textarea>
          </div>

          <label class="wb-check-row">
            <input type="checkbox" id="umCustBlocked" ${c.isBlocked ? "checked" : ""}> Konto sperren (Login in WebApp / Android-App blockieren)
          </label>

          <div class="um-form-error" id="umCustError" style="display:none;"></div>

          <div class="um-modal-foot">
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="umCustCancelBtn">Abbrechen</button>
            <button type="submit" class="onboarding-btn-primary wt-preview-btn" id="umCustSaveBtn">☁ ${isEdit ? "Änderungen speichern" : "Kunden anlegen"}</button>
          </div>
        </form>
        </div>
        ${isEdit ? `
        <div data-um-panel="community" style="display:none;padding:6px 2px;">
          <div class="um-form-section">Community-Nutzung (nur Metadaten)</div>
          <p><strong>Freunde:</strong> <span id="umFriendCount">${friendList.length || c.friendCount || 0}</span></p>
          <div id="umFriendList">
          ${friendList.length ? friendList.map(fr => `
            <div ${fr.user ? `data-um-open-customer="${esc(fr.user.docId || fr.user.uid)}" title="Kundenkarte öffnen" style="cursor:pointer;"` : ""} style="display:flex;align-items:center;gap:12px;padding:8px 4px;border-bottom:1px solid rgba(0,0,0,.07);">
              ${fr.user ? avatarHtml(fr.user, 48) : avatarHtml({ view_username: fr.id }, 48)}
              <div>
                <div><strong>${esc(fr.user ? getFullName(fr.user) : fr.id)}</strong>${fr.user && fr.user.isOnline ? ` <span style="color:#16a34a;">● online</span>` : ""}</div>
                <div style="opacity:.75;font-size:13px;">Login-ID: ${esc(fr.user ? (fr.user.save_username || "—") : "—")} · befreundet seit: ${fr.since ? esc(formatTs(fr.since)) : "—"}</div>
              </div>
            </div>`).join("") : `<p style="opacity:.75;">Keine Freundesliste in der Cloud hinterlegt (nur Anzahl: ${c.friendCount || 0}).</p>`}
          </div>
          <p><strong>Gruppen:</strong> ${groupIds.length}</p>
          ${groupIds.length ? `<ul>${groupIds.map(g => `<li>${esc(g)}</li>`).join("")}</ul>` : `<p style="opacity:.75;">Keine Gruppen in der Cloud hinterlegt.</p>`}
          <p style="opacity:.75;">Private Nachrichten werden hier bewusst nicht angezeigt. Sichtbar ist nur, wer mit wem verbunden ist, nicht, was geschrieben wurde.</p>
        </div>
        <div data-um-panel="training" style="display:none;padding:6px 2px;">
          <div class="um-form-section">Training</div>
          <p><strong>Check-ins gesamt:</strong> ${c.checkInsTotal || 0}</p>
          <p><strong>Trainingspläne:</strong> ${planCount} (eigene ${(c.ownTrainingPlans || []).length} · gespeicherte ${(c.savedTrainingPlans || []).length} · abonnierte ${(c.subscribedTrainingPlans || []).length})</p>
          <p><strong>Letzter Check-in:</strong> ${c.lastCheckIn ? esc(formatTs(c.lastCheckIn)) : "—"}</p>
        </div>
        <div data-um-panel="crownbot" style="display:none;padding:6px 2px;">
          <div class="um-form-section">CrownBot (nur Nutzungsdaten)</div>
          <p><strong>Sitzungen gesamt:</strong> ${c.crownBotSessionsTotal || 0}</p>
          <p style="opacity:.75;">Der Gesprächsverlauf wird hier bewusst nicht angezeigt. CrownBot-Gespräche können Gesundheitsdaten enthalten und sind ohne ausdrückliche Einwilligung des Mitglieds für Admins tabu.</p>
        </div>` : ""}
      </div>
    `;

    document.body.appendChild(backdrop);
    resolveAvatarImages(backdrop);
    bindPasswordChecklist("umCustPassword", "umCustPassword2", "umCustPwCheck");
    // Foto groß anzeigen: rechteckiges Popup, Kreis berührt alle Ränder
    backdrop.querySelectorAll("[data-um-photo]").forEach(el => {
      el.addEventListener("click", async () => {
        let url = el.getAttribute("data-um-photo") || "";
        if (!url || url === "default") return;
        if (url.startsWith("fkblob://") && global.FKCloud && global.FKCloud.resolveMediaRef) {
          url = (await global.FKCloud.resolveMediaRef(url)) || url;
        }
        const lb = document.createElement("div");
        lb.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;z-index:9999;";
        lb.innerHTML = `<div style="background:#111;border-radius:14px;padding:14px;text-align:center;">
          <div style="color:#fff;font-weight:700;margin-bottom:10px;">${esc(el.getAttribute("data-um-photo-label") || "")} · ${esc(getFullName(c))}</div>
          <img src="${esc(url)}" alt="" style="width:min(70vmin,560px);height:min(70vmin,560px);border-radius:50%;object-fit:cover;display:block;">
          <button type="button" class="onboarding-btn-secondary wt-preview-btn" style="margin-top:12px;">Schließen</button>
        </div>`;
        lb.addEventListener("click", () => lb.remove());
        document.body.appendChild(lb);
      });
    });
    // Freunde aus friendships laden (echte Liste statt nur Anzahl)
    if (isEdit && global.FKCloud && typeof global.FKCloud.getFriendshipsAdmin === "function") {
      global.FKCloud.getFriendshipsAdmin(c.uid).then(list => {
        const wrap = document.getElementById("umFriendList");
        const countEl = document.getElementById("umFriendCount");
        if (!wrap || !Array.isArray(list)) return;
        if (countEl) countEl.textContent = String(list.length);
        if (!list.length) {
          wrap.innerHTML = `<p style="opacity:.75;">Keine Freunde in der Cloud hinterlegt.</p>`;
          return;
        }
        wrap.innerHTML = list.map(fr => {
          const f = state.customers.find(x => x.uid === fr.uid || x.docId === fr.uid);
          return `<div ${f ? `data-um-open-customer="${esc(f.docId || f.uid)}" title="Kundenkarte öffnen"` : ""} style="display:flex;align-items:center;gap:12px;padding:8px 4px;border-bottom:1px solid rgba(0,0,0,.07);${f ? "cursor:pointer;" : ""}">
            ${f ? avatarHtml(f, 48) : avatarHtml({ view_username: fr.uid }, 48)}
            <div>
              <div><strong>${esc(f ? getFullName(f) : fr.uid)}</strong>${f && f.isOnline ? ` <span style="color:#16a34a;">● online</span>` : ""}</div>
              <div style="opacity:.75;font-size:13px;">Login-ID: ${esc(f ? (f.save_username || "—") : "—")} · befreundet seit: ${fr.since ? esc(formatTs(fr.since)) : "—"}</div>
            </div>
          </div>`;
        }).join("");
        resolveAvatarImages(wrap);
        wrap.querySelectorAll("[data-um-open-customer]").forEach(el2 => {
          el2.addEventListener("click", () => {
            const found = state.customers.find(x => (x.docId || x.uid) === el2.getAttribute("data-um-open-customer"));
            if (found) openCustomerModal(found, ctx);
          });
        });
      }).catch(() => {});
    }
    backdrop.querySelectorAll("[data-um-open-customer]").forEach(el => {
      el.addEventListener("click", () => {
        const found = state.customers.find(x => (x.docId || x.uid) === el.getAttribute("data-um-open-customer"));
        if (found) openCustomerModal(found, ctx);
      });
    });

    const close = () => backdrop.remove();
    backdrop.addEventListener("click", ev => { if (ev.target === backdrop) close(); });
    document.getElementById("umModalCloseBtn")?.addEventListener("click", close);
    document.getElementById("umCustCancelBtn")?.addEventListener("click", close);
    document.getElementById("umModalBackBtn")?.addEventListener("click", () => {
      if (modalHistory.index <= 0) return;
      modalHistory.index--;
      const entry = modalHistory.stack[modalHistory.index];
      const fresh = state.customers.find(x => (x.docId || x.uid) === entry.id) || entry.user;
      openCustomerModal(fresh, ctx, "back");
    });
    document.getElementById("umModalForwardBtn")?.addEventListener("click", () => {
      if (modalHistory.index >= modalHistory.stack.length - 1) return;
      modalHistory.index++;
      const entry = modalHistory.stack[modalHistory.index];
      const fresh = state.customers.find(x => (x.docId || x.uid) === entry.id) || entry.user;
      openCustomerModal(fresh, ctx, "forward");
    });
    bindModalEyeButtons(backdrop);

    backdrop.querySelectorAll("[data-um-tab]").forEach(btn => {
      btn.addEventListener("click", () => {
        backdrop.querySelectorAll("[data-um-tab]").forEach(b => b.classList.toggle("active", b === btn));
        backdrop.querySelectorAll("[data-um-panel]").forEach(pn => {
          pn.style.display = pn.getAttribute("data-um-panel") === btn.getAttribute("data-um-tab") ? "" : "none";
        });
      });
    });

    // Studiofoto: Kamera oder Datei, Upload in internal_photos/
    if (isEdit) {
      const saveInternalPhoto = async (blob) => {
        if (!blob || !global.FKCloud || typeof global.FKCloud.uploadInternalPhoto !== "function") return;
        const url = await global.FKCloud.uploadInternalPhoto(c.docId || c.uid, blob);
        if (!url) { showToast("Studiofoto konnte nicht gespeichert werden (Storage-Regeln prüfen).", true); return; }
        c.internalPhotoUrl = url;
        const img = `<img src="${esc(url)}" alt="" style="width:72px;height:72px;border-radius:50%;object-fit:cover;display:block;background:#e5e7eb;">`;
        const prev = document.getElementById("umInternalPhotoPreview");
        if (prev) prev.innerHTML = img;
        const head = document.getElementById("umInternalPhotoHead");
        if (head) head.innerHTML = `<img src="${esc(url)}" alt="" style="width:56px;height:56px;border-radius:50%;object-fit:cover;display:block;background:#e5e7eb;">`;
        showToast("✓ Studiofoto gespeichert.");
      };
      let camStream = null;
      const stopCam = () => {
        if (camStream) camStream.getTracks().forEach(tr => tr.stop());
        camStream = null;
        const wrap = document.getElementById("umInternalCamWrap");
        if (wrap) wrap.style.display = "none";
      };
      document.getElementById("umInternalCamBtn")?.addEventListener("click", async () => {
        try {
          camStream = await navigator.mediaDevices.getUserMedia({ video: true });
          const wrap = document.getElementById("umInternalCamWrap");
          const video = document.getElementById("umInternalVideo");
          if (wrap) wrap.style.display = "";
          if (video) video.srcObject = camStream;
        } catch (err) {
          showToast("Kamera nicht verfügbar: " + (err.message || err), true);
        }
      });
      document.getElementById("umInternalCamCancelBtn")?.addEventListener("click", stopCam);
      document.getElementById("umInternalSnapBtn")?.addEventListener("click", () => {
        const video = document.getElementById("umInternalVideo");
        if (!video || !video.videoWidth) return;
        const canvas = document.createElement("canvas");
        const side = Math.min(video.videoWidth, video.videoHeight);
        canvas.width = 600; canvas.height = 600;
        canvas.getContext("2d").drawImage(video,
          (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, 600, 600);
        canvas.toBlob(blob => { stopCam(); saveInternalPhoto(blob); }, "image/jpeg", 0.9);
      });
      document.getElementById("umInternalUploadBtn")?.addEventListener("click", () =>
        document.getElementById("umInternalFile")?.click());
      document.getElementById("umInternalFile")?.addEventListener("change", e => {
        const file = e.target.files && e.target.files[0];
        if (file) saveInternalPhoto(file);
      });
    }

    // Tarif-Auswahl übernimmt Standardpreis automatisch
    document.getElementById("umCustTier")?.addEventListener("change", e => {
      const m = contracts.find(ct => ct.name === e.target.value);
      const priceEl = document.getElementById("umCustPrice");
      if (m && priceEl && (!Number(priceEl.value) || !isEdit)) {
        priceEl.value = m.price;
      }
    });

    document.getElementById("umCustomerForm")?.addEventListener("submit", async e => {
      e.preventDefault();
      const errEl = document.getElementById("umCustError");
      const saveBtn = document.getElementById("umCustSaveBtn");
      const showErr = msg => {
        if (!errEl) return;
        errEl.textContent = msg;
        errEl.style.display = msg ? "block" : "none";
      };
      showErr("");

      const loginIdVal = document.getElementById("umCustUsername").value.trim();
      const profileNameVal = document.getElementById("umCustProfileName").value.trim() || loginIdVal;
      const chosenAccountStatus = document.getElementById("umCustStatus").value;
      const payload = {
        accountStatus: chosenAccountStatus,
        customerStatus: chosenAccountStatus,
        accountStatusUpdatedBy: "webtool_admin",
        loginId: loginIdVal,
        save_username: loginIdVal.replace(/\s+/g, "").toLowerCase(),
        username: loginIdVal,
        profileName: profileNameVal,
        view_username: profileNameVal,
        password: document.getElementById("umCustPassword").value,
        newPassword: document.getElementById("umCustPassword").value,
        favoriteStudio: document.getElementById("umCustStudio").value,
        firstName: document.getElementById("umCustFirst").value.trim(),
        lastName: document.getElementById("umCustLast").value.trim(),
        email: document.getElementById("umCustEmail").value.trim(),
        phoneMobile: document.getElementById("umCustMobile").value.trim(),
        phoneLandline: document.getElementById("umCustLandline").value.trim(),
        birthDate: document.getElementById("umCustBirth").value.trim(),
        street: document.getElementById("umCustStreet").value.trim(),
        houseNumber: document.getElementById("umCustHouse").value.trim(),
        zipCode: document.getElementById("umCustZip").value.trim(),
        city: document.getElementById("umCustCity").value.trim(),
        membershipTier: document.getElementById("umCustTier").value.trim(),
        membershipPrice: Number(document.getElementById("umCustPrice").value || 0),
        openPayments: Number(document.getElementById("umCustOpenPay").value || 0),
        adminNotes: document.getElementById("umCustNotes").value.trim(),
        isBlocked: document.getElementById("umCustBlocked").checked,
        contractAcceptedAt: c.contractAcceptedAt || 0
      };

      if (!payload.loginId) { showErr("Bitte einen Nutzernamen (Login-ID) eingeben."); return; }
      const custPw = isEdit ? payload.newPassword : payload.password;
      const custPw2 = document.getElementById("umCustPassword2")?.value || "";
      if (!isEdit || custPw) {
        const problems = passwordProblems(custPw);
        if (problems.length) { showErr("Passwort ungenügend, es fehlt: " + problems.join(", ") + "."); return; }
        if (custPw !== custPw2) { showErr("Die beiden Passwörter sind nicht identisch."); return; }
      }

      if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Wird gespeichert…"; }

      try {
        if (isEdit) {
          if (isCloudReady() && typeof global.FKCloud.updateCustomerUserAdmin === "function") {
            const res = await global.FKCloud.updateCustomerUserAdmin(c, payload);
            if (!res.ok) {
              showErr(res.reason === "username_taken" ? "Dieser Nutzername (Login-ID) ist bereits vergeben." : "Speichern fehlgeschlagen.");
              if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "☁ Änderungen speichern"; }
              return;
            }
            if (res.user) {
              const idx = state.customers.findIndex(x => (x.docId || x.uid) === (c.docId || c.uid));
              if (idx >= 0) state.customers[idx] = res.user;
            }
          } else {
            Object.assign(c, {
              profileName: payload.profileName,
              view_username: payload.profileName,
              save_username: payload.save_username,
              firstName: payload.firstName,
              lastName: payload.lastName,
              email: payload.email,
              phoneMobile: payload.phoneMobile,
              phoneLandline: payload.phoneLandline,
              birthDate: payload.birthDate,
              street: payload.street,
              houseNumber: payload.houseNumber,
              zipCode: payload.zipCode,
              city: payload.city,
              favStudio: payload.favoriteStudio,
              favoriteStudio: payload.favoriteStudio,
              accountStatus: payload.accountStatus,
              accountStatusUpdatedAt: Date.now(),
              accountStatusUpdatedBy: "webtool_admin",
              accountStatusConflict: false,
              accountStatusConflictReason: "",
              needsAccountStatusMigration: false,
              isMember: payload.accountStatus === "member",
              isGuest: payload.accountStatus === "guest",
              userLabel: payload.accountStatus === "member" ? "First_Level User" : (payload.accountStatus === "guest" ? "Gast" : "Second_Stage User"),
              membershipTier: payload.membershipTier,
              contract: payload.membershipTier || (payload.accountStatus === "member" ? "Mitgliedschaft aktiv" : (payload.accountStatus === "guest" ? "Gastzugang" : "Kein Vertrag (Interessent)")),
              membershipPrice: payload.membershipPrice,
              openPayments: payload.openPayments,
              adminNotes: payload.adminNotes,
              isBlocked: payload.isBlocked
            });
          }
          saveLocalCache();
          close();
          rerenderCurrent();
          showToast(`✓ Kundendaten für „${payload.profileName}“ gespeichert.`);
        } else {
          if (isCloudReady() && typeof global.FKCloud.createCustomerUser === "function") {
            const res = await global.FKCloud.createCustomerUser(payload);
            if (!res.ok) {
              showErr(res.reason === "username_taken" ? "Dieser Nutzername (Login-ID) ist bereits vergeben." : "Anlegen fehlgeschlagen.");
              if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "☁ Kunden anlegen"; }
              return;
            }
            if (res.user) state.customers.unshift(res.user);
          } else {
            const now = Date.now();
            const uid = (payload.accountStatus === "member" ? "FS-UID-" : (payload.accountStatus === "guest" ? "T-Uid-" : "I-Uid-")) + now;
            state.customers.unshift({
              uid, docId: uid,
              profileName: payload.profileName,
              view_username: payload.profileName,
              save_username: payload.save_username,
              firstName: payload.firstName,
              lastName: payload.lastName,
              email: payload.email,
              phoneMobile: payload.phoneMobile,
              phoneLandline: payload.phoneLandline,
              birthDate: payload.birthDate,
              street: payload.street,
              houseNumber: payload.houseNumber,
              zipCode: payload.zipCode,
              city: payload.city,
              favStudio: payload.favoriteStudio,
              favoriteStudio: payload.favoriteStudio,
              accountStatus: payload.accountStatus,
              accountStatusUpdatedAt: now,
              accountStatusUpdatedBy: "webtool_admin",
              accountStatusConflict: false,
              accountStatusConflictReason: "",
              needsAccountStatusMigration: false,
              isMember: payload.accountStatus === "member",
              isGuest: payload.accountStatus === "guest",
              userLabel: payload.accountStatus === "member" ? "First_Level User" : (payload.accountStatus === "guest" ? "Gast" : "Second_Stage User"),
              membershipTier: payload.membershipTier,
              contract: payload.membershipTier || (payload.accountStatus === "member" ? "Mitgliedschaft aktiv" : (payload.accountStatus === "guest" ? "Gastzugang" : "Kein Vertrag (Interessent)")),
              membershipPrice: payload.membershipPrice,
              openPayments: payload.openPayments,
              adminNotes: payload.adminNotes,
              isBlocked: payload.isBlocked,
              memberSince: "Heute",
              createdAt: now
            });
          }
          saveLocalCache();
          close();
          rerenderCurrent();
          showToast(`✓ Neuer Kunde „${payload.profileName}“ erfolgreich angelegt.`);
        }
      } catch (err) {
        showErr("Cloud-Fehler: " + (err.message || err));
        if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = isEdit ? "☁ Änderungen speichern" : "☁ Kunden anlegen"; }
      }
    });
  }

  // =========================================================================
  // 5. MODAL: INTERNEN NUTZER (MITARBEITER / ADMIN) ANLEGEN / BEARBEITEN
  // =========================================================================
  function openInternalModal(existing, ctx, presetCategory) {
    document.getElementById("umModalBackdrop")?.remove();
    const isEdit = !!existing;
    const a = existing || {};
    const curRole = isEdit ? (a.role === "staff" ? "staff" : "studio_admin") : (presetCategory === "admin" ? "studio_admin" : "staff");
    if (!isEdit && presetCategory && presetCategory !== "admin") {
      const labelByKey = { studioleitung: "Studioleitung", trainer: "Trainer", redakteur: "Redakteur / Marketing", kundenservice: "Kundenservice", empfang: "Empfang & Service" };
      const pr = STAFF_PRESETS.find(x => x.label === labelByKey[presetCategory]);
      a.categories = [presetCategory];
      if (pr) { a.permissions = Object.assign({}, pr.perms); a.staffTitle = pr.label; }
    }
    const studios = ["Alle Studios"].concat(getKnownStudios(ctx));
    const curStudio = a.studio || "Alle Studios";
    const defaultPerms = curRole === "studio_admin"
      ? { webapp: true, inhalte: true, webseite: true, kunden: true, intern: true, finanzen: true }
      : (isEdit ? { webapp: true, inhalte: true, webseite: false, kunden: true, intern: false, finanzen: false }
                : { webapp: false, inhalte: false, webseite: false, kunden: false, intern: false, finanzen: false });
    const perms = Object.assign({}, defaultPerms, a.permissions || {});

    const backdrop = document.createElement("div");
    backdrop.id = "umModalBackdrop";
    backdrop.className = "um-modal-backdrop";
    backdrop.innerHTML = `
      <div class="um-modal-sheet" role="dialog" aria-modal="true" aria-label="${isEdit ? "Internen Nutzer bearbeiten" : "Internen Nutzer anlegen"}">
        <div class="um-modal-head">
          <div>
            <h3>${isEdit ? `Internes Konto bearbeiten · ${esc(getFullName(a))}` : (presetCategory && presetCategory !== "admin" ? `Neuen internen Nutzer zu ${esc(({ studioleitung: "Studioleitung", trainer: "Trainer", redakteur: "Redakteur / Marketing", kundenservice: "Kundenservice", empfang: "Empfang & Service" })[presetCategory] || "")} hinzufügen` : presetCategory === "admin" ? "Neuen Admin hinzufügen" : "Neuen internen Nutzer anlegen")}</h3>
            <small>WebTool-Zugang (Firestore: webtool_admins) · getrennt von Kundenkonten</small>
          </div>
          <button type="button" class="um-modal-close" id="umModalCloseBtn" aria-label="Schließen">✕</button>
        </div>

        <form class="um-modal-form" id="umInternalForm">
          <div class="um-form-section">Kontotyp &amp; Rolle</div>
          <div class="um-role-switch" role="radiogroup" aria-label="Interne Rolle">
            <label class="um-role-option${curRole === "staff" ? " active" : ""}">
              <input type="radio" name="umIntRole" value="staff" ${curRole === "staff" ? "checked" : ""}>
              <div>
                <strong>Mitarbeiter</strong>
                <small>Gezielte Bereichs-Rechte (Trainer, Studioleitung, Empfang, Redaktion)</small>
              </div>
            </label>
            <label class="um-role-option${curRole === "studio_admin" ? " active" : ""}">
              <input type="radio" name="umIntRole" value="studio_admin" ${curRole === "studio_admin" ? "checked" : ""}>
              <div>
                <strong>Admin (Vollzugriff)</strong>
                <small>Volle Kontrolle über alle Bereiche, Verträge und interne Zugänge</small>
              </div>
            </label>
          </div>

          <div class="um-preset-bar" id="umStaffPresetBar" style="${curRole === "studio_admin" || presetCategory ? "display:none;" : ""}">
            <span class="um-preset-lbl">Schnell-Vorlage:</span>
            ${STAFF_PRESETS.map((pr, idx) => `<button type="button" class="bs-chip-btn" data-um-preset="${idx}">${esc(pr.label)}</button>`).join("")}
          </div>

          <div class="um-grid-2">
            <div class="wb-field">
              <label>Funktionsbezeichnung / Position</label>
              <input type="text" id="umIntTitle" placeholder="z. B. Studioleitung, Trainer, Administrator" value="${esc(a.staffTitle || (curRole === "studio_admin" ? "Administrator" : "Mitarbeiter"))}">
            </div>
            <div class="wb-field">
              <label>Zuständiges Studio</label>
              <select id="umIntStudio">
                ${studios.map(st => `<option value="${esc(st)}" ${curStudio === st ? "selected" : ""}>${esc(st)}</option>`).join("")}
              </select>
            </div>
          </div>

          <div class="um-form-section">Kategorien (mehrere möglich, nur Admins bearbeiten)</div>
          <div class="um-perms-grid">
            ${STAFF_CATEGORIES.map(cat => `
              <label class="um-perm-item">
                <input type="checkbox" data-um-category="${cat.key}" ${Array.isArray(a.categories) && a.categories.includes(cat.key) ? "checked" : ""} ${ctx && ctx.currentUser && ctx.currentUser.role === "staff" ? "disabled" : ""}>
                <span><strong>${esc(cat.label)}</strong></span>
              </label>`).join("")}
          </div>
          <div class="um-form-section">Bereichs-Berechtigungen im WebTool</div>
          <div class="um-perms-grid" id="umPermsGrid">
            ${PERMISSION_DEFS.map(p => `
              <label class="um-perm-item">
                <input type="checkbox" data-um-perm="${p.key}" ${curRole === "studio_admin" || perms[p.key] ? "checked" : ""} ${curRole === "studio_admin" ? "disabled" : ""}>
                <span>
                  <strong>${esc(p.label)}</strong>
                  <small>${esc(p.desc)}</small>
                </span>
              </label>
            `).join("")}
          </div>

          <div class="um-form-section">Foto (interner Nutzer)</div>
          <div style="display:flex;align-items:center;gap:16px;">
            <span id="umStaffPhotoPreview" title="Groß anzeigen" style="cursor:pointer;display:inline-block;">${a.profilePicUrl && a.profilePicUrl !== "default"
              ? `<img src="${esc(a.profilePicUrl)}" alt="" style="width:72px;height:72px;border-radius:50%;object-fit:cover;display:block;background:#e5e7eb;">`
              : `<span class="um-avatar is-cust" style="width:72px;height:72px;opacity:.45;">${esc(getInitials(a))}</span>`}</span>
            <div>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="umStaffCamBtn">Bild jetzt aufnehmen</button>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="umStaffUploadBtn">Bild hochladen</button>
              <input type="file" id="umStaffFile" accept="image/*" style="display:none;">
              <div id="umStaffCamWrap" style="display:none;margin-top:10px;">
                <video id="umStaffVideo" autoplay playsinline style="width:320px;max-width:100%;border-radius:10px;background:#111;"></video>
                <div style="margin-top:8px;">
                  <button type="button" class="onboarding-btn-primary wt-preview-btn" id="umStaffSnapBtn">Foto machen</button>
                  <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="umStaffCamCancelBtn">Abbrechen</button>
                </div>
              </div>
              <small style="display:block;opacity:.75;margin-top:6px;">${isEdit ? "Foto gilt für alle Mitarbeiter der gewählten Kategorie. Bei mehreren Kategorien gewinnt die letzte Änderung." : "Foto wird nach dem Anlegen gespeichert."}</small>
            </div>
          </div>
          <div class="um-form-section">Zugangsdaten &amp; Kontakt</div>
          <div class="um-grid-2">
            <div>
              <div class="wb-field"><label>Vorname *</label><input type="text" id="umIntFirst" required value="${esc(a.firstName || "")}"></div>
              <div class="wb-field" style="margin-top:8px;"><label>Personalnummer (optional)</label><input type="text" id="umIntPersonnelNo" value="${esc(a.personnelNumber || "")}"></div>
            </div>
            <div class="wb-field"><label>Nachname *</label><input type="text" id="umIntLast" required value="${esc(a.lastName || "")}"></div>
          </div>
          <div class="um-grid-2">
            <div class="wb-field"><label>Nutzername (Login-ID) *</label><input type="text" id="umIntUsername" required placeholder="z. B. l.schmidt" value="${esc(a.save_username || a.view_username || "")}"></div>
            <div class="wb-field"><label>Profilname (Anzeigename)</label><input type="text" id="umIntProfileName" placeholder="z. B. Lisa (Trainerin)" value="${esc(a.profileName || a.view_username || "")}"></div>
          </div>
          <div class="wb-field">
            <label>${isEdit ? "Neues Passwort (leer = unverändert)" : "Passwort *"}</label>
            <div class="um-pw-wrap">
              <input type="password" id="umIntPassword" ${isEdit ? "" : "required"} placeholder="${isEdit ? "Optional neu setzen…" : "Passwort eingeben…"}" autocomplete="new-password">
              <button type="button" class="um-pw-eye" data-um-eye="umIntPassword" title="Passwort anzeigen"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg></button>
            </div>
            <div class="um-pw-wrap" style="margin-top:8px;">
              <input type="password" id="umIntPassword2" ${isEdit ? "" : "required"} placeholder="Passwort wiederholen…" autocomplete="new-password">
              <button type="button" class="um-pw-eye" data-um-eye="umIntPassword2" title="Passwort anzeigen"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg></button>
            </div>
            ${passwordChecklistHtml("umInt")}
          </div>
          <div class="um-grid-2">
            <div class="wb-field"><label>E-Mail *</label><input type="email" id="umIntEmail" required value="${esc(a.email || "")}"></div>
            <div class="wb-field"><label>Telefon (Mobil)</label><input type="text" id="umIntPhone" value="${esc(a.phone || "")}"></div>
          </div>
          <div class="um-grid-2">
            <div class="wb-field"><label>Festnetz (optional)</label><input type="text" id="umIntLandline" value="${esc(a.phoneLandline || "")}"></div>
          </div>
          <div class="wb-field">
            <label>Interne Notiz</label>
            <textarea id="umIntNotes" rows="2" placeholder="Optionaler Vermerk…">${esc(a.notes || "")}</textarea>
          </div>

          <div class="um-checks-row">
            <label class="wb-check-row" style="margin:0;">
              <input type="checkbox" id="umIntVerified" ${isEdit ? (a.verified ? "checked" : "") : "checked"}> Verifiziert (von Verwaltung bestätigt)
            </label>
            <label class="wb-check-row" style="margin:0;">
              <input type="checkbox" id="umIntBlocked" ${a.isBlocked ? "checked" : ""}> Zugang gesperrt (WebTool-Login blockieren)
            </label>
          </div>

          <div class="um-form-error" id="umIntError" style="display:none;"></div>

          <div class="um-modal-foot">
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="umIntCancelBtn">Abbrechen</button>
            <button type="submit" class="onboarding-btn-primary wt-preview-btn" id="umIntSaveBtn">☁ ${isEdit ? "Änderungen speichern" : "Internen Nutzer anlegen"}</button>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(backdrop);

    const close = () => backdrop.remove();
    backdrop.addEventListener("click", ev => { if (ev.target === backdrop) close(); });
    document.getElementById("umModalCloseBtn")?.addEventListener("click", close);
    bindPasswordChecklist("umIntPassword", "umIntPassword2", "umIntPwCheck");
    document.getElementById("umIntCancelBtn")?.addEventListener("click", close);
    bindModalEyeButtons(backdrop);

    let pendingStaffPhoto = null;
    const saveStaffPhoto = async (blob) => {
      if (!blob) return;
      pendingStaffPhoto = blob;
      const prev = document.getElementById("umStaffPhotoPreview");
      if (prev) prev.innerHTML = `<img src="${URL.createObjectURL(blob)}" alt="" style="width:72px;height:72px;border-radius:50%;object-fit:cover;display:block;background:#e5e7eb;">`;
      if (!isEdit) { showToast("Foto vorgemerkt, wird nach dem Anlegen gespeichert."); return; }
      if (!global.FKCloud || typeof global.FKCloud.uploadStaffPhoto !== "function") return;
      const cats = Array.from(backdrop.querySelectorAll("[data-um-category]:checked")).map(cb => cb.getAttribute("data-um-category"));
      const url = await global.FKCloud.uploadStaffPhoto(a.docId || a.uid, blob, cats);
      if (!url) { showToast("Foto konnte nicht gespeichert werden (Storage-Regeln prüfen).", true); return; }
      const now = Date.now();
      a.profilePicUrl = url;
      a.photoUpdatedAt = now;
      if (cats.length) {
        state.internals.forEach(item => {
          if (Array.isArray(item.categories) && item.categories.some(c => cats.includes(c))) {
            item.profilePicUrl = url;
            item.photoUpdatedAt = now;
          }
        });
      }
      pendingStaffPhoto = null;
      showToast("Foto gespeichert.");
    };
    let staffCamStream = null;
    const stopStaffCam = () => {
      if (staffCamStream) staffCamStream.getTracks().forEach(tr => tr.stop());
      staffCamStream = null;
      const wrap = document.getElementById("umStaffCamWrap");
      if (wrap) wrap.style.display = "none";
    };
    document.getElementById("umStaffCamBtn")?.addEventListener("click", async () => {
      try {
        staffCamStream = await navigator.mediaDevices.getUserMedia({ video: true });
        const wrap = document.getElementById("umStaffCamWrap");
        const video = document.getElementById("umStaffVideo");
        if (wrap) wrap.style.display = "";
        if (video) video.srcObject = staffCamStream;
      } catch (err) { showToast("Kamera nicht verfügbar: " + (err.message || err), true); }
    });
    document.getElementById("umStaffCamCancelBtn")?.addEventListener("click", stopStaffCam);
    document.getElementById("umStaffSnapBtn")?.addEventListener("click", () => {
      const video = document.getElementById("umStaffVideo");
      if (!video || !video.videoWidth) return;
      const canvas = document.createElement("canvas");
      canvas.width = 600; canvas.height = 600;
      const side = Math.min(video.videoWidth, video.videoHeight);
      canvas.getContext("2d").drawImage(video, (video.videoWidth-side)/2, (video.videoHeight-side)/2, side, side, 0, 0, 600, 600);
      canvas.toBlob(blob => { stopStaffCam(); saveStaffPhoto(blob); }, "image/jpeg", 0.9);
    });
    document.getElementById("umStaffUploadBtn")?.addEventListener("click", () => document.getElementById("umStaffFile")?.click());
    document.getElementById("umStaffFile")?.addEventListener("change", e => {
      const file = e.target.files && e.target.files[0];
      if (file) saveStaffPhoto(file);
    });

    const syncRoleUI = roleVal => {
      const isAdm = roleVal === "studio_admin";
      backdrop.querySelectorAll(".um-role-option").forEach(lbl => {
        const rad = lbl.querySelector("input[type='radio']");
        lbl.classList.toggle("active", !!(rad && rad.checked));
      });
      const presetBar = document.getElementById("umStaffPresetBar");
      if (presetBar) presetBar.style.display = isAdm ? "none" : "";
      const titleInp = document.getElementById("umIntTitle");
      if (titleInp && (!titleInp.value.trim() || titleInp.value === "Administrator" || titleInp.value === "Mitarbeiter")) {
        titleInp.value = isAdm ? "Administrator" : "Mitarbeiter";
      }
      backdrop.querySelectorAll("[data-um-perm]").forEach(cb => {
        if (isAdm) {
          cb.checked = true;
          cb.disabled = true;
        } else {
          cb.disabled = false;
        }
      });
    };

    backdrop.querySelectorAll("input[name='umIntRole']").forEach(rad => {
      rad.addEventListener("change", () => syncRoleUI(rad.value));
    });

    // Manuell geaenderte Rechte merken: bleiben beim Kategorie-Abwaehlen erhalten
    backdrop.querySelectorAll("[data-um-perm]").forEach(cb => {
      cb.addEventListener("change", () => { cb.dataset.manual = "1"; });
    });
    // Kategorie abwaehlen: Standard-Rechte der Vorlage entfernen, manuelle bleiben
    backdrop.querySelectorAll("[data-um-category]").forEach(catCb => {
      catCb.addEventListener("change", () => {
        const anyCat = backdrop.querySelectorAll("[data-um-category]:checked").length > 0;
        if (!anyCat) {
          backdrop.querySelectorAll("[data-um-perm]").forEach(cb => { cb.checked = false; delete cb.dataset.manual; });
          return;
        }
        if (catCb.checked) {
          const labelByKey2 = { studioleitung: "Studioleitung", trainer: "Trainer", redakteur: "Redakteur / Marketing", kundenservice: "Kundenservice", empfang: "Empfang & Service" };
          const pr2 = STAFF_PRESETS.find(x => x.label === labelByKey2[catCb.getAttribute("data-um-category")]);
          if (pr2) backdrop.querySelectorAll("[data-um-perm]").forEach(cb => {
            if (pr2.perms[cb.getAttribute("data-um-perm")]) cb.checked = true;
          });
          return;
        }
        const labelByKey = { studioleitung: "Studioleitung", trainer: "Trainer", redakteur: "Redakteur / Marketing", kundenservice: "Kundenservice", empfang: "Empfang & Service" };
        const pr = STAFF_PRESETS.find(x => x.label === labelByKey[catCb.getAttribute("data-um-category")]);
        if (!pr) return;
        backdrop.querySelectorAll("[data-um-perm]").forEach(cb => {
          const k = cb.getAttribute("data-um-perm");
          if (pr.perms[k] && cb.dataset.manual !== "1") cb.checked = false;
        });
      });
    });
    backdrop.querySelectorAll("[data-um-preset]").forEach(btn => {
      btn.addEventListener("click", () => {
        const pr = STAFF_PRESETS[Number(btn.getAttribute("data-um-preset"))];
        if (!pr) return;
        const titleInp = document.getElementById("umIntTitle");
        if (titleInp) titleInp.value = pr.label;
        backdrop.querySelectorAll("[data-um-perm]").forEach(cb => {
          const k = cb.getAttribute("data-um-perm");
          cb.checked = !!pr.perms[k];
        });
        const catByLabel = { "Studioleitung": "studioleitung", "Trainer": "trainer", "Redakteur / Marketing": "redakteur", "Kundenservice": "kundenservice", "Empfang & Service": "empfang" };
        const catKey = catByLabel[pr.label];
        if (catKey) {
          const catCb = backdrop.querySelector(`[data-um-category="${catKey}"]`);
          if (catCb && !catCb.disabled) catCb.checked = true;
        }
      });
    });

    document.getElementById("umInternalForm")?.addEventListener("submit", async e => {
      e.preventDefault();
      const errEl = document.getElementById("umIntError");
      const saveBtn = document.getElementById("umIntSaveBtn");
      const showErr = msg => {
        if (!errEl) return;
        errEl.textContent = msg;
        errEl.style.display = msg ? "block" : "none";
      };
      showErr("");

      const roleVal = (backdrop.querySelector("input[name='umIntRole']:checked")?.value === "studio_admin") ? "studio_admin" : "staff";
      const collectedPerms = {};
      backdrop.querySelectorAll("[data-um-perm]").forEach(cb => {
        collectedPerms[cb.getAttribute("data-um-perm")] = roleVal === "studio_admin" ? true : !!cb.checked;
      });

      const intLoginId = document.getElementById("umIntUsername").value.trim();
      const intProfileName = document.getElementById("umIntProfileName").value.trim() || intLoginId;
      const payload = {
        docId: isEdit ? (a.docId || "") : "",
        role: roleVal,
        staffTitle: document.getElementById("umIntTitle").value.trim() || (roleVal === "studio_admin" ? "Administrator" : "Mitarbeiter"),
        studio: document.getElementById("umIntStudio").value || "Alle Studios",
        permissions: collectedPerms,
        categories: Array.from(backdrop.querySelectorAll("[data-um-category]:checked")).map(cb => cb.getAttribute("data-um-category")),
        firstName: document.getElementById("umIntFirst").value.trim(),
        lastName: document.getElementById("umIntLast").value.trim(),
        loginId: intLoginId,
        save_username: intLoginId.replace(/\s+/g, "").toLowerCase(),
        username: intLoginId,
        profileName: intProfileName,
        view_username: intProfileName,
        password: document.getElementById("umIntPassword").value,
        personnelNumber: document.getElementById("umIntPersonnelNo").value.trim(),
        email: document.getElementById("umIntEmail").value.trim(),
        phone: document.getElementById("umIntPhone").value.trim(),
        phoneLandline: document.getElementById("umIntLandline").value.trim(),
        notes: document.getElementById("umIntNotes").value.trim(),
        verified: document.getElementById("umIntVerified").checked,
        isBlocked: document.getElementById("umIntBlocked").checked
      };

      if (!payload.firstName || !payload.lastName || !payload.loginId || !payload.email) {
        showErr("Bitte Vorname, Nachname, Nutzername (Login-ID) und E-Mail ausfüllen.");
        return;
      }
      const intPw2 = document.getElementById("umIntPassword2").value;
      if (!isEdit || payload.password) {
        const problems = passwordProblems(payload.password);
        if (problems.length) {
          showErr("Passwort ungenügend, es fehlt: " + problems.join(", ") + ".");
          return;
        }
        if (payload.password !== intPw2) {
          showErr("Die beiden Passwörter sind nicht identisch.");
          return;
        }
      }

      if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Wird gespeichert…"; }

      try {
        if (isCloudReady() && typeof global.FKCloud.saveWebToolAdmin === "function") {
          const res = await global.FKCloud.saveWebToolAdmin(payload);
          if (!res.ok) {
            const msg = res.reason === "username_taken"
              ? "Dieser Nutzername (Login-ID) ist bereits vergeben."
              : (res.reason === "password_too_short" ? "Passwort muss mindestens 6 Zeichen lang sein." : "Speichern fehlgeschlagen.");
            showErr(msg);
            if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = isEdit ? "☁ Änderungen speichern" : "☁ Internen Nutzer anlegen"; }
            return;
          }
          if (res.admin && pendingStaffPhoto && typeof global.FKCloud.uploadStaffPhoto === "function") {
            const photoUrl = await global.FKCloud.uploadStaffPhoto(res.admin.docId || res.admin.uid, pendingStaffPhoto, payload.categories);
            if (photoUrl) res.admin.profilePicUrl = photoUrl;
          }
          if (res.admin) {
            const idx = state.internals.findIndex(x => (x.docId || x.uid) === (res.admin.docId || res.admin.uid));
            if (idx >= 0) state.internals[idx] = res.admin;
            else state.internals.unshift(res.admin);
          }
        } else {
          const now = Date.now();
          const saved = {
            docId: isEdit ? (a.docId || a.uid) : ("local_int_" + now),
            uid: isEdit ? a.uid : ((roleVal === "studio_admin" ? "WT-ADMIN-" : "WT-STAFF-") + now),
            profileName: payload.profileName,
            view_username: payload.profileName,
            save_username: payload.save_username,
            firstName: payload.firstName,
            lastName: payload.lastName,
            email: payload.email,
            phone: payload.phone,
            role: roleVal,
            staffTitle: payload.staffTitle,
            studio: payload.studio,
            isAdmin: roleVal === "studio_admin",
            isWebToolAdmin: true,
            verified: payload.verified,
            isBlocked: payload.isBlocked,
            permissions: collectedPerms,
        categories: Array.from(backdrop.querySelectorAll("[data-um-category]:checked")).map(cb => cb.getAttribute("data-um-category")),
            notes: payload.notes,
            createdAt: isEdit ? (a.createdAt || now) : now,
            lastLoginAt: isEdit ? (a.lastLoginAt || 0) : 0
          };
          if (isEdit) {
            const idx = state.internals.findIndex(x => (x.docId || x.uid) === (a.docId || a.uid));
            if (idx >= 0) state.internals[idx] = saved;
          } else {
            state.internals.unshift(saved);
          }
        }
        saveLocalCache();
        close();
        rerenderCurrent();
        showToast(isEdit
          ? `✓ Internes Konto „${payload.profileName}“ aktualisiert.`
          : `✓ Neuer interner Zugang „${payload.profileName}“ (${roleVal === "studio_admin" ? "Admin" : payload.staffTitle}) angelegt.`);
      } catch (err) {
        showErr("Cloud-Fehler: " + (err.message || err));
        if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = isEdit ? "☁ Änderungen speichern" : "☁ Internen Nutzer anlegen"; }
      }
    });
  }

  function bindModalEyeButtons(root) {
    root.querySelectorAll("[data-um-eye]").forEach(btn => {
      btn.addEventListener("click", () => {
        const inp = document.getElementById(btn.getAttribute("data-um-eye"));
        if (!inp) return;
        const show = inp.type === "password";
        inp.type = show ? "text" : "password";
        btn.innerHTML = show
          ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19M14.12 14.12A3 3 0 1 1 9.88 9.88"/><line x1="1" y1="1" x2="23" y2="23"/></svg>'
          : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
      });
    });
  }

  // =========================================================================
  // PUBLIC API
  // =========================================================================
  function renderOverview(container, ctx) {
    state.activeView = "uebersicht";
    state.activeContainer = container;
    state.activeCtx = ctx || {};
    ensureCurrentAdminSeeded(ctx);
    drawOverview(container, ctx || {});
    if (!state.loaded) refreshFromCloud(ctx || {}, true);
    else startRealtimeSubscriptions();
  }

  // Warnstufen: rot = dringend (offene Zahlungen), gelb = anschauen
  // (Status-Konflikte, z. B. doppelte E-Mail).
  function getWarningCounts() {
    const red = state.customers.filter(c => Number(c.openPayments || 0) > 0).length;
    const yellow = state.customers.filter(c => !!(c.accountStatusConflict || getCustomerStatusKey(c) === "unmigrated")).length;
    return { red, yellow, total: red + yellow };
  }
  function updateWarningBadge() {
    const el = document.getElementById("umWarnBadge");
    if (!el) return;
    const w = getWarningCounts();
    el.textContent = w.total > 0 ? String(w.total) : "";
    el.style.display = w.total > 0 ? "inline-flex" : "none";
    el.style.background = w.red > 0 ? "#dc2626" : "#eab308";
  }
  const EMAIL_PROVIDERS = {
    "gmail.com": { name: "Gmail", oauth: "Google", imap: "imap.gmail.com", imapPort: 993, smtp: "smtp.gmail.com", smtpPort: 465, hint: "Gmail braucht ein App-Passwort: Google-Konto → Sicherheit → 2-Faktor-Anmeldung einschalten → App-Passwoerter → neues App-Passwort fuer FitnessKind erzeugen und hier einfuegen. Nicht dein normales Google-Passwort." },
    "googlemail.com": { name: "Gmail", oauth: "Google", imap: "imap.gmail.com", imapPort: 993, smtp: "smtp.gmail.com", smtpPort: 465, hint: "Gmail braucht ein App-Passwort: Google-Konto → Sicherheit → 2-Faktor-Anmeldung einschalten → App-Passwoerter → neues App-Passwort fuer FitnessKind erzeugen und hier einfuegen." },
    "gmx.de": { name: "GMX", imap: "imap.gmx.net", imapPort: 993, smtp: "mail.gmx.net", smtpPort: 465, hint: "Bei GMX zuerst IMAP freischalten: GMX Postfach → Einstellungen → POP3/IMAP Abruf → IMAP aktivieren. Dann hier mit E-Mail-Adresse und Passwort verbinden." },
    "gmx.net": { name: "GMX", imap: "imap.gmx.net", imapPort: 993, smtp: "mail.gmx.net", smtpPort: 465, hint: "Bei GMX zuerst IMAP freischalten: GMX Postfach → Einstellungen → POP3/IMAP Abruf → IMAP aktivieren." },
    "web.de": { name: "WEB.DE", imap: "imap.web.de", imapPort: 993, smtp: "smtp.web.de", smtpPort: 587, hint: "Bei WEB.DE zuerst IMAP freischalten: Postfach → Einstellungen → POP3/IMAP → IMAP aktivieren." },
    "t-online.de": { name: "T-Online", imap: "secureimap.t-online.de", imapPort: 993, smtp: "securesmtp.t-online.de", smtpPort: 465, hint: "T-Online braucht ein eigenes E-Mail-Passwort aus dem Kundencenter, nicht das Login-Passwort: Kundencenter → E-Mail → Passwort fuer E-Mail-Programme setzen." },
    "vodafone.de": { name: "Vodafone", imap: "imap.vodafonemail.de", imapPort: 993, smtp: "smtp.vodafonemail.de", smtpPort: 465, hint: "Mit Vodafone E-Mail-Adresse und zugehoerigem Passwort verbinden." },
    "outlook.com": { name: "Outlook", oauth: "Microsoft", imap: "outlook.office365.com", imapPort: 993, smtp: "smtp.office365.com", smtpPort: 587, hint: "Outlook/Microsoft: Anmeldung ueber Microsoft, App-Passwort im Microsoft-Konto erzeugen, falls 2-Faktor aktiv ist." },
    "hotmail.com": { name: "Outlook", oauth: "Microsoft", imap: "outlook.office365.com", imapPort: 993, smtp: "smtp.office365.com", smtpPort: 587, hint: "Outlook/Microsoft: App-Passwort im Microsoft-Konto erzeugen, falls 2-Faktor aktiv ist." },
    "yahoo.de": { name: "Yahoo", imap: "imap.mail.yahoo.com", imapPort: 993, smtp: "smtp.mail.yahoo.com", smtpPort: 465, hint: "Yahoo braucht ein App-Passwort aus den Kontoeinstellungen." },
    "icloud.com": { name: "iCloud", imap: "imap.mail.me.com", imapPort: 993, smtp: "smtp.mail.me.com", smtpPort: 587, hint: "iCloud braucht ein app-spezifisches Passwort: appleid.apple.com → Anmeldung und Sicherheit → App-spezifische Passwoerter." }
  };
  function mailAge(dateStr) {
    const then = new Date(dateStr).getTime();
    if (!then) return { num: "–", unit: "" };
    const diff = Math.max(0, Date.now() - then);
    const units = [
      [365 * 24 * 3600e3, "Jahren", "Jahr"], [30 * 24 * 3600e3, "Monaten", "Monat"],
      [7 * 24 * 3600e3, "Wochen", "Woche"], [24 * 3600e3, "Tagen", "Tag"],
      [3600e3, "Stunden", "Stunde"], [60e3, "Minuten", "Minute"]
    ];
    for (const [ms, plural, singular] of units) {
      if (diff >= ms) {
        const num = Math.min(999, Math.floor(diff / ms));
        return { num: String(num), unit: num === 1 ? singular : plural };
      }
    }
    return { num: "0", unit: "Minuten" };
  }
  function renderEmailSetup(box) {
    box.innerHTML = `
      <div style="display:flex;gap:10px;margin-bottom:14px;align-items:center;">
        <button type="button" class="onboarding-btn-primary wt-preview-btn" id="umMailLoadBtn" style="font-size:16px;padding:12px 22px;">E-Mail-Tickets laden</button>
        <button type="button" class="bs-chip-btn" id="umMailConnectOpenBtn" style="font-size:16px;padding:12px 22px;">E-Mail-Konto verbinden</button>
      </div>
      <div id="umMailSearchWrap" style="display:none;margin-bottom:14px;">
        <div style="display:flex;gap:10px;">
          <select id="umMailSearchScope" style="font-size:16px;padding:12px;border:2px solid #dc2626;border-radius:14px;">
            <option value="alle">In allen Ordnern suchen</option>
            <option value="ordner">Nur im aktuellen Ordner</option>
            <option value="kunde">Nur Kunden</option>
            <option value="newsletter">Nur Newsletter</option>
            <option value="noreply">Nur No-Reply</option>
            <option value="gewinnspiel">Nur Gewinnspiel</option>
            <option value="spam">Nur Spam</option>
          </select>
          <input type="search" id="umMailSearch" placeholder="In E-Mails suchen: Absender, Betreff oder Inhalt…" style="flex:1;font-size:18px;padding:14px 18px;border:2px solid #dc2626;border-radius:14px;box-sizing:border-box;">
        </div>
      </div>
      <div id="umMailFilterBar" style="display:none;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:14px;">
        <strong>Filter:</strong>
        <select id="umMailAgeFilter" style="padding:10px;border-radius:10px;">
          <option value="">Alter: alle</option>
          <option value="1">Heute</option>
          <option value="7">Letzte 7 Tage</option>
          <option value="10">Aelter als 10 Tage</option>
          <option value="30">Aelter als 30 Tage</option>
          <option value="90">Aelter als 90 Tage</option>
        </select>
        <label>Von <input type="date" id="umMailDateFrom" style="padding:8px;border-radius:10px;"></label>
        <label>Bis <input type="date" id="umMailDateTo" style="padding:8px;border-radius:10px;"></label>
        <label><input type="checkbox" id="umMailOnlyUnread"> Nur ungelesene</label>
        <button type="button" class="bs-chip-btn" id="umMailFilterReset">Filter zuruecksetzen</button>
      </div>
      <div id="umMailTickets"></div>
      <div id="umMailConnectWrap" style="display:none;">
      <div style="position:relative;">
        <button type="button" id="umMailConnectCloseBtn" style="position:absolute;top:0;right:0;font-size:20px;background:none;border:none;cursor:pointer;">✕</button>
        <h3>E-Mail-Konto verbinden</h3>
        <p style="opacity:.8;">E-Mail-Adresse eingeben, Anbieter wird automatisch erkannt. Server und Ports fuellt das System selbst aus.</p>
        <label><strong>E-Mail-Adresse</strong></label>
        <input type="email" id="umMailAddr" placeholder="z. B. studio@gmail.com" style="width:100%;">
        <div id="umMailProvider" style="margin:10px 0;"></div>
        <div>
        <label><strong>Passwort / App-Passwort</strong></label>
        <input type="password" id="umMailPw" placeholder="Passwort eingeben" style="width:100%;" autocomplete="new-password">
        </div>
        <div id="umMailManual" style="display:none;margin-top:12px;">
          <label><strong>Eingangsserver (IMAP)</strong></label>
          <input type="text" id="umMailImap" placeholder="imap.beispiel.de" style="width:100%;">
          <label style="display:block;margin-top:8px;"><strong>Ausgangsserver (SMTP)</strong></label>
          <input type="text" id="umMailSmtp" placeholder="smtp.beispiel.de" style="width:100%;">
        </div>
        <div style="display:flex;gap:8px;margin-top:14px;">
          <button type="button" class="onboarding-btn-primary wt-preview-btn" id="umMailTestBtn">Verbindung testen und verbinden</button>
          <span id="umMailMsg" style="align-self:center;"></span>
        </div>
        <p style="opacity:.7;font-size:13px;margin-top:12px;">Das Passwort wird sicher gespeichert und nie im Klartext angezeigt. Nur Admins kommen an die Einrichtung.</p>
      </div>
      </div>`;
    const closeConnect = () => {
      const wrap = document.getElementById("umMailConnectWrap");
      if (wrap) wrap.style.display = "none";
    };
    document.getElementById("umMailConnectCloseBtn")?.addEventListener("click", closeConnect);
    document.getElementById("umMailConnectOpenBtn")?.addEventListener("click", () => {
      const wrap = document.getElementById("umMailConnectWrap");
      if (!wrap) return;
      wrap.style.display = "flex";
      wrap.style.position = "fixed"; wrap.style.inset = "0"; wrap.style.background = "rgba(0,0,0,.45)";
      wrap.style.zIndex = "9999"; wrap.style.alignItems = "center"; wrap.style.justifyContent = "center";
      const inner = wrap.firstElementChild;
      if (inner) {
        inner.style.background = "#fff"; inner.style.borderRadius = "16px"; inner.style.padding = "24px";
        inner.style.width = "min(920px,94vw)"; inner.style.height = "min(88vh,940px)";
        inner.style.overflowY = "auto"; inner.style.boxSizing = "border-box";
      }
      wrap.onclick = e => { if (e.target === wrap) closeConnect(); };
    });
    const addr = document.getElementById("umMailAddr");
    addr?.addEventListener("input", () => {
      const domain = (addr.value.split("@")[1] || "").trim().toLowerCase();
      const prov = EMAIL_PROVIDERS[domain];
      const info = document.getElementById("umMailProvider");
      const manual = document.getElementById("umMailManual");
      if (prov) {
        manual.style.display = "none";
        info.innerHTML = `<div style="border:1px solid #d1d5db;border-radius:10px;padding:12px;">
          <strong>${esc(prov.name)} erkannt</strong><br>
          ${prov.oauth
            ? `Verbindung ueber die offizielle ${esc(prov.oauth)}-Anmeldung: Du wirst zu ${esc(prov.oauth)} weitergeleitet, meldest dich dort an und bestaetigst den Zugriff. Kein Passwort in FitnessKind.`
            : `Eingang: ${esc(prov.imap)}:${prov.imapPort} · Ausgang: ${esc(prov.smtp)}:${prov.smtpPort}<p style="margin:8px 0 0;">${esc(prov.hint)}</p>`}
          </div>`;
        const pwLabel = document.getElementById("umMailPw");
        if (pwLabel) pwLabel.closest("div").style.display = prov.oauth ? "none" : "";
        const testBtn = document.getElementById("umMailTestBtn");
        if (testBtn) testBtn.textContent = prov.oauth ? `Mit ${prov.oauth} verbinden` : "Verbindung testen und verbinden";
      } else if (domain) {
        manual.style.display = "block";
        info.innerHTML = `<p style="opacity:.8;">Anbieter nicht in der Vorlage, Server bitte manuell eintragen. Die stehen in der Hilfe deines Anbieters unter IMAP/SMTP.</p>`;
      } else {
        manual.style.display = "none";
        info.innerHTML = "";
      }
    });
    document.getElementById("umMailLoadBtn")?.addEventListener("click", async () => {
      const box = document.getElementById("umMailTickets");
      box.innerHTML = "Lade…";
      try {
        const res = await fetch("http://localhost:8765/api/mail/tickets");
        const data = await res.json();
        if (!data.ok) { box.innerHTML = esc(data.error || "Fehler"); return; }
        if (!data.tickets.length) { box.innerHTML = "Keine Mails im Posteingang."; return; }
        const cats = [
          ["kunde", "Kunden"], ["newsletter", "Newsletter"], ["noreply", "No-Reply"],
          ["gewinnspiel", "Gewinnspiel"], ["spam", "Spam"], ["alle", "Alle"]
        ];
        const counts = {};
        data.tickets.forEach(tk => { counts[tk.category || "kunde"] = (counts[tk.category || "kunde"] || 0) + 1; });
        box.innerHTML = `<div style="display:grid;grid-template-columns:200px 1fr 1.2fr;gap:0;border:1px solid #d1d5db;border-radius:12px;overflow:hidden;min-height:480px;">
          <div style="border-right:1px solid #d1d5db;padding:12px;">
            <div style="font-weight:700;margin-bottom:8px;">Ordner</div>
            ${cats.map(([key, label]) => `<div data-um-mail-cat="${key}" style="padding:8px;border-radius:8px;cursor:pointer;${key === "kunde" ? "background:#fee2e2;font-weight:700;" : ""}">${label} (${key === "alle" ? data.tickets.length : (counts[key] || 0)})</div>`).join("")}
            <hr>
            <div style="padding:6px 8px;opacity:.75;">Offen</div>
            <div style="padding:6px 8px;opacity:.75;">In Bearbeitung</div>
            <div style="padding:6px 8px;opacity:.75;">Beantwortet</div>
            <div style="padding:6px 8px;opacity:.75;">Erledigt</div>
            <div data-um-mail-trash-folder="1" style="padding:8px;border-radius:8px;cursor:pointer;">Papierkorb</div>
          </div>
          <div id="umMailList" style="border-right:1px solid #d1d5db;overflow-y:auto;max-height:640px;scrollbar-width:thin;"></div>
          <div id="umMailDetail" style="padding:16px;overflow-y:auto;max-height:640px;">
            <p style="opacity:.75;">Mail links auswaehlen.</p>
          </div>
        </div>`;
        const renderMailList = cat => {
          const list = document.getElementById("umMailList");
          const items = data.tickets.filter(tk => cat === "alle" || (tk.category || "kunde") === cat);
          list.innerHTML = items.length ? items.map(tk => `<div data-um-mail-id="${esc(tk.id)}" style="padding:10px 150px 10px 12px;border-bottom:2px solid #9ca3af;cursor:pointer;position:relative;">
              <div style="display:flex;justify-content:space-between;gap:8px;">
                <strong>${esc(tk.subject || "(kein Betreff)")}</strong>

              </div>
              <div style="opacity:.75;font-size:13px;">${esc(tk.from)}</div>
              <div style="opacity:.85;font-size:13px;">${esc(tk.snippet)}</div>
              <div style="position:absolute;right:0;top:0;bottom:0;display:flex;background:#111827;color:#fff;border-radius:12px 0 0 12px;overflow:hidden;">
                <div style="display:flex;flex-direction:column;justify-content:space-around;padding:6px 8px;border-right:1px solid rgba(255,255,255,.25);">
                  <button type="button" data-um-mail-edit="${esc(tk.id)}" title="Bearbeiten / Antworten" style="background:none;border:none;cursor:pointer;font-size:16px;color:#fff;">✎</button>
                  <button type="button" data-um-mail-info="${esc(tk.id)}" title="Info" style="background:none;border:none;cursor:pointer;font-size:16px;color:#fff;">ⓘ</button>
                  <button type="button" data-um-mail-trash="${esc(tk.id)}" title="In Papierkorb" style="background:none;border:none;cursor:pointer;font-size:16px;color:#fff;">🗑</button>
                </div>
                <div data-um-mail-age="${esc(tk.date)}" style="display:flex;flex-direction:column;justify-content:center;padding:6px 10px;text-align:center;line-height:1.15;min-width:64px;">
                  <div style="font-size:11px;opacity:.85;">vor</div>
                  <div data-age-num style="font-size:20px;font-weight:800;">${mailAge(tk.date).num}</div>
                  <div data-age-unit style="font-size:11px;opacity:.85;">${mailAge(tk.date).unit}</div>
                </div>
              </div></div>`).join("")
            : `<p style="padding:12px;opacity:.75;">Keine Mails in diesem Ordner.</p>`;
          bindMailRows();
        };
        box.querySelectorAll("[data-um-mail-cat]").forEach(el => {
          el.addEventListener("click", () => {
            box.querySelectorAll("[data-um-mail-cat]").forEach(x => { x.style.background = ""; x.style.fontWeight = ""; });
            el.style.background = "#fee2e2"; el.style.fontWeight = "700";
            renderMailList(el.getAttribute("data-um-mail-cat"));
          });
        });
        const markSelected = id => {
          box.querySelectorAll("[data-um-mail-id]").forEach(r => {
            const sel = r.getAttribute("data-um-mail-id") === id;
            r.style.borderTop = sel ? "2px solid #dc2626" : "";
            r.style.borderBottom = sel ? "2px solid #dc2626" : "2px solid #9ca3af";
            r.style.background = sel ? "#fef2f2" : "";
          });
        };
        const bindMailRows = () => {
        box.querySelectorAll("[data-um-mail-trash]").forEach(btn => {
          btn.addEventListener("click", async e => {
            e.stopPropagation();
            markSelected(btn.getAttribute("data-um-mail-trash"));
            const detail = document.getElementById("umMailDetail");
            const tk = data.tickets.find(x => x.id === btn.getAttribute("data-um-mail-trash"));
            detail.innerHTML = `
              <h3 style="margin-top:0;">Mail wirklich loeschen?</h3>
              <p><strong>${esc(tk ? tk.subject : "")}</strong></p>
              <p style="opacity:.8;">Die Mail landet im Papierkorb, auch in Gmail. Dort bleibt sie 30 Tage und kann zurueckgeholt werden.</p>
              <div style="display:flex;gap:10px;margin-top:16px;">
                <button type="button" class="onboarding-btn-primary wt-preview-btn" id="umMailTrashYes">Ja, in Papierkorb</button>
                <button type="button" class="bs-chip-btn" id="umMailTrashNo">Abbrechen</button>
              </div>`;
            document.getElementById("umMailTrashNo")?.addEventListener("click", () => {
              detail.innerHTML = `<p style="opacity:.75;">Abgebrochen, nichts geloescht.</p>`;
            });
            document.getElementById("umMailTrashYes")?.addEventListener("click", async () => {
              const res = await fetch("http://localhost:8765/api/mail/trash/" + encodeURIComponent(btn.getAttribute("data-um-mail-trash")), { method: "POST" });
              const d = await res.json();
              if (d.ok) {
                const row = btn.closest("[data-um-mail-id]");
                if (row) {
                  row.style.transition = "transform .45s ease, opacity .45s ease, height .45s ease, padding .45s ease";
                  row.style.height = row.offsetHeight + "px";
                  requestAnimationFrame(() => {
                    row.style.transform = "translateX(-110%)";
                    row.style.opacity = "0";
                    setTimeout(() => {
                      row.style.height = "0"; row.style.paddingTop = "0"; row.style.paddingBottom = "0";
                      row.style.overflow = "hidden";
                      setTimeout(() => {
                        row.remove();
                        const tk2 = data.tickets.find(x => x.id === btn.getAttribute("data-um-mail-trash"));
                        if (tk2) {
                          data.tickets = data.tickets.filter(x => x.id !== tk2.id);
                          box.querySelectorAll("[data-um-mail-cat]").forEach(el => {
                            const key = el.getAttribute("data-um-mail-cat");
                            const label = el.textContent.replace(/\s*\(\d+\)$/, "");
                            const n = key === "alle" ? data.tickets.length
                              : data.tickets.filter(x => (x.category || "kunde") === key).length;
                            el.textContent = `${label} (${n})`;
                          });
                        }
                      }, 460);
                    }, 460);
                  });
                }
                detail.innerHTML = `<p>✓ Mail ist im Papierkorb.</p>`;
              } else detail.innerHTML = `<p>${esc(d.error || "Loeschen fehlgeschlagen")}</p>`;
            });
          });
        });
        box.querySelectorAll("[data-um-mail-info]").forEach(btn => {
          btn.addEventListener("click", e => {
            e.stopPropagation();
            markSelected(btn.getAttribute("data-um-mail-info"));
            const tk = data.tickets.find(x => x.id === btn.getAttribute("data-um-mail-info"));
            if (!tk) return;
            const detail = document.getElementById("umMailDetail");
            const addr = (tk.from.match(/<([^>]+)>/) || [null, tk.from])[1];
            const domain = (addr.split("@")[1] || "").toLowerCase();
            const privateDomains = ["gmail.com","gmx.de","gmx.net","web.de","t-online.de","vodafone.de","outlook.com","hotmail.com","yahoo.de","icloud.com"];
            const senderType = privateDomains.includes(domain) ? "Private E-Mail-Adresse" : `Unternehmen / Organisation (${domain})`;
            const spamHint = ["spam","gewinnspiel","newsletter","noreply"].includes(tk.category)
              ? `<div style="background:#fef3c7;border:1px solid #f59e0b;border-radius:10px;padding:10px;margin-top:12px;"><strong>Hinweis:</strong> Diese Mail wurde als ${esc(tk.category)} einsortiert und wirkt nicht wie eine echte Kundenanfrage.</div>` : "";
            detail.innerHTML = `
              <h3 style="margin-top:0;">Info zur E-Mail</h3>
              <table style="width:100%;border-collapse:collapse;">
                ${[
                  ["Absender", esc(tk.from)],
                  ["E-Mail-Adresse", esc(addr)],
                  ["Art", esc(senderType)],
                  ["Betreff", esc(tk.subject || "(kein Betreff)")],
                  ["Gesendet am", esc(new Date(tk.date).toLocaleString("de-DE", { timeZone: "Europe/Berlin", weekday: "long", day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })) + " Uhr (Mitteleuropäische Zeit)" + `<div style="margin-top:4px;opacity:.8;">Das war vor: <span data-um-mail-counter="${esc(tk.date)}"></span></div>`],
                  ["Ordner", esc(tk.category || "kunde")],
                  ["Erste Zeile", esc(tk.snippet)]
                ].map(([k, v]) => `<tr><td style="border:1px solid #d1d5db;padding:10px;font-weight:700;width:170px;vertical-align:top;">${k}</td><td style="border:1px solid #d1d5db;padding:10px;">${v}</td></tr>`).join("")}
              </table>${spamHint}`;
            const counterEl = detail.querySelector("[data-um-mail-counter]");
            if (counterEl) {
              const then = new Date(tk.date).getTime();
              const diff = Math.max(0, Date.now() - then);
              const days = Math.floor(diff / 86400e3);
              counterEl.textContent = days > 99 ? "99+ Tagen"
                : days >= 1 ? `${days} ${days === 1 ? "Tag" : "Tagen"}`
                : Math.floor(diff / 3600e3) >= 1 ? `${Math.floor(diff / 3600e3)} Stunden`
                : `${Math.floor(diff / 60e3)} Minuten`;
            }
          });
        });
        box.querySelectorAll("[data-um-mail-edit]").forEach(btn => {
          btn.addEventListener("click", e => {
            e.stopPropagation();
            markSelected(btn.getAttribute("data-um-mail-edit"));
            btn.closest("[data-um-mail-id]")?.click();
          });
        });
        box.querySelectorAll("[data-um-mail-id]").forEach(row => {
          row.addEventListener("click", async () => {
            markSelected(row.getAttribute("data-um-mail-id"));
            box.querySelectorAll("[data-um-mail-id]").forEach(r => {
              r.style.borderTop = r === row ? "2px solid #dc2626" : "";
              r.style.borderBottom = r === row ? "2px solid #dc2626" : "2px solid #9ca3af";
              r.style.background = r === row ? "#fef2f2" : "";
            });
            const detail = document.getElementById("umMailDetail");
            detail.innerHTML = "Lade…";
            try {
              const res2 = await fetch("http://localhost:8765/api/mail/ticket/" + encodeURIComponent(row.getAttribute("data-um-mail-id")));
              const d2 = await res2.json();
              if (!d2.ok) { detail.innerHTML = esc(d2.error || "Fehler"); return; }
              const tk = d2.ticket;
              detail.style.display = "flex";
              detail.style.flexDirection = "column";
              detail.style.overflow = "hidden";
              detail.innerHTML = `
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex:0 0 auto;">
                  <h3 style="margin-top:0;">${esc(tk.subject || "(kein Betreff)")}</h3>
                  <span style="white-space:nowrap;">
                    <button type="button" id="umMailBodyBtn" title="E-Mail-Inhalt" style="width:44px;height:44px;border-radius:50%;border:2px solid #dc2626;background:#111827;color:#fff;cursor:pointer;font-size:20px;">🗎</button>
                    <button type="button" id="umMailAttachBtn" title="Anhaenge" style="width:44px;height:44px;border-radius:50%;border:2px solid #9ca3af;background:#e5e7eb;color:#6b7280;cursor:pointer;font-size:20px;opacity:.55;">📎</button>
                    <button type="button" id="umMailCollapseBtn" title="Mail ein-/ausklappen" style="width:44px;height:44px;border-radius:50%;border:2px solid #111827;background:#111827;color:#fff;cursor:pointer;font-size:20px;">▾</button>
                  </span>
                </div>
                <div style="opacity:.75;font-size:13px;">Von: ${esc(tk.from)} · ${esc(new Date(tk.date).toLocaleString("de-DE", { timeZone: "Europe/Berlin", weekday: "long", day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }))} Uhr (Mitteleuropäische Zeit) · <span data-um-mail-counter="${esc(tk.date)}"></span></div>
                <div id="umMailBodyWrap" style="margin-top:14px;flex:1 1 auto;overflow-y:auto;min-height:120px;"></div>
                <div style="flex:0 0 auto;">
                <hr>
                <label><strong>Antworten</strong></label>
                <textarea id="umMailReplyBody" rows="5" style="width:100%;"></textarea>
                <div style="display:flex;gap:8px;margin-top:10px;">
                  <button type="button" class="onboarding-btn-primary wt-preview-btn" id="umMailReplyBtn">Antwort senden</button>
                  <span id="umMailReplyMsg" style="align-self:center;"></span>
                </div>
                </div>`;
              const bodyWrap = document.getElementById("umMailBodyWrap");
              if (tk.html) {
                const frame = document.createElement("iframe");
                frame.style.cssText = "width:100%;min-height:420px;border:1px solid #e5e7eb;border-radius:10px;background:#fff;";
                frame.setAttribute("sandbox", "allow-popups allow-same-origin");
                bodyWrap.appendChild(frame);
                const doc = frame.contentDocument;
                doc.open(); doc.write(tk.html); doc.close();
                doc.querySelectorAll("a[href]").forEach(a => {
                  a.addEventListener("click", ev => {
                    ev.preventDefault();
                    const href = a.getAttribute("href");
                    if (window.confirm(`Du wirst jetzt auf eine Webseite weitergeleitet:\n${href}\n\nWillst du das wirklich?`)) {
                      window.open(href, "_blank", "noopener");
                    }
                  });
                });
              } else {
                bodyWrap.innerHTML = `<pre style="white-space:pre-wrap;font-family:inherit;">${esc(tk.body)}</pre>`;
              }
              let showingAttachments = false;
              const renderBody = () => {
                const wrap = document.getElementById("umMailBodyWrap");
                wrap.innerHTML = "";
                if (tk.html) {
                  const frame = document.createElement("iframe");
                  frame.style.cssText = "width:100%;min-height:420px;border:1px solid #e5e7eb;border-radius:10px;background:#fff;";
                  frame.setAttribute("sandbox", "allow-popups allow-same-origin");
                  wrap.appendChild(frame);
                  const doc = frame.contentDocument;
                  doc.open(); doc.write(tk.html); doc.close();
                  doc.querySelectorAll("a[href]").forEach(a => {
                    a.addEventListener("click", ev => {
                      ev.preventDefault();
                      const href = a.getAttribute("href");
                      if (window.confirm(`Du wirst jetzt auf eine Webseite weitergeleitet:\n${href}\n\nWillst du das wirklich?`)) {
                        window.open(href, "_blank", "noopener");
                      }
                    });
                  });
                } else {
                  wrap.innerHTML = `<pre style="white-space:pre-wrap;font-family:inherit;">${esc(tk.body)}</pre>`;
                }
              };
              document.getElementById("umMailCollapseBtn")?.addEventListener("click", e => {
                const wrap = document.getElementById("umMailBodyWrap");
                const collapsed = wrap.style.display === "none";
                wrap.style.display = collapsed ? "" : "none";
                e.currentTarget.textContent = collapsed ? "▾" : "▸";
              });
              const setViewButtons = attachmentsActive => {
                const bodyBtn = document.getElementById("umMailBodyBtn");
                const attachBtn = document.getElementById("umMailAttachBtn");
                const active = "border:2px solid #dc2626;background:#111827;color:#fff;opacity:1;";
                const inactive = "border:2px solid #9ca3af;background:#e5e7eb;color:#6b7280;opacity:.55;";
                if (bodyBtn) bodyBtn.style.cssText = `width:44px;height:44px;border-radius:50%;cursor:pointer;font-size:20px;${attachmentsActive ? inactive : active}`;
                if (attachBtn) attachBtn.style.cssText = `width:44px;height:44px;border-radius:50%;cursor:pointer;font-size:20px;${attachmentsActive ? active : inactive}`;
              };
              document.getElementById("umMailBodyBtn")?.addEventListener("click", () => {
                if (!showingAttachments) return;
                showingAttachments = false;
                setViewButtons(false);
                renderBody();
              });
              document.getElementById("umMailAttachBtn")?.addEventListener("click", () => {
                setViewButtons(!showingAttachments);
                const wrap = document.getElementById("umMailBodyWrap");
                showingAttachments = !showingAttachments;
                if (showingAttachments) {
                  const list = (tk.attachments || []);
                  wrap.innerHTML = list.length ? list.map(a => `<div data-um-attach="${esc(a.attachmentId)}" data-um-attach-name="${esc(a.name)}" data-um-attach-type="${esc(a.type)}" style="display:flex;justify-content:space-between;padding:12px;border:1px solid #d1d5db;border-radius:10px;margin-bottom:8px;cursor:pointer;">
                    <span>📎 <strong>${esc(a.name)}</strong></span>
                    <span style="opacity:.75;">${esc(a.type)} · ${Math.max(1, Math.round(a.size / 1024))} KB · oeffnet in neuem Tab</span></div>`).join("")
                    : `<p style="opacity:.75;">Keine Anhaenge in dieser Mail.</p>`;
                  wrap.querySelectorAll("[data-um-attach]").forEach(item => {
                    item.addEventListener("click", () => {
                      const name = item.getAttribute("data-um-attach-name");
                      if (!window.confirm(`Der Anhang "${name}" oeffnet sich in einem neuen Tab.\n\nWillst du das wirklich?`)) return;
                      const url = `http://localhost:8765/api/mail/attachment/${encodeURIComponent(tk.id)}/${encodeURIComponent(item.getAttribute("data-um-attach"))}?name=${encodeURIComponent(name)}&type=${encodeURIComponent(item.getAttribute("data-um-attach-type"))}`;
                      window.open(url, "_blank", "noopener");
                    });
                  });
                } else {
                  renderBody();
                }
              });
              document.getElementById("umMailReplyBtn")?.addEventListener("click", async () => {
                const body = document.getElementById("umMailReplyBody").value.trim();
                const msg = document.getElementById("umMailReplyMsg");
                if (!body) { msg.textContent = "Bitte Antwort eingeben."; return; }
                const to = (tk.from.match(/<([^>]+)>/) || [null, tk.from])[1];
                const res3 = await fetch("http://localhost:8765/api/mail/reply", {
                  method: "POST", headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ to, subject: "Re: " + (tk.subject || ""), body, threadId: tk.threadId })
                });
                const d3 = await res3.json();
                msg.textContent = d3.ok ? "✓ Gesendet" : (d3.error || "Senden fehlgeschlagen");
              });
            } catch (_) { detail.innerHTML = "Mail-Dienst nicht erreichbar."; }
          });
        });
        };
        renderMailList("kunde");
        box.querySelector("[data-um-mail-trash-folder]")?.addEventListener("click", async () => {
          const list = document.getElementById("umMailList");
          list.innerHTML = `<p style="padding:12px;">Lade Papierkorb…</p>`;
          try {
            const res = await fetch("http://localhost:8765/api/mail/tickets?label=TRASH");
            const d = await res.json();
            if (!d.ok) { list.innerHTML = `<p style="padding:12px;">${esc(d.error || "Fehler")}</p>`; return; }
            data.tickets = d.tickets;
            renderMailList("alle");
            updateAges();
          } catch (_) { list.innerHTML = `<p style="padding:12px;">Mail-Dienst nicht erreichbar.</p>`; }
        });
        const loadBtn = document.getElementById("umMailLoadBtn");
        const connectBtn = document.getElementById("umMailConnectOpenBtn");
        if (loadBtn) loadBtn.style.display = "none";
        if (connectBtn) connectBtn.style.display = "none";
        const searchWrap = document.getElementById("umMailSearchWrap");
        if (searchWrap) searchWrap.style.display = "block";
        const filterBar = document.getElementById("umMailFilterBar");
        if (filterBar) filterBar.style.display = "flex";
        let currentCat = "kunde";
        box.querySelectorAll("[data-um-mail-cat]").forEach(el => {
          el.addEventListener("click", () => { currentCat = el.getAttribute("data-um-mail-cat"); });
        });
        const applySearch = () => {
          const q = document.getElementById("umMailSearch").value.trim().toLowerCase();
          const scope = document.getElementById("umMailSearchScope").value;
          const cat = scope === "alle" ? "alle" : scope === "ordner" ? currentCat : scope;
          box.querySelectorAll("[data-um-mail-cat]").forEach(x => {
            const sel = x.getAttribute("data-um-mail-cat") === cat;
            x.style.background = sel ? "#fee2e2" : "";
            x.style.fontWeight = sel ? "700" : "";
          });
          renderMailList(cat);
          const list = document.getElementById("umMailList");
          const rows = Array.from(list.querySelectorAll("[data-um-mail-id]"));
          const ageVal = document.getElementById("umMailAgeFilter")?.value || "";
          const fromVal = document.getElementById("umMailDateFrom")?.value || "";
          const toVal = document.getElementById("umMailDateTo")?.value || "";
          const onlyUnread = document.getElementById("umMailOnlyUnread")?.checked;
          let visible = 0;
          rows.forEach(row => {
            const tk = data.tickets.find(x => x.id === row.getAttribute("data-um-mail-id"));
            const then = tk ? new Date(tk.date).getTime() : 0;
            let show = !q || row.textContent.toLowerCase().includes(q);
            if (show && ageVal) {
              const days = (Date.now() - then) / 86400e3;
              show = ageVal === "1" ? days < 1 : ageVal === "7" ? days < 7 : days > Number(ageVal);
            }
            if (show && fromVal) show = then >= new Date(fromVal).getTime();
            if (show && toVal) show = then <= new Date(toVal).getTime() + 86400e3;
            if (show && onlyUnread) show = !!(tk && tk.unread);
            row.style.display = show ? "" : "none";
            if (show) visible++;
          });
          let empty = list.querySelector("[data-um-mail-empty]");
          if (!visible) {
            if (!empty) {
              empty = document.createElement("p");
              empty.setAttribute("data-um-mail-empty", "1");
              empty.style.cssText = "padding:16px;opacity:.75;";
              list.appendChild(empty);
            }
            empty.textContent = q ? `Keine Ergebnisse für „${q}“ gefunden.` : "Keine Mails für diesen Filter gefunden.";
          } else if (empty) empty.remove();
          if (!q) {
            rows.sort((a, b) => a.textContent.localeCompare(b.textContent, "de"))
              .forEach(r => list.appendChild(r));
          }
          updateAges();
        };
        document.getElementById("umMailSearch")?.addEventListener("input", applySearch);
        document.getElementById("umMailSearchScope")?.addEventListener("change", applySearch);
        ["umMailAgeFilter","umMailDateFrom","umMailDateTo","umMailOnlyUnread"].forEach(id => {
          document.getElementById(id)?.addEventListener("change", applySearch);
        });
        document.getElementById("umMailFilterReset")?.addEventListener("click", () => {
          document.getElementById("umMailAgeFilter").value = "";
          document.getElementById("umMailDateFrom").value = "";
          document.getElementById("umMailDateTo").value = "";
          document.getElementById("umMailOnlyUnread").checked = false;
          applySearch();
        });
        const updateAges = () => {
          box.querySelectorAll("[data-um-mail-age]").forEach(el => {
            const then = new Date(el.getAttribute("data-um-mail-age")).getTime();
            if (!then) return;
            let diff = Math.max(0, Date.now() - then);
            const units = [
              [365 * 24 * 3600e3, "Jahren", "Jahr"], [30 * 24 * 3600e3, "Monaten", "Monat"],
              [7 * 24 * 3600e3, "Wochen", "Woche"], [24 * 3600e3, "Tagen", "Tag"],
              [3600e3, "Stunden", "Stunde"], [60e3, "Minuten", "Minute"]
            ];
            let num = 0, unit = "Minuten";
            for (const [ms, plural, singular] of units) {
              if (diff >= ms) { num = Math.min(999, Math.floor(diff / ms)); unit = num === 1 ? singular : plural; break; }
            }
            const n = el.querySelector("[data-age-num]"); const u = el.querySelector("[data-age-unit]");
            if (n) n.textContent = String(num);
            if (u) u.textContent = unit;
          });
        };
        const updateCounters = () => {
          box.querySelectorAll("[data-um-mail-counter]").forEach(el => {
            const then = new Date(el.getAttribute("data-um-mail-counter")).getTime();
            if (!then) return;
            const diff = Math.max(0, Date.now() - then);
            const days = Math.floor(diff / 86400e3);
            if (days > 99) { el.textContent = "vor 99+ Tagen"; return; }
            if (days >= 1) { el.textContent = `vor ${days} ${days === 1 ? "Tag" : "Tagen"}`; return; }
            const hours = Math.floor(diff / 3600e3);
            if (hours >= 1) { el.textContent = `vor ${hours} ${hours === 1 ? "Stunde" : "Stunden"}`; return; }
            const mins = Math.floor(diff / 60e3);
            el.textContent = `vor ${mins} ${mins === 1 ? "Minute" : "Minuten"}`;
          });
        };
        const origUpdateAges = updateAges;
        updateAges(); updateCounters();
        setInterval(() => { updateAges(); updateCounters(); }, 30000);
      } catch (_) {
        box.innerHTML = "Mail-Dienst nicht erreichbar. Laeuft er auf Port 8765?";
      }
    });
    document.getElementById("umMailTestBtn")?.addEventListener("click", () => {
      const msg = document.getElementById("umMailMsg");
      if (!addr.value.includes("@")) { msg.textContent = "Bitte gueltige E-Mail-Adresse eingeben."; return; }
      const domain = (addr.value.split("@")[1] || "").trim().toLowerCase();
      const prov = EMAIL_PROVIDERS[domain];
      if (prov && prov.oauth) {
        if (prov.oauth === "Google") {
          window.open("http://localhost:8765/oauth/google/start", "_blank");
          msg.textContent = "Google-Anmeldung geoeffnet. Danach hier Tickets laden.";
        } else {
          msg.textContent = `Weiterleitung zu ${prov.oauth} kommt als naechster Anbieter.`;
        }
        return;
      }
      if (!document.getElementById("umMailPw").value) { msg.textContent = "Bitte Passwort eingeben."; return; }
      msg.textContent = "Einrichtung gespeichert. Verbindungstest laeuft ueber den Mail-Dienst, sobald er verbunden ist.";
    });
  }


  const CLASSIC_CHAT_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏", "🔥"];
  const EDITOR_STICKER_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏", "🔥", "💪", "🎉", "👏", "💯", "😎"];

  function openEmojiPickerModal(title, onPick) {
    const old = document.getElementById("umFullEmojiModal");
    if (old) old.remove();
    const catObj = global.FKEmojiCatalog || {};
    const categories = Array.isArray(catObj.categories) && catObj.categories.length
      ? catObj.categories
      : [{ id: -1, icon: "🔎", label: "Alle" }];
    const allItems = Array.isArray(catObj.items) && catObj.items.length
      ? catObj.items
      : EDITOR_STICKER_EMOJIS.map(em => [em, 0, em]);

    let activeCat = -1;
    let query = "";

    const wrap = document.createElement("div");
    wrap.id = "umFullEmojiModal";
    wrap.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.68);z-index:10020;display:flex;align-items:center;justify-content:center;padding:16px;";
    wrap.innerHTML = `
      <div style="width:100%;max-width:460px;max-height:82vh;background:#111827;color:#fff;border:1px solid rgba(255,255,255,.16);border-radius:18px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,.6);">
        <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid rgba(255,255,255,.1);">
          <strong style="font-size:15px;">${esc(title || "Emoji auswählen")}</strong>
          <button type="button" id="umFullEmClose" style="background:none;border:none;color:#9CA3AF;font-size:20px;cursor:pointer;padding:0 4px;">✕</button>
        </div>
        <div style="padding:10px 14px 6px;">
          <input id="umFullEmSearch" type="text" placeholder="Emoji suchen (z. B. Herz, Hund, Flagge)..."
            style="width:100%;box-sizing:border-box;border-radius:18px;border:1px solid #374151;background:#1F2937;color:#fff;padding:9px 14px;font-size:13px;outline:none;">
        </div>
        <div id="umFullEmCats" style="display:flex;gap:6px;padding:6px 14px 10px;overflow-x:auto;border-bottom:1px solid rgba(255,255,255,.08);">
          ${categories.map(c => `
            <button type="button" data-em-cat="${c.id}"
              style="white-space:nowrap;border:none;border-radius:14px;padding:5px 10px;font-size:12px;cursor:pointer;background:${c.id === -1 ? "#dc2626" : "#1F2937"};color:${c.id === -1 ? "#fff" : "#D1D5DB"};">
              ${c.id === -1 ? esc(c.label) : `${esc(c.icon)} ${esc(c.label)}`}
            </button>`).join("")}
        </div>
        <div id="umFullEmGrid" style="flex:1;overflow-y:auto;padding:10px 12px;display:grid;grid-template-columns:repeat(auto-fill,minmax(42px,1fr));gap:4px;align-content:start;"></div>
      </div>`;
    document.body.appendChild(wrap);

    const grid = wrap.querySelector("#umFullEmGrid");
    const searchEl = wrap.querySelector("#umFullEmSearch");
    const catBtns = wrap.querySelectorAll("[data-em-cat]");

    const renderGrid = () => {
      const q = query.trim().toLowerCase();
      const matches = [];
      for (let i = 0; i < allItems.length; i++) {
        const row = allItems[i];
        if (activeCat !== -1 && row[1] !== activeCat) continue;
        if (q && !String(row[2] || "").includes(q) && !String(row[0]).includes(q)) continue;
        matches.push(row);
      }
      if (!matches.length) {
        grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:28px 8px;color:#9CA3AF;font-size:13px;">Kein passendes Emoji gefunden.</div>`;
        return;
      }
      grid.innerHTML = matches.map(r =>
        `<button type="button" data-pick-em="${esc(r[0])}" title="${esc(r[2] || "")}"
          style="background:transparent;border:none;border-radius:10px;font-size:24px;height:42px;cursor:pointer;display:flex;align-items:center;justify-content:center;">${esc(r[0])}</button>`
      ).join("");
    };

    catBtns.forEach(btn => {
      btn.addEventListener("click", () => {
        activeCat = Number(btn.getAttribute("data-em-cat"));
        catBtns.forEach(b => {
          const isAct = Number(b.getAttribute("data-em-cat")) === activeCat;
          b.style.background = isAct ? "#dc2626" : "#1F2937";
          b.style.color = isAct ? "#fff" : "#D1D5DB";
        });
        renderGrid();
      });
    });

    searchEl.addEventListener("input", () => {
      query = searchEl.value || "";
      renderGrid();
    });

    grid.addEventListener("click", ev => {
      const btn = ev.target.closest("[data-pick-em]");
      if (!btn) return;
      const em = btn.getAttribute("data-pick-em");
      wrap.remove();
      if (typeof onPick === "function") onPick(em);
    });

    wrap.addEventListener("click", ev => {
      if (ev.target === wrap) wrap.remove();
    });
    wrap.querySelector("#umFullEmClose").addEventListener("click", () => wrap.remove());

    renderGrid();
    setTimeout(() => searchEl.focus(), 30);
  }

  function formatMbProgressText(transferred, total, pct) {
    const mb = 1024 * 1024;
    const tr = (Number(transferred || 0) / mb).toFixed(2).replace(".", ",");
    const tot = (Number(total || transferred || 0) / mb).toFixed(2).replace(".", ",");
    return `${tr} MB von ${tot} MB (${Math.max(0, Math.min(100, Math.round(pct || 0)))} %)`;
  }

  function renderOverlaySvgHtml(overlayJson) {
    if (!overlayJson) return "";
    try {
      const data = typeof overlayJson === "string" ? JSON.parse(overlayJson) : overlayJson;
      const strokes = Array.isArray(data.strokes) ? data.strokes : [];
      const items = Array.isArray(data.items) ? data.items : [];
      if (!strokes.length && !items.length) return "";
      const strokeEls = strokes.map(s => {
        const pts = (s.points || []).map(p => `${(p[0] * 100).toFixed(2)},${(p[1] * 100).toFixed(2)}`).join(" ");
        return `<polyline fill="none" stroke="${esc(s.color || "#ff0000")}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" points="${pts}" />`;
      }).join("");
      const itemEls = items.map(it => {
        const x = ((it.x ?? 0.5) * 100).toFixed(2) + "%";
        const y = ((it.y ?? 0.5) * 100).toFixed(2) + "%";
        if (it.kind === "emoji") {
          return `<div style="position:absolute;left:${x};top:${y};transform:translate(-50%,-50%);font-size:28px;pointer-events:none;">${esc(it.text || "")}</div>`;
        }
        return `<div style="position:absolute;left:${x};top:${y};transform:translate(-50%,-50%);background:rgba(0,0,0,.6);color:${esc(it.color || "#fff")};padding:3px 8px;border-radius:6px;font-weight:700;font-size:14px;white-space:pre-wrap;pointer-events:none;">${esc(it.text || "")}</div>`;
      }).join("");
      return `<div style="position:absolute;inset:0;pointer-events:none;overflow:hidden;">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;">${strokeEls}</svg>
        ${itemEls}
      </div>`;
    } catch (_) {
      return "";
    }
  }

  function openChatMediaEditor(file, recipientName, onSend) {
    const old = document.getElementById("umChatMediaEditor");
    if (old) old.remove();
    const objUrl = URL.createObjectURL(file);
    const nameLower = (file.name || "").toLowerCase();
    const isPdf = file.type === "application/pdf" || nameLower.endsWith(".pdf");
    const isVideo = !isPdf && ((file.type && file.type.startsWith("video/")) || /\.(mp4|mov|webm|mkv)$/i.test(nameLower));

    let isHd = false;
    let isMuted = false;
    let drawMode = false;
    let drawColor = "#FF0000";
    let videoDuration = 0;
    let trimStart = 0;
    let trimEnd = 0;
    const strokes = [];
    const items = [];
    const historyOrder = [];
    let activeStroke = null;
    let dragItem = null;
    let lastClient = null;

    const wrap = document.createElement("div");
    wrap.id = "umChatMediaEditor";
    wrap.style.cssText = "position:fixed;inset:0;background:#000;z-index:10000;display:flex;flex-direction:column;color:#fff;font-family:inherit;";
    wrap.innerHTML = `
      <!-- Top Editor Bar (OHNE Download-Banner) -->
      <div style="display:flex;align-items:center;gap:8px;padding:10px 14px;background:rgba(17,24,39,.92);border-bottom:1px solid rgba(255,255,255,.12);">
        <button type="button" id="umEdClose" title="Schließen" style="background:none;border:none;color:#fff;font-size:20px;cursor:pointer;padding:4px 8px;">✕</button>
        <div style="flex:1;min-width:0;font-weight:700;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
          ${isPdf ? "PDF" : isVideo ? "Video" : "Bild"} • ${esc(file.name || "Vorschau")}
        </div>
        <button type="button" id="umEdHd" style="background:rgba(31,41,55,.9);border:1px solid rgba(255,255,255,.28);color:#fff;border-radius:18px;padding:5px 12px;font-weight:700;cursor:pointer;font-size:12px;">HD</button>
        ${isVideo ? `<button type="button" id="umEdMute" style="background:rgba(31,41,55,.9);border:1px solid rgba(255,255,255,.28);color:#fff;border-radius:18px;padding:5px 12px;font-weight:700;cursor:pointer;font-size:13px;">🔊 Ton</button>` : ""}
        <button type="button" id="umEdEmojiBtn" title="Emoji auf Medium platzieren" style="background:rgba(31,41,55,.9);border:1px solid rgba(255,255,255,.28);color:#fff;border-radius:18px;padding:5px 10px;cursor:pointer;font-size:15px;">😊</button>
        <button type="button" id="umEdTextBtn" title="Text hinzufügen" style="background:rgba(31,41,55,.9);border:1px solid rgba(255,255,255,.28);color:#fff;border-radius:18px;padding:5px 10px;font-weight:800;cursor:pointer;font-size:13px;">Aa</button>
        <button type="button" id="umEdDrawBtn" title="Linien zeichnen" style="background:rgba(31,41,55,.9);border:1px solid rgba(255,255,255,.28);color:#fff;border-radius:18px;padding:5px 10px;font-weight:700;cursor:pointer;font-size:14px;">✎</button>
      </div>
      <div id="umEdDrawBar" style="display:none;align-items:center;gap:8px;padding:8px 14px;background:#111827;border-bottom:1px solid rgba(255,255,255,.1);flex-wrap:wrap;">
        <button type="button" id="umEdUndo" style="background:#1f2937;border:1px solid #4b5563;color:#fff;border-radius:14px;padding:4px 10px;cursor:pointer;font-size:12px;">↶ Rückgängig</button>
        <button type="button" id="umEdClear" style="background:#1f2937;border:1px solid #4b5563;color:#fca5a5;border-radius:14px;padding:4px 10px;cursor:pointer;font-size:12px;">Löschen</button>
        <span style="opacity:.5;">|</span>
        ${["#FF0000","#FFFFFF","#FACC15","#22C55E","#3B82F6","#000000"].map(c =>
          `<button type="button" data-ed-color="${c}" style="width:24px;height:24px;border-radius:50%;background:${c};border:2px solid #fff;cursor:pointer;"></button>`
        ).join("")}
      </div>
      <div id="umEdEmojiBar" style="display:none;align-items:center;gap:6px;padding:8px 14px;background:#111827;border-bottom:1px solid rgba(255,255,255,.1);overflow-x:auto;">
        <span style="font-size:11px;opacity:.75;white-space:nowrap;">Aufs Medium:</span>
        ${EDITOR_STICKER_EMOJIS.map(em => `<button type="button" data-ed-emoji="${em}" style="background:none;border:none;font-size:24px;cursor:pointer;padding:2px 6px;">${em}</button>`).join("")}
      </div>
      <div style="flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:12px;position:relative;overflow:hidden;">
        <div id="umEdStage" style="position:relative;display:inline-flex;align-items:center;justify-content:center;max-width:100%;max-height:100%;width:${isPdf ? "100%" : "auto"};height:${isPdf ? "100%" : "auto"};">
          ${isVideo
            ? `<video id="umEdVideo" src="${esc(objUrl)}" controls playsinline style="max-width:100%;max-height:66vh;display:block;border-radius:8px;"></video>`
            : isPdf
              ? `<iframe src="${esc(objUrl)}" style="width:100%;height:100%;min-height:55vh;border:none;background:#fff;border-radius:8px;"></iframe>`
              : `<img id="umEdImg" src="${esc(objUrl)}" style="max-width:100%;max-height:68vh;display:block;object-fit:contain;border-radius:8px;">`}
          <canvas id="umEdCanvas" style="position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:default;"></canvas>
        </div>
      </div>
      ${isVideo ? `
        <div style="padding:8px 16px;background:rgba(17,24,39,.92);border-top:1px solid rgba(255,255,255,.1);">
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
            <strong>✂ Länge zuschneiden</strong>
            <span id="umEdTrimInfo">00:00 – 00:00</span>
          </div>
          <div style="display:flex;gap:12px;align-items:center;">
            <label style="font-size:11px;opacity:.8;">Start <input id="umEdTrimStart" type="range" min="0" max="100" step="0.1" value="0" style="width:140px;vertical-align:middle;"></label>
            <label style="font-size:11px;opacity:.8;">Ende <input id="umEdTrimEnd" type="range" min="0" max="100" step="0.1" value="100" style="width:140px;vertical-align:middle;"></label>
          </div>
        </div>` : ""}
      <div style="padding:10px 14px;background:rgba(17,24,39,.96);border-top:1px solid rgba(255,255,255,.12);">
        <div style="margin-bottom:6px;font-size:12px;opacity:.8;">An: <strong>${esc(recipientName || "Kunde")}</strong></div>
        <div style="display:flex;gap:10px;align-items:center;">
          <input id="umEdCaption" type="text" placeholder="Bildunterschrift hinzufügen..." style="flex:1;border-radius:22px;border:1px solid rgba(255,255,255,.22);background:#1f2937;color:#fff;padding:10px 16px;font-size:14px;">
          <button type="button" id="umEdSend" class="onboarding-btn-primary wt-preview-btn" style="border-radius:22px;padding:10px 20px;">Senden</button>
        </div>
      </div>`;
    document.body.appendChild(wrap);

    const canvas = wrap.querySelector("#umEdCanvas");
    const ctx2d = canvas.getContext("2d");
    const stage = wrap.querySelector("#umEdStage");

    const syncCanvasSize = () => {
      const rect = stage.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        canvas.width = Math.round(rect.width);
        canvas.height = Math.round(rect.height);
        drawOverlayCanvas(ctx2d, canvas.width, canvas.height);
      }
    };

    function drawOverlayCanvas(c, w, h) {
      c.clearRect(0, 0, w, h);
      const base = Math.max(1, Math.min(w, h));
      for (const s of strokes) {
        if (!s.points.length) continue;
        c.strokeStyle = s.color;
        c.lineWidth = Math.max(3, s.w * base);
        c.lineCap = "round";
        c.lineJoin = "round";
        c.beginPath();
        c.moveTo(s.points[0][0] * w, s.points[0][1] * h);
        for (let i = 1; i < s.points.length; i++) {
          c.lineTo(s.points[i][0] * w, s.points[i][1] * h);
        }
        if (s.points.length === 1) c.lineTo(s.points[0][0] * w + 0.5, s.points[0][1] * h + 0.5);
        c.stroke();
      }
      for (const it of items) {
        const cx = it.x * w;
        const cy = it.y * h;
        if (it.kind === "emoji") {
          c.font = `${Math.round(base * 0.13)}px sans-serif`;
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText(it.text, cx, cy);
        } else {
          const fs = Math.max(14, Math.round(base * 0.068));
          c.font = `bold ${fs}px sans-serif`;
          c.textAlign = "center";
          c.textBaseline = "middle";
          const tw = c.measureText(it.text).width;
          const padX = fs * 0.45, padY = fs * 0.28;
          c.fillStyle = "rgba(0,0,0,.6)";
          c.beginPath();
          if (c.roundRect) c.roundRect(cx - tw / 2 - padX, cy - fs / 2 - padY, tw + padX * 2, fs + padY * 2, 8);
          else c.rect(cx - tw / 2 - padX, cy - fs / 2 - padY, tw + padX * 2, fs + padY * 2);
          c.fill();
          c.fillStyle = it.color || "#FFFFFF";
          c.fillText(it.text, cx, cy);
        }
      }
    }

    const mediaEl = wrap.querySelector("#umEdImg") || wrap.querySelector("#umEdVideo");
    if (mediaEl) {
      mediaEl.addEventListener("load", syncCanvasSize);
      mediaEl.addEventListener("loadedmetadata", syncCanvasSize);
    }
    setTimeout(syncCanvasSize, 60);
    window.addEventListener("resize", syncCanvasSize);

    const cleanup = () => {
      window.removeEventListener("resize", syncCanvasSize);
      URL.revokeObjectURL(objUrl);
      wrap.remove();
    };
    wrap.querySelector("#umEdClose").addEventListener("click", cleanup);

    const hdBtn = wrap.querySelector("#umEdHd");
    hdBtn.addEventListener("click", () => {
      isHd = !isHd;
      hdBtn.textContent = isHd ? "HD ✓" : "HD";
      hdBtn.style.color = isHd ? "#ff4d4d" : "#fff";
      hdBtn.style.borderColor = isHd ? "#ff4d4d" : "rgba(255,255,255,.28)";
    });

    if (isVideo) {
      const vid = wrap.querySelector("#umEdVideo");
      const muteBtn = wrap.querySelector("#umEdMute");
      const sSlider = wrap.querySelector("#umEdTrimStart");
      const eSlider = wrap.querySelector("#umEdTrimEnd");
      const trimInfo = wrap.querySelector("#umEdTrimInfo");
      const fmtSec = sec => {
        const clamped = Math.max(0, Number(sec || 0));
        const m = Math.floor(clamped / 60);
        const s = Math.floor(clamped % 60);
        const t = Math.floor((clamped * 10) % 10);
        return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${t}`;
      };
      const updateTrimText = () => {
        const sel = Math.max(0.1, trimEnd - trimStart).toFixed(1).replace(".", ",");
        const tot = Math.max(0.1, videoDuration).toFixed(1).replace(".", ",");
        trimInfo.textContent = `${fmtSec(trimStart)} – ${fmtSec(trimEnd)} (${sel}s von ${tot}s)`;
      };
      muteBtn.addEventListener("click", () => {
        isMuted = !isMuted;
        vid.muted = isMuted;
        muteBtn.textContent = isMuted ? "🔇 Stumm" : "🔊 Ton";
        muteBtn.style.color = isMuted ? "#ff4d4d" : "#fff";
      });
      vid.addEventListener("loadedmetadata", () => {
        videoDuration = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 10;
        trimStart = 0;
        trimEnd = videoDuration;
        sSlider.max = String(videoDuration);
        eSlider.max = String(videoDuration);
        sSlider.value = "0";
        eSlider.value = String(videoDuration);
        updateTrimText();
        syncCanvasSize();
      });
      sSlider.addEventListener("input", () => {
        const minSpan = Math.min(0.3, videoDuration);
        trimStart = Math.min(Number(sSlider.value), Math.max(0, trimEnd - minSpan));
        sSlider.value = String(trimStart);
        vid.currentTime = trimStart;
        updateTrimText();
      });
      eSlider.addEventListener("input", () => {
        const minSpan = Math.min(0.3, videoDuration);
        trimEnd = Math.max(Number(eSlider.value), Math.min(videoDuration, trimStart + minSpan));
        eSlider.value = String(trimEnd);
        vid.currentTime = trimEnd;
        updateTrimText();
      });
      vid.addEventListener("timeupdate", () => {
        if (videoDuration > 0 && vid.currentTime >= trimEnd) {
          vid.currentTime = trimStart;
        }
      });
    }

    const drawBar = wrap.querySelector("#umEdDrawBar");
    const emojiBar = wrap.querySelector("#umEdEmojiBar");
    const drawBtn = wrap.querySelector("#umEdDrawBtn");
    const setDrawMode = active => {
      drawMode = !!active;
      drawBar.style.display = drawMode ? "flex" : "none";
      drawBtn.style.color = drawMode ? "#ff4d4d" : "#fff";
      canvas.style.cursor = drawMode ? "crosshair" : "default";
      if (drawMode) emojiBar.style.display = "none";
    };
    drawBtn.addEventListener("click", () => setDrawMode(!drawMode));
    wrap.querySelector("#umEdEmojiBtn").addEventListener("click", () => {
      setDrawMode(false);
      emojiBar.style.display = "none";
      openEmojiPickerModal("Emoji aufs Medium platzieren", em => {
        const idx = items.length;
        const offset = ((idx % 5) - 2) * 0.05;
        items.push({ id: Date.now() + idx, kind: "emoji", text: em, color: "#fff", x: 0.5 + offset, y: 0.45 + offset });
        historyOrder.push("item");
        drawOverlayCanvas(ctx2d, canvas.width, canvas.height);
      });
    });
    emojiBar.querySelectorAll("[data-ed-emoji]").forEach(btn => {
      btn.addEventListener("click", () => {
        const idx = items.length;
        const offset = ((idx % 5) - 2) * 0.05;
        items.push({ id: Date.now() + idx, kind: "emoji", text: btn.getAttribute("data-ed-emoji"), color: "#fff", x: 0.5 + offset, y: 0.45 + offset });
        historyOrder.push("item");
        emojiBar.style.display = "none";
        drawOverlayCanvas(ctx2d, canvas.width, canvas.height);
      });
    });
    wrap.querySelector("#umEdTextBtn").addEventListener("click", () => {
      setDrawMode(false);
      emojiBar.style.display = "none";
      const txt = prompt("Text für Medium eingeben (Aa):");
      if (!txt || !txt.trim()) return;
      items.push({ id: Date.now(), kind: "text", text: txt.trim(), color: drawColor === "#000000" ? "#FFFFFF" : drawColor, x: 0.5, y: 0.45 });
      historyOrder.push("item");
      drawOverlayCanvas(ctx2d, canvas.width, canvas.height);
    });
    drawBar.querySelectorAll("[data-ed-color]").forEach(b => {
      b.addEventListener("click", () => { drawColor = b.getAttribute("data-ed-color"); });
    });
    wrap.querySelector("#umEdUndo").addEventListener("click", () => {
      const last = historyOrder.pop();
      if (last === "stroke") strokes.pop();
      else if (last === "item") items.pop();
      drawOverlayCanvas(ctx2d, canvas.width, canvas.height);
    });
    wrap.querySelector("#umEdClear").addEventListener("click", () => {
      strokes.length = 0; items.length = 0; historyOrder.length = 0;
      drawOverlayCanvas(ctx2d, canvas.width, canvas.height);
    });

    const normCoords = ev => {
      const r = canvas.getBoundingClientRect();
      return [
        Math.max(0, Math.min(1, (ev.clientX - r.left) / Math.max(1, r.width))),
        Math.max(0, Math.min(1, (ev.clientY - r.top) / Math.max(1, r.height)))
      ];
    };
    canvas.addEventListener("pointerdown", ev => {
      const [nx, ny] = normCoords(ev);
      if (drawMode) {
        activeStroke = { color: drawColor, w: 0.011, points: [[nx, ny]] };
        strokes.push(activeStroke);
        historyOrder.push("stroke");
        drawOverlayCanvas(ctx2d, canvas.width, canvas.height);
        return;
      }
      dragItem = items.slice().reverse().find(it => Math.hypot(it.x - nx, it.y - ny) < 0.12) || null;
      lastClient = [nx, ny];
    });
    canvas.addEventListener("pointermove", ev => {
      const [nx, ny] = normCoords(ev);
      if (drawMode && activeStroke) {
        activeStroke.points.push([nx, ny]);
        drawOverlayCanvas(ctx2d, canvas.width, canvas.height);
      } else if (dragItem && lastClient) {
        dragItem.x = Math.max(0.05, Math.min(0.95, dragItem.x + (nx - lastClient[0])));
        dragItem.y = Math.max(0.05, Math.min(0.95, dragItem.y + (ny - lastClient[1])));
        lastClient = [nx, ny];
        drawOverlayCanvas(ctx2d, canvas.width, canvas.height);
      }
    });
    window.addEventListener("pointerup", () => { activeStroke = null; dragItem = null; lastClient = null; });
    canvas.addEventListener("dblclick", ev => {
      if (drawMode) return;
      const [nx, ny] = normCoords(ev);
      const hitIdx = items.findIndex(it => Math.hypot(it.x - nx, it.y - ny) < 0.12);
      if (hitIdx >= 0) {
        items.splice(hitIdx, 1);
        drawOverlayCanvas(ctx2d, canvas.width, canvas.height);
      }
    });

    async function exportEditedFile() {
      const hasEdits = strokes.length > 0 || items.length > 0;
      const overlayJson = hasEdits ? JSON.stringify({ strokes, items }) : "";

      if (isPdf) {
        return { uploadFile: file, overlayJson, isHd, mediaMime: "application/pdf" };
      }
      if (!isVideo) {
        // Bild: nur neu rendern, wenn bearbeitet oder nicht HD; ueber Data-URL + Image decodieren (maximale Browser-Kompatibilitaet)
        if (!hasEdits && isHd) {
          return { uploadFile: file, overlayJson: "", isHd: true, mediaMime: file.type || "image/jpeg" };
        }
        try {
          const dataUrl = await new Promise((res, rej) => {
            const reader = new FileReader();
            reader.onload = () => res(reader.result);
            reader.onerror = rej;
            reader.readAsDataURL(file);
          });
          const imgObj = new Image();
          await new Promise((res, rej) => {
            imgObj.onload = res;
            imgObj.onerror = rej;
            imgObj.src = String(dataUrl);
          });
          if (typeof imgObj.decode === "function") await imgObj.decode().catch(() => {});
          const nw = imgObj.naturalWidth || imgObj.width;
          const nh = imgObj.naturalHeight || imgObj.height;
          if (!nw || !nh) {
            return { uploadFile: file, overlayJson, isHd, mediaMime: file.type || "image/jpeg" };
          }
          const maxDim = isHd ? 2560 : 1440;
          const scale = Math.min(1, maxDim / Math.max(nw, nh));
          const off = document.createElement("canvas");
          off.width = Math.max(1, Math.round(nw * scale));
          off.height = Math.max(1, Math.round(nh * scale));
          const oc = off.getContext("2d");
          oc.fillStyle = "#FFFFFF";
          oc.fillRect(0, 0, off.width, off.height);
          oc.drawImage(imgObj, 0, 0, off.width, off.height);
          if (hasEdits) drawOverlayCanvas(oc, off.width, off.height);
          const blob = await new Promise(res => off.toBlob(res, "image/jpeg", isHd ? 0.94 : 0.82));
          if (!blob || blob.size === 0) {
            return { uploadFile: file, overlayJson, isHd, mediaMime: file.type || "image/jpeg" };
          }
          const outName = (file.name || "bild").replace(/\.[^.]+$/, "") + ".jpg";
          return {
            uploadFile: new File([blob], outName, { type: "image/jpeg" }),
            overlayJson: "",
            isHd,
            mediaMime: "image/jpeg"
          };
        } catch (_) {
          return { uploadFile: file, overlayJson, isHd, mediaMime: file.type || "image/jpeg" };
        }
      }
      // Video: Wenn NUR Emojis/Text/Linien hinzugefuegt wurden (ohne Stumm/Zuschnitt),
      // Original-MP4 behalten + mediaOverlayJson speichern (verhindert schwarzes .webm in Android!).
      const needsTrim = trimStart > 0.05 || (videoDuration > 0 && trimEnd < videoDuration - 0.05);
      if (!isMuted && !needsTrim) {
        return { uploadFile: file, overlayJson, isHd, mediaMime: file.type || "video/mp4" };
      }
      if ((isMuted || needsTrim) && typeof MediaRecorder !== "undefined") {
        try {
          const vid = wrap.querySelector("#umEdVideo");
          if (!vid || !vid.videoWidth || !vid.videoHeight) {
            return { uploadFile: file, overlayJson, isHd, mediaMime: file.type || "video/mp4" };
          }
          const off = document.createElement("canvas");
          off.width = vid.videoWidth;
          off.height = vid.videoHeight;
          const oc = off.getContext("2d");
          const stream = off.captureStream(30);
          if (!isMuted && vid.captureStream) {
            try {
              vid.captureStream().getAudioTracks().forEach(t => stream.addTrack(t));
            } catch (_) {}
          }
          const recMime = MediaRecorder.isTypeSupported("video/webm;codecs=vp8") ? "video/webm;codecs=vp8" : "video/webm";
          const rec = new MediaRecorder(stream, { mimeType: recMime });
          const chunks = [];
          rec.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
          const donePromise = new Promise(res => { rec.onstop = res; });
          vid.pause();
          vid.muted = isMuted;
          await new Promise(resolve => {
            const onSeeked = () => { vid.removeEventListener("seeked", onSeeked); resolve(); };
            vid.addEventListener("seeked", onSeeked);
            vid.currentTime = trimStart;
            setTimeout(() => { vid.removeEventListener("seeked", onSeeked); resolve(); }, 600);
          });
          if (vid.readyState >= 2) {
            oc.drawImage(vid, 0, 0, off.width, off.height);
            if (hasEdits) drawOverlayCanvas(oc, off.width, off.height);
          }
          rec.start(200);
          await vid.play();
          await new Promise(resolve => {
            const tick = () => {
              if (vid.readyState >= 2) {
                oc.drawImage(vid, 0, 0, off.width, off.height);
                if (hasEdits) drawOverlayCanvas(oc, off.width, off.height);
              }
              if (vid.currentTime >= trimEnd || vid.ended) {
                vid.pause();
                rec.stop();
                resolve();
              } else {
                requestAnimationFrame(tick);
              }
            };
            requestAnimationFrame(tick);
          });
          await donePromise;
          const outBlob = new Blob(chunks, { type: "video/webm" });
          if (outBlob.size > 0) {
            const outName = (file.name || "video").replace(/\.[^.]+$/, "") + ".webm";
            return {
              uploadFile: new File([outBlob], outName, { type: "video/webm" }),
              overlayJson: "",
              isHd,
              mediaMime: "video/webm"
            };
          }
        } catch (_) {}
      }
      return { uploadFile: file, overlayJson, isHd, mediaMime: file.type || "video/mp4" };
    }

    wrap.querySelector("#umEdSend").addEventListener("click", async () => {
      const sendBtn = wrap.querySelector("#umEdSend");
      const caption = wrap.querySelector("#umEdCaption").value.trim();
      sendBtn.disabled = true;
      sendBtn.textContent = "Bereite vor…";
      try {
        const res = await exportEditedFile();
        cleanup();
        onSend({
          file: res.uploadFile,
          caption,
          isHd: res.isHd,
          mediaMime: res.mediaMime,
          mediaOverlayJson: res.overlayJson
        });
      } catch (err) {
        sendBtn.disabled = false;
        sendBtn.textContent = "Senden";
        alert("Export fehlgeschlagen: " + (err.message || err));
      }
    });
  }

  function triggerMediaDownload(url, filename) {
    if (!url) return;
    fetch(url)
      .then(r => r.blob())
      .then(blob => {
        const a = document.createElement("a");
        const obj = URL.createObjectURL(blob);
        a.href = obj;
        a.download = filename || "fitnesskind_medien";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(obj), 1500);
      })
      .catch(() => {
        window.open(url, "_blank", "noopener");
      });
  }

  function formatBytesReadable(bytes) {
    const b = Number(bytes || 0);
    if (!Number.isFinite(b) || b <= 0) return "Unbekannt";
    if (b < 1024) return `${b} Bytes`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1).replace(".", ",")} KB (${b.toLocaleString("de-DE")} Bytes)`;
    return `${(b / (1024 * 1024)).toFixed(2).replace(".", ",")} MB (${b.toLocaleString("de-DE")} Bytes)`;
  }

  function extractStorageFileName(url, fallbackExt) {
    try {
      const clean = decodeURIComponent(String(url || "").split("?")[0]);
      const last = clean.split("/").pop() || "";
      if (last) return last;
    } catch (_) {}
    return `fitnesskind_${Date.now()}.${fallbackExt || "dat"}`;
  }

  function openMediaViewer(url, metaOrName, chatId, uid, overlayArg) {
    const old = document.getElementById("umMediaViewer");
    if (old) old.remove();
    const meta = (metaOrName && typeof metaOrName === "object")
      ? metaOrName
      : { fromName: metaOrName || "Medien", overlayJson: overlayArg || "" };
    const fromName = meta.fromName || "Medien";
    const overlayJson = meta.overlayJson || overlayArg || "";
    const isVideo = (meta.mediaMime && meta.mediaMime.startsWith("video/")) || /\.(mp4|mov|webm)(\?|$)/i.test(url);
    const isPdf = meta.mediaMime === "application/pdf" || /\.pdf(\?|$)/i.test(url);
    const ext = isVideo ? (url.includes(".webm") ? "webm" : "mp4") : isPdf ? "pdf" : "jpg";
    const fileName = extractStorageFileName(url, ext);
    const dateMs = Number(meta.timestamp || 0);
    const formattedDate = dateMs > 0
      ? new Date(dateMs).toLocaleString("de-DE", { timeZone: "Europe/Berlin" }) + " Uhr"
      : new Date().toLocaleString("de-DE", { timeZone: "Europe/Berlin" }) + " Uhr";
    const reactionList = meta.reactions && typeof meta.reactions === "object"
      ? Object.values(meta.reactions).filter(Boolean)
      : [];
    const reactionCounts = {};
    reactionList.forEach(em => { reactionCounts[em] = (reactionCounts[em] || 0) + 1; });
    const reactionSummary = Object.keys(reactionCounts).length
      ? Object.keys(reactionCounts).map(em => `${em} ${reactionCounts[em]}`).join("  ")
      : "Keine";
    let overlaySummary = "Keine";
    if (overlayJson) {
      try {
        const ov = JSON.parse(overlayJson);
        const parts = [];
        if (Array.isArray(ov.strokes) && ov.strokes.length) parts.push(`${ov.strokes.length} Linie(n)`);
        if (Array.isArray(ov.items) && ov.items.length) parts.push(`${ov.items.length} Text/Emoji(s)`);
        if (parts.length) overlaySummary = parts.join(", ");
      } catch (_) {}
    }

    const wrap = document.createElement("div");
    wrap.id = "umMediaViewer";
    wrap.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.95);z-index:9999;display:flex;flex-direction:column;color:#fff;";
    const iconBtnCss = "width:42px;height:42px;display:inline-flex;align-items:center;justify-content:center;background:transparent;border:none;color:#fff;border-radius:50%;cursor:pointer;transition:background .15s;";
    wrap.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;padding:10px 16px;color:#fff;background:#111B21;border-bottom:1px solid rgba(255,255,255,.12);">
        <button type="button" id="umMediaClose" title="Schließen" style="${iconBtnCss}">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
        </button>
        <div style="display:flex;flex-direction:column;min-width:0;">
          <strong style="font-size:15px;">${esc(fromName)}</strong>
          <span style="opacity:.75;font-size:12px;">${esc(formattedDate)}</span>
        </div>
        <span style="flex:1;"></span>
        <button type="button" id="umMediaDownloadBtn" title="Herunterladen" style="${iconBtnCss}">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
        </button>
        <button type="button" id="umMediaFullscreenBtn" title="Vollbild umschalten" style="${iconBtnCss}">
          <svg id="umFsIcon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>
        </button>
        <button type="button" id="umMediaInfo" title="Datei-Informationen" style="${iconBtnCss}">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
        </button>
      </div>
      <div id="umMediaStage" style="flex:1;display:flex;align-items:center;justify-content:center;min-height:0;padding:16px;">
        <div style="position:relative;display:inline-flex;max-width:100%;max-height:100%;width:${isPdf ? "100%" : "auto"};height:${isPdf ? "100%" : "auto"};">
          ${isVideo ? `<video id="umViewerVideo" src="${esc(url)}" controls autoplay controlsList="nodownload" style="max-width:100%;max-height:100%;outline:none;"></video>`
            : isPdf ? `<iframe src="${esc(url)}" style="width:100%;height:100%;border:none;background:#fff;"></iframe>`
            : `<img id="umViewerImg" src="${esc(url)}" style="max-width:100%;max-height:100%;object-fit:contain;">`}
          ${renderOverlaySvgHtml(overlayJson)}
        </div>
      </div>
      <div id="umMediaInfoScreen" style="display:none;flex:1;overflow-y:auto;padding:24px 16px;align-items:center;justify-content:center;">
        <div style="width:100%;max-width:560px;margin:0 auto;background:#111B21;border:1px solid rgba(255,255,255,.14);border-radius:16px;overflow:hidden;">
          <div style="display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);">
            <strong style="font-size:16px;">Datei-Informationen</strong>
            <button type="button" id="umMediaInfoBack" style="background:rgba(255,255,255,.12);border:none;color:#fff;border-radius:14px;padding:5px 12px;cursor:pointer;font-size:12px;">Zurück zum Medium</button>
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:14px;">
            <tbody>
              <tr style="border-bottom:1px solid rgba(255,255,255,.08);">
                <td style="padding:11px 18px;color:#9CA3AF;width:42%;font-weight:600;">${meta.isMine ? "Gesendet am" : "Erhalten am"}</td>
                <td style="padding:11px 18px;">${esc(formattedDate)}</td>
              </tr>
              <tr style="border-bottom:1px solid rgba(255,255,255,.08);">
                <td style="padding:11px 18px;color:#9CA3AF;font-weight:600;">Absender</td>
                <td style="padding:11px 18px;">${esc(fromName)}</td>
              </tr>
              <tr style="border-bottom:1px solid rgba(255,255,255,.08);">
                <td style="padding:11px 18px;color:#9CA3AF;font-weight:600;">Dateityp</td>
                <td style="padding:11px 18px;">${isVideo ? `Video (${ext.toUpperCase()})` : isPdf ? "PDF-Dokument" : `Bild (${ext.toUpperCase()})`}</td>
              </tr>
              <tr style="border-bottom:1px solid rgba(255,255,255,.08);">
                <td style="padding:11px 18px;color:#9CA3AF;font-weight:600;">Dateigröße</td>
                <td id="umInfoFileSize" style="padding:11px 18px;">Wird ermittelt…</td>
              </tr>
              <tr style="border-bottom:1px solid rgba(255,255,255,.08);">
                <td style="padding:11px 18px;color:#9CA3AF;font-weight:600;">Auflösung</td>
                <td id="umInfoDimensions" style="padding:11px 18px;">${isPdf ? "Dokument" : "Wird geladen…"}</td>
              </tr>
              ${isVideo ? `
              <tr style="border-bottom:1px solid rgba(255,255,255,.08);">
                <td style="padding:11px 18px;color:#9CA3AF;font-weight:600;">Videolänge</td>
                <td id="umInfoDuration" style="padding:11px 18px;">Wird geladen…</td>
              </tr>` : ""}
              <tr style="border-bottom:1px solid rgba(255,255,255,.08);">
                <td style="padding:11px 18px;color:#9CA3AF;font-weight:600;">Qualität</td>
                <td style="padding:11px 18px;">${meta.isHd ? "HD (Hohe Qualität)" : "Standard"}</td>
              </tr>
              <tr style="border-bottom:1px solid rgba(255,255,255,.08);">
                <td style="padding:11px 18px;color:#9CA3AF;font-weight:600;">Reaktionen</td>
                <td style="padding:11px 18px;">${esc(reactionSummary)}</td>
              </tr>
              <tr style="border-bottom:1px solid rgba(255,255,255,.08);">
                <td style="padding:11px 18px;color:#9CA3AF;font-weight:600;">Bearbeitungen</td>
                <td style="padding:11px 18px;">${esc(overlaySummary)}</td>
              </tr>
              ${meta.text ? `
              <tr style="border-bottom:1px solid rgba(255,255,255,.08);">
                <td style="padding:11px 18px;color:#9CA3AF;font-weight:600;">Bildunterschrift</td>
                <td style="padding:11px 18px;">${esc(meta.text)}</td>
              </tr>` : ""}
              <tr>
                <td style="padding:11px 18px;color:#9CA3AF;font-weight:600;">Dateiname</td>
                <td style="padding:11px 18px;word-break:break-all;font-size:12px;opacity:.85;">${esc(fileName)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <div style="display:flex;gap:10px;padding:12px 18px;background:#111B21;border-top:1px solid rgba(255,255,255,.12);">
        <input id="umMediaCaption" type="text" placeholder="Nachricht schreiben…"
          style="flex:1;border-radius:24px;border:none;padding:12px 18px;font-size:15px;">
        <button type="button" id="umMediaSend" class="onboarding-btn-primary wt-preview-btn">Senden</button>
      </div>`;
    document.body.appendChild(wrap);

    // Dateigröße asynchron über HEAD (mit Fallback auf GET-Blob-Größe) ermitteln
    const sizeCell = wrap.querySelector("#umInfoFileSize");
    fetch(url, { method: "HEAD" })
      .then(r => {
        const len = r.headers.get("content-length");
        if (len && Number(len) > 0) {
          sizeCell.textContent = formatBytesReadable(Number(len));
          return null;
        }
        return fetch(url).then(res => res.blob());
      })
      .then(blob => {
        if (blob && sizeCell.textContent === "Wird ermittelt…") {
          sizeCell.textContent = formatBytesReadable(blob.size);
        }
      })
      .catch(() => {
        if (sizeCell.textContent === "Wird ermittelt…") sizeCell.textContent = "Nicht verfügbar";
      });

    const dimCell = wrap.querySelector("#umInfoDimensions");
    const durCell = wrap.querySelector("#umInfoDuration");
    const vidEl = wrap.querySelector("#umViewerVideo");
    const imgEl = wrap.querySelector("#umViewerImg");
    if (vidEl) {
      const updateVidMeta = () => {
        if (dimCell && vidEl.videoWidth) dimCell.textContent = `${vidEl.videoWidth} × ${vidEl.videoHeight} px`;
        if (durCell && Number.isFinite(vidEl.duration) && vidEl.duration > 0) {
          const s = Math.round(vidEl.duration);
          durCell.textContent = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")} (${vidEl.duration.toFixed(1).replace(".", ",")}s)`;
        }
      };
      vidEl.addEventListener("loadedmetadata", updateVidMeta);
      if (vidEl.readyState >= 1) updateVidMeta();
    } else if (imgEl) {
      const updateImgMeta = () => {
        if (dimCell && imgEl.naturalWidth) dimCell.textContent = `${imgEl.naturalWidth} × ${imgEl.naturalHeight} px`;
      };
      imgEl.addEventListener("load", updateImgMeta);
      if (imgEl.complete) updateImgMeta();
    }

    let infoOpen = false;
    const stageEl = wrap.querySelector("#umMediaStage");
    const infoScreenEl = wrap.querySelector("#umMediaInfoScreen");
    const infoBtn = wrap.querySelector("#umMediaInfo");
    const setInfoVisible = show => {
      infoOpen = !!show;
      stageEl.style.display = infoOpen ? "none" : "flex";
      infoScreenEl.style.display = infoOpen ? "flex" : "none";
      infoBtn.style.background = infoOpen ? "rgba(220,38,38,.35)" : "transparent";
      if (vidEl && infoOpen && !vidEl.paused) vidEl.pause();
    };
    infoBtn.addEventListener("click", () => setInfoVisible(!infoOpen));
    wrap.querySelector("#umMediaInfoBack").addEventListener("click", () => setInfoVisible(false));

    wrap.querySelector("#umMediaClose").addEventListener("click", () => {
      if (document.fullscreenElement === wrap) document.exitFullscreen().catch(() => {});
      wrap.remove();
    });
    wrap.querySelector("#umMediaDownloadBtn").addEventListener("click", () => {
      triggerMediaDownload(url, fileName);
    });
    wrap.querySelector("#umMediaFullscreenBtn").addEventListener("click", () => {
      if (document.fullscreenElement === wrap) {
        document.exitFullscreen().catch(() => {});
      } else if (wrap.requestFullscreen) {
        wrap.requestFullscreen().catch(() => {});
      }
    });
    wrap.querySelector("#umMediaSend").addEventListener("click", async () => {
      const input = wrap.querySelector("#umMediaCaption");
      const text = input.value.trim();
      if (!text) return;
      await global.FKCloud.sendKundenserviceReply(chatId, uid, "Kundenservice", text);
      input.value = "";
      if (document.fullscreenElement === wrap) document.exitFullscreen().catch(() => {});
      wrap.remove();
    });
  }

  function renderTickets(container, ctx, startTab) {
    state.activeView = "ticket";
    state.activeContainer = container;
    state.activeCtx = ctx || {};
    container.innerHTML = `
      <div class="webseite-view um-view">
        <div class="ac-hero-head"><div>
          <h2 id="umTicketTitle">E-Mail-Management</h2>
          <p class="webseite-subtitle">Alle Kundenservice-Tickets live nach Status (Offen, In Bearbeitung, Beantwortet, Erledigt) – jede erste Kundennachricht öffnet automatisch ein Ticket.</p>
        </div></div>
        <div style="display:none;">
          <button type="button" data-um-ticket-tab="email" style="padding:36px 20px;font-size:20px;font-weight:700;border-radius:16px;border:1px solid #d1d5db;background:#fff;cursor:pointer;">E-Mail-Management</button>
          <button type="button" data-um-ticket-tab="chat" style="padding:36px 20px;font-size:20px;font-weight:700;border-radius:16px;border:1px solid #d1d5db;background:#fff;cursor:pointer;">Chat-Management</button>
          <button type="button" data-um-ticket-tab="anruf" style="padding:36px 20px;font-size:20px;font-weight:700;border-radius:16px;border:1px solid #d1d5db;background:#fff;cursor:pointer;">Anrufbeantworter</button>
        </div>
        <div id="umTicketList"><p style="opacity:.75;">Bereich oben auswaehlen.</p></div>
      </div>`;
    container.querySelectorAll("[data-um-ticket-tab]").forEach(btn => {
      btn.addEventListener("click", () => {
        container.querySelectorAll("[data-um-ticket-tab]").forEach(b => {
          b.style.outline = b === btn ? "2px solid #dc2626" : "";
          b.style.outlineOffset = b === btn ? "2px" : "";
        });
        const tab = btn.getAttribute("data-um-ticket-tab");
        const box = document.getElementById("umTicketList");
        if (!box) return;
        if (tab === "email") renderEmailSetup(box);
        else if (tab === "anruf") box.innerHTML = `<p style="opacity:.75;font-size:18px;text-align:center;padding:40px 0;">Noch in Entwicklung.</p>`;
        else box.innerHTML = `<p style="opacity:.75;">Lade Kundenservice-Chats…</p>`;
        if (tab === "chat") loadTicketChats();
      });
    });
    const titles = { email: "E-Mail-Management", chat: "Chat-Management", anruf: "Anrufbeantworter" };
    const titleEl = document.getElementById("umTicketTitle");
    if (titleEl) titleEl.textContent = titles[startTab || "email"] || "E-Mail-Management";
    setTimeout(() => {
      const btn = container.querySelector(`[data-um-ticket-tab="${startTab || "email"}"]`);
      if (btn) btn.click();
    }, 0);
    const loadTicketChats = () => {
      const box = document.getElementById("umTicketList");
      if (!box) return;
      if (typeof state.unsubTicketList === "function") { try { state.unsubTicketList(); } catch (_) {} state.unsubTicketList = null; }
      if (typeof state.unsubTicketDetail === "function") { try { state.unsubTicketDetail(); } catch (_) {} state.unsubTicketDetail = null; }

      const staffActorName = (() => {
        const cu = (ctx && ctx.currentUser) || {};
        const full = [cu.firstName, cu.lastName].filter(Boolean).join(" ").trim();
        return full || cu.view_username || cu.save_username || "Kundenservice";
      })();

      const STATUS_META = {
        offen: { label: "Offen", bg: "#dc2626", soft: "#fee2e2" },
        bearbeitung: { label: "In Bearbeitung", bg: "#d97706", soft: "#fef3c7" },
        beantwortet: { label: "Beantwortet", bg: "#2563eb", soft: "#dbeafe" },
        erledigt: { label: "Erledigt", bg: "#16a34a", soft: "#dcfce7" }
      };

      let activeFolder = "offen";
      let searchQuery = "";
      let allTickets = [];
      let selectedTicketKey = "";

      box.innerHTML = `<div style="display:grid;grid-template-columns:210px 1fr 1.25fr;gap:0;border:1px solid #d1d5db;border-radius:12px;overflow:hidden;min-height:580px;">
        <div style="border-right:1px solid #d1d5db;padding:12px;">
          <div style="font-weight:700;margin-bottom:8px;">Ticket-Reiter</div>
          <div data-um-chat-cat="offen" style="padding:9px 10px;border-radius:8px;cursor:pointer;background:#fee2e2;font-weight:700;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>Offen</span><span data-um-cat-count="offen" style="background:#dc2626;color:#fff;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div data-um-chat-cat="bearbeitung" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>In Bearbeitung</span><span data-um-cat-count="bearbeitung" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div data-um-chat-cat="beantwortet" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>Beantwortet</span><span data-um-cat-count="beantwortet" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div data-um-chat-cat="erledigt" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>Erledigt</span><span data-um-cat-count="erledigt" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div data-um-chat-cat="alle" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;border-top:1px solid #e5e7eb;margin-top:8px;padding-top:10px;"><span>Alle Tickets</span><span data-um-cat-count="alle" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
        </div>
        <div style="border-right:1px solid #d1d5db;display:flex;flex-direction:column;min-height:0;max-height:700px;">
          <div style="padding:8px 10px;border-bottom:1px solid #e5e7eb;">
            <input type="text" id="umTicketSearch" placeholder="Ticket-Nr., Kunde oder Text suchen…" style="width:100%;padding:7px 10px;border:1px solid #d1d5db;border-radius:8px;font-size:13px;box-sizing:border-box;">
          </div>
          <div id="umChatList" style="flex:1 1 auto;overflow-y:auto;">
            <p style="padding:12px;opacity:.75;">Lade Kundenservice-Tickets…</p>
          </div>
        </div>
        <div id="umChatDetail" style="padding:16px;display:flex;flex-direction:column;overflow:hidden;height:calc(100dvh - 300px);max-height:calc(100dvh - 300px);min-height:0;">
          <p style="opacity:.75;">Ticket links auswählen. Neue Kundennachrichten öffnen automatisch ein Ticket im Reiter <strong>Offen</strong>.</p>
        </div>
      </div>`;

      const ticketKeyOf = tk => tk.ticketId ? ("tk:" + tk.ticketId) : ("chat:" + tk.chatId);

      const updateFolderHighlights = () => {
        const counts = { offen: 0, bearbeitung: 0, beantwortet: 0, erledigt: 0, alle: allTickets.length };
        allTickets.forEach(tk => {
          const st = (STATUS_META[tk.status] ? tk.status : "offen");
          counts[st] = (counts[st] || 0) + 1;
        });
        box.querySelectorAll("[data-um-chat-cat]").forEach(el => {
          const cat = el.getAttribute("data-um-chat-cat");
          const active = cat === activeFolder;
          el.style.background = active ? "#fee2e2" : "transparent";
          el.style.fontWeight = active ? "700" : "400";
          const badge = el.querySelector("[data-um-cat-count]");
          if (badge) {
            badge.textContent = String(counts[cat] || 0);
            if (cat === "offen" && counts.offen > 0) {
              badge.style.background = "#dc2626";
              badge.style.color = "#fff";
            } else {
              badge.style.background = active ? "#dc2626" : "#e5e7eb";
              badge.style.color = active ? "#fff" : "#111";
            }
          }
        });
      };

      const openTicketDetail = tk => {
        if (!tk) return;
        selectedTicketKey = ticketKeyOf(tk);
        if (typeof state.unsubTicketDetail === "function") { try { state.unsubTicketDetail(); } catch (_) {} state.unsubTicketDetail = null; }

        const cust = state.customers.find(c => (c.docId || c.uid) === tk.uid);
        const name = cust ? getFullName(cust) : (tk.userName && tk.userName !== tk.uid ? tk.userName : "Kunde");
        const chatId = tk.chatId || [tk.uid, "kundenservice"].sort().join("_");
        const uid = tk.uid;
        const ticketId = tk.ticketId || "";
        const ticketNumber = tk.ticketNumber || "Legacy-Chat";
        const isRealTicket = !!ticketId;
        const stKey = STATUS_META[tk.status] ? tk.status : "offen";
        const stInfo = STATUS_META[stKey];
        const isClosed = stKey === "erledigt";

        if (isRealTicket && global.FKCloud.markSupportTicketRead) {
          global.FKCloud.markSupportTicketRead(ticketId, chatId);
        }

        const customerHistory = allTickets
          .filter(x => x.uid === uid)
          .sort((a, b) => (b.updatedAt || b.lastMessageTimestamp || 0) - (a.updatedAt || a.lastMessageTimestamp || 0));

        const detail = document.getElementById("umChatDetail");
        if (!detail) return;
        detail.innerHTML = `
          <div style="flex:0 0 auto;position:relative;border-bottom:1px solid #e5e7eb;padding-bottom:10px;margin-bottom:4px;">
            <div id="umChatHeaderNormal">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <div>
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                    <h3 style="margin:0;">${esc(name)}</h3>
                    <span style="background:#111827;color:#fff;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:700;">#${esc(ticketNumber)}</span>
                    <span id="umTicketStatusPill" style="background:${stInfo.bg};color:#fff;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:700;">${esc(stInfo.label)}</span>
                    ${tk.assignedTo ? `<span style="background:#f3f4f6;color:#111;padding:2px 8px;border-radius:99px;font-size:11px;">👤 ${esc(tk.assignedTo)}</span>` : ""}
                  </div>
                  <div id="umChatStatus" style="font-size:12px;opacity:.75;min-height:16px;margin-top:2px;"></div>
                </div>
                ${isRealTicket ? `
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <select id="umTicketStatusSelect" style="padding:4px 8px;border-radius:8px;border:1px solid #d1d5db;font-size:12px;">
                    <option value="offen" ${stKey === "offen" ? "selected" : ""}>Offen</option>
                    <option value="bearbeitung" ${stKey === "bearbeitung" ? "selected" : ""}>In Bearbeitung</option>
                    <option value="beantwortet" ${stKey === "beantwortet" ? "selected" : ""}>Beantwortet</option>
                    <option value="erledigt" ${stKey === "erledigt" ? "selected" : ""}>Erledigt</option>
                  </select>
                  <button type="button" id="umTicketClaimBtn" class="bs-chip-btn" style="font-size:12px;padding:4px 10px;">👤 Ich übernehme</button>
                  <button type="button" id="umTicketToggleCloseBtn" class="bs-chip-btn" style="font-size:12px;padding:4px 10px;${isClosed ? "background:#dcfce7;color:#166534;" : "background:#fee2e2;color:#991b1b;"}">${isClosed ? "🔓 Wieder öffnen" : "🔒 Ticket schließen"}</button>
                </div>` : ""}
              </div>
              ${customerHistory.length > 1 ? `
              <div style="display:flex;align-items:center;gap:6px;margin-top:6px;font-size:12px;">
                <span style="opacity:.75;">Kunden-Historie (${customerHistory.length}):</span>
                <select id="umCustomerTicketSwitch" style="padding:3px 8px;border-radius:6px;border:1px solid #d1d5db;font-size:12px;max-width:340px;">
                  ${customerHistory.map(ht => `<option value="${esc(ticketKeyOf(ht))}" ${ticketKeyOf(ht) === selectedTicketKey ? "selected" : ""}>#${esc(ht.ticketNumber)} · ${esc((STATUS_META[ht.status] || STATUS_META.offen).label)} · ${esc((ht.subject || ht.lastMessageText || "").slice(0, 36))}</option>`).join("")}
                </select>
              </div>` : ""}
            </div>
            <div id="umChatSelBar" style="display:none;align-items:center;gap:6px;background:#111B21;color:#fff;padding:8px 10px;border-radius:10px;margin-bottom:4px;">
              <button type="button" id="umSelClose" title="Auswahl aufheben" style="background:none;border:none;color:#fff;font-size:18px;cursor:pointer;padding:2px 6px;">←</button>
              <strong id="umSelCount" style="flex:1;font-size:15px;">1</strong>
              <button type="button" id="umSelReply" title="Antworten" style="background:none;border:none;color:#fff;font-size:16px;cursor:pointer;padding:4px 8px;">↩</button>
              <button type="button" id="umSelStar" title="Markieren" style="background:none;border:none;color:#fff;font-size:16px;cursor:pointer;padding:4px 8px;">★</button>
              <button type="button" id="umSelCopy" title="Kopieren" style="background:none;border:none;color:#fff;font-size:15px;cursor:pointer;padding:4px 8px;">📋</button>
              <button type="button" id="umSelDelete" title="Löschen" style="background:none;border:none;color:#fca5a5;font-size:16px;cursor:pointer;padding:4px 8px;">🗑</button>
              <button type="button" id="umSelForward" title="Weiterleiten" style="background:none;border:none;color:#fff;font-size:16px;cursor:pointer;padding:4px 8px;">↪</button>
            </div>
            <div id="umChatReactBanner" style="display:none;align-items:center;gap:4px;background:#1F2937;color:#fff;padding:5px 10px;border-radius:22px;margin-top:4px;width:fit-content;box-shadow:0 6px 20px rgba(0,0,0,.3);"></div>
          </div>
          <div id="umChatMsgs" style="flex:1 1 auto;min-height:0;overflow-y:auto;padding:8px 0;">Lade Verlauf…</div>
          <div style="flex:0 0 auto;">
            <hr>
            ${isClosed ? `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;background:#f3f4f6;border-radius:8px;margin-bottom:8px;">
              <span style="font-size:13px;">🔒 Dieses Ticket ist <strong>erledigt</strong>${tk.closedBy ? ` (geschlossen von ${esc(tk.closedBy)})` : ""}. Zum Antworten wieder öffnen.</span>
              <button type="button" id="umReopenFromBar" class="onboarding-btn-primary wt-preview-btn" style="padding:6px 14px;font-size:13px;">🔓 Wieder öffnen</button>
            </div>` : ""}
            <div id="umChatReplyBar" style="display:none;align-items:center;gap:8px;padding:6px 10px;background:#f3f4f6;border-left:4px solid #dc2626;border-radius:6px;margin-bottom:6px;">
              <div style="flex:1;min-width:0;">
                <div id="umChatReplySender" style="font-size:12px;font-weight:700;color:#dc2626;"></div>
                <div id="umChatReplyText" style="font-size:12px;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></div>
              </div>
              <button type="button" id="umChatReplyCancel" style="background:none;border:none;font-size:16px;cursor:pointer;">✕</button>
            </div>
            <div id="umReplyComposerWrap" style="${isClosed ? "display:none;" : ""}">
              <label><strong>Antworten als Kundenservice</strong></label>
              <textarea id="umChatReply" rows="3" style="width:100%;"></textarea>
              <input type="file" id="umChatFile" accept="image/*,video/*,application/pdf" style="display:none;">
              <div id="umVoiceBar" style="display:none;align-items:center;gap:8px;padding:8px 10px;background:#111827;color:#fff;border-radius:12px;margin-top:8px;">
                <button type="button" id="umVoiceTrash" title="Aufnahme löschen" style="background:none;border:none;color:#ef4444;font-size:18px;cursor:pointer;">🗑</button>
                <strong id="umVoiceTime" style="color:#ef4444;font-size:13px;min-width:42px;">00:00</strong>
                <canvas id="umVoiceWave" width="220" height="32" style="flex:1;height:32px;min-width:80px;"></canvas>
                <button type="button" id="umVoiceLock" title="Sperren (freihändig)" style="background:#1f2937;border:1px solid #4b5563;color:#fff;border-radius:14px;padding:4px 9px;font-size:12px;cursor:pointer;">🔒 Sperren</button>
                <button type="button" id="umVoiceSend" class="onboarding-btn-primary wt-preview-btn" style="padding:6px 14px;">Senden</button>
              </div>
              <div id="umChatInputActions" style="display:flex;gap:8px;margin-top:10px;align-items:center;">
                <button type="button" class="bs-chip-btn" id="umChatAttachBtn" title="Bild, Video oder PDF anhängen">📎 Datei</button>
                <button type="button" class="onboarding-btn-primary wt-preview-btn" id="umChatSendBtn">🎤 Sprachnachricht</button>
                <span id="umChatMsg" style="align-self:center;font-size:13px;"></span>
              </div>
            </div>
          </div>`;

        document.getElementById("umCustomerTicketSwitch")?.addEventListener("change", e => {
          const found = allTickets.find(x => ticketKeyOf(x) === e.target.value);
          if (found) {
            openTicketDetail(found);
            renderFilteredTicketList();
          }
        });

        const applyStatusUpdate = async (newStatus, opts) => {
          if (!isRealTicket || !global.FKCloud.updateSupportTicketStatus) return;
          try {
            await global.FKCloud.updateSupportTicketStatus(ticketId, newStatus, Object.assign({
              actorName: staffActorName,
              ticketNumber,
              chatId,
              addSystemMessage: true
            }, opts || {}));
            tk.status = newStatus;
            if (opts && opts.assignedTo !== undefined) tk.assignedTo = opts.assignedTo;
            openTicketDetail(tk);
          } catch (err) {
            alert("Status konnte nicht geändert werden: " + (err.message || err));
          }
        };

        document.getElementById("umTicketStatusSelect")?.addEventListener("change", e => {
          applyStatusUpdate(e.target.value);
        });
        document.getElementById("umTicketClaimBtn")?.addEventListener("click", () => {
          applyStatusUpdate("bearbeitung", { assignedTo: staffActorName });
        });
        document.getElementById("umTicketToggleCloseBtn")?.addEventListener("click", () => {
          applyStatusUpdate(isClosed ? "offen" : "erledigt");
        });
        document.getElementById("umReopenFromBar")?.addEventListener("click", () => {
          applyStatusUpdate("offen");
        });

        const unsubs = [];
        if (global.FKCloud.subscribeUserStatus) {
          unsubs.push(global.FKCloud.subscribeUserStatus(uid, st => {
            const el = document.getElementById("umChatStatus");
            if (!el || !st) return;
            el.textContent = st.isTyping ? "schreibt…" : st.isOnline ? "● online" : "offline";
            el.style.color = st.isTyping ? "#dc2626" : st.isOnline ? "#16a34a" : "";
          }));
        }

        let pendingChatUploads = [];
        let renderedMsgMetaMap = {};
        let lastAllMsgs = [];
        const selectedMsgIds = new Set();
        let activeReplyTarget = null;
        const ticketExtraBase = isRealTicket ? { ticketId, ticketNumber } : {};

        const getQuickWebReactions = () => {
          try {
            const saved = JSON.parse(localStorage.getItem("FK_RECENT_REACTIONS") || "[]");
            const merged = [];
            (Array.isArray(saved) ? saved : []).concat(CLASSIC_CHAT_REACTIONS).forEach(em => {
              if (em && !merged.includes(em)) merged.push(em);
            });
            return merged.slice(0, 7);
          } catch (_) { return CLASSIC_CHAT_REACTIONS; }
        };
        const rememberWebReaction = em => {
          try {
            const cur = JSON.parse(localStorage.getItem("FK_RECENT_REACTIONS") || "[]").filter(x => x !== em);
            cur.unshift(em);
            localStorage.setItem("FK_RECENT_REACTIONS", JSON.stringify(cur.slice(0, 5)));
          } catch (_) {}
        };

        const updateSelectionUi = () => {
          const selBar = document.getElementById("umChatSelBar");
          const hdrNorm = document.getElementById("umChatHeaderNormal");
          const reactBanner = document.getElementById("umChatReactBanner");
          const countEl = document.getElementById("umSelCount");
          const replyBtn = document.getElementById("umSelReply");
          const copyBtn = document.getElementById("umSelCopy");
          if (!selBar || !hdrNorm || !reactBanner) return;
          const selectedMsgs = lastAllMsgs.filter(m => m.id && selectedMsgIds.has(m.id));
          if (!selectedMsgs.length) {
            selBar.style.display = "none";
            reactBanner.style.display = "none";
            hdrNorm.style.display = "block";
            return;
          }
          hdrNorm.style.display = "none";
          selBar.style.display = "flex";
          if (countEl) countEl.textContent = String(selectedMsgs.length);
          if (replyBtn) replyBtn.style.display = selectedMsgs.length === 1 ? "inline-block" : "none";
          if (copyBtn) copyBtn.style.display = selectedMsgs.some(m => (m.text || "").trim()) ? "inline-block" : "none";
          if (selectedMsgs.length === 1) {
            const single = selectedMsgs[0];
            const myReact = (single.reactions || {}).kundenservice || "";
            reactBanner.style.display = "flex";
            reactBanner.innerHTML = getQuickWebReactions().map(em =>
              `<button type="button" data-um-banner-react="${esc(em)}" style="background:${myReact === em ? "#dc2626" : "transparent"};border:none;border-radius:14px;font-size:18px;cursor:pointer;padding:2px 6px;">${em}</button>`
            ).join("") +
            `<button type="button" id="umBannerReactAll" title="Alle Emojis" style="background:#374151;color:#fff;border:none;border-radius:14px;font-size:15px;font-weight:700;cursor:pointer;padding:2px 8px;">＋</button>` +
            (myReact ? `<button type="button" data-um-banner-react="${esc(myReact)}" style="background:#7f1d1d;color:#fecaca;border:none;border-radius:12px;font-size:12px;cursor:pointer;padding:2px 8px;">✕</button>` : "");
          } else {
            reactBanner.style.display = "none";
          }
        };

        const clearSelection = () => {
          selectedMsgIds.clear();
          updateSelectionUi();
          onMsgs(lastAllMsgs, true);
        };

        const onMsgs = (msgs, keepScroll) => {
          const wrap = document.getElementById("umChatMsgs");
          if (!wrap) return;
          const prevScroll = wrap.scrollTop;
          lastAllMsgs = msgs;
          const combined = msgs.concat(pendingChatUploads);
          renderedMsgMetaMap = {};
          let lastDay = "";
          wrap.innerHTML = combined.length ? combined.map((m, mIdx) => {
            const day = m.timestamp ? new Date(m.timestamp).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" }) : "";
            const sep = day && day !== lastDay
              ? `<div style="text-align:center;margin:12px 0;"><span style="background:#6b7280;color:#fff;padding:2px 10px;border-radius:6px;font-size:12px;">${esc(day)}</span></div>` : "";
            lastDay = day || lastDay;
            if (m.isSystemMessage || m.from === "system") {
              return sep + `<div style="text-align:center;margin:8px 0;"><span style="display:inline-block;background:#f3f4f6;color:#374151;border:1px solid #d1d5db;padding:4px 12px;border-radius:99px;font-size:12px;">${esc(m.text || "")} · ${esc(m.time || "")}</span></div>`;
            }
            const mine = m.from === "me";
            const msgKey = m.id || m.localTempId || ("idx_" + mIdx);
            renderedMsgMetaMap[msgKey] = {
              fromName: mine ? (m.staffName || "Kundenservice") : name,
              timestamp: m.timestamp || 0,
              isHd: !!m.isHd,
              mediaMime: m.mediaMime || "",
              reactions: m.reactions || {},
              overlayJson: m.mediaOverlayJson || "",
              text: m.text || "",
              isMine: mine
            };
            const isSelected = m.id && selectedMsgIds.has(m.id);
            const isStarred = !!m.isStarred || (Array.isArray(m.starredBy) && m.starredBy.includes("kundenservice"));
            const bubble = mine
              ? "background:#fff;color:#000;border:1px solid #ccc;border-radius:16px 16px 4px 16px;"
              : "background:#2196F3;color:#fff;border-radius:16px 16px 16px 4px;";
            const reactionsObj = m.reactions && typeof m.reactions === "object" ? m.reactions : {};
            const counts = {};
            Object.values(reactionsObj).forEach(em => { if (em) counts[em] = (counts[em] || 0) + 1; });
            const myReaction = reactionsObj.kundenservice || "";
            const reactionPills = Object.keys(counts).map(em => {
              const isMine = em === myReaction;
              const label = isMine ? (counts[em] > 1 ? `${em} ${counts[em]} ✕` : `${em} ✕`) : (counts[em] > 1 ? `${em} ${counts[em]}` : em);
              return `<button type="button" data-um-react-pill="${esc(em)}" data-msg-id="${esc(m.id || "")}" data-msg-col="${esc(m.sourceCol || (isRealTicket ? "ticket" : "direct"))}" title="${isMine ? "Klicken zum Entfernen" : "Reaktion setzen"}"
                style="border:none;border-radius:12px;padding:2px 7px;font-size:12px;cursor:pointer;background:${isMine ? "#dc2626" : "#374151"};color:#fff;">${esc(label)}</button>`;
            }).join("");
            const replyQuote = (m.replyToSender || m.replyToText) ? `
              <div style="margin-bottom:6px;padding:5px 8px;border-left:3px solid #dc2626;background:rgba(0,0,0,.08);border-radius:6px;font-size:12px;">
                <div style="font-weight:700;">${esc(m.replyToSender || "Nachricht")}</div>
                <div style="opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(m.replyToText || "Medien")}</div>
              </div>` : "";
            const audioBlock = m.audioUrl ? `
              <div style="margin-bottom:6px;">
                <audio controls src="${esc(m.audioUrl)}" style="max-width:260px;height:36px;"></audio>
              </div>` : "";
            const uploadBlock = m.isUploading ? `
              <div id="umUpWrap_${esc(m.localTempId)}" style="margin-top:6px;">
                <div id="umUpTxt_${esc(m.localTempId)}" style="font-size:11px;font-weight:700;margin-bottom:4px;">
                  Wird hochgeladen: ${esc(formatMbProgressText(m.bytesTransferred, m.totalBytes, m.progress))}
                </div>
                <div style="width:100%;height:7px;background:#e5e7eb;border-radius:99px;overflow:hidden;">
                  <div id="umUpBar_${esc(m.localTempId)}" style="height:100%;width:${Math.max(0, Math.min(100, m.progress || 0))}%;background:#dc2626;transition:width .15s;"></div>
                </div>
              </div>` : "";
            return sep + `<div data-um-msg-row="${esc(m.id || "")}" data-msg-col="${esc(m.sourceCol || (isRealTicket ? "ticket" : "direct"))}" style="display:flex;justify-content:${mine ? "flex-end" : "flex-start"};margin:4px 0;padding:2px 4px;border-radius:10px;background:${isSelected ? "rgba(220,38,38,.18)" : "transparent"};">
              <div class="um-chat-bubble" data-um-msg-id="${esc(m.id || "")}" data-msg-col="${esc(m.sourceCol || (isRealTicket ? "ticket" : "direct"))}" style="max-width:300px;padding:12px;user-select:none;${bubble}">
                ${mine ? `<div style="font-size:12px;font-weight:700;opacity:.75;margin-bottom:2px;">${esc(m.staffName || "Kundenservice")}${m.isHd ? " · HD" : ""}</div>` : ""}
                ${replyQuote}
                ${(m.mediaUrls || []).map(u => {
                  const isV = m.mediaMime && m.mediaMime.startsWith("video/") || /\.(mp4|mov|webm)(\?|$)/i.test(u);
                  const isP = m.mediaMime === "application/pdf" || /\.pdf(\?|$)/i.test(u);
                  const ov = renderOverlaySvgHtml(m.mediaOverlayJson);
                  return isV
                    ? `<div style="position:relative;display:inline-block;margin-bottom:6px;cursor:pointer;" class="um-media-thumb" data-media="${esc(u)}" data-msg-key="${esc(msgKey)}">
                         <video src="${esc(u)}" preload="metadata" muted playsinline style="max-width:260px;border-radius:10px;display:block;pointer-events:none;"></video>
                         ${ov}
                         <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.22);border-radius:10px;">
                           <span style="width:44px;height:44px;border-radius:50%;background:rgba(0,0,0,.72);color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px;">▶</span>
                         </div>
                       </div>`
                    : isP
                      ? `<div style="position:relative;width:220px;height:160px;margin-bottom:6px;border-radius:10px;overflow:hidden;border:1px solid #d1d5db;background:#fff;cursor:pointer;" class="um-media-thumb" data-media="${esc(u)}" data-msg-key="${esc(msgKey)}">
                           <iframe src="${esc(u)}#page=1&toolbar=0&navpanes=0&scrollbar=0" style="width:100%;height:100%;border:none;pointer-events:none;background:#fff;"></iframe>
                           ${ov}
                           <div style="position:absolute;left:6px;bottom:6px;background:rgba(0,0,0,.74);color:#fff;padding:3px 8px;border-radius:6px;font-size:11px;font-weight:700;">📄 PDF</div>
                         </div>`
                      : `<div style="position:relative;display:inline-block;margin-bottom:6px;"><img src="${esc(u)}" data-media="${esc(u)}" data-msg-key="${esc(msgKey)}" class="um-media-thumb" style="max-width:220px;border-radius:10px;display:block;cursor:zoom-in;">${ov}</div>`;
                }).join("")}
                ${audioBlock}
                <div style="font-size:16px;">${esc(m.text || (((m.mediaUrls || []).length || m.audioUrl) ? "" : "(kein Text)"))}</div>
                ${uploadBlock}
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:4px;">
                  <div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center;">
                    ${reactionPills}
                  </div>
                  <div style="font-size:11px;opacity:.75;white-space:nowrap;">${isStarred ? "★ " : ""}${esc(m.time || "")}${mine ? (m.isUploading ? " ⏳" : " ✓✓") : ""}</div>
                </div>
              </div></div>`;
          }).join("") : `<p style="opacity:.75;">Noch keine Nachrichten in diesem Ticket.</p>`;
          wrap.scrollTop = keepScroll ? prevScroll : wrap.scrollHeight;
          updateSelectionUi();
        };

        let directMsgs = [], serviceMsgs = [];
        const mergeMsgs = () => {
          const all = directMsgs.concat(serviceMsgs)
            .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
          onMsgs(all);
        };

        if (isRealTicket && global.FKCloud.subscribeSupportTicketMessages) {
          unsubs.push(global.FKCloud.subscribeSupportTicketMessages(ticketId, msgs => {
            directMsgs = msgs;
            serviceMsgs = [];
            mergeMsgs();
          }));
        } else {
          if (global.FKCloud.subscribeChatMessages) {
            unsubs.push(global.FKCloud.subscribeChatMessages("direct", String(chatId).startsWith("service_") ? [uid, "kundenservice"].sort().join("_") : chatId, "kundenservice", "Kundenservice",
              msgs => { directMsgs = msgs; mergeMsgs(); }));
          }
          if (global.FKCloud.subscribeServiceMessages) {
            unsubs.push(global.FKCloud.subscribeServiceMessages(uid,
              msgs => { serviceMsgs = msgs; mergeMsgs(); }));
          }
        }
        state.unsubTicketDetail = () => unsubs.forEach(fn => { try { fn(); } catch (_) {} });

        const updateSendMicButton = () => {
          const replyEl = document.getElementById("umChatReply");
          const btn = document.getElementById("umChatSendBtn");
          if (!replyEl || !btn) return;
          const hasText = replyEl.value.trim().length > 0;
          btn.textContent = hasText ? "Antwort senden" : "🎤 Sprachnachricht";
        };
        document.getElementById("umChatReply")?.addEventListener("input", e => {
          updateSendMicButton();
          if (global.FKCloud.setTypingStatus) {
            global.FKCloud.setTypingStatus(
              { uid: "kundenservice", save_username: "Kundenservice" },
              e.target.value.trim() ? uid : null
            );
          }
        });

        // Selection Bar & Reaction Banner Actions
        document.getElementById("umSelClose")?.addEventListener("click", clearSelection);
        document.getElementById("umSelReply")?.addEventListener("click", () => {
          const sel = lastAllMsgs.filter(m => m.id && selectedMsgIds.has(m.id));
          if (sel.length !== 1) return;
          const t = sel[0];
          activeReplyTarget = {
            id: t.id,
            sender: t.from === "me" ? "Kundenservice" : name,
            text: t.text || (t.audioUrl ? "🎤 Sprachnachricht" : "📎 Medien")
          };
          const bar = document.getElementById("umChatReplyBar");
          document.getElementById("umChatReplySender").textContent = activeReplyTarget.sender;
          document.getElementById("umChatReplyText").textContent = activeReplyTarget.text;
          if (bar) bar.style.display = "flex";
          clearSelection();
        });
        document.getElementById("umChatReplyCancel")?.addEventListener("click", () => {
          activeReplyTarget = null;
          const bar = document.getElementById("umChatReplyBar");
          if (bar) bar.style.display = "none";
        });
        document.getElementById("umSelStar")?.addEventListener("click", async () => {
          const sel = lastAllMsgs.filter(m => m.id && selectedMsgIds.has(m.id));
          for (const m of sel) {
            await global.FKCloud.toggleChatMessageStar?.({
              sourceCol: m.sourceCol || (isRealTicket ? "ticket" : "direct"), ticketId, chatId, customerUid: uid, messageId: m.id, actorUid: "kundenservice"
            }).catch(() => {});
          }
          clearSelection();
        });
        document.getElementById("umSelCopy")?.addEventListener("click", () => {
          const txt = lastAllMsgs.filter(m => m.id && selectedMsgIds.has(m.id)).map(m => (m.text || "").trim()).filter(Boolean).join("\n");
          if (txt && navigator.clipboard) navigator.clipboard.writeText(txt).catch(() => {});
          const msgEl = document.getElementById("umChatMsg");
          if (msgEl && txt) msgEl.textContent = "✓ Kopiert";
          clearSelection();
        });
        document.getElementById("umSelDelete")?.addEventListener("click", async () => {
          const sel = lastAllMsgs.filter(m => m.id && selectedMsgIds.has(m.id));
          if (!sel.length || !confirm(`${sel.length} Nachricht(en) wirklich löschen?`)) return;
          for (const m of sel) {
            await global.FKCloud.deleteChatMessage?.({
              sourceCol: m.sourceCol || (isRealTicket ? "ticket" : "direct"), ticketId, chatId, customerUid: uid, messageId: m.id
            }).catch(() => {});
          }
          clearSelection();
        });
        document.getElementById("umSelForward")?.addEventListener("click", async () => {
          const sel = lastAllMsgs.filter(m => m.id && selectedMsgIds.has(m.id));
          if (!sel.length) return;
          const targets = allTickets.filter(t => t.status !== "erledigt");
          if (!targets.length) { alert("Keine offenen Ziel-Tickets gefunden."); return; }
          const choiceStr = prompt("Weiterleiten an (Nummer eingeben):\n" + targets.map((t, i) => `${i + 1}. #${t.ticketNumber} · ${t.userName}`).join("\n"));
          const idx = Number(choiceStr) - 1;
          const target = Number.isInteger(idx) && targets[idx] ? targets[idx] : null;
          if (!target) return;
          for (const m of sel) {
            const targetExtra = target.ticketId ? { ticketId: target.ticketId, ticketNumber: target.ticketNumber } : {};
            if ((m.mediaUrls && m.mediaUrls.length) || m.audioUrl) {
              const u = m.audioUrl || m.mediaUrls[0];
              await global.FKCloud.sendKundenserviceMedia(target.chatId, target.uid, staffActorName, u, m.text || "", Object.assign({
                isHd: !!m.isHd, mediaMime: m.mediaMime || "", mediaOverlayJson: m.mediaOverlayJson || "", isAudio: !!m.audioUrl
              }, targetExtra)).catch(() => {});
            } else if (m.text) {
              await global.FKCloud.sendKundenserviceReply(target.chatId, target.uid, staffActorName, m.text, targetExtra).catch(() => {});
            }
          }
          const msgEl = document.getElementById("umChatMsg");
          if (msgEl) msgEl.textContent = `✓ Weitergeleitet an #${target.ticketNumber}`;
          clearSelection();
        });
        document.getElementById("umChatReactBanner")?.addEventListener("click", async e => {
          const sel = lastAllMsgs.filter(m => m.id && selectedMsgIds.has(m.id));
          if (sel.length !== 1) return;
          const targetMsg = sel[0];
          const pickBtn = e.target.closest("[data-um-banner-react]");
          if (pickBtn) {
            const em = pickBtn.getAttribute("data-um-banner-react");
            rememberWebReaction(em);
            await global.FKCloud.toggleChatMessageReaction?.({
              sourceCol: targetMsg.sourceCol || (isRealTicket ? "ticket" : "direct"), ticketId, chatId, customerUid: uid, messageId: targetMsg.id, emoji: em, actorUid: "kundenservice"
            }).catch(() => {});
            clearSelection();
            return;
          }
          if (e.target.closest("#umBannerReactAll")) {
            openEmojiPickerModal("Reaktion wählen", async em => {
              rememberWebReaction(em);
              await global.FKCloud.toggleChatMessageReaction?.({
                sourceCol: targetMsg.sourceCol || (isRealTicket ? "ticket" : "direct"), ticketId, chatId, customerUid: uid, messageId: targetMsg.id, emoji: em, actorUid: "kundenservice"
              }).catch(() => {});
              clearSelection();
            });
          }
        });

        const msgsEl = document.getElementById("umChatMsgs");
        let pressTimer = null;
        let didLongPress = false;
        msgsEl?.addEventListener("pointerdown", e => {
          const bub = e.target.closest(".um-chat-bubble");
          if (!bub) return;
          const id = bub.getAttribute("data-um-msg-id");
          if (!id) return;
          didLongPress = false;
          clearTimeout(pressTimer);
          pressTimer = setTimeout(() => {
            didLongPress = true;
            if (selectedMsgIds.has(id)) selectedMsgIds.delete(id);
            else selectedMsgIds.add(id);
            onMsgs(lastAllMsgs, true);
          }, 420);
        });
        ["pointerup", "pointerleave", "pointercancel"].forEach(evName => {
          msgsEl?.addEventListener(evName, () => clearTimeout(pressTimer));
        });
        msgsEl?.addEventListener("contextmenu", e => {
          const bub = e.target.closest(".um-chat-bubble");
          if (!bub) return;
          const id = bub.getAttribute("data-um-msg-id");
          if (!id) return;
          e.preventDefault();
          if (selectedMsgIds.has(id)) selectedMsgIds.delete(id);
          else selectedMsgIds.add(id);
          onMsgs(lastAllMsgs, true);
        });
        msgsEl?.addEventListener("click", async e => {
          if (didLongPress) { didLongPress = false; return; }
          const reactPill = e.target.closest("[data-um-react-pill]");
          if (reactPill && global.FKCloud.toggleChatMessageReaction) {
            const emoji = reactPill.getAttribute("data-um-react-pill");
            const messageId = reactPill.getAttribute("data-msg-id");
            const sourceCol = reactPill.getAttribute("data-msg-col") || (isRealTicket ? "ticket" : "direct");
            await global.FKCloud.toggleChatMessageReaction({
              sourceCol, ticketId, chatId, customerUid: uid, messageId, emoji, actorUid: "kundenservice"
            }).catch(() => {});
            return;
          }
          if (selectedMsgIds.size > 0) {
            const bub = e.target.closest(".um-chat-bubble");
            const id = bub && bub.getAttribute("data-um-msg-id");
            if (id) {
              if (selectedMsgIds.has(id)) selectedMsgIds.delete(id);
              else selectedMsgIds.add(id);
              onMsgs(lastAllMsgs, true);
              return;
            }
          }
          const mediaBox = e.target.closest(".um-media-thumb");
          if (mediaBox) {
            const msgKey = mediaBox.getAttribute("data-msg-key") || "";
            const meta = renderedMsgMetaMap[msgKey] || { fromName: name };
            openMediaViewer(mediaBox.getAttribute("data-media"), meta, chatId, uid);
          }
        });

        const uploadAndSendFile = async ({ file: editedFile, caption, isHd, mediaMime, mediaOverlayJson, isAudio }) => {
          const msgEl = document.getElementById("umChatMsg");
          const tempId = "up_" + Date.now();
          const localPreviewUrl = URL.createObjectURL(editedFile);
          const replyExtra = activeReplyTarget
            ? { replyToId: activeReplyTarget.id, replyToSender: activeReplyTarget.sender, replyToText: activeReplyTarget.text }
            : {};
          activeReplyTarget = null;
          const rBar = document.getElementById("umChatReplyBar");
          if (rBar) rBar.style.display = "none";

          const pendingObj = Object.assign({
            localTempId: tempId,
            from: "me",
            sender: "Kundenservice",
            staffName: staffActorName,
            text: caption || "",
            mediaUrls: isAudio ? [] : [localPreviewUrl],
            audioUrl: isAudio ? localPreviewUrl : "",
            mediaMime,
            mediaOverlayJson: mediaOverlayJson || "",
            isHd: !!isHd,
            isUploading: true,
            progress: 0,
            bytesTransferred: 0,
            totalBytes: editedFile.size || 0,
            time: new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }),
            timestamp: Date.now()
          }, replyExtra);
          pendingChatUploads.push(pendingObj);
          mergeMsgs();
          if (msgEl) msgEl.textContent = isAudio ? "Lade Sprachnachricht hoch…" : "Lade Datei hoch…";
          try {
            const targetStorageChatId = String(chatId).startsWith("service_")
              ? [uid, "kundenservice"].sort().join("_")
              : chatId;
            const url = await global.FKCloud.uploadChatImage(targetStorageChatId, editedFile, prog => {
              pendingObj.progress = prog.progress;
              pendingObj.bytesTransferred = prog.bytesTransferred;
              pendingObj.totalBytes = prog.totalBytes;
              const txtEl = document.getElementById("umUpTxt_" + tempId);
              const barEl = document.getElementById("umUpBar_" + tempId);
              if (txtEl) txtEl.textContent = "Wird hochgeladen: " + formatMbProgressText(prog.bytesTransferred, prog.totalBytes, prog.progress);
              if (barEl) barEl.style.width = `${prog.progress}%`;
            });
            await global.FKCloud.sendKundenserviceMedia(chatId, uid, staffActorName, url, caption || "", Object.assign({
              isHd: !!isHd,
              mediaMime,
              mediaOverlayJson: mediaOverlayJson || "",
              isAudio: !!isAudio
            }, replyExtra, ticketExtraBase));
            pendingChatUploads = pendingChatUploads.filter(x => x.localTempId !== tempId);
            URL.revokeObjectURL(localPreviewUrl);
            mergeMsgs();
            if (msgEl) msgEl.textContent = url ? "✓ Gesendet" : "Upload fehlgeschlagen";
          } catch (err) {
            pendingChatUploads = pendingChatUploads.filter(x => x.localTempId !== tempId);
            URL.revokeObjectURL(localPreviewUrl);
            mergeMsgs();
            if (msgEl) msgEl.textContent = String(err.message || err);
          }
        };

        document.getElementById("umChatAttachBtn")?.addEventListener("click", () => {
          document.getElementById("umChatFile")?.click();
        });
        document.getElementById("umChatFile")?.addEventListener("change", e => {
          const file = e.target.files && e.target.files[0];
          e.target.value = "";
          if (!file) return;
          openChatMediaEditor(file, name, res => uploadAndSendFile(res));
        });

        // Live Waveform Voice Recorder in WebTool
        let webRec = null, webStream = null, webChunks = [], webAudioCtx = null, webRaf = null;
        let webRecStart = 0, webWaveBars = [], webLocked = false;
        const stopWebRecorder = async shouldSend => {
          cancelAnimationFrame(webRaf);
          if (webAudioCtx) { try { webAudioCtx.close(); } catch (_) {} webAudioCtx = null; }
          const vBar = document.getElementById("umVoiceBar");
          const iAct = document.getElementById("umChatInputActions");
          if (vBar) vBar.style.display = "none";
          if (iAct) iAct.style.display = "flex";
          if (!webRec) return;
          const rec = webRec;
          webRec = null;
          const done = new Promise(res => { rec.onstop = res; });
          try { if (rec.state !== "inactive") rec.stop(); } catch (_) {}
          await done;
          if (webStream) { webStream.getTracks().forEach(t => t.stop()); webStream = null; }
          if (shouldSend && webChunks.length) {
            const mime = rec.mimeType || "audio/webm";
            const blob = new Blob(webChunks, { type: mime });
            if (blob.size > 0) {
              const ext = mime.includes("mp4") ? "m4a" : "webm";
              const audioFile = new File([blob], `voice_${Date.now()}.${ext}`, { type: mime });
              await uploadAndSendFile({ file: audioFile, caption: "", isHd: false, mediaMime: mime, mediaOverlayJson: "", isAudio: true });
            }
          }
          webChunks = [];
        };
        const startWebRecorder = async () => {
          if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            alert("Mikrofon wird von diesem Browser nicht unterstützt.");
            return;
          }
          try {
            webStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mime = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
            webRec = mime ? new MediaRecorder(webStream, { mimeType: mime }) : new MediaRecorder(webStream);
            webChunks = [];
            webWaveBars = [];
            webLocked = false;
            webRec.ondataavailable = ev => { if (ev.data && ev.data.size > 0) webChunks.push(ev.data); };
            webRec.start(150);
            webRecStart = Date.now();

            const vBar = document.getElementById("umVoiceBar");
            const iAct = document.getElementById("umChatInputActions");
            const lockBtn = document.getElementById("umVoiceLock");
            if (iAct) iAct.style.display = "none";
            if (vBar) vBar.style.display = "flex";
            if (lockBtn) { lockBtn.textContent = "🔒 Sperren"; lockBtn.style.background = "#1f2937"; }

            const AC = window.AudioContext || window.webkitAudioContext;
            let analyser = null, freqData = null;
            if (AC) {
              webAudioCtx = new AC();
              const src = webAudioCtx.createMediaStreamSource(webStream);
              analyser = webAudioCtx.createAnalyser();
              analyser.fftSize = 64;
              src.connect(analyser);
              freqData = new Uint8Array(analyser.frequencyBinCount);
            }
            const waveCanvas = document.getElementById("umVoiceWave");
            const wctx = waveCanvas ? waveCanvas.getContext("2d") : null;
            let lastSample = 0;
            const drawWave = () => {
              const now = Date.now();
              const sec = Math.floor((now - webRecStart) / 1000);
              const tEl = document.getElementById("umVoiceTime");
              if (tEl) tEl.textContent = `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
              if (now - lastSample > 70) {
                lastSample = now;
                let amp = 0.15;
                if (analyser && freqData) {
                  analyser.getByteFrequencyData(freqData);
                  const sum = freqData.reduce((a, b) => a + b, 0);
                  amp = Math.min(1, Math.max(0.1, (sum / freqData.length) / 110));
                }
                webWaveBars.push(amp);
                if (webWaveBars.length > 48) webWaveBars.shift();
              }
              if (wctx && waveCanvas) {
                wctx.clearRect(0, 0, waveCanvas.width, waveCanvas.height);
                wctx.fillStyle = "#ef4444";
                const bw = 3, gap = 2, cy = waveCanvas.height / 2;
                let x = waveCanvas.width - bw;
                for (let i = webWaveBars.length - 1; i >= 0 && x >= 0; i--) {
                  const bh = Math.max(4, webWaveBars[i] * (waveCanvas.height * 0.85));
                  wctx.fillRect(x, cy - bh / 2, bw, bh);
                  x -= (bw + gap);
                }
              }
              if (webRec) webRaf = requestAnimationFrame(drawWave);
            };
            drawWave();
          } catch (err) {
            alert("Mikrofon-Zugriff verweigert: " + (err.message || err));
          }
        };
        document.getElementById("umVoiceTrash")?.addEventListener("click", () => stopWebRecorder(false));
        document.getElementById("umVoiceSend")?.addEventListener("click", () => stopWebRecorder(true));
        document.getElementById("umVoiceLock")?.addEventListener("click", e => {
          webLocked = !webLocked;
          e.currentTarget.textContent = webLocked ? "🔒 Gesperrt" : "🔒 Sperren";
          e.currentTarget.style.background = webLocked ? "#dc2626" : "#1f2937";
        });

        document.getElementById("umChatSendBtn")?.addEventListener("click", async () => {
          const replyEl = document.getElementById("umChatReply");
          const text = replyEl ? replyEl.value.trim() : "";
          const msg = document.getElementById("umChatMsg");
          if (!text) {
            await startWebRecorder();
            return;
          }
          try {
            const replyExtra = activeReplyTarget
              ? { replyToId: activeReplyTarget.id, replyToSender: activeReplyTarget.sender, replyToText: activeReplyTarget.text }
              : {};
            await global.FKCloud.sendKundenserviceReply(chatId, uid, staffActorName, text, Object.assign({}, replyExtra, ticketExtraBase));
            activeReplyTarget = null;
            const rBar = document.getElementById("umChatReplyBar");
            if (rBar) rBar.style.display = "none";
            if (global.FKCloud.setTypingStatus) {
              global.FKCloud.setTypingStatus({ uid: "kundenservice", save_username: "Kundenservice" }, null);
            }
            replyEl.value = "";
            updateSendMicButton();
            msg.textContent = "✓ Gesendet";
          } catch (err) { msg.textContent = String(err.message || err); }
        });
      };

      const renderFilteredTicketList = () => {
        const listEl = document.getElementById("umChatList");
        if (!listEl) return;
        updateFolderHighlights();
        const q = searchQuery.trim().toLowerCase();
        const filtered = allTickets.filter(tk => {
          const st = STATUS_META[tk.status] ? tk.status : "offen";
          if (activeFolder !== "alle" && st !== activeFolder) return false;
          if (!q) return true;
          const cust = state.customers.find(c => (c.docId || c.uid) === tk.uid);
          const displayName = cust ? getFullName(cust) : (tk.userName || "");
          return displayName.toLowerCase().includes(q)
            || String(tk.ticketNumber || "").toLowerCase().includes(q)
            || String(tk.subject || "").toLowerCase().includes(q)
            || String(tk.lastMessageText || "").toLowerCase().includes(q);
        });

        if (!filtered.length) {
          const emptyLabel = activeFolder === "offen"
            ? "Keine offenen Tickets vorhanden."
            : activeFolder === "alle"
              ? "Noch keine Kundenservice-Tickets."
              : `Keine Tickets im Reiter „${(STATUS_META[activeFolder] || {}).label || activeFolder}“.`;
          listEl.innerHTML = `<p style="padding:16px;opacity:.75;">${emptyLabel}</p>`;
          return;
        }

        listEl.innerHTML = filtered.map(tk => {
          const key = ticketKeyOf(tk);
          const cust = state.customers.find(c => (c.docId || c.uid) === tk.uid);
          const displayName = cust ? getFullName(cust) : (tk.userName && tk.userName !== tk.uid ? tk.userName : "Kunde");
          const avatar = cust ? avatarHtml(cust, 44)
            : (tk.userAvatar && tk.userAvatar !== "default"
              ? `<img src="${esc(tk.userAvatar)}" style="width:44px;height:44px;border-radius:50%;object-fit:cover;" onerror="this.style.display='none'">`
              : `<div style="width:44px;height:44px;border-radius:50%;background:#e5e7eb;display:flex;align-items:center;justify-content:center;font-weight:700;">${esc(displayName.slice(0, 1).toUpperCase())}</div>`);
          const stKey = STATUS_META[tk.status] ? tk.status : "offen";
          const stInfo = STATUS_META[stKey];
          const isSel = key === selectedTicketKey;
          const age = tk.lastMessageTimestamp ? mailAge(new Date(tk.lastMessageTimestamp).toISOString()) : { num: "–", unit: "" };
          const unreadPill = Number(tk.unreadByAdmin || 0) > 0
            ? `<span style="background:#dc2626;color:#fff;border-radius:99px;padding:1px 6px;font-size:10px;font-weight:700;">${tk.unreadByAdmin} neu</span>` : "";
          return `<div data-um-ticket-key="${esc(key)}" style="padding:12px 150px 12px 12px;border-bottom:2px solid ${isSel ? "#dc2626" : "#9ca3af"};${isSel ? "border-top:2px solid #dc2626;background:#fef2f2;" : ""}cursor:pointer;position:relative;">
            <div style="display:flex;gap:10px;align-items:center;">
              ${avatar}
              <div style="min-width:0;flex:1;">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <strong>${esc(displayName)}</strong>
                  <span style="background:${stInfo.bg};color:#fff;padding:1px 7px;border-radius:99px;font-size:10px;font-weight:700;">${esc(stInfo.label)}</span>
                  ${unreadPill}
                </div>
                <div style="font-size:11px;opacity:.7;margin-top:1px;">#${esc(tk.ticketNumber || "Chat")}${tk.assignedTo ? ` · 👤 ${esc(tk.assignedTo)}` : ""}</div>
                <div style="opacity:.82;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">${esc(tk.lastMessageText || tk.subject || "")}</div>
              </div>
            </div>
            <div style="position:absolute;right:0;top:0;bottom:0;display:flex;background:#111827;color:#fff;border-radius:12px 0 0 12px;overflow:hidden;">
              <div style="display:flex;flex-direction:column;justify-content:space-around;padding:6px 8px;border-right:1px solid rgba(255,255,255,.25);">
                <button type="button" data-um-tk-open="${esc(key)}" title="Öffnen / Antworten" style="background:none;border:none;cursor:pointer;font-size:15px;color:#fff;">✎</button>
                <button type="button" data-um-tk-info="${esc(key)}" title="Ticket-Info" style="background:none;border:none;cursor:pointer;font-size:15px;color:#fff;">ⓘ</button>
                <button type="button" data-um-tk-close="${esc(key)}" title="${stKey === "erledigt" ? "Wieder öffnen" : "Ticket schließen"}" style="background:none;border:none;cursor:pointer;font-size:15px;color:${stKey === "erledigt" ? "#86efac" : "#fca5a5"};">${stKey === "erledigt" ? "🔓" : "✓"}</button>
              </div>
              <div style="display:flex;flex-direction:column;justify-content:center;padding:6px 10px;text-align:center;line-height:1.15;min-width:64px;">
                <div style="font-size:11px;opacity:.85;">vor</div>
                <div style="font-size:20px;font-weight:800;">${age.num}</div>
                <div style="font-size:11px;opacity:.85;">${age.unit}</div>
              </div>
            </div>
          </div>`;
        }).join("");

        listEl.querySelectorAll("[data-um-ticket-key]").forEach(row => {
          row.addEventListener("click", () => {
            const key = row.getAttribute("data-um-ticket-key");
            const tk = allTickets.find(x => ticketKeyOf(x) === key);
            if (tk) {
              openTicketDetail(tk);
              renderFilteredTicketList();
            }
          });
        });
        listEl.querySelectorAll("[data-um-tk-open]").forEach(btn => {
          btn.addEventListener("click", e => {
            e.stopPropagation();
            btn.closest("[data-um-ticket-key]")?.click();
          });
        });
        listEl.querySelectorAll("[data-um-tk-info]").forEach(btn => {
          btn.addEventListener("click", e => {
            e.stopPropagation();
            const key = btn.getAttribute("data-um-tk-info");
            const tk = allTickets.find(x => ticketKeyOf(x) === key);
            const detail = document.getElementById("umChatDetail");
            if (!detail || !tk) return;
            const cust = state.customers.find(c => (c.docId || c.uid) === tk.uid);
            const displayName = cust ? getFullName(cust) : (tk.userName || "Kunde");
            detail.innerHTML = `<h3 style="margin-top:0;">Ticket-Info #${esc(tk.ticketNumber || "Chat")}</h3>
              <table style="width:100%;border-collapse:collapse;">
                ${[
                  ["Ticket-Nummer", "#" + esc(tk.ticketNumber || "Legacy-Chat")],
                  ["Status", esc((STATUS_META[tk.status] || STATUS_META.offen).label)],
                  ["Bearbeiter", esc(tk.assignedTo || "Nicht zugewiesen")],
                  ["Kunde", esc(displayName)],
                  ["Login-ID", esc(cust ? (cust.save_username || "—") : (tk.userUsername || "—"))],
                  ["Kundenstatus", esc(cust ? getCustomerStatusLabel(getCustomerStatusKey(cust)) : "—")],
                  ["Erste Nachricht", esc(tk.subject || "—")],
                  ["Letzte Nachricht", esc(tk.lastMessageText || "—")],
                  ["Erstellt am", tk.createdAt ? new Date(tk.createdAt).toLocaleString("de-DE") : "—"],
                  ["Geschlossen", tk.closedAt ? `${new Date(tk.closedAt).toLocaleString("de-DE")} (${esc(tk.closedBy || "—")})` : "Offen"],
                  ["Kanal", "App Kundenservice-Ticket"]
                ].map(([k, v]) => `<tr><td style="border:1px solid #d1d5db;padding:9px;font-weight:700;width:170px;">${k}</td><td style="border:1px solid #d1d5db;padding:9px;">${v}</td></tr>`).join("")}
              </table>
              <div style="margin-top:14px;">
                <button type="button" id="umBackToTicketChat" class="onboarding-btn-primary wt-preview-btn">Zurück zum Ticket-Chat</button>
              </div>`;
            document.getElementById("umBackToTicketChat")?.addEventListener("click", () => openTicketDetail(tk));
          });
        });
        listEl.querySelectorAll("[data-um-tk-close]").forEach(btn => {
          btn.addEventListener("click", async e => {
            e.stopPropagation();
            const key = btn.getAttribute("data-um-tk-close");
            const tk = allTickets.find(x => ticketKeyOf(x) === key);
            if (!tk || !tk.ticketId || !global.FKCloud.updateSupportTicketStatus) return;
            const nextStatus = tk.status === "erledigt" ? "offen" : "erledigt";
            await global.FKCloud.updateSupportTicketStatus(tk.ticketId, nextStatus, {
              actorName: staffActorName,
              ticketNumber: tk.ticketNumber,
              chatId: tk.chatId,
              addSystemMessage: true
            }).catch(err => alert("Fehler: " + (err.message || err)));
          });
        });
      };

      box.querySelectorAll("[data-um-chat-cat]").forEach(el => {
        el.addEventListener("click", () => {
          activeFolder = el.getAttribute("data-um-chat-cat") || "offen";
          renderFilteredTicketList();
        });
      });
      document.getElementById("umTicketSearch")?.addEventListener("input", e => {
        searchQuery = e.target.value || "";
        renderFilteredTicketList();
      });

      if (global.FKCloud && typeof global.FKCloud.subscribeKundenserviceTickets === "function") {
        state.unsubTicketList = global.FKCloud.subscribeKundenserviceTickets(list => {
          allTickets = Array.isArray(list) ? list : [];
          renderFilteredTicketList();
        });
      } else if (global.FKCloud && typeof global.FKCloud.getKundenserviceTickets === "function") {
        global.FKCloud.getKundenserviceTickets().then(list => {
          allTickets = Array.isArray(list) ? list : [];
          renderFilteredTicketList();
        }).catch(() => {});
      }
    };
  }

  function renderWarnings(container, ctx) {
    state.activeView = "warnungen";
    state.activeContainer = container;
    state.activeCtx = ctx || {};
    const redList = state.customers.filter(c => Number(c.openPayments || 0) > 0);
    const yellowList = state.customers.filter(c => !!(c.accountStatusConflict || getCustomerStatusKey(c) === "unmigrated"));
    const mig = state.migration;
    container.innerHTML = `
      <div class="webseite-view um-view">
        <div class="ac-hero-head"><div>
          <h2>Warnungen</h2>
          <p class="webseite-subtitle">Rot = dringend bearbeiten · Gelb = anschauen, nicht dringend.</p>
        </div></div>
        ${mig.summary ? `<p style="opacity:.8;">Migration: ${mig.summary.checked} User geprüft, ${mig.summary.migrated} angepasst · aktuell ${state.customers.length} User gesamt.</p>` : ""}
        <h3 style="color:#dc2626;">🔺 Dringend (${redList.length})</h3>
        ${redList.length ? redList.map(c => `<div style="display:flex;align-items:center;gap:12px;padding:8px 4px;border-bottom:1px solid rgba(0,0,0,.07);">
          ${avatarHtml(c, 40)}
          <div style="flex:1;"><strong>${esc(getFullName(c))}</strong>
          <div style="opacity:.75;font-size:13px;">Offene Zahlungen: ${Number(c.openPayments || 0).toFixed(2).replace(".", ",")} € · Login-ID: ${esc(c.save_username || "—")}</div></div>
          <button type="button" class="um-act-btn" data-um-cedit="${esc(c.docId || c.uid)}">✎ Öffnen</button>
        </div>`).join("") : `<p style="opacity:.75;">Keine dringenden Warnungen.</p>`}
        <h3 style="color:#a16207;margin-top:22px;">🔺 Anschauen (${yellowList.length})</h3>
        ${yellowList.length ? yellowList.map(c => {
          const st = getCustomerStatusKey(c);
          const confirmSt = (st === "member" || st === "prospect" || st === "guest" || st === "former_member") ? st : "prospect";
          return `<div style="display:flex;align-items:center;gap:12px;padding:8px 4px;border-bottom:1px solid rgba(0,0,0,.07);">
          ${avatarHtml(c, 40)}
          <div style="flex:1;"><strong>${esc(getFullName(c))}</strong>
          <div style="opacity:.75;font-size:13px;">${esc(c.accountStatusConflictReason || "Konflikt prüfen")} · Login-ID: ${esc(c.save_username || "—")}</div></div>
          <span class="um-status-pill is-${st}">${esc(getCustomerStatusLabel(st))}</span>
          <button type="button" class="um-act-btn is-ok" data-um-confirm-conflict="${esc(c.docId || c.uid)}" data-um-confirm-status="${confirmSt}">✓ Bestätigen</button>
          <button type="button" class="um-act-btn" data-um-cedit="${esc(c.docId || c.uid)}">✎ Korrigieren</button>
        </div>`; }).join("") : `<p style="opacity:.75;">Keine gelben Warnungen.</p>`}
      </div>`;
    resolveAvatarImages(container);
    container.querySelectorAll("[data-um-cedit]").forEach(btn => {
      btn.addEventListener("click", () => {
        const found = state.customers.find(x => (x.docId || x.uid) === btn.getAttribute("data-um-cedit"));
        if (found) openCustomerModal(found, ctx);
      });
    });
    container.querySelectorAll("[data-um-confirm-conflict]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-um-confirm-conflict");
        const confirmSt = btn.getAttribute("data-um-confirm-status") || "prospect";
        const found = state.customers.find(x => (x.docId || x.uid) === id);
        if (!found || !isCloudReady()) return;
        btn.disabled = true;
        try {
          await global.FKCloud.updateCustomerUserAdmin(found, Object.assign({}, found, {
            accountStatus: confirmSt, customerStatus: confirmSt,
            accountStatusUpdatedBy: "webtool_admin", loginId: found.save_username,
            profileName: found.profileName || found.view_username,
            favoriteStudio: found.favStudio, membershipTier: found.membershipTier,
            membershipPrice: found.membershipPrice, openPayments: found.openPayments,
            adminNotes: found.adminNotes, isBlocked: found.isBlocked
          }));
          found.accountStatusConflict = false;
          found.accountStatusConflictReason = "";
          updateWarningBadge();
          renderWarnings(container, ctx);
        } catch (_) { btn.disabled = false; }
      });
    });
    if (!state.loaded) refreshFromCloud(ctx || {}, true).then(() => renderWarnings(container, ctx));
    else startRealtimeSubscriptions();
  }

  function renderCustomers(container, ctx) {
    state.activeView = "kunden";
    state.activeContainer = container;
    state.activeCtx = ctx || {};
    drawCustomers(container, ctx || {});
    // Regel 1.2: Beim Öffnen von „Nutzer: Kunden verwalten“ idempotente Migration automatisch anstoßen
    const finishLoad = async () => {
      if (!state.loaded) await refreshFromCloud(ctx || {}, true);
      else startRealtimeSubscriptions();
      await runAccountStatusMigration(ctx || {}, true);
    };
    finishLoad();
  }

  function renderInternal(container, ctx) {
    state.activeView = "intern";
    state.activeContainer = container;
    state.activeCtx = ctx || {};
    ensureCurrentAdminSeeded(ctx);
    drawInternal(container, ctx || {});
    if (!state.loaded) refreshFromCloud(ctx || {}, true);
    else startRealtimeSubscriptions();
  }

  global.FKUserManagement = {
    renderOverview,
    renderCustomers,
    renderWarnings,
    renderTickets,
    getWarningCounts,
    renderInternal,
    refreshFromCloud,
    runAccountStatusMigration,
    openCustomerModal,
    openInternalModal,
    PERMISSION_DEFS,
    STAFF_PRESETS
  };
})(window);
