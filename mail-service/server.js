// FitnessKind Mail-Dienst: Google-Anmeldung entgegennehmen, Gmail als Tickets bereitstellen.
// Start: GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... node mail-service/server.js
// Weiterleitung bei Google: http://localhost:8765/oauth/google/callback
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = 8765;
const CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "";
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || "";
const REDIRECT = `http://localhost:${PORT}/oauth/google/callback`;
const TOKEN_FILE = path.join(__dirname, ".google-tokens.json");

function readTokens() {
  try { return JSON.parse(fs.readFileSync(TOKEN_FILE, "utf8")); } catch (_) { return null; }
}
function saveTokens(t) { fs.writeFileSync(TOKEN_FILE, JSON.stringify(t), { mode: 0o600 }); }

async function tokenRequest(params) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error_description || data.error || "Token-Fehler");
  return data;
}
async function accessToken() {
  const t = readTokens();
  if (!t) return null;
  if (t.access_token && t.expires_at > Date.now() + 60000) return t.access_token;
  const fresh = await tokenRequest({
    client_id: CLIENT_ID, client_secret: CLIENT_SECRET,
    refresh_token: t.refresh_token, grant_type: "refresh_token"
  });
  const merged = Object.assign({}, t, fresh, { expires_at: Date.now() + fresh.expires_in * 1000 });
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
      if (!CLIENT_ID) return json(500, { ok: false, error: "GOOGLE_CLIENT_ID fehlt" });
      const auth = "https://accounts.google.com/o/oauth2/v2/auth?" + new URLSearchParams({
        client_id: CLIENT_ID, redirect_uri: REDIRECT, response_type: "code",
        scope: "https://www.googleapis.com/auth/gmail.modify",
        access_type: "offline", prompt: "consent"
      });
      res.writeHead(302, { Location: auth });
      return res.end();
    }
    if (url.pathname === "/oauth/google/callback") {
      const code = url.searchParams.get("code");
      if (!code) return json(400, { ok: false, error: "Kein Code von Google" });
      const tokens = await tokenRequest({
        code, client_id: CLIENT_ID, client_secret: CLIENT_SECRET,
        redirect_uri: REDIRECT, grant_type: "authorization_code"
      });
      saveTokens(Object.assign({}, tokens, { expires_at: Date.now() + tokens.expires_in * 1000 }));
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end("<h2>Gmail verbunden.</h2><p>Du kannst dieses Fenster schließen und ins WebTool zurückgehen.</p>");
    }
    if (url.pathname === "/api/mail/status") {
      return json(200, { ok: true, connected: !!readTokens() });
    }
    if (url.pathname === "/api/mail/tickets") {
      const label = url.searchParams.get("label") || "INBOX";
      const list = await gmail(`/messages?maxResults=25&labelIds=${encodeURIComponent(label)}`);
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
    if (url.pathname === "/api/mail/reply" && req.method === "POST") {
      let raw = "";
      req.on("data", c => { raw += c; });
      await new Promise(r => req.on("end", r));
      const data = JSON.parse(raw || "{}");
      const token = await accessToken();
      if (!token) return json(401, { ok: false, error: "Nicht verbunden" });
      const mime = [
        `To: ${data.to}`,
        `Subject: ${data.subject || "Re:"}`,
        "Content-Type: text/plain; charset=UTF-8",
        "",
        data.body || ""
      ].join("\r\n");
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
server.listen(PORT, () => console.log(`Mail-Dienst laeuft auf http://localhost:${PORT}`));
// (Erweiterungen siehe unten im Code)
