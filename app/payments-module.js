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
    activeTab: "uebersicht", // uebersicht | anbieter | vertraege | bankverbindungen | sepa | rechnungen | mahnwesen | kasse | berichte
    selectedProviderId: "stripe",
    providers: {},
    providersMeta: { source: "Cloud (payment_providers)", syncedAt: 0, error: "" },
    transactions: [],
    txMeta: { source: "Cloud (payment_transactions)", syncedAt: 0, error: "" },
    studioBank: {},
    studioBankMeta: { source: "Cloud (admin_config/studio_bank)", syncedAt: 0, error: "" },
    mandates: [],
    mandatesMeta: { source: "Cloud (payment_sepa_mandates)", syncedAt: 0, error: "" },
    cashEntries: [],
    cashMeta: { source: "Cloud (payment_cash_entries)", syncedAt: 0, error: "" },
    audits: [],
    auditsMeta: { source: "Cloud (payment_audit_log)", syncedAt: 0, error: "" },
    filterStatus: "all",
    filterSearch: "",
    contractFilter: "all",
    cashFilter: "all",
    reportPeriod: "monat",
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
    if (typeof global.FKCloud.subscribeStudioBankAccount === "function") {
      state.unsubs.push(global.FKCloud.subscribeStudioBankAccount(
        (doc, meta) => {
          state.studioBank = doc || {};
          state.studioBankMeta = { source: (meta && meta.source) || "Cloud (admin_config/studio_bank)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          rerenderIfActive();
        },
        err => {
          state.studioBankMeta = { source: "Cloud (admin_config/studio_bank)", syncedAt: Date.now(), error: String((err && err.message) || err) };
          rerenderIfActive();
        }
      ));
    }
    if (typeof global.FKCloud.subscribeAllSepaMandates === "function") {
      state.unsubs.push(global.FKCloud.subscribeAllSepaMandates(
        (list, meta) => {
          state.mandates = Array.isArray(list) ? list : [];
          state.mandatesMeta = { source: (meta && meta.source) || "Cloud (payment_sepa_mandates)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          rerenderIfActive();
        },
        err => {
          state.mandatesMeta = { source: "Cloud (payment_sepa_mandates)", syncedAt: Date.now(), error: String((err && err.message) || err) };
          rerenderIfActive();
        }
      ));
    }
    if (typeof global.FKCloud.subscribeCashEntries === "function") {
      state.unsubs.push(global.FKCloud.subscribeCashEntries(
        (list, meta) => {
          state.cashEntries = Array.isArray(list) ? list : [];
          state.cashMeta = { source: (meta && meta.source) || "Cloud (payment_cash_entries)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          rerenderIfActive();
        },
        err => {
          state.cashMeta = { source: "Cloud (payment_cash_entries)", syncedAt: Date.now(), error: String((err && err.message) || err) };
          rerenderIfActive();
        }
      ));
    }
    if (typeof global.FKCloud.subscribeBrandProfile === "function") {
      state.unsubs.push(global.FKCloud.subscribeBrandProfile(
        (doc) => {
          if (doc && typeof doc === "object") {
            state.brandProfile = doc;
            rerenderIfActive();
          }
        },
        () => {}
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
    // 1. Primaerquelle: Live admin_config/brand_profile ueber FKBrandHub oder eigenen Listener (keine doppelte Pflege, kein Hardcode)
    const bp = (state.brandProfile && typeof state.brandProfile === "object")
      ? state.brandProfile
      : ((global.FKBrandHub && typeof global.FKBrandHub.getBrandDisplay === "function") ? global.FKBrandHub.getBrandDisplay() : null);
    if (bp && (bp.fullLegalName || bp.companyName || bp.street || bp.city || bp.address)) {
      const street = String(bp.street || "").trim();
      const houseNumber = String(bp.houseNumber || "").trim();
      const zipCode = String(bp.zipCode || "").trim();
      const city = String(bp.city || "").trim();
      const streetLine = [street, houseNumber].filter(Boolean).join(" ").trim();
      const zipCityLine = [zipCode, city].filter(Boolean).join(" ").trim();
      const composed = [streetLine, zipCityLine].filter(Boolean).join(", ").trim() || String(bp.address || "").trim();
      return {
        companyName: String(bp.fullLegalName || bp.companyName || bp.shortName || "").trim() || "Studio (in „Mein Fitnessstudio“ eintragen)",
        street,
        houseNumber,
        zipCode,
        city,
        streetLine,
        zipCity: zipCityLine,
        address: composed,
        email: String(bp.email || "").trim(),
        phone: String(bp.phone || "").trim(),
        taxId: String(bp.vatId || bp.taxId || "").trim(),
        missingBrand: !(bp.companyName || bp.fullLegalName) || !composed
      };
    }
    return {
      companyName: "Studio (noch nicht in „Mein Fitnessstudio“ hinterlegt)",
      street: "",
      houseNumber: "",
      zipCode: "",
      city: "",
      streetLine: "",
      zipCity: "",
      address: "",
      email: "",
      phone: "",
      taxId: "",
      missingBrand: true
    };
  }

  function openInvoicePdfPrint(tx) {
    const bk = getBriefkopfInfo();
    const win = window.open("", "_blank", "width=840,height=920");
    if (!win) { alert("Popup-Blocker aktiv – bitte Popup für Rechnung/Quittung erlauben."); return; }
    const addrHtml = (bk.streetLine || bk.zipCity)
      ? `${esc(bk.streetLine)}${bk.streetLine && bk.zipCity ? "<br>" : ""}${esc(bk.zipCity)}`
      : (bk.address ? esc(bk.address) : "Anschrift noch nicht in „Mein Fitnessstudio“ hinterlegt");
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
          <div class="brand">${esc(bk.companyName)}</div>
          <div style="font-size:12.5px;">${addrHtml}<br>${esc(bk.email || "")} ${bk.phone ? "· " + esc(bk.phone) : ""}</div>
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

  function getBrandLegalName() {
    if (global.FKBrandHub && typeof global.FKBrandHub.getBrandDisplay === "function") {
      return global.FKBrandHub.getBrandDisplay().fullLegalName || "FitnessKind";
    }
    return "FitnessKind";
  }

  function openContractPdfPrint(member) {
    const legalName = getBrandLegalName();
    const fullName = [member.firstName, member.lastName].filter(Boolean).join(" ").trim() || member.view_username || member.username || "Mitglied";
    const win = global.open("", "_blank", "width=820,height=920");
    if (!win) return;
    win.document.write(`<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Vertrag ${esc(fullName)}</title>
      <style>body{font-family:Arial,sans-serif;padding:36px;color:#111827;line-height:1.5;} .hdr{border-bottom:2px solid #dc2626;padding-bottom:12px;margin-bottom:20px;display:flex;justify-content:space-between;} table{width:100%;border-collapse:collapse;margin-top:14px;} td,th{border:1px solid #d1d5db;padding:8px 10px;text-align:left;font-size:13px;}</style></head><body>
      <div class="hdr"><div><strong>${esc(legalName)}</strong><br><small>Mitgliedsvertrag · Briefkopf aus zentralen Inhalten</small></div><div>Stand: ${esc(formatBerlinDateTime(Date.now()))}</div></div>
      <h2>Mitgliedsvertrag</h2>
      <table>
        <tr><th>Mitglied</th><td>${esc(fullName)}</td></tr>
        <tr><th>Studio</th><td>${esc(member.favStudio || member.studio || "—")}</td></tr>
        <tr><th>Tarif</th><td>${esc(member.contract || member.membershipTier || "Standard")}</td></tr>
        <tr><th>Laufzeit / Beginn</th><td>${esc(member.memberSince || "—")} · ${esc(member.contractRuntime || "12 Monate")}</td></tr>
        <tr><th>Kuendigungsfrist</th><td>${esc(member.noticePeriod || "1 Monat zum Laufzeitende")}</td></tr>
        <tr><th>Status</th><td>${esc(member.contractStatus || (member.isMember ? "aktiv" : "inaktiv"))}</td></tr>
      </table>
      <p style="margin-top:24px;font-size:12px;color:#6b7280;">Hinweis: Erzeugt ueber ${esc(legalName)} Studio Manager. Keine vollstaendigen Kartennummern oder CVV enthalten.</p>
      </body></html>`);
    win.document.close();
    try { win.print(); } catch (_) {}
  }

  function openReceiptPdfPrint(entry) {
    const legalName = getBrandLegalName();
    const win = global.open("", "_blank", "width=680,height=720");
    if (!win) return;
    win.document.write(`<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Quittung ${esc(entry.receiptNo)}</title>
      <style>body{font-family:Arial,sans-serif;padding:32px;color:#111827;} .hdr{border-bottom:2px solid #dc2626;padding-bottom:10px;margin-bottom:18px;} table{width:100%;border-collapse:collapse;} td,th{border:1px solid #d1d5db;padding:8px;font-size:13px;}</style></head><body>
      <div class="hdr"><strong>${esc(legalName)}</strong><br><small>Kassenquittung · ${esc(entry.receiptNo)}</small></div>
      <table>
        <tr><th>Datum / Uhrzeit (MEZ)</th><td>${esc(formatBerlinDateTime(entry.createdAt))}</td></tr>
        <tr><th>Kunde</th><td>${esc(entry.customerName || "Laufkunde")}</td></tr>
        <tr><th>Studio</th><td>${esc(entry.studio || "—")}</td></tr>
        <tr><th>Zahlungsart</th><td>${esc(String(entry.type || "bar").toUpperCase())}</td></tr>
        <tr><th>Zweck</th><td>${esc(entry.purpose || "Kassenzahlung")}</td></tr>
        <tr><th>Betrag</th><td><strong>${esc(formatEuro(entry.amount))}</strong></td></tr>
      </table>
      </body></html>`);
    win.document.close();
    try { win.print(); } catch (_) {}
  }

  function openDunningApprovalModal(tx, ctx) {
    document.getElementById("fkPayDunModal")?.remove();
    const nextLvl = Math.min(3, Number(tx.dunningLevel || 0) + 1);
    const tplMap = {
      1: `Zahlungserinnerung (Stufe 1): Fuer Rechnung ${tx.invoiceNumber || tx.id} sind noch ${formatEuro(Math.max(0, Number(tx.amount || 0) - Number(tx.paidAmount || 0)))} offen. Bitte ueberweisen Sie den Betrag innerhalb von 7 Tagen.`,
      2: `1. Mahnung (Stufe 2): Trotz Zahlungserinnerung ist Rechnung ${tx.invoiceNumber || tx.id} weiter offen. Bitte gleichen Sie den offenen Betrag umgehend aus.`,
      3: `Letzte Mahnung (Stufe 3): Letzte Zahlungsaufforderung fuer Rechnung ${tx.invoiceNumber || tx.id}. Bei Fragen melden Sie sich gerne fuer eine Ratenzahlung.`
    };
    const backdrop = document.createElement("div");
    backdrop.id = "fkPayDunModal";
    backdrop.className = "ext-modal-backdrop";
    backdrop.innerHTML = `
      <div class="ext-fixed-modal" role="dialog" aria-modal="true" aria-label="Mahnstufe freigeben" style="width:640px;max-width:95vw;height:520px;max-height:92vh;">
        <div class="ext-modal-head">
          <div>
            <h3>Mahnstufe ${nextLvl} freigeben · ${esc(tx.customerName)}</h3>
            <small>Rechnung: ${esc(tx.invoiceNumber || tx.id)} · Freigabe vor Versand verpflichtend</small>
          </div>
          <button type="button" class="um-modal-close" id="fkDunClose" aria-label="Schliessen">×</button>
        </div>
        <div class="ext-modal-body">
          <div class="wb-field" style="margin-bottom:10px;">
            <label>Mahnvorlage (anpassbar)</label>
            <textarea id="fkDunText" rows="6">${esc(tplMap[nextLvl])}</textarea>
          </div>
          <label class="wb-check-row">
            <input type="checkbox" id="fkDunApproveChk">
            <span>Ich habe offenen Betrag, Mahnstufe ${nextLvl} und Empfaenger geprueft und gebe den Versand frei.</span>
          </label>
          <div id="fkDunErr" style="color:#b91c1c;font-size:12.5px;margin-top:8px;"></div>
        </div>
        <div class="ext-modal-foot">
          <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkDunCancel">Abbrechen</button>
          <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkDunSendBtn">Mahnstufe ${nextLvl} freigeben &amp; protokollieren</button>
        </div>
      </div>`;
    document.body.appendChild(backdrop);
    const close = () => backdrop.remove();
    backdrop.addEventListener("click", e => { if (e.target === backdrop) close(); });
    backdrop.querySelector("#fkDunClose").onclick = close;
    backdrop.querySelector("#fkDunCancel").onclick = close;
    backdrop.querySelector("#fkDunSendBtn").onclick = async () => {
      if (!backdrop.querySelector("#fkDunApproveChk").checked) {
        backdrop.querySelector("#fkDunErr").textContent = "Bitte zuerst die Freigabe-Checkbox bestaetigen.";
        return;
      }
      await global.FKCloud.updatePaymentTransactionStatus(tx.id, {
        dunningLevel: nextLvl,
        reason: `Mahnstufe ${nextLvl} freigegeben: ${backdrop.querySelector("#fkDunText").value.trim().slice(0, 120)}`
      }, ctx && ctx.currentUser);
      close();
    };
  }

  function getDashboardStats() {
    const todayIso = new Date().toISOString().slice(0, 10);
    const monthPrefix = todayIso.slice(0, 7);
    const openTx = state.transactions.filter(t => ["offen", "fehlgeschlagen", "rueckgebucht"].includes(t.status));
    const dueToday = openTx.filter(t => String(t.dueDate || "") === todayIso);
    const failedTx = state.transactions.filter(t => ["fehlgeschlagen", "rueckgebucht"].includes(t.status));
    const monthPaid = state.transactions.filter(t => t.status === "bezahlt" && new Date(Number(t.updatedAt || t.createdAt || 0)).toISOString().slice(0, 7) === monthPrefix);
    const monthCash = state.cashEntries.filter(c => new Date(Number(c.createdAt || 0)).toISOString().slice(0, 7) === monthPrefix);
    const openSum = openTx.reduce((s, t) => s + Math.max(0, Number(t.amount || 0) - Number(t.paidAmount || 0)), 0);
    const monthIncome = monthPaid.reduce((s, t) => s + Number(t.paidAmount || t.amount || 0), 0) + monthCash.reduce((s, c) => s + Number(c.amount || 0), 0);
    const activeProviders = Object.values(state.providers || {}).filter(p => p && p.enabled).length;
    return {
      openCount: openTx.length,
      openSum,
      dueTodayCount: dueToday.length,
      failedCount: failedTx.length,
      monthIncome,
      activeProviders,
      source: state.txMeta.source,
      syncedAt: state.txMeta.syncedAt,
      error: state.txMeta.error || state.providersMeta.error || ""
    };
  }

  function renderPaymentsView(container, ctx, startTab) {
    if (!container) return;
    if (startTab) state.activeTab = startTab;
    if (state.activeTab === "buchungen") state.activeTab = "uebersicht";
    state.activeContainer = container;
    state.activeCtx = ctx || {};

    if (!hasAccess(ctx)) {
      container.innerHTML = `
        <div class="webseite-view um-view">
          <h2>Bezahlung &amp; Finanzen</h2>
          <div class="ac-err-banner" role="alert">
            Zugriff verweigert: Der Bezahl- und SEPA-Bereich ist ausschliesslich fuer berechtigte Admins mit aktiviertem <strong>Finanzen-Recht</strong> freigeschaltet.
          </div>
        </div>`;
      return;
    }

    startListeners();
    const txSyncLbl = `Quelle: ${state.txMeta.source} · Stand: ${formatBerlinDateTime(state.txMeta.syncedAt)}`;
    const provSyncLbl = `Quelle: ${state.providersMeta.source} · Stand: ${formatBerlinDateTime(state.providersMeta.syncedAt)}`;
    const bankSyncLbl = `Quelle: ${state.mandatesMeta.source} · Stand: ${formatBerlinDateTime(state.mandatesMeta.syncedAt)}`;
    const cashSyncLbl = `Quelle: ${state.cashMeta.source} · Stand: ${formatBerlinDateTime(state.cashMeta.syncedAt)}`;
    const auditSyncLbl = `Quelle: ${state.auditsMeta.source} · Stand: ${formatBerlinDateTime(state.auditsMeta.syncedAt)}`;

    const stats = getDashboardStats();
    const customers = Array.isArray(ctx && ctx.members) ? ctx.members : [];
    const studios = Array.isArray(ctx && ctx.studios) ? ctx.studios : [];
    const selectedProv = PAYMENT_PROVIDERS.find(p => p.id === state.selectedProviderId) || PAYMENT_PROVIDERS[0];
    const provCfg = state.providers[selectedProv.id] || {};
    const anyProviderConfigured = stats.activeProviders > 0;
    const q = state.filterSearch.trim().toLowerCase();

    const SUBTABS = [
      { id: "uebersicht", label: "Uebersicht" },
      { id: "anbieter", label: "Zahlungsanbieter einrichten" },
      { id: "vertraege", label: `Vertraege-Verwaltung (${customers.filter(c => c.isMember || c.contract).length})` },
      { id: "bankverbindungen", label: `Bankverbindungen (${state.mandates.length})` },
      { id: "sepa", label: "SEPA-Lastschriften" },
      { id: "rechnungen", label: `Rechnungen (${state.transactions.length})` },
      { id: "mahnwesen", label: `Offene Posten & Mahnwesen (${stats.openCount})` },
      { id: "kasse", label: `Kasse & manuelle Zahlungen (${state.cashEntries.length})` },
      { id: "berichte", label: "Berichte & Export" }
    ];

    let tabHtml = "";
    if (state.activeTab === "uebersicht") {
      tabHtml = `
        <div style="border:2px solid #dc2626;border-radius:14px;padding:16px 18px;margin-bottom:16px;background:rgba(220,38,38,0.06);display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
          <div>
            <div style="font-size:11.5px;font-weight:800;text-transform:uppercase;letter-spacing:.04em;color:#dc2626;">Schnellstart · Einrichtung</div>
            <h3 style="margin:2px 0 4px;font-size:18px;">Bezahlungstool einrichten</h3>
            <div style="font-size:13px;color:#374151;">
              ${anyProviderConfigured
                ? `<strong>${stats.activeProviders} Zahlungsanbieter</strong> konfiguriert — hier jederzeit pruefen, testen oder weitere Anbieter (Stripe empfohlen, PayPal, Mollie, Klarna, SumUp, Adyen, VR Payment, Sparkasse) sowie das eigene SEPA-/Rechnungssystem einrichten.`
                : `Noch kein externer Zahlungsanbieter verbunden (<strong>Einrichtung noetig</strong>). Empfehlung: <strong>Stripe</strong> fuer Karte &amp; SEPA — oder gleichwertig das eigene SEPA-/Rechnungssystem nutzen.`}
            </div>
          </div>
          <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkPayHeroSetupBtn" style="padding:11px 18px;font-size:14px;font-weight:800;">Bezahlungstool einrichten</button>
        </div>

        <div class="home-dash-kpi-grid" style="margin-bottom:14px;">
          <button type="button" class="home-dash-kpi" data-pay-tab="mahnwesen">
            <span class="home-dash-kpi-lbl">Offene Posten</span>
            <span class="home-dash-kpi-val" style="color:${stats.openCount > 0 ? "#dc2626" : "inherit"};">${esc(formatEuro(stats.openSum))}</span>
            <span class="home-dash-kpi-meta">${stats.openCount} offene Buchungen · Klick oeffnet Mahnwesen</span>
            <span class="home-dash-kpi-meta">${esc(txSyncLbl)}</span>
          </button>
          <button type="button" class="home-dash-kpi" data-pay-tab="sepa">
            <span class="home-dash-kpi-lbl">Heute faellig</span>
            <span class="home-dash-kpi-val">${stats.dueTodayCount}</span>
            <span class="home-dash-kpi-meta">Klick oeffnet SEPA-Lastschriften</span>
            <span class="home-dash-kpi-meta">${esc(txSyncLbl)}</span>
          </button>
          <button type="button" class="home-dash-kpi" data-pay-tab="sepa">
            <span class="home-dash-kpi-lbl">Fehlgeschlagen / Ruecklastschrift</span>
            <span class="home-dash-kpi-val" style="color:${stats.failedCount > 0 ? "#b91c1c" : "inherit"};">${stats.failedCount}</span>
            <span class="home-dash-kpi-meta">Klick oeffnet Ruecklastschriften</span>
            <span class="home-dash-kpi-meta">${esc(txSyncLbl)}</span>
          </button>
          <button type="button" class="home-dash-kpi" data-pay-tab="berichte">
            <span class="home-dash-kpi-lbl">Einnahmen aktueller Monat</span>
            <span class="home-dash-kpi-val" style="color:#15803d;">${esc(formatEuro(stats.monthIncome))}</span>
            <span class="home-dash-kpi-meta">Buchungen + Kasse · Klick oeffnet Berichte</span>
            <span class="home-dash-kpi-meta">${esc(txSyncLbl)}</span>
          </button>
        </div>

        <div class="home-dash-panel">
          <div class="home-dash-panel-head">
            <h3>Alle Bereiche in Bezahlung &amp; Finanzen</h3>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkPayAddBtn">+ Neue Buchung / Rechnung</button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;">
            ${SUBTABS.slice(1).map(st => `
              <button type="button" class="ac-vendor-btn" data-pay-tab="${esc(st.id)}" style="text-align:left;">
                <div style="font-weight:800;font-size:13px;">${esc(st.label)}</div>
                <div style="font-size:11.5px;color:#6b7280;margin-top:2px;">Bereich direkt oeffnen</div>
              </button>
            `).join("")}
          </div>
        </div>`;
    } else if (state.activeTab === "anbieter") {
      tabHtml = `
        <div style="font-size:12px;color:#4b5563;margin-bottom:10px;">${esc(provSyncLbl)}</div>
        ${state.providersMeta.error ? `<div class="ac-err-banner" role="alert">Listener-Fehler (payment_providers): ${esc(state.providersMeta.error)}</div>` : ""}
        <div class="home-dash-panel" style="margin-bottom:14px;border-left:4px solid #16a34a;">
          <div class="home-dash-panel-head">
            <h3>Eigenes System: SEPA-Lastschrift &amp; Rechnung (gleichwertig integriert)</h3>
            <span style="padding:3px 10px;border-radius:999px;font-size:11.5px;font-weight:700;background:#dcfce7;color:#15803d;">Sofort nutzbar</span>
          </div>
          <p style="font-size:12.5px;margin:0 0 8px;">Unabhaengig von externen Anbietern: Eigene SEPA-Mandate, pain.008 XML-Lastschriftlaeufe, Rechnungen mit Briefkopf aus Inhalte, Mahnwesen und DATEV-Export.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" data-pay-tab="bankverbindungen">Studio-Bankkonto &amp; Mandate</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" data-pay-tab="sepa">SEPA-Lastschriften</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" data-pay-tab="rechnungen">Rechnungen</button>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:8px;margin-bottom:14px;">
          ${PAYMENT_PROVIDERS.map(p => {
            const c = state.providers[p.id] || {};
            return `
              <button type="button" class="ac-vendor-btn${selectedProv.id === p.id ? " active" : ""}" data-pay-prov="${esc(p.id)}">
                <div style="font-weight:800;font-size:13px;">${esc(p.label)}</div>
                <div style="font-size:11px;color:${c.enabled ? "#15803d" : "#92400e"};margin-top:2px;">${c.enabled ? `Aktiv (${c.mode || "test"})` : "Einrichtung noetig"}</div>
              </button>`;
          }).join("")}
        </div>
        <div class="home-dash-panel">
          <div class="home-dash-panel-head">
            <h3>${esc(selectedProv.label)} – Einrichtungs-Tool</h3>
            <span style="padding:3px 10px;border-radius:999px;font-size:11.5px;font-weight:700;background:${provCfg.enabled ? "#dcfce7" : "#fef3c7"};color:${provCfg.enabled ? "#15803d" : "#92400e"};">${provCfg.enabled ? `Bereit (${provCfg.mode || "test"})` : "Bereit, Live-Verbindung braucht Einrichtung"}</span>
          </div>
          <p style="font-size:13px;margin:0 0 8px;"><strong>Wofuer geeignet:</strong> ${esc(selectedProv.suitability)}</p>
          <p style="font-size:12.5px;margin:0 0 10px;"><strong>Unterstuetzte Zahlungsarten:</strong> ${esc(selectedProv.methods)}</p>
          <div style="border:1px solid #d1d5db;border-radius:10px;padding:10px 12px;background:#f9fafb;margin-bottom:12px;">
            <strong style="display:block;margin-bottom:5px;">Schritt-fuer-Schritt-Anleitung (Deutsch)</strong>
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
            <div class="wb-field"><label>Public / Client ID (maskiert: ${esc(provCfg.publicKeyMasked || "—")})</label><input type="password" id="fkProvPub" autocomplete="new-password" placeholder="Leer lassen = unveraendert"></div>
            <div class="wb-field"><label>Secret / API-Key (maskiert: ${esc(provCfg.secretKeyMasked || "—")})</label><input type="password" id="fkProvSec" autocomplete="new-password" placeholder="Leer lassen = unveraendert"></div>
          </div>
          <div class="um-grid-3">
            <div class="wb-field"><label>Webhook-Secret (maskiert: ${esc(provCfg.webhookSecretMasked || "—")})</label><input type="password" id="fkProvWhSec" autocomplete="new-password" placeholder="Optionales Webhook-Geheimnis"></div>
            <div class="wb-field"><label>Webhook-Endpunkt-URL</label><input type="url" id="fkProvWhUrl" placeholder="https://deine-domain.de/api/webhooks/${esc(selectedProv.id)}" value="${esc(provCfg.webhookUrl || "")}"></div>
            <div class="wb-field"><label>${selectedProv.id === "datev" ? "Berater-/Mandantennr. & Erloeskonto" : "Glaeubiger-ID / Haendler-Hinweis"}</label><input type="text" id="fkProvNote" value="${esc(provCfg.accountNote || "")}" placeholder="${selectedProv.id === "datev" ? "z. B. 12345 / 67890 / SKR03 8400" : "Optional"}"></div>
          </div>
          <label class="wb-check-row" style="margin:6px 0;"><input type="checkbox" id="fkProvEnabled" ${provCfg.enabled ? "checked" : ""}> Anbieter aktivieren</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkProvSaveBtn">Konfiguration geschuetzt speichern</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkProvTestBtn">Verbindung testen</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkProvDisconnectBtn" style="color:#b91c1c;">Verbindung trennen</button>
          </div>
          <div id="fkProvFeedback" style="margin-top:8px;font-size:12.5px;color:${provCfg.lastError ? "#b91c1c" : "#374151"};">
            ${provCfg.lastCheckedAt ? `Letzte Pruefung: ${esc(formatBerlinDateTime(provCfg.lastCheckedAt))}` : "Noch nicht geprueft"}${provCfg.lastError ? " · " + esc(provCfg.lastError) : ""}
          </div>
        </div>`;
    } else if (state.activeTab === "vertraege") {
      const contractRows = customers.filter(c => {
        const st = String(c.contractStatus || (c.isMember ? "aktiv" : "gekuendigt")).toLowerCase();
        if (state.contractFilter !== "all" && st !== state.contractFilter) return false;
        if (!q) return true;
        return [c.firstName, c.lastName, c.view_username, c.username, c.favStudio, c.studio, c.contract, c.membershipTier].some(v => String(v || "").toLowerCase().includes(q));
      });
      tabHtml = `
        <div class="home-dash-panel">
          <div class="home-dash-panel-head">
            <div>
              <h3>Vertraege-Verwaltung (${contractRows.length})</h3>
              <div style="font-size:12px;color:#4b5563;">Quelle: Cloud (users) · Stand: ${esc(formatBerlinDateTime(Date.now()))} · Kein Kuendigungsrisiko-Alarm fuer inaktive zahlende Mitglieder.</div>
            </div>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkPayOpenBriefkopfBtn">Briefkopf (PDF) bearbeiten</button>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <input type="search" id="fkPaySearch" class="ext-filter-inp" placeholder="Kunde, Studio, Tarif suchen..." value="${esc(state.filterSearch)}" style="flex:1;min-width:200px;">
            <select id="fkPayContractFilter" class="ext-filter-sel">
              <option value="all" ${state.contractFilter === "all" ? "selected" : ""}>Alle Status</option>
              <option value="aktiv" ${state.contractFilter === "aktiv" ? "selected" : ""}>Aktiv</option>
              <option value="pausiert" ${state.contractFilter === "pausiert" ? "selected" : ""}>Pausiert</option>
              <option value="gekuendigt" ${state.contractFilter === "gekuendigt" ? "selected" : ""}>Gekuendigt</option>
            </select>
          </div>
          <div class="um-table-wrap">
            ${contractRows.length ? `
              <table class="data-table">
                <thead><tr><th>Kunde</th><th>Studio</th><th>Tarif &amp; Laufzeit</th><th>Kuendigungsfrist</th><th>Status</th><th>Aktionen</th></tr></thead>
                <tbody>
                  ${contractRows.slice(0, 100).map(c => {
                    const uid = c.uid || c.docId || "";
                    const fullName = [c.firstName, c.lastName].filter(Boolean).join(" ").trim() || c.view_username || c.username || uid;
                    const st = String(c.contractStatus || (c.isMember ? "aktiv" : "gekuendigt")).toLowerCase();
                    return `
                      <tr>
                        <td><strong>${esc(fullName)}</strong></td>
                        <td>${esc(c.favStudio || c.studio || "—")}</td>
                        <td>${esc(c.contract || c.membershipTier || "Standard")}<br><small>Seit: ${esc(c.memberSince || "—")}</small></td>
                        <td>${esc(c.noticePeriod || "1 Monat")}</td>
                        <td><span style="padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:${st === "aktiv" ? "#dcfce7" : (st === "pausiert" ? "#fef3c7" : "#f3f4f6")};color:${st === "aktiv" ? "#15803d" : (st === "pausiert" ? "#92400e" : "#374151")};">${esc(st)}</span></td>
                        <td style="white-space:nowrap;">
                          <button type="button" class="um-act-btn" data-contract-pdf="${esc(uid)}">Vertrags-PDF</button>
                          <button type="button" class="um-act-btn" data-contract-followup="${esc(uid)}">Wiedervorlage Frist</button>
                        </td>
                      </tr>`;
                  }).join("")}
                </tbody>
              </table>
            ` : `<div class="um-empty-state"><p>Keine Vertraege fuer den aktuellen Filter gefunden.</p></div>`}
          </div>
        </div>`;
    } else if (state.activeTab === "bankverbindungen") {
      const sb = state.studioBank || {};
      const filteredMandates = state.mandates.filter(m => !q || `${m.customerName} ${m.accountHolder} ${m.mandateRef} ${m.ibanLast4}`.toLowerCase().includes(q));
      tabHtml = `
        <div class="home-dash-panel" style="margin-bottom:14px;">
          <div class="home-dash-panel-head">
            <h3>Studio-Bankkonto (Lastschrift &amp; Auszahlungen · nur Finanzen-Recht)</h3>
            <span style="font-size:12px;color:#4b5563;">Quelle: ${esc(state.studioBankMeta.source)} · Stand: ${esc(formatBerlinDateTime(state.studioBankMeta.syncedAt))}</span>
          </div>
          <div class="um-grid-3">
            <div class="wb-field"><label>Kontoinhaber (Studio)</label><input type="text" id="fkSbHolder" value="${esc(sb.accountHolder || getBrandLegalName())}"></div>
            <div class="wb-field"><label>IBAN (maskiert: ${esc(sb.ibanMasked || "noch nicht hinterlegt")})</label><input type="password" id="fkSbIban" autocomplete="off" placeholder="Neue IBAN eingeben (leer = unveraendert)"></div>
            <div class="wb-field"><label>BIC</label><input type="text" id="fkSbBic" value="${esc(sb.bic || "")}" placeholder="z. B. GENODEF1..."></div>
          </div>
          <div class="um-grid-3" style="margin-top:8px;">
            <div class="wb-field"><label>Bankname</label><input type="text" id="fkSbBank" value="${esc(sb.bankName || "")}"></div>
            <div class="wb-field"><label>SEPA-Glaeubiger-ID</label><input type="text" id="fkSbCreditor" value="${esc(sb.creditorId || "")}" placeholder="DE98ZZZ09999999999"></div>
            <div class="wb-field"><label>Verwendungszweck-Praefix</label><input type="text" id="fkSbPrefix" value="${esc(sb.purposePrefix || "Mitgliedsbeitrag")}"></div>
          </div>
          <div style="margin-top:10px;display:flex;gap:8px;align-items:center;">
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkSbSaveBtn">Studio-Bankkonto geschuetzt speichern</button>
            <span id="fkSbFeedback" style="font-size:12px;color:#15803d;"></span>
          </div>
        </div>

        <div class="home-dash-panel">
          <div class="home-dash-panel-head">
            <h3>Kunden-Bankverbindungen &amp; SEPA-Mandate (${filteredMandates.length})</h3>
            <span style="font-size:12px;color:#4b5563;">${esc(bankSyncLbl)}</span>
          </div>
          <input type="search" id="fkPaySearch" class="ext-filter-inp" placeholder="Kunde, Kontoinhaber, Mandatsreferenz..." value="${esc(state.filterSearch)}" style="margin-bottom:10px;max-width:360px;">
          ${state.mandatesMeta.error ? `<div class="ac-err-banner" role="alert">Listener-Fehler (payment_sepa_mandates): ${esc(state.mandatesMeta.error)}</div>` : ""}
          <div class="um-table-wrap">
            ${filteredMandates.length ? `
              <table class="data-table">
                <thead><tr><th>Kunde / Kontoinhaber</th><th>IBAN (geschuetzt/maskiert)</th><th>Mandatsreferenz</th><th>Glaeubiger-ID</th><th>Mandatsdatum</th><th>Status</th></tr></thead>
                <tbody>
                  ${filteredMandates.map(m => `
                    <tr>
                      <td><strong>${esc(m.customerName)}</strong><br><small>${esc(m.accountHolder || "—")}</small></td>
                      <td style="font-family:monospace;">${esc(m.ibanMasked || "—")}</td>
                      <td>${esc(m.mandateRef || "—")}</td>
                      <td>${esc(m.creditorId || sb.creditorId || "—")}</td>
                      <td>${esc(m.mandateDate || "—")}</td>
                      <td><span style="padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;background:${m.status === "aktiv" ? "#dcfce7" : "#fee2e2"};color:${m.status === "aktiv" ? "#15803d" : "#b91c1c"};">${esc(m.status)}</span></td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            ` : `<div class="um-empty-state"><p>Noch keine SEPA-Mandate gespeichert. Pflege erfolgt direkt im Kunden-Tab „Vertrag &amp; SEPA“.</p></div>`}
          </div>
        </div>`;
    } else if (state.activeTab === "sepa") {
      const sepaTx = state.transactions.filter(t => String(t.paymentMethod || "").toLowerCase() === "sepa" && (!q || `${t.customerName} ${t.invoiceNumber} ${t.purpose}`.toLowerCase().includes(q)));
      const returns = sepaTx.filter(t => t.status === "rueckgebucht" || t.status === "fehlgeschlagen");
      tabHtml = `
        <div class="home-dash-panel">
          <div class="home-dash-panel-head">
            <div>
              <h3>SEPA-Lastschriften (${sepaTx.length} · Ruecklastschriften: ${returns.length})</h3>
              <div style="font-size:12px;color:#4b5563;">${esc(txSyncLbl)}</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkPaySepaXmlBtn">Lastschrift-Lauf erstellen (pain.008 XML)</button>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkPayAddBtn">+ Neue SEPA-Lastschrift</button>
            </div>
          </div>
          <input type="search" id="fkPaySearch" class="ext-filter-inp" placeholder="Kunde, Mandat, Zweck suchen..." value="${esc(state.filterSearch)}" style="margin-bottom:10px;max-width:340px;">
          <div class="um-table-wrap">
            ${sepaTx.length ? `
              <table class="data-table">
                <thead><tr><th>Rechnung</th><th>Kunde</th><th>Betrag</th><th>Faelligkeit</th><th>Status / Grund</th><th>Aktionen</th></tr></thead>
                <tbody>
                  ${sepaTx.map(t => `
                    <tr>
                      <td><strong>${esc(t.invoiceNumber || t.id)}</strong></td>
                      <td>${esc(t.customerName)}</td>
                      <td><strong>${esc(formatEuro(t.amount))}</strong></td>
                      <td>${esc(t.dueDate || "—")}</td>
                      <td><strong>${esc(t.status)}</strong>${t.statusReason ? `<br><small>${esc(t.statusReason)}</small>` : ""}</td>
                      <td style="white-space:nowrap;">
                        ${t.status !== "bezahlt" ? `<button type="button" class="um-act-btn is-ok" data-pay-set="${esc(t.id)}" data-pay-st="bezahlt">Eingezogen</button>` : ""}
                        ${t.status === "rueckgebucht" || t.status === "fehlgeschlagen" ? `<button type="button" class="um-act-btn" data-pay-set="${esc(t.id)}" data-pay-st="offen">Erneut versuchen</button>` : `<button type="button" class="um-act-btn is-danger" data-pay-set="${esc(t.id)}" data-pay-st="rueckgebucht">Ruecklastschrift</button>`}
                      </td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            ` : `<div class="um-empty-state"><p>Noch keine SEPA-Lastschriften vorhanden.</p></div>`}
          </div>
        </div>`;
    } else if (state.activeTab === "rechnungen") {
      const invRows = state.transactions.filter(t => {
        if (state.filterStatus !== "all" && t.status !== state.filterStatus) return false;
        if (!q) return true;
        return `${t.invoiceNumber} ${t.customerName} ${t.purpose}`.toLowerCase().includes(q);
      });
      tabHtml = `
        <div class="home-dash-panel">
          <div class="home-dash-panel-head">
            <div>
              <h3>Rechnungen &amp; Gutschriften (${invRows.length})</h3>
              <div style="font-size:12px;color:#4b5563;">Briefkopf aus Inhalte + Langname (${esc(getBrandLegalName())}) · ${esc(txSyncLbl)}</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkPayOpenBriefkopfBtn">Briefkopf (PDF)</button>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkPayAddBtn">+ Rechnung / Gutschrift erstellen</button>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <input type="search" id="fkPaySearch" class="ext-filter-inp" placeholder="Rechnungsnr., Kunde, Zweck..." value="${esc(state.filterSearch)}" style="flex:1;min-width:200px;">
            <select id="fkPayFilterSt" class="ext-filter-sel">
              <option value="all" ${state.filterStatus === "all" ? "selected" : ""}>Alle Status</option>
              <option value="offen" ${state.filterStatus === "offen" ? "selected" : ""}>Offen</option>
              <option value="bezahlt" ${state.filterStatus === "bezahlt" ? "selected" : ""}>Bezahlt</option>
              <option value="storniert" ${state.filterStatus === "storniert" ? "selected" : ""}>Storniert</option>
              <option value="erstattet" ${state.filterStatus === "erstattet" ? "selected" : ""}>Gutschrift / Erstattet</option>
            </select>
          </div>
          <div class="um-table-wrap">
            ${invRows.length ? `
              <table class="data-table">
                <thead><tr><th>Rechnungsnr.</th><th>Kunde &amp; Zweck</th><th>Zahlungsziel</th><th>Betrag &amp; Status</th><th>Aktionen</th></tr></thead>
                <tbody>
                  ${invRows.map(t => `
                    <tr>
                      <td><strong>${esc(t.invoiceNumber || t.id)}</strong><br><small>${esc(formatBerlinDateTime(t.createdAt))}</small></td>
                      <td><strong>${esc(t.customerName)}</strong><br><small>${esc(t.purpose || "Mitgliedsbeitrag")}</small></td>
                      <td>${esc(t.dueDate || "—")}</td>
                      <td><strong>${esc(formatEuro(t.amount))}</strong> · ${esc(t.status)}</td>
                      <td style="white-space:nowrap;">
                        <button type="button" class="um-act-btn" data-pay-pdf="${esc(t.id)}">PDF</button>
                        ${t.status !== "bezahlt" ? `<button type="button" class="um-act-btn is-ok" data-pay-set="${esc(t.id)}" data-pay-st="bezahlt">Bezahlt</button>` : ""}
                        ${t.status !== "storniert" ? `<button type="button" class="um-act-btn" data-pay-set="${esc(t.id)}" data-pay-st="storniert">Stornieren</button>` : ""}
                        ${t.status === "bezahlt" ? `<button type="button" class="um-act-btn" data-pay-set="${esc(t.id)}" data-pay-st="erstattet">Gutschrift</button>` : ""}
                      </td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            ` : `<div class="um-empty-state"><p>Noch keine Rechnungen vorhanden.</p></div>`}
          </div>
        </div>`;
    } else if (state.activeTab === "mahnwesen") {
      const openRows = state.transactions.filter(t => ["offen", "fehlgeschlagen", "rueckgebucht"].includes(t.status) && (!q || `${t.customerName} ${t.invoiceNumber} ${t.purpose}`.toLowerCase().includes(q)));
      tabHtml = `
        <div class="home-dash-panel">
          <div class="home-dash-panel-head">
            <div>
              <h3>Offene Posten &amp; Mahnwesen (${openRows.length} · Gesamt: ${esc(formatEuro(stats.openSum))})</h3>
              <div style="font-size:12px;color:#4b5563;">${esc(txSyncLbl)} · Offene Zahlungen erzeugen rote Warnung im rechten Menue.</div>
            </div>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkPayAddBtn">+ Offenen Posten / Rate erfassen</button>
          </div>
          <input type="search" id="fkPaySearch" class="ext-filter-inp" placeholder="Kunde, Rechnungsnr. suchen..." value="${esc(state.filterSearch)}" style="margin-bottom:10px;max-width:340px;">
          <div class="um-table-wrap">
            ${openRows.length ? `
              <table class="data-table">
                <thead><tr><th>Kunde &amp; Rechnung</th><th>Offener Betrag</th><th>Alter (Tage)</th><th>Mahnstufe</th><th>Aktionen</th></tr></thead>
                <tbody>
                  ${openRows.map(t => {
                    const rest = Math.max(0, Number(t.amount || 0) - Number(t.paidAmount || 0));
                    const ageDays = Math.max(0, Math.floor((Date.now() - Number(t.createdAt || Date.now())) / 86400000));
                    return `
                      <tr>
                        <td><strong>${esc(t.customerName)}</strong><br><small>${esc(t.invoiceNumber || t.id)} · ${esc(t.purpose || "")}</small></td>
                        <td style="color:#b91c1c;font-weight:800;">${esc(formatEuro(rest))}${t.installmentInfo ? `<br><small>${esc(t.installmentInfo)}</small>` : ""}</td>
                        <td>${ageDays} Tage</td>
                        <td>Stufe <strong>${Number(t.dunningLevel || 0)}</strong></td>
                        <td style="white-space:nowrap;">
                          <button type="button" class="um-act-btn" data-pay-dunning-modal="${esc(t.id)}">Mahnen (Freigabe)</button>
                          <button type="button" class="um-act-btn is-ok" data-pay-set="${esc(t.id)}" data-pay-st="bezahlt">Bezahlt</button>
                          <button type="button" class="um-act-btn" data-pay-set="${esc(t.id)}" data-pay-st="erstattet">Erstattung</button>
                        </td>
                      </tr>`;
                  }).join("")}
                </tbody>
              </table>
            ` : `<div class="um-empty-state"><p>Keine offenen Posten vorhanden.</p></div>`}
          </div>
        </div>`;
    } else if (state.activeTab === "kasse") {
      const todayIso = new Date().toISOString().slice(0, 10);
      const todayEntries = state.cashEntries.filter(c => new Date(Number(c.createdAt || 0)).toISOString().slice(0, 10) === todayIso);
      const todaySum = todayEntries.reduce((s, c) => s + Number(c.amount || 0), 0);
      const filteredCash = state.cashEntries.filter(c => (state.cashFilter === "all" || c.type === state.cashFilter) && (!q || `${c.customerName} ${c.purpose} ${c.receiptNo}`.toLowerCase().includes(q)));
      tabHtml = `
        <div class="home-dash-panel" style="margin-bottom:14px;">
          <div class="home-dash-panel-head">
            <h3>Kasse &amp; manuelle Zahlung buchen (Bar, EC, Gutschein)</h3>
            <span style="font-size:12px;color:#15803d;font-weight:700;">Tagesabschluss heute (${todayIso}): ${esc(formatEuro(todaySum))} (${todayEntries.length} Belege)</span>
          </div>
          <div class="um-grid-3">
            <div class="wb-field">
              <label>Zahlungsart</label>
              <select id="fkCashType"><option value="bar">Bar</option><option value="ec">EC-Terminal</option><option value="gutschein">Gutschein</option></select>
            </div>
            <div class="wb-field"><label>Kunde / Name</label><input type="text" id="fkCashCust" placeholder="z. B. Max Mustermann / Laufkunde"></div>
            <div class="wb-field"><label>Betrag (EUR)</label><input type="number" id="fkCashAmount" step="0.01" min="0" placeholder="29.90"></div>
          </div>
          <div class="um-grid-3" style="margin-top:8px;">
            <div class="wb-field"><label>Zweck</label><input type="text" id="fkCashPurpose" placeholder="z. B. Tageskarte / Getraenke / Beitrag"></div>
            <div class="wb-field">
              <label>Studio</label>
              <select id="fkCashStudio"><option value="">Allgemein</option>${studios.map(st => `<option value="${esc(st)}">${esc(st)}</option>`).join("")}</select>
            </div>
            <div class="wb-field" style="display:flex;align-items:flex-end;"><button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkCashSaveBtn" style="width:100%;">Buchung erfassen &amp; Quittung anlegen</button></div>
          </div>
        </div>

        <div class="home-dash-panel">
          <div class="home-dash-panel-head">
            <h3>Kassenbuchungen (${filteredCash.length})</h3>
            <span style="font-size:12px;color:#4b5563;">${esc(cashSyncLbl)}</span>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <input type="search" id="fkPaySearch" class="ext-filter-inp" placeholder="Quittungsnr., Kunde, Zweck..." value="${esc(state.filterSearch)}" style="flex:1;min-width:200px;">
            <select id="fkCashFilterSel" class="ext-filter-sel">
              <option value="all" ${state.cashFilter === "all" ? "selected" : ""}>Alle Arten</option>
              <option value="bar" ${state.cashFilter === "bar" ? "selected" : ""}>Bar</option>
              <option value="ec" ${state.cashFilter === "ec" ? "selected" : ""}>EC</option>
              <option value="gutschein" ${state.cashFilter === "gutschein" ? "selected" : ""}>Gutschein</option>
            </select>
          </div>
          <div class="um-table-wrap">
            ${filteredCash.length ? `
              <table class="data-table">
                <thead><tr><th>Quittung &amp; Zeit</th><th>Kunde &amp; Studio</th><th>Art</th><th>Zweck</th><th>Betrag</th><th>Beleg</th></tr></thead>
                <tbody>
                  ${filteredCash.map(c => `
                    <tr>
                      <td><strong>${esc(c.receiptNo || c.id)}</strong><br><small>${esc(formatBerlinDateTime(c.createdAt))}</small></td>
                      <td>${esc(c.customerName || "Laufkunde")}<br><small>${esc(c.studio || "—")}</small></td>
                      <td>${esc(String(c.type || "bar").toUpperCase())}</td>
                      <td>${esc(c.purpose || "—")}</td>
                      <td><strong>${esc(formatEuro(c.amount))}</strong></td>
                      <td><button type="button" class="um-act-btn" data-cash-receipt="${esc(c.id)}">Quittung PDF</button></td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            ` : `<div class="um-empty-state"><p>Noch keine Kassenbuchungen vorhanden.</p></div>`}
          </div>
        </div>`;
    } else {
      // Berichte & Export (Monat/Jahr, Zahlungsarten, Anbieter, DATEV, CSV, Audit-Log)
      const now = new Date();
      const prefix = state.reportPeriod === "jahr" ? String(now.getFullYear()) : now.toISOString().slice(0, 7);
      const periodTx = state.transactions.filter(t => new Date(Number(t.createdAt || 0)).toISOString().startsWith(prefix));
      const periodCash = state.cashEntries.filter(c => new Date(Number(c.createdAt || 0)).toISOString().startsWith(prefix));
      const sumPaid = periodTx.filter(t => t.status === "bezahlt").reduce((s, t) => s + Number(t.paidAmount || t.amount || 0), 0);
      const sumCash = periodCash.reduce((s, c) => s + Number(c.amount || 0), 0);
      const byMethod = {};
      periodTx.forEach(t => { const k = t.paymentMethod || "sonstige"; byMethod[k] = (byMethod[k] || 0) + Number(t.amount || 0); });
      periodCash.forEach(c => { const k = "kasse_" + (c.type || "bar"); byMethod[k] = (byMethod[k] || 0) + Number(c.amount || 0); });

      tabHtml = `
        <div class="home-dash-panel" style="margin-bottom:14px;">
          <div class="home-dash-panel-head">
            <div>
              <h3>Historischer Finanzbericht (${state.reportPeriod === "jahr" ? "Jahr " + prefix : "Monat " + prefix})</h3>
              <div style="font-size:12px;color:#4b5563;">Historischer Zeitraum-Bericht (kein Live-Zaehler) · Quelle: ${esc(state.txMeta.source)} + ${esc(state.cashMeta.source)} · Erstellt: ${esc(formatBerlinDateTime(Date.now()))}</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <select id="fkReportPeriodSel" class="ext-filter-sel">
                <option value="monat" ${state.reportPeriod === "monat" ? "selected" : ""}>Aktueller Monat</option>
                <option value="jahr" ${state.reportPeriod === "jahr" ? "selected" : ""}>Aktuelles Jahr</option>
              </select>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkPayDatevBtn">DATEV-Export (CSV)</button>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkPayTaxCsvBtn">Steuerberater-CSV</button>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:12px;">
            <div class="dash-card"><div class="user-info-label">Bezahlte Rechnungen/SEPA</div><div class="dash-value">${esc(formatEuro(sumPaid))}</div><div style="font-size:11px;color:#6b7280;">${periodTx.length} Buchungen im Zeitraum</div></div>
            <div class="dash-card"><div class="user-info-label">Kasse (Bar/EC/Gutschein)</div><div class="dash-value">${esc(formatEuro(sumCash))}</div><div style="font-size:11px;color:#6b7280;">${periodCash.length} Kassenbelege im Zeitraum</div></div>
            <div class="dash-card"><div class="user-info-label">Gesamt im Zeitraum</div><div class="dash-value" style="color:#15803d;">${esc(formatEuro(sumPaid + sumCash))}</div><div style="font-size:11px;color:#6b7280;">Stand: ${esc(formatBerlinDateTime(Date.now()))}</div></div>
          </div>
          <div style="font-size:12.5px;"><strong>Aufschluesselung nach Zahlungsart:</strong> ${Object.keys(byMethod).length ? Object.entries(byMethod).map(([k, v]) => `${esc(k.toUpperCase())}: <strong>${esc(formatEuro(v))}</strong>`).join(" · ") : "Noch keine Buchungen im Zeitraum."}</div>
        </div>

        <div class="home-dash-panel">
          <div class="home-dash-panel-head">
            <h3>Finanzen-Audit-Log (${state.audits.length})</h3>
            <span style="font-size:12px;color:#4b5563;">${esc(auditSyncLbl)}</span>
          </div>
          ${state.auditsMeta.error ? `<div class="ac-err-banner" role="alert">Listener-Fehler (payment_audit_log): ${esc(state.auditsMeta.error)}</div>` : ""}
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
            ` : `<div class="um-empty-state"><p>Noch keine Eintraege im Finanzen-Audit-Log.</p></div>`}
          </div>
        </div>`;
    }

    container.innerHTML = `
      <div class="webseite-view um-view">
        <div class="ac-hero-head">
          <div>
            <h2>Bezahlung &amp; Finanzen</h2>
            <p class="webseite-subtitle">Cloudbasierte Zahlungsverwaltung (nur Finanzen-Recht). Keine rohen Kartennummern oder CVV. Offene Posten: <strong>${esc(formatEuro(stats.openSum))}</strong> · ${esc(txSyncLbl)}</p>
          </div>
        </div>

        <div class="um-filter-pills" style="margin-bottom:12px;flex-wrap:wrap;">
          ${SUBTABS.map(t => `<button type="button" class="um-filter-pill${state.activeTab === t.id ? " active" : ""}" data-pay-tab="${esc(t.id)}">${esc(t.label)}</button>`).join("")}
        </div>

        ${tabHtml}
      </div>`;

    container.querySelectorAll("[data-pay-tab]").forEach(btn => {
      btn.onclick = () => {
        state.activeTab = btn.getAttribute("data-pay-tab") || "uebersicht";
        renderPaymentsView(container, ctx, state.activeTab);
      };
    });
    container.querySelector("#fkPayHeroSetupBtn")?.addEventListener("click", () => renderPaymentsView(container, ctx, "anbieter"));
    container.querySelector("#fkPayFilterSt")?.addEventListener("change", ev => { state.filterStatus = ev.target.value; renderPaymentsView(container, ctx, state.activeTab); });
    container.querySelector("#fkPayContractFilter")?.addEventListener("change", ev => { state.contractFilter = ev.target.value; renderPaymentsView(container, ctx, state.activeTab); });
    container.querySelector("#fkCashFilterSel")?.addEventListener("change", ev => { state.cashFilter = ev.target.value; renderPaymentsView(container, ctx, state.activeTab); });
    container.querySelector("#fkReportPeriodSel")?.addEventListener("change", ev => { state.reportPeriod = ev.target.value; renderPaymentsView(container, ctx, state.activeTab); });
    container.querySelector("#fkPaySearch")?.addEventListener("input", ev => { state.filterSearch = ev.target.value; renderPaymentsView(container, ctx, state.activeTab); });
    container.querySelector("#fkPayAddBtn")?.addEventListener("click", () => openNewPaymentModal(ctx));
    container.querySelector("#fkPayDatevBtn")?.addEventListener("click", () => triggerDownload(`fitnesskind_datev_${new Date().toISOString().slice(0, 10)}.csv`, exportDatevCsv(state.transactions), "text/csv;charset=utf-8;"));
    container.querySelector("#fkPayTaxCsvBtn")?.addEventListener("click", () => {
      const header = "Zeitpunkt;Typ;Kunde;Zweck;Betrag_EUR;Status\n";
      const rows = state.transactions.map(t => `"${formatBerlinDateTime(t.createdAt)}";"${t.paymentMethod || ""}";"${t.customerName || ""}";"${t.purpose || ""}";"${Number(t.amount || 0).toFixed(2)}";"${t.status || ""}"`).join("\n");
      triggerDownload(`fitnesskind_steuerberater_${new Date().toISOString().slice(0, 10)}.csv`, header + rows, "text/csv;charset=utf-8;");
    });
    container.querySelector("#fkPaySepaXmlBtn")?.addEventListener("click", () => triggerDownload(`fitnesskind_sepa_pain008_${new Date().toISOString().slice(0, 10)}.xml`, exportSepaPain008Xml(state.transactions), "application/xml;charset=utf-8;"));
    container.querySelector("#fkPayOpenBriefkopfBtn")?.addEventListener("click", () => { if (typeof global.selectPlatform === "function") global.selectPlatform("inhalte", "inhalte-briefkopf"); });

    container.querySelectorAll("[data-pay-set]").forEach(btn => {
      btn.onclick = async () => {
        const id = btn.getAttribute("data-pay-set");
        const st = btn.getAttribute("data-pay-st");
        await global.FKCloud.updatePaymentTransactionStatus(id, { status: st, reason: `Statuswechsel auf ${st}` }, ctx && ctx.currentUser);
      };
    });
    container.querySelectorAll("[data-pay-dunning-modal]").forEach(btn => {
      btn.onclick = () => {
        const tx = state.transactions.find(x => x.id === btn.getAttribute("data-pay-dunning-modal"));
        if (tx) openDunningApprovalModal(tx, ctx);
      };
    });
    container.querySelectorAll("[data-pay-pdf]").forEach(btn => {
      btn.onclick = () => {
        const tx = state.transactions.find(x => x.id === btn.getAttribute("data-pay-pdf"));
        if (tx) openInvoicePdfPrint(tx);
      };
    });
    container.querySelectorAll("[data-contract-pdf]").forEach(btn => {
      btn.onclick = () => {
        const uid = btn.getAttribute("data-contract-pdf");
        const m = customers.find(c => (c.uid || c.docId) === uid);
        if (m) openContractPdfPrint(m);
      };
    });
    container.querySelectorAll("[data-contract-followup]").forEach(btn => {
      btn.onclick = async () => {
        const uid = btn.getAttribute("data-contract-followup");
        const m = customers.find(c => (c.uid || c.docId) === uid);
        if (!m || !global.FKCloud || typeof global.FKCloud.saveFollowUp !== "function") return;
        const fullName = [m.firstName, m.lastName].filter(Boolean).join(" ").trim() || m.view_username || m.username || uid;
        await global.FKCloud.saveFollowUp({
          title: `Vertragsfrist pruefen: ${fullName}`,
          note: `Tarif: ${m.contract || m.membershipTier || "Standard"} · Kuendigungsfrist pruefen.`,
          dueAt: Date.now() + 7 * 86400000,
          customerUid: uid,
          customerName: fullName,
          status: "open"
        });
        btn.textContent = "Wiedervorlage erstellt";
      };
    });

    container.querySelector("#fkSbSaveBtn")?.addEventListener("click", async () => {
      const fb = container.querySelector("#fkSbFeedback");
      try {
        await global.FKCloud.saveStudioBankAccount({
          accountHolder: container.querySelector("#fkSbHolder")?.value.trim(),
          iban: container.querySelector("#fkSbIban")?.value.trim(),
          bic: container.querySelector("#fkSbBic")?.value.trim(),
          bankName: container.querySelector("#fkSbBank")?.value.trim(),
          creditorId: container.querySelector("#fkSbCreditor")?.value.trim(),
          purposePrefix: container.querySelector("#fkSbPrefix")?.value.trim()
        }, ctx && ctx.currentUser);
        if (fb) fb.textContent = "Studio-Bankkonto geschuetzt gespeichert und protokolliert.";
      } catch (err) {
        if (fb) { fb.style.color = "#b91c1c"; fb.textContent = String((err && err.message) || err); }
      }
    });

    container.querySelector("#fkCashSaveBtn")?.addEventListener("click", async () => {
      const amount = Number(container.querySelector("#fkCashAmount")?.value || 0);
      if (!amount || amount <= 0) return;
      await global.FKCloud.recordCashEntry({
        type: container.querySelector("#fkCashType")?.value || "bar",
        customerName: container.querySelector("#fkCashCust")?.value.trim() || "Laufkunde",
        studio: container.querySelector("#fkCashStudio")?.value || "",
        purpose: container.querySelector("#fkCashPurpose")?.value.trim() || "Kassenzahlung",
        amount
      }, ctx && ctx.currentUser);
    });
    container.querySelectorAll("[data-cash-receipt]").forEach(btn => {
      btn.onclick = () => {
        const entry = state.cashEntries.find(x => x.id === btn.getAttribute("data-cash-receipt"));
        if (entry) openReceiptPdfPrint(entry);
      };
    });

    container.querySelectorAll("[data-pay-prov]").forEach(btn => {
      btn.onclick = () => {
        state.selectedProviderId = btn.getAttribute("data-pay-prov") || "stripe";
        renderPaymentsView(container, ctx, "anbieter");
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
          status: "bereit_live_einrichtung_noetig",
          lastError: ""
        }, ctx && ctx.currentUser);
        if (fb) fb.textContent = `${selectedProv.label} geschuetzt gespeichert (Schluessel maskiert) und im Finanzen-Audit-Log protokolliert.`;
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
            ? "Konfiguration vorhanden – Status ehrlich 'bereit, Live-Verbindung braucht Einrichtung' (Browser fuehrt aus Sicherheitsgruenden keine direkten Secret-Key-Calls aus)."
            : "Kein API-Schluessel hinterlegt – Status bleibt ehrlich OFFLINE (Einrichtung erforderlich).");
      await global.FKCloud.savePaymentProviderConfig(selectedProv.id, Object.assign({}, provCfg, {
        label: selectedProv.label,
        status: isDatev ? "bereit" : (hasKey ? "bereit_live_einrichtung_noetig" : "nicht_verbunden"),
        lastCheckedAt: Date.now(),
        lastError: isDatev ? "" : msg
      }), ctx && ctx.currentUser).catch(() => {});
      if (fb) fb.textContent = msg;
    });

    container.querySelector("#fkProvDisconnectBtn")?.addEventListener("click", async () => {
      await global.FKCloud.disconnectPaymentProvider(selectedProv.id, ctx && ctx.currentUser);
    });
  }

  global.FKPayments = {
    PAYMENT_PROVIDERS,
    startListeners,
    stopListeners,
    renderPaymentsView,
    getDashboardStats,
    exportDatevCsv,
    exportSepaPain008Xml,
    openInvoicePdfPrint
  };
})(window);
