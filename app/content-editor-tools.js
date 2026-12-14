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
  // 0. TYPISCHE SMARTPHONE-ZOLLGRÖSSEN & EXAKTE APP-BANNER-GEOMETRIEN (dp)
  // =========================================================================
  const PHONE_SIZES = [
    { key: "5_4", inch: '5.4"', label: '5.4" Kompakt',  w: 360, h: 780, desc: '5.4" Kompakt · 360 × 780 dp (Mini / Kompakt)' },
    { key: "6_1", inch: '6.1"', label: '6.1" Standard', w: 390, h: 844, desc: '6.1" Standard · 390 × 844 dp (Galaxy S24 / Pixel 8a)' },
    { key: "6_4", inch: '6.4"', label: '6.4" Mittel',   w: 412, h: 915, desc: '6.4" Mittel · 412 × 915 dp (Pixel 8 / Galaxy A55)' },
    { key: "6_7", inch: '6.7"', label: '6.7" Groß',     w: 430, h: 932, desc: '6.7" Groß · 430 × 932 dp (Galaxy S24+ / Pixel Pro)' },
    { key: "6_9", inch: '6.9"', label: '6.9" Ultra',    w: 440, h: 956, desc: '6.9" Ultra · 440 × 956 dp (S24 Ultra / Max)' }
  ];

  // Exakte Maße pro Banner-Bereich aus FitnessKindV6 XML-Layouts
  const SLOT_SCALING_SPECS = {
    top_hotbar:   { key: "top_hotbar",   label: "Obere Taskleiste",  icon: "🔝", appOnly: true,  defaultFit: "cover",   defaultBgColor: "#14141c", calc: p => ({ w: Math.max(180, p.w - 132), h: 44,  radius: 10, exportW: 1080, exportH: 200 }) },
    login:        { key: "login",        label: "Login-Screen",      icon: "🔐", appOnly: true,  defaultFit: "cover",   defaultBgColor: "#14141c", calc: p => ({ w: Math.max(240, p.w - 32),  h: 140, radius: 16, exportW: 1080, exportH: 420 }) },
    startup:      { key: "startup",      label: "App-Neustart",      icon: "⚡", appOnly: true,  defaultFit: "contain", defaultBgColor: "#000000", calc: p => ({ w: p.w,                      h: p.h, radius: 0,  exportW: 1080, exportH: 2400 }) },
    home_hero:    { key: "home_hero",    label: "Home Hero-Banner",  icon: "🏠", appOnly: false, defaultFit: "cover",   defaultBgColor: "#14141c", calc: p => ({ w: Math.max(240, p.w - 32),  h: 150, radius: 16, exportW: 1080, exportH: 450 }) },
    home_rotator: { key: "home_rotator", label: "Home-Rotator News", icon: "📰", appOnly: false, defaultFit: "cover",   defaultBgColor: "#14141c", calc: p => ({ w: Math.max(240, p.w - 32),  h: 160, radius: 16, exportW: 1080, exportH: 480 }) },
    training:     { key: "training",     label: "Training-Bereich",  icon: "🏋️", appOnly: false, defaultFit: "cover",   defaultBgColor: "#14141c", calc: p => ({ w: Math.max(240, p.w - 32),  h: 140, radius: 16, exportW: 1080, exportH: 420 }) },
    courses:      { key: "courses",      label: "Kurs-Banner",       icon: "🗓️", appOnly: false, defaultFit: "cover",   defaultBgColor: "#14141c", calc: p => ({ w: Math.max(240, p.w - 32),  h: 160, radius: 16, exportW: 1080, exportH: 480 }) },
    challenges:   { key: "challenges",   label: "Wettkampf-Banner",  icon: "🏆", appOnly: false, defaultFit: "cover",   defaultBgColor: "#14141c", calc: p => ({ w: Math.max(240, p.w - 32),  h: 160, radius: 16, exportW: 1080, exportH: 480 }) }
  };

  function getPhoneSize(phoneKey) {
    return PHONE_SIZES.find(p => p.key === phoneKey) || PHONE_SIZES[1];
  }

  function getSlotSpec(slotKey) {
    if (!slotKey) return SLOT_SCALING_SPECS.home_rotator;
    if (SLOT_SCALING_SPECS[slotKey]) return SLOT_SCALING_SPECS[slotKey];
    if (String(slotKey).startsWith("course:")) return Object.assign({}, SLOT_SCALING_SPECS.courses, { key: slotKey });
    if (String(slotKey).startsWith("challenge:")) return Object.assign({}, SLOT_SCALING_SPECS.challenges, { key: slotKey });
    return SLOT_SCALING_SPECS.home_rotator;
  }

  function getSlotBoxForPhone(slotKey, phoneKey) {
    const phone = getPhoneSize(phoneKey);
    const spec = getSlotSpec(slotKey);
    const dim = spec.calc(phone);
    return Object.assign({ phone, spec }, dim);
  }

  function isGifUrlOrData(url) {
    const s = String(url || "").trim();
    return /^data:image\/gif/i.test(s) || /\.gif(\?|$|#)/i.test(s);
  }

  function defaultCropState(existing, slotKey) {
    const spec = getSlotSpec(slotKey);
    const defFit = spec.defaultFit === "contain" ? "contain" : "cover";
    const defBg = spec.defaultBgColor || "#14141c";
    const e = existing && typeof existing === "object" ? existing : {};
    const fit = (e.fit === "contain" || e.fit === "cover") ? e.fit : defFit;
    return {
      fit,
      zoom: Number(e.zoom) >= 0.25 && Number(e.zoom) <= 3 ? Number(e.zoom) : 1,
      posX: Number.isFinite(Number(e.posX)) ? Math.max(0, Math.min(100, Number(e.posX))) : 50,
      posY: Number.isFinite(Number(e.posY)) ? Math.max(0, Math.min(100, Number(e.posY))) : 50,
      bgColor: String(e.bgColor || defBg),
      customized: !!e.customized
    };
  }

  // Prüft, ob ein Bild im Füllen-Modus (Crop) stark abgeschnitten wird
  function checkAspectRatioWarning(imgW, imgH, slotKey, fit, phoneKey) {
    const w = Number(imgW || 0);
    const h = Number(imgH || 0);
    if (!w || !h) return null;
    const spec = getSlotSpec(slotKey);
    const effectiveFit = (fit === "contain" || fit === "cover") ? fit : (spec.defaultFit || "cover");
    if (effectiveFit !== "cover") return null;

    const box = getSlotBoxForPhone(slotKey, phoneKey || "6_1");
    const imgRatio = w / h;
    const slotRatio = box.w / Math.max(1, box.h);
    const ratioDiff = imgRatio / slotRatio;
    const THRESHOLD = 1.45;

    if (ratioDiff > THRESHOLD) {
      const cutPct = Math.round((1 - (slotRatio / imgRatio)) * 100);
      return {
        warn: true,
        slotKey,
        slotLabel: spec.label,
        direction: "sides",
        cutPct,
        message: `Bild (${w}×${h}) ist deutlich breiter als „${spec.label}“ – wird im Füllen-Modus seitlich ca. ${cutPct} % beschnitten!`
      };
    }
    if (ratioDiff < (1 / THRESHOLD)) {
      const cutPct = Math.round((1 - (imgRatio / slotRatio)) * 100);
      return {
        warn: true,
        slotKey,
        slotLabel: spec.label,
        direction: "topbottom",
        cutPct,
        message: `Bild (${w}×${h}) ist deutlich höher als „${spec.label}“ – wird im Füllen-Modus oben/unten ca. ${cutPct} % beschnitten!`
      };
    }
    return null;
  }

  // Bettet statische Bilder (NICHT GIFs!) in die exakte Ziel-Canvas ein (z. B. 1080×2400 für App-Neustart im Fit-Modus)
  async function composeStaticFitCanvas(srcUrl, slotKey, crop, phoneKey) {
    const raw = String(srcUrl || "").trim();
    if (!raw || isGifUrlOrData(raw)) return raw;
    const st = defaultCropState(crop, slotKey);
    const box = getSlotBoxForPhone(slotKey, phoneKey || "6_1");
    const probe = await new Promise(resolve => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = raw;
    });
    if (!probe) return raw;
    try {
      const cv = document.createElement("canvas");
      cv.width = box.exportW || 1080;
      cv.height = box.exportH || 450;
      const ctx = cv.getContext("2d");
      ctx.fillStyle = st.bgColor || (slotKey === "startup" ? "#000000" : "#14141c");
      ctx.fillRect(0, 0, cv.width, cv.height);

      const iw = probe.naturalWidth || cv.width;
      const ih = probe.naturalHeight || cv.height;
      const baseScale = st.fit === "contain"
        ? Math.min(cv.width / iw, cv.height / ih)
        : Math.max(cv.width / iw, cv.height / ih);
      const drawScale = baseScale * st.zoom;
      const dw = iw * drawScale;
      const dh = ih * drawScale;
      const dx = (cv.width - dw) * (st.posX / 100);
      const dy = (cv.height - dh) * (st.posY / 100);
      ctx.drawImage(probe, dx, dy, dw, dh);

      let out = cv.toDataURL("image/jpeg", 0.86);
      if (out.length > 420000) out = cv.toDataURL("image/jpeg", 0.72);
      return out;
    } catch (_) {
      return raw;
    }
  }

  // =========================================================================
  // 1. EINZELBEREICH-BANNER-SKALIERER (Pro Bereich einzeln + Zollgrößen + App-Only-Sperre)
  // =========================================================================
  function openBannerCropperModal(opts) {
    const o = opts || {};
    const existing = document.getElementById("acCropModalOverlay");
    if (existing) existing.remove();

    const slotList = (Array.isArray(o.slots) && o.slots.length)
      ? o.slots.map(s => {
          const base = getSlotSpec(s.key);
          return {
            key: s.key,
            label: s.label || base.label,
            icon: s.icon || base.icon,
            appOnly: typeof s.appOnly === "boolean" ? s.appOnly : !!base.appOnly
          };
        })
      : [{
          key: o.slotKey || (o.preset === "webapp" ? "home_hero" : "home_rotator"),
          label: o.title || "Banner",
          icon: "✂",
          appOnly: typeof o.appOnly === "boolean" ? o.appOnly : (o.slotKey ? !!getSlotSpec(o.slotKey).appOnly : (o.preset === "android"))
        }];

    let currentSrc = String(o.imageUrl || "").trim();
    let activeSlotKey = (o.activeSlotKey && slotList.some(s => s.key === o.activeSlotKey))
      ? o.activeSlotKey
      : slotList[0].key;
    let activePhoneKey = (o.phoneKey && PHONE_SIZES.some(p => p.key === o.phoneKey)) ? o.phoneKey : "6_1";
    let viewMode = "phone"; // "phone" | "webapp_desktop" (gesperrt bei App-Only-Bannern!)
    let isGif = /^data:image\/gif/i.test(currentSrc) || /\.gif(\?|$)/i.test(currentSrc);

    const cropMap = {};
    slotList.forEach(s => {
      const initForSlot = (o.initialCrops && o.initialCrops[s.key]) || (slotList.length === 1 ? o.initialCrop : null);
      cropMap[s.key] = defaultCropState(initForSlot, s.key);
    });

    function getActiveSlot() {
      return slotList.find(s => s.key === activeSlotKey) || slotList[0];
    }
    function isCurrentAppOnly() {
      const s = getActiveSlot();
      return !!(o.appOnly || (s && s.appOnly));
    }

    const overlay = document.createElement("div");
    overlay.id = "acCropModalOverlay";
    overlay.className = "ac-enlarged-overlay";
    overlay.innerHTML = `
      <div class="ac-crop-shell ac-crop-shell-pro" role="dialog" aria-modal="true" aria-label="Banner pro Bereich zuschneiden & skalieren">
        <div class="ac-enlarged-bar">
          <div class="ac-enlarged-title">
            <strong>✂ Banner-Skalierer · Jeder Bereich einzeln</strong>
            <span class="ac-crop-channel-pill" id="acCropChannelPill"></span>
          </div>
          <button type="button" class="wb-crop-close-x" id="acCropCloseBtn" aria-label="Schließen">×</button>
        </div>

        <div class="ac-crop-slot-tabs" id="acCropSlotTabs" role="tablist" aria-label="Banner-Bereich wählen"></div>

        <div class="ac-crop-inch-bar" id="acCropInchBar">
          <span class="ac-crop-inch-lbl">📱 Bildschirmgröße prüfen:</span>
          <div class="ac-crop-inch-pills" id="acCropInchPills"></div>
          <span class="ac-crop-dim-readout" id="acCropDimReadout"></span>
        </div>

        <div class="ac-crop-body">
          <div class="ac-crop-stage-col">
            <div class="ac-crop-hint" id="acCropHint">
              💡 Ziehe das Bild direkt im Rahmen oder nutze Zoom/X/Y. Die gestrichelte <strong>Safe-Zone</strong> markiert den auf <strong>5.4"</strong> garantiert sichtbaren Bereich.
            </div>
            <div class="ac-crop-frame-wrap" id="acCropFrameWrap">
              <div class="ac-crop-frame" id="acCropFrame">
                <img id="acCropImg" alt="Banner Vorschau" style="${currentSrc ? "" : "display:none;"}">
                <div class="ac-crop-empty" id="acCropEmpty" style="${currentSrc ? "display:none;" : ""}">
                  <span>🖼️ Noch kein Bild geladen</span>
                  <small>Lade rechts ein Bild oder GIF hoch oder füge eine URL ein.</small>
                </div>
                <div class="ac-crop-safezone" id="acCropSafezone" aria-hidden="true" title="Safe-Zone für 5.4&quot; Kompakt-Displays"></div>
                <div class="ac-crop-grid-overlay" aria-hidden="true"></div>
              </div>
            </div>
            <div class="ac-crop-gif-note" id="acCropGifNote" style="display:${isGif ? "block" : "none"};">
              🎞️ Animiertes GIF erkannt – Animation bleibt voll erhalten, individuelle Skalierung (Zoom/X/Y) wird pro Bereich in der Cloud gespeichert!
            </div>
          </div>

          <div class="ac-crop-ctrl-col">
            <div class="ac-crop-active-box" id="acCropActiveBox"></div>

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

            <div class="ac-crop-aspect-warn" id="acCropAspectWarn" style="display:none;"></div>

            <div class="ac-crop-mode-row">
              <button type="button" class="ac-exp-tab" data-cfit="contain">Ganz zeigen (Fit)</button>
              <button type="button" class="ac-exp-tab" data-cfit="cover">Füllen (Crop)</button>
            </div>

            <div class="wb-field">
              <label>Zoom für diesen Bereich (Minus &amp; Plus): <strong id="acCropZoomLbl">100 %</strong></label>
              <div class="wb-crop-zoom-row">
                <button type="button" class="wb-mini-btn" id="acCropZoomOut" title="Verkleinern (−10 %)">−</button>
                <input type="range" id="acCropZoom" min="25" max="300" step="1" value="100">
                <button type="button" class="wb-mini-btn" id="acCropZoomIn" title="Vergrößern (+10 %)">+</button>
              </div>
            </div>
            <div class="wb-field">
              <label>Horizontal (X): <strong id="acCropXLbl">50 %</strong></label>
              <input type="range" id="acCropX" min="0" max="100" step="1" value="50">
            </div>
            <div class="wb-field">
              <label>Vertikal (Y): <strong id="acCropYLbl">50 %</strong></label>
              <input type="range" id="acCropY" min="0" max="100" step="1" value="50">
            </div>
            <div class="wb-field" id="acCropBgField">
              <label>Hintergrundfarbe (bei Fit / Minus-Zoom)</label>
              <input type="color" id="acCropBg" value="#000000" style="height:36px;width:72px;">
            </div>

            <div class="ac-crop-actions">
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="acCropResetBtn">↺ Bereich zurücksetzen</button>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="acCropApplyBtn">✓ ${slotList.length > 1 ? "Alle " + slotList.length + " Bereiche " : ""}übernehmen</button>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const frame = document.getElementById("acCropFrame");
    const imgEl = document.getElementById("acCropImg");
    const emptyEl = document.getElementById("acCropEmpty");
    const gifNote = document.getElementById("acCropGifNote");
    const safeEl = document.getElementById("acCropSafezone");
    const channelPill = document.getElementById("acCropChannelPill");
    const dimReadout = document.getElementById("acCropDimReadout");
    const activeBox = document.getElementById("acCropActiveBox");

    function renderSlotTabs() {
      const host = document.getElementById("acCropSlotTabs");
      if (!host) return;
      host.innerHTML = slotList.map(s => {
        const st = cropMap[s.key];
        const isAct = s.key === activeSlotKey;
        return `
          <button type="button" class="ac-crop-slot-tab${isAct ? " is-active" : ""}${st.customized ? " is-done" : ""}" data-crop-slot="${esc(s.key)}">
            <span>${s.icon} ${esc(s.label)}</span>
            ${s.appOnly ? `<span class="ac-crop-slot-tag is-app">Nur App</span>` : `<span class="ac-crop-slot-tag">App + Web</span>`}
            <span class="ac-crop-slot-check">${st.customized ? "✓" : "○"}</span>
          </button>
        `;
      }).join("");
      host.querySelectorAll("[data-crop-slot]").forEach(btn => {
        btn.addEventListener("click", () => {
          activeSlotKey = btn.getAttribute("data-crop-slot");
          if (isCurrentAppOnly() && viewMode === "webapp_desktop") viewMode = "phone";
          syncControlsToActiveSlot();
          updatePreview();
        });
      });
    }

    function renderInchPills() {
      const host = document.getElementById("acCropInchPills");
      if (!host) return;
      const appOnly = isCurrentAppOnly();
      if (appOnly && viewMode === "webapp_desktop") viewMode = "phone";

      const phoneBtns = PHONE_SIZES.map(p => `
        <button type="button" class="ac-crop-inch-btn${viewMode === "phone" && activePhoneKey === p.key ? " is-active" : ""}" data-inch-key="${p.key}" title="${esc(p.desc)}">
          ${esc(p.inch)} <small>${p.w}dp</small>
        </button>
      `).join("");

      const desktopBtn = appOnly
        ? `<button type="button" class="ac-crop-inch-btn is-locked" disabled title="Reiner App-Banner – Desktop/Web-Skalierung nicht möglich">🚫 Desktop gesperrt (Nur App)</button>`
        : `<button type="button" class="ac-crop-inch-btn${viewMode === "webapp_desktop" ? " is-active" : ""}" data-inch-key="__desktop__" title="WebApp Desktop Breitformat (21:9)">💻 Web Desktop</button>`;

      host.innerHTML = phoneBtns + desktopBtn;

      host.querySelectorAll("[data-inch-key]").forEach(btn => {
        btn.addEventListener("click", () => {
          const k = btn.getAttribute("data-inch-key");
          if (k === "__desktop__") {
            if (isCurrentAppOnly()) return;
            viewMode = "webapp_desktop";
          } else {
            viewMode = "phone";
            activePhoneKey = k;
          }
          updatePreview();
        });
      });
    }

    function syncControlsToActiveSlot() {
      const st = cropMap[activeSlotKey];
      document.getElementById("acCropZoom").value = String(Math.round(st.zoom * 100));
      document.getElementById("acCropX").value = String(Math.round(st.posX));
      document.getElementById("acCropY").value = String(Math.round(st.posY));
      document.getElementById("acCropBg").value = st.bgColor || "#14141c";
      overlay.querySelectorAll("[data-cfit]").forEach(b => b.classList.toggle("active", b.getAttribute("data-cfit") === st.fit));
    }

    function updatePreview() {
      const slot = getActiveSlot();
      const st = cropMap[activeSlotKey];
      const appOnly = isCurrentAppOnly();
      const box = getSlotBoxForPhone(activeSlotKey, activePhoneKey);
      const minBox = getSlotBoxForPhone(activeSlotKey, "5_4");

      renderSlotTabs();
      renderInchPills();

      if (channelPill) {
        channelPill.textContent = appOnly
          ? "📱 Reiner App-Banner (nur Smartphone-Größen)"
          : "📱 + 💻 App & WebApp";
        channelPill.classList.toggle("is-app-only", appOnly);
      }

      let frameRatioW = box.w;
      let frameRatioH = box.h;
      let radiusPx = box.radius;
      if (viewMode === "webapp_desktop" && !appOnly) {
        frameRatioW = 1050;
        frameRatioH = 450;
        radiusPx = 16;
      }

      const isPortrait = frameRatioH > frameRatioW;
      frame.style.aspectRatio = `${frameRatioW} / ${frameRatioH}`;
      frame.style.width = isPortrait ? "auto" : "100%";
      frame.style.maxWidth = isPortrait ? "240px" : "640px";
      frame.style.height = isPortrait ? "380px" : "auto";
      frame.style.maxHeight = "390px";
      frame.style.borderRadius = radiusPx + "px";
      frame.style.background = st.bgColor || "#14141c";

      if (safeEl) {
        if (viewMode === "phone" && isPortrait) {
          // Handy-Vollbild Safe-Zone (Statusbar/Notch oben, System-Nav unten, leichte Seiten-Safe-Zone für 19.5:9–20:9)
          safeEl.style.display = "block";
          safeEl.style.left = "5%";
          safeEl.style.right = "5%";
          safeEl.style.top = "7%";
          safeEl.style.bottom = "6%";
          safeEl.title = "Handy-Vollbild Safe-Zone (garantiert sichtbar auf 5.4\"–6.9\" Displays)";
        } else if (viewMode === "phone" && !isPortrait && box.w > minBox.w) {
          const insetPct = Math.max(0, ((box.w - minBox.w) / (2 * box.w)) * 100);
          safeEl.style.display = "block";
          safeEl.style.left = insetPct.toFixed(1) + "%";
          safeEl.style.right = insetPct.toFixed(1) + "%";
          safeEl.style.top = "0";
          safeEl.style.bottom = "0";
          safeEl.title = "Safe-Zone für 5.4\" Kompakt-Displays";
        } else {
          safeEl.style.display = "none";
        }
      }

      const ratioNum = (frameRatioW / Math.max(1, frameRatioH)).toFixed(2);
      if (dimReadout) {
        dimReadout.textContent = viewMode === "webapp_desktop"
          ? `WebApp Desktop · 1050 × 450 px (${ratioNum}:1)`
          : `${box.phone.label} (${box.phone.w}×${box.phone.h} dp) → ${box.w} × ${box.h} dp${slot.key === "startup" ? " (ca. 9:19.5 · Export 1080×2400)" : ` (${ratioNum}:1)`}`;
      }

      if (activeBox) {
        activeBox.innerHTML = `
          <strong>${slot.icon} Aktiver Bereich: ${esc(slot.label)}</strong>
          <small>${slot.key === "startup"
            ? (st.fit === "contain"
                ? "Modus: Ganz zeigen (Fit) – statische Bilder werden auf 1080×2400 eingebettet; GIFs bleiben animiert!"
                : "Modus: Füllen (Crop) – Vollbild-Zuschnitt auf Handy-Verhältnis (~9:19.5).")
            : (appOnly
                ? "Nur mobile App – Desktop/Web-Skalierung automatisch deaktiviert."
                : "Smartphone-Zollgrößen (5.4\"–6.9\") & WebApp einzeln prüfbar.")}</small>
        `;
      }

      document.getElementById("acCropZoomLbl").textContent = Math.round(st.zoom * 100) + " %";
      document.getElementById("acCropXLbl").textContent = Math.round(st.posX) + " %";
      document.getElementById("acCropYLbl").textContent = Math.round(st.posY) + " %";
      if (gifNote) {
        gifNote.style.display = isGif ? "block" : "none";
        gifNote.textContent = isGif
          ? "🎞️ Animiertes GIF erkannt – wird NICHT auf eine statische Canvas eingebettet, damit die Animation voll erhalten bleibt! Der Fit/Crop-Modus wird direkt an die App übergeben."
          : "";
      }

      const warnEl = document.getElementById("acCropAspectWarn");
      function updateAspectWarn() {
        if (!warnEl) return;
        const nw = imgEl.naturalWidth || 0;
        const nh = imgEl.naturalHeight || 0;
        const w = checkAspectRatioWarning(nw, nh, activeSlotKey, st.fit, activePhoneKey);
        if (w && w.warn) {
          warnEl.style.display = "flex";
          warnEl.innerHTML = `<span>⚠️ ${esc(w.message)}</span><button type="button" class="ac-warn-fix-btn" id="acCropSwitchFitBtn">→ Ganz zeigen (Fit)</button>`;
          document.getElementById("acCropSwitchFitBtn")?.addEventListener("click", () => {
            st.fit = "contain";
            st.customized = true;
            syncControlsToActiveSlot();
            updatePreview();
          });
        } else {
          warnEl.style.display = "none";
          warnEl.innerHTML = "";
        }
      }

      if (!currentSrc) {
        imgEl.style.display = "none";
        emptyEl.style.display = "flex";
        if (warnEl) warnEl.style.display = "none";
        return;
      }
      emptyEl.style.display = "none";
      imgEl.style.display = "block";
      imgEl.onload = updateAspectWarn;
      if (imgEl.getAttribute("src") !== currentSrc) imgEl.src = currentSrc;
      else updateAspectWarn();
      imgEl.style.objectFit = st.fit;
      imgEl.style.objectPosition = `${st.posX}% ${st.posY}%`;
      imgEl.style.transformOrigin = `${st.posX}% ${st.posY}%`;
      imgEl.style.transform = st.zoom !== 1 ? `scale(${st.zoom})` : "none";
    }

    let dragStart = null;
    frame.addEventListener("pointerdown", e => {
      if (!currentSrc) return;
      const st = cropMap[activeSlotKey];
      dragStart = { x: e.clientX, y: e.clientY, px: st.posX, py: st.posY };
      frame.setPointerCapture?.(e.pointerId);
    });
    frame.addEventListener("pointermove", e => {
      if (!dragStart) return;
      const st = cropMap[activeSlotKey];
      const r = frame.getBoundingClientRect();
      const dx = ((e.clientX - dragStart.x) / Math.max(80, r.width)) * 100;
      const dy = ((e.clientY - dragStart.y) / Math.max(40, r.height)) * 100;
      st.posX = Math.max(0, Math.min(100, Math.round(dragStart.px - dx)));
      st.posY = Math.max(0, Math.min(100, Math.round(dragStart.py - dy)));
      st.customized = true;
      document.getElementById("acCropX").value = String(st.posX);
      document.getElementById("acCropY").value = String(st.posY);
      updatePreview();
    });
    const endDrag = () => { dragStart = null; };
    frame.addEventListener("pointerup", endDrag);
    frame.addEventListener("pointercancel", endDrag);

    overlay.querySelectorAll("[data-cfit]").forEach(btn => {
      btn.addEventListener("click", () => {
        const st = cropMap[activeSlotKey];
        st.fit = btn.getAttribute("data-cfit") || "cover";
        st.customized = true;
        overlay.querySelectorAll("[data-cfit]").forEach(b => b.classList.toggle("active", b === btn));
        updatePreview();
      });
    });

    document.getElementById("acCropZoom").addEventListener("input", e => {
      const st = cropMap[activeSlotKey];
      st.zoom = Math.max(0.25, Math.min(3, Number(e.target.value) / 100));
      st.customized = true;
      updatePreview();
    });
    document.getElementById("acCropZoomOut")?.addEventListener("click", () => {
      const st = cropMap[activeSlotKey];
      st.zoom = Math.max(0.25, Math.round((st.zoom - 0.1) * 100) / 100);
      st.customized = true;
      document.getElementById("acCropZoom").value = String(Math.round(st.zoom * 100));
      updatePreview();
    });
    document.getElementById("acCropZoomIn")?.addEventListener("click", () => {
      const st = cropMap[activeSlotKey];
      st.zoom = Math.min(3, Math.round((st.zoom + 0.1) * 100) / 100);
      st.customized = true;
      document.getElementById("acCropZoom").value = String(Math.round(st.zoom * 100));
      updatePreview();
    });
    frame.addEventListener("wheel", e => {
      if (!currentSrc) return;
      e.preventDefault();
      const st = cropMap[activeSlotKey];
      const step = e.deltaY < 0 ? 0.08 : -0.08;
      st.zoom = Math.max(0.25, Math.min(3, Math.round((st.zoom + step) * 100) / 100));
      st.customized = true;
      document.getElementById("acCropZoom").value = String(Math.round(st.zoom * 100));
      updatePreview();
    }, { passive: false });
    document.getElementById("acCropX").addEventListener("input", e => { const st = cropMap[activeSlotKey]; st.posX = Number(e.target.value); st.customized = true; updatePreview(); });
    document.getElementById("acCropY").addEventListener("input", e => { const st = cropMap[activeSlotKey]; st.posY = Number(e.target.value); st.customized = true; updatePreview(); });
    document.getElementById("acCropBg").addEventListener("input", e => { const st = cropMap[activeSlotKey]; st.bgColor = e.target.value; st.customized = true; updatePreview(); });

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
        updatePreview();
      };
      reader.readAsDataURL(f);
    });

    document.getElementById("acCropResetBtn").addEventListener("click", () => {
      cropMap[activeSlotKey] = defaultCropState(null, activeSlotKey);
      syncControlsToActiveSlot();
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

    async function renderStaticCropForSlot(probe, slotKey, st) {
      try {
        const box = getSlotBoxForPhone(slotKey, activePhoneKey);
        const cv = document.createElement("canvas");
        cv.width = box.exportW || 1080;
        cv.height = box.exportH || 450;
        const ctx = cv.getContext("2d");
        ctx.fillStyle = st.bgColor || "#14141c";
        ctx.fillRect(0, 0, cv.width, cv.height);

        const iw = probe.naturalWidth || cv.width;
        const ih = probe.naturalHeight || cv.height;
        const baseScale = st.fit === "contain"
          ? Math.min(cv.width / iw, cv.height / ih)
          : Math.max(cv.width / iw, cv.height / ih);
        const drawScale = baseScale * st.zoom;
        const dw = iw * drawScale;
        const dh = ih * drawScale;
        const dx = (cv.width - dw) * (st.posX / 100);
        const dy = (cv.height - dh) * (st.posY / 100);
        ctx.drawImage(probe, dx, dy, dw, dh);

        let out = cv.toDataURL("image/jpeg", 0.84);
        if (out.length > 360000) out = cv.toDataURL("image/jpeg", 0.68);
        return out;
      } catch (_) {
        return currentSrc;
      }
    }

    document.getElementById("acCropApplyBtn").addEventListener("click", async () => {
      if (!currentSrc) {
        closeModal();
        return;
      }
      const applyBtn = document.getElementById("acCropApplyBtn");
      if (applyBtn) { applyBtn.disabled = true; applyBtn.textContent = "Skalierung wird übernommen…"; }

      let baseUrl = currentSrc;
      if (isGif && currentSrc.startsWith("data:") && currentSrc.length > 620000 && global.FKCloud && typeof global.FKCloud.uploadBannerMedia === "function") {
        try {
          const up = await global.FKCloud.uploadBannerMedia(currentSrc, "app");
          if (up && up.via === "firebase_storage" && up.url) baseUrl = up.url;
          else if (up && up.previewUrl) baseUrl = up.previewUrl;
        } catch (_) {}
      }

      let loadedProbe = null;
      if (!isGif) {
        loadedProbe = await new Promise(resolve => {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
          img.src = currentSrc;
        });
      }

      const resultMap = {};
      for (const s of slotList) {
        const st = cropMap[s.key];
        const box = getSlotBoxForPhone(s.key, activePhoneKey);
        const croppedUrl = (!isGif && loadedProbe) ? await renderStaticCropForSlot(loadedProbe, s.key, st) : baseUrl;
        resultMap[s.key] = {
          url: croppedUrl,
          rawUrl: baseUrl,
          crop: {
            fit: st.fit,
            zoom: Number(st.zoom.toFixed(2)),
            posX: Math.round(st.posX),
            posY: Math.round(st.posY),
            bgColor: st.bgColor,
            phoneKey: activePhoneKey,
            dpW: box.w,
            dpH: box.h,
            customized: true
          }
        };
      }

      if (typeof o.onApplyMulti === "function") {
        o.onApplyMulti(resultMap, baseUrl);
      } else if (typeof o.onApply === "function") {
        const first = resultMap[activeSlotKey] || resultMap[slotList[0].key];
        o.onApply(first ? first.url : baseUrl, first ? first.crop : null);
      }
      closeModal();
    });

    syncControlsToActiveSlot();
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
    PHONE_SIZES,
    SLOT_SCALING_SPECS,
    getPhoneSize,
    getSlotSpec,
    getSlotBoxForPhone,
    defaultCropState,
    isGifUrlOrData,
    checkAspectRatioWarning,
    composeStaticFitCanvas,
    openBannerCropperModal,
    analyzeLocalSmart,
    analyzeWithOptionalGemini,
    renderBatchEditorPane
  };
})(window);
