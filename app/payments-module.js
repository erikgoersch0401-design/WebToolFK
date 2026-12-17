/**
 * FitnessKind Bezahl- & Finanzen-Modul (FKPayments)
 * - Nur fuer berechtigte Admins mit Finanzen-Recht (permissions.finanzen || studio_admin).
 * - Empfehlung klar angezeigt: Stripe empfohlen fuer Karte & SEPA.
 * - Eigenes System: SEPA-Lastschrift (Mandat, Mandatsreferenz, Glaeubiger-ID, geschuetzte/maskierte IBAN),
 *   Lastschrift-Lauf (pain.008 XML), Ruecklastschrift, Rechnung mit Briefkopf aus Inhalte, Zahlungsziel, Mahnstufen.
 * - Externe Anbieter im Einrichtungs-Tool: Stripe, PayPal, Mollie, Adyen, Klarna, SumUp,
 *   VR Payment (Volksbank), Sparkassen-Zahlungsdienst, DATEV-Export.
 * - Sicherheitsregel: KEINE rohen Kartennummern oder CVV! Karte nur ueber Anbieter-Hosted-Checkout/Token.
 * - Popups feste Groesse (640x580 px, scrollbar), Zahlen mit Quelle & Zeitpunkt (Europe/Berlin), 0 UI-Emojis.
 */
(function (global) {
  "use strict";

  const PAYMENT_PROVIDERS = [
    {
      id: "stripe",
      label: "Stripe (Empfohlen)",
      recommended: true,
      suitability: "Empfohlen für Kartenzahlung (Visa/Mastercard/Apple Pay/Google Pay), SEPA-Lastschrift & wiederkehrende Mitgliedsbeiträge. Haftung, 3D-Secure (SCA), PCI-DSS & Rückbuchungs-Abwicklung liegen direkt bei Stripe.",
      methods: "Karte (Hosted Checkout / Token), SEPA-Lastschrift, Klarna, Apple/Google Pay",
      steps: [
        "1. Unter dashboard.stripe.com Geschäftskonto anlegen, Handelsregister/Gewerbe & Auszahlungskonto verifizieren.",
        "2. Im Stripe Dashboard unter Entwickler → API-Schlüssel den Publishable Key (pk_test_... / pk_live_...) und Secret Key (sk_test_... / sk_live_...) abrufen.",
        "3. Unter Entwickler → Webhooks den Endpunkt für checkout.session.completed, invoice.paid, invoice.payment_failed und charge.dispute.created anlegen und das Webhook Signing Secret (whsec_...) kopieren.",
        "4. Erst im Testmodus prüfen, danach auf Live-Modus umschalten. Kartendaten laufen ausschließlich über Stripe Checkout/Elements – nie über FitnessKind-Server."
      ]
    },
    {
      id: "paypal",
      label: "PayPal",
      recommended: false,
      suitability: "Ideal für schnelle Online-Beiträge, Einmalzahlungen, Gutscheine, PayPal-Abos und PayPal Später bezahlen.",
      methods: "PayPal-Konto, PayPal-Abo, Lastschrift über PayPal",
      steps: [
        "1. PayPal-Geschäftskonto anlegen und Bankkonto verifizieren.",
        "2. Auf developer.paypal.com unter Apps & Credentials eine REST-App erstellen (erst Sandbox, dann Live).",
        "3. Client ID und Client Secret maskiert eintragen sowie Webhook für PAYMENT.CAPTURE.COMPLETED & BILLING.SUBSCRIPTION.* einrichten.",
        "4. Im Testmodus mit Sandbox-Käuferkonto prüfen."
      ]
    },
    {
      id: "mollie",
      label: "Mollie",
      recommended: false,
      suitability: "Stark für europäische Studios mit SEPA-Lastschrift, Kreditkarte, Klarna, Apple Pay und einfacher deutscher Abrechnung ohne monatliche Grundgebühr.",
      methods: "SEPA-Lastschrift, Karte (Hosted), Klarna, Apple Pay",
      steps: [
        "1. Geschäftskonto bei my.mollie.com erstellen und Website-Profil freischalten lassen.",
        "2. Unter Entwickler → API-Keys den Test- und Live-API-Key kopieren.",
        "3. Webhook-URL in der Zahlungserstellung übergeben und im Testmodus prüfen."
      ]
    },
    {
      id: "adyen",
      label: "Adyen",
      recommended: false,
      suitability: "Enterprise-Plattform für größere Studioketten mit einheitlicher Abrechnung aus Online-Checkout und Vor-Ort-EC-/Kartenterminals.",
      methods: "Karte (Hosted/Terminal), SEPA, Klarna, Apple/Google Pay",
      steps: [
        "1. Adyen Merchant Account und Customer Area Zugang einrichten.",
        "2. API Credential mit Checkout-Rolle erstellen, API-Key und HMAC-Webhook-Schlüssel sichern.",
        "3. Standard-Webhook für AUTHORISATION, CAPTURE und CHARGEBACK konfigurieren."
      ]
    },
    {
      id: "klarna",
      label: "Klarna",
      recommended: false,
      suitability: "Für Mitglieder, die Startpakete, Jahresabos oder Personal-Training per Rechnung, Ratenkauf oder Sofort bezahlen möchten (auch direkt über Stripe/Mollie aktivierbar).",
      methods: "Rechnung, Ratenkauf, Sofort bezahlen",
      steps: [
        "1. Klarna Merchant Portal Zugang beantragen (oder Klarna ohne eigenen Vertrag direkt in Stripe/Mollie aktivieren).",
        "2. API-Username und API-Passwort im Playground (Test) und anschließend Production (Live) erzeugen.",
        "3. Push-/Webhook-URL für Bestellbestätigungen hinterlegen."
      ]
    },
    {
      id: "sumup",
      label: "SumUp",
      recommended: false,
      suitability: "Einfache Vor-Ort-Kartenzahlung (EC/Girocard, Visa, Mastercard) am Studio-Empfang über SumUp Air/Solo Terminal sowie Zahlungslinks.",
      methods: "EC-/Kartenterminal vor Ort, Zahlungslinks (Hosted)",
      steps: [
        "1. SumUp Geschäftskonto erstellen und Kartenleser koppeln.",
        "2. Für automatische Übernahme unter developer.sumup.com API-Schlüssel (OAuth / API Key) anlegen.",
        "3. Alternativ Vor-Ort-Belege direkt unter Buchungen als Bar/EC manuell erfassen."
      ]
    },
    {
      id: "vr_payment",
      label: "VR Payment (Volksbank / Raiffeisenbank)",
      recommended: false,
      suitability: "Direkte Hausbank-Anbindung über Volksbanken/Raiffeisenbanken für EC-/Girocard-Terminals am Empfang und Online-Hosted-Checkout.",
      methods: "Girocard/EC-Terminal, Karte (Hosted Payment Page), SEPA",
      steps: [
        "1. Akzeptanzvertrag über deine Volksbank/Raiffeisenbank mit VR Payment abschließen.",
        "2. Entity-ID und Access-Token (Test & Live) aus dem VR Payment Händlerportal eintragen.",
        "3. Hosted-Payment-Page-Webhook für Zahlungsrückmeldungen hinterlegen."
      ]
    },
    {
      id: "sparkasse",
      label: "Sparkassen-Zahlungsdienst (S-Payment / PAYONE)",
      recommended: false,
      suitability: "Hausbank-Lösung über Sparkasse / S-Payment / PAYONE für Studio-Terminals, SEPA-Einzug und Online-Checkout.",
      methods: "Girocard/EC-Terminal, SEPA, Karte (Hosted), PayPal über PAYONE",
      steps: [
        "1. Händlervertrag über die Sparkasse (S-Payment / PAYONE) freischalten lassen.",
        "2. Merchant-ID, Portal-ID, Sub-Account-ID und geschützten Key im PAYONE Merchant Interface abrufen.",
        "3. TransactionStatus-Webhook-URL eintragen und im Testmodus prüfen."
      ]
    },
    {
      id: "datev",
      label: "DATEV-Export (Steuerberater)",
      recommended: false,
      suitability: "Direkter CSV-Buchungsstapel-Export aller FitnessKind-Buchungen (Mitgliedsbeiträge, Teilzahlungen, Rücklastschriften, Erstattungen) für den Steuerberater (SKR03 / SKR04).",
      methods: "DATEV Buchungsstapel CSV-Export (kein Online-Zahlungsabzug)",
      steps: [
        "1. Beraternummer, Mandantennummer und Erlöskonto (z. B. 8400 bei SKR03 oder 4400 bei SKR04) mit dem Steuerberater abstimmen.",
        "2. Einstellungen unten speichern.",
        "3. Unter Buchungen & Offene Posten jederzeit den aktuellen DATEV-CSV-Export herunterladen."
      ]
    }
  ];

  const state = {
    activeTab: "buchungen", // buchungen | sepa | anbieter | audit
    selectedProviderId: "stripe",
    providers: {},
    providersMeta: { source: "Cloud (payment_providers)", syncedAt: 0, error: "" },
    transactions: [],
    txMeta: { source: "Cloud (payment_transactions)", syncedAt: 0, error: "" },
    audits: [],
    auditsMeta: { source: "Cloud (payment_audit_log)", syncedAt: 0, error: "" },
    filterStatus: "all",
    filterSearch: "",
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

  function formatEuro(num) {
    return Number(num || 0).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " EUR";
  }

  function hasAccess(ctx) {
    const cu = ctx && ctx.currentUser;
    if (global.FKCloud && typeof global.FKCloud.hasFinanceRight === "function") {
      return global.FKCloud.hasFinanceRight(cu);
    }
    return !!(cu && (cu.role !== "staff" || (cu.permissions && cu.permissions.finanzen)));
  }

  function startListeners() {
    if (state.unsubs.length || !global.FKCloud || typeof global.FKCloud.init !== "function" || !global.FKCloud.init()) return;
    if (typeof global.FKCloud.subscribePaymentProviders === "function") {
      state.unsubs.push(global.FKCloud.subscribePaymentProviders(
        (map, meta) => {
          state.providers = map || {};
          state.providersMeta = { source: (meta && meta.source) || "Cloud (payment_providers)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          rerenderIfActive();
        },
        err => {
          state.providersMeta = { source: "Cloud (payment_providers)", syncedAt: Date.now(), error: String((err && err.message) || err) };
          rerenderIfActive();
        }
      ));
    }
    if (typeof global.FKCloud.subscribePaymentTransactions === "function") {
      state.unsubs.push(global.FKCloud.subscribePaymentTransactions(
        (list, meta) => {
          state.transactions = Array.isArray(list) ? list : [];
          state.txMeta = { source: (meta && meta.source) || "Cloud (payment_transactions)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          rerenderIfActive();
        },
        err => {
          state.txMeta = { source: "Cloud (payment_transactions)", syncedAt: Date.now(), error: String((err && err.message) || err) };
          rerenderIfActive();
        }
      ));
    }
    if (typeof global.FKCloud.subscribePaymentAuditLogs === "function") {
      state.unsubs.push(global.FKCloud.subscribePaymentAuditLogs(
        (list, meta) => {
          state.audits = Array.isArray(list) ? list : [];
          state.auditsMeta = { source: (meta && meta.source) || "Cloud (payment_audit_log)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          rerenderIfActive();
        },
        err => {
          state.auditsMeta = { source: "Cloud (payment_audit_log)", syncedAt: Date.now(), error: String((err && err.message) || err) };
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
    if (state.activeContainer && state.activeContainer.isConnected) {
      renderPaymentsView(state.activeContainer, state.activeCtx);
    }
  }

  function getBriefkopfInfo() {
    try {
      const raw = localStorage.getItem("fk_company_briefkopf") || localStorage.getItem("companyAddressInfo");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch (_) {}
    return {
      companyName: "FitnessKind Studio GmbH",
      street: "Hauptstraße 1",
      zipCity: "50126 Bergheim",
      email: "kundenservice@fitnesskind.de",
      phone: "",
      taxId: ""
    };
  }

  function openInvoicePdfPrint(tx) {
    const bk = getBriefkopfInfo();
    const win = window.open("", "_blank", "width=840,height=920");
    if (!win) { alert("Popup-Blocker aktiv – bitte Popup für Rechnung/Quittung erlauben."); return; }
    const html = `<!DOCTYPE html><html lang="de"><head><meta charset="UTF-8"><title>${esc(tx.invoiceNumber || "Rechnung")}</title>
      <style>
        body{font-family:system-ui,-apple-system,sans-serif;color:#111827;margin:36px 44px;line-height:1.5;}
        .head{display:flex;justify-content:space-between;border-bottom:2px solid #dc2626;padding-bottom:14px;margin-bottom:24px;}
        .brand{font-size:20px;font-weight:900;color:#dc2626;}
        .meta{text-align:right;font-size:12.5px;color:#4b5563;}
        table{width:100%;border-collapse:collapse;margin:20px 0;}
        th,td{border:1px solid #d1d5db;padding:10px;text-align:left;font-size:13px;}
        th{background:#f3f4f6;}
        .foot{margin-top:32px;font-size:11.5px;color:#6b7280;border-top:1px solid #e5e7eb;padding-top:10px;}
      </style></head><body>
      <div class="head">
        <div>
          <div class="brand">${esc(bk.companyName || "FitnessKind")}</div>
          <div style="font-size:12.5px;">${esc(bk.street || "")}<br>${esc(bk.zipCity || "")}<br>${esc(bk.email || "")} ${bk.phone ? "· " + esc(bk.phone) : ""}</div>
        </div>
        <div class="meta">
          <strong>${tx.status === "bezahlt" ? "QUITTUNG / RECHNUNG" : "RECHNUNG"}</strong><br>
          Nr.: ${esc(tx.invoiceNumber || tx.id)}<br>
          Datum: ${esc(formatBerlinDateTime(tx.createdAt))}<br>
          Zahlungsziel: ${esc(tx.dueDate || "—")}<br>
          Mahnstufe: ${Number(tx.dunningLevel || 0)}
        </div>
      </div>
      <div style="margin-bottom:18px;">
        <strong>Rechnungsempfänger:</strong><br>
        ${esc(tx.customerName || "Kunde")} (UID: ${esc(tx.customerUid || "—")})<br>
        Studio: ${esc(tx.studio || "—")}
      </div>
      <table>
        <thead><tr><th>Leistung / Zweck</th><th>Zahlungsart / Anbieter</th><th>Status</th><th>Betrag</th></tr></thead>
        <tbody>
          <tr>
            <td>${esc(tx.purpose || "Mitgliedsbeitrag")}${tx.installmentInfo ? "<br><small>" + esc(tx.installmentInfo) + "</small>" : ""}</td>
            <td>${esc(tx.paymentMethod || "—")} (${esc(tx.providerLabel || "Eigenes System")})</td>
            <td><strong>${esc(tx.status || "offen").toUpperCase()}</strong></td>
            <td><strong>${esc(formatEuro(tx.amount))}</strong></td>
          </tr>
        </tbody>
      </table>
      <div>Bereits bezahlt: <strong>${esc(formatEuro(tx.paidAmount || 0))}</strong> · Offener Restbetrag: <strong>${esc(formatEuro(Math.max(0, Number(tx.amount || 0) - Number(tx.paidAmount || 0))))}</strong></div>
      ${tx.note ? `<p style="font-size:12.5px;margin-top:14px;">Hinweis: ${esc(tx.note)}</p>` : ""}
      <div class="foot">Briefkopf geladen aus dem zentralen Inhalte-Bereich (Briefkopf PDF). ${bk.taxId ? "USt-IdNr./Steuernr.: " + esc(bk.taxId) : ""}</div>
      <script>window.print();</script></body></html>`;
    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  function exportDatevCsv(transactions) {
    const lines = [
      ["Rechnungsnr", "Datum (Europe/Berlin)", "Kunde", "Kunden-UID", "Studio", "Zweck", "Zahlungsart", "Anbieter", "Betrag_EUR", "Bezahlt_EUR", "Status", "Mahnstufe", "Faelligkeit"].join(";")
    ];
    (transactions || []).forEach(tx => {
      lines.push([
        `"${String(tx.invoiceNumber || tx.id).replace(/"/g, '""')}"`,
        `"${formatBerlinDateTime(tx.createdAt)}"`,
        `"${String(tx.customerName || "").replace(/"/g, '""')}"`,
        `"${String(tx.customerUid || "")}"`,
        `"${String(tx.studio || "")}"`,
        `"${String(tx.purpose || "").replace(/"/g, '""')}"`,
        `"${String(tx.paymentMethod || "")}"`,
        `"${String(tx.providerLabel || "")}"`,
        Number(tx.amount || 0).toFixed(2).replace(".", ","),
        Number(tx.paidAmount || 0).toFixed(2).replace(".", ","),
        `"${String(tx.status || "")}"`,
        Number(tx.dunningLevel || 0),
        `"${String(tx.dueDate || "")}"`
      ].join(";"));
    });
    return "\uFEFF" + lines.join("\r\n");
  }

  function exportSepaPain008Xml(transactions) {
    const openSepa = (transactions || []).filter(t => t.paymentMethod === "sepa" && t.status === "offen");
    const total = openSepa.reduce((s, t) => s + Number(t.amount || 0), 0).toFixed(2);
    const msgId = "FK-SEPA-" + Date.now();
    const bk = getBriefkopfInfo();
    const txXml = openSepa.map(t => `
      <DrctDbtTxInf>
        <PmtId><EndToEndId>${esc(t.invoiceNumber || t.id)}</EndToEndId></PmtId>
        <InstdAmt Ccy="EUR">${Number(t.amount || 0).toFixed(2)}</InstdAmt>
        <Dbtr><Nm>${esc(t.customerName || "Mitglied")}</Nm></Dbtr>
        <RmtInf><Ustrd>${esc(t.purpose || "Mitgliedsbeitrag")}</Ustrd></RmtInf>
      </DrctDbtTxInf>`).join("");
    return `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.008.001.02">
  <CstmrDrctDbtInitn>
    <GrpHdr>
      <MsgId>${msgId}</MsgId>
      <CreDtTm>${new Date().toISOString()}</CreDtTm>
      <NbOfTxs>${openSepa.length}</NbOfTxs>
      <CtrlSum>${total}</CtrlSum>
      <InitgPty><Nm>${esc(bk.companyName || "FitnessKind")}</Nm></InitgPty>
    </GrpHdr>
    <PmtInf>
      <PmtInfId>${msgId}-BATCH</PmtInfId>
      <PmtMtd>DD</PmtMtd>
      <NbOfTxs>${openSepa.length}</NbOfTxs>
      <CtrlSum>${total}</CtrlSum>
      ${txXml}
    </PmtInf>
  </CstmrDrctDbtInitn>
</Document>`;
  }

  function triggerDownload(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function openNewPaymentModal(ctx) {
    document.getElementById("fkPayNewModal")?.remove();
    const customers = Array.isArray(ctx && ctx.members) ? ctx.members : [];
    const studios = Array.isArray(ctx && ctx.studios) ? ctx.studios : ["Bergheim"];
    const backdrop = document.createElement("div");
    backdrop.id = "fkPayNewModal";
    backdrop.className = "ext-modal-backdrop";
    backdrop.innerHTML = `
      <div class="ext-fixed-modal" role="dialog" aria-modal="true" aria-label="Zahlung / Rechnung erfassen">
        <div class="ext-modal-head">
          <h3>Neue Buchung / Rechnung erfassen</h3>
          <button type="button" class="um-modal-close" id="fkPayNewClose">×</button>
        </div>
        <div class="ext-modal-body">
          <div class="ac-warn-banner" style="font-size:12px;">
            Datenschutz &amp; PCI-Schutz: Keine Eingabe oder Speicherung von rohen Kartennummern oder CVV. Kartenzahlungen laufen ausschließlich über Anbieter-Hosted-Checkout/Token (empfohlen: Stripe).
          </div>
          <div class="ext-field-row">
            <div class="ext-field">
              <label>Kunde *</label>
              <select id="fkPayCust">
                <option value="">Kunde wählen…</option>
                ${customers.map(c => `<option value="${esc(c.docId || c.uid)}" data-name="${esc(c.username || c.view_username || c.uid)}" data-studio="${esc(c.studio || studios[0])}">${esc(c.username || c.view_username || c.uid)} (SEPA: ${esc(c.sepaStatus || "—")}${c.sepaIbanLast4 ? " · ••••" + esc(c.sepaIbanLast4) : ""})</option>`).join("")}
              </select>
            </div>
            <div class="ext-field">
              <label>Zweck</label>
              <input type="text" id="fkPayPurpose" value="Mitgliedsbeitrag">
            </div>
          </div>
          <div class="ext-field-row">
            <div class="ext-field">
              <label>Zahlungsart</label>
              <select id="fkPayMethod">
                <option value="sepa">SEPA-Lastschrift</option>
                <option value="karte_hosted">Karte (Anbieter-Hosted-Checkout / Token)</option>
                <option value="paypal">PayPal</option>
                <option value="rechnung">Rechnung (Überweisung)</option>
                <option value="klarna">Klarna</option>
                <option value="bar_ec">Bar / EC vor Ort (manuell)</option>
              </select>
            </div>
            <div class="ext-field">
              <label>Anbieter / Quelle</label>
              <select id="fkPayProvider">
                <option value="eigenes_system">Eigenes System (SEPA / Rechnung / Bar)</option>
                ${PAYMENT_PROVIDERS.map(p => `<option value="${esc(p.id)}">${esc(p.label)}</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="ext-field-row">
            <div class="ext-field"><label>Betrag (EUR) *</label><input type="number" step="0.01" min="0.01" id="fkPayAmount" value="39.90"></div>
            <div class="ext-field">
              <label>Status</label>
              <select id="fkPayStatus">
                <option value="offen">Offen (erhöht offene Posten / rote Warnung)</option>
                <option value="bezahlt">Bezahlt</option>
                <option value="fehlgeschlagen">Fehlgeschlagen</option>
                <option value="rueckgebucht">Rücklastschrift / Rückgebucht</option>
              </select>
            </div>
          </div>
          <div class="ext-field-row">
            <div class="ext-field"><label>Zahlungsziel</label><input type="date" id="fkPayDue" value="${new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)}"></div>
            <div class="ext-field"><label>Teilzahlung / Raten-Hinweis (optional)</label><input type="text" id="fkPayInstallment" placeholder="z. B. Rate 1 von 3"></div>
          </div>
          <div class="ext-field"><label>Interne Notiz (Audit-Log)</label><input type="text" id="fkPayNote" placeholder="Optionaler Vermerk"></div>
          <div id="fkPayNewErr" style="display:none;color:#b91c1c;font-size:12.5px;margin-top:6px;"></div>
        </div>
        <div class="ext-modal-foot">
          <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkPayNewCancel">Abbrechen</button>
          <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkPayNewSave">Buchung speichern</button>
        </div>
      </div>`;
    document.body.appendChild(backdrop);
    const close = () => backdrop.remove();
    backdrop.addEventListener("click", ev => { if (ev.target === backdrop) close(); });
    backdrop.querySelector("#fkPayNewClose").onclick = close;
    backdrop.querySelector("#fkPayNewCancel").onclick = close;
    backdrop.querySelector("#fkPayNewSave").onclick = async () => {
      const sel = backdrop.querySelector("#fkPayCust");
      const opt = sel.options[sel.selectedIndex];
      const errEl = backdrop.querySelector("#fkPayNewErr");
      const provId = backdrop.querySelector("#fkPayProvider").value;
      const provObj = PAYMENT_PROVIDERS.find(p => p.id === provId);
      try {
        await global.FKCloud.recordPaymentTransaction({
          customerUid: sel.value,
          customerName: (opt && opt.getAttribute("data-name")) || sel.value,
          studio: (opt && opt.getAttribute("data-studio")) || studios[0],
          purpose: backdrop.querySelector("#fkPayPurpose").value.trim(),
          paymentMethod: backdrop.querySelector("#fkPayMethod").value,
          providerId: provId,
          providerLabel: provObj ? provObj.label : "Eigenes System",
          amount: Number(backdrop.querySelector("#fkPayAmount").value || 0),
          status: backdrop.querySelector("#fkPayStatus").value,
          dueDate: backdrop.querySelector("#fkPayDue").value,
          installmentInfo: backdrop.querySelector("#fkPayInstallment").value.trim(),
          note: backdrop.querySelector("#fkPayNote").value.trim()
        }, ctx && ctx.currentUser);
        close();
      } catch (err) {
        errEl.style.display = "block";
        errEl.textContent = (err && err.message) || String(err);
      }
    };
  }

  function renderPaymentsView(container, ctx) {
    if (!container) return;
    state.activeContainer = container;
    state.activeCtx = ctx || {};

    if (!hasAccess(ctx)) {
      container.innerHTML = `
        <div class="webseite-view um-view">
          <h2>Bezahlung &amp; Finanzen</h2>
          <div class="ac-err-banner">
            Zugriff verweigert: Der Bezahl- und SEPA-Bereich ist ausschließlich für berechtigte Admins mit aktiviertem <strong>Finanzen-Recht</strong> freigeschaltet.
          </div>
        </div>`;
      return;
    }

    startListeners();
    const txSyncLbl = `Quelle: ${state.txMeta.source} · Stand: ${formatBerlinDateTime(state.txMeta.syncedAt)}`;
    const provSyncLbl = `Quelle: ${state.providersMeta.source} · Stand: ${formatBerlinDateTime(state.providersMeta.syncedAt)}`;
    const auditSyncLbl = `Quelle: ${state.auditsMeta.source} · Stand: ${formatBerlinDateTime(state.auditsMeta.syncedAt)}`;

    const openTx = state.transactions.filter(t => ["offen", "fehlgeschlagen", "rueckgebucht"].includes(t.status));
    const openSum = openTx.reduce((s, t) => s + Math.max(0, Number(t.amount || 0) - Number(t.paidAmount || 0)), 0);
    const paidSum = state.transactions.filter(t => t.status === "bezahlt").reduce((s, t) => s + Number(t.paidAmount || t.amount || 0), 0);
    const customers = Array.isArray(ctx && ctx.members) ? ctx.members : [];
    const selectedProv = PAYMENT_PROVIDERS.find(p => p.id === state.selectedProviderId) || PAYMENT_PROVIDERS[0];
    const provCfg = state.providers[selectedProv.id] || {};

    let tabHtml = "";
    if (state.activeTab === "buchungen") {
      const q = state.filterSearch.trim().toLowerCase();
      const filtered = state.transactions.filter(t => {
        if (state.filterStatus !== "all" && t.status !== state.filterStatus) return false;
        if (q) {
          const hay = `${t.invoiceNumber || ""} ${t.customerName || ""} ${t.purpose || ""} ${t.paymentMethod || ""} ${t.providerLabel || ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      tabHtml = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <select id="fkPayFilterSt" class="ext-filter-sel">
              <option value="all" ${state.filterStatus === "all" ? "selected" : ""}>Alle Status</option>
              <option value="offen" ${state.filterStatus === "offen" ? "selected" : ""}>Offen</option>
              <option value="bezahlt" ${state.filterStatus === "bezahlt" ? "selected" : ""}>Bezahlt</option>
              <option value="fehlgeschlagen" ${state.filterStatus === "fehlgeschlagen" ? "selected" : ""}>Fehlgeschlagen</option>
              <option value="rueckgebucht" ${state.filterStatus === "rueckgebucht" ? "selected" : ""}>Rückgebucht</option>
              <option value="erstattet" ${state.filterStatus === "erstattet" ? "selected" : ""}>Erstattet</option>
            </select>
            <input type="search" id="fkPaySearch" class="ext-filter-inp" placeholder="Rechnungsnr., Kunde, Zweck…" value="${esc(state.filterSearch)}">
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkPaySepaXmlBtn">SEPA-Lastschrift-Lauf (XML)</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkPayDatevBtn">DATEV-Export (CSV)</button>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkPayAddBtn">Neue Buchung / Rechnung</button>
          </div>
        </div>
        ${state.txMeta.error ? `<div class="ac-err-banner">Listener-Fehler (payment_transactions): ${esc(state.txMeta.error)}</div>` : ""}
        <div class="um-table-wrap">
          ${filtered.length ? `
            <table class="data-table">
              <thead>
                <tr>
                  <th>Rechnung &amp; Datum</th>
                  <th>Kunde &amp; Zweck</th>
                  <th>Art / Anbieter</th>
                  <th>Betrag &amp; Status</th>
                  <th>Fälligkeit / Mahnstufe</th>
                  <th>Aktionen</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.map(t => {
                  const stBg = t.status === "bezahlt" ? "#dcfce7" : (t.status === "erstattet" || t.status === "storniert" ? "#f3f4f6" : "#fee2e2");
                  const stFg = t.status === "bezahlt" ? "#15803d" : (t.status === "erstattet" || t.status === "storniert" ? "#374151" : "#b91c1c");
                  return `
                    <tr>
                      <td><strong>${esc(t.invoiceNumber || t.id)}</strong><br><small>${esc(formatBerlinDateTime(t.createdAt))}</small></td>
                      <td><strong>${esc(t.customerName)}</strong><br><small>${esc(t.purpose || "Mitgliedsbeitrag")}${t.installmentInfo ? " · " + esc(t.installmentInfo) : ""}</small></td>
                      <td>${esc(t.paymentMethod || "—")}<br><small>${esc(t.providerLabel || "Eigenes System")}</small></td>
                      <td><strong>${esc(formatEuro(t.amount))}</strong><br><span style="padding:1px 7px;border-radius:999px;font-size:11px;font-weight:700;background:${stBg};color:${stFg};">${esc(t.status)}</span></td>
                      <td style="font-size:12px;">${esc(t.dueDate || "—")}<br>Mahnstufe: <strong>${Number(t.dunningLevel || 0)}</strong></td>
                      <td>
                        <div style="display:flex;gap:4px;flex-wrap:wrap;">
                          ${t.status !== "bezahlt" ? `<button type="button" class="um-act-btn is-ok" data-pay-set="${esc(t.id)}" data-pay-st="bezahlt">Bezahlt</button>` : ""}
                          ${t.status === "offen" ? `<button type="button" class="um-act-btn" data-pay-dunning="${esc(t.id)}" data-pay-cur="${Number(t.dunningLevel || 0)}">Mahnen</button>` : ""}
                          ${t.status !== "rueckgebucht" && t.paymentMethod === "sepa" ? `<button type="button" class="um-act-btn is-danger" data-pay-set="${esc(t.id)}" data-pay-st="rueckgebucht">Rücklastschrift</button>` : ""}
                          ${t.status === "bezahlt" ? `<button type="button" class="um-act-btn" data-pay-set="${esc(t.id)}" data-pay-st="erstattet">Erstatten</button>` : ""}
                          <button type="button" class="um-act-btn" data-pay-pdf="${esc(t.id)}">PDF</button>
                        </div>
                      </td>
                    </tr>`;
                }).join("")}
              </tbody>
            </table>
          ` : `<div class="um-empty-state"><p><strong>Noch keine Zahlungsbuchungen vorhanden</strong></p><p>Lege eine neue SEPA-Lastschrift, Rechnung, Teilzahlung oder Bar/EC-Buchung an (${esc(txSyncLbl)}).</p></div>`}
        </div>`;
    } else if (state.activeTab === "sepa") {
      tabHtml = `
        <div class="home-dash-panel" style="margin-bottom:14px;">
          <div class="home-dash-panel-head">
            <h3>Eigenes SEPA- &amp; Rechnungssystem</h3>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkPayOpenBriefkopfBtn">Briefkopf (PDF) in Inhalte bearbeiten</button>
          </div>
          <p style="font-size:13px;margin:0 0 10px;">
            IBAN-Daten werden ausschließlich in einem eigenen geschützten Cloud-Dokument (<code>payment_sepa_mandates/{customerId}</code>) gespeichert. In dieser Kundenliste sind nur <strong>SEPA-Status und die letzten 4 Stellen</strong> sichtbar. Die vollständige Pflege erfolgt direkt im Kunden-Tab <strong>Vertrag &amp; SEPA</strong> (nur mit Finanzen-Recht).
          </p>
          <div class="um-table-wrap">
            <table class="data-table">
              <thead><tr><th>Kunde</th><th>Studio</th><th>SEPA-Status</th><th>IBAN (letzte 4)</th><th>Mandatsreferenz</th><th>Offene Zahlungen</th></tr></thead>
              <tbody>
                ${customers.slice(0, 80).map(c => `
                  <tr>
                    <td><strong>${esc(c.username || c.view_username || c.uid)}</strong></td>
                    <td>${esc(c.studio || "—")}</td>
                    <td>${esc(c.sepaStatus || "nicht_eingerichtet")}</td>
                    <td style="font-family:monospace;">${c.sepaIbanLast4 ? "•••• " + esc(c.sepaIbanLast4) : "—"}</td>
                    <td>${esc(c.sepaMandateRef || "—")}</td>
                    <td style="color:${Number(c.openPayments || 0) > 0 ? "#b91c1c" : "inherit"};font-weight:${Number(c.openPayments || 0) > 0 ? "800" : "400"};">${esc(formatEuro(typeof c.openPayments === "string" ? parseFloat(c.openPayments.replace(",", ".")) : c.openPayments))}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>`;
    } else if (state.activeTab === "anbieter") {
      tabHtml = `
        <div style="font-size:12px;color:#4b5563;margin-bottom:10px;">${esc(provSyncLbl)}</div>
        ${state.providersMeta.error ? `<div class="ac-err-banner">Listener-Fehler (payment_providers): ${esc(state.providersMeta.error)}</div>` : ""}
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:8px;margin-bottom:14px;">
          ${PAYMENT_PROVIDERS.map(p => {
            const c = state.providers[p.id] || {};
            return `
              <button type="button" class="ac-vendor-btn${selectedProv.id === p.id ? " active" : ""}" data-pay-prov="${esc(p.id)}">
                <div style="font-weight:800;font-size:13px;">${esc(p.label)}</div>
                <div style="font-size:11px;color:${c.enabled ? "#15803d" : "#6b7280"};margin-top:2px;">${c.enabled ? `Aktiv (${c.mode || "test"})` : "Nicht verbunden"}</div>
              </button>`;
          }).join("")}
        </div>
        <div class="home-dash-panel">
          <div class="home-dash-panel-head">
            <h3>${esc(selectedProv.label)} – Einrichtungs-Tool</h3>
            <span style="padding:3px 10px;border-radius:999px;font-size:11.5px;font-weight:700;background:${provCfg.enabled ? "#dcfce7" : "#fef3c7"};color:${provCfg.enabled ? "#15803d" : "#92400e"};">${provCfg.enabled ? `Bereit (${provCfg.mode || "test"})` : "Bereit – Live-Verbindung braucht Einrichtung"}</span>
          </div>
          <p style="font-size:13px;margin:0 0 8px;"><strong>Wofür geeignet:</strong> ${esc(selectedProv.suitability)}</p>
          <p style="font-size:12.5px;margin:0 0 10px;"><strong>Unterstützte Zahlungsarten:</strong> ${esc(selectedProv.methods)}</p>
          <div style="border:1px solid #d1d5db;border-radius:10px;padding:10px 12px;background:#f9fafb;margin-bottom:12px;">
            <strong style="display:block;margin-bottom:5px;">Schritt-für-Schritt-Anleitung (Deutsch)</strong>
            <div style="font-size:12.5px;line-height:1.55;">${selectedProv.steps.map(st => `<div>${esc(st)}</div>`).join("")}</div>
          </div>
          <div class="um-grid-3">
            <div class="wb-field">
              <label>Modus</label>
              <select id="fkProvMode">
                <option value="test" ${provCfg.mode !== "live" ? "selected" : ""}>Testmodus (Sandbox)</option>
                <option value="live" ${provCfg.mode === "live" ? "selected" : ""}>Live-Modus</option>
              </select>
            </div>
            <div class="wb-field"><label>Public / Client ID (maskiert: ${esc(provCfg.publicKeyMasked || "—")})</label><input type="password" id="fkProvPub" autocomplete="new-password" placeholder="Leer lassen = unverändert"></div>
            <div class="wb-field"><label>Secret / API-Key (maskiert: ${esc(provCfg.secretKeyMasked || "—")})</label><input type="password" id="fkProvSec" autocomplete="new-password" placeholder="Leer lassen = unverändert"></div>
          </div>
          <div class="um-grid-3">
            <div class="wb-field"><label>Webhook-Secret (maskiert: ${esc(provCfg.webhookSecretMasked || "—")})</label><input type="password" id="fkProvWhSec" autocomplete="new-password" placeholder="Optionales Webhook-Geheimnis"></div>
            <div class="wb-field"><label>Webhook-Endpunkt-URL</label><input type="url" id="fkProvWhUrl" placeholder="https://deine-domain.de/api/webhooks/${esc(selectedProv.id)}" value="${esc(provCfg.webhookUrl || "")}"></div>
            <div class="wb-field"><label>${selectedProv.id === "datev" ? "Berater-/Mandantennr. & Erlöskonto" : "Gläubiger-ID / Händler-Hinweis"}</label><input type="text" id="fkProvNote" value="${esc(provCfg.accountNote || "")}" placeholder="${selectedProv.id === "datev" ? "z. B. 12345 / 67890 / SKR03 8400" : "Optional"}"></div>
          </div>
          <label class="wb-check-row" style="margin:6px 0;"><input type="checkbox" id="fkProvEnabled" ${provCfg.enabled ? "checked" : ""}> Anbieter aktivieren</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkProvSaveBtn">Konfiguration geschützt speichern</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkProvTestBtn">Verbindung prüfen</button>
          </div>
          <div id="fkProvFeedback" style="margin-top:8px;font-size:12.5px;color:${provCfg.lastError ? "#b91c1c" : "#374151"};">
            ${provCfg.lastCheckedAt ? `Letzte Prüfung: ${esc(formatBerlinDateTime(provCfg.lastCheckedAt))}` : "Noch nicht geprüft"}${provCfg.lastError ? " · " + esc(provCfg.lastError) : ""}
          </div>
        </div>`;
    } else {
      tabHtml = `
        <div style="font-size:12px;color:#4b5563;margin-bottom:10px;">${esc(auditSyncLbl)}</div>
        ${state.auditsMeta.error ? `<div class="ac-err-banner">Listener-Fehler (payment_audit_log): ${esc(state.auditsMeta.error)}</div>` : ""}
        <div class="um-table-wrap">
          ${state.audits.length ? `
            <table class="data-table">
              <thead><tr><th>Zeitpunkt</th><th>Aktion</th><th>Admin</th><th>Details</th></tr></thead>
              <tbody>
                ${state.audits.map(a => `
                  <tr>
                    <td style="white-space:nowrap;font-size:12px;">${esc(formatBerlinDateTime(a.timestamp))}</td>
                    <td><strong>${esc(a.action || "—")}</strong></td>
                    <td>${esc(a.actorName || "Admin")}</td>
                    <td style="font-size:12.5px;">${esc(a.details || "")}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          ` : `<div class="um-empty-state"><p>Noch keine Einträge im Finanzen-Audit-Log.</p></div>`}
        </div>`;
    }

    container.innerHTML = `
      <div class="webseite-view um-view">
        <div class="ac-hero-head">
          <div>
            <h2>Bezahlung &amp; Finanzen</h2>
            <p class="webseite-subtitle">Cloudbasierte Zahlungsverwaltung (nur Finanzen-Recht). Offene Posten: <strong>${esc(formatEuro(openSum))}</strong> (${openTx.length} Buchungen) · Bezahlt: <strong>${esc(formatEuro(paidSum))}</strong> · ${esc(txSyncLbl)}</p>
          </div>
        </div>

        <div class="ac-warn-banner">
          <strong>Empfehlung für Studiobetrieb:</strong> Wir empfehlen <strong>Stripe</strong> für Kartenzahlung und SEPA-Lastschrift, da Haftung, PCI-DSS-Sicherheit, 3D-Secure (SCA) und Rückbuchungen dort rechtssicher geregelt sind. Zusätzlich stehen hier das eigene SEPA-/Rechnungssystem sowie PayPal, Mollie, Adyen, Klarna, SumUp, VR Payment, Sparkasse und DATEV-Export bereit. <strong>Es werden niemals rohe Kartennummern oder CVV gespeichert.</strong>
        </div>

        <div class="um-filter-pills" style="margin-bottom:12px;flex-wrap:wrap;">
          <button type="button" class="um-filter-pill${state.activeTab === "buchungen" ? " active" : ""}" data-pay-tab="buchungen">Buchungen &amp; Offene Posten (${state.transactions.length})</button>
          <button type="button" class="um-filter-pill${state.activeTab === "sepa" ? " active" : ""}" data-pay-tab="sepa">Eigenes SEPA- &amp; Rechnungssystem</button>
          <button type="button" class="um-filter-pill${state.activeTab === "anbieter" ? " active" : ""}" data-pay-tab="anbieter">Externe Anbieter (${PAYMENT_PROVIDERS.length})</button>
          <button type="button" class="um-filter-pill${state.activeTab === "audit" ? " active" : ""}" data-pay-tab="audit">Finanzen-Audit-Log (${state.audits.length})</button>
        </div>

        ${tabHtml}
      </div>`;

    container.querySelectorAll("[data-pay-tab]").forEach(btn => {
      btn.onclick = () => {
        state.activeTab = btn.getAttribute("data-pay-tab") || "buchungen";
        renderPaymentsView(container, ctx);
      };
    });

    container.querySelector("#fkPayFilterSt")?.addEventListener("change", ev => {
      state.filterStatus = ev.target.value;
      renderPaymentsView(container, ctx);
    });
    container.querySelector("#fkPaySearch")?.addEventListener("input", ev => {
      state.filterSearch = ev.target.value;
      renderPaymentsView(container, ctx);
    });
    container.querySelector("#fkPayAddBtn")?.addEventListener("click", () => openNewPaymentModal(ctx));
    container.querySelector("#fkPayDatevBtn")?.addEventListener("click", () => {
      triggerDownload(`fitnesskind_datev_${new Date().toISOString().slice(0, 10)}.csv`, exportDatevCsv(state.transactions), "text/csv;charset=utf-8;");
    });
    container.querySelector("#fkPaySepaXmlBtn")?.addEventListener("click", () => {
      triggerDownload(`fitnesskind_sepa_pain008_${new Date().toISOString().slice(0, 10)}.xml`, exportSepaPain008Xml(state.transactions), "application/xml;charset=utf-8;");
    });
    container.querySelector("#fkPayOpenBriefkopfBtn")?.addEventListener("click", () => {
      if (typeof global.selectPlatform === "function") global.selectPlatform("inhalte", "inhalte-briefkopf");
    });

    container.querySelectorAll("[data-pay-set]").forEach(btn => {
      btn.onclick = async () => {
        const id = btn.getAttribute("data-pay-set");
        const st = btn.getAttribute("data-pay-st");
        await global.FKCloud.updatePaymentTransactionStatus(id, { status: st, reason: `Statuswechsel auf ${st}` }, ctx && ctx.currentUser);
      };
    });
    container.querySelectorAll("[data-pay-dunning]").forEach(btn => {
      btn.onclick = async () => {
        const id = btn.getAttribute("data-pay-dunning");
        const cur = Number(btn.getAttribute("data-pay-cur") || 0);
        const nextLvl = Math.min(3, cur + 1);
        await global.FKCloud.updatePaymentTransactionStatus(id, { dunningLevel: nextLvl, reason: `Mahnstufe ${nextLvl} gesetzt` }, ctx && ctx.currentUser);
      };
    });
    container.querySelectorAll("[data-pay-pdf]").forEach(btn => {
      btn.onclick = () => {
        const tx = state.transactions.find(x => x.id === btn.getAttribute("data-pay-pdf"));
        if (tx) openInvoicePdfPrint(tx);
      };
    });

    container.querySelectorAll("[data-pay-prov]").forEach(btn => {
      btn.onclick = () => {
        state.selectedProviderId = btn.getAttribute("data-pay-prov") || "stripe";
        renderPaymentsView(container, ctx);
      };
    });

    container.querySelector("#fkProvSaveBtn")?.addEventListener("click", async () => {
      const fb = container.querySelector("#fkProvFeedback");
      try {
        await global.FKCloud.savePaymentProviderConfig(selectedProv.id, {
          label: selectedProv.label,
          enabled: !!container.querySelector("#fkProvEnabled").checked,
          mode: container.querySelector("#fkProvMode").value,
          publicKey: container.querySelector("#fkProvPub").value.trim(),
          secretKey: container.querySelector("#fkProvSec").value.trim(),
          webhookSecret: container.querySelector("#fkProvWhSec").value.trim(),
          webhookUrl: container.querySelector("#fkProvWhUrl").value.trim(),
          accountNote: container.querySelector("#fkProvNote").value.trim(),
          hasSecretConfigured: !!(container.querySelector("#fkProvSec").value.trim() || provCfg.hasSecretConfigured),
          status: "bereit_einrichtung_pruefen",
          lastError: ""
        }, ctx && ctx.currentUser);
        if (fb) fb.textContent = `${selectedProv.label} geschützt gespeichert (Schlüssel maskiert) und im Finanzen-Audit-Log protokolliert.`;
      } catch (err) {
        if (fb) { fb.style.color = "#b91c1c"; fb.textContent = (err && err.message) || String(err); }
      }
    });

    container.querySelector("#fkProvTestBtn")?.addEventListener("click", async () => {
      const fb = container.querySelector("#fkProvFeedback");
      const hasKey = !!(container.querySelector("#fkProvSec").value.trim() || provCfg.hasSecretConfigured);
      const isDatev = selectedProv.id === "datev";
      const msg = isDatev
        ? "DATEV CSV-Export ist lokal sofort einsatzbereit (kein externes API-Konto erforderlich)."
        : (hasKey
            ? "Konfiguration vorhanden – Live-API-Prüfung erfordert serverseitigen Webhook/Backend-Endpunkt (Browser führt aus Sicherheitsgründen keine direkten Secret-Key-Calls aus): Status ehrlich 'bereit, Live-Verbindung braucht Einrichtung'."
            : "Kein API-Schlüssel hinterlegt – Status bleibt ehrlich OFFLINE (Einrichtung erforderlich).");
      await global.FKCloud.savePaymentProviderConfig(selectedProv.id, Object.assign({}, provCfg, {
        label: selectedProv.label,
        status: isDatev ? "bereit" : (hasKey ? "bereit_live_einrichtung_noetig" : "nicht_verbunden"),
        lastCheckedAt: Date.now(),
        lastError: isDatev ? "" : msg
      }), ctx && ctx.currentUser).catch(() => {});
      if (fb) fb.textContent = msg;
    });
  }

  global.FKPayments = {
    PAYMENT_PROVIDERS,
    startListeners,
    stopListeners,
    renderPaymentsView,
    exportDatevCsv,
    exportSepaPain008Xml,
    openInvoicePdfPrint
  };
})(window);
