/**
 * FitnessKind Inhalt-Editor Pro-Tools:
 *  1. Interaktiver Banner-Zuschnitt & Skalierer (Android CardTip 16:8 / WebApp Breit 21:9 / 1:1)
 *  2. KI-Analyse-Modus (Werte automatisch aus Rohtext/Flyer erkennen & strukturiert eintragen – lokal & optional mit Gemini API)
 *  3. Mehrfach-Bearbeitung (Batch-Editor: mehrere Inhalte pro Bereich gleichzeitig bearbeiten, duplizieren & speichern)
 */
(function (global) {
  "use strict";

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // =========================================================================
  // 1. BANNER ZUSCHNEIDEN & SKALIEREN (Interaktives Modal)
  // =========================================================================
  function openBannerCropperModal(opts) {
    const o = opts || {};
    const existing = document.getElementById("acCropModalOverlay");
    if (existing) existing.remove();

    const PRESETS = {
      android: { label: "Android Banner (16:8)", w: 960, h: 480, ratio: "16 / 8" },
      webapp: { label: "WebApp Breit (21:9)", w: 1050, h: 450, ratio: "21 / 9" },
      square: { label: "Quadrat / Kachel (1:1)", w: 720, h: 720, ratio: "1 / 1" }
    };

    let currentSrc = String(o.imageUrl || "").trim();
    let presetKey = o.preset && PRESETS[o.preset] ? o.preset : "android";
    let fit = "cover";
    let zoom = 1;
    let posX = 50;
    let posY = 50;
    let bgColor = "#14141c";
    let isGif = /^data:image\/gif/i.test(currentSrc) || /\.gif(\?|$)/i.test(currentSrc);

    const overlay = document.createElement("div");
    overlay.id = "acCropModalOverlay";
    overlay.className = "ac-enlarged-overlay";
    overlay.innerHTML = `
      <div class="ac-crop-shell" role="dialog" aria-modal="true" aria-label="Banner zuschneiden & skalieren">
        <div class="ac-enlarged-bar">
          <div class="ac-enlarged-title">
            <strong>✂ Banner zuschneiden &amp; skalieren${o.title ? " · " + esc(o.title) : ""}</strong>
          </div>
          <div class="ac-crop-presets">
            ${Object.keys(PRESETS).map(k => `
              <button type="button" class="ac-exp-tab${k === presetKey ? " active" : ""}" data-cp="${k}">${esc(PRESETS[k].label)}</button>
            `).join("")}
          </div>
          <button type="button" class="wb-crop-close-x" id="acCropCloseBtn" aria-label="Schließen">×</button>
        </div>

        <div class="ac-crop-body">
          <div class="ac-crop-stage-col">
            <div class="ac-crop-hint">💡 Bild direkt mit der Maus ziehen oder Regler nutzen, um den perfekten Ausschnitt festzulegen.</div>
            <div class="ac-crop-frame-wrap">
              <div class="ac-crop-frame" id="acCropFrame" style="aspect-ratio:${PRESETS[presetKey].ratio};background:${bgColor};">
                <img id="acCropImg" alt="Banner Vorschau" style="${currentSrc ? "" : "display:none;"}">
                <div class="ac-crop-empty" id="acCropEmpty" style="${currentSrc ? "display:none;" : ""}">
                  <span>🖼️ Noch kein Bild geladen</span>
                  <small>Lade rechts ein Bild oder GIF hoch oder füge eine URL ein.</small>
                </div>
                <div class="ac-crop-grid-overlay" aria-hidden="true"></div>
              </div>
            </div>
            <div class="ac-crop-gif-note" id="acCropGifNote" style="display:${isGif ? "block" : "none"};">
              🎞️ Animiertes GIF erkannt – die Animation bleibt beim Übernehmen vollständig erhalten!
            </div>
          </div>

          <div class="ac-crop-ctrl-col">
            <div class="wb-field">
              <label>Bild / GIF direkt wählen</label>
              <label class="ac-upload-drop">
                <span>📤 Datei vom Gerät laden (JPG, PNG, WEBP, GIF)</span>
                <input type="file" id="acCropFileInput" accept="image/*" style="display:none;">
              </label>
            </div>
            <div class="wb-field">
              <label>Oder Bild-URL</label>
              <input type="text" id="acCropUrlInput" placeholder="https://..." value="${currentSrc.startsWith("data:") ? "" : esc(currentSrc)}">
            </div>

            <div class="ac-crop-mode-row">
              <button type="button" class="ac-exp-tab active" data-cfit="cover">Ausfüllen</button>
              <button type="button" class="ac-exp-tab" data-cfit="contain">Komplett einpassen</button>
            </div>

            <div class="wb-field">
              <label>Zoom: <strong id="acCropZoomLbl">100 %</strong></label>
              <input type="range" id="acCropZoom" min="100" max="300" step="2" value="100">
            </div>
            <div class="wb-field">
              <label>Horizontal (X): <strong id="acCropXLbl">50 %</strong></label>
              <input type="range" id="acCropX" min="0" max="100" step="1" value="50">
            </div>
            <div class="wb-field">
              <label>Vertikal (Y): <strong id="acCropYLbl">50 %</strong></label>
              <input type="range" id="acCropY" min="0" max="100" step="1" value="50">
            </div>
            <div class="wb-field" id="acCropBgField" style="display:none;">
              <label>Hintergrundfarbe (bei Einpassen)</label>
              <input type="color" id="acCropBg" value="${bgColor}">
            </div>

            <div class="ac-crop-actions">
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="acCropResetBtn">↺ Zurücksetzen</button>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acCropApplyBtn">✓ Zuschneiden &amp; übernehmen</button>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const frameEl = document.getElementById("acCropFrame");
    const imgEl = document.getElementById("acCropImg");
    const emptyEl = document.getElementById("acCropEmpty");
    const gifNote = document.getElementById("acCropGifNote");

    function updatePreview() {
      const p = PRESETS[presetKey];
      frameEl.style.aspectRatio = p.ratio;
      frameEl.style.background = bgColor;
      document.getElementById("acCropZoomLbl").textContent = Math.round(zoom * 100) + " %";
      document.getElementById("acCropXLbl").textContent = Math.round(posX) + " %";
      document.getElementById("acCropYLbl").textContent = Math.round(posY) + " %";
      document.getElementById("acCropBgField").style.display = fit === "contain" ? "block" : "none";
      if (gifNote) gifNote.style.display = isGif ? "block" : "none";

      if (currentSrc) {
        if (imgEl.getAttribute("src") !== currentSrc) imgEl.src = currentSrc;
        imgEl.style.display = "block";
        emptyEl.style.display = "none";
        imgEl.style.objectFit = fit;
        imgEl.style.objectPosition = `${posX}% ${posY}%`;
        imgEl.style.transformOrigin = `${posX}% ${posY}%`;
        imgEl.style.transform = zoom !== 1 ? `scale(${zoom})` : "none";
      } else {
        imgEl.style.display = "none";
        emptyEl.style.display = "flex";
      }
    }

    // Drag zum Verschieben im Vorschaubild
    let dragStart = null;
    frameEl.addEventListener("pointerdown", e => {
      if (!currentSrc) return;
      dragStart = { x: e.clientX, y: e.clientY, px: posX, py: posY };
      frameEl.setPointerCapture?.(e.pointerId);
    });
    frameEl.addEventListener("pointermove", e => {
      if (!dragStart) return;
      const r = frameEl.getBoundingClientRect();
      const dx = ((e.clientX - dragStart.x) / Math.max(80, r.width)) * 100;
      const dy = ((e.clientY - dragStart.y) / Math.max(80, r.height)) * 100;
      posX = Math.max(0, Math.min(100, dragStart.px - dx));
      posY = Math.max(0, Math.min(100, dragStart.py - dy));
      document.getElementById("acCropX").value = String(Math.round(posX));
      document.getElementById("acCropY").value = String(Math.round(posY));
      updatePreview();
    });
    frameEl.addEventListener("pointerup", () => { dragStart = null; });

    overlay.querySelectorAll("[data-cp]").forEach(btn => {
      btn.addEventListener("click", () => {
        presetKey = btn.getAttribute("data-cp");
        overlay.querySelectorAll("[data-cp]").forEach(b => b.classList.toggle("active", b === btn));
        updatePreview();
      });
    });
    overlay.querySelectorAll("[data-cfit]").forEach(btn => {
      btn.addEventListener("click", () => {
        fit = btn.getAttribute("data-cfit");
        overlay.querySelectorAll("[data-cfit]").forEach(b => b.classList.toggle("active", b === btn));
        updatePreview();
      });
    });

    document.getElementById("acCropZoom").addEventListener("input", e => { zoom = Number(e.target.value) / 100; updatePreview(); });
    document.getElementById("acCropX").addEventListener("input", e => { posX = Number(e.target.value); updatePreview(); });
    document.getElementById("acCropY").addEventListener("input", e => { posY = Number(e.target.value); updatePreview(); });
    document.getElementById("acCropBg").addEventListener("input", e => { bgColor = e.target.value; updatePreview(); });

    document.getElementById("acCropUrlInput").addEventListener("input", e => {
      currentSrc = e.target.value.trim();
      isGif = /\.gif(\?|$)/i.test(currentSrc);
      updatePreview();
    });

    document.getElementById("acCropFileInput").addEventListener("change", e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      isGif = /gif/i.test(f.type || "") || /\.gif$/i.test(f.name || "");
      const reader = new FileReader();
      reader.onload = () => {
        currentSrc = String(reader.result || "");
        zoom = 1; posX = 50; posY = 50;
        document.getElementById("acCropZoom").value = "100";
        document.getElementById("acCropX").value = "50";
        document.getElementById("acCropY").value = "50";
        updatePreview();
      };
      reader.readAsDataURL(f);
    });

    document.getElementById("acCropResetBtn").addEventListener("click", () => {
      zoom = 1; posX = 50; posY = 50; fit = "cover";
      document.getElementById("acCropZoom").value = "100";
      document.getElementById("acCropX").value = "50";
      document.getElementById("acCropY").value = "50";
      overlay.querySelectorAll("[data-cfit]").forEach(b => b.classList.toggle("active", b.getAttribute("data-cfit") === "cover"));
      updatePreview();
    });

    const closeModal = () => {
      window.removeEventListener("keydown", onEsc);
      overlay.remove();
    };
    const onEsc = e => { if (e.key === "Escape") closeModal(); };
    window.addEventListener("keydown", onEsc);
    document.getElementById("acCropCloseBtn").addEventListener("click", closeModal);
    overlay.addEventListener("click", e => { if (e.target === overlay) closeModal(); });

    // Rendert den exakten Ausschnitt als Cloud-optimiertes Bild (oder lädt große GIFs direkt in die Cloud ohne Größenlimit!)
    document.getElementById("acCropApplyBtn").addEventListener("click", async () => {
      if (!currentSrc) {
        closeModal();
        return;
      }
      if (isGif) {
        const applyBtn = document.getElementById("acCropApplyBtn");
        let finalGifUrl = currentSrc;
        if (currentSrc.startsWith("data:") && currentSrc.length > 620000 && global.FKCloud && typeof global.FKCloud.uploadBannerMedia === "function") {
          if (applyBtn) { applyBtn.disabled = true; applyBtn.textContent = "GIF wird in Cloud geladen…"; }
          try {
            const up = await global.FKCloud.uploadBannerMedia(currentSrc, "app");
            if (up && up.via === "firebase_storage" && up.url) finalGifUrl = up.url;
            else if (up && up.previewUrl) finalGifUrl = up.previewUrl;
          } catch (_) {}
        }
        if (typeof o.onApply === "function") o.onApply(finalGifUrl);
        closeModal();
        return;
      }
      const p = PRESETS[presetKey];
      const probe = new Image();
      probe.crossOrigin = "anonymous";
      probe.onload = () => {
        try {
          const cv = document.createElement("canvas");
          cv.width = p.w;
          cv.height = p.h;
          const ctx = cv.getContext("2d");
          ctx.fillStyle = bgColor || "#14141c";
          ctx.fillRect(0, 0, cv.width, cv.height);

          const iw = probe.naturalWidth || p.w;
          const ih = probe.naturalHeight || p.h;
          const baseScale = fit === "contain"
            ? Math.min(cv.width / iw, cv.height / ih)
            : Math.max(cv.width / iw, cv.height / ih);
          const drawScale = baseScale * zoom;
          const dw = iw * drawScale;
          const dh = ih * drawScale;
          const dx = (cv.width - dw) * (posX / 100);
          const dy = (cv.height - dh) * (posY / 100);
          ctx.drawImage(probe, dx, dy, dw, dh);

          let out = cv.toDataURL("image/jpeg", 0.84);
          if (out.length > 360000) out = cv.toDataURL("image/jpeg", 0.68);
          if (typeof o.onApply === "function") o.onApply(out);
        } catch (_) {
          // CORS-Fallback bei externen URLs
          if (typeof o.onApply === "function") o.onApply(currentSrc);
        }
        closeModal();
      };
      probe.onerror = () => {
        if (typeof o.onApply === "function") o.onApply(currentSrc);
        closeModal();
      };
      probe.src = currentSrc;
    });

    updatePreview();
  }

  // =========================================================================
  // 2. KI-ANALYSE-MODUS (Werte aus Text/Flyer erkennen & richtig eintragen)
  // =========================================================================
  function parseGermanNumber(str) {
    if (!str) return null;
    const m = String(str).match(/(\d+(?:[.,]\d{1,2})?)/);
    if (!m) return null;
    return Number(m[1].replace(",", "."));
  }

  function parseGermanDateToIso(str) {
    if (!str) return "";
    const m = String(str).match(/(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);
    if (!m) return "";
    const d = m[1].padStart(2, "0");
    const mo = m[2].padStart(2, "0");
    let y = m[3];
    if (y.length === 2) y = "20" + y;
    return `${y}-${mo}-${d}`;
  }

  function detectCategoryScore(text) {
    const t = String(text || "").toLowerCase();
    const scores = {
      memberships: 0,
      courses: 0,
      challenges: 0,
      studios: 0,
      plans: 0,
      dashboard: 0,
      news: 1
    };

    if (/€|eur|monat|tarif|mitgliedschaft|startpaket|laufzeit|kündbar|rabatt|gratis/.test(t)) scores.memberships += 5;
    if (/startpaket|laufzeit|monatlich|vertrag/.test(t)) scores.memberships += 4;

    if (/kurs|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|trainer|plätze|teilnehmer|hiit|yoga|zumba|pilates|cycling|spinning|rückenfit|bodypump/.test(t)) scores.courses += 6;
    if (/\b\d{1,2}:\d{2}\b/.test(t) && /montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|trainer|kurs/.test(t)) scores.courses += 4;

    if (/wettkampf|challenge|gewinn|belohnung|schwierigkeit|leicht|mittel|schwer|punkte|platz 1|teilnehmen/.test(t)) scores.challenges += 7;

    if (/öffnungszeit|adresse|straße|str\.|plz|telefon|tel\.|auslastung|besucht|standort|filiale/.test(t)) scores.studios += 7;

    if (/trainingsplan|übung|sätze|wiederhol|warmup|aufwärmen|cooldown|pause|sekunden|bankdrücken|kniebeug|latzug|kreuzheben|push|pull|ganzkörper/.test(t)) scores.plans += 7;

    if (/tipp des tages|tagestipp|gutschein|community-hinweis|training-banner/.test(t)) scores.dashboard += 6;

    if (/aktion|neuigkeit|news|banner|ankündigung|event|sommer|winter|neujahr|opening/.test(t)) scores.news += 3;

    let best = "news";
    let bestVal = -1;
    Object.keys(scores).forEach(k => {
      if (scores[k] > bestVal) { bestVal = scores[k]; best = k; }
    });
    return { category: best, scores };
  }

  function extractMembershipItem(block) {
    const lines = block.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const full = block;
    const starterM = full.match(/startpaket[^0-9]*(\d+(?:[.,]\d{1,2})?)/i);
    const durM = full.match(/(\d+)\s*(?:monate|mon\.|m\b)(?:\s*laufzeit|\s*mindest)/i) || full.match(/laufzeit[^0-9]*(\d+)/i);
    const discGratisM = full.match(/(\d+)\s*(?:monate|mon\.)\s*(?:gratis|kostenlos|frei)/i);
    const discPriceM = full.match(/(\d+)\s*(?:monate|mon\.)\s*(?:für|à|nur)\s*(\d+(?:[.,]\d{1,2})?)\s*€/i);

    // Hauptpreis (nicht Startpaket und nicht Rabattpreis)
    let price = 0;
    const priceDirect = full.match(/(?:monatspreis|preis|mtl\.|monatlich|ab|nur)[^0-9\n]{0,12}(\d+(?:[.,]\d{1,2})?)\s*€(?:\s*\/\s*mon)?/i)
      || full.match(/(\d+(?:[.,]\d{1,2})?)\s*€\s*(?:\/|\s*pro)?\s*(?:monat|mtl|m\b)/i)
      || full.match(/(\d+(?:[.,]\d{1,2})?)\s*€/);
    if (priceDirect) price = parseGermanNumber(priceDirect[1]) || 0;

    const dates = full.match(/\d{1,2}\.\d{1,2}\.\d{2,4}/g) || [];
    const promoM = full.match(/(?:aktion|promo|angebot)\s*[:\-]\s*([^\n]+)/i);

    // Name = erste sinnvolle Zeile ohne reinen Preis
    let name = lines[0] || "Neuer Tarif";
    name = name.replace(/^(?:tarif|vertrag|mitgliedschaft)\s*[:\-]\s*/i, "").replace(/\s*[-–|]\s*\d+[.,]?\d*\s*€.*$/i, "").trim();
    if (!name) name = "Neuer Tarif";

    // Leistungen = Bullet-Zeilen oder Zeilen mit typischen Studio-Leistungen
    const serviceLines = lines.slice(1).filter(l =>
      /^[-•*✓+]|inkl|zugang|kurs|getränk|sauna|solarium|24\/7|studio|vibrat|trainer|app|wellness/i.test(l)
    ).map(l => l.replace(/^[-•*✓+\s]+/, "").trim());

    return {
      name,
      promotionName: promoM ? promoM[1].trim() : (discGratisM ? `${discGratisM[1]} Monate gratis` : ""),
      price,
      starterPackagePrice: starterM ? (parseGermanNumber(starterM[1]) || 0) : 19,
      minDuration: durM ? Number(durM[1]) : 12,
      discountedMonthsCount: discGratisM ? Number(discGratisM[1]) : (discPriceM ? Number(discPriceM[1]) : 0),
      discountedPrice: discGratisM ? 0 : (discPriceM ? (parseGermanNumber(discPriceM[2]) || 0) : 0),
      validFrom: dates[0] || "",
      validUntil: dates[1] || "",
      isActive: true,
      services: serviceLines.join("\n")
    };
  }

  function extractCourseItem(block) {
    const lines = block.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const full = block;
    const dayM = full.match(/\b(Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag)\b/i);
    const timeM = full.match(/(\d{1,2}:\d{2}(?:\s*[-–]\s*\d{1,2}:\d{2})?)/);
    const trainerM = full.match(/(?:trainer(?:in)?|coach|mit)\s*[:\-]?\s*([A-ZÄÖÜ][a-zäöüß]+(?:\s+[A-ZÄÖÜ][a-zäöüß.]+)?)/i);
    const studioM = full.match(/(?:studio|ort|standort)\s*[:\-]?\s*([A-ZÄÖÜ][a-zäöüß\- ]{2,25})/i)
      || full.match(/\b(Bergheim|Euskirchen|Lohmar|Bendorf|Koblenz|Mühlheim-Kärlich)\b/i);
    const maxM = full.match(/(?:max\.?|maximal)?\s*(\d{1,3})\s*(?:plätze|teilnehmer|pers)/i);

    let title = (lines[0] || "Neuer Kurs")
      .replace(/^(?:kurs)\s*[:\-]\s*/i, "")
      .replace(/\b(Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag)\b.*/i, "")
      .replace(/\d{1,2}:\d{2}.*/, "")
      .replace(/[-–|·,:\s]+$/, "")
      .trim();
    if (!title) title = lines[0] || "Neuer Kurs";

    const dayNorm = dayM ? (dayM[1].charAt(0).toUpperCase() + dayM[1].slice(1).toLowerCase()) : "Montag";
    return {
      title,
      dayOfWeek: dayNorm,
      time: timeM ? timeM[1].trim() : "18:00",
      trainer: trainerM ? trainerM[1].trim() : "",
      studio: studioM ? studioM[1].trim() : "Bergheim",
      maxParticipants: maxM ? Number(maxM[1]) : 20,
      description: lines.length > 1 ? lines.slice(1).join(" ") : full
    };
  }

  function extractChallengeItem(block) {
    const lines = block.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const full = block;
    const diffM = full.match(/\b(Leicht|Mittel|Schwer)\b/i);
    const dates = full.match(/\d{1,2}\.\d{1,2}\.\d{2,4}/g) || [];
    const rewardM = full.match(/(?:gewinn|preis|belohnung)\s*[:\-]\s*([^\n]+)/i);
    return {
      title: (lines[0] || "Neue Challenge").replace(/^(?:challenge|wettkampf)\s*[:\-]\s*/i, "").trim(),
      difficulty: diffM ? (diffM[1].charAt(0).toUpperCase() + diffM[1].slice(1).toLowerCase()) : "Mittel",
      startDate: dates[0] || "",
      endDate: dates[1] || "",
      reward: rewardM ? rewardM[1].trim() : "",
      description: lines.slice(1).join("\n") || full
    };
  }

  function extractStudioItem(block) {
    const lines = block.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const full = block;
    const occM = full.match(/\b(wenig besucht|gut besucht|stark besucht|voll)\b/i);
    const phoneM = full.match(/(?:\+49|0)[0-9\s\/\-]{6,18}/);
    const hoursM = full.match(/(?:öffnungszeiten|geöffnet)\s*[:\-]?\s*([^\n]+)/i) || full.match(/(Mo[^\n]*\d{1,2}:\d{2}[^\n]*)/i);
    const addrM = full.match(/(?:adresse|standort)\s*[:\-]\s*([^\n]+)/i) || full.match(/([A-ZÄÖÜ][a-zäöüß\-]+(?:straße|str\.|weg|platz|allee)\s*\d+[^\n]*)/i);
    return {
      name: (lines[0] || "FitnessKind Studio").replace(/^(?:studio)\s*[:\-]\s*/i, "").trim(),
      occupancy: occM ? occM[1].toLowerCase() : "gut besucht",
      address: addrM ? addrM[1].trim() : "",
      phone: phoneM ? phoneM[0].trim() : "",
      openingHours: hoursM ? hoursM[1].trim() : "Mo–So: 06:00 – 23:00"
    };
  }

  function extractPlanItem(block) {
    const lines = block.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const full = block;
    const warmM = full.match(/(?:warmup|aufwärmen)[^0-9]*(\d+)/i);
    const coolM = full.match(/(?:cooldown|abwärmen)[^0-9]*(\d+)/i);
    const restM = full.match(/(?:pause)[^0-9]*(\d+)/i);
    const catM = full.match(/\b(Ganzkörper|Push-Pull|Oberkörper|Unterkörper|Kraft|Abnehmen|Muskelaufbau|Cardio|Einsteiger)\b/i);

    const exercises = [];
    lines.slice(1).forEach(line => {
      const exM = line.match(/^[-•*\d.)\s]*([A-Za-zÄÖÜäöüß0-9\-\/ ]{3,40}?)(?:\s*[:\-]?\s*(\d+)\s*[x×]\s*(\d+(?:-\d+)?))?(?:\s+(\d+)\s*kg)?$/i);
      if (exM && !/warmup|aufwärmen|cooldown|pause|kategorie|studio/i.test(line)) {
        const cleanName = exM[1].trim();
        if (cleanName.length >= 3) {
          exercises.push({
            name: cleanName,
            sets: exM[2] ? Number(exM[2]) : 3,
            reps: exM[3] ? String(exM[3]) : "12",
            weight: exM[4] ? Number(exM[4]) : 0
          });
        }
      }
    });

    return {
      name: (lines[0] || "Neuer Trainingsplan").replace(/^(?:trainingsplan|plan)\s*[:\-]\s*/i, "").trim(),
      category: catM ? catM[1] : "Ganzkörper",
      creatorName: "FitnessKind Studio",
      location: "Alle Studios",
      warmupMinutes: warmM ? Number(warmM[1]) : 5,
      cooldownMinutes: coolM ? Number(coolM[1]) : 5,
      restBasicSeconds: restM ? Number(restM[1]) : 120,
      description: lines.length > 1 ? lines[1] : "",
      exercisesJson: JSON.stringify(exercises)
    };
  }

  function extractNewsItem(block) {
    const lines = block.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const full = block;
    let theme = "Gym";
    if (/aktion|rabatt|gratis|angebot|sale|sparen|prozent|%/i.test(full)) theme = "Aktion";
    else if (/ernährung|protein|wasser|shake|essen|kcal|rezept/i.test(full)) theme = "Ernährung";
    else if (/motivation|ziel|dranbleiben|mindset|erfolg/i.test(full)) theme = "Motivation";
    else if (/community|event|party|freunde|gemeinsam/i.test(full)) theme = "Community";

    const dates = full.match(/\d{1,2}\.\d{1,2}\.\d{2,4}/g) || [];
    return {
      title: (lines[0] || "Neue Studio-Aktion").replace(/^(?:titel|news|banner)\s*[:\-]\s*/i, "").trim(),
      content: lines.slice(1).join("\n") || full,
      theme,
      startIso: dates[0] ? parseGermanDateToIso(dates[0]) : "",
      endIso: dates[1] ? parseGermanDateToIso(dates[1]) : "",
      isActive: true
    };
  }

  function analyzeLocalSmart(rawText, forcedCategory) {
    const clean = String(rawText || "").trim();
    const detected = detectCategoryScore(clean);
    const category = (forcedCategory && forcedCategory !== "auto") ? forcedCategory : detected.category;

    // Mehrere Einträge erkennen (getrennt durch Leerzeilen, "---" oder zeilenweise Kurse)
    let blocks = clean.split(/\n\s*---+\s*\n|\n{2,}/).map(s => s.trim()).filter(Boolean);
    if (category === "courses" && blocks.length === 1) {
      const courseLines = clean.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      const dayLines = courseLines.filter(l => /\b(Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag)\b/i.test(l));
      if (dayLines.length >= 2) blocks = dayLines;
    }

    const items = [];
    blocks.forEach(b => {
      if (category === "memberships") items.push(extractMembershipItem(b));
      else if (category === "courses") items.push(extractCourseItem(b));
      else if (category === "challenges") items.push(extractChallengeItem(b));
      else if (category === "studios") items.push(extractStudioItem(b));
      else if (category === "plans") items.push(extractPlanItem(b));
      else if (category === "dashboard") {
        const ls = b.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        items.push({
          tipOfTheDayTitle: ls[0] || "🔥 Tipp des Tages",
          tipOfTheDayContent: ls.slice(1).join("\n") || b
        });
      } else {
        items.push(extractNewsItem(b));
      }
    });

    return {
      source: "Lokale Smart-Analyse",
      category,
      items
    };
  }

  async function analyzeWithOptionalGemini(rawText, imageDataUrl, forcedCategory) {
    const apiKey = (localStorage.getItem("fk_wb_ai_key") || "").trim();
    if (!apiKey) return analyzeLocalSmart(rawText, forcedCategory);

    try {
      const prompt = `Du bist der FitnessKind KI-Inhalts-Assistent. Analysiere den folgenden Text/Flyer und extrahiere strukturierte Daten als reines JSON (ohne Markdown-Codeblock).
Erlaubte Kategorien ("category"): "news", "dashboard", "courses", "challenges", "memberships", "studios", "plans".
${forcedCategory && forcedCategory !== "auto" ? `Nutze zwingend category="${forcedCategory}".` : "Erkenne automatisch die passendste Kategorie."}
Gib exakt dieses JSON-Schema zurück:
{
  "category": "...",
  "items": [
    // Je nach category passende Felder:
    // news: { "title", "content", "theme" ("Gym"|"Ernährung"|"Motivation"|"Community"|"Aktion"), "startIso" ("YYYY-MM-DD"), "endIso", "isActive": true }
    // memberships: { "name", "promotionName", "price" (Zahl), "starterPackagePrice" (Zahl), "minDuration" (Zahl Monate), "discountedMonthsCount" (Zahl), "discountedPrice" (Zahl), "validFrom", "validUntil", "isActive": true, "services" (Zeilenumbruch-getrennt) }
    // courses: { "title", "dayOfWeek" ("Montag".."Sonntag"), "time", "trainer", "studio", "maxParticipants" (Zahl), "description" }
    // challenges: { "title", "difficulty" ("Leicht"|"Mittel"|"Schwer"), "startDate", "endDate", "reward", "description" }
    // studios: { "name", "occupancy" ("wenig besucht"|"gut besucht"|"stark besucht"|"voll"), "address", "phone", "openingHours" }
    // plans: { "name", "category", "creatorName", "location", "warmupMinutes", "cooldownMinutes", "restBasicSeconds", "description", "exercisesJson" (JSON-Array-String aus {name,sets,reps,weight}) }
    // dashboard: { "tipOfTheDayTitle", "tipOfTheDayContent" }
  ]
}
Eingabe:
${rawText || "(Siehe hochgeladenes Bild)"}`;

      const parts = [{ text: prompt }];
      if (imageDataUrl && imageDataUrl.startsWith("data:image/")) {
        const m = imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        if (m) parts.push({ inline_data: { mime_type: m[1], data: m[2] } });
      }

      const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts }] })
      });
      if (!resp.ok) throw new Error("Gemini HTTP " + resp.status);
      const json = await resp.json();
      const rawOut = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      const cleaned = rawOut.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
      const parsed = JSON.parse(cleaned);
      if (parsed && parsed.category && Array.isArray(parsed.items) && parsed.items.length) {
        return { source: "Google Gemini KI", category: parsed.category, items: parsed.items };
      }
    } catch (_) {
      // Nahtloser Fallback auf die lokale Smart-Analyse
    }
    return analyzeLocalSmart(rawText, forcedCategory);
  }

  // =========================================================================
  // 3. MEHRFACH-BEARBEITUNG (BATCH-EDITOR PRO BEREICH)
  // =========================================================================
  function renderBatchEditorPane(pane, ctx) {
    const { cat, meta, items, onSaveAll, onExitBatch, onOpenCropper, onLiveChange } = ctx;
    // Arbeitskopie aller Einträge
    let rows = items.map(x => Object.assign({}, x));

    function createEmptyRow() {
      if (cat === "news") return { id: "", title: "", content: "", theme: "Aktion", imageUrl: "", isActive: true, startTime: 0, endTime: 0 };
      if (cat === "courses") return { docId: "", title: "", dayOfWeek: "Montag", time: "18:00", trainer: "", studio: "Bergheim", maxParticipants: 20, imageUrl: "", description: "" };
      if (cat === "challenges") return { docId: "", title: "", difficulty: "Mittel", startDate: "", endDate: "", reward: "", imageUrl: "", description: "" };
      if (cat === "memberships") return { docId: "", name: "", promotionName: "", price: 29.9, starterPackagePrice: 19, minDuration: 12, discountedMonthsCount: 0, discountedPrice: 0, isActive: true, services: "" };
      if (cat === "studios") return { docId: "", name: "", occupancy: "gut besucht", address: "", phone: "", openingHours: "Mo–So: 06:00 – 23:00" };
      if (cat === "plans") return { docId: "", name: "", category: "Ganzkörper", creatorName: "FitnessKind Studio", location: "Alle Studios", warmupMinutes: 5, cooldownMinutes: 5, restBasicSeconds: 120, description: "", exercisesJson: "[]" };
      return {};
    }

    if (!rows.length) rows.push(createEmptyRow());

    function draw() {
      pane.innerHTML = `
        <div class="ac-pane-head">
          <div>
            <h3>📚 ${esc(meta.label)} – Mehrere Inhalte gleichzeitig bearbeiten</h3>
            <p>Bearbeite alle <strong>${rows.length}</strong> Einträge direkt untereinander und speichere sie mit einem Klick in der Cloud.</p>
          </div>
          <div class="ac-batch-head-btns">
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="acBatchExitBtn">Einzel-Ansicht</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="acBatchAddRowBtn">+ Eintrag anhängen</button>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acBatchSaveAllBtn">☁ Alle (${rows.length}) in Cloud speichern</button>
          </div>
        </div>

        <div class="ac-batch-list" id="acBatchList">
          ${rows.map((r, i) => renderRowCard(r, i)).join("")}
        </div>
      `;

      document.getElementById("acBatchExitBtn")?.addEventListener("click", () => { if (onExitBatch) onExitBatch(); });
      document.getElementById("acBatchAddRowBtn")?.addEventListener("click", () => {
        rows.push(createEmptyRow());
        draw();
      });

      pane.querySelectorAll("[data-bf]").forEach(el => {
        const handler = () => {
          const i = Number(el.getAttribute("data-bi"));
          const f = el.getAttribute("data-bf");
          if (!rows[i]) return;
          if (el.type === "checkbox") rows[i][f] = el.checked;
          else if (el.type === "number") rows[i][f] = Number(el.value || 0);
          else rows[i][f] = el.value;
          if (onLiveChange) onLiveChange(rows);
        };
        el.addEventListener("input", handler);
        el.addEventListener("change", handler);
      });

      pane.querySelectorAll("[data-bdup]").forEach(btn => {
        btn.addEventListener("click", () => {
          const i = Number(btn.getAttribute("data-bdup"));
          const copy = Object.assign({}, rows[i], { id: "", docId: "" });
          if (copy.title) copy.title = copy.title + " (Kopie)";
          if (copy.name) copy.name = copy.name + " (Kopie)";
          rows.splice(i + 1, 0, copy);
          draw();
        });
      });

      pane.querySelectorAll("[data-bdel]").forEach(btn => {
        btn.addEventListener("click", () => {
          const i = Number(btn.getAttribute("data-bdel"));
          rows.splice(i, 1);
          draw();
          if (onLiveChange) onLiveChange(rows);
        });
      });

      pane.querySelectorAll("[data-bcrop]").forEach(btn => {
        btn.addEventListener("click", () => {
          const i = Number(btn.getAttribute("data-bcrop"));
          if (!rows[i]) return;
          onOpenCropper(rows[i].imageUrl || "", rows[i].title || `Eintrag #${i + 1}`, newUrl => {
            rows[i].imageUrl = newUrl;
            draw();
            if (onLiveChange) onLiveChange(rows);
          });
        });
      });

      document.getElementById("acBatchSaveAllBtn")?.addEventListener("click", async () => {
        const saveBtn = document.getElementById("acBatchSaveAllBtn");
        if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Speichert alle in Cloud…"; }
        try {
          await onSaveAll(rows);
        } finally {
          if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = `☁ Alle (${rows.length}) in Cloud speichern`; }
        }
      });
    }

    function renderRowCard(r, i) {
      const numBadge = `<span class="ac-batch-num">#${i + 1}</span>`;
      const rowActions = `
        <div class="ac-batch-row-actions">
          <button type="button" class="ac-mini-pill-btn" data-bdup="${i}" title="Duplizieren">⧉ Duplizieren</button>
          <button type="button" class="ac-mini-pill-btn is-danger" data-bdel="${i}" title="Aus Stapel entfernen">✕</button>
        </div>
      `;

      if (cat === "news") {
        return `
          <div class="ac-batch-card">
            <div class="ac-batch-card-head">
              <div class="ac-batch-title-wrap">${numBadge}<strong>${esc(r.title || "Neuer Home-Banner")}</strong></div>
              ${rowActions}
            </div>
            <div class="ac-batch-media-row">
              <div class="ac-batch-thumb">${r.imageUrl ? `<img src="${esc(r.imageUrl)}" alt="">` : "<span>Kein Bild</span>"}</div>
              <div style="flex:1;display:flex;flex-direction:column;gap:6px;">
                <div class="ac-grid-2">
                  <div class="wb-field"><label>Titel *</label><input type="text" data-bi="${i}" data-bf="title" value="${esc(r.title || "")}" placeholder="Banner-Überschrift"></div>
                  <div class="wb-field"><label>Thema</label>
                    <select data-bi="${i}" data-bf="theme">
                      ${["Gym", "Ernährung", "Motivation", "Community", "Aktion"].map(t => `<option value="${t}" ${(r.theme || "Gym") === t ? "selected" : ""}>${t}</option>`).join("")}
                    </select>
                  </div>
                </div>
                <div class="wb-field"><label>Text</label><textarea rows="2" data-bi="${i}" data-bf="content" placeholder="Banner-Text…">${esc(r.content || "")}</textarea></div>
                <div class="ac-batch-foot-inline">
                  <button type="button" class="ac-mini-pill-btn is-accent" data-bcrop="${i}">✂ Bild wählen / skalieren</button>
                  <label class="wb-check-row"><input type="checkbox" data-bi="${i}" data-bf="isActive" ${r.isActive !== false ? "checked" : ""}> Aktiv in App</label>
                </div>
              </div>
            </div>
          </div>
        `;
      }

      if (cat === "memberships") {
        return `
          <div class="ac-batch-card">
            <div class="ac-batch-card-head">
              <div class="ac-batch-title-wrap">${numBadge}<strong>${esc(r.name || "Neuer Tarif")}</strong></div>
              ${rowActions}
            </div>
            <div class="ac-grid-3">
              <div class="wb-field"><label>Tarifname *</label><input type="text" data-bi="${i}" data-bf="name" value="${esc(r.name || "")}"></div>
              <div class="wb-field"><label>Monatspreis (€)</label><input type="number" step="0.01" data-bi="${i}" data-bf="price" value="${Number(r.price || 0)}"></div>
              <div class="wb-field"><label>Startpaket (€)</label><input type="number" step="0.01" data-bi="${i}" data-bf="starterPackagePrice" value="${Number(r.starterPackagePrice || 0)}"></div>
            </div>
            <div class="ac-grid-3">
              <div class="wb-field"><label>Laufzeit (Mon.)</label><input type="number" data-bi="${i}" data-bf="minDuration" value="${Number(r.minDuration || 12)}"></div>
              <div class="wb-field"><label>Aktions-Badge</label><input type="text" data-bi="${i}" data-bf="promotionName" value="${esc(r.promotionName || "")}"></div>
              <div class="wb-field" style="justify-content:flex-end;"><label class="wb-check-row"><input type="checkbox" data-bi="${i}" data-bf="isActive" ${r.isActive !== false ? "checked" : ""}> Aktiv buchbar</label></div>
            </div>
            <div class="wb-field"><label>Leistungen (eine pro Zeile)</label><textarea rows="2" data-bi="${i}" data-bf="services">${esc(r.services || "")}</textarea></div>
          </div>
        `;
      }

      if (cat === "courses") {
        return `
          <div class="ac-batch-card">
            <div class="ac-batch-card-head">
              <div class="ac-batch-title-wrap">${numBadge}<strong>${esc(r.title || "Neuer Kurs")}</strong></div>
              ${rowActions}
            </div>
            <div class="ac-grid-3">
              <div class="wb-field"><label>Kursname *</label><input type="text" data-bi="${i}" data-bf="title" value="${esc(r.title || "")}"></div>
              <div class="wb-field"><label>Tag</label>
                <select data-bi="${i}" data-bf="dayOfWeek">
                  ${["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"].map(d => `<option value="${d}" ${r.dayOfWeek === d ? "selected" : ""}>${d}</option>`).join("")}
                </select>
              </div>
              <div class="wb-field"><label>Uhrzeit</label><input type="text" data-bi="${i}" data-bf="time" value="${esc(r.time || "")}"></div>
            </div>
            <div class="ac-grid-3">
              <div class="wb-field"><label>Trainer</label><input type="text" data-bi="${i}" data-bf="trainer" value="${esc(r.trainer || "")}"></div>
              <div class="wb-field"><label>Studio</label><input type="text" data-bi="${i}" data-bf="studio" value="${esc(r.studio || "")}"></div>
              <div class="wb-field"><label>Max. Plätze</label><input type="number" data-bi="${i}" data-bf="maxParticipants" value="${Number(r.maxParticipants || 20)}"></div>
            </div>
            <div class="ac-batch-foot-inline">
              <button type="button" class="ac-mini-pill-btn is-accent" data-bcrop="${i}">✂ Kurs-Banner skalieren</button>
              <span class="ac-empty-hint" style="margin:0;">${r.imageUrl ? "✓ Banner hinterlegt" : "Kein Kurs-Banner"}</span>
            </div>
          </div>
        `;
      }

      if (cat === "challenges") {
        return `
          <div class="ac-batch-card">
            <div class="ac-batch-card-head">
              <div class="ac-batch-title-wrap">${numBadge}<strong>${esc(r.title || "Neue Challenge")}</strong></div>
              ${rowActions}
            </div>
            <div class="ac-grid-3">
              <div class="wb-field"><label>Titel *</label><input type="text" data-bi="${i}" data-bf="title" value="${esc(r.title || "")}"></div>
              <div class="wb-field"><label>Schwierigkeit</label>
                <select data-bi="${i}" data-bf="difficulty">
                  ${["Leicht", "Mittel", "Schwer"].map(d => `<option value="${d}" ${(r.difficulty || "Mittel") === d ? "selected" : ""}>${d}</option>`).join("")}
                </select>
              </div>
              <div class="wb-field"><label>Preis / Belohnung</label><input type="text" data-bi="${i}" data-bf="reward" value="${esc(r.reward || "")}"></div>
            </div>
            <div class="wb-field"><label>Beschreibung</label><textarea rows="2" data-bi="${i}" data-bf="description">${esc(r.description || "")}</textarea></div>
            <div class="ac-batch-foot-inline">
              <button type="button" class="ac-mini-pill-btn is-accent" data-bcrop="${i}">✂ Challenge-Banner skalieren</button>
            </div>
          </div>
        `;
      }

      if (cat === "studios") {
        return `
          <div class="ac-batch-card">
            <div class="ac-batch-card-head">
              <div class="ac-batch-title-wrap">${numBadge}<strong>${esc(r.name || "Neues Studio")}</strong></div>
              ${rowActions}
            </div>
            <div class="ac-grid-2">
              <div class="wb-field"><label>Studio-Name *</label><input type="text" data-bi="${i}" data-bf="name" value="${esc(r.name || "")}"></div>
              <div class="wb-field"><label>Live-Auslastung</label>
                <select data-bi="${i}" data-bf="occupancy">
                  ${["wenig besucht", "gut besucht", "stark besucht", "voll"].map(o => `<option value="${o}" ${r.occupancy === o ? "selected" : ""}>${o}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="ac-grid-2">
              <div class="wb-field"><label>Adresse</label><input type="text" data-bi="${i}" data-bf="address" value="${esc(r.address || "")}"></div>
              <div class="wb-field"><label>Öffnungszeiten</label><input type="text" data-bi="${i}" data-bf="openingHours" value="${esc(r.openingHours || "")}"></div>
            </div>
          </div>
        `;
      }

      return `
        <div class="ac-batch-card">
          <div class="ac-batch-card-head">
            <div class="ac-batch-title-wrap">${numBadge}<strong>${esc(r.name || "Neuer Trainingsplan")}</strong></div>
            ${rowActions}
          </div>
          <div class="ac-grid-2">
            <div class="wb-field"><label>Planname *</label><input type="text" data-bi="${i}" data-bf="name" value="${esc(r.name || "")}"></div>
            <div class="wb-field"><label>Kategorie</label><input type="text" data-bi="${i}" data-bf="category" value="${esc(r.category || "Ganzkörper")}"></div>
          </div>
          <div class="wb-field"><label>Beschreibung</label><textarea rows="2" data-bi="${i}" data-bf="description">${esc(r.description || "")}</textarea></div>
        </div>
      `;
    }

    draw();
  }

  global.FKContentEditorTools = {
    openBannerCropperModal,
    analyzeLocalSmart,
    analyzeWithOptionalGemini,
    renderBatchEditorPane
  };
})(window);
