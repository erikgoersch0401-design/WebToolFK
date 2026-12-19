/**
 * FitnessKind Studio Webseite-Builder
 * Komplettes Baukasten-Tool primär für Fitnessstudios:
 * - Direkte Element-Bearbeitung im Canvas (Text ändern & größer/kleiner ziehen)
 * - Speichern-PopUp mit Versions-Notizen
 * - Versionsverlauf (mit Notizen, Vorschau & Wiederherstellung)
 * - Aktuelle Version (identisch zu „Seiten Vorschau“ mit webseite.html)
 * - Änderungen verwerfen
 * - HTML-einfügen (Code-Editor) & HTML-anzeigen
 */
(function (global) {
  "use strict";

  const STORAGE_KEY = "fk_webseite_builder_project";
  const WEBSEITE_CONTENT_KEY = "fk_webseite_content";

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function uid(prefix) {
    return (prefix || "sec") + "_" + Math.random().toString(36).slice(2, 9);
  }

  function formatTs(ts) {
    if (!ts) return "Noch nicht gespeichert";
    return new Date(ts).toLocaleString("de-DE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function versionLabel(v) {
    const num = Number(v || 1);
    return "v1." + Math.max(0, num - 1);
  }

  // ---- Banner-Zuschnitt & Skalierung je Gerät (Desktop, Tablet & Mobil getrennt, 100% GIF-Animation erhalten) ----
  const CROP_DEVICES = ["desktop", "tablet", "mobile"];
  const CROP_DEVICE_LABELS = { desktop: "Desktop", tablet: "Tablet", mobile: "Mobil" };

  // Skaliert ein Vorschau-Iframe (Desktop 1440px / Tablet 768px / Mobil 390px) exakt proportional in seine Bühne,
  // damit Editor-Vorschau, Seiten Vorschau und Live-Webseite 1:1 identisch rendern!
  function fitScaledPreviewFrame(stageEl, frameEl, deviceKey) {
    if (!stageEl || !frameEl) return;
    const rect = stageEl.getBoundingClientRect();
    const stageW = Math.max(200, Math.floor(rect.width));
    const stageH = Math.max(200, Math.floor(rect.height));
    const targetW = deviceKey === "mobile" ? 390 : (deviceKey === "tablet" ? 768 : 1440);
    const scale = Math.min(1, stageW / targetW);
    const scaledW = targetW * scale;
    const leftOffset = Math.max(0, Math.round((stageW - scaledW) / 2));
    frameEl.style.position = "absolute";
    frameEl.style.top = "0px";
    frameEl.style.left = leftOffset + "px";
    frameEl.style.width = targetW + "px";
    frameEl.style.maxWidth = "none";
    frameEl.style.height = Math.ceil(stageH / scale) + "px";
    frameEl.style.transformOrigin = "top left";
    frameEl.style.transform = scale < 0.999 ? `scale(${scale})` : "none";
  }

  function normalizeSingleBannerCrop(crop) {
    const c = (crop && typeof crop === "object") ? crop : {};
    const fit = c.fit === "contain" ? "contain" : "cover";
    const posX = Number.isFinite(Number(c.posX)) ? Math.max(0, Math.min(100, Math.round(Number(c.posX) * 10) / 10)) : 50;
    const posY = Number.isFinite(Number(c.posY)) ? Math.max(0, Math.min(100, Math.round(Number(c.posY) * 10) / 10)) : 50;
    const zoom = Number.isFinite(Number(c.zoom)) ? Math.max(0.25, Math.min(3, Math.round(Number(c.zoom) * 100) / 100)) : 1;
    const bgColor = typeof c.bgColor === "string" && c.bgColor.trim() ? c.bgColor.trim() : "#141418";
    return { fit, posX, posY, zoom, bgColor };
  }

  function normalizeBannerCrop(crop) {
    if (crop && typeof crop === "object" && (crop.desktop || crop.tablet || crop.mobile)) {
      const base = normalizeSingleBannerCrop(crop.desktop || crop.tablet || crop.mobile);
      return {
        desktop: normalizeSingleBannerCrop(crop.desktop || base),
        tablet: normalizeSingleBannerCrop(crop.tablet || base),
        mobile: normalizeSingleBannerCrop(crop.mobile || base)
      };
    }
    const single = normalizeSingleBannerCrop(crop);
    return {
      desktop: Object.assign({}, single),
      tablet: Object.assign({}, single),
      mobile: Object.assign({}, single)
    };
  }

  function getDeviceCrop(crop, deviceKey) {
    const norm = normalizeBannerCrop(crop);
    const dk = CROP_DEVICES.includes(deviceKey) ? deviceKey : "desktop";
    return norm[dk] || norm.desktop;
  }

  function bannerCropSummary(crop, deviceKey) {
    const dk = CROP_DEVICES.includes(deviceKey) ? deviceKey : "desktop";
    const c = getDeviceCrop(crop, dk);
    const modeTxt = c.fit === "contain" ? "Einpassen" : "Ausfüllen";
    return `${CROP_DEVICE_LABELS[dk]}: ${modeTxt} · ${Math.round(c.zoom * 100)}% · X ${Math.round(c.posX)}% / Y ${Math.round(c.posY)}%`;
  }

  function bannerCropDeviceChipsHtml(crop, activeDevice) {
    const norm = normalizeBannerCrop(crop);
    const act = CROP_DEVICES.includes(activeDevice) ? activeDevice : "desktop";
    return `<div class="wb-crop-dev-chips">${CROP_DEVICES.map(dk => {
      const c = norm[dk];
      const isAct = dk === act ? " active" : "";
      const modeShort = c.fit === "contain" ? "Einp." : "Ausf.";
      return `<button type="button" class="wb-crop-dev-chip${isAct}" data-crop-dev="${dk}" title="Für ${CROP_DEVICE_LABELS[dk]} einzeln zuschneiden &amp; skalieren"><b>${CROP_DEVICE_LABELS[dk]}</b><span>${Math.round(c.zoom * 100)}% · ${modeShort}</span></button>`;
    }).join("")}</div>`;
  }

  function applyBannerCropToEl(imgEl, containerEl, crop, deviceKey) {
    if (!imgEl) return;
    const c = getDeviceCrop(crop, deviceKey);
    imgEl.style.objectFit = c.fit;
    imgEl.style.objectPosition = `${c.posX}% ${c.posY}%`;
    imgEl.style.transformOrigin = `${c.posX}% ${c.posY}%`;
    imgEl.style.transform = c.zoom !== 1 ? `scale(${c.zoom})` : "";
    if (containerEl) {
      containerEl.style.background = (c.fit === "contain" || c.zoom < 1) ? c.bgColor : "";
    }
  }

  function bannerCropInlineStyle(crop, deviceKey) {
    const c = getDeviceCrop(crop, deviceKey);
    const tr = c.zoom !== 1 ? ` transform: scale(${c.zoom});` : "";
    return `object-fit:${c.fit}; object-position:${c.posX}% ${c.posY}%; transform-origin:${c.posX}% ${c.posY}%;${tr}`;
  }

  function bannerResponsiveStyleBlock(uidClass, crop) {
    const norm = normalizeBannerCrop(crop);
    const rule = (c) => {
      const tr = c.zoom !== 1 ? `transform:scale(${c.zoom}) !important;` : "transform:none !important;";
      return `object-fit:${c.fit} !important;object-position:${c.posX}% ${c.posY}% !important;transform-origin:${c.posX}% ${c.posY}% !important;${tr}`;
    };
    const bgRule = (c) => (c.fit === "contain" || c.zoom < 1) ? `background:${c.bgColor} !important;` : "";
    return `<style>` +
      `.${uidClass} img,.${uidClass}.hero-bg-media{${rule(norm.desktop)}}` +
      (bgRule(norm.desktop) ? `.${uidClass}{${bgRule(norm.desktop)}}` : "") +
      `@media (max-width:960px){.${uidClass} img,.${uidClass}.hero-bg-media{${rule(norm.tablet)}}${bgRule(norm.tablet) ? `.${uidClass}{${bgRule(norm.tablet)}}` : ""}}` +
      `@media (max-width:540px){.${uidClass} img,.${uidClass}.hero-bg-media{${rule(norm.mobile)}}${bgRule(norm.mobile) ? `.${uidClass}{${bgRule(norm.mobile)}}` : ""}}` +
      `</style>`;
  }

  function optimizeStaticImageDataUrl(file, dataUrl) {
    return new Promise((resolve) => {
      const isGif = (file && /gif/i.test(file.type || "")) ||
        (file && /\.gif$/i.test(file.name || "")) ||
        /^data:image\/gif/i.test(dataUrl || "");
      // Animierte GIFs NIEMALS über Canvas neu encodieren (Animation bleibt 100% erhalten!)
      if (isGif || !dataUrl || dataUrl.length < 480000) {
        return resolve(dataUrl);
      }
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 2000;
          let w = img.naturalWidth || 1200;
          let h = img.naturalHeight || 600;
          if (w > maxDim || h > maxDim) {
            const ratio = Math.min(maxDim / w, maxDim / h);
            w = Math.max(1, Math.round(w * ratio));
            h = Math.max(1, Math.round(h * ratio));
          }
          const cv = document.createElement("canvas");
          cv.width = w;
          cv.height = h;
          const ctx = cv.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          const preferPng = /png/i.test(file && file.type || "") && w * h < 1200000;
          const out = preferPng ? cv.toDataURL("image/png") : cv.toDataURL("image/jpeg", 0.86);
          resolve(out && out.length < dataUrl.length ? out : dataUrl);
        } catch (_) {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  function openBannerCropModal(opts) {
    const o = opts || {};
    const imageUrl = String(o.imageUrl || "").trim();
    if (!imageUrl) return;

    const existing = document.getElementById("wbBannerCropOverlay");
    if (existing) existing.remove();

    const bannerType = o.bannerType || "gif"; // "gif" | "pricing" | "hero"
    const deviceSpecs = {
      desktop: bannerType === "gif"
        ? { label: "Desktop", w: 1440, h: 220 }
        : bannerType === "hero"
          ? { label: "Desktop", w: 1440, h: 480 }
          : { label: "Desktop", w: 1020, h: 280 },
      tablet: bannerType === "gif"
        ? { label: "Tablet", w: 768, h: 200 }
        : bannerType === "hero"
          ? { label: "Tablet", w: 768, h: 400 }
          : { label: "Tablet", w: 720, h: 240 },
      mobile: bannerType === "gif"
        ? { label: "Mobil", w: 390, h: 175 }
        : bannerType === "hero"
          ? { label: "Mobil", w: 390, h: 360 }
          : { label: "Mobil", w: 350, h: 200 }
    };

    let activeDevice = CROP_DEVICES.includes(o.initialDevice) ? o.initialDevice : "desktop";
    let showGuides = true;
    let allCrops = normalizeBannerCrop(o.crop);
    const isGif = /^data:image\/gif/i.test(imageUrl) || /\.gif(?:$|\?)/i.test(imageUrl);

    function curState() {
      return allCrops[activeDevice];
    }

    const overlay = document.createElement("div");
    overlay.id = "wbBannerCropOverlay";
    overlay.className = "wb-crop-overlay";
    overlay.innerHTML = `
      <div class="wb-crop-modal" role="dialog" aria-modal="true" aria-label="${esc(o.title || "Banner zuschneiden & skalieren")}">
        <div class="wb-crop-head">
          <div>
            <h3>${esc(o.title || "Banner zuschneiden & skalieren")}</h3>
            <div class="wb-crop-subtitle" id="wbCropMetaLine">Skaliert auf exakte Größe des Anzeigebereichs – getrennt für Desktop, Tablet &amp; Mobil</div>
          </div>
          <div class="wb-crop-head-badges">
            ${isGif ? `<span class="wb-crop-gif-badge">GIF-Animation aktiv</span>` : ""}
            <button type="button" class="wb-crop-close-x" id="wbCropCloseX" aria-label="Schließen">×</button>
          </div>
        </div>

        <div class="wb-crop-preset-bar">
          <div class="wb-crop-presets" id="wbCropPresets">
            ${CROP_DEVICES.map(dk => {
              const sp = deviceSpecs[dk];
              const zPct = Math.round(allCrops[dk].zoom * 100);
              return `
                <button type="button" class="wb-crop-preset-btn${dk === activeDevice ? " active" : ""}" data-device="${dk}">
                  <span class="wb-crop-tab-name">${esc(sp.label)}</span>
                  <small class="wb-crop-tab-dim">${sp.w}×${sp.h}</small>
                  <em class="wb-crop-tab-zoom" data-tab-zoom="${dk}">${zPct}%</em>
                </button>
              `;
            }).join("")}
          </div>
          <div class="wb-crop-bar-right">
            <button type="button" class="wb-tpl-btn" id="wbCropCopyAllBtn" title="Aktuelle Einstellung dieses Geräts auf Desktop, Tablet &amp; Mobil übertragen">Auf alle Geräte kopieren</button>
            <label class="wb-crop-guide-toggle">
              <input type="checkbox" id="wbCropGuidesToggle" checked> Hilfslinien${bannerType === "gif" ? " &amp; Button-Zonen" : ""}
            </label>
          </div>
        </div>

        <div class="wb-crop-stage">
          <div class="wb-crop-viewport${bannerType === "pricing" ? " is-rounded" : ""}" id="wbCropViewport">
            <img id="wbCropImg" src="${esc(imageUrl)}" alt="Banner-Zuschnitt" draggable="false">
            <div class="wb-crop-grid" id="wbCropGrid">
              <span class="wb-cg-v1"></span><span class="wb-cg-v2"></span>
              <span class="wb-cg-h1"></span><span class="wb-cg-h2"></span>
            </div>
            ${bannerType === "gif" ? `
              <div class="wb-crop-safe-zones" id="wbCropSafeZones">
                <div class="wb-crop-safe-btn is-left" title="Menü-Button auf der Webseite">☰ Menü</div>
                <div class="wb-crop-safe-btn is-right" title="Login-Switch auf der Webseite">👤 Login</div>
              </div>
            ` : ""}
            <div class="wb-crop-drag-hint" id="wbCropDragHint">Ziehen zum Verschieben · Mausrad zum Zoomen</div>
          </div>
        </div>

        <div class="wb-crop-controls">
          <div class="wb-crop-active-banner" id="wbCropActiveBanner">
            <span>Aktive Einzel-Einstellung: <strong id="wbCropActiveDevName">${CROP_DEVICE_LABELS[activeDevice]}</strong></span>
            <span class="wb-crop-copy-notice" id="wbCropCopyNotice" style="display:none;"></span>
          </div>

          <div class="wb-crop-mode-row">
            <div class="wb-crop-fit-group">
              <button type="button" class="wb-crop-mode-btn" data-fit="cover">Anzeigebereich ausfüllen</button>
              <button type="button" class="wb-crop-mode-btn" data-fit="contain">Komplett einpassen</button>
            </div>
            <div class="wb-crop-bg-pick" id="wbCropBgRow" style="display:none;">
              <span>Randfarbe:</span>
              <button type="button" class="wb-swatch" data-cbg="#141418" style="background:#141418;" title="Dunkel"></button>
              <button type="button" class="wb-swatch" data-cbg="#000000" style="background:#000000;" title="Schwarz"></button>
              <button type="button" class="wb-swatch" data-cbg="#ffffff" style="background:#ffffff;" title="Weiß"></button>
              <input type="color" id="wbCropBgColor" value="#141418">
            </div>
          </div>

          <div class="wb-crop-sliders">
            <div class="wb-crop-slider-item">
              <div class="wb-crop-slider-head">
                <label for="wbCropZoom">Zoom / Skalierung</label>
                <span id="wbCropZoomVal">100%</span>
              </div>
              <div class="wb-crop-zoom-row">
                <button type="button" class="wb-mini-btn" id="wbCropZoomOut" title="Verkleinern">−</button>
                <input type="range" id="wbCropZoom" min="25" max="300" step="1" value="100">
                <button type="button" class="wb-mini-btn" id="wbCropZoomIn" title="Vergrößern">+</button>
              </div>
            </div>

            <div class="wb-crop-slider-item">
              <div class="wb-crop-slider-head">
                <label for="wbCropPosX">Horizontal (X)</label>
                <span id="wbCropPosXVal">50%</span>
              </div>
              <input type="range" id="wbCropPosX" min="0" max="100" step="1" value="50">
            </div>

            <div class="wb-crop-slider-item">
              <div class="wb-crop-slider-head">
                <label for="wbCropPosY">Vertikal (Y)</label>
                <span id="wbCropPosYVal">50%</span>
              </div>
              <input type="range" id="wbCropPosY" min="0" max="100" step="1" value="50">
            </div>
          </div>

          <div class="wb-crop-quick-row">
            <span class="wb-crop-quick-label">Ausrichtung:</span>
            <button type="button" class="wb-tpl-btn" data-align="top">Oben</button>
            <button type="button" class="wb-tpl-btn" data-align="center">Zentriert</button>
            <button type="button" class="wb-tpl-btn" data-align="bottom">Unten</button>
            <button type="button" class="wb-tpl-btn" data-align="left">Links</button>
            <button type="button" class="wb-tpl-btn" data-align="right">Rechts</button>
          </div>
        </div>

        <div class="wb-crop-footer">
          <div class="wb-crop-footer-left">
            <button type="button" class="wb-crop-btn-secondary" id="wbCropResetBtn">Gerät zurücksetzen</button>
            <button type="button" class="wb-crop-btn-secondary" id="wbCropResetAllBtn">Alle zurücksetzen</button>
          </div>
          <div class="wb-crop-footer-right">
            <button type="button" class="wb-crop-btn-secondary" id="wbCropCancelBtn">Abbrechen</button>
            <button type="button" class="wb-crop-btn-primary" id="wbCropApplyBtn">Ausschnitt übernehmen</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const vpEl = document.getElementById("wbCropViewport");
    const imgEl = document.getElementById("wbCropImg");
    const metaEl = document.getElementById("wbCropMetaLine");
    const gridEl = document.getElementById("wbCropGrid");
    const safeEl = document.getElementById("wbCropSafeZones");
    const activeDevNameEl = document.getElementById("wbCropActiveDevName");
    const copyNoticeEl = document.getElementById("wbCropCopyNotice");
    const zoomInp = document.getElementById("wbCropZoom");
    const posXInp = document.getElementById("wbCropPosX");
    const posYInp = document.getElementById("wbCropPosY");
    const zoomVal = document.getElementById("wbCropZoomVal");
    const posXVal = document.getElementById("wbCropPosXVal");
    const posYVal = document.getElementById("wbCropPosYVal");
    const bgRow = document.getElementById("wbCropBgRow");
    const bgColorInp = document.getElementById("wbCropBgColor");

    let copyNoticeTimer = null;
    function flashNotice(txt) {
      if (!copyNoticeEl) return;
      copyNoticeEl.textContent = txt;
      copyNoticeEl.style.display = "inline";
      clearTimeout(copyNoticeTimer);
      copyNoticeTimer = setTimeout(() => { copyNoticeEl.style.display = "none"; }, 2200);
    }

    function updateMetaAndRatio() {
      const p = deviceSpecs[activeDevice] || deviceSpecs.desktop;
      const ratio = (p.w / p.h).toFixed(2);
      vpEl.style.aspectRatio = `${p.w} / ${p.h}`;
      const maxWidthByHeight = Math.round(280 * (p.w / p.h));
      vpEl.style.maxWidth = Math.min(760, Math.max(220, maxWidthByHeight)) + "px";

      const natW = imgEl.naturalWidth || 0;
      const natH = imgEl.naturalHeight || 0;
      const origTxt = natW && natH ? `Original: ${natW}×${natH} px → ` : "";
      metaEl.textContent = `${origTxt}${p.label}-Anzeigebereich ${p.w}×${p.h} px (${ratio} : 1)`;
      if (activeDevNameEl) activeDevNameEl.textContent = p.label;
    }

    function syncVisual() {
      const st = curState();
      applyBannerCropToEl(imgEl, vpEl, st, activeDevice);
      zoomInp.value = String(Math.round(st.zoom * 100));
      posXInp.value = String(Math.round(st.posX));
      posYInp.value = String(Math.round(st.posY));
      zoomVal.textContent = `${Math.round(st.zoom * 100)}%`;
      posXVal.textContent = `${Math.round(st.posX)}%`;
      posYVal.textContent = `${Math.round(st.posY)}%`;
      bgRow.style.display = (st.fit === "contain" || st.zoom < 1) ? "flex" : "none";
      bgColorInp.value = st.bgColor;
      overlay.querySelectorAll("[data-fit]").forEach(b => {
        b.classList.toggle("active", b.getAttribute("data-fit") === st.fit);
      });
      overlay.querySelectorAll("[data-device]").forEach(b => {
        b.classList.toggle("active", b.getAttribute("data-device") === activeDevice);
      });
      CROP_DEVICES.forEach(dk => {
        const badge = overlay.querySelector(`[data-tab-zoom="${dk}"]`);
        if (badge) badge.textContent = `${Math.round(allCrops[dk].zoom * 100)}%`;
      });
      if (gridEl) gridEl.style.display = showGuides ? "" : "none";
      if (safeEl) safeEl.style.display = showGuides ? "" : "none";
    }

    imgEl.addEventListener("load", () => {
      updateMetaAndRatio();
      syncVisual();
    });
    updateMetaAndRatio();
    syncVisual();

    overlay.querySelectorAll("[data-device]").forEach(btn => {
      btn.addEventListener("click", () => {
        const dk = btn.getAttribute("data-device");
        if (!CROP_DEVICES.includes(dk)) return;
        activeDevice = dk;
        updateMetaAndRatio();
        syncVisual();
      });
    });

    document.getElementById("wbCropCopyAllBtn").addEventListener("click", () => {
      const src = normalizeSingleBannerCrop(curState());
      CROP_DEVICES.forEach(dk => { allCrops[dk] = Object.assign({}, src); });
      syncVisual();
      flashNotice(`✓ ${CROP_DEVICE_LABELS[activeDevice]}-Einstellung auf alle 3 Geräte kopiert`);
    });

    document.getElementById("wbCropGuidesToggle").addEventListener("change", e => {
      showGuides = !!e.target.checked;
      syncVisual();
    });

    overlay.querySelectorAll("[data-fit]").forEach(btn => {
      btn.addEventListener("click", () => {
        curState().fit = btn.getAttribute("data-fit") === "contain" ? "contain" : "cover";
        syncVisual();
      });
    });

    overlay.querySelectorAll("[data-cbg]").forEach(btn => {
      btn.addEventListener("click", () => {
        curState().bgColor = btn.getAttribute("data-cbg") || "#141418";
        syncVisual();
      });
    });
    bgColorInp.addEventListener("input", e => {
      curState().bgColor = e.target.value;
      syncVisual();
    });

    zoomInp.addEventListener("input", e => {
      curState().zoom = Math.max(0.25, Math.min(3, Number(e.target.value) / 100));
      syncVisual();
    });
    document.getElementById("wbCropZoomOut").addEventListener("click", () => {
      curState().zoom = Math.max(0.25, Math.round((curState().zoom - 0.1) * 100) / 100);
      syncVisual();
    });
    document.getElementById("wbCropZoomIn").addEventListener("click", () => {
      curState().zoom = Math.min(3, Math.round((curState().zoom + 0.1) * 100) / 100);
      syncVisual();
    });
    posXInp.addEventListener("input", e => {
      curState().posX = Math.max(0, Math.min(100, Number(e.target.value)));
      syncVisual();
    });
    posYInp.addEventListener("input", e => {
      curState().posY = Math.max(0, Math.min(100, Number(e.target.value)));
      syncVisual();
    });

    overlay.querySelectorAll("[data-align]").forEach(btn => {
      btn.addEventListener("click", () => {
        const a = btn.getAttribute("data-align");
        const st = curState();
        if (a === "top") st.posY = 0;
        else if (a === "bottom") st.posY = 100;
        else if (a === "left") st.posX = 0;
        else if (a === "right") st.posX = 100;
        else if (a === "center") { st.posX = 50; st.posY = 50; }
        syncVisual();
      });
    });

    let isPanning = false;
    let panStartX = 0, panStartY = 0, startPosX = 50, startPosY = 50;

    function startPan(clientX, clientY) {
      isPanning = true;
      panStartX = clientX;
      panStartY = clientY;
      startPosX = curState().posX;
      startPosY = curState().posY;
      vpEl.classList.add("is-dragging");
    }

    function movePan(clientX, clientY) {
      if (!isPanning) return;
      const st = curState();
      const rect = vpEl.getBoundingClientRect();
      const viewW = Math.max(1, rect.width);
      const viewH = Math.max(1, rect.height);
      const natW = imgEl.naturalWidth || viewW;
      const natH = imgEl.naturalHeight || viewH;
      const baseScale = st.fit === "contain"
        ? Math.min(viewW / natW, viewH / natH)
        : Math.max(viewW / natW, viewH / natH);
      const dispW = natW * baseScale * st.zoom;
      const dispH = natH * baseScale * st.zoom;
      const overX = Math.max(viewW * 0.35, dispW - viewW);
      const overY = Math.max(viewH * 0.35, dispH - viewH);
      const dx = clientX - panStartX;
      const dy = clientY - panStartY;
      st.posX = Math.max(0, Math.min(100, Math.round((startPosX - (dx / overX) * 100) * 10) / 10));
      st.posY = Math.max(0, Math.min(100, Math.round((startPosY - (dy / overY) * 100) * 10) / 10));
      syncVisual();
    }

    function endPan() {
      if (!isPanning) return;
      isPanning = false;
      vpEl.classList.remove("is-dragging");
    }

    vpEl.addEventListener("mousedown", e => {
      e.preventDefault();
      startPan(e.clientX, e.clientY);
    });
    const onMouseMove = e => movePan(e.clientX, e.clientY);
    const onMouseUp = () => endPan();
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);

    vpEl.addEventListener("touchstart", e => {
      if (e.touches && e.touches[0]) {
        startPan(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: true });
    vpEl.addEventListener("touchmove", e => {
      if (isPanning && e.touches && e.touches[0]) {
        e.preventDefault();
        movePan(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: false });
    vpEl.addEventListener("touchend", endPan);

    vpEl.addEventListener("wheel", e => {
      e.preventDefault();
      const step = e.deltaY < 0 ? 0.08 : -0.08;
      curState().zoom = Math.max(0.25, Math.min(3, Math.round((curState().zoom + step) * 100) / 100));
      syncVisual();
    }, { passive: false });

    function closeModal() {
      clearTimeout(copyNoticeTimer);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("keydown", onKeyDown);
      overlay.remove();
    }

    function onKeyDown(e) {
      if (e.key === "Escape") closeModal();
    }
    window.addEventListener("keydown", onKeyDown);

    document.getElementById("wbCropResetBtn").addEventListener("click", () => {
      allCrops[activeDevice] = normalizeSingleBannerCrop(null);
      syncVisual();
      flashNotice(`↺ ${CROP_DEVICE_LABELS[activeDevice]} zurückgesetzt`);
    });
    document.getElementById("wbCropResetAllBtn").addEventListener("click", () => {
      allCrops = normalizeBannerCrop(null);
      syncVisual();
      flashNotice("↺ Alle 3 Geräte zurückgesetzt");
    });
    document.getElementById("wbCropCancelBtn").addEventListener("click", closeModal);
    document.getElementById("wbCropCloseX").addEventListener("click", closeModal);
    overlay.addEventListener("click", e => {
      if (e.target === overlay) closeModal();
    });
    document.getElementById("wbCropApplyBtn").addEventListener("click", () => {
      const finalCrop = normalizeBannerCrop(allCrops);
      const devUsed = activeDevice;
      closeModal();
      if (typeof o.onApply === "function") o.onApply(finalCrop, devUsed);
    });
  }

  // ---- Baustein-Katalog für Fitnessstudios ----
  const BLOCK_CATALOG = [
    { type: "hero", label: "Hero / Studio-Banner", desc: "Großer Kopfbereich mit Bild/GIF, Headline & Probetraining-Button" },
    { type: "highlights", label: "Trainingsbereiche", desc: "Cardio, Freihantel, Functional & Wellness im Kartenraster" },
    { type: "pricing", label: "Mitgliedschaften & Preise", desc: "Tarifkarten mit Preis, Laufzeit, Leistungen & optionalem Foto-Banner" },
    { type: "courses", label: "Kursplan", desc: "Aktuelle Studio-Kurse mit Tag, Uhrzeit & Trainer" },
    { type: "hours", label: "Öffnungszeiten & Standort", desc: "Öffnungszeiten, Studio-Adresse, Telefon & E-Mail" },
    { type: "reviews", label: "Kundenbewertungen", desc: "Echte Mitglieder-Stimmen mit Sternebewertung" },
    { type: "cta", label: "Probetraining-Banner", desc: "Call-to-Action für kostenloses Probetraining" },
    { type: "customHtml", label: "Eigener HTML-Bereich", desc: "Freier HTML-Code-Block direkt in der Seite" },
    { type: "footer", label: "Footer & Kategorien", desc: "Fußbereich mit eigenen Kategorien & Rechtlichem" }
  ];

  function createDefaultSection(type) {
    switch (type) {
      case "hero":
        return {
          id: uid("hero"),
          type: "hero",
          visible: true,
          badge: "DEIN FITNESSSTUDIO VOR ORT",
          headline: "Trainiere stärker. Lebe gesünder.",
          subline: "Modernste Geräte, motivierende Kurse und persönliche Betreuung – starte noch heute mit deinem kostenlosen Probetraining.",
          ctaText: "Kostenloses Probetraining",
          ctaHref: "#sec_cta",
          bgImage: ""
        };
      case "highlights":
        return {
          id: uid("hl"),
          type: "highlights",
          visible: true,
          title: "Unsere Trainingsbereiche",
          subtitle: "Alles, was du für dein perfektes Workout brauchst.",
          items: [
            { title: "Kraft & Freihantel", text: "Hochwertige Racks, Kurzhanteln bis 60 kg und geführte Maschinen." },
            { title: "Cardio-Zone", text: "Moderne Laufbänder, Stairmaster und Rudergeräte mit Entertainment." },
            { title: "Functional Training", text: "Großzügige Turf-Fläche mit Kettlebells, Rigs und Schlitten." },
            { title: "Wellness & Sauna", text: "Entspanne nach dem Training in unserer finnischen Sauna." }
          ]
        };
      case "pricing":
        return {
          id: uid("price"),
          type: "pricing",
          visible: true,
          title: "Mitgliedschaften & Preise",
          subtitle: "Transparente Tarife ohne versteckte Kosten.",
          bannerUrl: "",
          plans: [
            {
              name: "Basis",
              price: "24,90 €",
              period: "pro Monat",
              duration: "24 Monate Laufzeit",
              highlight: false,
              features: ["Training im Heimatstudio", "Cardio- & Kraftbereich", "Duschen inklusive"]
            },
            {
              name: "All-In Premium",
              price: "39,90 €",
              period: "pro Monat",
              duration: "12 Monate Laufzeit",
              highlight: true,
              features: ["Alle Studios inklusive", "Alle Live-Kurse", "Mineralgetränkeflat", "Wellness & Sauna"]
            },
            {
              name: "Flex Tarif",
              price: "49,90 €",
              period: "pro Monat",
              duration: "Monatlich kündbar",
              highlight: false,
              features: ["Maximale Flexibilität", "Alle Kurse & Bereiche", "Kostenloser Trainingsplan"]
            }
          ]
        };
      case "courses":
        return {
          id: uid("crs"),
          type: "courses",
          visible: true,
          title: "Aktueller Kursplan",
          subtitle: "Gemeinsam trainieren, mehr erreichen.",
          courses: [
            { day: "Montag", time: "18:00 – 19:00", name: "HIIT Power", trainer: "Marc W.", level: "Alle Level" },
            { day: "Dienstag", time: "17:30 – 18:30", name: "Rückenfit & Mobility", trainer: "Anna L.", level: "Einsteiger" },
            { day: "Mittwoch", time: "18:30 – 19:30", name: "Zumba Fitness", trainer: "Maria S.", level: "Alle Level" },
            { day: "Donnerstag", time: "19:00 – 20:00", name: "Indoor Cycling", trainer: "Kevin M.", level: "Fortgeschritten" }
          ]
        };
      case "hours":
        return {
          id: uid("hrs"),
          type: "hours",
          visible: true,
          title: "Öffnungszeiten & Standort",
          address: "Musterstraße 12, 50126 Bergheim",
          phone: "+49 2271 123456",
          email: "info@fitnesskind-studio.de",
          hours: [
            { days: "Montag – Freitag", time: "06:00 – 23:00 Uhr" },
            { days: "Samstag", time: "08:00 – 21:00 Uhr" },
            { days: "Sonntag & Feiertage", time: "09:00 – 20:00 Uhr" }
          ]
        };
      case "reviews":
        return {
          id: uid("rev"),
          type: "reviews",
          visible: true,
          title: "Was unsere Mitglieder sagen",
          reviews: [
            { author: "Laura M.", stars: 5, text: "Super gepflegtes Studio, tolle Geräte und extrem hilfsbereite Trainer!" },
            { author: "Tobias K.", stars: 5, text: "Die Functional-Area und die Kurse sind unschlagbar. Absolute Empfehlung." },
            { author: "Sabine R.", stars: 5, text: "Tolle Atmosphäre – ich fühle mich seit dem ersten Tag rundum wohl." }
          ]
        };
      case "cta":
        return {
          id: uid("cta"),
          type: "cta",
          visible: true,
          title: "Bereit für dein erstes Training?",
          text: "Vereinbare jetzt dein unverbindliches, kostenloses Probetraining inklusive persönlicher Studio-Führung.",
          buttonText: "Jetzt Termin anfragen",
          buttonHref: "webapp.html"
        };
      case "customHtml":
        return {
          id: uid("html"),
          type: "customHtml",
          visible: true,
          title: "Eigener HTML-Bereich",
          html: `<div style="padding:32px; text-align:center;">\n  <h2>Eigener HTML-Bereich</h2>\n  <p>Bearbeite diesen Bereich im Code-Editor oder klicke direkt in der Vorschau auf Elemente.</p>\n</div>`
        };
      case "footer":
      default:
        return {
          id: uid("ftr"),
          type: "footer",
          visible: true,
          brandNote: "Modernes Training, starke Community und digitale Mitgliedschaft – alles an einem Ort.",
          copyright: "© 2026 FitnessKind Studio",
          categories: [
            { title: "Studio", items: ["Trainingsbereiche", "Kursplan", "Probetraining"] },
            { title: "Service", items: ["Mitgliedschaften", "Öffnungszeiten", "Kontakt"] },
            { title: "Rechtliches", items: ["Impressum", "Datenschutz", "AGB"] }
          ]
        };
    }
  }

  function createTemplateState(templateId) {
    if (templateId === "performance") {
      return {
        theme: {
          studioName: "FitnessKind Performance",
          slogan: "NO EXCUSES · PURE STRENGTH",
          accentColor: "#ef4444",
          mode: "dark",
          fontStyle: "sport"
        },
        sections: [
          Object.assign(createDefaultSection("hero"), {
            badge: "PERFORMANCE & KRAFTSPORT",
            headline: "Maximale Leistung. Keine Kompromisse.",
            subline: "Competition-Racks, Functional-Turf und professionelles Coaching für echte Ergebnisse.",
            ctaText: "Probetraining buchen"
          }),
          createDefaultSection("highlights"),
          createDefaultSection("pricing"),
          createDefaultSection("hours"),
          createDefaultSection("cta"),
          createDefaultSection("footer")
        ],
        elementOverrides: {},
        customFullHtml: ""
      };
    }
    if (templateId === "boutique") {
      return {
        theme: {
          studioName: "FitnessKind Balance",
          slogan: "Kurse · Yoga · Gesundheit",
          accentColor: "#d97706",
          mode: "light",
          fontStyle: "classic"
        },
        sections: [
          Object.assign(createDefaultSection("hero"), {
            badge: "BOUTIQUE STUDIO & WELLNESS",
            headline: "Bewegung, die gut tut.",
            subline: "Kleine Kursgruppen, Yoga, Pilates, Rückenfit und moderne Entspannungsbereiche.",
            ctaText: "Kurs entdecken"
          }),
          createDefaultSection("courses"),
          createDefaultSection("pricing"),
          createDefaultSection("reviews"),
          createDefaultSection("hours"),
          createDefaultSection("footer")
        ],
        elementOverrides: {},
        customFullHtml: ""
      };
    }
    if (templateId === "minimal") {
      return {
        theme: {
          studioName: "Mein Fitnessstudio",
          slogan: "Stark. Modern. Persönlich.",
          accentColor: "#dc2626",
          mode: "dark",
          fontStyle: "modern"
        },
        sections: [
          createDefaultSection("hero"),
          createDefaultSection("pricing"),
          createDefaultSection("footer")
        ],
        elementOverrides: {},
        customFullHtml: ""
      };
    }
    return {
      theme: {
        studioName: "FitnessKind",
        slogan: "Dein modernes Fitnessstudio",
        accentColor: "#dc2626",
        mode: "dark",
        fontStyle: "modern"
      },
      sections: [
        createDefaultSection("hero"),
        createDefaultSection("highlights"),
        createDefaultSection("pricing"),
        createDefaultSection("courses"),
        createDefaultSection("reviews"),
        createDefaultSection("hours"),
        createDefaultSection("cta"),
        createDefaultSection("footer")
      ],
      elementOverrides: {},
      customFullHtml: ""
    };
  }

  function normalizeState(st) {
    const base = st || createTemplateState("premium");
    if (!base.theme) base.theme = createTemplateState("premium").theme;
    if (!Array.isArray(base.sections)) base.sections = [];
    if (!base.elementOverrides || typeof base.elementOverrides !== "object") base.elementOverrides = {};
    if (typeof base.customFullHtml !== "string") base.customFullHtml = "";
    if (typeof base.learnedCss !== "string") base.learnedCss = "";
    return base;
  }

  function loadStoredProject() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.current && parsed.current.theme && Array.isArray(parsed.current.sections)) {
          parsed.current = normalizeState(parsed.current);
          return parsed;
        }
      }
    } catch (_) {}
    return null;
  }

  function saveProjectLocal(project) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch (_) {}
  }

  function syncBuilderToWebseiteContent(state) {
    try {
      const pricingSec = (state.sections || []).find(s => s.type === "pricing" && s.visible !== false);
      const footerSec = (state.sections || []).find(s => s.type === "footer" && s.visible !== false);
      let existing = { pricingBannerUrl: "", footerCategories: [] };
      try {
        const raw = localStorage.getItem(WEBSEITE_CONTENT_KEY);
        if (raw) existing = JSON.parse(raw) || existing;
      } catch (_) {}

      const merged = {
        pricingBannerUrl: (pricingSec && pricingSec.bannerUrl) ? pricingSec.bannerUrl : (existing.pricingBannerUrl || ""),
        footerCategories: (footerSec && Array.isArray(footerSec.categories)) ? footerSec.categories : (existing.footerCategories || []),
        updatedAt: Date.now()
      };
      localStorage.setItem(WEBSEITE_CONTENT_KEY, JSON.stringify(merged));
    } catch (_) {}
  }

  // ---- Gemeinsame CSS-Effekte (Farbverlauf, Lesbarkeit, Animationen, Texteditor) ----
  const ELEMENT_EFFECTS_CSS = `
  @keyframes fkWbBounce {
    0%, 100% { transform: translateY(0); }
    40% { transform: translateY(-12px); }
    65% { transform: translateY(-4px); }
  }
  @keyframes fkWbInflate {
    0%, 100% { transform: scale(1); }
    50% { transform: scale(1.16); }
  }
  @keyframes fkWbPop {
    0%, 100% { transform: scale(1); opacity: 1; }
    45% { transform: scale(1.24); opacity: 1; }
    60% { transform: scale(1.38); opacity: 0.12; }
    72% { transform: scale(0.82); opacity: 1; }
    85% { transform: scale(1.06); opacity: 1; }
  }
  @keyframes fkWbSpin {
    0% { transform: perspective(600px) rotateY(0deg); }
    100% { transform: perspective(600px) rotateY(360deg); }
  }
  .wb-anim-bounce { animation: fkWbBounce 1.3s ease-in-out infinite; }
  .wb-anim-inflate { animation: fkWbInflate 1.8s ease-in-out infinite; }
  .wb-anim-pop { animation: fkWbPop 2.1s cubic-bezier(0.22, 1, 0.36, 1) infinite; }
  .wb-anim-spin { animation: fkWbSpin 3.2s linear infinite; transform-style: preserve-3d; }
  .wb-anim-mirror { transform: scaleX(-1) !important; }
  span.wb-anim-bounce, a.wb-anim-bounce,
  span.wb-anim-inflate, a.wb-anim-inflate,
  span.wb-anim-pop, a.wb-anim-pop,
  span.wb-anim-spin, a.wb-anim-spin,
  span.wb-anim-mirror, a.wb-anim-mirror { display: inline-block; }

  .wb-read-lighter { filter: brightness(1.38) !important; }
  .wb-read-darker { filter: brightness(0.62) !important; }
  .wb-read-faded { opacity: 0.45 !important; filter: saturate(0.55) !important; }
  .wb-read-bold { font-weight: 900 !important; filter: contrast(1.22) saturate(1.28) !important; text-shadow: 0 0 1px currentColor; }

  .wb-txt-grad {
    background-clip: text !important;
    -webkit-background-clip: text !important;
    color: transparent !important;
    -webkit-text-fill-color: transparent !important;
    display: inline;
  }
  .wb-ch { display: inline; }
  .wb-ch-grad {
    background-clip: text !important;
    -webkit-background-clip: text !important;
    color: transparent !important;
    -webkit-text-fill-color: transparent !important;
  }
  .wb-dec-strike { text-decoration-line: line-through !important; text-decoration-thickness: 2px; }
  .wb-dec-underline { text-decoration-line: underline !important; text-underline-offset: 4px; text-decoration-thickness: 2px; }
  .wb-dec-strike.wb-dec-underline { text-decoration-line: underline line-through !important; }
  .wb-dec-highlight {
    background-color: var(--wb-hl-color, #facc15) !important;
    color: var(--wb-hl-fg, #111827);
    padding: 2px 8px;
    border-radius: 6px;
    box-decoration-break: clone;
    -webkit-box-decoration-break: clone;
  }
  .wb-dec-circle {
    border: 3px solid var(--wb-circle-color, #ef4444) !important;
    border-radius: 999px !important;
    padding: 4px 16px !important;
    display: inline-block;
  }
  .wb-overpaint-wrap {
    position: relative;
    display: inline-block;
    padding: 0 4px;
  }
  .wb-overpaint-wrap::after {
    content: '';
    position: absolute;
    left: -5px;
    right: -5px;
    top: 50%;
    height: 7px;
    margin-top: -3.5px;
    background: var(--wb-op-color, #ef4444);
    border-radius: 99px;
    transform: rotate(-7deg);
    opacity: 0.92;
    pointer-events: none;
    box-shadow: 0 1px 4px rgba(0,0,0,0.3);
  }
  .wb-overpaint-new {
    display: inline-block;
    margin-left: 10px;
    padding: 2px 10px;
    border-radius: 8px;
    background: var(--wb-op-color, #ef4444);
    color: #ffffff !important;
    -webkit-text-fill-color: #ffffff !important;
    font-weight: 800;
    text-decoration: none !important;
    vertical-align: middle;
  }
`;

  // ---- Gemeinsamer JS-Helper zur Anwendung aller Element-Overrides (Canvas & statischer Export) ----
  const ELEMENT_APPLY_HELPER_SRC = `
  function wbIsTextLeaf(el) {
    if (!el) return false;
    var tag = el.tagName.toLowerCase();
    if (['h1','h2','h3','h4','p','a','button','span','li','td','th'].indexOf(tag) >= 0) return true;
    if (el.getAttribute('data-wb-is-text') === '1') return true;
    return el.children.length === 0 && (el.textContent || '').trim().length > 0;
  }

  function wbCaptureOrig(el) {
    if (!el) return;
    if (!el.hasAttribute('data-wb-orig-saved')) {
      el.setAttribute('data-wb-orig-saved', '1');
      if (wbIsTextLeaf(el)) {
        el.setAttribute('data-wb-is-text', '1');
        el.setAttribute('data-wb-orig-text', el.textContent || '');
      }
      el.setAttribute('data-wb-orig-style', el.getAttribute('style') || '');
    }
  }

  function wbApplyOverrideToEl(el, ov) {
    if (!el) return;
    wbCaptureOrig(el);

    // Klassen zurücksetzen
    el.classList.remove(
      'wb-anim-bounce','wb-anim-inflate','wb-anim-pop','wb-anim-spin','wb-anim-mirror',
      'wb-read-lighter','wb-read-darker','wb-read-faded','wb-read-bold',
      'wb-dec-strike','wb-dec-underline','wb-dec-highlight','wb-dec-circle'
    );

    // Inline-Stile auf Ursprung zurücksetzen
    var origStyle = el.getAttribute('data-wb-orig-style') || '';
    el.setAttribute('style', origStyle);

    var isText = el.getAttribute('data-wb-is-text') === '1';
    var baseText = (ov && typeof ov.text === 'string') ? ov.text : (el.getAttribute('data-wb-orig-text') || el.textContent || '');

    if (!ov) {
      if (isText) el.textContent = baseText;
      return;
    }

    // Größe
    if (ov.width) el.style.width = ov.width;
    if (ov.maxWidth) el.style.maxWidth = ov.maxWidth;
    if (ov.height) el.style.height = ov.height;
    if (ov.minHeight) el.style.minHeight = ov.minHeight;
    if (ov.fontSize) el.style.fontSize = ov.fontSize;

    // Lesbarkeit
    if (ov.readability === 'lighter') el.classList.add('wb-read-lighter');
    else if (ov.readability === 'darker') el.classList.add('wb-read-darker');
    else if (ov.readability === 'faded') el.classList.add('wb-read-faded');
    else if (ov.readability === 'bold') el.classList.add('wb-read-bold');

    // Animationen
    if (ov.animation === 'bounce') el.classList.add('wb-anim-bounce');
    else if (ov.animation === 'inflate') el.classList.add('wb-anim-inflate');
    else if (ov.animation === 'pop') el.classList.add('wb-anim-pop');
    else if (ov.animation === 'spin') el.classList.add('wb-anim-spin');
    else if (ov.animation === 'mirror') el.classList.add('wb-anim-mirror');

    var colorMode = ov.colorMode || 'none';
    var colorTarget = ov.colorTarget || (isText ? 'text' : 'bg');
    var decor = ov.decor || {};

    // Hintergrund-Farbe / Verlauf (wenn Ziel = bg oder Nicht-Text-Container)
    if (colorTarget === 'bg' || !isText) {
      if (colorMode === 'solid' && ov.solidColor) {
        el.style.background = ov.solidColor;
      } else if (colorMode === 'gradient' && ov.gradStart && ov.gradEnd) {
        el.style.background = 'linear-gradient(' + (ov.gradAngle || '90deg') + ', ' + ov.gradStart + ', ' + ov.gradEnd + ')';
      }
    }

    if (isText) {
      // Texteditor-Dekorationen auf Element-Ebene
      if (decor.strike) el.classList.add('wb-dec-strike');
      if (decor.underline) el.classList.add('wb-dec-underline');
      if (decor.highlight) {
        el.classList.add('wb-dec-highlight');
        el.style.setProperty('--wb-hl-color', decor.highlightColor || '#facc15');
      }
      if (decor.circle) {
        el.classList.add('wb-dec-circle');
        el.style.setProperty('--wb-circle-color', decor.circleColor || '#ef4444');
      }

      // Textfarbe / Verlauf / Einzelzeichen rendern
      var useChars = colorMode === 'chars' && ov.charStyles && Object.keys(ov.charStyles).length > 0;
      var useTextGrad = colorMode === 'gradient' && colorTarget === 'text' && ov.gradStart && ov.gradEnd;
      var useOverpaint = !!decor.overpaint;

      if (colorMode === 'solid' && colorTarget === 'text' && ov.solidColor) {
        el.style.color = ov.solidColor;
      }

      if (useChars || useTextGrad || useOverpaint) {
        el.textContent = '';
        var contentHost = el;
        if (useOverpaint) {
          var opWrap = document.createElement('span');
          opWrap.className = 'wb-overpaint-wrap';
          opWrap.style.setProperty('--wb-op-color', decor.overpaintColor || '#ef4444');
          el.appendChild(opWrap);
          contentHost = opWrap;
        }

        if (useChars) {
          var chars = Array.from(baseText);
          chars.forEach(function(ch, idx) {
            var sp = document.createElement('span');
            sp.className = 'wb-ch';
            sp.textContent = ch;
            var cs = ov.charStyles[String(idx)];
            if (cs) {
              if (cs.mode === 'gradient' && cs.start && cs.end) {
                sp.classList.add('wb-ch-grad');
                sp.style.backgroundImage = 'linear-gradient(' + (cs.angle || '135deg') + ', ' + cs.start + ', ' + cs.end + ')';
              } else if (cs.color) {
                sp.style.color = cs.color;
              }
            }
            contentHost.appendChild(sp);
          });
        } else if (useTextGrad) {
          var gSpan = document.createElement('span');
          gSpan.className = 'wb-txt-grad';
          gSpan.style.backgroundImage = 'linear-gradient(' + (ov.gradAngle || '90deg') + ', ' + ov.gradStart + ', ' + ov.gradEnd + ')';
          gSpan.textContent = baseText;
          contentHost.appendChild(gSpan);
        } else {
          contentHost.textContent = baseText;
        }

        if (useOverpaint && decor.overpaintNewText && String(decor.overpaintNewText).trim()) {
          var np = document.createElement('span');
          np.className = 'wb-overpaint-new';
          np.style.setProperty('--wb-op-color', decor.overpaintColor || '#ef4444');
          np.textContent = String(decor.overpaintNewText).trim();
          el.appendChild(np);
        }
      } else {
        el.textContent = baseText;
      }
    }
  }
`;

  // ---- Direktes In-Canvas Editing Script (jedes Element anklickbar, Text änderbar, größer/kleiner ziehbar, Live-Effekte) ----
  function buildCanvasInteractiveAddon(accent, overrides, selectedElId) {
    const safeOverridesJson = JSON.stringify(overrides || {}).replace(/<\/script/gi, "<\\/script");
    const safeSelected = JSON.stringify(selectedElId || "");
    return `
<style id="fkWbInteractiveCss">
${ELEMENT_EFFECTS_CSS}
  .wb-el-hover { outline: 1.5px dashed ${accent} !important; outline-offset: 2px; cursor: pointer; }
  .wb-el-active { outline: 2.5px solid ${accent} !important; outline-offset: 2px; }
  .wb-el-editing { outline: 2.5px solid #22c55e !important; background: rgba(34,197,94,0.08) !important; cursor: text !important; }
  #fkWbOverlayBox {
    position: fixed; z-index: 99999; pointer-events: none;
    border: 2px solid ${accent}; box-sizing: border-box; display: none;
  }
  #fkWbFloatingBar {
    position: fixed; z-index: 100000; display: none;
    align-items: center; gap: 4px; padding: 4px 6px;
    border-radius: 8px; background: #111827; color: #fff;
    border: 1px solid ${accent}; box-shadow: 0 8px 22px rgba(0,0,0,0.45);
    font-family: 'Segoe UI', sans-serif; font-size: 11px; font-weight: 600;
  }
  #fkWbFloatingBar button {
    border: 1px solid rgba(255,255,255,0.2); background: rgba(255,255,255,0.08);
    color: #fff; border-radius: 5px; padding: 3px 7px; font-size: 11px;
    font-weight: 700; cursor: pointer; line-height: 1.2;
  }
  #fkWbFloatingBar button:hover { background: ${accent}; border-color: ${accent}; }
  #fkWbResizeHandle {
    position: fixed; z-index: 100001; width: 16px; height: 16px;
    border-radius: 4px; background: ${accent}; border: 2px solid #ffffff;
    box-shadow: 0 2px 8px rgba(0,0,0,0.45); cursor: nwse-resize; display: none;
  }
  #fkWbResizeHandle::after {
    content: ''; position: absolute; right: 2px; bottom: 2px;
    width: 6px; height: 6px; border-right: 2px solid #fff; border-bottom: 2px solid #fff;
  }
</style>
<div id="fkWbOverlayBox"></div>
<div id="fkWbFloatingBar">
  <span id="fkWbBarTag" style="opacity:0.85; margin-right:4px;">Element</span>
  <button type="button" id="fkWbBtnEditTxt" title="Text direkt bearbeiten">Text ändern</button>
  <button type="button" id="fkWbBtnSmaller" title="Kleiner">−</button>
  <button type="button" id="fkWbBtnBigger" title="Größer">+</button>
  <button type="button" id="fkWbBtnResetEl" title="Element zurücksetzen">Reset</button>
</div>
<div id="fkWbResizeHandle" title="Ziehen zum Vergrößern / Verkleinern"></div>
<script id="fkWbInteractiveJs">
(function() {
  var overrides = ${safeOverridesJson};
  var initialSel = ${safeSelected};
  var EDITABLE_SEL = 'h1,h2,h3,h4,p,a,button,span.badge,span.logo-txt,span.logo-slogan,span.lvl-pill,li,td,th,.price-val,.price-sub,.author,.card,.price-card,.cta-box,.pricing-banner,.hero,.section,.footer-bottom';

${ELEMENT_APPLY_HELPER_SRC}

  function assignIds() {
    var all = document.querySelectorAll(EDITABLE_SEL);
    var counter = {};
    all.forEach(function(el) {
      if (el.closest('#fkWbFloatingBar') || el.id === 'fkWbOverlayBox' || el.id === 'fkWbResizeHandle') return;
      if (el.getAttribute('data-wb-el')) return;
      var secWrap = el.closest('[data-wb-sec]');
      var prefix = secWrap ? secWrap.getAttribute('data-wb-sec') : 'page';
      var tag = el.tagName.toLowerCase();
      var keyBase = prefix + '__' + tag;
      counter[keyBase] = (counter[keyBase] || 0) + 1;
      el.setAttribute('data-wb-el', keyBase + '_' + counter[keyBase]);
      wbCaptureOrig(el);
    });
  }

  function applyAllOverrides() {
    Object.keys(overrides).forEach(function(k) {
      var el = document.querySelector('[data-wb-el="' + k + '"]');
      if (el) wbApplyOverrideToEl(el, overrides[k]);
    });
  }

  assignIds();
  applyAllOverrides();

  var activeEl = null;
  var editingEl = null;
  var overlay = document.getElementById('fkWbOverlayBox');
  var bar = document.getElementById('fkWbFloatingBar');
  var barTag = document.getElementById('fkWbBarTag');
  var handle = document.getElementById('fkWbResizeHandle');

  function getPlainText(el) {
    if (!el) return '';
    var id = el.getAttribute('data-wb-el');
    if (id && overrides[id] && typeof overrides[id].text === 'string') return overrides[id].text;
    if (el.hasAttribute('data-wb-orig-text')) return el.getAttribute('data-wb-orig-text') || '';
    return el.textContent || '';
  }

  function positionControls() {
    if (!activeEl || !document.body.contains(activeEl)) {
      overlay.style.display = 'none';
      bar.style.display = 'none';
      handle.style.display = 'none';
      return;
    }
    var r = activeEl.getBoundingClientRect();
    overlay.style.display = 'block';
    overlay.style.left = Math.max(0, r.left - 2) + 'px';
    overlay.style.top = Math.max(0, r.top - 2) + 'px';
    overlay.style.width = Math.max(16, r.width + 4) + 'px';
    overlay.style.height = Math.max(16, r.height + 4) + 'px';

    handle.style.display = 'block';
    handle.style.left = Math.min(window.innerWidth - 18, Math.max(0, r.right - 8)) + 'px';
    handle.style.top = Math.min(window.innerHeight - 18, Math.max(0, r.bottom - 8)) + 'px';

    bar.style.display = 'flex';
    var barTop = r.top - 36;
    if (barTop < 6) barTop = Math.min(window.innerHeight - 36, r.bottom + 8);
    bar.style.top = barTop + 'px';
    bar.style.left = Math.min(window.innerWidth - 260, Math.max(6, r.left)) + 'px';
    barTag.textContent = activeEl.tagName.toLowerCase();
    document.getElementById('fkWbBtnEditTxt').style.display = wbIsTextLeaf(activeEl) ? '' : 'none';
  }

  function notifyOverride(elId, patch) {
    overrides[elId] = Object.assign({}, overrides[elId] || {}, patch);
    if (window.parent) {
      window.parent.postMessage({ type: 'fk_wb_el_override', elId: elId, override: overrides[elId] }, '*');
    }
  }

  function selectEl(el) {
    if (editingEl && editingEl !== el) finishTextEdit();
    if (activeEl) activeEl.classList.remove('wb-el-active');
    activeEl = el;
    if (activeEl) {
      activeEl.classList.add('wb-el-active');
      var elId = activeEl.getAttribute('data-wb-el');
      var secWrap = activeEl.closest('[data-wb-sec]');
      if (window.parent) {
        window.parent.postMessage({
          type: 'fk_wb_select',
          id: secWrap ? secWrap.getAttribute('data-wb-sec') : null,
          elId: elId,
          tag: activeEl.tagName.toLowerCase(),
          isText: wbIsTextLeaf(activeEl),
          text: wbIsTextLeaf(activeEl) ? getPlainText(activeEl) : ''
        }, '*');
      }
    }
    positionControls();
  }

  function startTextEdit(el) {
    if (!el || !wbIsTextLeaf(el)) return;
    if (editingEl && editingEl !== el) finishTextEdit();
    editingEl = el;
    el.textContent = getPlainText(el);
    el.setAttribute('contenteditable', 'true');
    el.classList.add('wb-el-editing');
    el.focus();
    try {
      var range = document.createRange();
      range.selectNodeContents(el);
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    } catch (_) {}
  }

  function finishTextEdit() {
    if (!editingEl) return;
    var el = editingEl;
    editingEl = null;
    el.removeAttribute('contenteditable');
    el.classList.remove('wb-el-editing');
    var elId = el.getAttribute('data-wb-el');
    var newTxt = el.textContent || '';
    if (elId) {
      notifyOverride(elId, { text: newTxt });
      wbApplyOverrideToEl(el, overrides[elId]);
    }
    positionControls();
  }

  document.addEventListener('mouseover', function(e) {
    var el = e.target.closest('[data-wb-el]');
    document.querySelectorAll('.wb-el-hover').forEach(function(n){ n.classList.remove('wb-el-hover'); });
    if (el && el !== activeEl) el.classList.add('wb-el-hover');
  });

  document.addEventListener('click', function(e) {
    if (e.target.closest('#fkWbFloatingBar') || e.target === handle) return;
    var a = e.target.closest('a');
    if (a) e.preventDefault();
    var el = e.target.closest('[data-wb-el]');
    if (el) {
      if (editingEl === el) return;
      selectEl(el);
    }
  });

  document.addEventListener('dblclick', function(e) {
    if (e.target.closest('#fkWbFloatingBar') || e.target === handle) return;
    var el = e.target.closest('[data-wb-el]');
    if (el && wbIsTextLeaf(el)) {
      e.preventDefault();
      selectEl(el);
      startTextEdit(el);
    }
  });

  document.addEventListener('keydown', function(e) {
    if (editingEl && e.key === 'Escape') finishTextEdit();
  });

  document.addEventListener('focusout', function(e) {
    if (editingEl && e.target === editingEl) setTimeout(finishTextEdit, 50);
  });

  document.getElementById('fkWbBtnEditTxt').addEventListener('click', function() {
    if (activeEl) startTextEdit(activeEl);
  });

  function stepResize(delta) {
    if (!activeEl) return;
    var elId = activeEl.getAttribute('data-wb-el');
    if (!elId) return;
    var cs = window.getComputedStyle(activeEl);
    if (wbIsTextLeaf(activeEl)) {
      var curFs = parseFloat(cs.fontSize) || 16;
      var nextFs = Math.max(10, Math.min(96, Math.round(curFs + delta * 3)));
      activeEl.style.fontSize = nextFs + 'px';
      notifyOverride(elId, { fontSize: nextFs + 'px' });
    } else {
      var r = activeEl.getBoundingClientRect();
      var nextW = Math.max(80, Math.round(r.width + delta * 28));
      var nextH = Math.max(40, Math.round(r.height + delta * 20));
      activeEl.style.width = nextW + 'px';
      activeEl.style.maxWidth = '100%';
      activeEl.style.minHeight = nextH + 'px';
      notifyOverride(elId, { width: nextW + 'px', maxWidth: '100%', minHeight: nextH + 'px' });
    }
    positionControls();
  }

  document.getElementById('fkWbBtnBigger').addEventListener('click', function() { stepResize(1); });
  document.getElementById('fkWbBtnSmaller').addEventListener('click', function() { stepResize(-1); });

  document.getElementById('fkWbBtnResetEl').addEventListener('click', function() {
    if (!activeEl) return;
    var elId = activeEl.getAttribute('data-wb-el');
    if (!elId) return;
    delete overrides[elId];
    wbApplyOverrideToEl(activeEl, null);
    positionControls();
    if (window.parent) {
      window.parent.postMessage({ type: 'fk_wb_el_reset', elId: elId }, '*');
    }
  });

  // Live-Updates vom Inspector ohne Iframe-Reload empfangen
  window.addEventListener('message', function(ev) {
    if (!ev || !ev.data) return;
    var msg = ev.data;
    if (msg.type === 'fk_wb_apply_override' && msg.elId) {
      var tEl = document.querySelector('[data-wb-el="' + msg.elId + '"]');
      if (tEl) {
        if (msg.override) {
          overrides[msg.elId] = msg.override;
          wbApplyOverrideToEl(tEl, msg.override);
        } else {
          delete overrides[msg.elId];
          wbApplyOverrideToEl(tEl, null);
        }
        if (activeEl === tEl) positionControls();
      }
    } else if (msg.type === 'fk_wb_step_resize' && msg.elId) {
      var rEl = document.querySelector('[data-wb-el="' + msg.elId + '"]');
      if (rEl) {
        activeEl = rEl;
        stepResize(msg.delta || 0);
      }
    }
  });

  // Größer / kleiner ziehen per Drag-Handle
  var dragging = false;
  var startX = 0, startY = 0, startW = 0, startH = 0, startFs = 16;

  handle.addEventListener('mousedown', function(e) {
    if (!activeEl) return;
    e.preventDefault();
    e.stopPropagation();
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    var r = activeEl.getBoundingClientRect();
    startW = r.width;
    startH = r.height;
    startFs = parseFloat(window.getComputedStyle(activeEl).fontSize) || 16;
  });

  window.addEventListener('mousemove', function(e) {
    if (!dragging || !activeEl) return;
    var dx = e.clientX - startX;
    var dy = e.clientY - startY;
    if (wbIsTextLeaf(activeEl)) {
      var scale = Math.max(10, Math.min(96, Math.round(startFs + (dx + dy) * 0.18)));
      activeEl.style.fontSize = scale + 'px';
      if (Math.abs(dx) > 12) {
        var newW = Math.max(60, Math.round(startW + dx));
        activeEl.style.width = newW + 'px';
        activeEl.style.maxWidth = '100%';
      }
    } else {
      var nw = Math.max(80, Math.round(startW + dx));
      var nh = Math.max(40, Math.round(startH + dy));
      activeEl.style.width = nw + 'px';
      activeEl.style.maxWidth = '100%';
      activeEl.style.minHeight = nh + 'px';
    }
    positionControls();
  });

  window.addEventListener('mouseup', function() {
    if (!dragging || !activeEl) return;
    dragging = false;
    var elId = activeEl.getAttribute('data-wb-el');
    if (!elId) return;
    var patch = {};
    if (activeEl.style.width) { patch.width = activeEl.style.width; patch.maxWidth = '100%'; }
    if (activeEl.style.minHeight) patch.minHeight = activeEl.style.minHeight;
    if (activeEl.style.fontSize) patch.fontSize = activeEl.style.fontSize;
    notifyOverride(elId, patch);
    positionControls();
  });

  window.addEventListener('scroll', positionControls, true);
  window.addEventListener('resize', positionControls);

  if (initialSel) {
    var initTarget = document.querySelector('[data-wb-el="' + initialSel + '"]');
    if (initTarget) {
      activeEl = initTarget;
      activeEl.classList.add('wb-el-active');
      positionControls();
    }
  }
})();
<\/script>`;
  }

  // ---- Statische Anwendung von Element-Overrides im reinen Export/Anzeige-HTML ----
  function buildStaticOverridesScript(overrides) {
    const keys = Object.keys(overrides || {});
    if (!keys.length) return "";
    const json = JSON.stringify(overrides).replace(/<\/script/gi, "<\\/script");
    return `<style>${ELEMENT_EFFECTS_CSS}</style>
<script>
(function(){
  var ov=${json};
  var SEL='h1,h2,h3,h4,p,a,button,span.badge,span.logo-txt,span.logo-slogan,span.lvl-pill,li,td,th,.price-val,.price-sub,.author,.card,.price-card,.cta-box,.pricing-banner,.hero,.section,.footer-bottom';
${ELEMENT_APPLY_HELPER_SRC}
  var c={};
  document.querySelectorAll(SEL).forEach(function(el){
    var sw=el.closest('[data-wb-sec]');
    var p=sw?sw.getAttribute('data-wb-sec'):'page';
    var kb=p+'__'+el.tagName.toLowerCase();
    c[kb]=(c[kb]||0)+1;
    var id=kb+'_'+c[kb];
    var o=ov[id];
    if(o) wbApplyOverrideToEl(el, o);
  });
})();
<\/script>`;
  }

  // ---- HTML-Generator für Live-Vorschau & HTML-Anzeige ----
  function generateWebsiteHtml(state, options) {
    const opts = options || {};
    const interactive = !!opts.interactive;
    const selectedId = opts.selectedId || "";
    const selectedElId = opts.selectedElId || "";
    const norm = normalizeState(state);
    const theme = norm.theme || {};
    const accent = theme.accentColor || "#dc2626";

    // Wenn der Nutzer eine komplette eigene HTML-Seite eingefügt hat
    if (norm.customFullHtml && norm.customFullHtml.trim()) {
      let rawDoc = norm.customFullHtml;
      const addon = interactive
        ? buildCanvasInteractiveAddon(accent, norm.elementOverrides, selectedElId)
        : buildStaticOverridesScript(norm.elementOverrides);
      if (addon) {
        if (/<\/body>/i.test(rawDoc)) {
          rawDoc = rawDoc.replace(/<\/body>/i, addon + "\n</body>");
        } else {
          rawDoc += "\n" + addon;
        }
      }
      return rawDoc;
    }

    const isLight = theme.mode === "light";
    const fontFamily =
      theme.fontStyle === "classic"
        ? "Georgia, 'Times New Roman', serif"
        : theme.fontStyle === "sport"
          ? "'Impact', 'Arial Black', 'Segoe UI', sans-serif"
          : "'Segoe UI', Roboto, Arial, sans-serif";
    const bodyFont = "'Segoe UI', Roboto, Arial, sans-serif";

    const bg = isLight ? "#f8fafc" : "#0b0b10";
    const surface = isLight ? "#ffffff" : "#15151d";
    const surface2 = isLight ? "#f1f5f9" : "#1d1d27";
    const txt = isLight ? "#0f172a" : "#f4f4f7";
    const muted = isLight ? "#475569" : "#a1a1b3";
    const border = isLight ? "#e2e8f0" : "#292938";

    const visibleSections = (norm.sections || []).filter(s => s.visible !== false);

    function wrapSection(sec, innerHtml) {
      const selClass = interactive && sec.id === selectedId ? " wb-selected-sec" : "";
      return `<div class="wb-sec-wrap${selClass}" data-wb-sec="${esc(sec.id)}">${innerHtml}</div>`;
    }

    const bodySections = visibleSections.map(sec => {
      if (sec.type === "hero") {
        const heroDesk = getDeviceCrop(sec.bgCrop, "desktop");
        const heroCls = "wb_h_" + String(sec.id || "hero").replace(/[^a-z0-9_]/gi, "");
        const heroBgCss = sec.bgImage
          ? `background: ${heroDesk.fit === "contain" ? esc(heroDesk.bgColor) : "#09090e"};`
          : `background: radial-gradient(circle at 20% 20%, ${accent}33 0%, transparent 55%), linear-gradient(135deg, ${isLight ? "#111827" : "#161622"} 0%, #09090e 100%);`;
        const heroMedia = sec.bgImage
          ? `${bannerResponsiveStyleBlock(heroCls, sec.bgCrop)}<img class="hero-bg-media ${heroCls}" src="${esc(sec.bgImage)}" alt=""><div class="hero-bg-scrim"></div>`
          : "";
        return wrapSection(sec, `
          <section class="hero ${sec.bgImage ? heroCls : ""}" style="${heroBgCss}">
            ${heroMedia}
            <div class="container hero-inner">
              ${sec.badge ? `<span class="badge">${esc(sec.badge)}</span>` : ""}
              <h1>${esc(sec.headline)}</h1>
              <p class="hero-sub">${esc(sec.subline)}</p>
              ${sec.ctaText ? `<a class="btn-primary" href="${esc(sec.ctaHref || "#")}">${esc(sec.ctaText)}</a>` : ""}
            </div>
          </section>
        `);
      }
      if (sec.type === "highlights") {
        const cards = (sec.items || []).map(it => `
          <div class="card">
            <div class="card-accent-bar"></div>
            <h3>${esc(it.title)}</h3>
            <p>${esc(it.text)}</p>
          </div>
        `).join("");
        return wrapSection(sec, `
          <section class="section">
            <div class="container">
              <div class="sec-head">
                <h2>${esc(sec.title)}</h2>
                ${sec.subtitle ? `<p>${esc(sec.subtitle)}</p>` : ""}
              </div>
              <div class="grid-4">${cards}</div>
            </div>
          </section>
        `);
      }
      if (sec.type === "pricing") {
        const pCls = "wb_p_" + String(sec.id || "price").replace(/[^a-z0-9_]/gi, "");
        const banner = sec.bannerUrl
          ? `${bannerResponsiveStyleBlock(pCls, sec.bannerCrop)}<div class="pricing-banner ${pCls}"><img src="${esc(sec.bannerUrl)}" alt="Preise und Leistung Banner"></div>`
          : "";
        const plans = (sec.plans || []).map(p => `
          <div class="price-card${p.highlight ? " is-featured" : ""}">
            ${p.highlight ? `<div class="plan-pill">Beliebteste Wahl</div>` : ""}
            <h3>${esc(p.name)}</h3>
            <div class="price-val">${esc(p.price)}</div>
            <div class="price-sub">${esc(p.period)} · ${esc(p.duration)}</div>
            <ul>${(p.features || []).map(f => `<li>✓ ${esc(f)}</li>`).join("")}</ul>
            <a class="btn-primary btn-block" href="#sec_cta">Tarif wählen</a>
          </div>
        `).join("");
        return wrapSection(sec, `
          <section class="section section-alt">
            <div class="container">
              <div class="sec-head">
                <h2>${esc(sec.title)}</h2>
                ${sec.subtitle ? `<p>${esc(sec.subtitle)}</p>` : ""}
              </div>
              ${banner}
              <div class="grid-3">${plans}</div>
            </div>
          </section>
        `);
      }
      if (sec.type === "courses") {
        const rows = (sec.courses || []).map(c => `
          <tr>
            <td><strong>${esc(c.day)}</strong></td>
            <td>${esc(c.time)}</td>
            <td><strong>${esc(c.name)}</strong></td>
            <td>${esc(c.trainer)}</td>
            <td><span class="lvl-pill">${esc(c.level || "Alle")}</span></td>
          </tr>
        `).join("");
        return wrapSection(sec, `
          <section class="section">
            <div class="container">
              <div class="sec-head">
                <h2>${esc(sec.title)}</h2>
                ${sec.subtitle ? `<p>${esc(sec.subtitle)}</p>` : ""}
              </div>
              <div class="table-wrap">
                <table>
                  <thead><tr><th>Tag</th><th>Uhrzeit</th><th>Kurs</th><th>Trainer</th><th>Level</th></tr></thead>
                  <tbody>${rows}</tbody>
                </table>
              </div>
            </div>
          </section>
        `);
      }
      if (sec.type === "hours") {
        const hRows = (sec.hours || []).map(h => `
          <div class="hour-row"><span>${esc(h.days)}</span><strong>${esc(h.time)}</strong></div>
        `).join("");
        return wrapSection(sec, `
          <section class="section section-alt">
            <div class="container">
              <div class="sec-head"><h2>${esc(sec.title)}</h2></div>
              <div class="grid-2">
                <div class="card">
                  <h3>Öffnungszeiten</h3>
                  <div class="hours-list">${hRows}</div>
                </div>
                <div class="card">
                  <h3>Kontakt &amp; Standort</h3>
                  <p class="contact-line"><strong>Adresse:</strong> ${esc(sec.address)}</p>
                  <p class="contact-line"><strong>Telefon:</strong> ${esc(sec.phone)}</p>
                  <p class="contact-line"><strong>E-Mail:</strong> ${esc(sec.email)}</p>
                </div>
              </div>
            </div>
          </section>
        `);
      }
      if (sec.type === "reviews") {
        const cards = (sec.reviews || []).map(r => {
          const stars = "★".repeat(Math.max(1, Math.min(5, Number(r.stars) || 5)));
          return `
            <div class="card">
              <div class="stars">${stars}</div>
              <p class="quote">„${esc(r.text)}“</p>
              <div class="author">— ${esc(r.author)}</div>
            </div>
          `;
        }).join("");
        return wrapSection(sec, `
          <section class="section">
            <div class="container">
              <div class="sec-head"><h2>${esc(sec.title)}</h2></div>
              <div class="grid-3">${cards}</div>
            </div>
          </section>
        `);
      }
      if (sec.type === "cta") {
        return wrapSection(sec, `
          <section class="section" id="sec_cta">
            <div class="container">
              <div class="cta-box">
                <h2>${esc(sec.title)}</h2>
                <p>${esc(sec.text)}</p>
                ${sec.buttonText ? `<a class="btn-light" href="${esc(sec.buttonHref || "#")}">${esc(sec.buttonText)}</a>` : ""}
              </div>
            </div>
          </section>
        `);
      }
      if (sec.type === "customHtml") {
        return wrapSection(sec, `<section class="section"><div class="container">${sec.html || ""}</div></section>`);
      }
      if (sec.type === "footer") {
        const cols = (sec.categories || []).map(c => `
          <div class="f-col">
            <h4>${esc(c.title)}</h4>
            <ul>${(c.items || []).map(it => `<li>${esc(it)}</li>`).join("")}</ul>
          </div>
        `).join("");
        return wrapSection(sec, `
          <footer class="site-footer">
            <div class="container">
              <div class="footer-grid">
                <div class="f-brand">
                  <div class="logo-txt">${esc(theme.studioName || "FitnessKind")}</div>
                  <p>${esc(sec.brandNote)}</p>
                </div>
                ${cols}
              </div>
              <div class="footer-bottom">${esc(sec.copyright)}</div>
            </div>
          </footer>
        `);
      }
      return "";
    }).join("\n");

    const addon = interactive
      ? buildCanvasInteractiveAddon(accent, norm.elementOverrides, selectedElId)
      : buildStaticOverridesScript(norm.elementOverrides);

    return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(theme.studioName || "FitnessKind Studio")}</title>
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: ${bg}; color: ${txt}; font-family: ${bodyFont}; line-height: 1.55; }
  h1, h2, h3, h4 { font-family: ${fontFamily}; margin: 0 0 12px 0; line-height: 1.2; }
  a { color: inherit; text-decoration: none; }
  .container { width: 100%; max-width: 1120px; margin: 0 auto; padding: 0 24px; }
  .topbar { position: sticky; top: 0; z-index: 20; background: ${surface}ee; backdrop-filter: blur(10px); border-bottom: 1px solid ${border}; }
  .topbar-inner { height: 68px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
  .logo-txt { font-family: ${fontFamily}; font-size: 1.35rem; font-weight: 800; letter-spacing: 0.02em; color: ${txt}; }
  .logo-slogan { font-size: 0.8rem; color: ${muted}; margin-left: 10px; }
  .btn-primary { display: inline-block; background: ${accent}; color: #fff; font-weight: 700; padding: 13px 26px; border-radius: 10px; transition: filter 0.18s ease; }
  .btn-primary:hover { filter: brightness(1.1); }
  .btn-block { display: block; text-align: center; width: 100%; margin-top: 18px; }
  .btn-light { display: inline-block; background: #ffffff; color: #111827; font-weight: 700; padding: 13px 28px; border-radius: 10px; }
  .hero { position: relative; overflow: hidden; padding: 88px 0; color: #ffffff; text-align: center; }
  .hero-bg-media { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; z-index: 0; pointer-events: none; }
  .hero-bg-scrim { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(10,10,16,0.52), rgba(10,10,16,0.78)); z-index: 1; pointer-events: none; }
  .hero-inner { position: relative; z-index: 2; max-width: 780px; }
  .badge { display: inline-block; font-size: 0.78rem; font-weight: 700; letter-spacing: 0.1em; padding: 6px 14px; border-radius: 999px; background: ${accent}33; border: 1px solid ${accent}; color: #fff; margin-bottom: 18px; }
  .hero h1 { font-size: clamp(2rem, 4.5vw, 3.3rem); margin-bottom: 16px; color: #fff; }
  .hero-sub { font-size: 1.08rem; color: rgba(255,255,255,0.86); margin: 0 auto 28px; max-width: 620px; }
  .section { padding: 64px 0; }
  .section-alt { background: ${surface2}; }
  .sec-head { text-align: center; max-width: 640px; margin: 0 auto 38px; }
  .sec-head h2 { font-size: clamp(1.5rem, 3vw, 2.2rem); }
  .sec-head p { margin: 0; color: ${muted}; }
  .grid-4 { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 20px; }
  .grid-3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 22px; }
  .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 22px; }
  .card { background: ${surface}; border: 1px solid ${border}; border-radius: 16px; padding: 24px; }
  .card-accent-bar { width: 38px; height: 4px; border-radius: 4px; background: ${accent}; margin-bottom: 14px; }
  .card p { margin: 0; color: ${muted}; font-size: 0.94rem; }
  .pricing-banner { width: 100%; height: 280px; border-radius: 16px; overflow: hidden; margin-bottom: 28px; border: 1px solid ${border}; }
  .pricing-banner img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .price-card { position: relative; background: ${surface}; border: 1.5px solid ${border}; border-radius: 18px; padding: 28px 24px; display: flex; flex-direction: column; }
  .price-card.is-featured { border-color: ${accent}; box-shadow: 0 12px 32px ${accent}25; }
  .plan-pill { position: absolute; top: -12px; right: 18px; background: ${accent}; color: #fff; font-size: 0.75rem; font-weight: 700; padding: 4px 12px; border-radius: 999px; }
  .price-val { font-size: 2rem; font-weight: 800; color: ${accent}; margin: 6px 0 4px; }
  .price-sub { font-size: 0.85rem; color: ${muted}; margin-bottom: 18px; }
  .price-card ul { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 9px; flex: 1; font-size: 0.94rem; }
  .table-wrap { overflow-x: auto; background: ${surface}; border: 1px solid ${border}; border-radius: 14px; }
  table { width: 100%; border-collapse: collapse; font-size: 0.94rem; }
  th, td { padding: 14px 16px; text-align: left; border-bottom: 1px solid ${border}; }
  th { font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.05em; color: ${muted}; }
  tr:last-child td { border-bottom: none; }
  .lvl-pill { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 0.78rem; font-weight: 600; background: ${accent}1f; color: ${accent}; }
  .hours-list { display: flex; flex-direction: column; gap: 10px; margin-top: 10px; }
  .hour-row { display: flex; justify-content: space-between; padding-bottom: 8px; border-bottom: 1px solid ${border}; font-size: 0.94rem; }
  .hour-row:last-child { border-bottom: none; padding-bottom: 0; }
  .contact-line { margin: 0 0 10px 0 !important; color: ${txt} !important; }
  .stars { color: #f59e0b; font-size: 1.15rem; margin-bottom: 10px; letter-spacing: 2px; }
  .quote { font-style: italic; margin-bottom: 14px !important; }
  .author { font-weight: 700; font-size: 0.9rem; color: ${txt}; }
  .cta-box { background: linear-gradient(135deg, ${accent}, #111827); color: #fff; border-radius: 20px; padding: 44px 28px; text-align: center; }
  .cta-box h2 { color: #fff; font-size: clamp(1.5rem, 3vw, 2.2rem); }
  .cta-box p { max-width: 600px; margin: 0 auto 24px; color: rgba(255,255,255,0.9); }
  .site-footer { background: ${isLight ? "#0f172a" : "#07070b"}; color: #e2e8f0; padding: 52px 0 28px; border-top: 2px solid ${accent}; }
  .site-footer .logo-txt { color: #fff; margin-bottom: 10px; }
  .footer-grid { display: grid; grid-template-columns: 1.6fr repeat(auto-fit, minmax(150px, 1fr)); gap: 28px; margin-bottom: 32px; }
  .f-brand p { margin: 0; color: #94a3b8; font-size: 0.9rem; max-width: 300px; }
  .f-col h4 { color: #fff; font-size: 0.88rem; text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 12px; }
  .f-col ul { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 8px; font-size: 0.9rem; color: #94a3b8; }
  .footer-bottom { border-top: 1px solid rgba(255,255,255,0.1); padding-top: 18px; font-size: 0.84rem; color: #94a3b8; text-align: center; }
  ${norm.learnedCss || ""}
</style>
</head>
<body>
  <header class="topbar">
    <div class="container topbar-inner">
      <div><span class="logo-txt">${esc(theme.studioName || "FitnessKind")}</span><span class="logo-slogan">${esc(theme.slogan || "")}</span></div>
      <a class="btn-primary" style="padding:9px 18px; font-size:0.88rem;" href="webapp.html">Mitglieder-Login</a>
    </div>
  </header>
  ${bodySections}
  ${addon}
</body>
</html>`;
  }

  function buildCssForLearnedTool(tool) {
    if (!tool || !tool.selector) return "";
    const sel = String(tool.selector).trim();
    const vals = tool.values || {};
    const rules = [];
    if (vals.accentColor) {
      if (/form/i.test(sel)) {
        rules.push(`${sel} button, ${sel} input[type="submit"] { background-color: ${vals.accentColor} !important; border-color: ${vals.accentColor} !important; }`);
      } else if (/table/i.test(sel)) {
        rules.push(`${sel} th { background-color: ${vals.accentColor} !important; color: #ffffff !important; }`);
      } else if (/details/i.test(sel)) {
        rules.push(`${sel} { border-color: ${vals.accentColor} !important; } ${sel} summary { color: ${vals.accentColor} !important; }`);
      } else if (/marquee|ticker/i.test(sel)) {
        rules.push(`${sel} { background-color: ${vals.accentColor} !important; color: #ffffff !important; padding: 8px 12px; }`);
      } else if (/progress|meter/i.test(sel)) {
        rules.push(`${sel} { accent-color: ${vals.accentColor} !important; }`);
      } else {
        rules.push(`${sel} { border-color: ${vals.accentColor} !important; color: ${vals.accentColor} !important; }`);
      }
    }
    const decls = [];
    if (vals.borderRadius != null) decls.push(`border-radius: ${Number(vals.borderRadius)}px !important;`);
    if (vals.height != null) decls.push(`height: ${Number(vals.height)}px !important;`);
    if (vals.fontSize != null) decls.push(`font-size: ${Number(vals.fontSize)}px !important;`);
    if (vals.padding != null) decls.push(`padding: ${Number(vals.padding)}px !important;`);
    if (decls.length) rules.push(`${sel} { ${decls.join(" ")} }`);
    return `/* Learned Tool: ${tool.id} */\n` + rules.join("\n");
  }

  function mergeLearnedToolCss(existingCss, tool) {
    const marker = `/* Learned Tool: ${tool.id} */`;
    const block = buildCssForLearnedTool(tool);
    const prev = String(existingCss || "");
    const re = new RegExp(`/\\* Learned Tool: ${tool.id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\*/[\\s\\S]*?(?=/\\* Learned Tool:|$)`, "g");
    const cleaned = prev.replace(re, "").trim();
    return (cleaned ? cleaned + "\n" : "") + block;
  }

  // ---- Haupt-Instanz öffnen ----
  function open(container, options) {
    if (!container) return;
    const opts = options || {};

    let stored = loadStoredProject();
    if (!stored) {
      const initial = createTemplateState("premium");
      stored = {
        version: 1,
        savedAt: null,
        note: "Standard-Vorlage",
        current: deepClone(initial),
        history: []
      };
    }

    let project = deepClone(stored);
    let draft = normalizeState(deepClone(project.current));
    let selectedTarget = "global";
    let selectedElId = "";
    let selectedElMeta = null; // { elId, tag, isText, text }
    let inspectorTab = "section"; // "section" | "element"
    let selectedCharIdx = 0;
    // previewMode: "draft" | "live_site" (Aktuelle Version = identisch zu Seiten Vorschau) | "history_preview"
    let previewMode = "draft";
    let historyPreviewEntry = null;
    let liveSiteSource = "standard"; // "standard" (webseite.html) | "builder"
    let deviceWidth = "100%";
    let showAddDrawer = false;
    let showVersionModal = false;
    let showSaveModal = false;
    let showCodeEditorModal = false;
    let showViewHtmlModal = false;

    function isDirty() {
      return JSON.stringify(draft) !== JSON.stringify(normalizeState(project.current));
    }

    function setFeedback(msg, isError) {
      const bar = document.getElementById("wbToastBar");
      if (!bar) return;
      if (!msg) {
        bar.style.display = "none";
        return;
      }
      bar.textContent = msg;
      bar.classList.toggle("is-error", !!isError);
      bar.style.display = "block";
    }

    function refreshTopbarState() {
      const dirty = isDirty();
      const verBadge = document.getElementById("wbVersionBadge");
      const dirtyBadge = document.getElementById("wbDirtyBadge");
      const discardBtn = document.getElementById("wbDiscardBtn");
      const currentVerBtn = document.getElementById("wbShowCurrentBtn");
      const modeBanner = document.getElementById("wbPreviewModeBanner");
      const liveControls = document.getElementById("wbLivePreviewControls");

      if (verBadge) {
        verBadge.textContent = `Version: ${versionLabel(project.version)}${project.savedAt ? " · " + formatTs(project.savedAt) : " · Standard"}`;
      }
      if (dirtyBadge) {
        dirtyBadge.style.display = dirty ? "inline-flex" : "none";
      }
      if (discardBtn) {
        discardBtn.disabled = !dirty;
      }
      if (currentVerBtn) {
        currentVerBtn.classList.toggle("is-active-mode", previewMode === "live_site");
        currentVerBtn.textContent = previewMode === "live_site" ? "Zurück zum Bearbeiten" : "Aktuelle Version";
      }
      if (liveControls) {
        liveControls.style.display = previewMode === "live_site" ? "inline-flex" : "none";
      }
      if (modeBanner) {
        if (previewMode === "live_site") {
          modeBanner.style.display = "flex";
          modeBanner.querySelector("span").textContent =
            liveSiteSource === "builder"
              ? `Aktuelle Version (Builder ${versionLabel(project.version)}) – identisch zu „Seiten Vorschau“.`
              : "Aktuelle Version (webseite.html) – identisch zum Reiter „Seiten Vorschau“.";
        } else if (previewMode === "history_preview" && historyPreviewEntry) {
          modeBanner.style.display = "flex";
          modeBanner.querySelector("span").textContent =
            `Vorschau aus Versionsverlauf: ${versionLabel(historyPreviewEntry.version)} (${formatTs(historyPreviewEntry.savedAt)})${historyPreviewEntry.note ? " – " + historyPreviewEntry.note : ""}`;
        } else {
          modeBanner.style.display = "none";
        }
      }
    }

    function refreshCanvas() {
      const frame = document.getElementById("wbCanvasFrame");
      if (!frame) return;

      if (previewMode === "live_site") {
        if (liveSiteSource === "builder" && project.savedAt) {
          frame.removeAttribute("src");
          frame.srcdoc = generateWebsiteHtml(project.current, { interactive: false });
        } else {
          frame.removeAttribute("srcdoc");
          frame.src = "webseite.html?preview=" + Date.now();
        }
      } else if (previewMode === "history_preview" && historyPreviewEntry) {
        frame.removeAttribute("src");
        frame.srcdoc = generateWebsiteHtml(historyPreviewEntry.state, { interactive: false });
      } else {
        frame.removeAttribute("src");
        frame.srcdoc = generateWebsiteHtml(draft, {
          interactive: true,
          selectedId: selectedTarget,
          selectedElId: selectedElId
        });
      }

      const stage = frame.parentElement;
      const bDev = deviceWidth === "390px" ? "mobile" : (deviceWidth === "768px" ? "tablet" : "desktop");
      fitScaledPreviewFrame(stage, frame, bDev);
      refreshTopbarState();
    }

    function renderSectionList() {
      const listEl = document.getElementById("wbSectionList");
      if (!listEl) return;

      const globalActive = selectedTarget === "global" ? " active" : "";
      let html = `
        <button type="button" class="wb-sec-item wb-sec-global${globalActive}" data-select="global">
          <div class="wb-sec-main"><span class="wb-sec-name">Studio-Design &amp; Farben</span></div>
          <span class="wb-sec-tag">Global</span>
        </button>
      `;

      if (draft.customFullHtml && draft.customFullHtml.trim()) {
        html += `
          <div class="wb-sec-item active" data-select="customFull">
            <div class="wb-sec-main"><span class="wb-sec-name">Eigener HTML-Vollcode</span></div>
            <div class="wb-sec-actions">
              <button type="button" class="wb-mini-btn wb-mini-del" id="wbClearFullHtmlBtn" title="Vollcode entfernen">×</button>
            </div>
          </div>
        `;
      }

      html += draft.sections.map((sec, idx) => {
        const meta = BLOCK_CATALOG.find(b => b.type === sec.type) || { label: sec.type };
        const isSel = selectedTarget === sec.id ? " active" : "";
        const isHidden = sec.visible === false ? " is-hidden" : "";
        return `
          <div class="wb-sec-item${isSel}${isHidden}" data-select="${esc(sec.id)}">
            <div class="wb-sec-main">
              <span class="wb-sec-name">${esc(sec.type === "customHtml" && sec.title ? sec.title : meta.label)}</span>
            </div>
            <div class="wb-sec-actions">
              <button type="button" class="wb-mini-btn" data-act="up" data-idx="${idx}" title="Nach oben" ${idx === 0 ? "disabled" : ""}>↑</button>
              <button type="button" class="wb-mini-btn" data-act="down" data-idx="${idx}" title="Nach unten" ${idx === draft.sections.length - 1 ? "disabled" : ""}>↓</button>
              <button type="button" class="wb-mini-btn" data-act="vis" data-idx="${idx}" title="Ein-/Ausblenden">${sec.visible === false ? "○" : "●"}</button>
              <button type="button" class="wb-mini-btn wb-mini-del" data-act="del" data-idx="${idx}" title="Entfernen">×</button>
            </div>
          </div>
        `;
      }).join("");

      listEl.innerHTML = html;

      const clearFullBtn = document.getElementById("wbClearFullHtmlBtn");
      if (clearFullBtn) {
        clearFullBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          draft.customFullHtml = "";
          selectedTarget = "global";
          renderSectionList();
          renderInspector();
          refreshCanvas();
          setFeedback("Eigener HTML-Vollcode entfernt – Baukasten-Sektionen wieder aktiv.");
        });
      }

      listEl.querySelectorAll("[data-select]").forEach(el => {
        el.addEventListener("click", (e) => {
          if (e.target.closest("[data-act]") || e.target.id === "wbClearFullHtmlBtn") return;
          const target = el.getAttribute("data-select");
          if (target === "customFull") {
            openCodeEditor();
            return;
          }
          selectedTarget = target;
          selectedElId = "";
          selectedElMeta = null;
          inspectorTab = "section";
          if (previewMode !== "draft") previewMode = "draft";
          renderSectionList();
          renderInspector();
          refreshCanvas();
        });
      });

      listEl.querySelectorAll("[data-act]").forEach(btn => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const act = btn.getAttribute("data-act");
          const idx = Number(btn.getAttribute("data-idx"));
          if (act === "up" && idx > 0) {
            const tmp = draft.sections[idx - 1];
            draft.sections[idx - 1] = draft.sections[idx];
            draft.sections[idx] = tmp;
          } else if (act === "down" && idx < draft.sections.length - 1) {
            const tmp = draft.sections[idx + 1];
            draft.sections[idx + 1] = draft.sections[idx];
            draft.sections[idx] = tmp;
          } else if (act === "vis") {
            draft.sections[idx].visible = draft.sections[idx].visible === false ? true : false;
          } else if (act === "del") {
            const removed = draft.sections.splice(idx, 1)[0];
            if (removed && selectedTarget === removed.id) selectedTarget = "global";
          }
          renderSectionList();
          renderInspector();
          refreshCanvas();
        });
      });
    }

    function pushElementOverrideToCanvas(elId, ovObj) {
      const frame = document.getElementById("wbCanvasFrame");
      if (frame && frame.contentWindow && previewMode === "draft") {
        frame.contentWindow.postMessage({
          type: "fk_wb_apply_override",
          elId,
          override: ovObj || null
        }, "*");
      }
      refreshTopbarState();
    }

    function getElOverride(elId) {
      draft.elementOverrides = draft.elementOverrides || {};
      if (!draft.elementOverrides[elId]) {
        draft.elementOverrides[elId] = {};
      }
      return draft.elementOverrides[elId];
    }

    function hasMultiCharWordOrNumber(str) {
      return /[A-Za-zÄÖÜäöüß]{2,}|\d{2,}/.test(String(str || ""));
    }

    function renderElementInspector(insp, titleEl) {
      const meta = selectedElMeta;
      if (!meta || !meta.elId) {
        inspectorTab = "section";
        renderInspector();
        return;
      }

      const elId = meta.elId;
      const ov = (draft.elementOverrides && draft.elementOverrides[elId]) ? draft.elementOverrides[elId] : {};
      const currentText = typeof ov.text === "string" ? ov.text : (meta.text || "");
      const isText = !!meta.isText;
      const allowPerChar = isText && hasMultiCharWordOrNumber(currentText);
      const colorMode = ov.colorMode || "none";
      const colorTarget = ov.colorTarget || (isText ? "text" : "bg");
      const solidColor = ov.solidColor || "#ef4444";
      const gradStart = ov.gradStart || "#ef4444";
      const gradEnd = ov.gradEnd || "#f59e0b";
      const gradAngle = ov.gradAngle || "90deg";
      const readability = ov.readability || "normal";
      const animation = ov.animation || "none";
      const decor = ov.decor || {};

      titleEl.textContent = `Element: <${meta.tag}>`;

      const paletteSwatches = [
        "#ffffff", "#111827", "#ef4444", "#f97316", "#facc15",
        "#22c55e", "#06b6d4", "#3b82f6", "#a855f7", "#ec4899"
      ];
      const gradPresets = [
        { name: "Feuer", a: "#ef4444", b: "#f59e0b" },
        { name: "Gold", a: "#facc15", b: "#d97706" },
        { name: "Neon", a: "#22c55e", b: "#06b6d4" },
        { name: "Ozean", a: "#3b82f6", b: "#8b5cf6" },
        { name: "Pink", a: "#ec4899", b: "#ef4444" }
      ];

      // Zeichen-Leiste für Buchstaben & Ziffern (ab 2 Zeichen in einem Wort oder einer Zahl)
      let charEditorHtml = "";
      if (colorMode === "chars" && allowPerChar) {
        const chars = Array.from(currentText);
        if (selectedCharIdx >= chars.length) selectedCharIdx = 0;
        const charStyles = ov.charStyles || {};
        const selStyle = charStyles[String(selectedCharIdx)] || { mode: "solid", color: "#ef4444", start: "#ef4444", end: "#f59e0b", angle: "135deg" };

        const charButtons = chars.map((ch, idx) => {
          const cs = charStyles[String(idx)];
          const isSel = idx === selectedCharIdx;
          const isSpace = ch === " ";
          let previewStyle = "";
          if (cs && cs.mode === "gradient" && cs.start && cs.end) {
            previewStyle = `background:linear-gradient(${cs.angle || "135deg"},${cs.start},${cs.end}); -webkit-background-clip:text; background-clip:text; color:transparent;`;
          } else if (cs && cs.color) {
            previewStyle = `color:${cs.color};`;
          }
          return `<button type="button" class="wb-char-pill${isSel ? " active" : ""}${isSpace ? " is-space" : ""}" data-ch-idx="${idx}" title="Zeichen ${idx + 1}: ${isSpace ? "Leerzeichen" : esc(ch)}"><span style="${previewStyle}">${isSpace ? "␣" : esc(ch)}</span></button>`;
        }).join("");

        charEditorHtml = `
          <div class="wb-char-panel">
            <div class="wb-char-hint">Buchstabe / Ziffer auswählen (Zeichen ${selectedCharIdx + 1}: „${esc(chars[selectedCharIdx] || "")}“):</div>
            <div class="wb-char-strip">${charButtons}</div>
            <div class="wb-pill-row" style="margin-top:8px;">
              <button type="button" class="wb-pill${(selStyle.mode || "solid") === "solid" ? " active" : ""}" data-ch-mode="solid">Einzelton</button>
              <button type="button" class="wb-pill${selStyle.mode === "gradient" ? " active" : ""}" data-ch-mode="gradient">Farbverlauf</button>
            </div>
            ${selStyle.mode === "gradient" ? `
              <div class="wb-2col" style="margin-top:6px;">
                <label class="wb-mini-lbl">Start <input type="color" id="wbChGradA" value="${esc(selStyle.start || "#ef4444")}"></label>
                <label class="wb-mini-lbl">Ende <input type="color" id="wbChGradB" value="${esc(selStyle.end || "#f59e0b")}"></label>
              </div>
            ` : `
              <div class="wb-color-row" style="margin-top:6px;">
                <input type="color" id="wbChSolidColor" value="${esc(selStyle.color || "#ef4444")}">
                <div class="wb-swatches">
                  ${paletteSwatches.slice(0, 8).map(c => `<button type="button" class="wb-swatch" data-ch-swatch="${c}" style="background:${c};"></button>`).join("")}
                </div>
              </div>
            `}
            <button type="button" class="wb-tpl-btn" id="wbChResetBtn" style="margin-top:8px; width:100%;">Alle Zeichen-Farben zurücksetzen</button>
          </div>
        `;
      }

      insp.innerHTML = `
        <div class="wb-insp-tabs">
          <button type="button" class="wb-insp-tab active" data-itab="element">Element</button>
          <button type="button" class="wb-insp-tab" data-itab="section">Baustein</button>
        </div>

        <!-- 1. Text & Größe -->
        <div class="wb-el-group">
          <div class="wb-el-group-title">Text &amp; Größe</div>
          ${isText ? `
            <div class="wb-field">
              <textarea rows="2" id="wbElTextInput" placeholder="Text eingeben…">${esc(currentText)}</textarea>
            </div>
          ` : ""}
          <div class="wb-pill-row">
            <button type="button" class="wb-pill" id="wbElSmallerBtn">− Kleiner</button>
            <button type="button" class="wb-pill" id="wbElBiggerBtn">+ Größer</button>
            <button type="button" class="wb-pill wb-pill-danger" id="wbElResetAllBtn">Reset</button>
          </div>
        </div>

        <!-- 2. Farbpalette -->
        <div class="wb-el-group">
          <div class="wb-el-group-title">Farbpalette</div>
          <div class="wb-pill-row">
            <button type="button" class="wb-pill${colorMode === "none" ? " active" : ""}" data-cmode="none">Standard</button>
            <button type="button" class="wb-pill${colorMode === "solid" ? " active" : ""}" data-cmode="solid">Farbton</button>
            <button type="button" class="wb-pill${colorMode === "gradient" ? " active" : ""}" data-cmode="gradient">Verlauf</button>
            ${allowPerChar ? `<button type="button" class="wb-pill${colorMode === "chars" ? " active" : ""}" data-cmode="chars">Einzelzeichen</button>` : ""}
          </div>

          ${(colorMode === "solid" || colorMode === "gradient") && isText ? `
            <div class="wb-pill-row" style="margin-top:6px;">
              <button type="button" class="wb-pill${colorTarget === "text" ? " active" : ""}" data-ctarget="text">Auf Text</button>
              <button type="button" class="wb-pill${colorTarget === "bg" ? " active" : ""}" data-ctarget="bg">Auf Hintergrund</button>
            </div>
          ` : ""}

          ${colorMode === "solid" ? `
            <div class="wb-color-row" style="margin-top:8px;">
              <input type="color" id="wbElSolidColor" value="${esc(solidColor)}">
              <div class="wb-swatches">
                ${paletteSwatches.map(c => `<button type="button" class="wb-swatch" data-el-swatch="${c}" style="background:${c};"></button>`).join("")}
              </div>
            </div>
          ` : ""}

          ${colorMode === "gradient" ? `
            <div class="wb-2col" style="margin-top:8px;">
              <label class="wb-mini-lbl">Farbe 1 <input type="color" id="wbElGradStart" value="${esc(gradStart)}"></label>
              <label class="wb-mini-lbl">Farbe 2 <input type="color" id="wbElGradEnd" value="${esc(gradEnd)}"></label>
            </div>
            <div class="wb-pill-row" style="margin-top:6px;">
              ${["90deg","135deg","180deg","45deg"].map(ang => `<button type="button" class="wb-pill${gradAngle === ang ? " active" : ""}" data-gang="${ang}">${ang}</button>`).join("")}
            </div>
            <div class="wb-grad-presets">
              ${gradPresets.map(gp => `<button type="button" class="wb-grad-chip" data-ga="${gp.a}" data-gb="${gp.b}" style="background:linear-gradient(90deg,${gp.a},${gp.b});" title="${gp.name}">${gp.name}</button>`).join("")}
            </div>
          ` : ""}

          ${charEditorHtml}
        </div>

        <!-- 3. Lesbarkeit -->
        <div class="wb-el-group">
          <div class="wb-el-group-title">Lesbarkeit</div>
          <div class="wb-pill-row">
            <button type="button" class="wb-pill${readability === "normal" ? " active" : ""}" data-read="normal">Normal</button>
            <button type="button" class="wb-pill${readability === "lighter" ? " active" : ""}" data-read="lighter">Heller</button>
            <button type="button" class="wb-pill${readability === "darker" ? " active" : ""}" data-read="darker">Dunkler</button>
            <button type="button" class="wb-pill${readability === "faded" ? " active" : ""}" data-read="faded">Verblassen</button>
            <button type="button" class="wb-pill${readability === "bold" ? " active" : ""}" data-read="bold">Kräftig</button>
          </div>
        </div>

        <!-- 4. Inhalt animieren -->
        <div class="wb-el-group">
          <div class="wb-el-group-title">Inhalt animieren</div>
          <div class="wb-pill-row">
            <button type="button" class="wb-pill${animation === "none" ? " active" : ""}" data-anim="none">Keine</button>
            <button type="button" class="wb-pill${animation === "bounce" ? " active" : ""}" data-anim="bounce">Hüpfen</button>
            <button type="button" class="wb-pill${animation === "inflate" ? " active" : ""}" data-anim="inflate">Aufblasen</button>
            <button type="button" class="wb-pill${animation === "pop" ? " active" : ""}" data-anim="pop">Platzen</button>
            <button type="button" class="wb-pill${animation === "spin" ? " active" : ""}" data-anim="spin">Um eigene Achse rotieren</button>
            <button type="button" class="wb-pill${animation === "mirror" ? " active" : ""}" data-anim="mirror">Spiegelverkehrt</button>
          </div>
        </div>

        <!-- 5. Texteditor -->
        ${isText ? `
        <div class="wb-el-group">
          <div class="wb-el-group-title">Texteditor</div>
          <div class="wb-pill-row">
            <button type="button" class="wb-pill${decor.strike ? " active" : ""}" data-dec="strike">Durchgestrichen</button>
            <button type="button" class="wb-pill${decor.underline ? " active" : ""}" data-dec="underline">Unterstreichen</button>
            <button type="button" class="wb-pill${decor.highlight ? " active" : ""}" data-dec="highlight">Markieren</button>
            <button type="button" class="wb-pill${decor.circle ? " active" : ""}" data-dec="circle">Einkreisen</button>
            <button type="button" class="wb-pill${decor.overpaint ? " active" : ""}" data-dec="overpaint">Übermalen</button>
          </div>

          ${decor.highlight ? `
            <div class="wb-sub-opt">
              <span>Markerfarbe:</span>
              <div class="wb-swatches">
                ${["#facc15","#ef4444","#4ade80","#38bdf8","#f472b6"].map(c => `<button type="button" class="wb-swatch" data-hl-c="${c}" style="background:${c};"></button>`).join("")}
              </div>
            </div>
          ` : ""}

          ${decor.circle ? `
            <div class="wb-sub-opt">
              <span>Kreisfarbe:</span>
              <div class="wb-swatches">
                ${["#ef4444","#facc15","#22c55e","#3b82f6","#ffffff"].map(c => `<button type="button" class="wb-swatch" data-ci-c="${c}" style="background:${c};"></button>`).join("")}
              </div>
            </div>
          ` : ""}

          ${decor.overpaint ? `
            <div class="wb-sub-opt" style="flex-direction:column; align-items:stretch; gap:6px;">
              <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
                <span>Übermal-Farbe:</span>
                <div class="wb-swatches">
                  ${["#ef4444","#f97316","#22c55e","#3b82f6","#111827"].map(c => `<button type="button" class="wb-swatch" data-op-c="${c}" style="background:${c};"></button>`).join("")}
                </div>
              </div>
              <input type="text" id="wbOverpaintNewText" placeholder="Neuer Preis / Ersatztext (z. B. 29,90 €)" value="${esc(decor.overpaintNewText || "")}">
            </div>
          ` : ""}
        </div>
        ` : ""}
      `;

      // Tab-Wechsel Element <-> Baustein
      insp.querySelectorAll("[data-itab]").forEach(btn => {
        btn.addEventListener("click", () => {
          inspectorTab = btn.getAttribute("data-itab");
          renderInspector();
        });
      });

      function updateEl(mutator, rerenderPanel) {
        const cur = getElOverride(elId);
        mutator(cur);
        pushElementOverrideToCanvas(elId, cur);
        if (rerenderPanel) renderInspector();
      }

      // Text & Größe
      const txtInp = document.getElementById("wbElTextInput");
      if (txtInp) {
        txtInp.addEventListener("input", () => {
          meta.text = txtInp.value;
          updateEl(cur => { cur.text = txtInp.value; }, false);
        });
      }
      document.getElementById("wbElSmallerBtn").addEventListener("click", () => {
        const frame = document.getElementById("wbCanvasFrame");
        if (frame && frame.contentWindow) frame.contentWindow.postMessage({ type: "fk_wb_step_resize", elId, delta: -1 }, "*");
      });
      document.getElementById("wbElBiggerBtn").addEventListener("click", () => {
        const frame = document.getElementById("wbCanvasFrame");
        if (frame && frame.contentWindow) frame.contentWindow.postMessage({ type: "fk_wb_step_resize", elId, delta: 1 }, "*");
      });
      document.getElementById("wbElResetAllBtn").addEventListener("click", () => {
        if (draft.elementOverrides) delete draft.elementOverrides[elId];
        pushElementOverrideToCanvas(elId, null);
        renderInspector();
      });

      // Farbpalette Modus & Ziel
      insp.querySelectorAll("[data-cmode]").forEach(btn => {
        btn.addEventListener("click", () => {
          const m = btn.getAttribute("data-cmode");
          updateEl(cur => {
            cur.colorMode = m;
            if (m === "solid" && !cur.solidColor) cur.solidColor = "#ef4444";
            if (m === "gradient") {
              if (!cur.gradStart) cur.gradStart = "#ef4444";
              if (!cur.gradEnd) cur.gradEnd = "#f59e0b";
              if (!cur.gradAngle) cur.gradAngle = "90deg";
            }
            if (m === "chars" && !cur.charStyles) cur.charStyles = {};
          }, true);
        });
      });
      insp.querySelectorAll("[data-ctarget]").forEach(btn => {
        btn.addEventListener("click", () => {
          updateEl(cur => { cur.colorTarget = btn.getAttribute("data-ctarget"); }, true);
        });
      });

      // Einfarbig
      const solidInp = document.getElementById("wbElSolidColor");
      if (solidInp) {
        solidInp.addEventListener("input", () => updateEl(cur => { cur.colorMode = "solid"; cur.solidColor = solidInp.value; }, false));
      }
      insp.querySelectorAll("[data-el-swatch]").forEach(btn => {
        btn.addEventListener("click", () => {
          const c = btn.getAttribute("data-el-swatch");
          if (solidInp) solidInp.value = c;
          updateEl(cur => { cur.colorMode = "solid"; cur.solidColor = c; }, false);
        });
      });

      // Farbverlauf
      const gStart = document.getElementById("wbElGradStart");
      const gEnd = document.getElementById("wbElGradEnd");
      if (gStart) gStart.addEventListener("input", () => updateEl(cur => { cur.colorMode = "gradient"; cur.gradStart = gStart.value; }, false));
      if (gEnd) gEnd.addEventListener("input", () => updateEl(cur => { cur.colorMode = "gradient"; cur.gradEnd = gEnd.value; }, false));
      insp.querySelectorAll("[data-gang]").forEach(btn => {
        btn.addEventListener("click", () => updateEl(cur => { cur.colorMode = "gradient"; cur.gradAngle = btn.getAttribute("data-gang"); }, true));
      });
      insp.querySelectorAll("[data-ga]").forEach(btn => {
        btn.addEventListener("click", () => {
          const a = btn.getAttribute("data-ga");
          const b = btn.getAttribute("data-gb");
          updateEl(cur => { cur.colorMode = "gradient"; cur.gradStart = a; cur.gradEnd = b; }, true);
        });
      });

      // Einzelzeichen (Buchstaben / Ziffern)
      insp.querySelectorAll("[data-ch-idx]").forEach(btn => {
        btn.addEventListener("click", () => {
          selectedCharIdx = Number(btn.getAttribute("data-ch-idx"));
          renderInspector();
        });
      });
      insp.querySelectorAll("[data-ch-mode]").forEach(btn => {
        btn.addEventListener("click", () => {
          const m = btn.getAttribute("data-ch-mode");
          updateEl(cur => {
            cur.colorMode = "chars";
            cur.charStyles = cur.charStyles || {};
            const k = String(selectedCharIdx);
            cur.charStyles[k] = Object.assign({ color: "#ef4444", start: "#ef4444", end: "#f59e0b", angle: "135deg" }, cur.charStyles[k] || {}, { mode: m });
          }, true);
        });
      });
      const chSolid = document.getElementById("wbChSolidColor");
      if (chSolid) {
        chSolid.addEventListener("input", () => updateEl(cur => {
          cur.colorMode = "chars";
          cur.charStyles = cur.charStyles || {};
          cur.charStyles[String(selectedCharIdx)] = { mode: "solid", color: chSolid.value };
        }, true));
      }
      insp.querySelectorAll("[data-ch-swatch]").forEach(btn => {
        btn.addEventListener("click", () => {
          const c = btn.getAttribute("data-ch-swatch");
          updateEl(cur => {
            cur.colorMode = "chars";
            cur.charStyles = cur.charStyles || {};
            cur.charStyles[String(selectedCharIdx)] = { mode: "solid", color: c };
          }, true);
        });
      });
      const chGA = document.getElementById("wbChGradA");
      const chGB = document.getElementById("wbChGradB");
      if (chGA && chGB) {
        const syncChGrad = () => updateEl(cur => {
          cur.colorMode = "chars";
          cur.charStyles = cur.charStyles || {};
          cur.charStyles[String(selectedCharIdx)] = { mode: "gradient", start: chGA.value, end: chGB.value, angle: "135deg" };
        }, true);
        chGA.addEventListener("input", syncChGrad);
        chGB.addEventListener("input", syncChGrad);
      }
      const chReset = document.getElementById("wbChResetBtn");
      if (chReset) {
        chReset.addEventListener("click", () => updateEl(cur => { cur.charStyles = {}; }, true));
      }

      // Lesbarkeit
      insp.querySelectorAll("[data-read]").forEach(btn => {
        btn.addEventListener("click", () => updateEl(cur => { cur.readability = btn.getAttribute("data-read"); }, true));
      });

      // Inhalt animieren
      insp.querySelectorAll("[data-anim]").forEach(btn => {
        btn.addEventListener("click", () => updateEl(cur => { cur.animation = btn.getAttribute("data-anim"); }, true));
      });

      // Texteditor
      insp.querySelectorAll("[data-dec]").forEach(btn => {
        btn.addEventListener("click", () => {
          const dk = btn.getAttribute("data-dec");
          updateEl(cur => {
            cur.decor = cur.decor || {};
            cur.decor[dk] = !cur.decor[dk];
          }, true);
        });
      });
      insp.querySelectorAll("[data-hl-c]").forEach(btn => {
        btn.addEventListener("click", () => updateEl(cur => {
          cur.decor = cur.decor || {};
          cur.decor.highlight = true;
          cur.decor.highlightColor = btn.getAttribute("data-hl-c");
        }, false));
      });
      insp.querySelectorAll("[data-ci-c]").forEach(btn => {
        btn.addEventListener("click", () => updateEl(cur => {
          cur.decor = cur.decor || {};
          cur.decor.circle = true;
          cur.decor.circleColor = btn.getAttribute("data-ci-c");
        }, false));
      });
      insp.querySelectorAll("[data-op-c]").forEach(btn => {
        btn.addEventListener("click", () => updateEl(cur => {
          cur.decor = cur.decor || {};
          cur.decor.overpaint = true;
          cur.decor.overpaintColor = btn.getAttribute("data-op-c");
        }, false));
      });
      const opNewInp = document.getElementById("wbOverpaintNewText");
      if (opNewInp) {
        opNewInp.addEventListener("input", () => updateEl(cur => {
          cur.decor = cur.decor || {};
          cur.decor.overpaint = true;
          cur.decor.overpaintNewText = opNewInp.value;
        }, false));
      }
    }

    function renderInspector() {
      const insp = document.getElementById("wbInspectorBody");
      const titleEl = document.getElementById("wbInspectorTitle");
      if (!insp || !titleEl) return;

      if (inspectorTab === "element" && selectedElMeta && selectedElMeta.elId) {
        renderElementInspector(insp, titleEl);
        return;
      }

      const backToElTab = (selectedElMeta && selectedElMeta.elId) ? `
        <div class="wb-insp-tabs">
          <button type="button" class="wb-insp-tab" data-go-el="1">Element (&lt;${esc(selectedElMeta.tag)}&gt;)</button>
          <button type="button" class="wb-insp-tab active">Baustein</button>
        </div>
      ` : "";

      const directEditHint = `
        ${backToElTab}
        <div class="wb-tip-box">
          <strong>Direkt-Bearbeitung:</strong> Klicke im Vorschau-Bereich auf ein beliebiges Element für <b>Farbpalette, Verlauf, Einzelzeichen, Lesbarkeit, Animationen &amp; Texteditor</b>.
        </div>
      `;

      if (selectedTarget === "global") {
        titleEl.textContent = "Studio-Design & Marke";
        const t = draft.theme;
        const presets = ["#dc2626", "#ef4444", "#d97706", "#16a34a", "#0284c7", "#7c3aed"];
        const overrideCount = Object.keys(draft.elementOverrides || {}).length;
        insp.innerHTML = `
          ${directEditHint}
          <div class="wb-field">
            <label>Studio-Name</label>
            <input type="text" id="wbThemeName" value="${esc(t.studioName)}">
          </div>
          <div class="wb-field">
            <label>Slogan / Untertitel</label>
            <input type="text" id="wbThemeSlogan" value="${esc(t.slogan)}">
          </div>
          <div class="wb-field">
            <label>Akzentfarbe</label>
            <div class="wb-color-row">
              <input type="color" id="wbThemeColor" value="${esc(t.accentColor || "#dc2626")}">
              <div class="wb-swatches">
                ${presets.map(c => `<button type="button" class="wb-swatch" data-color="${c}" style="background:${c};" title="${c}"></button>`).join("")}
              </div>
            </div>
          </div>
          <div class="wb-field">
            <label>Farbschema der Webseite</label>
            <select id="wbThemeMode">
              <option value="dark" ${t.mode === "dark" ? "selected" : ""}>Dunkel (Modern Studio)</option>
              <option value="light" ${t.mode === "light" ? "selected" : ""}>Hell (Clean &amp; Freundlich)</option>
            </select>
          </div>
          <div class="wb-field">
            <label>Schriftstil (Überschriften)</label>
            <select id="wbThemeFont">
              <option value="modern" ${t.fontStyle === "modern" ? "selected" : ""}>Modern (Sans-Serif)</option>
              <option value="sport" ${t.fontStyle === "sport" ? "selected" : ""}>Sportlich / Kraftvoll</option>
              <option value="classic" ${t.fontStyle === "classic" ? "selected" : ""}>Klassisch / Boutique</option>
            </select>
          </div>
          ${overrideCount > 0 ? `
          <div class="wb-field">
            <button type="button" class="wb-tpl-btn" id="wbResetAllOverridesBtn">Element-Anpassungen zurücksetzen (${overrideCount})</button>
          </div>` : ""}
          <div class="wb-field" style="margin-top:8px; padding-top:10px; border-top:1px solid rgba(128,128,128,0.2);">
            <label>Schnellstart-Vorlage laden</label>
            <div class="wb-tpl-grid">
              <button type="button" class="wb-tpl-btn" data-tpl="premium">Premium Studio</button>
              <button type="button" class="wb-tpl-btn" data-tpl="performance">Kraft &amp; Performance</button>
              <button type="button" class="wb-tpl-btn" data-tpl="boutique">Kurse &amp; Wellness</button>
              <button type="button" class="wb-tpl-btn" data-tpl="minimal">Minimalistisch</button>
            </div>
          </div>
        `;

        document.getElementById("wbThemeName").addEventListener("input", e => { t.studioName = e.target.value; refreshCanvas(); });
        document.getElementById("wbThemeSlogan").addEventListener("input", e => { t.slogan = e.target.value; refreshCanvas(); });
        document.getElementById("wbThemeColor").addEventListener("input", e => { t.accentColor = e.target.value; refreshCanvas(); });
        document.getElementById("wbThemeMode").addEventListener("change", e => { t.mode = e.target.value; refreshCanvas(); });
        document.getElementById("wbThemeFont").addEventListener("change", e => { t.fontStyle = e.target.value; refreshCanvas(); });
        insp.querySelectorAll(".wb-swatch").forEach(sw => {
          sw.addEventListener("click", () => {
            const c = sw.getAttribute("data-color");
            t.accentColor = c;
            document.getElementById("wbThemeColor").value = c;
            refreshCanvas();
          });
        });
        const rstOv = document.getElementById("wbResetAllOverridesBtn");
        if (rstOv) {
          rstOv.addEventListener("click", () => {
            draft.elementOverrides = {};
            selectedElId = "";
            renderInspector();
            refreshCanvas();
          });
        }
        insp.querySelectorAll("[data-tpl]").forEach(btn => {
          btn.addEventListener("click", () => {
            draft = createTemplateState(btn.getAttribute("data-tpl"));
            selectedTarget = "global";
            selectedElId = "";
            previewMode = "draft";
            renderSectionList();
            renderInspector();
            refreshCanvas();
            setFeedback("Vorlage geladen (noch nicht gespeichert).");
          });
        });
        return;
      }

      const sec = draft.sections.find(s => s.id === selectedTarget);
      if (!sec) {
        selectedTarget = "global";
        renderInspector();
        return;
      }

      const meta = BLOCK_CATALOG.find(b => b.type === sec.type) || { label: sec.type };
      titleEl.textContent = meta.label;

      if (sec.type === "hero") {
        insp.innerHTML = `
          ${directEditHint}
          <div class="wb-field"><label>Kleines Badge oben</label><input type="text" data-k="badge" value="${esc(sec.badge)}"></div>
          <div class="wb-field"><label>Hauptüberschrift</label><input type="text" data-k="headline" value="${esc(sec.headline)}"></div>
          <div class="wb-field"><label>Untertitel</label><textarea rows="3" data-k="subline">${esc(sec.subline)}</textarea></div>
          <div class="wb-field"><label>Button-Text</label><input type="text" data-k="ctaText" value="${esc(sec.ctaText)}"></div>
          <div class="wb-field">
            <label>Hintergrundbild / GIF-URL</label>
            <input type="text" id="wbHeroBgUrl" data-k="bgImage" placeholder="https://... oder Bild hochladen" value="${esc(sec.bgImage)}">
            <label class="wb-upload-chip">Bild / GIF hochladen<input type="file" id="wbHeroBgFile" accept="image/gif,image/webp,image/*" style="display:none;"></label>
            ${sec.bgImage ? `
              <button type="button" class="wb-crop-open-btn" id="wbHeroCropBtn">✂ Zuschneiden &amp; Skalieren (Desktop / Tablet / Mobil)</button>
              ${bannerCropDeviceChipsHtml(sec.bgCrop, deviceWidth === "390px" ? "mobile" : deviceWidth === "768px" ? "tablet" : "desktop")}
            ` : ""}
          </div>
        `;
        bindSimpleFields(insp, sec);
        const openHeroCrop = (initDev) => {
          if (!sec.bgImage) return;
          openBannerCropModal({
            title: "Hero-Banner zuschneiden & skalieren",
            imageUrl: sec.bgImage,
            bannerType: "hero",
            initialDevice: initDev || (deviceWidth === "390px" ? "mobile" : deviceWidth === "768px" ? "tablet" : "desktop"),
            crop: sec.bgCrop,
            onApply: nextCrop => {
              sec.bgCrop = nextCrop;
              renderInspector();
              refreshCanvas();
            }
          });
        };
        const hCropBtn = document.getElementById("wbHeroCropBtn");
        if (hCropBtn) hCropBtn.addEventListener("click", () => openHeroCrop());
        insp.querySelectorAll("[data-crop-dev]").forEach(btn => {
          btn.addEventListener("click", () => openHeroCrop(btn.getAttribute("data-crop-dev")));
        });
        const f = document.getElementById("wbHeroBgFile");
        if (f) f.addEventListener("change", e => {
          const fileObj = e.target.files && e.target.files[0];
          readImageFile(e, async url => {
            sec.bgImage = await optimizeStaticImageDataUrl(fileObj, url);
            sec.bgCrop = normalizeBannerCrop(null);
            renderInspector();
            refreshCanvas();
            openHeroCrop();
          });
        });
        return;
      }

      if (sec.type === "customHtml") {
        insp.innerHTML = `
          ${directEditHint}
          <div class="wb-field"><label>Bereichs-Name</label><input type="text" data-k="title" value="${esc(sec.title)}"></div>
          <div class="wb-field"><label>HTML-Code</label><textarea rows="12" class="wb-code-area" data-k="html">${esc(sec.html)}</textarea></div>
        `;
        bindSimpleFields(insp, sec);
        return;
      }

      if (sec.type === "highlights") {
        insp.innerHTML = `
          ${directEditHint}
          <div class="wb-field"><label>Überschrift</label><input type="text" data-k="title" value="${esc(sec.title)}"></div>
          <div class="wb-field"><label>Untertitel</label><input type="text" data-k="subtitle" value="${esc(sec.subtitle)}"></div>
          <div class="wb-subhead"><span>Bereiche</span><button type="button" class="wb-add-inline" id="wbAddHl">+ Bereich</button></div>
          <div id="wbHlItems"></div>
        `;
        bindSimpleFields(insp, sec);
        const box = document.getElementById("wbHlItems");
        box.innerHTML = (sec.items || []).map((it, i) => `
          <div class="wb-subcard">
            <div class="wb-subcard-top">
              <input type="text" value="${esc(it.title)}" data-i="${i}" data-f="title" placeholder="Bereichsname">
              <button type="button" class="wb-mini-btn wb-mini-del" data-del="${i}">×</button>
            </div>
            <textarea rows="2" data-i="${i}" data-f="text" placeholder="Beschreibung">${esc(it.text)}</textarea>
          </div>
        `).join("");
        box.querySelectorAll("[data-f]").forEach(el => {
          el.addEventListener("input", () => {
            sec.items[Number(el.dataset.i)][el.dataset.f] = el.value;
            refreshCanvas();
          });
        });
        box.querySelectorAll("[data-del]").forEach(btn => {
          btn.addEventListener("click", () => {
            sec.items.splice(Number(btn.dataset.del), 1);
            renderInspector();
            refreshCanvas();
          });
        });
        document.getElementById("wbAddHl").addEventListener("click", () => {
          sec.items.push({ title: "Neuer Bereich", text: "Kurze Beschreibung des Angebots." });
          renderInspector();
          refreshCanvas();
        });
        return;
      }

      if (sec.type === "pricing") {
        insp.innerHTML = `
          ${directEditHint}
          <div class="wb-field"><label>Überschrift</label><input type="text" data-k="title" value="${esc(sec.title)}"></div>
          <div class="wb-field"><label>Untertitel</label><input type="text" data-k="subtitle" value="${esc(sec.subtitle)}"></div>
          <div class="wb-field">
            <label>Optionales Foto-Banner</label>
            <input type="text" id="wbPriceBannerUrl" data-k="bannerUrl" placeholder="Bild-URL oder hochladen" value="${esc(sec.bannerUrl)}">
            <label class="wb-upload-chip">Foto-Banner hochladen<input type="file" id="wbPriceBannerFile" accept="image/gif,image/webp,image/*" style="display:none;"></label>
            ${sec.bannerUrl ? `
              <button type="button" class="wb-crop-open-btn" id="wbBuilderPriceCropBtn">✂ Zuschneiden &amp; Skalieren (Desktop / Tablet / Mobil)</button>
              ${bannerCropDeviceChipsHtml(sec.bannerCrop, deviceWidth === "390px" ? "mobile" : deviceWidth === "768px" ? "tablet" : "desktop")}
            ` : ""}
          </div>
          <div class="wb-subhead"><span>Tarife</span><button type="button" class="wb-add-inline" id="wbAddPlan">+ Tarif</button></div>
          <div id="wbPlanItems"></div>
        `;
        bindSimpleFields(insp, sec);
        const openBuilderPriceCrop = (initDev) => {
          if (!sec.bannerUrl) return;
          openBannerCropModal({
            title: "Foto-Banner zuschneiden & skalieren",
            imageUrl: sec.bannerUrl,
            bannerType: "pricing",
            initialDevice: initDev || (deviceWidth === "390px" ? "mobile" : deviceWidth === "768px" ? "tablet" : "desktop"),
            crop: sec.bannerCrop,
            onApply: nextCrop => {
              sec.bannerCrop = nextCrop;
              renderInspector();
              refreshCanvas();
            }
          });
        };
        const bpCropBtn = document.getElementById("wbBuilderPriceCropBtn");
        if (bpCropBtn) bpCropBtn.addEventListener("click", () => openBuilderPriceCrop());
        insp.querySelectorAll("[data-crop-dev]").forEach(btn => {
          btn.addEventListener("click", () => openBuilderPriceCrop(btn.getAttribute("data-crop-dev")));
        });
        const pf = document.getElementById("wbPriceBannerFile");
        if (pf) pf.addEventListener("change", e => {
          const fileObj = e.target.files && e.target.files[0];
          readImageFile(e, async url => {
            sec.bannerUrl = await optimizeStaticImageDataUrl(fileObj, url);
            sec.bannerCrop = normalizeBannerCrop(null);
            renderInspector();
            refreshCanvas();
            openBuilderPriceCrop();
          });
        });
        const box = document.getElementById("wbPlanItems");
        box.innerHTML = (sec.plans || []).map((p, i) => `
          <div class="wb-subcard">
            <div class="wb-subcard-top">
              <input type="text" value="${esc(p.name)}" data-i="${i}" data-f="name" placeholder="Tarifname">
              <button type="button" class="wb-mini-btn wb-mini-del" data-del="${i}">×</button>
            </div>
            <div class="wb-2col">
              <input type="text" value="${esc(p.price)}" data-i="${i}" data-f="price" placeholder="29,90 €">
              <input type="text" value="${esc(p.duration)}" data-i="${i}" data-f="duration" placeholder="12 Monate">
            </div>
            <label class="wb-check-row"><input type="checkbox" data-i="${i}" data-f="highlight" ${p.highlight ? "checked" : ""}> Als „Beliebt“ hervorheben</label>
            <textarea rows="3" data-i="${i}" data-f="features" placeholder="Leistungen (eine pro Zeile)">${esc((p.features || []).join("\n"))}</textarea>
          </div>
        `).join("");
        box.querySelectorAll("[data-f]").forEach(el => {
          const evName = el.type === "checkbox" ? "change" : "input";
          el.addEventListener(evName, () => {
            const idx = Number(el.dataset.i);
            const f = el.dataset.f;
            if (f === "highlight") sec.plans[idx].highlight = el.checked;
            else if (f === "features") sec.plans[idx].features = el.value.split("\n").map(s => s.trim()).filter(Boolean);
            else sec.plans[idx][f] = el.value;
            refreshCanvas();
          });
        });
        box.querySelectorAll("[data-del]").forEach(btn => {
          btn.addEventListener("click", () => {
            sec.plans.splice(Number(btn.dataset.del), 1);
            renderInspector();
            refreshCanvas();
          });
        });
        document.getElementById("wbAddPlan").addEventListener("click", () => {
          sec.plans.push({ name: "Neuer Tarif", price: "34,90 €", period: "pro Monat", duration: "12 Monate", highlight: false, features: ["Alle Geräte", "Duschen inklusive"] });
          renderInspector();
          refreshCanvas();
        });
        return;
      }

      if (sec.type === "courses") {
        insp.innerHTML = `
          ${directEditHint}
          <div class="wb-field"><label>Überschrift</label><input type="text" data-k="title" value="${esc(sec.title)}"></div>
          <div class="wb-field"><label>Untertitel</label><input type="text" data-k="subtitle" value="${esc(sec.subtitle)}"></div>
          <div class="wb-subhead"><span>Kurse</span><button type="button" class="wb-add-inline" id="wbAddCourse">+ Kurs</button></div>
          <div id="wbCourseItems"></div>
        `;
        bindSimpleFields(insp, sec);
        const box = document.getElementById("wbCourseItems");
        box.innerHTML = (sec.courses || []).map((c, i) => `
          <div class="wb-subcard">
            <div class="wb-subcard-top">
              <input type="text" value="${esc(c.name)}" data-i="${i}" data-f="name" placeholder="Kursname">
              <button type="button" class="wb-mini-btn wb-mini-del" data-del="${i}">×</button>
            </div>
            <div class="wb-2col">
              <input type="text" value="${esc(c.day)}" data-i="${i}" data-f="day" placeholder="Tag">
              <input type="text" value="${esc(c.time)}" data-i="${i}" data-f="time" placeholder="18:00 – 19:00">
            </div>
            <div class="wb-2col">
              <input type="text" value="${esc(c.trainer)}" data-i="${i}" data-f="trainer" placeholder="Trainer">
              <input type="text" value="${esc(c.level)}" data-i="${i}" data-f="level" placeholder="Level">
            </div>
          </div>
        `).join("");
        box.querySelectorAll("[data-f]").forEach(el => {
          el.addEventListener("input", () => {
            sec.courses[Number(el.dataset.i)][el.dataset.f] = el.value;
            refreshCanvas();
          });
        });
        box.querySelectorAll("[data-del]").forEach(btn => {
          btn.addEventListener("click", () => {
            sec.courses.splice(Number(btn.dataset.del), 1);
            renderInspector();
            refreshCanvas();
          });
        });
        document.getElementById("wbAddCourse").addEventListener("click", () => {
          sec.courses.push({ day: "Freitag", time: "18:00 – 19:00", name: "Core Workout", trainer: "Team", level: "Alle Level" });
          renderInspector();
          refreshCanvas();
        });
        return;
      }

      if (sec.type === "hours") {
        insp.innerHTML = `
          ${directEditHint}
          <div class="wb-field"><label>Überschrift</label><input type="text" data-k="title" value="${esc(sec.title)}"></div>
          <div class="wb-field"><label>Adresse</label><input type="text" data-k="address" value="${esc(sec.address)}"></div>
          <div class="wb-field"><label>Telefon</label><input type="text" data-k="phone" value="${esc(sec.phone)}"></div>
          <div class="wb-field"><label>E-Mail</label><input type="text" data-k="email" value="${esc(sec.email)}"></div>
          <div class="wb-subhead"><span>Zeiten</span><button type="button" class="wb-add-inline" id="wbAddHour">+ Zeile</button></div>
          <div id="wbHourItems"></div>
        `;
        bindSimpleFields(insp, sec);
        const box = document.getElementById("wbHourItems");
        box.innerHTML = (sec.hours || []).map((h, i) => `
          <div class="wb-subcard">
            <div class="wb-subcard-top">
              <input type="text" value="${esc(h.days)}" data-i="${i}" data-f="days" placeholder="Tage">
              <button type="button" class="wb-mini-btn wb-mini-del" data-del="${i}">×</button>
            </div>
            <input type="text" value="${esc(h.time)}" data-i="${i}" data-f="time" placeholder="06:00 – 23:00 Uhr">
          </div>
        `).join("");
        box.querySelectorAll("[data-f]").forEach(el => {
          el.addEventListener("input", () => {
            sec.hours[Number(el.dataset.i)][el.dataset.f] = el.value;
            refreshCanvas();
          });
        });
        box.querySelectorAll("[data-del]").forEach(btn => {
          btn.addEventListener("click", () => {
            sec.hours.splice(Number(btn.dataset.del), 1);
            renderInspector();
            refreshCanvas();
          });
        });
        document.getElementById("wbAddHour").addEventListener("click", () => {
          sec.hours.push({ days: "Feiertage", time: "10:00 – 18:00 Uhr" });
          renderInspector();
          refreshCanvas();
        });
        return;
      }

      if (sec.type === "reviews") {
        insp.innerHTML = `
          ${directEditHint}
          <div class="wb-field"><label>Überschrift</label><input type="text" data-k="title" value="${esc(sec.title)}"></div>
          <div class="wb-subhead"><span>Bewertungen</span><button type="button" class="wb-add-inline" id="wbAddRev">+ Bewertung</button></div>
          <div id="wbRevItems"></div>
        `;
        bindSimpleFields(insp, sec);
        const box = document.getElementById("wbRevItems");
        box.innerHTML = (sec.reviews || []).map((r, i) => `
          <div class="wb-subcard">
            <div class="wb-subcard-top">
              <input type="text" value="${esc(r.author)}" data-i="${i}" data-f="author" placeholder="Name">
              <button type="button" class="wb-mini-btn wb-mini-del" data-del="${i}">×</button>
            </div>
            <select data-i="${i}" data-f="stars">
              ${[5,4,3,2,1].map(s => `<option value="${s}" ${Number(r.stars) === s ? "selected" : ""}>${"★".repeat(s)} (${s})</option>`).join("")}
            </select>
            <textarea rows="2" data-i="${i}" data-f="text" placeholder="Bewertungstext">${esc(r.text)}</textarea>
          </div>
        `).join("");
        box.querySelectorAll("[data-f]").forEach(el => {
          const ev = el.tagName === "SELECT" ? "change" : "input";
          el.addEventListener(ev, () => {
            const val = el.dataset.f === "stars" ? Number(el.value) : el.value;
            sec.reviews[Number(el.dataset.i)][el.dataset.f] = val;
            refreshCanvas();
          });
        });
        box.querySelectorAll("[data-del]").forEach(btn => {
          btn.addEventListener("click", () => {
            sec.reviews.splice(Number(btn.dataset.del), 1);
            renderInspector();
            refreshCanvas();
          });
        });
        document.getElementById("wbAddRev").addEventListener("click", () => {
          sec.reviews.push({ author: "Mitglied", stars: 5, text: "Klasse Studio und tolles Team!" });
          renderInspector();
          refreshCanvas();
        });
        return;
      }

      if (sec.type === "cta") {
        insp.innerHTML = `
          ${directEditHint}
          <div class="wb-field"><label>Überschrift</label><input type="text" data-k="title" value="${esc(sec.title)}"></div>
          <div class="wb-field"><label>Beschreibung</label><textarea rows="3" data-k="text">${esc(sec.text)}</textarea></div>
          <div class="wb-field"><label>Button-Text</label><input type="text" data-k="buttonText" value="${esc(sec.buttonText)}"></div>
          <div class="wb-field"><label>Button-Ziel (URL / Link)</label><input type="text" data-k="buttonHref" value="${esc(sec.buttonHref)}"></div>
        `;
        bindSimpleFields(insp, sec);
        return;
      }

      if (sec.type === "footer") {
        insp.innerHTML = `
          ${directEditHint}
          <div class="wb-field"><label>Kurzbeschreibung Studio</label><textarea rows="2" data-k="brandNote">${esc(sec.brandNote)}</textarea></div>
          <div class="wb-field"><label>Copyright-Zeile</label><input type="text" data-k="copyright" value="${esc(sec.copyright)}"></div>
          <div class="wb-subhead"><span>Footer-Kategorien</span><button type="button" class="wb-add-inline" id="wbAddFCat">+ Kategorie</button></div>
          <div id="wbFCatItems"></div>
        `;
        bindSimpleFields(insp, sec);
        const box = document.getElementById("wbFCatItems");
        box.innerHTML = (sec.categories || []).map((c, i) => `
          <div class="wb-subcard">
            <div class="wb-subcard-top">
              <input type="text" value="${esc(c.title)}" data-i="${i}" data-f="title" placeholder="Kategorie">
              <button type="button" class="wb-mini-btn wb-mini-del" data-del="${i}">×</button>
            </div>
            <textarea rows="3" data-i="${i}" data-f="items" placeholder="Einträge (pro Zeile)">${esc((c.items || []).join("\n"))}</textarea>
          </div>
        `).join("");
        box.querySelectorAll("[data-f]").forEach(el => {
          el.addEventListener("input", () => {
            const idx = Number(el.dataset.i);
            if (el.dataset.f === "items") sec.categories[idx].items = el.value.split("\n").map(s => s.trim()).filter(Boolean);
            else sec.categories[idx].title = el.value;
            refreshCanvas();
          });
        });
        box.querySelectorAll("[data-del]").forEach(btn => {
          btn.addEventListener("click", () => {
            sec.categories.splice(Number(btn.dataset.del), 1);
            renderInspector();
            refreshCanvas();
          });
        });
        document.getElementById("wbAddFCat").addEventListener("click", () => {
          sec.categories.push({ title: "Neue Kategorie", items: ["Eintrag 1", "Eintrag 2"] });
          renderInspector();
          refreshCanvas();
        });
      }
    }

    function bindSimpleFields(root, obj) {
      root.querySelectorAll("[data-k]").forEach(el => {
        el.addEventListener("input", () => {
          obj[el.getAttribute("data-k")] = el.value;
          refreshCanvas();
        });
      });
    }

    function readImageFile(event, onDone) {
      const file = event.target.files && event.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => onDone(String(reader.result || ""));
      reader.readAsDataURL(file);
    }

    function renderAddDrawer() {
      const drawer = document.getElementById("wbAddBlockModal");
      if (drawer) drawer.style.display = showAddDrawer ? "flex" : "none";
    }

    function renderSaveModal() {
      const modal = document.getElementById("wbSaveModal");
      if (!modal) return;
      modal.style.display = showSaveModal ? "flex" : "none";
      if (!showSaveModal) return;

      const nextVer = project.savedAt ? Number(project.version || 1) + 1 : Number(project.version || 1);
      const nextLabelEl = document.getElementById("wbNextSaveVersion");
      if (nextLabelEl) nextLabelEl.textContent = versionLabel(nextVer);
      const noteInput = document.getElementById("wbSaveNoteInput");
      if (noteInput) {
        noteInput.value = "";
        setTimeout(() => noteInput.focus(), 30);
      }
    }

    function renderVersionModal() {
      const modal = document.getElementById("wbVersionHistoryModal");
      if (!modal) return;
      modal.style.display = showVersionModal ? "flex" : "none";
      if (!showVersionModal) return;

      const list = document.getElementById("wbVersionList");
      if (!list) return;
      const entries = [
        {
          version: project.version,
          savedAt: project.savedAt,
          note: project.note || "",
          current: true,
          state: project.current
        }
      ].concat((project.history || []).slice().reverse());

      list.innerHTML = entries.map((entry, idx) => {
        const secCount = entry.state && entry.state.sections ? entry.state.sections.length : 0;
        const noteHtml = entry.note
          ? `<div class="wb-ver-note">Notiz: ${esc(entry.note)}</div>`
          : `<div class="wb-ver-note wb-ver-note-empty">Keine Notiz hinterlegt</div>`;
        return `
          <div class="wb-ver-row${entry.current ? " is-current" : ""}">
            <div class="wb-ver-info">
              <strong>${versionLabel(entry.version)} ${entry.current ? "· Zuletzt gespeichert" : ""}</strong>
              <div class="wb-ver-meta">${formatTs(entry.savedAt)} · ${secCount} Bausteine</div>
              ${noteHtml}
            </div>
            <div class="wb-ver-actions">
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" data-ver-preview="${idx}">Vorschau</button>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" data-ver-restore="${idx}">Laden</button>
            </div>
          </div>
        `;
      }).join("");

      list.querySelectorAll("[data-ver-preview]").forEach(btn => {
        btn.addEventListener("click", () => {
          const entry = entries[Number(btn.getAttribute("data-ver-preview"))];
          if (!entry || !entry.state) return;
          historyPreviewEntry = entry;
          previewMode = "history_preview";
          showVersionModal = false;
          renderVersionModal();
          refreshCanvas();
        });
      });

      list.querySelectorAll("[data-ver-restore]").forEach(btn => {
        btn.addEventListener("click", () => {
          const entry = entries[Number(btn.getAttribute("data-ver-restore"))];
          if (!entry || !entry.state) return;
          draft = normalizeState(deepClone(entry.state));
          selectedTarget = "global";
          selectedElId = "";
          previewMode = "draft";
          historyPreviewEntry = null;
          showVersionModal = false;
          renderVersionModal();
          renderSectionList();
          renderInspector();
          refreshCanvas();
          setFeedback(`Version ${versionLabel(entry.version)} als Entwurf geladen (noch nicht gespeichert).`);
        });
      });
    }

    function openCodeEditor() {
      showCodeEditorModal = true;
      const modal = document.getElementById("wbCodeEditorModal");
      const area = document.getElementById("wbCodeEditorTextarea");
      if (area) {
        area.value = (draft.customFullHtml && draft.customFullHtml.trim())
          ? draft.customFullHtml
          : `<!-- Füge hier deinen eigenen HTML-Code ein -->\n<div style="padding: 40px 20px; text-align: center;">\n  <h2>Mein eigener Studio-Bereich</h2>\n  <p>Dieser Inhalt wurde über den HTML-Code-Editor eingefügt.</p>\n</div>`;
      }
      if (modal) modal.style.display = "flex";
    }

    function closeCodeEditor() {
      showCodeEditorModal = false;
      const modal = document.getElementById("wbCodeEditorModal");
      if (modal) modal.style.display = "none";
    }

    function openViewHtmlModal() {
      showViewHtmlModal = true;
      const modal = document.getElementById("wbViewHtmlModal");
      const area = document.getElementById("wbViewHtmlTextarea");
      const copyFb = document.getElementById("wbCopyHtmlFeedback");
      if (copyFb) copyFb.style.display = "none";
      if (area) {
        area.value = generateWebsiteHtml(draft, { interactive: false });
      }
      if (modal) modal.style.display = "flex";
    }

    function closeViewHtmlModal() {
      showViewHtmlModal = false;
      const modal = document.getElementById("wbViewHtmlModal");
      if (modal) modal.style.display = "none";
    }

    // ---- Grund-Layout des Website-Builders rendern ----
    container.innerHTML = `
      <div class="wb-shell">
        <div class="wb-topbar">
          <div class="wb-topbar-left">
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbBackBtn">← Zurück</button>
            <div class="wb-title-block">
              <strong>Fitnessstudio Webseite-Builder</strong>
              <div class="wb-ver-line">
                <button type="button" class="wb-version-pill" id="wbVersionBadge" title="Versionsverlauf öffnen"></button>
                <span class="wb-dirty-pill" id="wbDirtyBadge" style="display:none;">Ungespeicherte Änderungen</span>
              </div>
            </div>
          </div>
          <div class="wb-topbar-right">
            <button type="button" class="wb-agent-trigger-btn wt-preview-btn" id="wbAgentBtn">✦ KI-Agent</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbDiscardBtn">Änderungen verwerfen</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbHistoryBtn">Versionsverlauf</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbShowCurrentBtn">Aktuelle Version</button>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="wbSaveBtn">Änderungen speichern</button>
          </div>
        </div>

        <div class="wb-toast-bar" id="wbToastBar" style="display:none;"></div>

        <div class="wb-workspace">
          <!-- Links: Seitenstruktur & HTML-Tools -->
          <aside class="wb-sidebar">
            <div class="wb-panel-head">
              <span>Seitenaufbau</span>
              <button type="button" class="wb-add-inline" id="wbOpenAddBlockBtn">+ Baustein</button>
            </div>
            <div class="wb-sec-list" id="wbSectionList"></div>
            <div class="wb-sidebar-footer">
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbInsertHtmlBtn" style="width:100%;">HTML-einfügen</button>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbShowHtmlBtn" style="width:100%;">HTML-anzeigen</button>
            </div>
          </aside>

          <!-- Mitte: Live-Canvas -->
          <section class="wb-canvas-col">
            <div class="wb-canvas-bar">
              <div class="webseite-device-toggle" role="group" aria-label="Ansichtsbreite">
                <button type="button" class="wt-dev-btn active" data-wb-width="100%">Desktop</button>
                <button type="button" class="wt-dev-btn" data-wb-width="768px">Tablet</button>
                <button type="button" class="wt-dev-btn" data-wb-width="390px">Mobil</button>
              </div>
              <div class="wb-live-controls" id="wbLivePreviewControls" style="display:none;">
                <div class="webseite-device-toggle" role="group" aria-label="Quelle">
                  <button type="button" class="wt-src-btn active" data-live-src="standard">Standard</button>
                  <button type="button" class="wt-src-btn" data-live-src="builder">Builder</button>
                </div>
                <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbLiveReloadBtn">Aktualisieren</button>
                <a href="webseite.html" target="_blank" rel="noopener" class="onboarding-btn-primary wt-preview-btn" style="text-decoration:none;">Neu öffnen ↗</a>
              </div>
            </div>
            <div class="wb-mode-banner" id="wbPreviewModeBanner" style="display:none;">
              <span></span>
              <button type="button" class="wb-mode-back" id="wbReturnDraftBtn">Zurück zum Entwurf</button>
            </div>
            <div class="wb-canvas-stage">
              <iframe id="wbCanvasFrame" class="wb-canvas-frame" title="Live Vorschau Webseite-Builder"></iframe>
            </div>
          </section>

          <!-- Rechts: Eigenschaften-Inspector -->
          <aside class="wb-inspector">
            <div class="wb-panel-head">
              <span id="wbInspectorTitle">Studio-Design &amp; Marke</span>
            </div>
            <div class="wb-inspector-body" id="wbInspectorBody"></div>
          </aside>
        </div>

        <!-- Speichern-PopUp mit Notizfeld -->
        <div class="wb-modal-overlay" id="wbSaveModal" style="display:none;">
          <div class="wb-modal-box wb-modal-sm">
            <div class="wb-modal-head">
              <h3>Änderungen speichern</h3>
              <button type="button" class="wb-mini-btn" id="wbCloseSaveModal">×</button>
            </div>
            <div class="wb-save-meta">Neue Version: <strong id="wbNextSaveVersion">v1.0</strong></div>
            <div class="wb-field" style="margin-top:12px;">
              <label for="wbSaveNoteInput">Notiz zu dieser Version (optional)</label>
              <textarea id="wbSaveNoteInput" rows="4" placeholder="z. B. Neue Tarife ergänzt, Hero-Text angepasst, Kursplan aktualisiert…"></textarea>
            </div>
            <div class="wb-modal-actions">
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbCancelSaveBtn">Abbrechen</button>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="wbConfirmSaveBtn">Jetzt speichern</button>
            </div>
          </div>
        </div>

        <!-- Baustein hinzufügen Modal -->
        <div class="wb-modal-overlay" id="wbAddBlockModal" style="display:none;">
          <div class="wb-modal-box">
            <div class="wb-modal-head">
              <h3>Fitnessstudio-Baustein hinzufügen</h3>
              <button type="button" class="wb-mini-btn" id="wbCloseAddBlock">×</button>
            </div>
            <div class="wb-catalog-grid">
              ${BLOCK_CATALOG.map(b => `
                <button type="button" class="wb-catalog-card" data-add-type="${b.type}">
                  <strong>${esc(b.label)}</strong>
                  <span>${esc(b.desc)}</span>
                </button>
              `).join("")}
            </div>
          </div>
        </div>

        <!-- Versionsverlauf Modal -->
        <div class="wb-modal-overlay" id="wbVersionHistoryModal" style="display:none;">
          <div class="wb-modal-box">
            <div class="wb-modal-head">
              <h3>Versionsverlauf</h3>
              <button type="button" class="wb-mini-btn" id="wbCloseVersionModal">×</button>
            </div>
            <div class="wb-ver-list" id="wbVersionList"></div>
          </div>
        </div>

        <!-- HTML-einfügen Code-Editor Modal -->
        <div class="wb-modal-overlay" id="wbCodeEditorModal" style="display:none;">
          <div class="wb-modal-box wb-modal-code">
            <div class="wb-modal-head">
              <h3>HTML-einfügen (Code-Editor)</h3>
              <button type="button" class="wb-mini-btn" id="wbCloseCodeEditor">×</button>
            </div>
            <p class="wb-code-desc">Fügen Sie hier eigenen HTML-Code ein. Sie können ihn entweder als neuen Baustein in Ihre Seite einfügen oder als komplette Seite übernehmen.</p>
            <textarea id="wbCodeEditorTextarea" class="wb-code-editor" spellcheck="false"></textarea>
            <div class="wb-modal-actions">
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbCancelCodeEditor">Abbrechen</button>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbApplyFullHtmlBtn">Komplette Seite ersetzen</button>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="wbInsertHtmlBlockBtn">Als Baustein einfügen</button>
            </div>
          </div>
        </div>

        <!-- HTML-anzeigen Modal -->
        <div class="wb-modal-overlay" id="wbViewHtmlModal" style="display:none;">
          <div class="wb-modal-box wb-modal-code">
            <div class="wb-modal-head">
              <h3>HTML-anzeigen</h3>
              <button type="button" class="wb-mini-btn" id="wbCloseViewHtml">×</button>
            </div>
            <textarea id="wbViewHtmlTextarea" class="wb-code-editor" readonly spellcheck="false"></textarea>
            <div class="wb-modal-actions">
              <span id="wbCopyHtmlFeedback" style="display:none; font-size:0.84rem; color:#16a34a; font-weight:600; margin-right:auto;">HTML in Zwischenablage kopiert!</span>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbCopyHtmlBtn">Code kopieren</button>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="wbDoneViewHtmlBtn">Schließen</button>
            </div>
          </div>
        </div>
      </div>
    `;

    // ---- Events verdrahten ----
    document.getElementById("wbBackBtn").addEventListener("click", () => {
      if (isDirty() && !confirm("Sie haben ungespeicherte Änderungen. Möchten Sie den Builder wirklich verlassen?")) {
        return;
      }
      if (typeof opts.onExit === "function") opts.onExit();
    });

    document.getElementById("wbDiscardBtn").addEventListener("click", () => {
      if (!isDirty()) return;
      draft = normalizeState(deepClone(project.current));
      if (selectedTarget !== "global" && !draft.sections.some(s => s.id === selectedTarget)) {
        selectedTarget = "global";
      }
      selectedElId = "";
      previewMode = "draft";
      renderSectionList();
      renderInspector();
      refreshCanvas();
      setFeedback(`Änderungen verworfen – zurückgesetzt auf ${versionLabel(project.version)}.`);
    });

    // Aktuelle Version = identisch zum Reiter „Seiten Vorschau“
    document.getElementById("wbShowCurrentBtn").addEventListener("click", () => {
      previewMode = previewMode === "live_site" ? "draft" : "live_site";
      historyPreviewEntry = null;
      refreshCanvas();
      setFeedback(
        previewMode === "live_site"
          ? "Aktuelle Version (Seiten Vorschau) wird angezeigt – Ihr Entwurf bleibt erhalten."
          : "Bearbeitungsmodus (Entwurf) wieder aktiv."
      );
    });

    document.getElementById("wbReturnDraftBtn").addEventListener("click", () => {
      previewMode = "draft";
      historyPreviewEntry = null;
      refreshCanvas();
    });

    container.querySelectorAll("[data-live-src]").forEach(btn => {
      btn.addEventListener("click", () => {
        container.querySelectorAll("[data-live-src]").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        liveSiteSource = btn.getAttribute("data-live-src") || "standard";
        refreshCanvas();
      });
    });

    document.getElementById("wbLiveReloadBtn").addEventListener("click", () => {
      if (previewMode === "live_site") refreshCanvas();
    });

    // Speichern-PopUp öffnen & bestätigen
    document.getElementById("wbSaveBtn").addEventListener("click", () => {
      showSaveModal = true;
      renderSaveModal();
    });
    document.getElementById("wbCloseSaveModal").addEventListener("click", () => {
      showSaveModal = false;
      renderSaveModal();
    });
    document.getElementById("wbCancelSaveBtn").addEventListener("click", () => {
      showSaveModal = false;
      renderSaveModal();
    });

    document.getElementById("wbConfirmSaveBtn").addEventListener("click", async () => {
      const confirmBtn = document.getElementById("wbConfirmSaveBtn");
      const noteVal = (document.getElementById("wbSaveNoteInput")?.value || "").trim();
      if (confirmBtn) { confirmBtn.disabled = true; confirmBtn.textContent = "Speichert…"; }

      if (project.savedAt) {
        project.history = project.history || [];
        project.history.push({
          version: project.version,
          savedAt: project.savedAt,
          note: project.note || "",
          state: deepClone(project.current)
        });
        if (project.history.length > 15) project.history = project.history.slice(-15);
        project.version = Number(project.version || 1) + 1;
      }
      project.current = deepClone(draft);
      project.savedAt = Date.now();
      project.note = noteVal;

      saveProjectLocal(project);
      syncBuilderToWebseiteContent(project.current);

      let msg = `Version ${versionLabel(project.version)} gespeichert${noteVal ? " („" + noteVal + "“)" : ""}.`;
      try {
        if (global.FKCloud && global.FKCloud.saveWebsiteBuilderProject) {
          const cloudSafeProj = deepClone(project);
          if (typeof global.FKCloud.ensureCompactMediaUrl === "function") {
            const compactDeep = async (obj) => {
              if (!obj || typeof obj !== "object") return;
              for (const k of Object.keys(obj)) {
                const v = obj[k];
                if (typeof v === "string" && v.startsWith("data:") && v.length > 220000) {
                  obj[k] = await global.FKCloud.ensureCompactMediaUrl(v, "webseite_builder", 220000);
                } else if (v && typeof v === "object") {
                  await compactDeep(v);
                }
              }
            };
            await compactDeep(cloudSafeProj.current);
            if (Array.isArray(cloudSafeProj.history)) {
              for (const h of cloudSafeProj.history) await compactDeep(h && h.state);
            }
          }
          await global.FKCloud.saveWebsiteBuilderProject(cloudSafeProj);
          msg = `Version ${versionLabel(project.version)} erfolgreich in der Cloud gespeichert${noteVal ? " („" + noteVal + "“)" : ""}.`;
        }
      } catch (err) {
        msg = `Version ${versionLabel(project.version)} lokal gespeichert (Cloud-Hinweis: ${err.message}).`;
      }

      if (confirmBtn) { confirmBtn.disabled = false; confirmBtn.textContent = "Jetzt speichern"; }
      showSaveModal = false;
      renderSaveModal();
      previewMode = "draft";
      refreshCanvas();
      setFeedback(msg);
    });

    // Baustein hinzufügen
    document.getElementById("wbOpenAddBlockBtn").addEventListener("click", () => {
      showAddDrawer = true;
      renderAddDrawer();
    });
    document.getElementById("wbCloseAddBlock").addEventListener("click", () => {
      showAddDrawer = false;
      renderAddDrawer();
    });
    container.querySelectorAll("[data-add-type]").forEach(btn => {
      btn.addEventListener("click", () => {
        const newSec = createDefaultSection(btn.getAttribute("data-add-type"));
        const footerIdx = draft.sections.findIndex(s => s.type === "footer");
        if (newSec.type !== "footer" && footerIdx >= 0) {
          draft.sections.splice(footerIdx, 0, newSec);
        } else {
          draft.sections.push(newSec);
        }
        selectedTarget = newSec.id;
        selectedElId = "";
        previewMode = "draft";
        showAddDrawer = false;
        renderAddDrawer();
        renderSectionList();
        renderInspector();
        refreshCanvas();
      });
    });

    // Versionsverlauf
    const openHistory = () => { showVersionModal = true; renderVersionModal(); };
    document.getElementById("wbVersionBadge").addEventListener("click", openHistory);
    document.getElementById("wbHistoryBtn").addEventListener("click", openHistory);
    document.getElementById("wbCloseVersionModal").addEventListener("click", () => {
      showVersionModal = false;
      renderVersionModal();
    });

    // HTML-einfügen (Code-Editor)
    document.getElementById("wbInsertHtmlBtn").addEventListener("click", openCodeEditor);
    document.getElementById("wbCloseCodeEditor").addEventListener("click", closeCodeEditor);
    document.getElementById("wbCancelCodeEditor").addEventListener("click", closeCodeEditor);

    function openBuilderAgent(initialTab, autoAnalyze) {
      if (!global.FKWebseiteAgent) return;
      global.FKWebseiteAgent.openAgentModal({
        modalParent: container.querySelector(".wb-shell") || document.body,
        initialTab: initialTab || "chat",
        autoAnalyzeHtml: !!autoAnalyze,
        getHtmlAsync: async () => generateWebsiteHtml(draft, { interactive: false }),
        getContext: () => ({
          mode: "builder",
          selectedElement: selectedElMeta,
          sections: draft.sections.map(s => ({ id: s.id, type: s.type, visible: s.visible !== false }))
        }),
        applyLearnedTool: (tool) => {
          draft.learnedCss = mergeLearnedToolCss(draft.learnedCss, tool);
          refreshCanvas();
          setFeedback(`Gelernte Funktion „${tool.name}“ angewendet.`);
        },
        fixExternalLinksBlank: (targetHref) => {
          const patchHtml = (h) => String(h || "").replace(/<a\b([^>]*?)href\s*=\s*["']([^"']+)["']([^>]*)>/gi, (full, pre, href, post) => {
            const isExt = /^https?:\/\//i.test(href) || /^\/\//.test(href);
            if (!isExt) return full;
            if (targetHref && href !== targetHref) return full;
            if (/target\s*=/i.test(pre + post)) return full;
            return `<a${pre}href="${href}" target="_blank" rel="noopener noreferrer"${post}>`;
          });
          if (draft.customFullHtml) draft.customFullHtml = patchHtml(draft.customFullHtml);
          draft.sections.forEach(s => { if (s.type === "customHtml" && s.html) s.html = patchHtml(s.html); });
          refreshCanvas();
          setFeedback("Externe Links wurden auf „Im neuen Tab öffnen“ gesetzt.");
        },
        executeAction: (act) => {
          if (!act || !act.type) return;
          if (act.type === "style_element" && act.patch) {
            const targetId = selectedElId || (draft.sections[0] ? (draft.sections[0].id + "__h1_1") : "");
            if (targetId) {
              const cur = getElOverride(targetId);
              if (act.patch.decor) {
                cur.decor = Object.assign({}, cur.decor || {}, act.patch.decor);
              }
              Object.keys(act.patch).forEach(k => { if (k !== "decor") cur[k] = act.patch[k]; });
              selectedElId = targetId;
              pushElementOverrideToCanvas(targetId, cur);
              refreshCanvas();
            }
          } else if (act.type === "resize_element") {
            const targetId = selectedElId || (draft.sections[0] ? (draft.sections[0].id + "__h1_1") : "");
            const frame = document.getElementById("wbCanvasFrame");
            if (targetId && frame && frame.contentWindow) {
              frame.contentWindow.postMessage({ type: "fk_wb_step_resize", elId: targetId, delta: Number(act.delta || 2) }, "*");
            }
          } else if (act.type === "set_theme") {
            if (act.mode) draft.theme.mode = act.mode;
            if (act.accentColor) draft.theme.accentColor = act.accentColor;
            if (act.studioName) draft.theme.studioName = act.studioName;
            renderInspector();
            refreshCanvas();
          } else if (act.type === "insert_html_block" && act.html) {
            const sec = createDefaultSection("customHtml");
            sec.title = act.title || "KI-Bereich";
            sec.html = act.html;
            const fIdx = draft.sections.findIndex(s => s.type === "footer");
            if (fIdx >= 0) draft.sections.splice(fIdx, 0, sec);
            else draft.sections.push(sec);
            selectedTarget = sec.id;
            renderSectionList();
            renderInspector();
            refreshCanvas();
          } else if (act.type === "add_section" && act.blockType) {
            const sec = createDefaultSection(act.blockType);
            const fIdx = draft.sections.findIndex(s => s.type === "footer");
            if (sec.type !== "footer" && fIdx >= 0) draft.sections.splice(fIdx, 0, sec);
            else draft.sections.push(sec);
            selectedTarget = sec.id;
            renderSectionList();
            renderInspector();
            refreshCanvas();
          }
        }
      });
    }

    const agentBtnBuilder = document.getElementById("wbAgentBtn");
    if (agentBtnBuilder) agentBtnBuilder.addEventListener("click", () => openBuilderAgent("chat", false));

    async function checkInsertedHtmlFeaturesBuilder(code) {
      if (!global.FKWebseiteAgent) return;
      const found = await global.FKWebseiteAgent.analyzeHtmlForNewFeatures(code);
      const learnedIds = new Set(global.FKWebseiteAgent.loadLearnedTools().map(t => t.id));
      const newOnes = found.filter(f => !learnedIds.has(f.id));
      if (newOnes.length) {
        setFeedback(`HTML eingefügt – KI-Agent hat ${newOnes.length} neue Funktion(en) erkannt (z. B. „${newOnes[0].name}“)! Öffne „✦ KI-Agent“ zum Übernehmen.`);
      }
    }

    document.getElementById("wbInsertHtmlBlockBtn").addEventListener("click", () => {
      const code = (document.getElementById("wbCodeEditorTextarea")?.value || "").trim();
      if (!code) return;
      const sec = createDefaultSection("customHtml");
      sec.html = code;
      const footerIdx = draft.sections.findIndex(s => s.type === "footer");
      if (footerIdx >= 0) draft.sections.splice(footerIdx, 0, sec);
      else draft.sections.push(sec);
      draft.customFullHtml = "";
      selectedTarget = sec.id;
      selectedElId = "";
      previewMode = "draft";
      closeCodeEditor();
      renderSectionList();
      renderInspector();
      refreshCanvas();
      setFeedback("HTML-Code als neuer Baustein eingefügt.");
      checkInsertedHtmlFeaturesBuilder(code);
    });

    document.getElementById("wbApplyFullHtmlBtn").addEventListener("click", () => {
      const code = (document.getElementById("wbCodeEditorTextarea")?.value || "").trim();
      if (!code) return;
      draft.customFullHtml = code;
      selectedTarget = "global";
      selectedElId = "";
      previewMode = "draft";
      closeCodeEditor();
      renderSectionList();
      renderInspector();
      refreshCanvas();
      setFeedback("Eigener HTML-Code als komplette Seite übernommen.");
      checkInsertedHtmlFeaturesBuilder(code);
    });

    // HTML-anzeigen
    document.getElementById("wbShowHtmlBtn").addEventListener("click", openViewHtmlModal);
    document.getElementById("wbCloseViewHtml").addEventListener("click", closeViewHtmlModal);
    document.getElementById("wbDoneViewHtmlBtn").addEventListener("click", closeViewHtmlModal);
    document.getElementById("wbCopyHtmlBtn").addEventListener("click", async () => {
      const area = document.getElementById("wbViewHtmlTextarea");
      const fb = document.getElementById("wbCopyHtmlFeedback");
      if (!area) return;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(area.value);
        } else {
          area.select();
          document.execCommand("copy");
        }
        if (fb) fb.style.display = "inline";
      } catch (_) {
        area.select();
        try { document.execCommand("copy"); } catch (__) {}
        if (fb) fb.style.display = "inline";
      }
    });

    // Geräteansicht (Desktop / Tablet / Mobil – exakt skaliert auf 1440px / 768px / 390px)
    const applyBuilderScale = () => {
      const frame = document.getElementById("wbCanvasFrame");
      const stage = frame && frame.parentElement;
      const bDev = deviceWidth === "390px" ? "mobile" : (deviceWidth === "768px" ? "tablet" : "desktop");
      fitScaledPreviewFrame(stage, frame, bDev);
    };
    container.querySelectorAll("[data-wb-width]").forEach(btn => {
      btn.addEventListener("click", () => {
        container.querySelectorAll("[data-wb-width]").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        deviceWidth = btn.getAttribute("data-wb-width") || "100%";
        applyBuilderScale();
      });
    });
    if (global._fkWbStageResizeObs) { try { global._fkWbStageResizeObs.disconnect(); } catch (_) {} }
    if (typeof ResizeObserver !== "undefined") {
      const stEl = container.querySelector(".wb-canvas-stage");
      if (stEl) {
        global._fkWbStageResizeObs = new ResizeObserver(applyBuilderScale);
        global._fkWbStageResizeObs.observe(stEl);
      }
    }
    requestAnimationFrame(applyBuilderScale);

    // Kommunikation aus dem Live-Canvas (Auswahl, Text-Änderung, Größer/Kleiner-Ziehen, Reset)
    if (global._fkWbMsgHandler) {
      global.removeEventListener("message", global._fkWbMsgHandler);
    }
    global._fkWbMsgHandler = function (ev) {
      if (!ev || !ev.data || !document.getElementById("wbSectionList")) return;
      const d = ev.data;
      if (d.type === "fk_wb_select") {
        if (d.elId) {
          selectedElId = d.elId;
          selectedElMeta = {
            elId: d.elId,
            tag: d.tag || "el",
            isText: !!d.isText,
            text: d.text || ""
          };
          selectedCharIdx = 0;
          inspectorTab = "element";
        }
        if (d.id && draft.sections.some(s => s.id === d.id)) {
          selectedTarget = d.id;
          renderSectionList();
        }
        renderInspector();
      } else if (d.type === "fk_wb_el_override" && d.elId) {
        draft.elementOverrides = draft.elementOverrides || {};
        draft.elementOverrides[d.elId] = Object.assign({}, draft.elementOverrides[d.elId] || {}, d.override || {});
        if (selectedElMeta && selectedElMeta.elId === d.elId && d.override && typeof d.override.text === "string") {
          selectedElMeta.text = d.override.text;
          const tInp = document.getElementById("wbElTextInput");
          if (tInp && document.activeElement !== tInp) tInp.value = d.override.text;
        }
        refreshTopbarState();
      } else if (d.type === "fk_wb_el_reset" && d.elId) {
        if (draft.elementOverrides) delete draft.elementOverrides[d.elId];
        renderInspector();
        refreshTopbarState();
      }
    };
    global.addEventListener("message", global._fkWbMsgHandler);

    // Klick auf „Element“-Tab im Baustein-Inspector abfangen
    document.getElementById("wbInspectorBody").addEventListener("click", (e) => {
      const goEl = e.target.closest("[data-go-el]");
      if (goEl && selectedElMeta && selectedElMeta.elId) {
        inspectorTab = "element";
        renderInspector();
      }
    });

    // Optional aus der Cloud synchronisieren
    if (global.FKCloud && global.FKCloud.getWebsiteBuilderProject) {
      global.FKCloud.getWebsiteBuilderProject().then(cloudProj => {
        if (!cloudProj || !cloudProj.current) return;
        const cloudTs = Number(cloudProj.savedAt || 0);
        const localTs = Number(project.savedAt || 0);
        if (cloudTs > localTs && !isDirty()) {
          project = deepClone(cloudProj);
          project.current = normalizeState(project.current);
          draft = deepClone(project.current);
          saveProjectLocal(project);
          renderSectionList();
          renderInspector();
          refreshCanvas();
        }
      }).catch(() => {});
    }

    renderSectionList();
    renderInspector();
    refreshCanvas();
  }

  // ============================================================================
  // GLEICHES BEARBEITUNGS-TOOL DIREKT AUF DIE AKTUELLE WEBSEITE (webseite.html)
  // ============================================================================
  const LIVE_PROJECT_KEY = "fk_webseite_live_project";
  const LIVE_EDITS_KEY = "fk_webseite_live_edits";

  const LIVE_SECTIONS = [
    { key: "secBanner", label: "GIF-Banner (Kopf)" },
    { key: "secHighlights", label: "Highlights (3D-Karussell)" },
    { key: "secPricing", label: "Preise und Leistung" },
    { key: "secReviews", label: "Was unsere Kunden sagen" },
    { key: "secOverview", label: "Footer & Kategorien" }
  ];

  function createEmptyLiveState() {
    let legacy = { websiteDomainUrl: "", pricingBannerUrl: "", footerCategories: [] };
    try {
      const raw = localStorage.getItem(WEBSEITE_CONTENT_KEY);
      if (raw) legacy = JSON.parse(raw) || legacy;
    } catch (_) {}
    return {
      websiteDomainUrl: String(legacy.websiteDomainUrl || "").trim(),
      gifBannerUrl: "",
      gifBannerCrop: normalizeBannerCrop(null),
      pricingBannerUrl: String(legacy.pricingBannerUrl || ""),
      pricingBannerCrop: normalizeBannerCrop(null),
      footerCategories: Array.isArray(legacy.footerCategories) ? legacy.footerCategories : [],
      hiddenSections: {},
      customBlocks: [],
      elementOverrides: {}
    };
  }

  function normalizeLiveState(st) {
    const base = st || createEmptyLiveState();
    return {
      websiteDomainUrl: String(base.websiteDomainUrl || "").trim(),
      gifBannerUrl: String(base.gifBannerUrl || ""),
      gifBannerCrop: normalizeBannerCrop(base.gifBannerCrop),
      pricingBannerUrl: String(base.pricingBannerUrl || ""),
      pricingBannerCrop: normalizeBannerCrop(base.pricingBannerCrop),
      footerCategories: Array.isArray(base.footerCategories) ? base.footerCategories : [],
      hiddenSections: (base.hiddenSections && typeof base.hiddenSections === "object") ? base.hiddenSections : {},
      customBlocks: Array.isArray(base.customBlocks) ? base.customBlocks : [],
      elementOverrides: (base.elementOverrides && typeof base.elementOverrides === "object") ? base.elementOverrides : {},
      learnedCss: String(base.learnedCss || ""),
      openAllDetails: !!base.openAllDetails,
      forceAllExternalBlank: !!base.forceAllExternalBlank,
      externalBlankHrefs: Array.isArray(base.externalBlankHrefs) ? base.externalBlankHrefs : []
    };
  }

  // ---- Medien-Speicher (funktioniert auf file:// über dedizierten ls:// Slot UND auf http(s) mit IDB-Fallback) ----
  const MEDIA_DB_NAME = "fk_webseite_media_db";
  const MEDIA_STORE = "media";
  const mediaPreviewCache = {};

  function openMediaDb() {
    return new Promise((resolve, reject) => {
      if (!global.indexedDB || (global.location && global.location.protocol === "file:")) {
        return reject(new Error("IndexedDB übersprungen"));
      }
      let settled = false;
      const timer = setTimeout(() => { if (!settled) { settled = true; reject(new Error("IDB Timeout")); } }, 600);
      try {
        const req = indexedDB.open(MEDIA_DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(MEDIA_STORE)) db.createObjectStore(MEDIA_STORE);
        };
        req.onsuccess = () => { if (!settled) { settled = true; clearTimeout(timer); resolve(req.result); } };
        req.onerror = () => { if (!settled) { settled = true; clearTimeout(timer); reject(req.error); } };
        req.onblocked = () => { if (!settled) { settled = true; clearTimeout(timer); reject(new Error("IDB Blocked")); } };
      } catch (e) {
        if (!settled) { settled = true; clearTimeout(timer); reject(e); }
      }
    });
  }

  function compactStoredHistoriesForQuota() {
    // Alte, große History-Einträge kürzen, damit aktuelle Live-Daten & Banner immer Platz in localStorage haben
    [LIVE_PROJECT_KEY, STORAGE_KEY].forEach(key => {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.history) && parsed.history.length > 2) {
          parsed.history = parsed.history.slice(-2);
          localStorage.setItem(key, JSON.stringify(parsed));
        }
      } catch (_) {}
    });
  }

  async function saveMediaBlob(slotKey, dataUrl) {
    // 0. Immer zuerst in die Cloud (Firebase Storage / fkblob:// Chunks) auslagern, damit Medien auf ALLEN Geräten funktionieren!
    if (String(dataUrl || "").startsWith("data:") && global.FKCloud && typeof global.FKCloud.uploadBannerMedia === "function") {
      try {
        if (typeof global.FKCloud.init === "function") global.FKCloud.init();
        const uploaded = await global.FKCloud.uploadBannerMedia(dataUrl, "webseite");
        if (uploaded && uploaded.url) {
          mediaPreviewCache[uploaded.url] = uploaded.previewUrl || dataUrl;
          return { ref: uploaded.url, persisted: true };
        }
      } catch (_) {}
    }

    // 1. Primär für kleinere Medien: Dedizierter localStorage-Slot
    const lsRef = "ls://" + slotKey;
    mediaPreviewCache[lsRef] = dataUrl;
    const tryStoreLs = () => {
      try { localStorage.removeItem(slotKey); } catch (_) {}
      localStorage.setItem(slotKey, dataUrl);
      return localStorage.getItem(slotKey) === dataUrl;
    };
    try {
      if (tryStoreLs()) return { ref: lsRef, persisted: true };
    } catch (_) {
      compactStoredHistoriesForQuota();
      try {
        if (tryStoreLs()) return { ref: lsRef, persisted: true };
      } catch (__) {}
    }
    // 2. Fallback für sehr große Dateien (> ~3,5 MB): IndexedDB
    try {
      const idbKey = slotKey + "_" + Date.now();
      const idbRef = "idb://" + idbKey;
      mediaPreviewCache[idbRef] = dataUrl;
      const db = await openMediaDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(MEDIA_STORE, "readwrite");
        tx.objectStore(MEDIA_STORE).put(dataUrl, idbKey);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
      return { ref: idbRef, persisted: true };
    } catch (__) {
      return { ref: dataUrl, persisted: false };
    }
  }

  async function resolveMediaPreviewUrl(rawUrl) {
    const str = String(rawUrl || "").trim();
    if (!str) return "";
    if (mediaPreviewCache[str]) return mediaPreviewCache[str];
    if (str.startsWith("fkblob://") && global.FKCloud && typeof global.FKCloud.resolveMediaRef === "function") {
      try {
        const val = await global.FKCloud.resolveMediaRef(str);
        if (val) mediaPreviewCache[str] = val;
        return val;
      } catch (_) { return ""; }
    }
    if (str.startsWith("ls://")) {
      const lsKey = str.slice(5);
      try {
        const val = localStorage.getItem(lsKey) || "";
        if (val) mediaPreviewCache[str] = val;
        return val;
      } catch (_) { return ""; }
    }
    if (!str.startsWith("idb://")) return str;
    const key = str.slice(6);
    try {
      const db = await openMediaDb();
      const val = await new Promise((resolve) => {
        const tx = db.transaction(MEDIA_STORE, "readonly");
        const req = tx.objectStore(MEDIA_STORE).get(key);
        req.onsuccess = () => resolve(typeof req.result === "string" ? req.result : "");
        req.onerror = () => resolve("");
      });
      if (val) mediaPreviewCache[str] = val;
      return val;
    } catch (_) {
      return "";
    }
  }

  function loadStoredLiveProject() {
    try {
      const raw = localStorage.getItem(LIVE_PROJECT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.current) {
          parsed.current = normalizeLiveState(parsed.current);
          return parsed;
        }
      }
    } catch (_) {}
    return null;
  }

  function writeLiveEditsPayload(stateObj, timestamp) {
    const ts = Number(timestamp || Date.now());
    const livePayload = Object.assign({}, normalizeLiveState(stateObj), { updatedAt: ts });
    delete livePayload.gifBannerPreviewData;
    delete livePayload.pricingBannerPreviewData;
    delete livePayload.previewDevice;

    const tryWrite = (obj) => {
      const json = JSON.stringify(obj);
      localStorage.setItem(LIVE_EDITS_KEY, json);
      return !!localStorage.getItem(LIVE_EDITS_KEY);
    };

    let ok = false;
    try {
      ok = tryWrite(livePayload);
    } catch (_) {
      compactStoredHistoriesForQuota();
      try {
        ok = tryWrite(livePayload);
      } catch (__) {
        // Nur falls ein nicht-persistierbares Raw-DataURL > 1,5 MB im State hängt, dieses entfernen damit zumindest Crop & Rest sauber gespeichert werden
        const trimmed = Object.assign({}, livePayload);
        if (String(trimmed.gifBannerUrl || "").startsWith("data:") && trimmed.gifBannerUrl.length > 1500000) {
          trimmed.gifBannerUrl = localStorage.getItem("fk_webseite_gif_banner") ? "ls://fk_webseite_gif_banner" : "";
        }
        if (String(trimmed.pricingBannerUrl || "").startsWith("data:") && trimmed.pricingBannerUrl.length > 1500000) {
          trimmed.pricingBannerUrl = localStorage.getItem("fk_webseite_pricing_banner") ? "ls://fk_webseite_pricing_banner" : "";
        }
        try { ok = tryWrite(trimmed); } catch (___) { ok = false; }
      }
    }

    try {
      localStorage.setItem(WEBSEITE_CONTENT_KEY, JSON.stringify({
        websiteDomainUrl: String(livePayload.websiteDomainUrl || "").trim(),
        pricingBannerUrl: livePayload.pricingBannerUrl || "",
        pricingBannerCrop: livePayload.pricingBannerCrop || null,
        gifBannerCrop: livePayload.gifBannerCrop || null,
        footerCategories: Array.isArray(livePayload.footerCategories) ? livePayload.footerCategories : [],
        updatedAt: ts
      }));
    } catch (_) {}
    return ok;
  }

  function saveLiveProjectLocal(project) {
    const ts = Number(project.savedAt || Date.now());
    const liveOk = writeLiveEditsPayload(project.current, ts);
    try {
      localStorage.setItem(LIVE_PROJECT_KEY, JSON.stringify(project));
    } catch (_) {
      try {
        const compact = Object.assign({}, project, { history: (project.history || []).slice(-3) });
        localStorage.setItem(LIVE_PROJECT_KEY, JSON.stringify(compact));
      } catch (__) {
        try {
          const minimal = Object.assign({}, project, { history: [] });
          localStorage.setItem(LIVE_PROJECT_KEY, JSON.stringify(minimal));
        } catch (___) {}
      }
    }
    return liveOk;
  }

  function renderLiveCatalogBlockHtml(sec) {
    if (!sec) return "";
    const cardBg = "var(--card-bg, #ffffff)";
    const textCol = "var(--text, #111827)";
    const mutedCol = "var(--muted, #6b7280)";
    const borderCol = "var(--border, rgba(239,68,68,0.28))";
    const accent = "#ef4444";

    if (sec.type === "hero") {
      const bg = sec.bgImage
        ? `background:linear-gradient(180deg,rgba(0,0,0,0.52),rgba(0,0,0,0.78)),url('${esc(sec.bgImage)}') center/cover no-repeat;color:#ffffff;`
        : `background:linear-gradient(135deg,#18181f 0%,#2d0a0e 100%);color:#ffffff;`;
      return `
        <div style="${bg} border:2px solid ${accent}; border-radius:20px; padding:44px 28px; text-align:center; max-width:1020px; margin:0 auto;">
          ${sec.badge ? `<div style="display:inline-block;padding:5px 14px;border-radius:999px;background:rgba(239,68,68,0.22);border:1px solid ${accent};color:#fca5a5;font-size:12px;font-weight:800;letter-spacing:.06em;margin-bottom:14px;">${esc(sec.badge)}</div>` : ""}
          <h2 style="margin:0 0 12px;font-size:clamp(1.6rem,3.4vw,2.5rem);font-weight:900;color:#ffffff;">${esc(sec.headline || "Studio-Banner")}</h2>
          <p style="margin:0 auto 22px;max-width:680px;font-size:1rem;line-height:1.6;color:rgba(255,255,255,0.88);">${esc(sec.subline || "")}</p>
          ${sec.ctaText ? `<a href="${esc(sec.ctaHref || "webapp.html")}" style="display:inline-block;padding:13px 26px;border-radius:12px;background:${accent};color:#ffffff;font-weight:800;text-decoration:none;font-size:0.95rem;">${esc(sec.ctaText)}</a>` : ""}
        </div>
      `;
    }

    if (sec.type === "highlights") {
      const items = Array.isArray(sec.items) ? sec.items : [];
      return `
        <div style="max-width:1020px;margin:0 auto;padding:8px 0;">
          <h2 style="text-align:center;margin:0 0 6px;font-size:1.7rem;font-weight:800;color:${textCol};">${esc(sec.title || "Trainingsbereiche")}</h2>
          ${sec.subtitle ? `<p style="text-align:center;margin:0 0 22px;color:${mutedCol};">${esc(sec.subtitle)}</p>` : ""}
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;">
            ${items.map(it => `
              <div style="background:${cardBg};border:1.5px solid ${borderCol};border-radius:16px;padding:20px;box-shadow:0 6px 18px rgba(0,0,0,0.06);">
                <h3 style="margin:0 0 8px;font-size:1.05rem;font-weight:800;color:${accent};">${esc(it.title)}</h3>
                <p style="margin:0;font-size:0.9rem;line-height:1.5;color:${mutedCol};">${esc(it.text)}</p>
              </div>
            `).join("")}
          </div>
        </div>
      `;
    }

    if (sec.type === "pricing") {
      const plans = Array.isArray(sec.plans) ? sec.plans : [];
      return `
        <div style="max-width:1020px;margin:0 auto;padding:8px 0;">
          <h2 style="text-align:center;margin:0 0 6px;font-size:1.7rem;font-weight:800;color:${textCol};">${esc(sec.title || "Mitgliedschaften & Preise")}</h2>
          ${sec.subtitle ? `<p style="text-align:center;margin:0 0 22px;color:${mutedCol};">${esc(sec.subtitle)}</p>` : ""}
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:18px;">
            ${plans.map(p => `
              <div style="background:${cardBg};border:${p.highlight ? "2.5px solid " + accent : "1.5px solid " + borderCol};border-radius:18px;padding:22px;display:flex;flex-direction:column;gap:10px;box-shadow:0 8px 22px rgba(0,0,0,0.08);">
                ${p.highlight ? `<span style="align-self:flex-start;padding:3px 10px;border-radius:999px;background:${accent};color:#fff;font-size:11px;font-weight:800;">BELIEBT</span>` : ""}
                <h3 style="margin:0;font-size:1.2rem;font-weight:800;color:${textCol};">${esc(p.name)}</h3>
                <div style="font-size:1.9rem;font-weight:900;color:${accent};line-height:1.1;">${esc(p.price)} <span style="font-size:0.85rem;font-weight:600;color:${mutedCol};">${esc(p.period || "")}</span></div>
                <div style="font-size:0.82rem;color:${mutedCol};">${esc(p.duration || "")}</div>
                <ul style="margin:4px 0 0;padding-left:18px;font-size:0.88rem;line-height:1.6;color:${textCol};">
                  ${(p.features || []).map(f => `<li>${esc(f)}</li>`).join("")}
                </ul>
              </div>
            `).join("")}
          </div>
        </div>
      `;
    }

    if (sec.type === "courses") {
      const courses = Array.isArray(sec.courses) ? sec.courses : [];
      return `
        <div style="max-width:1020px;margin:0 auto;padding:8px 0;">
          <h2 style="text-align:center;margin:0 0 6px;font-size:1.7rem;font-weight:800;color:${textCol};">${esc(sec.title || "Kursplan")}</h2>
          ${sec.subtitle ? `<p style="text-align:center;margin:0 0 22px;color:${mutedCol};">${esc(sec.subtitle)}</p>` : ""}
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;">
            ${courses.map(c => `
              <div style="background:${cardBg};border:1.5px solid ${borderCol};border-radius:14px;padding:16px;">
                <div style="font-size:0.76rem;font-weight:800;color:${accent};text-transform:uppercase;">${esc(c.day)} · ${esc(c.time)}</div>
                <h3 style="margin:6px 0 4px;font-size:1.05rem;font-weight:800;color:${textCol};">${esc(c.name)}</h3>
                <div style="font-size:0.84rem;color:${mutedCol};">Trainer: ${esc(c.trainer)} · ${esc(c.level)}</div>
              </div>
            `).join("")}
          </div>
        </div>
      `;
    }

    if (sec.type === "hours") {
      const hrs = Array.isArray(sec.hours) ? sec.hours : [];
      return `
        <div style="max-width:1020px;margin:0 auto;background:${cardBg};border:1.5px solid ${borderCol};border-radius:18px;padding:24px;">
          <h2 style="margin:0 0 16px;font-size:1.5rem;font-weight:800;color:${textCol};">${esc(sec.title || "Öffnungszeiten & Standort")}</h2>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:20px;">
            <div>
              ${hrs.map(h => `<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid ${borderCol};font-size:0.92rem;"><strong style="color:${textCol};">${esc(h.days)}</strong><span style="color:${accent};font-weight:700;">${esc(h.time)}</span></div>`).join("")}
            </div>
            <div style="font-size:0.92rem;line-height:1.7;color:${textCol};">
              <div><strong>Standort:</strong> ${esc(sec.address || "")}</div>
              <div><strong>Telefon:</strong> ${esc(sec.phone || "")}</div>
              <div><strong>E-Mail:</strong> ${esc(sec.email || "")}</div>
            </div>
          </div>
        </div>
      `;
    }

    if (sec.type === "reviews") {
      const revs = Array.isArray(sec.reviews) ? sec.reviews : [];
      return `
        <div style="max-width:1020px;margin:0 auto;padding:8px 0;">
          <h2 style="text-align:center;margin:0 0 20px;font-size:1.7rem;font-weight:800;color:${textCol};">${esc(sec.title || "Kundenbewertungen")}</h2>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:16px;">
            ${revs.map(r => `
              <div style="background:${cardBg};border:1.5px solid ${borderCol};border-radius:16px;padding:18px;">
                <div style="color:#f59e0b;font-size:1rem;margin-bottom:8px;">${"★".repeat(Math.max(1, Math.min(5, Number(r.stars || 5))))}</div>
                <p style="margin:0 0 10px;font-size:0.9rem;line-height:1.5;color:${textCol};">„${esc(r.text)}“</p>
                <strong style="font-size:0.84rem;color:${mutedCol};">— ${esc(r.author)}</strong>
              </div>
            `).join("")}
          </div>
        </div>
      `;
    }

    if (sec.type === "cta") {
      return `
        <div style="max-width:1020px;margin:0 auto;background:linear-gradient(135deg,#dc2626 0%,#7f1d1d 100%);border-radius:20px;padding:34px 28px;text-align:center;color:#ffffff;">
          <h2 style="margin:0 0 10px;font-size:1.65rem;font-weight:900;color:#ffffff;">${esc(sec.title || "Kostenloses Probetraining")}</h2>
          <p style="margin:0 auto 20px;max-width:640px;font-size:0.96rem;line-height:1.55;color:rgba(255,255,255,0.92);">${esc(sec.text || "")}</p>
          ${sec.buttonText ? `<a href="${esc(sec.buttonHref || "webapp.html")}" style="display:inline-block;padding:12px 26px;border-radius:12px;background:#ffffff;color:#b91c1c;font-weight:800;text-decoration:none;font-size:0.95rem;">${esc(sec.buttonText)}</a>` : ""}
        </div>
      `;
    }

    if (sec.type === "footer") {
      const cats = Array.isArray(sec.categories) ? sec.categories : [];
      return `
        <div style="max-width:1020px;margin:0 auto;background:${cardBg};border:1.5px solid ${borderCol};border-radius:18px;padding:24px;">
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:18px;">
            ${cats.map(c => `
              <div>
                <h3 style="margin:0 0 8px;font-size:1rem;font-weight:800;color:${accent};">${esc(c.title)}</h3>
                <ul style="margin:0;padding:0;list-style:none;font-size:0.88rem;line-height:1.7;color:${mutedCol};">
                  ${(c.items || []).map(i => `<li>${esc(i)}</li>`).join("")}
                </ul>
              </div>
            `).join("")}
          </div>
          ${sec.copyright ? `<div style="margin-top:16px;padding-top:12px;border-top:1px solid ${borderCol};font-size:0.8rem;color:${mutedCol};">${esc(sec.copyright)}</div>` : ""}
        </div>
      `;
    }

    return sec.html || `<div style="padding:28px;text-align:center;"><h2>${esc(sec.title || "Eigener Bereich")}</h2></div>`;
  }

  function openCurrentPageEditor(container, options) {
    if (!container) return;
    const opts = options || {};

    let stored = loadStoredLiveProject();
    if (!stored) {
      stored = {
        version: 1,
        savedAt: null,
        note: "Aktuelle Webseite",
        current: createEmptyLiveState(),
        history: []
      };
    }

    let project = deepClone(stored);
    let draft = normalizeLiveState(deepClone(project.current));
    let selectedSection = "secPricing";
    let selectedElId = "";
    let selectedElMeta = null; // { elId, tag, isText, text }
    let inspectorTab = "section"; // "section" | "element"
    let selectedCharIdx = 0;
    let previewMode = "draft"; // "draft" | "live_site" | "history_preview"
    let historyPreviewEntry = null;
    let deviceWidth = "100%";
    let activeDeviceMode = "desktop"; // "desktop" | "tablet" | "mobile"
    let showVersionModal = false;
    let showSaveModal = false;
    let showCodeEditorModal = false;
    let showViewHtmlModal = false;
    let iframeReady = false;
    let liveBannerMetrics = {
      gif: { w: 1200, h: 220 },
      pricing: { w: 1000, h: 260 }
    };

    function widthToDeviceKey(w) {
      if (w === "390px") return "mobile";
      if (w === "768px") return "tablet";
      return "desktop";
    }

    function deviceKeyToWidth(devKey) {
      if (devKey === "mobile") return "390px";
      if (devKey === "tablet") return "768px";
      return "100%";
    }

    function syncDraftToLivePreview() {
      return writeLiveEditsPayload(draft, Date.now());
    }

    function applyLiveCanvasScale() {
      const frame = document.getElementById("wbCanvasFrame");
      const stage = frame && frame.parentElement;
      fitScaledPreviewFrame(stage, frame, activeDeviceMode);
    }

    function setActiveDeviceMode(devKey, shouldRenderInspector) {
      activeDeviceMode = CROP_DEVICES.includes(devKey) ? devKey : "desktop";
      deviceWidth = deviceKeyToWidth(activeDeviceMode);
      container.querySelectorAll("[data-wb-width]").forEach(b => {
        b.classList.toggle("active", (b.getAttribute("data-wb-width") || "100%") === deviceWidth);
      });
      applyLiveCanvasScale();
      postToLiveFrame({ type: "fk_wb_set_preview_device", device: activeDeviceMode });
      if (shouldRenderInspector && (selectedSection === "secBanner" || selectedSection === "secPricing")) {
        renderInspector();
      }
    }

    function isDirty() {
      return JSON.stringify(draft) !== JSON.stringify(normalizeLiveState(project.current));
    }

    function setFeedback(msg, isError) {
      const bar = document.getElementById("wbToastBar");
      if (!bar) return;
      if (!msg) { bar.style.display = "none"; return; }
      bar.textContent = msg;
      bar.classList.toggle("is-error", !!isError);
      bar.style.display = "block";
    }

    function postToLiveFrame(payload) {
      const frame = document.getElementById("wbCanvasFrame");
      if (frame && frame.contentWindow) {
        frame.contentWindow.postMessage(payload, "*");
      }
    }

    async function pushStateToFrame(stateObj) {
      const src = stateObj || draft;
      const payload = Object.assign({}, src, { previewDevice: activeDeviceMode });
      if (payload.gifBannerUrl && (payload.gifBannerUrl.startsWith("idb://") || payload.gifBannerUrl.startsWith("ls://"))) {
        payload.gifBannerPreviewData = await resolveMediaPreviewUrl(payload.gifBannerUrl);
      }
      if (payload.pricingBannerUrl && (payload.pricingBannerUrl.startsWith("idb://") || payload.pricingBannerUrl.startsWith("ls://"))) {
        payload.pricingBannerPreviewData = await resolveMediaPreviewUrl(payload.pricingBannerUrl);
      }
      postToLiveFrame({ type: "fk_wb_live_state", state: payload });
    }

    function refreshTopbarState() {
      const dirty = isDirty();
      const verBadge = document.getElementById("wbVersionBadge");
      const dirtyBadge = document.getElementById("wbDirtyBadge");
      const discardBtn = document.getElementById("wbDiscardBtn");
      const currentVerBtn = document.getElementById("wbShowCurrentBtn");
      const modeBanner = document.getElementById("wbPreviewModeBanner");
      const liveControls = document.getElementById("wbLivePreviewControls");

      if (verBadge) {
        verBadge.textContent = `Version: ${versionLabel(project.version)}${project.savedAt ? " · " + formatTs(project.savedAt) : " · Aktiv"}`;
      }
      if (dirtyBadge) dirtyBadge.style.display = dirty ? "inline-flex" : "none";
      if (discardBtn) discardBtn.disabled = !dirty;
      if (currentVerBtn) {
        currentVerBtn.classList.toggle("is-active-mode", previewMode === "live_site");
        currentVerBtn.textContent = previewMode === "live_site" ? "Zurück zum Bearbeiten" : "Aktuelle Version";
      }
      if (liveControls) liveControls.style.display = previewMode === "live_site" ? "inline-flex" : "none";
      if (modeBanner) {
        if (previewMode === "live_site") {
          modeBanner.style.display = "flex";
          modeBanner.querySelector("span").textContent = "Aktuelle Version (webseite.html) – identisch zum Reiter „Seiten Vorschau“.";
        } else if (previewMode === "history_preview" && historyPreviewEntry) {
          modeBanner.style.display = "flex";
          modeBanner.querySelector("span").textContent =
            `Vorschau aus Versionsverlauf: ${versionLabel(historyPreviewEntry.version)} (${formatTs(historyPreviewEntry.savedAt)})${historyPreviewEntry.note ? " – " + historyPreviewEntry.note : ""}`;
        } else {
          modeBanner.style.display = "none";
        }
      }
    }

    function loadCanvasMode(forceReload) {
      const frame = document.getElementById("wbCanvasFrame");
      if (!frame) return;
      if (previewMode === "live_site") {
        iframeReady = false;
        frame.src = "webseite.html?preview=" + Date.now();
      } else if (previewMode === "history_preview" && historyPreviewEntry) {
        if (!iframeReady || forceReload || !(frame.getAttribute("src") || "").includes("edit=1")) {
          iframeReady = false;
          frame.src = "webseite.html?edit=1&hist=" + Date.now();
        } else {
          pushStateToFrame(historyPreviewEntry.state);
        }
      } else {
        if (!iframeReady || forceReload || !(frame.getAttribute("src") || "").includes("edit=1")) {
          iframeReady = false;
          frame.src = "webseite.html?edit=1&draft=" + Date.now();
        } else {
          pushStateToFrame(draft);
        }
      }
      applyLiveCanvasScale();
      refreshTopbarState();
    }

    function renderSectionList() {
      const listEl = document.getElementById("wbSectionList");
      if (!listEl) return;

      let html = LIVE_SECTIONS.map(sec => {
        const isSel = selectedSection === sec.key ? " active" : "";
        const isHidden = !!(draft.hiddenSections && draft.hiddenSections[sec.key]);
        return `
          <div class="wb-sec-item${isSel}${isHidden ? " is-hidden" : ""}" data-lsec="${sec.key}">
            <div class="wb-sec-main"><span class="wb-sec-name">${esc(sec.label)}</span></div>
            <div class="wb-sec-actions">
              <button type="button" class="wb-mini-btn" data-lvis="${sec.key}" title="Ein-/Ausblenden">${isHidden ? "○" : "●"}</button>
            </div>
          </div>
        `;
      }).join("");

      const cBlocks = draft.customBlocks || [];
      cBlocks.forEach((blk, idx) => {
        const isSel = selectedSection === blk.id ? " active" : "";
        const isHidden = blk.visible === false;
        html += `
          <div class="wb-sec-item${isSel}${isHidden ? " is-hidden" : ""}" data-lsec="${esc(blk.id)}">
            <div class="wb-sec-main"><span class="wb-sec-name">${esc(blk.title || "Eigener Baustein")}</span></div>
            <div class="wb-sec-actions">
              <button type="button" class="wb-mini-btn" data-cup="${idx}" title="Nach oben" ${idx === 0 ? "disabled" : ""}>↑</button>
              <button type="button" class="wb-mini-btn" data-cdown="${idx}" title="Nach unten" ${idx === cBlocks.length - 1 ? "disabled" : ""}>↓</button>
              <button type="button" class="wb-mini-btn" data-cvis="${idx}" title="Ein-/Ausblenden">${isHidden ? "○" : "●"}</button>
              <button type="button" class="wb-mini-btn wb-mini-del" data-cdel="${idx}" title="Löschen">×</button>
            </div>
          </div>
        `;
      });

      listEl.innerHTML = html;

      listEl.querySelectorAll("[data-lsec]").forEach(el => {
        el.addEventListener("click", (e) => {
          if (e.target.closest("[data-lvis],[data-cvis],[data-cdel],[data-cup],[data-cdown]")) return;
          selectedSection = el.getAttribute("data-lsec");
          inspectorTab = "section";
          if (previewMode !== "draft") {
            previewMode = "draft";
            loadCanvasMode(false);
          }
          renderSectionList();
          renderInspector();
          postToLiveFrame({ type: "fk_wb_scroll_to", sectionKey: selectedSection });
        });
      });

      listEl.querySelectorAll("[data-cup]").forEach(btn => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const i = Number(btn.getAttribute("data-cup"));
          if (i > 0 && draft.customBlocks[i]) {
            const tmp = draft.customBlocks[i - 1];
            draft.customBlocks[i - 1] = draft.customBlocks[i];
            draft.customBlocks[i] = tmp;
            renderSectionList();
            pushStateToFrame(draft);
            refreshTopbarState();
          }
        });
      });

      listEl.querySelectorAll("[data-cdown]").forEach(btn => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const i = Number(btn.getAttribute("data-cdown"));
          if (i < draft.customBlocks.length - 1 && draft.customBlocks[i]) {
            const tmp = draft.customBlocks[i + 1];
            draft.customBlocks[i + 1] = draft.customBlocks[i];
            draft.customBlocks[i] = tmp;
            renderSectionList();
            pushStateToFrame(draft);
            refreshTopbarState();
          }
        });
      });

      listEl.querySelectorAll("[data-lvis]").forEach(btn => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const k = btn.getAttribute("data-lvis");
          draft.hiddenSections = draft.hiddenSections || {};
          draft.hiddenSections[k] = !draft.hiddenSections[k];
          renderSectionList();
          pushStateToFrame(draft);
          refreshTopbarState();
        });
      });

      listEl.querySelectorAll("[data-cvis]").forEach(btn => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const i = Number(btn.getAttribute("data-cvis"));
          if (draft.customBlocks[i]) {
            draft.customBlocks[i].visible = draft.customBlocks[i].visible === false ? true : false;
            renderSectionList();
            pushStateToFrame(draft);
            refreshTopbarState();
          }
        });
      });

      listEl.querySelectorAll("[data-cdel]").forEach(btn => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const i = Number(btn.getAttribute("data-cdel"));
          const rem = draft.customBlocks.splice(i, 1)[0];
          if (rem && selectedSection === rem.id) selectedSection = "secPricing";
          renderSectionList();
          renderInspector();
          pushStateToFrame(draft);
          refreshTopbarState();
        });
      });
    }

    function hasMultiCharWordOrNumber(str) {
      return /[A-Za-zÄÖÜäöüß]{2,}|\d{2,}/.test(String(str || ""));
    }

    function getElOverride(elId) {
      draft.elementOverrides = draft.elementOverrides || {};
      if (!draft.elementOverrides[elId]) draft.elementOverrides[elId] = {};
      return draft.elementOverrides[elId];
    }

    function renderLiveElementInspector(insp, titleEl) {
      const meta = selectedElMeta;
      if (!meta || !meta.elId) {
        inspectorTab = "section";
        renderInspector();
        return;
      }

      const elId = meta.elId;
      const ov = (draft.elementOverrides && draft.elementOverrides[elId]) ? draft.elementOverrides[elId] : {};
      const currentText = typeof ov.text === "string" ? ov.text : (meta.text || "");
      const isText = !!meta.isText;
      const allowPerChar = isText && hasMultiCharWordOrNumber(currentText);
      const colorMode = ov.colorMode || "none";
      const colorTarget = ov.colorTarget || (isText ? "text" : "bg");
      const solidColor = ov.solidColor || "#ef4444";
      const gradStart = ov.gradStart || "#ef4444";
      const gradEnd = ov.gradEnd || "#f59e0b";
      const gradAngle = ov.gradAngle || "90deg";
      const readability = ov.readability || "normal";
      const animation = ov.animation || "none";
      const decor = ov.decor || {};

      titleEl.textContent = `Element: <${meta.tag}>`;

      const paletteSwatches = [
        "#ffffff", "#111827", "#ef4444", "#f97316", "#facc15",
        "#22c55e", "#06b6d4", "#3b82f6", "#a855f7", "#ec4899"
      ];
      const gradPresets = [
        { name: "Feuer", a: "#ef4444", b: "#f59e0b" },
        { name: "Gold", a: "#facc15", b: "#d97706" },
        { name: "Neon", a: "#22c55e", b: "#06b6d4" },
        { name: "Ozean", a: "#3b82f6", b: "#8b5cf6" },
        { name: "Pink", a: "#ec4899", b: "#ef4444" }
      ];

      let charEditorHtml = "";
      if (colorMode === "chars" && allowPerChar) {
        const chars = Array.from(currentText);
        if (selectedCharIdx >= chars.length) selectedCharIdx = 0;
        const charStyles = ov.charStyles || {};
        const selStyle = charStyles[String(selectedCharIdx)] || { mode: "solid", color: "#ef4444", start: "#ef4444", end: "#f59e0b", angle: "135deg" };

        const charButtons = chars.map((ch, idx) => {
          const cs = charStyles[String(idx)];
          const isSel = idx === selectedCharIdx;
          const isSpace = ch === " ";
          let previewStyle = "";
          if (cs && cs.mode === "gradient" && cs.start && cs.end) {
            previewStyle = `background:linear-gradient(${cs.angle || "135deg"},${cs.start},${cs.end}); -webkit-background-clip:text; background-clip:text; color:transparent;`;
          } else if (cs && cs.color) {
            previewStyle = `color:${cs.color};`;
          }
          return `<button type="button" class="wb-char-pill${isSel ? " active" : ""}${isSpace ? " is-space" : ""}" data-ch-idx="${idx}" title="Zeichen ${idx + 1}"><span style="${previewStyle}">${isSpace ? "␣" : esc(ch)}</span></button>`;
        }).join("");

        charEditorHtml = `
          <div class="wb-char-panel">
            <div class="wb-char-hint">Buchstabe / Ziffer auswählen (Zeichen ${selectedCharIdx + 1}: „${esc(chars[selectedCharIdx] || "")}“):</div>
            <div class="wb-char-strip">${charButtons}</div>
            <div class="wb-pill-row" style="margin-top:8px;">
              <button type="button" class="wb-pill${(selStyle.mode || "solid") === "solid" ? " active" : ""}" data-ch-mode="solid">Einzelton</button>
              <button type="button" class="wb-pill${selStyle.mode === "gradient" ? " active" : ""}" data-ch-mode="gradient">Farbverlauf</button>
            </div>
            ${selStyle.mode === "gradient" ? `
              <div class="wb-2col" style="margin-top:6px;">
                <label class="wb-mini-lbl">Start <input type="color" id="wbChGradA" value="${esc(selStyle.start || "#ef4444")}"></label>
                <label class="wb-mini-lbl">Ende <input type="color" id="wbChGradB" value="${esc(selStyle.end || "#f59e0b")}"></label>
              </div>
            ` : `
              <div class="wb-color-row" style="margin-top:6px;">
                <input type="color" id="wbChSolidColor" value="${esc(selStyle.color || "#ef4444")}">
                <div class="wb-swatches">
                  ${paletteSwatches.slice(0, 8).map(c => `<button type="button" class="wb-swatch" data-ch-swatch="${c}" style="background:${c};"></button>`).join("")}
                </div>
              </div>
            `}
            <button type="button" class="wb-tpl-btn" id="wbChResetBtn" style="margin-top:8px; width:100%;">Alle Zeichen-Farben zurücksetzen</button>
          </div>
        `;
      }

      insp.innerHTML = `
        <div class="wb-insp-tabs">
          <button type="button" class="wb-insp-tab active" data-itab="element">Element</button>
          <button type="button" class="wb-insp-tab" data-itab="section">Bereich</button>
        </div>

        <div class="wb-el-group">
          <div class="wb-el-group-title">Text &amp; Größe</div>
          ${isText ? `<div class="wb-field"><textarea rows="2" id="wbElTextInput" placeholder="Text eingeben…">${esc(currentText)}</textarea></div>` : ""}
          <div class="wb-pill-row">
            <button type="button" class="wb-pill" id="wbElSmallerBtn">− Kleiner</button>
            <button type="button" class="wb-pill" id="wbElBiggerBtn">+ Größer</button>
            <button type="button" class="wb-pill wb-pill-danger" id="wbElResetAllBtn">Reset</button>
          </div>
        </div>

        <div class="wb-el-group">
          <div class="wb-el-group-title">Farbpalette</div>
          <div class="wb-pill-row">
            <button type="button" class="wb-pill${colorMode === "none" ? " active" : ""}" data-cmode="none">Standard</button>
            <button type="button" class="wb-pill${colorMode === "solid" ? " active" : ""}" data-cmode="solid">Farbton</button>
            <button type="button" class="wb-pill${colorMode === "gradient" ? " active" : ""}" data-cmode="gradient">Verlauf</button>
            ${allowPerChar ? `<button type="button" class="wb-pill${colorMode === "chars" ? " active" : ""}" data-cmode="chars">Einzelzeichen</button>` : ""}
          </div>
          ${(colorMode === "solid" || colorMode === "gradient") && isText ? `
            <div class="wb-pill-row" style="margin-top:6px;">
              <button type="button" class="wb-pill${colorTarget === "text" ? " active" : ""}" data-ctarget="text">Auf Text</button>
              <button type="button" class="wb-pill${colorTarget === "bg" ? " active" : ""}" data-ctarget="bg">Auf Hintergrund</button>
            </div>
          ` : ""}
          ${colorMode === "solid" ? `
            <div class="wb-color-row" style="margin-top:8px;">
              <input type="color" id="wbElSolidColor" value="${esc(solidColor)}">
              <div class="wb-swatches">
                ${paletteSwatches.map(c => `<button type="button" class="wb-swatch" data-el-swatch="${c}" style="background:${c};"></button>`).join("")}
              </div>
            </div>
          ` : ""}
          ${colorMode === "gradient" ? `
            <div class="wb-2col" style="margin-top:8px;">
              <label class="wb-mini-lbl">Farbe 1 <input type="color" id="wbElGradStart" value="${esc(gradStart)}"></label>
              <label class="wb-mini-lbl">Farbe 2 <input type="color" id="wbElGradEnd" value="${esc(gradEnd)}"></label>
            </div>
            <div class="wb-pill-row" style="margin-top:6px;">
              ${["90deg","135deg","180deg","45deg"].map(ang => `<button type="button" class="wb-pill${gradAngle === ang ? " active" : ""}" data-gang="${ang}">${ang}</button>`).join("")}
            </div>
            <div class="wb-grad-presets">
              ${gradPresets.map(gp => `<button type="button" class="wb-grad-chip" data-ga="${gp.a}" data-gb="${gp.b}" style="background:linear-gradient(90deg,${gp.a},${gp.b});">${gp.name}</button>`).join("")}
            </div>
          ` : ""}
          ${charEditorHtml}
        </div>

        <div class="wb-el-group">
          <div class="wb-el-group-title">Lesbarkeit</div>
          <div class="wb-pill-row">
            <button type="button" class="wb-pill${readability === "normal" ? " active" : ""}" data-read="normal">Normal</button>
            <button type="button" class="wb-pill${readability === "lighter" ? " active" : ""}" data-read="lighter">Heller</button>
            <button type="button" class="wb-pill${readability === "darker" ? " active" : ""}" data-read="darker">Dunkler</button>
            <button type="button" class="wb-pill${readability === "faded" ? " active" : ""}" data-read="faded">Verblassen</button>
            <button type="button" class="wb-pill${readability === "bold" ? " active" : ""}" data-read="bold">Kräftig</button>
          </div>
        </div>

        <div class="wb-el-group">
          <div class="wb-el-group-title">Inhalt animieren</div>
          <div class="wb-pill-row">
            <button type="button" class="wb-pill${animation === "none" ? " active" : ""}" data-anim="none">Keine</button>
            <button type="button" class="wb-pill${animation === "bounce" ? " active" : ""}" data-anim="bounce">Hüpfen</button>
            <button type="button" class="wb-pill${animation === "inflate" ? " active" : ""}" data-anim="inflate">Aufblasen</button>
            <button type="button" class="wb-pill${animation === "pop" ? " active" : ""}" data-anim="pop">Platzen</button>
            <button type="button" class="wb-pill${animation === "spin" ? " active" : ""}" data-anim="spin">Um eigene Achse rotieren</button>
            <button type="button" class="wb-pill${animation === "mirror" ? " active" : ""}" data-anim="mirror">Spiegelverkehrt</button>
          </div>
        </div>

        ${isText ? `
        <div class="wb-el-group">
          <div class="wb-el-group-title">Texteditor</div>
          <div class="wb-pill-row">
            <button type="button" class="wb-pill${decor.strike ? " active" : ""}" data-dec="strike">Durchgestrichen</button>
            <button type="button" class="wb-pill${decor.underline ? " active" : ""}" data-dec="underline">Unterstreichen</button>
            <button type="button" class="wb-pill${decor.highlight ? " active" : ""}" data-dec="highlight">Markieren</button>
            <button type="button" class="wb-pill${decor.circle ? " active" : ""}" data-dec="circle">Einkreisen</button>
            <button type="button" class="wb-pill${decor.overpaint ? " active" : ""}" data-dec="overpaint">Übermalen</button>
          </div>
          ${decor.highlight ? `
            <div class="wb-sub-opt">
              <span>Markerfarbe:</span>
              <div class="wb-swatches">
                ${["#facc15","#ef4444","#4ade80","#38bdf8","#f472b6"].map(c => `<button type="button" class="wb-swatch" data-hl-c="${c}" style="background:${c};"></button>`).join("")}
              </div>
            </div>
          ` : ""}
          ${decor.circle ? `
            <div class="wb-sub-opt">
              <span>Kreisfarbe:</span>
              <div class="wb-swatches">
                ${["#ef4444","#facc15","#22c55e","#3b82f6","#ffffff"].map(c => `<button type="button" class="wb-swatch" data-ci-c="${c}" style="background:${c};"></button>`).join("")}
              </div>
            </div>
          ` : ""}
          ${decor.overpaint ? `
            <div class="wb-sub-opt" style="flex-direction:column; align-items:stretch; gap:6px;">
              <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
                <span>Übermal-Farbe:</span>
                <div class="wb-swatches">
                  ${["#ef4444","#f97316","#22c55e","#3b82f6","#111827"].map(c => `<button type="button" class="wb-swatch" data-op-c="${c}" style="background:${c};"></button>`).join("")}
                </div>
              </div>
              <input type="text" id="wbOverpaintNewText" placeholder="Neuer Preis / Ersatztext (z. B. 29,90 €)" value="${esc(decor.overpaintNewText || "")}">
            </div>
          ` : ""}
        </div>
        ` : ""}
      `;

      insp.querySelectorAll("[data-itab]").forEach(btn => {
        btn.addEventListener("click", () => {
          inspectorTab = btn.getAttribute("data-itab");
          renderInspector();
        });
      });

      function updateEl(mutator, rerenderPanel) {
        const cur = getElOverride(elId);
        mutator(cur);
        postToLiveFrame({ type: "fk_wb_apply_override", elId, override: cur });
        refreshTopbarState();
        if (rerenderPanel) renderInspector();
      }

      const txtInp = document.getElementById("wbElTextInput");
      if (txtInp) {
        txtInp.addEventListener("input", () => {
          meta.text = txtInp.value;
          updateEl(cur => { cur.text = txtInp.value; }, false);
        });
      }
      document.getElementById("wbElSmallerBtn").addEventListener("click", () => postToLiveFrame({ type: "fk_wb_step_resize", elId, delta: -1 }));
      document.getElementById("wbElBiggerBtn").addEventListener("click", () => postToLiveFrame({ type: "fk_wb_step_resize", elId, delta: 1 }));
      document.getElementById("wbElResetAllBtn").addEventListener("click", () => {
        if (draft.elementOverrides) delete draft.elementOverrides[elId];
        postToLiveFrame({ type: "fk_wb_apply_override", elId, override: null });
        refreshTopbarState();
        renderInspector();
      });

      insp.querySelectorAll("[data-cmode]").forEach(btn => {
        btn.addEventListener("click", () => {
          const m = btn.getAttribute("data-cmode");
          updateEl(cur => {
            cur.colorMode = m;
            if (m === "solid" && !cur.solidColor) cur.solidColor = "#ef4444";
            if (m === "gradient") {
              if (!cur.gradStart) cur.gradStart = "#ef4444";
              if (!cur.gradEnd) cur.gradEnd = "#f59e0b";
              if (!cur.gradAngle) cur.gradAngle = "90deg";
            }
            if (m === "chars" && !cur.charStyles) cur.charStyles = {};
          }, true);
        });
      });
      insp.querySelectorAll("[data-ctarget]").forEach(btn => {
        btn.addEventListener("click", () => updateEl(cur => { cur.colorTarget = btn.getAttribute("data-ctarget"); }, true));
      });
      const solidInp = document.getElementById("wbElSolidColor");
      if (solidInp) solidInp.addEventListener("input", () => updateEl(cur => { cur.colorMode = "solid"; cur.solidColor = solidInp.value; }, false));
      insp.querySelectorAll("[data-el-swatch]").forEach(btn => {
        btn.addEventListener("click", () => {
          const c = btn.getAttribute("data-el-swatch");
          if (solidInp) solidInp.value = c;
          updateEl(cur => { cur.colorMode = "solid"; cur.solidColor = c; }, false);
        });
      });
      const gStart = document.getElementById("wbElGradStart");
      const gEnd = document.getElementById("wbElGradEnd");
      if (gStart) gStart.addEventListener("input", () => updateEl(cur => { cur.colorMode = "gradient"; cur.gradStart = gStart.value; }, false));
      if (gEnd) gEnd.addEventListener("input", () => updateEl(cur => { cur.colorMode = "gradient"; cur.gradEnd = gEnd.value; }, false));
      insp.querySelectorAll("[data-gang]").forEach(btn => {
        btn.addEventListener("click", () => updateEl(cur => { cur.colorMode = "gradient"; cur.gradAngle = btn.getAttribute("data-gang"); }, true));
      });
      insp.querySelectorAll("[data-ga]").forEach(btn => {
        btn.addEventListener("click", () => updateEl(cur => { cur.colorMode = "gradient"; cur.gradStart = btn.getAttribute("data-ga"); cur.gradEnd = btn.getAttribute("data-gb"); }, true));
      });

      insp.querySelectorAll("[data-ch-idx]").forEach(btn => {
        btn.addEventListener("click", () => { selectedCharIdx = Number(btn.getAttribute("data-ch-idx")); renderInspector(); });
      });
      insp.querySelectorAll("[data-ch-mode]").forEach(btn => {
        btn.addEventListener("click", () => {
          const m = btn.getAttribute("data-ch-mode");
          updateEl(cur => {
            cur.colorMode = "chars";
            cur.charStyles = cur.charStyles || {};
            const k = String(selectedCharIdx);
            cur.charStyles[k] = Object.assign({ color: "#ef4444", start: "#ef4444", end: "#f59e0b", angle: "135deg" }, cur.charStyles[k] || {}, { mode: m });
          }, true);
        });
      });
      const chSolid = document.getElementById("wbChSolidColor");
      if (chSolid) chSolid.addEventListener("input", () => updateEl(cur => { cur.colorMode = "chars"; cur.charStyles = cur.charStyles || {}; cur.charStyles[String(selectedCharIdx)] = { mode: "solid", color: chSolid.value }; }, true));
      insp.querySelectorAll("[data-ch-swatch]").forEach(btn => {
        btn.addEventListener("click", () => updateEl(cur => { cur.colorMode = "chars"; cur.charStyles = cur.charStyles || {}; cur.charStyles[String(selectedCharIdx)] = { mode: "solid", color: btn.getAttribute("data-ch-swatch") }; }, true));
      });
      const chGA = document.getElementById("wbChGradA");
      const chGB = document.getElementById("wbChGradB");
      if (chGA && chGB) {
        const syncChG = () => updateEl(cur => { cur.colorMode = "chars"; cur.charStyles = cur.charStyles || {}; cur.charStyles[String(selectedCharIdx)] = { mode: "gradient", start: chGA.value, end: chGB.value, angle: "135deg" }; }, true);
        chGA.addEventListener("input", syncChG);
        chGB.addEventListener("input", syncChG);
      }
      const chReset = document.getElementById("wbChResetBtn");
      if (chReset) chReset.addEventListener("click", () => updateEl(cur => { cur.charStyles = {}; }, true));

      insp.querySelectorAll("[data-read]").forEach(btn => {
        btn.addEventListener("click", () => updateEl(cur => { cur.readability = btn.getAttribute("data-read"); }, true));
      });
      insp.querySelectorAll("[data-anim]").forEach(btn => {
        btn.addEventListener("click", () => updateEl(cur => { cur.animation = btn.getAttribute("data-anim"); }, true));
      });
      insp.querySelectorAll("[data-dec]").forEach(btn => {
        btn.addEventListener("click", () => {
          const dk = btn.getAttribute("data-dec");
          updateEl(cur => { cur.decor = cur.decor || {}; cur.decor[dk] = !cur.decor[dk]; }, true);
        });
      });
      insp.querySelectorAll("[data-hl-c]").forEach(btn => {
        btn.addEventListener("click", () => updateEl(cur => { cur.decor = cur.decor || {}; cur.decor.highlight = true; cur.decor.highlightColor = btn.getAttribute("data-hl-c"); }, false));
      });
      insp.querySelectorAll("[data-ci-c]").forEach(btn => {
        btn.addEventListener("click", () => updateEl(cur => { cur.decor = cur.decor || {}; cur.decor.circle = true; cur.decor.circleColor = btn.getAttribute("data-ci-c"); }, false));
      });
      insp.querySelectorAll("[data-op-c]").forEach(btn => {
        btn.addEventListener("click", () => updateEl(cur => { cur.decor = cur.decor || {}; cur.decor.overpaint = true; cur.decor.overpaintColor = btn.getAttribute("data-op-c"); }, false));
      });
      const opNew = document.getElementById("wbOverpaintNewText");
      if (opNew) opNew.addEventListener("input", () => updateEl(cur => { cur.decor = cur.decor || {}; cur.decor.overpaint = true; cur.decor.overpaintNewText = opNew.value; }, false));
    }

    function readImgUpload(ev, cb) {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => cb(String(reader.result || ""));
      reader.readAsDataURL(file);
    }

    function renderInspector() {
      const insp = document.getElementById("wbInspectorBody");
      const titleEl = document.getElementById("wbInspectorTitle");
      if (!insp || !titleEl) return;

      if (inspectorTab === "element" && selectedElMeta && selectedElMeta.elId) {
        renderLiveElementInspector(insp, titleEl);
        return;
      }

      const tabHeader = (selectedElMeta && selectedElMeta.elId) ? `
        <div class="wb-insp-tabs">
          <button type="button" class="wb-insp-tab" data-go-el="1">Element (&lt;${esc(selectedElMeta.tag)}&gt;)</button>
          <button type="button" class="wb-insp-tab active">Bereich</button>
        </div>
      ` : "";

      const tip = `
        ${tabHeader}
        <div class="wb-tip-box">
          <strong>Direkt-Bearbeitung aktiv:</strong> Klicke links in der Webseite direkt auf ein beliebiges Element für <b>Größe, Text, Farbpalette, Verlauf, Einzelzeichen, Lesbarkeit, Animationen &amp; Texteditor</b>.
        </div>
      `;

      // Hinzugefügter Baustein oder eigener HTML-Block ausgewählt?
      const customBlk = (draft.customBlocks || []).find(b => b.id === selectedSection);
      if (customBlk) {
        titleEl.textContent = customBlk.title || "Baustein";
        const sec = customBlk.section || null;
        if (sec && sec.type && sec.type !== "customHtml") {
          const syncBlock = () => {
            customBlk.html = renderLiveCatalogBlockHtml(sec);
            pushStateToFrame(draft);
            syncDraftToLivePreview();
            refreshTopbarState();
          };
          let fieldsHtml = `<div class="wb-field"><label>Baustein-Name (Seitenleiste)</label><input type="text" id="wbLiveCustomTitle" value="${esc(customBlk.title || "")}"></div>`;
          if (sec.type === "hero") {
            fieldsHtml += `
              <div class="wb-field"><label>Badge</label><input type="text" data-sf="badge" value="${esc(sec.badge || "")}"></div>
              <div class="wb-field"><label>Überschrift</label><input type="text" data-sf="headline" value="${esc(sec.headline || "")}"></div>
              <div class="wb-field"><label>Untertitel</label><textarea rows="3" data-sf="subline">${esc(sec.subline || "")}</textarea></div>
              <div class="wb-field"><label>Button-Text</label><input type="text" data-sf="ctaText" value="${esc(sec.ctaText || "")}"></div>
              <div class="wb-field"><label>Hintergrundbild-URL (optional)</label><input type="text" data-sf="bgImage" placeholder="https://…" value="${esc(sec.bgImage || "")}"></div>
            `;
          } else if (sec.type === "cta") {
            fieldsHtml += `
              <div class="wb-field"><label>Überschrift</label><input type="text" data-sf="title" value="${esc(sec.title || "")}"></div>
              <div class="wb-field"><label>Text</label><textarea rows="3" data-sf="text">${esc(sec.text || "")}</textarea></div>
              <div class="wb-field"><label>Button-Text</label><input type="text" data-sf="buttonText" value="${esc(sec.buttonText || "")}"></div>
              <div class="wb-field"><label>Button-Ziel</label><input type="text" data-sf="buttonHref" value="${esc(sec.buttonHref || "webapp.html")}"></div>
            `;
          } else if (sec.type === "hours") {
            fieldsHtml += `
              <div class="wb-field"><label>Überschrift</label><input type="text" data-sf="title" value="${esc(sec.title || "")}"></div>
              <div class="wb-field"><label>Adresse</label><input type="text" data-sf="address" value="${esc(sec.address || "")}"></div>
              <div class="wb-field"><label>Telefon</label><input type="text" data-sf="phone" value="${esc(sec.phone || "")}"></div>
              <div class="wb-field"><label>E-Mail</label><input type="text" data-sf="email" value="${esc(sec.email || "")}"></div>
            `;
          } else {
            fieldsHtml += `
              <div class="wb-field"><label>Überschrift</label><input type="text" data-sf="title" value="${esc(sec.title || "")}"></div>
              ${typeof sec.subtitle === "string" ? `<div class="wb-field"><label>Untertitel</label><input type="text" data-sf="subtitle" value="${esc(sec.subtitle || "")}"></div>` : ""}
            `;
          }

          insp.innerHTML = `
            ${tip}
            ${fieldsHtml}
            <details style="margin-top:10px;">
              <summary style="cursor:pointer;font-size:0.8rem;font-weight:700;opacity:0.8;">Erweitert: HTML-Code direkt bearbeiten</summary>
              <div class="wb-field" style="margin-top:8px;"><textarea rows="8" class="wb-code-area" id="wbLiveCustomHtml">${esc(customBlk.html || "")}</textarea></div>
            </details>
          `;
          document.getElementById("wbLiveCustomTitle").addEventListener("input", e => {
            customBlk.title = e.target.value;
            renderSectionList();
            refreshTopbarState();
          });
          insp.querySelectorAll("[data-sf]").forEach(el => {
            el.addEventListener("input", () => {
              sec[el.getAttribute("data-sf")] = el.value;
              const htmlArea = document.getElementById("wbLiveCustomHtml");
              syncBlock();
              if (htmlArea) htmlArea.value = customBlk.html;
            });
          });
          document.getElementById("wbLiveCustomHtml")?.addEventListener("input", e => {
            customBlk.html = e.target.value;
            pushStateToFrame(draft);
            syncDraftToLivePreview();
            refreshTopbarState();
          });
          return;
        }

        insp.innerHTML = `
          ${tip}
          <div class="wb-field"><label>Block-Titel</label><input type="text" id="wbLiveCustomTitle" value="${esc(customBlk.title || "")}"></div>
          <div class="wb-field"><label>HTML-Code</label><textarea rows="12" class="wb-code-area" id="wbLiveCustomHtml">${esc(customBlk.html || "")}</textarea></div>
        `;
        document.getElementById("wbLiveCustomTitle").addEventListener("input", e => {
          customBlk.title = e.target.value;
          renderSectionList();
          refreshTopbarState();
        });
        document.getElementById("wbLiveCustomHtml").addEventListener("input", e => {
          customBlk.html = e.target.value;
          pushStateToFrame(draft);
          syncDraftToLivePreview();
          refreshTopbarState();
        });
        return;
      }

      if (selectedSection === "secBanner") {
        titleEl.textContent = "GIF-Banner (Kopf)";
        const isManagedRef = String(draft.gifBannerUrl || "").startsWith("idb://") || String(draft.gifBannerUrl || "").startsWith("ls://");
        let initialThumb = isManagedRef ? (mediaPreviewCache[draft.gifBannerUrl] || "") : draft.gifBannerUrl;
        if (!initialThumb && String(draft.gifBannerUrl || "").startsWith("ls://")) {
          try { initialThumb = localStorage.getItem(draft.gifBannerUrl.slice(5)) || ""; } catch (_) {}
        }
        const gifCropAll = normalizeBannerCrop(draft.gifBannerCrop);
        const gifCropDev = getDeviceCrop(gifCropAll, activeDeviceMode);
        const devAspect = activeDeviceMode === "mobile" ? "390 / 175" : activeDeviceMode === "tablet" ? "768 / 200" : "1440 / 220";
        insp.innerHTML = `
          ${tip}
          <div class="wb-field">
            <label>GIF- / Bild-Banner (${CROP_DEVICE_LABELS[activeDeviceMode]}-Ansicht)</label>
            <div class="wb-media-thumb wb-media-thumb-scaled${draft.gifBannerUrl ? " has-media" : ""}" id="wbGifThumbBox" style="aspect-ratio:${devAspect};${gifCropDev.fit === "contain" && draft.gifBannerUrl ? " background:" + esc(gifCropDev.bgColor) + ";" : ""}">
              <img id="wbGifThumbImg" src="${esc(initialThumb)}" alt="GIF Vorschau" style="${initialThumb ? bannerCropInlineStyle(gifCropAll, activeDeviceMode) : "display:none;"}">
              <span id="wbGifThumbEmpty" style="${initialThumb ? "display:none;" : ""}">Kein GIF / Bild ausgewählt</span>
            </div>
            <input type="text" id="wbLiveGifUrl" placeholder="https://... oder GIF-Datei hochladen" value="${esc(isManagedRef ? "" : draft.gifBannerUrl)}">
            <label class="wb-upload-chip">GIF / Bild hochladen<input type="file" id="wbLiveGifFile" accept="image/gif,image/webp,image/*" style="display:none;"></label>
            ${draft.gifBannerUrl ? `
              <button type="button" class="wb-crop-open-btn" id="wbLiveGifCropBtn">✂ Zuschneiden &amp; Skalieren</button>
              ${bannerCropDeviceChipsHtml(gifCropAll, activeDeviceMode)}
              <button type="button" class="wb-tpl-btn" id="wbLiveGifClear" style="margin-top:4px;">Banner entfernen</button>
            ` : ""}
          </div>
        `;
        async function openGifCropper(directUrl, initDev) {
          const url = directUrl || await resolveMediaPreviewUrl(draft.gifBannerUrl);
          if (!url) return;
          openBannerCropModal({
            title: "GIF-Banner zuschneiden & skalieren",
            imageUrl: url,
            bannerType: "gif",
            initialDevice: initDev || activeDeviceMode,
            crop: draft.gifBannerCrop,
            onApply: async (nextCrop, editedDevice) => {
              draft.gifBannerCrop = nextCrop;
              if (previewMode !== "draft") {
                previewMode = "draft";
                historyPreviewEntry = null;
                loadCanvasMode(false);
              }
              setActiveDeviceMode(editedDevice || activeDeviceMode, false);
              renderInspector();
              syncDraftToLivePreview();
              await pushStateToFrame(draft);
              postToLiveFrame({ type: "fk_wb_apply_banner_crop", target: "gif", crop: nextCrop, previewDevice: activeDeviceMode });
              postToLiveFrame({ type: "fk_wb_scroll_to", sectionKey: "secBanner" });
              refreshTopbarState();
              setFeedback(`GIF-Banner für Desktop, Tablet & Mobil übernommen! (Aktive Vorschau: ${CROP_DEVICE_LABELS[activeDeviceMode]})`);
            }
          });
        }
        if (isManagedRef && !initialThumb) {
          resolveMediaPreviewUrl(draft.gifBannerUrl).then(resolved => {
            const img = document.getElementById("wbGifThumbImg");
            const emp = document.getElementById("wbGifThumbEmpty");
            const box = document.getElementById("wbGifThumbBox");
            if (img && resolved) {
              img.src = resolved;
              img.style.display = "block";
              applyBannerCropToEl(img, box, draft.gifBannerCrop, activeDeviceMode);
              if (emp) emp.style.display = "none";
            }
          });
        }
        const gifCropBtn = document.getElementById("wbLiveGifCropBtn");
        if (gifCropBtn) gifCropBtn.addEventListener("click", () => openGifCropper(null, activeDeviceMode));
        insp.querySelectorAll("[data-crop-dev]").forEach(btn => {
          btn.addEventListener("click", () => {
            const dk = btn.getAttribute("data-crop-dev");
            setActiveDeviceMode(dk, false);
            openGifCropper(null, dk);
          });
        });
        document.getElementById("wbLiveGifUrl").addEventListener("input", e => {
          draft.gifBannerUrl = e.target.value.trim();
          const img = document.getElementById("wbGifThumbImg");
          const emp = document.getElementById("wbGifThumbEmpty");
          const box = document.getElementById("wbGifThumbBox");
          if (img) {
            if (draft.gifBannerUrl) {
              img.src = draft.gifBannerUrl;
              img.style.display = "block";
              applyBannerCropToEl(img, box, draft.gifBannerCrop, activeDeviceMode);
              if (emp) emp.style.display = "none";
            } else {
              img.removeAttribute("src");
              img.style.display = "none";
              if (emp) emp.style.display = "";
            }
          }
          syncDraftToLivePreview();
          pushStateToFrame(draft);
          refreshTopbarState();
        });
        document.getElementById("wbLiveGifUrl").addEventListener("change", () => {
          renderInspector();
        });
        document.getElementById("wbLiveGifFile").addEventListener("change", e => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          setFeedback(`GIF/Bild „${file.name}“ wird geladen…`);
          readImgUpload(e, async rawDataUrl => {
            const dataUrl = await optimizeStaticImageDataUrl(file, rawDataUrl);
            const saved = await saveMediaBlob("fk_webseite_gif_banner", dataUrl);
            draft.gifBannerUrl = saved.ref;
            draft.gifBannerCrop = normalizeBannerCrop(null);
            if (previewMode !== "draft") { previewMode = "draft"; loadCanvasMode(false); }
            renderInspector();
            syncDraftToLivePreview();
            await pushStateToFrame(draft);
            refreshTopbarState();
            setFeedback(
              saved.persisted
                ? `GIF/Bild „${file.name}“ geladen – jetzt Ausschnitt für Desktop, Tablet & Mobil anpassen.`
                : `GIF/Bild „${file.name}“ geladen (Hinweis: GIF > 3,5 MB – für dauerhafte Speicherung bitte < 3,5 MB oder Bild-URL nutzen).`
            );
            openGifCropper(dataUrl, activeDeviceMode);
          });
        });
        const clr = document.getElementById("wbLiveGifClear");
        if (clr) clr.addEventListener("click", () => {
          draft.gifBannerUrl = "";
          draft.gifBannerCrop = normalizeBannerCrop(null);
          try { localStorage.removeItem("fk_webseite_gif_banner"); } catch (_) {}
          renderInspector();
          syncDraftToLivePreview();
          pushStateToFrame(draft);
          refreshTopbarState();
        });
        return;
      }

      if (selectedSection === "secPricing") {
        titleEl.textContent = "Preise und Leistung";
        const isManagedRef = String(draft.pricingBannerUrl || "").startsWith("idb://") || String(draft.pricingBannerUrl || "").startsWith("ls://");
        let initialThumb = isManagedRef ? (mediaPreviewCache[draft.pricingBannerUrl] || "") : draft.pricingBannerUrl;
        if (!initialThumb && String(draft.pricingBannerUrl || "").startsWith("ls://")) {
          try { initialThumb = localStorage.getItem(draft.pricingBannerUrl.slice(5)) || ""; } catch (_) {}
        }
        const priceCropAll = normalizeBannerCrop(draft.pricingBannerCrop);
        const priceCropDev = getDeviceCrop(priceCropAll, activeDeviceMode);
        const devAspect = activeDeviceMode === "mobile" ? "350 / 200" : activeDeviceMode === "tablet" ? "720 / 240" : "1020 / 280";
        insp.innerHTML = `
          ${tip}
          <div class="wb-field">
            <label>Foto-Banner (${CROP_DEVICE_LABELS[activeDeviceMode]}-Ansicht)</label>
            <div class="wb-media-thumb wb-media-thumb-scaled${draft.pricingBannerUrl ? " has-media" : ""}" id="wbPriceThumbBox" style="aspect-ratio:${devAspect};${priceCropDev.fit === "contain" && draft.pricingBannerUrl ? " background:" + esc(priceCropDev.bgColor) + ";" : ""}">
              <img id="wbPriceThumbImg" src="${esc(initialThumb)}" alt="Foto-Banner Vorschau" style="${initialThumb ? bannerCropInlineStyle(priceCropAll, activeDeviceMode) : "display:none;"}">
              <span id="wbPriceThumbEmpty" style="${initialThumb ? "display:none;" : ""}">Kein Foto-Banner ausgewählt</span>
            </div>
            <input type="text" id="wbLivePriceUrl" placeholder="Bild-URL oder hochladen" value="${esc(isManagedRef ? "" : draft.pricingBannerUrl)}">
            <label class="wb-upload-chip">Foto-Banner hochladen<input type="file" id="wbLivePriceFile" accept="image/gif,image/webp,image/*" style="display:none;"></label>
            ${draft.pricingBannerUrl ? `
              <button type="button" class="wb-crop-open-btn" id="wbLivePriceCropBtn">✂ Zuschneiden &amp; Skalieren</button>
              ${bannerCropDeviceChipsHtml(priceCropAll, activeDeviceMode)}
              <button type="button" class="wb-tpl-btn" id="wbLivePriceClear" style="margin-top:4px;">Foto-Banner entfernen</button>
            ` : ""}
          </div>
        `;
        async function openPriceCropper(directUrl, initDev) {
          const url = directUrl || await resolveMediaPreviewUrl(draft.pricingBannerUrl);
          if (!url) return;
          openBannerCropModal({
            title: "Foto-Banner zuschneiden & skalieren",
            imageUrl: url,
            bannerType: "pricing",
            initialDevice: initDev || activeDeviceMode,
            crop: draft.pricingBannerCrop,
            onApply: async (nextCrop, editedDevice) => {
              draft.pricingBannerCrop = nextCrop;
              if (previewMode !== "draft") {
                previewMode = "draft";
                historyPreviewEntry = null;
                loadCanvasMode(false);
              }
              setActiveDeviceMode(editedDevice || activeDeviceMode, false);
              renderInspector();
              syncDraftToLivePreview();
              await pushStateToFrame(draft);
              postToLiveFrame({ type: "fk_wb_apply_banner_crop", target: "pricing", crop: nextCrop, previewDevice: activeDeviceMode });
              postToLiveFrame({ type: "fk_wb_scroll_to", sectionKey: "secPricing" });
              refreshTopbarState();
              setFeedback(`Foto-Banner für Desktop, Tablet & Mobil übernommen! (Aktive Vorschau: ${CROP_DEVICE_LABELS[activeDeviceMode]})`);
            }
          });
        }
        if (isManagedRef && !initialThumb) {
          resolveMediaPreviewUrl(draft.pricingBannerUrl).then(resolved => {
            const img = document.getElementById("wbPriceThumbImg");
            const emp = document.getElementById("wbPriceThumbEmpty");
            const box = document.getElementById("wbPriceThumbBox");
            if (img && resolved) {
              img.src = resolved;
              img.style.display = "block";
              applyBannerCropToEl(img, box, draft.pricingBannerCrop, activeDeviceMode);
              if (emp) emp.style.display = "none";
            }
          });
        }
        const priceCropBtn = document.getElementById("wbLivePriceCropBtn");
        if (priceCropBtn) priceCropBtn.addEventListener("click", () => openPriceCropper(null, activeDeviceMode));
        insp.querySelectorAll("[data-crop-dev]").forEach(btn => {
          btn.addEventListener("click", () => {
            const dk = btn.getAttribute("data-crop-dev");
            setActiveDeviceMode(dk, false);
            openPriceCropper(null, dk);
          });
        });
        document.getElementById("wbLivePriceUrl").addEventListener("input", e => {
          draft.pricingBannerUrl = e.target.value.trim();
          const img = document.getElementById("wbPriceThumbImg");
          const emp = document.getElementById("wbPriceThumbEmpty");
          const box = document.getElementById("wbPriceThumbBox");
          if (img) {
            if (draft.pricingBannerUrl) {
              img.src = draft.pricingBannerUrl;
              img.style.display = "block";
              applyBannerCropToEl(img, box, draft.pricingBannerCrop, activeDeviceMode);
              if (emp) emp.style.display = "none";
            } else {
              img.removeAttribute("src");
              img.style.display = "none";
              if (emp) emp.style.display = "";
            }
          }
          syncDraftToLivePreview();
          pushStateToFrame(draft);
          refreshTopbarState();
        });
        document.getElementById("wbLivePriceUrl").addEventListener("change", () => {
          renderInspector();
        });
        document.getElementById("wbLivePriceFile").addEventListener("change", e => {
          const file = e.target.files && e.target.files[0];
          if (!file) return;
          setFeedback(`Foto-Banner „${file.name}“ wird geladen…`);
          readImgUpload(e, async rawDataUrl => {
            const dataUrl = await optimizeStaticImageDataUrl(file, rawDataUrl);
            const saved = await saveMediaBlob("fk_webseite_pricing_banner", dataUrl);
            draft.pricingBannerUrl = saved.ref;
            draft.pricingBannerCrop = normalizeBannerCrop(null);
            if (previewMode !== "draft") { previewMode = "draft"; loadCanvasMode(false); }
            renderInspector();
            syncDraftToLivePreview();
            await pushStateToFrame(draft);
            refreshTopbarState();
            setFeedback(`Foto-Banner „${file.name}“ geladen – jetzt Ausschnitt für Desktop, Tablet & Mobil anpassen.`);
            openPriceCropper(dataUrl, activeDeviceMode);
          });
        });
        const clr = document.getElementById("wbLivePriceClear");
        if (clr) clr.addEventListener("click", () => {
          draft.pricingBannerUrl = "";
          draft.pricingBannerCrop = normalizeBannerCrop(null);
          try { localStorage.removeItem("fk_webseite_pricing_banner"); } catch (_) {}
          renderInspector();
          syncDraftToLivePreview();
          pushStateToFrame(draft);
          refreshTopbarState();
        });
        return;
      }

      if (selectedSection === "secOverview") {
        titleEl.textContent = "Footer, Domain & Kategorien";
        insp.innerHTML = `
          ${tip}
          <div class="wb-el-group" style="margin-bottom:12px;">
            <div class="wb-el-group-title">Webseite (Domain/URL)</div>
            <input type="url" id="wbLiveWebsiteDomainInput" value="${esc(draft.websiteDomainUrl || "")}" placeholder="z. B. https://dein-studio.de" style="width:100%;padding:7px 9px;border-radius:7px;border:1px solid #cbd5e1;font-size:12.5px;">
            <div class="wb-char-hint" style="margin-top:5px;">Wird beim Speichern in die Cloud übertragen und in „Mein Fitnessstudio“ als erkannte Website-Quelle angezeigt (keine Domain wird geraten).</div>
          </div>
          <div class="wb-subhead"><span>Footer-Kategorien</span><button type="button" class="wb-add-inline" id="wbLiveAddCat">+ Kategorie</button></div>
          <div id="wbLiveCatsBox"></div>
        `;
        const domInp = document.getElementById("wbLiveWebsiteDomainInput");
        if (domInp) {
          domInp.addEventListener("input", () => {
            draft.websiteDomainUrl = domInp.value.trim();
            syncDraftToLivePreview();
            refreshTopbarState();
          });
        }
        const box = document.getElementById("wbLiveCatsBox");
        const cats = draft.footerCategories || [];
        if (!cats.length) {
          box.innerHTML = `<div class="wb-char-hint" style="margin-top:8px;">Noch keine Footer-Kategorien angelegt. Klicke auf „+ Kategorie“.</div>`;
        } else {
          box.innerHTML = cats.map((c, i) => `
            <div class="wb-subcard">
              <div class="wb-subcard-top">
                <input type="text" value="${esc(c.title)}" data-ci="${i}" data-cf="title" placeholder="Kategorie-Titel">
                <button type="button" class="wb-mini-btn wb-mini-del" data-cd="${i}">×</button>
              </div>
              <textarea rows="3" data-ci="${i}" data-cf="items" placeholder="Einträge (pro Zeile)">${esc((c.items || []).join("\n"))}</textarea>
            </div>
          `).join("");
          box.querySelectorAll("[data-cf]").forEach(el => {
            el.addEventListener("input", () => {
              const i = Number(el.dataset.ci);
              if (el.dataset.cf === "items") draft.footerCategories[i].items = el.value.split("\n").map(s => s.trim()).filter(Boolean);
              else draft.footerCategories[i].title = el.value;
              pushStateToFrame(draft);
              refreshTopbarState();
            });
          });
          box.querySelectorAll("[data-cd]").forEach(btn => {
            btn.addEventListener("click", () => {
              draft.footerCategories.splice(Number(btn.dataset.cd), 1);
              renderInspector();
              pushStateToFrame(draft);
              refreshTopbarState();
            });
          });
        }
        document.getElementById("wbLiveAddCat").addEventListener("click", () => {
          draft.footerCategories = draft.footerCategories || [];
          draft.footerCategories.push({ title: "Neue Kategorie", items: ["Eintrag 1", "Eintrag 2"] });
          renderInspector();
          pushStateToFrame(draft);
          refreshTopbarState();
        });
        return;
      }

      // Highlights / Reviews Standard-Hinweis + Element-Overrides zurücksetzen
      const secMeta = LIVE_SECTIONS.find(s => s.key === selectedSection) || { label: "Aktuelle Webseite" };
      titleEl.textContent = secMeta.label;
      const ovCnt = Object.keys(draft.elementOverrides || {}).length;
      insp.innerHTML = `
        ${tip}
        <div class="wb-el-group">
          <div class="wb-el-group-title">Hinweis</div>
          <div class="wb-char-hint" style="margin:0;">Klicke direkt in der Vorschau auf Karten, Überschriften oder Texte in <b>${esc(secMeta.label)}</b>, um sie einzeln zu gestalten.</div>
          ${ovCnt > 0 ? `<button type="button" class="wb-tpl-btn" id="wbLiveResetAllOv">Alle Element-Anpassungen zurücksetzen (${ovCnt})</button>` : ""}
        </div>
      `;
      const rstAll = document.getElementById("wbLiveResetAllOv");
      if (rstAll) rstAll.addEventListener("click", () => {
        draft.elementOverrides = {};
        selectedElId = "";
        selectedElMeta = null;
        renderInspector();
        pushStateToFrame(draft);
        refreshTopbarState();
      });
    }

    function renderSaveModal() {
      const modal = document.getElementById("wbSaveModal");
      if (!modal) return;
      modal.style.display = showSaveModal ? "flex" : "none";
      if (!showSaveModal) return;
      const nextVer = project.savedAt ? Number(project.version || 1) + 1 : Number(project.version || 1);
      const lbl = document.getElementById("wbNextSaveVersion");
      if (lbl) lbl.textContent = versionLabel(nextVer);
      const inp = document.getElementById("wbSaveNoteInput");
      if (inp) { inp.value = ""; setTimeout(() => inp.focus(), 30); }
    }

    function renderVersionModal() {
      const modal = document.getElementById("wbVersionHistoryModal");
      if (!modal) return;
      modal.style.display = showVersionModal ? "flex" : "none";
      if (!showVersionModal) return;

      const list = document.getElementById("wbVersionList");
      if (!list) return;
      const entries = [
        { version: project.version, savedAt: project.savedAt, note: project.note || "", current: true, state: project.current }
      ].concat((project.history || []).slice().reverse());

      list.innerHTML = entries.map((entry, idx) => {
        const ovCnt = entry.state && entry.state.elementOverrides ? Object.keys(entry.state.elementOverrides).length : 0;
        const noteHtml = entry.note
          ? `<div class="wb-ver-note">Notiz: ${esc(entry.note)}</div>`
          : `<div class="wb-ver-note wb-ver-note-empty">Keine Notiz hinterlegt</div>`;
        return `
          <div class="wb-ver-row${entry.current ? " is-current" : ""}">
            <div class="wb-ver-info">
              <strong>${versionLabel(entry.version)} ${entry.current ? "· Zuletzt gespeichert" : ""}</strong>
              <div class="wb-ver-meta">${formatTs(entry.savedAt)} · ${ovCnt} Element-Anpassungen</div>
              ${noteHtml}
            </div>
            <div class="wb-ver-actions">
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" data-ver-preview="${idx}">Vorschau</button>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" data-ver-restore="${idx}">Laden</button>
            </div>
          </div>
        `;
      }).join("");

      list.querySelectorAll("[data-ver-preview]").forEach(btn => {
        btn.addEventListener("click", () => {
          const entry = entries[Number(btn.getAttribute("data-ver-preview"))];
          if (!entry || !entry.state) return;
          historyPreviewEntry = entry;
          previewMode = "history_preview";
          showVersionModal = false;
          renderVersionModal();
          loadCanvasMode(false);
        });
      });

      list.querySelectorAll("[data-ver-restore]").forEach(btn => {
        btn.addEventListener("click", () => {
          const entry = entries[Number(btn.getAttribute("data-ver-restore"))];
          if (!entry || !entry.state) return;
          draft = normalizeLiveState(deepClone(entry.state));
          selectedElId = "";
          selectedElMeta = null;
          inspectorTab = "section";
          previewMode = "draft";
          historyPreviewEntry = null;
          showVersionModal = false;
          renderVersionModal();
          renderSectionList();
          renderInspector();
          loadCanvasMode(false);
          setFeedback(`Version ${versionLabel(entry.version)} als Entwurf geladen (noch nicht gespeichert).`);
        });
      });
    }

    // ---- Layout der Live-Seiten-Bearbeitung rendern ----
    container.innerHTML = `
      <div class="wb-shell">
        <div class="wb-topbar">
          <div class="wb-topbar-left">
            <div class="wb-title-block">
              <strong>Aktuelle Webseite bearbeiten</strong>
              <div class="wb-ver-line">
                <button type="button" class="wb-version-pill" id="wbVersionBadge" title="Versionsverlauf öffnen"></button>
                <span class="wb-dirty-pill" id="wbDirtyBadge" style="display:none;">Ungespeicherte Änderungen</span>
              </div>
            </div>
          </div>
          <div class="wb-topbar-right">
            <button type="button" class="wb-agent-trigger-btn wt-preview-btn" id="wbAgentBtn">✦ KI-Agent</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbDiscardBtn">Änderungen verwerfen</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbHistoryBtn">Versionsverlauf</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbShowCurrentBtn">Aktuelle Version</button>
            <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="btnOpenWebsiteBuilder">Neu erstellen</button>
            <button type="button" class="onboarding-btn-primary wt-preview-btn" id="wbSaveBtn">Änderungen speichern</button>
          </div>
        </div>

        <div class="wb-toast-bar" id="wbToastBar" style="display:none;"></div>

        <div class="wb-workspace">
          <aside class="wb-sidebar">
            <div class="wb-panel-head">
              <span>Aktuelle Seite</span>
              <button type="button" class="wb-add-inline" id="wbLiveAddBlockBtn">+ Baustein</button>
            </div>
            <div class="wb-sec-list" id="wbSectionList"></div>
            <div class="wb-sidebar-footer">
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="wbLiveAddBlockFooterBtn" style="width:100%;">+ Baustein hinzufügen</button>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbInsertHtmlBtn" style="width:100%;">HTML-einfügen</button>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbShowHtmlBtn" style="width:100%;">HTML-anzeigen</button>
            </div>
          </aside>

          <section class="wb-canvas-col">
            <div class="wb-canvas-bar">
              <div class="webseite-device-toggle" role="group" aria-label="Ansichtsbreite">
                <button type="button" class="wt-dev-btn active" data-wb-width="100%">Desktop</button>
                <button type="button" class="wt-dev-btn" data-wb-width="768px">Tablet</button>
                <button type="button" class="wt-dev-btn" data-wb-width="390px">Mobil</button>
              </div>
              <div class="wb-live-controls" id="wbLivePreviewControls" style="display:none;">
                <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbLiveReloadBtn">Aktualisieren</button>
                <a href="webseite.html" target="_blank" rel="noopener" class="onboarding-btn-primary wt-preview-btn" style="text-decoration:none;">Neu öffnen ↗</a>
              </div>
            </div>
            <div class="wb-mode-banner" id="wbPreviewModeBanner" style="display:none;">
              <span></span>
              <button type="button" class="wb-mode-back" id="wbReturnDraftBtn">Zurück zum Entwurf</button>
            </div>
            <div class="wb-canvas-stage">
              <iframe id="wbCanvasFrame" class="wb-canvas-frame" title="Aktuelle Webseite bearbeiten"></iframe>
            </div>
          </section>

          <aside class="wb-inspector">
            <div class="wb-panel-head">
              <span id="wbInspectorTitle">Preise und Leistung</span>
            </div>
            <div class="wb-inspector-body" id="wbInspectorBody"></div>
          </aside>
        </div>

        <!-- Speichern-PopUp mit Notizen -->
        <div class="wb-modal-overlay" id="wbSaveModal" style="display:none;">
          <div class="wb-modal-box wb-modal-sm">
            <div class="wb-modal-head">
              <h3>Änderungen speichern</h3>
              <button type="button" class="wb-mini-btn" id="wbCloseSaveModal">×</button>
            </div>
            <div class="wb-save-meta">Neue Version: <strong id="wbNextSaveVersion">v1.0</strong></div>
            <div class="wb-field" style="margin-top:12px;">
              <label for="wbSaveNoteInput">Notiz zu dieser Version (optional)</label>
              <textarea id="wbSaveNoteInput" rows="4" placeholder="z. B. Neues Preis-Banner, Überschrift farbig hervorgehoben…"></textarea>
            </div>
            <div class="wb-modal-actions">
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbCancelSaveBtn">Abbrechen</button>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="wbConfirmSaveBtn">Jetzt speichern</button>
            </div>
          </div>
        </div>

        <!-- Versionsverlauf Modal -->
        <div class="wb-modal-overlay" id="wbVersionHistoryModal" style="display:none;">
          <div class="wb-modal-box">
            <div class="wb-modal-head">
              <h3>Versionsverlauf (Aktuelle Webseite)</h3>
              <button type="button" class="wb-mini-btn" id="wbCloseVersionModal">×</button>
            </div>
            <div class="wb-ver-list" id="wbVersionList"></div>
          </div>
        </div>

        <!-- HTML-einfügen Code-Editor Modal -->
        <div class="wb-modal-overlay" id="wbCodeEditorModal" style="display:none;">
          <div class="wb-modal-box wb-modal-code">
            <div class="wb-modal-head">
              <h3>HTML-einfügen (Code-Editor)</h3>
              <button type="button" class="wb-mini-btn" id="wbCloseCodeEditor">×</button>
            </div>
            <p class="wb-code-desc">Fügen Sie hier eigenen HTML-Code als neuen Bereich direkt in Ihre aktuelle Webseite ein.</p>
            <textarea id="wbCodeEditorTextarea" class="wb-code-editor" spellcheck="false"></textarea>
            <div class="wb-modal-actions">
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbCancelCodeEditor">Abbrechen</button>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="wbInsertHtmlBlockBtn">In aktuelle Seite einfügen</button>
            </div>
          </div>
        </div>

        <!-- Baustein-Katalog Modal (Aktuelle Webseite) -->
        <div class="wb-modal-overlay" id="wbLiveCatalogModal" style="display:none;">
          <div class="wb-modal-box">
            <div class="wb-modal-head">
              <h3>Baustein zur aktuellen Webseite hinzufügen</h3>
              <button type="button" class="wb-mini-btn" id="wbCloseLiveCatalog">×</button>
            </div>
            <div class="wb-catalog-grid">
              ${BLOCK_CATALOG.map(b => `
                <button type="button" class="wb-catalog-card" data-live-add-type="${esc(b.type)}">
                  <strong>${esc(b.label)}</strong>
                  <span>${esc(b.desc)}</span>
                </button>
              `).join("")}
            </div>
          </div>
        </div>

        <!-- HTML-anzeigen Modal -->
        <div class="wb-modal-overlay" id="wbViewHtmlModal" style="display:none;">
          <div class="wb-modal-box wb-modal-code">
            <div class="wb-modal-head">
              <h3>HTML-anzeigen (Aktuelle Webseite)</h3>
              <button type="button" class="wb-mini-btn" id="wbCloseViewHtml">×</button>
            </div>
            <textarea id="wbViewHtmlTextarea" class="wb-code-editor" readonly spellcheck="false"></textarea>
            <div class="wb-modal-actions">
              <span id="wbCopyHtmlFeedback" style="display:none; font-size:0.84rem; color:#16a34a; font-weight:600; margin-right:auto;">HTML in Zwischenablage kopiert!</span>
              <button type="button" class="onboarding-btn-secondary wt-preview-btn" id="wbCopyHtmlBtn">Code kopieren</button>
              <button type="button" class="onboarding-btn-primary wt-preview-btn" id="wbDoneViewHtmlBtn">Schließen</button>
            </div>
          </div>
        </div>
      </div>
    `;

    // ---- Baustein-Katalog für Aktuelle Webseite ----
    const liveCatalogModal = document.getElementById("wbLiveCatalogModal");
    const openLiveCatalog = () => { if (liveCatalogModal) liveCatalogModal.style.display = "flex"; };
    const closeLiveCatalog = () => { if (liveCatalogModal) liveCatalogModal.style.display = "none"; };
    document.getElementById("wbLiveAddBlockBtn")?.addEventListener("click", openLiveCatalog);
    document.getElementById("wbLiveAddBlockFooterBtn")?.addEventListener("click", openLiveCatalog);
    document.getElementById("wbCloseLiveCatalog")?.addEventListener("click", closeLiveCatalog);
    liveCatalogModal?.addEventListener("click", e => { if (e.target === liveCatalogModal) closeLiveCatalog(); });
    container.querySelectorAll("[data-live-add-type]").forEach(btn => {
      btn.addEventListener("click", () => {
        const type = btn.getAttribute("data-live-add-type");
        const meta = BLOCK_CATALOG.find(x => x.type === type) || { label: "Neuer Baustein" };
        const sec = createDefaultSection(type);
        const blk = {
          id: sec.id,
          type,
          title: meta.label,
          visible: true,
          section: sec,
          html: renderLiveCatalogBlockHtml(sec)
        };
        draft.customBlocks = draft.customBlocks || [];
        draft.customBlocks.push(blk);
        selectedSection = blk.id;
        inspectorTab = "section";
        closeLiveCatalog();
        if (previewMode !== "draft") {
          previewMode = "draft";
          loadCanvasMode(false);
        }
        renderSectionList();
        renderInspector();
        pushStateToFrame(draft);
        syncDraftToLivePreview();
        refreshTopbarState();
        setTimeout(() => postToLiveFrame({ type: "fk_wb_scroll_to", sectionKey: blk.id }), 120);
        setFeedback(`Baustein „${meta.label}“ zur aktuellen Webseite hinzugefügt!`);
      });
    });

    // ---- Events ----
    document.getElementById("btnOpenWebsiteBuilder").addEventListener("click", () => {
      if (isDirty() && !confirm("Sie haben ungespeicherte Änderungen an der aktuellen Webseite. Trotzdem eine neue Webseite erstellen?")) {
        return;
      }
      if (typeof opts.onOpenNewBuilder === "function") opts.onOpenNewBuilder();
      else open(container, { onExit: () => openCurrentPageEditor(container, opts) });
    });

    document.getElementById("wbDiscardBtn").addEventListener("click", () => {
      if (!isDirty()) return;
      draft = normalizeLiveState(deepClone(project.current));
      selectedElId = "";
      selectedElMeta = null;
      inspectorTab = "section";
      previewMode = "draft";
      saveLiveProjectLocal(project);
      renderSectionList();
      renderInspector();
      loadCanvasMode(false);
      setFeedback(`Änderungen verworfen – zurückgesetzt auf ${versionLabel(project.version)}.`);
    });

    document.getElementById("wbShowCurrentBtn").addEventListener("click", () => {
      previewMode = previewMode === "live_site" ? "draft" : "live_site";
      historyPreviewEntry = null;
      loadCanvasMode(false);
      setFeedback(
        previewMode === "live_site"
          ? "Aktuelle Version (Seiten Vorschau) wird angezeigt – Ihr Entwurf bleibt erhalten."
          : "Bearbeitungsmodus (Entwurf) wieder aktiv."
      );
    });

    document.getElementById("wbReturnDraftBtn").addEventListener("click", () => {
      previewMode = "draft";
      historyPreviewEntry = null;
      loadCanvasMode(false);
    });

    document.getElementById("wbLiveReloadBtn").addEventListener("click", () => {
      if (previewMode === "live_site") loadCanvasMode(true);
    });

    document.getElementById("wbSaveBtn").addEventListener("click", () => { showSaveModal = true; renderSaveModal(); });
    document.getElementById("wbCloseSaveModal").addEventListener("click", () => { showSaveModal = false; renderSaveModal(); });
    document.getElementById("wbCancelSaveBtn").addEventListener("click", () => { showSaveModal = false; renderSaveModal(); });

    document.getElementById("wbConfirmSaveBtn").addEventListener("click", async () => {
      const btn = document.getElementById("wbConfirmSaveBtn");
      const noteVal = (document.getElementById("wbSaveNoteInput")?.value || "").trim();
      if (btn) { btn.disabled = true; btn.textContent = "Speichert…"; }

      if (project.savedAt) {
        project.history = project.history || [];
        project.history.push({
          version: project.version,
          savedAt: project.savedAt,
          note: project.note || "",
          state: deepClone(project.current)
        });
        if (project.history.length > 15) project.history = project.history.slice(-15);
        project.version = Number(project.version || 1) + 1;
      }
      project.current = deepClone(draft);
      project.savedAt = Date.now();
      project.note = noteVal;

      const localSavedOk = saveLiveProjectLocal(project);

      let msg = localSavedOk
        ? `Version ${versionLabel(project.version)} gespeichert${noteVal ? " („" + noteVal + "“)" : ""}.`
        : `Hinweis: Browser-Speicher voll – bitte kleineres GIF (< 3 MB) oder Bild-URL verwenden.`;
      try {
        if (global.FKCloud && global.FKCloud.saveLiveWebseiteProject) {
          // Lokale Referenzen (ls://, idb://) und große data:-URLs vor dem Cloud-Speichern IMMER in echte Cloud-URLs (Storage / fkblob://) umwandeln!
          const cloudSafeProj = deepClone(project);
          const ensureCloudUrl = async (rawVal) => {
            const s = String(rawVal || "").trim();
            if (!s || /^https?:\/\//i.test(s) || s.startsWith("fkblob://")) return s;
            let dataStr = s;
            if (s.startsWith("ls://") || s.startsWith("idb://")) {
              dataStr = await resolveMediaPreviewUrl(s);
            }
            if (dataStr && dataStr.startsWith("data:")) {
              if (typeof global.FKCloud.uploadBannerMedia === "function" && dataStr.length > 180000) {
                const up = await global.FKCloud.uploadBannerMedia(dataStr, "webseite");
                if (up && up.url) {
                  mediaPreviewCache[up.url] = up.previewUrl || dataStr;
                  return up.url;
                }
              }
              return dataStr;
            }
            return s;
          };
          const upgradeStateMedia = async (st) => {
            if (!st) return;
            if (st.gifBannerUrl) st.gifBannerUrl = await ensureCloudUrl(st.gifBannerUrl);
            if (st.pricingBannerUrl) st.pricingBannerUrl = await ensureCloudUrl(st.pricingBannerUrl);
          };
          await upgradeStateMedia(cloudSafeProj.current);
          if (Array.isArray(cloudSafeProj.history)) {
            for (const h of cloudSafeProj.history) await upgradeStateMedia(h && h.state);
          }
          // Aktualisierte Cloud-Referenzen auch in project.current & lokalem Cache übernehmen
          project.current.gifBannerUrl = cloudSafeProj.current.gifBannerUrl;
          project.current.pricingBannerUrl = cloudSafeProj.current.pricingBannerUrl;
          saveLiveProjectLocal(project);

          await global.FKCloud.saveLiveWebseiteProject(cloudSafeProj);
          if (localSavedOk) {
            msg = `Version ${versionLabel(project.version)} erfolgreich in der Cloud & auf der aktuellen Webseite gespeichert${noteVal ? " („" + noteVal + "“)" : ""}.`;
          }
        }
        if (global.FKCloud && global.FKCloud.saveWebseiteConfig) {
          const pUrl = String(project.current.pricingBannerUrl || "");
          await global.FKCloud.saveWebseiteConfig({
            websiteDomainUrl: String(project.current.websiteDomainUrl || "").trim(),
            pricingBannerUrl: pUrl,
            footerCategories: project.current.footerCategories || []
          });
        }
      } catch (err) {
        if (localSavedOk) msg = `Version ${versionLabel(project.version)} lokal gespeichert (Cloud-Hinweis: ${err.message}).`;
      }

      if (btn) { btn.disabled = false; btn.textContent = "Jetzt speichern"; }
      showSaveModal = false;
      renderSaveModal();
      refreshTopbarState();
      setFeedback(msg);
    });

    const openHistory = () => { showVersionModal = true; renderVersionModal(); };
    document.getElementById("wbVersionBadge").addEventListener("click", openHistory);
    document.getElementById("wbHistoryBtn").addEventListener("click", openHistory);
    document.getElementById("wbCloseVersionModal").addEventListener("click", () => { showVersionModal = false; renderVersionModal(); });

    // HTML-einfügen
    document.getElementById("wbInsertHtmlBtn").addEventListener("click", () => {
      showCodeEditorModal = true;
      const area = document.getElementById("wbCodeEditorTextarea");
      if (area) {
        area.value = `<div style="padding: 28px; text-align: center; border: 1px solid #333; border-radius: 16px;">\n  <h2>Neuer Studio-Bereich</h2>\n  <p>Dieser Bereich wurde über HTML-einfügen ergänzt.</p>\n</div>`;
      }
      document.getElementById("wbCodeEditorModal").style.display = "flex";
    });
    const closeCodeEd = () => { showCodeEditorModal = false; document.getElementById("wbCodeEditorModal").style.display = "none"; };
    document.getElementById("wbCloseCodeEditor").addEventListener("click", closeCodeEd);
    document.getElementById("wbCancelCodeEditor").addEventListener("click", closeCodeEd);
    let pendingHtmlResolvers = [];
    function requestLiveHtmlSnapshotAsync() {
      return new Promise((resolve) => {
        pendingHtmlResolvers.push(resolve);
        postToLiveFrame({ type: "fk_wb_get_html" });
        setTimeout(() => {
          const idx = pendingHtmlResolvers.indexOf(resolve);
          if (idx >= 0) {
            pendingHtmlResolvers.splice(idx, 1);
            resolve((draft.customBlocks || []).map(b => b.html || "").join("\n"));
          }
        }, 1200);
      });
    }

    function openLiveAgent(initialTab, autoAnalyze) {
      if (!global.FKWebseiteAgent) return;
      global.FKWebseiteAgent.openAgentModal({
        modalParent: container.querySelector(".wb-shell") || document.body,
        initialTab: initialTab || "chat",
        autoAnalyzeHtml: !!autoAnalyze,
        getHtmlAsync: requestLiveHtmlSnapshotAsync,
        getContext: () => ({
          mode: "live_webseite",
          selectedElement: selectedElMeta,
          sections: LIVE_SECTIONS.map(s => ({ id: s.key, label: s.label }))
        }),
        applyLearnedTool: (tool) => {
          draft.learnedCss = mergeLearnedToolCss(draft.learnedCss, tool);
          if (tool.values && tool.values.openAll) draft.openAllDetails = true;
          pushStateToFrame(draft);
          refreshTopbarState();
          setFeedback(`Gelernte Funktion „${tool.name}“ auf aktuelle Webseite angewendet.`);
        },
        fixExternalLinksBlank: (targetHref) => {
          if (!targetHref) {
            draft.forceAllExternalBlank = true;
          } else {
            draft.externalBlankHrefs = Array.isArray(draft.externalBlankHrefs) ? draft.externalBlankHrefs : [];
            if (!draft.externalBlankHrefs.includes(targetHref)) draft.externalBlankHrefs.push(targetHref);
          }
          pushStateToFrame(draft);
          refreshTopbarState();
          setFeedback("Externe Links wurden auf „Im neuen Tab öffnen“ gesetzt.");
        },
        executeAction: (act) => {
          if (!act || !act.type) return;
          if (act.type === "style_element" && act.patch) {
            const targetId = selectedElId || "secPricing__h2_1";
            const cur = getElOverride(targetId);
            if (act.patch.decor) cur.decor = Object.assign({}, cur.decor || {}, act.patch.decor);
            Object.keys(act.patch).forEach(k => { if (k !== "decor") cur[k] = act.patch[k]; });
            selectedElId = targetId;
            postToLiveFrame({ type: "fk_wb_apply_override", elId: targetId, override: cur });
            refreshTopbarState();
          } else if (act.type === "resize_element") {
            const targetId = selectedElId || "secPricing__h2_1";
            postToLiveFrame({ type: "fk_wb_step_resize", elId: targetId, delta: Number(act.delta || 2) });
            refreshTopbarState();
          } else if (act.type === "insert_html_block" && act.html) {
            const newBlk = { id: uid("htmlblk"), title: act.title || ("KI-Bereich " + ((draft.customBlocks || []).length + 1)), html: act.html, visible: true };
            draft.customBlocks = draft.customBlocks || [];
            draft.customBlocks.push(newBlk);
            selectedSection = newBlk.id;
            renderSectionList();
            renderInspector();
            pushStateToFrame(draft);
            refreshTopbarState();
          } else if (act.type === "add_section") {
            const newBlk = {
              id: uid("htmlblk"),
              title: "Neuer Studio-Bereich",
              html: `<div style="padding:28px;border-radius:16px;border:1px solid rgba(255,255,255,0.14);text-align:center;"><h2>Neuer FitnessKind Bereich</h2><p>Klicke direkt auf Texte oder Elemente, um sie anzupassen.</p></div>`,
              visible: true
            };
            draft.customBlocks = draft.customBlocks || [];
            draft.customBlocks.push(newBlk);
            selectedSection = newBlk.id;
            renderSectionList();
            renderInspector();
            pushStateToFrame(draft);
            refreshTopbarState();
          }
        }
      });
    }

    const agentBtnLive = document.getElementById("wbAgentBtn");
    if (agentBtnLive) agentBtnLive.addEventListener("click", () => openLiveAgent("chat", false));

    document.getElementById("wbInsertHtmlBlockBtn").addEventListener("click", async () => {
      const code = (document.getElementById("wbCodeEditorTextarea")?.value || "").trim();
      if (!code) return;
      const newBlk = { id: uid("htmlblk"), title: "Eigener HTML-Block " + ((draft.customBlocks || []).length + 1), html: code, visible: true };
      draft.customBlocks = draft.customBlocks || [];
      draft.customBlocks.push(newBlk);
      selectedSection = newBlk.id;
      inspectorTab = "section";
      previewMode = "draft";
      closeCodeEd();
      renderSectionList();
      renderInspector();
      pushStateToFrame(draft);
      refreshTopbarState();
      setFeedback("HTML-Bereich in die aktuelle Webseite eingefügt.");
      if (global.FKWebseiteAgent) {
        const found = await global.FKWebseiteAgent.analyzeHtmlForNewFeatures(code);
        const learnedIds = new Set(global.FKWebseiteAgent.loadLearnedTools().map(t => t.id));
        const newOnes = found.filter(f => !learnedIds.has(f.id));
        if (newOnes.length) {
          setFeedback(`HTML eingefügt – KI-Agent hat ${newOnes.length} neue Funktion(en) erkannt (z. B. „${newOnes[0].name}“)! Öffne „✦ KI-Agent“ zum Übernehmen.`);
        }
      }
    });

    // HTML-anzeigen (Snapshot via postMessage aus webseite.html?edit=1)
    document.getElementById("wbShowHtmlBtn").addEventListener("click", () => {
      showViewHtmlModal = true;
      const area = document.getElementById("wbViewHtmlTextarea");
      const fb = document.getElementById("wbCopyHtmlFeedback");
      if (fb) fb.style.display = "none";
      if (area) area.value = "HTML-Code wird aus der aktuellen Webseite geladen…";
      document.getElementById("wbViewHtmlModal").style.display = "flex";
      postToLiveFrame({ type: "fk_wb_get_html" });
    });
    const closeViewHtml = () => { showViewHtmlModal = false; document.getElementById("wbViewHtmlModal").style.display = "none"; };
    document.getElementById("wbCloseViewHtml").addEventListener("click", closeViewHtml);
    document.getElementById("wbDoneViewHtmlBtn").addEventListener("click", closeViewHtml);
    document.getElementById("wbCopyHtmlBtn").addEventListener("click", async () => {
      const area = document.getElementById("wbViewHtmlTextarea");
      const fb = document.getElementById("wbCopyHtmlFeedback");
      if (!area) return;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(area.value);
        else { area.select(); document.execCommand("copy"); }
        if (fb) fb.style.display = "inline";
      } catch (_) {
        area.select();
        try { document.execCommand("copy"); } catch (__) {}
        if (fb) fb.style.display = "inline";
      }
    });

    // Geräteansicht (Desktop / Tablet / Mobil – schaltet auch Banner-Zuschnitt je Gerät um!)
    container.querySelectorAll("[data-wb-width]").forEach(btn => {
      btn.addEventListener("click", () => {
        const w = btn.getAttribute("data-wb-width") || "100%";
        setActiveDeviceMode(widthToDeviceKey(w), true);
      });
    });

    // postMessage-Bridge mit webseite.html?edit=1
    if (global._fkWbMsgHandler) {
      global.removeEventListener("message", global._fkWbMsgHandler);
    }
    global._fkWbMsgHandler = function (ev) {
      if (!ev || !ev.data || !document.getElementById("wbSectionList")) return;
      const d = ev.data;
      if (d.type === "fk_wb_live_ready") {
        iframeReady = true;
        if (d.metrics && d.metrics.gif && d.metrics.pricing) {
          liveBannerMetrics = d.metrics;
          if (selectedSection === "secBanner" || selectedSection === "secPricing") renderInspector();
        }
        if (previewMode === "history_preview" && historyPreviewEntry) {
          pushStateToFrame(historyPreviewEntry.state);
        } else if (previewMode === "draft") {
          pushStateToFrame(draft);
        }
      } else if (d.type === "fk_wb_live_metrics" && d.metrics) {
        liveBannerMetrics = d.metrics;
      } else if (d.type === "fk_wb_live_select") {
        if (d.elId) {
          selectedElId = d.elId;
          selectedElMeta = {
            elId: d.elId,
            tag: d.tag || "el",
            isText: !!d.isText,
            text: d.text || ""
          };
          selectedCharIdx = 0;
          inspectorTab = "element";
        }
        if (d.sectionKey) {
          selectedSection = d.sectionKey;
          renderSectionList();
        }
        renderInspector();
      } else if (d.type === "fk_wb_live_el_override" && d.elId) {
        draft.elementOverrides = draft.elementOverrides || {};
        draft.elementOverrides[d.elId] = Object.assign({}, draft.elementOverrides[d.elId] || {}, d.override || {});
        if (selectedElMeta && selectedElMeta.elId === d.elId && d.override && typeof d.override.text === "string") {
          selectedElMeta.text = d.override.text;
          const tInp = document.getElementById("wbElTextInput");
          if (tInp && document.activeElement !== tInp) tInp.value = d.override.text;
        }
        refreshTopbarState();
      } else if (d.type === "fk_wb_live_el_reset" && d.elId) {
        if (draft.elementOverrides) delete draft.elementOverrides[d.elId];
        renderInspector();
        refreshTopbarState();
      } else if (d.type === "fk_wb_live_html_snapshot" && typeof d.html === "string") {
        const area = document.getElementById("wbViewHtmlTextarea");
        if (area) area.value = d.html;
        while (pendingHtmlResolvers.length) {
          const fn = pendingHtmlResolvers.shift();
          try { fn(d.html); } catch (_) {}
        }
      }
    };
    global.addEventListener("message", global._fkWbMsgHandler);

    document.getElementById("wbInspectorBody").addEventListener("click", (e) => {
      const goEl = e.target.closest("[data-go-el]");
      if (goEl && selectedElMeta && selectedElMeta.elId) {
        inspectorTab = "element";
        renderInspector();
      }
    });

    // Cloud-Sync für aktuelle Webseite
    if (global.FKCloud && global.FKCloud.getLiveWebseiteProject) {
      global.FKCloud.getLiveWebseiteProject().then(cloudProj => {
        if (!cloudProj || !cloudProj.current) return;
        const cloudTs = Number(cloudProj.savedAt || 0);
        const localTs = Number(project.savedAt || 0);
        if (cloudTs > localTs && !isDirty()) {
          project = deepClone(cloudProj);
          project.current = normalizeLiveState(project.current);
          draft = deepClone(project.current);
          saveLiveProjectLocal(project);
          renderSectionList();
          renderInspector();
          if (iframeReady && previewMode === "draft") pushStateToFrame(draft);
          refreshTopbarState();
        }
      }).catch(() => {});
    }

    renderSectionList();
    renderInspector();
    loadCanvasMode(true);
    if (global._fkWbStageResizeObs) { try { global._fkWbStageResizeObs.disconnect(); } catch (_) {} }
    if (typeof ResizeObserver !== "undefined") {
      const liveStage = container.querySelector(".wb-canvas-stage");
      if (liveStage) {
        global._fkWbStageResizeObs = new ResizeObserver(applyLiveCanvasScale);
        global._fkWbStageResizeObs.observe(liveStage);
      }
    }
    requestAnimationFrame(applyLiveCanvasScale);
  }

  function getAllPublishableVersions() {
    const list = [];

    // 1. Gespeicherte Versionen der aktuellen Webseite (Live-Editor)
    const liveProj = loadStoredLiveProject();
    if (liveProj && liveProj.current) {
      list.push({
        key: "live:" + Number(liveProj.version || 1),
        source: "live",
        versionNum: Number(liveProj.version || 1),
        versionLabel: versionLabel(liveProj.version || 1),
        title: `Aktuelle Webseite (${versionLabel(liveProj.version || 1)})`,
        note: liveProj.note || "",
        savedAt: liveProj.savedAt || null,
        isLatest: true
      });
      (liveProj.history || []).slice().reverse().forEach(h => {
        list.push({
          key: "live:" + Number(h.version || 1),
          source: "live",
          versionNum: Number(h.version || 1),
          versionLabel: versionLabel(h.version || 1),
          title: `Aktuelle Webseite (${versionLabel(h.version || 1)})`,
          note: h.note || "",
          savedAt: h.savedAt || null,
          isLatest: false
        });
      });
    }

    // 2. Gespeicherte Versionen aus dem Neu-Erstellen-Builder
    const builderProj = loadStoredProject();
    if (builderProj && builderProj.current && builderProj.savedAt) {
      list.push({
        key: "builder:" + Number(builderProj.version || 1),
        source: "builder",
        versionNum: Number(builderProj.version || 1),
        versionLabel: versionLabel(builderProj.version || 1),
        title: `Neu erstellte Webseite (Builder ${versionLabel(builderProj.version || 1)})`,
        note: builderProj.note || "",
        savedAt: builderProj.savedAt || null,
        isLatest: true
      });
      (builderProj.history || []).slice().reverse().forEach(h => {
        list.push({
          key: "builder:" + Number(h.version || 1),
          source: "builder",
          versionNum: Number(h.version || 1),
          versionLabel: versionLabel(h.version || 1),
          title: `Neu erstellte Webseite (Builder ${versionLabel(h.version || 1)})`,
          note: h.note || "",
          savedAt: h.savedAt || null,
          isLatest: false
        });
      });
    }

    // 3. Standard-Originalzustand immer als Fallback-Option verfügbar
    list.push({
      key: "standard_original",
      source: "standard",
      versionNum: 0,
      versionLabel: "Original",
      title: "Standard-Webseite (Originalzustand)",
      note: "Ursprüngliche FitnessKind-Webseite ohne Anpassungen",
      savedAt: null,
      isLatest: false
    });

    return list;
  }

  function getBuilderHtmlForVersion(verNum) {
    const p = loadStoredProject();
    if (!p) return "";
    if (Number(p.version) === Number(verNum) && p.current) {
      return generateWebsiteHtml(p.current, { interactive: false });
    }
    const h = (p.history || []).find(x => Number(x.version) === Number(verNum));
    if (h && h.state) {
      return generateWebsiteHtml(h.state, { interactive: false });
    }
    return "";
  }

  global.FKWebsiteBuilder = {
    open,
    openCurrentPageEditor,
    fitScaledPreviewFrame,
    getAllPublishableVersions,
    getBuilderHtmlForVersion,
    hasSavedProject() {
      const p = loadStoredProject();
      return !!(p && p.savedAt && p.current);
    },
    getCurrentVersionLabel() {
      const p = loadStoredProject();
      if (!p || !p.savedAt) return "";
      return versionLabel(p.version);
    },
    getPublishedHtml() {
      const p = loadStoredProject();
      if (!p || !p.current) return "";
      return generateWebsiteHtml(p.current, { interactive: false });
    }
  };
})(window);
