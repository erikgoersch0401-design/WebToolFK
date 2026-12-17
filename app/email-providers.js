// =========================================================================
// FitnessKind WebTool — Top 100 E-Mail-Anbieter Katalog (Top 6 + Suche)
//   Enthält DACH-Platzhirsche, globale Webmail-Dienste, Datenschutz-Provider,
//   europäische Telekom-Anbieter sowie Business-/Hosting-Server (IMAP/SMTP).
// =========================================================================
(function (global) {
  "use strict";

  function escHtml(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function p(rank, id, name, domain, opts) {
    const o = opts || {};
    const aliases = Array.isArray(o.aliases) && o.aliases.length
      ? o.aliases
      : (domain ? [domain] : []);
    return {
      rank,
      id,
      name,
      domain: domain || "",
      aliases,
      brandColor: o.color || "#dc2626",
      short: o.short || name.slice(0, 2).toUpperCase(),
      top6: !!o.top6,
      region: o.region || "Global",
      authType: o.authType || "imap", // "oauth_google" | "oauth_microsoft" | "imap" | "bridge" | "web_only"
      imapHost: o.imapHost || (domain ? `imap.${domain}` : ""),
      imapPort: Number(o.imapPort || 993),
      smtpHost: o.smtpHost || (domain ? `smtp.${domain}` : ""),
      smtpPort: Number(o.smtpPort || 465),
      hint: o.hint || ""
    };
  }

  const LIST = [
    // ================= TOP 6 (mit Markenlogo direkt sichtbar) =================
    p(1, "gmail", "Gmail", "gmail.com", {
      top6: true,
      aliases: ["gmail.com", "googlemail.com"],
      color: "#EA4335",
      short: "M",
      region: "Global / DACH",
      authType: "oauth_google",
      imapHost: "imap.gmail.com",
      imapPort: 993,
      smtpHost: "smtp.gmail.com",
      smtpPort: 465,
      hint: "Direkte Cloud-Verbindung über Google OAuth (Client-ID & Client-Secret): Einmalig verknüpfen, danach geräteübergreifend nutzbar."
    }),
    p(2, "webde", "WEB.DE", "web.de", {
      top6: true,
      aliases: ["web.de", "email.de"],
      color: "#1C449C",
      short: "WEB",
      region: "Deutschland",
      authType: "imap",
      imapHost: "imap.web.de",
      imapPort: 993,
      smtpHost: "smtp.web.de",
      smtpPort: 587,
      hint: "Bei WEB.DE vorher im Postfach unter Einstellungen → POP3/IMAP Abruf die Option „IMAP einschalten“ aktivieren."
    }),
    p(3, "gmx", "GMX", "gmx.de", {
      top6: true,
      aliases: ["gmx.de", "gmx.net", "gmx.at", "gmx.ch", "gmx.com"],
      color: "#1C449B",
      short: "GMX",
      region: "DACH / Global",
      authType: "imap",
      imapHost: "imap.gmx.net",
      imapPort: 993,
      smtpHost: "mail.gmx.net",
      smtpPort: 587,
      hint: "Bei GMX vorher im Webmail unter Einstellungen → POP3/IMAP Abruf den externen Zugriff per IMAP aktivieren."
    }),
    p(4, "outlook", "Outlook", "outlook.com", {
      top6: true,
      aliases: ["outlook.com", "outlook.de", "hotmail.com", "hotmail.de", "live.com", "live.de", "msn.com"],
      color: "#0078D4",
      short: "OL",
      region: "Global / DACH",
      authType: "oauth_microsoft",
      imapHost: "outlook.office365.com",
      imapPort: 993,
      smtpHost: "smtp.office365.com",
      smtpPort: 587,
      hint: "Microsoft Outlook / Hotmail / Live: Bei aktiver 2-Faktor-Anmeldung bitte ein App-Passwort aus dem Microsoft-Konto verwenden."
    }),
    p(5, "icloud", "iCloud Mail", "icloud.com", {
      top6: true,
      aliases: ["icloud.com", "me.com", "mac.com"],
      color: "#147EFB",
      short: "iC",
      region: "Global / Apple",
      authType: "imap",
      imapHost: "imap.mail.me.com",
      imapPort: 993,
      smtpHost: "smtp.mail.me.com",
      smtpPort: 587,
      hint: "Apple iCloud benötigt ein anwendungsspezifisches Passwort: unter account.apple.com → Anmeldung und Sicherheit → App-spezifische Passwörter."
    }),
    p(6, "yahoo", "Yahoo Mail", "yahoo.de", {
      top6: true,
      aliases: ["yahoo.de", "yahoo.com", "ymail.com", "rocketmail.com"],
      color: "#6001D2",
      short: "Y!",
      region: "Global / DACH",
      authType: "imap",
      imapHost: "imap.mail.yahoo.com",
      imapPort: 993,
      smtpHost: "smtp.mail.yahoo.com",
      smtpPort: 465,
      hint: "Für Yahoo Mail im Kontosicherheits-Bereich ein separates App-Passwort für Drittanbieter-Clients erzeugen."
    }),

    // ================= DACH & DEUTSCHLAND (7..32) =================
    p(7, "tonline", "T-Online", "t-online.de", { color: "#E20074", short: "T", region: "Deutschland", imapHost: "secureimap.t-online.de", smtpHost: "securesmtp.t-online.de", smtpPort: 465, hint: "T-Online nutzt ein eigenes „Passwort für E-Mail-Programme“ aus dem Telekom E-Mail-Center (nicht das normale Telekom-Login)." }),
    p(8, "freenet", "Freenet Mail", "freenet.de", { color: "#009E49", short: "FN", region: "Deutschland", imapHost: "mx.freenet.de", smtpHost: "mx.freenet.de", smtpPort: 587, hint: "Im Freenet Postfach unter Einstellungen → Versand & Empfang den POP3/IMAP-Zugriff freigeben." }),
    p(9, "vodafone", "Vodafone Mail", "vodafone.de", { aliases: ["vodafone.de", "vodafonemail.de", "kabelmail.de"], color: "#E60000", short: "VF", region: "Deutschland", imapHost: "imap.vodafonemail.de", smtpHost: "smtp.vodafonemail.de", smtpPort: 465 }),
    p(10, "ionos", "IONOS / 1&1", "ionos.de", { aliases: ["ionos.de", "1und1.de", "ionos.com"], color: "#003D8F", short: "1&1", region: "Deutschland", imapHost: "imap.ionos.de", smtpHost: "smtp.ionos.de", smtpPort: 587 }),
    p(11, "strato", "Strato", "strato.de", { color: "#FF6600", short: "ST", region: "Deutschland", imapHost: "imap.strato.de", smtpHost: "smtp.strato.de", smtpPort: 465 }),
    p(12, "o2mail", "O2 Mail", "o2mail.de", { aliases: ["o2mail.de", "o2online.de"], color: "#0019A5", short: "O2", region: "Deutschland", imapHost: "imap.o2mail.de", smtpHost: "mail.o2mail.de", smtpPort: 465 }),
    p(13, "posteo", "Posteo", "posteo.de", { aliases: ["posteo.de", "posteo.net", "posteo.at", "posteo.ch"], color: "#2D7A31", short: "PO", region: "Deutschland · Datenschutz", imapHost: "posteo.de", smtpHost: "posteo.de", smtpPort: 465 }),
    p(14, "mailbox", "Mailbox.org", "mailbox.org", { color: "#4D8E31", short: "MB", region: "Deutschland · Datenschutz", imapHost: "imap.mailbox.org", smtpHost: "smtp.mailbox.org", smtpPort: 465 }),
    p(15, "tuta", "Tuta (Tutanota)", "tuta.com", { aliases: ["tuta.com", "tutanota.com", "tutanota.de", "tuta.io", "keemail.me"], color: "#840010", short: "TU", region: "Deutschland · Verschlüsselt", authType: "web_only", imapHost: "", smtpHost: "", hint: "Tuta unterstützt systembedingt kein Standard-IMAP/SMTP, sondern arbeitet nur direkt über App/Webclient." }),
    p(16, "mailde", "Mail.de", "mail.de", { color: "#0066B3", short: "MD", region: "Deutschland", imapHost: "imap.mail.de", smtpHost: "smtp.mail.de", smtpPort: 465 }),
    p(17, "arcor", "Arcor Mail", "arcor.de", { color: "#E60000", short: "AR", region: "Deutschland", imapHost: "imap.arcor.de", smtpHost: "mail.arcor.de", smtpPort: 465 }),
    p(18, "alice", "Alice / Hansenet", "alice-dsl.de", { aliases: ["alice-dsl.de", "alice-dsl.net", "hanse.net"], color: "#005AA0", short: "AL", region: "Deutschland", imapHost: "imap.alice-dsl.de", smtpHost: "smtp.alice-dsl.de", smtpPort: 465 }),
    p(19, "netcologne", "NetCologne", "netcologne.de", { color: "#CC0033", short: "NC", region: "Deutschland", imapHost: "imap.netcologne.de", smtpHost: "smtp.netcologne.de", smtpPort: 587 }),
    p(20, "mnet", "M-net Mail", "mnet-mail.de", { aliases: ["mnet-mail.de", "m-net.de"], color: "#005CA9", short: "MN", region: "Deutschland", imapHost: "mail.mnet-online.de", smtpHost: "mail.mnet-online.de", smtpPort: 587 }),
    p(21, "ewetel", "EWE Tel", "ewetel.net", { color: "#E30613", short: "EW", region: "Deutschland", imapHost: "imap.ewe.net", smtpHost: "smtp.ewe.net", smtpPort: 587 }),
    p(22, "versatel", "Versatel", "versatel.de", { color: "#004F9F", short: "VT", region: "Deutschland", imapHost: "imap.versatel.de", smtpHost: "smtp.versatel.de", smtpPort: 587 }),
    p(23, "pyur", "PŸUR Mail", "pyur.net", { aliases: ["pyur.net", "primacom.net", "telecolumbus.de"], color: "#009FE3", short: "PY", region: "Deutschland", imapHost: "mail.pyur.net", smtpHost: "mail.pyur.net", smtpPort: 587 }),
    p(24, "bluewin", "Bluewin (Swisscom)", "bluewin.ch", { aliases: ["bluewin.ch", "bluemail.ch"], color: "#001155", short: "BW", region: "Schweiz", imapHost: "imaps.bluewin.ch", smtpHost: "smtpauths.bluewin.ch", smtpPort: 465 }),
    p(25, "sunrise", "Sunrise Mail", "sunrise.ch", { color: "#DA291C", short: "SR", region: "Schweiz", imapHost: "imap.sunrise.ch", smtpHost: "smtp.sunrise.ch", smtpPort: 465 }),
    p(26, "hispeed", "Hispeed (UPC)", "hispeed.ch", { aliases: ["hispeed.ch", "upcmail.ch"], color: "#FF6200", short: "HS", region: "Schweiz", imapHost: "imap.hispeed.ch", smtpHost: "smtp.hispeed.ch", smtpPort: 465 }),
    p(27, "infomaniak", "Infomaniak Mail", "ik.me", { aliases: ["ik.me", "infomaniak.com", "etik.com"], color: "#0098FF", short: "IK", region: "Schweiz", imapHost: "mail.infomaniak.com", smtpHost: "mail.infomaniak.com", smtpPort: 465 }),
    p(28, "smartmail", "Smart-Mail.de", "smart-mail.de", { color: "#2563EB", short: "SM", region: "Deutschland", imapHost: "imap.smart-mail.de", smtpHost: "smtp.smart-mail.de", smtpPort: 587 }),
    p(29, "a1", "A1 Mail", "a1.net", { aliases: ["a1.net", "utanet.at"], color: "#E4002B", short: "A1", region: "Österreich", imapHost: "imap.a1.net", smtpHost: "smtp.a1.net", smtpPort: 587 }),
    p(30, "magenta", "Magenta / Chello", "magenta.at", { aliases: ["magenta.at", "chello.at"], color: "#E20074", short: "MG", region: "Österreich", imapHost: "mail.magenta.at", smtpHost: "mail.magenta.at", smtpPort: 587 }),
    p(31, "drei", "Drei Mail", "drei.at", { color: "#111827", short: "3", region: "Österreich", imapHost: "imap.drei.at", smtpHost: "smtp.drei.at", smtpPort: 587 }),
    p(32, "liwest", "LIWEST Mail", "liwest.at", { color: "#006BB6", short: "LW", region: "Österreich", imapHost: "mail.liwest.at", smtpHost: "mail.liwest.at", smtpPort: 587 }),

    // ================= DATENSCHUTZ & UNABHÄNGIG (33..45) =================
    p(33, "proton", "Proton Mail", "proton.me", { aliases: ["proton.me", "protonmail.com", "pm.me", "protonmail.ch"], color: "#6D4AFF", short: "PR", region: "Schweiz · Ende-zu-Ende", authType: "bridge", imapHost: "127.0.0.1", imapPort: 1143, smtpHost: "127.0.0.1", smtpPort: 1025, hint: "Proton Mail benötigt für IMAP/SMTP die lokale Proton Mail Bridge (Port 1143 / 1025)." }),
    p(34, "fastmail", "Fastmail", "fastmail.com", { aliases: ["fastmail.com", "fastmail.de", "fastmail.fm"], color: "#284A7E", short: "FM", region: "Global", imapHost: "imap.fastmail.com", smtpHost: "smtp.fastmail.com", smtpPort: 465 }),
    p(35, "startmail", "StartMail", "startmail.com", { color: "#1A56DB", short: "ST", region: "Niederlande · Datenschutz", imapHost: "imap.startmail.com", smtpHost: "smtp.startmail.com", smtpPort: 465 }),
    p(36, "runbox", "Runbox", "runbox.com", { color: "#0F4C81", short: "RB", region: "Norwegen · Datenschutz", imapHost: "mail.runbox.com", smtpHost: "mail.runbox.com", smtpPort: 465 }),
    p(37, "soverin", "Soverin", "soverin.net", { color: "#334155", short: "SV", region: "Niederlande", imapHost: "imap.soverin.net", smtpHost: "smtp.soverin.net", smtpPort: 587 }),
    p(38, "mailfence", "Mailfence", "mailfence.com", { color: "#E65100", short: "MF", region: "Belgien · Datenschutz", imapHost: "imap.mailfence.com", smtpHost: "smtp.mailfence.com", smtpPort: 465 }),
    p(39, "disroot", "Disroot", "disroot.org", { color: "#50162D", short: "DR", region: "Open Source", imapHost: "disroot.org", smtpHost: "disroot.org", smtpPort: 587 }),
    p(40, "riseup", "Riseup Mail", "riseup.net", { color: "#B91C1C", short: "RU", region: "Privacy / Kollektiv", imapHost: "mail.riseup.net", smtpHost: "mail.riseup.net", smtpPort: 465 }),
    p(41, "kolabnow", "Kolab Now", "kolabnow.com", { color: "#D97706", short: "KN", region: "Schweiz", imapHost: "imap.kolabnow.com", smtpHost: "smtp.kolabnow.com", smtpPort: 587 }),
    p(42, "hushmail", "Hushmail", "hushmail.com", { color: "#006699", short: "HM", region: "Kanada · Verschlüsselt", imapHost: "imap.hushmail.com", smtpHost: "smtp.hushmail.com", smtpPort: 587 }),
    p(43, "directbox", "Directbox", "directbox.com", { color: "#2563EB", short: "DB", region: "Deutschland", imapHost: "imap.directbox.com", smtpHost: "smtp.directbox.com", smtpPort: 465 }),
    p(44, "hey", "HEY Mail", "hey.com", { color: "#5A24EB", short: "HY", region: "USA", authType: "web_only", imapHost: "", smtpHost: "", hint: "HEY verzichtet bewusst auf klassisches IMAP/SMTP (Zugriff per HEY-App oder Forwarding)." }),
    p(45, "migadu", "Migadu", "migadu.com", { color: "#0D9488", short: "MG", region: "Schweiz · Domains", imapHost: "imap.migadu.com", smtpHost: "smtp.migadu.com", smtpPort: 465 }),

    // ================= GLOBAL / US / UK / KANADA / AUSTRALIEN (46..68) =================
    p(46, "aol", "AOL Mail", "aol.com", { aliases: ["aol.com", "aol.de", "aim.com"], color: "#1A1A1A", short: "AO", region: "Global / USA", imapHost: "imap.aol.com", smtpHost: "smtp.aol.com", smtpPort: 465 }),
    p(47, "mailcom", "Mail.com", "mail.com", { aliases: ["mail.com", "email.com", "usa.com", "consultant.com", "engineer.com"], color: "#005596", short: "MC", region: "Global", imapHost: "imap.mail.com", smtpHost: "smtp.mail.com", smtpPort: 465 }),
    p(48, "zoho", "Zoho Mail", "zoho.com", { aliases: ["zoho.com", "zohomail.eu", "zohomail.com"], color: "#089949", short: "ZH", region: "Global / Business", imapHost: "imap.zoho.eu", smtpHost: "smtp.zoho.eu", smtpPort: 465 }),
    p(49, "yandex", "Yandex Mail", "yandex.com", { aliases: ["yandex.com", "yandex.ru", "ya.ru"], color: "#FC3F1D", short: "YX", region: "International", imapHost: "imap.yandex.com", smtpHost: "smtp.yandex.com", smtpPort: 465 }),
    p(50, "mailru", "Mail.ru", "mail.ru", { aliases: ["mail.ru", "bk.ru", "inbox.ru", "list.ru"], color: "#005FF9", short: "MR", region: "International", imapHost: "imap.mail.ru", smtpHost: "smtp.mail.ru", smtpPort: 465 }),
    p(51, "rambler", "Rambler Mail", "rambler.ru", { color: "#315EFB", short: "RM", region: "International", imapHost: "imap.rambler.ru", smtpHost: "smtp.rambler.ru", smtpPort: 465 }),
    p(52, "comcast", "Comcast / Xfinity", "comcast.net", { aliases: ["comcast.net", "xfinity.com"], color: "#61259E", short: "XF", region: "USA", imapHost: "imap.comcast.net", smtpHost: "smtp.comcast.net", smtpPort: 587 }),
    p(53, "att", "AT&T Mail", "att.net", { aliases: ["att.net", "sbcglobal.net", "bellsouth.net"], color: "#00A8E0", short: "AT", region: "USA", imapHost: "imap.mail.att.net", smtpHost: "smtp.mail.att.net", smtpPort: 465 }),
    p(54, "verizon", "Verizon Mail", "verizon.net", { color: "#CD040B", short: "VZ", region: "USA", imapHost: "imap.aol.com", smtpHost: "smtp.verizon.net", smtpPort: 465 }),
    p(55, "cox", "Cox Webmail", "cox.net", { color: "#005596", short: "CX", region: "USA", imapHost: "imap.cox.net", smtpHost: "smtp.cox.net", smtpPort: 587 }),
    p(56, "spectrum", "Spectrum / Charter", "charter.net", { aliases: ["charter.net", "spectrum.net", "rr.com"], color: "#0074D9", short: "SP", region: "USA", imapHost: "mobile.charter.net", smtpHost: "mobile.charter.net", smtpPort: 587 }),
    p(57, "earthlink", "EarthLink", "earthlink.net", { color: "#FF6A00", short: "EL", region: "USA", imapHost: "imap.earthlink.net", smtpHost: "smtpauth.earthlink.net", smtpPort: 587 }),
    p(58, "btmail", "BT Mail", "btinternet.com", { aliases: ["btinternet.com", "btopenworld.com", "talk21.com"], color: "#5514B4", short: "BT", region: "Großbritannien", imapHost: "mail.btinternet.com", smtpHost: "mail.btinternet.com", smtpPort: 465 }),
    p(59, "skymail", "Sky Mail", "sky.com", { color: "#0072C9", short: "SK", region: "Großbritannien", imapHost: "imap.tools.sky.com", smtpHost: "smtp.tools.sky.com", smtpPort: 465 }),
    p(60, "virginmedia", "Virgin Media", "virginmedia.com", { aliases: ["virginmedia.com", "ntlworld.com", "blueyonder.co.uk"], color: "#ED1C24", short: "VM", region: "Großbritannien", imapHost: "imap.virginmedia.com", smtpHost: "smtp.virginmedia.com", smtpPort: 465 }),
    p(61, "talktalk", "TalkTalk", "talktalk.net", { color: "#7B1FA2", short: "TT", region: "Großbritannien", imapHost: "mail.talktalk.net", smtpHost: "smtp.talktalk.net", smtpPort: 587 }),
    p(62, "plusnet", "Plusnet", "plus.com", { color: "#B80049", short: "PN", region: "Großbritannien", imapHost: "imap.plus.net", smtpHost: "relay.plus.net", smtpPort: 587 }),
    p(63, "shaw", "Shaw Webmail", "shaw.ca", { color: "#0082C8", short: "SH", region: "Kanada", imapHost: "imap.shaw.ca", smtpHost: "mail.shaw.ca", smtpPort: 587 }),
    p(64, "rogers", "Rogers Member", "rogers.com", { color: "#DA291C", short: "RG", region: "Kanada", imapHost: "imap.mail.yahoo.com", smtpHost: "smtp.mail.yahoo.com", smtpPort: 465 }),
    p(65, "bellca", "Bell / Sympatico", "bell.net", { aliases: ["bell.net", "sympatico.ca"], color: "#003778", short: "BL", region: "Kanada", imapHost: "imap.bell.net", smtpHost: "smtphm.sympatico.ca", smtpPort: 587 }),
    p(66, "telus", "Telus Webmail", "telus.net", { color: "#4B286D", short: "TL", region: "Kanada", imapHost: "imap.telus.net", smtpHost: "smtp.telus.net", smtpPort: 587 }),
    p(67, "optus", "Optus Zoo", "optusnet.com.au", { color: "#00A3AD", short: "OP", region: "Australien", imapHost: "mail.optusnet.com.au", smtpHost: "mail.optusnet.com.au", smtpPort: 587 }),
    p(68, "bigpond", "BigPond / Telstra", "bigpond.com", { aliases: ["bigpond.com", "bigpond.net.au"], color: "#0064D2", short: "BP", region: "Australien", imapHost: "imap.telstra.com", smtpHost: "smtp.telstra.com", smtpPort: 465 }),

    // ================= EUROPA REGIONAL (69..88) =================
    p(69, "orangefr", "Orange France", "orange.fr", { aliases: ["orange.fr", "wanadoo.fr"], color: "#FF7900", short: "OR", region: "Frankreich", imapHost: "imap.orange.fr", smtpHost: "smtp.orange.fr", smtpPort: 465 }),
    p(70, "freefr", "Free.fr", "free.fr", { color: "#CC0000", short: "FR", region: "Frankreich", imapHost: "imap.free.fr", smtpHost: "smtp.free.fr", smtpPort: 465 }),
    p(71, "sfr", "SFR Mail", "sfr.fr", { aliases: ["sfr.fr", "neuf.fr"], color: "#E2001A", short: "SF", region: "Frankreich", imapHost: "imap.sfr.fr", smtpHost: "smtp.sfr.fr", smtpPort: 465 }),
    p(72, "laposte", "LaPoste.net", "laposte.net", { color: "#FFD200", short: "LP", region: "Frankreich", imapHost: "imap.laposte.net", smtpHost: "smtp.laposte.net", smtpPort: 465 }),
    p(73, "bbox", "Bouygues / Bbox", "bbox.fr", { color: "#0055A4", short: "BB", region: "Frankreich", imapHost: "imap.bbox.fr", smtpHost: "smtp.bbox.fr", smtpPort: 587 }),
    p(74, "libero", "Libero Mail", "libero.it", { color: "#005EA8", short: "LB", region: "Italien", imapHost: "imapmail.libero.it", smtpHost: "smtp.libero.it", smtpPort: 465 }),
    p(75, "virgilio", "Virgilio Mail", "virgilio.it", { color: "#D52B1E", short: "VR", region: "Italien", imapHost: "in.virgilio.it", smtpHost: "out.virgilio.it", smtpPort: 465 }),
    p(76, "timit", "TIM / Alice.it", "tim.it", { aliases: ["tim.it", "alice.it", "tin.it"], color: "#004691", short: "TM", region: "Italien", imapHost: "imap.tim.it", smtpHost: "smtp.tim.it", smtpPort: 465 }),
    p(77, "tiscali", "Tiscali Mail", "tiscali.it", { color: "#00A19A", short: "TS", region: "Italien", imapHost: "imap.tiscali.it", smtpHost: "smtp.tiscali.it", smtpPort: 465 }),
    p(78, "aruba", "Aruba Mail", "aruba.it", { aliases: ["aruba.it", "pec.it"], color: "#F15A22", short: "AB", region: "Italien", imapHost: "imaps.aruba.it", smtpHost: "smtps.aruba.it", smtpPort: 465 }),
    p(79, "seznam", "Seznam.cz", "seznam.cz", { aliases: ["seznam.cz", "email.cz", "post.cz"], color: "#CC0000", short: "SZ", region: "Tschechien", imapHost: "imap.seznam.cz", smtpHost: "smtp.seznam.cz", smtpPort: 465 }),
    p(80, "centrum", "Centrum.cz", "centrum.cz", { color: "#F97316", short: "CT", region: "Tschechien", imapHost: "imap.centrum.cz", smtpHost: "smtp.centrum.cz", smtpPort: 465 }),
    p(81, "wppl", "WP Poczta", "wp.pl", { color: "#E30613", short: "WP", region: "Polen", imapHost: "imap.wp.pl", smtpHost: "smtp.wp.pl", smtpPort: 465 }),
    p(82, "onetpl", "Onet Poczta", "onet.pl", { aliases: ["onet.pl", "op.pl", "poczta.onet.pl"], color: "#FACC15", short: "ON", region: "Polen", imapHost: "imap.poczta.onet.pl", smtpHost: "smtp.poczta.onet.pl", smtpPort: 465 }),
    p(83, "interia", "Interia Poczta", "interia.pl", { color: "#0066CC", short: "IN", region: "Polen", imapHost: "poczta.interia.pl", smtpHost: "poczta.interia.pl", smtpPort: 465 }),
    p(84, "o2pl", "Poczta o2.pl", "o2.pl", { aliases: ["o2.pl", "tlen.pl"], color: "#0284C7", short: "O2", region: "Polen", imapHost: "poczta.o2.pl", smtpHost: "poczta.o2.pl", smtpPort: 465 }),
    p(85, "ziggo", "Ziggo Mail", "ziggo.nl", { aliases: ["ziggo.nl", "chello.nl", "home.nl"], color: "#F58220", short: "ZG", region: "Niederlande", imapHost: "imap.ziggo.nl", smtpHost: "smtp.ziggo.nl", smtpPort: 587 }),
    p(86, "kpn", "KPN Mail", "kpnmail.nl", { aliases: ["kpnmail.nl", "planet.nl", "hetnet.nl"], color: "#009900", short: "KP", region: "Niederlande", imapHost: "imap.kpnmail.nl", smtpHost: "smtp.kpnmail.nl", smtpPort: 587 }),
    p(87, "telenet", "Telenet Mail", "telenet.be", { color: "#FFC20E", short: "TN", region: "Belgien", imapHost: "imap.telenet.be", smtpHost: "smtp.telenet.be", smtpPort: 587 }),
    p(88, "proximus", "Proximus / Skynet", "proximus.be", { aliases: ["proximus.be", "skynet.be"], color: "#5C2D91", short: "PX", region: "Belgien", imapHost: "imap.proximus.be", smtpHost: "relay.proximus.be", smtpPort: 587 }),

    // ================= BUSINESS / HOSTING / ASIEN (89..100) =================
    p(89, "googleworkspace", "Google Workspace", "ihre-domain.de", { aliases: ["ihre-domain.de"], color: "#4285F4", short: "GW", region: "Business · Eigene Domain", authType: "oauth_google", imapHost: "imap.gmail.com", smtpHost: "smtp.gmail.com", smtpPort: 465, hint: "Eigene Unternehmensdomain über Google Workspace: Die Anmeldung erfolgt technisch wie bei Gmail über Google OAuth." }),
    p(90, "m365", "Microsoft 365 Business", "ihre-domain.de", { aliases: ["ihre-domain.de"], color: "#0078D4", short: "365", region: "Business · Exchange", authType: "oauth_microsoft", imapHost: "outlook.office365.com", smtpHost: "smtp.office365.com", smtpPort: 587 }),
    p(91, "workmail", "Amazon WorkMail", "awsapps.com", { color: "#FF9900", short: "AW", region: "Business · AWS", imapHost: "imap.mail.eu-west-1.awsapps.com", smtpHost: "smtp.mail.eu-west-1.awsapps.com", smtpPort: 465 }),
    p(92, "hetzner", "Hetzner Mail", "your-server.de", { aliases: ["your-server.de", "hetzner.de"], color: "#D50C2D", short: "HZ", region: "Deutschland · Hosting", imapHost: "mail.your-server.de", smtpHost: "mail.your-server.de", smtpPort: 465 }),
    p(93, "allinkl", "ALL-INKL Mail", "kasserver.com", { aliases: ["kasserver.com", "all-inkl.com"], color: "#1E40AF", short: "AI", region: "Deutschland · Hosting", imapHost: "w00.kasserver.com", smtpHost: "w00.kasserver.com", smtpPort: 465 }),
    p(94, "mittwald", "Mittwald Mail", "mittwald.de", { color: "#0069B4", short: "MW", region: "Deutschland · Hosting", imapHost: "mail.agenturserver.de", smtpHost: "mail.agenturserver.de", smtpPort: 465 }),
    p(95, "domainfactory", "DomainFactory", "df.eu", { aliases: ["df.eu", "kundenserver.de"], color: "#1E3A8A", short: "DF", region: "Deutschland · Hosting", imapHost: "sslin.df.eu", smtpHost: "sslout.df.eu", smtpPort: 465 }),
    p(96, "hosteurope", "Host Europe", "hosteurope.de", { color: "#0055A4", short: "HE", region: "Deutschland · Hosting", imapHost: "webpack.hosteurope.de", smtpHost: "webpack.hosteurope.de", smtpPort: 465 }),
    p(97, "godaddy", "GoDaddy Email", "secureserver.net", { color: "#1BDBDB", short: "GD", region: "Global · Hosting", imapHost: "imap.secureserver.net", smtpHost: "smtpout.secureserver.net", smtpPort: 465 }),
    p(98, "titan", "Hostinger / Titan", "titan.email", { aliases: ["titan.email", "hostinger.com"], color: "#673DE6", short: "TT", region: "Global · Hosting", imapHost: "imap.titan.email", smtpHost: "smtp.titan.email", smtpPort: 465 }),
    p(99, "naver", "Naver Mail", "naver.com", { color: "#03C75A", short: "NV", region: "Südkorea", imapHost: "imap.naver.com", smtpHost: "smtp.naver.com", smtpPort: 587 }),
    p(100, "qqmail", "QQ / NetEase 163", "qq.com", { aliases: ["qq.com", "163.com", "126.com"], color: "#12B7F5", short: "QQ", region: "Asien", imapHost: "imap.qq.com", smtpHost: "smtp.qq.com", smtpPort: 465 })
  ];

  function renderLogoHtml(provider, sizePx) {
    const s = Number(sizePx || 40);
    const id = (provider && provider.id) || "";
    if (id === "gmail") {
      return `<svg viewBox="0 0 48 48" width="${s}" height="${s}" aria-hidden="true">
        <path fill="#4285F4" d="M6 14.5V37a3 3 0 0 0 3 3h6V23.2L6 16.5v-2z"/>
        <path fill="#34A853" d="M42 14.5V37a3 3 0 0 1-3 3h-6V23.2l9-6.7v-2z"/>
        <path fill="#FBBC05" d="M33 23.2V11.8l5.3-4a4.2 4.2 0 0 1 6.7 3.4V17l-12 6.2z"/>
        <path fill="#EA4335" d="M15 23.2V11.8L24 18.6l9-6.8v11.4L24 30l-9-6.8z"/>
        <path fill="#C5221F" d="M3 11.2A4.2 4.2 0 0 1 9.7 7.8l5.3 4v11.4L3 14.5v-3.3z"/>
      </svg>`;
    }
    if (id === "webde") {
      return `<svg viewBox="0 0 48 48" width="${s}" height="${s}" aria-hidden="true">
        <rect x="3" y="3" width="42" height="42" rx="11" fill="#FFCC00"/>
        <rect x="3" y="25" width="42" height="20" rx="9" fill="#1C449C"/>
        <text x="24" y="21" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="13" fill="#1C449C">WEB</text>
        <text x="24" y="39" text-anchor="middle" font-family="Arial,sans-serif" font-weight="800" font-size="11.5" fill="#FFFFFF">.DE</text>
      </svg>`;
    }
    if (id === "gmx") {
      return `<svg viewBox="0 0 48 48" width="${s}" height="${s}" aria-hidden="true">
        <rect x="3" y="3" width="42" height="42" rx="11" fill="#1C449B"/>
        <rect x="6" y="34" width="36" height="4" rx="2" fill="#4DA6FF"/>
        <text x="24" y="29" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="14.5" letter-spacing="0.5" fill="#FFFFFF">GMX</text>
      </svg>`;
    }
    if (id === "outlook") {
      return `<svg viewBox="0 0 48 48" width="${s}" height="${s}" aria-hidden="true">
        <rect x="15" y="7" width="28" height="34" rx="4" fill="#0364B8"/>
        <path fill="#28A8EA" d="M15 21h28v16a4 4 0 0 1-4 4H15V21z"/>
        <path fill="#0078D4" d="M15 21l14 9 14-9v16a4 4 0 0 1-4 4H15V21z"/>
        <rect x="5" y="13" width="22" height="22" rx="4" fill="#0A2767"/>
        <circle cx="16" cy="24" r="6" fill="none" stroke="#FFFFFF" stroke-width="2.6"/>
      </svg>`;
    }
    if (id === "icloud") {
      return `<svg viewBox="0 0 48 48" width="${s}" height="${s}" aria-hidden="true">
        <defs>
          <linearGradient id="fkIcloudBg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#5AC8FA"/>
            <stop offset="100%" stop-color="#147EFB"/>
          </linearGradient>
        </defs>
        <rect x="3" y="3" width="42" height="42" rx="11" fill="url(#fkIcloudBg)"/>
        <path fill="#FFFFFF" d="M32.5 32H16a6 6 0 0 1-.8-11.94A8.5 8.5 0 0 1 31.6 18.2a6.9 6.9 0 0 1 .9 13.8z"/>
        <path fill="none" stroke="#147EFB" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M17.5 22.5h13v7h-13zm0 0l6.5 4.2 6.5-4.2"/>
      </svg>`;
    }
    if (id === "yahoo") {
      return `<svg viewBox="0 0 48 48" width="${s}" height="${s}" aria-hidden="true">
        <rect x="3" y="3" width="42" height="42" rx="11" fill="#6001D2"/>
        <text x="24" y="32" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="22" fill="#FFFFFF">y!</text>
      </svg>`;
    }
    const bg = escHtml((provider && provider.brandColor) || "#374151");
    const abbr = escHtml(((provider && provider.short) || "EM").slice(0, 3));
    const fs = abbr.length >= 3 ? 12 : 15;
    return `<svg viewBox="0 0 48 48" width="${s}" height="${s}" aria-hidden="true">
      <rect x="3" y="3" width="42" height="42" rx="11" fill="${bg}"/>
      <text x="24" y="29" text-anchor="middle" font-family="Arial,sans-serif" font-weight="800" font-size="${fs}" fill="#FFFFFF">${abbr}</text>
    </svg>`;
  }

  function getTop6() {
    return LIST.filter(x => x.top6).slice(0, 6);
  }

  function findById(id) {
    const key = String(id || "").trim().toLowerCase();
    return LIST.find(x => x.id === key) || null;
  }

  function findByDomain(emailOrDomain) {
    let raw = String(emailOrDomain || "").trim().toLowerCase();
    if (!raw) return null;
    if (raw.includes("@")) raw = raw.split("@").pop().trim();
    if (!raw) return null;
    return LIST.find(x => x.domain === raw || x.aliases.includes(raw)) || null;
  }

  function search(query) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return LIST.slice();
    const cleaned = q.replace(/^@+/, "");
    const flatQ = cleaned.replace(/[\s\-_.]+/g, "");
    const norm = s => String(s || "").toLowerCase().replace(/[\s\-_.]+/g, "");
    return LIST.filter(x => {
      if (x.name.toLowerCase().includes(cleaned)) return true;
      if (x.domain.toLowerCase().includes(cleaned)) return true;
      if (x.region.toLowerCase().includes(cleaned)) return true;
      if (x.aliases.some(a => a.toLowerCase().includes(cleaned))) return true;
      if (flatQ && (norm(x.name).includes(flatQ) || norm(x.domain).includes(flatQ) || x.aliases.some(a => norm(a).includes(flatQ)))) return true;
      return false;
    });
  }

  const PORTAL_LINKS = {
    gmail: [
      { slot: "home", label: "Gmail Hauptseite", url: "https://mail.google.com/" },
      { slot: "oauthCredentials", label: "Google Cloud · OAuth Client-ID & Client-Secret", url: "https://console.cloud.google.com/apis/credentials" },
      { slot: "oauthConsent", label: "Google Cloud · OAuth-Zustimmungsbildschirm", url: "https://console.cloud.google.com/apis/credentials/consent" },
      { slot: "security", label: "Google-Konto · Sicherheit & App-Passwörter", url: "https://myaccount.google.com/security" },
      { slot: "permissions", label: "Google-Konto · Drittanbieter-Zugriffe", url: "https://myaccount.google.com/permissions" }
    ],
    googleworkspace: [
      { slot: "home", label: "Google Workspace Mail", url: "https://mail.google.com/" },
      { slot: "oauthCredentials", label: "Google Cloud · OAuth Client-ID & Client-Secret", url: "https://console.cloud.google.com/apis/credentials" },
      { slot: "oauthConsent", label: "Google Cloud · OAuth-Zustimmungsbildschirm", url: "https://console.cloud.google.com/apis/credentials/consent" },
      { slot: "security", label: "Google Admin-Konsole & Sicherheit", url: "https://admin.google.com/" }
    ],
    webde: [
      { slot: "home", label: "WEB.DE Hauptseite & Postfach", url: "https://web.de/" },
      { slot: "security", label: "WEB.DE · POP3/IMAP-Zugriff einschalten", url: "https://hilfe.web.de/pop-imap/einschalten.html" },
      { slot: "appPw", label: "WEB.DE · Zwei-Faktor-Schutz & App-Passwort", url: "https://hilfe.web.de/sicherheit/2fa/index.html" },
      { slot: "imapHelp", label: "WEB.DE · Offizielle IMAP/SMTP-Serverdaten", url: "https://hilfe.web.de/pop-imap/imap/imap-serverdaten.html" }
    ],
    gmx: [
      { slot: "home", label: "GMX Hauptseite & Postfach", url: "https://www.gmx.net/" },
      { slot: "security", label: "GMX · POP3/IMAP-Zugriff aktivieren", url: "https://hilfe.gmx.net/pop-imap/einschalten.html" },
      { slot: "imapHelp", label: "GMX · Offizielle IMAP/SMTP-Serverdaten", url: "https://hilfe.gmx.net/pop-imap/imap/imap-serverdaten.html" }
    ],
    outlook: [
      { slot: "home", label: "Outlook.com Hauptseite", url: "https://outlook.live.com/" },
      { slot: "security", label: "Microsoft-Konto · Sicherheit & App-Passwörter", url: "https://account.microsoft.com/security" },
      { slot: "imapHelp", label: "Microsoft Support · IMAP/SMTP-Serverdaten", url: "https://support.microsoft.com/de-de/office/pop-imap-und-smtp-einstellungen-f%C3%BCr-outlook-com-d088b986-291d-42b8-9564-9c414e2aa040" }
    ],
    m365: [
      { slot: "home", label: "Microsoft 365 Hauptseite", url: "https://www.office.com/" },
      { slot: "security", label: "Microsoft Konto · Sicherheitsinfos", url: "https://mysignins.microsoft.com/security-info" },
      { slot: "imapHelp", label: "Microsoft Support · IMAP/SMTP-Serverdaten", url: "https://support.microsoft.com/de-de/office/pop-imap-und-smtp-einstellungen-f%C3%BCr-outlook-com-d088b986-291d-42b8-9564-9c414e2aa040" }
    ],
    icloud: [
      { slot: "home", label: "iCloud Mail Hauptseite", url: "https://www.icloud.com/mail" },
      { slot: "security", label: "Apple Account · App-spezifische Passwörter", url: "https://account.apple.com/" },
      { slot: "appPw", label: "Apple Support · App-Passwort erstellen", url: "https://support.apple.com/de-de/102654" },
      { slot: "imapHelp", label: "Apple Support · iCloud IMAP/SMTP-Serverdaten", url: "https://support.apple.com/de-de/102525" }
    ],
    yahoo: [
      { slot: "home", label: "Yahoo Mail Hauptseite", url: "https://mail.yahoo.com/" },
      { slot: "security", label: "Yahoo Kontosicherheit · App-Passwort erstellen", url: "https://login.yahoo.com/myaccount/security/" },
      { slot: "imapHelp", label: "Yahoo Hilfe · Offizielle IMAP/SMTP-Serverdaten", url: "https://de.hilfe.yahoo.com/kb/SLN4075.html" }
    ],
    tonline: [
      { slot: "home", label: "T-Online E-Mail-Center", url: "https://email.t-online.de/" },
      { slot: "security", label: "Telekom Hilfe · E-Mail-Passwort einrichten", url: "https://www.telekom.de/hilfe/festnetz-internet-tv/e-mail/e-mail-adresse-passwoerter-und-sicherheit/passwort-fuer-e-mail-programme-einrichten" },
      { slot: "imapHelp", label: "Telekom Hilfe · IMAP/SMTP-Serverdaten", url: "https://www.telekom.de/hilfe/festnetz-internet-tv/e-mail/e-mail-adresse-passwoerter-und-sicherheit/e-mail-programm-einrichten-imap-pop3-smtp" }
    ],
    freenet: [
      { slot: "home", label: "freenet.de Hauptseite", url: "https://www.freenet.de/" },
      { slot: "security", label: "freenet E-Mail Einstellungen", url: "https://webmail.freenet.de/" }
    ],
    vodafone: [
      { slot: "home", label: "Vodafone E-Mail & MeinVodafone", url: "https://www.vodafone.de/mein-vodafone/e-mail" }
    ],
    ionos: [
      { slot: "home", label: "IONOS Webmail Hauptseite", url: "https://mail.ionos.de/" },
      { slot: "security", label: "IONOS Konto & Verträge", url: "https://login.ionos.de/" }
    ],
    strato: [
      { slot: "home", label: "STRATO Webmail Hauptseite", url: "https://webmail.strato.de/" },
      { slot: "security", label: "STRATO Kunden-Login", url: "https://www.strato.de/apps/CustomerService" }
    ],
    posteo: [{ slot: "home", label: "Posteo Hauptseite & Login", url: "https://posteo.de/" }],
    mailbox: [{ slot: "home", label: "mailbox.org Hauptseite & Login", url: "https://mailbox.org/" }],
    proton: [{ slot: "home", label: "Proton Mail Hauptseite", url: "https://mail.proton.me/" }],
    fastmail: [{ slot: "home", label: "Fastmail Hauptseite", url: "https://www.fastmail.com/" }],
    zoho: [{ slot: "home", label: "Zoho Mail Hauptseite", url: "https://mail.zoho.eu/" }],
    hetzner: [
      { slot: "home", label: "Hetzner Webmail", url: "https://webmail.your-server.de/" },
      { slot: "security", label: "Hetzner konsoleH", url: "https://konsoleh.your-server.de/" }
    ],
    allinkl: [
      { slot: "home", label: "ALL-INKL Webmail", url: "https://webmail.all-inkl.com/" },
      { slot: "security", label: "ALL-INKL KAS Login", url: "https://kas.all-inkl.com/" }
    ],
    aol: [{ slot: "home", label: "AOL Mail Hauptseite", url: "https://mail.aol.com/" }],
    mailcom: [{ slot: "home", label: "mail.com Hauptseite", url: "https://www.mail.com/" }],
    bluewin: [{ slot: "home", label: "Swisscom Bluewin Hauptseite", url: "https://www.bluewin.ch/" }],
    a1: [{ slot: "home", label: "A1 Mail Hauptseite", url: "https://www.a1.net/" }]
  };

  function urlHost(url) {
    try { return new URL(url).hostname; } catch (_) { return url; }
  }

  function buildBasePortalLinks(provider) {
    const prov = provider || null;
    const raw = (prov && PORTAL_LINKS[prov.id]) ? PORTAL_LINKS[prov.id].slice() : [];
    if (!raw.length && prov && prov.domain && !/^(ihre-domain|deine-domain|beispiel|example)/i.test(prov.domain)) {
      raw.push({
        slot: "home",
        label: `${prov.name} Hauptseite (${prov.domain})`,
        url: `https://${prov.domain}`
      });
    }
    return raw;
  }

  function getFieldLinks(provider, fieldKey) {
    const raw = buildBasePortalLinks(provider);
    if (!raw.length) return [];
    const key = String(fieldKey || "addr");
    const slotPriority = {
      addr: ["home", "security"],
      clientId: ["oauthCredentials", "oauthConsent", "home", "security"],
      clientSecret: ["oauthCredentials", "security", "oauthConsent", "home"],
      refreshToken: ["oauthCredentials", "permissions", "security", "home"],
      password: ["security", "appPw", "home"],
      imap: ["imapHelp", "security", "home"],
      imapPort: ["imapHelp", "security", "home"],
      smtp: ["imapHelp", "security", "home"],
      smtpPort: ["imapHelp", "security", "home"]
    };
    const order = slotPriority[key] || ["home", "security", "imapHelp"];
    const sorted = raw.slice().sort((a, b) => {
      const ia = order.indexOf(a.slot || "home");
      const ib = order.indexOf(b.slot || "home");
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    return sorted.map((item, idx) => {
      let label = item.label;
      if (idx === 0 && item.slot === "oauthCredentials") {
        if (key === "clientId") label = "Direkt zur Google Client-ID (OAuth-Zugangsdaten)";
        else if (key === "clientSecret") label = "Direkt zum Google Client-Secret (Anmeldedaten)";
        else if (key === "refreshToken") label = "Direkt zu den OAuth-Zugangsdaten (Google Cloud)";
      }
      return {
        label,
        url: item.url,
        host: urlHost(item.url),
        primary: idx === 0
      };
    });
  }

  function getProviderLinks(provider) {
    return buildBasePortalLinks(provider).map((item, idx) => ({
      label: item.label,
      url: item.url,
      host: urlHost(item.url),
      primary: idx === 0
    }));
  }

  function getFieldGuide(provider, fieldKey) {
    const prov = provider || null;
    const pname = (prov && prov.name) || "dein E-Mail-Anbieter";
    const pnameCap = (prov && prov.name) || "Dein E-Mail-Anbieter";
    const dom = (prov && prov.domain) || "deine-domain.de";
    const isGoogle = !!(prov && prov.authType === "oauth_google");
    const key = String(fieldKey || "addr");
    const links = getFieldLinks(prov, key);

    if (key === "addr") {
      return {
        fieldKey: "addr",
        title: "E-Mail-Adresse",
        subtitle: pnameCap,
        required: true,
        whatIs: `Das ist die vollständige Absender- und Anmeldeadresse deines Postfachs bei ${pname} (Name vor dem @ plus Domain, z. B. kontakt@${dom}).`,
        securityNote: "Mit dem Augensymbol rechts im Feld kannst du die Eingabe kurz verbergen.",
        steps: [
          `Öffne die Hauptseite bzw. das Postfach bei ${pname} und logge dich wie gewohnt ein.`,
          "Klicke oben rechts auf dein Profilbild bzw. den Kontonamen und lies die vollständige E-Mail-Adresse ab.",
          "Trage links den Namen vor dem @ exakt ein (die Domain-Endung bleibt automatisch stehen).",
          prov && Array.isArray(prov.aliases) && prov.aliases.length > 1
            ? `Falls dein Konto eine andere Endung nutzt, wähle sie direkt unter dem Feld über die Domain-Chips (${prov.aliases.map(a => "@" + a).join(", ")}).`
            : "Bei einer eigenen Domain kannst du die komplette Adresse direkt hier eintippen."
        ],
        links
      };
    }
    if (key === "clientId") {
      return {
        fieldKey: "clientId",
        title: "Google Client-ID",
        subtitle: `${pnameCap} · Google Cloud OAuth`,
        required: true,
        whatIs: "Die Google Client-ID ist die öffentliche OAuth-2.0-Kennung aus der Google Cloud Console (endet immer auf .apps.googleusercontent.com). Sie identifiziert diese Anwendung gegenüber Google für die sichere Postfach-Anmeldung ohne Passwort-Speicherung.",
        securityNote: "Standardmäßig verdeckt dargestellt – mit dem Augensymbol neben dem Feld nur bei Bedarf einblenden.",
        steps: [
          "Klicke unten auf „Direkt zur Google Client-ID (OAuth-Zugangsdaten)“ und wähle oben links dein gewünschtes Google-Cloud-Projekt (oder erstelle ein neues).",
          "Prüfe links im Menü unter „OAuth-Zustimmungsbildschirm“, dass der App-Status sowie deine E-Mail-Adresse als Testnutzer/Freigabe hinterlegt sind.",
          "Klicke unter „Anmeldedaten“ oben auf „+ Anmeldedaten erstellen“ → „OAuth-Client-ID“ und wähle den Anwendungstyp „Webanwendung“.",
          "Trage für die direkte Browser-Anmeldung unter „Autorisierte JavaScript-Quellen“ deine aktuelle Herkunftsadresse (z. B. https://deine-domain.de) sowie unter „Autorisierte Weiterleitungs-URIs“ gegebenenfalls die konfigurierte Rückruf-URL ein und klicke auf „Erstellen“.",
          "Kopiere die angezeigte Client-ID (Muster: 123456...-xxxx.apps.googleusercontent.com) vollständig hier hinein."
        ],
        links
      };
    }
    if (key === "clientSecret") {
      return {
        fieldKey: "clientSecret",
        title: "Google Client-Secret",
        subtitle: `${pnameCap} · Geheimer OAuth-Schlüssel`,
        required: true,
        whatIs: "Das Google Client-Secret („Clientschlüssel“) ist das dazugehörige geheime Gegenstück zur Google Client-ID (beginnt meist mit GOCSPX-...). Es wird benötigt, damit einmal erteilte Freigaben dauerhaft und sicher erneuert werden können.",
        securityNote: "Streng vertraulicher Schlüssel – im Feld standardmäßig maskiert und niemals öffentlich weitergeben.",
        steps: [
          "Klicke unten auf „Direkt zum Google Client-Secret (Anmeldedaten)“.",
          "Öffne in der Liste „OAuth 2.0-Client-IDs“ durch Klick auf den Namen genau die Client-ID, die du oben eingetragen hast.",
          "Auf der rechten Detailseite im Block „Clientschlüssel“ findest du den Wert (oft beginnend mit GOCSPX-...). Klicke auf das Kopieren-Symbol.",
          "Füge den kopierten Schlüssel genau hier ein. Falls nur ein Download vorliegt, öffne die JSON-Datei und kopiere das Feld \"client_secret\"."
        ],
        links
      };
    }
    if (key === "refreshToken") {
      return {
        fieldKey: "refreshToken",
        title: "Refresh-Token (optional)",
        subtitle: `${pnameCap} · Dauerhafte Freigabe`,
        required: false,
        whatIs: "Der OAuth Refresh-Token (beginnt meist mit 1//0...) speichert deine einmalige Google-Erlaubnis dauerhaft, sodass beim späteren Abrufen kein erneutes Login-Pop-up nötig ist.",
        securityNote: "Standardmäßig verdeckt. Bleibt das Feld leer, holt „In Cloud speichern & verbinden“ diesen Token per Google-Anmeldung automatisch.",
        steps: [
          "Empfohlener Standard: Feld einfach leer lassen und unten auf „In Cloud speichern & verbinden“ klicken – nach dem kurzen Google-Login wird der Token automatisch hinterlegt.",
          "Falls bereits eine funktionierende lokale Verbindung aktiv ist, übernimmt „Aus lokalem Dienst in Cloud übernehmen“ den vorhandenen Token mit einem Klick.",
          "Nur wenn du bereits manuell einen echten Refresh-Token (beginnend mit 1//0...) erzeugt hast, diesen direkt hier einfügen – kurzlebige Access-Tokens (ya29...) oder einmalige Anmeldecodes (4/0...) funktionieren hier nicht."
        ],
        links
      };
    }
    if (key === "password") {
      const appPwProvider = !!(prov && ["icloud", "yahoo", "outlook", "m365", "tonline", "webde", "gmx", "aol"].includes(prov.id));
      return {
        fieldKey: "password",
        title: "Passwort / App-Passwort",
        subtitle: `${pnameCap} · Postfach-Zugang`,
        required: true,
        whatIs: appPwProvider
          ? `Das Zugangs- bzw. App-Passwort authentifiziert diese Anwendung beim Postfach von ${pname}. Bei aktiver 2-Faktor-Authentifizierung (oder grundsätzlich bei iCloud, Yahoo und T-Online) verlangt ${pname} hierfür ein eigenes, im Konto erzeugtes App- bzw. E-Mail-Passwort statt des normalen Web-Logins.`
          : `Das Zugangs- bzw. App-Passwort prüft deine Berechtigung für den IMAP- und SMTP-Zugriff bei ${pname}.`,
        securityNote: "Passwörter werden aus Sicherheitsgründen nie vorab ausgefüllt und bleiben per Augensymbol verdeckt.",
        steps: [
          prov && prov.hint ? prov.hint : `Melde dich über den direkten Link unten in deinem Konto bei ${pname} an.`,
          prov && prov.id === "webde"
            ? "Im WEB.DE Postfach zuerst unter Einstellungen → POP3/IMAP Abruf „POP3 und IMAP Zugriff erlauben“ anhaken und speichern."
            : prov && prov.id === "gmx"
              ? "Im GMX Postfach zuerst unter Einstellungen → E-Mail → POP3/IMAP Abruf „POP3 und IMAP Zugriff erlauben“ anhaken und speichern."
              : prov && prov.id === "icloud"
                ? "Öffne account.apple.com → „Anmeldung und Sicherheit“ → „App-spezifische Passwörter“ → Klick auf „+“ und benenne das Passwort frei."
                : prov && prov.id === "yahoo"
                  ? "Öffne Yahoo Kontosicherheit → „App-Passwort generieren“, wähle einen Namen (z. B. E-Mail-Client) und kopiere das 16-stellige Passwort."
                  : prov && prov.id === "tonline"
                    ? "Im Telekom E-Mail-Center unter Menü → Einstellungen → Passwörter ein eigenes „Passwort für E-Mail-Programme“ festlegen (nicht das Login-Passwort)."
                    : `Öffne die Konto- bzw. Sicherheitseinstellungen bei ${pname} und stelle sicher, dass externer IMAP-/SMTP-Zugriff erlaubt ist.`,
          "Bei aktivierter Zwei-Faktor-Authentifizierung (2FA) im Sicherheitsbereich ein anwendungsspezifisches App-Passwort generieren und hier einfügen; sonst dein reguläres Postfach-Passwort nutzen."
        ],
        links
      };
    }
    if (key === "imap") {
      return {
        fieldKey: "imap",
        title: "Eingangsserver (IMAP)",
        subtitle: `${pnameCap} · Posteingang`,
        required: true,
        whatIs: `Der Eingangsserver (IMAP-Host) ist die technische Server-Adresse von ${pname}, über die eingehende E-Mails geladen und Ordner (z. B. Posteingang, Gesendet, Papierkorb) synchronisiert werden.`,
        securityNote: "Bei bekannten Anbietern automatisch mit den offiziellen Daten vorausgefüllt; per Auge bei Bedarf ausblendbar.",
        steps: [
          prov && prov.imapHost
            ? `Für ${pname} ist der offizielle Eingangsserver „${prov.imapHost}“ bereits korrekt vorausgefüllt – du musst ihn normalerweise nicht ändern.`
            : "Öffne im Hilfebereich oder Kundencenter deines Anbieters den Punkt „E-Mail-Programme einrichten / IMAP-Server“.",
          "Dort steht der Hostname des Posteingangsservers (meist beginnend mit imap., mail. oder secureimap.).",
          "Reinen Servernamen ohne „https://“, ohne Leerzeichen und ohne Port eingeben."
        ],
        links
      };
    }
    if (key === "imapPort") {
      return {
        fieldKey: "imapPort",
        title: "IMAP-Port",
        subtitle: `${pnameCap} · Verschlüsselter Empfang`,
        required: true,
        whatIs: "Der IMAP-Port bestimmt den verschlüsselten Netzwerkkanal für das Abrufen eingehender E-Mails (Standard für SSL/TLS ist fast immer 993).",
        securityNote: "Bei bekannten Anbietern automatisch korrekt vorbelegt.",
        steps: [
          prov && prov.imapPort
            ? `Für ${pname} ist der empfohlene Standard-Port ${prov.imapPort} (SSL/TLS) bereits eingetragen.`
            : "In der Server-Übersicht deines Anbieters den Port für „IMAP SSL/TLS“ nachsehen.",
          "Übliche Werte: 993 (SSL/TLS – Standard und empfohlen) oder 143 (STARTTLS)."
        ],
        links
      };
    }
    if (key === "smtp") {
      return {
        fieldKey: "smtp",
        title: "Ausgangsserver (SMTP)",
        subtitle: `${pnameCap} · Antwort-Versand`,
        required: true,
        whatIs: `Der Ausgangsserver (SMTP-Host) ist die Server-Adresse von ${pname}, über die neue Antworten und E-Mails sicher versendet werden.`,
        securityNote: "Bei bekannten Anbietern automatisch mit den offiziellen Daten vorausgefüllt; per Auge bei Bedarf ausblendbar.",
        steps: [
          prov && prov.smtpHost
            ? `Für ${pname} ist der offizielle Ausgangsserver „${prov.smtpHost}“ bereits korrekt vorausgefüllt – eine Änderung ist nur bei Sonderkonfiguration nötig.`
            : "Im Kundencenter oder der Webmail-Hilfe unter „SMTP / Postausgangsserver“ nachsehen.",
          "Reinen Servernamen (oft beginnend mit smtp., mail., sslout. oder securesmtp.) ohne Port eintragen."
        ],
        links
      };
    }
    return {
      fieldKey: "smtpPort",
      title: "SMTP-Port",
      subtitle: `${pnameCap} · Verschlüsselter Versand`,
      required: true,
      whatIs: "Der SMTP-Port ist der verschlüsselte Übertragungskanal für ausgehende E-Mails. Offizielle Standardports sind 587 (STARTTLS, u. a. bei WEB.DE, GMX, Outlook, iCloud) oder 465 (SSL/TLS).",
      securityNote: "Bei bekannten Anbietern automatisch auf den offiziell empfohlenen Port gesetzt.",
      steps: [
        prov && prov.smtpPort
          ? `Für ${pname} ist der offiziell empfohlene Ausgangs-Port ${prov.smtpPort} bereits hinterlegt.`
          : "In den SMTP-Angaben deines Hosters prüfen, ob 587 (STARTTLS) oder 465 (SSL/TLS) vorgegeben ist.",
        "Nur die reine Zahl (z. B. 587 oder 465) eintragen."
      ],
      links
    };
  }

  function getAllStep2Guides(provider) {
    const prov = provider || null;
    const keys = prov && prov.authType === "oauth_google"
      ? ["addr", "clientId", "clientSecret", "refreshToken"]
      : ["addr", "password", "imap", "imapPort", "smtp", "smtpPort"];
    return keys.map(k => getFieldGuide(prov, k));
  }

  function getErrorCodes(provider) {
    const prov = provider || null;
    const isGoogle = !!(prov && prov.authType === "oauth_google");
    const pname = (prov && prov.name) || "dein E-Mail-Anbieter";
    const list = [
      {
        id: "400_redirect",
        code: "400 · redirect_uri_mismatch / origin_mismatch",
        title: "Herkunfts- oder Weiterleitungs-URL stimmt nicht überein",
        category: "oauth",
        meaning: "Google akzeptiert die Adresse nicht, von der die Anmeldung gestartet wurde.",
        fixes: [
          "Öffne in der Google Cloud Console den OAuth-Client (Typ „Webanwendung“).",
          "Für die direkte Anmeldung im Browser unter „Autorisierte JavaScript-Quellen“ exakt die aktuelle Adresse aus der Browserzeile ohne Schrägstrich am Ende eintragen (Hostname und IP-Adresse werden getrennt geprüft).",
          "Falls über einen lokalen Sicherungsdienst verbunden wird, zusätzlich die konfigurierte lokale Rückruf-Adresse unter „Autorisierte Weiterleitungs-URIs“ eintragen.",
          "Nach dem Speichern 2–5 Minuten warten und Browser-Tab neu laden."
        ],
        linkSlot: "oauthCredentials"
      },
      {
        id: "401_client",
        code: "401 · invalid_client / deleted_client",
        title: "OAuth-Client-ID ungültig, falsch gespeichert oder Zustimmungsbildschirm unvollständig",
        category: "oauth",
        meaning: "Der Google-Anmeldedienst erkennt die gesendete Client-ID oder das zugehörige Cloud-Projekt nicht an (häufig trotz Hinweis „flowName=GeneralOAuthFlow“).",
        fixes: [
          "Prüfe, dass der OAuth-Client vom Typ „Webanwendung“ erstellt wurde (kein Desktop-Client) und nicht gelöscht oder deaktiviert wurde.",
          "Öffne „OAuth-Zustimmungsbildschirm“ im selben Cloud-Projekt und stelle sicher, dass App-Name, Support-E-Mail, Entwicklerkontakt und Zielgruppe („Extern“) vollständig gespeichert sind.",
          "Kopiere Client-ID (…apps.googleusercontent.com) und Client-Secret (GOCSPX-…) ohne führende/nachfolgende Leerzeichen exakt vom selben Client-Eintrag.",
          "Wurde vorher ein alter Schlüssel im System oder als Umgebungsvariable verwendet, aktualisiere die gespeicherte Konfiguration und lade das Anmeldefenster neu."
        ],
        linkSlot: "oauthConsent"
      },
      {
        id: "403_denied",
        code: "403 · access_denied",
        title: "Zugriff für dieses Google-Konto blockiert",
        category: "oauth",
        meaning: "Die OAuth-App steht noch im Status „Testen“ oder die Zustimmung wurde abgebrochen.",
        fixes: [
          "Öffne „OAuth-Zustimmungsbildschirm → Zielgruppe / Testnutzer“ in der Google Cloud Console.",
          "Trage exakt deine anzumeldende Gmail- bzw. Workspace-Adresse als Testnutzer ein und speichere.",
          "Beim Zustimmungsfenster im Pop-up alle angefragten E-Mail-Berechtigungen bestätigen."
        ],
        linkSlot: "oauthConsent"
      },
      {
        id: "400_grant",
        code: "400 · invalid_grant",
        title: "Refresh-Token abgelaufen, widerrufen oder Einmalcode ungültig",
        category: "oauth",
        meaning: "Das verwendete Token passt nicht mehr zu Client-ID/Client-Secret, wurde widerrufen oder ist abgelaufen.",
        fixes: [
          "Feld „Refresh-Token“ komplett leeren (keine kurzlebigen Access-Tokens „ya29…“ und keine Einmalcodes „4/0…“ manuell einfügen).",
          "Client-ID und Client-Secret auf Zugehörigkeit zum selben OAuth-Client prüfen.",
          "Danach erneut auf „In Cloud speichern & verbinden“ klicken, damit automatisch ein neuer Refresh-Token erzeugt wird."
        ],
        linkSlot: "permissions"
      },
      {
        id: "535_auth",
        code: "535 / AUTH · Anmeldung abgelehnt",
        title: "Postfach-Zugangsdaten oder IMAP-Freigabe abgelehnt",
        category: "imap",
        meaning: `${pname} verweigert die Anmeldung per Benutzername und Passwort.`,
        fixes: [
          `Bei ${pname} (oder aktivierter Zwei-Faktor-Authentifizierung) kein reguläres Login-Passwort, sondern ein eigenes App-Passwort im Kontobereich erzeugen.`,
          "In den Kontoeinstellungen von Anbietern wie WEB.DE oder GMX ausdrücklich den Haken „POP3 und IMAP Zugriff erlauben“ setzen und speichern.",
          "Als Benutzername die vollständige E-Mail-Adresse ohne Leerzeichen prüfen."
        ],
        linkSlot: "security"
      },
      {
        id: "net_tls",
        code: "TIMEOUT / ECONNREFUSED / TLS",
        title: "E-Mail-Server nicht erreichbar oder falscher Port",
        category: "imap",
        meaning: "Unter der eingetragenen Adresse oder dem Port antwortet kein gültiger IMAP- bzw. SMTP-Dienst.",
        fixes: [
          "Hostnamen rein ohne „https://“, ohne Pfad und ohne angehängten Port eintragen.",
          "Offizielle Standard-Ports prüfen: IMAP 993 (SSL/TLS), SMTP 587 (STARTTLS) oder 465 (SSL/TLS).",
          "Bei eigener Domain die exakten Mailserver-Namen im Kundenbereich deines Hosters nachsehen."
        ],
        linkSlot: "imapHelp"
      },
      {
        id: "cloud_backend",
        code: "CLOUD_BACKEND_NOT_DEPLOYED",
        title: "Serverseitiges Cloud-Mail-Backend für IMAP/SMTP noch nicht bereitgestellt",
        category: "cloud",
        meaning: "Webbrowser können aus Sicherheitsgründen keine direkten IMAP-/SMTP-Verbindungen öffnen – für Nicht-Google-Postfächer über die Cloud muss die serverseitige Cloud-Funktion einmalig im Cloud-Projekt ausgerollt sein.",
        fixes: [
          "Stelle sicher, dass die Cloud-Funktion für den Mail-Abruf und -Versand im Projekt ausgerollt ist.",
          "Prüfe im Cloud-Projekt, ob das benötigte Abrechnungskonto (Blaze) aktiv ist, damit externe Mailserver erreicht werden dürfen.",
          "Alternativ kann übergangsweise ein Gmail-/Google-Konto per direkter Browser-API verbunden werden."
        ],
        linkSlot: "home"
      }
    ];
    const order = isGoogle
      ? { oauth: 1, cloud: 2, imap: 3 }
      : { imap: 1, cloud: 2, oauth: 3 };
    return list.slice().sort((a, b) => (order[a.category] || 9) - (order[b.category] || 9));
  }

  function matchErrorCodeId(errorText) {
    const t = String(errorText || "").toLowerCase();
    if (!t) return "";
    if (/cloud_backend_not_deployed|cloud-funktion|mailgateway|nicht ausgerollt/.test(t)) return "cloud_backend";
    if (/401|invalid_client|deleted_client|unauthorized_client/.test(t)) return "401_client";
    if (/redirect_uri_mismatch|origin_mismatch|400.*redirect/.test(t)) return "400_redirect";
    if (/403|access_denied|testnutzer/.test(t)) return "403_denied";
    if (/invalid_grant|ya29\.|4\/0|refresh-token/.test(t)) return "400_grant";
    if (/535|authenticationfailed|invalid credentials|app-passwort|auth|benutzername|passwort/.test(t)) return "535_auth";
    if (/etimedout|ehostunreach|timeout|econnrefused|enotfound|tls|cert|port|socket|verbindung.*server/.test(t)) return "net_tls";
    return "";
  }

  global.FKEmailProviders = {
    LIST,
    getTop6,
    findById,
    findByDomain,
    search,
    renderLogoHtml,
    getProviderLinks,
    getFieldLinks,
    getFieldGuide,
    getAllStep2Guides,
    getErrorCodes,
    matchErrorCodeId
  };
})(window);
