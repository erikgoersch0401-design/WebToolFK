// =========================================================================
// FitnessKind Studiomanager — Zugangskontrolle, RFID-Assistent,
// Drehkreuz-Heartbeat & Check-in-Live-Historie
// Regeln:
// - Keine Emojis als UI-Symbole
// - Feste einheitliche Popup-Größe (640×580 px), Inhalt scrollt
// - Jede Zahl mit Quelle und Zeitpunkt (Europe/Berlin), Listener-Fehler sichtbar
// - Ehrlicher Online/Offline-Status per Heartbeat (kein falsches Online)
// - Chip-Kennungen wie Zugangsdaten (nur Admins, Duplikat-Schutz, Audit-Log)
// =========================================================================
(function (global) {
  "use strict";

  const RFID_SYSTEMS = [
    {
      id: "gantner_gat",
      label: "Gantner (GAT Access / NFC / MIFARE / LEGIC)",
      protocol: "13,56 MHz · MIFARE DESFire / LEGIC / NFC",
      connectionMode: "rest_webhook",
      defaultPort: "TCP 8000 / HTTPS",
      defaultIntervalSec: 30,
      summary: "Typisch für Fitnessstudios mit Gantner Drehkreuzen, Schrankschlössern und GAT Access Controller.",
      steps: [
        "Gantner GAT Controller / Relaxx- oder Web-Bridge im Studio-LAN auf feste IP konfigurieren.",
        "Im GAT-Konfigurationstool die Webhook-/REST-Weiterleitung (Healthcheck & Zutrittsanfrage) aktivieren.",
        "Die lokale Gateway-URL (z. B. https://192.168.10.50:8443/health) hier im Drehkreuz eintragen.",
        "Heartbeat-Intervall (empfohlen: 30 Sek.) einstellen und auf „Verbindung testen“ klicken.",
        "Backup-Armbänder/Karten unter Nutzer verwalten -> Stammdaten mit der gelesenen UID anlernen."
      ],
      notes: "Bei selbstsigniertem LAN-Zertifikat das Gateway-Zertifikat im Studio-PC vertrauen oder lokalen Proxy nutzen."
    },
    {
      id: "salto_space",
      label: "SALTO (Space / KS / MIFARE / Mobile)",
      protocol: "13,56 MHz · MIFARE DESFire EV2/EV3 & BLE",
      connectionMode: "rest_webhook",
      defaultPort: "HTTPS 8100 / SHIP API",
      defaultIntervalSec: 30,
      summary: "Für SALTO Wandleser, Drehkreuze und elektronische Zylinder über SALTO SHIP/REST-Schnittstelle.",
      steps: [
        "In SALTO ProAccess SPACE das SHIP-Interface bzw. die lokale REST-Bridge aktivieren.",
        "Drehkreuz-Tür/Eingang (z. B. Haupteingang) mit eindeutiger Leser-ID anlegen.",
        "Gateway-URL und Eingang hier eintragen und mit „Verbindung testen“ den echten Heartbeat prüfen.",
        "Nur bei erfolgreichem Heartbeat wechselt der Status auf Online."
      ],
      notes: "Keine API-Passwörter im Repo speichern – Authentifizierung erfolgt über lokale Bridge-Konfiguration."
    },
    {
      id: "hid_iclass_osdp",
      label: "HID Global (iCLASS SE / Seos / Prox – Wiegand / OSDP)",
      protocol: "13,56 MHz & 125 kHz · OSDP v2 / Wiegand",
      connectionMode: "osdp_bridge",
      defaultPort: "RS-485 OSDP / IP-Controller",
      defaultIntervalSec: 30,
      summary: "Für HID Drehkreuz-Leser über OSDP- oder Wiegand-zu-IP-Controller.",
      steps: [
        "HID-Leser per OSDP (empfohlen, verschlüsselt) oder Wiegand an den Tür-Controller anschließen.",
        "IP-Adresse und Health-Endpoint des Controllers im Studio-Netzwerk hinterlegen.",
        "UID-Ausgabeformat auf Hexadezimal (MSB first) vereinheitlichen, damit Anlernen und Leser identisch sind.",
        "Mit „Verbindung testen“ prüfen, ob der Controller einen Heartbeat liefert."
      ],
      notes: "OSDP v2 wird gegenüber unverschlüsseltem Wiegand für sichere Zugangskontrolle empfohlen."
    },
    {
      id: "mifare_standard",
      label: "MIFARE Classic / DESFire (13,56 MHz Standard)",
      protocol: "13,56 MHz · ISO 14443-A",
      connectionMode: "rest_webhook",
      defaultPort: "USB / LAN Bridge",
      defaultIntervalSec: 30,
      summary: "Standard-RFID-Karten und Silikon-Armbänder (4-Byte oder 7-Byte UID).",
      steps: [
        "Leser auf ISO 14443-A UID-Ausgabe (Hex ohne Trennzeichen oder mit Doppelpunkt – wird automatisch normalisiert) stellen.",
        "Drehkreuz-Bridge starten und Status-Endpoint hier eintragen.",
        "Verbindung testen und anschließend Test-Check-in mit einer angelernten Karte ausführen."
      ],
      notes: "MIFARE DESFire EV2/EV3 bietet deutlich höheren Kopierschutz als ältere MIFARE Classic Karten."
    },
    {
      id: "em4100_125khz",
      label: "EM4100 / Hitag (125 kHz Transponder & Armbänder)",
      protocol: "125 kHz · EM4100 / EM4200 / Hitag",
      connectionMode: "rest_webhook",
      defaultPort: "LAN / USB-HID",
      defaultIntervalSec: 45,
      summary: "Weit verbreitete Bestands-Transponder und Studio-Armbänder auf 125 kHz.",
      steps: [
        "125-kHz-Leser mit Drehkreuz-Controller oder Theken-PC verbinden.",
        "Ausgabeformat (10-stellig Dezimal oder 8-stellig Hex) notieren und einheitlich für alle Leser eines Studios nutzen.",
        "Endpoint/Port konfigurieren und Verbindungstest durchführen."
      ],
      notes: "125-kHz-Chips dienen als Backup-Medium; für höhere Sicherheit zusätzlich Studiofoto-Abgleich am Empfang nutzen."
    },
    {
      id: "usb_hid_wedge",
      label: "USB-HID Tastatur-Leser (Theke / Empfang & Anlernen)",
      protocol: "USB-HID Keyboard-Wedge (125 kHz / 13,56 MHz)",
      connectionMode: "usb_hid",
      defaultPort: "USB-HID (lokaler PC)",
      defaultIntervalSec: 60,
      summary: "Direkt am Studio-PC angeschlossener USB-RFID-Leser (z. B. Elatec TWN4, ACR122U-HID) ohne Netzwerk-Server.",
      steps: [
        "USB-RFID-Leser am Studio-PC anschließen (wird als USB-HID-Tastatur erkannt, kein Treiber nötig).",
        "Leser auf automatisches Enter nach der Chip-UID einstellen.",
        "Zum Verbindungstest auf „Verbindung testen“ klicken und eine Test-Karte auf den Leser legen.",
        "Nach erkanntem Scan meldet das Terminal ehrlich „Online“ mit aktuellem Heartbeat-Zeitpunkt."
      ],
      notes: "Ideal zum schnellen Anlernen von Karten/Armbändern in den Stammdaten sowie für den manuellen Theken-Check-in."
    },
    {
      id: "network_turnstile_api",
      label: "Netzwerk-Drehkreuz / Gateway (REST / Webhook / TCP)",
      protocol: "HTTP(S) REST / JSON / MQTT-Bridge",
      connectionMode: "rest_webhook",
      defaultPort: "HTTPS 443 / LAN",
      defaultIntervalSec: 30,
      summary: "Beliebige Drehkreuze (z. B. Kaba/dormakaba, Wanzl, Magnetic, Cominfo) über eigene IP-Bridge.",
      steps: [
        "Drehkreuz-Steuerung über lokale Gateway-Software ins Studio-LAN einbinden.",
        "Healthcheck-Route (GET /health -> HTTP 200) auf dem Gateway freigeben.",
        "Gateway-URL hier eintragen und Heartbeat-Intervall festlegen.",
        "Per „Verbindung testen“ reale Erreichbarkeit und Latenz prüfen."
      ],
      notes: "Fällt der Heartbeat länger als 2,5x Intervall (mind. 90 Sek.) aus, schaltet die Anzeige automatisch auf Offline."
    },
    {
      id: "combo_qr_rfid",
      label: "Kombi-Terminal QR-Scanner + RFID-Leser",
      protocol: "2D QR-Optik + 13,56 MHz / 125 kHz RFID",
      connectionMode: "rest_webhook",
      defaultPort: "LAN / USB-HID",
      defaultIntervalSec: 30,
      summary: "Kombiniertes Drehkreuz-Terminal für App-QR-Code (rotierend alle 2,5 Sek.) und Backup-RFID-Chip.",
      steps: [
        "QR-Optik und RFID-Antenne am Drehkreuz-Eingang montieren und mit Controller verbinden.",
        "Beide Eingabekanäle (QR-Token & Chip-UID) an dieselbe Check-in-Prüfung anbinden.",
        "QR und Backup-Chip lösen exakt denselben Check-in mit Studiofoto-Anzeige aus.",
        "Verbindung testen und je einen QR- und Chip-Test-Check-in in der Live-Historie prüfen."
      ],
      notes: "Gesperrte Chips werden sofort abgewiesen, während der aktive QR-Check-in oder ein neuer Chip unabhängig weiter nutzbar bleibt."
    }
  ];

  const state = {
    turnstiles: [],
    turnstilesMeta: { source: "Cloud (access_turnstiles)", syncedAt: 0, error: "" },
    events: [],
    eventsMeta: { source: "Cloud (access_checkin_events)", syncedAt: 0, error: "" },
    audits: [],
    auditsMeta: { source: "Cloud (access_chip_audit)", syncedAt: 0, error: "" },
    unsubTurnstiles: null,
    unsubEvents: null,
    unsubAudits: null,
    heartbeatTickTimer: null,
    activeContainer: null,
    activeView: "", // "access" | "history" | "studio_subtab"
    activeCtx: null,
    activeTab: "turnstiles", // "turnstiles" | "wizard" | "tester" | "audit"
    selectedVendorId: RFID_SYSTEMS[0].id,
    filterStudio: "all",
    filterMethod: "all",
    filterResult: "all",
    filterSearch: "",
    onStateChangeCallbacks: []
  };

  function esc(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatBerlinDateTime(ts) {
    const n = Number(ts || 0);
    if (!n) return "Noch keine Meldung";
    try {
      return new Date(n).toLocaleString("de-DE", {
        timeZone: "Europe/Berlin",
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit", second: "2-digit"
      });
    } catch (_) {
      return new Date(n).toLocaleString("de-DE");
    }
  }

  function formatBerlinTimeShort(ts) {
    const n = Number(ts || Date.now());
    try {
      return new Date(n).toLocaleTimeString("de-DE", {
        timeZone: "Europe/Berlin",
        hour: "2-digit", minute: "2-digit", second: "2-digit"
      });
    } catch (_) {
      return "--:--";
    }
  }

  function isCloudReady() {
    if (!global.FKCloud) return false;
    if (typeof global.FKCloud.init === "function") {
      try { global.FKCloud.init(); } catch (_) {}
    }
    return typeof global.FKCloud.isReady === "function" ? !!global.FKCloud.isReady() : false;
  }

  function evalOnline(turnstile, nowMs) {
    if (global.FKCloud && typeof global.FKCloud.evaluateTurnstileOnline === "function") {
      return global.FKCloud.evaluateTurnstileOnline(turnstile, nowMs);
    }
    const t = turnstile || {};
    const now = Number(nowMs || Date.now());
    const hb = Number(t.lastHeartbeatAt || 0);
    const intervalSec = Math.max(10, Number(t.heartbeatIntervalSec || 30));
    const limitMs = Math.max(90, Math.round(intervalSec * 2.5)) * 1000;
    if (t.enabled === false) return { online: false, state: "disabled", reason: "Deaktiviert", ageSec: null };
    if (String(t.lastError || "").trim()) return { online: false, state: "error", reason: String(t.lastError), ageSec: hb > 0 ? Math.floor((now - hb) / 1000) : null };
    if (!hb) return { online: false, state: "offline", reason: "Noch kein Heartbeat empfangen", ageSec: null };
    const ageMs = Math.max(0, now - hb);
    if (ageMs > limitMs) return { online: false, state: "offline", reason: `Heartbeat abgelaufen (${Math.floor(ageMs / 1000)} Sek. alt)`, ageSec: Math.floor(ageMs / 1000) };
    return { online: true, state: "online", reason: "Heartbeat aktiv", ageSec: Math.floor(ageMs / 1000) };
  }

  function notifyListeners() {
    state.onStateChangeCallbacks.forEach(fn => {
      try { fn(getDashboardSummary()); } catch (_) {}
    });
    if (state.activeContainer && state.activeContainer.isConnected) {
      if (state.activeView === "access") renderAccessControlView(state.activeContainer, state.activeCtx);
      else if (state.activeView === "history") renderCheckInLiveHistoryView(state.activeContainer, state.activeCtx);
      else if (state.activeView === "studio_subtab") renderStudioSubTabCheckIns(state.activeContainer, state.activeCtx);
    }
  }

  function startRealtimeSubscriptions() {
    if (!isCloudReady()) return;
    if (!state.unsubTurnstiles && typeof global.FKCloud.subscribeTurnstiles === "function") {
      state.unsubTurnstiles = global.FKCloud.subscribeTurnstiles((list, meta) => {
        state.turnstiles = Array.isArray(list) ? list : [];
        state.turnstilesMeta = {
          source: (meta && meta.source) || "Cloud (access_turnstiles)",
          syncedAt: (meta && meta.syncedAt) || Date.now(),
          error: ""
        };
        notifyListeners();
      }, err => {
        state.turnstilesMeta = {
          source: "Cloud (access_turnstiles)",
          syncedAt: Date.now(),
          error: (err && err.message) ? err.message : String(err || "Listener-Fehler")
        };
        state.unsubTurnstiles = null;
        notifyListeners();
      });
    }
    if (!state.unsubEvents && typeof global.FKCloud.subscribeAccessCheckInEvents === "function") {
      state.unsubEvents = global.FKCloud.subscribeAccessCheckInEvents((list, meta) => {
        state.events = Array.isArray(list) ? list : [];
        state.eventsMeta = {
          source: (meta && meta.source) || "Cloud (access_checkin_events)",
          syncedAt: (meta && meta.syncedAt) || Date.now(),
          error: ""
        };
        notifyListeners();
      }, err => {
        state.eventsMeta = {
          source: "Cloud (access_checkin_events)",
          syncedAt: Date.now(),
          error: (err && err.message) ? err.message : String(err || "Listener-Fehler")
        };
        state.unsubEvents = null;
        notifyListeners();
      });
    }
    if (!state.unsubAudits && typeof global.FKCloud.subscribeChipAuditLogs === "function") {
      state.unsubAudits = global.FKCloud.subscribeChipAuditLogs((list, meta) => {
        state.audits = Array.isArray(list) ? list : [];
        state.auditsMeta = {
          source: (meta && meta.source) || "Cloud (access_chip_audit)",
          syncedAt: (meta && meta.syncedAt) || Date.now(),
          error: ""
        };
        notifyListeners();
      }, err => {
        state.auditsMeta = {
          source: "Cloud (access_chip_audit)",
          syncedAt: Date.now(),
          error: (err && err.message) ? err.message : String(err || "Listener-Fehler")
        };
        state.unsubAudits = null;
        notifyListeners();
      });
    }
    if (!state.heartbeatTickTimer) {
      state.heartbeatTickTimer = setInterval(() => {
        if (state.turnstiles.length && state.activeContainer && state.activeContainer.isConnected) {
          notifyListeners();
        }
      }, 15000);
    }
  }

  function stopRealtimeSubscriptions() {
    if (typeof state.unsubTurnstiles === "function") {
      try { state.unsubTurnstiles(); } catch (_) {}
      state.unsubTurnstiles = null;
    }
    if (typeof state.unsubEvents === "function") {
      try { state.unsubEvents(); } catch (_) {}
      state.unsubEvents = null;
    }
    if (typeof state.unsubAudits === "function") {
      try { state.unsubAudits(); } catch (_) {}
      state.unsubAudits = null;
    }
    if (state.heartbeatTickTimer) {
      clearInterval(state.heartbeatTickTimer);
      state.heartbeatTickTimer = null;
    }
  }

  function getDashboardSummary(nowMs) {
    const now = Number(nowMs || Date.now());
    const evaluated = state.turnstiles.map(t => Object.assign({}, t, { _eval: evalOnline(t, now) }));
    const onlineCount = evaluated.filter(t => t._eval.online).length;
    const errorCount = evaluated.filter(t => t._eval.state === "error").length;
    const offlineCount = evaluated.length - onlineCount;

    const todayStr = new Date(now).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" });
    const todayEvents = state.events.filter(ev => {
      try {
        return new Date(Number(ev.timestamp || 0)).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" }) === todayStr;
      } catch (_) {
        return false;
      }
    });
    const allowedToday = todayEvents.filter(e => e.result === "allowed").length;
    const deniedToday = todayEvents.filter(e => e.result !== "allowed").length;

    return {
      turnstilesTotal: evaluated.length,
      turnstilesOnline: onlineCount,
      turnstilesOffline: offlineCount,
      turnstilesErrorCount: errorCount,
      turnstilesError: (state.turnstilesMeta && state.turnstilesMeta.error) || "",
      turnstilesSyncedAt: (state.turnstilesMeta && state.turnstilesMeta.syncedAt) || 0,
      turnstiles: evaluated,
      turnstilesMeta: Object.assign({}, state.turnstilesMeta),
      eventsTotal: state.events.length,
      eventsToday: todayEvents.length,
      allowedToday,
      deniedToday,
      checkInsTodayAllowed: allowedToday,
      checkInsTodayDenied: deniedToday,
      recentEvents: state.events.slice(0, 6),
      recentCheckIns: state.events.slice(0, 6),
      eventsError: (state.eventsMeta && state.eventsMeta.error) || "",
      eventsSyncedAt: (state.eventsMeta && state.eventsMeta.syncedAt) || 0,
      eventsMeta: Object.assign({}, state.eventsMeta),
      auditsCount: state.audits.length,
      auditsMeta: Object.assign({}, state.auditsMeta)
    };
  }

  function getKnownStudios(ctx) {
    if (ctx && Array.isArray(ctx.studios) && ctx.studios.length) return ctx.studios;
    if (Array.isArray(global.STUDIOS) && global.STUDIOS.length) return global.STUDIOS;
    return ["Bergheim", "Euskirchen", "Lohmar", "Bendorf", "Koblenz", "Mülheim-Kärlich", "Groß-Gerau / Büttelborn"];
  }

  function isCurrentUserAdmin(ctx) {
    const cu = (ctx && ctx.currentUser) || global.currentUser || null;
    if (!cu) return true;
    return String(cu.role || "").toLowerCase() !== "staff";
  }

  function getActorName(ctx) {
    const cu = (ctx && ctx.currentUser) || global.currentUser || {};
    return [cu.firstName, cu.lastName].filter(Boolean).join(" ").trim() || cu.view_username || cu.username || "Admin";
  }

  function openPhotoZoomModal(photoUrl, title) {
    document.getElementById("fkAcModalBackdrop")?.remove();
    const backdrop = document.createElement("div");
    backdrop.id = "fkAcModalBackdrop";
    backdrop.className = "ext-modal-backdrop";
    backdrop.innerHTML = `
      <div class="ext-fixed-modal" role="dialog" aria-modal="true" aria-label="Studiofoto">
        <div class="ext-modal-head">
          <h3>Studiofoto · ${esc(title || "Mitglied")}</h3>
          <button type="button" class="ext-modal-close" id="fkAcPhotoClose" aria-label="Schließen">×</button>
        </div>
        <div class="ext-modal-body" style="display:flex;align-items:center;justify-content:center;">
          ${photoUrl
            ? `<img src="${esc(photoUrl)}" alt="Studiofoto" style="max-width:100%;max-height:420px;border-radius:14px;object-fit:contain;border:1px solid rgba(128,128,128,.25);">`
            : `<div style="opacity:.75;font-size:14px;">Kein Studiofoto hinterlegt.</div>`}
        </div>
        <div class="ext-modal-foot">
          <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkAcPhotoOk">Schließen</button>
        </div>
      </div>`;
    document.body.appendChild(backdrop);
    const close = () => backdrop.remove();
    backdrop.addEventListener("click", e => { if (e.target === backdrop) close(); });
    backdrop.querySelector("#fkAcPhotoClose").onclick = close;
    backdrop.querySelector("#fkAcPhotoOk").onclick = close;
  }

  function openTurnstileEditorModal(existing, ctx) {
    if (!isCurrentUserAdmin(ctx)) {
      alert("Nur Admins dürfen Drehkreuze und RFID-Leser einrichten oder bearbeiten.");
      return;
    }
    document.getElementById("fkAcModalBackdrop")?.remove();
    const t = existing || {};
    const isEdit = !!existing;
    const studios = getKnownStudios(ctx);
    const curStudio = t.studio || studios[0] || "Bergheim";
    const curVendor = RFID_SYSTEMS.find(v => v.id === (t.vendorId || state.selectedVendorId)) || RFID_SYSTEMS[0];

    const backdrop = document.createElement("div");
    backdrop.id = "fkAcModalBackdrop";
    backdrop.className = "ext-modal-backdrop";
    const renderVendorHintHtml = (v) => `
      <div><strong>Protokoll:</strong> ${esc(v.protocol)} · <strong>Standard-Port:</strong> ${esc(v.defaultPort)}</div>
      <div style="margin-top:4px;">${esc(v.summary)}</div>
      <div style="margin-top:5px;opacity:.85;"><strong>Hinweis:</strong> ${esc(v.notes || "")}</div>
    `;
    backdrop.innerHTML = `
      <div class="ext-fixed-modal" role="dialog" aria-modal="true" aria-label="${isEdit ? "Drehkreuz bearbeiten" : "Neues Drehkreuz / RFID-Leser einrichten"}">
        <div class="ext-modal-head">
          <div class="fk-ext-modal-head-txt">
            <h3>${isEdit ? "Drehkreuz / RFID-Leser bearbeiten" : "Neues Drehkreuz / RFID-Leser einrichten"}</h3>
            <p>Schrittweises Setup für Standort, RFID-Hersteller und ehrliche Heartbeat-Verbindung</p>
          </div>
          <button type="button" class="ext-modal-close" id="fkAcTsClose" aria-label="Schließen">×</button>
        </div>
        <form class="ext-modal-body" id="fkAcTsForm">
          <div class="fk-rfid-setup-section">
            <div class="fk-rfid-setup-title">1. Studio &amp; Einbauort</div>
            <div class="ext-field-row">
              <label class="ext-field">
                <span>Studio *</span>
                <select id="fkAcTsStudio">
                  ${studios.map(s => `<option value="${esc(s)}" ${s === curStudio ? "selected" : ""}>${esc(s)}</option>`).join("")}
                </select>
              </label>
              <label class="ext-field">
                <span>Eingang / Bereich *</span>
                <input type="text" id="fkAcTsEntrance" required value="${esc(t.entrance || "Haupteingang")}" placeholder="z. B. Haupteingang, Wellness, Theke">
              </label>
            </div>
            <div class="ext-field-row">
              <label class="ext-field">
                <span>Gerätename *</span>
                <input type="text" id="fkAcTsName" required value="${esc(t.name || "Drehkreuz 1")}" placeholder="z. B. Drehkreuz Nord">
              </label>
              <label class="ext-field">
                <span>Heartbeat-Intervall (Sek.)</span>
                <input type="number" id="fkAcTsInterval" min="10" max="600" value="${Number(t.heartbeatIntervalSec || curVendor.defaultIntervalSec || 30)}">
              </label>
            </div>
          </div>

          <div class="fk-rfid-setup-section">
            <div class="fk-rfid-setup-title">2. RFID-System &amp; Schnittstelle</div>
            <label class="ext-field">
              <span>RFID-System / Hersteller *</span>
              <select id="fkAcTsVendor">
                ${RFID_SYSTEMS.map(v => `<option value="${esc(v.id)}" ${v.id === curVendor.id ? "selected" : ""}>${esc(v.label)}</option>`).join("")}
              </select>
            </label>
            <div class="fk-rfid-vendor-hint" id="fkAcTsVendorHint">${renderVendorHintHtml(curVendor)}</div>
            <div class="ext-field-row">
              <label class="ext-field">
                <span>Verbindungsart</span>
                <select id="fkAcTsConnMode">
                  <option value="rest_webhook" ${(t.connectionMode || curVendor.connectionMode) === "rest_webhook" ? "selected" : ""}>HTTP(S) Gateway / REST-Healthcheck</option>
                  <option value="usb_hid" ${(t.connectionMode || curVendor.connectionMode) === "usb_hid" ? "selected" : ""}>USB-HID Tastatur-Leser (lokaler PC)</option>
                  <option value="osdp_bridge" ${(t.connectionMode || curVendor.connectionMode) === "osdp_bridge" ? "selected" : ""}>OSDP / Wiegand IP-Bridge</option>
                  <option value="tcp_bridge" ${(t.connectionMode || curVendor.connectionMode) === "tcp_bridge" ? "selected" : ""}>TCP-Controller Bridge</option>
                </select>
              </label>
              <label class="ext-field">
                <span>Port / Schnittstelle</span>
                <input type="text" id="fkAcTsPort" value="${esc(t.readerPort || curVendor.defaultPort)}" placeholder="z. B. TCP 8000 / USB-HID">
              </label>
            </div>
          </div>

          <div class="fk-rfid-setup-section">
            <div class="fk-rfid-setup-title">3. Verbindung &amp; Aktivierung</div>
            <label class="ext-field" id="fkAcTsEndpointWrap">
              <span>Gateway- / Healthcheck-URL (bei Netzwerk-Anbindung)</span>
              <input type="url" id="fkAcTsEndpoint" value="${esc(t.endpointUrl || "")}" placeholder="https://192.168.10.50:8443/health">
            </label>
            <label class="ext-field">
              <span>Hinweis / Einbauort</span>
              <textarea id="fkAcTsNotes" rows="2" placeholder="Optionale Angaben zu Seriennummer, IP-Bereich oder Kabelweg (keine Passwörter)">${esc(t.notes || "")}</textarea>
            </label>
            <label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;cursor:pointer;">
              <input type="checkbox" id="fkAcTsEnabled" ${t.enabled !== false ? "checked" : ""}>
              <span>Drehkreuz / Leser sofort aktivieren</span>
            </label>
          </div>

          <div id="fkAcTsMsg" style="font-size:12.5px;color:#dc2626;min-height:18px;"></div>
        </form>
        <div class="ext-modal-foot">
          <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkAcTsCancel">Abbrechen</button>
          <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkAcTsSave">${isEdit ? "Änderungen speichern" : "Drehkreuz speichern"}</button>
        </div>
      </div>`;
    document.body.appendChild(backdrop);

    const close = () => backdrop.remove();
    backdrop.addEventListener("click", e => { if (e.target === backdrop) close(); });
    backdrop.querySelector("#fkAcTsClose").onclick = close;
    backdrop.querySelector("#fkAcTsCancel").onclick = close;

    const vendorSel = backdrop.querySelector("#fkAcTsVendor");
    const connModeSel = backdrop.querySelector("#fkAcTsConnMode");
    const endpointWrap = backdrop.querySelector("#fkAcTsEndpointWrap");
    const syncEndpointVisibility = () => {
      if (!endpointWrap || !connModeSel) return;
      endpointWrap.style.display = connModeSel.value === "usb_hid" ? "none" : "flex";
    };
    syncEndpointVisibility();
    if (connModeSel) connModeSel.onchange = syncEndpointVisibility;

    vendorSel.onchange = () => {
      const v = RFID_SYSTEMS.find(x => x.id === vendorSel.value) || RFID_SYSTEMS[0];
      backdrop.querySelector("#fkAcTsConnMode").value = v.connectionMode;
      backdrop.querySelector("#fkAcTsPort").value = v.defaultPort;
      backdrop.querySelector("#fkAcTsInterval").value = String(v.defaultIntervalSec || 30);
      const hintBox = backdrop.querySelector("#fkAcTsVendorHint");
      if (hintBox) hintBox.innerHTML = renderVendorHintHtml(v);
      syncEndpointVisibility();
    };

    backdrop.querySelector("#fkAcTsSave").onclick = async e => {
      const btn = e.currentTarget;
      const msgEl = backdrop.querySelector("#fkAcTsMsg");
      const v = RFID_SYSTEMS.find(x => x.id === vendorSel.value) || RFID_SYSTEMS[0];
      const name = (backdrop.querySelector("#fkAcTsName").value || "").trim();
      const entrance = (backdrop.querySelector("#fkAcTsEntrance").value || "").trim();
      if (!name || !entrance) {
        msgEl.textContent = "Bitte Gerätename und Eingang ausfüllen.";
        return;
      }
      btn.disabled = true;
      btn.textContent = "Speichert…";
      try {
        await global.FKCloud.saveTurnstile({
          id: t.id || "",
          studio: backdrop.querySelector("#fkAcTsStudio").value,
          name,
          entrance,
          vendorId: v.id,
          vendorLabel: v.label,
          protocol: v.protocol,
          connectionMode: backdrop.querySelector("#fkAcTsConnMode").value,
          readerPort: backdrop.querySelector("#fkAcTsPort").value.trim(),
          endpointUrl: backdrop.querySelector("#fkAcTsEndpoint").value.trim(),
          heartbeatIntervalSec: Number(backdrop.querySelector("#fkAcTsInterval").value || 30),
          notes: backdrop.querySelector("#fkAcTsNotes").value.trim(),
          enabled: backdrop.querySelector("#fkAcTsEnabled").checked,
          updatedBy: getActorName(ctx)
        });
        close();
      } catch (err) {
        btn.disabled = false;
        btn.textContent = "Speichern";
        msgEl.textContent = "Speichern fehlgeschlagen: " + ((err && err.message) || err);
      }
    };
  }

  function openTurnstileConnectionTestModal(turnstile, ctx) {
    document.getElementById("fkAcModalBackdrop")?.remove();
    const isUsb = turnstile.connectionMode === "usb_hid";
    const evNow = evalOnline(turnstile, Date.now());
    const backdrop = document.createElement("div");
    backdrop.id = "fkAcModalBackdrop";
    backdrop.className = "ext-modal-backdrop";
    backdrop.innerHTML = `
      <div class="ext-fixed-modal" role="dialog" aria-modal="true" aria-label="Verbindung testen">
        <div class="ext-modal-head">
          <h3>Verbindungstest · ${esc(turnstile.name)} (${esc(turnstile.studio)})</h3>
          <button type="button" class="ext-modal-close" id="fkAcTestClose" aria-label="Schließen">×</button>
        </div>
        <div class="ext-modal-body">
          <div style="padding:10px 12px;border-radius:10px;border:1px solid rgba(128,128,128,.25);font-size:12.5px;">
            <div><strong>System:</strong> ${esc(turnstile.vendorLabel)} (${esc(turnstile.protocol)})</div>
            <div><strong>Verbindungsart:</strong> ${esc(turnstile.connectionMode)} · <strong>Port:</strong> ${esc(turnstile.readerPort || "—")}</div>
            <div><strong>Endpoint:</strong> ${esc(turnstile.endpointUrl || "Nicht hinterlegt")}</div>
            <div><strong>Aktueller Status:</strong> <strong style="color:${evNow.online ? "#16a34a" : "#dc2626"};">${evNow.online ? "ONLINE" : "OFFLINE"}</strong> (${esc(evNow.reason)})</div>
            <div><strong>Letzter Heartbeat:</strong> ${esc(formatBerlinDateTime(turnstile.lastHeartbeatAt))}</div>
          </div>

          ${isUsb ? `
            <div style="padding:12px;border-radius:10px;border:1px solid #d97706;background:rgba(217,119,6,.08);font-size:12.5px;line-height:1.45;">
              <strong>Ehrlicher USB-HID-Lesertest:</strong> Ein USB-Tastatur-Leser hat keine Netzwerk-IP. Klicke in das Scan-Feld und halte eine echte RFID-Karte oder ein Armband an den Leser. Erst bei erkanntem Scan wird ein echter Heartbeat gespeichert.
            </div>
            <label class="ext-field">
              <span>Test-Scan vom USB-RFID-Leser (Karte vorhalten &amp; Enter)</span>
              <input type="text" id="fkAcUsbScanInp" placeholder="Chip-UID vom USB-Leser…" autocomplete="off">
            </label>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkAcRunUsbTestBtn">Scan prüfen &amp; Heartbeat melden</button>
          ` : `
            <div style="padding:12px;border-radius:10px;border:1px solid rgba(128,128,128,.25);font-size:12.5px;line-height:1.45;">
              <strong>Ehrlicher Netzwerk-Verbindungstest:</strong> Es wird eine reale HTTP(S)-Anfrage an die hinterlegte Gateway-URL mit 4 Sekunden Timeout gesendet. Wenn das Ziel nicht antwortet, bleibt das Drehkreuz ehrlich auf <strong>Offline</strong> und der Fehler wird sichtbar protokolliert.
            </div>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkAcRunNetTestBtn">Netzwerk-Verbindung jetzt testen</button>
          `}

          <div id="fkAcTestResultBox" style="padding:10px 12px;border-radius:10px;border:1px solid rgba(128,128,128,.2);font-size:12.5px;min-height:48px;">
            Noch kein Test ausgeführt.
          </div>
        </div>
        <div class="ext-modal-foot">
          <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkAcTestDone">Schließen</button>
        </div>
      </div>`;
    document.body.appendChild(backdrop);

    const close = () => backdrop.remove();
    backdrop.addEventListener("click", e => { if (e.target === backdrop) close(); });
    backdrop.querySelector("#fkAcTestClose").onclick = close;
    backdrop.querySelector("#fkAcTestDone").onclick = close;
    const resBox = backdrop.querySelector("#fkAcTestResultBox");

    if (isUsb) {
      const scanInp = backdrop.querySelector("#fkAcUsbScanInp");
      const runUsb = async () => {
        const val = (scanInp.value || "").trim();
        const norm = global.FKCloud.normalizeChipUid(val);
        if (!norm || norm.length < 4) {
          resBox.style.color = "#dc2626";
          resBox.textContent = "Kein gültiger RFID-Scan erkannt (mind. 4 alphanumerische Zeichen). Status bleibt Offline.";
          await global.FKCloud.sendTurnstileHeartbeat(turnstile.id, {
            ok: false,
            errorMsg: "USB-HID Test-Scan fehlgeschlagen (keine gültige UID)",
            source: "usb_hid_test"
          }).catch(() => {});
          return;
        }
        const hbRes = await global.FKCloud.sendTurnstileHeartbeat(turnstile.id, {
          ok: true,
          latencyMs: 5,
          firmware: "USB-HID",
          source: "usb_hid_scan"
        });
        resBox.style.color = "#16a34a";
        resBox.textContent = `Verbindung bestätigt (USB-HID Scan ${global.FKCloud.maskChipUid(norm)} erkannt). Heartbeat gespeichert: ${formatBerlinDateTime(hbRes.lastHeartbeatAt)}.`;
      };
      backdrop.querySelector("#fkAcRunUsbTestBtn").onclick = runUsb;
      scanInp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); runUsb(); } });
      setTimeout(() => scanInp.focus(), 50);
    } else {
      backdrop.querySelector("#fkAcRunNetTestBtn").onclick = async e => {
        const btn = e.currentTarget;
        const url = String(turnstile.endpointUrl || "").trim();
        if (!/^https?:\/\//i.test(url)) {
          const errMsg = "Keine gültige http(s):// Gateway-URL hinterlegt.";
          resBox.style.color = "#dc2626";
          resBox.textContent = "Verbindungstest fehlgeschlagen: " + errMsg + " Status bleibt Offline.";
          await global.FKCloud.sendTurnstileHeartbeat(turnstile.id, { ok: false, errorMsg: errMsg, source: "network_test" }).catch(() => {});
          return;
        }
        btn.disabled = true;
        btn.textContent = "Prüft Verbindung…";
        resBox.style.color = "";
        resBox.textContent = `Sende Healthcheck an ${url} …`;
        const t0 = Date.now();
        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 4000) : null;
        try {
          const resp = await fetch(url, { method: "GET", cache: "no-store", signal: ctrl ? ctrl.signal : undefined });
          if (timer) clearTimeout(timer);
          const latency = Math.max(1, Date.now() - t0);
          if (!resp.ok) {
            throw new Error(`HTTP ${resp.status} ${resp.statusText || ""}`.trim());
          }
          const hbRes = await global.FKCloud.sendTurnstileHeartbeat(turnstile.id, {
            ok: true,
            latencyMs: latency,
            source: "http_healthcheck"
          });
          resBox.style.color = "#16a34a";
          resBox.textContent = `ONLINE bestätigt (${latency} ms, HTTP ${resp.status}). Heartbeat gespeichert: ${formatBerlinDateTime(hbRes.lastHeartbeatAt)}.`;
        } catch (err) {
          if (timer) clearTimeout(timer);
          const msg = (err && err.name === "AbortError")
            ? "Timeout nach 4 Sek. – Drehkreuz-Gateway antwortet nicht."
            : ((err && err.message) || String(err || "Netzwerkfehler"));
          resBox.style.color = "#dc2626";
          resBox.textContent = `OFFLINE – Verbindung fehlgeschlagen: ${msg}`;
          await global.FKCloud.sendTurnstileHeartbeat(turnstile.id, { ok: false, errorMsg: msg, source: "http_healthcheck" }).catch(() => {});
        } finally {
          btn.disabled = false;
          btn.textContent = "Netzwerk-Verbindung jetzt testen";
        }
      };
    }
  }

  function renderAccessControlView(container, ctx) {
    state.activeContainer = container;
    state.activeView = "access";
    state.activeCtx = ctx || {};
    startRealtimeSubscriptions();

    const isAdmin = isCurrentUserAdmin(ctx);
    const now = Date.now();
    const sum = getDashboardSummary(now);
    const studios = getKnownStudios(ctx);
    const tsSyncLbl = `Quelle: ${sum.turnstilesMeta.source} · Stand: ${formatBerlinTimeShort(sum.turnstilesMeta.syncedAt || now)} Uhr`;
    const evSyncLbl = `Quelle: ${sum.eventsMeta.source} · Stand: ${formatBerlinTimeShort(sum.eventsMeta.syncedAt || now)} Uhr`;
    const auSyncLbl = `Quelle: ${sum.auditsMeta.source} · Stand: ${formatBerlinTimeShort(sum.auditsMeta.syncedAt || now)} Uhr`;

    const errorsHtml = [
      sum.turnstilesMeta.error ? `<div class="ac-err-banner"><strong>Listener-Fehler (access_turnstiles):</strong> ${esc(sum.turnstilesMeta.error)} · Stand: ${esc(formatBerlinTimeShort(sum.turnstilesMeta.syncedAt))} Uhr</div>` : "",
      sum.eventsMeta.error ? `<div class="ac-err-banner"><strong>Listener-Fehler (access_checkin_events):</strong> ${esc(sum.eventsMeta.error)} · Stand: ${esc(formatBerlinTimeShort(sum.eventsMeta.syncedAt))} Uhr</div>` : "",
      sum.auditsMeta.error ? `<div class="ac-err-banner"><strong>Listener-Fehler (access_chip_audit):</strong> ${esc(sum.auditsMeta.error)} · Stand: ${esc(formatBerlinTimeShort(sum.auditsMeta.syncedAt))} Uhr</div>` : ""
    ].join("");

    const selectedVendor = RFID_SYSTEMS.find(v => v.id === state.selectedVendorId) || RFID_SYSTEMS[0];
    const evaluatedTurnstiles = state.turnstiles.map(t => Object.assign({}, t, { _eval: evalOnline(t, now) }));

    let tabBodyHtml = "";
    if (state.activeTab === "turnstiles") {
      tabBodyHtml = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin:12px 0;">
          <div style="font-size:12.5px;opacity:.85;">Mehrere Leser und Drehkreuze pro Studio verwalten. Online-Status wird ausschließlich aus echten Heartbeats berechnet (kein falsches Online).</div>
          ${isAdmin ? `<button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkAcAddTurnstileBtn">Neues Drehkreuz / Leser hinzufügen</button>` : `<span style="font-size:12px;color:#b45309;font-weight:700;">Bearbeitung nur für Admins</span>`}
        </div>
        ${evaluatedTurnstiles.length ? `
          <div class="um-table-wrap">
            <table class="um-table" style="width:100%;border-collapse:collapse;">
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Studio &amp; Eingang</th>
                  <th>Gerät &amp; RFID-System</th>
                  <th>Letzter Heartbeat / Fehler</th>
                  <th>Aktionen</th>
                </tr>
              </thead>
              <tbody>
                ${evaluatedTurnstiles.map(t => {
                  const st = t._eval;
                  const badgeBg = st.online ? "#16a34a" : (st.state === "error" ? "#dc2626" : "#6b7280");
                  const badgeTxt = st.online ? "ONLINE" : (st.state === "disabled" ? "DEAKTIVIERT" : (st.state === "error" ? "FEHLER" : "OFFLINE"));
                  return `
                    <tr>
                      <td>
                        <span style="display:inline-block;padding:3px 9px;border-radius:999px;background:${badgeBg};color:#fff;font-size:11px;font-weight:800;">${badgeTxt}</span>
                        <div style="font-size:11px;opacity:.75;margin-top:3px;">${esc(st.reason)}</div>
                      </td>
                      <td>
                        <strong>${esc(t.studio)}</strong>
                        <div style="font-size:12px;opacity:.8;">${esc(t.entrance)}</div>
                      </td>
                      <td>
                        <strong>${esc(t.name)}</strong>
                        <div style="font-size:11.5px;opacity:.8;">${esc(t.vendorLabel)}</div>
                        <div style="font-size:11px;opacity:.68;">${esc(t.protocol)} · ${esc(t.readerPort || t.connectionMode)}</div>
                      </td>
                      <td>
                        <div style="font-size:12px;font-weight:600;">${esc(formatBerlinDateTime(t.lastHeartbeatAt))}</div>
                        ${t.lastLatencyMs ? `<div style="font-size:11px;opacity:.75;">Latenz: ${Number(t.lastLatencyMs)} ms · Intervall: ${Number(t.heartbeatIntervalSec)} Sek.</div>` : `<div style="font-size:11px;opacity:.75;">Intervall: ${Number(t.heartbeatIntervalSec)} Sek.</div>`}
                        ${t.lastError ? `<div style="font-size:11px;color:#dc2626;font-weight:700;margin-top:2px;">Fehler: ${esc(t.lastError)}</div>` : ""}
                      </td>
                      <td>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                          <button type="button" class="um-act-btn" data-ac-test="${esc(t.id)}">Verbindung testen</button>
                          ${isAdmin ? `<button type="button" class="um-act-btn" data-ac-edit="${esc(t.id)}">Bearbeiten</button>` : ""}
                          ${isAdmin ? `<button type="button" class="um-act-btn is-danger" data-ac-del="${esc(t.id)}">Löschen</button>` : ""}
                        </div>
                      </td>
                    </tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>
        ` : `
          <div class="um-table-wrap"><div class="um-empty-state">
            <p><strong>Noch keine Drehkreuze oder RFID-Leser eingerichtet</strong></p>
            <p>Nutze den RFID-Einrichtungs-Assistenten oder klicke auf „Neues Drehkreuz / Leser hinzufügen“.</p>
          </div></div>
        `}
      `;
    } else if (state.activeTab === "wizard") {
      tabBodyHtml = `
        <div style="display:grid;grid-template-columns:280px minmax(0,1fr);gap:14px;margin-top:12px;">
          <div style="display:flex;flex-direction:column;gap:6px;">
            <div style="font-size:12px;font-weight:800;opacity:.75;margin-bottom:2px;">RFID-System / Hersteller wählen (${RFID_SYSTEMS.length})</div>
            ${RFID_SYSTEMS.map(v => `
              <button type="button" class="ac-vendor-btn${v.id === selectedVendor.id ? " on" : ""}" data-ac-vendor="${esc(v.id)}">
                <strong>${esc(v.label)}</strong>
                <span>${esc(v.protocol)}</span>
              </button>
            `).join("")}
          </div>
          <div style="padding:16px;border-radius:14px;border:1px solid rgba(128,128,128,.25);background:rgba(128,128,128,.05);display:flex;flex-direction:column;gap:12px;">
            <div>
              <h3 style="margin:0 0 4px;">${esc(selectedVendor.label)}</h3>
              <div style="font-size:12px;opacity:.8;">Protokoll: <strong>${esc(selectedVendor.protocol)}</strong> · Standard-Port: <strong>${esc(selectedVendor.defaultPort)}</strong> · Empf. Heartbeat: <strong>${selectedVendor.defaultIntervalSec} Sek.</strong></div>
              <p style="margin:8px 0 0;font-size:13px;">${esc(selectedVendor.summary)}</p>
            </div>
            <div>
              <div style="font-size:13px;font-weight:800;margin-bottom:6px;">Schritt-für-Schritt-Einrichtung</div>
              <ol style="margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px;font-size:13px;line-height:1.45;">
                ${selectedVendor.steps.map(st => `<li>${esc(st)}</li>`).join("")}
              </ol>
            </div>
            <div style="padding:10px 12px;border-radius:10px;border-left:4px solid #d97706;background:rgba(217,119,6,.1);font-size:12.5px;">
              <strong>Wichtiger Hinweis:</strong> ${esc(selectedVendor.notes)}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${isAdmin ? `<button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkAcWizardCreateBtn">Drehkreuz mit diesem System anlegen</button>` : ""}
            </div>
          </div>
        </div>
      `;
    } else if (state.activeTab === "tester") {
      tabBodyHtml = `
        <div style="padding:16px;border-radius:14px;border:1px solid rgba(128,128,128,.25);margin-top:12px;display:flex;flex-direction:column;gap:12px;">
          <div>
            <h3 style="margin:0 0 4px;">Live Check-in-Prüfer (QR-Code / Backup-Chip / Manuell)</h3>
            <p style="margin:0;font-size:12.5px;opacity:.8;">Prüft QR-Token oder Chip-Kennung direkt gegen die Nutzer-Datenbank (Kunden &amp; Intern), zeigt das Studiofoto an und protokolliert das Ergebnis sofort in der Check-in-Live-Historie.</p>
          </div>
          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;">
            <label class="ext-field">
              <span>Methode</span>
              <select id="fkAcSimMethod">
                <option value="chip">Backup-Chip (Karte / Armband)</option>
                <option value="qr">QR-Code Token / Nutzer-ID</option>
                <option value="manual">Manuell (Nutzer-ID)</option>
              </select>
            </label>
            <label class="ext-field">
              <span>Studio</span>
              <select id="fkAcSimStudio">
                ${studios.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join("")}
              </select>
            </label>
            <label class="ext-field">
              <span>Drehkreuz / Leser</span>
              <select id="fkAcSimTurnstile">
                <option value="">Ohne gebundenes Drehkreuz (Theke)</option>
                ${evaluatedTurnstiles.map(t => `<option value="${esc(t.id)}">${esc(t.studio)} · ${esc(t.name)} (${t._eval.online ? "ONLINE" : "OFFLINE"})</option>`).join("")}
              </select>
            </label>
          </div>
          <div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;">
            <label class="ext-field" style="flex:1;min-width:240px;">
              <span>Chip-UID / QR-Token / Nutzer-Doc-ID</span>
              <input type="text" id="fkAcSimToken" placeholder="Chip an USB-Leser halten oder Token eingeben…">
            </label>
            <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;padding-bottom:8px;">
              <input type="checkbox" id="fkAcSimRequireOnline">
              <span>Nur bei Online-Drehkreuz erlauben</span>
            </label>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkAcSimRunBtn">Check-in prüfen &amp; buchen</button>
          </div>
          <div id="fkAcSimResult" style="padding:12px;border-radius:12px;border:1px solid rgba(128,128,128,.25);min-height:64px;font-size:13px;">
            Bereit für Check-in-Prüfung.
          </div>
        </div>
      `;
    } else if (state.activeTab === "audit") {
      tabBodyHtml = !isAdmin
        ? `<div class="um-empty-state" style="margin-top:12px;"><strong>Nur für Admins:</strong> Das Chip-Änderungsprotokoll ist nur für Administratoren sichtbar.</div>`
        : `
          <div style="font-size:12px;opacity:.8;margin:10px 0;">Protokoll aller Änderungen an Backup-Chip-Kennungen (${state.audits.length} Einträge · ${esc(auSyncLbl)}).</div>
          <div class="um-table-wrap">
            <table class="um-table" style="width:100%;border-collapse:collapse;">
              <thead>
                <tr>
                  <th>Zeitpunkt (MEZ/MESZ)</th>
                  <th>Aktion</th>
                  <th>Nutzer</th>
                  <th>Kennung (maskiert)</th>
                  <th>Status</th>
                  <th>Admin &amp; Grund</th>
                </tr>
              </thead>
              <tbody>
                ${state.audits.length ? state.audits.map(a => `
                  <tr>
                    <td>${esc(formatBerlinDateTime(a.timestamp))}</td>
                    <td><strong>${esc(a.action || "—")}</strong></td>
                    <td>${esc(a.targetName || a.targetDocId)} <span style="opacity:.7;">(${a.targetUserType === "intern" ? "Intern" : "Kunde"})</span></td>
                    <td><code>${esc(a.previousChipMasked || "—")}</code> &rarr; <code>${esc(a.newChipMasked || "—")}</code></td>
                    <td>${esc(a.previousStatus || "—")} &rarr; <strong>${esc(a.newStatus || "—")}</strong></td>
                    <td>${esc(a.actorName || "Admin")}${a.reason ? ` · ${esc(a.reason)}` : ""}</td>
                  </tr>
                `).join("") : `<tr><td colspan="6" style="text-align:center;padding:18px;opacity:.75;">Noch keine Chip-Änderungen protokolliert.</td></tr>`}
              </tbody>
            </table>
          </div>
        `;
    }

    container.innerHTML = `
      <div class="webseite-view um-view">
        <div class="ac-hero-head">
          <div>
            <h2>Zugangskontrolle &amp; RFID-Management</h2>
            <p class="webseite-subtitle">Drehkreuze gesamt: ${sum.turnstilesTotal} · Online: ${sum.turnstilesOnline} · Offline/Fehler: ${sum.turnstilesOffline} (${esc(tsSyncLbl)}) · Check-ins heute: ${sum.eventsToday} (${esc(evSyncLbl)})</p>
          </div>
          <div class="ac-head-actions">
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkAcGoHistoryBtn">Live-Historie öffnen (${sum.eventsTotal})</button>
          </div>
        </div>
        ${errorsHtml}
        <div class="um-filter-pills" style="margin:12px 0;">
          <button type="button" class="um-filter-pill${state.activeTab === "turnstiles" ? " active" : ""}" data-ac-tab="turnstiles">Drehkreuze &amp; Status (${sum.turnstilesOnline}/${sum.turnstilesTotal} online)</button>
          <button type="button" class="um-filter-pill${state.activeTab === "wizard" ? " active" : ""}" data-ac-tab="wizard">RFID-Einrichtungs-Tool (${RFID_SYSTEMS.length})</button>
          <button type="button" class="um-filter-pill${state.activeTab === "tester" ? " active" : ""}" data-ac-tab="tester">QR / Chip Check-in-Prüfer</button>
          <button type="button" class="um-filter-pill${state.activeTab === "audit" ? " active" : ""}" data-ac-tab="audit">Chip-Audit-Log (${state.audits.length})</button>
        </div>
        ${tabBodyHtml}
      </div>`;

    container.querySelectorAll("[data-ac-tab]").forEach(btn => {
      btn.onclick = () => {
        state.activeTab = btn.getAttribute("data-ac-tab") || "turnstiles";
        renderAccessControlView(container, ctx);
      };
    });
    container.querySelector("#fkAcGoHistoryBtn")?.addEventListener("click", () => {
      if (ctx && typeof ctx.onNavigate === "function") ctx.onNavigate("checkin-historie");
      else if (typeof global.showView === "function") global.showView("checkin-historie");
    });
    container.querySelector("#fkAcAddTurnstileBtn")?.addEventListener("click", () => openTurnstileEditorModal(null, ctx));
    container.querySelectorAll("[data-ac-edit]").forEach(btn => {
      btn.onclick = () => {
        const found = state.turnstiles.find(x => x.id === btn.getAttribute("data-ac-edit"));
        if (found) openTurnstileEditorModal(found, ctx);
      };
    });
    container.querySelectorAll("[data-ac-test]").forEach(btn => {
      btn.onclick = () => {
        const found = state.turnstiles.find(x => x.id === btn.getAttribute("data-ac-test"));
        if (found) openTurnstileConnectionTestModal(found, ctx);
      };
    });
    container.querySelectorAll("[data-ac-del]").forEach(btn => {
      btn.onclick = async () => {
        const id = btn.getAttribute("data-ac-del");
        if (!id || !confirm("Dieses Drehkreuz / diesen Leser wirklich entfernen?")) return;
        await global.FKCloud.deleteTurnstile(id).catch(() => {});
      };
    });
    container.querySelectorAll("[data-ac-vendor]").forEach(btn => {
      btn.onclick = () => {
        state.selectedVendorId = btn.getAttribute("data-ac-vendor") || RFID_SYSTEMS[0].id;
        renderAccessControlView(container, ctx);
      };
    });
    container.querySelector("#fkAcWizardCreateBtn")?.addEventListener("click", () => {
      openTurnstileEditorModal({ vendorId: selectedVendor.id }, ctx);
    });
    container.querySelector("#fkAcSimRunBtn")?.addEventListener("click", async e => {
      const btn = e.currentTarget;
      const resBox = container.querySelector("#fkAcSimResult");
      const token = (container.querySelector("#fkAcSimToken")?.value || "").trim();
      const method = container.querySelector("#fkAcSimMethod")?.value || "chip";
      const studio = container.querySelector("#fkAcSimStudio")?.value || studios[0] || "Bergheim";
      const turnstileId = container.querySelector("#fkAcSimTurnstile")?.value || "";
      const requireOnline = !!container.querySelector("#fkAcSimRequireOnline")?.checked;
      if (!token) {
        resBox.style.color = "#dc2626";
        resBox.textContent = "Bitte eine Chip-Kennung, ein QR-Token oder eine Nutzer-ID eingeben.";
        return;
      }
      btn.disabled = true;
      btn.textContent = "Prüft…";
      try {
        const res = await global.FKCloud.verifyAndRecordAccessCheckIn({
          method,
          tokenOrUid: token,
          studio,
          turnstileId,
          actorName: getActorName(ctx),
          requireOnlineTurnstile: requireOnline
        });
        const ok = res.result === "allowed";
        resBox.style.color = "";
        resBox.innerHTML = `
          <div style="display:flex;align-items:center;gap:14px;">
            ${res.studioPhotoUrl
              ? `<img src="${esc(res.studioPhotoUrl)}" alt="Studiofoto" style="width:64px;height:64px;border-radius:50%;object-fit:cover;border:2px solid ${ok ? "#16a34a" : "#dc2626"};">`
              : `<div style="width:64px;height:64px;border-radius:50%;background:#374151;color:#fff;display:grid;place-items:center;font-weight:800;">${esc((res.userName || "?").slice(0, 2).toUpperCase())}</div>`}
            <div>
              <div style="font-size:15px;font-weight:800;color:${ok ? "#16a34a" : "#dc2626"};">${ok ? "ERLAUBT" : "ABGELEHNT"} · ${esc(res.userName)} (${esc(res.userType)})</div>
              <div style="font-size:12.5px;margin-top:2px;">Grund: <strong>${esc(res.reason)}</strong> · Studio: ${esc(res.studio)} · Eingang: ${esc(res.entrance)}</div>
              <div style="font-size:11.5px;opacity:.75;margin-top:2px;">Methode: ${esc(res.method.toUpperCase())} · Zeit: ${esc(formatBerlinDateTime(res.timestamp))} · Sofort in Live-Historie protokolliert</div>
            </div>
          </div>`;
      } catch (err) {
        resBox.style.color = "#dc2626";
        resBox.textContent = "Prüfung fehlgeschlagen: " + ((err && err.message) || err);
      } finally {
        btn.disabled = false;
        btn.textContent = "Check-in prüfen & buchen";
      }
    });
  }

  function filterEvents(events, studioFilter, methodFilter, resultFilter, searchQuery) {
    const q = String(searchQuery || "").trim().toLowerCase();
    return (Array.isArray(events) ? events : []).filter(ev => {
      if (studioFilter && studioFilter !== "all") {
        if (Array.isArray(studioFilter)) {
          if (studioFilter.length && !studioFilter.includes(ev.studio)) return false;
        } else if (ev.studio !== studioFilter) {
          return false;
        }
      }
      if (methodFilter && methodFilter !== "all" && String(ev.method || "") !== methodFilter) return false;
      if (resultFilter && resultFilter !== "all" && String(ev.result || "") !== resultFilter) return false;
      if (q) {
        const hay = `${ev.userName || ""} ${ev.studio || ""} ${ev.entrance || ""} ${ev.turnstileName || ""} ${ev.reason || ""} ${ev.credentialHint || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderEventsTableHtml(list) {
    if (!list.length) {
      return `<div class="um-table-wrap"><div class="um-empty-state"><p><strong>Keine Check-in-Ereignisse für den aktuellen Filter</strong></p><p>Sobald ein Check-in per QR, Chip oder manuell erfolgt, erscheint er hier sofort live.</p></div></div>`;
    }
    return `
      <div class="um-table-wrap">
        <table class="um-table" style="width:100%;border-collapse:collapse;">
          <thead>
            <tr>
              <th>Zeitpunkt (MEZ/MESZ)</th>
              <th>Studiofoto &amp; Nutzer</th>
              <th>Studio &amp; Eingang</th>
              <th>Methode</th>
              <th>Ergebnis &amp; Grund</th>
            </tr>
          </thead>
          <tbody>
            ${list.map(ev => {
              const ok = ev.result === "allowed";
              const methodLbl = ev.method === "chip"
                ? (ev.chipType === "wristband" ? "Chip (Armband)" : "Chip (Karte)")
                : (ev.method === "manual" ? "Manuell" : "QR-Code");
              const init = String(ev.userName || "?").trim().slice(0, 2).toUpperCase();
              return `
                <tr>
                  <td style="white-space:nowrap;">${esc(formatBerlinDateTime(ev.timestamp))}</td>
                  <td>
                    <div style="display:flex;align-items:center;gap:10px;">
                      <button type="button" data-ac-zoom-photo="${esc(ev.studioPhotoUrl || "")}" data-ac-zoom-name="${esc(ev.userName || "Mitglied")}" style="border:0;background:transparent;padding:0;cursor:pointer;" title="Studiofoto vergrößern">
                        ${ev.studioPhotoUrl
                          ? `<img src="${esc(ev.studioPhotoUrl)}" alt="Studiofoto" style="width:42px;height:42px;border-radius:50%;object-fit:cover;display:block;border:2px solid ${ok ? "#16a34a" : "#dc2626"};">`
                          : `<span style="width:42px;height:42px;border-radius:50%;background:#374151;color:#fff;display:inline-grid;place-items:center;font-size:12px;font-weight:800;">${esc(init)}</span>`}
                      </button>
                      <div>
                        <strong>${esc(ev.userName || "Unbekannt")}</strong>
                        <div style="font-size:11.5px;opacity:.75;">${ev.userType === "intern" ? "Intern" : (ev.userType === "kunde" ? "Kunde" : "Unbekannt")} · ${esc(ev.credentialHint || "—")}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <strong>${esc(ev.studio || "—")}</strong>
                    <div style="font-size:11.5px;opacity:.78;">${esc(ev.entrance || "Haupteingang")} (${esc(ev.turnstileName || "Terminal")})</div>
                  </td>
                  <td><span style="padding:3px 8px;border-radius:999px;background:rgba(128,128,128,.16);font-size:11.5px;font-weight:700;">${esc(methodLbl)}</span></td>
                  <td>
                    <span style="display:inline-block;padding:3px 9px;border-radius:999px;background:${ok ? "#16a34a" : "#dc2626"};color:#fff;font-size:11px;font-weight:800;">${ok ? "ERLAUBT" : "ABGELEHNT"}</span>
                    <div style="font-size:11.5px;margin-top:3px;color:${ok ? "inherit" : "#dc2626"};">${esc(ev.reason || "—")}</div>
                  </td>
                </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>`;
  }

  function renderCheckInLiveHistoryView(container, ctx) {
    state.activeContainer = container;
    state.activeView = "history";
    state.activeCtx = ctx || {};
    startRealtimeSubscriptions();

    const now = Date.now();
    const sum = getDashboardSummary(now);
    const studios = getKnownStudios(ctx);
    const filtered = filterEvents(state.events, state.filterStudio, state.filterMethod, state.filterResult, state.filterSearch);
    const evSyncLbl = `Quelle: ${sum.eventsMeta.source} · Stand: ${formatBerlinTimeShort(sum.eventsMeta.syncedAt || now)} Uhr`;
    const tsSyncLbl = `Quelle: ${sum.turnstilesMeta.source} · Stand: ${formatBerlinTimeShort(sum.turnstilesMeta.syncedAt || now)} Uhr`;

    container.innerHTML = `
      <div class="webseite-view um-view">
        <div class="ac-hero-head">
          <div>
            <h2>Check-in Live-Historie</h2>
            <p class="webseite-subtitle">Heute: ${sum.eventsToday} gesamt (${sum.allowedToday} erlaubt / ${sum.deniedToday} abgelehnt · ${esc(evSyncLbl)}) · Drehkreuze online: ${sum.turnstilesOnline}/${sum.turnstilesTotal} (${esc(tsSyncLbl)})</p>
          </div>
          <div class="ac-head-actions">
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkHistGoAccessBtn">Zugangskontrolle &amp; RFID</button>
          </div>
        </div>
        ${sum.eventsMeta.error ? `<div class="ac-err-banner"><strong>Listener-Fehler (access_checkin_events):</strong> ${esc(sum.eventsMeta.error)} · Stand: ${esc(formatBerlinTimeShort(sum.eventsMeta.syncedAt))} Uhr</div>` : ""}
        ${sum.turnstilesTotal > 0 && sum.turnstilesOnline === 0 ? `<div class="ac-warn-banner"><strong>Hinweis Drehkreuz-Status:</strong> Aktuell ist kein Drehkreuz online (${sum.turnstilesOffline} offline · ${esc(tsSyncLbl)}). Sobald ein Drehkreuz per Heartbeat online ist, erscheinen neue Drehkreuz-Check-ins hier automatisch live.</div>` : ""}

        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:12px 0;">
          <select id="fkHistStudioSel" class="ext-filter-sel">
            <option value="all" ${state.filterStudio === "all" ? "selected" : ""}>Alle Studios</option>
            ${studios.map(s => `<option value="${esc(s)}" ${state.filterStudio === s ? "selected" : ""}>${esc(s)}</option>`).join("")}
          </select>
          <select id="fkHistMethodSel" class="ext-filter-sel">
            <option value="all" ${state.filterMethod === "all" ? "selected" : ""}>Alle Methoden</option>
            <option value="qr" ${state.filterMethod === "qr" ? "selected" : ""}>QR-Code</option>
            <option value="chip" ${state.filterMethod === "chip" ? "selected" : ""}>Backup-Chip</option>
            <option value="manual" ${state.filterMethod === "manual" ? "selected" : ""}>Manuell</option>
          </select>
          <select id="fkHistResultSel" class="ext-filter-sel">
            <option value="all" ${state.filterResult === "all" ? "selected" : ""}>Alle Ergebnisse</option>
            <option value="allowed" ${state.filterResult === "allowed" ? "selected" : ""}>Erlaubt</option>
            <option value="denied" ${state.filterResult === "denied" ? "selected" : ""}>Abgelehnt</option>
          </select>
          <input type="search" id="fkHistSearchInp" class="ext-filter-inp" value="${esc(state.filterSearch)}" placeholder="Suche nach Nutzer, Eingang, Grund…">
          <span style="font-size:12px;opacity:.75;margin-left:auto;">Treffer: <strong>${filtered.length}</strong> von ${state.events.length} (${esc(evSyncLbl)})</span>
        </div>

        ${renderEventsTableHtml(filtered)}
      </div>`;

    container.querySelector("#fkHistGoAccessBtn")?.addEventListener("click", () => {
      if (ctx && typeof ctx.onNavigate === "function") ctx.onNavigate("zugangskontrolle");
      else if (typeof global.showView === "function") global.showView("zugangskontrolle");
    });
    container.querySelector("#fkHistStudioSel").onchange = e => { state.filterStudio = e.target.value; renderCheckInLiveHistoryView(container, ctx); };
    container.querySelector("#fkHistMethodSel").onchange = e => { state.filterMethod = e.target.value; renderCheckInLiveHistoryView(container, ctx); };
    container.querySelector("#fkHistResultSel").onchange = e => { state.filterResult = e.target.value; renderCheckInLiveHistoryView(container, ctx); };
    const sInp = container.querySelector("#fkHistSearchInp");
    sInp.oninput = e => {
      state.filterSearch = e.target.value || "";
      const pos = sInp.selectionStart;
      renderCheckInLiveHistoryView(container, ctx);
      const next = container.querySelector("#fkHistSearchInp");
      if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch (_) {} }
    };
    container.querySelectorAll("[data-ac-zoom-photo]").forEach(btn => {
      btn.onclick = () => openPhotoZoomModal(btn.getAttribute("data-ac-zoom-photo"), btn.getAttribute("data-ac-zoom-name"));
    });
  }

  function renderStudioSubTabCheckIns(container, ctx) {
    state.activeContainer = container;
    state.activeView = "studio_subtab";
    state.activeCtx = ctx || {};
    startRealtimeSubscriptions();

    const selectedStudios = (ctx && Array.isArray(ctx.selectedStudios)) ? ctx.selectedStudios : [];
    const now = Date.now();
    const sum = getDashboardSummary(now);
    const filtered = filterEvents(state.events, selectedStudios, "all", "all", "");
    const evSyncLbl = `Quelle: ${sum.eventsMeta.source} · Stand: ${formatBerlinTimeShort(sum.eventsMeta.syncedAt || now)} Uhr`;
    const tsSyncLbl = `Quelle: ${sum.turnstilesMeta.source} · Stand: ${formatBerlinTimeShort(sum.turnstilesMeta.syncedAt || now)} Uhr`;

    container.innerHTML = `
      <div class="checkins-view" style="padding:4px 0;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <div>
            <h3 style="margin:0;">Live Check-Ins (${filtered.length} Ereignisse · ${esc(evSyncLbl)})</h3>
            <div style="font-size:12px;opacity:.78;">Drehkreuze online: <strong>${sum.turnstilesOnline}/${sum.turnstilesTotal}</strong> (${esc(tsSyncLbl)}) · Heute: ${sum.allowedToday} erlaubt, ${sum.deniedToday} abgelehnt</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkSubOpenHistoryBtn">Vollständige Filter &amp; Suche</button>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkSubOpenAccessBtn">Zugangskontrolle &amp; RFID</button>
          </div>
        </div>
        ${sum.eventsMeta.error ? `<div class="ac-err-banner"><strong>Listener-Fehler (access_checkin_events):</strong> ${esc(sum.eventsMeta.error)}</div>` : ""}
        ${renderEventsTableHtml(filtered)}
      </div>`;

    container.querySelector("#fkSubOpenHistoryBtn")?.addEventListener("click", () => {
      if (typeof global.showView === "function") global.showView("checkin-historie");
    });
    container.querySelector("#fkSubOpenAccessBtn")?.addEventListener("click", () => {
      if (typeof global.showView === "function") global.showView("zugangskontrolle");
    });
    container.querySelectorAll("[data-ac-zoom-photo]").forEach(btn => {
      btn.onclick = () => openPhotoZoomModal(btn.getAttribute("data-ac-zoom-photo"), btn.getAttribute("data-ac-zoom-name"));
    });
  }

  global.FKAccessControl = {
    RFID_SYSTEMS,
    startRealtimeSubscriptions,
    stopRealtimeSubscriptions,
    renderAccessControlView,
    renderCheckInLiveHistoryView,
    renderStudioSubTabCheckIns,
    openTurnstileEditorModal,
    openTurnstileConnectionTestModal,
    openPhotoZoomModal,
    getDashboardSummary,
    evaluateTurnstileOnline: evalOnline,
    filterEvents,
    onStateChange(fn) {
      if (typeof fn === "function") state.onStateChangeCallbacks.push(fn);
    }
  };
})(window);
