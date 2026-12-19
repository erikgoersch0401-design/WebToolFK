(function (global) {
  "use strict";

  /**
   * Studio Manager -> Einstellungen -> Karten & API (Aufgabe 10)
   * Idiotensicherer 5-Schritte-Assistent fuer den im Code festgestellten Kartenanbieter:
   * CARTO Basemaps (basemaps.cartocdn.com, Raster-Kacheln dark_all mit ?key=...).
   * - Nur Admins sehen und aendern den Schluessel.
   * - Schluessel landet ausschliesslich in admin_config/map_config (niemals im Repo/Chat/README/Audit-Log).
   * - Echter Live-Kacheltest inkl. Wasserzeichen-Erkennung (ETag wm- + Dual-Tile-Byte-Vergleich).
   */

  const PROVIDER_ID = "carto";
  const PROVIDER_NAME = "CARTO Basemaps";
  const PROVIDER_URL = "https://carto.com/basemaps/apikey/";
  const ANDROID_PACKAGE_NAME = "com.example.fitnesskindv6";
  const ANDROID_RELEASE_CERT_SHA256 = "bb54247a7c1f68478ae632dbd46b73572156cecac016707c2aad5a0ad370b49f";

  const state = {
    config: {
      provider: PROVIDER_ID,
      providerLabel: PROVIDER_NAME,
      apiKey: "",
      apiKeyMasked: "",
      configured: false,
      lastTestOk: false,
      lastTestMessage: "",
      lastTestedAt: 0,
      unrestrictedWarningAck: false,
      updatedAt: 0,
      updatedBy: "",
      source: "Noch nicht geladen"
    },
    loaded: false,
    listenerError: "",
    syncedAt: 0,
    unsub: null,
    testing: false,
    previewBlobUrl: "",
    lastLiveTest: null,
    mountedContainer: null,
    mountedCtx: null
  };

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatBerlin(ts) {
    if (!ts) return "Noch nicht geprüft";
    try {
      const d = new Date(Number(ts));
      if (isNaN(d.getTime())) return "Noch nicht geprüft";
      return d.toLocaleString("de-DE", {
        timeZone: "Europe/Berlin",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      }) + " Uhr (MEZ)";
    } catch (_) {
      return "Unbekannt";
    }
  }

  const STRICT_ADMIN_ROLES = new Set(["admin", "studio_admin", "owner", "superadmin", "inhaber", "geschaeftsfuehrer", "leitung"]);

  function isAdminUser(user) {
    if (!user || typeof user !== "object") return false;
    if (user.isAdmin === true) return true;
    if (user.permissions && user.permissions.admin === true) return true;
    const role = String(user.role || "").trim().toLowerCase();
    if (role === "staff" || role === "member" || role === "user" || role === "kunde" || role === "guest") return false;
    return STRICT_ADMIN_ROLES.has(role);
  }

  function validateKeyFormat(raw) {
    const k = String(raw || "").trim();
    if (!k) return { ok: false, msg: "Bitte zuerst den CARTO Basemaps API-Key einfügen." };
    if (/\s/.test(k)) return { ok: false, msg: "Der Schlüssel darf keine Leerzeichen oder Zeilenumbrüche enthalten." };
    if (/^https?:\/\//i.test(k)) return { ok: false, msg: "Das ist eine Internetadresse, kein API-Key. Bitte nur den Schlüssel aus der E-Mail einfügen." };
    if (k.length < 10) return { ok: false, msg: "Der Schlüssel wirkt zu kurz (mindestens 10 Zeichen erwartet)." };
    if (k.length > 512) return { ok: false, msg: "Der Schlüssel ist zu lang (max. 512 Zeichen)." };
    if (/[<>\"'`]/.test(k)) return { ok: false, msg: "Ungültige Sonderzeichen im Schlüssel erkannt." };
    return { ok: true, msg: "Format sieht gültig aus (bereit für Speichern & Live-Kacheltest)." };
  }

  function startListener() {
    if (state.unsub || !global.FKCloud || typeof global.FKCloud.subscribeMapConfig !== "function") return;
    state.unsub = global.FKCloud.subscribeMapConfig(
      (cfg, meta) => {
        state.config = cfg;
        state.loaded = true;
        state.listenerError = "";
        state.syncedAt = (meta && meta.syncedAt) || Date.now();
        notifyGlobalStatusListeners();
        if (state.mountedContainer && state.mountedContainer.isConnected) {
          renderSettingsView(state.mountedContainer, state.mountedCtx);
        }
      },
      err => {
        state.listenerError = "Cloud-Listener-Fehler (admin_config/map_config): " + String((err && err.message) || err);
        if (state.mountedContainer && state.mountedContainer.isConnected) {
          renderSettingsView(state.mountedContainer, state.mountedCtx);
        }
      }
    );
  }

  function notifyGlobalStatusListeners() {
    try {
      global.dispatchEvent(new CustomEvent("fk:map-config-updated", { detail: getStatusSummary() }));
    } catch (_) {}
  }

  function getStatusSummary() {
    const c = state.config || {};
    const active = !!c.configured && !!c.lastTestOk;
    const configuredUntested = !!c.configured && !c.lastTestOk;
    let label = "Karten-API: nicht eingerichtet – im Studio Manager unter Mein Fitnessstudio → Karten & API einrichten";
    if (active) {
      label = `Karten-API: aktiv (${c.providerLabel || PROVIDER_NAME}), zuletzt geprüft ${formatBerlin(c.lastTestedAt || c.updatedAt)}${c.unrestrictedWarningAck ? "" : " · Warnung: Einschränkung noch offen"}`;
    } else if (configuredUntested) {
      label = `Karten-API: Schlüssel hinterlegt (${c.apiKeyMasked || "maskiert"}), aber Test fehlgeschlagen/offen – bitte unter Mein Fitnessstudio → Karten & API prüfen`;
    }
    return {
      provider: c.provider || PROVIDER_ID,
      providerLabel: c.providerLabel || PROVIDER_NAME,
      configured: !!c.configured,
      active,
      apiKeyMasked: c.apiKeyMasked || "",
      lastTestOk: !!c.lastTestOk,
      lastTestMessage: c.lastTestMessage || "",
      lastTestedAt: c.lastTestedAt || 0,
      unrestrictedWarningAck: !!c.unrestrictedWarningAck,
      updatedAt: c.updatedAt || 0,
      source: c.source || "Cloud (admin_config/map_config)",
      label
    };
  }

  /**
   * Fuehrt einen ECHTEN Zwei-Kachel-Test gegen CARTO Basemaps aus:
   * - Prueft HTTP-Status (401/403 Einschraenkung/ungueltig, 429 Kontingent)
   * - Prueft ETag auf "wm-" (CARTOs Wasserzeichen "API KEY REQUIRED")
   * - Vergleicht Stadt-Kachel (Koblenz 12/2140/1377) vs. Ozean-Kachel (6/25/24):
   *   Ein echter Kartendienst liefert nie dieselben Bytes fuer Stadt & Ozean!
   */
  async function runLiveCartoTileTest(apiKey) {
    const cleanKey = String(apiKey || "").trim();
    const testedAt = Date.now();
    if (!cleanKey) {
      return {
        ok: false,
        code: "missing_key",
        message: "Kein Karten-API-Key eingetragen. Bitte zuerst einen kostenlosen Schlüssel bei CARTO Basemaps holen und oben einfügen.",
        testedAt,
        previewBlobUrl: ""
      };
    }

    const bust = Date.now();
    const cityUrl = `https://a.basemaps.cartocdn.com/dark_all/12/2140/1377.png?key=${encodeURIComponent(cleanKey)}&_t=${bust}`;
    const oceanUrl = `https://b.basemaps.cartocdn.com/dark_all/6/25/24.png?key=${encodeURIComponent(cleanKey)}&_t=${bust}`;

    try {
      const [rCity, rOcean] = await Promise.all([
        fetch(cityUrl, { mode: "cors", cache: "no-store" }),
        fetch(oceanUrl, { mode: "cors", cache: "no-store" })
      ]);

      if (rCity.status === 401 || rCity.status === 403 || rOcean.status === 401 || rOcean.status === 403) {
        return {
          ok: false,
          code: "forbidden",
          message: `Einschränkung blockiert diese App/Domain oder Schlüssel ist ungültig (HTTP ${rCity.status}). Nächster Schritt: Schlüssel prüfen oder diese Domain (${global.location && global.location.host ? global.location.host : "aktueller Host"}) bei CARTO unter „Allowed Referer hosts“ freigeben.`,
          testedAt,
          previewBlobUrl: ""
        };
      }
      if (rCity.status === 429 || rOcean.status === 429) {
        return {
          ok: false,
          code: "quota",
          message: "Kontingent beim Anbieter erschöpft (HTTP 429). Nächster Schritt: Monatsverbrauch im CARTO-Dashboard prüfen.",
          testedAt,
          previewBlobUrl: ""
        };
      }
      if (!rCity.ok) {
        return {
          ok: false,
          code: "http_error",
          message: `CARTO Basemaps antwortete mit Fehler HTTP ${rCity.status}. Bitte Schlüssel prüfen und erneut testen.`,
          testedAt,
          previewBlobUrl: ""
        };
      }

      const etagCity = String(rCity.headers.get("etag") || "").toLowerCase();
      const etagOcean = String(rOcean.headers.get("etag") || "").toLowerCase();
      const [bufCity, bufOcean] = await Promise.all([rCity.arrayBuffer(), rOcean.arrayBuffer()]);
      const b1 = new Uint8Array(bufCity);
      const b2 = new Uint8Array(bufOcean);

      let identicalBytes = b1.length === b2.length && b1.length > 0;
      if (identicalBytes) {
        for (let i = 0; i < b1.length; i++) {
          if (b1[i] !== b2[i]) { identicalBytes = false; break; }
        }
      }

      const isWatermark = etagCity.includes("wm-") || etagOcean.includes("wm-") || identicalBytes;
      if (isWatermark) {
        return {
          ok: false,
          code: "watermark_rejected",
          message: "Schlüssel falsch oder nicht akzeptiert: CARTO liefert weiterhin das Wasserzeichen „API KEY REQUIRED“ statt echter Straßen. Nächster Schritt: Schlüssel aus der CARTO-E-Mail komplett neu kopieren (ohne Leerzeichen) und erneut testen.",
          testedAt,
          previewBlobUrl: ""
        };
      }

      if (b1.length < 300) {
        return {
          ok: false,
          code: "empty_tile",
          message: "Testkachel war leer oder unvollständig. Bitte Verbindung prüfen und erneut testen.",
          testedAt,
          previewBlobUrl: ""
        };
      }

      const blob = new Blob([bufCity], { type: "image/png" });
      const previewBlobUrl = URL.createObjectURL(blob);
      return {
        ok: true,
        code: "ok",
        message: `Karte lädt: Echte Straßenkarte von ${PROVIDER_NAME} erfolgreich empfangen (${b1.length} Bytes, kein Wasserzeichen). Alle Karten in WebTool, WebApp, Windows & Android übernehmen den Schlüssel live.`,
        testedAt,
        previewBlobUrl
      };
    } catch (err) {
      return {
        ok: false,
        code: "network_error",
        message: "Verbindung zu CARTO Basemaps fehlgeschlagen (" + String((err && err.message) || "Netzwerkfehler") + "). Bitte Internetverbindung prüfen und erneut testen.",
        testedAt,
        previewBlobUrl: ""
      };
    }
  }

  async function copyTextSafe(text, btn) {
    try {
      await navigator.clipboard.writeText(text);
      if (btn) {
        const prev = btn.textContent;
        btn.textContent = "Kopiert";
        setTimeout(() => { btn.textContent = prev; }, 1600);
      }
    } catch (_) {
      window.prompt("Wert zum Kopieren markieren (Strg+C):", text);
    }
  }

  function renderSettingsView(container, ctx) {
    if (!container) return;
    startListener();
    state.mountedContainer = container;
    state.mountedCtx = ctx || {};

    const embedded = !!(ctx && ctx.embedded);
    const canEdit = isAdminUser(ctx && ctx.currentUser);
    const c = state.config || {};
    const status = getStatusSummary();
    const authSt = (global.FKCloud && typeof global.FKCloud.getFirebaseAuthStatus === "function")
      ? global.FKCloud.getFirebaseAuthStatus()
      : { sdkLoaded: false, signedIn: false, lastAuthAttemptError: "" };
    const hostVal = (global.location && global.location.host) ? global.location.host : "deine-domain.de";
    const brandWeb = (global.FKBrandHub && typeof global.FKBrandHub.getBrandDisplay === "function")
      ? (global.FKBrandHub.getBrandDisplay().website || "") : "";
    let brandHost = "";
    try { if (brandWeb) brandHost = new URL(brandWeb.startsWith("http") ? brandWeb : "https://" + brandWeb).host; } catch (_) {}

    const statusBg = status.active ? "#ecfdf5" : "#fef2f2";
    const statusBorder = status.active ? "#86efac" : "#fca5a5";
    const statusColor = status.active ? "#166534" : "#991b1b";

    container.innerHTML = `
      <div class="fk-map-api-wrap" style="text-align:left;${embedded ? "" : "max-width:1060px;margin:0 auto;padding:6px 4px 30px;"}">
        ${!embedded ? `
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
            <div>
              <h2 style="margin:0 0 4px;font-size:22px;">Karten und API</h2>
              <div style="font-size:12.5px;color:#475569;">
                Zentrale, sichere Einrichtung des Karten-API-Keys für Community Map (C.Map), Home-Studios-Map und Studio-Karten in Browser, Windows &amp; Android.
              </div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="toggle-btn" id="fkMapApiOpenTestMap">Zur Studio- &amp; Heatmap-Karte</button>
              <button type="button" class="toggle-btn" id="fkMapApiBackBrand">Zu Mein Fitnessstudio</button>
            </div>
          </div>
        ` : `
          <div style="display:flex;justify-content:flex-end;margin-bottom:10px;">
            <button type="button" class="toggle-btn" id="fkMapApiOpenTestMap">Zur Studio- &amp; Heatmap-Karte</button>
          </div>
        `}

        ${state.listenerError ? `<div role="alert" style="margin-bottom:12px;padding:10px 14px;border-radius:10px;background:#fef2f2;border:1px solid #fca5a5;color:#991b1b;font-size:13px;font-weight:600;">${esc(state.listenerError)}</div>` : ""}

        ${!canEdit ? `
          <div style="padding:14px;border-radius:12px;border:1px solid #fca5a5;background:#fef2f2;color:#991b1b;font-size:13px;font-weight:600;">
            Zugriff gesperrt: Nur angemeldete Administratoren können die Karten-API-Einrichtung einsehen, ändern oder löschen. Mitarbeiter (Staff), Mitglieder und unangemeldete Nutzer haben keinen Zugriff.
          </div>
        ` : `
          <!-- Ehrliche Live-Statuskarte -->
          <div style="padding:14px 16px;border-radius:12px;background:${statusBg};border:1px solid ${statusBorder};color:${statusColor};margin-bottom:14px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
              <div style="font-size:15px;font-weight:800;">
                ${status.active ? "Status: Aktiv — Karte lädt ohne Wasserzeichen" : (c.configured ? "Status: Schlüssel gespeichert — Test fehlgeschlagen oder ausstehend" : "Status: Nicht eingerichtet — Karte zeigt ohne Schlüssel kein Straßenbild")}
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <span style="font-size:11.5px;font-weight:700;padding:3px 9px;border-radius:999px;background:rgba(255,255,255,.75);border:1px solid ${statusBorder};">
                  Anbieter im Code: ${esc(PROVIDER_NAME)}
                </span>
                ${c.configured && !c.unrestrictedWarningAck ? `<span style="font-size:11.5px;font-weight:800;padding:3px 9px;border-radius:999px;background:#fef3c7;border:1px solid #f59e0b;color:#92400e;">Warnung: Anbieter-Einschränkung noch nicht bestätigt</span>` : ""}
              </div>
            </div>
            <div style="margin-top:6px;font-size:12.5px;line-height:1.5;">
              <div><strong>Gespeicherter Schlüssel:</strong> ${c.configured ? `<code>${esc(c.apiKeyMasked || "maskiert")}</code> (maskiert, nie im Klartext in Logs)` : "Noch keiner hinterlegt"}</div>
              <div><strong>Letzte Prüfung:</strong> ${esc(formatBerlin(c.lastTestedAt || c.updatedAt))} · <strong>Testergebnis:</strong> ${esc(c.lastTestMessage || "Noch nicht getestet")}</div>
              <div><strong>Quelle:</strong> ${esc(c.source)} · <strong>Synchronisiert:</strong> ${esc(formatBerlin(state.syncedAt || c.updatedAt))}</div>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;align-items:start;">
            <!-- LINKE SPALTE: SCHRITT-FUER-SCHRITT-ASSISTENT -->
            <div class="home-dash-panel" style="margin:0;padding:16px;border:1px solid #e2e8f0;border-radius:12px;background:#fff;">
              <h3 style="margin:0 0 8px;font-size:16px;">Schritt 1 · Warum die Karte schwarz mit „API KEY REQUIRED“ war</h3>
              <p style="margin:0 0 14px;font-size:13px;color:#334155;line-height:1.5;">
                Unsere C.Map und die Registrierungskarte nutzen <strong>${esc(PROVIDER_NAME)}</strong> (<code>basemaps.cartocdn.com</code>).
                CARTO verlangt dafür einen kostenlosen API-Key — ohne Schlüssel liefert CARTO nur das Wasserzeichen „API KEY REQUIRED“.
              </p>

              <h3 style="margin:0 0 8px;font-size:16px;">Schritt 2 · Kostenlosen Schlüssel beim Anbieter holen</h3>
              <p style="margin:0 0 8px;font-size:13px;color:#334155;line-height:1.5;">
                Kein CARTO-Konto und keine Kreditkarte nötig (kostenlos bis 1 Mio. gewerbliche bzw. 5 Mio. private Kachel-Abrufe pro Monat):
              </p>
              <ol style="margin:0 0 10px;padding-left:20px;font-size:12.5px;color:#334155;line-height:1.55;">
                <li>Unten auf <strong>„Schlüssel beim Anbieter holen“</strong> klicken (öffnet CARTO in neuem Tab).</li>
                <li>E-Mail-Adresse eintragen, Nutzung wählen und Bedingungen bestätigen.</li>
                <li>Schlüssel aus der E-Mail kopieren und unten in Schritt 3 einfügen.</li>
              </ol>
              <a href="${PROVIDER_URL}" target="_blank" rel="noopener noreferrer" class="onboarding-btn-secondary" style="display:inline-flex;align-items:center;gap:8px;text-decoration:none;margin-bottom:16px;">
                Schlüssel beim Anbieter holen (CARTO Basemaps)
              </a>

              <h3 style="margin:0 0 8px;font-size:16px;">Schritt 3 · Karten-API-Key einfügen (ein Schlüssel für alle Plattformen)</h3>
              <div class="wb-field" style="margin-bottom:10px;">
                <label for="fkMapApiKeyInput" style="display:flex;align-items:center;gap:6px;font-weight:700;font-size:13px;margin-bottom:4px;">
                  <span>Karten-API-Key hier einfügen</span>
                  <span style="font-size:10.5px;padding:2px 6px;border-radius:999px;background:#fee2e2;color:#991b1b;">Pflicht</span>
                </label>
                <div style="display:flex;gap:6px;align-items:center;">
                  <input type="password" id="fkMapApiKeyInput" value="${esc(c.apiKey || "")}" placeholder="z. B. carto_abc123XYZ... (ohne Leerzeichen)" autocomplete="off" spellcheck="false" style="flex:1;padding:9px 11px;border:1px solid #cbd5e1;border-radius:8px;font-family:monospace;font-size:13px;">
                  <button type="button" class="toggle-btn" id="fkMapApiPasteBtn" title="Aus Zwischenablage einfügen">Einfügen</button>
                  <button type="button" class="toggle-btn" id="fkMapApiEyeBtn" aria-label="Schlüssel anzeigen" title="Anzeigen / Verbergen">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>
                  </button>
                </div>
                <div id="fkMapApiFormatHint" style="margin-top:5px;font-size:12px;color:#475569;">
                  Erscheint live auf C.Map, Home-Studios-Map, Join-Karte und Studio-Karten (Android, WebApp, Windows &amp; Studio Manager). Wird in <code>admin_config/map_config</code> gespeichert, niemals in Git/README/Logs.
                </div>
              </div>

              <!-- GEHÄRTETER PFLICHTSCHRITT: ANBIETER-EINSCHRÄNKUNG -->
              <div style="padding:11px 12px;border-radius:10px;border:1px solid ${c.unrestrictedWarningAck ? "#86efac" : "#f59e0b"};background:${c.unrestrictedWarningAck ? "#f0fdf4" : "#fffbeb"};margin-bottom:12px;">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
                  <strong style="font-size:13px;color:#1e293b;">Pflichtschritt · Anbieter-Einschränkung (Schutz gegen Fremdnutzung)</strong>
                  <span style="font-size:10.5px;font-weight:800;padding:2px 7px;border-radius:999px;background:#fee2e2;color:#991b1b;">Pflicht</span>
                </div>
                <div style="font-size:12px;color:#334155;line-height:1.45;margin-bottom:8px;">
                  Da der Karten-Key technisch im Client (WebApp/Android) geladen wird, <strong>muss</strong> er beim Anbieter auf deine eigene Domain und dein Android-Paket eingeschränkt werden (Werte rechts kopierbar).
                </div>
                <label style="display:flex;align-items:flex-start;gap:8px;font-size:12.5px;font-weight:700;color:#1e293b;cursor:pointer;">
                  <input type="checkbox" id="fkMapApiRestrictAck" ${c.unrestrictedWarningAck ? "checked" : ""}>
                  <span>Ich habe den Schlüssel beim Anbieter auf meine Domain / Android-App (<code>${esc(ANDROID_PACKAGE_NAME)}</code>) eingeschränkt.</span>
                </label>
                <div id="fkMapApiUnrestrictedWarn" style="display:${c.unrestrictedWarningAck ? "none" : "block"};margin-top:8px;padding:8px 10px;border-radius:8px;background:#fef2f2;border:1px solid #fca5a5;color:#991b1b;font-size:12px;font-weight:600;">
                  Warnung: Einschränkung noch nicht bestätigt! Ohne Domain-/Paket-Einschränkung kann ein fremder Dritter dein Kontingent mitnutzen. Bitte rechts die Werte kopieren, im CARTO-Dashboard eintragen und oben abhaken.
                </div>
              </div>

              <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                <button type="button" class="onboarding-btn-primary wt-preview-btn" id="fkMapApiSaveTestBtn" ${state.testing ? "disabled" : ""}>
                  ${state.testing ? "Speichere &amp; prüfe Testkarte…" : "Speichern und Karte testen"}
                </button>
                <button type="button" class="toggle-btn" id="fkMapApiForceSaveBtn" style="display:none;color:#92400e;border-color:#f59e0b;background:#fffbeb;font-size:12px;">
                  Trotzdem vorläufig ohne Einschränkung speichern
                </button>
                ${c.configured ? `<button type="button" class="toggle-btn" id="fkMapApiDeleteBtn" style="color:#b91c1c;border-color:#fca5a5;">Schlüssel löschen</button>` : ""}
              </div>
              <div id="fkMapApiFeedback" role="alert" style="margin-top:10px;font-size:12.5px;font-weight:700;line-height:1.45;"></div>
            </div>

            <!-- RECHTE SPALTE: LIVE-TESTKARTE, EINSCHRAENKUNGEN & CLOUD-RULES-STATUS -->
            <div class="home-dash-panel" style="margin:0;padding:16px;border:1px solid #e2e8f0;border-radius:12px;background:#fff;">
              <h3 style="margin:0 0 8px;font-size:16px;">Schritt 4 · Live-Testkarte (echte Straßen-Prüfung)</h3>
              <div style="font-size:12px;color:#475569;margin-bottom:10px;">
                Beim Klick auf <strong>„Speichern und Karte testen“</strong> lädt der Studio Manager eine echte Straßenkachel (Koblenz) und prüft automatisch auf HTTP-Fehler &amp; das „API KEY REQUIRED“-Wasserzeichen.
              </div>
              <div id="fkMapApiPreviewBox" style="height:190px;border-radius:10px;border:1px solid #1e293b;background:#0b1120;display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative;margin-bottom:14px;">
                ${state.previewBlobUrl ? `
                  <img src="${esc(state.previewBlobUrl)}" alt="CARTO Live-Testkachel" style="width:100%;height:100%;object-fit:cover;">
                  <div style="position:absolute;bottom:8px;left:8px;right:8px;background:rgba(6,78,59,.92);color:#ecfdf5;font-size:11.5px;font-weight:700;padding:5px 9px;border-radius:7px;">
                    Karte lädt — echte CARTO Basemaps Kachel (© CARTO · © OpenStreetMap)
                  </div>
                ` : `
                  <div style="padding:16px;text-align:center;color:#94a3b8;font-size:12.5px;line-height:1.5;">
                    ${status.active
                      ? "Schlüssel ist aktiv. Klicke links auf „Speichern und Karte testen“, um eine frische Testkachel anzuzeigen."
                      : "Noch keine erfolgreiche Testkachel geladen. Schlüssel links einfügen und „Speichern und Karte testen“ klicken."}
                  </div>
                `}
              </div>

              <h3 style="margin:0 0 8px;font-size:16px;">Schritt 5 · Werte für Anbieter-Einschränkung (1-Klick Kopieren)</h3>
              <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px;">
                <div style="padding:9px 11px;border-radius:9px;border:1px solid #e2e8f0;background:#f8fafc;">
                  <div style="font-size:11px;font-weight:700;color:#475569;">Web / Browser Referer-Host (aktuell)</div>
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:3px;">
                    <code style="font-size:12px;word-break:break-all;">${esc(hostVal)}</code>
                    <button type="button" class="toggle-btn" data-copy-val="${esc(hostVal)}" style="padding:3px 9px;font-size:11.5px;">Kopieren</button>
                  </div>
                </div>
                ${brandHost && brandHost !== hostVal ? `
                  <div style="padding:9px 11px;border-radius:9px;border:1px solid #e2e8f0;background:#f8fafc;">
                    <div style="font-size:11px;font-weight:700;color:#475569;">Studio-Website Domain (aus Mein Fitnessstudio)</div>
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:3px;">
                      <code style="font-size:12px;word-break:break-all;">${esc(brandHost)}</code>
                      <button type="button" class="toggle-btn" data-copy-val="${esc(brandHost)}" style="padding:3px 9px;font-size:11.5px;">Kopieren</button>
                    </div>
                  </div>
                ` : ""}
                <div style="padding:9px 11px;border-radius:9px;border:1px solid #e2e8f0;background:#f8fafc;">
                  <div style="font-size:11px;font-weight:700;color:#475569;">Android Paketname (X-Android-Package)</div>
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:3px;">
                    <code style="font-size:12px;word-break:break-all;">${esc(ANDROID_PACKAGE_NAME)}</code>
                    <button type="button" class="toggle-btn" data-copy-val="${esc(ANDROID_PACKAGE_NAME)}" style="padding:3px 9px;font-size:11.5px;">Kopieren</button>
                  </div>
                </div>
                <div style="padding:9px 11px;border-radius:9px;border:1px solid #e2e8f0;background:#f8fafc;">
                  <div style="font-size:11px;font-weight:700;color:#475569;">Android Release-Signatur (SHA-256 · öffentlicher Fingerabdruck)</div>
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:3px;">
                    <code style="font-size:11px;word-break:break-all;">${esc(ANDROID_RELEASE_CERT_SHA256)}</code>
                    <button type="button" class="toggle-btn" data-copy-val="${esc(ANDROID_RELEASE_CERT_SHA256)}" style="padding:3px 9px;font-size:11.5px;">Kopieren</button>
                  </div>
                </div>
              </div>

              <!-- EHRLICHER CLOUD-RULES & FIREBASE-AUTH STATUS -->
              <div style="padding:11px 12px;border-radius:10px;border:1px solid #cbd5e1;background:#f8fafc;font-size:12px;color:#334155;line-height:1.45;">
                <div style="font-weight:800;color:#0f172a;margin-bottom:4px;">Cloud-Sicherheit &amp; Firestore-Regeln (ehrlicher Stand)</div>
                <div><strong>Firebase Auth Sitzung (dieser Client):</strong> ${authSt.signedIn ? "Aktiv (angemeldet)" : "Noch nicht aktiv (Projekt läuft aktuell mit Custom-Login & Dev-Regel seit 15.12.2026)"}</div>
                <div style="margin-top:4px;"><strong>Geprüfte Regeln im Repo:</strong> <code>firestore.rules</code> (Security-Audit Score 4/5: <code>legal_texts</code> &amp; <code>brand_profile</code> vor Login lesbar; <code>map_config</code> nur für nicht-anonyme angemeldete Nutzer lesbar &amp; nur Admin schreibbar).</div>
                <details style="margin-top:6px;">
                  <summary style="cursor:pointer;font-weight:700;color:#1d4ed8;">Anleitung: Serverseitige Admin-Regeln sicher aktivieren (3 Schritte)</summary>
                  <ol style="margin:6px 0 0;padding-left:18px;">
                    <li>In der <a href="https://console.firebase.google.com/project/fitnessapp-c2e81/authentication/providers?utm_source=antigravity" target="_blank" rel="noopener noreferrer">Firebase Console → Authentication</a> den Anbieter <strong>E-Mail/Passwort</strong> aktivieren (keine anonyme Anmeldung, da anonyme Nutzer keinen Zugriff auf Mitgliederdaten oder den Karten-Key erhalten dürfen).</li>
                    <li>Alle Clients auf die Firebase-Auth-Anmeldung umstellen, damit kein bestehender Nutzer ausgesperrt wird.</li>
                    <li>Danach die geprüfte <code>firestore.rules</code> in <a href="https://console.firebase.google.com/project/fitnessapp-c2e81/firestore/rules?utm_source=antigravity" target="_blank" rel="noopener noreferrer">Firebase Console → Firestore → Regeln</a> veröffentlichen.</li>
                  </ol>
                </details>
              </div>
            </div>
          </div>
        `}
      </div>
    `;

    // Navigation buttons
    const btnMap = container.querySelector("#fkMapApiOpenTestMap");
    if (btnMap) btnMap.onclick = () => {
      if (typeof global.openStudioManagerMap === "function") global.openStudioManagerMap();
      else if (ctx && typeof ctx.onNavigate === "function") ctx.onNavigate("studios");
    };
    const btnBrand = container.querySelector("#fkMapApiBackBrand");
    if (btnBrand) btnBrand.onclick = () => {
      if (ctx && typeof ctx.onNavigate === "function") ctx.onNavigate("anwendungen-mein-studio");
    };

    if (!canEdit) return;

    const inputEl = container.querySelector("#fkMapApiKeyInput");
    const fmtHint = container.querySelector("#fkMapApiFormatHint");
    const eyeBtn = container.querySelector("#fkMapApiEyeBtn");
    const pasteBtn = container.querySelector("#fkMapApiPasteBtn");
    const ackEl = container.querySelector("#fkMapApiRestrictAck");
    const warnEl = container.querySelector("#fkMapApiUnrestrictedWarn");
    const saveTestBtn = container.querySelector("#fkMapApiSaveTestBtn");
    const forceSaveBtn = container.querySelector("#fkMapApiForceSaveBtn");
    const delBtn = container.querySelector("#fkMapApiDeleteBtn");
    const fbEl = container.querySelector("#fkMapApiFeedback");

    if (inputEl && fmtHint) {
      const updateFormat = () => {
        const res = validateKeyFormat(inputEl.value);
        fmtHint.style.color = res.ok ? "#15803d" : (inputEl.value.trim() ? "#b91c1c" : "#475569");
        fmtHint.textContent = inputEl.value.trim() ? res.msg : "Erscheint live auf C.Map, Home-Studios-Map und Studio-Karten (Android, WebApp, Windows & Studio Manager).";
      };
      inputEl.addEventListener("input", updateFormat);
    }

    if (eyeBtn && inputEl) {
      eyeBtn.onclick = () => {
        const isPw = inputEl.type === "password";
        inputEl.type = isPw ? "text" : "password";
        eyeBtn.setAttribute("aria-label", isPw ? "Schlüssel verbergen" : "Schlüssel anzeigen");
      };
    }

    if (pasteBtn && inputEl) {
      pasteBtn.onclick = async () => {
        try {
          const clip = await navigator.clipboard.readText();
          if (clip) {
            inputEl.value = String(clip).trim();
            inputEl.dispatchEvent(new Event("input"));
          } else if (fbEl) {
            fbEl.style.color = "#92400e";
            fbEl.textContent = "Zwischenablage ist leer. Bitte zuerst den Schlüssel bei CARTO kopieren.";
          }
        } catch (_) {
          if (fbEl) {
            fbEl.style.color = "#92400e";
            fbEl.textContent = "Browser-Zugriff auf Zwischenablage blockiert. Bitte mit Strg+V direkt ins Feld einfügen.";
          }
          inputEl.focus();
        }
      };
    }

    if (ackEl && warnEl) {
      ackEl.onchange = () => {
        warnEl.style.display = ackEl.checked ? "none" : "block";
        if (forceSaveBtn && ackEl.checked) forceSaveBtn.style.display = "none";
      };
    }

    container.querySelectorAll("[data-copy-val]").forEach(btn => {
      btn.onclick = () => copyTextSafe(btn.getAttribute("data-copy-val") || "", btn);
    });

    const executeSaveAndTest = async (allowUnrestrictedOverride) => {
      const val = String(inputEl.value || "").trim();
      const fmt = validateKeyFormat(val);
      if (!fmt.ok) {
        if (fbEl) { fbEl.style.color = "#b91c1c"; fbEl.textContent = fmt.msg; }
        inputEl.focus();
        return;
      }
      const restrictedAck = !!(ackEl && ackEl.checked);
      if (!restrictedAck && !allowUnrestrictedOverride) {
        if (warnEl) warnEl.style.display = "block";
        if (forceSaveBtn) forceSaveBtn.style.display = "inline-flex";
        if (fbEl) {
          fbEl.style.color = "#b91c1c";
          fbEl.textContent = "Pflichtschritt fehlt: Bitte schränke den Schlüssel zuerst beim Anbieter auf deine Domain/App ein und hake die Bestätigung an (oder klicke auf „Trotzdem vorläufig ohne Einschränkung speichern“, dann bleibt eine sichtbare Sicherheitswarnung aktiv).";
        }
        return;
      }

      state.testing = true;
      saveTestBtn.disabled = true;
      if (forceSaveBtn) forceSaveBtn.disabled = true;
      saveTestBtn.textContent = "Prüfe echte CARTO-Testkarte…";
      if (fbEl) { fbEl.style.color = "#1d4ed8"; fbEl.textContent = "Lade echte Testkacheln von CARTO Basemaps und prüfe auf Wasserzeichen…"; }

      const testRes = await runLiveCartoTileTest(val);
      if (state.previewBlobUrl) {
        try { URL.revokeObjectURL(state.previewBlobUrl); } catch (_) {}
      }
      state.previewBlobUrl = testRes.previewBlobUrl || "";
      state.lastLiveTest = testRes;

      try {
        await global.FKCloud.saveMapConfig({
          provider: PROVIDER_ID,
          providerLabel: PROVIDER_NAME,
          apiKey: val,
          lastTestOk: !!testRes.ok,
          lastTestMessage: testRes.message,
          lastTestedAt: testRes.testedAt,
          unrestrictedWarningAck: restrictedAck
        }, ctx && ctx.currentUser);
        state.testing = false;
        renderSettingsView(container, ctx);
        const nextFb = container.querySelector("#fkMapApiFeedback");
        if (nextFb) {
          nextFb.style.color = testRes.ok ? "#15803d" : "#b91c1c";
          nextFb.textContent = testRes.message + (!restrictedAck ? " Hinweis: Anbieter-Einschränkung bitte bald nachholen." : "");
        }
      } catch (err) {
        state.testing = false;
        saveTestBtn.disabled = false;
        if (forceSaveBtn) forceSaveBtn.disabled = false;
        saveTestBtn.textContent = "Speichern und Karte testen";
        if (fbEl) {
          fbEl.style.color = "#b91c1c";
          fbEl.textContent = "Speichern in Cloud fehlgeschlagen: " + String((err && err.message) || err);
        }
      }
    };

    if (saveTestBtn && inputEl) {
      saveTestBtn.onclick = () => executeSaveAndTest(false);
    }
    if (forceSaveBtn && inputEl) {
      forceSaveBtn.onclick = () => executeSaveAndTest(true);
    }

    if (delBtn) {
      delBtn.onclick = async () => {
        if (!global.confirm("Gespeicherten Karten-API-Key wirklich entfernen? Danach können Karten nicht mehr laden, bis ein neuer Schlüssel hinterlegt wird.")) return;
        try {
          if (state.previewBlobUrl) {
            try { URL.revokeObjectURL(state.previewBlobUrl); } catch (_) {}
            state.previewBlobUrl = "";
          }
          await global.FKCloud.deleteMapConfig(ctx && ctx.currentUser);
          renderSettingsView(container, ctx);
          const nextFb = container.querySelector("#fkMapApiFeedback");
          if (nextFb) { nextFb.style.color = "#15803d"; nextFb.textContent = "Karten-API-Key wurde sicher aus der Cloud entfernt."; }
        } catch (err) {
          if (fbEl) { fbEl.style.color = "#b91c1c"; fbEl.textContent = "Löschen fehlgeschlagen: " + String((err && err.message) || err); }
        }
      };
    }
  }

  global.FKMapApiSettings = {
    PROVIDER_ID,
    PROVIDER_NAME,
    PROVIDER_URL,
    isAdminUser,
    startListener,
    renderSettingsView,
    getStatusSummary,
    runLiveCartoTileTest
  };
})(window);
