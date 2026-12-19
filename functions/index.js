"use strict";

const crypto = require("crypto");
const { onRequest } = require("firebase-functions/v2/https");
const { onDocumentCreated } = require("firebase-functions/v2/firestore");
const admin = require("firebase-admin");
const { ImapFlow } = require("imapflow");
const { simpleParser } = require("mailparser");
const nodemailer = require("nodemailer");

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();
const REGION = "europe-west3";
const PROJECT_ID = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || "fitnessapp-c2e81";

function getEncryptionKey() {
  const raw = String(process.env.MAIL_ENCRYPTION_KEY || "").trim();
  const seed = raw || `${PROJECT_ID}:fk-cloud-mail-vault-v1`;
  return crypto.scryptSync(seed, "fk-mail-aes-256-salt", 32);
}

function encryptSecret(plainText) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const enc = Buffer.concat([cipher.update(String(plainText || ""), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${tag.toString("base64")}:${enc.toString("base64")}`;
}

function decryptSecret(payload) {
  const parts = String(payload || "").split(":");
  if (parts.length !== 3) return "";
  const iv = Buffer.from(parts[0], "base64");
  const tag = Buffer.from(parts[1], "base64");
  const enc = Buffer.from(parts[2], "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", getEncryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
}

function stripHeaderBreaks(val) {
  return String(val == null ? "" : val).replace(/[\r\n]+/g, " ").trim();
}

function classifyMail(from, subject, snippet, flagsOrLabels) {
  const f = String(from || "");
  const text = `${f} ${subject || ""} ${snippet || ""}`.toLowerCase();
  const addr = ((f.match(/<([^>]+)>/) || [null, f])[1] || "").toLowerCase();
  const arr = Array.isArray(flagsOrLabels) ? flagsOrLabels : [];
  if (arr.some(x => /spam|junk/i.test(String(x)))) return "spam";
  if (/no[-_.]?reply|noreply|do[-_.]?not[-_.]?reply|nicht[-_.]?antworten/.test(addr)) return "noreply";
  if (/gewinnspiel|gewonnen|glueckwunsch.*preis|preis gewonnen|lotterie|jackpot|casino|wetten/.test(text)) return "gewinnspiel";
  if (/newsletter|abbestellen|unsubscribe|im browser ansehen|view in browser/.test(text)) return "newsletter";
  if (/^[a-z0-9]{16,}@/.test(addr) || /(mailer|bulk|marketing|promo|angebot|sale|rabatt|gutschein)/.test(addr)) return "newsletter";
  return "kunde";
}

function translateMailError(err, stageLabel) {
  const raw = String((err && (err.responseText || err.message)) || err || "Unbekannter Fehler");
  const low = raw.toLowerCase();
  if (/535|authenticationfailed|invalid credentials|auth|login failed|username and password|app[- ]?passwort|application[- ]specific/.test(low)) {
    return `535 / AUTH (${stageLabel}): Anmeldung beim Mailserver abgelehnt (${raw}). Prüfe E-Mail-Adresse, App-Passwort (bei 2FA/WEB.DE/GMX/iCloud/Yahoo/T-Online erforderlich) und ob IMAP/POP3 im Postfach aktiviert ist.`;
  }
  if (/econnrefused|etimedout|enotfound|ehostunreach|timeout|socket|certificate|tls|self signed|wrong version number/.test(low)) {
    return `TIMEOUT / ECONNREFUSED / TLS (${stageLabel}): Mailserver oder Port nicht erreichbar (${raw}). Prüfe IMAP-/SMTP-Hostname (ohne https://) und Port (IMAP 993 SSL/TLS, SMTP 587 STARTTLS oder 465 SSL/TLS).`;
  }
  return `${stageLabel}-Fehler: ${raw}`;
}

async function requireWebToolAdmin(req) {
  const adminId = String(req.get("x-fk-admin-id") || "").trim();
  if (!adminId) {
    return { ok: false, status: 401, error: "Fehlende Admin-Sitzung (X-FK-Admin-Id). Bitte im WebTool anmelden." };
  }
  const direct = await db.collection("webtool_admins").doc(adminId).get();
  let data = direct.exists ? direct.data() : null;
  if (!data) {
    const q = await db.collection("webtool_admins").where("uid", "==", adminId).limit(1).get();
    if (!q.empty) data = q.docs[0].data();
  }
  if (!data) {
    return { ok: false, status: 403, error: "Unbekannte Admin-Kennung für Cloud-Mail-Gateway." };
  }
  if (data.deleted === true || data.isBlocked === true) {
    return { ok: false, status: 403, error: "Konto ist gesperrt oder gelöscht." };
  }
  return { ok: true, adminId, admin: data };
}

async function loadImapCredentialsFromCloud() {
  const [cfgDoc, secDoc] = await Promise.all([
    db.collection("webtool_config").doc("mail_cloud").get(),
    db.collection("webtool_secrets").doc("mail_cloud").get()
  ]);
  const cfg = cfgDoc.exists ? (cfgDoc.data() || {}) : {};
  const sec = secDoc.exists ? (secDoc.data() || {}) : {};
  const password = sec.encPassword ? decryptSecret(sec.encPassword) : "";
  return { cfg, password };
}

function createImapClient({ email, password, imapHost, imapPort }) {
  const portNum = Number(imapPort || 993);
  return new ImapFlow({
    host: String(imapHost || "").trim(),
    port: portNum,
    secure: portNum === 993,
    auth: {
      user: String(email || "").trim(),
      pass: String(password || "")
    },
    logger: false,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 25000
  });
}

function createSmtpTransporter({ email, password, smtpHost, smtpPort }) {
  const portNum = Number(smtpPort || 465);
  return nodemailer.createTransport({
    host: String(smtpHost || "").trim(),
    port: portNum,
    secure: portNum === 465,
    auth: {
      user: String(email || "").trim(),
      pass: String(password || "")
    },
    tls: { minVersion: "TLSv1.2" },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 25000
  });
}

async function resolveMailboxPath(client, label) {
  const lbl = String(label || "INBOX").toUpperCase();
  if (lbl === "INBOX") return "INBOX";
  const list = await client.list().catch(() => []);
  if (lbl === "SENT") {
    const match = list.find(m => m.specialUse === "\\Sent") ||
      list.find(m => /^(sent|gesendet|sent items|sent messages)$/i.test(String(m.name || "").trim()));
    return (match && match.path) || "Sent";
  }
  if (lbl === "TRASH") {
    const match = list.find(m => m.specialUse === "\\Trash") ||
      list.find(m => /^(trash|papierkorb|deleted|deleted items|gelöscht|geloescht)$/i.test(String(m.name || "").trim()));
    return (match && match.path) || "Trash";
  }
  return label || "INBOX";
}

function formatEnvelopeAddress(list) {
  if (!Array.isArray(list) || !list.length) return "";
  const first = list[0];
  if (!first) return "";
  const addr = first.address || "";
  return first.name ? `${first.name} <${addr}>` : addr;
}

exports.mailGateway = onRequest({
  region: REGION,
  cors: true,
  timeoutSeconds: 60,
  memory: "512MiB"
}, async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-FK-Admin-Id");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  if (req.method === "OPTIONS") {
    return res.status(204).send("");
  }

  const route = String(req.path || "/").replace(/\/+$/, "") || "/";

  try {
    if (req.method === "GET" && (route === "/" || route === "/status")) {
      const { cfg, password } = await loadImapCredentialsFromCloud();
      return res.status(200).json({
        ok: true,
        backend: "firebase_cloud_functions",
        region: REGION,
        configured: !!(cfg.email && (cfg.imapHost || cfg.refreshToken)),
        connected: !!(cfg.connected && (password || cfg.refreshToken || cfg.accessToken)),
        authMode: String(cfg.authMode || "imap_smtp"),
        providerId: String(cfg.providerId || cfg.provider || ""),
        providerName: String(cfg.providerName || ""),
        email: String(cfg.email || "")
      });
    }

    const authCheck = await requireWebToolAdmin(req);
    if (!authCheck.ok) {
      return res.status(authCheck.status).json({ ok: false, error: authCheck.error });
    }

    if (req.method === "POST" && route === "/connect-imap") {
      const b = req.body && typeof req.body === "object" ? req.body : {};
      const email = String(b.email || "").trim();
      const password = String(b.password || "");
      const providerId = String(b.providerId || "custom").trim();
      const providerName = String(b.providerName || "IMAP/SMTP").trim();
      const imapHost = String(b.imapHost || "").trim();
      const imapPort = Number(b.imapPort || 993);
      const smtpHost = String(b.smtpHost || "").trim();
      const smtpPort = Number(b.smtpPort || 465);

      if (!email || !email.includes("@")) {
        return res.status(400).json({ ok: false, error: "Bitte eine gültige E-Mail-Adresse eingeben." });
      }
      if (!password) {
        return res.status(400).json({ ok: false, error: "535 / AUTH: Bitte Passwort bzw. App-Passwort eingeben." });
      }
      if (!imapHost || !smtpHost) {
        return res.status(400).json({ ok: false, error: "TIMEOUT / TLS: Bitte Eingangsserver (IMAP) und Ausgangsserver (SMTP) angeben." });
      }

      const imapClient = createImapClient({ email, password, imapHost, imapPort });
      try {
        await imapClient.connect();
        await imapClient.logout().catch(() => {});
      } catch (imapErr) {
        return res.status(400).json({ ok: false, error: translateMailError(imapErr, "IMAP") });
      }

      const transporter = createSmtpTransporter({ email, password, smtpHost, smtpPort });
      try {
        await transporter.verify();
      } catch (smtpErr) {
        return res.status(400).json({ ok: false, error: translateMailError(smtpErr, "SMTP") });
      }

      const gatewayUrl = `https://${REGION}-${PROJECT_ID}.cloudfunctions.net/mailGateway`;
      const now = Date.now();
      await db.collection("webtool_secrets").doc("mail_cloud").set({
        email,
        encPassword: encryptSecret(password),
        updatedAt: now,
        updatedBy: authCheck.adminId
      }, { merge: true });

      const configDoc = {
        email,
        provider: providerId,
        providerId,
        providerName,
        authMode: "imap_smtp",
        imapHost,
        imapPort,
        smtpHost,
        smtpPort,
        cloudFunctionUrl: gatewayUrl,
        clientId: "",
        clientSecret: "",
        refreshToken: "",
        accessToken: "",
        expiresAt: 0,
        connected: true,
        connectedAt: now,
        updatedAt: now
      };
      await db.collection("webtool_config").doc("mail_cloud").set(configDoc, { merge: true });
      return res.status(200).json({ ok: true, config: configDoc });
    }

    if (req.method === "POST" && route === "/disconnect") {
      await db.collection("webtool_secrets").doc("mail_cloud").delete().catch(() => {});
      await db.collection("webtool_config").doc("mail_cloud").set({
        connected: false,
        updatedAt: Date.now()
      }, { merge: true });
      return res.status(200).json({ ok: true });
    }

    const { cfg, password } = await loadImapCredentialsFromCloud();
    if (!cfg.connected || !cfg.imapHost || !cfg.email || !password) {
      return res.status(400).json({ ok: false, error: "535 / AUTH: Cloud-IMAP-Konto ist nicht vollständig eingerichtet oder verbunden." });
    }

    if (req.method === "GET" && route === "/tickets") {
      const label = String(req.query.label || "INBOX");
      const client = createImapClient({ email: cfg.email, password, imapHost: cfg.imapHost, imapPort: cfg.imapPort });
      await client.connect();
      try {
        const mailboxPath = await resolveMailboxPath(client, label);
        const lock = await client.getMailboxLock(mailboxPath);
        try {
          const total = Number((client.mailbox && client.mailbox.exists) || 0);
          if (!total) {
            return res.status(200).json({ ok: true, email: cfg.email, tickets: [] });
          }
          const startSeq = Math.max(1, total - 24);
          const tickets = [];
          for await (const msg of client.fetch(`${startSeq}:${total}`, {
            uid: true,
            flags: true,
            envelope: true,
            internalDate: true
          })) {
            const env = msg.envelope || {};
            const from = formatEnvelopeAddress(env.from);
            const subject = String(env.subject || "(kein Betreff)");
            const flagsArr = msg.flags ? Array.from(msg.flags) : [];
            const dateIso = (env.date || msg.internalDate) ? new Date(env.date || msg.internalDate).toISOString() : new Date().toISOString();
            tickets.push({
              id: String(msg.uid),
              threadId: String(env.inReplyTo || env.messageId || msg.uid),
              folderLabel: label,
              from,
              subject,
              date: dateIso,
              snippet: "",
              unread: !flagsArr.includes("\\Seen"),
              category: classifyMail(from, subject, "", flagsArr)
            });
          }
          tickets.reverse();
          return res.status(200).json({ ok: true, email: cfg.email, tickets });
        } finally {
          lock.release();
        }
      } finally {
        await client.logout().catch(() => {});
      }
    }

    if (req.method === "GET" && route.startsWith("/ticket/")) {
      const uid = decodeURIComponent(route.slice("/ticket/".length));
      const label = String(req.query.label || "INBOX");
      const client = createImapClient({ email: cfg.email, password, imapHost: cfg.imapHost, imapPort: cfg.imapPort });
      await client.connect();
      try {
        const mailboxPath = await resolveMailboxPath(client, label);
        const lock = await client.getMailboxLock(mailboxPath);
        try {
          const msg = await client.fetchOne(String(uid), { uid: true, source: true, envelope: true, internalDate: true }, { uid: true });
          if (!msg || !msg.source) {
            return res.status(404).json({ ok: false, error: "E-Mail im Postfach nicht gefunden." });
          }
          const parsed = await simpleParser(msg.source);
          const attachments = (parsed.attachments || []).map((a, idx) => ({
            name: a.filename || `anhang_${idx + 1}`,
            type: a.contentType || "application/octet-stream",
            size: Number(a.size || (a.content ? a.content.length : 0)),
            attachmentId: String(idx)
          }));
          const fromText = (parsed.from && parsed.from.text) || formatEnvelopeAddress(msg.envelope && msg.envelope.from);
          const dt = parsed.date || msg.internalDate || new Date();
          return res.status(200).json({
            ok: true,
            ticket: {
              id: String(msg.uid),
              threadId: String(parsed.messageId || (msg.envelope && msg.envelope.messageId) || msg.uid),
              folderLabel: label,
              from: String(fromText || ""),
              subject: String(parsed.subject || "(kein Betreff)"),
              date: new Date(dt).toISOString(),
              body: String(parsed.text || ""),
              html: typeof parsed.html === "string" ? parsed.html : "",
              attachments
            }
          });
        } finally {
          lock.release();
        }
      } finally {
        await client.logout().catch(() => {});
      }
    }

    if (req.method === "GET" && route.startsWith("/attachment/")) {
      const parts = route.split("/");
      const uid = decodeURIComponent(parts[2] || "");
      const idx = Number(decodeURIComponent(parts[3] || "0"));
      const label = String(req.query.label || "INBOX");
      const client = createImapClient({ email: cfg.email, password, imapHost: cfg.imapHost, imapPort: cfg.imapPort });
      await client.connect();
      try {
        const mailboxPath = await resolveMailboxPath(client, label);
        const lock = await client.getMailboxLock(mailboxPath);
        try {
          const msg = await client.fetchOne(String(uid), { uid: true, source: true }, { uid: true });
          if (!msg || !msg.source) {
            return res.status(404).json({ ok: false, error: "Nachricht nicht gefunden." });
          }
          const parsed = await simpleParser(msg.source);
          const att = (parsed.attachments || [])[idx];
          if (!att || !att.content) {
            return res.status(404).json({ ok: false, error: "Anhang nicht gefunden." });
          }
          res.setHeader("Content-Type", att.contentType || "application/octet-stream");
          res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(att.filename || "anhang")}`);
          return res.status(200).send(att.content);
        } finally {
          lock.release();
        }
      } finally {
        await client.logout().catch(() => {});
      }
    }

    if (req.method === "POST" && route === "/send") {
      const b = req.body && typeof req.body === "object" ? req.body : {};
      const to = stripHeaderBreaks(b.to);
      if (!to || !to.includes("@")) {
        return res.status(400).json({ ok: false, error: "Gültige Empfänger-Adresse fehlt." });
      }
      const transporter = createSmtpTransporter({ email: cfg.email, password, smtpHost: cfg.smtpHost, smtpPort: cfg.smtpPort });
      const info = await transporter.sendMail({
        from: cfg.email,
        to,
        subject: stripHeaderBreaks(b.subject || "Kundenservice"),
        text: String(b.body || ""),
        inReplyTo: b.threadId || undefined
      });
      return res.status(200).json({ ok: true, id: String((info && info.messageId) || "") });
    }

    if (req.method === "POST" && route === "/trash/empty") {
      const client = createImapClient({ email: cfg.email, password, imapHost: cfg.imapHost, imapPort: cfg.imapPort });
      await client.connect();
      try {
        const trashPath = await resolveMailboxPath(client, "TRASH");
        const lock = await client.getMailboxLock(trashPath);
        try {
          const total = Number((client.mailbox && client.mailbox.exists) || 0);
          if (total > 0) {
            await client.messageDelete("1:*", { uid: false });
          }
          return res.status(200).json({ ok: true, deletedCount: total });
        } finally {
          lock.release();
        }
      } finally {
        await client.logout().catch(() => {});
      }
    }

    if (req.method === "POST" && route.startsWith("/trash/")) {
      const uid = decodeURIComponent(route.slice("/trash/".length));
      const label = String(req.query.label || "INBOX");
      const client = createImapClient({ email: cfg.email, password, imapHost: cfg.imapHost, imapPort: cfg.imapPort });
      await client.connect();
      try {
        const mailboxPath = await resolveMailboxPath(client, label);
        const trashPath = await resolveMailboxPath(client, "TRASH");
        const lock = await client.getMailboxLock(mailboxPath);
        try {
          if (trashPath && trashPath !== mailboxPath) {
            await client.messageMove(String(uid), trashPath, { uid: true });
          } else {
            await client.messageDelete(String(uid), { uid: true });
          }
          return res.status(200).json({ ok: true });
        } finally {
          lock.release();
        }
      } finally {
        await client.logout().catch(() => {});
      }
    }

    return res.status(404).json({ ok: false, error: `Endpunkt nicht gefunden: ${route}` });
  } catch (err) {
    return res.status(500).json({ ok: false, error: translateMailError(err, "Cloud-Mail") });
  }
});

exports.onEmailOutboxCreated = onDocumentCreated({
  document: "email_outbox/{outboxId}",
  region: REGION
}, async event => {
  const snap = event.data;
  if (!snap) return;
  const ref = snap.ref;

  const claimed = await db.runTransaction(async tx => {
    const cur = await tx.get(ref);
    if (!cur.exists) return null;
    const d = cur.data() || {};
    if (d.status !== "pending") return null;
    tx.set(ref, { status: "processing", lastAttemptAt: Date.now() }, { merge: true });
    return d;
  });
  if (!claimed || !claimed.toEmail) return;

  try {
    const { cfg, password } = await loadImapCredentialsFromCloud();
    if (!cfg || !cfg.connected) {
      await ref.set({ status: "pending" }, { merge: true });
      return;
    }

    let messageId = "";
    if (cfg.authMode === "imap_smtp" && cfg.smtpHost && password) {
      const transporter = createSmtpTransporter({ email: cfg.email, password, smtpHost: cfg.smtpHost, smtpPort: cfg.smtpPort });
      const info = await transporter.sendMail({
        from: cfg.email,
        to: stripHeaderBreaks(claimed.toEmail),
        subject: stripHeaderBreaks(claimed.subject || "Kundenservice"),
        text: String(claimed.body || "")
      });
      messageId = String((info && info.messageId) || "");
    } else if (cfg.refreshToken && cfg.clientId) {
      const tokParams = {
        client_id: cfg.clientId,
        refresh_token: cfg.refreshToken,
        grant_type: "refresh_token"
      };
      if (cfg.clientSecret) tokParams.client_secret = cfg.clientSecret;
      const tokRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(tokParams)
      });
      const tokData = await tokRes.json().catch(() => ({}));
      if (!tokRes.ok || !tokData.access_token) {
        throw new Error(tokData.error || "Gmail-Token-Erneuerung fehlgeschlagen");
      }
      const subj = stripHeaderBreaks(claimed.subject || "Kundenservice");
      const subjEnc = /^[\x20-\x7E]*$/.test(subj) ? subj : `=?UTF-8?B?${Buffer.from(subj, "utf8").toString("base64")}?=`;
      const mime = [
        `To: ${stripHeaderBreaks(claimed.toEmail)}`,
        `Subject: ${subjEnc}`,
        "MIME-Version: 1.0",
        "Content-Type: text/plain; charset=UTF-8",
        "Content-Transfer-Encoding: base64",
        "",
        Buffer.from(String(claimed.body || ""), "utf8").toString("base64")
      ].join("\r\n");
      const raw = Buffer.from(mime, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      const sendRes = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + tokData.access_token,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ raw })
      });
      const out = await sendRes.json().catch(() => ({}));
      if (!sendRes.ok) throw new Error((out.error && out.error.message) || "Gmail-Versand fehlgeschlagen");
      messageId = String(out.id || "");
    } else {
      await ref.set({ status: "pending" }, { merge: true });
      return;
    }

    await ref.set({
      status: "sent",
      sentAt: Date.now(),
      deliveryChannel: "cloud_function",
      gmailMessageId: messageId,
      errorMessage: "",
      attempts: admin.firestore.FieldValue.increment(1)
    }, { merge: true });
  } catch (err) {
    await ref.set({
      status: "pending",
      lastAttemptAt: Date.now(),
      errorMessage: String((err && err.message) || err || "Cloud-Versand fehlgeschlagen"),
      attempts: admin.firestore.FieldValue.increment(1)
    }, { merge: true });
  }
});

// ============================================================================
// GESCHUETZTER CLOUD-ANRUFBEANTWORTER WEBHOOK (AUFGABEN 1 & 2)
// Prueft Anbieter-Signatur (X-Twilio-Signature oder X-FK-Webhook-Signature),
// keine offenen ungeschuetzten Webhooks! Nach Aenderung: firebase deploy --only functions
// ============================================================================
exports.voicemailWebhook = onRequest({
  region: "europe-west3",
  timeoutSeconds: 30,
  cors: false
}, async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Method Not Allowed" });
    return;
  }

  const crypto = require("crypto");
  const providerId = String(req.query.provider || (req.body && req.body.provider) || "twilio").toLowerCase().replace(/[^a-z0-9_]/g, "");
  const db = admin.firestore();

  try {
    const provSnap = await db.collection("voicemail_providers").doc(providerId).get();
    const provCfg = provSnap.exists ? (provSnap.data() || {}) : {};
    const secretSnap = await db.collection("webtool_secrets").doc("voicemail_" + providerId).get();
    const secretDoc = secretSnap.exists ? (secretSnap.data() || {}) : {};
    const expectedSecret = process.env["VOICEMAIL_WEBHOOK_SECRET_" + providerId.toUpperCase()]
      || process.env.VOICEMAIL_WEBHOOK_SECRET
      || String(secretDoc.webhookSecret || secretDoc.serverWebhookSecret || "");

    if (!expectedSecret) {
      res.status(503).json({
        ok: false,
        error: "Webhook-Geheimnis ist serverseitig noch nicht konfiguriert (bereit, Live-Verbindung braucht Einrichtung)."
      });
      return;
    }

    const fkSig = String(req.get("x-fk-webhook-signature") || "").trim();
    const twilioSig = String(req.get("x-twilio-signature") || "").trim();
    let signatureValid = false;

    if (fkSig) {
      const raw = req.rawBody ? req.rawBody.toString("utf8") : JSON.stringify(req.body || {});
      const computed = crypto.createHmac("sha256", expectedSecret).update(raw).digest("hex");
      const a = Buffer.from(fkSig);
      const b = Buffer.from(computed);
      signatureValid = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else if (twilioSig) {
      const fullUrl = `https://${req.get("host")}${req.originalUrl}`;
      const params = req.body && typeof req.body === "object" ? req.body : {};
      const sortedKeys = Object.keys(params).sort();
      const base = fullUrl + sortedKeys.map(k => k + String(params[k] || "")).join("");
      const computed = crypto.createHmac("sha1", expectedSecret).update(base).digest("base64");
      const a = Buffer.from(twilioSig);
      const b = Buffer.from(computed);
      signatureValid = a.length === b.length && crypto.timingSafeEqual(a, b);
    }

    if (!signatureValid) {
      res.status(401).json({ ok: false, error: "Ungueltige oder fehlende Anbieter-Webhook-Signatur." });
      return;
    }

    const body = req.body || {};
    const phoneNumber = String(body.From || body.from || body.caller || "").trim();
    const recordingUrl = String(body.RecordingUrl || body.audioUrl || "").trim();
    const transcript = String(body.TranscriptionText || body.transcript || "").trim();
    const consentPlayed = body.consentPlayed !== false && String(body.consentPlayed || "true") !== "false";
    const missedCall = !recordingUrl && !transcript;
    const nowMs = Date.now();

    // Spam/Blockliste pruefen
    if (phoneNumber) {
      const blockedSnap = await db.collection("voicemail_blocklist").where("phoneNumber", "==", phoneNumber).limit(1).get();
      if (!blockedSnap.empty) {
        res.status(200).json({ ok: true, blocked: true });
        return;
      }
    }

    const ticketNumber = "AB-" + new Date(nowMs).toISOString().slice(2, 10).replace(/-/g, "") + "-" + Math.floor(100 + Math.random() * 900);
    const payload = {
      ticketNumber,
      medium: "anruf",
      providerId,
      phoneNumber,
      studio: String(provCfg.studioName || body.studio || ""),
      customerUid: "",
      customerName: String(body.CallerName || "Unbekannter Anrufer"),
      isNewContact: true,
      category: missedCall ? "Verpasster Anruf" : "Anrufbeantworter",
      status: missedCall ? "verpasst" : "neu",
      audioUrl: recordingUrl,
      durationSec: Number(body.RecordingDuration || body.durationSec || 0),
      consentAnnouncementPlayed: consentPlayed,
      transcript: consentPlayed ? transcript : "",
      transcriptStatus: missedCall ? "keine_aufnahme" : (consentPlayed ? (transcript ? "fertig" : "ausstehend") : "gesperrt_ohne_einwilligung"),
      summary: missedCall ? "Verpasster Anruf ohne Nachricht." : (transcript ? transcript.slice(0, 140) : "Neue Sprachnachricht eingegangen."),
      callbackRequested: missedCall,
      missedCall,
      isSimulatedTest: false,
      history: [{ at: nowMs, actor: `Webhook (${providerId})`, text: missedCall ? "Verpasster Anruf eingegangen." : "Sprachnachricht per Webhook gespeichert." }],
      createdAt: nowMs,
      updatedAt: nowMs
    };

    const ref = await db.collection("voicemail_tickets").add(payload);
    await db.collection("support_tickets").doc("vm_" + ref.id).set({
      ticketNumber,
      medium: "anruf",
      voicemailTicketId: ref.id,
      phoneNumber,
      studio: payload.studio,
      customerName: payload.customerName,
      category: payload.category,
      status: "offen",
      lastMessage: payload.summary,
      archived: false,
      createdAt: nowMs,
      updatedAt: nowMs
    }, { merge: true });

    await db.collection("voicemail_providers").doc(providerId).set({
      connected: true,
      status: "online",
      lastWebhookAt: nowMs,
      lastError: ""
    }, { merge: true });

    res.status(200).json({ ok: true, ticketId: ref.id, ticketNumber });
  } catch (err) {
    res.status(500).json({ ok: false, error: String((err && err.message) || err) });
  }
});
