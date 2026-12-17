// FitnessKind Mail-Dienst: Google-Anmeldung entgegennehmen, Gmail als Tickets & Versand bereitstellen.
// Konfiguration wird dauerhaft in .mail-config.json gespeichert (oder optional über ENV-Variablen).
// Start ohne CMD-Variablen: node mail-service/server.js (oder start-mail-service.bat)
// Weiterleitung bei Google: http://localhost:8765/oauth/google/callback
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = 8765;
const ENV_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "";
const ENV_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || "";
const REDIRECT = `http://localhost:${PORT}/oauth/google/callback`;
const DATA_DIR = process.env.FK_MAIL_DATA_DIR ? path.resolve(process.env.FK_MAIL_DATA_DIR) : __dirname;
const TOKEN_FILE = path.join(DATA_DIR, ".google-tokens.json");
const CONFIG_FILE = path.join(DATA_DIR, ".mail-config.json");
let lastAuthAttempt = { status: "idle", error: "", at: 0 };

function readConfig() {
  try { return JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8")) || {}; } catch (_) { return {}; }
}
function saveConfig(cfg) {
  const prev = readConfig();
  const next = Object.assign({}, prev, cfg || {});
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2), { mode: 0o600 });
  return next;
}
function cleanCred(val) {
  return String(val == null ? "" : val).trim().replace(/^["']+|["']+$/g, "").trim();
}
function getClientId() { return cleanCred(readConfig().clientId || ENV_CLIENT_ID); }
function getClientSecret() { return cleanCred(readConfig().clientSecret || ENV_CLIENT_SECRET); }
function readTokens() {
  try { return JSON.parse(fs.readFileSync(TOKEN_FILE, "utf8")); } catch (_) { return null; }
}
function saveTokens(t) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(TOKEN_FILE, JSON.stringify(t), { mode: 0o600 });
}

function stripHeaderBreaks(val) {
  return String(val == null ? "" : val).replace(/[\r\n]+/g, " ").trim();
}
function encodeMimeSubject(subject) {
  const clean = stripHeaderBreaks(subject || "Re:");
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  return `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
}

function formatGoogleOAuthError(status, data, context) {
  const payload = data && typeof data === "object" ? data : {};
  const code = String(payload.error || "").trim().toLowerCase();
  const desc = String(payload.error_description || payload.message || "").trim();
  const ctx = String(context || "").trim().toLowerCase();

  if (code === "invalid_grant" && ctx === "refresh_token") {
    return "Google hat den gespeicherten Refresh-Token abgelehnt (invalid_grant): Token abgelaufen, widerrufen oder gehoert zu anderer Client-ID/Client-Secret. Bitte ueber den Mail-Setup-Assistenten neu verbinden.";
  }
  if (code === "invalid_grant") {
    return `Google hat den Anmeldecode abgelehnt (invalid_grant): Code abgelaufen/bereits genutzt oder Client-Konfiguration fehlerhaft. Pruefe in der Google Cloud Console beim OAuth-Client (Typ Webanwendung), dass exakt „${REDIRECT}“ unter „Autorisierte Weiterleitungs-URIs“ steht.`;
  }
  if (code === "redirect_uri_mismatch") {
    return `Weiterleitungs-URL nicht freigegeben (redirect_uri_mismatch): Trage in der Google Cloud Console unter „Autorisierte Weiterleitungs-URIs“ exakt „${REDIRECT}“ ein.`;
  }
  if (code === "invalid_client" || code === "unauthorized_client") {
    return `Google Client-ID oder Client-Secret ungueltig (${code}): Bitte beide Werte ohne Leerzeichen exakt vom selben Web-OAuth-Client uebernehmen.`;
  }
  if (code === "access_denied") {
    return "Google-Zugriff verweigert (access_denied): Anmeldung abgebrochen oder diese Gmail-Adresse ist unter „OAuth-Zustimmungsbildschirm -> Testnutzer“ nicht eingetragen.";
  }
  const cleanDesc = desc && !/^bad request$/i.test(desc) ? `: ${desc}` : "";
  return `Google-Token-Fehler (${code || `HTTP ${status}`}${cleanDesc})`;
}

async function tokenRequest(params, context) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(formatGoogleOAuthError(res.status, data, context));
  return data;
}
async function accessToken() {
  const t = readTokens();
  if (!t) return null;
  if (t.access_token && t.expires_at > Date.now() + 60000) return t.access_token;
  const cid = getClientId();
  const csec = getClientSecret();
  if (!t.refresh_token || !cid || !csec) return null;
  const fresh = await tokenRequest({
    client_id: cid, client_secret: csec,
    refresh_token: t.refresh_token, grant_type: "refresh_token"
  }, "refresh_token");
  const merged = Object.assign({}, t, fresh, {
    refresh_token: fresh.refresh_token || t.refresh_token || "",
    expires_at: Date.now() + Number(fresh.expires_in || 3600) * 1000
  });
  saveTokens(merged);
  return merged.access_token;
}
async function gmail(pathname) {
  const token = await accessToken();
  if (!token) throw new Error("Nicht verbunden");
  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me" + pathname, {
    headers: { Authorization: "Bearer " + token }
  });
  const data = await res.json();
  if (!res.ok) throw new Error((data.error && data.error.message) || "Gmail-Fehler");
  return data;
}
function header(headers, name) {
  const h = (headers || []).find(x => x.name.toLowerCase() === name.toLowerCase());
  return h ? h.value : "";
}

function classifyMail(from, subject, snippet, labels) {
  const text = `${from} ${subject} ${snippet}`.toLowerCase();
  const addr = (from.match(/<([^>]+)>/) || [null, from])[1].toLowerCase();
  if (labels.includes("SPAM")) return "spam";
  if (/no[-_.]?reply|noreply|do[-_.]?not[-_.]?reply|nicht[-_.]?antworten/.test(addr)) return "noreply";
  if (/gewinnspiel|gewonnen|glueckwunsch.*preis|preis gewonnen|lotterie|jackpot|casino|wetten/.test(text)) return "gewinnspiel";
  if (/newsletter|abbestellen|unsubscribe|im browser ansehen|view in browser/.test(text)) return "newsletter";
  if (/^[a-z0-9]{16,}@/.test(addr) || /(mailer|bulk|marketing|promo|angebot|sale|rabatt|gutschein)/.test(addr)) return "newsletter";
  return "kunde";
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  const json = (code, obj) => {
    res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(obj));
  };
  try {
    if (url.pathname === "/oauth/google/start") {
      const cid = getClientId();
      if (!cid || /^GOCSPX-/i.test(cid) || !/\.apps\.googleusercontent\.com$/i.test(cid)) {
        lastAuthAttempt = {
          status: "failed",
          error: "Google Client-ID fehlt oder hat ein ungueltiges Format (.apps.googleusercontent.com erwartet).",
          at: Date.now()
        };
        res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(`<div style="font-family:system-ui,sans-serif;max-width:640px;margin:32px auto;padding:24px;border:1px solid #fca5a5;background:#fef2f2;border-radius:12px;color:#7f1d1d;">
          <h2 style="margin-top:0;">Google Client-ID fehlt oder hat ein ungültiges Format</h2>
          <p>Damit kein Fehler <code>401 invalid_client</code> entsteht, wurde die Weiterleitung gestoppt. Eine gültige Google Client-ID endet immer auf <code>.apps.googleusercontent.com</code>.</p>
          <p style="font-size:13px;color:#4b5563;">Speichere deine Daten erneut über das WebTool („Lokal verbinden (Backup)“) oder über <code>Mail-Backup-Setup.cmd</code> (Punkt [1]) in <code>.mail-config.json</code>.</p>
        </div>`);
      }
      lastAuthAttempt = { status: "pending", error: "", at: Date.now() };
      const auth = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
        client_id: cid, redirect_uri: REDIRECT, response_type: "code",
        scope: "https://mail.google.com/",
        access_type: "offline", prompt: "consent"
      });
      res.writeHead(302, { Location: auth });
      return res.end();
    }
    if (url.pathname === "/oauth/google/callback") {
      const oauthErr = url.searchParams.get("error");
      if (oauthErr) {
        const msg = formatGoogleOAuthError(400, {
          error: oauthErr,
          error_description: url.searchParams.get("error_description") || ""
        }, "authorization_code");
        lastAuthAttempt = { status: "failed", error: msg, at: Date.now() };
        res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(`<div style="font-family:system-ui,sans-serif;max-width:640px;margin:32px auto;padding:24px;border:1px solid #fca5a5;background:#fef2f2;border-radius:12px;color:#7f1d1d;">
          <h2 style="margin-top:0;">Google-Anmeldung nicht abgeschlossen</h2>
          <p>${msg.replace(/</g, "&lt;")}</p>
          <p style="font-size:13px;color:#4b5563;">Checkliste in Google Cloud Console: OAuth-Client Typ <strong>Webanwendung</strong>, Weiterleitungs-URI <code>${REDIRECT}</code>, Gmail-Adresse unter <strong>Testnutzer</strong>.</p>
        </div>`);
      }
      const code = url.searchParams.get("code");
      if (!code) {
        lastAuthAttempt = { status: "failed", error: "Kein Autorisierungscode von Google erhalten.", at: Date.now() };
        res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(`<div style="font-family:system-ui,sans-serif;max-width:640px;margin:32px auto;padding:24px;border:1px solid #fca5a5;background:#fef2f2;border-radius:12px;color:#7f1d1d;">
          <h2 style="margin-top:0;">Kein Autorisierungscode von Google erhalten</h2>
          <p>Bitte den Anmeldevorgang erneut starten.</p>
        </div>`);
      }
      const cid = getClientId();
      const csec = getClientSecret();
      let tokens;
      try {
        tokens = await tokenRequest({
          code, client_id: cid, client_secret: csec,
          redirect_uri: REDIRECT, grant_type: "authorization_code"
        }, "authorization_code");
      } catch (tokErr) {
        const rawErr = String((tokErr && tokErr.message) || tokErr);
        const errText = rawErr.replace(/</g, "&lt;");
        lastAuthAttempt = { status: "failed", error: rawErr, at: Date.now() };
        res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(`<div style="font-family:system-ui,sans-serif;max-width:640px;margin:32px auto;padding:24px;border:1px solid #fca5a5;background:#fef2f2;border-radius:12px;color:#7f1d1d;">
          <h2 style="margin-top:0;">Google-Token-Austausch fehlgeschlagen</h2>
          <p>${errText}</p>
          <ul style="font-size:13px;line-height:1.55;">
            <li>OAuth-Client-Typ muss <strong>Webanwendung</strong> sein</li>
            <li>Autorisierte Weiterleitungs-URI: <code>${REDIRECT}</code></li>
            <li>Client-ID und Client-Secret ohne Leerzeichen vom selben Client kopieren</li>
            <li>Eigene Gmail-Adresse unter Testnutzer freigeben</li>
          </ul>
        </div>`);
      }
      const prevTokens = readTokens() || {};
      saveTokens(Object.assign({}, prevTokens, tokens, {
        refresh_token: tokens.refresh_token || prevTokens.refresh_token || "",
        expires_at: Date.now() + Number(tokens.expires_in || 3600) * 1000
      }));
      try {
        const prof = await gmail("/profile");
        if (prof && prof.emailAddress) saveConfig({ email: prof.emailAddress });
      } catch (_) {}
      lastAuthAttempt = { status: "success", error: "", at: Date.now() };
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(`<div style="font-family:system-ui,sans-serif;max-width:600px;margin:32px auto;padding:24px;border:1px solid #86efac;background:#f0fdf4;border-radius:12px;color:#14532d;">
        <h2 style="margin-top:0;">Gmail erfolgreich verbunden!</h2>
        <p>Der dauerhafte Token wurde lokal gespeichert. Du kannst dieses Fenster schließen und im WebTool auf <strong>„Aus lokalem Dienst in Cloud übernehmen“</strong> oder <strong>„E-Mail-Tickets laden“</strong> klicken.</p>
      </div>`);
    }
    if (url.pathname === "/api/mail/status") {
      const cfg = readConfig();
      const t = readTokens();
      return json(200, {
        ok: true,
        connected: !!t,
        hasConfig: !!(getClientId() && getClientSecret()),
        hasRefreshToken: !!(t && t.refresh_token),
        redirectUri: REDIRECT,
        providerId: String(cfg.providerId || "gmail"),
        providerName: String(cfg.providerName || "Gmail"),
        clientId: getClientId(),
        email: String(cfg.email || ""),
        lastAuth: lastAuthAttempt
      });
    }
    if (url.pathname === "/api/mail/config" && req.method === "POST") {
      let raw = "";
      req.on("data", c => { raw += c; });
      await new Promise(r => req.on("end", r));
      const body = JSON.parse(raw || "{}");
      const patch = {};
      if (body.clientId) patch.clientId = String(body.clientId).trim();
      if (body.clientSecret) patch.clientSecret = String(body.clientSecret).trim();
      if (body.email) patch.email = String(body.email).trim();
      if (body.providerId) patch.providerId = String(body.providerId).trim();
      if (body.providerName) patch.providerName = String(body.providerName).trim();
      if (body.imapHost) patch.imapHost = String(body.imapHost).trim();
      if (body.imapPort) patch.imapPort = Number(body.imapPort);
      if (body.smtpHost) patch.smtpHost = String(body.smtpHost).trim();
      if (body.smtpPort) patch.smtpPort = Number(body.smtpPort);
      const merged = saveConfig(patch);
      return json(200, {
        ok: true,
        hasConfig: !!(getClientId() && getClientSecret()),
        providerId: String(merged.providerId || "gmail"),
        providerName: String(merged.providerName || "Gmail"),
        clientId: getClientId(),
        email: String(merged.email || "")
      });
    }
    if (url.pathname === "/api/mail/cloud-bundle") {
      const t = readTokens();
      const cfg = readConfig();
      if (!t) return json(404, { ok: false, error: "Keine lokalen Gmail-Tokens gespeichert" });
      let email = String(cfg.email || "");
      try {
        const token = await accessToken();
        if (token && !email) {
          const prof = await gmail("/profile");
          if (prof && prof.emailAddress) {
            email = prof.emailAddress;
            saveConfig({ email });
          }
        }
      } catch (_) {}
      const latest = readTokens() || t;
      return json(200, {
        ok: true,
        email,
        clientId: getClientId(),
        clientSecret: getClientSecret(),
        refreshToken: String(latest.refresh_token || ""),
        accessToken: String(latest.access_token || ""),
        expiresAt: Number(latest.expires_at || 0)
      });
    }
    if (url.pathname === "/api/mail/tickets") {
      const label = url.searchParams.get("label") || "INBOX";
      const extraTrash = /^(TRASH|SPAM)$/i.test(label) ? "&includeSpamTrash=true" : "";
      const list = await gmail(`/messages?maxResults=25&labelIds=${encodeURIComponent(label)}${extraTrash}`);
      const tickets = [];
      for (const m of list.messages || []) {
        const full = await gmail(`/messages/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`);
        const headers = full.payload && full.payload.headers;
        const from = header(headers, "From");
        const subject = header(headers, "Subject");
        const snippet = full.snippet || "";
        tickets.push({
          id: full.id, threadId: full.threadId,
          from, subject,
          date: header(headers, "Date"), snippet,
          unread: (full.labelIds || []).includes("UNREAD"),
          category: classifyMail(from, subject, snippet, full.labelIds || [])
        });
      }
      return json(200, { ok: true, tickets });
    }
    if (url.pathname.startsWith("/api/mail/ticket/")) {
      const id = decodeURIComponent(url.pathname.slice("/api/mail/ticket/".length));
      const full = await gmail(`/messages/${id}?format=full`);
      const headers = full.payload && full.payload.headers;
      let body = "", html = "";
      const attachments = [];
      const decode = d => Buffer.from(d.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
      const walk = part => {
        if (!part) return;
        if (part.mimeType === "text/plain" && part.body && part.body.data) body += decode(part.body.data);
        if (part.mimeType === "text/html" && part.body && part.body.data) html += decode(part.body.data);
        if (part.filename) attachments.push({ name: part.filename, type: part.mimeType, size: (part.body && part.body.size) || 0, attachmentId: (part.body && part.body.attachmentId) || "" });
        (part.parts || []).forEach(walk);
      };
      walk(full.payload);
      return json(200, { ok: true, ticket: {
        id: full.id, threadId: full.threadId,
        from: header(headers, "From"), subject: header(headers, "Subject"),
        date: header(headers, "Date"), body: body || full.snippet || "", html, attachments
      }});
    }
    if ((url.pathname === "/api/mail/reply" || url.pathname === "/api/mail/send") && req.method === "POST") {
      let raw = "";
      req.on("data", c => { raw += c; });
      await new Promise(r => req.on("end", r));
      const data = JSON.parse(raw || "{}");
      const toAddr = stripHeaderBreaks(data.to);
      if (!toAddr || !toAddr.includes("@")) return json(400, { ok: false, error: "Gueltige Empfaenger-Adresse fehlt" });
      const token = await accessToken();
      if (!token) return json(401, { ok: false, error: "Nicht verbunden" });
      const bodyB64 = Buffer.from(String(data.body || ""), "utf8").toString("base64");
      const replyToAddr = stripHeaderBreaks(data.replyTo || "");
      const mimeHeaders = [
        `To: ${toAddr}`,
        `Subject: ${encodeMimeSubject(data.subject || "Kundenservice")}`
      ];
      if (replyToAddr && replyToAddr.includes("@")) {
        const cleanFromName = stripHeaderBreaks(data.fromName || "").replace(/["<>]/g, "").trim();
        mimeHeaders.push(cleanFromName ? `Reply-To: ${encodeMimeSubject(cleanFromName)} <${replyToAddr}>` : `Reply-To: ${replyToAddr}`);
      }
      mimeHeaders.push(
        "MIME-Version: 1.0",
        "Content-Type: text/plain; charset=UTF-8",
        "Content-Transfer-Encoding: base64",
        "",
        bodyB64
      );
      const mime = mimeHeaders.join("\r\n");
      const encoded = Buffer.from(mime, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      const res2 = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ raw: encoded, threadId: data.threadId || undefined })
      });
      const out = await res2.json();
      if (!res2.ok) return json(500, { ok: false, error: (out.error && out.error.message) || "Senden fehlgeschlagen" });
      return json(200, { ok: true, id: out.id });
    }
    if (url.pathname === "/api/mail/trash/empty" && req.method === "POST") {
      const token = await accessToken();
      if (!token) return json(401, { ok: false, error: "Nicht verbunden" });
      const list = await gmail("/messages?maxResults=500&labelIds=TRASH&includeSpamTrash=true");
      const ids = Array.isArray(list.messages) ? list.messages.map(m => m.id).filter(Boolean) : [];
      if (!ids.length) return json(200, { ok: true, deletedCount: 0 });
      for (let i = 0; i < ids.length; i += 1000) {
        const res2 = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/batchDelete", {
          method: "POST",
          headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
          body: JSON.stringify({ ids: ids.slice(i, i + 1000) })
        });
        if (!res2.ok) {
          const out = await res2.json().catch(() => ({}));
          const msg = (out.error && out.error.message) || "Papierkorb leeren fehlgeschlagen";
          if (res2.status === 403 || /insufficient|scope|permission/i.test(msg)) {
            return json(403, { ok: false, error: "Für das endgültige Leeren wird die erweiterte Gmail-Berechtigung (https://mail.google.com/) benötigt. Bitte lokale Google-Anmeldung einmal neu durchführen." });
          }
          return json(500, { ok: false, error: msg });
        }
      }
      return json(200, { ok: true, deletedCount: ids.length });
    }
    if (url.pathname.startsWith("/api/mail/trash/") && req.method === "POST") {
      const id = decodeURIComponent(url.pathname.slice("/api/mail/trash/".length));
      const token = await accessToken();
      if (!token) return json(401, { ok: false, error: "Nicht verbunden" });
      const res2 = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}/trash`, {
        method: "POST", headers: { Authorization: "Bearer " + token }
      });
      const out = await res2.json().catch(() => ({}));
      if (!res2.ok) return json(500, { ok: false, error: (out.error && out.error.message) || "Loeschen fehlgeschlagen" });
      return json(200, { ok: true });
    }
    if (url.pathname.startsWith("/api/mail/attachment/")) {
      const parts = url.pathname.split("/");
      const messageId = decodeURIComponent(parts[4] || "");
      const attachmentId = decodeURIComponent(parts[5] || "");
      const data = await gmail(`/messages/${messageId}/attachments/${attachmentId}`);
      const buf = Buffer.from((data.data || "").replace(/-/g, "+").replace(/_/g, "/"), "base64");
      res.writeHead(200, {
        "Content-Type": url.searchParams.get("type") || "application/octet-stream",
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(url.searchParams.get("name") || "anhang")}`
      });
      return res.end(buf);
    }
    return json(404, { ok: false, error: "Nicht gefunden" });
  } catch (err) {
    return json(500, { ok: false, error: String(err.message || err) });
  }
});
if (require.main === module) {
  server.listen(PORT, () => console.log(`Mail-Dienst laeuft auf http://localhost:${PORT}`));
} else {
  module.exports = {
    getClientId,
    getClientSecret,
    cleanCred,
    readConfig,
    saveConfig,
    formatGoogleOAuthError
  };
}
// (Erweiterungen siehe unten im Code)
