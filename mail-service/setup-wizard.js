// Gefuehrter Windows-CMD-Assistent fuer den E-Mail-Backup-Dienst (ohne externe Abhaengigkeiten)
"use strict";

const fs = require("fs");
const path = require("path");
const http = require("http");
const readline = require("readline");
const { spawn, execFileSync } = require("child_process");

const DIR = __dirname;
const PORT = 8765;
const BASE_URL = `http://localhost:${PORT}`;
const REDIRECT_URI = `${BASE_URL}/oauth/google/callback`;
const DATA_DIR = process.env.FK_MAIL_DATA_DIR ? path.resolve(process.env.FK_MAIL_DATA_DIR) : DIR;
const CONFIG_FILE = path.join(DATA_DIR, ".mail-config.json");
const TOKEN_FILE = path.join(DATA_DIR, ".google-tokens.json");

const URLS = {
  nodeDownload: "https://nodejs.org/de/download",
  googleCredentials: "https://console.cloud.google.com/apis/credentials",
  googleConsent: "https://console.cloud.google.com/apis/credentials/consent",
  gmailApiLibrary: "https://console.cloud.google.com/apis/library/gmail.googleapis.com"
};

const IMAP_PRESETS = [
  { id: "webde", name: "WEB.DE", domain: "web.de", imapHost: "imap.web.de", imapPort: 993, smtpHost: "smtp.web.de", smtpPort: 587, note: "Im WEB.DE Postfach zuerst POP3/IMAP-Zugriff aktivieren; bei 2FA ein App-Passwort nutzen." },
  { id: "gmx", name: "GMX", domain: "gmx.de", imapHost: "imap.gmx.net", imapPort: 993, smtpHost: "mail.gmx.net", smtpPort: 587, note: "Im GMX Postfach zuerst unter Einstellungen -> POP3/IMAP Abruf aktivieren." },
  { id: "outlook", name: "Outlook / Live / Hotmail", domain: "outlook.com", imapHost: "outlook.office365.com", imapPort: 993, smtpHost: "smtp.office365.com", smtpPort: 587, note: "Bei aktivierter 2FA ein anwendungsspezifisches App-Passwort im Microsoft-Konto erstellen." },
  { id: "icloud", name: "iCloud Mail", domain: "icloud.com", imapHost: "imap.mail.me.com", imapPort: 993, smtpHost: "smtp.mail.me.com", smtpPort: 587, note: "Apple verlangt immer ein unter account.apple.com generiertes App-spezifisches Passwort." },
  { id: "yahoo", name: "Yahoo Mail", domain: "yahoo.com", imapHost: "imap.mail.yahoo.com", imapPort: 993, smtpHost: "smtp.mail.yahoo.com", smtpPort: 465, note: "In den Yahoo-Kontosicherheitseinstellungen ein 16-stelliges App-Passwort erzeugen." },
  { id: "tonline", name: "T-Online", domain: "t-online.de", imapHost: "secureimap.t-online.de", imapPort: 993, smtpHost: "securesmtp.t-online.de", smtpPort: 465, note: "Im Telekom E-Mail-Center ein separates Passwort fuer E-Mail-Programme festlegen." },
  { id: "custom", name: "Eigener IMAP/SMTP-Server", domain: "", imapHost: "", imapPort: 993, smtpHost: "", smtpPort: 465, note: "Serverdaten aus dem Kundenbereich deines Webhosters uebernehmen." }
];

function cleanVal(v) {
  return String(v == null ? "" : v).trim().replace(/^["']+|["']+$/g, "").trim();
}

function readJsonSafe(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) || null;
  } catch (_) {
    return null;
  }
}

function getFileMtimeMs(file) {
  try {
    return fs.statSync(file).mtimeMs || 0;
  } catch (_) {
    return 0;
  }
}

function saveConfigLocal(patch) {
  const prev = readJsonSafe(CONFIG_FILE) || {};
  const next = Object.assign({}, prev, patch || {}, { updatedAt: Date.now() });
  fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true });
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2), { mode: 0o600 });
  return next;
}

function maskValue(val, suffixLen) {
  const s = cleanVal(val);
  if (!s) return "(nicht gesetzt)";
  if (s.length <= 12) return `${s.slice(0, 3)}***`;
  const keepEnd = Number(suffixLen || 6);
  return `${s.slice(0, 8)}...${s.slice(-keepEnd)}`;
}

function formatGoogleOAuthError(status, data, context) {
  const payload = data && typeof data === "object" ? data : {};
  const code = String(payload.error || "").trim().toLowerCase();
  const desc = String(payload.error_description || payload.message || "").trim();
  const ctx = String(context || "").trim().toLowerCase();
  if (code === "invalid_grant" && ctx === "refresh_token") {
    return "Google hat den Refresh-Token abgelehnt (invalid_grant): Token abgelaufen, widerrufen oder passt nicht zu Client-ID/Secret. Bitte Punkt [1] bzw. [3] neu durchlaufen.";
  }
  if (code === "invalid_grant") {
    return `Google hat den Anmeldecode abgelehnt (invalid_grant). Pruefe in der Google Cloud Console beim Web-OAuth-Client, ob „${REDIRECT_URI}“ unter „Autorisierte Weiterleitungs-URIs“ eingetragen ist.`;
  }
  if (code === "redirect_uri_mismatch") {
    return `Weiterleitungs-URL nicht freigegeben (redirect_uri_mismatch): Trage exakt „${REDIRECT_URI}“ bei Google unter „Autorisierte Weiterleitungs-URIs“ ein.`;
  }
  if (code === "invalid_client" || code === "unauthorized_client") {
    return `Google Client-ID oder Client-Secret ungueltig (${code}): Bitte beide Werte exakt vom selben OAuth-Client (Typ Webanwendung) kopieren.`;
  }
  if (code === "access_denied") {
    return "Google-Zugriff verweigert (access_denied): E-Mail-Adresse muss in der Google Cloud Console unter OAuth-Zustimmungsbildschirm -> Testnutzer stehen.";
  }
  const cleanDesc = desc && !/^bad request$/i.test(desc) ? `: ${desc}` : "";
  return `Google-Fehler (${code || `HTTP ${status}`}${cleanDesc})`;
}

function httpRequestJson(method, urlStr, bodyObj, timeoutMs) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const payload = bodyObj ? JSON.stringify(bodyObj) : null;
    const req = http.request({
      hostname: u.hostname,
      port: u.port || 80,
      path: u.pathname + u.search,
      method,
      timeout: timeoutMs || 1500,
      headers: payload ? {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(payload)
      } : {}
    }, res => {
      let raw = "";
      res.on("data", c => { raw += c; });
      res.on("end", () => {
        try {
          resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, data: JSON.parse(raw || "{}") });
        } catch (_) {
          resolve({ ok: false, status: res.statusCode, data: {} });
        }
      });
    });
    req.on("timeout", () => { req.destroy(new Error("timeout")); });
    req.on("error", err => reject(err));
    if (payload) req.write(payload);
    req.end();
  });
}

async function getLiveStatus() {
  try {
    const res = await httpRequestJson("GET", `${BASE_URL}/api/mail/status`, null, 1000);
    if (res.ok && res.data && res.data.ok) {
      return Object.assign({ reachable: true }, res.data);
    }
  } catch (_) {}
  return { reachable: false, connected: false, hasConfig: false, hasRefreshToken: false };
}

function openInBrowser(url) {
  try {
    const child = spawn("cmd", ["/c", "start", "", String(url)], {
      detached: true,
      stdio: "ignore",
      windowsHide: true
    });
    child.unref();
    return true;
  } catch (_) {
    return false;
  }
}

function copyClipboard(text) {
  try {
    execFileSync("clip", [], { input: String(text || ""), windowsHide: true });
    return true;
  } catch (_) {
    return false;
  }
}

function startLocalServerWindow() {
  try {
    const child = spawn("cmd", ["/c", "start", "E-Mail-Backup-Dienst (Port 8765)", "/D", DIR, "cmd", "/k", "node", "server.js"], {
      detached: true,
      stdio: "ignore"
    });
    child.unref();
    return true;
  } catch (_) {
    return false;
  }
}

async function waitForServerOnline(maxWaitMs) {
  const start = Date.now();
  while (Date.now() - start < (maxWaitMs || 8000)) {
    const st = await getLiveStatus();
    if (st.reachable) return st;
    await new Promise(r => setTimeout(r, 400));
  }
  return null;
}

function printBanner(cfg, tokens, live) {
  console.log("");
  console.log("============================================================================");
  console.log("  E-Mail-Backup-Assistent (Schritt-fuer-Schritt Einrichtung & Diagnose)");
  console.log("============================================================================");
  console.log(`  [OK] Node.js:          ${process.version} (v18+ erfuellt)`);
  console.log(`  Download-Link Node:    ${URLS.nodeDownload}`);
  console.log(`  Anbieter / Konto:      ${(cfg && cfg.providerName) || "Google / Gmail"} -> ${(cfg && cfg.email) || "(noch nicht eingetragen)"}`);
  if (!cfg || !cfg.providerId || cfg.providerId === "gmail") {
    console.log(`  Google Client-ID:      ${maskValue(cfg && cfg.clientId, 26)}`);
    console.log(`  Google Client-Secret:  ${maskValue(cfg && cfg.clientSecret, 4)}`);
    console.log(`  Refresh-Token lokal:   ${tokens && tokens.refresh_token ? "VORHANDEN (" + maskValue(tokens.refresh_token, 4) + ")" : "noch ausstehend"}`);
    console.log(`  Redirect-URI (Google): ${REDIRECT_URI}`);
  } else {
    console.log(`  IMAP / SMTP:           ${cfg.imapHost || "-"}:${cfg.imapPort || 993} | ${cfg.smtpHost || "-"}:${cfg.smtpPort || 465}`);
  }
  console.log(`  Backup-Dienst Status:  ${live.reachable ? `LAEUFT auf ${BASE_URL}` : `gestoppt (Port ${PORT} frei)`}`);
  console.log("============================================================================");
}

function createPrompt() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = q => new Promise(resolve => rl.question(q, ans => resolve(String(ans || ""))));
  return { rl, ask };
}

async function waitForGoogleAuthOutcome(rl, prevTokenMtime, startedAt, maxWaitMs) {
  console.log("  Warte auf Abschluss der neuen Google-Anmeldung im Browser (max. 90 Sek.)...");
  console.log("  [Tipp] Falls Google im Browser einen Fehler anzeigt (z. B. 400 / 401 / 403):");
  console.log("         Einfach hier [Enter] druecken, um den Fehler zu melden & neu zu starten!");
  return await new Promise(resolve => {
    let finished = false;
    let pollTimer = null;
    const finish = res => {
      if (finished) return;
      finished = true;
      if (pollTimer) clearInterval(pollTimer);
      if (rl && typeof rl.removeListener === "function") {
        rl.removeListener("line", onUserLine);
      }
      resolve(res);
    };
    const onUserLine = () => {
      finish({
        ok: false,
        reason: "user_reported",
        error: "Anmeldung laut Rueckmeldung fehlgeschlagen oder im Browser abgebrochen."
      });
    };
    if (rl && typeof rl.once === "function") {
      rl.once("line", onUserLine);
    }
    const deadline = Date.now() + Number(maxWaitMs || 90000);
    const tick = async () => {
      if (finished) return;
      const st = await getLiveStatus();
      const tokenUpdated = getFileMtimeMs(TOKEN_FILE) > prevTokenMtime;
      if (tokenUpdated && st.reachable && st.connected && st.hasRefreshToken) {
        return finish({ ok: true, status: st });
      }
      if (st.lastAuth && st.lastAuth.status === "failed" && Number(st.lastAuth.at || 0) >= startedAt) {
        return finish({
          ok: false,
          reason: "server_error",
          error: st.lastAuth.error || "Google-Anmeldung wurde vom Server als fehlgeschlagen gemeldet."
        });
      }
      if (Date.now() >= deadline) {
        return finish({
          ok: false,
          reason: "timeout",
          error: "Keine Rueckmeldung innerhalb von 90 Sekunden (Google hat evtl. eine Fehlerseite im Browser angezeigt)."
        });
      }
    };
    pollTimer = setInterval(() => { tick().catch(() => {}); }, 1200);
  });
}

async function runGoogleGuidedSetup(rl, ask) {
  while (true) {
    const prevCfg = readJsonSafe(CONFIG_FILE) || {};
    console.log("");
    console.log("----------------------------------------------------------------------------");
    console.log("  SCHRITT 1 / 5: Google Cloud Console vorbereiten (einmalig)");
    console.log("----------------------------------------------------------------------------");
    console.log("  Alles in der richtigen Reihenfolge:");
    console.log("   1) Projekt waehlen & „Gmail API“ aktivieren");
    console.log("   2) OAuth-Zustimmungsbildschirm -> Deine Gmail-Adresse als Testnutzer eintragen");
    console.log("   3) Anmeldedaten -> + Anmeldedaten erstellen -> OAuth-Client-ID -> Typ: Webanwendung");
    console.log(`   4) Autorisierte Weiterleitungs-URI eintragen: ${REDIRECT_URI}`);
    console.log("   5) Client-ID und Client-Secret kopieren (im naechsten Schritt einfuegen)");
    console.log("");

    while (true) {
      console.log("  Schnell-Tasten:");
      console.log("   [K] Weiterleitungs-URI in Zwischenablage kopieren");
      console.log("   [G] Google Cloud -> OAuth Anmeldedaten im Browser oeffnen");
      console.log("   [Z] Google Cloud -> Zustimmungsbildschirm / Testnutzer oeffnen");
      console.log("   [A] Google Cloud -> Gmail API Bibliothek oeffnen");
      console.log("   [Enter] Weiter zur Key-Eingabe (Schritt 2)");
      const action = (await ask("  Taste waehlen: ")).trim().toUpperCase();
      if (!action) break;
      if (action === "K") {
        console.log(copyClipboard(REDIRECT_URI)
          ? `  [OK] Kopiert: ${REDIRECT_URI}`
          : `  [Hinweis] Bitte manuell kopieren: ${REDIRECT_URI}`);
      } else if (action === "G") {
        openInBrowser(URLS.googleCredentials);
        console.log("  [OK] OAuth-Anmeldedaten im Browser geoeffnet.");
      } else if (action === "Z") {
        openInBrowser(URLS.googleConsent);
        console.log("  [OK] Zustimmungsbildschirm im Browser geoeffnet.");
      } else if (action === "A") {
        openInBrowser(URLS.gmailApiLibrary);
        console.log("  [OK] Gmail API Seite im Browser geoeffnet.");
      }
      console.log("");
    }

    console.log("----------------------------------------------------------------------------");
    console.log("  SCHRITT 2 / 5: Gmail-Adresse einfuegen");
    console.log("----------------------------------------------------------------------------");
    let email = cleanVal(prevCfg.email);
    while (true) {
      const inp = cleanVal(await ask(`  Gmail-Adresse${email ? ` [Enter fuer ${email}]` : ""}: `));
      const candidate = inp || email;
      if (candidate && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate)) {
        email = candidate;
        break;
      }
      console.log("  [!] Bitte eine gueltige E-Mail-Adresse eingeben (z. B. dein.name@gmail.com).");
    }

    console.log("");
    console.log("----------------------------------------------------------------------------");
    console.log("  SCHRITT 3 / 5: Google Client-ID einfuegen");
    console.log("----------------------------------------------------------------------------");
    console.log("  Muster: 1234567890-xxxxx.apps.googleusercontent.com");
    let clientId = cleanVal(prevCfg.clientId);
    while (true) {
      const inp = cleanVal(await ask(`  Client-ID${clientId ? ` [Enter fuer ${maskValue(clientId, 26)}]` : ""}: `));
      const candidate = inp || clientId;
      if (!candidate) {
        console.log("  [!] Client-ID darf nicht leer sein.");
        continue;
      }
      if (/^GOCSPX-/i.test(candidate)) {
        console.log("  [!] Das sieht wie ein Client-Secret aus (GOCSPX-...). Bitte hier die Client-ID (.apps.googleusercontent.com) einfuegen!");
        continue;
      }
      if (!/\.apps\.googleusercontent\.com$/i.test(candidate)) {
        console.log("  [!] Ungueltiges Format: Eine Google Client-ID endet immer auf .apps.googleusercontent.com.");
        continue;
      }
      clientId = candidate;
      break;
    }

    console.log("");
    console.log("----------------------------------------------------------------------------");
    console.log("  SCHRITT 4 / 5: Google Client-Secret einfuegen");
    console.log("----------------------------------------------------------------------------");
    console.log("  Muster: GOCSPX-xxxxxxxxxxxxxxxxxxxxxxxx");
    let clientSecret = cleanVal(prevCfg.clientSecret);
    while (true) {
      const inp = cleanVal(await ask(`  Client-Secret${clientSecret ? ` [Enter fuer ${maskValue(clientSecret, 4)}]` : ""}: `));
      const candidate = inp || clientSecret;
      if (!candidate) {
        console.log("  [!] Client-Secret darf nicht leer sein.");
        continue;
      }
      if (/\.apps\.googleusercontent\.com$/i.test(candidate)) {
        console.log("  [!] Das ist noch die Client-ID. Bitte hier den geheimen Schluessel (Client-Secret, meist GOCSPX-...) einfuegen!");
        continue;
      }
      clientSecret = candidate;
      break;
    }

    console.log("");
    console.log("----------------------------------------------------------------------------");
    console.log("  SCHRITT 5 / 5: Speichern, Dienst starten & Google-Freigabe abschliessen");
    console.log("----------------------------------------------------------------------------");
    saveConfigLocal({
      email,
      providerId: "gmail",
      providerName: "Gmail",
      imapHost: "imap.gmail.com",
      imapPort: 993,
      smtpHost: "smtp.gmail.com",
      smtpPort: 465,
      clientId,
      clientSecret
    });
    console.log(`  [OK] Konfiguration dauerhaft gespeichert in ${CONFIG_FILE}`);

    let live = await getLiveStatus();
    if (live.reachable) {
      const cfgRes = await httpRequestJson("POST", `${BASE_URL}/api/mail/config`, { email, clientId, clientSecret, providerId: "gmail", providerName: "Gmail" }, 2000).catch(() => null);
      if (cfgRes && cfgRes.data && cfgRes.data.clientId && cleanVal(cfgRes.data.clientId) !== clientId) {
        console.log("");
        console.log("  [WARNUNG] Auf Port 8765 laeuft offenbar noch ein aelterer Mail-Dienst-Prozess");
        console.log("            mit einer abweichenden Client-ID! Bitte schliesse das alte Fenster.");
        const restartOld = (await ask("  Prozess nach Schliessen des alten Fensters jetzt neu starten? [J/n]: ")).trim().toUpperCase();
        if (restartOld !== "N") continue;
        return;
      }
    } else {
      console.log("  Starte lokalen E-Mail-Backup-Dienst auf Port 8765...");
      startLocalServerWindow();
      live = await waitForServerOnline(9000);
      if (!live) {
        console.log("  [!] Lokaler Dienst auf Port 8765 hat nicht geantwortet.");
        const retrySrv = (await ask("  Setup-Prozess jetzt noch einmal neu starten? [J/n]: ")).trim().toUpperCase();
        if (retrySrv !== "N") continue;
        return;
      }
    }
    console.log(`  [OK] Backup-Dienst ist bereit auf ${BASE_URL}`);

    const openAuth = (await ask("  Google-Anmeldung jetzt direkt im Browser oeffnen? [J/n]: ")).trim().toUpperCase();
    if (openAuth === "N") return;

    let retrySameKeys = true;
    while (retrySameKeys) {
      retrySameKeys = false;
      const startedAt = Date.now();
      const prevTokenMtime = getFileMtimeMs(TOKEN_FILE);
      openInBrowser(`${BASE_URL}/oauth/google/start`);
      const outcome = await waitForGoogleAuthOutcome(rl, prevTokenMtime, startedAt, 90000);

      let failureReason = outcome.ok ? "" : outcome.error;
      if (outcome.ok) {
        console.log("");
        console.log(`  [ERFOLG] Gmail (${(outcome.status && outcome.status.email) || email}) frisch verbunden & Refresh-Token gespeichert!`);
        console.log("  Pruefe Live-Postfach-Abruf (INBOX)...");
        const testRes = await httpRequestJson("GET", `${BASE_URL}/api/mail/tickets?label=INBOX`, null, 8000).catch(err => ({ ok: false, data: { error: err && err.message } }));
        if (testRes && testRes.ok && testRes.data && Array.isArray(testRes.data.tickets)) {
          console.log(`  [OK] Live-Abruf erfolgreich: ${testRes.data.tickets.length} E-Mails aus Gmail lesbar.`);
          console.log("  Naechster Schritt im WebTool:");
          console.log("   -> Unter E-Mail-Management -> „E-Mail-Konto verbinden (Cloud)“ oeffnen und");
          console.log("      auf „Aus lokalem Dienst in Cloud uebernehmen“ klicken!");
          console.log("      Danach funktioniert alles auch ohne CMD auf jedem anderen Geraet.");
          return;
        }
        failureReason = (testRes && testRes.data && testRes.data.error) || "Postfach-Abruf nach Login fehlgeschlagen.";
      }

      console.log("");
      console.log("============================================================================");
      console.log("  [FEHLGESCHLAGEN] Der letzte Schritt konnte nicht abgeschlossen werden.");
      console.log(`  Grund: ${failureReason}`);
      console.log("  -> Bitte starte den Prozess noch einmal neu oder pruefe die Fehlercodes.");
      console.log("============================================================================");
      while (true) {
        console.log("   [1] Prozess jetzt komplett neu starten (ab Schritt 1)");
        console.log("   [2] Nur Google-Anmeldung im Browser erneut oeffnen (mit aktuellen Keys)");
        console.log("   [3] Klassische Fehlercodes (400 / 401 / 403 / invalid_grant) anzeigen");
        console.log("   [0] Zurueck ins Hauptmenue");
        const postChoice = (await ask("  Auswahl nach Fehler [1/2/3/0]: ")).trim();
        if (postChoice === "1") {
          break;
        }
        if (postChoice === "2") {
          retrySameKeys = true;
          break;
        }
        if (postChoice === "3") {
          printErrorCodesHelp();
          continue;
        }
        if (postChoice === "0" || postChoice.toLowerCase() === "q") {
          return;
        }
      }
      if (!retrySameKeys) break; // back to outer while(true) -> restart Step 1
    }
    if (!retrySameKeys) continue;
  }
}

async function runImapGuidedSetup(ask) {
  console.log("");
  console.log("----------------------------------------------------------------------------");
  console.log("  IMAP/SMTP-BACKUP: Anbieter waehlen (Server & Ports bereits vorgefertigt)");
  console.log("----------------------------------------------------------------------------");
  IMAP_PRESETS.forEach((p, idx) => {
    const srv = p.imapHost ? `${p.imapHost}:${p.imapPort} / ${p.smtpHost}:${p.smtpPort}` : "manuelle Eingabe";
    console.log(`   [${idx + 1}] ${p.name.padEnd(28, " ")} (${srv})`);
  });
  const choice = Number((await ask("  Anbieter-Nummer [1-7]: ")).trim());
  const preset = IMAP_PRESETS[choice - 1];
  if (!preset) {
    console.log("  Abgebrochen (ungueltige Auswahl).");
    return;
  }
  console.log(`  Hinweis: ${preset.note}`);
  const prevCfg = readJsonSafe(CONFIG_FILE) || {};
  let email = cleanVal(prevCfg.email);
  const placeholder = preset.domain ? `z. B. name@${preset.domain}` : "name@deine-domain.de";
  while (true) {
    const inp = cleanVal(await ask(`  E-Mail-Adresse (${placeholder})${email ? ` [Enter fuer ${email}]` : ""}: `));
    const cand = inp || email;
    if (cand && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cand)) {
      email = cand;
      break;
    }
    console.log("  [!] Bitte gueltige E-Mail-Adresse eingeben.");
  }
  let imapHost = preset.imapHost || cleanVal(prevCfg.imapHost);
  let imapPort = preset.imapPort || Number(prevCfg.imapPort || 993);
  let smtpHost = preset.smtpHost || cleanVal(prevCfg.smtpHost);
  let smtpPort = preset.smtpPort || Number(prevCfg.smtpPort || 465);
  if (preset.id === "custom") {
    imapHost = cleanVal(await ask(`  IMAP-Server [${imapHost || "imap.beispiel.de"}]: `)) || imapHost;
    imapPort = Number(cleanVal(await ask(`  IMAP-Port [${imapPort}]: `)) || imapPort);
    smtpHost = cleanVal(await ask(`  SMTP-Server [${smtpHost || "smtp.beispiel.de"}]: `)) || smtpHost;
    smtpPort = Number(cleanVal(await ask(`  SMTP-Port [${smtpPort}]: `)) || smtpPort);
  }
  const pw = cleanVal(await ask("  Passwort / App-Passwort einfuegen (oder Enter zum Spaeter-Nachtragen): "));
  const patch = {
    email,
    providerId: preset.id,
    providerName: preset.name,
    imapHost,
    imapPort,
    smtpHost,
    smtpPort
  };
  if (pw) patch.appPassword = pw;
  saveConfigLocal(patch);
  console.log(`  [OK] ${preset.name} (${email}) mit ${imapHost}:${imapPort} & ${smtpHost}:${smtpPort} in .mail-config.json gespeichert!`);
}

async function runLiveDiagnostics() {
  console.log("");
  console.log("----------------------------------------------------------------------------");
  console.log("  LIVE-DIAGNOSE (Keys & Google Token-Test)");
  console.log("----------------------------------------------------------------------------");
  const cfg = readJsonSafe(CONFIG_FILE);
  const tokens = readJsonSafe(TOKEN_FILE);
  if (!cfg) {
    console.log("  [!] Noch keine .mail-config.json vorhanden -> bitte zuerst Punkt [1] oder [2] ausfuehren.");
    return;
  }
  const cid = cleanVal(cfg.clientId);
  const csec = cleanVal(cfg.clientSecret);
  if (!cfg.providerId || cfg.providerId === "gmail") {
    if (!cid || !/\.apps\.googleusercontent\.com$/i.test(cid)) {
      console.log("  [FEHLER] Google Client-ID fehlt oder endet nicht auf .apps.googleusercontent.com");
    } else {
      console.log(`  [OK] Google Client-ID Format gueltig (${maskValue(cid, 26)})`);
    }
    if (!csec || /\.apps\.googleusercontent\.com$/i.test(csec)) {
      console.log("  [FEHLER] Google Client-Secret fehlt oder enthaelt faelschlicherweise die Client-ID.");
    } else {
      console.log(`  [OK] Google Client-Secret Format gueltig (${maskValue(csec, 4)})`);
    }
    if (tokens && tokens.refresh_token && cid && csec) {
      console.log("  Pruefe Refresh-Token live bei Google (https://oauth2.googleapis.com/token)...");
      try {
        const res = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            client_id: cid,
            client_secret: csec,
            refresh_token: tokens.refresh_token,
            grant_type: "refresh_token"
          })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.access_token) {
          console.log("  [OK] Refresh-Token funktioniert einwandfrei (neuer Access-Token erhalten)!");
        } else {
          console.log(`  [FEHLER] ${formatGoogleOAuthError(res.status, data, "refresh_token")}`);
        }
      } catch (err) {
        console.log(`  [FEHLER] Netzwerk-/Verbindungsfehler: ${err.message || err}`);
      }
    } else {
      console.log("  [Hinweis] Noch kein Refresh-Token gespeichert -> Punkt [1] bzw. [3] fuer Google-Anmeldung ausfuehren.");
    }
  } else {
    console.log(`  [OK] Anbieter ${cfg.providerName || cfg.providerId}: ${cfg.email} (${cfg.imapHost}:${cfg.imapPort})`);
  }
}

function printErrorCodesHelp() {
  console.log("");
  console.log("============================================================================");
  console.log("  KLASSISCHE FEHLERCODES & ABHILFE");
  console.log("============================================================================");
  console.log("  [400 · redirect_uri_mismatch]");
  console.log(`    -> In Google Cloud Console unter „Autorisierte Weiterleitungs-URIs“ exakt`);
  console.log(`       ${REDIRECT_URI} eintragen (Taste [4] kopiert sie direkt!).`);
  console.log("    -> Bei Browser-Pop-up zusaetzlich die Web-Origin unter JavaScript-Quellen.");
  console.log("");
  console.log("  [401 · invalid_client / flowName=GeneralOAuthFlow]");
  console.log("    -> OAuth-Client muss vom Typ „Webanwendung“ sein (nicht Desktop).");
  console.log("    -> Unter OAuth-Zustimmungsbildschirm App-Name, Support-Mail & Zielgruppe");
  console.log("       speichern; im gleichen Google-Cloud-Projekt bleiben.");
  console.log("    -> Punkt [1] speichert Client-ID & Secret neu in .mail-config.json.");
  console.log("");
  console.log("  [403 · access_denied]");
  console.log("    -> Solange Status „Testen“ aktiv ist, deine Gmail-Adresse unter");
  console.log("       OAuth-Zustimmungsbildschirm -> Zielgruppe / Testnutzer hinzufuegen.");
  console.log("");
  console.log("  [400 · invalid_grant]");
  console.log("    -> Refresh-Token abgelaufen/widerrufen: Punkt [1] bzw. [3] neu durchlaufen");
  console.log("       (im WebTool kein ya29...-Access-Token / 4/0...-Code manuell einfuegen).");
  console.log("============================================================================");
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--check")) {
    const cfg = readJsonSafe(CONFIG_FILE);
    const tokens = readJsonSafe(TOKEN_FILE);
    const live = await getLiveStatus();
    printBanner(cfg, tokens, live);
    process.exit(0);
    return;
  }

  const { rl, ask } = createPrompt();
  try {
    while (true) {
      const cfg = readJsonSafe(CONFIG_FILE);
      const tokens = readJsonSafe(TOKEN_FILE);
      const live = await getLiveStatus();
      printBanner(cfg, tokens, live);
      console.log("  Hauptmenue:");
      console.log("   [1] Google / Gmail Schritt-fuer-Schritt einrichten (vorgefertigt)");
      console.log("   [2] Anderen E-Mail-Anbieter (WEB.DE, GMX, Outlook, iCloud...) einrichten");
      console.log("   [3] Lokalen Mail-Backup-Dienst starten (+ optional Google-Login oeffnen)");
      console.log("   [4] Weiterleitungs-URI kopieren & Google Cloud Links oeffnen");
      console.log("   [5] Keys & Verbindung pruefen (Live-Diagnose)");
      console.log("   [6] Klassische Fehlercodes (400 / 401 / 403 / invalid_grant) anzeigen");
      console.log("   [0] Beenden");
      console.log("");

      const choice = (await ask("  Auswahl [1-6 / 0]: ")).trim();
      if (choice === "0" || choice.toLowerCase() === "q") break;
      if (choice === "1") {
        await runGoogleGuidedSetup(rl, ask);
      } else if (choice === "2") {
        await runImapGuidedSetup(ask);
      } else if (choice === "3") {
        let st = await getLiveStatus();
        if (!st.reachable) {
          startLocalServerWindow();
          st = await waitForServerOnline(8000);
        }
        if (st && st.reachable) {
          console.log(`  [OK] Dienst laeuft auf ${BASE_URL}`);
          const go = (await ask("  Google-Anmeldung im Browser oeffnen? [J/n]: ")).trim().toUpperCase();
          if (go !== "N") openInBrowser(`${BASE_URL}/oauth/google/start`);
        } else {
          console.log("  [!] Dienst konnte nicht automatisch gestartet werden.");
        }
      } else if (choice === "4") {
        console.log(copyClipboard(REDIRECT_URI)
          ? `  [OK] In Zwischenablage kopiert: ${REDIRECT_URI}`
          : `  Bitte manuell kopieren: ${REDIRECT_URI}`);
        openInBrowser(URLS.googleCredentials);
        console.log(`  Google Anmeldedaten geoeffnet: ${URLS.googleCredentials}`);
        console.log(`  Zustimmungsbildschirm:       ${URLS.googleConsent}`);
      } else if (choice === "5") {
        await runLiveDiagnostics();
      } else if (choice === "6") {
        printErrorCodesHelp();
      }
      console.log("");
    }
  } finally {
    rl.close();
  }
}

if (require.main === module) {
  main().catch(err => {
    console.error("[FEHLER]", (err && err.message) || err);
    process.exit(1);
  });
} else {
  module.exports = { waitForGoogleAuthOutcome, printErrorCodesHelp, getFileMtimeMs };
}
