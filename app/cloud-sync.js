/**
 * FitnessKind Cloud Bridge (Firebase Firestore)
 * Schema 100% kompatibel mit FitnessKindV6 (Projekt: fitnessapp-c2e81).
 *
 * WICHTIG: Kein API-Key im Quellcode!
 * Der API-Key wird ausschließlich aus der gitignored Datei `cloud-config.local.js`
 * (window.FITNESSKIND_CLOUD_CONFIG) oder optional aus dem lokalen Gerätespeicher geladen.
 */
(function (global) {
  "use strict";

  const DEFAULT_PROJECT_META = {
    authDomain: "fitnessapp-c2e81.firebaseapp.com",
    projectId: "fitnessapp-c2e81",
    storageBucket: "fitnessapp-c2e81.firebasestorage.app",
    messagingSenderId: "528142173067",
    appId: "1:528142173067:web:fitnesskind-webapp"
  };

  let db = null;
  let storage = null;
  let status = "uninitialized";
  let lastError = null;
  let activeUnsubs = [];

  // ---- Pure-JS SHA-256 Fallback (funktioniert auch auf file:// oder HTTP, identisch zu SecurityHelper.kt) ----
  function sha256Fallback(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }
    const maxWord = Math.pow(2, 32);
    let result = "";
    const words = [];
    const asciiBitLength = ascii.length * 8;
    let hash = (sha256Fallback.h = sha256Fallback.h || []);
    const k = (sha256Fallback.k = sha256Fallback.k || []);
    let primeCounter = k.length;

    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
      }
    }

    ascii += "\x80";
    while ((ascii.length % 64) - 56) ascii += "\x00";
    for (let i = 0; i < ascii.length; i++) {
      const j = ascii.charCodeAt(i);
      if (j >> 8) return "";
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;

    const H = hash.slice(0, 8);
    for (let j = 0; j < words.length;) {
      const w = words.slice(j, (j += 16));
      const oldHash = H.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = H[0], e = H[4];
        const temp1 =
          H[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & H[5]) ^ (~e & H[6])) +
          k[i] +
          (w[i] =
            i < 16
              ? w[i]
              : (w[i - 16] +
                  (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                  w[i - 7] +
                  (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
                0);
        const temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & H[1]) ^ (a & H[2]) ^ (H[1] & H[2]));
        H.unshift((temp1 + temp2) | 0);
        H[4] = (H[4] + temp1) | 0;
        H.pop();
      }
      for (let i = 0; i < 8; i++) H[i] = (H[i] + oldHash[i]) | 0;
    }

    for (let i = 0; i < 8; i++) {
      for (let j = 3; j + 1; j--) {
        const b = (H[i] >> (j * 8)) & 255;
        result += (b < 16 ? "0" : "") + b.toString(16);
      }
    }
    return result;
  }

  function toUtf8BytesString(str) {
    return unescape(encodeURIComponent(str));
  }

  async function hashPassword(password) {
    try {
      if (global.crypto && global.crypto.subtle) {
        const data = new TextEncoder().encode(password);
        const buf = await global.crypto.subtle.digest("SHA-256", data);
        return Array.from(new Uint8Array(buf))
          .map(b => b.toString(16).padStart(2, "0"))
          .join("");
      }
    } catch (_) {}
    return sha256Fallback(toUtf8BytesString(password));
  }

  function resolveConfig() {
    const fileCfg = global.FITNESSKIND_CLOUD_CONFIG;
    if (fileCfg && fileCfg.apiKey && fileCfg.apiKey !== "YOUR_FIREBASE_WEB_API_KEY") {
      return Object.assign({}, DEFAULT_PROJECT_META, fileCfg);
    }
    try {
      const storedKey = sessionStorage.getItem("fk_cloud_api_key") || localStorage.getItem("fk_cloud_api_key");
      if (storedKey && storedKey.trim().length > 10) {
        return Object.assign({}, DEFAULT_PROJECT_META, { apiKey: storedKey.trim() });
      }
    } catch (_) {}
    return null;
  }

  function init() {
    if (db) return true;
    const cfg = resolveConfig();
    if (!cfg) {
      status = "missing_key";
      lastError = "Kein Cloud-API-Key gefunden (cloud-config.local.js fehlt).";
      return false;
    }
    if (typeof global.firebase === "undefined" || !global.firebase.firestore) {
      status = "sdk_offline";
      lastError = "Firebase SDK konnte nicht geladen werden (offline?).";
      return false;
    }
    try {
      const app = global.firebase.apps && global.firebase.apps.length
        ? global.firebase.apps[0]
        : global.firebase.initializeApp(cfg);
      db = app.firestore();
      try {
        storage = typeof app.storage === "function" ? app.storage() : null;
      } catch (_) {
        storage = null;
      }
      status = "connected";
      lastError = null;
      return true;
    } catch (e) {
      status = "error";
      lastError = e && e.message ? e.message : String(e);
      return false;
    }
  }

  function clearListeners() {
    activeUnsubs.forEach(fn => {
      try { if (typeof fn === "function") fn(); } catch (_) {}
    });
    activeUnsubs = [];
  }

  function trackUnsub(fn) {
    if (typeof fn === "function") activeUnsubs.push(fn);
    return fn;
  }

  // ---- Mapping: FitnessKindV6 UserProfile <-> WebApp User ----
  function formatMemberSince(ts) {
    if (!ts) return "—";
    const ms = typeof ts === "number" ? ts : (ts && ts.toMillis ? ts.toMillis() : 0);
    if (!ms) return "—";
    return new Date(ms).toLocaleDateString("de-DE", { day: "2-digit", month: "long", year: "2-digit" });
  }

  // Vier Stufen: member (Mitglied), prospect (Interessent), guest (Gast) und
  // former_member (Interessent (ehemalig)). former_member ist NUR aus member
  // erreichbar (Vertragsende), niemals durch Registrierung und niemals aus
  // prospect/guest. Von former_member geht es maximal zurück auf member.
  const VALID_ACCOUNT_STATUSES = ["member", "prospect", "guest", "former_member"];

  function normalizeAccountStatus(val) {
    const s = String(val || "").trim().toLowerCase();
    return VALID_ACCOUNT_STATUSES.indexOf(s) >= 0 ? s : null;
  }

  function buildAccountStatusFields(status, updatedBy, nowMs) {
    const st = normalizeAccountStatus(status) || "prospect";
    const ts = Number(nowMs || Date.now());
    const by = String(updatedBy || "webtool_admin");
    if (st === "member") {
      return {
        accountStatus: "member",
        accountStatusUpdatedAt: ts,
        accountStatusUpdatedBy: by,
        isMember: true,
        isGuest: false,
        userLabel: "First_Level User"
      };
    }
    if (st === "former_member") {
      return {
        accountStatus: "former_member",
        accountStatusUpdatedAt: ts,
        accountStatusUpdatedBy: by,
        isMember: false,
        isGuest: false,
        userLabel: "Interessent (ehemalig)"
      };
    }
    if (st === "guest") {
      return {
        accountStatus: "guest",
        accountStatusUpdatedAt: ts,
        accountStatusUpdatedBy: by,
        isMember: false,
        isGuest: true,
        userLabel: "Gast"
      };
    }
    return {
      accountStatus: "prospect",
      accountStatusUpdatedAt: ts,
      accountStatusUpdatedBy: by,
      isMember: false,
      isGuest: false,
      userLabel: "Second_Stage User"
    };
  }

  function mapFirestoreUser(docId, data) {
    if (!data) return null;
    const uid = data.uid || docId;
    const saveUsername = (data.save_username || "").trim().toLowerCase();
    const viewUsername = data.view_username || data.profileName || saveUsername || "Nutzer";
    const rawTier = data.membershipTier || data.contract || data.tariff || data.membershipName || "";
    const tierStr = String(rawTier).trim();
    const cleanTier = (tierStr.toLowerCase() === "vorname" || tierStr.toLowerCase() === "kein vertrag") ? "" : tierStr;
    const durRaw = data.contractDurationMonths != null ? data.contractDurationMonths : data.minDuration;
    const durNum = (durRaw != null && durRaw !== "" && !isNaN(Number(durRaw)) && Number(durRaw) > 0)
      ? Number(durRaw)
      : null;

    // Verbindliche Regel: Status kommt AUSSCHLIESSLICH aus accountStatus (keine Heuristik!)
    const validStatus = normalizeAccountStatus(data.accountStatus);
    const needsAccountStatusMigration = !validStatus;
    const accountStatus = validStatus || "prospect";
    const isMember = accountStatus === "member";
    const isGuest = accountStatus === "guest";
    const derivedUserLabel = isMember ? "First_Level User" : (isGuest ? "Gast" : (accountStatus === "former_member" ? "Interessent (ehemalig)" : "Second_Stage User"));
    const hasConflict = !!data.accountStatusConflict || needsAccountStatusMigration;
    const conflictReason = String(data.accountStatusConflictReason || "").trim()
      || (needsAccountStatusMigration ? "Noch nicht migriert (accountStatus fehlt)" : "");

    return {
      uid: uid,
      docId: docId,
      save_username: saveUsername,
      view_username: viewUsername,
      profileName: data.profileName || viewUsername,
      firstName: data.firstName || "",
      lastName: data.lastName || "",
      birthDate: data.birthDate || "",
      isMinor: !!data.isMinor,
      guardianFirstName: data.guardianFirstName || "",
      guardianLastName: data.guardianLastName || "",
      guardianGender: data.guardianGender || "keine Angabe",
      gender: data.gender || "keine Angabe",
      city: data.city || "",
      zipCode: data.zipCode || "",
      street: data.street || "",
      houseNumber: data.houseNumber || "",
      email: data.email || "",
      phoneMobile: data.phoneMobile || "",
      phoneLandline: data.phoneLandline || "",
      accountHolder: data.accountHolder || "",
      iban: data.iban || "",
      bic: data.bic || "",
      profilePicUrl: data.profilePicUrl || "default",
      photoUpdatedAt: Number(data.photoUpdatedAt || 0),
      internalPhotoUrl: data.internalPhotoUrl || "",
      bio: data.bio || "",
      instagram: data.instagram || "",
      tiktok: data.tiktok || "",
      xPlatform: data.xPlatform || "",
      statusList: Array.isArray(data.statusList) ? data.statusList.map(String) : [],
      studios: Array.isArray(data.studios) ? data.studios.map(String) : [],
      showOnMap: !!data.showOnMap,
      accountStatus: accountStatus,
      accountStatusUpdatedAt: Number(data.accountStatusUpdatedAt || 0),
      accountStatusUpdatedBy: String(data.accountStatusUpdatedBy || ""),
      accountStatusConflict: hasConflict,
      accountStatusConflictReason: conflictReason,
      needsAccountStatusMigration: needsAccountStatusMigration,
      isMember: isMember,
      isGuest: isGuest,
      isAdmin: !!data.isAdmin,
      isServiceAccount: !!data.isServiceAccount,
      isVerified: !!data.isVerified,
      userLabel: derivedUserLabel,
      isDiscoverable: data.isDiscoverable !== false,
      isOnline: !!data.isOnline,
      showStatus: data.showStatus !== false,
      favStudio: data.favoriteStudio || data.currentStudio || (Array.isArray(data.studios) && data.studios[0]) || "Bergheim",
      favoriteStudio: data.favoriteStudio || "",
      currentStudio: data.currentStudio || "",
      contract: cleanTier || (isMember ? "Mitgliedschaft aktiv" : (isGuest ? "Gastzugang" : "Kein Vertrag (Interessent)")),
      membershipTier: cleanTier,
      membershipPrice: Number(data.membershipPrice || 0),
      contractDurationMonths: durNum,
      starterPackagePrice: Number(data.starterPackagePrice || 0),
      discountedMonthsCount: Number(data.discountedMonthsCount || 0),
      discountedPrice: Number(data.discountedPrice || 0),
      isDiscountAtStart: data.isDiscountAtStart !== undefined ? !!data.isDiscountAtStart : true,
      membershipServices: data.membershipServices || "",
      contractAcceptedAt: Number(data.contractAcceptedAt || 0),
      createdAt: Number(data.createdAt || data.account_since_date || data.contractAcceptedAt || 0),
      memberSince: formatMemberSince(data.contractAcceptedAt || data.account_since_date || data.createdAt),
      ownTrainingPlans: Array.isArray(data.ownTrainingPlans) ? data.ownTrainingPlans.map(String) : [],
      savedTrainingPlans: Array.isArray(data.savedTrainingPlans) ? data.savedTrainingPlans.map(String) : [],
      subscribedTrainingPlans: Array.isArray(data.subscribedTrainingPlans) ? data.subscribedTrainingPlans.map(String) : [],
      friendCount: data.friendCount || 0,
      // Community-Metadaten (wer mit wem befreundet / in welchen Gruppen).
      // Bewusst KEINE Chat-Inhalte: Mitlesen privater Nachrichten ist tabu.
      friendIds: Array.isArray(data.friendIds) ? data.friendIds.map(String)
        : (Array.isArray(data.friends) ? data.friends.map(f => String((f && (f.uid || f.id)) || f)) : []),
      groupIds: Array.isArray(data.groupIds) ? data.groupIds.map(String)
        : (Array.isArray(data.groups) ? data.groups.map(g => String((g && (g.id || g.name)) || g)) : []),
      // CrownBot nur als Nutzungs-Metadaten, niemals Verlauf/Inhalte
      // (kann Gesundheitsdaten enthalten, Art. 9 DSGVO).
      crownBotSessionsTotal: Number(data.crownBotSessionsTotal || 0),
      lastLoginAt: Number(data.lastLoginAt || data.lastLogin || 0),
      checkInsTotal: data.checkInsTotal || 0,
      bitme: data.bitMeConfig && typeof data.bitMeConfig === "object"
        ? Object.assign({
            selectedStandardModel: "m1",
            isPersonalized: false,
            skinColor: 0xFFFFDBAC,
            hairColor: 0xFF4E342E,
            skin: "#ffdbac",
            shirt: "#e11",
            crown: false
          }, data.bitMeConfig)
        : {
            selectedStandardModel: "m1",
            isPersonalized: false,
            skinColor: 0xFFFFDBAC,
            hairColor: 0xFF4E342E,
            skin: "#ffdbac",
            shirt: "#e11",
            crown: false
          },
      startDate: data.startDate || "",
      earliestTermination: data.earliestTermination || "",
      termReason: data.termReason || "",
      openPayments: Number(data.openPayments || 0),
      lastCheckIn: Number(data.lastCheckIn || 0),
      webtoolBookings: Array.isArray(data.webtoolBookings) ? data.webtoolBookings : null,
      webtoolPayments: Array.isArray(data.webtoolPayments) ? data.webtoolPayments : null,
      isBlocked: !!data.isBlocked,
      adminNotes: data.adminNotes || "",
      userCategory: data.userCategory || "kunde",
      isStayLoggedIn: true,
      isCloud: true
    };
  }

  function mapWebToolAdminDoc(docId, d) {
    if (!d) return null;
    const role = d.role === "staff" ? "staff" : "studio_admin";
    const isAdmin = role === "studio_admin" || !!d.isAdmin;
    const defaultPerms = isAdmin
      ? { webapp: true, inhalte: true, webseite: true, kunden: true, intern: true, finanzen: true }
      : { webapp: true, inhalte: true, webseite: false, kunden: true, intern: false, finanzen: false };
    const perms = (d.permissions && typeof d.permissions === "object")
      ? Object.assign({}, defaultPerms, d.permissions)
      : defaultPerms;
    return {
      docId: docId,
      uid: d.uid || docId,
      view_username: d.view_username || d.profileName || d.email || "Nutzer",
      profileName: d.profileName || d.view_username || d.email || "Nutzer",
      save_username: String(d.save_username || "").trim().toLowerCase(),
      firstName: d.firstName || "",
      lastName: d.lastName || "",
      personnelNumber: d.personnelNumber || "",
      email: d.email || "",
      phone: d.phone || "",
      phoneLandline: d.phoneLandline || "",
      role: role,
      staffTitle: d.staffTitle || (role === "studio_admin" ? "Administrator" : "Mitarbeiter"),
      studio: d.studio || "Alle Studios",
      isAdmin: isAdmin,
      isWebToolAdmin: true,
      verified: !!d.verified,
      isBlocked: !!d.isBlocked,
      permissions: perms,
      categories: Array.isArray(d.categories) ? d.categories : [],
      notes: d.notes || "",
      profilePicUrl: d.profilePicUrl || "default",
      photoUpdatedAt: Number(d.photoUpdatedAt || 0),
      createdAt: Number(d.createdAt || 0),
      lastLoginAt: Number(d.lastLoginAt || 0),
      updatedAt: Number(d.updatedAt || d.createdAt || 0)
    };
  }

  function mapMembershipDoc(docId, data) {
    if (!data) return null;
    const name = data.membershipTier || data.name || docId;
    return {
      id: docId,
      name: String(name),
      price: Number(data.membershipPrice != null ? data.membershipPrice : (data.price || 0)),
      minDuration: Number(data.contractDurationMonths != null ? data.contractDurationMonths : (data.minDuration || 0)),
      starterPackagePrice: Number(data.starterPackagePrice || 0),
      discountedMonthsCount: Number(data.discountedMonthsCount || 0),
      discountedPrice: Number(data.discountedPrice || 0),
      isDiscountAtStart: data.isDiscountAtStart !== undefined ? !!data.isDiscountAtStart : true,
      promotionName: data.promotionName || null,
      baseContractName: data.baseContractName || null,
      category: data.category || "Mitglieder",
      services: String(data.Service || data.services || "• Inklusive Training\n• Cloud-Synchronisiert"),
      validFrom: data.validFrom || "01.01.2024",
      validUntil: data.validUntil || null,
      orderIndex: Number(data.orderIndex || 0),
      isActive: data.isActive !== false
    };
  }

  // ---- Pure-JS PDF Generator (1:1 zu FitnessKindV6 ContractGenerator.kt) ----
  function encodeWinAnsiPdfLiteral(text) {
    const str = String(text == null ? "" : text);
    const bytes = [0x28]; // '('
    const winAnsiMap = {
      0x20AC: 0x80, // €
      0x201A: 0x82,
      0x201E: 0x84,
      0x2026: 0x85,
      0x2022: 0x95, // •
      0x2013: 0x96, // –
      0x2014: 0x97, // —
      0x2018: 0x91,
      0x2019: 0x92,
      0x201C: 0x93,
      0x201D: 0x94
    };
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      let b;
      if (code >= 0x20 && code <= 0xFF) {
        b = code;
      } else if (winAnsiMap[code] != null) {
        b = winAnsiMap[code];
      } else {
        b = 0x3F; // '?'
      }
      if (b === 0x28 || b === 0x29 || b === 0x5C) { // (, ), \
        bytes.push(0x5C);
      }
      bytes.push(b);
    }
    bytes.push(0x29); // ')'
    return bytes;
  }

  function asciiBytes(str) {
    const out = [];
    for (let i = 0; i < str.length; i++) out.push(str.charCodeAt(i) & 0xFF);
    return out;
  }

  function formatEuroDe(val) {
    return Number(val || 0).toFixed(2).replace(".", ",") + "€";
  }

  function generateMembershipContractPdfBlob(profile) {
    const pageH = 842;
    const margin = 50;
    const lineSpacing = 20;
    let y = 50;
    const streamBytes = [];

    function pushAscii(s) {
      for (let i = 0; i < s.length; i++) streamBytes.push(s.charCodeAt(i) & 0xFF);
    }
    function drawText(text, x, topY, fontRef, size) {
      const pdfY = Math.max(30, pageH - topY);
      pushAscii("BT /" + fontRef + " " + size + " Tf 1 0 0 1 " + x.toFixed(1) + " " + pdfY.toFixed(1) + " Tm ");
      const lit = encodeWinAnsiPdfLiteral(text);
      for (let i = 0; i < lit.length; i++) streamBytes.push(lit[i]);
      pushAscii(" Tj ET\n");
    }

    // Title
    drawText("MITGLIEDSCHAFTSVERTRAG", margin, y, "F2", 18);
    y += 40;

    // Contract Partner
    drawText("FitnessKing GmbH & Co. KG", margin, y, "F2", 14);
    y += lineSpacing;
    drawText("Musterstraße 123, 12345 Musterstadt", margin, y, "F2", 14);
    y += 40;

    // Member Data
    drawText("MITGLIEDSDATEN:", margin, y, "F2", 14);
    y += lineSpacing;
    drawText("Name: " + (profile.firstName || "") + " " + (profile.lastName || ""), margin, y, "F1", 12);
    y += lineSpacing;
    drawText("Geburtsdatum: " + (profile.birthDate || ""), margin, y, "F1", 12);
    y += lineSpacing;
    drawText("Anschrift: " + (profile.street || "") + " " + (profile.houseNumber || "") + ", " + (profile.zipCode || "") + " " + (profile.city || ""), margin, y, "F1", 12);
    y += lineSpacing;
    drawText("E-Mail: " + (profile.email || ""), margin, y, "F1", 12);
    y += lineSpacing;
    drawText("Telefon: " + (profile.phoneMobile || ""), margin, y, "F1", 12);
    y += 40;

    // Guardian if minor
    if (profile.isMinor) {
      drawText("ERZIEHUNGSBERECHTIGTER:", margin, y, "F2", 12);
      y += lineSpacing;
      drawText("Name: " + (profile.guardianFirstName || "") + " " + (profile.guardianLastName || ""), margin, y, "F1", 12);
      y += 40;
    }

    // Membership Details
    drawText("TARIFDETAILS:", margin, y, "F2", 12);
    y += lineSpacing;
    drawText("Gewählter Tarif: " + (profile.membershipTier || ""), margin, y, "F1", 12);
    y += lineSpacing;

    if (profile.membershipServices && String(profile.membershipServices).trim()) {
      drawText("Inklusive Leistungen:", margin, y, "F1", 12);
      y += lineSpacing;
      String(profile.membershipServices).split("\n").forEach(service => {
        const s = service.trim();
        if (s) {
          drawText(s, margin + 10, y, "F1", 10);
          y += 15;
        }
      });
      y += 5;
    }

    const duration = profile.contractDurationMonths;
    if (duration != null && Number(duration) > 0) {
      drawText("Mindestvertragslaufzeit: " + duration + " Monate", margin, y, "F1", 12);
    } else {
      drawText("Mindestvertragslaufzeit: Keine (monatlich kündbar)", margin, y, "F1", 12);
    }
    y += lineSpacing;

    if (Number(profile.starterPackagePrice || 0) > 0) {
      drawText("Starterpaket (einmalig): " + formatEuroDe(profile.starterPackagePrice), margin, y, "F1", 12);
      y += lineSpacing;
    }

    if (Number(profile.discountedMonthsCount || 0) > 0) {
      const timing = profile.isDiscountAtStart ? "die ersten" : "ab dem";
      drawText("Aktionspreis (" + timing + " " + profile.discountedMonthsCount + " Mon.): " + formatEuroDe(profile.discountedPrice), margin, y, "F1", 12);
      y += lineSpacing;
      drawText("Regulärer Preis danach: " + formatEuroDe(profile.membershipPrice), margin, y, "F1", 12);
    } else {
      drawText("Monatlicher Beitrag: " + formatEuroDe(profile.membershipPrice), margin, y, "F1", 12);
    }
    y += 40;

    // Payment
    drawText("BANKVERBINDUNG (SEPA-Lastschrift):", margin, y, "F2", 12);
    y += lineSpacing;
    drawText("Kontoinhaber: " + (profile.accountHolder || ""), margin, y, "F1", 12);
    y += lineSpacing;
    drawText("IBAN: " + (profile.iban || ""), margin, y, "F1", 12);
    y += lineSpacing;
    drawText("BIC: " + (profile.bic || ""), margin, y, "F1", 12);
    y += 50;

    // Agreement Text (word-wrapped ~88 chars per line at 10pt Helvetica)
    const agreement = "Mit Abschluss dieses Vertrages erkennt das Mitglied die AGB und die Hausordnung an. " +
      "Der Beitrag wird monatlich im Voraus per Lastschrift eingezogen. " +
      "Die Kündigungsfrist richtet sich nach dem gewählten Tarif.";
    const words = agreement.split(" ");
    let line = "";
    words.forEach(w => {
      if ((line + " " + w).trim().length <= 86) {
        line = (line ? line + " " : "") + w;
      } else {
        drawText(line, margin, y, "F1", 10);
        y += 15;
        line = w;
      }
    });
    if (line) {
      drawText(line, margin, y, "F1", 10);
      y += 35;
    }

    // Date and Signature
    const acceptedDate = new Date(profile.contractAcceptedAt || Date.now());
    const pad = n => String(n).padStart(2, "0");
    const dateStr = pad(acceptedDate.getDate()) + "." + pad(acceptedDate.getMonth() + 1) + "." + acceptedDate.getFullYear() +
      " " + pad(acceptedDate.getHours()) + ":" + pad(acceptedDate.getMinutes());
    drawText("Akzeptiert am: " + dateStr, margin, y, "F1", 12);
    y += 35;

    drawText("Dieses Dokument wurde digital erstellt und ist ohne Unterschrift gültig.", margin, y, "F3", 12);

    // Assemble PDF objects with exact byte offsets
    const chunks = [];
    let offset = 0;
    const xrefOffsets = [0];

    function appendBytes(arr) {
      chunks.push(new Uint8Array(arr));
      offset += arr.length;
    }
    function appendStr(s) {
      appendBytes(asciiBytes(s));
    }
    function addObj(num, contentBuilder) {
      xrefOffsets[num] = offset;
      appendStr(num + " 0 obj\n");
      contentBuilder();
      appendStr("\nendobj\n");
    }

    appendStr("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    addObj(1, () => appendStr("<< /Type /Catalog /Pages 2 0 R >>"));
    addObj(2, () => appendStr("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"));
    addObj(3, () => appendStr("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >>"));
    addObj(4, () => appendStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"));
    addObj(5, () => appendStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"));
    addObj(6, () => appendStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>"));
    addObj(7, () => {
      appendStr("<< /Length " + streamBytes.length + " >>\nstream\n");
      appendBytes(streamBytes);
      appendStr("endstream");
    });

    const xrefStart = offset;
    appendStr("xref\n0 8\n0000000000 65535 f \n");
    for (let i = 1; i <= 7; i++) {
      appendStr(String(xrefOffsets[i]).padStart(10, "0") + " 00000 n \n");
    }
    appendStr("trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n" + xrefStart + "\n%%EOF");

    return new Blob(chunks, { type: "application/pdf" });
  }

  // ---- Parsing & Serialization für FitnessKindV6 exercisesJson ----
  // Unterstützt sowohl natives V6-Format ("Brustpresse|3 x 12 - 60kg [S: 2] {Notiz};...") als auch JSON-Arrays
  function parseExercisesJson(raw) {
    if (!raw) return [];
    if (Array.isArray(raw)) {
      return raw.map(e => ({
        name: String(e.name || e.originalName || "Übung"),
        sets: String(e.sets || "3"),
        reps: String(e.reps || "12"),
        weight: String(e.weight || "0"),
        settings: String(e.settings || e.machineSettings || ""),
        note: String(e.note || "")
      }));
    }
    const str = String(raw).trim();
    if (!str) return [];
    if (str.startsWith("[")) {
      try {
        const arr = JSON.parse(str);
        if (Array.isArray(arr)) return parseExercisesJson(arr);
      } catch (_) {}
    }
    const cleaned = str.replace(/METADATA\{.*?\}/g, "").trim();
    return cleaned.split(";").map(s => s.trim()).filter(Boolean).map(entry => {
      const parts = entry.split("|");
      const name = (parts[0] || "Übung").trim();
      let rest = (parts.slice(1).join("|") || "").trim();

      let note = "";
      const noteMatch = rest.match(/\{([^}]*)\}/);
      if (noteMatch) {
        note = noteMatch[1].trim();
        rest = rest.replace(noteMatch[0], "").trim();
      }

      let settings = "";
      const setMatch = rest.match(/\[([^\]]*)\]/);
      if (setMatch) {
        settings = setMatch[1].trim().replace(/\|/g, " | ").replace(/:\s*/g, ": ");
        rest = rest.replace(setMatch[0], "").trim();
      }

      const rawStats = rest;
      let sets = "3", reps = "12", weight = "0";
      const srMatch = rest.match(/(\d+)\s*[x×]\s*([^\s-]+)/i);
      if (srMatch) {
        sets = srMatch[1];
        reps = srMatch[2];
      } else if (rest) {
        reps = rest;
      }

      const wMatch = rest.match(/-\s*([\d.,]+)\s*kg/i) || rest.match(/([\d.,]+)\s*kg/i);
      if (wMatch) weight = wMatch[1].replace(",", ".");

      return { name, stats: rawStats, sets, reps, weight, settings, note };
    });
  }

  function serializeExercisesJson(exercises) {
    return (exercises || []).map(ex => {
      const name = String(ex.name || "Übung").replace(/[|;]/g, " ").trim();
      const sets = String(ex.sets || "3").trim();
      const reps = String(ex.reps || "12").trim();
      const weight = String(ex.weight || "0").trim();
      let line = name + "|" + sets + " x " + reps + " - " + weight + "kg";
      if (ex.settings && String(ex.settings).trim()) line += " [" + String(ex.settings).trim() + "]";
      if (ex.note && String(ex.note).trim()) line += " {" + String(ex.note).trim() + "}";
      return line;
    }).join(";");
  }

  function arrayContainsPlanId(arr, id, docId) {
    if (!Array.isArray(arr) || !arr.length) return false;
    const idStr = String(id || "").trim();
    const docStr = String(docId || "").trim();
    return arr.some(v => {
      const s = String(v == null ? "" : v).trim();
      return (idStr && s === idStr) || (docStr && s === docStr);
    });
  }

  function mapTrainingPlan(docId, data, currentUser) {
    const id = String(data.id !== undefined && data.id !== null && String(data.id).trim() !== "" ? data.id : docId);
    const exercises = parseExercisesJson(data.exercisesJson || data.exercises);
    const warmup = (data.warmupMinutes !== undefined && data.warmupMinutes !== null) ? Number(data.warmupMinutes) : 5;
    const cooldown = (data.cooldownMinutes !== undefined && data.cooldownMinutes !== null) ? Number(data.cooldownMinutes) : 5;
    const estDuration = Math.max(15, exercises.length * 8 + warmup + cooldown);
    const uid = currentUser ? currentUser.uid : "";
    const mySaveName = currentUser ? (currentUser.save_username || "").toLowerCase() : "";
    const isMine = !!(uid && (
      data.creatorUid === uid ||
      (currentUser && arrayContainsPlanId(currentUser.ownTrainingPlans, id, docId)) ||
      (data.creatorName && mySaveName && String(data.creatorName).toLowerCase() === mySaveName)
    ));
    const isSaved = !!(currentUser && (
      arrayContainsPlanId(currentUser.savedTrainingPlans, id, docId) ||
      arrayContainsPlanId(currentUser.subscribedTrainingPlans, id, docId)
    ));
    let musclesStr = "";
    if (Array.isArray(data.muscles)) {
      musclesStr = data.muscles.map(m => String(m || "").trim()).filter(Boolean).join(", ");
    } else if (data.musclesJson !== undefined && data.musclesJson !== null) {
      musclesStr = String(data.musclesJson).trim();
    } else if (typeof data.muscles === "string") {
      musclesStr = data.muscles.trim();
    }
    return {
      id: id,
      docId: String(docId),
      name: data.name || "Trainingsplan",
      group: data.category || data.group || "Ganzkörper",
      description: data.description || "",
      creatorName: data.creatorName || "FitnessKind",
      creatorUid: data.creatorUid || "",
      creatorAvatarUrl: data.creatorAvatarUrl || "",
      publishDate: data.publishDate || formatMemberSince(data.lastUpdated || data.createdAt || Date.now()),
      warmupMinutes: isNaN(warmup) ? 5 : warmup,
      cooldownMinutes: isNaN(cooldown) ? 5 : cooldown,
      restBasicSeconds: (data.restBasicSeconds !== undefined && data.restBasicSeconds !== null) ? Number(data.restBasicSeconds) : 120,
      restIsoSeconds: (data.restIsoSeconds !== undefined && data.restIsoSeconds !== null) ? Number(data.restIsoSeconds) : 60,
      originalJson: data.originalJson || "",
      musclesJson: musclesStr,
      duration: Number(data.duration) || estDuration,
      exercises: exercises,
      exercisesJson: data.exercisesJson || serializeExercisesJson(exercises),
      isMine: isMine,
      isSaved: isSaved,
      isCloud: true
    };
  }

  async function resolveUserDocRef(userOrUid) {
    if (!db || !userOrUid) return null;
    if (typeof userOrUid === "object") {
      const explicitDocId = userOrUid.docId || userOrUid.uid;
      if (!explicitDocId) return null;
      const directRef = db.collection("users").doc(String(explicitDocId));
      if (userOrUid.docId) return directRef;
      try {
        const snap = await directRef.get();
        if (snap.exists) return directRef;
        if (userOrUid.uid) {
          const q = await db.collection("users").where("uid", "==", userOrUid.uid).limit(1).get();
          if (!q.empty) return q.docs[0].ref;
        }
      } catch (_) {}
      return directRef;
    }
    const uidStr = String(userOrUid);
    const directRef = db.collection("users").doc(uidStr);
    try {
      const snap = await directRef.get();
      if (snap.exists) return directRef;
      const q = await db.collection("users").where("uid", "==", uidStr).limit(1).get();
      if (!q.empty) return q.docs[0].ref;
    } catch (_) {}
    return directRef;
  }

  function sortedPairId(uidA, uidB) {
    return [String(uidA), String(uidB)].sort().join("_");
  }

  function formatTimeShort(ts) {
    if (!ts) return "";
    const ms = typeof ts === "number" ? ts : (ts.toMillis ? ts.toMillis() : 0);
    if (!ms) return "";
    const d = new Date(ms);
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    return sameDay
      ? d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })
      : d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
  }

  function formatDateTime(ts) {
    if (!ts) return "—";
    const ms = typeof ts === "number" ? ts : (ts.toMillis ? ts.toMillis() : 0);
    if (!ms) return "—";
    const d = new Date(ms);
    return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }) +
      " · " + d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
  }

  async function fetchUsersByUids(uids) {
    if (!db || !uids || !uids.length) return {};
    const unique = Array.from(new Set(uids.filter(Boolean)));
    const map = {};
    for (let i = 0; i < unique.length; i += 10) {
      const chunk = unique.slice(i, i + 10);
      try {
        const snap = await db.collection("users").where("uid", "in", chunk).get();
        snap.forEach(doc => {
          const u = mapFirestoreUser(doc.id, doc.data());
          if (u) map[u.uid] = u;
        });
      } catch (_) {}
      // Fallback: falls Dokument-ID = uid und Feld uid fehlt
      const missing = chunk.filter(id => !map[id]);
      for (const mid of missing) {
        try {
          const d = await db.collection("users").doc(mid).get();
          if (d.exists) {
            const u = mapFirestoreUser(d.id, d.data());
            if (u) map[u.uid] = u;
          }
        } catch (_) {}
      }
    }
    return map;
  }

  // ================= PUBLIC API =================
  const FKCloud = {
    init,
    clearListeners,
    hashPassword,
    parseExercisesJson,
    serializeExercisesJson,
    sortedPairId,
    formatTimeShort,
    formatDateTime,

    isReady() { return !!db; },
    getStatus() { return status; },
    getLastError() { return lastError; },
    getProjectId() { return DEFAULT_PROJECT_META.projectId; },

    setManualApiKey(key) {
      const trimmed = (key || "").trim();
      if (!trimmed) return false;
      try { sessionStorage.setItem("fk_cloud_api_key", trimmed); } catch (_) {}
      db = null;
      return init();
    },

    // ---- AUTH & USER PROFILE ----
    async loginUser(rawUsername, rawPassword) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const rawUserTrim = String(rawUsername || "").trim();
      const normalized = rawUserTrim.replace(/\s+/g, "").toLowerCase();
      const pwRaw = String(rawPassword == null ? "" : rawPassword);
      const pwTrim = pwRaw.trim();
      const hashedRaw = (await hashPassword(pwRaw)).toLowerCase();
      const hashedTrim = pwTrim !== pwRaw ? (await hashPassword(pwTrim)).toLowerCase() : hashedRaw;

      const candidateDocs = [];
      const seenIds = new Set();
      const addDocs = (snap) => {
        if (!snap || snap.empty) return;
        snap.docs.forEach(d => {
          if (!seenIds.has(d.id)) {
            seenIds.add(d.id);
            candidateDocs.push(d);
          }
        });
      };

      addDocs(await db.collection("users").where("save_username", "==", normalized).limit(10).get());
      if (candidateDocs.length === 0) {
        addDocs(await db.collection("users").where("view_username", "==", rawUserTrim).limit(10).get());
      }
      if (candidateDocs.length === 0) return { ok: false, reason: "not_found" };

      let matchedDoc = null;
      for (const doc of candidateDocs) {
        const data = doc.data() || {};
        const storedPw = String(data.password || "").trim();
        const storedLower = storedPw.toLowerCase();
        const pwMatches =
          (storedPw.length > 0 && (
            storedLower === hashedRaw ||
            storedLower === hashedTrim ||
            storedPw === pwRaw ||
            storedPw === pwTrim
          ));
        if (pwMatches) {
          matchedDoc = doc;
          break;
        }
      }
      if (!matchedDoc) return { ok: false, reason: "wrong_password" };
      const matchedData = matchedDoc.data() || {};
      if (matchedData.isBlocked) return { ok: false, reason: "blocked" };

      const mapped = mapFirestoreUser(matchedDoc.id, matchedData);
      try {
        await db.collection("users").doc(matchedDoc.id).update({ isOnline: true });
      } catch (_) {}
      return { ok: true, user: mapped };
    },

    // ---- WEBTOOL-EXKLUSIVE ADMIN-KONTEN (betrifft ausschließlich das WebTool, nie WebApp/Android) ----
    async hasWebToolAdmin() {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const snap = await db.collection("webtool_admins").limit(1).get();
      return !snap.empty;
    },

    async createWebToolAdmin(payload) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const firstName = String((payload && payload.firstName) || "").trim();
      const lastName = String((payload && payload.lastName) || "").trim();
      const email = String((payload && payload.email) || "").trim();
      const phone = String((payload && payload.phone) || "").trim();
      const viewUsername = String((payload && payload.username) || "").trim();
      const rawPassword = String((payload && payload.password) == null ? "" : payload.password);

      if (!firstName || !lastName || !email || !phone || !viewUsername || !rawPassword) {
        return { ok: false, reason: "missing_fields" };
      }

      const saveUsername = viewUsername.replace(/\s+/g, "").toLowerCase();
      const dupSnap = await db.collection("webtool_admins").where("save_username", "==", saveUsername).limit(1).get();
      if (!dupSnap.empty) {
        return { ok: false, reason: "username_taken" };
      }

      const hashedPassword = (await hashPassword(rawPassword)).toLowerCase();
      const uid = "WT-ADMIN-" + Date.now();
      const docData = {
        uid,
        view_username: viewUsername,
        save_username: saveUsername,
        password: hashedPassword,
        firstName,
        lastName,
        email,
        phone,
        role: "studio_admin",
        isAdmin: true,
        isWebToolAdmin: true,
        verified: false,
        profilePicUrl: "default",
        createdByInitialUid: String((payload && payload.createdByInitialUid) || ""),
        createdByInitialUser: String((payload && payload.createdByInitialUser) || ""),
        createdAt: Date.now()
      };

      const docRef = await db.collection("webtool_admins").add(docData);
      return {
        ok: true,
        admin: Object.assign({ docId: docRef.id }, docData, { password: "" })
      };
    },

    async loginWebToolAdmin(rawUsername, rawPassword) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const rawUserTrim = String(rawUsername || "").trim();
      const normalized = rawUserTrim.replace(/\s+/g, "").toLowerCase();
      const pwRaw = String(rawPassword == null ? "" : rawPassword);
      const pwTrim = pwRaw.trim();
      const hashedRaw = (await hashPassword(pwRaw)).toLowerCase();
      const hashedTrim = pwTrim !== pwRaw ? (await hashPassword(pwTrim)).toLowerCase() : hashedRaw;

      const candidateDocs = [];
      const seenIds = new Set();
      const addDocs = (snap) => {
        if (!snap || snap.empty) return;
        snap.docs.forEach(d => {
          if (!seenIds.has(d.id)) {
            seenIds.add(d.id);
            candidateDocs.push(d);
          }
        });
      };

      addDocs(await db.collection("webtool_admins").where("save_username", "==", normalized).limit(10).get());
      if (candidateDocs.length === 0) {
        addDocs(await db.collection("webtool_admins").where("view_username", "==", rawUserTrim).limit(10).get());
      }
      if (candidateDocs.length === 0) {
        addDocs(await db.collection("webtool_admins").where("email", "==", rawUserTrim).limit(10).get());
      }
      if (candidateDocs.length === 0) return { ok: false, reason: "not_found" };

      let matchedDoc = null;
      for (const doc of candidateDocs) {
        const data = doc.data() || {};
        const storedPw = String(data.password || "").trim();
        const storedLower = storedPw.toLowerCase();
        const pwMatches =
          storedPw.length > 0 && (
            storedLower === hashedRaw ||
            storedLower === hashedTrim ||
            storedPw === pwRaw ||
            storedPw === pwTrim
          );
        if (pwMatches) {
          matchedDoc = doc;
          break;
        }
      }
      if (!matchedDoc) return { ok: false, reason: "wrong_password" };

      const d = matchedDoc.data() || {};
      if (d.isBlocked) return { ok: false, reason: "blocked" };

      try {
        await db.collection("webtool_admins").doc(matchedDoc.id).update({ lastLoginAt: Date.now() });
      } catch (_) {}

      return {
        ok: true,
        user: mapWebToolAdminDoc(matchedDoc.id, Object.assign({}, d, { lastLoginAt: Date.now() }))
      };
    },

    async getAllWebToolAdmins() {
      if (!init()) return [];
      try {
        const snap = await db.collection("webtool_admins").get();
        return snap.docs
          .map(doc => mapWebToolAdminDoc(doc.id, doc.data()))
          .filter(Boolean)
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      } catch (_) {
        return [];
      }
    },

    subscribeWebToolAdmins(onUpdate) {
      if (!init()) return () => {};
      return db.collection("webtool_admins").onSnapshot(snap => {
        const list = snap.docs
          .map(doc => mapWebToolAdminDoc(doc.id, doc.data()))
          .filter(Boolean)
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        onUpdate(list);
      }, () => {});
    },

    async saveWebToolAdmin(payload) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const p = payload || {};
      const docId = String(p.docId || "").trim();
      const firstName = String(p.firstName || "").trim();
      const lastName = String(p.lastName || "").trim();
      const email = String(p.email || "").trim();
      const phone = String(p.phone || "").trim();
      const rawLoginId = String(p.loginId || p.save_username || p.username || p.view_username || "").trim();
      const profileName = String(p.profileName || p.view_username || rawLoginId).trim();
      const rawPassword = String(p.password == null ? "" : p.password);
      const role = p.role === "staff" ? "staff" : "studio_admin";
      const isAdmin = role === "studio_admin";
      const staffTitle = String(p.staffTitle || "").trim() || (isAdmin ? "Administrator" : "Mitarbeiter");
      const studio = String(p.studio || "").trim() || "Alle Studios";
      const notes = String(p.notes || "").trim();
      const verified = p.verified !== undefined ? !!p.verified : true;
      const isBlocked = !!p.isBlocked;
      const defaultPerms = isAdmin
        ? { webapp: true, inhalte: true, webseite: true, kunden: true, intern: true, finanzen: true }
        : { webapp: true, inhalte: true, webseite: false, kunden: true, intern: false, finanzen: false };
      const permissions = (p.permissions && typeof p.permissions === "object")
        ? Object.assign({}, defaultPerms, p.permissions)
        : defaultPerms;

      if (!rawLoginId) return { ok: false, reason: "missing_username" };
      if (!docId && rawPassword.length < 6) return { ok: false, reason: "password_too_short" };
      if (docId && rawPassword.length > 0 && rawPassword.length < 6) return { ok: false, reason: "password_too_short" };

      const saveUsername = rawLoginId.replace(/\s+/g, "").toLowerCase();
      const dupSnap = await db.collection("webtool_admins").where("save_username", "==", saveUsername).limit(5).get();
      const hasConflict = dupSnap.docs.some(d => d.id !== docId);
      if (hasConflict) return { ok: false, reason: "username_taken" };

      const now = Date.now();
      const baseData = {
        view_username: profileName || saveUsername,
        profileName: profileName || saveUsername,
        save_username: saveUsername,
        firstName,
        lastName,
        personnelNumber: String(p.personnelNumber || "").trim(),
        email,
        phone,
        phoneLandline: String(p.phoneLandline || "").trim(),
        role,
        staffTitle,
        studio,
        isAdmin,
        isWebToolAdmin: true,
        verified,
        isBlocked,
        permissions,
        categories: Array.isArray(p.categories) ? p.categories.map(String) : [],
        notes,
        updatedAt: now
      };

      if (rawPassword) {
        baseData.password = (await hashPassword(rawPassword)).toLowerCase();
      }

      if (docId) {
        const beforeSnap = await db.collection("webtool_admins").doc(docId).get();
        const beforeData = beforeSnap.exists ? (beforeSnap.data() || {}) : {};
        const curPic = String(beforeData.profilePicUrl || "").trim();
        const hasOwnPic = !!(curPic && curPic !== "default");
        const ownPicAt = Number(beforeData.photoUpdatedAt || beforeData.updatedAt || 0);
        const normCats = baseData.categories.map(c => String(c || "").trim().toLowerCase()).filter(Boolean);
        if (!hasOwnPic && normCats.length) {
          let inheritedPic = "";
          let inheritedAt = 0;
          for (const cat of normCats) {
            try {
              const catSnap = await db.collection("users").doc(cat).get();
              const cd = catSnap.exists ? (catSnap.data() || {}) : null;
              const pic = cd && cd.profilePicUrl ? String(cd.profilePicUrl).trim() : "";
              const ts = Number((cd && (cd.photoUpdatedAt || cd.updatedAt)) || 0);
              if (pic && pic !== "default" && ts >= inheritedAt) {
                inheritedPic = pic;
                inheritedAt = ts;
              }
            } catch (_) {}
          }
          if (inheritedPic) {
            baseData.profilePicUrl = inheritedPic;
            baseData.photoUpdatedAt = inheritedAt || now;
          }
        }
        await db.collection("webtool_admins").doc(docId).set(baseData, { merge: true });
        if (hasOwnPic && normCats.length) {
          const catLabels = {
            kundenservice: "Kundenservice",
            trainer: "Trainer",
            studioleitung: "Studioleitung",
            redakteur: "Redakteur / Marketing",
            empfang: "Empfang & Service",
            service: "Service",
            admin: "Admin"
          };
          for (const cat of normCats) {
            try {
              const catRef = db.collection("users").doc(cat);
              const catSnap = await catRef.get();
              const cd = catSnap.exists ? (catSnap.data() || {}) : {};
              const catPic = String(cd.profilePicUrl || "").trim();
              if (!catPic || catPic === "default") {
                const label = catLabels[cat] || cat;
                const catPayload = {
                  profilePicUrl: curPic,
                  photoUpdatedAt: ownPicAt || now,
                  updatedAt: now,
                  isServiceAccount: true
                };
                if (!cd.uid) catPayload.uid = cat;
                if (!cd.save_username) catPayload.save_username = cat;
                if (!cd.view_username) catPayload.view_username = label;
                if (!cd.profileName) catPayload.profileName = label;
                if (!cd.accountStatus) {
                  catPayload.accountStatus = "member";
                  catPayload.isMember = true;
                  catPayload.isGuest = false;
                }
                await catRef.set(catPayload, { merge: true });
              }
            } catch (_) {}
          }
        }
        const fresh = await db.collection("webtool_admins").doc(docId).get();
        return { ok: true, admin: mapWebToolAdminDoc(docId, fresh.exists ? fresh.data() : baseData) };
      } else {
        const uid = (isAdmin ? "WT-ADMIN-" : "WT-STAFF-") + now;
        let initialPic = "default";
        let initialPicAt = 0;
        for (const cat of baseData.categories) {
          try {
            const catSnap = await db.collection("users").doc(String(cat)).get();
            const cd = catSnap.exists ? (catSnap.data() || {}) : null;
            const pic = cd && cd.profilePicUrl ? String(cd.profilePicUrl).trim() : "";
            const ts = Number((cd && (cd.photoUpdatedAt || cd.updatedAt)) || 0);
            if (pic && pic !== "default" && ts >= initialPicAt) {
              initialPic = pic;
              initialPicAt = ts;
            }
          } catch (_) {}
        }
        const newDoc = Object.assign({
          uid,
          profilePicUrl: initialPic,
          photoUpdatedAt: initialPicAt,
          createdAt: now,
          lastLoginAt: 0
        }, baseData);
        const ref = await db.collection("webtool_admins").add(newDoc);
        return { ok: true, admin: mapWebToolAdminDoc(ref.id, newDoc) };
      }
    },

    async setWebToolAdminBlocked(docId, blocked) {
      if (!init() || !docId) throw new Error("Cloud nicht verfügbar");
      await db.collection("webtool_admins").doc(String(docId)).set({
        isBlocked: !!blocked,
        updatedAt: Date.now()
      }, { merge: true });
      return true;
    },

    async deleteWebToolAdmin(docId) {
      if (!init() || !docId) throw new Error("Cloud nicht verfügbar");
      await db.collection("webtool_admins").doc(String(docId)).delete();
      return true;
    },

    // ---- WEBSEITE KONFIGURATION (gesteuert über WebTool FK) ----
    async getWebseiteConfig() {
      if (!init()) return null;
      try {
        const doc = await db.collection("webtool_config").doc("webseite").get();
        return doc.exists ? (doc.data() || null) : null;
      } catch (_) {
        return null;
      }
    },

    async saveWebseiteConfig(config) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const payload = {
        pricingBannerUrl: String((config && config.pricingBannerUrl) || ""),
        footerCategories: Array.isArray(config && config.footerCategories) ? config.footerCategories : [],
        updatedAt: Date.now()
      };
      await db.collection("webtool_config").doc("webseite").set(payload, { merge: true });
      return payload;
    },

    async getWebsiteBuilderProject() {
      if (!init()) return null;
      try {
        const doc = await db.collection("webtool_config").doc("webseite_builder").get();
        return doc.exists ? (doc.data() || null) : null;
      } catch (_) {
        return null;
      }
    },

    async saveWebsiteBuilderProject(project) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const payload = {
        version: Number((project && project.version) || 1),
        savedAt: Number((project && project.savedAt) || Date.now()),
        note: String((project && project.note) || ""),
        current: (project && project.current) || null,
        history: Array.isArray(project && project.history) ? project.history.slice(-15) : []
      };
      await db.collection("webtool_config").doc("webseite_builder").set(payload, { merge: true });
      return payload;
    },

    async getLiveWebseiteProject() {
      if (!init()) return null;
      try {
        const doc = await db.collection("webtool_config").doc("webseite_live").get();
        return doc.exists ? (doc.data() || null) : null;
      } catch (_) {
        return null;
      }
    },

    async saveLiveWebseiteProject(project) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const payload = {
        version: Number((project && project.version) || 1),
        savedAt: Number((project && project.savedAt) || Date.now()),
        note: String((project && project.note) || ""),
        current: (project && project.current) || null,
        history: Array.isArray(project && project.history) ? project.history.slice(-15) : []
      };
      await db.collection("webtool_config").doc("webseite_live").set(payload, { merge: true });
      return payload;
    },

    // ---- KI-AGENT GELERNTE BEARBEITUNGSFUNKTIONEN ----
    async getAgentLearnedTools() {
      if (!init()) return [];
      try {
        const doc = await db.collection("webtool_config").doc("webseite_agent_tools").get();
        if (!doc.exists) return [];
        const d = doc.data() || {};
        return Array.isArray(d.tools) ? d.tools : [];
      } catch (_) {
        return [];
      }
    },

    async saveAgentLearnedTools(tools) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const payload = {
        tools: Array.isArray(tools) ? tools : [],
        updatedAt: Date.now()
      };
      await db.collection("webtool_config").doc("webseite_agent_tools").set(payload, { merge: true });
      return payload;
    },

    // ---- WEBSEITE VERÖFFENTLICHUNGS- & ZEITPLANER ----
    async getWebseiteSchedules() {
      if (!init()) return [];
      try {
        const doc = await db.collection("webtool_config").doc("webseite_schedules").get();
        if (!doc.exists) return [];
        const d = doc.data() || {};
        return Array.isArray(d.plans) ? d.plans : [];
      } catch (_) {
        return [];
      }
    },

    async saveWebseiteSchedules(plans) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const payload = {
        plans: Array.isArray(plans) ? plans : [],
        updatedAt: Date.now()
      };
      await db.collection("webtool_config").doc("webseite_schedules").set(payload, { merge: true });
      return payload;
    },

    subscribeLiveWebseiteProject(onUpdate) {
      if (!init()) return () => {};
      const unsub = db.collection("webtool_config").doc("webseite_live").onSnapshot(
        doc => { onUpdate(doc.exists ? (doc.data() || null) : null); },
        err => console.warn("subscribeLiveWebseiteProject:", err)
      );
      return trackUnsub(unsub);
    },

    subscribeWebseiteConfig(onUpdate) {
      if (!init()) return () => {};
      const unsub = db.collection("webtool_config").doc("webseite").onSnapshot(
        doc => { onUpdate(doc.exists ? (doc.data() || null) : null); },
        err => console.warn("subscribeWebseiteConfig:", err)
      );
      return trackUnsub(unsub);
    },

    subscribeWebseiteSchedules(onUpdate) {
      if (!init()) return () => {};
      const unsub = db.collection("webtool_config").doc("webseite_schedules").onSnapshot(
        doc => {
          const d = doc.exists ? (doc.data() || {}) : {};
          onUpdate(Array.isArray(d.plans) ? d.plans : []);
        },
        err => console.warn("subscribeWebseiteSchedules:", err)
      );
      return trackUnsub(unsub);
    },

    // ---- WEBTOOL BANKVERBINDUNG (webtool_config/bank_details) ----
    async getBankDetails() {
      if (!init()) return null;
      try {
        const doc = await db.collection("webtool_config").doc("bank_details").get();
        return doc.exists ? (doc.data() || null) : null;
      } catch (_) {
        return null;
      }
    },

    async saveBankDetails(details) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const payload = {
        accountHolder: String((details && details.accountHolder) || "").trim(),
        iban: String((details && details.iban) || "").trim(),
        bic: String((details && details.bic) || "").trim(),
        bankName: String((details && details.bankName) || "").trim(),
        updatedAt: Date.now()
      };
      await db.collection("webtool_config").doc("bank_details").set(payload, { merge: true });
      return payload;
    },

    // ---- WEBTOOL SERVICE-ANFRAGEN (Collection: "service_requests") ----
    subscribeServiceRequests(onUpdate) {
      if (!init()) return () => {};
      const unsub = db.collection("service_requests").onSnapshot(
        snap => {
          const list = [];
          snap.forEach(doc => {
            const d = doc.data() || {};
            list.push({
              id: String(d.id || doc.id),
              docId: doc.id,
              studio: String(d.studio || "Unbekannt"),
              topic: String(d.topic || "Anfrage"),
              status: String(d.status || "Offen"),
              priority: String(d.priority || "Mittel"),
              date: String(d.date || ""),
              description: String(d.description || ""),
              updatedAt: Number(d.updatedAt || 0)
            });
          });
          list.sort((a, b) => (b.updatedAt - a.updatedAt) || a.id.localeCompare(b.id));
          onUpdate(list);
        },
        err => console.warn("subscribeServiceRequests:", err)
      );
      return trackUnsub(unsub);
    },

    async saveServiceRequest(req) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const id = String((req && (req.docId || req.id)) || ("SR-" + Date.now())).replace(/\//g, "_");
      const payload = {
        id: String((req && req.id) || id),
        studio: String((req && req.studio) || "Bergheim"),
        topic: String((req && req.topic) || "Service Anfrage"),
        status: String((req && req.status) || "Offen"),
        priority: String((req && req.priority) || "Mittel"),
        date: String((req && req.date) || new Date().toLocaleDateString("de-DE")),
        description: String((req && req.description) || ""),
        updatedAt: Date.now()
      };
      await db.collection("service_requests").doc(id).set(payload, { merge: true });
      return Object.assign({ docId: id }, payload);
    },

    // =========================================================================
    // CLOUD-MEDIEN-SPEICHER FÜR GROSSE GIFS & HD-BANNER (Firebase Storage + Firestore-Chunks Fallback)
    // Kein 550-KB- oder 1-MB-Limit mehr – GIF-Animation bleibt zu 100 % erhalten!
    // =========================================================================
    _mediaRamCache: {},

    _openMediaCacheDb() {
      return new Promise((resolve, reject) => {
        if (typeof indexedDB === "undefined") return reject(new Error("no_idb"));
        const req = indexedDB.open("fk_cloud_media_cache_v1", 1);
        req.onupgradeneeded = () => {
          const d = req.result;
          if (!d.objectStoreNames.contains("blobs")) d.createObjectStore("blobs");
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    },

    async _readIdbMedia(key) {
      try {
        const d = await this._openMediaCacheDb();
        return await new Promise(res => {
          const tx = d.transaction("blobs", "readonly");
          const r = tx.objectStore("blobs").get(key);
          r.onsuccess = () => res(typeof r.result === "string" ? r.result : "");
          r.onerror = () => res("");
        });
      } catch (_) { return ""; }
    },

    async _writeIdbMedia(key, val) {
      try {
        const d = await this._openMediaCacheDb();
        await new Promise(res => {
          const tx = d.transaction("blobs", "readwrite");
          tx.objectStore("blobs").put(val, key);
          tx.oncomplete = () => res();
          tx.onerror = () => res();
        });
      } catch (_) {}
    },

    _fileToDataUrl(fileOrBlob) {
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onerror = () => reject(new Error("Datei konnte nicht gelesen werden"));
        r.onload = () => resolve(String(r.result || ""));
        r.readAsDataURL(fileOrBlob);
      });
    },

    _dataUrlToBlob(dataUrl) {
      const m = String(dataUrl || "").match(/^data:([^;]+);base64,(.+)$/);
      if (!m) return null;
      const mime = m[1];
      const bin = atob(m[2]);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return new Blob([arr], { type: mime });
    },

    async uploadBannerMedia(fileOrDataUrl, folder) {
      const dir = String(folder || "app").replace(/[^a-z0-9_-]/gi, "");
      let blob = null;
      let dataUrl = "";
      let fileName = "banner_" + Date.now();
      let mimeType = "image/gif";

      if (typeof fileOrDataUrl === "string") {
        const s = fileOrDataUrl.trim();
        if (!s || /^https?:\/\//i.test(s) || s.startsWith("fkblob://")) {
          return { url: s, previewUrl: s, via: "direct" };
        }
        dataUrl = s;
        blob = this._dataUrlToBlob(s);
        if (blob && blob.type) mimeType = blob.type;
        const ext = /gif/i.test(mimeType) ? "gif" : (/png/i.test(mimeType) ? "png" : (/webp/i.test(mimeType) ? "webp" : "jpg"));
        fileName += "." + ext;
      } else if (fileOrDataUrl && typeof fileOrDataUrl === "object") {
        blob = fileOrDataUrl;
        mimeType = blob.type || (/\.gif$/i.test(blob.name || "") ? "image/gif" : "image/jpeg");
        const safeBase = String(blob.name || "banner.gif").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-48);
        fileName = Date.now() + "_" + safeBase;
        dataUrl = await this._fileToDataUrl(blob);
      } else {
        return { url: "", previewUrl: "", via: "empty" };
      }

      if (blob && blob.size > 25 * 1024 * 1024) {
        throw new Error("Datei ist größer als 25 MB. Bitte eine Datei unter 25 MB verwenden.");
      }

      // 1. Primär: Firebase Storage (echte HTTPS-URL für Android Glide, WebApp & Webseite – unbegrenzt für GIFs!)
      if (init() && storage && blob) {
        try {
          const ref = storage.ref().child("banners/" + dir + "/" + fileName);
          const putPromise = ref.put(blob, { contentType: mimeType }).then(() => ref.getDownloadURL());
          const timeoutPromise = new Promise((_, rej) => setTimeout(() => rej(new Error("storage_timeout")), 12000));
          const downloadUrl = await Promise.race([putPromise, timeoutPromise]);
          if (downloadUrl) {
            return { url: downloadUrl, previewUrl: downloadUrl, via: "firebase_storage" };
          }
        } catch (err) {
          console.warn("Firebase Storage banner upload fallback -> Firestore Chunks:", err && err.message ? err.message : err);
        }
      }

      // 2. Kleine Dateien (< 620 KB Base64) direkt als Data-URL
      if (dataUrl.length <= 620000) {
        return { url: dataUrl, previewUrl: dataUrl, via: "inline_data" };
      }

      const dataSig = dataUrl.length + ":" + dataUrl.slice(0, 64) + ":" + dataUrl.slice(-32);
      if (this._mediaSigCache && this._mediaSigCache[dataSig]) {
        const cachedRef = this._mediaSigCache[dataSig];
        return { url: cachedRef, previewUrl: dataUrl, via: cachedRef.startsWith("https://") ? "firebase_storage" : "firestore_chunks" };
      }
      this._mediaSigCache = this._mediaSigCache || {};

      // 3. Fallback für große GIFs (wenn Firebase Storage lokal/CORS/Rules blockiert):
      //    Sauber in 420-KB-Chunks in Firestore (media_blobs/{id}/chunks/{i}) + IndexedDB-Cache speichern!
      const blobId = dir + "_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
      const refStr = "fkblob://" + blobId;
      this._mediaRamCache[refStr] = dataUrl;
      this._mediaSigCache[dataSig] = refStr;
      await this._writeIdbMedia(refStr, dataUrl);

      if (init() && db) {
        const CHUNK_SIZE = 420000;
        const totalChunks = Math.ceil(dataUrl.length / CHUNK_SIZE);
        await db.collection("media_blobs").doc(blobId).set({
          id: blobId,
          folder: dir,
          mimeType: mimeType,
          totalChunks: totalChunks,
          totalLength: dataUrl.length,
          createdAt: Date.now()
        });
        for (let i = 0; i < totalChunks; i++) {
          const part = dataUrl.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
          await db.collection("media_blobs").doc(blobId).collection("chunks").doc(String(i)).set({
            index: i,
            data: part
          });
        }
      }
      return { url: refStr, previewUrl: dataUrl, via: "firestore_chunks" };
    },

    async ensureCompactMediaUrl(rawUrl, folder, maxInlineChars) {
      const s = String(rawUrl || "").trim();
      if (!s || /^https?:\/\//i.test(s) || s.startsWith("fkblob://")) return s;
      const limit = Number(maxInlineChars) || 620000;
      if (s.startsWith("data:") && s.length > limit) {
        const sig = s.length + ":" + s.slice(0, 64) + ":" + s.slice(-32);
        if (this._mediaSigCache && this._mediaSigCache[sig]) return this._mediaSigCache[sig];
        const res = await this.uploadBannerMedia(s, folder || "app");
        if (res && res.url) {
          this._mediaSigCache = this._mediaSigCache || {};
          this._mediaSigCache[sig] = res.url;
        }
        return (res && res.url) || "";
      }
      return s;
    },

    async resolveMediaRef(rawUrl) {
      const s = String(rawUrl || "").trim();
      if (!s || !s.startsWith("fkblob://")) return s;
      if (this._mediaRamCache[s]) return this._mediaRamCache[s];

      const localCached = await this._readIdbMedia(s);
      if (localCached) {
        this._mediaRamCache[s] = localCached;
        return localCached;
      }

      if (!init() || !db) return "";
      try {
        const blobId = s.slice("fkblob://".length);
        const snap = await db.collection("media_blobs").doc(blobId).collection("chunks").get();
        if (snap.empty) return "";
        const parts = [];
        snap.forEach(doc => {
          const d = doc.data() || {};
          parts.push({ index: Number(d.index != null ? d.index : doc.id), data: String(d.data || "") });
        });
        parts.sort((a, b) => a.index - b.index);
        const joined = parts.map(p => p.data).join("");
        if (joined) {
          this._mediaRamCache[s] = joined;
          await this._writeIdbMedia(s, joined);
        }
        return joined;
      } catch (err) {
        console.warn("resolveMediaRef error:", err);
        return "";
      }
    },

    // =========================================================================
    // ANDROID APP & WEBAPP INHALTS-STEUERUNG (FitnessKindV6 Firestore-Schema)
    // =========================================================================

    // 1. News & Home-Banner (Collection: "news" – entspricht NewsEntity.kt)
    async getAppNews() {
      if (!init()) return [];
      try {
        const snap = await db.collection("news").get();
        const list = [];
        snap.forEach(doc => {
          const d = doc.data() || {};
          list.push({
            id: doc.id,
            title: String(d.title || ""),
            content: String(d.content || ""),
            imageUrl: String(d.imageUrl || ""),
            bannerCrop: d.bannerCrop || null,
            theme: String(d.theme || "Gym"),
            bgColor: String(d.bgColor || "#1A1A1A"),
            startTime: Number(d.startTime || 0),
            endTime: Number(d.endTime || 0),
            isActive: d.isActive !== false,
            createdAt: Number(d.createdAt || Date.now()),
            updatedAt: Number(d.updatedAt || d.createdAt || Date.now())
          });
        });
        for (const item of list) {
          if (item.imageUrl && item.imageUrl.startsWith("fkblob://")) {
            item.imageRef = item.imageUrl;
            item.imageUrl = (await this.resolveMediaRef(item.imageUrl)) || item.imageUrl;
          }
        }
        list.sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
        return list;
      } catch (_) {
        return [];
      }
    },

    subscribeAppNews(onUpdate) {
      if (!init()) return () => {};
      const self = this;
      const unsub = db.collection("news").onSnapshot(
        async snap => {
          const list = [];
          snap.forEach(doc => {
            const d = doc.data() || {};
            list.push({
              id: doc.id,
              title: String(d.title || ""),
              content: String(d.content || ""),
              imageUrl: String(d.imageUrl || ""),
              bannerCrop: d.bannerCrop || null,
              theme: String(d.theme || "Gym"),
              bgColor: String(d.bgColor || "#1A1A1A"),
              startTime: Number(d.startTime || 0),
              endTime: Number(d.endTime || 0),
              isActive: d.isActive !== false,
              createdAt: Number(d.createdAt || Date.now())
            });
          });
          for (const item of list) {
            if (item.imageUrl && item.imageUrl.startsWith("fkblob://")) {
              item.imageRef = item.imageUrl;
              item.imageUrl = (await self.resolveMediaRef(item.imageUrl)) || item.imageUrl;
            }
          }
          list.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
          onUpdate(list);
        },
        () => {}
      );
      return trackUnsub(unsub);
    },

    async saveAppNews(item) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const id = String((item && item.id) || ("news_" + Date.now()));
      const rawImg = String(item.imageUrl || "").trim();
      const storedImg = await this.ensureCompactMediaUrl(rawImg, "news");
      const payload = {
        id: id,
        title: String(item.title || "").trim(),
        content: String(item.content || "").trim(),
        imageUrl: storedImg,
        bannerCrop: item.bannerCrop || null,
        theme: String(item.theme || "Gym"),
        bgColor: String(item.bgColor || "#1A1A1A"),
        startTime: Number(item.startTime || 0),
        endTime: Number(item.endTime || 0),
        isActive: item.isActive !== false,
        createdAt: Number(item.createdAt || Date.now()),
        updatedAt: Date.now()
      };
      await db.collection("news").doc(id).set(payload, { merge: true });
      const resolvedUrl = storedImg.startsWith("fkblob://") ? ((await this.resolveMediaRef(storedImg)) || rawImg) : storedImg;
      return Object.assign({}, payload, { imageUrl: resolvedUrl, imageRef: storedImg });
    },

    async deleteAppNews(id) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      await db.collection("news").doc(String(id)).delete();
    },

    // 2. Globale Dashboard-Inhalte & In-App-Banner (admin_config/global_dashboard & admin_config/app_content)
    async getAppDashboardConfig() {
      if (!init()) return null;
      try {
        const [dashDoc, contentDoc] = await Promise.all([
          db.collection("admin_config").doc("global_dashboard").get(),
          db.collection("admin_config").doc("app_content").get()
        ]);
        const d1 = dashDoc.exists ? (dashDoc.data() || {}) : {};
        const d2 = contentDoc.exists ? (contentDoc.data() || {}) : {};
        const merged = Object.assign({}, d1, d2);
        const mediaKeys = ["homeHeroBannerUrl", "trainingBannerUrl", "topHotbarBannerUrl", "loginBannerUrl", "startupBannerUrl"];
        for (const k of mediaKeys) {
          if (merged[k] && String(merged[k]).startsWith("fkblob://")) {
            merged[k] = (await this.resolveMediaRef(merged[k])) || merged[k];
          }
        }
        return merged;
      } catch (_) {
        return null;
      }
    },

    subscribeAppDashboardConfig(onUpdate) {
      if (!init()) return () => {};
      const self = this;
      const unsub = db.collection("admin_config").doc("global_dashboard").onSnapshot(
        async doc => {
          if (!doc.exists) return;
          const d = Object.assign({}, doc.data() || {});
          const mediaKeys = ["homeHeroBannerUrl", "trainingBannerUrl", "topHotbarBannerUrl", "loginBannerUrl", "startupBannerUrl"];
          for (const k of mediaKeys) {
            if (d[k] && String(d[k]).startsWith("fkblob://")) {
              d[k] = (await self.resolveMediaRef(d[k])) || d[k];
            }
          }
          onUpdate(d);
        },
        () => {}
      );
      return trackUnsub(unsub);
    },

    async saveAppDashboardConfig(cfg) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const now = Date.now();
      const [storedHero, storedTr, storedTopHotbar, storedLogin, storedStartup] = await Promise.all([
        this.ensureCompactMediaUrl(cfg.homeHeroBannerUrl || "", "dashboard"),
        this.ensureCompactMediaUrl(cfg.trainingBannerUrl || "", "dashboard"),
        this.ensureCompactMediaUrl(cfg.topHotbarBannerUrl || "", "dashboard"),
        this.ensureCompactMediaUrl(cfg.loginBannerUrl || "", "dashboard"),
        this.ensureCompactMediaUrl(cfg.startupBannerUrl || "", "dashboard")
      ]);
      const startupDur = Math.max(800, Math.min(5000, Math.round(Number(cfg.startupDurationMs || 1500))));
      const pickFit = (explicitFit, cropObj, defFit) => {
        if (explicitFit === "contain" || explicitFit === "cover") return explicitFit;
        if (cropObj && (cropObj.fit === "contain" || cropObj.fit === "cover")) return cropObj.fit;
        return defFit;
      };
      const pickBg = (explicitBg, cropObj, defBg) => {
        if (typeof explicitBg === "string" && explicitBg.trim()) return explicitBg.trim();
        if (cropObj && typeof cropObj.bgColor === "string" && cropObj.bgColor.trim()) return cropObj.bgColor.trim();
        return defBg;
      };
      const homeHeroFit = pickFit(cfg.homeHeroBannerFit, cfg.homeHeroBannerCrop, "cover");
      const homeHeroBg = pickBg(cfg.homeHeroBannerBgColor, cfg.homeHeroBannerCrop, "#14141c");
      const trainingFit = pickFit(cfg.trainingBannerFit, cfg.trainingBannerCrop, "cover");
      const trainingBg = pickBg(cfg.trainingBannerBgColor, cfg.trainingBannerCrop, "#14141c");
      const topHotbarFit = pickFit(cfg.topHotbarBannerFit, cfg.topHotbarBannerCrop, "cover");
      const topHotbarBg = pickBg(cfg.topHotbarBannerBgColor, cfg.topHotbarBannerCrop, "#14141c");
      const loginFit = pickFit(cfg.loginBannerFit, cfg.loginBannerCrop, "cover");
      const loginBg = pickBg(cfg.loginBannerBgColor, cfg.loginBannerCrop, "#14141c");
      const startupFit = pickFit(cfg.startupBannerFit, cfg.startupBannerCrop, "contain");
      const startupBg = pickBg(cfg.startupBannerBgColor, cfg.startupBannerCrop, "#000000");

      const dashPayload = {
        tipOfTheDayTitle: String(cfg.tipOfTheDayTitle || "🔥 Tipp des Tages"),
        tipOfTheDayContent: String(cfg.tipOfTheDayContent || ""),
        tipOfTheDayBgColor: String(cfg.tipOfTheDayBgColor || "#2D1E05"),
        rotatorIntervalSec: Math.max(3, Math.min(60, Number(cfg.rotatorIntervalSec || 8))),
        welcomeSubtext: String(cfg.welcomeSubtext || ""),
        homeHeroBannerUrl: storedHero,
        homeHeroBannerCrop: cfg.homeHeroBannerCrop || null,
        homeHeroBannerFit: homeHeroFit,
        homeHeroBannerBgColor: homeHeroBg,
        homeHeroBannerActive: !!cfg.homeHeroBannerActive,
        trainingBannerUrl: storedTr,
        trainingBannerCrop: cfg.trainingBannerCrop || null,
        trainingBannerFit: trainingFit,
        trainingBannerBgColor: trainingBg,
        trainingBannerText: String(cfg.trainingBannerText || ""),
        trainingBannerActive: !!cfg.trainingBannerActive,
        topHotbarBannerUrl: storedTopHotbar,
        topHotbarBannerCrop: cfg.topHotbarBannerCrop || null,
        topHotbarBannerFit: topHotbarFit,
        topHotbarBannerBgColor: topHotbarBg,
        topHotbarBannerActive: !!cfg.topHotbarBannerActive,
        loginBannerUrl: storedLogin,
        loginBannerCrop: cfg.loginBannerCrop || null,
        loginBannerFit: loginFit,
        loginBannerBgColor: loginBg,
        loginBannerActive: !!cfg.loginBannerActive,
        startupBannerUrl: storedStartup,
        startupBannerCrop: cfg.startupBannerCrop || null,
        startupBannerFit: startupFit,
        startupBannerBgColor: startupBg,
        startupBannerActive: !!cfg.startupBannerActive,
        startupDurationMs: startupDur,
        communityNoticeTitle: String(cfg.communityNoticeTitle || ""),
        communityNoticeText: String(cfg.communityNoticeText || ""),
        communityNoticeActive: !!cfg.communityNoticeActive,
        voucherPromoTitle: String(cfg.voucherPromoTitle || ""),
        voucherPromoCode: String(cfg.voucherPromoCode || ""),
        voucherPromoDesc: String(cfg.voucherPromoDesc || ""),
        voucherPromoActive: !!cfg.voucherPromoActive,
        contentVersion: Number(cfg.contentVersion || 1),
        lastPublishedNote: String(cfg.lastPublishedNote || ""),
        updatedAt: now
      };
      await Promise.all([
        db.collection("admin_config").doc("global_dashboard").set(dashPayload, { merge: true }),
        db.collection("admin_config").doc("app_content").set(dashPayload, { merge: true })
      ]);
      const resolveOut = async (stored, orig) =>
        stored.startsWith("fkblob://") ? ((await this.resolveMediaRef(stored)) || orig || "") : stored;
      const [resHero, resTr, resTopHotbar, resLogin, resStartup] = await Promise.all([
        resolveOut(storedHero, cfg.homeHeroBannerUrl),
        resolveOut(storedTr, cfg.trainingBannerUrl),
        resolveOut(storedTopHotbar, cfg.topHotbarBannerUrl),
        resolveOut(storedLogin, cfg.loginBannerUrl),
        resolveOut(storedStartup, cfg.startupBannerUrl)
      ]);
      return Object.assign({}, dashPayload, {
        homeHeroBannerUrl: resHero,
        trainingBannerUrl: resTr,
        topHotbarBannerUrl: resTopHotbar,
        loginBannerUrl: resLogin,
        startupBannerUrl: resStartup
      });
    },

    // 3. Kurse (Collection: "courses" – entspricht CourseEntity.kt)
    async getAllCourses() {
      if (!init()) return [];
      try {
        const snap = await db.collection("courses").get();
        const list = [];
        snap.forEach(doc => {
          const d = doc.data() || {};
          list.push({
            id: doc.id,
            title: String(d.title || d.name || ""),
            instructor: String(d.instructor || d.trainer || ""),
            date: String(d.date || ""),
            time: String(d.time || ""),
            duration: String(d.duration || "60 Min"),
            description: String(d.description || ""),
            studio: String(d.studio || d.studioName || "Alle Studios"),
            bannerImageUrl: String(d.bannerImageUrl || ""),
            bannerColor: String(d.bannerColor || "#4444FF"),
            participants: Number(d.participants || 0),
            maxParticipants: Number(d.maxParticipants || 20),
            isActive: d.isActive !== false,
            updatedAt: Number(d.updatedAt || d.createdAt || 0)
          });
        });
        for (const item of list) {
          if (item.bannerImageUrl && item.bannerImageUrl.startsWith("fkblob://")) {
            item.bannerImageUrl = (await this.resolveMediaRef(item.bannerImageUrl)) || item.bannerImageUrl;
          }
        }
        list.sort((a, b) => String(a.title).localeCompare(String(b.title), "de"));
        return list;
      } catch (_) {
        return [];
      }
    },

    async saveCourseAdmin(item) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const id = String((item && item.id) || ("co_" + Date.now()));
      const rawBanner = String(item.bannerImageUrl || item.imageUrl || "").trim();
      const storedBanner = await this.ensureCompactMediaUrl(rawBanner, "courses");
      const payload = {
        id: id,
        title: String(item.title || "").trim(),
        instructor: String(item.instructor || item.trainer || "").trim(),
        trainer: String(item.instructor || item.trainer || "").trim(),
        date: String(item.date || item.dayOfWeek || "").trim(),
        time: String(item.time || "").trim(),
        duration: String(item.duration || "60 Min").trim(),
        description: String(item.description || "").trim(),
        studio: String(item.studio || "Alle Studios").trim(),
        bannerImageUrl: storedBanner,
        bannerCrop: item.bannerCrop || null,
        bannerColor: String(item.bannerColor || "#4444FF"),
        maxParticipants: Math.max(1, Number(item.maxParticipants || 20)),
        isActive: item.isActive !== false,
        updatedAt: Date.now()
      };
      await db.collection("courses").doc(id).set(payload, { merge: true });
      const resBanner = storedBanner.startsWith("fkblob://") ? ((await this.resolveMediaRef(storedBanner)) || rawBanner) : storedBanner;
      return Object.assign({}, payload, { bannerImageUrl: resBanner });
    },

    async deleteCourseAdmin(id) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      await db.collection("courses").doc(String(id)).delete();
    },

    // 4. Wettkämpfe & Challenges (Collection: "challenges" – entspricht ChallengeEntity.kt)
    async getAllChallenges() {
      if (!init()) return [];
      try {
        const snap = await db.collection("challenges").get();
        const list = [];
        snap.forEach(doc => {
          const d = doc.data() || {};
          list.push({
            id: doc.id,
            title: String(d.title || d.name || ""),
            description: String(d.description || d.info || ""),
            category: String(d.category || "Wettkampf"),
            date: String(d.date || ""),
            duration: String(d.duration || ""),
            difficulty: String(d.difficulty || "Mittel"),
            studio: String(d.studio || d.studioName || "Alle Studios"),
            bannerImageUrl: String(d.bannerImageUrl || ""),
            bannerCrop: d.bannerCrop || null,
            bannerColor: String(d.bannerColor || "#FF4444"),
            participants: Number(d.participants || 0),
            isActive: d.isActive !== false,
            updatedAt: Number(d.updatedAt || d.createdAt || 0)
          });
        });
        for (const item of list) {
          if (item.bannerImageUrl && item.bannerImageUrl.startsWith("fkblob://")) {
            item.bannerImageUrl = (await this.resolveMediaRef(item.bannerImageUrl)) || item.bannerImageUrl;
          }
        }
        list.sort((a, b) => String(a.title).localeCompare(String(b.title), "de"));
        return list;
      } catch (_) {
        return [];
      }
    },

    async saveChallengeAdmin(item) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const id = String((item && item.id) || ("ch_" + Date.now()));
      const rawBanner = String(item.bannerImageUrl || item.imageUrl || "").trim();
      const storedBanner = await this.ensureCompactMediaUrl(rawBanner, "challenges");
      const payload = {
        id: id,
        title: String(item.title || "").trim(),
        description: String(item.description || "").trim(),
        info: String(item.description || "").trim(),
        category: String(item.category || "Wettkampf").trim(),
        date: String(item.date || "").trim(),
        duration: String(item.duration || "").trim(),
        difficulty: String(item.difficulty || "Mittel").trim(),
        studio: String(item.studio || "Alle Studios").trim(),
        bannerImageUrl: storedBanner,
        bannerCrop: item.bannerCrop || null,
        bannerColor: String(item.bannerColor || "#FF4444"),
        isActive: item.isActive !== false,
        updatedAt: Date.now()
      };
      await db.collection("challenges").doc(id).set(payload, { merge: true });
      const resBanner = storedBanner.startsWith("fkblob://") ? ((await this.resolveMediaRef(storedBanner)) || rawBanner) : storedBanner;
      return Object.assign({}, payload, { bannerImageUrl: resBanner });
    },

    async deleteChallengeAdmin(id) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      await db.collection("challenges").doc(String(id)).delete();
    },

    // 5. Preise & Mitgliedschafts-Verträge (Collection: "memberships" – nutzt mapMembershipDoc für volle FitnessKindV6-Kompatibilität)
    async getAllMembershipsAdmin() {
      if (!init()) return [];
      try {
        const snap = await db.collection("memberships").get();
        const list = [];
        snap.forEach(doc => {
          const m = mapMembershipDoc(doc.id, doc.data());
          if (m) {
            list.push(Object.assign({ docId: doc.id }, m, {
              validUntil: m.validUntil ? String(m.validUntil) : "",
              promotionName: m.promotionName ? String(m.promotionName) : ""
            }));
          }
        });
        list.sort((a, b) => (a.orderIndex - b.orderIndex) || a.name.localeCompare(b.name, "de"));
        return list;
      } catch (_) {
        return [];
      }
    },

    subscribeMembershipsAdmin(onUpdate) {
      if (!init()) return () => {};
      const unsub = db.collection("memberships").onSnapshot(
        snap => {
          const list = [];
          snap.forEach(doc => {
            const m = mapMembershipDoc(doc.id, doc.data());
            if (m) {
              list.push(Object.assign({ docId: doc.id }, m, {
                validUntil: m.validUntil ? String(m.validUntil) : "",
                promotionName: m.promotionName ? String(m.promotionName) : ""
              }));
            }
          });
          list.sort((a, b) => (a.orderIndex - b.orderIndex) || a.name.localeCompare(b.name, "de"));
          onUpdate(list);
        },
        err => console.warn("subscribeMembershipsAdmin:", err)
      );
      return trackUnsub(unsub);
    },

    async saveMembershipAdmin(item) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const cleanName = String(item.name || "").trim();
      if (!cleanName) throw new Error("Vertragsname fehlt");
      const docId = String(item.docId || cleanName).replace(/\//g, "_");
      const priceNum = Number(item.price || 0);
      const durNum = Math.max(0, Math.min(24, Number(item.minDuration != null ? item.minDuration : 12)));
      const svcStr = String(item.services || "").trim();
      const payload = {
        name: cleanName,
        membershipTier: cleanName,
        price: priceNum,
        membershipPrice: priceNum,
        starterPackagePrice: Number(item.starterPackagePrice || 0),
        discountedMonthsCount: Number(item.discountedMonthsCount || 0),
        discountedPrice: Number(item.discountedPrice || 0),
        isDiscountAtStart: item.isDiscountAtStart !== false,
        minDuration: durNum,
        contractDurationMonths: durNum,
        services: svcStr,
        Service: svcStr,
        validFrom: String(item.validFrom || "").trim(),
        validUntil: item.validUntil ? String(item.validUntil).trim() : null,
        promotionName: item.promotionName ? String(item.promotionName).trim() : null,
        baseContractName: item.baseContractName ? String(item.baseContractName).trim() : null,
        category: String(item.category || "Mitglieder").trim(),
        orderIndex: Number(item.orderIndex || 0),
        isActive: item.isActive !== false,
        updatedAt: Date.now()
      };
      await db.collection("memberships").doc(docId).set(payload, { merge: true });
      return Object.assign({ docId }, payload, {
        validUntil: payload.validUntil || "",
        promotionName: payload.promotionName || ""
      });
    },

    async deleteMembershipAdmin(docId) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      await db.collection("memberships").doc(String(docId)).delete();
    },

    // 6. Studios & Live-Auslastung (Collection: "studios" – entspricht StudioEntity.kt)
    async getAllStudiosAdmin() {
      if (!init()) return [];
      try {
        const snap = await db.collection("studios").get();
        const list = [];
        snap.forEach(doc => {
          const d = doc.data() || {};
          list.push({
            docId: doc.id,
            name: String(d.name || doc.id),
            address: String(d.address || ""),
            phone: String(d.phone || ""),
            occupancy: String(d.occupancy || d.status || "gut besucht"),
            openingHours: String(d.openingHours || "Mo–So: 06:00 – 23:00"),
            latitude: Number(d.latitude || 0),
            longitude: Number(d.longitude || 0),
            reviewUrl: String(d.reviewUrl || ""),
            googleMapsUrl: String(d.googleMapsUrl || ""),
            bannerImageUrl: String(d.bannerImageUrl || "")
          });
        });
        list.sort((a, b) => a.name.localeCompare(b.name, "de"));
        return list;
      } catch (_) {
        return [];
      }
    },

    async saveStudioAdmin(item) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const cleanName = String(item.name || "").trim();
      if (!cleanName) throw new Error("Studio-Name fehlt");
      const docId = String(item.docId || cleanName).replace(/\//g, "_");
      const payload = {
        name: cleanName,
        address: String(item.address || "").trim(),
        phone: String(item.phone || "").trim(),
        occupancy: String(item.occupancy || "gut besucht").trim(),
        status: String(item.occupancy || "gut besucht").trim(),
        openingHours: String(item.openingHours || "").trim(),
        latitude: Number(item.latitude || 0),
        longitude: Number(item.longitude || 0),
        reviewUrl: String(item.reviewUrl || "").trim(),
        googleMapsUrl: String(item.googleMapsUrl || "").trim(),
        bannerImageUrl: String(item.bannerImageUrl || "").trim(),
        lastUpdate: Date.now()
      };
      await db.collection("studios").doc(docId).set(payload, { merge: true });
      return Object.assign({ docId }, payload);
    },

    async deleteStudioAdmin(docId) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      await db.collection("studios").doc(String(docId)).delete();
    },

    // 7. Offizielle Trainingspläne (Collection: "training_plans" – entspricht TrainingPlanEntity.kt)
    async getAllTrainingPlansAdmin() {
      if (!init()) return [];
      try {
        const snap = await db.collection("training_plans").get();
        const list = [];
        snap.forEach(doc => {
          const d = doc.data() || {};
          list.push({
            docId: doc.id,
            id: d.id != null ? d.id : doc.id,
            name: String(d.name || d.title || "Trainingsplan"),
            category: String(d.category || "Ganzkörper"),
            description: String(d.description || ""),
            creatorName: String(d.creatorName || "FitnessKind Studio"),
            location: String(d.location || "Alle Studios"),
            warmupMinutes: Number(d.warmupMinutes != null ? d.warmupMinutes : 5),
            cooldownMinutes: Number(d.cooldownMinutes != null ? d.cooldownMinutes : 5),
            restBasicSeconds: Number(d.restBasicSeconds != null ? d.restBasicSeconds : 120),
            restIsoSeconds: Number(d.restIsoSeconds != null ? d.restIsoSeconds : 60),
            exercisesJson: String(d.exercisesJson || "[]")
          });
        });
        list.sort((a, b) => a.name.localeCompare(b.name, "de"));
        return list;
      } catch (_) {
        return [];
      }
    },

    async saveTrainingPlanAdmin(item) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const name = String(item.name || "").trim();
      if (!name) throw new Error("Planname fehlt");
      const docId = String(item.docId || ("plan_" + Date.now()));
      const payload = {
        id: item.id || docId,
        name: name,
        category: String(item.category || "Ganzkörper").trim(),
        description: String(item.description || "").trim(),
        creatorName: String(item.creatorName || "FitnessKind Studio").trim(),
        location: String(item.location || "Alle Studios").trim(),
        warmupMinutes: Math.max(0, Number(item.warmupMinutes || 5)),
        cooldownMinutes: Math.max(0, Number(item.cooldownMinutes || 5)),
        restBasicSeconds: Math.max(15, Number(item.restBasicSeconds || 120)),
        restIsoSeconds: Math.max(15, Number(item.restIsoSeconds || 60)),
        exercisesJson: String(item.exercisesJson || "[]"),
        isOfficial: true,
        lastUpdated: Date.now()
      };
      await db.collection("training_plans").doc(docId).set(payload, { merge: true });
      return Object.assign({ docId }, payload);
    },

    async deleteTrainingPlanAdmin(docId) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      await db.collection("training_plans").doc(String(docId)).delete();
    },

    // Cloud-Sync-Protokoll für Android-Inhalts-Updates
    async getAndroidContentSyncLog() {
      if (!init()) return [];
      try {
        const doc = await db.collection("webtool_config").doc("android_content_log").get();
        if (!doc.exists) return [];
        const d = doc.data() || {};
        return Array.isArray(d.entries) ? d.entries : [];
      } catch (_) {
        return [];
      }
    },

    async appendAndroidContentSyncLog(entry) {
      if (!init()) return;
      try {
        const current = await this.getAndroidContentSyncLog();
        const next = [Object.assign({ ts: Date.now() }, entry || {})].concat(current).slice(0, 25);
        await db.collection("webtool_config").doc("android_content_log").set({
          entries: next,
          updatedAt: Date.now()
        }, { merge: true });
      } catch (_) {}
    },

    async refreshUser(userOrUid) {
      if (!init() || !userOrUid) return null;
      const isObj = typeof userOrUid === "object" && userOrUid !== null;
      const docId = isObj ? String(userOrUid.docId || "").trim() : "";
      const uid = isObj ? String(userOrUid.uid || "").trim() : String(userOrUid).trim();
      const saveUser = isObj ? String(userOrUid.save_username || "").trim().toLowerCase() : "";
      try {
        let doc = null;
        if (docId) {
          const d = await db.collection("users").doc(docId).get();
          if (d.exists) doc = d;
        }
        if (!doc && uid && uid !== docId) {
          const d = await db.collection("users").doc(uid).get();
          if (d.exists) doc = d;
        }
        if (!doc && uid) {
          const q = await db.collection("users").where("uid", "==", uid).limit(1).get();
          if (!q.empty) doc = q.docs[0];
        }
        if (!doc && saveUser) {
          const d = await db.collection("users").doc(saveUser).get();
          if (d.exists) doc = d;
        }
        if (!doc && saveUser) {
          const q = await db.collection("users").where("save_username", "==", saveUser).limit(1).get();
          if (!q.empty) doc = q.docs[0];
        }
        return doc && doc.exists ? mapFirestoreUser(doc.id, doc.data()) : null;
      } catch (_) {
        return null;
      }
    },

    subscribeCurrentUser(userOrUid, onChange) {
      if (!init() || !userOrUid) return () => {};
      const docId = (typeof userOrUid === "object" && userOrUid) ? (userOrUid.docId || userOrUid.uid) : String(userOrUid);
      if (!docId) return () => {};
      const unsub = db.collection("users").doc(String(docId)).onSnapshot(
        doc => {
          if (doc.exists) onChange(mapFirestoreUser(doc.id, doc.data()));
        },
        () => {}
      );
      return trackUnsub(unsub);
    },

    subscribeAllUsers(onUpdate, onError) {
      if (!init()) {
        if (typeof onError === "function") onError(new Error(lastError || "Cloud nicht verfügbar"));
        return () => {};
      }
      const unsub = db.collection("users").onSnapshot(
        snap => {
          const list = [];
          snap.forEach(doc => {
            const u = mapFirestoreUser(doc.id, doc.data());
            if (u) list.push(u);
          });
          onUpdate(list);
        },
        err => {
          console.warn("all users listener:", err);
          if (typeof onError === "function") onError(err);
        }
      );
      return trackUnsub(unsub);
    },

    // ---- MEMBERSHIPS (Cloud Collection 'memberships' wie JoinActivity.kt) ----
    async fetchActiveMemberships() {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const snap = await db.collection("memberships").where("isActive", "==", true).get();
      const list = [];
      snap.forEach(doc => {
        const mapped = mapMembershipDoc(doc.id, doc.data());
        if (mapped && mapped.name) list.push(mapped);
      });
      list.sort((a, b) => (a.orderIndex - b.orderIndex) || a.name.localeCompare(b.name, "de"));
      return list;
    },

    subscribeActiveMemberships(onUpdate) {
      if (!init()) return () => {};
      const unsub = db.collection("memberships").where("isActive", "==", true).onSnapshot(
        snap => {
          const list = [];
          snap.forEach(doc => {
            const mapped = mapMembershipDoc(doc.id, doc.data());
            if (mapped && mapped.name) list.push(mapped);
          });
          list.sort((a, b) => (a.orderIndex - b.orderIndex) || a.name.localeCompare(b.name, "de"));
          onUpdate(list);
        },
        err => console.warn("memberships listener:", err)
      );
      return trackUnsub(unsub);
    },

    async isUsernameAvailable(name) {
      if (!init()) return true;
      const normalized = String(name || "").toLowerCase().replace(/\s+/g, "");
      if (!normalized) return false;
      try {
        const snap = await db.collection("users").where("save_username", "==", normalized).limit(1).get();
        return snap.empty;
      } catch (_) {
        return true;
      }
    },

    async findAvailableUsername(base) {
      const cleanBase = String(base || "Mitglied").replace(/[^A-Za-zÄÖÜäöüß]/g, "") || "Mitglied";
      let suffix = 1;
      while (suffix < 500) {
        const candidate = suffix === 1 ? cleanBase : (cleanBase + suffix);
        const ok = await FKCloud.isUsernameAvailable(candidate);
        if (ok) return candidate;
        suffix++;
      }
      return cleanBase + Date.now().toString().slice(-4);
    },

    async getNextSequentialUid(prefix, counterDoc) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const counterRef = db.collection("metadata").doc(counterDoc);
      return await db.runTransaction(async tx => {
        const snap = await tx.get(counterRef);
        const currentMax = (snap.exists && Number(snap.data().currentMax)) || 0;
        const next = currentMax + 1;
        tx.set(counterRef, { currentMax: next }, { merge: true });
        const fullUid = prefix + next;
        tx.set(db.collection("uid_registry").doc(fullUid), {
          assignedAt: global.firebase.firestore.FieldValue.serverTimestamp(),
          status: "reserved"
        });
        return fullUid;
      });
    },

    generateMembershipContractPdfBlob,

    generateTrainingPlanPdfBlob(plan) {
      const pageH = 842;
      const margin = 50;
      let y = 55;
      const streamBytes = [];
      function pushAscii(s) { for (let i = 0; i < s.length; i++) streamBytes.push(s.charCodeAt(i) & 0xFF); }
      function drawText(text, x, topY, fontRef, size) {
        const pdfY = Math.max(30, pageH - topY);
        pushAscii("BT /" + fontRef + " " + size + " Tf 1 0 0 1 " + x.toFixed(1) + " " + pdfY.toFixed(1) + " Tm ");
        const lit = encodeWinAnsiPdfLiteral(text);
        for (let i = 0; i < lit.length; i++) streamBytes.push(lit[i]);
        pushAscii(" Tj ET\n");
      }

      drawText("TRAININGSPLAN: " + (plan.name || "FitnessKind Plan"), margin, y, "F2", 18);
      y += 28;
      drawText("Kategorie: " + (plan.group || "Ganzkörper") + "  |  Von: " + (plan.creatorName || "FitnessKind"), margin, y, "F1", 12);
      y += 22;
      if (plan.description) {
        drawText(String(plan.description).slice(0, 95), margin, y, "F3", 11);
        y += 22;
      }
      y += 10;
      if (Number(plan.warmupMinutes || 5) > 0) {
        drawText("Warm-up: " + Number(plan.warmupMinutes || 5) + " Min", margin, y, "F2", 12);
        y += 22;
      }
      drawText("ÜBUNGEN:", margin, y, "F2", 14);
      y += 22;
      (plan.exercises || []).forEach((ex, i) => {
        if (y > 760) return;
        const line = (i + 1) + ". " + (ex.name || "Übung") + " — " + (ex.sets || 3) + " x " + (ex.reps || 12) + " (" + (ex.weight || 0) + " kg)";
        drawText(line, margin, y, "F1", 12);
        y += 18;
        if (ex.settings) {
          drawText("   Einstellungen: " + ex.settings, margin + 8, y, "F3", 10);
          y += 15;
        }
        if (ex.note) {
          drawText("   Notiz: " + ex.note, margin + 8, y, "F3", 10);
          y += 15;
        }
      });
      if (Number(plan.cooldownMinutes || 5) > 0 && y < 780) {
        y += 10;
        drawText("Cool-down: " + Number(plan.cooldownMinutes || 5) + " Min", margin, y, "F2", 12);
      }

      const chunks = [];
      let offset = 0;
      const xrefOffsets = [0];
      function appendBytes(arr) { chunks.push(new Uint8Array(arr)); offset += arr.length; }
      function appendStr(s) { appendBytes(asciiBytes(s)); }
      function addObj(num, fn) { xrefOffsets[num] = offset; appendStr(num + " 0 obj\n"); fn(); appendStr("\nendobj\n"); }
      appendStr("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
      addObj(1, () => appendStr("<< /Type /Catalog /Pages 2 0 R >>"));
      addObj(2, () => appendStr("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"));
      addObj(3, () => appendStr("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R >> >> /Contents 7 0 R >>"));
      addObj(4, () => appendStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"));
      addObj(5, () => appendStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"));
      addObj(6, () => appendStr("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>"));
      addObj(7, () => { appendStr("<< /Length " + streamBytes.length + " >>\nstream\n"); appendBytes(streamBytes); appendStr("endstream"); });
      const xrefStart = offset;
      appendStr("xref\n0 8\n0000000000 65535 f \n");
      for (let i = 1; i <= 7; i++) appendStr(String(xrefOffsets[i]).padStart(10, "0") + " 00000 n \n");
      appendStr("trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n" + xrefStart + "\n%%EOF");
      return new Blob(chunks, { type: "application/pdf" });
    },

    async uploadContractPdf(uid, pdfBlob) {
      if (!init() || !storage || !pdfBlob) return null;
      try {
        const ref = storage.ref().child("contracts/" + uid + "_contract.pdf");
        await ref.put(pdfBlob, { contentType: "application/pdf" });
        return await ref.getDownloadURL();
      } catch (err) {
        console.warn("Contract PDF upload warning:", err);
        return null;
      }
    },

    // Studiofoto (intern): nur Mitarbeiter, nur WebTool, getrennt vom
    // Community-Profilbild. Eigener Storage-Ordner internal_photos/.
    // Zentrale Profile je Kategorie (Kundenservice etc.): nur Admins im WebTool pflegen
    async getCentralProfile(key) {
      if (!init() || !key) return null;
      try {
        const snap = await db.collection("users").doc(String(key)).get();
        return snap.exists ? snap.data() : null;
      } catch (_) { return null; }
    },
    async saveCentralProfile(key, fields) {
      if (!init() || !key) return false;
      await db.collection("users").doc(String(key)).set(
        Object.assign({}, fields, { isServiceAccount: true, updatedAt: Date.now() }),
        { merge: true });
      return true;
    },
    async _prepareAvatarBlob(fileOrBlob) {
      if (!fileOrBlob) return fileOrBlob;
      try {
        const size = Number(fileOrBlob.size || 0);
        const type = String(fileOrBlob.type || "").toLowerCase();
        if (size > 0 && size <= 1500 * 1024 && (type === "image/jpeg" || type === "image/png" || type === "image/webp")) {
          return fileOrBlob;
        }
        if (typeof document === "undefined" || typeof URL === "undefined" || !URL.createObjectURL) {
          return fileOrBlob;
        }
        return await new Promise(resolve => {
          const objUrl = URL.createObjectURL(fileOrBlob);
          const img = new Image();
          img.onload = () => {
            try {
              const maxSide = 1024;
              const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
              const w = Math.max(1, Math.round((img.naturalWidth || maxSide) * scale));
              const h = Math.max(1, Math.round((img.naturalHeight || maxSide) * scale));
              const canvas = document.createElement("canvas");
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext("2d");
              if (!ctx) { URL.revokeObjectURL(objUrl); resolve(fileOrBlob); return; }
              ctx.drawImage(img, 0, 0, w, h);
              canvas.toBlob(outBlob => {
                URL.revokeObjectURL(objUrl);
                resolve(outBlob || fileOrBlob);
              }, "image/jpeg", 0.88);
            } catch (_) {
              URL.revokeObjectURL(objUrl);
              resolve(fileOrBlob);
            }
          };
          img.onerror = () => {
            URL.revokeObjectURL(objUrl);
            resolve(fileOrBlob);
          };
          img.src = objUrl;
        });
      } catch (_) {
        return fileOrBlob;
      }
    },

    async syncCategoryPhotosFromStaff() {
      if (!init()) return 0;
      try {
        const catLabels = {
          kundenservice: "Kundenservice",
          trainer: "Trainer",
          studioleitung: "Studioleitung",
          redakteur: "Redakteur / Marketing",
          empfang: "Empfang & Service",
          service: "Service"
        };
        const snap = await db.collection("webtool_admins").get();
        const bestByCat = {};
        snap.docs.forEach(d => {
          const data = d.data() || {};
          const pic = String(data.profilePicUrl || "").trim();
          if (!pic || pic === "default") return;
          const ts = Number(data.photoUpdatedAt || data.updatedAt || data.createdAt || 0);
          const cats = Array.isArray(data.categories)
            ? data.categories.map(c => String(c || "").trim().toLowerCase()).filter(Boolean)
            : [];
          cats.forEach(cat => {
            if (!catLabels[cat]) return;
            if (!bestByCat[cat] || ts >= bestByCat[cat].ts) {
              bestByCat[cat] = { url: pic, ts: ts || Date.now() };
            }
          });
        });
        let updated = 0;
        const now = Date.now();
        for (const catKey of Object.keys(bestByCat)) {
          try {
            const catRef = db.collection("users").doc(catKey);
            const existing = await catRef.get();
            const existingData = existing.exists ? (existing.data() || {}) : {};
            const curPic = String(existingData.profilePicUrl || "").trim();
            const curTs = Number(existingData.photoUpdatedAt || existingData.updatedAt || 0);
            const best = bestByCat[catKey];
            if (!curPic || curPic === "default" || best.ts > curTs) {
              const label = catLabels[catKey] || catKey;
              const payload = {
                profilePicUrl: best.url,
                photoUpdatedAt: best.ts || now,
                updatedAt: now,
                isServiceAccount: true
              };
              if (!existingData.uid) payload.uid = catKey;
              if (!existingData.save_username) payload.save_username = catKey;
              if (!existingData.view_username) payload.view_username = label;
              if (!existingData.profileName) payload.profileName = label;
              if (!existingData.accountStatus) {
                payload.accountStatus = "member";
                payload.isMember = true;
                payload.isGuest = false;
              }
              await catRef.set(payload, { merge: true });
              updated++;
            }
          } catch (_) {}
        }
        return updated;
      } catch (err) {
        console.warn("syncCategoryPhotosFromStaff warning:", err);
        return 0;
      }
    },

    async uploadCentralPhoto(key, fileOrBlob) {
      if (!init() || !storage || !fileOrBlob || !key) return null;
      try {
        const uploadBlob = await this._prepareAvatarBlob(fileOrBlob);
        const catKey = String(key).trim().toLowerCase();
        const catLabels = {
          kundenservice: "Kundenservice",
          trainer: "Trainer",
          studioleitung: "Studioleitung",
          redakteur: "Redakteur / Marketing",
          empfang: "Empfang & Service",
          service: "Service",
          admin: "Admin"
        };
        const ref = storage.ref().child("profile_pics/" + catKey + ".jpg");
        await ref.put(uploadBlob, {
          contentType: (uploadBlob && uploadBlob.type) || "image/jpeg",
          cacheControl: "no-cache"
        });
        const url = await ref.getDownloadURL();
        const now = Date.now();
        const docRef = db.collection("users").doc(catKey);
        const existing = await docRef.get();
        const existingData = existing.exists ? (existing.data() || {}) : {};
        const label = catLabels[catKey] || catKey;
        const payload = {
          profilePicUrl: url,
          photoUpdatedAt: now,
          updatedAt: now,
          isServiceAccount: true
        };
        if (!existingData.uid) payload.uid = catKey;
        if (!existingData.save_username) payload.save_username = catKey;
        if (!existingData.view_username) payload.view_username = label;
        if (!existingData.profileName) payload.profileName = label;
        if (!existingData.accountStatus) {
          payload.accountStatus = "member";
          payload.isMember = true;
          payload.isGuest = false;
        }
        await docRef.set(payload, { merge: true });
        // Auch alle Mitarbeiter dieser Kategorie aktualisieren (letzte Aenderung gewinnt)
        try {
          const snap = await db.collection("webtool_admins").where("categories", "array-contains", catKey).get();
          if (!snap.empty) {
            const batch = db.batch();
            snap.docs.forEach(d => batch.set(d.ref, { profilePicUrl: url, photoUpdatedAt: now, updatedAt: now }, { merge: true }));
            await batch.commit();
          }
        } catch (_) {}
        return url;
      } catch (err) {
        console.warn("Central photo upload warning:", err);
        return null;
      }
    },

    async uploadStaffPhoto(docId, fileOrBlob, categories) {
      if (!init() || !storage || !fileOrBlob || !docId) return null;
      try {
        const uploadBlob = await this._prepareAvatarBlob(fileOrBlob);
        const catLabels = {
          kundenservice: "Kundenservice",
          trainer: "Trainer",
          studioleitung: "Studioleitung",
          redakteur: "Redakteur / Marketing",
          empfang: "Empfang & Service",
          service: "Service",
          admin: "Admin"
        };
        const cats = Array.isArray(categories)
          ? categories.map(c => String(c || "").trim().toLowerCase()).filter(Boolean)
          : [];
        const key = cats.length ? cats[0] : ("webtool_" + docId);
        const ref = storage.ref().child("profile_pics/" + key + ".jpg");
        await ref.put(uploadBlob, {
          contentType: (uploadBlob && uploadBlob.type) || "image/jpeg",
          cacheControl: "no-cache"
        });
        const url = await ref.getDownloadURL();
        const now = Date.now();
        // Kategorie-Foto gilt fuer alle Mitarbeiter dieser Kategorie.
        // Mehrfach-Kategorie: letzte Aenderung gewinnt, weil sie zuletzt ueberschreibt.
        for (const cat of cats) {
          const catRef = db.collection("users").doc(cat);
          const existing = await catRef.get();
          const existingData = existing.exists ? (existing.data() || {}) : {};
          const label = catLabels[cat] || cat;
          const catPayload = {
            profilePicUrl: url,
            photoUpdatedAt: now,
            updatedAt: now,
            isServiceAccount: true
          };
          if (!existingData.uid) catPayload.uid = cat;
          if (!existingData.save_username) catPayload.save_username = cat;
          if (!existingData.view_username) catPayload.view_username = label;
          if (!existingData.profileName) catPayload.profileName = label;
          if (!existingData.accountStatus) {
            catPayload.accountStatus = "member";
            catPayload.isMember = true;
            catPayload.isGuest = false;
          }
          await catRef.set(catPayload, { merge: true });
          const snap = await db.collection("webtool_admins").where("categories", "array-contains", cat).get();
          const batch = db.batch();
          snap.docs.forEach(d => batch.set(d.ref, { profilePicUrl: url, photoUpdatedAt: now, updatedAt: now }, { merge: true }));
          await batch.commit();
        }
        await db.collection("webtool_admins").doc(String(docId)).set(
          { profilePicUrl: url, photoUpdatedAt: now, updatedAt: now }, { merge: true });
        return url;
      } catch (err) {
        console.warn("Staff photo upload warning:", err);
        return null;
      }
    },

    async uploadInternalPhoto(uid, fileOrBlob) {
      if (!init() || !storage || !fileOrBlob || !uid) return null;
      try {
        const ref = storage.ref().child("internal_photos/" + uid + ".jpg");
        await ref.put(fileOrBlob, { contentType: fileOrBlob.type || "image/jpeg" });
        const url = await ref.getDownloadURL();
        await db.collection("users").doc(String(uid)).set(
          { internalPhotoUrl: url, internalPhotoUpdatedAt: Date.now() }, { merge: true });
        return url;
      } catch (err) {
        console.warn("Internal photo upload warning:", err);
        return null;
      }
    },

    async uploadProfilePic(uid, fileOrBlob) {
      if (!init() || !storage || !fileOrBlob) return null;
      try {
        const ref = storage.ref().child("profile_pics/" + uid + ".jpg");
        await ref.put(fileOrBlob, { contentType: fileOrBlob.type || "image/jpeg" });
        return await ref.getDownloadURL();
      } catch (err) {
        console.warn("Profile pic upload warning:", err);
        return null;
      }
    },

    // ---- VOLLSTÄNDIGE MITGLIEDSCHAFT (1:1 zu FitnessKindV6 JoinActivity.kt) ----
    async registerFullMember(input, options) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const opts = options || {};
      const existingUid = opts.existingInteressentUid || null;
      let uid = existingUid;

      if (!uid) {
        try {
          uid = await FKCloud.getNextSequentialUid("FS-UID ", "member_counter");
        } catch (_) {
          uid = "FS-UID " + Date.now();
        }
      }

      const chosenUsername = String(input.technicalUsername || input.save_username || "").trim().toLowerCase().replace(/\s+/g, "");
      const chosenProfileName = String(input.profileName || input.view_username || chosenUsername).trim();
      const hashedPassword = await hashPassword(input.password);
      const nowMs = Date.now();
      const membership = input.membership || {};

      const statusFields = buildAccountStatusFields("member", opts.updatedBy || "webapp_join", nowMs);
      const profile = Object.assign({
        uid: uid,
        save_username: chosenUsername,
        view_username: chosenProfileName,
        profileName: chosenProfileName,
        firstName: String(input.firstName || "").trim(),
        lastName: String(input.lastName || "").trim(),
        birthDate: String(input.birthDate || ""),
        isMinor: !!input.isMinor,
        guardianFirstName: input.isMinor ? String(input.guardianFirstName || "").trim() : "",
        guardianLastName: input.isMinor ? String(input.guardianLastName || "").trim() : "",
        guardianGender: input.isMinor ? String(input.guardianGender || "keine Angabe") : "keine Angabe",
        gender: String(input.gender || "keine Angabe"),
        city: String(input.city || "").trim(),
        zipCode: String(input.zipCode || "").trim(),
        street: String(input.street || "").trim(),
        houseNumber: String(input.houseNumber || "").trim(),
        email: String(input.email || "").trim(),
        phoneMobile: String(input.phoneMobile || "").trim(),
        phoneLandline: String(input.phoneLandline || "").trim(),
        accountHolder: String(input.accountHolder || "").trim(),
        iban: String(input.iban || "").trim().toUpperCase(),
        bic: String(input.bic || "").trim().toUpperCase(),
        isAdmin: false,
        accountStatusConflict: false,
        accountStatusConflictReason: "",
        membershipTier: String(membership.name || input.membershipTier || ""),
        membershipPrice: Number(membership.price != null ? membership.price : (input.membershipPrice || 0)),
        starterPackagePrice: Number(membership.starterPackagePrice || 0),
        discountedMonthsCount: Number(membership.discountedMonthsCount || 0),
        discountedPrice: Number(membership.discountedPrice || 0),
        isDiscountAtStart: membership.isDiscountAtStart !== undefined ? !!membership.isDiscountAtStart : true,
        membershipServices: String(membership.services || ""),
        contractDurationMonths: membership.minDuration != null ? Number(membership.minDuration) : null,
        contractAcceptedAt: nowMs,
        password: hashedPassword,
        profilePicUrl: "default",
        bio: "",
        instagram: "",
        isDiscoverable: true,
        isOnline: true,
        showStatus: true,
        favoriteStudio: input.favoriteStudio || "Bergheim",
        currentStudio: "",
        studios: [input.favoriteStudio || "Bergheim"],
        createdAt: nowMs,
        account_since_date: nowMs,
        ownTrainingPlans: [],
        savedTrainingPlans: [],
        subscribedTrainingPlans: [],
        friendCount: 0,
        friendRequestsReceivedCount: 0,
        friendRequestsPendingCount: 0,
        friendRequestsRejectedCount: 0,
        checkInsTotal: 0,
        checkOutsTotal: 0
      }, statusFields);

      // 1. Vertrags-PDF generieren (1:1 ContractGenerator.kt) & in Firebase Storage hochladen
      let pdfBlob = null;
      try {
        pdfBlob = generateMembershipContractPdfBlob(profile);
        if (pdfBlob) {
          await FKCloud.uploadContractPdf(uid, pdfBlob);
        }
      } catch (err) {
        console.warn("Contract PDF generation/upload skipped:", err);
      }

      // 2. Optionales Profilbild in Firebase Storage hochladen
      if (opts.profileImageFile) {
        const uploadedUrl = await FKCloud.uploadProfilePic(uid, opts.profileImageFile);
        if (uploadedUrl) {
          profile.profilePicUrl = uploadedUrl;
        } else if (opts.profileImageDataUrl) {
          profile.profilePicUrl = opts.profileImageDataUrl;
        }
      }

      // 3. In Firestore speichern (Merge falls bestehender Interessent auf Mitglied hochgestuft wird)
      if (existingUid) {
        const upgradePayload = Object.assign({}, profile);
        delete upgradePayload.createdAt;
        delete upgradePayload.account_since_date;
        delete upgradePayload.ownTrainingPlans;
        delete upgradePayload.savedTrainingPlans;
        delete upgradePayload.subscribedTrainingPlans;
        delete upgradePayload.friendCount;
        delete upgradePayload.friendRequestsReceivedCount;
        delete upgradePayload.friendRequestsPendingCount;
        delete upgradePayload.friendRequestsRejectedCount;
        delete upgradePayload.checkInsTotal;
        delete upgradePayload.checkOutsTotal;
        await db.collection("users").doc(uid).set(upgradePayload, { merge: true });
      } else {
        await db.collection("users").doc(uid).set(profile);
      }

      return { user: mapFirestoreUser(uid, profile), pdfBlob: pdfBlob };
    },

    async registerUser({ firstName, lastName, email, displayName, password, isMember, contract, accountStatus, accountStatusUpdatedBy }) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const saveUsername = displayName.replace(/\s+/g, "").toLowerCase();
      const dup = await db.collection("users").where("save_username", "==", saveUsername).limit(1).get();
      if (!dup.empty) throw new Error("Dieser Nutzername ist bereits vergeben.");

      const targetStatus = normalizeAccountStatus(accountStatus) || (isMember ? "member" : "prospect");
      const updatedBy = accountStatusUpdatedBy || (targetStatus === "member" ? "webtool_admin" : "webapp_register");
      const isMem = targetStatus === "member";

      let uid = "";
      const prefix = isMem ? "FS-UID " : "SeS UID ";
      const counterDoc = isMem ? "member_counter" : "second_stage_counter";
      try {
        uid = await FKCloud.getNextSequentialUid(prefix, counterDoc);
      } catch (_) {
        uid = prefix + Date.now();
      }

      const hashedPassword = await hashPassword(password);
      const nowMs = Date.now();
      const statusFields = buildAccountStatusFields(targetStatus, updatedBy, nowMs);
      const profile = Object.assign({
        uid: uid,
        save_username: saveUsername,
        view_username: displayName,
        profileName: displayName,
        firstName: firstName,
        lastName: lastName,
        email: email,
        password: hashedPassword,
        profilePicUrl: "default",
        bio: "",
        instagram: "",
        createdAt: nowMs,
        account_since_date: nowMs,
        contractAcceptedAt: isMem ? nowMs : 0,
        isDiscoverable: true,
        isAdmin: false,
        accountStatusConflict: false,
        accountStatusConflictReason: "",
        isOnline: true,
        showStatus: true,
        favoriteStudio: "Bergheim",
        currentStudio: "",
        studios: ["Bergheim"],
        membershipTier: isMem ? (contract || "Basis") : "",
        ownTrainingPlans: [],
        savedTrainingPlans: [],
        subscribedTrainingPlans: [],
        friendCount: 0,
        friendRequestsReceivedCount: 0,
        friendRequestsPendingCount: 0,
        friendRequestsRejectedCount: 0,
        checkInsTotal: 0,
        checkOutsTotal: 0
      }, statusFields);

      await db.collection("users").doc(uid).set(profile);
      return mapFirestoreUser(uid, profile);
    },

    async updateUserProfile(userOrUid, updates) {
      if (!init() || !userOrUid) return false;
      const isObj = typeof userOrUid === "object" && userOrUid !== null;
      let targetDocId = isObj ? String(userOrUid.docId || userOrUid.uid || "").trim() : String(userOrUid).trim();
      const uid = isObj ? String(userOrUid.uid || "").trim() : String(userOrUid).trim();
      if (!targetDocId) return false;
      try {
        const direct = await db.collection("users").doc(targetDocId).get();
        if (!direct.exists && uid) {
          const q = await db.collection("users").where("uid", "==", uid).limit(1).get();
          if (!q.empty) targetDocId = q.docs[0].id;
        }
      } catch (_) {}
      await db.collection("users").doc(targetDocId).set(updates, { merge: true });
      return true;
    },

    async changeUserPassword(uid, oldPassword, newPassword) {
      if (!init() || !uid) throw new Error("Cloud nicht verbunden");
      const docRef = db.collection("users").doc(uid);
      const doc = await docRef.get();
      if (!doc.exists) throw new Error("Benutzerkonto nicht gefunden.");
      const data = doc.data() || {};
      const storedPw = String(data.password || "");
      const oldHash = await hashPassword(oldPassword);
      if (storedPw && storedPw !== oldHash && storedPw !== oldPassword) {
        return { ok: false, reason: "wrong_password" };
      }
      const newHash = await hashPassword(newPassword);
      await docRef.set({ password: newHash }, { merge: true });
      return { ok: true };
    },

    async setOffline(uid) {
      if (!db || !uid) return;
      try { await db.collection("users").doc(uid).update({ isOnline: false }); } catch (_) {}
    },

    async getAllUsersAdmin() {
      if (!init()) return [];
      try {
        const snap = await db.collection("users").get();
        return snap.docs
          .map(d => mapFirestoreUser(d.id, d.data()))
          .filter(Boolean)
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      } catch (_) {
        return [];
      }
    },

    normalizeAccountStatus(val) {
      return normalizeAccountStatus(val);
    },

    buildAccountStatusFields(status, updatedBy, nowMs) {
      return buildAccountStatusFields(status, updatedBy, nowMs);
    },

    // Einmalige, idempotente Migration aller bestehenden Dokumente in `users` auf `accountStatus`
    // Verändert KEINE anderen Felder (kein Löschen, kein Überschreiben von Vertrag, Passwort, Profil, Plänen)
    async migrateUsersAccountStatus(onProgress) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const snap = await db.collection("users").get();
      const docs = snap.docs || [];
      const total = docs.length;

      // Doppelte save_username & doppelte E-Mail-Adressen über alle Dokumente erkennen
      const usernameCounts = Object.create(null);
      const emailCounts = Object.create(null);
      docs.forEach(doc => {
        const d = doc.data() || {};
        const su = String(d.save_username || "").trim().toLowerCase();
        const em = String(d.email || "").trim().toLowerCase();
        if (su) usernameCounts[su] = (usernameCounts[su] || 0) + 1;
        if (em) emailCounts[em] = (emailCounts[em] || 0) + 1;
      });

      let checked = 0;
      let migrated = 0;
      let members = 0;
      let prospects = 0;
      let guests = 0;
      const conflictUsers = [];
      const pendingWrites = [];
      const nowMs = Date.now();

      for (const doc of docs) {
        const d = doc.data() || {};
        const uid = d.uid || doc.id;
        checked++;

        const existingValid = normalizeAccountStatus(d.accountStatus);
        if (existingValid) {
          // Idempotent: Dokumente mit gültigem accountStatus werden NICHT angefasst!
          if (d.accountStatusConflict) {
            conflictUsers.push({
              docId: doc.id,
              uid: uid,
              view_username: d.view_username || d.profileName || d.save_username || "Nutzer",
              save_username: d.save_username || "",
              accountStatus: existingValid,
              reason: String(d.accountStatusConflictReason || "Konflikt noch nicht bestätigt")
            });
          }
          continue;
        }

        // Alte Marker einmalig auswerten (exakte Reihenfolge laut Spezifikation 1.2)
        const hasGuestMarker = !!d.isGuest || String(uid).startsWith("T-Uid");
        const rawTier = String(d.membershipTier || d.contract || d.tariff || d.membershipName || "").trim();
        const tierLow = rawTier.toLowerCase();
        const hasActiveTier = rawTier.length > 0 &&
          tierLow !== "vorname" &&
          !tierLow.includes("kein vertrag") &&
          !tierLow.includes("gastzugang");
        const hasMemberMarker =
          !!d.isMember ||
          String(uid).startsWith("FS-UID") ||
          String(uid).startsWith("M-Uid") ||
          Number(d.contractAcceptedAt || 0) > 0 ||
          hasActiveTier ||
          d.userLabel === "First_Level User";

        // Mitglied-Belege (Vertrag/Tier/isMember) schlagen alte Gast-Marker:
        // Wer als Gast gestartet ist und später Mitglied wurde, darf nicht
        // als "guest" migriert werden (Konflikt wird unten trotzdem markiert).
        let determined = "prospect";
        if (hasMemberMarker) {
          determined = "member";
          members++;
        } else if (hasGuestMarker) {
          determined = "guest";
          guests++;
        } else {
          determined = "prospect";
          prospects++;
        }

        // Konflikte erkennen statt raten
        const reasons = [];
        if (hasGuestMarker && hasMemberMarker) {
          reasons.push("Gast-Marker und Mitglied-Marker gleichzeitig vorhanden");
        }
        const normUser = String(d.save_username || "").trim().toLowerCase();
        if (normUser && usernameCounts[normUser] > 1) {
          reasons.push(`Doppelter Nutzername (${normUser}) in mehreren Dokumenten`);
        }
        const normEmail = String(d.email || "").trim().toLowerCase();
        if (normEmail && emailCounts[normEmail] > 1) {
          reasons.push(`Doppelte E-Mail (${normEmail}) in mehreren Dokumenten`);
        }
        if (determined === "member" && !hasActiveTier) {
          reasons.push("Mitglied ohne aktiven Vertrag/Tarif");
        }
        if (determined === "prospect" && hasActiveTier) {
          reasons.push("Interessent mit aktivem Vertrag/Tarif");
        }

        const patch = buildAccountStatusFields(determined, "webtool_migration", nowMs);
        if (reasons.length > 0) {
          patch.accountStatusConflict = true;
          patch.accountStatusConflictReason = reasons.join(" · ");
          conflictUsers.push({
            docId: doc.id,
            uid: uid,
            view_username: d.view_username || d.profileName || d.save_username || "Nutzer",
            save_username: d.save_username || "",
            accountStatus: determined,
            reason: patch.accountStatusConflictReason
          });
        }

        pendingWrites.push({ ref: doc.ref, patch });
        migrated++;
      }

      // Batch-Writes (merge) in Blöcken zu je max. 400 Dokumenten
      const BATCH_LIMIT = 400;
      for (let i = 0; i < pendingWrites.length; i += BATCH_LIMIT) {
        const chunk = pendingWrites.slice(i, i + BATCH_LIMIT);
        const batch = db.batch();
        chunk.forEach(item => batch.set(item.ref, item.patch, { merge: true }));
        await batch.commit();
        if (typeof onProgress === "function") {
          onProgress({
            checked,
            total,
            written: Math.min(i + chunk.length, pendingWrites.length),
            migrated,
            members,
            prospects,
            guests,
            conflicts: conflictUsers.length
          });
        }
      }

      const summary = {
        checked,
        total,
        migrated,
        members,
        prospects,
        guests,
        conflicts: conflictUsers.length,
        conflictUsers
      };
      if (typeof onProgress === "function") onProgress(summary);
      return summary;
    },

    async resolveAccountStatusConflict(userOrUid, confirmedStatus) {
      if (!init() || !userOrUid) throw new Error(lastError || "Cloud nicht verfügbar");
      const isObj = typeof userOrUid === "object" && userOrUid !== null;
      let targetDocId = isObj ? String(userOrUid.docId || userOrUid.uid || "").trim() : String(userOrUid).trim();
      const uid = isObj ? String(userOrUid.uid || "").trim() : String(userOrUid).trim();
      if (!targetDocId) throw new Error("Ungültige Nutzer-ID");
      try {
        const direct = await db.collection("users").doc(targetDocId).get();
        if (!direct.exists && uid) {
          const q = await db.collection("users").where("uid", "==", uid).limit(1).get();
          if (!q.empty) targetDocId = q.docs[0].id;
        }
      } catch (_) {}

      const statusFields = buildAccountStatusFields(confirmedStatus, "webtool_admin", Date.now());
      const patch = Object.assign({
        accountStatusConflict: false,
        accountStatusConflictReason: "",
        updatedAt: Date.now()
      }, statusFields);
      await db.collection("users").doc(targetDocId).set(patch, { merge: true });
      const fresh = await db.collection("users").doc(targetDocId).get();
      return { ok: true, user: fresh.exists ? mapFirestoreUser(targetDocId, fresh.data()) : null };
    },

    async createCustomerUser(payload) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const p = payload || {};
      const rawLoginId = String(p.loginId || p.save_username || p.username || "").trim();
      const profileName = String(p.profileName || p.view_username || rawLoginId).trim();
      const rawPassword = String(p.password == null ? "" : p.password);
      if (!rawLoginId) return { ok: false, reason: "missing_username" };
      if (rawPassword.length < 4) return { ok: false, reason: "password_too_short" };

      const saveUsername = rawLoginId.replace(/\s+/g, "").toLowerCase();
      const dupSnap = await db.collection("users").where("save_username", "==", saveUsername).limit(1).get();
      if (!dupSnap.empty) return { ok: false, reason: "username_taken" };

      const now = Date.now();
      const statusType = normalizeAccountStatus(p.accountStatus || p.customerStatus) || "prospect";
      const uidPrefix = statusType === "member" ? "FS-UID-" : (statusType === "guest" ? "T-Uid-" : "I-Uid-");
      const uid = uidPrefix + now;
      const hashedPassword = (await hashPassword(rawPassword)).toLowerCase();
      const favStudio = String(p.favoriteStudio || p.studio || "Bergheim").trim() || "Bergheim";
      const tier = statusType === "member" ? String(p.membershipTier || p.contract || "FitnessKind Mitgliedschaft").trim() : "";
      const statusFields = buildAccountStatusFields(statusType, p.accountStatusUpdatedBy || "webtool_admin", now);

      const profile = Object.assign({
        uid,
        view_username: profileName || saveUsername,
        save_username: saveUsername,
        profileName: profileName || saveUsername,
        password: hashedPassword,
        firstName: String(p.firstName || "").trim(),
        lastName: String(p.lastName || "").trim(),
        birthDate: String(p.birthDate || "").trim(),
        gender: String(p.gender || "keine Angabe"),
        email: String(p.email || "").trim(),
        phoneMobile: String(p.phoneMobile || "").trim(),
        phoneLandline: String(p.phoneLandline || "").trim(),
        street: String(p.street || "").trim(),
        houseNumber: String(p.houseNumber || "").trim(),
        zipCode: String(p.zipCode || "").trim(),
        city: String(p.city || "").trim(),
        favoriteStudio: favStudio,
        studios: [favStudio],
        isAdmin: false,
        isBlocked: !!p.isBlocked,
        userCategory: "kunde",
        accountStatusConflict: false,
        accountStatusConflictReason: "",
        membershipTier: tier,
        contract: tier || (statusType === "guest" ? "Gastzugang" : "Kein Vertrag (Interessent)"),
        membershipPrice: Number(p.membershipPrice || 0),
        contractDurationMonths: Number(p.contractDurationMonths || 0) || null,
        openPayments: Number(p.openPayments || 0),
        adminNotes: String(p.adminNotes || "").trim(),
        contractAcceptedAt: statusType === "member" ? now : 0,
        createdAt: now,
        account_since_date: now,
        profilePicUrl: "default",
        isDiscoverable: true,
        showStatus: true,
        isOnline: false
      }, statusFields);

      await db.collection("users").doc(uid).set(profile);
      return { ok: true, user: mapFirestoreUser(uid, profile) };
    },

    async updateCustomerUserAdmin(userOrUid, payload) {
      if (!init() || !userOrUid) throw new Error(lastError || "Cloud nicht verfügbar");
      const p = payload || {};
      const isObj = typeof userOrUid === "object" && userOrUid !== null;
      let targetDocId = isObj ? String(userOrUid.docId || userOrUid.uid || "").trim() : String(userOrUid).trim();
      const uid = isObj ? String(userOrUid.uid || "").trim() : String(userOrUid).trim();
      if (!targetDocId) throw new Error("Ungültige Nutzer-ID");

      try {
        const direct = await db.collection("users").doc(targetDocId).get();
        if (!direct.exists && uid) {
          const q = await db.collection("users").where("uid", "==", uid).limit(1).get();
          if (!q.empty) targetDocId = q.docs[0].id;
        }
      } catch (_) {}

      const now = Date.now();
      const updates = { updatedAt: now };
      const rawLoginId = p.loginId !== undefined ? p.loginId : (p.save_username !== undefined ? p.save_username : p.username);
      if (rawLoginId !== undefined) {
        const su = String(rawLoginId || "").trim().replace(/\s+/g, "").toLowerCase();
        if (su) {
          const dupSnap = await db.collection("users").where("save_username", "==", su).limit(5).get();
          if (dupSnap.docs.some(d => d.id !== targetDocId)) {
            return { ok: false, reason: "username_taken" };
          }
          updates.save_username = su;
        }
      }
      const rawProfile = p.profileName !== undefined ? p.profileName : p.view_username;
      if (rawProfile !== undefined) {
        const pn = String(rawProfile || "").trim() || updates.save_username || "";
        if (pn) {
          updates.profileName = pn;
          updates.view_username = pn;
        }
      }
      ["firstName", "lastName", "birthDate", "gender", "email", "phoneMobile", "phoneLandline", "street", "houseNumber", "zipCode", "city", "adminNotes"].forEach(k => {
        if (p[k] !== undefined) updates[k] = String(p[k] || "").trim();
      });
      if (p.favoriteStudio !== undefined) {
        const fs = String(p.favoriteStudio || "").trim();
        updates.favoriteStudio = fs;
        if (fs) updates.studios = [fs];
      }
      const rawStatus = p.accountStatus !== undefined ? p.accountStatus : p.customerStatus;
      if (rawStatus !== undefined) {
        const st = normalizeAccountStatus(rawStatus) || "prospect";
        Object.assign(updates, buildAccountStatusFields(st, p.accountStatusUpdatedBy || "webtool_admin", now));
        updates.accountStatusConflict = false;
        updates.accountStatusConflictReason = "";
        if (st === "member" && !Number(p.contractAcceptedAt || 0)) {
          updates.contractAcceptedAt = now;
        }
      }
      if (p.membershipTier !== undefined) {
        const t = String(p.membershipTier || "").trim();
        updates.membershipTier = t;
        const stEff = updates.accountStatus || (isObj ? userOrUid.accountStatus : "prospect");
        updates.contract = t || (stEff === "member" ? "Mitgliedschaft aktiv" : (stEff === "guest" ? "Gastzugang" : "Kein Vertrag (Interessent)"));
      }
      if (p.membershipPrice !== undefined) updates.membershipPrice = Number(p.membershipPrice || 0);
      if (p.contractDurationMonths !== undefined) updates.contractDurationMonths = Number(p.contractDurationMonths || 0) || null;
      if (p.openPayments !== undefined) updates.openPayments = Number(p.openPayments || 0);
      if (p.isBlocked !== undefined) updates.isBlocked = !!p.isBlocked;
      if (p.newPassword && String(p.newPassword).length >= 4) {
        updates.password = (await hashPassword(String(p.newPassword))).toLowerCase();
      }

      await db.collection("users").doc(targetDocId).set(updates, { merge: true });
      const fresh = await db.collection("users").doc(targetDocId).get();
      return { ok: true, user: fresh.exists ? mapFirestoreUser(targetDocId, fresh.data()) : null };
    },

    async deleteUserAccount(uidOrUser) {
      if (!init() || !uidOrUser) return false;
      const isObj = typeof uidOrUser === "object" && uidOrUser !== null;
      let targetDocId = isObj ? String(uidOrUser.docId || uidOrUser.uid || "").trim() : String(uidOrUser).trim();
      const uid = isObj ? String(uidOrUser.uid || targetDocId).trim() : String(uidOrUser).trim();
      if (!targetDocId) return false;
      try {
        const direct = await db.collection("users").doc(targetDocId).get();
        if (!direct.exists && uid) {
          const q = await db.collection("users").where("uid", "==", uid).limit(1).get();
          if (!q.empty) targetDocId = q.docs[0].id;
        }
      } catch (_) {}
      const fsSnap = await db.collection("friendships").where("uids", "array-contains", uid).get();
      const batch = db.batch();
      fsSnap.forEach(d => batch.delete(d.ref));
      batch.delete(db.collection("users").doc(targetDocId));
      await batch.commit();
      return true;
    },

    // ---- TRAINING: TRAININGSPLÄNE ----
    subscribeTrainingPlans(userOrGetter, onUpdate) {
      if (!init()) return () => {};
      const getUser = typeof userOrGetter === "function" ? userOrGetter : () => userOrGetter;
      let globalRaw = [];
      let userRaw = [];

      const emit = () => {
        const u = getUser();
        const merged = new Map();
        globalRaw.forEach(item => {
          const p = mapTrainingPlan(item.docId, item.data, u);
          merged.set(p.id, p);
        });
        userRaw.forEach(item => {
          const p = mapTrainingPlan(item.docId, item.data, u);
          p.isMine = true;
          merged.set(p.id, p);
        });
        onUpdate(Array.from(merged.values()));
      };

      const u1 = db.collection("training_plans").onSnapshot(
        snap => {
          globalRaw = [];
          snap.forEach(doc => globalRaw.push({ docId: doc.id, data: doc.data() || {} }));
          emit();
        },
        err => console.warn("training_plans listener:", err)
      );
      trackUnsub(u1);

      let u2 = () => {};
      const initialUser = getUser();
      const userDocId = initialUser && !initialUser.isGuest ? (initialUser.docId || initialUser.uid) : "";
      if (userDocId) {
        u2 = db.collection("users").doc(String(userDocId)).collection("training_plans").onSnapshot(
          snap => {
            userRaw = [];
            snap.forEach(doc => userRaw.push({ docId: doc.id, data: doc.data() || {} }));
            emit();
          },
          () => {}
        );
        trackUnsub(u2);
      }

      return () => { u1(); u2(); };
    },

    async fetchTrainingPlans(currentUser) {
      if (!init()) return [];
      const merged = new Map();
      const snap = await db.collection("training_plans").get();
      snap.forEach(doc => {
        const p = mapTrainingPlan(doc.id, doc.data() || {}, currentUser);
        merged.set(p.id, p);
      });
      const userDocId = currentUser && !currentUser.isGuest ? (currentUser.docId || currentUser.uid) : "";
      if (userDocId) {
        try {
          const uSnap = await db.collection("users").doc(String(userDocId)).collection("training_plans").get();
          uSnap.forEach(doc => {
            const p = mapTrainingPlan(doc.id, doc.data() || {}, currentUser);
            p.isMine = true;
            merged.set(p.id, p);
          });
        } catch (_) {}
      }
      return Array.from(merged.values());
    },

    async fetchCloudExercises(studioName) {
      if (!init()) return [];
      const out = [];
      const readSnap = snap => {
        snap.forEach(doc => {
          const d = doc.data() || {};
          const cat = String(d.category || "Geräte").trim();
          const musc = String(d.name || "").trim();
          const exArr = Array.isArray(d.exercises)
            ? d.exercises
            : String(d.exercises || "").split(",");
          exArr.map(s => String(s || "").trim()).filter(Boolean).forEach(exName => {
            out.push({ name: exName, muskelgruppe: musc, category: cat });
          });
        });
      };
      try {
        if (studioName) {
          const sSnap = await db.collection("studios").doc(String(studioName)).collection("muscles").get();
          readSnap(sSnap);
        }
      } catch (_) {}
      try {
        const gSnap = await db.collection("muscles").get();
        readSnap(gSnap);
      } catch (_) {}
      return out;
    },

    async saveTrainingPlan(plan, currentUser) {
      if (!init()) throw new Error("Cloud nicht verbunden");
      const id = String(plan.id || Date.now());
      const docKey = String(plan.docId || id);
      const exercisesJson = plan.exercisesJson && !Array.isArray(plan.exercises)
        ? String(plan.exercisesJson)
        : serializeExercisesJson(plan.exercises);
      const todayDe = new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
      const docData = {
        id: id,
        name: plan.name,
        category: plan.group || "Benutzerdefiniert",
        location: plan.location || "",
        description: plan.description !== undefined ? String(plan.description) : ("Erstellt von " + (currentUser ? currentUser.view_username : "Mitglied")),
        exercisesJson: exercisesJson,
        musclesJson: plan.musclesJson || plan.group || "Ganzkörper",
        weekdaysJson: plan.weekdaysJson || "[]",
        creatorName: plan.creatorName || (currentUser ? currentUser.view_username : "Mitglied"),
        creatorUid: plan.creatorUid !== undefined ? plan.creatorUid : (currentUser ? currentUser.uid : ""),
        publishDate: plan.publishDate || todayDe,
        warmupMinutes: plan.warmupMinutes !== undefined ? Number(plan.warmupMinutes) : 5,
        cooldownMinutes: plan.cooldownMinutes !== undefined ? Number(plan.cooldownMinutes) : 5,
        restBasicSeconds: plan.restBasicSeconds !== undefined ? Number(plan.restBasicSeconds) : 120,
        restIsoSeconds: plan.restIsoSeconds !== undefined ? Number(plan.restIsoSeconds) : 60,
        lastUpdated: global.firebase.firestore.FieldValue.serverTimestamp()
      };
      const isPublic = plan.isPublic !== false;
      const userRef = (currentUser && currentUser.uid && !currentUser.isGuest)
        ? await resolveUserDocRef(currentUser)
        : null;

      if (isPublic || !userRef) {
        await db.collection("training_plans").doc(docKey).set(docData, { merge: true });
      } else {
        await userRef.collection("training_plans").doc(docKey).set(docData, { merge: true });
      }

      if (userRef) {
        try {
          const updates = {
            savedTrainingPlans: global.firebase.firestore.FieldValue.arrayUnion(id),
            subscribedTrainingPlans: global.firebase.firestore.FieldValue.arrayUnion(id)
          };
          if (!plan.creatorUid || plan.creatorUid === currentUser.uid || plan.isMine) {
            updates.ownTrainingPlans = global.firebase.firestore.FieldValue.arrayUnion(id);
          }
          await userRef.set(updates, { merge: true });
        } catch (_) {}
      }
      const mapped = mapTrainingPlan(docKey, docData, currentUser);
      mapped.isSaved = true;
      return mapped;
    },

    async toggleSavePlan(userOrUid, planId, currentlySaved, extraPlanDocId) {
      if (!init() || !userOrUid) throw new Error("Cloud nicht verbunden");
      const userRef = await resolveUserDocRef(userOrUid);
      if (!userRef) throw new Error("Benutzerprofil in Cloud nicht gefunden");
      const idStr = String(planId);
      const FV = global.firebase.firestore.FieldValue;
      if (currentlySaved) {
        const toRemove = [idStr];
        if (extraPlanDocId && String(extraPlanDocId) !== idStr) toRemove.push(String(extraPlanDocId));
        if (/^\d+$/.test(idStr)) toRemove.push(Number(idStr));
        const remOp = FV.arrayRemove.apply(FV, toRemove);
        await userRef.set({
          savedTrainingPlans: remOp,
          subscribedTrainingPlans: remOp
        }, { merge: true });
        return { ok: true, subscribed: false };
      } else {
        const addOp = FV.arrayUnion(idStr);
        await userRef.set({
          savedTrainingPlans: addOp,
          subscribedTrainingPlans: addOp
        }, { merge: true });
        return { ok: true, subscribed: true };
      }
    },

    async deleteTrainingPlan(userOrUid, planId, extraPlanDocId) {
      if (!init()) return;
      const id = String(planId);
      const docKey = String(extraPlanDocId || planId);
      await db.collection("training_plans").doc(docKey).delete();
      if (userOrUid) {
        try {
          const userRef = await resolveUserDocRef(userOrUid);
          if (userRef) {
            const toRemove = [id];
            if (docKey !== id) toRemove.push(docKey);
            if (/^\d+$/.test(id)) toRemove.push(Number(id));
            const remOp = global.firebase.firestore.FieldValue.arrayRemove.apply(global.firebase.firestore.FieldValue, toRemove);
            await userRef.set({
              ownTrainingPlans: remOp,
              savedTrainingPlans: remOp,
              subscribedTrainingPlans: remOp
            }, { merge: true });
          }
        } catch (_) {}
      }
    },

    // ---- TRAINING: WORKOUT-HISTORIE ----
    subscribeWorkoutLogs(uid, onUpdate) {
      if (!init() || !uid) return () => {};
      const unsub = db.collection("users").doc(uid).collection("workout_logs")
        .orderBy("timestamp", "desc")
        .limit(50)
        .onSnapshot(
          snap => {
            const list = [];
            snap.forEach(doc => {
              const d = doc.data();
              list.push({
                id: doc.id,
                date: d.date || formatDateTime(d.timestamp),
                timestamp: d.timestamp || 0,
                plan: d.planName || d.plan || "Training",
                duration: Number(d.durationMinutes || d.duration || 0),
                exercises: Number(d.exercisesCompleted || d.exercises || 0),
                volume: Number(d.totalVolume || d.volume || 0),
                exercisesCompletedJson: d.exercisesCompletedJson || ""
              });
            });
            onUpdate(list);
          },
          () => {}
        );
      return trackUnsub(unsub);
    },

    async saveWorkoutLog(uid, log) {
      if (!init() || !uid) return;
      const payload = {
        planId: String(log.planId || ""),
        planName: log.plan || "Training",
        date: log.date,
        timestamp: Date.now(),
        durationMinutes: Number(log.duration || 0),
        exercisesCompleted: Number(log.exercises || 0),
        totalVolume: Number(log.volume || 0),
        exercisesCompletedJson: String(log.exercisesCompletedJson || "")
      };
      await db.collection("users").doc(uid).collection("workout_logs").add(payload);
    },

    // ---- TRAINING & HOME: CHECK-INS (exakt wie ProfileActivity.kt:660) ----
    subscribeCheckIns(uid, onUpdate) {
      if (!init() || !uid) return () => {};
      const unsub = db.collection("users").doc(uid).collection("check_ins")
        .orderBy("timestampIn", "desc")
        .limit(50)
        .onSnapshot(
          snap => {
            const list = [];
            snap.forEach(doc => {
              const d = doc.data();
              const tIn = d.timestampIn || 0;
              const tOut = d.timestampOut || null;
              let duration = "Aktiv";
              if (tOut && tIn) {
                const mins = Math.max(1, Math.round((tOut - tIn) / 60000));
                duration = mins >= 60 ? (Math.floor(mins / 60) + "h " + (mins % 60) + "m") : (mins + " Min.");
              }
              list.push({
                id: doc.id,
                studio: d.studioName || "FitnessKing",
                date: formatDateTime(tIn),
                timestampIn: tIn,
                timestampOut: tOut,
                duration: duration
              });
            });
            onUpdate(list);
          },
          () => {}
        );
      return trackUnsub(unsub);
    },

    async checkIn(uid, studioName) {
      if (!init() || !uid) return null;
      const nowMs = Date.now();
      const ref = await db.collection("users").doc(uid).collection("check_ins").add({
        studioName: studioName,
        timestampIn: nowMs,
        timestampOut: null
      });
      try {
        await db.collection("users").doc(uid).set({
          currentStudio: studioName,
          lastCheckIn: nowMs,
          lastGymVisit: nowMs,
          checkInsTotal: global.firebase.firestore.FieldValue.increment(1)
        }, { merge: true });
      } catch (_) {}
      return ref.id;
    },

    async checkOut(uid, activeCheckInId) {
      if (!init() || !uid) return;
      const nowMs = Date.now();
      if (activeCheckInId) {
        try {
          await db.collection("users").doc(uid).collection("check_ins").doc(activeCheckInId).update({
            timestampOut: nowMs
          });
        } catch (_) {}
      }
      try {
        await db.collection("users").doc(uid).set({
          currentStudio: "",
          lastCheckOut: nowMs,
          checkOutsTotal: global.firebase.firestore.FieldValue.increment(1)
        }, { merge: true });
      } catch (_) {}
    },

    // ---- TRAINING: WETTKÄMPFE, KURSE & STUDIOS ----
    subscribeChallenges(myUid, onUpdate) {
      if (!init()) return () => {};
      const unsub = db.collection("challenges").onSnapshot(
        snap => {
          const list = [];
          snap.forEach(doc => {
            const d = doc.data() || {};
            const uids = Array.isArray(d.participantUids) ? d.participantUids : [];
            list.push({
              id: doc.id,
              title: d.title || d.name || "Wettkampf",
              description: d.description || d.info || "",
              category: d.category || "Wettkampf",
              date: d.date || "01.10.2024",
              duration: d.duration || "",
              difficulty: d.difficulty || "",
              bannerColor: d.bannerColor || "#FF4444",
              bannerImageUrl: d.bannerImageUrl || "",
              studio: d.studio || d.studioName || "Alle Studios",
              info: d.info || d.description || "",
              participants: typeof d.participants === "number" ? d.participants : uids.length,
              joined: !!(myUid && uids.includes(myUid)),
              isCloud: true
            });
          });
          onUpdate(list);
        },
        () => {}
      );
      return trackUnsub(unsub);
    },

    async createChallenge(item, myUid) {
      if (!init()) throw new Error("Cloud nicht verbunden");
      const id = String(item.id || ("ch_" + Date.now()));
      const payload = {
        id: id,
        title: item.title,
        description: item.description || "",
        category: item.category || "Wettkampf",
        date: item.date || "",
        duration: item.duration || "",
        difficulty: item.difficulty || "Mittel",
        bannerColor: item.bannerColor || "#FF4444",
        bannerImageUrl: item.bannerImageUrl || "",
        studio: item.studio || "Alle Studios",
        participantUids: myUid ? [myUid] : [],
        participants: myUid ? 1 : 0,
        createdAt: Date.now()
      };
      await db.collection("challenges").doc(id).set(payload, { merge: true });
      return Object.assign({}, payload, { joined: !!myUid, isCloud: true });
    },

    async toggleChallengeJoin(challengeId, myUid, currentlyJoined) {
      if (!init() || !myUid) return;
      const FV = global.firebase.firestore.FieldValue;
      await db.collection("challenges").doc(String(challengeId)).set({
        participantUids: currentlyJoined ? FV.arrayRemove(myUid) : FV.arrayUnion(myUid),
        participants: FV.increment(currentlyJoined ? -1 : 1)
      }, { merge: true });
    },

    subscribeCourses(myUid, onUpdate) {
      if (!init()) return () => {};
      const unsub = db.collection("courses").onSnapshot(
        snap => {
          const list = [];
          snap.forEach(doc => {
            const d = doc.data() || {};
            const uids = Array.isArray(d.participantUids) ? d.participantUids : [];
            const maxP = Number(d.maxParticipants || 20);
            const curP = typeof d.participants === "number" ? d.participants : uids.length;
            const free = Math.max(0, maxP - curP);
            list.push({
              id: doc.id,
              title: d.title || d.name || "Kurs",
              instructor: d.instructor || d.trainer || "Coach",
              trainer: d.instructor || d.trainer || "Coach",
              date: d.date || "01.10.2024",
              time: d.time || d.schedule || "",
              duration: d.duration || "60 Min",
              description: d.description || "",
              bannerColor: d.bannerColor || "#4444FF",
              bannerImageUrl: d.bannerImageUrl || "",
              studio: d.studio || d.studioName || "FitnessKing",
              participants: curP,
              maxParticipants: maxP,
              spots: free > 0 ? (free + " Plätze frei") : "Ausgebucht",
              joined: !!(myUid && uids.includes(myUid)),
              isCloud: true
            });
          });
          onUpdate(list);
        },
        () => {}
      );
      return trackUnsub(unsub);
    },

    async createCourse(item, myUid) {
      if (!init()) throw new Error("Cloud nicht verbunden");
      const id = String(item.id || ("co_" + Date.now()));
      const payload = {
        id: id,
        title: item.title,
        instructor: item.instructor || item.trainer || "Coach",
        date: item.date || "",
        time: item.time || "",
        duration: item.duration || "60 Min",
        description: item.description || "",
        bannerColor: item.bannerColor || "#4444FF",
        bannerImageUrl: item.bannerImageUrl || "",
        studio: item.studio || "FitnessKing",
        participantUids: myUid ? [myUid] : [],
        participants: myUid ? 1 : 0,
        maxParticipants: Number(item.maxParticipants || 20),
        createdAt: Date.now()
      };
      await db.collection("courses").doc(id).set(payload, { merge: true });
      return Object.assign({}, payload, { trainer: payload.instructor, joined: !!myUid, isCloud: true });
    },

    async toggleCourseJoin(courseId, myUid, currentlyJoined) {
      if (!init() || !myUid) return;
      const FV = global.firebase.firestore.FieldValue;
      await db.collection("courses").doc(String(courseId)).set({
        participantUids: currentlyJoined ? FV.arrayRemove(myUid) : FV.arrayUnion(myUid),
        participants: FV.increment(currentlyJoined ? -1 : 1)
      }, { merge: true });
    },

    subscribeStudios(onUpdate) {
      if (!init()) return () => {};
      const unsub = db.collection("studios").onSnapshot(
        snap => {
          const map = {};
          snap.forEach(doc => {
            const d = doc.data();
            const name = d.name || doc.id;
            map[name.toLowerCase()] = {
              name: name,
              address: d.address || "",
              phone: d.phone || "",
              occupancy: d.occupancy || d.status || ""
            };
          });
          onUpdate(map);
        },
        () => {}
      );
      return trackUnsub(unsub);
    },

    // ---- COMMUNITY: NUTZERSUCHE (exakt wie UserSearchManager.kt) ----
    async searchUsers(query, myUid) {
      if (!init()) throw new Error("Cloud nicht verbunden");
      const trimmed = (query || "").trim().replace(/^@/, "");
      const lower = trimmed.toLowerCase();
      const normalizedLower = lower.replace(/\s+/g, "");

      const docs = [];
      if (!trimmed) {
        const snap = await db.collection("users").limit(30).get();
        snap.forEach(d => docs.push(d));
      } else {
        const queries = [
          db.collection("users")
            .where("save_username", ">=", normalizedLower)
            .where("save_username", "<=", normalizedLower + "\uf8ff")
            .limit(30)
            .get(),
          db.collection("users")
            .where("view_username", ">=", trimmed)
            .where("view_username", "<=", trimmed + "\uf8ff")
            .limit(30)
            .get()
        ];
        if (trimmed !== lower) {
          queries.push(
            db.collection("users")
              .where("save_username", ">=", trimmed)
              .where("save_username", "<=", trimmed + "\uf8ff")
              .limit(30)
              .get()
          );
        }
        const snaps = await Promise.all(queries);
        snaps.forEach(s => s.forEach(d => docs.push(d)));
      }

      const seen = new Set();
      const users = [];
      docs.forEach(d => {
        const u = mapFirestoreUser(d.id, d.data());
        if (!u || seen.has(u.uid)) return;
        seen.add(u.uid);
        if (u.uid === myUid) return;
        if (u.save_username === "fitnessking") return;
        if (u.isDiscoverable === false) return;
        if (!u.save_username || !u.view_username) return;
        if (trimmed) {
          const matches =
            u.save_username.includes(normalizedLower) ||
            u.view_username.toLowerCase().includes(lower) ||
            (u.favStudio || "").toLowerCase().includes(lower);
          if (!matches) return;
        }
        users.push(u);
      });

      users.sort((a, b) => a.save_username.localeCompare(b.save_username));
      return users;
    },

    // ---- COMMUNITY: FREUNDE & ANFRAGEN (exakt wie MenuHelper.kt & FriendSearchHelper.kt) ----
    // Kundenservice: EIN Service-Profil, jeder Nutzer automatisch befreundet
    async ensureKundenserviceFriendship(uid) {
      if (!init() || !uid || uid === "kundenservice") return;
      // Mitarbeiter brauchen keinen Kundenservice: WT-Konten und Staff-Rollen auslassen
      if (String(uid).startsWith("WT-")) return;
      try {
        const me = await db.collection("users").doc(uid).get();
        const md = me.exists ? (me.data() || {}) : {};
        if (md.isWebToolAdmin || md.isStaff || md.role === "staff" || md.role === "studio_admin") return;
        const ksRef = db.collection("users").doc("kundenservice");
        const ksSnap = await ksRef.get();
        if (!ksSnap.exists) await ksRef.set({
          uid: "kundenservice",
          view_username: "Kundenservice",
          profileName: "Kundenservice",
          save_username: "kundenservice",
          firstName: "Kundenservice",
          lastName: "",
          accountStatus: "member",
          isMember: true,
          isGuest: false,
          isServiceAccount: true,
          profilePicUrl: "default",
          bio: "Dein Kundenservice. Schreib uns, wir helfen dir.",
          email: "",
          isOnline: true,
          showStatus: true,
          isDiscoverable: false,
          isAdmin: false,
          accountStatusConflict: false,
          accountStatusConflictReason: "",
          favoriteStudio: "Bergheim",
          currentStudio: "",
          studios: ["Bergheim"],
          membershipTier: "",
          ownTrainingPlans: [],
          savedTrainingPlans: [],
          subscribedTrainingPlans: [],
          friendCount: 0,
          friendRequestsReceivedCount: 0,
          friendRequestsPendingCount: 0,
          friendRequestsRejectedCount: 0,
          checkInsTotal: 0,
          checkOutsTotal: 0,
          createdAt: Date.now(),
          account_since_date: Date.now(),
          contractAcceptedAt: 0,
          favStudio: "FitnessKing"
        }, { merge: true });
        const docId = [uid, "kundenservice"].sort().join("_");
        await db.collection("friendships").doc(docId).set({
          uids: [uid, "kundenservice"],
          status: "accepted",
          fromUid: "kundenservice",
          toUid: uid,
          timestamp: Date.now(),
          isKundenservice: true
        }, { merge: true });
        const chatId = [uid, "kundenservice"].sort().join("_");
        const chatRef = db.collection("direct_chats").doc(chatId);
        const chatSnap = await chatRef.get();
        if (!chatSnap.exists) {
          const ksPic = (ksSnap.exists && ksSnap.data() && ksSnap.data().profilePicUrl) ? String(ksSnap.data().profilePicUrl) : "default";
          await chatRef.set({
            uids: [uid, "kundenservice"],
            users: [uid, "kundenservice"],
            userNames: { kundenservice: "Kundenservice" },
            userAvatars: { kundenservice: ksPic },
            lastMessageText: "Schreib uns, wir helfen dir.",
            lastMessageTimestamp: Date.now(),
            isKundenservice: true,
            createdAt: Date.now()
          });
        }
      } catch (err) {
        console.warn("ensureKundenserviceFriendship:", err);
      }
    },

    normalizeTicketStatus(raw) {
      const s = String(raw || "").trim().toLowerCase();
      if (s === "offen" || s === "open" || s === "neu" || s === "new") return "offen";
      if (s === "bearbeitung" || s === "in_bearbeitung" || s === "in_progress" || s === "progress") return "bearbeitung";
      if (s === "beantwortet" || s === "answered" || s === "replied") return "beantwortet";
      if (s === "erledigt" || s === "geschlossen" || s === "closed" || s === "abgeschlossen" || s === "done") return "erledigt";
      return "offen";
    },

    mapSupportTicketDoc(doc) {
      const d = doc.data ? (doc.data() || {}) : (doc || {});
      const id = doc.id || d.ticketId || "";
      const uid = String(d.customerUid || d.uid || "");
      const chatId = d.chatId || (uid ? [uid, "kundenservice"].sort().join("_") : "");
      return {
        ticketId: id,
        ticketNumber: String(d.ticketNumber || ("TK-" + String(id).slice(-6).toUpperCase())),
        chatId,
        uid,
        userName: String(d.customerName || d.customerUsername || uid || "Kunde"),
        userUsername: String(d.customerUsername || ""),
        userAvatar: String(d.customerAvatar || "default"),
        status: this.normalizeTicketStatus(d.status),
        assignedTo: String(d.assignedTo || ""),
        subject: String(d.subject || d.lastMessageText || ""),
        lastMessageText: String(d.lastMessageText || ""),
        lastMessageSender: String(d.lastMessageSender || ""),
        lastMessageSenderUid: String(d.lastMessageSenderUid || ""),
        lastMessageTimestamp: Number(d.lastMessageTimestamp || d.updatedAt || d.createdAt || 0),
        createdAt: Number(d.createdAt || 0),
        updatedAt: Number(d.updatedAt || d.lastMessageTimestamp || d.createdAt || 0),
        closedAt: Number(d.closedAt || 0),
        closedBy: String(d.closedBy || ""),
        messageCount: Number(d.messageCount || 0),
        unreadByAdmin: Number(d.unreadByAdmin || 0),
        unreadByCustomer: Number(d.unreadByCustomer || 0),
        channel: String(d.channel || "app_chat"),
        isTicket: true
      };
    },

    subscribeKundenserviceTickets(onUpdate) {
      if (!init()) return () => {};
      let ticketRows = [];
      let legacyRows = [];
      const emit = () => {
        const uidsWithTickets = new Set(ticketRows.map(t => t.uid).filter(Boolean));
        const merged = ticketRows.concat(legacyRows.filter(l => l.uid && !uidsWithTickets.has(l.uid)));
        merged.sort((a, b) => (b.lastMessageTimestamp || b.updatedAt || 0) - (a.lastMessageTimestamp || a.updatedAt || 0));
        if (typeof onUpdate === "function") onUpdate(merged);
      };

      // Einmalig Legacy-Chats (vor Ticket-System) laden, falls ein Kunde noch kein Ticket hat
      db.collection("direct_chats").where("uids", "array-contains", "kundenservice").get()
        .then(snap => {
          const out = [];
          snap.forEach(doc => {
            const d = doc.data() || {};
            const uid = (Array.isArray(d.uids) ? d.uids : []).find(u => u !== "kundenservice") || "";
            if (!uid) return;
            const lastText = String(d.lastMessageText || "");
            if (!lastText || lastText === "Schreib uns, wir helfen dir.") return;
            out.push({
              ticketId: "",
              ticketNumber: "Legacy-Chat",
              chatId: doc.id,
              uid,
              userName: (d.userNames && d.userNames[uid]) || uid,
              userAvatar: (d.userAvatars && d.userAvatars[uid]) || "default",
              status: "offen",
              assignedTo: "",
              subject: lastText,
              lastMessageText: lastText,
              lastMessageTimestamp: Number(d.lastMessageTimestamp || 0),
              createdAt: Number(d.createdAt || d.lastMessageTimestamp || 0),
              updatedAt: Number(d.lastMessageTimestamp || 0),
              unreadByAdmin: Number(d["unreadCount_kundenservice"] || 0),
              isTicket: false
            });
          });
          legacyRows = out;
          emit();
        })
        .catch(() => {});

      const unsub = db.collection("support_tickets").onSnapshot(
        snap => {
          const rows = [];
          snap.forEach(doc => rows.push(this.mapSupportTicketDoc(doc)));
          ticketRows = rows;
          emit();
        },
        err => console.warn("subscribeKundenserviceTickets:", err)
      );
      return () => { try { unsub(); } catch (_) {} };
    },

    subscribeSupportTicketMessages(ticketId, onUpdate) {
      if (!init() || !ticketId) return () => {};
      return db.collection("support_tickets").doc(String(ticketId)).collection("messages")
        .orderBy("timestamp", "asc")
        .onSnapshot(snap => {
          const msgs = [];
          snap.forEach(doc => {
            const d = doc.data() || {};
            const isSystem = !!d.isSystemMessage || d.senderUid === "system";
            const mine = !isSystem && (d.senderUid === "kundenservice" || d.sender === "Kundenservice");
            msgs.push({
              id: doc.id,
              sourceCol: "ticket",
              ticketId: String(ticketId),
              isSystemMessage: isSystem,
              from: isSystem ? "system" : (mine ? "me" : "other"),
              sender: d.sender || "",
              staffName: d.staffName || "",
              text: d.text || d.message || d.content || "",
              mediaUrls: Array.isArray(d.mediaUrls) ? d.mediaUrls.filter(Boolean) : [],
              audioUrl: d.audioUrl || "",
              audioDurationMs: Number(d.audioDurationMs || 0),
              reactions: d.reactions && typeof d.reactions === "object" ? d.reactions : {},
              mediaOverlayJson: d.mediaOverlayJson || "",
              mediaMime: d.mediaMime || "",
              isHd: !!d.isHd,
              replyToId: d.replyToId || "",
              replyToSender: d.replyToSender || "",
              replyToText: d.replyToText || "",
              isStarred: !!d.isStarred,
              starredBy: Array.isArray(d.starredBy) ? d.starredBy : [],
              status: typeof d.status === "number" ? d.status : 1,
              time: formatTimeShort(d.timestamp),
              timestamp: Number(d.timestamp || 0)
            });
          });
          if (typeof onUpdate === "function") onUpdate(msgs);
        }, err => console.warn("subscribeSupportTicketMessages:", err));
    },

    async markSupportTicketRead(ticketId, chatId) {
      if (!init()) return;
      try {
        if (ticketId) {
          await db.collection("support_tickets").doc(String(ticketId)).set({ unreadByAdmin: 0 }, { merge: true });
        }
        if (chatId && !String(chatId).startsWith("service_")) {
          await db.collection("direct_chats").doc(String(chatId)).set({
            ["readBy_kundenservice"]: true,
            ["unreadCount_kundenservice"]: 0
          }, { merge: true });
        }
      } catch (err) {
        console.warn("markSupportTicketRead:", err);
      }
    },

    async updateSupportTicketStatus(ticketId, newStatus, extra) {
      if (!init() || !ticketId) throw new Error("Ticket-ID fehlt");
      const opts = extra && typeof extra === "object" ? extra : {};
      const norm = this.normalizeTicketStatus(newStatus);
      const nowMs = Date.now();
      const actor = String(opts.actorName || "Kundenservice");
      const ticketNumber = String(opts.ticketNumber || "");
      const chatId = String(opts.chatId || "");

      const updates = {
        status: norm,
        updatedAt: nowMs
      };
      if (opts.assignedTo !== undefined) updates.assignedTo = String(opts.assignedTo || "");
      if (norm === "erledigt") {
        updates.closedAt = nowMs;
        updates.closedBy = actor;
        updates.unreadByAdmin = 0;
        updates.unreadByCustomer = 0;
        updates.lastMessageText = "🔒 Ticket geschlossen";
        updates.lastMessageSender = "Ticket-System";
        updates.lastMessageSenderUid = "system";
        updates.lastMessageTimestamp = nowMs;
      } else {
        updates.closedAt = 0;
        updates.closedBy = "";
      }

      await db.collection("support_tickets").doc(String(ticketId)).set(updates, { merge: true });

      if (opts.addSystemMessage) {
        const label = norm === "erledigt"
          ? `🔒 Ticket ${ticketNumber ? "#" + ticketNumber + " " : ""}wurde von ${actor} geschlossen.`
          : norm === "bearbeitung"
            ? `🛠️ Ticket ${ticketNumber ? "#" + ticketNumber + " " : ""}wird jetzt von ${actor} bearbeitet.`
            : `🔓 Ticket ${ticketNumber ? "#" + ticketNumber + " " : ""}wurde von ${actor} auf „${norm === "offen" ? "Offen" : "Beantwortet"}“ gesetzt.`;
        await db.collection("support_tickets").doc(String(ticketId)).collection("messages").add({
          sender: "Ticket-System",
          senderUid: "system",
          isSystemMessage: true,
          text: label,
          timestamp: nowMs,
          status: 1,
          ticketId: String(ticketId),
          ticketNumber
        });
      }

      if (chatId && !chatId.startsWith("service_")) {
        const chatSummary = {
          activeTicketStatus: norm,
          lastMessageTimestamp: nowMs
        };
        if (norm === "erledigt") {
          chatSummary.activeTicketId = "";
          chatSummary.lastMessageText = `Ticket ${ticketNumber ? "#" + ticketNumber + " " : ""}geschlossen`;
        } else {
          chatSummary.activeTicketId = String(ticketId);
          if (ticketNumber) chatSummary.activeTicketNumber = ticketNumber;
        }
        await db.collection("direct_chats").doc(chatId).set(chatSummary, { merge: true }).catch(() => {});
      }
    },

    async getKundenserviceTickets() {
      if (!init()) return [];
      try {
        const out = [];
        const uidsWithTickets = new Set();
        try {
          const tkSnap = await db.collection("support_tickets").get();
          tkSnap.forEach(doc => {
            const mapped = this.mapSupportTicketDoc(doc);
            out.push(mapped);
            if (mapped.uid) uidsWithTickets.add(mapped.uid);
          });
        } catch (err) { console.warn("support_tickets:", err); }

        const snap = await db.collection("direct_chats").where("uids", "array-contains", "kundenservice").get();
        snap.forEach(doc => {
          const d = doc.data() || {};
          const uid = (Array.isArray(d.uids) ? d.uids : []).find(u => u !== "kundenservice") || "";
          if (!uid || uidsWithTickets.has(uid)) return;
          const lastText = String(d.lastMessageText || "");
          if (!lastText || lastText === "Schreib uns, wir helfen dir.") return;
          out.push({
            ticketId: "",
            ticketNumber: "Legacy-Chat",
            chatId: doc.id,
            uid,
            userName: (d.userNames && d.userNames[uid]) || uid,
            userAvatar: (d.userAvatars && d.userAvatars[uid]) || "default",
            status: "offen",
            subject: lastText,
            lastMessageText: lastText,
            lastMessageTimestamp: Number(d.lastMessageTimestamp || 0),
            unreadByAdmin: Number(d["unreadCount_kundenservice"] || 0),
            isTicket: false
          });
        });
        return out.sort((a, b) => (b.lastMessageTimestamp || b.updatedAt || 0) - (a.lastMessageTimestamp || a.updatedAt || 0));
      } catch (err) {
        console.warn("getKundenserviceTickets:", err);
        return [];
      }
    },

    subscribeServiceMessages(customerUid, onUpdate) {
      if (!init() || !customerUid) return () => {};
      return db.collection("service_requests").doc(customerUid).collection("messages")
        .orderBy("timestamp", "asc")
        .onSnapshot(snap => {
          const msgs = [];
          snap.forEach(doc => {
            const d = doc.data() || {};
            const mine = d.senderUid === "kundenservice" || d.sender === "Kundenservice";
            msgs.push({
              id: doc.id,
              sourceCol: "service",
              from: mine ? "me" : "other",
              sender: d.sender || "",
              text: d.text || d.message || d.content || "",
              mediaUrls: Array.isArray(d.mediaUrls) ? d.mediaUrls : [],
              audioUrl: d.audioUrl || "",
              reactions: d.reactions && typeof d.reactions === "object" ? d.reactions : {},
              mediaOverlayJson: d.mediaOverlayJson || "",
              mediaMime: d.mediaMime || "",
              isHd: !!d.isHd,
              replyToId: d.replyToId || "",
              replyToSender: d.replyToSender || "",
              replyToText: d.replyToText || "",
              isStarred: !!d.isStarred,
              starredBy: Array.isArray(d.starredBy) ? d.starredBy : [],
              status: typeof d.status === "number" ? d.status : 1,
              time: formatTimeShort(d.timestamp),
              timestamp: d.timestamp || 0
            });
          });
          onUpdate(msgs);
        }, err => console.warn("service messages:", err));
    },

    async sendKundenserviceMedia(chatId, customerUid, staffName, url, caption, extra) {
      if (!init() || !url) return;
      const nowMs = Date.now();
      const opts = extra && typeof extra === "object" ? extra : {};
      const isAudio = !!(opts.isAudio || (opts.mediaMime && opts.mediaMime.startsWith("audio/")));
      const previewText = caption || (isAudio ? "🎤 Sprachnachricht" : (opts.mediaMime === "application/pdf" ? "📄 PDF-Anhang" : "📎 Medien"));
      const FV = global.firebase.firestore.FieldValue;
      const msg = {
        sender: "Kundenservice", senderUid: "kundenservice",
        staffName: staffName || "Kundenservice", text: caption || "",
        timestamp: nowMs, status: 1,
        mediaUrls: isAudio ? [] : [url],
        audioUrl: isAudio ? url : "",
        isHd: !!opts.isHd,
        mediaMime: opts.mediaMime || "",
        mediaOverlayJson: opts.mediaOverlayJson || "",
        replyToId: opts.replyToId || "",
        replyToSender: opts.replyToSender || "",
        replyToText: opts.replyToText || "",
        reactions: {}
      };
      if (opts.ticketId) {
        msg.ticketId = String(opts.ticketId);
        if (opts.ticketNumber) msg.ticketNumber = String(opts.ticketNumber);
        await db.collection("support_tickets").doc(String(opts.ticketId)).collection("messages").add(msg);
        await db.collection("support_tickets").doc(String(opts.ticketId)).set({
          lastMessageText: previewText,
          lastMessageSender: staffName || "Kundenservice",
          lastMessageSenderUid: "kundenservice",
          lastMessageTimestamp: nowMs,
          updatedAt: nowMs,
          status: "beantwortet",
          messageCount: FV.increment(1),
          unreadByAdmin: 0,
          unreadByCustomer: FV.increment(1)
        }, { merge: true }).catch(() => {});
        const resolvedChatId = chatId && !String(chatId).startsWith("service_")
          ? String(chatId)
          : [String(customerUid), "kundenservice"].sort().join("_");
        await db.collection("direct_chats").doc(resolvedChatId).set({
          lastUpdate: FV.serverTimestamp(),
          lastMessageText: previewText,
          lastMessageSender: "Kundenservice",
          lastMessageSenderUid: "kundenservice",
          lastMessageTimestamp: nowMs,
          isKundenservice: true,
          activeTicketId: String(opts.ticketId),
          activeTicketStatus: "beantwortet",
          ["readBy_kundenservice"]: true,
          ["unreadCount_kundenservice"]: 0,
          ["readBy_" + customerUid]: false,
          ["unreadCount_" + customerUid]: FV.increment(1)
        }, { merge: true }).catch(() => {});
        return;
      }
      if (String(chatId).startsWith("service_")) {
        await db.collection("service_requests").doc(customerUid).collection("messages").add(msg);
      } else {
        await db.collection("direct_chats").doc(chatId).collection("messages").add(msg);
        await db.collection("direct_chats").doc(chatId).set({
          lastUpdate: FV.serverTimestamp(),
          lastMessageText: previewText,
          lastMessageSender: "Kundenservice",
          lastMessageSenderUid: "kundenservice",
          lastMessageTimestamp: nowMs
        }, { merge: true }).catch(() => {});
      }
    },

    resolveChatMessageRef(params) {
      if (params.sourceCol === "ticket" && params.ticketId) {
        return db.collection("support_tickets").doc(String(params.ticketId)).collection("messages").doc(String(params.messageId));
      }
      return params.sourceCol === "service"
        ? db.collection("service_requests").doc(String(params.customerUid)).collection("messages").doc(String(params.messageId))
        : db.collection("direct_chats").doc(
            String(params.chatId || "").startsWith("service_")
              ? [String(params.customerUid), "kundenservice"].sort().join("_")
              : String(params.chatId)
          ).collection("messages").doc(String(params.messageId));
    },

    async toggleChatMessageReaction(params) {
      if (!init() || !params || !params.messageId || !params.emoji) return;
      const actor = String(params.actorUid || "kundenservice");
      const FV = global.firebase.firestore.FieldValue;
      const ref = this.resolveChatMessageRef(params);
      const snap = await ref.get();
      const cur = snap.exists && snap.data() && snap.data().reactions ? snap.data().reactions[actor] : null;
      await ref.update({
        ["reactions." + actor]: cur === params.emoji ? FV.delete() : params.emoji
      });
    },

    async toggleChatMessageStar(params) {
      if (!init() || !params || !params.messageId) return;
      const actor = String(params.actorUid || "kundenservice");
      const FV = global.firebase.firestore.FieldValue;
      const ref = this.resolveChatMessageRef(params);
      const snap = await ref.get();
      const data = snap.exists ? (snap.data() || {}) : {};
      const starred = !!data.isStarred || (Array.isArray(data.starredBy) && data.starredBy.includes(actor));
      await ref.update({
        isStarred: !starred,
        starredBy: starred ? FV.arrayRemove(actor) : FV.arrayUnion(actor)
      });
    },

    async deleteChatMessage(params) {
      if (!init() || !params || !params.messageId) return;
      await this.resolveChatMessageRef(params).delete();
    },

    async sendKundenserviceReply(chatId, customerUid, staffName, text, extra) {
      if (!init() || !text) throw new Error("Cloud nicht verbunden");
      const nowMs = Date.now();
      const opts = extra && typeof extra === "object" ? extra : {};
      const FV = global.firebase.firestore.FieldValue;
      const msg = {
        sender: "Kundenservice",
        senderUid: "kundenservice",
        staffName: staffName || "Kundenservice",
        text,
        timestamp: nowMs,
        status: 1,
        mediaUrls: [],
        replyToId: opts.replyToId || "",
        replyToSender: opts.replyToSender || "",
        replyToText: opts.replyToText || ""
      };
      if (opts.ticketId) {
        msg.ticketId = String(opts.ticketId);
        if (opts.ticketNumber) msg.ticketNumber = String(opts.ticketNumber);
        await db.collection("support_tickets").doc(String(opts.ticketId)).collection("messages").add(msg);
        await db.collection("support_tickets").doc(String(opts.ticketId)).set({
          lastMessageText: text,
          lastMessageSender: staffName || "Kundenservice",
          lastMessageSenderUid: "kundenservice",
          lastMessageTimestamp: nowMs,
          updatedAt: nowMs,
          status: "beantwortet",
          messageCount: FV.increment(1),
          unreadByAdmin: 0,
          unreadByCustomer: FV.increment(1)
        }, { merge: true }).catch(() => {});
        const resolvedChatId = chatId && !String(chatId).startsWith("service_")
          ? String(chatId)
          : [String(customerUid), "kundenservice"].sort().join("_");
        await db.collection("direct_chats").doc(resolvedChatId).set({
          lastUpdate: FV.serverTimestamp(),
          lastMessageText: text,
          lastMessageSender: "Kundenservice",
          lastMessageSenderUid: "kundenservice",
          lastMessageTimestamp: nowMs,
          isKundenservice: true,
          activeTicketId: String(opts.ticketId),
          activeTicketStatus: "beantwortet",
          ["readBy_kundenservice"]: true,
          ["unreadCount_kundenservice"]: 0,
          ["readBy_" + customerUid]: false,
          ["unreadCount_" + customerUid]: FV.increment(1)
        }, { merge: true }).catch(() => {});
        return;
      }
      if (!chatId) throw new Error("Chat-ID fehlt");
      if (String(chatId).startsWith("service_")) {
        await db.collection("service_requests").doc(customerUid).collection("messages").add(msg);
        return;
      }
      await db.collection("direct_chats").doc(chatId).collection("messages").add(msg);
      await db.collection("direct_chats").doc(chatId).set({
        lastMessageText: text,
        lastMessageSender: "Kundenservice",
        lastMessageSenderUid: "kundenservice",
        lastMessageTimestamp: nowMs,
        isKundenservice: true,
        ["readBy_kundenservice"]: true,
        ["unreadCount_kundenservice"]: 0,
        ["readBy_" + customerUid]: false,
        ["unreadCount_" + customerUid]: FV.increment(1)
      }, { merge: true });
    },

    // Admin: Freunde eines Kunden aus friendships (nur Metadaten)
    async getFriendshipsAdmin(uid) {
      if (!init() || !uid) return [];
      await this.ensureKundenserviceFriendship(uid);
      try {
        const snap = await db.collection("friendships")
          .where("uids", "array-contains", uid).get();
        const out = [];
        snap.forEach(doc => {
          const d = doc.data() || {};
          if ((d.status || "") !== "accepted") return;
          const other = (Array.isArray(d.uids) ? d.uids : []).find(id => id !== uid);
          if (other) out.push({ uid: other, since: Number(d.timestamp || d.acceptedAt || d.createdAt || 0) });
        });
        return out;
      } catch (err) {
        console.warn("getFriendshipsAdmin:", err);
        return [];
      }
    },

    subscribeFriendships(myUid, callbacks) {
      if (!init() || !myUid) return () => {};
      this.ensureKundenserviceFriendship(myUid);
      let runSeq = 0;

      const unsub = db.collection("friendships")
        .where("uids", "array-contains", myUid)
        .onSnapshot(
          async snap => {
            const seq = ++runSeq;
            const acceptedUids = [];
            const incomingReqs = [];
            const statusMap = {};

            snap.forEach(doc => {
              const d = doc.data();
              const uids = Array.isArray(d.uids) ? d.uids : [];
              const otherUid = uids.find(id => id !== myUid);
              if (!otherUid) return;
              const st = d.status || "none";
              if (st === "accepted") {
                acceptedUids.push(otherUid);
                statusMap[otherUid] = "accepted";
              } else if (st === "pending") {
                if (d.fromUid === myUid) {
                  statusMap[otherUid] = "pending_sent";
                } else {
                  statusMap[otherUid] = "pending_received";
                  incomingReqs.push({
                    docId: doc.id,
                    fromUid: d.fromUid || otherUid,
                    toUid: d.toUid || myUid,
                    fromUser: d.fromUser || "",
                    timestamp: d.timestamp || 0
                  });
                }
              }
            });

            const allUids = acceptedUids.concat(incomingReqs.map(r => r.fromUid));
            const profiles = await fetchUsersByUids(allUids);
            if (seq !== runSeq) return; // neuere Snapshot-Version liegt bereits vor

            const friends = acceptedUids
              .map(id => profiles[id])
              .filter(Boolean)
              .sort((a, b) => (a.uid === "kundenservice" ? -1 : b.uid === "kundenservice" ? 1 : a.view_username.localeCompare(b.view_username)));

            const requests = incomingReqs.map(r => ({
              docId: r.docId,
              fromUid: r.fromUid,
              toUid: r.toUid,
              fromUser: r.fromUser,
              profile: profiles[r.fromUid] || {
                uid: r.fromUid,
                view_username: r.fromUser || "Nutzer",
                save_username: r.fromUser || r.fromUid,
                favStudio: "FitnessKing",
                profilePicUrl: "default"
              }
            }));

            if (callbacks.onUpdate) {
              callbacks.onUpdate({ friends, requests, statusMap });
            }
          },
          err => console.warn("friendships listener:", err)
        );
      return trackUnsub(unsub);
    },

    async sendFriendRequest(myUser, targetUser) {
      if (!init() || !myUser || !targetUser) throw new Error("Cloud nicht verbunden");
      const sorted = [String(myUser.uid), String(targetUser.uid)].sort();
      const docId = sorted[0] + "_" + sorted[1];
      const data = {
        uids: sorted,
        users: [myUser.save_username.toLowerCase().trim(), targetUser.save_username.toLowerCase().trim()],
        fromUid: myUser.uid,
        toUid: targetUser.uid,
        fromUser: myUser.save_username.toLowerCase().trim(),
        toUser: targetUser.save_username.toLowerCase().trim(),
        status: "pending",
        timestamp: Date.now()
      };
      await db.collection("friendships").doc(docId).set(data);
      const FV = global.firebase.firestore.FieldValue;
      try {
        await db.collection("users").doc(myUser.uid).update({ friendRequestsPendingCount: FV.increment(1) });
        await db.collection("users").doc(targetUser.uid).update({ friendRequestsReceivedCount: FV.increment(1) });
      } catch (_) {}
    },

    async respondFriendRequest(docId, fromUid, toUid, accept) {
      if (!init()) throw new Error("Cloud nicht verbunden");
      const FV = global.firebase.firestore.FieldValue;
      if (accept) {
        await db.collection("friendships").doc(docId).update({ status: "accepted" });
        try {
          await db.runTransaction(async tx => {
            const myRef = db.collection("users").doc(toUid);
            const otherRef = db.collection("users").doc(fromUid);
            tx.update(myRef, {
              friendCount: FV.increment(1),
              friendRequestsReceivedCount: FV.increment(-1)
            });
            tx.update(otherRef, {
              friendCount: FV.increment(1),
              friendRequestsPendingCount: FV.increment(-1)
            });
          });
        } catch (_) {}
      } else {
        await db.collection("friendships").doc(docId).delete();
        try {
          await db.runTransaction(async tx => {
            const myRef = db.collection("users").doc(toUid);
            const otherRef = db.collection("users").doc(fromUid);
            tx.update(myRef, {
              friendRequestsReceivedCount: FV.increment(-1),
              friendRequestsRejectedCount: FV.increment(1)
            });
            tx.update(otherRef, {
              friendRequestsPendingCount: FV.increment(-1)
            });
          });
        } catch (_) {}
      }
    },

    async removeFriend(myUid, targetUid) {
      if (!init()) throw new Error("Cloud nicht verbunden");
      const docId = sortedPairId(myUid, targetUid);
      await db.collection("friendships").doc(docId).delete();
      const FV = global.firebase.firestore.FieldValue;
      try {
        await db.collection("users").doc(myUid).update({ friendCount: FV.increment(-1) });
        await db.collection("users").doc(targetUid).update({ friendCount: FV.increment(-1) });
      } catch (_) {}
    },

    // ---- COMMUNITY: DIREKT-CHATS & GRUPPEN (exakt wie MessagesActivity / DirectChatActivity / GroupChatActivity) ----
    subscribeDirectChats(myUid, onUpdate) {
      if (!init() || !myUid) return () => {};
      this.ensureKundenserviceFriendship(myUid);
      let runSeq = 0;

      const unsub = db.collection("direct_chats")
        .where("uids", "array-contains", myUid)
        .onSnapshot(
          async snap => {
            const seq = ++runSeq;
            const otherUids = [];
            snap.forEach(doc => {
              const uids = doc.data().uids || [];
              const other = uids.find(u => u !== myUid);
              if (other) otherUids.push(other);
            });
            const profiles = await fetchUsersByUids(otherUids);
            if (seq !== runSeq) return;

            const list = [];
            snap.forEach(doc => {
              const d = doc.data();
              const uids = d.uids || [];
              const otherUid = uids.find(u => u !== myUid) || "";
              const profile = profiles[otherUid];
              const namesMap = d.userNames || {};
              const avatarsMap = d.userAvatars || {};
              const isRead = d["readBy_" + myUid] !== false;
              const unread = isRead ? 0 : Number(d["unreadCount_" + myUid] || 1);
              const ts = d.lastMessageTimestamp || 0;

              list.push({
                id: doc.id,
                type: "direct",
                targetUid: otherUid,
                targetUser: profile || {
                  uid: otherUid,
                  view_username: namesMap[otherUid] || "Nutzer",
                  save_username: (Array.isArray(d.users) ? d.users.find(x => x !== myUid) : "") || otherUid,
                  profilePicUrl: avatarsMap[otherUid] || "default"
                },
                title: (profile && profile.view_username) || namesMap[otherUid] || "Chat",
                avatar: (profile && profile.profilePicUrl) || avatarsMap[otherUid] || "default",
                lastMessage: d.lastMessageText || "Neuer Chat",
                lastTime: formatTimeShort(ts),
                timestamp: ts,
                unread: unread,
                isCloud: true
              });
            });

            list.sort((a, b) => (a.targetUid === "kundenservice" ? -1 : b.targetUid === "kundenservice" ? 1 : b.timestamp - a.timestamp));
            onUpdate(list);
          },
          err => console.warn("direct_chats listener:", err)
        );
      return trackUnsub(unsub);
    },

    subscribeGroups(myUid, onUpdate) {
      if (!init() || !myUid) return () => {};
      const unsub = db.collection("groups")
        .where("memberUids", "array-contains", myUid)
        .onSnapshot(
          snap => {
            const list = [];
            snap.forEach(doc => {
              const d = doc.data();
              const isRead = d["readBy_" + myUid] !== false;
              const unread = isRead ? 0 : Number(d["unreadCount_" + myUid] || 1);
              const ts = d.lastMessageTimestamp || d.createdAt || 0;
              list.push({
                id: doc.id,
                type: "group",
                title: d.name || "Gruppe",
                avatar: d.groupPicUrl || "default_group",
                memberUids: Array.isArray(d.memberUids) ? d.memberUids : [],
                lastMessage: d.lastMessageText || "Keine Nachrichten",
                lastTime: formatTimeShort(ts),
                timestamp: ts,
                unread: unread,
                isCloud: true
              });
            });
            list.sort((a, b) => b.timestamp - a.timestamp);
            onUpdate(list);
          },
          err => console.warn("groups listener:", err)
        );
      return trackUnsub(unsub);
    },

    async fetchUserProfile(uidOrUsername) {
      if (!init() || !uidOrUsername) return null;
      const key = String(uidOrUsername).trim();
      try {
        let doc = await db.collection("users").doc(key).get();
        if (doc.exists) return mapFirestoreUser(doc.id, doc.data());
        let q = await db.collection("users").where("uid", "==", key).limit(1).get();
        if (!q.empty) return mapFirestoreUser(q.docs[0].id, q.docs[0].data());
        q = await db.collection("users").where("save_username", "==", key.toLowerCase()).limit(1).get();
        if (!q.empty) return mapFirestoreUser(q.docs[0].id, q.docs[0].data());
      } catch (_) {}
      return null;
    },

    subscribeUserStatus(targetUid, onChange) {
      if (!init() || !targetUid) return () => {};
      let unsub = () => {};
      db.collection("users").where("uid", "==", String(targetUid)).limit(1).get().then(q => {
        const ref = !q.empty ? q.docs[0].ref : db.collection("users").doc(String(targetUid));
        unsub = ref.onSnapshot(
        doc => {
          if (!doc.exists) { onChange(null); return; }
          const d = doc.data() || {};
          onChange({
            isOnline: !!d.isOnline,
            isTyping: d.isTyping || null,
            showStatus: d.showStatus !== false,
            profile: mapFirestoreUser(doc.id, d)
          });
        },
        () => {}
        );
      }).catch(() => {});
      return () => unsub();
    },

    async setTypingStatus(myUser, targetUidOrNull) {
      if (!init() || !myUser) return;
      try {
        const ref = await resolveUserDocRef(myUser);
        if (ref) await ref.set({ isTyping: targetUidOrNull || null, isTypingAt: Date.now() }, { merge: true });
      } catch (_) {}
    },

    uploadChatImage(chatId, file, onProgress) {
      if (!init() || !storage || !file) return Promise.resolve("");
      const ext = (file.name && file.name.includes("."))
        ? file.name.split(".").pop().toLowerCase()
        : file.type === "application/pdf" ? "pdf"
        : file.type && file.type.startsWith("audio/") ? "webm"
        : file.type && file.type.startsWith("video/") ? "mp4" : "jpg";
      const ref = storage.ref().child("chat_images/" + String(chatId) + "/" + Date.now() + "_" + Math.random().toString(36).slice(2, 7) + "." + ext);
      const task = ref.put(file, { contentType: file.type || "image/jpeg" });
      return new Promise((resolve, reject) => {
        task.on(
          "state_changed",
          snap => {
            if (typeof onProgress === "function") {
              const total = snap.totalBytes || file.size || 0;
              const transferred = snap.bytesTransferred || 0;
              const pct = total > 0 ? Math.min(100, Math.round((transferred / total) * 100)) : 0;
              onProgress({ progress: pct, bytesTransferred: transferred, totalBytes: total });
            }
          },
          err => {
            console.warn("Chat image upload failed:", err);
            reject(err);
          },
          async () => {
            try {
              const url = await ref.getDownloadURL();
              resolve(url);
            } catch (e) {
              reject(e);
            }
          }
        );
      });
    },

    async deleteDirectChat(chatId) {
      if (!init() || !chatId) return;
      await db.collection("direct_chats").doc(String(chatId)).delete();
    },

    async leaveGroupChat(groupId, myUid, mySaveUsername) {
      if (!init() || !groupId || !myUid) return;
      const FV = global.firebase.firestore.FieldValue;
      const updates = { memberUids: FV.arrayRemove(String(myUid)) };
      if (mySaveUsername) updates.members = FV.arrayRemove(String(mySaveUsername));
      await db.collection("groups").doc(String(groupId)).set(updates, { merge: true });
    },

    subscribeChatMessages(type, chatId, myUid, mySaveUsername, onUpdate) {
      if (!init() || !chatId) return () => {};
      const col = type === "group" ? "groups" : "direct_chats";
      return db.collection(col).doc(chatId).collection("messages")
        .orderBy("timestamp", "asc")
        .onSnapshot(
          snap => {
            const msgs = [];
            snap.forEach(doc => {
              const d = doc.data() || {};
              const isMe = d.senderUid === myUid || (mySaveUsername && d.sender === mySaveUsername);
              const mediaUrls = Array.isArray(d.mediaUrls) ? d.mediaUrls.filter(Boolean) : [];
              msgs.push({
                id: doc.id,
                sourceCol: type === "group" ? "group" : "direct",
                from: isMe ? "me" : "other",
                sender: d.sender || "",
                text: d.text || d.message || d.content || d.body || "",
                mediaUrls: mediaUrls,
                audioUrl: d.audioUrl || "",
                reactions: d.reactions && typeof d.reactions === "object" ? d.reactions : {},
                mediaOverlayJson: d.mediaOverlayJson || "",
                mediaMime: d.mediaMime || "",
                isHd: !!d.isHd,
                replyToId: d.replyToId || "",
                replyToSender: d.replyToSender || "",
                replyToText: d.replyToText || "",
                isStarred: !!d.isStarred,
                starredBy: Array.isArray(d.starredBy) ? d.starredBy : [],
                status: typeof d.status === "number" ? d.status : 1,
                time: formatTimeShort(d.timestamp),
                timestamp: d.timestamp || 0
              });
            });
            onUpdate(msgs);
          },
          err => console.warn("messages listener:", err)
        );
    },

    async markChatRead(type, chatId, myUid) {
      if (!init() || !chatId || !myUid) return;
      const col = type === "group" ? "groups" : "direct_chats";
      try {
        await db.collection(col).doc(chatId).update({
          ["readBy_" + myUid]: true,
          ["unreadCount_" + myUid]: 0
        });
      } catch (_) {}
    },

    async sendDirectMessage(myUser, targetUser, text, mediaUrls) {
      if (!init() || !myUser || !targetUser) throw new Error("Cloud nicht verbunden");
      const chatId = sortedPairId(myUser.uid, targetUser.uid);
      const nowMs = Date.now();
      const FV = global.firebase.firestore.FieldValue;
      const imgs = Array.isArray(mediaUrls) ? mediaUrls.filter(Boolean) : [];
      const previewText = (text && text.trim()) ? text.trim() : (imgs.length ? "📷 Bild" : "");

      const msg = {
        sender: myUser.save_username,
        senderUid: myUser.uid,
        text: text || "",
        timestamp: nowMs,
        status: 1,
        mediaUrls: imgs
      };

      await db.collection("direct_chats").doc(chatId).collection("messages").add(msg);

      const summary = {
        lastUpdate: FV.serverTimestamp(),
        uids: [myUser.uid, targetUser.uid],
        users: [myUser.save_username, targetUser.save_username || ""],
        lastMessageText: previewText,
        lastMessageSender: myUser.save_username,
        lastMessageSenderUid: myUser.uid,
        lastMessageTimestamp: nowMs,
        ["readBy_" + myUser.uid]: true,
        ["unreadCount_" + myUser.uid]: 0,
        ["readBy_" + targetUser.uid]: false,
        ["unreadCount_" + targetUser.uid]: FV.increment(1),
        userNames: {
          [myUser.uid]: myUser.view_username,
          [targetUser.uid]: targetUser.view_username || targetUser.save_username || "Nutzer"
        },
        userAvatars: {
          [myUser.uid]: myUser.profilePicUrl || "default",
          [targetUser.uid]: targetUser.profilePicUrl || "default"
        }
      };

      await db.collection("direct_chats").doc(chatId).set(summary, { merge: true });
      return chatId;
    },

    async sendGroupMessage(myUser, groupId, text, mediaUrls) {
      if (!init() || !myUser || !groupId) throw new Error("Cloud nicht verbunden");
      const nowMs = Date.now();
      const FV = global.firebase.firestore.FieldValue;
      const imgs = Array.isArray(mediaUrls) ? mediaUrls.filter(Boolean) : [];
      const previewText = (text && text.trim()) ? text.trim() : (imgs.length ? "📷 Bild" : "");

      await db.collection("groups").doc(groupId).collection("messages").add({
        sender: myUser.save_username,
        senderUid: myUser.uid,
        text: text || "",
        timestamp: nowMs,
        status: 1,
        mediaUrls: imgs
      });

      const doc = await db.collection("groups").doc(groupId).get();
      const members = (doc.exists && Array.isArray(doc.data().memberUids)) ? doc.data().memberUids : [];
      const summary = {
        lastUpdate: FV.serverTimestamp(),
        lastMessageText: previewText,
        lastMessageSender: myUser.save_username,
        lastMessageSenderUid: myUser.uid,
        lastMessageTimestamp: nowMs,
        ["readBy_" + myUser.uid]: true,
        ["unreadCount_" + myUser.uid]: 0
      };
      members.forEach(mUid => {
        if (mUid && mUid !== myUser.uid) {
          summary["readBy_" + mUid] = false;
          summary["unreadCount_" + mUid] = FV.increment(1);
        }
      });
      await db.collection("groups").doc(groupId).set(summary, { merge: true });
    },

    async createGroupChat(myUser, selectedFriends, customName) {
      if (!init() || !myUser || !selectedFriends.length) throw new Error("Cloud nicht verbunden");
      const memberUids = Array.from(new Set([myUser.uid].concat(selectedFriends.map(f => f.uid))));
      const members = Array.from(new Set([myUser.save_username].concat(selectedFriends.map(f => f.save_username))));
      const groupName = (customName || "").trim() ||
        (selectedFriends[0].view_username + (selectedFriends.length > 1 ? (" +" + (selectedFriends.length - 1) + " weitere") : ""));
      const ref = await db.collection("groups").add({
        name: groupName,
        isGroup: true,
        members: members,
        memberUids: memberUids,
        groupPicUrl: "default_group",
        createdAt: Date.now(),
        createdBy: myUser.save_username,
        createdByUid: myUser.uid,
        lastMessageText: "Gruppe erstellt",
        lastMessageTimestamp: Date.now()
      });
      return { id: ref.id, name: groupName };
    }
  };

  global.FKCloud = FKCloud;
})(window);
