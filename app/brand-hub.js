/**
 * FitnessKind "Mein Fitnessstudio" v2.0 (FKBrandHub)
 * - Eigener Reiter direkt ueber "Anwendungen" in der rechten Leiste (Browser & Windows Studio Manager).
 * - Eine Quelle der Wahrheit: admin_config/brand_profile + admin_config/legal_texts + brand_audit_log.
 * - Idiotensicher: klare Feldnamen, Pflicht/Optional, Platzhalter-Beispiele, 1-Satz-Hilfe je Feld,
 *   "Fehlt noch"-Checkliste mit Direkt-Sprung, Inline-Fehler auf Deutsch, Ungespeichert-Warnung.
 * - Adresse immer getrennt (street, houseNumber, zipCode, city) + abgeleitete Anzeige-Adresse + Migration alter einzeiliger Werte.
 * - Hauptbild-URL (primaryMediaUrl) durchgaengig + Galerie "Ersetzen" mit Storage-Aufraeumen.
 * - Webseite/Impressum-Erkennung: ausschliesslich als erkennbarer Vorschlag direkt am leeren Feld
 *   (Uebernehmen / Verwerfen), niemals selbst gesetzt, Feld gefuellt = Vorschlag weg, Passungspruefung.
 * - Rechtstexte (Datenschutz, AGB, Impressum, Widerruf, Hausordnung, Teilnahmebedingungen, Preisliste)
 *   live in Cloud, kein Hardcoding mehr, Fehlendes sichtbar markiert.
 * - 0 UI-Emojis, alle Zahlen/Staende Europe/Berlin, feste scrollbare Popups.
 */
(function (global) {
  "use strict";

  const LEGAL_FORMS = [
    { value: "", label: "Keine / nicht angegeben" },
    { value: "UG (haftungsbeschränkt)", label: "UG (haftungsbeschränkt)" },
    { value: "GmbH", label: "GmbH" },
    { value: "AG", label: "AG" },
    { value: "e.K.", label: "e.K." },
    { value: "GbR", label: "GbR" },
    { value: "GmbH & Co. KG", label: "GmbH & Co. KG" },
    { value: "Einzelunternehmen", label: "Einzelunternehmen" },
    { value: "sonstige", label: "Sonstige (frei ergänzen)" }
  ];

  const LEGAL_TEXT_DEFS = [
    {
      key: "datenschutz",
      title: "Datenschutzerklärung",
      required: true,
      help: "Erklärt Mitgliedern, wie ihre Daten verarbeitet werden. Erscheint in App, WebApp, Registrierung und Vertragsabschluss."
    },
    {
      key: "agb",
      title: "Allgemeine Geschäftsbedingungen (AGB)",
      required: true,
      help: "Vertragsbedingungen für Mitgliedschaften. Erscheint bei Registrierung, Vertragsabschluss und in Hilfe/Rechtliches."
    },
    {
      key: "impressum",
      title: "Impressum",
      required: true,
      help: "Gesetzliche Anbieterkennzeichnung (Unternehmen, Anschrift, Vertretung, Kontakt). Erscheint in App, WebApp und Webseite."
    },
    {
      key: "widerruf",
      title: "Widerrufsbelehrung",
      required: false,
      help: "Pflicht bei Online-Verträgen (14-Tage-Widerrufsrecht). Erscheint bei Vertragsabschluss und unter Rechtliches."
    },
    {
      key: "hausordnung",
      title: "Hausordnung",
      required: false,
      help: "Regeln für das Training im Studio (Handtuch, Schuhe, Rücklegen). Erscheint bei Vertragsabschluss und unter Rechtliches."
    },
    {
      key: "teilnahmebedingungen",
      title: "Teilnahmebedingungen",
      required: false,
      help: "Optional für Kurse, Aktionen oder Challenges. Erscheint im Bereich Rechtliches."
    },
    {
      key: "preisliste_hinweise",
      title: "Preisliste & Vertragshinweise",
      required: false,
      help: "Optional für Tarifhinweise, Laufzeiten und Zusatzgebühren. Erscheint unter Rechtliches."
    }
  ];

  const DISMISSED_LS_KEY = "fk_brand_dismissed_suggestions_v2";

  const state = {
    profile: {
      companyName: "",
      legalForm: "",
      legalFormCustom: "",
      fullLegalName: "",
      shortName: "FitnessKind",
      street: "",
      houseNumber: "",
      zipCode: "",
      city: "",
      address: "",
      phone: "",
      email: "",
      website: "",
      managingDirector: "",
      commercialRegister: "",
      vatId: "",
      openingHours: "",
      socialInstagram: "",
      socialTiktok: "",
      socialFacebook: "",
      socialYoutube: "",
      syncToBriefkopf: true,
      mediaItems: [],
      primaryMediaId: "",
      primaryMediaUrl: "",
      primaryMediaType: ""
    },
    legacyAddressHint: "",
    legalTexts: {},
    legalMeta: { source: "Cloud (admin_config/legal_texts)", syncedAt: 0, error: "" },
    meta: { source: "Cloud (admin_config/brand_profile)", syncedAt: 0, error: "" },
    audits: [],
    auditsMeta: { source: "Cloud (brand_audit_log)", syncedAt: 0, error: "" },
    detectedWebsite: { url: "", source: "", foundAt: 0 },
    cloudWebseiteConfig: { websiteDomainUrl: "", updatedAt: 0 },
    imprintScan: {
      status: "idle", // idle | loading | ok | mismatch | error
      domain: "",
      sourceUrl: "",
      checkedAt: 0,
      message: "",
      suggestions: {} // fieldKey -> { value, label }
    },
    dismissed: loadDismissed(),
    dirtyBrand: false,
    dirtyLegal: false,
    lastSavedBrandAt: 0,
    lastSavedLegalAt: 0,
    unsubs: [],
    activeContainer: null,
    activeCtx: null
  };

  function loadDismissed() {
    try {
      const raw = JSON.parse(localStorage.getItem(DISMISSED_LS_KEY) || "{}");
      return raw && typeof raw === "object" ? raw : {};
    } catch (_) { return {}; }
  }
  function saveDismissed() {
    try { localStorage.setItem(DISMISSED_LS_KEY, JSON.stringify(state.dismissed)); } catch (_) {}
  }

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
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
    } catch (_) { return "Noch nicht geladen"; }
  }

  function todayBerlinDateStr() {
    try {
      return new Date().toLocaleDateString("de-DE", {
        timeZone: "Europe/Berlin",
        day: "2-digit", month: "2-digit", year: "numeric"
      });
    } catch (_) { return ""; }
  }

  const STRICT_ADMIN_ROLES = new Set(["admin", "studio_admin", "owner", "superadmin", "inhaber", "geschaeftsfuehrer", "leitung"]);

  function isAdminUser(ctx) {
    const cu = ctx && ctx.currentUser;
    if (!cu || typeof cu !== "object") return false;
    if (cu.isAdmin === true) return true;
    if (cu.permissions && cu.permissions.admin === true) return true;
    const role = String(cu.role || "").trim().toLowerCase();
    if (role === "staff" || role === "member" || role === "user" || role === "kunde" || role === "guest") return false;
    return STRICT_ADMIN_ROLES.has(role);
  }

  // =========================================================================
  // ADRESS-LOGIK (immer getrennt: street, houseNumber, zipCode, city)
  // =========================================================================
  function composeAddress(street, houseNumber, zipCode, city) {
    const line1 = [String(street || "").trim(), String(houseNumber || "").trim()].filter(Boolean).join(" ").trim();
    const line2 = [String(zipCode || "").trim(), String(city || "").trim()].filter(Boolean).join(" ").trim();
    return [line1, line2].filter(Boolean).join(", ").trim();
  }

  function splitLegacyAddress(rawAddr) {
    const raw = String(rawAddr || "").trim();
    if (!raw) return { street: "", houseNumber: "", zipCode: "", city: "", parsed: false, hint: "" };

    // Format "Straße 12a, 50667 Köln" oder "Straße 12a 50667 Köln"
    const fullMatch = raw.match(/^(.+?)\s+(\d+[a-zA-Z]?(?:\s*[-/]\s*\d+[a-zA-Z]?)?)\s*[,\s]+(\d{5})\s+(.+)$/);
    if (fullMatch) {
      return {
        street: fullMatch[1].trim(),
        houseNumber: fullMatch[2].replace(/\s+/g, "").trim(),
        zipCode: fullMatch[3].trim(),
        city: fullMatch[4].trim(),
        parsed: true,
        hint: `Aus alter einzeiliger Adresse „${raw}“ aufgeteilt – bitte kurz prüfen und speichern.`
      };
    }
    // Format "Am Berg 3" (nur Straße + Hausnummer)
    const shortMatch = raw.match(/^([A-Za-zÄÖÜäöüß.\-\s]{2,}?)\s+(\d+[a-zA-Z]?(?:\s*[-/]\s*\d+[a-zA-Z]?)?)$/);
    if (shortMatch) {
      return {
        street: shortMatch[1].trim(),
        houseNumber: shortMatch[2].replace(/\s+/g, "").trim(),
        zipCode: "",
        city: "",
        parsed: true,
        hint: `Aus alter Adresse „${raw}“ in Straße & Hausnummer aufgeteilt – bitte noch PLZ und Stadt ergänzen und speichern.`
      };
    }
    return {
      street: "",
      houseNumber: "",
      zipCode: "",
      city: "",
      parsed: false,
      hint: `Alte einzeilige Adresse (bitte aufteilen): „${raw}“ – bitte in die 4 Felder Straße, Hausnummer, PLZ und Stadt übertragen.`
    };
  }

  function hydrateAddressFields(doc) {
    const hasSplit = !!(String(doc.street || "").trim() || String(doc.houseNumber || "").trim() || String(doc.zipCode || "").trim() || String(doc.city || "").trim());
    if (hasSplit) {
      state.legacyAddressHint = "";
      return {
        street: String(doc.street || "").trim(),
        houseNumber: String(doc.houseNumber || "").trim(),
        zipCode: String(doc.zipCode || "").trim(),
        city: String(doc.city || "").trim(),
        address: composeAddress(doc.street, doc.houseNumber, doc.zipCode, doc.city) || String(doc.address || "").trim()
      };
    }
    if (String(doc.address || "").trim()) {
      const sp = splitLegacyAddress(doc.address);
      state.legacyAddressHint = sp.hint;
      return {
        street: sp.street,
        houseNumber: sp.houseNumber,
        zipCode: sp.zipCode,
        city: sp.city,
        address: String(doc.address || "").trim()
      };
    }
    state.legacyAddressHint = "";
    return { street: "", houseNumber: "", zipCode: "", city: "", address: "" };
  }

  // =========================================================================
  // ÖFFENTLICHE STATUS-HELFER (Reiter, Übersicht, Warnungen, C.Map)
  // =========================================================================
  function getMissingLegalTexts() {
    const texts = state.legalTexts || {};
    return LEGAL_TEXT_DEFS.filter(def => {
      if (!def.required) return false;
      const item = texts[def.key];
      return !item || item.active === false || !String(item.content || "").trim();
    });
  }

  function getMissingChecklist(currentValues) {
    const p = currentValues || state.profile || {};
    const missing = [];
    if (!String(p.companyName || "").trim()) missing.push({ label: "Unternehmensname", targetId: "fkBrCompany" });
    if (!String(p.shortName || "").trim()) missing.push({ label: "Kurzbezeichnung", targetId: "fkBrShort" });
    if (!String(p.street || "").trim()) missing.push({ label: "Straße", targetId: "fkBrStreet" });
    if (!String(p.houseNumber || "").trim()) missing.push({ label: "Hausnummer", targetId: "fkBrHouseNo" });
    if (!/^\d{5}$/.test(String(p.zipCode || "").trim())) missing.push({ label: "PLZ (5-stellig)", targetId: "fkBrZip" });
    if (!String(p.city || "").trim()) missing.push({ label: "Stadt", targetId: "fkBrCity" });
    getMissingLegalTexts().forEach(def => {
      missing.push({ label: def.title, targetId: "fkLegalContent_" + def.key });
    });
    return missing;
  }

  function getBrandDisplay() {
    const p = state.profile || {};
    const lf = p.legalForm === "sonstige" ? (p.legalFormCustom || "") : (p.legalForm || "");
    const fullLegalName = p.fullLegalName || [p.companyName, lf].filter(Boolean).join(" ").trim() || "FitnessKind";
    const shortName = p.shortName || p.companyName || "FitnessKind";
    const media = Array.isArray(p.mediaItems) ? p.mediaItems : [];
    const primary = media.find(m => m && m.id === p.primaryMediaId) || media[0] || null;
    const primaryUrl = String(p.primaryMediaUrl || (primary && primary.url) || "").trim();
    const logo = media.find(m => m && m.type === "logo") || primary;
    const composedAddr = composeAddress(p.street, p.houseNumber, p.zipCode, p.city) || String(p.address || "").trim();
    const missingLegal = getMissingLegalTexts();
    return {
      companyName: p.companyName || "",
      legalForm: lf,
      fullLegalName,
      shortName,
      street: p.street || "",
      houseNumber: p.houseNumber || "",
      zipCode: p.zipCode || "",
      city: p.city || "",
      address: composedAddr,
      phone: p.phone || "",
      email: p.email || "",
      website: p.website || "",
      primaryUrl,
      primaryMediaUrl: primaryUrl,
      primaryLogoUrl: (logo && logo.url) || primaryUrl,
      mediaCount: media.length,
      missingLegalCount: missingLegal.length,
      missingLegalLabels: missingLegal.map(d => d.title),
      syncedAt: state.meta.syncedAt,
      source: state.meta.source
    };
  }

  function applyLiveBrandToUi() {
    const bd = getBrandDisplay();
    document.querySelectorAll("[data-brand-short-name]").forEach(el => { el.textContent = bd.shortName; });
    document.querySelectorAll("[data-brand-legal-name]").forEach(el => { el.textContent = bd.fullLegalName; });
    // Rechten Reiter "Mein Fitnessstudio" live aktualisieren (Langname, Medien, Warnung)
    const rightSub = document.getElementById("rmBrandTabSub");
    if (rightSub) {
      const warnPart = bd.missingLegalCount > 0 ? ` · Fehlt: ${bd.missingLegalCount} Rechtstext(e)` : "";
      rightSub.textContent = `${bd.fullLegalName} · ${bd.mediaCount} Medien${warnPart}`;
    }
    const rightBadge = document.getElementById("rmBrandMissingBadge");
    if (rightBadge) {
      const totalMissing = getMissingChecklist().length;
      rightBadge.style.display = totalMissing > 0 ? "inline-flex" : "none";
      rightBadge.textContent = String(totalMissing);
    }
  }

  // =========================================================================
  // AUFGABE 5: WEBSEITE / IMPRESSUM-ERKENNUNG (NUR VORSCHLÄGE, NIE AUTO-FILL!)
  // =========================================================================
  function normalizeUrl(raw) {
    let s = String(raw || "").trim();
    if (!s) return "";
    if (!/^https?:\/\//i.test(s) && /^[a-z0-9.-]+\.[a-z]{2,}/i.test(s)) s = "https://" + s;
    try {
      const u = new URL(s);
      if (u.protocol !== "http:" && u.protocol !== "https:") return "";
      return u.href;
    } catch (_) { return ""; }
  }

  function detectWebsiteSource() {
    const now = Date.now();
    // 1. Feld Website in Mein Fitnessstudio
    const brandWeb = normalizeUrl(state.profile.website);
    if (brandWeb) {
      state.detectedWebsite = { url: brandWeb, source: "Mein Fitnessstudio (Website-Feld)", foundAt: state.meta.syncedAt || now };
      return state.detectedWebsite;
    }
    // 2. Echte Cloud-Webseiten-Konfiguration (webtool_config/webseite -> websiteDomainUrl)
    const cloudWeb = normalizeUrl(state.cloudWebseiteConfig && state.cloudWebseiteConfig.websiteDomainUrl);
    if (cloudWeb) {
      state.detectedWebsite = {
        url: cloudWeb,
        source: "Webseiten-Editor (Cloud webtool_config/webseite)",
        foundAt: Number(state.cloudWebseiteConfig.updatedAt || now)
      };
      return state.detectedWebsite;
    }
    // 3. Echter lokaler Cache des Webseiten-Editors (fk_webseite_content / fk_webseite_live_project)
    try {
      const wsContent = JSON.parse(localStorage.getItem("fk_webseite_content") || "null");
      const contentUrl = normalizeUrl(wsContent && wsContent.websiteDomainUrl);
      if (contentUrl) {
        state.detectedWebsite = {
          url: contentUrl,
          source: "Webseiten-Editor (fk_webseite_content)",
          foundAt: Number(wsContent.updatedAt || now)
        };
        return state.detectedWebsite;
      }
    } catch (_) {}
    try {
      const wsLive = JSON.parse(localStorage.getItem("fk_webseite_live_project") || "null");
      const liveUrl = normalizeUrl(wsLive && wsLive.current && wsLive.current.websiteDomainUrl);
      if (liveUrl) {
        state.detectedWebsite = {
          url: liveUrl,
          source: "Webseiten-Editor (fk_webseite_live_project)",
          foundAt: Number(wsLive.savedAt || now)
        };
        return state.detectedWebsite;
      }
    } catch (_) {}
    // 4. Echte Studio-Daten (window.CLOUD_STUDIOS aus Firestore studios)
    try {
      if (Array.isArray(global.CLOUD_STUDIOS)) {
        for (const st of global.CLOUD_STUDIOS) {
          const u = normalizeUrl(st && st.website);
          if (u) {
            state.detectedWebsite = {
              url: u,
              source: `Studio-Daten (${st.name || "Studio"} · Cloud studios)`,
              foundAt: Number(st.lastUpdate || now)
            };
            return state.detectedWebsite;
          }
        }
      }
    } catch (_) {}
    state.detectedWebsite = { url: "", source: "", foundAt: now };
    return state.detectedWebsite;
  }

  function extractDomain(urlStr) {
    try { return new URL(urlStr).hostname.replace(/^www\./i, ""); } catch (_) { return urlStr || "Webseite"; }
  }

  function parseImprintText(rawText, sourceUrl) {
    const text = String(rawText || "")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|h\d|tr)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{2,}/g, "\n")
      .trim();

    const out = {};
    const lines = text.split("\n").map(l => l.trim()).filter(Boolean);

    // 1. Unternehmensname + Rechtsform
    const lfRegex = /\b(GmbH\s*&\s*Co\.\s*KG|UG\s*\(haftungsbeschr(?:ä|ae)nkt\)|GmbH|AG|e\.K\.|GbR|OHG|KG|e\.V\.)\b/i;
    for (const ln of lines.slice(0, 35)) {
      const m = ln.match(lfRegex);
      if (m && ln.length <= 95 && !/register|amtsgericht|haftung|urheber|streitbeilegung/i.test(ln)) {
        const rawLf = m[1].replace(/\s+/g, " ").trim();
        const normLf = /ug/i.test(rawLf) ? "UG (haftungsbeschränkt)"
          : (/gmbh\s*&\s*co/i.test(rawLf) ? "GmbH & Co. KG" : rawLf);
        const comp = ln.slice(0, m.index).replace(/^(?:firma|unternehmen|anbieter|betreiber|herausgeber|verantwortlich)\s*:\s*/i, "").trim();
        if (comp.length >= 2) {
          out.companyName = comp;
          out.legalForm = LEGAL_FORMS.some(x => x.value === normLf) ? normLf : "sonstige";
          if (out.legalForm === "sonstige") out.legalFormCustom = normLf;
          break;
        }
      }
    }

    // 2. Getrennte Adresse (Straße + Hausnummer + 5-stellige PLZ + Stadt)
    for (let i = 0; i < lines.length; i++) {
      const zipCity = lines[i].match(/\b(\d{5})\s+([A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß\-\s]{1,40})/);
      if (zipCity) {
        out.zipCode = zipCity[1];
        out.city = zipCity[2].replace(/[,\.;].*$/, "").trim();
        const sameLineBefore = lines[i].slice(0, zipCity.index).replace(/,\s*$/, "").trim();
        const candStreetLine = sameLineBefore.length >= 4 ? sameLineBefore : (i > 0 ? lines[i - 1] : "");
        const stMatch = candStreetLine.match(/([A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß.\-\s]{2,55}?)\s+(\d+[a-zA-Z]?(?:\s*[-/]\s*\d+[a-zA-Z]?)?)$/);
        if (stMatch) {
          out.street = stMatch[1].replace(/^(?:adresse|anschrift|sitz)\s*:\s*/i, "").trim();
          out.houseNumber = stMatch[2].replace(/\s+/g, "").trim();
        }
        break;
      }
    }

    // 3. Telefon, E-Mail, Website
    const emailMatch = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    if (emailMatch) out.email = emailMatch[0].toLowerCase();

    const phoneMatch = text.match(/(?:Tel(?:efon)?\.?|Phone|Fon)\s*[:.]?\s*(\+?[0-9][0-9\s\-/()]{6,22})/i);
    if (phoneMatch) out.phone = phoneMatch[1].replace(/\s+/g, " ").trim();

    if (sourceUrl) out.website = normalizeUrl(sourceUrl);

    // 4. Geschäftsführer / Handelsregister / USt-IdNr.
    const gfMatch = text.match(/(?:Geschäftsführer(?:in)?|Vertreten durch|Inhaber(?:in)?)\s*[:.]?\s*([^\n,;]{3,70})/i);
    if (gfMatch) out.managingDirector = gfMatch[1].trim();

    const hrMatch = text.match(/(?:Handelsregister|Registergericht|HRB|HRA)\s*[:.]?\s*([^\n]{3,80})/i);
    if (hrMatch) out.commercialRegister = hrMatch[0].trim().slice(0, 120);

    const vatMatch = text.match(/\b(DE\s?\d{9})\b/i);
    if (vatMatch) out.vatId = vatMatch[1].replace(/\s+/g, "").toUpperCase();

    // 5. Erkannte Rechtstext-Links (falls HTML vorhanden)
    if (/<a\s/i.test(rawText) && sourceUrl) {
      try {
        const base = new URL(sourceUrl);
        const linkRegex = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
        let lm;
        while ((lm = linkRegex.exec(rawText)) !== null) {
          const href = lm[1];
          const ltxt = lm[2].replace(/<[^>]+>/g, " ").toLowerCase();
          const abs = new URL(href, base).href;
          if (/impressum|imprint/i.test(href + " " + ltxt) && !out.legalUrl_impressum) out.legalUrl_impressum = abs;
          if (/datenschutz|privacy/i.test(href + " " + ltxt) && !out.legalUrl_datenschutz) out.legalUrl_datenschutz = abs;
          if (/\bagb\b|geschaeftsbedingungen|geschäftsbedingungen/i.test(href + " " + ltxt) && !out.legalUrl_agb) out.legalUrl_agb = abs;
          if (/widerruf/i.test(href + " " + ltxt) && !out.legalUrl_widerruf) out.legalUrl_widerruf = abs;
        }
      } catch (_) {}
    }
    return out;
  }

  function doesImprintMatchBrand(parsed, sourceUrl) {
    const p = state.profile || {};
    const needles = [p.companyName, p.shortName, p.city, p.street]
      .map(s => String(s || "").trim().toLowerCase())
      .filter(s => s.length >= 3 && s !== "fitnesskind");
    if (!needles.length) return true; // Frischer Admin hat Marke noch nicht befüllt -> Vorschläge plausibel
    const haystack = [
      parsed.companyName, parsed.city, parsed.street, parsed.email, parsed.website, sourceUrl
    ].join(" ").toLowerCase();
    return needles.some(n => haystack.includes(n));
  }

  async function scanWebsiteAndImprint(manualText, manualUrl) {
    const det = manualUrl ? { url: normalizeUrl(manualUrl), source: "Manuell angegeben" } : detectWebsiteSource();
    const targetUrl = det.url;
    const now = Date.now();

    if (!targetUrl && !manualText) {
      state.imprintScan = {
        status: "error",
        domain: "",
        sourceUrl: "",
        checkedAt: now,
        message: "Keine Website erkannt. Trage zuerst oben deine Website-URL ein (oder verlinke sie im Webseite-Editor) und klicke erneut auf Prüfen.",
        suggestions: {}
      };
      rerenderIfActive();
      return;
    }

    const domain = targetUrl ? extractDomain(targetUrl) : "Eingefügtes Impressum";
    if (manualText && String(manualText).trim().length >= 10) {
      const parsed = parseImprintText(manualText, targetUrl);
      applyParsedImprintResult(parsed, domain, targetUrl || "Manuelle Impressum-Auswertung");
      return;
    }

    state.imprintScan = {
      status: "loading",
      domain,
      sourceUrl: targetUrl,
      checkedAt: now,
      message: `Prüfe ${domain} und suche nach /impressum ...`,
      suggestions: {}
    };
    rerenderIfActive();

    const base = new URL(targetUrl);
    const candidates = [
      new URL("/impressum", base.origin).href,
      new URL("/imprint", base.origin).href,
      targetUrl
    ];

    let fetchedHtml = "";
    let usedUrl = "";
    let lastErr = "";

    for (const url of candidates) {
      try {
        const res = await fetch(url, { mode: "cors" });
        if (res.ok) {
          const body = await res.text();
          if (body && body.length > 80) {
            // Wenn Startseite geladen: Impressum-Link darin suchen
            if (url === targetUrl) {
              const m = body.match(/<a[^>]+href=["']([^"']*(?:impressum|imprint)[^"']*)["']/i);
              if (m) {
                try {
                  const impUrl = new URL(m[1], base).href;
                  const impRes = await fetch(impUrl, { mode: "cors" });
                  if (impRes.ok) {
                    fetchedHtml = await impRes.text();
                    usedUrl = impUrl;
                    break;
                  }
                } catch (_) {}
              }
            }
            fetchedHtml = body;
            usedUrl = url;
            if (/impressum|imprint|handelsregister|umsatzsteuer|geschäftsführer/i.test(body)) break;
          }
        } else {
          lastErr = `HTTP ${res.status}`;
        }
      } catch (e) {
        lastErr = "Browser-Sicherheitsregel (CORS) oder Website nicht erreichbar";
      }
    }

    if (!fetchedHtml) {
      state.imprintScan = {
        status: "error",
        domain,
        sourceUrl: targetUrl,
        checkedAt: Date.now(),
        message: `Impressum von ${domain} konnte nicht direkt abgerufen werden (${lastErr || "nicht erreichbar"}). Du kannst den Impressum-Text deiner Webseite unten direkt einfügen und als Vorschläge auswerten lassen.`,
        suggestions: {}
      };
      rerenderIfActive();
      return;
    }

    const parsed = parseImprintText(fetchedHtml, usedUrl || targetUrl);
    applyParsedImprintResult(parsed, domain, usedUrl || targetUrl);
  }

  function applyParsedImprintResult(parsed, domain, sourceUrl) {
    const keys = Object.keys(parsed).filter(k => String(parsed[k] || "").trim());
    const now = Date.now();
    if (!keys.length) {
      state.imprintScan = {
        status: "error",
        domain,
        sourceUrl,
        checkedAt: now,
        message: `Auf ${domain} wurden keine eindeutigen Impressum-Angaben gefunden – keine Vorschläge.`,
        suggestions: {}
      };
      rerenderIfActive();
      return;
    }
    if (!doesImprintMatchBrand(parsed, sourceUrl)) {
      state.imprintScan = {
        status: "mismatch",
        domain,
        sourceUrl,
        checkedAt: now,
        message: `Impressum von ${domain} gefunden, passt aber nicht zur Marke – keine Vorschläge.`,
        suggestions: {}
      };
      rerenderIfActive();
      return;
    }
    state.imprintScan = {
      status: "ok",
      domain,
      sourceUrl,
      checkedAt: now,
      message: `${keys.length} Vorschläge aus dem Impressum von ${domain} erkannt (Stand: ${formatBerlinDateTime(now)}). Nichts wurde automatisch übernommen – du entscheidest pro Feld.`,
      suggestions: parsed
    };
    rerenderIfActive();
  }

  function renderFieldSuggestionHtml(fieldKey, currentValue, inputId) {
    if (state.imprintScan.status !== "ok") return "";
    const suggested = String(state.imprintScan.suggestions[fieldKey] || "").trim();
    if (!suggested) return "";

    const cur = String(currentValue || "").trim();
    // Erik-Regel: Feld gefuellt = Vorschlag KOMPLETT weg (auch kein Abweichungs-Hinweis mit Uebernehmen!)
    if (cur) return "";

    const fullSourceUrl = String(state.imprintScan.sourceUrl || state.imprintScan.domain || "Webseite").trim();
    const dismissKey = `${fullSourceUrl}::${fieldKey}::${suggested}`;
    if (state.dismissed[dismissKey]) return "";

    const foundLbl = formatBerlinDateTime(state.imprintScan.checkedAt);
    return `
      <div class="fk-br-sugg" data-sugg-wrap="${esc(fieldKey)}">
        <span><strong>Vorschlag</strong> (Quelle: <code>${esc(fullSourceUrl)}</code> · gefunden am ${esc(foundLbl)}): <b>${esc(suggested)}</b></span>
        <div class="fk-br-sugg-acts">
          <button type="button" class="um-act-btn is-primary" data-sugg-apply="${esc(fieldKey)}" data-sugg-input="${esc(inputId)}" data-sugg-val="${esc(suggested)}">Übernehmen</button>
          <button type="button" class="um-act-btn" data-sugg-dismiss="${esc(dismissKey)}">Verwerfen</button>
        </div>
      </div>`;
  }

  // =========================================================================
  // CLOUD LISTENER (brand_profile, legal_texts, brand_audit_log, webseite)
  // =========================================================================
  function startListeners() {
    if (state.unsubs.length || !global.FKCloud || typeof global.FKCloud.init !== "function" || !global.FKCloud.init()) return;

    if (typeof global.FKCloud.getWebseiteConfig === "function") {
      global.FKCloud.getWebseiteConfig().then(cfg => {
        if (cfg && typeof cfg === "object") {
          state.cloudWebseiteConfig = {
            websiteDomainUrl: String(cfg.websiteDomainUrl || "").trim(),
            updatedAt: Number(cfg.updatedAt || Date.now())
          };
          detectWebsiteSource();
          if (!state.dirtyBrand && !state.dirtyLegal) rerenderIfActive();
        }
      }).catch(() => {});
    }

    if (typeof global.FKCloud.subscribeBrandProfile === "function") {
      state.unsubs.push(global.FKCloud.subscribeBrandProfile(
        (doc, meta) => {
          if (doc && Object.keys(doc).length) {
            const addr = hydrateAddressFields(doc);
            const media = Array.isArray(doc.mediaItems) ? doc.mediaItems : [];
            const prim = media.find(m => m && m.id === doc.primaryMediaId) || media[0] || null;
            state.profile = Object.assign({}, state.profile, doc, addr, {
              mediaItems: media,
              primaryMediaId: (prim && prim.id) || doc.primaryMediaId || "",
              primaryMediaUrl: String(doc.primaryMediaUrl || (prim && prim.url) || "").trim(),
              primaryMediaType: String(doc.primaryMediaType || (prim && prim.type) || "").trim()
            });
          }
          state.meta = { source: (meta && meta.source) || "Cloud (admin_config/brand_profile)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          detectWebsiteSource();
          applyLiveBrandToUi();
          if (!state.dirtyBrand) rerenderIfActive();
        },
        err => {
          state.meta = { source: "Cloud (admin_config/brand_profile)", syncedAt: Date.now(), error: String((err && err.message) || err) };
          rerenderIfActive();
        }
      ));
    }

    if (typeof global.FKCloud.subscribeLegalTexts === "function") {
      state.unsubs.push(global.FKCloud.subscribeLegalTexts(
        (doc, meta) => {
          state.legalTexts = (doc && doc.texts && typeof doc.texts === "object") ? doc.texts : {};
          state.legalMeta = { source: (meta && meta.source) || "Cloud (admin_config/legal_texts)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          applyLiveBrandToUi();
          if (!state.dirtyLegal) rerenderIfActive();
        },
        err => {
          state.legalMeta = { source: "Cloud (admin_config/legal_texts)", syncedAt: Date.now(), error: String((err && err.message) || err) };
          rerenderIfActive();
        }
      ));
    }

    if (typeof global.FKCloud.subscribeBrandAuditLogs === "function") {
      state.unsubs.push(global.FKCloud.subscribeBrandAuditLogs(
        (list, meta) => {
          state.audits = Array.isArray(list) ? list : [];
          state.auditsMeta = { source: (meta && meta.source) || "Cloud (brand_audit_log)", syncedAt: (meta && meta.syncedAt) || Date.now(), error: "" };
          if (!state.dirtyBrand && !state.dirtyLegal) rerenderIfActive();
        },
        err => {
          state.auditsMeta = { source: "Cloud (brand_audit_log)", syncedAt: Date.now(), error: String((err && err.message) || err) };
          rerenderIfActive();
        }
      ));
    }
  }

  function rerenderIfActive() {
    if (!state.activeContainer || !state.activeContainer.isConnected) return;
    renderBrandHubView(state.activeContainer, state.activeCtx);
  }

  function hasUnsavedChanges() {
    return !!(state.dirtyBrand || state.dirtyLegal);
  }

  function injectBrandStyles() {
    if (document.getElementById("fkBrandHubStylesV2")) return;
    const st = document.createElement("style");
    st.id = "fkBrandHubStylesV2";
    st.textContent = `
      .fk-br-req{display:inline-block;margin-left:5px;padding:1px 6px;border-radius:999px;font-size:10px;font-weight:800;background:#fee2e2;color:#b91c1c}
      .fk-br-opt{display:inline-block;margin-left:5px;padding:1px 6px;border-radius:999px;font-size:10px;font-weight:700;background:#e5e7eb;color:#4b5563}
      .fk-br-help{font-size:11.5px;color:#4b5563;margin:3px 0 0;line-height:1.35}
      .fk-br-field-err{font-size:11.5px;color:#b91c1c;font-weight:700;margin:3px 0 0;display:none}
      .fk-br-field-err.on{display:block}
      .fk-br-missing-bar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:10px 12px;border-radius:11px;background:#fffbeb;border:1px solid #f59e0b;margin-bottom:12px;font-size:12px;color:#92400e}
      .fk-br-missing-chip{padding:3px 9px;border-radius:999px;border:1px solid #d97706;background:#fef3c7;color:#92400e;font-size:11.5px;font-weight:700;cursor:pointer}
      .fk-br-missing-chip:hover{background:#fde68a}
      .fk-br-dirty-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:#fef3c7;border:1px solid #f59e0b;color:#92400e;font-size:11.5px;font-weight:800}
      .fk-br-saved-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:#dcfce7;border:1px solid #22c55e;color:#166534;font-size:11.5px;font-weight:700}
      .fk-br-sugg{margin-top:5px;padding:7px 9px;border-radius:9px;background:#eff6ff;border:1px solid #93c5fd;color:#1e3a8a;font-size:11.5px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
      .fk-br-sugg.is-diff{background:#f8fafc;border-color:#cbd5e1;color:#475569}
      .fk-br-sugg-acts{display:flex;gap:5px;flex:none}
      .fk-br-sugg .um-act-btn.is-primary{background:#1d4ed8;color:#fff;border-color:#1d4ed8}
      .fk-br-highlight{outline:3px solid #dc2626 !important;outline-offset:2px;transition:outline .2s ease}
      .fk-br-legal-card{border:1px solid #d1d5db;border-radius:11px;padding:12px;background:#fff;margin-bottom:10px}
      .fk-br-legal-card.is-missing{border-color:#f59e0b;background:#fffdf5}
      .fk-br-legal-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px}
      .fk-br-badge-ok{padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;background:#dcfce7;color:#166534}
      .fk-br-badge-miss{padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;background:#fee2e2;color:#b91c1c}
    `;
    document.head.appendChild(st);
  }

  // =========================================================================
  // HAUPT-ANSICHT: MEIN FITNESSSTUDIO (IDIOTENSICHER, 6 KLARE SCHRITTE)
  // =========================================================================
  function renderBrandHubView(container, ctx) {
    if (!container) return;
    injectBrandStyles();
    state.activeContainer = container;
    state.activeCtx = ctx || {};
    startListeners();
    detectWebsiteSource();

    const p = state.profile || {};
    const bd = getBrandDisplay();
    const canEdit = isAdminUser(ctx);
    const media = (Array.isArray(p.mediaItems) ? p.mediaItems : []).slice().sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
    const primary = media.find(m => m && m.id === p.primaryMediaId) || media[0] || null;
    const syncLbl = `Quelle: ${state.meta.source} · Stand: ${formatBerlinDateTime(state.meta.syncedAt)}`;
    const missingItems = getMissingChecklist(p);
    const missingLegal = getMissingLegalTexts();

    const legalCardsHtml = LEGAL_TEXT_DEFS.map(def => {
      const item = (state.legalTexts && state.legalTexts[def.key]) || {};
      const content = String(item.content || "");
      const versionDate = String(item.versionDate || todayBerlinDateStr());
      const active = item.active !== false;
      const webUrl = String(item.webUrl || "");
      const isFilled = active && content.trim().length > 0;
      const statusBadge = isFilled
        ? `<span class="fk-br-badge-ok">Aktiv &amp; sichtbar (Stand: ${esc(versionDate || "ohne Datum")})</span>`
        : `<span class="fk-br-badge-miss">${def.required ? "Fehlt – bitte eintragen" : "Optional (noch leer / inaktiv)"}</span>`;

      return `
        <div class="fk-br-legal-card${!isFilled && def.required ? " is-missing" : ""}" data-legal-card="${esc(def.key)}">
          <div class="fk-br-legal-head">
            <div>
              <strong>${esc(def.title)}</strong>
              ${def.required ? `<span class="fk-br-req">Pflicht</span>` : `<span class="fk-br-opt">Optional</span>`}
            </div>
            ${statusBadge}
          </div>
          <div class="fk-br-help" style="margin-bottom:8px;">${esc(def.help)} Fehlt der Text, sehen Mitglieder ehrlich: „${esc(def.title)} liegt noch nicht vor – bitte an das Studio wenden“.</div>
          <div class="um-grid-3" style="margin-bottom:8px;">
            <div class="wb-field">
              <label>Titel</label>
              <input type="text" id="fkLegalTitle_${esc(def.key)}" value="${esc(item.title || def.title)}" ${!canEdit ? "disabled" : ""}>
            </div>
            <div class="wb-field">
              <label>Stand-Datum</label>
              <input type="text" id="fkLegalDate_${esc(def.key)}" value="${esc(versionDate)}" placeholder="z. B. 19.12.2026" ${!canEdit ? "disabled" : ""}>
            </div>
            <div class="wb-field" style="display:flex;align-items:flex-end;">
              <label class="wb-check-row" style="margin:0;">
                <input type="checkbox" id="fkLegalActive_${esc(def.key)}" ${active ? "checked" : ""} ${!canEdit ? "disabled" : ""}>
                <span>Für Mitglieder aktiv anzeigen</span>
              </label>
            </div>
          </div>
          <div class="wb-field" style="margin-bottom:8px;">
            <label>Optionaler Link zur Webseite (z. B. https://dein-studio.de/${esc(def.key)})</label>
            <input type="url" id="fkLegalUrl_${esc(def.key)}" value="${esc(webUrl)}" placeholder="https://..." ${!canEdit ? "disabled" : ""}>
            ${canEdit ? renderFieldSuggestionHtml("legalUrl_" + def.key, webUrl, "fkLegalUrl_" + def.key) : ""}
          </div>
          <div class="wb-field">
            <label>Rechtstext-Inhalt (erscheint live in App, WebApp &amp; Windows Member)</label>
            <textarea id="fkLegalContent_${esc(def.key)}" rows="4" style="width:100%;font-family:inherit;font-size:12.5px;padding:8px;border:1px solid #cbd5e1;border-radius:8px;" placeholder="Hier den geprüften Text für ${esc(def.title)} einfügen..." ${!canEdit ? "disabled" : ""}>${esc(content)}</textarea>
          </div>
        </div>`;
    }).join("");

    container.innerHTML = `
      <div class="webseite-view um-view" style="max-width:1140px;margin:0 auto;text-align:left;">
        <div class="ac-hero-head">
          <div>
            <h2>Mein Fitnessstudio</h2>
            <p class="webseite-subtitle">
              Eine zentrale Stelle für Marke, Adresse, Banner-Galerie und Rechtstexte — live synchronisiert mit App, WebApp, Windows, Briefkopf, Rechnungen und Community Map.
              <br><strong>Langname:</strong> ${esc(bd.fullLegalName)} · <strong>Kurzname:</strong> ${esc(bd.shortName)} · <strong>Medien:</strong> ${media.length} · ${esc(syncLbl)}
            </p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <span id="fkBrSaveStateBadge" class="${hasUnsavedChanges() ? "fk-br-dirty-pill" : "fk-br-saved-pill"}">
              ${hasUnsavedChanges() ? "Ungespeicherte Änderungen" : (state.lastSavedBrandAt ? "Gespeichert: " + esc(formatBerlinDateTime(state.lastSavedBrandAt)) : "Cloud-Stand aktuell")}
            </span>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkBrOpenBriefkopfBtn">Briefkopf (PDF) öffnen</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkBrBackStartBtn">Zurück zum Startscreen</button>
          </div>
        </div>

        ${state.meta.error ? `<div class="ac-err-banner" role="alert">Listener-Fehler (brand_profile): ${esc(state.meta.error)}</div>` : ""}
        ${state.legalMeta.error ? `<div class="ac-err-banner" role="alert">Listener-Fehler (legal_texts): ${esc(state.legalMeta.error)}</div>` : ""}
        ${!canEdit ? `<div class="ac-warn-banner">Hinweis: Nur Admins können Änderungen an „Mein Fitnessstudio“ speichern (Leseansicht).</div>` : ""}

        ${missingItems.length ? `
          <div class="fk-br-missing-bar" id="fkBrMissingBar">
            <strong>Fehlt noch (${missingItems.length}):</strong>
            <span>Klicke auf einen Punkt, um direkt zum Feld zu springen:</span>
            ${missingItems.map(m => `<button type="button" class="fk-br-missing-chip" data-jump-field="${esc(m.targetId)}">${esc(m.label)}</button>`).join("")}
          </div>
        ` : `<div style="padding:9px 12px;border-radius:10px;background:#dcfce7;border:1px solid #22c55e;color:#166534;font-size:12.5px;font-weight:700;margin-bottom:12px;">Alle Pflichtangaben (Marke, getrennte Adresse &amp; Pflicht-Rechtstexte) sind vollständig ausgefüllt.</div>`}

        ${(() => {
          const mst = (global.FKMapApiSettings && typeof global.FKMapApiSettings.getStatusSummary === "function")
            ? global.FKMapApiSettings.getStatusSummary()
            : { active: false, label: "Karten-API: nicht eingerichtet – unten im Bereich „6. Karten und API“ einrichten" };
          return `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:9px 12px;border-radius:10px;margin-bottom:12px;font-size:12.5px;border:1px solid ${mst.active ? "#86efac" : "#fca5a5"};background:${mst.active ? "#f0fdf4" : "#fef2f2"};color:${mst.active ? "#166534" : "#991b1b"};">
            <span><strong>C.Map Karten-Status:</strong> ${esc(mst.label)}</span>
            ${canEdit ? `<button type="button" class="toggle-btn" id="fkBrJumpMapApiBtn" style="padding:4px 10px;font-size:12px;">Zu Bereich „Karten und API“ springen</button>` : ""}
          </div>`;
        })()}

        ${canEdit ? `
          <div class="home-dash-panel" style="margin-bottom:14px;">
            <div class="home-dash-panel-head" style="margin-bottom:6px;">
              <h3 style="margin:0;">Webseite &amp; Impressum-Erkennung (nur Vorschläge – du entscheidest)</h3>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkBrScanImprintBtn">Webseite/Impressum ${state.imprintScan.checkedAt ? "erneut " : ""}prüfen</button>
            </div>
            <div style="font-size:12.5px;color:#374151;margin-bottom:8px;">
              ${state.detectedWebsite.url
                ? `Website erkannt aus <strong>${esc(state.detectedWebsite.source)}</strong> (Stand: ${esc(formatBerlinDateTime(state.detectedWebsite.foundAt))}): <code>${esc(state.detectedWebsite.url)}</code>`
                : `Noch keine Website erkannt. Trage unten deine Website-URL ein (oder im Webseiten-Editor unter „Webseite (Domain/URL)“) — es wird niemals eine fremde Domain geraten.`}
            </div>
            ${state.imprintScan.message ? `
              <div style="padding:8px 10px;border-radius:9px;font-size:12px;margin-bottom:8px;background:${state.imprintScan.status === "ok" ? "#eff6ff" : (state.imprintScan.status === "error" || state.imprintScan.status === "mismatch" ? "#fef3c7" : "#f3f4f6")};border:1px solid ${state.imprintScan.status === "ok" ? "#93c5fd" : "#f59e0b"};color:#1f2937;">
                ${esc(state.imprintScan.message)}
              </div>
            ` : ""}
            <details style="font-size:12px;color:#4b5563;">
              <summary style="cursor:pointer;font-weight:700;">Impressum-Text direkt einfügen &amp; als Vorschläge auswerten (falls Website direkten Abruf blockiert)</summary>
              <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;">
                <textarea id="fkBrManualImprintText" rows="3" placeholder="Kopiere hier dein Impressum von deiner Webseite hinein und klicke auf „Als Vorschläge auswerten“ – kein Feld wird automatisch überschrieben." style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:8px;font-family:inherit;font-size:12px;"></textarea>
                <div><button type="button" class="onboarding-btn-secondary wt-preview-btn" id="fkBrParseManualImprintBtn">Als Vorschläge auswerten</button></div>
              </div>
            </details>
          </div>
        ` : ""}

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:14px;margin-bottom:16px;">
          <!-- LINKE SPALTE: SCHRITT 1 & 2 (MARKE + GETRENNTE ADRESSE + KONTAKT) -->
          <div class="home-dash-panel" style="margin:0;">
            <h3 style="margin-top:0;">1. Marke: Unternehmensname, Rechtsform &amp; Kurzbezeichnung</h3>

            <div class="wb-field" style="margin-bottom:10px;">
              <label for="fkBrCompany">Unternehmensname (ohne Rechtsform)<span class="fk-br-req">Pflicht</span></label>
              <input type="text" id="fkBrCompany" value="${esc(p.companyName || "")}" placeholder="z. B. Fitness XYZ" ${!canEdit ? "disabled" : ""}>
              <div class="fk-br-help">Trage hier den Firmennamen ohne Rechtsform ein. Er bildet zusammen mit der Rechtsform den offiziellen Langnamen für Briefkopf, Rechnungen, Verträge und Impressum.</div>
              <div class="fk-br-field-err" id="fkBrErrCompany">Bitte trage deinen Unternehmensnamen ein (z. B. Fitness XYZ).</div>
              ${canEdit ? renderFieldSuggestionHtml("companyName", p.companyName, "fkBrCompany") : ""}
            </div>

            <div class="um-grid-3" style="margin-bottom:10px;">
              <div class="wb-field">
                <label for="fkBrLegalForm">Rechtsform<span class="fk-br-opt">Optional</span></label>
                <select id="fkBrLegalForm" ${!canEdit ? "disabled" : ""}>
                  ${LEGAL_FORMS.map(lf => `<option value="${esc(lf.value)}" ${p.legalForm === lf.value ? "selected" : ""}>${esc(lf.label)}</option>`).join("")}
                </select>
                <div class="fk-br-help">Wird an den Unternehmensnamen angehängt (z. B. GmbH).</div>
                ${canEdit ? renderFieldSuggestionHtml("legalForm", p.legalForm, "fkBrLegalForm") : ""}
              </div>
              <div class="wb-field">
                <label for="fkBrLegalCustom">Rechtsform (bei Sonstige)<span class="fk-br-opt">Optional</span></label>
                <input type="text" id="fkBrLegalCustom" value="${esc(p.legalFormCustom || "")}" placeholder="z. B. OHG / e.V." ${!canEdit ? "disabled" : ""}>
                <div class="fk-br-help">Nur ausfüllen, wenn links „Sonstige“ gewählt wurde.</div>
                ${canEdit ? renderFieldSuggestionHtml("legalFormCustom", p.legalFormCustom, "fkBrLegalCustom") : ""}
              </div>
              <div class="wb-field">
                <label for="fkBrShort">Kurzbezeichnung<span class="fk-br-req">Pflicht</span></label>
                <input type="text" id="fkBrShort" value="${esc(p.shortName || "")}" placeholder="z. B. Fitness XYZ" ${!canEdit ? "disabled" : ""}>
                <div class="fk-br-help">Kurzer Markenname — erscheint im App-Kopf, Chat, Absender und auf Studio-Karten der C.Map.</div>
                <div class="fk-br-field-err" id="fkBrErrShort">Bitte eine Kurzbezeichnung eintragen (erscheint im App-Kopf).</div>
              </div>
            </div>

            <div style="padding:10px 12px;border-radius:10px;border:1px solid #d1d5db;background:#f9fafb;font-size:12.5px;margin-bottom:14px;">
              <div><strong>Offizieller Langname (Briefkopf, Rechnung, Vertrag, Impressum):</strong> <span id="fkBrLiveLong">${esc(bd.fullLegalName)}</span></div>
              <div style="margin-top:4px;"><strong>Kurzbezeichnung (App-Kopf, Chat, C.Map):</strong> <span id="fkBrLiveShort">${esc(bd.shortName)}</span></div>
            </div>

            <h3 style="margin:12px 0 6px;">2. Haupt-Adresse (Sitz / Zentrale) — immer getrennt</h3>
            <div class="fk-br-help" style="margin-bottom:8px;">Diese 4 Felder sind die einzige Adress-Quelle für Briefkopf, Rechnungen, Impressum und die Studio-Karte auf der C.Map (keine doppelte Pflege).</div>
            ${state.legacyAddressHint ? `<div class="ac-warn-banner" style="margin-bottom:8px;">${esc(state.legacyAddressHint)}</div>` : ""}

            <div style="display:grid;grid-template-columns:2fr 1fr;gap:8px;margin-bottom:8px;">
              <div class="wb-field">
                <label for="fkBrStreet">Straße<span class="fk-br-req">Pflicht</span></label>
                <input type="text" id="fkBrStreet" value="${esc(p.street || "")}" placeholder="z. B. Am Berg" ${!canEdit ? "disabled" : ""}>
                <div class="fk-br-help">Nur der Straßenname ohne Hausnummer.</div>
                <div class="fk-br-field-err" id="fkBrErrStreet">Bitte Straße eintragen (z. B. Am Berg).</div>
                ${canEdit ? renderFieldSuggestionHtml("street", p.street, "fkBrStreet") : ""}
              </div>
              <div class="wb-field">
                <label for="fkBrHouseNo">Hausnummer<span class="fk-br-req">Pflicht</span></label>
                <input type="text" id="fkBrHouseNo" value="${esc(p.houseNumber || "")}" placeholder="z. B. 3 oder 3a" ${!canEdit ? "disabled" : ""}>
                <div class="fk-br-help">Darf Buchstaben/Zusätze enthalten (z. B. 3a).</div>
                <div class="fk-br-field-err" id="fkBrErrHouseNo">Bitte Hausnummer eintragen (z. B. 3 oder 3a).</div>
                ${canEdit ? renderFieldSuggestionHtml("houseNumber", p.houseNumber, "fkBrHouseNo") : ""}
              </div>
            </div>
            <div style="display:grid;grid-template-columns:1fr 2fr;gap:8px;margin-bottom:10px;">
              <div class="wb-field">
                <label for="fkBrZip">PLZ<span class="fk-br-req">Pflicht</span></label>
                <input type="text" id="fkBrZip" maxlength="5" inputmode="numeric" value="${esc(p.zipCode || "")}" placeholder="z. B. 56070" ${!canEdit ? "disabled" : ""}>
                <div class="fk-br-help">5-stellige deutsche Postleitzahl.</div>
                <div class="fk-br-field-err" id="fkBrErrZip">PLZ muss genau 5 Ziffern enthalten (z. B. 56070).</div>
                ${canEdit ? renderFieldSuggestionHtml("zipCode", p.zipCode, "fkBrZip") : ""}
              </div>
              <div class="wb-field">
                <label for="fkBrCity">Stadt<span class="fk-br-req">Pflicht</span></label>
                <input type="text" id="fkBrCity" value="${esc(p.city || "")}" placeholder="z. B. Koblenz" ${!canEdit ? "disabled" : ""}>
                <div class="fk-br-help">Ort / Stadt des Hauptsitzes.</div>
                <div class="fk-br-field-err" id="fkBrErrCity">Bitte Stadt eintragen (z. B. Koblenz).</div>
                ${canEdit ? renderFieldSuggestionHtml("city", p.city, "fkBrCity") : ""}
              </div>
            </div>

            <div style="padding:8px 11px;border-radius:9px;border:1px solid #d1d5db;background:#f8fafc;font-size:12px;margin-bottom:12px;">
              <strong>Zusammengesetzte Anzeige (Briefkopf, Rechnung, Impressum, C.Map):</strong>
              <span id="fkBrLiveAddress">${esc(bd.address || "Noch unvollständig — bitte die 4 Adressfelder ausfüllen")}</span>
            </div>

            <h3 style="margin:12px 0 8px;">3. Kontakt, Impressum-Zusatz &amp; Briefkopf-Sync</h3>
            <div class="um-grid-3" style="margin-bottom:8px;">
              <div class="wb-field">
                <label for="fkBrPhone">Telefon<span class="fk-br-opt">Optional</span></label>
                <input type="text" id="fkBrPhone" value="${esc(p.phone || "")}" placeholder="z. B. +49 261 123456" ${!canEdit ? "disabled" : ""}>
                <div class="fk-br-help">Erscheint im Briefkopf, Impressum und Kontaktbereich.</div>
                ${canEdit ? renderFieldSuggestionHtml("phone", p.phone, "fkBrPhone") : ""}
              </div>
              <div class="wb-field">
                <label for="fkBrEmail">Kontakt-E-Mail<span class="fk-br-opt">Optional</span></label>
                <input type="email" id="fkBrEmail" value="${esc(p.email || "")}" placeholder="z. B. info@dein-studio.de" ${!canEdit ? "disabled" : ""}>
                <div class="fk-br-help">Für Support-Links in App, WebApp &amp; Impressum.</div>
                ${canEdit ? renderFieldSuggestionHtml("email", p.email, "fkBrEmail") : ""}
              </div>
              <div class="wb-field">
                <label for="fkBrWeb">Website<span class="fk-br-opt">Optional</span></label>
                <input type="url" id="fkBrWeb" value="${esc(p.website || "")}" placeholder="z. B. https://dein-studio.de" ${!canEdit ? "disabled" : ""}>
                <div class="fk-br-help">Grundlage für die Impressum-Vorschlagsprüfung oben.</div>
                ${canEdit ? renderFieldSuggestionHtml("website", p.website, "fkBrWeb") : ""}
              </div>
            </div>

            <div class="um-grid-3" style="margin-bottom:8px;">
              <div class="wb-field">
                <label for="fkBrDirector">Geschäftsführer / Vertretung<span class="fk-br-opt">Optional</span></label>
                <input type="text" id="fkBrDirector" value="${esc(p.managingDirector || "")}" placeholder="z. B. Max Mustermann" ${!canEdit ? "disabled" : ""}>
                <div class="fk-br-help">Erscheint im Impressum und Briefkopf-Fuß.</div>
                ${canEdit ? renderFieldSuggestionHtml("managingDirector", p.managingDirector, "fkBrDirector") : ""}
              </div>
              <div class="wb-field">
                <label for="fkBrRegister">Handelsregister<span class="fk-br-opt">Optional</span></label>
                <input type="text" id="fkBrRegister" value="${esc(p.commercialRegister || "")}" placeholder="z. B. AG Koblenz HRB 12345" ${!canEdit ? "disabled" : ""}>
                <div class="fk-br-help">Angabe für Rechnungen &amp; Impressum.</div>
                ${canEdit ? renderFieldSuggestionHtml("commercialRegister", p.commercialRegister, "fkBrRegister") : ""}
              </div>
              <div class="wb-field">
                <label for="fkBrVat">USt-IdNr.<span class="fk-br-opt">Optional</span></label>
                <input type="text" id="fkBrVat" value="${esc(p.vatId || "")}" placeholder="z. B. DE123456789" ${!canEdit ? "disabled" : ""}>
                <div class="fk-br-help">Für steuerkonforme Rechnungen.</div>
                ${canEdit ? renderFieldSuggestionHtml("vatId", p.vatId, "fkBrVat") : ""}
              </div>
            </div>

            <div class="wb-field" style="margin-bottom:8px;">
              <label for="fkBrHours">Allgemeine Öffnungszeiten<span class="fk-br-opt">Optional</span></label>
              <input type="text" id="fkBrHours" value="${esc(p.openingHours || "")}" placeholder="z. B. Mo–So 06:00 – 23:00" ${!canEdit ? "disabled" : ""}>
              <div class="fk-br-help">Gilt als Standard, wenn ein einzelnes Studio keine eigenen Zeiten hat.</div>
            </div>

            <div class="um-grid-3" style="margin-bottom:8px;">
              <div class="wb-field"><label for="fkBrIg">Instagram<span class="fk-br-opt">Optional</span></label><input type="text" id="fkBrIg" value="${esc(p.socialInstagram || "")}" placeholder="@deinstudio" ${!canEdit ? "disabled" : ""}></div>
              <div class="wb-field"><label for="fkBrTt">TikTok<span class="fk-br-opt">Optional</span></label><input type="text" id="fkBrTt" value="${esc(p.socialTiktok || "")}" placeholder="@deinstudio" ${!canEdit ? "disabled" : ""}></div>
              <div class="wb-field"><label for="fkBrFb">Facebook / YouTube<span class="fk-br-opt">Optional</span></label><input type="text" id="fkBrFb" value="${esc(p.socialFacebook || "")}" placeholder="Kanalname" ${!canEdit ? "disabled" : ""}></div>
            </div>

            <label class="wb-check-row" style="margin:6px 0 10px;">
              <input type="checkbox" id="fkBrSyncBriefkopf" ${p.syncToBriefkopf !== false ? "checked" : ""} ${!canEdit ? "disabled" : ""}>
              <span>Langname, getrennte Adresse &amp; Kontaktdaten automatisch mit Briefkopf (PDF) synchron halten</span>
            </label>
            <div id="fkBrAddrWarn" class="ac-warn-banner" style="display:none;margin-bottom:8px;"></div>
            ${canEdit ? `<button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkBrSaveBtn">Marke &amp; Adresse in Cloud speichern</button>` : ""}
            <div id="fkBrFeedback" style="margin-top:8px;font-size:12.5px;font-weight:700;"></div>
          </div>

          <!-- RECHTE SPALTE: LIVE-VORSCHAU & SCHRITT 4 (BANNER-GALERIE MIT ERSETZEN) -->
          <div class="home-dash-panel" style="margin:0;">
            <h3 style="margin-top:0;">Live-Vorschau (App-Kopf, Briefkopf &amp; C.Map Studio-Karte)</h3>
            <div style="border:1px solid #d1d5db;border-radius:12px;overflow:hidden;margin-bottom:14px;">
              <div style="background:#111827;color:#fff;padding:10px 14px;display:flex;align-items:center;gap:10px;">
                ${bd.primaryUrl ? `<img src="${esc(bd.primaryUrl)}" alt="Hauptbild" style="width:30px;height:30px;object-fit:cover;border-radius:7px;">` : `<div style="width:30px;height:30px;border-radius:7px;background:#dc2626;display:grid;place-items:center;font-weight:900;font-size:12px;">${esc((bd.shortName || "FK").slice(0, 2).toUpperCase())}</div>`}
                <strong style="font-size:14px;">${esc(bd.shortName)}</strong>
                <span style="margin-left:auto;font-size:11px;opacity:.75;">App-Kopf / Chat / C.Map</span>
              </div>
              <div style="padding:12px;background:#f9fafb;">
                ${bd.primaryUrl
                  ? `<img src="${esc(bd.primaryUrl)}" alt="Hauptbild Vorschau" style="width:100%;max-height:145px;object-fit:cover;border-radius:8px;border:1px solid #e5e7eb;margin-bottom:8px;">`
                  : `<div style="height:90px;border-radius:8px;border:1px dashed #cbd5e1;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:12px;margin-bottom:8px;">Noch kein Hauptbild gewählt — lade unten ein Logo oder Banner hoch</div>`}
                <div style="font-size:12px;color:#111827;"><strong>Briefkopf / Rechnung / Impressum:</strong> ${esc(bd.fullLegalName)}</div>
                <div style="font-size:11.5px;color:#4b5563;margin-top:2px;">${esc([bd.address, p.phone, p.email].filter(Boolean).join(" · ") || "Adresse & Kontakt links eintragen")}</div>
              </div>
            </div>

            <h3 style="margin:0 0 6px;">4. Marken-Medien Galerie (${media.length} Medien)</h3>
            <p class="fk-br-help" style="margin-bottom:8px;">Lade beliebig viele Logos, Banner, GIFs oder Fotos hoch. Das gewählte <strong>Hauptbild</strong> (<code>primaryMediaUrl</code>) erscheint live in Android, WebApp, Windows und als Standard-Bild auf Studio-Karten der C.Map. Community-Fotos normaler Nutzer bleiben immer unberührt.</p>
            ${canEdit ? `
              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px;">
                <select id="fkBrMediaType" class="ext-filter-sel" aria-label="Medientyp">
                  <option value="logo">Logo</option>
                  <option value="banner">Banner</option>
                  <option value="gif">GIF</option>
                  <option value="photo">Foto</option>
                </select>
                <input type="text" id="fkBrMediaTitle" placeholder="Titel (optional, z. B. Hauptbanner)" style="flex:1;min-width:140px;">
                <input type="file" id="fkBrMediaFiles" accept="image/*" multiple style="max-width:210px;">
                <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkBrUploadBtn">Hochladen</button>
              </div>
              <input type="file" id="fkBrReplaceFileInput" accept="image/*" style="display:none;">
            ` : ""}
            <div id="fkBrUploadStatus" style="font-size:12px;color:#374151;font-weight:600;margin-bottom:8px;"></div>

            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(175px,1fr));gap:10px;max-height:380px;overflow-y:auto;">
              ${media.length ? media.map((m, idx) => {
                const isPrimary = primary && primary.id === m.id;
                return `
                  <div style="border:2px solid ${isPrimary ? "#dc2626" : "#e5e7eb"};border-radius:10px;padding:8px;background:#fff;">
                    <img src="${esc(m.url)}" alt="${esc(m.title || m.type)}" style="width:100%;height:96px;object-fit:cover;border-radius:6px;display:block;margin-bottom:6px;">
                    <div style="font-size:11.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(m.title || m.fileName || "Medium")}</div>
                    <div style="font-size:10.5px;color:#6b7280;margin-bottom:6px;">Typ: ${esc(String(m.type || "photo").toUpperCase())}${isPrimary ? " · Hauptbild" : ""}</div>
                    ${canEdit ? `
                      <div style="display:flex;gap:4px;flex-wrap:wrap;">
                        <button type="button" class="um-act-btn" data-br-primary="${esc(m.id)}">Hauptbild</button>
                        <button type="button" class="um-act-btn" data-br-replace="${esc(m.id)}">Ersetzen</button>
                        ${idx > 0 ? `<button type="button" class="um-act-btn" data-br-move="${esc(m.id)}" data-br-dir="-1">Hoch</button>` : ""}
                        ${idx < media.length - 1 ? `<button type="button" class="um-act-btn" data-br-move="${esc(m.id)}" data-br-dir="1">Runter</button>` : ""}
                        <button type="button" class="um-act-btn is-danger" data-br-del="${esc(m.id)}">Löschen</button>
                      </div>
                    ` : ""}
                  </div>`;
              }).join("") : `<div style="grid-column:1/-1;padding:18px;text-align:center;color:#6b7280;font-size:12.5px;border:1px dashed #d1d5db;border-radius:10px;">Noch keine Marken-Medien hochgeladen. Wähle oben eine Datei und klicke auf „Hochladen“.</div>`}
            </div>
          </div>
        </div>

        <!-- SCHRITT 5: RECHTSTEXTE (CLOUD-QUELLE FÜR APP, WEBAPP & WINDOWS MEMBER — 0 HARDCODING!) -->
        <div class="home-dash-panel" style="margin-bottom:16px;">
          <div class="home-dash-panel-head" style="margin-bottom:8px;">
            <div>
              <h3 style="margin:0;">5. Rechtstexte (Datenschutz, AGB, Impressum, Widerruf, Hausordnung)</h3>
              <div style="font-size:12px;color:#4b5563;">Quelle: ${esc(state.legalMeta.source)} · Stand: ${esc(formatBerlinDateTime(state.legalMeta.syncedAt))} · Alle Member-Apps und die Webseite lesen diese Texte live (kein Hardcoding mehr).</div>
            </div>
            ${canEdit ? `<button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkBrSaveLegalBtn">Rechtstexte in Cloud speichern</button>` : ""}
          </div>

          ${missingLegal.length ? `
            <div class="ac-warn-banner" role="alert" style="margin-bottom:10px;">
              <strong>Fehlt (${missingLegal.length}):</strong> ${esc(missingLegal.map(d => d.title).join(", "))} – bitte eintragen. Solange ein Text fehlt, sehen Mitglieder ehrlich: „[Text] liegt noch nicht vor – bitte an das Studio wenden“.
            </div>
          ` : ""}
          <div id="fkBrLegalFeedback" style="margin-bottom:8px;font-size:12.5px;font-weight:700;"></div>
          ${legalCardsHtml}
          ${canEdit ? `<div style="margin-top:8px;"><button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkBrSaveLegalBtnBottom">Alle Rechtstexte speichern</button></div>` : ""}
        </div>

        <!-- SCHRITT 6: KARTEN UND API (EINE ZENTRALE EINRICHTUNG DIREKT IN MEIN FITNESSSTUDIO) -->
        <div class="home-dash-panel" id="fkBrMapApiSection" style="margin-bottom:16px;">
          <div class="home-dash-panel-head" style="margin-bottom:8px;">
            <div>
              <h3 style="margin:0;">6. Karten und API (Community Map, Home-Studios-Map &amp; Studio-Karten)</h3>
              <div style="font-size:12px;color:#4b5563;">Einzige zentrale Einrichtung für alle Plattformen (Browser, Windows &amp; Android) · Quelle: <code>admin_config/map_config</code> · Nur Administratoren sichtbar &amp; änderbar.</div>
            </div>
          </div>
          <div id="fkBrEmbeddedMapApiHost"></div>
        </div>

        <!-- SCHRITT 7: ÄNDERUNGS-PROTOKOLL -->
        <div class="home-dash-panel">
          <div class="home-dash-panel-head">
            <h3>7. Änderungs-Protokoll (${state.audits.length})</h3>
            <span style="font-size:12px;color:#4b5563;">Quelle: ${esc(state.auditsMeta.source)} · Stand: ${esc(formatBerlinDateTime(state.auditsMeta.syncedAt))}</span>
          </div>
          <div class="um-table-wrap">
            ${state.audits.length ? `
              <table class="data-table">
                <thead><tr><th>Zeitpunkt</th><th>Admin</th><th>Details</th></tr></thead>
                <tbody>
                  ${state.audits.slice(0, 20).map(a => `
                    <tr>
                      <td style="white-space:nowrap;font-size:12px;">${esc(formatBerlinDateTime(a.timestamp))}</td>
                      <td>${esc(a.actorName || "Admin")}</td>
                      <td style="font-size:12.5px;">${esc(a.details || "")}</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            ` : `<div class="um-empty-state"><p>Noch keine Änderungen protokolliert.</p></div>`}
          </div>
        </div>
      </div>`;

    // Eingebetteten Bereich "Karten und API" direkt in Mein Fitnessstudio rendern
    const mapApiHost = container.querySelector("#fkBrEmbeddedMapApiHost");
    if (mapApiHost && global.FKMapApiSettings && typeof global.FKMapApiSettings.renderSettingsView === "function") {
      global.FKMapApiSettings.renderSettingsView(mapApiHost, {
        currentUser: ctx && ctx.currentUser,
        embedded: true,
        onNavigate: (view) => { if (typeof global.showView === "function") global.showView(view); }
      });
    }

    // =========================================================================
    // EVENT-HANDLER & LIVE-VALIDIERUNG
    // =========================================================================
    const markDirty = kind => {
      if (kind === "legal") state.dirtyLegal = true;
      else state.dirtyBrand = true;
      const badge = container.querySelector("#fkBrSaveStateBadge");
      if (badge) {
        badge.className = "fk-br-dirty-pill";
        badge.textContent = "Ungespeicherte Änderungen – bitte speichern";
      }
    };

    container.querySelector("#fkBrOpenBriefkopfBtn")?.addEventListener("click", () => {
      if (hasUnsavedChanges() && !global.confirm("Es gibt ungespeicherte Änderungen in „Mein Fitnessstudio“. Trotzdem zum Briefkopf wechseln?")) return;
      state.dirtyBrand = false; state.dirtyLegal = false;
      if (typeof global.selectPlatform === "function") global.selectPlatform("inhalte", "inhalte-briefkopf");
    });
    container.querySelector("#fkBrBackStartBtn")?.addEventListener("click", () => {
      if (typeof global.showView === "function") global.showView("home");
    });
    container.querySelector("#fkBrJumpMapApiBtn")?.addEventListener("click", () => {
      const sec = container.querySelector("#fkBrMapApiSection");
      if (sec) {
        sec.scrollIntoView({ behavior: "smooth", block: "start" });
        sec.classList.add("fk-br-highlight");
        setTimeout(() => sec.classList.remove("fk-br-highlight"), 1600);
      }
    });

    // Direkt-Sprung aus "Fehlt noch"-Checkliste
    container.querySelectorAll("[data-jump-field]").forEach(btn => {
      btn.onclick = () => {
        const target = container.querySelector("#" + btn.getAttribute("data-jump-field"));
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "center" });
          target.focus();
          target.classList.add("fk-br-highlight");
          setTimeout(() => target.classList.remove("fk-br-highlight"), 1800);
        }
      };
    });

    // Impressum-Prüfung (nur Vorschläge!)
    container.querySelector("#fkBrScanImprintBtn")?.addEventListener("click", () => {
      const currentWeb = (container.querySelector("#fkBrWeb")?.value || "").trim();
      if (currentWeb) state.profile.website = currentWeb;
      scanWebsiteAndImprint("", currentWeb);
    });
    container.querySelector("#fkBrParseManualImprintBtn")?.addEventListener("click", () => {
      const rawTxt = container.querySelector("#fkBrManualImprintText")?.value || "";
      const currentWeb = (container.querySelector("#fkBrWeb")?.value || "").trim();
      scanWebsiteAndImprint(rawTxt, currentWeb);
    });

    // Vorschlag Übernehmen / Verwerfen (nie automatisch!)
    container.querySelectorAll("[data-sugg-apply]").forEach(btn => {
      btn.onclick = () => {
        const fieldKey = btn.getAttribute("data-sugg-apply");
        const inputId = btn.getAttribute("data-sugg-input");
        const val = btn.getAttribute("data-sugg-val") || "";
        const inp = container.querySelector("#" + inputId);
        if (inp) {
          inp.value = val;
          inp.dispatchEvent(new Event("input", { bubbles: true }));
          inp.dispatchEvent(new Event("change", { bubbles: true }));
        }
        // Feld gefuellt -> Vorschlag verschwindet sofort!
        const wrap = container.querySelector(`[data-sugg-wrap="${fieldKey}"]`);
        if (wrap) wrap.remove();
        markDirty(fieldKey.startsWith("legalUrl_") ? "legal" : "brand");
      };
    });
    container.querySelectorAll("[data-sugg-dismiss]").forEach(btn => {
      btn.onclick = () => {
        const dKey = btn.getAttribute("data-sugg-dismiss");
        state.dismissed[dKey] = true;
        saveDismissed();
        const wrap = btn.closest(".fk-br-sugg");
        if (wrap) wrap.remove();
      };
    });

    const validateFields = () => {
      const comp = (container.querySelector("#fkBrCompany")?.value || "").trim();
      const shortN = (container.querySelector("#fkBrShort")?.value || "").trim();
      const street = (container.querySelector("#fkBrStreet")?.value || "").trim();
      const hnr = (container.querySelector("#fkBrHouseNo")?.value || "").trim();
      const zip = (container.querySelector("#fkBrZip")?.value || "").trim();
      const city = (container.querySelector("#fkBrCity")?.value || "").trim();

      container.querySelector("#fkBrErrCompany")?.classList.toggle("on", !comp);
      container.querySelector("#fkBrErrShort")?.classList.toggle("on", !shortN);
      container.querySelector("#fkBrErrStreet")?.classList.toggle("on", !street);
      container.querySelector("#fkBrErrHouseNo")?.classList.toggle("on", !hnr);
      container.querySelector("#fkBrErrZip")?.classList.toggle("on", zip.length > 0 && !/^\d{5}$/.test(zip));
      container.querySelector("#fkBrErrCity")?.classList.toggle("on", !city);

      const addrIssues = [];
      if (!street) addrIssues.push("Straße fehlt");
      if (!hnr) addrIssues.push("Hausnummer fehlt");
      if (!/^\d{5}$/.test(zip)) addrIssues.push("PLZ muss genau 5 Ziffern haben");
      if (!city) addrIssues.push("Stadt fehlt");
      return { ok: !!comp && !!shortN && (!zip || /^\d{5}$/.test(zip)), addrIssues };
    };

    const updateLivePreviews = () => {
      const comp = (container.querySelector("#fkBrCompany")?.value || "").trim();
      const lf = container.querySelector("#fkBrLegalForm")?.value || "";
      const lfc = (container.querySelector("#fkBrLegalCustom")?.value || "").trim();
      const effLf = lf === "sonstige" ? lfc : lf;
      const sh = (container.querySelector("#fkBrShort")?.value || "").trim() || comp || "FitnessKind";
      const lng = [comp, effLf].filter(Boolean).join(" ").trim() || comp || "FitnessKind";
      const longEl = container.querySelector("#fkBrLiveLong");
      const shortEl = container.querySelector("#fkBrLiveShort");
      if (longEl) longEl.textContent = lng;
      if (shortEl) shortEl.textContent = sh;

      const composed = composeAddress(
        container.querySelector("#fkBrStreet")?.value,
        container.querySelector("#fkBrHouseNo")?.value,
        container.querySelector("#fkBrZip")?.value,
        container.querySelector("#fkBrCity")?.value
      );
      const addrEl = container.querySelector("#fkBrLiveAddress");
      if (addrEl) addrEl.textContent = composed || "Noch unvollständig — bitte die 4 Adressfelder ausfüllen";
    };

    const brandInputs = [
      "#fkBrCompany", "#fkBrLegalForm", "#fkBrLegalCustom", "#fkBrShort",
      "#fkBrStreet", "#fkBrHouseNo", "#fkBrZip", "#fkBrCity",
      "#fkBrPhone", "#fkBrEmail", "#fkBrWeb", "#fkBrDirector", "#fkBrRegister", "#fkBrVat",
      "#fkBrHours", "#fkBrIg", "#fkBrTt", "#fkBrFb", "#fkBrSyncBriefkopf"
    ];
    brandInputs.forEach(sel => {
      const el = container.querySelector(sel);
      if (!el) return;
      el.addEventListener("input", () => {
        markDirty("brand");
        updateLivePreviews();
        // Feld gefuellt -> zugehoeriger Leer-Feld-Vorschlag verschwindet
        const parentField = el.closest(".wb-field");
        if (parentField && String(el.value || "").trim()) {
          const sugg = parentField.querySelector(".fk-br-sugg:not(.is-diff)");
          if (sugg) sugg.remove();
        }
      });
      el.addEventListener("change", () => { markDirty("brand"); updateLivePreviews(); });
    });

    LEGAL_TEXT_DEFS.forEach(def => {
      ["#fkLegalTitle_", "#fkLegalDate_", "#fkLegalActive_", "#fkLegalUrl_", "#fkLegalContent_"].forEach(prefix => {
        const el = container.querySelector(prefix + def.key);
        if (!el) return;
        el.addEventListener("input", () => markDirty("legal"));
        el.addEventListener("change", () => markDirty("legal"));
      });
    });

    const collectFormProfile = (overrideMedia, overridePrimary) => {
      const st = (container.querySelector("#fkBrStreet")?.value || "").trim();
      const hn = (container.querySelector("#fkBrHouseNo")?.value || "").trim();
      const zp = (container.querySelector("#fkBrZip")?.value || "").trim();
      const ct = (container.querySelector("#fkBrCity")?.value || "").trim();
      return {
        companyName: (container.querySelector("#fkBrCompany")?.value || "").trim(),
        legalForm: container.querySelector("#fkBrLegalForm")?.value || "",
        legalFormCustom: (container.querySelector("#fkBrLegalCustom")?.value || "").trim(),
        shortName: (container.querySelector("#fkBrShort")?.value || "").trim(),
        street: st,
        houseNumber: hn,
        zipCode: zp,
        city: ct,
        address: composeAddress(st, hn, zp, ct),
        phone: (container.querySelector("#fkBrPhone")?.value || "").trim(),
        email: (container.querySelector("#fkBrEmail")?.value || "").trim(),
        website: (container.querySelector("#fkBrWeb")?.value || "").trim(),
        managingDirector: (container.querySelector("#fkBrDirector")?.value || "").trim(),
        commercialRegister: (container.querySelector("#fkBrRegister")?.value || "").trim(),
        vatId: (container.querySelector("#fkBrVat")?.value || "").trim(),
        openingHours: (container.querySelector("#fkBrHours")?.value || "").trim(),
        socialInstagram: (container.querySelector("#fkBrIg")?.value || "").trim(),
        socialTiktok: (container.querySelector("#fkBrTt")?.value || "").trim(),
        socialFacebook: (container.querySelector("#fkBrFb")?.value || "").trim(),
        syncToBriefkopf: !!container.querySelector("#fkBrSyncBriefkopf")?.checked,
        mediaItems: overrideMedia !== undefined ? overrideMedia : media,
        primaryMediaId: overridePrimary !== undefined ? overridePrimary : (p.primaryMediaId || "")
      };
    };

    // Speichern: Marke & Adresse
    container.querySelector("#fkBrSaveBtn")?.addEventListener("click", async () => {
      const fb = container.querySelector("#fkBrFeedback");
      const warnEl = container.querySelector("#fkBrAddrWarn");
      const check = validateFields();
      if (!check.ok) {
        if (fb) { fb.style.color = "#b91c1c"; fb.textContent = "Bitte korrigiere die rot markierten Felder (Unternehmensname, Kurzbezeichnung oder 5-stellige PLZ)."; }
        return;
      }
      if (check.addrIssues.length) {
        if (warnEl) {
          warnEl.style.display = "block";
          warnEl.textContent = "Warnung: Die Adresse ist noch unvollständig (" + check.addrIssues.join(", ") + "). Gespeichert wird trotzdem – bitte zeitnah ergänzen.";
        }
      } else if (warnEl) {
        warnEl.style.display = "none";
      }
      try {
        await global.FKCloud.saveBrandProfile(collectFormProfile(), ctx && ctx.currentUser);
        state.dirtyBrand = false;
        state.legacyAddressHint = "";
        state.lastSavedBrandAt = Date.now();
        if (fb) {
          fb.style.color = "#15803d";
          fb.textContent = `Gespeichert & live synchronisiert (${formatBerlinDateTime(state.lastSavedBrandAt)}).`;
        }
        rerenderIfActive();
      } catch (err) {
        if (fb) { fb.style.color = "#b91c1c"; fb.textContent = "Speichern fehlgeschlagen: " + String((err && err.message) || err); }
      }
    });

    // Speichern: Rechtstexte
    const saveAllLegal = async () => {
      const fb = container.querySelector("#fkBrLegalFeedback");
      const map = {};
      LEGAL_TEXT_DEFS.forEach(def => {
        map[def.key] = {
          key: def.key,
          title: (container.querySelector("#fkLegalTitle_" + def.key)?.value || def.title).trim(),
          versionDate: (container.querySelector("#fkLegalDate_" + def.key)?.value || "").trim(),
          active: !!container.querySelector("#fkLegalActive_" + def.key)?.checked,
          webUrl: (container.querySelector("#fkLegalUrl_" + def.key)?.value || "").trim(),
          content: (container.querySelector("#fkLegalContent_" + def.key)?.value || "").trim(),
          updatedAt: Date.now()
        };
      });
      try {
        await global.FKCloud.saveLegalTexts(map, ctx && ctx.currentUser);
        state.dirtyLegal = false;
        state.lastSavedLegalAt = Date.now();
        if (fb) {
          fb.style.color = "#15803d";
          fb.textContent = `Rechtstexte erfolgreich gespeichert und sofort live in App, WebApp & Windows (${formatBerlinDateTime(state.lastSavedLegalAt)}).`;
        }
        rerenderIfActive();
      } catch (err) {
        if (fb) { fb.style.color = "#b91c1c"; fb.textContent = "Rechtstexte speichern fehlgeschlagen: " + String((err && err.message) || err); }
      }
    };
    container.querySelector("#fkBrSaveLegalBtn")?.addEventListener("click", saveAllLegal);
    container.querySelector("#fkBrSaveLegalBtnBottom")?.addEventListener("click", saveAllLegal);

    // Galerie: Hochladen
    container.querySelector("#fkBrUploadBtn")?.addEventListener("click", async () => {
      const inp = container.querySelector("#fkBrMediaFiles");
      const stEl = container.querySelector("#fkBrUploadStatus");
      const files = inp && inp.files ? Array.from(inp.files) : [];
      if (!files.length) {
        if (stEl) { stEl.style.color = "#b91c1c"; stEl.textContent = "Bitte mindestens eine Bild- oder GIF-Datei wählen."; }
        return;
      }
      const mType = container.querySelector("#fkBrMediaType")?.value || "photo";
      const title = (container.querySelector("#fkBrMediaTitle")?.value || "").trim();
      const nextMedia = media.slice();
      let nextPrimary = p.primaryMediaId || "";
      try {
        for (let i = 0; i < files.length; i++) {
          if (stEl) { stEl.style.color = "#374151"; stEl.textContent = `Lade Datei ${i + 1} von ${files.length} hoch...`; }
          const up = await global.FKCloud.uploadBrandMedia(files[i], mType);
          const item = {
            id: "bm_" + Date.now() + "_" + i,
            type: mType,
            title: title || files[i].name,
            fileName: up.fileName || files[i].name,
            url: up.url,
            storagePath: up.storagePath || "",
            order: nextMedia.length,
            createdAt: Date.now()
          };
          nextMedia.push(item);
          if (!nextPrimary) nextPrimary = item.id;
        }
        await global.FKCloud.saveBrandProfile(collectFormProfile(nextMedia, nextPrimary), ctx && ctx.currentUser);
        state.dirtyBrand = false;
        if (stEl) { stEl.style.color = "#15803d"; stEl.textContent = `${files.length} Datei(en) hochgeladen — Hauptbild & Galerie sind sofort live.`; }
      } catch (err) {
        if (stEl) { stEl.style.color = "#b91c1c"; stEl.textContent = "Upload fehlgeschlagen: " + String((err && err.message) || err); }
      }
    });

    // Galerie: Ersetzen (Aufgabe 2 — behält ID, Reihenfolge, Hauptbild-Status, Typ & löscht alte Storage-Datei!)
    let replaceTargetId = "";
    const replaceInput = container.querySelector("#fkBrReplaceFileInput");
    if (replaceInput) {
      replaceInput.onchange = async () => {
        const file = replaceInput.files && replaceInput.files[0];
        const stEl = container.querySelector("#fkBrUploadStatus");
        if (!file || !replaceTargetId) return;
        const oldIdx = media.findIndex(x => x.id === replaceTargetId);
        if (oldIdx < 0) return;
        const oldItem = media[oldIdx];
        try {
          if (stEl) { stEl.style.color = "#374151"; stEl.textContent = `Ersetze „${oldItem.title || oldItem.fileName}“...`; }
          const up = await global.FKCloud.uploadBrandMedia(file, oldItem.type || "photo");
          const updatedItem = Object.assign({}, oldItem, {
            url: up.url,
            storagePath: up.storagePath || "",
            fileName: up.fileName || file.name,
            updatedAt: Date.now()
          });
          const nextMedia = media.slice();
          nextMedia[oldIdx] = updatedItem;
          await global.FKCloud.saveBrandProfile(collectFormProfile(nextMedia, p.primaryMediaId || ""), ctx && ctx.currentUser);
          // Alte Storage-Datei nach erfolgreichem Speichern aufraeumen
          if (oldItem.storagePath && oldItem.storagePath !== updatedItem.storagePath) {
            await global.FKCloud.deleteBrandMedia(oldItem.storagePath);
          }
          state.dirtyBrand = false;
          if (stEl) { stEl.style.color = "#15803d"; stEl.textContent = `Medium „${updatedItem.title || updatedItem.fileName}“ ersetzt und sofort live aktualisiert.`; }
        } catch (err) {
          if (stEl) { stEl.style.color = "#b91c1c"; stEl.textContent = "Ersetzen fehlgeschlagen: " + String((err && err.message) || err); }
        } finally {
          replaceTargetId = "";
          replaceInput.value = "";
        }
      };
    }

    container.querySelectorAll("[data-br-replace]").forEach(btn => {
      btn.onclick = () => {
        replaceTargetId = btn.getAttribute("data-br-replace") || "";
        if (replaceInput) replaceInput.click();
      };
    });

    container.querySelectorAll("[data-br-primary]").forEach(btn => {
      btn.onclick = async () => {
        const stEl = container.querySelector("#fkBrUploadStatus");
        try {
          await global.FKCloud.saveBrandProfile(collectFormProfile(media, btn.getAttribute("data-br-primary")), ctx && ctx.currentUser);
          state.dirtyBrand = false;
          if (stEl) { stEl.style.color = "#15803d"; stEl.textContent = "Neues Hauptbild gesetzt und live synchronisiert."; }
        } catch (err) {
          if (stEl) { stEl.style.color = "#b91c1c"; stEl.textContent = "Fehler beim Setzen des Hauptbilds: " + String((err && err.message) || err); }
        }
      };
    });

    container.querySelectorAll("[data-br-move]").forEach(btn => {
      btn.onclick = async () => {
        const id = btn.getAttribute("data-br-move");
        const dir = Number(btn.getAttribute("data-br-dir") || 0);
        const list = media.slice();
        const idx = list.findIndex(x => x.id === id);
        const swap = idx + dir;
        if (idx < 0 || swap < 0 || swap >= list.length) return;
        const tmp = list[idx]; list[idx] = list[swap]; list[swap] = tmp;
        list.forEach((it, i) => { it.order = i; });
        try {
          await global.FKCloud.saveBrandProfile(collectFormProfile(list), ctx && ctx.currentUser);
          state.dirtyBrand = false;
        } catch (err) {
          const stEl = container.querySelector("#fkBrUploadStatus");
          if (stEl) { stEl.style.color = "#b91c1c"; stEl.textContent = "Reihenfolge-Fehler: " + String((err && err.message) || err); }
        }
      };
    });

    container.querySelectorAll("[data-br-del]").forEach(btn => {
      btn.onclick = async () => {
        const id = btn.getAttribute("data-br-del");
        const found = media.find(x => x.id === id);
        const stEl = container.querySelector("#fkBrUploadStatus");
        try {
          if (found && found.storagePath) await global.FKCloud.deleteBrandMedia(found.storagePath);
          const nextList = media.filter(x => x.id !== id).map((it, i) => Object.assign({}, it, { order: i }));
          const nextPrim = p.primaryMediaId === id ? (nextList[0] ? nextList[0].id : "") : (p.primaryMediaId || "");
          await global.FKCloud.saveBrandProfile(collectFormProfile(nextList, nextPrim), ctx && ctx.currentUser);
          state.dirtyBrand = false;
          if (stEl) { stEl.style.color = "#15803d"; stEl.textContent = "Medium gelöscht und Galerie aktualisiert."; }
        } catch (err) {
          if (stEl) { stEl.style.color = "#b91c1c"; stEl.textContent = "Löschen fehlgeschlagen: " + String((err && err.message) || err); }
        }
      };
    });
  }

  // Warnung beim Schliessen des Tabs mit ungespeicherten Aenderungen
  if (typeof global.addEventListener === "function") {
    global.addEventListener("beforeunload", e => {
      if (hasUnsavedChanges()) {
        e.preventDefault();
        e.returnValue = "";
      }
    });
  }

  global.FKBrandHub = {
    LEGAL_FORMS,
    LEGAL_TEXT_DEFS,
    startListeners,
    renderBrandHubView,
    getBrandDisplay,
    getMissingLegalTexts,
    getMissingChecklist,
    composeAddress,
    splitLegacyAddress,
    hasUnsavedChanges,
    clearUnsavedFlags() { state.dirtyBrand = false; state.dirtyLegal = false; },
    applyLiveBrandToUi
  };
})(window);
