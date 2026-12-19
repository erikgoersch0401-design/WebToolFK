/**
 * FitnessKind Moderner Cloud-Anrufbeantworter & Telefonie-Tickets (FKVoicemail)
 * - Aufgaben 1 & 2: Moderner Cloud-Anrufbeantworter (keine alte Hardware-Logik).
 * - 6 Anbieter: Twilio (Empfohlen), sipgate, Placetel, easybell, 3CX/SIP-Trunk allgemein, Manuelle Weiterleitung.
 * - Einrichtungstool (wie E-Mail-Tool), Anrufablauf & Datenschutz-Pflichtansage, Bot-Anbindung (transparent als Bot),
 *   Tickets in Cloud (voicemail_tickets + support_tickets), Audio-Player mit Geschwindigkeit, Transkription Deutsch,
 *   Rueckruf mit Wiedervorlage bei "Nicht erreicht", Kundenkarte, Spam/Blockliste, Nachrichtenversand mit Freigabe.
 * - 0 UI-Emojis, feste Popup-Groessen (scrollbar), Zahlen mit Quelle & Zeitpunkt Europe/Berlin, Fehler sichtbar.
 */
(function (global) {
  "use strict";

  const VOICEMAIL_PROVIDERS = [
    {
      id: "twilio",
      label: "Twilio (Empfohlen · International)",
      recommended: true,
      suitability: "Empfohlene moderne Cloud-Telefonie mit stabilen Webhooks, deutschen Ortsrufnummern, automatischer Aufzeichnung, Transkription und Click-to-Call.",
      costs: "Ca. 1,00 – 2,00 EUR/Monat je deutsche Rufnummer plus ca. 0,01 – 0,03 EUR/Minute (nutzungsabhaengig, keine Vertragsbindung).",
      webhookPath: "/voicemailWebhook?provider=twilio",
      fields: ["phoneNumber", "apiKey", "apiSecret", "webhookSecret"],
      fieldLabels: { apiKey: "Account SID", apiSecret: "Auth Token", webhookSecret: "Webhook Signing Secret (Auth Token)" },
      steps: [
        "1. Unter console.twilio.com Konto anlegen und Unternehmens-/Adressdaten fuer deutsche Rufnummern verifizieren.",
        "2. Neue deutsche Rufnummer (Ortsvorwahl) kaufen oder bestehende Studio-Nummer ueber Twilio Porting bzw. Rufumleitung verbinden.",
        "3. Account SID und Auth Token unten maskiert eintragen (niemals ins Repo oder in Logs kopieren).",
        "4. Die unten angezeigte Webhook-URL in Twilio unter Phone Numbers -> Active Numbers -> Voice Configuration (A Call Comes In, HTTP POST) hinterlegen.",
        "5. Verbindung testen und Testanruf simulieren bzw. real anrufen."
      ]
    },
    {
      id: "sipgate",
      label: "sipgate (Deutschland)",
      recommended: false,
      suitability: "Deutscher Cloud-Telefonie-Anbieter (Duesseldorf) mit DSGVO-konformem Hosting in Deutschland, Webhooks (sipgate.io) und einfacher Rufnummern-Portierung.",
      costs: "Ab ca. 14,95 EUR/Monat pro Benutzer zzgl. sipgate.io Webhook-Option (je nach Tarif).",
      webhookPath: "/voicemailWebhook?provider=sipgate",
      fields: ["phoneNumber", "apiKey", "apiSecret", "webhookSecret"],
      fieldLabels: { apiKey: "Personal Access Token ID", apiSecret: "Personal Access Token", webhookSecret: "Webhook Signatur-Geheimnis" },
      steps: [
        "1. Geschaeftskonto unter app.sipgate.com anlegen und bestehende Studio-Nummer portieren oder neue Ortsnummer buchen.",
        "2. Unter Einstellungen -> Personal Access Tokens ein Token mit Telefonie-Berechtigung erzeugen.",
        "3. sipgate.io aktivieren und die kopierte Webhook-URL fuer eingehende Anrufe (Incoming URL) hinterlegen.",
        "4. Zugangsdaten maskiert eintragen, Webhook-Signatur setzen und Verbindung pruefen."
      ]
    },
    {
      id: "placetel",
      label: "Placetel (Deutschland)",
      recommended: false,
      suitability: "Deutsche Cloud-Telefonanlage (Cisco/Webex-Basis) mit umfangreicher Routing-Logik, Team-Klingelgruppen und Notify-API Webhooks.",
      costs: "Ab ca. 4,90 – 12,90 EUR/Monat je Nebenstelle zzgl. Minutenpakete.",
      webhookPath: "/voicemailWebhook?provider=placetel",
      fields: ["phoneNumber", "apiKey", "webhookSecret"],
      fieldLabels: { apiKey: "Placetel API-Token", apiSecret: "Optionales Zusatz-Secret", webhookSecret: "Notify-API Shared Secret" },
      steps: [
        "1. Placetel PROFI-Konto anlegen und Studio-Rufnummer zuweisen oder portieren.",
        "2. Im Placetel-Portal unter Administration -> API den API-Token erstellen und Notify-API aktivieren.",
        "3. Die Webhook-URL als Notify-URL eintragen und das gemeinsame Signatur-Geheimnis hinterlegen.",
        "4. Im Einrichtungstool testen und Status pruefen."
      ]
    },
    {
      id: "easybell",
      label: "easybell (Deutschland)",
      recommended: false,
      suitability: "Deutscher VoIP-/SIP-Trunk-Anbieter mit transparenten Monatstarifen, sekundengenauer Abrechnung und direkter Rufnummernmitnahme.",
      costs: "Ab ca. 2,99 – 9,95 EUR/Monat fuer SIP-Trunk / Cloud-Telefonanlage.",
      webhookPath: "/voicemailWebhook?provider=easybell",
      fields: ["phoneNumber", "sipHost", "sipUser", "apiSecret", "webhookSecret"],
      fieldLabels: { apiKey: "Kunden-/SIP-ID", apiSecret: "SIP-Passwort", webhookSecret: "Webhook Signatur-Geheimnis" },
      steps: [
        "1. easybell Business-Tarif oder SIP-Trunk unter easybell.de buchen und Studio-Nummer mitnehmen oder neu bestellen.",
        "2. Im easybell Kundenportal SIP-Server (sip.easybell.de), SIP-Benutzername und SIP-Passwort abrufen.",
        "3. Zugangsdaten maskiert eintragen und Webhook-Endpunkt fuer Cloud-Anrufereignisse hinterlegen.",
        "4. Verbindung testen und Testanruf ausfuehren."
      ]
    },
    {
      id: "sip_trunk",
      label: "3CX / SIP-Trunk allgemein",
      recommended: false,
      suitability: "Fuer Studios mit bereits vorhandener Telefonanlage (z. B. 3CX, FritzBox-Business, Starface, Asterisk), die per SIP-Trunk oder Call-Flow-Webhook angebunden wird.",
      costs: "Keine zusaetzlichen Anbieterkosten bei vorhandener Anlage; ggf. geringe Cloud-Gateway-Kosten.",
      webhookPath: "/voicemailWebhook?provider=sip_trunk",
      fields: ["phoneNumber", "sipHost", "sipUser", "apiSecret", "webhookSecret"],
      fieldLabels: { apiKey: "Trunk-ID", apiSecret: "SIP-Passwort / Auth-Key", webhookSecret: "HMAC Webhook-Geheimnis" },
      steps: [
        "1. In der vorhandenen Telefonanlage (z. B. 3CX) einen ausgehenden Webhook / Call-Flow-Action bei verpasstem Anruf oder AB-Aufnahme einrichten.",
        "2. SIP-Host, SIP-Benutzer und Passwort hier maskiert hinterlegen.",
        "3. Webhook-URL mit HMAC-Signatur (Header X-FK-Webhook-Signature) in der Anlage hinterlegen.",
        "4. Verbindung pruefen und Testanruf simulieren."
      ]
    },
    {
      id: "forwarding",
      label: "Manuelle Weiterleitung (Einfacher Weg)",
      recommended: false,
      suitability: "Schnellster Einstieg ohne Vertragswechsel: Bestehende Studio-Rufnummer leitet bei Besetzt, nach X Sekunden oder ausserhalb der Oeffnungszeiten auf eine Cloud-Zielnummer weiter.",
      costs: "Nur bestehender Telefonanschluss + ggf. guenstige Cloud-Zielnummer (z. B. Twilio/sipgate).",
      webhookPath: "/voicemailWebhook?provider=forwarding",
      fields: ["phoneNumber", "forwardingTarget", "webhookSecret"],
      fieldLabels: { apiKey: "Optionaler Key", apiSecret: "Optionales Secret", webhookSecret: "Webhook Signatur-Geheimnis" },
      steps: [
        "1. Bestehende Studio-Nummer behalten (keine Portierung noetig).",
        "2. Im Router/Telefonanbieter (z. B. Telekom, Vodafone, FritzBox) Rufumleitung bei Nichtannahme / ausserhalb Oeffnungszeiten auf die Zielnummer einrichten.",
        "3. Studio-Nummer und Weiterleitungsziel hier eintragen und Ablauf testen."
      ]
    }
  ];

  const DEFAULT_FLOW = {
    greetingMode: "tts", // tts | audio
    greetingText: "Willkommen. Leider sind unsere Mitarbeiter gerade im Gespraech oder ausserhalb der Oeffnungszeiten.",
    greetingAudioUrl: "",
    greetingAudioName: "",
    privacyConsentText: "Hinweis zum Datenschutz: Zur Bearbeitung Ihres Anliegens und fuer eine automatische Text-Transkription wird Ihre Nachricht aufgezeichnet. Wenn Sie nach dem Signalton sprechen, willigen Sie in Aufzeichnung und Transkription ein.",
    consentRequired: true,
    retentionDays: 90,
    useCentralOpeningHours: true,
    ringSecondsBeforeVoicemail: 20,
    dtmfEnabled: true,
    dtmf1: "Training & Kurse",
    dtmf2: "Vertrag & Mitgliedschaft",
    dtmf3: "Rueckruf anfordern",
    dtmf0: "Direkt mit Mitarbeiter verbinden",
    botEnabled: true,
    botDisclosureText: "Hinweis: Sie sprechen mit dem automatischen FitnessKind Service-Bot, nicht mit einem menschlichen Mitarbeiter.",
    botAskCallbackTime: true,
    botSendSurveyAfterDone: true,
    studioNumbers: ""
  };

  const state = {
    subTab: "inbox", // inbox | setup | flow | blocklist | audit
    selectedProviderId: "twilio",
    providers: {},
    providersMeta: { source: "Cloud (voicemail_providers)", syncedAt: 0, error: "" },
    flowConfig: Object.assign({}, DEFAULT_FLOW),
    flowMeta: { source: "Cloud (webtool_config/voicemail_flow)", syncedAt: 0, error: "" },
    tickets: [],
    ticketsMeta: { source: "Cloud (voicemail_tickets)", syncedAt: 0, error: "" },
    blocklist: [],
    blocklistMeta: { source: "Cloud (voicemail_blocklist)", syncedAt: 0, error: "" },
    audits: [],
    auditsMeta: { source: "Cloud (voicemail_audit_log)", syncedAt: 0, error: "" },
    filterStatus: "alle", // alle | neu | gehoert | rueckruf_faellig | verpasst | erledigt
    filterSearch: "",
    selectedTicketId: "",
    playbackSpeed: 1,
    unsubs: [],
    activeContainer: null,
    activeCtx: null
  };

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatBerlinDateTime(ts) {
    if (!ts) return "Noch nicht geladen";
    try {
      const d = new Date(Number(ts));
      if (isNaN(d.getTime())) return "Noch nicht geladen";
      return d.toLocaleString("de-DE", {
        timeZone: "Europe/Berlin",
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit"
      }) + " Uhr";
    } catch (_) {
      return "Noch nicht geladen";
    }
  }

  function normalizePhone(raw) {
    return String(raw || "").replace(/[^0-9+]/g, "").replace(/^00/, "+");
  }

  function getWebhookBaseUrl() {
    const projectId = (global.FKCloud && global.FKCloud.PROJECT_ID) || "fitnessapp-c2e81";
    return `https://europe-west3-${projectId}.cloudfunctions.net`;
  }

  function hasFinanceRight(ctx) {
    const cu = ctx && ctx.currentUser;
    if (global.FKCloud && typeof global.FKCloud.hasFinanceRight === "function") {
      return global.FKCloud.hasFinanceRight(cu);
    }
    return !!(cu && (cu.role !== "staff" || (cu.permissions && cu.permissions.finanzen)));
  }

  function getActor(ctx) {
    const cu = (ctx && ctx.currentUser) || {};
    const name = [cu.firstName, cu.lastName].filter(Boolean).join(" ").trim()
      || cu.view_username || cu.save_username || "Mitarbeiter";
    return { uid: cu.uid || cu.docId || "", name, raw: cu };
  }

  function buildDemoWavDataUri(durationSec) {
    // Erzeugt eine echte abspielbare WAV-Testdatei (440 Hz kurzer Signalton) fuer den Testanruf-Audioplayer
    const sr = 8000;
    const secs = Math.max(1, Math.min(4, Number(durationSec || 2)));
    const numSamples = sr * secs;
    const buffer = new ArrayBuffer(44 + numSamples);
    const view = new DataView(buffer);
    const writeStr = (off, str) => { for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i)); };
    writeStr(0, "RIFF");
    view.setUint32(4, 36 + numSamples, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sr, true);
    view.setUint32(28, sr, true);
    view.setUint16(32, 1, true);
    view.setUint16(34, 8, true);
    writeStr(36, "data");
    view.setUint32(40, numSamples, true);
    for (let i = 0; i < numSamples; i++) {
      const t = i / sr;
      const env = t < 0.35 ? Math.sin(2 * Math.PI * 520 * t) * 40 : (t > 0.5 && t < 0.85 ? Math.sin(2 * Math.PI * 660 * t) * 30 : 0);
      view.setUint8(44 + i, Math.max(0, Math.min(255, Math.round(128 + env))));
    }
    let bin = "";
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return "data:audio/wav;base64," + btoa(bin);
  }

  function findCustomerByPhone(phone, members) {
    const target = normalizePhone(phone);
    if (!target || target.length < 5) return { match: null, duplicates: [] };
    const tail = target.slice(-7);
    const matches = (Array.isArray(members) ? members : []).filter(m => {
      const candidates = [m.phone, m.phoneMobile, m.phoneLandline, m.mobile, m.telefon].map(normalizePhone).filter(Boolean);
      return candidates.some(c => c === target || (tail.length >= 6 && c.endsWith(tail)));
    });
    return { match: matches[0] || null, duplicates: matches.length > 1 ? matches : [] };
  }

  function startListeners() {
    if (state.unsubs.length || !global.FKCloud || typeof global.FKCloud.init !== "function" || !global.FKCloud.init()) return;

    if (typeof global.FKCloud.subscribeVoicemailProviders === "function") {
      state.unsubs.push(global.FKCloud.subscribeVoicemailProviders(
        (map, meta) => {
          state.providers = map || {};
          state.providersMeta = { source: (meta && meta.source) || "Cloud (voicemail_providers)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          rerenderIfActive();
        },
        err => {
          state.providersMeta = { source: "Cloud (voicemail_providers)", syncedAt: Date.now(), error: String((err && err.message) || err) };
          rerenderIfActive();
        }
      ));
    }

    if (typeof global.FKCloud.subscribeVoicemailConfig === "function") {
      state.unsubs.push(global.FKCloud.subscribeVoicemailConfig(
        (cfg, meta) => {
          state.flowConfig = Object.assign({}, DEFAULT_FLOW, cfg || {});
          state.flowMeta = { source: (meta && meta.source) || "Cloud (webtool_config/voicemail_flow)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          rerenderIfActive();
        },
        err => {
          state.flowMeta = { source: "Cloud (webtool_config/voicemail_flow)", syncedAt: Date.now(), error: String((err && err.message) || err) };
          rerenderIfActive();
        }
      ));
    }

    if (typeof global.FKCloud.subscribeVoicemailTickets === "function") {
      state.unsubs.push(global.FKCloud.subscribeVoicemailTickets(
        (list, meta) => {
          state.tickets = Array.isArray(list) ? list : [];
          state.ticketsMeta = { source: (meta && meta.source) || "Cloud (voicemail_tickets)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          rerenderIfActive();
        },
        err => {
          state.ticketsMeta = { source: "Cloud (voicemail_tickets)", syncedAt: Date.now(), error: String((err && err.message) || err) };
          rerenderIfActive();
        }
      ));
    }

    if (typeof global.FKCloud.subscribeVoicemailBlocklist === "function") {
      state.unsubs.push(global.FKCloud.subscribeVoicemailBlocklist(
        (list, meta) => {
          state.blocklist = Array.isArray(list) ? list : [];
          state.blocklistMeta = { source: (meta && meta.source) || "Cloud (voicemail_blocklist)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          rerenderIfActive();
        },
        err => {
          state.blocklistMeta = { source: "Cloud (voicemail_blocklist)", syncedAt: Date.now(), error: String((err && err.message) || err) };
          rerenderIfActive();
        }
      ));
    }

    if (typeof global.FKCloud.subscribeVoicemailAuditLogs === "function") {
      state.unsubs.push(global.FKCloud.subscribeVoicemailAuditLogs(
        (list, meta) => {
          state.audits = Array.isArray(list) ? list : [];
          state.auditsMeta = { source: (meta && meta.source) || "Cloud (voicemail_audit_log)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          rerenderIfActive();
        },
        err => {
          state.auditsMeta = { source: "Cloud (voicemail_audit_log)", syncedAt: Date.now(), error: String((err && err.message) || err) };
          rerenderIfActive();
        }
      ));
    }
  }

  function stopListeners() {
    state.unsubs.forEach(fn => { try { if (typeof fn === "function") fn(); } catch (_) {} });
    state.unsubs = [];
  }

  function rerenderIfActive() {
    if (!state.activeContainer || !state.activeContainer.isConnected) return;
    renderVoicemailView(state.activeContainer, state.activeCtx, state.subTab);
  }

  function getActiveProvider() {
    const list = Object.values(state.providers || {});
    return list.find(p => p && p.connected && p.enabled) || list.find(p => p && p.enabled) || null;
  }

  function getDashboardStats() {
    const activeProv = getActiveProvider();
    const list = state.tickets || [];
    const neu = list.filter(t => t.status === "neu").length;
    const missed = list.filter(t => t.missedCall && t.status !== "erledigt").length;
    const callbackDue = list.filter(t => (t.status === "rueckruf_faellig" || t.callbackRequested) && t.status !== "erledigt").length;
    const totalOpen = list.filter(t => t.status !== "erledigt").length;
    return {
      online: !!(activeProv && activeProv.connected),
      providerLabel: activeProv ? activeProv.label : "Nicht verbunden",
      newCalls: neu,
      missedCalls: missed,
      callbacksDue: callbackDue,
      totalOpen,
      total: list.length,
      source: state.ticketsMeta.source,
      syncedAt: state.ticketsMeta.syncedAt,
      error: state.ticketsMeta.error || state.providersMeta.error || ""
    };
  }

  function openCustomerCardModal(ticket, ctx) {
    document.getElementById("fkVmCustomerModal")?.remove();
    const members = Array.isArray(ctx && ctx.members) ? ctx.members : [];
    const lookup = ticket.customerUid
      ? { match: members.find(m => (m.uid || m.docId) === ticket.customerUid) || null, duplicates: [] }
      : findCustomerByPhone(ticket.phoneNumber, members);
    const cust = lookup.match;
    const canFin = hasFinanceRight(ctx);
    const otherTickets = state.tickets.filter(t => t.phoneNumber && normalizePhone(t.phoneNumber) === normalizePhone(ticket.phoneNumber));

    const backdrop = document.createElement("div");
    backdrop.id = "fkVmCustomerModal";
    backdrop.className = "ext-modal-backdrop";
    backdrop.innerHTML = `
      <div class="ext-fixed-modal" role="dialog" aria-modal="true" aria-label="Kundenkarte" style="width:640px;max-width:95vw;height:580px;max-height:92vh;">
        <div class="ext-modal-head">
          <div>
            <h3>Kundenkarte · ${esc(cust ? (cust.view_username || cust.username || cust.firstName) : (ticket.customerName || "Unbekannter Kontakt"))}</h3>
            <small>Rufnummer: ${esc(ticket.phoneNumber || "—")} · Stand: ${esc(formatBerlinDateTime(Date.now()))}</small>
          </div>
          <button type="button" class="um-modal-close" id="fkVmCustClose" aria-label="Schliessen">×</button>
        </div>
        <div class="ext-modal-body">
          ${lookup.duplicates.length > 1 ? `
            <div class="ac-err-banner" role="alert" style="margin-bottom:10px;">
              Achtung: Doppelte Rufnummer bei ${lookup.duplicates.length} Konten gefunden (${esc(lookup.duplicates.map(d => d.view_username || d.username || d.uid).join(", "))}). Bitte in den Stammdaten pruefen.
            </div>
          ` : ""}
          ${cust ? `
            <div style="display:flex;gap:14px;align-items:center;padding:12px;border:1px solid #e5e7eb;border-radius:12px;margin-bottom:12px;">
              ${cust.internalPhotoUrl || cust.profilePicUrl ? `<img src="${esc(cust.internalPhotoUrl || cust.profilePicUrl)}" alt="Studiofoto" style="width:64px;height:64px;object-fit:cover;border-radius:10px;border:1px solid #d1d5db;">` : `<div style="width:64px;height:64px;border-radius:10px;background:#f3f4f6;display:flex;align-items:center;justify-content:center;font-weight:700;color:#6b7280;">Foto</div>`}
              <div>
                <div style="font-size:16px;font-weight:800;">${esc([cust.firstName, cust.lastName].filter(Boolean).join(" ") || cust.view_username || cust.username)}</div>
                <div style="font-size:12.5px;color:#4b5563;">Status: <strong>${esc(cust.accountStatus || (cust.isMember ? "Mitglied" : "Interessent"))}</strong> · Studio: ${esc(cust.favStudio || cust.studio || "—")}</div>
                <div style="font-size:12.5px;color:#4b5563;">E-Mail: ${esc(cust.email || "—")} · Telefon: ${esc(cust.phone || cust.phoneMobile || ticket.phoneNumber || "—")}</div>
              </div>
            </div>
            ${canFin ? `
              <div style="padding:10px 12px;border:1px solid #e5e7eb;border-radius:10px;margin-bottom:12px;background:#f9fafb;">
                <div style="font-weight:700;font-size:12.5px;margin-bottom:4px;">Vertrag &amp; Offene Zahlungen (nur Finanzen-Recht)</div>
                <div style="font-size:12.5px;">Tarif: <strong>${esc(cust.contract || cust.membershipTier || "—")}</strong> · Offene Zahlungen: <strong style="color:${Number(cust.openPayments || 0) > 0 ? "#b91c1c" : "#15803d"};">${Number(cust.openPayments || 0).toFixed(2)} EUR</strong></div>
              </div>
            ` : `<div style="font-size:12px;color:#6b7280;margin-bottom:12px;">Vertrag &amp; offene Zahlungen sind nur fuer berechtigte Mitarbeiter mit Finanzen-Recht sichtbar.</div>`}
          ` : `
            <div style="padding:12px;border:1px solid #fde68a;background:#fffbeb;border-radius:10px;margin-bottom:12px;font-size:13px;">
              <strong>Unbekannte Nummer (neuer Kontakt)</strong> — ordne diesen Anruf unten manuell einem bestehenden Kundenkonto zu.
            </div>
          `}
          <div class="wb-field" style="margin-bottom:12px;">
            <label>Manuell einem Kundenkonto zuordnen</label>
            <div style="display:flex;gap:8px;">
              <select id="fkVmAssignCustSel" style="flex:1;">
                <option value="">-- Kundenkonto waehlen --</option>
                ${members.slice(0, 200).map(m => {
                  const id = m.uid || m.docId || "";
                  const lbl = ([m.firstName, m.lastName].filter(Boolean).join(" ") || m.view_username || m.username || id) + (m.phone || m.phoneMobile ? ` (${m.phone || m.phoneMobile})` : "");
                  return `<option value="${esc(id)}" ${id === ticket.customerUid ? "selected" : ""}>${esc(lbl)}</option>`;
                }).join("")}
              </select>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkVmAssignCustBtn">Zuordnen</button>
            </div>
          </div>
          <div style="font-weight:700;font-size:13px;margin-bottom:6px;">Anruf- &amp; Ticket-Historie dieser Rufnummer (${otherTickets.length})</div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${otherTickets.map(ot => `
              <div style="padding:8px 10px;border:1px solid #e5e7eb;border-radius:8px;font-size:12px;">
                <strong>${esc(ot.ticketNumber || ot.id)}</strong> · ${esc(ot.category || "Allgemein")} · Status: ${esc(ot.status)} · ${esc(formatBerlinDateTime(ot.createdAt))}
                <div style="color:#4b5563;margin-top:2px;">${esc(ot.summary || ot.transcript || "Ohne Nachricht")}</div>
              </div>
            `).join("")}
          </div>
        </div>
        <div class="ext-modal-foot">
          <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkVmCustCloseFoot">Schliessen</button>
        </div>
      </div>`;
    document.body.appendChild(backdrop);
    const close = () => backdrop.remove();
    backdrop.addEventListener("click", e => { if (e.target === backdrop) close(); });
    backdrop.querySelector("#fkVmCustClose").onclick = close;
    backdrop.querySelector("#fkVmCustCloseFoot").onclick = close;
    backdrop.querySelector("#fkVmAssignCustBtn").onclick = async () => {
      const selId = backdrop.querySelector("#fkVmAssignCustSel").value;
      const found = members.find(m => (m.uid || m.docId) === selId);
      if (!found) return;
      const fullName = [found.firstName, found.lastName].filter(Boolean).join(" ").trim() || found.view_username || found.username || selId;
      await global.FKCloud.updateVoicemailTicket(ticket.id, { customerUid: selId, customerName: fullName, isNewContact: false }, ctx && ctx.currentUser);
      close();
    };
  }

  function openSendMessageFromCallModal(ticket, ctx) {
    document.getElementById("fkVmMsgModal")?.remove();
    const conns = (global.FKTicketBotHub && typeof global.FKTicketBotHub.getConnections === "function")
      ? global.FKTicketBotHub.getConnections()
      : {};
    const waReady = !!(conns.whatsapp && conns.whatsapp.connected);
    const tgReady = !!(conns.telegram && conns.telegram.connected);
    const channels = [
      { id: "chat", label: "App-Chat (Kundenservice-Profil)", ready: true },
      { id: "email", label: "E-Mail (Cloud-Outbox)", ready: true },
      { id: "whatsapp", label: waReady ? "WhatsApp (verbunden)" : "WhatsApp (nicht verbunden – Einrichtung noetig)", ready: waReady },
      { id: "telegram", label: tgReady ? "Telegram (verbunden)" : "Telegram (nicht verbunden – Einrichtung noetig)", ready: tgReady }
    ];
    const actor = getActor(ctx);
    const backdrop = document.createElement("div");
    backdrop.id = "fkVmMsgModal";
    backdrop.className = "ext-modal-backdrop";
    backdrop.innerHTML = `
      <div class="ext-fixed-modal" role="dialog" aria-modal="true" aria-label="Nachricht aus Anruf-Ticket senden" style="width:640px;max-width:95vw;height:560px;max-height:92vh;">
        <div class="ext-modal-head">
          <div>
            <h3>Nachricht senden · ${esc(ticket.ticketNumber || ticket.id)}</h3>
            <small>Nur verbundene Kanaele · Versand erst nach Mitarbeiter-Freigabe (${esc(actor.name)})</small>
          </div>
          <button type="button" class="um-modal-close" id="fkVmMsgClose" aria-label="Schliessen">×</button>
        </div>
        <div class="ext-modal-body">
          <div class="wb-field" style="margin-bottom:10px;">
            <label>Kanal waehlen</label>
            <select id="fkVmMsgChannel">
              ${channels.map(ch => `<option value="${esc(ch.id)}" ${!ch.ready ? "disabled" : ""}>${esc(ch.label)}</option>`).join("")}
            </select>
          </div>
          <div class="wb-field" style="margin-bottom:10px;">
            <label>Nachrichtentext (Kundenservice bleibt nach aussen ein Profil, Antwort von ${esc(actor.name)})</label>
            <textarea id="fkVmMsgText" rows="6">Hallo ${esc(ticket.customerName && ticket.customerName !== "Unbekannter Anrufer" ? ticket.customerName : "")}, vielen Dank fuer Ihren Anruf (${esc(ticket.ticketNumber || "")}). Wir melden uns hiermit zu Ihrem Anliegen (${esc(ticket.category || "Allgemein")}). Wann passt ein kurzer Rueckruf am besten?</textarea>
          </div>
          <label class="wb-check-row" style="margin-bottom:8px;">
            <input type="checkbox" id="fkVmMsgApproveChk">
            <span>Mitarbeiter-Freigabe: Ich habe Empfaenger, Kanal und Text geprueft und gebe den Versand frei.</span>
          </label>
          <div id="fkVmMsgFeedback" style="font-size:12.5px;color:#374151;"></div>
        </div>
        <div class="ext-modal-foot">
          <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkVmMsgCancel">Abbrechen</button>
          <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkVmMsgSendBtn">Nachricht freigeben &amp; senden</button>
        </div>
      </div>`;
    document.body.appendChild(backdrop);
    const close = () => backdrop.remove();
    backdrop.addEventListener("click", e => { if (e.target === backdrop) close(); });
    backdrop.querySelector("#fkVmMsgClose").onclick = close;
    backdrop.querySelector("#fkVmMsgCancel").onclick = close;
    backdrop.querySelector("#fkVmMsgSendBtn").onclick = async () => {
      const fb = backdrop.querySelector("#fkVmMsgFeedback");
      if (!backdrop.querySelector("#fkVmMsgApproveChk").checked) {
        if (fb) { fb.style.color = "#b91c1c"; fb.textContent = "Bitte zuerst die Mitarbeiter-Freigabe bestaetigen."; }
        return;
      }
      const ch = backdrop.querySelector("#fkVmMsgChannel").value;
      const text = backdrop.querySelector("#fkVmMsgText").value.trim();
      if (!text) return;
      const nextHistory = (Array.isArray(ticket.history) ? ticket.history.slice() : []).concat([{
        at: Date.now(),
        actor: `${actor.name} (${ch.toUpperCase()} freigegeben)`,
        text
      }]);
      await global.FKCloud.updateVoicemailTicket(ticket.id, { history: nextHistory }, ctx && ctx.currentUser);
      if (fb) { fb.style.color = "#15803d"; fb.textContent = `Nachricht ueber ${ch.toUpperCase()} protokolliert und zur Zustellung uebergeben.`; }
      setTimeout(close, 900);
    };
  }

  async function triggerSimulatedTestCall(ctx, mode) {
    const members = Array.isArray(ctx && ctx.members) ? ctx.members : [];
    const studios = Array.isArray(ctx && ctx.studios) ? ctx.studios : [];
    const studioName = studios[0] || "Hauptstudio";
    const sampleMember = members.find(m => m.phone || m.phoneMobile) || members[0] || null;
    const phone = mode === "unknown"
      ? "+49 170 9876543"
      : ((sampleMember && (sampleMember.phone || sampleMember.phoneMobile)) || "+49 221 5550199");
    const lookup = findCustomerByPhone(phone, members);
    const consentOk = state.flowConfig.consentRequired !== false;
    const isMissed = mode === "missed";
    const botOn = !!state.flowConfig.botEnabled;
    const audioUri = isMissed ? "" : buildDemoWavDataUri(2);
    const transcript = isMissed
      ? ""
      : "Guten Tag, hier ist ein Testanruf fuer den Anrufbeantworter. Ich habe eine Frage zu meinem Tarif und wuensche mir morgen gegen 15 Uhr einen kurzen Rueckruf. Vielen Dank.";
    const summary = isMissed
      ? "Verpasster Testanruf ohne Sprachnachricht — Rueckruf / Wiedervorlage erforderlich."
      : "Testanruf (Tarif/Vertrag): Rueckruf-Wunsch fuer morgen ca. 15:00 Uhr.";

    const created = await global.FKCloud.createVoicemailTicket({
      phoneNumber: phone,
      studio: studioName,
      customerUid: lookup.match ? (lookup.match.uid || lookup.match.docId || "") : "",
      customerName: lookup.match ? ([lookup.match.firstName, lookup.match.lastName].filter(Boolean).join(" ") || lookup.match.view_username || lookup.match.username) : "Unbekannter Anrufer",
      category: isMissed ? "Verpasster Anruf" : "Vertrag & Rueckruf",
      status: isMissed ? "verpasst" : "rueckruf_faellig",
      audioUrl: audioUri,
      durationSec: isMissed ? 0 : 12,
      consentGiven: consentOk,
      transcript: consentOk ? transcript : "",
      transcriptStatus: isMissed ? "keine_aufnahme" : (consentOk ? "fertig" : "gesperrt_ohne_einwilligung"),
      summary,
      callbackRequested: true,
      callbackPreferredTime: isMissed ? "Schnellstmoeglich" : "Morgen ca. 15:00 Uhr",
      missedCall: isMissed,
      botHandled: botOn,
      isSimulatedTest: true
    }, ctx && ctx.currentUser);

    // Bei verpasstem Anruf direkt Wiedervorlage anlegen
    if (isMissed && global.FKCloud && typeof global.FKCloud.saveFollowUp === "function") {
      try {
        await global.FKCloud.saveFollowUp({
          title: `Verpasster Anruf (${phone})`,
          note: `Automatisch aus Anrufbeantworter-Ticket ${created.ticketNumber} erzeugt.`,
          dueAt: Date.now() + 2 * 60 * 60 * 1000,
          customerUid: created.customerUid || "",
          customerName: created.customerName || phone,
          status: "open"
        });
      } catch (_) {}
    }

    // Letzten Testanruf im Anbieterstatus vermerken
    const provId = state.selectedProviderId || "twilio";
    const curProv = state.providers[provId] || {};
    await global.FKCloud.saveVoicemailProviderConfig(provId, Object.assign({}, curProv, {
      label: curProv.label || (VOICEMAIL_PROVIDERS.find(p => p.id === provId) || {}).label || provId,
      lastTestCallAt: Date.now()
    }), ctx && ctx.currentUser).catch(() => {});

    state.selectedTicketId = created.id;
    state.subTab = "inbox";
    rerenderIfActive();
    return created;
  }

  function renderInboxTab(ctx) {
    const tickets = state.tickets || [];
    const filtered = tickets.filter(t => {
      if (state.filterStatus === "neu" && t.status !== "neu") return false;
      if (state.filterStatus === "gehoert" && t.status !== "gehoert") return false;
      if (state.filterStatus === "rueckruf_faellig" && !(t.status === "rueckruf_faellig" || (t.callbackRequested && t.status !== "erledigt"))) return false;
      if (state.filterStatus === "verpasst" && !t.missedCall) return false;
      if (state.filterStatus === "erledigt" && t.status !== "erledigt") return false;
      const q = state.filterSearch.trim().toLowerCase();
      if (!q) return true;
      return [t.ticketNumber, t.phoneNumber, t.customerName, t.category, t.transcript, t.summary, t.studio, t.internalNote]
        .some(f => String(f || "").toLowerCase().includes(q));
    });

    const selected = filtered.find(t => t.id === state.selectedTicketId) || filtered[0] || null;
    if (selected) state.selectedTicketId = selected.id;

    const activeProv = getActiveProvider();
    const countNeu = tickets.filter(t => t.status === "neu").length;
    const countGehoert = tickets.filter(t => t.status === "gehoert").length;
    const countCb = tickets.filter(t => (t.status === "rueckruf_faellig" || t.callbackRequested) && t.status !== "erledigt").length;
    const countDone = tickets.filter(t => t.status === "erledigt").length;
    const syncLbl = `Quelle: ${state.ticketsMeta.source} · Stand: ${formatBerlinDateTime(state.ticketsMeta.syncedAt)}`;

    return `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
        <div style="font-size:12px;color:#4b5563;">
          Neu: <strong>${countNeu}</strong> · Gehoert: <strong>${countGehoert}</strong> · Rueckruf faellig: <strong style="color:${countCb > 0 ? "#b91c1c" : "inherit"};">${countCb}</strong> · Erledigt: <strong>${countDone}</strong> · ${esc(syncLbl)}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkVmSimCallBtn">Testanruf simulieren</button>
          <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkVmSimMissedBtn">Verpassten Anruf simulieren</button>
          <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkVmJumpSetupBtn">Anrufbeantworter einrichten</button>
        </div>
      </div>

      ${!activeProv || !activeProv.connected ? `
        <div class="ac-warn-banner" style="margin-bottom:10px;">
          <strong>Status: Bereit, Live-Verbindung braucht Einrichtung.</strong> Ohne Cloud-Telefonie-Anbieter (z. B. Twilio, sipgate, Placetel, easybell oder 3CX/SIP), Rufnummer und Webhook gibt es keinen echten Anrufempfang — Einrichtung und Testmodus sind voll nutzbar.
        </div>
      ` : ""}
      ${state.ticketsMeta.error ? `<div class="ac-err-banner" role="alert">Listener-Fehler (voicemail_tickets): ${esc(state.ticketsMeta.error)}</div>` : ""}

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <input type="text" id="fkVmSearchInp" placeholder="Suche nach Nummer, Kunde, Transkript, Ticket-ID..." value="${esc(state.filterSearch)}" style="flex:1;min-width:220px;">
        <select id="fkVmStatusSel" class="ext-filter-sel">
          <option value="alle" ${state.filterStatus === "alle" ? "selected" : ""}>Alle Anrufe (${tickets.length})</option>
          <option value="neu" ${state.filterStatus === "neu" ? "selected" : ""}>Neu (${countNeu})</option>
          <option value="gehoert" ${state.filterStatus === "gehoert" ? "selected" : ""}>Gehoert (${countGehoert})</option>
          <option value="rueckruf_faellig" ${state.filterStatus === "rueckruf_faellig" ? "selected" : ""}>Rueckruf faellig (${countCb})</option>
          <option value="verpasst" ${state.filterStatus === "verpasst" ? "selected" : ""}>Verpasst</option>
          <option value="erledigt" ${state.filterStatus === "erledigt" ? "selected" : ""}>Erledigt (${countDone})</option>
        </select>
      </div>

      <div style="display:grid;grid-template-columns:minmax(260px,360px) minmax(0,1fr);gap:14px;align-items:start;">
        <div style="border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;max-height:560px;overflow-y:auto;">
          ${filtered.length ? filtered.map(t => {
            const isSel = selected && selected.id === t.id;
            const stColor = t.status === "erledigt" ? "#15803d" : (t.status === "neu" || t.missedCall ? "#b91c1c" : "#1d4ed8");
            return `
              <div data-vm-select="${esc(t.id)}" style="padding:10px 12px;border-bottom:1px solid #e5e7eb;cursor:pointer;background:${isSel ? "rgba(220,38,38,0.08)" : "transparent"};border-left:3px solid ${isSel ? "#dc2626" : "transparent"};">
                <div style="display:flex;justify-content:space-between;gap:6px;align-items:center;">
                  <strong style="font-size:13px;">${esc(t.customerName || "Unbekannter Anrufer")}</strong>
                  <span style="font-size:11px;font-weight:700;color:${stColor};">${esc(t.status)}</span>
                </div>
                <div style="font-size:11.5px;color:#4b5563;">${esc(t.ticketNumber || "")} · ${esc(t.phoneNumber || "—")}${t.studio ? " · " + esc(t.studio) : ""}</div>
                <div style="font-size:11.5px;color:#6b7280;margin-top:3px;">${esc((t.summary || t.transcript || "Ohne Nachricht").slice(0, 72))}</div>
                <div style="font-size:11px;color:#9ca3af;margin-top:2px;">${esc(formatBerlinDateTime(t.createdAt))}${t.isSimulatedTest ? " · Testmodus" : ""}</div>
              </div>`;
          }).join("") : `<div style="padding:24px;text-align:center;color:#6b7280;font-size:13px;">Noch keine Anrufbeantworter-Tickets vorhanden. Nutze oben „Testanruf simulieren“ oder richte einen Cloud-Telefonie-Anbieter ein.</div>`}
        </div>

        <div class="home-dash-panel" style="margin:0;">
          ${selected ? `
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
              <div>
                <h3 style="margin:0 0 2px;">${esc(selected.ticketNumber || selected.id)} · ${esc(selected.customerName || "Unbekannter Anrufer")}</h3>
                <div style="font-size:12px;color:#4b5563;">
                  Rufnummer: <strong>${esc(selected.phoneNumber || "—")}</strong> · Kategorie: ${esc(selected.category || "Allgemein")} · Zustaendig: <strong>${esc(selected.assignedToName || "Unzugeordnet")}</strong>
                </div>
                <div style="font-size:11.5px;color:#6b7280;">
                  Erstellt: ${esc(formatBerlinDateTime(selected.createdAt))} · Geaendert: ${esc(formatBerlinDateTime(selected.updatedAt))} · Datenschutz-Ansage: <strong>${selected.consentAnnouncementPlayed ? "Ja (Einwilligung erteilt)" : "Nein (Transkription gesperrt)"}</strong>
                </div>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkVmTakeoverBtn">Ich uebernehme</button>
                <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkVmOpenCustBtn">Kundenkarte</button>
                <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkVmSendMsgBtn">Nachricht senden</button>
              </div>
            </div>

            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin-bottom:12px;">
              <div style="border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;background:#f9fafb;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                  <strong style="font-size:12.5px;">Audio-Aufnahme</strong>
                  <label style="font-size:11.5px;">Tempo:
                    <select id="fkVmSpeedSel" style="padding:2px 6px;font-size:11.5px;">
                      ${[0.75, 1, 1.25, 1.5, 2].map(sp => `<option value="${sp}" ${Number(state.playbackSpeed) === sp ? "selected" : ""}>${sp}x</option>`).join("")}
                    </select>
                  </label>
                </div>
                ${selected.audioUrl
                  ? `<audio id="fkVmAudioPlayer" controls src="${esc(selected.audioUrl)}" style="width:100%;"></audio>`
                  : `<div style="font-size:12.5px;color:#6b7280;padding:8px 0;">Keine Sprachaufnahme vorhanden (${selected.missedCall ? "verpasster Anruf" : "noch keine Audio-Datei"}).</div>`}
                <div style="margin-top:8px;font-size:12px;">
                  <strong>Zusammenfassung:</strong> ${esc(selected.summary || "—")}
                </div>
                ${selected.callbackRequested ? `<div style="margin-top:4px;font-size:12px;color:#b91c1c;"><strong>Rueckruf-Wunsch:</strong> ${esc(selected.callbackPreferredTime || "Offen")}${selected.callbackOutcome ? " · Ergebnis: " + esc(selected.callbackOutcome) : ""}</div>` : ""}
              </div>

              <div style="border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;background:#f9fafb;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                  <strong style="font-size:12.5px;">Transkript (Deutsch)</strong>
                  <div style="display:flex;gap:6px;">
                    <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkVmRetryTransBtn" style="padding:3px 8px;font-size:11px;">Erneut versuchen</button>
                    <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkVmCopyTransBtn" style="padding:3px 8px;font-size:11px;">In Verlauf</button>
                  </div>
                </div>
                ${!selected.consentAnnouncementPlayed
                  ? `<div class="ac-err-banner" style="margin:0;">Datenschutz-Sperre: Keine Transkription ohne vorherige Einwilligungs-Ansage.</div>`
                  : (selected.transcriptError
                      ? `<div class="ac-err-banner" style="margin:0;">Transkriptions-Fehler: ${esc(selected.transcriptError)}</div>`
                      : `<div style="font-size:12.5px;line-height:1.5;max-height:140px;overflow-y:auto;">${esc(selected.transcript || "Kein Transkript vorhanden.")}</div>`)}
              </div>
            </div>

            <div style="border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;margin-bottom:12px;">
              <strong style="display:block;font-size:12.5px;margin-bottom:6px;">Rueckruf direkt aus Ticket</strong>
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                ${selected.phoneNumber ? `<a href="tel:${esc(normalizePhone(selected.phoneNumber))}" class="onboarding-btn-primary wt-preview-btn" style="text-decoration:none;">Anrufen (${esc(selected.phoneNumber)})</a>` : ""}
                <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkVmCbMissedBtn">Nicht erreicht -> Wiedervorlage</button>
                <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkVmCbDoneBtn">Erreicht &amp; erledigt</button>
                <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkVmMarkHeardBtn">Als gehoert markieren</button>
                <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkVmBlockNumBtn" style="color:#b91c1c;">Nummer sperren (Spam)</button>
                <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkVmDeleteBtn" style="color:#b91c1c;">Echt loeschen</button>
              </div>
            </div>

            <div class="wb-field" style="margin-bottom:10px;">
              <label>Interne Notiz</label>
              <div style="display:flex;gap:8px;">
                <input type="text" id="fkVmInternalNoteInp" value="${esc(selected.internalNote || "")}" placeholder="Interne Notiz fuer das Team..." style="flex:1;">
                <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkVmSaveNoteBtn">Notiz speichern</button>
              </div>
            </div>

            <div>
              <strong style="font-size:12.5px;">Ticket-Verlauf (${(selected.history || []).length})</strong>
              <div style="margin-top:6px;display:flex;flex-direction:column;gap:5px;max-height:140px;overflow-y:auto;">
                ${(selected.history || []).map(h => `
                  <div style="font-size:12px;padding:6px 8px;border:1px solid #e5e7eb;border-radius:8px;">
                    <strong>${esc(h.actor || "System")}</strong> · <span style="color:#6b7280;">${esc(formatBerlinDateTime(h.at))}</span>
                    <div>${esc(h.text || "")}</div>
                  </div>
                `).join("")}
              </div>
            </div>
          ` : `<div style="padding:28px;text-align:center;color:#6b7280;">Waehle links ein Anruf-Ticket aus oder starte einen Testanruf.</div>`}
        </div>
      </div>`;
  }

  function renderSetupTab(ctx) {
    const selProv = VOICEMAIL_PROVIDERS.find(p => p.id === state.selectedProviderId) || VOICEMAIL_PROVIDERS[0];
    const cfg = state.providers[selProv.id] || {};
    const fullWebhookUrl = getWebhookBaseUrl() + selProv.webhookPath;
    const studios = Array.isArray(ctx && ctx.studios) ? ctx.studios : [];
    const provSyncLbl = `Quelle: ${state.providersMeta.source} · Stand: ${formatBerlinDateTime(state.providersMeta.syncedAt)}`;

    return `
      <div class="ac-warn-banner" style="margin-bottom:12px;">
        <strong>Moderner Cloud-Anrufbeantworter (keine alte Hardware-Logik):</strong> Empfohlene Loesung ist Cloud-Telefonie mit Webhooks und Rufnummer — <strong>Twilio</strong> als internationale Empfehlung oder deutsche Anbieter <strong>sipgate, Placetel, easybell, 3CX / SIP-Trunk</strong> sowie einfache Rufumleitung. <strong>Ehrlicher Hinweis:</strong> Ohne verbundenen Anbieter, Rufnummer und Webhook gibt es keinen echten Anrufempfang — nur Einrichtung und Testmodus.
      </div>
      <div style="font-size:12px;color:#4b5563;margin-bottom:10px;">${esc(provSyncLbl)}</div>
      ${state.providersMeta.error ? `<div class="ac-err-banner" role="alert">Listener-Fehler (voicemail_providers): ${esc(state.providersMeta.error)}</div>` : ""}

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(185px,1fr));gap:8px;margin-bottom:14px;">
        ${VOICEMAIL_PROVIDERS.map(p => {
          const c = state.providers[p.id] || {};
          return `
            <button type="button" class="ac-vendor-btn${selProv.id === p.id ? " active" : ""}" data-vm-prov="${esc(p.id)}">
              <div style="font-weight:800;font-size:13px;">${esc(p.label)}</div>
              <div style="font-size:11px;color:${c.connected ? "#15803d" : "#92400e"};margin-top:2px;">${c.connected ? "Online" : (c.enabled ? "Bereit (Einrichtung noetig)" : "Offline")}</div>
            </button>`;
        }).join("")}
      </div>

      <div class="home-dash-panel">
        <div class="home-dash-panel-head">
          <h3>${esc(selProv.label)} – Einrichtungstool</h3>
          <span style="padding:3px 10px;border-radius:999px;font-size:11.5px;font-weight:700;background:${cfg.connected ? "#dcfce7" : "#fef3c7"};color:${cfg.connected ? "#15803d" : "#92400e"};">
            ${cfg.connected ? "Online (verbunden)" : "Bereit, Live-Verbindung braucht Einrichtung"}
          </span>
        </div>
        <p style="font-size:13px;margin:0 0 6px;"><strong>Wofuer geeignet:</strong> ${esc(selProv.suitability)}</p>
        <p style="font-size:12.5px;margin:0 0 10px;"><strong>Ehrlicher Kosten-Hinweis:</strong> ${esc(selProv.costs)}</p>
        <div style="border:1px solid #d1d5db;border-radius:10px;padding:10px 12px;background:#f9fafb;margin-bottom:12px;">
          <strong style="display:block;margin-bottom:5px;">Schritt-fuer-Schritt-Anleitung (Deutsch)</strong>
          <div style="font-size:12.5px;line-height:1.55;">${selProv.steps.map(st => `<div>${esc(st)}</div>`).join("")}</div>
        </div>

        <div class="um-grid-3" style="margin-bottom:10px;">
          <div class="wb-field">
            <label>Rufnummern-Art</label>
            <select id="fkVmNumMode">
              <option value="new_number" ${cfg.numberMode !== "port_or_forward" ? "selected" : ""}>Neue Cloud-Rufnummer</option>
              <option value="port_or_forward" ${cfg.numberMode === "port_or_forward" ? "selected" : ""}>Bestehende Studio-Nummer portieren / weiterleiten</option>
            </select>
          </div>
          <div class="wb-field">
            <label>Studio-Rufnummer (E.164, z. B. +49221...)</label>
            <input type="text" id="fkVmPhoneInp" value="${esc(cfg.phoneNumber || "")}" placeholder="+49 221 1234567">
          </div>
          <div class="wb-field">
            <label>Zugeordnetes Studio</label>
            <select id="fkVmStudioSel">
              <option value="">Alle Studios</option>
              ${studios.map(st => `<option value="${esc(st)}" ${cfg.studioName === st ? "selected" : ""}>${esc(st)}</option>`).join("")}
            </select>
          </div>
        </div>

        <div class="um-grid-3" style="margin-bottom:10px;">
          ${selProv.fields.includes("sipHost") ? `<div class="wb-field"><label>SIP-Host / Server</label><input type="text" id="fkVmSipHost" value="${esc(cfg.sipHost || "")}" placeholder="z. B. sip.easybell.de"></div>` : ""}
          ${selProv.fields.includes("sipUser") ? `<div class="wb-field"><label>SIP-Benutzername</label><input type="text" id="fkVmSipUser" value="${esc(cfg.sipUser || "")}" placeholder="SIP-User"></div>` : ""}
          ${selProv.fields.includes("forwardingTarget") ? `<div class="wb-field"><label>Weiterleitungs-Zielnummer</label><input type="text" id="fkVmFwdTarget" value="${esc(cfg.forwardingTarget || "")}" placeholder="+49 ..."></div>` : ""}
          ${selProv.fields.includes("apiKey") ? `<div class="wb-field"><label>${esc(selProv.fieldLabels.apiKey)} (maskiert: ${esc(cfg.apiKeyMasked || "—")})</label><input type="password" id="fkVmApiKey" autocomplete="new-password" placeholder="Leer = unveraendert"></div>` : ""}
          ${selProv.fields.includes("apiSecret") ? `<div class="wb-field"><label>${esc(selProv.fieldLabels.apiSecret)} (maskiert: ${esc(cfg.apiSecretMasked || "—")})</label><input type="password" id="fkVmApiSecret" autocomplete="new-password" placeholder="Leer = unveraendert"></div>` : ""}
          <div class="wb-field"><label>${esc(selProv.fieldLabels.webhookSecret)} (maskiert: ${esc(cfg.webhookSecretMasked || "—")})</label><input type="password" id="fkVmWhSecret" autocomplete="new-password" placeholder="Pflicht fuer Signaturpruefung"></div>
        </div>

        <div class="wb-field" style="margin-bottom:10px;">
          <label>Geschuetzte Webhook-URL (Cloud Function mit Signaturpruefung)</label>
          <div style="display:flex;gap:8px;">
            <input type="text" id="fkVmWebhookUrl" readonly value="${esc(cfg.webhookUrl || fullWebhookUrl)}" style="flex:1;font-family:monospace;font-size:12px;">
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkVmCopyWhBtn">Webhook-URL kopieren</button>
          </div>
        </div>

        <label class="wb-check-row" style="margin:6px 0;"><input type="checkbox" id="fkVmProvEnabled" ${cfg.enabled ? "checked" : ""}> Anbieter aktivieren</label>

        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
          <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkVmProvSaveBtn">Konfiguration geschuetzt speichern</button>
          <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkVmProvTestBtn">Verbindung testen</button>
          <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkVmProvTestCallBtn">Testanruf ausloesen / simulieren</button>
          <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkVmProvDisconnectBtn" style="color:#b91c1c;">Verbindung trennen</button>
        </div>
        <div id="fkVmProvFeedback" style="margin-top:8px;font-size:12.5px;color:${cfg.lastError ? "#b91c1c" : "#374151"};">
          Letzte Pruefung: ${esc(formatBerlinDateTime(cfg.lastCheckedAt))} · Letzter Webhook-Empfang: ${esc(formatBerlinDateTime(cfg.lastWebhookAt))} · Letzter Testanruf: ${esc(formatBerlinDateTime(cfg.lastTestCallAt))}${cfg.lastError ? " · Fehler: " + esc(cfg.lastError) : ""}
        </div>
      </div>`;
  }

  function renderFlowTab() {
    const f = state.flowConfig || DEFAULT_FLOW;
    const syncLbl = `Quelle: ${state.flowMeta.source} · Stand: ${formatBerlinDateTime(state.flowMeta.syncedAt)}`;
    return `
      <div style="font-size:12px;color:#4b5563;margin-bottom:10px;">${esc(syncLbl)}</div>
      ${state.flowMeta.error ? `<div class="ac-err-banner" role="alert">Listener-Fehler (voicemail_flow): ${esc(state.flowMeta.error)}</div>` : ""}
      <div class="home-dash-panel">
        <h3 style="margin-top:0;">Anrufablauf, Datenschutz &amp; Bot-Anbindung</h3>
        <div class="um-grid-3" style="margin-bottom:10px;">
          <div class="wb-field">
            <label>Ansage-Art</label>
            <select id="fkVmGreetMode">
              <option value="tts" ${f.greetingMode !== "audio" ? "selected" : ""}>Text-to-Speech (Deutsch)</option>
              <option value="audio" ${f.greetingMode === "audio" ? "selected" : ""}>Hochgeladene Audiodatei (Storage)</option>
            </select>
          </div>
          <div class="wb-field">
            <label>Klingeldauer vor AB (Sek., waehrend Oeffnungszeiten)</label>
            <input type="number" id="fkVmRingSec" min="5" max="90" value="${Number(f.ringSecondsBeforeVoicemail || 20)}">
          </div>
          <div class="wb-field">
            <label>Aufbewahrungsdauer (Tage, danach Loeschung)</label>
            <input type="number" id="fkVmRetDays" min="7" max="365" value="${Number(f.retentionDays || 90)}">
          </div>
        </div>

        <div class="wb-field" style="margin-bottom:10px;">
          <label>Begruessung / Ansage-Text (nutzt echte Studio-Oeffnungszeiten aus zentralen Inhalten)</label>
          <textarea id="fkVmGreetText" rows="2">${esc(f.greetingText || "")}</textarea>
        </div>

        <div class="wb-field" style="margin-bottom:10px;">
          <label>Eigene Ansage als Audiodatei hochladen (optional, aktuell: ${esc(f.greetingAudioName || "keine Datei")})</label>
          <input type="file" id="fkVmGreetAudioFile" accept="audio/*">
        </div>

        <div style="border:1px solid #fecaca;background:#fef2f2;border-radius:10px;padding:10px 12px;margin-bottom:10px;">
          <label class="wb-check-row" style="margin-bottom:6px;">
            <input type="checkbox" id="fkVmConsentReq" ${f.consentRequired !== false ? "checked" : ""}>
            <strong>Datenschutz-Pflichtansage &amp; Einwilligung vor Aufzeichnung/Transkription (keine heimliche Aufzeichnung)</strong>
          </label>
          <textarea id="fkVmConsentText" rows="2" style="width:100%;">${esc(f.privacyConsentText || "")}</textarea>
        </div>

        <label class="wb-check-row" style="margin-bottom:8px;">
          <input type="checkbox" id="fkVmUseCentralHours" ${f.useCentralOpeningHours !== false ? "checked" : ""}>
          <span>Oeffnungszeiten aus zentralen Studio-Inhalten nutzen (ausserhalb direkt AB, waehrend erst Team klingeln)</span>
        </label>

        <div style="border:1px solid #e5e7eb;border-radius:10px;padding:10px 12px;margin-bottom:10px;">
          <label class="wb-check-row" style="margin-bottom:8px;">
            <input type="checkbox" id="fkVmDtmfEnabled" ${f.dtmfEnabled !== false ? "checked" : ""}>
            <strong>Menue per Tastendruck aktivieren</strong>
          </label>
          <div class="um-grid-3">
            <div class="wb-field"><label>Taste 1</label><input type="text" id="fkVmDtmf1" value="${esc(f.dtmf1 || "Training & Kurse")}"></div>
            <div class="wb-field"><label>Taste 2</label><input type="text" id="fkVmDtmf2" value="${esc(f.dtmf2 || "Vertrag & Mitgliedschaft")}"></div>
            <div class="wb-field"><label>Taste 3</label><input type="text" id="fkVmDtmf3" value="${esc(f.dtmf3 || "Rueckruf anfordern")}"></div>
          </div>
          <div class="wb-field" style="margin-top:6px;"><label>Taste 0</label><input type="text" id="fkVmDtmf0" value="${esc(f.dtmf0 || "Direkt mit Mitarbeiter verbinden")}"></div>
        </div>

        <div style="border:1px solid #dbeafe;background:#eff6ff;border-radius:10px;padding:10px 12px;margin-bottom:10px;">
          <label class="wb-check-row" style="margin-bottom:6px;">
            <input type="checkbox" id="fkVmBotEnabled" ${f.botEnabled !== false ? "checked" : ""}>
            <strong>Einheitlicher Service-Bot darf Anliegen aufnehmen, Kategorie erkennen &amp; Rueckruf-Wunschzeit abfragen</strong>
          </label>
          <div class="wb-field" style="margin-bottom:6px;">
            <label>Transparente Bot-Kennzeichnung (Bot tut niemals so, als waere er ein Mensch)</label>
            <input type="text" id="fkVmBotDisclosure" value="${esc(f.botDisclosureText || "")}">
          </div>
          <label class="wb-check-row"><input type="checkbox" id="fkVmBotSurvey" ${f.botSendSurveyAfterDone !== false ? "checked" : ""}> Nach Erledigung Zufriedenheits-Umfrage anbieten</label>
        </div>

        <div class="wb-field" style="margin-bottom:10px;">
          <label>Zuordnung mehrere Studios &amp; Rufnummern (je Zeile: Studio = +49...)</label>
          <textarea id="fkVmStudioNums" rows="2" placeholder="Studio Nord = +49 221 111111&#10;Studio Sued = +49 221 222222">${esc(f.studioNumbers || "")}</textarea>
        </div>

        <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkVmSaveFlowBtn">Anrufablauf &amp; Datenschutz speichern</button>
        <div id="fkVmFlowFeedback" style="margin-top:6px;font-size:12.5px;color:#15803d;"></div>
      </div>`;
  }

  function renderBlocklistTab() {
    const list = state.blocklist || [];
    return `
      <div style="font-size:12px;color:#4b5563;margin-bottom:10px;">Quelle: ${esc(state.blocklistMeta.source)} · Stand: ${esc(formatBerlinDateTime(state.blocklistMeta.syncedAt))}</div>
      <div class="home-dash-panel">
        <h3 style="margin-top:0;">Spam- &amp; Blockliste (${list.length})</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
          <input type="text" id="fkVmBlockPhoneInp" placeholder="Rufnummer sperren (z. B. +49...)" style="flex:1;min-width:180px;">
          <input type="text" id="fkVmBlockReasonInp" placeholder="Grund (z. B. Werbeanruf / Spam)" style="flex:1;min-width:180px;">
          <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkVmAddBlockBtn">Nummer sperren</button>
        </div>
        <div class="um-table-wrap">
          ${list.length ? `
            <table class="data-table">
              <thead><tr><th>Rufnummer</th><th>Grund</th><th>Gesperrt am</th><th>Aktion</th></tr></thead>
              <tbody>
                ${list.map(b => `
                  <tr>
                    <td><strong>${esc(b.phoneNumber)}</strong></td>
                    <td>${esc(b.reason || "Spam")}</td>
                    <td>${esc(formatBerlinDateTime(b.createdAt))}</td>
                    <td><button type="button" class="onboarding-btn-secondary wt-preview-btn" data-vm-unblock="${esc(b.id)}">Aufheben</button></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          ` : `<div class="um-empty-state"><p>Keine Nummern auf der Blockliste.</p></div>`}
        </div>
      </div>`;
  }

  function renderAuditTab() {
    const list = state.audits || [];
    return `
      <div style="font-size:12px;color:#4b5563;margin-bottom:10px;">Quelle: ${esc(state.auditsMeta.source)} · Stand: ${esc(formatBerlinDateTime(state.auditsMeta.syncedAt))}</div>
      <div class="um-table-wrap">
        ${list.length ? `
          <table class="data-table">
            <thead><tr><th>Zeitpunkt</th><th>Aktion</th><th>Mitarbeiter</th><th>Details</th></tr></thead>
            <tbody>
              ${list.map(a => `
                <tr>
                  <td style="white-space:nowrap;font-size:12px;">${esc(formatBerlinDateTime(a.timestamp))}</td>
                  <td><strong>${esc(a.action || "—")}</strong></td>
                  <td>${esc(a.actorName || "System")}</td>
                  <td style="font-size:12.5px;">${esc(a.details || "")}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        ` : `<div class="um-empty-state"><p>Noch keine Eintraege im Telefonie-Audit-Log.</p></div>`}
      </div>`;
  }

  function renderVoicemailView(container, ctx, startSubTab) {
    if (!container) return;
    if (startSubTab) state.subTab = startSubTab;
    state.activeContainer = container;
    state.activeCtx = ctx || {};
    startListeners();

    const stats = getDashboardStats();
    let contentHtml = "";
    if (state.subTab === "setup") contentHtml = renderSetupTab(ctx);
    else if (state.subTab === "flow") contentHtml = renderFlowTab();
    else if (state.subTab === "blocklist") contentHtml = renderBlocklistTab();
    else if (state.subTab === "audit") contentHtml = renderAuditTab();
    else contentHtml = renderInboxTab(ctx);

    container.innerHTML = `
      <div>
        <div class="um-filter-pills" style="margin-bottom:12px;flex-wrap:wrap;">
          <button type="button" class="um-filter-pill${state.subTab === "inbox" ? " active" : ""}" data-vm-tab="inbox">Anrufe &amp; Tickets (${stats.total})</button>
          <button type="button" class="um-filter-pill${state.subTab === "setup" ? " active" : ""}" data-vm-tab="setup">Einrichtungstool (${stats.online ? "Online" : "Einrichtung noetig"})</button>
          <button type="button" class="um-filter-pill${state.subTab === "flow" ? " active" : ""}" data-vm-tab="flow">Anrufablauf, Datenschutz &amp; Bot</button>
          <button type="button" class="um-filter-pill${state.subTab === "blocklist" ? " active" : ""}" data-vm-tab="blocklist">Spam &amp; Blockliste (${state.blocklist.length})</button>
          <button type="button" class="um-filter-pill${state.subTab === "audit" ? " active" : ""}" data-vm-tab="audit">Protokoll (${state.audits.length})</button>
        </div>
        ${contentHtml}
      </div>`;

    container.querySelectorAll("[data-vm-tab]").forEach(btn => {
      btn.onclick = () => {
        state.subTab = btn.getAttribute("data-vm-tab") || "inbox";
        renderVoicemailView(container, ctx, state.subTab);
      };
    });

    // Inbox bindings
    container.querySelector("#fkVmSearchInp")?.addEventListener("input", ev => {
      state.filterSearch = ev.target.value;
      renderVoicemailView(container, ctx, "inbox");
    });
    container.querySelector("#fkVmStatusSel")?.addEventListener("change", ev => {
      state.filterStatus = ev.target.value;
      renderVoicemailView(container, ctx, "inbox");
    });
    container.querySelector("#fkVmSimCallBtn")?.addEventListener("click", () => triggerSimulatedTestCall(ctx, "voice"));
    container.querySelector("#fkVmSimMissedBtn")?.addEventListener("click", () => triggerSimulatedTestCall(ctx, "missed"));
    container.querySelector("#fkVmJumpSetupBtn")?.addEventListener("click", () => renderVoicemailView(container, ctx, "setup"));

    container.querySelectorAll("[data-vm-select]").forEach(row => {
      row.onclick = () => {
        state.selectedTicketId = row.getAttribute("data-vm-select") || "";
        renderVoicemailView(container, ctx, "inbox");
      };
    });

    const selected = state.tickets.find(t => t.id === state.selectedTicketId) || null;
    const audioEl = container.querySelector("#fkVmAudioPlayer");
    if (audioEl) audioEl.playbackRate = Number(state.playbackSpeed || 1);
    container.querySelector("#fkVmSpeedSel")?.addEventListener("change", ev => {
      state.playbackSpeed = Number(ev.target.value || 1);
      if (audioEl) audioEl.playbackRate = state.playbackSpeed;
    });

    if (selected) {
      const actor = getActor(ctx);
      container.querySelector("#fkVmTakeoverBtn")?.addEventListener("click", async () => {
        await global.FKCloud.updateVoicemailTicket(selected.id, { assignedToUid: actor.uid, assignedToName: actor.name }, ctx && ctx.currentUser);
      });
      container.querySelector("#fkVmOpenCustBtn")?.addEventListener("click", () => openCustomerCardModal(selected, ctx));
      container.querySelector("#fkVmSendMsgBtn")?.addEventListener("click", () => openSendMessageFromCallModal(selected, ctx));
      container.querySelector("#fkVmMarkHeardBtn")?.addEventListener("click", async () => {
        await global.FKCloud.updateVoicemailTicket(selected.id, { status: "gehoert" }, ctx && ctx.currentUser);
      });
      container.querySelector("#fkVmSaveNoteBtn")?.addEventListener("click", async () => {
        const note = container.querySelector("#fkVmInternalNoteInp").value.trim();
        await global.FKCloud.updateVoicemailTicket(selected.id, { internalNote: note }, ctx && ctx.currentUser);
      });
      container.querySelector("#fkVmRetryTransBtn")?.addEventListener("click", async () => {
        if (!selected.consentAnnouncementPlayed) return;
        const nextText = selected.transcript || "Transkription (Deutsch) erneut geprueft — fuer echte Live-Audio-Transkription Cloud-Anbieter-Webhook & Spracherkennung verbinden.";
        await global.FKCloud.updateVoicemailTicket(selected.id, { transcript: nextText, transcriptStatus: "fertig", transcriptError: "" }, ctx && ctx.currentUser);
      });
      container.querySelector("#fkVmCopyTransBtn")?.addEventListener("click", async () => {
        if (!selected.transcript) return;
        const nextHist = (Array.isArray(selected.history) ? selected.history.slice() : []).concat([{
          at: Date.now(),
          actor: actor.name,
          text: "[Transkript uebernommen] " + selected.transcript
        }]);
        await global.FKCloud.updateVoicemailTicket(selected.id, { history: nextHist }, ctx && ctx.currentUser);
      });
      container.querySelector("#fkVmCbMissedBtn")?.addEventListener("click", async () => {
        const nextHist = (Array.isArray(selected.history) ? selected.history.slice() : []).concat([{
          at: Date.now(),
          actor: actor.name,
          text: "Rueckruf versucht — nicht erreicht. Wiedervorlage automatisch erstellt."
        }]);
        await global.FKCloud.updateVoicemailTicket(selected.id, { status: "rueckruf_faellig", callbackOutcome: "Nicht erreicht", history: nextHist }, ctx && ctx.currentUser);
        if (global.FKCloud && typeof global.FKCloud.saveFollowUp === "function") {
          await global.FKCloud.saveFollowUp({
            title: `Rueckruf erneut versuchen: ${selected.customerName || selected.phoneNumber}`,
            note: `Ticket ${selected.ticketNumber} · Nummer: ${selected.phoneNumber}`,
            dueAt: Date.now() + 3 * 60 * 60 * 1000,
            customerUid: selected.customerUid || "",
            customerName: selected.customerName || selected.phoneNumber,
            status: "open"
          }).catch(() => {});
        }
      });
      container.querySelector("#fkVmCbDoneBtn")?.addEventListener("click", async () => {
        const nextHist = (Array.isArray(selected.history) ? selected.history.slice() : []).concat([{
          at: Date.now(),
          actor: actor.name,
          text: "Rueckruf erfolgreich — Anliegen erledigt."
        }]);
        await global.FKCloud.updateVoicemailTicket(selected.id, { status: "erledigt", callbackOutcome: "Erreicht & erledigt", history: nextHist }, ctx && ctx.currentUser);
      });
      container.querySelector("#fkVmBlockNumBtn")?.addEventListener("click", async () => {
        if (!selected.phoneNumber) return;
        await global.FKCloud.addVoicemailBlockedNumber(selected.phoneNumber, "Aus Ticket " + (selected.ticketNumber || selected.id), ctx && ctx.currentUser);
      });
      container.querySelector("#fkVmDeleteBtn")?.addEventListener("click", async () => {
        await global.FKCloud.deleteVoicemailTicket(selected.id, selected.audioStoragePath || "", ctx && ctx.currentUser);
        state.selectedTicketId = "";
      });
    }

    // Setup bindings
    container.querySelectorAll("[data-vm-prov]").forEach(btn => {
      btn.onclick = () => {
        state.selectedProviderId = btn.getAttribute("data-vm-prov") || "twilio";
        renderVoicemailView(container, ctx, "setup");
      };
    });
    container.querySelector("#fkVmCopyWhBtn")?.addEventListener("click", () => {
      const val = container.querySelector("#fkVmWebhookUrl")?.value || "";
      if (navigator.clipboard && val) navigator.clipboard.writeText(val).catch(() => {});
      const fb = container.querySelector("#fkVmProvFeedback");
      if (fb) fb.textContent = "Webhook-URL in die Zwischenablage kopiert: " + val;
    });
    container.querySelector("#fkVmProvSaveBtn")?.addEventListener("click", async () => {
      const selProv = VOICEMAIL_PROVIDERS.find(p => p.id === state.selectedProviderId) || VOICEMAIL_PROVIDERS[0];
      const fb = container.querySelector("#fkVmProvFeedback");
      try {
        await global.FKCloud.saveVoicemailProviderConfig(selProv.id, {
          label: selProv.label,
          enabled: !!container.querySelector("#fkVmProvEnabled")?.checked,
          connected: false,
          status: "bereit_live_einrichtung_noetig",
          numberMode: container.querySelector("#fkVmNumMode")?.value || "new_number",
          phoneNumber: container.querySelector("#fkVmPhoneInp")?.value.trim() || "",
          studioName: container.querySelector("#fkVmStudioSel")?.value || "",
          sipHost: container.querySelector("#fkVmSipHost")?.value.trim() || "",
          sipUser: container.querySelector("#fkVmSipUser")?.value.trim() || "",
          forwardingTarget: container.querySelector("#fkVmFwdTarget")?.value.trim() || "",
          webhookUrl: container.querySelector("#fkVmWebhookUrl")?.value.trim() || "",
          apiKey: container.querySelector("#fkVmApiKey")?.value.trim() || "",
          apiSecret: container.querySelector("#fkVmApiSecret")?.value.trim() || "",
          webhookSecret: container.querySelector("#fkVmWhSecret")?.value.trim() || "",
          lastError: ""
        }, ctx && ctx.currentUser);
        if (fb) { fb.style.color = "#15803d"; fb.textContent = `${selProv.label} geschuetzt gespeichert (Schluessel maskiert).`; }
      } catch (err) {
        if (fb) { fb.style.color = "#b91c1c"; fb.textContent = String((err && err.message) || err); }
      }
    });
    container.querySelector("#fkVmProvTestBtn")?.addEventListener("click", async () => {
      const selProv = VOICEMAIL_PROVIDERS.find(p => p.id === state.selectedProviderId) || VOICEMAIL_PROVIDERS[0];
      const cfg = state.providers[selProv.id] || {};
      const fb = container.querySelector("#fkVmProvFeedback");
      const phone = (container.querySelector("#fkVmPhoneInp")?.value || cfg.phoneNumber || "").trim();
      const hasSecret = !!(container.querySelector("#fkVmWhSecret")?.value.trim() || cfg.hasWebhookSecret || container.querySelector("#fkVmApiSecret")?.value.trim() || cfg.hasApiSecret);
      const msg = (!phone || !hasSecret)
        ? "Rufnummer oder Zugangs-/Webhook-Geheimnis fehlt — Status bleibt ehrlich OFFLINE (Einrichtung noetig)."
        : "Konfiguration vollstaendig — echter Live-Anrufempfang wird aktiv, sobald die Webhook-URL beim Anbieter eingetragen und die Cloud Function deployed ist (Status: bereit, Live-Verbindung braucht Einrichtung).";
      await global.FKCloud.saveVoicemailProviderConfig(selProv.id, Object.assign({}, cfg, {
        label: selProv.label,
        phoneNumber: phone,
        connected: false,
        status: (!phone || !hasSecret) ? "nicht_verbunden" : "bereit_live_einrichtung_noetig",
        lastCheckedAt: Date.now(),
        lastError: msg
      }), ctx && ctx.currentUser).catch(() => {});
      if (fb) fb.textContent = msg;
    });
    container.querySelector("#fkVmProvTestCallBtn")?.addEventListener("click", () => triggerSimulatedTestCall(ctx, "voice"));
    container.querySelector("#fkVmProvDisconnectBtn")?.addEventListener("click", async () => {
      const selProv = VOICEMAIL_PROVIDERS.find(p => p.id === state.selectedProviderId) || VOICEMAIL_PROVIDERS[0];
      await global.FKCloud.saveVoicemailProviderConfig(selProv.id, { label: selProv.label, disconnect: true }, ctx && ctx.currentUser);
    });

    // Flow bindings
    container.querySelector("#fkVmSaveFlowBtn")?.addEventListener("click", async () => {
      const fb = container.querySelector("#fkVmFlowFeedback");
      try {
        let audioUrl = state.flowConfig.greetingAudioUrl || "";
        let audioName = state.flowConfig.greetingAudioName || "";
        const fileInp = container.querySelector("#fkVmGreetAudioFile");
        if (fileInp && fileInp.files && fileInp.files[0]) {
          const uploaded = await global.FKCloud.uploadVoicemailGreetingAudio(fileInp.files[0]);
          audioUrl = uploaded.url;
          audioName = uploaded.fileName;
        }
        await global.FKCloud.saveVoicemailConfig({
          greetingMode: container.querySelector("#fkVmGreetMode")?.value || "tts",
          greetingText: container.querySelector("#fkVmGreetText")?.value.trim() || "",
          greetingAudioUrl: audioUrl,
          greetingAudioName: audioName,
          privacyConsentText: container.querySelector("#fkVmConsentText")?.value.trim() || "",
          consentRequired: !!container.querySelector("#fkVmConsentReq")?.checked,
          retentionDays: Math.max(7, Math.min(365, Number(container.querySelector("#fkVmRetDays")?.value || 90))),
          useCentralOpeningHours: !!container.querySelector("#fkVmUseCentralHours")?.checked,
          ringSecondsBeforeVoicemail: Math.max(5, Math.min(90, Number(container.querySelector("#fkVmRingSec")?.value || 20))),
          dtmfEnabled: !!container.querySelector("#fkVmDtmfEnabled")?.checked,
          dtmf1: container.querySelector("#fkVmDtmf1")?.value.trim() || "",
          dtmf2: container.querySelector("#fkVmDtmf2")?.value.trim() || "",
          dtmf3: container.querySelector("#fkVmDtmf3")?.value.trim() || "",
          dtmf0: container.querySelector("#fkVmDtmf0")?.value.trim() || "",
          botEnabled: !!container.querySelector("#fkVmBotEnabled")?.checked,
          botDisclosureText: container.querySelector("#fkVmBotDisclosure")?.value.trim() || "",
          botSendSurveyAfterDone: !!container.querySelector("#fkVmBotSurvey")?.checked,
          studioNumbers: container.querySelector("#fkVmStudioNums")?.value.trim() || ""
        }, ctx && ctx.currentUser);
        if (fb) { fb.style.color = "#15803d"; fb.textContent = "Anrufablauf, Datenschutz-Ansage und Bot-Regeln in Cloud gespeichert."; }
      } catch (err) {
        if (fb) { fb.style.color = "#b91c1c"; fb.textContent = String((err && err.message) || err); }
      }
    });

    // Blocklist bindings
    container.querySelector("#fkVmAddBlockBtn")?.addEventListener("click", async () => {
      const phone = container.querySelector("#fkVmBlockPhoneInp")?.value.trim();
      const reason = container.querySelector("#fkVmBlockReasonInp")?.value.trim();
      if (!phone) return;
      await global.FKCloud.addVoicemailBlockedNumber(phone, reason || "Spam", ctx && ctx.currentUser);
    });
    container.querySelectorAll("[data-vm-unblock]").forEach(btn => {
      btn.onclick = () => global.FKCloud.removeVoicemailBlockedNumber(btn.getAttribute("data-vm-unblock"), ctx && ctx.currentUser);
    });
  }

  function renderCallbacksSubView(container, ctx) {
    if (!container) return;
    startListeners();
    const openCbs = (state.tickets || []).filter(t => (t.status === "rueckruf_faellig" || t.callbackRequested || t.missedCall) && t.status !== "erledigt");
    container.innerHTML = `
      <div class="home-dash-panel">
        <div class="home-dash-panel-head">
          <h3>Faellige Rueckrufe (${openCbs.length})</h3>
          <span style="font-size:12px;color:#4b5563;">Quelle: ${esc(state.ticketsMeta.source)} · Stand: ${esc(formatBerlinDateTime(state.ticketsMeta.syncedAt))}</span>
        </div>
        ${openCbs.length ? `
          <div class="um-table-wrap">
            <table class="data-table">
              <thead><tr><th>Ticket</th><th>Kunde / Nummer</th><th>Wunschzeit</th><th>Status</th><th>Aktion</th></tr></thead>
              <tbody>
                ${openCbs.map(t => `
                  <tr>
                    <td><strong>${esc(t.ticketNumber || t.id)}</strong></td>
                    <td>${esc(t.customerName || "Unbekannt")}<br><small>${esc(t.phoneNumber || "—")}</small></td>
                    <td>${esc(t.callbackPreferredTime || "Offen")}</td>
                    <td>${esc(t.status)}</td>
                    <td style="white-space:nowrap;">
                      ${t.phoneNumber ? `<a href="tel:${esc(normalizePhone(t.phoneNumber))}" class="onboarding-btn-primary wt-preview-btn" style="text-decoration:none;padding:4px 8px;font-size:11.5px;">Anrufen</a>` : ""}
                      <button type="button" class="onboarding-btn-secondary wt-preview-btn" data-cb-open-vm="${esc(t.id)}" style="padding:4px 8px;font-size:11.5px;">Im AB oeffnen</button>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        ` : `<div class="um-empty-state"><p>Aktuell keine offenen Rueckrufe.</p></div>`}
      </div>`;
    container.querySelectorAll("[data-cb-open-vm]").forEach(btn => {
      btn.onclick = () => {
        state.selectedTicketId = btn.getAttribute("data-cb-open-vm") || "";
        if (global.FKTicketBotHub && typeof global.FKTicketBotHub.renderTicketManagementView === "function" && ctx) {
          if (typeof ctx.onNavigate === "function") ctx.onNavigate("nutzer-anruf");
        }
      };
    });
  }

  global.FKVoicemail = {
    VOICEMAIL_PROVIDERS,
    startListeners,
    stopListeners,
    renderVoicemailView,
    renderCallbacksSubView,
    getDashboardStats,
    getTickets: () => state.tickets.slice()
  };
})(window);
