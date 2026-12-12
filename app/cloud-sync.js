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

  function mapFirestoreUser(docId, data) {
    if (!data) return null;
    const uid = data.uid || docId;
    const saveUsername = (data.save_username || "").trim().toLowerCase();
    const viewUsername = data.view_username || data.profileName || saveUsername || "Nutzer";
    const isMember = !!data.isMember;
    const isGuest = !!data.isGuest;
    return {
      uid: uid,
      docId: docId,
      save_username: saveUsername,
      view_username: viewUsername,
      firstName: data.firstName || "",
      lastName: data.lastName || "",
      email: data.email || "",
      profilePicUrl: data.profilePicUrl || "default",
      bio: data.bio || "",
      instagram: data.instagram || "",
      isMember: isMember,
      isGuest: isGuest,
      isAdmin: !!data.isAdmin,
      isVerified: !!data.isVerified,
      userLabel: data.userLabel || "",
      isDiscoverable: data.isDiscoverable !== false,
      isOnline: !!data.isOnline,
      showStatus: data.showStatus !== false,
      favStudio: data.favoriteStudio || data.currentStudio || (Array.isArray(data.studios) && data.studios[0]) || "Bergheim",
      currentStudio: data.currentStudio || "",
      contract: data.membershipTier || (isMember ? "Mitgliedschaft aktiv" : "Kein Vertrag (Interessent)"),
      memberSince: formatMemberSince(data.contractAcceptedAt || data.account_since_date || data.createdAt),
      ownTrainingPlans: Array.isArray(data.ownTrainingPlans) ? data.ownTrainingPlans.map(String) : [],
      savedTrainingPlans: Array.isArray(data.savedTrainingPlans) ? data.savedTrainingPlans.map(String) : [],
      subscribedTrainingPlans: Array.isArray(data.subscribedTrainingPlans) ? data.subscribedTrainingPlans.map(String) : [],
      friendCount: data.friendCount || 0,
      checkInsTotal: data.checkInsTotal || 0,
      bitme: data.bitMeConfig && typeof data.bitMeConfig === "object"
        ? Object.assign({ skin: "#f1c27d", shirt: "#e11", crown: true }, data.bitMeConfig)
        : { skin: "#f1c27d", shirt: "#e11", crown: true },
      isStayLoggedIn: true,
      isCloud: true
    };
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
        settings = setMatch[1].trim();
        rest = rest.replace(setMatch[0], "").trim();
      }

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

      return { name, sets, reps, weight, settings, note };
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

  function mapTrainingPlan(docId, data, currentUser) {
    const id = String(data.id !== undefined && data.id !== null ? data.id : docId);
    const exercises = parseExercisesJson(data.exercisesJson || data.exercises);
    const warmup = Number(data.warmupMinutes || 5);
    const cooldown = Number(data.cooldownMinutes || 5);
    const estDuration = Math.max(15, exercises.length * 8 + warmup + cooldown);
    const uid = currentUser ? currentUser.uid : "";
    const mySaveName = currentUser ? (currentUser.save_username || "").toLowerCase() : "";
    const isMine = !!(uid && (
      data.creatorUid === uid ||
      (currentUser && Array.isArray(currentUser.ownTrainingPlans) && currentUser.ownTrainingPlans.includes(id)) ||
      (data.creatorName && mySaveName && data.creatorName.toLowerCase() === mySaveName)
    ));
    const isSaved = !!(currentUser && (
      (Array.isArray(currentUser.savedTrainingPlans) && currentUser.savedTrainingPlans.includes(id)) ||
      (Array.isArray(currentUser.subscribedTrainingPlans) && currentUser.subscribedTrainingPlans.includes(id))
    ));
    return {
      id: id,
      docId: docId,
      name: data.name || "Trainingsplan",
      group: data.category || data.group || "Ganzkörper",
      description: data.description || "",
      creatorName: data.creatorName || "FitnessKind",
      creatorUid: data.creatorUid || "",
      duration: Number(data.duration) || estDuration,
      exercises: exercises,
      exercisesJson: data.exercisesJson || serializeExercisesJson(exercises),
      isMine: isMine,
      isSaved: isSaved,
      isCloud: true
    };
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
      const normalized = rawUsername.replace(/\s+/g, "").toLowerCase();
      const hashed = await hashPassword(rawPassword);

      let snap = await db.collection("users").where("save_username", "==", normalized).limit(1).get();
      if (snap.empty) {
        snap = await db.collection("users").where("view_username", "==", rawUsername.trim()).limit(1).get();
      }
      if (snap.empty) return { ok: false, reason: "not_found" };

      const doc = snap.docs[0];
      const data = doc.data();
      const storedPw = String(data.password || "");
      const pwMatches = storedPw === hashed || storedPw === rawPassword;
      if (!pwMatches) return { ok: false, reason: "wrong_password" };

      const mapped = mapFirestoreUser(doc.id, data);
      try {
        await db.collection("users").doc(doc.id).update({ isOnline: true });
      } catch (_) {}
      return { ok: true, user: mapped };
    },

    async refreshUser(uid) {
      if (!init() || !uid) return null;
      try {
        let doc = await db.collection("users").doc(uid).get();
        if (!doc.exists) {
          const q = await db.collection("users").where("uid", "==", uid).limit(1).get();
          if (!q.empty) doc = q.docs[0];
        }
        return doc.exists ? mapFirestoreUser(doc.id, doc.data()) : null;
      } catch (_) {
        return null;
      }
    },

    subscribeCurrentUser(uid, onChange) {
      if (!init() || !uid) return () => {};
      const unsub = db.collection("users").doc(uid).onSnapshot(
        doc => {
          if (doc.exists) onChange(mapFirestoreUser(doc.id, doc.data()));
        },
        () => {}
      );
      return trackUnsub(unsub);
    },

    subscribeAllUsers(onUpdate) {
      if (!init()) return () => {};
      const unsub = db.collection("users").onSnapshot(
        snap => {
          const list = [];
          snap.forEach(doc => {
            const u = mapFirestoreUser(doc.id, doc.data());
            if (u) list.push(u);
          });
          onUpdate(list);
        },
        err => console.warn("all users listener:", err)
      );
      return trackUnsub(unsub);
    },

    async registerUser({ firstName, lastName, email, displayName, password, isMember, contract }) {
      if (!init()) throw new Error(lastError || "Cloud nicht verfügbar");
      const saveUsername = displayName.replace(/\s+/g, "").toLowerCase();
      const dup = await db.collection("users").where("save_username", "==", saveUsername).limit(1).get();
      if (!dup.empty) throw new Error("Dieser Nutzername ist bereits vergeben.");

      let uid = "";
      const prefix = isMember ? "M-Uid-" : "I-Uid-";
      const counterDoc = isMember ? "member_uid_counter" : "interest_uid_counter";
      try {
        const counterRef = db.collection("metadata").doc(counterDoc);
        uid = await db.runTransaction(async tx => {
          const snap = await tx.get(counterRef);
          const next = ((snap.exists && snap.data().currentMax) || 0) + 1;
          tx.set(counterRef, { currentMax: next }, { merge: true });
          const fullUid = prefix + next;
          tx.set(db.collection("uid_registry").doc(fullUid), {
            assignedAt: global.firebase.firestore.FieldValue.serverTimestamp(),
            status: "reserved"
          });
          return fullUid;
        });
      } catch (_) {
        uid = prefix + Date.now();
      }

      const hashedPassword = await hashPassword(password);
      const nowMs = Date.now();
      const profile = {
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
        contractAcceptedAt: isMember ? nowMs : 0,
        isDiscoverable: true,
        isMember: !!isMember,
        isGuest: false,
        isAdmin: false,
        isOnline: true,
        showStatus: true,
        favoriteStudio: "Bergheim",
        currentStudio: "",
        studios: ["Bergheim"],
        membershipTier: isMember ? (contract || "Basis") : "",
        ownTrainingPlans: [],
        savedTrainingPlans: [],
        subscribedTrainingPlans: [],
        friendCount: 0,
        friendRequestsReceivedCount: 0,
        friendRequestsPendingCount: 0,
        friendRequestsRejectedCount: 0,
        checkInsTotal: 0,
        checkOutsTotal: 0
      };

      await db.collection("users").doc(uid).set(profile);
      return mapFirestoreUser(uid, profile);
    },

    async updateUserProfile(uid, updates) {
      if (!init() || !uid) return false;
      await db.collection("users").doc(uid).set(updates, { merge: true });
      return true;
    },

    async setOffline(uid) {
      if (!db || !uid) return;
      try { await db.collection("users").doc(uid).update({ isOnline: false }); } catch (_) {}
    },

    async deleteUserAccount(uid) {
      if (!init() || !uid) return false;
      const fsSnap = await db.collection("friendships").where("uids", "array-contains", uid).get();
      const batch = db.batch();
      fsSnap.forEach(d => batch.delete(d.ref));
      batch.delete(db.collection("users").doc(uid));
      await batch.commit();
      return true;
    },

    // ---- TRAINING: TRAININGSPLÄNE ----
    subscribeTrainingPlans(currentUser, onUpdate) {
      if (!init()) return () => {};
      let globalPlans = [];
      let userPlans = [];

      const emit = () => {
        const merged = new Map();
        globalPlans.forEach(p => merged.set(p.id, p));
        userPlans.forEach(p => merged.set(p.id, p));
        onUpdate(Array.from(merged.values()));
      };

      const u1 = db.collection("training_plans").onSnapshot(
        snap => {
          globalPlans = [];
          snap.forEach(doc => globalPlans.push(mapTrainingPlan(doc.id, doc.data(), currentUser)));
          emit();
        },
        err => console.warn("training_plans listener:", err)
      );
      trackUnsub(u1);

      let u2 = () => {};
      if (currentUser && currentUser.uid && !currentUser.isGuest) {
        u2 = db.collection("users").doc(currentUser.uid).collection("training_plans").onSnapshot(
          snap => {
            userPlans = [];
            snap.forEach(doc => {
              const p = mapTrainingPlan(doc.id, doc.data(), currentUser);
              p.isMine = true;
              userPlans.push(p);
            });
            emit();
          },
          () => {}
        );
        trackUnsub(u2);
      }

      return () => { u1(); u2(); };
    },

    async saveTrainingPlan(plan, currentUser) {
      if (!init()) throw new Error("Cloud nicht verbunden");
      const id = String(plan.id || Date.now());
      const exercisesJson = serializeExercisesJson(plan.exercises);
      const docData = {
        id: id,
        name: plan.name,
        category: plan.group || "Ganzkörper",
        description: plan.description || ("Erstellt von " + (currentUser ? currentUser.view_username : "Mitglied")),
        exercisesJson: exercisesJson,
        creatorName: currentUser ? currentUser.view_username : "Mitglied",
        creatorUid: currentUser ? currentUser.uid : "",
        warmupMinutes: 5,
        cooldownMinutes: 5,
        restBasicSeconds: 120,
        restIsoSeconds: 60,
        lastUpdated: global.firebase.firestore.FieldValue.serverTimestamp()
      };
      await db.collection("training_plans").doc(id).set(docData, { merge: true });
      if (currentUser && currentUser.uid && !currentUser.isGuest) {
        try {
          await db.collection("users").doc(currentUser.uid).set({
            ownTrainingPlans: global.firebase.firestore.FieldValue.arrayUnion(id),
            savedTrainingPlans: global.firebase.firestore.FieldValue.arrayUnion(id)
          }, { merge: true });
        } catch (_) {}
      }
      return mapTrainingPlan(id, docData, currentUser);
    },

    async toggleSavePlan(uid, planId, currentlySaved) {
      if (!init() || !uid) return;
      const op = currentlySaved
        ? global.firebase.firestore.FieldValue.arrayRemove(String(planId))
        : global.firebase.firestore.FieldValue.arrayUnion(String(planId));
      await db.collection("users").doc(uid).set({
        savedTrainingPlans: op,
        subscribedTrainingPlans: op
      }, { merge: true });
    },

    async deleteTrainingPlan(uid, planId) {
      if (!init()) return;
      const id = String(planId);
      await db.collection("training_plans").doc(id).delete();
      if (uid) {
        try {
          await db.collection("users").doc(uid).set({
            ownTrainingPlans: global.firebase.firestore.FieldValue.arrayRemove(id),
            savedTrainingPlans: global.firebase.firestore.FieldValue.arrayRemove(id),
            subscribedTrainingPlans: global.firebase.firestore.FieldValue.arrayRemove(id)
          }, { merge: true });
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
                volume: Number(d.totalVolume || d.volume || 0)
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
        totalVolume: Number(log.volume || 0)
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
            const d = doc.data();
            const uids = Array.isArray(d.participantUids) ? d.participantUids : [];
            list.push({
              id: doc.id,
              title: d.title || d.name || "Wettkampf",
              studio: d.studio || d.studioName || "Alle Studios",
              info: d.description || d.info || "",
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
            const d = doc.data();
            const uids = Array.isArray(d.participantUids) ? d.participantUids : [];
            const maxP = Number(d.maxParticipants || 20);
            const curP = typeof d.participants === "number" ? d.participants : uids.length;
            const free = Math.max(0, maxP - curP);
            list.push({
              id: doc.id,
              title: d.title || d.name || "Kurs",
              studio: d.studio || d.studioName || "FitnessKing",
              time: d.time || d.schedule || "",
              trainer: d.instructor || d.trainer || "Coach",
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
    subscribeFriendships(myUid, callbacks) {
      if (!init() || !myUid) return () => {};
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
              .sort((a, b) => a.view_username.localeCompare(b.view_username));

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

            list.sort((a, b) => b.timestamp - a.timestamp);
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

    subscribeChatMessages(type, chatId, myUid, mySaveUsername, onUpdate) {
      if (!init() || !chatId) return () => {};
      const col = type === "group" ? "groups" : "direct_chats";
      return db.collection(col).doc(chatId).collection("messages")
        .orderBy("timestamp", "asc")
        .onSnapshot(
          snap => {
            const msgs = [];
            snap.forEach(doc => {
              const d = doc.data();
              const isMe = d.senderUid === myUid || (mySaveUsername && d.sender === mySaveUsername);
              msgs.push({
                id: doc.id,
                from: isMe ? "me" : "other",
                sender: d.sender || "",
                text: d.text || (Array.isArray(d.mediaUrls) && d.mediaUrls.length ? "📷 Medium" : ""),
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

    async sendDirectMessage(myUser, targetUser, text) {
      if (!init() || !myUser || !targetUser) throw new Error("Cloud nicht verbunden");
      const chatId = sortedPairId(myUser.uid, targetUser.uid);
      const nowMs = Date.now();
      const FV = global.firebase.firestore.FieldValue;

      const msg = {
        sender: myUser.save_username,
        senderUid: myUser.uid,
        text: text,
        timestamp: nowMs,
        status: 1,
        mediaUrls: []
      };

      await db.collection("direct_chats").doc(chatId).collection("messages").add(msg);

      const summary = {
        lastUpdate: FV.serverTimestamp(),
        uids: [myUser.uid, targetUser.uid],
        users: [myUser.save_username, targetUser.save_username || ""],
        lastMessageText: text,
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

    async sendGroupMessage(myUser, groupId, text) {
      if (!init() || !myUser || !groupId) throw new Error("Cloud nicht verbunden");
      const nowMs = Date.now();
      const FV = global.firebase.firestore.FieldValue;

      await db.collection("groups").doc(groupId).collection("messages").add({
        sender: myUser.save_username,
        senderUid: myUser.uid,
        text: text,
        timestamp: nowMs,
        status: 1,
        mediaUrls: []
      });

      const doc = await db.collection("groups").doc(groupId).get();
      const members = (doc.exists && Array.isArray(doc.data().memberUids)) ? doc.data().memberUids : [];
      const summary = {
        lastUpdate: FV.serverTimestamp(),
        lastMessageText: text,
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
