// =========================================================================
// FitnessKind WebTool — Nutzer verwalten (Kunden & Intern getrennt)
//   - Kunden: Mitglieder, Interessenten & Gäste (Firestore: users)
//   - Intern: Mitarbeiter & Admins (Firestore: webtool_admins)
// =========================================================================
(function (global) {
  "use strict";

  const LOCAL_CACHE_KEY = "fk_webtool_user_mgmt_cache_v1";

  const PERMISSION_DEFS = [
    { key: "webapp",   short: "Studios",  label: "Studios & Anwendungen",      desc: "Studio verwalten, Anwendungen Übersicht, Dashboard, Kurse & Service" },
    { key: "inhalte",  short: "Inhalte",  label: "Inhalte verwalten",          desc: "Banner-Studio, News, Kurse, Pläne & Vorschau" },
    { key: "webseite", short: "Webseite", label: "Webseite & Baukasten",       desc: "Öffentliche Webseite, Baukasten & Zeitplaner" },
    { key: "kunden",   short: "Kunden",   label: "Nutzer: Kunden verwalten",   desc: "Mitglieder, Interessenten & Gäste bearbeiten" },
    { key: "intern",   short: "Intern",   label: "Nutzer: Intern & Admins",    desc: "Mitarbeiter & Admin-Zugänge verwalten" },
    { key: "chat",     short: "Chat",     label: "Nutzer: Chat-Management",    desc: "Kundenservice-Tickets & Kunden-Chats einsehen und bearbeiten" },
    { key: "finanzen", short: "Finanzen", label: "Verträge & Bankverbindung",  desc: "Tarife, Preise & SEPA-Bankdaten pflegen" }
  ];

  const STAFF_PRESETS = [
    {
      label: "Studioleitung",
      perms: { webapp: true, inhalte: true, webseite: true, kunden: true, intern: false, chat: false, finanzen: true }
    },
    {
      label: "Trainer",
      perms: { webapp: true, inhalte: true, webseite: false, kunden: true, intern: false, chat: false, finanzen: false }
    },
    {
      label: "Redakteur / Marketing",
      perms: { webapp: false, inhalte: true, webseite: true, kunden: false, intern: false, chat: false, finanzen: false }
    },
    {
      label: "Kundenservice",
      perms: { webapp: true, inhalte: false, webseite: false, kunden: true, intern: false, chat: true, finanzen: false }
    },
    {
      label: "Empfang & Service",
      perms: { webapp: true, inhalte: false, webseite: false, kunden: true, intern: false, chat: false, finanzen: false }
    }
  ];

  const STAFF_CATEGORIES = [
    { key: "studioleitung", label: "Studioleitung" },
    { key: "trainer", label: "Trainer" },
    { key: "redakteur", label: "Redakteur / Marketing" },
    { key: "kundenservice", label: "Kundenservice" },
    { key: "empfang", label: "Empfang & Service" }
  ];
  const INTERNAL_CATEGORIES_MODAL = STAFF_CATEGORIES.concat([
    { key: "admin", label: "Admin" },
    { key: "keine", label: "Keine" }
  ]);
  const LATIN_NAME_REGEX = /^[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u1E00-\u1EFF]+$/;

  function getCategoryDisplayLabel(key) {
    const k = String(key || "").trim().toLowerCase();
    const found = INTERNAL_CATEGORIES_MODAL.find(c => c.key === k);
    return found ? found.label : "";
  }

  function stripNonLatinLetters(val) {
    return String(val == null ? "" : val).replace(/[^A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u1E00-\u1EFF]/g, "");
  }

  function isLatinNameOnly(val) {
    return LATIN_NAME_REGEX.test(String(val == null ? "" : val).trim());
  }

  function bindLatinNameInput(inputId, hintId, onChangeCb) {
    const el = document.getElementById(inputId);
    if (!el) return;
    el.addEventListener("input", () => {
      const cleaned = stripNonLatinLetters(el.value);
      if (cleaned !== el.value) {
        const pos = Math.max(0, (el.selectionStart || cleaned.length) - (el.value.length - cleaned.length));
        el.value = cleaned;
        try { el.setSelectionRange(pos, pos); } catch (_) {}
        const hintEl = hintId ? document.getElementById(hintId) : null;
        if (hintEl) {
          hintEl.textContent = "Nur Buchstaben des lateinischen Alphabets erlaubt (keine Zahlen, Leer- oder Sonderzeichen).";
          hintEl.style.color = "#dc2626";
        }
      }
      if (typeof onChangeCb === "function") onChangeCb();
    });
  }

  function normalizePersonnelNumber(raw) {
    return String(raw == null ? "" : raw).trim().toLowerCase();
  }

  function formatPersonnelNumber(num) {
    const n = Math.max(1, Math.floor(Number(num) || 1));
    return String(n).padStart(4, "0");
  }

  function parsePersonnelNumeric(raw) {
    const s = String(raw == null ? "" : raw).trim();
    if (!/^\d+$/.test(s)) return 0;
    const n = parseInt(s, 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function assignLocalPersonnelPlan(list) {
    const arr = Array.isArray(list) ? list.filter(Boolean) : [];
    const sorted = arr.slice().sort((x, y) => {
      const tx = Number(x.createdAt || 0) || Number.MAX_SAFE_INTEGER;
      const ty = Number(y.createdAt || 0) || Number.MAX_SAFE_INTEGER;
      if (tx !== ty) return tx - ty;
      const rx = x.role === "staff" ? 1 : 0;
      const ry = y.role === "staff" ? 1 : 0;
      if (rx !== ry) return rx - ry;
      return String(x.docId || x.uid || "").localeCompare(String(y.docId || y.uid || ""));
    });
    const used = new Set();
    const assigned = new Map();
    const needs = [];
    const firstAdmin = sorted.find(x => x.role !== "staff") || null;
    const firstAdminHasNoPnr = !!(firstAdmin && !normalizePersonnelNumber(firstAdmin.personnelNumber));
    const norm0001 = normalizePersonnelNumber("0001");
    const nonAdminHolds0001 = firstAdminHasNoPnr && sorted.some(x =>
      x !== firstAdmin && normalizePersonnelNumber(x.personnelNumber) === norm0001
    );
    if (nonAdminHolds0001 && firstAdmin) {
      used.add(norm0001);
      assigned.set(firstAdmin, "0001");
    }
    sorted.forEach(item => {
      if (assigned.has(item)) return;
      const raw = String(item.personnelNumber || "").trim();
      const norm = normalizePersonnelNumber(raw);
      if (!norm || used.has(norm) || (nonAdminHolds0001 && norm === norm0001)) {
        needs.push(item);
      } else {
        used.add(norm);
        assigned.set(item, raw);
      }
    });
    let nextCand = 1;
    needs.forEach(item => {
      while (used.has(normalizePersonnelNumber(formatPersonnelNumber(nextCand)))) nextCand++;
      const pnr = formatPersonnelNumber(nextCand);
      used.add(normalizePersonnelNumber(pnr));
      assigned.set(item, pnr);
      nextCand++;
    });
    return { used, assigned };
  }

  function computeNextLocalPersonnelNumber(list, targetDocId) {
    const plan = assignLocalPersonnelPlan(list);
    if (targetDocId) {
      const targetId = String(targetDocId);
      const hit = (Array.isArray(list) ? list : []).find(x => x && String(x.docId || x.uid || "") === targetId);
      if (hit && plan.assigned.has(hit)) {
        return plan.assigned.get(hit);
      }
    }
    let maxNum = 0;
    plan.assigned.forEach(raw => {
      const n = parsePersonnelNumeric(raw);
      if (n > maxNum) maxNum = n;
    });
    let cand = maxNum + 1;
    while (plan.used.has(normalizePersonnelNumber(formatPersonnelNumber(cand)))) cand++;
    return formatPersonnelNumber(cand);
  }

  function applyLocalMissingPersonnelNumbers(list) {
    if (!Array.isArray(list) || !list.length) return list;
    const plan = assignLocalPersonnelPlan(list);
    plan.assigned.forEach((pnr, item) => {
      if (!String(item.personnelNumber || "").trim() || item.personnelNumber !== pnr) {
        item.personnelNumber = pnr;
      }
    });
    return list;
  }

  function findPersonnelNumberConflict(list, pnr, excludeId) {
    const norm = normalizePersonnelNumber(pnr);
    if (!norm) return null;
    const excl = String(excludeId || "");
    return (Array.isArray(list) ? list : []).find(x => {
      const id = String((x && (x.docId || x.uid)) || "");
      if (excl && id === excl) return false;
      return normalizePersonnelNumber(x && x.personnelNumber) === norm;
    }) || null;
  }

  function capitalizeFirst(raw) {
    const s = String(raw == null ? "" : raw).trim();
    return s ? (s.charAt(0).toUpperCase() + s.slice(1)) : "";
  }

  function slugifyLoginPart(raw) {
    return String(raw == null ? "" : raw)
      .trim()
      .toLowerCase()
      .replace(/ä/g, "ae")
      .replace(/ö/g, "oe")
      .replace(/ü/g, "ue")
      .replace(/ß/g, "ss")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "");
  }

  function generateUniqueLoginId(firstName, lastName, primaryCatKey, list, excludeId) {
    const fSlug = slugifyLoginPart(firstName);
    const lSlug = slugifyLoginPart(lastName);
    const cSlug = slugifyLoginPart(primaryCatKey);
    if (!fSlug || !lSlug || !cSlug || cSlug === "keine") return "";
    const fCap = capitalizeFirst(fSlug);
    const lCap = capitalizeFirst(lSlug);
    const cCap = capitalizeFirst(cSlug);
    const excl = String(excludeId || "");
    const used = new Set(
      (Array.isArray(list) ? list : [])
        .filter(x => !excl || String((x && (x.docId || x.uid)) || "") !== excl)
        .flatMap(x => [
          String((x && x.save_username) || "").trim().toLowerCase(),
          String((x && x.loginId) || "").trim().toLowerCase()
        ])
        .filter(Boolean)
    );
    const base = `${fCap}.${cCap}`;
    if (!used.has(base.toLowerCase())) return base;
    const alt = `${fCap}.${lCap}.${cCap}`;
    if (!used.has(alt.toLowerCase())) return alt;
    let suffix = 2;
    while (used.has(`${base}${suffix}`.toLowerCase())) suffix++;
    return `${base}${suffix}`;
  }

  function applyLocalCategoryAdminBackups(list) {
    if (!Array.isArray(list) || !list.length) return list;
    const adminsOnly = list
      .filter(x => x && x.role !== "staff")
      .slice()
      .sort((x, y) => {
        const tx = Number(x.createdAt || 0) || Number.MAX_SAFE_INTEGER;
        const ty = Number(y.createdAt || 0) || Number.MAX_SAFE_INTEGER;
        return (tx - ty) || String(x.docId || x.uid || "").localeCompare(String(y.docId || y.uid || ""));
      });
    const backupAdmin = adminsOnly.find(x => !x.isBlocked) || adminsOnly[0] || null;
    const explicitByRef = new Map();
    const coveredActive = new Set();

    list.forEach(item => {
      if (!item) return;
      const rawCats = Array.isArray(item.categories)
        ? item.categories.map(c => String(c || "").trim().toLowerCase()).filter(Boolean)
        : [];
      const prevBackupSet = new Set(
        Array.isArray(item.backupCategories)
          ? item.backupCategories.map(c => String(c || "").trim().toLowerCase()).filter(Boolean)
          : []
      );
      const explicitCats = rawCats.filter(c => c !== "keine" && !prevBackupSet.has(c));
      explicitByRef.set(item, explicitCats);
      if (!item.isBlocked) {
        explicitCats.forEach(c => coveredActive.add(c));
      }
    });

    const neededBackups = STAFF_CATEGORIES.map(c => c.key).filter(k => !coveredActive.has(k));
    list.forEach(item => {
      if (!item) return;
      const rawCats = Array.isArray(item.categories)
        ? item.categories.map(c => String(c || "").trim().toLowerCase()).filter(Boolean)
        : [];
      const explicitCats = explicitByRef.get(item) || [];
      if (backupAdmin && item === backupAdmin) {
        const explicitSet = new Set(explicitCats);
        const nextBackupCats = neededBackups.filter(k => !explicitSet.has(k));
        const nextCats = explicitCats.slice();
        if (!nextCats.includes("admin") && item.role !== "staff") nextCats.unshift("admin");
        nextBackupCats.forEach(k => { if (!nextCats.includes(k)) nextCats.push(k); });
        item.categories = nextCats;
        item.backupCategories = nextBackupCats;
      } else {
        item.backupCategories = [];
        if (Array.isArray(item.categories) && item.categories.length !== explicitCats.length && !rawCats.includes("keine")) {
          item.categories = explicitCats.length ? explicitCats : (item.role !== "staff" ? ["admin"] : []);
        }
      }
    });
    return list;
  }

  const TABLE_GRID_CSS = "<style>.um-table-grid th,.um-table-grid td{border-right:1px solid #d1d5db;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.um-table-grid td .um-user-sub,.um-table-grid td .um-cell-sub{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}.um-table-grid th:last-child,.um-table-grid td:last-child{border-right:none;}.um-table-grid thead th{border-bottom:2px solid #9ca3af;}</style>";

  function resizeHandleHtml(attrName, key) {
    return `<span ${attrName}="${esc(key)}" title="Spalte ziehen" style="position:absolute;right:0;top:0;width:8px;height:100%;cursor:col-resize;background:linear-gradient(to right,transparent 3px,#9ca3af 3px,#9ca3af 5px,transparent 5px);"></span>`;
  }

  function bindDualTableScroll(topScrollId, tableWrapId, tableId) {
    const top = document.getElementById(topScrollId);
    const wrap = document.getElementById(tableWrapId);
    const tbl = document.getElementById(tableId);
    if (!top || !wrap) return () => {};
    const inner = top.firstElementChild;
    const syncDims = () => {
      if (!top.isConnected || !wrap.isConnected) return;
      const overflow = wrap.scrollWidth > wrap.clientWidth + 1;
      top.style.display = overflow ? "block" : "none";
      if (inner) inner.style.width = wrap.scrollWidth + "px";
      if (Math.abs(top.scrollLeft - wrap.scrollLeft) > 1) {
        top.scrollLeft = wrap.scrollLeft;
      }
    };
    let syncing = false;
    top.addEventListener("scroll", () => {
      if (syncing) return;
      syncing = true;
      wrap.scrollLeft = top.scrollLeft;
      syncing = false;
    });
    wrap.addEventListener("scroll", () => {
      if (syncing) return;
      syncing = true;
      top.scrollLeft = wrap.scrollLeft;
      syncing = false;
    });
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(syncDims);
      ro.observe(wrap);
      if (tbl) ro.observe(tbl);
    }
    const onWinResize = () => {
      if (!top.isConnected) {
        window.removeEventListener("resize", onWinResize);
        return;
      }
      syncDims();
    };
    window.addEventListener("resize", onWinResize);
    syncDims();
    requestAnimationFrame(syncDims);
    return syncDims;
  }

  function bindTableResizeAndDualScroll(opts) {
    const syncScroll = bindDualTableScroll(opts.topScrollId, opts.wrapId, opts.tableId);
    const table = document.getElementById(opts.tableId);
    if (!table) return;
    try {
      const saved = JSON.parse(localStorage.getItem(opts.storageKey) || "{}");
      table.querySelectorAll(`col[${opts.colAttr}]`).forEach(col => {
        const w = saved[col.getAttribute(opts.colAttr)];
        if (w) col.style.width = w + "px";
      });
    } catch (_) {}
    syncScroll();
    table.querySelectorAll(`[${opts.resizeAttr}]`).forEach(handle => {
      handle.addEventListener("mousedown", ev => {
        ev.preventDefault();
        const key = handle.getAttribute(opts.resizeAttr);
        const col = table.querySelector(`col[${opts.colAttr}="${key}"]`);
        if (!col) return;
        const startX = ev.clientX;
        const startW = col.getBoundingClientRect().width;
        const move = e2 => {
          col.style.width = Math.max((opts.minWidths && opts.minWidths[key]) || 90, startW + (e2.clientX - startX)) + "px";
          syncScroll();
        };
        const up = () => {
          document.removeEventListener("mousemove", move);
          document.removeEventListener("mouseup", up);
          try {
            const saved = JSON.parse(localStorage.getItem(opts.storageKey) || "{}");
            saved[key] = Math.round(col.getBoundingClientRect().width);
            localStorage.setItem(opts.storageKey, JSON.stringify(saved));
          } catch (_) {}
          syncScroll();
        };
        document.addEventListener("mousemove", move);
        document.addEventListener("mouseup", up);
      });
    });
  }

  function isLocalDsgvoText(rawText) {
    if (global.FKCloud && typeof global.FKCloud.isDsgvoRetentionMessageText === "function") {
      return global.FKCloud.isDsgvoRetentionMessageText(rawText);
    }
    const s = String(rawText || "");
    if (!s) return false;
    if (/datenschutzgrundverordnung/i.test(s)) return true;
    return /dsgvo/i.test(s) && /(gespeichert|speichern|aufbewahr|pflicht|nicht\s+l[oö]sch|gesetzlich)/i.test(s);
  }
  const state = {
    customers: [],
    internals: [],
    commentReports: [],
    commentReportsMeta: { source: "Cloud (experience_comment_reports)", syncedAt: 0, error: "" },
    loaded: false,
    loading: false,
    lastSyncAt: 0,
    unsubCustomers: null,
    unsubInternals: null,
    unsubCommentReports: null,
    custFilter: "all",       // all | member | prospect | guest | conflict | blocked
    custStudio: "all",
    custSearch: "",
    intFilter: "all",        // all | admin | staff | verified | blocked
    intSearch: "",
    activeView: "uebersicht", // uebersicht | kunden | intern
    activeContainer: null,
    activeCtx: null,
    pendingOpenTicketId: "",
    toastTimer: null,
    ticketCountdownTimer: null,
    unsubEmailOutbox: null,
    unsubEmailMeta: null,
    unsubDesktopMailStatus: null,
    emailAgeTimer: null,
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
        timeZone: "Europe/Berlin",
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
    if (cu && (cu.uid || cu.id || cu.docId) && global.FKCloud && typeof global.FKCloud.setActiveAdminId === "function") {
      try { global.FKCloud.setActiveAdminId(cu.uid || cu.id || cu.docId); } catch (_) {}
    }
    if (!cu || state.internals.length > 0) return;
    if (cu.isWebToolAdmin || cu.isAdmin) {
      state.internals = [{
        docId: cu.docId || cu.uid || "local_admin_1",
        uid: cu.uid || "WT-ADMIN-LOCAL",
        view_username: cu.view_username || "Admin",
        loginId: cu.loginId || "",
        save_username: (cu.save_username || cu.view_username || "admin").toLowerCase(),
        firstName: cu.firstName || "",
        lastName: cu.lastName || "",
        personnelNumber: cu.personnelNumber || "",
        email: cu.email || "",
        phone: cu.phone || "",
        role: cu.role === "staff" ? "staff" : "studio_admin",
        staffTitle: cu.staffTitle || "Administrator",
        studio: cu.studio || "Alle Studios",
        isAdmin: cu.role !== "staff",
        isWebToolAdmin: true,
        verified: cu.verified !== false,
        isBlocked: false,
        permissions: cu.permissions || { webapp: true, inhalte: true, webseite: true, kunden: true, intern: true, chat: true, finanzen: true },
        categories: Array.isArray(cu.categories) && cu.categories.length ? cu.categories : ["admin"],
        backupCategories: Array.isArray(cu.backupCategories) ? cu.backupCategories : [],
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
    if (!state.unsubCommentReports && typeof global.FKCloud.subscribeExperienceCommentReports === "function") {
      state.unsubCommentReports = global.FKCloud.subscribeExperienceCommentReports((reports, meta) => {
        state.commentReports = Array.isArray(reports) ? reports : [];
        state.commentReportsMeta = {
          source: (meta && meta.source) || "Cloud (experience_comment_reports)",
          syncedAt: (meta && meta.syncedAt) || Date.now(),
          error: ""
        };
        updateWarningBadge();
        if (state.activeView === "warnungen") rerenderCurrent();
      }, err => {
        state.commentReportsMeta = {
          source: "Cloud (experience_comment_reports)",
          syncedAt: Date.now(),
          error: err && err.message ? err.message : String(err || "Listener-Fehler")
        };
        state.unsubCommentReports = null;
        if (state.activeView === "warnungen") rerenderCurrent();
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
        let needAdminReload = false;
        if (!state._pnrEnsured && typeof cloud.ensurePersonnelNumbersAssigned === "function") {
          state._pnrEnsured = true;
          const pnrRes = await cloud.ensurePersonnelNumbersAssigned().catch(() => null);
          if (pnrRes && pnrRes.changed) needAdminReload = true;
        }
        if (!state._adminBackupsEnsured && typeof cloud.ensureCategoryAdminBackups === "function") {
          state._adminBackupsEnsured = true;
          const backupRes = await cloud.ensureCategoryAdminBackups().catch(() => null);
          if (backupRes && backupRes.changed) needAdminReload = true;
        }
        if (needAdminReload && typeof cloud.getAllWebToolAdmins === "function") {
          const syncedAdmins = await cloud.getAllWebToolAdmins().catch(() => null);
          if (Array.isArray(syncedAdmins) && syncedAdmins.length > 0) {
            state.internals = syncedAdmins;
            ensureCurrentAdminSeeded(ctx);
          }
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
    } else {
      applyLocalMissingPersonnelNumbers(state.internals);
      applyLocalCategoryAdminBackups(state.internals);
      if (!silent) showToast("Offline-Modus: Lokaler Cache wird angezeigt.");
    }
    state.loading = false;
    rerenderCurrent();
  }

  function rerenderCurrent() {
    if (!state.activeContainer || !state.activeContainer.isConnected) return;
    if (state.activeView === "ticket") return;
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

        <div id="umCustTopScroll" class="um-top-scroll" style="display:none;overflow-x:auto;overflow-y:hidden;margin-bottom:6px;"><div style="height:1px;"></div></div>

        <div class="um-table-wrap" id="umCustTableWrap">
          ${filtered.length ? `
            <table class="um-table um-table-grid" id="umCustomerTable" style="table-layout:fixed;width:100%;border-collapse:collapse;">${TABLE_GRID_CSS}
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
                      <td><span data-um-cedit="${esc(id)}" title="Nutzerverwaltung öffnen" style="cursor:pointer;display:inline-block;">${dualPhotoHtml(c)}</span></td>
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

    // Spaltenbreiten: ziehen + merken & synchronisierte obere/untere Scrollleiste
    bindTableResizeAndDualScroll({
      tableId: "umCustomerTable",
      wrapId: "umCustTableWrap",
      topScrollId: "umCustTopScroll",
      colAttr: "data-um-col",
      resizeAttr: "data-um-resize",
      storageKey: "fk_um_col_widths",
      minWidths: { fotos: 112, name: 170, status: 130, studio: 140, kontakt: 160, seit: 95, verwalten: 190 }
    });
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

    resolveAvatarImages(container);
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
          a.view_username, a.loginId, a.save_username, a.firstName, a.lastName, a.personnelNumber,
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
        <div style="margin:0 0 12px;padding:10px 14px;border:1px solid #bfdbfe;background:#eff6ff;color:#1e3a8a;border-radius:10px;font-size:12.5px;line-height:1.45;">
          <strong>ℹ Kategorie-Wechsel &amp; Admin-Backup:</strong> Um einem bestehenden Mitarbeiter eine neue Hauptkategorie zuzuweisen, zuerst <strong>„Keine“</strong> wählen → <strong>„Änderungen speichern“</strong> → Konto erneut öffnen → neue Kategorie auswählen. Solange in einer Kategorie (z. B. Kundenservice, Trainer, Studioleitung) kein aktiver Mitarbeiter eingetragen ist, wird automatisch der <strong>Admin als Backup</strong> hinterlegt, um Synchronisierungsfehler in der App zu vermeiden.
        </div>
        <div class="um-toolbar">
          <div class="um-filter-pills" role="tablist" aria-label="Intern-Filter">
            <button type="button" class="um-filter-pill${state.intFilter === "all" ? " active" : ""}" data-um-ifilter="all">Alle Intern (${s.internalsTotal})</button>
            <button type="button" class="um-filter-pill${state.intFilter === "admin" ? " active" : ""}" data-um-ifilter="admin">Admins (${s.admins})</button>
            <button type="button" class="um-filter-pill${state.intFilter === "staff" ? " active" : ""}" data-um-ifilter="staff">Mitarbeiter (${s.staff})</button>
            <button type="button" class="um-filter-pill${state.intFilter === "verified" ? " active" : ""}" data-um-ifilter="verified">Verifiziert (${s.verified})</button>
            <button type="button" class="um-filter-pill${state.intFilter === "blocked" ? " active" : ""}" data-um-ifilter="blocked">Gesperrt (${s.intBlocked})</button>
            ${STAFF_CATEGORIES.map(cat => `<button type="button" class="um-filter-pill${state.intFilter === "cat:" + cat.key ? " active" : ""}" data-um-ifilter="cat:${cat.key}">${esc(cat.label)} (${state.internals.filter(x => Array.isArray(x.categories) && x.categories.includes(cat.key)).length})</button>`).join("")}
            <button type="button" class="um-filter-pill${state.intFilter === "cat:keine" ? " active" : ""}" data-um-ifilter="cat:keine">Keine (${state.internals.filter(x => Array.isArray(x.categories) && x.categories.includes("keine")).length})</button>
          </div>
          <div class="um-search-group">
            <input type="search" id="umIntSearchInput" class="um-search-input" placeholder="Suchen: Name, PNr., @User, Position, E-Mail, Studio…" value="${esc(state.intSearch)}">
          </div>
        </div>

        <div id="umIntTopScroll" class="um-top-scroll" style="display:none;overflow-x:auto;overflow-y:hidden;margin-bottom:6px;"><div style="height:1px;"></div></div>

        <div class="um-table-wrap" id="umIntTableWrap">
          ${filtered.length ? `
            <table class="um-table um-table-grid" id="umInternalTable" style="table-layout:fixed;width:100%;border-collapse:collapse;">${TABLE_GRID_CSS}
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
                          <span data-um-iedit="${esc(id)}" title="Nutzerverwaltung öffnen" style="cursor:pointer;display:inline-flex;align-items:center;">${a.profilePicUrl && a.profilePicUrl !== "default" ? avatarHtml(a, 40) : `<span class="um-avatar is-int">${esc(getInitials(a))}</span>`}</span>
                          <div>
                            <div class="um-user-name">${esc(getFullName(a))}${a.personnelNumber ? ` <span style="display:inline-block;background:#f3f4f6;color:#111827;border:1px solid #d1d5db;border-radius:99px;padding:0 7px;font-size:11px;font-weight:700;margin-left:4px;vertical-align:middle;">PNr. ${esc(a.personnelNumber)}</span>` : ""}${isSelf ? ` <span class="um-self-pill">Du</span>` : ""}</div>
                            <div class="um-user-sub">${esc(a.profileName || a.view_username)} · Login-ID: <code>${esc(a.loginId || a.save_username || "—")}</code> · ${esc(a.staffTitle || (isAdm ? "Administrator" : "Mitarbeiter"))}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div class="um-badge-stack">
                          <span class="um-status-pill ${isAdm ? "is-admin" : "is-staff"}">${isAdm ? "Admin" : "Mitarbeiter"}</span>
                          <span class="um-status-pill ${a.verified ? "is-member" : "is-guest"}">${a.verified ? "Verifiziert ✓" : "Prüfung offen"}</span>
                          ${Array.isArray(a.backupCategories) && a.backupCategories.length ? `<span class="um-status-pill" style="background:#dbeafe;color:#1e40af;border:1px solid #93c5fd;" title="Automatisch als Backup aktiv für: ${esc(a.backupCategories.map(k => getCategoryDisplayLabel(k) || k).join(", "))}">🛡 Backup (${a.backupCategories.length})</span>` : ""}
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
    bindTableResizeAndDualScroll({
      tableId: "umInternalTable",
      wrapId: "umIntTableWrap",
      topScrollId: "umIntTopScroll",
      colAttr: "data-um-icol",
      resizeAttr: "data-um-iresize",
      storageKey: "fk_um_icol_widths",
      minWidths: { name: 200, rolle: 130, rechte: 170, kontakt: 160, login: 110, verwalten: 190 }
    });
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
        const centralRoot = document.getElementById("umCentralSection") || container;
        // Ausgewählten Reiter farblich deutlich rot einrahmen
        centralRoot.querySelectorAll("[data-um-central]").forEach(b => {
          const active = b === btn;
          b.classList.toggle("is-central-active", active);
          b.style.border = active ? "2px solid #dc2626" : "";
          b.style.outline = active ? "2px solid #dc2626" : "";
          b.style.outlineOffset = active ? "2px" : "";
          b.style.background = active ? "#fee2e2" : "";
          b.style.color = active ? "#991b1b" : "";
          b.style.fontWeight = active ? "700" : "";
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
          ? state.internals.some(x => x.role !== "staff" || (Array.isArray(x.categories) && x.categories.includes("admin")))
          : state.internals.some(x => Array.isArray(x.categories) && x.categories.includes(key));
        if (!hasUser) {
          const box0 = document.getElementById("umCentralEditor");
          if (box0) box0.innerHTML = `<p style="padding:14px;border:1px dashed #9ca3af;border-radius:10px;">Bitte lege erst mindestens einen Nutzer für die Kategorie <strong>${esc(cat ? cat.label : key)}</strong> an. Danach kannst du hier den zentralen Steckbrief pflegen.</p>`;
          return;
        }
        const box = document.getElementById("umCentralEditor");
        if (!box || !cat) return;
        const [prof, cloudStudios] = await Promise.all([
          (global.FKCloud && global.FKCloud.getCentralProfile) ? global.FKCloud.getCentralProfile(key) : Promise.resolve(null),
          (global.FKCloud && global.FKCloud.getAllStudiosAdmin) ? global.FKCloud.getAllStudiosAdmin().catch(() => []) : Promise.resolve([])
        ]);
        const studioSet = new Set();
        const addStudio = s => {
          const clean = String(s || "").trim();
          if (!clean || clean.toLowerCase() === "alle studios") return;
          studioSet.add(clean);
        };
        getKnownStudios(ctx).forEach(addStudio);
        (Array.isArray(cloudStudios) ? cloudStudios : []).forEach(st => addStudio(st && st.name));
        (Array.isArray(prof && prof.studios) ? prof.studios : []).forEach(addStudio);
        if (prof && prof.favoriteStudio) addStudio(prof.favoriteStudio);
        const allStudioNames = Array.from(studioSet).sort((x, y) => x.localeCompare(y, "de"));
        const savedStudios = (Array.isArray(prof && prof.studios) ? prof.studios : [])
          .map(s => String(s || "").trim())
          .filter(Boolean);
        const allSelectedInit = !!(prof && prof.allStudios) ||
          (allStudioNames.length > 0 && allStudioNames.every(st => savedStudios.includes(st)));
        const selectedStudioSet = new Set(allSelectedInit ? allStudioNames : savedStudios);

        box.innerHTML = `
          <div style="max-width:480px;margin:0 auto;border:1px solid #d1d5db;border-radius:16px;padding:20px;text-align:center;">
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
              <div style="margin-top:12px;padding:10px 12px;border:1px solid #d1d5db;border-radius:10px;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                  <strong>Studios (Steckbrief)</strong>
                  <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;font-weight:700;font-size:12px;padding:3px 9px;border-radius:999px;background:#fef2f2;border:1px solid #dc2626;color:#991b1b;">
                    <input type="checkbox" id="umCentralAllStudios" ${allSelectedInit ? "checked" : ""}> Alle Studios (alphabetisch)
                  </label>
                </div>
                <div id="umCentralStudiosGrid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:6px;">
                  ${allStudioNames.map(st => `
                    <label style="display:flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;">
                      <input type="checkbox" data-um-central-studio="${esc(st)}" ${selectedStudioSet.has(st) ? "checked" : ""}>
                      <span>${esc(st)}</span>
                    </label>
                  `).join("")}
                </div>
                <div id="umCentralStudioPreview" style="margin-top:8px;font-size:11px;opacity:.8;"></div>
              </div>
              <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
                <button type="button" class="bs-chip-btn" id="umCentralPhotoBtn">Community-Foto hochladen</button>
                <input type="file" id="umCentralPhotoFile" accept="image/*" style="display:none;">
                <button type="button" class="onboarding-btn-primary wt-preview-btn" id="umCentralSaveBtn">Profil speichern</button>
                <span id="umCentralMsg" style="align-self:center;"></span>
              </div>
            </div>
          </div>`;
        resolveAvatarImages(box);
        const allStudiosCb = document.getElementById("umCentralAllStudios");
        const studioCbs = Array.from(box.querySelectorAll("[data-um-central-studio]"));
        const previewEl = document.getElementById("umCentralStudioPreview");
        const getSortedCheckedStudios = () => studioCbs
          .filter(cb => cb.checked)
          .map(cb => cb.getAttribute("data-um-central-studio"))
          .filter(Boolean)
          .sort((x, y) => x.localeCompare(y, "de"));
        const refreshCentralStudiosPreview = () => {
          const list = (allStudiosCb && allStudiosCb.checked)
            ? allStudioNames.slice()
            : getSortedCheckedStudios();
          if (previewEl) {
            previewEl.textContent = list.length
              ? `Steckbrief-Reihenfolge (A–Z): ${list.join(" · ")}`
              : "Keine Studios für diesen Steckbrief ausgewählt.";
          }
        };
        refreshCentralStudiosPreview();
        const markCentralDirty = () => {
          const n = document.getElementById("umCentralName");
          if (n) n.dataset.dirty = "1";
        };
        allStudiosCb?.addEventListener("change", () => {
          studioCbs.forEach(cb => { cb.checked = !!allStudiosCb.checked; });
          refreshCentralStudiosPreview();
          markCentralDirty();
        });
        studioCbs.forEach(cb => {
          cb.addEventListener("change", () => {
            if (allStudiosCb) {
              allStudiosCb.checked = studioCbs.length > 0 && studioCbs.every(item => item.checked);
            }
            refreshCentralStudiosPreview();
            markCentralDirty();
          });
        });
        ["umCentralName", "umCentralBio", "umCentralInsta", "umCentralTiktok", "umCentralX"].forEach(id => {
          document.getElementById(id)?.addEventListener("input", markCentralDirty);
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
            const cu = ctx && ctx.currentUser;
            if (cu) {
              const cuCats = Array.isArray(cu.categories) ? cu.categories.map(c => String(c || "").trim().toLowerCase()) : [];
              if (cuCats.includes(key) || (cu.isAdmin && key === "admin")) {
                cu.profilePicUrl = url;
                cu.photoUpdatedAt = now;
                if (typeof global.updateCurrentUserProfileVisuals === "function") {
                  global.updateCurrentUserProfileVisuals(cu);
                }
              }
            }
          }
        });
        document.getElementById("umCentralSaveBtn")?.addEventListener("click", async () => {
          if (!global.FKCloud) return;
          const name = document.getElementById("umCentralName").value.trim() || cat.label;
          const isAll = !!(allStudiosCb && allStudiosCb.checked);
          const chosenStudios = (isAll ? allStudioNames.slice() : getSortedCheckedStudios())
            .sort((x, y) => x.localeCompare(y, "de"));
          await global.FKCloud.saveCentralProfile(key, {
            uid: key, view_username: name, profileName: name,
            save_username: key, firstName: name, lastName: "",
            bio: document.getElementById("umCentralBio").value.trim(),
            instagram: document.getElementById("umCentralInsta").value.trim().replace(/^@/, ""),
            tiktok: document.getElementById("umCentralTiktok").value.trim().replace(/^@/, ""),
            xPlatform: document.getElementById("umCentralX").value.trim().replace(/^@/, ""),
            studios: chosenStudios,
            allStudios: isAll,
            favoriteStudio: chosenStudios[0] || ""
          });
          const msg = document.getElementById("umCentralMsg");
          if (msg) msg.textContent = "✓ Gespeichert";
          const n = document.getElementById("umCentralName");
          if (n) n.dataset.dirty = "";
        });
      });
    });
    resolveAvatarImages(container);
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
            if (typeof global.FKCloud.getAllWebToolAdmins === "function") {
              const synced = await global.FKCloud.getAllWebToolAdmins().catch(() => null);
              if (Array.isArray(synced) && synced.length) state.internals = synced;
            }
          } else {
            found.isBlocked = nextBlocked;
            applyLocalCategoryAdminBackups(state.internals);
          }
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
            if (typeof global.FKCloud.getAllWebToolAdmins === "function") {
              const synced = await global.FKCloud.getAllWebToolAdmins().catch(() => null);
              if (Array.isArray(synced) && synced.length) state.internals = synced;
              else state.internals = state.internals.filter(x => (x.docId || x.uid) !== id);
            } else {
              state.internals = state.internals.filter(x => (x.docId || x.uid) !== id);
            }
          } else {
            state.internals = state.internals.filter(x => (x.docId || x.uid) !== id);
            applyLocalCategoryAdminBackups(state.internals);
          }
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
  function formatChipTsBerlin(ts) {
    if (!ts) return "—";
    try {
      const d = new Date(Number(ts));
      if (isNaN(d.getTime())) return "—";
      return d.toLocaleString("de-DE", {
        timeZone: "Europe/Berlin",
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit"
      }) + " Uhr";
    } catch (_) {
      return "—";
    }
  }

  function renderChipCredentialBoxHtml(userObj, isAdmin, prefix, isEdit, isInternal) {
    const u = userObj || {};
    const hasChip = !!String(u.chipUid || "").trim();
    const status = hasChip ? (String(u.chipStatus || "active") === "blocked" ? "blocked" : "active") : "none";
    const chipType = String(u.chipType || "card") === "wristband" ? "wristband" : "card";
    const typeLabel = chipType === "wristband" ? "Armband" : "Karte";
    const masked = hasChip
      ? (global.FKCloud && typeof global.FKCloud.maskChipUid === "function"
          ? global.FKCloud.maskChipUid(u.chipUid)
          : "••••" + String(u.chipUid).slice(-4))
      : "—";
    const badgeColor = status === "active" ? "#15803d" : (status === "blocked" ? "#b91c1c" : "#6b7280");
    const badgeBg = status === "active" ? "#dcfce7" : (status === "blocked" ? "#fee2e2" : "#f3f4f6");
    const badgeText = status === "active"
      ? `Aktiv (${typeLabel})`
      : (status === "blocked" ? `Gesperrt (${typeLabel})` : "Nicht hinterlegt");
    const qrInfo = u.checkInQrCode
      ? `Aktiv (aktualisiert: ${formatChipTsBerlin(u.checkInQrUpdatedAt || u.lastCheckInAt)})`
      : (isInternal ? "QR-Token über Check-in-Prüfer oder Login-ID nutzbar" : "Wird bei Öffnen des App-Check-ins erzeugt");

    if (!isEdit) {
      return `
        <div class="um-form-section">Check-in &amp; Backup-Chip-Kennung (Karte / Armband)</div>
        <div style="padding:10px 12px;border-radius:10px;border:1px solid #d1d5db;background:#f9fafb;font-size:12.5px;color:#374151;">
          Bitte das Konto zuerst anlegen und speichern. Danach kann ein Admin hier in den Stammdaten eine eindeutige Backup-Chip-Kennung (Karte oder Armband) anlernen, ändern oder sperren.
        </div>`;
    }

    return `
      <div class="um-form-section">Check-in &amp; Backup-Chip-Kennung (Karte / Armband)</div>
      <div id="${prefix}ChipBox" style="padding:12px 14px;border-radius:10px;border:1px solid #d1d5db;background:#f9fafb;margin-bottom:10px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
          <div style="font-size:12.5px;color:#111827;">
            <strong>QR-Check-in:</strong> ${esc(qrInfo)}<br>
            <strong>Backup-Chip:</strong>
            <span id="${prefix}ChipBadge" style="display:inline-block;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:700;background:${badgeBg};color:${badgeColor};">${esc(badgeText)}</span>
            <span id="${prefix}ChipMasked" style="font-family:monospace;font-size:12px;color:#374151;margin-left:6px;">${esc(masked)}</span>
          </div>
          <div id="${prefix}ChipMeta" style="font-size:11.5px;color:#4b5563;text-align:right;">
            ${u.chipUpdatedAt ? `Stand: ${esc(formatChipTsBerlin(u.chipUpdatedAt))} · ${esc(u.chipUpdatedBy || "Admin")}` : "Noch keine Chip-Änderung protokolliert"}
          </div>
        </div>
        ${isAdmin ? `
          <div class="um-grid-3" style="margin-top:8px;">
            <div class="wb-field">
              <label for="${prefix}ChipUid">Chip-Kennung / UID (Scanner oder Eingabe)</label>
              <input type="text" id="${prefix}ChipUid" autocomplete="off" spellcheck="false" placeholder="z. B. 04A1B2C3D4" value="${esc(u.chipUid || "")}">
            </div>
            <div class="wb-field">
              <label for="${prefix}ChipType">Medium</label>
              <select id="${prefix}ChipType">
                <option value="card" ${chipType === "card" ? "selected" : ""}>Karte</option>
                <option value="wristband" ${chipType === "wristband" ? "selected" : ""}>Armband</option>
              </select>
            </div>
            <div class="wb-field">
              <label for="${prefix}ChipNote">Grund / Hinweis (für Protokoll)</label>
              <input type="text" id="${prefix}ChipNote" placeholder="z. B. Erstausgabe, Verlust, Ersatz" value="${esc(u.chipNote || "")}">
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px;">
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="${prefix}ChipSaveBtn">Chip anlernen / speichern</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="${prefix}ChipBlockBtn" ${hasChip ? "" : "disabled"}>${status === "blocked" ? "Chip entsperren" : "Chip sperren"}</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="${prefix}ChipRemoveBtn" ${hasChip ? "" : "disabled"}>Chip entfernen</button>
          </div>
          <div id="${prefix}ChipFeedback" style="display:none;margin-top:8px;padding:7px 10px;border-radius:8px;font-size:12px;"></div>
          <small style="display:block;opacity:.75;margin-top:6px;">
            Zugangsdaten-Schutz: Nur Admins können Chip-Kennungen pflegen. Doppelte Kennungen werden über Kunden und Interne global verhindert. Jede Änderung wird im Cloud-Audit-Log protokolliert. QR und Chip führen zum selben Check-in inklusive Studiofoto.
          </small>
        ` : `
          <div style="font-size:12px;color:#6b7280;margin-top:6px;">
            Chip-Kennungen werden wie Zugangsdaten behandelt und dürfen ausschließlich von Admins angelegt, geändert oder gesperrt werden.
          </div>
        `}
      </div>`;
  }

  function bindChipCredentialHandlers(backdrop, opts) {
    const { collectionName, userObj, isAdmin, prefix, ctx } = opts || {};
    if (!backdrop || !isAdmin || !userObj) return;
    const uidInp = backdrop.querySelector(`#${prefix}ChipUid`);
    const typeSel = backdrop.querySelector(`#${prefix}ChipType`);
    const noteInp = backdrop.querySelector(`#${prefix}ChipNote`);
    const saveBtn = backdrop.querySelector(`#${prefix}ChipSaveBtn`);
    const blockBtn = backdrop.querySelector(`#${prefix}ChipBlockBtn`);
    const removeBtn = backdrop.querySelector(`#${prefix}ChipRemoveBtn`);
    const feedbackEl = backdrop.querySelector(`#${prefix}ChipFeedback`);
    const badgeEl = backdrop.querySelector(`#${prefix}ChipBadge`);
    const maskedEl = backdrop.querySelector(`#${prefix}ChipMasked`);
    const metaEl = backdrop.querySelector(`#${prefix}ChipMeta`);
    if (!saveBtn) return;

    const showFeedback = (msg, isErr) => {
      if (!feedbackEl) return;
      feedbackEl.style.display = "block";
      feedbackEl.style.background = isErr ? "#fef2f2" : "#f0fdf4";
      feedbackEl.style.color = isErr ? "#991b1b" : "#166534";
      feedbackEl.style.border = isErr ? "1px solid #fecaca" : "1px solid #bbf7d0";
      feedbackEl.textContent = msg;
    };

    const refreshChipUi = (nextState) => {
      const hasChip = !!String(nextState.chipUid || "").trim();
      const status = hasChip ? (nextState.chipStatus === "blocked" ? "blocked" : "active") : "none";
      const chipType = nextState.chipType === "wristband" ? "wristband" : "card";
      const typeLabel = chipType === "wristband" ? "Armband" : "Karte";
      const masked = hasChip
        ? (global.FKCloud && typeof global.FKCloud.maskChipUid === "function"
            ? global.FKCloud.maskChipUid(nextState.chipUid)
            : "••••" + String(nextState.chipUid).slice(-4))
        : "—";
      if (badgeEl) {
        badgeEl.textContent = status === "active"
          ? `Aktiv (${typeLabel})`
          : (status === "blocked" ? `Gesperrt (${typeLabel})` : "Nicht hinterlegt");
        badgeEl.style.background = status === "active" ? "#dcfce7" : (status === "blocked" ? "#fee2e2" : "#f3f4f6");
        badgeEl.style.color = status === "active" ? "#15803d" : (status === "blocked" ? "#b91c1c" : "#6b7280");
      }
      if (maskedEl) maskedEl.textContent = masked;
      if (metaEl) metaEl.textContent = `Stand: ${formatChipTsBerlin(nextState.chipUpdatedAt || Date.now())} · ${nextState.chipUpdatedBy || "Admin"}`;
      if (uidInp) uidInp.value = nextState.chipUid || "";
      if (blockBtn) {
        blockBtn.disabled = !hasChip;
        blockBtn.textContent = status === "blocked" ? "Chip entsperren" : "Chip sperren";
      }
      if (removeBtn) removeBtn.disabled = !hasChip;
    };

    const runSave = async (targetUid, targetStatus, defaultReason) => {
      if (!global.FKCloud || typeof global.FKCloud.saveUserChipCredential !== "function") {
        showFeedback("Cloud-Funktion für Chip-Kennungen ist nicht verfügbar.", true);
        return;
      }
      const cu = (ctx && ctx.currentUser) || {};
      const actorName = [cu.firstName, cu.lastName].filter(Boolean).join(" ").trim()
        || cu.view_username || cu.save_username || "Admin";
      const actorRole = cu.role === "staff" ? "staff" : "studio_admin";
      const chipType = (typeSel && typeSel.value === "wristband") ? "wristband" : "card";
      const reason = ((noteInp && noteInp.value) || "").trim() || defaultReason;
      const docId = userObj.docId || userObj.uid;
      saveBtn.disabled = true;
      if (blockBtn) blockBtn.disabled = true;
      if (removeBtn) removeBtn.disabled = true;
      try {
        const res = await global.FKCloud.saveUserChipCredential({
          collectionName,
          docId,
          userName: getFullName(userObj),
          chipUid: targetUid,
          chipType,
          chipStatus: targetStatus,
          chipNote: reason,
          actorUid: cu.uid || cu.docId || "",
          actorName,
          actorRole,
          reason
        });
        if (!res || !res.ok) {
          showFeedback((res && res.error) || "Chip-Kennung konnte nicht gespeichert werden.", true);
          refreshChipUi(userObj);
          return;
        }
        userObj.chipUid = res.chipUid || "";
        userObj.chipUidNormalized = res.chipUidNormalized || "";
        userObj.chipType = res.chipType || chipType;
        userObj.chipStatus = res.chipStatus || "none";
        userObj.chipNote = reason;
        userObj.chipUpdatedAt = res.updatedAt || Date.now();
        userObj.chipUpdatedBy = actorName;

        // Sync in local cache lists
        const list = collectionName === "webtool_admins" ? state.internals : state.customers;
        const match = list.find(item => String(item.docId || item.uid) === String(docId));
        if (match && match !== userObj) {
          Object.assign(match, {
            chipUid: userObj.chipUid,
            chipUidNormalized: userObj.chipUidNormalized,
            chipType: userObj.chipType,
            chipStatus: userObj.chipStatus,
            chipNote: userObj.chipNote,
            chipUpdatedAt: userObj.chipUpdatedAt,
            chipUpdatedBy: userObj.chipUpdatedBy
          });
        }
        saveLocalCache();
        refreshChipUi(userObj);
        const actionMsg = res.action === "blocked"
          ? "Backup-Chip gesperrt und im Audit-Log protokolliert."
          : res.action === "removed"
            ? "Backup-Chip entfernt und im Audit-Log protokolliert."
            : "Backup-Chip gespeichert, Duplikatprüfung bestanden und protokolliert.";
        showFeedback(actionMsg, false);
        showToast(actionMsg);
      } catch (err) {
        showFeedback("Fehler beim Speichern: " + (err && err.message ? err.message : String(err)), true);
        refreshChipUi(userObj);
      } finally {
        saveBtn.disabled = false;
      }
    };

    // Prevent Enter key from RFID USB-HID scanner from submitting the entire customer/internal form
    if (uidInp) {
      uidInp.addEventListener("keydown", ev => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          saveBtn.click();
        }
      });
    }

    saveBtn.addEventListener("click", () => {
      const val = (uidInp ? uidInp.value : "").trim();
      if (!val || val.replace(/[^a-zA-Z0-9]/g, "").length < 4) {
        showFeedback("Bitte eine gültige Chip-Kennung (mindestens 4 Zeichen) scannen oder eingeben.", true);
        return;
      }
      runSave(val, "active", userObj.chipUid ? "Chip geändert / neu angelernt" : "Chip neu angelernt");
    });

    if (blockBtn) {
      blockBtn.addEventListener("click", () => {
        const currentUid = String(userObj.chipUid || "").trim();
        if (!currentUid) return;
        const nextStatus = userObj.chipStatus === "blocked" ? "active" : "blocked";
        runSave(currentUid, nextStatus, nextStatus === "blocked" ? "Chip durch Admin gesperrt" : "Chip durch Admin entsperrt");
      });
    }

    if (removeBtn) {
      removeBtn.addEventListener("click", () => {
        if (!String(userObj.chipUid || "").trim()) return;
        runSave("", "none", "Chip durch Admin entfernt");
      });
    }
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
    const isViewerAdmin = !(ctx && ctx.currentUser && ctx.currentUser.role === "staff");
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
          <button type="button" class="um-filter-pill" data-um-tab="sepa">Vertrag &amp; SEPA</button>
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
          <small id="umCustNameHint" style="display:block;opacity:.7;margin:-4px 0 8px;">Nur Buchstaben des lateinischen Alphabets (keine Zahlen, Leer- oder Sonderzeichen).</small>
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
          ${renderChipCredentialBoxHtml(c, isViewerAdmin, "umCust", isEdit, false)}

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
        ${isEdit ? `
        <div class="um-direct-notif-box" style="margin-top:14px;padding:12px 14px;border-radius:10px;border:1px solid #d1d5db;background:#f9fafb;">
          <div class="um-form-section" style="margin-top:0;">🔔 Direkte Cloud-Mitteilung senden</div>
          <div style="font-size:12px;margin-bottom:8px;opacity:.85;">
            Empfänger: <strong>${esc(getFullName(c))}</strong> (@${esc(c.save_username || c.view_username || "—")} · UID: <code>${esc(c.uid || "—")}</code>)
          </div>
          ${curStatus === "guest" ? `
            <div style="font-size:12px;color:#b45309;">Gäste besitzen kein Cloud-Postfach und können keine gezielten Cloud-Mitteilungen empfangen.</div>
          ` : `
            <div class="um-grid-2">
              <div class="wb-field"><label>Mitteilungstitel</label><input type="text" id="umDirectNotifTitle" placeholder="z. B. Wichtige Info vom Studio"></div>
              <div class="wb-field"><label>Typ</label>
                <select id="umDirectNotifType">
                  <option value="message_admin">Admin-Mitteilung</option>
                  <option value="INFO">Studio-Info</option>
                  <option value="training_reminder">Trainings-Hinweis</option>
                </select>
              </div>
            </div>
            <div class="wb-field"><label>Nachricht an ${esc(getFullName(c))}</label><textarea id="umDirectNotifMsg" rows="2" placeholder="Persönliche Nachricht ausschließlich für diesen Nutzer…"></textarea></div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:6px;">
              <small id="umDirectNotifStatus" style="opacity:.8;"></small>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="umDirectNotifSendBtn">☁ An diesen Nutzer senden</button>
            </div>
          `}
        </div>` : ""}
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
        </div>
        <div data-um-panel="sepa" style="display:none;padding:6px 2px;">
          <div class="um-form-section">Vertrag &amp; SEPA-Mandat (geschütztes Dokument)</div>
          <div style="padding:10px 12px;border-radius:10px;border:1px solid #d1d5db;background:#f9fafb;margin-bottom:10px;font-size:12.5px;">
            <div><strong>Vertrag / Tarif:</strong> ${esc(curTier || "Kein Vertrag")} · <strong>Beitrag:</strong> ${Number(c.membershipPrice || 0).toFixed(2)} EUR · <strong>Offene Zahlungen:</strong> <span style="color:${Number(c.openPayments || 0) > 0 ? "#b91c1c" : "inherit"};font-weight:700;">${Number(c.openPayments || 0).toFixed(2)} EUR</span></div>
            <div style="margin-top:4px;"><strong>SEPA-Status:</strong> <span id="umSepaStatusLbl">${esc(c.sepaStatus || "nicht_eingerichtet")}</span> · <strong>IBAN (maskiert):</strong> <span id="umSepaMaskedLbl" style="font-family:monospace;">${c.sepaIbanLast4 ? "•••• " + esc(c.sepaIbanLast4) : "—"}</span> · <strong>Mandatsreferenz:</strong> <span id="umSepaRefLbl">${esc(c.sepaMandateRef || "—")}</span></div>
          </div>
          ${(global.FKCloud && typeof global.FKCloud.hasFinanceRight === "function" && global.FKCloud.hasFinanceRight(ctx && ctx.currentUser)) ? `
            <div class="um-grid-2">
              <div class="wb-field"><label>Kontoinhaber</label><input type="text" id="umSepaHolder" value="${esc(getFullName(c))}"></div>
              <div class="wb-field"><label>SEPA-Status</label>
                <select id="umSepaStatusSel">
                  <option value="aktiv" ${c.sepaStatus === "aktiv" ? "selected" : ""}>Aktiv</option>
                  <option value="pausiert" ${c.sepaStatus === "pausiert" ? "selected" : ""}>Pausiert</option>
                  <option value="widerrufen" ${c.sepaStatus === "widerrufen" ? "selected" : ""}>Widerrufen</option>
                  <option value="nicht_eingerichtet" ${!c.sepaStatus || c.sepaStatus === "nicht_eingerichtet" ? "selected" : ""}>Nicht eingerichtet</option>
                </select>
              </div>
            </div>
            <div class="um-grid-3">
              <div class="wb-field"><label>Neue IBAN (wird geschützt gespeichert, nie im Klartext in Listen)</label><input type="password" id="umSepaIban" autocomplete="off" placeholder="DE89 3704 0044 0532 0130 00"></div>
              <div class="wb-field"><label>BIC (optional)</label><input type="text" id="umSepaBic" placeholder="COBADEFFXXX"></div>
              <div class="wb-field"><label>Mandatsdatum</label><input type="date" id="umSepaDate" value="${new Date().toISOString().slice(0, 10)}"></div>
            </div>
            <div class="um-grid-2">
              <div class="wb-field"><label>Mandatsreferenz</label><input type="text" id="umSepaRef" value="${esc(c.sepaMandateRef || "")}" placeholder="Wird automatisch vergeben falls leer"></div>
              <div class="wb-field"><label>Gläubiger-ID</label><input type="text" id="umSepaCreditor" value="DE98ZZZ09999999999"></div>
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px;">
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="umSepaSaveBtn">SEPA-Mandat geschützt speichern</button>
              <span id="umSepaFeedback" style="font-size:12px;"></span>
            </div>
            <small style="display:block;opacity:.75;margin-top:6px;">Die IBAN wird ausschließlich im geschützten Dokument <code>payment_sepa_mandates</code> gespeichert und jede Änderung im Finanzen-Audit-Log protokolliert. Keine Roh-Kartendaten zulässig.</small>
          ` : `
            <div style="padding:10px 12px;border-radius:10px;border:1px solid #fecaca;background:#fef2f2;color:#991b1b;font-size:12.5px;">
              SEPA- &amp; IBAN-Bearbeitung ist nur für Admins mit Finanzen-Recht freigeschaltet. In der Übersicht sind nur Status und letzte 4 Stellen sichtbar.
            </div>
          `}
          <div class="um-form-section" style="margin-top:14px;">Kanal-Verknüpfung (Telegram &amp; WhatsApp)</div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:10px 12px;border-radius:10px;border:1px solid #d1d5db;background:#f9fafb;font-size:12.5px;">
            <div>
              <strong>Telegram-ID:</strong> <span id="umTgIdLbl">${esc(c.telegramChatId || "Nicht verknüpft")}</span> ·
              <strong>Verbindungs-Code:</strong> <code id="umTgCodeLbl">${esc(c.telegramLinkCode || "—")}</code>
            </div>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="umTgGenCodeBtn">Telegram-Code erzeugen</button>
          </div>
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
    bindLatinNameInput("umCustFirst", "umCustNameHint");
    bindLatinNameInput("umCustLast", "umCustNameHint");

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
      bindChipCredentialHandlers(backdrop, {
        collectionName: "users",
        userObj: c,
        isAdmin: isViewerAdmin,
        prefix: "umCust",
        ctx
      });

      // Geschütztes SEPA-Mandat laden & speichern (nur mit Finanzen-Recht)
      if (global.FKCloud && typeof global.FKCloud.hasFinanceRight === "function" && global.FKCloud.hasFinanceRight(ctx && ctx.currentUser)) {
        if (typeof global.FKCloud.getCustomerSepaMandate === "function") {
          global.FKCloud.getCustomerSepaMandate(c.docId || c.uid, ctx && ctx.currentUser).then(m => {
            if (!m || !backdrop.isConnected) return;
            const setV = (id, val) => { const el = document.getElementById(id); if (el && val) el.value = val; };
            setV("umSepaHolder", m.accountHolder);
            setV("umSepaStatusSel", m.status);
            setV("umSepaBic", m.bic);
            setV("umSepaDate", m.mandateDate);
            setV("umSepaRef", m.mandateRef);
            setV("umSepaCreditor", m.creditorId);
            const stEl = document.getElementById("umSepaStatusLbl"); if (stEl) stEl.textContent = m.status || "—";
            const msEl = document.getElementById("umSepaMaskedLbl"); if (msEl) msEl.textContent = m.ibanMasked || "—";
            const rfEl = document.getElementById("umSepaRefLbl"); if (rfEl) rfEl.textContent = m.mandateRef || "—";
          }).catch(() => {});
        }
        document.getElementById("umSepaSaveBtn")?.addEventListener("click", async () => {
          const fb = document.getElementById("umSepaFeedback");
          try {
            const saved = await global.FKCloud.saveCustomerSepaMandate(c.docId || c.uid, {
              customerName: getFullName(c),
              accountHolder: document.getElementById("umSepaHolder")?.value || "",
              status: document.getElementById("umSepaStatusSel")?.value || "aktiv",
              iban: document.getElementById("umSepaIban")?.value || "",
              bic: document.getElementById("umSepaBic")?.value || "",
              mandateDate: document.getElementById("umSepaDate")?.value || "",
              mandateRef: document.getElementById("umSepaRef")?.value || "",
              creditorId: document.getElementById("umSepaCreditor")?.value || "",
              ibanLast4: c.sepaIbanLast4 || "",
              ibanMasked: c.sepaIbanLast4 ? ("•••• " + c.sepaIbanLast4) : ""
            }, ctx && ctx.currentUser);
            c.sepaStatus = saved.status;
            c.sepaIbanLast4 = saved.ibanLast4;
            c.sepaMandateRef = saved.mandateRef;
            const stEl = document.getElementById("umSepaStatusLbl"); if (stEl) stEl.textContent = saved.status;
            const msEl = document.getElementById("umSepaMaskedLbl"); if (msEl) msEl.textContent = saved.ibanMasked;
            const rfEl = document.getElementById("umSepaRefLbl"); if (rfEl) rfEl.textContent = saved.mandateRef;
            const ibInp = document.getElementById("umSepaIban"); if (ibInp) ibInp.value = "";
            if (fb) { fb.style.color = "#15803d"; fb.textContent = "SEPA-Mandat geschützt gespeichert & im Audit-Log protokolliert."; }
          } catch (err) {
            if (fb) { fb.style.color = "#b91c1c"; fb.textContent = (err && err.message) || String(err); }
          }
        });
      }

      document.getElementById("umTgGenCodeBtn")?.addEventListener("click", async () => {
        if (!global.FKCloud || typeof global.FKCloud.generateTelegramLinkCode !== "function") return;
        try {
          const res = await global.FKCloud.generateTelegramLinkCode(c.docId || c.uid);
          c.telegramLinkCode = res.code;
          const lbl = document.getElementById("umTgCodeLbl");
          if (lbl) lbl.textContent = res.code;
          showToast("Telegram-Verbindungs-Code erzeugt: " + res.code);
        } catch (err) {
          showToast("Fehler: " + ((err && err.message) || err), true);
        }
      });
    }

    document.getElementById("umDirectNotifSendBtn")?.addEventListener("click", async () => {
      const btn = document.getElementById("umDirectNotifSendBtn");
      const statusEl = document.getElementById("umDirectNotifStatus");
      const title = (document.getElementById("umDirectNotifTitle")?.value || "").trim() || "Mitteilung vom Studio";
      const message = (document.getElementById("umDirectNotifMsg")?.value || "").trim();
      const type = document.getElementById("umDirectNotifType")?.value || "message_admin";
      if (!message) {
        if (statusEl) statusEl.textContent = "Bitte eine Nachricht eingeben.";
        return;
      }
      if (!global.FKCloud || typeof global.FKCloud.sendUserNotification !== "function") {
        if (statusEl) statusEl.textContent = "Cloud-Funktion nicht verfügbar.";
        return;
      }
      const adminUser = (ctx && ctx.currentUser) || {};
      const senderName = [adminUser.firstName, adminUser.lastName].filter(Boolean).join(" ").trim()
        || adminUser.view_username || "FitnessKind Team";
      if (btn) { btn.disabled = true; btn.textContent = "Sendet…"; }
      try {
        const res = await global.FKCloud.sendUserNotification(c, {
          type,
          senderUid: String(adminUser.uid || "webtool_admin"),
          senderName,
          title,
          message,
          source: "webtool"
        });
        if (res && res.ok) {
          const msgInp = document.getElementById("umDirectNotifMsg");
          const tiInp = document.getElementById("umDirectNotifTitle");
          if (msgInp) msgInp.value = "";
          if (tiInp) tiInp.value = "";
          if (statusEl) statusEl.textContent = `✓ Zugestellt an @${res.recipientUsername || c.save_username || c.uid}`;
          showToast(`✓ Cloud-Mitteilung gezielt an ${getFullName(c)} gesendet.`);
        } else {
          if (statusEl) statusEl.textContent = "Empfänger konnte nicht eindeutig aufgelöst werden.";
        }
      } catch (err) {
        if (statusEl) statusEl.textContent = "Fehler: " + (err && err.message ? err.message : err);
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = "☁ An diesen Nutzer senden"; }
      }
    });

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
      if ((payload.firstName && !isLatinNameOnly(payload.firstName)) || (payload.lastName && !isLatinNameOnly(payload.lastName))) {
        showErr("Vor- und Nachname dürfen ausschließlich Buchstaben des lateinischen Alphabets enthalten (keine Zahlen, Leer- oder Sonderzeichen).");
        return;
      }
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
    const a = existing ? Object.assign({}, existing) : {};
    const curRole = isEdit ? (a.role === "staff" ? "staff" : "studio_admin") : (presetCategory === "admin" ? "studio_admin" : "staff");
    if (!isEdit && presetCategory) {
      if (presetCategory === "admin") {
        a.categories = ["admin"];
        a.staffTitle = "Administrator";
      } else {
        const labelByKey = { studioleitung: "Studioleitung", trainer: "Trainer", redakteur: "Redakteur / Marketing", kundenservice: "Kundenservice", empfang: "Empfang & Service" };
        const pr = STAFF_PRESETS.find(x => x.label === labelByKey[presetCategory]);
        a.categories = [presetCategory];
        if (pr) { a.permissions = Object.assign({}, pr.perms); a.staffTitle = pr.label; }
      }
    }
    const isViewerStaff = !!(ctx && ctx.currentUser && ctx.currentUser.role === "staff");
    const validCatKeys = new Set(INTERNAL_CATEGORIES_MODAL.map(c => c.key));
    let categoryOrder = Array.isArray(a.categories)
      ? a.categories.map(c => String(c || "").trim().toLowerCase()).filter(c => validCatKeys.has(c))
      : [];
    if (categoryOrder.some(c => c !== "keine")) {
      categoryOrder = categoryOrder.filter(c => c !== "keine");
    }
    const isInitialKeine = isEdit && categoryOrder.length > 0 && categoryOrder.every(c => c === "keine");
    const initialRealCats = isEdit ? categoryOrder.filter(c => c !== "keine") : [];
    const hadRealCatsBefore = initialRealCats.length > 0;
    const initialPrimaryRealCat = hadRealCatsBefore ? initialRealCats[0] : "";
    const initialProfileName = isEdit ? String(a.profileName || a.view_username || "").trim() : "";
    const currentBackupSet = new Set(
      isEdit && Array.isArray(a.backupCategories)
        ? a.backupCategories.map(c => String(c || "").trim().toLowerCase())
        : []
    );
    const excludeId = isEdit ? (a.docId || a.uid || "") : "";
    let initialLoginId = "";
    if (isEdit && !isInitialKeine) {
      if (a.loginId) {
        initialLoginId = String(a.loginId).trim();
      } else {
        const rawSu = String(a.save_username || "").trim();
        const legacyFirst = slugifyLoginPart(a.firstName || "");
        const legacyCat = slugifyLoginPart(initialPrimaryRealCat);
        const legacyLast = slugifyLoginPart(a.lastName || "");
        if (rawSu && legacyFirst && legacyCat && rawSu.toLowerCase() === `${legacyFirst}.${legacyCat}`) {
          initialLoginId = `${capitalizeFirst(legacyFirst)}.${capitalizeFirst(legacyCat)}`;
        } else if (rawSu && legacyFirst && legacyLast && legacyCat && rawSu.toLowerCase() === `${legacyFirst}.${legacyLast}.${legacyCat}`) {
          initialLoginId = `${capitalizeFirst(legacyFirst)}.${capitalizeFirst(legacyLast)}.${capitalizeFirst(legacyCat)}`;
        } else {
          initialLoginId = rawSu || String(a.view_username || "").trim();
        }
      }
    }
    const existingPnr = isEdit ? String(a.personnelNumber || "").trim() : "";
    let previewNextPnr = existingPnr || computeNextLocalPersonnelNumber(state.internals, excludeId);
    let categoriesTouchedOnEdit = false;

    const studios = ["Alle Studios"].concat(getKnownStudios(ctx));
    const curStudio = a.studio || "Alle Studios";
    const defaultPerms = curRole === "studio_admin"
      ? { webapp: true, inhalte: true, webseite: true, kunden: true, intern: true, chat: true, finanzen: true }
      : (isEdit ? { webapp: true, inhalte: true, webseite: false, kunden: true, intern: false, chat: initialRealCats.includes("kundenservice"), finanzen: false }
                : { webapp: false, inhalte: false, webseite: false, kunden: false, intern: false, chat: false, finanzen: false });
    const perms = Object.assign({}, defaultPerms, a.permissions || {});

    const backdrop = document.createElement("div");
    backdrop.id = "umModalBackdrop";
    backdrop.className = "um-modal-backdrop";
    backdrop.innerHTML = `
      <div class="um-modal-sheet" role="dialog" aria-modal="true" aria-label="${isEdit ? "Internen Nutzer bearbeiten" : "Internen Nutzer anlegen"}">
        <div class="um-modal-head">
          <div>
            <h3 style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span>${isEdit ? `Internes Konto bearbeiten · ${esc(getFullName(a))}` : (presetCategory && presetCategory !== "admin" ? `Neuen internen Nutzer zu ${esc(({ studioleitung: "Studioleitung", trainer: "Trainer", redakteur: "Redakteur / Marketing", kundenservice: "Kundenservice", empfang: "Empfang & Service" })[presetCategory] || "")} hinzufügen` : presetCategory === "admin" ? "Neuen Admin hinzufügen" : "Neuen internen Nutzer anlegen")}</span>
              <span id="umIntHeaderPnrBadge" title="Personalnummer (fortlaufend automatisch vergeben, im Nachhinein nicht änderbar)" style="display:inline-flex;align-items:center;gap:4px;background:#111827;color:#fff;padding:2px 9px;border-radius:99px;font-size:12px;font-weight:700;letter-spacing:.04em;">🔒 PNr. ${esc(previewNextPnr)}${existingPnr ? "" : " (auto)"}</span>
            </h3>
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
            ${INTERNAL_CATEGORIES_MODAL.map(cat => `
              <label class="um-perm-item">
                <input type="checkbox" data-um-category="${cat.key}" ${categoryOrder.includes(cat.key) ? "checked" : ""} ${isViewerStaff ? "disabled" : ""}>
                <span><strong>${esc(cat.label)}</strong>${currentBackupSet.has(cat.key) ? ` <small class="um-backup-tag" style="color:#1d4ed8;font-weight:700;">(Admin-Backup)</small>` : ""}</span>
              </label>`).join("")}
          </div>
          <div id="umIntCatHint" style="margin:8px 0 12px;padding:10px 12px;border:1px solid #f59e0b;border-left:4px solid #d97706;background:#fffbeb;color:#78350f;border-radius:8px;font-size:12.5px;line-height:1.45;">
            <strong>ℹ Hinweis zum Kategorie-Wechsel:</strong> Die erstgewählte Kategorie bestimmt Profilnamen und Nutzernamen (weitere Kategorien möglich). Soll ein bestehender Mitarbeiter einer neuen Hauptkategorie zugewiesen werden:<br>
            <strong>1.</strong> Erst <strong>„Keine“</strong> anklicken &rarr; <strong>2.</strong> <strong>„Änderungen speichern“</strong> klicken (setzt Foto zurück &amp; leert Nutzername) &rarr; <strong>3.</strong> Konto <strong>erneut öffnen</strong> und neue Kategorie wählen.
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
              <small style="display:block;opacity:.75;margin-top:6px;">${isEdit ? "Foto gilt für alle Mitarbeiter der gewählten Kategorie. Beim Zurücksetzen über „Keine“ wird das Foto auf Standard zurückgesetzt." : "Foto wird nach dem Anlegen gespeichert."}</small>
            </div>
          </div>
          ${renderChipCredentialBoxHtml(a, !isViewerStaff, "umInt", isEdit, true)}
          <div class="um-form-section">Zugangsdaten &amp; Kontakt</div>
          <div class="um-grid-2">
            <div>
              <div class="wb-field"><label>Vorname *</label><input type="text" id="umIntFirst" required value="${esc(a.firstName || "")}"></div>
              <div class="wb-field" style="margin-top:8px;">
                <label>🔒 Personalnummer (automatisch · unveränderbar)</label>
                <input type="text" id="umIntPersonnelNo" readonly tabindex="-1" value="${esc(previewNextPnr)}" style="opacity:.82;cursor:not-allowed;font-weight:700;letter-spacing:.04em;">
                <small style="display:block;opacity:.7;margin-top:3px;">${existingPnr ? "Fest vergeben – im Nachhinein nicht änderbar." : "Wird fortlaufend automatisch vergeben (0001, 0002, …)."}</small>
              </div>
            </div>
            <div class="wb-field"><label>Nachname *</label><input type="text" id="umIntLast" required value="${esc(a.lastName || "")}"></div>
          </div>
          <small id="umIntNameHint" style="display:block;opacity:.7;margin:-4px 0 8px;">Vor- und Nachname dürfen ausschließlich Buchstaben des lateinischen Alphabets enthalten (keine Zahlen, Leer- oder Sonderzeichen).</small>
          <div class="um-grid-2">
            <div class="wb-field">
              <label>Nutzername (Login-ID)</label>
              <input type="text" id="umIntUsername" readonly tabindex="-1" placeholder="Automatisch aus Vorname + Kategorie (z. B. Max.Kundenservice)" value="${esc(initialLoginId)}" style="opacity:.85;cursor:not-allowed;">
              <small id="umIntLoginHint" style="display:block;opacity:.7;margin-top:3px;"></small>
            </div>
            <div class="wb-field">
              <label>Profilname (Anzeigename)</label>
              <input type="text" id="umIntProfileName" readonly tabindex="-1" placeholder="Automatisch = erstgewählte Kategorie" value="${esc(isEdit ? (a.profileName || a.view_username || "") : "")}" style="opacity:.85;cursor:not-allowed;">
              <small id="umIntProfileHint" style="display:block;opacity:.7;margin-top:3px;"></small>
            </div>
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

    const getPrimaryRealCatKey = () => categoryOrder.find(c => c && c !== "keine") || "";

    const syncAutoIdentityFields = () => {
      const fn = (document.getElementById("umIntFirst")?.value || "").trim();
      const ln = (document.getElementById("umIntLast")?.value || "").trim();
      const userInp = document.getElementById("umIntUsername");
      const profInp = document.getElementById("umIntProfileName");
      const loginHint = document.getElementById("umIntLoginHint");
      const profHint = document.getElementById("umIntProfileHint");
      const isKeine = categoryOrder.length > 0 && categoryOrder.every(c => c === "keine");
      const firstRealKey = getPrimaryRealCatKey();
      const namesValid = isLatinNameOnly(fn) && isLatinNameOnly(ln);

      if (userInp) userInp.required = !isKeine;

      if (isKeine) {
        if (userInp) userInp.value = "";
        if (profInp) profInp.value = "Keine";
        if (loginHint) loginHint.textContent = "Bei Kategorie „Keine“ bleibt der Nutzername automatisch leer.";
        if (profHint) profHint.textContent = "Kategorie „Keine“ aktiv: Beim Speichern wird das Foto auf Standard zurückgesetzt.";
        return;
      }

      if (!isEdit) {
        if (namesValid && firstRealKey) {
          const genId = generateUniqueLoginId(fn, ln, firstRealKey, state.internals, "");
          if (userInp) userInp.value = genId;
          if (profInp) profInp.value = getCategoryDisplayLabel(firstRealKey);
          if (loginHint) loginHint.textContent = `Vom System gesetzt (Erst-Kategorie: ${getCategoryDisplayLabel(firstRealKey)}).`;
          if (profHint) profHint.textContent = "Automatisch gleich der erstgewählten Kategorie.";
        } else {
          if (userInp) userInp.value = "";
          if (profInp) profInp.value = "";
          if (loginHint) loginHint.textContent = "Benötigt Vorname, Nachname (lateinische Buchstaben) und eine Kategorie.";
          if (profHint) profHint.textContent = "Wird automatisch gesetzt, sobald Name & Kategorie feststehen.";
        }
      } else {
        const keepInitialPrimary = !!(hadRealCatsBefore && categoryOrder.includes(initialPrimaryRealCat));
        if (keepInitialPrimary && initialLoginId) {
          if (userInp) userInp.value = initialLoginId;
          if (loginHint) loginHint.textContent = "Bestehende Login-ID bleibt unverändert.";
        } else if (namesValid && firstRealKey) {
          if (userInp) userInp.value = generateUniqueLoginId(fn, ln, firstRealKey, state.internals, excludeId);
          if (loginHint) loginHint.textContent = `Vom System neu gesetzt (Erst-Kategorie: ${getCategoryDisplayLabel(firstRealKey)}).`;
        } else {
          if (userInp) userInp.value = "";
          if (loginHint) loginHint.textContent = "Benötigt Vorname, Nachname (lateinische Buchstaben) und eine Kategorie.";
        }
        if (profInp) {
          if (categoriesTouchedOnEdit) {
            if (keepInitialPrimary) {
              profInp.value = initialProfileName || getCategoryDisplayLabel(firstRealKey);
            } else if (firstRealKey) {
              profInp.value = getCategoryDisplayLabel(firstRealKey);
            } else {
              profInp.value = initialProfileName;
            }
          }
        }
        if (profHint) {
          if (keepInitialPrimary) {
            profHint.textContent = "Erstgewählte Kategorie bleibt aktiv. Für einen Wechsel erst „Keine“ speichern.";
          } else if (firstRealKey) {
            profHint.textContent = `Neu gesetzt auf erstgewählte Kategorie: ${getCategoryDisplayLabel(firstRealKey)}.`;
          }
        }
      }
    };

    if (!existingPnr && isCloudReady()) {
      if (isEdit && typeof global.FKCloud.ensurePersonnelNumbersAssigned === "function") {
        global.FKCloud.ensurePersonnelNumbersAssigned().then(res => {
          if (res && res.changed && typeof global.FKCloud.getAllWebToolAdmins === "function") {
            return global.FKCloud.getAllWebToolAdmins().then(admins => {
              if (Array.isArray(admins) && admins.length) {
                state.internals = admins;
                saveLocalCache();
                rerenderCurrent();
                const mine = admins.find(x => String(x.docId || x.uid || "") === String(excludeId || ""));
                const cloudPnr = mine && mine.personnelNumber ? mine.personnelNumber : "";
                if (!backdrop.isConnected || !cloudPnr) return;
                previewNextPnr = cloudPnr;
                const pnrInp = document.getElementById("umIntPersonnelNo");
                const pnrBadge = document.getElementById("umIntHeaderPnrBadge");
                if (pnrInp) pnrInp.value = cloudPnr;
                if (pnrBadge) pnrBadge.textContent = `🔒 PNr. ${cloudPnr}`;
              }
            });
          }
        }).catch(() => {});
      } else if (!isEdit && typeof global.FKCloud.previewNextPersonnelNumber === "function") {
        global.FKCloud.previewNextPersonnelNumber().then(cloudPnr => {
          if (!backdrop.isConnected || !cloudPnr) return;
          previewNextPnr = cloudPnr;
          const pnrInp = document.getElementById("umIntPersonnelNo");
          const pnrBadge = document.getElementById("umIntHeaderPnrBadge");
          if (pnrInp) pnrInp.value = cloudPnr;
          if (pnrBadge) pnrBadge.textContent = `🔒 PNr. ${cloudPnr} (auto)`;
        }).catch(() => {});
      }
    }

    bindModalEyeButtons(backdrop);
    bindLatinNameInput("umIntFirst", "umIntNameHint", syncAutoIdentityFields);
    bindLatinNameInput("umIntLast", "umIntNameHint", syncAutoIdentityFields);
    syncAutoIdentityFields();
    if (isEdit) {
      bindChipCredentialHandlers(backdrop, {
        collectionName: "webtool_admins",
        userObj: a,
        isAdmin: !isViewerStaff,
        prefix: "umInt",
        ctx
      });
    }

    let pendingStaffPhoto = null;
    const saveStaffPhoto = async (blob) => {
      if (!blob) return;
      pendingStaffPhoto = blob;
      const prev = document.getElementById("umStaffPhotoPreview");
      if (prev) prev.innerHTML = `<img src="${URL.createObjectURL(blob)}" alt="" style="width:72px;height:72px;border-radius:50%;object-fit:cover;display:block;background:#e5e7eb;">`;
      if (!isEdit) { showToast("Foto vorgemerkt, wird nach dem Anlegen gespeichert."); return; }
      if (!global.FKCloud || typeof global.FKCloud.uploadStaffPhoto !== "function") return;
      const cats = Array.from(backdrop.querySelectorAll("[data-um-category]:checked"))
        .map(cb => cb.getAttribute("data-um-category"))
        .filter(c => c && c !== "keine" && !currentBackupSet.has(c));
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
      const cu = ctx && ctx.currentUser;
      if (cu) {
        const myDocId = String(cu.docId || cu.uid || "");
        const targetId = String(a.docId || a.uid || "");
        const cuCats = Array.isArray(cu.categories) ? cu.categories.map(c => String(c || "").trim().toLowerCase()) : [];
        if ((myDocId && myDocId === targetId) || (cats.length && cuCats.some(c => cats.includes(c)))) {
          cu.profilePicUrl = url;
          cu.photoUpdatedAt = now;
          if (typeof global.updateCurrentUserProfileVisuals === "function") {
            global.updateCurrentUserProfileVisuals(cu);
          }
        }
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
    // Kategorie-Auswahl mit „erstgewählte Kategorie gewinnt“ + 7. Kategorie „Keine“
    backdrop.querySelectorAll("[data-um-category]").forEach(catCb => {
      catCb.addEventListener("change", () => {
        const key = catCb.getAttribute("data-um-category");
        categoriesTouchedOnEdit = true;
        currentBackupSet.delete(key);
        catCb.closest("label")?.querySelector(".um-backup-tag")?.remove();
        if (key === "keine") {
          if (catCb.checked) {
            backdrop.querySelectorAll("[data-um-category]").forEach(other => {
              if (other !== catCb) other.checked = false;
            });
            currentBackupSet.clear();
            backdrop.querySelectorAll(".um-backup-tag").forEach(el => el.remove());
            categoryOrder = ["keine"];
            const roleNow = backdrop.querySelector("input[name='umIntRole']:checked")?.value === "studio_admin" ? "studio_admin" : "staff";
            if (roleNow !== "studio_admin") {
              backdrop.querySelectorAll("[data-um-perm]").forEach(cb => { cb.checked = false; delete cb.dataset.manual; });
            }
          } else {
            categoryOrder = categoryOrder.filter(k => k !== "keine");
          }
          syncAutoIdentityFields();
          return;
        }

        const keineCb = backdrop.querySelector("[data-um-category='keine']");
        if (catCb.checked) {
          if (keineCb) keineCb.checked = false;
          categoryOrder = categoryOrder.filter(k => k !== "keine");
          if (!categoryOrder.includes(key)) categoryOrder.push(key);
        } else {
          categoryOrder = categoryOrder.filter(k => k !== key);
        }

        const anyRealCat = categoryOrder.some(k => k !== "keine");
        if (!anyRealCat) {
          backdrop.querySelectorAll("[data-um-perm]").forEach(cb => { cb.checked = false; delete cb.dataset.manual; });
          syncAutoIdentityFields();
          return;
        }
        if (catCb.checked) {
          if (key === "admin") {
            backdrop.querySelectorAll("[data-um-perm]").forEach(cb => { cb.checked = true; });
          } else {
            const labelByKey2 = { studioleitung: "Studioleitung", trainer: "Trainer", redakteur: "Redakteur / Marketing", kundenservice: "Kundenservice", empfang: "Empfang & Service" };
            const pr2 = STAFF_PRESETS.find(x => x.label === labelByKey2[key]);
            if (pr2) backdrop.querySelectorAll("[data-um-perm]").forEach(cb => {
              if (pr2.perms[cb.getAttribute("data-um-perm")]) cb.checked = true;
            });
          }
          syncAutoIdentityFields();
          return;
        }
        const labelByKey = { studioleitung: "Studioleitung", trainer: "Trainer", redakteur: "Redakteur / Marketing", kundenservice: "Kundenservice", empfang: "Empfang & Service" };
        const pr = STAFF_PRESETS.find(x => x.label === labelByKey[key]);
        if (pr) {
          backdrop.querySelectorAll("[data-um-perm]").forEach(cb => {
            const k = cb.getAttribute("data-um-perm");
            if (pr.perms[k] && cb.dataset.manual !== "1") cb.checked = false;
          });
        }
        syncAutoIdentityFields();
      });
    });
    backdrop.querySelectorAll("[data-um-preset]").forEach(btn => {
      btn.addEventListener("click", () => {
        const pr = STAFF_PRESETS[Number(btn.getAttribute("data-um-preset"))];
        if (!pr) return;
        categoriesTouchedOnEdit = true;
        const titleInp = document.getElementById("umIntTitle");
        if (titleInp) titleInp.value = pr.label;
        backdrop.querySelectorAll("[data-um-perm]").forEach(cb => {
          const k = cb.getAttribute("data-um-perm");
          cb.checked = !!pr.perms[k];
        });
        const catByLabel = { "Studioleitung": "studioleitung", "Trainer": "trainer", "Redakteur / Marketing": "redakteur", "Kundenservice": "kundenservice", "Empfang & Service": "empfang" };
        const catKey = catByLabel[pr.label];
        if (catKey) {
          const keineCb = backdrop.querySelector("[data-um-category='keine']");
          if (keineCb) keineCb.checked = false;
          categoryOrder = categoryOrder.filter(k => k !== "keine");
          const catCb = backdrop.querySelector(`[data-um-category="${catKey}"]`);
          if (catCb && !catCb.disabled) {
            catCb.checked = true;
            if (!categoryOrder.includes(catKey)) categoryOrder.push(catKey);
          }
        }
        syncAutoIdentityFields();
      });
    });

    document.getElementById("umInternalForm")?.addEventListener("submit", async e => {
      e.preventDefault();
      syncAutoIdentityFields();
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

      const firstNameVal = (document.getElementById("umIntFirst")?.value || "").trim();
      const lastNameVal = (document.getElementById("umIntLast")?.value || "").trim();
      const emailVal = (document.getElementById("umIntEmail")?.value || "").trim();

      if (!firstNameVal || !lastNameVal || !emailVal) {
        showErr("Bitte Vorname, Nachname und E-Mail ausfüllen.");
        return;
      }
      if (!isLatinNameOnly(firstNameVal) || !isLatinNameOnly(lastNameVal)) {
        showErr("Vor- und Nachname dürfen ausschließlich Buchstaben des lateinischen Alphabets enthalten (keine Zahlen, Leer- oder Sonderzeichen).");
        return;
      }

      const selectedCats = categoryOrder.slice();
      const primaryRealCat = getPrimaryRealCatKey();
      const isKeineSelected = selectedCats.includes("keine") && !primaryRealCat;
      if (!isEdit && !primaryRealCat) {
        showErr("Bitte mindestens eine Kategorie (außer „Keine“) auswählen, damit Nutzername (Login-ID) und Profilname automatisch erzeugt werden.");
        return;
      }
      if (isEdit && !selectedCats.length) {
        showErr("Bitte eine Kategorie auswählen — oder „Keine“ wählen, um die Kategorien zurückzusetzen.");
        return;
      }

      const intLoginId = isKeineSelected ? "" : (document.getElementById("umIntUsername").value || "").trim();
      const intProfileName = isKeineSelected
        ? "Keine"
        : (document.getElementById("umIntProfileName").value.trim() || intLoginId);
      const preservedBackupCats = isKeineSelected
        ? []
        : Array.from(currentBackupSet).filter(c => selectedCats.includes(c));
      const payload = {
        docId: isEdit ? (a.docId || "") : "",
        role: roleVal,
        staffTitle: document.getElementById("umIntTitle").value.trim() || (roleVal === "studio_admin" ? "Administrator" : "Mitarbeiter"),
        studio: document.getElementById("umIntStudio").value || "Alle Studios",
        permissions: collectedPerms,
        categories: selectedCats,
        backupCategories: preservedBackupCats,
        primaryCategoryKey: primaryRealCat,
        autoGenerateLoginId: !isEdit || (!isKeineSelected && (!initialLoginId || (hadRealCatsBefore && !categoryOrder.includes(initialPrimaryRealCat)))),
        autoAssignPersonnelNumber: !existingPnr,
        firstName: firstNameVal,
        lastName: lastNameVal,
        loginId: intLoginId,
        save_username: isKeineSelected ? "" : intLoginId.replace(/\s+/g, "").toLowerCase(),
        username: intLoginId,
        profileName: intProfileName,
        view_username: intProfileName,
        password: document.getElementById("umIntPassword").value,
        personnelNumber: existingPnr || "",
        email: emailVal,
        phone: document.getElementById("umIntPhone").value.trim(),
        phoneLandline: document.getElementById("umIntLandline").value.trim(),
        notes: document.getElementById("umIntNotes").value.trim(),
        verified: document.getElementById("umIntVerified").checked,
        isBlocked: document.getElementById("umIntBlocked").checked
      };

      if (!isKeineSelected && !payload.loginId) {
        showErr("Login-ID konnte nicht erzeugt werden. Bitte Vorname, Nachname und Kategorie prüfen.");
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

      let finalSavedAdmin = null;
      try {
        if (isCloudReady() && typeof global.FKCloud.saveWebToolAdmin === "function") {
          const res = await global.FKCloud.saveWebToolAdmin(payload);
          if (!res.ok) {
            const msg = res.reason === "username_taken"
              ? "Dieser Nutzername (Login-ID) ist bereits vergeben."
              : res.reason === "personnel_number_taken"
                ? `Diese Personalnummer ist bereits vergeben${res.conflictName ? ` (${res.conflictName})` : ""}.`
                : res.reason === "personnel_number_immutable"
                  ? "Die Personalnummer kann nachträglich nicht geändert werden."
                  : res.reason === "invalid_name_chars"
                    ? "Vor- und Nachname dürfen ausschließlich Buchstaben des lateinischen Alphabets enthalten."
                    : (res.reason === "password_too_short" ? "Passwort muss mindestens 6 Zeichen lang sein." : "Speichern fehlgeschlagen.");
            showErr(msg);
            if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = isEdit ? "☁ Änderungen speichern" : "☁ Internen Nutzer anlegen"; }
            return;
          }
          const uploadCats = selectedCats.filter(c => c !== "keine" && !currentBackupSet.has(c));
          if (res.admin && pendingStaffPhoto && !isKeineSelected && uploadCats.length && typeof global.FKCloud.uploadStaffPhoto === "function") {
            const photoUrl = await global.FKCloud.uploadStaffPhoto(res.admin.docId || res.admin.uid, pendingStaffPhoto, uploadCats);
            if (photoUrl) res.admin.profilePicUrl = photoUrl;
          }
          if (res.admin) {
            finalSavedAdmin = res.admin;
            const idx = state.internals.findIndex(x => (x.docId || x.uid) === (res.admin.docId || res.admin.uid));
            if (idx >= 0) state.internals[idx] = res.admin;
            else state.internals.unshift(res.admin);
          }
          if (typeof global.FKCloud.getAllWebToolAdmins === "function") {
            const allAdminsFresh = await global.FKCloud.getAllWebToolAdmins().catch(() => null);
            if (Array.isArray(allAdminsFresh) && allAdminsFresh.length) {
              state.internals = allAdminsFresh;
            }
          }
          const cu = ctx && ctx.currentUser;
          if (cu && finalSavedAdmin && String(cu.docId || cu.uid || "") === String(finalSavedAdmin.docId || finalSavedAdmin.uid || "")) {
            Object.assign(cu, finalSavedAdmin);
            if (typeof global.updateCurrentUserProfileVisuals === "function") {
              global.updateCurrentUserProfileVisuals(cu);
            }
          }
        } else {
          if (!isKeineSelected && payload.save_username) {
            const dupUser = state.internals.find(x => {
              const id = x.docId || x.uid || "";
              if (excludeId && id === excludeId) return false;
              return String(x.save_username || "").trim().toLowerCase() === payload.save_username;
            });
            if (dupUser) {
              showErr("Dieser Nutzername (Login-ID) ist bereits vergeben.");
              if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = isEdit ? "☁ Änderungen speichern" : "☁ Internen Nutzer anlegen"; }
              return;
            }
          }
          applyLocalMissingPersonnelNumbers(state.internals);
          const assignedPnr = existingPnr || computeNextLocalPersonnelNumber(state.internals, "");
          const pnrConflict = findPersonnelNumberConflict(state.internals, assignedPnr, excludeId);
          if (pnrConflict) {
            showErr(`Diese Personalnummer ist bereits vergeben (${getFullName(pnrConflict)}).`);
            if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = isEdit ? "☁ Änderungen speichern" : "☁ Internen Nutzer anlegen"; }
            return;
          }
          const now = Date.now();
          const resetPhoto = isKeineSelected || !!(hadRealCatsBefore && primaryRealCat && primaryRealCat !== initialPrimaryRealCat);
          const saved = {
            docId: isEdit ? (a.docId || a.uid) : ("local_int_" + now),
            uid: isEdit ? a.uid : ((roleVal === "studio_admin" ? "WT-ADMIN-" : "WT-STAFF-") + now),
            profileName: payload.profileName,
            view_username: payload.profileName,
            loginId: payload.loginId,
            save_username: payload.save_username,
            firstName: payload.firstName,
            lastName: payload.lastName,
            personnelNumber: assignedPnr,
            email: payload.email,
            phone: payload.phone,
            phoneLandline: payload.phoneLandline,
            role: roleVal,
            staffTitle: payload.staffTitle,
            studio: payload.studio,
            isAdmin: roleVal === "studio_admin",
            isWebToolAdmin: true,
            verified: payload.verified,
            isBlocked: payload.isBlocked,
            permissions: collectedPerms,
            categories: selectedCats,
            backupCategories: preservedBackupCats,
            notes: payload.notes,
            profilePicUrl: resetPhoto ? "default" : (a.profilePicUrl || "default"),
            photoUpdatedAt: resetPhoto ? 0 : Number(a.photoUpdatedAt || 0),
            createdAt: isEdit ? (a.createdAt || now) : now,
            lastLoginAt: isEdit ? (a.lastLoginAt || 0) : 0
          };
          finalSavedAdmin = saved;
          if (isEdit) {
            const idx = state.internals.findIndex(x => (x.docId || x.uid) === (a.docId || a.uid));
            if (idx >= 0) state.internals[idx] = saved;
          } else {
            state.internals.unshift(saved);
          }
          applyLocalCategoryAdminBackups(state.internals);
        }
        saveLocalCache();
        close();
        rerenderCurrent();
        const finalPnrLabel = (finalSavedAdmin && finalSavedAdmin.personnelNumber) ? ` · PNr. ${finalSavedAdmin.personnelNumber}` : "";
        const finalLoginShow = (finalSavedAdmin && (finalSavedAdmin.loginId || finalSavedAdmin.save_username)) || payload.loginId || payload.save_username;
        showToast(isEdit
          ? `✓ Internes Konto „${payload.profileName}“ aktualisiert${finalPnrLabel}.`
          : `✓ Neuer interner Zugang „${payload.profileName}“${finalLoginShow ? ` (@${finalLoginShow})` : ""}${finalPnrLabel} angelegt.`);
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

  // Warnstufen: rot = dringend (offene Zahlungen, gemeldete Community-Kommentare, fällige Rückrufe/verpasste Anrufe),
  // gelb = anschauen (Status-Konflikte, z. B. doppelte E-Mail). Kein Kündigungsrisiko-Alarm.
  function getWarningCounts() {
    const redCustomers = state.customers.filter(c => Number(c.openPayments || 0) > 0).length;
    const payStats = (global.FKPayments && typeof global.FKPayments.getDashboardStats === "function")
      ? global.FKPayments.getDashboardStats()
      : { openCount: 0, failedCount: 0, syncedAt: 0 };
    const vmStats = (global.FKVoicemail && typeof global.FKVoicemail.getDashboardStats === "function")
      ? global.FKVoicemail.getDashboardStats()
      : { missedCalls: 0, callbacksDue: 0, onlineProviders: 0, syncedAt: 0 };
    const red = Math.max(redCustomers, Number(payStats.openCount || 0)) + Number(payStats.failedCount || 0);
    const voicemailAlerts = Number(vmStats.missedCalls || 0) + Number(vmStats.callbacksDue || 0);
    const yellow = state.customers.filter(c => !!(c.accountStatusConflict || getCustomerStatusKey(c) === "unmigrated")).length;
    const reports = (state.commentReports || []).filter(r => !r.status || r.status === "open").length;
    return {
      red,
      voicemailAlerts,
      vmStats,
      payStats,
      yellow,
      reports,
      total: red + voicemailAlerts + yellow + reports
    };
  }
  function updateWarningBadge() {
    const el = document.getElementById("umWarnBadge");
    if (!el) return;
    const w = getWarningCounts();
    el.textContent = w.total > 0 ? String(w.total) : "";
    el.style.display = w.total > 0 ? "inline-flex" : "none";
    el.style.background = (w.red > 0 || w.reports > 0 || w.voicemailAlerts > 0) ? "#dc2626" : "#eab308";
    const ts = formatTs(Math.max(
      Number(state.lastSyncAt || 0),
      Number(state.commentReportsMeta.syncedAt || 0),
      Number((w.vmStats && w.vmStats.syncedAt) || 0),
      Number((w.payStats && w.payStats.syncedAt) || 0)
    ));
    el.title = `Warnungen gesamt: ${w.total} (Zahlungen: ${w.red}, Anruf/Rückruf: ${w.voicemailAlerts}, Konflikte: ${w.yellow}, Kommentar-Meldungen: ${w.reports}) · Quelle: Cloud · Stand: ${ts}`;
  }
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
  function renderEmailSetup(box, ctx) {
    if (typeof state.unsubEmailOutbox === "function") { try { state.unsubEmailOutbox(); } catch (_) {} state.unsubEmailOutbox = null; }
    if (typeof state.unsubEmailMeta === "function") { try { state.unsubEmailMeta(); } catch (_) {} state.unsubEmailMeta = null; }
    if (typeof state.unsubDesktopMailStatus === "function") { try { state.unsubDesktopMailStatus(); } catch (_) {} state.unsubDesktopMailStatus = null; }
    if (state.emailAgeTimer) { clearInterval(state.emailAgeTimer); state.emailAgeTimer = null; }
    if (state.emailModalEscHandler) { document.removeEventListener("keydown", state.emailModalEscHandler); state.emailModalEscHandler = null; }
    document.getElementById("umMailConnectWrap")?.remove();
    const desktopApi = (global.FKDesktop && global.FKDesktop.isNativeDesktop) ? global.FKDesktop : null;

    const STATUS_META = {
      offen: { label: "Offen", bg: "#dc2626", soft: "#fee2e2" },
      bearbeitung: { label: "In Bearbeitung", bg: "#d97706", soft: "#fef3c7" },
      beantwortet: { label: "Beantwortet", bg: "#2563eb", soft: "#dbeafe" },
      erledigt: { label: "Erledigt", bg: "#16a34a", soft: "#dcfce7" }
    };
    const EMPTY_DETAIL_HTML = `<p style="opacity:.75;">E-Mail oder automatische Chat-Kopie links auswählen.</p>`;
    const STAFF_ACTOR = (() => {
      const cu = (ctx && ctx.currentUser) || {};
      return [cu.firstName, cu.lastName].filter(Boolean).join(" ").trim() || cu.view_username || cu.save_username || "Kundenservice";
    })();
    const eyeIconSvg = isMasked => isMasked
      ? `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>`
      : `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a21.77 21.77 0 0 1 5.06-5.94"/><path d="M9.9 4.24A10.94 10.94 0 0 1 12 5c7 0 11 7 11 7a21.8 21.8 0 0 1-3.17 4.35"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;

    let activeSource = "cloud"; // "cloud" | "local"
    let activeFolder = "kunde"; // "status:offen" | "status:bearbeitung" | "status:beantwortet" | "status:erledigt" | "outbox" | "kunde" | "newsletter" | "noreply" | "gewinnspiel" | "spam" | "alle" | "trash"
    let activeFilterChip = "all"; // "all" | "unread" | "today" | "week"
    let searchQuery = "";
    let mailTickets = [];
    let trashTickets = [];
    let trashLoaded = false;
    let outboxItems = [];
    let emailMetaMap = {};
    let selectedMailId = "";
    let selectedOutboxId = "";
    let cloudCfg = null;
    let localStatus = { reachable: false, connected: false, hasConfig: false, clientId: "", email: "" };
    let loadingBusy = false;

    const effectiveStatusOf = tk => {
      const m = emailMetaMap[tk.id];
      const st = m && m.status ? String(m.status) : "offen";
      return STATUS_META[st] ? st : "offen";
    };

    box.innerHTML = `
      <div style="display:flex;gap:8px;margin-bottom:10px;align-items:center;flex-wrap:wrap;justify-content:space-between;">
        <div id="umMailToolbarBtns" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <button type="button" class="onboarding-btn-primary wt-preview-btn" id="umMailLoadCloudBtn" style="font-size:14px;padding:9px 16px;">E-Mail-Tickets laden (Cloud)</button>
          <button type="button" class="bs-chip-btn" id="umMailConnectOpenBtn" style="font-size:13px;padding:9px 14px;">E-Mail-Konto verbinden (Cloud)</button>
          <button type="button" class="bs-chip-btn" id="umMailConnectLocalBtn" style="font-size:13px;padding:9px 14px;" title="Lokales Backup direkt einrichten oder Google-Anmeldung öffnen">E-Mail-Konto verbinden (Lokal)</button>
          <button type="button" class="bs-chip-btn" id="umMailLoadLocalBtn" style="font-size:13px;padding:9px 14px;" title="Fallback über den lokalen Backup-Dienst">E-Mail-Tickets laden (Lokal)</button>
          <button type="button" class="bs-chip-btn" id="umMailOpenSystemMailsBtn" style="font-size:13px;padding:9px 14px;" title="System-Mail-Vorlagen, Vorschau, Testversand und Domain-Anleitung öffnen">System-Mails</button>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12px;">
          <span id="umMailCloudPill" style="padding:5px 10px;border-radius:999px;background:#f3f4f6;color:#374151;font-weight:700;">Cloud-Mail: prüfe…</span>
          <span id="umMailLocalPill" style="padding:5px 10px;border-radius:999px;background:#f3f4f6;color:#6b7280;font-weight:600;">Lokal-Backup: prüfe…</span>
        </div>
      </div>
      <div id="umMailPromoteBanner" style="display:none;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:9px 12px;margin-bottom:10px;border-radius:10px;background:#fefce8;border:1px solid #fde047;font-size:13px;">
        <span style="color:#854d0e;"><strong>Lokale Verbindung aktiv:</strong> Jetzt einmalig in der Cloud speichern, damit E-Mails dauerhaft und geräteübergreifend auf jedem Computer geladen werden.</span>
        <button type="button" id="umMailQuickPromoteBtn" class="onboarding-btn-primary wt-preview-btn" style="padding:6px 12px;font-size:12px;">In Cloud übernehmen</button>
      </div>
      <div id="umMailDesktopBar" class="um-desktop-bar" style="display:${desktopApi ? "flex" : "none"};">
        <span id="umMailDesktopBadge" class="um-desktop-badge">Windows-App · Hintergrund-Dienst wird geprüft…</span>
        <div class="um-desktop-actions">
          <button type="button" class="bs-chip-btn" id="umMailOpenFolderMailBtn" style="padding:5px 10px;font-size:12px;">Mail-Ordner öffnen</button>
          <button type="button" class="bs-chip-btn" id="umMailOpenFolderAppBtn" style="padding:5px 10px;font-size:12px;">App-Ordner öffnen</button>
          <button type="button" class="bs-chip-btn" id="umMailRestartBgBtn" style="padding:5px 10px;font-size:12px;">Dienst neu starten</button>
          <button type="button" class="bs-chip-btn" id="umMailOpenCmdBtn" style="padding:5px 10px;font-size:12px;">Setup-Fenster öffnen</button>
        </div>
      </div>
      <div id="umMailGridWrap" style="display:grid;grid-template-columns:210px 1fr 1.25fr;gap:0;border:1px solid #d1d5db;border-radius:12px;overflow:hidden;height:clamp(360px, calc(100dvh - 360px), 740px);min-height:360px;">
        <div style="border-right:1px solid #d1d5db;padding:12px;overflow-y:auto;min-height:0;overscroll-behavior:contain;">
          <div style="font-weight:700;margin-bottom:4px;">E-Mail-Reiter</div>
          <div class="um-ticket-divider"></div>
          <div data-um-mail-cat="status:offen" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>Offen</span><span data-um-mcat-count="status:offen" style="background:#dc2626;color:#fff;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div data-um-mail-cat="status:bearbeitung" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>In Bearbeitung</span><span data-um-mcat-count="status:bearbeitung" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div data-um-mail-cat="status:beantwortet" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>Beantwortet</span><span data-um-mcat-count="status:beantwortet" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div data-um-mail-cat="status:erledigt" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>Erledigt</span><span data-um-mcat-count="status:erledigt" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div data-um-mail-cat="wiedervorlagen" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>Wiedervorlagen</span><span data-um-mcat-count="wiedervorlagen" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div data-um-mail-cat="outbox" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>Auto-Mails (Outbox)</span><span data-um-mcat-count="outbox" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div class="um-ticket-divider"></div>
          <div data-um-mail-cat="kunde" style="padding:9px 10px;border-radius:8px;cursor:pointer;background:#fee2e2;font-weight:700;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>Kunden</span><span data-um-mcat-count="kunde" style="background:#dc2626;color:#fff;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div data-um-mail-cat="newsletter" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>Newsletter</span><span data-um-mcat-count="newsletter" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div data-um-mail-cat="noreply" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>No-Reply</span><span data-um-mcat-count="noreply" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div data-um-mail-cat="gewinnspiel" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>Gewinnspiel</span><span data-um-mcat-count="gewinnspiel" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div data-um-mail-cat="spam" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>Spam</span><span data-um-mcat-count="spam" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div data-um-mail-cat="alle" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>Alle E-Mails</span><span data-um-mcat-count="alle" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div data-um-mail-cat="trash" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>Papierkorb</span><span data-um-mcat-count="trash" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">–</span></div>
        </div>
        <div style="border-right:1px solid #d1d5db;display:flex;flex-direction:column;min-height:0;height:100%;overflow:hidden;">
          <div style="padding:8px 10px;border-bottom:1px solid #e5e7eb;display:flex;flex-direction:column;gap:6px;">
            <div style="position:relative;display:flex;align-items:center;">
              <input type="text" id="umMailSearch" placeholder="Absender, Betreff, Ticket-Nr. oder Inhalt…" style="width:100%;padding:7px 28px 7px 10px;border:1px solid #d1d5db;border-radius:8px;font-size:13px;box-sizing:border-box;">
              <button type="button" id="umMailSearchClear" title="Suche leeren" style="display:none;position:absolute;right:6px;background:none;border:none;font-size:14px;cursor:pointer;color:#6b7280;padding:2px 4px;">✕</button>
            </div>
            <div id="umMailFilterChips" style="display:flex;flex-wrap:wrap;gap:5px;align-items:center;">
              <button type="button" class="bs-chip-btn is-active" data-um-mail-chip="all" style="padding:3px 9px;font-size:11px;">Alle</button>
              <button type="button" class="bs-chip-btn" data-um-mail-chip="unread" style="padding:3px 9px;font-size:11px;">Ungelesen</button>
              <button type="button" class="bs-chip-btn" data-um-mail-chip="today" style="padding:3px 9px;font-size:11px;">Heute</button>
              <button type="button" class="bs-chip-btn" data-um-mail-chip="week" style="padding:3px 9px;font-size:11px;">7 Tage</button>
            </div>
            <div id="umMailFilterStatus" style="display:none;font-size:11px;color:#4b5563;justify-content:space-between;align-items:center;gap:6px;"></div>
          </div>
          <div id="umMailList" style="flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;">
            <p style="padding:14px;opacity:.75;">Initialisiere E-Mail-Verbindung…</p>
          </div>
        </div>
        <div id="umMailDetail" style="padding:16px;display:flex;flex-direction:column;overflow:hidden;height:100%;max-height:100%;min-height:0;">
          ${EMPTY_DETAIL_HTML}
        </div>
      </div>

      <div id="umMailConnectWrap" class="um-mail-modal-scrim" style="display:none;">
        <div id="umMailModalStage" class="um-mail-modal-stage">
          <div id="umMailConnectModal" class="um-mail-modal">
            <div class="um-mail-modal-head">
              <div>
                <h3 id="umMailConnectTitle">Verbinden Sie einen E-Mail-Anbieter</h3>
                <p class="um-mail-modal-sub">
                  Wähle direkt einen der Top 6 Anbieter oder durchsuche alle 100 bekannten E-Mail-Dienste. Nach Auswahl wird die Domain-Endung automatisch eingefügt und alles dauerhaft für Cloud &amp; Backup eingerichtet.
                </p>
              </div>
              <button type="button" id="umMailConnectCloseBtn" class="um-mail-modal-close" aria-label="Schließen">✕</button>
            </div>
            <div id="umMailConnectBody" class="um-mail-modal-body">

            <div class="um-mail-step-card">
              <div class="um-mail-step-title">
                <span class="um-mail-step-badge">1</span>
                <span>Bekannten E-Mail-Anbieter auswählen (Top 6 &amp; Suche in Top 100)</span>
              </div>
              <div id="umMailTop6Grid" class="um-mail-provider-grid"></div>
              <div class="um-mail-search-row">
                <input type="search" id="umMailProviderSearch" class="um-mail-input" placeholder="Anbieter suchen (z. B. T-Online, Proton, Strato, IONOS, Freenet, Posteo, Vodafone…)" autocomplete="off" style="flex:1;min-width:140px;">
                <button type="button" id="umMailCustomProviderBtn" class="bs-chip-btn" style="padding:9px 12px;white-space:nowrap;">Eigene Domain / Manuell</button>
              </div>
              <div id="umMailProviderResults" class="um-mail-search-results"></div>
              <div id="umMailPickedExtra" class="um-mail-picked-extra" style="display:none;"></div>
            </div>

            <div class="um-mail-step-card">
              <div class="um-mail-step-title">
                <span class="um-mail-step-badge">2</span>
                <span>E-Mail-Adresse &amp; Zugangsdaten <span style="font-size:12px;font-weight:500;opacity:.75;">(Pflichtfelder *, Sichtschutz per Auge, i Hilfe)</span></span>
              </div>

              <label class="um-mail-field-lbl" for="umMailAddr">E-Mail-Adresse<span class="um-mail-req">*</span></label>
              <div class="um-mail-field-row">
                <div class="um-mail-pw-wrap">
                  <input type="text" inputmode="email" autocapitalize="none" spellcheck="false" autocomplete="email" id="umMailAddr" data-orig-type="text" class="um-mail-input" placeholder="name@anbieter.de">
                  <button type="button" class="um-mail-pw-eye" data-toggle-pw="umMailAddr" aria-pressed="true" title="Ein-/Ausblenden (Sichtschutz)" aria-label="E-Mail-Adresse ein- oder ausblenden">${eyeIconSvg(false)}</button>
                </div>
                <button type="button" class="um-mail-info-btn" data-um-help-field="addr" title="Wo finde ich das? Hilfe öffnen" aria-label="Hilfe zur E-Mail-Adresse öffnen">i</button>
              </div>
              <div id="umMailDomainChips" class="um-mail-domain-chips"></div>
              <div id="umMailProvider" style="margin-top:10px;"></div>

              <div id="umMailGoogleOAuthBox" style="display:none;margin-top:10px;">
                <div class="um-mail-field-lbl" style="margin-top:0;">Google / Gmail Cloud-Anbindung</div>
                <label class="um-mail-field-lbl" for="umMailClientId">Google Client-ID<span class="um-mail-req">*</span></label>
                <div class="um-mail-field-row">
                  <div class="um-mail-pw-wrap">
                    <input type="password" id="umMailClientId" data-orig-type="text" autocomplete="off" class="um-mail-input" placeholder="xxxx.apps.googleusercontent.com">
                    <button type="button" class="um-mail-pw-eye" data-toggle-pw="umMailClientId" aria-pressed="false" title="Anzeigen / Verbergen (Sichtschutz)" aria-label="Google Client-ID anzeigen oder verbergen">${eyeIconSvg(true)}</button>
                  </div>
                  <button type="button" class="um-mail-info-btn" data-um-help-field="clientId" title="Wo finde ich die Google Client-ID?" aria-label="Hilfe zur Google Client-ID öffnen">i</button>
                </div>
                <label class="um-mail-field-lbl" for="umMailClientSecret">Google Client-Secret<span class="um-mail-req">*</span> <span style="opacity:.7;font-weight:500;">(für dauerhafte Cloud-Erneuerung)</span></label>
                <div class="um-mail-field-row">
                  <div class="um-mail-pw-wrap">
                    <input type="password" id="umMailClientSecret" data-orig-type="text" class="um-mail-input" placeholder="GOCSPX-..." autocomplete="new-password">
                    <button type="button" class="um-mail-pw-eye" data-toggle-pw="umMailClientSecret" aria-pressed="false" title="Anzeigen / Verbergen (Sichtschutz)" aria-label="Client-Secret anzeigen oder verbergen">${eyeIconSvg(true)}</button>
                  </div>
                  <button type="button" class="um-mail-info-btn" data-um-help-field="clientSecret" title="Wo finde ich das Client-Secret?" aria-label="Hilfe zum Google Client-Secret öffnen">i</button>
                </div>
                <label class="um-mail-field-lbl" for="umMailRefreshToken">Refresh-Token <span style="opacity:.7;font-weight:500;">(optional, wird sonst per Google-Login geholt)</span></label>
                <div class="um-mail-field-row">
                  <div class="um-mail-pw-wrap">
                    <input type="password" id="umMailRefreshToken" data-orig-type="text" class="um-mail-input" placeholder="Optional: 1//0..." autocomplete="new-password">
                    <button type="button" class="um-mail-pw-eye" data-toggle-pw="umMailRefreshToken" aria-pressed="false" title="Anzeigen / Verbergen (Sichtschutz)" aria-label="Refresh-Token anzeigen oder verbergen">${eyeIconSvg(true)}</button>
                  </div>
                  <button type="button" class="um-mail-info-btn" data-um-help-field="refreshToken" title="Wann brauche ich den Refresh-Token?" aria-label="Hilfe zum Refresh-Token öffnen">i</button>
                </div>
              </div>

              <div id="umMailPasswordWrap" style="margin-top:8px;">
                <label class="um-mail-field-lbl" for="umMailPw">Passwort / App-Passwort<span class="um-mail-req">*</span></label>
                <div class="um-mail-field-row">
                  <div class="um-mail-pw-wrap">
                    <input type="password" id="umMailPw" data-orig-type="text" class="um-mail-input" placeholder="Passwort oder App-Passwort eingeben" autocomplete="new-password">
                    <button type="button" class="um-mail-pw-eye" data-toggle-pw="umMailPw" aria-pressed="false" title="Anzeigen / Verbergen (Sichtschutz)" aria-label="Passwort anzeigen oder verbergen">${eyeIconSvg(true)}</button>
                  </div>
                  <button type="button" class="um-mail-info-btn" data-um-help-field="password" title="Wo erstelle ich ein App-Passwort?" aria-label="Hilfe zum Passwort / App-Passwort öffnen">i</button>
                </div>
              </div>

              <div id="umMailManual" style="display:none;margin-top:10px;">
                <div class="um-mail-server-grid">
                  <div>
                    <label class="um-mail-field-lbl" for="umMailImap">Eingangsserver (IMAP)<span class="um-mail-req">*</span></label>
                    <div class="um-mail-field-row">
                      <div class="um-mail-pw-wrap">
                        <input type="text" id="umMailImap" data-orig-type="text" class="um-mail-input" placeholder="imap.beispiel.de">
                        <button type="button" class="um-mail-pw-eye" data-toggle-pw="umMailImap" aria-pressed="true" title="Verbergen / Anzeigen (Sichtschutz)" aria-label="IMAP-Server verbergen oder anzeigen">${eyeIconSvg(false)}</button>
                      </div>
                      <button type="button" class="um-mail-info-btn" data-um-help-field="imap" title="Wo finde ich den IMAP-Server?" aria-label="Hilfe zum IMAP-Server öffnen">i</button>
                    </div>
                  </div>
                  <div>
                    <label class="um-mail-field-lbl" for="umMailImapPort">IMAP-Port<span class="um-mail-req">*</span></label>
                    <div class="um-mail-field-row">
                      <div class="um-mail-pw-wrap">
                        <input type="text" inputmode="numeric" id="umMailImapPort" data-orig-type="text" class="um-mail-input" placeholder="993" value="993">
                        <button type="button" class="um-mail-pw-eye" data-toggle-pw="umMailImapPort" aria-pressed="true" title="Verbergen / Anzeigen (Sichtschutz)" aria-label="IMAP-Port verbergen oder anzeigen">${eyeIconSvg(false)}</button>
                      </div>
                      <button type="button" class="um-mail-info-btn" data-um-help-field="imapPort" title="Welcher IMAP-Port gilt?" aria-label="Hilfe zum IMAP-Port öffnen">i</button>
                    </div>
                  </div>
                </div>
                <div class="um-mail-server-grid">
                  <div>
                    <label class="um-mail-field-lbl" for="umMailSmtp">Ausgangsserver (SMTP)<span class="um-mail-req">*</span></label>
                    <div class="um-mail-field-row">
                      <div class="um-mail-pw-wrap">
                        <input type="text" id="umMailSmtp" data-orig-type="text" class="um-mail-input" placeholder="smtp.beispiel.de">
                        <button type="button" class="um-mail-pw-eye" data-toggle-pw="umMailSmtp" aria-pressed="true" title="Verbergen / Anzeigen (Sichtschutz)" aria-label="SMTP-Server verbergen oder anzeigen">${eyeIconSvg(false)}</button>
                      </div>
                      <button type="button" class="um-mail-info-btn" data-um-help-field="smtp" title="Wo finde ich den SMTP-Server?" aria-label="Hilfe zum SMTP-Server öffnen">i</button>
                    </div>
                  </div>
                  <div>
                    <label class="um-mail-field-lbl" for="umMailSmtpPort">SMTP-Port<span class="um-mail-req">*</span></label>
                    <div class="um-mail-field-row">
                      <div class="um-mail-pw-wrap">
                        <input type="text" inputmode="numeric" id="umMailSmtpPort" data-orig-type="text" class="um-mail-input" placeholder="465" value="465">
                        <button type="button" class="um-mail-pw-eye" data-toggle-pw="umMailSmtpPort" aria-pressed="true" title="Verbergen / Anzeigen (Sichtschutz)" aria-label="SMTP-Port verbergen oder anzeigen">${eyeIconSvg(false)}</button>
                      </div>
                      <button type="button" class="um-mail-info-btn" data-um-help-field="smtpPort" title="Welcher SMTP-Port gilt?" aria-label="Hilfe zum SMTP-Port öffnen">i</button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div class="um-mail-step-card" style="margin-bottom:4px;">
              <div class="um-mail-step-title">
                <span class="um-mail-step-badge">3</span>
                <span>Speichern &amp; verbinden</span>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                <button type="button" class="onboarding-btn-primary wt-preview-btn" id="umMailCloudConnectBtn">In Cloud speichern &amp; verbinden</button>
                <button type="button" class="bs-chip-btn" id="umMailSyncLocalToCloudBtn" style="display:none;padding:9px 12px;font-weight:700;">Aus lokalem Dienst in Cloud übernehmen</button>
                <button type="button" class="bs-chip-btn" id="umMailTestBtn" style="padding:9px 12px;">Lokal verbinden (Backup)</button>
                <button type="button" class="bs-chip-btn" id="umMailErrorCodesBtn" data-um-help-field="errorCodes" style="padding:9px 12px;">Fehlercodes (400 / 401 / 403 / IMAP)</button>
                <button type="button" class="bs-chip-btn" id="umMailCloudDisconnectBtn" style="display:none;padding:9px 12px;color:#dc2626;border-color:#fca5a5;">Cloud trennen</button>
              </div>
              <div id="umMailMsg" class="um-mail-msg" role="status" aria-live="polite"></div>
              <p class="um-mail-modal-sub" style="font-size:12px;margin-top:8px;">
                Anbieter, Domain-Einstellungen und Cloud-Verknüpfung werden strukturiert in der Datenbank gespeichert und stehen geräteübergreifend zur Verfügung.
              </p>
            </div>
            </div>
          </div>

          <aside id="umMailHelpPanel" class="um-mail-help-panel" style="display:none;" aria-label="Hilfe-Liste zum Eingabefeld">
            <div class="um-mail-help-head">
              <div style="min-width:0;flex:1;">
                <div id="umMailHelpEyebrow" class="um-mail-help-eyebrow">Wo finde ich das?</div>
                <h4 id="umMailHelpTitle">Anbieter-Hilfe</h4>
                <p id="umMailHelpSub" class="um-mail-help-sub"></p>
              </div>
              <button type="button" id="umMailHelpCloseBtn" class="um-mail-modal-close" aria-label="Hilfe schließen">✕</button>
            </div>
            <div id="umMailHelpBody" class="um-mail-help-body"></div>
          </aside>
        </div>
      </div>`;

    // Modal in #homeMainStage einhängen, damit es beim Scrollen von #contentArea strikt zwischen den roten Trennlinien bleibt
    const modalHost = document.getElementById("homeMainStage") || document.body;
    const mailModalWrap = box.querySelector("#umMailConnectWrap");
    if (mailModalWrap && modalHost && mailModalWrap.parentElement !== modalHost) {
      modalHost.appendChild(mailModalWrap);
    }

    const refreshStatusUi = () => {
      const cPill = document.getElementById("umMailCloudPill");
      const lPill = document.getElementById("umMailLocalPill");
      const promote = document.getElementById("umMailPromoteBanner");
      const modalPromote = document.getElementById("umMailSyncLocalToCloudBtn");
      const discBtn = document.getElementById("umMailCloudDisconnectBtn");
      if (cPill) {
        if (cloudCfg && cloudCfg.connected) {
          const provTag = cloudCfg.providerName ? ` · ${cloudCfg.providerName}` : "";
          cPill.textContent = `● Cloud-Mail${provTag}: Verbunden${cloudCfg.email ? " (" + cloudCfg.email + ")" : ""}`;
          cPill.style.background = "#dcfce7";
          cPill.style.color = "#166534";
        } else {
          cPill.textContent = "○ Cloud-Mail: Nicht verknüpft";
          cPill.style.background = "#fef3c7";
          cPill.style.color = "#92400e";
        }
      }
      if (lPill) {
        if (localStatus.reachable && localStatus.connected) {
          lPill.textContent = "Lokales Backup: Verbunden";
          lPill.style.background = "#e0f2fe";
          lPill.style.color = "#075985";
        } else if (localStatus.reachable) {
          lPill.textContent = "Lokales Backup: Bereit";
          lPill.style.background = "#f3f4f6";
          lPill.style.color = "#374151";
        } else {
          lPill.textContent = "Lokales Backup: Offline";
          lPill.style.background = "#f3f4f6";
          lPill.style.color = "#6b7280";
        }
      }
      const canPromote = !!(localStatus.reachable && localStatus.connected && (!cloudCfg || !cloudCfg.connected));
      if (promote) promote.style.display = canPromote ? "flex" : "none";
      if (modalPromote) modalPromote.style.display = (localStatus.reachable && localStatus.connected) ? "inline-flex" : "none";
      if (discBtn) discBtn.style.display = (cloudCfg && cloudCfg.connected) ? "inline-flex" : "none";
      const deskBadge = document.getElementById("umMailDesktopBadge");
      if (deskBadge && desktopApi) {
        deskBadge.classList.remove("is-running", "is-offline");
        if (localStatus.reachable && localStatus.connected) {
          deskBadge.textContent = "Windows-App · Hintergrund-Dienst aktiv & verbunden";
          deskBadge.classList.add("is-running");
        } else if (localStatus.reachable) {
          deskBadge.textContent = "Windows-App · Hintergrund-Dienst aktiv (bereit)";
          deskBadge.classList.add("is-running");
        } else {
          deskBadge.textContent = "Windows-App · Hintergrund-Dienst offline";
          deskBadge.classList.add("is-offline");
        }
      }
    };

    const updateMailCounts = () => {
      const counts = {
        "status:offen": 0, "status:bearbeitung": 0, "status:beantwortet": 0, "status:erledigt": 0,
        outbox: outboxItems.length,
        kunde: 0, newsletter: 0, noreply: 0, gewinnspiel: 0, spam: 0,
        alle: mailTickets.length
      };
      mailTickets.forEach(tk => {
        const cat = tk.category || "kunde";
        counts[cat] = (counts[cat] || 0) + 1;
        const stKey = "status:" + effectiveStatusOf(tk);
        counts[stKey] = (counts[stKey] || 0) + 1;
      });
      const pendingOutboxCount = outboxItems.filter(x => x.status !== "sent").length;
      const fupStats = global.FKStudioExtensions && typeof global.FKStudioExtensions.getFollowUpStats === "function"
        ? global.FKStudioExtensions.getFollowUpStats()
        : { openCount: 0, overdueCount: 0, todayCount: 0 };
      box.querySelectorAll("[data-um-mail-cat]").forEach(el => {
        const cat = el.getAttribute("data-um-mail-cat");
        const active = cat === activeFolder;
        el.style.background = active ? "#fee2e2" : "transparent";
        el.style.fontWeight = active ? "700" : "400";
        const badge = el.querySelector("[data-um-mcat-count]");
        if (badge) {
          if (cat === "trash") {
            badge.textContent = trashLoaded ? String(trashTickets.length) : "–";
          } else if (cat === "wiedervorlagen") {
            badge.textContent = String(fupStats.openCount || 0);
          } else {
            badge.textContent = String(counts[cat] || 0);
          }
          const highlightRed = active
            || (cat === "status:offen" && counts["status:offen"] > 0)
            || (cat === "outbox" && pendingOutboxCount > 0)
            || (cat === "wiedervorlagen" && (fupStats.overdueCount > 0 || fupStats.todayCount > 0));
          badge.style.background = (cat === "wiedervorlagen" && fupStats.overdueCount === 0 && fupStats.todayCount > 0)
            ? "#d97706"
            : (highlightRed ? "#dc2626" : "#e5e7eb");
          badge.style.color = (highlightRed || (cat === "wiedervorlagen" && fupStats.todayCount > 0)) ? "#fff" : "#111";
        }
      });
    };

    const updateChipUi = visibleCount => {
      const clr = document.getElementById("umMailSearchClear");
      if (clr) clr.style.display = searchQuery.length > 0 ? "block" : "none";
      const isDark = document.body.classList.contains("dark-mode");
      box.querySelectorAll("[data-um-mail-chip]").forEach(btn => {
        const k = btn.getAttribute("data-um-mail-chip");
        const act = k === activeFilterChip;
        btn.classList.toggle("is-active", act);
        btn.style.borderColor = act ? "#dc2626" : "";
        btn.style.background = act ? (isDark ? "rgba(220,38,38,0.22)" : "#fee2e2") : "";
        btn.style.color = act ? (isDark ? "#fca5a5" : "#991b1b") : "";
        btn.style.fontWeight = act ? "700" : "600";
      });
      const statusEl = document.getElementById("umMailFilterStatus");
      if (!statusEl) return;
      const hasFilter = !!searchQuery.trim() || activeFilterChip !== "all";
      if (!hasFilter) { statusEl.style.display = "none"; return; }
      statusEl.style.display = "flex";
      statusEl.innerHTML = `<span>${visibleCount} Treffer (${activeSource === "cloud" ? "Cloud" : "Lokal-Backup"})</span><button type="button" id="umMailResetFilters" style="background:none;border:none;color:#dc2626;cursor:pointer;font-size:11px;font-weight:700;padding:0;">Filter zurücksetzen</button>`;
      document.getElementById("umMailResetFilters")?.addEventListener("click", () => {
        searchQuery = "";
        activeFilterChip = "all";
        const inp = document.getElementById("umMailSearch");
        if (inp) inp.value = "";
        renderActiveList();
      });
    };

    const closeDetailPane = () => {
      selectedMailId = "";
      selectedOutboxId = "";
      const detail = document.getElementById("umMailDetail");
      if (detail) detail.innerHTML = EMPTY_DETAIL_HTML;
    };

    const renderOutboxDetail = item => {
      if (!item) return;
      selectedOutboxId = item.id;
      selectedMailId = "";
      const detail = document.getElementById("umMailDetail");
      if (!detail) return;
      const isSent = item.status === "sent";
      const pillBg = isSent ? "#16a34a" : (item.errorMessage ? "#dc2626" : "#d97706");
      const pillLabel = isSent ? "Gesendet" : (item.errorMessage ? "Warteschlange (Fehler)" : "In Warteschlange");
      const chLabel = item.deliveryChannel === "cloud" ? "Cloud-Mail (Direkt)" : (item.deliveryChannel === "local_backup" ? "Lokales Backup" : "Ausstehend");
      detail.innerHTML = `
        <div style="flex:0 0 auto;border-bottom:1px solid #e5e7eb;padding-bottom:10px;margin-bottom:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <h3 style="margin:0;">${esc(item.customerName || "Kunde")}</h3>
                ${item.ticketNumber ? `<span style="background:#111827;color:#fff;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:700;">#${esc(item.ticketNumber)}</span>` : ""}
                <span style="background:${pillBg};color:#fff;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:700;">${esc(pillLabel)}</span>
              </div>
              <div style="font-size:12px;opacity:.78;margin-top:4px;">An: <strong>${esc(item.toEmail || "—")}</strong> · Gesendet von: ${esc(item.staffLabel || "Kundenservice")} · Weg: ${esc(chLabel)}</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" id="umOutboxFollowUpBtn" class="bs-chip-btn" style="padding:7px 12px;font-size:12.5px;">Wiedervorlage</button>
              ${item.ticketId ? `<button type="button" id="umOutboxJumpChatBtn" class="onboarding-btn-primary wt-preview-btn" style="padding:7px 12px;font-size:12.5px;">Im Chat-Management öffnen</button>` : ""}
              ${!isSent ? `<button type="button" id="umOutboxRetryBtn" class="bs-chip-btn" style="padding:7px 12px;font-size:12.5px;">Jetzt senden</button>` : ""}
            </div>
          </div>
          ${item.errorMessage ? `<div style="margin-top:8px;padding:8px 10px;border-radius:8px;background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:12px;">Letzter Hinweis: ${esc(item.errorMessage)}</div>` : ""}
        </div>
        <div style="flex:1 1 auto;min-height:0;overflow-y:auto;">
          <div style="font-size:12px;font-weight:700;opacity:.75;margin-bottom:6px;">Betreff: ${esc(item.subject || "")}</div>
          <pre style="white-space:pre-wrap;font-family:inherit;background:rgba(243,244,246,.6);padding:14px;border-radius:10px;border:1px solid #e5e7eb;margin:0;line-height:1.5;">${esc(item.body || "")}</pre>
        </div>`;
      document.getElementById("umOutboxFollowUpBtn")?.addEventListener("click", () => {
        if (global.FKStudioExtensions && typeof global.FKStudioExtensions.openFollowUpModal === "function") {
          global.FKStudioExtensions.openFollowUpModal({
            sourceType: item.ticketId ? "ticket" : "email",
            sourceId: item.ticketId || item.id,
            sourceNumber: item.ticketNumber || "",
            sourceSubject: item.subject || "",
            customerName: item.customerName || "Kunde",
            customerEmail: item.toEmail || "",
            customerUid: item.customerUid || ""
          }, ctx);
        }
      });
      document.getElementById("umOutboxJumpChatBtn")?.addEventListener("click", () => {
        state.pendingOpenTicketId = item.ticketId || item.chatId || "";
        if (ctx && typeof ctx.onNavigate === "function") ctx.onNavigate("nutzer-chat");
      });
      document.getElementById("umOutboxRetryBtn")?.addEventListener("click", async e => {
        const b = e.currentTarget;
        b.disabled = true;
        b.textContent = "Sende…";
        const res = await global.FKCloud.dispatchEmailOutboxItem(item);
        b.disabled = false;
        b.textContent = "Jetzt senden";
        if (res && res.ok) showToast(`✓ E-Mail-Kopie an ${item.toEmail} gesendet.`);
        else showToast((res && res.error) || "Versand fehlgeschlagen.", true);
      });
    };

    const openMailDetail = async tk => {
      if (!tk) return;
      selectedMailId = tk.id;
      selectedOutboxId = "";
      renderActiveList();
      const detail = document.getElementById("umMailDetail");
      if (!detail) return;
      detail.innerHTML = `<p style="opacity:.75;">Lade E-Mail (${activeSource === "cloud" ? "Cloud" : "Lokal-Backup"})…</p>`;
      try {
        let fullTicket = null;
        const folderLabel = tk.folderLabel || (activeFolder === "trash" ? "TRASH" : "INBOX");
        if (activeSource === "cloud") {
          const d2 = await global.FKCloud.loadCloudMailTicketDetail(tk.id, folderLabel);
          fullTicket = d2 && d2.ticket;
        } else {
          const res2 = await fetch(`http://localhost:8765/api/mail/ticket/${encodeURIComponent(tk.id)}`);
          const d2 = await res2.json();
          if (!d2.ok) throw new Error(d2.error || "Fehler");
          fullTicket = d2.ticket;
        }
        if (!fullTicket) throw new Error("E-Mail nicht gefunden");
        const stKey = effectiveStatusOf(tk);
        const stInfo = STATUS_META[stKey];

        detail.innerHTML = `
          <div style="flex:0 0 auto;border-bottom:1px solid #e5e7eb;padding-bottom:8px;">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
              <div style="min-width:0;flex:1;">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <h3 style="margin:0;">${esc(fullTicket.subject || "(kein Betreff)")}</h3>
                  <span style="background:${stInfo.bg};color:#fff;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:700;">${esc(stInfo.label)}</span>
                </div>
                <div style="opacity:.75;font-size:12.5px;margin-top:4px;">Von: ${esc(fullTicket.from)} · ${esc(new Date(fullTicket.date).toLocaleString("de-DE", { timeZone: "Europe/Berlin", weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }))} Uhr · <span data-um-mail-counter="${esc(fullTicket.date)}"></span></div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <select id="umMailStatusSelect" class="um-select" style="height:auto;padding:5px 8px;border-radius:8px;font-size:12px;">
                  <option value="offen" ${stKey === "offen" ? "selected" : ""}>Offen</option>
                  <option value="bearbeitung" ${stKey === "bearbeitung" ? "selected" : ""}>In Bearbeitung</option>
                  <option value="beantwortet" ${stKey === "beantwortet" ? "selected" : ""}>Beantwortet</option>
                  <option value="erledigt" ${stKey === "erledigt" ? "selected" : ""}>Erledigt</option>
                </select>
                <button type="button" id="umMailCreateFollowUpBtn" class="bs-chip-btn" style="padding:5px 10px;font-size:12px;">Wiedervorlage</button>
                <button type="button" id="umMailBodyBtn" class="bs-chip-btn" style="padding:5px 10px;font-size:12px;border-color:#dc2626;background:#fee2e2;color:#991b1b;font-weight:700;">Inhalt</button>
                <button type="button" id="umMailAttachBtn" class="bs-chip-btn" style="padding:5px 10px;font-size:12px;">Anhänge (${(fullTicket.attachments || []).length})</button>
              </div>
            </div>
          </div>
          <div id="umMailBodyWrap" style="margin-top:10px;flex:1 1 auto;overflow-y:auto;min-height:120px;"></div>
          <div style="flex:0 0 auto;border-top:1px solid #e5e7eb;padding-top:10px;margin-top:8px;">
            <label><strong>Antworten per E-Mail (${activeSource === "cloud" ? "Cloud" : "Lokal-Backup"})</strong></label>
            <textarea id="umMailReplyBody" rows="3" style="width:100%;margin-top:4px;"></textarea>
            <div style="display:flex;gap:8px;margin-top:8px;align-items:center;">
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="umMailReplyBtn">Antwort senden</button>
              <span id="umMailReplyMsg" style="font-size:13px;"></span>
            </div>
          </div>`;

        document.getElementById("umMailCreateFollowUpBtn")?.addEventListener("click", () => {
          if (global.FKStudioExtensions && typeof global.FKStudioExtensions.openFollowUpModal === "function") {
            const rawFrom = String(fullTicket.from || "");
            const emailMatch = rawFrom.match(/<([^>]+)>/);
            const senderEmail = emailMatch ? emailMatch[1].trim() : (rawFrom.includes("@") ? rawFrom.trim() : "");
            const senderName = emailMatch ? rawFrom.replace(/<[^>]+>/, "").replace(/["']/g, "").trim() : rawFrom.split("@")[0].trim();
            global.FKStudioExtensions.openFollowUpModal({
              sourceType: "email",
              sourceId: fullTicket.id,
              sourceSubject: fullTicket.subject || "(kein Betreff)",
              customerName: senderName || senderEmail || "E-Mail-Absender",
              customerEmail: senderEmail
            }, ctx);
          }
        });

        document.getElementById("umMailStatusSelect")?.addEventListener("change", async e => {
          const nextSt = e.target.value;
          emailMetaMap[tk.id] = Object.assign({}, emailMetaMap[tk.id] || {}, { status: nextSt });
          updateMailCounts();
          renderActiveList();
          if (global.FKCloud && global.FKCloud.saveEmailTicketMeta) {
            await global.FKCloud.saveEmailTicketMeta(tk.id, { status: nextSt }).catch(() => {});
          }
          openMailDetail(tk);
        });

        let showingAttachments = false;
        const renderBody = () => {
          const wrap = document.getElementById("umMailBodyWrap");
          if (!wrap) return;
          wrap.innerHTML = "";
          if (fullTicket.html) {
            const frame = document.createElement("iframe");
            frame.style.cssText = "width:100%;min-height:360px;border:1px solid #e5e7eb;border-radius:10px;background:#fff;";
            frame.setAttribute("sandbox", "allow-popups allow-same-origin");
            wrap.appendChild(frame);
            const doc = frame.contentDocument;
            doc.open(); doc.write(fullTicket.html); doc.close();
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
            wrap.innerHTML = `<pre style="white-space:pre-wrap;font-family:inherit;margin:0;">${esc(fullTicket.body)}</pre>`;
          }
        };
        renderBody();

        const setBodyButtons = attachActive => {
          const bBtn = document.getElementById("umMailBodyBtn");
          const aBtn = document.getElementById("umMailAttachBtn");
          [bBtn, aBtn].forEach((b, idx) => {
            if (!b) return;
            const on = (idx === 1) === !!attachActive;
            b.style.borderColor = on ? "#dc2626" : "#d1d5db";
            b.style.background = on ? "#fee2e2" : "#fff";
            b.style.color = on ? "#991b1b" : "#374151";
            b.style.fontWeight = on ? "700" : "600";
          });
        };
        document.getElementById("umMailBodyBtn")?.addEventListener("click", () => {
          showingAttachments = false;
          setBodyButtons(false);
          renderBody();
        });
        document.getElementById("umMailAttachBtn")?.addEventListener("click", () => {
          showingAttachments = !showingAttachments;
          setBodyButtons(showingAttachments);
          const wrap = document.getElementById("umMailBodyWrap");
          if (!showingAttachments) { renderBody(); return; }
          const list = fullTicket.attachments || [];
          wrap.innerHTML = list.length ? list.map(a => `<div data-um-attach="${esc(a.attachmentId)}" data-um-attach-name="${esc(a.name)}" data-um-attach-type="${esc(a.type)}" style="display:flex;justify-content:space-between;padding:12px;border:1px solid #d1d5db;border-radius:10px;margin-bottom:8px;cursor:pointer;">
            <span><strong>${esc(a.name)}</strong></span>
            <span style="opacity:.75;">${esc(a.type)} · ${Math.max(1, Math.round(a.size / 1024))} KB · öffnen</span></div>`).join("")
            : `<p style="opacity:.75;">Keine Anhänge in dieser E-Mail.</p>`;
          wrap.querySelectorAll("[data-um-attach]").forEach(item => {
            item.addEventListener("click", async () => {
              const name = item.getAttribute("data-um-attach-name");
              const attachId = item.getAttribute("data-um-attach");
              const mimeType = item.getAttribute("data-um-attach-type");
              if (!window.confirm(`Der Anhang "${name}" öffnet sich in einem neuen Tab.\n\nWillst du das wirklich?`)) return;
              if (activeSource === "cloud") {
                try {
                  const folderLabel = tk.folderLabel || (activeFolder === "trash" ? "TRASH" : "INBOX");
                  const blob = await global.FKCloud.fetchCloudMailAttachmentBlob(fullTicket.id, attachId, mimeType, folderLabel);
                  const blobUrl = URL.createObjectURL(blob);
                  window.open(blobUrl, "_blank", "noopener");
                  setTimeout(() => { try { URL.revokeObjectURL(blobUrl); } catch (_) {} }, 60000);
                } catch (err) {
                  alert("Anhang konnte nicht geladen werden: " + (err.message || err));
                }
              } else {
                const url = `http://localhost:8765/api/mail/attachment/${encodeURIComponent(fullTicket.id)}/${encodeURIComponent(attachId)}?name=${encodeURIComponent(name)}&type=${encodeURIComponent(mimeType)}`;
                window.open(url, "_blank", "noopener");
              }
            });
          });
        });

        document.getElementById("umMailReplyBtn")?.addEventListener("click", async () => {
          const replyText = document.getElementById("umMailReplyBody").value.trim();
          const msgEl = document.getElementById("umMailReplyMsg");
          if (!replyText) { msgEl.textContent = "Bitte Antwort eingeben."; return; }
          const to = (fullTicket.from.match(/<([^>]+)>/) || [null, fullTicket.from])[1];
          msgEl.textContent = "Sende…";
          try {
            if (activeSource === "cloud") {
              await global.FKCloud.sendCloudMailMessage({
                to, subject: "Re: " + (fullTicket.subject || ""), body: replyText, threadId: fullTicket.threadId
              });
            } else {
              const res3 = await fetch("http://localhost:8765/api/mail/reply", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ to, subject: "Re: " + (fullTicket.subject || ""), body: replyText, threadId: fullTicket.threadId })
              });
              const d3 = await res3.json();
              if (!res3.ok || !d3.ok) throw new Error(d3.error || "Senden fehlgeschlagen");
            }
            document.getElementById("umMailReplyBody").value = "";
            msgEl.textContent = "✓ Gesendet";
          } catch (err) {
            msgEl.textContent = String((err && err.message) || err || "Fehler");
          }
        });
      } catch (err) {
        detail.innerHTML = `<p style="color:#991b1b;">Fehler beim Laden: ${esc((err && err.message) || err)}</p>`;
      }
    };

    const renderActiveList = () => {
      const listEl = document.getElementById("umMailList");
      if (!listEl) return;
      updateMailCounts();
      const q = searchQuery.trim().toLowerCase();

      if (activeFolder === "wiedervorlagen") {
        const stats = global.FKStudioExtensions && typeof global.FKStudioExtensions.getFollowUpStats === "function"
          ? global.FKStudioExtensions.getFollowUpStats()
          : { overdueCount: 0, todayCount: 0, laterCount: 0, openCount: 0, source: "Cloud", syncedAt: Date.now() };
        const tStr = stats.syncedAt ? new Date(stats.syncedAt).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }) : "--:--";
        updateChipUi(stats.openCount || 0);
        listEl.innerHTML = `
          <div style="padding:14px;display:flex;flex-direction:column;gap:10px;">
            <div>
              <strong>Wiedervorlagen (Live)</strong>
              <div style="font-size:12px;opacity:.75;margin-top:3px;">Fällig: ${stats.overdueCount} · Heute: ${stats.todayCount} · Später: ${stats.laterCount}</div>
              <div style="font-size:11px;opacity:.68;margin-top:2px;">Quelle: ${esc(stats.source || "Cloud")} · Stand: ${esc(tStr)} Uhr</div>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              <button type="button" id="umMailNewFupSideBtn" class="onboarding-btn-primary wt-preview-btn" style="padding:8px 12px;font-size:12.5px;">Neue Wiedervorlage</button>
              <button type="button" id="umMailFullFupBtn" class="bs-chip-btn" style="padding:7px 12px;font-size:12px;">Vollansicht „Wiedervorlagen“ öffnen</button>
            </div>
            <div style="font-size:12px;opacity:.78;line-height:1.45;">
              Rechts siehst du alle echten Wiedervorlagen (fällig, heute, später, erledigt) und kannst sie direkt erledigen oder verschieben.
            </div>
          </div>`;
        document.getElementById("umMailNewFupSideBtn")?.addEventListener("click", () => {
          global.FKStudioExtensions?.openFollowUpModal({ sourceType: "email" }, ctx);
        });
        document.getElementById("umMailFullFupBtn")?.addEventListener("click", () => {
          if (ctx && typeof ctx.onNavigate === "function") ctx.onNavigate("nutzer-wiedervorlagen");
          else if (typeof global.selectPlatform === "function") global.selectPlatform("nutzer", "nutzer-wiedervorlagen");
        });
        const detail = document.getElementById("umMailDetail");
        if (detail && global.FKStudioExtensions && typeof global.FKStudioExtensions.renderFollowUpsView === "function") {
          detail.style.overflowY = "auto";
          global.FKStudioExtensions.renderFollowUpsView(detail, ctx, { embedded: true });
        }
        return;
      }

      const detailPaneReset = document.getElementById("umMailDetail");
      if (detailPaneReset) detailPaneReset.style.overflowY = "hidden";

      if (activeFolder === "outbox") {
        const filtered = outboxItems.filter(it => {
          if (activeFilterChip === "today" && (Date.now() - Number(it.createdAt || 0)) > 86400e3) return false;
          if (activeFilterChip === "week" && (Date.now() - Number(it.createdAt || 0)) > 7 * 86400e3) return false;
          if (!q) return true;
          return [it.customerName, it.toEmail, it.ticketNumber, it.subject, it.previewText, it.staffLabel]
            .filter(Boolean).join(" ").toLowerCase().includes(q);
        });
        updateChipUi(filtered.length);
        if (!filtered.length) {
          listEl.innerHTML = `<p style="padding:14px;opacity:.75;">Noch keine automatischen Chat-Kopien vorhanden. Sobald ein Kunde im App-Chat „Antworten auch per E-Mail erhalten“ aktiviert, erscheinen alle versandten Nachrichten hier automatisch.</p>`;
          return;
        }
        listEl.innerHTML = filtered.map(it => {
          const isSent = it.status === "sent";
          const isSel = it.id === selectedOutboxId;
          const pillBg = isSent ? "#16a34a" : (it.errorMessage ? "#dc2626" : "#d97706");
          const pillLbl = isSent ? "Gesendet" : (it.errorMessage ? "Fehler" : "Warteschlange");
          const age = it.createdAt ? mailAge(new Date(it.createdAt).toISOString()) : { num: "–", unit: "" };
          return `<div data-um-outbox-id="${esc(it.id)}" style="padding:12px 92px 12px 12px;border-bottom:2px solid ${isSel ? "#dc2626" : "#9ca3af"};${isSel ? "border-top:2px solid #dc2626;background:#fef2f2;" : ""}cursor:pointer;position:relative;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <strong>${esc(it.customerName || "Kunde")}</strong>
              ${it.ticketNumber ? `<span style="background:#111827;color:#fff;padding:1px 7px;border-radius:99px;font-size:10px;font-weight:700;">#${esc(it.ticketNumber)}</span>` : ""}
              <span style="background:${pillBg};color:#fff;padding:1px 7px;border-radius:99px;font-size:10px;font-weight:700;">${esc(pillLbl)}</span>
            </div>
            <div style="font-size:12px;opacity:.75;margin-top:2px;">An: ${esc(it.toEmail || "—")} · ${esc(it.staffLabel || "Kundenservice")}</div>
            <div style="font-size:13px;opacity:.88;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">${esc(it.previewText || it.subject || "")}</div>
            <div style="position:absolute;right:0;top:0;bottom:0;display:flex;background:#111827;color:#fff;border-radius:12px 0 0 12px;overflow:hidden;">
              <div style="display:flex;flex-direction:column;justify-content:center;padding:6px 10px;text-align:center;line-height:1.15;min-width:64px;">
                <div style="font-size:11px;opacity:.85;">vor</div>
                <div style="font-size:20px;font-weight:800;">${age.num}</div>
                <div style="font-size:11px;opacity:.85;">${age.unit}</div>
              </div>
            </div>
          </div>`;
        }).join("");
        listEl.querySelectorAll("[data-um-outbox-id]").forEach(row => {
          row.addEventListener("click", () => {
            const it = outboxItems.find(x => x.id === row.getAttribute("data-um-outbox-id"));
            if (it) {
              selectedOutboxId = it.id;
              renderActiveList();
              renderOutboxDetail(it);
            }
          });
        });
        return;
      }

      const pool = activeFolder === "trash" ? trashTickets : mailTickets;
      const filtered = pool.filter(tk => {
        if (activeFolder.startsWith("status:")) {
          const want = activeFolder.slice("status:".length);
          if (effectiveStatusOf(tk) !== want) return false;
        } else if (activeFolder !== "alle" && activeFolder !== "trash") {
          if ((tk.category || "kunde") !== activeFolder) return false;
        }
        if (activeFilterChip === "unread" && !tk.unread) return false;
        if (activeFilterChip === "today") {
          const then = new Date(tk.date).getTime();
          if (!then || (Date.now() - then) > 86400e3) return false;
        }
        if (activeFilterChip === "week") {
          const then = new Date(tk.date).getTime();
          if (!then || (Date.now() - then) > 7 * 86400e3) return false;
        }
        if (!q) return true;
        return [tk.subject, tk.from, tk.snippet].filter(Boolean).join("\n").toLowerCase().includes(q);
      });
      updateChipUi(filtered.length);

      const trashBarHtml = activeFolder === "trash" && trashTickets.length > 0
        ? `<div id="umMailTrashBar" class="um-mail-trash-bar">
            <span>Papierkorb (${trashTickets.length} E-Mail${trashTickets.length === 1 ? "" : "s"})</span>
            <button type="button" id="umMailEmptyTrashBtn" class="um-mail-trash-empty-btn">Papierkorb endgültig leeren</button>
          </div>`
        : "";

      if (!filtered.length) {
        const noConn = !mailTickets.length && activeFolder !== "trash";
        listEl.innerHTML = trashBarHtml + (noConn
          ? `<div style="padding:18px;opacity:.8;line-height:1.5;"><strong>Keine E-Mails geladen.</strong><br>Klicke oben auf <strong>E-Mail-Tickets laden (Cloud)</strong> oder verknüpfe einmalig dein Konto über <strong>E-Mail-Konto verbinden (Cloud)</strong>.<br><small>Tipp: Links unter <strong>Wiedervorlagen</strong> siehst du alle automatischen Kundenservice-Mails.</small></div>`
          : `<p style="padding:14px;opacity:.75;">Keine E-Mails in diesem Reiter.</p>`);
      } else {
        listEl.innerHTML = trashBarHtml + filtered.map(tk => {
        const stKey = effectiveStatusOf(tk);
        const stInfo = STATUS_META[stKey];
        const isSel = tk.id === selectedMailId;
        const age = mailAge(tk.date);
        const trashBtnHtml = activeFolder === "trash"
          ? ""
          : `<button type="button" data-um-mail-trash="${esc(tk.id)}" title="In Papierkorb" style="background:none;border:none;cursor:pointer;font-size:16px;color:#fff;">🗑</button>`;
        return `<div data-um-mail-id="${esc(tk.id)}" style="padding:10px 150px 10px 12px;border-bottom:2px solid ${isSel ? "#dc2626" : "#9ca3af"};${isSel ? "border-top:2px solid #dc2626;background:#fef2f2;" : ""}cursor:pointer;position:relative;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <strong>${esc(tk.subject || "(kein Betreff)")}</strong>
            <span style="background:${stInfo.bg};color:#fff;padding:1px 7px;border-radius:99px;font-size:10px;font-weight:700;">${esc(stInfo.label)}</span>
            ${tk.unread ? `<span style="background:#dc2626;color:#fff;border-radius:99px;padding:1px 6px;font-size:10px;font-weight:700;">neu</span>` : ""}
          </div>
          <div style="opacity:.75;font-size:12.5px;margin-top:2px;">${esc(tk.from)}</div>
          <div style="opacity:.85;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(tk.snippet)}</div>
          <div style="position:absolute;right:0;top:0;bottom:0;display:flex;background:#111827;color:#fff;border-radius:12px 0 0 12px;overflow:hidden;">
            <div style="display:flex;flex-direction:column;justify-content:space-around;padding:6px 8px;border-right:1px solid rgba(255,255,255,.25);">
              <button type="button" data-um-mail-edit="${esc(tk.id)}" title="Antworten" style="background:none;border:none;cursor:pointer;font-size:16px;color:#fff;">✎</button>
              <button type="button" data-um-mail-info="${esc(tk.id)}" title="Info" style="background:none;border:none;cursor:pointer;font-size:16px;color:#fff;">ⓘ</button>
              ${trashBtnHtml}
            </div>
            <div data-um-mail-age="${esc(tk.date)}" style="display:flex;flex-direction:column;justify-content:center;padding:6px 10px;text-align:center;line-height:1.15;min-width:64px;">
              <div style="font-size:11px;opacity:.85;">vor</div>
              <div data-age-num style="font-size:20px;font-weight:800;">${age.num}</div>
              <div data-age-unit style="font-size:11px;opacity:.85;">${age.unit}</div>
            </div>
          </div>
        </div>`;
        }).join("");
      }

      document.getElementById("umMailEmptyTrashBtn")?.addEventListener("click", async e => {
        const count = trashTickets.length;
        if (!count || !window.confirm(`Alle ${count} E-Mail${count === 1 ? "" : "s"} im Papierkorb wirklich endgültig löschen?\nDieser Vorgang kann nicht rückgängig gemacht werden.`)) return;
        const btn = e.currentTarget;
        const prevText = btn.textContent;
        btn.disabled = true;
        btn.textContent = "Leere Papierkorb…";
        try {
          if (activeSource === "cloud") {
            await global.FKCloud.emptyCloudMailTrash(trashTickets.map(x => x.id));
          } else {
            const res = await fetch("http://localhost:8765/api/mail/trash/empty", { method: "POST" });
            const d = await res.json().catch(() => ({}));
            if (!res.ok || !d.ok) throw new Error(d.error || "Papierkorb konnte nicht geleert werden");
          }
          trashTickets = [];
          trashLoaded = true;
          closeDetailPane();
          renderActiveList();
          showToast("✓ Papierkorb vollständig geleert.");
        } catch (err) {
          btn.disabled = false;
          btn.textContent = prevText;
          alert("Papierkorb leeren fehlgeschlagen:\n" + ((err && err.message) || err));
        }
      });

      listEl.querySelectorAll("[data-um-mail-id]").forEach(row => {
        row.addEventListener("click", () => {
          const tk = pool.find(x => x.id === row.getAttribute("data-um-mail-id"));
          if (tk) openMailDetail(tk);
        });
      });
      listEl.querySelectorAll("[data-um-mail-edit]").forEach(btn => {
        btn.addEventListener("click", e => {
          e.stopPropagation();
          btn.closest("[data-um-mail-id]")?.click();
        });
      });
      listEl.querySelectorAll("[data-um-mail-info]").forEach(btn => {
        btn.addEventListener("click", e => {
          e.stopPropagation();
          const tk = pool.find(x => x.id === btn.getAttribute("data-um-mail-info"));
          if (!tk) return;
          selectedMailId = tk.id;
          renderActiveList();
          const detail = document.getElementById("umMailDetail");
          const addrStr = (tk.from.match(/<([^>]+)>/) || [null, tk.from])[1];
          const domain = (addrStr.split("@")[1] || "").toLowerCase();
          const privateDomains = ["gmail.com","gmx.de","gmx.net","web.de","t-online.de","vodafone.de","outlook.com","hotmail.com","yahoo.de","icloud.com"];
          const senderType = privateDomains.includes(domain) ? "Private E-Mail-Adresse" : `Unternehmen / Organisation (${domain})`;
          detail.innerHTML = `
            <h3 style="margin-top:0;">Info zur E-Mail</h3>
            <table style="width:100%;border-collapse:collapse;">
              ${[
                ["Absender", esc(tk.from)],
                ["E-Mail-Adresse", esc(addrStr)],
                ["Art", esc(senderType)],
                ["Betreff", esc(tk.subject || "(kein Betreff)")],
                ["Status", esc((STATUS_META[effectiveStatusOf(tk)] || STATUS_META.offen).label)],
                ["Quelle", activeSource === "cloud" ? "Cloud-Mail (Gmail API)" : "Lokales Backup"],
                ["Ordner", esc(tk.category || "kunde")],
                ["Erste Zeile", esc(tk.snippet)]
              ].map(([k, v]) => `<tr><td style="border:1px solid #d1d5db;padding:9px;font-weight:700;width:160px;">${k}</td><td style="border:1px solid #d1d5db;padding:9px;">${v}</td></tr>`).join("")}
            </table>`;
        });
      });
      listEl.querySelectorAll("[data-um-mail-trash]").forEach(btn => {
        btn.addEventListener("click", async e => {
          e.stopPropagation();
          const tk = pool.find(x => x.id === btn.getAttribute("data-um-mail-trash"));
          if (!tk || !window.confirm(`E-Mail „${tk.subject || "(kein Betreff)"}“ wirklich in den Papierkorb verschieben?`)) return;
          try {
            if (activeSource === "cloud") {
              const folderLabel = tk.folderLabel || (activeFolder === "trash" ? "TRASH" : "INBOX");
              await global.FKCloud.trashCloudMailTicket(tk.id, folderLabel);
            } else {
              const res = await fetch(`http://localhost:8765/api/mail/trash/${encodeURIComponent(tk.id)}`, { method: "POST" });
              const d = await res.json();
              if (!d.ok) throw new Error(d.error || "Löschen fehlgeschlagen");
            }
            mailTickets = mailTickets.filter(x => x.id !== tk.id);
            trashTickets = trashTickets.filter(x => x.id !== tk.id);
            if (selectedMailId === tk.id) closeDetailPane();
            renderActiveList();
            showToast("✓ E-Mail in den Papierkorb verschoben.");
          } catch (err) {
            alert("Löschen fehlgeschlagen: " + ((err && err.message) || err));
          }
        });
      });
    };

    const loadTicketsFromSource = async source => {
      if (loadingBusy) return;
      loadingBusy = true;
      activeSource = source;
      const listEl = document.getElementById("umMailList");
      if (listEl) listEl.innerHTML = `<p style="padding:14px;">Lade E-Mail-Tickets (${source === "cloud" ? "Cloud" : "Lokal-Backup"})…</p>`;
      try {
        if (source === "cloud") {
          const data = await global.FKCloud.loadCloudMailTickets("INBOX");
          mailTickets = Array.isArray(data.tickets) ? data.tickets : [];
          cloudCfg = await global.FKCloud.loadMailCloudConfig(false);
          refreshStatusUi();
        } else {
          const res = await fetch("http://localhost:8765/api/mail/tickets");
          const data = await res.json();
          if (!data.ok) throw new Error(data.error || "Fehler beim lokalen Laden");
          mailTickets = Array.isArray(data.tickets) ? data.tickets : [];
        }
        trashLoaded = false;
        renderActiveList();
      } catch (err) {
        mailTickets = [];
        if (listEl) {
          listEl.innerHTML = `<div style="padding:16px;color:#991b1b;line-height:1.5;">
            <strong>${source === "cloud" ? "Cloud-Abruf nicht aktiv:" : "Lokales Backup nicht erreichbar:"}</strong><br>
            ${esc((err && err.message) || err)}
            ${source === "cloud" && localStatus.reachable && localStatus.connected ? `<div style="margin-top:10px;"><button type="button" id="umMailFallbackLocalInline" class="bs-chip-btn">Als Backup lokal laden</button></div>` : ""}
          </div>`;
          document.getElementById("umMailFallbackLocalInline")?.addEventListener("click", () => loadTicketsFromSource("local"));
        }
      } finally {
        loadingBusy = false;
      }
    };

    document.getElementById("umMailLoadCloudBtn")?.addEventListener("click", () => loadTicketsFromSource("cloud"));
    document.getElementById("umMailLoadLocalBtn")?.addEventListener("click", () => loadTicketsFromSource("local"));
    document.getElementById("umMailOpenSystemMailsBtn")?.addEventListener("click", () => {
      if (ctx && typeof ctx.onNavigate === "function") ctx.onNavigate("nutzer-systemmails");
      else if (typeof global.selectPlatform === "function") global.selectPlatform("nutzer", "nutzer-systemmails");
    });
    document.getElementById("umMailQuickPromoteBtn")?.addEventListener("click", async () => {
      try {
        const res = await global.FKCloud.syncLocalMailServiceToCloud();
        cloudCfg = res.config;
        refreshStatusUi();
        showToast("✓ Gmail-Verbindung in der Cloud gesichert (geräteübergreifend nutzbar).");
        loadTicketsFromSource("cloud");
      } catch (err) {
        alert("Cloud-Übernahme fehlgeschlagen: " + ((err && err.message) || err));
      }
    });

    box.querySelectorAll("[data-um-mail-cat]").forEach(el => {
      el.addEventListener("click", async () => {
        activeFolder = el.getAttribute("data-um-mail-cat") || "kunde";
        closeDetailPane();
        if (activeFolder === "trash" && !trashLoaded) {
          const listEl = document.getElementById("umMailList");
          if (listEl) listEl.innerHTML = `<p style="padding:14px;">Lade Papierkorb…</p>`;
          try {
            if (activeSource === "cloud") {
              const d = await global.FKCloud.loadCloudMailTickets("TRASH");
              trashTickets = d.tickets || [];
            } else {
              const res = await fetch("http://localhost:8765/api/mail/tickets?label=TRASH");
              const d = await res.json();
              if (!d.ok) throw new Error(d.error || "Fehler");
              trashTickets = d.tickets || [];
            }
            trashLoaded = true;
          } catch (_) {
            trashTickets = [];
          }
        }
        renderActiveList();
      });
    });

    box.querySelectorAll("[data-um-mail-chip]").forEach(btn => {
      btn.addEventListener("click", () => {
        activeFilterChip = btn.getAttribute("data-um-mail-chip") || "all";
        renderActiveList();
      });
    });
    document.getElementById("umMailSearch")?.addEventListener("input", e => {
      searchQuery = e.target.value || "";
      renderActiveList();
    });
    document.getElementById("umMailSearchClear")?.addEventListener("click", () => {
      searchQuery = "";
      const inp = document.getElementById("umMailSearch");
      if (inp) { inp.value = ""; inp.focus(); }
      renderActiveList();
    });

    // Modal „Verbinden Sie einen E-Mail-Anbieter“ (Top 6 Logos + Top-100 Suche + i-Hilfe-Panel + Dark Mode)
    const epApi = global.FKEmailProviders || null;
    let selectedProviderId = "";
    let customProviderMode = false;
    let activeHelpField = "";
    let searchResultsOpen = false;

    const clearMissingState = () => {
      document.getElementById("umMailConnectModal")?.querySelectorAll(".um-mail-input.is-missing").forEach(el => {
        el.classList.remove("is-missing");
      });
    };

    const closeHelpPanel = () => {
      activeHelpField = "";
      const panel = document.getElementById("umMailHelpPanel");
      const stageEl = document.getElementById("umMailModalStage");
      if (panel) panel.style.display = "none";
      if (stageEl) stageEl.classList.remove("has-help");
      document.getElementById("umMailConnectWrap")?.querySelectorAll("[data-um-help-field]").forEach(btn => {
        btn.classList.remove("is-active");
      });
    };

    const setMailMsg = (text, kind) => {
      const el = document.getElementById("umMailMsg");
      if (!el) return;
      const t = String(text || "").trim();
      el.classList.remove("is-error", "is-ok", "is-info");
      el.innerHTML = "";
      if (!t) return;
      const cls = kind === "error" ? "is-error" : (kind === "ok" ? "is-ok" : "is-info");
      el.classList.add(cls);
      const txtEl = document.createElement("div");
      txtEl.textContent = t;
      el.appendChild(txtEl);
      if (kind === "error") {
        const matchedId = epApi && typeof epApi.matchErrorCodeId === "function" ? epApi.matchErrorCodeId(t) : "";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "um-mail-msg-help-btn";
        btn.textContent = matchedId ? "→ Lösung zu diesem Fehlercode anzeigen" : "→ Alle Fehlercodes & Lösungen öffnen";
        btn.addEventListener("click", () => renderHelpPanel("errorCodes", matchedId));
        el.appendChild(btn);
      }
      try { el.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch (_) {}
    };

    const closeConnect = () => {
      searchResultsOpen = false;
      setMailMsg("", "");
      closeHelpPanel();
      const wrap = document.getElementById("umMailConnectWrap");
      if (wrap) wrap.style.display = "none";
    };

    const getSelectedProvider = () => {
      if (customProviderMode || !epApi || !selectedProviderId) return null;
      return epApi.findById(selectedProviderId);
    };

    const placeCaretBeforeAt = addrEl => {
      if (!addrEl || addrEl.type === "password") return;
      const val = String(addrEl.value || "");
      const atIdx = val.indexOf("@");
      const pos = atIdx >= 0 ? atIdx : val.length;
      try { addrEl.setSelectionRange(pos, pos); } catch (_) {}
      if (typeof global.requestAnimationFrame === "function") {
        global.requestAnimationFrame(() => {
          if (document.activeElement === addrEl && addrEl.type !== "password") {
            try { addrEl.setSelectionRange(pos, pos); } catch (_) {}
          }
        });
      }
    };

    const applyDomainSuffixToInput = (domain, focusInput) => {
      const addrEl = document.getElementById("umMailAddr");
      if (!addrEl || !domain) return;
      const cur = String(addrEl.value || "").trim();
      const atIdx = cur.indexOf("@");
      const localPart = atIdx >= 0 ? cur.slice(0, atIdx).trim() : cur;
      const cleanLocal = localPart.replace(/\s+/g, "");
      addrEl.value = cleanLocal ? `${cleanLocal}@${domain}` : `@${domain}`;
      addrEl.classList.remove("is-missing");
      if (focusInput) {
        addrEl.focus();
        placeCaretBeforeAt(addrEl);
      }
    };

    const renderProviderGridAndResults = () => {
      const top6Grid = document.getElementById("umMailTop6Grid");
      const searchEl = document.getElementById("umMailProviderSearch");
      const resultsEl = document.getElementById("umMailProviderResults");
      const pickedExtraEl = document.getElementById("umMailPickedExtra");
      const customBtn = document.getElementById("umMailCustomProviderBtn");
      const stageEl = document.getElementById("umMailModalStage");
      const modalEl = document.getElementById("umMailConnectModal");
      const activeProv = getSelectedProvider();
      const pColor = (activeProv && activeProv.brandColor) || "#dc2626";
      if (stageEl) stageEl.style.setProperty("--prov-color", pColor);
      if (modalEl) modalEl.style.setProperty("--prov-color", pColor);
      if (customBtn) customBtn.classList.toggle("is-active", customProviderMode);

      if (top6Grid && epApi) {
        const top6 = epApi.getTop6();
        top6Grid.innerHTML = top6.map(p => {
          const sel = !customProviderMode && selectedProviderId === p.id;
          return `<button type="button" class="um-mail-provider-card${sel ? " is-selected" : ""}" data-um-prov-pick="${esc(p.id)}" style="--prov-color:${esc(p.brandColor)};">
            <span class="um-mail-selected-tag">Ausgewählt</span>
            <span class="um-mail-provider-logo">${epApi.renderLogoHtml(p, 38)}</span>
            <span class="um-mail-provider-meta">
              <div class="um-mail-provider-name">${esc(p.name)}</div>
              <div class="um-mail-provider-dom">@${esc(p.domain)}</div>
            </span>
          </button>`;
        }).join("");
      }

      if (pickedExtraEl && epApi) {
        if (activeProv && !activeProv.top6 && !customProviderMode) {
          pickedExtraEl.style.display = "flex";
          pickedExtraEl.style.setProperty("--prov-color", activeProv.brandColor || "#dc2626");
          pickedExtraEl.innerHTML = `
            <span style="flex:none;display:grid;place-items:center;">${epApi.renderLogoHtml(activeProv, 30)}</span>
            <span style="flex:1;min-width:0;">
              <div style="font-weight:800;font-size:0.9rem;line-height:1.2;">${esc(activeProv.name)}</div>
              <div style="font-size:11.5px;opacity:.76;">@${esc(activeProv.domain)} · Rang #${activeProv.rank} (${esc(activeProv.region)})</div>
            </span>
            <span class="um-mail-picked-extra-badge">Ausgewählt</span>
            <button type="button" class="um-mail-picked-extra-clear" data-um-clear-extra="1" title="Auswahl entfernen">×</button>`;
        } else {
          pickedExtraEl.style.display = "none";
          pickedExtraEl.innerHTML = "";
        }
      }

      if (resultsEl && epApi) {
        if (!searchResultsOpen) {
          resultsEl.style.display = "none";
          return;
        }
        const q = (searchEl?.value || "").trim();
        const matches = epApi.search(q);
        resultsEl.style.display = "block";
        if (!matches.length) {
          resultsEl.innerHTML = `<div style="padding:10px 12px;font-size:12.5px;opacity:.82;">
            Kein Anbieter unter „${esc(q)}“ in den Top 100 gefunden – nutze <strong>Eigene Domain / Manuell</strong> rechts daneben.
          </div>`;
          return;
        }
        resultsEl.innerHTML = matches.map(p => {
          const sel = !customProviderMode && selectedProviderId === p.id;
          return `<button type="button" class="um-mail-result-row${sel ? " is-selected" : ""}" data-um-prov-pick="${esc(p.id)}" style="--prov-color:${esc(p.brandColor)};">
            <span style="flex:none;display:grid;place-items:center;">${epApi.renderLogoHtml(p, 26)}</span>
            <span style="flex:1;min-width:0;">
              <span style="font-weight:700;">${esc(p.name)}</span>
              <span style="opacity:.7;font-size:12px;margin-left:6px;">@${esc(p.domain)}</span>
            </span>
            <span style="font-size:11px;opacity:.68;white-space:nowrap;">#${p.rank} · ${esc(p.region)}</span>
          </button>`;
        }).join("");
      }
    };

    const updateProviderDetailsUi = (opts) => {
      const o = opts || {};
      const addrEl = document.getElementById("umMailAddr");
      const chipsEl = document.getElementById("umMailDomainChips");
      const infoEl = document.getElementById("umMailProvider");
      const manualEl = document.getElementById("umMailManual");
      const pwWrapEl = document.getElementById("umMailPasswordWrap");
      const oauthBoxEl = document.getElementById("umMailGoogleOAuthBox");
      const imapEl = document.getElementById("umMailImap");
      const imapPortEl = document.getElementById("umMailImapPort");
      const smtpEl = document.getElementById("umMailSmtp");
      const smtpPortEl = document.getElementById("umMailSmtpPort");

      const addrVal = String(addrEl?.value || "").trim();
      const domain = addrVal.includes("@") ? addrVal.split("@").pop().trim().toLowerCase() : "";
      let prov = getSelectedProvider();
      if (!prov && domain && epApi && !customProviderMode) {
        prov = epApi.findByDomain(domain);
        if (prov) selectedProviderId = prov.id;
      }

      renderProviderGridAndResults();

      if (chipsEl) {
        if (prov && Array.isArray(prov.aliases) && prov.aliases.length > 1) {
          chipsEl.innerHTML = `<span style="font-size:11.5px;opacity:.75;align-self:center;margin-right:2px;">Domain-Endung:</span>` +
            prov.aliases.map(al => {
              const act = domain === al || (!domain && al === prov.domain);
              return `<button type="button" class="um-mail-domain-chip${act ? " is-active" : ""}" data-um-dom-chip="${esc(al)}" style="--prov-color:${esc(prov.brandColor)};">@${esc(al)}</button>`;
            }).join("");
        } else {
          chipsEl.innerHTML = "";
        }
      }

      if (prov) {
        const isGoogle = prov.authType === "oauth_google";
        if (o.syncServerInputs) {
          if (imapEl) imapEl.value = prov.imapHost || "";
          if (imapPortEl) imapPortEl.value = String(prov.imapPort || 993);
          if (smtpEl) smtpEl.value = prov.smtpHost || "";
          if (smtpPortEl) smtpPortEl.value = String(prov.smtpPort || 465);
        }
        if (manualEl) manualEl.style.display = isGoogle ? "none" : "block";
        if (pwWrapEl) pwWrapEl.style.display = isGoogle ? "none" : "block";
        if (oauthBoxEl) oauthBoxEl.style.display = isGoogle ? "block" : "none";
        if (infoEl) {
          infoEl.innerHTML = `<div class="um-mail-info-box" style="--prov-color:${esc(prov.brandColor)};">
            <div style="display:flex;align-items:center;gap:10px;">
              ${epApi ? epApi.renderLogoHtml(prov, 30) : ""}
              <div style="min-width:0;flex:1;">
                <div style="font-weight:800;font-size:0.95rem;">${esc(prov.name)} <span style="font-size:11.5px;font-weight:600;opacity:.72;">(#${prov.rank} · ${esc(prov.region)})</span></div>
                <div style="font-size:12px;opacity:.8;">
                  ${isGoogle
                    ? "Google Cloud-OAuth: Einmalig verknüpfen, danach geräteübergreifend nutzbar."
                    : `IMAP: ${esc(prov.imapHost)}:${prov.imapPort} · SMTP: ${esc(prov.smtpHost)}:${prov.smtpPort}`}
                </div>
              </div>
            </div>
            ${prov.hint ? `<div style="margin-top:8px;font-size:12.5px;opacity:.9;">${esc(prov.hint)}</div>` : ""}
          </div>`;
        }
      } else if (customProviderMode || domain) {
        if (manualEl) manualEl.style.display = "block";
        if (pwWrapEl) pwWrapEl.style.display = "block";
        if (oauthBoxEl) oauthBoxEl.style.display = "none";
        if (infoEl) {
          infoEl.innerHTML = `<div class="um-mail-info-box" style="--prov-color:#6b7280;">
            <strong>${domain ? `Eigener Server für @${esc(domain)}` : "Eigene Domain / Manueller IMAP- & SMTP-Server"}</strong>
            <div style="margin-top:4px;font-size:12.5px;opacity:.86;">
              Trage unten deine vollständige E-Mail-Adresse sowie Eingangsserver (IMAP) und Ausgangsserver (SMTP) deines Hosters ein.
            </div>
          </div>`;
        }
      } else {
        if (manualEl) manualEl.style.display = "none";
        if (pwWrapEl) pwWrapEl.style.display = "none";
        if (oauthBoxEl) oauthBoxEl.style.display = "none";
        if (infoEl) {
          infoEl.innerHTML = `<div class="um-mail-info-box" style="--prov-color:#9ca3af;">
            Wähle oben einen E-Mail-Anbieter aus den Top 6 oder über die Suche – die passende Endung (@gmail.com, @web.de, @icloud.com …) und Serverdaten werden automatisch eingetragen.
          </div>`;
        }
      }
      if (activeHelpField) {
        renderHelpPanel(activeHelpField);
      }
    };

    function renderHelpPanel(fieldKey, highlightErrId) {
      const panel = document.getElementById("umMailHelpPanel");
      const stageEl = document.getElementById("umMailModalStage");
      const eyebrowEl = document.getElementById("umMailHelpEyebrow");
      const titleEl = document.getElementById("umMailHelpTitle");
      const subEl = document.getElementById("umMailHelpSub");
      const bodyEl = document.getElementById("umMailHelpBody");
      if (!panel || !stageEl || !bodyEl) return;

      const addrVal = String(document.getElementById("umMailAddr")?.value || "").trim();
      const prov = getSelectedProvider() || (epApi ? epApi.findByDomain(addrVal) : null);
      const isGoogleProv = !!(prov && prov.authType === "oauth_google");
      const rawKey = String(fieldKey || "addr");
      const isErrorCodesView = rawKey === "errorCodes";
      const googleOnlyKeys = ["clientId", "clientSecret", "refreshToken"];
      const imapOnlyKeys = ["password", "imap", "imapPort", "smtp", "smtpPort"];
      let normalizedKey = rawKey;
      if (!isErrorCodesView) {
        if (isGoogleProv && imapOnlyKeys.includes(normalizedKey)) normalizedKey = "clientId";
        else if (!isGoogleProv && googleOnlyKeys.includes(normalizedKey)) normalizedKey = "password";
      }

      const allGuides = epApi && typeof epApi.getAllStep2Guides === "function"
        ? epApi.getAllStep2Guides(prov)
        : [];

      stageEl.classList.add("has-help");
      panel.style.display = "flex";
      if (prov && prov.brandColor) {
        stageEl.style.setProperty("--prov-color", prov.brandColor);
        panel.style.setProperty("--prov-color", prov.brandColor);
      }

      if (isErrorCodesView) {
        activeHelpField = "errorCodes";
        document.getElementById("umMailConnectWrap")?.querySelectorAll("[data-um-help-field]").forEach(btn => {
          btn.classList.toggle("is-active", btn.getAttribute("data-um-help-field") === "errorCodes");
        });
        if (eyebrowEl) eyebrowEl.textContent = "Klassische Fehlercodes & Abhilfe";
        if (titleEl) titleEl.textContent = "Häufige Fehlercodes & Lösungen";
        if (subEl) subEl.textContent = `${prov ? prov.name : "Alle Anbieter"} · Diagnose`;

        const codes = epApi && typeof epApi.getErrorCodes === "function" ? epApi.getErrorCodes(prov) : [];
        const provLinks = epApi && typeof epApi.getProviderLinks === "function" ? epApi.getProviderLinks(prov) : [];
        const findLink = slot => (slot && provLinks.find(l => l.slot === slot)) || null;
        const cardsHtml = codes.map(c => {
          const isHl = !!(highlightErrId && c.id === highlightErrId);
          const lnk = findLink(c.linkSlot);
          return `<div class="um-mail-err-card${isHl ? " is-highlighted" : ""}" data-um-err-id="${esc(c.id)}">
            <span class="um-mail-err-code">${esc(c.code)}</span>
            <div class="um-mail-err-title">${esc(c.title)}</div>
            <p class="um-mail-err-meaning">${esc(c.meaning)}</p>
            <ol class="um-mail-err-fixes">${(c.fixes || []).map(f => `<li>${esc(f)}</li>`).join("")}</ol>
            ${lnk ? `<div style="margin-top:7px;"><a class="um-mail-help-link${isHl ? " is-primary" : ""}" href="${esc(lnk.url)}" target="_blank" rel="noopener noreferrer">
              <span style="min-width:0;flex:1;"><span>${esc(lnk.label)}</span></span>
              <span aria-hidden="true" style="font-size:13px;font-weight:800;">↗</span>
            </a></div>` : ""}
          </div>`;
        }).join("");

        const indexHtml = `<div class="um-mail-help-section-lbl">Alle Bereiche in Schritt 2</div>
          <div class="um-mail-help-index">${allGuides.map(g => `
            <button type="button" class="um-mail-help-index-btn" data-um-help-jump="${esc(g.fieldKey)}">${esc(g.title)}</button>`).join("")}
            <button type="button" class="um-mail-help-index-btn is-active" data-um-help-jump="errorCodes">Fehlercodes</button>
          </div>`;

        bodyEl.innerHTML = `<div class="um-mail-help-badge">Schnellhilfe bei Verbindungsfehlern</div>
          <div class="um-mail-err-list">${cardsHtml}</div>${indexHtml}`;
        if (highlightErrId) {
          const targetCard = bodyEl.querySelector(`.um-mail-err-card[data-um-err-id="${highlightErrId}"]`);
          if (targetCard && typeof targetCard.scrollIntoView === "function") {
            targetCard.scrollIntoView({ behavior: "smooth", block: "nearest" });
          } else {
            bodyEl.scrollTop = 0;
          }
        } else {
          bodyEl.scrollTop = 0;
        }
        return;
      }

      const guide = epApi && typeof epApi.getFieldGuide === "function"
        ? epApi.getFieldGuide(prov, normalizedKey)
        : null;
      activeHelpField = (guide && guide.fieldKey) || normalizedKey;

      document.getElementById("umMailConnectWrap")?.querySelectorAll("[data-um-help-field]").forEach(btn => {
        btn.classList.toggle("is-active", btn.getAttribute("data-um-help-field") === activeHelpField);
      });

      if (eyebrowEl) eyebrowEl.textContent = "Erklärung, Fundort & Direktlink";
      if (titleEl) titleEl.textContent = (guide && guide.title) || "Feld-Hilfe";
      if (subEl) subEl.textContent = (guide && guide.subtitle) || (prov ? prov.name : "Anbieter");

      const badgeHtml = guide
        ? `<div class="um-mail-help-badge${guide.required === false ? " is-opt" : ""}">${guide.required === false ? "Optional bei Google-Browser-Login" : "Pflichtfeld in Schritt 2"}</div>`
        : "";
      const whatHtml = guide && guide.whatIs
        ? `<div class="um-mail-help-section-lbl" style="margin-top:4px;">Was ist das?</div>
           <div class="um-mail-help-what">${esc(guide.whatIs)}</div>`
        : "";
      const stepsHtml = guide && Array.isArray(guide.steps) && guide.steps.length
        ? `<div class="um-mail-help-section-lbl">Schritt für Schritt – Wo finde ich das?</div>
           <ol class="um-mail-help-steps">${guide.steps.map(s => `<li>${esc(s)}</li>`).join("")}</ol>`
        : "";
      const linksHtml = guide && Array.isArray(guide.links) && guide.links.length
        ? `<div class="um-mail-help-section-lbl">Direkte Verlinkung</div>
           <div class="um-mail-help-links">${guide.links.map(l => `
             <a class="um-mail-help-link${l.primary ? " is-primary" : ""}" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">
               <span style="min-width:0;flex:1;">
                 ${l.primary ? `<span class="um-mail-link-empf">Direktlink für dieses Feld</span><br>` : ""}
                 <span>${esc(l.label)}</span>
                 <span class="um-mail-help-link-host">${esc(l.host || l.url)}</span>
               </span>
               <span aria-hidden="true" style="font-size:14px;font-weight:800;">↗</span>
             </a>`).join("")}
           </div>`
        : `<div class="um-mail-help-section-lbl">Direkte Verlinkung</div>
           <p class="um-mail-help-sec">Bei einer eigenen Domain findest du die Server- und App-Passwort-Daten direkt im Kundenbereich deines Webhosters.</p>`;
      const secHtml = guide && guide.securityNote
        ? `<p class="um-mail-help-sec"><strong>Sichtschutz:</strong> ${esc(guide.securityNote)}</p>`
        : "";

      const indexHtml = allGuides.length
        ? `<div class="um-mail-help-section-lbl">Alle Bereiche in Schritt 2</div>
           <div class="um-mail-help-index">${allGuides.map(g => `
             <button type="button" class="um-mail-help-index-btn${g.fieldKey === activeHelpField ? " is-active" : ""}" data-um-help-jump="${esc(g.fieldKey)}">${esc(g.title)}</button>`).join("")}
             <button type="button" class="um-mail-help-index-btn" data-um-help-jump="errorCodes">Fehlercodes</button>
           </div>`
        : "";

      bodyEl.innerHTML = `${badgeHtml}${whatHtml}${stepsHtml}${linksHtml}${secHtml}${indexHtml}`;
      bodyEl.scrollTop = 0;
    }

    const selectProviderById = (id, domainOverride) => {
      if (!epApi) return;
      const prov = epApi.findById(id);
      if (!prov) return;
      customProviderMode = false;
      selectedProviderId = prov.id;
      searchResultsOpen = false;
      const searchEl = document.getElementById("umMailProviderSearch");
      const resultsEl = document.getElementById("umMailProviderResults");
      if (searchEl) searchEl.value = "";
      if (resultsEl) resultsEl.style.display = "none";
      const useDomain = domainOverride || prov.domain;
      const addrEl = document.getElementById("umMailAddr");
      if (addrEl) {
        const cur = String(addrEl.value || "").trim();
        const atIdx = cur.indexOf("@");
        const localPart = (atIdx >= 0 ? cur.slice(0, atIdx) : cur).replace(/\s+/g, "");
        addrEl.value = localPart ? `${localPart}@${useDomain}` : `@${useDomain}`;
        addrEl.classList.remove("is-missing");
      }
      updateProviderDetailsUi({ syncServerInputs: true });
      applyDomainSuffixToInput(useDomain, true);
    };

    const connectWrapEl = document.getElementById("umMailConnectWrap");
    connectWrapEl?.addEventListener("click", e => {
      const stageEl = document.getElementById("umMailModalStage");
      if (e.target === connectWrapEl || e.target === stageEl) { closeConnect(); return; }
      const pickBtn = e.target.closest("[data-um-prov-pick]");
      if (pickBtn) {
        selectProviderById(pickBtn.getAttribute("data-um-prov-pick"));
        return;
      }
      if (e.target.closest("[data-um-clear-extra]")) {
        selectedProviderId = "";
        customProviderMode = false;
        searchResultsOpen = false;
        const searchEl = document.getElementById("umMailProviderSearch");
        if (searchEl) searchEl.value = "";
        updateProviderDetailsUi({ syncServerInputs: false });
        return;
      }
      if (!e.target.closest("#umMailProviderSearch") && !e.target.closest("#umMailProviderResults") && searchResultsOpen) {
        searchResultsOpen = false;
        const resultsEl = document.getElementById("umMailProviderResults");
        if (resultsEl) resultsEl.style.display = "none";
      }
      const domChip = e.target.closest("[data-um-dom-chip]");
      if (domChip) {
        const d = domChip.getAttribute("data-um-dom-chip");
        applyDomainSuffixToInput(d, false);
        updateProviderDetailsUi({ syncServerInputs: false });
        applyDomainSuffixToInput(d, true);
        return;
      }
      const helpBtn = e.target.closest("[data-um-help-field]");
      if (helpBtn) {
        const fk = helpBtn.getAttribute("data-um-help-field") || "addr";
        if (activeHelpField === fk && document.getElementById("umMailHelpPanel")?.style.display !== "none") {
          closeHelpPanel();
        } else {
          renderHelpPanel(fk);
        }
        return;
      }
      const jumpBtn = e.target.closest("[data-um-help-jump]");
      if (jumpBtn) {
        renderHelpPanel(jumpBtn.getAttribute("data-um-help-jump") || "addr");
        return;
      }
      if (e.target.closest("#umMailHelpCloseBtn")) {
        closeHelpPanel();
        return;
      }
      const eyeBtn = e.target.closest("[data-toggle-pw]");
      if (eyeBtn) {
        const inp = document.getElementById(eyeBtn.getAttribute("data-toggle-pw"));
        if (inp) {
          const orig = inp.getAttribute("data-orig-type") || "text";
          const toHidden = inp.type !== "password";
          inp.type = toHidden ? "password" : orig;
          eyeBtn.innerHTML = eyeIconSvg(toHidden);
          eyeBtn.setAttribute("aria-pressed", toHidden ? "false" : "true");
        }
      }
    });

    connectWrapEl?.addEventListener("input", e => {
      const inp = e.target.closest(".um-mail-input");
      if (inp) inp.classList.remove("is-missing");
    });

    document.getElementById("umMailConnectCloseBtn")?.addEventListener("click", closeConnect);

    state.emailModalEscHandler = ev => {
      if (ev.key === "Escape") closeConnect();
    };
    document.addEventListener("keydown", state.emailModalEscHandler);

    document.getElementById("umMailProviderSearch")?.addEventListener("focus", () => {
      searchResultsOpen = true;
      renderProviderGridAndResults();
    });
    document.getElementById("umMailProviderSearch")?.addEventListener("input", () => {
      searchResultsOpen = true;
      renderProviderGridAndResults();
    });
    document.getElementById("umMailCustomProviderBtn")?.addEventListener("click", () => {
      customProviderMode = true;
      selectedProviderId = "";
      searchResultsOpen = false;
      const searchEl = document.getElementById("umMailProviderSearch");
      const resultsEl = document.getElementById("umMailProviderResults");
      if (searchEl) searchEl.value = "";
      if (resultsEl) resultsEl.style.display = "none";
      const addrEl = document.getElementById("umMailAddr");
      if (addrEl) {
        const cur = String(addrEl.value || "").trim();
        const atIdx = cur.indexOf("@");
        if (atIdx >= 0 && epApi && epApi.findByDomain(cur.slice(atIdx + 1))) {
          const localPart = cur.slice(0, atIdx).trim();
          addrEl.value = localPart ? `${localPart}@` : "";
        }
      }
      updateProviderDetailsUi({ syncServerInputs: false });
      addrEl?.focus();
    });

    const openConnectModal = async () => {
      const wrap = document.getElementById("umMailConnectWrap");
      if (!wrap) return;
      searchResultsOpen = false;
      closeHelpPanel();
      clearMissingState();
      wrap.style.display = "flex";
      const modalBody = document.getElementById("umMailConnectBody");
      if (modalBody) modalBody.scrollTop = 0;
      renderProviderGridAndResults();

      cloudCfg = global.FKCloud && global.FKCloud.loadMailCloudConfig ? await global.FKCloud.loadMailCloudConfig(true) : null;
      localStatus = global.FKCloud && global.FKCloud.checkLocalMailServiceStatus ? await global.FKCloud.checkLocalMailServiceStatus() : localStatus;
      refreshStatusUi();

      const addrEl = document.getElementById("umMailAddr");
      const cidEl = document.getElementById("umMailClientId");
      const imapEl = document.getElementById("umMailImap");
      const imapPortEl = document.getElementById("umMailImapPort");
      const smtpEl = document.getElementById("umMailSmtp");
      const smtpPortEl = document.getElementById("umMailSmtpPort");
      const searchEl = document.getElementById("umMailProviderSearch");
      setMailMsg("", "");
      if (searchEl) searchEl.value = "";

      const savedEmail = (cloudCfg && cloudCfg.email) || localStatus.email || "";
      if (addrEl && !addrEl.value && savedEmail) addrEl.value = savedEmail;
      if (cidEl && !cidEl.value) cidEl.value = (cloudCfg && cloudCfg.clientId) || localStatus.clientId || "";

      const savedProvId = (cloudCfg && (cloudCfg.providerId || cloudCfg.provider)) || "";
      const matchedProv = (epApi && savedProvId && epApi.findById(savedProvId)) || (epApi && epApi.findByDomain(addrEl?.value || ""));
      if (matchedProv) {
        customProviderMode = false;
        selectedProviderId = matchedProv.id;
      } else if (cloudCfg && cloudCfg.imapHost) {
        customProviderMode = true;
        selectedProviderId = "";
      } else {
        customProviderMode = false;
        selectedProviderId = "";
      }

      updateProviderDetailsUi({ syncServerInputs: !(cloudCfg && cloudCfg.imapHost) });
      if (cloudCfg && cloudCfg.imapHost) {
        if (imapEl) imapEl.value = cloudCfg.imapHost;
        if (imapPortEl && cloudCfg.imapPort) imapPortEl.value = String(cloudCfg.imapPort);
        if (smtpEl && cloudCfg.smtpHost) smtpEl.value = cloudCfg.smtpHost;
        if (smtpPortEl && cloudCfg.smtpPort) smtpPortEl.value = String(cloudCfg.smtpPort);
      }
    };

    document.getElementById("umMailConnectOpenBtn")?.addEventListener("click", () => openConnectModal());

    document.getElementById("umMailConnectLocalBtn")?.addEventListener("click", async () => {
      if (global.FKCloud && typeof global.FKCloud.checkLocalMailServiceStatus === "function") {
        localStatus = await global.FKCloud.checkLocalMailServiceStatus().catch(() => localStatus);
        refreshStatusUi();
      }
      if (desktopApi && !localStatus.reachable && typeof desktopApi.restartMailService === "function") {
        await desktopApi.restartMailService().catch(() => {});
        if (global.FKCloud && typeof global.FKCloud.checkLocalMailServiceStatus === "function") {
          localStatus = await global.FKCloud.checkLocalMailServiceStatus().catch(() => localStatus);
          refreshStatusUi();
        }
      }
      if (localStatus.reachable && localStatus.hasConfig) {
        const oauthUrl = "http://localhost:8765/oauth/google/start";
        if (desktopApi && typeof desktopApi.openExternal === "function") {
          desktopApi.openExternal(oauthUrl).catch(() => window.open(oauthUrl, "_blank"));
        } else {
          window.open(oauthUrl, "_blank");
        }
        showToast("Lokale Google-Anmeldung geöffnet – danach auf „In Cloud übernehmen“ klicken.");
        return;
      }
      await openConnectModal();
      setMailMsg(
        localStatus.reachable
          ? "Lokaler Backup-Dienst ist aktiv: Bitte oben E-Mail, Client-ID & Client-Secret eintragen und unten auf „Lokal verbinden (Backup)“ klicken."
          : (desktopApi
              ? "Der integrierte Hintergrund-Dienst antwortet noch nicht. Nutze „Dienst neu starten“ in der Leiste oder trage deine Zugangsdaten oben für die Cloud ein."
              : "Lokaler Backup-Dienst noch nicht gestartet: Starte einmalig den lokalen Assistenten im Projektordner – oder trage oben deine Zugangsdaten ein."),
        "info"
      );
    });

    const addr = document.getElementById("umMailAddr");
    addr?.addEventListener("focus", () => {
      if (String(addr.value || "").startsWith("@")) placeCaretBeforeAt(addr);
    });
    addr?.addEventListener("click", () => {
      if (String(addr.value || "").startsWith("@")) placeCaretBeforeAt(addr);
    });
    const syncProviderFromEmailInput = () => {
      const val = String(addr?.value || "").trim();
      const domain = val.includes("@") ? val.split("@").pop().trim().toLowerCase() : "";
      if (domain && epApi) {
        const hit = epApi.findByDomain(domain);
        if (hit) {
          if (customProviderMode || hit.id !== selectedProviderId) {
            customProviderMode = false;
            selectedProviderId = hit.id;
            clearMissingState();
            updateProviderDetailsUi({ syncServerInputs: true });
            return;
          }
        } else {
          const curProv = getSelectedProvider();
          const keepsCustomCompanyDomain = !!(curProv && (curProv.id === "googleworkspace" || curProv.id === "m365"));
          const isCompleteCustomDomain = /\.[a-z]{2,}$/i.test(domain) && !epApi.LIST.some(p => p.domain.startsWith(domain) || (p.aliases || []).some(a => a.startsWith(domain)));
          if (!keepsCustomCompanyDomain && isCompleteCustomDomain && (selectedProviderId || !customProviderMode)) {
            customProviderMode = true;
            selectedProviderId = "";
            clearMissingState();
            const imapEl = document.getElementById("umMailImap");
            const smtpEl = document.getElementById("umMailSmtp");
            if (curProv) {
              if (imapEl && (!imapEl.value || imapEl.value === curProv.imapHost)) imapEl.value = `imap.${domain}`;
              if (smtpEl && (!smtpEl.value || smtpEl.value === curProv.smtpHost)) smtpEl.value = `smtp.${domain}`;
            }
            updateProviderDetailsUi({ syncServerInputs: false });
            return;
          }
        }
      }
      updateProviderDetailsUi({ syncServerInputs: false });
    };
    addr?.addEventListener("input", syncProviderFromEmailInput);
    addr?.addEventListener("change", syncProviderFromEmailInput);

    const validateStep2Required = (isGoogle, opts) => {
      const o = opts || {};
      clearMissingState();
      const missing = [];
      const addrEl = document.getElementById("umMailAddr");
      const cidEl = document.getElementById("umMailClientId");
      const secEl = document.getElementById("umMailClientSecret");
      const rtEl = document.getElementById("umMailRefreshToken");
      const pwEl = document.getElementById("umMailPw");
      const imapEl = document.getElementById("umMailImap");
      const imapPortEl = document.getElementById("umMailImapPort");
      const smtpEl = document.getElementById("umMailSmtp");
      const smtpPortEl = document.getElementById("umMailSmtpPort");

      const emailVal = (addrEl?.value || "").trim();
      const cidVal = (cidEl?.value || "").trim();
      const secVal = (secEl?.value || "").trim();
      const rtVal = (rtEl?.value || "").trim();
      const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal);

      if (!validEmail && (!isGoogle || !rtVal)) {
        missing.push({ el: addrEl, key: "addr", label: "E-Mail-Adresse" });
      }
      if (isGoogle) {
        if (!cidVal && (!rtVal || o.requireClientPair)) {
          missing.push({ el: cidEl, key: "clientId", label: "Google Client-ID" });
        }
        if (!secVal && !rtVal) {
          missing.push({ el: secEl, key: "clientSecret", label: "Google Client-Secret" });
        }
      } else {
        const pwVal = (pwEl?.value || "").trim();
        const imapVal = (imapEl?.value || "").trim();
        const imapPortVal = Number((imapPortEl?.value || "").trim());
        const smtpVal = (smtpEl?.value || "").trim();
        const smtpPortVal = Number((smtpPortEl?.value || "").trim());
        if (!pwVal) missing.push({ el: pwEl, key: "password", label: "Passwort / App-Passwort" });
        if (!imapVal) missing.push({ el: imapEl, key: "imap", label: "Eingangsserver (IMAP)" });
        if (!Number.isFinite(imapPortVal) || imapPortVal < 1 || imapPortVal > 65535) {
          missing.push({ el: imapPortEl, key: "imapPort", label: "IMAP-Port" });
        }
        if (!smtpVal) missing.push({ el: smtpEl, key: "smtp", label: "Ausgangsserver (SMTP)" });
        if (!Number.isFinite(smtpPortVal) || smtpPortVal < 1 || smtpPortVal > 65535) {
          missing.push({ el: smtpPortEl, key: "smtpPort", label: "SMTP-Port" });
        }
      }

      if (missing.length) {
        missing.forEach(m => { if (m.el) m.el.classList.add("is-missing"); });
        const first = missing[0];
        if (first && first.el) {
          first.el.scrollIntoView({ behavior: "smooth", block: "center" });
          first.el.focus();
        }
        renderHelpPanel((first && first.key) || "addr");
        return { ok: false, labels: missing.map(m => m.label) };
      }
      return { ok: true };
    };

    let mailConnectBusy = false;
    document.getElementById("umMailCloudConnectBtn")?.addEventListener("click", async () => {
      if (mailConnectBusy) return;
      const connectBtn = document.getElementById("umMailCloudConnectBtn");
      const emailVal = (document.getElementById("umMailAddr")?.value || "").trim();
      const clientIdVal = (document.getElementById("umMailClientId")?.value || "").trim();
      const clientSecretVal = (document.getElementById("umMailClientSecret")?.value || "").trim();
      const refreshTokenVal = (document.getElementById("umMailRefreshToken")?.value || "").trim();
      const imapVal = (document.getElementById("umMailImap")?.value || "").trim();
      const imapPortVal = Number(document.getElementById("umMailImapPort")?.value || 993);
      const smtpVal = (document.getElementById("umMailSmtp")?.value || "").trim();
      const smtpPortVal = Number(document.getElementById("umMailSmtpPort")?.value || 465);

      const prov = getSelectedProvider() || (epApi ? epApi.findByDomain(emailVal) : null);
      const isGoogle = prov ? prov.authType === "oauth_google" : /(gmail\.com|googlemail\.com)$/i.test(emailVal);

      const check = validateStep2Required(isGoogle);
      if (!check.ok) {
        setMailMsg(`Bitte Pflichtfelder in Schritt 2 ausfüllen: ${check.labels.join(", ")}. Rechts im Hilfe-Bereich („i“) findest du die Links & Schritte.`, "error");
        return;
      }

      if (isGoogle) {
        mailConnectBusy = true;
        if (connectBtn) connectBtn.disabled = true;
        setMailMsg(
          refreshTokenVal
            ? "Prüfe Refresh-Token bei Google und speichere Cloud-Verbindung…"
            : "Öffne Google-Anmeldung und verknüpfe Cloud-Konto…",
          "info"
        );
        try {
          if (localStatus.reachable && clientIdVal) {
            await global.FKCloud.pushCredentialsToLocalMailService({ email: emailVal, clientId: clientIdVal, clientSecret: clientSecretVal });
          }
          if (refreshTokenVal) {
            cloudCfg = await global.FKCloud.verifyAndSaveGmailRefreshToken({
              email: emailVal,
              imapHost: imapVal || "imap.gmail.com",
              imapPort: imapPortVal || 993,
              smtpHost: smtpVal || "smtp.gmail.com",
              smtpPort: smtpPortVal || 465,
              clientId: clientIdVal,
              clientSecret: clientSecretVal,
              refreshToken: refreshTokenVal
            });
          } else {
            cloudCfg = await global.FKCloud.connectGmailDirectInBrowser({
              email: emailVal,
              clientId: clientIdVal,
              clientSecret: clientSecretVal
            });
          }
          refreshStatusUi();
          setMailMsg(`✓ Cloud-Konto ${cloudCfg.email || emailVal} dauerhaft verknüpft!`, "ok");
          showToast("✓ Cloud-E-Mail-Verbindung gespeichert.");
          setTimeout(() => { closeConnect(); loadTicketsFromSource("cloud"); }, 600);
        } catch (err) {
          setMailMsg(String((err && err.message) || err), "error");
        } finally {
          mailConnectBusy = false;
          if (connectBtn) connectBtn.disabled = false;
        }
        return;
      }

      if (!imapVal) {
        setMailMsg("Bitte einen Eingangsserver (IMAP) angeben oder oben einen Anbieter wählen.", "error");
        return;
      }
      const pwVal = (document.getElementById("umMailPw")?.value || "").trim();
      const provId = prov ? prov.id : "custom";
      const provName = prov ? prov.name : "Eigener IMAP-Server";
      mailConnectBusy = true;
      if (connectBtn) connectBtn.disabled = true;
      setMailMsg(`Prüfe IMAP/SMTP-Anmeldung für ${provName} über die Cloud-Funktion…`, "info");
      try {
        if (typeof global.FKCloud?.connectImapViaCloudFunction === "function") {
          cloudCfg = await global.FKCloud.connectImapViaCloudFunction({
            email: emailVal,
            password: pwVal,
            providerId: provId,
            providerName: provName,
            imapHost: imapVal,
            imapPort: imapPortVal || 993,
            smtpHost: smtpVal,
            smtpPort: smtpPortVal || 465
          });
          refreshStatusUi();
          setMailMsg(`✓ ${provName} (${cloudCfg.email || emailVal}) dauerhaft über die Cloud verknüpft!`, "ok");
          showToast(`✓ ${provName} über Cloud verbunden.`);
          setTimeout(() => { closeConnect(); loadTicketsFromSource("cloud"); }, 600);
        } else {
          throw Object.assign(new Error("CLOUD_BACKEND_NOT_DEPLOYED: Serverseitige Cloud-Mail-Funktion ist noch nicht bereit."), { code: "CLOUD_BACKEND_NOT_DEPLOYED" });
        }
      } catch (err) {
        const errText = String((err && err.message) || err || "");
        if (err && (err.code === "CLOUD_BACKEND_NOT_DEPLOYED" || /CLOUD_BACKEND_NOT_DEPLOYED/i.test(errText))) {
          try {
            cloudCfg = await global.FKCloud.saveMailCloudConfig({
              email: emailVal,
              provider: provId,
              providerId: provId,
              providerName: provName,
              authMode: "imap_smtp",
              imapHost: imapVal,
              imapPort: imapPortVal || 993,
              smtpHost: smtpVal,
              smtpPort: smtpPortVal || 465,
              connected: false,
              connectedAt: 0
            });
            refreshStatusUi();
          } catch (_) {}
          setMailMsg(`Serverdaten für ${provName} (${imapVal}:${imapPortVal || 993}) wurden strukturiert vorgemerkt, aber das serverseitige Cloud-Mail-Backend antwortet noch nicht (CLOUD_BACKEND_NOT_DEPLOYED). Rolle die Cloud-Funktion einmalig im Projekt aus, damit IMAP/SMTP ohne lokales Hilfsprogramm direkt im Browser läuft.`, "error");
        } else {
          setMailMsg(errText, "error");
        }
      } finally {
        mailConnectBusy = false;
        if (connectBtn) connectBtn.disabled = false;
      }
    });

    document.getElementById("umMailSyncLocalToCloudBtn")?.addEventListener("click", async () => {
      const emailVal = (document.getElementById("umMailAddr")?.value || "").trim();
      const clientIdVal = (document.getElementById("umMailClientId")?.value || "").trim();
      const clientSecretVal = (document.getElementById("umMailClientSecret")?.value || "").trim();
      setMailMsg("Übernehme lokale Verbindung in die Cloud…", "info");
      try {
        if (localStatus.reachable && (clientIdVal || clientSecretVal || emailVal)) {
          await global.FKCloud.pushCredentialsToLocalMailService({ email: emailVal, clientId: clientIdVal, clientSecret: clientSecretVal });
        }
        const res = await global.FKCloud.syncLocalMailServiceToCloud({
          email: emailVal,
          clientId: clientIdVal,
          clientSecret: clientSecretVal
        });
        cloudCfg = res.config;
        refreshStatusUi();
        setMailMsg(`✓ Verbindung (${cloudCfg.email || "Gmail"}) in die Cloud übernommen! Ab sofort geräteübergreifend nutzbar.`, "ok");
        showToast("✓ Cloud-Mail aktiv.");
        setTimeout(() => { closeConnect(); loadTicketsFromSource("cloud"); }, 600);
      } catch (err) {
        setMailMsg(String((err && err.message) || err), "error");
      }
    });

    document.getElementById("umMailTestBtn")?.addEventListener("click", async () => {
      const emailVal = (document.getElementById("umMailAddr")?.value || "").trim();
      const clientIdVal = (document.getElementById("umMailClientId")?.value || "").trim();
      const clientSecretVal = (document.getElementById("umMailClientSecret")?.value || "").trim();
      const imapVal = (document.getElementById("umMailImap")?.value || "").trim();
      const imapPortVal = Number(document.getElementById("umMailImapPort")?.value || 993);
      const prov = getSelectedProvider() || (epApi ? epApi.findByDomain(emailVal) : null);
      const isGoogle = !!(prov && prov.authType === "oauth_google");
      const check = validateStep2Required(isGoogle, { requireClientPair: isGoogle });
      if (!check.ok) {
        setMailMsg(`Bitte Pflichtfelder in Schritt 2 ausfüllen: ${check.labels.join(", ")}.`, "error");
        return;
      }
      if (isGoogle) {
        const saved = await global.FKCloud.pushCredentialsToLocalMailService({ email: emailVal, clientId: clientIdVal, clientSecret: clientSecretVal });
        if (!saved.ok) {
          setMailMsg("Der lokale Backup-Dienst ist derzeit nicht erreichbar. Für den Cloud-Betrieb bitte „In Cloud speichern & verbinden“ nutzen (oder das lokale Setup-Programm starten).", "error");
          return;
        }
        window.open("http://localhost:8765/oauth/google/start", "_blank");
        setMailMsg("Lokale Google-Anmeldung geöffnet. Danach einfach „Aus lokalem Dienst in Cloud übernehmen“ klicken.", "info");
        return;
      }
      const provLabel = prov ? prov.name : (imapVal || "IMAP");
      setMailMsg(`Zugangsdaten für ${provLabel} (${imapVal || (prov && prov.imapHost) || "IMAP"}:${imapPortVal}) vorgemerkt (Backup-Dienst).`, "ok");
    });

    document.getElementById("umMailCloudDisconnectBtn")?.addEventListener("click", async () => {
      if (!window.confirm("Cloud-E-Mail-Verbindung wirklich trennen?")) return;
      await global.FKCloud.clearMailCloudConfig();
      cloudCfg = await global.FKCloud.loadMailCloudConfig(true);
      refreshStatusUi();
      setMailMsg("Cloud-Verbindung getrennt.", "info");
    });

    // Native Windows Desktop-App Aktionen (Phase 1: Ordnerstruktur, Hintergrund-Dienst, Setup-Fenster)
    if (desktopApi) {
      document.getElementById("umMailOpenFolderMailBtn")?.addEventListener("click", async () => {
        if (typeof desktopApi.openFolder !== "function") return;
        const errMsg = await desktopApi.openFolder("mail").catch(e => String((e && e.message) || e));
        if (errMsg) showToast("Mail-Ordner konnte nicht geöffnet werden: " + errMsg, true);
      });
      document.getElementById("umMailOpenFolderAppBtn")?.addEventListener("click", async () => {
        if (typeof desktopApi.openFolder !== "function") return;
        const errMsg = await desktopApi.openFolder("app").catch(e => String((e && e.message) || e));
        if (errMsg) showToast("App-Ordner konnte nicht geöffnet werden: " + errMsg, true);
      });
      document.getElementById("umMailRestartBgBtn")?.addEventListener("click", async e => {
        if (typeof desktopApi.restartMailService !== "function") return;
        const btn = e.currentTarget;
        const prevTxt = btn.textContent;
        btn.disabled = true;
        btn.textContent = "Starte neu…";
        try {
          await desktopApi.restartMailService();
          if (global.FKCloud && typeof global.FKCloud.checkLocalMailServiceStatus === "function") {
            localStatus = await global.FKCloud.checkLocalMailServiceStatus().catch(() => localStatus);
          }
          refreshStatusUi();
          showToast(localStatus.reachable ? "✓ Hintergrund-Mail-Dienst läuft." : "Hintergrund-Mail-Dienst neu gestartet.");
        } catch (err) {
          showToast("Neustart fehlgeschlagen: " + String((err && err.message) || err), true);
        } finally {
          btn.disabled = false;
          btn.textContent = prevTxt;
        }
      });
      document.getElementById("umMailOpenCmdBtn")?.addEventListener("click", async () => {
        if (typeof desktopApi.openMailSetupCmd !== "function") return;
        const res = await desktopApi.openMailSetupCmd().catch(err => ({ ok: false, error: String((err && err.message) || err) }));
        if (res && res.ok === false) {
          showToast(res.error || "Setup-Fenster konnte nicht geöffnet werden.", true);
        } else {
          showToast("Setup-Fenster geöffnet.");
        }
      });
      if (typeof desktopApi.onStatusChanged === "function") {
        state.unsubDesktopMailStatus = desktopApi.onStatusChanged(async () => {
          if (!box.isConnected) return;
          if (global.FKCloud && typeof global.FKCloud.checkLocalMailServiceStatus === "function") {
            localStatus = await global.FKCloud.checkLocalMailServiceStatus().catch(() => localStatus);
          }
          refreshStatusUi();
        });
      }
    }

    // Live-Abos & Auto-Laden beim Öffnen des Reiters
    if (global.FKCloud) {
      if (typeof global.FKCloud.subscribeEmailOutbox === "function") {
        state.unsubEmailOutbox = global.FKCloud.subscribeEmailOutbox(list => {
          outboxItems = Array.isArray(list) ? list : [];
          if (!box.isConnected) return;
          updateMailCounts();
          if (activeFolder === "outbox") renderActiveList();
        });
      }
      if (typeof global.FKCloud.subscribeEmailTicketMeta === "function") {
        state.unsubEmailMeta = global.FKCloud.subscribeEmailTicketMeta(meta => {
          emailMetaMap = meta || {};
          if (!box.isConnected) return;
          updateMailCounts();
          if (activeFolder.startsWith("status:")) renderActiveList();
        });
      }
      Promise.all([
        typeof global.FKCloud.loadMailCloudConfig === "function" ? global.FKCloud.loadMailCloudConfig(true).catch(() => null) : Promise.resolve(null),
        typeof global.FKCloud.checkLocalMailServiceStatus === "function" ? global.FKCloud.checkLocalMailServiceStatus().catch(() => localStatus) : Promise.resolve(localStatus)
      ]).then(([cCfg, lSt]) => {
        if (!box.isConnected) return;
        cloudCfg = cCfg;
        localStatus = lSt || localStatus;
        refreshStatusUi();
        if (cloudCfg && cloudCfg.connected) {
          loadTicketsFromSource("cloud");
        } else if (localStatus.reachable && localStatus.connected) {
          loadTicketsFromSource("local");
        } else {
          renderActiveList();
        }
      });
    } else {
      renderActiveList();
    }

    state.emailAgeTimer = setInterval(() => {
      if (!box.isConnected) {
        clearInterval(state.emailAgeTimer);
        state.emailAgeTimer = null;
        if (typeof state.unsubDesktopMailStatus === "function") { try { state.unsubDesktopMailStatus(); } catch (_) {} state.unsubDesktopMailStatus = null; }
        if (state.emailModalEscHandler) { document.removeEventListener("keydown", state.emailModalEscHandler); state.emailModalEscHandler = null; }
        document.getElementById("umMailConnectWrap")?.remove();
        return;
      }
      box.querySelectorAll("[data-um-mail-age]").forEach(el => {
        const a = mailAge(el.getAttribute("data-um-mail-age"));
        const n = el.querySelector("[data-age-num]");
        const u = el.querySelector("[data-age-unit]");
        if (n) n.textContent = String(a.num);
        if (u) u.textContent = a.unit;
      });
    }, 30000);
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

  function hasChatManagementAccess(cu) {
    if (!cu) return false;
    const myId = String(cu.docId || cu.uid || "");
    const fresh = state.internals.find(x =>
      (myId && (String(x.docId || "") === myId || String(x.uid || "") === myId)) ||
      (cu.save_username && String(x.save_username || "").toLowerCase() === String(cu.save_username).toLowerCase())
    );
    const u = fresh || cu;
    if (u.isAdmin || u.role !== "staff") return true;
    const cats = Array.isArray(u.categories)
      ? u.categories.map(c => String(c || "").trim().toLowerCase())
      : [];
    const hasKsCat = cats.includes("kundenservice");
    if (u.permissions && typeof u.permissions.chat === "boolean") {
      return u.permissions.chat;
    }
    return hasKsCat;
  }

  function renderTickets(container, ctx, startTab) {
    state.activeView = "ticket";
    state.activeContainer = container;
    state.activeCtx = ctx || {};
    if (typeof state.unsubEmailOutbox === "function") { try { state.unsubEmailOutbox(); } catch (_) {} state.unsubEmailOutbox = null; }
    if (typeof state.unsubEmailMeta === "function") { try { state.unsubEmailMeta(); } catch (_) {} state.unsubEmailMeta = null; }
    if (typeof state.unsubDesktopMailStatus === "function") { try { state.unsubDesktopMailStatus(); } catch (_) {} state.unsubDesktopMailStatus = null; }
    if (state.emailAgeTimer) { clearInterval(state.emailAgeTimer); state.emailAgeTimer = null; }
    if (state.emailModalEscHandler) { document.removeEventListener("keydown", state.emailModalEscHandler); state.emailModalEscHandler = null; }
    document.getElementById("umMailConnectWrap")?.remove();
    const tabSubtitles = {
      email: "E-Mail-Tickets über Cloud (geräteübergreifend) oder lokales Backup sowie automatische Kundenservice-Chat-Kopien.",
      chat: "Alle Kundenservice-Tickets live nach Status (Offen, In Bearbeitung, Beantwortet, Erledigt) – jede erste Kundennachricht öffnet automatisch ein Ticket.",
      anruf: "Anrufbeantworter & eingegangene Sprachnachrichten."
    };
    container.innerHTML = `
      <div class="webseite-view um-view">
        <div class="ac-hero-head"><div>
          <h2 id="umTicketTitle">E-Mail-Management</h2>
          <p class="webseite-subtitle">${esc(tabSubtitles[startTab || "email"] || tabSubtitles.chat)}</p>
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
        if (tab === "email") renderEmailSetup(box, ctx);
        else if (tab === "anruf" && global.FKVoicemail && typeof global.FKVoicemail.renderVoicemailView === "function") global.FKVoicemail.renderVoicemailView(box, ctx);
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
      if (state.ticketCountdownTimer) { clearInterval(state.ticketCountdownTimer); state.ticketCountdownTimer = null; }
      if (typeof state.unsubTicketList === "function") { try { state.unsubTicketList(); } catch (_) {} state.unsubTicketList = null; }
      if (typeof state.unsubTicketDetail === "function") { try { state.unsubTicketDetail(); } catch (_) {} state.unsubTicketDetail = null; }

      if (!hasChatManagementAccess(ctx && ctx.currentUser)) {
        box.innerHTML = `
          <div style="border:1px solid #d1d5db;border-radius:12px;padding:48px 24px;text-align:center;min-height:420px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;">
            <div style="font-size:34px;">🔒</div>
            <h3 style="margin:0;color:#111827;">Ihnen fehlen die Berechtigungen, um diese Ansicht einzusehen.</h3>
            <p style="margin:0;max-width:460px;opacity:.78;font-size:14px;line-height:1.5;">
              Das <strong>Chat-Management</strong> steht Admins sowie Mitarbeitern mit der Kategorie <strong>Kundenservice</strong> bzw. der Berechtigung <strong>„Nutzer: Chat-Management“</strong> zur Verfügung.
            </p>
          </div>`;
        return;
      }

      const staffActorName = (() => {
        const cu = (ctx && ctx.currentUser) || {};
        const full = [cu.firstName, cu.lastName].filter(Boolean).join(" ").trim();
        return full || cu.view_username || cu.save_username || "Kundenservice";
      })();
      const staffActorLastName = (() => {
        const cu = (ctx && ctx.currentUser) || {};
        const explicitLast = String(cu.lastName || "").trim();
        if (explicitLast) return explicitLast;
        const cleanFull = String(staffActorName || "").trim();
        if (!cleanFull || cleanFull.toLowerCase() === "kundenservice") return "";
        const parts = cleanFull.split(/\s+/).filter(Boolean);
        return parts.length ? parts[parts.length - 1] : "";
      })();

      const STATUS_META = {
        offen: { label: "Offen", bg: "#dc2626", soft: "#fee2e2" },
        bearbeitung: { label: "In Bearbeitung", bg: "#d97706", soft: "#fef3c7" },
        beantwortet: { label: "Beantwortet", bg: "#2563eb", soft: "#dbeafe" },
        erledigt: { label: "Erledigt", bg: "#16a34a", soft: "#dcfce7" }
      };

      const EMPTY_DETAIL_HTML = '<p style="opacity:.75;">Ticket links auswählen. Neue Kundennachrichten öffnen automatisch ein Ticket im Reiter <strong>Offen</strong>.</p>';
      let activeFolder = "offen";
      let searchQuery = "";
      let allTickets = [];
      let selectedTicketKey = "";
      let selectedTicketStatus = "";
      let selectedTicketAssignedTo = "";
      let isDetailInfoView = false;
      const autoSweepAttemptAt = new Map();
      const loadedMsgsByTicketKey = new Map();
      const activeTypeFilters = new Set(); // "media", "voice", "pdf"
      const indexedStampByTicketKey = new Map();
      let indexRunToken = 0;
      let isIndexingMsgs = false;
      let activeDetailRefreshCb = null;
      let activeDetailMatchIdx = 0;

      // PDF-Ersteller Zustand (Unternehmensanschrift, Auswahl, täglicher Zeitplan, Archiv)
      const COMPANY_PROFILE_LS_KEY = "fk_webtool_company_profile_v1";
      const readLocalCompanyProfile = () => {
        const def = {
          companyName: "FitnessKind Studiomanagement",
          department: "Kundenservice",
          street: "",
          zipCode: "",
          city: "",
          country: "Deutschland",
          email: "",
          phone: "",
          footerNote: "DSGVO-konforme Ticket-Dokumentation"
        };
        try {
          const parsed = JSON.parse(localStorage.getItem(COMPANY_PROFILE_LS_KEY) || "null");
          if (parsed && typeof parsed === "object") return Object.assign({}, def, parsed);
        } catch (_) {}
        return def;
      };
      let companyProfile = readLocalCompanyProfile();
      let pdfSchedule = { enabled: false, runHour: 0, scope: "alle", lastRunDate: "", lastRunAt: 0, lastRunCount: 0 };
      let pdfArchives = [];
      const selectedPdfTicketKeys = new Set();
      let activePdfBlob = null;
      let activePdfPreviewUrl = "";
      let activePdfFileName = "";
      let activePdfMeta = null;
      let pdfGenerateBusy = false;
      let dailyScheduleCheckDone = false;
      let pdfPreviewZoom = "page-width";
      let pdfWorkspaceExpanded = false;
      const PDF_ZOOM_STEPS = [75, 100, 125, 150, 175, 200];
      const formatPdfZoomLabel = z => (z === "page-width" ? "Seitenbreite" : `${Number(z || 100)}%`);
      const buildPdfSrcWithZoom = (url, zoomVal) => {
        if (!url) return "";
        const zToken = zoomVal === "page-width" ? "page-width" : String(Number(zoomVal || 100));
        return `${url}#toolbar=1&navpanes=0&zoom=${zToken}`;
      };
      const stepPdfZoom = dir => {
        if (pdfPreviewZoom === "page-width") {
          pdfPreviewZoom = dir > 0 ? 125 : 75;
        } else {
          const cur = Number(pdfPreviewZoom || 100);
          const idx = PDF_ZOOM_STEPS.findIndex(s => s >= cur);
          const baseIdx = idx === -1 ? PDF_ZOOM_STEPS.length - 1 : idx;
          const nextIdx = Math.max(0, Math.min(PDF_ZOOM_STEPS.length - 1, baseIdx + dir));
          pdfPreviewZoom = PDF_ZOOM_STEPS[nextIdx];
        }
        return pdfPreviewZoom;
      };
      let selectedArchiveId = "";
      const reloadPdfFrameWithZoom = (frameId, customUrl) => {
        const oldFrame = document.getElementById(frameId);
        const targetUrl = customUrl || activePdfPreviewUrl;
        if (!oldFrame || !targetUrl) return;
        const freshFrame = oldFrame.cloneNode(false);
        freshFrame.src = buildPdfSrcWithZoom(targetUrl, pdfPreviewZoom);
        oldFrame.replaceWith(freshFrame);
      };
      const openEnlargedPdfPreviewModal = overrideOpts => {
        const opts = (overrideOpts && !overrideOpts.type && !(typeof Event !== "undefined" && overrideOpts instanceof Event)) ? overrideOpts : {};
        const modalUrl = opts.url || activePdfPreviewUrl;
        const modalFileName = opts.fileName || activePdfFileName || "Ticket-PDF Vorschau";
        const modalMeta = opts.meta !== undefined ? opts.meta : activePdfMeta;
        const modalBlob = opts.blob !== undefined ? opts.blob : activePdfBlob;
        const inlineFrameId = opts.frameIdToSync || "umPdfPreviewFrame";
        if (!modalUrl) {
          showToast("Bitte zuerst eine PDF erzeugen oder links ein Ticket auswählen.", true);
          return;
        }
        document.getElementById("umPdfEnlargedOverlay")?.remove();
        const overlay = document.createElement("div");
        overlay.id = "umPdfEnlargedOverlay";
        overlay.className = "ac-enlarged-overlay";
        overlay.innerHTML = `
          <div class="ac-enlarged-shell is-wide" role="dialog" aria-modal="true" aria-label="PDF-Vorschau Großansicht" style="max-width:96vw;width:1360px;">
            <div class="ac-enlarged-bar">
              <div class="ac-enlarged-title">
                <strong>📄 ${esc(modalFileName)}</strong>
                ${modalMeta && modalMeta.messageCount != null ? `<span style="font-size:11.5px;opacity:.75;margin-left:8px;">(${modalMeta.messageCount} Nachrichten)</span>` : ""}
              </div>
              <div class="um-pdf-zoom-group" aria-label="PDF-Zoom">
                <button type="button" class="bs-chip-btn" id="umPdfExpZoomOutBtn" title="Verkleinern" style="padding:4px 10px;font-weight:800;">−</button>
                <span class="um-pdf-zoom-pill" id="umPdfExpZoomLabel">${esc(formatPdfZoomLabel(pdfPreviewZoom))}</span>
                <button type="button" class="bs-chip-btn" id="umPdfExpZoomInBtn" title="Vergrößern" style="padding:4px 10px;font-weight:800;">+</button>
                <button type="button" class="ac-exp-tab${pdfPreviewZoom === 100 ? " active" : ""}" id="umPdfExp100Btn">100%</button>
                <button type="button" class="ac-exp-tab${pdfPreviewZoom === "page-width" ? " active" : ""}" id="umPdfExpFitBtn">Seitenbreite</button>
              </div>
              <div class="ac-enlarged-actions">
                <button type="button" class="bs-chip-btn" id="umPdfExpPrintBtn" style="padding:6px 11px;font-size:12px;">🖨 Drucken</button>
                <button type="button" class="bs-chip-btn" id="umPdfExpDownloadBtn" style="padding:6px 11px;font-size:12px;">⬇ Herunterladen</button>
                ${opts.hideArchiveBtn ? "" : `<button type="button" class="bs-chip-btn" id="umPdfExpArchiveBtn" style="padding:6px 11px;font-size:12px;" ${!modalBlob ? "disabled" : ""}>☁ Ins Archiv</button>`}
                <button type="button" class="wb-crop-close-x" id="umPdfExpCloseBtn" aria-label="Schließen">×</button>
              </div>
            </div>
            <div class="um-pdf-enlarged-stage">
              <iframe id="umPdfExpFrame" class="um-pdf-enlarged-frame" src="${esc(buildPdfSrcWithZoom(modalUrl, pdfPreviewZoom))}" title="PDF Großansicht"></iframe>
            </div>
          </div>`;
        document.body.appendChild(overlay);

        const syncExpZoomUi = () => {
          const lbl = document.getElementById("umPdfExpZoomLabel");
          if (lbl) lbl.textContent = formatPdfZoomLabel(pdfPreviewZoom);
          document.getElementById("umPdfExp100Btn")?.classList.toggle("active", pdfPreviewZoom === 100);
          document.getElementById("umPdfExpFitBtn")?.classList.toggle("active", pdfPreviewZoom === "page-width");
          reloadPdfFrameWithZoom("umPdfExpFrame", modalUrl);
          const inlineLbl = document.getElementById(inlineFrameId === "umArchPreviewFrame" ? "umArchInlineZoomLabel" : "umPdfInlineZoomLabel");
          if (inlineLbl) inlineLbl.textContent = formatPdfZoomLabel(pdfPreviewZoom);
          reloadPdfFrameWithZoom(inlineFrameId, modalUrl);
        };

        document.getElementById("umPdfExpZoomOutBtn")?.addEventListener("click", () => { stepPdfZoom(-1); syncExpZoomUi(); });
        document.getElementById("umPdfExpZoomInBtn")?.addEventListener("click", () => { stepPdfZoom(1); syncExpZoomUi(); });
        document.getElementById("umPdfExp100Btn")?.addEventListener("click", () => { pdfPreviewZoom = 100; syncExpZoomUi(); });
        document.getElementById("umPdfExpFitBtn")?.addEventListener("click", () => { pdfPreviewZoom = "page-width"; syncExpZoomUi(); });
        document.getElementById("umPdfExpPrintBtn")?.addEventListener("click", () => {
          const fr = document.getElementById("umPdfExpFrame");
          try {
            if (fr && fr.contentWindow) {
              fr.contentWindow.focus();
              fr.contentWindow.print();
              return;
            }
          } catch (_) {}
          window.open(modalUrl, "_blank", "noopener");
        });
        document.getElementById("umPdfExpDownloadBtn")?.addEventListener("click", () => {
          if (modalBlob) {
            triggerPdfBlobDownload(modalBlob, modalFileName);
          } else {
            const a = document.createElement("a");
            a.href = modalUrl;
            a.download = modalFileName;
            a.target = "_blank";
            a.rel = "noopener";
            document.body.appendChild(a);
            a.click();
            a.remove();
          }
        });
        document.getElementById("umPdfExpArchiveBtn")?.addEventListener("click", async () => {
          const btn = document.getElementById("umPdfExpArchiveBtn");
          if (!modalBlob || !global.FKCloud || typeof global.FKCloud.saveTicketPdfArchiveEntry !== "function") return;
          if (btn) { btn.disabled = true; btn.textContent = "Speichere…"; }
          try {
            const saved = await global.FKCloud.saveTicketPdfArchiveEntry(modalMeta || {
              type: "single",
              title: modalFileName || "Ticket-PDF",
              createdBy: staffActorName
            }, modalBlob);
            pdfArchives = [saved].concat(pdfArchives.filter(x => x.archiveId !== saved.archiveId));
            updateFolderHighlights();
            showToast("✓ Ticket-PDF im Compliance-Archiv gesichert.");
            if (activeFolder === "pdf") renderPdfCreatorWorkspace();
          } catch (err) {
            showToast("Archiv-Fehler: " + (err.message || err), true);
          } finally {
            if (btn) { btn.disabled = false; btn.textContent = "☁ Ins Archiv"; }
          }
        });

        const closeExp = () => {
          document.removeEventListener("keydown", onEsc);
          overlay.remove();
        };
        const onEsc = e => { if (e.key === "Escape") closeExp(); };
        document.addEventListener("keydown", onEsc);
        document.getElementById("umPdfExpCloseBtn")?.addEventListener("click", closeExp);
        overlay.addEventListener("click", ev => { if (ev.target === overlay) closeExp(); });
      };
      const setActivePdfPreviewUrl = blob => {
        if (activePdfPreviewUrl) {
          try { URL.revokeObjectURL(activePdfPreviewUrl); } catch (_) {}
          activePdfPreviewUrl = "";
        }
        activePdfBlob = blob || null;
        if (blob) {
          activePdfPreviewUrl = URL.createObjectURL(blob);
        }
      };

      const escapeRegExp = s => String(s || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const highlightEscapedHtml = (raw, rawQuery) => {
        const text = String(raw == null ? "" : raw);
        const cleanQ = String(rawQuery || "").trim();
        if (!cleanQ) return esc(text);
        const re = new RegExp(`(${escapeRegExp(cleanQ)})`, "gi");
        return text.split(re).map((part, idx) =>
          idx % 2 === 1
            ? `<mark style="background:#fde047;color:#111827;border-radius:3px;padding:0 2px;font-weight:700;">${esc(part)}</mark>`
            : esc(part)
        ).join("");
      };
      const buildMatchSnippet = (rawText, qLower) => {
        const s = String(rawText || "").replace(/\s+/g, " ").trim();
        const idx = s.toLowerCase().indexOf(qLower);
        if (idx < 0) return s.slice(0, 90);
        const start = Math.max(0, idx - 24);
        const end = Math.min(s.length, idx + qLower.length + 52);
        return (start > 0 ? "…" : "") + s.slice(start, end) + (end < s.length ? "…" : "");
      };
      const classifyMessageAttachments = m => {
        const urls = Array.isArray(m && m.mediaUrls) ? m.mediaUrls : [];
        const mime = String((m && m.mediaMime) || "").toLowerCase();
        const isAudioUrl = u => /\.(m4a|mp3|ogg|wav|aac|opus)(\?|$)/i.test(u) || /voice_/i.test(u);
        const isPdfUrl = u => mime === "application/pdf" || /\.pdf(\?|$)/i.test(u);
        const hasPdf = urls.some(u => isPdfUrl(String(u || "")));
        const hasVoice = !!(m && m.audioUrl && String(m.audioUrl).trim()) ||
          mime.startsWith("audio/") ||
          urls.some(u => isAudioUrl(String(u || "")));
        const hasMedia = urls.some(u => {
          const su = String(u || "");
          return su && !isPdfUrl(su) && !(mime.startsWith("audio/") || isAudioUrl(su));
        });
        return { hasMedia, hasVoice, hasPdf };
      };
      const getTicketSearchStats = (tk, qLower) => {
        const key = tk.ticketId ? ("tk:" + tk.ticketId) : ("chat:" + tk.chatId);
        const msgs = loadedMsgsByTicketKey.get(key) || null;
        let mediaCount = 0, voiceCount = 0, pdfCount = 0;
        const matchingMsgs = [];
        if (Array.isArray(msgs)) {
          msgs.forEach(m => {
            const cls = classifyMessageAttachments(m);
            if (cls.hasMedia) mediaCount++;
            if (cls.hasVoice) voiceCount++;
            if (cls.hasPdf) pdfCount++;
            if (qLower) {
              const hay = [m.text, m.staffName, m.sender, m.replyToText].filter(Boolean).join("\n").toLowerCase();
              if (hay.includes(qLower)) matchingMsgs.push(m);
            }
          });
        } else {
          const lt = String(tk.lastMessageText || "");
          if (/^[\u{1F4F7}\u{1F3A5}]/u.test(lt) || /\b(foto|bild|video)\b/i.test(lt)) mediaCount = 1;
          if (/^🎤/u.test(lt) || /sprachnachricht/i.test(lt)) voiceCount = 1;
          if (/^📄/u.test(lt) || /\.pdf\b|\bpdf\b/i.test(lt)) pdfCount = 1;
        }
        return {
          indexed: Array.isArray(msgs),
          mediaCount,
          voiceCount,
          pdfCount,
          hasMedia: mediaCount > 0,
          hasVoice: voiceCount > 0,
          hasPdf: pdfCount > 0,
          matchingMsgs
        };
      };
      const ticketMatchesFilters = (tk, qLower) => {
        const stStats = getTicketSearchStats(tk, qLower);
        if (activeTypeFilters.size > 0) {
          const matchesType =
            (activeTypeFilters.has("media") && stStats.hasMedia) ||
            (activeTypeFilters.has("voice") && stStats.hasVoice) ||
            (activeTypeFilters.has("pdf") && stStats.hasPdf);
          if (!matchesType) return false;
        }
        if (!qLower) return true;
        const cust = state.customers.find(c => (c.docId || c.uid) === tk.uid);
        const displayName = cust ? getFullName(cust) : (tk.userName || "");
        if (
          displayName.toLowerCase().includes(qLower) ||
          String(tk.ticketNumber || "").toLowerCase().includes(qLower) ||
          String(tk.assignedTo || "").toLowerCase().includes(qLower) ||
          String(tk.subject || "").toLowerCase().includes(qLower) ||
          String(tk.lastMessageText || "").toLowerCase().includes(qLower)
        ) {
          return true;
        }
        return stStats.matchingMsgs.length > 0;
      };

      const countdownFor = (tk, nowMs) => {
        if (global.FKCloud && typeof global.FKCloud.getTicketCountdownInfo === "function") {
          return global.FKCloud.getTicketCountdownInfo(tk, nowMs);
        }
        return null;
      };

      const sweepExpiredTickets = () => {
        if (!global.FKCloud || typeof global.FKCloud.autoCloseExpiredSupportTicket !== "function") return;
        const nowMs = Date.now();
        allTickets.forEach(tk => {
          const cd = countdownFor(tk, nowMs);
          if (!cd || !cd.isOpenReal || !cd.isExpired) return;
          const lastTry = autoSweepAttemptAt.get(tk.ticketId) || 0;
          if (nowMs - lastTry < 30000) return;
          autoSweepAttemptAt.set(tk.ticketId, nowMs);
          global.FKCloud.autoCloseExpiredSupportTicket(tk);
        });
      };

      box.innerHTML = `<div style="display:grid;grid-template-columns:210px 1fr 1.25fr;gap:0;border:1px solid #d1d5db;border-radius:12px;overflow:hidden;min-height:580px;">
        <div style="border-right:1px solid #d1d5db;padding:12px;">
          <div style="font-weight:700;margin-bottom:4px;">Ticket-Reiter</div>
          <div class="um-ticket-divider"></div>
          <div data-um-chat-cat="offen" style="padding:9px 10px;border-radius:8px;cursor:pointer;background:#fee2e2;font-weight:700;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>Offen</span><span data-um-cat-count="offen" style="background:#dc2626;color:#fff;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div data-um-chat-cat="bearbeitung" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>In Bearbeitung</span><span data-um-cat-count="bearbeitung" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div data-um-chat-cat="beantwortet" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>Beantwortet</span><span data-um-cat-count="beantwortet" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div data-um-chat-cat="erledigt" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>Erledigt</span><span data-um-cat-count="erledigt" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div class="um-ticket-divider"></div>
          <div data-um-chat-cat="alle" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>Alle Tickets</span><span data-um-cat-count="alle" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div data-um-chat-cat="pdf" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>PDF-Ersteller</span><span data-um-cat-count="pdf" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
          <div data-um-chat-cat="archiv" style="padding:9px 10px;border-radius:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><span>Archiv</span><span data-um-cat-count="archiv" style="background:#e5e7eb;color:#111;border-radius:99px;padding:1px 7px;font-size:11px;">0</span></div>
        </div>
        <div style="border-right:1px solid #d1d5db;display:flex;flex-direction:column;min-height:0;max-height:700px;">
          <div style="padding:8px 10px;border-bottom:1px solid #e5e7eb;display:flex;flex-direction:column;gap:6px;">
            <div style="position:relative;display:flex;align-items:center;">
              <input type="text" id="umTicketSearch" placeholder="Ticket-Nr., Kunde oder Nachricht (z. B. Hallo)…" style="width:100%;padding:7px 28px 7px 10px;border:1px solid #d1d5db;border-radius:8px;font-size:13px;box-sizing:border-box;">
              <button type="button" id="umTicketSearchClear" title="Suche leeren" style="display:none;position:absolute;right:6px;background:none;border:none;font-size:14px;cursor:pointer;color:#6b7280;padding:2px 4px;">✕</button>
            </div>
            <div id="umTicketTypeFilters" style="display:flex;flex-wrap:wrap;gap:5px;align-items:center;">
              <button type="button" data-um-tk-filter="all" style="padding:3px 9px;border-radius:999px;font-size:11px;font-weight:700;cursor:pointer;border:1px solid #dc2626;background:#fee2e2;color:#991b1b;">Alle</button>
              <button type="button" data-um-tk-filter="media" style="padding:3px 9px;border-radius:999px;font-size:11px;font-weight:600;cursor:pointer;border:1px solid #d1d5db;background:#fff;color:#374151;">Medien</button>
              <button type="button" data-um-tk-filter="voice" style="padding:3px 9px;border-radius:999px;font-size:11px;font-weight:600;cursor:pointer;border:1px solid #d1d5db;background:#fff;color:#374151;">Sprache</button>
              <button type="button" data-um-tk-filter="pdf" style="padding:3px 9px;border-radius:999px;font-size:11px;font-weight:600;cursor:pointer;border:1px solid #d1d5db;background:#fff;color:#374151;">PDF</button>
            </div>
            <div id="umTicketFilterStatus" style="display:none;font-size:11px;color:#4b5563;justify-content:space-between;align-items:center;gap:6px;"></div>
          </div>
          <div id="umChatList" style="flex:1 1 auto;overflow-y:auto;">
            <p style="padding:12px;opacity:.75;">Lade Kundenservice-Tickets…</p>
          </div>
        </div>
        <div id="umChatDetail" style="padding:16px;display:flex;flex-direction:column;overflow:hidden;height:calc(100dvh - 300px);max-height:calc(100dvh - 300px);min-height:0;">
          ${EMPTY_DETAIL_HTML}
        </div>
      </div>`;

      const ticketKeyOf = tk => tk.ticketId ? ("tk:" + tk.ticketId) : ("chat:" + tk.chatId);
      const ticketStampOf = tk => `${Math.max(tk.lastMessageTimestamp || 0, tk.updatedAt || 0)}:${Number(tk.messageCount || 0)}`;

      const updateFilterChipUi = visibleCount => {
        const clr = document.getElementById("umTicketSearchClear");
        if (clr) clr.style.display = searchQuery.length > 0 ? "block" : "none";
        box.querySelectorAll("[data-um-tk-filter]").forEach(btn => {
          const key = btn.getAttribute("data-um-tk-filter");
          const active = key === "all" ? activeTypeFilters.size === 0 : activeTypeFilters.has(key);
          btn.style.borderColor = active ? "#dc2626" : "#d1d5db";
          btn.style.background = active ? "#fee2e2" : "#fff";
          btn.style.color = active ? "#991b1b" : "#374151";
          btn.style.fontWeight = active ? "700" : "600";
        });
        const statusEl = document.getElementById("umTicketFilterStatus");
        if (!statusEl) return;
        const hasAnyFilter = !!searchQuery.trim() || activeTypeFilters.size > 0;
        if (!hasAnyFilter && !isIndexingMsgs) {
          statusEl.style.display = "none";
          return;
        }
        statusEl.style.display = "flex";
        const msgPart = isIndexingMsgs
          ? "Durchsuche Chat-Verläufe…"
          : `${typeof visibleCount === "number" ? visibleCount : 0} Treffer`;
        statusEl.innerHTML = `<span>${esc(msgPart)}</span>${hasAnyFilter ? `<button type="button" id="umTicketResetFilters" style="background:none;border:none;color:#dc2626;cursor:pointer;font-size:11px;font-weight:700;padding:0;">Filter zurücksetzen</button>` : ""}`;
        document.getElementById("umTicketResetFilters")?.addEventListener("click", () => {
          searchQuery = "";
          const inp = document.getElementById("umTicketSearch");
          if (inp) inp.value = "";
          activeTypeFilters.clear();
          renderFilteredTicketList();
          if (typeof activeDetailRefreshCb === "function") activeDetailRefreshCb();
        });
      };

      const ensureTicketMessagesIndexed = async priorityFolder => {
        if (!global.FKCloud || typeof global.FKCloud.fetchTicketMessagesSnapshot !== "function") return;
        const token = ++indexRunToken;
        const pending = allTickets
          .filter(tk => indexedStampByTicketKey.get(ticketKeyOf(tk)) !== ticketStampOf(tk))
          .sort((a, b) => {
            const pa = (priorityFolder && priorityFolder !== "alle" && a.status === priorityFolder) ? 0 : 1;
            const pb = (priorityFolder && priorityFolder !== "alle" && b.status === priorityFolder) ? 0 : 1;
            return pa - pb;
          });
        if (!pending.length) {
          isIndexingMsgs = false;
          return;
        }
        isIndexingMsgs = true;
        updateFilterChipUi();
        const BATCH = 6;
        for (let i = 0; i < pending.length; i += BATCH) {
          if (token !== indexRunToken || !box.isConnected || state.activeView !== "ticket") return;
          const slice = pending.slice(i, i + BATCH);
          await Promise.all(slice.map(async tk => {
            const key = ticketKeyOf(tk);
            const stamp = ticketStampOf(tk);
            const msgs = await global.FKCloud.fetchTicketMessagesSnapshot(tk).catch(() => []);
            if (token !== indexRunToken) return;
            loadedMsgsByTicketKey.set(key, Array.isArray(msgs) ? msgs : []);
            indexedStampByTicketKey.set(key, stamp);
          }));
          if (token !== indexRunToken || !box.isConnected || state.activeView !== "ticket") return;
          if (searchQuery.trim() || activeTypeFilters.size > 0 || i + BATCH >= pending.length) {
            renderFilteredTicketList();
          }
        }
        isIndexingMsgs = false;
        if (box.isConnected && state.activeView === "ticket") {
          renderFilteredTicketList();
        }
      };

      const triggerPdfBlobDownload = (blob, fileName) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName || "Ticket_Archiv.pdf";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => { try { URL.revokeObjectURL(url); } catch (_) {} }, 5000);
      };

      const fetchTicketBundleForPdf = async tk => {
        const key = ticketKeyOf(tk);
        let msgs = loadedMsgsByTicketKey.get(key);
        if (!Array.isArray(msgs) && global.FKCloud && typeof global.FKCloud.fetchTicketMessagesSnapshot === "function") {
          msgs = await global.FKCloud.fetchTicketMessagesSnapshot(tk).catch(() => []);
          loadedMsgsByTicketKey.set(key, Array.isArray(msgs) ? msgs : []);
        }
        const cust = state.customers.find(c => (c.docId || c.uid) === tk.uid || c.uid === tk.uid) || null;
        return { ticket: tk, customer: cust, messages: Array.isArray(msgs) ? msgs : [] };
      };

      const generatePdfForTickets = async (tickets, optsMeta) => {
        if (!global.FKCloud || typeof global.FKCloud.generateTicketArchivePdfBlob !== "function") {
          showToast("PDF-Generator nicht geladen.", true);
          return null;
        }
        const arr = (Array.isArray(tickets) ? tickets : []).filter(Boolean);
        if (!arr.length) {
          showToast("Bitte mindestens ein Ticket auswählen.", true);
          return null;
        }
        pdfGenerateBusy = true;
        if (activeFolder === "pdf") renderPdfCreatorWorkspace();
        else if (activeFolder === "archiv") renderArchiveWorkspace();
        try {
          const entries = await Promise.all(arr.map(tk => fetchTicketBundleForPdf(tk)));
          const nowMs = Date.now();
          const dStr = new Date(nowMs).toISOString().slice(0, 10);
          const docRef = (optsMeta && optsMeta.documentRef) || (arr.length === 1
            ? ("TK-" + String(arr[0].ticketNumber || "Chat").replace(/[^A-Za-z0-9_-]/g, ""))
            : ("TK-SAMMEL-" + dStr + "-" + arr.length));
          const blob = global.FKCloud.generateTicketArchivePdfBlob(entries, {
            company: companyProfile,
            generatedBy: staffActorName,
            modeLabel: (optsMeta && optsMeta.modeLabel) || (arr.length === 1 ? "Einzel-Ticket" : "Sammel-Zusammenfassung"),
            documentRef: docRef,
            generatedAt: nowMs
          });
          activePdfFileName = arr.length === 1
            ? `Ticket_${String(arr[0].ticketNumber || "Chat").replace(/[^A-Za-z0-9_-]/g, "_")}.pdf`
            : `Tickets_Zusammenfassung_${dStr}_${arr.length}Stk.pdf`;
          const totalMsgCount = entries.reduce((acc, e) => acc + (Array.isArray(e.messages) ? e.messages.length : 0), 0);
          activePdfMeta = {
            type: (optsMeta && optsMeta.type) || (arr.length === 1 ? "single" : "batch"),
            title: arr.length === 1
              ? `Ticket #${arr[0].ticketNumber || "Chat"} (${entries[0].customer ? getFullName(entries[0].customer) : (arr[0].userName || "Kunde")})`
              : `Sammel-PDF (${arr.length} Tickets)`,
            ticketIds: arr.map(t => String(t.ticketId || t.chatId || t.uid || "")),
            ticketNumbers: arr.map(t => String(t.ticketNumber || "Chat")),
            customerNames: entries.map(e => e.customer ? getFullName(e.customer) : ((e.ticket && e.ticket.userName) || "Kunde")),
            messageCount: totalMsgCount,
            createdAt: nowMs,
            createdBy: staffActorName,
            companySnapshot: Object.assign({}, companyProfile)
          };
          setActivePdfPreviewUrl(blob);
          return blob;
        } finally {
          pdfGenerateBusy = false;
          if (activeFolder === "pdf") renderPdfCreatorWorkspace();
          else if (activeFolder === "archiv") renderArchiveWorkspace();
        }
      };

      const maybeRunDailyTicketPdfSchedule = async () => {
        if (dailyScheduleCheckDone) return;
        if (!pdfSchedule.enabled || !allTickets.length) return;
        if (!global.FKCloud || typeof global.FKCloud.generateTicketArchivePdfBlob !== "function") return;
        const now = new Date();
        const pad = n => String(n).padStart(2, "0");
        const todayKey = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
        if (pdfSchedule.lastRunDate === todayKey) { dailyScheduleCheckDone = true; return; }
        if (now.getHours() < Number(pdfSchedule.runHour || 0)) return;
        dailyScheduleCheckDone = true;

        const targetTickets = allTickets.filter(tk => {
          if (pdfSchedule.scope === "erledigt") return tk.status === "erledigt";
          if (pdfSchedule.scope === "dsgvo") return !!(tk.dsgvoRetention || isLocalDsgvoText(tk.lastMessageText));
          return true;
        });
        if (!targetTickets.length) return;

        try {
          const entries = await Promise.all(targetTickets.map(tk => fetchTicketBundleForPdf(tk)));
          const nowMs = Date.now();
          const blob = global.FKCloud.generateTicketArchivePdfBlob(entries, {
            company: companyProfile,
            generatedBy: `Auto-Zeitplan (${pad(Number(pdfSchedule.runHour || 0))}:00 Uhr)`,
            modeLabel: `Tägliche Zusammenfassung (${pdfSchedule.scope})`,
            documentRef: `TK-DAILY-${todayKey}`,
            generatedAt: nowMs
          });
          const msgSum = entries.reduce((acc, e) => acc + (Array.isArray(e.messages) ? e.messages.length : 0), 0);
          if (typeof global.FKCloud.saveTicketPdfArchiveEntry === "function") {
            const savedArch = await global.FKCloud.saveTicketPdfArchiveEntry({
              type: "daily_auto",
              title: `Tages-Zusammenfassung ${todayKey} (${entries.length} Tickets)`,
              dateKey: todayKey,
              createdAt: nowMs,
              createdBy: `Auto-Zeitplan (${staffActorName})`,
              ticketIds: targetTickets.map(t => String(t.ticketId || t.chatId || t.uid || "")),
              ticketNumbers: targetTickets.map(t => String(t.ticketNumber || "Chat")),
              customerNames: entries.map(e => e.customer ? getFullName(e.customer) : ((e.ticket && e.ticket.userName) || "Kunde")),
              messageCount: msgSum,
              companySnapshot: Object.assign({}, companyProfile)
            }, blob);
            pdfArchives.unshift(savedArch);
          }
          pdfSchedule.lastRunDate = todayKey;
          pdfSchedule.lastRunAt = nowMs;
          pdfSchedule.lastRunCount = entries.length;
          if (typeof global.FKCloud.saveTicketPdfSchedule === "function") {
            await global.FKCloud.saveTicketPdfSchedule(pdfSchedule);
          }
          showToast(`✓ Tägliches Ticket-PDF-Archiv für ${todayKey} (${entries.length} Tickets) erstellt.`);
          updateFolderHighlights();
          if (activeFolder === "pdf") renderPdfCreatorWorkspace();
          else if (activeFolder === "archiv") renderFilteredTicketList();
        } catch (err) {
          console.warn("maybeRunDailyTicketPdfSchedule:", err);
        }
      };

      const renderPdfCreatorWorkspace = () => {
        const detail = document.getElementById("umChatDetail");
        if (!detail || activeFolder !== "pdf") return;
        detail.classList.toggle("um-pdf-workspace-fullscreen", !!pdfWorkspaceExpanded);
        const selectedTickets = allTickets.filter(tk => selectedPdfTicketKeys.has(ticketKeyOf(tk)));
        const companyIncomplete = !String(companyProfile.companyName || "").trim() || !String(companyProfile.street || "").trim();
        const pad = n => String(n).padStart(2, "0");
        const lastRunLabel = pdfSchedule.lastRunAt
          ? `${new Date(pdfSchedule.lastRunAt).toLocaleString("de-DE")} (${pdfSchedule.lastRunCount || 0} Tickets)`
          : "Noch kein automatischer Lauf";

        detail.innerHTML = `
          <div style="flex:0 0 auto;border-bottom:1px solid #d1d5db;padding-bottom:10px;margin-bottom:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div>
                <h3 style="margin:0;">📄 Ticket-PDF-Ersteller &amp; Compliance-Archiv</h3>
                <div style="font-size:12px;opacity:.78;margin-top:2px;">DIN-A4-Zusammenfassung mit Kundenanschrift, Unternehmens-Briefkopf, Ticket-Stammdaten &amp; Chat-Tabelle</div>
              </div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <button type="button" class="ac-expand-btn" id="umPdfExpandWorkspaceBtn" title="PDF-Ersteller als Großansicht öffnen oder schließen">${pdfWorkspaceExpanded ? "✕ Menü verkleinern" : "⤢ Menü vergrößern"}</button>
                <span style="background:#111827;color:#fff;border-radius:99px;padding:3px 10px;font-size:11px;font-weight:700;">${selectedTickets.length} ausgewählt · ${allTickets.length} gesamt</span>
              </div>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;">
              <button type="button" id="umPdfGenSelectedBtn" class="onboarding-btn-primary wt-preview-btn" style="padding:7px 12px;font-size:12.5px;" ${pdfGenerateBusy || !selectedTickets.length ? "disabled" : ""}>${pdfGenerateBusy ? "Erstelle PDF…" : `📄 Auswahl als PDF (${selectedTickets.length})`}</button>
              <button type="button" id="umPdfGenAllBtn" class="bs-chip-btn" style="padding:7px 12px;font-size:12.5px;" ${pdfGenerateBusy || !allTickets.length ? "disabled" : ""}>🕒 Alle als Sammel-PDF (${allTickets.length})</button>
              <button type="button" id="umPdfDownloadBtn" class="bs-chip-btn" style="padding:7px 12px;font-size:12.5px;" ${!activePdfBlob ? "disabled" : ""}>⬇ Herunterladen</button>
              <button type="button" id="umPdfArchiveBtn" class="bs-chip-btn" style="padding:7px 12px;font-size:12.5px;" ${!activePdfBlob ? "disabled" : ""}>☁ Ins Archiv sichern</button>
            </div>
          </div>

          <div style="flex:1 1 auto;min-height:0;overflow-y:auto;padding-right:4px;">
            <div class="um-pdf-card" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
              <div>
                <strong style="font-size:13px;">Unternehmensanschrift (Briefkopf rechts oben)${companyIncomplete ? " — Bitte in Inhalte vervollständigen" : ""}</strong>
                <div style="font-size:12px;opacity:.82;margin-top:3px;">
                  ${esc(companyProfile.companyName || "FitnessKind Studiomanagement")}${companyProfile.department ? ` · ${esc(companyProfile.department)}` : ""}${companyProfile.street ? ` · ${esc(companyProfile.street)}` : ""}${companyProfile.zipCode || companyProfile.city ? `, ${esc([companyProfile.zipCode, companyProfile.city].filter(Boolean).join(" "))}` : ""}
                </div>
                <div style="font-size:11px;opacity:.7;margin-top:2px;">Der Briefkopf wird zentral im Bereich <strong>Inhalte → Briefkopf (PDF)</strong> gepflegt und automatisch im nächsten Ticket-PDF verwendet.</div>
              </div>
              <button type="button" id="umPdfGotoBriefkopfBtn" class="bs-chip-btn" style="padding:6px 12px;font-size:12px;font-weight:700;">Briefkopf in Inhalte bearbeiten</button>
            </div>

            <details class="um-pdf-card">
              <summary>⏰ Tägliche automatische PDF-Zusammenfassung (${pdfSchedule.enabled ? `Aktiv · ${pad(pdfSchedule.runHour)}:00 Uhr` : "Inaktiv"})</summary>
              <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px;font-size:12px;">
                <label style="display:flex;align-items:center;gap:8px;font-weight:700;cursor:pointer;">
                  <input type="checkbox" id="umPdfSchedEnabled" ${pdfSchedule.enabled ? "checked" : ""}>
                  Tägliche Zusammenfassung beim WebTool-Start automatisch ins Archiv schreiben
                </label>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
                  <label style="font-size:11px;font-weight:700;">Tägliche Uhrzeit
                    <select id="umPdfSchedHour" class="um-pdf-field">
                      <option value="0" ${Number(pdfSchedule.runHour) === 0 ? "selected" : ""}>00:00 Uhr (Mitternacht)</option>
                      <option value="6" ${Number(pdfSchedule.runHour) === 6 ? "selected" : ""}>06:00 Uhr (Morgens)</option>
                      <option value="12" ${Number(pdfSchedule.runHour) === 12 ? "selected" : ""}>12:00 Uhr (Mittags)</option>
                      <option value="18" ${Number(pdfSchedule.runHour) === 18 ? "selected" : ""}>18:00 Uhr (Abends)</option>
                    </select>
                  </label>
                  <label style="font-size:11px;font-weight:700;">Umfang
                    <select id="umPdfSchedScope" class="um-pdf-field">
                      <option value="alle" ${pdfSchedule.scope === "alle" ? "selected" : ""}>Alle Tickets</option>
                      <option value="erledigt" ${pdfSchedule.scope === "erledigt" ? "selected" : ""}>Nur erledigte Tickets</option>
                      <option value="dsgvo" ${pdfSchedule.scope === "dsgvo" ? "selected" : ""}>Nur DSGVO-gesicherte Tickets</option>
                    </select>
                  </label>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                  <span style="font-size:11px;opacity:.75;">Letzter Lauf: ${esc(lastRunLabel)}</span>
                  <button type="button" id="umPdfSaveSchedBtn" class="bs-chip-btn" style="padding:5px 12px;font-size:12px;">💾 Zeitplan speichern</button>
                </div>
              </div>
            </details>

            <div class="um-pdf-card" style="padding:10px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;flex-wrap:wrap;">
                <div>
                  <strong style="font-size:13px;">Vorschau: ${esc(activePdfFileName || "Noch keine PDF erzeugt")}</strong>
                  ${activePdfMeta ? `<span style="font-size:11px;opacity:.75;margin-left:8px;">${activePdfMeta.messageCount} Nachrichten dokumentiert</span>` : ""}
                </div>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  ${activePdfPreviewUrl ? `
                    <div class="um-pdf-zoom-group">
                      <button type="button" class="bs-chip-btn" id="umPdfInlineZoomOutBtn" title="Verkleinern" style="padding:3px 9px;font-weight:800;">−</button>
                      <span class="um-pdf-zoom-pill" id="umPdfInlineZoomLabel">${esc(formatPdfZoomLabel(pdfPreviewZoom))}</span>
                      <button type="button" class="bs-chip-btn" id="umPdfInlineZoomInBtn" title="Vergrößern" style="padding:3px 9px;font-weight:800;">+</button>
                      <button type="button" class="bs-chip-btn" id="umPdfInlineFitBtn" title="Seitenbreite" style="padding:3px 8px;font-size:11px;">Breite</button>
                    </div>
                  ` : ""}
                  <button type="button" class="ac-expand-btn" id="umPdfExpandPreviewBtn" title="PDF-Vorschau groß öffnen" ${!activePdfPreviewUrl ? "disabled style='opacity:.5;cursor:not-allowed;'" : ""}>⤢ Vergrößern</button>
                </div>
              </div>
              ${activePdfPreviewUrl
                ? `<iframe id="umPdfPreviewFrame" src="${esc(buildPdfSrcWithZoom(activePdfPreviewUrl, pdfPreviewZoom))}" style="width:100%;height:${pdfWorkspaceExpanded ? "62vh" : "410px"};border:1px solid #d1d5db;border-radius:8px;background:#fff;"></iframe>`
                : `<div style="height:240px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;border:1px dashed #9ca3af;border-radius:8px;padding:16px;opacity:.78;font-size:13px;">
                    Wähle links ein Ticket per Klick für die Einzel-Vorschau oder markiere mehrere Tickets über die Checkboxen und klicke auf <strong>„📄 Auswahl als PDF“</strong>.
                  </div>`}
            </div>

            <div class="um-pdf-card" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <div>
                <strong style="font-size:13px;">🗂 Compliance-Archiv (${pdfArchives.length} Einträge)</strong>
                <div style="font-size:11.5px;opacity:.75;margin-top:2px;">Alle gesicherten Tages- &amp; Export-PDFs liegen im eigenen Reiter „🗂 Archiv“ links unter dem PDF-Ersteller.</div>
              </div>
              <button type="button" id="umPdfGotoArchiveBtn" class="bs-chip-btn" style="padding:6px 12px;font-size:12px;">🗂 Im Reiter Archiv öffnen</button>
            </div>
          </div>`;

        document.getElementById("umPdfGotoArchiveBtn")?.addEventListener("click", () => {
          activeFolder = "archiv";
          closeTicketDetailPane();
          renderFilteredTicketList();
        });
        document.getElementById("umPdfExpandWorkspaceBtn")?.addEventListener("click", () => {
          pdfWorkspaceExpanded = !pdfWorkspaceExpanded;
          renderPdfCreatorWorkspace();
        });
        document.getElementById("umPdfExpandPreviewBtn")?.addEventListener("click", openEnlargedPdfPreviewModal);
        const updateInlineZoom = () => {
          const lbl = document.getElementById("umPdfInlineZoomLabel");
          if (lbl) lbl.textContent = formatPdfZoomLabel(pdfPreviewZoom);
          reloadPdfFrameWithZoom("umPdfPreviewFrame");
        };
        document.getElementById("umPdfInlineZoomOutBtn")?.addEventListener("click", () => { stepPdfZoom(-1); updateInlineZoom(); });
        document.getElementById("umPdfInlineZoomInBtn")?.addEventListener("click", () => { stepPdfZoom(1); updateInlineZoom(); });
        document.getElementById("umPdfInlineFitBtn")?.addEventListener("click", () => { pdfPreviewZoom = "page-width"; updateInlineZoom(); });
        document.getElementById("umPdfGenSelectedBtn")?.addEventListener("click", () => {
          const list = allTickets.filter(tk => selectedPdfTicketKeys.has(ticketKeyOf(tk)));
          generatePdfForTickets(list, { type: list.length === 1 ? "single" : "batch" });
        });
        document.getElementById("umPdfGenAllBtn")?.addEventListener("click", () => {
          generatePdfForTickets(allTickets, { type: "batch", modeLabel: "Gesamtexport (Alle Tickets)" });
        });
        document.getElementById("umPdfDownloadBtn")?.addEventListener("click", () => {
          if (activePdfBlob) triggerPdfBlobDownload(activePdfBlob, activePdfFileName);
        });
        document.getElementById("umPdfArchiveBtn")?.addEventListener("click", async () => {
          if (!activePdfBlob || !global.FKCloud || typeof global.FKCloud.saveTicketPdfArchiveEntry !== "function") return;
            const btn = document.getElementById("umPdfArchiveBtn");
          if (btn) { btn.disabled = true; btn.textContent = "Speichere…"; }
          try {
            const saved = await global.FKCloud.saveTicketPdfArchiveEntry(activePdfMeta || {
              type: "single",
              title: activePdfFileName || "Ticket-PDF",
              createdBy: staffActorName
            }, activePdfBlob);
            pdfArchives = [saved].concat(pdfArchives.filter(x => x.archiveId !== saved.archiveId));
            updateFolderHighlights();
            showToast("✓ Ticket-PDF im Compliance-Archiv gesichert.");
          } catch (err) {
            showToast("Archiv-Fehler: " + (err.message || err), true);
          } finally {
            renderPdfCreatorWorkspace();
          }
        });
        document.getElementById("umPdfGotoBriefkopfBtn")?.addEventListener("click", () => {
          if (typeof global.selectPlatform === "function") {
            global.selectPlatform("inhalte", "inhalte-briefkopf");
          } else if (ctx && typeof ctx.onNavigate === "function") {
            ctx.onNavigate("inhalte-briefkopf");
          }
        });
        document.getElementById("umPdfSaveSchedBtn")?.addEventListener("click", async () => {
          pdfSchedule = Object.assign({}, pdfSchedule, {
            enabled: !!document.getElementById("umPdfSchedEnabled")?.checked,
            runHour: Number(document.getElementById("umPdfSchedHour")?.value || 0),
            scope: document.getElementById("umPdfSchedScope")?.value || "alle"
          });
          if (global.FKCloud && typeof global.FKCloud.saveTicketPdfSchedule === "function") {
            try {
              pdfSchedule = await global.FKCloud.saveTicketPdfSchedule(pdfSchedule);
            } catch (_) {}
          }
          dailyScheduleCheckDone = false;
          maybeRunDailyTicketPdfSchedule();
          showToast("✓ Zeitplan für tägliche PDF-Zusammenfassung gespeichert.");
          renderPdfCreatorWorkspace();
        });
        document.getElementById("umPdfReloadArchivesBtn")?.addEventListener("click", async () => {
          if (global.FKCloud && typeof global.FKCloud.getTicketPdfArchives === "function") {
            pdfArchives = await global.FKCloud.getTicketPdfArchives(25);
            renderPdfCreatorWorkspace();
          }
        });
        detail.querySelectorAll("[data-um-pdf-regen]").forEach(btn => {
          btn.addEventListener("click", () => {
            const aid = btn.getAttribute("data-um-pdf-regen");
            const arch = pdfArchives.find(x => x.archiveId === aid);
            if (!arch) return;
            const idSet = new Set(Array.isArray(arch.ticketIds) ? arch.ticketIds : []);
            const matched = allTickets.filter(tk => idSet.has(String(tk.ticketId || tk.chatId || tk.uid || "")));
            generatePdfForTickets(matched.length ? matched : allTickets, {
              type: arch.type || "batch",
              modeLabel: arch.title || "Archiv-Kopie"
            });
          });
        });
      };

      const renderArchiveWorkspace = () => {
        const detail = document.getElementById("umChatDetail");
        if (!detail || activeFolder !== "archiv") return;
        detail.classList.toggle("um-pdf-workspace-fullscreen", !!pdfWorkspaceExpanded);

        if (!pdfArchives.length) {
          detail.innerHTML = `
            <div style="margin:auto;text-align:center;max-width:440px;padding:24px;">
              <h3 style="margin:0 0 8px;">🗂 Ticket-Archiv ist noch leer</h3>
              <p style="font-size:13px;opacity:.78;margin:0 0 14px;">Erzeuge im Reiter <strong>„📄 PDF-Ersteller“</strong> ein Ticket-PDF oder aktiviere dort die tägliche automatische Zusammenfassung, um revisionssichere Archive zu speichern.</p>
              <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
                <button type="button" id="umArchGotoPdfBtn" class="onboarding-btn-primary wt-preview-btn" style="padding:8px 14px;font-size:13px;">📄 Zum PDF-Ersteller</button>
                <button type="button" id="umArchReloadBtn" class="bs-chip-btn" style="padding:8px 14px;font-size:13px;">↻ Neu laden</button>
              </div>
            </div>`;
          document.getElementById("umArchGotoPdfBtn")?.addEventListener("click", () => {
            activeFolder = "pdf";
            closeTicketDetailPane();
            renderFilteredTicketList();
          });
          document.getElementById("umArchReloadBtn")?.addEventListener("click", async () => {
            if (global.FKCloud && typeof global.FKCloud.getTicketPdfArchives === "function") {
              pdfArchives = await global.FKCloud.getTicketPdfArchives(50);
              updateFolderHighlights();
              renderFilteredTicketList();
            }
          });
          return;
        }

        let arch = pdfArchives.find(a => a.archiveId === selectedArchiveId);
        if (!arch) {
          arch = pdfArchives[0];
          selectedArchiveId = arch.archiveId;
        }
        const createdStr = arch.createdAt ? new Date(arch.createdAt).toLocaleString("de-DE") : (arch.dateKey || "—");
        const ticketsArr = Array.isArray(arch.ticketNumbers) ? arch.ticketNumbers : [];
        const customersArr = Array.isArray(arch.customerNames) ? arch.customerNames : [];
        const previewSrc = arch.pdfUrl || (activePdfMeta && activePdfMeta.archiveSourceId === arch.archiveId ? activePdfPreviewUrl : "");
        const previewFile = `${String(arch.title || "Ticket_Archiv").replace(/[^A-Za-z0-9_-]/g, "_")}.pdf`;

        detail.innerHTML = `
          <div style="flex:0 0 auto;border-bottom:1px solid #d1d5db;padding-bottom:10px;margin-bottom:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div>
                <h3 style="margin:0;">🗂 ${esc(arch.title || "Compliance-Archiv")}</h3>
                <div style="font-size:12px;opacity:.78;margin-top:2px;">Erstellt: ${esc(createdStr)} · Von: ${esc(arch.createdBy || "System")} · SHA-256: <span style="font-family:monospace;">${esc((arch.sha256 || "lokal").slice(0, 14))}</span></div>
              </div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <button type="button" class="ac-expand-btn" id="umArchExpandWorkspaceBtn" title="Archiv als Großansicht öffnen oder schließen">${pdfWorkspaceExpanded ? "✕ Menü verkleinern" : "⤢ Menü vergrößern"}</button>
                <span style="background:#111827;color:#fff;border-radius:99px;padding:3px 10px;font-size:11px;font-weight:700;">${esc(arch.type === "daily_auto" ? "Tages-Auto" : arch.type === "single" ? "Einzel-PDF" : "Sammel-PDF")}</span>
              </div>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;">
              <button type="button" id="umArchRegenBtn" class="onboarding-btn-primary wt-preview-btn" style="padding:7px 12px;font-size:12.5px;" ${pdfGenerateBusy ? "disabled" : ""}>${pdfGenerateBusy ? "Erzeuge PDF…" : "📄 Aus Tickets neu erzeugen"}</button>
              <button type="button" id="umArchDownloadBtn" class="bs-chip-btn" style="padding:7px 12px;font-size:12.5px;" ${!previewSrc ? "disabled" : ""}>⬇ Herunterladen</button>
              ${arch.pdfUrl ? `<a href="${esc(arch.pdfUrl)}" target="_blank" rel="noopener" class="bs-chip-btn" style="padding:7px 12px;font-size:12.5px;text-decoration:none;display:inline-flex;align-items:center;">↗ Original-PDF öffnen</a>` : ""}
              <button type="button" id="umArchReloadListBtn" class="bs-chip-btn" style="padding:7px 12px;font-size:12.5px;">↻ Liste aktualisieren</button>
            </div>
          </div>

          <div style="flex:1 1 auto;min-height:0;overflow-y:auto;padding-right:4px;">
            <div class="um-pdf-card" style="font-size:12px;">
              <div><strong>Enthaltene Tickets (${ticketsArr.length}):</strong> ${esc(ticketsArr.length ? ticketsArr.map(t => "#" + t).join(", ") : "—")}</div>
              <div style="margin-top:4px;"><strong>Kunden:</strong> ${esc(customersArr.length ? customersArr.join(", ") : "—")} · <strong>Nachrichten:</strong> ${Number(arch.messageCount || 0)}</div>
            </div>

            <div class="um-pdf-card" style="padding:10px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;flex-wrap:wrap;">
                <strong style="font-size:13px;">Archiv-Vorschau</strong>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  ${previewSrc ? `
                    <div class="um-pdf-zoom-group">
                      <button type="button" class="bs-chip-btn" id="umArchInlineZoomOutBtn" title="Verkleinern" style="padding:3px 9px;font-weight:800;">−</button>
                      <span class="um-pdf-zoom-pill" id="umArchInlineZoomLabel">${esc(formatPdfZoomLabel(pdfPreviewZoom))}</span>
                      <button type="button" class="bs-chip-btn" id="umArchInlineZoomInBtn" title="Vergrößern" style="padding:3px 9px;font-weight:800;">+</button>
                      <button type="button" class="bs-chip-btn" id="umArchInlineFitBtn" title="Seitenbreite" style="padding:3px 8px;font-size:11px;">Breite</button>
                    </div>
                  ` : ""}
                  <button type="button" class="ac-expand-btn" id="umArchExpandPreviewBtn" title="Archiv-PDF groß öffnen" ${!previewSrc ? "disabled style='opacity:.5;cursor:not-allowed;'" : ""}>⤢ Vergrößern</button>
                </div>
              </div>
              ${previewSrc
                ? `<iframe id="umArchPreviewFrame" src="${esc(buildPdfSrcWithZoom(previewSrc, pdfPreviewZoom))}" style="width:100%;height:${pdfWorkspaceExpanded ? "66vh" : "440px"};border:1px solid #d1d5db;border-radius:8px;background:#fff;"></iframe>`
                : `<div style="height:240px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;border:1px dashed #9ca3af;border-radius:8px;padding:16px;font-size:13px;gap:10px;">
                    <span style="opacity:.8;">Dieser ältere Archiv-Eintrag enthält nur Metadaten ohne direkten Storage-Link.</span>
                    <button type="button" id="umArchQuickBuildBtn" class="bs-chip-btn" style="padding:6px 12px;font-size:12px;">📄 PDF-Vorschau jetzt lokal erzeugen</button>
                  </div>`}
            </div>
          </div>`;

        document.getElementById("umArchExpandWorkspaceBtn")?.addEventListener("click", () => {
          pdfWorkspaceExpanded = !pdfWorkspaceExpanded;
          renderArchiveWorkspace();
        });
        const updateArchInlineZoom = () => {
          const lbl = document.getElementById("umArchInlineZoomLabel");
          if (lbl) lbl.textContent = formatPdfZoomLabel(pdfPreviewZoom);
          reloadPdfFrameWithZoom("umArchPreviewFrame", previewSrc);
        };
        document.getElementById("umArchInlineZoomOutBtn")?.addEventListener("click", () => { stepPdfZoom(-1); updateArchInlineZoom(); });
        document.getElementById("umArchInlineZoomInBtn")?.addEventListener("click", () => { stepPdfZoom(1); updateArchInlineZoom(); });
        document.getElementById("umArchInlineFitBtn")?.addEventListener("click", () => { pdfPreviewZoom = "page-width"; updateArchInlineZoom(); });
        document.getElementById("umArchExpandPreviewBtn")?.addEventListener("click", () => {
          openEnlargedPdfPreviewModal({
            url: previewSrc,
            fileName: previewFile,
            meta: { messageCount: Number(arch.messageCount || 0) },
            blob: (!arch.pdfUrl && activePdfMeta && activePdfMeta.archiveSourceId === arch.archiveId) ? activePdfBlob : null,
            frameIdToSync: "umArchPreviewFrame",
            hideArchiveBtn: true
          });
        });
        const triggerRegen = async () => {
          const idSet = new Set(Array.isArray(arch.ticketIds) ? arch.ticketIds : []);
          const matched = allTickets.filter(tk => idSet.has(String(tk.ticketId || tk.chatId || tk.uid || "")));
          await generatePdfForTickets(matched.length ? matched : allTickets, {
            type: arch.type || "batch",
            modeLabel: arch.title || "Archiv-Kopie"
          });
          if (activePdfMeta) activePdfMeta.archiveSourceId = arch.archiveId;
          if (activeFolder === "archiv") renderArchiveWorkspace();
        };
        document.getElementById("umArchRegenBtn")?.addEventListener("click", triggerRegen);
        document.getElementById("umArchQuickBuildBtn")?.addEventListener("click", triggerRegen);
        document.getElementById("umArchDownloadBtn")?.addEventListener("click", () => {
          if (!arch.pdfUrl && activePdfBlob && activePdfMeta && activePdfMeta.archiveSourceId === arch.archiveId) {
            triggerPdfBlobDownload(activePdfBlob, previewFile);
            return;
          }
          if (previewSrc) {
            const a = document.createElement("a");
            a.href = previewSrc;
            a.download = previewFile;
            a.target = "_blank";
            a.rel = "noopener";
            document.body.appendChild(a);
            a.click();
            a.remove();
          }
        });
        document.getElementById("umArchReloadListBtn")?.addEventListener("click", async () => {
          if (global.FKCloud && typeof global.FKCloud.getTicketPdfArchives === "function") {
            pdfArchives = await global.FKCloud.getTicketPdfArchives(50);
            updateFolderHighlights();
            renderFilteredTicketList();
          }
        });
      };

      const closeTicketDetailPane = () => {
        if (activeFolder !== "pdf" && activeFolder !== "archiv") pdfWorkspaceExpanded = false;
        document.getElementById("umPdfEnlargedOverlay")?.remove();
        if (typeof state.unsubTicketDetail === "function") {
          try { state.unsubTicketDetail(); } catch (_) {}
          state.unsubTicketDetail = null;
        }
        selectedTicketKey = "";
        selectedTicketStatus = "";
        selectedTicketAssignedTo = "";
        isDetailInfoView = false;
        activeDetailRefreshCb = null;
        const detail = document.getElementById("umChatDetail");
        if (detail) {
          detail.classList.toggle("um-pdf-workspace-fullscreen", (activeFolder === "pdf" || activeFolder === "archiv") && !!pdfWorkspaceExpanded);
          if (activeFolder === "pdf") renderPdfCreatorWorkspace();
          else if (activeFolder === "archiv") renderArchiveWorkspace();
          else detail.innerHTML = EMPTY_DETAIL_HTML;
        }
      };

      const updateLiveCountdownBars = () => {
        const nowMs = Date.now();
        const detailWrap = document.getElementById("umDetailCountdownWrap");
        if (detailWrap) {
          const tk = allTickets.find(x => ticketKeyOf(x) === selectedTicketKey);
          const cd = tk ? countdownFor(tk, nowMs) : null;
          if (cd && cd.isOpenReal) {
            detailWrap.style.display = "block";
            const remEl = document.getElementById("umDetailCountdownRem");
            const expEl = document.getElementById("umDetailCountdownExp");
            const barEl = document.getElementById("umDetailCountdownBar");
            if (remEl) remEl.textContent = cd.isExpired ? "Abgelaufen · Wird geschlossen…" : `Schließt in ${cd.remainingLabel}`;
            if (expEl) expEl.textContent = `Ablauf: ${cd.expiresAtFull}`;
            if (barEl) barEl.style.width = `${cd.percent.toFixed(4)}%`;
          } else {
            detailWrap.style.display = "none";
          }
        }
        box.querySelectorAll("[data-um-list-cd-wrap]").forEach(wrap => {
          const key = wrap.getAttribute("data-um-list-cd-wrap");
          const tk = allTickets.find(x => ticketKeyOf(x) === key);
          const cd = tk ? countdownFor(tk, nowMs) : null;
          if (!cd || !cd.isOpenReal) {
            wrap.style.display = "none";
            return;
          }
          wrap.style.display = "block";
          const remEl = wrap.querySelector("[data-um-list-cd-rem]");
          const expEl = wrap.querySelector("[data-um-list-cd-exp]");
          const barEl = wrap.querySelector("[data-um-list-cd-bar]");
          if (remEl) remEl.textContent = cd.isExpired ? "Wird geschlossen…" : `Noch ${cd.remainingLabel}`;
          if (expEl) expEl.textContent = `bis ${cd.expiresAtCompact}`;
          if (barEl) barEl.style.width = `${cd.percent.toFixed(4)}%`;
        });
      };

      state.ticketCountdownTimer = setInterval(() => {
        if (!box.isConnected || state.activeView !== "ticket") {
          clearInterval(state.ticketCountdownTimer);
          state.ticketCountdownTimer = null;
          return;
        }
        sweepExpiredTickets();
        updateLiveCountdownBars();
      }, 1000);

      const updateFolderHighlights = () => {
        const qLower = searchQuery.trim().toLowerCase();
        const useFilterCounts = !!qLower || activeTypeFilters.size > 0;
        const counts = { offen: 0, bearbeitung: 0, beantwortet: 0, erledigt: 0, alle: 0, pdf: 0, archiv: pdfArchives.length };
        allTickets.forEach(tk => {
          if (useFilterCounts && !ticketMatchesFilters(tk, qLower)) return;
          const st = (STATUS_META[tk.status] ? tk.status : "offen");
          counts[st] = (counts[st] || 0) + 1;
          counts.alle += 1;
        });
        counts.pdf = counts.alle;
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
        selectedTicketStatus = stKey;
        selectedTicketAssignedTo = tk.assignedTo || "";
        isDetailInfoView = false;
        const cdInit = countdownFor(tk, Date.now());

        if (isRealTicket && global.FKCloud.markSupportTicketRead) {
          global.FKCloud.markSupportTicketRead(ticketId, chatId);
        }
        if (global.FKCloud && typeof global.FKCloud.getCustomerEmailCopyPreference === "function") {
          global.FKCloud.getCustomerEmailCopyPreference(uid, ticketId).then(pref => {
            if (selectedTicketKey !== ticketKeyOf(tk)) return;
            const badge = document.getElementById("umTicketEmailCopyBadge");
            if (badge) {
              badge.style.display = pref && pref.enabled ? "inline-flex" : "none";
              if (pref && pref.enabled) badge.textContent = `E-Mail-Kopie aktiv (${pref.email})`;
            }
          }).catch(() => {});
        }

        const customerHistory = allTickets
          .filter(x => x.uid === uid)
          .sort((a, b) => (b.updatedAt || b.lastMessageTimestamp || 0) - (a.updatedAt || a.lastMessageTimestamp || 0));

        const detailCachedMsgs = loadedMsgsByTicketKey.get(ticketKeyOf(tk)) || [];
        const initDsgvoLocked = !!(tk.dsgvoRetention || isLocalDsgvoText(tk.lastMessageText) || isLocalDsgvoText(tk.subject) || detailCachedMsgs.some(m => isLocalDsgvoText(m && m.text)));
        const resolvedCustEmail = (cust && cust.email) || tk.customerEmail || "";
        const initEmailCopyOn = !!((cust && typeof cust.kundenserviceEmailCopy === "boolean" ? cust.kundenserviceEmailCopy : tk.emailCopyEnabled) && resolvedCustEmail && resolvedCustEmail.includes("@"));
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
                    <span id="umTicketEmailCopyBadge" style="display:${initEmailCopyOn ? "inline-flex" : "none"};background:#dcfce7;color:#166534;border:1px solid #86efac;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:700;">E-Mail-Kopie aktiv (${esc(resolvedCustEmail)})</span>
                  </div>
                  <div id="umChatStatus" style="font-size:12px;opacity:.75;min-height:16px;margin-top:2px;"></div>
                </div>
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  ${isRealTicket ? `
                  <select id="umTicketStatusSelect" class="um-select" style="height:auto;padding:4px 8px;border-radius:8px;font-size:12px;">
                    <option value="offen" ${stKey === "offen" ? "selected" : ""}>Offen</option>
                    <option value="bearbeitung" ${stKey === "bearbeitung" ? "selected" : ""}>In Bearbeitung</option>
                    <option value="beantwortet" ${stKey === "beantwortet" ? "selected" : ""}>Beantwortet</option>
                    <option value="erledigt" ${stKey === "erledigt" ? "selected" : ""}>Erledigt</option>
                  </select>
                  <button type="button" id="umTicketClaimBtn" class="bs-chip-btn" style="font-size:12px;padding:4px 10px;">Ich übernehme</button>
                  <button type="button" id="umTicketToggleCloseBtn" class="bs-chip-btn" style="font-size:12px;padding:4px 10px;${isClosed ? "background:#dcfce7;color:#166534;" : "background:#fee2e2;color:#991b1b;"}">${isClosed ? "Wieder öffnen" : "Ticket schließen"}</button>
                  ` : ""}
                  <button type="button" id="umTicketFollowUpBtn" class="bs-chip-btn" style="font-size:12px;padding:4px 10px;">Wiedervorlage</button>
                </div>
              </div>
              ${customerHistory.length > 1 ? `
              <div style="display:flex;align-items:center;gap:6px;margin-top:6px;font-size:12px;">
                <span style="opacity:.75;">Kunden-Historie (${customerHistory.length}):</span>
                <select id="umCustomerTicketSwitch" class="um-select" style="height:auto;padding:3px 8px;border-radius:6px;font-size:12px;max-width:340px;">
                  ${customerHistory.map(ht => `<option value="${esc(ticketKeyOf(ht))}" ${ticketKeyOf(ht) === selectedTicketKey ? "selected" : ""}>#${esc(ht.ticketNumber)} · ${esc((STATUS_META[ht.status] || STATUS_META.offen).label)} · ${esc((ht.subject || ht.lastMessageText || "").slice(0, 36))}</option>`).join("")}
                </select>
              </div>` : ""}
              ${isRealTicket && !isClosed && cdInit ? `
              <div id="umDetailCountdownWrap" style="margin-top:8px;padding:7px 10px;border-radius:8px;background:#fefce8;border:1px solid #fde047;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;">
                  <strong id="umDetailCountdownRem" style="color:#854d0e;">${cdInit.isExpired ? "Abgelaufen · Wird geschlossen…" : `Schließt in ${esc(cdInit.remainingLabel)}`}</strong>
                  <span id="umDetailCountdownExp" style="color:#713f12;font-weight:600;">Ablauf: ${esc(cdInit.expiresAtFull)}</span>
                </div>
                <div style="width:100%;height:7px;border-radius:999px;background:rgba(161,98,7,.18);overflow:hidden;margin:5px 0 4px;">
                  <div id="umDetailCountdownBar" style="height:100%;width:${cdInit.percent.toFixed(4)}%;border-radius:999px;background:linear-gradient(90deg,#eab308,#facc15);transition:width .35s linear;"></div>
                </div>
                <div style="font-size:11px;color:#854d0e;opacity:.9;">Hinweis: Jede neue Nachricht (Kunde oder Mitarbeiter) setzt den 48-Stunden-Countdown wieder auf Anfang.</div>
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
          <div id="umChatSearchJumpBar" style="display:none;align-items:center;justify-content:space-between;gap:8px;padding:5px 10px;margin:2px 0 4px;background:#fefce8;border:1px solid #fde047;border-radius:8px;font-size:12px;flex:0 0 auto;">
            <span id="umChatSearchJumpLabel" style="font-weight:700;color:#854d0e;"></span>
            <div style="display:flex;gap:4px;">
              <button type="button" id="umChatSearchPrev" class="bs-chip-btn" style="padding:2px 8px;font-size:11px;">▲</button>
              <button type="button" id="umChatSearchNext" class="bs-chip-btn" style="padding:2px 8px;font-size:11px;">▼</button>
            </div>
          </div>
          <div id="umChatMsgs" style="flex:1 1 auto;min-height:0;overflow-y:auto;padding:8px 0;">Lade Verlauf…</div>
          <div style="flex:0 0 auto;">
            <hr>
            <div id="umChatQuickDsgvoBar" class="um-dsgvo-quick-bar${initDsgvoLocked ? " is-locked" : ""}">
              <label for="umChatDsgvoQuickSel">Schnellauswahl · Aufbewahrung:</label>
              <select id="umChatDsgvoQuickSel" class="um-dsgvo-quick-sel" ${initDsgvoLocked ? "disabled" : ""}>
                <option value="standard" ${!initDsgvoLocked ? "selected" : ""}>Standard (Chat später löschbar)</option>
                <option value="dsgvo" ${initDsgvoLocked ? "selected" : ""}>🔒 DSGVO-Aufbewahrung (Chat nicht löschbar)</option>
              </select>
            </div>
            ${isClosed ? `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;background:#f3f4f6;border-radius:8px;margin-bottom:8px;">
              <span style="font-size:13px;">🔒 Dieses Ticket ist <strong>erledigt</strong>${(tk.autoClosed || tk.closedReason === "auto_inactivity_48h") ? " (automatisch nach 48 Std. Inaktivität geschlossen)" : (tk.closedBy ? ` (geschlossen von ${esc(tk.closedBy)})` : "")}. Zum Antworten wieder öffnen.</span>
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

        const syncQuickDsgvoUi = locked => {
          const barEl = document.getElementById("umChatQuickDsgvoBar");
          const selEl = document.getElementById("umChatDsgvoQuickSel");
          if (barEl) barEl.classList.toggle("is-locked", !!locked);
          if (selEl) {
            selEl.value = locked ? "dsgvo" : "standard";
            selEl.disabled = !!locked;
          }
        };

        document.getElementById("umChatDsgvoQuickSel")?.addEventListener("change", async e => {
          const sel = e.target;
          if (sel.value !== "dsgvo") return;
          if (!global.FKCloud || typeof global.FKCloud.setTicketDsgvoRetentionNotice !== "function") {
            sel.value = "standard";
            return;
          }
          if (!confirm(`Soll für #${tk.ticketNumber || "Legacy-Chat"} die DSGVO-Aufbewahrungs-Meldung in den Chat eingetragen werden? Dieser Chat kann danach nicht mehr gelöscht werden.`)) {
            sel.value = "standard";
            return;
          }
          sel.disabled = true;
          try {
            await global.FKCloud.setTicketDsgvoRetentionNotice(tk, staffActorName);
            tk.dsgvoRetention = true;
            syncQuickDsgvoUi(true);
            showToast("✓ DSGVO-Aufbewahrungs-Meldung im Chat eingetragen.");
          } catch (err) {
            syncQuickDsgvoUi(false);
            alert("DSGVO-Meldung konnte nicht gesetzt werden: " + (err.message || err));
          }
        });

        document.getElementById("umCustomerTicketSwitch")?.addEventListener("change", e => {
          const found = allTickets.find(x => ticketKeyOf(x) === e.target.value);
          if (found) {
            openTicketDetail(found);
            renderFilteredTicketList();
          }
        });

        const applyStatusUpdate = async (newStatus, opts) => {
          if (!isRealTicket || !global.FKCloud.updateSupportTicketStatus || !hasChatManagementAccess(ctx && ctx.currentUser)) return;
          try {
            await global.FKCloud.updateSupportTicketStatus(ticketId, newStatus, Object.assign({
              actorName: staffActorName,
              ticketNumber,
              chatId,
              addSystemMessage: true
            }, opts || {}));
            const nowMs = Date.now();
            const liveTk = allTickets.find(x => x.ticketId === ticketId);
            [tk, liveTk].forEach(target => {
              if (!target) return;
              if (target.status === "erledigt" && newStatus !== "erledigt") {
                target.lastActivityAt = nowMs;
                target.autoClosed = false;
                target.closedReason = "";
                target.closedAt = 0;
                target.closedBy = "";
              } else if (newStatus === "erledigt") {
                target.closedAt = nowMs;
                target.closedBy = staffActorName;
                target.autoClosed = false;
                target.closedReason = "manual_staff";
              }
              target.status = newStatus;
              target.updatedAt = nowMs;
              if (opts && opts.assignedTo !== undefined) target.assignedTo = opts.assignedTo;
            });
            openTicketDetail(liveTk || tk);
            renderFilteredTicketList();
          } catch (err) {
            alert("Status konnte nicht geändert werden: " + (err.message || err));
          }
        };

        document.getElementById("umTicketStatusSelect")?.addEventListener("change", e => {
          applyStatusUpdate(e.target.value);
        });
        document.getElementById("umTicketClaimBtn")?.addEventListener("click", () => {
          applyStatusUpdate("bearbeitung", { assignedTo: staffActorName, assignedLastName: staffActorLastName });
        });
        document.getElementById("umTicketToggleCloseBtn")?.addEventListener("click", () => {
          applyStatusUpdate(isClosed ? "offen" : "erledigt");
        });
        document.getElementById("umReopenFromBar")?.addEventListener("click", () => {
          applyStatusUpdate("offen");
        });
        document.getElementById("umTicketFollowUpBtn")?.addEventListener("click", () => {
          if (global.FKStudioExtensions && typeof global.FKStudioExtensions.openFollowUpModal === "function") {
            global.FKStudioExtensions.openFollowUpModal({
              sourceType: isRealTicket ? "ticket" : "chat",
              sourceId: tk.ticketId || tk.chatId || "",
              sourceNumber: ticketNumber || "",
              sourceSubject: tk.subject || tk.lastMessageText || `Ticket #${ticketNumber}`,
              customerName: name || "Kunde",
              customerEmail: resolvedCustEmail || "",
              customerUid: uid || "",
              assignee: tk.assignedTo || staffActorName
            }, Object.assign({}, ctx, { staff: state.staff }));
          }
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
        const ticketExtraBase = Object.assign(
          { staffLastName: staffActorLastName },
          isRealTicket ? { ticketId, ticketNumber } : {}
        );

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
          loadedMsgsByTicketKey.set(ticketKeyOf(tk), Array.isArray(msgs) ? msgs : []);
          indexedStampByTicketKey.set(ticketKeyOf(tk), ticketStampOf(tk));
          if (tk.dsgvoRetention || (Array.isArray(msgs) && msgs.some(m => isLocalDsgvoText(m && m.text)))) {
            tk.dsgvoRetention = true;
            syncQuickDsgvoUi(true);
          }
          const combined = msgs.concat(pendingChatUploads);
          renderedMsgMetaMap = {};
          const qRaw = searchQuery.trim();
          const qLow = qRaw.toLowerCase();
          let lastDay = "";
          wrap.innerHTML = combined.length ? combined.map((m, mIdx) => {
            const day = m.timestamp ? new Date(m.timestamp).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" }) : "";
            const sep = day && day !== lastDay
              ? `<div style="text-align:center;margin:12px 0;"><span style="background:#6b7280;color:#fff;padding:2px 10px;border-radius:6px;font-size:12px;">${esc(day)}</span></div>` : "";
            lastDay = day || lastDay;
            const textMatchesSearch = !!(qLow && String(m.text || "").toLowerCase().includes(qLow));
            if (m.isSystemMessage || m.from === "system") {
              return sep + `<div ${textMatchesSearch ? `data-um-search-hit="1"` : ""} style="text-align:center;margin:8px 0;"><span style="display:inline-block;background:#f3f4f6;color:#374151;border:1px solid ${textMatchesSearch ? "#eab308" : "#d1d5db"};padding:4px 12px;border-radius:99px;font-size:12px;">${highlightEscapedHtml(m.text || "", qRaw)} · ${esc(m.time || "")}</span></div>`;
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
            const hitOutline = textMatchesSearch ? "box-shadow:0 0 0 2px #facc15;" : "";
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
            const bodyHtml = m.text
              ? highlightEscapedHtml(m.text, qRaw)
              : esc(((m.mediaUrls || []).length || m.audioUrl) ? "" : "(kein Text)");
            return sep + `<div data-um-msg-row="${esc(m.id || "")}" data-msg-col="${esc(m.sourceCol || (isRealTicket ? "ticket" : "direct"))}" ${textMatchesSearch ? `data-um-search-hit="1"` : ""} style="display:flex;justify-content:${mine ? "flex-end" : "flex-start"};margin:4px 0;padding:2px 4px;border-radius:10px;background:${isSelected ? "rgba(220,38,38,.18)" : "transparent"};">
              <div class="um-chat-bubble" data-um-msg-id="${esc(m.id || "")}" data-msg-col="${esc(m.sourceCol || (isRealTicket ? "ticket" : "direct"))}" style="max-width:300px;padding:12px;user-select:none;${bubble}${hitOutline}">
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
                <div style="font-size:16px;">${bodyHtml}</div>
                ${uploadBlock}
                <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:4px;">
                  <div style="display:flex;flex-wrap:wrap;gap:4px;align-items:center;">
                    ${reactionPills}
                  </div>
                  <div style="font-size:11px;opacity:.75;white-space:nowrap;">${isStarred ? "★ " : ""}${esc(m.time || "")}${mine ? (m.isUploading ? " ⏳" : " ✓✓") : ""}</div>
                </div>
              </div></div>`;
          }).join("") : `<p style="opacity:.75;">Noch keine Nachrichten in diesem Ticket.</p>`;

          const jumpBar = document.getElementById("umChatSearchJumpBar");
          const jumpLbl = document.getElementById("umChatSearchJumpLabel");
          const jumpPrev = document.getElementById("umChatSearchPrev");
          const jumpNext = document.getElementById("umChatSearchNext");
          const hits = Array.from(wrap.querySelectorAll("[data-um-search-hit='1']"));
          if (jumpBar && qRaw) {
            jumpBar.style.display = "flex";
            if (hits.length) {
              if (activeDetailMatchIdx >= hits.length) activeDetailMatchIdx = hits.length - 1;
              if (activeDetailMatchIdx < 0) activeDetailMatchIdx = 0;
              const focusHit = idx => {
                activeDetailMatchIdx = (idx + hits.length) % hits.length;
                if (jumpLbl) jumpLbl.textContent = `🔍 ${hits.length} Treffer für „${qRaw}“ (${activeDetailMatchIdx + 1}/${hits.length})`;
                hits[activeDetailMatchIdx]?.scrollIntoView({ block: "center", behavior: "smooth" });
              };
              if (jumpLbl) jumpLbl.textContent = `🔍 ${hits.length} Treffer für „${qRaw}“ (${activeDetailMatchIdx + 1}/${hits.length})`;
              if (jumpPrev) { jumpPrev.style.display = hits.length > 1 ? "inline-block" : "none"; jumpPrev.onclick = () => focusHit(activeDetailMatchIdx - 1); }
              if (jumpNext) { jumpNext.style.display = hits.length > 1 ? "inline-block" : "none"; jumpNext.onclick = () => focusHit(activeDetailMatchIdx + 1); }
              if (!keepScroll) focusHit(activeDetailMatchIdx);
              else wrap.scrollTop = prevScroll;
            } else {
              if (jumpLbl) jumpLbl.textContent = `🔍 Kein Texttreffer in diesen Nachrichten (Treffer über Ticket-/Kundendaten)`;
              if (jumpPrev) jumpPrev.style.display = "none";
              if (jumpNext) jumpNext.style.display = "none";
              wrap.scrollTop = keepScroll ? prevScroll : wrap.scrollHeight;
            }
          } else {
            if (jumpBar) jumpBar.style.display = "none";
            wrap.scrollTop = keepScroll ? prevScroll : wrap.scrollHeight;
          }
          updateSelectionUi();
        };
        activeDetailRefreshCb = () => {
          activeDetailMatchIdx = 0;
          if (document.getElementById("umChatMsgs")) onMsgs(lastAllMsgs, false);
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
        let typingClearTimer = null;
        state.unsubTicketDetail = () => {
          if (typingClearTimer) { clearTimeout(typingClearTimer); typingClearTimer = null; }
          unsubs.forEach(fn => { try { fn(); } catch (_) {} });
        };

        const updateSendMicButton = () => {
          const replyEl = document.getElementById("umChatReply");
          const btn = document.getElementById("umChatSendBtn");
          if (!replyEl || !btn) return;
          const hasText = replyEl.value.trim().length > 0;
          btn.textContent = hasText ? "Antwort senden" : "🎤 Sprachnachricht";
        };
        const replyElInput = document.getElementById("umChatReply");
        replyElInput?.addEventListener("input", e => {
          updateSendMicButton();
          if (typingClearTimer) { clearTimeout(typingClearTimer); typingClearTimer = null; }
          if (global.FKCloud.setTypingStatus) {
            const hasVal = !!e.target.value.trim();
            global.FKCloud.setTypingStatus(
              { uid: "kundenservice", save_username: "Kundenservice" },
              hasVal ? uid : null
            );
            if (hasVal) {
              typingClearTimer = setTimeout(() => {
                typingClearTimer = null;
                global.FKCloud.setTypingStatus?.({ uid: "kundenservice", save_username: "Kundenservice" }, null);
              }, 3000);
            }
          }
        });
        replyElInput?.addEventListener("blur", () => {
          if (typingClearTimer) { clearTimeout(typingClearTimer); typingClearTimer = null; }
          global.FKCloud.setTypingStatus?.({ uid: "kundenservice", save_username: "Kundenservice" }, null);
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
            const sendRes = await global.FKCloud.sendKundenserviceMedia(chatId, uid, staffActorName, url, caption || "", Object.assign({
              isHd: !!isHd,
              mediaMime,
              mediaOverlayJson: mediaOverlayJson || "",
              isAudio: !!isAudio
            }, replyExtra, ticketExtraBase));
            pendingChatUploads = pendingChatUploads.filter(x => x.localTempId !== tempId);
            URL.revokeObjectURL(localPreviewUrl);
            mergeMsgs();
            if (msgEl) {
              if (sendRes && sendRes.emailCopy && sendRes.emailCopy.sent) {
                msgEl.textContent = url ? `✓ Gesendet (+ E-Mail-Kopie an ${sendRes.emailCopy.toEmail})` : "Upload fehlgeschlagen";
              } else if (sendRes && sendRes.emailCopy && sendRes.emailCopy.queued) {
                msgEl.textContent = url ? "✓ Gesendet (E-Mail-Kopie wartet in Cloud-Outbox)" : "Upload fehlgeschlagen";
              } else {
                msgEl.textContent = url ? "✓ Gesendet" : "Upload fehlgeschlagen";
              }
            }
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
            const sendRes = await global.FKCloud.sendKundenserviceReply(chatId, uid, staffActorName, text, Object.assign({}, replyExtra, ticketExtraBase));
            activeReplyTarget = null;
            const rBar = document.getElementById("umChatReplyBar");
            if (rBar) rBar.style.display = "none";
            if (global.FKCloud.setTypingStatus) {
              global.FKCloud.setTypingStatus({ uid: "kundenservice", save_username: "Kundenservice" }, null);
            }
            replyEl.value = "";
            updateSendMicButton();
            if (sendRes && sendRes.emailCopy && sendRes.emailCopy.sent) {
              msg.textContent = `✓ Gesendet (+ E-Mail-Kopie an ${sendRes.emailCopy.toEmail})`;
            } else if (sendRes && sendRes.emailCopy && sendRes.emailCopy.queued) {
              msg.textContent = "✓ Gesendet (E-Mail-Kopie in Warteschlange)";
            } else {
              msg.textContent = "✓ Gesendet";
            }
          } catch (err) { msg.textContent = String(err.message || err); }
        });
      };

      const renderFilteredTicketList = () => {
        const listEl = document.getElementById("umChatList");
        if (!listEl) return;
        updateFolderHighlights();
        const q = searchQuery.trim().toLowerCase();

        if (activeFolder === "archiv") {
          const archFiltered = pdfArchives
            .filter(a => {
              if (!q) return true;
              const hay = [
                a.title,
                a.dateKey,
                a.createdBy,
                a.sha256,
                ...(Array.isArray(a.ticketNumbers) ? a.ticketNumbers : []),
                ...(Array.isArray(a.customerNames) ? a.customerNames : [])
              ].join(" ").toLowerCase();
              return hay.includes(q);
            })
            .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
          updateFilterChipUi(archFiltered.length);
          if (!archFiltered.length) {
            listEl.innerHTML = `<p style="padding:16px;opacity:.75;">Keine PDF-Archive gefunden.</p>`;
            renderArchiveWorkspace();
            return;
          }
          if (!archFiltered.some(a => a.archiveId === selectedArchiveId)) {
            selectedArchiveId = archFiltered[0].archiveId;
          }
          listEl.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:7px 10px;border-bottom:1px solid #d1d5db;font-size:11.5px;flex-wrap:wrap;">
              <strong>🗂 ${archFiltered.length} Archiv-Einträge</strong>
              <button type="button" id="umArchListReloadBtn" class="bs-chip-btn" style="padding:2px 8px;font-size:11px;">↻ Laden</button>
            </div>
            ${archFiltered.map(a => {
              const selected = a.archiveId === selectedArchiveId;
              const dStr = a.createdAt ? new Date(a.createdAt).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" }) : (a.dateKey || "—");
              const msgCnt = Number(a.messageCount || 0);
              return `<div data-um-arch-id="${esc(a.archiveId)}" style="padding:10px;border-bottom:1px solid #d1d5db;cursor:pointer;${selected ? "background:rgba(220,38,38,.09);border-left:3px solid #dc2626;" : ""}">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                  <strong style="font-size:13px;">${esc(a.title || "Archiv")}</strong>
                  <span style="font-size:10px;background:#e5e7eb;color:#111827;border-radius:99px;padding:1px 6px;font-weight:700;">${esc(a.type === "daily_auto" ? "Auto" : "PDF")}</span>
                </div>
                <div style="font-size:11px;opacity:.75;margin-top:3px;">${esc(dStr)} · ${msgCnt} Nachr. · ${esc((a.sha256 || "lokal").slice(0, 8))}</div>
              </div>`;
            }).join("")}`;
          document.getElementById("umArchListReloadBtn")?.addEventListener("click", async () => {
            if (global.FKCloud && typeof global.FKCloud.getTicketPdfArchives === "function") {
              pdfArchives = await global.FKCloud.getTicketPdfArchives(50);
              updateFolderHighlights();
              renderFilteredTicketList();
            }
          });
          listEl.querySelectorAll("[data-um-arch-id]").forEach(row => {
            row.addEventListener("click", () => {
              selectedArchiveId = row.getAttribute("data-um-arch-id") || "";
              renderFilteredTicketList();
            });
          });
          renderArchiveWorkspace();
          return;
        }

        if (activeFolder === "pdf") {
          const pdfFiltered = allTickets
            .filter(tk => ticketMatchesFilters(tk, q))
            .sort((a, b) => Math.max(b.lastMessageTimestamp || 0, b.updatedAt || 0) - Math.max(a.lastMessageTimestamp || 0, a.updatedAt || 0));
          updateFilterChipUi(pdfFiltered.length);
          const selCount = pdfFiltered.filter(tk => selectedPdfTicketKeys.has(ticketKeyOf(tk))).length;
          if (!pdfFiltered.length) {
            listEl.innerHTML = `<p style="padding:16px;opacity:.75;">Keine Tickets für die PDF-Erstellung gefunden.</p>`;
            renderPdfCreatorWorkspace();
            return;
          }
          listEl.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:7px 10px;border-bottom:1px solid #d1d5db;font-size:11.5px;flex-wrap:wrap;">
              <strong>${selCount} / ${pdfFiltered.length} markiert</strong>
              <div style="display:flex;gap:6px;">
                <button type="button" id="umPdfCheckAll" class="bs-chip-btn" style="padding:2px 8px;font-size:11px;">Alle wählen</button>
                <button type="button" id="umPdfUncheckAll" class="bs-chip-btn" style="padding:2px 8px;font-size:11px;">Keine</button>
              </div>
            </div>
            ${pdfFiltered.map(tk => {
              const key = ticketKeyOf(tk);
              const cust = state.customers.find(c => (c.docId || c.uid) === tk.uid);
              const displayName = cust ? getFullName(cust) : (tk.userName && tk.userName !== tk.uid ? tk.userName : "Kunde");
              const stKey = STATUS_META[tk.status] ? tk.status : "offen";
              const stInfo = STATUS_META[stKey];
              const checked = selectedPdfTicketKeys.has(key);
              const createdLabel = tk.createdAt ? new Date(tk.createdAt).toLocaleDateString("de-DE") : "—";
              return `<div data-um-pdf-row="${esc(key)}" style="display:flex;align-items:center;gap:9px;padding:10px;border-bottom:1px solid #d1d5db;cursor:pointer;${checked ? "background:rgba(220,38,38,.08);" : ""}">
                <input type="checkbox" data-um-pdf-check="${esc(key)}" ${checked ? "checked" : ""} style="width:16px;height:16px;cursor:pointer;flex:0 0 auto;">
                <div style="flex:1;min-width:0;">
                  <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                    <strong style="font-size:13px;">${esc(displayName)}</strong>
                    <span style="background:${stInfo.bg};color:#fff;padding:1px 6px;border-radius:99px;font-size:10px;font-weight:700;">${esc(stInfo.label)}</span>
                    ${tk.dsgvoRetention ? `<span style="background:#fee2e2;color:#991b1b;padding:1px 5px;border-radius:99px;font-size:10px;font-weight:700;">DSGVO</span>` : ""}
                  </div>
                  <div style="font-size:11px;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">#${esc(tk.ticketNumber || "Chat")} · Erstellt: ${esc(createdLabel)} · ${esc((cust && cust.city) || "Keine Adresse")}</div>
                </div>
                <button type="button" data-um-pdf-preview="${esc(key)}" title="Einzel-PDF-Vorschau" class="bs-chip-btn" style="padding:4px 8px;font-size:12px;flex:0 0 auto;">📄</button>
              </div>`;
            }).join("")}`;

          document.getElementById("umPdfCheckAll")?.addEventListener("click", () => {
            pdfFiltered.forEach(tk => selectedPdfTicketKeys.add(ticketKeyOf(tk)));
            renderFilteredTicketList();
          });
          document.getElementById("umPdfUncheckAll")?.addEventListener("click", () => {
            selectedPdfTicketKeys.clear();
            renderFilteredTicketList();
          });
          listEl.querySelectorAll("[data-um-pdf-check]").forEach(cb => {
            cb.addEventListener("click", e => e.stopPropagation());
            cb.addEventListener("change", () => {
              const key = cb.getAttribute("data-um-pdf-check");
              if (cb.checked) selectedPdfTicketKeys.add(key);
              else selectedPdfTicketKeys.delete(key);
              renderFilteredTicketList();
            });
          });
          listEl.querySelectorAll("[data-um-pdf-row], [data-um-pdf-preview]").forEach(el => {
            el.addEventListener("click", e => {
              e.stopPropagation();
              const key = el.getAttribute("data-um-pdf-row") || el.getAttribute("data-um-pdf-preview");
              const tk = allTickets.find(x => ticketKeyOf(x) === key);
              if (tk) {
                selectedPdfTicketKeys.add(key);
                generatePdfForTickets([tk], { type: "single", modeLabel: "Einzel-Ticket-Vorschau" });
              }
            });
          });
          renderPdfCreatorWorkspace();
          return;
        }

        const filtered = allTickets.filter(tk => {
          const st = STATUS_META[tk.status] ? tk.status : "offen";
          if (activeFolder !== "alle" && st !== activeFolder) return false;
          return ticketMatchesFilters(tk, q);
        }).sort((a, b) => Math.max(b.lastMessageTimestamp || 0, b.updatedAt || 0) - Math.max(a.lastMessageTimestamp || 0, a.updatedAt || 0));

        updateFilterChipUi(filtered.length);

        if (!filtered.length) {
          const hasFilter = !!q || activeTypeFilters.size > 0;
          const emptyLabel = hasFilter
            ? (isIndexingMsgs ? "Durchsuche Nachrichten in allen Tickets…" : "Keine passenden Tickets für Suche/Filter in diesem Reiter gefunden.")
            : activeFolder === "offen"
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
          const cd = stKey !== "erledigt" ? countdownFor(tk, Date.now()) : null;
          const unreadPill = Number(tk.unreadByAdmin || 0) > 0
            ? `<span style="background:#dc2626;color:#fff;border-radius:99px;padding:1px 6px;font-size:10px;font-weight:700;">${tk.unreadByAdmin} neu</span>` : "";
          const stStats = getTicketSearchStats(tk, q);
          const attachBadges = [
            stStats.mediaCount ? `<span style="background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe;border-radius:999px;padding:0 5px;font-size:10px;font-weight:700;">🖼 ${stStats.indexed ? stStats.mediaCount : ""}</span>` : "",
            stStats.voiceCount ? `<span style="background:#fef3c7;color:#92400e;border:1px solid #fde68a;border-radius:999px;padding:0 5px;font-size:10px;font-weight:700;">🎤 ${stStats.indexed ? stStats.voiceCount : ""}</span>` : "",
            stStats.pdfCount ? `<span style="background:#f3e8ff;color:#6b21a8;border:1px solid #e9d5ff;border-radius:999px;padding:0 5px;font-size:10px;font-weight:700;">📄 ${stStats.indexed ? stStats.pdfCount : ""}</span>` : ""
          ].filter(Boolean).join("");
          const firstMatchedMsg = q && stStats.matchingMsgs.length
            ? (stStats.matchingMsgs.find(m => !m.isSystemMessage) || stStats.matchingMsgs[0])
            : null;
          const previewHtml = firstMatchedMsg
            ? `<span style="color:#92400e;font-weight:700;">🔍 ${stStats.matchingMsgs.length} Treffer:</span> ${highlightEscapedHtml(buildMatchSnippet(firstMatchedMsg.text || firstMatchedMsg.staffName || firstMatchedMsg.sender || "", q), searchQuery.trim())}`
            : highlightEscapedHtml(tk.lastMessageText || tk.subject || "", searchQuery.trim());
          return `<div data-um-ticket-key="${esc(key)}" style="padding:12px 150px 12px 12px;border-bottom:2px solid ${isSel ? "#dc2626" : "#9ca3af"};${isSel ? "border-top:2px solid #dc2626;background:#fef2f2;" : ""}cursor:pointer;position:relative;">
            <div style="display:flex;gap:10px;align-items:center;">
              <span data-um-chat-open-cust="${esc(tk.uid || "")}" title="Nutzerverwaltung öffnen" style="cursor:pointer;display:inline-flex;flex:0 0 auto;">${avatar}</span>
              <div style="min-width:0;flex:1;">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <strong>${highlightEscapedHtml(displayName, searchQuery.trim())}</strong>
                  <span style="background:${stInfo.bg};color:#fff;padding:1px 7px;border-radius:99px;font-size:10px;font-weight:700;">${esc(stInfo.label)}</span>
                  ${unreadPill}
                  ${attachBadges}
                </div>
                <div style="font-size:11px;opacity:.7;margin-top:1px;">#${highlightEscapedHtml(tk.ticketNumber || "Chat", searchQuery.trim())}${tk.assignedTo ? ` · 👤 ${esc(tk.assignedTo)}` : ""}</div>
                <div style="opacity:.88;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px;">${previewHtml}</div>
              </div>
            </div>
            ${cd && cd.isOpenReal ? `
            <div data-um-list-cd-wrap="${esc(key)}" style="margin-top:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:10px;color:#854d0e;font-weight:700;margin-bottom:3px;">
                <span data-um-list-cd-rem="${esc(key)}">${cd.isExpired ? "Wird geschlossen…" : `Noch ${esc(cd.remainingLabel)}`}</span>
                <span data-um-list-cd-exp="${esc(key)}" style="opacity:.85;font-weight:500;">bis ${esc(cd.expiresAtCompact)}</span>
              </div>
              <div style="width:100%;height:5px;border-radius:999px;background:rgba(148,163,184,.28);overflow:hidden;">
                <div data-um-list-cd-bar="${esc(key)}" style="height:100%;width:${cd.percent.toFixed(4)}%;border-radius:999px;background:linear-gradient(90deg,#eab308,#facc15);transition:width .35s linear;"></div>
              </div>
            </div>` : ""}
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

        resolveAvatarImages(listEl);
        listEl.querySelectorAll("[data-um-chat-open-cust]").forEach(avEl => {
          avEl.addEventListener("click", async e => {
            e.stopPropagation();
            const targetUid = avEl.getAttribute("data-um-chat-open-cust");
            if (!targetUid) return;
            let found = state.customers.find(c => (c.docId || c.uid) === targetUid || c.uid === targetUid);
            if (!found && global.FKCloud && typeof global.FKCloud.fetchUserProfile === "function") {
              found = await global.FKCloud.fetchUserProfile(targetUid).catch(() => null);
            }
            if (found) openCustomerModal(found, ctx);
            else showToast("Kundenkonto wurde noch nicht geladen.", true);
          });
        });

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
        const openTicketInfoView = async tk => {
          const detail = document.getElementById("umChatDetail");
          if (!detail || !tk) return;
          if (typeof state.unsubTicketDetail === "function") { try { state.unsubTicketDetail(); } catch (_) {} state.unsubTicketDetail = null; }
          selectedTicketKey = ticketKeyOf(tk);
          isDetailInfoView = true;
          renderFilteredTicketList();

          const stKey = STATUS_META[tk.status] ? tk.status : "offen";
          const cdInfo = countdownFor(tk, Date.now());
          const autoCloseInfo = stKey === "erledigt"
            ? ((tk.autoClosed || tk.closedReason === "auto_inactivity_48h")
              ? "Automatisch nach 48 Std. Inaktivität geschlossen"
              : "Inaktiv (Ticket bereits geschlossen)")
            : (cdInfo && cdInfo.isOpenReal
              ? `${cdInfo.isExpired ? "Abgelaufen · Wird geschlossen" : `Noch ${cdInfo.remainingLabel}`} (Ablauf: ${cdInfo.expiresAtFull})`
              : "Kein Ticket-Countdown (Legacy-Chat)");
          const cust = state.customers.find(c => (c.docId || c.uid) === tk.uid);
          const displayName = cust ? getFullName(cust) : (tk.userName || "Kunde");
          const cachedMsgs = loadedMsgsByTicketKey.get(ticketKeyOf(tk)) || [];
          let dsgvoLocked = !!(tk.dsgvoRetention || isLocalDsgvoText(tk.lastMessageText) || isLocalDsgvoText(tk.subject) || cachedMsgs.some(m => isLocalDsgvoText(m && m.text)));
          let dsgvoReason = dsgvoLocked ? "DSGVO-Aufbewahrungspflicht gesetzt" : "";

          const isCurrentAdmin = !!(ctx && ctx.currentUser && (ctx.currentUser.isAdmin || ctx.currentUser.role !== "staff"));
          const renderInfoHtml = () => {
            const deleteBlockedByDsgvo = dsgvoLocked && !isCurrentAdmin;
            detail.innerHTML = `
              <div style="flex:0 0 auto;border-bottom:1px solid #e5e7eb;padding-bottom:8px;margin-bottom:8px;">
                <h3 style="margin:0;">Ticket-Info #${esc(tk.ticketNumber || "Chat")}</h3>
              </div>
              <div style="flex:1 1 auto;min-height:0;overflow-y:auto;padding-right:2px;">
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
                    ["Auto-Schließung", esc(autoCloseInfo)],
                    ["DSGVO-Aufbewahrung", dsgvoLocked
                      ? `<span style="color:#991b1b;font-weight:700;">🔒 Aktiv (${esc(dsgvoReason || "Muss gespeichert werden")})${isCurrentAdmin ? " · Admin-Löschung im Test möglich" : ""}</span>`
                      : `<span style="opacity:.8;">Keine DSGVO-Meldung gesetzt (Einstellung über Schnellauswahl im Chat)</span>`],
                    ["Automatische E-Mail-Kopie", (() => {
                      const mailAddr = (cust && cust.email) || tk.customerEmail || "";
                      const activeMail = !!((cust && typeof cust.kundenserviceEmailCopy === "boolean" ? cust.kundenserviceEmailCopy : tk.emailCopyEnabled) && mailAddr && mailAddr.includes("@"));
                      return activeMail
                        ? `<span style="color:#166534;font-weight:700;">Aktiv → ${esc(mailAddr)} (vom Kunden im Chat-Menü gewählt)</span>`
                        : `<span style="opacity:.8;">Aus (vom Kunden nicht aktiviert)</span>`;
                    })()],
                    ["Kanal", "App Kundenservice-Ticket"]
                  ].map(([k, v]) => `<tr><td style="border:1px solid #d1d5db;padding:9px;font-weight:700;width:170px;">${k}</td><td style="border:1px solid #d1d5db;padding:9px;">${v}</td></tr>`).join("")}
                </table>
              </div>
              <div style="flex:0 0 auto;margin-top:10px;padding:12px 2px 2px;border-top:1px solid #e5e7eb;display:flex;gap:10px;align-items:center;flex-wrap:wrap;box-sizing:border-box;">
                <button type="button" id="umBackToTicketChat" class="onboarding-btn-primary wt-preview-btn" style="box-sizing:border-box;">Zurück zum Ticket-Chat</button>
                <button type="button" id="umExportSingleTicketPdfBtn" class="bs-chip-btn" style="padding:10px 14px;border-radius:10px;font-weight:700;font-size:13px;box-sizing:border-box;">📄 Als PDF</button>
                <button type="button" id="umDeleteTicketChatBtn" ${deleteBlockedByDsgvo ? `disabled title="Aufgrund der Datenschutzgrundverordnung (DSGVO) gesperrt"` : (dsgvoLocked && isCurrentAdmin ? `title="DSGVO-Schutz aktiv – Admin kann im Testdurchlauf trotzdem löschen"` : "")} style="padding:10px 16px;border-radius:10px;font-weight:700;font-size:13px;box-sizing:border-box;border:1px solid ${deleteBlockedByDsgvo ? "#9ca3af" : "#dc2626"};background:${deleteBlockedByDsgvo ? "#d1d5db" : "#fee2e2"};color:${deleteBlockedByDsgvo ? "#6b7280" : "#991b1b"};cursor:${deleteBlockedByDsgvo ? "not-allowed" : "pointer"};opacity:${deleteBlockedByDsgvo ? ".65" : "1"};">🗑 Diesen Chat löschen</button>
              </div>`;

            document.getElementById("umBackToTicketChat")?.addEventListener("click", () => openTicketDetail(tk));
            document.getElementById("umExportSingleTicketPdfBtn")?.addEventListener("click", async () => {
              const btn = document.getElementById("umExportSingleTicketPdfBtn");
              if (btn) { btn.disabled = true; btn.textContent = "Erstelle PDF…"; }
              try {
                const entry = await fetchTicketBundleForPdf(tk);
                const blob = global.FKCloud && typeof global.FKCloud.generateTicketArchivePdfBlob === "function"
                  ? global.FKCloud.generateTicketArchivePdfBlob([entry], {
                      company: companyProfile,
                      generatedBy: staffActorName,
                      modeLabel: "Einzel-Ticket-Export",
                      documentRef: "TK-" + String(tk.ticketNumber || "Chat").replace(/[^A-Za-z0-9_-]/g, "")
                    })
                  : null;
                if (blob) {
                  triggerPdfBlobDownload(blob, `Ticket_${String(tk.ticketNumber || "Chat").replace(/[^A-Za-z0-9_-]/g, "_")}.pdf`);
                  showToast(`✓ Ticket #${tk.ticketNumber || "Chat"} als PDF heruntergeladen.`);
                }
              } finally {
                if (btn) { btn.disabled = false; btn.textContent = "📄 Als PDF"; }
              }
            });
            document.getElementById("umDeleteTicketChatBtn")?.addEventListener("click", async () => {
              if (deleteBlockedByDsgvo) return;
              const askMsg = (dsgvoLocked && isCurrentAdmin)
                ? `⚠ DSGVO-Aufbewahrung ist aktiv! Als Admin im Testdurchlauf diesen Chat (#${tk.ticketNumber || "Legacy-Chat"}) trotzdem dauerhaft löschen?`
                : `Möchtest du diesen Chat (#${tk.ticketNumber || "Legacy-Chat"}) wirklich dauerhaft löschen?`;
              if (!confirm(askMsg)) return;
              const delBtn = document.getElementById("umDeleteTicketChatBtn");
              if (delBtn) { delBtn.disabled = true; delBtn.textContent = "Wird gelöscht…"; }
              try {
                if (global.FKCloud && typeof global.FKCloud.deleteSupportTicketChat === "function") {
                  const res = await global.FKCloud.deleteSupportTicketChat(tk, { forceAdminOverride: isCurrentAdmin });
                  if (res && !res.ok && res.reason === "dsgvo_protected") {
                    dsgvoLocked = true;
                    dsgvoReason = res.message || "Datenschutzgrundverordnung (DSGVO)";
                    renderInfoHtml();
                    showToast("Dieser Chat ist durch die DSGVO-Meldung vor dem Löschen geschützt.", true);
                    return;
                  }
                }
                const targetKey = ticketKeyOf(tk);
                allTickets = allTickets.filter(x => ticketKeyOf(x) !== targetKey);
                loadedMsgsByTicketKey.delete(targetKey);
                indexedStampByTicketKey.delete(targetKey);
                closeTicketDetailPane();
                renderFilteredTicketList();
                showToast(`✓ Chat (#${tk.ticketNumber || "Legacy-Chat"}) gelöscht.`);
              } catch (err) {
                if (delBtn) { delBtn.disabled = false; delBtn.textContent = "🗑 Diesen Chat löschen"; }
                alert("Löschen fehlgeschlagen: " + (err.message || err));
              }
            });
          };

          renderInfoHtml();
          if (!dsgvoLocked && global.FKCloud && typeof global.FKCloud.checkTicketDsgvoRetention === "function") {
            const checkRes = await global.FKCloud.checkTicketDsgvoRetention(tk);
            if (checkRes && checkRes.locked && isDetailInfoView && selectedTicketKey === ticketKeyOf(tk)) {
              tk.dsgvoRetention = true;
              dsgvoLocked = true;
              dsgvoReason = checkRes.reasonText || "Datenschutzgrundverordnung (DSGVO)";
              renderInfoHtml();
            }
          }
        };

        listEl.querySelectorAll("[data-um-tk-info]").forEach(btn => {
          btn.addEventListener("click", e => {
            e.stopPropagation();
            const key = btn.getAttribute("data-um-tk-info");
            const tk = allTickets.find(x => ticketKeyOf(x) === key);
            if (tk) openTicketInfoView(tk);
          });
        });
        listEl.querySelectorAll("[data-um-tk-close]").forEach(btn => {
          btn.addEventListener("click", async e => {
            e.stopPropagation();
            const key = btn.getAttribute("data-um-tk-close");
            const tk = allTickets.find(x => ticketKeyOf(x) === key);
            if (!tk || !tk.ticketId || !global.FKCloud.updateSupportTicketStatus) return;
            const prevStatus = STATUS_META[tk.status] ? tk.status : "offen";
            const nextStatus = prevStatus === "erledigt" ? "offen" : "erledigt";
            try {
              await global.FKCloud.updateSupportTicketStatus(tk.ticketId, nextStatus, {
                actorName: staffActorName,
                ticketNumber: tk.ticketNumber,
                chatId: tk.chatId,
                addSystemMessage: true
              });
              const nowMs = Date.now();
              if (prevStatus === "erledigt" && nextStatus !== "erledigt") {
                tk.lastActivityAt = nowMs;
                tk.autoClosed = false;
                tk.closedReason = "";
                tk.closedAt = 0;
                tk.closedBy = "";
              } else if (nextStatus === "erledigt") {
                tk.closedAt = nowMs;
                tk.closedBy = staffActorName;
                tk.autoClosed = false;
                tk.closedReason = "manual_staff";
              }
              tk.status = nextStatus;
              tk.updatedAt = nowMs;
              renderFilteredTicketList();
              if (ticketKeyOf(tk) === selectedTicketKey && !isDetailInfoView) {
                openTicketDetail(tk);
              }
            } catch (err) {
              alert("Fehler: " + (err.message || err));
            }
          });
        });
      };

      box.querySelectorAll("[data-um-chat-cat]").forEach(el => {
        el.addEventListener("click", () => {
          activeFolder = el.getAttribute("data-um-chat-cat") || "offen";
          closeTicketDetailPane();
          renderFilteredTicketList();
          ensureTicketMessagesIndexed(activeFolder);
        });
      });
      box.querySelectorAll("[data-um-tk-filter]").forEach(btn => {
        btn.addEventListener("click", () => {
          const key = btn.getAttribute("data-um-tk-filter");
          if (key === "all") {
            activeTypeFilters.clear();
          } else if (activeTypeFilters.has(key)) {
            activeTypeFilters.delete(key);
          } else {
            activeTypeFilters.add(key);
          }
          renderFilteredTicketList();
          ensureTicketMessagesIndexed(activeFolder);
        });
      });
      document.getElementById("umTicketSearchClear")?.addEventListener("click", () => {
        searchQuery = "";
        const inp = document.getElementById("umTicketSearch");
        if (inp) { inp.value = ""; inp.focus(); }
        renderFilteredTicketList();
        if (typeof activeDetailRefreshCb === "function") activeDetailRefreshCb();
      });
      document.getElementById("umTicketSearch")?.addEventListener("input", e => {
        searchQuery = e.target.value || "";
        renderFilteredTicketList();
        if (typeof activeDetailRefreshCb === "function") activeDetailRefreshCb();
        ensureTicketMessagesIndexed(activeFolder);
      });

      const onTicketsLoaded = list => {
        allTickets = Array.isArray(list) ? list : [];
        sweepExpiredTickets();
        if (state.pendingOpenTicketId) {
          const wanted = state.pendingOpenTicketId;
          const jumpTk = allTickets.find(x => x.ticketId === wanted || x.chatId === wanted);
          if (jumpTk) {
            state.pendingOpenTicketId = "";
            activeFolder = "alle";
            renderFilteredTicketList();
            openTicketDetail(jumpTk);
            ensureTicketMessagesIndexed(activeFolder);
            return;
          }
        }
        renderFilteredTicketList();
        ensureTicketMessagesIndexed(activeFolder);
        maybeRunDailyTicketPdfSchedule();
        if (selectedTicketKey && !isDetailInfoView && activeFolder !== "pdf" && activeFolder !== "archiv") {
          const activeTk = allTickets.find(x => ticketKeyOf(x) === selectedTicketKey);
          if (activeTk) {
            const nextSt = STATUS_META[activeTk.status] ? activeTk.status : "offen";
            const nextAssigned = activeTk.assignedTo || "";
            if (nextSt !== selectedTicketStatus || nextAssigned !== selectedTicketAssignedTo) {
              openTicketDetail(activeTk);
            } else {
              updateLiveCountdownBars();
            }
          }
        }
      };

      if (global.FKCloud) {
        Promise.all([
          typeof global.FKCloud.getCompanyProfile === "function" ? global.FKCloud.getCompanyProfile().catch(() => null) : Promise.resolve(null),
          typeof global.FKCloud.getTicketPdfSchedule === "function" ? global.FKCloud.getTicketPdfSchedule().catch(() => null) : Promise.resolve(null),
          typeof global.FKCloud.getTicketPdfArchives === "function" ? global.FKCloud.getTicketPdfArchives(25).catch(() => []) : Promise.resolve([])
        ]).then(([comp, sched, archs]) => {
          if (!box.isConnected) return;
          if (comp) {
            companyProfile = Object.assign({}, companyProfile, comp);
            try { localStorage.setItem(COMPANY_PROFILE_LS_KEY, JSON.stringify(companyProfile)); } catch (_) {}
          }
          if (sched) pdfSchedule = Object.assign({}, pdfSchedule, sched);
          if (Array.isArray(archs)) pdfArchives = archs;
          updateFolderHighlights();
          maybeRunDailyTicketPdfSchedule();
          if (activeFolder === "pdf") renderPdfCreatorWorkspace();
          else if (activeFolder === "archiv") renderFilteredTicketList();
        });
      }
      const onCompanyUpdated = ev => {
        if (!box.isConnected) {
          window.removeEventListener("fk-company-profile-updated", onCompanyUpdated);
          return;
        }
        if (ev && ev.detail) {
          companyProfile = Object.assign({}, companyProfile, ev.detail);
          if (activeFolder === "pdf") renderPdfCreatorWorkspace();
        }
      };
      window.addEventListener("fk-company-profile-updated", onCompanyUpdated);
      if (typeof state.unsubCompanyProfile === "function") {
        try { state.unsubCompanyProfile(); } catch (_) {}
        state.unsubCompanyProfile = null;
      }
      if (global.FKCloud && typeof global.FKCloud.subscribeCompanyProfile === "function") {
        state.unsubCompanyProfile = global.FKCloud.subscribeCompanyProfile(comp => {
          if (!box.isConnected) {
            if (typeof state.unsubCompanyProfile === "function") {
              try { state.unsubCompanyProfile(); } catch (_) {}
              state.unsubCompanyProfile = null;
            }
            return;
          }
          if (comp) {
            companyProfile = Object.assign({}, companyProfile, comp);
            try { localStorage.setItem(COMPANY_PROFILE_LS_KEY, JSON.stringify(companyProfile)); } catch (_) {}
            if (activeFolder === "pdf") renderPdfCreatorWorkspace();
          }
        });
      }

      if (global.FKCloud && typeof global.FKCloud.subscribeKundenserviceTickets === "function") {
        state.unsubTicketList = global.FKCloud.subscribeKundenserviceTickets(onTicketsLoaded);
      } else if (global.FKCloud && typeof global.FKCloud.getKundenserviceTickets === "function") {
        global.FKCloud.getKundenserviceTickets().then(onTicketsLoaded).catch(() => {});
      }
    };
  }

  function renderWarnings(container, ctx) {
    state.activeView = "warnungen";
    state.activeContainer = container;
    state.activeCtx = ctx || {};
    const redList = state.customers
      .filter(c => Number(c.openPayments || 0) > 0)
      .sort((a, b) => (Number(b.openPayments || 0) - Number(a.openPayments || 0)) || getFullName(a).localeCompare(getFullName(b), "de"));
    const yellowList = state.customers
      .filter(c => !!(c.accountStatusConflict || getCustomerStatusKey(c) === "unmigrated"))
      .sort((a, b) => getFullName(a).localeCompare(getFullName(b), "de"));
    const allReports = Array.isArray(state.commentReports) ? state.commentReports : [];
    const openReports = allReports.filter(r => !r.status || r.status === "open");
    const closedReports = allReports.filter(r => r.status && r.status !== "open").slice(0, 15);
    const mig = state.migration;
    const usersSyncLbl = `Quelle: Cloud (users) · Stand: ${formatTs(state.lastSyncAt || Date.now())}`;
    const reportsSyncLbl = `Quelle: ${state.commentReportsMeta.source || "Cloud (experience_comment_reports)"} · Stand: ${formatTs(state.commentReportsMeta.syncedAt || Date.now())}`;

    const buildWarnTableHtml = (tableId, wrapId, topScrollId, colAttr, resizeAttr, colDefs, rowsHtml) => `
      <div id="${topScrollId}" class="um-top-scroll" style="display:none;overflow-x:auto;overflow-y:hidden;margin-bottom:6px;"><div style="height:1px;"></div></div>
      <div class="um-table-wrap" id="${wrapId}">
        <table class="um-table um-table-grid" id="${tableId}" style="table-layout:fixed;width:100%;border-collapse:collapse;">${TABLE_GRID_CSS}
          <colgroup>
            ${colDefs.map(cd => `<col ${colAttr}="${esc(cd.key)}" style="width:${cd.width}px;">`).join("")}
          </colgroup>
          <thead>
            <tr>
              ${colDefs.map((cd, i) => `<th ${i === colDefs.length - 1 ? 'class="um-col-actions" style="text-align:left;"' : 'style="position:relative;"'}>${esc(cd.label)}${i < colDefs.length - 1 ? resizeHandleHtml(resizeAttr, cd.key) : ""}</th>`).join("")}
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

    const redCols = [
      { key: "name", label: "Kunde", width: 290 },
      { key: "status", label: "Status", width: 145 },
      { key: "betrag", label: "Offene Zahlung", width: 150 },
      { key: "studio", label: "Studio & Tarif", width: 200 },
      { key: "kontakt", label: "Kontakt", width: 220 },
      { key: "verwalten", label: "Verwalten", width: 170 }
    ];
    const yellowCols = [
      { key: "name", label: "Kunde", width: 290 },
      { key: "status", label: "Status", width: 155 },
      { key: "grund", label: "Konflikt-Grund", width: 250 },
      { key: "studio", label: "Studio & Tarif", width: 185 },
      { key: "kontakt", label: "Kontakt", width: 210 },
      { key: "verwalten", label: "Verwalten", width: 220 }
    ];
    const reportCols = [
      { key: "zeit", label: "Gemeldet am", width: 155 },
      { key: "grund", label: "Grund & Melder", width: 210 },
      { key: "kommentar", label: "Kommentar-Inhalt", width: 320 },
      { key: "beitrag", label: "Beitrag / Autor", width: 200 },
      { key: "verwalten", label: "Aktionen", width: 250 }
    ];

    const warnSummary = getWarningCounts();
    const vmWarn = warnSummary.vmStats || { newCalls: 0, missedCalls: 0, callbacksDue: 0, onlineProviders: 0, statusLabel: "Bereit, Live-Verbindung braucht Einrichtung", source: "Cloud (voicemail_tickets)", syncedAt: 0, error: "" };
    const payWarn = warnSummary.payStats || { openCount: 0, openAmount: 0, failedCount: 0, activeProviders: 0, source: "Cloud (payment_transactions)", syncedAt: 0, error: "" };
    const hasFinRight = !!(global.FKCloud && typeof global.FKCloud.hasFinanceRight === "function" && global.FKCloud.hasFinanceRight(ctx && ctx.currentUser));

    const listenerErrorsHtml = [
      state.live.error ? `<div class="um-empty-state" role="alert" style="border:1px solid #dc2626;background:rgba(220,38,38,.12);color:#dc2626;padding:10px 14px;margin-bottom:10px;text-align:left;"><strong>Listener-Fehler (users):</strong> ${esc(state.live.error)} · Stand: ${esc(formatTs(Date.now()))}</div>` : "",
      state.commentReportsMeta.error ? `<div class="um-empty-state" role="alert" style="border:1px solid #dc2626;background:rgba(220,38,38,.12);color:#dc2626;padding:10px 14px;margin-bottom:10px;text-align:left;"><strong>Listener-Fehler (experience_comment_reports):</strong> ${esc(state.commentReportsMeta.error)} · Stand: ${esc(formatTs(state.commentReportsMeta.syncedAt || Date.now()))}</div>` : "",
      vmWarn.error ? `<div class="um-empty-state" role="alert" style="border:1px solid #dc2626;background:rgba(220,38,38,.12);color:#dc2626;padding:10px 14px;margin-bottom:10px;text-align:left;"><strong>Listener-Fehler (voicemail_tickets):</strong> ${esc(vmWarn.error)} · Stand: ${esc(formatTs(vmWarn.syncedAt || Date.now()))}</div>` : "",
      payWarn.error ? `<div class="um-empty-state" role="alert" style="border:1px solid #dc2626;background:rgba(220,38,38,.12);color:#dc2626;padding:10px 14px;margin-bottom:10px;text-align:left;"><strong>Listener-Fehler (payment_transactions):</strong> ${esc(payWarn.error)} · Stand: ${esc(formatTs(payWarn.syncedAt || Date.now()))}</div>` : ""
    ].join("");

    container.innerHTML = `
      <div class="webseite-view um-view">
        <div class="ac-hero-head">
          <div>
            <h2>Warnungen</h2>
            <p class="webseite-subtitle">Gemeldete Kommentare: ${openReports.length} offen (${reportsSyncLbl}) · Offene Zahlungen: ${redList.length} · Verpasste Anrufe / fällige Rückrufe: ${Number(vmWarn.missedCalls || 0) + Number(vmWarn.callbacksDue || 0)} · Kontostatus-Konflikte: ${yellowList.length} (${usersSyncLbl}).</p>
          </div>
          <div class="ac-head-actions">
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="umWarnRefreshBtn">Aktualisieren</button>
          </div>
        </div>
        ${listenerErrorsHtml}
        ${mig.summary ? `<p style="opacity:.8;">Migration: ${mig.summary.checked} User geprüft, ${mig.summary.migrated} angepasst · aktuell ${state.customers.length} User gesamt (${esc(usersSyncLbl)}).</p>` : ""}

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;margin:14px 0 18px;">
          <div style="padding:14px 16px;border-radius:12px;border:1px solid ${(Number(vmWarn.missedCalls || 0) + Number(vmWarn.callbacksDue || 0)) > 0 ? "#dc2626" : "#d1d5db"};background:${(Number(vmWarn.missedCalls || 0) + Number(vmWarn.callbacksDue || 0)) > 0 ? "rgba(220,38,38,0.06)" : "#f9fafb"};">
            <div style="font-size:12px;font-weight:700;color:#dc2626;text-transform:uppercase;">Anrufbeantworter &amp; Rückrufe</div>
            <div style="font-size:15px;font-weight:800;margin:4px 0;">Verpasste Anrufe: ${Number(vmWarn.missedCalls || 0)} · Rückruf fällig: ${Number(vmWarn.callbacksDue || 0)}</div>
            <div style="font-size:12px;opacity:.85;margin-bottom:8px;">Status: <strong>${esc(vmWarn.onlineProviders > 0 ? "Online" : (vmWarn.statusLabel || "Offline / Einrichtung nötig"))}</strong> · Quelle: ${esc(vmWarn.source || "Cloud (voicemail_tickets)")} · Stand: ${esc(formatTs(vmWarn.syncedAt))}</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="um-act-btn" data-um-warn-jump="nutzer-anruf">Anrufbeantworter öffnen</button>
              <button type="button" class="um-act-btn" data-um-warn-jump="nutzer-rueckrufe">Rückrufe öffnen</button>
            </div>
          </div>
          ${hasFinRight ? `
          <div style="padding:14px 16px;border-radius:12px;border:1px solid ${(Number(payWarn.openCount || 0) + Number(payWarn.failedCount || 0)) > 0 ? "#dc2626" : "#d1d5db"};background:${(Number(payWarn.openCount || 0) + Number(payWarn.failedCount || 0)) > 0 ? "rgba(220,38,38,0.06)" : "#f9fafb"};">
            <div style="font-size:12px;font-weight:700;color:#dc2626;text-transform:uppercase;">Bezahlung &amp; Offene Posten</div>
            <div style="font-size:15px;font-weight:800;margin:4px 0;">Offene Posten: ${Number(payWarn.openCount || 0)} · Fehlgeschlagen: ${Number(payWarn.failedCount || 0)}</div>
            <div style="font-size:12px;opacity:.85;margin-bottom:8px;">Anbieter aktiv: ${Number(payWarn.activeProviders || 0)} · Quelle: ${esc(payWarn.source || "Cloud (payment_transactions)")} · Stand: ${esc(formatTs(payWarn.syncedAt))}</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="um-act-btn" data-um-warn-jump="bezahlung-mahnwesen">Offene Posten &amp; Mahnwesen</button>
              <button type="button" class="um-act-btn" data-um-warn-jump="bezahlung-anbieter">Bezahlungstool einrichten</button>
            </div>
          </div>
          ` : ""}
        </div>

        <h3 style="color:#dc2626;margin:16px 0 8px;">Gemeldete Community-Kommentare (${openReports.length} offen / ${allReports.length} gesamt · ${esc(reportsSyncLbl)})</h3>
        ${openReports.length ? buildWarnTableHtml("umWarnReportsTable", "umWarnReportsWrap", "umWarnReportsTopScroll", "data-um-wrepcol", "data-um-wrepresize", reportCols, openReports.map(r => `
            <tr>
              <td>
                <div class="um-cell-strong">${esc(formatTs(r.timestamp))}</div>
                <div class="um-cell-sub">Status: Offen</div>
              </td>
              <td>
                <div class="um-cell-strong" style="color:#dc2626;">${esc(r.reason || "Unangemessener Inhalt")}</div>
                <div class="um-cell-sub">Melder: ${esc(r.reporterName || r.reporterUid || "Mitglied")}</div>
                ${r.note ? `<div class="um-cell-sub">Hinweis: ${esc(r.note)}</div>` : ""}
              </td>
              <td>
                <div class="um-cell-strong">${esc(r.commentAuthorName || "Mitglied")}</div>
                <div class="um-cell-sub" style="white-space:pre-wrap;word-break:break-word;">${esc(r.commentText || (r.commentMediaType && r.commentMediaType !== "none" ? `Medien-Kommentar (${r.commentMediaType})` : "(kein Text)"))}</div>
                ${r.commentMediaUrl ? `<div class="um-cell-sub">Medium (${esc(r.commentMediaType || "media")}): <a href="${esc(r.commentMediaUrl)}" target="_blank" rel="noopener">Öffnen</a></div>` : ""}
              </td>
              <td>
                <div class="um-cell-strong">${esc(r.postAuthorName || "Community-Beitrag")}</div>
                <div class="um-cell-sub">${esc((r.postCaption || "").slice(0, 90) || `Beitrag-ID: ${r.postId || "—"}`)}</div>
              </td>
              <td class="um-col-actions" style="text-align:left;">
                <div class="um-row-actions" style="justify-content:flex-start;flex-wrap:wrap;gap:6px;">
                  <button type="button" class="um-act-btn is-ok" data-um-rep-resolve="${esc(r.id)}">Als geprüft erledigen</button>
                  <button type="button" class="um-act-btn is-danger" data-um-rep-remove="${esc(r.id)}">Kommentar entfernen</button>
                </div>
              </td>
            </tr>
          `).join("")) : `<div class="um-table-wrap"><div class="um-empty-state"><p><strong>Keine offenen Kommentar-Meldungen</strong></p><p>Aktuell liegen keine offenen Community-Meldungen vor (${esc(reportsSyncLbl)}).</p></div></div>`}
        ${closedReports.length ? `<p style="opacity:.75;font-size:12px;margin:6px 0 0;">Zuletzt bearbeitete Meldungen: ${closedReports.length} (${esc(reportsSyncLbl)}).</p>` : ""}

        <h3 style="color:#dc2626;margin:22px 0 8px;">Dringend – Offene Zahlungen (${redList.length} · ${esc(usersSyncLbl)})</h3>
        ${redList.length ? buildWarnTableHtml("umWarnRedTable", "umWarnRedWrap", "umWarnRedTopScroll", "data-um-wrcol", "data-um-wrresize", redCols, redList.map(c => {
          const cid = c.docId || c.uid;
          const st = getCustomerStatusKey(c);
          return `
            <tr>
              <td>
                <div class="um-user-cell">
                  <span data-um-cedit="${esc(cid)}" title="Nutzerverwaltung öffnen" style="cursor:pointer;display:inline-flex;align-items:center;">${avatarHtml(c, 40)}</span>
                  <div>
                    <div class="um-user-name">${esc(getFullName(c))}</div>
                    <div class="um-user-sub">${esc(c.profileName || c.view_username || c.save_username)} · Login-ID: <code>${esc(c.save_username || "—")}</code> · <span class="um-uid-chip">${esc(c.uid)}</span></div>
                  </div>
                </div>
              </td>
              <td>
                <div class="um-badge-stack">
                  <span class="um-status-pill is-${st}">${esc(getCustomerStatusLabel(st))}</span>
                  <span class="um-status-pill is-blocked">Offene Zahlung</span>
                </div>
              </td>
              <td><strong style="color:#dc2626;">${formatEuro(c.openPayments)}</strong></td>
              <td>
                <div class="um-cell-strong">${esc(c.favStudio || c.favoriteStudio || "—")}</div>
                <div class="um-cell-sub">${esc(c.membershipTier || c.contract || "Kein Vertrag")}</div>
              </td>
              <td>
                <div class="um-cell-strong">${esc(c.email || "—")}</div>
                <div class="um-cell-sub">${esc(c.phoneMobile || c.phoneLandline || "Kein Telefon")}</div>
              </td>
              <td class="um-col-actions" style="text-align:left;">
                <div class="um-row-actions" style="justify-content:flex-start;">
                  <button type="button" class="um-act-btn" data-um-cedit="${esc(cid)}">Öffnen</button>
                </div>
              </td>
            </tr>
          `;
        }).join("")) : `<div class="um-table-wrap"><div class="um-empty-state"><p><strong>Keine dringenden Zahlungs-Warnungen</strong></p><p>Alle Zahlungen sind ausgeglichen.</p></div></div>`}

        <h3 style="color:#a16207;margin:24px 0 8px;">Anschauen – Kontostatus-Konflikte (${yellowList.length} · ${esc(usersSyncLbl)})</h3>
        ${yellowList.length ? buildWarnTableHtml("umWarnYellowTable", "umWarnYellowWrap", "umWarnYellowTopScroll", "data-um-wycol", "data-um-wyresize", yellowCols, yellowList.map(c => {
          const cid = c.docId || c.uid;
          const st = getCustomerStatusKey(c);
          const confirmSt = (st === "member" || st === "prospect" || st === "guest" || st === "former_member") ? st : "prospect";
          return `
            <tr class="is-conflict-row">
              <td>
                <div class="um-user-cell">
                  <span data-um-cedit="${esc(cid)}" title="Nutzerverwaltung öffnen" style="cursor:pointer;display:inline-flex;align-items:center;">${avatarHtml(c, 40)}</span>
                  <div>
                    <div class="um-user-name">${esc(getFullName(c))}</div>
                    <div class="um-user-sub">${esc(c.profileName || c.view_username || c.save_username)} · Login-ID: <code>${esc(c.save_username || "—")}</code> · <span class="um-uid-chip">${esc(c.uid)}</span></div>
                  </div>
                </div>
              </td>
              <td>
                <div class="um-badge-stack">
                  <span class="um-status-pill is-${st}">${esc(getCustomerStatusLabel(st))}</span>
                  <span class="um-status-pill is-conflict">Konflikt</span>
                </div>
              </td>
              <td title="${esc(c.accountStatusConflictReason || "Konflikt prüfen")}">${esc(c.accountStatusConflictReason || "Konflikt prüfen")}</td>
              <td>
                <div class="um-cell-strong">${esc(c.favStudio || c.favoriteStudio || "—")}</div>
                <div class="um-cell-sub">${esc(c.membershipTier || c.contract || "Kein Vertrag")}</div>
              </td>
              <td>
                <div class="um-cell-strong">${esc(c.email || "—")}</div>
                <div class="um-cell-sub">${esc(c.phoneMobile || c.phoneLandline || "Kein Telefon")}</div>
              </td>
              <td class="um-col-actions" style="text-align:left;">
                <div class="um-row-actions" style="justify-content:flex-start;">
                  <button type="button" class="um-act-btn is-ok" data-um-confirm-conflict="${esc(cid)}" data-um-confirm-status="${confirmSt}">Bestätigen</button>
                  <button type="button" class="um-act-btn" data-um-cedit="${esc(cid)}">Korrigieren</button>
                </div>
              </td>
            </tr>
          `;
        }).join("")) : `<div class="um-table-wrap"><div class="um-empty-state"><p><strong>Keine gelben Warnungen</strong></p><p>Alle Kontostatus-Einträge sind eindeutig.</p></div></div>`}
      </div>`;
    resolveAvatarImages(container);
    if (openReports.length) {
      bindTableResizeAndDualScroll({
        tableId: "umWarnReportsTable",
        wrapId: "umWarnReportsWrap",
        topScrollId: "umWarnReportsTopScroll",
        colAttr: "data-um-wrepcol",
        resizeAttr: "data-um-wrepresize",
        storageKey: "fk_um_wrepcol_widths",
        minWidths: { zeit: 120, grund: 160, kommentar: 220, beitrag: 150, verwalten: 200 }
      });
    }
    if (redList.length) {
      bindTableResizeAndDualScroll({
        tableId: "umWarnRedTable",
        wrapId: "umWarnRedWrap",
        topScrollId: "umWarnRedTopScroll",
        colAttr: "data-um-wrcol",
        resizeAttr: "data-um-wrresize",
        storageKey: "fk_um_wrcol_widths",
        minWidths: { name: 180, status: 120, betrag: 110, studio: 140, kontakt: 150, verwalten: 130 }
      });
    }
    if (yellowList.length) {
      bindTableResizeAndDualScroll({
        tableId: "umWarnYellowTable",
        wrapId: "umWarnYellowWrap",
        topScrollId: "umWarnYellowTopScroll",
        colAttr: "data-um-wycol",
        resizeAttr: "data-um-wyresize",
        storageKey: "fk_um_wycol_widths",
        minWidths: { name: 180, status: 120, grund: 160, studio: 140, kontakt: 150, verwalten: 180 }
      });
    }
    document.getElementById("umWarnRefreshBtn")?.addEventListener("click", () => refreshFromCloud(ctx, false));
    container.querySelectorAll("[data-um-warn-jump]").forEach(btn => {
      btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-um-warn-jump");
        if (target && ctx && typeof ctx.onNavigate === "function") ctx.onNavigate(target);
      });
    });
    const adminName = (ctx && ctx.currentAdmin && (ctx.currentAdmin.name || ctx.currentAdmin.username)) || "Studiomanager";
    container.querySelectorAll("[data-um-rep-resolve]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const rid = btn.getAttribute("data-um-rep-resolve");
        if (!rid || !global.FKCloud || typeof global.FKCloud.resolveExperienceCommentReport !== "function") return;
        btn.disabled = true;
        try {
          await global.FKCloud.resolveExperienceCommentReport(rid, "resolved", adminName);
          showToast("Kommentar-Meldung als geprüft markiert.");
          updateWarningBadge();
        } catch (err) {
          btn.disabled = false;
          showToast("Fehler beim Bearbeiten der Meldung: " + ((err && err.message) || err), true);
        }
      });
    });
    container.querySelectorAll("[data-um-rep-remove]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const rid = btn.getAttribute("data-um-rep-remove");
        const rep = (state.commentReports || []).find(x => x.id === rid);
        if (!rep || !global.FKCloud || typeof global.FKCloud.resolveExperienceCommentReport !== "function") return;
        btn.disabled = true;
        try {
          await global.FKCloud.resolveExperienceCommentReport(rid, "removed", adminName, {
            postId: rep.postId,
            commentId: rep.commentId
          });
          showToast("Gemeldeter Kommentar entfernt und Meldung abgeschlossen.");
          updateWarningBadge();
        } catch (err) {
          btn.disabled = false;
          showToast("Fehler beim Entfernen des Kommentars: " + ((err && err.message) || err), true);
        }
      });
    });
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
    openTicketById: id => { state.pendingOpenTicketId = String(id || ""); },
    getWarningCounts,
    updateWarningBadge,
    renderInternal,
    refreshFromCloud,
    runAccountStatusMigration,
    openCustomerModal,
    openInternalModal,
    PERMISSION_DEFS,
    STAFF_PRESETS
  };
})(window);
